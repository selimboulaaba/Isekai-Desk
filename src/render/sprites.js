// Sprite bank: procedural pixel-art generator + optional PNG sprites from the theme.
//
// Art pipeline v2: every sprite is authored at its final on-screen resolution
// (1 art pixel = 1 CSS pixel at the default zoom). Characters are 64x64, props
// and creatures are 64x64, and "large" variants are rendered at 128x128 — which
// means the renderer never has to resample (and therefore never destroys) a
// single art pixel.
//
// Variants are palette recolours of one base sprite (like the original art):
// variant = f(species, grade, index) -> hue/saturation/lightness transform.

import { hashString, mulberry32 } from '../core/rng.js';
import { Grid, renderGrid, hsl, adjust, ramp, ink, mix, hslToHex, hexToRgb, rgbToHsl } from './pixel.js';
import { SHAPES } from './shapes-creatures.js';
import { DECOR, DECOR_COLORS } from './shapes-decor.js';
import { DECOR64 } from './shapes-decor64.js';
import { CHARACTER_SHAPES, characterPalette } from './shapes-characters.js';
import { parseVariantId } from '../core/catalog.js';

export const ART_SIZE = 64;          // native art resolution of every sprite

// Curated colourways for outfit skins: soft, wearable tones. A skin aims the outfit's main
// colour at one of these hues and caps saturation (never boosts it), so no skin turns neon.
// `s` is the saturation ceiling for the most saturated pixel; the rest scale with it.
export const COLOURWAYS = [
  { name: 'Sakura', h: 350, s: 0.5 },
  { name: 'Brick', h: 10, s: 0.5 },
  { name: 'Rust', h: 24, s: 0.55 },
  { name: 'Honey', h: 40, s: 0.58 },
  { name: 'Olive', h: 75, s: 0.32 },
  { name: 'Sage', h: 135, s: 0.3 },
  { name: 'Teal', h: 178, s: 0.38 },
  { name: 'Steel', h: 205, s: 0.38 },
  { name: 'Navy', h: 222, s: 0.5 },
  { name: 'Indigo', h: 245, s: 0.45 },
  { name: 'Lavender', h: 268, s: 0.38 },
  { name: 'Plum', h: 295, s: 0.35 },
  { name: 'Berry', h: 330, s: 0.45 },
  { name: 'Charcoal', h: 220, s: 0.08 },
];

// Skin 0 at 1 star is the character's own colours. Every other skin gets a colourway; one
// character never repeats a colourway within a star tier. 5-star skins are "luminescent":
// a warm gold, still capped so it glows softly instead of glaring.
export function variantTransform(speciesId, grade, index) {
  if (grade === 0 || (grade <= 1 && index === 0)) return { dh: 0, ds: 1, dl: 0, gold: false, target: null };
  if (grade >= 5) return { dh: 0, ds: 1, dl: 0.03, gold: true, target: 42, satCap: 0.62 };
  const order = COLOURWAYS.map((_, i) => i);
  const rng = mulberry32(hashString(`${speciesId}:colourways`));
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const cw = COLOURWAYS[order[(grade * 5 + index) % order.length]];
  const lift = mulberry32(hashString(`${speciesId}:${grade}:${index}`))();
  return {
    dh: 0, ds: 1, gold: false,
    target: cw.h,
    satCap: cw.s * (grade >= 3 ? 1.1 : 1), // rarer skins are a touch richer, never louder
    dl: (lift - 0.5) * 0.06,
    colourway: cw.name,
  };
}

// Procedural sprites have one known outfit colour: turn the colourway into a plain
// hue/saturation shift from it.
function proceduralTransform(t, sprite) {
  if (t.target == null) return t;
  const [bh, bs] = hsl(sprite.outfit ?? sprite.color ?? '#4a9ad8');
  return { ...t, dh: t.target - bh, ds: Math.min(1, t.satCap / Math.max(bs, 0.01)) };
}

function tint(hex, t) {
  return hslToHex(adjust(hsl(hex), t));
}

