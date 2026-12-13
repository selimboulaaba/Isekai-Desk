// Shared pixel-art helpers: colour maths + a tiny pixel grid with shape primitives.
// Used by every sprite generator (creatures, characters, decorations, backdrops).
//
// Art direction notes (kept here so every generator shares one look):
// - shadows shift hue towards blue/violet, highlights towards yellow/white
// - outlines are never pure black; they are a dark, saturated version of the base
// - every volume gets a 1px light rim (top-left) and a 1-2px dark core shadow
//   (bottom-right), which is what makes procedural pixels read as solid objects
// - large flat areas use ordered dithering instead of banding.

// ---------- colour helpers ----------
export function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToHex([r, g, b]) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
}

export function hslToCss([h, s, l]) {
  return `hsl(${((h % 360) + 360) % 360.0}, ${Math.round(Math.max(0, Math.min(1, s)) * 100)}%, ${Math.round(Math.max(0, Math.min(1, l)) * 100)}%)`;
}

export function hslToHex([h, s, l]) {
  h = ((h % 360) + 360) % 360 / 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const f = (n) => {
    const k = (n + h * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return rgbToHex([f(0), f(8), f(4)]);
}

export function hsl(hex) {
  return rgbToHsl(hexToRgb(hex));
}

export function adjust([h, s, l], { dh = 0, ds = 1, dl = 0 } = {}) {
  return [h + dh, Math.min(1, s * ds), Math.max(0, Math.min(1, l + dl))];
}

// Mix two CSS hex colours. Used for haze, gradients and dither bands.
export function mix(a, b, t) {
  const x = hexToRgb(a), y = hexToRgb(b);
  return rgbToHex(x.map((v, i) => v + (y[i] - v) * t));
}

// A five-step pixel-art ramp (deep shadow -> highlight) with hue shifting.
// Hue shift is the little trick that separates amateur flat pixel art from
// painted-looking pixel art: dark steps go cooler, light steps go warmer.
export function ramp(hex, steps = 5, { hue = 1, sat = 1 } = {}) {
  const [h, s, l] = hsl(hex);
  const out = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);              // 0 = darkest, 1 = lightest
    const dl = (t - 0.5) * 0.62;
    const dh = (t - 0.5) * -16 * hue;       // shadows cool, lights warm
    const ds = s * (1 + (0.5 - t) * 0.22 * sat);
    out.push(hslToHex([h + dh, Math.min(1, ds), Math.max(0.02, Math.min(0.98, l + dl))]));
  }
  return out;
}

// Outline / linework colour: dark, saturated, tinted with the sprite's own hue.
export function ink(hex, depth = 0.62) {
  const [h, s, l] = hsl(hex);
  return hslToHex([h + 6, Math.min(1, s * 0.92 + 0.12), Math.max(0.04, l * (1 - depth))]);
}


// ---------- dither helpers ----------
// 4x4 Bayer matrix, values 0..15
export const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];
export function bayer(x, y) { return BAYER4[y & 3][x & 3] / 16; }


