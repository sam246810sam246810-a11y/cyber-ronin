import Phaser from 'phaser';
import { isArtTexture } from '../utils';

/**
 * 黃銅木框：九宮格框＋正中間的沙漏／寶石裝飾（原比例貼回去，不會被拉歪），
 * 並且知道「框裡面木頭的範圍」（inner），文字一律放在 inner 裡面。
 *
 * 數字都是原圖像素：
 *   ins：九宮格四邊不拉伸的範圍（要包住角落花紋）
 *   pad：從圖邊到可以放字的木頭區（避開邊框、角落花紋）
 */
interface Spec {
  ins: [number, number, number, number];
  pad: [number, number, number, number];
  plain?: string;
  ornT?: string;
  ornB?: string;
}

export const FRAME_SPECS: Record<string, Spec> = {
  ui_dialog: { ins: [100, 100, 142, 106], pad: [62, 62, 96, 56], plain: 'ui_dialog_plain', ornT: 'ui_dialog_ornT', ornB: 'ui_dialog_ornB' },
  ui_notice: { ins: [96, 96, 116, 82], pad: [56, 56, 80, 52], plain: 'ui_notice_plain', ornT: 'ui_notice_ornT', ornB: 'ui_notice_ornB' },
  ui_hud_plaque: { ins: [72, 72, 42, 52], pad: [46, 46, 18, 44], plain: 'ui_hud_plaque_plain', ornB: 'ui_hud_plaque_ornB' },
  ui_nameplate: { ins: [42, 42, 24, 24], pad: [26, 26, 10, 12] },
  ui_gold_btn: { ins: [80, 80, 34, 34], pad: [46, 46, 22, 26] },
};

export class Frame extends Phaser.GameObjects.Container {
  /** 可以放字的範圍（相對於框中心的區域座標） */
  inner = new Phaser.Geom.Rectangle();
  private slice: Phaser.GameObjects.NineSlice | Phaser.GameObjects.Rectangle;
  private ornT?: Phaser.GameObjects.Image;
  private ornB?: Phaser.GameObjects.Image;
  private spec?: Spec;

  /**
   * @param scale 框線、花紋的縮放（1 = 原圖大小）。預設依高度自動選，讓框線粗細一致。
   */
  constructor(scene: Phaser.Scene, private key: string, x: number, y: number, w: number, h: number, private k?: number) {
    super(scene, x, y);
    const spec = FRAME_SPECS[key];
    const art = isArtTexture(scene, key);
    if (art && spec) {
      this.spec = spec;
      const tex = spec.plain && isArtTexture(scene, spec.plain) ? spec.plain : key;
      const [l, r, t, b] = spec.ins;
      this.slice = scene.add.nineslice(0, 0, tex, undefined, 10, 10, l, r, t, b);
      if (tex !== key) {
        if (spec.ornT && isArtTexture(scene, spec.ornT)) this.ornT = scene.add.image(0, 0, spec.ornT).setOrigin(0.5, 0);
        if (spec.ornB && isArtTexture(scene, spec.ornB)) this.ornB = scene.add.image(0, 0, spec.ornB).setOrigin(0.5, 1);
      }
    } else if (art) {
      this.slice = scene.add.nineslice(0, 0, key, undefined, 10, 10, 30, 30, 20, 20);
    } else {
      this.slice = scene.add.rectangle(0, 0, 10, 10, 0x1e1428, 0.94).setStrokeStyle(3, 0xffd166);
    }
    this.add([this.slice, ...(this.ornT ? [this.ornT] : []), ...(this.ornB ? [this.ornB] : [])]);
    scene.add.existing(this);
    this.resize(w, h);
  }

  /** 改變框的大小（文字長度變了時用） */
  resize(w: number, h: number): this {
    const spec = this.spec;
    if (!spec || !(this.slice instanceof Phaser.GameObjects.NineSlice)) {
      this.slice.setSize(w, h);
      if (this.slice instanceof Phaser.GameObjects.Rectangle) this.slice.setDisplaySize(w, h);
      this.inner.setTo(-w / 2 + 14, -h / 2 + 8, w - 28, h - 16);
      this.setSize(w, h);
      return this;
    }
    const src = this.scene.textures.get(this.key).getSourceImage() as HTMLImageElement;
    // 自動縮放：讓框的高度約等於原圖高度 × k，但不小到角落花紋重疊
    const [l, r, t, b] = spec.ins;
    let k = this.k ?? Math.min(1, h / src.height);
    k = Math.min(k, w / (l + r + 4), h / (t + b + 4));
    this.slice.setSize(w / k, h / k).setScale(k);
    this.ornT?.setScale(k).setPosition(0, -h / 2);
    this.ornB?.setScale(k).setPosition(0, h / 2);
    const [pl, pr, pt, pb] = spec.pad;
    this.inner.setTo(-w / 2 + pl * k, -h / 2 + pt * k, w - (pl + pr) * k, h - (pt + pb) * k);
    this.setSize(w, h);
    return this;
  }

  /** inner 在世界座標的中心 */
  get innerCenterX(): number {
    return this.x + this.inner.centerX;
  }

  get innerCenterY(): number {
    return this.y + this.inner.centerY;
  }

  /** 要讓 inner 至少有這麼大，框要多大（用在依文字長度決定框的大小） */
  static sizeFor(scene: Phaser.Scene, key: string, innerW: number, innerH: number, k: number): { w: number; h: number } {
    const spec = FRAME_SPECS[key];
    if (!spec || !isArtTexture(scene, key)) return { w: innerW + 28, h: innerH + 16 };
    const [pl, pr, pt, pb] = spec.pad;
    return { w: innerW + (pl + pr) * k, h: innerH + (pt + pb) * k };
  }
}

/**
 * 文字縮到放得進 maxW × maxH：先試原本字級，太大就一級一級縮（最小 minSize）。
 * 有自動換行的文字會用 maxW 當換行寬度。
 */
export function fitText(t: Phaser.GameObjects.Text, maxW: number, maxH = Infinity, minSize = 12): Phaser.GameObjects.Text {
  let size = parseInt(String(t.style.fontSize), 10) || 20;
  const wraps = !!t.style.wordWrapWidth;
  if (wraps) t.setWordWrapWidth(maxW, true);
  while (size > minSize && (t.width > maxW + 0.5 || t.height > maxH + 0.5)) {
    size -= 1;
    t.setFontSize(size);
  }
  return t;
}
