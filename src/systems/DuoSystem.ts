import type { Enemy } from '../entities/Enemy';
import type { GameScene } from '../scenes/GameScene';
import type { ElementId } from '../types';
import { Sound } from './SoundSystem';

/**
 * 元素組合（黑帝斯的雙神祝福）：兩種元素都喝到一定份量，就解鎖一個組合效果。
 * 玩家會刻意湊元素 → build 有方向、有目標。
 */
export interface DuoDef {
  id: string;
  a: ElementId;
  b: ElementId;
  name: string;
  desc: string;
  color: number;
}

export const DUO_NEED = 4;

export const DUOS: DuoDef[] = [
  { id: 'FI', a: 'F', b: 'I', name: '蒸氣爆發', desc: '打中被冰凍的敵人時引發蒸氣爆炸', color: 0xffd0e0 },
  { id: 'FS', a: 'F', b: 'S', name: '毒焰', desc: '中毒的敵人死亡時噴出火焰爆炸', color: 0xd0ff6a },
  { id: 'FT', a: 'F', b: 'T', name: '電漿', desc: '命中有機率放出電漿：小爆炸＋連鎖閃電', color: 0xffb04a },
  { id: 'FJ', a: 'F', b: 'J', name: '熔岩果凍', desc: '衝刺的終點留下灼燒的熔岩果凍', color: 0xff7a5a },
  { id: 'IS', a: 'I', b: 'S', name: '霜毒', desc: '命中有機率同時冰凍並附毒', color: 0x8affd8 },
  { id: 'IT', a: 'I', b: 'T', name: '超導', desc: '打中被冰凍的敵人時放出連鎖閃電', color: 0xa8e8ff },
  { id: 'IJ', a: 'I', b: 'J', name: '冰晶彈跳', desc: '衝刺時在原地爆出冰環，冰凍周圍敵人', color: 0xb8e0ff },
  { id: 'ST', a: 'S', b: 'T', name: '腐蝕電流', desc: '打中中毒的敵人時有機率連鎖閃電', color: 0xc8ff4a },
  { id: 'SJ', a: 'S', b: 'J', name: '黏毒沼', desc: '衝刺經過的地方留下毒沼', color: 0x9aff8a },
  { id: 'TJ', a: 'T', b: 'J', name: '彈射雷', desc: '擊殺敵人時有機率彈出連鎖閃電', color: 0xffe880 },
];

export class DuoSystem {
  readonly owned = new Set<string>();

  constructor(private game: GameScene) {}

  has(id: string): boolean {
    return this.owned.has(id);
  }

  /** 喝完藥水後檢查有沒有新解鎖的組合 */
  check(): DuoDef[] {
    const e = this.game.buffs.elements;
    const fresh: DuoDef[] = [];
    for (const d of DUOS) {
      if (this.owned.has(d.id)) continue;
      if (e[d.a] >= DUO_NEED && e[d.b] >= DUO_NEED) {
        this.owned.add(d.id);
        fresh.push(d);
      }
    }
    return fresh;
  }

  /** 接近解鎖的組合（暫停畫面提示用） */
  progress(): { def: DuoDef; a: number; b: number }[] {
    const e = this.game.buffs.elements;
    return DUOS.filter((d) => !this.owned.has(d.id))
      .map((d) => ({ def: d, a: Math.min(DUO_NEED, e[d.a]), b: Math.min(DUO_NEED, e[d.b]) }))
      .filter((x) => x.a + x.b > 0)
      .sort((x, y) => y.a + y.b - (x.a + x.b));
  }

  private get dmg(): number {
    return this.game.buffs.stats.damage;
  }

  onHit(e: Enemy, damage: number): void {
    const g = this.game;
    if (this.has('FI') && e.frozen) g.effects.explode(e.x, e.y, 70, damage * 1.2 + this.dmg, 0xffd0e0);
    if (this.has('IT') && e.frozen && Math.random() < 0.5) g.effects.chain(e.x, e.y, 3, this.dmg * 1.2, 240, 0xa8e8ff);
    if (this.has('FT') && Math.random() < 0.12) {
      g.effects.explode(e.x, e.y, 55, this.dmg, 0xffb04a);
      g.effects.chain(e.x, e.y, 2, this.dmg, 220, 0xffe14d);
    }
    if (this.has('IS') && Math.random() < 0.1) {
      e.applyFreeze(0.8);
      e.applyPoison(this.dmg * 0.6, 3);
    }
    if (this.has('ST') && e.poisonTimer > 0 && Math.random() < 0.2) g.effects.chain(e.x, e.y, 3, this.dmg, 220, 0xc8ff4a);
  }

  onKill(e: Enemy): void {
    const g = this.game;
    if (this.has('FS') && e.poisonTimer > 0) g.effects.explode(e.x, e.y, 90, this.dmg * 2, 0xd0ff6a);
    if (this.has('TJ') && Math.random() < 0.3) g.effects.chain(e.x, e.y, 4, this.dmg * 1.2, 260, 0xffe880);
  }

  onDash(x: number, y: number, ex: number, ey: number): void {
    const g = this.game;
    if (this.has('IJ')) {
      g.effects.explode(x, y, 110, this.dmg * 0.5, 0xb8e0ff, { freeze: 1 });
      Sound.play('zap');
    }
    if (this.has('FJ')) {
      g.effects.addZone({
        x: ex, y: ey, radius: 70, duration: 2.5, color: 0xff5a2a, tickInterval: 0.35,
        onTick: (inside) => inside.forEach((en) => en.takeDamage(this.dmg * 0.6, { flash: false })),
      });
    }
    if (this.has('SJ')) {
      for (let k = 0; k <= 2; k++) {
        const px = x + ((ex - x) * k) / 2;
        const py = y + ((ey - y) * k) / 2;
        g.effects.addZone({
          x: px, y: py, radius: 55, duration: 3, color: 0x7eff8a, tickInterval: 0.5,
          onTick: (inside) => inside.forEach((en) => en.applyPoison(this.dmg * 0.5, 2.5)),
        });
      }
    }
  }
}
