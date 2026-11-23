import Phaser from 'phaser';
import { Frame, fitText } from '../ui/frame';
import { FONT, GAME_H, GAME_W, RIGHT } from '../config';
import { CURSES, CurseStore, SAND_PER_HEAT } from '../systems/CurseStore';
import { Sound } from '../systems/SoundSystem';
import { goldify } from '../ui/textStyle';
import { ConfirmPicker, guardInput, textButton } from '../ui/widgets';
import { hasIcon, isArtTexture } from '../utils';

/** 詛咒契約：點一下看說明，再點一下等級 +1（到頂歸零） */
export class CurseScene extends Phaser.Scene {
  constructor() {
    super('Curse');
  }

  create(): void {
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x0a0306, 0.86).setInteractive();
    if (isArtTexture(this, 'obj_pact')) {
      const img = this.add.image(140, GAME_H / 2 + 40, 'obj_pact').setAlpha(0.35);
      img.setScale(420 / img.height);
    }
    if (isArtTexture(this, 'ui_nameplate')) new Frame(this, 'ui_nameplate', GAME_W / 2, 40, 300, 62);
    goldify(this.add.text(GAME_W / 2, 40, '詛咒契約', { fontFamily: FONT, fontSize: '30px' }), 'red').setOrigin(0.5);
    const heatText = this.add.text(GAME_W / 2, 88, '', { fontFamily: FONT, fontSize: '20px', color: '#ffb0b8', fontStyle: 'bold' }).setOrigin(0.5);
    const refreshHeat = () => {
      const h = CurseStore.heat;
      heatText.setText(h ? `詛咒值 ${h}　→　結算時之砂 ×${(1 + SAND_PER_HEAT * h).toFixed(2)}` : '沒有任何詛咒（標準難度）');
    };
    refreshHeat();

    guardInput(this);
    const hint = this.add.text(GAME_W / 2, 630, '點詛咒查看，再點一次提升等級（滿級再點歸零）', {
      fontFamily: FONT, fontSize: '17px', color: '#c9b8c0',
    }).setOrigin(0.5);
    const rows: { bg: Phaser.GameObjects.Rectangle; pips: Phaser.GameObjects.Graphics; desc: Phaser.GameObjects.Text }[] = [];
    const art = isArtTexture(this, 'ui_hud_plaque');
    const drawRow = (i: number) => {
      const c = CURSES[i];
      const r = CurseStore.rank(c.id);
      const row = rows[i];
      row.pips.clear();
      for (let k = 0; k < c.max; k++) {
        row.pips.fillStyle(k < r ? 0xff4a5a : 0x3a2a30, 1).fillRoundedRect(k * 22, -8, 16, 16, 4);
      }
      row.desc.setText(r ? c.desc(r) : c.desc(1).replace(/^/, '（未啟用）'));
      row.desc.setColor(r ? '#ffd0d4' : '#8a7a80');
      fitText(row.desc.setFontSize(17), colW - 70, 24, 12);
      if (art) row.bg.setStrokeStyle(r ? 3 : 0, 0xff4a5a, r ? 0.9 : 0);
      else row.bg.setStrokeStyle(r ? 3 : 2, r ? 0xff4a5a : 0x5a3a44, 1);
    };
    const picker = new ConfirmPicker((i, prev) => {
      if (prev >= 0) rows[prev].bg.setFillStyle(0x1c0e12, art ? 0 : 0.95);
      rows[i].bg.setFillStyle(0x5a1820, art ? 0.45 : 0.98);
      hint.setText(`再點一次提升「${CURSES[i].name}」（每級 +${CURSES[i].heat} 詛咒值）`).setColor('#ffd166');
      Sound.play('card');
    });
    const colW = Math.min(560, (GAME_W - 120) / 2);
    CURSES.forEach((c, i) => {
      const col = i % 2;
      const x = GAME_W / 2 + (col ? 1 : -1) * (colW / 2 + 12);
      const y = 160 + Math.floor(i / 2) * 104;
      // 黃銅木牌：名稱、說明、等級點都放在木頭區（inner）裡
      const plate = art ? new Frame(this, 'ui_hud_plaque', 0, 0, colW, 96, 0.42) : undefined;
      const inner = plate ? plate.inner : new Phaser.Geom.Rectangle(-colW / 2 + 8, -41, colW - 16, 82);
      const bg = this.add.rectangle(inner.centerX, inner.centerY, inner.width + 4, inner.height + 4, 0x1c0e12, art ? 0 : 0.95);
      const name = goldify(this.add.text(inner.x + 14, inner.y + 18, c.name, { fontFamily: FONT, fontSize: '22px' }), 'red', 4).setOrigin(0, 0.5);
      const pips = this.add.graphics().setPosition(inner.right - 14 - c.max * 22 + 6, inner.y + 18);
      const desc = this.add.text(inner.x + 14, inner.bottom - 16, '', { fontFamily: FONT, fontSize: '17px', color: '#ffd0d4' }).setOrigin(0, 0.5);
      const box = this.add.container(x, y, [...(plate ? [plate] : []), bg, name, pips, desc]).setSize(colW, 96).setInteractive({ useHandCursor: true });
      rows.push({ bg, pips, desc });
      drawRow(i);
      box.on('pointerup', () => picker.tap(i, () => {
        CurseStore.cycle(c.id);
        drawRow(i);
        refreshHeat();
        this.cameras.main.shake(80, 0.003);
        Sound.play(CurseStore.rank(c.id) ? 'hit' : 'card');
      }, this));
    });
    textButton(this, GAME_W / 2 - 150, 680, 220, 50, '全部解除', () => {
      CurseStore.clearAll();
      CURSES.forEach((_, i) => drawRow(i));
      refreshHeat();
    });
    textButton(this, GAME_W / 2 + 150, 680, 220, 50, '關閉', () => {
      this.scene.stop();
      this.scene.resume('Game');
    }, 0x7a4fc0);
    if (hasIcon(this, 'back')) {
      this.add.image(RIGHT - 60, 52, 'icons', 'back').setDisplaySize(60, 60).setInteractive({ useHandCursor: true })
        .on('pointerup', () => {
          this.scene.stop();
          this.scene.resume('Game');
        });
    }
  }
}