// Nine-slot creature / prop palette, built as a real ramp so shading steps read
// as one material instead of four unrelated colours.
function makePalette(sprite, t) {
  const baseHex = tint(sprite.color ?? '#4a9ad8', t);
  const accentHex = tint(sprite.accent ?? sprite.color ?? '#4a9ad8', t);
  const r = ramp(baseHex, 7);
  const a = ramp(accentHex, 5);
  const accent = t.gold ? '#ffd84a' : a[2];
  return {
    1: r[3],                       // body
    2: accent,                     // accent / pattern
    3: r[1],                       // fin / secondary
    4: '#ffffff',                  // eye white, belly white
    5: ink(baseHex, 0.72),         // dark line (eyes, mouth)
    6: r[5],                       // highlight
    7: t.gold ? '#fff2b8' : r[4],  // belly
    8: ink(baseHex, 0.66),         // outline
    9: r[0],                       // core shadow
  };
}

// Variant recolour for PNG sprites. Skin, near-greys (white, black, metal)
// and the dark outline keep their colour so faces stay faces. The bundled
// sprites tag skin with alpha 254 (tools/import_designs.py); other PNGs fall
// back to a skin-tone guess.
function recolorPixels(ctx, w, h, t) {
  const data = ctx.getImageData(0, 0, w, h);
  const d = data.data;
  let tagged = false;
  for (let i = 3; i < d.length; i += 4) if (d[i] === 254) { tagged = true; break; }
  // the pixels a skin may change: clothes and hair (not skin, near-greys or dark linework)
  const px = [];
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const [hh, s, l] = rgbToHsl([d[i], d[i + 1], d[i + 2]]);
    const skin = tagged ? d[i + 3] === 254 : hh >= 12 && hh <= 45 && s >= 0.3 && l >= 0.55 && l <= 0.9;
    if (skin || s < 0.18 || l < 0.13) continue;
    px.push([i, hh, s, l]);
  }
  if (!px.length) return;
  // the outfit's main colour: the strongest hue, weighted by saturation
  const bins = new Array(36).fill(0);
  for (const [, hh, s] of px) bins[Math.floor((((hh % 360) + 360) % 360) / 10)] += s;
  const main = bins.indexOf(Math.max(...bins)) * 10 + 5;
  // scale saturation so the most saturated pixel lands on the colourway's ceiling
  const sats = px.map((p) => p[2]).sort((a, b) => a - b);
  const top = sats[Math.floor(sats.length * 0.9)] || 0.5;
  const k = Math.min(1, (t.satCap ?? 1) / top);
  for (const [i, hh, s, l] of px) {
    // shift every hue together (keeps the outfit's own colour harmony), pull hard toward gold for 5 stars
    let nh = hh + (t.target - main);
    if (t.gold) nh = t.target + ((((hh - main) % 360) + 540) % 360 - 180) * 0.15;
    const ns = s * k;
    const nl = Math.max(0.08, Math.min(0.94, l + (t.dl ?? 0)));
    const rgb = hexToRgb(hslToHex([nh, ns, nl]));
    d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
  }
  ctx.putImageData(data, 0, 0);
}

// Luminescent variants (5-star) get a warmer, brighter ramp.
function glowAccent(pal, t) {
  if (!t.gold) return pal;
  return { ...pal, 2: '#ffd84a', 6: '#fff2b8', 7: '#ffeaa0' };
}


export class SpriteBank {
  constructor(catalog, baseUrl) {
    this.catalog = catalog;
    this.baseUrl = baseUrl;
    this.cache = new Map();
    this.images = new Map();
    this.urls = new Map();
  }

