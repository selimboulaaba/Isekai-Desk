// Anime character shapes (64x64 art, facing right). The sprite bank displays them
// at half size, so they keep the same on-screen footprint as the old 32x32 art.
//
// A chibi character is described in theme.json like:
//   "sprite": { "shape": "chibi", "design": "pirate", "hair": "long", "hairColor": "#ffd43a",
//               "skin": "#ffd9b8", "outfit": "#ff8a1f", "accent": "#2a3a6a", "pants": "#ff8a1f" }
//
// "design" selects a role-accurate look (pirate, ninja, mage, knight, samurai, ...).
// Any explicit hair/outfit/accessory value in the theme overrides the design default.
//
// Generic options:
//   hair:    short | spiky | flame | messy | wild | bowl | long | bob | bald | antenna |
//            undercut | ponytail | twintails | topknot | hime | braid | wavy | buns |
//            mohawk | slick | shaggy | wolf | dragon | monk | hooded
//   pattern: plain | jacket | check | cloud | gi | vest | stripe | zip | flame | suit | floral | star
//   acc:     headband cap mask blindfold scarf whiskers marks nose horns cape sword swords3
//            cloak haori collar glasses goggles flower eyepatch catears
//   hat:     wizard | witch | tricorn | straw | helmet | crown | hood | tokin | cap | flowercrown | halo
//   prop:    staff | sword | katana | bow | wrench | mic | book | lantern | gohei | spear | shield |
//            scythe | fan | bouquet | package | kunai | cutlass | orb
//   face:    smile | happy | stern | fang | closed | mask | cat | shy | determined | evil | calm | glow
//   tail:    cat | fox | wolf | dragon | bunny | kitsune
//   wings:   angel | tengu | dragon | fairy | mecha
//   build:   slim | normal | broad | tall
//
// Other shapes: critter ("critter": "cat" | "bunny"), fox (kitsune), mecha, golem, spirit (forest mochi),
// plus the canon creatures from designs-anime.js: doraemon, kyubey, gundam, eva01, kurama, laputaRobot, totoro.
// Canon character designs (naruto, luffy, gokuSSJ, ...) also live in designs-anime.js.
// Variants recolour the outfit/accent only (hair and skin stay recognisable); ★5 gets gold accents.

import { hsl, hslToCss, adjust, ink, mix, hslToHex, bayer } from './pixel.js';
import { animeDesigns, animeCreatures } from './designs-anime.js';
import { canonCreatures } from './creatures-anime.js';
import { chibiKit } from './chibi.js';
import { castSpecs } from './cast.js';

const W = 4, K = 5, OUTLINE = 8;
const SKIN = 10, SKIN_D = 11, SKIN_L = 12;
const HAIR = 13, HAIR_D = 14, HAIR_L = 15;
const OUT = 16, OUT_D = 17, OUT_L = 18;
const ACC = 19, ACC_D = 20;
const PANTS = 21, SHOES = 22;
const EYE_W = 23, EYE = 24, EYE_L = 25;
const MARK = 26, BLUSH = 27;
const METAL = 28, METAL_D = 29;
const EX = 30, EX2 = 31;
const GOLD = 32, WOOD = 33;
const WING = 34, TAIL = 35;
const STONE = 36, STONE_D = 37, MOSS = 38;
const GLOW = 39;
const PANTS_D = 40, PANTS_L = 41, SHOES_L = 42, EX_L = 43;
const EYE_D = 44, EYE_LT = 45, MARK_D = 46, GOLD_D = 47, W_D = 48, WOOD_D = 49;

const HEADISH = new Set([SKIN, SKIN_D, SKIN_L, HAIR, HAIR_D, HAIR_L]);
const SKINISH = new Set([SKIN, SKIN_D, SKIN_L]);

export function characterPalette(s, t) {
  const fixed = (hex, o = {}) => hslToCss(adjust(hsl(hex), o));
  const tr = (hex, o = {}) => hslToCss(adjust(adjust(hsl(hex), t), o));
  const body = s.shape !== 'chibi'; // non-human shapes recolour their body for variants
  const skin = s.skin ?? '#ffd9b8';
  const outfit = s.outfit ?? '#3a6aff';
  const hair = s.hairColor ?? '#2a2030';
  const accent = s.accent ?? '#ffffff';
  // Tinted linework: the outline samples the character's own colours so it
  // reads as painted ink rather than a black sticker border.
  const line = hslToHex(hsl(mix(ink(outfit, 0.66), ink(hair, 0.7), 0.45)));
  const dark = (hex, o = { dl: -0.14, dh: 8, ds: 1.06 }) => hslToCss(adjust(hsl(hex), o));
  return {
    [W]: '#ffffff', [K]: '#141018', [OUTLINE]: line,
    [SKIN]: body ? tr(skin) : fixed(skin),
    [SKIN_D]: body ? tr(skin, { dl: -0.15, dh: 10, ds: 1.08 }) : dark(skin),
    [SKIN_L]: body ? tr(skin, { dl: 0.055, dh: -4 }) : fixed(skin, { dl: 0.055, dh: -4 }),
    [HAIR]: fixed(hair),
    [HAIR_D]: fixed(hair, { dl: -0.1, dh: 12, ds: 1.1 }),
    [HAIR_L]: fixed(hair, { dl: 0.14, dh: -10 }),
    [OUT]: tr(outfit), [OUT_D]: tr(outfit, { dl: -0.12, dh: 10, ds: 1.05 }), [OUT_L]: tr(outfit, { dl: 0.1, dh: -6 }),
    [ACC]: t.gold ? 'hsl(48, 100%, 62%)' : tr(accent),
    [ACC_D]: t.gold ? 'hsl(40, 90%, 44%)' : tr(accent, { dl: -0.12, dh: 8 }),
    [PANTS]: s.pants ? tr(s.pants) : tr(outfit, { dl: -0.2 }),
    [PANTS_D]: s.pants ? tr(s.pants, { dl: -0.12, dh: 10 }) : tr(outfit, { dl: -0.34, dh: 10 }),
    [PANTS_L]: s.pants ? tr(s.pants, { dl: 0.1 }) : tr(outfit, { dl: -0.08 }),
    [SHOES]: fixed(s.shoes ?? '#3a2a2a'),
    [SHOES_L]: fixed(s.shoes ?? '#3a2a2a', { dl: 0.12 }),
    [EYE_W]: '#ffffff',
    [EYE]: fixed(s.eye ?? '#2a2030'),
    [EYE_D]: fixed(s.eye ?? '#2a2030', { dl: -0.09, ds: 1.05 }),
    [EYE_LT]: mix(fixed(s.eye ?? '#2a2030'), '#ffffff', 0.4),
    [EYE_L]: '#ffffff',
    [MARK]: fixed(s.mark ?? '#c8343c'),
    [MARK_D]: fixed(s.mark ?? '#c8343c', { dl: -0.13, dh: 5, ds: 1.04 }),
    [BLUSH]: fixed(s.blush ?? '#ff9ab0', { dl: 0.08 }),
    [METAL]: fixed(s.metal ?? '#c8ccd8'),
    [METAL_D]: fixed(s.metal ?? '#c8ccd8', { dl: -0.18 }),
    [EX]: fixed(s.extra ?? '#2a2a3a'),
    [EX2]: fixed(s.extra2 ?? '#ffffff'),
    [EX_L]: fixed(s.extra ?? '#2a2a3a', { dl: 0.1 }),
    [GOLD]: t.gold ? 'hsl(48, 100%, 64%)' : fixed(s.gold ?? '#e8b84a'),
    [GOLD_D]: t.gold ? 'hsl(42, 92%, 44%)' : fixed(s.gold ?? '#e8b84a', { dl: -0.16, dh: 4 }),
    [W_D]: '#ddd7c8',
    [WOOD]: fixed(s.wood ?? '#8a5a32'),
    [WOOD_D]: fixed(s.wood ?? '#8a5a32', { dl: -0.13, dh: 6 }),
    [WING]: fixed(s.wing ?? s.extra2 ?? '#ffffff'),
    [TAIL]: body ? tr(s.tailColor ?? skin) : fixed(s.tailColor ?? hair),
    [STONE]: body ? tr(s.stone ?? '#8a8a7a') : fixed(s.stone ?? '#8a8a7a'),
    [STONE_D]: body ? tr(s.stone ?? '#8a8a7a', { dl: -0.16 }) : fixed(s.stone ?? '#8a8a7a', { dl: -0.16 }),
    [MOSS]: fixed(s.moss ?? '#6a9a4a'),
    [GLOW]: fixed(s.glow ?? s.accent ?? '#6ad8ff'),
  };
}

// ---------- tiny helpers ----------
function headPixels(g, fn) {
  g.each((x, y, v) => { if (HEADISH.has(v) && y <= 35) fn(x, y); });
}
function skinPixels(g, fn) {
  g.each((x, y, v) => { if (SKINISH.has(v) && y <= 35) fn(x, y); });
}
function hline(g, x0, x1, y, v) { for (let x = x0; x <= x1; x++) g.set(x, y, v); }
function vline(g, x, y0, y1, v) { for (let y = y0; y <= y1; y++) g.set(x, y, v); }
function line(g, x0, y0, x1, y1, v, thick = 1) {
  const dx = x1 - x0, dy = y1 - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + (dx * i) / n), y = Math.round(y0 + (dy * i) / n);
    for (let ox = 0; ox < thick; ox++) for (let oy = 0; oy < thick; oy++) g.set(x + ox, y + oy, v);
  }
}
function shade(g, x0, y0, x1, y1, from, to) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (g.get(x, y) === from) g.set(x, y, to);
}

