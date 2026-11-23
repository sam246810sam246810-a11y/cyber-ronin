import Phaser from 'phaser';
import { iconOrText } from './icons';
import { hasIcon, isArtTexture } from '../utils';
import { goldify, paletteFor } from './textStyle';
import { Frame, fitText } from './frame';
import { ARENA, COLORS, DEPTH, FONT, GAME_W, RARITY, RIGHT, SAFE_X } from '../config';

const RARITY_COLORS = RARITY.map((r) => r.color);
/** 左上框的框線縮放 */
const HUD_K = 0.5;
import type { Player } from '../entities/Player';
import { formatTime } from '../utils';

/** 頂部 HUD：愛心、波數、時間、暫停、Boss 血條、橫幅、提示 */
export class HUD {
  private hearts: Phaser.GameObjects.Image[] = [];
  private waveText: Phaser.GameObjects.Text;
  private timeText: Phaser.GameObjects.Text;
  private bossBar: Phaser.GameObjects.Graphics;
  private coinText: Phaser.GameObjects.Text;
  private coinIcon!: Phaser.GameObjects.Image;
  private sandText!: Phaser.GameObjects.Text;
  private hpPill!: Phaser.GameObjects.Graphics;
  private hpPanel?: Frame;
  /** 左上框內容的左上角 */
  private ix = 0;
  private iy = 0;
  private sandIcon?: Phaser.GameObjects.Image;
  private infoPlate?: Frame;
  private bossFrame?: Phaser.GameObjects.Image;
  private toastFrame?: Frame;
  private dangerText: Phaser.GameObjects.Text;
  private bossName: Phaser.GameObjects.Text;
  private banner: Phaser.GameObjects.Text;
  private toast: Phaser.GameObjects.Container;
  private toastText: Phaser.GameObjects.Text;
  private toastSub: Phaser.GameObjects.Text;
  private toastBg: Phaser.GameObjects.Rectangle;

