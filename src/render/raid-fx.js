// Rift raid drawing, mixed into Renderer: the boss arena reveal, the boss itself (depth
// sorted with the characters), its telegraphs, shields, minions, weak point, the team
// ultimate, hit sparks, the fighting-game HUD and the intro card. Also the flying
// Dragon Ball. `r` is always the floor's screen rect; world units -> CSS px via this.unit.

import { bossFrame, bossTint, FRAMES } from './boss-art.js';
import { drawArena } from './arenas.js';

const TITLE = '"Dela Gothic One", "M PLUS Rounded 1c", system-ui, sans-serif';
const BODY = '"M PLUS Rounded 1c", system-ui, sans-serif';
const TAU = Math.PI * 2;

function outlined(ctx, text, x, y, fill, stroke = 'rgba(14,8,24,0.95)', lw = 3) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

export const RAID_DRAW = {
  // ---------- arena: torn open around the boss, a glowing Rift edge while it opens ----------
  drawArenaLayer(floor, r) {
    const a = this.world.arena;
    if (!a || a.floor !== floor || a.k <= 0) return;
    const ctx = this.ctx;
    const ppu = this.world.balance.pixelsPerUnit;
    const W = Math.round(this.world.width * ppu), H = Math.round(this.world.height * ppu), F = Math.round(this.world.floorY * ppu);
    const img = drawArena(a.id, W, H, F);
    const b = this.world.boss;
    const cx = r.ix + (b ? b.x : this.world.width / 2) * this.unit, cy = r.iy + (b ? b.y : this.world.height / 2) * this.unit;
    const ease = 1 - (1 - a.k) ** 3;
    const R = ease * Math.hypot(r.iw, r.ih);
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, R, R * 0.8, 0, 0, TAU);
    ctx.clip();
    ctx.drawImage(img, r.ix, r.iy, r.iw, r.ih);
    ctx.restore();
    if (a.k < 1) { // the tear's edge
      ctx.save();
      ctx.lineWidth = 3 * this.px;
      ctx.strokeStyle = `rgba(190,120,255,${0.9 * (1 - a.k)})`;
      ctx.shadowColor = '#c070ff';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.ellipse(cx, cy, R, R * 0.8, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  },

  // Screen-space shake for the boss floor (call inside the floor's clip).
  raidShake(floor) {
    const w = this.world;
    const s = w.boss?.floor === floor || w.arena?.floor === floor ? w.shake : 0;
    if (s <= 0) return null;
    const amp = Math.min(6, s * 14) * this.px;
    return { x: Math.round(Math.sin(w.time * 97) * amp), y: Math.round(Math.cos(w.time * 83) * amp * 0.6) };
  },

  // Feet line of the boss in world units (for depth sorting with characters).
  bossFeet(b) {
    return b.homeY + this.world.art(b.def.size[1] / 2) * (b.elite ? 1.1 : 1) * b.grow;
  },

  bossPose(b) {
    if (b.dying || b.stagger > 0) return 'stagger';
    if (b.tele || b.roar > 0 || b.intro > 0.3) return 'wind';
    return 'idle';
  },

  // ---------- the boss sprite ----------
  drawBossActor(b, r, time) {
    const ctx = this.ctx, p = this.px, u = this.unit, w = this.world;
    const pose = this.bossPose(b);
    const fps = pose === 'idle' ? 7 : 12;
    const img = bossFrame(b.def, { frame: Math.floor(b.anim * fps) % FRAMES, pose, armor: b.armor > 0 });
    const scale = (b.elite ? 1.1 : 1) * b.grow * (b.dying ? 1 + b.dying * 0.25 : 1);
    const dw = this.snap(img.width * p * scale), dh = this.snap(img.height * p * scale);
    const shake = b.shake > 0 ? Math.round(Math.sin(time * 90) * 1.5) * p : 0;
    const cx = r.ix + this.snap(b.x * u) + shake, cy = r.iy + this.snap(b.y * u);
    let x = cx - dw / 2, y = cy - dh / 2;
    const groundY = r.iy + this.snap((w.floorY + w.art(Math.max(b.def.ground ?? 24, 6))) * u);
    // shadow on the ground (smaller under hovering bosses)
    if (!b.submerged) this.drawEllipseShadow(cx, groundY - 2 * p, dw * (b.def.float ? 0.22 : 0.34), 3 * p);

    ctx.save();
    let alpha = b.dying ? Math.max(0, 1 - b.dying / 1.1) : 1;
    // intro: rises out of a Rift portal
    if (b.intro > 0) {
      const k = Math.min(1, 1 - (b.intro - 0.2) / ((w.balance.boss.introSec ?? 1.5) - 0.2));
      this.drawPortal(cx, y + dh, dw * 0.6, time, 1 - k * 0.6);
      ctx.beginPath(); ctx.rect(x - dw, y + dh * (1 - k) - 2, dw * 3, dh * k + 4); ctx.clip();
    }
    // submerged (Sea King): sinks below the surface
    if (b.submerged > 0) {
      const total = 2.4, since = total - b.submerged;
      const sink = Math.min(1, since / 0.4, b.submerged / 0.35);
      y += sink * dh * 0.9;
      ctx.beginPath(); ctx.rect(x - dw, r.iy, dw * 3, cy + dh / 2 - r.iy); ctx.clip();
    }
    ctx.globalAlpha = alpha;
    if (b.elite) { // golden aura outline
      const g = bossTint(img, '#ffcf3a');
      ctx.globalAlpha = alpha * (0.55 + Math.sin(time * 5) * 0.25);
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [1, -1], [-1, 1]]) ctx.drawImage(g, x + dx * p, y + dy * p, dw, dh);
      ctx.globalAlpha = alpha;
    }
    if (b.enraged && !b.dying) { // red rage outline
      const g = bossTint(img, '#ff2a3a');
      ctx.globalAlpha = alpha * (0.45 + Math.sin(time * 9) * 0.25);
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) ctx.drawImage(g, x + dx * p, y + dy * p, dw, dh);
      ctx.globalAlpha = alpha;
    }
    ctx.drawImage(img, x, y, dw, dh);
    if (b.enraged && !b.dying) { ctx.globalAlpha = alpha * (0.06 + Math.sin(time * 9) * 0.04); ctx.drawImage(bossTint(img, '#ff3040'), x, y, dw, dh); }
    if (b.flash > 0 || b.dying) { ctx.globalAlpha = b.dying ? Math.min(1, b.dying * 2) * alpha : 0.75; ctx.drawImage(bossTint(img, '#ffffff'), x, y, dw, dh); }
    ctx.restore();
    this.bossRect = { x, y, w: dw, h: dh, cx, cy };
  },

  drawPortal(cx, cy, rw, time, k) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalAlpha = Math.max(0, k);
    for (let i = 3; i >= 0; i--) {
      ctx.fillStyle = ['#1a0830', '#3a1060', '#8a3ae8', '#e0b0ff'][3 - i];
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw * (0.4 + i * 0.2) * (1 + Math.sin(time * 8 + i) * 0.04), rw * 0.12 * (1 + i * 0.3), 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  // ---------- on the ground, under the characters: danger zone and where things will land ----------
  drawBossUnderlay(floor, r, time) {
    const b = this.world.boss;
    if (!b || b.floor !== floor || b.dying) return;
    const ctx = this.ctx, u = this.unit, w = this.world;
    if (b.tele && b.def.attack === 'stun') {
      const k = b.tele.t / b.tele.dur, gy = r.iy + w.floorY * u;
      ctx.globalAlpha = 0.1 + k * 0.16 + Math.sin(time * 18) * 0.05;
      ctx.fillStyle = '#ff2a3a';
      ctx.fillRect(r.ix, gy, r.iw, r.iy + r.ih - gy);
      ctx.globalAlpha = 1;
    }
    for (const m of b.minions) {
      if (m.kind === 'bullet' && m.t >= 0) this.drawTargetMark(r.ix + m.tx * u, r.iy + m.ty * u, time, '#ffb060', Math.min(1, m.t / m.dur + 0.2));
      if (m.kind === 'meteor') this.drawTargetMark(r.ix + m.tx * u, r.iy + m.ty * u, time, '#ff6a8a', Math.max(0, m.t / m.dur));
      if (m.kind === 'hand' && !m.grabbed) this.drawTargetMark(r.ix + m.x * u, r.iy + (m.y + w.art(28)) * u, time, '#ff5a5a', Math.min(1, m.t / m.warn));
    }
  },

  // ---------- everything around the boss, drawn above the characters ----------
  drawBossOverlay(floor, r, time) {
    const w = this.world, b = w.boss;
    const ctx = this.ctx, p = this.px, u = this.unit;
    const S = (x, y) => [r.ix + x * u, r.iy + y * u];
    // sparks from hits
    for (const s of w.sparks) {
      if (s.floor !== floor) continue;
      const [x, y] = S(s.x, s.y);
      ctx.globalAlpha = 1 - s.t / s.dur;
      ctx.fillStyle = s.color;
      const sz = (s.t < s.dur * 0.4 ? 2 : 1) * p;
      ctx.fillRect(this.snap(x), this.snap(y), sz, sz);
    }
    ctx.globalAlpha = 1;
    // the team ultimate: beams from every fighter, then a white-out
    if (w.ultFx?.floor === floor && b) {
      const f = w.ultFx, k = f.t / f.dur;
      const [bx, by] = S(b.x, b.y);
      ctx.save();
      ctx.lineCap = 'round';
      for (const [i, a] of f.from.entries()) {
        const [ax, ay] = S(a.x, a.y);
        const grow = Math.min(1, k * 2.5 - i * 0.08);
        if (grow <= 0) continue;
        const ex = ax + (bx - ax) * grow, ey = ay + (by - ay) * grow;
        ctx.globalAlpha = Math.max(0, 1 - k) * 0.9;
        ctx.strokeStyle = ['#ffe14a', '#7ae8ff', '#ff7ad8', '#9aff8a'][i % 4];
        ctx.lineWidth = 6 * p * (1 - k * 0.5);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 * p;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
      }
      if (k > 0.35 && k < 0.75) { ctx.globalAlpha = (1 - Math.abs(k - 0.45) / 0.3) * 0.7; ctx.fillStyle = '#fffbe0'; ctx.fillRect(r.ix, r.iy, r.iw, r.ih); }
      ctx.globalAlpha = Math.min(1, (1 - k) * 2);
      ctx.font = `${Math.round(16 * p)}px ${TITLE}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      outlined(ctx, 'ULTIMATE!', r.ix + r.iw / 2, r.iy + r.ih * 0.32 - k * 10 * p, '#fff3a0', 'rgba(60,20,0,0.95)', 4);
      ctx.restore();
    }
    if (!b || b.floor !== floor) return;
    if (!b.dying) {
      this.drawBossDefences(b, r, time);
      this.drawMinions(b, r, time);
      this.drawWeakPoint(b, r, time);
      this.drawTelegraph(b, r, time);
    }
    this.drawBossHud(b, r, time);
    if (b.intro > 0) this.drawIntroCard(b, r);
  },

  drawBossDefences(b, r, time) {
    const ctx = this.ctx, p = this.px, u = this.unit, w = this.world;
    const bx = r.ix + b.x * u, by = r.iy + b.y * u;
    const [rx, ry] = b.def.hit.map((v) => w.art(v) * u * (b.elite ? 1.1 : 1) * b.grow);
    if (b.shield > 0) { // Mewtwo's Barrier: a hex-lit bubble that cracks as it weakens
      const k = b.shield / Math.max(1, b.shieldMax);
      ctx.save();
      ctx.globalAlpha = 0.25 + k * 0.35;
      ctx.fillStyle = 'rgba(200,160,255,0.25)';
      ctx.strokeStyle = '#e0c8ff';
      ctx.lineWidth = 2 * p;
      ctx.beginPath(); ctx.ellipse(bx, by, rx * 1.25, ry * 1.15, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 0.5 * k;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + time * 0.4;
        ctx.fillStyle = '#f0e0ff';
        ctx.fillRect(bx + Math.cos(a) * rx * 1.05 - p, by + Math.sin(a) * ry * 0.95 - p, 2 * p, 2 * p);
      }
      ctx.restore();
    }
    if (b.field) { // Ramiel's AT Field: orange octagons rippling outward
      ctx.save();
      ctx.lineWidth = 2 * p;
      for (let i = 0; i < 3; i++) {
        const k = ((time * 1.4 + i / 3) % 1);
        ctx.globalAlpha = (1 - k) * 0.85;
        ctx.strokeStyle = i % 2 ? '#ffd080' : '#ff9a30';
        const R = rx * (1 + k * 0.7);
        ctx.beginPath();
        for (let j = 0; j <= 8; j++) { const a = (j / 8) * TAU + Math.PI / 8; ctx.lineTo(bx + Math.cos(a) * R, by + Math.sin(a) * R * 1.05); }
        ctx.stroke();
      }
      ctx.restore();
    }
    if (b.stagger > 0) { // staggered: a yellow ring of stars and a label
      ctx.save();
      ctx.font = `${Math.max(11, Math.round(7 * p))}px ${TITLE}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      ctx.globalAlpha = 0.75 + Math.sin(time * 10) * 0.25;
      outlined(ctx, `STAGGERED ×${w.balance.boss.staggerDamageMult}`, bx, by - ry - 3 * p, '#ffe14a');
      ctx.restore();
    }
    if (b.submerged > 0 && b.surfaceX != null) { // ripple where it will surface: click it
      const sx = r.ix + b.surfaceX * u, sy = r.iy + (w.floorY + w.art(10)) * u;
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const k = (time * 1.2 + i / 3) % 1;
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = '#d8f6ff';
        ctx.lineWidth = p * 1.5;
        ctx.beginPath(); ctx.ellipse(sx, sy, (10 + k * 30) * p, (3 + k * 8) * p, 0, 0, TAU); ctx.stroke();
      }
      ctx.globalAlpha = 0.6 + Math.sin(time * 12) * 0.4;
      ctx.font = `${Math.max(11, Math.round(6.5 * p))}px ${TITLE}`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
      outlined(ctx, 'AMBUSH IT!', sx, sy - 10 * p, '#9ae8ff');
      ctx.restore();
    }
  },

  drawMinions(b, r, time) {
    const ctx = this.ctx, p = this.px, u = this.unit, w = this.world;
    const px = (x, y, s, c) => { ctx.fillStyle = c; ctx.fillRect(this.snap(x), this.snap(y), s * p, s * p); };
    for (const m of b.minions) {
      if (m.t < 0 && m.kind !== 'meteor') continue;
      const x = r.ix + m.x * u, y = r.iy + m.y * u;
      if (m.kind === 'bullet') { // compressed sand balls
        for (let i = 1; i < 6; i++) { ctx.globalAlpha = 0.5 - i * 0.08; px(x - (m.tx - m.x0) * u * 0.02 * i, y - 0, 3, '#e8cc90'); }
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#c89a5a'; ctx.beginPath(); ctx.arc(x, y, 5 * p, 0, TAU); ctx.fill();
        ctx.fillStyle = '#e8c88a'; ctx.beginPath(); ctx.arc(x - 1.5 * p, y - 1.5 * p, 2.5 * p, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#3a2a5a'; ctx.lineWidth = p; ctx.beginPath(); ctx.arc(x, y, 5 * p, 0, TAU); ctx.stroke();
      } else if (m.kind === 'meteor') {
        if (m.t >= 0) {
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = '#9ae8ff'; ctx.lineWidth = 4 * p;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (m.tx - m.x0) * u * 0.25, y - (m.ty - m.y0) * u * 0.25); ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.fillStyle = '#4a4868'; ctx.beginPath(); ctx.arc(x, y, 5 * p, 0, TAU); ctx.fill();
          ctx.fillStyle = '#ff8ad0'; ctx.beginPath(); ctx.arc(x, y, 2.5 * p, 0, TAU); ctx.fill();
          ctx.strokeStyle = '#e0f8ff'; ctx.lineWidth = p; ctx.beginPath(); ctx.arc(x, y, 5.5 * p, 0, TAU); ctx.stroke();
        }
      } else if (m.kind === 'blob') { // pieces of Buu crawling home
        const sq = 1 + Math.sin(time * 14 + m.x0 * 10) * 0.15;
        ctx.fillStyle = '#f7a0c6'; ctx.beginPath(); ctx.ellipse(x, y, 6 * p * sq, 5 * p / sq, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#5a1a3a'; ctx.lineWidth = p; ctx.stroke();
        px(x - 3 * p, y - p, 1, '#1a1a24'); px(x + 2 * p, y - p, 1, '#1a1a24'); px(x - p, y + 2 * p, 2, '#8a1a3a');
      } else if (m.kind === 'gold') { // bait
        const tw = Math.sin(time * 9 + m.tx * 20) > 0.6;
        ctx.fillStyle = '#d89a1a'; ctx.beginPath(); ctx.ellipse(x, y, 5 * p, 3.5 * p, 0, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffd84a'; ctx.beginPath(); ctx.ellipse(x - p, y - p, 3.5 * p, 2.2 * p, 0, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#5a3a0a'; ctx.lineWidth = p; ctx.beginPath(); ctx.ellipse(x, y, 5 * p, 3.5 * p, 0, 0, TAU); ctx.stroke();
        if (tw) { px(x + 3 * p, y - 5 * p, 1, '#ffffff'); px(x + 2 * p, y - 4 * p, 3, 'rgba(255,255,255,0.6)'); }
      } else if (m.kind === 'hand') { // a hand bursting from the ground
        const gy = y + w.art(28) * u;
        if (!m.grabbed) continue;
        const rise = Math.min(1, (m.t - m.warn) / 0.2);
        ctx.fillStyle = '#86a670';
        ctx.fillRect(this.snap(x - 4 * p), this.snap(gy - 20 * p * rise), 8 * p, 20 * p * rise);
        for (let i = -1.5; i <= 1.5; i++) ctx.fillRect(this.snap(x + i * 3 * p - p), this.snap(gy - 26 * p * rise), 2 * p, 8 * p * rise);
        ctx.strokeStyle = '#2a3a22'; ctx.lineWidth = p; ctx.strokeRect(this.snap(x - 4 * p), this.snap(gy - 20 * p * rise), 8 * p, 20 * p * rise);
        ctx.font = `${Math.max(10, Math.round(5.5 * p))}px ${TITLE}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.globalAlpha = 0.6 + Math.sin(time * 12) * 0.4;
        outlined(ctx, 'CLICK!', x, gy - 28 * p, '#ffd0a0');
        ctx.globalAlpha = 1;
      }
    }
    ctx.globalAlpha = 1;
  },

  drawTargetMark(x, y, time, color, k) {
    const ctx = this.ctx, p = this.px;
    ctx.save();
    ctx.globalAlpha = 0.35 + k * 0.5;
    ctx.strokeStyle = color;
    ctx.lineWidth = p;
    const R = (12 - k * 6) * p;
    ctx.beginPath(); ctx.ellipse(x, y, R, R * 0.4, 0, 0, TAU); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x, y, R * 0.4, R * 0.16, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  },

  drawWeakPoint(b, r, time) {
    const wp = this.world.weakPoint();
    if (!wp || b.intro > 0) return;
    const ctx = this.ctx, p = this.px;
    const x = r.ix + wp.x * this.unit, y = r.iy + wp.y * this.unit;
    const R = (6 + Math.sin(time * 8) * 1.2) * p;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 1.5);
    ctx.strokeStyle = b.def.noCrit ? '#ff4a6a' : '#ff7ad8';
    ctx.lineWidth = 1.5 * p;
    ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
    for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); ctx.fillStyle = '#ffffff'; ctx.fillRect(R - p, -p / 2, 3 * p, p); }
    ctx.rotate(-time * 3);
    ctx.fillStyle = 'rgba(255,122,216,0.45)';
    ctx.fillRect(-1.5 * p, -1.5 * p, 3 * p, 3 * p);
    ctx.restore();
  },

  // The wind-up: a shrinking red ring, the move's name and how many hits interrupt it.
  drawTelegraph(b, r, time) {
    if (!b.tele) return;
    const ctx = this.ctx, p = this.px, u = this.unit, w = this.world;
    const k = b.tele.t / b.tele.dur;
    const bx = r.ix + b.x * u, by = r.iy + b.y * u;
    const [rx, ry] = b.def.hit.map((v) => w.art(v) * u * (b.elite ? 1.1 : 1) * b.grow);
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = '#ff4a4a';
    ctx.lineWidth = 2 * p;
    const g = 1.15 + (1 - k) * 0.6; // closes in on the body as the attack charges
    ctx.beginPath(); ctx.ellipse(bx, by, rx * g, ry * g, 0, 0, TAU); ctx.stroke();
    ctx.strokeStyle = '#ffd0d0';
    ctx.lineWidth = p;
    ctx.beginPath(); ctx.ellipse(bx, by, rx * 1.1, ry * 1.1, 0, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
    // label and interrupt pips
    const need = w.balance.boss.interruptHits;
    const T = r.iy + 36 * p; // just under the HP bar and gauges
    const lx = Math.min(r.ix + r.iw - 50 * p, Math.max(r.ix + 50 * p, bx));
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${Math.max(12, Math.round(8 * p))}px ${TITLE}`;
    const blink = Math.sin(time * 16) > 0;
    outlined(ctx, `! ${b.tele.name} !`, lx, T, blink ? '#ff5a5a' : '#ffffff', 'rgba(40,0,0,0.95)', 3);
    const pw = 4 * p, gap = 1.5 * p, total = need * pw + (need - 1) * gap;
    for (let i = 0; i < need; i++) {
      ctx.fillStyle = i < b.tele.hits ? '#7affe0' : 'rgba(20,10,30,0.8)';
      ctx.fillRect(this.snap(lx - total / 2 + i * (pw + gap)), this.snap(T + 6 * p), pw, 2.5 * p);
    }
    ctx.font = `700 ${Math.max(10, Math.round(5 * p))}px ${BODY}`;
    outlined(ctx, 'hit it to interrupt!', lx, T + 13 * p, '#ffe0e0', 'rgba(40,0,0,0.9)', 2.5);
    ctx.restore();
  },

  // ---------- HUD: name plate, HP with a trailing damage bar, break gauge, timer, ultimate ----------
  drawBossHud(b, r, time) {
    const ctx = this.ctx, p = this.px, w = this.world;
    const dt = 1 / 60;
    b.hpGhost ??= b.hp;
    b.ghostWait = b.hp < b.hpGhost - 0.5 ? (b.ghostWait ?? 0.4) - dt : 0.4;
    if (b.ghostWait <= 0 || b.hp > b.hpGhost) b.hpGhost += (b.hp - b.hpGhost) * Math.min(1, dt * 5);
    const pad = 4 * p, top = r.iy + 3 * p;
    const left = r.ix + pad, right = r.ix + r.iw - pad - 18 * p; // room for the scroll buttons
    ctx.save();
    ctx.globalAlpha = b.dying ? Math.max(0, 1 - b.dying * 2) : b.intro > 0 ? Math.max(0, 1 - b.intro) : 1;
    // name plate
    const nameSize = Math.max(11, Math.round(7 * p));
    ctx.font = `${nameSize}px ${TITLE}`;
    ctx.textBaseline = 'top'; ctx.textAlign = 'left';
    const name = `${b.elite ? '★ ' : ''}${b.name}`;
    outlined(ctx, name, left, top, b.elite ? '#ffd86a' : '#ffffff');
    const nw = ctx.measureText(name).width;
    ctx.font = `700 ${Math.max(9, Math.round(4.6 * p))}px ${BODY}`;
    outlined(ctx, b.enraged ? 'ENRAGED' : b.title, left + nw + 4 * p, top + nameSize * 0.3, b.enraged ? '#ff6a6a' : 'rgba(255,255,255,0.8)', 'rgba(14,8,24,0.9)', 2.5);
    // timer
    const left_s = Math.max(0, b.dur - b.t);
    ctx.font = `${Math.max(13, Math.round(9 * p))}px ${TITLE}`;
    ctx.textAlign = 'right';
    const hurry = left_s < 8 && !b.dying;
    outlined(ctx, `${Math.ceil(left_s)}`, right, top - p, hurry && Math.sin(time * 14) > 0 ? '#ff5a5a' : '#ffffff');
    const tw = ctx.measureText('00').width + 4 * p;
    // HP bar
    const bx = left, by = top + nameSize + 2 * p, bw = right - tw - left, bh = 4 * p;
    ctx.fillStyle = 'rgba(14,8,24,0.85)';
    ctx.fillRect(bx - p, by - p, bw + 2 * p, bh + 2 * p);
    const k = b.hp / b.maxHp, g = Math.min(1, b.hpGhost / b.maxHp);
    ctx.fillStyle = '#fff0b0';
    ctx.fillRect(bx, by, Math.round(bw * g), bh);
    const grad = ctx.createLinearGradient(0, by, 0, by + bh);
    const [c0, c1] = b.enraged ? ['#ff6a4a', '#b81a2a'] : ['#ff7a8a', '#d8344a'];
    grad.addColorStop(0, c0); grad.addColorStop(1, c1);
    ctx.fillStyle = grad;
    ctx.fillRect(bx, by, Math.round(bw * k), bh);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(bx, by, Math.round(bw * k), p);
    const mark = bx + bw * w.balance.boss.phase2At; // phase marker
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(mark), by - p, p, bh + 2 * p);
    // under it: break gauge, or the armour / barrier left
    const gy = by + bh + 2 * p, gh = 2 * p;
    ctx.fillStyle = 'rgba(14,8,24,0.75)';
    ctx.fillRect(bx - p, gy - p, bw * 0.6 + 2 * p, gh + 2 * p);
    let gk, gc, label;
    if (b.armor > 0) { gk = b.armor / b.armorMax; gc = '#e8dcc0'; label = 'ARMOR'; }
    else if (b.shield > 0) { gk = b.shield / b.shieldMax; gc = '#d8b0ff'; label = 'BARRIER'; }
    else if (b.stagger > 0) { gk = b.stagger / w.balance.boss.staggerSec; gc = '#ffe14a'; label = 'STAGGER'; }
    else { gk = b.brk / w.balance.boss.breakMax; gc = '#ffb03a'; label = 'BREAK'; }
    ctx.fillStyle = gc;
    ctx.fillRect(bx, gy, Math.round(bw * 0.6 * Math.min(1, gk)), gh);
    ctx.font = `700 ${Math.max(8, Math.round(4 * p))}px ${BODY}`;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    outlined(ctx, label, bx + bw * 0.6 + 3 * p, gy + gh / 2, gc, 'rgba(14,8,24,0.9)', 2);
    // combo
    const combo = w.combo.n;
    if (combo >= 3) {
      const cs = Math.max(12, Math.round((8 + Math.min(combo, 30) * 0.12) * p));
      ctx.font = `${cs}px ${TITLE}`;
      ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
      const col = combo >= 20 ? '#ff5ad8' : combo >= 10 ? '#ffd23a' : '#9fe6ff';
      outlined(ctx, `${combo}`, left, r.iy + r.ih - 3 * p, col);
      const cw = ctx.measureText(`${combo}`).width;
      ctx.font = `${Math.max(9, Math.round(4.5 * p))}px ${TITLE}`;
      outlined(ctx, 'COMBO', left + cw + 2 * p, r.iy + r.ih - 4 * p, col);
    }
    ctx.restore();
    if (!b.dying && b.intro <= 0) this.drawUltButton(b, r, time);
  },

  drawUltButton(b, r, time) {
    const ctx = this.ctx, p = this.px, u = this.unit;
    const btn = this.world.ultButton();
    const x = r.ix + btn.x * u, y = r.iy + btn.y * u, R = btn.r * u * 0.8;
    ctx.save();
    if (b.ultReady) {
      const pulse = 1 + Math.sin(time * 8) * 0.08;
      for (let i = 3; i >= 1; i--) { ctx.fillStyle = `rgba(255,214,80,${0.12 * (4 - i)})`; ctx.beginPath(); ctx.arc(x, y, R * pulse + i * 3 * p, 0, TAU); ctx.fill(); }
    }
    ctx.fillStyle = 'rgba(14,8,24,0.85)';
    ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
    ctx.strokeStyle = b.ultReady ? '#ffe14a' : 'rgba(255,214,80,0.35)';
    ctx.lineWidth = 2.5 * p;
    ctx.beginPath(); ctx.arc(x, y, R - 1.5 * p, -Math.PI / 2, -Math.PI / 2 + TAU * (b.ultReady ? 1 : b.ult)); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `${Math.max(9, Math.round(R * 0.55))}px ${TITLE}`;
    outlined(ctx, b.ultReady ? 'ULT' : `${Math.floor(b.ult * 100)}%`, x, y + p * 0.5, b.ultReady ? '#fff3a0' : 'rgba(255,255,255,0.65)', 'rgba(14,8,24,0.9)', 2);
    if (b.ultReady) {
      ctx.font = `700 ${Math.max(9, Math.round(4.5 * p))}px ${BODY}`;
      ctx.textBaseline = 'bottom';
      outlined(ctx, 'CLICK!', x, y - R - 2 * p, '#ffe14a', 'rgba(14,8,24,0.9)', 2);
    }
    ctx.restore();
  },

  // Fighting-game intro card: a slanted band slides in with the boss's name and title.
  drawIntroCard(b, r) {
    const ctx = this.ctx, p = this.px;
    const total = this.world.balance.boss.introSec ?? 1.5;
    const t = total - b.intro;
    const slide = Math.min(1, t / 0.25), out = Math.max(0, 1 - b.intro / 0.25);
    const cy = r.iy + r.ih * 0.42, bh = Math.max(30, 26 * p);
    ctx.save();
    ctx.globalAlpha = 1 - out;
    ctx.translate((1 - slide) * -r.iw + out * r.iw * 0.3, 0);
    ctx.fillStyle = 'rgba(10,4,20,0.82)';
    ctx.beginPath();
    ctx.moveTo(r.ix, cy - bh / 2 + 6 * p); ctx.lineTo(r.ix + r.iw, cy - bh / 2 - 4 * p);
    ctx.lineTo(r.ix + r.iw, cy + bh / 2 - 4 * p); ctx.lineTo(r.ix, cy + bh / 2 + 6 * p);
    ctx.fill();
    ctx.fillStyle = b.elite ? '#ffcf3a' : b.def.color;
    ctx.fillRect(r.ix, cy - bh / 2 + 2 * p, r.iw, 1.5 * p);
    ctx.fillRect(r.ix, cy + bh / 2 - 1 * p, r.iw, 1.5 * p);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(9, Math.round(5 * p))}px ${BODY}`;
    outlined(ctx, `${b.elite ? '★ ELITE ' : ''}RIFT BOSS · ${b.def.anime.toUpperCase()}`, r.ix + r.iw / 2, cy - bh * 0.3, b.elite ? '#ffd86a' : b.def.color, 'rgba(10,4,20,0.9)', 2);
    ctx.font = `${Math.max(16, Math.round(15 * p))}px ${TITLE}`;
    outlined(ctx, b.name.toUpperCase(), r.ix + r.iw / 2, cy + bh * 0.02, '#ffffff', 'rgba(10,4,20,0.95)', 4);
    ctx.font = `700 ${Math.max(9, Math.round(5 * p))}px ${BODY}`;
    outlined(ctx, `“${b.title}”`, r.ix + r.iw / 2, cy + bh * 0.33, 'rgba(255,255,255,0.85)', 'rgba(10,4,20,0.9)', 2);
    ctx.restore();
  },

  // ---------- the flying Dragon Ball: a glossy orb with its stars, a halo and a sparkle trail ----------
  dragonBallSprite(stars) {
    this.dbCache ??= new Map();
    if (this.dbCache.has(stars)) return this.dbCache.get(stars);
    const R = 9, S = R * 2 + 4;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    const img = x.createImageData(S, S), d = img.data;
    const put = (px, py, [r0, g0, b0], a = 255) => { const i = (py * S + px) * 4; d[i] = r0; d[i + 1] = g0; d[i + 2] = b0; d[i + 3] = a; };
    const ramp = [[150, 60, 10], [214, 100, 16], [248, 150, 30], [255, 190, 60], [255, 226, 130]];
    for (let py = 0; py < S; py++) for (let px2 = 0; px2 < S; px2++) {
      const dx = px2 + 0.5 - S / 2, dy = py + 0.5 - S / 2, dd = Math.hypot(dx, dy);
      if (dd > R + 1) continue;
      if (dd > R) { put(px2, py, [70, 24, 10]); continue; }
      const light = (-dx * 0.55 - dy * 0.75) / R + 0.25 - (dd / R) * 0.35; // sphere lit from the upper left
      put(px2, py, ramp[Math.max(0, Math.min(4, Math.round((light + 0.6) * 2.6)))]);
    }
    x.putImageData(img, 0, 0);
    // the stars, arranged like the real balls
    const layouts = { 1: [[0, 0]], 2: [[-2.5, 0], [2.5, 0]], 3: [[0, -2.5], [-2.5, 2], [2.5, 2]], 4: [[-2.5, -2.5], [2.5, -2.5], [-2.5, 2.5], [2.5, 2.5]],
      5: [[0, -3.5], [-3.5, -1], [3.5, -1], [-2, 3], [2, 3]], 6: [[-3, -3], [3, -3], [-3.5, 1], [0, 0], [3.5, 1], [0, 3.5]], 7: [[0, -4], [-3.5, -2], [3.5, -2], [0, 0], [-3.5, 2], [3.5, 2], [0, 4]] };
    x.fillStyle = '#d8202c';
    for (const [sx, sy] of layouts[stars] ?? layouts[4]) {
      const cx = S / 2 + sx + 1, cy = S / 2 + sy + 1;
      x.fillRect(Math.round(cx - 1), Math.round(cy), 3, 1); x.fillRect(Math.round(cx), Math.round(cy - 1), 1, 3);
    }
    x.fillStyle = '#ffffff'; // specular
    x.fillRect(S / 2 - 5, S / 2 - 6, 3, 2); x.fillRect(S / 2 - 6, S / 2 - 4, 2, 2); x.fillRect(S / 2 - 2, S / 2 - 7, 1, 1);
    this.dbCache.set(stars, c);
    return c;
  },

  drawDragonBall(c, r, time) {
    const ctx = this.ctx, p = this.px, u = this.unit;
    const k = this.world.comet.t / this.world.comet.dur;
    const hx = r.ix + this.snap(c.x * u), hy = r.iy + this.snap(c.y * u);
    const stars = ((this.game.data.dragonBalls ?? 0) % 7) + 1;
    const img = this.dragonBallSprite(stars);
    const size = img.width * p * 1.4;
    // sparkle trail
    for (let i = 1; i <= 18; i++) {
      const tx = hx - c.dir * i * 3.2 * p, ty = hy + Math.sin(time * 9 + i * 0.7) * 2.5 * p;
      ctx.globalAlpha = (1 - i / 19) * 0.85;
      ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffd24a' : '#ff9a2a';
      const s = (i < 6 ? 3 : i < 12 ? 2 : 1) * p;
      ctx.fillRect(this.snap(tx - s / 2), this.snap(ty - s / 2), s, s);
    }
    // glowing halo
    const pulse = 0.5 + Math.sin(time * 7) * 0.5;
    for (let i = 3; i >= 1; i--) {
      ctx.globalAlpha = 0.1 * (4 - i) * (0.7 + pulse * 0.3);
      ctx.fillStyle = '#ffc040';
      ctx.beginPath(); ctx.arc(hx, hy, size / 2 + i * 3 * p, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = Math.min(1, k * 8, (1 - k) * 8);
    const bob = Math.sin(time * 6) * p;
    ctx.save();
    ctx.translate(hx, hy + bob);
    ctx.rotate(Math.sin(time * 2) * 0.15);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
    // twinkles around it
    for (let i = 0; i < 3; i++) {
      const a = time * 3 + i * 2.1, rr = size * 0.75;
      if (Math.sin(time * 11 + i * 3) < 0.3) continue;
      const sx = this.snap(hx + Math.cos(a) * rr), sy = this.snap(hy + Math.sin(a) * rr * 0.8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(sx - p, sy, 3 * p, p); ctx.fillRect(sx, sy - p, p, 3 * p);
    }
    ctx.globalAlpha = 1;
  },
};
