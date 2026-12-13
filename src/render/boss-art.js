// Boss sprites, painted in art pixels (same grid as the 64x64 characters).
// Every body part is its own layer: it gets a darker sel-out edge and rim light from
// the upper left automatically, so simple shapes read as shaded volumes. Details
// (eyes, teeth, markings) are painted on top unshaded. A dark outline goes around
// the finished silhouette, like the character sprites.
//
// bossFrame(def, { frame, pose, armor }) returns a cached canvas of def.size.
// pose: idle | wind (winding up a special) | stagger. frame: 0..FRAMES-1 (idle loop).

export const FRAMES = 8;
const OUTLINE = [20, 12, 30];
const TAU = Math.PI * 2;

function rgb(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(c, t, k) { return c.map((v, i) => Math.round(v + (t[i] - v) * k)); }
const SHADOW = [26, 16, 48], LIGHT = [255, 244, 216];

class Layer {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.ctx = this.canvas.getContext('2d');
  }
  rect(x, y, w, h, c) {
    const x0 = Math.round(x), y0 = Math.round(y), x1 = Math.round(x + w), y1 = Math.round(y + h);
    if (x1 <= x0 || y1 <= y0) return;
    this.ctx.fillStyle = c;
    this.ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  }
  px(x, y, c) { this.rect(x, y, 1, 1, c); }
  ell(cx, cy, rx, ry, c) {
    if (rx <= 0 || ry <= 0) return;
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      this.rect(Math.round(cx - half), y, Math.round(cx + half) - Math.round(cx - half), 1, c);
    }
  }
  poly(pts, c) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const py = y + 0.5, xs = [];
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py)) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi);
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) this.rect(Math.round(xs[k]), y, Math.round(xs[k + 1]) - Math.round(xs[k]), 1, c);
    }
  }
  // a tapered stroke: circles stamped along a line, radius r0 -> r1
  limb(x0, y0, x1, y1, r0, r1, c) {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const r = r0 + (r1 - r0) * t;
      this.ell(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, c);
    }
  }
  // a chain of points (a tail, a neck): [[x, y, r], ...]
  chain(pts, c) {
    for (let i = 0; i + 1 < pts.length; i++) this.limb(...pts[i].slice(0, 2), ...pts[i + 1].slice(0, 2), pts[i][2], pts[i + 1][2], c);
  }
  line(x0, y0, x1, y1, c) {
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) this.px(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n, c);
  }
  tri(x0, y0, x1, y1, x2, y2, c) { this.poly([[x0, y0], [x1, y1], [x2, y2]], c); }
  star(cx, cy, r, inner, n, c, rot = -Math.PI / 2) {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = rot + (i * Math.PI) / n, rr = i % 2 ? inner : r;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    this.poly(pts, c);
  }
  // Volume: sel-out on the silhouette edge, core shadow on the lower right, rim light on the upper left.
  shade({ light = 0.22, dark = 0.3, sel = 0.45, depth = 2 } = {}) {
    const { w, h } = this;
    const img = this.ctx.getImageData(0, 0, w, h), d = img.data;
    const a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3]);
    const out = new Uint8ClampedArray(d);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 128) continue;
      const c = [d[i], d[i + 1], d[i + 2]];
      let r = c;
      if (!a(x + 1, y) || !a(x, y + 1) || !a(x - 1, y) || !a(x, y - 1)) r = mix(c, SHADOW, (!a(x - 1, y) || !a(x, y - 1)) ? sel * 0.55 : sel);
      else if (!a(x + depth, y + depth) || !a(x + depth + 1, y + 1) || !a(x + 1, y + depth + 1)) r = mix(c, SHADOW, dark);
      else if (!a(x - depth, y - depth) || !a(x - depth, y - 1)) r = mix(c, LIGHT, light);
      out[i] = r[0]; out[i + 1] = r[1]; out[i + 2] = r[2];
    }
    img.data.set(out);
    this.ctx.putImageData(img, 0, 0);
  }
}

class Art {
  constructor(w, h) {
    this.w = w; this.h = h;
    this.main = new Layer(w, h);
  }
  part(fn, opts) {
    const L = new Layer(this.w, this.h);
    fn(L);
    L.shade(opts);
    this.main.ctx.drawImage(L.canvas, 0, 0);
  }
  detail(fn) { fn(this.main); }
  finish() {
    const { w, h } = this;
    const ctx = this.main.ctx;
    const img = ctx.getImageData(0, 0, w, h), d = img.data;
    const a = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[(y * w + x) * 4 + 3]);
    const edge = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (a(x, y) >= 100) continue;
      if (a(x + 1, y) >= 160 || a(x - 1, y) >= 160 || a(x, y + 1) >= 160 || a(x, y - 1) >= 160) edge.push((y * w + x) * 4);
    }
    for (const i of edge) { d[i] = OUTLINE[0]; d[i + 1] = OUTLINE[1]; d[i + 2] = OUTLINE[2]; d[i + 3] = 255; }
    ctx.putImageData(img, 0, 0);
    return this.main.canvas;
  }
}

