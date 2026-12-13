// Pixel painting toolkit shared by the world backdrops (worlds.js) and the boss arenas
// (arenas.js): the 2x Painter, colour helpers, sky/cloud/sea/tree helpers, ground
// patterns, a tiny sign font and the shared finishing pass.

import { BAYER4 } from './pixel.js';

export function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function lerp(a, b, t) {
  const x = hex(a), y = hex(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
}
export function toHex([r, g, b]) { return `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`; }
export function mixHex(a, b, t) { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); }
// lighter / darker shade of a colour, hue-shifted the way pixel artists do (shadows cooler, lights warmer)
export function shadeHex(c, amt) {
  return amt >= 0 ? mixHex(c, '#fff4d8', amt) : mixHex(c, '#1a1430', -amt);
}

export class Painter {
  // `s` is the high-resolution factor: layouts use world art pixels (W x H) and
  // are painted at 2x, the same density as the 64x64 characters shown at half size.
  constructor(w, h, s = 2) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(w * s);
    this.canvas.height = Math.round(h * s);
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.s = s;
  }
  rect(x, y, w, h, c) {
    const s = this.s;
    const rx = Math.round(x * s), ry = Math.round(y * s);
    const rw = Math.round(w * s), rh = Math.round(h * s);
    if (rw === 0) return;
    this.ctx.fillStyle = c;
    this.ctx.fillRect(rx, ry, Math.max(1, rw), Math.max(1, rh));
  }
  px(x, y, c) { this.rect(x, y, 1, 1, c); }
  ellipse(cx, cy, rx, ry, c) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      const dy = (y + 0.5 - cy) / ry;
      if (Math.abs(dy) > 1) continue;
      const half = rx * Math.sqrt(1 - dy * dy);
      this.rect(cx - half, y, half * 2, 1, c);
    }
  }
  poly(points, c) {
    const ys = points.map((p) => p[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++) {
      const py = y + 0.5, xs = [];
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i], [xj, yj] = points[j];
        if ((yi > py) !== (yj > py)) xs.push(((xj - xi) * (py - yi)) / (yj - yi) + xi);
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) this.rect(xs[k], y, xs[k + 1] - xs[k], 1, c);
    }
  }
  // banded vertical gradient (pixel-art style)
  vgrad(x, y, w, h, c0, c1, bands = 8) {
    for (let i = 0; i < bands; i++) {
      const y0 = y + (h * i) / bands, y1 = y + (h * (i + 1)) / bands;
      this.rect(x, y0, w, y1 - y0, lerp(c0, c1, i / (bands - 1)));
    }
  }
  // ordered-dither band: blends two colours over a rect, `t` = amount of b
  dither(x, y, w, h, a, b, t) {
    const s = this.s;
    for (let yy = 0; yy < Math.round(h); yy++) {
      for (let xx = 0; xx < Math.round(w); xx++) {
        const px = Math.round(x + xx), py = Math.round(y + yy);
        const k = (BAYER4[py & 3][px & 3] + 0.5) / 16;
        this.ctx.fillStyle = t > k ? b : a;
        this.ctx.fillRect(px * s, py * s, s, s);
      }
    }
  }
  // Smooth vertical gradient through several colour stops, ordered-dithered at the
  // full 2x resolution so there is no visible banding.
  gradient(x, y, w, h, stops, levels = 18) {
    const s = this.s, ctx = this.ctx;
    const ramp = [];
    for (let i = 0; i < levels; i++) {
      const f = (i / (levels - 1)) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(f));
      ramp.push(mixHex(stops[k], stops[k + 1], f - k));
    }
    const X0 = Math.round(x * s), Y0 = Math.round(y * s), PW = Math.round(w * s), PH = Math.max(1, Math.round(h * s));
    for (let py = 0; py < PH; py++) {
      const f = (py / Math.max(1, PH - 1)) * (levels - 1), i = Math.min(levels - 2, Math.floor(f)), t = f - i;
      const Y = Y0 + py;
      ctx.fillStyle = ramp[i];
      ctx.fillRect(X0, Y, PW, 1);
      if (t <= 0) continue;
      ctx.fillStyle = ramp[i + 1];
      for (let px = 0; px < PW; px++) {
        const X = X0 + px;
        if (t * 16 > BAYER4[Y & 3][X & 3] + 0.5) ctx.fillRect(X, Y, 1, 1);
      }
    }
  }
  // A lit box: face colour with a highlight edge on the left/top and shade on the right.
  box(x, y, w, h, c, { light = 0.18, dark = -0.28, top = true } = {}) {
    this.rect(x, y, w, h, c);
    this.rect(x, y, Math.max(0.5, Math.min(1, w * 0.12)), h, shadeHex(c, light));
    this.rect(x + w - Math.max(0.5, w * 0.22), y, Math.max(0.5, w * 0.22), h, shadeHex(c, dark));
    if (top) this.rect(x, y, w, 0.5, shadeHex(c, light * 1.4));
  }
  // atmospheric haze: horizontal dither bands, lightest at the horizon
  haze(y0, y1, w, c, strength = 0.35) {
    const s = this.s;
    for (let y = Math.round(y0); y < Math.round(y1); y++) {
      const t = strength * (1 - (y - y0) / Math.max(1, y1 - y0));
      for (let x = 0; x < Math.round(w); x++) {
        if (t * 16 > BAYER4[y & 3][x & 3] + 0.5) {
          this.ctx.fillStyle = c;
          this.ctx.fillRect(x * s, y * s, s, s);
        }
      }
    }
  }
}

