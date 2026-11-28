/**
 * 方案 A：确定性固定种子 · 按需实时生成关卡工厂（1000 关战役 + 无限延展，全员同关 100% 一致！）
 *
 * 难度系数双规律设计：
 *  1. 宏观阶梯（每 10 关升一小阶，每 100 关跨一大境界，10 大境界涵盖 1–1000 关，1001+ 为无尽神域）：
 *     宏观基准 M(chapter) 随章序平滑对数增长（1.15 → 8.06），既避免前松后卡，又杜绝高关过早封顶。
 *  2. 微观 10 关锯齿呼吸波（每 10 关内按 1..10 节拍起伏）：
 *     - 第 1–3 关：热身适应（×0.88 ~ ×0.98）
 *     - 第 4 关  ：小考提升（×1.04）
 *     - 第 5 关  ：⚔️ 中段精英关（×1.13）
 *     - 第 6 关  ：🌿 舒压呼吸关（×0.86，缓解高强度疲劳）
 *     - 第 7–9 关：稳步攀升至冲刺（×1.02 → ×1.15）
 *     - 第 10 关 ：👑 十关大关主（×1.24，压轴大造型 + 精选机关试炼）
 *
 *  最终难度系数 D ∈ [1.0, 10.0]（1001+ 关进入 10.0+ 宗师无尽域），直接精确驱动：
 *   - 棋盘缩放 scale (1.00 → 1.42，上限 27×23 保证触控清晰)
 *   - 蓝箭锁链层数 trapLayers (4 → 9) 与目标最少步数 minBlueMoves (6 → 26)
 *   - 蛇身最大长度 targetMaxLen (11 → 20) 与螺旋缠绕比例 spiralRate (0.16 → 0.34)
 *   - 机关解锁与复合编排规律、炸弹引信松紧度 bombSlack (5 → 3) 及反转道具配额 (2 → 1)
 */

import { SHAPES, buildScreenshotHeartLevel, getScaledShape } from './shapes.js';
import {
  computeBoardFingerprint,
  generateShapePuzzle,
  GENERATOR_VERSION,
  hashString,
} from './generator.js';
import { verifyPuzzle } from './solver.js';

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
    subtitle: '逐个抽离全部箭头，享受极致五声音阶连击解压！',
    objective: 'clear_all',
  },
  twist: {
    id: 'twist',
    banner: '机关奇遇迷阵',
    title: '机关奇遇',
    subtitle: '金钥解锁 · 冰封融化 · 引信拆弹 · 双子连动',
    objective: 'free_blue',
  },
  daily: {
    id: 'daily',
    banner: '每日极限挑战',
    title: '每日挑战',
    subtitle: '每日全球同题，刷新你的最短步数与用时纪录！',
    objective: 'free_blue',
  },
  rush: {
    id: 'rush',
    banner: '限时极速冲刺',
    title: '限时冲刺',
    subtitle: '60 秒极限逃脱，每解救一支蓝箭奖励 +15 秒！',
    objective: 'free_blue',
  },
};

/** 10 大百关境界（1–1000 关）+ 1001+ 无尽神域 */
export const REALMS = [
  { id: 0, range: '1-100', name: '青铜启程', short: '青铜', badge: '🥉' },
  { id: 1, range: '101-200', name: '白银巧思', short: '白银', badge: '🥈' },
  { id: 2, range: '201-300', name: '黄金迷阵', short: '黄金', badge: '🥇' },
  { id: 3, range: '301-400', name: '铂金破局', short: '铂金', badge: '💠' },
  { id: 4, range: '401-500', name: '钻石天机', short: '钻石', badge: '💎' },
  { id: 5, range: '501-600', name: '星耀大师', short: '星耀', badge: '🌟' },
  { id: 6, range: '601-700', name: '无双宗师', short: '宗师', badge: '🔥' },
  { id: 7, range: '701-800', name: '凌云王者', short: '王者', badge: '👑' },
  { id: 8, range: '801-900', name: '极境传奇', short: '传奇', badge: '⚡' },
  { id: 9, range: '901-1000', name: '神话殿堂', short: '神话', badge: '🏆' },
];

