// Native 64x64 decoration art (sits on the same art-pixel grid as characters).
//
// Props keep the nine-slot palette from makePalette (1 body, 2 accent, 4 white,
// 5 dark line, 6 highlight, 7 belly, 9 core shadow) plus the fixed material
// colours in DECOR_COLORS (10+). Everything is drawn at final resolution with a
// light from the upper left, a 1px core shadow to the lower right, and a
// separate contact shadow supplied by the renderer.

import { bayer } from './pixel.js';

const WOOD = 10, WOOD_D = 11, RED = 12, CREAM = 13, INK = 14, GOLD = 15;
const PINK = 16, GREEN = 17, ORANGE = 18, METAL = 19, BLUE = 20;
const GREEN_D = 21, STRAW = 22, BLACK = 23;
// extra fixed colours (declared in DECOR_COLORS)
const RED_D = 24, CREAM_D = 25, STRAW_D = 26, GREEN_L = 27, BLUE_D = 28;
const GOLD_D = 29, SKIN = 30, METAL_D = 31, WOOD_L = 32, WOOD_X = 33;
const RED_L = 34, STRAW_L = 35, ORANGE_D = 36;

// ---------- tiny helpers ----------
function hline(g, x0, x1, y, v) { for (let x = x0; x <= x1; x++) g.set(x, y, v); }
function vline(g, x, y0, y1, v) { for (let y = y0; y <= y1; y++) g.set(x, y, v); }
function box(g, x0, y0, x1, y1, c, lit, dark) {
  g.rect(x0, y0, x1, y1, c);
  if (lit) { hline(g, x0, x1, y0, lit); vline(g, x0, y0, y1, lit); }
  if (dark) { hline(g, x0, x1, y1, dark); vline(g, x1, y0, y1, dark); }
}
function line(g, x0, y0, x1, y1, v) {
  const dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy));
  for (let i = 0; i <= n; i++) g.set(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), v);
}
function star5(g, cx, cy, r, v) {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.44 : r;
    pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
  }
  g.polygon(pts, v);
}
// 3x5 pixel letters for signs and posters
const GLYPHS = {
  A: ['010', '101', '111', '101', '101'], D: ['110', '101', '101', '101', '110'],
  E: ['111', '100', '110', '100', '111'], L: ['100', '100', '100', '100', '111'],
  N: ['101', '111', '111', '111', '101'], O: ['010', '101', '101', '101', '010'],
  P: ['110', '101', '110', '100', '100'], T: ['111', '010', '010', '010', '010'],
  W: ['101', '101', '101', '111', '101'], R: ['110', '101', '110', '101', '101'],
};
function text(g, s, x, y, v, gap = 1) {
  let cx = x;
  for (const ch of s) {
    const gl = GLYPHS[ch];
    if (gl) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (gl[r][c] === '1') g.set(cx + c, y + r, v);
    cx += 3 + gap;
  }
}
// Soft spherical shading over any pixels of `base` inside a bounding circle.
function sphereShade(g, cx, cy, rx, ry, base, lit, dark) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      if (g.get(x, y) !== base) continue;
      const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d > 0.2 && d < 0.86 && nx < 0.05 && ny < 0.28) g.set(x, y, lit);
      else if (d > 0.34 && d < 1.05 && (nx > 0.42 || ny > 0.5)) g.set(x, y, dark);
    }
  }
}

