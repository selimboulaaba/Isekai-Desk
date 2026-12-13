import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalog } from '../src/core/catalog.js';
import { breedForecast, mergeForecast, foodSpawnInterval, floorDimensions, cumulativeExpForLevel } from '../src/core/rules.js';
import { Game, GameError } from '../src/core/game.js';
import { mulberry32 } from '../src/core/rng.js';

const balance = JSON.parse(readFileSync(new URL('../data/balance.json', import.meta.url)));
const themes = ['isekai-desk'].map((id) =>
  JSON.parse(readFileSync(new URL(`../themes/${id}/theme.json`, import.meta.url))));

function makeGame(theme = themes[0], startMs = 1_000_000) {
  let t = startMs;
  const game = new Game(buildCatalog(theme, balance), balance, { rng: mulberry32(42), now: () => t });
  return { game: game.newGame(), advance: (ms) => { t += ms; } };
}

test('every theme builds a valid catalog with 15 variants per species', () => {
  for (const theme of themes) {
    const cat = buildCatalog(theme, balance);
    for (const s of cat.species.values()) assert.equal(s.variants.length, s.basic ? Math.max(1, s.looks.length) : 15, s.id);
  }
});

test('breed forecast uses breed_level[sum of parent levels]', () => {
  assert.deepEqual(breedForecast(balance, [0, 0]), [10000, 0, 0, 0, 0]);
  assert.deepEqual(breedForecast(balance, [2, 3]), balance.breed.levelTable['5']);
  assert.deepEqual(breedForecast(balance, [5, 5]), balance.breed.levelTable['10']);
});

test('merge forecast matches the decompiled UIMergeForecast formula', () => {
  assert.deepEqual(mergeForecast(Array(10).fill(1)), [0, 10000, 0, 0, 0]);
  assert.deepEqual(mergeForecast([...Array(7).fill(1), ...Array(3).fill(2)]), [0, 7000, 3000, 0, 0]);
  assert.deepEqual(mergeForecast(Array(10).fill(5)), [0, 0, 0, 0, 10000]);
  assert.deepEqual(mergeForecast([...Array(5).fill(4), ...Array(5).fill(5)]), [0, 0, 0, 0, 10000]);
});

test('food interval scales with tank level; every floor has the same size', () => {
  assert.equal(foodSpawnInterval(balance, 1), 3.5);
  assert.equal(foodSpawnInterval(balance, 3), 2.5);
  assert.equal(foodSpawnInterval(balance, 6), 2);
  assert.equal(foodSpawnInterval(balance, 10), 1.5);
  assert.deepEqual(floorDimensions(balance), { w: balance.floors.width, h: balance.floors.height });
});

test('new game starts with 3 placed rookies and 3 decorations', () => {
  const { game } = makeGame();
  assert.equal(game.data.entities.length, balance.start.rookies);
  assert.ok(game.data.entities.every((e) => e.placed && game.isBasic(e) && e.floor === 0));
  assert.equal(game.data.decor.length, 3);
});

test('feeding grows basic entity to max, gives exp, enables breeding', () => {
  const { game } = makeGame();
  const max = balance.growth.max;
  const { entity: e } = game.addEntity(game.rookie(0), { autoPlace: false });
  const exp0 = game.data.tankExp;
  assert.equal(game.breedBlockReason(e), 'growing');
  for (let i = 0; i < max; i++) game.feed(e.id);
  assert.equal(e.growth, max);
  assert.equal(game.data.tankExp - exp0, max * balance.growth.expPerEat);
  assert.equal(game.breedBlockReason(e), null);
  // grown rookies keep snacking for exp (no more growth)
  game.feed(e.id);
  assert.equal(e.growth, max);
  assert.equal(game.data.tankExp - exp0, max + balance.snack.expByRarity[0]);
  assert.equal(game.eatCooldownFor(e), balance.snack.cooldownSec);
});

test('a fresh game can recruit twice the moment it starts, then level up', () => {
  const { game } = makeGame();
  const rookies = game.data.entities.filter((e) => game.isBasic(e));
  assert.equal(rookies.length, balance.start.rookies);
  assert.ok(rookies.every((e) => !game.breedBlockReason(e)), 'starting rookies are grown');
  const [a, b, c, d] = rookies;
  const { entity: child } = game.breed(a.id, b.id);
  assert.equal(child.level, 1);
  game.breed(c.id, d.id);
  assert.equal(game.data.tankExp, 2 * balance.breed.expPerBreed);
  game.addExp(balance.tankLevels[0].requireExp);
  assert.ok(game.canLevelUp());
  game.data.hearts = 0;
  const rewards = game.levelUp();
  assert.equal(rewards.entities.length, 1);
  assert.equal(game.data.hearts, balance.breed.heartsMax, 'level-up refills hearts');
});

