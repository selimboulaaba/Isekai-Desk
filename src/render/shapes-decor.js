// Decoration shapes (32x32 art). Palette: 1 main colour, 2 accent, 4 white, 5 dark, 6 light,
// 7 light accent, 8 outline, 9 shade, plus fixed colours 10+ (see DECOR_COLORS).

export const DECOR_COLORS = {
  10: '#8a5a32', 11: '#5e3a1e', 12: '#d8343c', 13: '#f4f0e8', 14: '#22202a',
  15: '#ffcf3a', 16: '#ffb0cc', 17: '#4caf50', 18: '#ff9a1f', 19: '#9aa3ad',
  20: '#3a6ad8', 21: '#2a5a3a', 22: '#e8c070', 23: '#1a1a24',
  // extra material ramp for the 64x64 prop art
  24: '#8c1c24', 25: '#c9b48f', 26: '#7a5a2a', 27: '#8fd86a', 28: '#22408a',
  29: '#b8862a', 30: '#f0c8a0', 31: '#6a6a7a', 32: '#b07a42', 33: '#3a2414',
  34: '#e85a4a', 35: '#ffe6a8', 36: '#b05a10',
};

// ---------- decor shapes ----------
export const DECOR = {
  plant(g, rng) {
    const stalks = 3 + Math.floor(rng() * 2);
    for (let s = 0; s < stalks; s++) {
      const bx = 9 + s * (14 / stalks) + rng() * 3;
      const h = 14 + rng() * 14;
      for (let i = 0; i < h; i++) {
        const y = 31 - i;
        const x = bx + Math.sin(i * 0.35 + s) * 1.6;
        g.set(x, y, 1);
        if (i % 4 === 1 && i > 3) g.set(x + (i % 8 < 4 ? 1 : -1), y, 6);
      }
    }
  },
  rock(g, rng) {
    g.ellipse(14, 26, 10, 6.5, 1);
    g.ellipse(24, 28, 5, 4, 1);
    g.shade();
    g.set(10, 22, 6); g.set(11, 22, 6); g.set(12, 21, 6);
  },
  shell(g) {
    for (let a = 0; a <= 180; a += 2) {
      for (let r = 0; r <= 10; r++) {
        const rad = (a * Math.PI) / 180;
        g.set(16 + Math.cos(rad) * r, 29 - Math.sin(rad) * r * 0.9, a % 20 < 3 ? 9 : 1);
      }
    }
    g.rect(14, 29, 18, 30, 9);
  },
  coral(g, rng) {
    const branch = (x, y, len, ang, depth) => {
      for (let i = 0; i < len; i++) {
        x += Math.cos(ang); y -= Math.sin(ang);
        g.set(x, y, 1); g.set(x + 1, y, 1);
      }
      g.set(x, y - 1, 6);
      if (depth > 0) {
        branch(x, y, len * 0.7, ang + 0.5 + rng() * 0.3, depth - 1);
        branch(x, y, len * 0.7, ang - 0.5 - rng() * 0.3, depth - 1);
      }
    };
    branch(15, 31, 7, Math.PI / 2, 2);
  },
  castle(g) {
    g.rect(9, 15, 23, 31, 1);
    g.rect(6, 9, 11, 31, 1); g.rect(21, 9, 26, 31, 1);
    for (const x of [6, 9, 21, 24]) g.rect(x, 7, x + 1, 8, 1);
    for (const x of [12, 16, 20]) g.rect(x, 13, x + 1, 14, 1);
    g.rect(14, 24, 18, 31, 5); g.set(14, 24, 1); g.set(18, 24, 1);
    g.rect(8, 13, 9, 15, 5); g.rect(23, 13, 24, 15, 5);
    g.shade();
  },
  crystal(g) {
    const shard = (cx, h, w) => {
      for (let y = 0; y < h; y++) {
        const half = y < 3 ? y * (w / 3) : w;
        for (let x = Math.round(cx - half); x <= Math.round(cx + half); x++) g.set(x, 31 - h + y, x < cx ? 6 : 1);
      }
    };
    shard(16, 20, 3); shard(10, 12, 2); shard(22, 14, 2);
  },
  chest(g) {
    g.rect(7, 19, 25, 30, 1);
    g.rect(7, 15, 25, 18, 6);
    g.rect(7, 22, 25, 22, 9); g.rect(11, 15, 12, 30, 9); g.rect(20, 15, 21, 30, 9);
    g.rect(15, 20, 17, 23, 2);
  },
  mushroom(g, rng) {
    g.rect(14, 20, 18, 31, 7);
    g.ellipse(16, 19, 11, 7, 1);
    for (let y = 19; y < 27; y++) for (let x = 0; x < 32; x++) if (g.get(x, y) === 1) g.set(x, y, 0);
    g.rect(14, 19, 18, 31, 7);
    for (let i = 0; i < 6; i++) g.ellipse(8 + rng() * 16, 13 + rng() * 5, 1.2, 1.2, 4);
    g.shade();
  },
  // ----- space props -----
  crater(g) {
    g.ellipse(16, 28, 14, 4, 1);
    g.ellipse(16, 27.5, 8, 2.2, 9);
    g.set(8, 25, 6); g.set(9, 25, 6); g.set(22, 25, 6);
  },
  satellite(g) {
    g.rect(15, 18, 16, 31, 9);
    g.rect(11, 29, 20, 31, 1);
    g.polygon([[6, 8], [26, 6], [22, 17], [10, 18]], 1);
    g.polygon([[9, 10], [23, 9], [20, 15], [11, 16]], 6);
    g.rect(15, 11, 17, 13, 2);
    g.rect(16, 3, 16, 10, 9); g.set(16, 2, 2);
  },
  rover(g) {
    g.rect(7, 18, 25, 24, 1);
    g.rect(9, 14, 17, 17, 6);
    g.rect(20, 12, 21, 17, 9); g.rect(19, 10, 23, 12, 2);
    for (const x of [9, 16, 23]) { g.ellipse(x, 27, 3, 3, 5); g.set(x, 27, 9); }
    g.rect(8, 20, 24, 20, 9);
  },
  flag(g) {
    g.rect(10, 4, 11, 31, 9);
    g.rect(12, 4, 25, 12, 2);
    g.rect(12, 7, 25, 8, 1);
    g.ellipse(10.5, 30, 4, 1.5, 1);
  },
  antenna(g) {
    g.polygon([[12, 31], [15, 8], [17, 8], [20, 31]], 9);
    g.polygon([[13, 31], [15.5, 10], [16.5, 10], [19, 31]], 0);
    for (let y = 12; y < 31; y += 5) g.rect(13 + (31 - y) / 9, y, 19 - (31 - y) / 9, y, 1);
    g.ellipse(16, 6, 2.2, 2.2, 2);
  },

  // ----- canon anime props -----
  // Team 7's three training posts (Naruto)
  posts(g) {
    for (const [x, h] of [[5, 20], [14, 24], [23, 18]]) {
      g.rect(x, 31 - h, x + 4, 31, 10); g.rect(x, 31 - h, x, 31, 11);
      g.ellipse(x + 2, 31 - h, 2.5, 1, 22);
    }
    g.rect(14, 12, 18, 14, 13); g.rect(14, 18, 18, 20, 13);   // rope bindings
  },
  // the four-star Dragon Ball
  dragonball(g) {
    g.ellipse(16, 20, 10, 10, 18);
    g.ellipse(13, 16, 4, 3, 15); g.rect(11, 14, 12, 15, 13);
    for (const [x, y] of [[13, 19], [19, 19], [13, 24], [19, 24]]) { g.set(x, y, 12); g.set(x - 1, y, 12); g.set(x + 1, y, 12); g.set(x, y - 1, 12); g.set(x, y + 1, 12); }
    g.ellipse(16, 31, 8, 1, 9);
  },
  // Luffy's straw hat
  strawhat(g) {
    g.ellipse(16, 25, 15, 4, 11);
    g.ellipse(16, 24, 14, 3.5, 22);
    g.ellipse(16, 18, 8, 7, 22);
    for (let y = 18; y < 32; y++) for (let x = 0; x < 32; x++) if (g.get(x, y) === 22 && y > 24) g.set(x, y, 22);
    g.rect(8, 19, 24, 21, 12);
    for (let x = 3; x <= 29; x += 3) g.set(x, 25, 10);
    for (let x = 10; x <= 22; x += 3) g.set(x, 14, 10);
  },
  // Luffy's wanted poster
  poster(g) {
    g.rect(5, 2, 26, 30, 22); g.rect(6, 3, 25, 29, 13);
    // WANTED
    for (const [x, bits] of [[7, '101101111111'], [11, '010101111101'], [15, '101111111101'], [19, '111010010010'], [23, '110101101110']]) {
      for (let i = 0; i < 12; i++) if (bits[i] === '1') g.set(x + (i % 3), 4 + Math.floor(i / 3), 14);
    }
    g.rect(8, 9, 23, 21, 19);
    g.ellipse(15.5, 16, 4.5, 4.5, 16);                 // grinning face under the hat
    g.ellipse(15.5, 12, 7, 1.4, 15); g.ellipse(15.5, 11, 4, 2, 15); g.rect(12, 11, 19, 11, 12);
    g.rect(13, 15, 13, 15, 14); g.rect(18, 15, 18, 15, 14); g.rect(13, 18, 18, 18, 14);
    g.rect(8, 23, 23, 24, 14); g.rect(10, 26, 21, 27, 10);
  },
  // Poké Ball
  pokeball(g) {
    g.ellipse(16, 21, 10, 10, 4);
    for (let y = 11; y <= 20; y++) for (let x = 0; x < 32; x++) if (g.get(x, y) === 4) g.set(x, y, 12);
    g.rect(6, 20, 26, 22, 14);
    g.ellipse(16, 21, 3.5, 3.5, 14); g.ellipse(16, 21, 2, 2, 4);
    g.rect(10, 13, 12, 14, 13);
  },
  // Soot sprites carrying konpeito (Spirited Away)
  soot(g) {
    for (const [x, y, r] of [[8, 25, 5], [18, 26, 4.5], [25, 20, 4]]) {
      g.ellipse(x, y, r, r, 23);
      for (let a = 0; a < 12; a++) g.set(x + Math.cos(a / 2) * (r + 1), y + Math.sin(a / 2) * (r + 1), 23);
      g.rect(x - 2, y - 1, x - 1, y, 4); g.rect(x + 1, y - 1, x + 2, y, 4);
      g.set(x - 1, y - 1, 14); g.set(x + 2, y - 1, 14);
    }
    g.rect(14, 18, 16, 20, 16); g.rect(23, 13, 25, 15, 15); g.rect(4, 17, 6, 19, 20);
  },
  // Totoro bus stop with the umbrella hanging off it
  busstop(g) {
    g.rect(15, 8, 16, 31, 19); g.rect(13, 30, 18, 31, 14);
    g.ellipse(15.5, 7, 6, 5, 4); g.ellipse(15.5, 7, 4.5, 3.5, 20);
    g.rect(12, 6, 19, 7, 4);
    g.rect(10, 13, 21, 18, 13); g.rect(11, 14, 20, 14, 14); g.rect(11, 16, 17, 16, 14);
    // black umbrella hooked on the pole
    g.polygon([[18, 20], [27, 22], [26, 24], [18, 22]], 23); g.rect(22, 22, 23, 29, 10); g.set(21, 29, 10);
  },
  // Survey Corps banner: Wings of Freedom
  wingsflag(g) {
    g.rect(5, 2, 6, 31, 11); g.ellipse(5.5, 2, 1.5, 1.5, 15);
    g.rect(7, 4, 27, 22, 21);
    g.polygon([[10, 19], [10, 9], [16, 6], [16, 18]], 4);
    g.polygon([[17, 18], [17, 6], [24, 9], [24, 19]], 20);
    for (let y = 9; y <= 17; y += 3) { g.set(11, y, 21); g.set(23, y, 4); }
    g.polygon([[7, 22], [17, 22], [12, 26]], 21); g.polygon([[17, 22], [27, 22], [22, 26]], 21);
  },
  // No-Face (Spirited Away)
  noface(g) {
    g.polygon([[10, 31], [11, 10], [16, 3], [21, 10], [22, 31]], 23);
    g.ellipse(16, 10, 5, 6, 4);
    g.rect(13, 9, 14, 9, 14); g.rect(18, 9, 19, 9, 14);
    g.set(13, 7, 12); g.set(18, 7, 12); g.set(13, 11, 9); g.set(18, 11, 9);
    g.rect(15, 14, 17, 14, 14);
    g.rect(8, 22, 10, 23, 15); g.rect(7, 23, 9, 24, 15);     // gold nuggets in hand
  },

  // ----- anime props (use fixed colours 10+) -----
  ramenstand(g) {
    g.rect(4, 8, 27, 10, 12);                       // roof cloth
    for (let x = 4; x <= 27; x += 4) g.rect(x, 7, x + 1, 7, 12);
    g.rect(5, 11, 6, 30, 10); g.rect(25, 11, 26, 30, 10);
    for (let i = 0; i < 4; i++) { g.rect(8 + i * 4, 11, 10 + i * 4, 16, 13); g.set(9 + i * 4, 13, 14); }  // noren
    g.rect(4, 21, 27, 23, 10); g.rect(5, 24, 26, 30, 11);
    g.rect(8, 19, 11, 20, 13); g.rect(18, 19, 21, 20, 13);  // bowls
    g.rect(14, 2, 17, 6, 12); g.rect(15, 3, 16, 5, 13);    // lantern
  },
  bowl(g) {
    g.ellipse(16, 22, 11, 3, 13);
    g.ellipse(16, 22, 9, 2, 18);
    g.polygon([[5, 23], [27, 23], [23, 30], [9, 30]], 12);
    g.rect(10, 26, 22, 26, 13);
    g.rect(19, 9, 20, 22, 10); g.rect(22, 8, 23, 22, 10);
    g.ellipse(12, 21, 2.5, 1, 13); g.set(12, 21, 16); g.set(13, 21, 16);  // naruto fishcake
    g.rect(15, 20, 18, 21, 15); g.rect(20, 21, 22, 21, 17);             // egg + scallion
  },
  tree(g, rng, sp) {
    g.rect(14, 18, 17, 31, 10); g.rect(14, 18, 14, 31, 11);
    g.rect(11, 24, 14, 25, 10);
    for (let i = 0; i < 7; i++) g.ellipse(9 + rng() * 14, 7 + rng() * 10, 4.5, 4, 1);
    for (let i = 0; i < 9; i++) g.set(7 + rng() * 18, 5 + rng() * 14, sp?.accent ? 2 : 6);
  },
  torii(g) {
    g.rect(2, 6, 29, 8, 12); g.rect(1, 5, 30, 5, 14);
    g.rect(5, 12, 26, 13, 12);
    g.rect(8, 9, 10, 31, 12); g.rect(21, 9, 23, 31, 12);
    g.rect(15, 9, 16, 12, 12);
    g.rect(7, 29, 11, 31, 14); g.rect(20, 29, 24, 31, 14);
  },
  lantern(g) {
    g.rect(15, 2, 16, 6, 14);
    g.ellipse(16, 13, 6, 7, 12);
    g.rect(12, 6, 19, 6, 14); g.rect(12, 20, 19, 20, 14);
    for (let y = 9; y <= 17; y += 3) g.rect(11, y, 21, y, 11);
    g.rect(15, 21, 16, 31, 10); g.rect(12, 30, 19, 31, 11);
    g.set(14, 11, 15); g.set(14, 12, 15);
  },
  daruma(g) {
    g.ellipse(16, 21, 9, 9.5, 12);
    g.ellipse(16, 18, 5.5, 4.5, 13);
    g.rect(13, 17, 14, 18, 14); g.rect(18, 17, 19, 18, 14);
    g.rect(15, 20, 17, 20, 14);
    g.rect(10, 25, 22, 26, 15);
  },
  luckycat(g) {
    g.ellipse(16, 23, 8, 7, 13);
    g.ellipse(16, 13, 7, 6, 13);
    g.polygon([[10, 10], [13, 8], [11, 4]], 13); g.polygon([[19, 8], [22, 10], [21, 4]], 13);
    g.set(11, 7, 16); g.set(21, 7, 16);
    g.rect(22, 9, 24, 15, 13);
    g.rect(13, 13, 13, 14, 14); g.rect(19, 13, 19, 14, 14);
    g.rect(11, 18, 21, 18, 12); g.ellipse(16, 20, 1.6, 1.6, 15);
    g.ellipse(16, 25, 3.5, 2.5, 15);
  },
  poster(g) {
    g.rect(6, 4, 25, 29, 13); g.rect(7, 5, 24, 28, 15);
    g.rect(9, 6, 22, 8, 14);
    g.rect(10, 10, 21, 20, 13); g.ellipse(15.5, 15, 3, 3, 10); g.rect(12, 18, 19, 20, 12);
    g.rect(9, 22, 22, 23, 14); g.rect(11, 25, 20, 26, 14);
  },
  dummy(g) {
    g.rect(14, 4, 18, 31, 10); g.rect(14, 4, 14, 31, 11);
    g.rect(8, 11, 24, 13, 10); g.rect(9, 19, 23, 21, 10);
    g.ellipse(16, 5, 3, 2.5, 10);
    g.rect(13, 14, 19, 17, 13);
  },
  barrel(g) {
    g.ellipse(16, 22, 8, 9, 10);
    for (let y = 13; y < 32; y++) for (let x = 0; x < 32; x++) if (g.get(x, y) === 10 && x % 4 === 0) g.set(x, y, 11);
    g.rect(8, 16, 24, 16, 19); g.rect(8, 27, 24, 27, 19);
    g.ellipse(16, 13.5, 7, 1.6, 11);
  },
  sign(g) {
    g.rect(15, 10, 16, 31, 10);
    g.polygon([[5, 6], [24, 6], [28, 9], [24, 12], [5, 12]], 10);
    g.rect(8, 8, 21, 8, 11); g.rect(8, 10, 18, 10, 11);
    g.rect(13, 30, 18, 31, 11);
  },
};
