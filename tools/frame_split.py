"""
把 UI 框正中間的裝飾（沙漏、寶石）拆出來：
  <key>_plain.png：中間裝飾換成普通邊框，九宮格拉長時不會把沙漏拉歪
  <key>_ornT.png / <key>_ornB.png：上／下裝飾，遊戲裡原尺寸貼回框的正中間
用法：python3 tools/frame_split.py public/art
"""
import sys
import numpy as np
from PIL import Image

# key: (上裝飾 x0, x1, 高度) , (下裝飾 x0, x1, 從底往上的高度)
SPEC = {
    'ui_dialog': ((232, 536, 122), (266, 504, 72)),
    'ui_notice': ((218, 544, 112), (272, 490, 72)),
    'ui_hud_plaque': (None, (124, 296, 48)),
}

def main(art):
    for key, (top, bot) in SPEC.items():
        im = np.array(Image.open(f'{art}/{key}.png').convert('RGBA'))
        H, W = im.shape[:2]
        plain = im.copy()
        for part, name in ((top, 'T'), (bot, 'B')):
            if not part:
                continue
            x0, x1, h = part
            rows = slice(0, h) if name == 'T' else slice(H - h, H)
            crop = im[rows, x0:x1].copy()
            # 左右邊緣淡出，貼回去跟拉長的邊框接得自然
            f = 14
            ramp = np.ones(x1 - x0, np.float32)
            ramp[:f] = np.linspace(0, 1, f)
            ramp[-f:] = np.linspace(1, 0, f)
            crop[:, :, 3] = (crop[:, :, 3] * ramp[None]).astype(np.uint8)
            Image.fromarray(crop).save(f'{art}/{key}_orn{name}.png', optimize=True)
            # 普通邊框：用裝飾左邊一欄乾淨的邊框往右鋪滿
            plain[rows, x0:x1] = plain[rows, x0 - 22:x0 - 21]
        Image.fromarray(plain).save(f'{art}/{key}_plain.png', optimize=True)
        print(key, W, H)

if __name__ == '__main__':
    main(sys.argv[1])