// ---------- hair ----------
// The cap follows the head silhouette instead of a flat strip, and the fringe
// is a solid mass with pointed locks. Every line is drawn on the art grid, so
// it stays legible when the sprite is blown up.
function hairCap(g, top = 12, side = 21) {
  const rightSide = 67 - side;
  headPixels(g, (x, y) => {
    if (y <= top) g.set(x, y, HAIR);
    else if (y <= 27 && (x <= side || x >= rightSide)) g.set(x, y, HAIR);
  });
}
function bangs(g, y0 = 13, y1 = 18, x0 = 20, x1 = 47) {
  // A solid root band plus overlapping clumps. Each clump has its own length,
  // pointed tip and one seam, so the fringe reads as separate locks of hair
  // instead of a flat helmet. Tips stop around y15-17, leaving the brows clear.
  const span = x1 - x0 + 1;
  const n = Math.max(5, Math.round(span / 4.6));
  const cut = [];
  for (let i = 0; i <= n; i++) cut.push(x0 + Math.round((span * i) / n));
  for (let x = x0; x <= x1; x++) {
    for (let y = y0; y <= y0 + 1; y++) if (HEADISH.has(g.get(x, y))) g.set(x, y, HAIR);
  }
  for (let i = 0; i < n; i++) {
    const a = cut[i], b = cut[i + 1] - 1;
    if (b < a) continue;
    const cx = (a + b) / 2;
    const drop = [2, 4, 3, 4, 2, 3][i % 6];
    const tip = Math.min(y1, y0 + drop);
    const half = Math.max(1, (b - a + 1) / 2);
    for (let x = a; x <= b; x++) {
      const edge = Math.abs(x + 0.5 - cx) / half;       // 0 centre, 1 edge
      const end = Math.round(tip - edge * (i % 2 ? 1.4 : 0.7));
      for (let y = y0 + 1; y <= end; y++) if (HEADISH.has(g.get(x, y))) g.set(x, y, HAIR);
      if (end > y0 + 1 && HEADISH.has(g.get(x, end))) g.set(x, end, HAIR_D);
      // one glint per few clumps, placed on the clump crown
      if (i % 3 === 0 && x === Math.round(cx) && HEADISH.has(g.get(x, y0 + 1))) g.set(x, y0 + 1, HAIR_L);
    }
    // a single seam down every other clump; staggered so it never looks like a comb
    if (i % 2 === 0 && b < x1) {
      for (let y = y0 + 2; y <= tip; y++) if (g.get(b, y) === HAIR) g.set(b, y, HAIR_D);
    }
  }
  // face-framing strands
  for (const x of [18, 19, 20, 45, 46, 47]) for (let y = 17; y <= 28; y++) if (SKINISH.has(g.get(x, y))) g.set(x, y, HAIR);
}
function hairShine(g) {
  // Sheen follows the crown column by column, sitting 1-3 px inside the hair
  // silhouette and breaking into runs. This is what makes hair read as a glossy
  // volume rather than a flat cap, and it also glints along individual spikes.
  for (let x = 14; x <= 51; x++) {
    let y = 0;
    while (y < 34 && g.get(x, y) !== HAIR) y++;
    if (y >= 34) continue;
    const off = ((x % 17) < 9) ? 2 : 3;              // stepped band, not noise
    const yy = y + off;
    if (g.get(x, yy) === HAIR && x % 9 < 6) {
      g.set(x, yy, HAIR_L);
      if (g.get(x, yy + 1) === HAIR && g.get(x, yy + 2) === HAIR) g.set(x, yy + 1, HAIR_L);
    }
    if (g.get(x, yy + 2) === HAIR && (x * 7) % 17 === 0) g.set(x, yy + 2, HAIR_L);
  }
  // two specular sparks on the crown
  for (const [x, y] of [[24, 10], [25, 9], [38, 9], [39, 10]]) {
    if (g.get(x, y) === HAIR) g.set(x, y, HAIR_L);
  }
}
// Hair is a solid mass with depth: the underside of the fringe drops one ramp
// step, and the forehead sits in its shadow. Only the row directly under the
// fringe darkens, so no comb/zipper pattern appears.
function hairDepth(g) {
  const underside = [];
  g.each((x, y, v) => {
    if (v !== HAIR) return;
    if (SKINISH.has(g.get(x, y + 1))) underside.push([x, y]);
  });
  for (const [x, y] of underside) g.set(x, y, HAIR_D);
  // single soft shadow row directly under the fringe (no speckled forehead)
  for (let x = 17; x <= 48; x++) {
    for (let y = 15; y <= 20; y++) {
      if (!SKINISH.has(g.get(x, y))) continue;
      const up = g.get(x, y - 1);
      if (up === HAIR || up === HAIR_D) { g.set(x, y, SKIN_D); break; }
    }
  }
}
// Soft form shading on the face: one shaded column at the far cheek and a
// shadow under the chin. Keeps the head from looking like a flat circle.
function headVolume(g) {
  const marks = [];
  g.each((x, y, v) => {
    if (!SKINISH.has(v) || y > 34) return;
    if (x > 40 && !SKINISH.has(g.get(x + 1, y))) marks.push([x, y]);
    if (y > 29 && !SKINISH.has(g.get(x, y + 1))) marks.push([x, y]);
  });
  for (const [x, y] of marks) if (g.get(x, y) === SKIN) g.set(x, y, SKIN_D);
  // a small catch of light along the lit cheek (no forehead blotches)
  for (const [x, y] of [[24, 24], [25, 23], [26, 23], [27, 22], [33, 26], [34, 26]]) if (g.get(x, y) === SKIN) g.set(x, y, SKIN_L);
}
function hairBackLong(g, len = 52, color = HAIR) {
  for (let y = 16; y <= len; y++) {
    const w = y < 28 ? 2 : 3;
    for (let x = 15; x < 15 + w; x++) g.set(x, y, color);
    for (let x = 51 - w; x <= 50; x++) g.set(x, y, color);
  }
  // long hair is a set of slabs, not a curtain: broken lock seams and glints
  for (let y = 24; y <= len - 4; y++) {
    if ((y + 3) % 14 < 9 && g.get(17, y) === color) g.set(17, y, HAIR_D);
    if ((y + 9) % 14 < 9 && g.get(48, y) === color) g.set(48, y, HAIR_D);
    if ((y + 1) % 19 < 2 && g.get(15, y) === color) g.set(15, y, HAIR_L);
    if ((y + 11) % 19 < 2 && g.get(50, y) === color) g.set(50, y, HAIR_L);
  }
  // taper the ends into points instead of cutting the hair off flat
  for (let k = 0; k < 6; k++) {
    g.set(15 + (k % 2), len - k, color);
    g.set(50 - (k % 2), len - k, color);
  }
  g.set(14, len - 3, color); g.set(51, len - 3, color);
}
// Rounded hair masses (buns, knots) lit from the upper-left: a crescent of
// highlight inside the top-left, a core shadow on the lower-right.
function hairBall(g, cx, cy, rx, ry) {
  g.ellipse(cx, cy, rx, ry, HAIR);
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (g.get(x, y) !== HAIR) continue;
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 0.18 && d < 0.9 && nx < 0.15 && ny < 0.35) g.set(x, y, HAIR_L);
      else if (d > 0.4 && (nx > 0.4 || ny > 0.5)) g.set(x, y, HAIR_D);
    }
  }
}
// Tube shading for a chain of overlapping ellipses (ponytails, twintails).
function hairTube(g, pts) {
  for (const [cx, cy] of pts) {
    for (const [dx, dy, v] of [[-2, -1, HAIR_L], [2, 1, HAIR_D], [0, -2, HAIR_L]]) {
      const x = Math.round(cx + dx), y = Math.round(cy + dy);
      if (g.get(x, y) === HAIR) g.set(x, y, v);
    }
  }
}
function hairFrontSide(g, len = 30, color = HAIR) {
  for (const x of [18, 19, 20, 46, 47, 48]) for (let y = 17; y <= len; y++) if (SKINISH.has(g.get(x, y))) g.set(x, y, color);
}

const HAIR_STYLES = {
  short(g) { hairCap(g, 13, 22); bangs(g, 13, 19); hairFrontSide(g, 26); },
  spiky(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    for (let k = 0; k < 7; k++) {
      const bx = 19 + k * 4.3;
      g.polygon([[bx, 14], [bx + 5, 14], [bx + 2.5, k % 2 ? 1 : 5]], HAIR);
    }
    g.polygon([[20, 12], [20, 24], [7, 16]], HAIR);
    g.polygon([[20, 20], [20, 30], [8, 30]], HAIR);
  },
  flame(g) {
    hairCap(g, 13, 22);
    for (let k = 0; k < 7; k++) {
      const bx = 19 + k * 4.3;
      g.polygon([[bx, 14], [bx + 5, 14], [bx + 2.5, k % 2 ? -1 : 5]], HAIR);
    }
    g.polygon([[20, 14], [20, 24], [7, 10]], HAIR);
    g.polygon([[45, 14], [45, 24], [57, 9]], HAIR);
  },
  messy(g, rng) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    for (let i = 0; i < 10; i++) g.ellipse(20 + rng() * 27, 7 + rng() * 5, 2.6, 2.4, HAIR);
  },
  wild(g, rng) {
    HAIR_STYLES.spiky(g);
    for (let i = 0; i < 9; i++) g.ellipse(16 + rng() * 34, 3 + rng() * 7, 3, 2.8, HAIR);
  },
  bowl(g) {
    headPixels(g, (x, y) => { if (y <= 17 || (x <= 22 && y <= 27) || (x >= 46 && y <= 27)) g.set(x, y, HAIR); });
    bangs(g, 13, 19, 22, 45);
  },
  long(g) { hairBackLong(g, 54); hairCap(g, 13, 22); bangs(g, 13, 19); hairFrontSide(g, 34); },
  bob(g) {
    hairBackLong(g, 34); hairCap(g, 13, 22); bangs(g, 13, 19);
    for (const x of [18, 19, 20, 46, 47, 48]) for (let y = 17; y <= 33; y++) if (SKINISH.has(g.get(x, y))) g.set(x, y, HAIR);
    g.rect(15, 27, 20, 34, HAIR); g.rect(46, 27, 51, 34, HAIR);
  },
  bald(g) { g.set(28, 11, SKIN_L); g.set(29, 10, SKIN_L); g.set(30, 9, SKIN_L); g.set(31, 10, SKIN_L); },
  antenna(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    g.polygon([[27, 14], [31, 14], [23, -2]], HAIR);
    g.polygon([[35, 14], [39, 14], [42, -2]], HAIR);
  },
  undercut(g) {
    headPixels(g, (x, y) => {
      if (y <= 13) g.set(x, y, HAIR);
      else if (y <= 26 && x >= 26 && x <= 41) g.set(x, y, HAIR);
      else if (y <= 26 && (x <= 22 || x >= 46)) g.set(x, y, HAIR_D);
    });
    bangs(g, 13, 18, 26, 41);
  },
  ponytail(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const cx = 16 - i * 0.8, cy = 20 + i * 2.1;
      g.ellipse(cx, cy, 3.2, 2.6, HAIR);
      pts.push([cx, cy]);
    }
    hairTube(g, pts);
    g.rect(16, 18, 19, 20, ACC);
  },
  twintails(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    const left = [], right = [];
    for (let i = 0; i < 12; i++) {
      const lx = 14 - i * 0.5, rx = 52 + i * 0.5, cy = 18 + i * 2.2;
      g.ellipse(lx, cy, 3, 2.6, HAIR);
      g.ellipse(rx, cy, 3, 2.6, HAIR);
      left.push([lx, cy]); right.push([rx, cy]);
    }
    hairTube(g, left); hairTube(g, right);
    g.rect(14, 16, 17, 19, ACC); g.rect(50, 16, 53, 19, ACC);
  },
  topknot(g) {
    headPixels(g, (x, y) => { if (y <= 13 || (y <= 24 && (x <= 21 || x >= 47))) g.set(x, y, HAIR); });
    hairBall(g, 33, 5, 6, 4.5);
    g.rect(31, 7, 35, 8, HAIR_D);
    bangs(g, 13, 18, 24, 43);
  },
  hime(g) {
    hairBackLong(g, 56); hairCap(g, 13, 22);
    // centre-parted fringe with a visible parting
    bangs(g, 13, 20, 20, 32);
    bangs(g, 13, 20, 34, 47);
    for (let y = 13; y <= 18; y++) g.set(33, y, HAIR_D);
    hairFrontSide(g, 40);
  },
  braid(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    for (let i = 0; i < 12; i++) {
      const x = 18 + (i % 2 ? 2 : 0), cy = 27 + i * 2.4;
      g.ellipse(x, cy, 3.2, 2.8, i % 2 ? HAIR : HAIR_D);
      if (i % 2 === 0) {
        const hx = Math.round(x - 1), hy = Math.round(cy - 1);
        if (g.get(hx, hy) === HAIR) g.set(hx, hy, HAIR_L);
      }
    }
    g.rect(17, 54, 21, 56, ACC);
  },
  wavy(g) {
    hairBackLong(g, 56); hairCap(g, 13, 22); bangs(g, 13, 19);
    for (let i = 0; i < 6; i++) {
      g.ellipse(14 + (i % 2) * 4, 32 + i * 4, 3.6, 3.2, HAIR);
      g.ellipse(52 - (i % 2) * 4, 32 + i * 4, 3.6, 3.2, HAIR);
    }
  },
  buns(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    hairBall(g, 18, 8, 5.5, 5); hairBall(g, 48, 8, 5.5, 5);
  },
  mohawk(g) {
    headPixels(g, (x, y) => { if (y <= 13 && x >= 28 && x <= 38) g.set(x, y, HAIR); });
    g.polygon([[28, 13], [38, 13], [36, -1], [30, -1]], HAIR);
    g.rect(20, 22, 23, 26, HAIR_D); g.rect(44, 22, 47, 26, HAIR_D);
  },
  slick(g) {
    headPixels(g, (x, y) => { if (y <= 14) g.set(x, y, HAIR); });
    for (let x = 22; x <= 45; x++) g.set(x, 14, HAIR_D);
    g.rect(18, 15, 21, 24, HAIR_D); g.rect(46, 15, 49, 24, HAIR_D);
  },
  shaggy(g, rng) {
    hairBackLong(g, 48); hairCap(g, 13, 22); bangs(g, 13, 20);
    for (let i = 0; i < 9; i++) g.ellipse(16 + rng() * 34, 5 + rng() * 6, 3.2, 2.8, HAIR);
  },
  wolf(g) {
    hairCap(g, 13, 22); bangs(g, 13, 19);
    g.polygon([[19, 14], [26, 10], [20, 1]], HAIR);
    g.polygon([[40, 10], [47, 14], [46, 1]], HAIR);
    g.set(22, 6, EX); g.set(44, 6, EX);
  },
  dragon(g) {
    HAIR_STYLES.spiky(g);
    g.polygon([[20, 12], [24, 10], [18, -1]], EX2);
    g.polygon([[42, 10], [46, 12], [48, -1]], EX2);
  },
  monk(g) { g.set(30, 9, SKIN_L); g.set(31, 8, SKIN_L); g.set(32, 8, SKIN_L); g.set(34, 9, SKIN_L); },
  hooded(g) {
    headPixels(g, (x, y) => { if (y <= 17 || x <= 21 || x >= 47) g.set(x, y, OUT_D); });
    bangs(g, 15, 19, 24, 43);
  },
};

function drawHair(g, s, rng) {
  const style = s.hair ?? 'short';
  (HAIR_STYLES[style] ?? HAIR_STYLES.short)(g, rng);
  hairDepth(g);
  hairShine(g);
}

