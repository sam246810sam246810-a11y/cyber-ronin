#!/usr/bin/env python3
"""切第 7–20 區的素材（第 5 組只有 2 區：圖都是 2 欄）。

用法：python3 tools/slice_zones2.py <素材資料夾> [--set 2|3|4|5]
素材檔：bg-*.png、altar-*.png、loom-*.png、tiles.png（3x2）、foes.png（3x2）、bosses.png（3x1）、decs.png（3x3）、story-ch7..9.png
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_ui import SPR, UI, crop_alpha, fit_square, save, scaled, widest_run  # noqa: E402

# 第 7–9 區（預設）和第 10–12 區（--set 2）
SETS = {
    1: (["sunken", "clock", "fairy"], ["seaQueen", "clockLord", "fairyQueen"], ["f-merfolk", "f-gearBot", "f-pixie", "pearl", "cog", "fairyRing"], 7),
    2: (["void", "pyramid", "swamp"], ["starWeaver", "pharaoh", "hydra"], ["f-voidling", "f-mummy", "f-toad", "starShard", "scarab", "herb"], 10),
    3: (["maze", "canyon", "ghostship"], ["mirrorWitch", "stormLord", "ghostCaptain"], ["f-mirrorKnight", "f-stormImp", "f-pirateGhost", "prism", "stormRod", "shipLamp"], 13),
    4: (["mines", "castle", "lair"], ["crystalGolem", "vampireLord", "elderDragon"], ["f-crystalSpider", "f-vampireBat", "f-wyrmling", "oreCart", "holyWater", "dragonScale"], 16),
    5: (["dream", "heart"], ["nightmareLord", "dungeonHeart"], ["f-dreamEater", "f-echoKnight", "dreamcatcher", "heartShard"], 19),
}
Z, BOSS, ICONS, CH0 = SETS[1]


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
    for i in range(CH0, CH0 + len(Z) + (1 if len(Z) == 2 else 0)):   # 第 5 組多一張終章
        Image.open(src / f"story-ch{i}.png").convert("RGB").resize((576, 1029), Image.LANCZOS).crop((0, 2, 576, 1026)).save(UI / f"story-ch{i}.webp", "WEBP", quality=80)
    tiles = Image.open(src / "tiles.png").convert("RGBA")
    n = len(Z)
    for i, c in cells(tiles, n, 2):
        save(scaled(widest_run(c), 144), SPR / f"{['floor-', 'open-'][i // n]}{Z[i % n]}.png")
    foes = Image.open(src / "foes.png").convert("RGBA")
    for i, c in cells(foes, n, len(ICONS) // n):
        save(fit_square(widest_run(c), 128), SPR / f"{ICONS[i]}.png")
    bosses = Image.open(src / "bosses.png").convert("RGBA")
    for i, c in cells(bosses, n, 1):
        save(fit_square(widest_run(c), 256), SPR / f"boss-{BOSS[i]}.png")
    decs = clean_alpha(Image.open(src / "decs.png").convert("RGBA"))
    for i, c in cells(decs, 3, n):
        fit_square(c, 180).save(UI / f"dec-{Z[i // 3]}-{i % 3}.webp", "WEBP", quality=82)
    print("ok")


if __name__ == "__main__":
    args = sys.argv[1:]
    if "--set" in args:
        i = args.index("--set"); Z, BOSS, ICONS, CH0 = SETS[int(args[i + 1])]; del args[i:i + 2]
    main(args[0] if args else ".")
