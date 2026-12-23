/**
 * 《箭弦清音 · ArrowChime》清音赛季排位系统核心模块（Phase 1 · 零后端确定性月度赛季）
 * 零 DOM / 零 wx API 依赖，三端 100% 共用，全文件严禁 U+FE0E / U+FE0F / U+200D。
 *
 * 设计红线：
 *  - 7 大国风音律段位：初弦(青铜) → 轻音(白银) → 雅律(黄金) → 惊鸿(铂金) → 天籁(钻石) → 宗师(星耀) → 清音王者(含50★荣耀王者/100★传奇王者)
 *  - 统一东八区（UTC+8）自然月自动切季（2026-12 为 S1），支持段位软继承与赛季结算荣誉卡
 *  - 完整排位规则：1v1 同段位拟真琴师 Ghost 实时竞速、限时压力、BO3 跨大段晋级赛、勇者积分（满槽保星/额外+1★）、保星卡、防 SL 弃权判负
 *  - 独立赛季确定性种子 `V1:season:${seasonKey}:T${tierIdx}:M${matchIdx}`，绝不触碰主线 1-1000 关指纹
 */

import { createRng, GENERATOR_VERSION, hashString } from './generator.js';
import { SHAPES } from './shapes.js';

const GLOBAL_TZ_OFFSET_MS = 8 * 3600000;

export const MAX_DAILY_SEASON_COINS = 80;
export const SEASON_PROMO_WINS_NEEDED = 2;
export const SEASON_PROMO_LOSSES_MAX = 2;

/** 🎫 每日竞技挑战机会（赛季排位 / 限时冲刺 / 试炼塔新开局共享）与激励补给参数 */
export const DAILY_FREE_TICKETS = 5;
export const TICKET_REFILL_GRANT = 2;
export const MAX_DAILY_TICKET_AD_REFILLS = 5;
export const MAX_DAILY_STREAK_TICKET_REFUNDS = 3;
export const MAX_DAILY_EMERGENCY_SHIELDS = 2;
export const TICKET_COIN_REFILL_COST = 20;
export const EMERGENCY_SHIELD_COIN_COST = 35;

/** 🎲 每次看激励视频/兑换补充机会时 100% 附赠的 5 种奇遇锦囊（极大提升趣味与复看转化） */
export const LUCKY_TICKET_BUFFS = [
  {
    id: 'bravery_burst',
    icon: '🔥',
    name: '勇者暴击锦囊',
    tag: '上分加速',
    color: '#EA580C',
    weight: 26,
    desc: '下局排位获胜额外 +50 勇者积分，快速触发保星或额外+1★',
    shortDesc: '下局胜 +50 勇者积分',
  },
  {
    id: 'guardian_shield',
    icon: '🛡',
    name: '护心圣盾锦囊',
    tag: '稳健护航',
    color: '#059669',
    weight: 24,
    desc: '下局竞技自带 1 层圣盾，首次误触自动抵挡免扣红心',
    shortDesc: '下局首错免扣红心',
  },
  {
    id: 'chrono_sand',
    icon: '⏳',
    name: '凝时沙漏锦囊',
    tag: '竞速先机',
    color: '#0284C7',
    weight: 20,
    desc: '下局排位倒计时 +12 秒且对手延缓 4 秒（冲刺开局 +12 秒）',
    shortDesc: '下局 +12秒 · 对手+4秒',
  },
  {
    id: 'double_bounty',
    icon: '🎵',
    name: '赏金翻倍锦囊',
    tag: '丰厚音币',
    color: '#CA8A04',
    weight: 15,
    desc: '下局排位获胜音符币 ×2，并额外获赠 +15♪ 赏金',
    shortDesc: '下局胜音币×2 +15♪',
  },
  {
    id: 'lucky_jackpot',
    icon: '🌟',
    name: '欧皇大满贯',
    tag: '15%稀有',
    color: '#DB2777',
    weight: 15,
    isJackpot: true,
    desc: '触发稀有幸运暴击：额外再送 +1 机会（共+3次）+ 永久保星卡×1！',
    shortDesc: '共+3次机会 + 保星卡×1',
  },
];

export const VALID_TICKET_BUFF_IDS = new Set(LUCKY_TICKET_BUFFS.map((b) => b.id));

/** 🎯 今日补给阶梯回馈（累计看补给广告达 2 次 / 4 次自动叠加丰厚保星卡大奖，提升人均复看） */
export const TICKET_REFILL_LADDER = [
  { at: 2, shieldCards: 1, coins: 0, label: '🛡 保星卡×1' },
  { at: 4, shieldCards: 1, coins: 50, label: '🛡 保星卡+50♪' },
];

export function getTicketBuffById(id) {
  return LUCKY_TICKET_BUFFS.find((b) => b.id === id) || null;
}