// ---------- shared bits ----------
function teethRow(L, x0, x1, y, dir, size, c = '#f4f0e0', step = 4) {
  for (let x = x0; x <= x1 - step + 1; x += step) L.tri(x, y, x + step - 1, y, x + (step - 1) / 2, y + dir * size, c);
}
function dizzy(L, cx, cy, r, f) {
  for (let i = 0; i < 3; i++) {
    const a = (f / FRAMES) * TAU + (i * TAU) / 3;
    L.star(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.35, 3, 1.2, 4, '#ffe14a');
  }
}
function xEye(L, x, y, s, c) {
  for (let i = -s; i <= s; i++) { L.px(x + i, y + i, c); L.px(x + i, y - i, c); }
}
// an open hand, fingers along `ang` (radians); used by the Hand Demon
function hand(L, x, y, ang, s, c) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const at = (u, v) => [x + ca * u - sa * v, y + sa * u + ca * v];
  const gap = '#3e5a32';
  for (let i = -1.5; i <= 1.5; i++) { // fingers, longest in the middle
    const [ax, ay] = at(3 * s, i * 2.7 * s), [bx, by] = at((11 - Math.abs(i) * 1.8) * s, i * 3.2 * s);
    L.limb(ax, ay, bx, by, 1.5 * s, 1.2 * s, c);
    const [gx, gy] = at(7 * s, (i + 0.5) * 2.9 * s);
    if (i < 1.5) L.px(gx, gy, gap);
  }
  const [tx, ty] = at(1 * s, -4.5 * s), [ux, uy] = at(5 * s, -9 * s);
  L.limb(tx, ty, ux, uy, 1.6 * s, 1.2 * s, c);
  L.ell(x, y, 4.6 * s, 4.6 * s, c);
  for (let i = -1; i <= 1; i++) { const [nx, ny] = at(4 * s, i * 2.7 * s + 1.3 * s); L.px(nx, ny, gap); } // knuckle creases
}

