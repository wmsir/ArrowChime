/**
 * 方案 A：确定性固定种子 · 按需实时生成关卡工厂（1000 关战役 + 无尽神域 + 音律乐章 + 自定义试炼，全员同关 100% 一致！）
 *
 * 难度系数双规律设计：
 *  1. 宏观阶梯（每 10 关升一小阶，每 100 关跨一大境界，10 大境界涵盖 1–1000 关，1001+ 为无尽神域）：
 *     宏观基准 M(chapter) 随章序平滑增长（1.15 → 8.06），1000 关关主精准达到 10.0；
 *     1001+ 无尽神域平稳衔接 9.6 → 11.5+ 神话锯齿波（绝不回落至低阶难度！）。
 *  2. 微观 10 关锯齿呼吸波（每 10 关内按 1..10 节拍起伏）：
 *     - 第 1–3 关：热身适应（×0.88 ~ ×0.98）
 *     - 第 4 关  ：小考提升（×1.04）
 *     - 第 5 关  ：⚔ 中段精英关（×1.13）
 *     - 第 6 关  ：🌿 舒压呼吸关（×0.86，缓解高强度疲劳）
 *     - 第 7–9 关：稳步攀升至冲刺（×1.02 → ×1.15）
 *     - 第 10 关 ：👑 十关大关主（×1.24，压轴大造型 + 精选机关试炼）
 */

import { SHAPES, buildScreenshotHeartLevel, getScaledShape } from './shapes.js';
import {
  computeBoardFingerprint,
  generateShapePuzzle,
  GENERATOR_VERSION,
  hashString,
} from './generator.js';
import { SONGS } from './melodies.js';
import { computeEchoParMoves, verifyPuzzle } from './solver.js';
import { buildTowerFloorSpec } from './tower.js';
import { buildSeasonMatchSpec, getSeasonKey } from './season.js';

export { getSeasonKey };

export const CAMPAIGN_LEVEL_COUNT = 1000;

export const MODE_INFO = {
  classic: {
    id: 'classic',
    banner: '解救蓝色箭头',
    title: '解救蓝箭',
    subtitle: '点击无遮挡箭头飞出，开辟通道助蓝色主箭逃离！',
    objective: 'free_blue',
  },
  clear_all: {
    id: 'clear_all',
    banner: '清空全部箭头',
    title: '全图清空',
    subtitle: '点击或滑动拨弦逐个抽离全部箭头，享受极致连击解压！',
    objective: 'clear_all',
  },
  twist: {
    id: 'twist',
    banner: '机关奇遇迷阵',
    title: '机关奇遇',
    subtitle: '金钥解锁 · 冰封融化 · 引信拆弹 · 双子连动 · 铃音共鸣',
    objective: 'free_blue',
  },
  concert: {
    id: 'concert',
    banner: '音律乐章独奏',
    title: '音律乐章',
    subtitle: '随节拍连点或拨弦扫箭奏响整首名曲，蓄满共鸣释放和弦齐飞！',
    objective: 'clear_all',
  },
  echo: {
    id: 'echo',
    banner: '听音复刻旋律',
    title: '听音复刻',
    subtitle: '先听示范：记住音符箭的发光顺序，再按同样顺序放飞，把旋律原样奏回来！',
    objective: 'echo',
  },
  daily: {
    id: 'daily',
    banner: '每日极限挑战',
    title: '每日挑战',
    subtitle: '每日全球同题，刷新你的最短步数、用时与连续打卡纪录！',
    objective: 'free_blue',
  },
  weekly: {
    id: 'weekly',
    banner: '每周音律试炼',
    title: '每周挑战',
    subtitle: '每周精选音律机关大阵，通关即得丰厚音符币与专属星标！',
    objective: 'free_blue',
  },
  rush: {
    id: 'rush',
    banner: '限时极速冲刺',
    title: '限时冲刺',
    subtitle: '60 秒极限逃脱，每解救一支蓝箭奖励 +15 秒！',
    objective: 'free_blue',
  },
  custom: {
    id: 'custom',
    banner: '自定义工坊试炼',
    title: '自定义试炼',
    subtitle: '自由组合 22 种棋盘剪影、难度、机关与种子，一键分享好友同题PK！',
    objective: 'free_blue',
  },
  tower: {
    id: 'tower',
    banner: '清音试炼塔',
    title: '清音试炼塔',
    subtitle: '每周全球同塔 · 3心跨层续航 · 过层抽取音律祝福冲击更高楼层！',
    objective: 'free_blue',
  },
  zen: {
    id: 'zen',
    banner: '禅韵静心清音',
    title: '禅韵解压',
    subtitle: '不扣红心、不计步数，随柔和环境乐音一盘接一盘静心拨弦解压！',
    objective: 'clear_all',
  },
  season: {
    id: 'season',
    banner: '清音赛季排位',
    title: '赛季排位',
    subtitle: '1v1 同段位限时竞速破阵，胜者加星晋级，冲击清音王者！',
    objective: 'free_blue',
  },
  endgame: {
    id: 'endgame',
    banner: '每日极限残局',
    title: '每日残局',
    subtitle: '一箭定音！仅 1 颗红心 + 严格限步，一步算错满盘皆输！',
    objective: 'free_blue',
  },
};

/** 10 大百关主题章节（每 100 关独立主题剪影池、主打曲目、专属大关主与章节宝箱） */
export const REALMS = [
  { id: 0, range: '1-100', name: '初弦启程', short: '初弦', badge: '🌱', songId: 'canon', bossShape: 'master_heart', chestCoins: 50, shapes: ['heart', 'diamond', 'star', 'cat', 'clover', 'note', 'butterfly', 'bear'] },
  { id: 1, range: '101-200', name: '竹韵清泉', short: '竹韵', badge: '🎋', songId: 'jasmine', bossShape: 'bell', chestCoins: 60, shapes: ['fish', 'moon', 'lantern', 'clover', 'tree', 'butterfly', 'bell', 'note'] },
  { id: 2, range: '201-300', name: '星夜协奏', short: '星夜', badge: '🌙', songId: 'twinkle', bossShape: 'star', chestCoins: 70, shapes: ['star', 'moon', 'rocket', 'diamond', 'hourglass', 'note', 'crown', 'lightning'] },
  { id: 3, range: '301-400', name: '莱茵华章', short: '华章', badge: '🎹', songId: 'elise', bossShape: 'crown', chestCoins: 80, shapes: ['crown', 'heart', 'butterfly', 'diamond', 'shield', 'bell', 'infinity', 'cat'] },
  { id: 4, range: '401-500', name: '碧海帆影', short: '碧海', badge: '⚓', songId: 'greensleeves', bossShape: 'anchor', chestCoins: 90, shapes: ['anchor', 'fish', 'shield', 'hourglass', 'lightning', 'rocket', 'clover', 'tree'] },
  { id: 5, range: '501-600', name: '月夜花江', short: '花江', badge: '🏮', songId: 'moonriver', bossShape: 'lantern', chestCoins: 100, shapes: ['lantern', 'moon', 'fish', 'bell', 'heart', 'butterfly', 'note', 'tree'] },
  { id: 6, range: '601-700', name: '欢歌盛典', short: '盛典', badge: '🎉', songId: 'ode', bossShape: 'trophy', chestCoins: 110, shapes: ['trophy', 'crown', 'star', 'lightning', 'rocket', 'diamond', 'shield', 'bear'] },
  { id: 7, range: '701-800', name: '天鹅湖畔', short: '天鹅', badge: '♪', songId: 'swanlake', bossShape: 'infinity', chestCoins: 120, shapes: ['infinity', 'butterfly', 'heart', 'moon', 'diamond', 'hourglass', 'bell', 'note'] },
  { id: 8, range: '801-900', name: '金蛇狂想', short: '狂想', badge: '⚡', songId: 'golden_snake', bossShape: 'shield', chestCoins: 140, shapes: ['lightning', 'lantern', 'shield', 'rocket', 'crown', 'trophy', 'anchor', 'fish'] },
  { id: 9, range: '901-1000', name: '神话乐殿', short: '神话', badge: '🏆', songId: 'turkish', bossShape: 'master_heart', chestCoins: 200, shapes: ['master_heart', 'crown', 'trophy', 'infinity', 'bell', 'note', 'star', 'diamond'] },
];

