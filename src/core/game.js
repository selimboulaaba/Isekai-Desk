// Game state + actions. Equivalent of GameDataManager + the breed/merge/craft
// server endpoints of the original, run locally.

import { defaultRng, hashString, mulberry32 } from './rng.js';
import { installFeatures } from './features.js';
import {
  breedForecast, mergeForecast, rollRarity, rollOffspring,
  tankLevelRow, cumulativeExpForLevel,
} from './rules.js';

const SAVE_VERSION = 2; // v2: stacked floors (entities and props carry a floor index)
const MINUTE = 60_000;
// Events that can change who stands on which floor (bonds are cached between them).
const ROSTER_EVENTS = new Set(['placement', 'entitiesRemoved', 'entityAdded', 'bred', 'merged', 'crafted', 'load', 'levelUp', 'ticket', 'reincarnate', 'expedition', 'dungeon']);

export class GameError extends Error {
  constructor(code, message) {
    super(message ?? code);
    this.code = code;
  }
}

export class Game {
  constructor(catalog, balance, { rng = defaultRng, now = () => Date.now() } = {}) {
    this.catalog = catalog;
    this.balance = balance;
    this.rng = rng;
    this.now = now;
    this.listeners = new Map();
    this.data = null;
  }

  // ---------- events ----------
  on(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(fn);
    return () => this.listeners.get(type).delete(fn);
  }

  emit(type, payload) {
    if (ROSTER_EVENTS.has(type)) this.rosterRev = (this.rosterRev ?? 0) + 1; // invalidates the bond cache
    for (const fn of this.listeners.get(type) ?? []) fn(payload);
    if (type !== 'change') for (const fn of this.listeners.get('change') ?? []) fn({ type, payload });
  }

  // ---------- lifecycle ----------
  newGame() {
    const t = this.now();
    this.data = {
      version: SAVE_VERSION,
      themeId: this.catalog.theme.id,
      tankLevel: 1,
      tankExp: 0,
      hearts: this.balance.breed.heartsMax,
      heartTimestamp: t,
      nextId: 1,
      entities: [],
      decor: [],
      unlockedDecor: [],
      collection: { species: {}, variants: {} },
      achievements: { counts: {}, unlocked: [] },
      daily: { lastClaimDay: null, streak: 0 },
      createdAt: t,
      lastSeen: t,
    };
    this.ensureFields();
    this.awayInfo = null;
    this.grantLevelRewards(1);
    // a fresh game starts with enough rookies to recruit (level 1 already gave one)
    for (let i = 1; i < (this.balance.start?.rookies ?? 1); i++) this.addEntity(this.rookie(0), { autoPlace: true, silent: true });
    // ...already grown, so the first Recruit is possible the moment the game opens
    if (this.balance.start?.grown) for (const e of this.data.entities) if (this.isBasic(e)) e.growth = this.balance.growth.max;
    this.emit('load');
    return this;
  }

  load(saved) {
    if (saved?.version === 1) saved = this.migrateV1(saved);
    if (!saved || saved.version !== SAVE_VERSION) return this.newGame();
    this.data = saved;
    this.data.daily ??= { lastClaimDay: null, streak: 0 };
    this.ensureFields();
    this.normalizeFloors();
    this.grantMissingWorldProps();
    const heartsBefore = this.data.hearts;
    const awayMs = this.now() - (this.data.lastSeen ?? this.now());
    this.tick();
    const training = this.trainOffline(awayMs);
    this.awayInfo = { ms: awayMs, heartsGained: this.data.hearts - heartsBefore, trainingExp: training.exp, trainingMin: training.minutes };
    this.emit('load');
    return this;
  }

  // v3 progression fields (older saves get them with neutral values).
  ensureFields() {
    const d = this.data;
    d.pity ??= { a: 0, s: 0 };
    d.dragonBalls ??= 0;
    d.feverUntil ??= 0;
    d.tickets ??= 0;
    d.soul ??= 0;
    d.expCarry ??= 0;
    d.quests ??= { day: null, list: [], bonusClaimed: false };
    d.stats ??= {};
    d.bossLog ??= {}; // per boss: { wins, best (s), bestGrade, elite }
    d.expeditions ??= []; // running dispatches: { id, dest, dur, ids, start, end }
    d.dungeon ??= { keys: this.balance.dungeon?.keysMax ?? 0, keyTs: this.now(), best: 0, runs: 0, milestones: [], run: null };
    const running = new Set(d.expeditions.map((x) => x.id));
    for (const e of d.entities ?? []) if (e.away && !running.has(e.away)) delete e.away; // never stranded
    // A rebalanced level curve never takes a level away: exp is lifted to the start of the current level.
    const start = this.levelStartExp(d.tankLevel ?? 1);
    if (!(d.tankExp >= start)) d.tankExp = start;
  }

  // v1 had one world whose look changed per level, and rookie looks indexed by the old
  // world order. v2 stacks one floor per world (new order), so remap the rookie looks
  // and spread placed characters and props over the unlocked floors.
  migrateV1(saved) {
    const data = JSON.parse(JSON.stringify(saved));
    const legacy = this.catalog.theme.legacyStageOrder ?? [];
    const ids = (this.catalog.theme.stages ?? []).map((st) => st.id);
    const remap = (oldIdx) => { const i = ids.indexOf(legacy[oldIdx]); return i >= 0 ? i : oldIdx; };
    const basicId = this.catalog.basicId;
    const fix = (vid) => {
      const m = vid.match(/^(.*)_0_(\d+)$/);
      return m && m[1] === basicId ? `${basicId}_0_${remap(Number(m[2]))}` : vid;
    };
    for (const e of data.entities ?? []) { e.variantId = fix(e.variantId); delete e.floor; }
    if (data.collection?.variants) {
      data.collection.variants = Object.fromEntries(Object.entries(data.collection.variants).map(([k, v]) => [fix(k), v]));
    }
    const floors = this.floorCountAt(data.tankLevel ?? 1);
    (data.decor ?? []).forEach((d, i) => { d.floor = Math.min(floors - 1, Math.max(0, i - 2)); });
    data.version = 2;
    return data;
  }

  // Every placed character needs a valid floor with room; anything that does not fit goes back to the inventory.
  normalizeFloors() {
    const n = this.floorCount();
    const counts = new Array(n).fill(0);
    const homeless = [];
    for (const e of this.data.entities) {
      if (!e.placed) continue;
      if (Number.isInteger(e.floor) && e.floor >= 0 && e.floor < n && counts[e.floor] < this.floorSlots()) counts[e.floor] += 1;
      else homeless.push(e);
    }
    for (const e of homeless) {
      const look = this.isBasic(e) ? Number(e.variantId.split('_').pop()) : -1;
      const want = look >= 0 && look < n && counts[look] < this.floorSlots() ? look : counts.findIndex((c) => c < this.floorSlots());
      if (want < 0) { e.placed = false; delete e.floor; continue; }
      e.floor = want;
      counts[want] += 1;
    }
    for (const d of this.data.decor) if (!Number.isInteger(d.floor) || d.floor < 0 || d.floor >= n) d.floor = Math.max(0, Math.min(n - 1, d.floor ?? 0));
  }

  serialize() {
    this.data.lastSeen = this.now();
    return JSON.parse(JSON.stringify(this.data));
  }

  // ---------- daily gift (new feature) ----------
  dayKey(ms = this.now()) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  dailyStatus() {
    const { lastClaimDay, streak } = this.data.daily;
    const today = this.dayKey();
    const yesterday = this.dayKey(this.now() - 86_400_000);
    const claimable = lastClaimDay !== today;
    const nextStreak = lastClaimDay === yesterday ? streak + 1 : 1;
    const rewards = this.balance.daily.rewards;
    return { claimable, nextStreak, reward: rewards[(nextStreak - 1) % rewards.length] };
  }

  claimDaily() {
    const status = this.dailyStatus();
    if (!status.claimable) throw new GameError('alreadyClaimed');
    const r = status.reward;
    this.data.daily = { lastClaimDay: this.dayKey(), streak: status.nextStreak };
    if (r.exp) this.addExp(r.exp);
    if (r.hearts) this.data.hearts = Math.min(this.heartCap(), this.data.hearts + r.hearts);
    let entity = null;
    let tickets = r.tickets ?? 0;
    if (r.entityRarity) {
      if (this.hasRoom()) entity = this.addEntity(rollOffspring(this.rng, this.catalog, this.balance, Math.min(r.entityRarity, this.rankCap())), { autoPlace: true, silent: true });
      else tickets += 1; // a full roster gets the character as a ticket to use later
    }
    if (tickets) this.data.tickets += tickets;
    this.setAchievement('DailyStreak', status.nextStreak);
    this.emit('daily', { streak: status.nextStreak, reward: r, entity });
    return { streak: status.nextStreak, reward: r, entity };
  }