test('full loop: level up, breed, cooldowns, hearts refill offline', () => {
  const { game, advance } = makeGame();
  const [a, b] = game.data.entities;
  for (let i = 0; i < 10; i++) { game.feed(a.id); game.feed(b.id); }
  game.addExp(balance.tankLevels[0].requireExp);
  game.levelUp();
  assert.equal(game.data.tankLevel, 2);

  const { entity: child } = game.breed(a.id, b.id);
  assert.equal(child.level, 1, 'two basics always give rarity 1');
  assert.equal(game.data.hearts, 4);
  assert.equal(game.breedBlockReason(a), 'cooldown');
  assert.equal(game.breedBlockReason(child), 'cooldown');
  assert.throws(() => game.breed(a.id, b.id), GameError);

  advance(balance.breed.parentCooldownMin * 60_000);
  assert.equal(game.breedBlockReason(a), null, 'parent cooldown');
  assert.equal(game.breedBlockReason(child), 'cooldown', 'child cooldown is longer');

  advance(balance.breed.heartRefillSec * 1000 * 2);
  game.tick();
  assert.equal(game.data.hearts, 5);
});

test('merge consumes 10 entities and rejects basic ones', () => {
  const { game } = makeGame();
  const ids = [];
  for (let i = 0; i < 10; i++) {
    ids.push(game.addEntity({ speciesId: 'C001', grade: 1, variantId: 'C001_1_0' }, { autoPlace: false }).entity.id);
  }
  assert.throws(() => game.merge([...ids.slice(1), game.data.entities[0].id]), /basicNotAllowed/);
  const before = game.data.entities.length;
  game.data.tankLevel = 2; // B rank unlocks at world level 2
  const { entity } = game.merge(ids);
  assert.equal(entity.level, 2);
  assert.equal(game.data.entities.length, before - 9);
});

test('large entities need tank level 4 to be placed', () => {
  const { game } = makeGame();
  game.unplace(game.data.entities[0].id); // free a slot (the world starts full of rookies)
  const big = themes[0].species.find((s) => s.large && !s.craftOnly);
  const giant = game.addEntity({ speciesId: big.id, grade: 1, variantId: `${big.id}_1_0` }, { autoPlace: true }).entity;
  assert.equal(giant.placed, false);
  assert.equal(game.canPlace(giant).reason, 'tankLvLimitLarge');
});

test('save round-trip', () => {
  const { game } = makeGame();
  const saved = game.serialize();
  const { game: g2 } = makeGame();
  g2.load(saved);
  assert.deepEqual(g2.data.entities, game.data.entities);
});

test('daily gift: claim once per day, streak grows on consecutive days, resets after a gap', () => {
  const { game, advance } = makeGame(themes[0], new Date(2026, 0, 1, 12).getTime());
  assert.ok(game.dailyStatus().claimable);
  assert.equal(game.claimDaily().streak, 1);
  assert.throws(() => game.claimDaily(), /alreadyClaimed/);
  advance(86_400_000);
  assert.equal(game.claimDaily().streak, 2);
  advance(3 * 86_400_000);
  assert.equal(game.claimDaily().streak, 1);
});

test('catching the flying event gives exp', () => {
  const { game } = makeGame();
  const before = game.data.tankExp;
  game.catchEvent();
  assert.equal(game.data.tankExp, before + balance.events.comet.exp);
});

test('the tower starts on the Thousand Sunny, then the Hidden Leaf', () => {
  assert.deepEqual(themes[0].stages.slice(0, 2).map((s) => s.id), ['thousandSunny', 'hiddenLeaf']);
  assert.equal(new Set(themes[0].stages.map((s) => s.id)).size, themes[0].stages.length);
});

test('each level needs much more exp than the one before', () => {
  const req = balance.tankLevels.slice(0, -1).map((r) => r.requireExp);
  for (let i = 1; i < req.length; i++) assert.ok(req[i] >= req[i - 1] * 1.7, `level ${i + 1}: ${req[i]} vs ${req[i - 1]}`);
  assert.ok(cumulativeExpForLevel(balance, 10) > 100_000);
});

