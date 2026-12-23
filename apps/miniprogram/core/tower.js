/**
 * 《箭弦清音 · ArrowChime》清音试炼塔（周同种子轻肉鸽爬塔）核心定义模块
 * 零 DOM / 零 wx API 依赖，全文件严禁 U+FE0E / U+FE0F / U+200D。
 *
 * 设计红线：
 *  - 6 张精选零改 DAG/Solver 精品祝福卡，确保所有层 100% 可解且规则清晰
 *  - 确定性周种子 `V1:tower:${weekKey}:F${floor}`，绝不触碰主线 1-1000 关种子
 *  - 确定性祝福抽卡种子 `tower_boon:${weekKey}:F${floor}:R${rerollCount}`，杜绝退关重摇刷神卡
 *  - 每日试炼塔产币独立硬上限 60♪，塔层绝不写入主线 save.completed
 */

import { createRng, GENERATOR_VERSION, hashString } from './generator.js';
import { SHAPES } from './shapes.js';

export const MAX_DAILY_TOWER_COINS = 60;
export const TOWER_REROLL_COST = 15;
export const TOWER_MAX_REROLLS_PER_RUN = 2;
export const TOWER_BOSS_INTERVAL = 5;
export const TOWER_SHIELD_INTERVAL = 3;
export const TOWER_EAGLE_EYE_SEC = 6;
export const TOWER_MAX_LIVES = 3;

/** 锁定 6 张零改 DAG、高辨识度流派祝福卡 */
export const TOWER_BLESSINGS = [
  {
    id: 'strum_wind',
    icon: '🎸',
    name: '疾风拨弦',
    tag: '共鸣流',
    color: '#2563EB',
    desc: '共鸣充能 +35%，释放共鸣齐飞多扫 1 支箭（最多 4 箭）',
    shortDesc: '充能+35% · 齐飞4箭',
  },
  {
    id: 'aegis_shield',
    icon: '🛡',
    name: '清音护盾',
    tag: '守护流',
    color: '#059669',
    desc: '立即获 1 层护盾抵挡 1 次扣心，之后每爬 3 层自动补充',
    shortDesc: '抵挡扣心 · 每3层补盾',
  },
  {
    id: 'spring_thaw',
    icon: '❄',
    name: '春风化冰',
    tag: '破冰流',
    color: '#0284C7',
    desc: '每层开局全场冰封箭层数直接 -2，轻松融冰破阵',
    shortDesc: '开局全场冰封 -2',
  },
  {
    id: 'calm_fuse',
    icon: '⏳',
    name: '缓引定心',
    tag: '拆弹流',
    color: '#D97706',
    desc: '每层开局全场定时炸弹引信 +3，从容腾挪清道',
    shortDesc: '开局炸弹引信 +3',
  },
  {
    id: 'eagle_eye',
    icon: '🔦',
    name: '灵眸透视',
    tag: '洞察流',
    color: '#7C3AED',
    desc: '每层撤回次数 +1，且开局自动开启 6 秒免费射线预览',
    shortDesc: '撤回+1 · 开局6秒射线',
  },
  {
    id: 'golden_score',
    icon: '🎵',
    name: '金声玉振',
    tag: '赏金流',
    color: '#CA8A04',
    desc: '每层基础积分 ×1.25，过层额外获赠 +3 音符币',
    shortDesc: '积分×1.25 · 过层+3币',
  },
];

const TOWER_BLESSING_MAP = new Map(TOWER_BLESSINGS.map((b) => [b.id, b]));

/** 🔥 试炼塔双卡流派觉醒羁绊（集齐任意一组 2 张祝福自动激活质变特效） */
export const TOWER_SYNERGIES = [
  {
    id: 'sky_surge',
    icon: '🌩',
    name: '天籁狂潮',
    requires: ['strum_wind', 'golden_score'],
    color: '#F59E0B',
    desc: '共鸣齐飞增至 5 箭并附带双连锁追击，过层基础积分额外 ×1.2',
    shortDesc: '齐飞5箭+连锁 · 积分×1.2',
  },
  {
    id: 'still_waters',
    icon: '🌊',
    name: '静水深流',
    requires: ['spring_thaw', 'calm_fuse'],
    color: '#06B6D4',
    desc: '每层开局自动免费破除外围 2 支普通自由箭（不计步直加连击）',
    shortDesc: '开局自动清外围2箭',
  },
  {
    id: 'iron_aegis',
    icon: '🔰',
    name: '金钟铁壁',
    requires: ['aegis_shield', 'eagle_eye'],
    color: '#10B981',
    desc: '护盾每 2 层即自动补充（原 3 层），每层开局额外获赠 +1 次反转机会',
    shortDesc: '每2层补盾 · 开局+1反转',
  },
  {
    id: 'frost_chime',
    icon: '❄',
    name: '破冰鸣弦',
    requires: ['spring_thaw', 'strum_wind'],
    color: '#38BDF8',
    desc: '每融化破开 1 支冰封箭，立刻额外充能 +18% 共鸣能量',
    shortDesc: '破冰+18%共鸣充能',
  },
];

