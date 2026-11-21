/**
 * 大廳劇情（黑帝斯式：每次回到工房，依進度推出新對話）。
 * 每段只會播一次；同時有多段符合時，播最前面的那段。
 */
export type Speaker = 'apprentice' | 'frost_archer' | 'lava_knight' | 'storm_sage' | 'merchant';

export const SPEAKER_NAME: Record<Speaker, string> = {
  apprentice: '麻糬',
  frost_archer: '雪球',
  lava_knight: '煤炭',
  storm_sage: '雷雷',
  merchant: '時間旅商貓・漏漏',
};

export interface StoryState {
  runs: number;
  deaths: number;
  wins: number;
  bestFloor: number;
  bossKills: number;
  heat: number;
  duos: number;
}

export interface StoryScene {
  id: string;
  when: (s: StoryState) => boolean;
  lines: [Speaker, string][];
}

export const STORY: StoryScene[] = [
  {
    id: 'intro', when: (s) => s.runs === 0,
    lines: [
      ['merchant', '喵哈！新來的煉金學徒？歡迎來到貓咪煉金工房——呃，現在是有點亂啦。'],
      ['apprentice', '整座溫室的時間都亂掉了……花一下開一下謝，老鼠還戴著護目鏡到處跑。'],
      ['merchant', '時鐘博士打翻了「時之坩堝」，時間碎片散落在溫室、熔岩花園跟雷雲山頂。'],
      ['merchant', '撿素材、湊滿三格、煉成喝下——越喝越強。走到傳送門就能出發了，喵。'],
    ],
  },
  {
    id: 'first_death', when: (s) => s.deaths >= 1 && s.wins === 0,
    lines: [
      ['apprentice', '……我怎麼又躺在工房的地毯上？'],
      ['merchant', '時間在這座工房裡會倒流。只要你還記得回家的路，倒下也只是「重來」而已。'],
      ['merchant', '帶回來的時之砂可以倒進大坩堝，換永久的力量。去吧，再試一次。'],
    ],
  },
  {
    id: 'doors', when: (s) => s.runs >= 2,
    lines: [
      ['merchant', '提醒你一件事：打完一間房，出口上方會浮出下一間的獎勵。'],
      ['merchant', '想要火焰就走火焰花那扇門，想回血就找愛心。精英房有骷髏記號，難但獎勵好。'],
      ['apprentice', '所以每一扇門都是在選自己的煉金配方囉？'],
      ['merchant', '正是。還有，看到罐子就打破、看到發光的花叢就鑽進去，裡面常常藏著好東西。'],
    ],
  },
  {
    id: 'reach_floor2', when: (s) => s.bestFloor >= 2,
    lines: [
      ['apprentice', '溫室深處的老鼠越來越兇了，牠們好像在守著什麼。'],
      ['merchant', '牠們是時鐘博士的部下。時間被打亂之後，牠們就再也回不了自己的年代。'],
      ['apprentice', '……所以牠們也是受害者？'],
      ['merchant', '喵，你比我想像中溫柔呢。'],
    ],
  },
  {
    id: 'duo', when: (s) => s.duos >= 1,
    lines: [
      ['merchant', '我感覺到了！你喝出了「元素組合」——兩種元素互相呼應的反應。'],
      ['merchant', '十種組合各有各的脾氣。暫停畫面會告訴你哪一組「差一點」就能成形。'],
      ['apprentice', '原來亂喝也是一門學問。'],
    ],
  },
  {
    id: 'snowball', when: (s) => s.runs >= 3,
    lines: [
      ['frost_archer', '……你就是新來的？聽說你每次都衝第一個。'],
      ['apprentice', '雪球！你也在工房？'],
      ['frost_archer', '我一直在。冰晶能讓時間慢下來——那些老鼠的突刺，看清楚預警線再閃就好。'],
    ],
  },
  {
    id: 'pact_first', when: (s) => s.heat >= 1,
    lines: [
      ['merchant', '你在詛咒契約上簽名了？喵哈哈，有膽識！'],
      ['merchant', '詛咒越重，帶回來的時之砂就越多。覺得太難，隨時都能回去解除。'],
    ],
  },
  {
    id: 'reach_lava', when: (s) => s.bestFloor >= 4,
    lines: [
      ['lava_knight', '熔岩花園是我的地盤。那邊的老鼠在鑄造什麼大傢伙。'],
      ['apprentice', '煤炭，你知道熔岩蝸牛號嗎？'],
      ['lava_knight', '時鐘博士用時間碎片把一隻普通的蝸牛「催熟」了一千年。可憐的傢伙。'],
    ],
  },
  {
    id: 'boss_kill', when: (s) => s.bossKills >= 1,
    lines: [
      ['storm_sage', '欸欸欸！你打倒一隻區域守衛了？！雷雷要寫進日記！'],
      ['storm_sage', '雷雲山頂的鐘塔最近一直在響，時鐘博士一定就在那裡。'],
      ['apprentice', '那我們離修好時間又近一步了。'],
    ],
  },
  {
    id: 'secret', when: (s) => s.runs >= 6,
    lines: [
      ['merchant', '……有件事我一直沒說。時鐘博士，以前是這座工房的學徒。'],
      ['apprentice', '什麼？'],
      ['merchant', '他的老師——一隻很老很老的貓——快要走到時間的盡頭了。'],
      ['merchant', '他想讓時間停下來，結果打翻了時之坩堝。他不是壞人，只是太害怕失去。'],
    ],
  },
  {
    id: 'many_tries', when: (s) => s.deaths >= 8 && s.wins === 0,
    lines: [
      ['apprentice', '漏漏，我是不是一直在原地打轉？'],
      ['merchant', '你每次回來，大坩堝都更滿一點，你出手也更快一點。時間沒有白費喔。'],
      ['frost_archer', '……而且你閃避的時機，比第一天好太多了。'],
    ],
  },
  {
    id: 'victory', when: (s) => s.wins >= 1,
    lines: [
      ['storm_sage', '鐘聲停了！時間……開始往前走了！'],
      ['apprentice', '時鐘博士最後說了「謝謝」。他其實只是想再跟老師喝一杯茶吧。'],
      ['merchant', '喵。時之坩堝修好了，但時間的碎片還散在各處——想挑戰更重的詛咒，契約隨時等你。'],
      ['lava_knight', '下次我來帶路。'],
    ],
  },
];

/** 和漏漏閒聊（沒有新劇情時隨機一句） */
export const MERCHANT_IDLE: string[] = [
  '今天想喝哪種元素的藥水？火焰花配冰晶，會冒出很香的蒸氣喔。',
  '罐子打破了別心疼，時間倒流之後它又會長回來的，喵。',
  '詛咒契約那本書很重，別一次全部簽滿啊。',
  '精英祭壇的骷髏記號……代表難，也代表聖物。',
  '我收藏了一千種懷錶，每一隻都停在不同的時間。',
];
