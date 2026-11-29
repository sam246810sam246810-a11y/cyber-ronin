#!/usr/bin/env python3
"""把像素 UI 素材切好、縮小，輸出到 prototype/sprites/ 和 prototype/ui/。

用法：python3 tools/slice_ui.py <素材資料夾>

需要的素材檔：
  u-meter.png   量表外框（透明背景）
  u-buttons.png 綠／紅／灰三顆按鈕（上下排列）
  u-icons.png   4x2：血、錢幣、金庫、雙劍、跑步、下樓、背包、遺物
  u-panel.png   對話框外框（9-slice）
  u-slot.png    道具格
  u-tiles.png   3x2 有厚度的六角格（上排蓋著、下排翻開；墓穴、霓虹、深淵）
  bg-crypt.png / bg-neon.png / bg-abyss.png  背景
  i-items.png   4x3：透視、穩定劑、替身、加注籌碼、封印鑰、6 件神話
  i-relics.png  5x4：20 件遺物
  i-events.png  4x4：15 種事件 + 營地
  i-login.png   3x1：日曆、禮物、大獎寶箱
  i-gacha.png   3x2：扭蛋機、扭蛋券、灰藍紫金膠囊
  n-icons.png   3x1：連翻、每日挑戰、獎盃
  i-gear.png    5x4：4 種素材、鍛造、12 件裝備、3 個裝備欄位
"""
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent / "prototype"
SPR = ROOT / "sprites"
UI = ROOT / "ui"

GRIDS = {
    "u-icons": (4, 2, 96, "ui-", ["heart", "coin", "vault", "swords", "run", "stairs", "bag", "relic"]),
    "i-items": (4, 3, 96, "item-", ["peek", "stabilizer", "decoy", "raise", "sealKey",
                                     "myth-eye", "myth-hourglass", "myth-dice", "myth-rift", "myth-crown", "myth-heart", None]),
    "i-relics": (5, 4, 96, "relic-", ["coin", "boots", "amulet", "oldMap", "armor",
                                       "knife", "calmHeart", "prophet", "trapHunter", "bloodPact",
                                       "casinoBox", "echo", "pouch", "deepDiver", "greedHeart",
                                       "chainFuse", "allSeeing", "warGod", "gamblerKing", "blade"]),
    "i-gear": (5, 4, 96, "", ["mat-bone", "mat-circuit", "mat-shard", "mat-essence", "forge",
                              "gear-boneBlade", "gear-plasma", "gear-abyssBlade", "gear-zanshin", "slot-weapon",
                              "gear-boneMail", "gear-cloak", "gear-voidMail", "gear-shell", "slot-armor",
                              "gear-whistle", "gear-circuitCharm", "gear-abyssEye", "gear-greedSigil", "slot-charm"]),
    "i-login": (3, 1, 96, "login-", ["calendar", "gift", "grand"]),
    "i-gacha": (3, 2, 160, "", ["gacha-machine", "gacha-ticket", "cap-grey", "cap-blue", "cap-purple", "cap-gold"]),
    "n-icons": (3, 1, 96, "ui-", ["combo", "daily", "trophy"]),
    "i-events": (4, 4, 96, "ev-", ["bet", "merchant", "altar", "spring", "relic", "cursedChest", "trapped", "mirror",
                                    "wheel", "market", "campfire", "seer", "highLow", "greedShrine", "wishWell", "camp"]),
}


def crop_alpha(im, threshold=24):
    box = im.getchannel("A").point(lambda v: 255 if v > threshold else 0).getbbox()
    return im.crop(box) if box else None


def widest_run(img):
    """只留最寬的一段連續不透明欄，去掉旁邊格子跑進來的碎片。"""
    a = img.getchannel("A").point(lambda v: 255 if v > 24 else 0)
    w, h = a.size
    cols = [any(a.getpixel((x, y)) for y in range(0, h, 2)) for x in range(w)]
    best, cur = (0, w - 1), None
    best_len = -1
    for x, v in enumerate(cols + [False]):
        if v and cur is None:
            cur = x
        elif not v and cur is not None:
            if x - cur > best_len:
                best, best_len = (cur, x - 1), x - cur
            cur = None
    img = crop_alpha(img.crop((best[0], 0, best[1] + 1, h)))
    # 同樣的方法再做一次橫列，去掉上下格子跑進來的碎片
    a = img.getchannel("A").point(lambda v: 255 if v > 24 else 0)
    w, h = a.size
    rows = [any(a.getpixel((x, y)) for x in range(0, w, 2)) for y in range(h)]
    best, cur, best_len = (0, h - 1), None, -1
    for y, v in enumerate(rows + [False]):
        if v and cur is None:
            cur = y
        elif not v and cur is not None:
            if y - cur > best_len:
                best, best_len = (cur, y - 1), y - cur
            cur = None
    return crop_alpha(img.crop((0, best[0], w, best[1] + 1)))


