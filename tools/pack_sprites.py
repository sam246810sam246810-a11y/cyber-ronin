#!/usr/bin/env python3
"""把 prototype/sprites/ 裡的小圖（< 14 KB 的 PNG）打包成一個 sprites/pack.json。

遊戲頁最多只能放 512 個檔案；165 張小圖示合成一個檔案後，可以空出 160 多個位置。
每張圖轉成無損 WebP，以 data URI 存成 {名稱: data URI}。原始 PNG 保留在專案裡方便之後修改，
但發佈遊戲頁時不必再上傳這些小圖。用法：python3 tools/pack_sprites.py
"""
import base64, glob, io, json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'prototype', 'sprites')
LIMIT = 20000
pack = {}
for f in sorted(glob.glob(os.path.join(ROOT, '*.png'))):
    if os.path.getsize(f) >= LIMIT:
        continue
    b = io.BytesIO()
    Image.open(f).convert('RGBA').save(b, 'WEBP', lossless=True, method=6)
    pack[os.path.basename(f)[:-4]] = 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
out = os.path.join(ROOT, 'pack.json')
with open(out, 'w') as fh:
    json.dump(pack, fh, separators=(',', ':'))
print(len(pack), 'sprites ->', out, os.path.getsize(out) // 1024, 'KB')
