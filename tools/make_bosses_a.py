"""Generate the hand-made boss sprites for five worlds of the Isekai Desk theme:
Sea King (One Piece), Shukaku (Naruto), Majin Buu (Dragon Ball Z),
Mewtwo (Pokemon) and the USJ Nomu (My Hero Academia).

    python tools/make_bosses_a.py              # writes themes/isekai-desk/bosses/<id>*.png + <id>.json
    python tools/make_bosses_a.py --sheet X    # also writes a 3x contact sheet (hitbox + weak points drawn)
    python tools/make_bosses_a.py --only nomu  # just one boss

Every boss is painted part by part at its final resolution (1 art pixel = the
same grid as the 64x64 characters). A part is a mask (ellipse, polygon,
tapered limb...) filled with a hand-picked hue-shifted ramp; it is shaded
from the upper left by a little height-field "pillow" model and gets a dark
contour where it overlaps what is behind it. Faces, markings, teeth and
fingers are placed pixel by pixel on top. A 1px outline, tinted by the
colour it surrounds, goes around the finished silhouette (like the
characters), then semi-transparent effects (glows, water, sand) go on top.

Poses (see src/render/boss-art.js preloadBossArt): idle x4 (loop),
wind x2 (winding up the special), stagger x2 (dazed).
The manifest gives the hit ellipse [rx, ry, ox, oy] and weak points, in art
pixels from the canvas centre.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'themes', 'isekai-desk', 'bosses')

OL = '#120c22'  # outline base (navy-black like the character linework)
LIGHT = (-0.55, -0.72, 0.62)  # upper-left key light


def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def hexc(t):
    return '#%02x%02x%02x' % tuple(int(round(v)) for v in t[:3])


def mixc(a, b, t):
    a, b = rgb(a), rgb(b)
    return hexc([a[i] + (b[i] - a[i]) * t for i in range(3)])


def erode(m):
    p = np.pad(m, 1, constant_values=False)
    return m & p[:-2, 1:-1] & p[2:, 1:-1] & p[1:-1, :-2] & p[1:-1, 2:]


def dilate(m):
    p = np.pad(m, 1, constant_values=False)
    return m | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]


def border(m):
    """Pixels of m that touch a pixel outside m (4-neighbourhood)."""
    return m & ~erode(m)


class Art:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.a = np.zeros((h, w, 4), np.uint8)
        yy, xx = np.mgrid[0:h, 0:w]
        self.xx = xx + 0.5
        self.yy = yy + 0.5
        self.fxl = []  # effects painted after the outline

    # ---------------- masks ----------------
    def ell(self, cx, cy, rx, ry, rot=0.0):
        dx, dy = self.xx - cx, self.yy - cy
        if rot:
            c, s = math.cos(rot), math.sin(rot)
            dx, dy = dx * c + dy * s, -dx * s + dy * c
        return (dx / max(rx, 0.1)) ** 2 + (dy / max(ry, 0.1)) ** 2 <= 1.0

    def poly(self, pts):
        m = Image.new('L', (self.w, self.h), 0)
        ImageDraw.Draw(m).polygon([(float(x), float(y)) for x, y in pts], fill=255, outline=255)
        return np.array(m) > 0

    def box(self, x0, y0, x1, y1):
        return (self.xx >= x0) & (self.xx < x1 + 1) & (self.yy >= y0) & (self.yy < y1 + 1)

    def limb(self, x0, y0, x1, y1, r0, r1=None):
        """Tapered capsule from (x0,y0) radius r0 to (x1,y1) radius r1."""
        r1 = r0 if r1 is None else r1
        dx, dy = x1 - x0, y1 - y0
        L2 = dx * dx + dy * dy or 1e-6
        t = np.clip(((self.xx - x0) * dx + (self.yy - y0) * dy) / L2, 0, 1)
        px, py = x0 + t * dx, y0 + t * dy
        r = r0 + (r1 - r0) * t
        return (self.xx - px) ** 2 + (self.yy - py) ** 2 <= r * r

    def chain(self, pts):
        m = np.zeros((self.h, self.w), bool)
        for p, q in zip(pts, pts[1:]):
            m |= self.limb(p[0], p[1], q[0], q[1], p[2], q[2])
        return m

    def line_mask(self, pts, width=1):
        m = Image.new('L', (self.w, self.h), 0)
        ImageDraw.Draw(m).line([(float(x), float(y)) for x, y in pts], fill=255, width=width)
        return np.array(m) > 0

    def solid(self):
        return self.a[..., 3] > 0

    # ---------------- painting ----------------
    def fill(self, m, col, alpha=255):
        self.a[m] = (*rgb(col), alpha)

    def set(self, x, y, col, alpha=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = (*rgb(col), alpha)

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.a[y, x]
        return None

    def pixels(self, x, y, rows, cmap, flipx=False):
        """Stamp a small bitmap: rows of characters, cmap maps char -> colour."""
        for j, row in enumerate(rows):
            n = len(row)
            for i, ch in enumerate(row):
                c = cmap.get(ch)
                if c:
                    self.set(x + (n - 1 - i if flipx else i), y + j, c)

    def line(self, x0, y0, x1, y1, col):
        n = int(max(abs(x1 - x0), abs(y1 - y0)))
        for i in range(n + 1):
            t = i / n if n else 0
            self.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, col)

    def path(self, pts, col):
        for p, q in zip(pts, pts[1:]):
            self.line(p[0], p[1], q[0], q[1], col)

    def shade_value(self, m, R=None, light=LIGHT, form=0.35, soft=1.0):
        """0..1 lighting value inside mask m: pillow height field + bbox gradient."""
        ys, xs = np.nonzero(m)
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        if R is None:
            R = max(2, min(9, int(min(x1 - x0, y1 - y0) * 0.42)))
        d = np.zeros(m.shape, float)
        cur = m.copy()
        for _ in range(R):
            d += cur
            cur = erode(cur)
            if not cur.any():
                break
        t = np.clip(d / R, 0, 1)
        h = np.sqrt(np.clip(1 - (1 - t) ** 2, 0, 1))
        if soft:
            img = Image.fromarray((h * 255).astype(np.uint8))
            h = np.array(img.filter(ImageFilter.GaussianBlur(soft)), float) / 255
        gy, gx = np.gradient(h)
        k = R * 1.1
        nx, ny, nz = -gx * k, -gy * k, np.ones_like(h)
        n = np.sqrt(nx * nx + ny * ny + nz * nz)
        lx, ly, lz = light
        ln = math.sqrt(lx * lx + ly * ly + lz * lz)
        lam = (nx * lx + ny * ly + nz * lz) / (n * ln)
        v = 0.5 + 0.5 * lam
        bw, bh = max(1, x1 - x0), max(1, y1 - y0)
        pos = ((self.xx - x0) / bw - 0.5) * lx + ((self.yy - y0) / bh - 0.5) * ly
        v = v + form * pos * 1.4 - 0.08
        return np.clip(v, 0, 0.999)

    def part(self, m, ramp, R=None, light=LIGHT, form=0.35, edge=True, ecol=None,
             bias=0.0, clip=None, soft=1.0, value=None, gamma=1.0):
        """Fill mask m with the ramp (dark -> light) shaded from the upper left.
        Where m overlaps something already painted, its border becomes a dark contour."""
        if clip is not None:
            m = m & clip
        if not m.any():
            return m
        behind = self.solid()
        v = self.shade_value(m, R, light, form, soft) if value is None else value
        v = np.clip(v + bias, 0, 0.999) ** gamma
        idx = np.clip((v * len(ramp)).astype(int), 0, len(ramp) - 1)
        for i, c in enumerate(ramp):
            self.fill(m & (idx == i), c)
        if edge:
            nb = dilate(behind) if False else behind
            p = np.pad(nb, 1, constant_values=False)
            outside = ~m
            po = np.pad(outside, 1, constant_values=False)
            touch = np.zeros_like(m)
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                o = po[1 + dy:1 + dy + self.h, 1 + dx:1 + dx + self.w]
                b = p[1 + dy:1 + dy + self.h, 1 + dx:1 + dx + self.w]
                touch |= o & b
            e = m & touch
            self.fill(e, ecol or mixc(OL, ramp[0], 0.35))
        return m

    def flat(self, m, col):
        self.fill(m, col)
        return m

    def fx(self, m, col, alpha):
        """Semi-transparent effect, composited after the outline."""
        self.fxl.append((m.copy(), col, alpha))

    def fxdot(self, x, y, col, alpha=255):
        m = np.zeros((self.h, self.w), bool)
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            m[y, x] = True
            self.fxl.append((m, col, alpha))

    def outline(self, base=OL, tint=0.22):
        m = self.a[..., 3] >= 200
        p = np.pad(m, 1, constant_values=False)
        pa = np.pad(self.a[..., :3].astype(float), ((1, 1), (1, 1), (0, 0)))
        acc = np.zeros((self.h, self.w, 3))
        cnt = np.zeros((self.h, self.w))
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nb = p[1 + dy:1 + dy + self.h, 1 + dx:1 + dx + self.w]
            acc += pa[1 + dy:1 + dy + self.h, 1 + dx:1 + dx + self.w] * nb[..., None]
            cnt += nb
        ring = (~m) & (cnt > 0)
        mean = acc / np.maximum(cnt, 1)[..., None]
        o = np.array(rgb(base), float)
        col = o + (mean - o) * tint
        self.a[ring, :3] = np.round(col[ring]).astype(np.uint8)
        self.a[ring, 3] = 255

    def composite_fx(self):
        for m, col, alpha in self.fxl:
            c = np.array(rgb(col), float)
            sa = alpha / 255
            da = self.a[..., 3].astype(float) / 255
            oa = sa + da * (1 - sa)
            src = c[None, None, :]
            dst = self.a[..., :3].astype(float)
            out = (src * sa + dst * da[..., None] * (1 - sa)) / np.maximum(oa, 1e-6)[..., None]
            self.a[m, :3] = np.round(out[m]).astype(np.uint8)
            self.a[m, 3] = np.round(oa[m] * 255).astype(np.uint8)

    def finish(self):
        self.outline()
        self.composite_fx()
        return self

    def image(self):
        return Image.fromarray(self.a, 'RGBA')


# ======================================================================
# palettes (dark -> light, hue shifted: shadows lean blue/purple, lights warm)
# ======================================================================
BUU_PINK = ['#7a2458', '#b4417e', '#df6aa2', '#f592bf', '#ffbcd6']
BUU_CAPE = ['#1a1248', '#2c2280', '#4334b4', '#5f52da', '#8a80f0']
BUU_BLACK = ['#0a0a16', '#141a28', '#202a3c', '#30405a']
GOLD = ['#5a2a0a', '#a0600e', '#dc9a16', '#fbcc34', '#fff09a']
PANTS = ['#585a8c', '#9496c2', '#c8cbe6', '#e9ebf8', '#ffffff']
MOUTH = '#4a0a24'
TONGUE = '#f2557c'


# ======================================================================
# MAJIN BUU (fat Buu, Dragon Ball Z)
# ======================================================================
def majin_buu(pose, f):
    W, H = 104, 108
    c = Art(W, H)
    # animation parameters
    br = [0, 1, 1, 0][f] if pose == 'idle' else (1 if pose == 'wind' else 0)  # breath
    sway = [0, 1, 2, 1][f] if pose == 'idle' else (2 if pose == 'wind' else -1)
    hy = [0, 0, 1, 1][f] if pose == 'idle' else 0  # head bob
    slump = 3 if pose == 'stagger' else 0
    hy += slump
    tilt = (-2 if f == 0 else 2) if pose == 'stagger' else 0
    cx = 52

    # ---- cape (behind) ----
    s = sway
    cape = c.poly([(30, 36 + slump), (74, 36 + slump), (86, 52), (95 + s, 78), (101 + s, 101),
                   (86 + s, 96), (72, 100), (52, 95), (32, 100), (18 - s, 96), (3 - s, 101),
                   (9 - s, 78), (18, 52)])
    c.part(cape, BUU_CAPE[:4], R=6, bias=-0.12)
    # inner lining folds
    for x0, x1 in ((14, 6 - s), (90, 98 + s)):
        c.line(x0, 60, x1, 96, BUU_CAPE[0])
    # ---- legs + boots ----
    c.part(c.limb(41, 86, 41, 97, 5.5) | c.limb(63, 86, 63, 97, 5.5), BUU_BLACK, R=3)
    for bx, dirx in ((40, -1), (64, 1)):
        boot = c.ell(bx, 97, 8, 5.5) | c.ell(bx + 5 * dirx, 103, 11, 4.6) | c.box(bx - 7, 97, bx + 7, 103)
        boot &= c.yy < H
        c.part(boot, GOLD[1:], R=4)
        # cuff rim + toe shine
        c.line(bx - 6, 93, bx + 6, 93, GOLD[4])
        c.set(bx + 5 * dirx - 4 * dirx, 101, '#ffffff')
        c.set(bx + 5 * dirx - 5 * dirx, 101, GOLD[4])
    # ---- pants (big white puffs) ----
    pants = c.ell(cx, 73 + slump * 0.5, 39 + br * 0.5, 15) | c.ell(37, 82, 19, 9.5) | c.ell(67, 82, 19, 9.5)
    pants &= c.yy < 92
    c.part(pants, PANTS[:5], R=7, bias=0.06)
    # fold lines following the puff
    for k in (-31, -22, -13, -4, 5, 14, 23, 32):
        pts = []
        for j in range(0, 22):
            y = 63 + j
            x = cx + k * (1 + 0.012 * (j - 4)) + (0.08 * k) * math.sin(j / 7)
            pts.append((x, y))
        for (x, y) in pts[2:-2]:
            if pants[int(y), int(x)] and not border(pants)[int(y), int(x)]:
                c.set(x, y, PANTS[1] if k > 0 or y > 76 else PANTS[2])
    # cuffs gathered at ankles
    c.part(c.ell(41, 90, 8, 2.6) | c.ell(63, 90, 8, 2.6), PANTS[1:4], R=2)

    # ---- belly / torso ----
    by = slump
    torso = c.ell(cx, 51 + by, 27 + br, 15 + br * 0.5) | c.ell(cx, 42 + by, 26, 9)
    c.part(torso, BUU_PINK, R=8, bias=0.05)
    # vest: dark sides, open front that widens downwards
    half = 6 + np.clip(c.yy - (38 + by), 0, None) * 0.72
    vest = torso & (np.abs(c.xx - cx) > half) & (c.yy < 56 + by)
    c.part(vest, BUU_BLACK, R=4, edge=False)
    trim = vest & ~erode(vest | ~torso) & (np.abs(c.xx - cx) < half + 2.2) & (c.yy > 37 + by)
    trim |= vest & (c.yy >= 54 + by)
    c.flat(trim, GOLD[3])
    c.flat(trim & (c.yy >= 54 + by) & (c.xx > cx), GOLD[2])
    # belly button + belly curve
    c.set(cx, 56 + by + br, BUU_PINK[1]); c.set(cx + 1, 56 + by + br, BUU_PINK[1])
    c.set(cx, 55 + by + br, BUU_PINK[0])
    c.path([(cx - 13, 60 + by), (cx - 6, 62 + by), (cx + 6, 62 + by), (cx + 13, 60 + by)], BUU_PINK[2])

    # ---- belt + Majin buckle ----
    belt = (c.ell(cx, 60 + by, 31, 9) & ~c.ell(cx, 55 + by, 30, 9)) & (c.yy > 56 + by)
    c.part(belt, BUU_BLACK, R=2)
    bk = c.box(cx - 6, 60 + by, cx + 6, 68 + by) & ~(c.box(cx - 6, 60 + by, cx - 6, 60 + by) | c.box(cx + 6, 60 + by, cx + 6, 60 + by))
    bk &= ~(c.box(cx - 6, 68 + by, cx - 6, 68 + by) | c.box(cx + 6, 68 + by, cx + 6, 68 + by))
    c.part(bk, GOLD[1:], R=3)
    c.pixels(cx - 3, 62 + by, ['##...##', '#.#.#.#', '#..#..#', '#.....#'], {'#': '#1a0a12'})

    # ---- arms ----
    def arm_hip(sx, dirx):
        # elbow out to the side, fist planted on the hip (on the top of the pants)
        ex, ey = sx - 10 * dirx, 51 + by
        up = c.limb(sx, 41 + by, ex, ey, 7.5, 6)
        c.part(up, BUU_PINK, R=5)
        glove = c.limb(ex + 0.5 * dirx, ey + 1, sx - 4 * dirx, 60 + by, 5.2, 4.8)
        c.part(glove, GOLD[1:], R=4)
        c.part(c.ell(ex + 0.5 * dirx, ey, 6.2, 3.4, rot=0.5 * dirx), GOLD[1:], R=2)  # cuff flare
        fist = c.ell(sx - 3 * dirx, 62 + by, 5.5, 4.6)
        c.part(fist, GOLD[1:], R=3)
        for i in range(3):  # knuckle creases
            c.set(sx - 2 * dirx + (3 - i * 2) * dirx * -1, 64 + by, GOLD[1])

    def arm_beam(sx):
        # Buu's left arm thrust out to the side, palm forward (towards the party)
        up = c.limb(sx, 42 + by, sx - 12, 45 + by, 7.5, 6.5)
        c.part(up, BUU_PINK, R=5)
        c.part(c.ell(sx - 13, 45 + by, 3.4, 7), GOLD[1:], R=2)  # cuff flare
        fore = c.limb(sx - 14, 45 + by, sx - 21, 45 + by, 5.5, 5.5)
        c.part(fore, GOLD[1:], R=3)
        hand = c.ell(sx - 25, 44 + by, 4.5, 6)
        c.part(hand, GOLD[1:], R=3)
        for i in range(3):  # fingers spread
            c.part(c.limb(sx - 27, 41 + by + i * 3, sx - 30, 39 + by + i * 3.5, 1.6, 1.4), GOLD[1:], R=1)

    def arm_limp(sx, dirx):
        up = c.limb(sx, 42 + by, sx + 4 * dirx, 57 + by, 7.5, 6.5)
        c.part(up, BUU_PINK, R=5)
        c.part(c.ell(sx + 4 * dirx, 57 + by, 6.5, 3.2), GOLD[1:], R=2)
        glove = c.limb(sx + 4 * dirx, 58 + by, sx + 5 * dirx, 67 + by, 5.5, 5) | c.ell(sx + 5 * dirx, 69 + by, 5, 5)
        c.part(glove, GOLD[1:], R=4)

    if pose == 'wind':
        arm_beam(28)
        arm_hip(76, -1)
    elif pose == 'stagger':
        arm_limp(28, -1)
        arm_limp(76, 1)
    else:
        arm_hip(28, 1)
        arm_hip(76, -1)

    # ---- scarf: cape collar around the shoulders, knotted on the chest ----
    collar = (c.ell(cx, 38 + by, 27, 7.5) & ~c.ell(cx, 33 + by, 18, 6)) | c.ell(cx - 22, 38 + by, 7, 5) | c.ell(cx + 22, 38 + by, 7, 5)
    c.part(collar, BUU_CAPE, R=3)
    tails = c.poly([(cx - 3, 43 + by), (cx - 9, 54 + by), (cx - 5, 53 + by), (cx - 1, 46 + by)]) | \
        c.poly([(cx + 3, 43 + by), (cx + 9, 54 + by), (cx + 5, 53 + by), (cx + 1, 46 + by)])
    c.part(tails, BUU_CAPE, R=2)
    c.part(c.ell(cx, 43 + by, 4, 3), BUU_CAPE[1:], R=2)
    # collar folds
    for x in (cx - 16, cx - 9, cx + 9, cx + 16):
        c.set(x, 41 + by, BUU_CAPE[1]); c.set(x + (1 if x > cx else -1), 42 + by, BUU_CAPE[1])

    # ---- head ----
    hx = cx + tilt
    head = c.ell(hx, 24 + hy, 16.5, 14.5) | c.ell(hx, 30 + hy, 19, 9.5)
    c.part(head, BUU_PINK, R=8, bias=0.04)
    # chin/jowl fold
    c.path([(hx - 11, 37 + hy), (hx - 5, 39 + hy), (hx + 5, 39 + hy), (hx + 11, 37 + hy)], BUU_PINK[1])
    # head holes (the little vents around the top of his head)
    for dx, dy in ((-12, 15), (-14, 20), (-8, 12), (12, 15), (14, 20), (8, 12)):
        c.set(hx + dx, dy + hy, BUU_PINK[0])
        c.set(hx + dx + (1 if dx < 0 else -1), dy + hy + 1, BUU_PINK[2] if dx < 0 else BUU_PINK[1])
    # antenna: thick at the root, curls over to the right, tip hooks down
    sw = [0, 1, 1, 0][f] if pose == 'idle' else 0
    if pose == 'stagger':
        ant = [(hx, 12 + hy, 3.6), (hx + 2, 7 + hy, 2.6), (hx + 7, 5 + hy, 2), (hx + 11, 7 + hy, 1.6), (hx + 13, 11 + hy, 1.2)]
    else:
        ant = [(hx, 12 + hy, 3.8), (hx + 0.5, 6 + hy, 2.9), (hx + 3, 2 + hy, 2.2), (hx + 7 + sw, 1 + hy, 1.7),
               (hx + 10 + sw, 3 + hy, 1.3), (hx + 10 + sw, 6 + hy, 1.0)]
    am = c.chain(ant)
    c.part(am, BUU_PINK, R=2, bias=0.1)

    # ---- face ----
    ey = 26 + hy
    if pose == 'idle':
        # Buu's happy closed eyes (arches) and big open laugh
        for ex in (hx - 7, hx + 7):
            c.pixels(ex - 3, ey - 1, ['.###.', '#...#'], {'#': '#1a0a1a'})
        mouth = c.ell(hx, 32 + hy, 6.5, 3.6 + (f % 2) * 0.6) & (c.yy > 30.5 + hy)
        c.flat(mouth, MOUTH)
        c.flat(mouth & c.ell(hx, 35 + hy, 4, 1.8), TONGUE)
        c.path([(hx - 6, 30 + hy), (hx + 6, 30 + hy)], MOUTH)
        # cheeks
        c.set(hx - 12, 31 + hy, '#ff9ab8'); c.set(hx + 12, 31 + hy, '#ff9ab8')
    elif pose == 'wind':
        # eyes open: mischievous, black pupils looking at the party, frown
        for ex, d in ((hx - 7, -1), (hx + 7, 1)):
            c.pixels(ex - 3, ey - 3, ['##....' if d < 0 else '....##', '.####.' if True else '', '######', '#WWPW#' if d < 0 else '#WPWW#', '.####.'],
                     {'#': '#1a0a1a', 'W': '#ffffff', 'P': '#1a0a1a'}, flipx=False)
        mouth = c.ell(hx, 32 + hy, 6, 3) & (c.yy > 30.5 + hy)
        c.flat(mouth, MOUTH)
        c.path([(hx - 5, 31 + hy), (hx + 5, 31 + hy)], '#ffffff')
        c.set(hx - 6, 30 + hy, '#1a0a1a'); c.set(hx + 6, 30 + hy, '#1a0a1a')
    else:
        # dizzy: swirl eyes, wobbly mouth
        for ex in (hx - 7, hx + 7):
            c.pixels(ex - 2, ey - 2, ['####.', '#...#', '#.#.#', '#..##', '.###.'] if f == 0 else
                     ['.###.', '##..#', '#.#.#', '#...#', '.####'], {'#': '#1a0a1a'})
        c.path([(hx - 5, 33 + hy), (hx - 3, 32 + hy), (hx - 1, 33 + hy), (hx + 1, 32 + hy), (hx + 3, 33 + hy), (hx + 5, 32 + hy)], MOUTH)

    # ---- effects ----
    if pose == 'wind':
        # Candy Beam: the antenna glows hot pink, sparkles gather at the tip
        tipx, tipy = ant[-1][0], ant[-1][1]
        glow = dilate(dilate(am)) & ~am
        c.fx(glow, '#ff5ab4', 150 if f == 0 else 200)
        c.fx(dilate(glow) & ~glow & ~am, '#ff9ad2', 70 if f == 0 else 110)
        c.fx(am, '#ffd0ec', 110)
        for i, (dx, dy) in enumerate(((4, -1), (-3, 3), (6, 4), (1, -3))):
            if (i + f) % 2 == 0 or f == 1:
                c.fxdot(tipx + dx, tipy + dy, '#ffffff', 230)
        # pink energy in the open palm
        hxp, hyp = 28 - 26, 44 + by
        ball = c.ell(hxp + 1, hyp, 3 + f, 3 + f)
        c.fx(ball, '#ff6ac0', 170)
        c.fx(c.ell(hxp + 1, hyp, 1.5 + f * 0.5, 1.5 + f * 0.5), '#ffffff', 230)
    if pose == 'stagger':
        # little stars circling his head
        for i in range(3):
            a = (f * 0.9 + i * 2.09)
            sx, sy = hx + math.cos(a) * 21, 8 + hy + math.sin(a) * 4
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
            c.set(int(sx), int(sy), '#ffffff')
    return c.finish()


# ======================================================================
# MEWTWO (Pokemon, Ken Sugimori design) - hovers, faces the party (left)
# ======================================================================
MEW_BODY = ['#564a76', '#857ca6', '#b4aecb', '#d8d4e6', '#f3f1f8']
MEW_PURPLE = ['#341a4e', '#582c7c', '#8048a4', '#a46cc2', '#c49ada']
MEW_EYE = '#7a2cb8'


def mew_hand(c, x, y, dirx, spread=1.0, ang=0.0, ramp=MEW_BODY):
    """Mewtwo's three-fingered hand: a small palm and three fingers ending in round bulbs."""
    m = c.ell(x, y, 3, 3)
    for k in (-1, 0, 1):
        a = ang + k * 0.68 * spread
        fx_, fy_ = x + math.cos(a) * 6.3 * dirx, y + math.sin(a) * 6.3
        m |= c.limb(x, y, fx_, fy_, 1.1, 1.0)
        m |= c.ell(fx_ + math.cos(a) * 0.6 * dirx, fy_ + math.sin(a) * 0.6, 1.8, 1.8)
    c.part(m, ramp, R=2, bias=0.1)