export function getActiveTowerSynergies(ownedIds = []) {
  const owned = new Set(Array.isArray(ownedIds) ? ownedIds : []);
  return TOWER_SYNERGIES.filter((syn) => syn.requires.every((id) => owned.has(id)));
}

export function getPotentialSynergyForChoice(choiceId, ownedIds = []) {
  const owned = new Set(Array.isArray(ownedIds) ? ownedIds : []);
  if (owned.has(choiceId)) return null;
  return (
    TOWER_SYNERGIES.find(
      (syn) => syn.requires.includes(choiceId) && syn.requires.every((id) => id === choiceId || owned.has(id))
    ) || null
  );
}

export function getBlessingById(id) {
  return TOWER_BLESSING_MAP.get(id) || null;
}

export function isValidBlessingId(id) {
  return TOWER_BLESSING_MAP.has(id);
}

/**
 * 确定性抽取 3 张不重复祝福（优先未持有卡；全部持有则从 6 卡确定性抽 3 张强化/保底展示）
 */
export function drawTowerBlessingChoices(weekKey, floor, rerollCount = 0, ownedIds = []) {
  const owned = new Set(Array.isArray(ownedIds) ? ownedIds : []);
  const unowned = TOWER_BLESSINGS.filter((b) => !owned.has(b.id));
  const pool = (unowned.length >= 3 ? unowned : TOWER_BLESSINGS).slice();

  const seed = hashString(`tower_boon:${weekKey}:F${floor}:R${rerollCount}`);
  const rng = createRng(seed);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  // 若未持有不足 3 张，确保未持有卡优先出现在前排
  if (unowned.length > 0 && unowned.length < 3) {
    const pick = unowned.slice();
    for (const item of pool) {
      if (pick.length >= 3) break;
      if (!pick.some((x) => x.id === item.id)) pick.push(item);
    }
    return pick.slice(0, 3).map((b) => b.id);
  }
  return pool.slice(0, 3).map((b) => b.id);
}

/** 根据已选祝福组合生成易传播的流派战报标签（优先展示觉醒羁绊名！） */
export function getTowerBuildTitle(ownedIds = []) {
  const list = Array.isArray(ownedIds) ? ownedIds.filter((id) => TOWER_BLESSING_MAP.has(id)) : [];
  if (list.length === 0) return '纯技破塔流';
  const syns = getActiveTowerSynergies(list);
  if (syns.length >= 2) return `${syns[0].name}·双羁绊`;
  if (syns.length === 1) return `觉醒·${syns[0].name}`;
  if (list.length >= 5) return '全祝福宗师流';
  const first = TOWER_BLESSING_MAP.get(list[0]);
  const second = list.length >= 2 ? TOWER_BLESSING_MAP.get(list[1]) : null;
  if (first && second) {
    const a = first.name.slice(0, 2);
    const b = second.name.slice(0, 2);
    return `${a}${b}流`;
  }
  return first ? first.tag : '清音破阵流';
}

const TOWER_SHAPES = [
  'diamond',
  'star',
  'note',
  'butterfly',
  'lantern',
  'moon',
  'shield',
  'bell',
  'fish',
  'hourglass',
  'clover',
  'anchor',
  'cat',
  'rocket',
  'lightning',
  'infinity',
];

const TOWER_BOSS_SHAPES = ['crown', 'trophy', 'master_heart', 'shield', 'infinity'];