  // ---------- shooting star event (new feature) ----------
  // Each catch also adds a Dragon Ball; the 7th summons Shenron (Fever + bonus hearts).
  catchEvent() {
    const ev = this.balance.events.comet;
    const exp = this.gainExp(this.scaledExp(ev.exp, ev.expPctOfLevel));
    this.bumpAchievement('Comet', 1);
    this.questProgress('comet', 1);
    const shenron = this.addDragonBall();
    const out = { ...ev, exp, balls: this.data.dragonBalls, shenron };
    this.emit('eventCaught', out);
    if (shenron) this.emit('shenron', out);
    return out;
  }

  // One more Dragon Ball; the last one of a set summons Shenron. Returns true on a summon.
  addDragonBall() {
    const sh = this.balance.shenron;
    if (!sh) return false;
    this.data.dragonBalls += 1;
    if (this.data.dragonBalls < sh.balls) return false;
    this.data.dragonBalls = 0;
    this.data.feverUntil = Math.max(this.now(), this.data.feverUntil) + sh.feverSec * 1000;
    this.addHearts(sh.hearts);
    this.bumpAchievement('Shenron', 1);
    return true;
  }

  // ---------- Fever (Shenron's wish) ----------
  isFever() {
    return (this.data.feverUntil ?? 0) > this.now();
  }

  feverSecondsLeft() {
    return Math.max(0, Math.ceil(((this.data.feverUntil ?? 0) - this.now()) / 1000));
  }

  // Food spawns and characters eat this many times faster during a Fever.
  feverSpeed() {
    return this.isFever() ? (this.balance.shenron?.foodMult ?? 1) : 1;
  }

  // ---------- Reincarnation (prestige) ----------
  soul() {
    return this.data.soul ?? 0;
  }

  // Bonuses stop growing after soul.maxSouls lives, so Reincarnation cannot run away.
  soulBonus(n = this.soul()) {
    const s = this.balance.soul ?? {};
    n = Math.min(n, s.maxSouls ?? Infinity);
    return {
      exp: n * (s.expBonus ?? 0),
      hearts: Math.min(s.maxBonusHearts ?? 0, n * (s.heartsPerSoul ?? 0)),
      boss: n * (s.bossDamageBonus ?? 0),
      rankEarlier: n,
    };
  }

  heartsMax() {
    return this.balance.breed.heartsMax + this.soulBonus().hearts;
  }

  // Bonus hearts (daily gift, quests, Shenron, bosses) may go above the max up to here.
  heartCap() {
    return this.heartsMax() + (this.balance.daily?.bonusHeartCap ?? 0);
  }

  addHearts(n) {
    if (n > 0) this.data.hearts = Math.max(this.data.hearts, Math.min(this.heartCap(), this.data.hearts + n));
  }

  canReincarnate() {
    return this.data.tankLevel >= this.maxLevel();
  }

  // Back to world level 1 with a new soul. Characters, the Book, props and achievements stay;
  // characters on floors that close again go back to the inventory.
  reincarnate() {
    if (!this.canReincarnate()) throw new GameError('notMaxLevel');
    const d = this.data;
    d.soul += 1;
    d.tankLevel = 1;
    d.tankExp = 0;
    d.expCarry = 0;
    for (const e of d.entities) if (e.placed && e.floor > 0) { e.placed = false; delete e.floor; }
    for (const x of d.decor) if (x.floor > 0) { x.placed = false; x.floor = 0; }
    d.hearts = Math.max(d.hearts, this.heartsMax());
    d.heartTimestamp = this.now();
    this.bumpAchievement('Reincarnate', 1);
    this.emit('reincarnate', { soul: d.soul });
    return d.soul;
  }

  // ---------- exp helpers ----------
  expMult() {
    return (1 + this.soulBonus().exp) * (this.isFever() ? (this.balance.shenron?.expMult ?? 1) : 1);
  }

  // Exp from play (eating, events, bosses, recruits): soul and Fever multipliers apply. Fractions carry over.
  gainExp(amount) {
    if (amount <= 0) return 0;
    const total = amount * this.expMult() + (this.data.expCarry ?? 0);
    const whole = Math.floor(total);
    this.data.expCarry = total - whole;
    this.addExp(whole);
    return whole;
  }

  // Rewards keep pace with the level curve: at least `flat`, or a share of this level's need.
  scaledExp(flat, pctOfLevel = 0) {
    return Math.max(flat ?? 0, Math.round(this.levelNeedOrLast() * (pctOfLevel ?? 0)));
  }

  // Exp this level needs; at the max level, what the last level needed.
  levelNeedOrLast() {
    const lvl = this.data.tankLevel;
    const raw = this.tankRow().requireExp || this.balance.tankLevels.find((r) => r.level === lvl - 1)?.requireExp || 0;
    return raw * this.levelExpMult();
  }

  // Each life asks for more exp per level than the one before (soul.levelExpMult per soul).
  levelExpMult() {
    return 1 + this.soul() * (this.balance.soul?.levelExpMult ?? 0);
  }

  // Cumulative exp at which `level` starts in the current life.
  levelStartExp(level) {
    return Math.round(cumulativeExpForLevel(this.balance, level) * this.levelExpMult());
  }

  // ---------- rank caps, pity and the daily spotlight ----------
  rankUnlockLevel(rarity) {
    const base = this.balance.rankUnlock?.byRarity?.[rarity] ?? 1;
    return Math.max(1, base - this.soulBonus().rankEarlier);
  }

  // Highest rank that can drop at the current world level.
  rankCap() {
    let cap = 1;
    for (let r = 1; r <= 5; r++) if (this.data.tankLevel >= this.rankUnlockLevel(r)) cap = r;
    return cap;
  }

  // Weights above the cap fall to the cap.
  capWeights(weights) {
    const cap = this.rankCap();
    const out = [...weights];
    for (let i = cap; i < out.length; i++) { out[cap - 1] += out[i]; out[i] = 0; }
    return out;
  }

  pityLimit(key) {
    const p = this.balance.pity?.[key];
    if (!p) return Infinity;
    const cut = key === 's' ? this.soul() * (this.balance.pity.soulReduceS ?? 0) : 0;
    return Math.max(Math.ceil(p.limit / 2), p.limit - cut);
  }

  // Progress toward the next guaranteed drop (locked while that rank cannot drop yet).
  pityStatus() {
    const out = {};
    for (const key of ['a', 's']) {
      const p = this.balance.pity?.[key];
      if (!p) continue;
      const limit = this.pityLimit(key);
      const count = this.data.pity[key] ?? 0;
      out[key] = { rarity: p.rarity, count, limit, locked: this.rankCap() < p.rarity, left: Math.max(1, limit - count) };
    }
    return out;
  }

  // Same character all day: an A/S/SS character with a rate-up.
  spotlight(ms = this.now()) {
    const cfg = this.balance.spotlight;
    if (!cfg) return null;
    const pool = [...this.catalog.species.values()].filter((s) => !s.basic && !s.craftOnly && s.rarity >= cfg.minRarity).map((s) => s.id).sort();
    if (!pool.length) return null;
    const speciesId = pool[hashString(`spot:${this.dayKey(ms)}`) % pool.length];
    const d = new Date(ms);
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    return { speciesId, rarity: this.catalog.species.get(speciesId).rarity, chance: cfg.chance, secondsLeft: Math.ceil((midnight - ms) / 1000) };
  }

  // Recruit and ticket roll: capped odds, then pity, then the spotlight character.
  rollRecruit(weights) {
    const cap = this.rankCap();
    let rarity = rollRarity(this.rng, this.capWeights(weights));
    const pity = this.data.pity;
    let pityHit = false;
    for (const key of ['s', 'a']) {
      const p = this.balance.pity?.[key];
      if (!p || cap < p.rarity) continue; // only counts while that rank can drop
      pity[key] = (pity[key] ?? 0) + 1;
      if (pity[key] >= this.pityLimit(key) && rarity < p.rarity) { rarity = p.rarity; pityHit = true; }
    }
    for (const key of ['s', 'a']) {
      const p = this.balance.pity?.[key];
      if (p && rarity >= p.rarity) pity[key] = 0;
    }
    const spot = this.spotlight();
    const opts = {};
    if (spot && spot.rarity === rarity && this.rng() * 10000 < spot.chance) opts.speciesId = spot.speciesId;
    const child = rollOffspring(this.rng, this.catalog, this.balance, rarity, opts);
    return { child, pityHit, spotlight: !!opts.speciesId };
  }

  // ---------- summon tickets ----------
  ticketForecast() {
    const row = this.balance.ticket?.tableRow ?? 6;
    return this.capWeights(this.balance.breed.levelTable[String(row)]);
  }

  useTicket() {
    if ((this.data.tickets ?? 0) <= 0) throw new GameError('noTicket');
    if (this.data.entities.length >= this.balance.entityMaxCount) throw new GameError('entityLimit');
    const roll = this.rollRecruit(this.ticketForecast());
    this.data.tickets -= 1;
    const result = this.addEntity(roll.child, { autoPlace: true, silent: true });
    this.emit('ticket', { ...result, pityHit: roll.pityHit, spotlight: roll.spotlight });
    return { ...result, pityHit: roll.pityHit, spotlight: roll.spotlight };
  }

