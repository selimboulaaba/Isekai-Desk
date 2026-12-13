// The ten world backdrops (canon anime places, personal fan project). Each paints the
// floor interior in art pixels: W x H, ground from y = F. Every scene is built in depth
// layers: sky and light source, hazy far range, a mid layer with the landmark at a real
// scale, framing pieces at the edges, then a textured ground the characters walk on.
// Landmarks sit high enough (above ~F-26) to stay readable behind the characters.
// Animated touches (glints, birds, steam, flicker) are drawn live by ambient.js, whose
// positions mirror the lanterns, water, smoke and pylons painted here: keep them in sync.

import { sky, sea, GROUNDS, shadeHex, mixHex, text } from './paint.js';

// ---------- scene helpers ----------
function glow(P, x, y, r, rgb, steps = 4, a = 0.07) {
  for (let i = steps; i >= 1; i--) P.ellipse(x, y, r + i * r * 0.45, r + i * r * 0.45, `rgba(${rgb},${(a * (steps + 1 - i)).toFixed(3)})`);
}
function sun(P, x, y, r) {
  glow(P, x, y, r, '255,240,190', 5, 0.06);
  P.ellipse(x, y, r, r, '#fff8dc');
  P.ellipse(x - r * 0.2, y - r * 0.2, r * 0.6, r * 0.6, '#ffffff');
}
function moonDisc(P, x, y, r, c, rgb) {
  glow(P, x, y, r, rgb, 5, 0.05);
  P.ellipse(x, y, r, r, c);
  P.ellipse(x - r * 0.35, y - r * 0.15, r * 0.25, r * 0.22, shadeHex(c, -0.1));
  P.ellipse(x + r * 0.2, y + r * 0.35, r * 0.18, r * 0.15, shadeHex(c, -0.08));
  P.ellipse(x + r * 0.3, y - r * 0.35, r * 0.12, r * 0.1, shadeHex(c, -0.06));
}
// A big cumulus: shaded underside, lit crown, soft base.
function cloud(P, cx, cy, s, color = '#ffffff', shade = '#b8c8e8') {
  const puffs = [[0, 0, 12, 5], [-10, 2, 8, 4], [10, 1.5, 9, 4], [-4, -3.5, 8, 5], [5, -3, 7, 4.5], [-16, 3, 5, 2.5], [17, 3, 6, 2.5]];
  for (const [dx, dy, rx, ry] of puffs) P.ellipse(cx + dx * s, cy + dy * s + 1.2 * s, rx * s, ry * s, shade);
  for (const [dx, dy, rx, ry] of puffs) P.ellipse(cx + dx * s, cy + dy * s, rx * s * 0.95, ry * s * 0.85, mixHex(color, shade, 0.35));
  for (const [dx, dy, rx, ry] of puffs) P.ellipse(cx + dx * s - 1.2 * s, cy + dy * s - 1.2 * s, rx * s * 0.7, ry * s * 0.55, color);
}
// A bank of towering cumulus sitting on the horizon (anime summer sky).
function cloudBank(P, W, y, rng, color = '#ffffff', shade = '#a8bce0', n = 9) {
  for (let i = 0; i < n; i++) cloud(P, (i + rng() * 0.6) * (W / (n - 1)), y - rng() * 6, 0.8 + rng() * 0.7, color, shade);
}
// Mountain / hill range silhouette with a lit edge.
function range(P, W, base, amp, freq, c, seed, edge = null) {
  for (let x = 0; x < W; x += 0.5) {
    const h = amp * (0.6 + 0.4 * Math.sin(x * freq + seed)) * (0.75 + 0.25 * Math.sin(x * freq * 2.9 + seed * 2.3));
    P.rect(x, base - h, 0.5, h + 2, c);
    if (edge) P.rect(x, base - h, 0.5, 0.5, edge);
  }
}
// Leafy tree: shaded trunk, canopy from dark, mid and lit clusters.
function tree(P, x, base, h, [dark, mid, light], rng, trunk = '#5a3a22') {
  P.rect(x - 1.5, base - h * 0.5, 3, h * 0.5, trunk);
  P.rect(x + 0.5, base - h * 0.5, 1, h * 0.5, shadeHex(trunk, -0.3));
  P.ellipse(x, base, h * 0.24, 1, 'rgba(0,0,0,0.2)');
  const blobs = Array.from({ length: 9 }, () => [x + (rng() - 0.5) * h * 0.55, base - h * 0.62 - (rng() - 0.3) * h * 0.32]);
  for (const [bx, by] of blobs) P.ellipse(bx + 1, by + 1.2, h * 0.24, h * 0.2, dark);
  for (const [bx, by] of blobs) P.ellipse(bx, by, h * 0.21, h * 0.17, mid);
  for (const [bx, by] of blobs) if (by < base - h * 0.6) P.ellipse(bx - h * 0.06, by - h * 0.06, h * 0.1, h * 0.07, light);
}
// A low mass of bushes / tree crowns along a line (hillsides, hedges).
function bushes(P, x0, x1, y, size, [dark, mid, light], rng, density = 2.2) {
  const list = [];
  for (let x = x0; x < x1; x += size / density) list.push([x + (rng() - 0.5) * size * 0.5, y - rng() * size * 0.6, size * (0.6 + rng() * 0.5)]);
  for (const [bx, by, s] of list) P.ellipse(bx + 0.8, by + 1, s * 0.62, s * 0.5, dark);
  for (const [bx, by, s] of list) P.ellipse(bx, by, s * 0.55, s * 0.42, mid);
  for (const [bx, by, s] of list) P.ellipse(bx - s * 0.18, by - s * 0.16, s * 0.26, s * 0.18, light);
}
function palm(P, x, base, h, lean, rng) {
  for (let y = 0; y < h; y += 1) {
    const px = x + lean * (y * y) / (h * 2.6);
    P.rect(px, base - y, 2.5, 1, y % 3 ? '#8a5a32' : '#6a4422');
    P.rect(px + 1.8, base - y, 0.7, 1, '#5a3a1e');
  }
  const tx = x + lean * h / 2.6 + 1.2, ty = base - h;
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (k / 8) * 1.2 + Math.PI * 0.9 + (rng() - 0.5) * 0.2;
    const len = 13 + rng() * 5, ex = tx + Math.cos(a) * len, ey = ty - Math.sin(a) * len * 0.45 + 6;
    const mx = (tx + ex) / 2, my = Math.min(ty, ey) - 3;
    P.poly([[tx, ty], [mx, my - 1.5], [ex, ey], [mx, my + 2]], k % 2 ? '#1f7a34' : '#2e9a3a');
    P.poly([[tx, ty], [mx, my - 1.5], [ex, ey], [mx, my]], k % 2 ? '#3cb848' : '#58cc58');
  }
  P.ellipse(tx, ty + 1, 2, 1.5, '#6a4a22');
}
function bird(P, x, y, c = '#3a3a4a') {
  P.rect(x - 2, y, 1, 0.5, c); P.rect(x - 1, y + 0.5, 1, 0.5, c); P.rect(x, y, 0.5, 0.5, c); P.rect(x + 0.5, y + 0.5, 1, 0.5, c); P.rect(x + 1.5, y, 1, 0.5, c);
}
// A painter that draws everything scaled by k around (ox, oy): lets a landmark be
// enlarged without rewriting its coordinates.
function zoom(P, ox, oy, k) {
  const X = (x) => ox + (x - ox) * k, Y = (y) => oy + (y - oy) * k;
  return {
    rect: (x, y, w, h, c) => P.rect(X(x), Y(y), w * k, h * k, c),
    px: (x, y, c) => P.rect(X(x), Y(y), k, k, c),
    ellipse: (cx, cy, rx, ry, c) => P.ellipse(X(cx), Y(cy), rx * k, ry * k, c),
    poly: (pts, c) => P.poly(pts.map(([x, y]) => [X(x), Y(y)]), c),
    box: (x, y, w, h, c, o) => P.box(X(x), Y(y), w * k, h * k, c, o),
    gradient: (x, y, w, h, st, l) => P.gradient(X(x), Y(y), w * k, h * k, st, l),
  };
}
// An oval filled with a vertical colour ramp (a lake reflecting the sky).
function ovalGradient(P, cx, cy, rx, ry, stops) {
  for (let y = cy - ry; y < cy + ry; y += 0.5) {
    const t = (y - cy + ry) / (2 * ry), half = rx * Math.sqrt(Math.max(0, 1 - ((y + 0.25 - cy) / ry) ** 2));
    const f = t * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(f));
    P.rect(cx - half, y, half * 2, 0.5, mixHex(stops[k], stops[k + 1], f - k));
  }
}
function windows(P, x, y, w, h, c, rng, lit = 0.6, step = 3) {
  for (let wy = y; wy < y + h - 1; wy += step) for (let wx = x; wx < x + w - 1; wx += step) if (rng() < lit) P.rect(wx, wy, 1.5, 1.5, c);
}
function lantern(P, x, y, s = 1) {
  P.ellipse(x, y, 2.6 * s, 3.2 * s, '#e8342a');
  P.ellipse(x - 0.6 * s, y - 0.8 * s, 1.2 * s, 1.6 * s, '#ff7a5a');
  P.rect(x - 1.6 * s, y - 3.6 * s, 3.2 * s, 0.8 * s, '#2a1a14'); P.rect(x - 1.6 * s, y + 2.8 * s, 3.2 * s, 0.8 * s, '#2a1a14');
}
function fence(P, W, y, c, gap = 6) {
  P.rect(0, y - 3, W, 1, c); P.rect(0, y - 1.5, W, 0.5, shadeHex(c, -0.25));
  for (let x = 1; x < W; x += gap) { P.rect(x, y - 5, 1.5, 5, c); P.rect(x + 1, y - 5, 0.5, 5, shadeHex(c, -0.3)); }
}
// White ship / terrace balustrade: top rail at y, h tall, turned balusters.
function balustrade(P, x0, x1, y, h, c = '#f6f4ee', step = 4) {
  const sh = shadeHex(c, -0.3), lt = shadeHex(c, 0.2);
  P.rect(x0, y + h - 1, x1 - x0, 1, shadeHex(c, -0.12));
  for (let x = x0 + 1.5; x < x1 - 1; x += step) {
    P.rect(x, y + 1, 1.5, h - 1.5, c); P.rect(x + 1, y + 1, 0.5, h - 1.5, sh);
    P.rect(x - 0.25, y + h * 0.55, 2, 1, c); P.rect(x + 1.25, y + h * 0.55, 0.5, 1, sh);
  }
  P.rect(x0, y, x1 - x0, 1.5, c); P.rect(x0, y, x1 - x0, 0.5, lt); P.rect(x0, y + 1.5, x1 - x0, 0.5, sh);
}
// A cylinder (round tower / drum) shaded across its width, lit from the left.
function drum(P, cx, top, w, h, c) {
  for (let x = -w / 2; x < w / 2; x += 0.5) {
    const k = x / (w / 2), lum = 0.22 * (1 - Math.abs(k + 0.35) * 1.4) - (k > 0.5 ? (k - 0.5) * 0.5 : 0);
    P.rect(cx + x, top, 0.5, h, shadeHex(c, lum));
  }
}
// Bitmap glyph: rows of '#'/'.' drawn at s art px per dot (kanji / kana signs).
function glyph(P, rows, x, y, s, c) {
  rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) if (r[i] === '#') P.rect(x + i * s, y + j * s, s, s, c); });
}
const KANJI = {
  fire: ['....#....', '....#....', '.#..#..#.', '.#..#.#..', '....#....', '...#.#...', '..#...#..', '.#.....#.', '#.......#'],
  abura: ['#..#....', '.#.#....', '...######', '##.#.#.#', '.#.######', '.#.#.#.#', '#..######'],
  ya: ['#######', '#.....#', '#######', '#......', '#######', '#..#...', '#.#.#.#', '#######'],
  yu: ['.#..###.', '.#.#.#.#', '.##..#.#', '.#..##.#', '.#.#.###', '...###..', '..##....'],
};
// Japanese cedar: a dark layered cone.
function cedar(P, x, base, h, c, lit) {
  P.rect(x - 0.75, base - h * 0.25, 1.5, h * 0.25, '#2a1a1a');
  for (let k = 0; k < 6; k++) {
    const t = k / 6, y = base - h * 0.18 - t * h * 0.82, w = (1 - t) * h * 0.22 + 1.5;
    P.poly([[x - w, y], [x, y - h * 0.22], [x + w, y]], c);
    if (lit) P.poly([[x - w, y], [x, y - h * 0.22], [x - w * 0.3, y]], lit);
  }
}
// Japanese black pine: twisting trunk with flat, layered pads.
function pine(P, x, base, h, rng, [dark, mid, light] = ['#1e5a3a', '#2e7a4a', '#5aa868']) {
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([x + Math.sin(t * 3.2) * h * 0.12 - t * h * 0.15, base - t * h * 0.85]); }
  for (let i = 0; i < 10; i++) { const [ax, ay] = pts[i], w = 3.2 - i * 0.2; P.rect(ax - w / 2, ay - h * 0.085, w, h * 0.09, '#5a3a2a'); P.rect(ax + w / 2 - 0.8, ay - h * 0.085, 0.8, h * 0.09, '#3a2418'); }
  const pads = [[0.35, 0.55, 0.32], [0.55, -0.35, 0.28], [0.72, 0.3, 0.3], [0.86, -0.2, 0.25], [0.98, 0.05, 0.2], [0.45, 0.05, 0.22]];
  for (const [t, dx, s] of pads) {
    const px = x - t * h * 0.15 + dx * h * 0.5, py = base - t * h * 0.85;
    P.rect(Math.min(px, x - t * h * 0.15), py, Math.abs(px - (x - t * h * 0.15)), 1.2, '#5a3a2a');
    P.ellipse(px + 0.8, py + 1, h * s * 0.55, h * s * 0.2, dark);
    P.ellipse(px, py, h * s * 0.52, h * s * 0.17, mid);
    for (let k = 0; k < 5; k++) P.ellipse(px - h * s * 0.3 + k * h * s * 0.15, py - h * s * 0.08, h * s * 0.1, h * s * 0.06, light);
  }
}
// Painted wisteria canopy: hundreds of small hanging racemes, lit from above.
function wisteria(P, cx, cy, rx, ry, rng, droop = 8, n = 0) {
  const ramp = ['#4a2a7a', '#6a3aa8', '#8a52c8', '#a874e0', '#c8a0f0', '#ecd8ff'];
  const count = n || Math.round(rx * ry * 0.9);
  const list = [];
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng());
    const x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
    const edge = Math.max(0, (y - cy) / ry);
    list.push([x, y, 2.5 + rng() * 3 + edge * droop * rng()]);
  }
  list.sort((p, q) => p[1] - q[1]);
  for (const [x, y, L] of list) {
    const lit = 1 - (y - (cy - ry)) / (2 * ry); // 1 at the top of the canopy
    for (let k = 0; k < L; k += 0.5) {
      const t = k / L, w = 1.6 * (1 - t * 0.75);
      const ci = Math.max(0, Math.min(5, Math.round(1 + lit * 3.2 - t * 1.6 + (rng() - 0.5) * 0.8)));
      P.rect(x - w / 2, y + k, w, 0.5, ramp[ci]);
    }
  }
}
// Steam / smoke puffs.
function puffs(P, x, y, w, h, n, rng, c0, c1) {
  for (let i = 0; i < n; i++) { const px = x + rng() * w, py = y + rng() * h, r = 3 + rng() * 6; P.ellipse(px + 1, py + 1, r, r * 0.75, c1); P.ellipse(px, py, r * 0.9, r * 0.65, c0); }
}
// A gently draped cable between two points.
function cable(P, x0, y0, x1, y1, sag, c) {
  for (let x = x0; x <= x1; x += 0.5) { const t = (x - x0) / (x1 - x0); P.rect(x, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * sag, 0.5, 0.5, c); }
}
// A thin straight line (rigging, cables) drawn with half-pixel dots.
function line(P, x0, y0, x1, y1, c, w = 0.5) {
  const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2);
  for (let i = 0; i <= n; i++) P.rect(x0 + (x1 - x0) * (i / n), y0 + (y1 - y0) * (i / n), w, w, c);
}

