/**
 * 詛咒契約（黑帝斯的懲罰契約）：難度由玩家自己加。
 * 每個詛咒有等級，總「詛咒值」越高，結算的時之砂越多。
 */
export interface CurseDef {
  id: string;
  name: string;
  max: number;
  /** 每級的詛咒值 */
  heat: number;
  desc: (rank: number) => string;
}

export const CURSES: CurseDef[] = [
  { id: 'hp', name: '壯碩鼠群', max: 3, heat: 1, desc: (r) => `敵人血量 +${20 * r}%` },
  { id: 'rage', name: '狂暴鼠群', max: 2, heat: 1, desc: (r) => `敵人攻擊間隔 −${10 * r}%` },
  { id: 'fang', name: '尖牙', max: 1, heat: 2, desc: (r) => `敵人每次攻擊多 ${r} 點傷害` },
  { id: 'horde', name: '鼠海戰術', max: 2, heat: 1, desc: (r) => `每間房的敵人數量 +${25 * r}%` },
  { id: 'elite', name: '精英部隊', max: 2, heat: 1, desc: (r) => `每波多 ${r} 隻精英怪` },
  { id: 'swift', name: '急行軍', max: 2, heat: 1, desc: (r) => `敵人移動速度 +${15 * r}%` },
  { id: 'poor', name: '物價飛漲', max: 2, heat: 1, desc: (r) => `商店價格 +${25 * r}%` },
  { id: 'frail', name: '脆弱', max: 2, heat: 2, desc: (r) => `最大血量 −${r}` },
];

/** 每點詛咒值的時之砂加成 */
export const SAND_PER_HEAT = 0.15;

const KEY = 'crucible-garden.curses.v1';

class CurseStoreImpl {
  ranks: Record<string, number> = {};

  constructor() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.ranks = JSON.parse(raw) as Record<string, number>;
    } catch {
      /* ignore */
    }
  }

  private save(): void {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.ranks));
    } catch {
      /* ignore */
    }
  }

  rank(id: string): number {
    return this.ranks[id] ?? 0;
  }

  /** 等級 +1，到頂回到 0 */
  cycle(id: string): void {
    const d = CURSES.find((c) => c.id === id);
    if (!d) return;
    this.ranks[id] = (this.rank(id) + 1) % (d.max + 1);
    this.save();
  }

  clearAll(): void {
    this.ranks = {};
    this.save();
  }

  get heat(): number {
    return CURSES.reduce((a, c) => a + this.rank(c.id) * c.heat, 0);
  }

  get sandMul(): number {
    return 1 + SAND_PER_HEAT * this.heat;
  }
}

export const CurseStore = new CurseStoreImpl();
