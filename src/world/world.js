// Tank simulation (GameManager + Fish + Plankton + Bubble of the original).
// The world is a tower: one floor per unlocked location, stacked bottom to top.
// Every floor has the same size; positions (actors, food, particles) are local to
// their floor. World units: 1 unit = balance.pixelsPerUnit art pixels. Origin is the
// floor's inner top-left; y grows downward.

import { range, defaultRng } from '../core/rng.js';
import { foodSpawnInterval, floorDimensions } from '../core/rules.js';
import { bossForStage } from './bosses.js';

const ART_PX = 64; // base sprite size of a normal entity (large = 128)

export class World {
  constructor(game, { rng = defaultRng } = {}) {
    this.game = game;
    this.balance = game.balance;
    this.theme = game.catalog.theme;
    this.motion = this.theme.motion ?? 'swim';
    this.rng = rng;
    this.actors = new Map();
    this.food = [];
    this.bubbles = [];
    this.particles = [];
    this.time = 0;
    this.foodTimers = [];
    this.view = { lo: 0, hi: 0 }; // floors on screen (set by the renderer)
    this.bubbleTimer = range(rng, this.balance.bubbles.minIntervalSec, this.balance.bubbles.maxIntervalSec);
    this.nextFoodId = 1;
    this.comet = null;
    this.cometTimer = this.nextCometDelay();
    this.boss = null;
    this.bossTimer = (this.balance.boss?.firstDelayMin ?? 3) * 60 * range(rng, 0.8, 1.3);
    this.combo = { n: 0, t: 0 };
    this.floaters = []; // damage numbers and short labels (floor-local)
    this.speech = []; // speech bubbles: { id, floor, text, t, dur }
    this.speechTimer = 8;
    this.seasonal = []; // snow, sakura, leaves, fireflies (real calendar)
    this.shots = [];    // characters' attacks flying toward a boss
    this.sparks = [];   // hit particles
    this.arena = null;  // { floor, id, k, target }: a boss arena fading in or out
    this.ultFx = null;  // the team ultimate's beams
    this.slowmo = 0;    // seconds of slow motion left (final blow)
    this.shake = 0;     // screen shake on the boss floor
    this.handFeedTimer = 0;
    this.resize();
    this.syncActors();
    for (let f = 0; f < this.floorCount(); f++) {
      for (let i = 0; i < this.balance.food.initialCount; i++) this.spawnFood(f);
    }
  }

  // ---------- floors (theme.stages[i] is floor i) ----------
  floorCount() {
    return this.game.floorCount();
  }

  stage(floor) {
    return this.theme.stages?.[floor] ?? null;
  }

  environment(floor = 0) {
    this.envCache ??= new Map();
    if (!this.envCache.has(floor)) {
      const st = this.stage(floor);
      this.envCache.set(floor, st ? { ...this.theme.environment, ...st.environment } : this.theme.environment);
    }
    return this.envCache.get(floor);
  }

  resize() {
    const { w, h } = floorDimensions(this.balance);
    this.width = w;
    this.height = h;
    this.floorY = h * (1 - (this.environment(0).floorHeight ?? 0.1));
    for (const a of this.actors.values()) this.clampActor(a);
  }

  // ---------- actors ----------
  entitySize(e) {
    const large = this.game.isLarge(e);
    const stageScale = this.game.isBasic(e) ? (this.theme.basic.stageScale?.[this.game.growthStage(e)] ?? 1) : 1;
    return ((large ? ART_PX * 2 : ART_PX) * stageScale) / this.balance.pixelsPerUnit;
  }

  syncActors() {
    const placed = new Set();
    for (const e of this.game.presentEntities()) { // away on an expedition = not in the world
      if (this.isHidden?.(e)) continue; // still behind the Recruit/Fusion reel
      placed.add(e.id);
      const a = this.actors.get(e.id);
      if (!a) this.actors.set(e.id, this.createActor(e));
      else if (a.floor !== e.floor) this.moveActorToFloor(a, e.floor);
    }
    for (const id of [...this.actors.keys()]) if (!placed.has(id)) this.actors.delete(id);
  }

  // A character moved to another floor lands where it was dropped (or stays at its x).
  moveActorToFloor(a, floor) {
    a.floor = floor;
    a.huntTarget = null;
    a.bornAt = this.time;
    if (a.dropX != null) { a.x = a.dropX; a.y = a.dropY; a.dropX = a.dropY = null; }
    this.clampActor(a);
    this.pickNewTarget(a);
  }

  createActor(e) {
    const a = {
      id: e.id,
      floor: e.floor ?? 0,
      x: range(this.rng, 0.3, this.width - 0.3),
      y: range(this.rng, 0.2, this.floorY - 0.2),
      vx: 0, vy: 0,
      tx: 0, ty: 0,
      speed: 0,
      idle: 0,
      facingRight: this.rng() < 0.5,
      layer: 0,
      huntTarget: null,
      scanTimer: 0,
      scareTimer: 0,
      eatCooldown: 0,
      phase: this.rng() * Math.PI * 2,
      bornAt: this.time,
    };
    this.randomizeLayer(a);
    this.clampActor(a);
    this.pickNewTarget(a);
    return a;
  }

  area(a) {
    const e = this.game.entity(a.id);
    const half = e ? this.entitySize(e) / 2 : 0.16;
    const pad = this.balance.swim.edgePadding * 0.4;
    const minX = Math.min(half + pad, this.width / 2);
    const maxX = Math.max(this.width - half - pad, this.width / 2);
    if (this.motion === 'walk') { // 2.5D ground: feet anywhere inside the ground band
      const minY = Math.max(this.floorY - half * 0.75, half); // head stays inside the floor
      const maxY = Math.max(minY, this.height - half - 0.02);
      return { minX, maxX, minY, maxY };
    }
    const minY = Math.min(half * 0.8 + pad * 0.5, this.floorY / 2);
    const maxY = Math.max(this.floorY - half * 0.6, minY);
    return { minX, maxX, minY, maxY };
  }

  clampActor(a) {
    const r = this.area(a);
    a.x = Math.min(r.maxX, Math.max(r.minX, a.x));
    a.y = Math.min(r.maxY, Math.max(r.minY, a.y));
  }

  randomizeLayer(a) {
    a.layer = Math.floor(range(this.rng, 2, 5)); // _minSortingOrder 2 .. _maxSortingOrder 4
  }

  // Fish.PickNewTarget / PickVerticalTarget
  pickNewTarget(a) {
    const s = this.balance.swim;
    const r = this.area(a);
    a.tx = range(this.rng, r.minX, r.maxX);
    const span = r.maxY - r.minY;
    const minDelta = s.minVerticalTravel * span;
    const up = this.rng() < 0.5;
    let ty = up ? range(this.rng, r.minY, a.y - minDelta) : range(this.rng, a.y + minDelta, r.maxY);
    if (ty < r.minY || ty > r.maxY || Number.isNaN(ty)) ty = range(this.rng, r.minY, r.maxY);
    a.ty = ty;
    a.speed = range(this.rng, s.minSpeed, s.maxSpeed);
  }