// ---------- face ----------
// Anime eye: 5x4 inside a lash frame. White sclera on both sides of a 3px
// iris, a 1px pupil, a light lower iris and a single catchlight. The lash is
// a clean top line with one corner flick, never a filled black box.
function eye(g, x, y, style) {
  if (style === 'closed') {
    // happy closed arc: high at the corners, dipping in the middle
    g.set(x - 1, y + 1, K); g.set(x, y + 2, K);
    g.set(x + 1, y + 3, K); g.set(x + 2, y + 3, K); g.set(x + 3, y + 3, K);
    g.set(x + 4, y + 2, K); g.set(x + 5, y + 1, K);
    g.set(x, y + 1, K); g.set(x + 4, y + 1, K);
    g.set(x + 2, y + 4, SKIN_D);
    return;
  }
  if (style === 'glow') {
    g.rect(x - 1, y, x + 5, y + 3, GLOW);
    g.rect(x, y + 1, x + 4, y + 2, EYE_L);
    hline(g, x + 1, x + 3, y + 2, GLOW);
    return;
  }
  if (style === 'cat') {
    g.rect(x - 1, y, x + 5, y + 3, EYE_W);
    hline(g, x - 1, x + 5, y - 1, K);
    g.rect(x + 1, y + 1, x + 3, y + 3, EYE);
    g.rect(x + 2, y + 1, x + 2, y + 3, EYE_D);
    g.set(x + 1, y + 1, EYE_L);
    hline(g, x - 1, x + 5, y + 4, SKIN_D);
    return;
  }
  const stern = style === 'stern' || style === 'evil' || style === 'determined';
  // lash line + inner corner flick (always near-black, never the iris colour)
  hline(g, x, x + 4, y, K);
  g.set(x - 1, y + 1, K);
  if (!stern) g.set(x + 4, y, K);
  // sclera
  g.rect(x, y + 1, x + 4, y + 3, EYE_W);
  // iris: dark base, near-black pupil, light lower iris
  g.rect(x + 1, y + 1, x + 3, y + 3, EYE);
  g.rect(x + 2, y + 2, x + 2, y + 3, EYE_D);
  g.set(x + 1, y + 3, EYE_LT);
  g.set(x + 3, y + 3, EYE_LT);
  // catchlight
  g.set(x + 1, y + 1, EYE_L);
  // lower lid (skin, not black)
  hline(g, x + 1, x + 4, y + 4, SKIN_D);
  if (stern) {
    // heavy upper lid cuts the sclera, inner corner pulled down
    hline(g, x, x + 3, y + 1, K);
    g.set(x + 4, y + 1, K);
    g.set(x, y + 2, K);
    g.set(x + 4, y + 4, SKIN_D);
  }
}

function browDot(g, x, y, v, force = false) {
  const c = g.get(x, y);
  if (force || c === SKIN || c === SKIN_D || c === SKIN_L) g.set(x, y, v);
}

function drawFace(g, s) {
  const face = s.face ?? 'smile';
  const farX = 31, nearX = 40, eyeY = 19;
  if (face !== 'mask') {
    const st = face === 'closed' ? 'closed' : face;
    eye(g, farX, eyeY, st);
    eye(g, nearX, eyeY, st);
  }
  // eyebrows: tapered arches sitting on the visible forehead only
  const stern = face === 'stern' || face === 'determined' || face === 'evil';
  const brow = stern ? K : HAIR_D;
  const browRow = eyeY - 2;
  for (const [x, y] of [[29, browRow + 1], [30, browRow], [31, browRow - 1], [32, browRow],
    [33, browRow], [34, browRow], [35, browRow + 1], [38, browRow + 1], [39, browRow],
    [40, browRow], [41, browRow], [42, browRow - 1], [43, browRow], [44, browRow + 1]]) browDot(g, x, y, brow, stern);
  if (face === 'stern' || face === 'evil') {
    for (const x of [33, 34, 35, 39, 40]) browDot(g, x, browRow + 1, brow, true);
  }
  // nose: one soft shadow pixel beside the near cheek
  g.set(45, 26, SKIN_D); g.set(44, 27, SKIN_D); g.set(44, 25, SKIN_L);
  // cheek light
  g.rect(35, 25, 37, 26, SKIN_L);
  // mouth
  if (face === 'happy' || face === 'fang') {
    // small open smile, anchored under the near eye
    g.rect(39, 29, 41, 30, MARK);
    g.set(40, 31, MARK_D); g.set(39, 31, MARK_D);
    g.set(40, 29, W);
    g.set(38, 29, MARK_D); g.set(42, 29, MARK_D);
  } else if (face === 'stern' || face === 'determined') {
    hline(g, 39, 42, 30, K);
  } else if (face === 'cat') {
    g.set(38, 30, K); g.set(39, 29, K); g.set(40, 30, K); g.set(41, 29, K); g.set(42, 30, K);
  } else if (face === 'evil') {
    hline(g, 38, 41, 30, K); g.set(42, 29, K);
  } else if (face === 'mask') {
    // nothing: the design paints its own mask
  } else if (face === 'shy') {
    hline(g, 39, 41, 30, K); g.set(42, 29, K);
  } else {
    g.set(38, 29, K); hline(g, 39, 41, 30, K); g.set(42, 29, K);
  }
  // blush: three soft dots instead of a solid block
  if (face !== 'mask' && face !== 'glow') {
    for (const [bx, by] of [[31, 27], [43, 27]]) {
      g.set(bx, by, BLUSH); g.set(bx + 2, by, BLUSH); g.set(bx + 1, by + 1, BLUSH);
    }
  }
  // ears with an inner shadow
  g.rect(17, 20, 19, 25, SKIN); g.set(18, 22, SKIN_D); g.set(18, 24, SKIN_D); g.set(19, 21, SKIN_L);
  g.rect(46, 20, 48, 25, SKIN); g.set(47, 22, SKIN_D); g.set(47, 24, SKIN_D); g.set(46, 21, SKIN_L);
  if (s.acc?.includes('earring')) { g.set(17, 26, GOLD); g.set(48, 26, GOLD); }
}

// ---------- body ----------
function drawLegs(g, s, opts = {}) {
  const { color = PANTS, shoe = SHOES, skirt = false, bare = false, greaves = false, boots = false } = opts;
  const build = s.build ?? 'normal';
  const wide = build === 'broad' ? 2 : 0;
  const y0 = skirt ? 54 : 51;
  const legColor = bare ? SKIN : color;
  const shadeC = legColor === SKIN ? SKIN_D : legColor === PANTS ? PANTS_D : legColor === OUT ? OUT_D : K;
  const lightC = legColor === SKIN ? SKIN_L : legColor === PANTS ? PANTS_L : null;
  const lx0 = 24 - wide, lx1 = 31, rx0 = 35, rx1 = 42 + wide;
  g.rect(lx0, y0, lx1, 59, legColor);
  g.rect(rx0, y0, rx1, 59, legColor);
  // taper the ankles by one pixel so the legs read as cylinders
  g.set(lx0, 59, 0); g.set(lx1, 59, 0); g.set(rx0, 59, 0); g.set(rx1, 59, 0);
  if (greaves) { g.rect(lx0, 51, lx1, 57, METAL); g.rect(rx0, 51, rx1, 57, METAL); }
  if (boots) { g.rect(lx0, 55, lx1, 59, shoe); g.rect(rx0, 55, rx1, 59, shoe); }
  // feet: rounded toe, sole line and a top highlight
  g.rect(lx0 - 2, 60, lx1 + 1, 61, shoe);
  g.rect(rx0 - 1, 60, rx1 + 2, 61, shoe);
  g.rect(lx0 - 2, 62, lx1 + 1, 62, SHOES_L);
  g.rect(rx0 - 1, 62, rx1 + 2, 62, SHOES_L);
  g.set(lx0 - 2, 61, 0); g.set(lx1 + 1, 61, 0); g.set(rx0 - 1, 61, 0); g.set(rx1 + 2, 61, 0);
  g.set(lx0 - 1, 60, SHOES_L); g.set(rx0 + 2, 60, SHOES_L);
  // inner + outer shading (the gap between the legs stays in shadow)
  for (let y = y0; y <= 59; y++) {
    g.set(lx1, y, shadeC); g.set(rx0, y, shadeC); g.set(rx1, y, shadeC);
    if (lightC) { g.set(lx0, y, lightC); g.set(rx0 + 1, y, lightC); }
  }
  // knee crease + shin highlight
  for (const x of [lx0 + 2, rx0 + 2]) g.set(x, y0 + 5, shadeC);
  for (const x of [lx0 + 3, rx0 + 3]) g.set(x, y0 + 6, shadeC);
  if (lightC) { for (const x of [lx0 + 1, rx0 + 2]) g.set(x, y0 + 2, lightC); }
}

function drawTorso(g, s, opts = {}) {
  const { color = OUT, belt = ACC, collar = W, long = false } = opts;
  const build = s.build ?? 'normal';
  const broad = build === 'broad';
  const x0 = broad ? 20 : 22, x1 = broad ? 46 : 44;
  const dk = color === OUT ? OUT_D : color === K ? K : color === W ? '#d8d0c0' : color;
  const lt = color === OUT ? OUT_L : color === ACC ? ACC_D : color;
  // tapered torso with rounded shoulders (not a flat rectangle)
  g.polygon([[x0, 43], [x0 + 2, 40], [x0 + 6, 38], [33, 37], [x1 - 6, 38], [x1 - 2, 40], [x1, 43], [x1 - 2, 50], [x1 - 4, long ? 56 : 53], [x0 + 4, long ? 56 : 53], [x0 + 2, 50]], color);
  g.ellipse(x0 + 4, 41, 4, 3.5, color);
  g.ellipse(x1 - 4, 41, 4, 3.5, color);
  // shoulders highlight, side shadow, waist taper
  g.set(x0 + 5, 39, lt); g.set(x1 - 5, 39, lt);
  g.set(x0 + 4, 38, lt); g.set(x1 - 4, 38, lt);
  for (let y = 39; y <= 51; y++) g.set(x1 - 2, y, dk);
  for (let y = 46; y <= 51; y++) g.set(x0 + 2, y, dk);
  for (let x = x0 + 5; x <= x1 - 5; x++) g.set(x, 52, dk);
  // soft fold at the waist
  for (let x = x0 + 6; x <= x1 - 7; x++) if ((x + 3) % 7 < 3) g.set(x, 47, dk);
  // collar + neck opening
  if (collar != null) {
    g.rect(29, 35, 37, 37, collar);
    g.set(27, 38, collar); g.set(39, 38, collar);
    g.set(31, 38, collar === W ? '#d8d0c0' : collar); g.set(35, 38, collar === W ? '#d8d0c0' : collar);
    g.set(32, 38, SKIN_D); g.set(33, 38, SKIN_D); g.set(34, 38, SKIN_D);
  }
  // belt + buckle
  if (belt != null) {
    hline(g, x0 + 4, x1 - 4, 49, belt);
    hline(g, x0 + 5, x1 - 5, 50, belt);
    g.set(x0 + 5, 50, ACC_D); g.set(x1 - 5, 50, ACC_D);
    g.rect(32, 49, 34, 50, GOLD);
    g.set(33, 49, '#fff2b8');
  }
  // vertical seam / zip line
  for (let y = 39; y <= 48; y++) g.set(33, y, dk);
}

function drawArms(g, s, opts = {}) {
  const { color = OUT, skin = false, sleeve = 'normal', armor = false } = opts;
  const build = s.build ?? 'normal';
  const broad = build === 'broad';
  const ax0 = broad ? 15 : 17, ax1 = broad ? 20 : 21;
  const bx0 = broad ? 45 : 44, bx1 = broad ? 50 : 49;
  const v = skin ? SKIN : color;
  const dk = skin ? SKIN_D : color === OUT ? OUT_D : color === K ? K : color;
  const lt = skin ? SKIN_L : color === OUT ? OUT_L : color;
  const armW = ax1 - ax0;
  if (sleeve === 'wide') {
    g.rect(ax0 - 2, 40, ax1 + 2, 51, v);
    g.rect(bx0 - 2, 40, bx1 + 2, 51, v);
    g.rect(ax0 - 2, 50, ax1 + 2, 51, dk);
    g.rect(bx0 - 2, 50, bx1 + 2, 51, dk);
  } else {
    // rounded sleeve cap, then forearm
    g.ellipse(ax0 + armW / 2, 41, armW / 2 + 1, 3, v);
    g.ellipse(bx0 + armW / 2, 41, armW / 2 + 1, 3, v);
    g.rect(ax0, 41, ax1, 52, v);
    g.rect(bx0, 41, bx1, 52, v);
    // sleeve seam + cuff
    g.set(ax1, 42, dk); g.set(bx1, 42, dk);
    hline(g, ax0, ax1, 47, dk); hline(g, bx0, bx1, 47, dk);
    g.set(ax0, 42, lt); g.set(bx0, 42, lt);
    g.set(ax0 + 1, 44, lt); g.set(bx0, 44, lt);
  }
  if (armor) {
    g.rect(ax0 - 2, 40, ax1 + 2, 45, METAL);
    g.rect(bx0 - 2, 40, bx1 + 2, 45, METAL);
    g.rect(ax0 - 2, 45, ax1 + 2, 45, METAL_D);
    g.rect(bx0 - 2, 45, bx1 + 2, 45, METAL_D);
    g.set(ax0 - 1, 41, '#f0f4ff'); g.set(bx0 - 1, 41, '#f0f4ff');
  }
  // hands: knuckle plane, thumb, wrist shadow
  g.rect(ax0, 53, ax1, 56, SKIN);
  g.rect(bx0, 53, bx1, 56, SKIN);
  g.rect(ax0, 53, ax1, 53, SKIN_D);
  g.rect(bx0, 53, bx1, 53, SKIN_D);
  g.set(ax1, 56, SKIN_D); g.set(bx1, 56, SKIN_D); g.set(ax1 - 1, 56, SKIN_D);
  g.set(ax0, 54, SKIN_L); g.set(bx0, 54, SKIN_L);
  g.set(ax0, 55, SKIN_L); g.set(bx0, 56, SKIN_L);
}

