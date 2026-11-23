import Phaser from 'phaser';
import { Frame, fitText } from '../ui/frame';
import { goldify } from '../ui/textStyle';
import { iconOrText } from '../ui/icons';
import { isArtTexture } from '../utils';
import { COLORS, FONT, GAME_H, GAME_W, RARITY } from '../config';
import { hexToInt } from '../data';
import { Sound } from '../systems/SoundSystem';
import { ConfirmPicker, guardInput, textButton } from '../ui/widgets';
import { cardDesc, formatCardValue, type CardOffer } from '../systems/MutationSystem';

export interface CardSelectData {
  title?: string;
  offers: (CardOffer & { owned: number })[];
  onPick: (index: number) => void;
  rerolls?: number;
  onReroll?: () => void;
}

/** 三選一突變卡：每張有稀有度，越稀有數值越高 */
export class CardSelectScene extends Phaser.Scene {
  private picked = false;

  constructor() {
    super('CardSelect');
  }

  create(data: CardSelectData): void {
    this.picked = false;
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x05030a, 0.8).setInteractive();
    goldify(this.add.text(GAME_W / 2, 90, data.title ?? '突變！', { fontFamily: FONT, fontSize: '46px' })).setOrigin(0.5);
    this.add.text(GAME_W / 2, 145, '選擇一張突變卡', { fontFamily: FONT, fontSize: '24px', color: COLORS.text }).setOrigin(0.5);

    guardInput(this);
    const pickIt = (i: number) => {
      if (this.picked) return;
      this.picked = true;
      this.scene.stop();
      data.onPick(i);
    };
    const cards: { card: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Rectangle; rc: number; rarity: number; art: boolean }[] = [];
    const hint = this.add.text(GAME_W / 2, 624, '點卡片查看，再點一次確認選擇', {
      fontFamily: FONT, fontSize: '20px', color: '#c9c9c9',
    }).setOrigin(0.5);
    const picker = new ConfirmPicker((i, prev) => {
      if (prev >= 0) {
        const p = cards[prev];
        p.bg.setStrokeStyle(p.art ? 0 : p.rarity >= 2 ? 6 : 4, p.rc, p.art ? 0 : 1);
        this.tweens.add({ targets: p.card, scale: 1, duration: 120 });
      }
      const c = cards[i];
      c.bg.setStrokeStyle(c.art ? 4 : 8, c.art ? 0xffe7a0 : 0xffffff, 1);
      this.tweens.add({ targets: c.card, scale: 1.08, duration: 140, ease: 'Back.Out' });
      hint.setText(`再點一次「${data.offers[i].def.name}」確認`).setColor('#ffd166');
      Sound.play('card');
    });

    data.offers.forEach((o, i) => {
      const x = GAME_W / 2 + (i - 1) * 400;
      const y = 400;
      const rar = RARITY[o.rarity];
      const rc = hexToInt(rar.color);
      const art = isArtTexture(this, 'ui_dialog');
      // 黃銅木框：九宮格拉伸，稀有度色線留在框內當選取提示
      const frame = art ? new Frame(this, 'ui_dialog', 0, -22, 384, 460) : this.add.rectangle(0, 0, 1, 1, 0, 0);
      // 有美術框時：選取框剛好貼著木頭區（inner），平常不畫線
      const inner = frame instanceof Frame ? new Phaser.Geom.Rectangle(frame.inner.x, frame.y + frame.inner.y, frame.inner.width, frame.inner.height) : undefined;
      const bg = inner
        ? this.add.rectangle(inner.centerX, inner.centerY, inner.width + 6, inner.height + 6, 0, 0).setStrokeStyle(0, rc, 0)
        : this.add.rectangle(0, 0, 370, 380, COLORS.panel, 1).setStrokeStyle(o.rarity >= 2 ? 5 : 3, rc, 1);
      const tx = inner ? inner.width / 2 - 10 : 160;
      const band = this.add.rectangle(0, -182, 370, 16, rc, art ? 0 : 1);
      const iconBg = this.add.circle(0, -90, 58, 0x3a2f45).setStrokeStyle(3, rc, 1);
      const icon = iconOrText(this, 0, -90, `mut_${o.def.id}`, o.def.icon, 92, rar.color);
      const rarity = this.add.text(-tx, art ? -132 : -150, rar.name, { fontFamily: FONT, fontSize: '19px', color: rar.color, fontStyle: 'bold' }).setOrigin(0, 0.5);
      const owned = this.add.text(tx, art ? -132 : -150, o.owned > 0 ? `已有 ${formatCardValue(o.def, o.owned)}` : 'NEW', {
        fontFamily: FONT, fontSize: '17px', color: o.owned > 0 ? '#7ed4ff' : '#ffd166',
      }).setOrigin(1, 0.5);
      const name = this.add.text(0, 6, o.def.name, { fontFamily: FONT, fontSize: '34px', color: '#ffffff', fontStyle: 'bold' }).setOrigin(0.5);
      const desc = this.add.text(0, 90, cardDesc(o.def, o.value), {
        fontFamily: FONT, fontSize: '22px', color: '#e8e0f0', align: 'center', wordWrap: { width: tx * 2 - 10, useAdvancedWrap: true }, lineSpacing: 6,
      }).setOrigin(0.5);
      fitText(name, tx * 2 - 10, 48, 20);
      fitText(desc, tx * 2 - 10, inner ? inner.bottom - 58 : 120, 14);
      const card = this.add.container(x, y, [frame, bg, band, iconBg, icon, rarity, owned, name, desc])
        .setSize(370, 380).setInteractive({ useHandCursor: true });
      card.setScale(0.8).setAlpha(0);
      this.tweens.add({ targets: card, scale: 1, alpha: 1, delay: 120 * i, duration: 220, ease: 'Back.Out' });
      if (o.rarity >= 2 && !inner) this.tweens.add({ targets: bg, alpha: 0.85, duration: 500, yoyo: true, repeat: -1 });
      card.on('pointerup', () => picker.tap(i, () => pickIt(i), this));
      cards.push({ card, bg, rc, rarity: o.rarity, art: !!inner });
    });

    if (data.rerolls && data.onReroll) {
      textButton(this, GAME_W / 2, 668, 260, 56, `🎲 重抽（剩 ${data.rerolls}）`, () => {
        if (!this.picked) {
          this.picked = true;
          data.onReroll!();
        }
      });
    }
    this.input.keyboard?.on('keydown', (e: KeyboardEvent) => {
      const n = Number(e.key);
      if (n >= 1 && n <= data.offers.length) picker.tap(n - 1, () => pickIt(n - 1), this);
    });
  }
}
