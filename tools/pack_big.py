#!/usr/bin/env python3
"""把一組大圖（場景、門、寶箱⋯⋯）打包成一個 JSON：prototype/ui/<包名>.json。

遊戲頁最多只能放 512 個檔案，新功能的圖片不再一張一個檔案，而是每個功能一包，
用到時才下載（見 index.html 的 bigPack()）。原始 WebP 放在 prototype/ui/src/<包名>/，
發佈時不必上傳。用法：python3 tools/pack_big.py dng
"""
import base64, glob, json, os, sys

ROOT = os.path.join(os.path.dirname(__file__), '..', 'prototype', 'ui')
for name in sys.argv[1:]:
    pack = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'src', name, '*.webp'))):
        with open(f, 'rb') as fh:
            pack[os.path.basename(f)[:-5]] = 'data:image/webp;base64,' + base64.b64encode(fh.read()).decode()
    out = os.path.join(ROOT, name + '.json')
    with open(out, 'w') as fh:
        json.dump(pack, fh, separators=(',', ':'))
    print(name, len(pack), 'images ->', os.path.getsize(out) // 1024, 'KB')
