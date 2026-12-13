// Pure game rules recovered from PC FISH.
// Probabilities are integer weights out of 10000, indexed by rarity level - 1.

import { MAX_RARITY, MAX_GRADE } from './catalog.js';
import { weightedIndex, pick } from './rng.js';

// UIBreedForecast: breed_level[sum of parent levels].
export function breedForecast(balance, parentLevels) {
  const total = Math.max(0, Math.min(10, parentLevels.reduce((a, b) => a + b, 0)));
  return [...balance.breed.levelTable[String(total)]];
}

// UIMergeForecast (decompiled):
//   avg = sum/count; lo = floor(avg)+1; hi = ceil(avg)+1 (clamped to 5)
//   lo == hi -> 100% lo, else P(hi) = round(frac*100)%, P(lo) = remainder.
export function mergeForecast(materialLevels) {
  const weights = new Array(MAX_RARITY).fill(0);
  const count = materialLevels.length;
  const avg = count > 0 ? materialLevels.reduce((a, b) => a + b, 0) / count : 0;
  const lo = Math.min(MAX_RARITY, Math.floor(avg) + 1);
  const hi = Math.min(MAX_RARITY, Math.ceil(avg) + 1);
  if (lo === hi) {
    weights[lo - 1] = 10000;
  } else {
    const pct = Math.round((avg - Math.floor(avg)) * 100);
    weights[lo - 1] = (100 - pct) * 100;
    weights[hi - 1] = pct * 100;
  }
  return weights;
}

export function rollRarity(rng, weights) {
  return weightedIndex(rng, weights) + 1;
}

export function rollGrade(rng, balance) {
  const w = [];
  for (let g = 1; g <= MAX_GRADE; g++) w.push(balance.grades.rollWeights[g] ?? 0);
  return weightedIndex(rng, w) + 1;
}

// Server-side in the original: choose a species of the rarity, a grade, then a variant.
export function rollOffspring(rng, catalog, balance, rarity, opts = {}) {
  const speciesId = opts.speciesId ?? pick(rng, catalog.byRarity.get(rarity));
  const grade = opts.grade ?? rollGrade(rng, balance);
  const variant = pick(rng, catalog.variantsOf(speciesId, grade));
  return { speciesId, grade, variantId: variant.id, level: catalog.species.get(speciesId).rarity };
}

export function foodSpawnInterval(balance, tankLevel) {
  for (const row of balance.food.spawnIntervalByTankLevel) {
    if (tankLevel >= row.minLevel) return row.sec;
  }
  return 6;
}

export function tankLevelRow(balance, level) {
  return balance.tankLevels.find((r) => r.level === level) ?? balance.tankLevels[balance.tankLevels.length - 1];
}

// Every floor of the tower has the same inner size (world units).
export function floorDimensions(balance) {
  const f = balance.floors ?? { width: 2.8, height: 0.8 };
  return { w: f.width, h: f.height };
}

// Cumulative exp needed to *reach* `level` (tank_level.exp column).
export function cumulativeExpForLevel(balance, level) {
  let sum = 0;
  for (const row of balance.tankLevels) {
    if (row.level >= level) break;
    sum += row.requireExp;
  }
  return sum;
}