/** 将内部难度系数映射为直观易懂的星级档位（避免 3000 关出现无意义的“难度 38.2”） */
export function formatDifficultyTier(difficulty = 1.0) {
  const d = Number(difficulty) || 1.0;
  if (d < 2.0) return { tier: 1, name: '入门', stars: '★', label: '入门 ★' };
  if (d < 3.5) return { tier: 2, name: '轻松', stars: '★★', label: '轻松 ★★' };
  if (d < 5.5) return { tier: 3, name: '烧脑', stars: '★★★', label: '烧脑 ★★★' };
  if (d < 8.0) return { tier: 4, name: '大师', stars: '★★★★', label: '大师 ★★★★' };
  if (d < 10.0) return { tier: 5, name: '宗师', stars: '★★★★★', label: '宗师 ★★★★★' };
  return { tier: 6, name: '神话', stars: '★★★★★+', label: '神话 ★★★★★+' };
}

/**
 * 前 20 关平滑教学梯度（彻底消除第 2 关从 5 步跳到 21 步的新手断崖！）：
 * 顺序引导：点按飞出 → 方向拨弦 → 避开阻挡 → 开启射线 → 连击和声 → 舒压关 → 撤回与反转 → 共鸣齐飞
 */
const CLASSIC_ONBOARDING = {
  2: { shapeId: 'diamond', scale: 0.78, minBlueMoves: 4, maxBlueMoves: 7, trapLayers: 2, desc: '👆 试着「顺着箭头指向」滑动手指，体验方向拨弦连扫飞出！' },
  3: { shapeId: 'star', scale: 0.8, minBlueMoves: 5, maxBlueMoves: 8, trapLayers: 2, desc: '⚠ 观察前方直线：点击被其他箭挡住的箭头会弹回并扣 1 颗红心' },
  4: { shapeId: 'cat', scale: 0.84, minBlueMoves: 5, maxBlueMoves: 9, trapLayers: 3, desc: '🔦 已解锁「射线」工具：打开可一眼区分绿线(可飞)与灰线(受阻)' },
  5: { shapeId: 'crown', scale: 0.86, minBlueMoves: 6, maxBlueMoves: 10, trapLayers: 3, desc: '⚔ 首场小考！连续放飞 4 支以上箭头，触发【华彩和声】伴奏！' },
  6: { shapeId: 'clover', scale: 0.82, minBlueMoves: 4, maxBlueMoves: 7, trapLayers: 2, desc: '🌿 舒压呼吸关：放松节奏，感受每关通关时的完整乐句收尾' },
  7: { shapeId: 'butterfly', scale: 0.88, minBlueMoves: 6, maxBlueMoves: 10, trapLayers: 3, desc: '✨ 蓄满音乐条共鸣能量，即可释放「共鸣齐飞」一键扫飞 3 支自由箭！' },
  8: { shapeId: 'note', scale: 0.88, minBlueMoves: 6, maxBlueMoves: 11, trapLayers: 3, desc: '🔄 走错或被卡住？善用底部「反转」与「撤回」轻松破局' },
  9: { shapeId: 'hourglass', scale: 0.9, minBlueMoves: 7, maxBlueMoves: 12, trapLayers: 3, desc: '🔥 冲刺热身：沿着外围向内逐层剥离，为中央蓝箭开辟通道' },
  10: { shapeId: 'crown', scale: 0.94, minBlueMoves: 8, maxBlueMoves: 13, trapLayers: 4, desc: '👑 第一阶关主！清空通道解救蓝箭，解锁更多玩法与乐曲！' },
};

/** 微观 10 关锯齿呼吸节奏（pos = 0..9 对应每 10 关中的第 1..10 关） */
export const WAVE_PROFILE = [
  { mul: 0.88, role: '热身', icon: '', isBoss: false, isRest: false },
  { mul: 0.93, role: '标准', icon: '', isBoss: false, isRest: false },
  { mul: 0.98, role: '标准', icon: '', isBoss: false, isRest: false },
  { mul: 1.04, role: '进阶', icon: '', isBoss: false, isRest: false },
  { mul: 1.13, role: '精英', icon: '⚔', isBoss: true, isRest: false },
  { mul: 0.86, role: '舒压', icon: '🌿', isBoss: false, isRest: true },
  { mul: 1.02, role: '标准', icon: '', isBoss: false, isRest: false },
  { mul: 1.08, role: '进阶', icon: '', isBoss: false, isRest: false },
  { mul: 1.15, role: '冲刺', icon: '🔥', isBoss: false, isRest: false },
  { mul: 1.24, role: '关主', icon: '👑', isBoss: true, isRest: false },
];

/** 保持 1–1000 关主线形状池不变，确保 V1 确定性指纹 100% 向后兼容 */
const SHAPE_ROTATION = [
  'heart',
  'diamond',
  'star',
  'cat',
  'crown',
  'butterfly',
  'lightning',
  'rocket',
  'hourglass',
  'shield',
  'clover',
  'infinity',
  'tree',
  'trophy',
  'bear',
];

/** 含 6 款全新东方与音律美学剪影的扩展池（用于音律乐章、无尽神域 1001+ 与自定义工坊） */
export const ALL_SHAPE_IDS = [
  ...SHAPE_ROTATION,
  'master_heart',
  'note',
  'moon',
  'fish',
  'lantern',
  'anchor',
  'bell',
];

const CONCERT_SHAPES = [
  'note',
  'bell',
  'heart',
  'star',
  'butterfly',
  'moon',
  'fish',
  'lantern',
  'crown',
  'anchor',
];

const BOSS_SHAPES = ['master_heart', 'crown', 'trophy', 'shield', 'star', 'butterfly', 'clover', 'infinity'];

/**
 * 宏观基准难度 M(chapter)：每 10 关递增，前快后稳，在第 1000 关（chapter=99, 关主 ×1.24）精准达到 10.0！
 */
export function getMacroBase(chapter) {
  if (chapter <= 9) {
    return 1.15 + chapter * (2.05 / 9);
  }
  if (chapter <= 29) {
    return 3.2 + (chapter - 9) * 0.1;
  }
  if (chapter <= 59) {
    return 5.2 + (chapter - 29) * (1.7 / 30);
  }
  if (chapter <= 99) {
    return 6.9 + (chapter - 59) * (1.16 / 40);
  }
  return 8.06 + (chapter - 99) * 0.04;
}

