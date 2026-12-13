// Crew Bonds + Home Turf, Expeditions and golden onigiri.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalog } from '../src/core/catalog.js';
import { Game } from '../src/core/game.js';
import { mulberry32 } from '../src/core/rng.js';

const balance = JSON.parse(readFileSync(new URL('../data/balance.json', import.meta.url)));
const theme = JSON.parse(readFileSync(new URL('../themes/isekai-desk/theme.json', import.meta.url)));
const MIN = 60_000;

function makeGame(level = 1) {
  let t = 1_000_000;
  const game = new Game(buildCatalog(theme, balance), balance, { rng: mulberry32(7), now: () => t }).newGame();
  game.data.tankLevel = level;
  game.data.tankExp = game.levelStartExp(level);
  // clear the floors so tests control who stands where
  for (const e of game.data.entities) { e.placed = false; delete e.floor; }
  return { game, advance: (ms) => { t += ms; } };
}

const add = (game, speciesId, grade = 1) => game.addEntity({ speciesId, grade, variantId: `${speciesId}_${grade}_0` }, { autoPlace: false, silent: true }).entity;
const LUFFY = 'C025', ZORO = 'C027', NAMI = 'C007', USOPP = 'C002', NARUTO = 'C035', EVA = 'C036', GOJO = 'C028';

test('series come from the anime subtitle; Tokyo-3 is the Evangelion world', () => {
  const { game } = makeGame(10);
  assert.equal(game.seriesOf(add(game, LUFFY)), 'One Piece');
  assert.equal(game.seriesOf(add(game, NAMI)), 'One Piece'); // subtitle without a full name
  assert.equal(game.seriesOf(add(game, NARUTO)), 'Naruto');
  assert.equal(game.stageSeries(9), 'Evangelion');
  assert.equal(game.seriesOf(game.data.entities.find((e) => game.isBasic(e))), null);
  assert.ok(game.isHomeTurf(add(game, EVA), 9));
});

test('Home Turf multiplies power on the matching world only', () => {
  const { game } = makeGame(2);
  const luffy = add(game, LUFFY);
  game.place(luffy.id, 1); // Hidden Leaf: not home
  assert.equal(game.powerMult(luffy), 1);
  game.moveToFloor(luffy.id, 0); // Thousand Sunny
  assert.equal(game.powerMult(luffy), balance.bonds.homeTurfMult);
  assert.equal(game.powerOn(luffy), game.power(luffy) * balance.bonds.homeTurfMult);
  game.unplace(luffy.id);
  assert.equal(game.powerMult(luffy), 1);
});

test('crew bonds count distinct characters and grow by tier', () => {
  const { game } = makeGame(2);
  const tier = (n) => balance.bonds.tiers.filter((t) => n >= t.count).pop()?.bonus ?? 0;
  const [a, b] = [add(game, LUFFY), add(game, LUFFY, 2)];
  game.place(a.id, 1); game.place(b.id, 1);
  assert.equal(game.floorBonds(1).length, 0, 'two copies of one character are not a crew');
  const zoro = add(game, ZORO);
  game.place(zoro.id, 1);
  assert.deepEqual(game.floorBonds(1).map((x) => [x.series, x.count]), [['One Piece', 2]]);
  assert.equal(game.powerMult(zoro), 1 + tier(2));
  for (const id of [NAMI, USOPP]) game.place(add(game, id).id, 1);
  assert.equal(game.floorBonds(1)[0].count, 4);
  const straw = theme.hiddenBonds.find((h) => h.id === 'strawhats').bonus;
  assert.equal(game.powerMult(zoro), (1 + tier(4)) * (1 + straw), 'crew bond x the hidden Straw Hat Crew bond');
  assert.ok(game.data.hiddenBonds.strawhats, 'and the hidden bond is discovered');
  assert.ok(game.data.achievements.unlocked.includes('Bond_3'));
  // on the home world both apply
  game.moveToFloor(zoro.id, 0);
  assert.equal(game.powerMult(zoro), balance.bonds.homeTurfMult, 'Zoro alone on 1F: home, no crew');
});

