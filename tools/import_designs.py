"""Turn AI-generated chibi renders into 64x64 game sprites.

The source images (new designs/*.png) are 1536x1536 RGBA renders of pixel art
with an LED-grid overlay, a soft glow halo and a watermark in the top-left
corner. This script:
  1. drops the glow (alpha threshold) and the watermark,
  2. fits the character into a 64x64 cell (feet on the bottom row, centred),
  3. samples each output pixel from its source block, ignoring the darker
     grid-line pixels so colours stay clean,
  4. quantises to a small palette and adds a 1px tinted outline, matching the
     procedural sprites.

Usage: python tools/import_designs.py
Writes themes/isekai-desk/sprites/<slug>.png for every entry in MAP.
"""
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'new designs')
DST = os.path.join(ROOT, 'themes', 'isekai-desk', 'sprites')

SIZE = 64
CONTENT = 62          # tallest/widest the character may be (room for the outline)
COLORS = 40           # palette size after quantisation

# source file -> sprite slug
# The game expects every sprite to face right (it mirrors them when walking
# left). These designs were drawn turned to the left, so they are mirrored on
# import. Front-facing designs (Doraemon, Ochaco, Gundam, ...) are left alone.
FACING_LEFT = {
    'rookie-deckhand', 'rookie-genin', 'rookie-kame', 'rookie-trainer', 'rookie-ua',
    'rookie-student', 'rookie-yuna', 'rookie-trainee', 'rookie-cadet', 'rookie-pilot',
    'sakura', 'usopp', 'kiki', 'kyubey', 'nami', 'rei', 'luffy',
}

MAP = {
    'Deckhand Chibi Pixel Sprite.png': 'rookie-deckhand',
    'Genin Chibi Pixel Sprite.png': 'rookie-genin',
    'Kame Pupil Chibi Pixel Sprite.png': 'rookie-kame',
    'Pallet Town Trainer Chibi Pixel Sprite.png': 'rookie-trainer',
    'UA Pupil Chibi Pixel Sprite.png': 'rookie-ua',
    'Rural Japanese School Student Chibi Sprite.png': 'rookie-student',
    'Yuna, Aburaya Attendant.png': 'rookie-yuna',
    'Demon Slayer Trainee Chibi Sprite.png': 'rookie-trainee',
    'Shiganshina Cadet Sprite.png': 'rookie-cadet',
    'Tokyo-3 Pilot Chibi Sprite.png': 'rookie-pilot',
    'Sakura Chibi Pixel Sprite.png': 'sakura',
    'Usopp Chibi Pixel Sprite.png': 'usopp',
    'Kiki Chibi Pixel Sprite.png': 'kiki',
    'Doraemon Chibi Pixel Sprite.png': 'doraemon',
    'Kyubey Chibi Pixel Sprite.png': 'kyubey',
    'Ochaco Chibi Pixel Sprite.png': 'ochaco',
    'Nami Chibi Pixel Sprite.png': 'nami',
    'Rei Chibi Pixel Sprite.png': 'rei',
    'Gundam Chibi Pixel Sprite.png': 'gundam',
    'Luffy Chibi Pixel Sprite.png': 'luffy',
    # Not generated yet: until these files exist, tools/derive_roster.py
    # builds the sprite from the closest design instead. See new designs/PROMPTS.md.
    'Rock Lee Chibi Pixel Sprite.png': 'rock-lee',
    'Natsu Chibi Pixel Sprite.png': 'natsu',
    'Inuyasha Chibi Pixel Sprite.png': 'inuyasha',
    'Usagi Chibi Pixel Sprite.png': 'usagi',
    'Edward Chibi Pixel Sprite.png': 'edward',
    'Gon Chibi Pixel Sprite.png': 'gon',
    'Winry Chibi Pixel Sprite.png': 'winry',
    'Megumin Chibi Pixel Sprite.png': 'megumin',
    'Ash Chibi Pixel Sprite.png': 'ash',
    'Eren Chibi Pixel Sprite.png': 'eren',
    'Nezuko Chibi Pixel Sprite.png': 'nezuko',
    'Kakashi Chibi Pixel Sprite.png': 'kakashi',
    'Rem Chibi Pixel Sprite.png': 'rem',
    'Tanjiro Chibi Pixel Sprite.png': 'tanjiro',
    'Deku Chibi Pixel Sprite.png': 'deku',
    'Mikasa Chibi Pixel Sprite.png': 'mikasa',
    'Zoro Chibi Pixel Sprite.png': 'zoro',
    'Gojo Chibi Pixel Sprite.png': 'gojo',
    'Emilia Chibi Pixel Sprite.png': 'emilia',
    'Levi Chibi Pixel Sprite.png': 'levi',
    'Laputa Bot Chibi Pixel Sprite.png': 'laputa-bot',
    'Ichigo Chibi Pixel Sprite.png': 'ichigo',
    'Saber Chibi Pixel Sprite.png': 'saber',
    'Goku Chibi Pixel Sprite.png': 'goku',
    'Naruto Chibi Pixel Sprite.png': 'naruto',
    'Eva-01 Chibi Pixel Sprite.png': 'eva-01',
    'Kurama Chibi Pixel Sprite.png': 'kurama',
    'Kirito Chibi Pixel Sprite.png': 'kirito',
    'Totoro Chibi Pixel Sprite.png': 'totoro',
}