def mewtwo(pose, f):
    W, H = 96, 112
    c = Art(W, H)
    bob = [0, -1, -2, -1][f] if pose == 'idle' else (-2 if pose == 'wind' else 2)
    sway = [0, 1, 2, 1][f] if pose == 'idle' else (3 if pose == 'wind' else -1)
    y0 = bob
    slump = pose == 'stagger'
    hdy = 4 if slump else 0       # head hangs in stagger
    hdx = -2 if slump else 0
    BK = MEW_BODY[:4]             # far side is a touch darker

    # ---- back arm (the one further from us) ----
    if pose == 'wind':
        c.part(c.limb(60, 44 + y0, 52, 55 + y0, 4.2, 3.2) | c.limb(52, 55 + y0, 38, 56 + y0, 3.2, 2.8), BK, R=3)
        mew_hand(c, 33, 55 + y0, -1, 0.8, 0.6, BK)
    elif slump:
        c.part(c.limb(60, 44 + y0, 66, 58 + y0, 4.2, 3.2) | c.limb(66, 58 + y0, 67, 71 + y0, 3.2, 2.8), BK, R=3)
        mew_hand(c, 67, 75 + y0, 1, 0.7, 1.45, BK)
    else:
        c.part(c.limb(60, 44 + y0, 69, 56 + y0, 4.2, 3.2) | c.limb(69, 56 + y0, 72, 67 + y0, 3.2, 2.8), BK, R=3)
        mew_hand(c, 73, 71 + y0, 1, 0.8, 1.25, BK)

    # ---- tail: thick at the root, sweeps out behind, curls up, bulbous tip ----
    s = sway
    tail = c.chain([(56, 74 + y0, 7.5), (66, 86 + y0, 6.5), (78, 88 + y0, 5.6), (87 + s * 0.5, 80 + y0, 5),
                    (90 + s, 67 + y0, 4.6), (87 + s, 55 + y0, 4.6), (81 + s, 48 + y0, 5.6)])
    c.part(tail, MEW_PURPLE, R=4)

    # ---- back leg ----
    c.part(c.ell(58, 78 + y0, 9.5, 12, rot=-0.3), BK + [MEW_BODY[4]], R=6)
    c.part(c.limb(60, 87 + y0, 63, 99 + y0, 4, 2.6), BK, R=2)
    c.part(c.ell(64, 101 + y0, 4.6, 2.8, rot=0.5), BK, R=2)
    for dx in (-1, 3):
        c.part(c.ell(64 + dx, 103.5 + y0, 1.8, 1.8), BK, R=1)

    # ---- torso: broad shoulders, narrow chest plate, purple stomach ----
    belly = c.ell(50, 65 + y0, 10.5, 11.5)
    c.part(belly, MEW_PURPLE, R=6)
    chest = c.ell(49, 51 + y0, 11.5, 10) | c.ell(50, 44 + y0, 14, 6)
    c.part(chest, MEW_BODY, R=6)
    # the breastplate: a raised keel with two ridges either side
    c.path([(46, 45 + y0), (45, 51 + y0), (48, 58 + y0)], MEW_BODY[1])
    c.path([(52, 47 + y0), (53, 53 + y0), (51, 58 + y0)], MEW_BODY[2])
    c.set(49, 59 + y0, MEW_BODY[1])

    # ---- front leg: big muscular thigh, thin shin, three-toed foot ----
    thigh = c.ell(41, 78 + y0, 10.5, 12.5, rot=0.25)
    c.part(thigh, MEW_BODY, R=7)
    inner = thigh & c.ell(50, 82 + y0, 5, 10)  # purple on the inside of the thigh
    c.part(inner, MEW_PURPLE[1:], R=2, edge=False)
    c.part(c.limb(38, 88 + y0, 35, 100 + y0, 4, 2.6), MEW_BODY, R=2)
    c.part(c.ell(33, 102 + y0, 4.8, 2.8, rot=-0.45), MEW_BODY, R=2)
    for dx in (-3, 0):
        c.part(c.ell(30 + dx, 104 + y0, 1.9, 1.9), MEW_BODY, R=1)
    c.part(c.ell(36.5, 104 + y0, 1.8, 1.8), MEW_BODY, R=1)

    # ---- neck ----
    hx, hy = 43 + hdx, 27 + y0 + hdy
    c.part(c.limb(50, 44 + y0, hx + 4, hy + 8, 4.4, 3.8), BK, R=3)
    # ---- the tube from the back of the skull down to the shoulder blades ----
    tube = c.chain([(hx + 10, hy + 1, 2.9), (hx + 16, hy + 5, 2.8), (hx + 18, hy + 11, 2.8), (59, 41 + y0, 3.2)])
    c.part(tube, MEW_BODY, R=2)

    # ---- head: rounded cat skull, short flat muzzle turned to the left, blunt horns swept back ----
    horns = c.limb(hx + 1, hy - 5, hx + 5, hy - 13, 3.8, 2.8) | c.limb(hx + 8, hy - 3, hx + 14, hy - 9, 3.6, 2.6)
    c.part(horns, MEW_BODY, R=2)
    skull = c.ell(hx + 2, hy, 9.5, 8.5) | c.ell(hx - 6, hy + 3, 5.5, 4.5) | c.ell(hx, hy + 5, 7, 4)
    c.part(skull, MEW_BODY, R=5, bias=0.06)
    # heavy brow ridge, jaw line, nostril
    c.path([(hx - 10, hy), (hx - 6, hy - 2), (hx - 1, hy - 2), (hx + 2, hy - 1)], MEW_BODY[1])
    c.path([(hx - 10, hy + 6), (hx - 6, hy + 7), (hx + 1, hy + 8)], MEW_BODY[1])
    c.set(hx - 11, hy + 3, MEW_BODY[1])
    c.path([(hx + 4, hy - 8), (hx + 6, hy - 6)], MEW_BODY[4])  # horn rim light
    ey = hy + 1
    if slump:
        c.pixels(hx - 8, ey - 1, ['###.', '#.##', '.##.'] if f == 0 else ['.##.', '##.#', '.###'], {'#': '#2a1240'})
        c.pixels(hx + 0, ey - 1, ['.##', '#.#', '##.'], {'#': '#2a1240'})
    elif pose == 'wind':
        c.pixels(hx - 9, ey - 1, ['#####', 'GWWWW', '.GGG.'], {'#': '#1a1030', 'W': '#ffffff', 'G': '#7ee8ff'})
        c.pixels(hx + 0, ey - 1, ['###', 'WWG', 'GG.'], {'#': '#1a1030', 'W': '#ffffff', 'G': '#7ee8ff'})
    elif f == 3:  # blink
        c.path([(hx - 9, ey), (hx - 5, ey)], '#1a1030')
        c.path([(hx, ey), (hx + 2, ey)], '#1a1030')
    else:
        c.pixels(hx - 9, ey - 1, ['#####', '#PPW#', '.#P#.'], {'#': '#1a1030', 'P': MEW_EYE, 'W': '#ffffff'})
        c.pixels(hx + 0, ey - 1, ['###', 'PP#', '##.'], {'#': '#1a1030', 'P': MEW_EYE})

    # ---- front arm ----
    if pose == 'wind':
        # both hands cupped in front of the chest around the Shadow Ball
        c.part(c.limb(39, 45 + y0, 33, 57 + y0, 4.4, 3.4) | c.limb(33, 57 + y0, 26, 62 + y0, 3.4, 2.9), MEW_BODY, R=3)
        mew_hand(c, 23, 61 + y0, -1, 0.8, -0.6)
    elif slump:
        c.part(c.limb(39, 45 + y0, 34, 59 + y0, 4.4, 3.4) | c.limb(34, 59 + y0, 33, 71 + y0, 3.4, 2.9), MEW_BODY, R=3)
        mew_hand(c, 33, 75 + y0, -1, 0.7, 1.7)
    else:
        # reaching out towards the party, palm open, as in the official art
        c.part(c.limb(39, 45 + y0, 29, 53 + y0, 4.4, 3.4) | c.limb(29, 53 + y0, 18, 50 + y0, 3.4, 2.9), MEW_BODY, R=3)
        mew_hand(c, 14, 49 + y0, -1, 1.0, -0.3 + 0.06 * (f % 2))

    # ---- effects ----
    if pose == 'wind':
        bx, by_ = 18, 52 + y0
        r = 5 + f * 2
        sil = c.a[..., 3] > 0
        ring = dilate(dilate(sil)) & ~dilate(sil)
        c.fx(ring, '#8ab4ff' if f == 0 else '#b48aff', 120)  # psychic aura
        c.fx(c.ell(bx, by_, r + 3, r + 3), '#b070ff', 70)
        c.fx(c.ell(bx, by_, r + 1.5, r + 1.5), '#8a3ae0', 150)
        c.fx(c.ell(bx, by_, r, r), '#2a0a48', 235)
        c.fx(c.ell(bx - r * 0.3, by_ - r * 0.3, r * 0.45, r * 0.45), '#6a2ab0', 220)
        c.fx(c.ell(bx + 1, by_ + 1, 1.2, 1.2), '#e0b0ff', 255)
        c.fx(c.ell(hx - 6, ey, 4, 2), '#bff6ff', 120)  # eye glow
        for i in range(5):
            a = i * 1.26 + f * 0.6
            c.fxdot(bx + math.cos(a) * (r + 6), by_ + math.sin(a) * (r + 6), '#d8b8ff', 220)
    if slump:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = hx + 2 + math.cos(a) * 14, hy - 15 + math.sin(a) * 3
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


