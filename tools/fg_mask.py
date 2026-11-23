"""
場景前景遮擋圖：從手繪場景圖裡把「站著的擺設」（櫃子、桌子、雕像…）的像素摳出來，
地板的部分變透明。遊戲裡角色走到擺設後面時，蓋在角色上面的只有擺設本身，不會連地板一起蓋。

用法：python3 tools/fg_mask.py dist/scenes.json public/art [scene_key ...]
  scenes.json：src/data/scenes.ts 的 SCENES 陣列（esbuild 轉出來）
輸出：public/art/<key>_mask.png（半解析度灰階遮罩：白＝擺設，黑＝地板）
"""
import json
import sys

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage
from sklearn.cluster import MiniBatchKMeans

LIFT = 260  # 擺設往上最多畫多高（跟遊戲裡的切片高度一樣或更大）


def rect_px(r, W, H):
    return int(r[0] * W), int(r[1] * H), int(r[2] * W), int(r[3] * H)


def build(scene, art_dir):
    im = Image.open(f"{art_dir}/{scene['key']}.jpg").convert("RGB")
    W, H = im.size
    a = np.asarray(im).astype(np.float32)
    # 平滑後的顏色比較不受地磚縫、雜點影響
    blur = np.asarray(im.filter(ImageFilter.GaussianBlur(2))).astype(np.float32)

    fx0, fy0, fx1, fy1 = rect_px(scene["floor"], W, H)
    blocks = [rect_px(b["r"], W, H) for b in scene["blocks"] if b.get("shots") and b.get("kind") != "crates"]
    all_blocks = [rect_px(b["r"], W, H) for b in scene["blocks"]]

    # 地板樣本：地板範圍裡、不在任何擋路物或其上方的地方
    floor_ok = np.zeros((H, W), bool)
    floor_ok[fy0:fy1, fx0:fx1] = True
    for x0, y0, x1, y1 in all_blocks:
        floor_ok[max(0, y0 - LIFT):y1 + 10, max(0, x0 - 10):x1 + 10] = False
    for g in scene.get("grass", []):
        x0, y0, x1, y1 = rect_px(g, W, H)
        floor_ok[y0:y1, x0:x1] = False
    samples = blur[floor_ok]
    rng = np.random.default_rng(0)
    samples = samples[rng.choice(len(samples), min(40000, len(samples)), replace=False)]
    km = MiniBatchKMeans(n_clusters=40, random_state=0, n_init=3).fit(samples)
    C = km.cluster_centers_
    d_s = np.sqrt(((samples[:, None, :] - C[None]) ** 2).sum(-1)).min(1)
    thr = np.percentile(d_s, 97) * 1.25

    mask_all = np.zeros((H, W), np.float32)
    for x0, y0, x1, y1 in blocks:
        sx0, sx1 = max(0, x0 - 12), min(W, x1 + 12)
        sy0, sy1 = max(0, y0 - LIFT), min(H, y1 + 4)
        reg = blur[sy0:sy1, sx0:sx1]
        d = np.sqrt(((reg[:, :, None, :] - C[None, None]) ** 2).sum(-1)).min(-1)
        prop = d > thr
        # 地板範圍以外（牆、牆頂）一律算擺設的一部分，不用摳
        yy = np.arange(sy0, sy1)[:, None]
        prop |= (yy < fy0)
        prop = ndimage.binary_opening(prop, iterations=2)
        prop = ndimage.binary_closing(prop, iterations=4)
        prop = ndimage.binary_fill_holes(prop)
        # 只留碰到擋路物本體的連通塊（擺設是一整塊立在擋路範圍上）
        lab, n = ndimage.label(prop)
        fx = slice(max(0, x0 - sx0), x1 - sx0)
        fy = slice(max(0, y0 - sy0), y1 - sy0)
        keep_ids = set(np.unique(lab[fy, fx])) - {0}
        keep = np.isin(lab, list(keep_ids))
        # 擋路範圍本身（擺設立著的地方）一定是擺設
        keep[fy, fx] = True
        # 逐欄補滿：同一欄從擺設最高點到底部都算擺設（桌面、木頭跟地板顏色接近時不會破洞）
        rows = np.arange(keep.shape[0])[:, None]
        has = keep.any(0)
        top = np.where(has, keep.argmax(0), keep.shape[0])
        bot = np.where(has, keep.shape[0] - 1 - keep[::-1].argmax(0), -1)
        keep |= (rows >= top[None]) & (rows <= bot[None])
        keep = ndimage.binary_dilation(keep, iterations=2)
        m = ndimage.gaussian_filter(keep.astype(np.float32), 1.2)
        mask_all[sy0:sy1, sx0:sx1] = np.maximum(mask_all[sy0:sy1, sx0:sx1], m)

    # 只存遮罩（半解析度灰階，很小）；遊戲進房時用原圖＋遮罩合成前景
    m8 = Image.fromarray((np.clip(mask_all, 0, 1) * 255).astype(np.uint8), "L").resize((W // 2, H // 2), Image.BILINEAR)
    m8.save(f"{art_dir}/{scene['key']}_mask.png", optimize=True)
    return mask_all


if __name__ == "__main__":
    scenes = json.load(open(sys.argv[1]))
    art = sys.argv[2]
    only = set(sys.argv[3:])
    for sc in scenes:
        if only and sc["key"] not in only:
            continue
        build(sc, art)
        print("ok", sc["key"])
