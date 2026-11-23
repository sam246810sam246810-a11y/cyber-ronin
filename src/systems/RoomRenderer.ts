import Phaser from 'phaser';
import { DEPTH, ySortDepth } from '../config';
import type { RegionTheme } from '../types';
import { WALL, type RoomLayout, type Rect } from './WorldSystem';
import type { Dir } from './DungeonSystem';

/**
 * 把 RoomLayout 畫出來（積木式拼接）：
 *   地板 → 後牆（含北拱門）→ 左右側牆（含側拱門）→ 走廊（盡頭漸暗）→ 牆塊／擺設／草叢（依 y 前後排序）→ 下緣矮樹籬
 * 各區積木 key 以 `${kit}_wall_back` 這種格式命名；沒有載入時退回程式畫的色塊，照樣能玩。
 */
export class RoomRenderer {
  private objs: Phaser.GameObjects.GameObject[] = [];
  private barriers: Phaser.GameObjects.GameObject[] = [];

  constructor(private scene: Phaser.Scene) {}

  clear(): void {
    this.occluders = [];
    this.objs.forEach((o) => o.destroy());
    this.objs = [];
    this.clearBarriers();
  }

  private add<T extends Phaser.GameObjects.GameObject>(o: T): T {
    this.objs.push(o);
    return o;
  }

  private has(key: string): boolean {
    return this.scene.textures.exists(key);
  }