// ---------- shared scenery helpers ----------
export function sky(P, W, F, top, bottom) {
  P.gradient(0, 0, W, F, [top, mixHex(top, bottom, 0.55), bottom, mixHex(bottom, '#ffffff', 0.18)]);
}

// Cumulus clouds: shaded underside, bright crown, a few puffs per cloud.
export function clouds(P, W, H, rng, n = 4, color = '#ffffff') {
  const under = mixHex(color, '#8a9ac8', 0.35), mid = mixHex(color, '#c8d4f0', 0.25);
  for (let i = 0; i < n; i++) {
    const cx = rng() * W, cy = 6 + rng() * H * 0.25, s = 0.8 + rng() * 0.8;
    const puffs = [[0, 0, 9, 3.4], [-6, 1, 5.5, 2.6], [6.5, 1, 6, 2.4], [-2, -2, 5, 2.8], [3.5, -1.6, 4.5, 2.4]];
    for (const [dx, dy, rx, ry] of puffs) P.ellipse(cx + dx * s, cy + dy * s + 0.8, rx * s, ry * s, under);
    for (const [dx, dy, rx, ry] of puffs) P.ellipse(cx + dx * s, cy + dy * s, rx * s * 0.96, ry * s * 0.8, mid);
    for (const [dx, dy, rx, ry] of puffs) P.ellipse(cx + dx * s - 0.6, cy + dy * s - 0.7, rx * s * 0.7, ry * s * 0.5, color);
    P.rect(cx - 9 * s, cy + 2.6 * s, 18 * s, 0.5, under);
  }
}

// Water: dithered depth gradient, a bright horizon line, wave crests that get
// longer toward the viewer, and sun glints.
export function sea(P, W, y0, y1, c0, c1, rng) {
  P.gradient(0, y0, W, y1 - y0, [shadeHex(c0, -0.12), c0, c1]);
  P.rect(0, y0, W, 0.5, shadeHex(c0, 0.35));
  const h = y1 - y0;
  for (let i = 0; i < W / 3; i++) {
    const t = rng(), y = y0 + 1.5 + t * (h - 2.5), len = 1 + t * 4 + rng() * 2;
    P.rect(rng() * W, y, len, 0.5, mixHex(c1, '#ffffff', 0.55 + t * 0.2));
  }
  for (let i = 0; i < W / 18; i++) P.rect(rng() * W, y0 + 1 + rng() * h * 0.6, 0.5, 0.5, '#ffffff');
}

// Tree with a shaded trunk and a canopy built from dark, mid and lit leaf clusters.
export function roundTree(P, x, base, h, leaf, rng, trunk = '#6a4422') {
  P.rect(x - 1, base - h * 0.45, 3, h * 0.45, trunk);
  P.rect(x + 1, base - h * 0.45, 1, h * 0.45, shadeHex(trunk, -0.3));
  P.ellipse(x, base, h * 0.22, 0.8, 'rgba(0,0,0,0.18)');
  const blobs = Array.from({ length: 6 }, () => [x + (rng() - 0.5) * h * 0.42, base - h * 0.6 - rng() * h * 0.25]);
  for (const [bx, by] of blobs) P.ellipse(bx + 0.8, by + 0.9, h * 0.3, h * 0.25, shadeHex(leaf, -0.32));
  for (const [bx, by] of blobs) P.ellipse(bx, by, h * 0.27, h * 0.22, leaf);
  for (const [bx, by] of blobs) P.ellipse(bx - h * 0.07, by - h * 0.07, h * 0.13, h * 0.1, shadeHex(leaf, 0.22));
}