  steer(a, tx, ty, speed, dt) {
    const dx = tx - a.x;
    const dy = ty - a.y;
    const dist = Math.hypot(dx, dy) || 1e-6;
    const t = Math.min(1, this.balance.swim.turnSpeed * dt);
    a.vx += ((dx / dist) * speed - a.vx) * t;
    a.vy += ((dy / dist) * speed - a.vy) * t;
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    this.clampActor(a);
    if (Math.abs(a.vx) > 0.01) a.facingRight = a.vx > 0; // Fish.UpdateFacing
    return dist;
  }

  updateActor(a, dt) {
    const s = this.balance.swim;
    const e = this.game.entity(a.id);
    if (!e) return;
    a.eatCooldown = Math.max(0, a.eatCooldown - dt);

    // Stunned by a boss: dizzy on the spot
    if (a.stun > 0) {
      a.stun = Math.max(0, a.stun - dt);
      a.vx = a.vy = 0;
      return;
    }

    // Scared: flee quickly to the target chosen in scare()
    if (a.scareTimer > 0) {
      a.scareTimer -= dt;
      this.steer(a, a.tx, a.ty, s.scareFleeDistance / s.scareDuration, dt);
      if (a.scareTimer <= 0) this.pickNewTarget(a);
      return;
    }

    // Hunting: growing rookies chase food to grow; everyone else snacks for exp (longer cooldown)
    if (this.game.canEat(e) && a.eatCooldown <= 0) {
      a.scanTimer -= dt;
      if (a.scanTimer <= 0) {
        a.scanTimer = s.scanInterval;
        a.huntTarget = this.findNearestFood(a, s.detectRadius);
      }
      const f = a.huntTarget;
      if (f && f.alive) {
        const feet = this.motion === 'walk' ? this.entitySize(e) * 0.45 : 0;
        const dist = this.steer(a, f.x, this.foodY(f) - feet, s.chaseSpeed, dt);
        const reach = dist;
        if (reach < s.eatDistance) this.eat(a, f);
        return;
      }
    } else {
      a.huntTarget = null;
    }

    // Wander / idle
    if (a.idle > 0) {
      a.idle -= dt;
      a.vx *= Math.max(0, 1 - 3 * dt);
      a.vy *= Math.max(0, 1 - 3 * dt);
      a.x += a.vx * dt;
      a.y += a.vy * dt;
      this.clampActor(a);
      if (this.boss?.floor === a.floor && !this.boss.dying) a.facingRight = this.boss.x > a.x; // squaring up to the boss
      if (a.idle <= 0) this.pickNewTarget(a);
      return;
    }
    const dist = this.steer(a, a.tx, a.ty, a.speed, dt);
    if (dist < s.arriveDistance) {
      a.idle = range(this.rng, s.minIdleTime, s.maxIdleTime);
      this.randomizeLayer(a);
    }
  }

  eat(a, f) {
    f.alive = false;
    a.huntTarget = null;
    const e = this.game.entity(a.id);
    a.eatCooldown = this.game.eatCooldownFor(e);
    const stageBefore = this.game.growthStage(e);
    if (this.game.feed(a.id) && this.game.growthStage(e) !== stageBefore) {
      this.onGrow?.(a, e);
    }
    if (f.golden) { // golden onigiri: a burst of exp and sparkles
      const fy = this.foodY(f);
      const exp = this.game.eatGolden();
      this.sparkBurst(a.floor, f.x, fy, '#ffd23a', 14, 0.7);
      this.floater(a.floor, f.x, fy - 0.08, `${this.balance.seasons?.golden?.[this.game.season()] ?? 'GOLDEN'} +${exp}`, '#ffd23a', true);
      this.onGolden?.(a, f, exp);
    }
    this.onEat?.(a, f);
  }

  // Fish.Scare: flee away from the click point.
  scareAt(x, y, floor) {
    const s = this.balance.swim;
    let any = false;
    for (const a of this.actors.values()) {
      if (a.floor !== floor) continue;
      const dx = a.x - x;
      const dy = a.y - y;
      const d = Math.hypot(dx, dy);
      if (d > s.clickScareRadius) continue;
      any = true;
      const nx = d > 1e-3 ? dx / d : this.rng() - 0.5;
      const ny = d > 1e-3 ? dy / d : this.rng() - 0.5;
      a.tx = a.x + nx * s.scareFleeDistance;
      a.ty = a.y + ny * s.scareFleeDistance;
      a.scareTimer = s.scareDuration;
      a.idle = 0;
    }
    return any;
  }

  // ---------- food ----------
  foodY(f) {
    const b = this.balance.food;
    return f.baseY + Math.sin(this.time * f.bobSpeed + f.phase) * (this.motion === 'walk' ? 0.01 : b.bobAmplitude);
  }

  maxFood() {
    return this.balance.food.maxAlive * this.game.feverSpeed();
  }

  spawnFood(floor) {
    const b = this.balance.food;
    if (this.food.filter((f) => f.alive && f.floor === floor).length >= this.maxFood()) return;
    const pad = b.edgePadding * 0.5;
    const baseY = this.motion === 'walk'
      ? range(this.rng, this.floorY + 0.03, this.height - 0.04)
      : range(this.rng, pad, this.floorY - pad);
    this.food.push({
      id: this.nextFoodId++,
      floor,
      x: range(this.rng, pad, this.width - pad),
      baseY,
      phase: this.rng() * Math.PI * 2,
      bobSpeed: range(this.rng, b.minBobSpeed, b.maxBobSpeed),
      alive: true,
      bornAt: this.time,
      golden: this.rng() < (b.goldenChance ?? 0),
    });
  }

  // New feature: double-click to drop food where you clicked.
  spawnFoodAt(x, y, floor) {
    if (this.handFeedTimer > 0) return false;
    const b = this.balance.food;
    if (this.food.filter((f) => f.alive && f.floor === floor).length >= this.maxFood()) return false;
    this.handFeedTimer = this.balance.handFeed.cooldownSec;
    const baseY = this.motion === 'walk' ? Math.min(this.height - 0.04, Math.max(this.floorY + 0.03, y)) : Math.min(this.floorY - 0.05, Math.max(0.05, y));
    this.food.push({
      id: this.nextFoodId++,
      floor,
      x: Math.min(this.width - 0.05, Math.max(0.05, x)),
      baseY,
      phase: this.rng() * Math.PI * 2,
      bobSpeed: range(this.rng, b.minBobSpeed, b.maxBobSpeed),
      alive: true,
      bornAt: this.time,
    });
    return true;
  }

  // ---------- shooting star event (new feature) ----------
  nextCometDelay() {
    const c = this.balance.events.comet;
    return range(this.rng, c.minIntervalMin, c.maxIntervalMin) * 60;
  }