  /** tint：還沒有專屬積木的區域，先用溫室積木染成該區的色調 */
  build(l: RoomLayout, theme: RegionTheme, kit: string, tint?: number): void {
    this.clear();
    if (l.scene && this.has(l.scene.key)) {
      this.buildScene(l, tint);
      return;
    }
    const s = this.scene;
    s.cameras.main.setBackgroundColor('#08060c');
    const i = l.interior;
    const kitFloor = this.has(`${kit}_floor`) ? `${kit}_floor` : undefined;
    const floorKey = kitFloor ?? (theme.floorTex && this.has(theme.floorTex) ? theme.floorTex : undefined);

    // ---- 地板：內部＋走廊 ----
    const floorRect = (r: Rect, tint = 0xc8c8c8) => {
      if (floorKey) {
        // 積木地板用原色（區域色調在最後統一染）；舊的區域地板沿用原本的壓暗
        const ts = kitFloor ? 0.62 : 0.5;
        this.add(s.add.tileSprite(r.x, r.y, r.w, r.h, floorKey).setOrigin(0, 0).setDepth(DEPTH.floor - 2)
          .setTileScale(ts, ts).setTilePosition(r.x / ts, r.y / ts).setTint(kitFloor ? (r === i ? 0xffffff : 0xb0a8a8) : theme.floorTint ?? tint));
      } else {
        this.add(s.add.rectangle(r.x, r.y, r.w, r.h, Phaser.Display.Color.HexStringToColor(theme.floor).color).setOrigin(0, 0).setDepth(DEPTH.floor - 2));
      }
    };
    floorRect(i);
    for (const c of l.corridors) floorRect(c, 0x9a9090);
    const floorCount = kitFloor ? 0 : this.objs.length;

    // 走廊盡頭漸暗：暗示「那邊還有路」
    for (const c of l.corridors) this.corridorFog(c.dir, c);

    // ---- 後牆（北） ----
    const wallBack = `${kit}_wall_back`;
    const top = i.y - WALL.back;
    const left = i.x - WALL.side;
    const right = i.x + i.w + WALL.side;
    const north = l.corridors.find((c) => c.dir === 'n');
    const segs: [number, number][] = north
      ? [[left, north.x], [north.x + north.w, right]]
      : [[left, right]];
    for (const [a, b] of segs) {
      if (b - a <= 2) continue;
      if (this.has(wallBack)) {
        const tex = s.textures.get(wallBack).getSourceImage() as HTMLImageElement;
        const sc = WALL.back / tex.height;
        this.add(s.add.tileSprite(a, top, b - a, WALL.back, wallBack).setOrigin(0, 0).setTileScale(sc, sc)
          .setTilePosition(a / sc, 0).setDepth(DEPTH.floor - 1));
      } else {
        this.add(s.add.rectangle(a, top, b - a, WALL.back, 0x3a3340).setOrigin(0, 0).setDepth(DEPTH.floor - 1));
      }
    }
    if (north) {
      // 北拱門：立在走廊開口上，拱門下方就是通往下一間的走廊
      const key = `${kit}_arch_n`;
      if (this.has(key)) {
        this.add(s.add.image(north.x + north.w / 2, i.y + 8, key).setOrigin(0.5, 1).setDisplaySize(north.w + 120, WALL.back + 120)
          .setDepth(DEPTH.floor));
      }
    }

    // ---- 左右側牆 ----
    const sideKey = `${kit}_wall_side`;
    const sideTop = top;
    const sideBottom = i.y + i.h + WALL.bottom;
    for (const dir of ['w', 'e'] as Dir[]) {
      const x = dir === 'w' ? i.x - WALL.side : i.x + i.w;
      const door = l.corridors.find((c) => c.dir === dir);
      const parts: [number, number][] = door ? [[sideTop, door.y], [door.y + door.h, sideBottom]] : [[sideTop, sideBottom]];
      for (const [a, b] of parts) this.sideWall(x, a, WALL.side, b - a, sideKey, dir === 'e');
      if (door) {
        const key = `${kit}_arch_side`;
        if (this.has(key)) {
          const img = this.add(s.add.image(x + WALL.side / 2, door.y + door.h + 30, key).setOrigin(0.5, 1)
            .setDisplaySize(WALL.side + 70, door.h + 150).setDepth(ySortDepth(door.y + door.h)));
          if (dir === 'e') img.setFlipX(true);
        }
      }
    }

    // ---- 走廊兩側的牆 ----
    for (const c of l.corridors) {
      if (c.dir === 'n' || c.dir === 's') {
        this.sideWall(c.x - WALL.side, c.y, WALL.side, c.h, sideKey, false);
        this.sideWall(c.x + c.w, c.y, WALL.side, c.h, sideKey, true);
      } else {
        // 東西向走廊：上方是牆面、下方是矮牆
        const yTop = c.y - WALL.back * 0.7;
        if (this.has(wallBack)) {
          const tex = s.textures.get(wallBack).getSourceImage() as HTMLImageElement;
          const h = WALL.back * 0.7;
          const sc = h / tex.height;
          this.add(s.add.tileSprite(c.x, yTop, c.w, h, wallBack).setOrigin(0, 0).setTileScale(sc, sc).setDepth(DEPTH.floor - 1));
        }
        this.hedge(c.x, c.y + c.h, c.w, kit);
      }
    }

    // ---- 下緣矮樹籬（南），南門留缺口 ----
    const south = l.corridors.find((c) => c.dir === 's');
    const by = i.y + i.h;
    if (south) {
      this.hedge(left, by, south.x - left, kit);
      this.hedge(south.x + south.w, by, right - south.x - south.w, kit);
    } else this.hedge(left, by, right - left, kit);

    // ---- 牆塊（L 形、十字形、石柱大廳） ----
    const blockKey = `${kit}_wall_block`;
    for (const b of l.walls) {
      const lift = 70;
      if (this.has(blockKey)) {
        this.add(s.add.nineslice(b.x + b.w / 2, b.y + b.h, blockKey, undefined, b.w + 16, b.h + lift, 40, 40, 50, 60)
          .setOrigin(0.5, 1).setDepth(ySortDepth(b.y + b.h)));
      } else {
        this.add(s.add.rectangle(b.x, b.y - lift, b.w, b.h + lift, 0x4a4250).setOrigin(0, 0).setDepth(ySortDepth(b.y + b.h)));
      }
    }

    // ---- 擺設 ----
    for (const p of l.props) {
      const key = `${kit}_${p.kind}`;
      const b = p.box;
      const flat = p.kind === 'pond';
      if (this.has(key)) {
        const img = s.add.image(b.x + b.w / 2, b.y + b.h + (flat ? 18 : 12), key).setOrigin(0.5, 1);
        const scale = (b.w * (flat ? 1.15 : 1.3)) / img.width;
        img.setScale(scale).setDepth(flat ? DEPTH.floor + 1 : ySortDepth(b.y + b.h));
        this.add(img);
      } else {
        this.add(s.add.rectangle(b.x, b.y - (flat ? 0 : 40), b.w, b.h + (flat ? 0 : 40), flat ? 0x2a5a8a : 0x6a4a30)
          .setOrigin(0, 0).setDepth(flat ? DEPTH.floor + 1 : ySortDepth(b.y + b.h)));
      }
    }

    // ---- 草叢：玩家走進去會被擋住一部分 ----
    const grassKey = this.has(`${kit}_grass`) ? `${kit}_grass` : 'ter_grass';
    for (const g of l.grass) {
      if (!this.has(grassKey)) continue;
      const img = s.add.image(g.x + g.w / 2, g.y + g.h + 14, grassKey).setOrigin(0.5, 1);
      img.setScale((g.w * 1.15) / img.width, ((g.h + 50) * 1.0) / img.height);
      img.setDepth(ySortDepth(g.y + g.h));
      this.add(img);
    }
    if (tint !== undefined) {
      this.objs.slice(floorCount).forEach((o) => {
        const t = o as unknown as { setTint?: (c: number) => void };
        if (t.setTint) t.setTint(tint);
      });
    }
  }