function drawSkirt(g, s, opts = {}) {
  const { color = OUT, trim = ACC, long = false } = opts;
  const y0 = 47, y1 = long ? 61 : 58;
  for (let y = y0; y <= y1; y++) {
    const half = 9 + (y - y0) * (long ? 1.1 : 0.85);
    for (let x = Math.round(33 - half); x <= Math.round(33 + half); x++) g.set(x, y, color);
  }
  hline(g, 22, 44, y0, trim);
  for (let x = 24; x <= 42; x += 4) g.set(x, y1, trim);
}

function drawRobe(g, s, opts = {}) {
  const { color = OUT, trim = ACC, dark = OUT_D } = opts;
  g.ellipse(33, 44, 12, 6.5, color);
  g.rect(22, 44, 44, 50, color);
  for (let y = 50; y <= 61; y++) {
    const half = 10 + (y - 50) * 1.1;
    for (let x = Math.round(33 - half); x <= Math.round(33 + half); x++) g.set(x, y, color);
  }
  // robe opening / trim
  for (let y = 38; y <= 61; y++) { g.set(32, y, trim); g.set(33, y, trim); }
  hline(g, 23, 43, 49, trim);
  // hem
  for (let x = 20; x <= 46; x++) if (g.get(x, 61) === color) g.set(x, 61, dark);
  // sleeves
  g.rect(14, 40, 21, 53, color);
  g.rect(45, 40, 52, 53, color);
  g.rect(14, 52, 21, 53, dark);
  g.rect(45, 52, 52, 53, dark);
  // hands
  g.rect(16, 54, 19, 57, SKIN); g.rect(48, 54, 51, 57, SKIN);
}

function drawCoat(g, s, opts = {}) {
  const { color = OUT, trim = ACC, long = true } = opts;
  g.ellipse(33, 44, 12, 6.5, color);
  g.rect(22, 44, 44, long ? 60 : 52, color);
  // open front
  for (let y = 39; y <= (long ? 60 : 52); y++) { g.set(32, y, OUT_D); g.set(33, y, OUT_D); }
  // lapels
  for (let y = 38; y <= 46; y++) { g.set(29, y, trim); g.set(36, y, trim); }
  // belt
  hline(g, 22, 44, 49, EX); hline(g, 22, 44, 50, EX);
  g.rect(32, 49, 34, 50, GOLD);
  // buttons
  g.set(30, 42, GOLD); g.set(30, 45, GOLD);
  // coat tails
  if (long) { g.rect(20, 56, 31, 60, color); g.rect(35, 56, 46, 60, color); }
  // arms
  g.rect(16, 40, 20, 54, color); g.rect(46, 40, 50, 54, color);
  g.rect(16, 54, 20, 57, SKIN); g.rect(46, 54, 50, 57, SKIN);
  // cuffs
  hline(g, 16, 20, 52, trim); hline(g, 46, 50, 52, trim);
}

function drawArmor(g, s, opts = {}) {
  const { color = METAL, dark = METAL_D, trim = ACC } = opts;
  drawLegs(g, s, { greaves: true });
  // torso plate
  g.ellipse(33, 44, 12, 7, color);
  g.rect(22, 44, 44, 51, color);
  g.rect(24, 52, 42, 52, dark);
  // chest details
  hline(g, 26, 40, 42, dark);
  g.rect(32, 39, 34, 45, trim);
  // pauldrons
  g.ellipse(20, 41, 5, 4.5, color); g.ellipse(46, 41, 5, 4.5, color);
  g.set(19, 39, trim); g.set(47, 39, trim);
  // arms
  g.rect(16, 42, 20, 54, color); g.rect(46, 42, 50, 54, color);
  g.rect(16, 54, 20, 57, METAL_D); g.rect(46, 54, 50, 57, METAL_D);
  // belt
  hline(g, 22, 44, 49, EX); hline(g, 22, 44, 50, EX);
  g.rect(32, 49, 34, 50, GOLD);
}

function drawKimono(g, s, opts = {}) {
  const { color = OUT, sash = ACC, hakama = PANTS } = opts;
  g.ellipse(33, 44, 12, 6.5, color);
  g.rect(22, 44, 44, 50, color);
  // V collar
  for (let y = 38; y <= 46; y++) {
    g.set(30 + Math.floor((y - 38) / 2), y, W);
    g.set(36 - Math.floor((y - 38) / 2), y, W);
  }
  // sash
  hline(g, 22, 44, 49, sash); hline(g, 22, 44, 50, sash);
  g.rect(30, 49, 36, 51, sash);
  // hakama
  g.rect(22, 52, 44, 59, hakama);
  for (let x = 26; x <= 40; x += 4) g.set(x, 52, OUT_D);
  // wide sleeves
  g.rect(14, 40, 21, 53, color); g.rect(45, 40, 52, 53, color);
  hline(g, 14, 21, 51, sash); hline(g, 45, 52, 51, sash);
  g.rect(16, 54, 19, 57, SKIN); g.rect(48, 54, 51, 57, SKIN);
}

function drawDress(g, s, opts = {}) {
  const { color = OUT, trim = ACC } = opts;
  g.ellipse(33, 43, 10, 6, color);
  g.rect(23, 43, 43, 49, color);
  drawSkirt(g, s, { color, trim });
  // bodice detail
  hline(g, 26, 40, 40, trim);
  g.set(32, 38, trim); g.set(33, 38, trim);
  // arms
  g.rect(18, 40, 20, 52, color); g.rect(46, 40, 48, 52, color);
  g.rect(18, 52, 20, 54, SKIN); g.rect(46, 52, 48, 54, SKIN);
}

function drawGi(g, s, opts = {}) {
  const { color = OUT, belt = ACC, pants = PANTS } = opts;
  g.ellipse(33, 44, 12, 6.5, color);
  g.rect(22, 44, 44, 50, color);
  // wrap collar
  for (let y = 38; y <= 46; y++) {
    g.set(30 + Math.floor((y - 38) / 2), y, OUT_D);
    g.set(36 - Math.floor((y - 38) / 2), y, OUT_D);
  }
  // belt
  hline(g, 22, 44, 49, belt); hline(g, 22, 44, 50, belt);
  g.rect(32, 49, 34, 50, GOLD);
  // pants
  g.rect(22, 52, 44, 59, pants);
  // arms
  g.rect(18, 40, 20, 52, color); g.rect(46, 40, 48, 52, color);
  g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
  // rolled sleeves
  hline(g, 18, 20, 51, SKIN_D); hline(g, 46, 48, 51, SKIN_D);
}

function drawHoodie(g, s, opts = {}) {
  const { color = OUT, trim = ACC } = opts;
  // hood behind head
  g.ellipse(33, 30, 15, 8, OUT_D);
  g.ellipse(33, 44, 12, 6.5, color);
  g.rect(22, 44, 44, 52, color);
  // pocket
  g.rect(26, 48, 40, 51, OUT_D);
  // drawstrings
  g.rect(30, 38, 31, 42, trim); g.rect(36, 38, 37, 42, trim);
  // arms
  g.rect(18, 40, 20, 52, color); g.rect(46, 40, 48, 52, color);
  g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
}

function drawOveralls(g, s, opts = {}) {
  const { shirt = OUT, overall = PANTS, trim = ACC } = opts;
  drawLegs(g, s, { color: overall });
  g.ellipse(33, 44, 12, 6.5, shirt);
  g.rect(22, 44, 44, 50, shirt);
  // bib
  g.rect(26, 38, 40, 49, overall);
  g.rect(28, 36, 30, 38, overall); g.rect(36, 36, 38, 38, overall);
  // straps
  g.set(24, 38, overall); g.set(24, 39, overall); g.set(24, 40, overall);
  g.set(42, 38, overall); g.set(42, 39, overall); g.set(42, 40, overall);
  // pocket
  g.rect(30, 43, 36, 46, OUT_D);
  g.set(32, 43, trim); g.set(33, 43, trim);
  // arms
  g.rect(18, 40, 20, 52, shirt); g.rect(46, 40, 48, 52, shirt);
  g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
}

function drawSailor(g, s, opts = {}) {
  const { shirt = W, collar = OUT, trim = ACC } = opts;
  drawLegs(g, s, { color: PANTS });
  g.ellipse(33, 44, 12, 6.5, shirt);
  g.rect(22, 44, 44, 50, shirt);
  // sailor collar
  g.rect(24, 36, 42, 38, collar);
  g.set(26, 39, collar); g.set(27, 40, collar); g.set(28, 41, collar);
  g.set(40, 39, collar); g.set(39, 40, collar); g.set(38, 41, collar);
  // neckerchief
  g.rect(32, 40, 34, 41, trim); g.set(33, 42, trim);
  // stripes
  hline(g, 22, 44, 47, collar);
  // arms
  g.rect(18, 40, 20, 52, shirt); g.rect(46, 40, 48, 52, shirt);
  hline(g, 18, 20, 44, collar); hline(g, 46, 48, 44, collar);
  g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
}

function drawIdol(g, s, opts = {}) {
  const { color = W, trim = ACC } = opts;
  g.ellipse(33, 43, 10, 6, color);
  g.rect(23, 43, 43, 49, color);
  drawSkirt(g, s, { color: trim, trim: W, long: false });
  // bodice
  hline(g, 26, 40, 40, trim);
  g.set(32, 38, GOLD); g.set(33, 38, GOLD);
  // ribbons
  g.rect(22, 49, 25, 51, trim); g.rect(41, 49, 44, 51, trim);
  // arms
  g.rect(18, 40, 20, 52, color); g.rect(46, 40, 48, 52, color);
  g.rect(18, 52, 20, 54, SKIN); g.rect(46, 52, 48, 54, SKIN);
}

function drawBrawler(g, s, opts = {}) {
  const { vest = OUT, pants = PANTS, bandage = W } = opts;
  drawLegs(g, s, { color: pants, boots: true });
  // broad bare torso with vest
  g.ellipse(33, 44, 13, 7, SKIN);
  g.rect(20, 44, 46, 51, SKIN);
  g.rect(20, 40, 25, 51, vest); g.rect(41, 40, 46, 51, vest);
  // chest lines
  g.rect(30, 43, 31, 45, SKIN_D); g.rect(35, 43, 36, 45, SKIN_D);
  hline(g, 22, 44, 49, EX); hline(g, 22, 44, 50, EX);
  // arms
  g.rect(16, 40, 20, 54, SKIN); g.rect(46, 40, 50, 54, SKIN);
  // bandaged fists
  g.rect(16, 52, 20, 56, bandage); g.rect(46, 52, 50, 56, bandage);
  g.set(18, 54, SKIN_D); g.set(48, 54, SKIN_D);
}

function drawApron(g, s, opts = {}) {
  const { shirt = OUT, apron = W, trim = ACC } = opts;
  drawLegs(g, s, { color: PANTS });
  g.ellipse(33, 44, 12, 6.5, shirt);
  g.rect(22, 44, 44, 50, shirt);
  // apron
  g.rect(24, 40, 42, 55, apron);
  g.rect(26, 56, 40, 58, apron);
  // pocket
  g.rect(28, 46, 38, 49, OUT_D);
  g.set(32, 46, trim); g.set(33, 46, trim);
  // ties
  g.rect(22, 42, 24, 43, apron); g.rect(42, 42, 44, 43, apron);
  // arms
  g.rect(18, 40, 20, 52, shirt); g.rect(46, 40, 48, 52, shirt);
  g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
}

function drawSpiritRobe(g, s, opts = {}) {
  const { color = OUT, trim = EX2 } = opts;
  // no legs: wispy floating hem
  g.ellipse(33, 44, 12, 6.5, color);
  g.rect(22, 44, 44, 52, color);
  for (let y = 53; y <= 61; y++) {
    const half = 12 - (y - 53) * 2.2;
    for (let x = Math.round(33 - half); x <= Math.round(33 + half); x++) {
      if ((x + y) % 4 !== 0) g.set(x, y, color);
    }
  }
  hline(g, 24, 42, 49, trim);
  // sleeves
  g.rect(16, 40, 20, 52, color); g.rect(46, 40, 50, 52, color);
  g.rect(16, 52, 19, 54, SKIN); g.rect(47, 52, 50, 54, SKIN);
}