/** 微观 10 关锯齿呼吸节奏（pos = 0..9 对应每 10 关中的第 1..10 关） */
export const WAVE_PROFILE = [
  { mul: 0.88, role: '热身', icon: '', isBoss: false, isRest: false },
  { mul: 0.93, role: '标准', icon: '', isBoss: false, isRest: false },
  { mul: 0.98, role: '标准', icon: '', isBoss: false, isRest: false },
  { mul: 1.04, role: '进阶', icon: '', isBoss: false, isRest: false },
  { mul: 1.13, role: '精英', icon: '⚔️', isBoss: true, isRest: false },
  { mul: 0.86, role: '舒压', icon: '🌿', isBoss: false, isRest: true },
  { mul: 1.02, role: '标准', icon: '', isBoss: false, isRest: false },
  { mul: 1.08, role: '进阶', icon: '', isBoss: false, isRest: false },
  { mul: 1.15, role: '冲刺', icon: '🔥', isBoss: false, isRest: false },
  { mul: 1.24, role: '关主', icon: '👑', isBoss: true, isRest: false },
];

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

const BOSS_SHAPES = ['master_heart', 'crown', 'trophy', 'shield', 'star', 'butterfly', 'clover', 'infinity'];

/**
 * 宏观基准难度 M(chapter)：每 10 关递增，前快后稳，在第 1000 关（chapter=99, 关主 ×1.24）精准达到 10.0！
 */
export function getMacroBase(chapter) {
  if (chapter <= 9) {
    // 1–100 关：1.15 → 3.20
    return 1.15 + chapter * (2.05 / 9);
  }
  if (chapter <= 29) {
    // 101–300 关：3.20 → 5.20
    return 3.2 + (chapter - 9) * 0.1;
  }
  if (chapter <= 59) {
    // 301–600 关：5.20 → 6.90
    return 5.2 + (chapter - 29) * (1.7 / 30);
  }
  if (chapter <= 99) {
    // 601–1000 关：6.90 → 8.06（乘关主 1.24 ≈ 10.0）
    return 6.9 + (chapter - 59) * (1.16 / 40);
  }
  // 1001+ 无尽神域：每 10 关微增 +0.04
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
    badge: '♾️',
  };
}