  /** 手工場景：整張圖就是房間；沒用到的出口放木箱堵住 */
  private buildScene(l: RoomLayout, tint?: number): void {
    const s = this.scene;
    s.cameras.main.setBackgroundColor('#08060c');
    const sc = l.scene!;
    const img = this.add(s.add.image(l.world.x, l.world.y, sc.key, '__BASE').setOrigin(0, 0)
      .setDisplaySize(l.world.w, l.world.h).setFlipX(sc.flip).setDepth(DEPTH.floor - 2));
    if (tint !== undefined) img.setTint(tint);

    // 沒用到的出口：木箱堆在拱門／階梯「裡面」（牆的位置），不會擋到房間裡畫好的東西
    // 封住出口的木箱範圍：跟擺設切片重疊的話，切片要一直顯示（擺設在木箱前面）
    const crateBounds: Phaser.Geom.Rectangle[] = [];
    for (const p of l.plugs ?? []) {
      const v = p.vis;
      if (!this.has('gh_crates')) continue;
      // 北門的木箱在拱門裡（最底層）；左右側門與南階梯的木箱要蓋在旁邊的牆／擺設切片上面
      const box = s.add.image(0, 0, 'gh_crates').setOrigin(0.5, 1)
        .setDepth(p.dir === 'n' ? DEPTH.floor - 1.5 : DEPTH.projectile - 4);
      if (p.dir === 'n') box.setPosition(v.x + v.w / 2, v.y + v.h * 0.93).setScale((v.w * 0.95) / box.width);
      else if (p.dir === 's') box.setPosition(v.x + v.w / 2, v.y + v.h * 0.75).setScale((v.w * 0.9) / box.width);
      else box.setPosition(v.x + v.w / 2, v.y + v.h * 1.02).setScale((v.w * 1.1) / box.width).setFlipX(p.dir === 'e');
      if (tint !== undefined) box.setTint(tint);
      this.add(box);
      crateBounds.push(box.getBounds());
    }

    // 前景遮擋：把圖上「站著的」擺設（柱子、雕像、櫃子…）切一份蓋在上面，跟角色一起前後排序。
    // 角色走到擺設後面時會被擋住，不會畫在擺設上面。水池、溪流這種平的不用。
    const tex = s.textures.get(sc.key).getSourceImage() as HTMLImageElement;
    // 前景圖只有擺設的像素（地板是透明的），角色在擺設後面時才不會被一整塊地板蓋住
    const fgKey = this.foreground(sc.key, tex);
    const kx = tex.width / l.world.w;
    const ky = tex.height / l.world.h;
    for (const b of l.walls) {
      if (!b.shots || b.kind === 'crates') continue;
      const visH = Math.min(240, b.h * 1.5 + 40);
      const top = Math.max(0, b.y - visH);
      const pad = 6;
      const x0 = Math.max(0, b.x - pad);
      const x1 = Math.min(l.world.w, b.x + b.w + pad);
      // 從原圖切出這一塊當成獨立的 frame，再放到正確位置（翻轉的房間從鏡像的位置切）
      const y0 = top;
      const y1 = b.y + b.h;
      // 切片用整數像素，再用同一組整數換算回世界座標，貼回去才會完全對齊背景
      const sx = Math.round((sc.flip ? l.world.w - x1 : x0) * kx);
      const sy = Math.round(y0 * ky);
      const sw = Math.round((x1 - x0) * kx);
      const sh = Math.round((y1 - y0) * ky);
      const fname = `occ_${sx}_${sy}_${sw}_${sh}`;
      const texObj = s.textures.get(fgKey);
      if (!texObj.has(fname)) texObj.add(fname, 0, sx, sy, sw, sh);
      const wx = sc.flip ? l.world.w - (sx + sw) / kx : sx / kx;
      const ov = s.add.image(l.world.x + wx, l.world.y + sy / ky, fgKey, fname).setOrigin(0, 0)
        .setDisplaySize(sw / kx, sh / ky).setFlipX(sc.flip).setDepth(ySortDepth(b.y + b.h * 0.6));
      if (tint !== undefined) ov.setTint(tint);
      this.add(ov);
      const always = crateBounds.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(r, ov.getBounds()));
      ov.setAlpha(always ? 1 : 0).setVisible(always);
      this.occluders.push({ img: ov, x0, x1, y0: top, y1: b.y + b.h, foot: b.y + b.h * 0.6, always });
    }
  }

  /**
   * 原圖＋遮罩 → 只有擺設的前景圖（canvas）。只保留目前這一張，換場景時把舊的刪掉省記憶體。
   * 沒有遮罩檔就退回用原圖切（舊行為）。
   */
  private foreground(key: string, img: HTMLImageElement): string {
    const s = this.scene;
    const fgKey = `${key}_fg`;
    if (s.textures.exists(fgKey)) return fgKey;
    if (!s.textures.exists(`${key}_mask`)) return key;
    for (const k of s.textures.getTextureKeys()) if (k.endsWith('_fg') && k.startsWith('scene_')) s.textures.remove(k);
    const ct = s.textures.createCanvas(fgKey, img.width, img.height);
    if (!ct) return key;
    const ctx = ct.getContext();
    ctx.drawImage(img, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(s.textures.get(`${key}_mask`).getSourceImage() as HTMLImageElement, 0, 0, img.width, img.height);
    ctx.globalCompositeOperation = 'source-over';
    ct.refresh();
    return fgKey;
  }

  /** 前景遮擋物：角色躲在後面時變半透明（看得到自己在哪，又保留前後感） */
  private occluders: { img: Phaser.GameObjects.Image; x0: number; x1: number; y0: number; y1: number; foot: number; always: boolean }[] = [];

  /**
   * 擺設切片平常完全隱形（背景本來就畫著它），只有角色躲在它後面時才出現：
   * 敵人在後面＝完全擋住；玩家在後面＝半透明。這樣地上的特效、掉落物、地形不會被切片切掉。
   */
  updateOcclusion(actors: { x: number; y: number; h: number; player: boolean }[]): void {
    for (const o of this.occluders) {
      let target = o.always ? 1 : 0;
      for (const a of actors) {
        const behind = a.y < o.foot && a.x + 40 > o.x0 && a.x - 40 < o.x1 && a.y > o.y0 - 20 && a.y - a.h < o.y1;
        if (behind) target = a.player ? 0.5 : Math.max(target, 1);
      }
      const v = o.img.alpha + (target - o.img.alpha) * 0.3;
      o.img.setAlpha(v < 0.02 ? 0 : v).setVisible(v >= 0.02);
    }
  }

  /** 側牆（牆頂俯視）：可以垂直平鋪的牆頂貼圖 */
  private sideWall(x: number, y: number, w: number, h: number, key: string, flip: boolean): void {
    if (h <= 2) return;
    const s = this.scene;
    if (this.has(key)) {
      const tex = s.textures.get(key).getSourceImage() as HTMLImageElement;
      const sc = w / tex.width;
      const t = s.add.tileSprite(x, y, w, h, key).setOrigin(0, 0).setTileScale(sc, sc).setTilePosition(0, y / sc).setDepth(DEPTH.floor - 1);
      if (flip) t.setFlipX(true);
      this.add(t);
    } else {
      this.add(s.add.rectangle(x, y, w, h, 0x2e2834).setOrigin(0, 0).setDepth(DEPTH.floor - 1));
    }
  }

  /** 下緣矮樹籬：畫在角色前面（站在房間最下方時會擋到腳） */
  private hedge(x: number, y: number, w: number, kit: string): void {
    if (w <= 2) return;
    const s = this.scene;
    const key = `${kit}_hedge`;
    const h = WALL.bottom + 30;
    if (this.has(key)) {
      const tex = s.textures.get(key).getSourceImage() as HTMLImageElement;
      const sc = h / tex.height;
      this.add(s.add.tileSprite(x, y - 30, w, h, key).setOrigin(0, 0).setTileScale(sc, sc).setTilePosition(x / sc, 0)
        .setDepth(ySortDepth(y + 40)));
    } else {
      this.add(s.add.rectangle(x, y, w, WALL.bottom, 0x2a4a2a).setOrigin(0, 0).setDepth(ySortDepth(y + 40)));
    }
  }

  /** 走廊漸暗（越遠越黑） */
  private corridorFog(dir: Dir, c: Rect): void {
    const s = this.scene;
    const g = this.add(s.add.graphics().setDepth(DEPTH.floor - 1.5));
    const steps = 10;
    for (let k = 0; k < steps; k++) {
      const a = (k + 1) / steps;
      const alpha = Math.pow(a, 1.6) * 0.92;
      g.fillStyle(0x05030a, alpha / 2);
      const t = k / steps;
      if (dir === 'n') g.fillRect(c.x, c.y, c.w, c.h * (1 - t) * 0.7);
      if (dir === 's') g.fillRect(c.x, c.y + c.h * (0.3 + t * 0.7), c.w, c.h * (1 - t) * 0.7);
      if (dir === 'w') g.fillRect(c.x, c.y, c.w * (1 - t) * 0.7, c.h);
      if (dir === 'e') g.fillRect(c.x + c.w * (0.3 + t * 0.7), c.y, c.w * (1 - t) * 0.7, c.h);
    }
  }

  /** 戰鬥中封住走廊口：紅色符文柵欄 */
  /**
   * 出口狀態（黑帝斯式）：戰鬥中不畫任何柵欄；清空後每個出口亮起光暈，上方浮著「下一間是什麼」的圖示。
   * iconFor：回傳該方向下一間房的圖示 frame（icons 圖集），visited＝去過的房間圖示變暗。
   */
  setExits(l: RoomLayout | undefined, locked: boolean, iconFor: (dir: Dir) => { frame?: string; key?: string; visited: boolean; skull?: boolean }): void {
    this.clearBarriers();
    if (!l || locked) return;
    const s = this.scene;
    const i = l.interior;
    for (const c of l.corridors) {
      // 出口開口處（地板邊緣）的位置
      const mx = c.dir === 'w' ? i.x + 10 : c.dir === 'e' ? i.x + i.w - 10 : c.x + c.w / 2;
      const my = c.dir === 'n' ? i.y - 10 : c.dir === 's' ? i.y + i.h - 6 : c.y + c.h * 0.62;
      const info = iconFor(c.dir);
      const glow = s.add.image(mx, my, 'proj_orb').setBlendMode(Phaser.BlendModes.ADD).setTint(0xffd98a)
        .setDisplaySize(c.dir === 'n' || c.dir === 's' ? c.w * 1.3 : 150, 110).setAlpha(info.visited ? 0.25 : 0.55)
        .setDepth(DEPTH.projectile - 3);
      s.tweens.add({ targets: glow, alpha: info.visited ? 0.15 : 0.85, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.barriers.push(glow);
      // 圖示可以是 icons 圖集的 frame，或一般貼圖（元素素材、金幣、愛心）
      const okFrame = info.frame && s.textures.exists('icons') && s.textures.get('icons').has(info.frame);
      const okKey = info.key && s.textures.exists(info.key);
      if (okFrame || okKey) {
        const iy = c.dir === 's' ? my - 70 : my - 95;
        const plate = s.add.image(mx, iy, 'ui_minimap').setDisplaySize(70, 70).setDepth(DEPTH.fx - 1)
          .setAlpha(s.textures.exists('ui_minimap') ? 1 : 0);
        const icon = okKey ? s.add.image(mx, iy, info.key!) : s.add.image(mx, iy, 'icons', info.frame);
        icon.setDisplaySize(44, 44).setDepth(DEPTH.fx);
        const parts: Phaser.GameObjects.Image[] = [plate, icon];
        if (info.skull && s.textures.get('icons').has('room_elite')) {
          parts.push(s.add.image(mx + 26, iy + 24, 'icons', 'room_elite').setDisplaySize(28, 28).setDepth(DEPTH.fx + 1));
        }
        if (info.visited) parts.forEach((o) => o.setAlpha(0.5));
        s.tweens.add({ targets: parts, y: '-=8', duration: 1100, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        this.barriers.push(...parts);
      }
    }
  }

  private clearBarriers(): void {
    this.barriers.forEach((b) => b.destroy());
    this.barriers = [];
  }
}