test('bonded characters earn more snack exp and boss power', () => {
  const { game } = makeGame(2);
  const gojo = add(game, GOJO);
  game.place(gojo.id, 1);
  const solo = game.floorPower(1);
  const before = game.data.tankExp;
  game.feed(gojo.id);
  const soloExp = game.data.tankExp - before;
  const zoro = add(game, ZORO), luffy = add(game, LUFFY);
  game.place(zoro.id, 0); game.place(luffy.id, 0);
  const crew = game.powerMult(luffy);
  assert.ok(crew > balance.bonds.homeTurfMult);
  const b2 = game.data.tankExp; game.data.expCarry = 0;
  game.feed(luffy.id);
  const table = balance.snack.expByRarity;
  assert.equal(game.data.tankExp - b2, Math.floor(table[luffy.level] * crew * game.expMult()));
  assert.ok(soloExp >= 1);
  assert.ok(game.floorPower(0) > game.power(zoro) + game.power(luffy));
  assert.equal(solo, game.power(gojo));
});

test('expedition slots open with level', () => {
  assert.equal(makeGame(1).game.expeditionSlots(), 1);
  assert.equal(makeGame(3).game.expeditionSlots(), 2);
  assert.equal(makeGame(10).game.expeditionSlots(), 3);
});

test('expedition: party leaves, is locked out of everything, returns with loot', () => {
  const { game, advance } = makeGame(3);
  const luffy = add(game, LUFFY), zoro = add(game, ZORO);
  game.place(luffy.id, 0);
  const x = game.sendExpedition([luffy.id, zoro.id], 0, 'journey');
  assert.equal(luffy.placed, true, 'placed members keep their cell');
  assert.equal(luffy.floor, 0);
  assert.equal(game.floorFree(0), game.floorSlots() - 1, 'the cell stays reserved');
  assert.equal(game.floorPower(0), 0, 'but they are not there to fight or train');
  assert.equal(game.powerMult(luffy), 1);
  assert.ok(!game.presentEntities().includes(luffy));
  assert.throws(() => game.moveToFloor(luffy.id, 1), { code: 'onExpedition' });
  for (const e of [luffy, zoro]) assert.equal(e.away, x.id);
  assert.equal(game.canPlace(luffy, 0).reason, 'onExpedition');
  assert.equal(game.breedBlockReason(zoro), 'onExpedition');
  assert.equal(game.mergeBlockReason(zoro), 'onExpedition');
  assert.equal(game.releaseBlockReason(zoro), 'onExpedition');
  assert.throws(() => game.sendExpedition([zoro.id], 0, 'scout'), { code: 'onExpedition' });
  assert.throws(() => game.finishExpedition(x.id), { code: 'expeditionNotDone' });
  assert.equal(game.expeditionsReady(), 0);

  const f = game.expeditionForecast(x.ids, 0, 'journey');
  assert.equal(f.home, 2, 'both are One Piece on the Thousand Sunny');
  assert.equal(f.bonds[0].series, 'One Piece');
  advance(120 * MIN);
  assert.equal(game.expeditionsReady(), 1);
  const exp0 = game.data.tankExp;
  const r = game.finishExpedition(x.id);
  assert.ok(r.exp >= balance.expeditions.durations.find((d) => d.id === 'journey').flat);
  assert.ok(game.data.tankExp - exp0 >= r.exp);
  assert.equal(luffy.away, undefined);
  assert.equal(game.data.expeditions.length, 0);
  assert.equal(game.data.achievements.counts.Expedition, 1);
  assert.equal(luffy.placed, true, 'Luffy steps back into his cell');
  assert.equal(luffy.floor, 0);
  assert.deepEqual(r.returned, [{ id: luffy.id, floor: 0 }]);
  assert.equal(zoro.placed, false, 'Zoro came from the bench and goes back there');
  assert.ok(game.floorPower(0) > 0, 'Luffy fights again');
  assert.ok(game.presentEntities().includes(luffy));
});