# ======================================================================
# NOMU (My Hero Academia, the USJ Nomu) - front view, hunched brute
# ======================================================================
NOMU_SKIN = ['#07060e', '#0f0e1c', '#19172e', '#252342', '#38365e']
NOMU_SCAR = ['#7a1220', '#b8222e', '#e0443c']
BRAIN = ['#4e2220', '#80403a', '#ae6450', '#d08a6a', '#eab08a']
KHAKI = ['#4a3a1e', '#7a6432', '#a88e4e', '#c8b070', '#e4d29a']
KNEE = ['#2a2a38', '#555566', '#868696', '#b6b6c4', '#e2e2ea']
NOMU_EYE = ['#c8b84a', '#f2ea9a', '#fffbe0']


def nomu_hand(c, x, y, dirx, fist=False):
    """A big hanging hand: palm plus four thick fingers curling down (or a clenched fist)."""
    if fist:
        m = c.ell(x, y, 8, 7)
        c.part(m, NOMU_SKIN, R=4, bias=0.08)
        for i in range(4):  # knuckle creases
            c.set(x - 5 + i * 3, y - 2, NOMU_SKIN[0])
            c.set(x - 5 + i * 3, y - 3, NOMU_SKIN[0])
        c.path([(x - 6, y + 2), (x + 5, y + 2)], NOMU_SKIN[0])
        return
    m = c.ell(x, y, 7.5, 6)
    for i, k in enumerate((-4.5, -1.5, 1.5, 4.5)):
        ln = 8 - abs(k) * 0.4
        m |= c.limb(x + k, y + 2, x + k * 1.15, y + ln, 1.9, 1.6)
    m |= c.limb(x - 6 * dirx, y - 1, x - 9 * dirx, y + 4, 2, 1.7)  # thumb
    c.part(m, NOMU_SKIN, R=3, bias=0.08)
    for k in (-3, 0, 3):
        c.path([(x + k, y + 4), (x + k * 1.15, y + 8)], NOMU_SKIN[0])


