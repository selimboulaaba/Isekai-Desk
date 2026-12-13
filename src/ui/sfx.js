// Procedural sound engine (no audio assets): layered synth voices with pitch/filter
// envelopes, noise transients, a shared reverb/delay send, a master limiter and a
// small chiptune battle loop for boss fights.

const rnd = (a, b) => a + Math.random() * (b - a);
const N = (m) => 440 * 2 ** ((m - 69) / 12);

// Rapid sounds: [min seconds between plays, max plays per 0.3s window, random pitch cents].
const RAPID = {
  golden: [0.08, 3, 40], dbPing: [1.5, 1, 10], hit: [0.02, 6, 60], crit: [0.03, 4, 40], tap: [0.03, 4, 50], eat: [0.03, 4, 70], click: [0.025, 4, 30],
  hover: [0.04, 3, 30], tick: [0.02, 14, 15], minionPop: [0.02, 6, 90], shieldHit: [0.03, 5, 50], weakPoint: [0.03, 4, 40],
};

class Voice {
  constructor(sx, t, p, out) { this.sx = sx; this.ctx = sx.ctx; this.t = t; this.p = p; this.out = out; this.end = t; this.last = null; this.lastStop = 0; }

  stop(src, t) { src.stop(t); if (t >= this.lastStop) { this.lastStop = t; this.last = src; } }

  // reverb / delay send amounts for this sound
  send(rv = 0, dl = 0) {
    for (const [amt, to] of [[rv, this.sx.bus.rev], [dl, this.sx.bus.dly]]) {
      if (!amt) continue;
      const s = this.ctx.createGain(); s.gain.value = amt; this.out.connect(s).connect(to);
    }
  }

  env(t, d, o) {
    const g = this.ctx.createGain(), v = o.v ?? 0.3, a = Math.min(o.a ?? 0.003, d * 0.8), h = Math.min(o.hold ?? 0, d - a - 0.01);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    if (h > 0) g.gain.setValueAtTime(v, t + a + h);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    this.end = Math.max(this.end, t + d);
    return g;
  }

  // lp/hp/bp: filter start freq, fto: end freq (reached at fpt, default d), q: resonance
  filter(n, t, d, o) {
    const type = o.lp ? 'lowpass' : o.hp ? 'highpass' : o.bp ? 'bandpass' : null;
    if (!type) return n;
    const f = this.ctx.createBiquadFilter(), f0 = o.lp ?? o.hp ?? o.bp;
    f.type = type; f.Q.value = o.q ?? (type === 'bandpass' ? 1.2 : 0.7);
    f.frequency.setValueAtTime(f0, t);
    if (o.fto) f.frequency.exponentialRampToValueAtTime(o.fto, t + (o.fpt ?? d));
    return n.connect(f);
  }

  route(n, t, d, o) {
    if (o.pan != null) {
      const p = this.ctx.createStereoPanner(), [a, b] = Array.isArray(o.pan) ? o.pan : [o.pan, o.pan];
      p.pan.setValueAtTime(a, t);
      if (b !== a) p.pan.linearRampToValueAtTime(b, t + d);
      n = n.connect(p);
    }
    n.connect(o.out ?? this.out);
  }