test('an away member does not count toward bonds until it returns', () => {
  const { game, advance } = makeGame(1);
  const luffy = add(game, LUFFY), zoro = add(game, ZORO);
  game.place(luffy.id, 0); game.place(zoro.id, 0);
  assert.equal(game.floorBonds(0).length, 1);
  const x = game.sendExpedition([zoro.id], 0, 'scout');
  assert.equal(game.floorBonds(0).length, 0);
  advance(30 * MIN);
  game.finishExpedition(x.id);
  assert.equal(game.floorBonds(0).length, 1);
});

test('a called-back party is back in its cells too', () => {
  const { game } = makeGame(1);
  const luffy = add(game, LUFFY);
  game.place(luffy.id, 0);
  const x = game.sendExpedition([luffy.id], 0, 'odyssey');
  game.finishExpedition(x.id, { early: true });
  assert.equal(luffy.placed, true);
  assert.equal(luffy.floor, 0);
  assert.equal(luffy.away, undefined);
});

test('expedition exp is capped by the level and called-back parties get nothing', () => {
  const { game, advance } = makeGame(1);
  const ids = [NARUTO, EVA, GOJO].map((s) => add(game, s, 5).id);
  const f = game.expeditionForecast(ids, 0, 'odyssey');
  const d = balance.expeditions.durations.find((x) => x.id === 'odyssey');
  assert.equal(f.exp, Math.round(Math.max(d.flat, game.levelNeedOrLast() * d.capPct)));
  const x = game.sendExpedition(ids, 0, 'odyssey');
  assert.throws(() => game.sendExpedition([add(game, LUFFY).id], 0, 'scout'), { code: 'noExpeditionSlot' });
  advance(10 * MIN);
  const exp0 = game.data.tankExp;
  const r = game.finishExpedition(x.id, { early: true });
  assert.equal(r.early, true);
  assert.equal(r.exp, 0);
  assert.equal(game.data.tankExp, exp0);
  assert.ok(ids.every((id) => !game.entity(id).away));
});

test('expeditions keep running across save and load; stranded flags are cleared', () => {
  const { game, advance } = makeGame(1);
  const luffy = add(game, LUFFY);
  game.sendExpedition([luffy.id], 0, 'scout');
  const saved = game.serialize();
  const zoro = saved.entities.find((e) => e.id === luffy.id);
  assert.ok(zoro.away);
  saved.entities.push({ ...zoro, id: 'E999', away: 'X-gone' });
  advance(31 * MIN);
  const loaded = new Game(game.catalog, balance, { rng: mulberry32(1), now: game.now }).load(saved);
  assert.equal(loaded.expeditionsReady(), 1);
  assert.equal(loaded.entity('E999').away, undefined);
  assert.equal(loaded.claimAllExpeditions().length, 1);
});

test('rookies cannot go on expeditions', () => {
  const { game } = makeGame(1);
  const rookie = game.data.entities.find((e) => game.isBasic(e));
  assert.throws(() => game.sendExpedition([rookie.id], 0, 'scout'), { code: 'basicNotAllowed' });
  assert.throws(() => game.sendExpedition([], 0, 'scout'), { code: 'partySize' });
});

test('golden onigiri gives a level-scaled burst of exp', () => {
  const { game } = makeGame(5);
  const before = game.data.tankExp;
  const exp = game.eatGolden();
  assert.ok(exp >= balance.food.goldenExp);
  assert.equal(exp, Math.floor(game.scaledExp(balance.food.goldenExp, balance.food.goldenExpPctOfLevel) * game.expMult()));
  assert.equal(game.data.tankExp - before, exp);
  assert.equal(game.data.achievements.counts.Golden, 1);
});

