import Phaser from 'phaser';
import { Frame, fitText } from './frame';
import { isArtTexture } from '../utils';
import { COLORS, DEPTH, FONT, RARITY, RIGHT } from '../config';
import { RECIPES, hexToInt, potionQuality, recipeKey } from '../data';
import type { BuffSystem } from '../systems/BuffSystem';
import { CodexStore } from '../systems/CodexStore';
import type { CrucibleSystem } from '../systems/CrucibleSystem';
import type { Material } from '../types';

/** 右下小坩堝：3 格（框色＝稀有度，點擊丟棄），上方小字顯示品質 / 配方 / 裂變率 */
export class CrucibleBar {
  private slotBgs: Phaser.GameObjects.Image[] = [];
  private readonly art: boolean;
  private slotIcons: Phaser.GameObjects.Image[] = [];
  private hint: Phaser.GameObjects.Text;
  private hintY = 0;
  private hintW = 160;
  private panel: Phaser.GameObjects.Rectangle | Frame;
  /** 煉成按鈕會用到的位置（爆光特效） */
  readonly cx: number;
  readonly cy: number;

  constructor(scene: Phaser.Scene, private crucible: CrucibleSystem, buffs: BuffSystem) {
    const size = 50;
    const gap = 6;
    this.cy = 386;
    this.cx = RIGHT - 150;
    this.art = isArtTexture(scene, 'ui_slot');
    // 黃銅框：上排提示字、下排三格，全部在木頭區裡
    const innerW = 3 * size + 2 * gap + 16;
    const innerH = size + 26;
    if (isArtTexture(scene, 'ui_hud_plaque')) {
      const { w, h } = Frame.sizeFor(scene, 'ui_hud_plaque', innerW, innerH, 0.42);
      const f = new Frame(scene, 'ui_hud_plaque', this.cx, 0, w, h, 0.42).setDepth(DEPTH.ui - 1).setAlpha(0.92);
      // 讓三格的中心落在 cy：inner 底部 = 格子底部 + 4
      f.setY(this.cy + size / 2 + 4 - f.inner.bottom);
      this.panel = f;
      this.hintY = f.y + f.inner.y + 12;
      this.hintW = f.inner.width - 6;
    } else {
      this.panel = scene.add.rectangle(this.cx, this.cy - 12, 3 * size + 4 * gap, size + 2 * gap + 24, 0x120d18, 0.55).setDepth(DEPTH.ui - 1);
      this.hintY = this.cy - size / 2 - 12;
      this.hintW = 3 * size + 4 * gap;
    }
    [-1, 0, 1].forEach((k, i) => {
      const x = this.cx + k * (size + gap);
      const bg = scene.add.image(x, this.cy, this.art ? 'ui_slot' : 'slot').setDepth(DEPTH.ui).setDisplaySize(size, size).setAlpha(0.8)
        .setInteractive({ useHandCursor: true });
      bg.on('pointerdown', () => {
        if (this.crucible.slots[i]) scene.tweens.add({ targets: this.slotIcons[i], alpha: 0, duration: 120, yoyo: true });
        this.crucible.discard(i);
      });
      this.slotBgs.push(bg);
      this.slotIcons.push(scene.add.image(x, this.cy, 'ing_J').setDepth(DEPTH.ui + 1).setDisplaySize(32, 32).setVisible(false));
    });
    this.hint = scene.add.text(this.cx, this.hintY, '', {
      fontFamily: FONT, fontSize: '14px', color: COLORS.textDim, stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(DEPTH.ui);

    crucible.on('changed', this.refresh, this);
    buffs.on('changed', this.refresh, this);
    scene.events.once('shutdown', () => {
      crucible.off('changed', this.refresh, this);
      buffs.off('changed', this.refresh, this);
    });
    this.refresh();
  }

  setVisible(v: boolean): void {
    [this.panel, this.hint, ...this.slotBgs, ...this.slotIcons].forEach((o) => (o as unknown as { setVisible(b: boolean): void }).setVisible(v));
    this.slotBgs.forEach((b) => (v ? b.setInteractive() : b.disableInteractive()));
  }

  refresh(): void {
    const c = this.crucible;
    c.slots.forEach((m, i) => {
      const icon = this.slotIcons[i];
      if (m) icon.setTexture(`ing_${m.el}`).setVisible(true).setAlpha(1).setDisplaySize(28 + m.r * 3, 28 + m.r * 3);
      else icon.setVisible(false);
      if (this.art) this.slotBgs[i].clearTint().setAlpha(m ? 1 : 0.8);
      else this.slotBgs[i].setTint(m ? hexToInt(RARITY[m.r].color) : 0xffffff).setAlpha(m ? 1 : 0.6);
    });
    const fission = `裂變 ${Math.round(c.fissionChance * 100)}%`;
    if (c.filled === 3) {
      const mats = c.slots as Material[];
      const key = recipeKey(mats.map((m) => m.el));
      const q = RARITY[potionQuality(mats)];
      this.hint.setText(`${q.name}・${CodexStore.has(key) ? RECIPES[key].name : '未知配方'}　${fission}`).setColor(q.color);
      fitText(this.hint.setFontSize(14), this.hintW, 20, 10);
      if (this.panel instanceof Phaser.GameObjects.Rectangle) this.panel.setStrokeStyle(3, hexToInt(q.color), 0.9);
    } else {
      this.hint.setText(c.filled ? fission : '').setColor('#ff9ab0');
      fitText(this.hint.setFontSize(14), this.hintW, 20, 10);
      if (this.panel instanceof Phaser.GameObjects.Rectangle) this.panel.setStrokeStyle(2, COLORS.accent, 0.35);
    }
  }
}
