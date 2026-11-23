import Phaser from 'phaser';
import { ARENA, DEPTH, FONT, ySortDepth } from '../config';
import { ELEMENT_IDS, FUN, RELIC_MAP, WEAPON_MAP, hexToInt } from '../data';
import type { GameScene } from '../scenes/GameScene';
import type { EventOption } from '../scenes/EventScene';
import type { Material, NpcKind, RarityIndex } from '../types';
import { isArtTexture, pick } from '../utils';
import { Frame } from '../ui/frame';
import { goldify } from '../ui/textStyle';
import type { Room } from './DungeonSystem';
import { WORLD, nearestFree } from './WorldSystem';
import { Sound } from './SoundSystem';

export type EventKind = 'chest' | 'fountain' | 'merchant' | 'shop' | 'altar' | 'stairs' | 'npc' | 'portal'
  | 'statue' | 'cauldron' | 'shelf' | 'bookshelf' | 'start' | 'history' | 'knock' | 'pact' | 'talk';

const INFO: Record<EventKind, { name: string; color: number; texture: string }> = {
  chest: { name: '寶箱', color: 0xffd166, texture: 'obj_chest' },
  fountain: { name: '祈願泉', color: 0x7ed4ff, texture: 'obj_fountain' },
  merchant: { name: '以物易物商人', color: 0xc9a3ff, texture: 'obj_barter' },
  shop: { name: '商店', color: 0x7eff8a, texture: 'obj_shop' },
  altar: { name: '精英祭壇', color: 0xb36bff, texture: 'obj_altar' },
  stairs: { name: '樓梯', color: 0xffd166, texture: 'obj_stairs' },
  npc: { name: 'NPC', color: 0xffffff, texture: 'hero' },
  portal: { name: '時空門', color: 0x7ed4ff, texture: 'ring' },
  statue: { name: '', color: 0xffd166, texture: 'cat_apprentice' },
  cauldron: { name: '大坩堝・永久升級', color: 0xc9a3ff, texture: 'big_cauldron' },
  shelf: { name: '聖物展示架', color: 0xffd166, texture: 'shelf' },
  bookshelf: { name: '配方圖鑑', color: 0x7ed4ff, texture: 'bookshelf' },
  start: { name: '出發冒險！', color: 0x7eff8a, texture: 'ring' },
  history: { name: '時之石・改寫歷史', color: 0xe0c08a, texture: 'obj_history' },
  knock: { name: '雜物架（衝刺撞翻）', color: 0xc8a070, texture: 'obj_shelf' },
  pact: { name: '詛咒契約', color: 0xff4a5a, texture: 'obj_pact' },
  talk: { name: '時間旅商貓', color: 0xffd166, texture: 'cat_merchant' },
};

/** 地圖物件美術（配合場景比例，數字是顯示高度，寬度依圖片比例） */
const ART_H: Partial<Record<EventKind, number>> = {
  pact: 150, talk: 140,
  chest: 115, shop: 250, merchant: 220, fountain: 190, altar: 210, stairs: 170, history: 175, knock: 175, npc: 140,
};

const SIZES: Partial<Record<EventKind, [number, number]>> = {
  chest: [96, 96], fountain: [104, 104], merchant: [124, 124], shop: [124, 124], altar: [104, 104], npc: [84, 84],
  stairs: [104, 104], portal: [104, 104], start: [120, 120], cauldron: [230, 154], history: [70, 70], knock: [96, 96], shelf: [130, 130], bookshelf: [130, 130], statue: [104, 104],
};

interface RoomObject {
  kind: EventKind;
  x: number;
  y: number;
  t: number;
  /** 玩家離開範圍後才能再次觸發 */
  armed: boolean;
  /** 碰觸範圍（大物件用）；still＝不上下飄 */
  reach?: number;
  still?: boolean;
  objs: Phaser.GameObjects.GameObject[];
  /** 名牌（靠近才顯示） */
  tag?: (Phaser.GameObjects.Text | Frame)[];
  sprite: Phaser.GameObjects.Image;
  npc?: NpcKind;
  /** 大廳雕像對應的角色 id */
  extra?: string;
}