def fit_square(img, size):
    scale = size / max(img.size)
    img = img.resize((max(1, round(img.width * scale)), max(1, round(img.height * scale))), Image.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.alpha_composite(img, ((size - img.width) // 2, (size - img.height) // 2))
    return out


def scaled(img, width):
    return img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)


def save(img, path):
    if img.mode == "RGBA":
        img = img.quantize(colors=128, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.NONE)
    img.save(path, optimize=True)


def main(src):
    src = Path(src)
    SPR.mkdir(parents=True, exist_ok=True)
    UI.mkdir(parents=True, exist_ok=True)
    meta = {}

    # 格狀圖示
    for sheet, (cols, rows, size, prefix, names) in GRIDS.items():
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
            if sheet in ("i-login", "i-gacha"):
                cell = widest_run(cell)
            save(fit_square(cell, size), SPR / f"{prefix}{name}.png")

    # 有厚度的六角格（尖頂），統一寬度 144
    im = Image.open(src / "u-tiles.png").convert("RGBA")
    cw, ch = im.width / 3, im.height / 2
    for i, name in enumerate(["floor-crypt", "floor-neon", "floor-abyss", "open-crypt", "open-neon", "open-abyss"]):
        c, r = i % 3, i // 3
        cell = crop_alpha(im.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch))))
        tile = scaled(cell, 144)
        save(tile, SPR / f"{name}.png")
        meta.setdefault("tileAspect", []).append(round(tile.height / tile.width, 4))

    # 量表外框：量出內框位置（百分比），讓 CSS 把填色放在框裡
    meter = crop_alpha(Image.open(src / "u-meter.png").convert("RGBA"))
    w, h = meter.size
    px = meter.load()
    dark = lambda x, y: px[x, y][3] > 200 and sum(px[x, y][:3]) < 150
    def longest_run(values):                    # 最長的一段連續暗色 = 框內（外框的黑邊被金邊隔開）
        best, cur = (0, -1), None
        for i, v in enumerate(values + [False]):
            if v and cur is None:
                cur = i
            elif not v and cur is not None:
                if i - 1 - cur > best[1] - best[0]:
                    best = (cur, i - 1)
                cur = None
        return best
    y_top, y_bot = longest_run([dark(w // 4, y) for y in range(h)])
    x_l, x_r = longest_run([dark(x, (y_top + y_bot) // 2) for x in range(w)])
    meta["meterInner"] = {"left": round(x_l / w * 100, 2), "right": round((w - 1 - x_r) / w * 100, 2),
                          "top": round(y_top / h * 100, 2), "bottom": round((h - 1 - y_bot) / h * 100, 2)}
    meter = scaled(meter, 720)
    meta["meterAspect"] = round(meter.height / meter.width, 4)
    save(meter, UI / "meter.png")

    # 按鈕：上下三顆
    btn = Image.open(src / "u-buttons.png").convert("RGBA")
    bh = btn.height / 3
    for i, name in enumerate(["btn-green", "btn-red", "btn-grey"]):
        b = crop_alpha(btn.crop((0, round(i * bh), btn.width, round((i + 1) * bh))))
        save(scaled(b, 330), UI / f"{name}.png")

    save(scaled(crop_alpha(Image.open(src / "u-panel.png").convert("RGBA")), 240), UI / "panel.png")
    save(scaled(crop_alpha(Image.open(src / "u-slot.png").convert("RGBA")), 96), UI / "slot.png")

    for z in ["crypt", "neon", "abyss"]:
        bg = Image.open(src / f"bg-{z}.png").convert("RGB")
        bg = bg.resize((bg.width // 2, bg.height // 2), Image.LANCZOS)
        bg.save(UI / f"bg-{z}.webp", "WEBP", quality=80)

    (UI / "ui-meta.json").write_text(json.dumps(meta, indent=2))
    print(json.dumps(meta))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else ".")
