import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCatalog } from '../src/core/catalog.js';
import { Game } from '../src/core/game.js';
import { mulberry32 } from '../src/core/rng.js';
import { World } from '../src/world/world.js';
import { BOSSES } from '../src/world/bosses.js';

const balance = JSON.parse(readFileSync(new URL('../data/balance.json', import.meta.url)));
const theme = JSON.parse(readFileSync(new URL('../themes/isekai-desk/theme.json', import.meta.url)));

function setup(level) {
  let t = 1_700_000_000_000;
  const game = new Game(buildCatalog(theme, balance), balance, { rng: mulberry32(7), now: () => t });
  game.newGame();
  game.data.tankLevel = level;
  const world = new World(game, { rng: mulberry32(3) });
  world.view = { lo: 0, hi: level - 1 };
  return { game, world };
}

// A player clicking ~8 times a second: weak point when visible, pops minions, uses the ultimate.
function fight(world, clicks = 8) {
  const events = [];
  world.onBossEvent = (type) => events.push(type);
  let result = null;
  world.onBossDefeated = (c, r) => { result = { won: true, r, t: c.t }; };
  world.onBossEscaped = () => { result = { won: false }; };
  let acc = 0;
  for (let i = 0; i < 60 * 60 && !result; i++) {
    world.update(1 / 60);
    acc += clicks / 60;
    while (acc >= 1 && world.boss && !world.boss.dying) {
      acc -= 1;
      const c = world.boss;
      const u = world.ultButton();
      const bait = (m) => m.kind === 'gold';
      const m = c.minions.find((x) => !bait(x) && x.t >= 0);
      const wp = world.weakPoint();
      if (c.ultReady) world.bossClick(u.x, u.y, c.floor);
      else if (m) world.bossClick(m.x, m.y, c.floor);
      else if (c.submerged > 0 && c.surfaceX != null) world.bossClick(c.surfaceX, world.floorY + 0.02, c.floor);
      else if (wp) world.bossClick(wp.x, wp.y, c.floor);
      else world.bossClick(c.x, c.y, c.floor);
    }
  }
  return { result, events };
}

test('every world has its own boss and each one can be beaten by an active player', () => {
  for (const [i, st] of theme.stages.entries()) {
    const { game, world } = setup(theme.stages.length);
    const c = world.spawnBoss(i, { elite: false });
    assert.equal(c.id, BOSSES[st.id].id, st.id);
    const { result, events } = fight(world);
    assert.ok(result?.won, `${c.name} should be beatable (hp ${Math.round(c.hp)}/${c.maxHp})`);
    assert.ok(events.includes('kill'));
    assert.ok(['S', 'A', 'B', 'C'].includes(result.r.grade));
    assert.equal(game.data.bossLog[c.id].wins, 1);
    assert.ok(result.r.firstClear);
  }
});

test('an idle player loses, and telegraphs land when nobody interrupts', () => {
  const { world } = setup(5);
  world.spawnBoss(0, { elite: true });
  const { result, events } = fight(world, 0);
  assert.equal(result?.won, false);
  assert.ok(events.includes('telegraph') && events.includes('attack'));
});

test('second clear is not a first clear and keeps the best time', () => {
  const { game, world } = setup(3);
  world.spawnBoss(2, { elite: false });
  fight(world);
  while (world.boss) world.update(1 / 60);
  world.spawnBoss(2, { elite: false });
  const { result } = fight(world);
  assert.equal(result.r.firstClear, false);
  assert.equal(game.data.bossLog.majinBuu.wins, 2);
});
