#!/usr/bin/env python3
"""切角色、服裝、頭像、立繪和小鎮背景。

用法：python3 tools/slice_chars.py <素材資料夾>

素材檔（有哪個就切哪個）：
  chars-a.png  4x1：礦工、見習法師、獵人、忍者
  chars-b.png  4x1：聖騎士、鍊金術士、占星師、龍騎士
  chars-c.png  3x1：九尾狐巫女、時之魔女、櫻花劍姬
  fits-a.png   4x1：浪人、礦工、見習法師、盜賊 的替換服裝
  fits-b.png   4x1：賭徒、獵人、忍者、聖騎士 的替換服裝
  fits-c.png   3x1：鍊金術士、占星師、龍騎士 的替換服裝
  fits-d.png   3x1：九尾狐巫女、時之魔女、櫻花劍姬 的替換服裝
  faces-a.png  3x2：礦工、見習法師、獵人、忍者、聖騎士、鍊金術士 的驚訝頭像
  faces-b.png  3x2：占星師、龍騎士、九尾狐巫女、時之魔女、櫻花劍姬（最後一格空）
  icons-g.png  4x1：扭蛋幣、召喚水晶、衣架、星星
  slot.png     3x2：吃角子老虎機台、7、櫻桃、鈴鐺、骷髏、幸運草
  heroines.png 3x1：三位神話角色的大立繪
  town.png     小鎮背景（9:16）
"""
import sys
from pathlib import Path

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_ui import SPR, UI, crop_alpha, fit_square, save  # noqa: E402

SHEETS = {
    "chars-a": (4, 1, 160, ["hero-miner", "hero-apprentice", "hero-hunter", "hero-ninja"]),
    "chars-b": (4, 1, 160, ["hero-paladin", "hero-alchemist", "hero-astrologer", "hero-dragoon"]),
    "chars-c": (3, 1, 160, ["hero-kitsune", "hero-witch", "hero-sakura"]),
    "fits-a": (4, 1, 160, ["fit-ronin", "fit-miner", "fit-apprentice", "fit-thief"]),
    "fits-b": (4, 1, 160, ["fit-gambler", "fit-hunter", "fit-ninja", "fit-paladin"]),
    "fits-c": (3, 1, 160, ["fit-alchemist", "fit-astrologer", "fit-dragoon"]),
    "fits-d": (3, 1, 160, ["fit-kitsune", "fit-witch", "fit-sakura"]),
    "faces-a": (3, 2, 320, ["face-miner", "face-apprentice", "face-hunter", "face-ninja", "face-paladin", "face-alchemist"]),
    "faces-b": (3, 2, 320, ["face-astrologer", "face-dragoon", "face-kitsune", "face-witch", "face-sakura", None]),
    "icons-g": (4, 1, 96, ["ui-gem", "ui-summon", "ui-outfit", "ui-star"]),
    "slot": (3, 2, 96, ["ev-slot", "sym-7", "sym-cherry", "sym-bell", "sym-skull", "sym-clover"]),
}


def main(src):
    src = Path(src)
    for sheet, (cols, rows, size, names) in SHEETS.items():
        path = src / f"{sheet}.png"
        if not path.exists():
            print("skip", sheet)
            continue
        im = Image.open(path).convert("RGBA")
        cw, ch = im.width / cols, im.height / rows
        for i, name in enumerate(names):
            if not name:
                continue
            c, r = i % cols, i // cols
            cell = crop_alpha(im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))))
            if cell is None:
                print("empty", sheet, name)
                continue
            save(fit_square(cell, size), SPR / f"{name}.png")
    # 神話立繪：不透明背景，直接切三等份、縮成高 560
    h = src / "heroines.png"
    if h.exists():
        im = Image.open(h).convert("RGB")
        w3 = im.width // 3
        for i, n in enumerate(["kitsune", "witch", "sakura"]):
            part = im.crop((i * w3, 0, (i + 1) * w3, im.height))
            part = part.resize((round(part.width * 560 / part.height), 560), Image.LANCZOS)
            part.save(UI / f"splash-{n}.webp", "WEBP", quality=88)
    t = src / "town.png"
    if t.exists():
        Image.open(t).convert("RGB").save(UI / "town-bg.webp", "WEBP", quality=85)
    print("ok")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