// ---------- hats ----------
function drawHat(g, hat, s) {
  if (!hat) return;
  switch (hat) {
    case 'wizard':
      // cone kept inside the canvas so the point is never clipped flat
      g.polygon([[33, 0], [23, 12], [43, 12]], OUT);
      g.rect(18, 12, 48, 14, OUT_D);
      g.rect(26, 10, 40, 11, ACC);
      g.set(32, 10, GOLD); g.set(33, 10, GOLD);
      break;
    case 'witch':
      // crooked cone leaning forward
      g.polygon([[37, 0], [23, 12], [43, 12]], OUT);
      g.polygon([[37, 0], [44, 4], [43, 7], [40, 3]], OUT);
      g.rect(17, 12, 49, 14, OUT_D);
      g.rect(26, 10, 40, 11, ACC);
      g.set(32, 10, GOLD); g.set(33, 10, GOLD);
      break;
    case 'tricorn':
      // wide upturned brim with a low crown
      g.ellipse(33, 12, 17, 3, EX);
      g.polygon([[20, 12], [25, 5], [41, 5], [46, 12]], EX);
      g.rect(20, 11, 46, 12, EX);
      g.polygon([[9, 13], [15, 7], [20, 11]], EX);
      g.polygon([[46, 11], [51, 7], [57, 13]], EX);
      g.rect(29, 9, 37, 10, GOLD);
      break;
    case 'straw':
      g.ellipse(33, 12, 18, 3.5, WOOD);
      g.ellipse(33, 8, 9, 5, WOOD);
      g.rect(24, 9, 42, 10, ACC);
      g.rect(20, 12, 46, 12, EX);
      break;
    case 'helmet':
      // dome stops just above the eyes; face opening stays clear
      g.ellipse(33, 11, 14, 8, METAL);
      g.rect(19, 15, 47, 16, METAL_D);
      g.rect(17, 16, 20, 27, METAL_D);
      g.rect(47, 16, 50, 27, METAL_D);
      g.rect(32, 14, 34, 21, METAL);
      g.set(33, 13, METAL_D);
      g.rect(32, 2, 34, 8, GOLD);
      g.rect(30, 3, 36, 4, GOLD);
      break;
    case 'crown':
      g.rect(22, 8, 44, 11, GOLD);
      for (let x = 22; x <= 44; x += 5) { g.rect(x, 4, x + 2, 7, GOLD); }
      g.set(26, 8, MARK); g.set(32, 8, ACC); g.set(38, 8, MARK);
      break;
    case 'hood': {
      // ring-shaped hood: it frames the face instead of painting over it
      const outer = (x, y) => ((x + 0.5 - 33) / 18.5) ** 2 + ((y + 0.5 - 21.5) / 17) ** 2;
      const hole = (x, y) => ((x + 0.5 - 33) / 14) ** 2 + ((y + 0.5 - 23) / 13) ** 2;
      for (let y = 3; y <= 39; y++) {
        for (let x = 13; x <= 53; x++) {
          if (outer(x, y) <= 1 && hole(x, y) > 1) g.set(x, y, OUT_D);
        }
      }
      // lighter rim around the face opening
      for (let y = 3; y <= 39; y++) {
        for (let x = 13; x <= 53; x++) {
          if (outer(x, y) <= 1 && hole(x, y) > 1 && hole(x, y) < 1.3) g.set(x, y, OUT_L);
        }
      }
      // cloth folds falling over the shoulders
      g.polygon([[15, 30], [24, 28], [24, 37], [12, 42]], OUT_D);
      g.polygon([[51, 30], [42, 28], [42, 37], [54, 42]], OUT_D);
      break;
    }
    case 'tokin':
      g.rect(28, 4, 38, 8, K);
      g.rect(30, 2, 36, 3, K);
      g.rect(32, 0, 34, 1, K);
      break;
    case 'cap':
      g.ellipse(33, 12, 13, 6, OUT);
      g.rect(40, 14, 52, 15, OUT_D);
      g.set(33, 8, W);
      break;
    case 'flowercrown':
      for (const [x, y, v] of [[20, 12, MARK], [26, 10, ACC], [32, 8, MARK], [38, 10, ACC], [44, 12, MARK], [23, 14, ACC], [41, 14, ACC]]) {
        g.rect(x, y, x + 2, y + 2, v); g.set(x + 1, y + 1, GOLD);
      }
      break;
    case 'halo':
      g.ellipse(33, 3, 11, 2.5, GOLD);
      g.ellipse(33, 3, 7, 1, 0);
      break;
    case 'headband':
      g.rect(18, 15, 48, 17, EX);
      g.rect(38, 15, 46, 17, METAL); g.set(42, 16, K);
      break;
    case 'goggles':
      g.rect(20, 12, 48, 14, K);
      g.rect(26, 10, 34, 15, EX); g.rect(36, 10, 44, 15, EX);
      g.set(28, 12, W); g.set(38, 12, W);
      break;
    default:
      break;
  }
}

// ---------- props ----------
function drawProp(g, prop, s) {
  if (!prop) return;
  switch (prop) {
    case 'staff':
      vline(g, 55, 12, 61, WOOD); vline(g, 56, 12, 61, WOOD);
      g.ellipse(55, 9, 4, 4, GLOW);
      g.set(53, 7, W); g.set(54, 7, W);
      break;
    case 'sword':
      line(g, 18, 56, 28, 38, METAL, 2);
      g.rect(18, 55, 22, 58, EX2);
      g.set(18, 59, GOLD);
      break;
    case 'katana':
      line(g, 16, 58, 26, 40, METAL, 2);
      g.rect(14, 56, 20, 59, K);
      g.set(16, 54, GOLD);
      break;
    case 'cutlass':
      line(g, 16, 57, 27, 41, METAL, 2);
      g.set(27, 39, METAL); g.set(28, 40, METAL);
      g.rect(14, 56, 18, 59, GOLD);
      break;
    case 'bow':
      for (let y = 24; y <= 55; y++) {
        const x = 14 + Math.round(Math.sin((y - 24) / 10) * 4);
        g.set(x, y, WOOD); g.set(x + 1, y, WOOD);
      }
      line(g, 14, 24, 14, 55, W);
      line(g, 14, 24, 28, 38, WOOD);
      g.set(28, 38, METAL);
      break;
    case 'wrench':
      g.rect(48, 52, 51, 59, METAL);
      g.rect(45, 48, 54, 51, METAL);
      g.rect(46, 48, 47, 49, 0); g.rect(52, 48, 53, 49, 0);
      break;
    case 'mic':
      // held to the side of the face, never covering it
      g.rect(50, 35, 52, 52, K);
      g.ellipse(51, 32, 3.5, 3.5, METAL);
      g.rect(50, 29, 52, 30, W);
      g.rect(48, 52, 53, 53, K);
      break;
    case 'book':
      g.rect(44, 44, 54, 54, MARK);
      g.rect(46, 46, 52, 52, W);
      g.rect(47, 47, 48, 51, MARK); g.rect(50, 47, 51, 51, MARK);
      break;
    case 'lantern':
      vline(g, 55, 16, 24, K);
      g.rect(50, 25, 58, 33, EX);
      g.rect(52, 27, 56, 31, GOLD);
      break;
    case 'gohei': {
      // slim wand with two zigzag paper streamers (shide)
      vline(g, 55, 20, 61, WOOD);
      vline(g, 56, 20, 61, WOOD);
      g.rect(53, 18, 58, 19, WOOD);
      for (const sx of [50, 57]) {
        for (let i = 0; i < 4; i++) {
          const x = sx + (i % 2 ? 1 : -1);
          g.rect(x, 18 + i * 2, x + 2, 19 + i * 2, W);
        }
      }
      break;
    }
    case 'spear':
      vline(g, 55, 8, 61, WOOD); vline(g, 56, 8, 61, WOOD);
      g.polygon([[55, 1], [59, 9], [55, 9]], METAL);
      break;
    case 'shield':
      g.ellipse(18, 46, 6, 8, METAL);
      g.ellipse(18, 46, 3, 5, ACC);
      g.set(18, 46, GOLD);
      break;
    case 'scythe':
      vline(g, 57, 8, 61, WOOD); vline(g, 58, 8, 61, WOOD);
      g.polygon([[57, 8], [46, 10], [48, 14], [57, 14]], METAL);
      break;
    case 'fan':
      g.polygon([[46, 52], [56, 42], [56, 56]], W);
      g.set(50, 49, MARK); g.set(52, 47, MARK); g.set(51, 51, MARK);
      break;
    case 'bouquet':
      for (const [x, y, v] of [[48, 48, MARK], [52, 46, ACC], [50, 44, MARK], [54, 50, ACC], [46, 52, ACC]]) {
        g.rect(x, y, x + 2, y + 2, v);
      }
      vline(g, 50, 52, 59, MOSS);
      break;
    case 'package':
      g.rect(46, 48, 56, 57, WOOD);
      g.rect(46, 51, 56, 52, EX2);
      g.rect(50, 48, 51, 57, EX2);
      break;
    case 'kunai':
      line(g, 48, 56, 54, 48, METAL, 2);
      g.rect(46, 57, 49, 59, K);
      break;
    case 'orb':
      g.ellipse(53, 31, 4, 4, GLOW);
      g.set(51, 29, W); g.set(52, 29, W);
      break;
    default:
      break;
  }
}

// ---------- tails / wings / capes ----------
function drawTail(g, tail, s) {
  if (!tail) return;
  switch (tail) {
    case 'cat':
      for (let i = 0; i < 12; i++) {
        const x = 46 + i * 1.0, y = 54 - i * 1.4;
        g.ellipse(x, y, 2, 2, TAIL);
      }
      g.rect(56, 38, 58, 41, TAIL);
      break;
    case 'fox':
      for (let i = 0; i < 12; i++) {
        const x = 46 + i * 1.1, y = 54 - i * 1.6;
        g.ellipse(x, y, 3.2, 3, TAIL);
      }
      g.rect(56, 34, 59, 38, EX2);
      break;
    case 'kitsune':
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < 12; i++) {
          const x = 46 + i * 1.1 + k * 2.5, y = 54 - i * 1.6 - k * 2.5;
          g.ellipse(x, y, 3, 2.8, TAIL);
        }
        g.rect(56 + k, 33 - k, 59 + k, 37 - k, EX2);
      }
      break;
    case 'wolf':
      for (let i = 0; i < 12; i++) {
        const x = 46 + i * 1.05, y = 54 - i * 1.5;
        g.ellipse(x, y, 3, 2.8, TAIL);
      }
      g.rect(56, 36, 59, 40, EX2);
      break;
    case 'dragon':
      for (let i = 0; i < 12; i++) {
        const x = 46 + i * 1.0, y = 54 - i * 1.3;
        g.ellipse(x, y, 2.6, 2.4, TAIL);
        if (i % 2 === 0) g.rect(x + 1, y - 2, x + 3, y - 1, EX2);
      }
      g.polygon([[58, 38], [63, 34], [61, 42]], EX2);
      break;
    case 'bunny':
      g.ellipse(48, 54, 5, 4.5, EX2);
      break;
    default:
      break;
  }
}

function drawWings(g, wings, s) {
  if (!wings) return;
  switch (wings) {
    case 'angel':
      for (let i = 0; i < 6; i++) {
        g.polygon([[20, 38], [2, 26 + i * 4], [3, 32 + i * 4], [18, 46]], WING);
        g.polygon([[46, 38], [64, 26 + i * 4], [63, 32 + i * 4], [48, 46]], WING);
      }
      break;
    case 'tengu':
      for (let i = 0; i < 5; i++) {
        g.polygon([[20, 38], [3, 28 + i * 4], [5, 34 + i * 4], [18, 44]], EX);
        g.polygon([[46, 38], [63, 28 + i * 4], [61, 34 + i * 4], [48, 44]], EX);
      }
      break;
    case 'dragon':
      g.polygon([[20, 40], [2, 22], [6, 44], [18, 48]], WING);
      g.polygon([[46, 40], [64, 22], [60, 44], [48, 48]], WING);
      g.rect(4, 26, 7, 30, EX2); g.rect(59, 26, 62, 30, EX2);
      break;
    case 'fairy':
      g.ellipse(8, 34, 6, 10, EX2); g.ellipse(58, 34, 6, 10, EX2);
      g.ellipse(8, 34, 3, 6, W); g.ellipse(58, 34, 3, 6, W);
      break;
    case 'mecha':
      g.polygon([[22, 40], [8, 26], [10, 46], [20, 48]], METAL);
      g.polygon([[44, 40], [58, 26], [56, 46], [46, 48]], METAL);
      g.rect(9, 30, 12, 34, GLOW); g.rect(55, 30, 58, 34, GLOW);
      break;
    default:
      break;
  }
}