/** 根据模式、关号、难度系数和波浪角色确定性地编排机关配置 */
function computeTwistConfig(mode, num, chapter, pos, difficulty, wave) {
  if (mode === 'clear_all') return null;

  // 解救蓝箭模式：1–20 关纯净无机关，第 21 关起按明确规律逐步解锁！
  if (mode === 'classic') {
    if (num <= 20) return null;
    if (wave.isRest && num <= 200) return null; // 前 200 关的第 6 关舒压关不放机关，畅快解压！

    if (num <= 30) {
      // 21–30 关：仅 1 种基础机关（冰封 / 金钥交替，关主关冰+钥）
      if (pos === 9) return { keys: 1, ice: 1 };
      return pos % 2 === 0 ? { ice: 1 } : { keys: 1 };
    }
    if (num <= 50) {
      // 31–50 关：引入双子与炸弹（单机关为主，第 5/10 关双机关）
      if (pos === 9) return { keys: 1, ice: 2 };
      if (pos === 4) return { twins: 1, ice: 1 };
      const pool = [{ twins: 1 }, { bombs: 1 }, { keys: 1 }, { ice: 2 }];
      return pool[(chapter + pos) % pool.length];
    }
    if (num <= 100) {
      // 51–100 关：稳定 1–2 机关组合
      if (pos === 9) return { keys: 1, ice: 2, twins: 1 };
      if (pos === 4) return { twins: 1, bombs: 1 };
      const pool = [
        { keys: 1, ice: 1 },
        { twins: 1, ice: 1 },
        { bombs: 1, ice: 1 },
        { keys: 1, twins: 1 },
      ];
      return pool[(chapter * 3 + pos) % pool.length];
    }
    if (num <= 300) {
      // 101–300 关：2 机关常态，第 5/10 关 3 机关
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
      // 301–600 关：2–3 机关常态，第 10 关四机关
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
    // 601–1000+ 关：高能 3–4 机关全系组合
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

  // 机关奇遇模式（twist）：第 1 关起即带机关，阶梯更紧凑！
  if (num <= 10) {
    const t1 = [
      { keys: 1 },
      { ice: 2 },
      { bombs: 1 },
      { twins: 1 },
      { keys: 1, ice: 1 },
      { ice: 2 },
      { keys: 1 },
      { twins: 1 },
      { bombs: 1, ice: 1 },
      { keys: 1, ice: 2 },
    ];
    return t1[pos];
  }
  if (num <= 30) {
    if (pos === 9) return { keys: 1, ice: 2, bombs: 1, twins: 1 };
    if (wave.isRest) return { keys: 1, ice: 1 };
    const pool = [
      { keys: 1, ice: 2 },
      { twins: 1, bombs: 1 },
      { keys: 1, twins: 1 },
      { ice: 2, bombs: 1 },
    ];
    return pool[(chapter * 3 + pos) % pool.length];
  }
  if (num <= 100) {
    if (pos === 9) return { keys: 2, ice: 2, bombs: 1, twins: 1 };
    if (pos === 4) return { keys: 1, ice: 2, bombs: 1, twins: 1 };
    if (wave.isRest) return { twins: 1, ice: 2 };
    const pool = [
      { keys: 1, ice: 2, twins: 1 },
      { twins: 1, bombs: 1, ice: 2 },
      { keys: 2, ice: 2 },
      { keys: 1, bombs: 1, twins: 1 },
    ];
    return pool[(chapter * 5 + pos) % pool.length];
  }
  // 101–1000+ 机关宗师域
  if (pos === 9) return { keys: 2, ice: 3, bombs: 2, twins: 2 };
  if (pos === 4) return { keys: 2, ice: 2, bombs: 1, twins: 2 };
  if (wave.isRest) return { keys: 1, ice: 2, twins: 1 };
  const pool = [
    { keys: 1, ice: 2, bombs: 1, twins: 1 },
    { keys: 2, ice: 2, bombs: 1, twins: 1 },
    { keys: 1, ice: 3, bombs: 1, twins: 2 },
    { keys: 2, ice: 3, twins: 1 },
  ];
  return pool[(chapter * 7 + pos) % pool.length];
}

function twistTagAndDesc(cfg) {
  if (!cfg) return { tag: '', desc: '' };
  const parts = [];
  if (cfg.keys) parts.push('🔑金钥');
  if (cfg.ice) parts.push('❄️冰封');
  if (cfg.bombs) parts.push('💣炸弹');
  if (cfg.twins) parts.push('🔗双子');
  const tag = parts.join('+');

  if (parts.length === 1) {
    if (cfg.keys) return { tag: '🔑 金钥锁门', desc: '先放飞金色钥匙箭，即可自动解锁对应锁门箭！' };
    if (cfg.ice) return { tag: '❄️ 冰封融化', desc: '每放飞 1 支箭头，冰封数字 -1，归零自动破冰！' };
    if (cfg.bombs) return { tag: '💣 定时炸弹', desc: '每次操作炸弹引信 -1，务必在归零前优先放飞！' };
    if (cfg.twins) return { tag: '🔗 双子连动', desc: '两支紫色双子箭同步起飞，须两侧前方都畅通！' };
  }
  if (parts.length >= 4) {
    return { tag: '四重全机关', desc: '金钥、冰封、炸弹、双子全面合击，高阶烧脑试炼！' };
  }
  return { tag, desc: `本关启用 ${parts.join(' · ')} 复合机关，步步为营规划逃脱顺序！` };
}

/**
 * 按需计算任意关号 (num >= 1，支持 1..1000 及 1001+ 无尽关) 的确定性规格配方。
 * 占 0 KB 内存，全平台 100% 一致！
 */
export function getLevelSpec(mode, levelIndex) {
  const num = Math.max(1, (levelIndex | 0) + 1);
  const chapter = Math.floor((num - 1) / 10);
  const pos = (num - 1) % 10;
  const realm = getRealmInfo(num);
  const wave = WAVE_PROFILE[pos];

  const macro = getMacroBase(chapter);
  const rawDiff = macro * wave.mul;
  const difficulty = num === 1 ? 1.0 : Math.max(1.0, Math.round(rawDiff * 10) / 10);
  const normD = Math.min(1, (difficulty - 1.0) / 9.0); // 0.0 -> 1.0

  // 造型选择：第 1 关经典爱心，第 10/20/30... 关主必选大气压轴造型，其余按确定性轮换不重复相邻
  let shapeId;
  if (num === 1 && (mode === 'classic' || mode === 'clear_all')) {
    shapeId = 'heart';
  } else if (pos === 9) {
    shapeId = num % 50 === 0 ? 'master_heart' : BOSS_SHAPES[chapter % BOSS_SHAPES.length];
  } else {
    const modeOffset = mode === 'clear_all' ? 4 : mode === 'twist' ? 8 : 0;
    shapeId = SHAPE_ROTATION[(num * 7 + chapter * 3 + modeOffset) % SHAPE_ROTATION.length];
  }

  // 棋盘缩放由难度系数平滑驱动（1.00 → 1.42），上限 27×23 保持高可读性
  const baseScale = 1.0 + normD * 0.42;
  const scale = shapeId === 'master_heart' ? Math.min(1.12, 1.0 + normD * 0.1) : Math.round(baseScale * 100) / 100;

  // 机关配置
  const twistConfig = computeTwistConfig(mode, num, chapter, pos, difficulty, wave);
  const twistInfo = twistTagAndDesc(twistConfig);

  // 核心生成器参数（全部由难度系数规律驱动！）
  const minBlueMoves = Math.round(6 + normD * 18 + (wave.isBoss ? 2 : 0));
  const targetMaxLen = Math.min(20, Math.round(11 + normD * 8));
  const spiralRate = Math.round((0.17 + normD * 0.17) * 100) / 100;
  const trapLayers = Math.min(9, Math.round(4 + normD * 5));
  const bombSlack = difficulty >= 7.5 ? 3 : difficulty >= 4.0 ? 4 : 5;
  const reverseCharges = difficulty >= 7.5 || (wave.isBoss && difficulty >= 4.5) ? 1 : 2;

  // 纯版本化确定性种子（与日期/设备完全无关！）
  const seed = hashString(`${GENERATOR_VERSION}:${mode}:L${num}`);

  const baseName = SHAPES[shapeId].name;
  const roleTag = wave.icon ? `${wave.icon}${wave.role}` : `${realm.short}`;
  const tag =
    num === 1 && (mode === 'classic' || mode === 'clear_all')
      ? mode === 'classic'
        ? '原版复刻'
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
    tierName: `${realm.short} · 难度 ${difficulty.toFixed(1)}`,
    difficulty,
    wave,
    shapeId,
    scale,
    name: wave.isBoss ? `${wave.icon}${baseName}` : mode === 'clear_all' ? `${baseName}全清` : baseName,
    tag,
    desc: twistInfo.desc || (wave.isRest && num > 10 ? '🌿 本关为每 10 关专属舒压呼吸关，享受丝滑连击吧！' : ''),
    handcrafted: num === 1 && (mode === 'classic' || mode === 'clear_all'),
    seed,
    minBlueMoves,
    targetMaxLen,
    spiralRate,
    trapLayers,
    bombSlack,
    twistConfig,
    reverseCharges,
    variant: chapter === 0 && pos < 5 ? 0 : (seed % 3),
  };
}

/** 获取某个 10 关小阶的摘要信息（供选关弹窗展示难度规律） */
export function getChapterSummary(mode, chapterIdx) {
  const startNum = chapterIdx * 10 + 1;
  const endNum = startNum + 9;
  const first = getLevelSpec(mode, startNum - 1);
  const last = getLevelSpec(mode, endNum - 1);
  const realm = getRealmInfo(startNum);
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

/** 轻量 LRU 缓存（最多缓存最近 60 关，刷 1000 关内存依然极低！） */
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
  if (mode === 'classic' || mode === 'clear_all' || mode === 'twist') {
    return CAMPAIGN_LEVEL_COUNT;
  }
  return 0;
}

/**
 * 按需实时生成任意关卡并返回全新可变运行态对象。
 * 保证全球任意设备在相同 mode + 关号 下获得 100% 一致的棋盘与指纹码！
 */
export function buildLevel(mode, levelIndexOrSpec) {
  let spec;
  if (mode === 'daily') {
    const today = typeof levelIndexOrSpec === 'string' ? levelIndexOrSpec : getTodayKey();
    const h = hashString(`${GENERATOR_VERSION}:daily:${today}`);
    const shapeId = SHAPE_ROTATION[h % SHAPE_ROTATION.length];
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
      twistConfig: hasTwist ? { keys: 1, ice: 1 } : null,
      reverseCharges: 2,
      variant: h % 2,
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
        stage >= 3 && stage % 2 === 1 ? { ice: 1 } : stage >= 6 && stage % 3 === 0 ? { keys: 1 } : null,
      reverseCharges: 1,
      variant: stage % 3,
    };
  } else {
    spec = getLevelSpec(mode, Math.max(0, levelIndexOrSpec | 0));
  }

  const cacheKey = `${mode}:${spec.id}:${spec.seed}`;
  let base = cacheGet(cacheKey);
  if (!base) {
    if (spec.handcrafted) {
      const bp = buildScreenshotHeartLevel();
      const arrows = bp.arrows.map((a) => ({ ...a, cells: a.cells.map((c) => [...c]) }));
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
        hasBlue: mode !== 'clear_all',
        minBlueMoves: spec.minBlueMoves,
        targetMaxLen: spec.targetMaxLen,
        spiralRate: spec.spiralRate,
        trapLayers: spec.trapLayers,
        bombSlack: spec.bombSlack,
        twistConfig: spec.twistConfig,
        variant: spec.variant || 0,
        attempts: 8,
      });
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

  return {
    mode,
    spec,
    shape: SHAPES[spec.shapeId],
    width: base.width,
    height: base.height,
    maskGrid: base.maskGrid,
    arrows,
    fingerprint: base.fingerprint,
    parMoves:
      mode === 'clear_all'
        ? arrows.length
        : Math.max(1, base.report.minMovesToFreeBlue),
    report: base.report,
  };
}

export function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