test('one floor per level; each floor has its own slots and you pick the floor', () => {
  const { game } = makeGame();
  const slots = balance.floors.slots;
  assert.equal(game.floorCount(), 1);
  assert.equal(game.placeCapacity(), slots);
  game.addExp(1e9); game.levelUp();
  assert.equal(game.floorCount(), 2);
  assert.equal(game.placeCapacity(), 2 * slots);
  const deckhand = game.data.entities.find((e) => e.variantId === 'C000_0_1');
  assert.equal(deckhand.floor, 1, 'a new world\'s rookie arrives on its own floor');

  const c = game.addEntity({ speciesId: 'C001', grade: 1, variantId: 'C001_1_0' }, { autoPlace: false }).entity;
  game.place(c.id, 1);
  assert.equal(c.floor, 1);
  game.moveToFloor(c.id, 0);
  assert.equal(c.floor, 0);
  assert.throws(() => game.moveToFloor(c.id, 5), /floorLocked/);
  while (game.floorFree(0) > 0) game.addEntity({ speciesId: 'C001', grade: 1, variantId: 'C001_1_0' }, { autoPlace: true, floor: 0 });
  const extra = game.addEntity({ speciesId: 'C001', grade: 1, variantId: 'C001_1_0' }, { autoPlace: false }).entity;
  assert.throws(() => game.place(extra.id, 0), /floorFull/);
  game.place(extra.id);
  assert.equal(extra.floor, 1, 'no floor given: the lowest floor with room');
  game.unplace(extra.id);
  assert.equal(extra.floor, undefined);
});

test('a v1 save keeps its rookies (looks remapped) and spreads them over the floors', () => {
  const { game } = makeGame();
  const v1 = game.serialize();
  v1.version = 1;
  v1.tankLevel = 2;
  for (const e of v1.entities) delete e.floor;
  // old order: 0 = Hidden Leaf (Genin), 1 = Thousand Sunny (Deckhand)
  v1.entities[0].variantId = 'C000_0_1';
  v1.collection.variants = { C000_0_0: true, C000_0_1: true, C000_0_5: true };
  for (const d of v1.decor) delete d.floor;
  const { game: g2 } = makeGame();
  g2.load(v1);
  assert.equal(g2.data.version, 2);
  assert.equal(g2.data.tankLevel, 2);
  assert.equal(g2.data.entities[0].variantId, 'C000_0_0', 'old Deckhand look -> new index 0');
  assert.equal(g2.data.entities[1].variantId, 'C000_0_1', 'old Genin look -> new index 1');
  assert.ok(g2.data.collection.variants.C000_0_7, 'old Fujikasane (5) -> new index 7');
  assert.ok(g2.data.entities.filter((e) => e.placed).every((e) => e.floor === 0 || e.floor === 1));
  assert.ok(g2.data.decor.every((d) => d.floor === 0 || d.floor === 1));
});

