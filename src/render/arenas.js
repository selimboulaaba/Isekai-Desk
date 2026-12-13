// Boss arenas: when a world boss tears through the Rift, its floor turns into the place
// where that fight happens in the anime. Same painter and art grid as backdrops.js.
// W/H = inner size in art pixels, F = y where the ground starts. The boss stands at the
// centre (roughly x = W/2 +- 75), so every landmark is composed toward the sides.

import { mulberry32, hashString } from '../core/rng.js';
import { Painter, sky, clouds, sea, GROUNDS, shadeHex, finish } from './paint.js';

// ---------- arena-local helpers ----------
function stars(P, W, y1, rng, n, c = '#f0f0ff') {
  for (let i = 0; i < n; i++) {
    const x = rng() * W, y = rng() * y1, r = rng();
    if (r < 0.06) { P.rect(x - 0.5, y, 1.5, 0.5, '#ffffff'); P.rect(x, y - 0.5, 0.5, 1.5, '#ffffff'); }
    else P.rect(x, y, r < 0.4 ? 1 : 0.5, r < 0.4 ? 1 : 0.5, r < 0.2 ? '#ffffff' : c);
  }
}
function glow(P, x, y, r, rgb, k = 0.07, rings = 3) {
  for (let i = rings; i >= 1; i--) P.ellipse(x, y, r + i * r * 0.6, r + i * r * 0.6, `rgba(${rgb},${(k * (rings + 1 - i)).toFixed(3)})`);
}
function moon(P, x, y, r, c, rgb) {
  glow(P, x, y, r, rgb, 0.06, 4);
  P.ellipse(x, y, r, r, c);
  P.ellipse(x + r * 0.12, y + r * 0.1, r * 0.92, r * 0.92, shadeHex(c, -0.04));
  P.ellipse(x - r * 0.05, y - r * 0.05, r * 0.88, r * 0.88, c);
  for (const [dx, dy, s] of [[-0.35, -0.25, 0.24], [0.28, 0.3, 0.16], [0.1, -0.45, 0.1], [-0.15, 0.42, 0.12], [0.45, -0.1, 0.09]]) P.ellipse(x + dx * r, y + dy * r, r * s, r * s * 0.9, shadeHex(c, -0.13));
}
// 1-px (or w) line between two points
function line(P, x0, y0, x1, y1, w, c) {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let k = 0; k <= n; k++) P.rect(x0 + ((x1 - x0) * k) / n - w / 2, y0 + ((y1 - y0) * k) / n - w / 2, w, w, c);
}
// hanging cable (parabolic sag)
function cable(P, x0, y0, x1, y1, sag, c, w = 0.5) {
  const n = Math.max(2, Math.ceil(Math.abs(x1 - x0) * 2));
  for (let k = 0; k <= n; k++) { const t = k / n; P.rect(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t), w, w, c); }
}
function bolt(P, x, y0, y1, rng, c = '#eef6ff') {
  glow(P, x, y0 + 8, 18, '170,200,255', 0.05, 3);
  let y = y0; const br = [];
  while (y < y1) {
    const nx = x + (rng() - 0.5) * 14, ny = y + 4 + rng() * 6;
    line(P, x, y, nx, ny, 2, 'rgba(160,190,255,0.35)'); line(P, x, y, nx, ny, 1, c);
    if (rng() < 0.3) br.push([nx, ny]); x = nx; y = ny;
  }
  for (let [bx, by] of br) for (let k = 0; k < 3; k++) { const nx = bx + (rng() - 0.3) * 10, ny = by + 3 + rng() * 4; line(P, bx, by, nx, ny, 0.5, c); bx = nx; by = ny; }
}
function smoke(P, x, y, n, rng, c = 'rgba(60,50,60,0.55)', drift = 2) {
  for (let i = 0; i < n; i++) P.ellipse(x + (rng() - 0.5) * 8 + i * drift, y - i * 5, 4 + i * 1.4, 3 + i * 0.9, c);
}
function flames(P, x, base, w, rng, s = 1) {
  glow(P, x + w / 2, base - 3 * s, w * 0.4 + 3, '255,140,50', 0.05, 3);
  for (let i = 0; i < w; i += 2) {
    const h = (3 + rng() * 7) * s;
    P.poly([[x + i - 1.5, base], [x + i + 0.5, base - h], [x + i + 2.5, base]], rng() < 0.5 ? '#ff7a22' : '#ffa83a');
    P.poly([[x + i - 0.5, base], [x + i + 0.5, base - h * 0.5], [x + i + 1.5, base]], '#fff0a0');
  }
}
function rubble(P, W, H, F, rng, c, n = W / 14, x0 = 0, x1 = W) {
  for (let i = 0; i < n; i++) {
    const x = x0 + rng() * (x1 - x0), y = F + 3 + rng() * (H - F - 6), r = 1 + rng() * 2.5;
    P.poly([[x - r * 1.4, y + r * 0.5], [x - r * 0.6, y - r * 0.7], [x + r * 0.8, y - r * 0.5], [x + r * 1.4, y + r * 0.5]], shadeHex(c, -0.2));
    P.poly([[x - r, y], [x - r * 0.4, y - r * 0.6], [x + r * 0.5, y - r * 0.4], [x + r * 0.2, y]], shadeHex(c, 0.12));
  }
}
// light cone from (x,y) toward angle a (radians, 0 = up), spread s
function beam(P, x, y, len, a, s, rgba) {
  const dx = Math.sin(a), dy = -Math.cos(a), px = Math.cos(a), py = Math.sin(a);
  P.poly([[x - px * 1, y - py * 1], [x + px * 1, y + py * 1], [x + dx * len + px * len * s, y + dy * len + py * len * s], [x + dx * len - px * len * s, y + dy * len - py * len * s]], rgba);
}
function palm(P, x, base, h, rng, lean = 0) {
  const trunk = '#8a6a44';
  for (let i = 0; i < h; i += 1) { const t = i / h, tx = x + lean * t * t * h * 0.3; P.rect(tx - 1.5 + t * 0.5, base - i - 1, 3 - t, 1, i % 3 ? trunk : shadeHex(trunk, -0.25)); }
  const tx = x + lean * h * 0.3, ty = base - h;
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI * 0.95 + (k / 6) * Math.PI * 0.9 + (rng() - 0.5) * 0.2, len = 11 + rng() * 5;
    for (let i = 0; i < len; i++) {
      const t = i / len, fx = tx + Math.cos(a) * i, fy = ty + Math.sin(a) * i * 0.6 + t * t * 7;
      P.rect(fx - 0.5, fy - 0.5, 1.5, 1.5, '#2a7a3a'); P.rect(fx, fy + 0.5, 1, 1.4 - t, '#1e5a2e');
      if (i % 2 === 0) P.rect(fx, fy - 1, 0.5, 0.5, '#5ab04a');
    }
  }
  P.ellipse(tx, ty + 1, 2, 1.5, '#5a3a1e');
}
function pine(P, x, base, h, c, w = 9) {
  for (let i = 0; i < 4; i++) P.poly([[x - w + i * 1.6, base - i * h * 0.22], [x, base - h - i * 2 + i * h * 0.04], [x + w - i * 1.6, base - i * h * 0.22]], i % 2 ? c : shadeHex(c, 0.08));
}