// ---------- landmark painters ----------
// The Thousand Sunny's figurehead: a smiling sun-lion with a petal mane.
function sunnyLion(P, x, y, r) {
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.1, R = r * 1.62;
    const tip = [x + Math.cos(a) * R, y + Math.sin(a) * R];
    P.poly([[x + Math.cos(a - 0.26) * r * 0.9, y + Math.sin(a - 0.26) * r * 0.9], [tip[0] + 1, tip[1] + 1], [x + Math.cos(a + 0.26) * r * 0.9, y + Math.sin(a + 0.26) * r * 0.9]], '#b8541e');
    P.poly([[x + Math.cos(a - 0.24) * r * 0.9, y + Math.sin(a - 0.24) * r * 0.9], tip, [x + Math.cos(a + 0.24) * r * 0.9, y + Math.sin(a + 0.24) * r * 0.9]], i % 2 ? '#ea7a24' : '#f89a34');
    P.poly([[x + Math.cos(a - 0.1) * r * 0.95, y + Math.sin(a - 0.1) * r * 0.95], [x + Math.cos(a) * R * 0.88, y + Math.sin(a) * R * 0.88], [x + Math.cos(a + 0.08) * r * 0.95, y + Math.sin(a + 0.08) * r * 0.95]], '#ffc060');
  }
  P.ellipse(x + 1, y + 1.2, r, r, '#c8862a');
  P.ellipse(x, y, r, r, '#ffd23f');
  P.ellipse(x - r * 0.25, y - r * 0.3, r * 0.6, r * 0.5, '#ffe47a');
  P.ellipse(x, y + r * 0.42, r * 0.5, r * 0.32, '#fff0b8');                               // muzzle
  P.ellipse(x - r * 0.38, y - r * 0.12, r * 0.13, r * 0.18, '#1a1a24'); P.ellipse(x + r * 0.38, y - r * 0.12, r * 0.13, r * 0.18, '#1a1a24');
  P.px(x - r * 0.42, y - r * 0.22, '#ffffff'); P.px(x + r * 0.34, y - r * 0.22, '#ffffff');
  P.ellipse(x, y + r * 0.18, r * 0.2, r * 0.13, '#7a3a1a');                               // nose
  P.rect(x - 0.25, y + r * 0.28, 0.5, r * 0.22, '#7a3a1a');
  for (let i = -1; i <= 1; i += 0.1) P.rect(x + i * r * 0.32, y + r * 0.5 + (1 - i * i) * r * 0.12, 0.5, 0.5, '#7a3a1a'); // smile
  for (const s of [-1, 1]) for (const k of [0, 1]) P.rect(x + s * r * (0.2 + k * 0.12), y + r * 0.36 + k * 0.6, 0.5, 0.5, '#a8702a');
}
// The Straw Hat jolly roger as painted on the Sunny's sail (black on canvas).
function strawHatRoger(P, x, y, s, ink, bg) {
  for (const d of [-1, 1]) {
    P.poly([[x - 12 * s * d, y + 10 * s], [x - 9.5 * s * d, y + 12.5 * s], [x + 12 * s * d, y - 6 * s], [x + 9.5 * s * d, y - 8.5 * s]], ink);
    for (const [ex, ey] of [[x - 12 * s * d, y + 11.5 * s], [x + 11.5 * s * d, y - 7.5 * s]]) { P.ellipse(ex - 1.4 * s, ey, 1.8 * s, 1.8 * s, ink); P.ellipse(ex + 1.4 * s, ey + 1.2 * s * d, 1.8 * s, 1.8 * s, ink); }
  }
  P.ellipse(x, y, 9 * s, 8.5 * s, ink);
  P.rect(x - 5.5 * s, y + 4 * s, 11 * s, 5 * s, ink);
  P.ellipse(x - 3.4 * s, y + 0.8 * s, 2.3 * s, 2.6 * s, bg); P.ellipse(x + 3.4 * s, y + 0.8 * s, 2.3 * s, 2.6 * s, bg);
  P.poly([[x, y + 3.5 * s], [x - 1.2 * s, y + 5.2 * s], [x + 1.2 * s, y + 5.2 * s]], bg);
  for (let i = -2; i <= 2; i++) P.rect(x + i * 2 * s - 0.5 * s, y + 6.5 * s, 1 * s, 1.8 * s, bg);
  // the straw hat
  P.ellipse(x, y - 5 * s, 14.5 * s, 2.8 * s, '#c89a2a');
  P.ellipse(x, y - 5.4 * s, 14 * s, 2.4 * s, '#f2cc4a');
  P.ellipse(x, y - 8.5 * s, 8 * s, 4.8 * s, '#f2cc4a');
  P.rect(x - 8 * s, y - 8 * s, 16 * s, 2.2 * s, '#d8343c'); P.rect(x - 8 * s, y - 6 * s, 16 * s, 0.5 * s, '#9a1e28');
  P.ellipse(x - 2.5 * s, y - 11 * s, 3 * s, 1.2 * s, '#ffe48a');
  for (let i = -12; i <= 12; i += 3) P.rect(x + i * s, y - 5 * s, 1.5 * s, 0.5 * s, '#d8aa36');
}
// A red/white striped arch door frame (the Sunny's cabin doors).
function stripedDoor(P, cx, base, r, h) {
  const top = base - h, RED = '#d84a5e', WH = '#f8f4ee';
  for (let a = Math.PI; a <= 2 * Math.PI + 0.001; a += 0.012) {
    const seg = Math.floor(((a - Math.PI) / Math.PI) * 7 + 0.001);
    for (let rr = r - 3; rr < r; rr += 0.5) P.rect(cx + Math.cos(a) * rr, top + Math.sin(a) * rr, 0.5, 0.5, seg % 2 ? WH : RED);
  }
  for (let y = top, k = 0; y < base; y += 3, k++) { const c = k % 2 ? RED : WH, hh = Math.min(3, base - y); P.rect(cx - r, y, 3, hh, c); P.rect(cx + r - 3, y, 3, hh, c); }
  const dr = r - 3;
  P.ellipse(cx, top, dr, dr, '#c8843e'); P.rect(cx - dr, top, dr * 2, h, '#c8843e');
  for (let x = cx - dr + 2.5; x < cx + dr; x += 2.5) P.rect(x, top - dr * 0.8, 0.5, h + dr * 0.8, '#9a5e2a');
  P.rect(cx - dr, top - dr, 1, h + dr, '#e8a862');
  P.ellipse(cx, top + 1.5, 2.6, 2.6, '#d8a830'); P.ellipse(cx, top + 1.5, 1.7, 1.7, '#5aa6d8'); P.px(cx - 1, top + 0.5, '#c8eaff');
  P.px(cx + dr - 2, base - h * 0.45, '#ffd23f');
}
function porthole(P, x, y, r) {
  P.ellipse(x + 0.4, y + 0.4, r, r, '#9a7420'); P.ellipse(x, y, r, r, '#e0b438');
  P.ellipse(x, y, r * 0.66, r * 0.66, '#3a7ab8'); P.ellipse(x - r * 0.2, y - r * 0.2, r * 0.3, r * 0.3, '#a8dcff');
}
// A Hokage Rock face carved into the cliff, by who it portrays.
function hokageFace(P, x, y, r, who) {
  const S = '#cdb088', L = '#e8d2a8', D = '#977a5a', DD = '#6e5640';
  const hair = (pts, c = S) => P.poly(pts.map(([a, b]) => [x + a * r, y + b * r]), c);
  // hair / headgear masses behind the face
  if (who === 'hashirama' || who === 'tsunade') {
    hair([[-1.05, -0.4], [-0.8, -1.05], [0, -1.25], [0.8, -1.05], [1.05, -0.4], [1.05, 1.15], [0.62, 1.15], [0.6, -0.2], [-0.6, -0.2], [-0.62, 1.15], [-1.05, 1.15]], D);
    hair([[-1, -0.4], [-0.78, -1], [0, -1.2], [0.6, -1.05], [0.6, -0.2], [-0.6, -0.2], [-0.62, 1.1], [-1, 1.1]], S);
  }
  if (who === 'minato') {
    hair([[-1.1, 0.5], [-1.3, -0.3], [-1.05, -0.5], [-1.25, -1.0], [-0.7, -0.9], [-0.6, -1.5], [-0.15, -1.05], [0.15, -1.6], [0.4, -1.05], [0.85, -1.45], [0.85, -0.85], [1.3, -0.9], [1.05, -0.4], [1.3, 0.1], [0.9, 0.3], [0.9, -0.3], [-0.9, -0.3], [-0.9, 0.3]], D);
    hair([[-1.05, 0.4], [-1.22, -0.3], [-1.0, -0.5], [-1.18, -0.95], [-0.68, -0.85], [-0.58, -1.42], [-0.15, -1.0], [0.12, -1.5], [0.36, -1.0], [0.6, -1.1], [0.5, -0.3], [-0.9, -0.3]], S);
  }
  if (who === 'tobirama' || who === 'hiruzen') {
    hair([[-0.85, -0.5], [-0.95, -0.95], [-0.6, -0.95], [-0.55, -1.3], [-0.2, -1.05], [0.05, -1.35], [0.3, -1.05], [0.62, -1.25], [0.62, -0.95], [0.95, -0.95], [0.85, -0.5]], D);
    hair([[-0.85, -0.5], [-0.92, -0.92], [-0.58, -0.9], [-0.52, -1.24], [-0.2, -1.0], [0.04, -1.28], [0.26, -1.0], [0.4, -0.7], [0.3, -0.5]], S);
  }
  // the face
  P.ellipse(x + 1.4, y + 1.4, r * 0.8, r, DD);
  P.ellipse(x, y, r * 0.76, r * 0.98, S);
  P.poly([[x - r * 0.72, y + r * 0.1], [x + r * 0.72, y + r * 0.1], [x + r * 0.32, y + r * 1.08], [x - r * 0.32, y + r * 1.08]], S);
  P.poly([[x + r * 0.35, y - r * 0.6], [x + r * 0.76, y - r * 0.2], [x + r * 0.72, y + r * 0.1], [x + r * 0.32, y + r * 1.08], [x + r * 0.1, y + r * 1.08], [x + r * 0.42, y + r * 0.3]], D);
  P.ellipse(x - r * 0.28, y - r * 0.38, r * 0.36, r * 0.32, L);
  P.rect(x - r * 0.6, y - r * 0.12, r * 0.5, r * 0.12, DD); P.rect(x + r * 0.1, y - r * 0.12, r * 0.5, r * 0.12, DD); // brows
  P.rect(x - r * 0.52, y + r * 0.04, r * 0.34, r * 0.1, DD); P.rect(x + r * 0.18, y + r * 0.04, r * 0.34, r * 0.1, DD); // eyes
  P.rect(x - r * 0.5, y + r * 0.15, r * 0.3, r * 0.06, L); P.rect(x + r * 0.2, y + r * 0.15, r * 0.3, r * 0.06, L);
  P.poly([[x - r * 0.04, y + r * 0.05], [x + r * 0.14, y + r * 0.48], [x - r * 0.12, y + r * 0.5]], D);              // nose
  P.rect(x - r * 0.12, y + r * 0.05, r * 0.06, r * 0.4, L);
  P.rect(x - r * 0.28, y + r * 0.7, r * 0.56, r * 0.08, DD); P.rect(x - r * 0.2, y + r * 0.8, r * 0.4, r * 0.05, L);   // mouth
  // what tells them apart
  if (who === 'hashirama' || who === 'tobirama' || who === 'hiruzen') {
    P.rect(x - r * 0.78, y - r * 0.6, r * 1.56, r * 0.28, D); P.rect(x - r * 0.78, y - r * 0.62, r * 1.56, r * 0.22, L);
    P.rect(x - r * 0.32, y - r * 0.64, r * 0.64, r * 0.28, S); P.rect(x - r * 0.32, y - r * 0.38, r * 0.64, r * 0.05, DD);
  }
  if (who === 'tobirama') { // face markings: a line under each eye and one on the chin
    for (const s of [-1, 1]) P.rect(x + s * r * 0.36 - r * 0.03, y + r * 0.18, r * 0.07, r * 0.34, DD);
    P.rect(x - r * 0.03, y + r * 0.84, r * 0.07, r * 0.2, DD);
    P.rect(x - r * 0.95, y - r * 0.6, r * 0.2, r * 0.75, D); P.rect(x + r * 0.75, y - r * 0.6, r * 0.2, r * 0.75, DD); // armoured flaps
  }
  if (who === 'hiruzen') { // the oldest: wrinkles and a little goatee
    for (const s of [-1, 1]) { P.rect(x + s * r * 0.45 - r * 0.03, y + r * 0.3, r * 0.06, r * 0.35, D); P.rect(x + s * r * 0.3 - r * 0.15, y - r * 0.24, r * 0.3, r * 0.04, D); }
    P.poly([[x - r * 0.14, y + r * 0.92], [x + r * 0.14, y + r * 0.92], [x, y + r * 1.25]], D);
  }
  if (who === 'minato') for (const s of [-1, 1]) hair([[s * 0.55, -0.35], [s * 0.95, -0.3], [s * 0.9, 0.55], [s * 0.7, 0.3]], s < 0 ? S : D); // long bangs
  if (who === 'hashirama') for (const s of [-1, 1]) hair([[s * 0.1, -0.35], [s * 0.78, -0.4], [s * 0.82, 0.9], [s * 0.66, 0.9], [s * 0.6, -0.1]], s < 0 ? S : D);
  if (who === 'tsunade') {
    hair([[0, -1.0], [-0.72, -0.5], [-0.78, 0.6], [-0.62, 0.2], [-0.55, -0.25], [-0.1, -0.55]], S);
    hair([[0, -1.0], [0.72, -0.5], [0.8, 0.6], [0.62, 0.2], [0.55, -0.25], [0.1, -0.55]], D);
    P.poly([[x, y - r * 0.45], [x + r * 0.06, y - r * 0.38], [x, y - r * 0.3], [x - r * 0.06, y - r * 0.38]], DD); // the seal on her brow
  }
  for (let i = 0; i < 4; i++) P.rect(x - r * 0.5 + i * r * 0.33, y + r * 1.05, 0.5, r * (0.4 + (i % 2) * 0.5), D);   // weathering streaks
}
// Eva Unit-01 standing, h art px tall, feet at (x, base). Coordinates are in % of its
// height: b = height above the feet, a = offset from the centre line.
function unit01(P, x, base, h) {
  const u = h / 100;
  const PU = '#6c40b4', PD = '#48287e', PL = '#9070d8', G = '#86ec4e', GD = '#3a9a30', OR = '#ff9a3a', RIM = '#ffb47a', K = '#1a1622';
  const Q = (pts, c) => P.poly(pts.map(([a, b]) => [x + a * u, base - b * u]), c);
  const R = (a, b, w, hh, c) => P.rect(x + a * u, base - b * u, w * u, hh * u, c);
  // umbilical cable sagging away behind
  for (let t = 0; t <= 1; t += 0.004) P.rect(x + (4 + t * 46) * u, base - (66 - 66 * Math.pow(t, 0.6) + Math.sin(t * Math.PI) * 4) * u, 1, 1, K);
  // legs: long and thin, green knee guards, heavy feet
  for (const s of [-1, 1]) {
    const c = s < 0 ? PU : PD, o = s < 0 ? -1 : 1;
    Q([[o * 1.6, 50], [o * 9.4, 50], [o * 8.2, 28], [o * 2.6, 28]], c);
    Q([[o * 2.4, 27], [o * 8.0, 27], [o * 7.2, 4], [o * 3.0, 4]], c);
    Q([[o * 1.8, 30], [o * 8.6, 30], [o * 8.2, 25], [o * 2.2, 25]], G);
    Q([[o * 3.4, 29.5], [o * 6, 29.5], [o * 5.8, 27], [o * 3.6, 27]], '#c8ff9a');
    Q([[o * 1.6, 5], [o * 8.6, 5], [o * 10.2, 0], [o * 0.6, 0]], PD);
    if (s < 0) { R(-8.6, 48, 0.9, 18, PL); R(-7.4, 24, 0.8, 18, PL); }
  }
  // hips and the narrow, ribbed waist
  Q([[-10.5, 55], [10.5, 55], [9.6, 48], [-9.6, 48]], PD);
  Q([[-3.4, 55], [3.4, 55], [2.2, 45], [-2.2, 45]], PU);
  Q([[-7, 64], [7, 64], [6, 55], [-6, 55]], PU);
  for (const b of [57, 60, 63]) R(-6.4, b, 12.8, 0.7, PD);
  R(-1.2, 64, 2.4, 9, OR);
  // chest with its green plates
  Q([[-12, 79], [12, 79], [8, 64], [-8, 64]], PU);
  Q([[-9, 77], [-1.4, 77], [-1.4, 69], [-6.6, 68]], G); Q([[9, 77], [1.4, 77], [1.4, 69], [6.6, 68]], GD);
  Q([[0.6, 77], [9, 77], [8, 64], [0.6, 64]], 'rgba(30,10,60,0.25)');
  // neck, head, green jaw, the horn
  R(-2.2, 83, 4.4, 4.5, G);
  Q([[-4, 93], [3.6, 93], [4.4, 87], [2.6, 82.5], [-3, 82.5], [-4.4, 87]], PU);
  Q([[-1, 88], [4.6, 88], [4.2, 84.5], [2.4, 82], [-1.4, 82.5]], G);
  R(-3.6, 89.5, 2.6, 1.1, '#fff07a'); R(0.8, 89.5, 3.2, 1.1, '#fff07a');
  Q([[-1.4, 93], [1.0, 93], [1.0, 100], [0.2, 101]], PL);
  // shoulder pylons rising level with the head, arms hanging long beneath them
  for (const s of [-1, 1]) {
    const c = s < 0 ? PU : PD, o = s < 0 ? -1 : 1;
    Q([[o * 10.5, 94], [o * 19.5, 92], [o * 20.5, 72], [o * 10.5, 71]], c);
    Q([[o * 10.5, 94], [o * 19.5, 92], [o * 19.5, 90], [o * 10.5, 92]], G);
    R(s < 0 ? -12.5 : 11, 88, 1.5, 14, s < 0 ? GD : '#2a7a24');
    Q([[o * 12, 72], [o * 17, 72], [o * 16.6, 52], [o * 12.6, 52]], c);
    Q([[o * 12.2, 53], [o * 16.8, 53], [o * 16.6, 49], [o * 12.4, 49]], G);
    Q([[o * 12.5, 49], [o * 16.8, 49], [o * 16.4, 36], [o * 12.8, 36]], c);
    Q([[o * 12.2, 37], [o * 17.2, 37], [o * 16.6, 30], [o * 13.4, 29], [o * 12.4, 31]], PD);
    if (s < 0) R(-16.6, 70, 0.9, 32, PL);
  }
  // the sunset catching its left edges
  R(-20.5, 92, 0.7, 20, RIM); R(-17, 72, 0.6, 36, RIM); R(-12, 79, 0.6, 14, RIM); R(-9.4, 50, 0.6, 22, RIM); R(-8, 27, 0.6, 22, RIM); R(-4.4, 93, 0.6, 6, RIM);
}