/** 确定性加权抽取 1 项奇遇锦囊（避免连续两次抽到相同锦囊） */
export function drawLuckyTicketBuff(seedInput, excludeId = '') {
  const pool = LUCKY_TICKET_BUFFS.filter((b) => b.id !== excludeId);
  const list = pool.length > 0 ? pool : LUCKY_TICKET_BUFFS;
  const totalWeight = list.reduce((acc, b) => acc + (b.weight || 10), 0);
  const rng = createRng(hashString(String(seedInput || 'ticket_buff')));
  let roll = rng() * totalWeight;
  for (const item of list) {
    roll -= item.weight || 10;
    if (roll <= 0) return item;
  }
  return list[list.length - 1];
}

/** 12 季轮转国风赛季主题名 + 每月专属赛季环境词缀（真实对局生效！） */
export const SEASON_THEMES = [
  {
    name: '沧浪青瓷季',
    tagline: '执弦问鼎，初鸣清音',
    color: '#2563EB',
    accent: '#60A5FA',
    mutator: { id: 'harmony_surge', icon: '✨', name: '清音潮汐', desc: '排位局内共鸣充能速度 +30%，更容易触发共鸣齐飞' },
  },
  {
    name: '绯樱流萤季',
    tagline: '落樱拂弦，指尖竞速',
    color: '#DB2777',
    accent: '#F472B6',
    mutator: { id: 'combo_bravery', icon: '🔥', name: '流萤连击', desc: '排位最高连击 ≥5 获胜额外 +25 勇者积分' },
  },
  {
    name: '翠竹听泉季',
    tagline: '空山听竹，破阵如风',
    color: '#059669',
    accent: '#34D399',
    mutator: { id: 'chime_double', icon: '🔔', name: '空山回响', desc: '放飞铃音箭额外 +15% 共鸣能量且破冰威力更强' },
  },
  {
    name: '星河协奏季',
    tagline: '群星列阵，拔弦摘星',
    color: '#7C3AED',
    accent: '#A78BFA',
    mutator: { id: 'par_bravery', icon: '👑', name: '星河最优', desc: '以最优步数赢下排位额外 +35 勇者积分' },
  },
  {
    name: '金桂满月季',
    tagline: '秋声入阵，一矢定音',
    color: '#D97706',
    accent: '#FBBF24',
    mutator: { id: 'golden_bounty', icon: '♪', name: '金桂丰收', desc: '排位胜局音符币额外 +5♪' },
  },
  {
    name: '踏雪寻梅季',
    tagline: '寒梅映雪，剑胆琴心',
    color: '#0284C7',
    accent: '#38BDF8',
    mutator: { id: 'frost_thaw', icon: '❄', name: '暖梅融霜', desc: '排位开局冰封层数 -1，每次破冰附赠 +12% 共鸣' },
  },
  {
    name: '碧海潮生季',
    tagline: '沧海横流，声震九霄',
    color: '#0891B2',
    accent: '#22D3EE',
    mutator: { id: 'tidal_time', icon: '⏳', name: '潮汐延缓', desc: '排位每局倒计时 +10 秒，从容推演空间机关' },
  },
  {
    name: '丹枫雅集季',
    tagline: '霜叶如弦，宗师论剑',
    color: '#EA580C',
    accent: '#FB923C',
    mutator: { id: 'master_reverse', icon: '🔄', name: '枫林巧转', desc: '每局排位额外获赠 +1 次反转机会' },
  },
  {
    name: '云岫抚琴季',
    tagline: '云海翻涌，妙手破局',
    color: '#4F46E5',
    accent: '#818CF8',
    mutator: { id: 'brilliant_boost', icon: '✨', name: '妙手生花', desc: '触发妙手破局额外 +18% 共鸣，胜局再 +15 勇者积分' },
  },
  {
    name: '兰亭曲水季',
    tagline: '曲水流觞，雅律争锋',
    color: '#0D9488',
    accent: '#2DD4BF',
    mutator: { id: 'swift_start', icon: '🌊', name: '曲水先机', desc: '每局排位开局自带 25% 共鸣能量' },
  },
  {
    name: '琼楼玉宇季',
    tagline: '高台奏乐，谁主沉浮',
    color: '#9333EA',
    accent: '#C084FC',
    mutator: { id: 'pierce_gift', icon: '🌀', name: '玉宇穿云', desc: '每局排位必赠 1 支穿云箭助你奇袭破障' },
  },
  {
    name: '岁华盛典季',
    tagline: '年终论道，王者加冕',
    color: '#B45309',
    accent: '#FDE047',
    mutator: { id: 'festival_all', icon: '🎉', name: '岁华盛典', desc: '开局 +20% 共鸣，胜局勇者 +20 且音币 +4♪' },
  },
];