export function getRealmInfo(num) {
  const realmIdx = Math.floor((Math.max(1, num) - 1) / 100);
  if (realmIdx < REALMS.length) return REALMS[realmIdx];
  return {
    id: realmIdx,
    range: `${realmIdx * 100 + 1}-${(realmIdx + 1) * 100}`,
    name: '无尽神域',
    short: '无尽',
    badge: '∞',
  };
}

/** 根据模式、关号、难度系数和波浪角色确定性地编排机关配置 */
function computeTwistConfig(mode, num, chapter, pos, difficulty, wave) {
  if (mode === 'clear_all') return null;

  if (mode === 'concert') {
    const cycle = Math.floor((num - 1) / SONGS.length);
    if (cycle === 0) {
      return pos % 3 === 2 ? { chimes: 2, pitches: 3 } : { chimes: 2 };
    }
    return { chimes: 2, ice: 1, pitches: 3 };
  }

  // 解救蓝箭模式：1–20 关纯净无机关，第 21 关起按明确规律逐步解锁（1–1000 保持 V1 一致！）
  if (mode === 'classic') {
    if (num <= 20) return null;
    if (wave.isRest && num <= 200) return null;

    if (num <= 30) {
      if (pos === 9) return { keys: 1, ice: 1 };
      return pos % 2 === 0 ? { ice: 1 } : { keys: 1 };
    }
    if (num <= 50) {
      if (pos === 9) return { keys: 1, ice: 2 };
      if (pos === 4) return { twins: 1, ice: 1 };
      const pool = [{ twins: 1 }, { bombs: 1 }, { keys: 1 }, { ice: 2 }];
      return pool[(chapter + pos) % pool.length];
    }
    if (num <= 100) {
      if (pos === 9) return { keys: 1, ice: 2, twins: 1, pitches: 3 };
      if (pos === 4) return { twins: 1, bombs: 1 };
      const pool = [
        { keys: 1, ice: 1, pitches: 3 },
        { twins: 1, ice: 1 },
        { bombs: 1, ice: 1 },
        { keys: 1, twins: 1 },
      ];
      return pool[(chapter * 3 + pos) % pool.length];
    }
    if (num <= 300) {
      if (pos === 9) return { keys: 1, ice: 2, bombs: 1, twins: 1 };
      if (pos === 4) return { keys: 1, ice: 2, twins: 1 };
      if (wave.isRest) return { ice: 2 };
      const pool = [
        { keys: 1, ice: 2 },
        { twins: 1, bombs: 1 },
        { keys: 1, twins: 1 },
        { bombs: 1, ice: 2 },
      ];
      return pool[(chapter * 5 + pos) % pool.length];
    }
    if (num <= 600) {
      if (pos === 9) return { keys: 2, ice: 2, bombs: 1, twins: 1 };
      if (pos === 4) return { keys: 1, ice: 2, bombs: 1, twins: 1 };
      if (wave.isRest) return { keys: 1, ice: 1 };
      const pool = [
        { keys: 1, ice: 2, twins: 1 },
        { keys: 1, bombs: 1, ice: 2 },
        { twins: 1, bombs: 1, ice: 1 },
        { keys: 2, ice: 2 },
      ];
      return pool[(chapter * 7 + pos) % pool.length];
    }
    if (num <= 1000) {
      if (pos === 9) return { keys: 2, ice: 3, bombs: 1, twins: 2 };
      if (pos === 4) return { keys: 2, ice: 2, bombs: 1, twins: 1 };
      if (wave.isRest) return { twins: 1, ice: 2 };
      const pool = [
        { keys: 1, ice: 2, bombs: 1, twins: 1 },
        { keys: 2, ice: 2, twins: 1 },
        { keys: 1, ice: 3, bombs: 1, twins: 1 },
        { keys: 2, bombs: 1, twins: 1 },
      ];
      return pool[(chapter * 11 + pos) % pool.length];
    }
    // 1001+ 无尽神域加入第 5 机关「铃音箭」
    if (pos === 9) return { keys: 2, ice: 3, bombs: 1, twins: 2, chimes: 2 };
    if (pos === 4) return { keys: 2, ice: 2, bombs: 1, twins: 1, chimes: 1 };
    if (wave.isRest) return { twins: 1, ice: 2, chimes: 2 };
    return { keys: 1, ice: 2, bombs: 1, twins: 1, chimes: 1 };
  }

  // 机关奇遇模式（twist）：循序渐进分阶段引入 5 大机关（每种先练 2-3 关再引新机关，避免新手信息过载！）
  // L1-2: 金钥锁门 | L3-5: 冰封融化 | L6-8: 定时炸弹 | L9-11: 双子连动 | L12-15: 铃音共鸣
  if (num <= 15) {
    const tIntro = [
      { keys: 1 }, // L1: 金钥入门
      { keys: 1 }, // L2: 金钥进阶
      { ice: 1 }, // L3: 冰封入门
      { ice: 2 }, // L4: 冰封进阶
      { keys: 1, ice: 1 }, // L5: 金钥 + 冰封合练
      { bombs: 1 }, // L6: 定时炸弹入门
      { bombs: 1, ice: 1 }, // L7: 炸弹 + 冰封
      { bombs: 1, keys: 1 }, // L8: 炸弹 + 金钥
      { twins: 1 }, // L9: 双子连动入门
      { twins: 1, ice: 1 }, // L10: 双子 + 冰封
      { twins: 1, keys: 1 }, // L11: 双子 + 金钥
      { ice: 2, chimes: 1 }, // L12: 铃音共鸣入门（全体冰-2）
      { bombs: 1, chimes: 1 }, // L13: 铃音救弹（引信+2）
      { keys: 1, ice: 2, chimes: 1 }, // L14: 三机关协同
      { keys: 1, ice: 2, bombs: 1, chimes: 1 }, // L15: 阶末小考
    ];
    return tIntro[num - 1];
  }
  if (num <= 30) {
    if (pos === 9) return { keys: 1, ice: 2, bombs: 1, twins: 1, chimes: 1 };
    if (wave.isRest) return { keys: 1, ice: 1, chimes: 1 };
    const pool = [
      { keys: 1, ice: 2, chimes: 1, pitches: 3 },
      { twins: 1, bombs: 1, chimes: 1 },
      { keys: 1, twins: 1, pitches: 3 },
      { ice: 2, bombs: 1, chimes: 1 },
    ];
    return pool[(chapter * 3 + pos) % pool.length];
  }
  if (num <= 100) {
    if (pos === 9) return { keys: 2, ice: 2, bombs: 1, twins: 1, chimes: 1 };
    if (pos === 4) return { keys: 1, ice: 2, bombs: 1, twins: 1, chimes: 1 };
    if (wave.isRest) return { twins: 1, ice: 2, chimes: 1 };
    const pool = [
      { keys: 1, ice: 2, twins: 1, chimes: 1 },
      { twins: 1, bombs: 1, ice: 2, chimes: 1 },
      { keys: 2, ice: 2, chimes: 1 },
      { keys: 1, bombs: 1, twins: 1 },
    ];
    return pool[(chapter * 5 + pos) % pool.length];
  }
  if (pos === 9) return { keys: 2, ice: 3, bombs: 2, twins: 2, chimes: 2 };
  if (pos === 4) return { keys: 2, ice: 2, bombs: 1, twins: 2, chimes: 1 };
  if (wave.isRest) return { keys: 1, ice: 2, twins: 1, chimes: 2 };
  const pool = [
    { keys: 1, ice: 2, bombs: 1, twins: 1, chimes: 1 },
    { keys: 2, ice: 2, bombs: 1, twins: 1, chimes: 1 },
    { keys: 1, ice: 3, bombs: 1, twins: 2, chimes: 1 },
    { keys: 2, ice: 3, twins: 1, chimes: 1 },
  ];
  return pool[(chapter * 7 + pos) % pool.length];
}

