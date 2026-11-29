#!/usr/bin/env python3
"""切第 4–6 區（冰封洞窟、熔岩熔爐、天空遺跡）、天氣圖示和穿越時空頭像。

用法：python3 tools/slice_zones.py <素材資料夾>

需要的素材檔：
  z-tiles.png   3x2：冰、熔岩、大理石（上排蓋著、下排翻開）
  z-bosses.png  3x1：冰霜巨人、熔岩魔像、天空守護者
  z-foes.png    3x2：雪怪、熔岩史萊姆、鷹身女妖；冰封寶箱、熔岩噴口、風之羽毛
  w-icons.png   4x2：晴、雨、霧、雷雨；雪、熱浪、極光、流星雨
  faces.png     3x1：浪人、盜賊、賭徒的驚訝頭像（face-gambler.png 若存在會蓋過第三張）
  bg-frost.png / bg-lava.png / bg-sky.png  背景
"""
import sys
from pathlib import Path

from PIL import Image, ImageEnhance

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_ui import SPR, UI, crop_alpha, fit_square, save, scaled, widest_run  # noqa: E402

GRIDS = {
    "z-bosses": (3, 1, 256, ["boss-frostGiant", "boss-lavaGolem", "boss-skyGuardian"]),
    "z-foes": (3, 2, 128, ["yeti", "magma", "harpy", "iceChest", "vent", "feather"]),
    "w-icons": (4, 2, 96, ["w-clear", "w-rain", "w-mist", "w-storm", "w-snow", "w-heat", "w-aurora", "w-meteor"]),
    "faces": (3, 1, 320, ["face-ronin", "face-thief", "face-gambler"]),
}


def cells(im, cols, rows):
    cw, ch = im.width / cols, im.height / rows
    for i in range(cols * rows):
        c, r = i % cols, i // cols
        yield i, crop_alpha(im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))))


def main(src):
    src = Path(src)
    for sheet, (cols, rows, size, names) in GRIDS.items():
        im = Image.open(src / f"{sheet}.png").convert("RGBA")
        for i, cell in cells(im, cols, rows):
            if cell is None:
                print("empty", sheet, names[i])
                continue
            if sheet != "faces":
                cell = widest_run(cell)
            save(fit_square(cell, size), SPR / f"{names[i]}.png")
    one = src / "face-gambler.png"
    if one.exists():
        save(fit_square(crop_alpha(Image.open(one).convert("RGBA")), 320), SPR / "face-gambler.png")

    # 有厚度的六角格，和前三區一樣統一寬度 144
    im = Image.open(src / "z-tiles.png").convert("RGBA")
    for i, cell in cells(im, 3, 2):
        name = ["floor-frost", "floor-lava", "floor-sky", "open-frost", "open-lava", "open-sky"][i]
        save(scaled(widest_run(cell), 144), SPR / f"{name}.png")

    # 背景：縮一半，太亮的壓暗一點讓 UI 看得清楚
    for z, dim in [("frost", 1.0), ("lava", 1.0), ("sky", .55)]:
        bg = Image.open(src / f"bg-{z}.png").convert("RGB")
        bg = bg.resize((bg.width // 2, bg.height // 2), Image.LANCZOS)
        if dim < 1:
            bg = ImageEnhance.Brightness(bg).enhance(dim)
        bg.save(UI / f"bg-{z}.webp", "WEBP", quality=80)
    print("ok")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
