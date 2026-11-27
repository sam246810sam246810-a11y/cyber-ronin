#!/usr/bin/env python3
"""翻牌地城：風險量表模擬。

模擬「量表到達某個值就撤離」的策略，算出各停手點的平均收穫、
平均翻牌數和崩塌率。數值對應 docs/design.md 第 4 節。

用法：
    python3 tools/sim_meter.py                 # 模擬第 1、4、7、10、13 層
    python3 tools/sim_meter.py --floors 1 10   # 指定層數
    python3 tools/sim_meter.py --runs 100000   # 增加模擬次數

限制：沒有道具、沒算回程步數，崩塌一律保留 20% 戰利品。
"""

import argparse
import random

# ---- 數值（對應 design.md） -------------------------------------------

# (格子, 出現比例, 量表增加%)  — 4.5
TILES = [
    ("treasure", 0.40, 5),
    ("enemy", 0.20, 6),
    ("trap", 0.10, 15),
    ("event", 0.15, 4),
    ("clue", 0.15, 2),
]

ENEMY_LOOT = 8
EVENT_LOOT = 5
GREED_THRESHOLD = 70      # 4.1 貪婪門檻：寶物價值翻倍
COLLAPSE_KEEP = 0.2       # 4.3 崩塌時這一層保留的比例

SAFE_ZONE = 20            # 4.4 安全區寬度（從起始量表往上算）
CURVE_POWER = 3           # 4.4 曲線次方

START_STEP = 3            # 4.2 每深一層起始量表 +3%
START_CAP = 35            # 4.2 起始量表上限

# 寶物價值（假設值，正式數值未定）
RARITY_VALUE = {"common": 10, "rare": 20, "epic": 40, "legend": 80}

# 6.3 稀有度機率（神話另外處理，模擬中忽略；80% 以上的 2% 併入普通）
RARITY_TABLE = [
    (40, [("common", 0.72), ("rare", 0.20), ("epic", 0.07), ("legend", 0.01)]),
    (80, [("common", 0.55), ("rare", 0.28), ("epic", 0.13), ("legend", 0.04)]),
    (101, [("common", 0.42), ("rare", 0.30), ("epic", 0.18), ("legend", 0.10)]),
]


# ---- 規則 ------------------------------------------------------------

def start_meter(floor):
    """4.2 起始量表。"""
    return min(START_CAP, (floor - 1) * START_STEP)


def safe_limit(floor):
    """4.4 安全區上限：跟著起始量表往上移。"""
    return start_meter(floor) + SAFE_ZONE


def collapse_chance(meter, floor):
    """4.4 翻牌前的崩塌機率。"""
    s = safe_limit(floor)
    if meter >= 100:
        return 1.0
    if meter <= s:
        return 0.0
    return ((meter - s) / (100 - s)) ** CURVE_POWER


def pick(table, rng):
    r = rng.random()
    acc = 0.0
    for item in table:
        acc += item[1]
        if r < acc:
            return item
    return table[-1]


def rarity_value(meter, floor, rng):
    for upper, table in RARITY_TABLE:
        if meter < upper:
            break
    # 6.4 層數修正
    table = dict(table)
    if floor >= 7:
        table["rare"] += table.pop("common")
    if floor >= 10:
        extra = table["legend"]
        table["legend"] += extra
        table["rare"] -= extra
    name = pick(list(table.items()), rng)[0]
    return RARITY_VALUE[name]


# ---- 模擬 ------------------------------------------------------------

def simulate(floor, stop_at, runs, rng):
    total_loot = 0.0
    total_flips = 0
    collapses = 0
    for _ in range(runs):
        meter = start_meter(floor)
        loot = 0.0
        while meter < stop_at:
            if rng.random() < collapse_chance(meter, floor):
                loot *= COLLAPSE_KEEP
                collapses += 1
                break
            name, _, gain = pick(TILES, rng)
            total_flips += 1
            if name == "treasure":
                value = rarity_value(meter, floor, rng)
                if meter >= GREED_THRESHOLD:
                    value *= 2
                loot += value
            elif name == "enemy":
                loot += ENEMY_LOOT
            elif name == "event":
                loot += EVENT_LOOT
            meter += gain
            if meter >= 100:
                loot *= COLLAPSE_KEEP
                collapses += 1
                break
        total_loot += loot
    return total_loot / runs, total_flips / runs, collapses / runs


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--floors", type=int, nargs="+", default=[1, 4, 7, 10, 13])
    parser.add_argument("--runs", type=int, default=30000)
    parser.add_argument("--seed", type=int, default=1)
    args = parser.parse_args()

    rng = random.Random(args.seed)
    for floor in args.floors:
        s = safe_limit(floor)
        print(f"\n第 {floor} 層：起始量表 {start_meter(floor)}%，安全區到 {s}%")
        print("  崩塌機率：" + "  ".join(
            f"{m}%→{collapse_chance(m, floor):.1%}" for m in (50, 60, 70, 80, 90)))
        print("  停手點   平均收穫  平均翻牌  崩塌率")
        results = []
        for stop in range(max(40, s + 10), 100, 10):
            ev, flips, rate = simulate(floor, stop, args.runs, rng)
            results.append((ev, stop))
            print(f"  {stop:>4}%   {ev:8.1f}  {flips:8.1f}  {rate:6.0%}")
        best = max(results)
        print(f"  → 最佳停手點 {best[1]}%（平均收穫 {best[0]:.1f}）")


if __name__ == "__main__":
    main()