function twistTagAndDesc(cfg, mode) {
  if (!cfg) return { tag: '', desc: '' };
  const parts = [];
  if (cfg.keys) parts.push('🔑金钥');
  if (cfg.ice) parts.push('❄冰封');
  if (cfg.bombs) parts.push('💣炸弹');
  if (cfg.twins) parts.push('🔗双子');
  if (cfg.chimes) parts.push('🔔铃音');
  if (cfg.pitches) parts.push('🎼音高');
  if (cfg.prisms) parts.push('🧭棱镜');
  if (cfg.gates) parts.push('🚧闸门');
  if (cfg.pierce) parts.push('🌀穿云');
  if (cfg.mist) parts.push('🌫迷雾');
  const tag = parts.join('+');

  if (mode === 'concert') {
    return {
      tag: '🎼 乐章独奏',
      desc: '🎵 跟随音乐条节拍脉冲连点或按住拨弦扫箭，释放 🔔 铃音箭快速蓄满共鸣齐飞！',
    };
  }
  if (parts.length === 1) {
    if (cfg.keys) return { tag: '🔑 金钥锁门', desc: '先放飞金色钥匙箭，即可自动解锁对应锁门箭！' };
    if (cfg.ice) return { tag: '❄ 冰封融化', desc: '每放飞 1 支箭头，冰封数字 -1，归零自动破冰！' };
    if (cfg.bombs) return { tag: '💣 定时炸弹', desc: '每次操作炸弹引信 -1，务必在归零前优先放飞！' };
    if (cfg.twins) return { tag: '🔗 双子连动', desc: '两支紫色双子箭同步起飞，须两侧前方都畅通！' };
    if (cfg.chimes) return { tag: '🔔 铃音共鸣', desc: '放飞金色铃音箭，全体冰封 -2、炸弹引信 +2 并大幅充能共鸣！' };
  }
  if (parts.length >= 4) {
    return { tag: '全系复合机关', desc: '金钥、冰封、炸弹、双子与铃音箭全面合击，高阶烧脑试炼！' };
  }
  if (cfg.chimes && parts.length === 2 && cfg.ice) {
    return { tag, desc: '🔔 先放飞金色铃音箭可使全体冰封瞬间 -2，巧妙破局！' };
  }
  return { tag, desc: `本关启用 ${parts.join(' · ')} 复合机关，步步为营规划逃脱顺序！` };
}

/** 听音复刻可选曲库（排除算法即兴曲，保证每句都是能哼出来的名曲片段） */
const ECHO_SONGS = SONGS.filter((s) => !s.algorithmic && Array.isArray(s.melody) && s.melody.length >= 12);

/** 听音复刻乐句长度阶梯：3 音入门 → 7 音大师（每 12 步主线才出现 1 关，曲线刻意平缓） */
export function getEchoPhraseLength(num) {
  if (num <= 2) return 3;
  if (num <= 5) return 4;
  if (num <= 14) return 5;
  if (num <= 40) return 6;
  return 7;
}

/** 听音复刻关卡规格（确定性：同关号全员同棋盘、同乐句） */
function buildEchoSpec(num, chapter, pos, realm, wave) {
  const phraseLen = getEchoPhraseLength(num);
  const song = ECHO_SONGS[(num - 1) % ECHO_SONGS.length];
  const cycle = Math.floor((num - 1) / ECHO_SONGS.length);
  const span = Math.max(1, song.melody.length - phraseLen);
  // 首轮取名曲开头（最好认），之后每轮按 4 拍小节后移取新乐句
  const rawOffset = cycle === 0 ? 0 : (cycle * 8) % span;
  const offset = Math.max(0, Math.min(span, rawOffset - (rawOffset % 4)));
  const phrase = song.melody.slice(offset, offset + phraseLen);

  const macro = getMacroBase(chapter);
  const difficulty = Math.max(1.0, Math.round(macro * wave.mul * 0.78 * 10) / 10);
  const normD = Math.min(1, (difficulty - 1.0) / 9.0);
  const shapes = realm.shapes && realm.shapes.length > 0 ? realm.shapes : SHAPE_ROTATION;
  const shapeId = shapes[(num * 5 + pos + 7) % shapes.length];
  const scale = Math.round((0.88 + normD * 0.3) * 100) / 100;
  const seed = hashString(`${GENERATOR_VERSION}:echo:L${num}:${song.id}:${offset}`);
  // 示范节奏：随关号逐步加快（450ms → 330ms / 音）
  const beatMs = Math.round(60000 / (song.bpm || 100));
  const demoStepMs = Math.max(330, Math.min(620, Math.round(beatMs * 0.78 * (1 - Math.min(0.22, (num - 1) * 0.006)))));
  const diffTier = formatDifficultyTier(difficulty);

  return {
    id: `e${num}`,
    num,
    chapter: chapter + 1,
    pos,
    realm,
    tier: chapter + 1,
    tierName: `${realm.short} · 听音 ${phraseLen} 音`,
    difficulty,
    diffTier,
    wave,
    shapeId,
    scale,
    name: `${song.shortName} · ${SHAPES[shapeId].name}`,
    tag: `🎧 听音 ${phraseLen} 音`,
    desc: `🎧 先听示范：${phraseLen} 支音符箭会按旋律顺序依次发光，记住顺序后按同样顺序放飞，复刻《${song.shortName}》！`,
    forcedSongId: song.id,
    echoSongId: song.id,
    echoSongName: song.shortName,
    echoTimbre: song.timbre || 'harp',
    echoPhrase: phrase,
    echoPhraseLen: phraseLen,
    echoDemoStepMs: demoStepMs,
    handcrafted: false,
    seed,
    minBlueMoves: 6,
    targetMaxLen: Math.min(16, Math.round(10 + normD * 6)),
    spiralRate: Math.round((0.15 + normD * 0.12) * 100) / 100,
    trapLayers: Math.min(7, Math.round(3 + normD * 4)),
    bombSlack: 5,
    twistConfig: { pitches: phraseLen },
    reverseCharges: 0,
    variant: seed % 3,
  };
}

/**
 * 按需计算任意关号 (num >= 1，支持 1..1000 及 1001+ 无尽关) 的确定性规格配方。
 */
