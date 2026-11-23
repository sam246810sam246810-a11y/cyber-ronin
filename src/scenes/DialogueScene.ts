import Phaser from 'phaser';
import { FONT, GAME_H, GAME_W, SAFE_X } from '../config';
import { SPEAKER_NAME, type Speaker } from '../data/story';
import { Sound } from '../systems/SoundSystem';
import { goldify } from '../ui/textStyle';
import { Frame, fitText } from '../ui/frame';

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
    const boxH = 200;
    const boxY = GAME_H - boxH / 2 - 16;
    const portraitL = this.add.image(SAFE_X + 170, boxY - 40, 'por_apprentice').setOrigin(0.5, 1).setVisible(false);
    const portraitR = this.add.image(GAME_W - SAFE_X - 170, boxY - 40, 'por_merchant').setOrigin(0.5, 1).setVisible(false);
    // 對話框：文字一律放在木頭區（inner）裡；說話者名字放在框左上角的小名牌上
    const box = new Frame(this, 'ui_dialog', GAME_W / 2, boxY, boxW, boxH, 0.46);
    const inner = new Phaser.Geom.Rectangle(box.x + box.inner.x, box.y + box.inner.y, box.inner.width, box.inner.height);
    const plateY = box.y - boxH / 2 + 4;
    const plate = new Frame(this, 'ui_nameplate', 0, plateY, 200, 46, 0.5);
    const name = goldify(this.add.text(0, plateY, '', { fontFamily: FONT, fontSize: '22px' })).setOrigin(0.5);
    const text = this.add.text(inner.x + 8, inner.y + 10, '', {
      fontFamily: FONT, fontSize: '22px', color: '#fff4dc', lineSpacing: 8, wordWrap: { width: inner.width - 16, useAdvancedWrap: true },
    });
    const more = this.add.text(inner.right - 10, inner.bottom - 8, '▼', { fontSize: '18px', color: '#ffd166' }).setOrigin(1, 1);
    this.tweens.add({ targets: more, y: inner.bottom - 2, duration: 400, yoyo: true, repeat: -1 });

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
      name.setFontSize(22).setText(SPEAKER_NAME[who]);
      goldify(name);
      fitText(name, 300);
      const pw = name.width + 56;
      plate.resize(pw, 46);
      // 名牌靠在說話者那一側
      const px = right ? inner.right - pw / 2 : inner.x + pw / 2;
      plate.setX(px);
      name.setX(px);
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
