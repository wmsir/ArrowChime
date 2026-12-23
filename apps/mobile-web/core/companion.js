/**
 * 《箭弦清音 · ArrowChime》伴奏小音灵养成与清音雅阁收藏核心模块
 * 零 DOM / 零 wx API 依赖，三端 100% 共用，全文件严禁 U+FE0E / U+FE0F / U+200D。
 */

export const COMPANION_FEED_COIN_COST = 15;
export const COMPANION_FEED_XP_COINS = 25;
export const COMPANION_FEED_XP_AD = 50;
export const MAX_DAILY_COMPANION_FEEDS = 5;

/** 5 阶音灵成长境界 */
export const COMPANION_STAGES = [
  { level: 1, name: '幼灵', minXp: 0, badge: '🌱' },
  { level: 2, name: '灵音', minXp: 60, badge: '🎵' },
  { level: 3, name: '雅灵', minXp: 160, badge: '✨' },
  { level: 4, name: '天音', minXp: 320, badge: '🌟' },
  { level: 5, name: '乐神', minXp: 550, badge: '👑' },
];

/** 3 位可养成伴奏小音灵 */
export const COMPANION_CATALOG = [
  {
    id: 'celadon_cat',
    name: '青瓷猫灵',
    icon: '🐱',
    cost: 0,
    color: '#0D9488',
    accent: '#5EEAD4',
    unlockHint: '初始赠送',
    perkLabel: '主线护心 · 首通加币',
    perkDesc: 'Lv2起每日主线首错自动护心1次；Lv3起主线首通额外 +2♪',
  },
  {
    id: 'koi_spirit',
    name: '锦鲤音灵',
    icon: '🐟',
    cost: 120,
    seasonMinStars: 18,
    color: '#EA580C',
    accent: '#FDBA74',
    unlockHint: '赛季雅律免费领或120♪',
    perkLabel: '竞技福运 · 机会+1',
    perkDesc: 'Lv2起排位胜局额外 +10 勇者积分；Lv3起每日免费竞技机会 +1',
  },
  {
    id: 'bamboo_crane',
    name: '竹叶鹤灵',
    icon: '🦢',
    cost: 180,
    towerMinFloor: 10,
    color: '#2563EB',
    accent: '#93C5FD',
    unlockHint: '试炼塔F10免费领或180♪',
    perkLabel: '清风起弦 · 试炼先机',
    perkDesc: 'Lv2起试炼塔/排位开局自带 +15% 共鸣；Lv4起开局自带 +25% 共鸣',
  },
];

export const VALID_COMPANION_IDS = new Set(COMPANION_CATALOG.map((c) => c.id));