  tone(f, d, o = {}) {
    const c = this.ctx, t = this.t + (o.at ?? 0), fr = f * this.p, osc = c.createOscillator(), srcs = [osc];
    osc.type = o.type ?? 'sine';
    osc.frequency.setValueAtTime(fr, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to * this.p, t + (o.pt ?? d));
    if (o.det) osc.detune.setValueAtTime(o.det, t);
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain();
      l.frequency.value = o.vib[0]; lg.gain.value = o.vib[1];
      l.connect(lg).connect(osc.detune); srcs.push(l);
    }
    if (o.fm) { // [ratio, index, decay fraction] -> bell / metallic partials
      const m = c.createOscillator(), mg = c.createGain(), depth = fr * o.fm[1];
      m.frequency.setValueAtTime(Math.min(fr * o.fm[0], 16000), t);
      mg.gain.setValueAtTime(depth, t);
      mg.gain.exponentialRampToValueAtTime(depth * 0.02 + 0.01, t + d * (o.fm[2] ?? 0.5));
      m.connect(mg).connect(osc.frequency); srcs.push(m);
    }
    let n = osc;
    if (o.drive) { const ws = c.createWaveShaper(); ws.curve = this.sx.driveCurve; n = n.connect(ws); }
    n = this.filter(n, t, d, o);
    this.route(n.connect(this.env(t, d, o)), t, d, o);
    for (const s of srcs) { s.start(t); this.stop(s, t + d + 0.03); }
  }

  noise(d, o = {}) {
    const c = this.ctx, t = this.t + (o.at ?? 0), src = c.createBufferSource();
    src.buffer = this.sx.noiseBuf; src.loop = true;
    src.playbackRate.value = o.rate ?? 1;
    const n = this.filter(src, t, d, { bp: 2000, ...o });
    this.route(n.connect(this.env(t, d, o)), t, d, o);
    src.start(t, Math.random() * 0.9); this.stop(src, t + d + 0.03);
  }

  // shared layers
  boom(at, v = 0.6, f0 = 120, f1 = 35, d = 0.5) {
    this.tone(f0, d, { at, to: f1, pt: d * 0.6, v });
    this.noise(d * 0.7, { at, lp: 1800, fto: 120, v: v * 0.6 });
    this.noise(0.02, { at, hp: 2500, v: v * 0.3 });
  }
  sparkle(at, n = 5, base = 2093, v = 0.07, gap = 0.045) {
    const sc = [0, 2, 4, 7, 9, 12, 14, 16, 19];
    for (let i = 0; i < n; i++) {
      this.tone(base * 2 ** (sc[(Math.random() * sc.length) | 0] / 12), rnd(0.12, 0.25),
        { at: at + i * gap + rnd(0, 0.015), fm: [3.01, 0.6, 0.3], v: v * rnd(0.6, 1), pan: rnd(-0.6, 0.6) });
    }
  }
  bell(f, at, d = 0.5, v = 0.15, o = {}) {
    this.tone(f, d, { at, fm: [3.5, 1.2, 0.35], v, ...o });
    this.tone(f * 2, d * 0.6, { at, v: v * 0.3, ...o });
  }
  pluck(f, at, d = 0.18, v = 0.12, type = 'square') {
    this.tone(f, d, { at, type, v, lp: f * 6, fto: f * 1.5, fpt: d * 0.8 });
    this.tone(f * 2, d * 0.7, { at, type: 'sine', v: v * 0.4 });
  }
  brass(f, at, d = 0.6, v = 0.09, o = {}) {
    for (const det of [-9, 9]) this.tone(f, d, { at, type: 'sawtooth', det, v, a: 0.02, hold: d * 0.45, lp: f * 1.2, fto: f * 6, fpt: 0.08, vib: [5.5, 10], ...o });
  }
  pad(fs, at, d, v = 0.05, a = 0.15) {
    for (const f of fs) for (const det of [-7, 7]) this.tone(f, d, { at, type: 'sawtooth', det, v, a, hold: d * 0.4, lp: 1800, fto: 700 });
  }
  arp(ms, at, step, fn) { ms.forEach((m, i) => fn(N(m), at + i * step, i)); }
  whoosh(at, d, f0, f1, v = 0.25, pan) { this.noise(d, { at, bp: f0, fto: f1, q: 1.4, a: d * 0.6, v, pan }); }
}

