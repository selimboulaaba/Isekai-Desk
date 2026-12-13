"""Build the rest of the roster from the imported designs.

Only 20 characters have a generated design (see tools/import_designs.py). The
other 29 are derived from the closest design so the whole cast shares one art
style: Eren/Mikasa/Levi start from the Cadet, Naruto/Kakashi/Rock Lee from the
Genin, Totoro from Doraemon, and so on. Each recipe recolours regions (hair,
outfit, ...) by keeping the source shading and swapping the colour ramp, then
draws the signature details (scarves, masks, hats, ears, swords) in 64x64 art
pixels.

Usage: python tools/derive_roster.py [slug ...]
Run tools/import_designs.py first.
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from import_designs import MAP, find_source, mark_skin  # noqa: E402

# characters that now have a real generated design are not derived
DESIGNED = {slug for name, slug in MAP.items() if find_source(name)}

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'themes', 'isekai-desk', 'sprites')
INK = (26, 20, 36, 255)
SIZE = 64


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float64)


def rgb_to_hsl(rgb):
    r, g, b = (rgb[..., i] / 255 for i in range(3))
    mx, mn = np.maximum(np.maximum(r, g), b), np.minimum(np.minimum(r, g), b)
    l = (mx + mn) / 2
    d = mx - mn
    s = np.where(d == 0, 0, d / np.where(l > 0.5, 2 - mx - mn, mx + mn + 1e-9))
    dd = np.where(d == 0, 1, d)
    h = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) * 60
    return np.where(d == 0, 0, h), np.clip(s, 0, 1), l


def hsl_to_rgb(h, s, l):
    h = (h % 360) / 360
    def f(n):
        k = (n + h * 12) % 12
        a = s * np.minimum(l, 1 - l)
        return 255 * (l - a * np.maximum(-1, np.minimum(np.minimum(k - 3, 9 - k), 1)))
    return np.stack([f(0), f(8), f(4)], -1)


class Sprite:
    def __init__(self, base):
        self.a = np.array(Image.open(os.path.join(DIR, base + '.png')).convert('RGBA')).astype(np.float64)

    @property
    def opaque(self):
        return self.a[:, :, 3] > 0

    def sel(self, box=None, h=None, s=None, l=None, exclude=None, skin=False, lmin=0.1):
        """Opaque pixels inside box (x0, y0, x1, y1 inclusive) matching the HSL ranges."""
        H, S, L = rgb_to_hsl(self.a[:, :, :3])
        m = self.opaque & (L > lmin)                   # never touch the outline
        if lmin < 0.1:                                 # ...even when reaching into dark lines
            o = self.opaque
            m &= o & np.roll(o, 1, 0) & np.roll(o, -1, 0) & np.roll(o, 1, 1) & np.roll(o, -1, 1)
        if box:
            yy, xx = np.mgrid[0:SIZE, 0:SIZE]
            x0, y0, x1, y1 = box
            m &= (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)
        if h:
            m &= ((H >= h[0]) & (H <= h[1])) if h[0] <= h[1] else ((H >= h[0]) | (H <= h[1]))
        if s:
            m &= (S >= s[0]) & (S <= s[1])
        if l:
            m &= (L >= l[0]) & (L <= l[1])
        if not skin:
            m &= ~((H >= 12) & (H <= 45) & (S >= 0.3) & (L >= 0.76))   # bright skin stays
            m &= self.a[:, :, 3] != 254                                   # ...and tagged skin
        if exclude is not None:
            m &= ~exclude
        return m

    def recolor(self, m, hex_, spread=0.42):
        """Swap the colour of m, keeping its light/shadow structure."""
        if not m.any():
            return self
        _, _, L = rgb_to_hsl(self.a[:, :, :3])
        lo, hi = np.percentile(L[m], 8), np.percentile(L[m], 92)
        t = np.clip((L - lo) / max(hi - lo, 1e-3), 0, 1) if hi - lo > 0.04 else np.full(L.shape, 0.5)
        th, ts, tl = (float(np.asarray(v).ravel()[0]) for v in rgb_to_hsl(hex_rgb(hex_)[None, None]))
        nl = np.clip(tl + (t - 0.5) * spread, 0.04, 0.97)
        nh = th + (0.5 - t) * 14                       # shadows cooler, lights warmer
        ns = np.clip(ts * (1 + (0.5 - t) * 0.2), 0, 1)
        rgb = hsl_to_rgb(nh, ns, nl)
        self.a[m, :3] = rgb[m]
        return self

    def erase(self, m):
        self.a[m] = 0
        return self

    def draw(self, fn, behind=False, clip=None):
        """fn(ImageDraw) paints on a fresh layer; behind=True only fills empty pixels."""
        layer = Image.new('RGBA', (SIZE, SIZE))
        fn(ImageDraw.Draw(layer))
        la = np.array(layer).astype(np.float64)
        m = la[:, :, 3] > 0
        if clip is not None:
            m &= clip
        if behind:
            m &= ~self.opaque
        self.a[m] = la[m]
        return self

    def pixels(self, pts, col):
        c = (*hex_rgb(col), 255)
        for x, y in pts:
            if 0 <= x < SIZE and 0 <= y < SIZE:
                self.a[y, x] = c
        return self

    def outline(self):
        """Give newly drawn shapes the same 1px ink line as the rest."""
        _, _, L = rgb_to_hsl(self.a[:, :, :3])
        solid = self.opaque & (L > 0.16)
        n = np.zeros_like(solid)
        n[1:] |= solid[:-1]; n[:-1] |= solid[1:]; n[:, 1:] |= solid[:, :-1]; n[:, :-1] |= solid[:, 1:]
        ring = n & ~self.opaque
        self.a[ring] = INK
        return self

    def save(self, slug):
        self.outline()
        mark_skin(self.a)
        Image.fromarray(self.a.clip(0, 255).astype(np.uint8), 'RGBA').save(os.path.join(DIR, slug + '.png'))


def rgba(h, a=255):
    return (*[int(v) for v in hex_rgb(h)], a)


# ---------- recipes ----------
# Genin: hair y<=25 navy, vest x18-38 y25-41 grey-green, shirt + pants navy below.
def genin_parts(sp):
    hair = sp.sel(box=(0, 0, 63, 26), h=(200, 270), exclude=_ell(28, 20, 9.5, 6.5))
    band = sp.sel(box=(19, 8, 34, 15), l=(0.55, 1))   # forehead plate
    vest = sp.sel(box=(16, 25, 40, 42), h=(50, 190), s=(0, 0.6))
    blue = sp.sel(box=(0, 25, 63, 63), h=(200, 270), exclude=vest)
    return hair & ~band, vest, blue


def naruto():
    sp = Sprite('rookie-genin')
    hair, vest, blue = genin_parts(sp)
    sp.recolor(hair, '#f6c834', 0.5).recolor(vest, '#ff8a1f').recolor(blue, '#f07a14', 0.5)
    sp.recolor(sp.sel(box=(14, 25, 42, 28), h=(15, 45), s=(0.5, 1)), '#1a1a24', 0.15)   # black shoulders
    for cx in (22, 34):                               # whisker marks
        sp.pixels([(cx - 1, 21), (cx, 21), (cx - 1, 23), (cx, 23)], '#5a3a2a')
    sp.save('naruto')


def kakashi():
    sp = Sprite('rookie-genin')
    hair, vest, blue = genin_parts(sp)
    sp.recolor(hair, '#d8dce8', 0.45).recolor(vest, '#5a7a4a').recolor(blue, '#2a3a6a')
    # silver hair swept up and to the side
    sp.draw(lambda d: d.polygon([(26, 3), (44, -2), (40, 6), (50, 4), (44, 12), (36, 10)], fill=rgba('#c8ccd8')), behind=True)
    # mask over nose and mouth
    sp.draw(lambda d: d.rectangle([20, 21, 36, 26], fill=rgba('#26345a')))
    sp.pixels([(x, 21) for x in range(20, 37)], '#3a4a72')
    sp.save('kakashi')


def rock_lee():
    sp = Sprite('rookie-genin')
    hair, vest, blue = genin_parts(sp)
    sp.recolor(hair, '#16161e', 0.25).recolor(vest, '#3a7a3a').recolor(blue, '#2aa84a', 0.5)
    # glossy bowl cut over the spiky hair
    sp.draw(lambda d: d.ellipse([15, 1, 43, 25], fill=rgba('#16161e')), clip=_box(0, 0, 63, 13) | _box(0, 0, 19, 22) | _box(39, 0, 63, 22))
    sp.recolor(sp.sel(box=(18, 4, 34, 7), l=(0, 0.3)), '#4a4a6a', 0.2)    # shine
    sp.pixels([(x, 16) for x in (21, 22, 23, 24, 31, 32, 33, 34)], '#0a0a10')  # big eyebrows
    sp.recolor(sp.sel(box=(0, 49, 63, 56), h=(80, 180)), '#ff9a1f')          # leg warmers
    sp.save('rock-lee')


def kame_parts(sp):
    hair = sp.sel(box=(0, 0, 63, 27), h=(300, 40), l=(0.03, 0.7), lmin=0.03, exclude=_ell(31, 23, 9, 6))
    gi = sp.sel(box=(0, 26, 63, 63), h=(340, 35), s=(0.5, 1), l=(0.2, 0.75))
    blue = sp.sel(box=(0, 26, 63, 63), h=(200, 260))
    return hair, gi, blue


def natsu():
    sp = Sprite('rookie-kame')
    hair, gi, blue = kame_parts(sp)
    top = gi & sp.sel(box=(0, 0, 63, 39))
    sp.recolor(hair, '#ff8ab0', 0.45).recolor(top, '#2a2238').recolor(gi & ~top, '#efe6d6', 0.3).recolor(blue, '#e8b030')
    # white scale-pattern scarf
    sp.draw(lambda d: (d.rectangle([25, 29, 37, 30], fill=rgba('#f4f4ff')), d.rectangle([34, 31, 36, 37], fill=rgba('#f4f4ff'))))
    sp.pixels([(x, 30) for x in range(26, 37, 2)] + [(35, 33), (35, 35)], '#b8b8cc')
    sp.save('natsu')


def gon():
    sp = Sprite('rookie-kame')
    hair, gi, blue = kame_parts(sp)
    sp.recolor(hair, '#1a2a20', 0.25).recolor(gi, '#3aa84a').recolor(blue, '#226a2a')
    sp.recolor(sp.sel(box=(0, 55, 63, 63), h=(200, 260)), '#ff9a2a')
    sp.save('gon')


def goku():
    sp = Sprite('rookie-kame')
    hair, gi, blue = kame_parts(sp)
    sp.recolor(hair, '#ffe03a', 0.45)
    # super saiyan spikes
    sp.draw(lambda d: (d.polygon([(18, 6), (10, -1), (24, 2)], fill=rgba('#ffd21f')),
                       d.polygon([(34, 2), (40, -2), (42, 6)], fill=rgba('#ffd21f'))), behind=True)
    sp.recolor(sp.sel(box=(26, 14, 40, 22), l=(0, 0.25), h=(180, 300)), '#2aa88a', 0.2)  # teal eyes
    sp.save('goku')


def cadet_parts(sp):
    hair = sp.sel(box=(0, 0, 63, 24), h=(15, 45), s=(0.3, 1), skin=True, exclude=_ell(31, 19, 9.5, 6.5))
    jacket = sp.sel(box=(0, 24, 63, 46), h=(10, 40), s=(0.25, 1), l=(0.15, 0.6), skin=True)
    pants = sp.sel(box=(0, 40, 63, 50), l=(0.75, 1), s=(0, 0.6), skin=True)
    boots = sp.sel(box=(0, 46, 63, 63), h=(0, 40), l=(0.1, 0.5))
    return hair, jacket, pants, boots


def eren():
    sp = Sprite('rookie-cadet')
    hair, *_ = cadet_parts(sp)
    sp.recolor(hair, '#4a3020', 0.3)
    sp.save('eren')


def mikasa():
    sp = Sprite('rookie-cadet')
    hair, *_ = cadet_parts(sp)
    sp.recolor(hair, '#1a1a26', 0.22)
    sp.draw(lambda d: (d.rectangle([22, 26, 38, 29], fill=rgba('#c8283c')), d.rectangle([24, 29, 27, 36], fill=rgba('#a81e30'))))
    sp.pixels([(x, 26) for x in range(23, 38)], '#e8485a')
    sp.save('mikasa')


def levi():
    sp = Sprite('rookie-cadet')
    hair, *_ = cadet_parts(sp)
    sp.recolor(hair, '#16161e', 0.22)
    sp.draw(lambda d: d.polygon([(28, 25), (33, 25), (32, 31), (30, 32), (28, 30)], fill=rgba('#f4f4f8')))
    sp.save('levi')


def edward():
    sp = Sprite('rookie-cadet')
    hair, jacket, pants, boots = cadet_parts(sp)
    sp.recolor(hair, '#f8c828', 0.4).recolor(jacket, '#c8202c', 0.45).recolor(pants, '#1e1e28', 0.2).recolor(boots, '#1e1e28', 0.2)
    sp.draw(lambda d: (d.ellipse([39, 18, 44, 24], fill=rgba('#f0b820')), d.ellipse([40, 24, 44, 30], fill=rgba('#e0a818'))), behind=True)
    sp.save('edward')


def trainee_parts(sp):
    hair = sp.sel(box=(0, 0, 63, 25), l=(0.1, 0.45), exclude=_ell(29, 18, 8, 6))
    haori = sp.sel(box=(0, 23, 63, 63), h=(240, 330), s=(0.1, 1), l=(0.3, 0.85))
    dark = sp.sel(box=(0, 23, 63, 52), l=(0.1, 0.32), exclude=haori)
    return hair, haori, dark


def tanjiro():
    sp = Sprite('rookie-trainee')
    hair, haori, dark = trainee_parts(sp)
    sp.recolor(hair, '#5a1e2a', 0.3).recolor(haori, '#2a8a5a', 0.4)
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    check = haori & (((xx // 2) + (yy // 2)) % 2 == 0)
    sp.recolor(check, '#1a1a22', 0.15)                 # green/black checks
    sp.pixels([(22, 11), (23, 11), (23, 12)], '#a8283a')   # forehead scar
    sp.pixels([(19, 21), (19, 22), (37, 21), (37, 22)], '#f4f0e8')  # hanafuda earrings
    sp.save('tanjiro')


def inuyasha():
    sp = Sprite('rookie-trainee')
    hair, haori, dark = trainee_parts(sp)
    sp.recolor(hair, '#eeeef8', 0.3).recolor(haori, '#d01e2c', 0.45).recolor(dark, '#a8141e', 0.35)
    sp.draw(lambda d: d.polygon([(17, 14), (41, 14), (43, 40), (35, 44), (23, 44), (15, 40)], fill=rgba('#dcdcec')), behind=True)  # long hair
    sp.draw(lambda d: (d.polygon([(17, 6), (19, -1), (24, 3)], fill=rgba('#eeeef8')),
                       d.polygon([(35, 3), (40, -1), (41, 6)], fill=rgba('#eeeef8'))))
    sp.pixels([(19, 2), (19, 3), (39, 2), (39, 3)], '#f0a0b0')
    sp.save('inuyasha')


def ichigo():
    sp = Sprite('rookie-trainee')
    hair, haori, dark = trainee_parts(sp)
    sp.recolor(hair, '#ff8a2a', 0.4).recolor(haori, '#1a1a24', 0.2)
    # Zangetsu on the back
    sp.draw(lambda d: (d.polygon([(41, 4), (47, 4), (48, 44), (42, 46)], fill=rgba('#c8ccd8')),
                       d.line([(42, 6), (43, 44)], fill=rgba('#f4f6ff')),
                       d.rectangle([42, 46, 46, 52], fill=rgba('#1a1a24'))), behind=True)
    sp.save('ichigo')


def kirito():
    sp = Sprite('rookie-trainee')
    hair, haori, dark = trainee_parts(sp)
    sp.recolor(hair, '#14141c', 0.25).recolor(haori, '#24242e', 0.25)
    sp.draw(lambda d: (d.line([(14, 8), (24, 22)], fill=rgba('#1a1a24'), width=2), d.line([(12, 6), (14, 8)], fill=rgba('#3a3a4a'), width=2)), behind=True)
    sp.save('kirito')


def ua_parts(sp):
    hair = sp.sel(box=(0, 0, 63, 27), h=(0, 40), l=(0.02, 0.75), exclude=_ell(31, 20, 9, 6.5), lmin=0.02)
    suit = sp.sel(box=(0, 26, 63, 47), s=(0, 0.18), l=(0.35, 0.85))
    pants = sp.sel(box=(0, 40, 63, 63), h=(150, 220))
    shoes = sp.sel(box=(0, 55, 63, 63), h=(0, 40), l=(0.1, 0.5))
    return hair, suit, pants, shoes


def deku():
    sp = Sprite('rookie-ua')
    hair, suit, pants, shoes = ua_parts(sp)
    sp.recolor(hair, '#1e5a3a', 0.35).recolor(shoes, '#d8343c')   # canon UA uniform, red sneakers
    sp.pixels([(23, 22), (25, 23), (34, 22), (36, 23)], '#b8704a')   # freckles
    sp.save('deku')


def gojo():
    sp = Sprite('rookie-ua')
    hair, suit, pants, shoes = ua_parts(sp)
    sp.recolor(hair, '#f0f2fc', 0.3).recolor(suit, '#16161e', 0.2).recolor(pants, '#16161e', 0.2)
    sp.recolor(sp.sel(box=(26, 26, 34, 40), h=(330, 20)), '#16161e', 0.2)
    sp.recolor(sp.sel(box=(0, 24, 63, 46), h=(150, 220)), '#16161e', 0.2)   # no green trim
    sp.draw(lambda d: d.rectangle([25, 25, 36, 27], fill=rgba('#16161e')))   # high collar
    sp.draw(lambda d: d.rectangle([18, 16, 39, 20], fill=rgba('#121218')))   # blindfold
    sp.save('gojo')


def ash():
    sp = Sprite('rookie-trainer')
    cap = sp.sel(box=(0, 0, 63, 17), h=(150, 210))
    shirt = sp.sel(box=(24, 25, 46, 41), l=(0.8, 0.95), h=(30, 60), skin=True)
    shorts = sp.sel(box=(0, 38, 63, 50), h=(150, 210))
    shoes = sp.sel(box=(0, 52, 63, 63), h=(150, 210))
    sp.recolor(cap, '#d8343c').recolor(shirt, '#2a5ad8', 0.3).recolor(shorts, '#3a5a8a').recolor(shoes, '#d8343c')
    sp.save('ash')


def zoro():
    sp = Sprite('rookie-deckhand')
    band = sp.sel(box=(0, 0, 63, 17), h=(345, 25), s=(0.4, 1))
    hair = sp.sel(box=(0, 6, 63, 27), h=(200, 280), l=(0.05, 0.4), lmin=0.05, exclude=_ell(30, 19, 8, 6))
    stripes = sp.sel(box=(0, 24, 63, 36), h=(200, 250))
    sash = sp.sel(box=(0, 33, 63, 48), h=(345, 15), s=(0.4, 1))
    pants = sp.sel(box=(0, 37, 63, 50), h=(15, 40), l=(0.15, 0.5), s=(0.3, 1))
    sp.recolor(band | hair, '#3ac86a', 0.4)
    sp.erase(_box(41, 3, 52, 17) & sp.opaque)                                # no head bandana knot
    sp.recolor(stripes, '#f0f0f6', 0.12)
    sp.draw(lambda d: d.rectangle([16, 30, 20, 32], fill=rgba('#1e1e26')))   # bandana on the arm
    sp.recolor(sash, '#3aa84a').recolor(pants, '#1e2a22', 0.2)
    # three swords at the hip
    sp.draw(lambda d: d.polygon([(39, 37), (42, 36), (50, 50), (47, 51)], fill=rgba('#3a3a46')), behind=True)   # scabbards
    sp.draw(lambda d: (d.rectangle([37, 33, 38, 35], fill=rgba('#f4f4f8')), d.rectangle([39, 32, 40, 34], fill=rgba('#2a2a34')),
                       d.rectangle([41, 33, 42, 35], fill=rgba('#c8283c'))), behind=True)                        # hilts
    sp.save('zoro')


def rei_parts(sp):
    bow = sp.sel(box=(25, 25, 34, 33), h=(240, 300))
    hair = sp.sel(h=(220, 300), l=(0.1, 0.42), exclude=bow)
    skirt = sp.sel(box=(0, 31, 63, 50), h=(320, 30), s=(0.2, 1), l=(0.1, 0.8))
    shoes = sp.sel(box=(0, 56, 63, 63), h=(330, 20), s=(0.4, 1))
    return hair, bow, skirt, shoes


def usagi():
    sp = Sprite('rei')
    hair, bow, skirt, shoes = rei_parts(sp)
    sp.recolor(hair, '#ffd86a', 0.4).recolor(bow, '#d8343c').recolor(skirt, '#2a5ad8')
    sp.draw(lambda d: (d.ellipse([12, 1, 21, 10], fill=rgba('#ffd86a')), d.ellipse([36, 1, 45, 10], fill=rgba('#ffd86a'))), behind=True)
    sp.pixels([(15, 3), (16, 3), (39, 3), (40, 3)], '#fff2b8')
    sp.pixels([(17, 7), (41, 7)], '#d8343c')
    sp.save('usagi')


def emilia():
    sp = Sprite('rei')
    hair, bow, skirt, shoes = rei_parts(sp)
    sp.recolor(hair, '#e4e6f4', 0.3).recolor(bow, '#8a5ad0').recolor(skirt, '#ece6fa', 0.25).recolor(shoes, '#8a5ad0')
    sp.recolor(sp.sel(box=(0, 0, 63, 12), h=(30, 60), s=(0.5, 1)), '#8a5ad0')   # tiara -> lavender gem
    sp.draw(lambda d: d.ellipse([33, 6, 38, 11], fill=rgba('#f8f4ff')))           # hair flower
    sp.pixels([(35, 8), (36, 8)], '#b88af0')
    sp.save('emilia')


def megumin():
    sp = Sprite('kiki')
    bow = sp.sel(box=(0, 0, 63, 12), h=(330, 20), s=(0.4, 1))
    dress = sp.sel(box=(0, 24, 63, 58), h=(220, 270), l=(0.1, 0.5))
    sp.erase(bow).recolor(dress, '#b8203a', 0.45)
    # witch hat
    sp.draw(lambda d: (d.polygon([(22, 7), (38, 7), (40, -1), (46, 1)], fill=rgba('#1e1a28')),
                       d.ellipse([12, 5, 48, 11], fill=rgba('#1e1a28')),
                       d.rectangle([22, 5, 38, 6], fill=rgba('#c8283c'))))
    sp.pixels([(25, 17), (33, 17)], '#d8343c')     # crimson eyes
    sp.save('megumin')


def rem():
    sp = Sprite('rookie-student')
    hair = sp.sel(box=(0, 0, 63, 23), h=(200, 250)) | sp.sel(box=(0, 0, 21, 30), h=(200, 250)) | sp.sel(box=(36, 0, 63, 30), h=(200, 250))
    dress = sp.sel(box=(0, 23, 63, 50), h=(200, 250), exclude=hair)
    sp.recolor(hair, '#6ab8ff', 0.4).recolor(dress, '#1e2248', 0.25)
    sp.recolor(sp.sel(box=(20, 24, 40, 34), h=(330, 20), s=(0.4, 1)), '#f4f4f8', 0.1)
    sp.draw(lambda d: d.rectangle([20, 3, 36, 5], fill=rgba('#f8f8fc')))            # maid headband
    sp.pixels([(x, 3) for x in range(20, 37, 2)], '#c8ccd8')
    sp.save('rem')


def winry():
    sp = Sprite('nami')
    staff = sp.sel(box=(0, 0, 21, 63)) & ~sp.sel(box=(16, 0, 63, 63))
    hair = sp.sel(h=(10, 40), s=(0.6, 1), l=(0.3, 0.72), exclude=staff)
    top = sp.sel(box=(0, 22, 63, 34), h=(200, 250))
    jeans = sp.sel(box=(0, 33, 63, 60), h=(200, 250))
    sp.recolor(staff, '#a8acb8', 0.4).recolor(hair, '#ffe08a', 0.35).recolor(top, '#1a1a24', 0.15).recolor(jeans, '#6a7a98')
    sp.draw(lambda d: d.rectangle([24, 4, 40, 6], fill=rgba('#d8343c')))           # bandana
    sp.save('winry')


def nezuko():
    sp = Sprite('rookie-yuna')
    hair = sp.sel(box=(0, 0, 63, 26), h=(0, 40), l=(0.1, 0.4))
    sp.recolor(hair, '#1a1a24', 0.2)
    sp.draw(lambda d: d.polygon([(19, 12), (39, 12), (41, 38), (36, 42), (22, 42), (17, 38)], fill=rgba('#1e1a26')), behind=True)
    sp.draw(lambda d: d.rectangle([23, 21, 35, 23], fill=rgba('#7aa04a')))          # bamboo muzzle
    sp.pixels([(23, 22), (35, 22), (29, 22)], '#4a6a2a')
    sp.save('nezuko')


def saber():
    sp = Sprite('ochaco')
    hair = sp.sel(box=(0, 0, 63, 25), h=(290, 40), l=(0.15, 0.6), exclude=_ell(31, 18, 9, 7))
    dark = sp.sel(box=(0, 24, 63, 63), l=(0.1, 0.35))
    pink = sp.sel(box=(0, 24, 63, 63), h=(300, 360), s=(0.3, 1))
    white = sp.sel(box=(0, 24, 63, 63), s=(0, 0.35), l=(0.7, 1))
    sp.recolor(hair, '#ffe08a', 0.35).recolor(dark, '#2a40b8', 0.35).recolor(pink, '#e8c050').recolor(white, '#d4d8e4', 0.3)
    sp.draw(lambda d: d.rectangle([24, 3, 32, 5], fill=rgba('#2a40b8')))           # ribbon
    sp.save('saber')


def totoro():
    # No design is close enough to Totoro, so he is painted directly with the
    # same shading recipe: light from the top-left, 5-step ramps, ink outline.
    sp = Sprite('doraemon')
    sp.a[:] = 0
    yy, xx = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    grey = [hex_rgb(c) for c in ('#4a5466', '#5f6a7c', '#7a8698', '#94a0b2', '#b4bece')]
    cream = [hex_rgb(c) for c in ('#b8ae94', '#d8ceb2', '#f0e8d0', '#fbf6e6')]
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16
    dither = np.tile(bayer, (16, 16))

    def shade(mask, ramp, cx, cy, rx, ry):
        nx, ny = (xx - cx) / rx, (yy - cy) / ry
        light = np.clip(0.55 - 0.45 * nx - 0.55 * ny, 0, 1) * (len(ramp) - 1)
        idx = np.clip(np.floor(light + dither - 0.5).astype(int), 0, len(ramp) - 1)
        for i, c in enumerate(ramp):
            m = mask & (idx == i)
            sp.a[m, :3] = c
            sp.a[m, 3] = 255

    ears = _ell(21, 8, 3.5, 8) | _ell(43, 8, 3.5, 8)
    body = _ell(32, 39, 23, 24) | _ell(32, 24, 17, 14)
    arms = _ell(10, 40, 4, 8) | _ell(54, 40, 4, 8)
    shade(ears | body | arms, grey, 32, 36, 24, 28)
    belly = _ell(32, 46, 15, 15) & body
    shade(belly, cream, 32, 46, 15, 15)
    for x, y in ((25, 37), (32, 36), (39, 37), (28, 41), (36, 41)):         # chevrons
        sp.pixels([(x - 1, y + 1), (x, y), (x + 1, y + 1)], '#6a7686')
    feet = (_ell(23, 62, 5, 2.5) | _ell(41, 62, 5, 2.5))
    shade(feet, cream, 32, 62, 20, 3)
    for cx in (24, 40):                                                      # eyes
        sp.draw(lambda d, cx=cx: d.ellipse([cx - 3, 18, cx + 3, 24], fill=rgba('#ffffff')))
        sp.pixels([(cx, 20), (cx, 21), (cx + 1, 20), (cx + 1, 21)], '#14141c')
    sp.pixels([(31, 22), (32, 22), (33, 22), (32, 23)], '#2a2a36')           # nose
    sp.draw(lambda d: d.chord([20, 20, 44, 32], 20, 160, fill=rgba('#2a2230')))   # grin
    sp.draw(lambda d: d.line([(22, 27), (42, 27)], fill=rgba('#f4f0e8')))
    for y0, y1 in ((25, 23), (27, 27)):                                      # whiskers
        sp.draw(lambda d, y0=y0, y1=y1: (d.line([(17, y0), (9, y1)], fill=rgba('#3a4252')), d.line([(47, y0), (55, y1)], fill=rgba('#3a4252'))))
    sp.draw(lambda d: (d.line([(31, 8), (31, 3)], fill=rgba('#3a8a2a')), d.ellipse([31, 1, 36, 4], fill=rgba('#5aaa3a'))))  # leaf
    sp.save('totoro')


def kurama():
    sp = Sprite('kyubey')
    pink = sp.sel(h=(300, 20), s=(0.3, 1), l=(0.4, 0.92))
    body = sp.sel(l=(0.55, 1), exclude=pink)
    gold = sp.sel(h=(35, 65), s=(0.4, 1))
    sp.recolor(body, '#ff7a1a', 0.35).recolor(pink, '#c8401a', 0.3).recolor(gold, '#ff7a1a', 0.3)
    for i in range(4):                               # extra tails fanning out
        sp.draw(lambda d, i=i: d.ellipse([46 + i * 3 - 10, 12 + i * 6, 62, 22 + i * 6], fill=rgba('#f06a14')), behind=True)
    sp.recolor(sp.sel(box=(10, 28, 40, 40), h=(330, 20), s=(0.3, 1), l=(0.2, 0.6)), '#ffd23a', 0.2)   # eyes
    sp.save('kurama')


def gundam_parts(sp):
    shield = sp.sel(box=(50, 16, 63, 56))
    white = sp.sel(l=(0.6, 1), exclude=sp.sel(h=(330, 65), s=(0.4, 1)))
    blue = sp.sel(h=(200, 250), s=(0.3, 1), l=(0.1, 0.62))
    red = sp.sel(h=(330, 20), s=(0.4, 1))
    yellow = sp.sel(h=(30, 65), s=(0.4, 1))
    return shield, white, blue, red, yellow


def eva01():
    sp = Sprite('gundam')
    shield, white, blue, red, yellow = gundam_parts(sp)
    sp.erase(sp.sel(box=(51, 16, 63, 56)) | (sp.opaque & ~sp.sel() & _box(51, 16, 63, 56)))
    sp.recolor(white & ~_box(51, 0, 63, 63), '#7a46c0', 0.4).recolor(blue, '#4a2a88', 0.35)
    sp.recolor(red, '#7aea4a', 0.3).recolor(yellow, '#ff9a1f', 0.3)
    sp.save('eva-01')


def laputa():
    sp = Sprite('gundam')
    shield, white, blue, red, yellow = gundam_parts(sp)
    sp.erase(_box(51, 16, 63, 56) & sp.opaque)
    sp.erase(_box(0, 22, 15, 56) & sp.opaque)        # no rifle
    sp.recolor(white, '#9a7a54', 0.4).recolor(blue, '#6a5038', 0.35).recolor(red, '#5a4030', 0.3).recolor(yellow, '#ff7a3a', 0.2)
    rng = np.random.default_rng(7)
    _, _, L = rgb_to_hsl(sp.a[:, :, :3])
    moss = sp.opaque & (L > 0.16) & (rng.random((SIZE, SIZE)) < 0.22) & _box(0, 0, 63, 34)
    sp.a[moss, :3] = hex_rgb('#5f8a3f')
    sp.save('laputa-bot')


def _ell(cx, cy, rx, ry):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    return ((xx + 0.5 - cx) / rx) ** 2 + ((yy + 0.5 - cy) / ry) ** 2 <= 1


def _box(x0, y0, x1, y1):
    yy, xx = np.mgrid[0:SIZE, 0:SIZE]
    return (xx >= x0) & (xx <= x1) & (yy >= y0) & (yy <= y1)


RECIPES = {f.__name__.replace('_', '-').replace('eva01', 'eva-01').replace('laputa', 'laputa-bot'): f for f in (
    naruto, kakashi, rock_lee, natsu, gon, goku, eren, mikasa, levi, edward, tanjiro, inuyasha, ichigo, kirito,
    deku, gojo, ash, zoro, usagi, emilia, megumin, rem, winry, nezuko, saber, totoro, kurama, eva01, laputa)}


def main():
    only = set(sys.argv[1:])
    for slug, fn in RECIPES.items():
        if slug in DESIGNED:
            print('skip', slug, '(has a design)')
        elif not only or slug in only:
            fn()
            print('ok', slug)


if __name__ == '__main__':
    main()