  constructor(private scene: Phaser.Scene, maxHp: number, onPause: () => void) {
    // 左上：血量＋金幣（半透明膠囊底，疊在地圖上）
    this.hpPill = scene.add.graphics().setDepth(DEPTH.ui - 1);
    const plaque = isArtTexture(scene, 'ui_hud_plaque') ? 'ui_hud_plaque' : isArtTexture(scene, 'ui_panel') ? 'ui_panel' : undefined;
    if (plaque) {
      // 黃銅木頭面板（九宮格拉伸，角落花紋不變形）
      this.hpPanel = new Frame(scene, plaque, 0, 0, 220, 100, HUD_K).setDepth(DEPTH.ui - 1).setAlpha(0.95);
    }
    // 右上：暫停
    const pause = scene.add.container(RIGHT - 44, 44, isArtTexture(scene, 'ui_pause')
      ? [scene.add.image(0, 0, 'ui_pause').setDisplaySize(62, 62)]
      : [
        scene.add.circle(0, 0, 28, 0x120d18, 0.6).setStrokeStyle(2, COLORS.accent, 0.6),
        scene.add.rectangle(-7, 0, 6, 22, 0xffffff),
        scene.add.rectangle(7, 0, 6, 22, 0xffffff),
      ]).setDepth(DEPTH.ui).setSize(60, 60).setInteractive({ useHandCursor: true });
    pause.on('pointerdown', onPause);

    this.coinIcon = scene.add.image(0, 0, 'coin').setDisplaySize(22, 22).setDepth(DEPTH.ui);
    this.coinText = scene.add.text(0, 0, '0', {
      fontFamily: FONT, fontSize: '21px', color: '#ffd166', fontStyle: 'bold', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0, 0.5).setDepth(DEPTH.ui);
    this.sandText = scene.add.text(0, 0, '', {
      fontFamily: FONT, fontSize: '18px', color: '#9fe3ff', fontStyle: 'bold', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0, 0.5).setDepth(DEPTH.ui);
    if (hasIcon(scene, 'sand')) this.sandIcon = scene.add.image(0, 0, 'icons', 'sand').setDisplaySize(22, 22).setDepth(DEPTH.ui).setVisible(false);
    this.ensureHearts(maxHp);
    // 小地圖下方的小字：樓層＋危險度
    this.waveText = scene.add.text(RIGHT - 12, 0, '', {
      fontFamily: FONT, fontSize: '15px', color: '#e8e0f0', stroke: '#000', strokeThickness: 3,
    }).setOrigin(1, 0).setDepth(DEPTH.ui);
    this.timeText = scene.add.text(0, 0, '').setVisible(false);
    this.dangerText = scene.add.text(RIGHT - 12, 0, '', {
      fontFamily: FONT, fontSize: '14px', color: '#c9c9c9', fontStyle: 'bold', stroke: '#000', strokeThickness: 3,
    }).setOrigin(1, 0).setDepth(DEPTH.ui);
    this.bossBar = scene.add.graphics().setDepth(DEPTH.ui);
    if (isArtTexture(scene, 'ui_boss_frame')) {
      this.bossFrame = scene.add.image(GAME_W / 2, 54, 'ui_boss_frame').setDisplaySize(700, 103).setDepth(DEPTH.ui + 1).setVisible(false);
    }
    this.bossName = scene.add.text(GAME_W / 2, 30, '', {
      fontFamily: FONT, fontSize: '16px', color: '#ffd1ec', stroke: '#000', strokeThickness: 3,
    }).setOrigin(0.5).setDepth(DEPTH.ui + 1);

    this.banner = goldify(scene.add.text(GAME_W / 2, ARENA.y + ARENA.h * 0.38, '貓', {
      fontFamily: FONT, fontSize: '56px',
    })).setOrigin(0.5).setDepth(DEPTH.overlay).setAlpha(0);

    const toastBg = this.toastBg = scene.add.rectangle(0, 0, 720, 96, 0x2a1a3a, 0.95).setStrokeStyle(3, COLORS.gold, 1);
    this.toastText = scene.add.text(0, -24, '', {
      fontFamily: FONT, fontSize: '26px', color: '#ffd166', fontStyle: 'bold',
    }).setOrigin(0.5);
    this.toastSub = scene.add.text(0, 18, '', {
      fontFamily: FONT, fontSize: '16px', color: '#ffffff', align: 'center',
      wordWrap: { width: 680, useAdvancedWrap: true }, lineSpacing: 2,
    }).setOrigin(0.5);
    const items: Phaser.GameObjects.GameObject[] = [toastBg, this.toastText, this.toastSub];
    if (isArtTexture(scene, 'ui_notice')) {
      this.toastFrame = new Frame(scene, 'ui_notice', 0, 0, 760, 150, 0.42);
      toastBg.setVisible(false);
      items.unshift(this.toastFrame);
    }
    this.toast = scene.add.container(GAME_W / 2, 120, items)
      .setDepth(DEPTH.overlay).setAlpha(0);
  }

  /** 小地圖底部的 y，樓層字跟在下面 */
  setInfoY(y: number): void {
    if (isArtTexture(this.scene, 'ui_nameplate')) {
      // 樓層＋危險度放在黃銅小名牌上，置中對齊小地圖
      if (!this.infoPlate) {
        this.infoPlate = new Frame(this.scene, 'ui_nameplate', 0, 0, 160, 60, 0.6).setDepth(DEPTH.ui - 1);
        this.waveText.setOrigin(0.5, 0);
        this.dangerText.setOrigin(0.5, 0);
      }
      const cxp = RIGHT - 18 - 84;
      this.infoPlate.setPosition(cxp, y + 30);
      const inner = this.infoPlate.inner;
      fitText(this.waveText, inner.width, 22, 11);
      fitText(this.dangerText, inner.width, 20, 11);
      const top = y + 30 + inner.centerY - (this.waveText.height + this.dangerText.height) / 2;
      this.waveText.setPosition(cxp, top);
      this.dangerText.setPosition(cxp, top + this.waveText.height);
      return;
    }
    this.waveText.setY(y + 4);
    this.dangerText.setY(y + 24);
  }

  private relicIcons: Phaser.GameObjects.GameObject[] = [];
  private lastMaxHp = 5;

  /** 左上膠囊內的聖物圖示列 */
  setRelics(relics: { id: string; icon: string; rarity: number }[]): void {
    this.relicIcons.forEach((o) => o.destroy());
    this.relicIcons = [];
    this.relicCount = relics.length;
    this.layoutTopLeft(this.lastMaxHp);
    const rows = Math.ceil(this.lastMaxHp / 7);
    const y = this.iy + rows * 30 + 28 + 16;
    relics.forEach((r, i) => {
      const x = this.ix + 14 + i * 30;
      const c = parseInt(RARITY_COLORS[r.rarity].replace('#', ''), 16);
      this.relicIcons.push(
        this.scene.add.circle(x, y, 13, c, 0.35).setStrokeStyle(2, c, 1).setDepth(DEPTH.ui),
        iconOrText(this.scene, x, y, `relic_${r.id}`, r.icon, 24).setDepth(DEPTH.ui + 1),
      );
    });
  }

  private relicCount = 0;

  /** 大廳：只顯示時之砂總數 */
  setLobbySand(n: number): void {
    if (this.sandIcon) {
      this.coinIcon.setTexture('icons', 'sand').setDisplaySize(24, 24);
      this.coinText.setText(`時之砂 ${n}`).setColor('#9fe3ff');
    } else {
      this.coinIcon.setVisible(false);
      this.coinText.setText(`⌛ 時之砂 ${n}`).setColor('#9fe3ff');
    }
    this.waveText.setText('');
    this.dangerText.setText('');
    this.layoutTopLeft(this.lastMaxHp);
  }

  /** 時之砂（本局） */
  setSand(n: number): void {
    this.sandText.setText(n ? (this.sandIcon ? String(n) : `⌛${n}`) : '');
    this.sandIcon?.setVisible(n > 0);
    this.layoutTopLeft(this.lastMaxHp);
  }

  private layoutTopLeft(maxHp: number): void {
    this.lastMaxHp = maxHp;
    const perRow = 7;
    const rows = Math.ceil(maxHp / perRow);
    this.hpPill.clear();
    // 框裡的內容：愛心（每排 7 顆）→ 金幣／時之砂 → 聖物
    const heartsW = Math.min(maxHp, perRow) * 29;
    const coinW = 28 + this.coinText.width + (this.sandText?.text ? 16 + 24 + this.sandText.width : 0);
    const cw = Math.max(heartsW, coinW, 30 * this.relicCount, 150);
    const ch = rows * 30 + 28 + (this.relicCount ? 32 : 0);
    const fx = SAFE_X + 6, fy = 4;
    if (this.hpPanel) {
      const { w, h } = Frame.sizeFor(this.scene, 'ui_hud_plaque', cw + 8, ch + 8, HUD_K);
      this.hpPanel.resize(w, h).setPosition(fx + w / 2, fy + h / 2);
      this.ix = this.hpPanel.x + this.hpPanel.inner.x + 4;
      this.iy = this.hpPanel.y + this.hpPanel.inner.y + 4;
    } else {
      this.ix = SAFE_X + 18;
      this.iy = 14;
      this.hpPill.fillStyle(0x120d18, 0.5).fillRoundedRect(this.ix - 8, this.iy - 6, cw + 16, ch + 12, 14);
    }
    this.hearts.forEach((h, i) => h.setPosition(this.ix + 13 + (i % perRow) * 29, this.iy + 12 + Math.floor(i / perRow) * 30));
    const coinY = this.iy + rows * 30 + 14;
    this.coinIcon.setPosition(this.ix + 11, coinY);
    this.coinText.setPosition(this.ix + 26, coinY);
    const sx = this.ix + 26 + this.coinText.width + 16;
    if (this.sandIcon) {
      this.sandIcon.setPosition(sx + 12, coinY);
      this.sandText?.setPosition(sx + 26, coinY);
    } else this.sandText?.setPosition(sx, coinY);
  }

  /** 最大血量會成長，最多 14 顆，每排 7 顆 */
  private ensureHearts(n: number): void {
    if (this.hearts.length >= n) return;
    while (this.hearts.length < n) {
      const i = this.hearts.length;
      this.hearts.push(this.scene.add.image(SAFE_X + 30 + (i % 7) * 29, 30 + Math.floor(i / 7) * 32, 'heart')
        .setDepth(DEPTH.ui).setDisplaySize(25, 23));
    }
    this.layoutTopLeft(n);
  }

  update(player: Player, label: string, time: number, boss?: { hp: number; maxHp: number; name: string; alive: boolean }): void {
    this.ensureHearts(player.maxHp);
    this.hearts.forEach((h, i) => h.setVisible(i < player.maxHp).setAlpha(i < player.hp ? 1 : 0.2));
    this.waveText.setText(label);
    this.infoPlate?.setVisible(!!label);
    this.timeText.setText(formatTime(time));

    this.bossBar.clear();
    this.bossFrame?.setVisible(!!(boss && boss.alive));
    if (boss && boss.alive && this.bossFrame) {
      // 血條畫在黃銅框的凹槽裡（骷髏頭在左）
      const W = 700, x = GAME_W / 2 - W / 2 + W * 0.115, w = W * 0.85, y = 54 - 9;
      const ratio = Math.max(0, boss.hp / boss.maxHp);
      this.bossBar.fillStyle(0x1a0a10, 1).fillRect(x, y, w, 18);
      this.bossBar.fillStyle(0xb0204a, 1).fillRect(x, y, w * ratio, 18);
      this.bossBar.fillStyle(0xff6a8a, 1).fillRect(x, y, w * ratio, 6);
      this.bossName.setY(92).setText(`${boss.name}  ${Math.ceil(boss.hp)}/${boss.maxHp}`);
    } else if (boss && boss.alive) {
      const w = 640;
      const x = (GAME_W - w) / 2;
      const y = 44;
      this.bossBar.fillStyle(0x000000, 0.7).fillRect(x - 2, y, w + 4, 22);
      this.bossBar.fillStyle(0xd03a8a, 1).fillRect(x, y + 2, w * (boss.hp / boss.maxHp), 18);
      this.bossName.setText(`${boss.name}  ${Math.ceil(boss.hp)}/${boss.maxHp}`);
    } else {
      this.bossName.setText('');
    }
  }

  private dangerShown = '';

  /** 危險度：敵人血量倍率與每擊傷害 */
  setDanger(hpMul: number, dmg: number): void {
    const t = `☠ ×${hpMul < 10 ? hpMul.toFixed(1) : Math.round(hpMul)}${dmg > 1 ? `　💔${dmg}` : ''}`;
    if (t === this.dangerShown) return;
    this.dangerShown = t;
    this.dangerText.setText(t).setColor(hpMul >= 6 ? '#ff5a6a' : hpMul >= 3 ? '#ffb86b' : '#c9c9c9');
  }

  setCoins(n: number): void {
    if (this.coinText.text === String(n)) return;
    this.coinText.setText(String(n));
    this.layoutTopLeft(this.lastMaxHp);
  }

  showBanner(text: string): void {
    this.banner.setText(text).setAlpha(0).setScale(0.6);
    this.scene.tweens.killTweensOf(this.banner);
    this.scene.tweens.add({
      targets: this.banner, alpha: 1, scale: 1, duration: 250, ease: 'Back.Out',
      onComplete: () => this.scene.tweens.add({ targets: this.banner, alpha: 0, delay: 900, duration: 300 }),
    });
  }

  /** 提示框：依文字決定框寬，標題、說明都放在木頭區裡面 */
  private layoutToast(title: string, sub: string, color?: string): void {
    const f = this.toastFrame!;
    const maxInner = Math.min(900, GAME_W - 160);
    this.toastText.setFontSize(26).setText(title);
    goldify(this.toastText, paletteFor(color ?? '#ffd166'), 5);
    this.toastSub.setFontSize(17).setWordWrapWidth(maxInner, true).setText(sub);
    fitText(this.toastText, maxInner);
    const innerW = Math.max(420, Math.min(maxInner, Math.max(this.toastText.width, this.toastSub.width) + 30));
    this.toastSub.setWordWrapWidth(innerW, true);
    fitText(this.toastSub, innerW, 48, 13);
    const gap = sub ? 6 : 0;
    const innerH = this.toastText.height + (sub ? gap + this.toastSub.height : 0);
    const { w, h } = Frame.sizeFor(this.scene, 'ui_notice', innerW, innerH + 10, 0.42);
    f.resize(w, h);
    const top = f.inner.y + (f.inner.height - innerH) / 2;
    this.toastText.setOrigin(0.5, 0).setPosition(f.inner.centerX, top);
    this.toastSub.setOrigin(0.5, 0).setPosition(f.inner.centerX, top + this.toastText.height + gap).setVisible(!!sub);
  }

  /** color：稀有度顏色（有傳入時加粗外框並延長顯示） */
  showToast(title: string, sub: string, color?: string): void {
    const legendary = !!color;
    const c = color ? parseInt(color.replace('#', ''), 16) : COLORS.gold;
    if (this.toastFrame) {
      this.layoutToast(title, sub, color);
    } else {
      this.toastBg.setStrokeStyle(legendary ? 5 : 3, c, 1);
      this.toastBg.setFillStyle(0x1e1428, 0.96);
      this.toastText.setColor(color ?? '#ffd166');
    }
    if (!this.toastFrame) {
      this.toastText.setText(title);
      this.toastSub.setText(sub);
    }
    this.scene.tweens.killTweensOf(this.toast);
    this.toast.setAlpha(0).setY(100);
    this.scene.tweens.add({
      targets: this.toast, alpha: 1, y: 124, duration: 250, ease: 'Back.Out',
      onComplete: () => this.scene.tweens.add({ targets: this.toast, alpha: 0, delay: legendary ? 2400 : 1400, duration: 300 }),
    });
  }
}