function drawCape(g, s, color = EX) {
  g.polygon([[22, 38], [44, 38], [54, 62], [12, 62]], color);
  for (let y = 42; y <= 60; y += 4) { g.set(16, y, color); g.set(50, y, color); }
  g.rect(30, 38, 36, 40, ACC);
}

function drawCloak(g, s, color = EX) {
  g.polygon([[20, 38], [46, 38], [56, 63], [10, 63]], color);
  for (let y = 42; y <= 62; y += 4) { g.set(14, y, OUT_D); g.set(52, y, OUT_D); }
  g.rect(30, 39, 36, 41, GOLD);
}

// ---------- accessories ----------
function drawAccessories(g, s) {
  const acc = new Set(s.acc ?? []);
  if (acc.has('collar')) g.rect(28, 33, 38, 36, OUT);
  if (acc.has('scarf')) {
    g.rect(22, 33, 44, 37, MARK);
    g.rect(20, 38, 25, 48, MARK);
    g.set(20, 48, MARK);
  }
  if (acc.has('mask')) {
    for (let y = 25; y <= 34; y++) for (let x = 28; x <= 48; x++) if (HEADISH.has(g.get(x, y))) g.set(x, y, OUT_D);
    g.rect(30, 26, 33, 28, OUT);
  }
  if (acc.has('blindfold')) for (let x = 24; x <= 48; x++) for (let y = 19; y <= 25; y++) if (HEADISH.has(g.get(x, y))) g.set(x, y, EX);
  if (acc.has('glasses')) { g.rect(33, 21, 39, 23, K); g.rect(42, 21, 48, 23, K); g.set(40, 22, K); }
  if (acc.has('eyepatch')) {
    g.rect(42, 19, 48, 25, K);
    for (let x = 24; x <= 41; x++) g.set(x, 18 - Math.round((x - 24) / 6), K);
  }
  if (acc.has('whiskers')) { g.rect(46, 27, 50, 27, MARK); g.rect(46, 30, 50, 30, MARK); }
  if (acc.has('marks')) { g.set(38, 26, MARK); g.set(45, 26, MARK); g.set(40, 18, MARK); g.set(46, 18, MARK); g.set(34, 28, MARK); }
  if (acc.has('nose')) g.rect(48, 24, 52, 24, SKIN);
  if (acc.has('goggles')) drawHat(g, 'goggles', s);
  if (acc.has('flower')) { g.ellipse(24, 13, 3.5, 3.5, EX); g.set(24, 13, ACC); }
  if (acc.has('catears')) {
    g.polygon([[20, 14], [28, 10], [22, 1]], HAIR);
    g.polygon([[38, 10], [46, 14], [44, 1]], HAIR);
    g.set(23, 6, EX); g.set(43, 6, EX);
  }
  if (acc.has('horns')) {
    g.polygon([[24, 12], [28, 10], [24, 2]], EX2);
    g.polygon([[38, 10], [42, 12], [42, 0]], EX2);
  }
  if (acc.has('headband')) drawHat(g, 'headband', s);
  if (acc.has('swords3')) { g.rect(18, 44, 19, 52, MARK); g.rect(20, 44, 21, 52, W); g.rect(22, 44, 23, 52, K); }
  if (acc.has('haori')) { g.rect(20, 38, 23, 56, OUT); g.rect(43, 38, 46, 56, OUT); }
}

// ---------- base humanoid ----------
function drawHuman(g, s, rng, opts = {}) {
  const {
    body = 'tunic', hair = s.hair ?? 'short', hat = s.hat, prop = s.prop,
    face = s.face ?? 'smile', tail = s.tail, wings = s.wings, cape = false, cloak = false,
  } = opts;

  // behind
  if (wings) drawWings(g, wings, s);
  if (cape) drawCape(g, s, EX);
  if (cloak) drawCloak(g, s, EX);
  if (tail) drawTail(g, tail, s);

  // body
  switch (body) {
    case 'robe': drawRobe(g, s, { color: OUT, trim: ACC, dark: OUT_D }); break;
    case 'coat': drawCoat(g, s, { color: OUT, trim: ACC }); break;
    case 'armor': drawArmor(g, s, { color: METAL, dark: METAL_D, trim: ACC }); break;
    case 'kimono': drawKimono(g, s, { color: OUT, sash: ACC, hakama: PANTS }); break;
    case 'dress': drawDress(g, s, { color: OUT, trim: ACC }); break;
    case 'gi': drawGi(g, s, { color: OUT, belt: ACC, pants: PANTS }); break;
    case 'hoodie': drawHoodie(g, s, { color: OUT, trim: ACC }); break;
    case 'overalls': drawOveralls(g, s, { shirt: OUT, overall: PANTS, trim: ACC }); break;
    case 'sailor': drawSailor(g, s, { shirt: W, collar: OUT, trim: ACC }); break;
    case 'idol': drawIdol(g, s, { color: W, trim: ACC }); break;
    case 'brawler': drawBrawler(g, s, { vest: OUT, pants: PANTS, bandage: W }); break;
    case 'apron': drawApron(g, s, { shirt: OUT, apron: W, trim: ACC }); break;
    case 'spirit': drawSpiritRobe(g, s, { color: OUT, trim: EX2 }); break;
    case 'tunic':
    default:
      drawLegs(g, s, { color: PANTS, shoe: SHOES });
      drawTorso(g, s, { color: OUT, belt: ACC, collar: W });
      drawArms(g, s, { color: OUT });
      break;
  }

  // neck
  g.rect(28, 33, 38, 38, SKIN_D);

  // head
  g.ellipse(33, 21, 15, 14, SKIN);
  headVolume(g);

  // hair first, then the face so eyes/brows always stay readable
  drawHair(g, { ...s, hair }, rng);
  drawFace(g, { ...s, face });

  // hat
  drawHat(g, hat, s);

  // accessories
  drawAccessories(g, s);

  // prop
  drawProp(g, prop, s);
}

// ---------- final lighting pass ----------
// One shared rim/core-shadow map so every character gets consistent volume
// regardless of which design (or accessory) painted it.
const CHAR_LIGHT = {
  [SKIN]: { lit: SKIN_L, dark: SKIN_D },
  [HAIR]: { lit: HAIR_L, dark: HAIR_D },
  [OUT]: { lit: OUT_L, dark: OUT_D },
  [PANTS]: { lit: PANTS_L, dark: PANTS_D },
  [EX]: { lit: EX_L, dark: K },
  [METAL]: { lit: '#f4f8ff', dark: METAL_D },
  [SHOES]: { lit: SHOES_L, dark: K },
  [MARK]: { lit: MARK, dark: MARK_D },
  [GOLD]: { lit: GOLD, dark: GOLD_D },
  [W]: { lit: W, dark: W_D },
  [WOOD]: { lit: WOOD, dark: WOOD_D },
};

// Big flat garment panels (many designs paint simple rectangles over the body)
// get a consistent light-from-upper-left treatment: dither into a core shadow
// on the right, keep the left lit, and sink the area under the head into shade.
// This is what turns boxes into cloth without touching each design's layout.
const SHADE_DOWN = {
  [OUT]: OUT_D, [PANTS]: PANTS_D, [ACC]: ACC_D, [MARK]: MARK_D, [EX]: K,
  [METAL]: METAL_D, [W]: W_D, [GOLD]: GOLD_D, [WOOD]: WOOD_D, [MOSS]: '#4d7a34',
};
function volumeShade(g) {
  g.each((x, y, v) => {
    const d = SHADE_DOWN[v];
    if (!d || y < 36) return;
    // Light from the upper-left: a compact core shadow on the right side with a
    // single dithered boundary pixel, rather than a wide checkered band.
    const t = (x - 33) / 9;
    if (t > 1) g.set(x, y, d);
    else if (t > 0.85 && bayer(x, y) < 0.5) g.set(x, y, d);
  });
  // Two soft vertical folds keep big garment panels from reading as flat boxes.
  for (const [fx, fy, fl] of [[26, 43, 6], [38, 45, 5], [30, 53, 4]]) {
    for (let y = fy; y < fy + fl; y++) {
      const v = g.get(fx, y), d = SHADE_DOWN[v];
      if (!d) continue;
      if (g.get(fx - 1, y) === v && g.get(fx + 1, y) === v) g.set(fx, y, d);
    }
  }
  // ambient occlusion under the head and between the legs
  for (let y = 35; y <= 38; y++) {
    for (let x = 25; x <= 41; x++) {
      const d = SHADE_DOWN[g.get(x, y)];
      if (d && bayer(x, y) < 0.35) g.set(x, y, d);
    }
  }
  for (let y = 52; y <= 59; y++) {
    for (const x of [32, 33, 34, 24, 43]) {
      const d = SHADE_DOWN[g.get(x, y)];
      if (d && bayer(x, y) < 0.35) g.set(x, y, d);
    }
  }
  // interior highlight on the lit shoulder / thigh
  for (let x = 23; x <= 33; x++) if (g.get(x, 40) === OUT) g.set(x, 40, OUT_L);
  for (let y = 53; y <= 58; y++) if (g.get(24, y) === PANTS) g.set(24, y, PANTS_L);
}
function finishCharacter(g) { volumeShade(g); g.light(CHAR_LIGHT); }

