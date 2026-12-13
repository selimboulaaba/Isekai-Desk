"""Generates the game's icon and logo ("Adventurer's Notebook" identity).

Run:  python tools/make_branding.py      (needs Pillow: pip install pillow)
Outputs:
  build/icon.png, src/assets/icon.png   256x256 mark (window, tray, menu)
  build/icon.ico                        16/24/32/48/64/128/256 (shortcuts, installer, taskbar)
  build/logo.png, src/assets/logo.png   mark + wordmark

The mark is an onigiri mascot (the game's food) sitting on an open indigo notebook (the
menu's world) with a cinnabar bookmark ribbon and a gold sparkle. It is drawn twice: a
32x32 master and a hand-tuned 16x16 version, so the taskbar and tray icons stay crisp
instead of being a blurred downscale. Colours are the UI tokens in src/ui/style.css.
"""
from PIL import Image, ImageDraw, ImageFilter
import math, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAME_NAME = "ISEKAI DESK"

def rgb(h):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

OUTLINE = rgb("#141a33")
RICE, RICE_SH, RICE_DEEP = rgb("#fafefb"), rgb("#d5e0da"), rgb("#a9bbb2")
NORI, NORI_HI = rgb("#1c2441"), rgb("#364493")
CHEEK = rgb("#f39bbb")
EYE_SHINE = rgb("#ffffff")
COVER, COVER_DEEP = rgb("#364493"), rgb("#1f2750")    # --act, --cover
PAGE, PAGE_LINE, PAGE_SH = rgb("#edf6f0"), rgb("#c7d7ce"), rgb("#ddeae1")
RIBBON, RIBBON_DEEP = rgb("#be4400"), rgb("#a93900")  # --stamp
STAR, STAR_CORE = rgb("#edb333"), rgb("#fff2b0")
# wordmark (shown on the indigo cover)
MOON, BUTTER, KEYLINE = rgb("#f0f8f1"), rgb("#f8e8ab"), rgb("#141a33")


