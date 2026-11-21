import Phaser from 'phaser';
import { DEPTH, ySortDepth } from '../config';
import { ELEMENT_IDS } from '../data';
import type { GameScene } from '../scenes/GameScene';
import type { ElementId, RarityIndex } from '../types';
import { pick } from '../utils';
import type { Room } from './DungeonSystem';
import { Sound } from './SoundSystem';
import { WORLD, nearestFree } from './WorldSystem';

type Find = NonNullable<Room['finds']>[number];

interface Live {
  f: Find;
  sprite: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  t: number;
}

/**
 * 發現點（黑帝斯的罐子、寶藏、許願井）：每間房都可能有小驚喜。
 * - 罐子：子彈或衝刺打破 → 金幣／素材（偶爾是空的）
 * - 藏寶花叢：走進去翻找 → 稀有素材、金幣、時之砂，少數藏著聖物
 * - 幸運幽光（稀有）：碰到 → 回血、時之砂或一張突變卡
 */
export class FindSystem {
  private live: Live[] = [];

  constructor(private game: GameScene) {}

  /** 第一次進房時擺放（之後回來位置固定、已拿過的不再出現） */
  populate(room: Room): void {
    if (room.finds || !WORLD.layout) return;
    const finds: Find[] = [];
    const i = WORLD.layout.interior;
    const spot = (r: number) => {
      for (let k = 0; k < 12; k++) {
        const x = i.x + 80 + Math.random() * (i.w - 160);
        const y = i.y + 60 + Math.random() * (i.h - 120);
        // 避開房間中央（事件物件、商店放這裡）
        if (Math.abs(x - (i.x + i.w / 2)) < 220 && Math.abs(y - (i.y + i.h / 2)) < 160) continue;
        return nearestFree(x, y, r);
      }
      return nearestFree(i.x + 100, i.y + i.h - 100, r);
    };
    const ok = !['boss', 'exit', 'lobby'].includes(room.type);
    if (ok && Math.random() < 0.65) {
      const n = 2 + Math.floor(Math.random() * 3);
      // 罐子常常成群放在牆角
      const base = spot(40);
      for (let k = 0; k < n; k++) {
        const p = nearestFree(base.x + (k % 2) * 56 - 28, base.y + Math.floor(k / 2) * 46, 30);
        finds.push({ kind: 'urn', x: p.x, y: p.y, done: false });
      }
    }
    if (ok && Math.random() < 0.3) finds.push({ kind: 'bush', ...spot(60), done: false });
    if (ok && room.type !== 'start' && Math.random() < 0.12) finds.push({ kind: 'wisp', ...spot(40), done: false });
    room.finds = finds;
  }

  load(room: Room): void {
    this.clear();
    for (const f of room.finds ?? []) {
      if (f.done) continue;
      const g = this.game;
      if (f.kind === 'urn') {
        const s = g.add.image(f.x, f.y + 20, 'obj_urn').setOrigin(0.5, 1).setDepth(ySortDepth(f.y + 10));
        s.setScale(62 / s.height);
        this.live.push({ f, sprite: s, t: Math.random() * 6 });
      } else if (f.kind === 'bush') {
        const s = g.add.image(f.x, f.y + 30, 'obj_bush').setOrigin(0.5, 1).setDepth(ySortDepth(f.y + 20));
        s.setScale(110 / s.height);
        this.live.push({ f, sprite: s, t: Math.random() * 6 });
      } else {
        const glow = g.add.image(f.x, f.y, 'proj_orb').setTint(0xffd36b).setBlendMode(Phaser.BlendModes.ADD)
          .setDisplaySize(130, 130).setAlpha(0.5).setDepth(DEPTH.fx - 2);
        const s = g.add.image(f.x, f.y, 'obj_wisp').setDepth(DEPTH.fx - 1);
        s.setScale(64 / s.height);
        this.live.push({ f, sprite: s, glow, t: 0 });
      }
    }
  }

  clear(): void {
    this.live.forEach((l) => {
      l.sprite.destroy();
      l.glow?.destroy();
    });
    this.live = [];
  }