// ---------- pixel grid ----------
export class Grid {
  constructor(w, h) { this.w = w; this.h = h; this.px = new Uint8Array(w * h); }
  get(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? 0 : this.px[y * this.w + x]; }
  set(x, y, v) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = v; }
  clone() { const g = new Grid(this.w, this.h); g.px.set(this.px); return g; }

  ellipse(cx, cy, rx, ry, v, onlyEmpty = false) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1 && (!onlyEmpty || !this.get(x, y))) this.set(x, y, v);
      }
    }
  }
  rect(x0, y0, x1, y1, v) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, v); }
  // Vertical span triangle: at column x the half-height is f(x)
  columnSpan(x0, x1, cy, halfFn, v, onlyEmpty = true) {
    for (let x = x0; x <= x1; x++) {
      const hh = halfFn(x);
      for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) if (!onlyEmpty || !this.get(x, y)) this.set(x, y, v);
    }
  }
  polygon(points, v) {
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
        let inside = false;
        const px = x + 0.5, py = y + 0.5;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [xi, yi] = points[i], [xj, yj] = points[j];
          if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.set(x, y, v);
      }
    }
  }
  each(fn) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) fn(x, y, this.px[y * this.w + x]); }

  // Paint an ordered-dither blend between two indices over a rect. `t` is the
  // amount of `b` (0..1). Gives smooth gradients without alpha/antialiasing.
  dither(x0, y0, x1, y1, a, b, t, onlyValue = null) {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (onlyValue != null && this.get(x, y) !== onlyValue) continue;
        const here = bayer(x, y);
        const k = Math.max(0, Math.min(1, t)) * 1.02;
        if (k > here) this.set(x, y, b);
        else if (a) this.set(x, y, a);
      }
    }
  }

  // Directional volume shading for a single body index (used by creatures and
  // props). Adds a light rim towards the top-left and a core shadow to the
  // bottom-right, then a softer inner shade so big blobs are not flat.
  shade(body = 1, { lit = 6, dark = 9, deep = 9 } = {}) {
    const w = this.w, h = this.h;
    const src = this.px.slice();
    const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[y * w + x] === body;
    // interior brightness by distance from the silhouette edge (4-neighbour BFS)
    const dist = new Uint8Array(w * h).fill(255);
    const queue = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!solid(x, y)) continue;
      if (!solid(x - 1, y) || !solid(x + 1, y) || !solid(x, y - 1) || !solid(x, y + 1)) { dist[y * w + x] = 1; queue.push(x, y); }
    }
    for (let qi = 0; qi < queue.length; qi += 2) {
      const x = queue[qi], y = queue[qi + 1], d = dist[y * w + x];
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (!solid(nx, ny)) continue;
        const i = ny * w + nx;
        if (dist[i] > d + 1) { dist[i] = d + 1; queue.push(nx, ny); }
      }
    }
    const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < w && y < h && solid(x, y)) this.px[y * w + x] = v; };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!solid(x, y)) continue;
        const d = dist[y * w + x];
        const up = !solid(x, y - 1), left = !solid(x - 1, y);
        const down = !solid(x, y + 1), right = !solid(x + 1, y);
        // core shadow on the lower/right silhouette
        if (down || right) { set(x, y, d <= 1 ? dark : deep); }
        // light rim on the upper/left silhouette
        else if (up || left) { set(x, y, lit); }
      }
    }
  }

  // Silhouette outline. The caller supplies the ink colour (index/value) so the
  // linework can be tinted per sprite instead of flat black.
  outline(v = 8) {
    const add = [];
    this.each((x, y, val) => {
      if (val) return;
      if (this.get(x - 1, y) || this.get(x + 1, y) || this.get(x, y - 1) || this.get(x, y + 1)) add.push([x, y]);
    });
    for (const [x, y] of add) this.set(x, y, v);
  }

  // Rim light pass used on top of a finished multi-colour sprite: every pixel
  // that touches empty space on the top or left is nudged one ramp step lighter.
  // `map` is { [index]: { lit, dark } }; indices without a mapping keep their
  // colour (eyes, metal, tiny details), so faces never get washed out.
  light(map) {
    const w = this.w, h = this.h;
    const src = this.px.slice();
    const empty = (x, y) => x < 0 || y < 0 || x >= w || y >= h || !src[y * w + x];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const v = src[y * w + x];
        const m = map[v];
        if (!m) continue;
        const up = empty(x, y - 1), left = empty(x - 1, y);
        const down = empty(x, y + 1), right = empty(x + 1, y);
        if ((down || right) && m.dark != null) this.px[y * w + x] = m.dark;
        else if ((up || left) && m.lit != null) this.px[y * w + x] = m.lit;
      }
    }
  }

  // Soft ambient occlusion: darken pixels just under a solid mass (e.g. under
  // the head, the chin, props resting on the ground).
  ambient(y0, y1, map) {
    const w = this.w, h = this.h;
    const src = this.px.slice();
    for (let y = y0; y <= y1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const v = src[y * w + x];
        if (!v || !src[(y - 1) * w + x]) continue;
        const m = map[v];
        if (m?.dark != null) this.px[y * w + x] = m.dark;
      }
    }
  }
}


export function renderGrid(g, palette, scale = 1) {
  const c = document.createElement('canvas');
  c.width = g.w * scale;
  c.height = g.h * scale;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  g.each((x, y, v) => {
    if (!v) return;
    ctx.fillStyle = palette[v];
    ctx.fillRect(x * scale, y * scale, scale, scale);
  });
  return c;
}
