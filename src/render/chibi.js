// Chibi skeleton v2: the character body used by every human in the cast.
//
// 64x64 art, feet on y=61, three-quarter view facing right, about two heads tall.
//   head  centre (32,20)  15 x 14.5 radius, small chin toward the lower right
//   eyes  near (39..44, 20..27)  far (29..33, 21..27)
//   torso shoulders y=37 (x 23..42), waist y=46, hips y=49
//   arms  far arm behind the body (shoulder 23,39 -> hand 20,51)
//         near arm in front (shoulder 41,39 -> hand 45,51), or "hold" pose (hand 49,45)
//   legs  far x 26..30, near x 33..37, y 49..58; feet y 58..61
//
// A character is a spec (plain data) plus optional hooks:
//   { hair: {...}, eyes, mouth, top, sleeve, bottom, shoes, coat, haori, cape, scarf, belt,
//     pose: 'rest' | 'hold', female, blush, back(g, P), front(g, P), over(g, P) }
// back  = drawn behind everything (weapons on the back, tails, wings)
// front = drawn after the body, before the head (things held in front of the torso)
// over  = drawn last (hats, headbands, masks, held props)

export function chibiKit(k) {
  const {
    W, K, SKIN, SKIN_D, SKIN_L, HAIR, HAIR_D, HAIR_L, OUT, OUT_D, OUT_L, ACC, ACC_D, PANTS, PANTS_D, PANTS_L,
    SHOES, SHOES_L, EYE_W, EYE, EYE_D, EYE_LT, MARK, MARK_D, BLUSH, METAL, METAL_D, EX, EX_L, EX2,
    GOLD, GOLD_D, WOOD, WOOD_D, W_D, GLOW, line, hline, vline,
  } = k;

  const HEADISH = new Set([SKIN, SKIN_D, SKIN_L]);
  const CX = 32, CY = 20, RX = 15, RY = 14.5;
  const inHead = (x, y) => ((x + 0.5 - CX) / RX) ** 2 + ((y + 0.5 - CY) / RY) ** 2 <= 1;
  const fill = (g, pred, v, x0 = 0, y0 = 0, x1 = 63, y1 = 63) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (pred(x, y, g.get(x, y))) g.set(x, y, v);
  };
  const tri = (g, a, b, c, v) => g.polygon([a, b, c], v);

  // ---------------- hair ----------------
  // Hair back layer (behind head and body).
  function hairBack(g, h) {
    const b = h.back ?? 'none';
    if (b === 'long' || b === 'hime') {
      const len = h.len ?? 54;
      g.polygon([[17, 14], [26, 8], [24, len - 6], [20, len], [14, len - 3], [13, 30]], HAIR);
      g.polygon([[38, 10], [47, 14], [50, 30], [49, len - 4], [44, len], [41, 40]], HAIR);
      for (let i = 0; i < 4; i++) tri(g, [14 + i * 3, len - 4], [17 + i * 3, len - 4], [15 + i * 3, len + 1], HAIR);
    }
    if (b === 'bob') {
      g.polygon([[16, 14], [24, 6], [42, 6], [49, 14], [49, 32], [44, 36], [20, 36], [15, 30]], HAIR);
      for (const x of [16, 20, 24, 40, 44]) tri(g, [x, 34], [x + 4, 34], [x + 2, 37], HAIR);
    }
    if (b === 'nape') g.polygon([[16, 16], [24, 8], [32, 30], [27, 34], [18, 31]], HAIR);
    if (b === 'ponytail') {
      g.ellipse(16, 15, 4, 4, HAIR);
      for (let i = 0; i < 14; i++) g.ellipse(14 - Math.sin(i / 5) * 3, 16 + i * 2.1, 3.6 - i * 0.12, 2.6, HAIR);
    }
    if (b === 'twintails') {
      for (let i = 0; i < 16; i++) {
        const r = 3.4 - i * 0.07;
        g.ellipse(14 - Math.sin(i / 6) * 2, 16 + i * 2.5, r, 2.6, HAIR);
        g.ellipse(50 + Math.sin(i / 6) * 2, 16 + i * 2.5, r, 2.6, HAIR);
      }
    }
    if (b === 'braid') for (let i = 0; i < 11; i++) g.ellipse(17 - (i % 2), 28 + i * 2.6, 3, 2.2, i % 2 ? HAIR : HAIR_D);
  }

  // Hair cap + crown spikes, drawn over the head.
  function hairCap(g, h) {
    const top = h.hairline ?? 13;
    // cap: covers the top of the head and the back of the skull (left side in 3/4 view)
    fill(g, (x, y, v) => HEADISH.has(v) && inHead(x, y) && (y <= top + (x < 30 ? (30 - x) * 0.9 : 0)), HAIR, 15, 3, 50, 34);
    // a little volume over the outline
    g.ellipse(CX - 1, CY - 4, RX + 1, RY - 3, HAIR, true);
    fill(g, (x, y, v) => v === HAIR && y > CY + 9 && x > 26, 0, 0, 0, 63, 63);
    for (const [bx, by, tx, ty, w] of h.spikes ?? []) g.polygon([[bx - w / 2, by], [bx + w / 2, by], [tx, ty]], HAIR);
  }

  // Fringe locks across the forehead and the face-framing side lock.
  function hairFront(g, h) {
    const locks = h.bangs ?? 'side';
    const y0 = (h.hairline ?? 13) - 1;
    const tips = {
      side: [[27, 18], [31, 19], [35, 18], [39, 17], [43, 18], [47, 17]],
      even: [[27, 17], [31, 18], [35, 18], [39, 18], [43, 18], [47, 17]],
      spiky: [[26, 18], [30, 20], [34, 17], [38, 20], [42, 17], [46, 19]],
      long: [[27, 19], [31, 21], [35, 19], [39, 21], [43, 20], [47, 22]],
      parted: [[27, 19], [31, 17], [34, 14], [37, 15], [41, 18], [45, 20]],
      swept: [[28, 15], [33, 17], [38, 18], [43, 19], [47, 21]],
      none: [],
      cover: [[38, 23], [42, 25], [46, 24]],
    }[locks] ?? [];
    let prev = 25;
    for (const [tx, ty] of tips) {
      g.polygon([[prev, y0], [tx + 3, y0], [tx, ty]], HAIR);
      prev = tx - 1;
    }
    if (locks !== 'none' && h.sideLock !== false) {
      g.polygon([[45, 12], [49, 16], [48, (h.sideLen ?? 28)], [46, (h.sideLen ?? 28) - 3]], HAIR);
      g.polygon([[22, 14], [27, 16], [25, 29], [22, 31]], HAIR);
    }
    // strands and the glossy "angel ring"
    for (let x = 22; x <= 44; x++) {
      const y = Math.round(9 + Math.abs(x - 32) * 0.18);
      if (g.get(x, y) === HAIR && (x % 5) !== 0) g.set(x, y, HAIR_L);
    }
    for (const [x, y0s, y1] of [[29, 11, 16], [36, 11, 17], [42, 13, 17], [24, 12, 22]]) {
      for (let y = y0s; y <= y1; y++) if (g.get(x, y) === HAIR) g.set(x, y, HAIR_D);
    }
  }

  // ---------------- face ----------------
  function eyeAt(g, x0, y0, w, style, far) {
    const x1 = x0 + w - 1;
    if (style === 'closed' || style === 'happy') {
      const up = style === 'happy';
      for (let x = x0; x <= x1; x++) {
        const t = (x - x0) / Math.max(1, x1 - x0);
        g.set(x, y0 + 4 + Math.round((up ? -1 : 1) * Math.sin(t * Math.PI) * 1.5), EYE_D);
      }
      return;
    }
    // lash line (heavier on top), iris with a dark-to-light gradient, two highlights
    hline(g, x0 - 1, x1 + (far ? 0 : 1), y0, K);
    hline(g, x0, x1, y0 + 1, K);
    g.rect(x0, y0 + 2, x1, y0 + 6, EYE_W);
    const ix0 = x0 + (far ? 0 : 1), ix1 = x1 - (far ? 0 : 0);
    g.rect(ix0, y0 + 2, ix1, y0 + 6, EYE);
    hline(g, ix0, ix1, y0 + 2, EYE_D);
    hline(g, ix0, ix1, y0 + 6, EYE_LT);
    if (style === 'glow') g.rect(ix0, y0 + 3, ix1, y0 + 5, GLOW);
    if (style === 'slit') vline(g, ix0 + 1 + (far ? 0 : 1), y0 + 2, y0 + 6, K);
    else g.rect(ix0 + 1, y0 + 3, Math.min(ix1, ix0 + 2), y0 + 4, EYE_D);
    g.set(ix0, y0 + 3, W); g.set(ix0, y0 + 4, W);
    g.set(ix1, y0 + 5, W);
    hline(g, x0, x1, y0 + 7, SKIN_D);
    if (style === 'stern') { hline(g, x0, x1, y0 + 2, K); g.set(far ? x1 : x0, y0 + 3, K); }
  }
  function face(g, s) {
    const style = s.eyes ?? 'open';
    if (style !== 'none') {
      eyeAt(g, 39, 19, 6, style, false);
      eyeAt(g, 29, 20, 4, style, true);
    }
    if (s.female && style !== 'closed' && style !== 'happy') { g.set(46, 18, K); g.set(45, 19, K); g.set(28, 19, K); }
    // brows
    const by = s.eyes === 'stern' ? 17 : 16;
    hline(g, 39, 44, by, HAIR_D); hline(g, 29, 33, by + 1, HAIR_D);
    if (s.eyes === 'stern') { g.set(39, by + 1, HAIR_D); g.set(33, by + 2, HAIR_D); }
    // nose, mouth, blush
    g.set(45, 27, SKIN_D); g.set(45, 26, SKIN_D);
    const m = s.mouth ?? 'smile';
    if (m === 'smile') { hline(g, 37, 39, 31, MARK_D); g.set(36, 30, MARK_D); g.set(40, 30, MARK_D); }
    else if (m === 'grin' || m === 'fang') { g.rect(35, 30, 40, 31, MARK_D); hline(g, 35, 40, 30, W); hline(g, 36, 39, 32, MARK_D); if (m === 'fang') g.set(39, 31, W); }
    else if (m === 'open') { g.rect(36, 30, 39, 32, MARK_D); hline(g, 37, 38, 32, MARK); }
    else if (m === 'flat') hline(g, 36, 39, 31, MARK_D);
    else if (m === 'frown') { hline(g, 36, 39, 31, MARK_D); g.set(35, 32, MARK_D); g.set(40, 32, MARK_D); }
    else if (m === 'cat') { g.set(35, 31, MARK_D); g.set(36, 30, MARK_D); g.set(37, 31, MARK_D); g.set(38, 30, MARK_D); g.set(39, 31, MARK_D); }
    if (s.blush !== false && (s.blush || s.female)) { hline(g, 41, 44, 29, BLUSH); hline(g, 30, 32, 29, BLUSH); }
  }

  // ---------------- body ----------------
  function limb(g, x0, y0, x1, y1, v, w = 3) { line(g, x0, y0, x1, y1, v, w); }

  function arms(g, s, layer) {
    const sleeve = s.sleeve ?? 'long', top = s.topColor ?? OUT;
    const armV = (seg) => (sleeve === 'none' ? SKIN : sleeve === 'short' && seg === 'low' ? SKIN : top);
    if (layer === 'far') {
      if (sleeve === 'wide') { g.polygon([[20, 38], [25, 38], [24, 52], [16, 52]], top); g.ellipse(20, 53, 2, 2, SKIN); return; }
      limb(g, 22, 38, 21, 44, armV('up'));
      limb(g, 21, 44, 19, 49, armV('low'));
      g.ellipse(20.5, 51, 2.2, 2.2, SKIN);
      return;
    }
    if (sleeve === 'wide') {
      if (s.pose === 'hold') { g.polygon([[40, 38], [46, 38], [50, 46], [43, 49]], top); g.ellipse(49, 46, 2.3, 2.2, SKIN); }
      else { g.polygon([[40, 38], [46, 38], [49, 52], [41, 52]], top); g.ellipse(46, 53, 2.2, 2.2, SKIN); }
      return;
    }
    if (s.pose === 'hold') {
      limb(g, 41, 38, 43, 44, armV('up'));
      limb(g, 43, 44, 47, 45, armV('low'));
      g.ellipse(49, 45.5, 2.3, 2.2, SKIN);
    } else {
      limb(g, 41, 38, 43, 44, armV('up'));
      limb(g, 43, 44, 44, 49, armV('low'));
      g.ellipse(45, 51, 2.3, 2.2, SKIN);
    }
    if (s.gloves) { const gv = s.gloves; if (s.pose === 'hold') g.ellipse(49, 45.5, 2.4, 2.3, gv); else g.ellipse(45, 51, 2.4, 2.3, gv); g.ellipse(20.5, 51, 2.3, 2.3, gv); }
  }

  function legs(g, s) {
    const b = s.bottom ?? 'pants', pv = s.bottomColor ?? PANTS;
    const legV = (y) => (b === 'shorts' && y > 53) || b === 'skirt' || b === 'bare' || (b === 'knee' && y > 55) ? (s.socks ?? SKIN) : pv;
    for (let y = 49; y <= 58; y++) { hline(g, 26, 30, y, legV(y)); hline(g, 33, 37, y, legV(y)); }
    if (b === 'hakama') g.polygon([[23, 48], [43, 48], [46, 59], [20, 59]], pv);
    const sh = s.shoes ?? 'shoes';
    if (sh === 'bare') { g.ellipse(28, 59.5, 3.5, 1.6, SKIN); g.ellipse(36, 59.5, 4, 1.6, SKIN); return; }
    const sv = s.shoeColor ?? SHOES;
    if (sh === 'boots') { g.rect(25, 54, 31, 58, sv); g.rect(32, 54, 38, 58, sv); }
    if (sh === 'sandals') {
      g.ellipse(28, 59.5, 3.5, 1.6, SKIN); g.ellipse(36, 59.5, 4, 1.6, SKIN);
      hline(g, 24, 31, 61, WOOD); hline(g, 32, 40, 61, WOOD); g.set(29, 59, K); g.set(37, 59, K);
      return;
    }
    g.polygon([[24, 58], [31, 58], [31, 61], [23, 61]], sv);
    g.polygon([[32, 58], [38, 58], [41, 60], [41, 61], [32, 61]], sv);
    hline(g, 24, 30, 58, SHOES_L); hline(g, 33, 38, 58, SHOES_L);
  }

  function torso(g, s) {
    const t = s.top ?? 'shirt', c = s.topColor ?? OUT;
    const body = [[24, 37], [41, 37], [43, 41], [42, 49], [24, 49], [22, 41]];
    g.polygon(body, c);
    g.ellipse(24, 39.5, 3, 2.6, c); g.ellipse(41, 39.5, 3, 2.6, c);
    if (t === 'open' || t === 'vest') {          // open front over a bare chest
      g.polygon([[29, 37], [36, 37], [37, 49], [28, 49]], SKIN);
      if (t === 'vest') { g.rect(22, 39, 24, 46, c); }
    }
    if (t === 'gi') { for (let y = 37; y <= 44; y++) { g.set(30 + Math.floor((y - 37) / 2), y, OUT_D); g.set(36 - Math.floor((y - 37) / 2), y, OUT_D); } if (s.under) g.polygon([[30, 37], [36, 37], [33, 43]], s.under); }
    if (t === 'kimono') { for (let y = 37; y <= 45; y++) { g.set(29 + Math.floor((y - 37) / 2), y, s.collar ?? W); g.set(37 - Math.floor((y - 37) / 2), y, s.collar ?? W); } }
    if (t === 'jacket') { g.polygon([[30, 37], [35, 37], [34, 49], [31, 49]], s.under ?? W); vline(g, 30, 38, 49, OUT_D); vline(g, 35, 38, 49, OUT_D); }
    if (t === 'zip') { vline(g, 33, 38, 49, OUT_D); g.rect(30, 36, 36, 38, s.collar ?? OUT_D); }
    if (t === 'sailor') {
      g.polygon([[23, 36], [42, 36], [39, 42], [33, 45], [27, 42]], s.collar ?? ACC);
      g.polygon([[28, 37], [38, 37], [33, 43]], c);
      hline(g, 24, 41, 39, W);
      g.rect(30, 42, 36, 44, s.bow ?? MARK); g.rect(32, 42, 34, 46, s.bow ?? MARK);
    }
    if (t === 'tube') { g.polygon(body, SKIN); g.ellipse(24, 39.5, 3, 2.6, SKIN); g.ellipse(41, 39.5, 3, 2.6, SKIN); g.rect(24, 41, 41, 46, c); }
    if (t === 'suit') { g.polygon([[30, 37], [35, 37], [33, 42]], W); g.rect(32, 38, 33, 44, s.tie ?? MARK); }
    if (t === 'collar') g.rect(29, 35, 37, 38, s.collar ?? OUT_D);
    if (s.belt != null) { hline(g, 23, 42, 47, s.belt); hline(g, 23, 42, 48, s.belt); if (s.buckle) g.rect(31, 47, 33, 48, s.buckle); }
    // skirts / dresses / coats over the hips
    const b = s.bottom ?? 'pants';
    if (b === 'skirt') g.polygon([[23, 46], [42, 46], [46, 56], [20, 56]], s.bottomColor ?? PANTS);
    if (b === 'dress') g.polygon([[23, 44], [42, 44], [47, 59], [19, 59]], s.bottomColor ?? c);
  }

  function coat(g, s, layer) {
    const c = s.coat; if (!c) return;
    const col = c.color ?? OUT, len = c.len === 'short' ? 50 : c.len === 'mid' ? 55 : 58;
    if (layer === 'back') { g.polygon([[22, 38], [43, 38], [45, len], [20, len]], col); return; }
    g.polygon([[22, 37], [29, 37], [28, len], [20, len]], col);
    g.polygon([[36, 37], [43, 37], [46, len], [37, len]], col);
    if (c.trim != null) { vline(g, 29, 37, len, c.trim); vline(g, 36, 37, len, c.trim); hline(g, 20, 28, len, c.trim); hline(g, 37, 46, len, c.trim); }
    if (c.hood) g.ellipse(32, 36, 11, 3, col);
  }

  function haori(g, s) {
    const h = s.haori; if (!h) return;
    const len = h.len ?? 56;
    const paint = (x, y) => (h.check ? (((x >> 2) + (y >> 2)) % 2 ? h.check[0] : h.check[1]) : h.color);
    for (let y = 37; y <= len; y++) {
      for (let x = 19; x <= 47; x++) {
        const left = x >= 19 + Math.max(0, (y - 52) * 0.3) && x <= 28;
        const right = x >= 37 && x <= 47;
        if (left || right) g.set(x, y, paint(x, y));
      }
    }
  }

  function cape(g, s) {
    const c = s.cape; if (!c) return;
    g.polygon([[22, 37], [42, 37], [44, c.len ?? 60], [12, c.len ?? 60]], c.color ?? EX);
    for (let y = 44; y <= (c.len ?? 60); y += 4) g.set(16 + (y % 3), y, c.color ?? EX);
  }

  function scarf(g, s) {
    const c = s.scarf; if (c == null) return;
    g.rect(24, 33, 42, 38, c);
    g.polygon([[23, 37], [28, 37], [25, 50], [20, 49]], c);
  }

  // ---------------- finishing: light from the upper left ----------------
  const LIT = { [SKIN]: SKIN_L, [HAIR]: HAIR_L, [OUT]: OUT_L, [PANTS]: PANTS_L, [EX]: EX_L, [SHOES]: SHOES_L };
  const DARK = {
    [SKIN]: SKIN_D, [HAIR]: HAIR_D, [OUT]: OUT_D, [PANTS]: PANTS_D, [ACC]: ACC_D, [MARK]: MARK_D, [EX]: K,
    [METAL]: METAL_D, [W]: W_D, [GOLD]: GOLD_D, [WOOD]: WOOD_D, [SHOES]: K, [EX2]: null,
  };
  function finish(g) {
    const src = g.px.slice(), w = g.w;
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= g.h ? 0 : src[y * w + x]);
    for (let y = 0; y < g.h; y++) {
      for (let x = 0; x < w; x++) {
        const v = at(x, y);
        if (!v) continue;
        const d = DARK[v], l = LIT[v];
        // silhouette rim: lit on the top/left, shaded on the bottom/right
        if (d && (!at(x + 1, y) || !at(x, y + 1))) { g.set(x, y, d); continue; }
        if (l && (!at(x - 1, y) || !at(x, y - 1))) { g.set(x, y, l); continue; }
        // core shadow on the right side of clothes and under overlapping parts
        if (d && v !== SKIN && v !== HAIR && y > 36 && x >= 39 && (x > 40 || ((x + y) & 1))) g.set(x, y, d);
        else if (d && y > 36 && at(x, y - 1) !== v && at(x, y - 2) !== v && at(x, y - 1)) g.set(x, y, d);
      }
    }
    // shadow cast by the head and hair onto the neck / collar
    for (let x = 26; x <= 40; x++) for (let y = 34; y <= 37; y++) {
      const v = g.get(x, y), d = DARK[v];
      if (d && (v === SKIN || y === 34 || ((x + y) & 1))) g.set(x, y, d);
    }
  }

  // ---------------- assemble ----------------
  function draw(g, s) {
    const P = { inHead, tri, fill };
    s.back?.(g, P);
    cape(g, s);
    coat(g, s, 'back');
    if (s.hair) hairBack(g, s.hair);
    arms(g, s, 'far');
    legs(g, s);
    torso(g, s);
    haori(g, s);
    coat(g, s, 'front');
    scarf(g, s);
    s.front?.(g, P);
    arms(g, s, 'near');
    if (s.haori?.sleeves) {
      const hv = (x, y) => (s.haori.check ? (((x >> 2) + (y >> 2)) % 2 ? s.haori.check[0] : s.haori.check[1]) : s.haori.color);
      for (let y = 38; y <= 50; y++) for (let x = 40; x <= 47; x++) if (x - 40 <= (y - 37) * 0.7 + 3) g.set(x, y, hv(x, y));
    }
    g.rect(29, 32, 35, 37, SKIN);                         // neck
    g.ellipse(CX, CY, RX, RY, SKIN);                      // head
    g.ellipse(40, 29, 6.5, 5, SKIN);                      // cheek and chin toward the viewer
    face(g, s);
    if (s.hair) { hairCap(g, s.hair); }
    if (s.ear !== false) { g.ellipse(22, 25, 2, 3, SKIN); g.set(22, 25, SKIN_D); g.set(22, 26, SKIN_D); }
    if (s.hair) hairFront(g, s.hair);
    s.over?.(g, P);
    finish(g);
    s.post?.(g, P);
  }

  return { draw, inHead, eyeAt };
}
