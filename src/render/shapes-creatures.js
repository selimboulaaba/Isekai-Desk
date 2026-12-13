// Creature shapes (32x32 art, facing right; 'whale' is 64x64).
// Palette indices: 1 body, 2 accent, 3 fin, 4 white, 5 dark, 6 highlight, 7 belly, 8 outline, 9 shade.
// Add a new shape: write a function (g, sprite, rng) and add it to SHAPES, then use
// "sprite": { "shape": "<name>" } in a theme.

// ---------- entity shapes (facing right) ----------
function patternFill(g, pattern, rng, region) {
  g.each((x, y, v) => {
    if (v !== 1) return;
    if (pattern === 'stripes' && x > region.x0 && x < region.x1 && (x - region.x0) % 6 < 2) g.set(x, y, 2);
    else if (pattern === 'spots' && rng() < 0.13) g.set(x, y, 2);
    else if (pattern === 'belly' && y > region.belly) g.set(x, y, 7);
  });
}

function eye(g, x, y, big = false) {
  g.set(x, y, 4); g.set(x + 1, y, 5);
  if (big) { g.set(x, y - 1, 4); g.set(x + 1, y - 1, 4); g.set(x + 1, y + 1, 5); g.set(x, y + 1, 4); }
}

export const SHAPES = {
  fish(g, p, rng) {
    const cx = 16, cy = 16, rx = 9, ry = 6.5;
    g.ellipse(cx, cy, rx, ry, 1);
    g.columnSpan(3, 8, cy, (x) => (x <= 4 ? 4.5 : (8 - x) * 0.9 + 1), 3);
    g.set(3, cy, 0); g.set(4, cy, 0);
    g.columnSpan(11, 19, cy - ry - 1, (x) => Math.max(0, (19 - x) * 0.35), 3);
    g.rect(14, cy + 6, 16, cy + 7, 3);
    patternFill(g, p.pattern, rng, { x0: 9, x1: 22, belly: cy + 1 });
    g.shade();
    eye(g, 20, cy - 2);
  },
  round(g, p, rng) {
    const cx = 16, cy = 16;
    g.ellipse(cx, cy, 7.5, 8.5, 1);
    g.columnSpan(10, 18, 7, (x) => Math.max(0, (18 - x) * 0.45), 3);
    g.columnSpan(11, 18, 25, (x) => Math.max(0, (18 - x) * 0.35), 3);
    g.columnSpan(4, 8, cy, (x) => (8 - x) * 0.8 + 1.5, 3);
    patternFill(g, p.pattern, rng, { x0: 9, x1: 23, belly: cy + 2 });
    g.shade();
    eye(g, 19, cy - 3);
  },
  long(g, p, rng) {
    const cx = 17, cy = 16;
    g.ellipse(cx, cy, 11.5, 4.3, 1);
    g.columnSpan(2, 6, cy, (x) => (x <= 3 ? 3.5 : (6 - x) * 0.8 + 1), 3);
    g.set(2, cy, 0);
    g.columnSpan(13, 19, cy - 5, (x) => Math.max(0, (19 - x) * 0.25), 3);
    patternFill(g, p.pattern, rng, { x0: 8, x1: 26, belly: cy + 1 });
    g.shade();
    eye(g, 24, cy - 1);
  },
  whale(g, p, rng) { // 64 px
    const cx = 34, cy = 34;
    g.ellipse(cx, cy, 22, 13, 1);
    g.ellipse(14, 33, 6, 6, 1, true);
    g.columnSpan(4, 11, 30, (x) => Math.max(0, 5 - Math.abs(x - 7.5) * 0.9), 3);
    g.columnSpan(4, 11, 37, (x) => Math.max(0, 5 - Math.abs(x - 7.5) * 0.9), 3);
    g.ellipse(36, 44, 5, 2.5, 3, false);
    patternFill(g, p.pattern === 'belly' ? 'none' : p.pattern, rng, { x0: 18, x1: 50, belly: 99 });
    g.each((x, y, v) => { if (v === 1 && y > cy + 3 && x > 18) g.set(x, y, 7); });
    g.shade();
    eye(g, 47, 31, true);
    for (let x = 44; x <= 53; x++) g.set(x, 37, 8);
  },
  jelly(g, p, rng) {
    const cx = 16, cy = 13;
    g.ellipse(cx, cy, 9, 8, 1);
    for (let y = cy + 3; y < 32; y++) for (let x = 0; x < 32; x++) if (g.get(x, y) === 1) g.set(x, y, 0);
    for (let i = 0; i < 5; i++) {
      const bx = 9 + i * 3.5;
      for (let y = cy + 3; y < 29; y++) g.set(bx + Math.round(Math.sin(y * 0.6 + i) * 1.2), y, 3);
    }
    patternFill(g, p.pattern, rng, { x0: 7, x1: 25, belly: cy });
    g.shade();
    g.set(13, cy, 5); g.set(19, cy, 5);
  },
  turtle(g, p, rng) {
    g.ellipse(25, 17, 3.2, 3, 3);
    g.ellipse(11, 23, 3, 2, 3); g.ellipse(20, 23, 3, 2, 3);
    g.ellipse(11, 10, 3, 2, 3); g.ellipse(20, 10, 3, 2, 3);
    g.ellipse(15, 16, 9, 6.5, 1);
    patternFill(g, 'spots', rng, {});
    g.shade();
    g.set(27, 16, 5);
  },
  slime(g, p, rng) {
    const base = 27, top = 10, cx = 16;
    for (let y = top; y <= base; y++) {
      const t = (base - y) / (base - top);
      const half = 11.5 * Math.sqrt(Math.max(0, 1 - t * t)) + (y > base - 2 ? 0.5 : 0);
      for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) g.set(x, y, 1);
    }
    patternFill(g, p.pattern, rng, { x0: 5, x1: 27, belly: base - 4 });
    g.set(9, 15, 6); g.set(10, 14, 6); g.set(10, 15, 6); g.set(11, 14, 6);
    g.set(18, 19, 5); g.set(18, 20, 5); g.set(22, 19, 5); g.set(22, 20, 5);
  },
  // ----- space / alien shapes -----
  alien(g, p, rng) {
    for (const [x0, x1] of [[13, 11], [20, 22]]) {
      for (let y = 6; y <= 11; y++) g.set(x0 + ((x1 - x0) * (11 - y)) / 5, y, 3);
      g.ellipse(x1 + 0.5, 5.5, 1.6, 1.6, 2);
    }
    g.ellipse(16, 18, 8.5, 7.5, 1);
    for (const x of [10, 14, 18, 22]) g.rect(x, 24, x + 1, 26, 3);
    patternFill(g, p.pattern, rng, { x0: 8, x1: 24, belly: 21 });
    g.shade();
    for (const ex of [16, 20]) { g.rect(ex, 14, ex + 1, 16, 4); g.set(ex + 1, 15, 5); g.set(ex + 1, 16, 5); }
    g.set(18, 20, 9); g.set(19, 20, 9);
  },
  cyclops(g, p, rng) {
    g.polygon([[10, 9], [12, 4], [14, 9]], 3);
    g.polygon([[18, 9], [20, 4], [22, 9]], 3);
    g.ellipse(16, 17, 9, 9, 1);
    g.columnSpan(4, 8, 18, (x) => (8 - x) * 0.6 + 1, 3);
    patternFill(g, p.pattern, rng, { x0: 7, x1: 25, belly: 21 });
    g.shade();
    g.ellipse(19, 15, 3.6, 3.6, 4);
    g.ellipse(20, 15, 1.8, 1.8, 5);
    g.set(19, 14, 4);
  },
  ufo(g, p, rng) {
    g.ellipse(16, 14, 5.5, 5, 4);
    g.set(14, 13, 5); g.set(18, 13, 5);
    g.ellipse(16, 19, 13, 3.6, 1);
    g.ellipse(16, 22, 6, 1.6, 3, true);
    patternFill(g, p.pattern === 'spots' ? 'none' : p.pattern, rng, { x0: 4, x1: 28, belly: 20 });
    for (let x = 6; x <= 26; x += 5) g.set(x, 19, 2);
    g.shade();
    for (let y = 9; y <= 12; y++) for (let x = 11; x <= 21; x++) if (g.get(x, y) === 4 && y === 9) g.set(x, y, 6);
  },
  star(g, p, rng) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 5.2 : 12.5;
      pts.push([16 + Math.cos(a) * r, 17 + Math.sin(a) * r]);
    }
    g.polygon(pts, 1);
    patternFill(g, p.pattern, rng, { x0: 4, x1: 28, belly: 21 });
    g.shade();
    g.set(15, 16, 5); g.set(15, 17, 5); g.set(19, 16, 5); g.set(19, 17, 5);
    g.set(16, 20, 9); g.set(17, 20, 9); g.set(18, 20, 9);
  },
  worm(g, p, rng) {
    for (let i = 0; i < 6; i++) {
      const x = 5 + i * 3.6;
      const y = 17 + Math.sin(i * 1.1) * 2.5;
      g.ellipse(x, y, i === 5 ? 4.8 : 3.4, i === 5 ? 4.8 : 3.4, i % 2 ? 2 : 1);
    }
    g.shade();
    const hy = Math.round(17 + Math.sin(5.5) * 2.5);
    g.set(25, hy - 2, 4); g.set(26, hy - 2, 5);
    g.set(24, hy - 6, 3); g.set(24, hy - 7, 2); g.set(27, hy - 6, 3); g.set(27, hy - 7, 2);
  },
  droid(g, p, rng) {
    g.rect(16, 4, 16, 8, 3);
    g.set(16, 3, 2); g.set(15, 3, 2); g.set(17, 3, 2);
    g.rect(9, 9, 23, 22, 1);
    for (const [x, y] of [[9, 9], [23, 9], [9, 22], [23, 22]]) g.set(x, y, 0);
    g.rect(13, 12, 23, 15, 5);
    g.set(20, 13, 2); g.set(21, 13, 2); g.set(20, 14, 2); g.set(21, 14, 2);
    patternFill(g, p.pattern === 'belly' ? 'none' : p.pattern, rng, { x0: 9, x1: 23, belly: 99 });
    g.rect(10, 18, 22, 21, 7);
    g.rect(13, 23, 19, 24, 3);
    g.rect(14, 25, 18, 26, 2); g.rect(15, 27, 17, 28, 4);
    g.shade();
  },
};