export function house(P, x, base, w, h, wall, roof, rng) {
  P.box(x, base - h, w, h, wall);
  P.poly([[x - 2, base - h + 1], [x + w / 2, base - h - w * 0.35], [x + w + 2, base - h + 1]], roof);
  for (let wx = x + 2; wx < x + w - 3; wx += 5) P.rect(wx, base - h + 3, 2, 2, '#3a4a6a');
  P.rect(x + w / 2 - 1, base - 4, 3, 4, '#5a3a22');
}

// ---------- ground patterns ----------
// Every ground: dithered depth shading (lit at the horizon, darker toward the viewer),
// a bright edge line where it meets the scenery, and material texture.
export function groundBase(P, W, H, F, c0, c1) {
  P.gradient(0, F, W, H - F, [shadeHex(c0, 0.12), c0, c1, shadeHex(c1, -0.15)]);
  P.rect(0, F, W, 0.5, shadeHex(c0, 0.3));
  P.rect(0, F + 0.5, W, 0.5, shadeHex(c0, -0.18));
}
export const GROUNDS = {
  dirt(P, W, H, F, c, rng) {
    groundBase(P, W, H, F, c[0], c[1]);
    for (let i = 0; i < (W * (H - F)) / 9; i++) {
      const x = rng() * W, y = F + 1 + rng() * (H - F - 1);
      P.rect(x, y, 0.5 + rng(), 0.5, rng() < 0.5 ? shadeHex(c[1], -0.2) : shadeHex(c[0], 0.2));
    }
    for (let i = 0; i < W / 9; i++) { const x = rng() * W, y = F + 2 + rng() * (H - F - 3); P.ellipse(x, y, 1, 0.6, shadeHex(c[1], -0.1)); P.rect(x - 0.5, y - 0.5, 0.5, 0.5, shadeHex(c[0], 0.35)); }
  },
  grass(P, W, H, F, c, rng, flowers) {
    groundBase(P, W, H, F, c[0], c[1]);
    for (let i = 0; i < (W * (H - F)) / 3; i++) {
      const x = rng() * W, y = F + 1 + rng() * (H - F - 1), d = (y - F) / (H - F);
      P.rect(x, y - 0.5 - d, 0.5, 0.5 + d * 1.5, rng() < 0.55 ? shadeHex(c[1], -0.22) : shadeHex(c[0], 0.18));
    }
    if (flowers) for (let i = 0; i < W / 6; i++) {
      const x = rng() * W, y = F + 2 + rng() * (H - F - 3), col = ['#ff5a6a', '#ffe14a', '#ffffff', '#b48aff'][Math.floor(rng() * 4)];
      P.rect(x - 0.5, y, 1.5, 0.5, col); P.rect(x, y - 0.5, 0.5, 1.5, col); P.rect(x, y, 0.5, 0.5, '#ffd84a');
    }
  },
  planks(P, W, H, F, c) {
    P.gradient(0, F, W, H - F, [shadeHex(c[0], 0.12), c[0], shadeHex(c[0], -0.12)]);
    for (let y = F, row = 0; y < H; y += 4, row++) {
      P.rect(0, y, W, 0.5, shadeHex(c[1], -0.15));
      P.rect(0, y + 0.5, W, 0.5, shadeHex(c[0], 0.2));
      for (let x = (row % 2) * 12; x < W; x += 24) { P.rect(x, y, 0.5, 4, c[1]); P.rect(x + 1, y + 1.5, 0.5, 0.5, shadeHex(c[1], -0.3)); P.rect(x + 22, y + 1.5, 0.5, 0.5, shadeHex(c[1], -0.3)); }
      for (let x = (row * 7) % 9; x < W; x += 9) P.rect(x, y + 2, 3, 0.5, shadeHex(c[0], -0.07));
    }
  },
  sand(P, W, H, F, c, rng) {
    groundBase(P, W, H, F, c[0], c[1]);
    for (let i = 0; i < (W * (H - F)) / 6; i++) P.rect(rng() * W, F + 1 + rng() * (H - F), 0.5, 0.5, rng() < 0.6 ? shadeHex(c[1], -0.14) : shadeHex(c[0], 0.3));
    for (let y = F + 3; y < H; y += 4) for (let x = (y * 5) % 11; x < W; x += 13) P.rect(x, y, 5, 0.5, shadeHex(c[0], 0.18));
    for (let i = 0; i < W / 22; i++) { const x = rng() * W, y = F + 3 + rng() * (H - F - 4); P.ellipse(x, y, 1, 0.7, '#ffb0a0'); P.rect(x - 0.5, y - 0.5, 0.5, 0.5, '#ffe0d8'); }
  },
  stone(P, W, H, F, c) {
    P.gradient(0, F, W, H - F, [shadeHex(c[0], 0.1), c[0], shadeHex(c[0], -0.1)]);
    for (let y = F, row = 0; y < H; y += 5, row++) {
      P.rect(0, y, W, 0.5, shadeHex(c[1], -0.15));
      P.rect(0, y + 0.5, W, 0.5, shadeHex(c[0], 0.22));
      for (let x = (row % 2) * 6; x < W; x += 12) { P.rect(x, y, 0.5, 5, shadeHex(c[1], -0.1)); P.rect(x + 0.5, y + 0.5, 0.5, 4.5, shadeHex(c[0], 0.18)); }
    }
  },
  cobble(P, W, H, F, c, rng) {
    P.rect(0, F, W, H - F, shadeHex(c[1], -0.15));
    for (let y = F + 1; y < H; y += 3) for (let x = (y % 2) * 2.5; x < W; x += 5) {
      const col = rng() < 0.5 ? c[0] : lerp(c[0], c[1], 0.4);
      P.ellipse(x + 2, y + 1, 2.1, 1.1, col);
      P.rect(x + 1, y + 0.5, 1.5, 0.5, shadeHex(c[0], 0.25));
    }
    P.rect(0, F, W, 0.5, shadeHex(c[0], 0.3));
  },
  asphalt(P, W, H, F, c) {
    P.gradient(0, F, W, H - F, [shadeHex(c[0], 0.1), c[0], shadeHex(c[0], -0.2)]);
    P.rect(0, F, W, 2, c[1]); P.rect(0, F, W, 0.5, shadeHex(c[1], 0.3)); P.rect(0, F + 2, W, 0.5, shadeHex(c[0], -0.3));
    const mid = Math.round(F + (H - F) / 2);
    for (let x = 4; x < W; x += 14) { P.rect(x, mid, 7, 1, '#f0d040'); P.rect(x, mid + 1, 7, 0.5, '#a88a20'); }
    for (let x = 0; x < W; x += 3) P.rect(x + ((x * 7) % 3), F + 3 + ((x * 13) % (H - F - 4)), 0.5, 0.5, shadeHex(c[0], 0.15));
  },
};

