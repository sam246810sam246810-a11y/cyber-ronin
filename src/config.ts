/** 全域常數。數值調整請優先改這裡或 data/*.json。 */
/**
 * 畫面寬度依螢幕比例決定（高度固定 720），從 16:9 到 2.6:1 都能填滿不留黑邊。
 * main.ts 會等尺寸穩定才建立遊戲，尺寸改變時重新建立。
 */
export function computeLayout(): { gameW: number; safeX: number } {
  const w = window.innerWidth || 1280;
  const h = window.innerHeight || 720;
  const aspect = Math.max(16 / 9, Math.min(2.6, w / h));
  const gameW = Math.round(720 * aspect);
  // 瀏海 / 圓角：讀取 CSS safe-area，換算成遊戲座標
  let safePx = 0;
  try {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)';
    document.documentElement.appendChild(probe);
    const cs = getComputedStyle(probe);
    safePx = Math.max(parseFloat(cs.paddingLeft) || 0, parseFloat(cs.paddingRight) || 0);
    probe.remove();
  } catch {
    /* ignore */
  }
  const scale = gameW / w;
  return { gameW, safeX: Math.min(80, Math.round(safePx * scale)) };
}

/*
 * 以下版面數值是「活的」：螢幕比例改變時 relayout() 會更新，
 * 之後重新建立的場景都會讀到新值（ES module 的 export let 是即時綁定）。
 */
export let GAME_W = 1280;
export const GAME_H = 720;
/** 左右安全邊距（避開瀏海），按鈕與資訊都放在這之內 */
export let SAFE_X = 0;
/** 選單畫面以 1280 寬設計，置中時的水平位移 */
export let CENTER_DX = 0;
/** 把 1280 寬設計的 x 座標轉成置中的座標 */
export const cx = (x: number) => x + CENTER_DX;

/** 戰鬥區：鋪滿整個螢幕（含瀏海側），介面都半透明疊在上面 */
/** 戰場（可走範圍）。上方 110px 是房間背景圖的後牆（2.5D 俯視角），不能走進去 */
export const ARENA = { x: 14, y: 110, w: 1252, h: 596 };
export let ARENA_RIGHT = ARENA.x + ARENA.w;
export let ARENA_BOTTOM = ARENA.y + ARENA.h;
/** 右側錨點：右下按鈕與右上資訊以此為基準 */
export let RIGHT = GAME_W;

/** 房間背景圖比例與後牆高度比例 */
export const ROOM_ART_ASPECT = 2688 / 1152;
export const ROOM_WALL_FRAC = 0.235;

/** 依目前螢幕重新計算版面，回傳新的畫面寬度 */
export function relayout(): number {
  const l = computeLayout();
  GAME_W = l.gameW;
  SAFE_X = l.safeX;
  CENTER_DX = (GAME_W - 1280) / 2;
  ARENA.x = 14;
  ARENA.w = GAME_W - 28;
  // 房間背景圖（21:9）等比蓋滿畫面，後牆約佔圖高 23.5%：可走範圍從牆腳開始
  const imgH = Math.max(720, GAME_W / ROOM_ART_ASPECT);
  ARENA.y = Math.round(ROOM_WALL_FRAC * imgH - (imgH - 720) / 2) + 6;
  ARENA.h = 706 - ARENA.y;
  ARENA_RIGHT = ARENA.x + ARENA.w;
  ARENA_BOTTOM = ARENA.y + ARENA.h;
  RIGHT = GAME_W - SAFE_X;
  return GAME_W;
}

/** 2.5D 前後排序：y 越下面越靠前（角色共用 20~28 的深度帶） */
export function ySortDepth(y: number): number {
  return 20 + Math.max(0, Math.min(720, y)) / 90;
}

export const DEPTH = {
  floor: 0,
  zone: 5,
  telegraph: 8,
  pickup: 10,
  shadow: 15,
  enemy: 20,
  player: 30,
  projectile: 40,
  fx: 50,
  ui: 100,
  overlay: 200,
} as const;

export const PLAYER = {
  hp: 5,
  radius: 20,
  speed: 220,
  dashDistance: 160,
  dashTime: 0.15,
  dashIframes: 0.25,
  dashCooldown: 1.2,
  hurtIframes: 0.6,
  fireInterval: 0.5,
  bulletDamage: 1,
  bulletSpeed: 700,
  bulletRadius: 7,
  autoAimRange: 900,
  pickupRadius: 48,
} as const;