export const SEASON_MUTATORS = SEASON_THEMES.map((t) => t.mutator);

/**
 * 7 大段位定义（totalStars 为单调非负整数：0..8初弦, 9..17轻音, 18..33雅律, 34..49惊鸿, 50..74天籁, 75..99宗师, 100+清音王者）
 */
export const SEASON_TIERS = [
  {
    id: 'bronze',
    idx: 0,
    name: '初弦',
    alias: '青铜',
    badge: '🥉',
    color: '#B45309',
    bg: '#78350F',
    accent: '#FDBA74',
    subs: ['III', 'II', 'I'],
    starsPerSub: 3,
    startStar: 0,
    endStar: 9,
    noDrop: true,
    braveryCap: 100,
    winCoins: 8,
    timeLimitSec: 95,
    ghostPacePerPar: 3.35,
  },
  {
    id: 'silver',
    idx: 1,
    name: '轻音',
    alias: '白银',
    badge: '🥈',
    color: '#475569',
    bg: '#334155',
    accent: '#CBD5E1',
    subs: ['III', 'II', 'I'],
    starsPerSub: 3,
    startStar: 9,
    endStar: 18,
    noDrop: true,
    braveryCap: 120,
    winCoins: 10,
    timeLimitSec: 90,
    ghostPacePerPar: 2.85,
  },
  {
    id: 'gold',
    idx: 2,
    name: '雅律',
    alias: '黄金',
    badge: '🥇',
    color: '#D97706',
    bg: '#92400E',
    accent: '#FDE047',
    subs: ['IV', 'III', 'II', 'I'],
    starsPerSub: 4,
    startStar: 18,
    endStar: 34,
    noDrop: false,
    braveryCap: 150,
    winCoins: 12,
    timeLimitSec: 85,
    ghostPacePerPar: 2.45,
  },
  {
    id: 'platinum',
    idx: 3,
    name: '惊鸿',
    alias: '铂金',
    badge: '💠',
    color: '#0284C7',
    bg: '#0C4A6E',
    accent: '#7DD3FC',
    subs: ['IV', 'III', 'II', 'I'],
    starsPerSub: 4,
    startStar: 34,
    endStar: 50,
    noDrop: false,
    braveryCap: 200,
    winCoins: 14,
    timeLimitSec: 82,
    ghostPacePerPar: 2.15,
  },
  {
    id: 'diamond',
    idx: 4,
    name: '天籁',
    alias: '钻石',
    badge: '💎',
    color: '#7C3AED',
    bg: '#4C1D95',
    accent: '#C4B5FD',
    subs: ['V', 'IV', 'III', 'II', 'I'],
    starsPerSub: 5,
    startStar: 50,
    endStar: 75,
    noDrop: false,
    braveryCap: 250,
    winCoins: 16,
    timeLimitSec: 78,
    ghostPacePerPar: 1.92,
  },
  {
    id: 'master',
    idx: 5,
    name: '宗师',
    alias: '星耀',
    badge: '🌟',
    color: '#DB2777',
    bg: '#831843',
    accent: '#F9A8D4',
    subs: ['V', 'IV', 'III', 'II', 'I'],
    starsPerSub: 5,
    startStar: 75,
    endStar: 100,
    noDrop: false,
    braveryCap: 300,
    winCoins: 18,
    timeLimitSec: 75,
    ghostPacePerPar: 1.72,
  },
  {
    id: 'king',
    idx: 6,
    name: '清音王者',
    alias: '王者',
    badge: '👑',
    color: '#F59E0B',
    bg: '#78350F',
    accent: '#FEF08A',
    subs: [],
    starsPerSub: 0,
    startStar: 100,
    endStar: Infinity,
    noDrop: false,
    braveryCap: 350,
    winCoins: 20,
    timeLimitSec: 72,
    ghostPacePerPar: 1.55,
  },
];

/** 赛季段位里程碑奖励（每赛季重置可重新领取） */
export const SEASON_MILESTONES = [
  { id: 'gold', minStars: 18, tierName: '雅律', badge: '🥇', coins: 40, shieldCards: 1, title: '雅律弦师' },
  { id: 'platinum', minStars: 34, tierName: '惊鸿', badge: '💠', coins: 60, shieldCards: 1, title: '惊鸿破阵' },
  { id: 'diamond', minStars: 50, tierName: '天籁', badge: '💎', coins: 90, shieldCards: 2, title: '天籁妙手' },
  { id: 'master', minStars: 75, tierName: '宗师', badge: '🌟', coins: 120, shieldCards: 2, title: '清音宗师' },
  { id: 'king', minStars: 100, tierName: '王者', badge: '👑', coins: 200, shieldCards: 2, title: '清音王者' },
];

export const VALID_SEASON_MILESTONE_IDS = new Set(SEASON_MILESTONES.map((m) => m.id));