  spawnComet() {
    const leftToRight = this.rng() < 0.5;
    const lo = Math.max(0, Math.min(this.view.lo, this.floorCount() - 1));
    const hi = Math.max(lo, Math.min(this.view.hi, this.floorCount() - 1));
    this.comet = {
      floor: lo + Math.floor(this.rng() * (hi - lo + 1)), // always on a floor you can see
      t: 0,
      dur: this.balance.events.comet.durationSec,
      x0: leftToRight ? -0.1 : this.width + 0.1,
      x1: leftToRight ? this.width + 0.1 : -0.1,
      y0: range(this.rng, 0.12, this.floorY * 0.55),
      wave: range(this.rng, 0.03, 0.08),
    };
  }

  cometPos() {
    const c = this.comet;
    const k = c.t / c.dur;
    return { x: c.x0 + (c.x1 - c.x0) * k, y: c.y0 + Math.sin(k * Math.PI * 3) * c.wave, dir: Math.sign(c.x1 - c.x0) };
  }

  catchCometAt(x, y, floor) {
    if (!this.comet || this.comet.floor !== floor) return false;
    const p = this.cometPos();
    if (Math.hypot(p.x - x, p.y - y) > this.balance.events.comet.hitRadius) return false;
    this.comet = null;
    const b = this.balance.food;
    for (let i = 0; i < this.balance.events.comet.foodBurst; i++) {
      this.food.push({
        id: this.nextFoodId++,
        floor,
        x: Math.min(this.width - 0.05, Math.max(0.05, p.x + range(this.rng, -0.3, 0.3))),
        baseY: this.motion === 'walk' ? range(this.rng, this.floorY + 0.03, this.height - 0.04) : Math.min(this.floorY - 0.05, Math.max(0.05, p.y + range(this.rng, -0.15, 0.25))),
        phase: this.rng() * Math.PI * 2,
        bobSpeed: range(this.rng, b.minBobSpeed, b.maxBobSpeed),
        alive: true,
        bornAt: this.time,
      });
    }
    this.lastCatch = this.game.catchEvent();
    return p;
  }

  // ---------- Rift boss raid ----------
  // Each world has its own boss (src/world/bosses.js) that tears open its own arena.
  // The fight loop: telegraph -> respond -> punish. Bosses wind up specials you can
  // interrupt, expose a weak point, fill a break gauge that staggers them, enrage at
  // half HP, and your team charges an ultimate. Callbacks: onBoss (intro),
  // onBossEvent(type, data), onBossDefeated, onBossEscaped.
  nextBossDelay() {
    const b = this.balance.boss;
    return range(this.rng, b.minIntervalMin, b.maxIntervalMin) * 60;
  }

  art(v) { return v / this.balance.pixelsPerUnit; } // art pixels -> world units

  // On a floor you can see, preferring one with characters to fight alongside you.
  spawnBoss(floorOverride = null, { elite: forceElite } = {}) {
    const b = this.balance.boss;
    const lo = Math.max(0, Math.min(this.view.lo, this.floorCount() - 1));
    const hi = Math.max(lo, Math.min(this.view.hi, this.floorCount() - 1));
    const floors = [];
    for (let f = lo; f <= hi; f++) floors.push(f);
    const manned = floors.filter((f) => this.game.presentOnFloor(f).length > 0);
    const pool = manned.length ? manned : floors;
    const floor = floorOverride ?? pool[Math.floor(this.rng() * pool.length)];
    const def = bossForStage(this.stage(floor)?.id);
    const elite = forceElite ?? this.rng() < b.eliteChance;
    const hp = Math.round(this.game.bossMaxHp(elite) * (def.hpMult ?? 1));
    const [, H] = def.size;
    const y = this.floorY + this.art(def.ground ?? 24) - this.art(H / 2); // stands at the back of the ground
    this.boss = {
      def, id: def.id, floor, name: def.name, title: def.title, elite, hp, maxHp: hp,
      t: 0, dur: b.durationSec, anim: 0,
      x: this.width / 2, y, homeY: y,
      phase: this.rng() * Math.PI * 2,
      flash: 0, shake: 0, freeze: 0, dying: 0,
      intro: b.introSec ?? 1.5, enraged: false, roar: 0,
      brk: 0, stagger: 0, tele: null, teleTimer: 7 + this.rng() * 3,
      abilityTimer: Math.min(def.abilityEvery, 3 + this.rng() * 2),
      weakIdx: 0, weakTimer: 3, ult: 0, ultReady: false, pendingUlt: 0,
      lastTapAt: -9, regenFx: 0, grow: 1,
      submerged: 0, surfaceX: null,
      shield: 0, shieldMax: 0, shieldT: 0,
      field: false, fieldT: 0,
      armor: def.armor ? def.armor + (elite ? 12 : 0) : 0, armorMax: def.armor ? def.armor + (elite ? 12 : 0) : 0,
      minions: [],
      attackTimer: 0.5,
    };
    this.combo = { n: 0, t: 0 };
    this.arena = { floor, id: def.arena, k: 0, target: 1 };
    this.shake = 0.3;
    return this.boss;
  }

  bossPos() {
    const c = this.boss;
    return { x: c.x, y: c.y };
  }

  bossTimeLeft() {
    return this.boss ? Math.max(0, this.boss.dur - this.boss.t) : 0;
  }

  floater(floor, x, y, text, color, big = false) {
    this.floaters.push({ floor, x: Math.min(this.width - 0.3, Math.max(0.3, x)), y: Math.max(big ? 0.26 : 0.18, y), text, color, big, t: 0, dur: big ? 1.1 : 0.8 }); // kept clear of the boss HUD
    if (this.floaters.length > 40) this.floaters.shift();
  }