export const DROP = {
  chance: 0.4,
  lifetime: 12,
  blinkAt: 3,
} as const;

/** 稀有度：素材、藥水、突變卡、角色共用 */
export const RARITY = [
  { id: 'common', name: '普通', color: '#c9c9c9', mult: 1 },
  { id: 'rare', name: '稀有', color: '#4da3ff', mult: 1.5 },
  { id: 'epic', name: '史詩', color: '#b36bff', mult: 2 },
  { id: 'legendary', name: '傳說', color: '#ffb84d', mult: 3 },
] as const;
/** 裂變產生的藥水稀有度 */
export const MYTHIC = { name: '神話', color: '#ff4d6d' } as const;

/** 素材稀有度權重（普通/稀有/史詩/傳說），每波往高稀有度偏移 */
export const DROP_RARITY = {
  normal: [80, 16, 3.5, 0.5],
  elite: [30, 45, 20, 5],
  perWave: [-1.6, 0.9, 0.5, 0.2],
} as const;

/** 突變卡稀有度權重 */
export const CARD_RARITY = {
  base: [62, 27, 9, 2],
  perWave: [-2.4, 1, 1, 0.4],
} as const;

/** 煉成時裂變成神話藥水 */
export const FISSION = {
  baseChance: 0.1,
  /** 每個素材依稀有度增加的裂變率 */
  perMaterial: [0, 0.03, 0.06, 0.12],
  maxChance: 0.65,
} as const;

/** 喝下藥水時，每份素材帶來的屬性成長（份數 = 素材稀有度倍率） */
export const ELEMENT = {
  jellyDashMul: 0.95,
  jellySpeed: 0.03,
  jellyPerHeart: 3,
  iceFireMul: 0.95,
  iceSlow: 0.04,
  sporePoison: 0.25,
  fireDamage: 0.05,
  thunderCrit: 0.03,
  maxHp: 14,
  minDashCooldown: 0.4,
  minFireInterval: 0.12,
  maxSpeedMul: 1.6,
  maxSlow: 0.5,
  maxCrit: 0.6,
} as const;

export const WAVE = {
  total: 10,
  intermission: 2,
  maxDuration: 60,
} as const;

export const ELITE = {
  hpMul: 2.5,
  radiusMul: 1.3,
} as const;

export const COLORS = {
  bg: 0x0f1a14,
  floor: 0x16261c,
  floorTile: 0x1b2e22,
  wall: 0x2c4a36,
  bar: 0x1a1420,
  panel: 0x241c2e,
  panelLight: 0x3a2f45,
  accent: 0xc9a3ff,
  telegraph: 0xff3b3b,
  player: 0xf4f0e6,
  bullet: 0xfff2a8,
  enemyBullet: 0xff6b6b,
  text: '#f4f0e6',
  textDim: '#9a90a8',
  gold: 0xffd166,
} as const;

export const STORAGE_KEYS = {
  codex: 'crucible-garden.codex.v2',
  progress: 'crucible-garden.progress.v1',
} as const;

export const FONT = "'Noto Serif TC','Songti TC','PMingLiU','PingFang TC','Noto Sans TC','Microsoft JhengHei','Heiti TC',system-ui,sans-serif";

/**
 * 難度曲線：敵人隨「全程第幾層」指數成長，並依玩家火力自動追趕。
 * 每層血量 ×hpPerFloor；玩家火力超過預期時，超出部分的 catchUp 比例會加到敵人身上。
 */
export const DIFFICULTY = {
  hpPerFloor: 1.27,
  hpPerRoomDepth: 0.05,
  /** 預期玩家火力每層成長 */
  expectedPowerPerFloor: 1.3,
  /** 超出預期火力時，敵人追上差距的比例 */
  catchUp: 0,
  /** 敵人傷害：每幾層 +1 */
  damageEveryFloors: 3,
  speedPerFloor: 0.03,
  attackRatePerFloor: 0.97,
  budgetPerFloor: 0.02,
} as const;

/** 大地圖：把可走範圍設成目前房間內部（世界座標），換房時呼叫 */
export function setArena(x: number, y: number, w: number, h: number): void {
  ARENA.x = x;
  ARENA.y = y;
  ARENA.w = w;
  ARENA.h = h;
  ARENA_RIGHT = x + w;
  ARENA_BOTTOM = y + h;
}

/** 回到「一個畫面一間房」（大廳用） */
export function resetArenaToScreen(): void {
  relayout();
}