// ---------- the bosses ----------
const DRAW = {
  // Sea King: a giant serpent rearing out of the sea, jaws open
  seaKing(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const TEAL = '#2f8f86', BELLY = '#ead79c', FIN = '#8a4ab8';
    const neck = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      neck.push([cx + 26 - t * 24 + Math.sin(t * 3.2 + (f / FRAMES) * TAU) * 5 * (1 - t * 0.6), H - 6 - t * (H - 52), 17 - t * 5]);
    }
    const [hx0, hy0] = neck[neck.length - 1];
    const hx = hx0 - 6 + (stag ? 4 : 0), hy = hy0 - 14 + (stag ? 5 : 0) + s * 1.5;
    A.part((L) => { // dorsal fin along the neck and crest behind the head
      for (const [x, y, r] of neck.slice(1)) L.tri(x + r * 0.6, y - 4, x + r + 9, y - 1, x + r * 0.6, y + 5, FIN);
      L.poly([[hx - 4, hy - 12], [hx + 10, hy - 30], [hx + 14, hy - 18], [hx + 26, hy - 32], [hx + 28, hy - 14], [hx + 40, hy - 22], [hx + 34, hy - 2], [hx + 16, hy + 4]], FIN);
    }, { light: 0.3 });
    A.part((L) => L.chain(neck, TEAL));
    A.part((L) => { for (const [x, y, r] of neck) L.ell(x - r * 0.42, y, r * 0.5, r * 0.62, BELLY); }, { sel: 0.3 });
    A.detail((L) => {
      for (const [x, y, r] of neck) { L.rect(x - r * 0.8, y, r * 0.75, 1, '#b8a26a'); L.ell(x + r * 0.35, y - r * 0.3, 2, 1.5, '#1f6a64'); }
    });
    const open = wind ? 15 : stag ? 11 : 6 + s * 2;
    A.detail((L) => L.poly([[hx - 4, hy + 6], [hx - 50, hy + 4], [hx - 46, hy + 8 + open], [hx - 2, hy + 16]], '#7a1a2a')); // mouth inside
    if (wind) A.detail((L) => { L.ell(hx - 30, hy + 7 + open / 2, 7, 6, '#9ae8ff'); L.ell(hx - 31, hy + 6 + open / 2, 4, 3, '#ffffff'); });
    A.part((L) => { // lower jaw
      L.poly([[hx, hy + 8], [hx - 46, hy + 4 + open], [hx - 48, hy + 10 + open], [hx - 6, hy + 20]], TEAL);
      L.poly([[hx - 8, hy + 12], [hx - 44, hy + 7 + open], [hx - 44, hy + 10 + open], [hx - 10, hy + 18]], BELLY);
    });
    A.part((L) => { // skull and upper jaw
      L.ell(hx + 6, hy, 22, 15, TEAL);
      L.poly([[hx - 6, hy - 10], [hx - 50, hy - 2], [hx - 56, hy + 4], [hx - 50, hy + 7], [hx - 4, hy + 10]], TEAL);
    });
    A.detail((L) => {
      teethRow(L, hx - 50, hx - 8, hy + 6, 1, 4);
      teethRow(L, hx - 44, hx - 8, hy + 7 + open - 3, -1, 3);
      L.px(hx - 53, hy, '#0e2a28'); L.px(hx - 52, hy, '#0e2a28');
      for (let i = 0; i < 3; i++) L.line(hx - 48 + i * 3, hy + 6, hx - 58 + i * 2, hy + 16 + i * 3 + s, '#f0a0c0'); // barbels
      if (stag) { xEye(L, hx + 2, hy - 4, 2, '#1a1a24'); dizzy(L, hx + 4, hy - 20, 12, f); }
      else {
        L.ell(hx + 2, hy - 4, 5, 4, wind ? '#ff5a4a' : '#ffd23a');
        L.rect(hx + 1.5, hy - 7, 1.5, 7, '#1a1a24');
        L.px(hx, hy - 6, '#ffffff');
      }
      L.poly([[hx - 6, hy - 10], [hx + 9, hy - 12], [hx + 8, hy - 9], [hx - 4, hy - 7]], '#1c4a46'); // brow
      for (let i = 0; i < 5; i++) L.ell(hx + 14 + (i % 2) * 5, hy - 2 + i * 2.5, 1.5, 1, '#1f6a64');
      // foam where it breaks the surface
      for (let i = 0; i < 9; i++) { const x = cx + 26 - 30 + i * 7.5, y = H - 5 + Math.sin(i * 1.7 + f) * 1.5; L.ell(x, y, 6, 3, i % 2 ? '#d8f4ff' : '#ffffff'); }
    });
  },

  // Shukaku: the sand tanuki, blue seal markings, star pupils, a huge tail
  shukaku(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const SAND = '#d8b478', MARK = '#2a3a7a';
    const tail = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; tail.push([cx + 30 + t * 30 + Math.sin(t * 2 + s) * 4, H - 22 - t * 74, 15 - t * 9]); }
    A.part((L) => L.chain(tail, SAND));
    A.detail((L) => { for (let i = 2; i < tail.length - 1; i += 2) { const [x, y, r] = tail[i]; L.rect(x - r, y, r * 2, 2, MARK); } });
    A.part((L) => { L.ell(cx - 22, H - 9, 13, 8, SAND); L.ell(cx + 22, H - 9, 13, 8, SAND); }); // feet
    A.part((L) => { L.ell(cx, 74 + s, 40, 32, SAND); L.ell(cx, 40 + s, 30, 26, SAND); });
    A.part((L) => { // ears
      L.tri(cx - 28, 30, cx - 22, 6 + s, cx - 12, 24, SAND);
      L.tri(cx + 28, 30, cx + 22, 6 + s, cx + 12, 24, SAND);
    });
    const armY = wind ? -18 : 0;
    A.part((L) => { // arms
      L.limb(cx - 34, 58, cx - 46, 76 + armY, 9, 7, SAND);
      L.limb(cx + 34, 58, cx + 46, 76 + armY, 9, 7, SAND);
    });
    A.detail((L) => {
      // seal markings: arcs over the belly and face
      for (let r = 12; r <= 30; r += 9) for (let a = -2.7; a < -0.45; a += 0.04) { L.rect(cx + Math.cos(a) * r, 84 + Math.sin(a) * r * 0.8 + s, 2, 2, MARK); }
      for (const sx of [-1, 1]) for (let a = 0; a < 2.2; a += 0.05) L.rect(cx + sx * (30 + Math.sin(a) * 6), 56 + a * 12 + s, 2, 2, MARK);
      for (const sx of [-1, 1]) {
        for (let a = 0; a < 1.6; a += 0.08) L.px(cx + sx * (14 + Math.cos(a) * 12), 44 + Math.sin(a) * 10 + s, MARK);
        L.rect(cx + sx * 30 - 3, 50 + s, 6, 2, MARK); L.rect(cx + sx * 38 - 2, 68 + s, 4, 2, MARK);
        L.tri(cx + sx * 22, 14 + s, cx + sx * 20, 22 + s, cx + sx * 16, 20 + s, MARK);
      }
      // eyes: gold with a black four-point star and black dots
      for (const sx of [-1, 1]) {
        const ex = cx + sx * 11, ey = 34 + s;
        if (stag) { xEye(L, ex, ey, 3, '#1a1a24'); continue; }
        L.ell(ex, ey, 7, 6, '#1a1a24');
        L.ell(ex, ey, 5.5, 4.5, wind ? '#ff8a3a' : '#f4d04a');
        L.star(ex, ey, 4, 1, 4, '#1a1a24', 0);
        for (const [dx, dy] of [[-4, -3], [4, -3], [-4, 3], [4, 3]]) L.px(ex + dx, ey + dy, '#1a1a24');
      }
      // wide jagged mouth
      const m = wind ? 9 : 4 + s;
      L.poly([[cx - 16, 48 + s], [cx + 16, 48 + s], [cx + 12, 50 + m + s], [cx - 12, 50 + m + s]], '#6a1a2a');
      teethRow(L, cx - 15, cx + 15, 48 + s, 1, 3, '#fff8e0', 3);
      if (stag) dizzy(L, cx, 8, 18, f);
      // sand grains drifting off
      for (let i = 0; i < 10; i++) L.px(cx - 50 + ((i * 37 + f * 5) % 100), H - 4 - ((i * 13 + f * 3) % 30), '#e8cc90');
    });
  },

  // Majin Buu (fat form): pink, antenna, black vest with gold trim, white pants, cape
  majinBuu(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const PINK = '#f7a0c6', CAPE = '#4a2a6a', VEST = '#2a2236', GOLD = '#f0c43a', WHITE = '#f4f0f8', BOOT = '#f0c030';
    A.part((L) => L.poly([[cx - 26, 34], [cx + 26, 34], [cx + 46 + s * 2, H - 14], [cx + 30, H - 10], [cx - 30, H - 10], [cx - 46 - s * 2, H - 14]], CAPE));
    A.part((L) => { L.ell(cx - 17, 84, 16, 15, WHITE); L.ell(cx + 17, 84, 16, 15, WHITE); });
    A.part((L) => { L.ell(cx - 19, H - 7, 12, 6, BOOT); L.ell(cx + 19, H - 7, 12, 6, BOOT); L.rect(cx - 27, H - 14, 16, 4, BOOT); L.rect(cx + 11, H - 14, 16, 4, BOOT); });
    A.part((L) => L.ell(cx, 60 + s, 34, 28, PINK));
    A.part((L) => { // open vest
      L.poly([[cx - 22, 36 + s], [cx - 6, 38 + s], [cx - 14, 72 + s], [cx - 33, 66 + s], [cx - 34, 48 + s]], VEST);
      L.poly([[cx + 22, 36 + s], [cx + 6, 38 + s], [cx + 14, 72 + s], [cx + 33, 66 + s], [cx + 34, 48 + s]], VEST);
    }, { light: 0.12 });
    A.detail((L) => {
      L.line(cx - 6, 38 + s, cx - 14, 72 + s, GOLD); L.line(cx - 5, 38 + s, cx - 13, 72 + s, GOLD);
      L.line(cx + 6, 38 + s, cx + 14, 72 + s, GOLD); L.line(cx + 5, 38 + s, cx + 13, 72 + s, GOLD);
      L.rect(cx - 32, 74 + s, 64, 6, '#22202c'); // belt with the M buckle
      L.rect(cx - 6, 73 + s, 12, 8, GOLD);
      L.rect(cx - 4, 75 + s, 1, 4, '#22202c'); L.rect(cx + 3, 75 + s, 1, 4, '#22202c'); L.px(cx - 3, 76 + s, '#22202c'); L.px(cx + 2, 76 + s, '#22202c'); L.rect(cx - 1, 77 + s, 2, 1, '#22202c');
    });
    const wave = wind ? -26 : s * 4;
    A.part((L) => { // arms with white gloves
      L.limb(cx - 30, 46 + s, cx - 44, 62 + wave, 9, 8, PINK);
      L.limb(cx + 30, 46 + s, cx + 44, 62 - wave * 0.3, 9, 8, PINK);
    });
    A.part((L) => { L.ell(cx - 45, 66 + wave, 8, 7, WHITE); L.ell(cx + 45, 66 - wave * 0.3, 8, 7, WHITE); L.rect(cx - 50, 58 + wave, 10, 3, GOLD); L.rect(cx + 40, 58 - wave * 0.3, 10, 3, GOLD); });
    A.part((L) => { // head and antenna
      L.ell(cx, 24 + s, 18, 15, PINK);
      L.chain([[cx - 2, 12 + s, 5], [cx + 4, 4 + s, 4], [cx + 13, 1 + s, 3], [cx + 20 + s, 4, 2]], PINK);
    });
    A.detail((L) => {
      for (const dx of [-12, -6, 7, 13]) L.px(cx + dx, 14 + s + Math.abs(dx) * 0.2, '#b04a7a'); // head holes
      if (stag) { xEye(L, cx - 7, 22 + s, 2, '#1a1a24'); xEye(L, cx + 7, 22 + s, 2, '#1a1a24'); dizzy(L, cx, 4, 16, f); }
      else if (wind) { L.ell(cx - 7, 22 + s, 2, 2.5, '#1a1a24'); L.ell(cx + 7, 22 + s, 2, 2.5, '#1a1a24'); L.px(cx - 8, 21 + s, '#ffffff'); L.px(cx + 6, 21 + s, '#ffffff'); }
      else for (const ex of [cx - 7, cx + 7]) { L.rect(ex - 3, 22 + s, 6, 1, '#1a1a24'); L.px(ex - 3, 23 + s, '#1a1a24'); L.px(ex + 2, 23 + s, '#1a1a24'); }
      L.ell(cx - 11, 27 + s, 2.5, 1.2, '#ff7aa8'); L.ell(cx + 11, 27 + s, 2.5, 1.2, '#ff7aa8');
      L.ell(cx, 31 + s, wind ? 5 : 6, wind ? 4 : 2.5, '#8a1a3a'); L.rect(cx - 4, 30 + s, 8, 1, '#ffffff');
      if (wind) { L.ell(cx - 50, 50 + wave * 0.1, 5, 5, '#ff9ad0'); L.ell(cx - 50, 50 + wave * 0.1, 2.5, 2.5, '#ffffff'); } // candy beam charge
    });
  },

  // Mewtwo: pale body, purple tail and belly, tube from skull to spine, psychic orb
  mewtwo(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const BODY = '#ddd4ea', PURPLE = '#8a58b8';
    const tail = [];
    for (let i = 0; i <= 10; i++) { const t = i / 10; tail.push([cx + 6 + t * 34, 78 + Math.sin(t * Math.PI) * 18 - t * 30 + Math.sin(t * 4 + (f / FRAMES) * TAU) * 4, 8 - t * 4]); }
    A.part((L) => L.chain(tail, PURPLE));
    A.part((L) => { // legs
      L.ell(cx - 13, 78, 11, 13, BODY); L.ell(cx + 13, 78, 11, 13, BODY);
      L.limb(cx - 15, 86, cx - 18, H - 8, 6, 5, BODY); L.limb(cx + 15, 86, cx + 18, H - 8, 6, 5, BODY);
      L.ell(cx - 20, H - 5, 6, 3.5, BODY); L.ell(cx + 20, H - 5, 6, 3.5, BODY);
    });
    A.part((L) => { L.ell(cx, 52, 17, 18, BODY); L.poly([[cx - 18, 42], [cx + 18, 42], [cx + 13, 64], [cx - 13, 64]], BODY); });
    A.part((L) => L.ell(cx, 70, 13, 11, PURPLE), { sel: 0.3 });
    A.part((L) => L.chain([[cx + 9, 22, 3], [cx + 17, 26, 3], [cx + 15, 36, 3], [cx + 9, 42, 3]], BODY)); // the tube
    const lift = wind ? -16 : s * 2;
    A.part((L) => { // arms
      L.limb(cx - 16, 42, cx - 28, 56 + lift, 4.5, 3.5, BODY); L.limb(cx - 28, 56 + lift, cx - 20, 68 + lift * 1.6, 3.5, 3, BODY);
      L.limb(cx + 16, 42, cx + 28, 56 + lift, 4.5, 3.5, BODY); L.limb(cx + 28, 56 + lift, cx + 20, 68 + lift * 1.6, 3.5, 3, BODY);
      L.ell(cx - 19, 70 + lift * 1.6, 4, 4, BODY); L.ell(cx + 19, 70 + lift * 1.6, 4, 4, BODY);
    });
    A.part((L) => { // head with blunt horns
      L.ell(cx, 22, 12, 11, BODY);
      L.poly([[cx - 10, 16], [cx - 14, 4], [cx - 9, 3], [cx - 5, 13]], BODY);
      L.poly([[cx + 10, 16], [cx + 14, 4], [cx + 9, 3], [cx + 5, 13]], BODY);
      L.ell(cx, 29, 7, 4, BODY);
    });
    A.detail((L) => {
      if (stag) { xEye(L, cx - 5, 21, 2, '#3a2a4a'); xEye(L, cx + 5, 21, 2, '#3a2a4a'); dizzy(L, cx, 2, 14, f); }
      else for (const sx of [-1, 1]) {
        L.poly([[cx + sx * 2, 21], [cx + sx * 8, 18], [cx + sx * 8, 23], [cx + sx * 3, 23]], '#ffffff');
        L.rect(cx + sx * 5 - 1.5, 19.5, 3, 3, wind ? '#3ae8ff' : '#8a2ad8');
        L.line(cx + sx * 2, 18, cx + sx * 9, 16, '#5a4a6a');
      }
      L.rect(cx - 2, 30, 4, 1, '#8a7a9a');
      // a psychic orb between the hands
      const oy = 68 + lift * 1.6, r = wind ? 9 : 5 + s;
      L.ell(cx, oy, r + 2, r + 2, 'rgba(160,110,255,0.45)');
      L.ell(cx, oy, r, r, wind ? '#2a1a4a' : '#6a3ad8');
      L.ell(cx - r * 0.3, oy - r * 0.3, r * 0.35, r * 0.35, '#e0c8ff');
    });
  },

  // Nomu: black hulk, exposed brain, beak full of teeth, bulging eyes
  nomu(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const SKIN = '#34324a', BRAIN = '#e8a0a8';
    A.part((L) => { L.limb(cx - 16, 84, cx - 20, H - 8, 10, 9, SKIN); L.limb(cx + 16, 84, cx + 20, H - 8, 10, 9, SKIN); L.ell(cx - 22, H - 5, 11, 5, SKIN); L.ell(cx + 22, H - 5, 11, 5, SKIN); });
    A.part((L) => L.rect(cx - 26, 78, 52, 10, '#2a3a3a'), { light: 0.1 }); // shorts
    A.part((L) => { L.ell(cx, 60 + s, 34, 26, SKIN); L.ell(cx, 80, 22, 10, SKIN); });
    A.detail((L) => {
      L.line(cx, 46 + s, cx, 82, '#24223a');
      for (let y = 66; y < 82; y += 5) { L.rect(cx - 10, y + s * 0.5, 9, 1, '#24223a'); L.rect(cx + 2, y + s * 0.5, 9, 1, '#24223a'); }
      L.poly([[cx - 26, 52 + s], [cx - 2, 50 + s], [cx - 2, 60 + s], [cx - 22, 62 + s]], '#3e3c58');
      L.poly([[cx + 26, 52 + s], [cx + 2, 50 + s], [cx + 2, 60 + s], [cx + 22, 62 + s]], '#3e3c58');
    });
    const up = wind ? -30 : 0;
    A.part((L) => { // huge arms
      L.ell(cx - 40, 52 + s, 14, 16, SKIN); L.ell(cx + 40, 52 + s, 14, 16, SKIN);
      L.limb(cx - 44, 62, cx - 50, 84 + up, 12, 11, SKIN);
      L.limb(cx + 44, 62, cx + 50, 84, 12, 11, SKIN);
      L.ell(cx - 51, 92 + up, 11, 10, SKIN); L.ell(cx + 51, 92, 11, 10, SKIN);
    });
    A.part((L) => L.ell(cx, 32 + s, 16, 14, SKIN));
    A.part((L) => L.ell(cx, 20 + s, 19, 12, BRAIN), { light: 0.3 });
    A.detail((L) => {
      for (let i = 0; i < 6; i++) for (let x = -14; x <= 14; x++) if ((x + i * 3) % 7 < 4) L.px(cx + x, 13 + i * 2.6 + Math.sin(x * 0.8 + i) * 1.2 + s, '#b8606a');
      L.rect(cx - 15, 27 + s, 30, 2, '#24223a'); // where the brain meets the skull
      // the beak: a wide mouth of teeth
      const m = wind ? 6 : 2;
      L.ell(cx, 42 + s, 14, 6 + m / 2, '#5a1a2a');
      for (let x = -12; x <= 12; x += 3) { L.rect(cx + x, 38 + s, 2, 4, '#f4ecd8'); L.rect(cx + x + 1, 43 + m + s, 2, 3, '#f4ecd8'); }
      L.rect(cx - 13, 42 + m / 2 + s, 26, 1, '#3a0a1a');
      if (stag) { xEye(L, cx - 8, 32 + s, 2, '#ffffff'); xEye(L, cx + 8, 32 + s, 2, '#ffffff'); dizzy(L, cx, 4, 18, f); }
      else {
        L.ell(cx - 8, 32 + s, 4.5, 4.5, '#ffffff'); L.ell(cx + 9, 31 + s, 4, 4.5, '#ffffff');
        L.px(cx - 9 + (f % 2), 32 + s, '#1a1a24'); L.px(cx + 10, 30 + s, '#1a1a24');
      }
    });
  },

  // Tiamat Shard: a burning fragment of the comet with a glowing core
  tiamat(A, { f, pose, W, H }) {
    const cx = W / 2 - 6, cy = H / 2 + 12, wind = pose === 'wind', stag = pose === 'stagger';
    A.detail((L) => { // the trail streaming up and back: pink halo, cyan body, white-hot core
      const N = 40;
      for (const [col, wk, ak] of [['255,138,208', 1, 0.45], ['122,200,255', 0.7, 0.8], ['236,250,255', 0.35, 1]]) {
        for (let i = N; i >= 0; i--) {
          const t = i / N, x = cx + 6 + t * 56, y = cy - 6 - t * 48;
          const r = (20 * Math.pow(1 - t, 1.1) + 1.5) * wk;
          L.ell(x + Math.sin(t * 9 + f) * 1.2 * t, y, r, r * 0.8, `rgba(${col},${(ak * (1 - t * 0.85)).toFixed(2)})`);
        }
      }
    });
    const rot = (f / FRAMES) * (TAU / 6);
    const rock = [];
    for (let i = 0; i < 9; i++) { const a = rot + (i / 9) * TAU, r = 26 + ((i * 7) % 5) * 1.6; rock.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.92]); }
    A.part((L) => L.poly(rock, '#4a4868'));
    A.detail((L) => {
      // glowing cracks and the core
      for (let i = 0; i < 9; i += 2) L.line(cx, cy, (cx + rock[i][0]) / 2 + 2, (cy + rock[i][1]) / 2, i % 4 ? '#ff8ad0' : '#8ae8ff');
      const pulse = wind ? 9 : stag ? 4 : 6 + Math.sin((f / FRAMES) * TAU) * 1.5;
      L.ell(cx, cy, pulse + 3, pulse + 2, 'rgba(255,140,210,0.55)');
      L.ell(cx, cy, pulse, pulse * 0.8, wind ? '#ffffff' : '#ffb0e0');
      L.ell(cx, cy, pulse * 0.45, pulse * 0.6, stag ? '#8a8aa8' : '#ff3a8a');
      for (let i = 0; i < 4; i++) { const a = rot * 2 + i * 1.6; L.ell(cx + Math.cos(a) * 38, cy + Math.sin(a) * 18, 3, 2.5, '#5a5878'); L.px(cx + Math.cos(a) * 38 - 1, cy + Math.sin(a) * 18 - 1, '#9a98b8'); }
      if (stag) dizzy(L, cx, cy - 34, 16, f);
    });
  },

  // No-Face, gorged: a black bulk with the white mask and a gaping belly mouth
  noFace(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const BODY = '#26222e';
    A.part((L) => { L.ell(cx, 72 + s, 44 + s, 36, BODY); L.ell(cx, 36, 22, 28, BODY); L.ell(cx, H - 10, 40, 10, BODY); }, { light: 0.15 });
    const reach = wind ? -10 : s * 3;
    A.part((L) => { L.limb(cx - 38, 58, cx - 52, 74 + reach, 6, 4, BODY); L.limb(cx + 38, 58, cx + 52, 74 - reach, 6, 4, BODY); }, { light: 0.15 });
    A.part((L) => L.ell(cx, 30, 12, 16, '#f2eee4'), { sel: 0.25, light: 0.1 });
    A.detail((L) => {
      for (const sx of [-1, 1]) {
        const ex = cx + sx * 5;
        if (stag) xEye(L, ex, 26, 2, '#1a1a24');
        else { L.ell(ex, 26, 3, 1.8, '#1a1a24'); if (wind) L.px(ex, 26, '#ff4a4a'); }
        L.tri(ex - 2, 22, ex + 2, 22, ex, 17, '#8a5aa8');
        L.tri(ex - 2, 30, ex + 2, 30, ex, 35, '#8a5aa8');
      }
      L.rect(cx - 2, 39, 4, 1, '#5a4a5a');
      // belly mouth with teeth and tongue
      const m = wind ? 22 : 12 + s * 2;
      L.ell(cx, 76 + s, 26, m / 2 + 2, '#5a0a1a');
      L.ell(cx + 4, 80 + s + m * 0.2, 12, 4, '#c84a5a');
      teethRow(L, cx - 24, cx + 24, 76 + s - m / 2, 1, 5, '#f0e8c8', 6);
      teethRow(L, cx - 21, cx + 21, 76 + s + m / 2, -1, 4, '#f0e8c8', 6);
      if (stag) dizzy(L, cx, 4, 16, f);
      for (let i = 0; i < 5; i++) L.px(cx - 50 + ((i * 29 + f * 7) % 100), 20 + ((i * 17 + f * 5) % 70), '#ffd84a'); // gold dust
    });
  },

  // Hand Demon: a green hulk wrapped in hands, the neck circled by them
  handDemon(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    const SKIN = '#6f8f5c', HAND = '#86a670';
    const grab = wind ? 10 : s * 3;
    A.part((L) => { // long arms of hands reaching to the ground
      L.chain([[cx - 34, 52, 10], [cx - 52, 66, 8], [cx - 60 - grab, 88, 7]], SKIN);
      L.chain([[cx + 34, 52, 10], [cx + 52, 66, 8], [cx + 60 + grab, 88, 7]], SKIN);
    });
    A.part((L) => hand(L, cx - 58 - grab, H - 14, Math.PI / 2 + 0.3, 1.5, HAND), { sel: 0.5 });
    A.part((L) => hand(L, cx + 58 + grab, H - 14, Math.PI / 2 - 0.3, 1.5, HAND), { sel: 0.5 });
    A.part((L) => { L.ell(cx, 70 + s, 42, 32, SKIN); L.ell(cx - 16, H - 8, 13, 7, SKIN); L.ell(cx + 16, H - 8, 13, 7, SKIN); });
    for (const [x, y, a] of [[-26, 74, 2.5], [28, 72, 0.6], [-4, 92, 1.7], [24, 92, 1.1], [-36, 54, 3.7], [38, 52, -0.7], [6, 66, -1.2]]) { // hands all over the body
      A.part((L) => hand(L, cx + x, y + s, a, 1.05, HAND), { sel: 0.5, light: 0.3 });
    }
    A.part((L) => { L.ell(cx - 4, 30 + s, 18, 17, SKIN); L.tri(cx - 18, 20 + s, cx - 26, 4 + s, cx - 12, 14 + s, '#5a6a48'); L.tri(cx + 8, 16 + s, cx + 14, 2 + s, cx + 14, 16 + s, '#5a6a48'); });
    for (let i = 0; i < 4; i++) { // hands gripping the neck (its weak point)
      A.part((L) => hand(L, cx - 18 + i * 11, 49 + s + (i % 2) * 2, -Math.PI / 2 + (i - 1.5) * 0.4, 0.95, HAND), { sel: 0.5, light: 0.3 });
    }
    A.detail((L) => {
      if (stag) { xEye(L, cx - 11, 28 + s, 2, '#1a1a24'); xEye(L, cx + 3, 28 + s, 2, '#1a1a24'); dizzy(L, cx - 4, 2, 16, f); }
      else for (const ex of [cx - 11, cx + 3]) { L.ell(ex, 28 + s, 4, 3.5, '#f4e04a'); L.rect(ex - 0.5, 25 + s, 1.5, 6, '#b81a2a'); }
      const m = wind ? 6 : 3;
      L.ell(cx - 4, 39 + s, 9, m, '#4a0a1a');
      teethRow(L, cx - 12, cx + 4, 39 + s - m, 1, 3, '#f0e8d0', 3);
      for (let y = 60; y < 96; y += 9) L.line(cx - 14, y + s, cx - 6, y + 4 + s, '#4a6a3a');
    });
  },

  // Armored Titan: hardened bone-white plates over red muscle, blonde hair at the back
  armoredTitan(A, { f, pose, W, H, armor }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU) * 0.8, wind = pose === 'wind', stag = pose === 'stagger';
    const MUSCLE = '#b8483a', PLATE = '#e9dcc0', HAIR = '#e8c870';
    const lean = wind ? 4 : 0;
    A.part((L) => { // legs
      L.limb(cx - 14, 76, cx - 22, H - 10, 10, 8, MUSCLE); L.limb(cx + 14, 76, cx + 22, H - 10, 10, 8, MUSCLE);
      L.ell(cx - 24, H - 5, 10, 5, MUSCLE); L.ell(cx + 24, H - 5, 10, 5, MUSCLE);
    });
    A.part((L) => { L.poly([[cx - 30, 30 + lean], [cx + 30, 30 + lean], [cx + 22, 80], [cx - 22, 80]], MUSCLE); L.ell(cx, 80, 22, 8, MUSCLE); });
    const fwd = wind ? -10 : s * 2;
    A.part((L) => { // arms
      L.limb(cx - 30, 34 + lean, cx - 38, 58 + fwd, 9, 8, MUSCLE); L.limb(cx - 38, 58 + fwd, cx - 34, 80 + fwd, 8, 7, MUSCLE);
      L.limb(cx + 30, 34 + lean, cx + 38, 58 - fwd, 9, 8, MUSCLE); L.limb(cx + 38, 58 - fwd, cx + 34, 80 - fwd, 8, 7, MUSCLE);
      L.ell(cx - 34, 84 + fwd, 8, 7, MUSCLE); L.ell(cx + 34, 84 - fwd, 8, 7, MUSCLE);
    });
    A.detail((L) => { for (let i = 0; i < 6; i++) L.line(cx - 20 + i * 8, 40 + lean, cx - 16 + i * 6, 76, '#8a2a24'); }); // muscle fibre
    if (armor) {
      A.part((L) => { // hardened plates
        L.poly([[cx - 26, 32 + lean], [cx - 2, 34 + lean], [cx - 3, 54], [cx - 24, 52]], PLATE);
        L.poly([[cx + 26, 32 + lean], [cx + 2, 34 + lean], [cx + 3, 54], [cx + 24, 52]], PLATE);
        for (let r = 0; r < 3; r++) { L.rect(cx - 13, 57 + r * 7, 12, 5, PLATE); L.rect(cx + 1, 57 + r * 7, 12, 5, PLATE); }
        L.poly([[cx - 42, 50 + fwd], [cx - 32, 48 + fwd], [cx - 28, 78 + fwd], [cx - 40, 80 + fwd]], PLATE);
        L.poly([[cx + 42, 50 - fwd], [cx + 32, 48 - fwd], [cx + 28, 78 - fwd], [cx + 40, 80 - fwd]], PLATE);
        L.ell(cx - 34, 32 + lean, 9, 7, PLATE); L.ell(cx + 34, 32 + lean, 9, 7, PLATE);
        L.poly([[cx - 26, 84], [cx - 16, 84], [cx - 18, H - 14], [cx - 28, H - 14]], PLATE);
        L.poly([[cx + 26, 84], [cx + 16, 84], [cx + 18, H - 14], [cx + 28, H - 14]], PLATE);
      }, { light: 0.25, sel: 0.35 });
      A.detail((L) => { for (const x of [-20, -12, 12, 20]) L.line(cx + x, 36 + lean, cx + x * 0.9, 50, '#b8a888'); });
    } else {
      A.detail((L) => { // shattered: only shards remain
        for (const [x, y] of [[-20, 40], [14, 44], [-34, 30], [30, 60], [-8, 64]]) L.tri(cx + x, y + lean, cx + x + 7, y + lean + 2, cx + x + 2, y + lean + 6, PLATE);
      });
    }
    A.part((L) => { // head: armoured skull
      L.ell(cx, 18 + lean, 14, 15, armor ? PLATE : MUSCLE);
      L.ell(cx + 2, 6 + lean, 12, 6, HAIR);
    }, { light: 0.25 });
    A.detail((L) => {
      const y = 18 + lean;
      L.rect(cx - 12, y - 4, 24, 2, '#8a7a5a'); // brow plate
      if (stag) { xEye(L, cx - 6, y, 2, '#1a1a24'); xEye(L, cx + 6, y, 2, '#1a1a24'); dizzy(L, cx, 0, 14, f); }
      else { L.rect(cx - 9, y - 1, 6, 3, '#1a1a24'); L.rect(cx + 3, y - 1, 6, 3, '#1a1a24'); L.rect(cx - 7, y, 2, 1, wind ? '#ff6a3a' : '#ffd86a'); L.rect(cx + 5, y, 2, 1, wind ? '#ff6a3a' : '#ffd86a'); }
      L.rect(cx - 8, y + 6, 16, 5, '#f8f0e0'); // lipless teeth
      for (let x = -7; x <= 7; x += 2) L.rect(cx + x, y + 6, 1, 5, '#8a7a6a');
      L.line(cx - 12, y - 2, cx - 9, y + 12, '#a8987a'); L.line(cx + 12, y - 2, cx + 9, y + 12, '#a8987a');
      if (wind) for (let i = 0; i < 4; i++) L.ell(cx - 30 + i * 20, 10 + (i % 2) * 6, 5, 3, 'rgba(255,255,255,0.6)'); // steam
    });
  },

  // Ramiel: a rotating blue octahedron; white-hot when charging its beam
  ramiel(A, { f, pose, W, H }) {
    const cx = W / 2, cy = H / 2, wind = pose === 'wind', stag = pose === 'stagger';
    const th = (f / FRAMES) * (Math.PI / 2) + (stag ? 0.3 : 0);
    const R = 40, top = [cx, 6], bot = [cx, H - 6];
    const eq = [0, 1, 2, 3].map((i) => { const a = th + (i * Math.PI) / 2; return { x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * 9, z: Math.sin(a), a }; });
    const faces = [];
    for (let i = 0; i < 4; i++) {
      const p = eq[i], q = eq[(i + 1) % 4], z = (p.z + q.z) / 2, mid = (p.a + q.a) / 2 + (i === 3 ? Math.PI : 0);
      faces.push({ pts: [top, [p.x, p.y], [q.x, q.y]], z, lit: 0.55 + Math.cos(mid + 0.9) * 0.35 + 0.2 });
      faces.push({ pts: [bot, [p.x, p.y], [q.x, q.y]], z, lit: 0.3 + Math.cos(mid + 0.9) * 0.3 });
    }
    faces.sort((a, b) => a.z - b.z);
    const ramp = wind ? ['#8ab8ff', '#d8ecff', '#ffffff'] : ['#163a8a', '#2f7ae0', '#a8d8ff'];
    A.part((L) => { for (const fc of faces) L.poly(fc.pts, fc.lit > 0.8 ? ramp[2] : fc.lit > 0.45 ? ramp[1] : ramp[0]); }, { light: 0.1, dark: 0.12, sel: 0.25 });
    A.detail((L) => {
      for (const fc of faces) if (fc.z > 0) { L.line(...fc.pts[0], ...fc.pts[1], '#d8f0ff'); }
      L.line(eq[0].x, eq[0].y, eq[1].x, eq[1].y, '#c8e4ff');
      if (wind) { L.ell(cx, cy, 10, 10, '#ffffff'); L.ell(cx, cy, 14, 3, 'rgba(255,255,255,0.7)'); }
      if (stag) dizzy(L, cx, 4, 16, f);
    });
  },

  // Fallback for custom worlds: a horned shadow from the Rift
  riftDemon(A, { f, pose, W, H }) {
    const cx = W / 2, s = Math.sin((f / FRAMES) * TAU), wind = pose === 'wind', stag = pose === 'stagger';
    A.part((L) => { L.ell(cx, 56 + s, 34, 34, '#2a1844'); L.ell(cx, H - 10, 30, 8, '#2a1844'); });
    A.part((L) => { L.tri(cx - 24, 34, cx - 36, 4, cx - 12, 26, '#a05aff'); L.tri(cx + 24, 34, cx + 36, 4, cx + 12, 26, '#a05aff'); });
    A.detail((L) => {
      if (stag) { xEye(L, cx - 12, 50, 3, '#ff3b5c'); xEye(L, cx + 12, 50, 3, '#ff3b5c'); dizzy(L, cx, 8, 16, f); }
      else { L.ell(cx - 12, 50 + s, 5, 4, wind ? '#ffffff' : '#ff3b5c'); L.ell(cx + 12, 50 + s, 5, 4, wind ? '#ffffff' : '#ff3b5c'); }
      L.ell(cx, 68 + s, 14, wind ? 7 : 4, '#120a20'); teethRow(L, cx - 13, cx + 13, 66 + s - (wind ? 3 : 0), 1, 3, '#f4ecff', 4);
    });
  },
};

