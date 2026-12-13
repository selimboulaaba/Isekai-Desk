// v9: affinity, hidden bonds, festival, shop + shards, inbox, next up, seasons, skill Depths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalog } from '../src/core/catalog.js';
import { Game } from '../src/core/game.js';
import { mulberry32 } from '../src/core/rng.js';

const balance = JSON.parse(readFileSync(new URL('../data/balance.json', import.meta.url)));
const theme = JSON.parse(readFileSync(new URL('../themes/isekai-desk/theme.json', import.meta.url)));

function makeGame(level = 1, at = new Date(2026, 11, 14, 12).getTime()) { // a Monday noon
  let t = at;
  const game = new Game(buildCatalog(theme, balance), balance, { rng: mulberry32(9), now: () => t }).newGame();
  game.data.tankLevel = level;
  game.data.tankExp = game.levelStartExp(level);
  for (const e of game.data.entities) { e.placed = false; delete e.floor; }
  return { game, advance: (ms) => { t += ms; } };
}
const add = (game, s, grade = 1) => game.addEntity({ speciesId: s, grade, variantId: `${s}_${grade}_0` }, { autoPlace: false, silent: true }).entity;

test('affinity: snacks raise it, tiers add power, a tier-up is announced and logged', () => {
  const { game } = makeGame(2);
  const luffy = add(game, 'C025');
  game.place(luffy.id, 0);
  const base = game.power(luffy);
  const cfg = balance.affinity;
  const seen = [];
  game.on('affinity', (x) => seen.push(x.tier));
  while (game.affinityTier(luffy) < 1) game.feed(luffy.id);
  assert.equal(game.affinityTier(luffy), 1);
  assert.deepEqual(seen, [1]);
  assert.ok(Math.abs(game.power(luffy) - base * (1 + cfg.powerPerTier)) < 1e-9);
  assert.match(game.data.inbox[0].text, /Luffy/);
  luffy.affinity = cfg.tiers.at(-1);
  assert.equal(game.affinityTier(luffy), game.affinityMaxTier());
  assert.equal(game.signatureSkill(luffy), 'Gum-Gum Pistol');
});

test('hidden bonds: discovered when the whole team shares a floor, and they boost it', () => {
  const { game } = makeGame(2);
  const team = ['C035', 'C001', 'C021'].map((s) => add(game, s));
  game.place(team[0].id, 1); game.place(team[1].id, 1);
  assert.equal(game.data.hiddenBonds.team7, undefined);
  const before = game.powerMult(team[0]);
  game.place(team[2].id, 1);
  assert.ok(game.data.hiddenBonds.team7, 'Team 7 discovered');
  const b = theme.hiddenBonds.find((x) => x.id === 'team7');
  assert.ok(game.powerMult(team[0]) > before * (1 + b.bonus) - 1e-9);
  game.moveToFloor(team[2].id, 0);
  assert.equal(game.floorHiddenBonds(1).length, 0, 'split up: no bonus, but it stays discovered');
  assert.ok(game.data.hiddenBonds.team7);
});

test('festival: one world per week, tokens from quests, a weekly shop that resets', () => {
  const { game, advance } = makeGame(10);
  const f = game.festival();
  assert.equal(game.festival().week, f.week, 'stable within the week');
  advance(7 * 86_400_000);
  assert.equal(game.festival().week, f.week + 1);
  advance(-7 * 86_400_000);
  const char = [...game.catalog.species.values()].find((s) => !s.basic && game.seriesOf({ speciesId: s.id }) === f.series);
  if (char) {
    const e = add(game, char.id); game.place(e.id, f.floor);
    assert.ok(game.powerMult(e) >= balance.festival.seriesMult - 1e-9);
  }
  const q = game.quests().list[0]; q.progress = q.goal;
  game.claimQuest(0);
  assert.equal(game.festivalState().tokens, balance.festival.tokens.quest);
  assert.throws(() => game.buyFestivalItem('ticket'), { code: 'notEnoughTokens' });
  game.festivalState().tokens = 100;
  const t0 = game.data.tickets;
  game.buyFestivalItem('ticket');
  assert.equal(game.data.tickets, t0 + 1);
  game.buyFestivalItem('prop');
  assert.throws(() => game.buyFestivalItem('prop'), { code: 'alreadyOwned' });
  assert.ok(game.data.decor.some((d) => d.decorId === 'P31'));
  advance(7 * 86_400_000);
  assert.equal(game.festivalState().tokens, 0, 'tokens reset with the new week');
});

