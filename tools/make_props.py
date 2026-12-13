"""Generate the prop (decoration) sprites for the Isekai Desk theme.

    python tools/make_props.py            # writes themes/isekai-desk/props/*.png
    python tools/make_props.py --sheet X  # also writes a 4x contact sheet to X

Every prop is hand-placed pixel art painted at its final on-screen resolution
(1 art pixel = 1 CSS pixel at the default zoom, same grid as the 64x64
characters). The canvas is cropped to the prop and the bottom row is the
ground line, because the renderer bottom-anchors decorations and sizes their
contact shadow from the image width. Keep every canvas wider than 32px:
sprites.js doubles PNGs that are 32px wide or less.

Style rules (match the character sprites): light from the upper left,
hand-picked hue-shifted ramps (shadows lean blue/purple, lights lean yellow),
and a 1px dark outline per part, tinted by the colour it surrounds.
"""
import os
import sys
import math

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'themes', 'isekai-desk', 'props')

OL = '#120c22'  # outline base (navy-black like the character linework)


def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def mixc(a, b, t):
    a, b = rgb(a), rgb(b)
    return '#%02x%02x%02x' % tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


# ---------- palettes (dark -> light, hue-shifted) ----------
WOOD = ['#2c1814', '#4a2a1c', '#6e3f26', '#935a32', '#b97d48', '#d9a76a']
RED = ['#3a0a1e', '#701428', '#a8202e', '#d4343a', '#ee5c4a', '#ff9a7a']
ORANGE = ['#6a1c10', '#a8400e', '#e0700c', '#ff9a1e', '#ffc440', '#fff0a8']
PAPER = ['#6a4a2e', '#a07c52', '#c8a46e', '#e2c690', '#f4e2b4', '#fffae2']
LEAF = ['#0c2620', '#13402e', '#1e6234', '#32883c', '#5aae44', '#9ad65a']
BLACK = ['#06040c', '#100c1a', '#1c1628', '#2a2240', '#3e3460', '#5a4e84']
WHITE = ['#4e4c6e', '#8486a6', '#b8bcd2', '#dfe2ee', '#f6f7fb', '#ffffff']
METAL = ['#22242e', '#3e4454', '#5e6a7c', '#8896a6', '#b6c2ce', '#e6eef2']
STRAW = ['#4e3212', '#84581e', '#b4842e', '#dcae48', '#f2d06a', '#fff0b0']
BLUE = ['#0e1c48', '#1a3480', '#2852b8', '#3e7ce0', '#78aef4', '#c4e0ff']
FLAG = ['#0a2016', '#133624', '#1d5034', '#286a42', '#3a8652', '#5aa468']
RUST = ['#2e140e', '#56240f', '#86401a', '#b05e26', '#cf8440']
GRASS = ['#10301e', '#1c5628', '#2f8030', '#52a83a', '#88cc4a', '#c0ea70']
STONE = ['#22222e', '#3a3a4c', '#5a5c70', '#808398', '#a8abbc', '#d2d4de']
PURPLE = ['#2a0e3e', '#4e1a6a', '#7c2e96', '#a24cbe', '#c884dc']
PINK = ['#7a1e46', '#c03c74', '#ee6ca0', '#ffa4c8', '#ffe0ee']
CREAM = ['#8a6a4a', '#c0a078', '#e4cca2', '#f6e8c8', '#fffaf0']
BROTH = ['#6e3410', '#a45618', '#cc7a26', '#e4a044', '#f4c46a']
NOODLE = ['#a8782a', '#e4bc52', '#fbe08a', '#fff4c4']
CHASHU = ['#5a2418', '#9a4a34', '#c8785e', '#e4a48a', '#f8d4c0']


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.a = np.zeros((h, w, 4), np.uint8)
        self.yy, self.xx = np.mgrid[0:h, 0:w]

    # --- masks ---
    def ell(self, cx, cy, rx, ry):
        return ((self.xx + 0.5 - cx) / rx) ** 2 + ((self.yy + 0.5 - cy) / ry) ** 2 <= 1.0

    def poly(self, pts):
        m = Image.new('1', (self.w, self.h), 0)
        ImageDraw.Draw(m).polygon([(x, y) for x, y in pts], fill=1, outline=1)
        return np.array(m, bool)

    def box(self, x0, y0, x1, y1):
        return (self.xx >= x0) & (self.xx <= x1) & (self.yy >= y0) & (self.yy <= y1)

    def solid(self):
        return self.a[..., 3] > 0

    # --- painting ---
    def fill(self, mask, col, alpha=255):
        r, g, b = rgb(col)
        self.a[mask] = (r, g, b, alpha)

    def rect(self, x0, y0, x1, y1, col, alpha=255):
        self.fill(self.box(x0, y0, x1, y1), col, alpha)

    def set(self, x, y, col, alpha=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = (*rgb(col), alpha)

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h and self.a[y, x, 3]:
            return '#%02x%02x%02x' % tuple(self.a[y, x, :3])
        return None

    def line(self, x0, y0, x1, y1, col, alpha=255):
        n = int(max(abs(x1 - x0), abs(y1 - y0)))
        for i in range(n + 1):
            t = i / n if n else 0
            self.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, col, alpha)

    def pixels(self, x, y, rows, cmap):
        """Stamp a little bitmap: rows of chars, cmap char -> colour."""
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch in cmap and cmap[ch]:
                    self.set(x + i, y + j, cmap[ch])

    def shade(self, mask, ramp, value):
        """value: array in [0,1] (0 = darkest) -> quantised onto the ramp."""
        idx = np.clip((value * len(ramp)).astype(int), 0, len(ramp) - 1)
        for i, c in enumerate(ramp):
            self.fill(mask & (idx == i), c)

    def sphere_light(self, cx, cy, r, lx=-0.55, ly=-0.7, lz=0.45, rim=0.0):
        nx = (self.xx + 0.5 - cx) / r
        ny = (self.yy + 0.5 - cy) / r
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        ln = math.sqrt(lx * lx + ly * ly + lz * lz)
        d = (nx * lx + ny * ly + nz * lz) / ln
        v = np.clip(d * 0.5 + 0.5, 0, 1)
        if rim:  # bounce light on the lower-right edge
            v = v + rim * np.clip((nx + ny) * 0.7 - 0.55, 0, 1) * (1 - nz)
        return np.clip(v, 0, 0.999)

    def cyl_light(self, x0, x1, bias=0.3):
        """Cylinder lit from the left: brightest at `bias` across the width."""
        u = (self.xx + 0.5 - x0) / max(1, (x1 + 1 - x0))
        v = 1 - np.abs(u - bias) * 1.35
        v = np.where(u > bias, 1 - (u - bias) * 1.25, 1 - (bias - u) * 1.6)
        return np.clip(v, 0, 0.999)

    # --- composition ---
    def outline(self, base=OL, tint=0.28, solid_alpha=200):
        """1px outline around everything opaque on this layer, tinted by the
        neighbouring colour (selective outlining)."""
        m = self.a[..., 3] >= solid_alpha
        out = np.zeros_like(m)
        nb = [(-1, 0), (1, 0), (0, -1), (0, 1)]
        res = self.a.copy()
        for y in range(self.h):
            for x in range(self.w):
                if m[y, x]:
                    continue
                cols = []
                for dx, dy in nb:
                    X, Y = x + dx, y + dy
                    if 0 <= X < self.w and 0 <= Y < self.h and m[Y, X]:
                        cols.append(self.a[Y, X, :3].astype(float))
                if cols:
                    c = np.mean(cols, axis=0)
                    o = np.array(rgb(base), float)
                    res[y, x] = (*np.round(o + (c - o) * tint).astype(int), 255)
                    out[y, x] = True
        self.a = res
        return self

    def paste(self, other, dx=0, dy=0):
        src = other.a
        h, w = src.shape[:2]
        for y in range(h):
            for x in range(w):
                X, Y = x + dx, y + dy
                if not (0 <= X < self.w and 0 <= Y < self.h):
                    continue
                sa = src[y, x, 3] / 255
                if sa <= 0:
                    continue
                da = self.a[Y, X, 3] / 255
                oa = sa + da * (1 - sa)
                col = (src[y, x, :3] * sa + self.a[Y, X, :3] * da * (1 - sa)) / oa
                self.a[Y, X] = (*np.round(col).astype(int), round(oa * 255))
        return self

    def layer(self):
        return Canvas(self.w, self.h)

    def save(self, path):
        Image.fromarray(self.a, 'RGBA').save(path)


# ---------- tiny pixel font ----------
GLYPHS = {
    'A': ['010', '101', '111', '101', '101'], 'D': ['110', '101', '101', '101', '110'],
    'E': ['111', '100', '110', '100', '111'], 'L': ['100', '100', '100', '100', '111'],
    'N': ['1001', '1101', '1011', '1001', '1001'], 'O': ['010', '101', '101', '101', '010'],
    'P': ['110', '101', '110', '100', '100'], 'T': ['111', '010', '010', '010', '010'],
    'W': ['10001', '10001', '10101', '10101', '01010'], 'R': ['110', '101', '110', '101', '101'],
    'I': ['111', '010', '010', '010', '111'], 'V': ['101', '101', '101', '101', '010'],
    'M': ['101', '111', '111', '101', '101'], 'Y': ['101', '101', '010', '010', '010'],
    'F': ['111', '100', '110', '100', '100'], 'U': ['101', '101', '101', '101', '111'],
    'K': ['101', '101', '110', '101', '101'], 'B': ['110', '101', '110', '101', '110'],
    '0': ['111', '101', '101', '101', '111'], '3': ['111', '001', '011', '001', '111'],
}


def text(c, s, x, y, col, gap=1, shadow=None):
    cx = x
    for ch in s:
        gl = GLYPHS.get(ch)
        if gl:
            for r in range(5):
                for k in range(len(gl[r])):
                    if gl[r][k] == '1':
                        if shadow:
                            c.set(cx + k + 1, y + r + 1, shadow)
                        c.set(cx + k, y + r, col)
        cx += (len(gl[0]) if gl else 1) + gap


def text_width(s, gap=1):
    return sum((len(GLYPHS[ch][0]) if ch in GLYPHS else 1) + gap for ch in s) - gap


# ---------- shared bits ----------
def grass_tufts(c, xs, y, ramp=GRASS):
    """Little grass tufts with their base on row y."""
    for x in xs:
        c.set(x, y, ramp[1]); c.set(x + 1, y, ramp[2]); c.set(x + 2, y, ramp[1])
        c.set(x, y - 1, ramp[2]); c.set(x + 1, y - 1, ramp[3]); c.set(x + 2, y - 2, ramp[3])
        c.set(x - 1, y - 2, ramp[3]); c.set(x + 1, y - 2, ramp[4]); c.set(x + 1, y - 3, ramp[4])


def finish(c):
    """Outline every part drawn directly on c."""
    return c.outline()


# =====================================================================
# P03  Dragon Ball (4 stars)
# =====================================================================
STAR = ['..x..', '..x..', 'xxxxx', '.xxx.', '.x.x.']