  // ---------- character power ----------
  power(e) {
    const p = this.balance.power;
    if (!p || !e) return 0;
    const base = p.byRarity[Math.min(e.level, p.byRarity.length - 1)] ?? 1;
    return base * (1 + (p.gradeBonus ?? 0) * Math.max(0, (e.grade || 1) - 1));
  }

  // Placed characters actually standing in the world (away ones keep their slot but are not there).
  presentOnFloor(floor) {
    return this.entitiesOnFloor(floor).filter((e) => !e.away);
  }

  presentEntities() {
    return this.placedEntities().filter((e) => !e.away);
  }

  floorPower(floor) {
    return this.presentOnFloor(floor).reduce((a, e) => a + this.powerOn(e), 0);
  }

  placedPower() {
    return this.presentEntities().reduce((a, e) => a + this.powerOn(e), 0);
  }

  // ---------- Crew Bonds + Home Turf ----------
  // Characters from the same series on one floor form a crew bond (counted by distinct
  // characters, so copies of one skin do not stack). A character on its own series' world
  // fights on Home Turf. Both multiply power: boss damage, offline training and snack exp.
  seriesOf(e) {
    const s = e && this.speciesOf(e);
    if (!s || s.basic) return null;
    return s.series ?? ((s.anime ?? '').split(' · ').pop() || null);
  }

  stageSeries(floor) {
    const st = this.catalog.theme.stages?.[floor];
    return st ? (st.series ?? st.anime ?? null) : null;
  }

  isHomeTurf(e, floor = e?.floor) {
    const s = this.seriesOf(e);
    return !!s && Number.isInteger(floor) && s === this.stageSeries(floor);
  }

  bondBonus(count) {
    let bonus = 0;
    for (const t of this.balance.bonds?.tiers ?? []) if (count >= t.count) bonus = t.bonus;
    return bonus;
  }

  // Active bonds among a group: [{ series, count, bonus, ids }], strongest first.
  bondsAmong(list) {
    const groups = new Map();
    for (const e of list) {
      const s = this.seriesOf(e);
      if (!s) continue;
      if (!groups.has(s)) groups.set(s, { species: new Set(), ids: [] });
      const g = groups.get(s);
      g.species.add(e.speciesId);
      g.ids.push(e.id);
    }
    return [...groups.entries()]
      .map(([series, g]) => ({ series, count: g.species.size, bonus: this.bondBonus(g.species.size), ids: g.ids }))
      .filter((b) => b.bonus > 0)
      .sort((a, b) => b.count - a.count || a.series.localeCompare(b.series));
  }

  // Cached per floor until the roster changes (the World asks every frame during a raid).
  floorBonds(floor) {
    const rev = `${this.rosterRev ?? 0}:${this.data.entities.length}`;
    if (this.bondCache?.rev !== rev) this.bondCache = { rev, floors: new Map() };
    if (!this.bondCache.floors.has(floor)) this.bondCache.floors.set(floor, this.bondsAmong(this.presentOnFloor(floor)));
    return this.bondCache.floors.get(floor);
  }

  // Home Turf x crew bond (1 for rookies and anyone not placed).
  powerMult(e) {
    if (!e?.placed || e.away || this.isBasic(e)) return 1;
    const cfg = this.balance.bonds ?? {};
    const home = this.isHomeTurf(e) ? (cfg.homeTurfMult ?? 1) : 1;
    const bond = this.floorBonds(e.floor).find((b) => b.ids.includes(e.id));
    return home * (1 + (bond?.bonus ?? 0));
  }

  powerOn(e) {
    return this.power(e) * this.powerMult(e);
  }

  // ---------- Auto-arrange: the strongest line-up for every floor ----------
  // Power a group would have on `floor` (Home Turf and crew bonds included).
  lineupPower(list, floor) {
    const species = new Map();
    for (const e of list) {
      const s = this.seriesOf(e);
      if (!s) continue;
      if (!species.has(s)) species.set(s, new Set());
      species.get(s).add(e.speciesId);
    }
    const home = this.balance.bonds?.homeTurfMult ?? 1;
    return list.reduce((sum, e) => {
      if (this.isBasic(e)) return sum;
      const s = this.seriesOf(e);
      return sum + this.power(e) * (this.isHomeTurf(e, floor) ? home : 1) * (1 + this.bondBonus(s ? species.get(s).size : 0));
    }, 0);
  }

  // Best placement found by a greedy pass then local search (moves, swaps, bench swaps).
  // Away characters and growing rookies keep their cells. Returns { floors: [[ids]], before, after }.
  planArrangement() {
    const n = this.floorCount();
    const cap = this.floorSlots();
    const fixed = this.placedEntities().filter((e) => e.away || this.isGrowing(e));
    const fits = (e) => !(this.isLarge(e) && this.data.tankLevel < this.balance.largeEntityMinTankLevel);
    // the candidate pool: the strongest characters plus anyone who would be on Home Turf
    const pool = this.data.entities
      .filter((e) => !this.isBasic(e) && !e.away && fits(e))
      .sort((a, b) => this.power(b) - this.power(a) || a.acquiredAt - b.acquiredAt);
    const homeFloors = new Set(Array.from({ length: n }, (_, f) => this.stageSeries(f)));
    const top = pool.slice(0, Math.ceil(n * cap * 1.4));
    const extra = pool.slice(top.length).filter((e) => homeFloors.has(this.seriesOf(e))).slice(0, n * cap);
    const cands = [...top, ...extra];

    const floors = Array.from({ length: n }, (_, f) => fixed.filter((e) => e.floor === f));
    const isFixed = new Set(fixed.map((e) => e.id));
    const score = (f) => this.lineupPower(floors[f], f);
    const before = Array.from({ length: n }, (_, f) => this.lineupPower(this.presentOnFloor(f), f)).reduce((a, b) => a + b, 0);

    // greedy: each candidate (strongest first) to the floor where it adds the most
    const placed = new Set();
    for (const e of cands) {
      let best = -1, gain = 0;
      for (let f = 0; f < n; f++) {
        if (floors[f].length >= cap) continue;
        const was = score(f);
        floors[f].push(e);
        const g = score(f) - was;
        floors[f].pop();
        if (g > gain + 1e-9) { gain = g; best = f; }
      }
      if (best >= 0) { floors[best].push(e); placed.add(e.id); }
    }

    // local search until nothing improves (bounded)
    // identical copies (same character, same stars) score the same: try one of each
    const bench = () => { const seen = new Set(); return cands.filter((e) => { const k = e.speciesId + '_' + e.grade; if (placed.has(e.id) || seen.has(k)) return false; seen.add(k); return true; }); };
    for (let pass = 0, improved = true; improved && pass < 400; pass++) {
      improved = false;
      for (let a = 0; a < n; a++) {
        for (let i = 0; i < floors[a].length; i++) {
          const e = floors[a][i];
          if (isFixed.has(e.id)) continue;
          for (let b = 0; b < n; b++) {
            if (b === a) continue;
            const base = score(a) + score(b);
            if (floors[b].length < cap) { // move
              floors[a].splice(i, 1); floors[b].push(e);
              if (score(a) + score(b) > base + 1e-9) { improved = true; i = -1; break; }
              floors[b].pop(); floors[a].splice(i, 0, e);
            }
            for (let j = 0; j < floors[b].length; j++) { // swap
              const o = floors[b][j];
              if (isFixed.has(o.id)) continue;
              floors[a][i] = o; floors[b][j] = e;
              if (score(a) + score(b) > base + 1e-9) { improved = true; break; }
              floors[a][i] = e; floors[b][j] = o;
            }
            if (improved) break;
          }
          if (improved) break;
          for (const c of bench()) { // bring someone in from the bench
            const base = score(a);
            floors[a][i] = c;
            if (score(a) > base + 1e-9) { placed.delete(e.id); placed.add(c.id); improved = true; break; }
            floors[a][i] = e;
          }
          if (improved) break;
        }
        if (improved) break;
      }
    }
    const after = Array.from({ length: n }, (_, f) => score(f)).reduce((a, b) => a + b, 0);
    return { floors: floors.map((list) => list.map((e) => e.id)), before, after };
  }

  // Applies planArrangement(). Returns the previous placement so the UI can undo it.
  autoArrange() {
    const previous = this.data.entities.filter((e) => e.placed).map((e) => ({ id: e.id, floor: e.floor }));
    const plan = this.planArrangement();
    const keep = new Set(plan.floors.flat());
    for (const e of this.data.entities) if (e.placed && !keep.has(e.id) && !e.away) { e.placed = false; delete e.floor; }
    plan.floors.forEach((ids, f) => { for (const id of ids) { const e = this.entity(id); e.placed = true; e.floor = f; } });
    this.emit('placement', null);
    this.checkBondAchievements();
    return { ...plan, previous };
  }

  // Puts everyone back where they stood before an auto-arrange.
  restoreArrangement(previous) {
    const want = new Map(previous.map((p) => [p.id, p.floor]));
    for (const e of this.data.entities) {
      if (e.away) continue;
      if (want.has(e.id)) { e.placed = true; e.floor = want.get(e.id); } else if (e.placed) { e.placed = false; delete e.floor; }
    }
    this.normalizeFloors();
    this.emit('placement', null);
  }

