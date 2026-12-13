"""Small on-model fixes to the character sprites.

The source renders the sprites came from are gone, so fixes are targeted pixel edits.
On first run the untouched PNGs are copied to tools/sprite_originals/; every run starts
from those copies, so this script is safe to re-run. Pixels with alpha 254 are skin
(kept as-is on variant recolours, see src/render/sprites.js).

Usage: python tools/fix_sprites.py
"""
import os
import shutil

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, 'themes', 'isekai-desk', 'sprites')
ORIG = os.path.join(ROOT, 'tools', 'sprite_originals')


def nezuko(im):
    # her bamboo muzzle is green, not tan; alpha 254 keeps it green on every skin
    for y in range(17, 21):
        for x in range(30, 46):
            r, g, b, a = im.getpixel((x, y))
            if (r, g, b) == (178, 146, 106):
                im.putpixel((x, y), (118, 168, 78, 254) if y == 18 else (96, 146, 62, 254))
            elif (r, g, b) == (98, 62, 57) and y in (18, 19) and x >= 32:
                im.putpixel((x, y), (46, 84, 40, 254))


def luffy(im):
    # the scar under his left eye, with one stitch
    for x in (39, 40, 41):
        im.putpixel((x, 25), (176, 70, 52, 254))
    im.putpixel((40, 24), (200, 96, 72, 254))


FIXES = {'nezuko': nezuko, 'luffy': luffy}


def main():
    os.makedirs(ORIG, exist_ok=True)
    for name, fix in FIXES.items():
        path = os.path.join(DIR, name + '.png')
        keep = os.path.join(ORIG, name + '.png')
        if not os.path.exists(keep):
            shutil.copyfile(path, keep)
        im = Image.open(keep).convert('RGBA')
        fix(im)
        im.save(path)
        print('fixed', name)


if __name__ == '__main__':
    main()
