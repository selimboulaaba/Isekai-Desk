// Draws the tower (one floor per unlocked world, stacked bottom to top) onto a
// full-window transparent canvas. All positions snap to the art-pixel grid.
// The tower docks to a screen side; as many floors as fit are shown and the mouse
// wheel scrolls through the rest.

import { mulberry32, hashString } from '../core/rng.js';
import { drawBackdrop } from './backdrops.js';
import { RAID_DRAW } from './raid-fx.js';
import { drawAmbient } from './ambient.js';

const FRAME_ART_PX = 8; // outer frame (sides, roof, base)
const SLAB_ART_PX = 6; // floor slab between two floors
const SIDE_SHARE = 0.34; // 'auto' size: the tower takes about a third of the screen width
const HUD_SPACE = 48; // room kept above the tower for the HUD bar

export class Renderer {
  constructor(canvas, world, sprites, settings) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.world = world;
    this.game = world.game;
    this.sprites = sprites;
    this.settings = settings;
    this.env = world.theme.environment;
    this.floorCache = new Map();
    this.skyCache = new Map();
    this.backdropCache = new Map();
    this.clickFx = [];
    this.highlightIds = new Set();
    this.highlightFloor = null;
    this.highlightDecor = null; // prop selected in the menu
    this.dragActor = null; // { id, sx, sy } while a character is dragged between floors
    this.scroll = 0; // floors scrolled up from the bottom (float while animating)
    this.scrollTarget = 0;
    this.resizeCanvas();
  }

  resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    this.dpr = dpr;
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;
  }

  // ---------- tower layout ----------
  floorCount() { return this.game.floorCount(); }
  stageCount() { return this.world.theme.stages?.length || 1; }

  // settings.visibleFloors: 'auto' (as many as fit the screen height), 'all', or a number.
  visibleSetting() {
    const v = this.settings.visibleFloors;
    if (v === 'all') return this.stageCount();
    return Number.isFinite(v) ? Math.max(1, v) : 'auto';
  }

  artW() { return this.world.width * this.world.balance.pixelsPerUnit + FRAME_ART_PX * 2; }
  artH(n) { return n * this.world.height * this.world.balance.pixelsPerUnit + (n - 1) * SLAB_ART_PX + FRAME_ART_PX * 2; }

  // Floors that fit between the tower's base and the top of the screen at the current size.
  fitCount() {
    const avail = window.innerHeight - HUD_SPACE - (this.settings.tank.offsetY ?? 0);
    const pitch = this.world.height * this.world.balance.pixelsPerUnit + SLAB_ART_PX;
    return Math.max(1, Math.floor((avail / this.px - FRAME_ART_PX * 2 + SLAB_ART_PX) / pitch));
  }

  visibleCount() {
    const v = this.visibleSetting();
    return Math.min(this.floorCount(), v === 'auto' ? this.fitCount() : v);
  }

  maxScroll() { return Math.max(0, this.floorCount() - this.visibleCount()); }

  scrollBy(floors) { this.scrollTarget = Math.max(0, Math.min(this.maxScroll(), Math.round(this.scrollTarget) + floors)); }

  // Scroll just enough to bring `floor` on screen.
  scrollToFloor(floor) {
    const v = this.visibleCount();
    let t = Math.round(this.scrollTarget);
    if (floor < t) t = floor;
    else if (floor > t + v - 1) t = floor - v + 1;
    this.scrollTarget = Math.max(0, Math.min(this.maxScroll(), t));
  }

  updateScroll(dt) {
    this.scrollTarget = Math.max(0, Math.min(this.maxScroll(), this.scrollTarget));
    const d = this.scrollTarget - this.scroll;
    this.scroll = Math.abs(d) < 0.002 ? this.scrollTarget : this.scroll + d * Math.min(1, dt * 12);
  }

  // CSS px per art pixel. settings.scale is 'auto' or a number; either way the tower is
  // capped so it always fits the current monitor.
  get px() {
    const key = `${this.settings.scale}|${window.innerWidth}|${window.innerHeight}|${this.world.width}|${this.dpr}|${this.visibleSetting()}|${this.floorCount()}`;
    if (this.pxCache?.key !== key) this.pxCache = { key, px: this.computeScale() };
    return this.pxCache.px;
  }

  computeScale() {
    const W = window.innerWidth, availH = window.innerHeight - HUD_SPACE;
    const v = this.visibleSetting();
    // 'auto' size: a column about a third of the screen wide, leaving the rest for the menu.
    // It must still show at least two floors (or the chosen count) top to bottom.
    const autoN = Math.min(this.stageCount(), v === 'auto' ? 2 : v);
    const auto = Math.min((W * SIDE_SHARE) / this.artW(), availH / this.artH(autoN));
    // never wider than the screen; a fixed floor count must fit the height
    const fitN = v === 'auto' ? 1 : Math.min(this.floorCount(), v);
    const fit = Math.min((W - 24) / this.artW(), availH / this.artH(fitN));
    const want = this.settings.scale === 'auto' || typeof this.settings.scale !== 'number' ? auto : this.settings.scale;
    // 5% steps: the art is authored near 1 art pixel per physical pixel, so finer steps look fine
    return Math.max(0.4, Math.floor(Math.min(want, fit) * 20) / 20);
  }

  // Range for the manual size slider: from 40% to the largest size that fits this screen.
  scaleRange() {
    const saved = this.settings.scale;
    this.settings.scale = 99; const max = this.computeScale();
    this.settings.scale = 'auto'; const auto = this.computeScale();
    this.settings.scale = saved;
    this.pxCache = null;
    return { min: 0.4, max: Math.max(1, max), auto };
  }
  get unit() { return this.world.balance.pixelsPerUnit * this.px; } // CSS px per world unit

  floorPx() { return Math.round(this.world.height * this.unit); }
  slabPx() { return SLAB_ART_PX * this.px; }

  // Screen rect (CSS px) of the visible tower including its frame. ix/iy/iw/ih = the viewport.
  // The tower docks flush against the left or right screen edge (settings.tank.dock);
  // while it is being dragged it follows the cursor (tank.cx).
  tankRect() {
    const frame = FRAME_ART_PX * this.px;
    const v = this.visibleCount();
    const w = Math.round(this.world.width * this.unit) + frame * 2;
    const h = v * this.floorPx() + (v - 1) * this.slabPx() + frame * 2;
    const t = this.settings.tank;
    const W = window.innerWidth;
    const free = t.cx * W - w / 2;
    const xRaw = t.dock === 'left' ? 0 : t.dock === 'right' ? W - w : free;
    const x = Math.round(Math.max(0, Math.min(W - w, xRaw)));
    const yRaw = this.settings.flip ? t.offsetY : window.innerHeight - h - t.offsetY;
    const y = Math.round(Math.max(0, Math.min(window.innerHeight - h, yRaw)));
    return { x, y, w, h, frame, ix: x + frame, iy: y + frame, iw: w - frame * 2, ih: h - frame * 2 };
  }

  // Which side of the tower has room for the menu and popups, and how much.
  freeSide(r = this.tankRect()) {
    const left = r.x, right = window.innerWidth - (r.x + r.w);
    return right >= left ? { side: 'right', room: right } : { side: 'left', room: left };
  }

  // Screen rect of one floor's inner area (may lie outside the viewport when scrolled away).
  floorRect(floor, r = this.tankRect()) {
    const fh = this.floorPx(), pitch = fh + this.slabPx();
    const bottom = r.iy + r.ih + Math.round(this.scroll * pitch) - floor * pitch;
    return { x: r.ix, y: bottom - fh, w: r.iw, h: fh, ix: r.ix, iy: bottom - fh, iw: r.iw, ih: fh };
  }

  // Floors whose rect touches the viewport.
  visibleFloors(r = this.tankRect()) {
    const out = [];
    for (let f = 0; f < this.floorCount(); f++) {
      const fr = this.floorRect(f, r);
      if (fr.y + fr.h > r.iy && fr.y < r.iy + r.ih) out.push(f);
    }
    return out;
  }

  // Floor under a screen point (null on the frame or a slab).
  floorAt(sx, sy, { nearest = false } = {}) {
    const r = this.tankRect();
    if (sx < r.x || sx > r.x + r.w || sy < r.iy || sy > r.iy + r.ih) return null;
    let best = null, bestD = Infinity;
    for (const f of this.visibleFloors(r)) {
      const fr = this.floorRect(f, r);
      if (sy >= fr.y && sy <= fr.y + fr.h) return f;
      const d = Math.min(Math.abs(sy - fr.y), Math.abs(sy - fr.y - fr.h));
      if (d < bestD) { bestD = d; best = f; }
    }
    return nearest ? best : null;
  }

  // Screen point -> floor + floor-local world coordinates.
  screenToWorld(sx, sy) {
    const f = this.floorAt(sx, sy, { nearest: true }) ?? 0;
    const fr = this.floorRect(f);
    return { floor: f, x: (sx - fr.ix) / this.unit, y: (sy - fr.iy) / this.unit };
  }

  snap(v) { return Math.round(v / this.px) * this.px; }

  // ---------- floor texture (cached per floor and size) ----------
  floorTexture(floor, env, iw, fh) {
    const key = `${iw}x${fh}x${this.px}x${floor}`;
    const hit = this.floorCache.get(floor);
    if (hit?.key === key) return hit.canvas;
    const c = document.createElement('canvas');
    c.width = iw; c.height = fh;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, fh);
    grad.addColorStop(0, env.floorTop);
    grad.addColorStop(1, env.floorBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, iw, fh);
    const rng = mulberry32(hashString(key));
    const p = this.px;
    for (let i = 0; i < (iw * fh) / (p * p * 9); i++) {
      ctx.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.14)';
      ctx.fillRect(Math.floor((rng() * iw) / p) * p, Math.floor((rng() * fh) / p) * p, p, p);
    }
    // wavy top edge
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let x = 0; x < iw; x += p) if (Math.sin(x * 0.05) > -0.2) ctx.fillRect(x, 0, p, p);
    this.floorCache.set(floor, { key, canvas: c });
    return c;
  }

  // ---------- sky: stars + planet (cached per floor and size) ----------
  skyTexture(floor, env, iw, ih) {
    const key = `${iw}x${ih}x${this.px}x${floor}`;
    const hit = this.skyCache.get(floor);
    if (hit?.key === key) return hit;
    const c = document.createElement('canvas');
    c.width = iw; c.height = ih;
    const ctx = c.getContext('2d');
    const p = this.px;
    const rng = mulberry32(hashString(`sky${key}`));
    const twinkles = [];
    const stars = env.stars;
    if (stars) {
      const count = Math.round(((iw * ih) / (p * p * 140)) * (stars.density ?? 1));
      for (let i = 0; i < count; i++) {
        const x = Math.floor((rng() * iw) / p) * p, y = Math.floor((rng() * ih) / p) * p;
        const bright = rng();
        if (stars.twinkle && bright > 0.85) { twinkles.push({ x, y, phase: rng() * 6.28, speed: 1 + rng() * 2 }); continue; }
        ctx.fillStyle = `rgba(255,255,255,${0.25 + bright * 0.6})`;
        ctx.fillRect(x, y, p, p);
      }
    }
    const pl = env.planet;
    if (pl) {
      const R = Math.max(4, Math.round((pl.r * ih) / p));
      const cx = Math.round((pl.x * iw) / p), cy = Math.round((pl.y * ih) / p);
      const ring = (front) => {
        ctx.fillStyle = pl.ring ?? '#fff';
        for (let a = 0; a < Math.PI * 2; a += 0.02) {
          const rx = Math.round(cx + Math.cos(a) * R * 1.7), ry = Math.round(cy + Math.sin(a) * R * 0.35);
          if ((Math.sin(a) > 0) === front) ctx.fillRect(rx * p, ry * p, p, p);
        }
      };
      ring(false);
      for (let y = -R; y <= R; y++) {
        for (let x = -R; x <= R; x++) {
          const d = (x * x + y * y) / (R * R);
          if (d > 1) continue;
          const light = (-x - y) / (R * 1.4);
          ctx.fillStyle = pl.color;
          ctx.fillRect((cx + x) * p, (cy + y) * p, p, p);
          if (light < -0.25 || d > 0.85) { ctx.fillStyle = 'rgba(0,0,30,0.35)'; ctx.fillRect((cx + x) * p, (cy + y) * p, p, p); }
          else if (light > 0.45) { ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect((cx + x) * p, (cy + y) * p, p, p); }
          if (Math.abs(y - Math.round(R * 0.3)) < 1 && d < 0.9) { ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect((cx + x) * p, (cy + y) * p, p, p); }
        }
      }
      ring(true);
    }
    const out = { key, canvas: c, twinkles };
    this.skyCache.set(floor, out);
    return out;
  }

  // ---------- frame ----------
  draw(dt) {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    ctx.imageSmoothingEnabled = false;

    this.updateScroll(dt);
    const r = this.tankRect();
    const p = this.px;
    const floors = this.visibleFloors(r);
    const n = this.floorCount();
    this.world.view = { lo: Math.round(this.scrollTarget), hi: Math.round(this.scrollTarget) + this.visibleCount() - 1 };
    this.decorRects = [];
    this.actorRects = [];

    // Tower structure: each floor's frame colours run from its slab up to the next slab.
    ctx.save();
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.clip();
    ctx.fillStyle = this.world.environment(floors[0] ?? 0).frame;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    for (const f of floors) {
      const env = this.world.environment(f);
      const fr = this.floorRect(f, r);
      const top = fr.y - (f === n - 1 ? r.frame : this.slabPx());
      const bottom = fr.y + fr.h + (f === 0 ? r.frame : 0);
      ctx.fillStyle = env.frame;
      ctx.fillRect(r.x, top, r.w, bottom - top);
      ctx.fillStyle = env.frameLight;
      ctx.fillRect(r.x + p, top + p, r.w - 2 * p, p); // slab highlight
      ctx.fillRect(r.x + p, top + p, p, bottom - top - 2 * p);
      ctx.fillStyle = 'rgba(0,0,0,0.22)'; // slab underside shadow
      if (f !== n - 1) ctx.fillRect(r.x, fr.y - p, r.w, p);
    }
    ctx.restore();
    // Roof and base caps always frame the viewport, even mid-scroll.
    const cap = (y, f) => {
      const env = this.world.environment(f);
      ctx.fillStyle = env.frame;
      ctx.fillRect(r.x, y, r.w, r.frame);
      ctx.fillStyle = env.frameLight;
      ctx.fillRect(r.x + p, y + p, r.w - 2 * p, p);
    };
    if (floors.length) {
      cap(r.y, floors[floors.length - 1]);
      cap(r.y + r.h - r.frame, floors[0]);
    }

    for (const f of floors) {
      const fr = this.floorRect(f, r);
      ctx.save();
      ctx.beginPath();
      const y0 = Math.max(fr.y, r.iy), y1 = Math.min(fr.y + fr.h, r.iy + r.ih);
      ctx.rect(fr.x, y0, fr.w, y1 - y0);
      ctx.clip();
      const sh = this.raidShake(f);
      if (sh) { ctx.fillStyle = '#0a0612'; ctx.fillRect(fr.x, y0, fr.w, y1 - y0); ctx.translate(sh.x, sh.y); }
      this.drawFloor(f, fr, dt);
      ctx.restore();
      const raid = this.world.boss?.floor === f && !this.world.boss.dying;
      if (!raid) this.drawFloorPlate(f, fr, r); // the boss HUD takes that corner
    }

    this.drawScrollHints(r);
    this.drawDraggedActor();

    // Click FX
    this.clickFx = this.clickFx.filter((c) => (c.t += dt) < 0.4);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = p;
    for (const c of this.clickFx) {
      const rad = this.snap((4 + c.t * 40) * p * 0.5);
      ctx.globalAlpha = 1 - c.t / 0.4;
      ctx.strokeRect(c.x - rad, c.y - rad, rad * 2, rad * 2);
    }
    ctx.globalAlpha = 1;
  }

  // One floor: background, props, food, characters, effects. `r` is the floor's rect.
  drawFloor(floor, r, dt) {
    const ctx = this.ctx;
    const p = this.px;
    const u = this.unit;
    const env = (this.env = this.world.environment(floor));
    const time = this.world.time;

    if (env.backdrop) {
      ctx.drawImage(this.backdropTexture(floor, env), r.ix, r.iy, r.iw, r.ih);
      const ppu = this.world.balance.pixelsPerUnit;
      drawAmbient(ctx, env.backdrop, r, Math.round(this.world.width * ppu), Math.round(this.world.height * ppu), Math.round(this.world.floorY * ppu), time);
    } else {
      const water = ctx.createLinearGradient(0, r.iy, 0, r.iy + r.ih);
      water.addColorStop(0, env.waterTop);
      water.addColorStop(1, env.waterBottom);
      ctx.fillStyle = water;
      ctx.fillRect(r.ix, r.iy, r.iw, r.ih);
    }
    this.drawArenaLayer(floor, r);

    if (env.lightRays) {
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      for (let i = 0; i < 4; i++) {
        const x0 = r.ix + ((i * 0.29 + Math.sin(time * 0.15 + i) * 0.04) % 1) * r.iw;
        ctx.beginPath();
        ctx.moveTo(x0, r.iy);
        ctx.lineTo(x0 + 18 * p, r.iy);
        ctx.lineTo(x0 + 6 * p, r.iy + r.ih);
        ctx.lineTo(x0 - 10 * p, r.iy + r.ih);
        ctx.fill();
      }
    }
    if (env.stars || env.planet) {
      const sky = this.skyTexture(floor, env, r.iw, r.ih);
      ctx.drawImage(sky.canvas, r.ix, r.iy);
      ctx.fillStyle = '#ffffff';
      for (const s of sky.twinkles) {
        const k = (Math.sin(time * s.speed + s.phase) + 1) / 2;
        ctx.globalAlpha = 0.2 + k * 0.8;
        ctx.fillRect(r.ix + s.x, r.iy + s.y, p, p);
        if (k > 0.92) {
          ctx.fillRect(r.ix + s.x - p, r.iy + s.y, p, p); ctx.fillRect(r.ix + s.x + p, r.iy + s.y, p, p);
          ctx.fillRect(r.ix + s.x, r.iy + s.y - p, p, p); ctx.fillRect(r.ix + s.x, r.iy + s.y + p, p, p);
        }
      }
      ctx.globalAlpha = 1;
    } else if (!env.backdrop) {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(r.ix, r.iy, r.iw, p);
    }

    // Floor
    const floorY = r.iy + this.snap(this.world.floorY * u);
    const fh = r.iy + r.ih - floorY;
    if (!env.backdrop) ctx.drawImage(this.floorTexture(floor, env, r.iw, fh), r.ix, floorY);

    // Decorations (back to front by depth then order)
    const decor = this.game.data.decor.filter((d) => d.placed && (d.floor ?? 0) === floor).sort((a, b) => a.depth - b.depth || a.order - b.order);
    for (const d of decor) {
      const img = this.sprites.decor(d.decorId);
      const w = img.width * p, h = img.height * p;
      const cx = r.ix + this.snap(d.x * r.iw);
      const bottom = floorY + this.snap(fh * (0.25 + d.depth * 0.6));
      const x = cx - w / 2, y = bottom - h;
      // soft contact shadow so props sit on the ground instead of floating
      this.drawContactShadow(cx, bottom, w);
      this.drawSprite(img, x, y, w, h, d.flip && !this.game.catalog.decorations.get(d.decorId)?.sprite?.noFlip);
      this.decorRects.push({ id: d.id, floor, x, y, w, h });
      if (this.highlightDecor === d.id) { // selected in the menu
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = p;
        ctx.strokeRect(x - p, y - p, w + 2 * p, h + 2 * p);
      }
    }

    const fade = this.settings.hideBasic ? 0.2 : 1;

    // Food
    const fs = (env.food?.size ?? 3) * p;
    for (const f of this.world.food) {
      if (f.floor !== floor) continue;
      const fx = r.ix + this.snap(f.x * u) - fs / 2;
      const fy = r.iy + this.snap(this.world.foodY(f) * u) - fs / 2;
      ctx.globalAlpha = fade * Math.min(1, (time - f.bornAt) * 2);
      if (f.golden) { this.drawGoldenGlow(fx + fs / 2, fy + fs / 2, time + f.phase); ctx.globalAlpha = fade * Math.min(1, (time - f.bornAt) * 2); }
      if (env.food?.shape === 'onigiri' || f.golden) { this.drawOnigiri(fx + fs / 2, fy + fs / 2, f.golden); continue; }
      ctx.fillStyle = env.food?.glow ?? '#fff';
      ctx.fillRect(fx - p, fy, fs + 2 * p, fs);
      ctx.fillRect(fx, fy - p, fs, fs + 2 * p);
      ctx.fillStyle = env.food?.color ?? '#9f9';
      ctx.fillRect(fx, fy, fs, fs);
    }
    ctx.globalAlpha = 1;
    this.drawBossUnderlay(floor, r, time);

    // Entities
    const walking = this.world.motion === 'walk';
    const actors = [...this.world.actors.values()]
      .filter((a) => a.floor === floor && a.id !== this.dragActor?.id)
      .sort((a, b) => (walking ? a.y - b.y : a.layer - b.layer));
    const boss = this.world.boss?.floor === floor ? this.world.boss : null;
    let bossDrawn = !boss;
    const heads = new Map();
    const bossFeet = boss ? this.bossFeet(boss) : 0;
    for (const a of actors) {
      const e = this.game.entity(a.id);
      if (!e) continue;
      const { img, w, h } = this.actorSize(e);
      if (!bossDrawn && a.y + h / 2 / u > bossFeet) { ctx.globalAlpha = 1; this.drawBossActor(boss, r, time); bossDrawn = true; } // characters in front of the boss
      let bob = this.snap(Math.sin(time * 3 + a.phase) * p * 0.8);
      let sx = 1, sy = 1;
      if (walking) {
        const moving = Math.min(1, Math.hypot(a.vx, a.vy) * 6);
        const hop = Math.abs(Math.sin(time * 7 + a.phase)) * moving;
        bob = -this.snap(hop * 3 * p);
        sy = 1 - 0.08 * (1 - hop) * moving;
        sx = 1 + 0.06 * (1 - hop) * moving;
      }
      const cx = r.ix + this.snap(a.x * u);
      const cy = r.iy + this.snap(a.y * u) + bob;
      const basic = this.game.isBasic(e);
      ctx.globalAlpha = (basic ? fade : 1) * Math.min(1, (time - a.bornAt) * 2 + 0.01);
      if (walking) { // ground shadow (layered pixel ellipse, no antialiasing)
        const sy0 = r.iy + this.snap(a.y * u) + h / 2 - 2 * p;
        this.drawEllipseShadow(cx, sy0, w * 0.34, 2.4 * p);
      }
      this.drawSprite(img, cx - (w * sx) / 2, cy - (h * sy) / 2 + h * (1 - sy) / 2, w * sx, h * sy, !a.facingRight);
      this.actorRects.push({ id: a.id, floor, x: cx - w / 2, y: cy - h / 2, w, h });
      heads.set(a.id, { x: cx, y: cy - h * 0.42 });
      if (e.grade >= 4) this.drawSparkles(cx, cy, w, h, a.phase, e.grade, time);
      if (a.stun > 0) this.drawDizzy(cx, cy - h * 0.42, w, time);
      if (this.highlightIds.has(e.id)) {
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = p;
        ctx.strokeRect(cx - w / 2 - p, cy - h / 2 - p, w + 2 * p, h + 2 * p);
      }
    }
    ctx.globalAlpha = 1;
    if (!bossDrawn) this.drawBossActor(boss, r, time);
    this.drawSeasonal(floor, r, time);
    this.drawTimeOfDay(r);
    for (const b of this.world.speech) if (b.floor === floor && heads.has(b.id)) this.drawSpeech(b, heads.get(b.id), r);

    // Bubbles
    const bubbleColor = env.bubbleColor ?? 'rgba(255,255,255,0.8)';
    for (const b of this.world.bubbles) {
      if (b.floor !== floor) continue;
      const t = Math.min(1, b.t / b.dur);
      const bx = r.ix + this.snap((b.x + Math.sin(b.t * 4) * 0.015) * u);
      const by = r.iy + this.snap((b.y - b.rise * t) * u);
      const s = (b.big ? 8 : 4) * p;
      ctx.strokeStyle = bubbleColor;
      ctx.fillStyle = bubbleColor;
      ctx.lineWidth = p;
      if (b.t < b.dur) {
        ctx.strokeRect(bx - s / 2, by - s / 2, s, s);
        ctx.fillRect(bx - s / 2 + p, by - s / 2 + p, p, p);
      } else {
        const k = (b.t - b.dur) / 0.35;
        const ps = s + k * 4 * p;
        ctx.globalAlpha = 1 - k;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) ctx.fillRect(bx + (dx * ps) / 2, by + (dy * ps) / 2, p, p);
        ctx.globalAlpha = 1;
      }
    }

    // Particles (non-water environments)
    if (env.particles) {
      ctx.fillStyle = env.particles.color;
      for (const q of this.world.particles) {
        if (q.floor !== floor) continue;
        ctx.globalAlpha = Math.sin((q.t / q.dur) * Math.PI);
        ctx.fillRect(r.ix + this.snap(q.x * u), r.iy + this.snap(q.y * u), p * 2, p * 2);
      }
      ctx.globalAlpha = 1;
    }

    // Shooting star event (new feature)
    if (this.world.comet?.floor === floor) {
      const c = this.world.cometPos();
      const ev = env.event ?? { color: '#fff36a', trail: '#ffffff' };
      const hx = r.ix + this.snap(c.x * u), hy = r.iy + this.snap(c.y * u);
      if (ev.style !== 'orb') for (let i = 1; i <= 14; i++) {
        ctx.globalAlpha = (1 - i / 15) * 0.8;
        ctx.fillStyle = i % 3 === 0 ? ev.trail : ev.color;
        ctx.fillRect(hx - c.dir * i * 2 * p, hy + this.snap(Math.sin(time * 10 + i) * p), p * (i < 5 ? 2 : 1), p * (i < 5 ? 2 : 1));
      }
      ctx.globalAlpha = 1;
      if (ev.style === 'orb') { // a flying Dragon Ball
        this.drawDragonBall(c, r, time);
      } else {
        const pulse = Math.sin(time * 12) > 0 ? 1 : 0;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(hx - p, hy - p, 3 * p, 3 * p);
        ctx.fillStyle = ev.color;
        ctx.fillRect(hx - 2 * p - pulse * p, hy, p, p); ctx.fillRect(hx + 2 * p + pulse * p, hy, p, p);
        ctx.fillRect(hx, hy - 2 * p - pulse * p, p, p); ctx.fillRect(hx, hy + 2 * p + pulse * p, p, p);
      }
    }

    // Rift boss raid, the characters' volleys and damage numbers
    for (const sh of this.world.shots) {
      if (sh.floor !== floor || !this.world.boss) continue;
      const k = sh.t / sh.dur, b = this.world.boss;
      const x = r.ix + this.snap((sh.x0 + (b.x - sh.x0) * k) * u), y = r.iy + this.snap((sh.y0 + (b.y - sh.y0) * k - Math.sin(k * Math.PI) * 0.08) * u);
      ctx.fillStyle = sh.color ?? '#bfe8ff';
      ctx.fillRect(x - p, y - p, 2 * p, 2 * p);
      ctx.fillStyle = 'rgba(140,210,255,0.5)';
      ctx.fillRect(x - 2 * p, y, p, p);
    }
    if (this.world.floaters.length) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const f of this.world.floaters) {
        if (f.floor !== floor) continue;
        const k = f.t / f.dur;
        const size = Math.max(f.big ? 15 : 11, Math.round((f.big ? 9 : 6.5) * p * (1 + (1 - k) * (f.big ? 0.4 : 0.15))));
        ctx.font = `900 ${size}px "M PLUS Rounded 1c", system-ui, sans-serif`;
        ctx.globalAlpha = Math.min(1, (1 - k) * 2);
        ctx.lineWidth = Math.max(2, p);
        ctx.strokeStyle = 'rgba(20,10,30,0.9)';
        const x = r.ix + f.x * u, y = r.iy + f.y * u;
        ctx.strokeText(f.text, x, y);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, x, y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'start';
    }
    this.drawBossOverlay(floor, r, time);

    // Fever (Shenron's wish): the whole tower glows gold
    if (this.game.isFever()) {
      const k = 0.5 + Math.sin(time * 5) * 0.5;
      ctx.fillStyle = `rgba(255,200,60,${0.05 + k * 0.05})`;
      ctx.fillRect(r.ix, r.iy, r.iw, r.ih);
      ctx.strokeStyle = `rgba(255,214,90,${0.5 + k * 0.4})`;
      ctx.lineWidth = 2 * p;
      ctx.strokeRect(r.ix + p, r.iy + p, r.iw - 2 * p, r.ih - 2 * p);
      ctx.fillStyle = '#fff3b0';
      for (let i = 0; i < 6; i++) {
        const sx = ((i * 0.173 + time * 0.05 * (1 + i % 3)) % 1) * r.iw;
        const sy = ((i * 0.31 + time * 0.12) % 1) * r.ih;
        if (Math.sin(time * 6 + i * 2) > 0.2) ctx.fillRect(r.ix + this.snap(sx), r.iy + r.ih - this.snap(sy), p, p);
      }
    }

    // Drop target while a character is dragged here
    if (this.dragActor?.floor === floor || this.highlightFloor === floor) {
      const full = this.dragActor && this.dragActor.floor !== this.dragActor.from && this.game.floorFree(floor) <= 0;
      ctx.strokeStyle = full ? 'rgba(255,90,90,0.9)' : 'rgba(255,255,255,0.75)';
      ctx.lineWidth = p;
      ctx.strokeRect(r.ix + p / 2, r.iy + p / 2, r.iw - p, r.ih - p);
    }

    // Glass edge
    ctx.strokeStyle = env.glass;
    ctx.lineWidth = p;
    ctx.strokeRect(r.ix - p / 2, r.iy - p / 2, r.iw + p, r.ih + p);
  }

  actorSize(e) {
    const p = this.px;
    const img = this.sprites.entity(e.variantId);
    const basic = this.game.isBasic(e);
    const stage = basic ? (this.world.theme.basic.stageScale?.[this.game.growthStage(e)] ?? 1) : 1;
    const artScale = this.sprites.scaleFor?.(e.variantId) ?? 1;
    const w = Math.max(p, this.snap(img.width * p * stage * artScale));
    const h = Math.max(p, this.snap(img.height * p * stage * artScale));
    return { img, w, h };
  }

  // "2F · Hidden Leaf Village   3/5" in the floor's top-left corner.
  drawFloorPlate(floor, fr, r) {
    const ctx = this.ctx;
    const p = this.px;
    const st = this.world.stage(floor);
    if (fr.y < r.iy - 2 || fr.y + 14 * p > r.iy + r.ih) return; // only when its top edge is on screen
    const size = Math.max(9, Math.round(7 * p + 2));
    ctx.font = `700 ${size}px "M PLUS Rounded 1c", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const label = `${floor + 1}F  ${st?.name ?? ''}`;
    const count = `${this.game.entitiesOnFloor(floor).length}/${this.game.floorSlots()}`;
    const lw = Math.ceil(ctx.measureText(label).width), cw = Math.ceil(ctx.measureText(count).width);
    const pad = 3 * p, gap = 4 * p;
    const w = lw + cw + gap + pad * 2, h = size + 2 * p;
    const x = fr.x + 3 * p, y = fr.y + 3 * p;
    const on = this.highlightFloor === floor || this.dragActor?.floor === floor;
    ctx.fillStyle = on ? 'rgba(20,24,40,0.85)' : 'rgba(20,24,40,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = this.world.environment(floor).frameLight;
    ctx.fillRect(x, y, p, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, x + pad, y + h / 2 + 0.5);
    ctx.fillStyle = this.game.floorFree(floor) <= 0 ? '#ffb0a0' : 'rgba(255,255,255,0.7)';
    ctx.fillText(count, x + pad + lw + gap, y + h / 2 + 0.5);
  }

  // Up/down buttons inside the tower's top-right and bottom-right corners when more
  // floors are hidden above or below. Clicking one scrolls a floor (see scrollButtonAt).
  scrollButtons(r = this.tankRect()) {
    const p = this.px;
    const size = Math.max(18, Math.round(14 * p));
    const x = r.ix + r.iw - size - 4 * p;
    const s = Math.round(this.scrollTarget);
    const out = [];
    if (s + this.visibleCount() < this.floorCount()) out.push({ dir: 1, x, y: r.iy + 4 * p, size });
    if (s > 0) out.push({ dir: -1, x, y: r.iy + r.ih - size - 4 * p, size });
    return out;
  }

  scrollButtonAt(sx, sy) {
    return this.scrollButtons().find((b) => sx >= b.x && sx <= b.x + b.size && sy >= b.y && sy <= b.y + b.size)?.dir ?? 0;
  }

  drawScrollHints(r) {
    const ctx = this.ctx;
    const p = this.px;
    for (const b of this.scrollButtons(r)) {
      ctx.fillStyle = 'rgba(20,24,40,0.72)';
      ctx.fillRect(b.x, b.y, b.size, b.size);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(b.x, b.y, b.size, 1);
      ctx.fillStyle = '#ffffff';
      const u = Math.max(1, Math.round(b.size / 9)); // chevron drawn in 3 rows
      const cx = b.x + b.size / 2, cy = b.y + b.size / 2;
      for (let i = 0; i < 3; i++) {
        const row = b.dir > 0 ? i - 1 : 1 - i;
        ctx.fillRect(Math.round(cx - (i + 0.5) * u), Math.round(cy + row * u - u / 2), (2 * i + 1) * u, u);
      }
    }
  }

  drawDraggedActor() {
    const d = this.dragActor;
    if (!d) return;
    const e = this.game.entity(d.id);
    if (!e) return;
    const { img, w, h } = this.actorSize(e);
    this.ctx.globalAlpha = 0.9;
    this.drawSprite(img, d.sx - w / 2, d.sy - h * 0.6, w, h, false);
    this.ctx.globalAlpha = 1;
  }

  // Whole-location backdrop (anime worlds), drawn in art pixels and cached per floor.
  backdropTexture(floor, env) {
    const W = Math.round(this.world.width * this.world.balance.pixelsPerUnit);
    const H = Math.round(this.world.height * this.world.balance.pixelsPerUnit);
    const F = Math.round(this.world.floorY * this.world.balance.pixelsPerUnit);
    const key = `${env.backdrop}:${W}x${H}x${F}`;
    const hit = this.backdropCache.get(floor);
    if (hit?.key === key) return hit.canvas;
    const canvas = drawBackdrop(env.backdrop, W, H, F);
    this.backdropCache.set(floor, { key, canvas });
    return canvas;
  }

  // A 10x9 art-pixel onigiri: shaded rice, crisp nori band, a few sesame seeds.
  // Drawn pixel by pixel so it stays on the world's art grid.
  // Golden onigiri: a soft pulsing halo and a pixel twinkle that orbits it.
  drawGoldenGlow(cx, cy, t) {
    const ctx = this.ctx;
    const p = this.px;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const pulse = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 4);
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 9 * p);
    g.addColorStop(0, `rgba(255,220,90,${0.45 + 0.2 * pulse})`);
    g.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - 9 * p, cy - 9 * p, 18 * p, 18 * p);
    if (still) return;
    const a = t * 2.2;
    const sx = cx + this.snap(Math.cos(a) * 7 * p), sy = cy + this.snap(Math.sin(a) * 6 * p);
    ctx.fillStyle = '#fffbe0';
    ctx.fillRect(sx - p, sy, 3 * p, p);
    ctx.fillRect(sx, sy - p, p, 3 * p);
  }

  // Snow, sakura petals, autumn leaves or summer-night fireflies, from the real calendar.
  drawSeasonal(floor, r, time) {
    const ctx = this.ctx;
    const p = this.px;
    const u = this.unit;
    const COL = { snow: '#ffffff', petal: '#ffb7cf', leaf: '#e07a2a', firefly: '#d8ff7a' };
    for (const q of this.world.seasonal) {
      if (q.floor !== floor) continue;
      const x = r.ix + this.snap(q.x * u), y = r.iy + this.snap(q.y * u);
      const life = Math.min(1, q.t * 2, (q.dur - q.t) * 2);
      ctx.globalAlpha = q.kind === 'firefly' ? life * (0.5 + 0.5 * Math.sin(time * 5 + q.x * 30)) : life * 0.9;
      ctx.fillStyle = q.kind === 'leaf' && q.x * 100 % 2 < 1 ? '#c0402a' : COL[q.kind];
      if (q.kind === 'petal' || q.kind === 'leaf') ctx.fillRect(x, y, 2 * p, p);
      else ctx.fillRect(x, y, p * (q.kind === 'snow' ? 2 : 1), p * (q.kind === 'snow' ? 2 : 1));
      if (q.kind === 'firefly') { ctx.globalAlpha *= 0.35; ctx.fillRect(x - p, y - p, 3 * p, 3 * p); }
    }
    ctx.globalAlpha = 1;
  }

  // Real-time light over each world: warm dawn, golden dusk, blue night.
  drawTimeOfDay(r) {
    if (this.settings.realTime === false) return;
    const phase = this.game.dayPhase();
    const tint = { dawn: 'rgba(255,196,180,0.14)', dusk: 'rgba(255,160,96,0.22)', night: 'rgba(60,72,150,0.34)' }[phase];
    if (!tint) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(r.ix, r.iy, r.iw, r.ih);
    ctx.restore();
  }

  // A speech bubble over a character's head: rounded card, small tail, fades in and out.
  drawSpeech(b, head, r) {
    const ctx = this.ctx;
    const p = this.px;
    const size = Math.max(12, Math.round(6 * p));
    ctx.save();
    ctx.font = `700 ${size}px "M PLUS Rounded 1c", system-ui, sans-serif`;
    const text = b.text.length > 34 ? `${b.text.slice(0, 33)}…` : b.text;
    const w = Math.ceil(ctx.measureText(text).width) + size;
    const h = Math.round(size * 1.7);
    const x = Math.round(Math.max(r.ix + 2, Math.min(r.ix + r.iw - w - 2, head.x - w / 2)));
    const y = Math.round(Math.max(r.iy + 2, head.y - h - size * 0.6));
    ctx.globalAlpha = Math.min(1, b.t * 5, (b.dur - b.t) * 3);
    ctx.fillStyle = 'rgba(16,14,24,0.92)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.round(h / 2.6));
    ctx.moveTo(head.x - size * 0.35, y + h - 1);
    ctx.lineTo(head.x, y + h + size * 0.45);
    ctx.lineTo(head.x + size * 0.35, y + h - 1);
    ctx.fill();
    ctx.fillStyle = '#f4f0e8';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + size / 2, y + h / 2 + 1);
    ctx.restore();
  }

  drawOnigiri(cx, cy, golden = false) {
    const ctx = this.ctx;
    const p = this.px;
    // the rare onigiri follows the season: sakura, golden, chestnut, snow
    const SEASON = {
      spring: [['#d4728e', '#ffb3c8', '#ffe2ec'], ['#2e5a3a', '#4a8a56']],
      summer: [['#d89a1e', '#ffcf3a', '#fff3a8'], ['#7a3e10', '#a8601c']],
      autumn: [['#8a4a1e', '#c87a34', '#f0b878'], ['#3a1e10', '#5e341c']],
      winter: [['#a8b4cc', '#eaf2ff', '#ffffff'], ['#a01e2c', '#d03a46']],
    };
    const look = golden ? SEASON[this.settings.realTime === false ? 'summer' : this.game.season()] : null;
    const [RICE_D, RICE, RICE_L] = look ? look[0] : ['#cfd6d0', '#f7faf5', '#ffffff'];
    const [NORI, NORI_L] = look ? look[1] : ['#1f3a2c', '#2f5a42'];
    const rows = [
      '...RRR....',
      '..RRLLR...',
      '.RRLLLLR..',
      'RRLRLLLRR.',
      'RRLLLLLNRR',
      'RRLLLNNNRR',
      'RRLLNNNNDR',
      '.RRLNNNDR.',
      '..RRRRDR..',
    ];
    rows.forEach((row, y) => [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'R' ? RICE : ch === 'L' ? RICE_L : ch === 'D' ? RICE_D : ch === 'N' ? NORI : NORI_L;
      ctx.fillRect(cx + (x - 5) * p, cy + (y - 4) * p, p, p);
    }));
    // one-pixel contact shadow
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(cx - 4 * p, cy + 5 * p, 9 * p, p);
  }

  // Layered pixel ellipse shadow: solid core, dithered edge. No alpha blending,
  // so it always stays crisp on the art grid.
  drawEllipseShadow(cx, cy, rx, ry) {
    const ctx = this.ctx;
    const p = this.px;
    const RR = Math.max(2, Math.round(rx / p)), RY = Math.max(1, Math.round(ry / p));
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    for (let y = -RY; y <= RY; y++) {
      const half = Math.round(RR * Math.sqrt(Math.max(0, 1 - (y * y) / (RY * RY + 0.5))));
      ctx.fillRect(Math.round(cx) - half * p, Math.round(cy) + y * p, half * 2 * p + p, p);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.fillRect(Math.round(cx) - RR * p, Math.round(cy) + (RY + 1) * p, RR * 2 * p, p);
  }

  drawContactShadow(cx, bottom, w) {
    this.drawEllipseShadow(cx, bottom - this.px * 1.5, w * 0.26, this.px * 2.2);
  }

  drawSprite(img, x, y, w, h, flip) {
    const ctx = this.ctx;
    if (flip) {
      ctx.save();
      ctx.translate(x + w, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, y, w, h);
    }
  }

  drawSparkles(cx, cy, w, h, phase, grade, time) {
    const ctx = this.ctx;
    const p = this.px;
    const n = grade >= 5 ? 3 : 1;
    ctx.fillStyle = grade >= 5 ? '#fff6b0' : '#ffffff';
    for (let i = 0; i < n; i++) {
      const k = (time * 0.8 + phase + i * 0.37) % 1;
      if (k > 0.35) continue;
      const ang = phase * 7 + i * 2.1 + Math.floor(time * 0.8 + phase + i * 0.37);
      const sx = this.snap(cx + Math.cos(ang) * w * 0.4);
      const sy = this.snap(cy + Math.sin(ang) * h * 0.3);
      ctx.fillRect(sx, sy - p, p, p * 3);
      ctx.fillRect(sx - p, sy, p * 3, p);
    }
  }

  // Stunned by a boss: three little stars circling the head.
  drawDizzy(cx, cy, w, time) {
    const ctx = this.ctx, p = this.px;
    ctx.fillStyle = '#ffe14a';
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      const sx = this.snap(cx + Math.cos(a) * w * 0.25), sy = this.snap(cy + Math.sin(a) * w * 0.07);
      ctx.fillRect(sx - p, sy, 3 * p, p); ctx.fillRect(sx, sy - p, p, 3 * p);
    }
  }

  addClickFx(x, y) {
    this.clickFx.push({ x, y, t: 0 });
  }

  decorAt(sx, sy) {
    for (let i = (this.decorRects?.length ?? 0) - 1; i >= 0; i--) {
      const d = this.decorRects[i];
      if (sx >= d.x && sx <= d.x + d.w && sy >= d.y && sy <= d.y + d.h) return d.id;
    }
    return null;
  }

  // Topmost character under a screen point (last drawn wins).
  actorAt(sx, sy) {
    for (let i = (this.actorRects?.length ?? 0) - 1; i >= 0; i--) {
      const a = this.actorRects[i];
      if (sx >= a.x && sx <= a.x + a.w && sy >= a.y && sy <= a.y + a.h) return a.id;
    }
    return null;
  }
}

Object.assign(Renderer.prototype, RAID_DRAW);
