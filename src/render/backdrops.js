// Location backdrops: each one paints the whole floor interior (sky, scenery, ground)
// in art pixels for a given size. W/H = inner size, F = y where the ground starts.
// The worlds themselves live in worlds.js; add one there, then use
// "environment": { "backdrop": "<name>" } in a theme stage.

import { mulberry32, hashString } from '../core/rng.js';
import { Painter, finish } from './paint.js';
import { WORLDS } from './worlds.js';

export * from './paint.js';

export const BACKDROPS = { ...WORLDS };
// older theme files used generic names; keep them pointing at the same places
Object.assign(BACKDROPS, {
  ninjaVillage: BACKDROPS.hiddenLeaf, pirateShip: BACKDROPS.thousandSunny, coralCove: BACKDROPS.kameHouse,
  willowTown: BACKDROPS.palletTown, heroAcademy: BACKDROPS.uaHigh, moonGrove: BACKDROPS.fujikasane,
  foxShrine: BACKDROPS.miyamizuShrine, hotSpring: BACKDROPS.aburaya, skyRampart: BACKDROPS.shiganshina,
  neonHarbor: BACKDROPS.tokyo3,
});

export function drawBackdrop(id, W, H, F, seed = 1) {
  const P = new Painter(W, H);
  const rng = mulberry32(hashString(`${id}:${seed}`));
  (BACKDROPS[id] ?? BACKDROPS.hiddenLeaf)(P, W, H, F, rng);
  finish(P, W, H, F);
  return P.canvas;
}