const PRESETS = {
  // ---------- UI ----------
  click: (x) => {
    x.tone(1900, 0.03, { to: 950, type: 'triangle', v: 0.16 });
    x.tone(620, 0.04, { v: 0.1 });
    x.noise(0.012, { hp: 4500, v: 0.1 });
  },
  hover: (x) => { x.tone(2600, 0.018, { v: 0.06 }); x.noise(0.008, { hp: 6500, v: 0.04 }); },
  tab: (x) => {
    x.tone(880, 0.045, { type: 'triangle', v: 0.15 });
    x.tone(1320, 0.07, { at: 0.03, v: 0.1, fm: [2, 0.3] });
    x.noise(0.01, { hp: 5000, v: 0.08 });
  },
  open: (x) => {
    x.send(0.12);
    x.whoosh(0, 0.22, 500, 2600, 0.22, [-0.3, 0.3]);
    x.tone(440, 0.18, { at: 0.05, to: 700, v: 0.07, a: 0.03 });
    x.tone(1320, 0.12, { at: 0.14, v: 0.05, fm: [3, 0.5] });
  },
  close: (x) => {
    x.send(0.1);
    x.whoosh(0, 0.2, 2400, 450, 0.2, [0.3, -0.3]);
    x.tone(660, 0.15, { at: 0.03, to: 380, v: 0.07, a: 0.02 });
  },
  tap: (x) => {
    x.tone(520, 0.07, { to: 280, type: 'triangle', v: 0.28 });
    x.tone(1050, 0.04, { to: 620, v: 0.1 });
    x.noise(0.02, { bp: 2600, v: 0.14 });
  },
  eat: (x) => {
    x.tone(480, 0.06, { to: 1100, v: 0.24 });
    x.tone(820, 0.05, { at: 0.045, to: 1600, v: 0.13 });
    x.noise(0.018, { bp: 3200, q: 2, v: 0.1 });
  },
  deny: (x) => {
    x.tone(233, 0.09, { type: 'square', v: 0.12, lp: 1400 });
    x.tone(175, 0.15, { at: 0.1, type: 'square', v: 0.12, lp: 1000, fto: 400 });
    x.tone(117, 0.22, { type: 'sawtooth', v: 0.07, lp: 500 });
    x.noise(0.03, { lp: 900, v: 0.12 });
  },
  place: (x) => {
    x.send(0.1);
    x.tone(170, 0.09, { to: 75, v: 0.32 });
    x.noise(0.04, { lp: 1600, v: 0.16 });
    x.pluck(N(79), 0.02, 0.12, 0.08, 'triangle');
    x.pluck(N(86), 0.07, 0.16, 0.07, 'triangle');
  },
  result: (x) => {
    x.send(0.25, 0.15);
    x.arp([72, 76, 79, 84], 0, 0.085, (f, at) => { x.pluck(f, at, 0.2, 0.08); x.bell(f * 2, at, 0.3, 0.04); });
    x.sparkle(0.32, 4, 2093, 0.05);
  },
  levelUp: (x) => {
    x.send(0.25, 0.2);
    x.whoosh(0, 0.5, 400, 4000, 0.12);
    x.arp([67, 72, 76, 79, 84], 0, 0.075, (f, at) => x.pluck(f, at, 0.18, 0.08));
    x.brass(N(72), 0.38, 0.5, 0.05); x.brass(N(76), 0.38, 0.5, 0.04); x.brass(N(79), 0.38, 0.5, 0.04);
    x.sparkle(0.4, 5, 2093, 0.05);
  },
  achievement: (x) => {
    x.send(0.35, 0.2);
    x.bell(N(81), 0, 0.5, 0.14);
    x.bell(N(88), 0.11, 0.9, 0.14);
    x.pad([N(69), N(76), N(81)], 0.1, 0.8, 0.025);
    x.noise(0.6, { at: 0.1, hp: 7000, a: 0.2, v: 0.04 });
    x.sparkle(0.2, 5, 2637, 0.045);
  },
  tick: (x) => {
    x.tone(1400, 0.028, { to: 520, pt: 0.025, type: 'square', v: 0.06, lp: 5000 });
    x.noise(0.008, { hp: 5000, v: 0.06 });
  },

  // ---------- combat ----------
  hit: (x) => {
    x.tone(190, 0.07, { to: 60, pt: 0.06, v: 0.42 });
    x.noise(0.04, { bp: 1900, fto: 600, q: 0.8, v: 0.3 });
    x.tone(1300, 0.015, { to: 300, type: 'square', v: 0.05 });
  },
  crit: (x) => {
    x.send(0.12);
    x.tone(95, 0.2, { to: 38, v: 0.45 });
    x.noise(0.06, { hp: 3200, v: 0.26 });
    x.noise(0.09, { bp: 1400, fto: 400, v: 0.3 });
    x.tone(2600, 0.07, { to: 1200, type: 'square', v: 0.07, lp: 6000 });
    x.tone(1760, 0.18, { at: 0.02, fm: [2.4, 1, 0.3], v: 0.08 });
  },
  weakPoint: (x) => {
    x.send(0.1);
    x.noise(0.03, { hp: 5200, v: 0.35 });
    x.tone(3300, 0.05, { to: 1600, type: 'square', v: 0.07, lp: 8000 });
    x.tone(1850, 0.18, { fm: [1.5, 1, 0.3], v: 0.11 });
    x.tone(210, 0.07, { to: 70, v: 0.32 });
  },
  shieldHit: (x) => {
    x.tone(880, 0.13, { fm: [2.76, 1.4, 0.3], v: 0.15, lp: 2600 });
    x.tone(1320, 0.07, { fm: [1.41, 0.8], v: 0.05, lp: 3000 });
    x.noise(0.015, { bp: 1500, v: 0.14 });
  },
  minionPop: (x) => {
    x.tone(560, 0.045, { to: 1500, v: 0.26 });
    x.tone(1200, 0.03, { at: 0.02, to: 2200, v: 0.08 });
    x.noise(0.012, { bp: 3200, q: 2, v: 0.14 });
  },
  alarm: (x) => {
    x.send(0.25);
    for (let i = 0; i < 3; i++) {
      x.tone(880, 0.11, { at: i * 0.24, type: 'square', v: 0.07, lp: 3000, vib: [24, 30] });
      x.tone(660, 0.11, { at: i * 0.24 + 0.12, type: 'square', v: 0.07, lp: 2600, vib: [24, 30] });
      x.tone(110, 0.22, { at: i * 0.24, type: 'sawtooth', v: 0.06, lp: 400 });
    }
  },
  bossIntro: (x) => {
    x.send(0.4);
    x.boom(0, 0.6, 90, 28, 1.1);
    x.noise(1.0, { lp: 300, fto: 80, v: 0.25, a: 0.05 });
    for (const det of [-14, 0, 13]) x.tone(110, 1.05, { at: 0.08, to: 233, pt: 1.0, type: 'sawtooth', det, a: 0.8, v: 0.06, lp: 300, fto: 2600, fpt: 1.0, vib: [7, 18] });
    x.whoosh(0.1, 0.95, 400, 5000, 0.12);
    x.boom(1.05, 0.5, 140, 40, 0.5);
    x.tone(N(45), 0.6, { at: 1.05, type: 'sawtooth', v: 0.08, lp: 900, fto: 200, drive: 1 });
  },
  bossPhase: (x) => {
    x.send(0.3);
    x.tone(85, 0.95, { to: 170, pt: 0.35, type: 'sawtooth', a: 0.05, hold: 0.35, v: 0.16, drive: 1, lp: 1800, fto: 400, vib: [31, 70] });
    x.tone(60, 0.95, { to: 120, pt: 0.35, type: 'square', a: 0.05, hold: 0.35, v: 0.12, drive: 1, lp: 900, vib: [29, 50] });
    x.noise(0.9, { bp: 420, fto: 900, fpt: 0.35, q: 2, a: 0.08, hold: 0.3, v: 0.3 });
    x.noise(0.5, { at: 0.35, bp: 900, fto: 250, q: 1.5, v: 0.2 });
    x.boom(0, 0.45, 110, 30, 0.6);
  },
  telegraph: (x) => {
    x.send(0.25);
    x.tone(180, 1.0, { to: 1150, pt: 0.95, type: 'sawtooth', a: 0.85, v: 0.1, lp: 600, fto: 4500, fpt: 0.95, vib: [12, 35] });
    x.tone(360, 1.0, { to: 2300, pt: 0.95, type: 'square', a: 0.85, v: 0.035, lp: 3000 });
    x.noise(1.0, { bp: 700, fto: 6000, fpt: 0.95, q: 2, a: 0.9, v: 0.16 });
    [0, 0.32, 0.56, 0.74, 0.86, 0.94].forEach((at, i) => x.tone(N(81 + i * 2), 0.05, { at, type: 'square', v: 0.05, lp: 5000 }));
  },
  interrupt: (x) => {
    x.send(0.35, 0.12);
    x.noise(0.03, { hp: 5000, v: 0.32 });
    x.tone(1568, 0.6, { fm: [3.5, 2, 0.25], v: 0.2 });
    x.tone(2349, 0.4, { fm: [1.41, 2.5, 0.2], v: 0.1 });
    x.tone(3136, 0.25, { v: 0.05 });
    x.tone(392, 0.12, { to: 180, type: 'triangle', v: 0.3 });
    x.sparkle(0.06, 4, 2637, 0.04, 0.03);
  },
  bossAttack: (x) => {
    x.send(0.25);
    x.tone(130, 0.5, { to: 32, pt: 0.3, v: 0.62 });
    x.tone(65, 0.45, { type: 'square', v: 0.14, drive: 1, lp: 260, fto: 80 });
    x.noise(0.35, { lp: 2400, fto: 160, v: 0.45 });
    x.noise(0.08, { bp: 950, q: 0.8, v: 0.3 });
    x.noise(0.02, { hp: 3000, v: 0.2 });
  },
  stagger: (x) => {
    x.send(0.4, 0.15);
    x.noise(0.04, { hp: 4000, v: 0.35 });
    x.noise(0.4, { hp: 5500, v: 0.14 });
    for (let i = 0; i < 9; i++) x.tone(rnd(2200, 6500), rnd(0.06, 0.2), { at: rnd(0, 0.18), fm: [rnd(1.3, 3.7), 1.2, 0.3], v: 0.06, pan: rnd(-0.8, 0.8) });
    x.tone(220, 0.7, { at: 0.05, to: 38, pt: 0.5, v: 0.55 });
    x.tone(110, 0.6, { at: 0.05, to: 30, type: 'sawtooth', v: 0.08, lp: 300 });
  },
  ultReady: (x) => {
    x.send(0.4, 0.3);
    x.arp([76, 80, 83, 88], 0, 0.06, (f, at) => x.bell(f, at, 0.5, 0.08));
    for (const m of [64, 71, 76]) x.tone(N(m), 0.9, { at: 0.1, a: 0.15, hold: 0.3, v: 0.05, vib: [6, 12] });
    x.noise(0.7, { at: 0.05, hp: 7500, a: 0.25, v: 0.05 });
    x.sparkle(0.25, 5, 2637, 0.035);
  },
  ultimate: (x) => {
    x.send(0.45, 0.15);
    x.whoosh(0, 0.6, 300, 3500, 0.3, [-0.7, 0.7]);
    for (const det of [-12, 12]) x.tone(150, 0.6, { to: 900, pt: 0.58, type: 'sawtooth', det, a: 0.5, v: 0.05, lp: 500, fto: 5000, fpt: 0.58 });
    x.boom(0.6, 0.65, 110, 24, 0.95);
    x.noise(0.9, { at: 0.6, lp: 3500, fto: 120, v: 0.4 });
    x.tone(55, 0.8, { at: 0.6, type: 'square', v: 0.12, drive: 1, lp: 400, fto: 60 });
    for (let i = 0; i < 7; i++) x.noise(0.03, { at: 0.65 + rnd(0, 0.45), bp: rnd(1500, 5000), q: 3, v: 0.14, pan: rnd(-0.8, 0.8) });
    x.sparkle(1.0, 6, 2093, 0.04, 0.06);
  },
  bossKill: (x) => {
    x.send(0.5, 0.1);
    x.tone(200, 0.12, { to: 60, v: 0.5 });
    x.noise(0.05, { hp: 3000, v: 0.3 });
    x.tone(85, 1.4, { at: 0.06, to: 22, pt: 1.2, v: 0.6, a: 0.02 });
    x.tone(320, 1.2, { at: 0.06, to: 40, pt: 1.1, type: 'sawtooth', v: 0.08, lp: 900, fto: 90 });
    x.noise(1.3, { at: 0.06, lp: 700, fto: 50, v: 0.4, rate: 0.5 });
  },
  bossWin: (x) => {
    x.send(0.35, 0.2);
    x.arp([60, 64, 67, 72, 76, 79], 0, 0.07, (f, at) => x.pluck(f, at, 0.2, 0.08));
    x.boom(0.42, 0.4, 110, 40, 0.5);
    for (const m of [72, 76, 79]) x.brass(N(m), 0.42, 0.95, 0.04);
    x.bell(N(84), 0.42, 1.0, 0.1);
    x.noise(1.0, { at: 0.42, hp: 6000, v: 0.08 });
    x.sparkle(0.5, 7, 2093, 0.05);
  },
  bossLose: (x) => {
    x.send(0.3);
    x.arp([67, 63, 60, 55], 0, 0.16, (f, at, i) => x.tone(f, 0.22, { at, to: i === 3 ? f * 0.8 : undefined, pt: 0.2, type: 'sawtooth', v: 0.07, lp: 1200, fto: 500, vib: [5, 15], a: 0.01 }));
    x.tone(N(43), 0.9, { at: 0.48, to: N(38), pt: 0.8, type: 'triangle', v: 0.2, a: 0.03 });
    x.boom(0.48, 0.25, 80, 30, 0.6);
  },
  shenron: (x) => {
    x.send(0.45, 0.25);
    x.noise(1.6, { lp: 250, fto: 900, fpt: 0.6, a: 0.4, v: 0.3, rate: 0.6 });
    x.boom(0, 0.5, 70, 25, 1.2);
    x.arp([55, 60, 64, 67, 72, 76, 79, 84], 0.1, 0.075, (f, at) => x.pluck(f, at, 0.25, 0.06));
    x.pad([N(60), N(67), N(72), N(76)], 0.6, 1.5, 0.022, 0.3);
    x.brass(N(72), 0.7, 1.2, 0.035); x.brass(N(79), 0.7, 1.2, 0.03);
    x.boom(0.7, 0.35, 100, 35, 0.6);
    x.sparkle(0.8, 9, 2093, 0.04, 0.07);
  },
  // A Dragon Ball streaks across the sky: the Dragon Radar's double ping, then the ball
  // flying past (an airy whoosh that falls in pitch and pans left to right), the warm
  // glow of the orb underneath, and a trail of twinkles.
  dbAppear: (x) => {
    x.send(0.35, 0.3);
    x.tone(N(93), 0.09, { v: 0.12, fm: [2, 0.25, 0.4] });
    x.tone(N(93), 0.14, { at: 0.13, v: 0.1, fm: [2, 0.25, 0.4] });
    x.whoosh(0.2, 0.95, 3800, 650, 0.17, [-0.85, 0.85]);
    x.tone(N(88), 0.85, { at: 0.22, to: N(76), a: 0.18, v: 0.06, vib: [7, 18], pan: [-0.7, 0.7] });
    x.tone(N(64), 1.05, { at: 0.2, a: 0.4, v: 0.07, type: 'triangle', lp: 1400 });
    x.tone(N(71), 1.05, { at: 0.2, a: 0.4, v: 0.045, type: 'triangle', lp: 1400 });
    x.sparkle(0.4, 7, 2637, 0.035, 0.075);
  },
  // while the ball is still flying: a quiet radar ping so it is hard to miss
  dbPing: (x) => {
    x.send(0.25, 0.4);
    x.tone(N(93), 0.07, { v: 0.055, fm: [2, 0.25, 0.4] });
    x.tone(N(100), 0.1, { at: 0.09, v: 0.035, fm: [2, 0.2, 0.4] });
  },
  golden: (x) => {
    x.send(0.25, 0.15);
    x.tone(N(84), 0.06, { type: 'triangle', v: 0.16 });
    x.tone(N(88), 0.06, { at: 0.05, type: 'triangle', v: 0.16 });
    x.tone(N(91), 0.3, { at: 0.1, type: 'triangle', v: 0.14 });
    x.bell(N(96), 0.14, 0.5, 0.05);
    x.sparkle(0.08, 6, 3520, 0.04, 0.04);
  },
  expSend: (x) => {
    x.send(0.15, 0.1);
    x.whoosh(0, 0.45, 500, 3200, 0.16, [-0.6, 0.6]);
    x.tone(N(67), 0.1, { type: 'triangle', v: 0.14 });
    x.tone(N(74), 0.22, { at: 0.09, type: 'triangle', v: 0.13, to: N(79) });
  },
  expReturn: (x) => {
    x.send(0.25, 0.2);
    [72, 76, 79, 84].forEach((m, i) => x.tone(N(m), i === 3 ? 0.4 : 0.09, { at: i * 0.08, type: 'square', v: 0.07, lp: 4000 }));
    x.bell(N(96), 0.34, 0.6, 0.05);
    x.sparkle(0.3, 5, 3136, 0.04);
  },
  dbCatch: (x) => {
    x.send(0.2, 0.2);
    x.arp([84, 88, 91, 96], 0.02, 0.055, (f, at) => x.bell(f, at, 0.4, 0.045)); // rising "got it" chime
    x.tone(N(83), 0.07, { type: 'square', v: 0.08, lp: 5000 });
    x.tone(N(88), 0.4, { at: 0.07, type: 'square', v: 0.08, lp: 6000, fto: 2000 });
    x.bell(N(100), 0.07, 0.45, 0.06);
    x.noise(0.015, { hp: 5000, v: 0.1 });
    x.sparkle(0.12, 4, 3136, 0.035);
  },

  // ---------- reel landings, bigger fanfare for rarer results ----------
  win1: (x) => {
    x.send(0.15);
    x.pluck(N(72), 0, 0.14, 0.1, 'triangle');
    x.pluck(N(76), 0.1, 0.25, 0.1, 'triangle');
    x.bell(N(88), 0.1, 0.3, 0.04);
  },
  win2: (x) => {
    x.send(0.2, 0.1);
    x.arp([72, 76, 79], 0, 0.08, (f, at) => x.pluck(f, at, 0.2, 0.09));
    x.bell(N(91), 0.16, 0.4, 0.05);
    x.sparkle(0.2, 3, 2093, 0.04);
  },
  win3: (x) => {
    x.send(0.25, 0.15);
    x.arp([72, 76, 79, 84], 0, 0.08, (f, at) => { x.pluck(f, at, 0.22, 0.08); x.bell(f * 2, at, 0.25, 0.03); });
    for (const m of [72, 76, 79]) x.brass(N(m), 0.3, 0.45, 0.035);
    x.sparkle(0.32, 5, 2093, 0.045);
  },
  win4: (x) => {
    x.send(0.3, 0.2);
    x.arp([67, 72, 76, 79, 84], 0, 0.07, (f, at) => x.pluck(f, at, 0.22, 0.08));
    x.boom(0.36, 0.35, 110, 40, 0.45);
    for (const m of [72, 76, 79, 84]) x.brass(N(m), 0.36, 0.8, 0.03);
    x.bell(N(91), 0.38, 0.7, 0.08);
    x.sparkle(0.42, 7, 2093, 0.045, 0.05);
  },
  win5: (x) => {
    x.send(0.4, 0.25);
    x.noise(0.45, { hp: 5000, a: 0.4, v: 0.1 });
    x.arp([67, 71, 74, 79, 83, 86, 91], 0, 0.06, (f, at) => { x.pluck(f, at, 0.25, 0.07); x.bell(f * 2, at, 0.2, 0.02); });
    x.boom(0.44, 0.45, 100, 30, 0.7);
    x.noise(1.2, { at: 0.44, hp: 6000, v: 0.09 });
    for (const m of [67, 74, 79, 83]) x.brass(N(m), 0.44, 1.2, 0.03);
    x.bell(N(95), 0.46, 1.0, 0.08);
    x.sparkle(0.5, 10, 2093, 0.045, 0.06);
  },
};