  sparkBurst(floor, x, y, color, n = 8, speed = 0.6) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2, v = speed * (0.4 + this.rng() * 0.8);
      this.sparks.push({ floor, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.25, t: 0, dur: 0.35 + this.rng() * 0.35, color });
    }
    if (this.sparks.length > 160) this.sparks.splice(0, this.sparks.length - 160);
  }

  bossEvent(type, data = {}) { this.onBossEvent?.(type, data); }

  // Where the weak point is right now (world units), or null when it is hidden.
  weakPoint() {
    const c = this.boss;
    if (!c || c.dying || c.intro > 0 || c.submerged > 0 || c.armor > 0) return null;
    const w = c.def.weak[c.weakIdx % c.def.weak.length];
    return { x: c.x + this.art(w[0]) * c.grow, y: c.y + this.art(w[1]) * c.grow };
  }

  ultButton() {
    return { x: this.width - 0.3, y: this.height - 0.1, r: 0.075 }; // clear of the tower's scroll buttons
  }

  inBossBody(c, x, y) {
    const [rx, ry, ox, oy] = c.def.hit;
    const s = (c.elite ? 1.1 : 1) * c.grow;
    const dx = (x - (c.x + this.art(ox) * s)) / (this.art(rx) * s), dy = (y - (c.y + this.art(oy) * s)) / (this.art(ry) * s);
    return dx * dx + dy * dy <= 1;
  }

  // A click during a raid. Returns what it did ({ type, ... }) or null when it hit nothing.
  bossClick(x, y, floor) {
    const c = this.boss;
    const b = this.balance.boss;
    if (!c || c.dying || c.floor !== floor) return null;
    // the team ultimate button
    const u = this.ultButton();
    if (c.ultReady && Math.hypot(x - u.x, y - u.y) <= u.r) { this.useUltimate(); return { type: 'ultimate' }; }
    if (c.intro > 0) return null;
    // boss minions: projectiles, blobs, meteors, hands, gold
    for (const m of c.minions) {
      if (!m.alive || Math.hypot(x - m.x, y - m.y) > m.r) continue;
      if (m.kind === 'gold') { // bait: No-Face eats it
        m.alive = false;
        const heal = c.maxHp * 0.06;
        c.hp = Math.min(c.maxHp, c.hp + heal);
        c.grow = Math.min(1.3, c.grow + 0.05);
        this.combo = { n: 0, t: 0 };
        this.floater(floor, m.x, m.y - 0.05, 'HE ATE IT!', '#ffcf3a', true);
        this.floater(floor, c.x, c.y - 0.2, `+${Math.round(heal)}`, '#7aff8a');
        this.bossEvent('bait', { floor });
        return { type: 'bait' };
      }
      m.alive = false;
      if (m.kind === 'hand' && m.grabbed) {
        const a = this.actors.get(m.grabbed);
        if (a) a.stun = 0;
        this.floater(floor, m.x, m.y - 0.08, 'FREED!', '#9affb0');
      }
      this.sparkBurst(floor, m.x, m.y, m.kind === 'meteor' ? '#9ae8ff' : m.kind === 'blob' ? '#ff9ad0' : m.kind === 'hand' ? '#9ac88a' : '#f0d090', 10);
      this.game.recordBossHit();
      this.bossEvent('pop', { floor, kind: m.kind });
      return { type: 'pop', kind: m.kind };
    }
    // a submerged boss: hit the ripple where it will surface
    if (c.submerged > 0) {
      if (c.surfaceX != null && Math.hypot(x - c.surfaceX, (y - (this.floorY + 0.02)) * 2) < 0.16) {
        c.submerged = 0;
        c.x = c.surfaceX;
        this.shake = 0.25;
        this.sparkBurst(floor, c.x, this.floorY, '#bfefff', 18, 0.9);
        const dmg = b.tapDamage * b.critMult * 3 * this.game.bossDamageMult();
        this.damageBoss(dmg, 'tap', { label: 'AMBUSH! ', color: '#7ae8ff', big: true });
        this.bossEvent('weak', { floor });
        return { type: 'weak' };
      }
      return null;
    }
    const wp = this.weakPoint();
    const onWeak = wp && Math.hypot(x - wp.x, y - wp.y) <= b.weakPointRadius * c.grow;
    if (!onWeak && !this.inBossBody(c, x, y)) return null;
    this.combo.n = this.combo.t > 0 ? this.combo.n + 1 : 1;
    this.combo.t = b.comboWindowSec;
    c.lastTapAt = c.t;
    this.game.recordBossHit();
    const base = b.tapDamage * (1 + Math.min(this.combo.n, b.comboMax) * b.comboStep) * this.game.bossDamageMult();
    if (onWeak) {
      const dmg = base * (c.def.weakMult ?? b.weakPointMult) * (c.def.noCrit ? 1 : 1.2);
      this.freeze(0.06);
      this.damageBoss(dmg, 'weak', { label: 'WEAK ', color: '#ff7ad8', big: true, x: wp.x, y: wp.y });
      return { type: 'weak', combo: this.combo.n };
    }
    const crit = !c.def.noCrit && this.rng() < b.critChance;
    const out = this.damageBoss(base * (crit ? b.critMult : 1), 'tap', { label: crit ? 'CRIT ' : '', color: crit ? '#ffe14a' : '#ffffff', big: crit, x, y });
    if (crit) this.freeze(0.04);
    return { type: out ?? (crit ? 'crit' : 'hit'), crit, combo: this.combo.n };
  }

  // Old name kept for scripts: a click on the boss body.
  hitBossAt(x, y, floor) {
    const r = this.bossClick(x, y, floor);
    return r && r.type !== 'pop' && r.type !== 'bait' ? { dmg: 0, crit: !!r.crit, combo: r.combo ?? 0 } : null;
  }

  freeze(sec) { if (this.boss) this.boss.freeze = Math.max(this.boss.freeze, sec); }

  // All damage goes through here. src: tap | weak | volley | ult. Returns 'shield' / 'reflect' / 'armor'
  // when a defence soaked the hit.
  damageBoss(dmg, src = 'tap', fx = {}) {
    const c = this.boss;
    const b = this.balance.boss;
    if (!c || c.dying || c.intro > 0 || c.roar > 0) return null;
    if (c.submerged > 0) return null;
    const tap = src === 'tap' || src === 'weak';
    let soaked = null;
    if (src !== 'ult') {
      if (c.field) {
        if (tap) { this.floater(c.floor, fx.x ?? c.x, (fx.y ?? c.y) - 0.05, 'REFLECT', '#ffa040'); this.bossEvent('shield', { floor: c.floor }); return 'reflect'; }
        dmg *= 0.2;
      } else if (c.shield > 0) {
        if (tap) { c.shield -= src === 'weak' ? 3 : 1; soaked = 'shield'; this.bossEvent('shield', { floor: c.floor }); }
        dmg *= 0.15;
        if (c.shield <= 0 && tap) {
          c.shield = 0;
          this.floater(c.floor, c.x, c.y - 0.25, 'BARRIER BROKEN!', '#d8b0ff', true);
          this.sparkBurst(c.floor, c.x, c.y, '#d8b0ff', 24, 1.1);
          this.staggerBoss(1.5);
        }
      } else if (c.armor > 0) {
        if (tap) { c.armor -= src === 'weak' ? 3 : 1; soaked = 'armor'; this.bossEvent('shield', { floor: c.floor }); }
        dmg *= 0.3;
        if (c.armor <= 0 && tap) {
          c.armor = 0;
          this.floater(c.floor, c.x, c.y - 0.3, 'ARMOR SHATTERED!', '#fff0c0', true);
          this.sparkBurst(c.floor, c.x, c.y - 0.1, '#f0e0b0', 30, 1.2);
          this.staggerBoss(b.staggerSec);
        }
      }
    }
    if (c.stagger > 0) dmg *= b.staggerDamageMult;
    c.hp = Math.max(0, c.hp - dmg);
    c.flash = src === 'volley' ? 0.04 : 0.08;
    if (tap || src === 'ult') c.shake = fx.big ? 0.18 : 0.1;
    if (src !== 'volley' || this.rng() < 0.5) {
      this.floater(c.floor, (fx.x ?? c.x) + range(this.rng, -0.06, 0.06), (fx.y ?? c.y) - 0.1, `${fx.label ?? ''}${Math.max(1, Math.round(dmg))}`, fx.color ?? '#ffffff', fx.big);
    }
    if (tap) this.sparkBurst(c.floor, fx.x ?? c.x, fx.y ?? c.y, fx.color ?? '#ffffff', fx.big ? 10 : 4, fx.big ? 0.8 : 0.5);
    // ultimate charge, break gauge, interrupting a telegraph
    if (src !== 'ult' && !c.ultReady) {
      c.ult = Math.min(1, c.ult + dmg / (c.maxHp * b.ultChargePct));
      if (c.ult >= 1) { c.ultReady = true; this.bossEvent('ultReady', { floor: c.floor }); }
    }
    if (c.stagger <= 0) {
      c.brk += src === 'weak' ? b.weakPointBreak : tap ? 1 : src === 'volley' ? b.breakPerVolley : 0;
      if (c.brk >= b.breakMax) {
        this.floater(c.floor, c.x, c.y - 0.3, 'BREAK!', '#ffd23a', true);
        this.staggerBoss(b.staggerSec);
      }
    }
    if (c.tele && tap) {
      c.tele.hits += src === 'weak' ? 2 : 1;
      if (c.tele.hits >= b.interruptHits) {
        c.tele = null;
        c.teleTimer = this.teleInterval();
        this.floater(c.floor, c.x, c.y - 0.3, 'INTERRUPTED!', '#7affe0', true);
        this.sparkBurst(c.floor, c.x, c.y, '#7affe0', 20, 1);
        this.staggerBoss(1.5);
        this.bossEvent('interrupt', { floor: c.floor });
      }
    }
    if (!c.enraged && c.hp > 0 && c.hp / c.maxHp <= b.phase2At) {
      c.enraged = true;
      c.roar = b.phaseRoarSec;
      c.tele = null;
      this.shake = 0.5;
      this.floater(c.floor, c.x, c.y - 0.32, 'ENRAGED!', '#ff4a5a', true);
      this.bossEvent('phase', { floor: c.floor });
    }
    if (c.hp <= 0) this.killBoss();
    return soaked;
  }

  staggerBoss(sec) {
    const c = this.boss;
    if (!c) return;
    const fresh = c.stagger <= 0;
    c.stagger = Math.max(c.stagger, sec);
    c.brk = 0;
    c.tele = null;
    c.field = false;
    this.shake = Math.max(this.shake, 0.3);
    if (fresh) this.bossEvent('stagger', { floor: c.floor });
  }

  killBoss() {
    const c = this.boss;
    c.dying = 0.001;
    c.minions = [];
    for (const a of this.actors.values()) if (a.floor === c.floor) a.stun = 0;
    this.slowmo = 0.8;
    this.shake = 0.7;
    this.sparkBurst(c.floor, c.x, c.y, '#ffffff', 40, 1.4);
    this.sparkBurst(c.floor, c.x, c.y, c.def.color, 30, 1);
    this.arena.target = 0;
    this.bossEvent('kill', { floor: c.floor });
    const reward = this.game.defeatBoss(c.elite, { bossId: c.id, t: c.t, dur: c.dur, floor: c.floor, fighters: this.fighters(c).map((a) => a.id) });
    this.onBossDefeated?.(c, reward);
  }

  // Max-affinity characters fire their signature move (Rasengan, Gum-Gum Pistol...) in boss fights.
  signatureMoves(c, fighters, dt) {
    const cfg = this.game.affinityCfg?.();
    if (!cfg || c.submerged > 0) return;
    const top = this.game.affinityMaxTier();
    for (const a of fighters) {
      const e = this.game.entity(a.id);
      if (!e || this.game.affinityTier(e) < top) continue;
      a.sigT = (a.sigT ?? 1 + this.rng() * cfg.signatureEverySec) - dt;
      if (a.sigT > 0) continue;
      a.sigT = cfg.signatureEverySec * (0.85 + this.rng() * 0.3);
      const name = this.game.signatureSkill(e);
      this.floater(a.floor, a.x, a.y - 0.2, `${name}!`, '#ffe08a', true);
      this.sparkBurst(a.floor, a.x, a.y - 0.1, '#ffe08a', 10, 0.8);
      this.shots.push({ floor: c.floor, x0: a.x, y0: a.y - 0.08, t: 0, dur: 0.5, color: '#ffd23a' });
      this.damageBoss(this.game.powerOn(e) * cfg.signatureDamageMult * this.game.bossDamageMult(), 'signature', { color: '#ffd23a', big: true });
      this.bossEvent('signature', { floor: c.floor });
      if (!this.boss || this.boss.dying) return;
    }
  }

  // ---------- speech bubbles (affinity) ----------
  say(a, text, dur = 3.6) {
    this.speech = this.speech.filter((b) => b.id !== a.id);
    this.speech.push({ id: a.id, floor: a.floor, text, t: 0, dur });
  }

  // Now and then a character who likes you says one of their lines.
  updateSpeech(dt) {
    for (const b of this.speech) b.t += dt;
    this.speech = this.speech.filter((b) => b.t < b.dur && this.actors.has(b.id));
    const cfg = this.game.affinityCfg?.();
    if (!cfg || this.boss) return;
    if ((this.speechTimer -= dt) > 0) return;
    this.speechTimer = cfg.bubbleMinSec + this.rng() * (cfg.bubbleMaxSec - cfg.bubbleMinSec);
    const talkers = [...this.actors.values()].filter((a) => {
      const e = this.game.entity(a.id);
      return e && !this.game.isBasic(e) && this.game.affinityTier(e) >= 1 && this.game.characterLines(e).length;
    });
    if (!talkers.length) return;
    const a = talkers[Math.floor(this.rng() * talkers.length)];
    const lines = this.game.characterLines(this.game.entity(a.id));
    this.say(a, lines[Math.floor(this.rng() * lines.length)]);
  }

  // A tap on a friendly character gets a line back.
  greet(x, y, floor) {
    let best = null, bd = 0.25;
    for (const a of this.actors.values()) {
      if (a.floor !== floor) continue;
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bd) { bd = d; best = a; }
    }
    const e = best && this.game.entity(best.id);
    if (!e || this.game.isBasic(e) || this.game.affinityTier(e) < 1) return false;
    const lines = this.game.characterLines(e);
    if (!lines.length) return false;
    this.say(best, lines[Math.floor(this.rng() * lines.length)], 2.8);
    return true;
  }

  // ---------- seasons (real calendar) ----------
  updateSeasonal(dt, floors) {
    for (const q of this.seasonal) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.sway) q.x += Math.sin(q.t * q.sway) * 0.02 * dt; }
    this.seasonal = this.seasonal.filter((q) => q.t < q.dur && q.y < this.height);
    if (this.realTime === false) return;
    const season = this.game.season();
    const night = this.game.dayPhase() === 'night';
    const kind = season === 'winter' ? 'snow' : season === 'spring' ? 'petal' : season === 'autumn' ? 'leaf' : night ? 'firefly' : null;
    if (!kind) return;
    const rate = kind === 'snow' ? 2.2 : kind === 'firefly' ? 0.5 : 0.9; // per floor per second
    for (let f = 0; f < floors; f++) {
      if (this.rng() >= rate * dt) continue;
      const fly = kind === 'firefly';
      this.seasonal.push({
        floor: f, kind,
        x: this.rng() * this.width,
        y: fly ? this.floorY + this.rng() * (this.height - this.floorY) * 0.8 : -0.02,
        vx: fly ? (this.rng() - 0.5) * 0.06 : (kind === 'snow' ? (this.rng() - 0.5) * 0.04 : -0.03 - this.rng() * 0.05),
        vy: fly ? (this.rng() - 0.6) * 0.04 : (kind === 'snow' ? 0.05 + this.rng() * 0.04 : 0.06 + this.rng() * 0.05),
        sway: kind === 'snow' ? 0 : 2 + this.rng() * 2,
        t: 0, dur: fly ? 4 + this.rng() * 3 : 16,
      });
    }
  }

  // Characters still able to fight on the boss floor.
  fighters(c = this.boss) {
    return [...this.actors.values()].filter((a) => a.floor === c.floor && !(a.stun > 0) && this.game.entity(a.id));
  }

  fighterPower(c) {
    return this.fighters(c).reduce((s, a) => s + this.game.powerOn(this.game.entity(a.id)), 0); // Home Turf and crew bonds count
  }

  useUltimate() {
    const c = this.boss;
    if (!c?.ultReady) return;
    c.ultReady = false;
    c.ult = 0;
    c.pendingUlt = 0.55;
    c.tele = null;
    this.ultFx = { floor: c.floor, t: 0, dur: 1.3, from: this.fighters(c).map((a) => ({ x: a.x, y: a.y - 0.1 })) };
    this.bossEvent('ultimate', { floor: c.floor });
  }

  teleInterval() {
    const c = this.boss;
    return (c.def.teleEvery ?? 11) * (c.enraged ? 0.7 : 1) * (c.elite ? 0.85 : 1) * range(this.rng, 0.85, 1.15);
  }

  // Signature mechanics: start one now.
  useAbility(c) {
    const W = this.width, F = this.floorY;
    const targets = this.fighters(c);
    const pickTarget = () => {
      const a = targets.length ? targets[Math.floor(this.rng() * targets.length)] : null;
      return a ? { x: a.x, y: a.y - 0.08, id: a.id } : { x: range(this.rng, 0.2, W - 0.2), y: range(this.rng, F + 0.05, this.height - 0.08), id: null };
    };
    const n = (base) => base + (c.enraged ? 2 : 0) + (c.elite ? 1 : 0);
    switch (c.def.kind) {
      case 'submerge': {
        c.submerged = 2.4;
        c.surfaceX = range(this.rng, W * 0.25, W * 0.75);
        this.sparkBurst(c.floor, c.x, F, '#bfefff', 16, 0.8);
        this.bossEvent('dive', { floor: c.floor });
        break;
      }
      case 'bullets':
        for (let i = 0; i < n(3); i++) {
          const tg = pickTarget();
          c.minions.push({ kind: 'bullet', x0: c.x + this.art(-8), y0: c.y + this.art(-10), tx: tg.x, ty: tg.y, target: tg.id, x: c.x, y: c.y, t: -i * 0.18, dur: 2.4, r: 0.07, alive: true });
        }
        break;
      case 'blobs':
        for (let i = 0; i < n(3); i++) {
          const tx = range(this.rng, 0.15, W - 0.15), ty = range(this.rng, F + 0.05, this.height - 0.06);
          c.minions.push({ kind: 'blob', x0: c.x, y0: c.y, tx, ty, x: c.x, y: c.y, t: 0, jump: 0.6, dur: 4.2, r: 0.07, alive: true });
        }
        break;
      case 'barrier':
        c.shieldMax = c.shield = 10 + (c.elite ? 5 : 0) + (c.enraged ? 4 : 0);
        c.shieldT = 6;
        this.bossEvent('barrier', { floor: c.floor });
        break;
      case 'meteors':
        for (let i = 0; i < n(3); i++) {
          const tx = range(this.rng, 0.15, W - 0.15), ty = range(this.rng, F + 0.05, this.height - 0.06);
          c.minions.push({ kind: 'meteor', x0: tx + range(this.rng, -0.5, 0.5), y0: -0.1, tx, ty, x: tx, y: -0.1, t: -i * 0.25, dur: 2.2, r: 0.075, alive: true });
        }
        break;
      case 'gold':
        for (let i = 0; i < n(3); i++) {
          const tx = Math.min(W - 0.1, Math.max(0.1, c.x + range(this.rng, -0.7, 0.7))), ty = range(this.rng, F + 0.06, this.height - 0.06);
          c.minions.push({ kind: 'gold', x0: c.x, y0: c.y, tx, ty, x: c.x, y: c.y, t: 0, jump: 0.5, dur: 4.5, r: 0.06, alive: true });
        }
        break;
      case 'grab': {
        const free = targets.filter((a) => !c.minions.some((m) => m.alive && m.grabbed === a.id));
        for (let i = 0; i < Math.min(free.length, c.enraged ? 2 : 1); i++) {
          const a = free.splice(Math.floor(this.rng() * free.length), 1)[0];
          c.minions.push({ kind: 'hand', target: a.id, x: a.x, y: a.y, t: 0, warn: 0.8, dur: 7, r: 0.09, alive: true, grabbed: null });
        }
        break;
      }
      case 'field':
        c.field = true;
        c.fieldT = c.enraged ? 2.8 : 2.2;
        this.bossEvent('barrier', { floor: c.floor });
        break;
      default:
    }
  }

  // A telegraphed special that was not interrupted lands.
  landAttack(c) {
    const b = this.balance.boss;
    this.shake = 0.6;
    this.bossEvent('attack', { floor: c.floor });
    if (c.def.attack === 'stun') {
      for (const a of this.actors.values()) {
        if (a.floor !== c.floor) continue;
        a.stun = b.attackStunSec;
        this.sparkBurst(c.floor, a.x, a.y - 0.1, c.def.color, 6, 0.5);
      }
      this.floater(c.floor, c.x, c.y - 0.3, `${c.def.attackName}! Team stunned`, '#ff6a6a', true);
    } else if (c.def.attack === 'drain') {
      c.t = Math.min(c.dur - 1, c.t + b.attackTimeDrainSec);
      this.floater(c.floor, c.x, c.y - 0.3, `${c.def.attackName}! -${b.attackTimeDrainSec}s`, '#ff6a6a', true);
    } else {
      const heal = c.maxHp * 0.1;
      c.hp = Math.min(c.maxHp, c.hp + heal);
      c.grow = Math.min(1.3, c.grow + 0.06);
      this.floater(c.floor, c.x, c.y - 0.3, `${c.def.attackName}! +${Math.round(heal)}`, '#7aff8a', true);
    }
  }

  updateMinions(c, dt) {
    const b = this.balance.boss;
    for (const m of c.minions) {
      if (!m.alive) continue;
      m.t += dt;
      if (m.t < 0) { m.x = m.x0; m.y = m.y0; continue; }
      const k = Math.min(1, m.t / m.dur);
      if (m.kind === 'bullet' || m.kind === 'meteor') {
        m.x = m.x0 + (m.tx - m.x0) * k;
        m.y = m.y0 + (m.ty - m.y0) * k - (m.kind === 'bullet' ? Math.sin(k * Math.PI) * 0.18 : 0);
        if (k >= 1) {
          m.alive = false;
          this.sparkBurst(c.floor, m.x, m.y, m.kind === 'meteor' ? '#9ae8ff' : '#e0c080', 12, 0.7);
          this.shake = Math.max(this.shake, 0.2);
          if (m.kind === 'meteor') {
            c.t = Math.min(c.dur - 1, c.t + 1);
            this.floater(c.floor, m.x, m.y - 0.06, '-1s', '#ff8a8a');
          } else {
            const a = m.target && this.actors.get(m.target);
            if (a && a.floor === c.floor) { a.stun = b.attackStunSec; this.floater(c.floor, a.x, a.y - 0.15, 'STUNNED', '#ffb060'); }
          }
          this.bossEvent('impact', { floor: c.floor });
        }
      } else if (m.kind === 'blob' || m.kind === 'gold') {
        if (m.t < m.jump) {
          const j = m.t / m.jump;
          m.x = m.x0 + (m.tx - m.x0) * j;
          m.y = m.y0 + (m.ty - m.y0) * j - Math.sin(j * Math.PI) * 0.2;
        } else if (m.kind === 'blob') { // crawl back home
          const j = (m.t - m.jump) / (m.dur - m.jump);
          m.x = m.tx + (c.x - m.tx) * j;
          m.y = m.ty + (c.y + 0.1 - m.ty) * j;
          if (j >= 1) {
            m.alive = false;
            const heal = c.maxHp * 0.04;
            c.hp = Math.min(c.maxHp, c.hp + heal);
            this.floater(c.floor, c.x, c.y - 0.2, `+${Math.round(heal)}`, '#7aff8a');
          }
        } else if (m.t >= m.dur) m.alive = false;
      } else if (m.kind === 'hand') {
        const a = this.actors.get(m.target);
        if (!a || a.floor !== c.floor) { m.alive = false; continue; }
        m.x = a.x; m.y = a.y;
        if (m.t >= m.warn && !m.grabbed) { m.grabbed = a.id; this.floater(c.floor, a.x, a.y - 0.18, 'GRABBED!', '#ff8a6a'); this.bossEvent('impact', { floor: c.floor }); }
        if (m.grabbed) a.stun = Math.max(a.stun ?? 0, 0.2);
        if (m.t >= m.dur) m.alive = false;
      }
    }
    c.minions = c.minions.filter((m) => m.alive);
  }

  updateBoss(dt) {
    const b = this.balance.boss;
    if (!b) return;
    this.combo.t = Math.max(0, this.combo.t - dt);
    if (!this.combo.t) this.combo.n = 0;
    if (this.arena) {
      this.arena.k += Math.sign(this.arena.target - this.arena.k) * dt * (this.arena.target ? 1.4 : 0.9);
      this.arena.k = Math.max(0, Math.min(1, this.arena.k));
      if (!this.arena.target && this.arena.k <= 0) this.arena = null;
    }
    if (this.ultFx) { this.ultFx.t += dt; if (this.ultFx.t >= this.ultFx.dur) this.ultFx = null; }
    const c = this.boss;
    if (!c) {
      if ((this.bossTimer -= dt) <= 0) {
        this.bossTimer = this.nextBossDelay();
        this.spawnBoss();
        this.onBoss?.(this.boss);
      }
      return;
    }
    c.anim += c.freeze > 0 ? 0 : dt;
    c.freeze = Math.max(0, c.freeze - dt);
    if (c.dying) {
      c.dying += dt;
      if (c.dying > 1.2) this.boss = null;
      return;
    }
    c.flash = Math.max(0, c.flash - dt);
    c.shake = Math.max(0, c.shake - dt);
    if (c.intro > 0) { c.intro -= dt; return; } // the clock starts after the intro
    if (c.roar > 0) { c.roar -= dt; return; }
    c.t += dt;
    const W = this.width;
    // movement: a slow prowl that quickens when enraged; frozen while staggered
    if (c.stagger > 0) c.stagger -= dt;
    else if (c.submerged <= 0 && !c.tele) {
      c.drift = (c.drift ?? 0) + dt * (0.32 + (c.enraged ? 0.22 : 0));
      const span = c.def.kind === 'submerge' ? 0.12 : 0.2;
      c.x += ((c.surfaceAnchor ?? W / 2) + Math.sin(c.drift + c.phase) * W * span - c.x) * Math.min(1, dt * 2);
    }
    c.y = c.homeY + (c.def.float ? Math.sin(c.anim * 1.8) * 0.03 : 0);
    // the weak point moves between its spots
    if ((c.weakTimer -= dt) <= 0) { c.weakTimer = 3; c.weakIdx = (c.weakIdx + 1) % c.def.weak.length; }
    // submerged: count down, then surface where the ripple was
    if (c.submerged > 0) {
      c.submerged -= dt;
      if (c.submerged <= 0) {
        c.x = c.surfaceX; c.surfaceAnchor = c.surfaceX; c.surfaceX = null;
        this.sparkBurst(c.floor, c.x, this.floorY, '#bfefff', 20, 1);
        this.shake = 0.3;
        this.bossEvent('surface', { floor: c.floor });
      }
    }
    if (c.shield > 0 && (c.shieldT -= dt) <= 0) c.shield = 0;
    if (c.field && (c.fieldT -= dt) <= 0) c.field = false;
    // Nomu-style regeneration when left alone
    if (c.def.kind === 'regen' && c.stagger <= 0 && c.t - c.lastTapAt > 1.2) {
      const heal = c.maxHp * 0.025 * dt * (c.enraged ? 1.4 : 1);
      if (c.hp < c.maxHp) {
        c.hp = Math.min(c.maxHp, c.hp + heal);
        if ((c.regenFx -= dt) <= 0) { c.regenFx = 0.6; this.floater(c.floor, c.x + range(this.rng, -0.1, 0.1), c.y - 0.2, 'REGEN', '#7aff8a'); }
      }
    }
    // signature ability
    if (c.stagger <= 0 && !c.tele && c.submerged <= 0) {
      c.abilityTimer -= dt * (c.enraged ? 1.4 : 1) * (c.elite ? 1.15 : 1);
      if (c.abilityTimer <= 0) { c.abilityTimer = c.def.abilityEvery; this.useAbility(c); }
    }
    this.updateMinions(c, dt);
    // telegraphed special: wind up, then land unless interrupted
    if (c.tele) {
      c.tele.t += dt;
      if (c.tele.t >= c.tele.dur) { c.tele = null; c.teleTimer = this.teleInterval(); this.landAttack(c); }
    } else if (c.stagger <= 0 && c.submerged <= 0 && !c.field && (c.teleTimer -= dt) <= 0) {
      c.tele = { t: 0, dur: b.telegraphSec * (c.elite ? 0.85 : 1) * (c.enraged ? 0.9 : 1), hits: 0, name: c.def.attackName };
      this.bossEvent('telegraph', { floor: c.floor });
    }
    // the delayed hit of the team ultimate
    if (c.pendingUlt > 0 && (c.pendingUlt -= dt) <= 0) {
      const dmg = c.maxHp * b.ultDamagePct + this.game.floorPower(c.floor) * b.ultPowerMult * this.game.bossDamageMult();
      c.shield = 0; c.field = false;
      if (c.armor > 0) c.armor = Math.max(1, Math.floor(c.armor / 2));
      this.shake = 0.8;
      this.sparkBurst(c.floor, c.x, c.y, '#fff6a0', 36, 1.5);
      this.damageBoss(dmg, 'ult', { label: 'ULTIMATE ', color: '#fff6a0', big: true });
      if (!this.boss || this.boss.dying) return;
      this.staggerBoss(b.ultStaggerSec);
    }
    // The characters on that floor fight too: a volley every half second.
    c.attackTimer -= dt;
    if (c.attackTimer <= 0) {
      c.attackTimer = 0.5;
      const fighters = this.fighters(c);
      const dps = this.fighterPower(c) * b.dpsPerPower * this.game.bossDamageMult();
      if (fighters.length && dps > 0 && c.submerged <= 0) {
        for (const a of fighters.slice(0, 6)) this.shots.push({ floor: c.floor, x0: a.x, y0: a.y - 0.08, t: 0, dur: 0.35, color: this.game.entity(a.id)?.level >= 4 ? '#ffe08a' : '#bfe8ff' });
        this.damageBoss(dps * 0.5, 'volley', { color: '#8fd8ff' });
        if (!this.boss || this.boss.dying) return;
      }
      this.signatureMoves(c, fighters, 0.5);
      if (!this.boss || this.boss.dying) return;
    }
    if (c.t >= c.dur) {
      this.boss = null;
      if (this.arena) this.arena.target = 0;
      for (const a of this.actors.values()) if (a.floor === c.floor) a.stun = 0;
      this.onBossEscaped?.(c);
    }
  }

  findNearestFood(a, radius) {
    let best = null;
    let bestD = radius;
    for (const f of this.food) {
      if (!f.alive || f.floor !== a.floor) continue;
      const d = Math.hypot(f.x - a.x, this.foodY(f) - a.y);
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  // ---------- bubbles / particles ----------
  spawnBubble(floor) {
    const b = this.balance.bubbles;
    this.bubbles.push({
      floor,
      x: range(this.rng, b.edgePadding, this.width - b.edgePadding),
      y: this.floorY - 0.02,
      t: 0,
      dur: b.durationSec + range(this.rng, 0, 1.5),
      big: this.rng() < 0.35,
      rise: range(this.rng, this.floorY * 0.4, this.floorY * 0.9),
    });
  }

  spawnParticle(floor) {
    const fall = this.environment(floor).particles?.fall; // falling petals/leaves vs rising motes
    this.particles.push({
      floor,
      x: range(this.rng, 0, this.width),
      y: fall ? range(this.rng, 0, this.floorY * 0.4) : range(this.rng, this.floorY * 0.2, this.floorY),
      vx: range(this.rng, fall ? -0.06 : -0.02, fall ? 0.02 : 0.02),
      vy: fall ? range(this.rng, 0.03, 0.08) : range(this.rng, -0.05, -0.015),
      t: 0,
      dur: range(this.rng, 2, 5),
    });
  }

  // ---------- frame ----------
  update(dt) {
    if (this.slowmo > 0) { this.slowmo -= dt; dt *= 0.3; } // the final blow lands in slow motion
    this.shake = Math.max(0, this.shake - dt * 1.6);
    this.time += dt;
    this.game.tick();

    const floors = this.floorCount();
    const interval = foodSpawnInterval(this.balance, this.game.data.tankLevel) / this.game.feverSpeed();
    for (let f = 0; f < floors; f++) { // every floor has its own food supply
      this.foodTimers[f] = (this.foodTimers[f] ?? range(this.rng, 0, interval)) + dt;
      if (this.foodTimers[f] >= interval) { this.foodTimers[f] = 0; this.spawnFood(f); }
    }
    this.food = this.food.filter((f) => f.alive);
    this.handFeedTimer = Math.max(0, this.handFeedTimer - dt);

    if (this.comet) {
      this.comet.t += dt;
      if (this.comet.t >= this.comet.dur) this.comet = null;
    } else if ((this.cometTimer -= dt) <= 0) {
      this.cometTimer = this.nextCometDelay();
      this.spawnComet();
      this.onComet?.();
    }

    this.updateBoss(dt);
    for (const f of this.floaters) { f.t += dt; f.y -= dt * 0.18; }
    this.floaters = this.floaters.filter((f) => f.t < f.dur);
    for (const s of this.shots) s.t += dt;
    this.shots = this.shots.filter((s) => s.t < s.dur);
    for (const s of this.sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 1.6 * dt; s.vx *= 1 - 2 * dt; }
    this.sparks = this.sparks.filter((s) => s.t < s.dur);

    this.bubbleTimer -= dt;
    if (this.bubbleTimer <= 0) {
      this.bubbleTimer = range(this.rng, this.balance.bubbles.minIntervalSec, this.balance.bubbles.maxIntervalSec);
      for (let f = 0; f < floors; f++) {
        if (!this.environment(f).bubbles) continue;
        const n = 1 + Math.floor(this.rng() * 3);
        for (let i = 0; i < n; i++) this.spawnBubble(f);
      }
    }
    for (const b of this.bubbles) b.t += dt;
    this.bubbles = this.bubbles.filter((b) => b.t < b.dur + 0.35);

    for (let f = 0; f < floors; f++) {
      const pt = this.environment(f).particles;
      if (pt && this.rng() < pt.rate * dt) this.spawnParticle(f);
    }
    for (const p of this.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.particles = this.particles.filter((p) => p.t < p.dur);

    for (const a of this.actors.values()) this.updateActor(a, dt);
    this.updateSpeech(dt);
    this.updateSeasonal(dt, floors);
  }
}