/**
 * 房間裡可互動的物件：寶箱 / 祈願泉 / 以物易物商人 / 商店 / 精英祭壇 / 樓梯。
 * 走過去碰到就觸發；每次換房依房間類型重建。
 */
export class EventSystem {
  private list: RoomObject[] = [];
  /** 正在觸發的物件（對話結束後移除用） */
  private activeObj?: RoomObject;
  qualityBonus = 0;

  constructor(private game: GameScene) {}

  /** 進入房間時依房型建立物件 */
  setupRoom(room: Room): void {
    this.clear();
    const cx = ARENA.x + ARENA.w / 2;
    const cy = ARENA.y + ARENA.h / 2;
    if (room.type === 'treasure' && !room.used) this.spawn('chest', cx, cy);
    if (room.type === 'event' && !room.used && room.eventKind) this.spawn(room.eventKind, cx, cy);
    if (room.type === 'shop') this.spawn('shop', cx, cy - 60);
    if (room.type === 'elite' && !room.cleared) this.spawn('altar', cx, cy);
    if (room.type === 'exit') this.spawn('stairs', cx, cy);
    if (room.type === 'boss' && room.cleared) this.spawn('stairs', cx, cy);
    if (room.type === 'rift_past' && room.cleared && !room.used) this.spawn('history', cx - 220, cy);
    if (room.shelf && !room.shelf.broken) this.spawn('knock', room.shelf.x, room.shelf.y);
    if (room.npc && !room.npcDone && room.cleared) this.spawn('npc', cx + 200, cy, room.npc);
  }