def outline(img):
    """Ink keyline around every filled pixel (4-neighbour), like the game's sprites."""
    px = img.load()
    w, h = img.size
    add = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3]:
                continue
            if any(0 <= x + dx < w and 0 <= y + dy < h and px[x + dx, y + dy][3] and px[x + dx, y + dy] != OUTLINE
                   for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                add.append((x, y))
    for x, y in add:
        px[x, y] = OUTLINE


def onigiri(px, cx, top, base, half, nori_h, face):
    """Rounded-triangle rice ball: apex at `top`, flat base at `base`, half-width `half` at the base."""
    rows = base - top
    for y in range(top, base + 1):
        t = (y - top) / rows
        # widen fast near the apex, then straight sides; round the two bottom corners
        hw = half * min(1.0, 0.22 + t * 0.95) if t < 0.85 else half * (1 - (t - 0.85) * 0.55)
        for x in range(round(cx - hw), round(cx + hw) + 1):
            edge = (x - cx) / max(hw, 0.5)
            shade = RICE
            if edge > 0.55 or y >= base - 1:
                shade = RICE_SH
            if edge > 0.82 and y > top + rows * 0.5:
                shade = RICE_DEEP
            px[x, y] = shade
    # nori band across the bottom
    nw = round(half * 0.55)
    for y in range(base - nori_h + 1, base + 1):
        for x in range(round(cx - nw), round(cx + nw) + 1):
            if px[x, y][3]:
                px[x, y] = NORI_HI if (x == round(cx - nw) and y == base - nori_h + 1) else NORI
    face(px)


def notebook(px, x0, x1, page_top_center, rise, page_bottom, ribbon_x):
    """Open notebook seen from the front: sage pages dipping to the gutter, indigo cover below."""
    mid = (x0 + x1) / 2
    for x in range(x0, x1 + 1):
        d = abs(x - mid) / ((x1 - x0) / 2)
        top = page_top_center - round(d * rise)
        for y in range(top, page_bottom + 1):
            ruled = (y - top) % 2 == 1 and abs(x - mid) > 1.5 and x0 + 2 <= x <= x1 - 2
            px[x, y] = PAGE_LINE if ruled else PAGE
        if abs(x - mid) <= 1:
            for y in range(top, page_bottom + 1):
                px[x, y] = PAGE_SH
        px[x, page_bottom + 1] = COVER
        px[x, page_bottom + 2] = COVER_DEEP
    for y in range(page_bottom + 1, min(page_bottom + 5, len(range(32)))):
        pass
    return ribbon_x


def mark32() -> Image.Image:
    img = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    px = img.load()
    notebook(px, 1, 30, 26, 3, 27, 16)
    for y in range(28, 32):                        # bookmark ribbon, in front of the cover
        px[19, y] = RIBBON
        px[20, y] = RIBBON_DEEP
    px[19, 31] = (0, 0, 0, 0)

    def face(p):
        for ex in (12, 18):                       # tall oval eyes, shine on top: reads happy, never cross
            for dy in range(3):
                for dx in range(2):
                    p[ex + dx, 13 + dy] = OUTLINE
            p[ex, 13] = EYE_SHINE
            p[ex + 1, 13] = EYE_SHINE
        p[10, 17] = CHEEK; p[11, 17] = CHEEK
        p[20, 17] = CHEEK; p[21, 17] = CHEEK
        for x, y in ((14, 17), (15, 18), (16, 17), (17, 18)):  # small w smile
            p[x, y] = OUTLINE

    onigiri(px, 15.5, 4, 25, 10.4, 4, face)  # stands on the pages, in front of the book

    sx, sy = 27, 6                                 # gold sparkle
    for d in range(-3, 4):
        px[sx + d, sy] = STAR
        px[sx, sy + d] = STAR
    for dx, dy in ((1, 1), (-1, -1), (1, -1), (-1, 1)):
        px[sx + dx, sy + dy] = STAR
    px[sx, sy] = STAR_CORE
    px[4, 10] = STAR
    outline(img)
    return img


def mark16() -> Image.Image:
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = img.load()
    for x in range(1, 15):                         # notebook: page, cover
        px[x, 12] = PAGE
        px[x, 13] = COVER
        px[x, 14] = COVER_DEEP
    px[10, 15] = RIBBON

    def face(p):
        p[5, 7] = OUTLINE; p[5, 8] = OUTLINE
        p[9, 7] = OUTLINE; p[9, 8] = OUTLINE
        p[4, 9] = CHEEK; p[10, 9] = CHEEK

    onigiri(px, 7, 1, 12, 5.6, 2, face)
    for d in (-1, 0, 1):                           # sparkle
        px[13 + d, 2] = STAR
        px[13, 2 + d] = STAR
    outline(img)
    return img


FONT = {  # 5x7 pixel face
    "I": ["XXXXX", "..X..", "..X..", "..X..", "..X..", "..X..", "XXXXX"],
    "S": [".XXXX", "X....", "X....", ".XXX.", "....X", "....X", "XXXX."],
    "E": ["XXXXX", "X....", "X....", "XXXX.", "X....", "X....", "XXXXX"],
    "K": ["X...X", "X..X.", "X.X..", "XX...", "X.X..", "X..X.", "X...X"],
    "A": [".XXX.", "X...X", "X...X", "XXXXX", "X...X", "X...X", "X...X"],
    "D": ["XXXX.", "X...X", "X...X", "X...X", "X...X", "X...X", "XXXX."],
    " ": [".....", ".....", ".....", ".....", ".....", ".....", "....."],
}
SCALE = 4
PITCH = 6  # 5px glyph + 1px gap


def wordmark(text: str) -> Image.Image:
    """Pixel wordmark at 4x with an ink keyline: ISEKAI in moonlight, DESK in butter."""
    w = len(text) * PITCH - 1
    mask = Image.new("L", (w, 7), 0)
    d = ImageDraw.Draw(mask)
    for i, ch in enumerate(text):
        for y, row in enumerate(FONT.get(ch, FONT[" "])):
            for x, c in enumerate(row):
                if c == "X":
                    d.point((i * PITCH + x, y), fill=255)
    mask = mask.resize((w * SCALE, 7 * SCALE), Image.NEAREST)
    pad = 3
    out = Image.new("RGBA", (mask.width + pad * 2, mask.height + pad * 2), (0, 0, 0, 0))
    ring = mask.filter(ImageFilter.MaxFilter(5))
    out.paste(Image.new("RGBA", mask.size, KEYLINE), (pad, pad), ring)
    glyphs = Image.new("RGBA", mask.size, (0, 0, 0, 0))
    gp = glyphs.load()
    split = text.index(" ") + 1
    for i, ch in enumerate(text):
        color = BUTTER if i >= split else MOON
        for y, row in enumerate(FONT.get(ch, FONT[" "])):
            for x, c in enumerate(row):
                if c != "X":
                    continue
                for yy in range(y * SCALE, (y + 1) * SCALE):
                    for xx in range((i * PITCH + x) * SCALE, (i * PITCH + x + 1) * SCALE):
                        gp[xx, yy] = color
    out.alpha_composite(glyphs, (pad, pad))
    return out


def main():
    os.makedirs(os.path.join(ROOT, "build"), exist_ok=True)
    os.makedirs(os.path.join(ROOT, "src", "assets"), exist_ok=True)

    m32, m16 = mark32(), mark16()
    icon = m32.resize((256, 256), Image.NEAREST)
    icon.save(os.path.join(ROOT, "build", "icon.png"))
    icon.save(os.path.join(ROOT, "src", "assets", "icon.png"))
    # every ICO size is a whole-number scale of a hand-drawn master: 16 and 32 are drawn, the rest scale 32 up
    sizes = {16: m16, 32: m32, 48: m16.resize((48, 48), Image.NEAREST), 64: m32.resize((64, 64), Image.NEAREST),
             128: m32.resize((128, 128), Image.NEAREST), 256: icon}
    imgs = [sizes[s] for s in sorted(sizes)]
    imgs[-1].save(os.path.join(ROOT, "build", "icon.ico"), format="ICO",
                  sizes=[(s, s) for s in sorted(sizes)], append_images=imgs[:-1])

    text = wordmark(GAME_NAME)
    gap = 18
    logo = Image.new("RGBA", (112 + gap + text.width, 112), (0, 0, 0, 0))
    logo.alpha_composite(m32.resize((112, 112), Image.NEAREST).crop((0, 0, 112, 112)), (0, 0))
    logo.alpha_composite(text, (112 + gap, (logo.height - text.height) // 2 + 6))
    logo.save(os.path.join(ROOT, "build", "logo.png"))
    logo.save(os.path.join(ROOT, "src", "assets", "logo.png"))
    print("branding written", logo.size)


if __name__ == "__main__":
    main()