def find_source(name):
    """The design file, accepting a .jpg/.jpeg/.webp download of the same name."""
    base = os.path.splitext(name)[0]
    for ext in ('.png', '.jpg', '.jpeg', '.webp'):
        path = os.path.join(SRC, base + ext)
        if os.path.exists(path):
            return path
    return None


def key_background(rgb):
    """Mask of the subject in an image with a flat (or checkerboard) light background.

    Floods in from the border through light, near-grey pixels, so white or
    grey-checker "fake transparency" backgrounds are removed while white parts
    inside the outlined character are kept.
    """
    mx, mn = rgb.max(2), rgb.min(2)
    bg_like = (mn > 175) & (mx - mn < 28)
    h, w = bg_like.shape
    bg = np.zeros_like(bg_like)
    bg[0, :] = bg_like[0, :]; bg[-1, :] = bg_like[-1, :]; bg[:, 0] = bg_like[:, 0]; bg[:, -1] = bg_like[:, -1]
    while True:
        g = bg.copy()
        g[1:] |= bg[:-1]; g[:-1] |= bg[1:]; g[:, 1:] |= bg[:, :-1]; g[:, :-1] |= bg[:, 1:]
        g &= bg_like
        if (g == bg).all():
            break
        bg = g
    return ~(bg | enclosed_checker(rgb, bg_like, bg))


def enclosed_checker(rgb, bg_like, bg):
    """Background pockets enclosed by the character (e.g. between an arm and the body).

    A pocket is removed only when it is made of the two flat checkerboard greys
    of the real background, in roughly equal amounts. White clothing has
    shading, so it never passes.
    """
    mn = rgb.min(2)
    lo, hi = np.percentile(mn[bg], 10), np.percentile(mn[bg], 90)
    if hi - lo < 4:                    # flat background, no checkerboard
        return np.zeros_like(bg)
    is_lo, is_hi = np.abs(mn - lo) <= 3, np.abs(mn - hi) <= 3
    in_band = (mn >= lo - 5) & (mn <= hi + 3)
    out = np.zeros_like(bg)
    todo = bg_like & ~bg
    seen = np.zeros_like(bg)
    h, w = bg.shape
    for sy, sx in zip(*np.where(todo)):
        if seen[sy, sx]:
            continue
        stack, comp = [(sy, sx)], []
        seen[sy, sx] = True
        while stack:
            y, x = stack.pop()
            comp.append((y, x))
            for ny, nx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
                if 0 <= ny < h and 0 <= nx < w and todo[ny, nx] and not seen[ny, nx]:
                    seen[ny, nx] = True
                    stack.append((ny, nx))
        if len(comp) < 40:
            continue
        ys, xs = np.array(comp).T
        a, b = is_lo[ys, xs].mean(), is_hi[ys, xs].mean()
        in_range = in_band[ys, xs].mean()      # JPEG blurs the tile edges in between
        if in_range > 0.95 and a + b > 0.7 and min(a, b) > 0.15:
            out[ys, xs] = True
    return out


def load_mask(path):
    im = np.array(Image.open(path).convert('RGBA')).astype(np.float32)
    alpha = im[:, :, 3]
    if (alpha < 128).mean() > 0.05:     # real transparency (FLICK.ART exports)
        mask = alpha > 200
        mask[:130, :330] = False        # "MADE IN FLICK.ART" watermark
        return im[:, :, :3], mask, 35
    # opaque export (Canva downloads): key out the light background instead
    return im[:, :, :3], key_background(im[:, :, :3]), 10