/** 🏯 清音雅阁 8 件互动音律摆件（点击已收藏摆件可实时奏响对应宫商清音！） */
export const PAVILION_ITEMS = [
  {
    id: 'porcelain_bell',
    name: '青瓷风铃',
    icon: '🎐',
    cost: 35,
    grace: 10,
    freqHz: 523.25,
    noteName: 'C5 宫音',
    unlockHint: '35♪',
    desc: '轻风拂过檐角，奏响清脆宋瓷铃韵',
  },
  {
    id: 'bamboo_flute',
    name: '湘妃玉笛',
    icon: '🎋',
    cost: 55,
    grace: 15,
    freqHz: 587.33,
    noteName: 'D5 商音',
    unlockHint: '55♪',
    desc: '幽篁疏影间，一曲玉笛清远悠长',
  },
  {
    id: 'guzheng_stand',
    name: '桐木古筝',
    icon: '🪕',
    cost: 80,
    grace: 20,
    freqHz: 659.25,
    noteName: 'E5 角音',
    unlockHint: '80♪',
    desc: '雅阁中堂古筝，拨弦如流水潺潺',
  },
  {
    id: 'moon_lantern',
    name: '揽月宫灯',
    icon: '🏮',
    cost: 95,
    grace: 22,
    freqHz: 783.99,
    noteName: 'G5 徵音',
    unlockHint: '95♪',
    desc: '暖灯映夜，照亮百关清音征途',
  },
  {
    id: 'celadon_seal',
    name: '沧浪青瓷印',
    icon: '💠',
    cost: 110,
    grace: 28,
    freqHz: 880.0,
    noteName: 'A5 羽音',
    seasonMinStars: 18,
    unlockHint: '赛季雅律免费或110♪',
    desc: '赛季雅律荣誉玉印，金石清鸣',
  },
  {
    id: 'tower_pagoda',
    name: '玲珑试炼塔',
    icon: '🗼',
    cost: 130,
    grace: 30,
    freqHz: 1046.5,
    noteName: 'C6 高宫',
    towerMinFloor: 10,
    unlockHint: '试炼塔F10免费或130♪',
    desc: '微缩鎏金宝塔，清音绕梁十重天',
  },
  {
    id: 'jade_chime',
    name: '编钟青玉磬',
    icon: '🔔',
    cost: 160,
    grace: 35,
    freqHz: 1174.66,
    noteName: 'D6 高商',
    unlockHint: '160♪',
    desc: '礼乐重器玉磬，一击声彻云霄',
  },
  {
    id: 'king_bell',
    name: '王者鎏金钟',
    icon: '👑',
    cost: 220,
    grace: 50,
    freqHz: 1318.51,
    noteName: 'E6 天音',
    seasonMinStars: 100,
    unlockHint: '清音王者免费或220♪',
    desc: '赛季至高信物，清音王者加冕之声',
  },
];

export const VALID_PAVILION_ITEM_IDS = new Set(PAVILION_ITEMS.map((it) => it.id));

export const PAVILION_TITLES = [
  { minGrace: 0, title: '初筑雅阁', badge: '🏡' },
  { minGrace: 40, title: '清音雅居', badge: '🌿' },
  { minGrace: 100, title: '听弦名阁', badge: '🏯' },
  { minGrace: 180, title: '传世天音府', badge: '👑' },
];

export function getCompanionById(id) {
  return COMPANION_CATALOG.find((c) => c.id === id) || COMPANION_CATALOG[0];
}

export function getCompanionStage(xpInput = 0) {
  const xp = Math.max(0, Math.floor(Number(xpInput) || 0));
  let cur = COMPANION_STAGES[0];
  let next = COMPANION_STAGES[1] || null;
  for (let i = 0; i < COMPANION_STAGES.length; i++) {
    if (xp >= COMPANION_STAGES[i].minXp) {
      cur = COMPANION_STAGES[i];
      next = COMPANION_STAGES[i + 1] || null;
    }
  }
  const span = next ? Math.max(1, next.minXp - cur.minXp) : 1;
  const progress = next ? Math.min(1, (xp - cur.minXp) / span) : 1;
  return {
    level: cur.level,
    name: cur.name,
    badge: cur.badge,
    xp,
    minXp: cur.minXp,
    nextXp: next ? next.minXp : cur.minXp,
    isMax: !next,
    progress,
  };
}

export function getPavilionItemById(id) {
  return PAVILION_ITEMS.find((it) => it.id === id) || null;
}

export function getPavilionSummary(ownedIds = []) {
  const owned = new Set(Array.isArray(ownedIds) ? ownedIds.filter((id) => VALID_PAVILION_ITEM_IDS.has(id)) : []);
  let grace = 0;
  for (const it of PAVILION_ITEMS) {
    if (owned.has(it.id)) grace += it.grace;
  }
  let rank = PAVILION_TITLES[0];
  for (const t of PAVILION_TITLES) {
    if (grace >= t.minGrace) rank = t;
  }
  return {
    ownedCount: owned.size,
    totalCount: PAVILION_ITEMS.length,
    grace,
    title: rank.title,
    badge: rank.badge,
  };
}
