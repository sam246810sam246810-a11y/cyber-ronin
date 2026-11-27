#!/usr/bin/env python3
"""翻牌地城：整局模擬（多層、回程、道具、未入袋戰利品）。

在 sim_meter.py 的單層規則上，加入：
  - 回程步數：離撤離口越遠，回程推高量表越多（4.5）
  - 過關條件：下樓口、鑰匙、守門敵人、量表門檻（第 5 節）
  - 跨層戰利品：往下走的戰利品還沒入袋，崩塌時掉 50%（4.3）
  - 道具：穩定劑、替身（8.1）
  - 層數倍率：寶物價值每深一層增加的比例（待定，用 --mult 比較）

玩家策略：「目標層數 T」+「停手餘裕 X」。
  - 第 T 層之前：翻到量表 ≥ X，且過關條件達成，就下樓。
    過關條件沒達成就繼續翻（被迫貪婪）。
  - 第 T 層：翻到「量表 + 回程成本 ≥ X」就走回撤離口。
  模擬會替每個 T 找出最佳的 X。

用法：
    python3 tools/sim_run.py                      # 比較層數倍率 0%、10%、15%、20%
    python3 tools/sim_run.py --mult 0.1           # 只看一種倍率
    python3 tools/sim_run.py --targets 1 5 10     # 指定目標層數
    python3 tools/sim_run.py --no-items           # 關掉道具

限制：敵人的血量消耗沒有模擬；地圖距離用機率近似，不是真的六角格。
"""

import argparse
import random

import sim_meter as m

# ---- 新增數值（初版，待原型驗證） -------------------------------------

STEP_COST = 2              # 4.5 回程每走一步 +2%
DIST_GROW = 0.5            # 每翻一格，離撤離口的距離 +1 的機率
EXIT_OFFSET_FLOOR = 7      # 5.2 第 7 層起，撤離口和起點之間隔 1–3 格

STAIRS_FOUND = (3, 12)     # 下樓口在第幾翻被找到（均勻分布）
KEY_FOUND = (2, 10)        # 鑰匙在第幾翻被找到
GATE_FOUND = (2, 10)       # 守門敵人在第幾翻被找到
GATE_METER = 6             # 打守門敵人量表 +6%
GATE_LOOT = 15
DOOR_METER = 50            # 第 10 層起：量表 ≥ 50% 才能開門

COLLAPSE_KEEP_PREV = 0.5   # 4.3 之前幾層帶下來的戰利品，崩塌時保留 50%

ITEM_FROM_EVENT = 0.3      # 事件格有 30% 給道具
STABILIZER_SHARE = 2 / 3   # 其中 2/3 是穩定劑，1/3 是替身
STABILIZER_AMOUNT = 20     # 穩定劑：量表 −20%
STABILIZER_USE_AT = 0.15   # 崩塌機率 ≥ 15% 時使用穩定劑
DECOY_RESET = 90           # 替身擋掉崩塌後，量表設為 90%（爆表時）

FLIP_SECONDS = 5           # 估算時間用：每翻一格約 5 秒（含演出）


# ---- 規則 ------------------------------------------------------------

def floor_conditions(floor):
    """第 5 節的過關條件。"""
    if floor <= 3:
        return {"stairs"}
    if floor <= 6:
        return {"stairs", "key"}
    if floor <= 9:
        return {"stairs", "key", "gate"}
    if floor <= 12:
        return {"stairs", "door"}
    return {"stairs", "key", "door"}   # 13 層以後：抽 2 種疊加，這裡固定用 鑰匙 + 量表門檻