export const ARENAS = {
  // One Piece — on the lawn deck of the Thousand Sunny in a Grand Line storm: the main mast
  // with its round bench and swing, the wooden balustrade, the aft cabin with the tangerine
  // grove on top, and black waves heaving past the rail where the Sea King rises.
  grandLineStorm(P, W, H, F, rng) {
    sky(P, W, F, '#0a0e1c', '#3a4a66');
    for (let i = 0; i < 30; i++) {
      const x = rng() * W, y = rng() * F * 0.34, rx = 22 + rng() * 34;
      P.ellipse(x, y + 3, rx, 7 + rng() * 4, '#121828'); P.ellipse(x - 3, y, rx * 0.8, 5, '#1e2740'); P.ellipse(x - 7, y - 2, rx * 0.45, 2.5, '#2e3a58');
    }
    P.haze(F * 0.32, F * 0.5, W, '#6a7a9a', 0.3);
    bolt(P, W * 0.9, 0, F * 0.48, rng); bolt(P, W * 0.31, 0, F * 0.36, rng);
    const hz = Math.round(F * 0.5);
    sea(P, W, hz, F, '#0e2a38', '#1a4c5c', rng);
    for (let row = 0; row < 5; row++) { // heavy swells, bigger toward the ship
      const y = hz + 3 + row * 8, h = 2 + row * 1.5;
      for (let x = -30 + rng() * 20; x < W; x += 34 + row * 10 + rng() * 26) {
        const w = 26 + row * 10 + rng() * 16;
        P.poly([[x, y + h], [x + w * 0.42, y - h], [x + w * 0.58, y - h * 0.7], [x + w, y + h]], row % 2 ? '#174252' : '#12384a');
        P.poly([[x + w * 0.42, y - h], [x + w * 0.58, y - h * 0.7], [x + w * 0.7, y]], '#2a6474');
        P.rect(x + w * 0.38, y - h - 0.5, w * 0.22, 0.5, '#d8eef4');
        for (let k = 0; k < 4; k++) P.rect(x + w * 0.4 + rng() * w * 0.3, y - h - 1 - rng() * 2, 0.5, 0.5, '#e8f6ff');
      }
    }
    for (let i = 0; i < 9; i++) { const x = rng() * W; P.ellipse(x, F - 9, 6 + rng() * 6, 2.5, 'rgba(220,240,250,0.45)'); for (let k = 0; k < 6; k++) P.px(x + (rng() - 0.5) * 16, F - 10 - rng() * 7, '#e8f6ff'); }

    // balustrade along the deck edge
    P.rect(0, F - 10, W, 2.5, '#9a6a3e'); P.rect(0, F - 10, W, 0.5, '#d0a068'); P.rect(0, F - 7.5, W, 0.5, '#5a3a20');
    for (let x = 1; x < W; x += 5) { P.rect(x, F - 7.5, 2, 6, '#8a5e36'); P.rect(x, F - 7.5, 0.5, 6, '#c08a52'); P.rect(x + 1.5, F - 7.5, 0.5, 6, '#5a3a20'); P.ellipse(x + 1, F - 4.5, 1.4, 0.8, '#a87444'); }
    P.rect(0, F - 2, W, 2, '#6a4426'); P.rect(0, F - 2, W, 0.5, '#a87444');

    // main mast (left): trunk, yard with the furled sail, rigging, round bench, swing
    const mx = 74;
    for (const [x0, x1] of [[mx - 52, mx - 4], [mx + 52, mx + 4]]) { line(P, x0, F - 10, mx + (x1 - mx) * 0.2, 6, 0.5, '#3a2a1e'); line(P, x0 + 6, F - 10, mx + (x1 - mx) * 0.2, 6, 0.5, '#3a2a1e'); }
    P.rect(mx - 4, 0, 8, F, '#a8743e'); P.rect(mx - 4, 0, 1.5, F, '#d8a868'); P.rect(mx + 2, 0, 2, F, '#6a4220');
    for (let y = 8; y < F; y += 18) { P.rect(mx - 4.5, y, 9, 1.5, '#4a2e1a'); P.rect(mx - 4.5, y, 9, 0.5, '#8a5e36'); }
    P.rect(mx - 46, 14, 92, 3, '#8a5a30'); P.rect(mx - 46, 14, 92, 0.5, '#c8925a');
    for (let x = mx - 44; x < mx + 44; x += 3) P.ellipse(x + 1.5, 18.5, 2, 2.2, x % 2 ? '#e8e0cc' : '#d6ccb4');
    for (let x = mx - 40; x < mx + 40; x += 14) P.rect(x, 17, 1, 4, '#7a5a3a');
    P.ellipse(mx, F - 6, 15, 4, '#7a4e2a'); P.rect(mx - 15, F - 7, 30, 5, '#9a6838'); P.ellipse(mx, F - 7, 15, 3.2, '#c08a52'); P.ellipse(mx, F - 7, 5, 1.5, '#6a4220');
    P.rect(mx - 4, F - 30, 8, 23, '#a8743e'); P.rect(mx + 2, F - 30, 2, 23, '#6a4220');
    const sx = mx + 30; // the swing hanging from the yard
    line(P, sx - 4, 17, sx - 4, F - 14, 0.5, '#d8c8a0'); line(P, sx + 4, 17, sx + 4, F - 14, 0.5, '#d8c8a0');
    P.rect(sx - 6, F - 14, 12, 2, '#8a5a30'); P.rect(sx - 6, F - 14, 12, 0.5, '#c8925a');

    // aft cabin with its round windows, the staircases, the tangerine grove on top
    const cx = W - 150, cy = F - 38;
    P.rect(cx, cy, 150, 38, '#d8cdb0'); P.rect(cx, cy, 150, 1, '#f0e6cc');
    for (let x = cx; x < W; x += 10) P.rect(x, cy + 1, 0.5, 37, '#bcae90');
    P.rect(cx, cy + 34, 150, 4, '#8a5a30');
    P.rect(cx + 70, cy + 12, 16, 26, '#7a4e2a'); P.rect(cx + 71, cy + 13, 14, 25, '#9a6838'); P.rect(cx + 78, cy + 13, 0.5, 25, '#5a3a20'); P.px(cx + 82, cy + 26, '#e8c060');
    for (const wx of [cx + 40, cx + 106, cx + 132]) { P.ellipse(wx, cy + 15, 5, 5, '#6a4426'); P.ellipse(wx, cy + 15, 3.6, 3.6, '#ffcf6a'); P.ellipse(wx - 1, cy + 14, 1.5, 1.2, '#fff2c0'); }
    P.rect(cx - 2, cy - 4, 152, 4, '#9a6a3e'); P.rect(cx - 2, cy - 4, 152, 0.5, '#d0a068');
    for (let x = cx; x < W; x += 5) P.rect(x, cy - 9, 1.5, 5, '#8a5e36');
    P.rect(cx - 2, cy - 10, 152, 1.5, '#9a6a3e');
    for (let s = 0; s < 9; s++) { P.rect(cx - 30 + s * 3.4, F - 3 - s * 4.1, 6, 1.5, '#9a6838'); P.rect(cx - 30 + s * 3.4, F - 3 - s * 4.1, 6, 0.5, '#d0a068'); }
    line(P, cx - 32, F - 9, cx - 2, cy - 8, 1, '#8a5e36');
    for (const tx of [cx + 36, cx + 82, cx + 128]) { // tangerine trees
      P.rect(tx - 1, cy - 22, 2.5, 14, '#5a3a22');
      for (const [dx, dy, r] of [[-7, -22, 7], [6, -22, 7], [0, -28, 8], [-2, -18, 6], [4, -17, 6]]) P.ellipse(tx + dx, cy + dy, r, r * 0.8, '#1e4a2a');
      for (const [dx, dy, r] of [[-7, -23, 5], [6, -23, 5], [0, -29, 6]]) P.ellipse(tx + dx - 1, cy + dy - 1, r, r * 0.6, '#2e6a36');
      for (let k = 0; k < 7; k++) { const ox = tx + (rng() - 0.5) * 18, oy = cy - 16 - rng() * 14; P.rect(ox, oy, 1.5, 1.5, '#ff8a1a'); P.px(ox, oy, '#ffc860'); }
    }
    // lawn deck
    GROUNDS.grass(P, W, H, F, ['#3e7a3a', '#22482a'], rng, false);
    for (let i = 0; i < W / 9; i++) { const x = rng() * W, y = F + 4 + rng() * (H - F - 6); P.ellipse(x, y, 3 + rng() * 3, 0.7, 'rgba(170,210,235,0.35)'); P.rect(x - 1, y - 0.3, 1.5, 0.5, 'rgba(230,245,255,0.6)'); }
    for (let i = 0; i < W / 2.5; i++) { const rx = rng() * W, ry = rng() * H; line(P, rx, ry, rx - 1.5, ry + 4, 0.5, 'rgba(190,210,240,0.32)'); } // driving rain
  },

  // Naruto — Sunagakure at night: a full moon over the canyon walls that ring the village,
  // its round sandstone buildings banded with window slits, and the great domed
  // Kazekage building bearing its round emblem, lamplit windows glowing.
  sunaDesert(P, W, H, F, rng) {
    sky(P, W, F, '#060c2a', '#2a4a86');
    stars(P, W, F * 0.6, rng, W / 4, '#c8d8ff');
    for (let i = 0; i < 5; i++) { const x = rng() * W, y = 8 + rng() * 26; P.ellipse(x, y, 30 + rng() * 20, 2.5, 'rgba(120,150,210,0.22)'); P.ellipse(x + 6, y - 1, 18, 1.4, 'rgba(170,190,240,0.2)'); }
    moon(P, W * 0.14, 30, 19, '#fff6dc', '255,240,210');
    const wall = (base, amp, c, lit, seed) => { // the rock walls
      const pts = [[0, F]];
      for (let x = 0; x <= W; x += 6) {
        const edge = Math.min(x, W - x) / W, k = Math.sin(x * 0.05 + seed) * 0.5 + Math.sin(x * 0.13 + seed * 2) * 0.3;
        pts.push([x, base - amp * (1.1 - edge * 1.3) - k * 6]);
      }
      pts.push([W, F]); P.poly(pts, c);
      for (let i = 1; i < pts.length - 2; i++) { const [x, y] = pts[i]; P.rect(x, y, 6, 0.5, lit); if (i % 3 === 0) P.rect(x + 2, y + 3, 0.5, 8, shadeHex(c, -0.18)); }
      for (let y = base - amp * 0.4; y < F; y += 6) P.rect(0, y, W, 0.5, shadeHex(c, -0.12));
    };
    wall(F - 22, 34, '#2a3866', '#5a6ea8', 1.3);
    wall(F - 12, 16, '#233058', '#4a5e98', 3.1);
    const dome = (x, base, w, h, opt = {}) => { // a Suna building: drum + dome, window bands
      const c = opt.c ?? '#7a88b8', d = shadeHex(c, -0.32), l = shadeHex(c, 0.22);
      P.rect(x - w / 2, base - h, w, h, c); P.rect(x + w * 0.18, base - h, w * 0.32, h, d); P.rect(x - w / 2, base - h, 1, h, l);
      P.ellipse(x, base - h, w / 2, w * 0.32, c); P.ellipse(x + w * 0.2, base - h + 1, w * 0.3, w * 0.24, d); P.ellipse(x - w * 0.14, base - h - w * 0.12, w * 0.2, w * 0.12, l);
      for (let by = base - h + 4; by < base - 3; by += 9) {
        P.rect(x - w / 2, by, w, 3.5, shadeHex(c, -0.18)); P.rect(x - w / 2, by, w, 0.5, l);
        for (let wx = x - w / 2 + 2; wx < x + w / 2 - 3; wx += 5) P.rect(wx, by + 1.2, 3, 1.4, rng() < 0.3 ? '#ffc864' : '#141a34');
      }
      for (let i = 0; i < 6; i++) P.rect(x - w / 2 + rng() * w, base - h + rng() * h, 1.5, 0.5, d);
      return { c, d, l };
    };
    // left quarter
    dome(26, F - 4, 30, 30); dome(70, F - 2, 40, 46); dome(118, F + 1, 24, 22); dome(150, F, 30, 34, { c: '#6e7cae' });
    dome(186, F + 2, 18, 14, { c: '#6a78a8' });
    P.rect(84, F - 34, 58, 3, '#5a6898'); P.rect(84, F - 34, 58, 0.5, '#9aa8d8'); // walkway bridge
    for (let x = 88; x < 140; x += 8) P.rect(x, F - 31, 1, 2, '#3a466e');
    // Kazekage building (right) with its flanking drums
    dome(395, F + 2, 26, 26, { c: '#6e7cae' });
    dome(540, F, 36, 40);
    const kx = 470, kb = F + 2, kw = 76, kh = 52;
    const { d, l } = dome(kx, kb, kw, kh, { c: '#8a96c4' });
    P.rect(kx - 6, kb - kh - kw * 0.32 - 6, 3, 8, '#5a6898'); P.rect(kx - 7, kb - kh - kw * 0.32 - 6, 5, 1, l); // rooftop vents
    P.rect(kx + 8, kb - kh - kw * 0.32 - 3, 2, 5, '#5a6898'); P.px(kx + 8.5, kb - kh - kw * 0.32 - 4, '#ff6a5a');
    P.ellipse(kx - 8, kb - 30, 11, 11, d); P.ellipse(kx - 8, kb - 30, 9.5, 9.5, '#eef0f8'); P.ellipse(kx - 8, kb - 30, 8, 8, '#d0d6ea'); // emblem
    line(P, kx - 13, kb - 34, kx - 3, kb - 34, 1, '#3a466e'); line(P, kx - 8, kb - 37, kx - 8, kb - 23, 1, '#3a466e');
    line(P, kx - 12, kb - 25, kx - 8, kb - 30, 1, '#3a466e'); line(P, kx - 4, kb - 25, kx - 8, kb - 30, 1, '#3a466e');
    P.rect(kx - 30, kb - 12, 14, 12, '#2a3256'); P.rect(kx - 30, kb - 12, 14, 1, l); P.rect(kx - 28, kb - 10, 10, 10, '#ffc864'); P.rect(kx - 23, kb - 10, 0.5, 10, '#c88a3a');
    for (const fx of [kx - 30, kx + 24]) { P.rect(fx, kb - kh - 14, 0.5, 14, '#c8ccd8'); P.poly([[fx + 0.5, kb - kh - 14], [fx + 7, kb - kh - 12], [fx + 0.5, kb - kh - 10]], '#c84a3a'); }
    P.haze(F - 30, F, W, '#3a4a80', 0.25);
    // sand street
    GROUNDS.dirt(P, W, H, F, ['#9a94a8', '#5e5a78'], rng);
    for (let y = F + 4; y < H; y += 6) for (let x = (y * 7) % 19; x < W; x += 23 + (y % 5)) { P.rect(x, y, 10, 0.5, '#b6b0c4'); P.rect(x + 2, y + 0.5, 8, 0.5, '#4e4a68'); }
    for (let i = 0; i < 26; i++) P.rect(rng() * W, F + 2 + rng() * (H - F - 3), 0.5, 0.5, '#fff0c8');
  },

  // Dragon Ball — the World Martial Arts Tournament: the great square stone ring, the
  // crowd packed behind the low wall, palm trees and the island-temple style hall with its
  // tiered orange roofs and white walls on either side.
  tournamentRing(P, W, H, F, rng) {
    sky(P, W, F, '#2a96f0', '#d0ecff');
    clouds(P, W, H, rng, 5);
    // far hills and palms
    P.ellipse(W * 0.5, F - 22, W * 0.7, 14, '#7ab07a'); P.ellipse(W * 0.5, F - 22, W * 0.7, 13, '#8ac088');
    const hall = (x, w, tiers, tall) => { // a temple hall: white walls, stacked orange roofs
      const base = F - 24, wh = 22;
      P.box(x - w / 2, base - wh, w, wh, '#f4ecdc');
      P.rect(x - w / 2, base - 4, w, 4, '#c8bca0');
      for (let px = x - w / 2 + 4; px < x + w / 2 - 3; px += 9) { P.rect(px, base - wh + 4, 3, wh - 8, '#c83a2a'); P.rect(px, base - wh + 4, 1, wh - 8, '#e86a4a'); }
      P.rect(x - 5, base - 14, 10, 14, '#6a2a1a'); P.rect(x - 4, base - 13, 8, 13, '#a8402a'); P.rect(x - 0.25, base - 13, 0.5, 13, '#5a2014');
      let y = base - wh, rw = w + 14;
      for (let t = 0; t < tiers; t++) {
        const rh = 7 - t * 0.6;
        P.poly([[x - rw / 2, y + 1], [x - rw / 2 + 6, y - rh], [x + rw / 2 - 6, y - rh], [x + rw / 2, y + 1]], '#e8822a');
        P.poly([[x - rw / 2, y + 1], [x - rw / 2 + 6, y - rh], [x - rw / 2 + 9, y - rh], [x - rw / 2 + 4, y + 1]], '#ffa84a');
        P.rect(x - rw / 2, y, rw, 1, '#a84a18');
        for (let k = x - rw / 2 + 3; k < x + rw / 2 - 2; k += 3) P.rect(k, y - rh + 1, 0.5, rh - 1, '#c8661e');
        P.rect(x - rw / 2 + 6, y - rh, rw - 12, 0.5, '#ffc070');
        P.rect(x - rw * 0.34, y - rh - 3, rw * 0.68, 3, '#f4ecdc'); P.rect(x - rw * 0.34, y - rh - 3, rw * 0.68, 0.5, '#ffffff');
        y -= rh + 3; rw *= tall ? 0.7 : 0.78;
      }
      P.rect(x - 1, y - 6, 2, 6, '#e8b040'); P.ellipse(x, y - 7, 2, 2, '#ffd860'); // finial
    };
    palm(P, 16, F - 18, 36, rng, -0.3); palm(P, 196, F - 18, 32, rng, 0.25); palm(P, 372, F - 18, 34, rng, -0.2); palm(P, 548, F - 18, 38, rng, 0.3);
    hall(100, 100, 3, false);
    hall(470, 70, 4, true);
    for (const gx of [404, 536]) { // split gate pylons
      P.poly([[gx - 6, F - 24], [gx - 5, F - 52], [gx - 2, F - 58], [gx + 1, F - 52], [gx + 2, F - 24]], '#e8e0cc');
      P.poly([[gx - 1, F - 24], [gx + 1, F - 52], [gx + 2, F - 24]], '#c8bca0');
      for (let y = F - 50; y < F - 26; y += 6) P.rect(gx - 5.5, y, 7.5, 1, '#e8822a');
    }
    for (const [fx, c] of [[40, '#e84a3a'], [160, '#f0d040'], [420, '#3a7ae8'], [520, '#e84a3a']]) { P.rect(fx, F - 72, 0.5, 30, '#6a5a4a'); P.poly([[fx + 0.5, F - 72], [fx + 9, F - 70], [fx + 0.5, F - 67]], c); }
    // the stands: crowd behind a low wall
    P.gradient(0, F - 24, W, 18, ['#8a7058', '#6a5240']);
    for (let y = F - 23, row = 0; y < F - 7; y += 4, row++) {
      for (let x = (row % 2) * 2; x < W; x += 4) {
        if (rng() < 0.1) continue;
        P.rect(x, y + 1.5, 3, 2.5, ['#e85a5a', '#5a8ae8', '#f0d050', '#f4f0e8', '#5ac86a', '#c87ae8', '#e8964a'][Math.floor(rng() * 7)]);
        P.rect(x + 0.5, y - 0.5, 2, 2, rng() < 0.8 ? '#f0c8a0' : '#a8784a');
        P.rect(x + 0.5, y - 1, 2, 0.5, ['#2a1e18', '#5a3a22', '#e8c870', '#1a1a24'][Math.floor(rng() * 4)]);
        if (rng() < 0.08) P.rect(x + 2.5, y - 3, 0.5, 2.5, '#f0c8a0');
      }
    }
    P.box(0, F - 8, W, 5, '#e8e0d0', { light: 0.15, dark: -0.05 }); P.rect(0, F - 3.5, W, 0.5, '#a89c88');
    for (let x = 6; x < W; x += 46) { P.rect(x, F - 8, 18, 4, ['#c83a2a', '#2a5ac8', '#e8a020'][Math.floor(x / 46) % 3]); P.rect(x, F - 8, 18, 0.5, '#ffffff'); }
    P.rect(0, F - 3, W, 3, '#6aa04a'); P.rect(0, F - 3, W, 0.5, '#8ac06a');
    // the ring: big stone tiles in perspective
    P.gradient(0, F, W, H - F, ['#f4eee2', '#e0d8c8', '#c4bcac']);
    const vx = W / 2, vy = F - 160;
    for (let k = -30; k <= 30; k++) { const bx = vx + k * 26; for (let y = F; y < H; y += 0.5) P.rect(vx + (bx - vx) * ((y - vy) / (F + 54 - vy)), y, 0.5, 0.5, '#a8a090'); }
    let ty = F + 6;
    for (let i = 0; ty < H; i++) { P.rect(0, ty, W, 0.5, '#a8a090'); P.rect(0, ty + 0.5, W, 0.5, '#fbf8f0'); ty += 6 + i * 3; }
    P.rect(0, F, W, 1.5, '#fbf8f0'); P.rect(0, F + 1.5, W, 0.5, '#8a8274');
    for (let i = 0; i < W / 20; i++) { const x = rng() * W, y = F + 6 + rng() * (H - F - 8); line(P, x, y, x + 3 + rng() * 4, y + rng() * 2, 0.5, '#9a9284'); }
  },

  // Pokémon — Cerulean Cave: the flooded cavern of the deepest floor, cerulean water
  // under hanging stalactites, a waterfall pouring into the underground lake, glowing
  // crystal clusters and rock columns, wet stone ledges underfoot.
  ceruleanCave(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#040a16', '#0c2238', '#14405a']);
    const rockMass = (cx, w, top, c) => { const pts = [[cx - w / 2, F]]; for (let k = 0; k <= 10; k++) pts.push([cx - w / 2 + (w * k) / 10, top + Math.abs(5 - k) * (rng() * 3 + 2) + rng() * 4]); pts.push([cx + w / 2, F]); P.poly(pts, c); };
    for (let i = 0; i < 9; i++) rockMass(rng() * W, 70 + rng() * 60, F * 0.35 + rng() * 14, '#0e2a40');
    for (let i = 0; i < 9; i++) rockMass(rng() * W, 50 + rng() * 40, F * 0.55 + rng() * 10, '#12324a');
    for (let x = 0; x < W; x += 4 + rng() * 9) { // stalactites
      const h = 6 + rng() * 26, w = 3 + rng() * 5;
      P.poly([[x, 0], [x + w, 0], [x + w * 0.5, h]], '#08182a'); P.poly([[x, 0], [x + w * 0.3, 0], [x + w * 0.5, h]], '#1e4a66');
      if (rng() < 0.15) P.px(x + w * 0.5, h + 2 + rng() * 6, '#8ad8ff');
    }
    P.rect(0, 0, W, 4, '#06121e');
    // the underground lake
    const ly = F - 20;
    P.gradient(0, ly, W, F - ly, ['#1a6a9a', '#2a8ac0', '#1a6090']);
    P.rect(0, ly, W, 0.5, '#8ad8ff');
    for (let i = 0; i < W / 4; i++) { const t = rng(); P.rect(rng() * W, ly + 1 + t * (F - ly - 2), 2 + t * 6, 0.5, t < 0.5 ? '#5ab8e8' : '#9ae4ff'); }
    // waterfall (left)
    const wx = 40;
    P.poly([[wx - 16, 6], [wx + 16, 6], [wx + 22, ly], [wx - 22, ly]], '#0e2a40');
    P.rect(wx - 8, 8, 16, ly - 8, '#3a9ad0');
    for (let k = 0; k < 40; k++) { const x = wx - 8 + rng() * 16, y = 8 + rng() * (ly - 14); P.rect(x, y, 0.5, 4 + rng() * 8, rng() < 0.5 ? '#c8f0ff' : '#6ac0ec'); }
    P.rect(wx - 8, 8, 1, ly - 8, '#9ae0ff'); P.rect(wx + 6, 8, 2, ly - 8, '#2a7ab0');
    for (let k = 0; k < 10; k++) P.ellipse(wx + (rng() - 0.5) * 28, ly + rng() * 4, 4 + rng() * 4, 2, 'rgba(210,240,255,0.5)');
    // rock columns
    for (const [cx, cw] of [[126, 14], [430, 16], [540, 12]]) {
      P.rect(cx - cw / 2, 0, cw, F, '#0e2a40'); P.rect(cx - cw / 2, 0, 2, F, '#2a5a7a'); P.rect(cx + cw / 2 - 4, 0, 4, F, '#081a2a');
      for (let y = 6; y < F; y += 7 + rng() * 6) P.rect(cx - cw / 2 + 2, y, cw - 4, 0.5, '#163a54');
      P.ellipse(cx, F - 1, cw * 0.9, 3, '#0a2234');
    }
    // crystal clusters
    for (const [x, s, c] of [[86, 1.1, '#6ae8ff'], [170, 0.7, '#8ab0ff'], [392, 0.8, '#6ae8ff'], [490, 1.3, '#8ab0ff'], [522, 0.7, '#b0f4ff']]) {
      glow(P, x, F - 10 * s, 9 * s, '120,220,255', 0.05, 3);
      for (const [dx, h, w] of [[-5, 14, 3], [0, 22, 4], [5, 12, 3], [8, 7, 2], [-8, 8, 2]]) {
        P.poly([[x + dx * s - w * s, F], [x + dx * s, F - h * s], [x + dx * s + w * s, F]], c);
        P.poly([[x + dx * s - w * s, F], [x + dx * s, F - h * s], [x + dx * s, F]], shadeHex(c, 0.4));
        P.rect(x + dx * s - 0.25, F - h * s + 1, 0.5, 1, '#ffffff');
      }
    }
    P.haze(F - 22, F, W, '#4ab0e0', 0.18);
    // wet rock ledge
    GROUNDS.dirt(P, W, H, F, ['#2a4a60', '#16283a'], rng);
    for (let i = 0; i < 16; i++) { const x = rng() * W, y = F + 5 + rng() * (H - F - 9), w = 6 + rng() * 10; P.ellipse(x, y, w, 1.6, '#1e6a96'); P.rect(x - w * 0.6, y - 0.5, w * 0.7, 0.5, '#8ad8ff'); }
    for (let i = 0; i < W / 8; i++) { const x = rng() * W, y = F + 2 + rng() * (H - F - 4); line(P, x, y, x + 2 + rng() * 5, y + (rng() - 0.5) * 2, 0.5, '#0c1a28'); }
    for (let i = 0; i < W / 10; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#6ae8ff' : '#2a6a8a');
  },

  // My Hero Academia — Kamino Ward after the blast: a crater of flattened blocks under a
  // smoke-red night, gutted towers leaning at the edges with exposed floors and rebar,
  // news and police helicopters sweeping searchlights, fires burning in the rubble.
  kaminoWard(P, W, H, F, rng) {
    sky(P, W, F, '#07060e', '#7a2a24');
    stars(P, W, F * 0.25, rng, W / 16);
    for (let x = 0; x < W;) { // far skyline, mostly dark
      const w = 8 + rng() * 14, h = 20 + rng() * 34;
      P.rect(x, F - 18 - h, w, h + 18, '#241a26');
      for (let wy = F - 16 - h; wy < F - 20; wy += 4) for (let wx = x + 1.5; wx < x + w - 2; wx += 3) if (rng() < 0.08) P.rect(wx, wy, 1, 1, '#ffb050');
      x += w + 1;
    }
    P.haze(F * 0.45, F - 10, W, '#ff7040', 0.2);
    for (let i = 0; i < 7; i++) smoke(P, 40 + rng() * (W - 80), F - 22 - rng() * 10, 10, rng, 'rgba(40,30,38,0.6)', 2.5);
    // helicopters + searchlights
    for (const [hx, hy, a] of [[110, 16, 0.5 + Math.PI], [460, 12, -0.45 + Math.PI], [300, 8, 0.1 + Math.PI]]) {
      beam(P, hx, hy + 2, 110, a, 0.14, 'rgba(230,240,255,0.08)'); beam(P, hx, hy + 2, 110, a, 0.06, 'rgba(240,248,255,0.08)');
      P.ellipse(hx, hy, 5, 2.5, '#14121c'); P.rect(hx + 3, hy - 0.5, 9, 1, '#14121c'); P.rect(hx + 11, hy - 2.5, 1, 3, '#14121c');
      P.rect(hx - 9, hy - 3.5, 18, 0.5, '#3a3448'); P.rect(hx - 0.5, hy - 3, 1, 1, '#14121c'); P.rect(hx - 4, hy + 2.5, 8, 0.5, '#14121c');
      P.px(hx - 1, hy + 0.5, '#ff4a4a'); P.px(hx + 11, hy - 2.5, '#4aff8a');
    }
    // leaning gutted towers at the edges
    const tower = (x, w, h, lean, c) => {
      const b = F + 2, t = b - h, pts = [[x, b], [x + lean, t + 6], [x + w * 0.5 + lean, t], [x + w * 0.7 + lean, t + 10], [x + w + lean, t + 4], [x + w, b]];
      P.poly(pts, c);
      for (let fy = t + 8; fy < b - 4; fy += 6) {
        const k = (b - fy) / h, ox = lean * k;
        for (let wx = 2; wx < w - 3; wx += 4) P.rect(x + ox + wx, fy, 2.5, 3, rng() < 0.12 ? '#ff8a3a' : rng() < 0.3 ? '#3a2e3a' : '#0c0a12');
        P.rect(x + ox, fy + 3.5, w, 0.5, shadeHex(c, 0.15));
      }
      P.rect(x + lean + w * 0.55, t + 2, 0.5, 8, '#8a6a5a'); P.rect(x + lean + w * 0.3, t + 5, 0.5, 6, '#8a6a5a');
    };
    tower(-6, 52, 92, 10, '#2e2832'); tower(56, 34, 58, -6, '#3a3040'); tower(150, 22, 30, 4, '#342c38');
    tower(390, 26, 40, -4, '#342c38'); tower(440, 40, 70, 8, '#3a3040'); tower(500, 66, 98, -12, '#2e2832');
    // a toppled slab and twisted steel
    P.poly([[160, F], [196, F - 16], [204, F - 12], [172, F + 2]], '#4a4250'); P.rect(178, F - 8, 0.5, 6, '#8a6a5a');
    P.poly([[370, F], [400, F - 10], [404, F - 6], [380, F + 2]], '#4a4250');
    for (const x of [30, 120, 190, 360, 420, 520]) flames(P, x, F, 10 + rng() * 14, rng);
    // cracked crater ground
    GROUNDS.asphalt(P, W, H, F, ['#2a2630', '#3a3440']);
    P.ellipse(W / 2, F + 26, 150, 18, '#1e1a24'); P.ellipse(W / 2, F + 25, 146, 16, '#262230'); P.ellipse(W / 2, F + 23, 140, 1, '#4a4250');
    for (let i = 0; i < 16; i++) { let x = W / 2 + (rng() - 0.5) * 300, y = F + 4 + rng() * (H - F - 8); for (let k = 0; k < 4; k++) { const nx = x + (rng() - 0.5) * 12, ny = y + (rng() - 0.5) * 4; line(P, x, y, nx, ny, 0.5, '#100e16'); x = nx; y = ny; } }
    rubble(P, W, H, F, rng, '#6a6270', W / 8);
    for (let i = 0; i < W / 12; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#ffb050' : '#ff6a3a');
  },

  // Your Name — the night Tiamat split over Itomori: the comet's long trail splitting
  // across a starry sky, the round crater lake ringed by mountains with the town's lights
  // on its shore, the shrine torii on the left hill and the school on the right.
  cometNight(P, W, H, F, rng) {
    sky(P, W, F, '#060a2e', '#4a4a9a');
    P.haze(F * 0.6, F, W, '#c890c8', 0.25);
    stars(P, W, F * 0.75, rng, W / 2.6, '#e0e8ff');
    // the comet: main trail (blue) and the fragment that breaks away (pink) — toward the centre
    const trail = (x0, y0, x1, y1, w, rgb, core) => {
      const n = 160;
      for (let i = 0; i <= n; i++) {
        const t = i / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, ww = w * (1 - t * 0.8);
        P.ellipse(x, y, ww * 1.8, ww * 0.9, `rgba(${rgb},${(0.05 + t * 0.08).toFixed(3)})`);
        P.ellipse(x, y, ww * 0.6, ww * 0.35, `rgba(${core},${(0.15 + t * 0.6).toFixed(3)})`);
      }
    };
    trail(W + 20, -6, 330, 30, 7, '120,200,255', '220,245,255');
    trail(520, 3, 300, 46, 5, '255,140,200', '255,225,240');
    trail(560, 10, 200, 8, 4, '140,210,255', '230,248,255');
    glow(P, 330, 30, 4, '220,245,255', 0.1, 3);
    // mountains around the lake
    const ridgeL = (base, amp, f, c, s) => { for (let x = 0; x < W; x++) { const h = amp * (0.6 + 0.4 * Math.sin(x * f + s) * Math.cos(x * f * 2.3 + s)); P.rect(x, base - h, 1, h + 40, c); } };
    ridgeL(F - 18, 26, 0.011, '#1c1a4c', 0.4);
    ridgeL(F - 12, 14, 0.02, '#16143e', 2.0);
    // the round lake with the comet's reflection
    const lx = W * 0.5, lyy = F - 10;
    P.ellipse(lx, lyy, 200, 9, '#2a2a72'); P.ellipse(lx, lyy - 0.5, 196, 7.5, '#36388a');
    for (let i = 0; i < 30; i++) { const x = lx - 160 + rng() * 320; P.rect(x, lyy - 6 + rng() * 11, 3 + rng() * 6, 0.5, Math.abs(x - 330) < 60 ? '#e8f4ff' : rng() < 0.5 ? '#9ad8ff' : '#ffb0e0'); }
    for (let i = 0; i < 40; i++) { const a = rng() * Math.PI * 2; P.px(lx + Math.cos(a) * 200, lyy + Math.sin(a) * 9 - 1, '#ffd070'); } // town lights on the shore
    for (let i = 0; i < 30; i++) P.px(rng() * W, F - 6 - rng() * 8, '#ffcc66');
    // shrine hill (left): torii, stone steps, the small shrine
    P.poly([[0, F], [0, F - 28], [40, F - 30], [110, F - 18], [150, F]], '#141232');
    const gx = 62, gb = F - 24;
    P.rect(gx - 12, gb - 22, 24, 2.5, '#d0343c'); P.rect(gx - 14, gb - 23.5, 28, 1.5, '#1a1420'); P.rect(gx - 9, gb - 18, 18, 1.5, '#d0343c');
    P.rect(gx - 8, gb - 20, 2.5, 20, '#d0343c'); P.rect(gx + 5.5, gb - 20, 2.5, 20, '#d0343c'); P.rect(gx - 7, gb - 20, 0.5, 20, '#ff6a6a');
    P.rect(gx - 1, gb - 18, 2, 3, '#e8d8a0');
    for (let s = 0; s < 6; s++) P.rect(gx - 6 + s * 2, gb + s * 1.5, 10, 1, '#4a466a');
    P.box(18, gb - 10, 22, 10, '#5a3a2a'); P.poly([[14, gb - 9], [29, gb - 18], [44, gb - 9]], '#2a2440'); P.rect(14, gb - 9.5, 30, 0.5, '#8a86b0');
    P.rect(26, gb - 7, 6, 7, '#ffcc66');
    // school on the right hill
    P.poly([[400, F], [440, F - 26], [W, F - 30], [W, F]], '#141232');
    P.box(452, F - 48, 90, 20, '#c8c8e0', { light: 0.1, dark: -0.3 }); P.rect(452, F - 48, 90, 1, '#e8e8ff');
    for (let wy = F - 44; wy < F - 30; wy += 6) for (let wx = 456; wx < 538; wx += 6) P.rect(wx, wy, 4, 3, rng() < 0.3 ? '#ffd88a' : '#3a3a6a');
    P.rect(492, F - 58, 10, 10, '#b8b8d8'); P.ellipse(497, F - 53, 3, 3, '#f4f4ff'); P.rect(496.75, F - 55, 0.5, 2, '#3a3a6a');
    P.rect(430, F - 76, 1, 50, '#2a2850'); for (let y = F - 74; y < F - 30; y += 8) P.rect(427, y, 7, 0.5, '#2a2850'); P.px(430, F - 77, '#ff4a4a'); // pylon
    cable(P, 430, F - 72, W, F - 70, 4, '#2a2850');
    // hill grass
    GROUNDS.grass(P, W, H, F, ['#22305a', '#141c3a'], rng, false);
    for (let i = 0; i < W / 8; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#aae6ff' : '#ffb0e0');
  },

  // Spirited Away — the Aburaya's great banquet hall where the feast spirals out of
  // control: red lacquer pillars, painted golden fusuma, a carved transom, red paper
  // lanterns, tatami floor, lacquered trays heaped with food and scattered gold.
  bathhouseHall(P, W, H, F, rng) {
    P.rect(0, 0, W, F, '#3a1410');
    // coffered ceiling
    P.gradient(0, 0, W, 18, ['#1a0806', '#3a140e']);
    for (let x = 0; x < W; x += 20) { P.rect(x, 0, 2, 18, '#6a2a14'); P.rect(x + 0.5, 0, 0.5, 18, '#c8843a'); }
    for (let y = 4; y < 18; y += 7) { P.rect(0, y, W, 1, '#6a2a14'); P.rect(0, y, W, 0.5, '#c8843a'); }
    for (let x = 10; x < W; x += 20) P.ellipse(x + 1, 11, 3, 2, '#2a6a5a');
    // carved transom band
    P.rect(0, 18, W, 12, '#5a1a10'); P.rect(0, 18, W, 1, '#e8b040'); P.rect(0, 29, W, 1, '#e8b040');
    for (let x = 0; x < W; x += 8) { P.ellipse(x + 4, 24, 3, 3, '#8a3a1c'); P.ellipse(x + 4, 24, 1.5, 1.5, '#e8b040'); P.rect(x, 20, 0.5, 8, '#2a0a06'); }
    // painted fusuma between pillars: gold leaf, waves, pine
    const panel = (x, w) => {
      P.gradient(x, 30, w, F - 30, ['#e8c060', '#d4a440', '#b8862e']);
      for (let wy = F - 22; wy < F - 2; wy += 5) for (let wx = x; wx < x + w; wx += 8) { P.ellipse(wx + 4, wy, 4, 2.5, '#3a7a8a'); P.ellipse(wx + 4, wy + 0.5, 2.5, 1.5, '#d4a440'); P.rect(wx + 1, wy - 2, 2, 0.5, '#e8f4f4'); }
      P.rect(x + w * 0.3, 40, 2, F - 64, '#4a2a1a'); for (const [dx, dy] of [[-6, 40], [4, 46], [-3, 52]]) P.ellipse(x + w * 0.3 + dx, dy, 8, 3, '#2a5a3a');
      P.ellipse(x + w * 0.75, 44, 7, 4, 'rgba(255,255,240,0.35)');
      P.rect(x + w / 2 - 0.5, 30, 1, F - 30, '#6a3a14'); P.ellipse(x + w / 2 - 3, F - 30, 1, 2, '#1a0a06'); P.ellipse(x + w / 2 + 3, F - 30, 1, 2, '#1a0a06');
      P.rect(x, 30, w, 1, '#3a1408'); P.rect(x, F - 2, w, 2, '#3a1408');
    };
    const step = 70;
    for (let x = 0; x < W; x += step) panel(x + 6, step - 12);
    // lanterns
    for (let x = step / 2 + 4; x < W; x += step) {
      P.rect(x - 0.25, 18, 0.5, 10, '#1a0a06');
      glow(P, x, 36, 7, '255,140,60', 0.06, 3);
      P.ellipse(x, 36, 6, 7.5, '#d8342a'); P.ellipse(x - 1.5, 35, 3.5, 6, '#f05a3a'); P.ellipse(x - 2, 33, 1.5, 3, '#ffb070');
      for (let y = 31; y < 42; y += 2.5) P.rect(x - 5.5, y, 11, 0.5, '#9a1a14');
      P.rect(x - 3.5, 28, 7, 1.5, '#1a0a06'); P.rect(x - 3.5, 43.5, 7, 1.5, '#1a0a06'); P.rect(x - 0.5, 45, 1, 3, '#e8b040');
    }
    // red lacquer pillars
    for (let x = 3; x < W + 6; x += step) {
      P.rect(x - 4, 18, 8, F - 18, '#b0281e'); P.rect(x - 4, 18, 1.5, F - 18, '#e8584a'); P.rect(x + 2, 18, 2, F - 18, '#6a140e');
      P.rect(x - 5, 30, 10, 2, '#e8b040'); P.rect(x - 5, F - 6, 10, 6, '#1a0a06'); P.rect(x - 5, F - 6, 10, 1, '#e8b040');
    }
    // the feast: low lacquer trays heaped with dishes (sides)
    const tray = (x, y, w) => {
      P.rect(x, y, w, 3, '#2a0a06'); P.rect(x, y, w, 1, '#c8342a'); P.rect(x + 1, y + 3, 1.5, 3, '#1a0606'); P.rect(x + w - 2.5, y + 3, 1.5, 3, '#1a0606');
      for (let k = 0; k < w / 6; k++) {
        const dx = x + 3 + k * 6, t = rng();
        if (t < 0.3) { P.ellipse(dx, y - 1, 2.5, 1, '#f4f0e8'); P.ellipse(dx, y - 2, 2, 1.6, '#ffffff'); } // rice
        else if (t < 0.55) { P.ellipse(dx, y - 1, 3, 1, '#e8e0d0'); P.ellipse(dx, y - 1.5, 2.5, 1, '#e88a5a'); P.poly([[dx + 2, y - 1.5], [dx + 4, y - 3], [dx + 4, y]], '#e88a5a'); } // fish
        else if (t < 0.8) { for (let j = 0; j < 4; j++) P.ellipse(dx - 1 + (j % 2) * 2, y - 1 - Math.floor(j / 2) * 1.5, 1.2, 1.2, ['#e83a3a', '#f0c040', '#7ac04a'][j % 3]); } // fruit
        else { P.ellipse(dx, y - 1, 2.5, 1.5, '#3a1a10'); P.ellipse(dx, y - 1.5, 2, 0.8, '#c8642a'); }
      }
    };
    for (const [x, y, w] of [[14, F - 8, 36], [56, F - 6, 30], [100, F - 9, 40], [150, F - 7, 30], [384, F - 7, 32], [424, F - 9, 40], [474, F - 6, 30], [514, F - 8, 38]]) tray(x, y, w);
    for (let i = 0; i < 8; i++) { const x = (rng() < 0.5 ? 10 + rng() * 170 : 380 + rng() * 170); P.ellipse(x, F - 4 - rng() * 3, 2, 1.3, '#c8a050'); P.ellipse(x, F - 4.5, 1.2, 0.6, '#3a1a10'); } // sake cups
    for (let i = 0; i < 6; i++) P.ellipse(rng() * W, F * 0.5 + rng() * F * 0.4, 16 + rng() * 10, 3.5, 'rgba(255,240,230,0.1)'); // steam
    // tatami floor
    P.gradient(0, F, W, H - F, ['#d8c47a', '#bca85e', '#9a8848']);
    let ty = F;
    for (let r = 0; ty < H; r++) {
      const rh = 8 + r * 4;
      P.rect(0, ty, W, 1.2, '#2a4a2a'); P.rect(0, ty + 1.2, W, 0.5, '#e8d890');
      for (let x = (r % 2) * 40; x < W; x += 80) { P.rect(x, ty, 1.2, rh, '#2a4a2a'); P.rect(x + 1.2, ty, 0.5, rh, '#e8d890'); }
      for (let y = ty + 2; y < ty + rh; y += 1.5) P.rect(0, y, W, 0.5, 'rgba(120,100,40,0.25)');
      ty += rh;
    }
    for (let i = 0; i < W / 10; i++) { const x = rng() * W, y = F + 3 + rng() * (H - F - 5); P.ellipse(x, y, 1.4, 0.9, '#ffd84a'); P.px(x - 0.5, y - 0.5, '#fff6c0'); } // scattered gold
    for (let i = 0; i < 6; i++) { const x = rng() * W, y = F + 6 + rng() * (H - F - 10); P.poly([[x, y], [x + 3, y - 1], [x + 4, y + 1]], '#e8e0d0'); P.poly([[x + 5, y + 1], [x + 7, y], [x + 7, y + 2]], '#c8342a'); } // broken dishes
  },

  // Demon Slayer — the Final Selection on Mt. Fujikasane: wisteria blooming out of season
  // all around, a pale full moon over the dark cedar forest, stone lanterns and the
  // shrine stairs at the forest's edge, petals scattered on the ground.
  finalSelection(P, W, H, F, rng) {
    sky(P, W, F, '#04060e', '#1e2448');
    stars(P, W, F * 0.5, rng, W / 6);
    const mxx = W * 0.72; moon(P, mxx, 32, 14, '#f4f0dc', '240,235,210');
    for (let x = -10; x < W; x += 6 + rng() * 6) pine(P, x, F - 10, 30 + rng() * 26, '#0c1420', 8); // far cedars
    P.haze(F * 0.5, F - 8, W, '#4a5680', 0.3);
    for (let x = -4; x < W; x += 8 + rng() * 10) { // tall cedar trunks
      if ((x > 200 && x < 360 && rng() < 0.6) || Math.abs(x - mxx) < 24) continue;
      const w = 2 + rng() * 3; P.rect(x, 10, w, F, '#0a0c14'); P.rect(x, 10, 0.5, F, '#2a3050');
      pine(P, x + w / 2, 24 + rng() * 20, 30, '#0a1218', 11);
    }
    P.haze(F - 20, F, W, '#6a6aa0', 0.25);
    // stone lanterns and the stair (left)
    const toro = (x, s) => {
      const b = F + 1, c = '#8a8aa0';
      P.rect(x - 4 * s, b - 3 * s, 8 * s, 3 * s, c); P.rect(x - 1.5 * s, b - 13 * s, 3 * s, 10 * s, c);
      P.rect(x - 5 * s, b - 15 * s, 10 * s, 2 * s, c); P.rect(x - 4 * s, b - 21 * s, 8 * s, 6 * s, shadeHex(c, -0.1)); P.rect(x - 2 * s, b - 20 * s, 4 * s, 4 * s, '#ffcf6a');
      P.poly([[x - 7 * s, b - 21 * s], [x, b - 26 * s], [x + 7 * s, b - 21 * s]], shadeHex(c, 0.1)); P.rect(x - 1 * s, b - 28 * s, 2 * s, 2 * s, c);
      glow(P, x, b - 18 * s, 3 * s, '255,200,100', 0.06, 3);
    };
    for (let s = 0; s < 7; s++) { P.rect(108 - s * 5, F - 2 - s * 4, 34, 4, s % 2 ? '#5a5a74' : '#64647e'); P.rect(108 - s * 5, F - 2 - s * 4, 34, 0.5, '#9a9ab8'); }
    toro(96, 1); toro(150, 1); toro(470, 0.9);
    // wisteria: trellised trees, heavy curtains at the sides
    const wist = (x0, x1, top, longSides) => {
      for (let x = x0; x < x1; x += 2 + Math.floor(rng() * 2)) {
        const side = Math.min(x, W - x) < W * 0.25, len = (side || !longSides ? 18 : 6) + rng() * (side ? 30 : 12);
        for (let y = 0; y < len; y++) { const w = Math.max(1, 3.2 - (y / len) * 3); P.rect(x - w / 2, top + y, w, 1, y % 3 === 0 ? '#c8a0f4' : y % 3 === 1 ? '#9a6ad8' : '#7a4ab8'); }
        P.px(x, top + len, '#e0c8ff');
      }
    };
    P.rect(0, 0, W, 4, '#1a1226');
    for (let x = 0; x < W; x += 6) P.ellipse(x, 3, 5, 3, rng() < 0.5 ? '#2a3a2a' : '#1e2e22');
    wist(0, W, 3, true);
    for (const tx of [20, 540]) { // gnarled wisteria trunks
      for (let y = 0; y < F; y++) P.rect(tx + Math.sin(y * 0.15) * 3 - 2.5, y, 5, 1, y % 4 ? '#3a2a24' : '#4a382e');
      P.rect(tx + 1, 0, 1, F, 'rgba(0,0,0,0.25)');
    }
    // forest floor with fallen petals
    GROUNDS.dirt(P, W, H, F, ['#2a2a40', '#16142a'], rng);
    for (let i = 0; i < W / 2; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#a06ae0' : '#c89af0');
    for (let i = 0; i < 30; i++) { const x = rng() * W, y = rng() * F; P.px(x, y, 'rgba(210,180,255,0.8)'); }
  },

  // Attack on Titan — Shiganshina's inner gate smashed open by the Armored Titan: the
  // colossal wall with its cannon walk, the gate arch blown through and pouring steam,
  // half-timbered houses and a church spire burning under a red smoky sky.
  brokenGate(P, W, H, F, rng) {
    sky(P, W, F, '#2a1a26', '#e88a4a');
    for (let i = 0; i < 4; i++) smoke(P, 200 + rng() * (W - 220), 40 + rng() * 20, 8, rng, 'rgba(60,40,44,0.35)', 4);
    const top = 16, wb = F - 18;
    P.gradient(0, top, W, wb - top, ['#b8aa92', '#9a8e7a', '#7a7064']); // the Wall
    for (let y = top + 6, row = 0; y < wb; y += 5, row++) { P.rect(0, y, W, 0.5, '#6a6254'); for (let x = (row % 2) * 6; x < W; x += 12) P.rect(x, y, 0.5, 5, '#6a6254'); }
    P.rect(0, top, W, 4, '#8a7e6c'); P.rect(0, top, W, 1, '#d8ccb4'); P.rect(0, top + 4, W, 1, '#4a4238');
    for (let x = 4; x < W; x += 30) { P.rect(x, top - 3, 6, 3, '#3a3a40'); P.rect(x + 5, top - 2.5, 6, 1.4, '#2a2a30'); P.ellipse(x + 2, top - 1, 2, 1.5, '#4a3a2a'); } // cannons
    P.haze(top, wb, W, '#ffb080', 0.18);
    // the gate: an arched passage in a buttressed frame, blasted through
    const gx = 96, gw = 70;
    P.box(gx - gw / 2 - 10, top + 6, gw + 20, wb - top - 6, '#a89a82', { light: 0.12, dark: -0.25 });
    for (let y = top + 10; y < wb; y += 5) P.rect(gx - gw / 2 - 10, y, gw + 20, 0.5, '#7a7064');
    const arch = [[gx - gw / 2, wb]]; for (let k = 0; k <= 12; k++) { const a = Math.PI * (k / 12); arch.push([gx - Math.cos(a) * gw / 2, wb - 34 - Math.sin(a) * 18]); } arch.push([gx + gw / 2, wb]);
    P.poly(arch, '#5a5048');
    const hole = [[gx - 30, wb], [gx - 32, wb - 26], [gx - 22, wb - 40], [gx - 12, wb - 44], [gx - 2, wb - 50], [gx + 10, wb - 46], [gx + 20, wb - 40], [gx + 30, wb - 28], [gx + 32, wb]];
    P.poly(hole, '#2a1a18');
    P.poly(hole.map(([x, y]) => [gx + (x - gx) * 0.82, wb - (wb - y) * 0.85]), '#f4b480'); // daylight beyond
    P.rect(gx - 26, wb - 8, 52, 8, '#d89068');
    for (let k = 0; k < 14; k++) P.ellipse(gx + (rng() - 0.5) * 70, wb - 2 - rng() * 6, 3 + rng() * 4, 2 + rng() * 2.5, rng() < 0.5 ? '#8a8070' : '#a89c88'); // fallen blocks
    for (let k = 0; k < 8; k++) P.ellipse(gx + (rng() - 0.5) * 40, wb - 30 - k * 6, 10 + k * 2, 5 + k, 'rgba(240,230,220,0.22)'); // steam
    // second (distant) section with a lone watchtower on the right
    P.rect(500, top - 10, 14, 10, '#9a8e7a'); P.poly([[498, top - 10], [507, top - 18], [516, top - 10]], '#5a3a2a');
    // the town: half-timbered houses, a church spire, fires
    const house = (x, w, h, c, roof) => {
      const b = F;
      P.box(x, b - h, w, h, c, { light: 0.1, dark: -0.25 });
      for (let k = x + 3; k < x + w - 2; k += 5) P.rect(k, b - h, 0.8, h, '#4a3022');
      P.rect(x, b - h * 0.55, w, 0.8, '#4a3022'); line(P, x + 1, b - h * 0.55, x + 5, b - h, 0.6, '#4a3022');
      for (let k = x + 2; k < x + w - 3; k += 6) P.rect(k, b - h + 2, 2, 2.5, rng() < 0.4 ? '#ffb040' : '#3a2a28');
      P.poly([[x - 1.5, b - h], [x + w / 2, b - h - w * 0.55], [x + w + 1.5, b - h]], roof); P.poly([[x + w / 2, b - h - w * 0.55], [x + w + 1.5, b - h], [x + w * 0.7, b - h]], shadeHex(roof, -0.25));
      P.rect(x + w * 0.7, b - h - w * 0.4, 2, 4, '#5a4a40');
    };
    for (let x = 0; x < W;) {
      const w = 14 + rng() * 12, h = 12 + rng() * 10;
      if (Math.abs(x + w / 2 - W / 2) > 78) {
        house(x, w, h, rng() < 0.5 ? '#e0d0b0' : '#d0bc98', rng() < 0.5 ? '#8a3a2a' : '#6a4a3a');
        if (rng() < 0.45) { flames(P, x + 2, F - h - w * 0.3, w - 4, rng); if (x > 150) smoke(P, x + w / 2, F - h - w * 0.5 - 6, 9, rng, 'rgba(50,40,44,0.55)', 3); }
      }
      x += w + 1;
    }
    const cx = 430; // church
    P.box(cx - 10, F - 30, 20, 30, '#d8c8a8'); P.poly([[cx - 12, F - 30], [cx, F - 62], [cx + 12, F - 30]], '#5a3a3a'); P.poly([[cx, F - 62], [cx + 12, F - 30], [cx + 4, F - 30]], '#3a2428');
    P.rect(cx - 0.5, F - 70, 1, 8, '#2a2020'); P.rect(cx - 3, F - 67, 6, 1, '#2a2020'); P.ellipse(cx, F - 20, 3, 4, '#3a2a28'); P.rect(cx - 3, F - 20, 6, 4, '#3a2a28');
    flames(P, cx - 8, F - 32, 16, rng, 1.4); smoke(P, cx + 4, F - 44, 12, rng, 'rgba(46,36,40,0.6)', 3);
    // cobbled square
    GROUNDS.cobble(P, W, H, F, ['#a89a86', '#7a6e5e'], rng);
    rubble(P, W, H, F, rng, '#9a9284', W / 10);
    for (let i = 0; i < W / 10; i++) P.px(rng() * W, F + rng() * (H - F), rng() < 0.5 ? '#ffb050' : '#ff6a3a');
  },

  // Evangelion — Operation Yashima: the sniping position on the summit of Mt. Futago at
  // midnight. All of Japan's power is cut, so Tokyo-3 below is pitch black; only the
  // transmission towers marching up the slopes, the bundled cables snaking over the
  // ground, the transformer banks and the giant positron rifle aimed at the centre glow.
  yashimaNight(P, W, H, F, rng) {
    sky(P, W, F, '#020414', '#14224a');
    stars(P, W, F * 0.7, rng, W / 2.5, '#d8e0ff');
    for (let i = 0; i < 4; i++) { const x = rng() * W, y = 10 + rng() * 24; P.ellipse(x, y, 40, 1.5, 'rgba(120,140,200,0.12)'); }
    // Hakone mountains and the dark city in the basin
    const mt = (base, amp, f, c, s) => { for (let x = 0; x < W; x++) { const h = amp * (0.5 + 0.5 * Math.sin(x * f + s) * Math.sin(x * f * 1.9 + s * 2)); P.rect(x, base - h, 1, h + 30, c); } };
    mt(F - 22, 30, 0.009, '#0c1230', 0.7);
    for (let x = 140; x < 440;) { const w = 3 + rng() * 6, h = 4 + rng() * 16; P.rect(x, F - 26 - h, w, h + 6, '#080c1e'); x += w + 0.5; } // blacked-out city
    for (let i = 0; i < 10; i++) P.px(150 + rng() * 280, F - 30 - rng() * 14, '#ff3a3a');
    mt(F - 12, 14, 0.016, '#0a0f26', 2.4);
    // transmission towers marching in from both sides, cables converging on the summit
    const tower = (x, b, h) => {
      const c = '#2a3258';
      line(P, x - h * 0.18, b, x - 1, b - h, 0.6, c); line(P, x + h * 0.18, b, x + 1, b - h, 0.6, c);
      for (let k = 0.15; k < 0.95; k += 0.15) { const y = b - h * k, hw = h * 0.18 * (1 - k) + 1; line(P, x - hw, y, x + hw, y - h * 0.15, 0.5, c); line(P, x + hw, y, x - hw, y - h * 0.15, 0.5, c); }
      P.rect(x - h * 0.22, b - h * 0.85, h * 0.44, 0.8, c); P.rect(x - h * 0.16, b - h * 0.7, h * 0.32, 0.8, c);
      P.px(x - 0.5, b - h - 1, '#ff3a3a');
      return [x - h * 0.22, b - h * 0.85, x + h * 0.22];
    };
    const left = [[16, F - 4, 56], [70, F - 14, 36], [112, F - 20, 22], [140, F - 24, 14]];
    const right = [[540, F - 4, 56], [490, F - 14, 36], [452, F - 20, 22], [426, F - 24, 14]];
    for (const set of [left, right]) {
      const arms = set.map(([x, b, h]) => tower(x, b, h));
      for (let i = 0; i + 1 < arms.length; i++) for (const side of [0, 2]) cable(P, arms[i][side], arms[i][1], arms[i + 1][side], arms[i + 1][1], 3, '#3a4470');
    }
    // the summit plateau (ground) and its gear
    P.haze(F - 14, F, W, '#2a3a7a', 0.3);
    GROUNDS.dirt(P, W, H, F, ['#1e2232', '#10121e'], rng);
    // transformer banks (left)
    for (let i = 0; i < 4; i++) {
      const x = 22 + i * 32, b = F + 4;
      P.box(x, b - 22, 24, 22, '#3a4054', { light: 0.15, dark: -0.35 });
      for (let k = 0; k < 4; k++) P.rect(x + 2 + k * 5.5, b - 28, 3, 6, '#5a6074');
      for (let k = 0; k < 4; k++) P.ellipse(x + 3.5 + k * 5.5, b - 29, 2.5, 1, '#8a90a8');
      for (let y = b - 18; y < b - 3; y += 3) P.rect(x + 3, y, 18, 0.8, '#2a2e3e');
      P.px(x + 20, b - 20, i % 2 ? '#ff3a3a' : '#ffcf4a'); glow(P, x + 20.5, b - 19.5, 1.5, '255,80,60', 0.06, 2);
    }
    // floodlight mast
    P.rect(160, F - 50, 1.5, 52, '#3a4054'); P.rect(154, F - 52, 14, 4, '#4a5064'); for (let k = 0; k < 3; k++) P.rect(156 + k * 4, F - 51, 2.5, 2, '#fff8d8');
    beam(P, 161, F - 50, 140, -0.6, 0.12, 'rgba(220,230,255,0.06)');
    // the positron rifle on its gantry (right), muzzle toward the centre
    const rx = 380, ry = F - 24;
    for (const lx of [420, 470, 506]) { P.poly([[lx - 7, F + 4], [lx - 2, ry + 4], [lx + 2, ry + 4], [lx + 7, F + 4]], '#2a2e3e'); P.rect(lx - 2, ry + 4, 0.5, F - ry, '#4a5068'); }
    P.rect(rx, ry, 70, 4, '#4a4e5e'); P.rect(rx, ry, 70, 1, '#7a8094'); P.rect(rx, ry + 3, 70, 1, '#2a2e3a'); // barrel
    for (let x = rx + 6; x < rx + 66; x += 8) P.rect(x, ry - 0.5, 2, 5, '#3a3e4c');
    P.rect(rx - 6, ry - 1, 8, 6, '#3a3e4c'); P.rect(rx - 7, ry + 0.5, 2, 3, '#1a1c24'); P.rect(rx - 7.5, ry + 1.5, 1, 1, '#9ad8ff'); // muzzle
    P.rect(rx + 70, ry - 6, 54, 14, '#3a3e4c'); P.rect(rx + 70, ry - 6, 54, 1, '#6a7084'); P.rect(rx + 70, ry + 7, 54, 1, '#1a1c24'); // receiver
    P.rect(rx + 84, ry - 13, 22, 7, '#4a4e5e'); P.rect(rx + 86, ry - 11, 7, 3, '#1a1c24'); P.rect(rx + 87, ry - 10.5, 5, 2, '#6ac8ff'); // scope
    for (let k = 0; k < 5; k++) P.rect(rx + 74 + k * 9, ry - 3, 6, 8, '#2e323e');
    P.rect(rx + 124, ry - 4, 12, 18, '#2e323e'); P.rect(rx + 136, ry, 30, 8, '#3a3e4c'); // stock + feed block
    for (let k = 0; k < 4; k++) P.px(rx + 74 + k * 9 + 2.5, ry, k % 2 ? '#ff3a3a' : '#ffcf4a');
    // bundled cables over the ground: from the edges into the rifle and the transformers
    const snake = (pts, c = '#0a0c14') => { for (let i = 0; i + 1 < pts.length; i++) { line(P, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 2.2, c); line(P, pts[i][0], pts[i][1] - 0.8, pts[i + 1][0], pts[i + 1][1] - 0.8, 0.5, '#3a4060'); } };
    snake([[W + 4, F + 30], [530, F + 22], [500, F + 14], [rx + 150, ry + 8]]);
    snake([[W + 4, F + 44], [520, F + 40], [470, F + 26], [rx + 124, ry + 12]]);
    snake([[100, F + 3], [140, F + 18], [200, F + 24], [260, F + 30], [330, F + 26], [380, F + 16], [rx + 100, ry + 8]]);
    snake([[60, F + 3], [80, F + 28], [150, F + 44], [260, F + 52], [370, F + 46], [440, F + 30], [rx + 130, ry + 12]]);
    snake([[-4, F + 12], [24, F + 10], [40, F + 4]]);
  },

  // Custom worlds: the space between worlds
  riftVoid(P, W, H, F, rng) {
    P.gradient(0, 0, W, F, ['#0a0418', '#2a0e4a', '#4a1a6a']);
    stars(P, W, F, rng, W / 4, '#c8a0ff');
    for (let i = 0; i < 6; i++) { let x = rng() * W, y = rng() * F * 0.8; for (let k = 0; k < 14; k++) { const nx = x + (rng() - 0.5) * 8, ny = y + 2 + rng() * 3; P.rect(nx, ny, 1, 1, '#d8a0ff'); x = nx; y = ny; } }
    for (let i = 0; i < 7; i++) { const x = rng() * W, y = F * 0.3 + rng() * F * 0.5, r = 3 + rng() * 6; P.poly([[x - r, y], [x, y - r * 0.6], [x + r, y], [x + r * 0.4, y + r]], '#2a1a3a'); P.rect(x - r, y, r * 2, 0.5, '#8a5aba'); }
    GROUNDS.stone(P, W, H, F, ['#3a2a4a', '#24183a']);
  },
};


const cache = new Map();
export function drawArena(id, W, H, F) {
  const key = `${id}:${W}x${H}x${F}`;
  if (cache.has(key)) return cache.get(key);
  const P = new Painter(W, H);
  const rng = mulberry32(hashString(`arena:${id}`));
  (ARENAS[id] ?? ARENAS.riftVoid)(P, W, H, F, rng);
  finish(P, W, H, F);
  cache.set(key, P.canvas);
  return P.canvas;
}