def red_star(c, x, y):
    c.pixels(x, y, STAR, {'x': '#d41c24'})
    c.set(x + 2, y, '#ff5a3a'); c.set(x + 1, y + 2, '#ff5a3a'); c.set(x + 2, y + 1, '#f03a2a')
    c.set(x + 1, y + 4, '#8e1020'); c.set(x + 3, y + 4, '#8e1020'); c.set(x + 3, y + 3, '#a8141e')
    c.set(x + 4, y + 2, '#b0161e')


def dragonball():
    c = Canvas(34, 30)
    cx, cy, r = 17, 15, 13.6
    m = c.ell(cx, cy, r, r)
    v = c.sphere_light(cx, cy, r, rim=0.0)
    c.shade(m, ORANGE[1:5], v)
    # inner caustic glow: dragon balls are glassy, light pools on the far side
    nx = (c.xx + 0.5 - cx) / r; ny = (c.yy + 0.5 - cy) / r
    rr = np.sqrt(nx * nx + ny * ny)
    ang = (nx + ny) / np.maximum(rr, 1e-6)
    glow = m & (rr > 0.45) & (rr < 0.84) & (ang > 0.9)
    c.fill(glow, ORANGE[4])
    glow2 = m & (rr > 0.55) & (rr < 0.76) & (ang > 1.25)
    c.fill(glow2, '#ffd870')
    # four stars in a square, centred like the anime's Suushinchuu
    for sx, sy in ((cx - 7, cy - 6), (cx + 1, cy - 6), (cx - 7, cy + 1), (cx + 1, cy + 1)):
        red_star(c, sx + 1, sy + 1)
    # the anime's signature curved window-reflection along the upper-left rim
    ang = np.degrees(np.arctan2(ny, nx)) % 360
    arc = m & (rr > 0.62) & (rr < 0.80) & (ang > 188) & (ang < 258)
    c.fill(m & (rr > 0.56) & (rr < 0.86) & (ang > 180) & (ang < 266) & ~arc, ORANGE[5])
    c.fill(arc, '#ffffff')
    c.set(cx + 7, cy + 8, '#fff0a0'); c.set(cx + 8, cy + 7, '#ffe080')
    finish(c)
    return c


# =====================================================================
# P07  Poke Ball
# =====================================================================
def pokeball():
    c = Canvas(34, 30)
    cx, cy, r = 17, 15, 13.6
    m = c.ell(cx, cy, r, r)
    v = c.sphere_light(cx, cy, r)
    top = m & (c.yy < 14)
    bot = m & (c.yy >= 14)
    c.shade(top, RED[1:5], v)
    c.shade(bot, WHITE[1:5], v)
    # black band, very slightly curved like a seam seen head-on
    band = m & (c.yy >= 13) & (c.yy <= 16)
    c.fill(band, '#1a1424')
    c.fill(m & (c.yy == 13), '#2a2238')
    # button: dark ring + white button with its own shading
    c.fill(c.ell(cx, cy, 5.2, 5.2), '#1a1424')
    bm = c.ell(cx, cy, 3.6, 3.6)
    c.shade(bm, ['#a4a8c0', '#d4d8e6', '#f6f7fb'], c.sphere_light(cx, cy, 3.6))
    c.fill(c.ell(cx, cy, 1.6, 1.6), '#ffffff')
    c.set(cx + 1, cy + 1, '#c8ccdc'); c.set(cx, cy + 1, '#e2e4ee'); c.set(cx + 1, cy, '#e2e4ee')
    # highlights
    c.fill(c.ell(cx - 6, cy - 7, 3.0, 2.0), RED[5])
    c.fill(c.ell(cx - 6.5, cy - 7.5, 1.6, 1.0), '#ffffff')
    c.set(cx - 9, cy - 4, '#ffc4b0')
    c.set(cx + 9, cy + 6, '#ffffff')
    finish(c)
    return c


# =====================================================================
# P09  Susuwatari (soot sprites + konpeito)
# =====================================================================
def soot_ball(c, cx, cy, r, rng, look=1):
    m = c.ell(cx, cy, r, r)
    # fuzzy edge: spikes radiating out
    for i in range(int(r * 6)):
        a = i / (r * 6) * 2 * math.pi + rng.uniform(-0.08, 0.08)
        ln = r + rng.uniform(0.6, 2.6)
        if math.sin(a) > 0.85:   # keep the bottom flatter so it sits on the ground
            ln = r + 0.6
        x = cx + math.cos(a) * ln
        y = cy + math.sin(a) * ln
        c.line(cx + math.cos(a) * (r - 1), cy + math.sin(a) * (r - 1), x, y, BLACK[1])
    c.fill(m, BLACK[1])
    v = c.sphere_light(cx, cy, r + 1.5)
    solid = c.solid() & (np.sqrt((c.xx + .5 - cx) ** 2 + (c.yy + .5 - cy) ** 2) <= r + 3)
    c.shade(solid, BLACK[0:5], v * 0.92)
    # scattered fur glints
    for _ in range(int(r * 1.6)):
        a = rng.uniform(math.pi * 0.95, math.pi * 1.6)
        d = rng.uniform(r * 0.4, r * 0.95)
        c.set(cx + math.cos(a) * d, cy + math.sin(a) * d, BLACK[4])
    # eyes: big white with pupils looking at the candy
    er = max(2.2, r * 0.36)
    for ex in (cx - r * 0.38, cx + r * 0.38):
        ey = cy - r * 0.12
        c.fill(c.ell(ex, ey, er, er * 1.05), '#ffffff')
        c.set(ex - 1, ey + er - 1, WHITE[2])
        pr = max(1, er * 0.45)
        c.fill(c.ell(ex + look * er * 0.35, ey + er * 0.2, pr, pr * 1.1), '#120c22')


def susuwatari():
    rng = np.random.default_rng(7)
    c = Canvas(42, 28)
    big = c.layer()
    soot_ball(big, 15, 15.5, 9.5, rng, look=1)
    big.outline(tint=0.15)
    small = c.layer()
    soot_ball(small, 34, 21, 5.2, rng, look=-1)
    small.outline(tint=0.15)
    c.paste(small)
    c.paste(big)
    # konpeito (star candy) between them
    k = c.layer()
    k.pixels(25, 21, ['.x.', 'xxx', '.x.'], {'x': PINK[2]})
    k.set(26, 21, PINK[4]); k.set(25, 22, PINK[3]); k.set(27, 22, PINK[1]); k.set(26, 23, PINK[1])
    k.set(26, 22, PINK[3])
    k.pixels(28, 24, ['.x.', 'xxx', '.x.'], {'x': '#ffd84a'})
    k.set(29, 24, '#fff4b0'); k.set(30, 25, '#d89a1a'); k.set(29, 26, '#d89a1a')
    k.outline(tint=0.35)
    c.paste(k)
    # little legs under the big one
    for x in (12, 18):
        c.set(x, 26, '#120c22'); c.set(x, 27, '#120c22')
    return c


