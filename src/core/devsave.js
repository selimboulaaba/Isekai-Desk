// Developer save: a game state with everything unlocked, for testing every screen.
// - max world level (all 10 worlds and their rookies), every prop
// - every skin (all 15 variants) of every character, the whole Book discovered
// - every achievement unlocked
// - test material: 10 C-rank copies for Fusion, grown rookies for Recruit, growing rookies to feed
// - full hearts plus the daily bonus cap, and an empty world so every slot is free

import { Game } from './game.js';

export function buildDeveloperSave(catalog, balance) {
  const game = new Game(catalog, balance).newGame();
  const d = game.data;

  // every world (each level-up also grants that world's rookie and a prop)
  while (!game.expProgress().isMax) { game.addExp(1e9); game.levelUp(); }

  // every prop
  for (const def of catalog.decorations.values()) {
    if (!d.unlockedDecor.includes(def.id)) { d.unlockedDecor.push(def.id); game.addDecor(def.id); }
  }

  // every skin of every character, so any variant can be picked and placed
  const all = [...catalog.species.values()].filter((s) => !s.basic);
  for (const s of all) {
    for (const v of s.variants) {
      game.addEntity({ speciesId: s.id, grade: v.grade, variantId: v.id }, { autoPlace: false, silent: true });
    }
    for (const v of s.variants) d.collection.variants[v.id] = true;
    d.collection.species[s.id] = true;
  }
  for (const v of catalog.species.get(catalog.basicId).variants) d.collection.variants[v.id] = true;

  // Fusion test: ten C-rank characters
  const cRank = catalog.byRarity.get(1)[0];
  for (let i = 0; i < 10; i++) {
    game.addEntity({ speciesId: cRank, grade: 1, variantId: `${cRank}_1_0` }, { autoPlace: false, silent: true });
  }

  // Recruit test: fully grown rookies of every look; plus a few still growing to feed
  for (const look of game.unlockedRookieLooks()) {
    const { entity } = game.addEntity(game.rookie(look), { autoPlace: false, silent: true });
    entity.growth = balance.growth.max;
  }
  for (const e of d.entities) if (game.isBasic(e) && e.placed) e.growth = Math.floor(balance.growth.max / 2);

  // Every achievement unlocked, including the gameplay counters (Raise, Breed,
  // Merge, Tap, Craft, Comet, DailyStreak) that a fresh save starts at zero.
  for (const a of balance.achievements) game.setAchievement(a.type, a.value);

  d.hearts = balance.breed.heartsMax + (balance.daily?.bonusHeartCap ?? 0);

  // Leave the world empty: every placement slot is free for testing any skin.
  for (const e of d.entities) e.placed = false;

  return game.serialize();
}

// True when a saved developer file already has every skin as a placeable entity.
// Older developer files only kept the best variant of each character.
export function developerSaveHasAllSkins(catalog, data) {
  const owned = new Set((data?.entities ?? []).map((e) => e.variantId));
  for (const s of catalog.species.values()) {
    for (const v of s.variants) if (!owned.has(v.id)) return false;
  }
  return true;
}

// True when a saved developer file really is the "everything unlocked" state.
// Older files may have every skin but still miss worlds, props or achievements.
export function developerSaveIsComplete(catalog, balance, data) {
  if (!data?.entities || !developerSaveHasAllSkins(catalog, data)) return false;
  const maxLevel = balance.tankLevels[balance.tankLevels.length - 1].level;
  if ((data.tankLevel ?? 0) < maxLevel) return false;
  if ((data.unlockedDecor?.length ?? 0) < catalog.decorations.size) return false;
  const unlocked = new Set(data.achievements?.unlocked ?? []);
  for (const a of balance.achievements) {
    if (!unlocked.has(`${a.type}_${a.value}`)) return false;
  }
  return true;
}