  checkBondAchievements() {
    let best = 0;
    for (let f = 0; f < this.floorCount(); f++) for (const b of this.floorBonds(f)) best = Math.max(best, b.count);
    if (best) this.setAchievement('Bond', best);
  }

  // Placed characters train while the game is closed.
  trainOffline(awayMs) {
    const t = this.balance.training;
    const minutes = Math.min((t?.maxAwayHours ?? 0) * 60, Math.floor(awayMs / MINUTE));
    if (!t || minutes < (t.minAwayMin ?? 0)) return { minutes: 0, exp: 0 };
    let exp = Math.floor(this.placedPower() * t.expPerPowerMin * minutes * (1 + this.soulBonus().exp));
    if (t.maxPctOfLevel) exp = Math.min(exp, Math.round(this.levelNeedOrLast() * t.maxPctOfLevel)); // one night is never a whole level
    const before = this.data.tankExp;
    this.addExp(exp);
    return { minutes, exp: this.data.tankExp - before };
  }

  // ---------- Rift bosses (the World runs the fight, the Game owns HP and rewards) ----------
  bossMaxHp(elite) {
    const b = this.balance.boss;
    const souls = Math.min(this.soul(), this.balance.soul?.maxSouls ?? Infinity);
    const hp = (b.hpBase + b.hpPerLevel * this.data.tankLevel) * (1 + souls * b.hpSoulMult);
    return Math.round(hp * (elite ? b.eliteHpMult : 1));
  }

  bossDamageMult() {
    return 1 + this.soulBonus().boss;
  }

  recordBossHit() {
    this.questProgress('bossTaps', 1);
  }

  // Clear grade from the share of the clock used: S under 40%, A under 60%, B under 80%.
  bossGrade(t, dur) {
    const k = dur > 0 ? t / dur : 1;
    return k < 0.4 ? 'S' : k < 0.6 ? 'A' : k < 0.8 ? 'B' : 'C';
  }

  // `info` = { bossId, t, dur } from the World. Older callers pass only `elite`.
  defeatBoss(elite, info = {}) {
    const b = this.balance.boss;
    const grade = info.dur ? this.bossGrade(info.t ?? info.dur, info.dur) : 'C';
    const gradeMult = b.gradeExpMult?.[grade] ?? 1;
    const mult = (elite ? b.eliteRewardMult : 1) * gradeMult;
    const exp = this.gainExp(this.scaledExp(b.expBase + b.expPerLevel * this.data.tankLevel, b.expPctOfLevel) * mult);
    let hearts = 0, tickets = 0, firstClear = false;
    if (this.rng() < b.heartChance * (elite ? 2 : 1)) { hearts = elite ? 2 : 1; this.addHearts(hearts); }
    if (elite && this.rng() < b.ticketChanceElite) tickets += 1;
    if (info.bossId) {
      const log = (this.data.bossLog ??= {});
      const rec = (log[info.bossId] ??= { wins: 0, best: null, bestGrade: null, elite: 0 });
      firstClear = rec.wins === 0;
      if (firstClear) tickets += b.firstClearTickets ?? 0;
      rec.wins += 1;
      if (elite) rec.elite += 1;
      if (info.t != null && (rec.best == null || info.t < rec.best)) rec.best = Math.round(info.t * 10) / 10;
      if (!rec.bestGrade || 'SABC'.indexOf(grade) < 'SABC'.indexOf(rec.bestGrade)) rec.bestGrade = grade;
    }
    this.data.tickets += tickets;
    this.data.stats.bossWins = (this.data.stats.bossWins ?? 0) + 1;
    this.bumpAchievement('Boss', 1);
    this.questProgress('boss', 1);
    const out = { exp, hearts, tickets, elite, grade, firstClear };
    this.emit('bossDefeated', out);
    return out;
  }

  // ---------- daily quests ----------
  quests() {
    const q = this.data.quests;
    const today = this.dayKey();
    if (q.day !== today) {
      const cfg = this.balance.quests;
      const rng = mulberry32(hashString(`quests:${today}`));
      const pool = (cfg?.pool ?? []).filter((x) => x.type !== 'merge' || this.data.tankLevel >= 3);
      const list = [];
      while (list.length < (cfg?.perDay ?? 0) && pool.length) list.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      this.data.quests = {
        day: today,
        bonusClaimed: false,
        list: list.map((x) => ({ type: x.type, goal: x.goal, label: x.label.replace('{n}', x.goal), progress: 0, claimed: false })),
      };
    }
    return this.data.quests;
  }

  questProgress(type, n) {
    if (!this.data?.quests || !this.balance.quests) return;
    let changed = false;
    for (const x of this.quests().list) {
      if (x.type !== type || x.progress >= x.goal) continue;
      x.progress = Math.min(x.goal, x.progress + n);
      changed = true;
      if (x.progress >= x.goal) this.emit('questDone', x);
    }
    if (changed) this.emit('quest', type);
  }

  questReward() {
    const c = this.balance.quests;
    return { exp: this.scaledExp(c.expBase + c.expPerLevel * this.data.tankLevel, c.expPctOfLevel), hearts: c.heartsEach ?? 0 };
  }

  claimQuest(index) {
    const x = this.quests().list[index];
    if (!x || x.claimed) throw new GameError('alreadyClaimed');
    if (x.progress < x.goal) throw new GameError('questNotDone');
    const r = this.questReward();
    x.claimed = true;
    this.addExp(r.exp);
    this.addHearts(r.hearts);
    this.bumpAchievement('Quest', 1);
    this.emit('questClaimed', { quest: x, reward: r });
    return r;
  }

  questBonusReady() {
    const q = this.quests();
    return !q.bonusClaimed && q.list.length > 0 && q.list.every((x) => x.claimed);
  }

  claimQuestBonus() {
    if (!this.questBonusReady()) throw new GameError('questNotDone');
    const n = this.balance.quests.bonusTickets ?? 1;
    this.data.quests.bonusClaimed = true;
    this.data.tickets += n;
    this.emit('questBonus', { tickets: n });
    return n;
  }

  questsClaimable() {
    return this.quests().list.filter((x) => !x.claimed && x.progress >= x.goal).length + (this.questBonusReady() ? 1 : 0);
  }

  // ---------- nicknames (new feature) ----------
  rename(id, nickname) {
    const e = this.entity(id);
    e.nickname = nickname.trim().slice(0, 24) || undefined;
    this.emit('rename', e);
  }

  // Called every frame / on load. Breed hearts refill while closed too
  // (GameDataManager.CheckBreedTimestamp).
  tick() {
    const d = this.data;
    const { heartRefillSec } = this.balance.breed;
    const heartsMax = this.heartsMax();
    const t = this.now();
    if (d.hearts >= heartsMax) { // bonus hearts from daily gifts can exceed the max
      d.heartTimestamp = t;
      return;
    }
    const elapsed = t - d.heartTimestamp;
    const step = heartRefillSec * 1000;
    if (elapsed >= step) {
      const gained = Math.floor(elapsed / step);
      d.hearts = Math.min(heartsMax, d.hearts + gained);
      d.heartTimestamp = d.hearts >= heartsMax ? t : d.heartTimestamp + gained * step;
      this.emit('hearts', d.hearts);
    }
  }

  heartSecondsLeft() {
    const d = this.data;
    if (d.hearts >= this.heartsMax()) return 0;
    const step = this.balance.breed.heartRefillSec * 1000;
    return Math.max(0, Math.ceil((d.heartTimestamp + step - this.now()) / 1000));
  }

  // ---------- lookups ----------
  entity(id) {
    return this.data.entities.find((e) => e.id === id);
  }

  speciesOf(e) {
    return this.catalog.species.get(e.speciesId);
  }

  isBasic(e) {
    return e.speciesId === this.catalog.basicId;
  }

  isLarge(e) {
    return !!this.speciesOf(e)?.large;
  }

  placedEntities() {
    return this.data.entities.filter((e) => e.placed);
  }

  tankRow() {
    return tankLevelRow(this.balance, this.data.tankLevel);
  }

  // ---------- floors (one per unlocked world, stacked bottom to top) ----------
  floorCountAt(level) {
    const stages = this.catalog.theme.stages ?? [];
    return Math.max(1, stages.filter((st) => level >= st.minLevel).length);
  }

  floorCount() {
    return this.floorCountAt(this.data.tankLevel);
  }

  floorSlots() {
    return this.balance.floors?.slots ?? 5;
  }

  entitiesOnFloor(floor) {
    return this.data.entities.filter((e) => e.placed && e.floor === floor);
  }

  floorFree(floor) {
    return this.floorSlots() - this.entitiesOnFloor(floor).length;
  }