  async preload() {
    const theme = this.catalog.theme;
    const defs = [theme.basic, ...theme.species, ...(theme.decorations ?? [])].map((d) => [d.id, d.sprite]);
    // rookie looks (one per world) are keyed "<basicId>#<world index>"
    (theme.stages ?? []).forEach((st, i) => { if (st.rookie) defs.push([`${theme.basic.id}#${i}`, st.rookie.sprite]); });
    await Promise.all(defs.filter(([, sprite]) => sprite?.file).map(([key, sprite]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { this.images.set(key, img); resolve(); };
      img.onerror = () => { console.warn('Missing sprite', sprite.file); resolve(); };
      img.src = new URL(sprite.file, this.baseUrl).href;
    })));
  }

  // PNG sprites are authored at 32 or 64 and scaled up with nearest-neighbour
  // so they sit on the same art-pixel grid. Variants recolour the clothes and
  // hair like the procedural sprites do, but leave skin and linework alone.
  fromImage(img, t, large) {
    const native = img.width || ART_SIZE;
    const fit = native <= 32 ? 2 : 1;
    const scale = fit * (large ? 2 : 1);
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(native * scale));
    c.height = Math.max(1, Math.round((img.height || native) * scale));
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, c.width, c.height);
    if (t.target != null) recolorPixels(ctx, c.width, c.height, t);
    return c;
  }

  entity(variantId) {
    const key = `e:${variantId}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const { speciesId, grade, index } = parseVariantId(variantId);
    const base = this.catalog.species.get(speciesId);
    // rookies: each world has its own look (variant index = world index)
    const species = base.basic && base.looks?.[index] ? { ...base, sprite: base.looks[index].sprite } : base;
    const t = variantTransform(speciesId, grade, index);
    let canvas;
    const imageKey = base.basic && base.looks?.[index] ? `${speciesId}#${index}` : speciesId;
    if (this.images.has(imageKey)) {
      canvas = this.fromImage(this.images.get(imageKey), t, species.large);
    } else {
      const shape = species.sprite.shape ?? 'fish';
      const isCharacter = !!CHARACTER_SHAPES[shape];
      const g = new Grid(ART_SIZE, ART_SIZE);
      const rng = mulberry32(hashString(speciesId));
      let palette;
      if (isCharacter) { // anime characters: variants recolour the outfit only
        CHARACTER_SHAPES[shape](g, species.sprite, rng);
        palette = characterPalette(species.sprite, proceduralTransform(t, species.sprite));
      } else {
        (SHAPES[shape] ?? SHAPES.fish)(g, species.sprite, rng);
        palette = glowAccent(makePalette(species.sprite, proceduralTransform(t, species.sprite)), t);
      }
      g.outline(palette.outline ?? 8);
      canvas = renderGrid(g, palette, species.large ? 2 : 1);
    }
    this.cache.set(key, canvas);
    return canvas;
  }

  // Display multiplier for a cached entity image. The art is already at final
  // resolution, so this is always 1 (kept for API compatibility).
  scaleFor() { return 1; }

  decor(decorId) {
    const key = `d:${decorId}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const def = this.catalog.decorations.get(decorId);
    let canvas;
    if (this.images.has(decorId)) {
      canvas = this.fromImage(this.images.get(decorId), { dh: 0, ds: 1, dl: 0 }, false);
    } else {
      const pal = glowAccent(makePalette({ color: def.sprite.color, accent: def.sprite.accent ?? '#ffd34a' }, { dh: 0, ds: 1, dl: 0 }), { gold: false });
      const palette = { ...pal, ...DECOR_COLORS, outline: pal[8] };
      if (DECOR64[def.sprite.shape]) {
        // props are authored natively at 64x64 so they share the character grid
        const g = new Grid(ART_SIZE, ART_SIZE);
        DECOR64[def.sprite.shape](g, mulberry32(hashString(decorId)), def.sprite);
        g.outline(8);
        canvas = renderGrid(g, palette, 1);
      } else {
        // legacy 32x32 shapes are upscaled with nearest-neighbour
        const g = new Grid(32, 32);
        (DECOR[def.sprite.shape] ?? DECOR.rock)(g, mulberry32(hashString(decorId)), def.sprite);
        g.outline(8);
        canvas = renderGrid(g, palette, 2);
      }
    }
    this.cache.set(key, canvas);
    return canvas;
  }

  // Data URL for <img> thumbnails in the UI.
  url(kind, id) {
    const key = `${kind}:${id}`;
    if (!this.urls.has(key)) this.urls.set(key, (kind === 'd' ? this.decor(id) : this.entity(id)).toDataURL());
    return this.urls.get(key);
  }
}