def sample(rgb, mask, drop=35):
    ys, xs = np.where(mask)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    h, w = y1 - y0, x1 - x0
    cell = max(h, w) / CONTENT
    oh, ow = round(h / cell), round(w / cell)
    ox = (SIZE - ow) // 2
    oy = SIZE - 1 - oh                  # feet one pixel above the bottom edge
    out = np.zeros((SIZE, SIZE, 4), np.float32)
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    for j in range(oh):
        sy0, sy1 = int(y0 + j * cell), int(y0 + (j + 1) * cell)
        for i in range(ow):
            sx0, sx1 = int(x0 + i * cell), int(x0 + (i + 1) * cell)
            m = mask[sy0:sy1, sx0:sx1]
            if m.mean() < 0.5:
                continue
            c = rgb[sy0:sy1, sx0:sx1][m]
            l = lum[sy0:sy1, sx0:sx1][m]
            # grid lines are the darkest ~third of every block: keep the rest
            keep = l >= np.percentile(l, drop)
            out[oy + j, ox + i, :3] = np.median(c[keep], axis=0)
            out[oy + j, ox + i, 3] = 255
    return out


def outline(img):
    a = img[:, :, 3] > 0
    grown = a.copy()
    grown[1:] |= a[:-1]; grown[:-1] |= a[1:]
    grown[:, 1:] |= a[:, :-1]; grown[:, :-1] |= a[:, 1:]
    ring = grown & ~a
    for y, x in zip(*np.where(ring)):
        nb = [img[yy, xx, :3] for yy, xx in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1))
              if 0 <= yy < SIZE and 0 <= xx < SIZE and a[yy, xx]]
        c = np.mean(nb, axis=0)
        img[y, x, :3] = c * 0.28 + np.array([12, 8, 24]) * 0.72   # dark, tinted ink
        img[y, x, 3] = 255
    return img


def mark_skin(img):
    """Tag skin pixels with alpha 254 (invisible) so variant recolours skip them.

    Seeds are clearly lit skin; the mask then grows two pixels into darker
    skin-toned neighbours, which catches face/arm shading without swallowing
    orange or brown clothes.
    """
    rgb = img[:, :, :3] / 255
    mx, mn = rgb.max(2), rgb.min(2)
    l = (mx + mn) / 2
    d = mx - mn
    s = np.where(d == 0, 0, d / np.maximum(1e-6, np.where(l > 0.5, 2 - mx - mn, mx + mn)))
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.where(d == 0, 0, np.where(mx == r, ((g - b) / np.maximum(d, 1e-6)) % 6,
                                     np.where(mx == g, (b - r) / np.maximum(d, 1e-6) + 2, (r - g) / np.maximum(d, 1e-6) + 4)) * 60)
    solid = img[:, :, 3] > 0
    seed = solid & (h >= 15) & (h <= 40) & (s >= 0.4) & (l >= 0.72) & (l <= 0.93)
    near = solid & ((h >= 0) & (h <= 42) | (h >= 345)) & (s >= 0.25) & (l >= 0.4) & (l <= 0.93)
    m = seed.copy()
    for _ in range(2):
        g2 = m.copy()
        g2[1:] |= m[:-1]; g2[:-1] |= m[1:]; g2[:, 1:] |= m[:, :-1]; g2[:, :-1] |= m[:, 1:]
        m = g2 & near | m
    img[:, :, 3] = np.where(solid, 255, 0)
    img[m, 3] = 254
    return img


def convert(src_name, slug):
    rgb, mask, drop = load_mask(find_source(src_name))
    img = outline(sample(rgb, mask, drop))
    if slug in FACING_LEFT:
        img = img[:, ::-1].copy()
    pil = Image.fromarray(img.clip(0, 255).astype(np.uint8), 'RGBA')
    # quantise the opaque pixels only, then restore hard alpha
    alpha = pil.getchannel('A')
    q = pil.convert('RGB').quantize(COLORS, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out = q.convert('RGBA')
    out.putalpha(alpha.point(lambda v: 255 if v > 0 else 0))
    arr = mark_skin(np.array(out).astype(np.float64))
    Image.fromarray(arr.astype(np.uint8), 'RGBA').save(os.path.join(DST, slug + '.png'))


def main():
    os.makedirs(DST, exist_ok=True)
    only = set(sys.argv[1:])
    for src_name, slug in MAP.items():
        if only and slug not in only:
            continue
        if not find_source(src_name):
            continue
        convert(src_name, slug)
        print('ok', slug)


if __name__ == '__main__':
    main()