// ---------- the worlds ----------
export const WORLDS = {
  // Thousand Sunny (One Piece): the lawn deck seen from the port side. Aft: the cream cabin
  // with its red/white striped arched doors and gold portholes, the curved stair up to the
  // upper deck and Nami's mikan trees; centre: the main mast with the round crow's nest
  // (observation room) and the sail with the Straw Hat jolly roger; fore: the raised bow
  // deck, the swing and the Sunny-go lion figurehead.
  thousandSunny(P, W, H, F, rng) {
    sky(P, W, F, '#2a86ec', '#cdeeff');
    sun(P, W * 0.9, 14, 7);
    for (const [x, y, s] of [[W * 0.2, 12, 1], [W * 0.68, 8, 0.8], [W * 0.97, 32, 0.6]]) cloud(P, x, y, s);
    const hz = F * 0.64;
    cloudBank(P, W, hz - 2, rng, '#ffffff', '#b8cce8', 8);
    for (const [x, w, h] of [[W * 0.56, 30, 5], [W * 0.92, 18, 3]]) { P.ellipse(x, hz, w, h, '#7aaed0'); P.ellipse(x - w * 0.2, hz - h * 0.3, w * 0.5, h * 0.5, '#8ec0e0'); }
    sea(P, W, hz, F, '#1e6ec8', '#58b2f0', rng);
    const CREAM = '#f3e7c8', RAIL = '#f6f4ee';
    // the bulwark railing running behind the lawn
    P.rect(0, F - 3, W, 3, '#e8dcc0');
    balustrade(P, 0, W, F - 12, 10, RAIL, 4);
    // the main mast, its round crow's nest and the sail
    const mx = W * 0.47, sy = 22, sb = F - 34;
    for (const s of [-1, 1]) for (const k of [0, 1, 2]) line(P, mx + s * (3 + k * 2), 18, mx + s * (64 + k * 10), F - 12, 'rgba(70,46,30,0.55)');
    for (const s of [-1, 1]) for (let t = 0.12; t < 1; t += 0.07) { const y = 18 + (F - 30) * t; line(P, mx + s * (3 + 61 * t), y, mx + s * (7 + 81 * t), y, 'rgba(70,46,30,0.45)'); }
    P.rect(mx - 5, 0, 10, F - 2, '#9a6436'); P.rect(mx - 5, 0, 2, F - 2, '#c08a52'); P.rect(mx + 2.5, 0, 2.5, F - 2, '#6a4022');
    for (let y = 4; y < F - 4; y += 7) P.rect(mx - 2 + ((y * 7) % 5), y, 0.5, 3, '#7a4a28');
    P.rect(mx - 6, F - 30, 12, 5, '#34343e'); P.rect(mx - 6, F - 30, 12, 1, '#5a5a66');
    for (let k = -4; k <= 4; k += 2.6) P.ellipse(mx + k, F - 27.5, 0.8, 0.8, '#c8a83a');
    P.rect(mx - 12, F - 18, 24, 2.5, '#7a4a28'); P.rect(mx - 12, F - 18, 24, 0.5, '#b07a48');
    // crow's nest: the round observation room (domed, ringed with windows) atop the mast
    P.rect(mx - 1, 0, 2, 3, '#6a4022'); P.rect(mx + 1, 0, 8, 4, '#1a1a24'); P.rect(mx + 4, 1, 2.5, 2, '#f4f0e8');
    P.ellipse(mx, 6.5, 20, 4.5, '#e8dcc4'); P.ellipse(mx - 4, 5.5, 12, 2.5, '#fffaf0');
    P.rect(mx - 22, 6.5, 44, 10, '#f1e9d8'); P.rect(mx + 12, 6.5, 10, 10, '#d6ccb8'); P.rect(mx - 22, 6.5, 3, 10, '#ffffff');
    for (let x = mx - 18; x < mx + 18; x += 6) { P.rect(x, 8.5, 3.5, 5, '#3a7ab8'); P.rect(x, 8.5, 1.5, 2, '#a8dcff'); }
    P.rect(mx - 23, 6, 46, 1, '#c8463a');
    P.ellipse(mx, 17, 24, 3.5, '#8a5a32'); P.ellipse(mx, 16.5, 23, 2.6, '#b07a48'); P.rect(mx - 24, 16, 48, 1, '#6a4022');
    // the yard and the billowing sail
    P.rect(mx - 58, sy - 2.5, 116, 2.5, '#8a5a32'); P.rect(mx - 58, sy - 2.5, 116, 0.5, '#c08a52');
    for (let x = mx - 54; x < mx + 54; x += 0.5) {
      const t = (x - mx) / 54, yb = sb + 5 * (1 - t * t);
      const shade = 0.12 + 0.4 * Math.max(0, t) * Math.max(0, t) + (t < -0.8 ? 0.15 : 0);
      P.rect(x, sy, 0.5, yb - sy, mixHex('#fffcf2', '#cfc2a8', shade));
      P.rect(x, yb - 1.5, 0.5, 1.5, mixHex('#e8dcc4', '#b8a88a', shade));
    }
    for (let x = mx - 42; x < mx + 54; x += 12) { const t = (x - mx) / 54; P.rect(x, sy, 0.5, sb + 5 * (1 - t * t) - sy, 'rgba(160,140,110,0.35)'); }
    strawHatRoger(P, mx, sy + (sb - sy) * 0.55, 1.5, '#1a1a24', '#f6f0e2');
    // aft: the cream cabin, doors and portholes, upper deck with the mikan grove
    const ax = W * 0.27, ud = F - 40;
    P.rect(0, ud - 22, 74, 22, CREAM); P.rect(70, ud - 22, 4, 22, shadeHex(CREAM, -0.2));
    P.ellipse(37, ud - 22, 40, 4, '#c8463a'); P.rect(-3, ud - 22, 80, 2, '#a8362a');
    for (const x of [14, 34, 54]) porthole(P, x, ud - 11, 3.2);
    for (const [tx, s] of [[94, 1], [132, 0.9]]) {
      tree(P, tx, ud - 6, 30 * s, ['#2a6a2e', '#3c8a3a', '#6ac052'], rng);
      for (let i = 0; i < 10; i++) { const ox = tx + (rng() - 0.5) * 18 * s, oy = ud - 6 - 14 * s - rng() * 12 * s; P.ellipse(ox, oy, 1.4, 1.4, '#ff9a1f'); P.px(ox - 0.5, oy - 0.5, '#ffd08a'); }
      P.rect(tx - 5, ud - 8, 10, 4, '#a86a3a'); P.rect(tx - 5, ud - 8, 10, 1, '#d09a5a');
    }
    balustrade(P, 0, ax + 2, ud - 10, 10, RAIL, 4);
    P.rect(0, ud, ax, F - ud, CREAM); P.rect(ax - 3, ud, 3, F - ud, shadeHex(CREAM, -0.18));
    P.rect(-1, ud - 1, ax + 3, 3, '#e0d2b2'); P.rect(-1, ud - 1, ax + 3, 0.5, '#ffffff'); P.rect(0, ud + 2, ax, 1.5, shadeHex(CREAM, -0.1));
    P.rect(0, F - 4, ax, 4, '#d8c6a0');
    stripedDoor(P, 30, F, 11, 16); stripedDoor(P, 118, F, 11, 16);
    for (const x of [62, 86]) porthole(P, x, F - 22, 3.4);
    // the curved stair from the lawn up to the upper deck
    const n = 12;
    P.poly([[ax, ud], [ax + 4, ud], [ax + 36, F], [ax, F]], shadeHex(CREAM, -0.08));
    for (let i = 0; i < n; i++) {
      const t = i / n, x = ax + 32 - t * 30 - t * t * 2, y = F - (i + 1) * ((F - ud) / n);
      P.rect(x - 2, y, 12, (F - ud) / n, '#e8c878'); P.rect(x - 2, y, 12, 0.5, '#fff0b0'); P.rect(x - 2, y + (F - ud) / n - 0.5, 12, 0.5, '#b8944a');
    }
    for (let i = 0; i <= n; i += 1.5) { const t = i / n, x = ax + 41 - t * 30, y = F - 9 - t * (F - ud); P.rect(x, y, 1.2, 9, RAIL); P.rect(x + 0.8, y, 0.4, 9, '#c8c4bc'); }
    for (let t = 0; t <= 1; t += 0.01) P.rect(ax + 41 - t * 30, F - 10 - t * (F - ud), 1.6, 1.4, RAIL);
    // fore: the raised bow deck, the swing and the lion figurehead
    const fx0 = W * 0.8, fd = F - 24;
    P.rect(fx0 + 8, fd - 30, 2.5, 30, '#8a5a32'); P.rect(W * 0.66, fd - 31, fx0 - W * 0.66 + 12, 3, '#8a5a32'); P.rect(W * 0.66, fd - 31, fx0 - W * 0.66 + 12, 0.8, '#c08a52');
    const swx = W * 0.7;
    P.rect(swx - 6, fd - 28, 0.6, 36, '#e0d0b0'); P.rect(swx + 5.4, fd - 28, 0.6, 36, '#e0d0b0');
    P.rect(swx - 7.5, fd + 8, 15, 2.2, '#b0784a'); P.rect(swx - 7.5, fd + 8, 15, 0.6, '#e0a86a');
    sunnyLion(P, W - 26, fd - 30, 16);
    P.rect(W - 31, fd - 14, 10, 14, '#c89a5a');
    P.rect(fx0, fd, W - fx0, F - fd, CREAM); P.rect(fx0, fd, 3, F - fd, '#ffffff'); P.rect(fx0, F - 4, W - fx0, 4, '#d8c6a0');
    P.rect(fx0 - 1, fd - 1, W - fx0 + 2, 3, '#e0d2b2'); P.rect(fx0 - 1, fd - 1, W - fx0 + 2, 0.5, '#ffffff');
    balustrade(P, fx0, W, fd - 10, 10, RAIL, 4);
    porthole(P, fx0 + 30, fd + 9, 3.4); porthole(P, fx0 + 66, fd + 9, 3.4);
    for (let i = 0; i < 8; i++) { const y = F - (i + 1) * 3, x = fx0 - 22 + i * 2.6; P.rect(x, y, 10, 3, '#e8c878'); P.rect(x, y, 10, 0.5, '#fff0b0'); }
    GROUNDS.grass(P, W, H, F, ['#5ccc3a', '#36a02a'], rng, false);
    P.rect(0, F, W, 2, '#9a6436'); P.rect(0, F, W, 0.5, '#d09a5a'); P.rect(0, F + 2, W, 0.5, '#2e7a22');
  },

  // Konohagakure (Naruto, classic era): the Hokage Rock with the five carved faces in order
  // (Hashirama, Tobirama, Hiruzen, Minato, Tsunade), forest on the clifftop, the dense
  // village of red- and green-roofed towers and water tanks, and the round red Hokage
  // building with 火 on its upper drum.
  hiddenLeaf(P, W, H, F, rng) {
    sky(P, W, F, '#3d9ee8', '#dff2ff');
    for (const [x, y, s] of [[W * 0.08, 10, 1], [W * 0.5, 4, 0.6], [W * 0.97, 14, 0.9]]) cloud(P, x, y, s);
    range(P, W, F - 36, 26, 0.013, '#7aa8a8', 1.3, '#a8c8c0');
    P.haze(F - 70, F - 30, W, '#dff2ff', 0.3);
    // Hokage Rock: a sheer cliff with a ragged, wooded crest
    const cl = W * 0.27, cr = W * 0.95, cb = F - 18;
    const tops = []; for (let x = cl - 30; x <= cr + 30; x += 10) tops.push([x, 7 + rng() * 6 + (x < cl ? (cl - x) * 0.9 : 0) + (x > cr ? (x - cr) * 0.9 : 0)]);
    const topAt = (x) => { const i = Math.max(0, Math.min(tops.length - 2, Math.floor((x - tops[0][0]) / 10))), [x0, y0] = tops[i], [, y1] = tops[i + 1]; return y0 + (y1 - y0) * ((x - x0) / 10); };
    const ramp = ['#e2c69c', '#d0b288', '#bc9e78', '#a88a68', '#957858'];
    for (let x = cl - 30; x < cr + 30; x += 0.5) {
      const t0 = topAt(x), streak = Math.sin(x * 0.9) * 0.5 + Math.sin(x * 0.23 + 1) * 0.7;
      for (let y = t0; y < cb; y += 1) {
        const d = (y - t0) / (cb - t0), side = x < cl ? 0.6 : x > cr ? 1.6 : 0;
        P.rect(x, y, 0.5, 1, ramp[Math.max(0, Math.min(4, Math.round(d * 2.2 + streak + side)))]);
      }
    }
    for (let i = 0; i < 70; i++) { const x = cl - 20 + rng() * (cr - cl + 40), y = topAt(x) + 4 + rng() * (cb - 20); P.rect(x, y, 0.5, 3 + rng() * 8, 'rgba(110,86,62,0.45)'); }
    for (let x = cl - 30; x < cr + 30; x += 3) { const y = topAt(x); P.ellipse(x, y - 1, 4, 3, rng() < 0.5 ? '#3a7a3a' : '#4a8e44'); P.ellipse(x - 1, y - 2, 2, 1.2, '#6aae58'); }
    const who = ['hashirama', 'tobirama', 'hiruzen', 'minato', 'tsunade'];
    for (let i = 0; i < 5; i++) hokageFace(P, cl + 30 + i * ((cr - cl - 60) / 4), 40, 17, who[i]);
    // the village: hazy back rows then the front blocks
    for (let x = -3; x < W;) {
      const w = 7 + rng() * 9, h = 18 + rng() * 12;
      P.rect(x, F - h, w, h, '#d8ccb4'); P.rect(x - 0.5, F - h - 1.5, w + 1, 1.5, rng() < 0.6 ? '#b8584a' : '#5a8a6a');
      if (rng() < 0.3) { P.rect(x + 1, F - h - 5, 4, 3.5, '#a0a8b0'); }
      x += w + 1;
    }
    P.haze(F - 34, F - 10, W, '#e8f4ff', 0.3);
    const hx = W * 0.17;
    for (let x = -4; x < W;) {
      const kind = rng(), w = 12 + rng() * 10, h = 12 + rng() * 14;
      if (Math.abs(x + w / 2 - hx) < 36) { x += w + 1; continue; }
      const wall = rng() < 0.5 ? '#efe0bc' : '#e6d2a8';
      if (kind < 0.18) { // round tower with a teal cone roof
        drum(P, x + w * 0.4, F - h - 6, w * 0.8, h + 6, '#e8dcc0');
        P.poly([[x - 1, F - h - 6], [x + w * 0.4, F - h - 16], [x + w * 0.8 + 1, F - h - 6]], '#2a7aa8'); P.poly([[x + w * 0.4, F - h - 16], [x + w * 0.8 + 1, F - h - 6], [x + w * 0.55, F - h - 6]], '#1e5a80');
        for (let y = F - h - 2; y < F - 3; y += 5) P.rect(x + 2, y, w * 0.8 - 4, 1.5, '#4a5a7a');
        x += w * 0.8 + 1; continue;
      }
      P.box(x, F - h, w, h, wall);
      const roof = rng() < 0.6 ? '#c8563a' : '#4a8a5a';
      P.rect(x - 1, F - h - 2.5, w + 2, 2.5, roof); P.rect(x - 1, F - h - 2.5, w + 2, 0.5, shadeHex(roof, 0.3)); P.rect(x - 1, F - h, w + 2, 0.5, shadeHex(roof, -0.45));
      if (rng() < 0.55) { P.box(x + 2, F - h - 8, 5, 5.5, '#9aa3ad'); P.ellipse(x + 4.5, F - h - 8, 2.5, 0.8, '#c0c8d0'); P.rect(x + 3, F - h - 2.5, 0.8, 2.5, '#6a7280'); P.rect(x + 6, F - h - 2.5, 0.8, 2.5, '#6a7280'); }
      for (let wy = F - h + 3; wy < F - 4; wy += 5) for (let wx = x + 2; wx < x + w - 2; wx += 4) P.rect(wx, wy, 2, 2, '#4a5a7a');
      if (rng() < 0.3) { P.rect(x + w - 3, F - h + 2, 2, 7, '#d8343c'); P.rect(x + w - 2.5, F - h + 3, 1, 1, '#f4f0e8'); }
      x += w + 1;
    }
    // the Hokage building: two red drums under orange tiled skirts, 火 on the upper one
    const hb = F, ROOF = '#e8743a', RS = '#b8502a';
    const skirt = (y, w0, w1, h) => {
      P.poly([[hx - w1, y + h], [hx - w0, y], [hx + w0, y], [hx + w1, y + h]], ROOF);
      P.poly([[hx + w0 * 0.4, y], [hx + w0, y], [hx + w1, y + h], [hx + w1 * 0.5, y + h]], RS);
      P.poly([[hx - w0, y], [hx - w0 * 0.6, y], [hx - w1 * 0.7, y + h], [hx - w1, y + h]], '#ff9a5a');
      for (let x = -w1; x < w1; x += 2.5) P.rect(hx + x, y + h - 1, 0.5, 1.2, '#9a3e1e');
      P.rect(hx - w1, y + h, w1 * 2, 0.6, '#7a2a16');
    };
    drum(P, hx, hb - 22, 64, 22, '#c8463a');
    for (let x = hx - 26; x < hx + 26; x += 6) { P.rect(x, hb - 18, 3.5, 5, '#f4e0a0'); P.rect(x, hb - 18, 3.5, 1, '#fff8d0'); }
    P.rect(hx - 4, hb - 10, 8, 10, '#5a2a1e'); P.rect(hx - 6, hb - 12, 12, 2, '#e8a050');
    skirt(hb - 29, 26, 38, 7);
    drum(P, hx, hb - 46, 44, 17, '#d04c3a');
    P.ellipse(hx, hb - 37.5, 7.5, 7.5, '#a8302a'); P.ellipse(hx, hb - 38, 7, 7, '#ffffff');
    glyph(P, KANJI.fire, hx - 4.5, hb - 42.5, 1, '#c8302a');
    skirt(hb - 53, 14, 26, 7);
    drum(P, hx, hb - 57, 12, 4, '#c8463a'); P.ellipse(hx, hb - 57, 6, 1.4, '#e8743a');
    // wires, poles and framing trees
    for (const px of [W * 0.42, W * 0.7]) { P.rect(px, F - 32, 1.5, 32, '#5a4030'); P.rect(px - 3, F - 30, 7.5, 1, '#5a4030'); }
    cable(P, W * 0.42, F - 29.5, W * 0.7, F - 29.5, 4, 'rgba(40,30,30,0.6)');
    tree(P, W * 0.985, F + 2, 40, ['#2a6a30', '#3a8a3a', '#62b04e'], rng);
    tree(P, W * 0.012, F + 2, 34, ['#2a6a30', '#3a8a3a', '#62b04e'], rng);
    GROUNDS.dirt(P, W, H, F, ['#d0ab70', '#a8844e'], rng);
    P.rect(0, F + (H - F) * 0.45, W, 0.5, 'rgba(255,240,200,0.25)');
  },

  // Kame House (Dragon Ball): the pink house with its red roof and "KAME HOUSE" on the gable,
  // the dormer, the porch awning and the round window, on a tiny round island of sand and
  // grass with three palms, out in a deep blue sea under a towering cloud bank.
  kameHouse(P, W, H, F, rng) {
    sky(P, W, F, '#1a6ee0', '#b8e2ff');
    const hz = F * 0.56;
    cloudBank(P, W, hz - 3, rng, '#ffffff', '#9ab8e0', 10);
    for (const [x, y, s] of [[W * 0.12, 12, 0.8], [W * 0.88, 9, 0.9]]) cloud(P, x, y, s);
    sea(P, W, hz, F, '#1260c0', '#2aa0e0', rng);
    for (let y = hz + 4; y < F; y += 3.5) P.rect(0, y, W, 0.5, `rgba(255,255,255,${(0.04 + (y - hz) / (F - hz) * 0.08).toFixed(2)})`);
    // the island
    const ix = W * 0.56, iy = F - 16;
    P.ellipse(ix, iy + 3, 96, 10, '#2ab8c8'); P.ellipse(ix, iy + 3, 92, 8.5, '#5ad4d0');
    P.ellipse(ix, iy + 1.5, 84, 7, '#c8a868'); P.ellipse(ix, iy + 1, 83, 6.5, '#f2dca0'); P.ellipse(ix - 8, iy, 70, 3.8, '#fff0c8');
    P.ellipse(ix + 2, iy - 1, 66, 4.5, '#3a9a32'); P.ellipse(ix, iy - 1.6, 64, 3.8, '#5ab840'); P.ellipse(ix - 10, iy - 2.2, 40, 1.8, '#7ad058');
    for (const [rx, rs] of [[ix - 74, 1], [ix + 70, 0.8], [ix - 62, 0.6]]) { P.ellipse(rx, iy + 1, 5 * rs, 3 * rs, '#a8783a'); P.ellipse(rx - 1, iy, 3 * rs, 1.6 * rs, '#d0a060'); }
    for (let i = 0; i < 30; i++) P.rect(ix - 30 + rng() * 60, iy + 5 + rng() * 6, 1 + rng() * 3, 0.5, '#ffffff'); // sparkle on the water
    palm(P, ix + 22, iy - 4, 52, 0.5, rng);
    // the house (side wall + gable end facing us), drawn larger
    const hx = ix - 8, hb = iy - 2;
    { const P0 = P; P = zoom(P0, hx, hb, 1.45);
      const PINK = '#f8b6ce', PD = '#d888a8', RED = '#e02e2a', RD = '#a41c22', RL = '#ff6a50';
      bushes(P, hx - 34, hx - 2, hb + 1, 6, ['#1e6a28', '#2e8a34', '#58b04a'], rng);
      bushes(P, hx + 34, hx + 44, hb + 1, 5, ['#1e6a28', '#2e8a34', '#58b04a'], rng);
      const wt = hb - 18;
      P.rect(hx - 28, wt, 30, 18, PD); P.rect(hx - 28, wt, 30, 1, '#c87898');                              // side wall (in shade)
      for (let y = wt + 2; y < hb; y += 2) P.rect(hx - 28, y, 30, 0.4, 'rgba(150,80,110,0.35)');
      P.ellipse(hx - 14, hb - 10, 4, 4.5, '#ffffff'); P.rect(hx - 18, hb - 10, 8, 6, '#ffffff'); P.ellipse(hx - 14, hb - 10, 3.2, 3.6, '#4a8ad8'); P.rect(hx - 17.2, hb - 10, 6.4, 5.2, '#4a8ad8'); P.rect(hx - 14.3, hb - 13, 0.6, 9, '#ffffff'); P.rect(hx - 17, hb - 8, 6, 0.6, '#ffffff'); P.rect(hx - 17, hb - 12, 2, 2, '#a8d8ff');
      const gx0 = hx + 2, gx1 = hx + 34, gm = (gx0 + gx1) / 2, ga = wt - 17;
      P.rect(gx0, wt, gx1 - gx0, 18, PINK); P.poly([[gx0, wt], [gm, ga], [gx1, wt]], PINK);
      for (let y = wt + 2; y < hb; y += 2) P.rect(gx0, y, gx1 - gx0, 0.4, 'rgba(200,120,150,0.3)');
      P.rect(gx0, wt, 1, 18, '#ffd8e6');
      P.poly([[hx - 31, wt + 1], [gx0 - 1, wt + 1], [gm - 1, ga - 1], [hx - 15, ga - 1]], RED);              // roof plane
      for (let k = 1; k < 6; k++) { const t = k / 6, y = wt + 1 - (wt + 2 - ga) * t; P.rect(hx - 31 + 16 * t, y, (gx0 - hx + 30) + (gm - gx0) * t - 16 * t, 0.5, RD); }
      P.poly([[hx - 15, ga - 1], [gm - 1, ga - 1], [gm - 3, ga + 1], [hx - 16, ga + 1]], RL);
      P.poly([[gx0 - 2, wt + 1.5], [gm, ga - 1.5], [gx1 + 2, wt + 1.5], [gx1, wt + 1.5], [gm, ga + 1.5], [gx0, wt + 1.5]], RED); // barge boards
      P.poly([[gm, ga + 1.5], [gm, ga - 1.5], [gx1 + 2, wt + 1.5], [gx1, wt + 1.5]], RD);
      // dormer on the roof plane
      P.rect(hx - 10, wt - 9, 7, 6, PINK); P.poly([[hx - 11.5, wt - 8.5], [hx - 6.5, wt - 13], [hx - 1.5, wt - 8.5]], RED);
      P.rect(hx - 8, wt - 7.5, 3, 3, '#4a8ad8'); P.rect(hx - 8, wt - 7.5, 3, 0.6, '#ffffff');
      // weathervane on the ridge
      P.rect(gm - 0.4, ga - 6, 0.8, 5, '#6a6a7a'); P.rect(gm - 2, ga - 6, 4, 0.8, '#6a6a7a'); P.poly([[gm + 2, ga - 6.5], [gm + 3.5, ga - 5.6], [gm + 2, ga - 4.8]], '#6a6a7a');
      text(P, 'KAME', gm - 7.5, wt - 8, RED, 1);
      text(P, 'HOUSE', gm - 9.5, wt - 1.5, RED, 1);
      // porch with its red awning, window and door
      P.rect(gx0 + 3, hb - 12, 8, 7, '#ffffff'); P.rect(gx0 + 3.5, hb - 11.5, 7, 6, '#7ab8e8'); P.rect(gx0 + 6.7, hb - 11.5, 0.6, 6, '#ffffff'); P.rect(gx0 + 3.5, hb - 11.5, 7, 1, '#c8ecff');
      P.rect(gx0 + 19, hb - 11, 6, 11, '#ffffff'); P.rect(gx0 + 19.6, hb - 10.4, 4.8, 10.4, '#5aa0c8');
      P.poly([[gx0 + 15, hb - 14], [gx1 + 4, hb - 14], [gx1 + 6, hb - 11], [gx0 + 15, hb - 11]], RED); P.rect(gx0 + 15, hb - 11, gx1 - gx0 - 9, 0.6, RD);
      P.rect(gx1 + 3.5, hb - 11, 0.8, 11, '#ffffff'); P.rect(gx0 + 15.5, hb - 11, 0.8, 11, '#ffffff');
      P.rect(gx0 + 14, hb - 1, 22, 1, '#f4f0e8'); P.rect(gx0 + 16, hb - 2, 18, 1, '#ffffff');
      // deck chair
      P.poly([[gx1 + 10, hb], [gx1 + 12, hb - 4], [gx1 + 13, hb - 4], [gx1 + 11.5, hb]], '#f4f4f4'); P.rect(gx1 + 11, hb - 1.5, 9, 1, '#f4f4f4');
      P = P0; }
    palm(P, ix - 64, iy - 2, 64, -1.1, rng); palm(P, ix + 62, iy - 2, 60, 1, rng);
    for (let i = 0; i < 3; i++) bird(P, W * (0.2 + i * 0.05), 18 + i * 3, '#5a6a7a');
    GROUNDS.sand(P, W, H, F, ['#f4e0a0', '#d8bc72'], rng);
    P.rect(0, F, W, 1.5, 'rgba(255,255,255,0.6)'); P.rect(0, F + 1.5, W, 1.5, 'rgba(210,190,130,0.6)'); // wet sand line
  },

  // Pallet Town (Pokémon anime): Professor Oak's lab on its wooded hill (barrel-vaulted red
  // roof, arched windows, the grey windmill with its four blades), the stone stair and the
  // brick gate posts; Ash's two-storey house with its garden; a dirt road.
  palletTown(P, W, H, F, rng) {
    sky(P, W, F, '#3aa0f0', '#e8f8ff');
    for (const [x, y, s] of [[W * 0.1, 10, 0.8], [W * 0.42, 6, 1], [W * 0.95, 14, 0.7]]) cloud(P, x, y, s);
    range(P, W, F - 24, 26, 0.012, '#5e8ab0', 0.7, '#8ab0d0');
    range(P, W, F - 18, 14, 0.02, '#78a890', 2.4);
    P.haze(F - 52, F - 14, W, '#e8f8ff', 0.3);
    for (let i = 0; i < 6; i++) { const hx = (i + 0.2) * (W / 5); P.ellipse(hx, F - 8, W / 6, 14, i % 2 ? '#6ac04e' : '#5eb446'); }
    // the hill and its woods
    const lx = W * 0.71, lb = 66;
    P.poly([[W * 0.4, F], [W * 0.52, F - 30], [lx - 46, lb + 3], [lx + 56, lb + 2], [W * 0.94, F - 36], [W, F - 28], [W, F]], '#5aac44');
    P.poly([[lx + 56, lb + 2], [W * 0.94, F - 36], [W, F - 28], [W, F], [W * 0.86, F]], '#4a9a3a');
    // the lab: barrel-vaulted hall, arched front gable, a gabled wing, the windmill behind
    { const P0 = P; P = zoom(P0, lx, lb, 1.25);
      const WALL = '#f6dcb4', WD = '#d4ae86', ROOF = '#b03440', RD = '#7a1e2e', RL = '#d8606a';
      const fx = lx + 6, wy = lb - 44;
      P.poly([[fx - 23, lb - 22], [fx - 20, wy], [fx - 17, wy], [fx - 14, lb - 22]], '#c0c4d0'); P.poly([[fx - 18.5, wy], [fx - 17, wy], [fx - 14, lb - 22], [fx - 17, lb - 22]], '#8a8e9e'); P.rect(fx - 22, lb - 30, 0.6, 8, '#e8ecf4');
      P.rect(fx - 20.5, wy - 1, 4, 2, '#9a9eaa');
      for (const a of [0.8, 0.8 + Math.PI / 2, 0.8 + Math.PI, 0.8 + 1.5 * Math.PI]) {
        const c = Math.cos(a), sn = Math.sin(a), px = -sn, py = c, cx = fx - 18.5, cy = wy;
        P.poly([[cx + c * 2, cy + sn * 2], [cx + c * 11 + px * 1.5, cy + sn * 11 + py * 1.5], [cx + c * 12 - px * 1.4, cy + sn * 12 - py * 1.4], [cx + c * 2 - px * 0.5, cy + sn * 2 - py * 0.5]], '#e0902a');
        P.poly([[cx + c * 2, cy + sn * 2], [cx + c * 11 + px * 1.5, cy + sn * 11 + py * 1.5], [cx + c * 11.5, cy + sn * 11.5]], '#ffc860');
      }
      P.ellipse(fx - 18.5, wy, 1.5, 1.5, '#8a3a1e');
      for (let k = 24; k >= 0; k -= 0.5) { P.ellipse(fx - k, lb - 16 - k * 0.18, 14, 10.5, RD); P.ellipse(fx - k - 0.6, lb - 16.8 - k * 0.18, 12.5, 9, k % 4 < 2 ? ROOF : '#a42e3a'); }
      for (let k = 24; k >= 2; k -= 0.5) P.ellipse(fx - k - 3, lb - 23 - k * 0.18, 5, 2, RL);
      P.poly([[fx - 37, lb - 16 - 4.3], [fx - 12, lb - 16], [fx - 12, lb], [fx - 37, lb]], WD);
      for (let x = fx - 34; x < fx - 14; x += 5) { P.rect(x, lb - 12, 3, 4, '#ffffff'); P.rect(x + 0.4, lb - 11.6, 2.2, 3.2, '#4a7ad0'); }
      P.ellipse(fx, lb - 16, 14, 10.5, RD); P.ellipse(fx, lb - 16, 12, 8.8, WALL);
      P.rect(fx - 12, lb - 16, 24, 16, WALL); P.rect(fx + 9, lb - 16, 3, 16, WD); P.rect(fx - 13.5, lb - 16, 27, 0.8, RD);
      for (const dx of [-4.5, 0, 4.5]) { const x = fx + dx; P.ellipse(x, lb - 20, 1.6, 1.6, '#ffffff'); P.rect(x - 1.6, lb - 20, 3.2, 3.5, '#ffffff'); P.ellipse(x, lb - 20, 1.1, 1.1, '#3a6ac8'); P.rect(x - 1.1, lb - 20, 2.2, 3, '#3a6ac8'); }
      for (let x = fx - 10; x < fx + 9; x += 5) { P.rect(x, lb - 13, 4, 4, '#ffffff'); P.rect(x + 0.5, lb - 12.5, 3, 3, '#3a6ac8'); P.rect(x + 0.5, lb - 12.5, 1.2, 1.2, '#a8d0ff'); }
      P.rect(fx - 4, lb - 7, 8, 7, '#a87a4a'); P.rect(fx - 5, lb - 8, 10, 1.2, '#f4f0e8'); P.rect(fx - 0.25, lb - 7, 0.5, 7, '#7a5030');
      P.rect(fx + 12, lb - 11, 20, 11, WALL); P.rect(fx + 30, lb - 11, 2, 11, WD);
      P.poly([[fx + 10.5, lb - 10], [fx + 15, lb - 18], [fx + 34, lb - 18], [fx + 34, lb - 10]], ROOF); P.rect(fx + 10.5, lb - 10.5, 23.5, 0.8, RD); P.rect(fx + 15, lb - 18.5, 19, 0.8, RL);
      for (const x of [fx + 18, fx + 26]) { P.rect(x, lb - 17, 3, 3, WALL); P.rect(x + 0.5, lb - 16.5, 2, 2, '#3a6ac8'); P.poly([[x - 0.5, lb - 17], [x + 1.5, lb - 19], [x + 3.5, lb - 17]], RD); }
      for (const x of [fx + 15, fx + 23]) { P.rect(x, lb - 8, 4, 4, '#ffffff'); P.rect(x + 0.5, lb - 7.5, 3, 3, '#3a6ac8'); }
      P = P0; }
    for (let i = 0; i < 10; i++) tree(P, W * 0.46 + i * 13 + rng() * 6, F - 4 - (i < 5 ? i * 6 : (9 - i) * 2) - rng() * 4, 22 + rng() * 10, ['#1e5a2a', '#2e7a34', '#5aa848'], rng);
    for (let i = 0; i < 8; i++) tree(P, lx - 40 + i * 10 + rng() * 4, lb + 12 + rng() * 6, 18 + rng() * 6, ['#245e2c', '#348238', '#66b44e'], rng);
    bushes(P, W * 0.45, W * 0.78, F - 2, 10, ['#1e5a2a', '#2e7a34', '#5aa848'], rng);
    // the stone stair up the hill and the brick gate
    for (let i = 0; i < 14; i++) { const t = i / 14, x = W * 0.83 - t * 22 + Math.sin(t * 4) * 6, y = F - 4 - t * (F - lb - 6); P.rect(x, y, 9 - t * 3, 2.2, '#d8ccb0'); P.rect(x, y, 9 - t * 3, 0.5, '#f4ecd8'); }
    for (const gx of [W * 0.8, W * 0.88]) { P.box(gx, F - 16, 6, 16, '#a8483a'); for (let y = F - 15; y < F; y += 2) P.rect(gx, y, 6, 0.4, '#7a3028'); P.ellipse(gx + 3, F - 17.5, 2.6, 2.2, '#c8c8d0'); P.rect(gx - 0.5, F - 16, 7, 1, '#c8b8a0'); }
    for (let x = W * 0.8 + 7; x < W * 0.88; x += 2) P.rect(x, F - 12, 0.6, 12, '#2a2a34');
    P.rect(W * 0.8 + 6, F - 12, W * 0.08 - 6, 0.8, '#2a2a34'); P.rect(W * 0.8 + 6, F - 6, W * 0.08 - 6, 0.6, '#2a2a34');
    // Ash's house: two storeys, white walls, red roof, a porch
    { const ax = W * 0.13, b = F - 3; const P0 = P; P = zoom(P0, ax, b, 1.35);
      const WALL = '#f8f2e4', WD = '#d8ccb4', ROOF = '#d8443a';
      P.box(ax - 20, b - 24, 40, 24, WALL, { light: 0.05, dark: -0.15 });
      P.rect(ax - 20, b - 12.5, 40, 1, WD);
      P.poly([[ax - 24, b - 23], [ax - 14, b - 34], [ax + 14, b - 34], [ax + 24, b - 23]], ROOF);
      P.poly([[ax + 6, b - 34], [ax + 14, b - 34], [ax + 24, b - 23], [ax + 14, b - 23]], shadeHex(ROOF, -0.3));
      P.rect(ax - 24, b - 23.5, 48, 0.8, shadeHex(ROOF, -0.5)); P.rect(ax - 14, b - 34.5, 28, 0.8, shadeHex(ROOF, 0.3));
      P.box(ax + 8, b - 40, 4, 7, '#b8a890');
      for (const wx of [ax - 15, ax - 5, ax + 6]) { P.rect(wx, b - 21, 6, 6, '#ffffff'); P.rect(wx + 0.6, b - 20.4, 4.8, 4.8, '#5a8ad8'); P.rect(wx + 0.6, b - 20.4, 1.6, 1.6, '#b0d0ff'); P.rect(wx + 2.7, b - 20.4, 0.6, 4.8, '#ffffff'); }
      for (const wx of [ax - 15, ax + 8]) { P.rect(wx, b - 9.5, 7, 6, '#ffffff'); P.rect(wx + 0.6, b - 8.9, 5.8, 4.8, '#5a8ad8'); P.rect(wx + 3.2, b - 8.9, 0.6, 4.8, '#ffffff'); }
      P.rect(ax - 4, b - 10, 7, 10, '#8a5a32'); P.px(ax + 1.8, b - 5, '#ffd23f');
      P.poly([[ax - 7, b - 11], [ax + 6, b - 11], [ax + 7.5, b - 13.5], [ax - 8.5, b - 13.5]], ROOF);
      P = P0; }
    tree(P, W * 0.3, F + 1, 30, ['#2e7a32', '#46a044', '#7ad064'], rng);
    tree(P, W * 0.015, F + 2, 38, ['#2e7a32', '#46a044', '#7ad064'], rng);
    for (let i = 0; i < 3; i++) bird(P, W * (0.36 + i * 0.05), 16 + (i % 2) * 4, '#7a5a3a');
    fence(P, W * 0.4, F, '#f6f2ea', 5);
    GROUNDS.grass(P, W, H, F, ['#74d456', '#52b03a'], rng, true);
    P.gradient(0, F + (H - F) * 0.35, W, (H - F) * 0.28, ['#d8b880', '#c8a46a']); // the road
    for (let i = 0; i < W / 6; i++) P.rect(rng() * W, F + (H - F) * 0.35 + rng() * (H - F) * 0.28, 1, 0.5, rng() < 0.5 ? '#b8945a' : '#ecd09a');
  },

  // U.A. High (My Hero Academia): the four glass towers of the H-shaped main building seen
  // from the front (the near pair, the far pair in the gap, the glazed bridge between),
  // trees, the beige perimeter wall topped with green panels, and the blue gate frame with
  // the yellow UA badge.
  uaHigh(P, W, H, F, rng) {
    sky(P, W, F, '#1e5ad0', '#cfe8ff');
    for (const [x, y, s] of [[W * 0.1, 12, 1.1], [W * 0.86, 8, 0.9], [W * 0.97, 30, 0.6]]) cloud(P, x, y, s);
    for (let x = 0; x < W;) { const w = 6 + rng() * 10, h = 8 + rng() * 22; P.rect(x, F - 24 - h, w, h + 24, '#a8c0e0'); windows(P, x + 1, F - 22 - h, w - 2, h, '#c8dcf0', rng, 0.4); x += w + 1; }
    P.haze(F - 54, F - 20, W, '#cfe8ff', 0.4);
    const cx = W * 0.52, top = 3, base = F - 20;
    const glass = (x0, y0, w, h, dark) => {
      const c0 = dark ? '#1a3a8a' : '#1f4fb8', c1 = dark ? '#2a5aa8' : '#4aa0e8';
      P.gradient(x0, y0, w, h, [c1, c0, shadeHex(c0, -0.1)]);
      for (let i = 0; i < 4; i++) { const ry = y0 + 6 + rng() * (h - 20), rx = x0 + rng() * w * 0.6; P.ellipse(rx + 6, ry, 7 + rng() * 5, 2 + rng() * 1.5, 'rgba(200,235,255,0.35)'); }
      for (let y = y0 + 3; y < y0 + h; y += 3.5) P.rect(x0, y, w, 0.5, 'rgba(10,20,60,0.45)');
      for (let x = x0 + 2.5; x < x0 + w - 1; x += 4.5) P.rect(x, y0, 0.8, h, dark ? '#9ab0d8' : '#e8f0ff');
      P.rect(x0 - 0.5, y0 - 1.5, w + 1, 2, '#f0f4fa'); P.rect(x0 - 0.5, y0 + 0.5, w + 1, 0.5, '#8a9ab8');
    };
    glass(cx - 26, top + 8, 52, base - top - 8, true);                                      // the far pair
    P.rect(cx - 18, F - 60, 36, 18, '#e8ecf2'); P.rect(cx - 16, F - 58, 32, 13, '#3a6ac8');       // the bridge between
    for (let x = cx - 16; x < cx + 16; x += 4) P.rect(x, F - 58, 0.8, 13, '#e8ecf2');
    P.rect(cx - 16, F - 52, 32, 0.8, '#e8ecf2'); P.rect(cx - 18, F - 43, 36, 2, '#c8ccd8');
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? cx - 66 : cx + 14;
      glass(x0, top, 52, base - top, false);
      P.rect(s < 0 ? x0 + 52 : x0 - 4, top + 1, 4, base - top - 1, '#16388a');                  // inner side faces
      for (let y = top + 4; y < base; y += 3.5) P.rect(s < 0 ? x0 + 52 : x0 - 4, y, 4, 0.5, '#2a58b0');
    }
    for (let x = 4; x < W; x += 16 + rng() * 10) tree(P, x, F - 22, 18 + rng() * 10, ['#1e5a2a', '#2e7a34', '#5aa848'], rng);
    bushes(P, 0, W, F - 24, 10, ['#1e5a2a', '#2e7a34', '#5aa848'], rng);
    // the perimeter wall with green panels, and the gate
    P.rect(0, F - 26, W, 7, '#4a9a8a'); for (let x = 0; x < W; x += 14) { P.rect(x, F - 27, 1.5, 8, '#c8a850'); P.rect(x + 2, F - 25, 10, 4, '#62b4a2'); }
    P.rect(0, F - 27.5, W, 1, '#c8a850');
    P.rect(0, F - 19, W, 19, '#e8d8b0'); P.rect(0, F - 19, W, 1, '#fff0c8');
    for (let x = 0; x < W; x += 22) { P.rect(x, F - 19, 1.5, 19, '#c8b48a'); P.rect(x + 1.5, F - 19, 0.5, 19, '#fff4d8'); }
    for (let i = 0; i < 18; i++) P.ellipse(rng() * W, F - 4 - rng() * 12, 2 + rng() * 3, 1 + rng() * 2, 'rgba(180,150,100,0.25)');
    const gx = W * 0.2, gw = 38, gt = F - 44;
    P.rect(gx - gw / 2 + 5, gt + 5, gw - 10, F - gt - 5, '#3a8a5a');
    P.gradient(gx - gw / 2 + 5, gt + 5, gw - 10, F - gt - 5, ['#9ad0f0', '#3a8a5a', '#2a6a44']);
    P.rect(gx - 6, gt + 12, 12, 12, '#d8e4f0'); P.rect(gx - 5, gt + 13, 10, 10, '#3a6ac8');
    P.poly([[gx - 6, F], [gx + 6, F], [gx + 3, gt + 26], [gx - 3, gt + 26]], '#b86a4a');
    for (const [o, c] of [[0, '#1e3a9a'], [1.2, '#2e5ad0'], [3, '#5a8af0'], [4, '#2e5ad0']]) {
      const x0 = gx - gw / 2 + o, x1 = gx + gw / 2 - o, y0 = gt + o, r = 6 - o * 0.5;
      P.rect(x0, y0 + r, 1.2, F - y0 - r, c); P.rect(x1 - 1.2, y0 + r, 1.2, F - y0 - r, c);
      P.rect(x0 + r, y0, x1 - x0 - 2 * r, 1.2, c);
      for (let a = 0; a <= Math.PI / 2; a += 0.05) { P.rect(x0 + r - Math.cos(a) * r, y0 + r - Math.sin(a) * r, 1.2, 1.2, c); P.rect(x1 - r + Math.cos(a) * r - 1.2, y0 + r - Math.sin(a) * r, 1.2, 1.2, c); }
    }
    P.rect(gx - 7, gt - 2, 14, 8, '#f0c820'); P.rect(gx - 7, gt - 2, 14, 1, '#fff080'); P.rect(gx - 7, gt + 5, 14, 1, '#a88a10');
    text(P, 'UA', gx - 3.5, gt - 0.5, '#1e3a9a', 1);
    for (const [tx, h] of [[W * 0.98, 40], [W * 0.68 + 90, 30], [W * 0.012, 34]]) tree(P, tx, F + 1, h, ['#1e5a2a', '#2e7a34', '#5aa848'], rng);
    P.gradient(0, F, W, H - F, ['#e4e0d8', '#cfcac0', '#b4aea4']);
    for (let y = F + 2, k = 0; y < H; y += 3 + k * 0.8, k++) P.rect(0, y, W, 0.5, '#a8a298');
    for (let x = -W; x < W * 2; x += 18) for (let y = F; y < H; y += 1) P.rect(x + (x - W / 2) * (y - F) / 60, y, 0.5, 1, '#aaa49a');
    P.rect(0, F, W, 1.5, '#8a8478');
  },

  // Itomori (Your Name): kataware-doki seen from the mountain shrine. Comet Tiamat streaks
  // across the twilight sky and splits; the round crater lake glows below with the town's
  // lights on its shore; the Miyamizu shrine hall, its weathered torii and stone lanterns
  // stand on the hilltop among dark cedars.
  miyamizuShrine(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#0c1640', '#1e2e74', '#4a4a9a', '#a87aa8', '#f4a888', '#ffd8a8']);
    for (let i = 0; i < W / 4; i++) P.px(rng() * W, rng() * F * 0.42, rng() < 0.3 ? '#ffffff' : '#c8d0ff');
    // the comet: bright head, long twin-hued tail, and the fragment breaking away
    const cxh = W * 0.38, cyh = 34;
    const trail = (x0, y0, x1, y1, w0, w1, rgb, a0) => {
      const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 1.2);
      for (let i = n; i >= 0; i--) { const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, w = w0 + (w1 - w0) * t; P.ellipse(x, y, w, w * 0.45, `rgba(${rgb},${(a0 * (1 - t) * 0.45).toFixed(3)})`); }
    };
    trail(cxh, cyh, W * 1.05, -14, 2, 12, '150,200,255', 0.55);
    trail(cxh + 2, cyh + 1, W * 1.05, -8, 1, 6, '255,170,210', 0.4);
    trail(cxh, cyh, W * 1.05, -14, 0.7, 2.2, '240,250,255', 0.95);
    trail(cxh - 34, cyh + 20, cxh + 16, cyh - 4, 1.4, 5, '255,150,190', 0.8);
    trail(cxh - 34, cyh + 20, cxh + 10, cyh - 1, 0.6, 1.6, '255,235,240', 1);
    glow(P, cxh, cyh, 2.5, '230,245,255', 4, 0.12); P.ellipse(cxh, cyh, 1.6, 1.4, '#ffffff');
    glow(P, cxh - 34, cyh + 20, 2, '255,170,200', 4, 0.14); P.ellipse(cxh - 34, cyh + 20, 1.3, 1.2, '#fff0f4');
    // the mountains ringing the basin
    range(P, W, F - 44, 24, 0.012, '#4a3e7a', 0.2, '#a07aa8');
    range(P, W, F - 38, 14, 0.021, '#3a2e64', 1.7, '#7a5a8a');
    // Lake Itomori, round in its crater, reflecting the sky and the comet
    const lx = W * 0.57, ly = F - 36;
    P.ellipse(lx, ly + 1, W * 0.26, 18, '#2a2050');
    ovalGradient(P, lx, ly, W * 0.25, 17, ['#ffd0a8', '#f0a094', '#a878a8', '#5a4a8a', '#3a2e6a']);
    for (let i = 0; i < 46; i++) P.rect(lx - W * 0.22 + rng() * W * 0.44, ly - 12 + rng() * 26, 2 + rng() * 6, 0.5, rng() < 0.5 ? '#ffe8d0' : '#e8c8ff');
    for (let y = ly - 6; y < ly + 14; y += 1.5) P.rect(cxh + 4 + (y - ly) * 0.6 + (rng() - 0.5) * 2, y, 1 + rng() * 2, 0.5, 'rgba(235,245,255,0.6)');
    // the town on the near shore, its lights coming on, and the slope we stand on
    P.poly([[0, F - 30], [W * 0.18, F - 34], [W * 0.34, ly + 12], [W * 0.5, ly + 17], [W * 0.66, ly + 17], [W * 0.82, ly + 10], [W * 0.92, F - 34], [W, F - 30], [W, F], [0, F]], '#262046');
    for (let i = 0; i < 90; i++) {
      const x = W * 0.26 + rng() * W * 0.62, y = ly + 14 + rng() * 10 - Math.abs(x - lx) * 0.04;
      P.rect(x, y, 2, 1.2, '#342c54'); P.rect(x - 0.5, y - 0.6, 3, 0.6, '#4a3e6a');
      if (rng() < 0.6) P.px(x + 0.5, y + 0.4, rng() < 0.6 ? '#ffd86a' : '#ffb04a');
    }
    P.poly([[0, F - 18], [W * 0.3, F - 16], [W * 0.5, F - 10], [W * 0.75, F - 14], [W, F - 20], [W, F], [0, F]], '#181430');
    // cedars down the slopes
    for (const [x, h] of [[W * 0.03, 60], [W * 0.09, 44], [W * 0.92, 52], [W * 0.985, 66], [W * 0.86, 36], [W * 0.22, 32]]) cedar(P, x, F + 2, h, '#120e26', '#221e40');
    // the Miyamizu shrine hall: weathered wood, grey tiled roof with upturned eaves
    const hx = W * 0.14, hb = F - 1;
    { const P0 = P; P = zoom(P0, hx, hb, 1.3);
      P.rect(hx - 20, hb - 2, 40, 2, '#5a5a6a');
      P.box(hx - 17, hb - 16, 34, 14, '#7a5a3e', { light: 0.1, dark: -0.3 });
      for (let x = hx - 15; x < hx + 15; x += 4) P.rect(x, hb - 14, 0.6, 12, '#5a3e28');
      P.poly([[hx - 26, hb - 15], [hx - 16, hb - 27], [hx + 16, hb - 27], [hx + 26, hb - 15], [hx + 22, hb - 17], [hx - 22, hb - 17]], '#44465a');
      P.poly([[hx - 16, hb - 27], [hx + 16, hb - 27], [hx + 12, hb - 24], [hx - 12, hb - 24]], '#5a5c72');
      for (let k = 0; k < 9; k++) P.rect(hx - 22 + k * 5.5, hb - 23, 0.5, 6, '#30323e');
      P.poly([[hx - 26, hb - 15], [hx - 29, hb - 19], [hx - 22, hb - 17]], '#44465a'); P.poly([[hx + 26, hb - 15], [hx + 29, hb - 19], [hx + 22, hb - 17]], '#44465a');
      P.rect(hx - 16, hb - 28, 32, 1.5, '#6a6c80'); P.rect(hx - 22, hb - 16, 44, 0.6, '#7a7a8a');
      for (const k of [-1, 1]) { P.poly([[hx + k * 15, hb - 28], [hx + k * 18, hb - 33], [hx + k * 13, hb - 28]], '#30323e'); }
      for (const k of [-6, 0, 6]) P.rect(hx + k - 1, hb - 30, 2.5, 2, '#30323e');
      P.rect(hx - 14, hb - 14, 28, 1.4, '#e8dcc0');                                 // shimenawa rope with shide
      for (let x = hx - 11; x < hx + 11; x += 5) { P.rect(x, hb - 12.6, 1, 1.5, '#ffffff'); P.rect(x + 0.6, hb - 11.1, 1, 1.5, '#ffffff'); }
      P.rect(hx - 5, hb - 10, 10, 8, '#3a2618'); P.rect(hx - 5, hb - 10, 10, 1, '#ffd890'); glow(P, hx, hb - 6, 3, '255,200,120', 3, 0.06);
      P = P0; }
    // the torii and stone lanterns
    const gx = W * 0.3;
    P.poly([[gx - 18, F - 44], [gx + 18, F - 44], [gx + 16, F - 41.5], [gx - 16, F - 41.5]], '#5a5048'); P.rect(gx - 16, F - 44.5, 32, 0.6, '#a89a8a');
    P.rect(gx - 14, F - 41.5, 28, 2.5, '#7a6a5a'); P.rect(gx - 12, F - 34, 24, 2, '#7a6a5a');
    P.box(gx - 10, F - 41, 3, 41, '#7a6a5a', { light: 0.2, dark: -0.3 }); P.box(gx + 7, F - 41, 3, 41, '#7a6a5a', { light: 0.2, dark: -0.3 });
    P.rect(gx - 1.5, F - 39, 3, 5, '#5a5048');
    for (const lx2 of [gx - 22, gx + 20]) { P.rect(lx2 - 1, F - 8, 3, 8, '#8a8a9a'); P.rect(lx2 - 3, F - 12, 7, 4, '#9a9aaa'); P.poly([[lx2 - 4, F - 12], [lx2 + 0.5, F - 15], [lx2 + 5, F - 12]], '#7a7a8a'); P.rect(lx2 - 0.5, F - 11, 2, 2, '#ffd86a'); }
    GROUNDS.dirt(P, W, H, F, ['#8a86a0', '#5e5a76'], rng);
    P.poly([[gx - 12, F], [gx + 12, F], [gx + 30, H], [gx - 30, H]], '#9a96ae');
    for (let y = F + 3; y < H; y += 5) { const w = 12 + (y - F) * 0.33; P.rect(gx - w, y, w * 2, 0.5, '#6e6a86'); }
    for (let i = 0; i < W / 8; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#c86a4a' : '#e8a050');
  },

  // Aburaya (Spirited Away): the bathhouse front as in the film: vermilion walls stacked
  // under green copper eaves, dark lattice windows, the curved central gables with gold,
  // the 油屋 sign and the ゆ noren at the door, the gold-crowned top pavilion; the tall
  // smokestack with its 油 banner on the left, the great pine on the right, and the red
  // bridge (we stand on its deck) with lanterns at dusk.
  aburaya(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#1e2a6a', '#4a3a84', '#a85a7a', '#f08a5a', '#ffc070']);
    for (let i = 0; i < W / 12; i++) P.px(rng() * W, rng() * F * 0.25, '#e8e8ff');
    for (const [x, y, s] of [[W * 0.1, 22, 1], [W * 0.88, 16, 1.2]]) cloud(P, x, y, s, '#ffc8a8', '#8a5a7a');
    range(P, W, F - 26, 14, 0.016, '#3a2a5a', 2.4, '#7a5a8a');
    sea(P, W, F - 24, F - 10, '#3a4a8a', '#6a7ab8', rng);
    const bx = W * 0.6, b = F - 4;
    const RED = '#d0503e', RD = '#a8382e', GR = '#3a8a6a', GL = '#7ac89a', GD = '#1e5a44', GOLD = '#e8b83a';
    const eave = (cx, y, w, depth = 3) => {
      P.poly([[cx - w / 2 - 4, y + depth], [cx + w / 2 + 4, y + depth], [cx + w / 2 + 1, y], [cx - w / 2 - 1, y]], GR);
      P.rect(cx - w / 2 - 1, y, w + 2, 0.7, GL); P.rect(cx - w / 2 - 4, y + depth - 0.6, w + 8, 0.6, GD);
      P.poly([[cx - w / 2 - 4, y + depth], [cx - w / 2 - 6, y + depth - 2.5], [cx - w / 2 - 2, y + depth - 0.5]], GR); P.poly([[cx + w / 2 + 4, y + depth], [cx + w / 2 + 6, y + depth - 2.5], [cx + w / 2 + 2, y + depth - 0.5]], GR);
    };
    const lattice = (x, y, w, h, lit) => {
      P.rect(x, y, w, h, '#3a3438'); P.rect(x + 0.6, y + 0.6, w - 1.2, h - 1.2, lit ? '#f8d890' : '#6a6a78');
      for (let lx = x + 2; lx < x + w - 1; lx += 2) P.rect(lx, y + 0.6, 0.4, h - 1.2, '#3a3438');
      for (let ly = y + 2; ly < y + h - 1; ly += 2) P.rect(x + 0.6, ly, w - 1.2, 0.4, '#3a3438');
    };
    // the smokestack and its banner
    const chx = bx - 74;
    P.box(chx - 3.5, 0, 7, b, '#8a8a92', { light: 0.2, dark: -0.3, top: false });
    for (let y = 8; y < b; y += 9) P.rect(chx - 3.5, y, 7, 0.6, '#6a6a72');
    P.rect(chx - 4.5, 0, 9, 3, '#5a5a62');
    puffs(P, chx - 30, -4, 34, 10, 9, rng, '#4a4450', '#2a2430');
    line(P, chx + 3, 22, chx + 18, 30, '#3a3a40'); P.rect(chx + 4, 22, 0.8, 22, '#3a3a40');
    P.poly([[chx + 5, 24], [chx + 15, 28], [chx + 15, 42], [chx + 5, 40]], '#f4f0e8'); P.poly([[chx + 12, 27], [chx + 15, 28], [chx + 15, 42], [chx + 12, 41]], '#d0c8b8');
    P.ellipse(chx + 10, 34, 3.6, 3.6, '#2a2a30'); P.ellipse(chx + 10, 34, 2.8, 2.8, '#f4f0e8'); glyph(P, KANJI.abura, chx + 8, 32, 0.55, '#2a2a30');
    // the bathhouse itself, tier on tier (drawn at 0.88 so the crest stays in frame)
    { const P0 = P; P = zoom(P0, bx, b, 0.88);
    // tier 1: the ground floor, entrance porch, sign and noren
    P.box(bx - 48, b - 22, 96, 22, RED, { light: 0.1, dark: -0.25, top: false });
    for (const s of [-1, 1]) { lattice(bx + s * 34 - 8, b - 18, 16, 8, true); eave(bx + s * 34, b - 21.5, 16, 2); }
    P.rect(bx - 13, b - 12, 26, 12, '#3a2a24');
    P.rect(bx - 9, b - 9, 18, 9, '#2e4a56'); P.rect(bx - 9, b - 9, 18, 0.8, '#4a6a78'); glyph(P, KANJI.yu, bx - 3.5, b - 7.5, 0.9, '#e8e0d0');
    eave(bx, b - 15, 26, 3);
    P.poly([[bx - 14, b - 17], [bx - 12, b - 24], [bx + 12, b - 24], [bx + 14, b - 17]], '#7a4a2a'); P.rect(bx - 12, b - 23.5, 24, 0.8, GOLD); P.rect(bx - 13.5, b - 17.5, 27, 0.6, GOLD);
    glyph(P, KANJI.ya, bx - 8, b - 22.5, 0.6, '#2a1a10'); glyph(P, KANJI.abura, bx + 2, b - 22.5, 0.6, '#2a1a10');
    // tier 2
    eave(bx, b - 25, 96, 3);
    P.box(bx - 46, b - 42, 92, 17, RED, { light: 0.1, dark: -0.25, top: false });
    for (let x = bx - 42; x < bx + 40; x += 14) lattice(x, b - 39, 11, 7, rng() < 0.7);
    eave(bx, b - 31.5, 90, 2);
    for (let x = bx - 42; x < bx + 40; x += 14) lattice(x, b - 29.5, 11, 4, true);
    // tier 3: the central balcony under a curved gable
    eave(bx, b - 45, 92, 3);
    P.box(bx - 40, b - 60, 80, 15, RED, { light: 0.1, dark: -0.25, top: false });
    for (const s of [-1, 1]) for (const k of [0, 1]) lattice(bx + s * (24 + k * 12) - 5, b - 57, 10, 9, true);
    P.rect(bx - 14, b - 58, 28, 13, '#5a2a2e'); P.rect(bx - 12, b - 56, 24, 9, '#7a4aa0'); P.rect(bx - 14, b - 49, 28, 1.5, RED);
    for (let x = bx - 13; x < bx + 13; x += 2.5) P.rect(x, b - 52, 0.6, 3, RED);
    P.poly([[bx - 18, b - 58], [bx - 12, b - 63], [bx - 4, b - 66], [bx + 4, b - 66], [bx + 12, b - 63], [bx + 18, b - 58], [bx + 14, b - 59], [bx, b - 63], [bx - 14, b - 59]], GR);
    P.poly([[bx - 4, b - 66], [bx + 4, b - 66], [bx, b - 63]], GOLD); P.rect(bx - 2, b - 62, 4, 3, GOLD);
    // tier 4: the wide green roof with its gold cartouche
    eave(bx, b - 64, 80, 4);
    P.box(bx - 34, b - 78, 68, 14, RED, { light: 0.1, dark: -0.25, top: false });
    for (let x = bx - 31; x < bx + 30; x += 10) if (Math.abs(x + 4 - bx) > 8) lattice(x, b - 75, 8, 8, true);
    P.rect(bx - 7, b - 77, 14, 10, GOLD); P.rect(bx - 5, b - 75, 10, 6, '#c8463a'); for (let x = bx - 4; x < bx + 4; x += 2) P.rect(x, b - 75, 0.6, 6, GOLD);
    P.poly([[bx - 12, b - 77], [bx, b - 83], [bx + 12, b - 77]], GR); P.rect(bx - 2, b - 83, 4, 2, GOLD);
    // tier 5: the top pavilion with its red balcony and the gold-crested roof
    eave(bx, b - 82, 64, 4);
    P.box(bx - 26, b - 94, 52, 12, '#a8402e', { light: 0.1, dark: -0.25, top: false });
    for (let x = bx - 24; x < bx + 22; x += 6) lattice(x, b - 93, 5, 7, true);
    P.rect(bx - 28, b - 86, 56, 1.2, '#e84a3a'); for (let x = bx - 27; x < bx + 28; x += 3) P.rect(x, b - 86, 0.6, 3.5, '#e84a3a');
    P.poly([[bx - 38, b - 92], [bx - 26, b - 99], [bx - 10, b - 103], [bx + 10, b - 103], [bx + 26, b - 99], [bx + 38, b - 92], [bx + 30, b - 94], [bx - 30, b - 94]], GR);
    P.poly([[bx - 38, b - 92], [bx - 41, b - 96], [bx - 34, b - 93]], GR); P.poly([[bx + 38, b - 92], [bx + 41, b - 96], [bx + 34, b - 93]], GR);
    P.rect(bx - 26, b - 99, 52, 0.8, GL); P.rect(bx - 10, b - 103.5, 20, 1, GOLD);
    for (const s of [-1, 1]) { P.rect(bx + s * 10 - 1, b - 107, 2.5, 4, GOLD); P.rect(bx + s * 10 - 1.5, b - 108, 2, 1.5, GOLD); }
    P.poly([[bx - 4, b - 104], [bx - 2, b - 110], [bx, b - 113], [bx + 2, b - 110], [bx + 4, b - 104]], GOLD); P.rect(bx - 0.5, b - 113, 1, 2, '#fff0a0');
    for (const s of [-1, 1]) for (const yy of [b - 30, b - 48, b - 66]) { lantern(P, bx + s * 47, yy, 0.7); }
    P = P0; }
    // the pine on the right, a willow and a pink tree at the base
    pine(P, bx + 70, F - 8, 70, rng);
    tree(P, bx - 44, F - 9, 22, ['#3a7a3a', '#5aa04a', '#9ad070'], rng, '#4a3a2a');
    tree(P, bx - 60, F - 9, 14, ['#c86a98', '#ea8ab8', '#ffc8e0'], rng, '#4a3a2a');
    // the bridge railing behind us, its lattice panels and lanterns
    P.rect(0, F - 10, W, 10, '#5a3a3a');
    for (let x = 0; x < W; x += 2.5) for (let y = F - 8; y < F - 2; y += 2.5) { P.rect(x, y, 1.2, 0.5, '#c8b8b8'); P.rect(x + 1.2, y + 1.2, 0.5, 1.2, '#c8b8b8'); }
    P.rect(0, F - 11, W, 2.5, '#e04040'); P.rect(0, F - 11, W, 0.7, '#ff7a6a'); P.rect(0, F - 8.5, W, 0.6, '#901e24');
    P.rect(0, F - 2.5, W, 2.5, '#c8343c');
    for (let x = 6; x < W; x += 20) { P.rect(x, F - 11, 2.5, 11, '#c8343c'); P.rect(x, F - 11, 0.7, 11, '#ff6a5a'); P.rect(x + 1.8, F - 11, 0.7, 11, '#901e24'); P.rect(x - 0.3, F - 12, 3.1, 1.2, '#ff6a5a'); }
    for (let x = 6; x < W; x += 60) { P.rect(x + 0.5, F - 19, 1.5, 8, '#3a2a24'); glow(P, x + 1.25, F - 22, 2.5, '255,200,110', 3, 0.1); lantern(P, x + 1.25, F - 22, 0.8); }
    GROUNDS.planks(P, W, H, F, ['#c8986a', '#8a6444']);
  },

  // Mt. Fujikasane (Demon Slayer): the Final Selection at night. The long stone stair climbs
  // between masses of wisteria in bloom to the vermilion torii at the top, the mountain
  // glows lilac with wisteria all the way up, stone lanterns are lit, a full moon is up.
  fujikasane(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#060820', '#121438', '#261e54', '#3e2a6a']);
    for (let i = 0; i < W / 4; i++) P.px(rng() * W, rng() * F * 0.6, rng() < 0.3 ? '#ffffff' : '#c8c8f0');
    moonDisc(P, W * 0.8, 18, 10, '#f8f0d8', '255,240,210');
    // the mountain, its flanks dusted with wisteria
    const mx = W * 0.5;
    P.poly([[0, F - 30], [W * 0.22, F - 50], [mx - 40, 22], [mx, 12], [mx + 40, 22], [W * 0.78, F - 50], [W, F - 34], [W, F], [0, F]], '#1c1838');
    P.poly([[mx - 40, 22], [mx, 12], [mx + 2, 13], [mx - 36, 25]], '#2c2650');
    for (let i = 0; i < 900; i++) { const x = rng() * W, d = Math.abs(x - mx) / (W * 0.5), y = 18 + d * 40 + rng() * (F - 18 - d * 40); P.px(x, y, ['#5a3a8a', '#7a52b0', '#9a72d0'][Math.floor(rng() * 3)]); }
    P.haze(F - 60, F - 6, W, '#7a5aaa', 0.25);
    // the stone stair in perspective, up to the torii
    const st = F - 52, bw = 34, tw = 8;
    P.poly([[mx - bw - 4, F], [mx - tw - 2, st], [mx + tw + 2, st], [mx + bw + 4, F]], '#2a2838');
    for (let i = 0; i < 26; i++) {
      const t0 = Math.pow(i / 26, 1.6), t1 = Math.pow((i + 1) / 26, 1.6);
      const y0 = F - t0 * (F - st), y1 = F - t1 * (F - st), w0 = bw - (bw - tw) * t0;
      P.rect(mx - w0, y1, w0 * 2, y0 - y1, i % 2 ? '#4a4a64' : '#44445c');
      P.rect(mx - w0, y1, w0 * 2, Math.max(0.5, (y0 - y1) * 0.25), '#7a7a98');
    }
    // the torii at the top of the stair
    P.rect(mx - 12, st - 22, 2.5, 22, '#c8343c'); P.rect(mx + 9.5, st - 22, 2.5, 22, '#a82a30');
    P.rect(mx - 14, st - 18, 28, 1.8, '#c8343c'); P.rect(mx - 15, st - 23, 30, 2, '#c8343c');
    P.poly([[mx - 18, st - 25.5], [mx + 18, st - 25.5], [mx + 16, st - 23], [mx - 16, st - 23]], '#1a1218'); P.rect(mx - 1, st - 23, 2, 5, '#1a1218');
    glow(P, mx, st - 8, 6, '200,170,255', 3, 0.06);
    // wisteria masses lining the stair: big at the front, smaller up the slope
    const masses = [[W * 0.06, 34, 46, 30], [W * 0.2, 46, 36, 24], [W * 0.32, F - 44, 22, 14], [W * 0.4, F - 60, 12, 8]];
    for (const [x, y, rx, ry] of masses) for (const s of [-1, 1]) {
      const cx = s < 0 ? x : W - x;
      P.poly([[cx - 3, F], [cx - 2, y + ry * 0.4], [cx + 2, y + ry * 0.4], [cx + 3, F]], '#2a1e28');
      P.rect(cx - 2, y + ry * 0.4, 1, F - y - ry * 0.4, '#3e2e3c');
      glow(P, cx, y, rx * 0.6, '160,110,230', 3, 0.05);
      wisteria(P, cx, y, rx, ry, rng, 10);
    }
    for (const lx of [mx - 44, mx + 42, mx - 24, mx + 22]) {
      const far = Math.abs(lx - mx) < 30, y = far ? F - 16 : F;
      P.rect(lx, y - 9, 2.5, 9, '#5a5470'); P.rect(lx - 1.5, y - 13, 5.5, 4, '#7a7490'); P.poly([[lx - 2.5, y - 13], [lx + 1.25, y - 16], [lx + 5, y - 13]], '#5a5470');
      glow(P, lx + 1.25, y - 11, 1.5, '255,210,120', 3, 0.1); P.rect(lx + 0.5, y - 12, 1.5, 2, '#ffd86a');
    }
    P.rect(0, 0, W, 2, '#120e1e');
    GROUNDS.dirt(P, W, H, F, ['#3c3150', '#2a2238'], rng);
    P.poly([[mx - bw - 4, F], [mx + bw + 4, F], [mx + bw + 14, H], [mx - bw - 14, H]], '#3e3e56');
    for (let y = F + 3; y < H; y += 4) P.rect(mx - bw - 4 - (y - F) * 0.18, y, (bw + 4 + (y - F) * 0.18) * 2, 0.5, '#2a2a3e');
    for (let i = 0; i < W / 2.5; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#a06ae0' : '#c89af0');
  },

  // Shiganshina District (Attack on Titan, episode 1): the Colossal Titan's skinless head
  // rising over the top of Wall Maria, its hand gripping the parapet, steam pouring off it
  // in the golden afternoon; the outer gate below, the district's roofs and church spire.
  shiganshina(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#7aa0cc', '#c8c8c0', '#f0d8a8', '#ffe8c0']);
    for (const [x, y, s] of [[W * 0.1, 10, 0.9], [W * 0.3, 20, 0.6], [W * 0.92, 8, 0.8]]) cloud(P, x, y, s, '#fff4e0', '#c8b8a8');
    const wt = 50, wb = F - 12, tx = W * 0.6;
    glow(P, tx, 26, 22, '255,220,160', 5, 0.05);
    // steam boiling off the titan, behind and around it
    puffs(P, tx - 70, -4, 140, 26, 30, rng, 'rgba(255,248,232,0.7)', 'rgba(232,206,170,0.45)');
    // the Colossal Titan's head: skinless red muscle, pale sinew bands, no lips
    const hy = 27, rx = 27, ry = 28;
    P.ellipse(tx + 1.5, hy + 1, rx + 1, ry + 1, '#6a1a14');
    P.ellipse(tx, hy, rx, ry, '#b4402e');
    for (let x = tx - rx; x < tx + rx; x += 1.5) { const k = (x - tx) / rx, h = ry * Math.sqrt(Math.max(0, 1 - k * k)); P.rect(x, hy - h + 3, 0.5, h * 2 - 6, 'rgba(110,26,20,0.3)'); }
    P.ellipse(tx - 7, hy - 16, 11, 8, '#d0604a'); P.ellipse(tx - 9, hy - 19, 5, 3, '#e8866a');
    P.poly([[tx - 1.5, hy - ry + 1], [tx + 1.5, hy - ry + 1], [tx + 2.5, hy - 8], [tx - 2.5, hy - 8]], '#7a2218');      // the furrow over the crown
    for (const s2 of [-1, 1]) {
      const L = s2 < 0 ? '#f4e0ca' : '#d4b8a0';
      P.poly([[tx + s2 * 15, hy - 26], [tx + s2 * 24, hy - 16], [tx + s2 * 27, hy], [tx + s2 * 25, hy + 14], [tx + s2 * 21, hy + 22], [tx + s2 * 19, hy + 18], [tx + s2 * 22, hy + 6], [tx + s2 * 21, hy - 12], [tx + s2 * 12, hy - 24]], L);
      P.poly([[tx + s2 * 12, hy + 4], [tx + s2 * 18, hy + 6], [tx + s2 * 14, hy + 19], [tx + s2 * 10, hy + 17]], s2 < 0 ? '#e8ccb2' : '#c4a690');   // cheekbones
      for (let k = 0; k < 5; k++) P.rect(tx + s2 * (5 + k * 1.8), hy + 6, 0.6, 9, 'rgba(240,130,100,0.55)');
    }
    P.poly([[tx - 22, hy - 7], [tx + 22, hy - 7], [tx + 19, hy - 2], [tx + 4, hy - 1], [tx, hy - 4], [tx - 4, hy - 1], [tx - 19, hy - 2]], '#4a120e'); // heavy brow
    for (const s2 of [-1, 1]) {
      P.ellipse(tx + s2 * 10, hy + 1.5, 7, 4, '#2a0806');
      P.ellipse(tx + s2 * 10, hy + 1.5, 1.8, 1.6, '#f4e8d0'); P.px(tx + s2 * 10 - 0.5, hy + 1, '#3a2a20');
    }
    P.rect(tx - 2.2, hy - 3, 4.4, 14, '#6a1c14'); P.rect(tx - 2.2, hy - 3, 1, 14, '#9a3a2a'); P.ellipse(tx, hy + 11, 3.5, 1.8, '#3a0c08');
    P.rect(tx - 15, hy + 14, 30, 7, '#5a1410');                                           // lipless mouth, teeth bared
    for (let x = tx - 14; x < tx + 14; x += 2.5) { P.rect(x, hy + 14.5, 2.1, 3, '#f4ecd8'); P.rect(x, hy + 18, 2.1, 2.6, '#e8dcc4'); P.rect(x + 1.5, hy + 14.5, 0.6, 6, '#b8a890'); }
    P.rect(tx - 15, hy + 17.5, 30, 0.5, '#3a0c08');
    // Wall Maria: a sheer face of great stone blocks with a flat parapet
    P.gradient(0, wt, W, wb - wt, ['#d0c6b0', '#b8ae98', '#968c7a']);
    for (let y = wt + 4, row = 0; y < wb; y += 5, row++) {
      P.rect(0, y, W, 0.7, '#857c6c');
      for (let x = (row % 2) * 7; x < W; x += 14) { P.rect(x, y, 0.7, 5, '#857c6c'); P.rect(x + 0.7, y + 0.7, 6, 0.5, '#e0d6c0'); }
    }
    for (let i = 0; i < 9; i++) { const sx = rng() * W; P.rect(sx, wt + 5, 1 + rng() * 2, wb - wt - 5, 'rgba(70,60,50,0.15)'); }
    P.rect(0, wt - 3, W, 4, '#c0b6a0'); P.rect(0, wt - 3, W, 0.8, '#ece2cc'); P.rect(0, wt + 1, W, 1.2, '#7a7262');
    for (let x = 0; x < W; x += 40) P.rect(x, wt - 4.5, 2, 1.5, '#5a5a5a');                // cannon rails
    // the hand clutching the parapet, its forearm rising behind the wall
    const hx = tx + 36;
    P.poly([[hx + 4, wt - 4], [hx + 28, wt - 4], [hx + 84, -2], [hx + 58, -2]], '#9a3428');
    P.poly([[hx + 4, wt - 4], [hx + 12, wt - 4], [hx + 66, -2], [hx + 58, -2]], '#c8503c');
    for (let k = 0; k < 6; k++) line(P, hx + 9 + k * 3.4, wt - 4, hx + 63 + k * 3.6, -2, 'rgba(110,26,20,0.5)');
    P.poly([[hx + 30, wt - 22], [hx + 40, wt - 22], [hx + 56, wt - 40], [hx + 48, wt - 42]], '#f0d8c0');
    P.ellipse(hx + 12, wt - 5, 14, 4, '#a8382a'); P.ellipse(hx + 9, wt - 6.5, 8, 1.6, '#d0604a');
    for (let k = 0; k < 4; k++) {
      const fx = hx + k * 6, len = 10 + (k === 1 || k === 2 ? 3 : 0);
      P.ellipse(fx + 3, wt - 2.5, 3.2, 2.8, '#b4402e'); P.ellipse(fx + 2.2, wt - 3.4, 1.6, 1, '#e07a60');
      P.rect(fx + 0.8, wt - 1, 4.4, len, '#9a3428'); P.rect(fx + 0.8, wt - 1, 1.1, len, '#c05440');
      for (let y = wt + 1; y < wt + len - 2; y += 2.5) P.rect(fx + 2, y, 2.6, 0.5, 'rgba(90,20,14,0.5)');
      P.ellipse(fx + 3, wt - 1 + len, 2.2, 1.6, '#9a3428'); P.rect(fx + 2, wt - 1 + len - 0.4, 2, 1.1, '#ecd8c0');
      P.rect(fx + 5.2, wt - 2, 0.8, len + 1, '#5a1410');
    }
    puffs(P, hx, wt - 30, 40, 16, 8, rng, 'rgba(255,248,232,0.65)', 'rgba(232,206,170,0.4)');
    // the outer gate below
    P.rect(tx - 14, wb - 26, 28, 26, '#3a342c'); P.ellipse(tx, wb - 26, 14, 7, '#3a342c');
    for (let x = tx - 12; x < tx + 12; x += 3) P.rect(x, wb - 31, 1, 31, '#24201a');
    for (let y = wb - 24; y < wb; y += 4) P.rect(tx - 13, y, 26, 0.6, '#24201a');
    P.rect(tx - 16, wb - 34, 32, 2, '#a89e8a');
    // the district: a church with a gold onion spire, timbered houses
    const ch = W * 0.2;
    P.box(ch - 6, F - 48, 12, 48, '#e0d4bc');
    P.ellipse(ch, F - 52, 6.5, 6, '#c8962a'); P.ellipse(ch - 2, F - 54, 2.5, 2.5, '#f0c860'); P.poly([[ch - 3, F - 57], [ch, F - 64], [ch + 3, F - 57]], '#c8962a');
    P.rect(ch - 0.5, F - 68, 1, 5, '#3a3a3a'); P.rect(ch - 2, F - 66, 4, 1, '#3a3a3a');
    P.ellipse(ch, F - 40, 2.5, 3, '#4a3a2a'); P.ellipse(ch, F - 28, 3, 3, '#f4f0e8'); P.rect(ch - 0.2, F - 30, 0.4, 2, '#2a2a2a');
    for (let x = -4; x < W;) {
      const w = 13 + rng() * 9, h = 12 + rng() * 10;
      if (Math.abs(x + w / 2 - ch) < 10) { x += w + 1; continue; }
      P.box(x, F - h, w, h, '#ece0c6');
      for (let k = 0; k < 3; k++) P.rect(x + (w / 3) * k, F - h, 1, h, '#7a5434');
      P.rect(x, F - h * 0.55, w, 1, '#7a5434');
      const roof = rng() < 0.5 ? '#b8603a' : '#9a4a34';
      P.poly([[x - 1.5, F - h], [x + w / 2, F - h - 8], [x + w + 1.5, F - h]], roof);
      P.poly([[x + w / 2, F - h - 8], [x + w + 1.5, F - h], [x + w * 0.7, F - h]], shadeHex(roof, -0.3));
      if (rng() < 0.5) P.rect(x + w * 0.7, F - h - 9, 2.5, 5, '#6a5a4a');
      P.rect(x + 2.5, F - h + 3, 2.5, 3, '#4a5a6a'); P.rect(x + w - 5, F - h + 3, 2.5, 3, '#4a5a6a');
      x += w + 1.5;
    }
    for (const lx of [W * 0.04, W * 0.97]) { P.rect(lx, F - 30, 1.5, 30, '#2a2a2a'); P.rect(lx - 2, F - 34, 5.5, 5, '#3a3a3a'); P.rect(lx - 1, F - 33, 3.5, 3, '#ffe0a0'); }
    P.box(W * 0.9, F - 7, 8, 7, '#8a6a42'); P.box(W * 0.92, F - 13, 6, 6, '#9a7a4a');
    GROUNDS.cobble(P, W, H, F, ['#bcae98', '#8e8270'], rng);
  },

  // Tokyo-3 (Evangelion): sunset over the Hakone ring of mountains, the fortress city's
  // slab towers, some risen, some still retracting into their shafts on guide rails, the
  // high-voltage pylons and cables, and Eva Unit-01 standing among the buildings.
  tokyo3(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#2a1e5a', '#6a2a62', '#d8504a', '#ff9a50', '#ffc878']);
    sun(P, W * 0.3, F - 34, 10);
    range(P, W, F - 30, 28, 0.011, '#6a3a5a', 0.6, '#c06a6a');
    range(P, W, F - 22, 16, 0.02, '#46284e', 2.2, '#7a4a5a');
    for (let x = 0; x < W;) { const w = 5 + rng() * 8, h = 18 + rng() * 34; P.rect(x, F - h, w, h, '#4e3458'); P.rect(x, F - h, w, 0.6, '#c06a6a'); x += w + 0.5; } // far towers
    P.haze(F - 60, F, W, '#ff9a7a', 0.3);
    const ex = W * 0.76;
    for (let x = -2; x < W;) { // near towers: risen slabs, and some still in their shafts
      const w = 10 + rng() * 12, risen = rng() < 0.75, h = risen ? 30 + rng() * (F * 0.45) : 10 + rng() * 14;
      if (Math.abs(x + w / 2 - ex) < 20) { x += w + 1; continue; }
      const c = rng() < 0.5 ? '#261c38' : '#302444';
      if (!risen) { // a retracting tower: guide rails left standing above its roof
        for (const gx of [x, x + w - 1.5]) { P.rect(gx, F - h - 22, 1.5, h + 22, '#3e3050'); for (let y = F - h - 20; y < F - h; y += 3) P.rect(gx, y, 1.5, 0.5, '#5a4670'); }
        P.rect(x + 1.5, F - h - 22, w - 3, 1.2, '#3e3050');
      }
      P.box(x, F - h, w, h, c, { light: 0.14, dark: -0.25 });
      P.rect(x, F - h, w, 1, '#ff9a6a');
      for (let y = F - h + 3; y < F - 2; y += 6) P.rect(x + 1, y, w - 2, 0.6, shadeHex(c, 0.12));
      windows(P, x + 1.5, F - h + 3, w - 3, h - 5, rng() < 0.5 ? '#ffd86a' : '#ff9a4a', rng, 0.3, 3.5);
      if (risen && rng() < 0.5) { P.rect(x + w / 2, F - h - 6, 0.7, 6, '#4a3a5a'); P.px(x + w / 2, F - h - 6.5, '#ff3a3a'); }
      x += w + 1.5;
    }
    unit01(P, ex, F - 1, F - 6);
    for (const bx of [ex - 30, ex + 22]) { const h = 24 + rng() * 10; P.box(bx, F - h, 11, h, '#1e1630', { light: 0.12, dark: -0.25 }); P.rect(bx, F - h, 11, 1, '#ff9a6a'); windows(P, bx + 1.5, F - h + 3, 8, h - 5, '#ffd86a', rng, 0.3, 3.5); }
    // high-voltage pylons and their cables
    const pylon = (px, h) => {
      const top = F - h;
      for (const s of [-1, 1]) line(P, px + s * 7, F, px + s * 2, top, '#241a30', 1);
      for (let y = top + 4, k = 0; y < F - 2; y += 6, k++) { const w0 = 2 + (y - top) / h * 5, w1 = 2 + (y + 6 - top) / h * 5; line(P, px - w0, y, px + w1, y + 6, '#241a30'); line(P, px + w0, y, px - w1, y + 6, '#241a30'); }
      for (const [y, w] of [[top + 3, 11], [top + 10, 9], [top + 17, 7]]) { P.rect(px - w, y, w * 2, 1, '#241a30'); P.rect(px - w, y + 1, 0.6, 2, '#5a4a6a'); P.rect(px + w - 0.6, y + 1, 0.6, 2, '#5a4a6a'); }
      P.rect(px - 0.5, top - 4, 1, 4, '#241a30');
    };
    pylon(W * 0.05, 76); pylon(W * 0.42, 66);
    for (const [y0, y1, w0, w1] of [[F - 73, F - 63, 11, 11], [F - 66, F - 56, 9, 9], [F - 59, F - 49, 7, 7]]) { cable(P, W * 0.05 + w0, y0 + 1, W * 0.42 - w1, y1 + 1, 7, '#241a30'); cable(P, -2, y0 + 4, W * 0.05 - w0, y0 + 1, 1.5, '#241a30'); cable(P, W * 0.42 + w1, y1 + 1, W * 0.64, y1 + 18, 5, '#241a30'); }
    GROUNDS.asphalt(P, W, H, F, ['#3a3644', '#55505f']);
  },
};