test('auto-arrange puts every series on its home world and never lowers team power', () => {
  const { game } = makeGame(2);
  const op = [LUFFY, ZORO, NAMI].map((s) => add(game, s, 3));
  const leaf = [NARUTO, 'C021', 'C010'].map((s) => add(game, s, 2));
  // start badly: One Piece on the Hidden Leaf, Naruto crew on the Sunny
  op.forEach((e) => game.place(e.id, 1));
  leaf.forEach((e) => game.place(e.id, 0));
  const before = game.placedPower();
  const r = game.autoArrange();
  assert.ok(op.every((e) => e.placed && e.floor === 0), 'One Piece crew on the Thousand Sunny');
  assert.ok(leaf.every((e) => e.placed && e.floor === 1), 'Naruto crew in the Hidden Leaf');
  assert.ok(game.placedPower() > before);
  assert.ok(Math.abs(r.after - game.placedPower()) < 1e-6, 'the plan scores what the game then reports');
  for (let f = 0; f < game.floorCount(); f++) assert.ok(game.entitiesOnFloor(f).length <= game.floorSlots());
});

test('auto-arrange prefers strong characters, keeps away and growing ones, and can be undone', () => {
  const { game } = makeGame(1);
  const rookie = game.data.entities.find((e) => game.isBasic(e));
  rookie.growth = 0; game.place(rookie.id, 0);
  const away = add(game, USOPP); game.place(away.id, 0);
  game.sendExpedition([away.id], 0, 'scout');
  const weak = add(game, 'C003', 1); game.place(weak.id, 0); // Kiki, C rank
  const strong = [NARUTO, EVA, GOJO, 'C034'].map((s) => add(game, s, 5));
  const { previous } = game.autoArrange();
  assert.ok(rookie.placed && away.placed, 'growing rookie and away member keep their cells');
  assert.equal(game.entitiesOnFloor(0).length, game.floorSlots());
  const onFloor = game.entitiesOnFloor(0).map((e) => e.id);
  assert.ok(!onFloor.includes(weak.id), 'the weak C rank makes room');
  assert.equal(strong.filter((e) => e.placed).length, 3, 'the three strongest that fit take the free cells');
  game.restoreArrangement(previous);
  assert.ok(weak.placed && !strong.some((e) => e.placed), 'undo puts the old line-up back');
});

test('duplicates: each copy of a skin has its own cooldown, expedition and fusion state', () => {
  const { game } = makeGame(3);
  const a = add(game, LUFFY), b = add(game, LUFFY), z = add(game, ZORO);
  assert.equal(a.variantId, b.variantId);
  game.breed(a.id, z.id); // a rests, its twin b must not
  assert.equal(game.breedBlockReason(a), 'cooldown');
  assert.equal(game.breedBlockReason(b), null, 'the other copy is free to recruit');
  game.sendExpedition([b.id], 0, 'scout');
  assert.equal(b.away && !a.away, true, 'only the sent copy is away');
  assert.equal(game.mergeBlockReason(a), null, 'the resting copy can still be fused');
  assert.equal(game.dungeonBlockReason(a), null);
});

