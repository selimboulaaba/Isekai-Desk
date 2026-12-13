// Progression simulator: drives the real Game class with a fake clock and a
// simplified World (food per floor, eat cooldowns, Dragon Balls, bosses) plus a
// reasonable player bot. Prints when each milestone is reached.
// usage: npm run simulate -- [days] [hoursOpenPerDay] [seed]   (env SIM_NO_REINC=1 keeps the first life)
import fs from 'fs';
import path from 'path';
import { pathToFileURL, fileURLToPath } from 'url';

const SRC = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DAYS = Number(process.argv[2] ?? 30);
const OPEN_H = Number(process.argv[3] ?? 8);
const SEED = Number(process.argv[4] ?? 1);
const imp = (p) => import(pathToFileURL(path.join(SRC, p)).href);
const { Game } = await imp('src/core/game.js');
const { buildCatalog, mergeBalance } = await imp('src/core/catalog.js');
const { mulberry32 } = await imp('src/core/rng.js');
const { foodSpawnInterval } = await imp('src/core/rules.js');

const theme = JSON.parse(fs.readFileSync(path.join(SRC, 'themes/isekai-desk/theme.json'), 'utf8'));
const balance = mergeBalance(JSON.parse(fs.readFileSync(path.join(SRC, 'data/balance.json'), 'utf8')), theme.balance);
const OVR = process.env.SIM_OVERRIDE ? JSON.parse(fs.readFileSync(process.env.SIM_OVERRIDE, 'utf8')) : null;
const balanceFinal = OVR ? mergeBalance(balance, OVR) : balance;
Object.assign(balance, balanceFinal);
const catalog = buildCatalog(theme, balance);
let clock = Date.UTC(2026, 0, 5, 9, 0, 0);
const rng = mulberry32(SEED);
const game = new Game(catalog, balance, { rng, now: () => clock }).newGame();
const src = {}; let tag = 'other';
for (const [m, t] of [['feed','snack/eat'],['catchEvent','dragonball'],['defeatBoss','boss'],['breed','recruit'],['claimQuest','quest'],['claimDaily','daily'],['trainOffline','offline']]) {
  const orig = game[m].bind(game);
  game[m] = (...a) => { const before = game.data.tankExp; const r = orig(...a); src[t] = (src[t] ?? 0) + (game.data.tankExp - before); return r; };
}
const d = game.data;
const T0 = clock;
const day = () => ((clock - T0) / 86_400_000).toFixed(2);
const log = [];
const mark = (k, v = '') => { if (!marks[k]) { marks[k] = day(); log.push(`day ${day().padStart(6)}  ${k} ${v}`); } };
const marks = {};
game.on('levelUp', ({ level }) => mark(`world Lv ${level}${d.soul ? ` (soul ${d.soul})` : ''}`));
game.on('reincarnate', ({ soul }) => mark(`REINCARNATION #${soul}`));
const rname = ['Rookie', 'C', 'B', 'A', 'S', 'SS'];
const seenRank = (e) => mark(`first ${rname[e.level]}`);

// ---- simplified world ----
const food = []; // per floor count
const cool = new Map();
const foodTimer = [];
let cometT = 5 * 60, bossT = balance.boss.firstDelayMin * 60;
const ACTIVE = 0.6; // share of events the player notices and acts on
let bossWins = 0, bossLosses = 0;
function worldStep(dt) {
  game.tick();
  const floors = game.floorCount();
  const iv = foodSpawnInterval(balance, d.tankLevel) / game.feverSpeed();
  const maxF = balance.food.maxAlive * game.feverSpeed();
  for (let f = 0; f < floors; f++) {
    food[f] ??= balance.food.initialCount;
    foodTimer[f] = (foodTimer[f] ?? 0) + dt;
    if (foodTimer[f] >= iv) { foodTimer[f] = 0; if (food[f] < maxF) food[f]++; }
  }
  for (const e of game.placedEntities()) {
    const c = (cool.get(e.id) ?? 0) - dt;
    cool.set(e.id, c);
    if (c <= 0 && food[e.floor] > 0) {
      food[e.floor]--;
      cool.set(e.id, game.eatCooldownFor(e) + 1.5); // +1.5 s walking to the food
      game.feed(e.id);
    }
  }
  if ((cometT -= dt) <= 0) {
    cometT = (3 + rng() * 4) * 60;
    if (rng() < ACTIVE) game.catchEvent();
  }
  if ((bossT -= dt) <= 0) {
    bossT = (balance.boss.minIntervalMin + rng() * (balance.boss.maxIntervalMin - balance.boss.minIntervalMin)) * 60;
    if (rng() < ACTIVE) fightBoss();
  }
}
function fightBoss() {
  const b = balance.boss;
  const elite = rng() < b.eliteChance;
  const hp = game.bossMaxHp(elite);
  let best = 0;
  for (let f = 0; f < game.floorCount(); f++) best = Math.max(best, game.floorPower(f));
  // A casual raider: ~3 taps/s, combo ~x2, crits ~x1.24, 20% of taps on the weak point,
  // staggers worth ~15% more, one team ultimate. The clock starts after the intro.
  const fight = b.durationSec;
  const dps = 3 * b.tapDamage * 2 * 1.24 * (1 + 0.2 * (b.weakPointMult - 1)) * 1.15 * game.bossDamageMult() + best * b.dpsPerPower * game.bossDamageMult();
  const ult = hp * b.ultDamagePct + best * b.ultPowerMult * game.bossDamageMult();
  const t = Math.max(1, (hp - ult) / dps);
  for (let i = 0; i < Math.min(3 * fight, 120); i++) game.recordBossHit();
  if (t <= fight) { game.defeatBoss(elite, { bossId: `sim${game.data.tankLevel}`, t, dur: fight }); bossWins++; } else bossLosses++;
}