// ---------- tiny 3x5 pixel font for signs ----------
export const FONT = {
  A: '010101111101101', E: '111100110100111', H: '101101111101101', K: '101101110101101',
  M: '101111111101101', O: '111101101101111', S: '111100111001111', U: '101101101101111',
  ' ': '000000000000000',
};
export function text(P, str, x, y, c, s = 1) {
  for (const ch of str) {
    const bits = FONT[ch] ?? FONT[' '];
    for (let i = 0; i < 15; i++) if (bits[i] === '1') P.rect(x + (i % 3) * s, y + Math.floor(i / 3) * s, s, s, c);
    x += 4 * s;
  }
}

// Shared finishing pass so every scene reads with depth: a soft dithered shadow
// where the scenery meets the ground and a gentle darkening toward the bottom edge.
export function finish(P, W, H, F) {
  const s = P.s, ctx = P.ctx;
  const fade = (y0, y1, rgb, from, to) => {
    const Y0 = Math.round(y0 * s), Y1 = Math.round(y1 * s);
    for (let Y = Y0; Y < Y1; Y++) {
      const a = from + (to - from) * ((Y - Y0) / Math.max(1, Y1 - Y0));
      ctx.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
      ctx.fillRect(0, Y, W * s, 1);
    }
  };
  fade(F + 0.5, F + 3, '14,10,30', 0.22, 0);            // contact shadow under the scenery
  fade(F + (H - F) * 0.55, H, '14,10,30', 0, 0.22);     // darker toward the viewer
}
