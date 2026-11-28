#!/usr/bin/env python3
"""翻牌地城：整局模擬（多層、回程、道具、未入袋戰利品）。

在 sim_meter.py 的單層規則上，加入：
  - 回程步數：離撤離口越遠，回程推高量表越多（4.5）
  - 過關條件：下樓口、鑰匙、守門敵人、量表門檻（第 5 節）
  - 跨層戰利品：往下走的戰利品還沒入袋，崩塌時掉 50%（4.3）
  - 道具：穩定劑、替身（8.1）
  - 層數倍率：寶物價值每深一層 +10%（可用 --mult 比較其他數值）

玩家策略：「目標層數 T」+「停手餘裕 X」。
  - 第 T 層之前：翻到量表 ≥ X，且過關條件達成，就下樓。
    過關條件沒達成就繼續翻（被迫貪婪）。
  - 第 T 層：翻到「量表 + 回程成本 ≥ X」就走回撤離口。
  模擬會替每個 T 找出最佳的 X。

用法：
    python3 tools/sim_run.py                      # 預設：倍率 +10%
    python3 tools/sim_run.py --mult 0 0.1 0.2     # 比較多種倍率
    python3 tools/sim_run.py --compare-items      # 比較不同的道具掉率設定
    python3 tools/sim_run.py --targets 1 5 10     # 指定目標層數
    python3 tools/sim_run.py --no-items           # 關掉道具

限制：敵人的血量消耗沒有模擬；地圖距離用機率近似，不是真的六角格。
"""

import argparse
import random

import sim_meter as m

# ---- 新增數值（初版，待原型驗證） -------------------------------------

STEP_COST = 2              # 4.5 回程每走一步 +2%
WALK_RISK = 0.5            # 4.5 回程走完時，用終點崩塌機率的一半判定一次
DIST_GROW = 0.5            # 每翻一格，離撤離口的距離 +1 的機率
EXIT_OFFSET_FLOOR = 7      # 5.2 第 7 層起，撤離口和起點之間隔 1–3 格

STAIRS_FOUND = (3, 12)     # 下樓口在第幾翻被找到（均勻分布）
KEY_FOUND = (2, 10)        # 鑰匙在第幾翻被找到
GATE_FOUND = (2, 10)       # 守門敵人在第幾翻被找到
GATE_METER = 6             # 打守門敵人量表 +6%
GATE_LOOT = 15
DOOR_METER = 50            # 第 10 層起：量表 ≥ 50% 才能開門

COLLAPSE_KEEP_PREV = 0.5   # 4.3 之前幾層帶下來的戰利品，崩塌時保留 50%

FLOOR_MULT = 0.10          # 4.8 層數倍率：寶物價值每深一層 +10%（已定案）

# ---- 道具（第 8 節） ----
# 掉落來源
ITEM_FROM_EVENT = 0.25     # 事件格給道具的機率
ITEM_FROM_RARE = 0.30      # 寶物骰出🔵稀有時，改給道具的機率（不拿寶物價值）
ITEM_FROM_BOSS = 1         # 王層（第 5、10、15…層）過關必給 1 個道具
BAG_SIZE = 3               # 背包格數；滿了以後新道具會擠掉最不值錢的

# 道具權重（掉落時抽哪一種）
ITEM_WEIGHTS = {
    "stabilizer": 35,      # 穩定劑：量表 −20%
    "peek": 30,            # 透視：先看一格，是陷阱就換一格翻
    "decoy": 15,           # 替身：擋掉一次崩塌
}
ITEM_RANK = ["peek", "stabilizer", "decoy"]   # 背包滿時，越前面越先丟

STABILIZER_AMOUNT = 20
STABILIZER_USE_AT = 0.15   # 崩塌機率 ≥ 15% 時使用穩定劑
PEEK_USE_AT = 0.10         # 翻到陷阱後量表的崩塌機率 ≥ 10% 才值得用透視
DECOY_RESET = 90           # 替身擋掉爆表後，量表設為 90%

FLIP_SECONDS = 5           # 估算時間用：每翻一格約 5 秒（含演出）