const cache = new Map();

// Hand-made boss art (themes/<id>/bosses/<bossId>.json + PNGs) replaces the procedural
// drawing when present. The manifest:
//   { "size": [w, h], "hit": [rx, ry, ox, oy], "weak": [[x, y], ...],
//     "frames": { "idle": ["a.png", ...], "wind": [...], "stagger": [...], "broken": [...] } }
// size/hit/weak override the boss definition so hitboxes match the art. "broken" is the
// Armored Titan's idle once its armour shatters.
const external = new Map();

function toCanvas(img) {
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  c.getContext('2d').drawImage(img, 0, 0);
  return c;
}

export async function preloadBossArt(baseUrl, defs) {
  await Promise.all(defs.map(async (def) => {
    try {
      const res = await fetch(new URL(`bosses/${def.id}.json`, baseUrl).href);
      if (!res.ok) return;
      const meta = await res.json();
      const frames = {};
      for (const [pose, files] of Object.entries(meta.frames ?? {})) {
        frames[pose] = await Promise.all(files.map((f) => new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(toCanvas(img));
          img.onerror = reject;
          img.src = new URL(`bosses/${f}`, baseUrl).href;
        })));
      }
      if (!frames.idle?.length) return;
      if (meta.size) def.size = meta.size;
      if (meta.hit) def.hit = meta.hit;
      if (meta.weak) def.weak = meta.weak;
      external.set(def.id, frames);
    } catch { /* no hand-made art: the procedural drawing is used */ }
  }));
}

