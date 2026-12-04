#!/usr/bin/env python3
"""把 prototype/sprites/ 裡較大的 PNG（>= 20 KB）打包成 sprites/pack2.json。

小圖示已經在 pack.json（見 pack_sprites.py）；這一包收頭像、技能圖、寵物、遺物等較大的圖，
又可以空出 100 多個遊戲頁檔案位置。每張轉成 WebP（無損與 q90 取較小的），存成 {名稱: data URI}。
直接用路徑讀的圖（KEEP）不打包。用法：python3 tools/pack_sprites2.py
"""
import base64, glob, io, json, os
from concurrent.futures import ProcessPoolExecutor
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'prototype', 'sprites')
KEEP = {'pedestal', 'boss-boneKing'}

def enc(f):
    im = Image.open(f).convert('RGBA')
    a = io.BytesIO(); im.save(a, 'WEBP', lossless=True, method=4)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=90, method=4)
    best = min(a.getvalue(), b.getvalue(), key=len)
    return os.path.basename(f)[:-4], 'data:image/webp;base64,' + base64.b64encode(best).decode()

if __name__ == '__main__':
    files = [f for f in sorted(glob.glob(os.path.join(ROOT, '*.png')))
             if os.path.getsize(f) >= 20000 and os.path.basename(f)[:-4] not in KEEP]
    with ProcessPoolExecutor() as ex:
        pack = dict(ex.map(enc, files))
    out = os.path.join(ROOT, 'pack2.json')
    with open(out, 'w') as fh:
        json.dump(pack, fh, separators=(',', ':'))
    print(len(pack), 'sprites ->', out, os.path.getsize(out) // 1024, 'KB')