// ---------- role designs ----------
const DESIGNS = {
  rookie(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'short', face: 'smile' });
    // novice satchel and wooden practice sword
    g.rect(40, 48, 46, 54, WOOD);
    g.rect(42, 48, 43, 54, EX2);
    line(g, 16, 56, 24, 42, WOOD, 2);
  },
  florist(g, s, rng) {
    drawHuman(g, s, rng, { body: 'apron', hair: s.hair ?? 'braid', hat: s.hat ?? 'flowercrown', prop: 'bouquet', face: 'smile' });
    // apron flowers
    for (const [x, y] of [[28, 46], [36, 44], [32, 50]]) { g.rect(x, y, x + 2, y + 2, MARK); g.set(x + 1, y + 1, ACC); }
  },
  dojo(g, s, rng) {
    drawHuman(g, s, rng, { body: 'gi', hair: s.hair ?? 'short', face: 'determined' });
    // blue belt knot and bandaged hands
    g.rect(30, 48, 36, 51, ACC);
    g.rect(16, 53, 20, 57, W); g.rect(46, 53, 50, 57, W);
  },
  courier(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'ponytail', hat: s.hat ?? 'goggles', prop: 'package', face: 'happy' });
    // jacket and scarf
    g.rect(20, 38, 44, 46, OUT);
    g.rect(22, 33, 42, 37, ACC);
    g.rect(40, 48, 46, 54, EX);
    // shorts / boots
    g.rect(22, 52, 44, 55, PANTS);
    g.rect(24, 56, 31, 59, SHOES); g.rect(35, 56, 42, 59, SHOES);
  },
  archer(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'long', hat: s.hat ?? 'hood', prop: 'bow', face: 'calm' });
    // leather chest piece and quiver
    g.rect(22, 40, 44, 47, OUT_D);
    g.rect(40, 40, 46, 55, WOOD);
    for (let y = 42; y <= 54; y += 3) g.rect(42, y, 43, y + 1, EX2);
    g.rect(24, 48, 42, 50, EX);
  },
  deckhand(g, s, rng) {
    drawHuman(g, s, rng, { body: 'sailor', hair: s.hair ?? 'messy', face: 'happy' });
    // rope coil
    g.ellipse(46, 52, 5, 4, WOOD);
    g.ellipse(46, 52, 2, 1.5, 0);
    // headband
    drawHat(g, 'headband', s);
  },
  miko(g, s, rng) {
    drawHuman(g, s, rng, { body: 'kimono', hair: s.hair ?? 'hime', prop: 'gohei', face: 'calm' });
    // red hakama and white haori
    g.rect(22, 52, 44, 59, MARK);
    g.rect(20, 38, 44, 48, W);
    hline(g, 24, 42, 49, MARK);
    // ribbon
    g.rect(17, 19, 21, 21, MARK);
  },
  ninja(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'spiky', hat: s.hat ?? 'headband', prop: 'kunai', face: 'mask' });
    // dark suit, wraps, scarf
    g.rect(20, 38, 44, 52, OUT_D);
    g.rect(22, 49, 44, 50, EX);
    for (let x = 22; x <= 44; x += 6) g.set(x, 55, W);
    for (let y = 40; y <= 50; y += 4) { g.set(16, y, W); g.set(50, y, W); }
    g.rect(20, 33, 25, 44, MARK);
    g.set(20, 44, MARK); g.set(22, 46, MARK);
  },
  fireMage(g, s, rng) {
    drawHuman(g, s, rng, { body: 'robe', hair: s.hair ?? 'long', hat: s.hat ?? 'wizard', prop: 'staff', face: 'smile' });
    // gold trim and flame orb
    for (let y = 38; y <= 60; y += 6) g.rect(32, y, 33, y + 1, GOLD);
    g.ellipse(55, 9, 4, 4, MARK);
    g.set(53, 7, GOLD);
  },
  witch(g, s, rng) {
    drawHuman(g, s, rng, { body: 'robe', hair: s.hair ?? 'long', hat: s.hat ?? 'witch', prop: 'staff', face: 'smile', cape: true });
    g.ellipse(55, 9, 4, 4, EX2);
    g.set(53, 7, W);
    g.rect(30, 4, 36, 6, GOLD);
  },
  wolfSwordsman(g, s, rng) {
    drawHuman(g, s, rng, { body: 'coat', hair: s.hair ?? 'wolf', tail: 'wolf', prop: 'katana', face: 'fang' });
    // wolf ears and fur trim
    g.polygon([[20, 14], [28, 10], [22, 1]], HAIR);
    g.polygon([[38, 10], [46, 14], [44, 1]], HAIR);
    g.rect(22, 33, 44, 36, W);
    g.rect(30, 38, 36, 40, MARK);
  },
  idol(g, s, rng) {
    drawHuman(g, s, rng, { body: 'idol', hair: s.hair ?? 'twintails', prop: 'mic', face: 'happy' });
    // star hairclip
    g.set(43, 10, GOLD); g.set(42, 12, GOLD); g.set(44, 12, GOLD);
    // frills
    for (let x = 20; x <= 46; x += 4) g.rect(x, 58, x + 1, 59, W);
  },
  brawler(g, s, rng) {
    drawHuman(g, s, rng, { body: 'brawler', hair: s.hair ?? 'mohawk', face: 'determined' });
    // scar
    g.rect(38, 24, 39, 25, MARK); g.set(40, 26, MARK);
    g.rect(22, 38, 44, 39, OUT);
  },
  botanist(g, s, rng) {
    drawHuman(g, s, rng, { body: 'apron', hair: s.hair ?? 'messy', face: 'smile' });
    // potted plant
    g.rect(44, 50, 51, 58, WOOD);
    g.ellipse(47.5, 46, 5, 4, MOSS);
    g.set(44, 44, MOSS); g.set(51, 44, MOSS); g.set(47, 42, MOSS);
    // glasses
    drawAccessories(g, { ...s, acc: [...(s.acc ?? []), 'glasses'] });
  },
  mechanic(g, s, rng) {
    drawHuman(g, s, rng, { body: 'overalls', hair: s.hair ?? 'short', hat: s.hat ?? 'cap', prop: 'wrench', face: 'smile' });
    // goggles on cap, oil stain
    drawHat(g, 'goggles', s);
    g.rect(28, 46, 31, 48, K);
  },
  runner(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'short', face: 'determined' });
    // track jacket and scarf
    g.rect(20, 38, 44, 48, OUT);
    g.rect(22, 33, 42, 37, MARK);
    g.rect(20, 49, 44, 51, W);
    // wind swirl
    for (let i = 0; i < 5; i++) { g.rect(4 + i * 2, 44 - i * 2, 6 + i * 2, 45 - i * 2, EX2); }
  },
  knight(g, s, rng) {
    drawHuman(g, s, rng, { body: 'armor', hair: s.hair ?? 'short', hat: s.hat ?? 'helmet', prop: 'shield', face: 'stern', cape: true });
    // sword at hip
    line(g, 16, 56, 26, 40, METAL, 2);
    g.rect(14, 56, 20, 59, ACC);
    // tabard
    g.rect(28, 44, 38, 53, ACC);
    g.rect(31, 46, 35, 50, GOLD);
  },
  foxPriestess(g, s, rng) {
    drawHuman(g, s, rng, { body: 'kimono', hair: s.hair ?? 'hime', tail: 'fox', prop: 'gohei', face: 'smile' });
    // fox ears, red/white robes
    g.polygon([[20, 14], [28, 10], [22, 1]], HAIR);
    g.polygon([[38, 10], [46, 14], [44, 1]], HAIR);
    g.set(23, 6, MARK); g.set(43, 6, MARK);
    g.rect(20, 38, 44, 48, MARK);
    hline(g, 22, 42, 49, W);
    g.rect(22, 52, 44, 59, W);
  },
  stormNinja(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'spiky', hat: s.hat ?? 'headband', prop: 'katana', face: 'evil' });
    // dark suit and lightning scarf
    g.rect(20, 38, 44, 52, OUT_D);
    g.rect(20, 33, 25, 44, ACC);
    g.set(22, 45, ACC); g.set(24, 47, ACC);
    // eyepatch
    drawAccessories(g, { ...s, acc: [...(s.acc ?? []), 'eyepatch'] });
    // lightning bolt
    g.rect(50, 34, 51, 38, GLOW); g.rect(48, 38, 51, 39, GLOW); g.rect(48, 39, 49, 42, GLOW);
  },
  sorceress(g, s, rng) {
    drawHuman(g, s, rng, { body: 'robe', hair: s.hair ?? 'bob', hat: s.hat ?? 'wizard', prop: 'orb', face: 'smile', cape: true });
    // starry robe
    for (const [x, y] of [[26, 44], [38, 50], [30, 54], [40, 40], [24, 56]]) { g.set(x, y, GOLD); g.set(x + 1, y, GOLD); }
    g.ellipse(53, 31, 5, 5, GOLD);
    g.set(51, 29, W);
  },
  samurai(g, s, rng) {
    drawHuman(g, s, rng, { body: 'kimono', hair: s.hair ?? 'topknot', prop: 'katana', face: 'calm' });
    // haori and checkered pattern
    g.rect(20, 38, 23, 56, OUT);
    g.rect(43, 38, 46, 56, OUT);
    for (let y = 40; y <= 52; y += 4) for (let x = 24; x <= 42; x += 4) if ((x + y) % 8 === 0) g.set(x, y, ACC);
    // sandals
    g.rect(22, 60, 31, 61, WOOD); g.rect(35, 60, 44, 61, WOOD);
  },
  heroStudent(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'messy', face: 'determined' });
    // blazer, tie, backpack
    g.rect(20, 38, 44, 50, OUT);
    g.rect(22, 33, 42, 37, W);
    g.rect(32, 38, 34, 44, ACC);
    g.rect(16, 42, 20, 54, EX);
    g.rect(20, 44, 22, 52, EX2);
    // trousers
    g.rect(22, 52, 44, 59, PANTS);
  },
  pirate(g, s, rng) {
    drawHuman(g, s, rng, { body: 'coat', hair: s.hair ?? 'long', hat: s.hat ?? 'tricorn', prop: 'cutlass', face: 'stern' });
    // sash, boots, eyepatch
    g.rect(20, 49, 44, 51, MARK);
    g.rect(24, 56, 31, 60, SHOES); g.rect(35, 56, 42, 60, SHOES);
    drawAccessories(g, { ...s, acc: [...(s.acc ?? []), 'eyepatch'] });
    // gold trim
    hline(g, 20, 44, 53, GOLD);
  },
  dragonGirl(g, s, rng) {
    drawHuman(g, s, rng, { body: 'dress', hair: s.hair ?? 'flame', tail: 'dragon', wings: 'dragon', face: 'fang' });
    // horns and scales
    g.polygon([[24, 12], [28, 10], [24, 1]], EX2);
    g.polygon([[38, 10], [42, 12], [42, 0]], EX2);
    for (const [x, y] of [[22, 40], [44, 42], [26, 46], [40, 48]]) g.rect(x, y, x + 1, y + 1, EX2);
    // slit eyes
    g.rect(35, 21, 37, 22, GLOW); g.rect(44, 21, 46, 22, GLOW);
  },
  monk(g, s, rng) {
    drawHuman(g, s, rng, { body: 'gi', hair: s.hair ?? 'monk', prop: 'staff', face: 'calm' });
    // one bare shoulder and prayer beads
    g.rect(20, 38, 26, 46, SKIN);
    for (let i = 0; i < 8; i++) g.rect(24 + i * 3, 40 + (i % 2) * 2, 25 + i * 3, 41 + (i % 2) * 2, WOOD);
    g.rect(22, 49, 44, 50, ACC);
    // sandals
    g.rect(22, 60, 31, 61, WOOD); g.rect(35, 60, 44, 61, WOOD);
  },
  warlord(g, s, rng) {
    drawHuman(g, s, rng, { body: 'armor', hair: s.hair ?? 'slick', hat: s.hat ?? 'helmet', prop: 'katana', face: 'evil', cape: true });
    // horned helmet and red armor
    g.polygon([[20, 10], [26, 6], [22, 0]], GOLD);
    g.polygon([[40, 6], [46, 10], [44, 0]], GOLD);
    g.rect(24, 44, 42, 46, MARK);
    hline(g, 22, 44, 49, GOLD);
    // cape clasp
    g.rect(30, 38, 36, 40, GOLD);
  },
  snowSpirit(g, s, rng) {
    drawHuman(g, s, rng, { body: 'kimono', hair: s.hair ?? 'hime', face: 'calm' });
    // floating snowflakes, white/blue robes
    g.rect(20, 38, 44, 48, W);
    g.rect(22, 52, 44, 59, EX2);
    hline(g, 24, 42, 49, ACC);
    for (const [x, y] of [[8, 24], [56, 36], [10, 44], [54, 16]]) {
      g.rect(x - 2, y, x + 2, y, W); g.rect(x, y - 2, x, y + 2, W);
    }
    // no feet
    g.rect(22, 60, 44, 61, 0);
  },
  oniScholar(g, s, rng) {
    drawHuman(g, s, rng, { body: 'tunic', hair: s.hair ?? 'messy', prop: 'book', face: 'fang' });
    // suit, tie, horns, glasses
    g.rect(20, 38, 44, 52, OUT_D);
    g.rect(22, 33, 42, 37, W);
    g.rect(32, 38, 34, 44, MARK);
    g.polygon([[24, 12], [28, 10], [24, 1]], EX2);
    g.polygon([[38, 10], [42, 12], [42, 0]], EX2);
    drawAccessories(g, { ...s, acc: [...(s.acc ?? []), 'glasses'] });
  },
  tengu(g, s, rng) {
    drawHuman(g, s, rng, { body: 'gi', hair: s.hair ?? 'wild', hat: s.hat ?? 'tokin', prop: 'staff', face: 'stern', wings: 'tengu' });
    // long nose, red face, white beard
    g.rect(46, 25, 54, 27, MARK);
    g.rect(54, 24, 56, 26, MARK);
    g.rect(28, 29, 42, 34, W);
    // yamabushi bib
    g.rect(28, 38, 40, 42, W);
    g.rect(32, 40, 36, 42, MARK);
    // geta
    g.rect(22, 60, 31, 61, WOOD); g.rect(35, 60, 44, 61, WOOD);
  },
  sakuraKnight(g, s, rng) {
    drawHuman(g, s, rng, { body: 'armor', hair: s.hair ?? 'long', hat: s.hat ?? 'helmet', prop: 'sword', face: 'calm', cape: true });
    // pink cape, blossom motifs
    g.polygon([[22, 38], [44, 38], [54, 62], [12, 62]], MARK);
    for (const [x, y] of [[24, 42], [38, 46], [28, 52], [42, 54]]) { g.rect(x, y, x + 2, y + 2, W); g.set(x + 1, y + 1, GOLD); }
    // helmet plume
    g.rect(32, 0, 34, 4, MARK);
  },
  goddess(g, s, rng) {
    drawHuman(g, s, rng, { body: 'robe', hair: s.hair ?? 'wavy', hat: s.hat ?? 'halo', prop: 'orb', face: 'calm' });
    // gold trim, radiant glow
    for (let y = 38; y <= 60; y += 6) g.rect(32, y, 33, y + 1, GOLD);
    g.rect(16, 16, 50, 18, GOLD);
    g.ellipse(53, 31, 5, 5, GOLD);
    g.set(51, 29, W);
    // floating sparkles
    for (const [x, y] of [[6, 24], [58, 44], [8, 50], [56, 14]]) g.rect(x, y, x + 1, y + 1, GOLD);
  },
  voidRonin(g, s, rng) {
    drawHuman(g, s, rng, { body: 'coat', hair: s.hair ?? 'spiky', prop: 'katana', face: 'evil', cloak: true });
    // dark cloak, eyepatch, purple blade
    g.polygon([[18, 38], [48, 38], [58, 63], [8, 63]], EX);
    line(g, 16, 58, 26, 40, GLOW, 2);
    drawAccessories(g, { ...s, acc: [...(s.acc ?? []), 'eyepatch'] });
    // purple aura
    g.rect(4, 40, 6, 46, GLOW); g.rect(60, 34, 62, 40, GLOW);
  },
  isekaiHero(g, s, rng) {
    drawHuman(g, s, rng, { body: 'coat', hair: s.hair ?? 'short', prop: 'sword', face: 'determined', cape: true });
    // blue jacket, red cape, gold clasp
    g.rect(20, 38, 44, 50, OUT);
    g.polygon([[22, 38], [44, 38], [54, 62], [12, 62]], MARK);
    g.rect(30, 38, 36, 40, GOLD);
    g.rect(22, 49, 44, 51, EX);
  },
};

