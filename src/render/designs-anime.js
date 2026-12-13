// Canon-look designs for the anime cast (64x64 art, facing right, personal fan project).
// Each design draws the character's signature outfit, hair and props.
// Colour slots come from the theme sprite: outfit/accent/pants are recoloured by
// variants; hairColor, skin, eye, extra, extra2, mark, metal, gold, wood, glow stay fixed.
//
// animeDesigns(k) receives the drawing toolkit from shapes-characters.js and returns
// { designName(g, s, rng) } entries that are merged into DESIGNS.

export function animeDesigns(k) {
  const {
    W, K, SKIN, SKIN_D, SKIN_L, HAIR, HAIR_D, HAIR_L, OUT, OUT_D, OUT_L, ACC, ACC_D, PANTS, SHOES,
    EYE_W, EYE, EYE_L, MARK, BLUSH, METAL, METAL_D, EX, EX2, GOLD, WOOD, GLOW,
    drawHuman, drawHat, hline, vline, line, headPixels, skinPixels,
  } = k;

  // drawHuman with the theme's generic accessories switched off (designs place their own)
  const base = (g, s, rng, opts) => drawHuman(g, { ...s, acc: opts.acc ?? [] }, rng, opts);

  // ---------- shared details ----------
  // ninja forehead protector: cloth band + metal plate with the leaf swirl
  function leafBand(g, { y = 14, cloth = EX, x0 = 18, x1 = 48, plateX = 37 } = {}) {
    g.rect(x0, y, x1, y + 3, cloth);
    g.rect(plateX, y, plateX + 9, y + 3, METAL);
    hline(g, plateX, plateX + 9, y + 3, METAL_D);
    g.set(plateX + 3, y + 1, K); g.set(plateX + 4, y + 1, K); g.set(plateX + 5, y + 1, K);
    g.set(plateX + 5, y + 2, K); g.set(plateX + 3, y + 2, K); g.set(plateX + 6, y + 2, K);
  }
  function whiskers(g) {
    for (const y of [26, 28, 30]) { hline(g, 44, 48, y, SKIN_D); hline(g, 33, 35, y, SKIN_D); }
  }
  // hair that also sits over the ears and hairline as a solid helmet
  function hairBlock(g, top, side) {
    headPixels(g, (x, y) => { if (y <= top || (y <= side && (x <= 21 || x >= 47))) g.set(x, y, HAIR); });
  }
  // Survey Corps: short tan jacket, white shirt, ODM straps and gear
  function surveyCorps(g, { cape = false } = {}) {
    if (cape) g.polygon([[20, 37], [40, 37], [36, 61], [9, 61]], EX);
    // white trousers + boots
    g.rect(24, 51, 31, 59, W); g.rect(35, 51, 42, 59, W);
    g.rect(24, 55, 31, 61, SHOES); g.rect(35, 55, 42, 61, SHOES);
    // shirt
    g.rect(27, 37, 39, 50, W);
    // short jacket
    g.rect(21, 37, 27, 47, OUT); g.rect(39, 37, 45, 47, OUT);
    g.rect(18, 39, 21, 52, OUT); g.rect(45, 39, 48, 52, OUT);
    hline(g, 21, 27, 47, OUT_D); hline(g, 39, 45, 47, OUT_D);
    // wings of freedom patch on the near arm (blue over white)
    g.rect(45, 42, 48, 45, W); g.set(46, 43, EX); g.set(47, 43, EX); g.set(46, 44, EX);
    // harness straps
    line(g, 25, 51, 30, 58, K); line(g, 41, 51, 37, 58, K);
    hline(g, 22, 44, 49, K); hline(g, 27, 39, 41, K);
    // ODM gas canister + blade box at the hip
    g.rect(11, 46, 19, 51, METAL); g.rect(11, 46, 19, 46, METAL_D);
    g.rect(10, 52, 20, 55, METAL_D);
    g.rect(48, 48, 52, 52, METAL_D);
  }
  function scar(g, x, y0, y1) { for (let y = y0; y <= y1; y++) g.set(x + (y - y0) % 2, y, MARK); }
  function blushRound(g) { g.ellipse(36, 28, 2, 1.2, BLUSH); g.ellipse(46, 28, 2, 1.2, BLUSH); }
  function stars(g, pts, v = GOLD) { for (const [x, y] of pts) { g.set(x, y, v); g.set(x - 1, y, v); g.set(x + 1, y, v); g.set(x, y - 1, v); g.set(x, y + 1, v); } }

  return {
    // ---------------- world rookies (generic recruits, one look per world) ----------------
    rookieNinja(g, s, rng) {             // Hidden Leaf academy student
      base(g, s, rng, { body: 'tunic', hair: 'spiky', face: 'happy' });
      g.rect(22, 37, 44, 50, OUT); g.rect(31, 37, 35, 50, OUT_D);
      g.rect(23, 51, 43, 57, PANTS); g.rect(24, 57, 31, 59, W); g.rect(35, 57, 42, 59, W);   // leg wraps
      g.rect(14, 49, 19, 53, EX);                                                               // kunai pouch
      leafBand(g);
    },
    rookiePirate(g, s, rng) {            // deckhand: striped shirt, bandana, cutlass
      base(g, s, rng, { body: 'tunic', hair: 'messy', face: 'happy' });
      g.rect(22, 37, 44, 50, W); for (let y = 38; y <= 49; y += 3) hline(g, 22, 44, y, OUT);
      g.rect(18, 40, 20, 44, W); g.rect(46, 40, 48, 44, W);
      g.rect(18, 45, 20, 52, SKIN); g.rect(46, 45, 48, 52, SKIN);
      g.rect(22, 49, 44, 50, ACC); g.rect(23, 51, 43, 57, PANTS);
      g.rect(24, 57, 31, 59, SKIN); g.rect(35, 57, 42, 59, SKIN);
      g.rect(20, 9, 46, 13, EX); g.polygon([[16, 13], [20, 10], [20, 18]], EX);             // bandana
      line(g, 48, 56, 58, 44, METAL, 2); g.rect(46, 55, 50, 58, GOLD);                     // cutlass
    },
    rookieTurtle(g, s, rng) {            // Turtle School student: orange gi with the turtle patch
      base(g, s, rng, { body: 'gi', hair: 'bald', face: 'determined' });
      g.rect(28, 37, 38, 41, EX2);
      hline(g, 22, 44, 49, EX2); hline(g, 22, 44, 50, EX2);
      g.rect(16, 50, 20, 53, EX2); g.rect(46, 50, 50, 53, EX2);
      g.ellipse(41, 43, 3, 3, W); g.rect(40, 42, 42, 44, K); g.set(41, 43, W);
      g.rect(23, 58, 31, 61, EX2); g.rect(35, 58, 43, 61, EX2);
      for (const [x, y] of [[29, 9], [33, 8], [37, 9]]) g.set(x, y, SKIN_D);               // monk dots
    },
    rookieTrainer(g, s, rng) {           // Pokemon trainer: cap, backpack, a Poke Ball in hand
      base(g, s, rng, { body: 'tunic', hair: 'short', face: 'happy' });
      g.ellipse(33, 11, 15, 6, OUT); g.rect(19, 12, 47, 14, OUT_D); g.rect(42, 13, 54, 15, OUT_D);
      g.rect(22, 37, 44, 50, ACC); g.rect(22, 51, 43, 55, PANTS);
      g.rect(24, 55, 31, 59, SKIN); g.rect(35, 55, 42, 59, SKIN);
      g.rect(12, 38, 20, 52, EX); g.rect(13, 40, 19, 41, OUT_D);                          // backpack
      g.ellipse(51, 54, 3.5, 3.5, W); g.rect(48, 51, 54, 53, MARK); hline(g, 47, 55, 54, K); g.set(51, 54, W);
    },
    rookieUA(g, s, rng) {                // U.A. first-year: grey blazer, red tie, green trousers
      base(g, s, rng, { body: 'tunic', hair: 'messy', face: 'determined' });
      g.rect(22, 37, 44, 51, OUT); g.rect(18, 40, 20, 52, OUT); g.rect(46, 40, 48, 52, OUT);
      g.rect(29, 37, 37, 44, W); g.rect(32, 37, 34, 47, MARK);
      vline(g, 28, 38, 50, OUT_D); vline(g, 38, 38, 50, OUT_D);
      g.rect(22, 51, 44, 59, PANTS);
      g.rect(26, 43, 27, 44, GOLD);                                                            // badge
    },
    rookieSlayer(g, s, rng) {            // Demon Slayer Corps trainee: black uniform, white haori, katana
      base(g, s, rng, { body: 'tunic', hair: 'topknot', face: 'determined' });
      g.rect(22, 37, 44, 51, K); g.rect(24, 51, 31, 59, K); g.rect(35, 51, 42, 59, K);
      g.rect(30, 37, 36, 40, W); g.rect(22, 48, 44, 50, W);
      g.rect(18, 37, 25, 56, OUT); g.rect(41, 37, 48, 56, OUT);
      g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
      for (let x = 18; x <= 48; x += 3) if (g.get(x, 56) === OUT) g.set(x, 56, ACC);
      g.rect(23, 59, 32, 61, W); g.rect(34, 59, 43, 61, W);
      line(g, 8, 54, 22, 46, K, 2); g.rect(18, 47, 21, 49, GOLD);
    },
    rookieItomori(g, s, rng) {           // Itomori High student with a braided kumihimo cord
      base(g, s, rng, { body: 'sailor', hair: 'braid', face: 'smile' });
      g.rect(22, 50, 44, 55, PANTS); for (let x = 22; x <= 44; x += 3) g.set(x, 55, OUT_D);
      g.rect(24, 56, 31, 61, W); g.rect(35, 56, 42, 61, W);
      g.rect(17, 14, 22, 16, MARK); g.set(19, 17, ACC); g.set(20, 18, MARK);                  // kumihimo ribbon
      g.rect(46, 50, 48, 51, MARK);                                                              // cord on the wrist
    },
    rookieBathhouse(g, s, rng) {         // Aburaya worker: pink uniform, red sash, wooden bucket
      base(g, s, rng, { body: 'kimono', hair: 'ponytail', face: 'happy' });
      g.rect(20, 38, 44, 48, OUT); g.rect(14, 40, 21, 50, OUT); g.rect(45, 40, 52, 50, OUT);
      g.rect(22, 48, 44, 50, ACC); g.rect(22, 51, 44, 59, OUT_D);
      g.rect(23, 60, 31, 61, WOOD); g.rect(35, 60, 43, 61, WOOD);
      g.rect(48, 50, 57, 58, WOOD); hline(g, 48, 57, 52, EX2); hline(g, 48, 57, 56, EX2);     // bucket
      g.rect(49, 48, 56, 49, GLOW);
    },
    rookieCadet(g, s, rng) {             // 104th Cadet Corps recruit: crossed-swords patch
      base(g, s, rng, { body: 'tunic', hair: 'short', face: 'determined' });
      surveyCorps(g);
      g.rect(45, 42, 48, 45, OUT_D); g.set(46, 43, W); g.set(47, 44, W); g.set(47, 43, W); g.set(46, 44, W);
    },
    rookiePilot(g, s, rng) {             // NERV trainee pilot in a plugsuit with interface clips
      base(g, s, rng, { body: 'tunic', hair: 'bob', face: 'calm' });
      g.rect(22, 37, 44, 51, OUT); g.rect(18, 40, 20, 52, OUT); g.rect(46, 40, 48, 52, OUT);
      g.rect(24, 51, 31, 59, OUT); g.rect(35, 51, 42, 59, OUT);
      g.rect(30, 39, 36, 43, ACC); g.ellipse(33, 41, 1.5, 1.5, GLOW);
      hline(g, 22, 44, 46, K); g.rect(18, 46, 20, 48, ACC); g.rect(46, 46, 48, 48, ACC);
      g.rect(23, 56, 32, 61, ACC); g.rect(34, 56, 43, 61, ACC);
      g.rect(20, 11, 23, 15, MARK); g.rect(43, 11, 46, 15, MARK);
    },
    // ---------------- Naruto ----------------
    naruto(g, s, rng) {
      // Seventh Hokage: white cloak with red flames over the orange/black outfit
      base(g, s, rng, { body: 'tunic', hair: 'spiky', face: 'happy' });
      g.rect(22, 37, 44, 41, EX);            // black shoulders of the jacket
      g.rect(31, 38, 35, 50, EX);            // zipper stripe
      g.rect(14, 37, 22, 61, W); g.rect(44, 37, 52, 61, W);  // cloak panels
      for (let x = 14; x <= 52; x++) {
        if (x > 22 && x < 44) continue;
        const h = 3 + ((x * 5) % 4);
        for (let y = 61 - h; y <= 61; y++) g.set(x, y, MARK);
      }
      g.rect(46, 44, 47, 52, MARK);            // 火 seal suggestion on the panel
      g.rect(44, 46, 49, 46, MARK);
      leafBand(g);
      whiskers(g);
    },
    sakuraHaruno(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'bob', face: 'happy' });
      // red qipao top with the white Haruno circle, pink skirt flaps over dark shorts
      g.rect(22, 37, 44, 50, OUT);
      g.rect(30, 35, 36, 37, OUT);
      g.ellipse(26, 43, 3, 3, W); g.ellipse(26, 43, 1.5, 1.5, OUT);
      g.rect(22, 49, 44, 50, EX2);
      g.rect(22, 51, 28, 57, EX2); g.rect(38, 51, 44, 57, EX2);
      g.rect(18, 40, 20, 52, SKIN); g.rect(46, 40, 48, 52, SKIN); // sleeveless
      g.rect(18, 48, 20, 52, K); g.rect(46, 48, 48, 52, K);     // elbow guards
      leafBand(g, { y: 9, cloth: EX, plateX: 33 });             // worn as a hairband
      g.set(41, 18, HAIR); g.ellipse(41, 19, 1, 1, SKIN);       // forehead
    },
    rockLee(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'bowl', face: 'determined' });
      // glossy bowl cut, giant eyebrows, round eyes
      for (let x = 24; x <= 44; x += 3) g.set(x, 9, HAIR_L);
      g.rect(33, 16, 39, 18, K); g.rect(42, 16, 48, 18, K);
      g.rect(34, 20, 38, 24, W); g.rect(43, 20, 47, 24, W);
      g.rect(35, 21, 37, 23, K); g.rect(44, 21, 46, 23, K);
      // green spandex, orange leg warmers, red forehead protector as a belt
      g.rect(22, 37, 44, 51, OUT); g.rect(18, 40, 20, 52, OUT); g.rect(46, 40, 48, 52, OUT);
      g.rect(24, 51, 31, 55, OUT); g.rect(35, 51, 42, 55, OUT);
      g.rect(23, 55, 32, 59, ACC); g.rect(34, 55, 43, 59, ACC);
      g.rect(22, 48, 44, 50, MARK); g.rect(29, 48, 35, 50, METAL);
      // bandaged fists
      g.rect(18, 50, 20, 56, W); g.rect(46, 50, 48, 56, W);
      // flak vest (Chunin) collar
      g.rect(28, 35, 38, 37, OUT_D);
    },
    kakashi(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'spiky', face: 'calm' });
      // gravity-defying silver hair swept to the back
      g.polygon([[18, 14], [26, 4], [24, 14]], HAIR);
      g.polygon([[24, 10], [34, 0], [36, 10]], HAIR);
      g.polygon([[34, 9], [44, 1], [44, 12]], HAIR);
      // navy mask over nose and mouth
      for (let y = 25; y <= 35; y++) for (let x = 20; x <= 49; x++) {
        const v = g.get(x, y);
        if (v === SKIN || v === SKIN_D || v === SKIN_L || v === MARK || v === EYE || v === BLUSH) g.set(x, y, OUT);
      }
      g.set(48, 26, OUT_D);
      // tilted forehead protector covering the Sharingan eye (near eye)
      for (let x = 18; x <= 49; x++) {
        const y = 14 + Math.round((x - 18) * 0.22);
        g.rect(x, y, x, y + 3, EX);
      }
      g.rect(39, 20, 49, 24, EX);
      g.rect(40, 18, 47, 22, METAL);
      g.set(43, 20, K); g.set(44, 20, K); g.set(45, 21, K);
      g.set(35, 22, K); g.set(36, 22, K);
      // green flak vest with scroll pouches
      g.rect(22, 37, 44, 50, ACC);
      g.rect(24, 41, 28, 46, ACC_D); g.rect(38, 41, 42, 46, ACC_D);
      hline(g, 24, 28, 41, OUT_D); hline(g, 38, 42, 41, OUT_D);
      // orange Icha Icha book
      g.rect(46, 46, 53, 54, 0); g.rect(47, 46, 53, 54, GOLD); g.rect(49, 48, 51, 52, MARK);
    },
    // ---------------- One Piece ----------------
    luffy(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'messy', face: 'happy' });
      // open red vest over bare chest with the X scar
      g.rect(22, 37, 44, 49, SKIN);
      g.rect(22, 37, 27, 49, OUT); g.rect(39, 37, 44, 49, OUT);
      g.rect(18, 40, 20, 46, OUT); g.rect(46, 40, 48, 46, OUT);
      g.rect(18, 47, 20, 52, SKIN); g.rect(46, 47, 48, 52, SKIN);
      line(g, 29, 39, 37, 46, MARK); line(g, 37, 39, 29, 46, MARK);
      // yellow sash, blue shorts with white cuffs, sandals
      g.rect(22, 48, 44, 50, ACC);
      g.rect(23, 51, 43, 55, PANTS); hline(g, 23, 31, 55, W); hline(g, 35, 43, 55, W);
      g.rect(24, 56, 31, 59, SKIN); g.rect(35, 56, 42, 59, SKIN);
      g.rect(22, 60, 32, 61, WOOD); g.rect(33, 60, 44, 61, WOOD);
      // scar under the left eye
      g.rect(44, 25, 47, 25, MARK); g.set(45, 26, MARK);
      // straw hat with red band
      g.ellipse(33, 12, 19, 3, WOOD);
      g.ellipse(33, 11, 18, 2.5, EX2);
      g.ellipse(33, 7, 10, 5.5, EX2);
      g.rect(23, 8, 43, 10, MARK);
      for (let x = 16; x <= 50; x += 4) g.set(x, 12, WOOD);
    },
    zoro(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'short', face: 'stern' });
      g.rect(22, 37, 44, 48, OUT);                       // white shirt
      g.rect(22, 47, 44, 51, ACC);                       // green haramaki
      g.rect(22, 51, 44, 59, PANTS);                     // black trousers
      g.rect(23, 56, 43, 59, SHOES);
      g.rect(18, 40, 20, 45, OUT); g.rect(18, 46, 20, 52, SKIN);
      g.rect(46, 40, 48, 44, OUT); g.rect(46, 45, 48, 52, SKIN);
      g.rect(46, 41, 48, 43, K);                          // black bandana tied on the arm
      // three gold earrings, scar over the left eye
      for (const y of [24, 26, 28]) g.set(17, y, GOLD);
      vline(g, 44, 17, 25, MARK); g.rect(43, 22, 47, 22, MARK);
      // three katana at the hip: Wado Ichimonji (white), Sandai Kitetsu (red), Shusui (black)
      line(g, 6, 58, 24, 46, W, 2); line(g, 7, 60, 25, 48, MARK, 2); line(g, 8, 62, 26, 50, K, 2);
      g.rect(23, 45, 28, 51, GOLD);
    },
    nami(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'long', face: 'happy' });
      // blue-white striped top, jeans, log pose, clima-tact
      g.rect(22, 37, 44, 48, W);
      for (let y = 38; y <= 47; y += 3) hline(g, 22, 44, y, OUT);
      g.rect(18, 40, 20, 52, SKIN); g.rect(46, 40, 48, 52, SKIN);
      g.rect(22, 48, 44, 49, SKIN);
      g.rect(23, 50, 43, 59, PANTS); hline(g, 23, 43, 50, PANTS);
      g.set(19, 42, EX); g.set(20, 43, EX); g.set(19, 44, EX);    // pinwheel/tangerine tattoo
      g.ellipse(47, 51, 2, 2, GOLD); g.set(47, 51, W);            // log pose
      // clima-tact (blue segmented staff)
      for (let y = 26; y <= 61; y++) g.set(54, y, (y >> 2) % 2 ? ACC : W);
      for (let y = 26; y <= 61; y++) g.set(55, y, (y >> 2) % 2 ? ACC : W);
      g.ellipse(54.5, 25, 2, 2, ACC);
    },
    usopp(g, s, rng) {
      base(g, s, rng, { body: 'overalls', hair: 'wild', face: 'happy' });
      // goggles and bandana on the curly hair
      g.rect(20, 10, 46, 13, EX2);
      g.rect(26, 7, 33, 12, K); g.rect(35, 7, 42, 12, K);
      g.rect(27, 8, 32, 11, GOLD); g.rect(36, 8, 41, 11, GOLD);
      // the long nose
      g.rect(48, 24, 58, 26, SKIN); g.set(58, 24, SKIN_D); hline(g, 48, 57, 26, SKIN_D);
      // slingshot Kabuto
      vline(g, 55, 40, 58, WOOD); vline(g, 56, 40, 58, WOOD);
      line(g, 52, 32, 55, 40, WOOD, 2); line(g, 60, 32, 56, 40, WOOD, 2);
      line(g, 53, 32, 60, 32, K);
      // satchel
      g.rect(14, 46, 20, 54, EX2); line(g, 20, 46, 42, 37, EX2);
    },
    // ---------------- Dragon Ball ----------------
    gokuSSJ(g, s, rng) {
      base(g, s, rng, { body: 'gi', hair: 'flame', face: 'determined' });
      // taller Super Saiyan spikes
      for (const [x, t] of [[18, -3], [25, -6], [32, -7], [39, -5], [45, -1]]) g.polygon([[x - 3, 14], [x + 5, 14], [x + 1, t]], HAIR);
      g.polygon([[20, 18], [20, 28], [4, 22]], HAIR);
      g.polygon([[30, 12], [36, 12], [34, 19]], HAIR);       // single front bang
      // orange gi, blue undershirt, wristbands, belt and boots
      g.rect(28, 37, 38, 41, EX2);
      g.rect(16, 50, 20, 53, EX2); g.rect(46, 50, 50, 53, EX2);
      hline(g, 22, 44, 49, EX2); hline(g, 22, 44, 50, EX2); g.rect(32, 49, 34, 50, EX2);
      g.rect(23, 56, 31, 61, EX2); g.rect(35, 56, 43, 61, EX2);
      g.rect(23, 58, 31, 58, MARK); g.rect(35, 58, 43, 58, MARK);
      // Kame kanji patch on the chest
      g.ellipse(41, 43, 3, 3, W); g.rect(40, 42, 42, 44, K); g.set(41, 43, W);
      // golden aura sparks
      stars(g, [[6, 40], [58, 30], [8, 14]], GLOW);
    },
    // ---------------- Pokémon ----------------
    ash(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'spiky', face: 'happy' });
      // red-and-white cap with the green league logo
      g.ellipse(33, 11, 15, 6, W);
      g.rect(19, 12, 47, 14, OUT_D);
      for (let y = 5; y <= 13; y++) for (let x = 36; x <= 48; x++) if (g.get(x, y) === W) g.set(x, y, EX);
      g.rect(42, 13, 55, 15, EX);
      g.rect(28, 8, 32, 11, ACC); g.set(29, 9, W); g.set(30, 9, W);
      // blue vest, black T-shirt, green fingerless gloves
      g.rect(22, 37, 44, 50, K);
      g.rect(22, 37, 28, 50, OUT); g.rect(38, 37, 44, 50, OUT);
      g.rect(18, 40, 20, 44, OUT); g.rect(46, 40, 48, 44, OUT);
      g.rect(18, 52, 20, 56, ACC); g.rect(46, 52, 48, 56, ACC);
      g.rect(22, 51, 44, 59, PANTS);
      // Z marks on the cheek
      g.set(44, 27, MARK); g.set(45, 27, MARK); g.set(44, 28, MARK); g.set(45, 29, MARK);
      // Pikachu riding on the shoulder
      const px = 10, py = 22;
      g.ellipse(px + 4, py + 9, 6, 6, GOLD);
      g.ellipse(px + 6, py + 2, 5.5, 5, GOLD);
      g.polygon([[px + 2, py - 1], [px + 4, py - 1], [px - 1, py - 10]], GOLD);
      g.polygon([[px + 7, py - 2], [px + 10, py - 1], [px + 12, py - 10]], GOLD);
      g.rect(px - 1, py - 10, px, py - 7, K); g.rect(px + 11, py - 10, px + 12, py - 8, K);
      g.set(px + 5, py + 1, K); g.set(px + 9, py + 1, K);
      g.ellipse(px + 9, py + 4, 1.4, 1.2, MARK); g.ellipse(px + 3, py + 4, 1.2, 1, MARK);
      g.polygon([[px - 2, py + 10], [px - 8, py + 4], [px - 5, py + 2], [px - 10, py - 4], [px - 3, py - 2], [px - 5, py + 2], [px, py + 7]], GOLD);
    },
    // ---------------- My Hero Academia ----------------
    deku(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'messy', face: 'determined' });
      // dark green curls, freckles
      for (const [x, y] of [[36, 27], [38, 28], [45, 27], [47, 28]]) g.set(x, y, SKIN_D);
      // green hero costume with black panels, white mouthguard at the neck
      g.rect(22, 37, 44, 51, OUT); g.rect(18, 40, 20, 52, OUT); g.rect(46, 40, 48, 52, OUT);
      g.rect(29, 33, 39, 37, W); g.rect(30, 34, 38, 36, METAL);
      hline(g, 22, 44, 44, K); g.rect(31, 37, 35, 51, OUT_D);
      g.rect(24, 51, 31, 57, OUT); g.rect(35, 51, 42, 57, OUT);
      g.rect(23, 49, 44, 50, ACC);
      // white gauntlets, giant red sneakers
      g.rect(17, 49, 21, 56, W); g.rect(45, 49, 49, 56, W);
      g.rect(21, 56, 32, 61, EX); g.rect(34, 56, 45, 61, EX); hline(g, 21, 32, 61, W); hline(g, 34, 45, 61, W);
      // hood ears
      g.polygon([[22, 12], [27, 9], [20, 2]], OUT_D); g.polygon([[39, 9], [44, 12], [46, 2]], OUT_D);
      // One For All sparks
      line(g, 50, 44, 54, 40, GLOW); line(g, 54, 40, 52, 36, GLOW); line(g, 13, 52, 9, 48, GLOW);
    },
    ochaco(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'bob', face: 'happy' });
      blushRound(g);
      // pink-and-black bodysuit, helmet visor pushed up, wrist and ankle cuffs
      g.rect(22, 37, 44, 51, ACC); g.rect(26, 37, 40, 47, OUT);
      g.rect(18, 40, 20, 52, ACC); g.rect(46, 40, 48, 52, ACC);
      g.rect(24, 51, 31, 59, ACC); g.rect(35, 51, 42, 59, ACC);
      g.rect(23, 55, 32, 59, W); g.rect(34, 55, 43, 59, W);
      g.ellipse(18.5, 51, 3, 2.5, W); g.ellipse(47.5, 51, 3, 2.5, W);
      // pads on the fingertips + floating debris
      g.set(47, 56, OUT); g.set(19, 56, OUT);
      g.rect(54, 10, 58, 13, METAL_D); g.rect(4, 20, 7, 22, METAL_D);
    },
    // ---------------- Demon Slayer ----------------
    tanjiro(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'messy', face: 'determined' });
      // forehead scar, hanafuda earrings
      g.rect(36, 13, 39, 15, MARK); g.set(37, 12, MARK);
      g.rect(16, 25, 18, 29, W); g.rect(16, 26, 18, 28, MARK);
      // black uniform under the green-and-black checkered haori
      g.rect(22, 37, 44, 51, PANTS); g.rect(24, 51, 31, 59, PANTS); g.rect(35, 51, 42, 59, PANTS);
      g.rect(30, 37, 36, 41, W); g.rect(22, 48, 44, 50, W);
      for (let y = 37; y <= 56; y++) for (let x = 18; x <= 48; x++) {
        if (x > 26 && x < 40 && y < 52) continue;
        if (y > 51 && x > 25 && x < 41) continue;
        g.set(x, y, ((x >> 2) + (y >> 2)) % 2 ? OUT : EX);
      }
      g.rect(18, 53, 20, 56, SKIN); g.rect(46, 53, 48, 56, SKIN);
      g.rect(23, 59, 32, 61, W); g.rect(34, 59, 43, 61, W);           // leg wraps
      // wooden box (Nezuko's) on the back
      g.rect(6, 30, 17, 52, WOOD); g.rect(6, 30, 17, 32, EX2); hline(g, 6, 17, 41, EX2);
      line(g, 17, 32, 26, 38, K);
      // black nichirin katana
      line(g, 48, 56, 60, 36, K, 2); g.rect(46, 54, 50, 58, MARK); g.ellipse(48, 54, 2.5, 1.5, GOLD);
    },
    nezuko(g, s, rng) {
      base(g, s, rng, { body: 'kimono', hair: 'long', face: 'calm' });
      // orange-tipped black hair, pink ribbon
      for (let y = 48; y <= 56; y++) { g.set(15, y, EX2); g.set(16, y, EX2); g.set(50, y, EX2); g.set(51, y, EX2); }
      g.rect(16, 10, 22, 14, ACC); g.set(19, 12, ACC_D);
      // bamboo muzzle
      g.rect(30, 27, 50, 30, WOOD); hline(g, 30, 50, 27, GOLD); g.rect(18, 26, 21, 28, MARK);
      // pink asa-no-ha kimono, brown haori, checked obi
      for (let y = 38; y <= 59; y++) for (let x = 22; x <= 44; x++) if (g.get(x, y) === OUT && (x + y) % 6 === 0) g.set(x, y, OUT_L);
      g.rect(14, 38, 21, 53, EX); g.rect(45, 38, 52, 53, EX);
      g.rect(22, 48, 44, 51, EX2); for (let x = 22; x <= 44; x += 2) g.set(x, 49, K);
      g.rect(22, 52, 44, 58, OUT); g.rect(23, 59, 43, 61, SKIN);
      // pink demon eyes
      g.rect(35, 21, 36, 23, EYE); g.rect(44, 21, 45, 23, EYE);
    },
    // ---------------- Attack on Titan ----------------
    erenYeager(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'messy', face: 'determined' });
      surveyCorps(g, { cape: true });
      line(g, 52, 50, 60, 36, METAL, 2); g.rect(49, 48, 53, 54, METAL_D);   // ODM blade
    },
    mikasa(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'bob', face: 'calm' });
      surveyCorps(g);
      // the red scarf
      g.rect(22, 32, 44, 37, MARK); g.rect(20, 37, 25, 50, MARK); g.rect(19, 48, 23, 51, MARK);
      line(g, 52, 50, 60, 36, METAL, 2); line(g, 14, 52, 6, 38, METAL, 2);
    },
    levi(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'undercut', face: 'stern', build: 'slim' });
      surveyCorps(g, { cape: true });
      // white cravat
      g.rect(30, 35, 36, 41, W); g.rect(31, 41, 35, 43, W);
      // reverse-grip blades
      line(g, 48, 54, 60, 58, METAL, 2); line(g, 18, 54, 6, 60, METAL, 2);
    },
    // ---------------- Bleach / FMA / HxH ----------------
    ichigo(g, s, rng) {
      base(g, s, rng, { body: 'kimono', hair: 'spiky', face: 'stern' });
      // black shihakusho over white under-robe, white sash
      g.rect(22, 52, 44, 59, OUT_D);
      // Zangetsu: giant cleaver on the back, white-wrapped hilt with chain
      g.polygon([[4, 62], [10, 62], [16, 18], [8, 20]], METAL);
      g.polygon([[8, 20], [10, 20], [6, 62], [4, 62]], METAL_D);
      g.rect(14, 10, 18, 18, W); for (let y = 10; y <= 18; y += 2) hline(g, 14, 18, y, K);
      line(g, 18, 12, 26, 38, K);
      g.set(41, 18, HAIR); // scowl crease
      g.set(39, 17, EYE); g.set(40, 17, EYE);
    },
    edwardElric(g, s, rng) {
      base(g, s, rng, { body: 'coat', hair: 'braid', face: 'determined' });
      // antenna ahoge, black jacket and trousers under the red coat
      g.polygon([[30, 9], [33, 9], [36, -1], [34, -2]], HAIR);
      g.rect(26, 37, 40, 51, EX); g.rect(31, 37, 35, 51, EX);
      g.rect(24, 52, 31, 59, EX); g.rect(35, 52, 42, 59, EX);
      // Flamel cross on the back of the coat (far side)
      vline(g, 20, 42, 52, K); hline(g, 18, 22, 45, K); g.set(19, 41, K); g.set(21, 41, K);
      // automail arm (near side)
      g.rect(46, 40, 50, 57, METAL); hline(g, 46, 50, 46, METAL_D); hline(g, 46, 50, 51, METAL_D);
      g.rect(46, 41, 50, 44, OUT);
      // transmutation spark
      line(g, 52, 56, 58, 50, GLOW); line(g, 58, 50, 56, 46, GLOW); line(g, 56, 46, 61, 42, GLOW);
    },
    winry(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'ponytail', face: 'happy' });
      // red bandana, black tube top, blue-grey jumpsuit tied at the waist
      g.rect(20, 8, 46, 12, EX); g.polygon([[16, 12], [20, 10], [20, 16]], EX);
      g.rect(18, 37, 48, 52, SKIN);
      g.rect(22, 39, 44, 46, K);
      g.rect(22, 47, 44, 59, OUT);
      g.rect(20, 47, 26, 51, OUT_D); g.rect(40, 47, 46, 51, OUT_D);
      g.rect(18, 48, 22, 54, OUT_D);
      // wrench
      g.rect(50, 34, 52, 54, METAL); g.rect(48, 30, 54, 34, METAL); g.rect(50, 30, 52, 32, 0);
    },
    gon(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'short', face: 'happy' });
      // tall spiky black hair with green-tinted tips
      for (const [x, t] of [[19, 0], [25, -3], [31, -4], [37, -2], [43, 2]]) {
        g.polygon([[x - 3, 14], [x + 5, 14], [x + 1, t]], HAIR);
        g.set(x + 1, t + 1, HAIR_L);
      }
      // green jacket and shorts, orange boots
      g.rect(22, 37, 44, 50, OUT); g.rect(30, 37, 36, 44, W);
      g.rect(23, 50, 43, 54, OUT);
      g.rect(24, 54, 31, 57, SKIN); g.rect(35, 54, 42, 57, SKIN);
      g.rect(23, 57, 32, 61, EX2); g.rect(34, 57, 43, 61, EX2);
      // fishing rod
      line(g, 47, 56, 61, 6, WOOD, 2);
      line(g, 61, 6, 62, 34, W); g.rect(61, 34, 63, 36, MARK);
    },
    // ---------------- classic shojo / magical girls ----------------
    usagi(g, s, rng) {
      base(g, s, rng, { body: 'sailor', hair: 'twintails', face: 'happy' });
      // odango buns with long tails
      g.ellipse(19, 8, 5, 5, HAIR); g.ellipse(47, 8, 5, 5, HAIR);
      for (let i = 0; i < 16; i++) { g.ellipse(13 - i * 0.2, 14 + i * 2.8, 2.6, 2.4, HAIR); g.ellipse(53 + i * 0.2, 14 + i * 2.8, 2.6, 2.4, HAIR); }
      // tiara with a red gem
      hline(g, 24, 44, 14, GOLD); g.rect(32, 12, 35, 15, GOLD); g.rect(33, 13, 34, 14, MARK);
      // blue skirt, big red bow, red boots
      g.rect(22, 50, 44, 54, ACC);
      for (let x = 22; x <= 44; x += 3) g.set(x, 54, ACC_D);
      g.rect(28, 40, 38, 43, MARK); g.rect(32, 40, 34, 43, GOLD);
      g.rect(24, 55, 31, 61, MARK); g.rect(35, 55, 42, 61, MARK);
      // crescent moon stick
      vline(g, 54, 34, 56, W); vline(g, 55, 34, 56, W);
      g.ellipse(55, 30, 4, 4, GOLD); g.ellipse(56.5, 29, 3, 3, 0); g.set(55, 33, MARK);
    },
    reiHino(g, s, rng) {
      base(g, s, rng, { body: 'kimono', hair: 'hime', face: 'calm' });
      // shrine maiden: white kosode, red hakama, ofuda talisman
      g.rect(20, 38, 44, 48, W); g.rect(14, 40, 21, 53, W); g.rect(45, 40, 52, 53, W);
      g.rect(22, 49, 44, 59, OUT);
      g.rect(23, 60, 43, 61, W);
      g.rect(52, 30, 57, 42, W); hline(g, 53, 56, 33, MARK); vline(g, 54, 35, 40, MARK); hline(g, 53, 56, 38, MARK);
      // flame wisps (Mars)
      for (const [x, y] of [[6, 30], [10, 18], [58, 52]]) { g.ellipse(x, y, 2, 3, MARK); g.set(x, y - 3, EX2); }
    },
    kiki(g, s, rng) {
      base(g, s, rng, { body: 'dress', hair: 'bob', face: 'happy' });
      // giant red bow
      g.polygon([[30, 3], [21, -1], [21, 9]], ACC); g.polygon([[36, 3], [45, -1], [45, 9]], ACC);
      g.rect(30, 1, 36, 6, ACC_D);
      // long dark-navy dress, red shoes
      g.rect(22, 58, 44, 59, OUT_D);
      g.rect(23, 60, 31, 61, ACC); g.rect(35, 60, 43, 61, ACC);
      // broom
      line(g, 6, 50, 58, 50, WOOD, 2);
      for (let i = 0; i < 6; i++) line(g, 2, 46 + i * 2, 8, 50, GOLD);
      // Jiji the black cat on the broom
      g.ellipse(54, 46, 4, 3, K); g.ellipse(58, 42, 3, 3, K);
      g.polygon([[56, 40], [57, 37], [58, 40]], K); g.polygon([[59, 40], [60, 37], [61, 40]], K);
      g.set(59, 42, W); g.set(60, 42, W); line(g, 50, 46, 48, 40, K);
    },
    megumin(g, s, rng) {
      base(g, s, rng, { body: 'dress', hair: 'bob', face: 'happy', cape: true });
      // big black witch hat with a red band and gold buckle
      g.polygon([[30, -1], [20, 10], [42, 10]], EX); g.polygon([[30, -1], [36, 1], [38, 4], [34, 2]], EX);
      g.ellipse(33, 11, 21, 3, EX);
      g.rect(22, 7, 42, 9, MARK); g.rect(32, 7, 34, 9, GOLD);
      // eyepatch on the near eye
      g.rect(42, 19, 48, 25, K); line(g, 20, 16, 42, 19, K);
      // red mage dress, black thigh-highs
      g.rect(24, 54, 31, 59, K); g.rect(35, 54, 42, 59, K);
      // staff with the red orb
      vline(g, 54, 14, 61, WOOD); vline(g, 55, 14, 61, WOOD);
      g.polygon([[53, 14], [58, 6], [60, 10], [56, 15]], WOOD);
      g.ellipse(57, 9, 2.5, 2.5, MARK);
      // explosion magic circle sparks
      stars(g, [[6, 14], [10, 34]], MARK);
    },
    // ---------------- Inuyasha ----------------
    inuyasha(g, s, rng) {
      base(g, s, rng, { body: 'kimono', hair: 'long', face: 'fang' });
      // dog ears on top of the head
      g.polygon([[22, 10], [29, 9], [24, 0]], HAIR); g.polygon([[37, 9], [44, 10], [42, 0]], HAIR);
      g.set(25, 6, BLUSH); g.set(41, 6, BLUSH);
      // fire-rat robe: red kosode and hakama, white undershirt
      g.rect(22, 52, 44, 59, OUT); g.rect(28, 38, 38, 41, W);
      g.rect(23, 60, 31, 61, SKIN); g.rect(35, 60, 43, 61, SKIN);     // barefoot
      // prayer beads with white fangs
      for (let x = 24; x <= 42; x += 2) g.set(x, 41 + (x % 4 === 0 ? 1 : 0), EX);
      g.set(29, 43, W); g.set(37, 43, W);
      // Tessaiga transformed: huge fang blade with fur collar
      g.polygon([[47, 50], [52, 46], [62, 10], [56, 12]], METAL);
      g.polygon([[56, 12], [62, 10], [62, 20]], METAL_D);
      g.ellipse(48, 51, 4, 3, W);
      g.rect(44, 52, 47, 58, WOOD);
    },
    // ---------------- Fairy Tail ----------------
    natsu(g, s, rng) {
      base(g, s, rng, { body: 'tunic', hair: 'spiky', face: 'fang' });
      // open black vest with gold trim, bare chest
      g.rect(22, 37, 44, 49, SKIN);
      g.rect(22, 37, 28, 49, OUT); g.rect(38, 37, 44, 49, OUT);
      vline(g, 28, 37, 49, GOLD); vline(g, 38, 37, 49, GOLD);
      g.rect(18, 40, 20, 52, SKIN); g.rect(46, 40, 48, 52, SKIN);
      g.rect(46, 41, 48, 43, MARK);                      // guild mark on the shoulder
      // white scale-pattern scarf
      g.rect(22, 33, 44, 37, W); g.rect(20, 37, 25, 50, W);
      for (let y = 34; y <= 50; y += 2) for (let x = 20; x <= 44; x += 3) if (g.get(x, y) === W) g.set(x, y, METAL);
      // white knee pants, sandals
      g.rect(23, 49, 44, 50, K);
      g.rect(23, 51, 43, 56, PANTS); g.rect(24, 57, 31, 59, SKIN); g.rect(35, 57, 42, 59, SKIN);
      // fire fist
      g.ellipse(48, 56, 4, 4, MARK); g.ellipse(48, 54, 3, 3, GLOW); g.polygon([[45, 52], [48, 44], [51, 52]], MARK);
    },
    // ---------------- Re:Zero ----------------
    rem(g, s, rng) {
      base(g, s, rng, { body: 'dress', hair: 'bob', face: 'calm' });
      // fringe over the near eye + white flower clip
      g.rect(42, 13, 49, 21, HAIR);
      g.ellipse(46, 12, 2.5, 2.5, W); g.set(46, 12, ACC);
      // maid headdress
      g.rect(24, 7, 42, 10, W); for (let x = 24; x <= 42; x += 3) g.set(x, 6, W);
      // black-and-white maid outfit
      g.rect(26, 40, 40, 58, W); g.rect(28, 40, 38, 41, MARK);
      g.ellipse(20, 40, 3, 2, W); g.ellipse(46, 40, 3, 2, W);
      g.rect(24, 59, 31, 61, K); g.rect(35, 59, 42, 61, K);
      // morning star (spiked flail)
      line(g, 50, 54, 52, 44, K); for (let i = 0; i < 5; i++) g.rect(52 + i, 44 - i * 3, 53 + i, 45 - i * 3, METAL_D);
      g.ellipse(58, 26, 4.5, 4.5, METAL);
      for (const [dx, dy] of [[0, -6], [6, 0], [0, 6], [-6, 0], [4, -4], [4, 4], [-4, 4], [-4, -4]]) g.set(58 + dx, 26 + dy, METAL_D);
    },
    emilia(g, s, rng) {
      base(g, s, rng, { body: 'dress', hair: 'long', face: 'smile' });
      // pointed half-elf ear, braid and white lily hair clip
      g.polygon([[46, 20], [52, 18], [47, 25]], SKIN);
      g.ellipse(22, 12, 3, 3, W); g.set(22, 12, GOLD); g.ellipse(20, 15, 2, 2, ACC);
      // white dress with purple accents, white ruffle
      g.rect(22, 38, 44, 49, W); g.rect(28, 38, 38, 41, ACC);
      g.rect(18, 40, 20, 52, W); g.rect(46, 40, 48, 52, W);
      // Puck: little grey cat spirit floating by her
      g.ellipse(57, 24, 4, 3.5, METAL); g.polygon([[53, 22], [54, 18], [56, 21]], METAL); g.polygon([[58, 21], [60, 18], [61, 22]], METAL);
      g.set(56, 24, K); g.set(59, 24, K); g.set(57, 26, MARK);
      // ice crystals
      stars(g, [[6, 20], [8, 46]], GLOW);
    },
    // ---------------- JJK / Fate / SAO ----------------
    gojo(g, s, rng) {
      base(g, s, rng, { body: 'coat', hair: 'spiky', face: 'smile', build: 'tall' });
      // upswept white hair held by the black blindfold
      for (const [x, t] of [[18, 2], [24, -2], [30, -3], [36, -2], [42, 1]]) g.polygon([[x - 3, 14], [x + 5, 14], [x + 1, t]], HAIR);
      g.rect(18, 18, 49, 23, K);
      // high-collared jujutsu uniform: all dark navy, spiral button
      g.rect(22, 33, 44, 61, OUT); g.rect(16, 40, 20, 54, OUT); g.rect(46, 40, 50, 54, OUT);
      g.rect(28, 32, 38, 37, OUT_D);
      g.ellipse(34, 36, 1.5, 1.5, GOLD);
      g.rect(32, 37, 33, 60, OUT_D);
      // Infinity / Hollow Purple orb
      g.ellipse(55, 40, 5, 5, GLOW); g.ellipse(55, 40, 3, 3, ACC); g.set(54, 39, W);
    },
    saber(g, s, rng) {
      base(g, s, rng, { body: 'dress', hair: 'braid', face: 'stern' });
      // braided bun with blue ribbon and the ahoge
      g.ellipse(22, 10, 5, 4, HAIR); g.rect(20, 7, 24, 8, OUT);
      g.polygon([[33, 8], [36, 8], [38, -1]], HAIR);
      // blue dress under silver breastplate and gauntlets
      g.ellipse(33, 42, 10, 5, METAL); g.rect(25, 40, 41, 48, METAL);
      hline(g, 25, 41, 44, GOLD); g.rect(32, 41, 34, 47, GOLD);
      g.rect(17, 46, 21, 56, METAL); g.rect(45, 46, 49, 56, METAL);
      for (let x = 22; x <= 44; x += 4) { g.set(x, 52, METAL); g.set(x + 1, 55, METAL); }
      // Excalibur
      g.rect(53, 4, 55, 46, METAL); g.set(54, 3, METAL); vline(g, 54, 6, 44, W);
      g.rect(49, 46, 59, 48, GOLD); g.rect(53, 49, 55, 56, OUT); g.rect(52, 57, 56, 58, GOLD);
    },
    kirito(g, s, rng) {
      base(g, s, rng, { body: 'coat', hair: 'spiky', face: 'calm' });
      // all-black Blackwyrm coat with grey trim
      g.rect(18, 37, 48, 61, OUT); g.rect(18, 37, 18, 61, OUT_D);
      vline(g, 32, 38, 61, METAL_D); vline(g, 33, 38, 61, METAL_D);
      g.rect(16, 40, 20, 54, OUT); g.rect(46, 40, 50, 54, OUT);
      g.rect(22, 48, 44, 50, METAL_D);
      // Elucidator (black) and Dark Repulser (crystal blue) crossed on the back
      line(g, 2, 26, 22, 6, K, 2); line(g, 8, 30, 3, 25, METAL);
      line(g, 6, 4, 26, 24, GLOW, 2); line(g, 2, 2, 8, 8, METAL);
      g.rect(16, 53, 20, 57, SKIN); g.rect(46, 53, 50, 57, SKIN);
    },
  };
}