# =====================================================================
# P06  Straw hat
# =====================================================================
def strawhat():
    c = Canvas(46, 24)
    # brim: wide flat ellipse seen from slightly above
    brim = c.layer()
    bm = brim.ell(23, 16.5, 21.5, 6.2)
    v = np.clip(0.75 - (brim.xx - 23) / 60 + (brim.yy - 16) / 30, 0, 0.999)
    brim.shade(bm, STRAW[2:6], v)
    # woven rings on the brim
    for k, rr in enumerate((0.55, 0.75, 0.92)):
        ring = bm & (np.abs(np.sqrt(((brim.xx + .5 - 23) / 21.5) ** 2 + ((brim.yy + .5 - 16.5) / 6.2) ** 2) - rr) < 0.06)
        brim.fill(ring & ((brim.xx + k) % 3 != 0), STRAW[2])
    # underside of the brim (front lip) is in shadow
    lip = bm & ~brim.ell(23, 15.8, 21.5, 6.2)
    brim.fill(lip, STRAW[1])
    brim.outline(tint=0.3)
    c.paste(brim)
    # crown: dome
    crown = c.layer()
    cm = crown.ell(23, 12, 11.5, 10.5) & (crown.yy <= 16)
    v = crown.sphere_light(23, 11, 12)
    crown.shade(cm, STRAW[1:6], v)
    # weave: staggered horizontal strands
    for y in range(3, 16, 2):
        for x in range(10, 36):
            if cm[y, x] and (x + (y // 2) * 2) % 4 == 0:
                cur = crown.get(x, y)
                crown.set(x, y, mixc(cur, STRAW[0], 0.35))
    # red band
    band = cm & (crown.yy >= 12) & (crown.yy <= 15)
    crown.shade(band, RED[1:5], np.clip(0.85 - (crown.xx - 12) / 26, 0, 0.999))
    crown.fill(band & (crown.yy == 12), RED[4]) if False else None
    for x in range(12, 35):
        if band[12, x]:
            crown.set(x, 12, RED[4] if x < 22 else RED[3])
        if band[15, x]:
            crown.set(x, 15, RED[1])
    crown.outline(tint=0.3)
    c.paste(crown)
    # frayed straw ends on the brim edge
    for x, y in ((3, 15), (6, 20), (41, 19), (44, 15), (12, 22), (34, 22)):
        c.set(x, y, STRAW[3])
    return c


# =====================================================================
# P10  Miso ramen bowl
# =====================================================================
def ramen_bowl(c, cx, top, rx, ry, depth):
    """Ichiraku's bowl: white porcelain, red raimon (meander) band under the
    rim and a red 一楽 on the front. The rim ellipse is centred on (cx, top)."""
    BOWL = ['#7c7a9c', '#aeb0c8', '#d8dae6', '#f2f2f8', '#ffffff']
    body = c.layer()
    bm = body.ell(cx, top, rx, depth * 2) & (body.yy >= top)
    bm |= body.ell(cx, top, rx, ry)
    foot = body.box(cx - rx * 0.42, top + depth - 1, cx + rx * 0.42 - 1, top + depth + 1)
    body.shade(foot, BOWL[0:3], body.cyl_light(cx - rx * 0.42, cx + rx * 0.42, 0.3) * 0.99)
    body.shade(bm & (body.yy > top), BOWL[1:5], body.cyl_light(cx - rx, cx + rx, 0.28))
    # raimon meander band just under the rim
    band_y = int(top + ry * 0.55) + 1
    MEANDER = ['xxxx.', '...x.', '.x.x.', '.xxx.']
    for x in range(int(cx - rx), int(cx + rx) + 1):
        for j, row in enumerate(MEANDER):
            y = band_y + j
            if 0 <= y < c.h and bm[y, x] and row[(x - int(cx - rx)) % 5] == 'x':
                body.set(x, y, '#c41e2a' if x < cx + rx * 0.45 else '#9a1624')
        if bm[band_y - 1, x]:
            body.set(x, band_y - 1, '#c41e2a' if x < cx + rx * 0.45 else '#9a1624')
    # 一楽 on the front
    gy = band_y + 6
    body.rect(cx - 7, gy + 2, cx - 3, gy + 2, '#c41e2a')
    body.pixels(cx + 1, gy, ['x..x..x', '.x.x.x.', 'xxxxxxx', '..xxx..', '.x.x.x.', 'x..x..x'], {'x': '#c41e2a'})
    # rim
    rim = body.ell(cx, top, rx, ry)
    body.fill(rim, BOWL[3])
    inner = body.ell(cx, top + 0.6, rx - 1.6, ry - 1.2)
    body.fill(inner, BOWL[1])
    body.fill(rim & (body.yy < top) & ~inner & (body.xx < cx), BOWL[4])
    body.outline(tint=0.3)
    c.paste(body)
    # tonkotsu-miso broth + noodles
    s = c.layer()
    soup = s.ell(cx, top + 0.9, rx - 2.2, ry - 1.7)
    s.shade(soup, BROTH[2:5] + ['#f8d890'], np.clip(0.9 - (s.xx - cx + rx) / (rx * 2.6) + (s.yy - top) * 0.04, 0, 0.999))
    for x in range(int(cx - rx + 4), int(cx + rx - 3)):
        y = top + 1 + (1 if (x // 2) % 2 else 0)
        if soup[int(y), x] and x % 3:
            s.set(x, y, NOODLE[2])
            if x % 4 == 0:
                s.set(x, y - 1, NOODLE[3])
    c.paste(s)
    return soup


def miso_ramen():
    """Naruto's usual: miso chashu ramen at Ichiraku (three chashu slices,
    a half ajitama, narutomaki, menma and a pile of negi)."""
    c = Canvas(42, 40)
    cx, top, rx, ry = 21, 22, 19, 5.5
    ramen_bowl(c, cx, top, rx, ry, 15)
    # chashu: three overlapping slices fanned at the back right
    for (sx, sy) in ((30, 19.5), (26, 19.0), (22, 19.5)):
        t = c.layer()
        t.fill(t.ell(sx, sy, 4.4, 2.6), CHASHU[1])
        t.shade(t.ell(sx - 0.3, sy - 0.3, 3.4, 1.8), CHASHU[2:5], np.clip(0.95 - (t.xx - sx + 4) / 9, 0, 0.999))
        t.set(sx - 1, sy, CHASHU[1]); t.set(sx + 1, sy - 1, CHASHU[4])
        t.outline(tint=0.35)
        c.paste(t)
    # ajitama half egg
    t = c.layer()
    t.fill(t.ell(14, 21.5, 3.8, 2.6), '#f8f0dc')
    t.fill(t.ell(14, 21.5, 2.3, 1.6), '#f08a18')
    t.set(13, 21, '#ffc84a'); t.set(15, 22, '#c86410')
    t.outline(tint=0.35)
    c.paste(t)
    # narutomaki
    t = c.layer()
    t.fill(t.ell(21, 24.2, 3.0, 1.9), '#fbf6f0')
    t.pixels(19, 23, ['.pp.', 'p..p', '.p.p'], {'p': '#f06a9a'})
    t.set(21, 24, '#f06a9a')
    t.outline(tint=0.35)
    c.paste(t)
    # menma (bamboo shoots) and negi
    for x, y in ((8, 22), (9, 22), (8, 23), (10, 23)):
        c.set(x, y, '#c8a050')
    c.set(9, 23, '#8a6a2a')
    for x, y in ((26, 24), (27, 23), (28, 24), (29, 23), (30, 24), (27, 25), (32, 23), (25, 23)):
        c.set(x, y, '#6cc444' if (x + y) % 2 else '#a6e05a')
    # steam curls (soft, translucent)
    for (sx, sy, a) in ((14, 5, 150), (22, 2, 170), (30, 6, 130)):
        pts = [(0, 8), (1, 7), (1, 6), (0, 5), (-1, 4), (-1, 3), (0, 2), (1, 1), (1, 0)]
        for i, (dx, dy) in enumerate(pts):
            c.set(sx + dx, sy + dy, '#ffffff', alpha=int(a * (1 - i / 14)))
    return c


# =====================================================================
# P02  Training posts (Team 7 bell test logs)
# =====================================================================
def log_post(c, x0, w, top, bottom, rope=False):
    """One of the three wooden stumps of Training Ground 3: a plain thick log
    with a sawn top; Naruto got tied to one of them (rope=True)."""
    L = c.layer()
    m = L.box(x0, top + 1, x0 + w - 1, bottom)
    L.shade(m, WOOD[1:6], L.cyl_light(x0, x0 + w - 1, 0.28))
    rng = np.random.default_rng(x0)
    for gx in range(x0 + 2, x0 + w - 1, 3):
        y = top + 3 + int(rng.integers(0, 4))
        while y < bottom - 1:
            ln = int(rng.integers(3, 7))
            for k in range(ln):
                if y + k < bottom:
                    cur = L.get(gx, y + k)
                    if cur:
                        L.set(gx, y + k, mixc(cur, WOOD[0], 0.45))
            y += ln + int(rng.integers(2, 5))
    # a knot
    L.set(x0 + 3, top + 16, WOOD[0]); L.set(x0 + 4, top + 16, WOOD[1]); L.set(x0 + 3, top + 15, WOOD[4])
    # sawn top with growth rings
    tm = L.ell(x0 + w / 2, top + 1.5, w / 2, 2.2)
    L.fill(tm, '#d9b07a')
    L.fill(L.ell(x0 + w / 2, top + 1.5, w / 2 - 1.5, 1.2), '#c08e58')
    L.set(x0 + w // 2, top + 1, '#a06c3e')
    L.fill(tm & (L.yy == top), '#ecca94')
    if rope:  # rope wound round the post (the bell-test punishment post)
        for ry in (top + 12, top + 15, top + 18):
            for x in range(x0, x0 + w):
                u = (x - x0) / w
                L.set(x, ry, CREAM[3] if u < 0.55 else CREAM[2])
                L.set(x, ry + 1, CREAM[1] if (x - x0 + ry) % 3 == 0 else (CREAM[2] if u < 0.55 else CREAM[1]))
        L.line(x0 + 2, top + 13, x0 + w - 3, top + 15, CREAM[1])
        # loose end hanging down
        L.set(x0 + w, top + 19, CREAM[2]); L.set(x0 + w, top + 20, CREAM[2]); L.set(x0 + w + 1, top + 21, CREAM[1])
    L.outline(tint=0.28)
    c.paste(L)


def posts():
    c = Canvas(52, 46)
    log_post(c, 2, 11, 10, 44)
    log_post(c, 38, 11, 11, 44)
    log_post(c, 20, 11, 8, 44, rope=True)
    grass_tufts(c, (1, 9, 17, 31, 36, 47), 45)
    return c


# =====================================================================
# P04  Mikan tree
# =====================================================================
def mikan_tree():
    """Nami's tangerine (mikan) tree from Bell-mere's grove, as it grows in the
    planter on the Going Merry / Thousand Sunny deck: short trunk, dense
    rounded crown studded with fruit."""
    c = Canvas(54, 55)
    rng = np.random.default_rng(4)
    t = c.layer()
    trunk = t.poly([(24, 30), (30, 30), (30, 42), (32, 45), (22, 45), (24, 42)])
    t.shade(trunk, WOOD[1:5], t.cyl_light(22, 32, 0.3))
    t.line(27, 36, 27, 42, WOOD[1])
    t.line(26, 33, 19, 26, WOOD[2]); t.line(27, 33, 20, 26, WOOD[3])
    t.line(28, 33, 35, 25, WOOD[2]); t.line(28, 32, 34, 25, WOOD[3])
    t.outline(tint=0.3)
    c.paste(t)
    k = c.layer()
    clumps = [(15, 21, 9), (39, 21, 9), (27, 14, 12), (18, 10, 7.5), (36, 10, 7.5), (27, 25, 9), (8, 25, 5), (46, 25, 5)]
    full = np.zeros((c.h, c.w), bool)
    for cx, cy, r in clumps:
        full |= k.ell(cx, cy, r, r * 0.92)
    k.fill(full, LEAF[1])
    for cx, cy, r in sorted(clumps, key=lambda q: -q[1]):
        m = k.ell(cx, cy, r, r * 0.92)
        v = k.sphere_light(cx, cy, r) * 0.9 + 0.05
        k.shade(m, LEAF[1:6], v)
    for _ in range(80):
        x, y = int(rng.integers(2, 52)), int(rng.integers(2, 34))
        cur = k.get(x, y)
        if full[y, x] and cur in LEAF and cur != LEAF[1]:
            k.set(x, y, LEAF[LEAF.index(cur) - 1])
    for _ in range(36):
        a = rng.uniform(0, 2 * math.pi)
        cx, cy, r = clumps[int(rng.integers(0, len(clumps)))]
        x, y = cx + math.cos(a) * (r + 0.5), cy + math.sin(a) * (r * 0.92 + 0.5)
        if 0 <= int(x) < c.w and 0 <= int(y) < c.h and not full[int(y), int(x)] and math.sin(a) < 0.6:
            k.set(x, y, LEAF[3] if math.cos(a) + math.sin(a) < 0 else LEAF[2])
    k.outline(tint=0.3)
    c.paste(k)
    for fx, fy in [(11, 18), (21, 9), (33, 15), (43, 20), (25, 23), (16, 28), (38, 28), (30, 6), (47, 26), (7, 25), (27, 15)]:
        f = c.layer()
        f.fill(f.ell(fx, fy, 2.6, 2.4), ORANGE[3])
        f.set(fx, fy, ORANGE[2]); f.set(fx + 1, fy, ORANGE[2]); f.set(fx, fy + 1, ORANGE[2])
        f.set(fx + 1, fy + 1, ORANGE[1])
        f.set(fx - 1, fy - 1, ORANGE[5]); f.set(fx - 1, fy, ORANGE[4])
        f.set(fx, fy - 2, '#3a8a2a')
        f.outline(tint=0.3)
        c.paste(f)
    # wooden planter box (the Sunny's deck planter) with soil
    p = c.layer()
    p.rect(9, 43, 44, 44, '#3a2418')
    for x in range(10, 44):
        p.set(x, 43, '#5a3a24' if x % 3 else '#4a2e1c')
    p.rect(7, 45, 46, 53, WOOD[3])
    p.rect(7, 45, 46, 46, WOOD[5]); p.rect(7, 47, 46, 47, WOOD[4])
    p.rect(7, 50, 46, 50, WOOD[2]); p.rect(7, 53, 46, 53, WOOD[1])
    p.rect(46, 46, 46, 53, WOOD[1]); p.rect(7, 46, 7, 53, WOOD[4])
    for x in (16, 27, 38):
        p.rect(x, 48, x, 53, WOOD[2])
    p.rect(9, 54, 11, 54, WOOD[1]); p.rect(42, 54, 44, 54, WOOD[1])
    p.outline(tint=0.3)
    c.paste(p)
    return c


# =====================================================================
# P05  Wanted poster (One Piece) on a notice board
# =====================================================================
def luffy_photo(c, x, y):
    """14x13 portrait: straw hat, black hair, grin, cheek scar."""
    c.rect(x, y, x + 13, y + 12, '#d8c4a0')
    c.rect(x, y + 8, x + 13, y + 12, '#c8b08a')
    rows = [
        '.....hhhh.....',
        '...hhhhhhhh...',
        '...rrrrrrrr...',
        '.hhhhhhhhhhhh.',
        '...kkkkkkkk...',
        '..kksssssskk..',
        '..ksesssses.k.',
        '..kssssssss...',
        '...sswwwwss...',
        '...ssmmmmss...',
        '....ssssss....',
        '..ccc.ss.ccc..',
        '.cccc....cccc.',
    ]
    c.pixels(x, y, rows, {
        'h': '#e8c048', 'r': '#c8202a', 'k': '#141020', 's': '#f8c890', 'e': '#141020',
        'w': '#ffffff', 'm': '#a01a2a', 'c': '#c8202a',
    })
    # hat brim shading + scar
    for i in range(1, 13):
        if c.get(x + i, y + 3) == '#e8c048' and i > 8:
            c.set(x + i, y + 3, '#c09430')
    c.set(x + 4, y + 7, '#a01a2a'); c.set(x + 4, y + 8, '#d88a70')


def wanted_poster():
    """Marine bounty poster, laid out like the real ones: big WANTED, photo,
    DEAD OR ALIVE, MONKEY·D·LUFFY, the berry sign + bounty, fine print and
    MARINE in the bottom-right corner. Nailed to a wooden notice board."""
    c = Canvas(40, 60)
    INK = '#3a2214'
    b = c.layer()
    for sx in (6, 31):
        b.shade(b.box(sx, 6, sx + 2, 59), WOOD[1:5], b.cyl_light(sx, sx + 2, 0.3))
    for y in range(4, 51):
        for x in range(3, 37):
            plank = (x - 3) // 8
            col = [WOOD[3], WOOD[2], WOOD[3], WOOD[2], WOOD[3]][plank]
            if (x - 3) % 8 == 0:
                col = WOOD[1]
            b.set(x, y, col)
    b.rect(3, 4, 36, 4, WOOD[4]); b.rect(3, 50, 36, 50, WOOD[1])
    b.rect(1, 2, 38, 4, WOOD[3]); b.rect(1, 2, 38, 2, WOOD[5]); b.rect(1, 4, 38, 4, WOOD[1])
    b.outline(tint=0.3)
    c.paste(b)
    p = c.layer()
    p.fill(p.box(5, 6, 34, 49), PAPER[4])
    rng = np.random.default_rng(5)
    for x in range(5, 35):
        if rng.random() < 0.25:
            p.a[49, x, 3] = 0
    p.a[6, 34, 3] = 0; p.a[7, 34, 3] = 0; p.a[49, 5, 3] = 0; p.a[6, 5, 3] = 0
    for y in range(6, 50):
        for x in range(5, 35):
            if p.a[y, x, 3] and (x >= 34 or y >= 48):
                p.set(x, y, PAPER[2])
            elif p.a[y, x, 3] and (x == 33 or y == 47):
                p.set(x, y, PAPER[3])
    # WANTED in heavy serif-ish capitals (two-pixel stems)
    BIG = {
        'W': ['x...x', 'x...x', 'x.x.x', 'x.x.x', '.x.x.'],
        'A': ['.xx.', 'x..x', 'xxxx', 'x..x', 'x..x'],
        'N': ['x..x', 'xx.x', 'x.xx', 'x..x', 'x..x'],
        'T': ['xxx', '.x.', '.x.', '.x.', '.x.'],
        'E': ['xxx', 'x..', 'xx.', 'x..', 'xxx'],
        'D': ['xx.', 'x.x', 'x.x', 'x.x', 'xx.'],
    }
    x = 6
    for ch in 'WANTED':
        rows = BIG[ch]
        p.pixels(x, 8, rows, {'x': INK})
        p.pixels(x, 9, [r.replace('x', 'y') for r in rows[:-1]] if False else [], {})
        x += len(rows[0]) + 1
    p.rect(6, 13, 33, 13, INK) if False else None
    # photo frame + Luffy
    p.rect(10, 15, 29, 31, INK)
    p.rect(11, 16, 28, 30, '#e8dcc0')
    luffy_photo(p, 13, 17)
    # DEAD OR ALIVE (small caps rendered as a dotted word-row)
    for gx, gw in ((8, 6), (16, 3), (21, 8)):
        for k in range(gw):
            p.set(gx + k, 33, INK if k % 2 == 0 else PAPER[2])
    # MONKEY·D·LUFFY (the big name line, 3px tall block letters)
    name = [(7, 9), (18, 1), (21, 9)]
    for gx, gw in name:
        for k in range(gw):
            col = INK
            p.set(gx + k, 35, col); p.set(gx + k, 37, col)
            if k % 2 == 0:
                p.set(gx + k, 36, col)
    p.set(17, 36, INK); p.set(20, 36, INK)  # the middle dots
    # berry sign + 3,000,000,000- (shortened to fit: ฿3,000…)
    p.pixels(7, 39, ['.x.', 'xx.', 'x.x', 'xx.', 'x.x', 'xx.', '.x.'], {'x': INK})
    text(p, '3', 11, 40, INK)
    p.set(15, 45, INK)
    text(p, '000', 16, 40, INK)
    p.set(28, 45, INK)
    for x in (29, 31):
        p.set(x, 43, INK)
    p.rect(32, 42, 32, 42, INK)
    # fine print + MARINE
    for x in range(7, 22):
        if x % 3:
            p.set(x, 47, '#8a6a46')
    p.pixels(24, 46, ['xxxxxxxx', 'x.xx.x.x'], {'x': INK})
    p.outline(tint=0.4)
    c.paste(p)
    for nx, ny in ((6, 7), (33, 7)):
        c.set(nx, ny, METAL[4]); c.set(nx + 1, ny + 1, METAL[1])
    grass_tufts(c, (3, 10, 28, 35), 59)
    return c


# =====================================================================
# P13  Pallet Town sign
# =====================================================================
def pallet_sign():
    """The Pallet Town signboard from the Kanto games: a plain wooden board on
    two posts reading PALLET TOWN / "Shades of your journey await!"."""
    c = Canvas(48, 38)
    s = c.layer()
    for sx in (8, 37):
        s.shade(s.box(sx, 6, sx + 2, 37), WOOD[1:5], s.cyl_light(sx, sx + 2, 0.3))
        s.rect(sx, 6, sx + 2, 6, WOOD[5])
    s.outline(tint=0.3)
    c.paste(s)
    b = c.layer()
    b.rect(2, 4, 45, 27, WOOD[4])
    for y in (10, 16, 22):
        b.rect(3, y, 44, y, WOOD[3])
    b.rect(2, 4, 45, 4, WOOD[5]); b.rect(2, 27, 45, 27, WOOD[2]); b.rect(45, 5, 45, 27, WOOD[2])
    b.rect(2, 5, 2, 27, WOOD[5])
    rng = np.random.default_rng(13)
    for _ in range(16):
        x, y = int(rng.integers(4, 40)), int(rng.integers(6, 26))
        for k in range(int(rng.integers(2, 6))):
            if b.get(x + k, y) == WOOD[4]:
                b.set(x + k, y, mixc(WOOD[4], WOOD[3], 0.6))
    t1, t2 = 'PALLET', 'TOWN'
    text(b, t1, 24 - text_width(t1) // 2, 7, '#2e1c10', shadow=WOOD[2])
    text(b, t2, 24 - text_width(t2) // 2, 14, '#2e1c10', shadow=WOOD[2])
    # "Shades of your journey await!" as a small script line
    x = 7
    for wlen in (6, 2, 4, 7, 5):
        for k in range(wlen):
            b.set(x + k, 22 if k % 3 else 21, '#4a2e1a')
            if k % 2 == 0:
                b.set(x + k, 23, '#4a2e1a')
        x += wlen + 2
    for nx, ny in ((9, 6), (38, 6), (9, 25), (38, 25)):
        b.set(nx, ny, METAL[3]); b.set(nx + 1, ny, METAL[1])
    b.outline(tint=0.3)
    c.paste(b)
    grass_tufts(c, (4, 13, 33, 42), 37)
    for x, y, col in ((20, 35, '#ff8aa8'), (27, 36, '#ffe066')):
        c.set(x, y, col); c.set(x, y + 1, GRASS[2])
    return c


# =====================================================================
# P14  No-Face (Kaonashi)
# =====================================================================
def noface():
    """Kaonashi: tall translucent black body, white oval mask with black eye
    slits (grey lids under), thin purple marks rising above the eyes, wider
    purple marks running down below them, and a small black mouth."""
    c = Canvas(36, 62)
    b = c.layer()
    body = b.poly([(17, 3), (23, 5), (26, 12), (27, 24), (29, 38), (32, 52), (34, 61), (2, 61), (4, 52), (7, 38), (9, 24), (10, 12), (12, 5)])
    body |= b.ell(18, 12, 8.5, 9)
    v = np.clip(0.95 - (b.xx - 6) / 34 - (b.yy) / 160, 0, 0.999)
    b.shade(body, BLACK[1:5], v)
    for x0, y0, x1, y1 in ((13, 30, 9, 60), (21, 32, 24, 60), (17, 40, 17, 60)):
        b.line(x0, y0, x1, y1, BLACK[0])
    b.line(12, 30, 8, 58, BLACK[3])
    b.outline(tint=0.2)
    a = b.a[..., 3].astype(float)
    fade = np.clip(1 - (b.yy - 34) / 70, 0.72, 1.0)
    b.a[..., 3] = np.where(a > 0, np.round(a * fade), 0).astype(np.uint8)
    c.paste(b)
    m = c.layer()
    mask = m.ell(18, 16, 6.4, 9.6)
    m.shade(mask, ['#b4b0c8', '#dcdae6', '#f6f5fa', '#ffffff'], m.sphere_light(18, 14, 9))
    MP, MPD = '#8a3aa8', '#6a2a88'
    for ex in (14, 20):
        # purple mark above: thin, tapering up towards the brow
        m.set(ex + 1, 8, MP); m.set(ex + 1, 9, MP); m.set(ex + 1, 10, MP); m.set(ex + 2, 10, MPD if ex == 20 else MP)
        m.set(ex + 1, 11, MP); m.set(ex + 2, 11, MP)
        # eye slit + grey lid line
        m.rect(ex, 13, ex + 2, 13, '#120c22')
        m.rect(ex + 1, 14, ex + 2, 14, '#8a8698') if ex == 14 else m.rect(ex, 14, ex + 1, 14, '#8a8698')
        # purple mark below: wider, tapering down the cheek
        m.rect(ex, 16, ex + 2, 17, MP)
        m.rect(ex + 1, 18, ex + 2, 19, MP) if ex == 14 else m.rect(ex, 18, ex + 1, 19, MP)
        m.set(ex + 1, 20, MPD)
        m.set(ex + 2, 17, MPD) if ex == 20 else None
    m.rect(17, 22, 19, 22, '#120c22')
    m.set(14, 9, '#ffffff'); m.set(13, 11, '#ffffff')
    m.outline(tint=0.2)
    c.paste(m)
    return c


# =====================================================================
# P12  Wings of Freedom flag (Survey Corps)
# =====================================================================


def wings_flag():
    c = Canvas(46, 64)
    p = c.layer()
    p.shade(p.box(4, 4, 6, 61), WOOD[1:5], p.cyl_light(4, 6, 0.3))
    p.fill(p.ell(5.5, 3, 2.2, 2.2), '#ffd84a'); p.set(4, 2, '#fff4b0'); p.set(6, 4, '#b8862a')
    p.outline(tint=0.3)
    c.paste(p)
    base = c.layer()
    base.shade(base.box(1, 59, 9, 63), STONE[1:5], base.cyl_light(1, 9, 0.3))
    base.rect(1, 59, 9, 59, STONE[5])
    base.outline(tint=0.3)
    c.paste(base)
    f = c.layer()
    top, bot, x0, x1 = 5, 38, 7, 44
    m = np.zeros((c.h, c.w), bool)
    for x in range(x0, x1 + 1):
        u = (x - x0) / (x1 - x0)
        off = math.sin(u * math.pi * 1.5) * 2.0 * u
        t, b2 = top + off, bot + off - u * 1.5
        m |= (f.xx == x) & (f.yy >= round(t)) & (f.yy <= round(b2))
    wave = np.sin((f.xx - x0) / (x1 - x0) * math.pi * 1.5 + 0.7)
    f.shade(m, FLAG[1:6], np.clip(0.55 + wave * 0.33 - (f.xx - x0) / 140, 0, 0.999))
    f.fill(m & (f.xx == x0), FLAG[1])
    f.outline(tint=0.28)
    e = c.layer()
    wings_emblem(e, 15, 10, np.ones((c.h, c.w), bool))
    e.outline(tint=0.35)
    f.paste(e)
    c.paste(f)
    for y in (7, 35):
        c.set(7, y, CREAM[3]); c.set(7, y + 1, CREAM[1])
    return c


# =====================================================================
# P08  Torii gate
# =====================================================================
VERM = ['#3a0e12', '#6a1c1a', '#94301f', '#b8482c', '#d2683e', '#e88e5c']


def torii():
    """Myojin torii of the Miyamizu shrine (Kimi no Na wa): weathered
    vermilion wood all over (no black cap), upswept kasagi with a dark
    weathered top, shimaki, nuki through the pillars, gakuzuka with a plaque,
    on stone footings."""
    c = Canvas(84, 74)
    g = c.layer()
    for (bx, tx) in ((15, 17), (62, 60)):
        m = g.poly([(bx, 70), (bx + 6, 70), (tx + 6, 16), (tx, 16)])
        g.shade(m, VERM[1:5], g.cyl_light(min(bx, tx), max(bx, tx) + 6, 0.3))
        # weathering streaks
        for y in range(22, 68, 9):
            g.set(bx + 4, y, VERM[1]); g.set(bx + 4, y + 1, VERM[1]); g.set(bx + 1, y + 4, VERM[4])
        g.shade(g.box(bx - 2, 68, bx + 8, 73), STONE[1:5], g.cyl_light(bx - 2, bx + 8, 0.3))
        g.rect(bx - 2, 68, bx + 8, 68, STONE[5])
    g.rect(6, 31, 77, 35, VERM[3]); g.rect(6, 31, 77, 31, VERM[4]); g.rect(6, 35, 77, 35, VERM[1])
    g.rect(6, 32, 6, 34, VERM[2]); g.rect(77, 32, 77, 34, VERM[1])
    g.rect(39, 17, 44, 31, VERM[2]); g.rect(39, 17, 39, 31, VERM[3])
    pl = g.box(37, 18, 46, 29)
    g.fill(pl, '#3a2418'); g.rect(37, 18, 46, 18, '#5a3a28'); g.rect(38, 19, 45, 28, '#2a1810')
    g.rect(39, 20, 44, 27, '#4a3020')
    for y in (21, 24):
        g.rect(40, y, 43, y, '#c8a050')
    g.set(41, 22, '#c8a050'); g.set(42, 25, '#c8a050'); g.set(41, 26, '#c8a050')
    g.rect(5, 12, 78, 16, VERM[3]); g.rect(5, 12, 78, 12, VERM[4]); g.rect(5, 16, 78, 16, VERM[1])
    top = np.zeros((c.h, c.w), bool)
    lifts = {}
    for x in range(2, 82):
        u = abs(x - 41.5) / 40
        lift = int(round((u ** 3) * 5))
        lifts[x] = lift
        bot = 11 - lift + (1 if u < 0.97 else 0)
        top |= (g.xx == x) & (g.yy >= 7 - lift) & (g.yy <= bot)
    g.shade(top, VERM[1:5], np.clip(0.85 - (g.yy - 4) / 10, 0, 0.999))
    for x, lift in lifts.items():
        g.set(x, 7 - lift, '#4a2a22')          # weathered dark top board
        g.set(x, 8 - lift, '#5e3428' if x < 62 else '#4a2a22')
    g.outline(tint=0.25)
    c.paste(g)
    return c


# =====================================================================
# P11  Bus stop (My Neighbor Totoro)
# =====================================================================
def bus_stop():
    """The Inafu-mae bus stop from My Neighbor Totoro: a round tin sign on a
    thin pole (blue upper band with the route, white face with 稲荷前), rust
    bleeding through, and the black umbrella Satsuki lends Totoro."""
    c = Canvas(40, 64)
    rng = np.random.default_rng(11)
    u = c.layer()
    um = u.poly([(25, 30), (30, 29), (35, 58), (32, 59)])
    u.shade(um, BLACK[1:5], u.cyl_light(25, 35, 0.3))
    u.line(27, 31, 33, 57, BLACK[3])
    u.line(28, 25, 28, 29, WOOD[3]); u.set(27, 24, WOOD[3]); u.set(26, 25, WOOD[3]); u.set(26, 26, WOOD[2])
    u.line(33, 59, 34, 61, METAL[2])
    u.outline(tint=0.25)
    c.paste(u)
    p = c.layer()
    p.shade(p.box(14, 20, 16, 59), METAL[1:5], p.cyl_light(14, 16, 0.3))
    for y in range(24, 58, 7):
        p.set(15, y, RUST[2]); p.set(15, y + 1, RUST[1]); p.set(14, y + 3, RUST[3])
    p.shade(p.box(10, 58, 20, 63), STONE[1:5], p.cyl_light(10, 20, 0.3))
    p.rect(10, 58, 20, 58, STONE[5])
    p.outline(tint=0.3)
    c.paste(p)
    s = c.layer()
    cx, cy, r = 15.5, 12.5, 11.5
    disc = s.ell(cx, cy, r, r)
    s.fill(disc, '#2e5cae')
    face = s.ell(cx, cy, r - 1.5, r - 1.5)
    s.fill(face, CREAM[4])
    s.fill(face & (s.yy <= 8), '#2e5cae')
    s.fill(face & (s.yy == 9), '#e8e4d8')
    s.fill(disc & ~face & (s.xx + s.yy < 22), '#4a7ad0')
    # route text on the blue band, stop name 稲荷前 on the white face
    for x in range(9, 23, 3):
        s.rect(x, 5, x + 1, 5, '#e8f0ff')
        s.set(x, 6, '#e8f0ff')
    GLY = [['x.xxx', 'xxx.x', '.x.xx', 'xx.x.', 'x.xxx'],
           ['.x.x.', 'xxxxx', '..x..', 'xxxxx', 'x.x.x'],
           ['x...x', 'xxxxx', '.x.x.', 'x.x.x', 'x.x.x']]
    for i, g in enumerate(GLY):
        s.pixels(6 + i * 6, 12, g, {'x': '#1e1a28'})
    s.rect(9, 18, 22, 18, '#b81c28')
    # rust and dents
    for _ in range(16):
        x, y = int(rng.integers(5, 27)), int(rng.integers(2, 24))
        if disc[y, x] and not (12 <= y <= 16 and 6 <= x <= 22):
            s.set(x, y, RUST[int(rng.integers(1, 4))])
    for x, y in ((22, 21), (23, 20), (21, 22), (8, 20)):
        s.set(x, y, RUST[2])
    s.outline(tint=0.3)
    c.paste(s)
    c.set(15, 12, METAL[4]) if False else None
    grass_tufts(c, (6, 23, 37), 63)
    return c


# =====================================================================
# P01  Ichiraku ramen stand
# =====================================================================
NOREN_GLYPHS = [  # ラ ー メ ン 一 楽
    ['xxxx', '....', 'xxxx', '...x', '..x.', '.x..'],
    ['....', '....', 'xxxx', '....', '....', '....'],
    ['...x', 'x..x', '.xx.', '.xx.', 'x..x', 'x...'],
    ['x...', '.x.x', '...x', '...x', '..x.', 'xx..'],
    ['....', '....', 'xxxxx', '....', '....', '....'],
    ['x.x.x', '.xxx.', 'xxxxx', '..x..', 'x.x.x', '.x.x.'],
]


def ramen_stand():
    """Ichiraku Ramen: open wooden stall with a pale-blue corrugated roof,
    white noren reading ラーメン一楽 in red, red trim along the counter, a
    white back wall with stacked bowls and black-topped stools."""
    c = Canvas(76, 66)
    w = c.layer()
    w.rect(6, 17, 69, 41, '#7a6458')
    w.rect(6, 17, 69, 27, '#5a4640')
    # shelf with stacked white bowls + red backsplash
    w.rect(8, 32, 67, 32, WOOD[2]); w.rect(8, 33, 67, 33, WOOD[1])
    for bx in range(10, 66, 7):
        w.rect(bx, 29, bx + 4, 31, '#ffffff'); w.rect(bx, 31, bx + 4, 31, '#c8c8d4'); w.rect(bx + 1, 28, bx + 3, 28, '#d8d8e2')
        w.rect(bx, 30, bx + 4, 30, '#e0505a')
    w.rect(6, 35, 69, 41, '#c41e2a'); w.rect(6, 35, 69, 35, '#e04a3a')
    c.paste(w)
    p = c.layer()
    for px in (3, 69):
        p.shade(p.box(px, 14, px + 3, 60), WOOD[1:5], p.cyl_light(px, px + 3, 0.3))
    p.outline(tint=0.3)
    c.paste(p)
    k = c.layer()
    k.rect(2, 40, 73, 42, '#f2eee6'); k.rect(2, 40, 73, 40, '#ffffff'); k.rect(2, 42, 73, 42, '#c8c4bc')
    k.rect(2, 43, 73, 45, '#c41e2a'); k.rect(2, 43, 73, 43, '#e04a3a'); k.rect(2, 45, 73, 45, '#8a1420')
    for x in range(4, 72):
        for y in range(46, 62):
            k.set(x, y, WOOD[3] if (x - 4) % 6 not in (0, 5) else (WOOD[2] if (x - 4) % 6 == 5 else WOOD[4]))
    k.rect(4, 59, 71, 61, WOOD[1]); k.rect(4, 59, 71, 59, WOOD[2])
    k.outline(tint=0.3)
    c.paste(k)
    # bowls on the counter
    for bx in (16, 56):
        b = c.layer()
        b.fill(b.ell(bx, 38.5, 4, 2.5) & (b.yy >= 38), '#ffffff')
        b.rect(bx - 3, 39, bx + 3, 39, '#c41e2a')
        b.fill(b.ell(bx, 38, 4, 1.3), BROTH[3]); b.set(bx - 1, 37, NOODLE[2]); b.set(bx + 1, 38, '#f06a9a')
        b.outline(tint=0.3)
        c.paste(b)
        for i, (dx, dy) in enumerate(((0, -2), (1, -3), (1, -4), (0, -5), (0, -6), (1, -7))):
            c.set(bx + dx, 36 + dy - 1, '#ffffff', alpha=150 - i * 18)
    # noren: six white panels, ラ ー メ ン 一 楽
    n = c.layer()
    panels = [(7, 16), (18, 27), (29, 37), (39, 47), (49, 57), (59, 68)]
    for i, (x0, x1) in enumerate(panels):
        ln = 11
        for x in range(x0, x1 + 1):
            for y in range(17, 17 + ln):
                uu = (x - x0) / (x1 - x0)
                col = CREAM[4] if uu < 0.3 else (CREAM[3] if uu < 0.85 else CREAM[2])
                if y >= 17 + ln - 2:
                    col = CREAM[2] if uu < 0.85 else CREAM[1]
                n.set(x, y, col)
        gl = NOREN_GLYPHS[i]
        n.pixels(x0 + (x1 - x0 + 1 - len(gl[2])) // 2, 19, gl, {'x': '#c41e2a'})
    n.outline(tint=0.3)
    c.paste(n)
    # roof: pale-blue corrugated sheet, eave shadow
    r = c.layer()
    roof = r.poly([(0, 16), (7, 6), (68, 6), (75, 16)])
    for y in range(6, 17):
        for x in range(0, 76):
            if roof[y, x]:
                ridge = (x % 3 == 0)
                col = ['#9cc8dc', '#7eb0c8'][1 if ridge else 0] if y < 11 else ['#7eb0c8', '#5e90ac'][1 if ridge else 0]
                r.set(x, y, col)
    r.rect(7, 6, 68, 6, '#c4e2ee')
    r.rect(0, 15, 75, 16, '#3e6a88'); r.rect(0, 15, 75, 15, '#4e7c98')
    r.outline(tint=0.3)
    c.paste(r)
    # stools: black round seats on chrome legs
    for sx in (13, 25, 49, 61):
        st = c.layer()
        st.shade(st.box(sx - 1, 55, sx + 1, 64), METAL[2:5], st.cyl_light(sx - 1, sx + 1, 0.3))
        st.rect(sx - 3, 64, sx + 3, 64, METAL[1])
        st.fill(st.ell(sx + 0.5, 53.5, 5.2, 2.6), BLACK[1])
        st.fill(st.ell(sx + 0.5, 52.8, 4.6, 1.7), BLACK[3])
        st.set(sx - 2, 52, BLACK[5]); st.set(sx - 1, 52, BLACK[5])
        st.outline(base='#0a0612', tint=0.5)
        c.paste(st)
    return c


def wings_emblem(c, ox, oy, clip):
    """Wings of Freedom crest (Survey Corps): silver shield, darker left half,
    lighter right half; blue wing behind on the left, white wing in front on
    the right, feathers sweeping up and outwards, the white wing tip breaking
    out of the shield's top-right corner."""
    W, H = 20, 23
    sh = c.poly([(ox, oy), (ox + W - 1, oy), (ox + W - 1, oy + 14), (ox + W // 2, oy + H - 1), (ox, oy + 14)])
    c.fill(sh & clip, '#eceef4')
    inner = c.poly([(ox + 1, oy + 1), (ox + W - 2, oy + 1), (ox + W - 2, oy + 14), (ox + W // 2, oy + H - 3), (ox + 1, oy + 14)])
    c.fill(inner & clip & (c.xx < ox + W // 2), '#7e8294')
    c.fill(inner & clip & (c.xx >= ox + W // 2), '#aeb2c0')
    rx, ry = ox + W // 2, oy + 18  # wing root
    # blue wing (behind, left): feathers from the root up and to the left
    tips_b = [(ox + 3, oy + 1), (ox + 2, oy + 4), (ox + 2, oy + 7), (ox + 2, oy + 10), (ox + 3, oy + 13), (ox + 5, oy + 15)]
    for i, (tx, ty) in enumerate(tips_b):
        c.line(rx - 1, ry - 3 - i * 0.2, tx, ty, BLUE[2])
        c.line(rx - 1, ry - 2 - i * 0.2, tx, ty + 1, BLUE[1])
        c.set(tx, ty, BLUE[4])
    # white wing (front, right): feathers sweep up and to the right
    tips_w = [(ox + W + 1, oy - 3), (ox + W, oy + 1), (ox + W - 1, oy + 5), (ox + W - 2, oy + 9), (ox + W - 3, oy + 12), (ox + W - 5, oy + 15)]
    for i, (tx, ty) in enumerate(tips_w):
        c.line(rx - 2, ry - 1 - i * 0.6, tx, ty, '#ffffff')
        c.line(rx - 2, ry - i * 0.6, tx, ty + 1, '#c4c8d6')
    c.line(rx - 2, ry - 1, rx - 2 - 4, oy + H + 1, '#ffffff')    # white stem out bottom-left
    c.line(rx + 1, ry - 2, rx + 4, oy + H, BLUE[2])               # blue stem out bottom-right


# =====================================================================
# =====================================================================
# v8: three props per world. Each world now owns exactly three props from its
# own series (see theme.json decorations[].world).
# =====================================================================
GREEN = ['#12301c', '#1e5030', '#2e7444', '#46985a', '#6cbc78', '#a6e0a8']
WIST = ['#3a1e5a', '#5a2e8a', '#7e4ab4', '#a274d4', '#c8a4ec', '#e8d4fa']
LWOOD = ['#5a3a1c', '#8a5e2e', '#b8874a', '#d8ae6c', '#f0d29a']
SKIN = ['#a8684a', '#c88a60', '#e8b088', '#f8d0a8']
INK = '#1a1424'


def top_light(c, y0, y1):
    """Value falling from 1 at y0 to 0 at y1: for shapes lit from above."""
    return np.clip(1 - (c.yy - y0) / max(1, (y1 - y0)), 0, 0.999)


# ---------- Kame House ----------
def capsule():
    """Hoi-Poi capsule (Capsule Corp.) lying on its side: white body, metal cap,
    red release button and the blue Capsule Corp. ring."""
    c = Canvas(42, 22)
    g = c.layer()
    body = g.ell(9, 11, 8, 8) | g.box(9, 3, 32, 18) | g.ell(32, 11, 8, 8)
    g.shade(body, WHITE[1:6], top_light(g, 3, 19))
    cap = body & (g.xx <= 16)
    g.shade(cap, METAL[1:6], top_light(g, 3, 19))
    g.fill(body & (g.xx >= 16) & (g.xx <= 17), '#2a2240')
    g.fill(g.ell(11, 6, 2.4, 1.6), RED[3]); g.set(10, 5, RED[5])
    g.fill(g.ell(27, 11, 4.0, 4.0), BLUE[2]); g.fill(g.ell(27, 11, 2.6, 2.6), WHITE[4])
    g.fill(g.ell(28.2, 11, 1.6, 1.6), BLUE[3])
    g.rect(20, 5, 36, 5, '#ffffff')
    g.outline(); c.paste(g)
    return c


def turtle_shell():
    """Master Roshi's turtle shell: a green dome of hex plates with a cream rim
    and the two shoulder straps."""
    c = Canvas(46, 34)
    g = c.layer()
    dome = g.ell(23, 28, 20, 25) & (g.yy <= 28)
    g.shade(dome, GREEN[1:6], g.sphere_light(20, 20, 22))

    def hexagon(cx, cy, r):
        pts = [(cx + r * math.cos(math.radians(a)), cy + r * 0.8 * math.sin(math.radians(a))) for a in range(0, 361, 60)]
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            g.line(x0, y0, x1, y1, GREEN[0])
    for hx, hy in ((23, 12), (14, 18), (32, 18), (23, 22), (8, 25), (38, 25)):
        hexagon(hx, hy, 5.2)
    g.fill(dome & g.ell(17, 9, 4, 2.4), GREEN[5])
    rim = g.ell(23, 29, 21, 4.2)
    g.shade(rim, STRAW[1:6], top_light(g, 25, 33))
    for x in (14, 31):
        g.rect(x, 4 + abs(x - 23) // 3, x + 1, 27, WOOD[2]); g.rect(x, 4 + abs(x - 23) // 3, x, 27, WOOD[4])
    g.outline(); c.paste(g)
    return c


# ---------- Pallet Town ----------
def pokedex():
    """Kanto Pokédex, front view: red case, the big blue lens, three status
    lights, the green screen and the d-pad."""
    c = Canvas(36, 44)
    g = c.layer()
    g.shade(g.box(4, 4, 31, 43), RED[1:5], g.cyl_light(4, 31, 0.3))
    g.rect(4, 4, 31, 4, RED[5]); g.rect(4, 17, 31, 17, RED[0])
    g.fill(g.ell(11, 10.5, 5.2, 5.2), WHITE[4])
    lens = g.ell(11, 10.5, 3.8, 3.8)
    g.shade(lens, BLUE[1:6], g.sphere_light(11, 10.5, 3.8))
    g.set(10, 9, '#ffffff'); g.set(9, 10, BLUE[5])
    for i, col in enumerate((RED[4], '#ffd040', '#5ad05a')):
        g.fill(g.ell(19.5 + i * 4, 8, 1.5, 1.5), col)
    g.rect(8, 21, 27, 33, INK)
    g.rect(9, 22, 26, 32, '#7ad0a0')
    for y in (24, 27, 30):
        g.rect(11, y, 22 - (y % 4), y, '#4a9a72')
    g.rect(10, 37, 14, 38, INK); g.rect(11, 36, 13, 39, INK)
    g.fill(g.ell(22.5, 37.5, 1.6, 1.6), INK); g.fill(g.ell(26.5, 37.5, 1.6, 1.6), INK)
    g.outline(); c.paste(g)
    return c


# ---------- U.A. High ----------
def allmight_poster():
    """A U.A. hallway poster of All Might: the V of golden hair, shadowed eyes
    and the grin, on a blue and red split, propped on a wooden easel."""
    c = Canvas(42, 60)
    g = c.layer()
    g.shade(g.box(8, 44, 10, 59), WOOD[1:5], g.cyl_light(8, 10)); g.shade(g.box(31, 44, 33, 59), WOOD[1:5], g.cyl_light(31, 33))
    board = g.box(3, 3, 38, 46)
    split = (g.yy - 3) < (g.xx - 3) * 1.25
    g.fill(board & split, BLUE[2]); g.fill(board & ~split, RED[2])
    g.fill(board & split & (g.yy < 8), BLUE[3])
    g.fill(g.box(3, 3, 38, 3) | g.box(3, 46, 38, 46) | g.box(3, 3, 3, 46) | g.box(38, 3, 38, 46), PAPER[4])
    face = g.ell(20.5, 27, 8.5, 10)
    g.shade(face, SKIN, g.sphere_light(19, 25, 10))
    hair = g.poly([(11, 22), (15, 4), (19, 18)]) | g.poly([(22, 18), (26, 4), (30, 22)]) | (g.ell(20.5, 20, 10, 5) & (g.yy <= 21))
    g.shade(hair, STRAW[2:6], top_light(g, 4, 22))
    g.rect(14, 25, 18, 27, INK); g.rect(23, 25, 27, 27, INK)
    g.set(16, 26, '#4aa0f0'); g.set(25, 26, '#4aa0f0')
    g.rect(15, 31, 26, 34, '#ffffff')
    for x in range(16, 26, 2):
        g.rect(x, 31, x, 34, '#c8c8d8')
    g.rect(15, 32, 26, 32, '#c8c8d8')
    text(g, 'UA', 28, 39, '#ffffff')
    g.outline(); c.paste(g)
    return c


def hero_case():
    """A hero costume case from U.A.'s support course: brushed metal, a red
    band and the U.A. letters."""
    c = Canvas(42, 32)
    g = c.layer()
    g.shade(g.box(3, 9, 38, 31), METAL[1:6], g.cyl_light(3, 38, 0.3))
    g.rect(3, 9, 38, 9, METAL[5])
    g.rect(15, 3, 26, 4, INK); g.rect(15, 3, 16, 9, INK); g.rect(25, 3, 26, 9, INK)
    g.rect(3, 17, 38, 20, RED[3]); g.rect(3, 17, 38, 17, RED[4])
    g.rect(8, 11, 10, 15, STRAW[3]); g.rect(31, 11, 33, 15, STRAW[3]); g.set(8, 11, STRAW[5]); g.set(31, 11, STRAW[5])
    text(g, 'UA', 18, 23, INK)
    g.outline(); c.paste(g)
    return c


def training_robot():
    """A 1-point villain robot from the U.A. entrance exam: green shell, one
    wheel, a red visor and a painted 1."""
    c = Canvas(48, 52)
    g = c.layer()
    g.fill(g.ell(24, 46, 6.5, 5.5), INK); g.fill(g.ell(24, 46, 3.2, 2.8), METAL[3]); g.set(23, 45, METAL[5])
    for x0 in (5, 38):
        g.shade(g.box(x0, 24, x0 + 5, 37), METAL[1:5], g.cyl_light(x0, x0 + 5)); g.rect(x0, 37, x0 + 5, 39, INK)
    body = g.ell(24, 31, 15, 12)
    g.shade(body, GREEN[1:6], g.sphere_light(20, 26, 15))
    head = g.ell(24, 14, 10, 8.5)
    g.shade(head, GREEN[1:6], g.sphere_light(21, 11, 10))
    g.rect(15, 13, 33, 17, INK); g.rect(17, 14, 31, 15, RED[4]); g.rect(17, 14, 20, 14, RED[5])
    g.line(24, 5, 24, 2, METAL[3]); g.set(24, 1, RED[4])
    g.pixels(22, 27, ['.x.', 'xx.', '.x.', '.x.', 'xxx'], {'x': '#fff0a8'})
    g.outline(); c.paste(g)
    return c


# ---------- Miyamizu Shrine ----------
def kumihimo():
    """Kumihimo, the braided cords of the Miyamizu shrine: three finished
    braids hanging from a small wooden rack, tassels at the ends."""
    c = Canvas(36, 42)
    g = c.layer()
    for x0 in (5, 27):
        g.shade(g.box(x0, 8, x0 + 3, 41), WOOD[1:6], g.cyl_light(x0, x0 + 3))
    g.rect(3, 5, 32, 8, WOOD[3]); g.rect(3, 5, 32, 5, WOOD[5]); g.rect(3, 8, 32, 8, WOOD[1])
    cords = [(RED[2], RED[4]), ('#c07818', '#f0c050'), (BLUE[2], BLUE[4])]
    for i, (a, b) in enumerate(cords):
        x = 12 + i * 5
        end = 30 + i * 3
        for y in range(9, end):
            first = (y // 2) % 2 == 0
            g.set(x, y, a if first else b); g.set(x + 1, y, b if first else a)
        g.rect(x - 1, end, x + 2, end + 1, a); g.rect(x - 1, end + 2, x + 2, end + 5, b)
        g.rect(x - 1, end + 5, x + 2, end + 5, a)
    g.outline(); c.paste(g)
    return c


def stone_lantern():
    """A granite tōrō from the shrine grounds: stepped base, pillar, the lit
    fire box and a wide roof with a jewel knob, a little moss at the foot."""
    c = Canvas(36, 60)
    g = c.layer()
    for (x0, y0, x1, y1) in ((7, 52, 28, 59), (11, 46, 24, 51), (15, 31, 20, 45), (9, 27, 26, 30), (11, 17, 24, 26)):
        g.shade(g.box(x0, y0, x1, y1), STONE[1:6], g.cyl_light(x0, x1, 0.3))
        g.rect(x0, y0, x1, y0, STONE[5])
    g.rect(14, 19, 21, 24, '#e8a040'); g.rect(15, 20, 20, 23, '#ffd070'); g.rect(16, 21, 19, 22, '#fff2b0')
    roof = g.poly([(2, 17), (17.5, 6), (33, 17)])
    g.shade(roof, STONE[1:6], top_light(g, 6, 17))
    g.rect(2, 16, 33, 17, STONE[2]); g.set(2, 15, STONE[3]); g.set(33, 15, STONE[3])
    g.fill(g.ell(17.5, 4, 2.6, 2.6), STONE[3]); g.set(17, 3, STONE[5])
    for (x, y) in ((8, 57), (9, 56), (10, 57), (26, 58), (27, 57), (12, 50), (22, 49)):
        g.set(x, y, LEAF[3])
    g.outline(); c.paste(g)
    return c


# ---------- Fujikasane ----------
def wisteria():
    """A wisteria trellis from Mount Fujikasane, where the flowers keep demons
    out all year: two posts, a beam, leaves and hanging purple racemes."""
    c = Canvas(64, 62)
    g = c.layer()
    for x0 in (6, 54):
        g.shade(g.box(x0, 10, x0 + 3, 61), WOOD[1:6], g.cyl_light(x0, x0 + 3))
    g.rect(2, 7, 61, 11, WOOD[3]); g.rect(2, 7, 61, 7, WOOD[5]); g.rect(2, 11, 61, 11, WOOD[1])
    for x in range(2, 63, 4):
        g.fill(g.ell(x + 1, 6, 3.2, 2.6), LEAF[2 + (x // 4) % 3])
    for i, x in enumerate(range(13, 53, 5)):
        ln = 15 + (i * 7) % 13
        for k in range(ln):
            w = max(0.6, 2.7 - k / ln * 2.3)
            g.fill(g.ell(x, 12.5 + k, w, 0.9), WIST[2 + ((k + i) % 3)])
        g.set(x - 1, 13, WIST[5]); g.set(x, 16, WIST[5]); g.set(x - 1, 19, WIST[4])
    g.outline(); c.paste(g)
    return c


def katana_rack():
    """A katana kake holding two Nichirin swords: black lacquered saya, gold
    tsuba and wrapped hilts (one black-and-green, one red-and-white)."""
    c = Canvas(50, 36)
    g = c.layer()
    g.shade(g.box(4, 31, 45, 35), WOOD[1:5], top_light(g, 31, 35)); g.rect(4, 31, 45, 31, WOOD[5])
    for x0 in (11, 37):
        g.shade(g.box(x0, 7, x0 + 3, 31), WOOD[1:6], g.cyl_light(x0, x0 + 3))
    swords = ((11, '#2e7444', INK), (21, RED[3], '#f0e8e0'))
    for y, wrap_a, wrap_b in swords:
        g.rect(15, y, 47, y + 2, BLACK[3]); g.rect(15, y, 47, y, BLACK[5]); g.rect(46, y, 47, y + 2, STRAW[3])
        g.rect(13, y - 1, 14, y + 3, STRAW[3]); g.set(13, y - 1, STRAW[5])
        g.rect(2, y, 12, y + 2, INK)
        for x in range(3, 12, 2):
            g.set(x, y + 1, wrap_a); g.set(x + 1, y, wrap_b); g.set(x + 1, y + 2, wrap_b)
    g.outline(); c.paste(g)
    return c


def nezuko_box():
    """The wooden box Tanjiro carries Nezuko in: pale kiri wood with a frame,
    the sliding lid and the dark carrying straps."""
    c = Canvas(36, 48)
    g = c.layer()
    g.shade(g.box(5, 7, 30, 46), LWOOD, g.cyl_light(5, 30, 0.3))
    for y in range(12, 44, 5):
        g.rect(7, y, 28, y, LWOOD[1] if y % 2 else LWOOD[2])
    g.rect(4, 4, 31, 7, WOOD[3]); g.rect(4, 4, 31, 4, WOOD[5]); g.rect(4, 44, 31, 47, WOOD[2])
    g.rect(5, 16, 30, 17, WOOD[2])
    for x in (10, 24):
        g.rect(x, 7, x + 1, 44, '#3a3050'); g.set(x, 7, '#5a5070')
    g.fill(g.ell(17.5, 30, 2.2, 2.2), '#c84a4a'); g.set(17, 29, '#ff8a8a')
    g.outline(); c.paste(g)
    return c


# ---------- Shiganshina ----------
def cannon():
    """A wall cannon of the Garrison: iron barrel with reinforcing bands on a
    wooden carriage with spoked wheels."""
    c = Canvas(60, 38)
    g = c.layer()
    g.shade(g.poly([(10, 24), (46, 20), (48, 31), (8, 31)]), WOOD[1:6], top_light(g, 20, 31))
    dx, dy = 44, -12
    ln = math.hypot(dx, dy)
    nx, ny = -dy / ln, dx / ln
    barrel = g.poly([(6, 21), (50, 9), (52, 16), (8, 28)])
    across = ((g.xx - 6) * nx + (g.yy - 21) * ny) / 7.5
    g.shade(barrel, BLACK[1:6], np.clip(1 - np.abs(across - 0.25) * 1.6, 0, 0.999))
    for t in (0.25, 0.55, 0.85):
        x, y = 7 + 44 * t, 24.5 - 12 * t
        g.line(x - 2, y - 4, x + 2, y + 4, BLACK[5])
    g.fill(g.ell(51.5, 12.5, 2.2, 4), BLACK[4]); g.fill(g.ell(52, 12.5, 1.1, 2.4), '#06040c')
    for wx in (15, 41):
        g.fill(g.ell(wx, 30, 7, 7), WOOD[1]); g.fill(g.ell(wx, 30, 5.2, 5.2), WOOD[3])
        for a in range(0, 180, 45):
            g.line(wx - 5 * math.cos(math.radians(a)), 30 - 5 * math.sin(math.radians(a)), wx + 5 * math.cos(math.radians(a)), 30 + 5 * math.sin(math.radians(a)), WOOD[1])
        g.fill(g.ell(wx, 30, 1.6, 1.6), METAL[3])
    g.outline(); c.paste(g)
    return c


def supply_crates():
    """Survey Corps supply crates stacked by the gate, with a spare gas canister
    for the ODM gear leaning against them."""
    c = Canvas(54, 44)
    g = c.layer()

    def crate(x0, y0, x1, y1):
        g.shade(g.box(x0, y0, x1, y1), WOOD[2:6], g.cyl_light(x0, x1, 0.3))
        for y in range(y0 + 4, y1, 4):
            g.rect(x0 + 1, y, x1 - 1, y, WOOD[1])
        g.line(x0 + 1, y0 + 1, x1 - 1, y1 - 1, WOOD[1]); g.line(x0 + 1, y1 - 1, x1 - 1, y0 + 1, WOOD[1])
        g.rect(x0, y0, x1, y0, WOOD[5])
        for (x, y) in ((x0, y0), (x1, y0), (x0, y1), (x1, y1)):
            g.set(x, y, METAL[4])
    crate(3, 21, 26, 43)
    crate(25, 26, 44, 43)
    crate(7, 4, 24, 20)
    g.shade(g.box(45, 18, 50, 43), METAL[1:6], g.cyl_light(45, 50))
    g.fill(g.ell(47.5, 18, 2.6, 1.6), METAL[4]); g.rect(47, 14, 48, 17, METAL[2])
    g.rect(45, 30, 50, 31, '#2a2240')
    g.outline(); c.paste(g)
    return c


# ---------- Tokyo-3 ----------
def utility_pole():
    """Tokyo-3's endless power poles: a concrete pole with two cross-arms,
    insulators, a transformer drum and a yellow number plate."""
    c = Canvas(46, 94)
    g = c.layer()
    g.shade(g.box(20, 6, 25, 93), STONE[1:6], g.cyl_light(20, 25))
    g.rect(20, 6, 25, 6, STONE[5])
    for y, w in ((14, 19), (27, 14)):
        g.rect(22 - w, y, 23 + w, y + 2, METAL[2]); g.rect(22 - w, y, 23 + w, y, METAL[4])
        for x in (22 - w + 2, 22 - w + 8, 23 + w - 8, 23 + w - 2):
            g.fill(g.ell(x, y - 2, 1.4, 1.9), '#d8dce8'); g.set(x, y - 3, '#ffffff')
    g.shade(g.box(26, 38, 32, 50), METAL[1:6], g.cyl_light(26, 32))
    g.rect(26, 38, 32, 38, METAL[5]); g.rect(25, 43, 25, 44, METAL[2])
    g.rect(20, 62, 25, 67, '#f0c030'); g.rect(21, 64, 24, 64, INK)
    g.outline(); c.paste(g)
    for y in (12, 25):
        c.line(0, y + 1, 4, y, INK); c.line(41, y, 45, y + 1, INK)
    return c


def vending_machine():
    """A Japanese drink vending machine on a Tokyo-3 street: white cabinet, a
    red header, three lit rows of cans, the coin panel and the drop slot."""
    c = Canvas(38, 62)
    g = c.layer()
    g.shade(g.box(3, 3, 34, 61), WHITE[1:6], g.cyl_light(3, 34, 0.3))
    g.rect(3, 3, 34, 9, RED[3]); g.rect(3, 3, 34, 3, RED[5])
    g.rect(6, 12, 31, 35, '#16233f')
    cans = [BLUE[3], RED[3], '#e0a020', '#46985a', '#e8e8f0']
    for r in range(3):
        for k in range(5):
            x, y = 8 + k * 5, 14 + r * 7
            g.rect(x, y, x + 2, y + 4, cans[(r + k) % 5]); g.set(x, y, '#ffffff')
            g.set(x + 1, y + 5, '#7af07a')
    g.rect(24, 38, 31, 45, METAL[2]); g.rect(26, 40, 29, 41, INK); g.rect(26, 43, 29, 43, '#f05050')
    g.rect(7, 50, 30, 56, INK); g.rect(8, 51, 29, 51, METAL[3])
    g.outline(); c.paste(g)
    return c


def barricade():
    """A NERV road barricade on an emergency-closed street: A-frame legs and
    two boards in yellow and black hazard stripes."""
    c = Canvas(56, 32)
    g = c.layer()
    for x in (9, 46):
        g.fill(g.poly([(x - 5, 31), (x - 3, 31), (x + 1, 7), (x - 1, 7)]), METAL[2])
        g.fill(g.poly([(x + 3, 31), (x + 5, 31), (x + 1, 7), (x - 1, 7)]), METAL[3])
    for y in (9, 19):
        board = g.box(2, y, 53, y + 5)
        stripe = ((g.xx + g.yy) // 4) % 2 == 0
        g.fill(board & stripe, '#f0c030'); g.fill(board & ~stripe, INK)
        g.fill(board & stripe & (g.yy == y), '#ffe680')
    g.outline(); c.paste(g)
    return c


# ---------- Festival (weekly shop) ----------
BAMBOO = ['#2a3a14', '#46601e', '#6a8a2c', '#92b244', '#bcd670']


def festival_lanterns():
    """Matsuri lanterns: a rope between two bamboo poles with five glowing
    paper chochin in red and white, a festival-week prize from the shop."""
    c = Canvas(66, 58)
    g = c.layer()
    for x0 in (3, 59):
        g.shade(g.box(x0, 6, x0 + 3, 57), BAMBOO, g.cyl_light(x0, x0 + 3))
        for y in (16, 30, 44):
            g.rect(x0, y, x0 + 3, y, BAMBOO[0])
        g.fill(g.ell(x0 + 1.5, 5, 2.4, 2.4), BAMBOO[3])
    sag = lambda x: 8 + 6 * math.sin(math.pi * (x - 5) / 56)
    for x in range(5, 61):
        g.set(x, sag(x), '#3a2a1c')
    for i, x in enumerate((13, 23, 33, 43, 53)):
        top = int(round(sag(x))) + 1
        g.rect(x, top, x, top + 2, '#3a2a1c')
        body = g.ell(x + 0.5, top + 9, 4.6, 6.2)
        ramp = ['#7a1020', '#b02030', '#e04040', '#ff7a5a', '#ffc08a'] if i % 2 == 0 else ['#a0705a', '#d8b08a', '#f4dcb4', '#fff2d8', '#ffffff']
        g.shade(body, ramp, g.sphere_light(x - 0.5, top + 7, 6.2))
        for y in (top + 5, top + 9, top + 13):
            g.rect(x - 3, y, x + 4, y, ramp[1])
        g.rect(x - 2, top + 3, x + 3, top + 3, '#2a1c14'); g.rect(x - 2, top + 15, x + 3, top + 15, '#2a1c14')
        g.set(x - 1, top + 7, '#fff2c0')
    g.outline(); c.paste(g)
    return c


PROPS = {
    'P01': ('ichiraku', ramen_stand),
    'P02': ('training-posts', posts),
    'P03': ('dragon-ball', dragonball),
    'P04': ('mikan-tree', mikan_tree),
    'P05': ('wanted-poster', wanted_poster),
    'P06': ('straw-hat', strawhat),
    'P07': ('poke-ball', pokeball),
    'P08': ('torii', torii),
    'P09': ('susuwatari', susuwatari),
    'P10': ('miso-ramen', miso_ramen),
    'P11': ('bus-stop', bus_stop),
    'P12': ('wings-flag', wings_flag),
    'P13': ('pallet-sign', pallet_sign),
    'P14': ('no-face', noface),
    'P15': ('capsule', capsule),
    'P16': ('turtle-shell', turtle_shell),
    'P17': ('pokedex', pokedex),
    'P18': ('all-might-poster', allmight_poster),
    'P19': ('hero-case', hero_case),
    'P20': ('training-robot', training_robot),
    'P21': ('kumihimo', kumihimo),
    'P22': ('stone-lantern', stone_lantern),
    'P23': ('wisteria', wisteria),
    'P24': ('katana-rack', katana_rack),
    'P25': ('nezuko-box', nezuko_box),
    'P26': ('cannon', cannon),
    'P27': ('supply-crates', supply_crates),
    'P28': ('utility-pole', utility_pole),
    'P29': ('vending-machine', vending_machine),
    'P30': ('barricade', barricade),
    'P31': ('festival-lanterns', festival_lanterns),
}


def contact_sheet(images, path, scale=4):
    """Props on a ground line next to a few characters, at the same scale."""
    sprites = os.path.join(ROOT, 'themes', 'isekai-desk', 'sprites')
    chars = [Image.open(os.path.join(sprites, n + '.png')).convert('RGBA') for n in ('luffy', 'naruto', 'totoro')]
    rows = [chars[:2] + images[:5], images[5:10], chars[2:] + images[10:]]
    pad = 6
    widths = [sum(im.width for im in r) + pad * (len(r) + 1) for r in rows]
    rh = [max(im.height for im in r) + 10 for r in rows]
    W, Hh = max(widths), sum(rh)
    sheet = Image.new('RGBA', (W, Hh), (92, 140, 92, 255))
    y = 0
    for r, h in zip(rows, rh):
        Image.Image.paste(sheet, Image.new('RGBA', (W, 10), (60, 110, 60, 255)), (0, y + h - 10))
        x = pad
        for im in r:
            sheet.alpha_composite(im, (x, y + h - 10 - im.height))
            x += im.width + pad
        y += h
    sheet = sheet.resize((W * scale, Hh * scale), Image.NEAREST)
    sheet.save(path)


def main():
    os.makedirs(OUT, exist_ok=True)
    images = []
    for pid, (slug, fn) in PROPS.items():
        c = fn()
        assert c.w > 32, f'{slug}: canvas must be wider than 32px'
        c.save(os.path.join(OUT, slug + '.png'))
        images.append(Image.fromarray(c.a, 'RGBA'))
        print(f'{pid} {slug:16s} {c.w}x{c.h}')
    if '--sheet' in sys.argv:
        contact_sheet(images, sys.argv[sys.argv.index('--sheet') + 1])


if __name__ == '__main__':
    main()
