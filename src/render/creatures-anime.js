// Canon creatures, redrawn natively at 64x64.
//
// These override the older, cruder definitions in designs-anime.js. They use the
// shared character palette indices (so grade variants still recolour them) and
// the Grid.shade() rim/core pass, which gives every mass a consistent light from
// the upper left without any hand-placed speckling.

export function canonCreatures(k) {
  const {
    W, K, SKIN, SKIN_D, SKIN_L, OUT, ACC, ACC_D, EX, EX_L, EX2, MARK, MARK_D,
    GOLD, GOLD_D, METAL, METAL_D, GLOW, MOSS, STONE, STONE_D, W_D,
    line, hline, vline,
  } = k;

  // Smooth, tapered limb / ear / tail: a quadratic bezier drawn as overlapping
  // ellipses. Also used to sample points along the same curve.
  const bez = (g, p0, p1, p2, r0, r1, v, steps = 24) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, u = 1 - t;
      const x = u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0];
      const y = u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1];
      const r = r0 + (r1 - r0) * t + Math.sin(Math.PI * t) * 0.8;
      g.ellipse(x, y, r, r * 0.94, v);
    }
  };
  const at = (p0, p1, p2, t) => {
    const u = 1 - t;
    return [
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ];
  };

  return {
    // Doraemon: big round blue head, white face and belly, red nose and collar,
    // gold bell, whiskers, 4D pocket, white mitten hands and feet.
    doraemon(g) {
      // feet and tail nub sit behind the body
      g.ellipse(21, 60, 8.5, 3.8, W);
      g.ellipse(43, 60, 8.5, 3.8, W);
      g.ellipse(13, 52, 3.4, 3.4, MARK);
      // one blue mass: body, arms, head
      g.ellipse(32, 47, 15, 14, SKIN);
      g.ellipse(15, 43, 5, 8, SKIN);
      g.ellipse(49, 43, 5, 8, SKIN);
      g.ellipse(32, 23, 18, 17, SKIN);
      g.shade(SKIN, { lit: SKIN_L, dark: SKIN_D, deep: SKIN_D });
      // white face and belly
      g.ellipse(33, 26, 14, 13, W);
      g.ellipse(32, 49, 10.5, 9, W);
      g.shade(W, { lit: W, dark: W_D, deep: W_D });
      // hands
      g.ellipse(15, 51, 4.4, 4.2, W);
      g.ellipse(49, 51, 4.4, 4.2, W);
      // eyes: tall ovals with a thin ink ring so they read on the white face
      for (const ex of [27, 37]) {
        g.ellipse(ex, 17.5, 4, 5.4, K);
        g.ellipse(ex, 17.5, 3, 4.4, W);
        g.rect(ex + 1, 18, ex + 2, 20, K);
        g.set(ex - 1, 21, W_D);
      }
      // nose
      g.ellipse(32, 23, 3, 3, MARK);
      g.set(31, 22, W);
      // mouth: vertical philtrum, open smile and tongue
      vline(g, 32, 26, 29, K);
      g.ellipse(32, 33, 3.4, 1.6, MARK);
      for (let x = 23; x <= 41; x++) {
        const y = 30 + Math.round(((x - 32) / 9) ** 2 * 3);
        g.set(x, y, K);
      }
      g.set(32, 34, W);
      // whiskers
      for (const [y, dy] of [[25, -1], [28, 0], [31, 1]]) {
        hline(g, 11, 20, y + dy, K);
        hline(g, 44, 53, y + dy, K);
      }
      // collar and bell
      for (let y = 35; y <= 38; y++) {
        const x0 = 24 - (y - 35) * 2, x1 = 41 + (y - 35) * 2;
        hline(g, x0, x1, y, MARK);
      }
      hline(g, 18, 47, 38, MARK_D);
      g.ellipse(32, 41, 3.6, 3.6, GOLD);
      hline(g, 29, 35, 41, K);
      g.set(32, 44, K); g.set(31, 39, W);
      // pocket
      hline(g, 24, 40, 50, K);
      for (let x = 25; x <= 39; x++) {
        g.set(x, 50 + Math.round(Math.sin(((x - 24) / 16) * Math.PI) * 3), K);
      }
    },

    // Kyubey: white cat-like creature with long horizontal ear flaps, gold rings,
    // red eyes, red back ovals and a big curling tail.
    kyubey(g) {
      // fluffy tail curling up behind on the right
      bez(g, [44, 53], [58, 50], [57, 30], 4.8, 2.4, SKIN);
      // long ear flaps (behind the head)
      bez(g, [26, 19], [13, 12], [3, 9], 4.8, 1.2, SKIN);
      bez(g, [42, 19], [55, 12], [62, 9], 4.8, 1.2, SKIN);
      // gold rings, clipped to the flap silhouette
      for (const cx of [15, 48]) {
        for (let y = 3; y <= 25; y++) {
          for (let x = cx; x <= cx + 1; x++) if (g.get(x, y) === SKIN) g.set(x, y, GOLD);
          for (let x = cx + 2; x <= cx + 3; x++) if (g.get(x, y) === SKIN) g.set(x, y, GOLD_D);
        }
      }
      // pink inner ear at the base of each flap
      g.ellipse(24, 18, 3.2, 2, EX2);
      g.ellipse(44, 18, 3.2, 2, EX2);
      // haunches, body, chest, head: one white mass
      g.ellipse(24, 51, 11, 10, SKIN);
      g.ellipse(40, 51, 10, 9.5, SKIN);
      g.ellipse(32, 47, 13, 12, SKIN);
      g.ellipse(34, 40, 10, 8, SKIN);
      g.ellipse(33, 26, 13, 12, SKIN);
      // paws
      g.ellipse(23, 59, 5, 3, SKIN);
      g.ellipse(33, 60, 5, 3, SKIN);
      g.ellipse(42, 59, 5, 3, SKIN);
      g.ellipse(48, 57, 4, 2.8, SKIN);
      // cheek fur
      g.polygon([[21, 23], [17, 25], [21, 29]], SKIN);
      g.polygon([[45, 23], [49, 25], [45, 29]], SKIN);
      g.shade(SKIN, { lit: W, dark: SKIN_D, deep: SKIN_D });
      // soft core shadow under the chin and along the right flank
      g.ambient(37, 39, { [SKIN]: { dark: SKIN_D } });
      g.dither(41, 45, 47, 56, SKIN, SKIN_D, 0.3, SKIN);
      g.dither(26, 55, 44, 60, SKIN, W_D, 0.22, SKIN);
      // eyes: red almond, darker iris, slit pupil, glint
      for (const [ex, ey] of [[28, 25.5], [40, 25.5]]) {
        g.ellipse(ex, ey, 3.5, 4.3, MARK);
        g.ellipse(ex, ey + 0.6, 2.1, 2.9, MARK_D);
        g.rect(ex, Math.round(ey) - 1, ex, Math.round(ey) + 1, K);
        g.set(ex - 2, Math.round(ey) - 2, W);
        g.set(ex + 1, Math.round(ey) + 2, W);
      }
      // nose and cat mouth
      g.set(33, 29, K);
      g.set(32, 30, K); g.set(34, 30, K);
      g.set(31, 31, K); g.set(35, 31, K);
      // red back ovals on the flank / shoulder
      g.ellipse(22, 46, 3.6, 2.4, MARK);
      g.ellipse(27, 52, 2.8, 1.9, MARK);
      g.ellipse(37, 54, 2.4, 1.6, MARK);
      // toe lines
      for (const [x, y] of [[22, 58], [24, 58], [32, 59], [34, 59], [41, 58], [43, 58]]) vline(g, x, y, y + 1, SKIN_D);
    },

    // RX-78-2 Gundam: white armour, blue chest, red waist and feet, gold V-fin
    // and vents, beam rifle in the right hand, shield on the left.
    gundam(g) {
      // red shield border behind its white face
      g.polygon([[2, 20], [16, 20], [16, 44], [9, 51], [2, 44]], MARK);
      // white armour
      g.rect(22, 36, 29, 56, W); g.rect(35, 36, 42, 56, W);
      g.rect(21, 55, 30, 61, W); g.rect(34, 55, 43, 61, W);
      g.rect(23, 42, 41, 48, W);
      g.rect(19, 20, 45, 26, W);
      g.rect(12, 19, 23, 30, W); g.rect(41, 19, 52, 30, W);
      g.rect(14, 29, 20, 44, W); g.rect(44, 29, 50, 44, W);
      g.rect(25, 7, 39, 21, W);
      g.polygon([[4, 22], [14, 22], [14, 43], [9, 48], [4, 43]], W);
      g.shade(W, { lit: W, dark: W_D, deep: METAL_D });
      // blue chest, visor band and shoulder trims
      g.rect(22, 24, 42, 42, EX);
      g.rect(26, 13, 38, 15, EX);
      g.rect(13, 20, 22, 23, EX); g.rect(42, 20, 51, 23, EX);
      g.shade(EX, { lit: EX_L, dark: K, deep: K });
      // red parts: feet, abdomen, chin, shield rim
      g.rect(21, 58, 30, 61, MARK); g.rect(34, 58, 43, 61, MARK);
      g.rect(26, 44, 38, 47, MARK);
      g.rect(29, 18, 35, 20, MARK);
      g.rect(9, 28, 11, 35, GOLD); g.rect(7, 31, 13, 33, GOLD);
      g.shade(MARK, { lit: MARK, dark: MARK_D, deep: MARK_D });
      // white face mask and green eye slit
      g.polygon([[27, 15], [37, 15], [37, 19], [35, 21], [29, 21], [27, 19]], W);
      g.rect(28, 16, 34, 17, GLOW);
      g.rect(30, 19, 34, 19, K);
      g.rect(26, 15, 27, 20, W_D); g.rect(37, 15, 38, 20, W_D);
      // yellow vents, V-fin, crest
      g.rect(24, 25, 29, 31, GOLD); g.rect(35, 25, 40, 31, GOLD);
      hline(g, 24, 29, 29, GOLD_D); hline(g, 35, 40, 29, GOLD_D);
      g.rect(32, 3, 33, 8, GOLD);
      g.polygon([[31, 8], [20, 0], [23, 0], [32, 6]], GOLD);
      g.polygon([[33, 8], [44, 0], [41, 0], [32, 6]], GOLD);
      // neck
      g.rect(29, 21, 35, 23, METAL_D);
      // panel lines and joints
      hline(g, 22, 42, 33, METAL_D);
      vline(g, 32, 34, 41, METAL_D);
      for (const x of [25, 39]) { hline(g, x, x + 1, 38, METAL_D); hline(g, x, x + 1, 41, METAL_D); }
      hline(g, 14, 20, 30, METAL_D); hline(g, 44, 50, 30, METAL_D);
      hline(g, 22, 29, 57, METAL_D); hline(g, 35, 42, 57, METAL_D);
      // beam rifle
      g.rect(48, 32, 62, 36, METAL_D);
      g.rect(58, 29, 61, 32, METAL_D);
      g.rect(49, 36, 52, 42, METAL_D);
      g.rect(50, 34, 57, 35, METAL);
      g.set(61, 33, W);
      // shield emblem
      g.rect(7, 28, 11, 32, GOLD);
      g.rect(8, 26, 10, 34, GOLD);
      g.rect(8, 29, 10, 31, MARK);
    },

    // Evangelion Unit-01: tall lanky purple armour, long limbs, neon green trim,
    // orange shoulder pylons, black face inset with a glowing eye band and horn.
    eva01(g) {
      // ---- legs: long, splayed slightly outward ----
      g.polygon([[24, 41], [31, 41], [30, 58], [23, 58]], SKIN);
      g.polygon([[33, 41], [40, 41], [41, 58], [34, 58]], SKIN);
      // feet, long and flat
      g.polygon([[19, 57], [31, 57], [32, 63], [17, 63]], SKIN);
      g.polygon([[32, 57], [44, 57], [46, 63], [31, 63]], SKIN);
      // ---- hips and narrow waist ----
      g.polygon([[23, 38], [41, 38], [42, 45], [22, 45]], SKIN);
      g.rect(27, 33, 37, 40, SKIN);
      // ---- chest ----
      g.polygon([[23, 21], [41, 21], [40, 35], [24, 35]], SKIN);
      g.ellipse(32, 22, 11, 4.5, SKIN);
      // ---- arms, hidden at the top by the pylons ----
      g.polygon([[15, 25], [22, 25], [22, 45], [16, 46]], SKIN);
      g.polygon([[42, 25], [49, 25], [48, 46], [42, 45]], SKIN);
      g.rect(15, 45, 22, 50, SKIN);
      g.rect(42, 45, 49, 50, SKIN);
      // ---- neck ----
      g.rect(29, 16, 35, 24, SKIN);
      // ---- head: wide crown, narrow jaw ----
      g.polygon([[27, 6], [37, 6], [40, 11], [38, 18], [36, 21], [28, 21], [26, 18], [24, 11]], SKIN);
      // horn
      g.polygon([[31, 6], [33, 6], [32, 0]], SKIN);
      // one shading pass for the purple armour
      g.shade(SKIN, { lit: SKIN_L, dark: SKIN_D, deep: K });
      // dark joint bands
      g.rect(27, 33, 37, 35, SKIN_D);
      g.rect(18, 58, 31, 60, SKIN_D); g.rect(32, 58, 45, 60, SKIN_D);
      vline(g, 32, 22, 40, SKIN_D);
      // ---- orange shoulder pylons ----
      g.polygon([[9, 20], [22, 17], [23, 30], [8, 33]], EX);
      g.polygon([[42, 17], [55, 20], [56, 33], [41, 30]], EX);
      g.shade(EX, { lit: EX_L, dark: GOLD_D, deep: K });
      hline(g, 11, 21, 25, GOLD_D); hline(g, 43, 53, 25, GOLD_D);
      hline(g, 10, 20, 24, EX_L); hline(g, 44, 54, 24, EX_L);
      // ---- green armour ----
      // chest plates
      g.polygon([[24, 24], [31, 24], [31, 28], [25, 29]], ACC);
      g.polygon([[33, 24], [40, 24], [39, 29], [33, 28]], ACC);
      // waist belt
      g.rect(27, 37, 37, 39, ACC);
      // forearm cuffs
      g.rect(15, 39, 22, 42, ACC);
      g.rect(42, 39, 49, 42, ACC);
      // knee caps and shin stripes
      g.rect(24, 49, 30, 52, ACC);
      g.rect(34, 49, 40, 52, ACC);
      hline(g, 25, 29, 56, ACC); hline(g, 35, 39, 56, ACC);
      g.rect(29, 17, 35, 18, ACC);
      g.shade(ACC, { lit: ACC, dark: ACC_D, deep: ACC_D });
      // ---- head detail ----
      // black face inset
      g.rect(27, 8, 38, 16, K);
      // glowing angular eyes
      g.polygon([[28, 9], [32, 11], [31, 13], [28, 13]], GLOW);
      g.polygon([[37, 9], [33, 11], [34, 13], [37, 13]], GLOW);
      // white jaw and cheek guards
      g.rect(29, 14, 36, 17, W);
      g.rect(31, 17, 34, 19, W_D);
      g.rect(23, 10, 27, 16, W);
      g.rect(38, 10, 42, 16, W);
      g.rect(25, 12, 26, 15, K); g.rect(39, 12, 40, 15, K);
      g.shade(W, { lit: W, dark: W_D, deep: METAL_D });
      // ---- armour seams and highlights ----
      hline(g, 24, 40, 34, SKIN_D);
      hline(g, 23, 41, 44, SKIN_D);
      vline(g, 27, 42, 57, SKIN_D); vline(g, 37, 42, 57, SKIN_D);
      g.set(25, 22, SKIN_L); g.set(39, 30, SKIN_L); g.set(31, 1, SKIN_L);
      g.set(16, 47, SKIN_D); g.set(21, 47, SKIN_D);
      g.set(42, 47, SKIN_D); g.set(47, 47, SKIN_D);
      // finger seams on the hands
      for (const x of [17, 19, 21, 43, 45, 47]) vline(g, x, 47, 50, SKIN_D);
    },

    // Kurama: nine-tailed fox, orange fur, cream belly and muzzle, black eye
    // markings, gold eyes, tall ears.
    kurama(g) {
      const root = [28, 44];
      const tips = [[5, 44], [3, 35], [6, 26], [12, 17], [20, 10], [28, 5], [36, 4], [42, 9], [45, 16]];
      const cream = [];
      for (let t = 0; t < 9; t++) {
        const [tx, ty] = tips[t];
        const dx = tx - root[0], dy = ty - root[1];
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const bend = (t - 4) * 1.15;
        const cx = (root[0] + tx) / 2 + nx * bend;
        const cy = (root[1] + ty) / 2 + ny * bend;
        // dark seam so overlapping tails separate
        bez(g, root, [cx, cy], [tx, ty], 6.1, 2.4, SKIN_D, 20);
        // tail body, fat in the middle and tapered at the tip
        bez(g, root, [cx, cy], [tx, ty], 4.9, 1.5, SKIN, 20);
        // collect the frosted tip
        for (let f = 0.82; f <= 1.0001; f += 0.045) {
          const [x, y] = at(root, [cx, cy], [tx, ty], f);
          const r = (4.9 + (1.5 - 4.9) * f) * (1 - (f - 0.82) * 0.45) + 0.7;
          cream.push([x, y, r]);
        }
      }
      // ---- body, head, ears as one orange mass ----
      g.ellipse(26, 50, 13, 11, SKIN);
      g.ellipse(36, 46, 10, 10, SKIN);
      g.ellipse(32, 45, 11, 10, SKIN);
      // front legs
      g.rect(39, 49, 43, 59, SKIN); g.rect(45, 49, 49, 59, SKIN);
      g.ellipse(41, 60, 4.2, 2.2, SKIN); g.ellipse(47, 60, 4.2, 2.2, SKIN);
      // hind leg
      g.rect(22, 54, 27, 60, SKIN);
      g.ellipse(24, 61, 4.6, 2.2, SKIN);
      // head
      g.ellipse(44, 28, 10.5, 9.5, SKIN);
      // cheek tufts
      g.polygon([[35, 25], [31, 28], [35, 31]], SKIN);
      g.polygon([[36, 32], [32, 36], [38, 35]], SKIN);
      // ears
      g.polygon([[36, 22], [41, 19], [33, 4]], SKIN);
      g.polygon([[48, 19], [53, 22], [56, 3]], SKIN);
      g.shade(SKIN, { lit: SKIN_L, dark: SKIN_D, deep: K });
      // ---- cream belly, chest and muzzle ----
      g.ellipse(35, 51, 8, 7, EX2);
      g.ellipse(40, 44, 5.5, 6.5, EX2);
      g.ellipse(52, 33, 6.5, 4.6, EX2);
      for (const [x, y, r] of cream) g.ellipse(x, y, r, r * 0.94, EX2);
      g.shade(EX2, { lit: W, dark: W_D, deep: W_D });
      // dither the belly edge into the orange
      g.dither(29, 47, 41, 58, EX2, SKIN, 0.22, EX2);
      // ---- inner ears ----
      g.polygon([[37, 20], [40, 19], [35, 8]], K);
      g.polygon([[51, 19], [52, 20], [54, 8]], K);
      // ---- eyes: black mask, gold iris, slit pupil ----
      g.polygon([[40, 23], [49, 23], [48, 30], [44, 30], [40, 27]], K);
      g.rect(50, 25, 53, 29, K);
      g.ellipse(44.5, 26.5, 2.6, 2.2, GOLD);
      g.ellipse(51.5, 27, 2.2, 2, GOLD);
      vline(g, 44, 25, 28, K); vline(g, 51, 26, 29, K);
      g.set(43, 24, W); g.set(50, 25, W);
      // nose, mouth, whiskers
      g.rect(56, 31, 58, 32, K);
      g.set(56, 34, K); g.set(55, 35, K); g.set(57, 35, K); g.set(58, 34, K);
      for (const [y, dy] of [[29, -1], [32, 0], [35, 1]]) hline(g, 57, 63, y + dy, EX2);
      // forehead mark
      g.set(43, 19, K); g.set(44, 20, K); g.set(45, 19, K);
      // fur ticks and claws
      for (const [x, y] of [[18, 46], [17, 50], [20, 55], [44, 34], [46, 37]]) {
        g.set(x, y, SKIN_D); g.set(x + 1, y + 1, SKIN_D);
      }
      for (const x of [40, 42, 46, 48]) vline(g, x, 60, 61, SKIN_D);
      vline(g, 23, 61, 62, SKIN_D); vline(g, 25, 61, 62, SKIN_D);
      g.set(56, 31, W_D);
    },

    // Laputa robot: rust-brown barrel body, long thin limbs, tiny visored head,
    // moss patches and the little flower it tends.
    laputaRobot(g) {
      // feet
      g.ellipse(23, 61, 6, 2.6, STONE);
      g.ellipse(41, 61, 6, 2.6, STONE);
      // long thin legs with knee joints
      g.rect(22, 44, 26, 59, SKIN);
      g.rect(38, 44, 42, 59, SKIN);
      g.ellipse(24, 52, 3.2, 2.6, STONE);
      g.ellipse(40, 52, 3.2, 2.6, STONE);
      // very long arms, nearly reaching the ground
      g.rect(11, 27, 15, 45, SKIN);
      g.rect(9, 45, 13, 57, SKIN);
      g.rect(49, 27, 53, 45, SKIN);
      g.rect(51, 45, 55, 57, SKIN);
      // hips and barrel body
      g.ellipse(32, 44, 12, 5, SKIN);
      g.ellipse(32, 27, 14, 9, SKIN);
      g.rect(18, 27, 46, 42, SKIN);
      g.ellipse(32, 42, 14, 7, SKIN);
      // shoulder ball joints
      g.ellipse(13, 26, 4.6, 4.6, STONE);
      g.ellipse(51, 26, 4.6, 4.6, STONE);
      // neck and head
      g.rect(30, 19, 34, 27, STONE_D);
      g.ellipse(32, 15, 8, 7, SKIN);
      g.shade(SKIN, { lit: SKIN_L, dark: SKIN_D, deep: K });
      g.shade(STONE, { lit: STONE, dark: STONE_D, deep: K });
      // panel seams and rivets
      hline(g, 19, 45, 31, SKIN_D);
      hline(g, 19, 45, 37, SKIN_D);
      vline(g, 32, 27, 42, SKIN_D);
      for (let x = 20; x <= 44; x += 4) { g.set(x, 34, STONE_D); g.set(x, 40, STONE_D); }
      hline(g, 22, 26, 47, STONE_D); hline(g, 38, 42, 47, STONE_D);
      // dark visor band with two glowing eyes
      g.rect(25, 11, 39, 19, K);
      g.rect(27, 13, 31, 16, GLOW);
      g.rect(33, 13, 37, 16, GLOW);
      g.set(28, 13, W); g.set(34, 13, W);
      g.rect(24, 10, 40, 11, STONE_D);
      // claw fingers
      for (const sx of [-1, 1]) {
        const x0 = sx < 0 ? 11 : 52;
        for (const dx of [-2, 0, 2]) line(g, x0, 57, x0 + dx, 61, K);
        g.ellipse(x0, 57, 2.4, 1.8, STONE_D);
      }
      // moss clusters
      for (const [x, y, w, h] of [[19, 26, 4, 2], [42, 28, 3, 2], [17, 41, 4, 2], [44, 42, 3, 2], [27, 44, 4, 2], [22, 55, 2, 2], [37, 20, 3, 2]]) {
        g.rect(x, y, x + w, y + h, MOSS);
        g.set(x, y, STONE_D);
      }
      g.ellipse(38, 12, 2.4, 1.6, MOSS);
      g.set(39, 10, MARK); g.set(40, 10, MARK); g.set(39, 9, W);
      // the flower it tends, by the right hand
      vline(g, 58, 52, 60, MOSS);
      line(g, 58, 55, 60, 53, MOSS);
      g.ellipse(58, 50, 2.8, 2.4, MARK);
      g.ellipse(58, 50, 1.1, 1, GOLD);
      g.set(56, 48, MARK); g.set(60, 48, MARK);
    },

    // Totoro: grey forest spirit, cream chevron belly, pointed ears, wide grin,
    // whiskers, leaf on its head.
    totoro(g) {
      // ears, kept clear of the top edge so the outline can close
      g.polygon([[25, 17], [29, 14], [27, 3], [24, 7]], SKIN);
      g.polygon([[37, 14], [41, 17], [42, 3], [39, 7]], SKIN);
      // pear-shaped body
      for (let y = 11; y <= 61; y++) {
        const t = (y - 11) / 50;
        const half = 16 + t * 11;
        for (let x = Math.round(33 - half); x <= Math.round(33 + half); x++) g.set(x, y, SKIN);
      }
      // arms and feet
      g.ellipse(9, 41, 5, 11, SKIN); g.ellipse(57, 41, 5, 11, SKIN);
      g.ellipse(21, 60, 8, 3, SKIN); g.ellipse(45, 60, 8, 3, SKIN);
      g.shade(SKIN, { lit: SKIN_L, dark: SKIN_D, deep: SKIN_D });
      // cream belly with chevrons
      g.ellipse(33, 46, 17, 14, EX2);
      for (const [cx, cy] of [[24, 43], [30, 40], [36, 40], [42, 43], [26, 48], [32, 46], [38, 48], [30, 53], [36, 53]]) {
        g.set(cx - 1, cy, SKIN); g.set(cx, cy - 1, SKIN); g.set(cx + 1, cy, SKIN);
      }
      g.shade(EX2, { lit: W, dark: W_D, deep: W_D });
      // eyes
      g.ellipse(24, 24, 4, 5, W); g.ellipse(42, 24, 4, 5, W);
      g.rect(24, 24, 26, 27, K); g.rect(41, 24, 43, 27, K);
      g.set(24, 24, W); g.set(41, 24, W);
      g.set(25, 26, W); g.set(42, 26, W);
      // nose and grin
      g.ellipse(33, 25, 2.6, 1.8, K);
      for (let x = 24; x <= 42; x++) {
        const y = 29 + Math.round(Math.sin(((x - 24) / 18) * Math.PI) * 3);
        g.set(x, y, K);
      }
      for (let x = 27; x <= 39; x += 3) g.set(x, 31, W);
      // whiskers
      for (const [y, dy] of [[23, -1], [26, 0], [29, 1]]) {
        hline(g, 12, 19, y + dy, SKIN_D);
        hline(g, 47, 54, y + dy, SKIN_D);
      }
      // fur ticks
      for (const [x, y] of [[20, 18], [46, 18], [18, 30], [48, 30], [22, 12], [44, 12]]) {
        g.set(x, y, SKIN_D); g.set(x + 1, y + 1, SKIN_D);
      }
      // leaf on the crown
      g.polygon([[31, 5], [38, 2], [44, 4], [39, 7]], MOSS);
      line(g, 33, 5, 31, 14, MOSS);
      g.set(35, 4, STONE_D); g.set(40, 3, STONE_D);
    },
  };
}
