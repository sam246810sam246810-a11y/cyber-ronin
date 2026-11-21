import Phaser from 'phaser';
import { FONT, GAME_H, GAME_W, SAFE_X } from '../config';
import { SPEAKER_NAME, type Speaker } from '../data/story';
import { Sound } from '../systems/SoundSystem';
import { goldify } from '../ui/textStyle';
import { isArtTexture } from '../utils';

export interface DialogueData {
  lines: [Speaker, string][];
  onDone?: () => void;
}

/**
 * 對話：下方黃銅木框＋說話者立繪（左右交替），打字機效果，點一下顯示全文、再點下一句。
 */
export class DialogueScene extends Phaser.Scene {
  constructor() {
    super('Dialogue');
  }

  create(d: DialogueData): void {
    let idx = 0;
    let shown = 0;
    let full = '';
    this.add.rectangle(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H, 0x05030a, 0.35).setInteractive();
    const boxW = Math.min(1100, GAME_W - 80);
    const boxY = GAME_H - 120;
    const portraitL = this.add.image(SAFE_X + 170, boxY - 40, 'por_apprentice').setOrigin(0.5, 1).setVisible(false);
    const portraitR = this.add.image(GAME_W - SAFE_X - 170, boxY - 40, 'por_merchant').setOrigin(0.5, 1).setVisible(false);
    if (isArtTexture(this, 'ui_dialog')) {
      this.add.nineslice(GAME_W / 2, boxY, 'ui_dialog', undefined, boxW, 190, 70, 70, 60, 40);
    } else {
      this.add.rectangle(GAME_W / 2, boxY, boxW, 180, 0x1e1428, 0.96).setStrokeStyle(3, 0xffd166);
    }
    const name = goldify(this.add.text(GAME_W / 2 - boxW / 2 + 60, boxY - 58, '', { fontFamily: FONT, fontSize: '24px' })).setOrigin(0, 0.5);
    const text = this.add.text(GAME_W / 2 - boxW / 2 + 60, boxY - 30, '', {
      fontFamily: FONT, fontSize: '22px', color: '#fff4dc', lineSpacing: 8, wordWrap: { width: boxW - 120, useAdvancedWrap: true },
    });
    const more = this.add.text(GAME_W / 2 + boxW / 2 - 50, boxY + 60, '▼', { fontSize: '20px', color: '#ffd166' }).setOrigin(0.5);
    this.tweens.add({ targets: more, y: boxY + 52, duration: 400, yoyo: true, repeat: -1 });

    const show = () => {
      const [who, line] = d.lines[idx];
      // 商人在右邊、貓咪們在左邊；說話的那位亮起、另一位變暗
      const right = who === 'merchant';
      const active = right ? portraitR : portraitL;
      const other = right ? portraitL : portraitR;
      const key = `por_${who}`;
      if (this.textures.exists(key)) {
        active.setTexture(key).setVisible(true).clearTint().setAlpha(1);
        active.setScale(330 / active.height);
        this.tweens.add({ targets: active, y: { from: boxY - 30, to: boxY - 40 }, duration: 180, ease: 'Back.Out' });
      }
      if (other.visible) other.setTint(0x605868).setAlpha(0.85);
      name.setText(SPEAKER_NAME[who]);
      full = line;
      shown = 0;
      text.setText('');
      more.setVisible(false);
      Sound.play('card');
    };
    this.time.addEvent({
      delay: 28, loop: true, callback: () => {
        if (shown >= full.length) return;
        shown++;
        text.setText(full.slice(0, shown));
        if (shown >= full.length) more.setVisible(true);
      },
    });
    const advance = () => {
      if (shown < full.length) {
        shown = full.length;
        text.setText(full);
        more.setVisible(true);
        return;
      }
      idx++;
      if (idx >= d.lines.length) {
        this.scene.stop();
        this.scene.resume('Game');
        d.onDone?.();
        return;
      }
      show();
    };
    this.input.on('pointerup', advance);
    this.input.keyboard?.on('keydown', advance);
    show();
  }
}
