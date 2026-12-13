// Live touches drawn over a world's cached backdrop: water glints, birds crossing the sky,
// twinkling stars, flickering lanterns, rising steam, fireflies, blinking warning lights.
// Positions are in the backdrop's art pixels (W x H, ground at F, see worlds.js) and
// mirror where those worlds paint their lanterns, sea and landmarks.
// Nothing moves when the system asks for reduced motion.

import { mulberry32, hashString } from '../core/rng.js';

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const seeds = new Map();
function points(id, n, fn) {
  const key = `${id}:${n}`;
  if (!seeds.has(key)) {
    const rng = mulberry32(hashString(key));
    seeds.set(key, Array.from({ length: n }, () => fn(rng)));
  }
  return seeds.get(key);
}

// ---------- effects (art-pixel coordinates; `a` maps them to the screen) ----------
function glints(a, id, y0, y1, n, color = '#ffffff', x0 = 0, x1 = a.W) {
  for (const g of points(`${id}g`, n, (r) => ({ x: x0 + r() * (x1 - x0), y: y0 + r() * (y1 - y0), ph: r() * 6.28, sp: 1.5 + r() * 2 }))) {
    const k = Math.sin(a.time * g.sp + g.ph);
    if (k < 0.75) continue;
    a.px(g.x, g.y, k > 0.93 ? 3 : 2, 1, color, (k - 0.75) * 4);
  }
}
function twinkle(a, id, y1, n, color = '#ffffff') {
  for (const s of points(`${id}s`, n, (r) => ({ x: r() * a.W, y: r() * y1, ph: r() * 6.28, sp: 1 + r() * 2.5 }))) {
    const k = (Math.sin(a.time * s.sp + s.ph) + 1) / 2;
    a.px(s.x, s.y, 1, 1, color, 0.25 + k * 0.75);
    if (k > 0.94) { a.px(s.x - 1, s.y, 1, 1, color, 0.6); a.px(s.x + 1, s.y, 1, 1, color, 0.6); a.px(s.x, s.y - 1, 1, 1, color, 0.6); a.px(s.x, s.y + 1, 1, 1, color, 0.6); }
  }
}
// a small flock gliding across, flapping; each bird loops at its own pace
function birds(a, id, n, y0, y1, color = '#3a3a4a') {
  for (const b of points(`${id}b`, n, (r) => ({ off: r() * 2000, sp: 6 + r() * 8, y: y0 + r() * (y1 - y0), ph: r() * 6.28, dir: r() < 0.5 ? 1 : -1 }))) {
    const span = a.W + 40;
    let x = ((a.time * b.sp + b.off) % span) - 20;
    if (b.dir < 0) x = a.W - x;
    const y = b.y + Math.sin(a.time * 0.8 + b.ph) * 2;
    const up = Math.sin(a.time * 9 + b.ph) > 0;
    a.px(x - 2, y + (up ? -1 : 0), 1.5, 0.6, color); a.px(x - 0.5, y, 1, 0.6, color); a.px(x + 0.5, y + (up ? -1 : 0), 1.5, 0.6, color);
  }
}
function flicker(a, list, rgb, r = 3) {
  for (const [i, [x, y]] of list.entries()) {
    const k = 0.55 + 0.25 * Math.sin(a.time * 7 + i * 1.7) + 0.2 * Math.sin(a.time * 13.3 + i);
    a.glow(x, y, r * (0.9 + k * 0.3), rgb, 0.18 * k);
  }
}
function steam(a, id, x, y, n, spread = 6, color = '240,240,248') {
  for (const s of points(`${id}st${x}`, n, (r) => ({ off: r() * 10, dx: (r() - 0.5) * spread }))) {
    const t = ((a.time * 0.35 + s.off) % 3) / 3;
    a.glow(x + s.dx + t * 6, y - t * 22, 2 + t * 6, color, 0.35 * (1 - t));
  }
}
function fireflies(a, id, n, y0, y1) {
  for (const f of points(`${id}f`, n, (r) => ({ x: r() * a.W, y: y0 + r() * (y1 - y0), ph: r() * 6.28, sp: 0.3 + r() * 0.5 }))) {
    const x = f.x + Math.sin(a.time * f.sp + f.ph) * 8, y = f.y + Math.cos(a.time * f.sp * 1.3 + f.ph) * 4;
    const k = (Math.sin(a.time * 2.5 + f.ph) + 1) / 2;
    a.glow(x, y, 2, '220,190,255', 0.25 * k);
    a.px(x, y, 1, 1, '#f4e8ff', 0.4 + k * 0.6);
  }
}
function blink(a, list, color = '#ff3a3a', rate = 1.2) {
  for (const [i, [x, y]] of list.entries()) if ((a.time * rate + i * 0.37) % 1 < 0.4) { a.glow(x, y, 2.5, '255,60,60', 0.3); a.px(x - 0.5, y - 0.5, 1.5, 1.5, color); }
}