  // `prefer` if it has room, else the lowest floor with room; -1 when the tower is full.
  freeFloor(prefer) {
    if (Number.isInteger(prefer) && prefer >= 0 && prefer < this.floorCount() && this.floorFree(prefer) > 0) return prefer;
    for (let f = 0; f < this.floorCount(); f++) if (this.floorFree(f) > 0) return f;
    return -1;
  }

  placeCapacity() {
    return this.floorCount() * this.floorSlots();
  }

  // ---------- exp / tank level ----------
  maxLevel() {
    return this.balance.tankLevels[this.balance.tankLevels.length - 1].level;
  }

  expProgress() {
    const lvl = this.data.tankLevel;
    const start = this.levelStartExp(lvl);
    const need = this.levelStartExp(lvl + 1) - start;
    return { current: this.data.tankExp - start, need, isMax: lvl >= this.maxLevel() };
  }

  addExp(amount) {
    if (amount <= 0) return;
    const cap = this.levelStartExp(this.maxLevel());
    this.data.tankExp = Math.min(cap, this.data.tankExp + amount);
    this.emit('exp', this.data.tankExp);
  }

  canLevelUp() {
    const p = this.expProgress();
    return !p.isMax && p.current >= p.need;
  }

  // Manual level up like UIHome.TankLevelUp -> GameDataManager.UpgradeTankLevel.
  levelUp() {
    if (!this.canLevelUp()) throw new GameError('notReady');
    this.data.tankLevel += 1;
    const rewards = this.grantLevelRewards(this.data.tankLevel);
    this.bumpAchievement('Tank', 1);
    this.emit('levelUp', { level: this.data.tankLevel, rewards });
    return rewards;
  }

  grantLevelRewards(level) {
    const row = tankLevelRow(this.balance, level);
    const rewards = { entities: [], decor: [] };
    if (row.refillHearts && this.data.hearts < this.heartsMax()) {
      this.data.hearts = this.heartsMax();
      this.data.heartTimestamp = this.now();
    }
    // A newly unlocked world always brings one rookie in that world's look; in a later life only
    // if you no longer own one, so Reincarnation does not pile up rookies. Never past the roster limit.
    const newWorld = (this.catalog.theme.stages ?? []).findIndex((st) => st.minLevel === level);
    if (row.rewardBasic || (newWorld >= 0 && this.catalog.species.get(this.catalog.basicId).looks[newWorld])) {
      const look = newWorld >= 0 ? newWorld : this.randomRookieLook();
      const rookie = this.rookie(look);
      const owned = this.soul() > 0 && this.data.entities.some((e) => e.variantId === rookie.variantId);
      if (!owned && this.hasRoom()) {
        const { entity } = this.addEntity(rookie, { autoPlace: true, silent: true, floor: look });
        rewards.entities.push(entity);
      }
    }
    if (this.worldProps(0).length) {
      // every world owns its props (theme decorations[].world): a new floor arrives furnished
      if (newWorld >= 0) rewards.decor.push(...this.grantWorldProps(newWorld));
    } else {
      const locked = [...this.catalog.decorations.values()].filter((d) => !this.data.unlockedDecor.includes(d.id));
      for (const def of locked.slice(0, row.rewardDecor ?? 0)) {
        this.data.unlockedDecor.push(def.id);
        rewards.decor.push(this.addDecor(def.id, Math.max(0, newWorld)));
      }
    }
    return rewards;
  }

  // Props that belong to the world on this floor.
  worldProps(floor) {
    const id = this.catalog.theme.stages?.[floor]?.id;
    return id ? [...this.catalog.decorations.values()].filter((d) => d.world === id) : [];
  }

  // Unlock and place every prop of a floor's world that is not owned yet, spread across it.
  grantWorldProps(floor) {
    const missing = this.worldProps(floor).filter((d) => !this.data.unlockedDecor.includes(d.id));
    return missing.map((def, i) => {
      this.data.unlockedDecor.push(def.id);
      const x = (i + 0.5) / missing.length * 0.8 + 0.1 + (this.rng() - 0.5) * 0.06;
      return this.addDecor(def.id, floor, x);
    });
  }

  // Older saves: furnish every floor already open with the props of its world.
  grantMissingWorldProps() {
    for (let f = 0; f < this.floorCount(); f++) this.grantWorldProps(f);
  }

  // ---------- rookies (one look per unlocked world) ----------
  rookie(look = 0) {
    const basic = this.catalog.species.get(this.catalog.basicId);
    const index = basic.looks[look] ? look : 0;
    return { speciesId: basic.id, grade: 0, variantId: `${basic.id}_0_${index}` };
  }

  // Worlds unlocked so far that have a rookie look.
  unlockedRookieLooks() {
    const basic = this.catalog.species.get(this.catalog.basicId);
    const out = (this.catalog.theme.stages ?? [])
      .map((st, i) => (this.data.tankLevel >= st.minLevel && basic.looks[i] ? i : -1))
      .filter((i) => i >= 0);
    return out.length ? out : [0];
  }

  randomRookieLook() {
    const pool = this.unlockedRookieLooks();
    return pool[Math.floor(this.rng() * pool.length)];
  }

  // ---------- entities ----------
  addEntity({ speciesId, grade, variantId }, { autoPlace = true, cooldownMin = 0, silent = false, floor } = {}) {
    if (this.data.entities.length >= this.balance.entityMaxCount) throw new GameError('entityLimit');
    const species = this.catalog.species.get(speciesId);
    const basic = speciesId === this.catalog.basicId;
    const e = {
      id: `E${this.data.nextId++}`,
      speciesId,
      variantId,
      grade,
      level: species.rarity,
      growth: basic ? 0 : this.balance.growth.max,
      breedCount: 0,
      breedMax: basic ? -1 : (this.balance.breed.breedMaxCount[species.rarity] ?? 3),
      placed: false,
      locked: false,
      cooldownUntil: cooldownMin > 0 ? this.now() + cooldownMin * MINUTE : 0,
      acquiredAt: this.now(),
    };
    this.data.entities.push(e);
    const isNew = this.recordCollection(e);
    if (autoPlace) {
      const f = this.freeFloor(floor);
      if (f >= 0 && this.canPlace(e, f).ok) { e.placed = true; e.floor = f; }
    }
    this.checkRarityAchievements(e);
    if (!silent) this.emit('entityAdded', { entity: e, isNew });
    return { entity: e, isNew };
  }

  hasRoom(n = 1) {
    return this.data.entities.length + n <= this.balance.entityMaxCount;
  }

  removeEntities(ids) {
    const set = new Set(ids);
    this.data.entities = this.data.entities.filter((e) => !set.has(e.id));
    this.emit('entitiesRemoved', ids);
  }

  // ---------- send home (frees roster space for exp) ----------
  releaseBlockReason(e) {
    if (!e) return 'missing';
    if (e.away) return 'onExpedition';
    if (e.locked) return 'locked';
    return null;
  }

  releaseExp(ids) {
    const per = this.balance.release?.expPerPower ?? 0;
    return Math.round(ids.reduce((a, id) => a + this.power(this.entity(id)), 0) * per);
  }

  // Characters go back to their world. The Book keeps every skin you found; you get exp for their power.
  release(ids) {
    ids = [...new Set(ids)];
    if (!ids.length) throw new GameError('needMaterial');
    for (const id of ids) {
      const reason = this.releaseBlockReason(this.entity(id));
      if (reason) throw new GameError(reason);
    }
    const exp = this.gainExp(this.releaseExp(ids));
    this.removeEntities(ids);
    this.data.stats.released = (this.data.stats.released ?? 0) + ids.length;
    this.emit('released', { count: ids.length, exp });
    return { count: ids.length, exp };
  }

  // Characters that are safe to send home in bulk: unplaced, unlocked spares (an extra copy of a
  // skin you keep anyway) up to `maxRarity`, plus unplaced rookies beyond one per look.
  // Spares with recruits left are kept unless `includeFresh`.
  releasableIds({ maxRarity = 2, includeFresh = false } = {}) {
    const spares = this.spareIds();
    const out = this.data.entities
      .filter((e) => !e.placed && !e.locked && !e.away && !this.isBasic(e) && e.level <= maxRarity && spares.has(e.id))
      .filter((e) => includeFresh || (e.breedMax >= 0 && e.breedCount >= e.breedMax))
      .map((e) => e.id);
    const seen = new Set();
    for (const e of this.data.entities.filter((x) => this.isBasic(x)).sort((a, b) => b.placed - a.placed || b.growth - a.growth)) {
      if (!seen.has(e.variantId) || e.placed || e.locked) { seen.add(e.variantId); continue; }
      out.push(e.id);
    }
    return out;
  }

  recordCollection(e) {
    const c = this.data.collection;
    const newSpecies = !c.species[e.speciesId];
    const newVariant = !c.variants[e.variantId];
    c.species[e.speciesId] = true;
    c.variants[e.variantId] = true;
    if (newSpecies && !this.isBasic(e)) {
      const count = Object.keys(c.species).filter((id) => id !== this.catalog.basicId).length;
      this.setAchievement('Species', count);
    }
    return newVariant;
  }