function externalFrame(def, frame, pose, armor) {
  const frames = external.get(def.id);
  if (!frames) return null;
  const list = (!armor && pose === 'idle' && frames.broken?.length ? frames.broken : frames[pose]?.length ? frames[pose] : frames.idle);
  return list[frame % list.length];
}

export function bossFrame(def, { frame = 0, pose = 'idle', armor = true } = {}) {
  const ext = externalFrame(def, frame, pose, armor);
  if (ext) return ext;
  const f = pose === 'idle' ? frame % FRAMES : frame % 4;
  const key = `${def.id}|${f}|${pose}|${armor ? 1 : 0}`;
  let c = cache.get(key);
  if (!c) {
    const [W, H] = def.size;
    const A = new Art(W, H);
    (DRAW[def.id] ?? DRAW.riftDemon)(A, { f, pose, W, H, armor });
    c = A.finish();
    cache.set(key, c);
  }
  return c;
}

// A one-colour copy of a frame (hit flash, enrage tint, elite glow).
const tints = new Map();
export function bossTint(canvas, color) {
  let m = tints.get(canvas);
  if (!m) tints.set(canvas, (m = new Map()));
  let t = m.get(color);
  if (!t) {
    t = document.createElement('canvas');
    t.width = canvas.width; t.height = canvas.height;
    const x = t.getContext('2d');
    x.drawImage(canvas, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, t.width, t.height);
    m.set(color, t);
  }
  return t;
}