export function getLevelSpec(mode, levelIndex) {
  const num = Math.max(1, (levelIndex | 0) + 1);
  const chapter = Math.floor((num - 1) / 10);
  const pos = (num - 1) % 10;
  const realm = getRealmInfo(num);
  const wave = WAVE_PROFILE[pos];

  // 音律乐章模式：12 首名曲轮回乐章（每曲对应专属美学剪影与节拍难度）
  if (mode === 'concert') {
    const songCount = SONGS.length;
    const song = SONGS[(num - 1) % songCount];
    const cycle = Math.floor((num - 1) / songCount);
    const difficulty = Math.round((2.0 + ((num - 1) % songCount) * 0.35 + cycle * 1.4) * 10) / 10;
    const normD = Math.min(1, (difficulty - 1.0) / 9.0);
    const shapeId = CONCERT_SHAPES[(num - 1) % CONCERT_SHAPES.length];
    const scale = Math.round((1.0 + Math.min(0.28, normD * 0.3)) * 100) / 100;
    const twistConfig = computeTwistConfig('concert', num, chapter, pos, difficulty, wave);
    const twistInfo = twistTagAndDesc(twistConfig, 'concert');
    const seed = hashString(`${GENERATOR_VERSION}:concert:L${num}:${song.id}`);
    const cycleLabel = cycle === 0 ? `第 ${num} 乐章` : `安可第 ${cycle + 1} 轮`;

    return {
      id: `m${num}`,
      num,
      chapter: cycle + 1,
      pos: (num - 1) % songCount,
      realm: { id: cycle, range: `${cycle * songCount + 1}-${(cycle + 1) * songCount}`, name: '音律乐章', short: '乐章', badge: '🎼' },
      tier: cycle + 1,
      tierName: `${cycleLabel} · ${song.shortName}`,
      difficulty,
      wave,
      shapeId,
      scale,
      name: `${song.shortName} · ${SHAPES[shapeId].name}`,
      tag: `🎼 ${song.shortName}`,
      desc: twistInfo.desc,
      forcedSongId: song.id,
      handcrafted: false,
      seed,
      minBlueMoves: 8,
      targetMaxLen: Math.min(16, Math.round(11 + normD * 5)),
      spiralRate: Math.round((0.18 + normD * 0.1) * 100) / 100,
      trapLayers: 4,
      bombSlack: 5,
      twistConfig,
      reverseCharges: 2,
      variant: seed % 3,
    };
  }

  // 🎧 听音复刻：示范一句旋律 → 按发光顺序放飞音符箭复刻（无蓝箭、无其他机关，100% 无死锁）
  if (mode === 'echo') {
    return buildEchoSpec(num, chapter, pos, realm, wave);
  }

  // 主线 1–1000 关保持 V1 精确曲线；1001+ 无尽神域平滑处于 9.6 → 11.5+ 神话区（不回落至 7.1！）
  let difficulty;
  if (num <= CAMPAIGN_LEVEL_COUNT) {
    const macro = getMacroBase(chapter);
    const rawDiff = macro * wave.mul;
    difficulty = num === 1 ? 1.0 : Math.max(1.0, Math.round(rawDiff * 10) / 10);
  } else {
    const endlessChapter = Math.floor((num - 1001) / 10);
    const endlessBase = 10.0 + endlessChapter * 0.12;
    const endlessMul = 0.96 + (wave.mul - 0.86) * 0.44; // 0.96(舒压) ~ 1.127(关主)
    difficulty = Math.round(endlessBase * endlessMul * 10) / 10;
  }
  const normD = Math.min(1, (difficulty - 1.0) / 9.0);

  const onboarding = mode === 'classic' ? CLASSIC_ONBOARDING[num] || null : null;

  let shapeId;
  if (num === 1 && (mode === 'classic' || mode === 'clear_all')) {
    shapeId = 'heart';
  } else if (onboarding) {
    shapeId = onboarding.shapeId;
  } else if (pos === 9) {
    shapeId = num % 50 === 0 ? realm.bossShape || BOSS_SHAPES[chapter % BOSS_SHAPES.length] : BOSS_SHAPES[chapter % BOSS_SHAPES.length];
  } else if (num > CAMPAIGN_LEVEL_COUNT) {
    // 无尽神域 1001+ 启用全部 22 种剪影！
    const modeOffset = mode === 'clear_all' ? 5 : mode === 'twist' ? 11 : 0;
    shapeId = ALL_SHAPE_IDS[(num * 7 + chapter * 3 + modeOffset) % ALL_SHAPE_IDS.length];
  } else if (realm.shapes && realm.shapes.length > 0) {
    // 主题化百关章节剪影池：每 100 关拥有鲜明视觉主题，告别单一池子重复 66 次！
    const modeOffset = mode === 'clear_all' ? 3 : mode === 'twist' ? 5 : 0;
    shapeId = realm.shapes[(num * 3 + pos + modeOffset) % realm.shapes.length];
  } else {
    const modeOffset = mode === 'clear_all' ? 4 : mode === 'twist' ? 8 : 0;
    shapeId = SHAPE_ROTATION[(num * 7 + chapter * 3 + modeOffset) % SHAPE_ROTATION.length];
  }

  const baseScale = onboarding ? onboarding.scale : num <= 20 && mode === 'classic' ? 0.9 + (num - 10) * 0.01 : 1.0 + normD * 0.42;
  const scale = shapeId === 'master_heart' ? Math.min(1.12, 1.0 + normD * 0.1) : Math.round(baseScale * 100) / 100;

  const twistConfig = computeTwistConfig(mode, num, chapter, pos, difficulty, wave);
  const twistInfo = twistTagAndDesc(twistConfig, mode);

  let minBlueMoves;
  let maxBlueMoves;
  if (onboarding) {
    minBlueMoves = onboarding.minBlueMoves;
    maxBlueMoves = onboarding.maxBlueMoves;
  } else if (mode === 'classic' && num <= 20) {
    minBlueMoves = Math.round(7 + (num - 10) * 0.4);
    maxBlueMoves = Math.round(12 + (num - 10) * 0.6);
  } else if (mode === 'twist' && num <= 15) {
    minBlueMoves = Math.round(5 + (num - 1) * 0.42);
    maxBlueMoves = Math.round(9 + (num - 1) * 0.65);
  } else {
    minBlueMoves = Math.round(6 + normD * 18 + (wave.isBoss ? 2 : 0));
    maxBlueMoves = Math.round(minBlueMoves + 12 + normD * 10);
  }
  const targetMaxLen = onboarding ? 11 : Math.min(20, Math.round(11 + normD * 8));
  const spiralRate = onboarding ? 0.14 : Math.round((0.17 + normD * 0.17) * 100) / 100;
  const trapLayers = onboarding ? onboarding.trapLayers : Math.min(9, Math.round(4 + normD * 5));
  const bombSlack = difficulty >= 7.5 ? 3 : difficulty >= 4.0 ? 4 : 5;
  const reverseCharges = difficulty >= 7.5 || (wave.isBoss && difficulty >= 4.5) ? 1 : 2;

  const seed = hashString(`${GENERATOR_VERSION}:${mode}:L${num}`);

  const baseName = SHAPES[shapeId].name;
  const roleTag = wave.icon ? `${wave.icon}${wave.role}` : `${realm.short}`;
  const diffTier = formatDifficultyTier(difficulty);
  const tag =
    num === 1 && (mode === 'classic' || mode === 'clear_all')
      ? mode === 'classic'
        ? '新手启程'
        : '原版全清'
      : twistInfo.tag
        ? `${wave.icon ? wave.icon + ' ' : ''}${twistInfo.tag}`
        : roleTag;

  return {
    id: `${mode[0]}${num}`,
    num,
    chapter: chapter + 1,
    pos,
    realm,
    tier: chapter + 1,
    tierName: `${realm.short} · ${diffTier.label}`,
    difficulty,
    diffTier,
    wave,
    shapeId,
    scale,
    name: wave.isBoss ? `${wave.icon}${baseName}` : mode === 'clear_all' ? `${baseName}全清` : baseName,
    tag,
    desc:
      onboarding?.desc ||
      twistInfo.desc ||
      (wave.isRest && num > 10 ? '🌿 本关为每 10 关专属舒压呼吸关，享受丝滑连击吧！' : ''),
    forcedSongId: pos === 0 && num > 1 && realm.songId ? realm.songId : null,
    handcrafted: num === 1 && (mode === 'classic' || mode === 'clear_all'),
    seed,
    minBlueMoves,
    maxBlueMoves,
    targetMaxLen,
    spiralRate,
    trapLayers,
    bombSlack,
    twistConfig,
    reverseCharges,
    variant: chapter === 0 && pos < 5 ? 0 : seed % 3,
  };
}