// ---------- battle music ----------
const PROG = [[0, [0, 3, 7]], [-4, [-4, 0, 3]], [3, [3, 7, 10]], [-2, [-2, 2, 5]]]; // i VI III VII (A minor)
const BASS = [0, null, 0, 12, null, 0, 12, null, 0, null, 0, 12, null, 0, 7, 12];
const ARP = [0, 1, 2, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1, 2, 3];
const LEAD = [ // [step, semitones from A4, length in steps]
  [[0, 7, 3], [3, 12, 3], [6, 10, 2], [8, 7, 2], [10, 5, 2], [12, 3, 4]],
  [[0, 3, 3], [3, 8, 3], [6, 7, 2], [8, 3, 2], [10, 0, 2], [12, -2, 4]],
  [[0, 7, 3], [3, 10, 3], [6, 15, 2], [8, 14, 2], [10, 12, 2], [12, 10, 4]],
  [[0, 10, 3], [3, 14, 3], [6, 17, 2], [8, 14, 2], [10, 12, 2], [12, 11, 4]],
];

export class Sfx {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null;
    this.bus = null;
    this.recent = new Map();
    this.live = [];
    this.mus = null;
  }

  get vol() {
    const v = Number(this.settings?.volume ?? 0.5);
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5;
  }

  // Lazily builds the graph: buses -> master -> compressor -> soft clipper -> out,
  // plus shared reverb (procedural impulse) and feedback-delay sends.
  init(ctx) {
    if (this.bus) return this.ctx;
    const c = this.ctx = ctx ?? this.ctx ?? new AudioContext(), sr = c.sampleRate;
    const g = (v, to) => { const n = c.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -8; comp.knee.value = 4; comp.ratio.value = 16; comp.attack.value = 0.003; comp.release.value = 0.15;
    const clip = c.createWaveShaper(), curve = new Float32Array(2048);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1, a = Math.abs(x);
      curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.28 * Math.tanh((a - 0.7) / 0.28));
    }
    clip.curve = curve; clip.oversample = '2x';
    const master = g(0.75);
    master.connect(comp).connect(clip).connect(c.destination);
    const rev = c.createConvolver(), ir = c.createBuffer(2, Math.floor(sr * 1.7), sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch); let lp = 0;
      for (let i = 0; i < d.length; i++) { lp += (Math.random() * 2 - 1 - lp) * 0.35; d[i] = lp * (1 - i / d.length) ** 3 * (i < sr * 0.01 ? i / (sr * 0.01) : 1); }
    }
    rev.buffer = ir; rev.connect(g(0.5, master));
    const dly = c.createDelay(1), fb = g(0.32), dlp = c.createBiquadFilter();
    dly.delayTime.value = 0.19; dlp.type = 'lowpass'; dlp.frequency.value = 2800;
    dly.connect(dlp).connect(fb).connect(dly); dlp.connect(g(0.4, master));
    const nb = this.noiseBuf = c.createBuffer(1, sr, sr), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.driveCurve = new Float32Array(1024).map((_, i) => { const x = i / 511.5 - 1; return (9 * x) / (1 + 8 * Math.abs(x)); });
    this.bus = { master, out: clip, sfx: g(1, master), music: g(0.7, master), rev, dly };
    return c;
  }

  // Short reel tick; `rate` 0.6..1.2 raises the pitch as the reel slows down.
  tick(rate = 1) { this.play('tick', { pitch: rate }); }

  // opts.pitch multiplies every frequency (e.g. combo hits rising), opts.volume scales the level.
  play(name, opts = {}) {
    try {
      const fn = PRESETS[name], vol = this.vol * (opts.volume ?? 1);
      if (!fn || !(vol > 0)) return;
      const c = this.init();
      if (c.state === 'suspended') c.resume?.().catch(() => {});
      const now = c.currentTime, lim = RAPID[name];
      let p = opts.pitch > 0 ? opts.pitch : 1, v = vol;
      this.live = this.live.filter((e) => e > now);
      if (lim) {
        const r = (this.recent.get(name) ?? []).filter((s) => s > now - 0.3);
        this.recent.set(name, r);
        if ((r.length && now - r[r.length - 1] < lim[0]) || r.length >= lim[1] || this.live.length > 40) return;
        r.push(now);
        p *= 2 ** (rnd(-lim[2], lim[2]) / 1200);
        v *= rnd(0.8, 1) / (1 + 0.12 * (r.length - 1));
      } else if (this.live.length > 60) return;
      const out = c.createGain(), x = new Voice(this, now + 0.005, p, out);
      out.gain.value = v;
      out.connect(this.bus.sfx);
      fn(x);
      this.live.push(x.end);
      if (x.last) x.last.onended = () => { try { out.disconnect(); } catch {} };
    } catch {}
  }

  // track: null (fade out) or 'boss'; opts.key 0..11 transposes, opts.intensity 1 = enraged layer + faster.
  music(track, opts = {}) {
    try {
      if (track !== 'boss') return this.stopMusic();
      const m = this.mus;
      if (m) {
        if (opts.key != null) m.nk = ((opts.key % 12) + 12) % 12;
        if (opts.intensity != null) m.ni = opts.intensity ? 1 : 0;
        return;
      }
      const key = ((Number(opts.key) || 0) % 12 + 12) % 12, int = opts.intensity ? 1 : 0;
      this.mus = { track, key, int, nk: null, ni: null, bpm: int ? 168 : 150, step: 0, time: 0, lvl: -1, gain: null, arp: null, send: null };
      this.mus.timer = setInterval(() => this.schedule(), 25);
      this.schedule();
    } catch {}
  }

  stopMusic() {
    const m = this.mus;
    this.mus = null;
    if (!m) return;
    clearInterval(m.timer);
    if (!m.gain || !this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      for (const n of [m.gain, m.send]) {
        n.gain.cancelScheduledValues(t);
        n.gain.setValueAtTime(n.gain.value, t);
        n.gain.linearRampToValueAtTime(0, t + 1);
      }
    } catch {}
    setTimeout(() => { for (const n of [m.gain, m.arp, m.send]) try { n.disconnect(); } catch {} }, 1300);
  }

  // Lookahead scheduler: queues 16th notes ~150ms ahead of the audio clock.
  schedule() {
    const m = this.mus;
    if (!m) return;
    try {
      const s = this.settings, lvl = s.music === false ? 0 : this.vol * Math.max(0, Math.min(1, s.musicVolume ?? 0.5));
      if (!(lvl > 0)) {
        if (m.gain && m.lvl !== 0) m.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
        m.lvl = 0; m.time = 0;
        return;
      }
      const c = this.init();
      if (c.state === 'suspended') c.resume?.().catch(() => {});
      if (!m.gain) {
        m.gain = c.createGain(); m.gain.gain.value = 0; m.gain.connect(this.bus.music);
        m.arp = c.createGain(); m.arp.connect(m.gain);
        m.send = c.createGain(); m.send.gain.value = 0.35; m.arp.connect(m.send).connect(this.bus.dly);
      }
      if (m.lvl !== lvl) { m.gain.gain.setTargetAtTime(lvl, c.currentTime, 0.12); m.lvl = lvl; }
      if (m.time < c.currentTime) m.time = c.currentTime + 0.05;
      while (m.time < c.currentTime + 0.15) {
        this.musicStep(m);
        m.time += 15 / m.bpm;
        m.step = (m.step + 1) % 64;
      }
    } catch {}
  }

  musicStep(m) {
    const s = m.step & 15, bar = m.step >> 4;
    let crash = false;
    if (s === 0 && m.nk != null) { m.key = m.nk; m.nk = null; }
    if (s % 8 === 0 && m.ni != null) { crash = m.ni > m.int; m.int = m.ni; m.bpm = m.int ? 168 : 150; m.ni = null; }
    const hi = m.int > 0, k = m.key > 6 ? m.key - 12 : m.key, sd = 15 / m.bpm, [root, chord] = PROG[bar];
    const x = new Voice(this, m.time, 1, m.gain);
    // drums
    if (hi ? s % 4 === 0 || s === 14 : s === 0 || s === 8 || s === 10) {
      x.tone(160, 0.2, { to: 42, pt: 0.11, v: 0.5 });
      x.noise(0.012, { hp: 3000, v: 0.1 });
    }
    if (s === 4 || s === 12 || (bar === 3 && s >= 13 && (hi || s === 15))) {
      x.noise(0.13, { bp: 1900, q: 0.7, v: s === 4 || s === 12 ? 0.26 : 0.16 });
      x.tone(230, 0.07, { to: 160, type: 'triangle', v: 0.16 });
    }
    if (hi || s % 2 === 0) x.noise(s % 4 === 2 ? 0.05 : 0.022, { hp: 7500, v: s % 4 === 2 ? 0.07 : 0.04, pan: 0.25 });
    if (crash || (hi && m.step === 0)) x.noise(0.9, { hp: 5000, v: 0.08, pan: -0.2 });
    // bass
    const b = BASS[s];
    if (b != null) {
      const f = N(33 + root + k + b + 12);
      x.tone(f, sd * 1.5, { type: 'sawtooth', v: 0.13, lp: 1400, fto: 260, fpt: sd * 1.2 });
      if (hi) x.tone(f / 2, sd * 1.5, { type: 'square', v: 0.06, lp: 400 });
    }
    // arpeggio
    const tones = [...chord, chord[0] + 12, chord[1] + 12], a = tones[ARP[s] % tones.length];
    x.tone(N(69 + a + k + (hi ? 12 : 0)), sd * 0.9, { type: 'square', v: 0.035, lp: 3200, fto: 1200, out: m.arp });
    // pad (calm) or lead (enraged)
    if (!hi && s === 0) for (const c of chord) x.tone(N(57 + c + k), sd * 16, { type: 'sawtooth', det: c * 3, a: 0.2, hold: sd * 10, v: 0.022, lp: 1100 });
    if (hi) {
      for (const [st, semi, len] of LEAD[bar]) {
        if (st !== s) continue;
        const d = len * sd;
        x.tone(N(69 + semi + k), d, { type: 'square', a: 0.01, hold: d * 0.6, v: 0.05, lp: 3500, vib: [6, 14] });
        x.tone(N(69 + semi + k), d, { type: 'sawtooth', det: 8, a: 0.01, hold: d * 0.6, v: 0.03, lp: 2500, out: m.arp });
      }
    }
  }
}