function computeTowerTwistConfig(floor, isBoss, h) {
  if (floor === 1) return { chimes: 1 };
  if (floor === 2) return { ice: 1, chimes: 1 };
  if (floor === 3) return { keys: 1, chimes: 1 };
  if (floor === 4) return { ice: 2, chimes: 1 };
  if (isBoss) {
    if (floor <= 5) return { keys: 1, ice: 2, bombs: 1, chimes: 1 };
    if (floor <= 10) return { keys: 1, ice: 2, bombs: 1, prisms: 1, pierce: 1, chimes: 1 };
    return { keys: 2, ice: 2, bombs: 1, twins: 1, prisms: 1, gates: 2, pierce: 1, mist: 3, chimes: 2 };
  }
  const pool = [
    { keys: 1, ice: 2, chimes: 1, pierce: floor >= 6 ? 1 : 0 },
    { bombs: 1, ice: 1, chimes: 1, prisms: floor >= 6 ? 1 : 0 },
    { twins: 1, ice: 2, chimes: 1, gates: floor >= 7 ? 2 : 0 },
    { keys: 1, bombs: 1, chimes: 1, prisms: floor >= 8 ? 1 : 0, pierce: floor >= 8 ? 1 : 0 },
  ];
  if (floor >= 10) {
    pool.push({ keys: 1, ice: 2, bombs: 1, prisms: 1, gates: 2, mist: 3, chimes: 1 });
  }
  return pool[(h + floor) % pool.length];
}

/**
 * 构建周确定性试炼塔单层规格（供 levels.js buildLevel('tower', ...) 调用）
 */
export function buildTowerFloorSpec(weekKey, floorInput = 1, formatDifficultyTierFn = null) {
  const floor = Math.max(1, Math.min(99, Math.floor(Number(floorInput) || 1)));
  const isBoss = floor % TOWER_BOSS_INTERVAL === 0;
  const seed = hashString(`${GENERATOR_VERSION}:tower:${weekKey}:F${floor}`);

  const rawDiff = Math.min(9.8, 2.0 + (floor - 1) * 0.34 + (isBoss ? 0.65 : 0));
  const difficulty = Math.round(rawDiff * 10) / 10;
  const normD = Math.min(1, (difficulty - 1.0) / 9.0);

  const shapeId = isBoss
    ? TOWER_BOSS_SHAPES[(Math.floor(floor / TOWER_BOSS_INTERVAL) - 1 + seed) % TOWER_BOSS_SHAPES.length]
    : TOWER_SHAPES[(seed + floor * 3) % TOWER_SHAPES.length];

  const baseScale = isBoss ? Math.min(1.24, 1.02 + normD * 0.22) : Math.min(1.28, 0.94 + normD * 0.32);
  const scale = shapeId === 'master_heart' ? Math.min(1.1, 1.0 + normD * 0.08) : Math.round(baseScale * 100) / 100;
  const twistConfig = computeTowerTwistConfig(floor, isBoss, seed);
  const diffTier =
    typeof formatDifficultyTierFn === 'function'
      ? formatDifficultyTierFn(difficulty)
      : { tier: 2, name: '轻松', stars: '★★', label: '轻松 ★★' };

  const baseName = SHAPES[shapeId]?.name || '箭阵';
  return {
    id: `tower-${weekKey}-F${floor}`,
    num: floor,
    floor,
    weekKey,
    isTowerBoss: isBoss,
    chapter: Math.floor((floor - 1) / TOWER_BOSS_INTERVAL) + 1,
    pos: (floor - 1) % 10,
    realm: { id: 0, range: weekKey, name: '清音试炼塔', short: '试炼塔', badge: '🗼' },
    tier: Math.floor((floor - 1) / TOWER_BOSS_INTERVAL) + 1,
    tierName: `试炼塔 F${floor} · ${diffTier.label}`,
    difficulty,
    diffTier,
    wave: { mul: isBoss ? 1.2 : 1.0, role: isBoss ? '塔主' : '试炼', icon: isBoss ? '👑' : '🗼', isBoss, isRest: false },
    shapeId,
    scale,
    name: isBoss ? `👑F${floor} ${baseName}` : `F${floor} · ${baseName}`,
    tag: isBoss ? '👑 塔主关（过层回+1心）' : `🗼 第 ${floor} 层`,
    desc: isBoss
      ? `👑 每 ${TOWER_BOSS_INTERVAL} 层塔主试炼！通关回复 +1 颗红心并抽取音律祝福！`
      : `🗼 本周全球同塔第 ${floor} 层（${weekKey}），通关抽取三选一音律祝福！`,
    handcrafted: false,
    seed,
    minBlueMoves: Math.min(18, Math.round(5 + floor * 0.55 + (isBoss ? 2 : 0))),
    maxBlueMoves: Math.min(28, Math.round(11 + floor * 0.8 + (isBoss ? 3 : 0))),
    targetMaxLen: Math.min(18, Math.round(11 + normD * 6)),
    spiralRate: Math.round((0.18 + normD * 0.14) * 100) / 100,
    trapLayers: Math.min(8, Math.round(4 + normD * 4)),
    bombSlack: floor >= 12 ? 3 : 4,
    twistConfig,
    reverseCharges: isBoss ? 2 : 1,
    variant: seed % 3,
  };
}