export const DECOR64 = {
  // ----- Ichiraku ramen stand -----
  ramenstand(g) {
    // back posts
    box(g, 9, 18, 13, 62, WOOD, WOOD_L, WOOD_X);
    box(g, 50, 18, 54, 62, WOOD, WOOD_L, WOOD_X);
    // canopy: curved roof cloth with a raised ridge
    g.polygon([[2, 20], [9, 6], [54, 6], [61, 20], [58, 24], [5, 24]], RED);
    hline(g, 11, 52, 7, RED_L);
    for (let x = 7; x <= 57; x++) if (bayer(x, 8) < 0.35) g.set(x, 8, RED_L);
    hline(g, 5, 58, 23, RED_D);
    // scalloped eaves
    for (let x = 5; x <= 57; x += 6) { g.ellipse(x + 2.5, 24, 3, 2, RED); hline(g, x, x + 5, 25, RED_D); }
    // noren curtains
    for (let i = 0; i < 4; i++) {
      const x0 = 15 + i * 9, x1 = x0 + 7;
      box(g, x0, 25, x1, 40, CREAM, CREAM, CREAM_D);
      hline(g, x0, x1, 40, CREAM_D);
      for (let y = 27; y <= 40; y += 6) g.set(x1, y, CREAM_D);
      if (i === 1 || i === 2) {
        g.ellipse(x0 + 4, 31, 2.4, 2.4, RED);
        g.set(x0 + 4, 31, CREAM); g.set(x0 + 3, 31, RED_D);
      }
    }
    // counter and legs
    box(g, 4, 46, 60, 52, WOOD, WOOD_L, WOOD_X);
    hline(g, 4, 60, 47, WOOD_L);
    for (let x = 8; x <= 56; x += 8) vline(g, x, 48, 51, WOOD_D);
    vline(g, 8, 52, 62, WOOD_D); vline(g, 56, 52, 62, WOOD_D);
    // bowls waiting on the counter
    for (const bx of [17, 43]) {
      g.ellipse(bx, 43, 5, 2.5, CREAM);
      g.rect(bx - 4, 43, bx + 4, 45, RED);
      hline(g, bx - 4, bx + 4, 45, RED_D);
      g.set(bx - 3, 43, CREAM_D);
    }
    // lantern hanging from the right eave
    vline(g, 58, 21, 27, INK);
    g.ellipse(58, 33, 4, 6, RED);
    hline(g, 55, 61, 33, GOLD);
    vline(g, 58, 27, 38, RED_D);
    g.rect(55, 38, 61, 39, GOLD_D);
    g.set(56, 30, RED_L); g.set(57, 29, RED_L);
  },

  // ----- Team 7 training posts -----
  posts(g) {
    const post = (x0, x1, top) => {
      box(g, x0, top, x1, 62, WOOD, WOOD_L, WOOD_D);
      const mid = (x0 + x1) / 2;
      g.ellipse(mid, top, (x1 - x0) / 2 + 0.5, 2.2, STRAW);
      g.ellipse(mid, top, (x1 - x0) / 2 - 1.4, 1.2, WOOD_D);
      for (let y = top + 7; y < 60; y += 8) {
        const gx = x0 + 2 + ((y * 3) % Math.max(1, x1 - x0 - 3));
        g.set(gx, y, WOOD_D); g.set(gx, y + 2, WOOD_D);
      }
      for (const dx of [x0 - 2, x1 + 1]) { g.set(dx, 61, GREEN_D); g.set(dx, 62, GREEN_D); }
    };
    post(4, 15, 20);
    post(25, 38, 8);
    post(46, 58, 26);
    // rope bindings wrapped around the middle post
    for (const y of [19, 22, 33, 36]) {
      hline(g, 24, 39, y, STRAW); hline(g, 24, 39, y + 1, WOOD_D);
    }
    g.set(40, 23, STRAW); g.set(41, 24, STRAW); g.set(40, 25, STRAW);
  },

  // ----- four-star Dragon Ball -----
  dragonball(g) {
    const cx = 32, cy = 35, rx = 23, ry = 22;
    g.ellipse(cx, cy, rx, ry, ORANGE);
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        if (g.get(x, y) !== ORANGE) continue;
        const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
        const d = nx * nx + ny * ny;
        // glossy oval catchlight on the upper left
        const hx = (x + 0.5 - (cx - 10)) / 8, hy = (y + 0.5 - (cy - 11)) / 6;
        if (hx * hx + hy * hy < 1) g.set(x, y, GOLD);
        else if (d > 0.6 && (nx > 0.5 || ny > 0.58)) g.set(x, y, ORANGE_D);
        else if (d > 0.45 && (nx > 0.42 || ny > 0.5) && bayer(x, y) < 0.35) g.set(x, y, ORANGE_D);
      }
    }
    g.ellipse(cx - 12, cy - 13, 2.4, 1.6, STRAW_L);
    g.set(cx - 13, cy - 14, CREAM);
    // four red stars
    for (const [sx, sy, r] of [[-9, -8, 4], [8, -9, 3.5], [-8, 8, 3.5], [8, 9, 4]]) {
      star5(g, cx + sx, cy + sy, r, RED);
      g.set(cx + sx - 1, cy + sy - 1, RED_L);
    }
  },

  // ----- mikan tree -----
  tree(g, rng, sp) {
    // trunk and branches
    g.rect(28, 26, 35, 62, WOOD);
    vline(g, 28, 26, 62, WOOD_L);
    vline(g, 35, 26, 62, WOOD_X);
    g.polygon([[28, 31], [19, 22], [21, 19], [30, 28]], WOOD);
    g.polygon([[35, 29], [43, 20], [45, 22], [37, 32]], WOOD);
    g.rect(22, 58, 27, 62, WOOD); g.rect(36, 58, 41, 62, WOOD);
    hline(g, 22, 41, 58, WOOD_L);
    // canopy as overlapping clusters
    const clusters = [[32, 16, 18, 12], [18, 24, 12, 9], [45, 24, 12, 9], [23, 10, 9, 7], [42, 10, 8, 7], [32, 27, 15, 7]];
    for (const [cx, cy, rx, ry] of clusters) g.ellipse(cx, cy, rx, ry, 1);
    // one directional shading pass over the whole canopy
    const rim = [], core = [];
    g.each((x, y, v) => {
      if (v !== 1) return;
      if (g.get(x - 1, y) !== 1 || g.get(x, y - 1) !== 1) rim.push([x, y]);
      else if (g.get(x + 1, y) !== 1 || g.get(x, y + 1) !== 1) core.push([x, y]);
    });
    for (const [x, y] of rim) g.set(x, y, 6);
    for (const [x, y] of core) g.set(x, y, 9);
    // leaf texture
    for (let i = 0; i < 26; i++) {
      const x = Math.round(12 + rng() * 40), y = Math.round(5 + rng() * 26);
      if (g.get(x, y) === 1) g.set(x, y, 9);
    }
    // mikan fruit
    for (const [x, y] of [[22, 18], [40, 15], [28, 26], [44, 27], [16, 27], [34, 9], [48, 20], [24, 32]]) {
      g.ellipse(x, y, 2.2, 2.2, 2);
      g.set(x - 1, y - 1, 6);
      g.set(x, y - 2, GREEN_D);
    }
  },

  // ----- wanted poster -----
  poster(g) {
    g.rect(13, 2, 50, 60, CREAM);
    hline(g, 13, 50, 2, CREAM_D); vline(g, 50, 2, 60, CREAM_D);
    hline(g, 13, 50, 60, CREAM_D);
    // curled corner
    g.polygon([[51, 52], [57, 60], [51, 60]], CREAM_D);
    g.set(52, 54, CREAM); g.set(53, 56, CREAM); g.set(54, 58, CREAM);
    // header
    text(g, 'WANTED', 20, 5, INK, 1);
    hline(g, 16, 47, 12, INK); hline(g, 16, 47, 13, INK);
    // portrait window
    g.rect(16, 15, 47, 40, INK);
    g.rect(17, 16, 46, 39, CREAM_D);
    g.rect(18, 17, 45, 38, METAL_D);
    // straw hat and grinning face
    g.ellipse(32, 22, 12, 3, STRAW);
    g.ellipse(32, 19, 7, 4, STRAW);
    hline(g, 24, 40, 22, RED);
    g.ellipse(32, 28, 7, 6, SKIN);
    g.set(29, 27, INK); g.set(30, 27, INK); g.set(35, 27, INK); g.set(36, 27, INK);
    hline(g, 29, 37, 31, INK); g.set(31, 31, CREAM); g.set(35, 31, CREAM);
    g.rect(25, 34, 40, 38, RED); hline(g, 25, 40, 34, RED_L);
    // bounty and small print
    g.rect(18, 43, 45, 45, INK);
    g.ellipse(23, 49, 2.2, 2.2, GOLD);
    g.set(23, 49, GOLD_D);
    for (const y of [47, 50, 53]) { hline(g, 28, 43, y, INK); hline(g, 28, 39, y + 1, CREAM_D); }
    for (const y of [56, 57, 58]) hline(g, 18, 44, y, CREAM_D);
    // nails
    g.set(15, 4, METAL); g.set(48, 4, METAL); g.set(47, 4, METAL_D);
  },

  // ----- straw hat -----
  strawhat(g) {
    // wide brim seen from slightly above
    g.ellipse(32, 45, 30, 8, STRAW);
    for (let y = 38; y <= 53; y++) {
      for (let x = 2; x <= 62; x++) {
        if (g.get(x, y) !== STRAW) continue;
        const nx = (x + 0.5 - 32) / 30, ny = (y + 0.5 - 45) / 8;
        if (y < 45 && nx < -0.05 && ny < 0.15) g.set(x, y, STRAW_L);
        else if (y > 48) g.set(x, y, STRAW_D);
        else if ((y === 46 || y === 48) && x % 5 < 2) g.set(x, y, STRAW_D);
      }
    }
    // crown: a truncated cone with a rounded top, not a dome
    g.polygon([[17, 44], [47, 44], [44, 21], [20, 21]], STRAW);
    g.ellipse(32, 21, 12, 3.2, STRAW);
    for (let y = 21; y <= 44; y++) {
      const t = (y - 21) / 23, w = Math.round(12 + t * 4);
      for (let x = 32 - w; x <= 32 + w; x++) {
        if (g.get(x, y) !== STRAW) continue;
        if (x < 32 - w + 3) g.set(x, y, STRAW_L);
        else if (x > 32 + w - 4) g.set(x, y, STRAW_D);
      }
      if (y % 4 === 0) for (let x = 32 - w + 2; x < 32 + w - 2; x += 4) if (g.get(x, y) === STRAW) g.set(x, y, STRAW_D);
    }
    // red band
    for (let y = 34; y <= 40; y++) {
      const t = (y - 34) / 6, w = Math.round(14 + t * 2);
      hline(g, 32 - w, 32 + w, y, RED);
      g.set(32 - w, y, RED_L); g.set(32 + w, y, RED_D);
    }
    hline(g, 18, 46, 40, RED_D);
    // radial weave on the front of the brim
    for (let a = 0; a <= 13; a++) {
      const ang = (a / 13) * Math.PI;
      line(g, 32, 45, Math.round(32 + Math.cos(ang) * 29), Math.round(45 + Math.sin(ang) * 7.5), STRAW_D);
    }
  },

  // ----- Poké Ball -----
  pokeball(g) {
    const cx = 32, cy = 32, r = 23;
    g.ellipse(cx, cy, r, r, CREAM);
    for (let y = 9; y < cy; y++) for (let x = 9; x < 55; x++) if (g.get(x, y) === CREAM) g.set(x, y, RED);
    sphereShade(g, cx, cy, r, r, RED, RED_L, RED_D);
    sphereShade(g, cx, cy, r, r, CREAM, 4, CREAM_D);
    // equator
    for (let y = 31; y <= 34; y++) for (let x = 9; x <= 55; x++) {
      const nx = (x + 0.5 - cx) / r, ny = (y + 0.5 - cy) / r;
      if (nx * nx + ny * ny <= 1) g.set(x, y, BLACK);
    }
    // button
    g.ellipse(cx, 33, 8, 7, BLACK);
    g.ellipse(cx, 33, 5, 4.5, CREAM);
    g.ellipse(cx, 33, 2, 2, METAL);
    g.set(cx - 1, 32, CREAM);
    // gloss
    g.ellipse(23, 20, 4, 2.4, 4);
    g.set(22, 18, 4); g.set(21, 19, 4);
  },

  // ----- torii gate -----
  torii(g) {
    // pillars
    box(g, 13, 20, 21, 60, RED, RED_L, RED_D);
    box(g, 43, 20, 51, 60, RED, RED_L, RED_D);
    for (let y = 26; y < 58; y += 9) { g.set(17, y, RED_D); g.set(47, y, RED_D); }
    // stone footings
    box(g, 10, 58, 24, 62, METAL_D, METAL, BLACK);
    box(g, 40, 58, 54, 62, METAL_D, METAL, BLACK);
    // lower beam
    box(g, 8, 18, 56, 24, RED, RED_L, RED_D);
    g.rect(6, 18, 8, 24, BLACK); g.rect(56, 18, 58, 24, BLACK);
    // upper lintel with upturned ends
    g.polygon([[1, 9], [7, 5], [57, 5], [63, 9], [63, 12], [1, 12]], RED);
    g.rect(1, 4, 63, 6, BLACK);
    hline(g, 9, 54, 7, RED_L);
    hline(g, 2, 62, 11, RED_D);
    g.rect(0, 7, 2, 12, BLACK); g.rect(62, 7, 64, 12, BLACK);
    // centre plaque
    g.rect(27, 11, 37, 21, BLACK);
    g.rect(28, 12, 36, 20, GOLD);
    g.rect(30, 14, 34, 18, GOLD_D);
    g.set(32, 15, GOLD); g.set(32, 16, GOLD); g.set(32, 17, GOLD);
  },

  // ----- susuwatari (soot sprites) -----
  soot(g) {
    const ball = (cx, cy, r) => {
      g.ellipse(cx, cy, r, r, BLACK);
      // fuzzy silhouette
      for (let a = 0; a < 26; a++) {
        const ang = (a / 26) * Math.PI * 2;
        if ((a * 7) % 3 === 0) g.set(Math.round(cx + Math.cos(ang) * (r + 1)), Math.round(cy + Math.sin(ang) * (r + 1)), BLACK);
      }
      // glint and eyes
      g.set(cx - 3, cy - 4, METAL_D); g.set(cx - 4, cy - 3, METAL_D); g.set(cx - 2, cy - 5, 31);
      g.ellipse(cx - 2.5, cy - 1, 1.8, 2.2, CREAM);
      g.ellipse(cx + 2.5, cy - 1, 1.8, 2.2, CREAM);
      g.set(cx - 2, cy - 1, INK); g.set(cx + 3, cy - 1, INK);
      g.set(cx - 3, cy + 2, METAL_D); g.set(cx + 3, cy + 2, METAL_D);
    };
    ball(18, 48, 9);
    ball(34, 52, 8);
    ball(46, 40, 7);
    // little legs
    for (const [x, y] of [[13, 58], [17, 59], [30, 61], [36, 61], [43, 47], [49, 47]]) {
      g.set(x, y, BLACK); g.set(x, y + 1, BLACK);
    }
    // konpeito
    star5(g, 9, 31, 3.4, PINK); star5(g, 55, 27, 3.2, BLUE); star5(g, 42, 23, 3, GOLD);
    g.set(8, 30, CREAM); g.set(54, 26, CREAM); g.set(41, 22, STRAW_L);
  },

  // ----- miso ramen bowl -----
  bowl(g) {
    // chopsticks first so the bowl overlaps their lower ends
    line(g, 38, 3, 59, 25, WOOD); line(g, 40, 2, 61, 24, WOOD);
    line(g, 39, 3, 60, 25, WOOD_L);
    // rounded bowl body
    for (let y = 30; y <= 54; y++) {
      const t = (y - 30) / 24;
      const x0 = Math.round(6 + t * 8), x1 = Math.round(58 - t * 8);
      hline(g, x0, x1, y, RED);
      g.set(x0, y, RED_L); g.set(x1, y, RED_D);
    }
    g.ellipse(32, 52, 17, 5, RED);
    hline(g, 16, 48, 56, RED_D);
    // cream band
    for (let y = 40; y <= 43; y++) {
      const t = (y - 30) / 24;
      hline(g, Math.round(7 + t * 8), Math.round(57 - t * 8), y, CREAM);
    }
    hline(g, 9, 55, 40, CREAM_D);
    // inner rim and soup
    g.ellipse(32, 30, 26, 5, CREAM);
    g.ellipse(32, 30, 24, 4, CREAM_D);
    g.ellipse(32, 30, 21, 3, ORANGE);
    // noodles
    for (let i = 0; i < 7; i++) {
      const y = 29 + (i % 3);
      for (let x = 16 + i; x < 47 - i; x++) if (g.get(x, y) !== CREAM && g.get(x, y) !== CREAM_D) g.set(x, y, (x + i) % 4 ? STRAW_L : STRAW);
    }
    // toppings: egg, narutomaki, greens
    g.ellipse(25, 29, 4, 3, CREAM);
    g.ellipse(25, 29, 2, 1.6, GOLD);
    g.set(24, 28, STRAW_L);
    g.ellipse(39, 29, 3.4, 2.8, PINK);
    g.ellipse(39, 29, 1.6, 1.4, CREAM);
    g.set(40, 29, PINK);
    for (const [x, y] of [[19, 31], [21, 31], [33, 32], [44, 31], [31, 27]]) { g.set(x, y, GREEN); g.set(x + 1, y, GREEN_L); }
    // steam
    for (const [x0, y0] of [[20, 24], [32, 22], [43, 24]]) {
      for (let k = 0; k < 8; k++) {
        const yy = y0 - k * 2, xx = x0 + Math.round(Math.sin(k * 0.9) * 2);
        if (k % 2 === 0) g.set(xx, yy, CREAM_D);
      }
    }
  },

  // ----- Totoro bus stop -----
  busstop(g) {
    // pole
    box(g, 28, 14, 33, 62, WOOD, WOOD_L, WOOD_X);
    g.ellipse(30.5, 14, 3.5, 1.6, WOOD_L);
    // round station sign
    g.ellipse(30, 17, 11, 10, METAL);
    g.ellipse(30, 17, 9, 8, CREAM);
    sphereShade(g, 30, 17, 9, 8, CREAM, 4, CREAM_D);
    g.ellipse(30, 17, 4, 5, GREEN);
    vline(g, 30, 14, 21, GREEN_D);
    g.set(28, 15, GREEN_L); g.set(29, 14, GREEN_L);
    // black umbrella hooked on the pole
    g.ellipse(45, 37, 11, 6, BLACK);
    for (let x = 34; x <= 56; x++) if (bayer(x, 33) < 0.3) g.set(x, 33, METAL_D);
    for (const x of [37, 40, 45, 50, 53]) line(g, 45, 37, x, 43, METAL_D);
    hline(g, 34, 56, 43, BLACK);
    vline(g, 42, 43, 57, WOOD);
    g.set(41, 58, WOOD); g.set(40, 57, WOOD);
    // grass
    for (const [x, y] of [[22, 62], [24, 60], [38, 62], [40, 60], [15, 62]]) { g.set(x, y, GREEN_D); g.set(x, y - 1, GREEN); }
  },

  // ----- Survey Corps banner -----
  wingsflag(g) {
    box(g, 7, 4, 11, 62, WOOD, WOOD_L, WOOD_X);
    g.ellipse(9, 3, 3, 2, GOLD);
    // banner with a swallowtail hem
    g.polygon([[12, 6], [54, 6], [54, 41], [33, 50], [12, 41]], GREEN_D);
    g.polygon([[14, 8], [52, 8], [52, 39], [33, 46], [14, 39]], GREEN);
    // cloth folds
    for (let x = 18; x < 52; x += 8) {
      for (let y = 9; y < 38; y++) if (bayer(x, y) < 0.75) g.set(x, y, GREEN_D);
    }
    // wings of freedom
    g.polygon([[31, 26], [22, 15], [14, 15], [18, 23], [13, 29], [23, 27]], CREAM);
    g.polygon([[33, 26], [42, 15], [50, 15], [46, 23], [51, 29], [41, 27]], CREAM);
    for (const [a, b, c, d] of [[19, 17, 23, 24], [44, 17, 41, 24], [17, 25, 21, 27], [46, 25, 42, 27]]) line(g, a, b, c, d, BLUE_D);
    g.rect(30, 24, 33, 30, BLUE_D);
    g.set(31, 25, CREAM); g.set(32, 25, CREAM);
    // pole base
    box(g, 5, 60, 13, 62, METAL_D, METAL, BLACK);
  },

  // ----- Pallet Town sign -----
  sign(g) {
    box(g, 28, 20, 34, 62, WOOD, WOOD_L, WOOD_X);
    // arrow board
    g.polygon([[4, 14], [48, 14], [58, 22], [48, 30], [4, 30]], WOOD);
    hline(g, 4, 48, 14, WOOD_L);
    hline(g, 4, 48, 30, WOOD_X);
    g.polygon([[48, 15], [57, 22], [48, 29], [48, 15]], WOOD_L);
    // carved text
    text(g, 'PALLET', 9, 18, WOOD_X, 1);
    // grain and nails
    for (const y of [16, 25, 28]) for (let x = 6; x < 44; x += 7) g.set(x, y, WOOD_D);
    g.set(7, 17, METAL); g.set(45, 17, METAL); g.set(45, 27, METAL);
    // base
    g.rect(24, 60, 38, 62, WOOD_D); hline(g, 24, 38, 60, WOOD_L);
    for (const x of [22, 40]) { g.set(x, 62, GREEN_D); g.set(x + 1, 61, GREEN); }
  },

  // ----- No-Face -----
  noface(g) {
    // robe
    g.polygon([[24, 18], [40, 18], [48, 40], [52, 62], [12, 62], [16, 40]], BLACK);
    // fold highlights
    for (const [x0, y0, x1, y1] of [[24, 44, 18, 60], [40, 44, 46, 60], [32, 38, 33, 59]]) line(g, x0, y0, x1, y1, METAL_D);
    g.rect(14, 44, 18, 47, BLACK); g.rect(46, 44, 50, 47, BLACK);
    // mask
    g.ellipse(32, 22, 10, 12, CREAM_D);
    g.ellipse(32, 22, 9, 11, CREAM);
    sphereShade(g, 32, 22, 9, 11, CREAM, 4, CREAM_D);
    // eyes
    g.ellipse(28, 20, 2, 1.4, INK);
    g.ellipse(36, 20, 2, 1.4, INK);
    // purple marks
    for (const [x, y] of [[27, 24], [28, 24], [29, 25], [36, 24], [37, 24], [35, 25]]) g.set(x, y, METAL_D);
    g.rect(31, 27, 33, 27, INK);
    // gold nuggets in cupped hands
    g.ellipse(18, 49, 4, 3, GOLD);
    g.ellipse(45, 51, 3.5, 2.6, GOLD);
    g.set(17, 48, STRAW_L); g.set(44, 50, STRAW_L);
    g.set(16, 51, GOLD_D); g.set(46, 52, GOLD_D);
  },
};