  update(dt: number): void {
    const p = this.game.player;
    for (const l of [...this.live]) {
      l.t += dt;
      const { f } = l;
      if (f.kind === 'wisp') {
        const y = f.y - 20 + Math.sin(l.t * 2.4) * 10;
        l.sprite.setPosition(f.x + Math.sin(l.t * 1.3) * 8, y);
        l.glow!.setPosition(l.sprite.x, y).setAlpha(0.4 + 0.2 * Math.sin(l.t * 4));
        if ((p.x - f.x) ** 2 + (p.y - f.y) ** 2 < 60 ** 2) this.collectWisp(l);
      } else if (f.kind === 'bush') {
        l.sprite.setRotation(Math.sin(l.t * 2) * 0.015);
        if ((p.x - f.x) ** 2 + (p.y - f.y) ** 2 < 70 ** 2) this.searchBush(l);
      } else if (p.state === 'dash' && (p.x - f.x) ** 2 + (p.y - f.y) ** 2 < 46 ** 2) {
        this.breakUrn(l);
      }
    }
  }

  /** 子彈打到罐子：打破並吃掉子彈 */
  hitAt(x: number, y: number): boolean {
    for (const l of this.live) {
      if (l.f.kind !== 'urn') continue;
      if (Math.abs(x - l.f.x) < 26 && y > l.f.y - 40 && y < l.f.y + 22) {
        this.breakUrn(l);
        return true;
      }
    }
    return false;
  }

  private remove(l: Live): void {
    l.f.done = true;
    this.live = this.live.filter((x) => x !== l);
    l.sprite.destroy();
    l.glow?.destroy();
  }

  private breakUrn(l: Live): void {
    const g = this.game;
    const { x, y } = l.f;
    this.remove(l);
    g.fx.shatter(x, y - 20, 0xc8865a, 26, 10);
    g.fx.anim('vfx_poof', x, y - 20, 80);
    Sound.play('hit');
    const r = Math.random();
    if (r < 0.62) g.dropCoins(x, y, 2 + Math.floor(Math.random() * 3));
    else if (r < 0.9) g.dropMaterial(x, y, { el: pick(ELEMENT_IDS), r: 0 });
    else g.fx.floatText(x, y - 60, '空的…', '#b0a8b8', 16);
  }

  private searchBush(l: Live): void {
    const g = this.game;
    const { x, y } = l.f;
    this.remove(l);
    g.fx.anim('vfx_bloom', x, y - 30, 150);
    Sound.play('card');
    const r = Math.random();
    const lv = g.dungeon.regionIndex;
    if (r < 0.35) {
      const el = pick(ELEMENT_IDS) as ElementId;
      g.dropMaterial(x, y + 30, { el, r: Math.min(3, 1 + lv) as RarityIndex });
      g.fx.floatText(x, y - 80, '花叢裡藏著稀有素材！', '#9bff8a', 20);
    } else if (r < 0.65) {
      g.dropCoins(x, y, 8 + lv * 3);
      g.fx.floatText(x, y - 80, '找到一袋金幣！', '#ffd166', 20);
    } else if (r < 0.85) {
      g.addSand(2 + lv, x, y);
    } else if (r < 0.93) {
      g.dropRelic(x, y + 20);
      g.fx.floatText(x, y - 80, '花叢裡藏著聖物！', '#c9a3ff', 22);
    } else {
      g.fx.floatText(x, y - 80, '只有一隻蝴蝶飛走了', '#b0a8b8', 18);
    }
  }

  private collectWisp(l: Live): void {
    const g = this.game;
    const { x, y } = l.f;
    this.remove(l);
    g.fx.anim('vfx_aura', x, y - 20, 200);
    Sound.play('fission');
    const p = g.player;
    const r = Math.random();
    if (r < 0.4 && p.hp < p.maxHp) {
      p.hp = Math.min(p.maxHp, p.hp + 1);
      g.fx.floatText(x, y - 90, '幸運幽光：回復 1 點血', '#ffd36b', 22);
    } else if (r < 0.7) {
      g.addSand(3 + g.dungeon.regionIndex * 2, x, y);
      g.fx.floatText(x, y - 90, '幸運幽光：時之砂', '#ffd36b', 22);
    } else {
      g.fx.floatText(x, y - 90, '幸運幽光：突變卡！', '#ffd36b', 22);
      g.time.delayedCall(500, () => g.openCardSelect('幸運幽光的祝福', 1));
    }
  }
}
