#!/usr/bin/env python3
"""把透明背景的像素素材表切成單張 sprite，輸出到 prototype/sprites/。

用法：python3 tools/slice_sprites.py <素材表資料夾> [只切這些表，例如 t-enemies]
素材表檔名：t-icons.png（4x4）、t-enemies.png（4x2）、t-heroes.png（3x2）、t-floors.png（3x2）
"""
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from slice_ui import widest_run  # noqa: E402  去掉隔壁格子跑進來的碎片

SHEETS = {
    "t-icons": (4, 4, 128, ["treasure", "trap", "chain", "event", "clue", "stairs", "key", "sealed",
                            "fog", "coffin", "camera", "crystal", "exit", "pillar", "node", "myth"]),
    "t-enemies": (4, 2, 128, ["grunt", "thief", "bomber", "skeleton", "mimic", "drone", "tentacle", "gate"]),
    "t-heroes": (3, 2, None, ["hero-ronin", "hero-thief", "hero-gambler",
                              "boss-boneKing", "boss-mainframe", "boss-abyssLord"]),
    "n-gambler": (3, 1, None, [None, "hero-gambler", None]),   # 賭徒重畫成東方風格（取中間那張）
    "t-floors": (3, 2, None, ["floor-crypt", "floor-neon", "floor-abyss",
                              "open-crypt", "open-neon", "open-abyss"]),
}


def crop_alpha(cell, threshold=24):
    alpha = cell.getchannel("A").point(lambda v: 255 if v > threshold else 0)
    box = alpha.getbbox()
    return cell.crop(box) if box else None


def fit_square(img, size):
    w, h = img.size
    scale = size / max(w, h)
    img = img.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(img, ((size - img.width) // 2, (size - img.height) // 2))
    return out


def main(src, only=None):
    out_dir = Path(__file__).resolve().parent.parent / "prototype" / "sprites"
    out_dir.mkdir(parents=True, exist_ok=True)
    for sheet, (cols, rows, size, names) in SHEETS.items():
        if only and sheet not in only:
            continue
        im = Image.open(Path(src) / f"{sheet}.png").convert("RGBA")
        cw, ch = im.width / cols, im.height / rows
        for i, name in enumerate(names):
            if not name:
                continue
            c, r = i % cols, i // cols
            cell = im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
            sprite = crop_alpha(cell)
            if sprite is None:
                print("empty cell:", sheet, name)
                continue
            if sheet in ("t-enemies", "t-heroes"):
                sprite = widest_run(sprite)
            if sheet == "t-floors":
                # 素材是平頂六角形，盤面用尖頂六角形：轉 90 度，再拉成尖頂六角形的比例（寬 √3 : 高 2）
                sprite = sprite.rotate(90, expand=True)
                sprite = sprite.resize((140, round(140 * 2 / 3 ** .5)), Image.LANCZOS)
            elif name.startswith("boss-"):
                sprite = fit_square(sprite, 256)
            elif name.startswith("hero-"):
                sprite = fit_square(sprite, 160)
            else:
                sprite = fit_square(sprite, size)
            sprite.save(out_dir / f"{name}.png", optimize=True)
            print(f"{name}.png", sprite.size)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".", set(sys.argv[2:]) or None)