const AMBIENT = {
  thousandSunny(a) { glints(a, 'sunny', a.F * 0.66, a.F - 13, 40); birds(a, 'sunny', 3, 6, 26, '#f4f8ff'); },
  hiddenLeaf(a) { birds(a, 'leaf', 4, 4, 30, '#3a4a5a'); },
  kameHouse(a) { glints(a, 'kame', a.F * 0.58, a.F - 2, 50); birds(a, 'kame', 3, 6, 30, '#f4f8ff'); },
  palletTown(a) { birds(a, 'pallet', 4, 6, 34, '#7a5a3a'); },
  uaHigh(a) { birds(a, 'ua', 3, 4, 30, '#4a5a6a'); glints(a, 'ua', 6, a.F - 40, 18, '#e8f6ff', a.W * 0.52 - 66, a.W * 0.52 + 66); },
  miyamizuShrine(a) {
    twinkle(a, 'miya', a.F * 0.42, 40);
    glints(a, 'miya', a.F - 48, a.F - 24, 24, '#ffe0d0', a.W * 0.4, a.W * 0.74);
    const gx = a.W * 0.3;
    flicker(a, [[gx - 22 + 0.5, a.F - 10], [gx + 20 + 0.5, a.F - 10]], '255,210,120', 2.5);
  },
  aburaya(a) {
    // lanterns on the bridge posts, and the ones hung on the bathhouse (drawn at 0.88 around its base)
    const list = [], bx = a.W * 0.6, b = a.F - 4;
    for (let x = 6; x < a.W; x += 60) list.push([x + 1.25, a.F - 22]);
    for (const s of [-1, 1]) for (const dy of [30, 48, 66]) list.push([bx + s * 47 * 0.88, b - dy * 0.88]);
    flicker(a, list, '255,200,110', 3);
    steam(a, 'abu', bx - 74, 2, 5, 8, '70,60,76');
    glints(a, 'abu', a.F - 23, a.F - 11, 20, '#ffd8b0');
  },
  fujikasane(a) {
    twinkle(a, 'fuji', a.F * 0.5, 34);
    fireflies(a, 'fuji', 12, a.F * 0.4, a.F + 20);
    const mx = a.W * 0.5;
    flicker(a, [mx - 44, mx + 42, mx - 24, mx + 22].map((x) => [x + 1.25, (Math.abs(x - mx) < 30 ? a.F - 16 : a.F) - 11]), '255,210,120', 2.5);
  },
  shiganshina(a) {
    const tx = a.W * 0.6;
    for (const dx of [-34, -18, 18, 34]) steam(a, `shig${dx}`, tx + dx, 10, 3, 8, '255,250,240');
    steam(a, 'shighand', tx + 50, 40, 3, 10, '255,250,240');
    birds(a, 'shig', 3, 6, 24, '#2a2a30');
  },
  tokyo3(a) {
    blink(a, [[a.W * 0.05, a.F - 80], [a.W * 0.42, a.F - 70]]);
    twinkle(a, 'tok', a.F * 0.25, 14, '#ffe0c8');
  },
};
Object.assign(AMBIENT, {
  ninjaVillage: AMBIENT.hiddenLeaf, pirateShip: AMBIENT.thousandSunny, coralCove: AMBIENT.kameHouse,
  willowTown: AMBIENT.palletTown, heroAcademy: AMBIENT.uaHigh, moonGrove: AMBIENT.fujikasane,
  foxShrine: AMBIENT.miyamizuShrine, hotSpring: AMBIENT.aburaya, skyRampart: AMBIENT.shiganshina,
  neonHarbor: AMBIENT.tokyo3,
});

// r = the floor's screen rect; W/H/F = the backdrop's art size.
export function drawAmbient(ctx, id, r, W, H, F, time) {
  const fn = AMBIENT[id];
  if (!fn || reduced()) return;
  const sx = r.iw / W, sy = r.ih / H;
  const a = {
    W, H, F, time,
    px(x, y, w, h, color, alpha = 1) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(r.ix + x * sx), Math.round(r.iy + y * sy), Math.max(1, Math.round(w * sx)), Math.max(1, Math.round(h * sy)));
    },
    glow(x, y, rad, rgb, alpha) {
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = `rgb(${rgb})`;
      ctx.beginPath();
      ctx.ellipse(r.ix + x * sx, r.iy + y * sy, rad * sx, rad * sy, 0, 0, Math.PI * 2);
      ctx.fill();
    },
  };
  ctx.save();
  fn(a);
  ctx.restore();
}