  spawn(kind: EventKind, x = ARENA.x + ARENA.w / 2, y = ARENA.y + ARENA.h / 2, npc?: NpcKind, extra?: string, label?: string): void {
    const base = { ...INFO[kind], ...(kind === 'statue' && extra ? { texture: `cat_${extra}` } : {}), ...(label ? { name: label } : {}) };
    const nd = npc ? FUN.npcs[npc] : undefined;
    const info = nd
      ? {
        name: nd.name,
        color: hexToInt(nd.color),
        texture: { future_self: `cat_${this.game.character.id}`, lost_alchemist: 'cat_gray', time_merchant: 'cat_merchant', chatty_mushroom: 'mushroom' }[npc!],
      }
      : base;
    const glow = this.game.add.image(x, y, 'circle').setTint(info.color).setAlpha(0.25).setDisplaySize(120, 120).setDepth(DEPTH.pickup);
    // 大地圖：物件不能放在桌子、石柱、噴泉等擋路物上（找最近的空地）
    if (WORLD.active) ({ x, y } = nearestFree(x, y, (ART_H[kind] ?? 70) * 0.45));
    let [sw, sh] = SIZES[kind] ?? [68, 68];
    const artH = ART_H[kind];
    if (artH && isArtTexture(this.game, info.texture)) {
      const src = this.game.textures.get(info.texture).getSourceImage() as HTMLImageElement;
      sh = artH;
      sw = (artH * src.width) / src.height;
    }
    const ringKind = kind === 'portal' || kind === 'start';
    const tex = ringKind && isArtTexture(this.game, 'portal') ? 'portal' : info.texture;
    const sprite = this.game.add.image(x, y, tex).setDisplaySize(sw, sh).setDepth(DEPTH.pickup + 1);
    // 場景比例的大物件：跟貓一起前後排序（走到攤位後面會被擋住），光暈改成貼地的淡光
    const big = !!artH && isArtTexture(this.game, info.texture);
    if (big) {
      sprite.setDepth(kind === 'stairs' ? DEPTH.floor + 1 : ySortDepth(y + sh * 0.35));
      glow.setPosition(x, y + sh * 0.38).setDisplaySize(sw * 1.05, sh * 0.32).setAlpha(0.18);
    }
    if ((ringKind || npc === 'chatty_mushroom') && !isArtTexture(this.game, tex)) sprite.setTint(info.color);
    else if (kind === 'start') sprite.setTint(0xb8ffc0);
    // 還沒解鎖的貓咪雕像壓暗
    if (kind === 'statue' && label?.startsWith('🔒')) sprite.setTint(0x505060);
    if (kind === 'portal' || kind === 'start') {
      this.game.tweens.add({ targets: sprite, angle: 360, duration: 2000, repeat: -1 });
    }
    const labelObj = this.game.add.text(x, y - sh / 2 - 22, info.name, {
      fontFamily: FONT, fontSize: '22px', color: '#ffffff', fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5).setDepth(big ? DEPTH.projectile - 1 : DEPTH.pickup + 3);
    // 文字風格 A：物件名稱放在黃銅名牌上（雕像名稱已經很短，名牌一樣適用）
    let plate: Frame | undefined;
    if (isArtTexture(this.game, 'ui_nameplate') && info.name) {
      labelObj.setFontSize(19);
      goldify(labelObj, 'gold', 4);
      // 名牌大小跟著文字：字一定在木頭區正中間
      const { w, h } = Frame.sizeFor(this.game, 'ui_nameplate', labelObj.width + 10, labelObj.height - 2, 0.5);
      plate = new Frame(this.game, 'ui_nameplate', x, y - sh / 2 - 22, w, Math.max(40, h), 0.5)
        .setDepth(big ? DEPTH.projectile - 2 : DEPTH.pickup + 2);
      labelObj.setPosition(plate.innerCenterX, plate.innerCenterY);
    }
    if (!big) this.game.tweens.add({ targets: glow, scale: glow.scale * 1.25, alpha: 0.1, duration: 700, yoyo: true, repeat: -1 });
    const p = this.game.player;
    const near = (p.x - x) ** 2 + (p.y - y) ** 2 < 70 ** 2;
    if (kind !== 'statue') {
      labelObj.setAlpha(0);
      plate?.setAlpha(0);
    }
    const o: RoomObject = { kind, x, y, t: 0, armed: !near, objs: plate ? [glow, sprite, plate, labelObj] : [glow, sprite, labelObj], sprite, npc, extra,
      tag: plate ? [plate, labelObj] : [labelObj],
      reach: big ? Math.max(48, Math.min(sw, sh) * 0.42) : undefined, still: big && kind !== 'npc' };
    this.list.push(o);
    if (kind === 'cauldron') {
      glow.setDisplaySize(300, 200);
      // 冒泡
      this.game.time.addEvent({
        delay: 380, loop: true, callback: () => {
          if (!sprite.active) return;
          const b = this.game.add.image(x - 80 + Math.random() * 160, y - 30, 'circle').setTint(0x9bff8a).setAlpha(0.8)
            .setDisplaySize(10, 10).setDepth(DEPTH.pickup + 2);
          this.game.tweens.add({ targets: b, y: y - 90 - Math.random() * 40, alpha: 0, duration: 900, onComplete: () => b.destroy() });
        },
      });
    }
    if (nd) {
      const bubble = this.game.add.text(x, y - 92, '💬', { fontSize: '26px' }).setOrigin(0.5).setDepth(DEPTH.pickup + 2);
      this.game.tweens.add({ targets: bubble, y: y - 100, duration: 600, yoyo: true, repeat: -1 });
      o.objs.push(bubble);
    }
  }

  update(dt: number): void {
    const p = this.game.player;
    for (const o of [...this.list]) {
      o.t += dt;
      // 名牌：走到附近才淡入（大廳的雕像名字一直顯示，方便選角）
      if (o.tag && o.kind !== 'statue') {
        const near = (p.x - o.x) ** 2 + (p.y - o.y) ** 2 < 230 ** 2;
        for (const t of o.tag) t.setAlpha(Math.max(0, Math.min(1, t.alpha + (near ? 6 : -6) * dt)));
      }
      if (o.kind === 'portal' || o.kind === 'start') { /* 旋轉由 tween 處理 */ }
      else if (o.kind === 'stairs') o.sprite.setRotation(Math.sin(o.t) * 0.05);
      else if (!o.still && o.kind !== 'cauldron' && o.kind !== 'shelf' && o.kind !== 'bookshelf') o.sprite.setY(o.y + Math.sin(o.t * 3) * (o.reach ? 2 : 4));
      const reach = o.reach ?? (o.kind === 'cauldron' ? 90 : o.kind === 'shelf' || o.kind === 'bookshelf' ? 60 : 38);
      const inside = (p.x - o.x) ** 2 + (p.y - o.y) ** 2 < (p.radius + reach) ** 2;
      if (!inside) {
        o.armed = true;
        continue;
      }
      if (!o.armed || this.game.dungeon.combatActive) continue;
      o.armed = false;
      this.activeObj = o;
      this.trigger(o.kind, o.x, o.y, o.npc, o.extra);
    }
  }

  /** 移除正在觸發的物件 */
  private removeActive(): void {
    const o = this.activeObj;
    if (!o) return;
    o.objs.forEach((x) => x.destroy());
    this.list = this.list.filter((x) => x !== o);
    this.activeObj = undefined;
  }

  private trigger(kind: EventKind, x: number, y: number, npc?: NpcKind, extra?: string): void {
    const g = this.game;
    const room = g.dungeon.current;
    switch (kind) {
      case 'chest': {
        Sound.play('fission');
        g.fx.burst(x, y, 140, 0xffd166, 500);
        room.used = true;
        this.removeActive();
        const n = 3 + (Math.random() < 0.4 ? 1 : 0);
        for (let i = 0; i < n; i++) {
          const a = (Math.PI * 2 * i) / n - Math.PI / 2;
          g.dropMaterial(x + Math.cos(a) * 70, y + Math.sin(a) * 70 + 20, undefined, true);
        }
        g.dropCoins(x, y, 8 + g.dungeon.regionIndex * 4);
        if (Math.random() < 0.5) g.dropWeapon(x, y + 90);
        if (Math.random() < 0.4) g.dropRelic(x + 110, y);
        break;
      }
      case 'altar':
        room.used = true;
        this.removeActive();
        g.dungeon.startEliteChallenge();
        break;
      case 'stairs':
        g.onStairs();
        break;
      case 'portal':
        this.removeActive();
        g.dungeon.leaveRift();
        break;
      case 'npc':
        if (npc) this.openNpc(room, npc);
        break;
      case 'statue':
        if (extra) g.lobbySelect(extra);
        break;
      case 'cauldron':
        g.openOverlay('Meta');
        break;
      case 'pact':
        g.openOverlay('Curse');
        break;
      case 'talk':
        g.talkToMerchant();
        break;
      case 'shelf':
        g.openOverlay('RelicShelf');
        break;
      case 'bookshelf':
        g.openOverlay('Codex', { returnTo: 'Game' });
        break;
      case 'start':
        g.startRunFromLobby();
        break;
      case 'history':
        this.openHistory(room);
        break;
      case 'knock':
        if (g.player.state !== 'dash') {
          g.fx.floatText(x, y - 60, '用衝刺撞翻它！', '#ffd166', 20);
          break;
        }
        if (room.shelf) room.shelf.broken = true;
        this.removeActive();
        Sound.play('explode');
        g.fx.shatter(x, y, 0xc8a070, 40, 14);
        g.cameras.main.shake(120, 0.006);
        g.fx.floatText(x, y - 50, '喵！全部打翻～', '#ffd166', 22);
        g.dropCoins(x, y, 3 + Math.floor(Math.random() * 4));
        g.dropMaterial(x + 40, y + 30);
        if (Math.random() < 0.12) g.dropRelic(x - 50, y + 30);
        break;
      case 'fountain':
        this.openFountain(room);
        break;
      case 'merchant':
        this.openMerchant(room);
        break;
      case 'shop':
        this.openShop(room);
        break;
    }
  }

  /** 過去裂縫的時之石：三選一改寫歷史 */
  private openHistory(room: Room): void {
    const g = this.game;
    const opts = [...FUN.history].sort(() => Math.random() - 0.5).slice(0, 3);
    this.open('改寫歷史', '你在過去留下的痕跡，會改變接下來的冒險。', '#e0c08a', opts.map((h) => ({
      label: h.name, desc: h.desc, enabled: true,
      onPick: () => g.applyHistory(h.id),
    })), () => {
      room.used = true;
      this.removeActive();
    });
  }

  private openNpc(room: Room, npc: NpcKind): void {
    const g = this.game;
    const d = FUN.npcs[npc];
    const line = pick(d.lines);
    const done = () => {
      room.npcDone = true;
      this.removeActive();
    };
    let options: EventOption[];
    switch (npc) {
      case 'future_self':
        options = [{
          label: '收下', desc: '獲得 1 個傳說素材', enabled: true,
          onPick: () => {
            g.dropMaterial(g.player.x, g.player.y - 90, { el: pick(ELEMENT_IDS), r: 3 });
            done();
          },
        }];
        break;
      case 'lost_alchemist':
        options = [{
          label: '接受委託', desc: '清空接下來 2 間戰鬥房，完成後得到一把稀有以上的武器', enabled: !g.quest,
          onPick: () => {
            g.quest = { left: 2 };
            g.fx.floatText(g.player.x, g.player.y - 60, '委託：清空 2 間戰鬥房', '#c9a3ff');
            done();
          },
        }];
        break;
      case 'time_merchant':
        options = [{
          label: '成交　🪙15', desc: '下一次穿過的門必定通往時空裂縫', enabled: g.coins >= 15,
          onPick: () => {
            g.coins -= 15;
            g.dungeon.forceRift = true;
            g.fx.floatText(g.player.x, g.player.y - 60, '時空開始扭曲……', '#7ed4ff');
            done();
          },
        }];
        break;
      case 'chatty_mushroom':
        options = [{
          label: '謝謝蘑菇', desc: '蘑菇塞給你 5 枚金幣', enabled: true,
          onPick: () => {
            g.dropCoins(g.player.x, g.player.y - 60, 5);
            done();
          },
        }];
        break;
    }
    this.game.scene.launch('Event', {
      title: d.name, subtitle: `「${line}」`, color: d.color, options,
      onClose: () => this.game.scene.resume(),
    });
    this.game.scene.pause();
  }

  private openFountain(room: Room): void {
    const g = this.game;
    const mats = g.crucible.slots.filter(Boolean) as Material[];
    this.open('祈願泉', '清澈的泉水閃著光。許一個願望吧（只能許一次）。', '#7ed4ff', [
      { label: '泉水療癒', desc: '回復 3 點血', enabled: true, onPick: () => g.heal(3) },
      {
        label: '藥水祝福', desc: '下一瓶藥水的品質提升 1 級', enabled: true,
        onPick: () => {
          this.qualityBonus = 1;
          g.fx.floatText(g.player.x, g.player.y - 60, '下一瓶品質 +1', '#7ed4ff');
        },
      },
      {
        label: '素材洗禮', desc: mats.length ? `坩堝內 ${mats.length} 個素材全部升一級稀有度` : '坩堝是空的（需要至少 1 個素材）',
        enabled: mats.length > 0,
        onPick: () => {
          g.crucible.slots = g.crucible.slots.map((m) => (m ? { el: m.el, r: Math.min(3, m.r + 1) as RarityIndex } : null));
          g.crucible.emit('changed');
          Sound.play('pickup', 3);
        },
      },
    ], () => {
      room.used = true;
      this.removeActive();
    });
  }

  private openMerchant(room: Room): void {
    const g = this.game;
    const value = (g.crucible.slots.filter(Boolean) as Material[]).reduce((s, m) => s + m.r + 1, 0);
    const pay = () => {
      g.crucible.slots = [null, null, null];
      g.crucible.emit('changed');
    };
    this.open('以物易物商人', `「用坩堝裡的素材來換吧。」\n目前素材價值：${value}（普通 1・稀有 2・史詩 3・傳說 4）`, '#c9a3ff', [
      { label: '療傷藥', desc: '價值 2：回復 2 點血', enabled: value >= 2, onPick: () => { pay(); g.heal(2); } },
      {
        label: '史詩素材', desc: '價值 3：換 2 個隨機史詩素材', enabled: value >= 3,
        onPick: () => {
          pay();
          for (let i = 0; i < 2; i++) g.dropMaterial(g.player.x + (i ? 60 : -60), g.player.y - 80, { el: pick(ELEMENT_IDS), r: 2 });
        },
      },
      {
        label: '珍稀突變', desc: '價值 5：抽一次突變卡（保底史詩）', enabled: value >= 5,
        onPick: () => { pay(); g.time.delayedCall(100, () => g.openCardSelect(undefined, 2)); },
      },
    ], () => {
      room.used = true;
      this.removeActive();
    });
  }

  private openShop(room: Room): void {
    const g = this.game;
    const items = room.shop ?? [];
    const price = (n: number) => (g.causality.kitten ? Math.round(n * 0.75) : n);
    this.open('商店', `「歡迎光臨！」${g.causality.kitten ? '（小貓店長：全部 75 折喵！）' : ''}　持有金幣：${g.coins}`, '#7eff8a', items.map((it) => ({
      label: it.sold ? `${it.label}（已售出）` : `${it.label}　🪙${price(it.price)}`,
      desc: it.desc,
      enabled: !it.sold && g.coins >= price(it.price),
      onPick: () => {
        g.coins -= price(it.price);
        it.sold = true;
        Sound.play('pickup', 2);
        switch (it.id) {
          case 'heal': g.heal(2); break;
          case 'epic': g.dropMaterial(g.player.x, g.player.y - 90, { el: pick(ELEMENT_IDS), r: 2 }); break;
          case 'legendary': g.dropMaterial(g.player.x, g.player.y - 90, { el: pick(ELEMENT_IDS), r: 3 }); break;
          case 'card_rare': g.time.delayedCall(100, () => g.openCardSelect(undefined, 1)); break;
          case 'card_epic': g.time.delayedCall(100, () => g.openCardSelect(undefined, 2)); break;
          case 'weapon': if (it.weaponId) g.dropWeapon(g.player.x, g.player.y - 100, WEAPON_MAP[it.weaponId]); break;
          case 'relic': if (it.relicId) g.dropRelic(g.player.x + 80, g.player.y - 100, RELIC_MAP[it.relicId]); break;
        }
      },
    })));
  }

  private open(title: string, subtitle: string, color: string, options: EventOption[], onUsed?: () => void): void {
    const wrapped = options.map((o) => ({
      ...o,
      onPick: () => {
        o.onPick();
        onUsed?.();
      },
    }));
    this.game.scene.launch('Event', { title, subtitle, color, options: wrapped, onClose: () => this.game.scene.resume() });
    this.game.scene.pause();
  }

  clear(): void {
    this.list.forEach((o) => o.objs.forEach((x) => x.destroy()));
    this.list = [];
    this.activeObj = undefined;
  }

  takeQualityBonus(): number {
    const b = this.qualityBonus;
    this.qualityBonus = 0;
    return b;
  }
}
