#!/usr/bin/env python3
"""把角色待機 GIF 轉成遊戲用的動態 WebP（prototype/sprites/anim/）。

用法：python3 tools/make_anims.py <GIF 資料夾>
GIF 檔名要和靜態圖一樣，例如 hero-ronin.gif、fit-kitsune.gif。

處理：
1. 每一格跟第一格比對透明度，找最吻合的位移（±8px），把角色對齊，避免畫面抖動。
2. 用所有格子的聯集範圍裁切，再縮放置中到 160×160（和靜態圖一致）。
3. 存成循環播放的動態 WebP（保留半透明）。檔名 npc- 開頭的小鎮居民會貼齊底部。
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageSequence

OUT = Path(__file__).resolve().parent.parent / "prototype" / "sprites" / "anim"
SIZE = 160


def align(frames):
    ref = np.asarray(frames[0].getchannel("A")) > 40
    out = [frames[0]]
    for f in frames[1:]:
        a = np.asarray(f.getchannel("A")) > 40
        best, score = (0, 0), -1
        for dy in range(-8, 9):
            for dx in range(-8, 9):
                s = np.logical_and(np.roll(np.roll(a, dy, 0), dx, 1), ref).sum()
                if s > score:
                    best, score = (dx, dy), s
        g = Image.new("RGBA", f.size, (0, 0, 0, 0))
        g.alpha_composite(f, best)
        out.append(g)
    return out


def convert(src, dst, bottom=False):
    im = Image.open(src)
    dur = im.info.get("duration", 160)
    frames = align([f.convert("RGBA") for f in ImageSequence.Iterator(im)])
    box = None
    for f in frames:
        b = f.getchannel("A").point(lambda v: 255 if v > 24 else 0).getbbox()
        if b:
            box = b if box is None else (min(box[0], b[0]), min(box[1], b[1]), max(box[2], b[2]), max(box[3], b[3]))
    w, h = box[2] - box[0], box[3] - box[1]
    scale = SIZE / max(w, h)
    nw, nh = max(1, round(w * scale)), max(1, round(h * scale))
    res = []
    for f in frames:
        c = f.crop(box).resize((nw, nh), Image.LANCZOS)
        o = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        o.alpha_composite(c, ((SIZE - nw) // 2, SIZE - nh if bottom else (SIZE - nh) // 2))
        res.append(o)
    res[0].save(dst, save_all=True, append_images=res[1:], duration=dur, loop=0, quality=88, method=6)


def main(folder):
    OUT.mkdir(parents=True, exist_ok=True)
    for g in sorted(Path(folder).glob("*.gif")):
        convert(g, OUT / (g.stem + ".webp"), bottom=g.stem.startswith("npc-"))   # 居民貼齊底部，腳才會踩在地上
        print(g.stem, (OUT / (g.stem + ".webp")).stat().st_size)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
