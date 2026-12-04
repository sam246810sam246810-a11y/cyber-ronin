#!/usr/bin/env python3
"""切第 7–9 區（沉沒神殿、機械鐘塔、妖精森林）的素材。

用法：python3 tools/slice_zones2.py <素材資料夾>
素材檔：bg-*.png、altar-*.png、loom-*.png、tiles.png（3x2）、foes.png（3x2）、bosses.png（3x1）、decs.png（3x3）、story-ch7..9.png
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_ui import SPR, UI, crop_alpha, fit_square, save, scaled, widest_run  # noqa: E402

Z = ["sunken", "clock", "fairy"]
BOSS = ["seaQueen", "clockLord", "fairyQueen"]


def cells(im, cols, rows):
    cw, ch = im.width / cols, im.height / rows
    for i in range(cols * rows):
        c, r = i % cols, i // cols
        yield i, crop_alpha(im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))))


def clean_alpha(im, cut=140):
    a = im.getchannel("A").point(lambda v: 0 if v < cut else v)
    im.putalpha(a)
    return im


def main(src):
    src = Path(src)
    for z in Z:
        bg = Image.open(src / f"bg-{z}.png").convert("RGB").resize((720, 1287), Image.LANCZOS).crop((0, 3, 720, 1283))
        bg.save(UI / f"bg-{z}.webp", "WEBP", quality=80)
        al = crop_alpha(Image.open(src / f"altar-{z}.png").convert("RGBA"))
        al = al.resize((640, round(al.height * 640 / al.width)), Image.LANCZOS)
        al.save(UI / f"altar-{z}.webp", "WEBP", quality=82)
        print("altar", z, al.size)
    for b in BOSS:
        lm = crop_alpha(Image.open(src / f"loom-{b}.png").convert("RGBA"))
        fit_square(lm, 640).save(UI / f"loom-{b}.webp", "WEBP", quality=82)
    for i in range(7, 10):
        Image.open(src / f"story-ch{i}.png").convert("RGB").resize((576, 1029), Image.LANCZOS).crop((0, 2, 576, 1026)).save(UI / f"story-ch{i}.webp", "WEBP", quality=80)
    tiles = Image.open(src / "tiles.png").convert("RGBA")
    for i, c in cells(tiles, 3, 2):
        save(scaled(widest_run(c), 144), SPR / f"{['floor-', 'open-'][i // 3]}{Z[i % 3]}.png")
    foes = Image.open(src / "foes.png").convert("RGBA")
    for i, c in cells(foes, 3, 2):
        save(fit_square(widest_run(c), 128), SPR / f"{['f-merfolk', 'f-gearBot', 'f-pixie', 'pearl', 'cog', 'fairyRing'][i]}.png")
    bosses = Image.open(src / "bosses.png").convert("RGBA")
    for i, c in cells(bosses, 3, 1):
        save(fit_square(widest_run(c), 256), SPR / f"boss-{BOSS[i]}.png")
    decs = clean_alpha(Image.open(src / "decs.png").convert("RGBA"))
    for i, c in cells(decs, 3, 3):
        fit_square(c, 180).save(UI / f"dec-{Z[i // 3]}-{i % 3}.webp", "WEBP", quality=82)
    print("ok")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