// ---------- canon creatures (non-humanoid shapes) ----------
export function animeCreatures(k) {
  const { W, K, SKIN, SKIN_D, SKIN_L, OUT, ACC, EX, EX2, MARK, GOLD, METAL, METAL_D, GLOW, MOSS, STONE, STONE_D, EYE, line, hline, vline } = k;

  return {
    // Doraemon: blue robot cat with white face/belly, red nose and collar, gold bell, 4D pocket
    doraemon(g) {
      g.ellipse(32, 46, 14, 13, SKIN);
      g.ellipse(33, 47, 10, 10, W);
      g.ellipse(33, 22, 17, 16, SKIN);
      g.ellipse(36, 25, 13, 12, W);
      g.rect(30, 12, 36, 18, W); g.rect(37, 12, 43, 18, W);
      g.rect(33, 14, 34, 16, K); g.rect(39, 14, 40, 16, K);
      g.ellipse(37, 20, 2.5, 2.5, MARK); g.set(36, 19, W);
      vline(g, 37, 23, 32, K);
      for (let x = 27; x <= 47; x++) { const y = 31 + Math.round(((x - 37) / 10) ** 2 * 3); g.set(x, y, K); }
      g.ellipse(37, 33, 5, 2, MARK);
      for (const y of [22, 25, 28]) { hline(g, 42, 50, y, K); hline(g, 24, 31, y, K); }
      g.rect(16, 36, 48, 38, MARK);
      g.ellipse(33, 41, 3, 3, GOLD); hline(g, 30, 36, 41, K); g.set(33, 43, K);
      g.ellipse(33, 50, 6, 3, W); hline(g, 27, 39, 50, K);
      g.ellipse(18, 46, 4, 7, SKIN); g.ellipse(48, 46, 4, 7, SKIN);
      g.ellipse(16, 54, 4, 4, W); g.ellipse(50, 54, 4, 4, W);
      g.ellipse(24, 60, 7, 3, W); g.ellipse(42, 60, 7, 3, W);
      g.rect(10, 52, 12, 54, MARK);
    },
    // Kyubey: white body, red eyes, long ear tufts with gold rings, red oval marks on the back
    kyubey(g) {
      for (let i = 0; i < 16; i++) g.ellipse(14 - i * 0.3, 48 - i * 2.2, 4 - i * 0.12, 3, SKIN);
      g.ellipse(28, 46, 12, 9, SKIN);
      g.ellipse(26, 46, 2, 1.2, MARK); g.ellipse(31, 43, 2, 1.2, MARK);
      for (const x of [20, 26, 32, 36]) g.rect(x, 52, x + 3, 59, SKIN);
      g.ellipse(41, 30, 12, 11, SKIN);
      g.polygon([[33, 22], [37, 18], [33, 10]], SKIN); g.polygon([[46, 18], [50, 22], [52, 10]], SKIN);
      for (let i = 0; i < 18; i++) { g.ellipse(32 - i * 0.2, 36 + i * 1.2, 2.2, 1.6, SKIN); g.ellipse(52 + i * 0.3, 36 + i * 1.2, 2.2, 1.6, SKIN); }
      g.rect(30, 46, 35, 47, GOLD); g.rect(54, 46, 59, 47, GOLD);
      for (let i = 0; i < 6; i++) { g.set(30 - i * 0.2, 50 + i * 1.2, EX2); g.set(56 + i * 0.3, 50 + i * 1.2, EX2); }
      g.rect(38, 27, 41, 31, MARK); g.rect(46, 27, 49, 31, MARK);
      g.set(39, 28, W); g.set(47, 28, W);
      g.set(43, 34, K); g.set(44, 35, K); g.set(45, 34, K);
    },
    // RX-78-2: white armour, blue chest, red waist/feet, yellow V-fin and vents, beam rifle + shield
    gundam(g) {
      g.rect(23, 46, 29, 58, W); g.rect(34, 46, 40, 58, W);
      g.rect(23, 50, 29, 51, METAL_D); g.rect(34, 50, 40, 51, METAL_D);
      g.rect(21, 58, 30, 61, MARK); g.rect(33, 58, 42, 61, MARK);
      g.rect(23, 40, 40, 46, W); g.rect(29, 41, 34, 45, MARK);
      g.rect(21, 26, 42, 39, EX); g.rect(26, 28, 30, 32, GOLD); g.rect(33, 28, 37, 32, GOLD);
      hline(g, 26, 30, 30, K); hline(g, 33, 37, 30, K);
      g.rect(28, 34, 35, 39, MARK);
      g.rect(14, 22, 23, 30, W); g.rect(40, 22, 49, 30, W);
      g.rect(15, 30, 21, 44, W); g.rect(42, 30, 48, 44, W);
      g.rect(15, 44, 21, 47, METAL_D); g.rect(42, 44, 48, 47, METAL_D);
      g.rect(26, 11, 37, 22, W); g.rect(29, 18, 36, 20, MARK); g.rect(29, 15, 36, 16, GLOW);
      g.rect(31, 9, 32, 11, MARK);
      g.polygon([[31, 11], [22, 2], [24, 1], [32, 9]], GOLD); g.polygon([[32, 11], [41, 2], [39, 1], [31, 9]], GOLD);
      // beam rifle
      g.rect(44, 40, 60, 43, METAL_D); g.rect(56, 38, 58, 40, METAL_D); g.rect(46, 43, 48, 47, METAL_D);
      // shield (red/white/yellow cross)
      g.polygon([[4, 22], [16, 22], [16, 44], [10, 52], [4, 44]], MARK);
      g.polygon([[6, 24], [14, 24], [14, 43], [10, 49], [6, 43]], W);
      g.rect(9, 30, 11, 34, GOLD); g.rect(7, 31, 13, 33, GOLD);
    },
    // Evangelion Unit-01: purple armour, green trim, horn, orange shoulder pylons
    eva01(g) {
      g.rect(25, 44, 30, 60, SKIN); g.rect(35, 44, 40, 60, SKIN);
      g.rect(25, 50, 30, 52, ACC); g.rect(35, 50, 40, 52, ACC);
      g.rect(23, 60, 31, 62, SKIN_D); g.rect(34, 60, 42, 62, SKIN_D);
      g.polygon([[24, 26], [41, 26], [38, 44], [27, 44]], SKIN);
      g.rect(27, 30, 38, 33, ACC); g.rect(30, 34, 35, 42, SKIN_D); g.rect(31, 35, 34, 37, GLOW);
      g.polygon([[14, 20], [26, 20], [26, 30], [12, 34]], SKIN); g.polygon([[39, 20], [51, 20], [53, 34], [39, 30]], SKIN);
      g.rect(14, 22, 16, 30, EX); g.rect(49, 22, 51, 30, EX);
      g.rect(16, 30, 21, 48, SKIN); g.rect(44, 30, 49, 48, SKIN); hline(g, 16, 21, 38, ACC); hline(g, 44, 49, 38, ACC);
      g.rect(15, 48, 21, 52, SKIN_D); g.rect(44, 48, 50, 52, SKIN_D);
      g.rect(29, 21, 36, 25, SKIN_D);
      g.polygon([[28, 8], [39, 8], [42, 18], [38, 22], [29, 22], [27, 16]], SKIN);
      g.polygon([[36, 14], [42, 14], [44, 22], [38, 22]], ACC);
      g.rect(36, 15, 41, 16, GLOW); g.rect(39, 15, 41, 16, GOLD);
      g.polygon([[31, 9], [34, 9], [34, -1], [32, 0]], SKIN);
      g.rect(38, 18, 44, 21, ACC);
    },
    // Kurama: nine-tailed fox, red-orange fur, black eye markings, rabbit-long ears
    kurama(g) {
      // nine separate tails fanned out behind, alternating shades so each one reads
      for (let t = 0; t < 9; t++) {
        const a = Math.PI * (0.42 + t * 0.085);
        for (let i = 0; i < 14; i++) {
          const r = 6 + i * 2, bend = Math.sin(i / 4) * 0.25;
          const x = 22 + Math.cos(a + bend) * r, y = 42 - Math.sin(a + bend) * r * 0.95;
          g.ellipse(x, y, 2.6 - i * 0.08, 2.4 - i * 0.08, t % 2 ? SKIN_D : SKIN);
        }
      }
      g.ellipse(32, 44, 16, 11, SKIN);
      g.ellipse(34, 48, 9, 6, SKIN_L);
      for (const x of [20, 28, 38, 44]) { g.rect(x, 50, x + 4, 59, SKIN_D); hline(g, x - 1, x + 5, 60, SKIN_D); for (const dx of [0, 2, 4]) g.set(x + dx, 61, W); }
      g.ellipse(48, 29, 11, 10, SKIN);
      g.polygon([[40, 24], [45, 22], [38, 2]], SKIN); g.polygon([[50, 22], [55, 24], [56, 2]], SKIN);
      g.polygon([[41, 21], [44, 21], [40, 8]], K); g.polygon([[51, 21], [54, 21], [55, 8]], K);
      g.polygon([[54, 28], [63, 32], [62, 36], [54, 36]], SKIN);
      g.rect(61, 31, 63, 32, K);
      g.polygon([[43, 27], [52, 25], [53, 31], [44, 31]], K);
      g.rect(47, 27, 51, 29, GOLD); g.rect(49, 27, 49, 29, K);
      hline(g, 54, 62, 36, W); for (let x = 55; x <= 61; x += 2) g.set(x, 37, W);
      g.rect(50, 34, 55, 34, K);
    },
    // Laputa robot: rust-brown barrel body, long thin arms, tiny head with one eye, moss
    laputaRobot(g) {
      g.rect(25, 46, 29, 60, SKIN_D); g.rect(35, 46, 39, 60, SKIN_D);
      g.rect(22, 60, 30, 62, STONE_D); g.rect(34, 60, 42, 62, STONE_D);
      g.ellipse(32, 36, 14, 13, SKIN);
      g.rect(18, 32, 46, 40, SKIN);
      hline(g, 18, 46, 30, SKIN_D); hline(g, 18, 46, 40, SKIN_D);
      for (let x = 20; x <= 44; x += 4) g.set(x, 35, SKIN_D);
      g.ellipse(32, 20, 6, 6, SKIN);
      g.ellipse(32, 22, 4, 3, SKIN_D);
      g.rect(30, 21, 34, 23, K); g.rect(31, 21, 33, 22, GLOW);
      for (const sx of [-1, 1]) {
        const x0 = 32 + sx * 13;
        line(g, x0, 30, x0 + sx * 6, 44, SKIN_D, 2);
        line(g, x0 + sx * 6, 44, x0 + sx * 7, 58, SKIN_D, 2);
        for (const dx of [-2, 0, 2]) line(g, x0 + sx * 7, 58, x0 + sx * 7 + dx, 61, K);
      }
      for (const [x, y] of [[24, 25], [26, 24], [28, 24], [36, 24], [40, 25], [22, 44], [44, 44], [30, 47]]) g.rect(x, y, x + 2, y + 1, MOSS);
      g.ellipse(41, 15, 2, 1.5, MOSS); g.set(42, 13, MARK);       // the little flower it tends
      g.rect(28, 30, 36, 33, STONE);
    },
    // Totoro: big grey forest spirit, pale chevron belly, pointed ears, wide grin, leaf on head
    totoro(g) {
      g.polygon([[24, 15], [28, 13], [25, 0]], SKIN); g.polygon([[38, 13], [42, 15], [41, 0]], SKIN);
      for (let y = 12; y <= 60; y++) {
        const t = (y - 12) / 48;
        const half = 13 + Math.sin(Math.min(1, t * 1.3) * Math.PI / 2) * 13;
        for (let x = Math.round(33 - half); x <= Math.round(33 + half); x++) g.set(x, y, SKIN);
      }
      g.ellipse(33, 46, 17, 14, EX2);
      for (const [cx, cy] of [[27, 38], [33, 37], [39, 38], [24, 44], [30, 43], [36, 43], [42, 44]]) {
        g.set(cx - 1, cy, SKIN); g.set(cx, cy - 1, SKIN); g.set(cx + 1, cy, SKIN);
      }
      g.rect(22, 19, 27, 24, W); g.rect(39, 19, 44, 24, W);
      g.rect(24, 20, 26, 23, K); g.rect(40, 20, 42, 23, K);
      g.ellipse(33, 21, 2.5, 1.2, K);
      hline(g, 25, 41, 27, K); g.set(24, 26, K); g.set(42, 26, K);
      for (let x = 27; x <= 39; x += 3) g.set(x, 28, W);
      for (const y of [22, 25]) { hline(g, 11, 18, y, SKIN_D); hline(g, 48, 55, y, SKIN_D); }
      g.ellipse(9, 40, 4, 10, SKIN); g.ellipse(57, 40, 4, 10, SKIN);
      for (const x of [6, 9, 12]) g.set(x, 50, W); for (const x of [54, 57, 60]) g.set(x, 50, W);
      g.ellipse(22, 61, 6, 2, SKIN_D); g.ellipse(44, 61, 6, 2, SKIN_D);
      g.ellipse(36, 4, 5, 2.5, MOSS); vline(g, 33, 4, 12, MOSS);
    },
  };
}