/** 构建自定义工坊试炼规格 */
export function buildCustomSpec(opts = {}) {
  const shapeId = SHAPES[opts.shapeId] ? opts.shapeId : 'note';
  const difficulty = Math.max(1.0, Math.min(10.0, Number(opts.difficulty) || 4.0));
  const normD = Math.min(1, (difficulty - 1.0) / 9.0);
  const objective = opts.objective === 'clear_all' ? 'clear_all' : 'free_blue';
  const twistPreset = opts.twistPreset || 'none';
  const seedNum = Number.isFinite(Number(opts.seed))
    ? Math.max(1, Math.min(999999, Math.floor(Number(opts.seed))))
    : 2026;

  let twistConfig = null;
  if (twistPreset === 'basic') twistConfig = { keys: 1, ice: 2, chimes: 1 };
  else if (twistPreset === 'all') twistConfig = { keys: 1, ice: 2, bombs: 1, twins: 1, chimes: 1 };
  else if (twistPreset === 'chime') twistConfig = { ice: 3, chimes: 2 };
  else if (twistPreset === 'spatial') twistConfig = { prisms: 1, gates: 2, pierce: 1, mist: 3, chimes: 1 };

  const twistInfo = twistTagAndDesc(twistConfig, 'custom');
  const scale = shapeId === 'master_heart' ? 1.0 : Math.round((1.0 + normD * 0.36) * 100) / 100;
  const giftSong = opts.giftSongId ? SONGS.find((s) => s.id === opts.giftSongId) || null : null;
  const giftMsgId = Number.isInteger(Number(opts.giftMsgId)) && Number(opts.giftMsgId) >= 0 ? Number(opts.giftMsgId) : null;
  const isMusicalGift = Boolean(giftSong);

  return {
    id: `custom-${shapeId}-${difficulty.toFixed(1)}-${objective}-${twistPreset}-${seedNum}`,
    num: seedNum,
    chapter: 1,
    pos: 0,
    realm: isMusicalGift
      ? { name: '音乐礼盒', short: '送歌', badge: '🎁' }
      : { name: '自定义工坊', short: '工坊', badge: '🛠' },
    tierName: isMusicalGift ? `🎁 送歌 ·《${giftSong.shortName}》` : `自定义 · 难度 ${difficulty.toFixed(1)}`,
    difficulty,
    wave: WAVE_PROFILE[3],
    shapeId,
    scale,
    objective,
    twistPreset,
    customSeed: seedNum,
    giftSongId: giftSong ? giftSong.id : null,
    giftMsgId: isMusicalGift ? (giftMsgId ?? 0) : null,
    forcedSongId: giftSong ? giftSong.id : null,
    name: isMusicalGift ? `🎁《${giftSong.shortName}》· ${SHAPES[shapeId].name}` : `${SHAPES[shapeId].name} #${seedNum}`,
    tag: isMusicalGift
      ? `🎁 音乐礼盒 · ${giftSong.shortName}`
      : twistInfo.tag || (objective === 'clear_all' ? '自定义全清' : '自定义蓝箭'),
    desc: isMusicalGift
      ? `🎁 好友用箭阵为你包好了一首《${giftSong.name}》，解开箭阵即可完整聆听并拆开祝福！`
      : twistInfo.desc || `自定义工坊 · 种子 #${seedNum}（点击「分享」即可发给好友同题挑战）`,
    handcrafted: false,
    seed: hashString(`${GENERATOR_VERSION}:custom:${shapeId}:${difficulty.toFixed(1)}:${objective}:${twistPreset}:${seedNum}`),
    minBlueMoves: Math.round(6 + normD * 16),
    targetMaxLen: Math.min(19, Math.round(11 + normD * 7)),
    spiralRate: Math.round((0.18 + normD * 0.14) * 100) / 100,
    trapLayers: Math.min(8, Math.round(4 + normD * 4)),
    bombSlack: difficulty >= 7 ? 3 : 4,
    twistConfig,
    reverseCharges: 2,
    variant: seedNum % 3,
  };
}

/** 获取某个 10 关小阶的摘要信息（供选关弹窗展示难度规律） */
export function getChapterSummary(mode, chapterIdx) {
  const startNum = chapterIdx * 10 + 1;
  const endNum = startNum + 9;
  const first = getLevelSpec(mode, startNum - 1);
  const last = getLevelSpec(mode, endNum - 1);
  const realm = getRealmInfo(startNum);

  if (mode === 'concert') {
    return {
      chapter: chapterIdx + 1,
      range: `${startNum}-${endNum}`,
      realm: first.realm,
      minDiff: first.difficulty,
      maxDiff: last.difficulty,
      summary: `🎼 ${SONGS.length}首名曲完整乐章 · 难度 ${first.difficulty.toFixed(1)}~${last.difficulty.toFixed(1)} · 节拍连奏`,
    };
  }

  if (mode === 'echo') {
    return {
      chapter: chapterIdx + 1,
      range: `${startNum}-${endNum}`,
      realm,
      minDiff: first.difficulty,
      maxDiff: last.difficulty,
      summary: `🎧 听音复刻 · ${first.echoPhraseLen}~${last.echoPhraseLen} 音乐句 · 先听后奏`,
    };
  }

  const hasTwists = Boolean(last.twistConfig || getLevelSpec(mode, startNum + 3).twistConfig);
  const mechanicNote =
    mode === 'clear_all'
      ? '纯享无机关全清'
      : hasTwists
        ? '含特殊机关组合'
        : '纯净逻辑互锁';

  return {
    chapter: chapterIdx + 1,
    range: `${startNum}-${endNum}`,
    realm,
    minDiff: Math.min(first.difficulty, getLevelSpec(mode, startNum + 4).difficulty),
    maxDiff: last.difficulty,
    summary: `${realm.badge}${realm.name} · 难度 ${first.difficulty.toFixed(1)}~${last.difficulty.toFixed(1)} · ${mechanicNote}`,
  };
}

const MAX_CACHE_SIZE = 60;
const LEVEL_CACHE = new Map();

function cacheGet(key) {
  if (!LEVEL_CACHE.has(key)) return null;
  const val = LEVEL_CACHE.get(key);
  LEVEL_CACHE.delete(key);
  LEVEL_CACHE.set(key, val);
  return val;
}

function cacheSet(key, val) {
  if (LEVEL_CACHE.has(key)) LEVEL_CACHE.delete(key);
  LEVEL_CACHE.set(key, val);
  if (LEVEL_CACHE.size > MAX_CACHE_SIZE) {
    const oldestKey = LEVEL_CACHE.keys().next().value;
    LEVEL_CACHE.delete(oldestKey);
  }
}

export function getCampaignLength(mode) {
  if (mode === 'classic' || mode === 'clear_all' || mode === 'twist' || mode === 'echo') {
    return CAMPAIGN_LEVEL_COUNT;
  }
  if (mode === 'concert') {
    return SONGS.length * 10; // 100 乐章（10 轮完整安可）+ 无尽续演
  }
  return 0;
}

/**
 * 按需实时生成任意关卡并返回全新可变运行态对象。
 */