// ---- player bot ----
function bestPair() {
  const ok = d.entities.filter((e) => !game.breedBlockReason(e));
  ok.sort((a, b) => b.level - a.level || b.grade - a.grade);
  return ok.length >= 2 ? [ok[0], ok[1]] : null;
}
function arrange() {
  // place the strongest characters; unplace weaker ones when stronger wait in the inventory
  const placedCount = () => game.placedEntities().length;
  const unplaced = d.entities.filter((e) => !e.placed && !(game.isLarge(e) && d.tankLevel < balance.largeEntityMinTankLevel)).sort((a, b) => game.power(b) - game.power(a));
  for (const e of unplaced) {
    if (placedCount() < game.placeCapacity()) { try { game.place(e.id); } catch {} continue; }
    const weakest = game.placedEntities().filter((x) => !game.isGrowing(x)).sort((a, b) => game.power(a) - game.power(b))[0];
    if (weakest && game.power(weakest) < game.power(e)) {
      const f = weakest.floor; game.unplace(weakest.id); try { game.place(e.id, f); } catch {}
    }
  }
}
function botTurn() {
  while (game.canLevelUp()) game.levelUp();
  if (game.canReincarnate() && d.tankLevel >= game.maxLevel()) { if (!marks['reached max level']) { const tot = Object.values(src).reduce((a,b)=>a+b,0); console.log('EXP SOURCES run 1', Object.fromEntries(Object.entries(src).map(([k,v])=>[k, (100*v/tot).toFixed(1)+'%']))); } mark('reached max level'); if (!process.env.SIM_NO_REINC) game.reincarnate(); }
  try { if (game.dailyStatus().claimable) game.claimDaily(); } catch {}
  game.quests().list.forEach((q, i) => { if (!q.claimed && q.progress >= q.goal) game.claimQuest(i); });
  if (game.questBonusReady()) game.claimQuestBonus();
  while (d.tickets > 0) seenRank(game.useTicket().entity);
  while (d.hearts > 0) {
    const p = bestPair(); if (!p) break;
    try { seenRank(game.breed(p[0].id, p[1].id).entity); } catch (err) { mark('HIT ' + err.code); break; }
  }
  // fuse spent characters (no recruits left) of the same rank 10 at a time, keeping one of each skin
  const spent = new Map();
  for (const e of d.entities) {
    if (game.isBasic(e) || e.locked || e.breedMax < 0 || e.breedCount < e.breedMax) continue;
    if (!spent.has(e.level)) spent.set(e.level, []);
    spent.get(e.level).push(e);
  }
  for (const [lvl, list] of spent) {
    if (lvl >= 5 || !d.collection) continue;
    let pool = list.filter((e) => !e.placed);
    while (pool.length >= 10) { const r = game.merge(pool.slice(0, 10).map((e) => e.id)); seenRank(r.entity); pool = pool.slice(10); }
  }
  if (game.release && d.entities.length > 250) { const ids = game.releasableIds({ maxRarity: 2, includeFresh: true }); if (ids.length) game.release(ids); }
  arrange();
  const sp = Object.keys(d.collection.species).filter((s) => s !== catalog.basicId).length;
  for (const n of [10, 20, 30, 39]) if (sp >= n) mark(`Book: ${n} species`);
  const vars = Object.keys(d.collection.variants).filter((v) => !v.startsWith(catalog.basicId)).length;
  for (const n of [100, 200, 300, 400, 585]) if (vars >= n) mark(`Book: ${n} variants`);
}

// play: OPEN_H hours per day with the window open, the rest closed (offline training)
const STEP = 1;
for (let dd = 0; dd < DAYS; dd++) {
  const dayStart = T0 + dd * 86_400_000;
  clock = dayStart;
  if (dd > 0) {
    // reopen after the night: hearts refill and offline training
    const away = clock - d.lastSeen;
    const tr = game.trainOffline(away); game.tick();
    if (tr.exp) log.push(`day ${day().padStart(6)}  (offline training +${tr.exp} exp over ${tr.minutes} min)`);
  }
  for (let s = 0; s < OPEN_H * 3600; s += STEP) {
    clock += STEP * 1000;
    worldStep(STEP);
    if (s % 10 === 0) botTurn();
  }
  d.lastSeen = clock;
}
const sp = Object.keys(d.collection.species).filter((s) => s !== catalog.basicId).length;
const vars = Object.keys(d.collection.variants).filter((v) => !v.startsWith(catalog.basicId)).length;
console.log(log.filter((l) => !l.includes('offline')).join('\n'));
const byRank = [0, 0, 0, 0, 0, 0]; for (const e of d.entities) byRank[e.level]++;
console.log(`\nafter ${DAYS} days x ${OPEN_H}h: Lv ${d.tankLevel}, soul ${d.soul}, ${d.entities.length} entities, by rank ${byRank.map((n, i) => rname[i] + ':' + n).join(' ')}`);
console.log(`Book ${sp}/39 species, ${vars}/585 variants; bosses won ${bossWins} lost ${bossLosses}; tickets used, achievements ${d.achievements.unlocked.length}/${balance.achievements.length}`);
console.log('floor powers', Array.from({ length: game.floorCount() }, (_, f) => Math.round(game.floorPower(f))).join(' '), 'boss hp', game.bossMaxHp(false), game.bossMaxHp(true), 'placed', game.placedEntities().length, '/', game.placeCapacity());