/** 拟真国风琴师对手名池（确定性抽取，零外部数据） */
const RIVAL_NAMES = [
  '青衫听弦', '云岫抚琴', '长安墨竹', '松间清露', '江南柳色', '星河逐月',
  '素手调筝', '竹韵流泉', '孤舟听雨', '鹤影扶风', '碧落清商', '栖霞琴客',
  '霜林醉笛', '沧浪渔歌', '寒山疏钟', '秋水伊人', '梅雪初晴', '兰亭墨客',
  '玉笛飞声', '松风煮茶', '烟雨平生', '明月松间', '白鹭洲客', '幽兰雅士',
  '南山采菊', '清风徐来', '浮生若梦', '锦瑟华年', '紫陌红尘', '墨韵千寻',
  '霜华流影', '青山远黛', '碧海青天', '星汉灿烂', '云水禅心', '风华绝代',
  '听雪楼主', '御风琴仙', '折桂书生', '凌波仙子',
];

const SEASON_SHAPES_BY_TIER = [
  ['heart', 'diamond', 'star', 'clover', 'cat', 'note'],
  ['diamond', 'star', 'butterfly', 'moon', 'fish', 'lantern', 'bell'],
  ['butterfly', 'lantern', 'moon', 'shield', 'hourglass', 'anchor', 'crown'],
  ['crown', 'shield', 'hourglass', 'anchor', 'rocket', 'lightning', 'trophy'],
  ['crown', 'trophy', 'shield', 'infinity', 'lightning', 'master_heart', 'bell'],
  ['master_heart', 'trophy', 'infinity', 'crown', 'shield', 'lightning', 'hourglass'],
  ['master_heart', 'infinity', 'trophy', 'crown', 'shield', 'lightning', 'bell'],
];

/** 获取当前 UTC+8 赛季键 YYYY-MM */
export function getSeasonKey(date = new Date()) {
  const shifted = new Date(date.getTime() + GLOBAL_TZ_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** 解析赛季编号与国风主题（2026-12 为 S1） */
export function getSeasonMeta(seasonKey = getSeasonKey()) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(seasonKey || ''));
  const year = m ? Number(m[1]) : 2026;
  const month = m ? Number(m[2]) : 12;
  const rawIdx = (year - 2026) * 12 + (month - 12);
  const num = Math.max(1, rawIdx + 1);
  const theme = SEASON_THEMES[(num - 1) % SEASON_THEMES.length];
  return {
    seasonKey: `${year}-${String(month).padStart(2, '0')}`,
    seasonNum: num,
    code: `S${num}`,
    name: theme.name,
    fullName: `S${num} · ${theme.name}`,
    tagline: theme.tagline,
    color: theme.color,
    accent: theme.accent,
    mutator: theme.mutator,
    year,
    month,
  };
}