test('one world per tank level, all backdrops exist', () => {
  const anime = themes[0];
  assert.equal(anime.stages.length, 10);
  assert.deepEqual(anime.stages.map((s) => s.minLevel), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const src = readFileSync(new URL('../src/render/worlds.js', import.meta.url), 'utf8');
  for (const st of anime.stages) assert.ok(src.includes(`  ${st.environment.backdrop}(P,`), st.environment.backdrop);
});

test('each unlocked world brings a rookie in that world\'s look', () => {
  const { game } = makeGame();
  const rookies = () => game.data.entities.filter((e) => game.isBasic(e)).map((e) => e.variantId);
  assert.deepEqual(rookies(), Array(balance.start.rookies).fill('C000_0_0'));
  for (let lvl = 2; lvl <= 10; lvl++) {
    game.addExp(1e9);
    game.levelUp();
    assert.ok(rookies().includes(`C000_0_${lvl - 1}`), `world ${lvl} rookie`);
  }
  assert.equal(game.catalog.variantName('C000_0_0'), 'Deckhand');
  assert.equal(game.catalog.variantName('C000_0_1'), 'Genin');
  assert.deepEqual(game.unlockedRookieLooks(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('developer save unlocks everything and loads cleanly', async () => {
  const { buildDeveloperSave, developerSaveHasAllSkins, developerSaveIsComplete } = await import('../src/core/devsave.js');
  const cat = buildCatalog(themes[0], balance);
  const data = buildDeveloperSave(cat, balance);
  assert.ok(developerSaveHasAllSkins(cat, data));
  assert.ok(developerSaveIsComplete(cat, balance, data));
  const game = new Game(cat, balance).load(JSON.parse(JSON.stringify(data)));
  assert.ok(game.expProgress().isMax);
  assert.equal(game.data.unlockedDecor.length, cat.decorations.size);
  for (const s of cat.species.values()) {
    for (const v of s.variants) assert.ok(game.data.collection.variants[v.id], v.id);
  }
  const owned = new Set(game.data.entities.map((e) => e.speciesId));
  for (const s of cat.species.values()) assert.ok(owned.has(s.id), s.id);
  const ownedVariants = new Set(game.data.entities.map((e) => e.variantId));
  for (const s of cat.species.values()) {
    for (const v of s.variants) assert.ok(ownedVariants.has(v.id), v.id);
  }
  assert.ok(game.data.entities.length <= balance.entityMaxCount);
  const grownRookies = game.data.entities.filter((e) => game.isBasic(e) && e.growth >= balance.growth.max);
  assert.ok(grownRookies.length >= 2);
  // Every achievement is unlocked, not just the ones a fresh save earns.
  for (const a of balance.achievements) {
    assert.ok(game.data.achievements.unlocked.includes(`${a.type}_${a.value}`), `${a.type}_${a.value}`);
  }
  // The world starts empty so every placement slot is free.
  assert.equal(game.data.entities.filter((e) => e.placed).length, 0);
  // An old/incomplete file is detected and gets rebuilt.
  const stale = { ...data, achievements: { ...data.achievements, unlocked: [] } };
  assert.equal(developerSaveIsComplete(cat, balance, stale), false);
});

test('duplicate skins: copies are counted and spares go to Fusion first, keeping one of each', () => {
  const { game } = makeGame();
  const add = (v, placed = false) => game.addEntity({ speciesId: 'C001', grade: 1, variantId: v }, { autoPlace: placed }).entity;
  const kept = add('C001_1_0', true);
  const spare1 = add('C001_1_0');
  const spare2 = add('C001_1_0');
  const unique = add('C001_1_1');
  assert.equal(game.copiesOf(kept), 3);
  assert.equal(game.copiesOf(unique), 1);
  const spares = game.spareIds();
  assert.deepEqual([...spares].sort(), [spare1.id, spare2.id].sort(), 'the placed copy is the one kept');
  const picked = game.autoSelectMaterials({ onlySpares: true });
  assert.deepEqual(picked.sort(), [spare1.id, spare2.id].sort());
});

test('props use the same place / move / remove journey as characters', () => {
  const { game } = makeGame();
  game.addExp(1e9); game.levelUp();
  const d = game.data.decor[0];
  game.placeDecor(d.id, 1);
  assert.equal(d.placed, true);
  assert.equal(d.floor, 1);
  game.removeDecor(d.id);
  assert.equal(d.placed, false);
  assert.throws(() => game.placeDecor(d.id, 7), /floorLocked/);
});

// ---------- v3 progression ----------
const addChar = (game, sid, grade = 1, opts = { autoPlace: false }) =>
  game.addEntity({ speciesId: sid, grade, variantId: `${sid}_${grade}_0` }, opts).entity;
const ofRarity = (r) => themes[0].species.find((s) => s.rarity === r && !s.craftOnly).id;

test('rank cap: rolls above the unlocked rank fall to the cap, reincarnation unlocks ranks earlier', () => {
  const { game } = makeGame();
  assert.equal(game.rankCap(), 1);
  assert.deepEqual(game.capWeights([4000, 3000, 2000, 900, 100]), [10000, 0, 0, 0, 0]);
  game.data.tankLevel = balance.rankUnlock.byRarity[4];
  assert.equal(game.rankCap(), 4);
  assert.deepEqual(game.capWeights([0, 0, 5000, 4000, 1000]), [0, 0, 5000, 5000, 0]);
  game.data.tankLevel = balance.rankUnlock.byRarity[5] - 1;
  assert.equal(game.rankCap(), 4);
  game.data.soul = 1;
  assert.equal(game.rankCap(), 5);
});

test('pity guarantees an A rank after the limit, and only counts while A can drop', () => {
  const { game } = makeGame();
  const a = addChar(game, ofRarity(1)), b = addChar(game, ofRarity(1));
  const roll = () => game.rollRecruit(balance.breed.levelTable['0']); // 100% C
  for (let i = 0; i < 5; i++) roll();
  assert.equal(game.data.pity.a, 0, 'A rank locked at level 1');
  game.data.tankLevel = balance.rankUnlock.byRarity[3];
  const limit = game.pityLimit('a');
  for (let i = 1; i < limit; i++) assert.equal(roll().child.level, 1);
  const hit = roll();
  assert.equal(hit.child.level, 3);
  assert.equal(hit.pityHit, true);
  assert.equal(game.data.pity.a, 0);
  assert.ok(a && b);
});

test('spotlight picks one A+ character per day', () => {
  const { game, advance } = makeGame();
  const s1 = game.spotlight();
  assert.ok(game.catalog.species.get(s1.speciesId).rarity >= balance.spotlight.minRarity);
  assert.equal(game.spotlight().speciesId, s1.speciesId);
  const seen = new Set();
  for (let d = 0; d < 10; d++) { advance(86_400_000); seen.add(game.spotlight().speciesId); }
  assert.ok(seen.size > 1, 'it rotates');
});

test('7 Dragon Balls summon Shenron: fever doubles exp and hearts go above the max', () => {
  const { game } = makeGame();
  for (let i = 0; i < balance.shenron.balls - 1; i++) assert.equal(game.catchEvent().shenron, false);
  assert.equal(game.data.dragonBalls, balance.shenron.balls - 1);
  const hearts = game.data.hearts;
  const res = game.catchEvent();
  assert.equal(res.shenron, true);
  assert.equal(game.data.dragonBalls, 0);
  assert.ok(game.isFever());
  assert.equal(game.data.hearts, Math.min(game.heartCap(), hearts + balance.shenron.hearts));
  const before = game.data.tankExp;
  game.gainExp(10);
  assert.equal(game.data.tankExp - before, 10 * balance.shenron.expMult);
});

test('bosses scale with level and pay out exp; daily quests track and reward', () => {
  const { game } = makeGame();
  assert.ok(game.bossMaxHp(true) > game.bossMaxHp(false));
  const hp1 = game.bossMaxHp(false);
  game.data.tankLevel = 5;
  assert.ok(game.bossMaxHp(false) > hp1);
  game.data.tankLevel = 1;
  const q = game.quests();
  assert.equal(q.list.length, balance.quests.perDay);
  for (const x of q.list) game.questProgress(x.type, x.goal);
  assert.ok(q.list.every((x) => x.progress === x.goal));
  assert.throws(() => game.claimQuestBonus(), /questNotDone/);
  q.list.forEach((_, i) => game.claimQuest(i));
  assert.throws(() => game.claimQuest(0), /alreadyClaimed/);
  game.claimQuestBonus();
  assert.equal(game.data.tickets, balance.quests.bonusTickets);
  const { entity } = game.useTicket();
  assert.equal(entity.level, 1, 'tickets are rank-capped too');
  assert.equal(game.data.tickets, balance.quests.bonusTickets - 1);
  const before = game.data.tankExp;
  const win = game.defeatBoss(false);
  assert.ok(win.exp > 0 && game.data.tankExp > before);
});

test('offline training gives exp from placed power; reincarnation resets the level and keeps characters', () => {
  const { game, advance } = makeGame();
  const saved = game.serialize();
  advance(60 * 60_000);
  const g2 = new Game(game.catalog, balance, { rng: mulberry32(1), now: game.now }).load(saved);
  assert.equal(g2.awayInfo.trainingMin, 60);
  assert.ok(g2.awayInfo.trainingExp > 0);

  assert.throws(() => game.reincarnate(), /notMaxLevel/);
  while (!game.expProgress().isMax) { game.addExp(1e9); game.levelUp(); }
  const count = game.data.entities.length;
  addChar(game, ofRarity(2), 1, { autoPlace: true });
  game.reincarnate();
  assert.equal(game.data.tankLevel, 1);
  assert.equal(game.data.soul, 1);
  assert.equal(game.data.entities.length, count + 1);
  assert.ok(game.placedEntities().every((e) => e.floor === 0));
  assert.equal(game.heartsMax(), balance.breed.heartsMax + balance.soul.heartsPerSoul);
  const before = game.data.tankExp;
  game.gainExp(100);
  assert.equal(game.data.tankExp - before, Math.floor(100 * (1 + balance.soul.expBonus)));
});

// ---------- v4 progression ----------
const fillRoster = (game) => {
  const sid = ofRarity(1);
  while (game.hasRoom()) addChar(game, sid);
};

test('a full roster never breaks a level-up or the daily gift', () => {
  const { game } = makeGame();
  fillRoster(game);
  game.addExp(1e6);
  const level = game.data.tankLevel;
  assert.doesNotThrow(() => game.levelUp());
  assert.equal(game.data.tankLevel, level + 1);
  assert.ok(game.data.achievements.counts.Tank >= 1, 'the level-up finished (achievement counted)');
  game.data.daily = { lastClaimDay: null, streak: 6 }; // next claim is day 7 (character + ticket)
  game.data.daily.lastClaimDay = game.dayKey(game.now() - 86_400_000);
  const tickets = game.data.tickets;
  const r = game.claimDaily();
  assert.equal(r.entity, null);
  assert.equal(game.data.tickets, tickets + balance.daily.rewards[6].tickets + 1, 'the character becomes a ticket');
});

test('each soul raises the level requirements; old saves keep their level', () => {
  const { game } = makeGame();
  const need0 = game.expProgress().need;
  game.data.soul = 2;
  assert.equal(game.expProgress().need, Math.round(need0 * (1 + 2 * balance.soul.levelExpMult)));
  // a save made under a cheaper curve: exp below the new start of its level is lifted, the level stays
  const saved = { ...game.serialize(), tankLevel: 5, tankExp: 10, soul: 0 };
  const g2 = new Game(game.catalog, balance, { rng: mulberry32(1), now: game.now }).load(saved);
  assert.equal(g2.data.tankLevel, 5);
  assert.equal(g2.expProgress().current, 0);
});

test('soul bonuses and boss HP stop growing at maxSouls', () => {
  const { game } = makeGame();
  const max = balance.soul.maxSouls;
  game.data.soul = max;
  const atMax = { bonus: game.soulBonus().exp, hp: game.bossMaxHp(false) };
  game.data.soul = max + 5;
  assert.equal(game.soulBonus().exp, atMax.bonus);
  assert.equal(game.bossMaxHp(false), atMax.hp);
});

test('offline training is capped at a share of the current level', () => {
  const { game, advance } = makeGame();
  for (let i = 0; i < 5; i++) addChar(game, ofRarity(5), 5, { autoPlace: true });
  const saved = game.serialize();
  advance(10 * 60 * 60_000);
  const g2 = new Game(game.catalog, balance, { rng: mulberry32(1), now: game.now }).load(saved);
  assert.ok(g2.awayInfo.trainingExp <= Math.round(g2.levelNeedOrLast() * balance.training.maxPctOfLevel));
});

test('send home removes characters for exp, keeps the Book and respects locks', () => {
  const { game } = makeGame();
  const a = addChar(game, ofRarity(2));
  const b = addChar(game, ofRarity(2));
  game.toggleLock(b.id);
  assert.throws(() => game.release([a.id, b.id]), /locked/);
  const before = game.data.tankExp;
  const r = game.release([a.id]);
  assert.equal(r.count, 1);
  assert.equal(game.data.tankExp - before, Math.round(game.power(b) * balance.release.expPerPower));
  assert.ok(!game.entity(a.id));
  assert.ok(game.data.collection.variants[a.variantId], 'the Book keeps the skin');
});

test('bulk send home only picks unplaced, unlocked spare copies and extra rookies', () => {
  const { game } = makeGame();
  const sid = ofRarity(1);
  const keep = addChar(game, sid);
  const spare = addChar(game, sid);
  spare.breedCount = spare.breedMax;
  const fresh = addChar(game, sid);
  const rare = addChar(game, ofRarity(4)); addChar(game, ofRarity(4)).breedCount = 99;
  const ids = game.releasableIds();
  assert.ok(ids.includes(spare.id));
  assert.ok(!ids.includes(keep.id) && !ids.includes(fresh.id) && !ids.includes(rare.id));
  assert.ok(game.releasableIds({ includeFresh: true }).includes(fresh.id));
  assert.ok(!game.releasableIds().some((id) => game.entity(id).placed));
});

test('reincarnation does not pile up rookies when the worlds are levelled again', () => {
  const { game } = makeGame();
  const maxUp = () => { while (!game.expProgress().isMax) { game.addExp(1e9); game.levelUp(); } };
  maxUp();
  const rookies = () => game.data.entities.filter((e) => game.isBasic(e)).length;
  const first = rookies();
  game.reincarnate();
  maxUp();
  assert.equal(rookies(), first);
});