# ---- 血量、敵人、王、素材（3.4、3.5、5.1、5.6） ----
MAX_HP = 12
DESCEND_HEAL = 4
MAT_FROM_TREASURE = .20
MAT_FROM_ENEMY = .35
BOSS_BASE, BOSS_STEP = 30, 8
PILLARS, PILLAR_CUT, PILLAR_GAIN = 6, 4, 7
VALOR_CUT = 2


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
    def __init__(self, rng, items, mult, cfg=None):
        self.rng = rng
        self.items_on = items
        self.mult = mult
        self.cfg = cfg or {}
        self.bag = []
        self.flips = 0
        self.used = {k: 0 for k in ITEM_WEIGHTS}
        self.hp = MAX_HP
        self.valor = 0
        self.mats = 0
        self.died = False
        self.bosses = 0

    def c(self, key):
        return self.cfg.get(key, globals()[key])

    # -- 背包 --
    def gain_item(self):
        if not self.items_on:
            return
        weights = self.c("ITEM_WEIGHTS")
        name = self.rng.choices(list(weights), weights=list(weights.values()))[0]
        self.bag.append(name)
        if len(self.bag) > self.c("BAG_SIZE"):
            self.bag.remove(min(self.bag, key=ITEM_RANK.index))

    def use(self, name):
        if name in self.bag:
            self.bag.remove(name)
            self.used[name] += 1
            return True
        return False

    # -- 崩塌判定 --
    def try_collapse(self, meter, floor):
        if self.rng.random() >= m.collapse_chance(meter, floor):
            return False
        return not self.use("decoy")

    def overflow(self, meter):
        if meter < 100:
            return False, meter
        if self.use("decoy"):
            return False, DECOY_RESET
        return True, meter

    def use_stabilizer(self, meter, floor):
        while m.collapse_chance(meter, floor) >= STABILIZER_USE_AT and self.use("stabilizer"):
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

        if floor % 5 == 0:
            # 5.1 王層（簡化）：翻開 6 根封印柱，再挑戰王
            dist = 2
            for _ in range(PILLARS):
                if self.try_collapse(meter, floor):
                    return "collapse", loot
                meter += PILLAR_GAIN
                self.flips += 1
                collapsed, meter = self.overflow(meter)
                if collapsed:
                    return "collapse", loot
            power = BOSS_BASE + BOSS_STEP * (floor // 5 - 1) - PILLARS * PILLAR_CUT - 2 - VALOR_CUT * self.valor
            self.valor = 0
            self.hp -= max(0, -(-power // 3))
            if self.hp <= 0:
                self.died = True
                return "collapse", loot
            if self.try_collapse(meter, floor):
                return "collapse", loot
            meter += 8
            loot += m.RARITY_VALUE["epic"] * 2 * (1 + self.mult * (floor - 1))
            self.mats += 4
            self.bosses += 1
            self.gain_item()
            if not final:
                return "down", loot
            n = 99                                        # 打完王直接走回撤離口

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
                if floor % 5 == 0:
                    for _ in range(self.c("ITEM_FROM_BOSS")):
                        self.gain_item()
                return "down", loot

            meter = self.use_stabilizer(meter, floor)

            if self.try_collapse(meter, floor):
                return "collapse", loot

            name, _, gain = m.pick(m.TILES, rng)
            if (name == "trap" and m.collapse_chance(meter + gain, floor) >= PEEK_USE_AT
                    and self.use("peek")):
                name, _, gain = m.pick(m.TILES, rng)   # 透視到陷阱，改翻另一格
            n += 1
            self.flips += 1
            if rng.random() < DIST_GROW:
                dist += 1

            if name == "treasure":
                value = m.rarity_value(meter, floor, rng)
                if value == m.RARITY_VALUE["rare"] and self.items_on \
                        and rng.random() < self.c("ITEM_FROM_RARE"):
                    self.gain_item()
                else:
                    value *= 1 + self.mult * (floor - 1)
                    if meter >= m.GREED_THRESHOLD:
                        value *= 2
                    loot += value
                if rng.random() < MAT_FROM_TREASURE:
                    self.mats += 1
            elif name == "enemy":
                # 3.4 敵人戰利品和寶物一樣骰稀有度；3.5 一般敵人傷害 1–2，第 11 層起 +1
                self.hp -= 1 + rng.randint(0, 1) + (floor - 1) // 10
                if self.hp <= 0:
                    self.died = True
                    return "collapse", loot
                value = m.rarity_value(meter, floor, rng) * (1 + self.mult * (floor - 1))
                if meter >= m.GREED_THRESHOLD:
                    value *= 2
                loot += value
                self.valor = min(10, self.valor + 1)
                if rng.random() < MAT_FROM_ENEMY:
                    self.mats += 1
            elif name == "event":
                loot += m.EVENT_LOOT
                if rng.random() < self.c("ITEM_FROM_EVENT"):
                    self.gain_item()
            meter += gain

            for cond in ("stairs", "key", "gate"):
                if cond in need and cond not in done and n >= found_at[cond]:
                    done.add(cond)
                    if cond == "gate":
                        meter += GATE_METER
                        loot += GATE_LOOT
                        self.hp -= 2 + rng.randint(0, 1) + (floor - 1) // 10
                        self.valor = min(10, self.valor + 2)
                        self.mats += 2
                        if self.hp <= 0:
                            self.died = True
                            return "collapse", loot

            collapsed, meter = self.overflow(meter)
            if collapsed:
                return "collapse", loot

        # 走回撤離口：每步量表 +2%，走到時用終點量表崩塌機率的一半判定一次（4.5）
        self.flips += dist * 0.3   # 走路比翻牌快，大約算 0.3 翻的時間
        meter += dist * STEP_COST
        collapsed, meter = self.overflow(meter)
        if collapsed:
            return "collapse", loot
        if self.rng.random() < WALK_RISK * m.collapse_chance(meter, floor) and not self.use("decoy"):
            return "collapse", loot
        return "exit", loot


def simulate(target, stop_at, runs, rng, items, mult, cfg=None):
    banked_total = 0.0
    flips_total = 0.0
    collapses = 0
    used = {k: 0 for k in ITEM_WEIGHTS}
    mats_total = tickets_total = deaths = 0
    for _ in range(runs):
        run = Run(rng, items, mult, cfg)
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
            run.hp = min(MAX_HP, run.hp + DESCEND_HEAL)
        banked_total += banked
        if result == "exit":
            mats_total += run.mats
            tickets_total += run.bosses
        deaths += run.died
        flips_total += run.flips
        for k, v in run.used.items():
            used[k] += v
    return {
        "ev": banked_total / runs,
        "minutes": flips_total / runs * FLIP_SECONDS / 60,
        "collapse": collapses / runs,
        "used": {k: v / runs for k, v in used.items()},
        "mats": mats_total / runs,
        "deaths": deaths / runs,
        "tickets": tickets_total / runs,
    }


def best_policy(target, runs, rng, items, mult, cfg=None):
    best = None
    for stop_at in range(40, 100, 5):
        r = simulate(target, stop_at, runs, rng, items, mult, cfg)
        if best is None or r["ev"] > best["ev"]:
            best = dict(r, stop=stop_at)
    return best


ITEM_NAMES = {"stabilizer": "穩", "peek": "透", "decoy": "替"}

# --compare-items 用的掉率設定
ITEM_PRESETS = {
    "無道具": None,
    "低掉率": {"ITEM_FROM_EVENT": 0.15, "ITEM_FROM_RARE": 0.15},
    "建議": {},
    "高掉率": {"ITEM_FROM_EVENT": 0.40, "ITEM_FROM_RARE": 0.45},
    "建議＋無背包上限": {"BAG_SIZE": 99},
    "建議＋替身加倍": {"ITEM_WEIGHTS": {"stabilizer": 30, "peek": 25, "decoy": 30}},
}


def print_row(target, r):
    used = " ".join(f"{ITEM_NAMES[k]}{v:.1f}" for k, v in r["used"].items())
    print(f"  {target:>5}   {r['stop']:>6}%  {r['ev']:8.1f}  {r['minutes']:6.1f}分"
          f"  {r['collapse']:5.0%}  {r['deaths']:5.0%}  {r['ev'] / r['minutes']:9.1f}  {r['mats']:5.1f}  {r['tickets']:4.2f}   {used}")


HEADER = "  目標層  最佳停手  平均入袋  平均時間  崩塌率  血盡率  每分鐘入袋  素材  扭蛋券   每局用掉的道具"


def main():
    parser = argparse.ArgumentParser(description=__doc__,
                                     formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--mult", type=float, nargs="+", default=[FLOOR_MULT])
    parser.add_argument("--targets", type=int, nargs="+", default=[1, 2, 3, 5, 7, 10, 13])
    parser.add_argument("--runs", type=int, default=6000)
    parser.add_argument("--seed", type=int, default=1)
    parser.add_argument("--no-items", action="store_true")
    parser.add_argument("--compare-items", action="store_true")
    args = parser.parse_args()

    rng = random.Random(args.seed)
    if args.compare_items:
        for label, cfg in ITEM_PRESETS.items():
            print(f"\n【{label}】層數倍率 +{args.mult[0]:.0%}／層")
            print(HEADER)
            for target in args.targets:
                print_row(target, best_policy(target, args.runs, rng, cfg is not None,
                                              args.mult[0], cfg))
        return

    items = not args.no_items
    for mult in args.mult:
        print(f"\n層數倍率 +{mult:.0%}／層，道具{'開' if items else '關'}")
        print(HEADER)
        for target in args.targets:
            print_row(target, best_policy(target, args.runs, rng, items, mult))


if __name__ == "__main__":
    main()