/** 获取当前 UTC+8 赛季剩余天数（含当天） */
export function getSeasonDaysLeft(nowTs = Date.now()) {
  const shifted = new Date(nowTs + GLOBAL_TZ_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth(); // 0-based
  const day = shifted.getUTCDate();
  const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return Math.max(1, daysInMonth - day + 1);
}

/**
 * 将单调累计赛季星（totalStars >= 0）映射为完整段位信息
 */
export function getRankFromTotalStars(totalStarsInput = 0) {
  const totalStars = Math.max(0, Math.min(9999, Math.floor(Number(totalStarsInput) || 0)));
  let tier = SEASON_TIERS[SEASON_TIERS.length - 1];
  for (let i = 0; i < SEASON_TIERS.length; i++) {
    if (totalStars < SEASON_TIERS[i].endStar) {
      tier = SEASON_TIERS[i];
      break;
    }
  }

  if (tier.id === 'king') {
    const kingStars = totalStars - tier.startStar;
    const isLegendKing = kingStars >= 100;
    const isGloryKing = kingStars >= 50;
    const titleName = isLegendKing ? '传奇王者' : isGloryKing ? '荣耀王者' : '清音王者';
    const shortName = isLegendKing ? '传奇' : isGloryKing ? '荣耀' : '王者';
    return {
      tierId: tier.id,
      tierIdx: tier.idx,
      tierName: titleName,
      baseTierName: tier.name,
      subLabel: '',
      fullLabel: `${titleName} ${kingStars}★`,
      shortLabel: `${shortName}${kingStars}★`,
      badge: tier.badge,
      color: isLegendKing ? '#E11D48' : isGloryKing ? '#EA580C' : tier.color,
      bg: tier.bg,
      accent: tier.accent,
      starsInSub: kingStars,
      maxStarsInSub: 0,
      kingStars,
      totalStars,
      isKing: true,
      isGloryKing,
      isLegendKing,
      noDrop: false,
      braveryCap: tier.braveryCap,
      winCoins: tier.winCoins,
      nextTierThreshold: null,
      atMajorPromotionEdge: false,
    };
  }

  const offset = totalStars - tier.startStar;
  const subIdx = Math.min(tier.subs.length - 1, Math.floor(offset / tier.starsPerSub));
  const starsInSub = offset - subIdx * tier.starsPerSub;
  const subLabel = tier.subs[subIdx];
  const atMajorPromotionEdge = tier.idx >= 1 && totalStars === tier.endStar - 1;

  return {
    tierId: tier.id,
    tierIdx: tier.idx,
    tierName: tier.name,
    baseTierName: tier.name,
    subLabel,
    fullLabel: `${tier.name} ${subLabel} · ${starsInSub}★`,
    shortLabel: `${tier.name}${subLabel} ${starsInSub}★`,
    badge: tier.badge,
    color: tier.color,
    bg: tier.bg,
    accent: tier.accent,
    starsInSub,
    maxStarsInSub: tier.starsPerSub,
    kingStars: 0,
    totalStars,
    isKing: false,
    isGloryKing: false,
    isLegendKing: false,
    noDrop: Boolean(tier.noDrop),
    braveryCap: tier.braveryCap,
    winCoins: tier.winCoins,
    nextTierThreshold: tier.endStar,
    atMajorPromotionEdge,
  };
}

/**
 * 跨赛季段位软继承（参考王者荣耀梯度继承规则：新手段位保底，高段软回落重燃冲分）
 */
export function computeInheritedStars(prevTotalStars = 0) {
  const s = Math.max(0, Math.floor(Number(prevTotalStars) || 0));
  if (s >= 150) return 75; // 荣耀王者 50★+ -> 宗师 V 0★
  if (s >= 120) return 65; // 王者 20★+ -> 天籁 II 0★
  if (s >= 100) return 55; // 王者 0★+ -> 天籁 IV 0★
  if (s >= 75) return 50; // 宗师 -> 天籁 V 0★
  if (s >= 50) return 34; // 天籁 -> 惊鸿 IV 0★
  if (s >= 34) return 18; // 惊鸿 -> 雅律 IV 0★
  if (s >= 18) return 9; // 雅律 -> 轻音 III 0★
  return s; // 初弦/轻音原样继承
}

/** 跨季结算奖励音符币（按上季最高段位） */
export function computeSeasonSettlementCoins(peakStars = 0) {
  const rank = getRankFromTotalStars(peakStars);
  const table = [20, 35, 60, 90, 130, 180, 260];
  const base = table[rank.tierIdx] || 20;
  return rank.isGloryKing ? base + 80 : base;
}

/**
 * 计算单局排位赛勇者积分增量
 */
export function computeBraveryDelta(result) {
  if (!result || typeof result !== 'object') return 0;
  if (result.won) {
    let pts = 20;
    if ((result.lives || 0) >= 3) pts += 15;
    if (result.moves > 0 && result.parMoves > 0 && result.moves <= result.parMoves) pts += 20;
    if ((result.leadSec || 0) >= 8) pts += 15;
    if ((result.maxCombo || 0) >= 6) pts += 10;
    const streak = Math.max(0, Number(result.streak) || 0);
    if (streak >= 2) pts += Math.min(50, (streak - 1) * 10);
    return pts;
  }
  // 惜败（非弃权且进度 >= 50%）：虽败犹荣 +10 勇者积分
  if (!result.abandoned && (result.progressRatio || 0) >= 0.5) {
    return 10;
  }
  return 0;
}

/**
 * 结算单局排位结果（纯函数：输入当前赛季状态 + 本局表现，输出下一状态与详尽变动战报）
 */
export function settleSeasonMatch(seasonState, matchOutcome) {
  const prevStars = Math.max(0, Math.floor(Number(seasonState.totalStars) || 0));
  const prevRank = getRankFromTotalStars(prevStars);
  let totalStars = prevStars;
  let bravery = Math.max(0, Math.floor(Number(seasonState.bravery) || 0));
  let shieldCards = Math.max(0, Math.floor(Number(seasonState.shieldCards) || 0));
  let streak = Math.max(0, Math.floor(Number(seasonState.streak) || 0));
  let bestStreak = Math.max(0, Math.floor(Number(seasonState.bestStreak) || 0));
  let wins = Math.max(0, Math.floor(Number(seasonState.wins) || 0));
  let matches = Math.max(0, Math.floor(Number(seasonState.matches) || 0)) + 1;
  let promo =
    seasonState.promo && typeof seasonState.promo === 'object'
      ? {
          targetTierIdx: Number(seasonState.promo.targetTierIdx) || prevRank.tierIdx + 1,
          wins: Math.max(0, Number(seasonState.promo.wins) || 0),
          losses: Math.max(0, Number(seasonState.promo.losses) || 0),
        }
      : null;

  const won = Boolean(matchOutcome && matchOutcome.won);
  const abandoned = Boolean(matchOutcome && matchOutcome.abandoned);
  let starDelta = 0;
  let braveryBonusStar = false;
  let braveryShieldUsed = false;
  let shieldCardUsed = false;
  let noDropProtected = false;
  let promoEvent = ''; // 'entered' | 'win' | 'loss' | 'succeeded' | 'failed' | 'protected'

  if (won) {
    wins += 1;
    streak += 1;
    if (streak > bestStreak) bestStreak = streak;
  } else {
    streak = 0;
  }

  const braveryDelta = computeBraveryDelta({ ...matchOutcome, won, abandoned, streak });
  bravery += braveryDelta;

  if (won) {
    if (promo) {
      promo.wins += 1;
      if (promo.wins >= SEASON_PROMO_WINS_NEEDED) {
        const targetTier = SEASON_TIERS[Math.min(SEASON_TIERS.length - 1, promo.targetTierIdx)];
        totalStars = Math.max(totalStars + 1, targetTier.startStar);
        starDelta = totalStars - prevStars;
        promo = null;
        promoEvent = 'succeeded';
      } else {
        promoEvent = 'win';
      }
    } else if (prevRank.atMajorPromotionEdge) {
      // 抵达大段满星边缘后再胜一场 → 正式触发 BO3 跨大段晋级赛
      promo = {
        targetTierIdx: prevRank.tierIdx + 1,
        wins: 0,
        losses: 0,
      };
      promoEvent = 'entered';
    } else {
      totalStars += 1;
      starDelta += 1;
      // 勇者积分满槽：额外 +1★（最多停在下一大段晋级赛门槛前）
      const midRank = getRankFromTotalStars(totalStars);
      if (bravery >= midRank.braveryCap) {
        bravery -= midRank.braveryCap;
        if (midRank.atMajorPromotionEdge) {
          promo = { targetTierIdx: midRank.tierIdx + 1, wins: 0, losses: 0 };
          promoEvent = 'entered';
          braveryBonusStar = true;
        } else {
          totalStars += 1;
          starDelta += 1;
          braveryBonusStar = true;
        }
      }
    }
  } else {
    // 败局判定
    if (promo) {
      if (!abandoned && bravery >= prevRank.braveryCap) {
        bravery -= prevRank.braveryCap;
        braveryShieldUsed = true;
        promoEvent = 'protected';
      } else if (!abandoned && shieldCards > 0) {
        shieldCards -= 1;
        shieldCardUsed = true;
        promoEvent = 'protected';
      } else {
        promo.losses += 1;
        if (promo.losses >= SEASON_PROMO_LOSSES_MAX) {
          promo = null;
          promoEvent = 'failed';
        } else {
          promoEvent = 'loss';
        }
      }
    } else if (prevRank.noDrop) {
      noDropProtected = true;
    } else if (!abandoned && bravery >= prevRank.braveryCap) {
      bravery -= prevRank.braveryCap;
      braveryShieldUsed = true;
    } else if (!abandoned && shieldCards > 0) {
      shieldCards -= 1;
      shieldCardUsed = true;
    } else if (totalStars > 0) {
      totalStars -= 1;
      starDelta = -1;
    }
  }

  const nextRank = getRankFromTotalStars(totalStars);
  const peakStars = Math.max(Math.floor(Number(seasonState.peakStars) || 0), totalStars);
  const tierChanged = nextRank.tierIdx !== prevRank.tierIdx;
  const tierPromoted = nextRank.tierIdx > prevRank.tierIdx;
  const tierDemoted = nextRank.tierIdx < prevRank.tierIdx;

  // 若未触发额外加星但积分超过上限，保留到上限内以便展示（或等下局胜/败触发）
  const maxStoreBravery = nextRank.braveryCap * 2;
  if (bravery > maxStoreBravery) bravery = maxStoreBravery;

  return {
    nextState: {
      totalStars,
      peakStars,
      bravery,
      shieldCards,
      streak,
      bestStreak,
      wins,
      matches,
      promo,
    },
    summary: {
      won,
      abandoned,
      prevRank,
      nextRank,
      starDelta,
      braveryDelta,
      braveryAfter: bravery,
      braveryCap: nextRank.braveryCap,
      braveryBonusStar,
      braveryShieldUsed,
      shieldCardUsed,
      noDropProtected,
      promoEvent,
      promoAfter: promo ? { ...promo } : null,
      tierChanged,
      tierPromoted,
      tierDemoted,
      winRate: matches > 0 ? Math.round((wins / matches) * 100) : 0,
      streak,
      bestStreak,
      wins,
      matches,
    },
  };
}

function computeSeasonTwistConfig(tierIdx, h, mutatorId = '') {
  let cfg = null;
  if (tierIdx <= 0) cfg = h % 2 === 0 ? { chimes: 1 } : null;
  else if (tierIdx === 1) cfg = h % 2 === 0 ? { ice: 1, chimes: 1 } : { keys: 1 };
  else if (tierIdx === 2) {
    const pool = [{ keys: 1, ice: 1 }, { ice: 2, chimes: 1 }, { bombs: 1, chimes: 1 }];
    cfg = { ...pool[h % pool.length] };
  } else if (tierIdx === 3) {
    // 惊鸿铂金起引入「转向棱镜箭」与「穿云箭」空间机关
    const pool = [
      { keys: 1, ice: 1, prisms: 1 },
      { bombs: 1, ice: 1, pierce: 1, chimes: 1 },
      { twins: 1, ice: 1, prisms: 1 },
    ];
    cfg = { ...pool[h % pool.length] };
  } else if (tierIdx === 4) {
    // 天籁钻石起加入「节拍闸门箭」
    const pool = [
      { keys: 1, ice: 2, gates: 2, chimes: 1 },
      { keys: 1, bombs: 1, prisms: 1, pierce: 1 },
      { twins: 1, ice: 1, gates: 1, prisms: 1 },
    ];
    cfg = { ...pool[h % pool.length] };
  } else if (tierIdx === 5) {
    // 宗师星耀：棱镜 + 闸门 + 穿云全面联演
    const pool = [
      { keys: 1, ice: 2, bombs: 1, prisms: 1, pierce: 1, chimes: 1 },
      { keys: 1, ice: 2, twins: 1, gates: 2, chimes: 1 },
      { keys: 1, bombs: 1, prisms: 1, gates: 2, pierce: 1 },
    ];
    cfg = { ...pool[h % pool.length] };
  } else {
    // 清音王者：全系空间机制 + 迷雾暗箭巅峰博弈
    const pool = [
      { keys: 1, ice: 2, bombs: 1, prisms: 1, gates: 2, pierce: 1, mist: 3, chimes: 1 },
      { keys: 1, ice: 2, twins: 1, prisms: 1, gates: 2, mist: 3, chimes: 1 },
      { keys: 2, ice: 2, bombs: 1, pierce: 1, gates: 2, mist: 3 },
    ];
    cfg = { ...pool[h % pool.length] };
  }
  if (mutatorId === 'pierce_gift') {
    cfg = { ...(cfg || {}), pierce: Math.max(1, (cfg && cfg.pierce) || 0) };
  }
  return cfg;
}

/**
 * 构建赛季排位赛单局关卡规格（确定性，100% 可解，绝不触碰主线种子）
 */
export function buildSeasonMatchSpec(seasonKey, tierIdxInput = 0, matchIndexInput = 0, formatDifficultyTierFn = null) {
  const tierIdx = Math.max(0, Math.min(SEASON_TIERS.length - 1, Math.floor(Number(tierIdxInput) || 0)));
  const matchIdx = Math.max(0, Math.floor(Number(matchIndexInput) || 0));
  const tier = SEASON_TIERS[tierIdx];
  const meta = getSeasonMeta(seasonKey);
  const seed = hashString(`${GENERATOR_VERSION}:season:${meta.seasonKey}:T${tierIdx}:M${matchIdx}`);

  const baseDiffByTier = [2.2, 3.0, 3.9, 4.9, 6.0, 7.1, 8.1];
  const waveJitter = ((matchIdx % 4) - 1) * 0.22;
  const difficulty = Math.max(1.8, Math.min(9.4, Math.round((baseDiffByTier[tierIdx] + waveJitter) * 10) / 10));
  const normD = Math.min(1, (difficulty - 1.0) / 9.0);

  const shapePool = SEASON_SHAPES_BY_TIER[tierIdx] || SEASON_SHAPES_BY_TIER[0];
  const shapeId = shapePool[(seed + matchIdx * 3) % shapePool.length];
  const baseScale = Math.min(1.24, 0.94 + tierIdx * 0.045 + (matchIdx % 3) * 0.02);
  const scale = shapeId === 'master_heart' ? Math.min(1.08, 0.98 + normD * 0.08) : Math.round(baseScale * 100) / 100;
  const twistConfig = computeSeasonTwistConfig(tierIdx, seed, meta.mutator?.id || '');
  const diffTier =
    typeof formatDifficultyTierFn === 'function'
      ? formatDifficultyTierFn(difficulty)
      : { tier: Math.min(5, tierIdx + 1), name: tier.name, stars: '★★★', label: `${tier.name} ★★★` };
  const shapeName = SHAPES[shapeId]?.name || '箭阵';

  return {
    id: `season-${meta.seasonKey}-T${tierIdx}-M${matchIdx}`,
    num: matchIdx + 1,
    seasonKey: meta.seasonKey,
    seasonCode: meta.code,
    seasonName: meta.name,
    seasonMutator: meta.mutator,
    tierIdx,
    tierId: tier.id,
    tierName: `${meta.code} 排位 · ${tier.name}`,
    chapter: tierIdx + 1,
    pos: matchIdx % 10,
    realm: { id: tierIdx, range: meta.seasonKey, name: `${meta.code} ${meta.name}`, short: meta.code, badge: tier.badge },
    tier: tierIdx + 1,
    difficulty,
    diffTier,
    wave: { mul: 1.0, role: '排位', icon: '⚔', isBoss: false, isRest: false },
    shapeId,
    scale,
    name: `${meta.code}排位 · ${shapeName}`,
    tag: `${tier.badge} ${tier.name}排位`,
    desc: `⚔ ${meta.fullName} · 词缀【${meta.mutator.icon}${meta.mutator.name}】：${meta.mutator.desc}`,
    handcrafted: false,
    seed,
    timeLimitSec: tier.timeLimitSec,
    minBlueMoves: Math.min(16, 5 + tierIdx * 2),
    maxBlueMoves: Math.min(24, 10 + tierIdx * 2 + 2),
    targetMaxLen: Math.min(16, 11 + Math.floor(tierIdx * 0.8)),
    spiralRate: Math.round((0.18 + normD * 0.14) * 100) / 100,
    trapLayers: Math.min(7, 3 + Math.floor(tierIdx * 0.65)),
    bombSlack: tierIdx >= 4 ? 3 : 4,
    twistConfig,
    reverseCharges: 1,
    variant: seed % 3,
  };
}

/**
 * 构建同段位拟真琴师对手 Ghost（平滑非线性进度曲线，营造真实 1v1 紧张感）
 */
export function buildSeasonGhost(seed, tierIdxInput = 0, parMoves = 8, totalArrows = 24, timeLimitSec = 85) {
  const tierIdx = Math.max(0, Math.min(SEASON_TIERS.length - 1, Math.floor(Number(tierIdxInput) || 0)));
  const tier = SEASON_TIERS[tierIdx];
  const h = hashString(`ghost:${seed}:T${tierIdx}`);
  const name = RIVAL_NAMES[h % RIVAL_NAMES.length];
  const sub = tier.subs.length > 0 ? tier.subs[(h >> 3) % tier.subs.length] : '';
  const rivalRankLabel = tier.id === 'king' ? `王者 ${(h % 35) + 1}★` : `${tier.name}${sub}`;

  // 拟真完赛耗时：基于 parMoves × 段位节奏 + 确定性个体波动（确保落在可公平胜出的区间内）
  const jitter = 0.88 + ((h % 25) / 100); // 0.88 ~ 1.12
  const baseFinish = Math.max(18, parMoves * tier.ghostPacePerPar * jitter + 4.5);
  const finishSec = Math.round(Math.max(20, Math.min(timeLimitSec - 5, baseFinish)) * 10) / 10;

  return {
    name,
    badge: tier.badge,
    tierIdx,
    rankLabel: rivalRankLabel,
    finishSec,
    totalArrows: Math.max(1, totalArrows),
    parMoves: Math.max(1, parMoves),
    scanDelaySec: 1.4 + ((h % 9) * 0.12),
    burstPhase: ((h % 17) / 17) * Math.PI * 2,
  };
}

/**
 * 计算对手 Ghost 在第 elapsedSec 秒时的实时进度（0..1）
 */
export function evaluateSeasonGhost(ghost, elapsedSec = 0) {
  if (!ghost || !ghost.finishSec) {
    return { ratio: 0, finished: false, clearedApprox: 0 };
  }
  const t = Math.max(0, Number(elapsedSec) || 0);
  if (t >= ghost.finishSec) {
    return { ratio: 1, finished: true, clearedApprox: ghost.parMoves };
  }
  const scan = Math.min(ghost.scanDelaySec || 1.5, ghost.finishSec * 0.2);
  if (t <= scan) {
    return { ratio: 0, finished: false, clearedApprox: 0 };
  }
  const u = Math.max(0, Math.min(1, (t - scan) / Math.max(1, ghost.finishSec - scan)));
  // S 型节奏 + 轻微连击加速波动（保持严格单调非递减近似）
  const smooth = u * u * (3 - 2 * u);
  const wave = Math.sin(u * Math.PI * 3 + (ghost.burstPhase || 0)) * 0.035 * u * (1 - u);
  const ratio = Math.max(0, Math.min(0.99, u * 0.65 + smooth * 0.35 + wave));
  return {
    ratio,
    finished: false,
    clearedApprox: Math.min(ghost.parMoves - 1, Math.floor(ratio * ghost.parMoves)),
  };
}
