"""Hand-authored pixel-art bosses (set B) for the Isekai Desk theme.

    python tools/make_bosses_b.py            # writes themes/isekai-desk/bosses/<id>*.png + <id>.json
    python tools/make_bosses_b.py --sheet X  # also writes a 3x contact sheet to X

Bosses: tiamat and ramiel (noFace, handDemon and armoredTitan are drawn by
make_bosses_a.py; their old functions here are unused). The designs are
original creatures themed on each world (a split comet shard, a gluttonous
masked bathhouse spirit, a many-armed swamp demon, an armoured bronze
colossus, a rotating crystal sentinel) painted in the character-sprite style:
light from the upper left, hue-shifted ramps, 1px tinted dark outline.

Manifest coordinates (hit / weak) are art pixels from the canvas centre.
"""
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'themes', 'isekai-desk', 'bosses')
OL = '#120c22'


def rgb(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


# ---------- ramps (dark -> light) ----------
ICE = ['#16205a', '#223e9a', '#2e6ad0', '#4aa4ee', '#8ad8ff', '#d4f6ff', '#ffffff']
TRAIL = ['#ffffff', '#c8f0ff', '#9ad0ff', '#c0a0ff', '#e88ad8', '#ff8ac0', '#b05ac8', '#6a3aa0']
MOSS = ['#142028', '#1e3838', '#2c5446', '#46784e', '#6c9c58', '#a0c474']
CREAM = ['#6a5034', '#9c7c52', '#c8a876', '#e6cc9c', '#f8ecca']
RED = ['#3a0a1e', '#701428', '#a8202e', '#d4343a', '#ee5c4a', '#ff9a7a']
GOLD = ['#5a2e08', '#965a10', '#d09018', '#f4c430', '#ffe878', '#fffbd0']
MAW = ['#12040e', '#2a0a1c', '#4a1228']
TONGUE = ['#7a1e46', '#c03c74', '#ee6ca0', '#ffa4c8']
PLUM = ['#120c1c', '#241a30', '#3a2a48', '#56405e', '#765a7a', '#987a96']
CLAW = ['#3a3028', '#6e6050', '#a89a80', '#e0d4b8']
EMBER = ['#6a1c10', '#b8400e', '#f07a1a', '#ffc040', '#fff0a8']
BRONZE = ['#24160e', '#4a2e16', '#7a5022', '#a87a34', '#d2a650', '#f2d68a']
SINEW = ['#1a1218', '#2e2026', '#4a3236', '#664a48']
MUSCLE = ['#3a0a12', '#6e1420', '#a42a2c', '#d24a3a', '#f07a5a', '#ffb090']
CRYS = ['#0a1236', '#14296e', '#1e44a6', '#2e6cd6', '#58a2f0', '#9cd4ff', '#e2f6ff']
WHITE = ['#4e4c6e', '#8486a6', '#b8bcd2', '#dfe2ee', '#f6f7fb', '#ffffff']
STEAM = '#e8eef6'


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.a = np.zeros((h, w, 4), np.uint8)
        self.yy, self.xx = np.mgrid[0:h, 0:w]

    def ell(self, cx, cy, rx, ry):
        return ((self.xx + 0.5 - cx) / rx) ** 2 + ((self.yy + 0.5 - cy) / ry) ** 2 <= 1.0

    def poly(self, pts):
        m = Image.new('1', (self.w, self.h), 0)
        ImageDraw.Draw(m).polygon([(float(x), float(y)) for x, y in pts], fill=1, outline=1)
        return np.array(m, bool)

    def thick(self, pts, width):
        m = Image.new('1', (self.w, self.h), 0)
        d = ImageDraw.Draw(m)
        pts = [(float(x), float(y)) for x, y in pts]
        d.line(pts, fill=1, width=int(width), joint='curve')
        r = width / 2
        for x, y in pts:
            d.ellipse([x - r + 0.5, y - r + 0.5, x + r - 0.5, y + r - 0.5], fill=1)
        return np.array(m, bool)

    def box(self, x0, y0, x1, y1):
        return (self.xx >= x0) & (self.xx <= x1) & (self.yy >= y0) & (self.yy <= y1)

    def solid(self):
        return self.a[..., 3] > 0

    def fill(self, mask, col, alpha=255):
        self.a[mask] = (*rgb(col), alpha)

    def blend(self, mask, col, alpha):
        """Alpha-composite a colour over the existing pixels."""
        r, g, b = rgb(col)
        sa = alpha / 255.0
        da = self.a[..., 3] / 255.0
        oa = sa + da * (1 - sa)
        for i, c in enumerate((r, g, b)):
            v = np.where(oa > 0, (c * sa + self.a[..., i] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0)
            self.a[..., i] = np.where(mask, np.round(v), self.a[..., i])
        self.a[..., 3] = np.where(mask, np.round(oa * 255), self.a[..., 3])

    def set(self, x, y, col, alpha=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.a[y, x] = (*rgb(col), alpha)

    def line(self, x0, y0, x1, y1, col, alpha=255):
        n = int(max(abs(x1 - x0), abs(y1 - y0)))
        for i in range(n + 1):
            t = i / n if n else 0
            self.set(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, col, alpha)

    def shade(self, mask, ramp, value):
        idx = np.clip((value * len(ramp)).astype(int), 0, len(ramp) - 1)
        for i, c in enumerate(ramp):
            self.fill(mask & (idx == i), c)

    def light(self, cx, cy, rx, ry=None, lx=-0.55, ly=-0.7, lz=0.5, rim=0.25):
        ry = ry or rx
        nx = (self.xx + 0.5 - cx) / rx
        ny = (self.yy + 0.5 - cy) / ry
        nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0, 1))
        ln = math.sqrt(lx * lx + ly * ly + lz * lz)
        v = np.clip((nx * lx + ny * ly + nz * lz) / ln * 0.5 + 0.5, 0, 1)
        if rim:
            v = v + rim * np.clip((nx + ny) * 0.7 - 0.6, 0, 1) * (1 - nz)
        return np.clip(v, 0, 0.999)

    def outline(self, base=OL, tint=0.28):
        m = self.a[..., 3] >= 200
        h, w = m.shape
        pm = np.pad(m, 1)
        pc = np.pad(self.a[..., :3].astype(float), ((1, 1), (1, 1), (0, 0)))
        acc = np.zeros((h, w, 3))
        cnt = np.zeros((h, w))
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nm = pm[1 + dy:1 + dy + h, 1 + dx:1 + dx + w]
            acc += pc[1 + dy:1 + dy + h, 1 + dx:1 + dx + w] * nm[..., None]
            cnt += nm
        edge = (~m) & (cnt > 0)
        o = np.array(rgb(base), float)
        c = acc / np.maximum(cnt, 1)[..., None]
        col = np.round(o + (c - o) * tint)
        self.a[edge, :3] = col[edge]
        self.a[edge, 3] = 255
        return self

    def paste(self, other, dx=0, dy=0):
        src = np.zeros_like(self.a)
        sh, sw = other.a.shape[:2]
        ys0, xs0 = max(0, -dy), max(0, -dx)
        yd0, xd0 = max(0, dy), max(0, dx)
        hh = min(sh - ys0, self.h - yd0)
        ww = min(sw - xs0, self.w - xd0)
        if hh <= 0 or ww <= 0:
            return self
        src[yd0:yd0 + hh, xd0:xd0 + ww] = other.a[ys0:ys0 + hh, xs0:xs0 + ww]
        sa = src[..., 3:4] / 255.0
        da = self.a[..., 3:4] / 255.0
        oa = sa + da * (1 - sa)
        col = (src[..., :3] * sa + self.a[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6)
        self.a[..., :3] = np.round(col).astype(np.uint8)
        self.a[..., 3] = np.round(oa[..., 0] * 255).astype(np.uint8)
        return self

    def layer(self):
        return Canvas(self.w, self.h)

    def shear(self, k, pivot_y=None):
        """Shift each row horizontally by k * (pivot_y - y) (lean)."""
        pivot_y = self.h - 1 if pivot_y is None else pivot_y
        res = np.zeros_like(self.a)
        for y in range(self.h):
            s = int(round(k * (pivot_y - y)))
            if s > 0:
                res[y, s:] = self.a[y, :self.w - s]
            elif s < 0:
                res[y, :self.w + s] = self.a[y, -s:]
            else:
                res[y] = self.a[y]
        self.a = res
        return self

    def save(self, path):
        Image.fromarray(self.a, 'RGBA').save(path)


def stars(c, cx, cy, f, r=12, col='#ffe878'):
    """Dizzy stars orbiting a point (stagger)."""
    for k in range(3):
        ang = f * 1.1 + k * 2.094
        x = cx + math.cos(ang) * r
        y = cy + math.sin(ang) * r * 0.35
        for dx, dy in ((0, 0), (-1, 0), (1, 0), (0, -1), (0, 1)):
            c.set(x + dx, y + dy, col if (dx or dy) else '#ffffff')


def swirl_eye(c, x, y, col):
    for px, py in ((0, 0), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1), (0, -1), (1, -1), (2, -1), (2, 0)):
        c.set(x + px, y + py, col)


# =====================================================================
# Tiamat shard: a burning comet fragment, cyan-white head, pink-violet tail
# =====================================================================
def tiamat(f, pose):
    W, H = 120, 100
    c = Canvas(W, H)
    bob = [0, -1, -1, 0][f % 4] if pose == 'idle' else 0
    hx, hy = 34, 62 + bob
    if pose == 'stagger':
        hx += [-2, 2][f % 2]
    rng = np.random.default_rng(7 + f * 13 + (100 if pose != 'idle' else 0))

    # --- tail: head -> upper right, widening, pink-violet ---
    d = np.array([0.80, -0.60])
    px = c.xx + 0.5 - hx
    py = c.yy + 0.5 - hy
    t = px * d[0] + py * d[1]
    s = -px * d[1] + py * d[0]
    hw = 9 + t * 0.13
    inside = (t > 0) & (np.abs(s) < hw) & (t < 112)
    u = np.abs(s) / np.maximum(hw, 1)
    flick = 0.06 * np.sin(t * 0.35 + f * 1.7) + 0.05 * np.sin(s * 1.3 - f * 2.1)
    stagger_gap = (pose == 'stagger') & ((np.floor(t / 9) + f) % 3 == 0)
    tail = c.layer()
    # colour index along the tail, brighter in the middle streak
    ci = np.clip(t / 112 * 6.5 + u * 1.8 - (0.6 if pose == 'wind' else 0) + flick * 4, 0, len(TRAIL) - 1).astype(int)
    alpha = np.clip(1.0 - t / 118 - u * 0.55 + flick, 0, 1)
    if pose == 'stagger':
        alpha = alpha * 0.7
    lv = np.select([alpha > 0.62, alpha > 0.36, alpha > 0.14], [255, 170, 90], 0)
    for i, col in enumerate(TRAIL):
        m = inside & (ci == i) & (lv > 0) & ~stagger_gap
        for a in (90, 170, 255):
            tail.fill(m & (lv == a), col, a)
    # two thin split-off streaks (the fragment breaking away)
    for off, ph in ((-0.9, 0), (1.1, 2)):
        for k in range(10, 100):
            if (k + f * 3 + ph) % 11 < 2:
                continue
            x = hx + d[0] * k + (-d[1]) * (hw_k := (9 + k * 0.13) * off)
            y = hy + d[1] * k + d[0] * hw_k
            a = 210 if k < 50 else 140
            tail.set(x, y, TRAIL[min(7, 2 + k // 18)], a)
    c.paste(tail)

    # --- halo ---
    flare = 1.0 if pose != 'wind' else 1.35 + 0.1 * f
    for r, a, col in ((21 * flare, 60, '#4aa4ee'), (17 * flare, 110, '#8ad8ff'), (14 * flare, 170, '#c8f0ff')):
        if pose == 'stagger':
            a = a // 2
        c.blend(c.ell(hx, hy, r, r * 0.92), col, a)

    # --- rocky head ---
    head = c.layer()
    pts = []
    radii = [12, 11, 13, 10, 12, 11, 13, 10, 12, 11]
    for k, rr in enumerate(radii):
        ang = k / len(radii) * 2 * math.pi + 0.3
        pts.append((hx + math.cos(ang) * rr, hy + math.sin(ang) * rr * 0.92))
    m = head.poly(pts)
    v = head.light(hx, hy, 12, 11, lx=-0.7, ly=0.5, lz=0.6, rim=0)  # leading face (lower-left) burns
    v = v * 0.75 + 0.2
    if pose == 'wind':
        v = v + 0.25
    if pose == 'stagger':
        v = v - 0.25
    ramp = ICE
    head.shade(m, ramp, np.clip(v, 0, 0.999))
    # crater facets
    for (ox, oy, rr) in ((4, -4, 3), (-3, 4, 2), (6, 4, 2)):
        cm = head.ell(hx + ox, hy + oy, rr, rr) & m
        head.blend(cm, '#16205a', 120)
    head.outline('#0a1240', 0.35)
    c.paste(head)
    # white-hot core
    core = 3 if pose != 'wind' else 5 + f
    c.fill(c.ell(hx - 2, hy + 1, core, core), '#ffffff')
    c.blend(c.ell(hx - 2, hy + 1, core + 2, core + 2) & ~c.ell(hx - 2, hy + 1, core, core), '#ffd0f0', 170)

    # sparks / embers trailing
    for k in range(7 if pose == 'wind' else 4):
        a = rng.uniform(0, 1)
        x = hx + d[0] * (14 + a * 30) + rng.uniform(-8, 8)
        y = hy + d[1] * (14 + a * 30) + rng.uniform(-8, 8)
        c.set(x, y, '#ffffff' if k % 2 else '#ffa4e0')
    if pose == 'wind':  # flare rays
        for k in range(8):
            ang = k * math.pi / 4 + f * 0.2
            for r in range(16, 24 + 3 * f):
                if r % 3 != 0:
                    c.set(hx + math.cos(ang) * r, hy + math.sin(ang) * r, '#ffffff', 220)
    if pose == 'stagger':
        stars(c, hx, hy - 18, f * 2, 14)
    return c


# =====================================================================
# Glutton spirit (Aburaya): bloated moss-toad spirit, red lacquer mask,
# stitched gold-toothed belly mouth
# =====================================================================
def noFace(f, pose):
    W, H = 112, 112
    c = Canvas(W, H)
    br = [0, 1, 2, 1][f % 4] if pose == 'idle' else (3 if pose == 'wind' else 0)
    cx = 56 + ([-2, 2][f % 2] if pose == 'stagger' else 0)
    body = c.layer()
    # feet
    for fx in (34, 78):
        m = body.ell(fx, 106, 12, 6)
        body.shade(m, MOSS, body.light(fx, 104, 12, 6) * 0.8)
        for k in (-6, 0, 6):
            body.fill(body.box(fx + k - 1, 108, fx + k, 110), CREAM[2])
    # main body
    by = 64 - br // 2
    m = body.ell(cx, by, 44 + br // 2, 42 + br // 2)
    body.shade(m, MOSS, body.light(cx, by, 44, 42))
    # warts
    for (ox, oy) in ((-30, -14), (-34, 6), (30, -18), (34, 2), (-22, -30), (24, -30), (-38, 20), (36, 22)):
        body.fill(body.ell(cx + ox, by + oy, 2, 2), MOSS[4] if ox < 0 else MOSS[2])
        body.set(cx + ox - 1, by + oy - 1, MOSS[5])
    # belly
    bm = body.ell(cx, by + 12, 30, 27) & m
    body.shade(bm, CREAM, body.light(cx, by + 12, 30, 27, rim=0))
    for k in range(-2, 3):
        body.line(cx - 22, by + 4 + k * 7, cx - 26, by + 4 + k * 7, CREAM[1])
    # arms holding gold
    sway = [0, 1, 1, 0][f % 4]
    for side in (-1, 1):
        ax = cx + side * 42
        ay = by + 8 + (sway if side < 0 else -sway)
        if pose == 'wind':
            ay -= 10
        am = body.ell(ax, ay, 8, 11)
        body.shade(am, MOSS, body.light(ax, ay, 8, 11) * 0.9)
    body.outline('#0c1418', 0.3)
    c.paste(body)
    # gold nuggets in the left hand
    gx, gy = cx - 44, by + 16 + sway - (10 if pose == 'wind' else 0)
    for ox, oy in ((0, 0), (5, 2), (2, -4)):
        g = c.ell(gx + ox, gy + oy, 3, 3)
        c.shade(g, GOLD, c.light(gx + ox, gy + oy, 3, 3, rim=0))
    # belly mouth
    my = by + 16
    if pose == 'wind':
        op = 14 + f * 3
        mm = c.ell(cx, my, 24, op)
        c.shade(mm, MAW, 1 - c.light(cx, my - op, 24, op * 2, rim=0))
        c.fill(c.ell(cx + 2, my + op - 4, 13, 5) & mm, TONGUE[2])
        c.fill(c.ell(cx, my + op - 6, 10, 2) & mm, TONGUE[3])
        lip = c.ell(cx, my, 26, op + 2) & ~mm
        c.fill(lip, RED[2])
        for k in range(-20, 21, 5):  # gold teeth
            ty = my - op + 1 + int(abs(k) * op / 60)
            c.fill(c.poly([(cx + k - 2, ty - 1), (cx + k + 2, ty - 1), (cx + k, ty + 4)]), GOLD[4])
            by2 = my + op - 1 - int(abs(k) * op / 60)
            c.fill(c.poly([(cx + k - 2, by2 + 1), (cx + k + 2, by2 + 1), (cx + k, by2 - 4)]), GOLD[3])
        for k in range(3):  # drool
            dx = cx - 14 + k * 13
            for j in range(4 + (k + f) % 3):
                c.set(dx, my + op + 2 + j, '#b8e0f0', 200)
    else:
        sag = 2 if pose == 'stagger' else 0
        for k in range(-24, 25):
            yy = my + int(round((k / 24) ** 2 * -5)) + sag
            c.set(cx + k, yy, MAW[1])
            c.set(cx + k, yy + 1, MAW[0])
            if k % 6 == 0 and abs(k) < 22:  # stitches + gold tooth tips
                c.set(cx + k, yy - 1, CREAM[0])
                c.set(cx + k, yy + 2, CREAM[0])
            if k % 6 == 3 and abs(k) < 20:
                c.set(cx + k, yy + 2, GOLD[4])
    # --- mask (original design: red lacquer oval, gold rim, horns, gold brow bar) ---
    mk = c.layer()
    mx = cx + (3 if pose == 'stagger' else 0)
    myk = by - 26 + (2 if pose == 'wind' else 0)
    for side in (-1, 1):  # little horns
        hm = mk.poly([(mx + side * 7, myk - 12), (mx + side * 12, myk - 24), (mx + side * 13, myk - 10)])
        mk.shade(hm, CREAM, mk.light(mx + side * 10, myk - 16, 4, 8, rim=0))
    rim = mk.ell(mx, myk, 17, 19)
    mk.fill(rim, GOLD[2])
    mk.fill(rim & ~mk.ell(mx + 1, myk + 1, 17, 19), GOLD[1])
    mk.fill(rim & ~mk.ell(mx - 1, myk - 1, 17, 19), GOLD[4])
    face = mk.ell(mx, myk, 15, 17)
    mk.shade(face, RED, mk.light(mx, myk, 15, 17))
    mk.fill(mk.box(mx - 13, myk - 9, mx + 13, myk - 7) & face, GOLD[3])
    mk.fill(mk.box(mx - 13, myk - 9, mx + 13, myk - 9) & face, GOLD[4])
    mk.outline('#1a0610', 0.3)
    c.paste(mk)
    blink = pose == 'idle' and f == 3
    for side in (-1, 1):
        ex, ey = mx + side * 7, myk - 1
        if pose == 'stagger':
            c.fill(c.ell(ex, ey, 4, 4), '#1a0610')
            swirl_eye(c, ex, ey, GOLD[4])
        elif blink:
            c.line(ex - 4, ey, ex + 4, ey, '#1a0610')
            c.line(ex - 3, ey + 1, ex + 3, ey + 1, GOLD[3])
        else:
            c.fill(c.ell(ex, ey, 4.5, 3.2), '#1a0610')
            c.fill(c.ell(ex, ey, 2, 1.6), GOLD[4] if pose != 'wind' else '#ffffff')
            c.set(ex - 1, ey - 1, '#ffffff')
    # small fanged mouth on the mask
    c.line(mx - 5, myk + 9, mx + 5, myk + 9, '#1a0610')
    c.set(mx - 3, myk + 10, CREAM[4])
    c.set(mx + 3, myk + 10, CREAM[4])
    # cheek marks
    for side in (-1, 1):
        c.line(mx + side * 10, myk + 4, mx + side * 12, myk + 6, GOLD[3])
    if pose == 'stagger':
        stars(c, mx, myk - 26, f * 2, 16)
        for k in range(3):
            c.fill(c.ell(cx - 30 + k * 26, 96 + (k + f) % 2 * 3, 2, 2), GOLD[4])
    return c


# =====================================================================
# Swamp demon (Fujikasane): hunched plum-grey demon, many root-like arms,
# one horn, three eyes, glowing cracked neck (weak point)
# =====================================================================
def handDemon(f, pose):
    W, H = 140, 110
    c = Canvas(W, H)
    br = [0, 1, 1, 0][f % 4] if pose == 'idle' else 0
    cx = 70 + ([-2, 2][f % 2] if pose == 'stagger' else 0)
    tor_y = 70 + br

    # arms: (shoulder offset, elbow, hand) per arm, pose-dependent
    def arms():
        out = []
        spec = [(-1, -14, 0.0), (1, -14, 0.0), (-1, -4, 0.6), (1, -4, 0.6), (-1, 6, 1.2), (1, 6, 1.2), (-1, -22, 1.8), (1, -22, 1.8)]
        for side, sy, ph in spec:
            sw = math.sin(f * math.pi / 2 + ph) * 2
            sx0, sy0 = cx + side * 18, tor_y + sy
            if pose == 'wind':
                reach = 1 + f * 0.15
                ex, ey = cx + side * 40 * reach, sy0 - 22 - abs(sy)
                hx, hy = cx + side * 58 * reach, sy0 - 34 + sy * 0.4
            elif pose == 'stagger':
                ex, ey = cx + side * 34, sy0 + 10
                hx, hy = cx + side * 44, min(104, sy0 + 30)
            else:
                ex, ey = cx + side * (38 + abs(sy) * 0.3), sy0 - 8 + sy * 0.5 + sw
                hx, hy = cx + side * (52 + abs(sy) * 0.4), sy0 + 14 + sy * 0.6 - sw
            out.append((side, (sx0, sy0), (ex, ey), (hx, hy)))
        return out

    al = arms()
    # back arms (darker) first
    back = c.layer()
    for i, (side, s, e, h) in enumerate(al):
        if i % 2 == 0 and i >= 4 or i >= 6:
            pass
        ramp = PLUM[:4] if i >= 4 else PLUM[1:]
        m = back.thick([s, e, h], 5 if i < 4 else 4)
        back.shade(m, ramp, back.light(cx - 10, tor_y - 20, 70, 50, rim=0))
        # claw hand: palm + 3 fingers
        hx, hy = h
        back.fill(back.ell(hx, hy, 4, 4), ramp[-2])
        dx, dy = (h[0] - e[0]), (h[1] - e[1])
        n = math.hypot(dx, dy) or 1
        dx, dy = dx / n, dy / n
        spread = 0.9 if pose == 'wind' else 0.5
        for k in (-1, 0, 1):
            a = math.atan2(dy, dx) + k * spread
            fx, fy = hx + math.cos(a) * 7, hy + math.sin(a) * 7
            back.fill(back.thick([(hx, hy), (fx, fy)], 2), ramp[-1])
            back.set(fx + math.cos(a), fy + math.sin(a), CLAW[3])
    back.outline('#0a0610', 0.25)
    c.paste(back)

    body = c.layer()
    # legs
    for side in (-1, 1):
        lm = body.thick([(cx + side * 12, tor_y + 18), (cx + side * 20, tor_y + 28), (cx + side * 16, 104)], 11)
        body.shade(lm, PLUM, body.light(cx + side * 16, 92, 10, 18) * 0.85)
        body.fill(body.ell(cx + side * 18, 106, 9, 4), PLUM[3])
        for k in (-5, 0, 5):
            body.set(cx + side * 18 + k, 109, CLAW[2])
            body.set(cx + side * 18 + k, 108, CLAW[1])
    # torso (hunched)
    tm = body.ell(cx, tor_y, 26, 28)
    body.shade(tm, PLUM, body.light(cx, tor_y, 26, 28))
    # ribs
    for k in range(4):
        y = tor_y - 4 + k * 5
        body.line(cx - 14 + k, y, cx - 6, y + 2, PLUM[1])
        body.line(cx + 6, y + 2, cx + 14 - k, y, PLUM[1])
    # neck
    nm = body.box(cx - 8, tor_y - 32, cx + 8, tor_y - 22)
    body.shade(nm, PLUM, body.light(cx, tor_y - 27, 9, 6) * 0.8)
    # head
    hy = tor_y - 42 + (3 if pose == 'wind' else 0) + (2 if pose == 'stagger' else 0)
    hxh = cx + (2 if pose == 'stagger' else 0)
    hm = body.ell(hxh, hy, 17, 15)
    body.shade(hm, PLUM, body.light(hxh, hy, 17, 15))
    # jaw
    jm = body.ell(hxh, hy + 9, 12, 7)
    body.shade(jm, PLUM, body.light(hxh, hy + 9, 12, 7) * 0.9)
    # single curved horn
    horn = body.poly([(hxh - 4, hy - 12), (hxh + 4, hy - 12), (hxh + 9, hy - 30), (hxh + 6, hy - 29)])
    body.shade(horn, CLAW, body.light(hxh + 4, hy - 20, 5, 10, rim=0))
    # shoulder humps
    for side in (-1, 1):
        sm = body.ell(cx + side * 17, tor_y - 18, 10, 8)
        body.shade(sm, PLUM, body.light(cx + side * 17, tor_y - 18, 10, 8))
    body.outline('#0a0610', 0.3)
    c.paste(body)

    # face details
    for ex, ey, r in ((hxh - 8, hy - 2, 3), (hxh + 8, hy - 2, 3), (hxh, hy - 8, 2.5)):
        if pose == 'stagger':
            swirl_eye(c, ex, ey, '#ffe060')
        elif pose == 'idle' and f == 2:
            c.line(ex - r, ey, ex + r, ey, '#0a0610')
        else:
            c.fill(c.ell(ex, ey, r + 0.5, r), '#ffe060')
            c.fill(c.ell(ex, ey, 1, r), '#c01020')
            c.set(ex - 1, ey - 1, '#ffffff')
    mouth_y = hy + 9
    gape = 3 if pose == 'wind' else 1
    c.fill(c.ell(hxh, mouth_y, 9, gape), '#1a0610')
    for k in (-6, -2, 2, 6):
        c.set(hxh + k, mouth_y - gape, CLAW[3])
        c.set(hxh + k, mouth_y - gape + 1, CLAW[3])
    # glowing cracked collar on the neck (weak point)
    ny = tor_y - 27
    glow = EMBER[3] if pose != 'stagger' else EMBER[2]
    c.line(cx - 8, ny, cx + 8, ny, EMBER[1])
    for x, y in ((cx - 6, ny - 1), (cx - 3, ny + 1), (cx, ny), (cx + 3, ny - 1), (cx + 6, ny + 1), (cx - 1, ny - 2), (cx + 1, ny + 2)):
        c.set(x, y, glow)
    c.set(cx, ny, '#fff0a8')
    if pose == 'stagger':
        stars(c, hxh, hy - 22, f * 2, 18)
    return c


# =====================================================================
# Bronze colossus (Shiganshina): armoured giant, crested helm, nape seam
# =====================================================================
def armoredTitan(f, pose, armor=True):
    W, H = 112, 116
    c = Canvas(W, H)
    br = [0, 1, 1, 0][f % 4] if pose == 'idle' else 0
    cx = 56
    rng = np.random.default_rng(31 + f)
    body = c.layer()
    plate = BRONZE
    # legs
    for side in (-1, 1):
        lx = cx + side * 13
        lm = body.box(lx - 8, 82, lx + 8, 113)
        body.shade(lm, SINEW, body.light(lx, 96, 10, 18) * 0.9 + 0.1)
        gm = body.poly([(lx - 9, 90), (lx + 9, 90), (lx + 8, 113), (lx - 8, 113)])  # greave
        if armor:
            body.shade(gm, plate, body.light(lx - 2, 98, 10, 16))
            body.fill(body.box(lx - 9, 90, lx + 9, 91), plate[5])
        km = body.ell(lx, 86, 7, 5)  # knee cop
        body.shade(km, plate, body.light(lx, 86, 7, 5))
        body.fill(body.box(lx - 10, 112, lx + 10, 115), plate[2])  # sabatons
        body.fill(body.box(lx - 10, 112, lx + 10, 112), plate[4])
    # hips / faulds
    hm = body.poly([(cx - 22, 70 + br), (cx + 22, 70 + br), (cx + 24, 84), (cx - 24, 84)])
    body.shade(hm, SINEW, body.light(cx, 76, 24, 10) * 0.8 + 0.1)
    for k in range(-2, 2):
        fm = body.poly([(cx + k * 11 + 1, 72 + br), (cx + k * 11 + 11, 72 + br), (cx + k * 11 + 10, 84), (cx + k * 11 + 2, 84)])
        body.shade(fm, plate, body.light(cx - 8, 74, 26, 14))
    # torso
    ty = 52 + br
    tm = body.poly([(cx - 26, ty - 20), (cx + 26, ty - 20), (cx + 20, ty + 20), (cx - 20, ty + 20)])
    body.shade(tm, SINEW, body.light(cx, ty, 26, 22) * 0.8 + 0.15)
    if armor:
        # chest plates (pectoral) + abdominal bands
        for side in (-1, 1):
            pm = body.poly([(cx + side * 2, ty - 18), (cx + side * 24, ty - 18), (cx + side * 20, ty - 2), (cx + side * 2, ty)])
            body.shade(pm, plate, body.light(cx + side * 12 - 4, ty - 12, 16, 12))
        for k in range(3):
            y0 = ty + 3 + k * 6
            am = body.box(cx - 15 + k, y0, cx + 15 - k, y0 + 4)
            body.shade(am, plate, body.light(cx - 4, y0 + 2, 18, 6))
            body.fill(body.box(cx - 15 + k, y0, cx + 15 - k, y0), plate[5])
        body.line(cx, ty - 18, cx, ty, plate[1])
    else:
        # exposed muscle with fibre striations
        mm = body.poly([(cx - 24, ty - 19), (cx + 24, ty - 19), (cx + 19, ty + 19), (cx - 19, ty + 19)])
        body.shade(mm, MUSCLE, body.light(cx - 4, ty - 4, 26, 22))
        for k in range(-20, 21, 4):
            body.line(cx + k, ty - 16, cx + k * 0.8, ty + 16, MUSCLE[1])
        body.line(cx, ty - 18, cx, ty + 18, MUSCLE[0])
        # surviving plate fragments, cracked
        for side in (-1, 1):
            pm = body.poly([(cx + side * 12, ty - 18), (cx + side * 24, ty - 18), (cx + side * 21, ty - 6), (cx + side * 13, ty - 10)])
            body.shade(pm, plate, body.light(cx + side * 18, ty - 14, 10, 8))
        body.fill(body.box(cx - 13, ty + 14, cx - 4, ty + 17), plate[3])
        body.fill(body.box(cx + 6, ty + 8, cx + 13, ty + 11), plate[2])
    # arms
    for side in (-1, 1):
        ax = cx + side * 32
        am = body.thick([(ax, ty - 14), (ax + side * 3, ty + 6), (ax + side * 2, ty + 24)], 11)
        body.shade(am, SINEW, body.light(ax, ty + 4, 8, 22) * 0.85 + 0.1)
        if armor:
            bm = body.poly([(ax - 6, ty + 6), (ax + 6, ty + 6), (ax + 6 + side, ty + 22), (ax - 6 + side, ty + 22)])
            body.shade(bm, plate, body.light(ax - 2, ty + 12, 8, 10))  # vambrace
        fm = body.ell(ax + side * 2, ty + 28, 7, 6)  # gauntlet fist
        body.shade(fm, plate, body.light(ax + side * 2, ty + 28, 7, 6))
        # pauldron
        pm = body.ell(ax - side * 1, ty - 16, 13, 10)
        body.shade(pm, plate, body.light(ax - side, ty - 16, 13, 10))
        body.fill(body.ell(ax - side, ty - 12, 13, 2) & pm, plate[1])
        if not armor:  # chunk missing from the pauldron
            body.fill(body.ell(ax + side * 6, ty - 18, 6, 5) & pm, MUSCLE[2])
            body.fill(body.ell(ax + side * 7, ty - 17, 3, 2) & pm, MUSCLE[3])
    # neck
    body.shade(body.box(cx - 8, ty - 30, cx + 8, ty - 19), SINEW, body.light(cx, ty - 24, 9, 6) * 0.8 + 0.1)
    # helmet with fin crest and T visor
    hy = ty - 38
    crest = body.poly([(cx - 3, hy - 14), (cx + 3, hy - 14), (cx + 6, hy - 26), (cx - 10, hy - 22)])
    body.shade(crest, plate, body.light(cx - 2, hy - 20, 7, 6))
    hm = body.ell(cx, hy, 13, 15)
    body.shade(hm, plate, body.light(cx, hy, 13, 15))
    cheek = body.poly([(cx - 13, hy), (cx + 13, hy), (cx + 9, hy + 15), (cx - 9, hy + 15)])
    body.shade(cheek, plate, body.light(cx, hy + 4, 13, 12))
    if not armor:  # broken helm: half the faceplate gone
        body.fill(body.ell(cx + 8, hy + 4, 7, 9) & (hm | cheek), MUSCLE[2])
        body.fill(body.ell(cx + 8, hy + 2, 3, 3), MUSCLE[4])
    body.outline('#160c08', 0.3)
    c.paste(body)
    # visor slit (T)
    c.fill(c.box(cx - 10, hy - 3, cx + 10, hy), '#1a0c06')
    c.fill(c.box(cx - 2, hy, cx + 2, hy + 10), '#1a0c06')
    eye = '#ffb030' if pose != 'stagger' else '#8a5a20'
    if not (pose == 'idle' and f == 3):
        for side in (-1, 1):
            c.fill(c.box(cx + side * 6 - 1, hy - 2, cx + side * 6 + 1, hy - 1), eye)
    # crack lines on broken armour
    if not armor:
        for _ in range(9):
            x, y = rng.integers(20, 92), rng.integers(20, 110)
            if c.a[y, x, 3] and tuple(c.a[y, x, :3]) in [rgb(p) for p in plate]:
                for k in range(5):
                    c.set(x, y, '#160c08')
                    x += rng.integers(-1, 2)
                    y += 1
        # shards on the ground
        for k, sx in enumerate((14, 26, 88, 98)):
            c.fill(c.poly([(sx, 115), (sx + 5, 115), (sx + 2 + k % 2, 111)]), plate[3 + k % 2])
    # glowing nape seam (back of the neck, peeking right of the helmet)
    nx, ny = cx + 12, ty - 26
    c.fill(c.box(nx, ny - 1, nx + 3, ny + 1), '#160c08')
    c.fill(c.box(nx + 1, ny, nx + 2, ny), '#ffe080' if pose != 'stagger' else '#c08030')

    # steam
    if pose == 'wind' or not armor:
        n = 6 if pose == 'wind' else 3
        for k in range(n):
            sx = 20 + (k * 17 + f * 7) % 72
            sy = 20 + (k * 23 + f * 11) % 50
            r = 3 + (k + f) % 3
            c.blend(c.ell(sx, sy, r, r * 0.8), STEAM, 120 if pose == 'wind' else 80)
    if pose == 'wind':
        c.shear(0.18 + 0.04 * f)
    if pose == 'stagger':
        c.shear([-0.08, 0.08][f % 2])
        stars(c, 56 + [-4, 4][f % 2], 2 + 6, f * 2, 14)
    return c


# =====================================================================
# Crystal sentinel (Tokyo-3): rotating hexagonal bipyramid with a ring
# =====================================================================
def ramiel(f, pose):
    W, H = 108, 108
    c = Canvas(W, H)
    cx, cy = 54, 48 + ([0, -1, -1, 0][f % 4] if pose == 'idle' else 0)
    R, top, bot = 30, 40, 44
    rot = math.radians(15 * (f % 4)) + (0.25 if pose == 'stagger' else 0)
    tilt = 0.12 if pose == 'stagger' else 0.0
    light = np.array([-0.55, -0.6, 0.58])
    light /= np.linalg.norm(light)

    def proj(p):
        x, y, z = p
        # tilt around z (screen) axis
        xt = x * math.cos(tilt) - y * math.sin(tilt)
        yt = x * math.sin(tilt) + y * math.cos(tilt)
        return (cx + xt, cy + yt), z

    eq = [np.array([R * math.cos(rot + k * math.pi / 3), 0.0, R * math.sin(rot + k * math.pi / 3) * 0.55]) for k in range(6)]
    apT, apB = np.array([0.0, -top, 0.0]), np.array([0.0, bot, 0.0])
    gem = c.layer()
    faces = []
    for k in range(6):
        a, b = eq[k], eq[(k + 1) % 6]
        for ap, sgn in ((apT, -1), (apB, 1)):
            n = np.cross(b - a, ap - a) * (-sgn)
            n = n / (np.linalg.norm(n) or 1)
            if n[2] <= 0.0:
                faces.append((n, (a, b, ap), False))
            else:
                faces.append((n, (a, b, ap), True))
    ramp = CRYS
    for n, tri, front in faces:
        if front:
            continue
        pts = [proj(p)[0] for p in tri]
        m = gem.poly(pts)
        d = float(-(n[0] * light[0] + n[1] * light[1] - abs(n[2]) * light[2]))
        v = np.clip(d * 0.5 + 0.5 + (0.25 if pose == 'wind' else 0) - (0.22 if pose == 'stagger' else 0), 0, 0.999)
        idx = int(v * len(ramp))
        gem.fill(m, ramp[min(idx, len(ramp) - 1)])
        # subtle gradient: top of each face slightly lighter
        gem.blend(m & (gem.yy < cy - top * 0.55), ramp[min(idx + 1, len(ramp) - 1)], 255)
    # edges highlight
    for n, tri, front in faces:
        if front:
            continue
        p = [proj(q)[0] for q in tri]
        gem.line(*p[0], *p[2], CRYS[5] if p[0][0] < cx else CRYS[3])
    eqp = [proj(p)[0] for p in eq]
    for k in range(6):
        if eq[k][2] <= 0 or eq[(k + 1) % 6][2] <= 0:
            gem.line(*eqp[k], *eqp[(k + 1) % 6], CRYS[4])
    gem.outline('#060a24', 0.35)

    # ring behind / in front
    ringb, ringf = c.layer(), c.layer()
    rr = 46
    for i in range(160):
        ang = i / 160 * 2 * math.pi + rot * 0.5
        x, y = cx + math.cos(ang) * rr, cy + 6 + math.sin(ang) * 7
        tgt = ringf if math.sin(ang) > 0 else ringb
        if (i // 4) % 4 == 3:
            continue
        tgt.set(x, y, '#9cd4ff' if math.sin(ang) > 0 else '#2e6cd6', 230)
    c.paste(ringb)
    c.paste(gem)
    c.paste(ringf)

    if pose == 'wind':
        core = 5 + f * 3
        for r, a, col in ((core + 8, 90, '#9cd4ff'), (core + 4, 170, '#e2f6ff')):
            c.blend(c.ell(cx, cy, r, r), col, a)
        c.fill(c.ell(cx, cy, core, core), '#ffffff')
        # glowing fissures from the core
        for k in range(6):
            ang = k * math.pi / 3 + 0.4
            for r in range(core, core + 14 + f * 5):
                c.set(cx + math.cos(ang) * r, cy + math.sin(ang) * r * 1.3, '#ffffff', 230)
        # charging specks converging
        for k in range(10):
            ang = k * 0.63 + f
            r = 40 - f * 8 - (k % 3) * 4
            c.set(cx + math.cos(ang) * r, cy + math.sin(ang) * r, '#e2f6ff')
    else:
        c.fill(c.ell(cx, cy, 2.5, 2.5), '#9cd4ff' if pose == 'idle' else '#2e6cd6')
        c.set(cx, cy, '#ffffff')
    if pose == 'stagger':
        stars(c, cx, cy - top - 6, f * 2, 16)
    return c


BOSSES = {
    # id: (fn, size, hit, weak)
    'tiamat': (tiamat, (120, 100), [28, 24, -22, 10], [[-28, 13]]),
    'ramiel': (ramiel, (108, 108), [32, 44, 0, -4], [[0, -6]]),
}


def main():
    os.makedirs(OUT, exist_ok=True)
    sheet_path = None
    if '--sheet' in sys.argv:
        sheet_path = sys.argv[sys.argv.index('--sheet') + 1]
    rows = []
    for bid, (fn, size, hit, weak) in BOSSES.items():
        frames = {}
        imgs = []
        poses = [('idle', 4), ('wind', 2), ('stagger', 2)]
        if bid == 'armoredTitan':
            poses.append(('broken', 4))
        for pose, n in poses:
            names = []
            for i in range(n):
                if pose == 'broken':
                    cv = fn(i, 'idle', armor=False)
                else:
                    cv = fn(i, pose)
                assert (cv.w, cv.h) == size
                name = f'{bid}_{pose}{i}.png'
                cv.save(os.path.join(OUT, name))
                names.append(name)
                imgs.append(Image.fromarray(cv.a, 'RGBA'))
            frames[pose] = names
        meta = {'size': list(size), 'hit': hit, 'weak': weak, 'frames': frames}
        with open(os.path.join(OUT, f'{bid}.json'), 'w') as fh:
            json.dump(meta, fh, indent=2)
        rows.append(imgs)
        print(bid, size, {k: len(v) for k, v in frames.items()})
    if sheet_path:
        s = 3
        cw, ch = 150, 120
        cols = max(len(r) for r in rows)
        sheet = Image.new('RGBA', (cols * cw * s, len(rows) * ch * s), (60, 64, 84, 255))
        for j, r in enumerate(rows):
            for i, im in enumerate(r):
                big = im.resize((im.width * s, im.height * s), Image.NEAREST)
                sheet.alpha_composite(big, (i * cw * s, j * ch * s))
        sheet.save(sheet_path)


if __name__ == '__main__':
    main()