  // `floor` omitted = any floor with room.
  canPlace(e, floor) {
    if (e.away) return { ok: false, reason: 'onExpedition' };
    if (e.placed) return { ok: false, reason: 'alreadyPlaced' };
    if (this.isLarge(e) && this.data.tankLevel < this.balance.largeEntityMinTankLevel) {
      return { ok: false, reason: 'tankLvLimitLarge' };
    }
    if (floor == null) return this.freeFloor() >= 0 ? { ok: true } : { ok: false, reason: 'noPlaceSlot' };
    if (!(floor >= 0 && floor < this.floorCount())) return { ok: false, reason: 'floorLocked' };
    if (this.floorFree(floor) <= 0) return { ok: false, reason: 'floorFull' };
    return { ok: true };
  }

  place(id, floor) {
    const e = this.entity(id);
    const target = floor ?? this.freeFloor();
    const check = this.canPlace(e, target < 0 ? undefined : target);
    if (!check.ok) throw new GameError(check.reason);
    e.placed = true;
    e.floor = target;
    this.emit('placement', e);
    this.checkBondAchievements();
  }

  // Move a placed character to another floor (placing it if it was in the inventory).
  moveToFloor(id, floor) {
    const e = this.entity(id);
    if (!e.placed) return this.place(id, floor);
    if (e.floor === floor) return;
    if (e.away) throw new GameError('onExpedition');
    if (!(floor >= 0 && floor < this.floorCount())) throw new GameError('floorLocked');
    if (this.floorFree(floor) <= 0) throw new GameError('floorFull');
    e.floor = floor;
    this.emit('placement', e);
    this.checkBondAchievements();
  }

  unplace(id) {
    const e = this.entity(id);
    e.placed = false;
    delete e.floor;
    this.emit('placement', e);
  }

  toggleLock(id) {
    const e = this.entity(id);
    e.locked = !e.locked;
    this.emit('lock', e);
  }

  // ---------- growth (idle loop) ----------
  // Fish.IsEatPlankton: growing rookies eat to grow. Rebalanced: everyone else
  // (grown rookies and characters) snacks on food too, for exp only.
  isGrowing(e) {
    return this.isBasic(e) && e.growth < this.balance.growth.max;
  }

  canEat(e) {
    return !!e && (this.isGrowing(e) || !!this.balance.snack);
  }

  // Seconds between two meals for this entity (growing rookies eat more often).
  eatCooldownFor(e) {
    const sec = this.isGrowing(e) ? this.balance.growth.eatCooldownSec : (this.balance.snack?.cooldownSec ?? this.balance.growth.eatCooldownSec);
    return sec / this.feverSpeed();
  }

  growthStage(e) {
    if (!this.isBasic(e)) return 2;
    const { mid, max } = this.balance.growth;
    return e.growth >= max ? 2 : e.growth >= mid ? 1 : 0;
  }

  // Plankton.TryEat -> Fish.GrowthUp (+1 growth) and GameDataManager.AddExp(1).
  feed(id) {
    const e = this.entity(id);
    if (!e || !this.canEat(e)) return false;
    if (!this.isGrowing(e)) { // snack: exp only, more for rarer characters
      const table = this.balance.snack.expByRarity;
      this.gainExp((table[Math.min(e.level, table.length - 1)] ?? 1) * this.powerMult(e));
      this.questProgress('feed', 1);
      return true;
    }
    e.growth += 1;
    this.gainExp(this.balance.growth.expPerEat);
    this.questProgress('feed', 1);
    if (e.growth >= this.balance.growth.max) this.bumpAchievement('Raise', 1);
    this.emit('growth', e);
    return true;
  }

  // A rare golden onigiri: whoever eats it brings in a burst of exp.
  eatGolden() {
    const f = this.balance.food;
    const exp = this.gainExp(this.scaledExp(f.goldenExp ?? 10, f.goldenExpPctOfLevel ?? 0));
    this.bumpAchievement('Golden', 1);
    this.questProgress('golden', 1);
    this.emit('golden', { exp });
    return exp;
  }

  // ---------- Expeditions (the bench goes on timed missions, also while the game is closed) ----------
  expeditionSlots() {
    let n = 0;
    for (const row of this.balance.expeditions?.slotsByLevel ?? []) if (this.data.tankLevel >= row.minLevel) n = Math.max(n, row.slots);
    return n;
  }

  expeditionDuration(id) {
    return (this.balance.expeditions?.durations ?? []).find((d) => d.id === id) ?? null;
  }

  expeditionBlockReason(e) {
    if (!e) return 'missing';
    if (this.isBasic(e)) return 'basicNotAllowed';
    if (e.away) return 'onExpedition';
    if (e.cooldownUntil > this.now()) return 'cooldown';
    return null;
  }

  // What a party would bring back from world `dest` on duration `durId`. Party bonds and
  // members visiting their own world raise the haul; exp is capped at a share of the level.
  expeditionForecast(ids, dest, durId) {
    const cfg = this.balance.expeditions;
    const dur = this.expeditionDuration(durId);
    const party = ids.map((id) => this.entity(id)).filter(Boolean);
    if (!cfg || !dur || !party.length) return null;
    const home = party.filter((e) => this.isHomeTurf(e, dest)).length;
    const bonds = this.bondsAmong(party);
    const bond = bonds.reduce((a, b) => Math.max(a, b.bonus), 0);
    const power = party.reduce((a, e) => a + this.power(e), 0) * (1 + bond) * (1 + (cfg.homeBonus ?? 0) * home);
    const raw = power * (cfg.expPerPowerMin ?? 0) * dur.min;
    const exp = Math.round(Math.max(dur.flat ?? 0, Math.min(raw, this.levelNeedOrLast() * (dur.capPct ?? 1))));
    const ticket = dur.ticketChance ? Math.min(cfg.maxTicketChance ?? 1, dur.ticketChance + home * (cfg.homeTicketBonus ?? 0)) : 0;
    return { exp, power, home, bonds, heartChance: dur.heartChance ?? 0, ballChance: dur.ballChance ?? 0, ticketChance: ticket, minutes: dur.min };
  }

  sendExpedition(ids, dest, durId) {
    const cfg = this.balance.expeditions;
    ids = [...new Set(ids)];
    const dur = this.expeditionDuration(durId);
    if (!cfg || !dur) throw new GameError('badExpedition');
    if (!ids.length || ids.length > (cfg.partyMax ?? 3)) throw new GameError('partySize');
    if (!(dest >= 0 && dest < this.floorCount())) throw new GameError('floorLocked');
    if (this.data.expeditions.length >= this.expeditionSlots()) throw new GameError('noExpeditionSlot');
    for (const id of ids) {
      const reason = this.expeditionBlockReason(this.entity(id));
      if (reason) throw new GameError(reason);
    }
    const t = this.now();
    const x = { id: `X${this.data.nextId++}`, dest, dur: durId, ids, start: t, end: t + dur.min * MINUTE };
    for (const id of ids) {
      const e = this.entity(id);
      // placed members keep their cell on the floor (reserved, shown as away) and step back into it on return
      e.away = x.id;
    }
    this.data.expeditions.push(x);
    this.emit('expedition', { kind: 'sent', expedition: x });
    return x;
  }

  expeditionsReady() {
    return this.data.expeditions.filter((x) => x.end <= this.now()).length;
  }

  // Brings the party home: the haul when the time is up, nothing when called back early.
  finishExpedition(xid, { early = false } = {}) {
    const i = this.data.expeditions.findIndex((x) => x.id === xid);
    if (i < 0) throw new GameError('missing');
    const x = this.data.expeditions[i];
    const done = x.end <= this.now();
    if (!done && !early) throw new GameError('expeditionNotDone');
    const party = x.ids.map((id) => this.entity(id)).filter(Boolean);
    const out = { expedition: x, early: !done, exp: 0, hearts: 0, tickets: 0, ball: false, shenron: false, ids: party.map((e) => e.id) };
    if (done) {
      const f = this.expeditionForecast(out.ids, x.dest, x.dur);
      if (f) {
        out.exp = this.gainExp(f.exp);
        if (this.rng() < f.heartChance) { out.hearts = this.rng() < 0.3 ? 2 : 1; this.addHearts(out.hearts); }
        if (this.rng() < f.ticketChance) { out.tickets = 1; this.data.tickets += 1; }
        if (this.rng() < f.ballChance) { out.ball = true; out.shenron = this.addDragonBall(); }
      }
      this.bumpAchievement('Expedition', 1);
      this.questProgress('expedition', 1);
    }
    for (const e of party) delete e.away;
    out.returned = party.filter((e) => e.placed).map((e) => ({ id: e.id, floor: e.floor }));
    this.data.expeditions.splice(i, 1);
    this.emit('expedition', { kind: 'returned', ...out });
    if (out.returned.length) this.checkBondAchievements();
    if (out.shenron) this.emit('shenron', { shenron: true });
    return out;
  }

  claimAllExpeditions() {
    return this.data.expeditions.filter((x) => x.end <= this.now()).map((x) => this.finishExpedition(x.id));
  }

