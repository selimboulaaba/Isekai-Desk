// v9 systems, installed onto Game: affinity, hidden bonds, the weekly festival, seasons and
// day/night, memory shards and the shop, the inbox, "next up" hints and the skill-based
// Rift Depths (timing clash, enemy traits, guard charges).
//
// Kept out of game.js on purpose: each system lives here as plain methods, and the few
// existing rules it changes (power, feeding, send home, bosses, expeditions, the dungeon)
// are wrapped below in one place, so the change to each rule is easy to find.

import { hashString, mulberry32 } from './rng.js';

const DAY = 86_400_000;

export function installFeatures(Game, GameError) {
  const P = Game.prototype;
  const wrap = (name, fn) => { const orig = P[name]; P[name] = function (...args) { return fn.call(this, orig, ...args); }; };

  // =========================================================== save fields
  wrap('ensureFields', function (orig, ...args) {
    orig.apply(this, args);
    const d = this.data;
    d.hiddenBonds ??= {};   // id -> discovered timestamp
    d.shards ??= 0;
    d.festival ??= { week: null, tokens: 0, bought: {} };
    d.inbox ??= [];
    d.inboxSeen ??= 0;
    d.extraExpeditionSlots ??= 0;
  });

  // =========================================================== affinity
  P.affinityCfg = function () { return this.balance.affinity; };
  P.affinityTier = function (e) {
    const tiers = this.affinityCfg()?.tiers ?? [0];
    let tier = 0;
    for (let i = 0; i < tiers.length; i++) if ((e?.affinity ?? 0) >= tiers[i]) tier = i;
    return tier;
  };
  P.affinityMaxTier = function () { return (this.affinityCfg()?.tiers.length ?? 1) - 1; };
  P.affinityProgress = function (e) {
    const cfg = this.affinityCfg();
    const tier = this.affinityTier(e);
    const next = cfg.tiers[tier + 1];
    return { tier, name: cfg.names[tier], points: Math.floor(e.affinity ?? 0), next: next ?? null, from: cfg.tiers[tier], max: next == null };
  };
  P.gainAffinity = function (e, n) {
    if (!e || this.isBasic(e) || !(n > 0)) return;
    const before = this.affinityTier(e);
    e.affinity = (e.affinity ?? 0) + n;
    const after = this.affinityTier(e);
    if (after > before) {
      const name = this.affinityCfg().names[after];
      this.setAchievement('Affinity', after);
      this.note('heart', `${this.speciesOf(e).name} is now your ${name}${after === this.affinityMaxTier() ? ` and learned ${this.signatureSkill(e)}` : ''}`);
      this.emit('affinity', { entity: e, tier: after, name });
    }
  };
  P.characterLines = function (e) { return this.catalog.theme.lines?.[e?.speciesId]?.lines ?? []; };
  P.signatureSkill = function (e) { return this.catalog.theme.lines?.[e?.speciesId]?.skill ?? 'Special Move'; };
  // affinity raises base power, everywhere power is used
  wrap('power', function (orig, e) {
    const base = orig.call(this, e);
    return base * (1 + this.affinityTier(e) * (this.affinityCfg()?.powerPerTier ?? 0));
  });

  // =========================================================== hidden bonds
  P.hiddenBondDefs = function () { return this.catalog.theme.hiddenBonds ?? []; };
  // Hidden bonds complete among a group: every member's character is present.
  P.hiddenBondsAmong = function (list) {
    const have = new Set(list.filter((e) => !e.away).map((e) => e.speciesId));
    return this.hiddenBondDefs().filter((b) => b.members.every((m) => have.has(m)));
  };
  P.floorHiddenBonds = function (floor) {
    const rev = `${this.rosterRev ?? 0}:${this.data.entities.length}`;
    if (this.hiddenCache?.rev !== rev) this.hiddenCache = { rev, floors: new Map() };
    if (!this.hiddenCache.floors.has(floor)) this.hiddenCache.floors.set(floor, this.hiddenBondsAmong(this.presentOnFloor(floor)));
    return this.hiddenCache.floors.get(floor);
  };
  P.hiddenBonusFor = function (e, effect, bonds = this.floorHiddenBonds(e.floor)) {
    return bonds.filter((b) => b.effect === effect && b.members.includes(e.speciesId)).reduce((a, b) => a + b.bonus, 0);
  };
  P.checkHiddenBonds = function () {
    if (this.checkingBonds) return;
    this.checkingBonds = true;
    try {
      for (let f = 0; f < this.floorCount(); f++) {
        for (const b of this.floorHiddenBonds(f)) {
          if (this.data.hiddenBonds[b.id]) continue;
          this.data.hiddenBonds[b.id] = this.now();
          this.setAchievement('HiddenBond', Object.keys(this.data.hiddenBonds).length);
          this.note('link', `Hidden bond discovered: ${b.name}`);
          this.emit('hiddenBond', { bond: b, floor: f });
        }
      }
    } finally { this.checkingBonds = false; }
  };
  wrap('emit', function (orig, type, payload) {
    orig.call(this, type, payload);
    if ((type === 'placement' || type === 'expedition') && this.data) this.checkHiddenBonds();
  });

  // =========================================================== festival (weekly)
  P.festivalCfg = function () { return this.balance.festival; };
  P.festivalWeek = function (ms = this.now()) {
    const d = new Date(ms);
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    return Math.floor((midnight - new Date(1970, 0, 5).getTime()) / (7 * DAY) + 1e-9); // weeks start on Monday
  };
  P.festival = function (ms = this.now()) {
    const stages = this.catalog.theme.stages ?? [];
    if (!this.festivalCfg() || !stages.length) return null;
    const week = this.festivalWeek(ms);
    const floor = (hashString(`festival:${week}`) % stages.length) % this.floorCount();
    const d = new Date(ms);
    const daysToMonday = (8 - (d.getDay() || 7)) % 7 || 7;
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysToMonday).getTime();
    return { week, floor, stage: stages[floor], series: this.stageSeries(floor), secondsLeft: Math.ceil((end - ms) / 1000) };
  };
  P.festivalState = function () {
    const f = this.festival();
    const st = this.data.festival;
    if (f && st.week !== f.week) { st.week = f.week; st.tokens = 0; st.bought = {}; }
    return st;
  };
  P.festivalMult = function (e) {
    const f = this.festival();
    return f && this.seriesOf(e) === f.series ? this.festivalCfg().seriesMult : 1;
  };
  P.addFestivalTokens = function (n) {
    if (!(n > 0) || !this.festivalCfg()) return 0;
    this.festivalState().tokens += n;
    this.emit('festival', { tokens: n });
    return n;
  };
  P.buyFestivalItem = function (id) {
    const cfg = this.festivalCfg();
    const item = cfg.shop.find((x) => x.id === id);
    const st = this.festivalState();
    if (!item) throw new GameError('missing');
    if (item.once && id === 'prop' && this.data.unlockedDecor.includes(this.festivalPropId())) throw new GameError('alreadyOwned');
    if (st.tokens < item.cost) throw new GameError('notEnoughTokens');
    if (id === 'hearts' && this.data.hearts >= this.heartCap()) throw new GameError('heartsFull');
    st.tokens -= item.cost;
    st.bought[id] = (st.bought[id] ?? 0) + 1;
    let gained = null;
    if (id === 'prop') { const pid = this.festivalPropId(); this.data.unlockedDecor.push(pid); gained = this.addDecor(pid, this.festival().floor, 0.5); }
    if (id === 'ticket') this.data.tickets += 1;
    if (id === 'hearts') this.addHearts(3);
    if (id === 'exp') gained = this.gainExp(this.scaledExp(0, item.expPctOfLevel));
    this.bumpAchievement('Festival', 1);
    this.emit('festival', { bought: id });
    return { item, gained };
  };
  P.festivalPropId = function () {
    return [...this.catalog.decorations.values()].find((d) => d.world === 'festival')?.id ?? null;
  };

  // =========================================================== power: bonds + festival on floors
  wrap('powerMult', function (orig, e) {
    if (!e?.placed || e.away || this.isBasic(e)) return 1;
    return orig.call(this, e) * (1 + this.hiddenBonusFor(e, 'power')) * this.festivalMult(e);
  });
  // Auto-arrange scores hidden bonds and the festival too
  wrap('lineupPower', function (orig, list, floor) {
    const species = new Map();
    for (const e of list) {
      const s = this.seriesOf(e);
      if (!s) continue;
      if (!species.has(s)) species.set(s, new Set());
      species.get(s).add(e.speciesId);
    }
    const hidden = this.hiddenBondsAmong(list);
    const home = this.balance.bonds?.homeTurfMult ?? 1;
    return list.reduce((sum, e) => {
      if (this.isBasic(e)) return sum;
      const s = this.seriesOf(e);
      return sum + this.power(e) * (this.isHomeTurf(e, floor) ? home : 1) * (1 + this.bondBonus(s ? species.get(s).size : 0))
        * (1 + this.hiddenBonusFor(e, 'power', hidden)) * this.festivalMult(e);
    }, 0);
  });

  // feeding: affinity + exp-type hidden bonds
  wrap('feed', function (orig, id) {
    const e = this.entity(id);
    const growing = e && this.isGrowing(e);
    const ok = orig.call(this, id);
    if (ok && e && !growing && !this.isBasic(e)) {
      this.gainAffinity(e, this.affinityCfg()?.gain.snack ?? 0);
      const extra = this.hiddenBonusFor(e, 'exp'); // the festival already counts through powerMult
      if (extra > 0) {
        const table = this.balance.snack.expByRarity;
        this.gainExp((table[Math.min(e.level, table.length - 1)] ?? 1) * this.powerMult(e) * extra);
      }
    }
    return ok;
  });

  // =========================================================== memory shards + shop
  P.shopCfg = function () { return this.balance.shop; };
  P.releaseShards = function (ids) {
    return Math.round(ids.reduce((a, id) => a + this.power(this.entity(id)), 0) * (this.shopCfg()?.shardsPerPower ?? 0));
  };
  wrap('release', function (orig, ids) {
    const shards = this.releaseShards([...new Set(ids)]);
    const out = orig.call(this, ids);
    this.data.shards += shards;
    return { ...out, shards };
  });
  P.skinCost = function (variantId) {
    const v = this.catalog.variants.get(variantId);
    const s = this.catalog.species.get(v.speciesId);
    return Math.round(this.power({ level: s.rarity, grade: v.grade }) * this.shopCfg().skinCostPerPower);
  };
  // Skins you have not found yet, of characters you have met.
  P.buyableSkins = function () {
    const c = this.data.collection;
    const out = [];
    for (const s of this.catalog.species.values()) {
      if (s.basic || s.craftOnly || !c.species[s.id]) continue;
      for (const v of s.variants) if (!c.variants[v.id]) out.push({ variantId: v.id, speciesId: s.id, grade: v.grade, rarity: s.rarity, cost: this.skinCost(v.id) });
    }
    return out;
  };
  P.buySkin = function (variantId) {
    const v = this.catalog.variants.get(variantId);
    if (!v || this.data.collection.variants[variantId] || !this.data.collection.species[v.speciesId]) throw new GameError('notForSale');
    const cost = this.skinCost(variantId);
    if (this.data.shards < cost) throw new GameError('notEnoughShards');
    if (!this.hasRoom()) throw new GameError('entityLimit');
    this.data.shards -= cost;
    const result = this.addEntity({ speciesId: v.speciesId, grade: v.grade, variantId }, { autoPlace: true, silent: true });
    this.emit('shop', { skin: variantId });
    return { ...result, cost };
  };
  P.buyShopItem = function (id) {
    const item = this.shopCfg().items.find((x) => x.id === id);
    if (!item) throw new GameError('missing');
    if (item.once && id === 'slot' && this.data.extraExpeditionSlots > 0) throw new GameError('alreadyOwned');
    if (this.data.shards < item.cost) throw new GameError('notEnoughShards');
    if (id === 'key' && this.dungeonKeys() >= this.balance.dungeon.keysMax) throw new GameError('keysFull');
    if (id === 'hearts' && this.data.hearts >= this.heartCap()) throw new GameError('heartsFull');
    this.data.shards -= item.cost;
    if (id === 'key') this.data.dungeon.keys += 1;
    if (id === 'hearts') this.addHearts(5);
    if (id === 'ticket') this.data.tickets += 1;
    if (id === 'slot') this.data.extraExpeditionSlots += 1;
    this.emit('shop', { item: id });
    return item;
  };
  wrap('expeditionSlots', function (orig) { return orig.call(this) + (this.data.extraExpeditionSlots ?? 0); });

  // =========================================================== inbox
  P.note = function (icon, text) {
    if (!this.data?.inbox) return;
    this.data.inbox.unshift({ t: this.now(), icon, text });
    this.data.inbox.length = Math.min(this.data.inbox.length, this.balance.inbox?.max ?? 40);
    this.emit('inbox', null);
  };
  P.inboxUnread = function () { return (this.data.inbox ?? []).filter((x) => x.t > (this.data.inboxSeen ?? 0)).length; };
  P.markInboxRead = function () { this.data.inboxSeen = this.now(); this.emit('inbox', null); };
  wrap('levelUp', function (orig, ...args) {
    const r = orig.apply(this, args);
    const st = this.catalog.theme.stages?.[this.floorCount() - 1];
    this.note('spark', `Reached world level ${this.data.tankLevel}${st && st.minLevel === this.data.tankLevel ? `: ${st.name} is open` : ''}`);
    return r;
  });
  wrap('recordCollection', function (orig, e) {
    const newSpecies = !this.data.collection.species[e.speciesId];
    const isNew = orig.call(this, e);
    if (newSpecies && !this.isBasic(e)) this.note('book', `New character in the Book: ${this.speciesOf(e).name}`);
    return isNew;
  });
  wrap('addDragonBall', function (orig) {
    const summoned = orig.call(this);
    if (summoned) this.note('ball', 'Shenron granted a Fever');
    return summoned;
  });
  wrap('load', function (orig, saved) {
    const r = orig.call(this, saved);
    const a = this.awayInfo;
    if (a?.trainingExp > 0) this.note('power', `While you were away, your team trained for ${a.trainingExp.toLocaleString('en-US')} exp`);
    this.checkHiddenBonds(); // teams already standing together count as discovered
    return r;
  });

  // bosses, expeditions, quests: affinity + festival tokens + inbox
  wrap('defeatBoss', function (orig, elite, info = {}) {
    const out = orig.call(this, elite, info);
    for (const id of info.fighters ?? []) this.gainAffinity(this.entity(id), this.affinityCfg()?.gain.bossWin ?? 0);
    const f = this.festival();
    if (f && info.floor === f.floor) out.tokens = this.addFestivalTokens(this.festivalCfg().tokens.bossOnFestivalFloor);
    this.note('trophy', `Beat a Rift boss (${out.grade} rank${out.firstClear ? ', first clear' : ''})`);
    return out;
  });
  wrap('finishExpedition', function (orig, xid, opts) {
    const x = this.data.expeditions.find((y) => y.id === xid);
    const out = orig.call(this, xid, opts);
    if (x && !out.early) {
      for (const id of out.ids) this.gainAffinity(this.entity(id), this.affinityCfg()?.gain.expedition ?? 0);
      const f = this.festival();
      if (f && x.dest === f.floor) out.festivalTokens = this.addFestivalTokens(this.festivalCfg().tokens.expeditionToFestivalWorld);
      this.note('compass', `Expedition back from ${this.catalog.theme.stages?.[x.dest]?.name ?? 'a world'}: +${out.exp.toLocaleString('en-US')} exp`);
    }
    return out;
  });
  wrap('claimQuest', function (orig, i) {
    const r = orig.call(this, i);
    this.addFestivalTokens(this.festivalCfg()?.tokens.quest ?? 0);
    return r;
  });

  // =========================================================== seasons + day/night
  P.season = function (ms = this.now()) {
    const m = new Date(ms).getMonth();
    return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'autumn';
  };
  P.dayPhase = function (ms = this.now()) {
    const h = new Date(ms).getHours() + new Date(ms).getMinutes() / 60;
    return h >= 5 && h < 7 ? 'dawn' : h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : 'night';
  };

  // =========================================================== next up (what is worth doing now)
  P.nextUp = function () {
    const out = [];
    const add = (icon, text, tab) => out.push({ icon, text, tab });
    if (this.canLevelUp()) add('spark', 'Level up: a new world is waiting', 'tank');
    if (this.dailyStatus().claimable) add('gift', 'Claim your daily gift', 'quests');
    const q = this.questsClaimable();
    if (q) add('quest', `${q} quest reward${q > 1 ? 's' : ''} to claim`, 'quests');
    const back = this.expeditionsReady();
    if (back) add('compass', `${back} expedition${back > 1 ? 's are' : ' is'} back`, 'expeditions');
    else if (this.data.expeditions.length < this.expeditionSlots()) add('compass', 'An expedition slot is free', 'expeditions');
    if (this.dungeonCfg() && !this.data.dungeon.run && this.dungeonKeys() >= this.balance.dungeon.keysMax) add('gate', 'Dungeon keys are full: go for a run', 'dungeon');
    if (this.data.dungeon?.run) add('gate', `A Depths run is waiting at depth ${this.data.dungeon.run.depth}`, 'dungeon');
    const free = this.placeCapacity() - this.placedEntities().length;
    if (free > 0 && this.data.entities.some((e) => !e.placed && !e.away && !this.isBasic(e))) add('world', `${free} empty cell${free > 1 ? 's' : ''}: try Auto-arrange`, 'tank');
    const st = this.festivalState();
    const cheapest = Math.min(...(this.festivalCfg()?.shop ?? []).map((x) => x.cost));
    if (st.tokens >= cheapest) add('gift', `${st.tokens} festival tokens to spend`, 'shop');
    if (this.data.tickets > 0) add('ticket', `${this.data.tickets} summon ticket${this.data.tickets > 1 ? 's' : ''} to use`, 'breed');
    return out;
  };

  // =========================================================== Rift Depths: skill
  wrap('startDungeon', function (orig, ids) {
    const run = orig.call(this, ids);
    const cfg = this.dungeonCfg();
    const party = run.ids.map((id) => this.entity(id));
    run.guards = cfg.guards ?? 0;
    run.guardArmed = false;
    run.total = party.reduce((a, e) => a + this.power(e), 0);
    run.strongest = Math.max(...party.map((e) => this.power(e)));
    run.members = party.length;
    run.bond = this.bondsAmong(party).reduce((a, b) => Math.max(a, b.bonus), 0);
    run.perfects = 0;
    return run;
  });

  // Each fight door has a trait that decides which party stat counts.
  P.dungeonDoorTrait = function (run, index, kind) {
    if (!this.dungeonCfg().kinds[kind]?.enemyMult) return null;
    const r = mulberry32(hashString(`${run.seed}:${run.depth}:trait:${index}`))();
    return r < 0.4 ? 'normal' : r < 0.6 ? 'armored' : r < 0.8 ? 'swarm' : 'cursed';
  };
  P.dungeonEffectivePower = function (run, trait = 'normal') {
    const t = this.dungeonCfg().traits;
    const total = run.total ?? run.power;
    const strongest = run.strongest ?? total;
    const members = run.members ?? 1;
    const bond = run.bond ?? 0;
    let p;
    if (trait === 'armored') p = strongest * t.armored.strongestMult * (1 + bond);
    else if (trait === 'swarm') p = total * (t.swarm.base + t.swarm.perMember * members) * (1 + bond);
    else if (trait === 'cursed') p = total * (t.cursed.base + t.cursed.bondMult * bond);
    else p = total * (1 + bond);
    return p * (1 + run.powerBonus);
  };
  // HP a fight costs: no dice. `score` 0..1 is how well the timing clash went.
  P.dungeonDamage = function (run, kind, depth = run.depth, { trait = 'normal', score = null, guard = false } = {}) {
    const cfg = this.dungeonCfg();
    const c = cfg.clash;
    const s = score ?? c.quickScore;
    const ratio = this.dungeonEnemyPower(depth, kind) / Math.max(1, this.dungeonEffectivePower(run, trait));
    const base = Math.max(cfg.minDamage, cfg.damageScale * ratio * (cfg.kinds[kind]?.damageMult ?? 1));
    const mult = c.worstMult - (c.worstMult - c.bestMult) * Math.max(0, Math.min(1, s));
    return Math.max(1, Math.round(base * mult * (guard ? cfg.guardMult : 1)));
  };
  P.dungeonDoorPreview = function (kind, index = 0) {
    const run = this.data.dungeon.run;
    const cfg = this.dungeonCfg();
    const k = cfg.kinds[kind];
    const fight = !!k.enemyMult;
    const trait = fight ? this.dungeonDoorTrait(run, index, kind) : null;
    const guard = fight && run.guardArmed;
    return {
      kind, fight, trait,
      best: fight ? this.dungeonDamage(run, kind, run.depth, { trait, score: 1, guard }) : 0,
      worst: fight ? this.dungeonDamage(run, kind, run.depth, { trait, score: 0, guard }) : 0,
      damage: fight ? this.dungeonDamage(run, kind, run.depth, { trait, guard }) : 0,
      heal: k.heal ?? 0,
      exp: Math.round(this.dungeonLootExp(kind, run.depth) * (1 + run.lootBonus)),
      enemy: fight ? Math.round(this.dungeonEnemyPower(run.depth, kind)) : 0,
      yours: fight ? Math.round(this.dungeonEffectivePower(run, trait)) : 0,
      heartChance: k.heartChance ?? 0, ticketChance: k.ticketChance ?? 0, ballChance: k.ballChance ?? 0,
    };
  };
  // Clash difficulty: the marker speeds up and the perfect zone narrows with depth.
  P.dungeonClash = function (kind) {
    const run = this.data.dungeon.run;
    const c = this.dungeonCfg().clash;
    const hard = kind === 'guardian' ? 0.45 : kind === 'elite' ? 0.25 : 0;
    const perfect = Math.max(c.perfectMin, c.perfect - c.perfectPerDepth * (run.depth - 1)) * (1 - hard * 0.4);
    return { strikes: c.strikes, speed: c.speed + c.speedPerDepth * (run.depth - 1) + hard, perfect, good: perfect * c.goodMult };
  };
  P.useDungeonGuard = function () {
    const run = this.data.dungeon.run;
    if (!run) throw new GameError('noDungeonRun');
    if (run.guardArmed) { run.guardArmed = false; run.guards += 1; } // un-arm gives it back
    else { if (run.guards <= 0) throw new GameError('noGuards'); run.guards -= 1; run.guardArmed = true; }
    this.emit('dungeon', { kind: 'guard' });
    return run.guardArmed;
  };

  // Open a door. Fights take the clash score (0..1) and the number of perfect strikes.
  P.chooseDungeonDoor = function (index, { score = null, perfects = 0 } = {}) {
    const cfg = this.dungeonCfg();
    const run = this.data.dungeon.run;
    if (!run) throw new GameError('noDungeonRun');
    const kind = this.dungeonDoors(run)[index];
    if (!kind) throw new GameError('missing');
    const k = cfg.kinds[kind];
    const rng = mulberry32(hashString(`${run.seed}:${run.depth}:open`));
    const s = Math.max(0, Math.min(1, score ?? cfg.clash.quickScore));
    const out = { kind, depth: run.depth, damage: 0, heal: 0, exp: 0, hearts: 0, tickets: 0, balls: 0, blessing: null, fell: false, score: k.enemyMult ? s : null, trait: null, guarded: false };
    if (k.enemyMult) {
      out.trait = this.dungeonDoorTrait(run, index, kind);
      out.guarded = run.guardArmed;
      out.damage = this.dungeonDamage(run, kind, run.depth, { trait: out.trait, score: s, guard: run.guardArmed });
      run.guardArmed = false;
      run.hp = Math.max(0, run.hp - out.damage);
      if (perfects > 0) { run.perfects += perfects; this.bumpAchievement('Perfect', perfects); this.questProgress('perfect', perfects); }
    }
    if (k.heal) { out.heal = Math.min(k.heal, run.hpMax - run.hp); run.hp += out.heal; }
    if (kind === 'shrine') {
      const options = cfg.blessings.filter((b) => !run.blessings.includes(b.id));
      const b = options[Math.floor(rng() * options.length)];
      if (b) { run.blessings.push(b.id); run.powerBonus += b.power ?? 0; run.lootBonus += b.loot ?? 0; if (b.heal) { const hh = Math.min(b.heal, run.hpMax - run.hp); run.hp += hh; out.heal += hh; } out.blessing = b; }
    }
    if (run.hp <= 0) {
      out.fell = true;
      run.log.unshift(out);
      return { ...out, result: this.endDungeon({ fell: true }) };
    }
    const lootMult = k.enemyMult ? cfg.clash.lootMin + (cfg.clash.lootMax - cfg.clash.lootMin) * s : 1;
    out.exp = Math.round(this.dungeonLootExp(kind, run.depth) * (1 + run.lootBonus) * lootMult);
    if (rng() < (k.heartChance ?? 0)) out.hearts = 1;
    if (rng() < (k.ticketChance ?? 0) * (k.enemyMult ? 0.6 + s * 0.8 : 1)) out.tickets = 1; // great clashes find more
    if (rng() < (k.ballChance ?? 0)) out.balls = 1;
    run.loot.exp += out.exp;
    run.loot.hearts += out.hearts;
    run.loot.tickets += out.tickets;
    run.loot.balls += out.balls;
    if (k.enemyMult) this.questProgress('dungeon', 1);
    for (const id of run.ids) this.gainAffinity(this.entity(id), this.affinityCfg()?.gain.dungeonDoor ?? 0);
    run.log.unshift(out);
    run.log.length = Math.min(run.log.length, 6);
    run.depth += 1;
    this.data.dungeon.best = Math.max(this.data.dungeon.best, run.depth - 1);
    this.setAchievement('Dungeon', run.depth - 1);
    this.emit('dungeon', { kind: 'door', out });
    return out;
  };
  wrap('endDungeon', function (orig, opts) {
    const run = this.data.dungeon.run;
    const ids = run ? [...run.ids] : [];
    const out = orig.call(this, opts);
    for (const id of ids) this.gainAffinity(this.entity(id), this.affinityCfg()?.gain.dungeonRun ?? 0);
    out.festivalTokens = this.addFestivalTokens((this.festivalCfg()?.tokens.dungeonPerDepth ?? 0) * out.reached);
    this.note('gate', `${out.fell ? 'Fell' : 'Retreated'} at depth ${out.reached + (out.fell ? 1 : 0)} in the Rift Depths: +${out.exp.toLocaleString('en-US')} exp`);
    return out;
  });
}