def nomu(pose, f):
    W, H = 116, 116
    c = Art(W, H)
    cx = 58
    br = [0, -1, -1, 0][f] if pose == 'idle' else 0       # shoulders heave
    slump = pose == 'stagger'
    sd = 5 if slump else 0                                    # upper body sinks
    lean = (1 if f == 0 else -1) if slump else 0
    ub = br + sd                                              # upper body y offset

    # ---- feet + shins (bare, black) ----
    for fx_, d in ((33, -1), (83, 1)):
        foot = c.ell(fx_ + 2 * d, 111, 10.5, 4.6) & (c.yy < H)
        c.part(foot, NOMU_SKIN, R=3)
        for k in range(4):  # toes
            tx = fx_ + 2 * d + (k - 1.5) * 4.5
            c.path([(tx, 112), (tx, 115)], NOMU_SKIN[0])
        c.part(c.limb(fx_ + 2 * -d, 94, fx_, 108, 6.5, 6), NOMU_SKIN, R=3)

    # ---- pants: khaki, bent legs, torn below the knees ----
    pel = c.ell(cx, 74 + sd * 0.4, 20, 8)
    legs = c.limb(48, 74 + sd * 0.4, 36, 99, 11, 8) | c.limb(68, 74 + sd * 0.4, 80, 99, 11, 8)
    pants = pel | legs
    c.part(pants, KHAKI, R=6)
    # torn hem
    for x0 in (27, 72):
        for i in range(0, 17, 2):
            if pants[min(H - 1, 105), min(W - 1, x0 + i)] or True:
                c.set(x0 + i, 104 + (i % 4 == 0), KHAKI[1])
    # crotch fold + seams
    c.path([(cx, 76 + sd * 0.4), (cx, 84)], KHAKI[0])
    c.path([(cx - 1, 84), (cx - 4, 88)], KHAKI[1]); c.path([(cx + 1, 84), (cx + 4, 88)], KHAKI[1])
    c.path([(44, 82), (40, 88)], KHAKI[1]); c.path([(72, 82), (76, 88)], KHAKI[1])

    # ---- knee guards (grey armoured plates with a skull-like face) ----
    for kx in (35, 81):
        kg = c.ell(kx, 94, 7, 8.5) | c.box(kx - 6, 94, kx + 6, 99)
        kg &= c.yy < 102
        c.part(kg, KNEE, R=4, bias=0.05)
        c.pixels(kx - 4, 92, ['##.##', '##.##', '.....', '..#..', '.#.#.'], {'#': '#1c1c28'})
        c.path([(kx - 5, 100), (kx + 5, 100)], KNEE[1])

    # ---- belt ----
    belt = c.box(38, 66 + sd * 0.4, 78, 69 + sd * 0.4) & c.ell(cx, 70 + sd * 0.4, 22, 8)
    c.part(belt, ['#24160e', '#3e2818', '#5a3c24'], R=2)
    c.part(c.box(cx - 3, 66 + sd * 0.4, cx + 3, 69 + sd * 0.4), ['#5a4a3a', '#8a7a62', '#bcae90'], R=1)
    for bx in (44, 52, 64, 72):
        c.set(bx, 67 + sd * 0.4, '#140c08')

    # ---- torso: huge traps, pecs, abs ----
    traps = c.poly([(30, 38 + ub), (46, 21 + ub), (70, 21 + ub), (86, 38 + ub)])
    chest = c.ell(cx, 46 + ub, 26, 13) | c.ell(cx, 60 + ub * 0.6, 18, 10)
    torso = traps | chest
    c.part(torso, NOMU_SKIN, R=8, bias=0.06)
    # muscle definition
    c.path([(cx, 42 + ub), (cx, 66)], NOMU_SKIN[0])
    for side in (-1, 1):
        c.path([(cx + side * 2, 52 + ub), (cx + side * 10, 54 + ub), (cx + side * 20, 50 + ub)], NOMU_SKIN[0])  # pec base
        c.path([(cx + side * 6, 40 + ub), (cx + side * 14, 41 + ub)], NOMU_SKIN[4])                         # pec light
        for ay in (58, 62):
            c.path([(cx + side * 2, ay + ub * 0.6), (cx + side * 9, ay + ub * 0.6 - 1)], NOMU_SKIN[0])        # abs
        c.path([(cx + side * 13, 56 + ub * 0.6), (cx + side * 15, 64)], NOMU_SKIN[0])                       # obliques

    # ---- arms ----
    def arm_hang(sx, dirx, drop=0):
        delt = c.ell(sx, 38 + ub, 11, 10)
        c.part(delt, NOMU_SKIN, R=6, bias=0.05)
        up = c.limb(sx - 2 * dirx, 42 + ub, sx - 9 * dirx, 62 + ub + drop * 0.5, 9.5, 8)
        c.part(up, NOMU_SKIN, R=6, bias=0.03)
        fore = c.limb(sx - 9 * dirx, 62 + ub + drop * 0.5, sx - 6 * dirx, 80 + ub + drop, 8.5, 7)
        c.part(fore, NOMU_SKIN, R=5, bias=0.03)
        nomu_hand(c, sx - 6 * dirx, 86 + ub + drop, dirx)
        # the red scar stripes on shoulder, bicep and forearm
        for (ax, ay, ln) in ((sx + 3 * dirx, 33 + ub, 6), (sx - 8 * dirx, 51 + ub, 6), (sx - 9 * dirx, 72 + ub + drop * 0.7, 5)):
            for i in range(ln):
                c.set(ax - i * dirx * 0.9, ay + i * 0.5, NOMU_SCAR[1])
                c.set(ax - i * dirx * 0.9, ay + i * 0.5 + 1, NOMU_SCAR[0])
            c.set(ax, ay, NOMU_SCAR[2])

    def arm_raised(sx, dirx):
        delt = c.ell(sx, 36 + ub, 11, 10)
        c.part(delt, NOMU_SKIN, R=6, bias=0.05)
        up = c.limb(sx - 1 * dirx, 36 + ub, sx - 9 * dirx, 20 + ub, 9.5, 8)
        c.part(up, NOMU_SKIN, R=6, bias=0.03)
        fore = c.limb(sx - 9 * dirx, 20 + ub, sx - 2 * dirx, 8, 8.5, 7.5)
        c.part(fore, NOMU_SKIN, R=5, bias=0.03)
        nomu_hand(c, sx - 1 * dirx, 7, dirx, fist=True)
        for (ax, ay) in ((sx + 2 * dirx, 31 + ub), (sx - 9 * dirx, 27 + ub)):
            for i in range(6):
                c.set(ax - i * dirx * 0.9, ay - i * 0.4, NOMU_SCAR[1])
                c.set(ax - i * dirx * 0.9, ay - i * 0.4 + 1, NOMU_SCAR[0])

    if pose == 'wind':
        arm_raised(28, 1)
        arm_hang(88, -1)
    else:
        arm_hang(28, 1, 4 if slump else 0)
        arm_hang(88, -1, 4 if slump else 0)

    # ---- head: small, sunk between the traps, beak splitting down to the chest ----
    hx, hy = cx + lean, 24 + ub + (3 if slump else 0)
    gape = 2 if pose == 'wind' else (1 if f in (1, 2) and pose == 'idle' else 0)
    face = c.poly([(hx - 13, hy - 2), (hx + 13, hy - 2), (hx + 10, hy + 10), (hx, hy + 24 + gape), (hx - 10, hy + 10)])
    c.part(face, NOMU_SKIN, R=5, bias=0.1)
    mouth = c.poly([(hx - 7 - gape, hy + 1), (hx + 7 + gape, hy + 1), (hx, hy + 19 + gape)])
    c.flat(mouth, '#2a0814')
    c.flat(mouth & c.ell(hx, hy + 6, 3 + gape, 4), '#5a1022')  # throat
    # rows of teeth along both edges of the beak (the pale "V")
    for t in range(0, 19 + gape):
        k = t / (19 + gape)
        half = (7 + gape) * (1 - k)
        for sgn in (-1, 1):
            x = hx + sgn * half
            c.set(x, hy + 1 + t, '#f4ecc0' if t % 3 else '#c8b47a')
            if t % 3 == 0 and half > 1.5:
                c.set(x - sgn, hy + 1 + t, '#f4ecc0')
    # bulging eyes on the sides of the head
    look = [0, 0, 1, -1][f] if pose == 'idle' else 0
    for ex, sgn in ((hx - 11, -1), (hx + 11, 1)):
        eye = c.ell(ex, hy + 1, 3.4, 3.2)
        c.part(eye, NOMU_EYE, R=2, bias=0.15)
        if slump:
            c.pixels(int(ex) - 1, hy, ['##.', '#.#', '.##'] if f == 0 else ['.##', '#.#', '##.'], {'#': '#140a10'})
        else:
            c.set(ex + look, hy + 1, '#140a10')
            if pose == 'wind':
                c.set(ex + look, hy + 1, '#ff3030')

    # ---- exposed brain on top ----
    bh = c.ell(hx, hy - 6, 12, 8.5) | c.ell(hx, hy - 3, 13, 5)
    c.part(bh, BRAIN, R=5, bias=0.05)
    # gyri: wiggly folds + the central fissure
    c.path([(hx, hy - 14), (hx, hy - 1)], BRAIN[0])
    for row in range(-12, 0, 3):
        for x in range(-12, 13):
            if x == 0:
                continue
            y = hy + row + int(round(math.sin((x + row * 1.7) * 1.3) * 1.0))
            if bh[min(H - 1, max(0, y)), min(W - 1, max(0, int(hx + x)))] and (x + row) % 5 != 0:
                c.set(hx + x, y, BRAIN[1] if row > -6 else BRAIN[1])
    for x, y in ((-7, -11), (-3, -12), (4, -11), (8, -9), (-9, -6), (6, -5)):
        c.set(hx + x, hy + y, BRAIN[4])
    # the skin rim cupping the brain
    c.path([(hx - 12, hy - 2), (hx - 6, hy - 1), (hx + 6, hy - 1), (hx + 12, hy - 2)], NOMU_SKIN[3])

    # ---- effects ----
    if pose == 'wind':
        # dust and strain lines around the raised fist
        for i in range(6):
            a = i * 1.05 + f * 0.5
            r1, r2 = 10 + f, 14 + f * 2
            x0, y0_ = 27 + math.cos(a) * r1, 7 + math.sin(a) * r1 * 0.8
            x1, y1 = 27 + math.cos(a) * r2, 7 + math.sin(a) * r2 * 0.8
            m = c.line_mask([(x0, y0_), (x1, y1)])
            c.fx(m, '#ffffff', 190)
    if slump:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = hx + math.cos(a) * 16, hy - 16 + math.sin(a) * 3
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


# ======================================================================
# SHUKAKU (Naruto, the One-Tail): sand tanuki with indigo seal markings
# ======================================================================
SAND = ['#5e3e26', '#8e6a42', '#b89462', '#d6b582', '#eed8a6']
INDIGO = ['#141a4a', '#25348a', '#3a52b4']
SHU_EYE = ['#7a4a08', '#d8a018', '#ffd84a']