// ---------- generic chibi fallback ----------
function chibi(g, s, rng) {
  // v2 skeleton: characters described in cast.js
  const spec = CAST[s.design];
  if (spec) { KIT.draw(g, spec); return; }
  const design = DESIGNS[s.design];
  if (design) design(g, s, rng);
  else {
    drawHuman(g, s, rng, {
      body: s.outfitStyle ?? 'tunic',
      hair: s.hair ?? 'short',
      hat: s.hat,
      prop: s.prop,
      face: s.face ?? 'smile',
      tail: s.tail,
      wings: s.wings,
    });
  }
  finishCharacter(g);
}

// ---------- creatures ----------
function critter(g, s) {
  const kind = s.critter ?? 'cat';
  // --- sitting animal silhouette (reads as a real cat/bunny, not a chibi) ---
  if (kind === 'cat') {
    // tail curling behind to the left
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * (0.30 + i * 0.052);
      g.ellipse(24 + Math.cos(a) * 16, 54 - Math.sin(a) * 16, 3.2, 3, SKIN);
    }
    g.ellipse(9, 36, 3.4, 3.4, SKIN);
    g.ellipse(8, 32, 2.6, 2.6, EX2);
  } else {
    // fluffy bunny tail
    g.ellipse(13, 50, 6, 6, EX2);
  }
  // haunch + upright chest
  g.ellipse(25, 50, 13, 11, SKIN);
  g.ellipse(36, 43, 10, 14, SKIN);
  g.rect(27, 42, 44, 54, SKIN);
  // hind foot
  g.ellipse(22, 59, 7.5, 3.5, SKIN);
  g.set(19, 59, SKIN_D); g.set(23, 59, SKIN_D);
  // front legs and paws
  g.rect(37, 45, 40, 59, SKIN);
  g.rect(42, 45, 45, 59, SKIN);
  g.rect(35, 59, 41, 62, SKIN_D);
  g.rect(42, 59, 48, 62, SKIN_D);
  // head
  g.ellipse(41, 25, 12, 11, SKIN);
  if (kind === 'cat') {
    // pointed ears with pink inner ear
    g.polygon([[32, 18], [37, 14], [31, 3]], SKIN);
    g.polygon([[45, 14], [50, 18], [51, 3]], SKIN);
    g.polygon([[33, 17], [36, 15], [32, 8]], EX);
    g.polygon([[46, 15], [49, 17], [50, 8]], EX);
    // whiskers (darker fur shade so they show on light cats)
    g.rect(53, 27, 60, 27, SKIN_D); g.rect(53, 30, 60, 30, SKIN_D); g.rect(53, 33, 59, 33, SKIN_D);
    // calico patches
    g.rect(32, 16, 37, 19, MARK);
    g.rect(28, 42, 33, 46, MARK);
    // white chest and muzzle
    g.ellipse(43, 41, 5, 7, EX2);
    g.ellipse(48, 31, 5, 3.5, EX2);
  } else {
    // long upright ears
    g.ellipse(36, 10, 4, 10, SKIN); g.ellipse(48, 10, 4, 10, SKIN);
    g.ellipse(36, 11, 2, 7, EX); g.ellipse(48, 11, 2, 7, EX);
    // buck teeth
    g.rect(45, 31, 48, 33, W);
    // moon mark
    g.rect(43, 16, 46, 19, GOLD);
    g.set(44, 17, W);
  }
  // eyes
  if (kind === 'cat') {
    g.rect(37, 23, 41, 25, EYE); g.rect(45, 23, 49, 25, EYE);
    g.set(38, 23, EYE_L); g.set(46, 23, EYE_L);
  } else {
    g.rect(36, 22, 40, 26, EYE_W); g.rect(44, 22, 48, 26, EYE_W);
    g.rect(38, 23, 40, 25, EYE); g.rect(46, 23, 48, 25, EYE);
    g.set(38, 23, EYE_L); g.set(46, 23, EYE_L);
  }
  // nose + mouth
  g.rect(49, 28, 51, 29, MARK);
  g.set(48, 30, EYE); g.set(49, 30, EYE); g.set(50, 30, EYE);
  // collar + bell
  g.rect(31, 34, 47, 37, OUT);
  g.ellipse(39, 38, 2.5, 2.5, ACC);
}

function fox(g) {
  // tails (behind)
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 12; i++) {
      const a = Math.PI * (0.55 + i * 0.06);
      const tx = 16 + Math.cos(a) * (16 + k * 3), ty = 40 - Math.sin(a) * (24 + k * 3);
      g.ellipse(tx, ty, 4.5, 4, SKIN);
    }
    g.rect(4 + k, 16 - k, 9 + k, 22 - k, EX2);
  }
  // body
  g.ellipse(32, 42, 17, 11, SKIN);
  for (const x of [20, 26, 38, 44]) { g.rect(x, 48, x + 3, 56, SKIN_D); g.set(x + 2, 58, K); }
  // head
  g.ellipse(48, 30, 11, 9.5, SKIN);
  // ears
  g.polygon([[41, 24], [46, 22], [41, 8]], SKIN); g.rect(42, 18, 43, 21, K);
  g.polygon([[50, 22], [55, 24], [55, 8]], SKIN); g.rect(54, 18, 55, 21, K);
  // snout
  g.polygon([[54, 29], [63, 32], [54, 36]], SKIN);
  g.rect(50, 28, 53, 29, MARK); g.rect(52, 26, 53, 27, K);
  // eyes
  g.rect(46, 28, 47, 29, EYE); g.rect(52, 28, 53, 29, EYE);
  // markings
  g.rect(56, 34, 59, 35, K);
  g.rect(44, 22, 46, 24, MARK); g.rect(50, 22, 52, 24, MARK);
  // priestess bib
  g.rect(38, 36, 43, 42, ACC);
  g.rect(40, 38, 41, 40, GOLD);
}

function mecha(g) {  // legs
  g.rect(26, 44, 29, 58, SKIN); g.rect(34, 44, 37, 58, SKIN);
  g.rect(24, 58, 31, 60, ACC); g.rect(34, 58, 41, 60, ACC);
  // torso
  g.rect(24, 26, 41, 42, SKIN);
  g.rect(28, 30, 37, 33, ACC); g.rect(26, 40, 39, 42, ACC);
  // shoulders / arms
  g.rect(18, 22, 25, 28, SKIN); g.rect(40, 22, 47, 28, SKIN);
  g.rect(20, 30, 23, 42, SKIN); g.rect(42, 30, 45, 42, SKIN);
  // head
  g.ellipse(32, 17, 7, 6.5, SKIN);
  g.rect(28, 16, 39, 18, ACC); g.rect(35, 16, 37, 18, W);
  // antenna
  g.rect(26, 4, 28, 12, EX); g.rect(38, 4, 40, 12, EX); g.rect(26, 2, 28, 3, ACC); g.rect(38, 2, 40, 3, ACC);
  // chest core
  g.rect(30, 32, 35, 37, EX);
  g.ellipse(32.5, 34.5, 2.5, 2.5, GLOW);
  // panel lines
  g.rect(24, 42, 41, 43, SKIN_D);
  g.rect(26, 44, 29, 45, K); g.rect(34, 44, 37, 45, K);
}

function golem(g) {
  // hunched stone guardian: craggy silhouette, carved rune, moss and cracks
  // legs / feet
  g.rect(20, 50, 30, 58, SKIN_D);
  g.rect(36, 50, 46, 58, SKIN_D);
  g.rect(16, 58, 31, 62, STONE_D);
  g.rect(35, 58, 50, 62, STONE_D);
  // boulder torso
  g.polygon([[18, 42], [21, 35], [27, 32], [39, 32], [45, 35], [48, 42], [47, 50], [43, 54], [23, 54], [19, 50]], SKIN);
  g.rect(22, 51, 44, 55, SKIN_D);
  // rocky shoulders
  g.polygon([[11, 38], [13, 31], [18, 29], [23, 33], [23, 42], [18, 47], [12, 45]], SKIN);
  g.polygon([[55, 38], [53, 31], [48, 29], [43, 33], [43, 42], [48, 47], [54, 45]], SKIN);
  // arms and fists
  g.rect(12, 40, 20, 56, SKIN);
  g.rect(46, 40, 54, 56, SKIN);
  g.rect(9, 54, 21, 62, SKIN_D);
  g.rect(45, 54, 57, 62, SKIN_D);
  // thick neck
  g.rect(27, 29, 39, 35, SKIN_D);
  // craggy head
  g.polygon([[22, 12], [33, 7], [44, 12], [47, 20], [44, 30], [26, 30], [19, 21]], SKIN);
  // heavy brow and eye sockets
  g.polygon([[21, 16], [45, 16], [45, 19], [21, 19]], SKIN_D);
  g.rect(26, 19, 31, 23, STONE_D);
  g.rect(36, 19, 41, 23, STONE_D);
  // small glowing eyes
  g.rect(27, 20, 30, 21, GLOW);
  g.rect(37, 20, 40, 21, GLOW);
  g.set(28, 20, W); g.set(38, 20, W);
  // mouth crack
  line(g, 28, 26, 39, 26, STONE_D);
  g.set(33, 27, STONE_D); g.set(34, 27, STONE_D);
  // moss clusters
  for (const [x, y] of [[26, 8], [30, 9], [36, 9], [40, 10], [12, 32], [14, 33], [15, 35], [53, 32], [55, 34], [56, 36], [19, 52], [22, 53], [44, 51], [47, 52]]) {
    g.rect(x, y, x + 1, y + 1, MOSS);
  }
  // cracks
  line(g, 30, 33, 27, 40, STONE_D);
  line(g, 27, 40, 30, 44, STONE_D);
  line(g, 42, 36, 45, 42, STONE_D);
  line(g, 45, 42, 42, 47, STONE_D);
  line(g, 34, 44, 34, 50, STONE_D);
  line(g, 24, 47, 29, 47, STONE_D);
  // glowing rune carved into the chest
  g.rect(32, 40, 35, 41, GLOW);
  g.rect(33, 38, 34, 44, GLOW);
  g.set(33, 41, W);
}

function spirit(g) {
  // sprout
  g.rect(32, 6, 33, 16, EX);
  g.ellipse(26, 7, 6, 3, EX); g.ellipse(39, 5, 6, 3, EX);
  // body
  for (let y = 16; y <= 59; y++) {
    const t = (59 - y) / 43;
    const half = 23 * Math.sqrt(Math.max(0, 1 - t * t * t));
    for (let x = Math.round(33 - half); x <= Math.round(33 + half); x++) g.set(x, y, SKIN);
  }
  // moss patches
  for (const [x, y] of [[18, 36], [20, 38], [44, 40], [46, 42], [16, 48], [48, 46]]) g.rect(x, y, x + 2, y + 2, MOSS);
  // belly
  g.ellipse(33, 48, 14, 8, EX2);
  // eyes
  g.rect(22, 32, 25, 37, K); g.rect(40, 32, 43, 37, K); g.rect(22, 32, 23, 33, W); g.rect(40, 32, 41, 33, W);
  // cheeks
  g.ellipse(18, 40, 3.2, 2, MARK); g.ellipse(46, 40, 3.2, 2, MARK);
  // mouth
  g.rect(31, 38, 35, 38, SKIN_D);
  // little arms
  g.ellipse(12, 44, 4, 3, SKIN); g.ellipse(54, 44, 4, 3, SKIN);
}

// ---------- canon anime designs (see designs-anime.js) ----------
const TOOLKIT = {
  W, K, SKIN, SKIN_D, SKIN_L, HAIR, HAIR_D, HAIR_L, OUT, OUT_D, OUT_L, ACC, ACC_D, PANTS, SHOES,
  PANTS_D, PANTS_L, SHOES_L, EX_L,
  EYE_W, EYE, EYE_L, MARK, BLUSH, METAL, METAL_D, EX, EX2, GOLD, WOOD, GLOW, MOSS, STONE, STONE_D,
  EYE_D, EYE_LT, MARK_D, GOLD_D, W_D, WOOD_D,
  drawHuman, drawHat, hline, vline, line, headPixels, skinPixels,
};
Object.assign(DESIGNS, animeDesigns(TOOLKIT));
const KIT = chibiKit(TOOLKIT);
const CAST = castSpecs(TOOLKIT);

export const CHARACTER_SHAPES = { chibi, critter, fox, mecha, golem, spirit, ...animeCreatures(TOOLKIT), ...canonCreatures(TOOLKIT) };