class Run:
    def __init__(self, rng, items, mult):
        self.rng = rng
        self.items_on = items
        self.mult = mult
        self.stabilizers = 0
        self.decoys = 0
        self.flips = 0

    def try_collapse(self, meter, floor):
        """判定崩塌。回傳 (是否崩塌, 新量表)。"""
        if self.rng.random() >= m.collapse_chance(meter, floor):
            return False, meter
        if self.decoys:
            self.decoys -= 1
            return False, meter
        return True, meter

    def overflow(self, meter):
        """量表推到 100% 以上。回傳 (是否崩塌, 新量表)。"""
        if meter < 100:
            return False, meter
        if self.decoys:
            self.decoys -= 1
            return False, DECOY_RESET
        return True, meter

    def use_stabilizer(self, meter, floor):
        while self.stabilizers and m.collapse_chance(meter, floor) >= STABILIZER_USE_AT:
            self.stabilizers -= 1
            meter = max(m.start_meter(floor), meter - STABILIZER_AMOUNT)
        return meter

    def play_floor(self, floor, final, stop_at):
        """玩一層。回傳 (結果, 這層戰利品)，結果是 'down' / 'exit' / 'collapse'。"""
        rng = self.rng
        meter = m.start_meter(floor)
        dist = 1 + (rng.randint(1, 3) if floor >= EXIT_OFFSET_FLOOR else 0)
        need = floor_conditions(floor)
        found_at = {
            "stairs": rng.randint(*STAIRS_FOUND),
            "key": rng.randint(*KEY_FOUND),
            "gate": rng.randint(*GATE_FOUND),
        }
        done = set()
        loot = 0.0
        n = 0

        def cleared():
            ok = need - {"door"} <= done
            if "door" in need:
                ok = ok and meter >= DOOR_METER
            return ok

        while True:
            return_cost = dist * STEP_COST
            if final:
                if meter + return_cost >= stop_at:
                    break
            elif meter >= stop_at and cleared():
                return "down", loot

            if self.items_on:
                meter = self.use_stabilizer(meter, floor)

            collapsed, meter = self.try_collapse(meter, floor)
            if collapsed:
                return "collapse", loot

            name, _, gain = m.pick(m.TILES, rng)
            n += 1
            self.flips += 1
            if rng.random() < DIST_GROW:
                dist += 1

            if name == "treasure":
                value = m.rarity_value(meter, floor, rng) * (1 + self.mult * (floor - 1))
                if meter >= m.GREED_THRESHOLD:
                    value *= 2
                loot += value
            elif name == "enemy":
                loot += m.ENEMY_LOOT
            elif name == "event":
                loot += m.EVENT_LOOT
                if self.items_on and rng.random() < ITEM_FROM_EVENT:
                    if rng.random() < STABILIZER_SHARE:
                        self.stabilizers += 1
                    else:
                        self.decoys += 1
            meter += gain

            for cond in ("stairs", "key", "gate"):
                if cond in need and cond not in done and n >= found_at[cond]:
                    done.add(cond)
                    if cond == "gate":
                        meter += GATE_METER
                        loot += GATE_LOOT

            collapsed, meter = self.overflow(meter)
            if collapsed:
                return "collapse", loot

        # 走回撤離口：每步推高量表，不判定崩塌，推到 100% 就崩塌
        meter += dist * STEP_COST
        self.flips += dist * 0.3   # 走路比翻牌快，大約算 0.3 翻的時間
        collapsed, meter = self.overflow(meter)
        if collapsed:
            return "collapse", loot
        return "exit", loot


def simulate(target, stop_at, runs, rng, items, mult):
    banked_total = 0.0
    flips_total = 0.0
    collapses = 0
    for _ in range(runs):
        run = Run(rng, items, mult)
        carried = 0.0
        banked = 0.0
        for floor in range(1, target + 1):
            result, loot = run.play_floor(floor, floor == target, stop_at)
            if result == "collapse":
                banked = carried * COLLAPSE_KEEP_PREV + loot * m.COLLAPSE_KEEP
                collapses += 1
                break
            if result == "exit":
                banked = carried + loot
                break
            carried += loot
        banked_total += banked
        flips_total += run.flips
    return banked_total / runs, flips_total / runs, collapses / runs


def best_policy(target, runs, rng, items, mult):
    best = None
    for stop_at in range(40, 100, 5):
        ev, flips, rate = simulate(target, stop_at, runs, rng, items, mult)
        if best is None or ev > best[0]:
            best = (ev, flips, rate, stop_at)
    return best


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--mult", type=float, nargs="+", default=[0.0, 0.10, 0.15, 0.20])
    parser.add_argument("--targets", type=int, nargs="+", default=[1, 2, 3, 5, 7, 10, 13])
    parser.add_argument("--runs", type=int, default=6000)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--no-items", action="store_true")
    args = parser.parse_args()

    rng = random.Random(args.seed)
    items = not args.no_items
    for mult in args.mult:
        print(f"\n層數倍率 +{mult:.0%}／層，道具{'開' if items else '關'}")
        print("  目標層  最佳停手  平均入袋  平均時間  崩塌率  每分鐘入袋")
        for target in args.targets:
            ev, flips, rate, stop = best_policy(target, args.runs, rng, items, mult)
            minutes = flips * FLIP_SECONDS / 60
            print(f"  {target:>5}   {stop:>6}%  {ev:8.1f}  {minutes:6.1f}分  {rate:5.0%}  {ev / minutes:9.1f}")


if __name__ == "__main__":
    main()