def streak(c, pts, w, mask, col=INDIGO[0], hi=None):
    """A tapered brush stroke (pointed at both ends) along pts, clipped to mask."""
    n = len(pts)
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        a = pts[max(0, i - 1)]
        b = pts[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        nx, ny = -dy / L, dx / L
        t = i / (n - 1)
        r = w * math.sin(math.pi * t) ** 0.7
        left.append((x + nx * r, y + ny * r))
        right.append((x - nx * r, y - ny * r))
    m = c.poly(left + right[::-1]) | c.line_mask(pts)
    m &= mask
    c.fill(m, col)
    if hi:
        c.fill(m & ~erode(m) & (c.yy < np.mean([p[1] for p in pts])), hi)
    return m


def wave(x0, y0, x1, y1, amp, k, n=12, phase=0.0):
    return [(x0 + (x1 - x0) * i / (n - 1), y0 + (y1 - y0) * i / (n - 1) + amp * math.sin(i * k + phase)) for i in range(n)]


def shukaku_eye(c, x, y, mode='open', f=0):
    """Shukaku's eye: black sclera, gold iris, four-pointed star pupil ringed by four dots."""
    c.fill(c.ell(x, y, 5.6, 4.8), '#0e0a12')
    if mode == 'dizzy':
        c.pixels(x - 3, y - 3, ['.####.', '#....#', '#.##.#', '#.#..#', '#..###', '.#....'] if f == 0 else
                 ['.####.', '#....#', '#.##.#', '#..#.#', '###..#', '....#.'], {'#': SHU_EYE[2]})
        return
    iris = c.ell(x, y, 3.8, 3.8)
    c.fill(iris, SHU_EYE[1])
    c.fill(iris & c.ell(x - 1, y - 1, 2.6, 2.6), SHU_EYE[2])
    c.fill(iris & ~c.ell(x - 0.3, y - 0.3, 3.2, 3.2), SHU_EYE[0])
    # star pupil + four dots
    c.pixels(x - 2, y - 2, ['..#..', '..#..', '#####', '..#..', '..#..'], {'#': '#0e0a12'})
    for dx, dy in ((-2, -2), (2, -2), (-2, 2), (2, 2)):
        c.set(x + dx, y + dy, '#0e0a12')
    if mode == 'glow':
        c.set(x, y, '#fff4c0')


def curl(c, x, y, mask):
    """A small hooked curl (the ring-and-tail motif of Shukaku's markings)."""
    ring = c.ell(x, y, 2.2, 2.0) & ~c.ell(x, y, 0.9, 0.8)
    c.fill(ring & mask, INDIGO[0])


def shukaku_claws(c, x, y, dirx, up=False):
    """Three big pale claws."""
    for k in (-1, 0, 1):
        if up:
            m = c.limb(x + k * 4, y, x + k * 5 - 1 * dirx, y - 6, 1.8, 0.6)
        else:
            m = c.limb(x + k * 4, y, x + k * 4.5 - 1.5 * dirx, y + 6, 1.8, 0.6)
        c.part(m, ['#8a8478', '#c8c2b0', '#f2ecdc'], R=1)


def shukaku(pose, f):
    W, H = 140, 116
    c = Art(W, H)
    cx = 58
    br = [0, 1, 1, 0][f] if pose == 'idle' else (2 if pose == 'wind' else 0)
    tsw = [0, 1, 2, 1][f] if pose == 'idle' else (3 if pose == 'wind' else -2)
    slump = pose == 'stagger'
    sd = 4 if slump else 0
    hy0 = 34 + sd + ([0, 0, 1, 1][f] if pose == 'idle' else 0)
    tilt = (-2 if f == 0 else 1) if slump else 0

    # ---- the great tail: rises behind the right hip, arcs up and over ----
    t = tsw
    tp = [(88, 92, 9), (104, 84, 12), (117, 68, 13.5), (123 + t * 0.3, 48, 13), (120 + t * 0.6, 29, 11.5),
          (110 + t, 15, 9.5), (97 + t, 9, 6.5), (87 + t, 11, 2.5)]
    tail = c.chain(tp)
    # jagged scale tips along the outer edge
    for i in range(1, len(tp) - 2):
        x, y, r = tp[i]
        px, py = tp[i - 1][0], tp[i - 1][1]
        nx, ny = tp[i + 1][0], tp[i + 1][1]
        dx, dy = nx - px, ny - py
        L = math.hypot(dx, dy)
        ox, oy = dy / L, -dx / L  # outward (right-hand) normal
        for s_ in (-0.25, 0.25):
            bx, by_ = x + dx * s_, y + dy * s_
            tip = (bx + ox * (r + 4) + dx / L * 3, by_ + oy * (r + 4) + dy / L * 3)
            tail |= c.poly([(bx + ox * (r - 2) - dx / L * 3, by_ + oy * (r - 2) - dy / L * 3), tip,
                            (bx + ox * (r - 2) + dx / L * 4, by_ + oy * (r - 2) + dy / L * 4)])
    c.part(tail, SAND, R=7, bias=0.02)
    # chevron markings across the tail segments
    for i in range(1, len(tp) - 1):
        x, y, r = tp[i]
        nx, ny = tp[i + 1][0] - tp[i - 1][0], tp[i + 1][1] - tp[i - 1][1]
        L = math.hypot(nx, ny)
        ux, uy = nx / L, ny / L
        ox, oy = uy, -ux
        for s_ in (-0.3, 0.3):
            bx, by_ = x + nx * s_ * 0.5, y + ny * s_ * 0.5
            r2 = r * 0.8
            pts = [(bx - ox * r2, by_ - oy * r2), (bx + ux * 3, by_ + uy * 3), (bx + ox * r2, by_ + oy * r2)]
            mid = [pts[0], ((pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2), pts[1],
                   ((pts[1][0] + pts[2][0]) / 2, (pts[1][1] + pts[2][1]) / 2), pts[2]]
            if s_ < 0:
                streak(c, mid, 1.2, tail)
            else:  # scale seam: a lighter-edged groove between the tail's overlapping plates
                seam = c.line_mask(mid) & tail & ~border(tail)
                c.fill(seam, SAND[1])
                c.fill(seam & ~c.line_mask([(p[0] - ux, p[1] - uy) for p in mid]), SAND[1])
                curl(c, pts[0][0] * 0.3 + pts[1][0] * 0.7, pts[0][1] * 0.3 + pts[1][1] * 0.7, tail)

    # ---- legs: short, squat, clawed feet ----
    for lx, d in ((34, -1), (84, 1)):
        thigh = c.ell(lx, 96, 13, 13)
        c.part(thigh, SAND, R=7)
        streak(c, wave(lx - 10, 92, lx + 9, 96, 1.2, 1.2, 8), 1.6, thigh)
        streak(c, wave(lx - 9, 101, lx + 8, 104, 1.2, 1.4, 8), 1.4, thigh)
        foot = c.ell(lx + 3 * d, 109, 14, 6) & (c.yy < H)
        c.part(foot, SAND, R=4)
        for k in range(3):
            tx = lx + 3 * d - 9 + k * 8
            c.part(c.limb(tx, 111, tx - 1, 115, 2, 1.2), ['#8a8478', '#c8c2b0', '#f2ecdc'], R=1)

    # ---- body: pear shape with a huge round belly ----
    belly = c.ell(cx, 78 + sd * 0.5, 33 + br, 27 + br * 0.5)
    chest = c.ell(cx, 56 + sd, 28, 16)
    body = belly | chest
    c.part(body, SAND, R=10, bias=0.04)
    # belly markings: broken wavy arcs hugging the paunch, with little hooked curls
    ncx, ncy = cx, 82 + sd * 0.5 + br * 0.5
    arcs = ((11, 3.5, 5.3), (11, -0.9, 0.9), (18, 3.3, 4.4), (18, 4.9, 6.0), (18, -0.4, 0.5), (18, 1.2, 2.2),
            (25, 3.6, 4.6), (25, 5.0, 5.9), (25, 0.0, 0.8), (25, 1.4, 2.3), (31, 3.9, 4.7), (31, 4.9, 5.6))
    for r, a0, a1 in arcs:
        pts = [(ncx + math.cos(a) * r * 1.12, ncy + math.sin(a) * r * 0.86 + 0.7 * math.sin(a * 7)) for a in np.linspace(a0, a1, 10)]
        streak(c, pts, 1.25, body)
        curl(c, pts[-1][0], pts[-1][1], body)
    sw = c.ell(ncx, ncy, 3, 3) & ~c.ell(ncx, ncy, 1.6, 1.6)
    c.fill(sw & body, INDIGO[0])
    # chest waves
    for sgn in (-1, 1):
        streak(c, wave(cx + sgn * 6, 47 + sd, cx + sgn * 25, 50 + sd, 1.0, 1.1, 10), 1.3, body)
        curl(c, cx + sgn * 6, 47 + sd, body)
        streak(c, wave(cx + sgn * 4, 55 + sd, cx + sgn * 18, 58 + sd, 0.9, 1.3, 8), 1.1, body)
    # shoulder swirls
    for sx in (cx - 21, cx + 21):
        ring = c.ell(sx, 44 + sd, 3.6, 3.2) & ~c.ell(sx, 44 + sd, 1.8, 1.5)
        c.fill(ring & body, INDIGO[0])

    # ---- arms ----
    def arm_down(sx, d):
        up = c.limb(sx, 54 + sd, sx + 6 * d, 70 + sd, 10, 8.5)
        fore = c.limb(sx + 6 * d, 70 + sd, sx + 3 * d, 84 + sd, 8.5, 8)
        c.part(up | fore, SAND, R=6)
        m = up | fore
        streak(c, wave(sx - 7, 58 + sd, sx + 8, 62 + sd, 1, 1.2, 8), 1.5, m)
        streak(c, wave(sx + 6 * d - 8, 74 + sd, sx + 6 * d + 8, 77 + sd, 1, 1.4, 8), 1.4, m)
        hand = c.ell(sx + 3 * d, 86 + sd, 8, 6)
        c.part(hand, SAND, R=4)
        shukaku_claws(c, sx + 3 * d, 90 + sd, d)

    def arm_up(sx, d):
        up = c.limb(sx, 52, sx + 9 * d, 38, 10, 8.5)
        fore = c.limb(sx + 9 * d, 38, sx + 6 * d, 20, 8.5, 8)
        m = up | fore
        c.part(m, SAND, R=6)
        streak(c, wave(sx + 2 * d - 7, 46, sx + 2 * d + 8, 44, 1, 1.2, 8), 1.5, m)
        streak(c, wave(sx + 7 * d - 8, 28, sx + 7 * d + 8, 27, 1, 1.4, 8), 1.4, m)
        hand = c.ell(sx + 6 * d, 16, 8, 6)
        c.part(hand, SAND, R=4)
        shukaku_claws(c, sx + 6 * d, 12, d, up=True)

    if pose == 'wind':
        arm_up(cx - 27, -1)
        arm_up(cx + 27, 1)
    else:
        arm_down(cx - 27, -1)
        arm_down(cx + 27, 1)

    # ---- head: broad tanuki head, rounded pointed ears ----
    hx, hy = cx + tilt, hy0
    for ex, d in ((hx - 17, -1), (hx + 17, 1)):
        ear = c.poly([(ex - 6, hy - 8), (ex + 6 * d, hy - 23), (ex + 6, hy - 8)]) | c.ell(ex + d, hy - 11, 5.5, 5)
        c.part(ear, SAND, R=3)
        tip = ear & (c.yy < hy - 15)  # the dark indigo ear tips
        c.part(tip, INDIGO, R=2, edge=False)
        c.path([(ex, hy - 10), (ex + 3 * d, hy - 16)], SAND[1])
    head = c.ell(hx, hy, 24, 14) | c.ell(hx, hy + 7, 26, 10)
    c.part(head, SAND, R=9, bias=0.05)
    # forehead seal + the markings curling up from the eyes
    seal = c.ell(hx, hy - 10, 4.4, 3.6) & ~c.ell(hx, hy - 10, 2.4, 1.8)
    c.fill(seal, INDIGO[0])
    c.set(hx, hy - 10, INDIGO[2]); c.set(hx, hy - 15, INDIGO[0]); c.set(hx, hy - 14, INDIGO[0])
    for d in (-1, 1):
        streak(c, [(hx + d * 4, hy - 4), (hx + d * 8, hy - 9), (hx + d * 13, hy - 12), (hx + d * 18, hy - 11)], 1.5, head)
        streak(c, [(hx + d * 17, hy - 1), (hx + d * 20, hy + 4), (hx + d * 22, hy + 10)], 1.3, head)
        streak(c, [(hx + d * 5, hy - 15), (hx + d * 9, hy - 14), (hx + d * 12, hy - 16)], 1.1, head)
    # eyes
    for ex in (hx - 10, hx + 10):
        shukaku_eye(c, ex, hy - 4, 'dizzy' if slump else ('glow' if pose == 'wind' else 'open'), f)
        c.path([(ex - 6, hy - 9), (ex + 5, hy - 8)] if ex < hx else [(ex - 5, hy - 8), (ex + 6, hy - 9)], INDIGO[0])
    # nose
    c.pixels(hx - 1, hy + 3, ['###', '.#.'], {'#': '#2a1a14'})
    # mouth: a wide, jagged-toothed grin
    if pose == 'wind':
        mouth = c.ell(hx, hy + 10, 12, 6)
        c.fill(mouth, '#2a0c10')
        c.fill(c.ell(hx, hy + 11, 6, 3), '#120408')
        for i in range(-10, 11, 3):
            c.pixels(hx + i - 1, hy + 5, ['###', '.#.'], {'#': '#f4ead0'})
            c.pixels(hx + i - 1, hy + 14, ['.#.', '###'], {'#': '#f4ead0'})
    else:
        smile = c.poly([(hx - 21, hy + 4), (hx + 21, hy + 4), (hx + 15, hy + 12), (hx, hy + 15), (hx - 15, hy + 12)])
        c.fill(smile, '#2a0c10')
        for i in range(-18, 19, 3):
            ty = hy + 4 + int(abs(i) > 15)
            c.pixels(hx + i - 1, ty, ['###', '.#.'], {'#': '#f4ead0'})
            yb = hy + 13 - int(abs(i) > 9) - int(abs(i) > 13) * 2
            if abs(i) < 17:
                c.pixels(hx + i - 1, yb, ['.#.', '###'], {'#': '#f4ead0'})
        if slump:
            c.fill(c.ell(hx + 4, hy + 15, 3, 3), '#e05a6a')  # tongue lolling out
    # mouth corner marks
    for d in (-1, 1):
        c.path([(hx + d * 21, hy + 4), (hx + d * 23, hy + 7)], INDIGO[0])

    # ---- effects ----
    if pose == 'wind':
        # Drilling Air Bullet: wind and sand spiral in front of the open mouth
        rng = np.random.default_rng(7 + f)
        for i in range(26):
            a = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(4, 15 + f * 3)
            x, y = hx - 8 + math.cos(a) * r * 1.4, hy + 12 + math.sin(a) * r * 0.7
            c.fxdot(x, y, ['#e8cf96', '#c4a06a', '#fff0c8'][i % 3], 220)
        for k in range(3):
            r = 9 + k * 5 + f * 2
            arc = [(hx - 10 + math.cos(a) * r * 1.3, hy + 11 + math.sin(a) * r * 0.6)
                   for a in np.linspace(1.9 + k * 0.4, 4.4 + k * 0.4, 14)]
            c.fx(c.line_mask(arc), '#ffffff', 150 - k * 30)
    if slump:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = hx + math.cos(a) * 24, hy - 24 + math.sin(a) * 4
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


# ======================================================================
# SEA KING (One Piece): the Lord of the Coast from Romance Dawn - the
# grey-brown serpent with crocodile jaws, red eyes and white/blue striped fins
# ======================================================================
SK_SKIN = ['#241e2c', '#3e3540', '#5c5052', '#7a6c64', '#998a7a']
SK_BELLY = ['#5e5650', '#8e8476', '#b8ae98', '#dcd4bc']
SK_FIN = ['#3e5c8e', '#78a0d0', '#b4d0ee', '#eef6ff']
SK_MOUTH = ['#3a0a16', '#6a1424', '#a8344a']
WATER = ['#16508e', '#2e7ec8', '#6cb8ec', '#cdeeff', '#ffffff']


def rot_pts(pts, ox, oy, ang):
    ca, sa = math.cos(ang), math.sin(ang)
    return [(ox + x * ca - y * sa, oy + x * sa + y * ca) for x, y in pts]


def frill(c, base, length, side=1, ripple=0.0, spikes=True):
    """A fin frill growing out of a curve: white membrane with light-blue rays, spiky edge."""
    # densify the base so there is a ray every ~3.5px
    lens = length if isinstance(length, (list, tuple)) else [length] * len(base)
    dense, dl = [], []
    for i in range(len(base) - 1):
        (x0, y0), (x1, y1) = base[i], base[i + 1]
        k = max(1, int(math.hypot(x1 - x0, y1 - y0) / 3.5))
        for j in range(k):
            t = j / k
            dense.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
            dl.append(lens[i] + (lens[i + 1] - lens[i]) * t)
    dense.append(base[-1]); dl.append(lens[-1])
    base, length = dense, dl
    n = len(base)
    tips, norms = [], []
    for i, (x, y) in enumerate(base):
        a, b = base[max(0, i - 1)], base[min(n - 1, i + 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]
        L = math.hypot(dx, dy) or 1
        nx, ny = dy / L * side, -dx / L * side
        ln = length[i] if isinstance(length, (list, tuple)) else length
        ln *= 1 + 0.14 * math.sin(i * 0.9 + ripple)
        norms.append((nx, ny))
        tips.append((x + nx * ln + dx / L * 2.5, y + ny * ln + dy / L * 2.5))
    outer = []
    for i in range(n):
        outer.append(tips[i])
        if spikes and i < n - 1:  # notch between rays
            mx = (tips[i][0] + tips[i + 1][0]) / 2 * 0.75 + (base[i][0] + base[i + 1][0]) / 2 * 0.25
            my = (tips[i][1] + tips[i + 1][1]) / 2 * 0.75 + (base[i][1] + base[i + 1][1]) / 2 * 0.25
            outer.append((mx, my))
    m = c.poly(list(base) + outer[::-1])
    c.part(m, SK_FIN[2:], R=3, bias=0.1)
    for i in range(n):  # the light-blue rays (stripes) of the membrane
        ray = c.line_mask([base[i], tips[i]]) & m & ~border(m)
        c.fill(ray, SK_FIN[1])
        c.fill(ray & c.ell(base[i][0], base[i][1], 4, 4), SK_FIN[0])
    return m


def sea_king(pose, f):
    W, H = 150, 116
    c = Art(W, H)
    bob = [0, -1, -2, -1][f] if pose == 'idle' else (-3 if pose == 'wind' else 6)
    rip = f * 1.6
    hx, hy = 50, 36 + bob
    jaw = {'idle': [0.16, 0.2, 0.24, 0.2][f], 'wind': 0.5 + 0.06 * f, 'stagger': 0.34}[pose]
    stag = pose == 'stagger'
    if stag:
        hx, hy = 52 + (f * 2 - 1), 44 + bob

    # ---- back coil: a loop of the body arching out of the sea behind ----
    coil = c.chain([(102, 120, 10), (106, 98, 11), (116, 84, 11.5), (130, 82, 11), (140, 92, 10), (145, 112, 9), (146, 120, 9)])
    cb = [(104, 104), (108, 92), (116, 82), (125, 77), (134, 77), (142, 83), (147, 92)]
    frill(c, [(x, y + 3) for x, y in cb], 15, side=1, ripple=rip)
    c.part(coil, SK_SKIN, R=7, bias=-0.06)
    # ventral plates on the inner side of the coil
    for y in range(92, 116, 3):
        c.path([(109 - (y - 92) * 0.05, y), (113, y + 1)], SK_SKIN[1])

    # ---- neck: rises from the water, curves up to the head ----
    nk = [(80, 122, 15), (84, 104, 15), (82, 86, 14), (74, 68, 13), (hx + 14, hy + 16, 12), (hx + 10, hy + 6, 11)]
    # dorsal frill along the back of the neck
    back = [(hx + 14, hy - 4), (hx + 20, hy + 4), (68, hy + 16), (77, 60), (87, 74), (92, 88), (94, 102)]
    frill(c, back, [11, 15, 17, 17, 16, 15, 14], side=1, ripple=rip)
    neck = c.chain(nk)
    c.part(neck, SK_SKIN, R=8)
    # pale belly running along the front (left) of the neck, with plate lines
    belly = neck & ~c.chain([(x + 7, y - 2, r) for x, y, r in nk])
    c.part(belly, SK_BELLY, R=3, edge=False)
    for i in range(14):
        t = i / 13
        y = hy + 22 + t * 80
        xs = np.nonzero(belly[min(H - 1, int(y))])[0] if 0 <= int(y) < H else []
        if len(xs):
            c.path([(xs.min(), y), (xs.max(), y + 1)], SK_BELLY[0])
    # skin specks/wrinkles
    rng = np.random.default_rng(3)
    for _ in range(40):
        x, y = rng.integers(60, 100), rng.integers(50, 112)
        if neck[y, x] and not belly[y, x]:
            c.set(x, y, SK_SKIN[1])

    # ---- pectoral fin fanning back behind the jaw hinge ----
    frill(c, [(hx + 14, hy + 8), (hx + 17, hy + 13), (hx + 19, hy + 19), (hx + 20, hy + 25)], [10, 12, 11, 8], side=1, ripple=rip + 1)

    # ---- head ----
    hinge = (hx + 8, hy + 7)
    # mouth interior (behind the jaws)
    up_tip = (hx - 36, hy + 4)
    lo_tip = rot_pts([(-44, 3)], hinge[0], hinge[1], -jaw)[0]
    c.flat(c.poly([hinge, (up_tip[0] + 3, up_tip[1]), (lo_tip[0] + 3, lo_tip[1])]), SK_MOUTH[0])
    c.flat(c.poly([hinge, (hx - 20, hy + 7), rot_pts([(-26, 4)], hinge[0], hinge[1], -jaw)[0]]), SK_MOUTH[1])
    if stag:  # tongue lolls out
        c.part(c.chain([(hx - 8, hy + 12, 3), (hx - 22, hy + 18, 3), (hx - 30, hy + 24, 2.4)]), SK_MOUTH[1:] + ['#e0708a'], R=2)
    # lower jaw
    lj = rot_pts([(0, -1), (-44, 1), (-45, 5), (-36, 8), (-14, 10), (2, 9)], hinge[0], hinge[1], -jaw)
    ljm = c.poly(lj)
    # lower teeth (point up), drawn first so the jaw outline crosses their roots
    for k in range(7):
        t = 0.12 + k * 0.13
        bx, by_ = lj[0][0] + (lj[1][0] - lj[0][0]) * t, lj[0][1] + (lj[1][1] - lj[0][1]) * t
        hgt = 4 + (k in (5, 6)) * 2
        nx, ny = math.sin(-jaw), -math.cos(-jaw)  # jaw "up" direction
        tooth = c.poly([(bx - 1.4, by_ + 1), (bx + 1.4, by_ + 1), (bx + nx * hgt, by_ + ny * hgt)])
        c.part(tooth, ['#8a8478', '#d8d2c2', '#ffffff'], R=1, edge=False)
    c.part(ljm, SK_SKIN, R=4, bias=0.02)
    c.part(ljm & ~c.poly([(p[0], p[1] - 3) for p in lj]), SK_BELLY[1:], R=2, edge=False)
    # cranium + long upper snout
    skull = c.ell(hx + 6, hy, 16, 11.5)
    snout = c.poly([(hx + 2, hy - 10), (hx - 16, hy - 6), (hx - 32, hy - 2), (hx - 39, hy + 1), (hx - 38, hy + 5),
                    (hx - 20, hy + 7), (hx + 6, hy + 8)])
    head = skull | snout
    # upper teeth (point down)
    for k in range(7):
        t = k / 6
        bx = hx - 34 + t * 34
        by_ = hy + 5 + t * 2.5
        hgt = 6 if k in (0, 2) else 4.5
        tooth = c.poly([(bx - 2, by_ - 1), (bx + 2, by_ - 1), (bx + 0.3, by_ + hgt)])
        c.part(tooth, ['#8a8478', '#d8d2c2', '#ffffff'], R=1, edge=False)
    c.part(head, SK_SKIN, R=7, bias=0.04)
    # bony brow ridge + snout bumps + nostril
    brow = c.poly([(hx - 10, hy - 8), (hx + 2, hy - 13), (hx + 10, hy - 11), (hx + 4, hy - 7), (hx - 6, hy - 5)])
    c.part(brow, SK_SKIN[1:], R=2, bias=0.1)
    for bx_, by2 in ((hx - 18, hy - 5), (hx - 24, hy - 3), (hx - 30, hy - 1)):
        c.set(bx_, by2, SK_SKIN[4]); c.set(bx_ + 1, by2 + 1, SK_SKIN[1])
    c.pixels(hx - 37, hy - 1, ['##', '#.'], {'#': SK_SKIN[0]})
    # cheek wrinkles
    c.path([(hx + 10, hy + 2), (hx + 16, hy + 4)], SK_SKIN[1])
    c.path([(hx + 8, hy + 5), (hx + 14, hy + 8)], SK_SKIN[1])
    # the red eye under the brow
    ex, ey = hx - 2, hy - 4
    if stag:
        c.fill(c.ell(ex + 0.5, ey + 0.5, 3.6, 3), '#1a0608')
        c.pixels(ex - 2, ey - 2, ['.###.', '#...#', '#.#.#', '#..#.', '.##..'] if f == 0 else
                 ['.##..', '#..#.', '#.#.#', '#...#', '.###.'], {'#': '#ff5040'})
    else:
        c.pixels(ex - 3, ey - 2, ['....###', '..##RR#', '.#RRWR#', '#RRRRK.', '.##KK..'],
                 {'#': '#1a0608', 'R': '#d81818', 'W': '#ffd0c0', 'K': '#5a0a0a'})
        if pose == 'wind':
            c.set(ex, ey, '#ffffff')
            c.set(ex + 1, ey, '#ffe080')

    # ---- the sea at its base: foam ring where the body enters the water ----
    for x0, x1 in ((62, 102), (94, 116), (132, 150)):
        cxw = (x0 + x1) / 2
        foam = c.ell(cxw, 113, (x1 - x0) / 2 + 2, 4.5) & (c.yy < H)
        c.part(foam, WATER[1:], R=2, bias=0.2)
        for k in range(int(x0), int(x1), 4):
            c.set(k + (f % 2) * 2, 109 + (k % 3 == 0), WATER[4])
            c.set(k + 1 + (f % 2) * 2, 110, WATER[3])

    # ---- effects ----
    if pose == 'wind':
        # water charging in the open jaws: a spinning ball of sea water, droplets pulled in
        mx, my = hx - 22, hy + 12
        r = 4 + f * 2
        c.fx(c.ell(mx, my, r + 2, r + 2), WATER[2], 110)
        c.fx(c.ell(mx, my, r, r), WATER[1], 220)
        c.fx(c.ell(mx - 1, my - 1, r * 0.6, r * 0.6), WATER[2], 230)
        c.fx(c.ell(mx - r * 0.4, my - r * 0.4, 1.2, 1.2), WATER[4], 255)
        for i in range(10):
            a = i * 0.63 + f * 0.4
            d = r + 6 + (i % 3) * 4
            c.fxdot(mx + math.cos(a) * d, my + math.sin(a) * d * 0.8, WATER[3 + (i % 2)], 230)
        for k in range(2):
            rr = r + 4 + k * 4
            arc = [(mx + math.cos(a) * rr, my + math.sin(a) * rr * 0.8) for a in np.linspace(0.3 + k + f, 2.6 + k + f, 10)]
            c.fx(c.line_mask(arc), '#ffffff', 170)
    if stag:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = hx + math.cos(a) * 16, hy - 18 + math.sin(a) * 3
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


# ======================================================================
# NO-FACE (Spirited Away): Kaonashi gorged in the bathhouse
# ======================================================================
NF_BODY = ['#060408', '#120c12', '#1e151a', '#2e2226', '#433432']
NF_MASK = ['#8a8494', '#c4c0cc', '#e8e6ee', '#fbfbff']
NF_PURPLE = '#7a4a9a'
NF_LIP = ['#6a0e1c', '#b02034', '#dc4a52']
NF_MOUTH = '#2a060c'
NF_TONGUE = ['#a83050', '#e06a84', '#f69aac']
TEETH = ['#8a8478', '#d8d2c2', '#ffffff']
NUGGET = ['#7a4a08', '#d8a018', '#ffe070', '#fffbe0']


def no_face(pose, f):
    W, H = 120, 112
    c = Art(W, H)
    cx = 60
    br = [0, 1, 1, 0][f] if pose == 'idle' else (2 if pose == 'wind' else 0)
    slump = pose == 'stagger'
    gap = {'idle': [7, 9, 11, 9][f], 'wind': 26 + f * 4, 'stagger': 12}[pose]
    tilt = (-3 if f == 0 else 2) if slump else 0

    # ---- frog legs (borrowed from the frog he swallowed) ----
    for fx_, d in ((38, -1), (82, 1)):
        c.part(c.ell(fx_, 100, 9, 8), NF_BODY, R=4)
        foot = c.ell(fx_ + 4 * d, 109, 10, 3.6) & (c.yy < H)
        c.part(foot, NF_BODY, R=2)
        for k in range(3):
            c.set(fx_ + 4 * d + (k - 1) * 5, 111, NF_BODY[0])

    # ---- the gorged body: a huge black teardrop ----
    body = c.ell(cx, 66 + br * 0.3, 41 + br, 38 + br * 0.5) | c.ell(cx + tilt * 0.5, 34, 23, 28)
    c.part(body, NF_BODY, R=12, bias=0.08)
    # a few glossy rim highlights (he is slick and shiny)
    c.path([(cx - 34, 52), (cx - 37, 62), (cx - 38, 72)], NF_BODY[4])
    c.path([(cx - 18, 14), (cx - 21, 22)], NF_BODY[4])

    # ---- arms: thin, reaching, one hand full of gold ----
    if pose == 'wind':
        arm_l = c.chain([(cx - 34, 50, 3), (cx - 46, 40, 2.6), (cx - 54, 30, 2.2)])
        arm_r = c.chain([(cx + 34, 50, 3), (cx + 46, 40, 2.6), (cx + 54, 30, 2.2)])
        hands = ((cx - 55, 28), (cx + 55, 28))
    elif slump:
        arm_l = c.chain([(cx - 36, 56, 3), (cx - 44, 70, 2.6), (cx - 46, 82, 2.2)])
        arm_r = c.chain([(cx + 36, 56, 3), (cx + 44, 70, 2.6), (cx + 46, 82, 2.2)])
        hands = ((cx - 46, 85), (cx + 46, 85))
    else:
        arm_l = c.chain([(cx - 36, 56, 3), (cx - 48, 60, 2.6), (cx - 52, 66 - br, 2.2)])
        arm_r = c.chain([(cx + 36, 56, 3), (cx + 44, 66, 2.6), (cx + 46, 76, 2.2)])
        hands = ((cx - 52, 69 - br), (cx + 46, 79))
    c.part(arm_l | arm_r, NF_BODY[1:], R=2)
    for hx_, hy_ in hands:
        c.part(c.ell(hx_, hy_, 3.6, 3), NF_BODY[1:], R=2)
    if pose == 'idle':
        # the gold nuggets he offers (bait!)
        gx, gy = hands[0]
        for dx, dy in ((-2, -3), (2, -3), (0, -6)):
            c.part(c.ell(gx + dx, gy + dy, 2.6, 2.2), NUGGET, R=2, bias=0.1)
        c.set(gx - 3, gy - 4, NUGGET[3]); c.set(gx - 1, gy - 7, NUGGET[3])

    # ---- the belly mouth ----
    my = 72
    mw = 26 + (4 if pose == 'wind' else 0)
    top = my - gap * 0.45
    bot = my + gap * 0.55
    mouth = c.ell(cx, my, mw, max(2.5, gap * 0.5 + 1)) | c.box(cx - mw * 0.9, top, cx + mw * 0.9, my)
    mouth &= c.ell(cx, my, mw, gap * 0.5 + 3)
    lips = dilate(dilate(mouth)) & body
    c.part(lips, NF_LIP, R=2, bias=0.1)
    c.flat(mouth, NF_MOUTH)
    if gap > 9:
        tongue = mouth & c.ell(cx + 3, bot - 1, mw * 0.55, gap * 0.28)
        c.part(tongue, NF_TONGUE, R=3)
    # big square-ish teeth along both gums
    n = 9
    for k in range(n):
        t = (k + 0.5) / n
        x = cx - mw * 0.82 + t * mw * 1.64
        curve = (1 - ((x - cx) / mw) ** 2) ** 0.5
        ty = my - (gap * 0.5) * curve - 0.5
        hgt = 3 + (k in (2, 3, 5, 6)) * 1.5
        tm = c.box(x - 1.2, ty, x + 1.2, ty + hgt) & mouth
        c.part(tm, TEETH, R=1, edge=False)
        c.set(x + 1, ty + hgt, NF_MOUTH)
        by_ = my + (gap * 0.5) * curve
        hb = 2.5 + (k in (1, 4, 7)) * 1.5
        bm = c.box(x - 1.2, by_ - hb, x + 1.2, by_) & mouth
        c.part(bm, TEETH, R=1, edge=False)
    if slump:  # drool
        c.part(c.limb(cx - 8, bot + 2, cx - 9, bot + 9, 1.4, 2), ['#6a8aa8', '#a8c8e0', '#e8f4ff'], R=1, edge=False)

    # ---- the mask ----
    mx, myk = cx + tilt, 22 + (2 if slump else 0)
    mask = c.ell(mx, myk, 8.5, 12.5) & (c.yy < myk + 11.5)
    c.part(mask, NF_MASK, R=4, bias=0.12)
    # eye slits (arched black crescents)
    for ex in (mx - 4, mx + 4):
        if slump:
            c.pixels(ex - 2, myk - 3, ['.#.#.', '#.#.#'], {'#': '#0a060c'})
        else:
            c.pixels(ex - 2, myk - 3, ['.###.', '#####'], {'#': '#0a060c'})
        # purple marks: a short one above, a longer tear below
        c.set(ex, myk - 6, NF_PURPLE); c.set(ex, myk - 7, NF_PURPLE)
        for yy in range(myk, myk + 4):
            c.set(ex, yy, NF_PURPLE)
        c.set(ex, myk + 4, '#a07ab8')
    # the small mouth line
    c.path([(mx - 2, myk + 8), (mx + 2, myk + 8)], '#4a3a4a')

    # ---- effects ----
    if pose == 'wind':
        # sucking everything in: streaks converging on the gaping maw
        for i in range(8):
            a = i * 0.785 + f * 0.39
            r1, r2 = mw + 6, mw + 14
            x0, y0 = cx + math.cos(a) * r1, my + math.sin(a) * r1 * 0.6
            x1, y1 = cx + math.cos(a) * r2, my + math.sin(a) * r2 * 0.6
            c.fx(c.line_mask([(x0, y0), (x1, y1)]), '#ffffff', 150)
        for i in range(5):  # crumbs of food flying in
            a = i * 1.3 + f
            c.fxdot(cx + math.cos(a) * (mw + 3), my + math.sin(a) * 14, ['#ffcf3a', '#f08a4a', '#8ad06a'][i % 3], 240)
    if slump:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = mx + math.cos(a) * 15, myk - 16 + math.sin(a) * 3
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


# ======================================================================
# HAND DEMON (Demon Slayer, Final Selection)
# ======================================================================
HD_SKIN = ['#262c1c', '#434c2e', '#646e44', '#88935e', '#aeb780']
HD_VEIN = '#343c24'
HD_NAIL = '#7a1424'


def hd_hand(c, x, y, ang, size=1.0, open_=1.0, ramp=HD_SKIN):
    """An open hand pointing along `ang`: palm, four fingers, thumb, red nails."""
    ca, sa = math.cos(ang), math.sin(ang)
    px, py = -sa, ca
    m = c.ell(x, y, 3.4 * size, 3.4 * size)
    tips = []
    for k in range(4):
        off = (k - 1.5) * 1.9 * size * (0.7 + 0.5 * open_)
        a2 = ang + (k - 1.5) * 0.22 * open_
        bx, by_ = x + ca * 2.5 * size + px * off, y + sa * 2.5 * size + py * off
        ln = (5.5 - abs(k - 1.5) * 0.8) * size
        tx, ty = bx + math.cos(a2) * ln, by_ + math.sin(a2) * ln
        m |= c.limb(bx, by_, tx, ty, 1.15 * size, 0.95 * size)
        tips.append((tx, ty))
    tb = (x + px * 3 * size, y + py * 3 * size)
    tt = (tb[0] + math.cos(ang + 1.0) * 4 * size, tb[1] + math.sin(ang + 1.0) * 4 * size)
    m |= c.limb(tb[0], tb[1], tt[0], tt[1], 1.2 * size, 1.0 * size)
    tips.append(tt)
    c.part(m, ramp, R=2, bias=0.06)
    for tx, ty in tips:
        c.set(tx, ty, HD_NAIL)
    return m


def hd_arm(c, pts, ramp=HD_SKIN, veins=True):
    m = c.chain(pts)
    c.part(m, ramp, R=3, bias=0.03)
    if veins:  # the wrinkled, veiny skin
        for i in range(len(pts) - 1):
            (x0, y0, r0), (x1, y1, _) = pts[i], pts[i + 1]
            mx_, my_ = (x0 + x1) / 2, (y0 + y1) / 2
            c.set(mx_, my_ - r0 * 0.3, HD_VEIN)
            c.set(mx_ + 1, my_ - r0 * 0.3 + 1, HD_VEIN)
    return m


def hand_demon(pose, f):
    W, H = 140, 112
    c = Art(W, H)
    cx = 70
    br = [0, 1, 1, 0][f] if pose == 'idle' else 0
    sw = [0, 1, 2, 1][f] if pose == 'idle' else 0
    slump = pose == 'stagger'
    sd = 5 if slump else 0
    reach = pose == 'wind'

    # ---- arms sprouting from the back, reaching out (behind the body) ----
    if reach:
        e = 6 + f * 4
        outs = [((cx - 20, 40), (cx - 44 - e, 26), math.pi + 0.5), ((cx - 26, 58), (cx - 52 - e, 52), math.pi + 0.1),
                ((cx + 20, 40), (cx + 44 + e, 24), -0.5), ((cx + 28, 58), (cx + 54 + e, 54), -0.05),
                ((cx - 6, 40), (cx - 26 - e * 0.5, 16), -math.pi / 2 - 0.6), ((cx + 8, 40), (cx + 28 + e * 0.5, 16), -math.pi / 2 + 0.6)]
    else:
        outs = [((cx - 22, 42 + sd), (cx - 46, 22 + sd + sw), math.pi + 0.9 - sw * 0.05),
                ((cx + 20, 40 + sd), (cx + 46, 20 + sd - sw), -0.9 + sw * 0.05),
                ((cx + 30, 62 + sd), (cx + 58, 72 + sd + sw), 0.6),
                ((cx - 30, 64 + sd), (cx - 58, 74 + sd - sw), math.pi - 0.6)]
        if slump:
            outs = [((cx - 22, 46), (cx - 44, 66), math.pi - 1.0), ((cx + 22, 46), (cx + 44, 66), 1.0),
                    ((cx + 30, 64), (cx + 52, 86), 1.2), ((cx - 30, 66), (cx - 52, 88), math.pi - 1.2)]
    for (x0, y0), (x1, y1), ang in outs:
        mx_, my_ = (x0 + x1) / 2 + (y1 - y0) * 0.15, (y0 + y1) / 2 - (x1 - x0) * 0.1
        hd_arm(c, [(x0, y0, 5), (mx_, my_, 4.4), (x1, y1, 3.6)], HD_SKIN)
        hd_hand(c, x1 + math.cos(ang) * 2, y1 + math.sin(ang) * 2, ang, 1.3, 1.0 if reach else 0.7)

    # ---- stubby legs with hand-like feet ----
    for lx, d in ((cx - 26, -1), (cx + 26, 1)):
        c.part(c.ell(lx, 96, 13, 11), HD_SKIN, R=6)
        for k in range(4):
            tx = lx + d * 2 + (k - 1.5) * 5
            c.part(c.limb(tx, 104, tx + d * 1.5, 110, 2.2, 1.8), HD_SKIN, R=1)
            c.set(tx + d * 1.5, 111, HD_NAIL)

    # ---- the swollen, lumpy body ----
    body = c.ell(cx, 66 + sd * 0.5, 40 + br, 34 + br * 0.5) | c.ell(cx, 44 + sd, 26, 16)
    for bx, by_, r in ((-30, 50, 12), (30, 52, 12), (-34, 80, 12), (34, 82, 12)):
        body |= c.ell(cx + bx, by_ + sd * 0.5, r + br * 0.5, r * 0.9)
    c.part(body, HD_SKIN, R=12, bias=0.04)
    # wrinkles in the flesh between the arms
    rng = np.random.default_rng(5)
    ys, xs = np.nonzero(body & erode(erode(erode(body))))
    for _ in range(26):
        i = rng.integers(len(xs))
        x, y = xs[i], ys[i]
        c.path([(x, y), (x + rng.integers(-3, 4), y + rng.integers(1, 3))], HD_VEIN)
    # ---- arms wrapped around the body (each with an elbow), hands gripping the flesh ----
    wraps = [((-38, 50), (-12, 46), (12, 56), 0.35), ((40, 66), (16, 74), (-10, 72), math.pi - 0.3),
             ((-40, 82), (-14, 92), (10, 86), -0.25), ((38, 90), (24, 98), (0, 100), math.pi + 0.2)]
    for (x0, y0), (x1, y1), (x2, y2), ang in wraps:
        y0 += sd * 0.5; y1 += sd * 0.5; y2 += sd * 0.5
        hd_arm(c, [(cx + x0, y0, 5.2), (cx + x1, y1, 5), (cx + x2, y2, 4)])
        c.part(c.ell(cx + x1, y1 - 1, 4.5, 4), HD_SKIN, R=2, bias=0.1)  # elbow knob
        hd_hand(c, cx + x2 + math.cos(ang) * 3, y2 + math.sin(ang) * 3, ang, 1.25, 0.55)

    # ---- neck, gripped by its own two hands (the one weak spot) ----
    nx_, ny_ = cx - 2, 31 + sd
    neck = c.limb(cx, 42 + sd, nx_, ny_ - 3, 7.5, 6.5)
    c.part(neck, HD_SKIN, R=4)
    # arms come up from the shoulders, hands clasp the throat from both sides
    for d in (-1, 1):
        hd_arm(c, [(cx + d * 20, 44 + sd, 4.6), (cx + d * 14, 38 + sd, 4.2), (nx_ + d * 9, ny_ + 2, 3.6)])
    for d in (-1, 1):
        hd_hand(c, nx_ + d * 7, ny_ + 1, math.pi / 2 + d * math.pi / 2 + math.pi, 1.2, 0.35)

    # ---- head: grey-green, big glaring eyes, teeth; hands growing over it ----
    hx, hy = nx_ + (1 if slump else 0), ny_ - 11 + (2 if slump else 0)
    head = c.ell(hx, hy, 9.5, 10)
    c.part(head, HD_SKIN, R=5, bias=0.08)
    # forehead horn-nubs
    c.part(c.limb(hx - 3, hy - 8, hx - 4, hy - 13, 1.6, 0.8) | c.limb(hx + 3, hy - 8, hx + 4, hy - 13, 1.6, 0.8),
           ['#8a8478', '#c8c2b0', '#f2ecdc'], R=1)
    for ex in (hx - 4, hx + 4):
        if slump:
            c.pixels(ex - 2, hy - 3, ['###.', '#..#', '#.#.', '.##.'] if f == 0 else ['.##.', '#.#.', '#..#', '.###'], {'#': '#f0d84a'})
        else:
            c.pixels(ex - 2, hy - 3, ['.##.', '#YY#', '#YR#', '.##.'], {'#': '#140a0a', 'Y': '#f0d84a', 'R': '#c01818' if not reach else '#ff2020'})
    # brow wrinkles
    c.path([(hx - 7, hy - 6), (hx - 2, hy - 4)], HD_VEIN); c.path([(hx + 7, hy - 6), (hx + 2, hy - 4)], HD_VEIN)
    # mouth: jagged teeth
    mo = 3 if reach else 1
    c.flat(c.box(hx - 4, hy + 3, hx + 4, hy + 4 + mo), '#2a0a0a')
    for i in range(-4, 5, 2):
        c.set(hx + i, hy + 3, '#f2ecdc'); c.set(hx + i + 1, hy + 4 + mo, '#f2ecdc')
    # a hand growing over the top of its head, fingers splayed down the face
    hd_hand(c, hx + 6, hy - 10, math.pi * 0.62, 0.85, 0.6)

    # ---- effects ----
    if reach:
        for i in range(6):
            a = i * 1.05 + f * 0.5
            c.fxdot(cx + math.cos(a) * 60, 40 + math.sin(a) * 26, '#c8f0a0', 200)
    if slump:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = hx + math.cos(a) * 15, hy - 16 + math.sin(a) * 3
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


# ======================================================================
# ARMORED TITAN (Attack on Titan) - three-quarter view facing left,
# so the nape (the only weak point) shows behind the head
# ======================================================================
PLATE = ['#3e3024', '#6a5640', '#968062', '#bca686', '#ddcaa6']
MUSCLE = ['#36080e', '#64141c', '#962630', '#c24a48', '#e47a6a']
HAIR = ['#7a6a48', '#b4a67e', '#dcd2aa', '#f6f0d6']
STEAM = '#f4f0f0'


def plate_part(c, m, armor, R=5, bias=0.0, cracks=True, seed=0):
    """Armour plate (rocky, cracked) or, once shattered, raw red muscle with fibres."""
    if armor:
        c.part(m, PLATE, R=R, bias=bias)
        if cracks:
            rng = np.random.default_rng(seed)
            ys, xs = np.nonzero(m & erode(erode(m)))
            for _ in range(max(1, len(xs) // 60)):
                i = rng.integers(len(xs))
                x, y = xs[i], ys[i]
                for k in range(rng.integers(2, 5)):
                    x += rng.choice([-1, 0, 1]); y += rng.choice([0, 1])
                    if 0 <= y < c.h and 0 <= x < c.w and m[y, x]:
                        c.set(x, y, PLATE[1])
    else:
        c.part(m, MUSCLE, R=R, bias=bias)
        ys, xs = np.nonzero(m & erode(m))
        if len(xs):  # fibre striations
            for x, y in zip(xs, ys):
                if (x * 2 + y) % 5 == 0 and (x + y * 3) % 7 < 3:
                    c.set(x, y, MUSCLE[1])
            # leftover armour shards
            rng = np.random.default_rng(seed + 9)
            for _ in range(max(1, len(xs) // 120)):
                i = rng.integers(len(xs))
                c.part(c.ell(xs[i], ys[i], 2.2, 1.6), PLATE[1:4], R=1)
    return m


def armored_titan(pose, f, armor=True):
    W, H = 112, 116
    c = Art(W, H)
    breath = [0, 1, 1, 0][f] if pose == 'idle' else 0
    charge = pose == 'wind'
    slump = pose == 'stagger'
    lean = (6 + f * 2) if charge else 0   # leans forward (left) into the charge
    dy = (6 if slump else 0) + (4 if charge else 0)
    seed = 1

    # ---- legs ----
    if slump:  # dropped to one knee
        legs = [((50, 78), (40, 96), (44, 110)), ((64, 78), (74, 100), (82, 112))]
    elif charge:
        legs = [((50, 76), (36, 92), (30, 110)), ((64, 76), (74, 94), (80, 110))]
    else:
        legs = [((50, 76), (44, 94), (42, 110)), ((64, 76), (70, 94), (72, 110))]
    for k, (hp, kn, an) in enumerate(reversed(legs)):
        far = k == 0
        thigh = c.limb(hp[0], hp[1], kn[0], kn[1], 9, 7.5)
        shin = c.limb(kn[0], kn[1], an[0], an[1], 7, 5.5)
        c.part(thigh | shin, MUSCLE[:4] if far else MUSCLE, R=4)  # the muscle under the plates
        plate_part(c, thigh & ~c.limb(hp[0] + 3, hp[1], kn[0] + 3, kn[1], 3, 3), armor, R=4, seed=seed + k, bias=-0.1 if far else 0)
        plate_part(c, c.limb(kn[0], kn[1] + 3, an[0], an[1] - 2, 6, 4.8), armor, R=3, seed=seed + 5 + k, bias=-0.1 if far else 0)
        c.part(c.ell(kn[0] - 1, kn[1], 6, 5), PLATE if armor else MUSCLE, R=3)  # knee cap
        foot = c.ell(an[0] - 4, min(H - 3.5, an[1] + 2), 8, 3.4) & (c.yy < H)
        c.part(foot, PLATE[:4] if armor else MUSCLE, R=2)

    # ---- torso ----
    ox = -lean
    pelvis = c.ell(57 + ox * 0.3, 72 + dy * 0.6, 15, 8)
    c.part(pelvis, MUSCLE, R=4)
    abs_ = c.ell(57 + ox * 0.6, 62 + dy * 0.8, 12, 10)
    plate_part(c, abs_, armor, R=5, seed=seed + 11)
    for yy in (58, 63, 68):  # segmented abdominal plates / red gaps
        c.path([(48 + ox * 0.6, yy + dy * 0.8), (66 + ox * 0.6, yy + dy * 0.8)], MUSCLE[2] if armor else MUSCLE[0])
    c.path([(57 + ox * 0.6, 54 + dy), (57 + ox * 0.6, 72 + dy * 0.8)], MUSCLE[2] if armor else MUSCLE[0])
    chest = c.ell(56 + ox, 46 + dy + breath * -0.5, 21 + breath * 0.5, 12)
    c.part(chest, MUSCLE, R=6)
    for d in (-1, 1):  # two big pectoral plates
        px0 = 56 + ox
        pec = c.poly([(px0 + d * 1, 37 + dy), (px0 + d * 17, 37 + dy), (px0 + d * 20, 44 + dy),
                      (px0 + d * 15, 53 + dy), (px0 + d * 1, 54 + dy)])
        plate_part(c, pec, armor, R=5, seed=seed + 20 + d, bias=0.03 if d < 0 else -0.04)

    # ---- far arm (behind) ----
    sh_r = (77 + ox, 40 + dy)
    if charge:
        el_r, fi_r = (84 + ox, 56 + dy), (78 + ox, 68 + dy)
    elif slump:
        el_r, fi_r = (82 + ox, 58 + dy), (80 + ox, 76 + dy)
    else:
        el_r, fi_r = (84 + ox, 58 + dy), (82 + ox, 74 + dy)
    c.part(c.limb(*sh_r, *el_r, 7, 6) | c.limb(*el_r, *fi_r, 6, 5.5), MUSCLE[:4], R=4)
    plate_part(c, c.limb(*el_r, *fi_r, 5.5, 5), armor, R=3, seed=seed + 31, bias=-0.12)
    plate_part(c, c.ell(*sh_r, 10, 8, rot=0.45), armor, R=5, seed=seed + 32, bias=-0.08)
    c.part(c.ell(fi_r[0], fi_r[1] + 3, 5.5, 5), PLATE[:4] if armor else MUSCLE[:4], R=3)

    # ---- neck (red muscle strands) + nape ----
    hx, hy = 51 + ox * 1.4, 21 + dy + (4 if slump else 0)
    neck = c.poly([(hx - 5, hy + 9), (hx + 13, hy + 3), (67 + ox, 40 + dy), (45 + ox, 40 + dy)])
    c.part(neck, MUSCLE, R=4)
    for k in range(4):
        c.path([(hx - 2 + k * 4, hy + 10), (47 + ox + k * 5, 39 + dy)], MUSCLE[1])
    # the nape: the back of the neck, under the hair - bare muscle, no armour
    nape = c.ell(hx + 11, hy + 6, 4.5, 5.5)
    c.part(nape, MUSCLE, R=3, bias=0.15)
    c.path([(hx + 10, hy + 3), (hx + 12, hy + 9)], MUSCLE[4])

    # ---- head: armoured face, a touch turned to the left; short pale-blond hair ----
    skull = c.ell(hx, hy, 10.5, 11.5)
    c.part(skull, PLATE, R=5, bias=0.02)
    # cheek muscle strips either side of the jaw (the face armour is open there)
    for x0 in (hx - 11, hx + 5):
        strip = c.box(x0, hy + 2, x0 + 2, hy + 10) & dilate(skull)
        c.part(strip, MUSCLE[1:], R=1, edge=False)
    # jaw + chin plate
    jaw = c.poly([(hx - 9, hy + 9), (hx + 5, hy + 9), (hx + 3, hy + 13), (hx - 7, hy + 13)])
    c.part(jaw, PLATE, R=2)
    # the lipless mouth: a tall row of teeth with red gums
    gape = 1 if charge else 0
    c.fill(c.box(hx - 8, hy + 5, hx + 3, hy + 10 + gape), MUSCLE[1])
    c.fill(c.box(hx - 7, hy + 6, hx + 2, hy + 9 + gape), '#1e0a0a')
    for i in range(0, 10, 2):
        c.fill(c.box(hx - 7 + i, hy + 6, hx - 7 + i, hy + 7), '#f2ecd8')
        c.fill(c.box(hx - 7 + i, hy + 8 + gape, hx - 7 + i, hy + 9 + gape), '#e2dac2')
    # heavy brow ridge plate and glowing eyes deep in shadow
    brow = c.poly([(hx - 10, hy - 3), (hx + 6, hy - 3), (hx + 6, hy), (hx - 10, hy + 0)])
    c.part(brow, PLATE[1:], R=1, bias=0.1)
    for ex in (hx - 7, hx):
        c.fill(c.box(ex - 1, hy + 1, ex + 2, hy + 2), '#120808')
        if slump:
            c.set(ex, hy + 1, '#6a5a4a')
        else:
            c.set(ex, hy + 1, '#fff6c8'); c.set(ex + 1, hy + 1, '#ffd060' if not charge else '#ffffff')
    # nose ridge
    c.path([(hx - 3, hy + 1), (hx - 4, hy + 4)], PLATE[1])
    c.set(hx - 3, hy + 4, PLATE[0])
    # forehead plate seam
    c.path([(hx - 2, hy - 9), (hx - 3, hy - 4)], PLATE[1])
    # hair: short, swept back, on top and at the back of the head
    hair = (c.ell(hx + 2, hy - 8, 10.5, 5) | c.ell(hx + 8, hy - 4, 5, 6.5)) & ~c.ell(hx - 3, hy - 1, 9, 6.5)
    c.part(hair, HAIR, R=3, bias=0.05)
    for k in range(5):  # tufts on the front hairline
        c.set(hx - 7 + k * 3, hy - 6 + (k % 2), HAIR[0])
        c.set(hx - 6 + k * 3, hy - 12 + (k % 2), HAIR[3])

    # ---- near arm ----
    sh_l = (36 + ox, 40 + dy)
    if charge:   # shoulder lowered, forearm guarding in front (the charge)
        el_l, fi_l = (24 + ox, 52 + dy), (34 + ox, 62 + dy)
    elif slump:
        el_l, fi_l = (32 + ox, 60 + dy), (36 + ox, 78 + dy)
    else:
        el_l, fi_l = (28 + ox, 58 + dy), (30 + ox, 76 + dy)
    c.part(c.limb(*sh_l, *el_l, 7.5, 6.5) | c.limb(*el_l, *fi_l, 6.5, 6), MUSCLE, R=4)
    plate_part(c, c.limb(*el_l, *fi_l, 6, 5.5), armor, R=3, seed=seed + 51)
    plate_part(c, c.ell(*sh_l, 11, 8.5, rot=-0.45), armor, R=5, seed=seed + 52, bias=0.04)
    c.part(c.ell(fi_l[0], fi_l[1] + 3, 6, 5.5), PLATE if armor else MUSCLE, R=3)
    for k in range(3):
        c.set(fi_l[0] - 3 + k * 2, fi_l[1] + 2, PLATE[1] if armor else MUSCLE[1])

    # ---- effects: titan steam ----
    puffs = []
    if not armor:
        puffs += [(40, 40), (70, 46), (56, 62), (44, 90), (74, 92), (30, 70)]
    if charge:
        puffs += [(86, 30), (92, 50), (98, 70), (94, 96), (84, 104)]
    if slump:
        puffs += [(52, 50), (66, 60)]
    for i, (px_, py_) in enumerate(puffs):
        r = 4 + (i + f) % 3
        py_ = py_ - f * 3 - (2 if pose == 'idle' and f % 2 else 0)
        for k, (ddx, ddy) in enumerate(((0, 0), (-r * 0.7, r * 0.4), (r * 0.7, r * 0.3), (0, -r * 0.8))):
            c.fx(c.ell(px_ + ddx, py_ + ddy, r * (1 - k * 0.12), r * 0.8 * (1 - k * 0.12)), STEAM, 60)
        c.fx(c.ell(px_ - 1, py_ - 1, r * 0.5, r * 0.4), '#ffffff', 90)
    if slump:
        for i in range(3):
            a = f * 0.9 + i * 2.09
            sx, sy = hx + math.cos(a) * 15, hy - 14 + math.sin(a) * 3
            c.pixels(int(sx) - 1, int(sy) - 1, ['.#.', '###', '.#.'], {'#': '#ffe066'})
    return c.finish()


BOSSES = {
    'seaKing': sea_king,
    'majinBuu': majin_buu,
    'mewtwo': mewtwo,
    'nomu': nomu,
    'shukaku': shukaku,
    'noFace': no_face,
    'handDemon': hand_demon,
    'armoredTitan': armored_titan,
}

META = {
    # hit = [rx, ry, ox, oy] ellipse, weak = [[x, y], ...]; art pixels from the canvas centre
    'seaKing': {'hit': [64, 46, 4, 10], 'weak': [[-27, -26], [-4, 22]]},     # red eye, pale throat
    'shukaku': {'hit': [52, 54, 0, 2], 'weak': [[-12, -34], [-12, 24]]},     # forehead seal, belly whorl
    'majinBuu': {'hit': [44, 52, 0, 2], 'weak': [[3, -49], [0, -2]]},       # antenna, belly
    'mewtwo': {'hit': [36, 48, 2, 2], 'weak': [[-11, -28], [1, -5]]},       # head, chest
    'nomu': {'hit': [50, 54, 0, 2], 'weak': [[0, -40], [0, -22]]},          # exposed brain, beak
    'noFace': {'hit': [44, 50, 0, 4], 'weak': [[0, -34], [0, 16]]},          # mask, belly mouth
    'handDemon': {'hit': [52, 48, 0, 6], 'weak': [[-2, -24]]},              # the neck (only)
    'armoredTitan': {'hit': [36, 54, 0, 2], 'weak': [[6, -31]]},             # the nape (only)
}


ARMORED = {'armoredTitan'}


def frames_for(bid):
    fn = BOSSES[bid]
    out = {}
    for pose, n in (('idle', 4), ('wind', 2), ('stagger', 2)):
        out[pose] = [fn(pose, i) for i in range(n)]
    if bid in ARMORED:  # armour shattered: the idle loop with the plates gone
        out['broken'] = [fn('idle', i, armor=False) for i in range(4)]
    return out


def contact_sheet(all_frames, path, scale=3):
    pad = 6
    rows = []
    for bid, fr in all_frames.items():
        ims = [a.image() for pose in ('idle', 'wind', 'stagger', 'broken') for a in fr.get(pose, [])]
        rows.append((bid, ims))
    W = max(sum(im.width + pad for im in ims) + pad for _, ims in rows) + 64 + pad
    Hh = sum(max(im.height for im in ims) + pad * 2 for _, ims in rows)
    sheet = Image.new('RGBA', (W, Hh), (74, 96, 84, 255))
    chars = os.path.join(ROOT, 'themes', 'isekai-desk', 'sprites')
    ref = Image.open(os.path.join(chars, 'goku.png')).convert('RGBA')
    y = 0
    for bid, ims in rows:
        h = max(im.height for im in ims)
        x = pad
        sheet.alpha_composite(ref, (x, y + pad + h - 64))
        x += 64 + pad
        meta = META[bid]
        for k, im in enumerate(ims):
            sheet.alpha_composite(im, (x, y + pad + h - im.height))
            if k == 0:  # overlay hitbox and weak points on the first frame copy
                pass
            x += im.width + pad
        y += h + pad * 2
    sheet = sheet.resize((W * scale, Hh * scale), Image.NEAREST)
    # hit ellipse + weak points on the first idle frame of each row (drawn at scale)
    d = ImageDraw.Draw(sheet)
    y = 0
    for bid, ims in rows:
        h = max(im.height for im in ims)
        im = ims[0]
        ox, oy = pad + 64 + pad, y + pad + h - im.height
        cxp, cyp = (ox + im.width / 2) * scale, (oy + im.height / 2) * scale
        rx, ry, hx, hy = META[bid]['hit']
        d.ellipse([cxp + (hx - rx) * scale, cyp + (hy - ry) * scale, cxp + (hx + rx) * scale, cyp + (hy + ry) * scale],
                  outline=(255, 255, 0, 255), width=2)
        for wx, wy in META[bid]['weak']:
            px, py = cxp + wx * scale, cyp + wy * scale
            d.ellipse([px - 6, py - 6, px + 6, py + 6], outline=(255, 40, 40, 255), width=3)
        y += h + pad * 2
    sheet.save(path)


def main():
    global OUT
    if '--out' in sys.argv:  # write somewhere else (previews)
        OUT = sys.argv[sys.argv.index('--out') + 1]
    os.makedirs(OUT, exist_ok=True)
    only = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else list(BOSSES)
    allf = {}
    for bid in only:
        fr = frames_for(bid)
        allf[bid] = fr
        sizes = {(a.w, a.h) for p in fr.values() for a in p}
        assert len(sizes) == 1, f'{bid}: frames differ in size {sizes}'
        w, h = sizes.pop()
        assert w <= 150 and h <= 116, f'{bid}: canvas too big {w}x{h}'
        files = {}
        for pose, arts in fr.items():
            files[pose] = []
            for i, a in enumerate(arts):
                name = f'{bid}_{pose}{i}.png'
                a.image().save(os.path.join(OUT, name))
                files[pose].append(name)
        meta = {'size': [w, h], 'hit': META[bid]['hit'], 'weak': META[bid]['weak'], 'frames': files}
        with open(os.path.join(OUT, bid + '.json'), 'w') as fh:
            json.dump(meta, fh, indent=2)
            fh.write('\n')
        print(f'{bid:10s} {w}x{h}  ' + ' '.join(f'{p}:{len(v)}' for p, v in files.items()))
    if '--sheet' in sys.argv:
        contact_sheet(allf, sys.argv[sys.argv.index('--sheet') + 1])


if __name__ == '__main__':
    main()