test('dungeon: keys, doors, damage, retreat keeps loot, falling keeps half', () => {
  const { game, advance } = makeGame(5);
  const cfg = balance.dungeon;
  const party = [NARUTO, 'C021', 'C010', GOJO].map((s) => add(game, s, 3).id);
  assert.equal(game.dungeonKeys(), cfg.keysMax);
  const run = game.startDungeon(party);
  assert.equal(game.dungeonKeys(), cfg.keysMax - 1);
  assert.throws(() => game.startDungeon(party), { code: 'dungeonRunning' });
  assert.ok(run.power > party.reduce((s, id) => s + game.power(game.entity(id)), 0), 'the Naruto crew bond counts');
  const doors = game.dungeonDoors(run);
  assert.equal(doors.length, 3);
  assert.deepEqual(game.dungeonDoors(run), doors, 'doors never reroll');
  assert.ok(doors.includes('battle') || doors.includes('elite'));
  const exp0 = game.data.tankExp;
  while (game.data.dungeon.run && game.data.dungeon.run.depth < 4) {
    const i = game.dungeonDoors(game.data.dungeon.run).findIndex((k) => k === 'battle' || k === 'treasure');
    game.chooseDungeonDoor(Math.max(0, i));
  }
  const loot = game.data.dungeon.run.loot.exp;
  assert.ok(loot > 0);
  const r = game.endDungeon();
  assert.equal(r.fell, false);
  assert.equal(game.data.tankExp - exp0, r.exp, 'retreat banks the loot');
  assert.ok(r.exp >= loot);
  assert.equal(game.data.dungeon.best, 3);
  // keys recharge
  advance(cfg.keyRechargeHours * 3_600_000);
  assert.equal(game.dungeonKeys(), cfg.keysMax);
});

test('dungeon: a guardian every few depths, depth milestones pay tickets once, a fall keeps half', () => {
  const { game } = makeGame(1);
  const cfg = balance.dungeon;
  const weak = [add(game, 'C003').id];
  const run = game.startDungeon(weak);
  run.depth = cfg.guardianEvery;
  assert.deepEqual(game.dungeonDoors(run), ['guardian']);
  run.depth = 6; run.loot.exp = 100; run.hp = 1; // a battle will finish this run
  game.data.dungeon.milestones = [];
  const t0 = game.data.tickets;
  const exp0 = game.data.tankExp;
  const i = game.dungeonDoors(run).findIndex((k) => k === 'battle' || k === 'elite');
  const out = game.chooseDungeonDoor(i);
  assert.equal(out.fell, true);
  assert.equal(out.result.exp, Math.floor(Math.floor(100 * cfg.fallKeep) * game.expMult()));
  assert.ok(game.data.tankExp - exp0 >= 50 - 1);
  assert.equal(game.data.tickets - t0, cfg.milestones[0].tickets, 'reached depth 5: first milestone');
  assert.equal(game.data.dungeon.run, null);
});

test('props: every world owns three, a new floor arrives furnished, old saves are topped up', () => {
  const { game } = makeGame(1);
  for (let f = 0; f < theme.stages.length; f++) assert.equal(game.worldProps(f).length, 3, theme.stages[f].id);
  const fresh = new Game(game.catalog, balance, { rng: mulberry32(3), now: () => 1_000_000 }).newGame();
  assert.deepEqual(fresh.data.decor.map((d) => d.floor), [0, 0, 0]);
  assert.ok(fresh.data.decor.every((d) => game.catalog.decorations.get(d.decorId).world === 'thousandSunny'));
  fresh.data.tankExp = fresh.levelStartExp(2);
  fresh.levelUp();
  const floor1 = fresh.data.decor.filter((d) => d.floor === 1);
  assert.equal(floor1.length, 3);
  assert.ok(floor1.every((d) => game.catalog.decorations.get(d.decorId).world === 'hiddenLeaf'));
  // an old save at level 3 that only ever got the first props
  const old = fresh.serialize();
  old.tankLevel = 3; old.tankExp = fresh.levelStartExp(3);
  old.decor = old.decor.slice(0, 2); old.unlockedDecor = old.decor.map((d) => d.decorId);
  const loaded = new Game(game.catalog, balance, { rng: mulberry32(4), now: () => 2_000_000 }).load(old);
  for (let f = 0; f < 3; f++) {
    const owned = new Set(loaded.data.decor.map((d) => d.decorId));
    assert.ok(loaded.worldProps(f).every((d) => owned.has(d.id)), `floor ${f + 1} has all its props`);
  }
});