export function buildLevel(mode, levelIndexOrSpec) {
  let spec;
  if (mode === 'custom') {
    spec =
      levelIndexOrSpec && typeof levelIndexOrSpec === 'object' && levelIndexOrSpec.shapeId
        ? buildCustomSpec(levelIndexOrSpec)
        : buildCustomSpec({});
  } else if (mode === 'tower') {
    const isObj = levelIndexOrSpec && typeof levelIndexOrSpec === 'object';
    const wk = isObj && typeof levelIndexOrSpec.weekKey === 'string' && levelIndexOrSpec.weekKey ? levelIndexOrSpec.weekKey : getWeekKey();
    const fl = isObj ? levelIndexOrSpec.floor : Math.max(1, (Number(levelIndexOrSpec) || 0) + (Number(levelIndexOrSpec) === 0 ? 1 : 0));
    spec = buildTowerFloorSpec(wk, fl, formatDifficultyTier);
  } else if (mode === 'season') {
    const isObj = levelIndexOrSpec && typeof levelIndexOrSpec === 'object';
    const sk =
      isObj && typeof levelIndexOrSpec.seasonKey === 'string' && levelIndexOrSpec.seasonKey
        ? levelIndexOrSpec.seasonKey
        : getSeasonKey();
    const tierIdx = isObj ? Math.max(0, Number(levelIndexOrSpec.tierIdx) || 0) : 0;
    const matchIdx = isObj ? Math.max(0, Number(levelIndexOrSpec.matchIdx) || 0) : Math.max(0, Number(levelIndexOrSpec) || 0);
    spec = buildSeasonMatchSpec(sk, tierIdx, matchIdx, formatDifficultyTier);
  } else if (mode === 'endgame') {
    const today =
      typeof levelIndexOrSpec === 'string' && levelIndexOrSpec
        ? levelIndexOrSpec
        : levelIndexOrSpec && typeof levelIndexOrSpec === 'object' && levelIndexOrSpec.date
          ? levelIndexOrSpec.date
          : getTodayKey();
    const h = hashString(`${GENERATOR_VERSION}:endgame:${today}`);
    const endgameShapes = ['diamond', 'star', 'heart', 'shield', 'crown', 'note', 'hourglass', 'bell', 'moon', 'lantern'];
    const shapeId = endgameShapes[h % endgameShapes.length];
    const difficulty = 4.6;
    const twistPool = [
      null,
      { ice: 1 },
      { keys: 1 },
      { ice: 1, chimes: 1 },
      { pierce: 1, gates: 1 },
      { prisms: 1, mist: 2 },
    ];
    const twistConfig = twistPool[(h >> 3) % twistPool.length];
    const globalPassRate = 16 + (h % 19); // 16%~34% 拟真一次破局率
    spec = {
      id: `endgame-${today}`,
      num: 1,
      chapter: 1,
      pos: 0,
      realm: { name: '每日残局', short: '残局', badge: '🎯' },
      tierName: `残局 · 一次破局率 ${globalPassRate}%`,
      difficulty,
      diffTier: formatDifficultyTier(difficulty),
      wave: WAVE_PROFILE[9],
      shapeId,
      scale: 0.86,
      name: `一箭定音 · ${today.slice(5)}`,
      tag: '🎯 1心限步残局',
      desc: '🎯 每日极限残局：仅 1 颗红心 + 严格限步，深思熟虑一击破阵！',
      handcrafted: false,
      seed: h,
      minBlueMoves: 4,
      maxBlueMoves: 7,
      targetMaxLen: 12,
      spiralRate: 0.24,
      trapLayers: 4,
      bombSlack: 4,
      twistConfig,
      reverseCharges: 0,
      variant: h % 3,
      globalPassRate,
    };
  } else if (mode === 'daily') {
    const today =
      typeof levelIndexOrSpec === 'string' && levelIndexOrSpec
        ? levelIndexOrSpec
        : levelIndexOrSpec && typeof levelIndexOrSpec === 'object' && levelIndexOrSpec.date
          ? levelIndexOrSpec.date
          : getTodayKey();
    const h = hashString(`${GENERATOR_VERSION}:daily:${today}`);
    const shapeId = ALL_SHAPE_IDS[h % ALL_SHAPE_IDS.length];
    const hasTwist = h % 2 === 0;
    const difficulty = hasTwist ? 4.2 : 3.5;
    spec = {
      id: `daily-${today}`,
      num: 1,
      chapter: 1,
      pos: 0,
      realm: { name: '每日同题', short: '每日', badge: '📅' },
      tierName: `每日 · 难度 ${difficulty.toFixed(1)}`,
      difficulty,
      wave: WAVE_PROFILE[4],
      shapeId,
      scale: 1.15,
      name: `每日挑战 · ${today}`,
      tag: hasTwist ? '今日含机关' : '今日标准',
      desc: hasTwist ? '今日限定加入特殊机关箭，全球玩家同题竞技！' : '全球同步今日种子，挑战最优步数通关！',
      seed: h,
      minBlueMoves: 10,
      targetMaxLen: 14,
      spiralRate: 0.24,
      trapLayers: 6,
      bombSlack: 4,
      twistConfig: hasTwist ? { keys: 1, ice: 1, chimes: 1 } : null,
      reverseCharges: 2,
      variant: h % 2,
    };
  } else if (mode === 'weekly') {
    const week =
      typeof levelIndexOrSpec === 'string' && levelIndexOrSpec
        ? levelIndexOrSpec
        : levelIndexOrSpec && typeof levelIndexOrSpec === 'object' && levelIndexOrSpec.week
          ? levelIndexOrSpec.week
          : getWeekKey();
    const h = hashString(`${GENERATOR_VERSION}:weekly:${week}`);
    const shapeId = ALL_SHAPE_IDS[(h + 7) % ALL_SHAPE_IDS.length];
    const difficulty = 5.2;
    spec = {
      id: `weekly-${week}`,
      num: 1,
      chapter: 1,
      pos: 9,
      realm: { name: '每周试炼', short: '每周', badge: '🏅' },
      tierName: `每周 · ${formatDifficultyTier(difficulty).label}`,
      difficulty,
      diffTier: formatDifficultyTier(difficulty),
      wave: WAVE_PROFILE[9],
      shapeId,
      scale: 1.18,
      name: `每周挑战 · ${week}`,
      tag: '🎼 音律大阵',
      desc: '🏅 本周限定音律机关阵（含 🔔铃音 + 🎼音高箭），首通获赠 +45 音符币！',
      seed: h,
      minBlueMoves: 10,
      maxBlueMoves: 20,
      targetMaxLen: 15,
      spiralRate: 0.25,
      trapLayers: 6,
      bombSlack: 4,
      twistConfig: { keys: 1, ice: 2, chimes: 1, pitches: 3 },
      reverseCharges: 2,
      variant: h % 3,
    };
  } else if (mode === 'rush') {
    const stage = typeof levelIndexOrSpec === 'number' ? levelIndexOrSpec : 0;
    const shapeId = SHAPE_ROTATION[(stage * 3 + 1) % SHAPE_ROTATION.length];
    const difficulty = Math.min(9.5, Math.round((1.5 + stage * 0.45) * 10) / 10);
    const rushScale = Math.min(1.34, 1.0 + Math.floor(stage / 3) * 0.08);
    const today = getTodayKey();
    spec = {
      id: `rush-${stage}`,
      num: stage + 1,
      chapter: 1,
      pos: stage % 10,
      realm: { name: '限时冲刺', short: '冲刺', badge: '⚡' },
      tierName: `第 ${stage + 1} 波 · 难度 ${difficulty.toFixed(1)}`,
      difficulty,
      wave: WAVE_PROFILE[stage % 10],
      shapeId,
      scale: rushScale,
      name: `第 ${stage + 1} 波 · ${SHAPES[shapeId].name}`,
      tag: `第 ${stage + 1} 波`,
      seed: hashString(`${GENERATOR_VERSION}:rush:${today}:S${stage}`),
      minBlueMoves: Math.min(14, 5 + Math.floor(stage * 0.8)),
      targetMaxLen: Math.min(17, 11 + Math.floor(stage / 2)),
      spiralRate: Math.min(0.3, 0.18 + stage * 0.015),
      trapLayers: Math.min(8, 4 + Math.floor(stage / 2)),
      bombSlack: 4,
      twistConfig:
        stage >= 3 && stage % 2 === 1 ? { ice: 1, chimes: 1 } : stage >= 6 && stage % 3 === 0 ? { keys: 1 } : null,
      reverseCharges: 1,
      variant: stage % 3,
    };
  } else if (mode === 'zen') {
    const stage = Math.max(0, typeof levelIndexOrSpec === 'number' ? levelIndexOrSpec | 0 : 0);
    const zenShapes = ['heart', 'note', 'moon', 'fish', 'clover', 'butterfly', 'lantern', 'bell', 'star', 'cat', 'tree', 'diamond'];
    const shapeId = zenShapes[stage % zenShapes.length];
    const difficulty = Math.round((1.8 + (stage % 5) * 0.35) * 10) / 10;
    const today = getTodayKey();
    const seed = hashString(`${GENERATOR_VERSION}:zen:${today}:Z${stage}`);
    spec = {
      id: `zen-${stage + 1}`,
      num: stage + 1,
      chapter: 1,
      pos: stage % 10,
      realm: { name: '禅韵解压', short: '禅韵', badge: '🌿' },
      tierName: `禅韵第 ${stage + 1} 盘 · 静心解压`,
      difficulty,
      diffTier: formatDifficultyTier(difficulty),
      wave: WAVE_PROFILE[5],
      shapeId,
      scale: Math.round((0.94 + (stage % 3) * 0.06) * 100) / 100,
      name: `静心第 ${stage + 1} 盘 · ${SHAPES[shapeId].name}`,
      tag: '🌿 禅韵解压',
      desc: '🌿 禅韵模式：不扣红心、不计步数，清完自动接下一盘，伴随调性轻音放松身心',
      handcrafted: false,
      seed,
      minBlueMoves: 6,
      targetMaxLen: 12,
      spiralRate: 0.16,
      trapLayers: 3,
      bombSlack: 5,
      twistConfig: stage % 3 === 2 ? { chimes: 2 } : null,
      reverseCharges: 3,
      variant: stage % 3,
    };
  } else {
    spec = getLevelSpec(mode, Math.max(0, levelIndexOrSpec | 0));
  }

  const hasBlue =
    mode === 'custom'
      ? spec.objective !== 'clear_all'
      : mode !== 'clear_all' && mode !== 'concert' && mode !== 'echo' && mode !== 'zen';

  const cacheKey = `${mode}:${spec.id}:${spec.seed}`;
  let base = cacheGet(cacheKey);
  if (!base) {
    if (spec.handcrafted) {
      const bp = buildScreenshotHeartLevel();
      // 修复：全图清空第 1 关不渲染误导性的蓝色主箭
      const arrows = bp.arrows.map((a) => ({
        ...a,
        kind: mode === 'clear_all' && a.kind === 'blue' ? 'normal' : a.kind,
        cells: a.cells.map((c) => [...c]),
      }));
      const report = verifyPuzzle(arrows, bp.width, bp.height);
      base = {
        width: bp.width,
        height: bp.height,
        maskGrid: bp.maskGrid,
        arrows,
        report,
        fingerprint: computeBoardFingerprint(bp.width, bp.height, arrows),
      };
    } else {
      const shape = getScaledShape(spec.shapeId, spec.scale || 1.0);
      base = generateShapePuzzle(shape, {
        seed: spec.seed,
        hasBlue,
        minBlueMoves: spec.minBlueMoves,
        maxBlueMoves: spec.maxBlueMoves ?? null,
        targetMaxLen: spec.targetMaxLen,
        spiralRate: spec.spiralRate,
        trapLayers: spec.trapLayers,
        bombSlack: spec.bombSlack,
        twistConfig: spec.twistConfig,
        variant: spec.variant || 0,
        attempts: spec.maxBlueMoves != null && spec.maxBlueMoves <= 13 ? 12 : 8,
      });
    }
    if (mode === 'echo') {
      base.echoPar = computeEchoParMoves(base.arrows, base.width, base.height);
    }
    if (mode !== 'rush') {
      cacheSet(cacheKey, base);
    }
  }

  const arrows = base.arrows.map((a) => ({
    ...a,
    cells: a.cells.map((c) => [c[0], c[1]]),
    keyUnlocked: a.kind === 'lock' ? false : true,
  }));

  const isClearAllObj = !hasBlue;
  const isEcho = mode === 'echo';
  let parMoves = isClearAllObj ? arrows.length : Math.max(1, base.report.minMovesToFreeBlue);
  if (mode === 'endgame') {
    spec = { ...spec, moveLimit: parMoves + 1 };
  }
  let echo = null;
  if (isEcho) {
    const pitchCount = arrows.filter((a) => a.kind === 'pitch').length;
    parMoves = Math.max(1, base.echoPar || pitchCount);
    echo = {
      songId: spec.echoSongId,
      songName: spec.echoSongName,
      timbre: spec.echoTimbre,
      phrase: (spec.echoPhrase || []).slice(0, pitchCount),
      demoStepMs: spec.echoDemoStepMs || 450,
    };
  }
  return {
    mode,
    spec,
    shape: SHAPES[spec.shapeId],
    width: base.width,
    height: base.height,
    maskGrid: base.maskGrid,
    arrows,
    fingerprint: base.fingerprint,
    parMoves,
    echo,
    report: base.report,
  };
}

/** 胜利弹窗期间异步预热下一关缓存，彻底消除大棋盘进关卡顿！ */
export function prewarmLevel(mode, levelIndexOrSpec) {
  try {
    if (mode === 'classic' || mode === 'clear_all' || mode === 'twist' || mode === 'concert' || mode === 'echo') {
      buildLevel(mode, Math.max(0, levelIndexOrSpec | 0));
    } else if (mode === 'tower' && levelIndexOrSpec && typeof levelIndexOrSpec === 'object') {
      buildLevel('tower', levelIndexOrSpec);
    } else if (mode === 'season' && levelIndexOrSpec && typeof levelIndexOrSpec === 'object') {
      buildLevel('season', levelIndexOrSpec);
    }
  } catch {}
}

/** 统一采用东八区（UTC+8）自然日作为全球同题基准，避免跨时区出现「同日不同题」 */
const GLOBAL_TZ_OFFSET_MS = 8 * 3600000;

export function getTodayKey(date = new Date()) {
  const shifted = new Date(date.getTime() + GLOBAL_TZ_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const d = String(shifted.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()) {
  const shifted = new Date(date.getTime() + GLOBAL_TZ_OFFSET_MS);
  const d = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}