  // ---------- Rift Depths (dungeon): a push-your-luck climb ----------
  // Spend a key, pick a party, then at every depth choose one of three doors. Battles cost
  // party HP; retreat any time to keep the loot, fall and keep only part of it.
  dungeonCfg() {
    return this.balance.dungeon;
  }

  // Keys recharge over time, also while the game is closed.
  dungeonKeys() {
    const cfg = this.dungeonCfg();
    const dg = this.data.dungeon;
    if (!cfg) return 0;
    const step = cfg.keyRechargeHours * 3_600_000;
    if (dg.keys >= cfg.keysMax) { dg.keyTs = this.now(); return dg.keys; }
    const gained = Math.floor((this.now() - dg.keyTs) / step);
    if (gained > 0) {
      dg.keys = Math.min(cfg.keysMax, dg.keys + gained);
      dg.keyTs = dg.keys >= cfg.keysMax ? this.now() : dg.keyTs + gained * step;
    }
    return dg.keys;
  }

  dungeonKeySecondsLeft() {
    const cfg = this.dungeonCfg();
    if (!cfg || this.dungeonKeys() >= cfg.keysMax) return 0;
    return Math.max(0, Math.ceil((this.data.dungeon.keyTs + cfg.keyRechargeHours * 3_600_000 - this.now()) / 1000));
  }

  dungeonBlockReason(e) {
    if (!e) return 'missing';
    if (this.isBasic(e)) return 'basicNotAllowed';
    if (e.away) return 'onExpedition';
    return null;
  }

  // Party power for the run: base power x the party's own crew bond (no Home Turf down here).
  dungeonPartyPower(ids) {
    const party = ids.map((id) => this.entity(id)).filter(Boolean);
    const bond = this.bondsAmong(party).reduce((a, b) => Math.max(a, b.bonus), 0);
    return party.reduce((a, e) => a + this.power(e), 0) * (1 + bond);
  }

  // Enemy strength at a depth: grows each floor and with the world level, so a strong team
  // dives deep but every run eventually turns dangerous.
  dungeonEnemyPower(depth, kind = 'battle') {
    const cfg = this.dungeonCfg();
    const base = (cfg.enemyBase + cfg.enemyPerLevel * this.data.tankLevel) * cfg.enemyGrowth ** (depth - 1);
    return base * (cfg.kinds[kind]?.enemyMult ?? 1);
  }

  // Expected HP a fight costs (the door shows this before you pick).
  dungeonDamage(run, kind, depth = run.depth) {
    const cfg = this.dungeonCfg();
    const ratio = this.dungeonEnemyPower(depth, kind) / Math.max(1, run.power * (1 + run.powerBonus));
    return Math.max(cfg.minDamage, Math.round(cfg.damageScale * ratio * (cfg.kinds[kind]?.damageMult ?? 1)));
  }

  dungeonLootExp(kind, depth) {
    const cfg = this.dungeonCfg();
    const per = this.scaledExp(cfg.expBase + cfg.expPerLevel * this.data.tankLevel, cfg.expPctOfLevel);
    return Math.round(per * (1 + (depth - 1) * cfg.expDepthGrowth) * (cfg.kinds[kind]?.lootMult ?? 0));
  }

  // The three doors at a depth (fixed for the run, so re-opening the tab never rerolls them).
  dungeonDoors(run) {
    const cfg = this.dungeonCfg();
    if (run.depth % cfg.guardianEvery === 0) return ['guardian'];
    const rng = mulberry32(hashString(`${run.seed}:${run.depth}`));
    const pool = Object.entries(cfg.kinds).filter(([k, v]) => k !== 'guardian' && v.weight > 0 && !(k === 'shrine' && run.blessings.length >= cfg.maxBlessings));
    const doors = [];
    while (doors.length < 3 && pool.length) {
      const total = pool.reduce((a, [, v]) => a + v.weight, 0);
      let r = rng() * total;
      const i = pool.findIndex(([, v]) => (r -= v.weight) < 0);
      doors.push(pool.splice(Math.max(0, i), 1)[0][0]);
    }
    if (!doors.includes('battle') && !doors.includes('elite')) doors[0] = 'battle'; // every depth can be fought through
    return doors;
  }

  // Preview of one door for the UI: what it costs and what it gives.
  dungeonDoorPreview(kind) {
    const run = this.data.dungeon.run;
    const cfg = this.dungeonCfg();
    const k = cfg.kinds[kind];
    const fight = !!k.enemyMult;
    return {
      kind,
      fight,
      damage: fight ? this.dungeonDamage(run, kind) : 0,
      heal: k.heal ?? 0,
      exp: Math.round(this.dungeonLootExp(kind, run.depth) * (1 + run.lootBonus)),
      enemy: fight ? Math.round(this.dungeonEnemyPower(run.depth, kind)) : 0,
      heartChance: k.heartChance ?? 0,
      ticketChance: k.ticketChance ?? 0,
      ballChance: k.ballChance ?? 0,
    };
  }

  startDungeon(ids) {
    const cfg = this.dungeonCfg();
    ids = [...new Set(ids)];
    if (!cfg) throw new GameError('badExpedition');
    if (this.data.dungeon.run) throw new GameError('dungeonRunning');
    if (!ids.length || ids.length > cfg.partyMax) throw new GameError('partySize');
    for (const id of ids) {
      const reason = this.dungeonBlockReason(this.entity(id));
      if (reason) throw new GameError(reason);
    }
    if (this.dungeonKeys() <= 0) throw new GameError('noDungeonKey');
    this.data.dungeon.keys -= 1;
    this.data.dungeon.runs += 1;
    this.data.dungeon.run = {
      seed: `${this.now()}:${this.data.nextId++}`,
      ids,
      power: this.dungeonPartyPower(ids),
      depth: 1,
      hp: cfg.hp,
      hpMax: cfg.hp,
      powerBonus: 0,
      lootBonus: 0,
      blessings: [],
      loot: { exp: 0, hearts: 0, tickets: 0, balls: 0 },
      log: [],
    };
    this.emit('dungeon', { kind: 'start' });
    return this.data.dungeon.run;
  }