test('shop: send home pays shards, missing skins can be bought, items work', () => {
  const { game } = makeGame(3);
  const a = add(game, 'C025', 3);
  const r = game.release([a.id]);
  assert.equal(r.shards, Math.round(game.power({ level: 3, grade: 3 }) * balance.shop.shardsPerPower));
  assert.equal(game.data.shards, r.shards);
  const skins = game.buyableSkins();
  assert.ok(skins.length > 0 && skins.every((x) => !game.data.collection.variants[x.variantId]));
  assert.ok(skins.every((x) => game.data.collection.species[x.speciesId]), 'only characters you have met');
  const cheap = skins.sort((x, y) => x.cost - y.cost)[0];
  assert.throws(() => game.buySkin(cheap.variantId), { code: 'notEnoughShards' });
  game.data.shards = 5000;
  game.buySkin(cheap.variantId);
  assert.ok(game.data.collection.variants[cheap.variantId]);
  assert.throws(() => game.buySkin(cheap.variantId), { code: 'notForSale' });
  const slots = game.expeditionSlots();
  game.buyShopItem('slot');
  assert.equal(game.expeditionSlots(), slots + 1);
  assert.throws(() => game.buyShopItem('slot'), { code: 'alreadyOwned' });
  assert.throws(() => game.buyShopItem('key'), { code: 'keysFull' });
});

test('inbox and next up', () => {
  const { game } = makeGame(1);
  game.data.tankExp = game.levelStartExp(2);
  assert.ok(game.nextUp().some((x) => x.text.startsWith('Level up')));
  game.levelUp();
  assert.match(game.data.inbox[0].text, /world level 2/);
  assert.ok(game.inboxUnread() > 0);
  game.markInboxRead();
  assert.equal(game.inboxUnread(), 0);
});

test('seasons and day phases follow the calendar and the clock', () => {
  const { game } = makeGame(1);
  assert.equal(game.season(new Date(2026, 11, 20).getTime()), 'winter');
  assert.equal(game.season(new Date(2026, 3, 5).getTime()), 'spring');
  assert.equal(game.season(new Date(2026, 6, 5).getTime()), 'summer');
  assert.equal(game.season(new Date(2026, 9, 5).getTime()), 'autumn');
  assert.equal(game.dayPhase(new Date(2026, 0, 1, 6).getTime()), 'dawn');
  assert.equal(game.dayPhase(new Date(2026, 0, 1, 12).getTime()), 'day');
  assert.equal(game.dayPhase(new Date(2026, 0, 1, 18).getTime()), 'dusk');
  assert.equal(game.dayPhase(new Date(2026, 0, 1, 23).getTime()), 'night');
});

test('Depths skill: damage has no dice, timing lowers it, traits reward the right party, guard halves', () => {
  const { game } = makeGame(5);
  const ids = ['C035', 'C001', 'C021', 'C010'].map((s) => add(game, s, 3).id);
  const run = game.startDungeon(ids);
  assert.equal(run.guards, balance.dungeon.guards);
  const dmg = (score, trait = 'normal') => game.dungeonDamage(run, 'battle', run.depth, { trait, score });
  assert.equal(dmg(0.5), dmg(0.5), 'deterministic');
  assert.ok(dmg(1) < dmg(0.6) && dmg(0.6) < dmg(0), 'better timing, less damage');
  // traits reward different parties: an even same-series crew beats Cursed, one star carries Armored
  const crew = { total: 40, strongest: 10, members: 4, bond: 0.5, powerBonus: 0 };
  const ace = { total: 40, strongest: 36, members: 2, bond: 0, powerBonus: 0 };
  assert.ok(game.dungeonEffectivePower(crew, 'cursed') > game.dungeonEffectivePower(crew, 'armored'));
  assert.ok(game.dungeonEffectivePower(ace, 'armored') > game.dungeonEffectivePower(ace, 'cursed'));
  assert.ok(game.dungeonEffectivePower(ace, 'armored') > game.dungeonEffectivePower(ace, 'normal'));
  assert.ok(game.dungeonEffectivePower(run, 'swarm') > game.dungeonEffectivePower({ ...run, members: 1 }, 'swarm'));
  const i = game.dungeonDoors(run).findIndex((k) => k === 'battle' || k === 'elite');
  const kind = game.dungeonDoors(run)[i];
  const trait = game.dungeonDoorTrait(run, i, kind);
  const plain = game.dungeonDamage(run, kind, run.depth, { trait, score: 1 });
  game.useDungeonGuard();
  const hp = run.hp;
  const out = game.chooseDungeonDoor(i, { score: 1, perfects: 3 });
  assert.equal(out.guarded, true);
  assert.equal(out.damage, Math.max(1, game.dungeonDamage({ ...run, depth: out.depth }, kind, out.depth, { trait, score: 1, guard: true })));
  assert.ok(out.damage <= plain);
  assert.equal(hp - run.hp, out.damage);
  assert.equal(run.guards, balance.dungeon.guards - 1);
  assert.equal(game.data.achievements.counts.Perfect, 3);
});
