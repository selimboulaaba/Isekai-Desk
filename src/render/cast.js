// The cast on the v2 chibi skeleton (see chibi.js for the anatomy and spec fields).
// One entry per theme "design". Colour slots follow the theme sprite: outfit/accent/pants
// are recoloured by variants; hair, skin, eyes, extra, extra2, mark, metal, gold, wood stay fixed.
//
// Landmarks (64x64): headband y 12..15 · near eye 39..44 / far eye 29..32 (y 19..27)
// torso x 22..43, y 37..49 · belt y 47..48 · far hand (20,51) · near hand (45,51), or (49,45) when pose:'hold'
// legs y 49..58 · feet y 58..61 · things on the back live at x 4..22

export function castSpecs(k) {
  const {
    W, K, SKIN, SKIN_D, SKIN_L, HAIR, HAIR_D, HAIR_L, OUT, OUT_D, OUT_L, ACC, ACC_D, PANTS, PANTS_D, SHOES,
    MARK, MARK_D, METAL, METAL_D, EX, EX_L, EX2, GOLD, GOLD_D, WOOD, WOOD_D, GLOW, BLUSH, line, hline, vline,
  } = k;

  // ---------- shared props ----------
  const leafBand = (g, { y = 12, cloth = EX, plate = 36 } = {}) => {
    g.rect(18, y, 48, y + 3, cloth);
    g.rect(plate, y, plate + 9, y + 3, METAL); hline(g, plate, plate + 9, y + 3, METAL_D);
    for (const [dx, dy] of [[3, 1], [4, 1], [5, 1], [6, 2], [3, 2], [5, 2]]) g.set(plate + dx, y + dy, K);
  };
  const whiskers = (g) => { for (const y of [27, 29]) { hline(g, 44, 47, y, SKIN_D); hline(g, 29, 31, y, SKIN_D); } };
  const blade = (g, x0, y0, x1, y1, v = METAL, hilt = K, guard = GOLD) => {
    line(g, x0, y0, x1, y1, v, 2);
    const n = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / n, uy = (y1 - y0) / n;
    line(g, Math.round(x0 - ux * 5), Math.round(y0 - uy * 5), x0, y0, hilt, 2);
    g.rect(x0 - 1, y0 - 1, x0 + 1, y0 + 1, guard);
  };
  const muzzleMask = (g, v) => { for (let y = 26; y <= 35; y++) for (let x = 25; x <= 49; x++) { const p = g.get(x, y); if (p === SKIN || p === SKIN_D || p === SKIN_L || p === MARK_D || p === BLUSH) g.set(x, y, v); } };
  const coverNearEye = (g, v) => g.rect(38, 17, 46, 27, v);
  const dogEars = (g) => { g.polygon([[21, 9], [28, 8], [23, -1]], HAIR); g.polygon([[37, 7], [44, 9], [43, -1]], HAIR); g.set(24, 5, BLUSH); g.set(41, 4, BLUSH); };
  // Survey Corps: short tan jacket, harness, ODM gear on the hips
  const surveyBack = (g) => { g.rect(10, 45, 19, 50, METAL); hline(g, 10, 19, 45, W); g.rect(9, 51, 19, 54, METAL_D); };
  const surveyOver = (g) => {
    line(g, 26, 49, 29, 57, K); line(g, 37, 49, 35, 57, K); hline(g, 23, 42, 46, K); line(g, 27, 39, 30, 46, K); line(g, 38, 39, 35, 46, K);
    g.rect(41, 47, 45, 50, METAL_D);
    g.rect(41, 41, 43, 43, W); g.set(42, 42, EX);                                        // wings of freedom patch
  };
  const SURVEY = { top: 'jacket', under: W, sleeve: 'long', bottom: 'pants', shoes: 'boots', back: surveyBack };
  const pokeBall = (g, x, y) => { g.ellipse(x, y, 3, 3, W); g.rect(x - 3, y - 3, x + 3, y - 1, MARK); hline(g, x - 3, x + 3, y, K); g.set(x, y, W); };
  const monkDots = (g) => { for (const [x, y] of [[29, 10], [33, 9], [37, 10]]) g.set(x, y, SKIN_D); };

  return {
    // ================= Naruto =================
    naruto: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[18, 14, 9, 10, 6], [21, 9, 15, 1, 6], [27, 6, 25, -2, 6], [34, 5, 35, -3, 6], [40, 7, 45, 0, 6], [46, 11, 53, 7, 5]] },
      mouth: 'grin', top: 'zip', collar: EX, bottom: 'pants', shoes: 'sandals',
      coat: { color: W, len: 'long' },
      over(g) {
        whiskers(g); leafBand(g);
        g.rect(29, 37, 35, 39, EX);
        for (let x = 20; x <= 46; x++) { if (x > 28 && x < 37) continue; const h = 2 + ((x * 7) % 4); for (let y = 58 - h; y <= 58; y++) if (g.get(x, y) === W) g.set(x, y, MARK); }
      },
    },
    sakuraHaruno: {
      female: true, hair: { bangs: 'parted', back: 'bob' },
      top: 'zip', collar: OUT_D, sleeve: 'none', bottom: 'skirt', bottomColor: EX2, shoes: 'sandals',
      over(g) {
        leafBand(g, { y: 8, plate: 31 });
        g.ellipse(25, 43, 2.3, 2.3, W); g.ellipse(25, 43, 1, 1, OUT);
        g.rect(19, 46, 22, 49, K); g.rect(42, 46, 45, 49, K);
      },
    },
    rockLee: {
      hair: { bangs: 'even', back: 'nape', sideLock: false, hairline: 15 },
      mouth: 'grin', top: 'zip', collar: OUT_D, bottom: 'pants', bottomColor: OUT, shoes: 'sandals', belt: MARK, buckle: METAL, gloves: W,
      over(g) {
        g.rect(38, 15, 45, 17, K); g.rect(29, 16, 33, 18, K);                                 // the famous brows
        g.rect(40, 20, 43, 25, W); g.rect(41, 21, 42, 24, K); g.rect(30, 21, 32, 25, W); g.rect(31, 22, 31, 24, K);
        for (let y = 53; y <= 57; y++) { hline(g, 25, 31, y, ACC); hline(g, 32, 38, y, ACC); }
        for (let x = 24; x <= 42; x += 3) g.set(x, 10, HAIR_L);
      },
    },
    kakashi: {
      hair: { bangs: 'swept', back: 'nape', spikes: [[20, 12, 8, 4, 7], [25, 7, 15, -1, 7], [31, 5, 24, -3, 7], [37, 6, 33, -2, 6], [43, 9, 42, 1, 5]] },
      eyes: 'open', top: 'zip', collar: OUT, bottom: 'pants', shoes: 'sandals', pose: 'hold',
      over(g) {
        muzzleMask(g, OUT); g.set(44, 26, OUT_D);
        for (let x = 18; x <= 48; x++) { const y = 12 + Math.round((x - 18) * 0.25); g.rect(x, y, x, y + 3, EX); }
        g.rect(38, 17, 46, 23, METAL); hline(g, 38, 46, 23, METAL_D); g.set(41, 19, K); g.set(42, 19, K); g.set(43, 20, K);
        g.rect(23, 39, 42, 48, ACC); g.rect(25, 41, 29, 45, ACC_D); g.rect(36, 41, 40, 45, ACC_D); vline(g, 32, 39, 48, ACC_D);
        g.rect(47, 40, 53, 48, GOLD); g.rect(49, 42, 51, 46, MARK);                         // Icha Icha book
      },
    },
    rookieNinja: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[22, 9, 16, 3, 6], [30, 6, 29, 0, 6], [40, 7, 44, 2, 5]] },
      top: 'zip', collar: OUT_D, bottom: 'pants', shoes: 'sandals',
      back: (g) => g.rect(14, 46, 19, 51, EX),
      over(g) { leafBand(g); for (let y = 54; y <= 57; y++) { hline(g, 26, 30, y, W); hline(g, 33, 37, y, W); } },
    },

    // ================= One Piece =================
    luffy: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[20, 12, 15, 9, 5], [24, 8, 21, 3, 5], [44, 10, 48, 6, 4]] },
      mouth: 'grin', top: 'open', sleeve: 'short', bottom: 'shorts', shoes: 'sandals', belt: ACC,
      over(g) {
        hline(g, 43, 46, 28, MARK_D); g.set(44, 29, MARK_D);
        line(g, 30, 39, 35, 45, MARK_D); line(g, 35, 39, 30, 45, MARK_D);
        hline(g, 26, 30, 53, W); hline(g, 33, 37, 53, W);
        g.ellipse(32, 11, 20, 3.2, WOOD); g.ellipse(32, 10, 19, 2.6, EX2); g.ellipse(32, 6, 11, 5.5, EX2);
        g.rect(22, 7, 42, 9, MARK);
        for (let x = 15; x <= 49; x += 3) g.set(x, 11, WOOD);
        for (let x = 24; x <= 40; x += 3) g.set(x, 3, WOOD);
      },
    },
    zoro: {
      hair: { bangs: 'even', back: 'nape', hairline: 12, spikes: [[24, 8, 22, 4, 6], [34, 6, 35, 2, 6]] },
      eyes: 'stern', mouth: 'flat', top: 'collar', topColor: OUT, collar: OUT, bottom: 'pants', shoes: 'boots',
      back(g) { blade(g, 22, 47, 6, 60, W, W); blade(g, 22, 49, 8, 62, MARK, MARK); blade(g, 23, 51, 11, 63, K, K); },
      over(g) {
        g.rect(23, 44, 42, 49, ACC); for (let x = 24; x <= 41; x += 3) g.set(x, 46, ACC_D);
        g.rect(41, 40, 44, 42, K);
        for (const y of [24, 26, 28]) g.set(21, y, GOLD);
        vline(g, 42, 15, 27, MARK_D); g.rect(39, 22, 44, 22, K);                            // scar, eye shut
      },
    },
    nami: {
      female: true, hair: { bangs: 'side', back: 'long', len: 54 },
      top: 'tube', sleeve: 'none', bottom: 'pants', shoes: 'shoes',
      over(g) {
        for (let y = 41; y <= 46; y += 2) hline(g, 24, 41, y, W);
        g.set(23, 41, EX); g.set(24, 42, EX); g.set(23, 43, EX);
        g.ellipse(46, 48, 1.8, 1.8, GOLD); g.set(46, 48, W);
        for (let y = 22; y <= 58; y++) { const v = (y >> 2) % 2 ? ACC : W; g.set(52, y, v); g.set(53, y, v); }
        g.ellipse(52.5, 21, 2, 2, ACC);
      },
    },
    usopp: {
      hair: { bangs: 'none', back: 'bob' },
      mouth: 'grin', top: 'shirt', sleeve: 'none', bottom: 'pants', shoes: 'boots', belt: WOOD, pose: 'hold',
      over(g) {
        for (const [x, y] of [[18, 10], [23, 6], [29, 4], [35, 4], [41, 6], [46, 10], [16, 18], [17, 26], [48, 18]]) { g.ellipse(x, y, 3.5, 3.2, HAIR); g.set(x - 1, y - 1, HAIR_L); }
        g.rect(20, 11, 46, 14, EX2);
        g.rect(26, 7, 33, 12, K); g.rect(35, 7, 42, 12, K); g.rect(27, 8, 32, 11, GOLD); g.rect(36, 8, 41, 11, GOLD);
        g.rect(45, 24, 56, 26, SKIN); hline(g, 45, 56, 26, SKIN_D); g.set(56, 24, SKIN_D);   // the long nose
        vline(g, 50, 40, 52, WOOD); line(g, 47, 34, 50, 40, WOOD, 2); line(g, 54, 34, 50, 40, WOOD, 2); hline(g, 47, 54, 34, K);
        line(g, 20, 41, 42, 48, EX2); g.rect(14, 47, 20, 53, EX2);
      },
    },
    rookiePirate: {
      hair: { bangs: 'spiky', back: 'nape' },
      mouth: 'grin', top: 'shirt', topColor: W, sleeve: 'short', bottom: 'shorts', shoes: 'sandals', belt: ACC, pose: 'hold',
      over(g) {
        for (let y = 39; y <= 46; y += 3) for (let x = 22; x <= 43; x++) if (g.get(x, y) === W || g.get(x, y) === k.W_D) g.set(x, y, OUT);
        g.rect(18, 8, 47, 13, EX); g.polygon([[14, 14], [19, 10], [19, 18]], EX); for (let x = 20; x <= 46; x += 4) g.set(x, 10, W);
        blade(g, 50, 44, 60, 30, METAL, K, GOLD);
      },
    },

    // ================= Dragon Ball =================
    gokuSSJ: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[17, 14, 4, 6, 7], [20, 9, 10, -2, 7], [26, 6, 21, -6, 7], [33, 5, 33, -7, 7], [40, 6, 46, -5, 7], [46, 10, 56, 2, 6], [21, 20, 8, 22, 5]] },
      eyes: 'stern', mouth: 'flat', top: 'gi', under: EX2, sleeve: 'none', bottom: 'pants', bottomColor: OUT, shoes: 'boots', shoeColor: EX2, belt: EX2,
      over(g) {
        g.rect(18, 47, 22, 50, EX2); g.rect(42, 47, 46, 50, EX2);
        hline(g, 25, 31, 56, MARK); hline(g, 32, 38, 56, MARK);
        g.ellipse(39, 43, 2.6, 2.6, W); g.rect(38, 42, 40, 44, K); g.set(39, 43, W);
        for (const [x, y] of [[6, 40], [58, 30], [8, 14], [56, 54]]) { g.set(x, y, GLOW); g.set(x - 1, y, GLOW); g.set(x + 1, y, GLOW); g.set(x, y - 1, GLOW); g.set(x, y + 1, GLOW); }
      },
    },
    rookieTurtle: {
      eyes: 'stern', mouth: 'flat', ear: true, top: 'gi', under: EX2, sleeve: 'none', bottom: 'pants', bottomColor: OUT, shoes: 'boots', shoeColor: EX2, belt: EX2,
      over(g) { monkDots(g); g.ellipse(39, 43, 2.6, 2.6, W); g.rect(38, 42, 40, 44, K); g.set(39, 43, W); g.rect(18, 47, 22, 50, EX2); g.rect(42, 47, 46, 50, EX2); },
    },

    // ================= Pokémon =================
    ash: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[18, 16, 10, 14, 5], [20, 21, 12, 24, 4]] },
      mouth: 'grin', top: 'jacket', under: K, sleeve: 'short', bottom: 'pants', shoes: 'shoes', gloves: ACC,
      over(g) {
        g.ellipse(32, 10, 16, 6, W); g.rect(18, 11, 47, 13, MARK_D);
        for (let y = 4; y <= 12; y++) for (let x = 35; x <= 48; x++) if (g.get(x, y) === W) g.set(x, y, MARK);
        g.polygon([[42, 12], [56, 12], [55, 15], [42, 15]], MARK);
        g.rect(27, 7, 31, 10, ACC); g.set(28, 8, W); g.set(29, 8, W);
        g.set(43, 28, MARK); g.set(44, 28, MARK); g.set(43, 29, MARK); g.set(44, 30, MARK);
        // Pikachu on the shoulder
        const px = 12, py = 30;
        g.ellipse(px + 3, py + 8, 6, 6, GOLD); g.ellipse(px + 5, py + 1, 5.5, 5, GOLD);
        g.polygon([[px + 1, py - 2], [px + 4, py - 2], [px - 2, py - 11]], GOLD); g.polygon([[px + 6, py - 3], [px + 9, py - 2], [px + 11, py - 11]], GOLD);
        g.rect(px - 2, py - 11, px - 1, py - 8, K); g.rect(px + 10, py - 11, px + 11, py - 9, K);
        g.set(px + 4, py, K); g.set(px + 8, py, K); g.ellipse(px + 8, py + 3, 1.3, 1, MARK); g.ellipse(px + 2, py + 3, 1.1, 1, MARK);
        g.polygon([[px - 3, py + 10], [px - 9, py + 4], [px - 6, py + 2], [px - 11, py - 4], [px - 4, py - 2], [px - 6, py + 2], [px - 1, py + 7]], GOLD);
      },
    },
    rookieTrainer: {
      hair: { bangs: 'side', back: 'nape' },
      mouth: 'grin', top: 'shirt', topColor: ACC, sleeve: 'short', bottom: 'shorts', shoes: 'shoes',
      back: (g) => { g.rect(11, 38, 20, 52, EX); g.rect(12, 41, 19, 42, k.W_D); },
      over(g) { g.ellipse(32, 10, 16, 6, OUT); g.rect(18, 11, 47, 13, OUT_D); g.polygon([[42, 12], [55, 12], [54, 15], [42, 15]], OUT_D); g.ellipse(33, 6, 2, 1.5, W); pokeBall(g, 46, 53); },
    },

    // ================= My Hero Academia =================
    deku: {
      hair: { bangs: 'spiky', back: 'bob', spikes: [[20, 10, 14, 6, 6], [27, 6, 24, 1, 6], [35, 5, 37, 0, 6], [42, 8, 47, 4, 5]] },
      eyes: 'stern', mouth: 'flat', top: 'zip', collar: W, bottom: 'pants', bottomColor: OUT, shoes: 'boots', shoeColor: EX, gloves: W,
      over(g) {
        for (const [x, y] of [[41, 28], [43, 29], [31, 28]]) g.set(x, y, SKIN_D);
        hline(g, 23, 42, 44, K); vline(g, 32, 37, 49, OUT_D); g.rect(23, 46, 42, 48, ACC);
        hline(g, 24, 31, 61, W); hline(g, 32, 41, 61, W);
        line(g, 50, 44, 55, 39, GLOW); line(g, 55, 39, 53, 35, GLOW); line(g, 14, 52, 9, 47, GLOW);
      },
    },
    ochaco: {
      female: true, blush: true, hair: { bangs: 'side', back: 'bob', sideLen: 32 },
      mouth: 'open', top: 'shirt', topColor: ACC, bottom: 'pants', bottomColor: ACC, shoes: 'boots', shoeColor: W,
      over(g) {
        g.polygon([[26, 37], [39, 37], [37, 46], [28, 46]], OUT);
        g.ellipse(20.5, 49, 3, 2.4, W); g.ellipse(44.5, 48, 3, 2.4, W);
        g.rect(16, 8, 48, 10, OUT); g.rect(22, 5, 42, 8, K); g.rect(26, 6, 38, 7, GLOW);    // visor up on the head
        g.rect(54, 10, 58, 13, METAL_D); g.rect(5, 20, 8, 22, METAL_D);
      },
    },
    rookieUA: {
      hair: { bangs: 'side', back: 'nape', spikes: [[24, 8, 20, 3, 6]] },
      eyes: 'stern', mouth: 'flat', top: 'suit', tie: MARK, bottom: 'pants', shoes: 'shoes',
      over(g) { vline(g, 28, 38, 49, OUT_D); vline(g, 37, 38, 49, OUT_D); g.rect(25, 42, 26, 43, GOLD); },
    },

    // ================= Demon Slayer =================
    tanjiro: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[22, 9, 16, 4, 6], [31, 6, 30, 1, 6], [40, 7, 44, 3, 5]] },
      eyes: 'stern', mouth: 'flat', top: 'collar', topColor: PANTS, collar: PANTS, bottom: 'pants', shoes: 'sandals', belt: W,
      haori: { check: [OUT, EX], len: 56, sleeves: true },
      back(g) { g.rect(5, 26, 17, 50, WOOD); hline(g, 5, 17, 26, EX2); hline(g, 5, 17, 38, EX2); hline(g, 5, 17, 50, WOOD_D); vline(g, 11, 26, 50, WOOD_D); },
      over(g) {
        g.rect(35, 11, 38, 13, MARK); g.set(36, 10, MARK);
        g.rect(19, 27, 21, 31, W); g.rect(19, 28, 21, 30, MARK);
        for (let y = 56; y <= 58; y++) { hline(g, 26, 30, y, W); hline(g, 33, 37, y, W); }
        blade(g, 48, 55, 58, 38, K, MARK, GOLD);
      },
    },
    nezuko: {
      female: true, hair: { bangs: 'side', back: 'long', len: 56 },
      eyes: 'open', mouth: 'none', top: 'kimono', sleeve: 'wide', collar: OUT_L, bottom: 'dress', shoes: 'sandals', belt: EX2,
      haori: { color: EX, len: 52 },
      over(g) {
        for (let y = 48; y <= 56; y++) for (const x of [12, 13, 14, 50, 51, 52]) if (g.get(x, y) === HAIR || g.get(x, y) === HAIR_D) g.set(x, y, EX2);
        g.rect(15, 9, 21, 13, MARK); g.set(18, 11, MARK_D);
        g.rect(27, 29, 49, 32, WOOD); hline(g, 27, 49, 29, GOLD); g.rect(21, 28, 25, 30, MARK);
        for (let y = 50; y <= 58; y += 3) for (let x = 24; x <= 42; x += 4) if (g.get(x, y) === OUT) g.set(x, y, OUT_L);
      },
    },
    rookieSlayer: {
      hair: { bangs: 'side', back: 'ponytail' },
      eyes: 'stern', mouth: 'flat', top: 'collar', topColor: PANTS, collar: PANTS, bottom: 'pants', shoes: 'sandals', belt: W,
      haori: { color: OUT, len: 56, sleeves: true },
      over(g) { for (let x = 19; x <= 47; x += 3) if (g.get(x, 56) === OUT) g.set(x, 56, ACC); blade(g, 20, 48, 8, 56, K, K, GOLD); },
    },

    // ================= Attack on Titan =================
    erenYeager: {
      ...SURVEY, hair: { bangs: 'side', back: 'nape', spikes: [[22, 9, 17, 5, 5]] },
      eyes: 'stern', mouth: 'flat', cape: { color: EX, len: 58 }, pose: 'hold',
      over(g) { surveyOver(g); blade(g, 50, 46, 60, 30); },
    },
    mikasa: {
      ...SURVEY, female: true, hair: { bangs: 'even', back: 'bob' },
      eyes: 'open', mouth: 'flat', blush: false, scarf: MARK, pose: 'hold',
      over(g) { surveyOver(g); blade(g, 50, 46, 60, 32); blade(g, 20, 52, 9, 41); },
    },
    levi: {
      ...SURVEY, hair: { bangs: 'parted', back: 'none', sideLock: false },
      eyes: 'stern', mouth: 'flat', cape: { color: EX, len: 58 },
      over(g) {
        surveyOver(g);
        for (let y = 22; y <= 30; y++) for (let x = 15; x <= 24; x++) if (g.get(x, y) === HAIR || g.get(x, y) === HAIR_L) g.set(x, y, HAIR_D);   // shaved undercut
        g.rect(29, 34, 36, 41, W); g.rect(30, 41, 35, 43, W);                                // cravat
        blade(g, 46, 53, 59, 57); blade(g, 20, 53, 7, 58);
      },
    },
    rookieCadet: {
      ...SURVEY, hair: { bangs: 'side', back: 'nape' }, eyes: 'stern', mouth: 'flat',
      over(g) { surveyOver(g); g.rect(41, 41, 43, 43, OUT_D); g.set(41, 41, W); g.set(43, 43, W); },
    },

    // ================= Bleach / FMA / HxH =================
    ichigo: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[18, 13, 8, 8, 6], [22, 8, 15, 0, 6], [29, 5, 27, -3, 6], [36, 5, 39, -2, 6], [43, 8, 50, 3, 5]] },
      eyes: 'stern', mouth: 'frown', top: 'kimono', sleeve: 'wide', collar: W, bottom: 'hakama', shoes: 'sandals', belt: W,
      back(g) {
        g.polygon([[4, 62], [10, 62], [17, 18], [9, 20]], METAL); g.polygon([[9, 20], [11, 20], [6, 62], [4, 62]], METAL_D);
        g.rect(15, 10, 19, 19, W); for (let y = 10; y <= 18; y += 2) hline(g, 15, 19, y, K);
      },
    },
    edwardElric: {
      hair: { bangs: 'parted', back: 'braid', spikes: [[33, 6, 37, -3, 3]] },
      eyes: 'stern', mouth: 'grin', top: 'shirt', topColor: EX, sleeve: 'long', bottom: 'pants', bottomColor: EX, shoes: 'boots',
      coat: { color: OUT, len: 'long', hood: true },
      over(g) {
        vline(g, 24, 44, 54, K); hline(g, 22, 26, 47, K); g.set(23, 43, K); g.set(25, 43, K);      // Flamel cross
        for (let y = 39; y <= 50; y++) hline(g, 42, 46, y, METAL); g.ellipse(45, 51, 2.4, 2.3, METAL); hline(g, 42, 46, 44, METAL_D);
        line(g, 49, 53, 55, 47, GLOW); line(g, 55, 47, 53, 43, GLOW); line(g, 53, 43, 59, 39, GLOW);
      },
    },
    winry: {
      female: true, hair: { bangs: 'side', back: 'ponytail' },
      mouth: 'grin', top: 'tube', topColor: K, sleeve: 'none', bottom: 'pants', bottomColor: OUT, shoes: 'boots', pose: 'hold',
      over(g) {
        g.rect(18, 7, 46, 11, EX); g.polygon([[13, 11], [18, 8], [18, 15]], EX);
        g.rect(21, 46, 44, 49, OUT_D); g.rect(17, 48, 23, 53, OUT_D);                         // sleeves tied round the waist
        g.rect(50, 30, 52, 47, METAL); g.rect(48, 26, 54, 30, METAL); g.rect(50, 26, 52, 28, 0);
      },
    },
    gon: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[19, 10, 13, -1, 6], [25, 6, 22, -5, 6], [31, 5, 31, -6, 6], [37, 5, 40, -5, 6], [43, 8, 49, -1, 5]] },
      mouth: 'grin', top: 'jacket', under: W, sleeve: 'short', bottom: 'shorts', bottomColor: OUT, shoes: 'boots', shoeColor: EX2, pose: 'hold',
      over(g) { for (const [x, y] of [[13, -1], [22, -5], [31, -6], [40, -5]]) g.set(x, y + 2, HAIR_L); line(g, 49, 47, 61, 4, WOOD, 2); line(g, 61, 4, 62, 30, W); g.rect(61, 30, 63, 32, MARK); },
    },

    // ================= Sailor Moon =================
    usagi: {
      female: true, hair: { bangs: 'parted', back: 'twintails' },
      mouth: 'smile', top: 'sailor', topColor: W, collar: ACC, bow: MARK, sleeve: 'short', bottom: 'skirt', bottomColor: ACC, shoes: 'boots', shoeColor: MARK, pose: 'hold',
      over(g) {
        g.ellipse(18, 9, 5, 5, HAIR); g.ellipse(47, 9, 5, 5, HAIR); g.set(17, 7, HAIR_L); g.set(46, 7, HAIR_L);
        hline(g, 24, 44, 13, GOLD); g.rect(32, 11, 35, 14, GOLD); g.rect(33, 12, 34, 13, MARK);
        vline(g, 52, 32, 52, W); vline(g, 53, 32, 52, W);
        g.ellipse(53, 28, 4, 4, GOLD); g.ellipse(54.5, 27, 3, 3, 0); g.set(53, 31, MARK);
      },
    },
    reiHino: {
      female: true, hair: { bangs: 'parted', back: 'hime', len: 56 },
      eyes: 'open', mouth: 'smile', top: 'kimono', topColor: W, collar: MARK, sleeve: 'wide', bottom: 'hakama', bottomColor: OUT, shoes: 'sandals',
      over(g) {
        g.rect(51, 34, 56, 46, W); hline(g, 52, 55, 37, MARK); vline(g, 53, 39, 44, MARK); hline(g, 52, 55, 42, MARK);
        for (const [x, y] of [[6, 30], [9, 18], [58, 56]]) { g.ellipse(x, y, 2, 3, MARK); g.set(x, y - 3, EX2); }
      },
    },

    // ================= Ghibli / magical girls / Konosuba =================
    kiki: {
      female: true, hair: { bangs: 'even', back: 'bob' },
      mouth: 'grin', top: 'shirt', sleeve: 'long', bottom: 'dress', shoes: 'shoes', shoeColor: ACC,
      back(g) { line(g, 4, 52, 60, 52, WOOD, 2); for (let i = 0; i < 6; i++) line(g, 0, 48 + i * 2, 6, 52, GOLD); },
      over(g) {
        g.polygon([[30, 4], [20, 0], [20, 9]], ACC); g.polygon([[35, 4], [45, 0], [45, 9]], ACC); g.rect(30, 2, 35, 6, ACC_D);
        g.ellipse(55, 47, 4, 3, K); g.ellipse(58, 43, 3, 3, K);                                 // Jiji
        g.polygon([[56, 41], [57, 37], [58, 41]], K); g.polygon([[59, 41], [60, 37], [61, 41]], K);
        g.set(59, 43, W); g.set(60, 43, W); line(g, 51, 47, 49, 41, K);
      },
    },
    megumin: {
      female: true, hair: { bangs: 'even', back: 'bob' },
      eyes: 'open', mouth: 'grin', top: 'shirt', sleeve: 'long', bottom: 'dress', shoes: 'boots', shoeColor: K,
      cape: { color: EX, len: 60 }, pose: 'hold',
      over(g) {
        g.polygon([[29, -2], [18, 9], [44, 9]], EX); g.polygon([[29, -2], [36, 0], [38, 4], [33, 2]], EX);
        g.ellipse(32, 10, 22, 3, EX); g.rect(20, 6, 43, 8, MARK); g.rect(31, 6, 33, 8, GOLD);
        g.rect(38, 18, 46, 26, K); line(g, 20, 15, 38, 19, K);                                // eyepatch
        vline(g, 51, 14, 61, WOOD); vline(g, 52, 14, 61, WOOD);
        g.polygon([[50, 14], [55, 6], [57, 10], [53, 15]], WOOD); g.ellipse(55, 9, 2.4, 2.4, MARK);
      },
    },
    rem: {
      female: true, hair: { bangs: 'cover', back: 'bob' },
      mouth: 'smile', top: 'suit', tie: ACC, sleeve: 'long', bottom: 'dress', shoes: 'shoes', shoeColor: K, pose: 'hold',
      over(g) {
        g.rect(19, 6, 45, 9, W); for (let x = 19; x <= 45; x += 3) g.set(x, 5, W); g.ellipse(47, 11, 2.4, 2.4, W); g.set(47, 11, ACC);
        g.polygon([[27, 44], [38, 44], [41, 58], [24, 58]], W); for (let x = 25; x <= 40; x += 3) g.set(x, 58, k.W_D);
        line(g, 49, 47, 52, 36, K); for (let i = 0; i < 4; i++) g.set(52 + i, 33 - i * 2, METAL_D);
        g.ellipse(58, 25, 4.5, 4.5, METAL);
        for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0], [4, -4], [4, 4], [-4, 4], [-4, -4]]) g.set(58 + dx, 25 + dy, METAL_D);
      },
    },
    emilia: {
      female: true, hair: { bangs: 'side', back: 'long', len: 58 },
      eyes: 'open', mouth: 'smile', top: 'shirt', topColor: W, sleeve: 'long', bottom: 'dress', bottomColor: OUT, shoes: 'boots', shoeColor: W,
      over(g) {
        g.polygon([[45, 21], [53, 18], [47, 27]], SKIN);                                       // half-elf ear
        g.ellipse(21, 12, 3, 3, W); g.set(21, 12, GOLD); g.ellipse(18, 15, 2, 2, ACC);
        g.rect(28, 37, 37, 40, ACC); for (let x = 20; x <= 46; x += 4) g.set(x, 59, ACC);
        g.ellipse(56, 24, 4, 3.5, METAL); g.polygon([[52, 22], [53, 18], [55, 21]], METAL); g.polygon([[57, 21], [59, 18], [60, 22]], METAL);
        g.set(55, 24, K); g.set(58, 24, K); g.set(56, 26, MARK);
      },
    },

    // ================= Fairy Tail / Inuyasha =================
    natsu: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[18, 13, 8, 9, 6], [22, 8, 15, 0, 6], [29, 5, 27, -3, 6], [36, 5, 39, -2, 6], [43, 8, 51, 4, 5]] },
      mouth: 'fang', top: 'vest', sleeve: 'none', bottom: 'knee', shoes: 'sandals', scarf: W, belt: K,
      over(g) {
        vline(g, 28, 38, 48, GOLD); vline(g, 37, 38, 48, GOLD);
        for (let y = 34; y <= 49; y += 2) for (let x = 20; x <= 42; x += 3) if (g.get(x, y) === W) g.set(x, y, k.W_D);
        g.rect(41, 40, 43, 42, MARK);
        g.ellipse(45, 52, 4, 4, MARK); g.ellipse(45, 50, 3, 3, GLOW); g.polygon([[42, 48], [45, 40], [48, 48]], MARK);
      },
    },
    inuyasha: {
      hair: { bangs: 'spiky', back: 'long', len: 56 },
      eyes: 'open', mouth: 'fang', top: 'kimono', sleeve: 'wide', collar: W, bottom: 'hakama', shoes: 'bare', pose: 'hold',
      over(g) {
        dogEars(g);
        for (let x = 24; x <= 42; x += 2) g.set(x, 38 + (x % 4 === 0 ? 1 : 0), EX); g.set(29, 40, W); g.set(37, 40, W);
        g.polygon([[47, 47], [52, 42], [62, 6], [56, 8]], METAL); g.polygon([[56, 8], [62, 6], [62, 16]], METAL_D);
        g.ellipse(48, 48, 4, 3, W); g.rect(44, 49, 47, 55, WOOD);
      },
    },

    // ================= JJK / Fate / SAO =================
    gojo: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[18, 11, 11, 2, 6], [24, 7, 20, -3, 6], [31, 5, 30, -5, 6], [38, 5, 41, -4, 6], [44, 8, 51, 0, 5]] },
      eyes: 'none', mouth: 'smile', top: 'collar', collar: OUT_D, bottom: 'pants', bottomColor: OUT, shoes: 'shoes',
      coat: { color: OUT, len: 'mid' },
      over(g) {
        g.rect(18, 18, 49, 24, K); hline(g, 18, 49, 18, k.EX_L ?? K);
        g.ellipse(33, 37, 1.6, 1.6, GOLD);
        g.ellipse(51, 46, 5, 5, GLOW); g.ellipse(51, 46, 3, 3, ACC); g.set(50, 45, W);
      },
    },
    saber: {
      female: true, hair: { bangs: 'parted', back: 'none', spikes: [[33, 6, 37, -3, 3]] },
      eyes: 'stern', mouth: 'flat', blush: false, top: 'shirt', sleeve: 'long', bottom: 'dress', shoes: 'boots', shoeColor: METAL, pose: 'hold',
      over(g) {
        g.ellipse(21, 9, 5, 4, HAIR); g.rect(19, 6, 23, 7, OUT);                              // braided bun with ribbon
        g.ellipse(32, 41, 9, 4.5, METAL); g.rect(24, 39, 41, 46, METAL); hline(g, 24, 41, 43, GOLD); g.rect(31, 40, 33, 46, GOLD);
        g.rect(17, 47, 22, 52, METAL); g.rect(43, 42, 48, 47, METAL);
        for (let x = 22; x <= 44; x += 4) g.set(x, 55, METAL);
        g.rect(51, 2, 53, 42, METAL); vline(g, 52, 4, 40, W); g.set(52, 1, METAL);              // Excalibur
        g.rect(47, 42, 57, 44, GOLD); g.rect(51, 45, 53, 49, OUT); g.rect(50, 50, 54, 51, GOLD);
      },
    },
    kirito: {
      hair: { bangs: 'spiky', back: 'nape', spikes: [[18, 13, 10, 10, 6], [22, 9, 16, 3, 6], [44, 9, 50, 6, 5]] },
      eyes: 'stern', mouth: 'flat', top: 'shirt', sleeve: 'long', bottom: 'pants', shoes: 'boots',
      coat: { color: OUT, len: 'long', trim: METAL_D },
      back(g) { line(g, 2, 28, 22, 8, K, 2); line(g, 8, 32, 3, 27, METAL); line(g, 6, 6, 26, 26, GLOW, 2); line(g, 2, 2, 8, 8, METAL); },
      over(g) { hline(g, 23, 42, 47, METAL_D); g.rect(31, 46, 33, 48, METAL); },
    },

    // ================= other rookies =================
    rookieItomori: {
      female: true, hair: { bangs: 'side', back: 'braid' },
      mouth: 'smile', top: 'sailor', topColor: W, collar: OUT, bow: MARK, sleeve: 'short', bottom: 'skirt', bottomColor: PANTS, socks: W, shoes: 'shoes',
      over(g) { g.rect(15, 13, 20, 15, MARK); g.set(17, 16, ACC); g.set(18, 17, MARK); g.rect(43, 49, 46, 50, MARK); },
    },
    rookieBathhouse: {
      female: true, hair: { bangs: 'side', back: 'ponytail' },
      mouth: 'grin', top: 'kimono', collar: W, sleeve: 'wide', bottom: 'hakama', bottomColor: OUT_D, shoes: 'sandals', belt: ACC,
      front(g) { g.rect(44, 49, 54, 58, WOOD); hline(g, 44, 54, 51, EX2); hline(g, 44, 54, 56, EX2); hline(g, 45, 53, 48, GLOW); },
    },
    rookiePilot: {
      female: true, hair: { bangs: 'side', back: 'bob' },
      eyes: 'open', mouth: 'flat', top: 'zip', collar: OUT, sleeve: 'long', bottom: 'pants', bottomColor: OUT, shoes: 'boots', shoeColor: ACC, gloves: ACC,
      over(g) {
        g.rect(29, 39, 36, 43, ACC); g.ellipse(32.5, 41, 1.6, 1.6, GLOW);
        hline(g, 23, 42, 46, K); g.rect(17, 12, 21, 16, MARK); g.rect(44, 12, 48, 16, MARK);
      },
    },
  };
}