  // Open one of this depth's doors.
  chooseDungeonDoor(index) {
    const cfg = this.dungeonCfg();
    const run = this.data.dungeon.run;
    if (!run) throw new GameError('noDungeonRun');
    const kind = this.dungeonDoors(run)[index];
    if (!kind) throw new GameError('missing');
    const k = cfg.kinds[kind];
    const rng = mulberry32(hashString(`${run.seed}:${run.depth}:open`));
    const out = { kind, depth: run.depth, damage: 0, heal: 0, exp: 0, hearts: 0, tickets: 0, balls: 0, blessing: null, fell: false };
    if (k.enemyMult) {
      out.damage = Math.max(1, Math.round(this.dungeonDamage(run, kind) * (0.8 + rng() * 0.4)));
      run.hp = Math.max(0, run.hp - out.damage);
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
    out.exp = Math.round(this.dungeonLootExp(kind, run.depth) * (1 + run.lootBonus));
    if (rng() < (k.heartChance ?? 0)) out.hearts = 1;
    if (rng() < (k.ticketChance ?? 0)) out.tickets = 1;
    if (rng() < (k.ballChance ?? 0)) out.balls = 1;
    run.loot.exp += out.exp;
    run.loot.hearts += out.hearts;
    run.loot.tickets += out.tickets;
    run.loot.balls += out.balls;
    if (k.enemyMult) this.questProgress('dungeon', 1);
    run.log.unshift(out);
    run.log.length = Math.min(run.log.length, 6);
    run.depth += 1;
    this.data.dungeon.best = Math.max(this.data.dungeon.best, run.depth - 1);
    this.setAchievement('Dungeon', run.depth - 1);
    this.emit('dungeon', { kind: 'door', out });
    return out;
  }

  // Leave with the loot (retreat), or after falling with the share the rules allow.
  endDungeon({ fell = false } = {}) {
    const cfg = this.dungeonCfg();
    const dg = this.data.dungeon;
    const run = dg.run;
    if (!run) throw new GameError('noDungeonRun');
    const keep = fell ? cfg.fallKeep : 1;
    const loot = {
      exp: Math.floor(run.loot.exp * keep),
      hearts: Math.floor(run.loot.hearts * keep),
      tickets: Math.floor(run.loot.tickets * keep),
      balls: Math.floor(run.loot.balls * keep),
    };
    const reached = run.depth - 1;
    // first time reaching a milestone depth: summon tickets, kept even if the run fell
    const milestones = cfg.milestones.filter((m) => reached >= m.depth && !dg.milestones.includes(m.depth));
    for (const m of milestones) { dg.milestones.push(m.depth); loot.tickets += m.tickets; }
    const exp = this.gainExp(loot.exp);
    this.addHearts(loot.hearts);
    this.data.tickets += loot.tickets;
    let shenron = false;
    for (let i = 0; i < loot.balls; i++) shenron = this.addDragonBall() || shenron;
    dg.run = null;
    const out = { fell, reached, keep, exp, hearts: loot.hearts, tickets: loot.tickets, balls: loot.balls, milestones: milestones.map((m) => m.depth) };
    this.emit('dungeon', { kind: 'end', ...out });
    if (shenron) this.emit('shenron', { shenron: true });
    return out;
  }

  recordTap() {
    this.bumpAchievement('Tap', 1);
    this.questProgress('tap', 1);
  }

  // ---------- breeding ----------
  breedBlockReason(e) {
    if (!e) return 'missing';
    if (e.locked) return 'locked';
    if (e.away) return 'onExpedition';
    if (this.isBasic(e) && e.growth < this.balance.growth.max) return 'growing';
    if (e.breedMax >= 0 && e.breedCount >= e.breedMax) return 'noBreedsLeft';
    if (e.cooldownUntil > this.now()) return 'cooldown';
    return null;
  }

  breedForecastFor(ids) {
    return this.capWeights(breedForecast(this.balance, ids.map((id) => this.entity(id).level)));
  }

  breed(idA, idB) {
    if (idA === idB) throw new GameError('sameEntity');
    if (this.data.hearts <= 0) throw new GameError('breedCountEmpty');
    if (this.data.entities.length >= this.balance.entityMaxCount) throw new GameError('entityLimit');
    const parents = [this.entity(idA), this.entity(idB)];
    for (const p of parents) {
      const reason = this.breedBlockReason(p);
      if (reason) throw new GameError(reason);
    }

    const roll = this.rollRecruit(breedForecast(this.balance, parents.map((p) => p.level)));
    const child = roll.child;

    const { parentCooldownMin, childCooldownMin, expPerNonBasicParent, expPerBreed = 0 } = this.balance.breed;
    const heartsMax = this.heartsMax();
    for (const p of parents) {
      if (p.breedMax >= 0) p.breedCount += 1;
      p.cooldownUntil = this.now() + parentCooldownMin * MINUTE;
    }
    if (this.data.hearts >= heartsMax) this.data.heartTimestamp = this.now();
    this.data.hearts -= 1;

    const result = this.addEntity(child, { autoPlace: true, cooldownMin: childCooldownMin, silent: true });
    const nonBasic = parents.filter((p) => !this.isBasic(p)).length;
    this.gainExp(expPerBreed + nonBasic * expPerNonBasicParent);
    this.bumpAchievement('Breed', 1);
    this.questProgress('breed', 1);
    this.emit('bred', { parents, ...result, pityHit: roll.pityHit, spotlight: roll.spotlight });
    return { ...result, pityHit: roll.pityHit, spotlight: roll.spotlight };
  }

  // ---------- merging ----------
  mergeBlockReason(e) {
    if (!e) return 'missing';
    if (this.isBasic(e)) return 'basicNotAllowed';
    if (e.locked) return 'locked';
    if (e.away) return 'onExpedition';
    if (this.speciesOf(e).craftOnly) return 'craftOnly';
    return null;
  }

  mergeForecastFor(ids) {
    return this.capWeights(mergeForecast(ids.map((id) => this.entity(id).level)));
  }

  merge(ids) {
    const count = this.balance.merge.materialCount;
    if (ids.length !== count || new Set(ids).size !== count) throw new GameError('needMaterial');
    const mats = ids.map((id) => this.entity(id));
    for (const m of mats) {
      const reason = this.mergeBlockReason(m);
      if (reason) throw new GameError(reason);
    }
    const rarity = rollRarity(this.rng, this.capWeights(mergeForecast(mats.map((m) => m.level))));
    const child = rollOffspring(this.rng, this.catalog, this.balance, rarity);
    this.removeEntities(ids);
    const result = this.addEntity(child, { autoPlace: true, silent: true });
    this.bumpAchievement('Merge', 1);
    this.questProgress('merge', 1);
    this.emit('merged', { materials: mats, ...result });
    return result;
  }

  // UIMerge.AutoParent: fill with the lowest-rarity usable entities first.
  autoSelectMaterials({ excludePlaced = false, onlyUnbreedable = false, onlySpares = false } = {}, { exclude = [], limit } = {}) {
    const skip = new Set(exclude);
    const count = limit ?? this.balance.merge.materialCount;
    const spares = onlySpares ? this.spareIds() : null;
    const pool = this.data.entities
      .filter((e) => !skip.has(e.id))
      .filter((e) => !this.mergeBlockReason(e))
      .filter((e) => !(excludePlaced && e.placed))
      .filter((e) => !spares || spares.has(e.id))
      .filter((e) => !onlyUnbreedable || (e.breedMax >= 0 && e.breedCount >= e.breedMax))
      .sort((a, b) => a.level - b.level || a.grade - b.grade || a.acquiredAt - b.acquiredAt);
    return pool.slice(0, count).map((e) => e.id);
  }

  // ---------- duplicates (same character, same skin) ----------
  // How many entities share this exact skin (variant).
  copiesOf(e) {
    return this.data.entities.filter((x) => x.variantId === e.variantId).length;
  }

  // Extra copies of a skin you already own: one copy of every skin is kept (the placed
  // one, else a locked one, else the oldest) and the rest are spares, e.g. for Fusion.
  spareIds() {
    const groups = new Map();
    for (const e of this.data.entities) {
      if (this.isBasic(e)) continue;
      if (!groups.has(e.variantId)) groups.set(e.variantId, []);
      groups.get(e.variantId).push(e);
    }
    const out = new Set();
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const keep = [...list].sort((a, b) => (b.placed - a.placed) || (b.locked - a.locked) || a.acquiredAt - b.acquiredAt)[0];
      for (const e of list) if (e !== keep) out.add(e.id);
    }
    return out;
  }

  // ---------- crafting (seasonal recipes) ----------
  recipeMaterialsFor(recipe) {
    const used = new Set();
    const picks = [];
    for (const req of recipe.materials) {
      const found = this.data.entities
        .filter((e) => !used.has(e.id) && !e.locked && !e.away && e.speciesId === req.species && e.grade === req.grade)
        .slice(0, req.amount);
      found.forEach((e) => used.add(e.id));
      picks.push({ req, ids: found.map((e) => e.id) });
    }
    return { picks, complete: picks.every((p) => p.ids.length === p.req.amount) };
  }

  craft(recipe) {
    const { picks, complete } = this.recipeMaterialsFor(recipe);
    if (!complete) throw new GameError('needMaterial');
    const ids = picks.flatMap((p) => p.ids);
    const variant = this.catalog.variantsOf(recipe.species, recipe.grade);
    const child = { speciesId: recipe.species, grade: recipe.grade, variantId: variant[Math.floor(this.rng() * variant.length)].id };
    this.removeEntities(ids);
    const result = this.addEntity(child, { autoPlace: true, silent: true });
    this.bumpAchievement('Craft', 1);
    this.emit('crafted', result);
    return result;
  }

  // ---------- decorations ----------
  addDecor(decorId, floor = 0, x = 0.15 + this.rng() * 0.7) {
    const d = {
      id: `D${this.data.nextId++}`,
      decorId,
      placed: true,
      floor,
      x,
      depth: this.rng(),
      flip: this.rng() < 0.5,
      order: this.data.decor.length,
    };
    this.data.decor.push(d);
    this.bumpAchievement('Deco', 1);
    this.emit('decor', d);
    return d;
  }

  updateDecor(id, patch) {
    const d = this.data.decor.find((x) => x.id === id);
    Object.assign(d, patch);
    this.emit('decor', d);
  }

  // Props follow the same journey as characters: place on a floor, move, remove.
  // (Props take no character slots.)
  placeDecor(id, floor) {
    if (!(floor >= 0 && floor < this.floorCount())) throw new GameError('floorLocked');
    const d = this.data.decor.find((x) => x.id === id);
    if (d.placed && d.floor === floor) return;
    this.updateDecor(id, { placed: true, floor });
    this.emit('placement', d);
  }

  removeDecor(id) {
    this.updateDecor(id, { placed: false });
    this.emit('placement', this.data.decor.find((x) => x.id === id));
  }

  // ---------- achievements ----------
  bumpAchievement(type, by) {
    const c = this.data.achievements.counts;
    this.setAchievement(type, (c[type] ?? 0) + by);
  }

  setAchievement(type, value) {
    const a = this.data.achievements;
    a.counts[type] = Math.max(a.counts[type] ?? 0, value);
    for (const def of this.balance.achievements) {
      const key = `${def.type}_${def.value}`;
      if (def.type === type && a.counts[type] >= def.value && !a.unlocked.includes(key)) {
        a.unlocked.push(key);
        this.emit('achievement', def);
      }
    }
  }

  // NetworkManager.NewFish: Rare/Legendary/Myth x 3/4/5-star achievements.
  checkRarityAchievements(e) {
    const names = { 3: 'Rare', 4: 'Legendary', 5: 'Myth' };
    if (names[e.level] && e.grade >= 3) this.bumpAchievement(`${names[e.level]}${e.grade}Star`, 1);
  }
}

// v9 systems (affinity, hidden bonds, festival, seasons, shop, inbox, skill Depths): see features.js
installFeatures(Game, GameError);
