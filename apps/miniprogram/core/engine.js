/**
 * 《箭弦清音 · ArrowChime》平台无关共享核心引擎 v2.0
 * 零 DOM / 零 wx API 依赖，手游版 (Mobile Web / PWA / Capacitor) 与微信小程序版 100% 共用！
 *
 * v2.0 新增核心玩法与完善：
 *  - ✋ 拨弦扫箭 (sweepAtLocal)：100% 视角下滑动经过无遮挡箭头如拨古筝般连片扫飞，永不误触受阻箭！
 *  - ✨ 和弦共鸣齐飞 (triggerChordBurst)：连击与铃音箭充能满 100%，一键同时扫飞 3 支自由箭并奏响华彩和弦！
 *  - ⏪ 撤回一步 (undo)：每关 2 次战术撤回（还原棋盘状态，保留公平红心机制）
 *  - 🛡 防死锁安全反转：反转前自动执行 DAG 可解性验证，杜绝反转卡死
 *  - 🔔 第 5 种原创机关「铃音箭」：放飞时全体冰封 -2、炸弹引信 +2、共鸣充能 +25%
 *  - 🎼 第 6 模式「音律乐章」+ 🛠「自定义工坊试炼」+ 通关演奏回放数据
 *  - 🏆 12 项生涯成就勋章、每日打卡连签、分模式断点续关记忆
 */

import { AnalyticsTracker } from './analytics.js';
import { ARROW_SKINS, BoardRenderer, sampleArrowTrack, THEMES } from './canvas-renderer.js';
import { createRng, hashString } from './generator.js';
import {
  ALL_SHAPE_IDS,
  buildLevel,
  CAMPAIGN_LEVEL_COUNT,
  formatDifficultyTier,
  getChapterSummary,
  getLevelSpec,
  getTodayKey,
  getWeekKey,
  MODE_INFO,
  prewarmLevel,
  REALMS,
} from './levels.js';
import {
  JOURNEY_BLOCK_SIZE,
  getJourneyBlockMap,
  getJourneyBlockProgress,
  getJourneyStep,
  getJourneyStepForLevel,
  getNextJourneyUnlock,
  JOURNEY_UNLOCK_INFO,
  JOURNEY_UNLOCKS,
} from './journey.js';
import { MelodyDirector, midiToHz, SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from './melodies.js';
import { getSafeGiftMessage } from './share-codec.js';
import { SHAPES } from './shapes.js';
import {
  buildOccupancyGrid,
  checkArrowEscape,
  getDirection,
  getEchoHint,
  getFreeArrows,
  getHead,
  getOptimalHint,
  validateReverseMove,
} from './solver.js';
import {
  drawTowerBlessingChoices,
  getActiveTowerSynergies,
  getBlessingById,
  getPotentialSynergyForChoice,
  getTowerBuildTitle,
  isValidBlessingId,
  MAX_DAILY_TOWER_COINS,
  TOWER_BLESSINGS,
  TOWER_BOSS_INTERVAL,
  TOWER_EAGLE_EYE_SEC,
  TOWER_MAX_LIVES,
  TOWER_MAX_REROLLS_PER_RUN,
  TOWER_REROLL_COST,
  TOWER_SHIELD_INTERVAL,
  TOWER_SYNERGIES,
} from './tower.js';
import {
  buildSeasonGhost,
  computeInheritedStars,
  computeSeasonSettlementCoins,
  DAILY_FREE_TICKETS,
  drawLuckyTicketBuff,
  EMERGENCY_SHIELD_COIN_COST,
  evaluateSeasonGhost,
  getRankFromTotalStars,
  getSeasonDaysLeft,
  getSeasonKey,
  getSeasonMeta,
  getTicketBuffById,
  LUCKY_TICKET_BUFFS,
  MAX_DAILY_EMERGENCY_SHIELDS,
  MAX_DAILY_SEASON_COINS,
  MAX_DAILY_STREAK_TICKET_REFUNDS,
  MAX_DAILY_TICKET_AD_REFILLS,
  SEASON_MILESTONES,
  SEASON_MUTATORS,
  SEASON_TIERS,
  settleSeasonMatch,
  TICKET_COIN_REFILL_COST,
  TICKET_REFILL_GRANT,
  TICKET_REFILL_LADDER,
  VALID_SEASON_MILESTONE_IDS,
  VALID_TICKET_BUFF_IDS,
} from './season.js';
import {
  COMPANION_CATALOG,
  COMPANION_FEED_COIN_COST,
  COMPANION_FEED_XP_AD,
  COMPANION_FEED_XP_COINS,
  COMPANION_STAGES,
  getCompanionById,
  getCompanionStage,
  getPavilionItemById,
  getPavilionSummary,
  MAX_DAILY_COMPANION_FEEDS,
  PAVILION_ITEMS,
  PAVILION_TITLES,
  VALID_COMPANION_IDS,
  VALID_PAVILION_ITEM_IDS,
} from './companion.js';

export {
  MAX_DAILY_TOWER_COINS,
  TOWER_BLESSINGS,
  TOWER_BOSS_INTERVAL,
  TOWER_EAGLE_EYE_SEC,
  TOWER_MAX_LIVES,
  TOWER_MAX_REROLLS_PER_RUN,
  TOWER_REROLL_COST,
  TOWER_SHIELD_INTERVAL,
  TOWER_SYNERGIES,
  getActiveTowerSynergies,
  getPotentialSynergyForChoice,
  DAILY_FREE_TICKETS,
  TICKET_REFILL_GRANT,
  MAX_DAILY_TICKET_AD_REFILLS,
  MAX_DAILY_STREAK_TICKET_REFUNDS,
  MAX_DAILY_EMERGENCY_SHIELDS,
  TICKET_COIN_REFILL_COST,
  EMERGENCY_SHIELD_COIN_COST,
  LUCKY_TICKET_BUFFS,
  TICKET_REFILL_LADDER,
  getTicketBuffById,
  drawLuckyTicketBuff,
  MAX_DAILY_SEASON_COINS,
  SEASON_MILESTONES,
  SEASON_MUTATORS,
  SEASON_TIERS,
  getRankFromTotalStars,
  getSeasonDaysLeft,
  getSeasonKey,
  getSeasonMeta,
  computeInheritedStars,
  computeSeasonSettlementCoins,
  settleSeasonMatch,
  COMPANION_CATALOG,
  COMPANION_FEED_COIN_COST,
  COMPANION_FEED_XP_AD,
  COMPANION_FEED_XP_COINS,
  COMPANION_STAGES,
  MAX_DAILY_COMPANION_FEEDS,
  PAVILION_ITEMS,
  PAVILION_TITLES,
  getCompanionById,
  getCompanionStage,
  getPavilionItemById,
  getPavilionSummary,
};

export const THEME_ORDER = ['classic', 'paper', 'jade', 'sakura', 'blueprint', 'amber', 'bamboo', 'starry', 'celadon', 'crimson_gold'];
export const THEME_UNLOCK_COSTS = {
  classic: 0,
  paper: 0,
  jade: 60,
  sakura: 80,
  blueprint: 100,
  amber: 140,
  bamboo: 180,
  starry: 240,
  celadon: 160,
  crimson_gold: 280,
};
/** 整百章节里程碑自动解锁画纸（也可提前用音符币收藏） */
export const THEME_MILESTONE_LEVELS = {
  amber: 100,
  bamboo: 200,
  starry: 400,
};
export const ARROW_SKIN_CATALOG = [
  { id: 'classic', name: '经典素墨', icon: '➔', desc: '雅致三阶浓淡墨韵，经典百搭', coins: 0, milestoneLevel: 0 },
  { id: 'gold', name: '鎏金镶边', icon: '✦', desc: '箭锋鎏金描边与金色飞光尾迹（过100关免费解锁）', coins: 120, milestoneLevel: 100 },
  { id: 'neon', name: '霓虹流光', icon: '⚡', desc: '冰蓝霓虹流光箭羽与清脆尾痕（过200关免费解锁）', coins: 180, milestoneLevel: 200 },
  { id: 'jade_blade', name: '青韵玉锋', icon: '◆', desc: '翠玉锋芒与温润青瓷尾珠（过300关免费解锁）', coins: 240, milestoneLevel: 300 },
  { id: 'starlight', name: '星尘羽箭', icon: '★', desc: '紫金星尘箭锋与梦幻星光尾迹（过500关免费解锁）', coins: 320, milestoneLevel: 500 },
];
export const ZOOM_STEPS = [1, 1.35, 1.75];
export const CAMPAIGN_MODES = ['classic', 'clear_all', 'twist', 'concert', 'echo'];
export { JOURNEY_UNLOCK_INFO, JOURNEY_UNLOCKS };

/** 👥 群接龙破阵：每棒最多放飞 4 支；同一设备同一条龙最多接 3 棒（且需有他人接过之后才可再接） */
export const RELAY_MOVES_PER_TURN = 4;
export const RELAY_MAX_TURNS_PER_DEVICE = 3;
/** 接龙棋盘最优步窗口：约 3–5 棒理论可破，真实群聊 4–8 棒，人人都有参与感 */
export const RELAY_PAR_RANGE = [10, 20];
export const RELAY_FINISH_COINS = 30;
export const RELAY_PARTICIPANT_COINS = 15;
export const MAX_DAILY_RELAY_COINS = 90;
export const RELAY_MAX_MOVES = 300;
/** 🎧 听音复刻：每关可主动重听示范 2 次（错音后的自动重放不占次数） */
export const ECHO_FREE_REPLAYS = 2;
/** 👑 主线关主战首通额外奖励（独立于双倍领币基数） */
export const JOURNEY_BOSS_BONUS_COINS = 20;
export const FREE_DAILY_HINTS = 5;
export const HINT_PACK_COST = 15;
export const REVERSE_PACK_COST = 20;
export const UNDO_PACK_COST = 15;
export const COIN_REVIVE_COST = 25;
export const STREAK_REPAIR_COST = 30;
export const MAX_DAILY_REPLAY_COINS = 24;
export const MAX_WEEKLY_STREAK_REPAIRS = 1;
export const DAILY_CHECKIN_REWARDS = [20, 25, 30, 40, 50, 60, 100];

/** 首次遇见特殊机关时的说明卡内容（跨端统一） */
export const MECHANIC_INTRO_CARDS = {
  keys: {
    id: 'keys',
    icon: '🔑',
    title: '新机关 · 金钥与锁门',
    summary: '带锁头的棕色箭头暂时无法移动，先放飞对应的金色钥匙箭即可远程解锁！',
    tip: '点击或悬停锁门箭时，对应钥匙箭会同步高亮提示。',
  },
  ice: {
    id: 'ice',
    icon: '❄',
    title: '新机关 · 冰封融化',
    summary: '覆盖冰晶与数字的蓝色箭头需先破冰：每放飞任意 1 支箭，数字减 1，归零后即可自由放飞！',
    tip: '如果同时遇到铃音箭，放飞铃音箭可一次性让全体冰封 -2。',
  },
  bombs: {
    id: 'bombs',
    icon: '💣',
    title: '新机关 · 定时引信炸弹',
    summary: '红色炸弹箭带有引信倒计时：每放飞 1 支其他箭，引信减 1；归零将会引爆并扣除 1 颗红心！',
    tip: '优先为炸弹箭清出通道并尽早放飞，或用铃音箭为炸弹补充 +2 引信。',
  },
  twins: {
    id: 'twins',
    icon: '🔗',
    title: '新机关 · 双子连动',
    summary: '虚线相连的两支紫色双子箭必须同步起飞：只有双方前方都完全无遮挡时，点击任一支即可双箭齐飞！',
    tip: '如果其中一支前方仍有阻挡，另一支会弹回并扣心，请先确认两侧通道。',
  },
  chimes: {
    id: 'chimes',
    icon: '🔔',
    title: '新机关 · 铃音共鸣箭',
    summary: '金色铃音箭是你的强力助手机关：放飞后释放治愈声波，全体冰封 -2、炸弹引信 +2，并大幅充能共鸣！',
    tip: '遇到冰封或紧急炸弹局时，优先放飞铃音箭往往能瞬间扭转战局。',
  },
  pitches: {
    id: 'pitches',
    icon: '🎼',
    title: '新机关 · 音高音阶箭',
    summary: '标有数字 1 / 2 / 3 的青色音高箭按顺序放飞可奏出华彩音阶，首通额外获赠 +5 音符币并快速充能！',
    tip: '乱序放飞不会扣心，按 1→2→3 顺序放飞即可领取连奏奖励。',
  },
  boss: {
    id: 'boss',
    icon: '👑',
    title: '关主战 · 每 12 关一位关主',
    summary: '关主的箭阵更密、通道更绕：先找出真正挡住蓝箭的那几支，再动手，别急着清边角。首次击败关主额外 +20 音符币！',
    tip: '卡住时善用「提示」与「撤回」；同一关连败 2 次会自动开启连败护航。',
  },
  echo: {
    id: 'echo',
    icon: '🎧',
    title: '新玩法 · 听音复刻',
    summary: '开局会示范一句旋律：标着 ♪ 的青色音符箭按顺序依次发光并奏响。记住顺序，再按同样顺序把它们放飞，就能把旋律原样奏回来！',
    tip: '普通黑箭可以随时放飞来开路；音符箭放错顺序会扣 1 颗心并自动重放示范。记不住时点「🎧 重听」。',
  },
  prism: {
    id: 'prism',
    icon: '🧭',
    title: '新机关 · 转向棱镜箭',
    summary: '青碧色带 ⇄ 徽章的棱镜箭与另一支目标箭通过光束相连：放飞棱镜箭后，目标箭会瞬间远程翻转首尾朝向，为你开辟全新逃生路线！',
    tip: '悬停棱镜箭时会高亮连线标出配对目标箭，请先预判翻转后的逃出方向。',
  },
  gate: {
    id: 'gate',
    icon: '🚧',
    title: '新机关 · 节拍闸门箭',
    summary: '带有「奇 / 偶」节拍灯的闸门箭会随你的操作步数交替开关：绿灯时畅通可飞，红灯时暂闭，下一拍自动开启！',
    tip: '点击红灯关闭的闸门箭不会扣心，先放飞 1 支其他箭切换节拍即可通行。',
  },
  pierce: {
    id: 'pierce',
    icon: '🌀',
    title: '新机关 · 穿云破障箭',
    summary: '靛蓝镶金的 ≫ 穿云箭锋芒毕露：即使前方有 1 支箭头挡路也能凌空穿云直飞，并顺势融化穿透目标 2 层冰封！',
    tip: '若前方有 2 支或以上阻挡则仍无法穿透，善用穿云箭往往能省出 2~3 步神速破局。',
  },
  mist: {
    id: 'mist',
    icon: '🌫',
    title: '新机关 · 迷雾暗箭',
    summary: '笼罩在水墨云雾中的「?」暗箭隐藏了箭头朝向与属性：放飞周围 2 格内任意箭头即可吹散云雾，露出真容！',
    tip: '也可以开启射线或靠空间推理直接放飞暗箭，云散时还会伴随清风特效。',
  },
};

/** 规范化启动/分享参数签名（用于小游戏 onShow 防切后台重复开局） */
export function buildLaunchQueryKey(opts) {
  const q = (opts && opts.query) || {};
  const fields = ['mode', 'level', 'fm', 'fs', 'ft', 'help', 'tag', 'date', 'week', 'floor', 'shape', 'diff', 'obj', 'twist', 'seed', 'song', 'gift', 'rid', 'rmv', 'rlv', 'rpc', 'rst'];
  const parts = [];
  for (const k of fields) {
    if (q[k] !== undefined && q[k] !== null && String(q[k]) !== '') {
      parts.push(`${k}=${String(q[k])}`);
    }
  }
  if (parts.length === 0) return '';
  if (opts && opts.shareTicket) parts.push(`st=${String(opts.shareTicket)}`);
  return parts.join('&');
}

export const DAILY_QUEST_REWARD = 10;
export const DAILY_QUEST_BONUS = 25;
export const MAX_DAILY_QUEST_COINS = 55;

export const DAILY_QUEST_POOL = [
  { id: 'q_arrows_30', icon: '🏹', title: '累计放飞 30 支箭头', metric: 'arrows', target: 30, mode: 'sum', reward: DAILY_QUEST_REWARD },
  { id: 'q_clear_2', icon: '🎯', title: '通关任意 2 局（不含工坊/分享）', metric: 'clears', target: 2, mode: 'sum', reward: DAILY_QUEST_REWARD },
  { id: 'q_combo_6', icon: '🔥', title: '单局达成 6 连击', metric: 'maxCombo', target: 6, mode: 'max', reward: DAILY_QUEST_REWARD },
  { id: 'q_strum_2', icon: '🎸', title: '方向拨弦单次连扫 2+ 箭', metric: 'maxStrum', target: 2, mode: 'max', reward: DAILY_QUEST_REWARD },
  { id: 'q_chord_1', icon: '✨', title: '释放 1 次共鸣齐飞', metric: 'chordBurst', target: 1, mode: 'sum', reward: DAILY_QUEST_REWARD },
  { id: 'q_daily_1', icon: '📅', title: '完成今日每日挑战', metric: 'dailyClear', target: 1, mode: 'sum', reward: DAILY_QUEST_REWARD, requires: 'daily' },
  { id: 'q_journey_3', icon: '🗺', title: '闯关之路推进 3 关', metric: 'journeySteps', target: 3, mode: 'sum', reward: DAILY_QUEST_REWARD },
  { id: 'q_echo_1', icon: '🎧', title: '通关 1 个听音复刻关', metric: 'echoClear', target: 1, mode: 'sum', reward: DAILY_QUEST_REWARD, requires: 'echo' },
  { id: 'q_relay_1', icon: '👥', title: '在群接龙里接 1 棒', metric: 'relayTurn', target: 1, mode: 'sum', reward: DAILY_QUEST_REWARD, requires: 'relay' },
];

export const MONTHLY_MILESTONES = [
  { days: 7, title: '清音雅士', badge: '🌿', reward: 30 },
  { days: 15, title: '听弦知音', badge: '🎋', reward: 50 },
  { days: 25, title: '满月宗师', badge: '🌙', reward: 80 },
];

/**
 * 按日期确定性抽取当日 3 项悬赏。
 * @param {string} dateKey
 * @param {(modeId: string) => boolean} [isModeOpen] 玩家是否已开放某玩法；未开放玩法的悬赏不会被抽到（避免出现做不了的任务）
 */
export function selectDailyQuestsForDate(dateKey, isModeOpen = null) {
  const pool = DAILY_QUEST_POOL.filter((q) => !q.requires || !isModeOpen || isModeOpen(q.requires));
  const rng = createRng(hashString(`quest:${dateKey}`));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, 3);
}

export const NEWCOMER_GOALS = [
  { id: 'goal_clear_1', icon: '🌱', title: '完成第 1 关', reward: 20, check: (s) => (s.stats.totalLevelsCleared || 0) >= 1 },
  { id: 'goal_star_3', icon: '⭐', title: '获得 1 次满星 ★★★', reward: 25, check: (s) => (s.stats.perfectThreeStars || 0) >= 1 },
  { id: 'goal_strum', icon: '🎸', title: '体验方向拨弦连扫 2+ 箭', reward: 30, check: (s) => (s.stats.maxStrumEver || 0) >= 2 },
  { id: 'goal_clear_5', icon: '🏹', title: '累计通关 5 关', reward: 35, check: (s) => (s.stats.totalLevelsCleared || 0) >= 5 },
  { id: 'goal_daily', icon: '📅', title: '完成 1 次每日挑战', reward: 40, check: (s) => (s.stats.dailyCompletedDates?.length || 0) >= 1 },
  { id: 'goal_song', icon: '💿', title: '在唱片馆收藏 1 首新曲', reward: 40, check: (s) => (s.unlockedSongs?.length || 0) >= 5 },
  { id: 'goal_arrows_80', icon: '✨', title: '累计放飞 80 支箭头', reward: 60, check: (s) => (s.stats.totalArrowsCleared || 0) >= 80 },
  { id: 'goal_boss', icon: '👑', title: '击败第 1 位关主（闯关之路第 12 关）', reward: 60, check: (s) => (s.journey?.cleared || 0) >= 12 },
];

export function isCampaignMode(mode) {
  return CAMPAIGN_MODES.includes(mode);
}

function getSpecIdPrefix(mode) {
  return mode === 'concert' ? 'm' : mode[0];
}

export const ACHIEVEMENTS = [
  { id: 'first_clear', icon: '🌱', name: '初试清音', desc: '首次通关任意关卡' },
  { id: 'arrows_100', icon: '🏹', name: '箭雨连珠', desc: '累计放飞 100 支箭头' },
  { id: 'arrows_1000', icon: '🌟', name: '千箭齐发', desc: '累计放飞 1,000 支箭头' },
  { id: 'combo_8', icon: '✨', name: '音律狂想家', desc: '触发最高阶【音律狂想】合奏' },
  { id: 'combo_15', icon: '🔥', name: '疾风圣手', desc: '单局达成 15 连击' },
  { id: 'strum_4', icon: '🎸', name: '拨弦圣手', desc: '单次划屏拨弦连续扫飞 4+ 支箭' },
  { id: 'chord_burst', icon: '⚡', name: '和弦共振', desc: '释放一次「✨ 共鸣齐飞」' },
  { id: 'perfect_5', icon: '⭐', name: '完美三星', desc: '累计获得 5 次满星 ★★★ 通关' },
  { id: 'bomb_defuser', icon: '💣', name: '拆弹专家', desc: '累计成功放飞 10 支定时炸弹箭' },
  { id: 'chime_master', icon: '🔔', name: '清音共鸣师', desc: '触发 5 次铃音箭治愈声波' },
  { id: 'concert_s', icon: '🎼', name: '首席演奏家', desc: '在「音律乐章」获得 S 及以上评级' },
  { id: 'daily_3', icon: '📅', name: '每日清音客', desc: '累计完成 3 天每日挑战' },
  { id: 'clear_50', icon: '🏹', name: '百步穿杨', desc: '累计通关 50 个主线关卡' },
  { id: 'clear_100', icon: '🎋', name: '破百宗师', desc: '累计通关 100 个主线关卡' },
  { id: 'clear_300', icon: '👑', name: '三百乐圣', desc: '累计通关 300 个主线关卡' },
  { id: 'par_10', icon: '👑', name: '最优大师', desc: '累计获得 10 枚最优步数皇冠' },
  { id: 'streak_10', icon: '🔥', name: '十连琴心', desc: '达成 10 连胜琴心纪录' },
  { id: 'tower_10', icon: '🗼', name: '登塔十重', desc: '在清音试炼塔攀登至第 10 层' },
  { id: 'boss_1', icon: '👑', name: '初斩关主', desc: '在闯关之路击败第一位关主' },
  { id: 'journey_60', icon: '🗺', name: '五轮行者', desc: '闯关之路推进到第 60 关（完成 5 轮）' },
  { id: 'echo_perfect', icon: '🎧', name: '绝对音感', desc: '在「听音复刻」一音不差完成一关' },
  { id: 'echo_10', icon: '🎶', name: '复刻名家', desc: '累计通关 10 个听音复刻关卡' },
  { id: 'relay_done', icon: '👥', name: '众志成城', desc: '参与一条破阵成功的群接龙' },
  { id: 'season_gold', icon: '🥇', name: '雅律新星', desc: '在清音赛季排位晋级「雅律」段位' },
  { id: 'season_king', icon: '👑', name: '清音王者', desc: '在清音赛季排位登顶「清音王者」段位' },
  { id: 'endgame_1', icon: '🎯', name: '一箭定音', desc: '成功破解 1 道「每日极限残局」' },
  { id: 'companion_lv3', icon: '🐾', name: '灵音化形', desc: '将任意伴奏小音灵培养至 Lv.3 雅灵' },
  { id: 'pavilion_4', icon: '🏯', name: '雅阁初成', desc: '在清音雅阁收藏至少 4 件音律摆件' },
];

const VALID_SONG_IDS = new Set(SONGS.map((s) => s.id));
const VALID_TIMBRE_IDS = new Set(TIMBRE_CATALOG.map((t) => t.id));
const VALID_ACH_IDS = new Set(ACHIEVEMENTS.map((a) => a.id));
const VALID_GOAL_IDS = new Set(NEWCOMER_GOALS.map((g) => g.id));
const VALID_QUEST_IDS = new Set(DAILY_QUEST_POOL.map((q) => q.id));

const DEFAULT_SAVE = {
  completed: {},
  theme: 'classic',
  arrowSkin: 'classic',
  bestRush: 0,
  bestRushScore: 0,
  songMode: 'auto',
  muted: false,
  coins: 30,
  unlockedSongs: ['canon', 'jasmine', 'twinkle', 'ode'],
  unlockedTimbres: ['auto', 'harp'],
  unlockedThemes: ['classic', 'paper'],
  unlockedSkins: ['classic'],
  seenMechanics: [],
  claimedChests: [],
  claimedGoals: [],
  claimedMonthMilestones: [],
  winStreak: {
    current: 0,
    best: 0,
    atRisk: false,
  },
  dailyQuests: {
    date: '',
    progress: {},
    claimed: [],
    bonusClaimed: false,
  },
  tower: {
    weekKey: '',
    bestFloor: 0,
    bestScore: 0,
    dailyCoinsDate: '',
    dailyCoinsEarned: 0,
    activeRun: null,
  },
  season: {
    seasonKey: '',
    totalStars: 0,
    peakStars: 0,
    bravery: 0,
    shieldCards: 0,
    streak: 0,
    bestStreak: 0,
    wins: 0,
    matches: 0,
    matchIndex: 0,
    promo: null,
    claimedMilestones: [],
    dailyCoinsDate: '',
    dailyCoinsEarned: 0,
    inMatch: false,
    pendingSettlement: null,
    history: [],
  },
  checkin: {
    streak: 0,
    lastDate: '',
  },
  dailyHints: {
    date: '',
    remaining: FREE_DAILY_HINTS,
  },
  dailyTickets: {
    date: '',
    remaining: DAILY_FREE_TICKETS,
    adRefillsUsed: 0,
    streakRefundsUsed: 0,
    emergencyShieldsUsed: 0,
    pendingBuff: '',
    lastBuffId: '',
    claimedLadder: [],
  },
  dailyReplayCoins: {
    date: '',
    earned: 0,
  },
  companion: {
    activeId: 'celadon_cat',
    unlocked: ['celadon_cat'],
    xpById: { celadon_cat: 0 },
    feedDate: '',
    feedsToday: 0,
    guardUsedDate: '',
  },
  pavilion: {
    owned: [],
  },
  streakRepairs: {},
  discoveredShapes: [],
  lastTomorrowPreviewDate: '',
  clockGuard: {
    maxTs: 0,
    maxDateKey: '',
  },
  settings: {
    volume: 0.9,
    hapticEnabled: true,
    strumEnabled: true,
    ambientEnabled: true,
    colorblindMode: false,
    reduceMotion: false,
    unlockAllModes: false,
    timbreOverride: 'auto',
  },
  lastLevelByMode: {
    classic: 0,
    clear_all: 0,
    twist: 0,
    concert: 0,
    echo: 0,
  },
  unlockedLevelByMode: {
    classic: 0,
    clear_all: 0,
    twist: 0,
    concert: 0,
    echo: 0,
  },
  journey: {
    cleared: 0,
    legacy: false,
  },
  relay: {
    chains: {},
    coinsDate: '',
    coinsToday: 0,
  },
  failStreaks: {},
  achievements: [],
  telemetry: {
    levels: {},
    totals: {},
  },
  stats: {
    totalArrowsCleared: 0,
    totalLevelsCleared: 0,
    perfectThreeStars: 0,
    maxComboEver: 0,
    maxStrumEver: 0,
    chordBurstsUsed: 0,
    bombsDefused: 0,
    chimesTriggered: 0,
    pitchCombos: 0,
    dailyCompletedDates: [],
    dailyStreak: 0,
    endgameCompletedDates: [],
    brilliantMoves: 0,
    weeklyCompletedKeys: [],
    songsPlayed: [],
    previewUsed: 0,
    previewTipShown: 0,
  },
};

function sanitizeNonNegInt(val, fallback = 0, max = 9999999) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(max, Math.floor(n)));
}

function sanitizeTowerRun(rawRun) {
  if (!rawRun || typeof rawRun !== 'object') return null;
  if (rawRun.failed || Number(rawRun.lives) <= 0) return null;
  const weekKey = typeof rawRun.weekKey === 'string' && /^\d{4}-W\d{2}$/.test(rawRun.weekKey) ? rawRun.weekKey : '';
  if (!weekKey) return null;
  const floor = Math.max(1, Math.min(99, sanitizeNonNegInt(rawRun.floor, 1, 99)));
  const lives = Math.max(1, Math.min(TOWER_MAX_LIVES, sanitizeNonNegInt(rawRun.lives, TOWER_MAX_LIVES, TOWER_MAX_LIVES)));
  const blessings = Array.isArray(rawRun.blessings)
    ? Array.from(new Set(rawRun.blessings.filter((id) => isValidBlessingId(id))))
    : [];
  const pendingChoices =
    Array.isArray(rawRun.pendingChoices) && rawRun.pendingChoices.length > 0
      ? rawRun.pendingChoices.filter((id) => isValidBlessingId(id)).slice(0, 3)
      : null;
  return {
    weekKey,
    floor,
    lives,
    shieldReady: Boolean(rawRun.shieldReady),
    shieldFloorsSince: sanitizeNonNegInt(rawRun.shieldFloorsSince, 0, 99),
    score: sanitizeNonNegInt(rawRun.score, 0, 9999999),
    blessings,
    rerollsLeft: Math.min(TOWER_MAX_REROLLS_PER_RUN, sanitizeNonNegInt(rawRun.rerollsLeft, TOWER_MAX_REROLLS_PER_RUN, TOWER_MAX_REROLLS_PER_RUN)),
    rerollCount: sanitizeNonNegInt(rawRun.rerollCount, 0, 99),
    pendingChoices: pendingChoices && pendingChoices.length > 0 ? pendingChoices : null,
  };
}

/** 计算真实连续打卡天数（按 YYYY-MM-DD 逐日校验，不因跨月/跨年或时区出错） */
export function computeConsecutiveStreak(dates, todayKey = getTodayKey()) {
  if (!Array.isArray(dates) || dates.length === 0) return 0;
  const set = new Set(dates.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)));
  if (set.size === 0) return 0;

  const toUtcDay = (key) => {
    const [y, m, d] = key.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  };
  const fromUtcDay = (day) => {
    const dt = new Date(day * 86400000);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const d = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  let curDay = toUtcDay(todayKey);
  if (!set.has(fromUtcDay(curDay))) {
    curDay -= 1; // 若今日尚未打卡，允许衔接到昨日连续纪录
    if (!set.has(fromUtcDay(curDay))) return 0;
  }
  let streak = 0;
  while (set.has(fromUtcDay(curDay))) {
    streak++;
    curDay--;
  }
  return streak;
}

/** 白名单清洗 + 100% 向后兼容旧存档迁移 */
export function mergeSave(raw, nowTs = Date.now()) {
  const base = raw && typeof raw === 'object' ? raw : {};

  // 1. 清洗 completed（严格限 stars ∈ [1, 3]，杜绝越权 JSON 刷星）
  const completed = {};
  if (base.completed && typeof base.completed === 'object') {
    for (const [k, rec] of Object.entries(base.completed)) {
      if (typeof k !== 'string' || !k.includes(':') || !rec || typeof rec !== 'object') continue;
      const modePrefix = k.split(':')[0];
      if (!['classic', 'clear_all', 'twist', 'concert', 'echo', 'daily', 'weekly', 'custom', 'endgame'].includes(modePrefix)) continue;
      const stars = Math.max(1, Math.min(3, sanitizeNonNegInt(rec.stars, 1, 3)));
      const moves = sanitizeNonNegInt(rec.moves, 1, 99999);
      const timeNum = Number(rec.time);
      const time = Number.isFinite(timeNum) && timeNum >= 0 ? Math.min(999999, Math.round(timeNum * 10) / 10) : 0;
      completed[k] = {
        stars,
        moves,
        time,
        bonusCleared: Boolean(rec.bonusCleared),
        par: Boolean(rec.par),
      };
    }
  }

  const unlockedLevelByMode = { ...DEFAULT_SAVE.unlockedLevelByMode };
  const lastLevelByMode = { ...DEFAULT_SAVE.lastLevelByMode };
  for (const m of CAMPAIGN_MODES) {
    const prefix = getSpecIdPrefix(m);
    let consecutive = 0;
    while (completed[`${m}:${prefix}${consecutive + 1}`]) {
      consecutive++;
    }
    const savedUnlocked = sanitizeNonNegInt(base.unlockedLevelByMode?.[m], 0, 9999);
    unlockedLevelByMode[m] = Math.min(9999, Math.max(consecutive, savedUnlocked));
    const savedLast = sanitizeNonNegInt(base.lastLevelByMode?.[m], 0, 9999);
    lastLevelByMode[m] = Math.min(savedLast, unlockedLevelByMode[m]);
  }

  const today = getTodayKey(new Date(nowTs));
  const curWeek = getWeekKey(new Date(nowTs));
  const prevMaxTs = Number.isFinite(Number(base.clockGuard?.maxTs)) ? Math.max(0, Number(base.clockGuard.maxTs)) : 0;
  const prevMaxDate =
    typeof base.clockGuard?.maxDateKey === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.clockGuard.maxDateKey)
      ? base.clockGuard.maxDateKey
      : '';
  const rolledBack = (prevMaxTs > 0 && nowTs < prevMaxTs - 60000) || (prevMaxDate && today < prevMaxDate);
  const clockGuard = {
    maxTs: Math.max(prevMaxTs, nowTs),
    maxDateKey: prevMaxDate && prevMaxDate > today ? prevMaxDate : today,
  };

  let savedHints;
  if (base.dailyHints && typeof base.dailyHints.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.dailyHints.date)) {
    if (!rolledBack && today > base.dailyHints.date) {
      savedHints = { date: today, remaining: FREE_DAILY_HINTS };
    } else {
      savedHints = {
        date: base.dailyHints.date,
        remaining: sanitizeNonNegInt(base.dailyHints.remaining, 0, 999),
      };
    }
  } else {
    savedHints = { date: today, remaining: FREE_DAILY_HINTS };
  }

  let dailyTickets;
  const rawTk = base.dailyTickets && typeof base.dailyTickets === 'object' ? base.dailyTickets : null;
  const cleanPendingBuff =
    rawTk && typeof rawTk.pendingBuff === 'string' && VALID_TICKET_BUFF_IDS.has(rawTk.pendingBuff) && rawTk.pendingBuff !== 'lucky_jackpot'
      ? rawTk.pendingBuff
      : '';
  const cleanLastBuff =
    rawTk && typeof rawTk.lastBuffId === 'string' && VALID_TICKET_BUFF_IDS.has(rawTk.lastBuffId) ? rawTk.lastBuffId : '';
  if (rawTk && typeof rawTk.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawTk.date)) {
    if (!rolledBack && today > rawTk.date) {
      dailyTickets = {
        date: today,
        remaining: Math.max(DAILY_FREE_TICKETS, sanitizeNonNegInt(rawTk.remaining, 0, 20)),
        adRefillsUsed: 0,
        streakRefundsUsed: 0,
        emergencyShieldsUsed: 0,
        pendingBuff: cleanPendingBuff,
        lastBuffId: cleanLastBuff,
        claimedLadder: [],
      };
    } else {
      dailyTickets = {
        date: rawTk.date,
        remaining: sanitizeNonNegInt(rawTk.remaining, DAILY_FREE_TICKETS, 30),
        adRefillsUsed: sanitizeNonNegInt(rawTk.adRefillsUsed, 0, MAX_DAILY_TICKET_AD_REFILLS),
        streakRefundsUsed: sanitizeNonNegInt(rawTk.streakRefundsUsed, 0, MAX_DAILY_STREAK_TICKET_REFUNDS),
        emergencyShieldsUsed: sanitizeNonNegInt(rawTk.emergencyShieldsUsed, 0, MAX_DAILY_EMERGENCY_SHIELDS),
        pendingBuff: cleanPendingBuff,
        lastBuffId: cleanLastBuff,
        claimedLadder: Array.isArray(rawTk.claimedLadder)
          ? Array.from(new Set(rawTk.claimedLadder.map((n) => Number(n)).filter((n) => n === 2 || n === 4)))
          : [],
      };
    }
  } else {
    dailyTickets = {
      date: today,
      remaining: DAILY_FREE_TICKETS,
      adRefillsUsed: 0,
      streakRefundsUsed: 0,
      emergencyShieldsUsed: 0,
      pendingBuff: cleanPendingBuff,
      lastBuffId: cleanLastBuff,
      claimedLadder: [],
    };
  }

  let dailyReplayCoins;
  if (base.dailyReplayCoins && typeof base.dailyReplayCoins.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.dailyReplayCoins.date)) {
    if (!rolledBack && today > base.dailyReplayCoins.date) {
      dailyReplayCoins = { date: today, earned: 0 };
    } else {
      dailyReplayCoins = {
        date: base.dailyReplayCoins.date,
        earned: sanitizeNonNegInt(base.dailyReplayCoins.earned, 0, MAX_DAILY_REPLAY_COINS),
      };
    }
  } else {
    dailyReplayCoins = { date: today, earned: 0 };
  }

  let dailyQuests;
  const rawQ = base.dailyQuests && typeof base.dailyQuests === 'object' ? base.dailyQuests : null;
  if (rawQ && typeof rawQ.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawQ.date)) {
    if (!rolledBack && today > rawQ.date) {
      dailyQuests = { date: today, progress: {}, claimed: [], bonusClaimed: false };
    } else {
      const progress = {};
      if (rawQ.progress && typeof rawQ.progress === 'object') {
        for (const [mk, mv] of Object.entries(rawQ.progress)) {
          if (typeof mk === 'string') progress[mk] = sanitizeNonNegInt(mv, 0, 99999);
        }
      }
      const frozenIds = Array.isArray(rawQ.ids) ? rawQ.ids.filter((id) => VALID_QUEST_IDS.has(id)) : [];
      dailyQuests = {
        date: rawQ.date,
        progress,
        claimed: Array.isArray(rawQ.claimed) ? Array.from(new Set(rawQ.claimed.filter((id) => VALID_QUEST_IDS.has(id)))) : [],
        bonusClaimed: Boolean(rawQ.bonusClaimed),
        ...(frozenIds.length === 3 ? { ids: frozenIds } : {}),
      };
    }
  } else {
    dailyQuests = { date: today, progress: {}, claimed: [], bonusClaimed: false };
  }

  // 琴心连胜：若上次在扣心风险态 (atRisk=true) 强杀或重启，直接归零杜绝 SL！
  const rawStreak = base.winStreak && typeof base.winStreak === 'object' ? base.winStreak : {};
  const streakAtRisk = Boolean(rawStreak.atRisk);
  const winStreak = {
    current: streakAtRisk ? 0 : sanitizeNonNegInt(rawStreak.current, 0, 9999),
    best: sanitizeNonNegInt(rawStreak.best, 0, 9999),
    atRisk: false,
  };
  if (winStreak.current > winStreak.best) winStreak.best = winStreak.current;

  // 清音试炼塔存档清洗
  const rawTower = base.tower && typeof base.tower === 'object' ? base.tower : {};
  const savedTowerWeek = typeof rawTower.weekKey === 'string' && /^\d{4}-W\d{2}$/.test(rawTower.weekKey) ? rawTower.weekKey : curWeek;
  const sameWeek = savedTowerWeek === curWeek;
  const towerDailyDate =
    typeof rawTower.dailyCoinsDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawTower.dailyCoinsDate)
      ? rawTower.dailyCoinsDate
      : today;
  const resetTowerDaily = !rolledBack && today > towerDailyDate;
  const tower = {
    weekKey: curWeek,
    bestFloor: sameWeek ? sanitizeNonNegInt(rawTower.bestFloor, 0, 99) : 0,
    bestScore: sameWeek ? sanitizeNonNegInt(rawTower.bestScore, 0, 9999999) : 0,
    dailyCoinsDate: resetTowerDaily ? today : towerDailyDate,
    dailyCoinsEarned: resetTowerDaily ? 0 : sanitizeNonNegInt(rawTower.dailyCoinsEarned, 0, MAX_DAILY_TOWER_COINS),
    activeRun: sanitizeTowerRun(rawTower.activeRun),
  };

  // 👑 清音赛季排位存档清洗 + 跨月自动结算继承 + 强杀防 SL 弃权判负
  const curSeasonKey = getSeasonKey(new Date(nowTs));
  const rawSeason = base.season && typeof base.season === 'object' ? base.season : {};
  const savedSeasonKey =
    typeof rawSeason.seasonKey === 'string' && /^\d{4}-\d{2}$/.test(rawSeason.seasonKey) ? rawSeason.seasonKey : curSeasonKey;
  const seasonDailyDate =
    typeof rawSeason.dailyCoinsDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawSeason.dailyCoinsDate)
      ? rawSeason.dailyCoinsDate
      : today;
  const resetSeasonDaily = !rolledBack && today > seasonDailyDate;
  const sanitizePromo = (rawP) => {
    if (!rawP || typeof rawP !== 'object') return null;
    const tIdx = sanitizeNonNegInt(rawP.targetTierIdx, 0, SEASON_TIERS.length - 1);
    if (tIdx < 2) return null;
    const pw = sanitizeNonNegInt(rawP.wins, 0, 2);
    const pl = sanitizeNonNegInt(rawP.losses, 0, 2);
    if (pw >= 2 || pl >= 2) return null;
    return { targetTierIdx: tIdx, wins: pw, losses: pl };
  };
  const sanitizeSettlement = (rawS) => {
    if (!rawS || typeof rawS !== 'object') return null;
    if (typeof rawS.prevSeasonKey !== 'string' || !/^\d{4}-\d{2}$/.test(rawS.prevSeasonKey)) return null;
    return {
      prevSeasonKey: rawS.prevSeasonKey,
      prevSeasonName: typeof rawS.prevSeasonName === 'string' ? rawS.prevSeasonName.slice(0, 32) : getSeasonMeta(rawS.prevSeasonKey).fullName,
      peakStars: sanitizeNonNegInt(rawS.peakStars, 0, 9999),
      finalStars: sanitizeNonNegInt(rawS.finalStars, 0, 9999),
      wins: sanitizeNonNegInt(rawS.wins, 0, 99999),
      matches: sanitizeNonNegInt(rawS.matches, 0, 99999),
      bestStreak: sanitizeNonNegInt(rawS.bestStreak, 0, 9999),
      inheritedStars: sanitizeNonNegInt(rawS.inheritedStars, 0, 9999),
      rewardCoins: sanitizeNonNegInt(rawS.rewardCoins, 0, 1000),
    };
  };
  const seasonHistory = Array.isArray(rawSeason.history)
    ? rawSeason.history
        .filter((h) => h && typeof h === 'object' && /^\d{4}-\d{2}$/.test(String(h.seasonKey || '')))
        .slice(-12)
        .map((h) => ({
          seasonKey: String(h.seasonKey),
          seasonName: typeof h.seasonName === 'string' ? h.seasonName.slice(0, 32) : getSeasonMeta(h.seasonKey).fullName,
          peakStars: sanitizeNonNegInt(h.peakStars, 0, 9999),
          finalStars: sanitizeNonNegInt(h.finalStars, 0, 9999),
          wins: sanitizeNonNegInt(h.wins, 0, 99999),
          matches: sanitizeNonNegInt(h.matches, 0, 99999),
          bestStreak: sanitizeNonNegInt(h.bestStreak, 0, 9999),
        }))
    : [];

  let season = {
    seasonKey: savedSeasonKey,
    totalStars: sanitizeNonNegInt(rawSeason.totalStars, 0, 9999),
    peakStars: sanitizeNonNegInt(rawSeason.peakStars, 0, 9999),
    bravery: sanitizeNonNegInt(rawSeason.bravery, 0, 2000),
    shieldCards: sanitizeNonNegInt(rawSeason.shieldCards, 0, 10),
    streak: sanitizeNonNegInt(rawSeason.streak, 0, 9999),
    bestStreak: sanitizeNonNegInt(rawSeason.bestStreak, 0, 9999),
    wins: sanitizeNonNegInt(rawSeason.wins, 0, 99999),
    matches: sanitizeNonNegInt(rawSeason.matches, 0, 99999),
    matchIndex: sanitizeNonNegInt(rawSeason.matchIndex, 0, 999999),
    promo: sanitizePromo(rawSeason.promo),
    claimedMilestones: Array.isArray(rawSeason.claimedMilestones)
      ? Array.from(new Set(rawSeason.claimedMilestones.filter((id) => VALID_SEASON_MILESTONE_IDS.has(id))))
      : [],
    dailyCoinsDate: resetSeasonDaily ? today : seasonDailyDate,
    dailyCoinsEarned: resetSeasonDaily ? 0 : sanitizeNonNegInt(rawSeason.dailyCoinsEarned, 0, MAX_DAILY_SEASON_COINS),
    inMatch: false,
    pendingSettlement: sanitizeSettlement(rawSeason.pendingSettlement),
    history: seasonHistory,
  };
  if (season.peakStars < season.totalStars) season.peakStars = season.totalStars;
  if (season.wins > season.matches) season.matches = season.wins;
  if (season.bestStreak < season.streak) season.bestStreak = season.streak;

  // 若上次排位对局中强杀/断退（inMatch=true），冷启动按弃权判负，彻底杜绝 SL 刷星！
  if (Boolean(rawSeason.inMatch)) {
    const settled = settleSeasonMatch(season, { won: false, abandoned: true });
    season = { ...season, ...settled.nextState, inMatch: false };
  }

  // 跨自然月自动换季：结算上季荣誉 + 段位软继承（时钟回退时不触发换季）
  if (!rolledBack && curSeasonKey > season.seasonKey) {
    const prevKey = season.seasonKey;
    const prevMeta = getSeasonMeta(prevKey);
    const inheritedStars = computeInheritedStars(season.totalStars);
    if (season.matches > 0 || season.peakStars > 0) {
      season.pendingSettlement = {
        prevSeasonKey: prevKey,
        prevSeasonName: prevMeta.fullName,
        peakStars: season.peakStars,
        finalStars: season.totalStars,
        wins: season.wins,
        matches: season.matches,
        bestStreak: season.bestStreak,
        inheritedStars,
        rewardCoins: computeSeasonSettlementCoins(season.peakStars),
      };
      if (!season.history.some((h) => h.seasonKey === prevKey)) {
        season.history = [
          ...season.history,
          {
            seasonKey: prevKey,
            seasonName: prevMeta.fullName,
            peakStars: season.peakStars,
            finalStars: season.totalStars,
            wins: season.wins,
            matches: season.matches,
            bestStreak: season.bestStreak,
          },
        ].slice(-12);
      }
    }
    season.seasonKey = curSeasonKey;
    season.totalStars = inheritedStars;
    season.peakStars = inheritedStars;
    season.bravery = 0;
    season.streak = 0;
    season.bestStreak = 0;
    season.wins = 0;
    season.matches = 0;
    season.matchIndex = 0;
    season.promo = null;
    season.claimedMilestones = [];
    season.shieldCards = Math.min(5, season.shieldCards);
  } else if (season.seasonKey > curSeasonKey) {
    season.seasonKey = season.seasonKey;
  }

  // 解锁集合与当前装扮严格校验（兼顾 v1.0.2 旧存档未含 unlockedThemes 的兼容迁移）
  const unlockedSongs = Array.from(
    new Set([
      ...DEFAULT_SAVE.unlockedSongs,
      ...(Array.isArray(base.unlockedSongs) ? base.unlockedSongs.filter((id) => VALID_SONG_IDS.has(id)) : []),
    ])
  );
  const unlockedTimbres = Array.from(
    new Set([
      ...DEFAULT_SAVE.unlockedTimbres,
      ...(Array.isArray(base.unlockedTimbres) ? base.unlockedTimbres.filter((id) => VALID_TIMBRE_IDS.has(id)) : []),
    ])
  );
  const hasExplicitThemes = Array.isArray(base.unlockedThemes);
  const unlockedThemes = Array.from(
    new Set([
      ...DEFAULT_SAVE.unlockedThemes,
      ...(hasExplicitThemes ? base.unlockedThemes.filter((t) => THEME_ORDER.includes(t)) : []),
    ])
  );
  const rawTheme = typeof base.theme === 'string' && THEME_ORDER.includes(base.theme) ? base.theme : 'classic';
  if (!hasExplicitThemes && !unlockedThemes.includes(rawTheme)) unlockedThemes.push(rawTheme);
  const theme = unlockedThemes.includes(rawTheme) ? rawTheme : 'classic';

  const hasExplicitSkins = Array.isArray(base.unlockedSkins);
  const unlockedSkins = Array.from(
    new Set([
      ...DEFAULT_SAVE.unlockedSkins,
      ...(hasExplicitSkins ? base.unlockedSkins.filter((id) => Boolean(ARROW_SKINS[id])) : []),
    ])
  );
  const rawSkin = typeof base.arrowSkin === 'string' && ARROW_SKINS[base.arrowSkin] ? base.arrowSkin : 'classic';
  if (!hasExplicitSkins && !unlockedSkins.includes(rawSkin)) unlockedSkins.push(rawSkin);
  const arrowSkin = unlockedSkins.includes(rawSkin) ? rawSkin : 'classic';

  const rawSongMode = typeof base.songMode === 'string' ? base.songMode : 'auto';
  const songMode = rawSongMode === 'auto' || (VALID_SONG_IDS.has(rawSongMode) && unlockedSongs.includes(rawSongMode)) ? rawSongMode : 'auto';

  const rawSettings = base.settings && typeof base.settings === 'object' ? base.settings : {};
  const rawVol = Number(rawSettings.volume);
  const volume = Number.isFinite(rawVol) ? Math.max(0, Math.min(1, Math.round(rawVol * 100) / 100)) : DEFAULT_SAVE.settings.volume;
  const rawTimbreOv = typeof rawSettings.timbreOverride === 'string' ? rawSettings.timbreOverride : 'auto';
  const timbreOverride = VALID_TIMBRE_IDS.has(rawTimbreOv) && unlockedTimbres.includes(rawTimbreOv) ? rawTimbreOv : 'auto';

  const dailyCompletedDates = Array.isArray(base.stats?.dailyCompletedDates)
    ? Array.from(new Set(base.stats.dailyCompletedDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))))
    : [];
  const endgameCompletedDates = Array.isArray(base.stats?.endgameCompletedDates)
    ? Array.from(new Set(base.stats.endgameCompletedDates.filter((d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))))
    : [];
  const weeklyCompletedKeys = Array.isArray(base.stats?.weeklyCompletedKeys)
    ? Array.from(new Set(base.stats.weeklyCompletedKeys.filter((w) => typeof w === 'string' && /^\d{4}-W\d{2}$/.test(w))))
    : [];
  const songsPlayed = Array.isArray(base.stats?.songsPlayed)
    ? Array.from(new Set(base.stats.songsPlayed.filter((id) => VALID_SONG_IDS.has(id))))
    : [];

  const streakRepairs = {};
  if (base.streakRepairs && typeof base.streakRepairs === 'object') {
    for (const [wk, cnt] of Object.entries(base.streakRepairs)) {
      if (/^\d{4}-W\d{2}$/.test(wk)) streakRepairs[wk] = sanitizeNonNegInt(cnt, 0, 10);
    }
  }

  const checkinLastDate =
    typeof base.checkin?.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.checkin.lastDate)
      ? base.checkin.lastDate
      : '';
  const lastTomorrowPreviewDate =
    typeof base.lastTomorrowPreviewDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(base.lastTomorrowPreviewDate)
      ? base.lastTomorrowPreviewDate
      : '';

  // 🗺 闯关之路：新存档从第 1 步开始；v1.0.8 及更早的老存档按蓝箭主线进度无缝落位（之前错过的插曲不追补），
  // 且老玩家（旧规则下已全开模式）保留全部模式解锁，绝不因新解锁节奏「倒退」。
  let journey;
  const rawJourney = base.journey && typeof base.journey === 'object' ? base.journey : null;
  if (rawJourney && Number.isFinite(Number(rawJourney.cleared))) {
    journey = {
      cleared: sanitizeNonNegInt(rawJourney.cleared, 0, 999999),
      legacy: Boolean(rawJourney.legacy),
    };
  } else {
    const oldClears = Math.max(
      Object.keys(completed).filter((k) => ['classic', 'clear_all', 'twist', 'concert'].includes(k.split(':')[0])).length,
      sanitizeNonNegInt(base.stats?.totalLevelsCleared, 0)
    );
    journey = {
      cleared: Math.max(0, getJourneyStepForLevel('classic', unlockedLevelByMode.classic)),
      legacy: oldClears >= 5,
    };
  }

  // 👥 群接龙参与记录清洗（最多保留 40 条最近的龙）
  const relayChains = {};
  const rawRelay = base.relay && typeof base.relay === 'object' ? base.relay : {};
  if (rawRelay.chains && typeof rawRelay.chains === 'object') {
    const entries = Object.entries(rawRelay.chains)
      .filter(([cid, rec]) => /^[a-z0-9]{6,12}$/.test(cid) && rec && typeof rec === 'object')
      .map(([cid, rec]) => [
        cid,
        {
          turns: sanitizeNonNegInt(rec.turns, 0, RELAY_MAX_TURNS_PER_DEVICE),
          lastPc: sanitizeNonNegInt(rec.lastPc, 0, 99),
          claimed: Boolean(rec.claimed),
          ts: sanitizeNonNegInt(rec.ts, 0, 99999999999999),
        },
      ])
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, 40);
    for (const [cid, rec] of entries) relayChains[cid] = rec;
  }
  const relayCoinsDate =
    typeof rawRelay.coinsDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawRelay.coinsDate) ? rawRelay.coinsDate : '';
  const relay = {
    chains: relayChains,
    coinsDate: relayCoinsDate,
    coinsToday: relayCoinsDate === today ? sanitizeNonNegInt(rawRelay.coinsToday, 0, MAX_DAILY_RELAY_COINS) : 0,
  };

  // 连败次数跨重启持久化（关掉游戏再进仍能触发连败护航；最多保留 30 条）
  const failStreaks = {};
  if (base.failStreaks && typeof base.failStreaks === 'object') {
    for (const [k, v] of Object.entries(base.failStreaks).slice(-30)) {
      if (typeof k === 'string' && k.includes(':') && k.length <= 64 && CAMPAIGN_MODES.includes(k.split(':')[0])) {
        const n = sanitizeNonNegInt(v, 0, 99);
        if (n > 0) failStreaks[k] = n;
      }
    }
  }

  // 收藏图鉴：22 款剪影收集记录（兼容旧存档自动从已通关记录回填！）
  const discoveredShapeSet = new Set(
    Array.isArray(base.discoveredShapes)
      ? base.discoveredShapes.filter((sid) => typeof sid === 'string' && Boolean(SHAPES[sid]))
      : []
  );
  for (const ck of Object.keys(completed)) {
    const [mPrefix, idPart] = ck.split(':');
    if (CAMPAIGN_MODES.includes(mPrefix) && idPart) {
      const mNum = parseInt(idPart.slice(1), 10);
      if (Number.isFinite(mNum) && mNum >= 1 && mNum <= 2000) {
        try {
          const sp = getLevelSpec(mPrefix, mNum - 1);
          if (sp && sp.shapeId && SHAPES[sp.shapeId]) discoveredShapeSet.add(sp.shapeId);
        } catch {}
      }
    }
  }
  const discoveredShapes = Array.from(discoveredShapeSet);

  return {
    completed,
    theme,
    arrowSkin,
    bestRush: sanitizeNonNegInt(base.bestRush, 0, 9999),
    bestRushScore: sanitizeNonNegInt(base.bestRushScore, 0, 9999999),
    songMode,
    muted: Boolean(base.muted),
    coins: sanitizeNonNegInt(base.coins, DEFAULT_SAVE.coins, 9999999),
    unlockedSongs,
    unlockedTimbres,
    unlockedThemes,
    unlockedSkins,
    seenMechanics: Array.isArray(base.seenMechanics)
      ? Array.from(new Set(base.seenMechanics.filter((m) => Boolean(MECHANIC_INTRO_CARDS[m]))))
      : [],
    claimedChests: Array.isArray(base.claimedChests)
      ? Array.from(new Set(base.claimedChests.filter((c) => typeof c === 'string' && c.length <= 48)))
      : [],
    claimedGoals: Array.isArray(base.claimedGoals)
      ? Array.from(new Set(base.claimedGoals.filter((g) => VALID_GOAL_IDS.has(g))))
      : [],
    claimedMonthMilestones: Array.isArray(base.claimedMonthMilestones)
      ? Array.from(new Set(base.claimedMonthMilestones.filter((m) => typeof m === 'string' && /^\d{4}-\d{2}:(7|15|25)$/.test(m))))
      : [],
    winStreak,
    dailyQuests,
    tower,
    season,
    checkin: {
      streak: sanitizeNonNegInt(base.checkin?.streak, 0, 7),
      lastDate: checkinLastDate,
    },
    dailyHints: savedHints,
    dailyTickets,
    dailyReplayCoins,
    companion: (() => {
      const rawC = base.companion && typeof base.companion === 'object' ? base.companion : {};
      const unlocked = Array.from(
        new Set([
          'celadon_cat',
          ...(Array.isArray(rawC.unlocked) ? rawC.unlocked.filter((id) => VALID_COMPANION_IDS.has(id)) : []),
        ])
      );
      const activeId = typeof rawC.activeId === 'string' && unlocked.includes(rawC.activeId) ? rawC.activeId : 'celadon_cat';
      const xpById = { celadon_cat: 0 };
      if (rawC.xpById && typeof rawC.xpById === 'object') {
        for (const [cid, val] of Object.entries(rawC.xpById)) {
          if (VALID_COMPANION_IDS.has(cid)) xpById[cid] = sanitizeNonNegInt(val, 0, 99999);
        }
      }
      return {
        activeId,
        unlocked,
        xpById,
        feedDate: typeof rawC.feedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawC.feedDate) ? rawC.feedDate : '',
        feedsToday: sanitizeNonNegInt(rawC.feedsToday, 0, MAX_DAILY_COMPANION_FEEDS),
        guardUsedDate:
          typeof rawC.guardUsedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawC.guardUsedDate)
            ? rawC.guardUsedDate
            : '',
      };
    })(),
    pavilion: {
      owned: Array.isArray(base.pavilion?.owned)
        ? Array.from(new Set(base.pavilion.owned.filter((id) => VALID_PAVILION_ITEM_IDS.has(id))))
        : [],
    },
    streakRepairs,
    discoveredShapes,
    lastTomorrowPreviewDate,
    clockGuard,
    settings: {
      volume,
      hapticEnabled: rawSettings.hapticEnabled !== false,
      strumEnabled: rawSettings.strumEnabled !== false,
      ambientEnabled: rawSettings.ambientEnabled !== false,
      colorblindMode: Boolean(rawSettings.colorblindMode),
      reduceMotion: Boolean(rawSettings.reduceMotion),
      unlockAllModes: Boolean(rawSettings.unlockAllModes),
      timbreOverride,
    },
    lastLevelByMode,
    unlockedLevelByMode,
    journey,
    relay,
    failStreaks,
    achievements: Array.isArray(base.achievements)
      ? Array.from(new Set(base.achievements.filter((a) => VALID_ACH_IDS.has(a))))
      : [],
    telemetry: {
      levels: base.telemetry?.levels && typeof base.telemetry.levels === 'object' ? { ...base.telemetry.levels } : {},
      totals: base.telemetry?.totals && typeof base.telemetry.totals === 'object' ? { ...base.telemetry.totals } : {},
    },
    stats: {
      totalArrowsCleared: sanitizeNonNegInt(base.stats?.totalArrowsCleared, 0),
      totalLevelsCleared: sanitizeNonNegInt(base.stats?.totalLevelsCleared, 0),
      perfectThreeStars: sanitizeNonNegInt(base.stats?.perfectThreeStars, 0),
      maxComboEver: sanitizeNonNegInt(base.stats?.maxComboEver, 0, 9999),
      maxStrumEver: sanitizeNonNegInt(base.stats?.maxStrumEver, 0, 999),
      chordBurstsUsed: sanitizeNonNegInt(base.stats?.chordBurstsUsed, 0),
      bombsDefused: sanitizeNonNegInt(base.stats?.bombsDefused, 0),
      chimesTriggered: sanitizeNonNegInt(base.stats?.chimesTriggered, 0),
      pitchCombos: sanitizeNonNegInt(base.stats?.pitchCombos, 0),
      dailyCompletedDates,
      dailyStreak: computeConsecutiveStreak(dailyCompletedDates, today),
      endgameCompletedDates,
      brilliantMoves: sanitizeNonNegInt(base.stats?.brilliantMoves, 0),
      weeklyCompletedKeys,
      songsPlayed,
      previewUsed: sanitizeNonNegInt(base.stats?.previewUsed, 0, 1),
      previewTipShown: sanitizeNonNegInt(base.stats?.previewTipShown, 0, 1),
    },
  };
}

export class ArrowChimeEngine {
  constructor(adapters = {}) {
    this.audio = adapters.audio || {};
    this.storage = adapters.storage || { load: () => null, save: () => {} };
    const rawHaptic = adapters.haptic || {};
    this.haptic = {
      light: () => this.save?.settings?.hapticEnabled !== false && rawHaptic.light?.(),
      medium: () => this.save?.settings?.hapticEnabled !== false && rawHaptic.medium?.(),
      heavy: () => this.save?.settings?.hapticEnabled !== false && rawHaptic.heavy?.(),
      success: () => this.save?.settings?.hapticEnabled !== false && rawHaptic.success?.(),
    };
    this.ui = adapters.ui || {};

    this.renderer = new BoardRenderer(null, null);
    this.melody = new MelodyDirector();
    this.analytics = new AnalyticsTracker({
      platform: adapters.platform || 'web',
      handler: adapters.analyticsHandler || null,
      endpoint: adapters.analyticsEndpoint || '',
    });

    this._nowProvider = typeof adapters.now === 'function' ? adapters.now : () => Date.now();
    this.save = mergeSave(this.storage.load(), this._getNowTs());
    this.themeIdx = Math.max(0, THEME_ORDER.indexOf(this.save.theme || 'classic'));
    this.renderer.setTheme(THEME_ORDER[this.themeIdx]);
    this.renderer.setArrowSkin?.(this.save.arrowSkin || 'classic');
    this.renderer.setColorblindMode?.(Boolean(this.save.settings.colorblindMode));
    this.osReduceMotion = false;
    this._applyReduceMotion();
    this.melody.setSongMode(this.save.songMode || 'auto');
    this.melody.setTimbreOverride(this.save.settings.timbreOverride || 'auto');
    this.audio.setVolume?.(this.save.settings.volume);
    this.audio.setMuted?.(Boolean(this.save.muted));

    this.mode = 'classic';
    this.levelIdx = 0;
    this.customSpec = null;
    this.rushStage = 0;
    this.rushTimeLeft = 60;
    this.rushScore = 0;
    this.zenStage = 0;
    this.zenClearedSession = 0;
    this.reviveUsed = false;
    this.paused = false;
    // 🔋 空闲渲染节流（可通过 adapters.idleThrottle=false 关闭，例如录屏 / 调试）
    this.idleThrottleEnabled = adapters.idleThrottle !== false;
    this.sessionId = 0;
    this.nowSec = 0;
    this._strumCountInGesture = 0;
    this._lastStrumPos = null;
    this._lastStrumBounceId = null;
    this._lastConcertBeatIdx = -1;
    this._lastVictoryCoins = 0;
    this._doubleCoinsClaimed = false;
    /** 当前对局所属闯关之路步号（0-based；非主线进入时为 null） */
    this.journeyStepIdx = null;

    this.state = {
      width: 19,
      height: 17,
      maskGrid: null,
      arrows: [],
      initialBoard: null,
      boardRevision: 0,
      fingerprint: '687859',
      effects: [],
      strumTrail: [],
      undoStack: [],
      undoCharges: 2,
      harmonyCharge: 0,
      chordReady: false,
      enterAge: 0,
      isConcert: false,
      beatPhase: 0,
      onBeatCount: 0,
      perfectCount: 0,
      goodCount: 0,
      concertScore: 0,
      nextPitchOrder: 1,
      pitchBonusEarned: 0,
      status: 'playing',
      bonusClearing: false,
      lives: 3,
      maxLives: 3,
      moves: 0,
      parMoves: 5,
      combo: 0,
      maxCombo: 0,
      lastEscapeTime: -99,
      elapsedSec: 0,
      hoveredId: null,
      hintArrowId: null,
      showSightlines: false,
      toolMode: 'normal',
      reverseCharges: 2,
      onboardingGraceLeft: 0,
      onboardingStrumDone: false,
      onboardingGuide: null,
      feverGuideId: null,
      feverGuideTimer: 0,
      eagleEyeRemainingSec: 0,
      eagleEyePrevSightlines: false,
      towerFloor: 0,
      towerWeekKey: '',
      towerShieldReady: false,
      towerShieldCooldown: 0,
      spec: null,
      shape: null,
      musicTier: 0,
      musicPulse: 0,
      lastMusicEvent: null,
    };

    this._pendingTimers = [];
  }

  /** 连败次数（v1.0.9 起持久化在存档 failStreaks 中，重启后仍可触发连败护航；保留旧字段名兼容） */
  get _consecutiveFailsByKey() {
    if (!this.save.failStreaks || typeof this.save.failStreaks !== 'object') this.save.failStreaks = {};
    return this.save.failStreaks;
  }

  attachCanvas(canvas, ctx, cssW, cssH, dpr) {
    this.renderer.attachCanvas(canvas, ctx);
    this.renderer.setViewport(cssW, cssH, dpr, this.state.width, this.state.height);
  }

  resize(cssW, cssH, dpr) {
    this.renderer.setViewport(cssW, cssH, dpr, this.state.width, this.state.height);
  }

  persistSave() {
    try {
      this.storage.save(this.save);
    } catch {}
  }

  getMaxUnlockedIdx(mode) {
    if (!isCampaignMode(mode)) return 0;
    return Math.max(0, (this.save.unlockedLevelByMode?.[mode] || 0) | 0);
  }

  isLevelUnlocked(mode, idx) {
    if (!isCampaignMode(mode)) return true;
    return (idx | 0) <= this.getMaxUnlockedIdx(mode);
  }

  getSavedLevelIdx(mode) {
    const saved = Math.max(0, (this.save.lastLevelByMode?.[mode] || 0) | 0);
    return isCampaignMode(mode) ? Math.min(saved, this.getMaxUnlockedIdx(mode)) : saved;
  }

  _schedule(fn, ms) {
    const sid = this.sessionId;
    const id = setTimeout(() => {
      if (sid === this.sessionId) fn();
    }, ms);
    this._pendingTimers.push(id);
  }

  _clearTimers() {
    while (this._pendingTimers.length > 0) {
      clearTimeout(this._pendingTimers.pop());
    }
  }

  _unlockAchievement(id) {
    if (this.save.achievements.includes(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    this.save.achievements.push(id);
    this.persistSave();
    this.ui.onToast?.(`🏆 解锁成就【${def.icon} ${def.name}】！`, 2600);
  }

  _recordSongPlayed(songId) {
    if (!songId) return;
    if (!this.save.stats.songsPlayed.includes(songId)) {
      this.save.stats.songsPlayed.push(songId);
    }
  }

  _getNowTs() {
    return Number(this._nowProvider()) || Date.now();
  }

  _getTodayKey() {
    return getTodayKey(new Date(this._getNowTs()));
  }

  _getWeekKey() {
    return getWeekKey(new Date(this._getNowTs()));
  }

  /** 检测系统时钟是否异常回退（防止改手机日期反复领签到/刷新每日提示） */
  isClockRolledBack() {
    const nowTs = this._getNowTs();
    const today = this._getTodayKey();
    const guard = this.save.clockGuard || { maxTs: 0, maxDateKey: '' };
    if (guard.maxTs > 0 && nowTs < guard.maxTs - 60000) return true;
    if (guard.maxDateKey && today < guard.maxDateKey) return true;
    return false;
  }

  _touchClockGuard() {
    const nowTs = this._getNowTs();
    const today = this._getTodayKey();
    if (!this.save.clockGuard) this.save.clockGuard = { maxTs: nowTs, maxDateKey: today };
    if (nowTs > (this.save.clockGuard.maxTs || 0)) this.save.clockGuard.maxTs = nowTs;
    if (!this.save.clockGuard.maxDateKey || today > this.save.clockGuard.maxDateKey) {
      this.save.clockGuard.maxDateKey = today;
    }
  }

  /** 仅统计主线战役模式的累计星数（排除自定义工坊 / 每日 / 每周，杜绝刷星！） */
  getTotalStars() {
    let sum = 0;
    for (const [key, rec] of Object.entries(this.save.completed || {})) {
      const modePrefix = key.split(':')[0];
      if (!isCampaignMode(modePrefix)) continue;
      sum += Number(rec?.stars) || 0;
    }
    return sum;
  }

  getClearedCampaignCount() {
    return Object.keys(this.save.completed || {}).filter((k) => isCampaignMode(k.split(':')[0])).length;
  }

  getTotalParCrowns() {
    let sum = 0;
    for (const [key, rec] of Object.entries(this.save.completed || {})) {
      if (!isCampaignMode(key.split(':')[0])) continue;
      if (rec && rec.par) sum++;
    }
    return sum;
  }

  /** 是否满足新手零秒直入 Classic 第 1 关条件（双端共用） */
  shouldAutoEnterFirstLevel() {
    return this.getClearedCampaignCount() === 0 && (this.save.stats?.totalArrowsCleared || 0) === 0;
  }

  getMaxCampaignFrontier() {
    let maxLvl = 0;
    for (const m of CAMPAIGN_MODES) {
      maxLvl = Math.max(maxLvl, this.getMaxUnlockedIdx(m));
    }
    return maxLvl;
  }

  /** 闯关之路已完成步数（主线进度） */
  getJourneyCleared() {
    return Math.max(0, Number(this.save.journey?.cleared) || 0);
  }

  /** 玩家是否已在某模式留下过进度（老玩家/已玩过的模式永不因新解锁节奏被重新上锁） */
  _hasModeProgress(id) {
    const sv = this.save;
    if (isCampaignMode(id)) {
      if ((sv.unlockedLevelByMode?.[id] || 0) > 0) return true;
      return Object.keys(sv.completed || {}).some((k) => k.startsWith(`${id}:`));
    }
    if (id === 'daily') return (sv.stats?.dailyCompletedDates || []).length > 0;
    if (id === 'endgame') return (sv.stats?.endgameCompletedDates || []).length > 0;
    if (id === 'weekly') return (sv.stats?.weeklyCompletedKeys || []).length > 0;
    if (id === 'tower') return (sv.tower?.bestFloor || 0) > 0 || Boolean(sv.tower?.activeRun);
    if (id === 'season') return (sv.season?.matches || 0) > 0 || (sv.season?.totalStars || 0) > 0;
    if (id === 'rush') return (sv.bestRush || 0) > 0;
    if (id === 'relay') return Object.keys(sv.relay?.chains || {}).length > 0;
    if (id === 'custom') return Object.keys(sv.completed || {}).some((k) => k.startsWith('custom:'));
    return false;
  }

  /**
   * 渐进式模式与工具解锁状态：按闯关之路进度把新玩法拉开到前 60 步逐个开放（不再前 5 关全塞给新手）；
   * 老玩家（旧规则下已全开）、已玩过的模式或开启「全模式预览」则直接开放。
   */
  getUnlockState() {
    const legacyClears = Math.max(this.getClearedCampaignCount(), this.save.stats?.totalLevelsCleared || 0);
    const journeyCleared = this.getJourneyCleared();
    const clears = Math.max(legacyClears, journeyCleared);
    const all = Boolean(this.save.settings?.unlockAllModes) || Boolean(this.save.journey?.legacy);
    const reach = (id) => all || journeyCleared >= (JOURNEY_UNLOCKS[id] || 0) || this._hasModeProgress(id);
    return {
      clears,
      journeyCleared,
      nextUnlock: all ? null : getNextJourneyUnlock(journeyCleared),
      modes: {
        classic: true,
        zen: true,
        season: reach('season'),
        endgame: reach('endgame'),
        clear_all: reach('clear_all'),
        daily: reach('daily'),
        weekly: reach('weekly'),
        rush: reach('rush'),
        tower: reach('tower'),
        twist: reach('twist'),
        concert: reach('concert'),
        echo: reach('echo'),
        relay: reach('relay'),
        custom: reach('custom'),
      },
      tools: {
        hint: true,
        restart: true,
        sightlines: all || clears >= 2 || this.levelIdx >= 3,
        undo: all || clears >= 2 || this.levelIdx >= 3,
        reverse: all || clears >= 3 || this.levelIdx >= 5,
        zoom: all || clears >= 1 || (this.renderer.cellSize > 0 && this.renderer.cellSize < 18),
      },
    };
  }

  _recordDiscoveredShape(shapeId) {
    if (!shapeId || !SHAPES[shapeId]) return false;
    if (!Array.isArray(this.save.discoveredShapes)) this.save.discoveredShapes = [];
    if (this.save.discoveredShapes.includes(shapeId)) return false;
    this.save.discoveredShapes.push(shapeId);
    return true;
  }

  /** 收藏图鉴总览（22 款剪影 + 6 大核心机关 + 12 首名曲 + 全部成就） */
  getCollectionCodex() {
    const discSet = new Set(this.save.discoveredShapes || []);
    const seenMechSet = new Set(this.save.seenMechanics || []);
    const shapes = ALL_SHAPE_IDS.map((id) => {
      const sh = SHAPES[id];
      const realm = REALMS.find((r) => Array.isArray(r.shapes) && r.shapes.includes(id)) || REALMS[0];
      return {
        id,
        icon: sh?.icon || '➔',
        name: sh?.name || id,
        discovered: discSet.has(id),
        realmShort: realm ? `${realm.badge}${realm.short}` : '工坊',
      };
    });
    const coreMechIds = ['keys', 'ice', 'bombs', 'twins', 'chimes', 'pitches', 'prism', 'gate', 'pierce', 'mist'];
    const mechanics = coreMechIds
      .map((id) => MECHANIC_INTRO_CARDS[id])
      .filter(Boolean)
      .map((m) => ({
        ...m,
        seen: seenMechSet.has(m.id),
      }));
    const unlockedSongs = SONGS.filter((s) => this.isSongUnlocked(s.id)).length;
    return {
      shapes,
      discoveredShapeCount: shapes.filter((s) => s.discovered).length,
      totalShapes: shapes.length,
      mechanics,
      seenMechanicCount: mechanics.filter((m) => m.seen).length,
      totalMechanics: mechanics.length,
      songsUnlocked: unlockedSongs,
      songsTotal: SONGS.length,
      achievementsCount: this.save.achievements?.length || 0,
      achievementsTotal: ACHIEVEMENTS.length,
    };
  }

  _syncAmbientAudio() {
    if (
      !this.paused &&
      !this.save.muted &&
      this.save.settings?.ambientEnabled !== false &&
      this.state &&
      this.state.status === 'playing'
    ) {
      const song = this.melody.getCurrentSong();
      this.audio.startAmbient?.(song, { isZen: this.mode === 'zen' });
    } else {
      this.audio.stopAmbient?.();
    }
  }

  /** 动态 Fever 连击容错窗（2.4s -> 2.8s -> 3.2s，引擎 launch/step 与旋律三处严格同步） */
  getComboWindowSec() {
    const tier = this.state?.musicTier || 0;
    if (tier >= 3) return 3.2;
    if (tier >= 2) return 2.8;
    return 2.4;
  }

  // === 每日三阶清音悬赏（确定性 3 任务，受 clockGuard 保护，日封顶 55♪） ===
  _ensureDailyQuests() {
    const today = this._getTodayKey();
    if (!this.save.dailyQuests || typeof this.save.dailyQuests !== 'object') {
      this.save.dailyQuests = { date: today, progress: {}, claimed: [], bonusClaimed: false };
    }
    if (this.isClockRolledBack()) {
      return this.save.dailyQuests;
    }
    this._touchClockGuard();
    if (!this.save.dailyQuests.date || today > this.save.dailyQuests.date) {
      this.save.dailyQuests = { date: today, progress: {}, claimed: [], bonusClaimed: false };
    }
    return this.save.dailyQuests;
  }

  _recordDailyQuest(metric, valueOrDelta, mode = 'sum') {
    // 工坊 / 分享同题不计悬赏；群接龙虽然基于工坊棋盘，但属于正式玩法，照常计入
    if ((this.mode === 'custom' && !this.state?.relay) || this.state?.isShareChallenge || this.isClockRolledBack()) return;
    const dq = this._ensureDailyQuests();
    if (!dq.progress) dq.progress = {};
    if (mode === 'max') {
      dq.progress[metric] = Math.max(Number(dq.progress[metric]) || 0, Number(valueOrDelta) || 0);
    } else {
      dq.progress[metric] = Math.max(0, (Number(dq.progress[metric]) || 0) + (Number(valueOrDelta) || 0));
    }
  }

  getDailyQuestStatuses() {
    const dq = this._ensureDailyQuests();
    const dateKey = dq.date || this._getTodayKey();
    // 当日悬赏在第一次生成时冻结：白天解锁新玩法也不会让已做到一半的悬赏「换题」
    let quests = Array.isArray(dq.ids) && dq.ids.length === 3 ? dq.ids.map((id) => DAILY_QUEST_POOL.find((q) => q.id === id)).filter(Boolean) : null;
    if (!quests || quests.length !== 3) {
      const modes = this.getUnlockState().modes;
      quests = selectDailyQuestsForDate(dateKey, (id) => Boolean(modes[id]));
      dq.ids = quests.map((q) => q.id);
    }
    const claimedSet = new Set(dq.claimed || []);
    const items = quests.map((q) => {
      const current = Math.min(q.target, Number(dq.progress?.[q.metric]) || 0);
      const done = current >= q.target;
      const claimed = claimedSet.has(q.id);
      return { ...q, current, done, claimed };
    });
    const claimedCount = items.filter((it) => it.claimed).length;
    const doneCount = items.filter((it) => it.done).length;
    return {
      date: dateKey,
      items,
      doneCount,
      claimedCount,
      bonusReward: DAILY_QUEST_BONUS,
      bonusClaimed: Boolean(dq.bonusClaimed),
      canClaimBonus: !dq.bonusClaimed && claimedCount >= items.length && !this.isClockRolledBack(),
    };
  }

  claimDailyQuest(questId) {
    if (this.isClockRolledBack()) {
      this.ui.onToast?.('⏰ 检测到系统时间异常回退，暂不可领取悬赏');
      return { ok: false, reason: 'clock_rollback' };
    }
    const status = this.getDailyQuestStatuses();
    const q = status.items.find((it) => it.id === questId);
    if (!q) return { ok: false, reason: 'not_found' };
    if (q.claimed) return { ok: false, reason: 'claimed' };
    if (!q.done) return { ok: false, reason: 'incomplete' };
    const dq = this._ensureDailyQuests();
    dq.claimed.push(questId);
    this.save.coins += q.reward;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎯 悬赏完成【${q.title}】！领取 +${q.reward} ♪ 音符币`, 2200);
    return { ok: true, reward: q.reward };
  }

  claimDailyQuestBonus() {
    if (this.isClockRolledBack()) {
      this.ui.onToast?.('⏰ 检测到系统时间异常回退，暂不可领取悬赏礼盒');
      return { ok: false, reason: 'clock_rollback' };
    }
    const status = this.getDailyQuestStatuses();
    if (status.bonusClaimed) return { ok: false, reason: 'claimed' };
    if (status.claimedCount < status.items.length) return { ok: false, reason: 'incomplete' };
    const dq = this._ensureDailyQuests();
    dq.bonusClaimed = true;
    this.save.coins += DAILY_QUEST_BONUS;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎁 开启今日 3/3 悬赏礼盒！获赠 +${DAILY_QUEST_BONUS} ♪ 音符币！`, 2400);
    return { ok: true, reward: DAILY_QUEST_BONUS };
  }

  // === 月度每日同题手账日历与月里程碑（直接复用 stats.dailyCompletedDates） ===
  getMonthlyCalendarSummary(monthKeyInput = null) {
    const today = this._getTodayKey();
    const monthKey =
      typeof monthKeyInput === 'string' && /^\d{4}-\d{2}$/.test(monthKeyInput) ? monthKeyInput : today.slice(0, 7);
    const [y, m] = monthKey.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const firstWeekday = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0=周日..6=周六
    const prefix = `${monthKey}-`;
    const completedDays = [];
    for (const d of this.save.stats?.dailyCompletedDates || []) {
      if (typeof d === 'string' && d.startsWith(prefix)) {
        const dayNum = Number(d.slice(8, 10));
        if (dayNum >= 1 && dayNum <= daysInMonth && !completedDays.includes(dayNum)) {
          completedDays.push(dayNum);
        }
      }
    }
    completedDays.sort((a, b) => a - b);
    const claimedSet = new Set(this.save.claimedMonthMilestones || []);
    const milestones = MONTHLY_MILESTONES.map((ms) => {
      const mId = `${monthKey}:${ms.days}`;
      return {
        ...ms,
        id: mId,
        done: completedDays.length >= ms.days,
        claimed: claimedSet.has(mId),
      };
    });
    const earnedTitle =
      milestones
        .slice()
        .reverse()
        .find((ms) => ms.done)?.title || '';
    return {
      monthKey,
      year: y,
      month: m,
      daysInMonth,
      firstWeekday,
      todayDay: monthKey === today.slice(0, 7) ? Number(today.slice(8, 10)) : 0,
      completedDays,
      completedCount: completedDays.length,
      milestones,
      earnedTitle,
    };
  }

  claimMonthlyMilestone(days, monthKeyInput = null) {
    if (this.isClockRolledBack()) {
      this.ui.onToast?.('⏰ 检测到系统时间异常回退，暂不可领取月度称号奖励');
      return { ok: false, reason: 'clock_rollback' };
    }
    const cal = this.getMonthlyCalendarSummary(monthKeyInput);
    const ms = cal.milestones.find((x) => x.days === Number(days));
    if (!ms) return { ok: false, reason: 'not_found' };
    if (ms.claimed) return { ok: false, reason: 'claimed' };
    if (!ms.done) return { ok: false, reason: 'incomplete' };
    if (!Array.isArray(this.save.claimedMonthMilestones)) this.save.claimedMonthMilestones = [];
    this.save.claimedMonthMilestones.push(ms.id);
    this.save.coins += ms.reward;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`${ms.badge} 达成月度称号【${ms.title}】！获赠 +${ms.reward} ♪ 音符币！`, 2600);
    return { ok: true, reward: ms.reward, title: ms.title };
  }

  /** U4 结算页「临门一脚」元进度提示（跨端统一口径） */
  getNextGoalTeaser() {
    const dq = this.getDailyQuestStatuses();
    const readyQuest = dq.items.find((it) => it.done && !it.claimed);
    if (readyQuest) {
      return {
        kind: 'daily_quest',
        icon: '🎯',
        label: `悬赏可领：${readyQuest.title} (+${readyQuest.reward}♪)`,
        current: readyQuest.target,
        target: readyQuest.target,
        ratio: 1,
      };
    }
    if (dq.canClaimBonus) {
      return {
        kind: 'daily_quest_bonus',
        icon: '🎁',
        label: `今日 3/3 悬赏礼盒可领 (+${DAILY_QUEST_BONUS}♪)！`,
        current: 3,
        target: 3,
        ratio: 1,
      };
    }

    const readyGoal = this.getNewcomerGoalStatuses().find((g) => g.done && !g.claimed);
    if (readyGoal) {
      return {
        kind: 'newcomer_goal',
        icon: '🎁',
        label: `目标可领：${readyGoal.title} (+${readyGoal.reward}♪)`,
        current: 1,
        target: 1,
        ratio: 1,
      };
    }

    const freePavItem = this.getPavilionState().items.find((it) => it.freeClaimable);
    if (freePavItem) {
      return {
        kind: 'pavilion',
        icon: '🏯',
        label: `雅阁可免费领荣誉摆件：${freePavItem.icon}${freePavItem.name}`,
        current: 1,
        target: 1,
        ratio: 1,
      };
    }

    const activePet = this.getCompanionState().active;
    if (activePet && activePet.stage && !activePet.stage.isMax) {
      const remXp = Math.max(0, activePet.stage.nextXp - activePet.stage.xp);
      if (remXp > 0 && remXp <= 30) {
        return {
          kind: 'companion',
          icon: activePet.icon,
          label: `${activePet.name}再攒 ${remXp} 灵气晋阶 Lv.${activePet.stage.level + 1}`,
          current: activePet.stage.xp,
          target: activePet.stage.nextXp,
          ratio: Math.max(0.1, Math.min(0.99, activePet.stage.progress)),
        };
      }
    }

    const nextUnlock = this.getUnlockState().nextUnlock;
    if (nextUnlock && nextUnlock.stepsLeft <= 6) {
      const jc = this.getJourneyCleared();
      return {
        kind: 'journey_unlock',
        icon: '🔓',
        label: `再过 ${nextUnlock.stepsLeft} 关开放新玩法「${nextUnlock.name}」`,
        current: jc,
        target: nextUnlock.need,
        ratio: Math.max(0.08, Math.min(1, jc / Math.max(1, nextUnlock.need))),
      };
    }

    const totalStars = this.getTotalStars();
    const nextSong = SONGS.filter((s) => !this.isSongUnlocked(s.id) && (SONG_UNLOCK_RULES[s.id]?.stars || 0) > 0).sort(
      (a, b) => (SONG_UNLOCK_RULES[a.id]?.stars || 999) - (SONG_UNLOCK_RULES[b.id]?.stars || 999)
    )[0];
    if (nextSong) {
      const needStars = SONG_UNLOCK_RULES[nextSong.id].stars;
      const diff = Math.max(1, needStars - totalStars);
      if (diff <= 15) {
        return {
          kind: 'song_unlock',
          icon: '💿',
          label: `再攒 ${diff} ★ 解锁名曲《${nextSong.shortName}》`,
          current: totalStars,
          target: needStars,
          ratio: Math.max(0.08, Math.min(1, totalStars / needStars)),
        };
      }
    }

    const coins = this.save.coins || 0;
    const lockedItems = [
      ...THEME_ORDER.filter((tid) => !this.isThemeUnlocked(tid)).map((tid) => ({
        name: `画纸「${THEMES[tid]?.name || tid}」`,
        cost: THEME_UNLOCK_COSTS[tid] || 60,
        icon: '🎨',
      })),
      ...ARROW_SKIN_CATALOG.filter((sk) => !this.isSkinUnlocked(sk.id)).map((sk) => ({
        name: `箭肤「${sk.name}」`,
        cost: sk.coins,
        icon: '✦',
      })),
      ...TIMBRE_CATALOG.filter((tb) => !this.isTimbreUnlocked(tb.id)).map((tb) => ({
        name: `乐器「${tb.name}」`,
        cost: tb.coins,
        icon: '🎹',
      })),
    ].sort((a, b) => a.cost - b.cost);
    const affordableSoon = lockedItems.find((it) => it.cost - coins <= 25);
    if (affordableSoon) {
      const diff = Math.max(0, affordableSoon.cost - coins);
      return {
        kind: 'cosmetic',
        icon: affordableSoon.icon,
        label: diff === 0 ? `音符币已满，可解锁${affordableSoon.name}！` : `再攒 ${diff}♪ 可收藏${affordableSoon.name}`,
        current: Math.min(coins, affordableSoon.cost),
        target: affordableSoon.cost,
        ratio: Math.max(0.1, Math.min(1, coins / Math.max(1, affordableSoon.cost))),
      };
    }

    const activeQuest = dq.items.find((it) => !it.claimed && it.current > 0);
    if (activeQuest) {
      return {
        kind: 'daily_quest_progress',
        icon: activeQuest.icon,
        label: `今日悬赏：${activeQuest.title} (${activeQuest.current}/${activeQuest.target})`,
        current: activeQuest.current,
        target: activeQuest.target,
        ratio: Math.max(0.08, Math.min(1, activeQuest.current / activeQuest.target)),
      };
    }

    const frontier = this.getMaxCampaignFrontier() + 1;
    const nextHundred = Math.ceil(frontier / 100) * 100;
    const remain = Math.max(1, nextHundred - frontier + 1);
    const curInRealm = 100 - remain + 1;
    return {
      kind: 'chapter_chest',
      icon: '🏆',
      label: `距第 ${nextHundred} 关章节大宝箱还差 ${remain} 关`,
      current: curInRealm,
      target: 100,
      ratio: Math.max(0.05, Math.min(1, curInRealm / 100)),
    };
  }

  // === 清音试炼塔（周同种子轻肉鸽爬塔）完整接口 ===
  _ensureTowerDailyCap() {
    const today = this._getTodayKey();
    const curWeek = this._getWeekKey();
    if (!this.save.tower || typeof this.save.tower !== 'object') {
      this.save.tower = {
        weekKey: curWeek,
        bestFloor: 0,
        bestScore: 0,
        dailyCoinsDate: today,
        dailyCoinsEarned: 0,
        activeRun: null,
      };
    }
    if (this.save.tower.weekKey !== curWeek) {
      this.save.tower.weekKey = curWeek;
      this.save.tower.bestFloor = 0;
      this.save.tower.bestScore = 0;
    }
    if (!this.isClockRolledBack() && (!this.save.tower.dailyCoinsDate || today > this.save.tower.dailyCoinsDate)) {
      this.save.tower.dailyCoinsDate = today;
      this.save.tower.dailyCoinsEarned = 0;
    }
    return this.save.tower;
  }

  getTowerState() {
    const t = this._ensureTowerDailyCap();
    const rawRun = t.activeRun;
    const run = rawRun && !rawRun.failed && (Number(rawRun.lives) || 0) > 0 ? rawRun : null;
    return {
      weekKey: t.weekKey,
      bestFloor: t.bestFloor || 0,
      bestScore: t.bestScore || 0,
      dailyCoinsEarned: t.dailyCoinsEarned || 0,
      dailyCoinsLeft: Math.max(0, MAX_DAILY_TOWER_COINS - (t.dailyCoinsEarned || 0)),
      activeRun: run
        ? {
            ...run,
            blessings: run.blessings.slice(),
            blessingObjs: run.blessings.map((id) => getBlessingById(id)).filter(Boolean),
            pendingChoiceObjs: Array.isArray(run.pendingChoices)
              ? run.pendingChoices.map((id) => getBlessingById(id)).filter(Boolean)
              : null,
            buildTitle: getTowerBuildTitle(run.blessings),
          }
        : null,
    };
  }

  _hasTowerBlessing(id) {
    if (this.mode !== 'tower' || this.state?.isShareChallenge) return false;
    const run = this.save.tower?.activeRun;
    return Boolean(run && Array.isArray(run.blessings) && run.blessings.includes(id));
  }

  _hasTowerSynergy(synergyId) {
    if (this.mode !== 'tower' || this.state?.isShareChallenge) return false;
    const run = this.save.tower?.activeRun;
    if (!run || !Array.isArray(run.blessings)) return false;
    return getActiveTowerSynergies(run.blessings).some((syn) => syn.id === synergyId);
  }

  /** 🎯 每日极限残局：失败后看广告或用 15♪ 亮起首步最优思路重战 */
  retryEndgameWithOpeningHint(options = {}) {
    const source = options.source || 'ad';
    if (source === 'coins') {
      if ((this.save.coins || 0) < 15) {
        this.ui.onToast?.(`♪ 音符币不足（首步思路需 15♪，当前 ${this.save.coins}♪）`, 2200);
        return false;
      }
      this.save.coins -= 15;
      this.analytics.track('coin_spend', { scene: 'endgame_hint_retry', cost: 15 }, this.save);
    } else if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'endgame_hint_retry' }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'endgame_hint_retry' }, this.save);
    }
    this.persistSave();
    const ok = this.startLevel('endgame', this._getTodayKey(), {
      skipAbandon: true,
      openingHint: true,
    });
    if (ok) {
      this.ui.onToast?.('🎯 已为你点亮残局首步破阵思路，一击定音！', 2400);
    }
    return ok;
  }

  /** 👑 关主战真 Boss：打断蓄力（放飞铃音箭 / 释放共鸣齐飞 / 妙手破局均可触发破防！） */
  _interruptBoss(reasonLabel = '共鸣破防') {
    const bs = this.state && this.state.bossState;
    if (!bs) return false;
    bs.counter = bs.interval;
    bs.interruptedCount = (bs.interruptedCount || 0) + 1;
    this.spawnRing(this.state.width * 0.5, this.state.height * 0.35, '#F59E0B', 2.8, 3.0);
    this.spawnFloatText(this.state.width * 0.5, this.state.height * 0.22, `💥 ${reasonLabel}！打断关主蓄力`, '#D97706');
    return true;
  }

  /** 👑 关主战真 Boss：每步推进蓄力，归零时施加 100% 可解的寒霜/催引干扰 */
  _tickBossOnMove() {
    const s = this.state;
    const bs = s && s.bossState;
    if (!bs || s.status !== 'playing') return;
    bs.counter -= 1;
    if (bs.counter > 0) return;

    bs.counter = bs.interval;
    bs.triggeredCount = (bs.triggeredCount || 0) + 1;
    const active = this.getActiveArrows();

    if (bs.ability === 'fuse') {
      const bombTarget = active.find((a) => a.kind === 'bomb' && (a.bombFuse || 0) >= 4);
      if (bombTarget) {
        bombTarget.bombFuse = Math.max(3, bombTarget.bombFuse - 1);
        bombTarget.flashTimer = 0.5;
        bombTarget.flashColor = '#EF4444';
        const mid = bombTarget.cells[Math.floor(bombTarget.cells.length / 2)];
        this.spawnRing(mid[0], mid[1], '#EF4444', 1.6, 2.4);
        this.spawnFloatText(mid[0], mid[1], '👑 关主催引 -1', '#DC2626');
        return;
      }
    }

    // 寒霜封印：仅选择 1 支非蓝箭的普通闲置箭套 2 层霜冻（2 步后自动破冰，绝不制造死锁！）
    const normalCandidates = active.filter((a) => a.kind === 'normal' && a.state === 'idle');
    if (normalCandidates.length > 1) {
      const target = normalCandidates[bs.triggeredCount % normalCandidates.length];
      target.kind = 'ice';
      target.iceCount = 2;
      target.flashTimer = 0.55;
      target.flashColor = '#38BDF8';
      const mid = target.cells[Math.floor(target.cells.length / 2)];
      this.spawnRing(mid[0], mid[1], '#0284C7', 1.7, 2.5);
      this.spawnFloatText(mid[0], mid[1], '👑 关主寒霜封印!', '#0284C7');
      this.audio.playIceCrack?.(false);
    }
  }

  // === 👑 清音赛季排位（月度 7 大段位 1v1 竞速 + 勇者积分 + BO3 晋级赛 + 软继承） ===
  _getSeasonKey() {
    return getSeasonKey(new Date(this._getNowTs()));
  }

  _ensureSeasonState() {
    const today = this._getTodayKey();
    const curKey = this._getSeasonKey();
    if (!this.save.season || typeof this.save.season !== 'object') {
      this.save.season = {
        seasonKey: curKey,
        totalStars: 0,
        peakStars: 0,
        bravery: 0,
        shieldCards: 0,
        streak: 0,
        bestStreak: 0,
        wins: 0,
        matches: 0,
        matchIndex: 0,
        promo: null,
        claimedMilestones: [],
        dailyCoinsDate: today,
        dailyCoinsEarned: 0,
        inMatch: false,
        pendingSettlement: null,
        history: [],
      };
    }
    const sv = this.save.season;
    if (!this.isClockRolledBack() && sv.seasonKey && curKey > sv.seasonKey) {
      const prevKey = sv.seasonKey;
      const prevMeta = getSeasonMeta(prevKey);
      const inheritedStars = computeInheritedStars(sv.totalStars);
      if ((sv.matches || 0) > 0 || (sv.peakStars || 0) > 0) {
        sv.pendingSettlement = {
          prevSeasonKey: prevKey,
          prevSeasonName: prevMeta.fullName,
          peakStars: sv.peakStars || sv.totalStars || 0,
          finalStars: sv.totalStars || 0,
          wins: sv.wins || 0,
          matches: sv.matches || 0,
          bestStreak: sv.bestStreak || 0,
          inheritedStars,
          rewardCoins: computeSeasonSettlementCoins(sv.peakStars || sv.totalStars || 0),
        };
        if (!Array.isArray(sv.history)) sv.history = [];
        if (!sv.history.some((h) => h.seasonKey === prevKey)) {
          sv.history.push({
            seasonKey: prevKey,
            seasonName: prevMeta.fullName,
            peakStars: sv.peakStars || sv.totalStars || 0,
            finalStars: sv.totalStars || 0,
            wins: sv.wins || 0,
            matches: sv.matches || 0,
            bestStreak: sv.bestStreak || 0,
          });
          if (sv.history.length > 12) sv.history = sv.history.slice(-12);
        }
      }
      sv.seasonKey = curKey;
      sv.totalStars = inheritedStars;
      sv.peakStars = inheritedStars;
      sv.bravery = 0;
      sv.streak = 0;
      sv.bestStreak = 0;
      sv.wins = 0;
      sv.matches = 0;
      sv.matchIndex = 0;
      sv.promo = null;
      sv.claimedMilestones = [];
      sv.inMatch = false;
      this.persistSave();
    } else if (!sv.seasonKey) {
      sv.seasonKey = curKey;
    }
    if (!this.isClockRolledBack() && (!sv.dailyCoinsDate || today > sv.dailyCoinsDate)) {
      sv.dailyCoinsDate = today;
      sv.dailyCoinsEarned = 0;
    }
    return sv;
  }

  getSeasonState() {
    const sv = this._ensureSeasonState();
    const meta = getSeasonMeta(sv.seasonKey);
    const rank = getRankFromTotalStars(sv.totalStars);
    const peakRank = getRankFromTotalStars(sv.peakStars);
    const claimedSet = new Set(sv.claimedMilestones || []);
    const milestones = SEASON_MILESTONES.map((m) => {
      const reached = (sv.peakStars || 0) >= m.minStars;
      const claimed = claimedSet.has(m.id);
      return {
        ...m,
        reached,
        claimed,
        claimable: reached && !claimed,
      };
    });
    const claimableMilestoneCount = milestones.filter((m) => m.claimable).length;
    const promo = sv.promo
      ? {
          ...sv.promo,
          targetTier: SEASON_TIERS[Math.min(SEASON_TIERS.length - 1, sv.promo.targetTierIdx)] || SEASON_TIERS[2],
        }
      : null;
    const pendingSettlement = sv.pendingSettlement
      ? {
          ...sv.pendingSettlement,
          peakRank: getRankFromTotalStars(sv.pendingSettlement.peakStars),
          finalRank: getRankFromTotalStars(sv.pendingSettlement.finalStars),
          inheritedRank: getRankFromTotalStars(sv.pendingSettlement.inheritedStars),
          winRate:
            sv.pendingSettlement.matches > 0
              ? Math.round((sv.pendingSettlement.wins / sv.pendingSettlement.matches) * 100)
              : 0,
        }
      : null;
    return {
      seasonKey: sv.seasonKey,
      meta,
      daysLeft: getSeasonDaysLeft(this._getNowTs()),
      rank,
      peakRank,
      totalStars: sv.totalStars || 0,
      peakStars: sv.peakStars || 0,
      bravery: sv.bravery || 0,
      braveryCap: rank.braveryCap,
      shieldCards: sv.shieldCards || 0,
      streak: sv.streak || 0,
      bestStreak: sv.bestStreak || 0,
      wins: sv.wins || 0,
      matches: sv.matches || 0,
      winRate: sv.matches > 0 ? Math.round((sv.wins / sv.matches) * 100) : 0,
      promo,
      milestones,
      claimableMilestoneCount,
      dailyCoinsEarned: sv.dailyCoinsEarned || 0,
      dailyCoinsCap: MAX_DAILY_SEASON_COINS,
      pendingSettlement,
      history: (sv.history || []).map((h) => ({
        ...h,
        peakRank: getRankFromTotalStars(h.peakStars),
        winRate: h.matches > 0 ? Math.round((h.wins / h.matches) * 100) : 0,
      })),
    };
  }

  claimSeasonMilestone(milestoneId) {
    const sv = this._ensureSeasonState();
    const m = SEASON_MILESTONES.find((item) => item.id === milestoneId);
    if (!m) return { ok: false, reason: 'invalid' };
    if ((sv.peakStars || 0) < m.minStars) {
      this.ui.onToast?.(`🔒 达到【${m.tierName}】段位后即可领取该赛季奖励`);
      return { ok: false, reason: 'not_reached' };
    }
    if ((sv.claimedMilestones || []).includes(m.id)) {
      return { ok: false, reason: 'already_claimed' };
    }
    sv.claimedMilestones.push(m.id);
    this.save.coins += m.coins;
    sv.shieldCards = Math.min(10, (sv.shieldCards || 0) + m.shieldCards);
    this.analytics.track('season_milestone_claim', { seasonKey: sv.seasonKey, id: m.id, coins: m.coins }, this.save);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`${m.badge} 已领取【${m.tierName}】赛季赏：+${m.coins}♪ · 🛡保星卡×${m.shieldCards}！`, 2600);
    return { ok: true, coins: m.coins, shieldCards: m.shieldCards };
  }

  acknowledgeSeasonSettlement() {
    const sv = this._ensureSeasonState();
    const ps = sv.pendingSettlement;
    if (!ps) return { ok: false, coins: 0 };
    const coins = this.isClockRolledBack() ? 0 : ps.rewardCoins || 0;
    if (coins > 0) this.save.coins += coins;
    sv.pendingSettlement = null;
    this.persistSave();
    this.emitHud();
    const meta = getSeasonMeta(sv.seasonKey);
    const curRank = getRankFromTotalStars(sv.totalStars);
    this.ui.onToast?.(
      coins > 0
        ? `👑 欢迎进入 ${meta.fullName}！已领取 +${coins}♪，新季继承【${curRank.shortLabel}】`
        : `👑 欢迎进入 ${meta.fullName}！新季继承【${curRank.shortLabel}】`,
      2800
    );
    return { ok: true, coins };
  }

  // === 🎫 每日竞技机会（赛季排位 / 限时冲刺 / 试炼塔新轮）+ 幸运奇遇锦囊 + 阶梯回馈 + 紧急保星 ===
  _ensureDailyTickets() {
    const today = this._getTodayKey();
    if (!this.save.dailyTickets || typeof this.save.dailyTickets !== 'object') {
      this.save.dailyTickets = {
        date: today,
        remaining: DAILY_FREE_TICKETS,
        adRefillsUsed: 0,
        streakRefundsUsed: 0,
        emergencyShieldsUsed: 0,
        pendingBuff: '',
        lastBuffId: '',
        claimedLadder: [],
      };
    }
    const dt = this.save.dailyTickets;
    const baseFreeTickets = this._getDailyFreeTicketBase();
    if (!this.isClockRolledBack() && (!dt.date || today > dt.date)) {
      dt.date = today;
      dt.remaining = Math.max(baseFreeTickets, Number(dt.remaining) || 0);
      dt.adRefillsUsed = 0;
      dt.streakRefundsUsed = 0;
      dt.emergencyShieldsUsed = 0;
      dt.claimedLadder = [];
    }
    if (!Array.isArray(dt.claimedLadder)) dt.claimedLadder = [];
    return dt;
  }

  _getDailyFreeTicketBase() {
    const comp = this.save?.companion;
    if (comp && comp.activeId === 'koi_spirit') {
      const st = getCompanionStage(comp.xpById?.koi_spirit || 0);
      if (st.level >= 3) return DAILY_FREE_TICKETS + 1;
    }
    return DAILY_FREE_TICKETS;
  }

  getDailyTicketsState() {
    const dt = this._ensureDailyTickets();
    const pendingBuff = dt.pendingBuff ? getTicketBuffById(dt.pendingBuff) : null;
    return {
      date: dt.date,
      remaining: Math.max(0, Number(dt.remaining) || 0),
      freeBase: this._getDailyFreeTicketBase(),
      adRefillsUsed: dt.adRefillsUsed || 0,
      adRefillsMax: MAX_DAILY_TICKET_AD_REFILLS,
      adRefillsLeft: Math.max(0, MAX_DAILY_TICKET_AD_REFILLS - (dt.adRefillsUsed || 0)),
      streakRefundsUsed: dt.streakRefundsUsed || 0,
      streakRefundsMax: MAX_DAILY_STREAK_TICKET_REFUNDS,
      emergencyShieldsUsed: dt.emergencyShieldsUsed || 0,
      emergencyShieldsMax: MAX_DAILY_EMERGENCY_SHIELDS,
      emergencyShieldsLeft: Math.max(0, MAX_DAILY_EMERGENCY_SHIELDS - (dt.emergencyShieldsUsed || 0)),
      pendingBuff,
      ladder: TICKET_REFILL_LADDER.map((step) => ({
        ...step,
        reached: (dt.adRefillsUsed || 0) >= step.at,
        claimed: (dt.claimedLadder || []).includes(step.at),
      })),
      coinRefillCost: TICKET_COIN_REFILL_COST,
      emergencyShieldCoinCost: EMERGENCY_SHIELD_COIN_COST,
    };
  }

  _consumeCompetitiveTicket(mode, options = {}) {
    const dt = this._ensureDailyTickets();
    if ((dt.remaining || 0) <= 0) {
      const tickets = this.getDailyTicketsState();
      if (!options.silentRefill) {
        if (typeof this.ui.onNeedTicketRefill === 'function') {
          this.ui.onNeedTicketRefill({ mode, tickets });
        } else {
          this.ui.onToast?.('🎫 今日竞技机会已用完，观看激励视频可补充 +2 次并抽幸运增益！', 2600);
        }
      }
      return { ok: false, reason: 'no_tickets', mode, tickets };
    }
    dt.remaining = Math.max(0, dt.remaining - 1);
    this.persistSave();
    this.emitHud();
    return { ok: true, remaining: dt.remaining };
  }

  _popApplicableTicketBuff(mode) {
    const dt = this._ensureDailyTickets();
    if (!dt.pendingBuff) return null;
    const buff = getTicketBuffById(dt.pendingBuff);
    if (!buff) {
      dt.pendingBuff = '';
      return null;
    }
    const modeAllowed =
      mode === 'season'
        ? true
        : mode === 'rush'
          ? buff.id === 'guardian_shield' || buff.id === 'chrono_sand'
          : mode === 'tower'
            ? buff.id === 'guardian_shield'
            : false;
    if (!modeAllowed) return null;
    dt.pendingBuff = '';
    this.persistSave();
    return buff;
  }

  /** 看激励视频 / 音符币补充每日机会（+2 次 + 100% 抽奇遇锦囊 + 阶梯送保星卡） */
  grantTicketRefill(options = {}) {
    const source = options.source || 'ad';
    const dt = this._ensureDailyTickets();
    if ((dt.adRefillsUsed || 0) >= MAX_DAILY_TICKET_AD_REFILLS) {
      this.ui.onToast?.(`🎫 今日补给已达上限（${MAX_DAILY_TICKET_AD_REFILLS}/${MAX_DAILY_TICKET_AD_REFILLS}），明日免费领 ${DAILY_FREE_TICKETS} 次！`, 2600);
      return { ok: false, reason: 'daily_cap', tickets: this.getDailyTicketsState() };
    }
    if (source === 'coins') {
      if ((this.save.coins || 0) < TICKET_COIN_REFILL_COST) {
        this.ui.onToast?.(`♪ 音符币不足（补给需 ${TICKET_COIN_REFILL_COST}♪，当前 ${this.save.coins}♪）`, 2200);
        return { ok: false, reason: 'insufficient_coins', cost: TICKET_COIN_REFILL_COST };
      }
      this.save.coins -= TICKET_COIN_REFILL_COST;
    }

    const sv = this._ensureSeasonState();
    dt.adRefillsUsed = (dt.adRefillsUsed || 0) + 1;
    const seedStr =
      options.seed != null
        ? String(options.seed)
        : `${dt.date}:R${dt.adRefillsUsed}:M${sv.matchIndex || 0}:S${this.sessionId}`;
    const buff = drawLuckyTicketBuff(seedStr, dt.lastBuffId || '');
    dt.lastBuffId = buff.id;

    let ticketsAdded = TICKET_REFILL_GRANT;
    let shieldCardsAdded = 0;
    if (buff.isJackpot) {
      ticketsAdded += 1; // 欧皇大满贯：共 +3 次机会 + 永久保星卡×1
      shieldCardsAdded += 1;
    } else {
      dt.pendingBuff = buff.id;
    }
    dt.remaining = Math.min(30, (dt.remaining || 0) + ticketsAdded);

    const ladderBonuses = [];
    if (!this.isClockRolledBack()) {
      for (const step of TICKET_REFILL_LADDER) {
        if (dt.adRefillsUsed >= step.at && !dt.claimedLadder.includes(step.at)) {
          dt.claimedLadder.push(step.at);
          if (step.shieldCards > 0) shieldCardsAdded += step.shieldCards;
          if (step.coins > 0) this.save.coins += step.coins;
          ladderBonuses.push(step);
        }
      }
    }
    if (shieldCardsAdded > 0) {
      sv.shieldCards = Math.min(10, (sv.shieldCards || 0) + shieldCardsAdded);
    }

    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'refill_tickets', buff: buff.id, ticketsAdded }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'refill_tickets', buff: buff.id, ticketsAdded }, this.save);
    } else if (source === 'coins') {
      this.analytics.track('coin_spend', { scene: 'refill_tickets', cost: TICKET_COIN_REFILL_COST, buff: buff.id }, this.save);
    }

    this.persistSave();
    this.emitHud();

    const ladderNote = ladderBonuses.length > 0 ? ` · 阶梯加赠 ${ladderBonuses.map((x) => x.label).join('+')}` : '';
    this.ui.onToast?.(
      `${buff.icon} 补给成功！+${ticketsAdded}次机会 · 抽中【${buff.name}】${ladderNote}`,
      3000
    );
    return {
      ok: true,
      source,
      ticketsAdded,
      remaining: dt.remaining,
      buff,
      shieldCardsAdded,
      ladderBonuses,
      tickets: this.getDailyTicketsState(),
    };
  }

  /** 📺 排位惜败掉星瞬间 · 紧急保星（每日限 2 次，挽回刚刚掉落的 1★ 或晋级赛败场） */
  redeemSeasonEmergencyShield(options = {}) {
    const last = this._lastSeasonResult;
    if (!last || !last.canEmergencyShield || last.emergencyShieldUsed) {
      return { ok: false, reason: 'unavailable' };
    }
    const dt = this._ensureDailyTickets();
    if ((dt.emergencyShieldsUsed || 0) >= MAX_DAILY_EMERGENCY_SHIELDS) {
      this.ui.onToast?.(`🛡 今日紧急保星已用完（每日限 ${MAX_DAILY_EMERGENCY_SHIELDS} 次）`, 2200);
      return { ok: false, reason: 'daily_cap' };
    }
    const source = options.source || 'ad';
    if (source === 'coins') {
      if ((this.save.coins || 0) < EMERGENCY_SHIELD_COIN_COST) {
        this.ui.onToast?.(`♪ 音符币不足（紧急保星需 ${EMERGENCY_SHIELD_COIN_COST}♪）`, 2200);
        return { ok: false, reason: 'insufficient_coins', cost: EMERGENCY_SHIELD_COIN_COST };
      }
      this.save.coins -= EMERGENCY_SHIELD_COIN_COST;
    }

    const sv = this._ensureSeasonState();
    let restoredPromo = false;
    if (last.starDelta < 0) {
      sv.totalStars = Math.max(0, (sv.totalStars || 0) + Math.abs(last.starDelta));
      if (sv.totalStars > (sv.peakStars || 0)) sv.peakStars = sv.totalStars;
    } else if (last.promoEvent === 'loss' && sv.promo) {
      sv.promo.losses = Math.max(0, (sv.promo.losses || 1) - 1);
      restoredPromo = true;
    } else if (last.promoEvent === 'failed' && last.prevPromoSnapshot) {
      sv.promo = { ...last.prevPromoSnapshot };
      restoredPromo = true;
    }

    dt.emergencyShieldsUsed = (dt.emergencyShieldsUsed || 0) + 1;
    last.emergencyShieldUsed = true;
    last.canEmergencyShield = false;

    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'season_emergency_shield' }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'season_emergency_shield' }, this.save);
    } else if (source === 'coins') {
      this.analytics.track('coin_spend', { scene: 'season_emergency_shield', cost: EMERGENCY_SHIELD_COIN_COST }, this.save);
    }
    this.persistSave();
    this.emitHud();

    const nextRank = getRankFromTotalStars(sv.totalStars);
    this.ui.onToast?.(
      restoredPromo
        ? `🛡 紧急保星成功！晋级赛败场已撤销（${sv.promo.wins}胜${sv.promo.losses}负）`
        : `🛡 紧急保星成功！已挽回赛季星，当前【${nextRank.fullLabel}】`,
      2800
    );
    return {
      ok: true,
      restoredPromo,
      nextRank,
      promoAfter: sv.promo ? { ...sv.promo } : null,
      emergencyShieldsLeft: Math.max(0, MAX_DAILY_EMERGENCY_SHIELDS - dt.emergencyShieldsUsed),
    };
  }

  /** 📺 排位大捷结算 · 双倍勇者积分与音符币（满槽惊喜当场触发额外 +1★！） */
  claimDoubleSeasonReward(options = {}) {
    const last = this._lastSeasonResult;
    if (!last || !last.won || last.doubleClaimed || !last.canDoubleReward) {
      return { ok: false, reason: 'unavailable' };
    }
    const source = options.source || 'ad';
    const sv = this._ensureSeasonState();
    const extraCoins = Math.max(0, Number(last.coinsEarned) || 0);
    const extraBravery = Math.max(0, Number(last.braveryDelta) || 0);
    if (extraCoins > 0) this.save.coins += extraCoins;
    sv.bravery = (sv.bravery || 0) + extraBravery;

    let bonusStarTriggered = false;
    let enteredPromo = false;
    const curRank = getRankFromTotalStars(sv.totalStars);
    if (!sv.promo && sv.bravery >= curRank.braveryCap) {
      sv.bravery -= curRank.braveryCap;
      if (curRank.atMajorPromotionEdge) {
        sv.promo = { targetTierIdx: curRank.tierIdx + 1, wins: 0, losses: 0 };
        enteredPromo = true;
      } else {
        sv.totalStars += 1;
        if (sv.totalStars > (sv.peakStars || 0)) sv.peakStars = sv.totalStars;
        bonusStarTriggered = true;
      }
      if ((sv.peakStars || 0) >= 18) this._unlockAchievement('season_gold');
      if ((sv.peakStars || 0) >= 100) this._unlockAchievement('season_king');
    }

    last.doubleClaimed = true;
    last.canDoubleReward = false;

    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'season_double_reward', extraCoins, extraBravery, bonusStarTriggered }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'season_double_reward', extraCoins, extraBravery, bonusStarTriggered }, this.save);
    }
    this.persistSave();
    this.emitHud();

    const nextRank = getRankFromTotalStars(sv.totalStars);
    this.ui.onToast?.(
      bonusStarTriggered
        ? `🔥 双倍暴击！+${extraBravery}勇者满槽额外 +1★（${nextRank.shortLabel}）+${extraCoins}♪！`
        : enteredPromo
          ? `⚔ 双倍勇者满槽！直接触发晋级赛 +${extraCoins}♪！`
          : `✨ 双倍领奖成功！再获 +${extraBravery} 勇者积分 · +${extraCoins}♪！`,
      2800
    );
    return {
      ok: true,
      extraCoins,
      extraBravery,
      bonusStarTriggered,
      enteredPromo,
      braveryAfter: sv.bravery,
      braveryCap: nextRank.braveryCap,
      nextRank,
      promoAfter: sv.promo ? { ...sv.promo } : null,
    };
  }

  startSeasonMatch(options = {}) {
    if (!options.force && !this.getUnlockState().modes.season) {
      this.ui.onToast?.(`🔒 赛季排位：主线通关第 ${JOURNEY_UNLOCKS.season} 关即可开启！`, 2200);
      return false;
    }
    if (!options.skipTicket) {
      const tkRes = this._consumeCompetitiveTicket('season', options);
      if (!tkRes.ok) return false;
    }
    const sv = this._ensureSeasonState();
    const rank = getRankFromTotalStars(sv.totalStars);
    return this.startLevel(
      'season',
      {
        seasonKey: sv.seasonKey,
        tierIdx: rank.tierIdx,
        matchIdx: sv.matchIndex || 0,
      },
      options
    );
  }

  _settleSeasonResult(won, cause = 'victory', options = {}) {
    const s = this.state;
    const sm = s && s.seasonMatch;
    if (!sm || sm.settled) return null;
    sm.settled = true;

    const sv = this._ensureSeasonState();
    const prevPromoSnapshot = sv.promo ? { ...sv.promo } : null;
    sv.inMatch = false;
    const totalArrows = Math.max(1, s.arrows.length);
    const clearedArrows = Math.max(0, totalArrows - this.getActiveArrows().length);
    const progressRatio = won ? 1 : Math.min(0.99, clearedArrows / totalArrows);
    const leadSec = won ? Math.max(0, Number((sm.ghost.finishSec - s.elapsedSec).toFixed(1))) : 0;

    // 🎲 应用本局激活的奇遇锦囊 + 🎭 每月赛季专属词缀结算加成
    const activeBuff = s.activeTicketBuff || null;
    const activeMut = s.spec?.seasonMutator || getSeasonMeta(sm.seasonKey || sv.seasonKey).mutator || null;
    let buffBraveryBonus = 0;
    if (won && activeBuff && activeBuff.id === 'bravery_burst') {
      sv.bravery = (sv.bravery || 0) + 50;
      buffBraveryBonus += 50;
    }
    // 🐟 锦鲤音灵 Lv2+ 被动：排位胜局额外 +10 勇者积分
    if (won && this.save.companion?.activeId === 'koi_spirit') {
      const kSt = getCompanionStage(this.save.companion.xpById?.koi_spirit || 0);
      if (kSt.level >= 2) {
        sv.bravery = (sv.bravery || 0) + 10;
        buffBraveryBonus += 10;
      }
    }
    if (won && activeMut) {
      if (activeMut.id === 'combo_bravery' && (s.maxCombo || 0) >= 5) {
        sv.bravery = (sv.bravery || 0) + 25;
        buffBraveryBonus += 25;
      } else if (activeMut.id === 'par_bravery' && s.moves > 0 && s.moves <= s.parMoves) {
        sv.bravery = (sv.bravery || 0) + 35;
        buffBraveryBonus += 35;
      } else if (activeMut.id === 'brilliant_boost' && sm.brilliantTriggered) {
        sv.bravery = (sv.bravery || 0) + 15;
        buffBraveryBonus += 15;
      } else if (activeMut.id === 'festival_all') {
        sv.bravery = (sv.bravery || 0) + 20;
        buffBraveryBonus += 20;
      }
    }

    const { nextState, summary } = settleSeasonMatch(sv, {
      won: Boolean(won),
      abandoned: cause === 'abandoned',
      lives: s.lives,
      moves: s.moves,
      parMoves: s.parMoves,
      leadSec,
      maxCombo: s.maxCombo,
      progressRatio,
    });
    Object.assign(sv, nextState);
    if (buffBraveryBonus > 0) {
      summary.braveryDelta += buffBraveryBonus;
    }

    let coinsEarned = 0;
    let buffCoinsBonus = 0;
    if (won && !this.isClockRolledBack()) {
      const rawCoins = summary.prevRank.winCoins || 10;
      const remainCap = Math.max(0, MAX_DAILY_SEASON_COINS - (sv.dailyCoinsEarned || 0));
      coinsEarned = Math.min(rawCoins, remainCap);
      sv.dailyCoinsEarned = (sv.dailyCoinsEarned || 0) + coinsEarned;
      if (activeBuff && activeBuff.id === 'double_bounty') {
        buffCoinsBonus = coinsEarned + 15;
        coinsEarned += buffCoinsBonus;
      }
      if (activeMut && activeMut.id === 'golden_bounty') {
        coinsEarned += 5;
      } else if (activeMut && activeMut.id === 'festival_all') {
        coinsEarned += 4;
      }
      this.save.coins += coinsEarned;
    }

    // 🔥 连胜续杯：排位 2 连胜起，获胜自动返还 +1 次今日竞技机会（每日上限 3 次）
    let streakTicketRefunded = false;
    const dt = this._ensureDailyTickets();
    if (
      won &&
      !this.isClockRolledBack() &&
      sv.streak >= 2 &&
      (dt.streakRefundsUsed || 0) < MAX_DAILY_STREAK_TICKET_REFUNDS
    ) {
      dt.remaining = Math.min(30, (dt.remaining || 0) + 1);
      dt.streakRefundsUsed = (dt.streakRefundsUsed || 0) + 1;
      streakTicketRefunded = true;
    }

    const canEmergencyShield =
      !won &&
      cause !== 'abandoned' &&
      (summary.starDelta < 0 || summary.promoEvent === 'loss' || summary.promoEvent === 'failed') &&
      (dt.emergencyShieldsUsed || 0) < MAX_DAILY_EMERGENCY_SHIELDS;
    const canDoubleReward = Boolean(won && (summary.braveryDelta > 0 || coinsEarned > 0));

    this._lastSeasonResult = {
      won: Boolean(won),
      cause,
      starDelta: summary.starDelta,
      promoEvent: summary.promoEvent,
      prevPromoSnapshot,
      braveryDelta: summary.braveryDelta,
      coinsEarned,
      canEmergencyShield,
      emergencyShieldUsed: false,
      canDoubleReward,
      doubleClaimed: false,
    };

    if (won) {
      this.save.stats.totalLevelsCleared++;
      this._recordDailyQuest('clears', 1, 'sum');
      this.addCompanionXp(10, true);
    }
    if ((sv.peakStars || 0) >= 18) this._unlockAchievement('season_gold');
    if ((sv.peakStars || 0) >= 100) this._unlockAchievement('season_king');

    this.analytics.track(
      'season_match',
      {
        seasonKey: sv.seasonKey,
        won: Boolean(won),
        cause,
        tierIdx: summary.nextRank.tierIdx,
        totalStars: sv.totalStars,
        starDelta: summary.starDelta,
        braveryDelta: summary.braveryDelta,
        elapsedSec: Number((s.elapsedSec || 0).toFixed(1)),
        streakTicketRefunded,
        activeBuff: activeBuff ? activeBuff.id : '',
      },
      this.save
    );
    this.persistSave();
    this.emitHud();

    if (streakTicketRefunded && !options.silent) {
      this.ui.onToast?.(`🔥 ${sv.streak}连胜乘胜追击！返还 +1 次今日机会！`, 2600);
    }

    // 异步预热下一局排位棋盘
    this._schedule(
      () => prewarmLevel('season', { seasonKey: sv.seasonKey, tierIdx: summary.nextRank.tierIdx, matchIdx: sv.matchIndex }),
      140
    );

    const payload = {
      mode: 'season',
      won: Boolean(won),
      cause,
      seasonKey: sv.seasonKey,
      seasonMeta: getSeasonMeta(sv.seasonKey),
      rival: {
        name: sm.ghost.name,
        badge: sm.ghost.badge,
        rankLabel: sm.ghost.rankLabel,
        finishSec: sm.ghost.finishSec,
        progress: Math.round((sm.rivalProgress || 0) * 100),
      },
      leadSec,
      moves: s.moves,
      parMoves: s.parMoves,
      lives: s.lives,
      elapsedSec: Number((s.elapsedSec || 0).toFixed(1)),
      maxCombo: Math.max(1, s.maxCombo || 1),
      coinsEarned,
      buffUsed: activeBuff,
      buffBraveryBonus,
      buffCoinsBonus,
      streakTicketRefunded,
      canEmergencyShield,
      emergencyShieldsLeft: Math.max(0, MAX_DAILY_EMERGENCY_SHIELDS - (dt.emergencyShieldsUsed || 0)),
      emergencyShieldCoinCost: EMERGENCY_SHIELD_COIN_COST,
      canDoubleReward,
      ticketsRemaining: dt.remaining,
      ...summary,
      spec: s.spec,
      fingerprint: s.fingerprint,
      songName: this.melody.getCurrentSong().name,
      initialBoard: s.initialBoard,
    };

    if (!options.silent) {
      this._schedule(() => {
        if (typeof this.ui.onSeasonMatchEnd === 'function') {
          this.ui.onSeasonMatchEnd(payload);
        } else if (won) {
          this.ui.onVictory?.({
            ...payload,
            stars: s.lives >= 3 ? 3 : s.lives === 2 ? 2 : 1,
            starHint: `⚔ 击败 ${sm.ghost.name} · ${summary.nextRank.fullLabel}`,
            nextLabel: '⚔ 再来一局排位 →',
          });
        } else {
          this.ui.onGameOver?.({
            ...payload,
            canRevive: false,
          });
        }
      }, won ? 420 : 320);
    }
    return payload;
  }

  startTowerRun(options = {}) {
    const t = this._ensureTowerDailyCap();
    const curWeek = this._getWeekKey();
    const candidate = options.resume ? t.activeRun : null;
    let run = candidate && !candidate.failed && (Number(candidate.lives) || 0) > 0 ? candidate : null;
    if (!run) {
      if (!options.skipTicket) {
        const tkRes = this._consumeCompetitiveTicket('tower', options);
        if (!tkRes.ok) return false;
      }
      run = {
        weekKey: curWeek,
        floor: 1,
        lives: TOWER_MAX_LIVES,
        failed: false,
        shieldReady: false,
        shieldFloorsSince: 0,
        score: 0,
        blessings: [],
        rerollsLeft: TOWER_MAX_REROLLS_PER_RUN,
        rerollCount: 0,
        pendingChoices: null,
      };
      t.activeRun = run;
      this.persistSave();
    }
    const started = this.startLevel(
      'tower',
      { weekKey: run.weekKey, floor: run.floor },
      { skipAbandon: Boolean(options.skipAbandon) }
    );
    // 若该层上次已完成但尚未选祝福，立即恢复祝福三选一弹窗（附完整 initialBoard 与关卡元数据供晒塔海报绘制）
    if (started && run.pendingChoices && run.pendingChoices.length > 0) {
      this.state.status = 'victory';
      this.state.victorySettled = true;
      const choiceObjs = run.pendingChoices
        .map((id) => {
          const obj = getBlessingById(id);
          if (!obj) return null;
          const syn = getPotentialSynergyForChoice(id, run.blessings);
          return syn ? { ...obj, awakensSynergy: syn } : obj;
        })
        .filter(Boolean);
      this.ui.onTowerBlessingChoice?.({
        isTowerFloorClear: true,
        isBoss: run.floor % TOWER_BOSS_INTERVAL === 0,
        healedBoss: false,
        floor: run.floor,
        nextFloor: run.floor + 1,
        weekKey: run.weekKey,
        lives: run.lives,
        shieldReady: Boolean(run.shieldReady),
        floorScore: 0,
        score: run.score,
        coinsEarned: 0,
        rerollsLeft: run.rerollsLeft,
        rerollCost: TOWER_REROLL_COST,
        choices: choiceObjs,
        buildTitle: getTowerBuildTitle(run.blessings),
        blessings: run.blessings.map((id) => getBlessingById(id)).filter(Boolean),
        synergies: getActiveTowerSynergies(run.blessings),
        moves: this.state.moves,
        parMoves: this.state.parMoves,
        elapsedSec: 0,
        maxCombo: 1,
        spec: this.state.spec,
        mode: 'tower',
        fingerprint: this.state.fingerprint,
        songName: this.melody.getCurrentSong().name,
        initialBoard: this.state.initialBoard,
      });
    }
    return started;
  }

  chooseTowerBlessing(blessingId) {
    const t = this._ensureTowerDailyCap();
    const run = t.activeRun;
    if (!run || !Array.isArray(run.pendingChoices) || !run.pendingChoices.includes(blessingId)) {
      return { ok: false, reason: 'invalid_choice' };
    }
    if (!run.blessings.includes(blessingId)) {
      run.blessings.push(blessingId);
    }
    if (blessingId === 'aegis_shield') {
      run.shieldReady = true;
      run.shieldFloorsSince = 0;
    }
    run.floor = Math.min(99, run.floor + 1);
    run.pendingChoices = null;
    this.persistSave();

    const bObj = getBlessingById(blessingId);
    if (bObj) {
      this.ui.onToast?.(`${bObj.icon} 已获得祝福【${bObj.name}】！进入 F${run.floor}`, 2000);
    }
    this.startLevel('tower', { weekKey: run.weekKey, floor: run.floor }, { skipAbandon: true });
    return { ok: true, floor: run.floor, blessings: run.blessings.slice() };
  }

  rerollTowerBlessings() {
    const t = this._ensureTowerDailyCap();
    const run = t.activeRun;
    if (!run || !Array.isArray(run.pendingChoices) || run.pendingChoices.length === 0) {
      return { ok: false, reason: 'no_pending_choices' };
    }
    if ((run.rerollsLeft || 0) <= 0) {
      this.ui.onToast?.('本轮重掷次数已用完（每轮限 2 次）');
      return { ok: false, reason: 'no_rerolls' };
    }
    if (this.save.coins < TOWER_REROLL_COST) {
      this.ui.onToast?.(`♪ 音符币不足（重掷需 ${TOWER_REROLL_COST} 音符币）`);
      return { ok: false, reason: 'insufficient_coins', cost: TOWER_REROLL_COST };
    }
    this.save.coins -= TOWER_REROLL_COST;
    run.rerollsLeft -= 1;
    run.rerollCount = (run.rerollCount || 0) + 1;
    run.pendingChoices = drawTowerBlessingChoices(run.weekKey, run.floor, run.rerollCount, run.blessings);
    this.analytics.track('coin_spend', { scene: 'tower_reroll', cost: TOWER_REROLL_COST, floor: run.floor }, this.save);
    this.persistSave();
    this.emitHud();
    return {
      ok: true,
      rerollsLeft: run.rerollsLeft,
      coins: this.save.coins,
      synergies: getActiveTowerSynergies(run.blessings),
      choices: run.pendingChoices
        .map((id) => {
          const obj = getBlessingById(id);
          if (!obj) return null;
          const syn = getPotentialSynergyForChoice(id, run.blessings);
          return syn ? { ...obj, awakensSynergy: syn } : obj;
        })
        .filter(Boolean),
    };
  }

  abandonTowerRun() {
    const t = this._ensureTowerDailyCap();
    t.activeRun = null;
    this.persistSave();
    this.emitHud();
  }

  _resolveAtRiskWinStreak() {
    if (this.save.winStreak?.atRisk) {
      this.save.winStreak.current = 0;
      this.save.winStreak.atRisk = false;
      this.persistSave();
    }
  }

  _refreshOnboardingGuide() {
    const s = this.state;
    if (!s || s.status !== 'playing' || s.isShareChallenge || this.mode !== 'classic') {
      if (s) s.onboardingGuide = null;
      return;
    }
    const cleared = this.getClearedCampaignCount();
    const active = this.getActiveArrows();
    if (this.levelIdx === 0 && cleared === 0 && s.moves === 0) {
      const target = getOptimalHint(active, s.width, s.height, 'free_blue');
      s.onboardingGuide = target ? { kind: 'tap', arrowId: target.id } : null;
    } else if (this.levelIdx === 1 && !s.onboardingStrumDone && (this.save.stats?.maxStrumEver || 0) < 1) {
      const free = getFreeArrows(active, s.width, s.height);
      const target = free.find((a) => a.kind !== 'blue') || free[0] || null;
      s.onboardingGuide = target ? { kind: 'strum', arrowId: target.id } : null;
    } else {
      s.onboardingGuide = null;
    }
  }

  _refreshDailyHints() {
    const today = this._getTodayKey();
    if (this.isClockRolledBack()) {
      return this.save.dailyHints ? Math.max(0, Number(this.save.dailyHints.remaining) || 0) : 0;
    }
    this._touchClockGuard();
    if (!this.save.dailyHints || !this.save.dailyHints.date) {
      this.save.dailyHints = { date: today, remaining: FREE_DAILY_HINTS };
    } else if (today > this.save.dailyHints.date) {
      this.save.dailyHints = { date: today, remaining: FREE_DAILY_HINTS };
    }
    return this.save.dailyHints.remaining;
  }

  getRemainingHints() {
    return this._refreshDailyHints();
  }

  isSongUnlocked(songId) {
    if (!VALID_SONG_IDS.has(songId)) return false;
    if (this.save.unlockedSongs?.includes(songId)) return true;
    const rule = SONG_UNLOCK_RULES[songId];
    if (!rule || (rule.stars === 0 && rule.coins === 0)) return true;
    if (this.getTotalStars() >= rule.stars) {
      if (!this.save.unlockedSongs.includes(songId)) this.save.unlockedSongs.push(songId);
      return true;
    }
    return false;
  }

  unlockSong(songId) {
    if (this.isSongUnlocked(songId)) return { ok: true, already: true };
    const rule = SONG_UNLOCK_RULES[songId];
    const cost = rule ? rule.coins : 40;
    if (this.save.coins < cost) {
      this.ui.onToast?.(`🎵 音符币不足（需 ${cost}，当前 ${this.save.coins}），闯关即可快速积攒！`);
      return { ok: false, reason: 'insufficient_coins', cost };
    }
    this.save.coins -= cost;
    this.save.unlockedSongs.push(songId);
    this.analytics.track('unlock_item', { kind: 'song', id: songId, cost }, this.save);
    this.persistSave();
    this.emitHud();
    const song = SONGS.find((s) => s.id === songId);
    this.ui.onToast?.(`💿 已珍藏曲目《${song?.shortName || songId}》！`, 2200);
    return { ok: true };
  }

  isTimbreUnlocked(timbreId) {
    if (this.save.unlockedTimbres?.includes(timbreId)) return true;
    const item = TIMBRE_CATALOG.find((t) => t.id === timbreId);
    return !item || item.coins === 0;
  }

  unlockTimbre(timbreId) {
    if (this.isTimbreUnlocked(timbreId)) return { ok: true, already: true };
    const item = TIMBRE_CATALOG.find((t) => t.id === timbreId);
    const cost = item ? item.coins : 35;
    if (this.save.coins < cost) {
      this.ui.onToast?.(`🎵 音符币不足（需 ${cost}），闯关与签到可获赠音符币！`);
      return { ok: false, reason: 'insufficient_coins', cost };
    }
    this.save.coins -= cost;
    this.save.unlockedTimbres.push(timbreId);
    this.analytics.track('unlock_item', { kind: 'timbre', id: timbreId, cost }, this.save);
    this.persistSave();
    this.selectTimbre(timbreId);
    this.ui.onToast?.(`🎹 已解锁并装备乐器【${item?.name || timbreId}】！`, 2200);
    return { ok: true };
  }

  selectTimbre(timbreId) {
    if (!this.isTimbreUnlocked(timbreId)) return false;
    this.save.settings.timbreOverride = timbreId || 'auto';
    this.melody.setTimbreOverride(this.save.settings.timbreOverride);
    this.persistSave();
    this.emitHud();
    return true;
  }

  isThemeUnlocked(themeId) {
    if (this.save.unlockedThemes?.includes(themeId)) return true;
    if ((THEME_UNLOCK_COSTS[themeId] || 0) === 0) return true;
    const milestone = THEME_MILESTONE_LEVELS[themeId];
    if (milestone && this.getMaxCampaignFrontier() >= milestone) {
      if (!this.save.unlockedThemes.includes(themeId)) this.save.unlockedThemes.push(themeId);
      return true;
    }
    const peakStars = Math.max(Number(this.save.season?.peakStars) || 0, Number(this.save.season?.totalStars) || 0);
    const pavGrace = getPavilionSummary(this.save.pavilion?.owned || []).grace;
    if (themeId === 'celadon' && (peakStars >= 18 || pavGrace >= 80)) {
      if (!this.save.unlockedThemes.includes(themeId)) this.save.unlockedThemes.push(themeId);
      return true;
    }
    if (themeId === 'crimson_gold' && (peakStars >= 100 || pavGrace >= 160)) {
      if (!this.save.unlockedThemes.includes(themeId)) this.save.unlockedThemes.push(themeId);
      return true;
    }
    return false;
  }

  // === 🐾 伴奏小音灵养成与 🏯 清音雅阁收藏 ===
  _ensureCompanionSave() {
    const today = this._getTodayKey();
    if (!this.save.companion || typeof this.save.companion !== 'object') {
      this.save.companion = {
        activeId: 'celadon_cat',
        unlocked: ['celadon_cat'],
        xpById: { celadon_cat: 0 },
        feedDate: today,
        feedsToday: 0,
        guardUsedDate: '',
      };
    }
    const c = this.save.companion;
    if (!Array.isArray(c.unlocked) || !c.unlocked.includes('celadon_cat')) {
      c.unlocked = Array.from(new Set(['celadon_cat', ...(Array.isArray(c.unlocked) ? c.unlocked : [])]));
    }
    if (!c.xpById || typeof c.xpById !== 'object') c.xpById = { celadon_cat: 0 };
    if (!this.isClockRolledBack() && (!c.feedDate || today > c.feedDate)) {
      c.feedDate = today;
      c.feedsToday = 0;
    }
    return c;
  }

  isCompanionUnlocked(id) {
    const c = this._ensureCompanionSave();
    if (c.unlocked.includes(id)) return true;
    const def = getCompanionById(id);
    if (!def || def.cost === 0) return true;
    const peakStars = Math.max(Number(this.save.season?.peakStars) || 0, Number(this.save.season?.totalStars) || 0);
    const bestFloor = Number(this.save.tower?.bestFloor) || 0;
    if (def.seasonMinStars && peakStars >= def.seasonMinStars) {
      c.unlocked.push(id);
      return true;
    }
    if (def.towerMinFloor && bestFloor >= def.towerMinFloor) {
      c.unlocked.push(id);
      return true;
    }
    return false;
  }

  getCompanionState() {
    const c = this._ensureCompanionSave();
    const list = COMPANION_CATALOG.map((def) => {
      const unlocked = this.isCompanionUnlocked(def.id);
      const stage = getCompanionStage(c.xpById[def.id] || 0);
      return {
        ...def,
        unlocked,
        active: c.activeId === def.id,
        stage,
      };
    });
    const active = list.find((x) => x.id === c.activeId) || list[0];
    return {
      active,
      activeId: active.id,
      list,
      feedsToday: c.feedsToday || 0,
      feedsMax: MAX_DAILY_COMPANION_FEEDS,
      feedsLeft: Math.max(0, MAX_DAILY_COMPANION_FEEDS - (c.feedsToday || 0)),
      feedCoinCost: COMPANION_FEED_COIN_COST,
      feedXpCoins: COMPANION_FEED_XP_COINS,
      feedXpAd: COMPANION_FEED_XP_AD,
      guardAvailableToday:
        active.id === 'celadon_cat' && active.stage.level >= 2 && c.guardUsedDate !== this._getTodayKey(),
    };
  }

  unlockCompanion(id) {
    if (!VALID_COMPANION_IDS.has(id)) return { ok: false, reason: 'invalid' };
    if (this.isCompanionUnlocked(id)) {
      this.selectCompanion(id);
      return { ok: true, already: true };
    }
    const def = getCompanionById(id);
    const cost = def.cost || 120;
    if (this.save.coins < cost) {
      this.ui.onToast?.(`♪ 音符币不足（领养${def.name}需 ${cost}♪，或达成赛季/试炼塔条件免费领）`, 2400);
      return { ok: false, reason: 'insufficient_coins', cost };
    }
    const c = this._ensureCompanionSave();
    this.save.coins -= cost;
    c.unlocked.push(id);
    c.activeId = id;
    this.analytics.track('unlock_item', { kind: 'companion', id, cost }, this.save);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`${def.icon} 已结缘伴奏音灵【${def.name}】！`, 2400);
    return { ok: true };
  }

  selectCompanion(id) {
    if (!this.isCompanionUnlocked(id)) return false;
    const c = this._ensureCompanionSave();
    c.activeId = id;
    const def = getCompanionById(id);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`${def.icon} 已切换伴奏音灵【${def.name}】`, 1800);
    return true;
  }

  addCompanionXp(delta, silent = true, idOverride = null) {
    const gain = Math.max(0, Math.floor(Number(delta) || 0));
    if (gain <= 0) return { ok: false, leveledUp: false };
    const c = this._ensureCompanionSave();
    const targetId = idOverride && c.unlocked.includes(idOverride) ? idOverride : c.activeId || 'celadon_cat';
    const prevStage = getCompanionStage(c.xpById[targetId] || 0);
    c.xpById[targetId] = Math.min(99999, (c.xpById[targetId] || 0) + gain);
    const nextStage = getCompanionStage(c.xpById[targetId]);
    const leveledUp = nextStage.level > prevStage.level;
    if (nextStage.level >= 3) this._unlockAchievement('companion_lv3');
    this.persistSave();
    if (leveledUp && !silent) {
      const def = getCompanionById(targetId);
      this.ui.onToast?.(`${def.icon} ${def.name}晋阶至【Lv.${nextStage.level} ${nextStage.name}】！`, 2600);
    }
    return { ok: true, leveledUp, prevStage, nextStage, xp: c.xpById[targetId] };
  }

  feedCompanion(options = {}) {
    if (this.isClockRolledBack()) {
      this.ui.onToast?.('⏰ 检测到系统时间异常回退，暂不可喂养音灵');
      return { ok: false, reason: 'clock_rollback' };
    }
    const c = this._ensureCompanionSave();
    if ((c.feedsToday || 0) >= MAX_DAILY_COMPANION_FEEDS) {
      this.ui.onToast?.(`🐾 今日喂养已达上限（${MAX_DAILY_COMPANION_FEEDS}/${MAX_DAILY_COMPANION_FEEDS}次），明天再来吧！`, 2200);
      return { ok: false, reason: 'daily_cap' };
    }
    const source = options.source || 'coins';
    let xpGain = COMPANION_FEED_XP_COINS;
    if (source === 'coins') {
      if (this.save.coins < COMPANION_FEED_COIN_COST) {
        this.ui.onToast?.(`♪ 音符币不足（喂养需 ${COMPANION_FEED_COIN_COST}♪，当前 ${this.save.coins}♪）`, 2200);
        return { ok: false, reason: 'insufficient_coins', cost: COMPANION_FEED_COIN_COST };
      }
      this.save.coins -= COMPANION_FEED_COIN_COST;
      this.analytics.track('coin_spend', { scene: 'feed_companion', cost: COMPANION_FEED_COIN_COST }, this.save);
    } else if (source === 'ad' || source === 'fallback') {
      xpGain = COMPANION_FEED_XP_AD;
      this.analytics.track(source === 'ad' ? 'ad_reward' : 'ad_fallback', { scene: 'feed_companion', xpGain }, this.save);
    }
    c.feedsToday = (c.feedsToday || 0) + 1;
    const res = this.addCompanionXp(xpGain, false, options.id || c.activeId);
    this.audio.playHint?.();
    this.haptic.light?.();
    this.emitHud();
    if (!res.leveledUp) {
      const def = getCompanionById(options.id || c.activeId);
      this.ui.onToast?.(`${def.icon} 喂养${def.name}成功！灵气 +${xpGain}（Lv.${res.nextStage.level} ${res.nextStage.name}）`, 2200);
    }
    return { ok: true, xpGain, ...res, feedsLeft: Math.max(0, MAX_DAILY_COMPANION_FEEDS - c.feedsToday) };
  }

  _ensurePavilionSave() {
    if (!this.save.pavilion || typeof this.save.pavilion !== 'object') {
      this.save.pavilion = { owned: [] };
    }
    if (!Array.isArray(this.save.pavilion.owned)) this.save.pavilion.owned = [];
    return this.save.pavilion;
  }

  isPavilionItemFreeClaimable(id) {
    const item = getPavilionItemById(id);
    if (!item) return false;
    const peakStars = Math.max(Number(this.save.season?.peakStars) || 0, Number(this.save.season?.totalStars) || 0);
    const bestFloor = Number(this.save.tower?.bestFloor) || 0;
    if (item.seasonMinStars && peakStars >= item.seasonMinStars) return true;
    if (item.towerMinFloor && bestFloor >= item.towerMinFloor) return true;
    return false;
  }

  getPavilionState() {
    const pav = this._ensurePavilionSave();
    const ownedSet = new Set(pav.owned);
    const items = PAVILION_ITEMS.map((it) => ({
      ...it,
      owned: ownedSet.has(it.id),
      freeClaimable: !ownedSet.has(it.id) && this.isPavilionItemFreeClaimable(it.id),
    }));
    const summary = getPavilionSummary(pav.owned);
    return { summary, items };
  }

  playPavilionChime(id) {
    const item = getPavilionItemById(id);
    if (!item) return false;
    if (typeof this.audio.playEchoNote === 'function') {
      this.audio.playEchoNote(item.freqHz, 'chime', 0, 0.9);
    } else {
      this.audio.playChimeWave?.() || this.audio.playHint?.();
    }
    this.haptic.light?.();
    this.ui.onToast?.(`${item.icon} ${item.name} · 奏响 ${item.noteName}`, 1600);
    return true;
  }

  unlockPavilionItem(id) {
    const item = getPavilionItemById(id);
    if (!item) return { ok: false, reason: 'invalid' };
    const pav = this._ensurePavilionSave();
    if (pav.owned.includes(id)) {
      this.playPavilionChime(id);
      return { ok: true, already: true };
    }
    const free = this.isPavilionItemFreeClaimable(id);
    if (!free) {
      if (this.save.coins < item.cost) {
        this.ui.onToast?.(`♪ 音符币不足（收藏${item.name}需 ${item.cost}♪）`, 2200);
        return { ok: false, reason: 'insufficient_coins', cost: item.cost };
      }
      this.save.coins -= item.cost;
      this.analytics.track('unlock_item', { kind: 'pavilion', id, cost: item.cost }, this.save);
    }
    pav.owned.push(id);
    if (pav.owned.length >= 4) this._unlockAchievement('pavilion_4');
    this.isThemeUnlocked('celadon');
    this.isThemeUnlocked('crimson_gold');
    this.persistSave();
    this.playPavilionChime(id);
    this.emitHud();
    this.ui.onToast?.(
      free
        ? `🏯 免费收录荣誉摆件【${item.icon}${item.name}】！雅致 +${item.grace}`
        : `🏯 已添置雅阁摆件【${item.icon}${item.name}】！雅致 +${item.grace}`,
      2400
    );
    return { ok: true, free, item };
  }

  /** 🎶 真实演奏箭阵贺卡：将本局通关曲目与箭阵一键封装为可分享的音乐礼盒规格 */
  buildRecitalGiftSpec(victoryData = null) {
    const s = this.state;
    const song = this.melody.getCurrentSong();
    const songId = (victoryData && victoryData.recital && victoryData.recital.songId) || song.id || 'canon';
    const shapeId = (s && s.spec && s.spec.shapeId) || 'heart';
    const maxCombo = (victoryData && victoryData.maxCombo) || (s && s.maxCombo) || 1;
    const moves = (victoryData && victoryData.moves) || (s && s.moves) || 5;
    const notesCount = (victoryData && victoryData.recital && victoryData.recital.notes && victoryData.recital.notes.length) || moves;
    const giftMsgId = maxCombo >= 6 ? 6 : moves <= ((s && s.parMoves) || 8) ? 7 : 1;
    const seed = Math.max(1000, ((s && s.spec && s.spec.seed) || 2026) % 99000);
    return {
      customSpec: {
        shapeId,
        difficulty: 3.2,
        objective: 'free_blue',
        twistPreset: 'none',
        seed,
        giftSongId: songId,
        giftMsgId,
      },
      songId,
      songName: song.name,
      notesCount,
      maxCombo,
      moves,
    };
  }

  unlockTheme(themeId) {
    if (this.isThemeUnlocked(themeId)) return { ok: true, already: true };
    const cost = THEME_UNLOCK_COSTS[themeId] || 60;
    if (this.save.coins < cost) {
      this.ui.onToast?.(`🎵 音符币不足（需 ${cost}），闯关即可快速攒满！`);
      return { ok: false, reason: 'insufficient_coins', cost };
    }
    this.save.coins -= cost;
    this.save.unlockedThemes.push(themeId);
    this.analytics.track('unlock_item', { kind: 'theme', id: themeId, cost }, this.save);
    this.setTheme(themeId);
    this.ui.onToast?.(`🎨 已解锁并切换画纸【${THEMES[themeId]?.name || themeId}】！`, 2200);
    return { ok: true };
  }

  isSkinUnlocked(skinId) {
    if (this.save.unlockedSkins?.includes(skinId)) return true;
    const item = ARROW_SKIN_CATALOG.find((s) => s.id === skinId);
    if (!item || item.coins === 0) return true;
    if (item.milestoneLevel > 0 && this.getMaxCampaignFrontier() >= item.milestoneLevel) {
      if (!this.save.unlockedSkins.includes(skinId)) this.save.unlockedSkins.push(skinId);
      return true;
    }
    return false;
  }

  unlockSkin(skinId) {
    if (this.isSkinUnlocked(skinId)) return { ok: true, already: true };
    const item = ARROW_SKIN_CATALOG.find((s) => s.id === skinId);
    const cost = item ? item.coins : 120;
    if (this.save.coins < cost) {
      this.ui.onToast?.(`🎵 音符币不足（需 ${cost}），闯关或达成章节里程碑即可解锁！`);
      return { ok: false, reason: 'insufficient_coins', cost };
    }
    this.save.coins -= cost;
    this.save.unlockedSkins.push(skinId);
    this.analytics.track('unlock_item', { kind: 'skin', id: skinId, cost }, this.save);
    this.selectSkin(skinId);
    this.ui.onToast?.(`✦ 已解锁并装备箭头外观【${item?.name || skinId}】！`, 2200);
    return { ok: true };
  }

  selectSkin(skinId) {
    if (!ARROW_SKINS[skinId] || !this.isSkinUnlocked(skinId)) return false;
    this.save.arrowSkin = skinId;
    this.renderer.setArrowSkin?.(skinId);
    this.persistSave();
    this.emitHud();
    return true;
  }

  /** 每日签到领音符币（7 天循环递增 + 防系统时间回退） */
  canClaimDailyCheckin() {
    if (this.isClockRolledBack()) return false;
    const today = this._getTodayKey();
    const lastDate = this.save.checkin?.lastDate || '';
    if (lastDate && today <= lastDate) return false;
    return true;
  }

  claimDailyCheckin() {
    if (this.isClockRolledBack()) {
      this.ui.onToast?.('⏰ 检测到系统时间异常回退，请恢复自动校准时间后再签到', 2600);
      return { ok: false, reason: 'clock_rollback' };
    }
    const today = this._getTodayKey();
    const prevDate = this.save.checkin?.lastDate || '';
    if (prevDate && today <= prevDate) {
      return { ok: false, reason: 'already_claimed' };
    }
    this._touchClockGuard();
    let streak = Number(this.save.checkin?.streak) || 0;
    if (prevDate) {
      const [y, m, d] = prevDate.split('-').map(Number);
      const [ty, tm, td] = today.split('-').map(Number);
      const diffDays = Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(y, m - 1, d)) / 86400000);
      streak = diffDays === 1 ? (streak % 7) + 1 : 1;
    } else {
      streak = 1;
    }
    const reward = DAILY_CHECKIN_REWARDS[(streak - 1) % DAILY_CHECKIN_REWARDS.length];
    this.save.checkin = { streak, lastDate: today };
    this.save.coins += reward;
    this.analytics.track('checkin_claim', { streak, reward }, this.save);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎁 第 ${streak} 天签到成功！获赠 +${reward} 🎵 音符币`, 2400);
    return { ok: true, streak, reward };
  }

  isFailAssistEligibleMode(mode = this.mode, isShareChallenge = Boolean(this.state?.isShareChallenge)) {
    return Boolean(!isShareChallenge && isCampaignMode(mode));
  }

  /** 首日/日常「明日清音预告」数据（跨端统一：预告明日签到币与下一首可试听/待解锁曲目） */
  getTomorrowPreview() {
    const today = this._getTodayKey();
    const canCheckin = this.canClaimDailyCheckin();
    const curStreak = Number(this.save.checkin?.streak) || 0;
    const todayCheckinDay = (curStreak % 7) + 1;
    const todayCheckinReward = DAILY_CHECKIN_REWARDS[(todayCheckinDay - 1) % DAILY_CHECKIN_REWARDS.length];
    const tomorrowCheckinDay = canCheckin ? ((curStreak + 1) % 7) + 1 : (curStreak % 7) + 1;
    const tomorrowCheckinReward = DAILY_CHECKIN_REWARDS[(tomorrowCheckinDay - 1) % DAILY_CHECKIN_REWARDS.length];

    const totalStars = this.getTotalStars();
    const nextSong =
      SONGS.filter((s) => !this.isSongUnlocked(s.id) && (SONG_UNLOCK_RULES[s.id]?.stars || 0) > 0).sort(
        (a, b) => (SONG_UNLOCK_RULES[a.id]?.stars || 999) - (SONG_UNLOCK_RULES[b.id]?.stars || 999)
      )[0] ||
      SONGS.find((s) => !this.isSongUnlocked(s.id)) ||
      SONGS[Math.min(SONGS.length - 1, 4)];
    const starsNeeded =
      nextSong && !this.isSongUnlocked(nextSong.id)
        ? Math.max(0, (SONG_UNLOCK_RULES[nextSong.id]?.stars || 0) - totalStars)
        : 0;

    const alreadyShownToday = this.save.lastTomorrowPreviewDate === today;
    const clears = this.getClearedCampaignCount();
    const shouldShowOnHome =
      !alreadyShownToday && !this.isClockRolledBack() && (clears >= 2 || (clears >= 1 && !canCheckin));

    return {
      today,
      canCheckinToday: canCheckin,
      todayCheckinDay,
      todayCheckinReward,
      tomorrowCheckinDay,
      tomorrowCheckinReward,
      nextSong,
      starsNeeded,
      alreadyShownToday,
      shouldShowOnHome,
    };
  }

  markTomorrowPreviewSeen() {
    if (this.isClockRolledBack()) return false;
    const today = this._getTodayKey();
    if (this.save.lastTomorrowPreviewDate === today) return false;
    this.save.lastTomorrowPreviewDate = today;
    this.persistSave();
    return true;
  }

  /** 领取新手 7 日目标奖励 */
  getNewcomerGoalStatuses() {
    const claimed = new Set(this.save.claimedGoals || []);
    return NEWCOMER_GOALS.map((g) => ({
      ...g,
      done: Boolean(g.check(this.save)),
      claimed: claimed.has(g.id),
    }));
  }

  claimNewcomerGoal(goalId) {
    const g = NEWCOMER_GOALS.find((x) => x.id === goalId);
    if (!g) return { ok: false };
    if (this.save.claimedGoals.includes(goalId)) return { ok: false, reason: 'claimed' };
    if (!g.check(this.save)) return { ok: false, reason: 'incomplete' };
    this.save.claimedGoals.push(goalId);
    this.save.coins += g.reward;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎉 达成【${g.title}】！领取 +${g.reward} 🎵 音符币`, 2400);
    return { ok: true, reward: g.reward };
  }

  /** 章节里程碑宝箱（每通关 10 关或整百章节可领取一次音符币宝箱） */
  claimChapterChest(chestId, rewardCoins = 50) {
    if (this.save.claimedChests.includes(chestId)) return { ok: false, reason: 'claimed' };
    this.save.claimedChests.push(chestId);
    this.save.coins += rewardCoins;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎁 开启章节宝箱！获赠 +${rewardCoins} 🎵 音符币`, 2400);
    return { ok: true, reward: rewardCoins };
  }

  /** 每日挑战断签补签：仅在「前天打了、昨天断了」且本周补签未超限（每周限 1 次）时开放！ */
  getWeeklyStreakRepairsUsed() {
    const wk = this._getWeekKey();
    return Number(this.save.streakRepairs?.[wk]) || 0;
  }

  canRepairYesterdayStreak() {
    if (this.isClockRolledBack()) return false;
    if (this.getWeeklyStreakRepairsUsed() >= MAX_WEEKLY_STREAK_REPAIRS) return false;
    const today = this._getTodayKey();
    const [ty, tm, td] = today.split('-').map(Number);
    const todayMs = Date.UTC(ty, tm - 1, td);
    const fmt = (ms) => {
      const dt = new Date(ms);
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
    };
    const yestKey = fmt(todayMs - 86400000);
    const dayBeforeKey = fmt(todayMs - 2 * 86400000);
    const dates = this.save.stats?.dailyCompletedDates || [];
    return !dates.includes(yestKey) && dates.includes(dayBeforeKey);
  }

  repairDailyStreak(useCoins = true) {
    if (this.isClockRolledBack()) {
      this.ui.onToast?.('⏰ 检测到系统时间异常回退，暂不可补签');
      return { ok: false, reason: 'clock_rollback' };
    }
    if (this.getWeeklyStreakRepairsUsed() >= MAX_WEEKLY_STREAK_REPAIRS) {
      this.ui.onToast?.('📅 本周补签次数已用完（每周限补签 1 次）');
      return { ok: false, reason: 'weekly_limit' };
    }
    if (!this.canRepairYesterdayStreak()) return { ok: false, reason: 'not_eligible' };
    if (useCoins) {
      if (this.save.coins < STREAK_REPAIR_COST) {
        this.ui.onToast?.(`🎵 音符币不足（补签需 ${STREAK_REPAIR_COST} 音符币）`);
        return { ok: false, reason: 'insufficient_coins' };
      }
      this.save.coins -= STREAK_REPAIR_COST;
    }
    this._touchClockGuard();
    const today = this._getTodayKey();
    const wk = this._getWeekKey();
    const [ty, tm, td] = today.split('-').map(Number);
    const yest = new Date(Date.UTC(ty, tm - 1, td) - 86400000);
    const yestKey = `${yest.getUTCFullYear()}-${String(yest.getUTCMonth() + 1).padStart(2, '0')}-${String(yest.getUTCDate()).padStart(2, '0')}`;
    this.save.stats.dailyCompletedDates.push(yestKey);
    this.save.stats.dailyStreak = computeConsecutiveStreak(this.save.stats.dailyCompletedDates, today);
    if (!this.save.streakRepairs) this.save.streakRepairs = {};
    this.save.streakRepairs[wk] = (Number(this.save.streakRepairs[wk]) || 0) + 1;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`📅 补签成功！当前每日连签已恢复至 ${this.save.stats.dailyStreak} 天`, 2400);
    return { ok: true, streak: this.save.stats.dailyStreak };
  }

  /** 记录中途退出关卡事件（仅当本局已实际操作或游玩 ≥3 秒且尚未结算时上报，便于定位流失关） */
  abandonCurrentLevel(reason = 'quit') {
    const s = this.state;
    // 连胜防 SL：若当前局已扣过心且未通关，主动退出/重开/切关立即断连胜！
    this._resolveAtRiskWinStreak();
    // 试炼塔防白嫖复活：若玩家红心耗尽未续命而离开（回首页/切模式/重开），立即清理已死亡塔档！
    const deadTower = this.save.tower?.activeRun;
    if (deadTower && (deadTower.failed || (Number(deadTower.lives) || 0) <= 0)) {
      this.save.tower.activeRun = null;
      this.persistSave();
      this.emitHud();
    }
    // 👑 赛季排位防 SL：对局已开始且未结算时主动退出/切关/重开一律按弃权判负！
    if (this.mode === 'season' && s && s.seasonMatch && !s.seasonMatch.settled && s.status === 'playing') {
      this._settleSeasonResult(false, 'abandoned', { silent: true });
      return true;
    }
    if (!s || !s.spec || s.status !== 'playing' || s.victorySettled) return false;
    if ((s.moves || 0) <= 0 && (s.elapsedSec || 0) < 3) return false;
    this.analytics.track(
      'level_quit',
      {
        mode: this.mode,
        levelNum: s.spec.num || 1,
        levelKey: `${this.mode}:${s.spec.id}`,
        moves: s.moves || 0,
        remainingArrows: this.getActiveArrows().length,
        lives: s.lives,
        elapsedSec: Number((s.elapsedSec || 0).toFixed(1)),
        reason,
      },
      this.save
    );
    this.persistSave();
    return true;
  }

  /** 闯关之路某一步对应的 completed 记录 key */
  _journeyStepKey(step) {
    const spec = getLevelSpec(step.mode, step.levelIdx);
    return `${step.mode}:${spec.id}`;
  }

  /**
   * 🗺 闯关之路总览：某一轮（12 关）的逐关记录，供选关弹窗「闯关之路」页签翻轮回放。
   * @param {number|null} block 轮次（0-based），缺省为当前所在轮
   */
  getJourneyRound(block = null) {
    const cleared = this.getJourneyCleared();
    const maxBlock = Math.floor(cleared / JOURNEY_BLOCK_SIZE);
    const b = Math.max(0, Math.min(maxBlock, Number.isInteger(block) ? block : maxBlock));
    const map = getJourneyBlockMap(b * JOURNEY_BLOCK_SIZE, cleared);
    let stars = 0;
    let crowns = 0;
    const nodes = map.nodes.map((n) => {
      const st = getJourneyStep(n.stepIdx);
      const spec = getLevelSpec(st.mode, st.levelIdx);
      const rec = this.save.completed[`${st.mode}:${spec.id}`] || null;
      if (rec) {
        stars += rec.stars || 0;
        if (rec.par) crowns++;
      }
      return {
        ...n,
        mode: st.mode,
        levelIdx: st.levelIdx,
        label: st.label,
        name: spec.name,
        shapeId: spec.shapeId,
        difficulty: spec.difficulty,
        stars: rec ? rec.stars || 0 : 0,
        par: Boolean(rec && rec.par),
        playable: n.status !== 'locked',
      };
    });
    return {
      block: b,
      maxBlock,
      nodes,
      stars,
      crowns,
      maxStars: JOURNEY_BLOCK_SIZE * 3,
      doneCount: nodes.filter((n) => n.status === 'done').length,
    };
  }

  /** 是否为「零进度新玩家」（例如从群接龙链接首次进入），用于新手化提示 */
  isNewcomer() {
    return this.getJourneyCleared() === 0 && this.getClearedCampaignCount() === 0;
  }

  /**
   * 🗺 闯关之路「继续」信息（首页大按钮 / 结算页下一关文案，双端共用）。
   */
  getJourneyContinueInfo(stepIdx = this.getJourneyCleared()) {
    const cleared = this.getJourneyCleared();
    const idx = Math.max(0, Math.min(cleared, Math.floor(Number(stepIdx)) || 0));
    const step = getJourneyStep(idx);
    const spec = getLevelSpec(step.mode, step.levelIdx);
    const prog = getJourneyBlockProgress(idx);
    const realmIdx = Math.min(REALMS.length - 1, Math.floor(step.block / 10));
    const realm = REALMS[realmIdx];
    const realmSize = 120;
    return {
      stepIdx: idx,
      num: idx + 1,
      cleared,
      mode: step.mode,
      levelIdx: step.levelIdx,
      kind: step.kind,
      interlude: step.interlude,
      isBoss: step.isBoss,
      label: step.label,
      icon: step.icon,
      modeTitle: MODE_INFO[step.mode]?.title || '',
      levelName: spec.name,
      tierLabel: (spec.diffTier || formatDifficultyTier(spec.difficulty)).label,
      stepsToBoss: prog.stepsToBoss,
      blockDone: prog.doneInBlock,
      blockSize: prog.blockSize,
      realm: { badge: realm.badge, short: realm.short, name: realm.name },
      realmStep: (idx % realmSize) + 1,
      realmSize,
      isFresh: idx === 0 && this.getClearedCampaignCount() === 0,
      isCompleted: Boolean(this.save.completed[this._journeyStepKey(step)]),
      blockMap: getJourneyBlockMap(step.stepIdx, this.getJourneyCleared()),
    };
  }

  /** 进入闯关之路第 stepIdx 步（默认下一步；不允许越过已解锁进度） */
  startJourneyStep(stepIdx = this.getJourneyCleared(), options = {}) {
    const cleared = this.getJourneyCleared();
    const idx = Math.max(0, Math.min(cleared, Math.floor(Number(stepIdx)) || 0));
    const step = getJourneyStep(idx);
    if (step.levelIdx > this.getMaxUnlockedIdx(step.mode)) {
      this.save.unlockedLevelByMode[step.mode] = step.levelIdx;
    }
    const { clampToUnlocked, ...rest } = options || {};
    return this.startLevel(step.mode, step.levelIdx, { ...rest, journeyStep: idx });
  }

  /**
   * 通关后推进闯关之路：与进入方式无关，只要打通的正是「主线下一步」对应关卡就前进，
   * 并顺带跳过之后已在自由模式里打通过的步（最多连跳 24 步）。
   */
  _advanceJourneyOnClear(mode, levelIdx) {
    if (!this.save.journey || typeof this.save.journey !== 'object') this.save.journey = { cleared: 0, legacy: false };
    const j = this.save.journey;
    const exp = getJourneyStep(j.cleared);
    if (exp.mode !== mode || exp.levelIdx !== levelIdx) return null;
    const fromStep = j.cleared;
    j.cleared++;
    let guard = 0;
    while (guard++ < 24) {
      const nxt = getJourneyStep(j.cleared);
      if (!this.save.completed[this._journeyStepKey(nxt)]) break;
      j.cleared++;
    }
    const newlyUnlocked = this.save.journey.legacy || this.save.settings?.unlockAllModes
      ? []
      : Object.entries(JOURNEY_UNLOCKS)
          // 主线插曲模式（消除/机关/乐章/复刻）在解锁前就会作为插曲关玩到，因此不以「已有进度」排除
          .filter(([id, need]) => need > fromStep && need <= j.cleared && (isCampaignMode(id) || !this._hasModeProgress(id)))
          .map(([id]) => id);
    return { fromStep, cleared: j.cleared, step: exp, newlyUnlocked };
  }

  /** 跨端统一：计算点击「下一关」时的目标模式与参数 */
  resolveNextLevelTarget() {
    const s = this.state;
    if (s.relay) {
      return { mode: 'journey', arg: this.getJourneyCleared(), options: {} };
    }
    if (s.isShareChallenge) {
      return { mode: 'journey', arg: this.getJourneyCleared(), options: {} };
    }
    if (this.journeyStepIdx != null && isCampaignMode(this.mode)) {
      const nextStep = Math.min(this.getJourneyCleared(), this.journeyStepIdx + 1);
      return { mode: 'journey', arg: nextStep, options: {} };
    }
    if (this.mode === 'daily' || this.mode === 'weekly' || this.mode === 'endgame') {
      return { mode: 'journey', arg: this.getJourneyCleared(), options: {} };
    }
    if (this.mode === 'tower') {
      return { mode: 'tower', arg: 1, options: {} };
    }
    if (this.mode === 'custom') {
      const nextSeed = Math.floor(1000 + Math.random() * 98999);
      return { mode: 'custom', arg: { ...(this.customSpec || {}), seed: nextSeed }, options: {} };
    }
    if (this.mode === 'rush') {
      return { mode: 'rush', arg: 0, options: {} };
    }
    if (this.mode === 'zen') {
      return { mode: 'zen', arg: (this.zenStage || 0) + 1, options: {} };
    }
    if (this.mode === 'season') {
      return { mode: 'season', arg: 0, options: {} };
    }
    return { mode: this.mode, arg: this.levelIdx + 1, options: {} };
  }

  /** 跨端统一：重开当前关（自动保留好友同题挑战态或自定义种子；试炼塔重开视为放弃本轮从 F1 重爬） */
  restartCurrentLevel(reason = 'restart') {
    if (this.state.relay) {
      this.ui.onToast?.('👥 接龙进行中不能重来：每一步都会传给下一位群友哦', 2200);
      return false;
    }
    this.abandonCurrentLevel(reason);
    if (this.mode === 'tower' && !this.state.isShareChallenge) {
      return this.startTowerRun({ resume: false, skipAbandon: true });
    }
    if (this.mode === 'custom') {
      return this.startLevel('custom', this.customSpec, {
        skipAbandon: true,
        isShareChallenge: Boolean(this.state.isShareChallenge),
        challengeMeta: this.state.challengeMeta,
      });
    }
    if (this.mode === 'daily' && this.state.challengeMeta?.date) {
      return this.startLevel('daily', this.state.challengeMeta.date, {
        skipAbandon: true,
        isShareChallenge: Boolean(this.state.isShareChallenge),
        challengeMeta: this.state.challengeMeta,
      });
    }
    if (this.mode === 'weekly' && this.state.challengeMeta?.week) {
      return this.startLevel('weekly', this.state.challengeMeta.week, {
        skipAbandon: true,
        isShareChallenge: Boolean(this.state.isShareChallenge),
        challengeMeta: this.state.challengeMeta,
      });
    }
    if (this.mode === 'tower' && this.state.isShareChallenge) {
      return this.startLevel(
        'tower',
        { weekKey: this.state.challengeMeta?.week || this._getWeekKey(), floor: this.state.spec?.floor || 1 },
        {
          skipAbandon: true,
          isShareChallenge: true,
          challengeMeta: this.state.challengeMeta,
        }
      );
    }
    if (this.mode === 'zen') {
      return this.startLevel('zen', this.zenStage || 0, { skipAbandon: true });
    }
    if (this.mode === 'endgame') {
      return this.startLevel('endgame', this.state.spec?.date || this._getTodayKey(), { skipAbandon: true });
    }
    if (this.mode === 'season') {
      return this.startSeasonMatch({ skipAbandon: true, force: true });
    }
    return this.startLevel(this.mode, this.mode === 'rush' ? 0 : this.levelIdx, {
      skipAbandon: true,
      isShareChallenge: Boolean(this.state.isShareChallenge),
      challengeMeta: this.state.challengeMeta,
      journeyStep: this.journeyStepIdx != null ? this.journeyStepIdx : undefined,
    });
  }

  startLevel(mode, idxOrSpec = 0, options = {}) {
    // 🗺 闯关之路统一入口：startLevel('journey', stepIdx) 自动映射到对应模式关卡（三端「下一关/继续」零改造复用）
    if (mode === 'journey') {
      const stepArg = typeof idxOrSpec === 'number' ? idxOrSpec : this.getJourneyCleared();
      return this.startJourneyStep(stepArg, options);
    }
    let targetIdx = Math.max(0, typeof idxOrSpec === 'number' ? idxOrSpec | 0 : 0);
    const isShareChallenge = Boolean(options.isShareChallenge);

    // 严格闯关顺序校验（但从好友分享链接进入的「同题挑战关」绕过解锁限制且不改动主线进度！）
    if (isCampaignMode(mode) && !isShareChallenge) {
      const maxUnlocked = this.getMaxUnlockedIdx(mode);
      if (targetIdx > maxUnlocked) {
        if (options.clampToUnlocked) {
          targetIdx = maxUnlocked;
        } else {
          this.audio.playBlocked?.();
          this.haptic.light?.();
          this.ui.onToast?.(`🔒 请先通关第 ${maxUnlocked + 1} 关，才可解锁后续关卡！`, 2200);
          return false;
        }
      }
    }

    if (!options.skipAbandon && !options.continueRush) {
      this.abandonCurrentLevel('switch_level');
    } else {
      // 即使 skipAbandon（如重来/切关），若上一局已处于扣心风险态，仍须清零连胜防 SL
      this._resolveAtRiskWinStreak();
    }

    this.sessionId++;
    this._clearTimers();
    this.mode = mode;
    this.journeyStepIdx =
      Number.isInteger(options.journeyStep) && isCampaignMode(mode) && !isShareChallenge ? options.journeyStep : null;

    if (mode === 'rush' && !options.continueRush) {
      if (!isShareChallenge && !options.skipTicket) {
        const tkRes = this._consumeCompetitiveTicket('rush', options);
        if (!tkRes.ok) return false;
      }
      this.rushStage = 0;
      this.rushTimeLeft = 60.0;
      this.rushScore = 0;
    }
    if (mode === 'zen') {
      this.zenStage = typeof idxOrSpec === 'number' ? Math.max(0, idxOrSpec | 0) : this.zenStage || 0;
    }

    let towerRun = null;
    if (mode === 'tower' && !isShareChallenge) {
      const t = this._ensureTowerDailyCap();
      if (!t.activeRun || t.activeRun.failed || (Number(t.activeRun.lives) || 0) <= 0) {
        const initFloor = idxOrSpec && typeof idxOrSpec === 'object' ? Math.max(1, Number(idxOrSpec.floor) || 1) : 1;
        t.activeRun = {
          weekKey: (idxOrSpec && typeof idxOrSpec === 'object' && idxOrSpec.weekKey) || this._getWeekKey(),
          floor: initFloor,
          lives: TOWER_MAX_LIVES,
          failed: false,
          shieldReady: false,
          shieldFloorsSince: 0,
          score: 0,
          blessings: [],
          rerollsLeft: TOWER_MAX_REROLLS_PER_RUN,
          rerollCount: 0,
          pendingChoices: null,
        };
        this.persistSave();
      }
      towerRun = t.activeRun;
      this.levelIdx = Math.max(0, towerRun.floor - 1);
    } else if (isCampaignMode(mode)) {
      this.levelIdx = targetIdx;
      if (!isShareChallenge) {
        this.save.lastLevelByMode[mode] = this.levelIdx;
        this.persistSave();
      }
    } else if (mode === 'custom') {
      this.customSpec = idxOrSpec && typeof idxOrSpec === 'object' ? idxOrSpec : this.customSpec || {};
    }

    let seasonRunSpec = null;
    if (mode === 'season' && !isShareChallenge) {
      const sv = this._ensureSeasonState();
      const curRank = getRankFromTotalStars(sv.totalStars);
      const tIdx = idxOrSpec && typeof idxOrSpec === 'object' && Number.isFinite(Number(idxOrSpec.tierIdx))
        ? Number(idxOrSpec.tierIdx)
        : curRank.tierIdx;
      const mIdx = idxOrSpec && typeof idxOrSpec === 'object' && Number.isFinite(Number(idxOrSpec.matchIdx))
        ? Number(idxOrSpec.matchIdx)
        : sv.matchIndex || 0;
      seasonRunSpec = { seasonKey: sv.seasonKey, tierIdx: tIdx, matchIdx: mIdx };
      sv.matchIndex = mIdx + 1;
      sv.inMatch = true;
      this.persistSave();
    }

    const arg =
      mode === 'daily' || mode === 'endgame'
        ? options.challengeMeta?.date || (typeof idxOrSpec === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(idxOrSpec) ? idxOrSpec : this._getTodayKey())
        : mode === 'weekly'
          ? options.challengeMeta?.week || (typeof idxOrSpec === 'string' && /^\d{4}-W\d{2}$/.test(idxOrSpec) ? idxOrSpec : this._getWeekKey())
          : mode === 'tower'
            ? towerRun
              ? { weekKey: towerRun.weekKey, floor: towerRun.floor }
              : {
                  weekKey:
                    options.challengeMeta?.week ||
                    (idxOrSpec && typeof idxOrSpec === 'object' && idxOrSpec.weekKey) ||
                    this._getWeekKey(),
                  floor:
                    (idxOrSpec && typeof idxOrSpec === 'object' && idxOrSpec.floor) ||
                    options.challengeMeta?.floor ||
                    Math.max(1, targetIdx + 1),
                }
            : mode === 'season'
              ? seasonRunSpec || { seasonKey: this._getSeasonKey(), tierIdx: 0, matchIdx: targetIdx }
              : mode === 'rush'
                ? this.rushStage
                : mode === 'zen'
                  ? this.zenStage
                  : mode === 'custom'
                    ? this.customSpec
                    : this.levelIdx;

    const built = buildLevel(mode, arg);
    if (built.spec?.shapeId) {
      if (this._recordDiscoveredShape(built.spec.shapeId)) {
        this.persistSave();
      }
    }
    this.reviveUsed = false;
    this._lastStrumBounceId = null;
    this._lastConcertBeatIdx = -1;
    this._lastVictoryCoins = 0;
    this._doubleCoinsClaimed = false;
    this.melody.onLevelStart(built.spec.num, built.spec.forcedSongId || null);

    // 不可变初始棋盘快照（供 U1 真实箭阵战书卡/海报绘制，不受对局飞箭或反转影响）
    const initialBoard = {
      width: built.width,
      height: built.height,
      arrows: built.arrows.map((a) => ({
        kind: a.kind,
        cells: a.cells.map((c) => [c[0], c[1]]),
      })),
    };

    const runtimeArrows = built.arrows.map((a) => ({
      ...a,
      state: 'idle',
      slideOffset: 0,
      exitSpeed: 0,
      exitTarget: 0,
      exitProgress: 0,
      exitTrailColor: null,
      bounceAge: 0,
      bounceDur: 0.28,
      bouncePeak: 0.24,
      bounceHitTriggered: false,
      bounceMeta: null,
      flashTimer: 0,
      flashColor: null,
      flashGlow: null,
    }));

    // 🎧 听音复刻：音符箭只显示 ♪（不显示顺序数字，顺序要靠听示范记住）
    const echoMeta = built.echo && built.echo.phrase && built.echo.phrase.length > 0 ? built.echo : null;
    if (echoMeta) {
      for (const a of runtimeArrows) {
        if (a.kind === 'pitch') a.pitchLabel = '♪';
      }
    }

    // 👥 群接龙：接力参数（共享红心、已走步数、棒次）
    const relayOpt = options.relay && typeof options.relay === 'object' && mode === 'custom' ? options.relay : null;

    // 试炼塔开局祝福应用（零改 DAG，100% 保持可解性）
    let initUndoCharges = mode === 'rush' || mode === 'season' || mode === 'endgame' ? 1 : 2;
    let initSightlines = Boolean(this.state.showSightlines);
    let eagleEyePrevSightlines = initSightlines;
    let eagleEyeRemainingSec = 0;
    const activeTowerSynergies = towerRun && Array.isArray(towerRun.blessings) ? getActiveTowerSynergies(towerRun.blessings) : [];
    const hasIronAegis = activeTowerSynergies.some((syn) => syn.id === 'iron_aegis');
    const hasStillWaters = activeTowerSynergies.some((syn) => syn.id === 'still_waters');
    if (towerRun && Array.isArray(towerRun.blessings)) {
      if (towerRun.blessings.includes('spring_thaw')) {
        for (const a of runtimeArrows) {
          if (a.kind === 'ice' && (a.iceCount || 0) > 0) {
            a.iceCount = Math.max(0, a.iceCount - 2);
          }
        }
      }
      if (towerRun.blessings.includes('calm_fuse')) {
        for (const a of runtimeArrows) {
          if (a.kind === 'bomb') {
            a.bombFuse = (a.bombFuse || 5) + 3;
          }
        }
      }
      if (towerRun.blessings.includes('eagle_eye')) {
        initUndoCharges += 1;
        eagleEyePrevSightlines = initSightlines;
        initSightlines = true;
        eagleEyeRemainingSec = TOWER_EAGLE_EYE_SEC;
      }
    }

    // 🔥 琴心连胜开局共鸣预充能（严格仅限主线 4 模式且非分享关，绝不带入每日/每周/PK/冲刺/试炼塔！）
    let preCharge = 0;
    if (isCampaignMode(mode) && !isShareChallenge) {
      const curStreak = this.save.winStreak?.current || 0;
      if (curStreak >= 10) preCharge = 65;
      else if (curStreak >= 5) preCharge = 45;
      else if (curStreak >= 2) preCharge = 25;
    }

    const clearedCount = this.getClearedCampaignCount();
    const onboardingGraceLeft = mode === 'classic' && targetIdx === 0 && !isShareChallenge && clearedCount === 0 ? 2 : 0;
    const levelKey = `${mode}:${built.spec.id}`;
    const consecutiveFails = this.isFailAssistEligibleMode(mode, isShareChallenge)
      ? Number(this._consecutiveFailsByKey[levelKey]) || 0
      : 0;
    const failAssistActive = consecutiveFails >= 2;
    const failAssistObjective =
      mode === 'custom' && built.spec?.objective ? built.spec.objective : MODE_INFO[mode]?.objective || 'free_blue';
    const openingHintArrow =
      options.openingHint || failAssistActive
        ? failAssistObjective === 'echo'
          ? getEchoHint(runtimeArrows, built.width, built.height, 1)
          : getOptimalHint(runtimeArrows, built.width, built.height, failAssistObjective)
        : null;
    const journeyObj = this.journeyStepIdx != null ? getJourneyStep(this.journeyStepIdx) : null;
    const isTrueBoss =
      !isShareChallenge &&
      ((journeyObj && journeyObj.isBoss) || (mode === 'tower' && Boolean(built.spec?.isTowerBoss)));
    const bossAbility = (built.spec?.num || 1) % 2 === 0 ? 'frost' : 'fuse';
    const bossState = isTrueBoss
      ? {
          name: mode === 'tower' ? `F${built.spec.floor || 5} 塔主` : `第${journeyObj.num}关 关主`,
          interval: 4,
          counter: 4,
          ability: bossAbility,
          abilityLabel: bossAbility === 'fuse' ? '催引/寒霜' : '寒霜封印',
          interruptedCount: 0,
          triggeredCount: 0,
        }
      : null;
    const isEndgame = mode === 'endgame';
    const relayLives = relayOpt ? Math.max(1, Math.min(3, Number(relayOpt.lives) || 3)) : 0;

    // 🎭 赛季专属环境词缀开局加成
    const seasonMutator =
      mode === 'season' && !isShareChallenge
        ? built.spec.seasonMutator || getSeasonMeta(built.spec.seasonKey || this._getSeasonKey()).mutator
        : null;
    if (seasonMutator && seasonMutator.id === 'frost_thaw') {
      for (const a of runtimeArrows) {
        if (a.kind === 'ice' && (a.iceCount || 0) > 0) {
          a.iceCount = Math.max(0, a.iceCount - 1);
        }
      }
    }
    if (seasonMutator && seasonMutator.id === 'swift_start') {
      preCharge = Math.max(preCharge, 25);
    } else if (seasonMutator && seasonMutator.id === 'festival_all') {
      preCharge = Math.max(preCharge, 20);
    }
    // 🦢 竹叶鹤灵 Lv2+/Lv4+ 被动：试炼塔与赛季排位开局自带 +15% / +25% 共鸣能量
    if ((mode === 'tower' || mode === 'season') && !isShareChallenge && this.save.companion?.activeId === 'bamboo_crane') {
      const craneSt = getCompanionStage(this.save.companion.xpById?.bamboo_crane || 0);
      if (craneSt.level >= 4) preCharge = Math.max(preCharge, 25);
      else if (craneSt.level >= 2) preCharge = Math.max(preCharge, 15);
    }
    const seasonMutTimeBonus = seasonMutator && seasonMutator.id === 'tidal_time' ? 10 : 0;
    const seasonMutReverseBonus = seasonMutator && seasonMutator.id === 'master_reverse' ? 1 : 0;

    // 🎲 应用已装备的幸运奇遇锦囊（仅限竞技模式且非好友分享/续波）
    const activeTicketBuff =
      !isShareChallenge && !options.continueRush && (mode === 'season' || mode === 'rush' || mode === 'tower')
        ? this._popApplicableTicketBuff(mode)
        : null;
    if (mode === 'rush' && !options.continueRush && activeTicketBuff && activeTicketBuff.id === 'chrono_sand') {
      this.rushTimeLeft = 72.0;
    }
    const seasonTimeBonus =
      (mode === 'season' && activeTicketBuff && activeTicketBuff.id === 'chrono_sand' ? 12 : 0) + seasonMutTimeBonus;
    const seasonGhostDelay = mode === 'season' && activeTicketBuff && activeTicketBuff.id === 'chrono_sand' ? 4 : 0;
    const ticketShieldReady = Boolean(activeTicketBuff && activeTicketBuff.id === 'guardian_shield');
    const seasonGhost =
      mode === 'season' && !isShareChallenge
        ? (() => {
            const g = buildSeasonGhost(
              built.spec.seed,
              built.spec.tierIdx || 0,
              built.parMoves,
              built.arrows.length,
              (built.spec.timeLimitSec || 85) + seasonTimeBonus
            );
            if (seasonGhostDelay > 0) g.finishSec = Number((g.finishSec + seasonGhostDelay).toFixed(1));
            return g;
          })()
        : null;

    this.state = {
      width: built.width,
      height: built.height,
      maskGrid: built.maskGrid,
      arrows: runtimeArrows,
      initialBoard,
      boardRevision: 1,
      fingerprint: built.fingerprint || '000000',
      effects: [],
      strumTrail: [],
      undoStack: [],
      undoCharges: initUndoCharges,
      harmonyCharge: preCharge,
      preChargeApplied: preCharge,
      chordReady: false,
      enterAge: 0,
      isConcert: mode === 'concert',
      beatPhase: 0,
      onBeatCount: 0,
      perfectCount: 0,
      goodCount: 0,
      concertScore: 0,
      nextPitchOrder: 1,
      pitchBonusEarned: 0,
      hintsUsedThisLevel: 0,
      isShareChallenge,
      challengeMeta: options.challengeMeta || null,
      victorySettled: false,
      bonusRewardClaimed: false,
      smallCellGraceUsed: false,
      onboardingGraceLeft,
      failAssistActive,
      failAssistShieldLeft: failAssistActive ? 1 : 0,
      activeTicketBuff,
      ticketShieldReady,
      consecutiveFails,
      onboardingStrumDone: false,
      onboardingGuide: null,
      feverGuideId: null,
      feverGuideTimer: 0,
      eagleEyeRemainingSec,
      eagleEyePrevSightlines,
      towerFloor: towerRun ? towerRun.floor : mode === 'tower' ? built.spec.floor || 1 : 0,
      towerWeekKey: towerRun ? towerRun.weekKey : mode === 'tower' ? built.spec.weekKey || this._getWeekKey() : '',
      towerShieldReady: Boolean(towerRun && towerRun.shieldReady),
      towerBlessings: towerRun ? towerRun.blessings.slice() : [],
      status: 'playing',
      bonusClearing: false,
      lives: isEndgame ? 1 : relayOpt ? relayLives : towerRun ? Math.max(1, Number(towerRun.lives) || TOWER_MAX_LIVES) : 3,
      maxLives: isEndgame ? 1 : 3,
      moveLimit: isEndgame ? built.spec.moveLimit || built.parMoves + 1 : 0,
      moves: 0,
      parMoves: built.parMoves,
      journey: journeyObj,
      bossState,
      towerSynergies: activeTowerSynergies,
      echo: echoMeta
        ? {
            phrase: echoMeta.phrase.slice(),
            total: echoMeta.phrase.length,
            songName: echoMeta.songName || '',
            timbre: echoMeta.timbre || 'harp',
            demoStepMs: echoMeta.demoStepMs || 450,
            demoActive: false,
            autoDemoPending: true,
            demoWait: 0,
            demoToken: 0,
            replaysLeft: ECHO_FREE_REPLAYS,
            wrongNotes: 0,
            showNumbers: (built.spec?.num || 1) <= 2,
          }
        : null,
      relay: null,
      seasonMatch:
        mode === 'season' && !isShareChallenge && seasonGhost
          ? {
              seasonKey: built.spec.seasonKey || this._getSeasonKey(),
              tierIdx: built.spec.tierIdx || 0,
              matchIdx: (built.spec.num || 1) - 1,
              timeLimitSec: (built.spec.timeLimitSec || 85) + seasonTimeBonus,
              timeLeft: (built.spec.timeLimitSec || 85) + seasonTimeBonus,
              ghost: seasonGhost,
              rivalProgress: 0,
              rivalFinished: false,
              settled: false,
              lastHudSyncSec: 0,
              promoBefore: this.save.season?.promo ? { ...this.save.season.promo } : null,
            }
          : null,
      combo: 0,
      maxCombo: 0,
      lastEscapeTime: -99,
      elapsedSec: 0,
      lastMoveElapsed: 0,
      idleNudge: false,
      idleNudged: false,
      hoveredId: null,
      hintArrowId: openingHintArrow ? openingHintArrow.id : null,
      showSightlines: initSightlines,
      toolMode: 'normal',
      reverseCharges:
        isEndgame || relayOpt
          ? 0
          : (built.spec.reverseCharges != null ? built.spec.reverseCharges : mode === 'rush' ? 1 : 2) +
            (hasIronAegis ? 1 : 0) +
            seasonMutReverseBonus,
      spec: built.spec,
      shape: built.shape,
      musicTier: 0,
      musicPulse: 0,
      lastMusicEvent: null,
    };

    if (relayOpt) {
      this.state.undoCharges = 0;
      this.state.harmonyCharge = 0;
      this.state.preChargeApplied = 0;
      this._setupRelayState(relayOpt);
    }

    this._refreshOnboardingGuide();
    this.renderer.resetCamera(built.width, built.height);
    this._syncAmbientAudio();

    // 🌊 试炼塔【静水深流】羁绊：每层开局自动免费放飞外围 2 支普通自由箭！
    if (mode === 'tower' && hasStillWaters && !isShareChallenge) {
      let clearedAuto = 0;
      for (let k = 0; k < 2; k++) {
        const curActive = this.getActiveArrows();
        const freeNormals = getFreeArrows(curActive, built.width, built.height).filter((a) => a.kind === 'normal');
        if (freeNormals.length === 0) break;
        const aMap = new Map(curActive.map((a) => [a.id, a]));
        this.launchArrowEscape(freeNormals[0], aMap, { skipUndo: true, freeMove: true, isChordBurst: true });
        clearedAuto++;
      }
      if (clearedAuto > 0) {
        this.ui.onToast?.(`🌊 羁绊【静水深流】触发：开局自动破除外围 ${clearedAuto} 箭！`, 2000);
      }
    }
    this.analytics.track(
      'level_start',
      {
        mode,
        levelNum: built.spec.num,
        levelKey,
        isShareChallenge,
        failAssist: failAssistActive,
      },
      this.save
    );
    this.emitHud();

    // 首次遇见新机关时弹出清晰说明卡（每个机关生涯仅自动展示 1 次，不打扰老玩家！）
    if (!options.suppressMechanicIntro && typeof this.ui.onMechanicIntro === 'function') {
      const introCard = this._detectFirstEncounterMechanic(runtimeArrows);
      if (introCard) {
        this.state.pendingMechanicIntro = introCard;
        this.ui.onMechanicIntro(introCard);
      }
    }

    if (this.state.relay) {
      // 接龙落地提示由 _setupRelayState 统一发出
    } else if (failAssistActive) {
      this.ui.onToast?.('💡 连败护航已开启：免费送首步提示 + 本局首错免扣心！', 2800);
    } else if (built.spec?.giftSongId) {
      const gSong = SONGS.find((sg) => sg.id === built.spec.giftSongId);
      this.ui.onToast?.(`🎁 好友用箭阵为你包好了一首《${gSong ? gSong.shortName : '清音名曲'}》，解开聆听祝福！`, 3000);
    } else if (mode === 'zen') {
      if (this.zenStage === 0) {
        this.ui.onToast?.('🌿 禅韵解压模式：不扣心、不计步，静心拨弦畅享轻音', 2600);
      }
    } else if (this.state.journey && this.state.journey.isBoss) {
      this.ui.onToast?.(`👑 第 ${this.state.journey.num} 关 · 关主战！首通额外 +${JOURNEY_BOSS_BONUS_COINS} 音符币`, 2600);
    } else if (this.state.journey && this.state.journey.interlude) {
      this.ui.onToast?.(`${this.state.journey.icon} 第 ${this.state.journey.num} 关 · ${this.state.journey.label}`, 2200);
    } else if (isShareChallenge) {
      const meta = options.challengeMeta || {};
      if (meta.isHelpRequest) {
        this.ui.onToast?.('🆘 好友向你求援！帮 TA 破掉这一关吧（不影响你的主线进度）', 2600);
      } else if (meta.isPastPeriod) {
        this.ui.onToast?.('📅 往期同题练习模式（不计今日榜与音符币）', 2600);
      } else {
        const fm = meta.friendMoves;
        this.ui.onToast?.(
          fm ? `⚔ 好友同题挑战！目标击败 ${fm} 步纪录（不影响你的主线进度）` : '⚔ 好友同题挑战已开启（不影响你的主线进度）！',
          2600
        );
      }
    } else if (mode === 'tower' && towerRun) {
      if (towerRun.floor > 1 && towerRun.floor % TOWER_BOSS_INTERVAL === 0) {
        this.ui.onToast?.(`👑 试炼塔 F${towerRun.floor} 塔主关！通关回复 +1 颗红心！`, 2400);
      }
    } else if (mode === 'classic' || mode === 'clear_all' || mode === 'twist') {
      const n = built.spec.num;
      if (n > 1 && n % 100 === 1) {
        this.ui.onToast?.(`🏆 晋升新主题章节【${built.spec.realm.badge}${built.spec.realm.name}】！`, 2600);
      }
    }
    return true;
  }

  _detectFirstEncounterMechanic(arrows) {
    if (!Array.isArray(this.save.seenMechanics)) this.save.seenMechanics = [];
    const seen = new Set(this.save.seenMechanics);
    // 👑 第一次走到关主战：先介绍关主（同一局最多一张说明卡）
    if (!seen.has('boss') && this.journeyStepIdx != null && getJourneyStep(this.journeyStepIdx).isBoss && !this.state?.isShareChallenge) {
      this.save.seenMechanics.push('boss');
      this.persistSave();
      return MECHANIC_INTRO_CARDS.boss;
    }
    const checks = [
      ['keys', (a) => a.kind === 'key' || a.kind === 'lock'],
      ['ice', (a) => a.kind === 'ice'],
      ['bombs', (a) => a.kind === 'bomb'],
      ['twins', (a) => a.kind === 'twin'],
      ['chimes', (a) => a.kind === 'chime'],
      ['prism', (a) => a.kind === 'prism'],
      ['gate', (a) => a.kind === 'gate'],
      ['pierce', (a) => a.kind === 'pierce'],
      ['mist', (a) => Boolean(a.mistCovered)],
      this.mode === 'echo' ? ['echo', (a) => a.kind === 'pitch'] : ['pitches', (a) => a.kind === 'pitch'],
    ];
    for (const [mechId, pred] of checks) {
      if (!seen.has(mechId) && arrows.some(pred)) {
        this.save.seenMechanics.push(mechId);
        this.persistSave();
        return MECHANIC_INTRO_CARDS[mechId] || null;
      }
    }
    return null;
  }

  /** 前端关闭「新机关说明卡」后调用：听音复刻会在说明卡关闭后才开始示范 */
  acknowledgeMechanicIntro() {
    if (this.state) this.state.pendingMechanicIntro = null;
    this.emitHud();
  }

  // ───────────────────────── 🎧 听音复刻 ─────────────────────────

  _playEchoNote(noteIdx, head = null, volMul = 1) {
    const s = this.state;
    const echo = s.echo;
    if (!echo) return;
    const midi = echo.phrase[noteIdx];
    if (midi == null) return;
    const hz = midiToHz(midi);
    const pan = head ? Math.max(-0.6, Math.min(0.6, ((head[0] + 0.5) / Math.max(1, s.width) - 0.5) * 1.1)) : 0;
    if (typeof this.audio.playEchoNote === 'function') {
      this.audio.playEchoNote(hz, echo.timbre, pan, volMul);
    } else {
      this.audio.playMelodyNote?.(
        { melodyHz: hz, harmonyHz: [], sparkleHz: null, pulsePerc: false, timbre: echo.timbre, tier: 1, pan },
        false
      );
    }
  }

  /**
   * 播放听音复刻示范：音符箭按乐句顺序依次发光并奏响。
   * @param {{manual?: boolean}} options manual=true 表示玩家主动点「重听」（消耗 1 次重听机会）
   */
  playEchoDemo(options = {}) {
    const s = this.state;
    const echo = s.echo;
    if (!echo || s.status !== 'playing' || s.bonusClearing) return false;
    if (echo.demoActive) return false;
    if (options.manual) {
      if (echo.replaysLeft <= 0) {
        this.ui.onToast?.('🎧 本关重听次数已用完，凭记忆奏完这一句吧！', 2000);
        return false;
      }
      echo.replaysLeft--;
    }
    echo.autoDemoPending = false;
    echo.demoActive = true;
    echo.demoManual = Boolean(options.manual);
    echo.demoToken = (echo.demoToken || 0) + 1;
    const token = echo.demoToken;
    const total = echo.total;
    const stepMs = echo.demoStepMs;
    s.hintArrowId = null;
    this.emitHud();

    for (let i = 0; i < total; i++) {
      this._schedule(() => {
        const cur = this.state.echo;
        if (!cur || !cur.demoActive || cur.demoToken !== token) return;
        const order = i + 1;
        const arrow = this.state.arrows.find(
          (a) => a.kind === 'pitch' && a.pitchOrder === order && (a.state === 'idle' || a.state === 'bouncing')
        );
        const head = arrow ? getHead(arrow) : null;
        this._playEchoNote(i, head, 1);
        if (arrow) {
          arrow.flashTimer = Math.min(0.7, stepMs / 1000 + 0.14);
          arrow.flashColor = '#06B6D4';
          arrow.flashGlow = 'rgba(6, 182, 212, 0.66)';
          this.spawnRing(head[0], head[1], '#06B6D4', 1.4, 2.4);
          this.spawnFloatText(head[0], head[1] - 0.5, cur.showNumbers ? `♪ ${order}` : '♪', '#0891B2');
        }
      }, 300 + i * stepMs);
    }
    this._schedule(() => {
      const cur = this.state.echo;
      if (!cur || cur.demoToken !== token) return;
      cur.demoActive = false;
      cur.demoManual = false;
      this.emitHud();
      if (this.state.status === 'playing') {
        this.ui.onToast?.(
          this.state.nextPitchOrder > 1
            ? `🎧 接着奏第 ${this.state.nextPitchOrder} 个音！`
            : '🎧 轮到你了：按刚才的发光顺序放飞音符箭！',
          1800
        );
      }
    }, 300 + total * stepMs + 160);
    return true;
  }

  /** 玩家主动点「🎧 重听」 */
  replayEchoPhrase() {
    return this.playEchoDemo({ manual: true });
  }

  _onEchoWrongNote(arrow) {
    const s = this.state;
    arrow.flashTimer = 0.42;
    arrow.flashColor = '#EF4444';
    arrow.flashGlow = null;
    const [hx, hy] = getHead(arrow);
    this.renderer.triggerShake(3.2, 0.18);
    this.audio.playBlocked?.();
    this.haptic.heavy?.();
    s.echo.wrongNotes = (s.echo.wrongNotes || 0) + 1;
    if ((s.failAssistShieldLeft || 0) > 0) {
      s.failAssistShieldLeft--;
      this.spawnFloatText(hx, hy - 0.4, '🛡 连败护航免扣心 · 再听一遍', '#D97706');
      this.ui.onShieldBreak?.();
    } else {
      this.spawnFloatText(hx, hy - 0.4, '✖ 错音 -1❤ · 再听一遍', '#DC2626');
      this.deductHeart();
    }
    this.emitHud();
    if (this.state.status === 'playing') {
      this._schedule(() => {
        const cur = this.state.echo;
        if (this.state.status === 'playing' && cur && !cur.demoActive) this.playEchoDemo();
      }, 700);
    }
  }

  /** 统一提示入口：听音复刻只推荐「下一个音」或它的开路箭，绝不推荐乱序音符箭 */
  _bestHint(active, objective = this.getCurrentObjective()) {
    const s = this.state;
    if (objective === 'echo' && s.echo) {
      return getEchoHint(active, s.width, s.height, s.nextPitchOrder || 1);
    }
    return getOptimalHint(active, s.width, s.height, objective, s.moves);
  }

  // ───────────────────────── 👥 群接龙破阵 ─────────────────────────

  _newRelayChainId() {
    const alphabet = 'abcdefghijkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < 8; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  }

  _grantRelayCoins(amount) {
    if (this.isClockRolledBack()) return 0;
    const today = this._getTodayKey();
    if (!this.save.relay || typeof this.save.relay !== 'object') this.save.relay = { chains: {}, coinsDate: '', coinsToday: 0 };
    const r = this.save.relay;
    if (r.coinsDate !== today) {
      r.coinsDate = today;
      r.coinsToday = 0;
    }
    const grant = Math.max(0, Math.min(amount, MAX_DAILY_RELAY_COINS - (r.coinsToday || 0)));
    r.coinsToday = (r.coinsToday || 0) + grant;
    this.save.coins += grant;
    return grant;
  }

  _getRelayRecord(chainId) {
    if (!this.save.relay || typeof this.save.relay !== 'object') this.save.relay = { chains: {}, coinsDate: '', coinsToday: 0 };
    return this.save.relay.chains[chainId] || null;
  }

  _putRelayRecord(chainId, rec) {
    const chains = this.save.relay.chains;
    chains[chainId] = rec;
    const keys = Object.keys(chains);
    if (keys.length > 40) {
      keys
        .sort((a, b) => (chains[a].ts || 0) - (chains[b].ts || 0))
        .slice(0, keys.length - 40)
        .forEach((k) => delete chains[k]);
    }
  }

  /** 发起一条新的群接龙：按主线进度自适应难度的蓝箭棋盘（无机关，接力回放 100% 确定） */
  startRelay(options = {}) {
    if (!options.force && !this.getUnlockState().modes.relay) {
      const need = JOURNEY_UNLOCKS.relay;
      this.ui.onToast?.(`🔒 群接龙破阵：主线第 ${need} 关后开放`, 2200);
      return false;
    }
    const baseSeed = Number.isFinite(Number(options.seed))
      ? Math.max(1, Math.min(999999, Math.floor(Number(options.seed))))
      : 1 + Math.floor(Math.random() * 999998);
    const cleared = this.getJourneyCleared();
    const difficulty = Math.round(Math.min(5.0, 2.5 + cleared / 50) * 2) / 2;
    const shapePool = ALL_SHAPE_IDS.filter((id) => id !== 'master_heart');
    const fixedShape = options.shapeId && ALL_SHAPE_IDS.includes(options.shapeId) ? options.shapeId : null;
    // 在若干确定性候选里挑一个「最优步落在接力窗口」的棋盘（太短一两棒就结束，太长群友接不完）
    const [parLo, parHi] = RELAY_PAR_RANGE;
    let spec = null;
    let bestGap = Infinity;
    for (let i = 0; i < 14; i++) {
      const seed = ((baseSeed - 1 + i * 7919) % 999999) + 1;
      const shapeId = fixedShape || shapePool[(seed + i) % shapePool.length];
      const cand = { shapeId, difficulty, objective: 'free_blue', twistPreset: 'none', seed };
      const par = buildLevel('custom', cand).parMoves;
      const gap = par < parLo ? parLo - par : par > parHi ? par - parHi : 0;
      if (gap < bestGap) {
        bestGap = gap;
        spec = cand;
      }
      if (gap === 0) break;
    }
    return this.startLevel('custom', spec, {
      relay: {
        chainId: options.chainId || this._newRelayChainId(),
        moves: [],
        lives: 3,
        turns: 0,
        status: 'active',
        isInitiator: true,
      },
    });
  }

  /**
   * 从分享链接接龙：parsed 为 parseShareQuery 的结果（mode='relay'）。
   * 已完成/已失败的龙只回放查看（并给接过棒的人发参与奖）；自己接过且无人接力时进入等待态。
   */
  joinRelay(parsed) {
    if (!parsed || !parsed.relay || !parsed.customSpec) return false;
    const r = parsed.relay;
    return this.startLevel('custom', parsed.customSpec, {
      relay: {
        chainId: r.chainId,
        moves: Array.isArray(r.moves) ? r.moves.slice(0, RELAY_MAX_MOVES) : [],
        lives: r.lives,
        turns: r.turns,
        status: r.status,
        isInitiator: false,
      },
    });
  }

  _setupRelayState(opt) {
    const s = this.state;
    const chainId = /^[a-z0-9]{6,12}$/.test(String(opt.chainId || '')) ? String(opt.chainId) : this._newRelayChainId();
    const history = Array.isArray(opt.moves) ? opt.moves.filter((id) => Number.isInteger(id) && id >= 0) : [];
    const relay = {
      chainId,
      history: history.slice(),
      moves: [],
      lives: s.lives,
      turns: Math.max(0, Math.min(99, Number(opt.turns) || 0)),
      status: opt.status === 'done' || opt.status === 'failed' ? opt.status : 'active',
      role: 'active',
      reason: '',
      turnMoves: 0,
      movesPerTurn: RELAY_MOVES_PER_TURN,
      isInitiator: Boolean(opt.isInitiator),
      blueFreed: false,
    };
    s.relay = relay;

    // 1. 瞬时回放前几棒的落子（逐步校验：必须是当时可放飞的箭，否则判为损坏链接）
    for (const id of history) {
      const arrow = s.arrows.find((a) => a.id === id && a.state === 'idle');
      if (!arrow) {
        relay.reason = 'corrupt';
        break;
      }
      const active = this.getActiveArrows();
      const activeMap = new Map(active.map((a) => [a.id, a]));
      const occ = buildOccupancyGrid(active, s.width, s.height);
      if (!checkArrowEscape(arrow, activeMap, occ, s.width, s.height).ok) {
        relay.reason = 'corrupt';
        break;
      }
      arrow.state = 'gone';
      relay.moves.push(id);
      if (arrow.kind === 'blue') relay.blueFreed = true;
    }
    s.moves = relay.moves.length;
    s.boardRevision = (s.boardRevision || 0) + 1;

    // 2. 判定本设备在这条龙中的角色
    const rec = this._getRelayRecord(chainId);
    let participantCoins = 0;
    if (relay.reason === 'corrupt') {
      relay.role = 'view';
    } else if (relay.blueFreed || relay.status === 'done') {
      relay.status = 'done';
      relay.role = 'view';
      if (rec && rec.turns > 0 && !rec.claimed) {
        participantCoins = this._grantRelayCoins(RELAY_PARTICIPANT_COINS);
        rec.claimed = true;
        this._unlockAchievement('relay_done');
        rec.ts = this._getNowTs();
        this._putRelayRecord(chainId, rec);
        this.persistSave();
      }
    } else if (relay.status === 'failed') {
      relay.role = 'view';
    } else if (rec && rec.turns >= RELAY_MAX_TURNS_PER_DEVICE) {
      relay.role = 'view';
      relay.reason = 'max_turns';
    } else if (rec && rec.turns > 0 && relay.turns <= (rec.lastPc || 0)) {
      relay.role = 'view';
      // 打开的是自己交棒之前的旧链接 → stale；正好是自己刚交出的那一棒 → 等待他人接力
      relay.reason = relay.turns < (rec.lastPc || 0) ? 'stale' : 'wait_others';
    }

    if (relay.role === 'view') {
      s.status = 'relay_view';
      s.hintArrowId = null;
    } else if (this.isNewcomer()) {
      // 新玩家第一次接棒：免费高亮一支「现在就能飞」的最佳箭，先学会规则再合力破阵
      const best = this._bestHint(this.getActiveArrows(), 'free_blue');
      s.hintArrowId = best ? best.id : null;
    }
    relay.newcomer = this.isNewcomer();
    this.emitHud();

    const payload = {
      type: relay.role === 'view' ? 'view' : 'turn_start',
      status: relay.status,
      reason: relay.reason,
      chainId,
      turns: relay.turns,
      myTurnNum: relay.turns + 1,
      totalMoves: relay.moves.length,
      lives: relay.lives,
      coins: participantCoins,
      isInitiator: relay.isInitiator,
      newcomer: relay.newcomer,
      shareOpts: this.getRelayShareOpts(),
    };
    if (relay.role === 'active') {
      this.ui.onToast?.(
        relay.isInitiator
          ? `👥 群接龙已发起！你是第 1 棒：最多放飞 ${RELAY_MOVES_PER_TURN} 支箭，然后交给群友`
          : `👥 你是第 ${relay.turns + 1} 棒！共享 ${relay.lives} 颗心，最多放飞 ${RELAY_MOVES_PER_TURN} 支箭`,
        2800
      );
    }
    this._schedule(() => this.ui.onRelayEvent?.(payload), relay.role === 'view' ? 420 : 0);
  }

  /** 玩家主动「交棒」（至少放飞 1 支后可提前结束本棒） */
  endRelayTurn() {
    const s = this.state;
    const r = s.relay;
    if (!r || r.role !== 'active' || s.status !== 'playing') return false;
    if (r.turnMoves <= 0) {
      this.ui.onToast?.('👥 至少放飞 1 支箭再交棒吧！', 1800);
      return false;
    }
    this._finishRelayTurn('turn_end');
    return true;
  }

  _finishRelayTurn(result) {
    const s = this.state;
    const r = s.relay;
    if (!r || r.role !== 'active') return;
    r.role = 'finished';
    r.turns = Math.min(99, r.turns + 1);
    r.lives = s.lives;
    r.status = result === 'done' ? 'done' : result === 'failed' ? 'failed' : 'active';
    if (result === 'done') s.status = 'victory';
    else if (result === 'failed') s.status = 'gameover';
    else s.status = 'relay_wait';

    const rec = this._getRelayRecord(r.chainId) || { turns: 0, lastPc: 0, claimed: false, ts: 0 };
    rec.turns = Math.min(RELAY_MAX_TURNS_PER_DEVICE, (rec.turns || 0) + 1);
    rec.lastPc = r.turns;
    rec.ts = this._getNowTs();
    let coins = 0;
    if (result === 'done' && !rec.claimed) {
      coins = this._grantRelayCoins(RELAY_FINISH_COINS);
      rec.claimed = true;
    }
    this._recordDailyQuest('relayTurn', 1, 'sum');
    if (result === 'done') this._unlockAchievement('relay_done');
    this._putRelayRecord(r.chainId, rec);
    this.analytics.track(
      'relay_turn',
      { result, chainId: r.chainId, turn: r.turns, moves: r.turnMoves, totalMoves: r.moves.length, lives: r.lives },
      this.save
    );
    this.persistSave();
    this.emitHud();

    const payload = {
      type: result,
      status: r.status,
      chainId: r.chainId,
      turns: r.turns,
      turnMoves: r.turnMoves,
      totalMoves: r.moves.length,
      lives: r.lives,
      parMoves: s.parMoves,
      coins,
      isInitiator: r.isInitiator,
      spec: s.spec,
      fingerprint: s.fingerprint,
      initialBoard: s.initialBoard,
      newcomer: this.isNewcomer(),
      shareOpts: this.getRelayShareOpts(),
    };
    this._schedule(() => this.ui.onRelayEvent?.(payload), result === 'done' ? 520 : 300);
  }

  /** 当前接龙状态的分享参数（交给 share-codec.encodeShareQuery） */
  getRelayShareOpts() {
    const s = this.state;
    const r = s.relay;
    if (!r) return null;
    const spec = this.customSpec || {};
    return {
      mode: 'relay',
      spec: { shapeId: spec.shapeId, difficulty: spec.difficulty, seed: spec.seed },
      rid: r.chainId,
      rmv: r.moves.slice(),
      rlv: r.lives,
      rpc: r.turns,
      rst: r.status === 'done' ? 'd' : r.status === 'failed' ? 'f' : 'a',
    };
  }

  getActiveArrows() {
    return this.state.arrows.filter((a) => a.state === 'idle' || a.state === 'bouncing');
  }

  getCurrentObjective() {
    if (this.state.bonusClearing) return 'clear_all';
    if (this.mode === 'custom' && this.state.spec?.objective) {
      return this.state.spec.objective;
    }
    return MODE_INFO[this.mode]?.objective || 'free_blue';
  }

  getHudSnapshot() {
    const s = this.state;
    const song = this.melody.getCurrentSong();
    const remaining = this.getActiveArrows().length;
    const clearedCount = this.getClearedCampaignCount();
    const todayKey = this._getTodayKey();
    const weekKey = this._getWeekKey();
    const dailyRec = this.save.completed[`daily:daily-${todayKey}`] || null;
    const endgameRec = this.save.completed[`endgame:endgame-${todayKey}`] || null;
    const weeklyRec = this.save.completed[`weekly:weekly-${weekKey}`] || null;
    const diffTier = s.spec?.diffTier || formatDifficultyTier(s.spec?.difficulty || 1.0);
    const phraseProgress = this.melody.getPhraseProgress();
    const dq = this.getDailyQuestStatuses();
    const claimableQuests = dq.items.filter((it) => it.done && !it.claimed).length + (dq.canClaimBonus ? 1 : 0);
    const towerInfo = this.getTowerState();
    const seasonInfo = this.getSeasonState();
    const ticketsInfo = this.getDailyTicketsState();
    const sm = s.seasonMatch;
    const totalArrowsAll = Math.max(1, s.arrows.length);
    const clearedRatio = Math.max(0, Math.min(1, (totalArrowsAll - remaining) / totalArrowsAll));

    return {
      mode: this.mode,
      modeInfo: MODE_INFO[this.mode] || MODE_INFO.classic,
      levelIdx: this.levelIdx,
      maxUnlockedIdx: this.getMaxUnlockedIdx(this.mode),
      canGoNext: s.journey
        ? !s.isShareChallenge && s.journey.stepIdx < this.getJourneyCleared()
        : !isCampaignMode(this.mode) || (!s.isShareChallenge && this.isLevelUnlocked(this.mode, this.levelIdx + 1)),
      isShareChallenge: Boolean(s.isShareChallenge),
      challengeMeta: s.challengeMeta || null,
      isOnboarding: this.mode === 'classic' && this.levelIdx === 0 && clearedCount === 0 && s.moves < 2,
      showL1HealthNotice: this.mode === 'classic' && this.levelIdx === 0 && clearedCount === 0 && !s.isShareChallenge,
      shouldAutoEnterFirstLevel: this.shouldAutoEnterFirstLevel(),
      dailyCompletedToday: Boolean(dailyRec),
      dailyTodayRecord: dailyRec,
      endgameCompletedToday: Boolean(endgameRec),
      moveLimit: Number(s.moveLimit) || 0,
      maxLives: Number(s.maxLives) || 3,
      bossState: s.bossState ? { ...s.bossState } : null,
      towerSynergies: (s.towerSynergies || []).slice(),
      companion: this.getCompanionState(),
      pavilion: this.getPavilionState(),
      weeklyCompletedThisWeek: Boolean(weeklyRec),
      weeklyRecord: weeklyRec,
      canRepairStreak: this.canRepairYesterdayStreak(),
      streakRepairsLeft: Math.max(0, MAX_WEEKLY_STREAK_REPAIRS - this.getWeeklyStreakRepairsUsed()),
      clockRolledBack: this.isClockRolledBack(),
      canCheckinToday: this.canClaimDailyCheckin(),
      checkinStreak: this.save.checkin?.streak || 0,
      winStreak: {
        current: this.save.winStreak?.current || 0,
        best: this.save.winStreak?.best || 0,
      },
      preChargeApplied: s.preChargeApplied || 0,
      totalParCrowns: this.getTotalParCrowns(),
      dailyQuestClaimable: claimableQuests,
      tower: towerInfo,
      season: seasonInfo,
      tickets: ticketsInfo,
      activeTicketBuff: s.activeTicketBuff || null,
      ticketShieldReady: Boolean(s.ticketShieldReady),
      seasonMatch: sm
        ? {
            rivalName: sm.ghost.name,
            rivalBadge: sm.ghost.badge,
            rivalRankLabel: sm.ghost.rankLabel,
            rivalProgress: Math.max(0, Math.min(1, sm.rivalProgress || 0)),
            playerProgress: clearedRatio,
            timeLeft: Math.max(0, Number(sm.timeLeft) || 0),
            timeLimitSec: Number(sm.timeLimitSec) || 85,
            promoActive: Boolean(sm.promoBefore),
            promoWins: sm.promoBefore ? sm.promoBefore.wins : 0,
            promoLosses: sm.promoBefore ? sm.promoBefore.losses : 0,
          }
        : null,
      bestRush: this.save.bestRush || 0,
      bestRushScore: this.save.bestRushScore || 0,
      towerFloor: s.towerFloor || 0,
      towerShieldReady: Boolean(s.towerShieldReady),
      towerBlessings: (s.towerBlessings || []).map((id) => getBlessingById(id)).filter(Boolean),
      eagleEyeRemainingSec: Math.max(0, Number(s.eagleEyeRemainingSec) || 0),
      initialBoard: s.initialBoard || null,
      coins: this.save.coins || 0,
      arrowSkin: this.save.arrowSkin || 'classic',
      totalStars: this.getTotalStars(),
      remainingHints: this.getRemainingHints(),
      isFreeOnboardingHints: this.mode === 'classic' && this.levelIdx < 5,
      failAssistActive: Boolean(s.failAssistActive),
      failAssistShieldLeft: Number(s.failAssistShieldLeft) || 0,
      isMusicalGift: Boolean(s.spec?.giftSongId),
      giftSongId: s.spec?.giftSongId || null,
      giftMessage: s.spec?.giftSongId ? getSafeGiftMessage(s.spec.giftMsgId ?? 0) : null,
      zenStage: this.zenStage || 0,
      zenClearedSession: this.zenClearedSession || 0,
      discoveredShapeCount: this.save.discoveredShapes?.length || 0,
      totalShapes: ALL_SHAPE_IDS.length,
      monthTitle: this.getMonthlyCalendarSummary().earnedTitle || '',
      unlocks: this.getUnlockState(),
      diffTier,
      phraseProgress,
      paused: this.paused,
      spec: s.spec,
      shape: s.shape,
      objective: this.getCurrentObjective(),
      totalArrows: s.arrows.length,
      remainingArrows: remaining,
      fingerprint: s.fingerprint,
      lives: s.lives,
      moves: s.moves,
      parMoves: s.parMoves,
      combo: s.combo,
      maxCombo: s.maxCombo,
      bonusClearing: s.bonusClearing,
      showSightlines: s.showSightlines,
      toolMode: s.toolMode,
      reverseCharges: s.reverseCharges,
      undoCharges: s.undoCharges,
      canUndo: s.undoCharges > 0 && s.undoStack.length > 0 && s.status === 'playing',
      harmonyCharge: Math.round(s.harmonyCharge),
      chordReady: s.chordReady,
      concertScore: s.concertScore,
      onBeatCount: s.onBeatCount,
      perfectCount: s.perfectCount || 0,
      goodCount: s.goodCount || 0,
      zoomPercent: Math.round((this.renderer.targetZoom ?? this.renderer.zoom) * 100),
      isPannedOrZoomed:
        (this.renderer.targetZoom ?? this.renderer.zoom) > 1.02 ||
        Math.abs(this.renderer.targetPanX ?? this.renderer.panX) > 4 ||
        Math.abs(this.renderer.targetPanY ?? this.renderer.panY) > 4,
      rushTimeLeft: this.rushTimeLeft,
      rushScore: this.rushScore,
      rushStage: this.rushStage,
      clearedCount,
      themeId: THEME_ORDER[this.themeIdx],
      themeName: THEMES[THEME_ORDER[this.themeIdx]].name,
      muted: Boolean(this.save.muted),
      settings: { ...this.save.settings },
      songMode: this.melody.mode,
      songId: song.id,
      songName: song.name,
      songShortName: song.shortName,
      songOrigin: song.origin,
      songBpm: song.bpm || 100,
      timbreOverride: this.save.settings?.timbreOverride || 'auto',
      musicTier: s.musicTier,
      musicPulse: s.musicPulse,
      feverActive: s.musicTier >= 3,
      tapsPerSec: this.melody.tapsPerSec,
      lastMusicEvent: s.lastMusicEvent,
      achievementsCount: this.save.achievements.length,
      achievementsTotal: ACHIEVEMENTS.length,
      stats: this.save.stats,
      status: s.status,
      idleNudge: Boolean(s.idleNudge),
      journey: s.journey || null,
      journeyCleared: this.getJourneyCleared(),
      journeyBlock: s.journey ? getJourneyBlockProgress(s.journey.stepIdx) : null,
      echo: s.echo
        ? {
            total: s.echo.total,
            played: Math.max(0, Math.min(s.echo.total, (s.nextPitchOrder || 1) - 1)),
            nextOrder: s.nextPitchOrder || 1,
            demoActive: Boolean(s.echo.demoActive),
            replaysLeft: s.echo.replaysLeft,
            songName: s.echo.songName,
            wrongNotes: s.echo.wrongNotes || 0,
            waitingIntro: Boolean(s.pendingMechanicIntro),
          }
        : null,
      relay: s.relay
        ? {
            chainId: s.relay.chainId,
            role: s.relay.role,
            status: s.relay.status,
            reason: s.relay.reason,
            turns: s.relay.turns,
            myTurnNum: s.relay.role === 'active' ? s.relay.turns + 1 : s.relay.turns,
            turnMoves: s.relay.turnMoves,
            movesPerTurn: s.relay.movesPerTurn,
            turnMovesLeft: Math.max(0, s.relay.movesPerTurn - s.relay.turnMoves),
            totalMoves: s.relay.moves.length,
            lives: s.lives,
            canEndTurn: s.relay.role === 'active' && s.relay.turnMoves > 0 && s.status === 'playing',
            newcomer: Boolean(s.relay.newcomer),
          }
        : null,
    };
  }

  emitHud() {
    this._renderDirty = true;
    this.ui.onHud?.(this.getHudSnapshot());
  }

  /**
   * 🔋 空闲渲染节流：玩家思考时棋盘完全静止（无飞箭、特效、闪烁、相机动画、示范、节拍），
   * 静止 1.2 秒后画布降到约 15fps 重绘（呼吸光等慢动画依旧顺滑），任何状态 / 相机 / 尺寸变化立即恢复满帧。
   * 解谜游戏大部分时间在「看」，可显著降低手机发热与耗电。
   * @returns {number|null} 需要重绘时返回传给 renderer 的 dt，否则 null
   */
  _frameRenderDt(dt) {
    const s = this.state;
    const r = this.renderer;
    const sig = typeof r.getViewSignature === 'function' ? r.getViewSignature() : '';
    const viewChanged = sig !== this._lastViewSig;
    this._lastViewSig = sig;
    let busy = viewChanged || this._renderDirty || !this.idleThrottleEnabled;
    this._renderDirty = false;
    if (!busy) {
      busy =
        s.enterAge < 0.4 ||
        s.effects.length > 0 ||
        s.isConcert ||
        (s.musicPulse || 0) > 0.02 ||
        (s.feverGuideTimer || 0) > 0 ||
        Boolean(s.echo && s.echo.demoActive) ||
        s.arrows.some((a) => a.state === 'exiting' || a.state === 'bouncing' || a.flashTimer > 0);
    }
    if (busy) {
      this._idleSec = 0;
      this._idleRenderAcc = 0;
      return dt;
    }
    this._idleSec = (this._idleSec || 0) + dt;
    if (this._idleSec < 1.2) return dt;
    this._idleRenderAcc = (this._idleRenderAcc || 0) + dt;
    if (this._idleRenderAcc < 1 / 15) return null;
    const acc = this._idleRenderAcc;
    this._idleRenderAcc = 0;
    return acc;
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    this._syncAmbientAudio();
    // 🎧 示范进行中被暂停（切后台 / 弹窗）：作废这次示范，恢复后免费重放，避免玩家错过旋律
    const echo = this.state?.echo;
    if (this.paused && echo && echo.demoActive) {
      echo.demoActive = false;
      echo.demoToken = (echo.demoToken || 0) + 1;
      if (echo.demoManual) echo.replaysLeft++;
      echo.demoManual = false;
      echo.autoDemoPending = true;
      echo.demoWait = 0;
      this.emitHud();
    }
  }

  /** 输入被忽略时的轻提示（节流，避免「点了没反应」的困惑） */
  _ignoredInputFeedback(text, key = 'default') {
    const now = Date.now();
    if (!this._ignoredFeedbackAt) this._ignoredFeedbackAt = {};
    if (now - (this._ignoredFeedbackAt[key] || 0) < 1600) return;
    this._ignoredFeedbackAt[key] = now;
    this.ui.onToast?.(text, 1500);
  }

  _pushUndoSnapshot() {
    const s = this.state;
    const dq = this.save.dailyQuests?.progress ? { ...this.save.dailyQuests.progress } : {};
    const snap = {
      moves: s.moves,
      reverseCharges: s.reverseCharges,
      harmonyCharge: s.harmonyCharge,
      chordReady: s.chordReady,
      concertScore: s.concertScore,
      onBeatCount: s.onBeatCount,
      perfectCount: s.perfectCount || 0,
      goodCount: s.goodCount || 0,
      nextPitchOrder: s.nextPitchOrder || 1,
      pitchBonusEarned: s.pitchBonusEarned || 0,
      bossCounter: s.bossState ? s.bossState.counter : null,
      noteCursor: this.melody.noteCursor,
      recordedNotesLen: this.melody.recordedNotes.length,
      statsSnap: {
        totalArrowsCleared: this.save.stats.totalArrowsCleared || 0,
        bombsDefused: this.save.stats.bombsDefused || 0,
        chimesTriggered: this.save.stats.chimesTriggered || 0,
        pitchCombos: this.save.stats.pitchCombos || 0,
      },
      questProgressSnap: dq,
      arrows: s.arrows.map((a) => ({
        id: a.id,
        kind: a.kind,
        pairId: a.pairId,
        iceCount: a.iceCount || 0,
        bombFuse: a.bombFuse || 0,
        keyUnlocked: a.keyUnlocked,
        gatePhase: a.gatePhase,
        gateUnlocked: Boolean(a.gateUnlocked),
        mistCovered: Boolean(a.mistCovered),
        _pitchCoinGranted: Boolean(a._pitchCoinGranted),
        state: a.state === 'exiting' || a.state === 'gone' ? 'gone' : 'idle',
        cells: a.cells.map((c) => [c[0], c[1]]),
      })),
    };
    s.undoStack.push(snap);
    if (s.undoStack.length > 10) s.undoStack.shift();
  }

  /** 点击棋盘局部坐标 (localX, localY) */
  /**
   * 👆 长按预览：显示这支箭的飞行路线——畅通时绿色虚线直达边缘，被挡时红线止于第一支挡路箭并圈出它；
   * 冰封 / 上锁 / 双子另一支被挡也会给出原因。不消耗步数与红心，松手即消失；按住滑动可连续查看。
   * @returns {boolean} 是否命中可预览的箭
   */
  previewArrowAtLocal(localX, localY) {
    const s = this.state;
    if (s.status !== 'playing' || (s.echo && s.echo.demoActive)) return false;
    const arrow = this.renderer.hitTestLocal(localX, localY, s.arrows);
    if (!arrow || arrow.state !== 'idle') {
      if (s.preview) {
        s.preview = null;
        this._renderDirty = true;
      }
      return false;
    }
    if (s.preview && s.preview.arrowId === arrow.id) return true;
    const active = this.getActiveArrows();
    const res = checkArrowEscape(
      arrow,
      new Map(active.map((a) => [a.id, a])),
      buildOccupancyGrid(active, s.width, s.height),
      s.width,
      s.height,
      s.moves
    );
    s.preview = {
      arrowId: arrow.id,
      ok: Boolean(res.ok),
      reason: res.reason,
      blockerId: Number.isInteger(res.blockerId) && res.blockerId >= 0 ? res.blockerId : null,
      hitCell: res.hitCell || null,
      twinId: res.twinId != null ? res.twinId : null,
    };
    this._renderDirty = true;
    this.haptic.light?.();
    if (!this.save.stats.previewUsed) {
      this.save.stats.previewUsed = 1;
      this.persistSave();
    }
    const why = arrow.mistCovered
      ? '🌫 迷雾暗箭：放飞周边 2 格内任意箭即可吹散云雾'
      : res.reason === 'pierce'
        ? '🌀 穿云破障：可穿透前方 1 支阻挡直飞并融冰 -2!'
        : res.reason === 'ice'
          ? `❄ 冰封中：再放飞 ${res.iceCount} 支其它箭即可解冻`
          : res.reason === 'locked'
            ? '🔒 上锁中：先放飞对应的钥匙箭'
            : res.reason === 'gate_closed'
              ? `🚧 节拍闸门关闭：须在${res.gatePhase === 'odd' ? '单数' : '双数'}步通行`
              : res.reason === 'twin_blocked'
            ? '👯 双子箭的另一支前方被挡住了'
            : '';
    if (why) this._ignoredInputFeedback(why, `preview_${res.reason}`);
    return true;
  }

  clearArrowPreview() {
    if (this.state && this.state.preview) {
      this.state.preview = null;
      this._renderDirty = true;
    }
  }

  /** 非对局状态下点棋盘的反馈（接龙等待 / 只读回放），其余状态保持静默 */
  _nonPlayingTapFeedback() {
    const st = this.state.status;
    if (st === 'relay_wait') {
      this._ignoredInputFeedback('👥 本棒已交出：点「分享」把接龙发到群里，等群友接力', 'relay');
    } else if (st === 'relay_view') {
      const r = this.state.relay;
      this._ignoredInputFeedback(
        r && r.status === 'active' ? '👥 这一棒还轮不到你：等群友接过后再打开最新链接' : '👥 这条龙已结束，可在首页发起一条新接龙',
        'relay'
      );
    }
  }

  tapAtLocal(localX, localY) {
    if (this.state.status !== 'playing') {
      this._nonPlayingTapFeedback();
      return;
    }
    const hit = this.renderer.hitTestLocal(localX, localY, this.state.arrows);
    if (hit) this.handleArrowTap(hit);
  }

  /** 开始一次拨弦扫箭手势 */
  beginStrum(localX = null, localY = null) {
    this._strumCountInGesture = 0;
    this._lastStrumBounceId = null;
    this._lastStrumPos = localX != null && localY != null ? { x: localX, y: localY } : null;
  }

  /**
   * ✋ 方向拨弦（Directional Swipe-to-Strum，P0-1 核心修复！）：
   * - 正常解谜期：手指滑动方向必须与箭头飞行方向基本一致（cosθ ≥ 0.52）才能拨弦放飞；
   *   若顺着受阻箭方向强行拨扫（cosθ ≥ 0.68），同样触发公平碰撞扣心（单次手势同箭不重复误伤），彻底杜绝「乱划全屏自动三星」漏洞！
   * - 蓝箭脱困后的「继续清场 (bonusClearing)」阶段：开放畅快全向自由扫弦，尽享解压演奏！
   */
  sweepAtLocal(localX, localY) {
    const s = this.state;
    if (s.status !== 'playing' || s.toolMode === 'reverse' || this.save.settings.strumEnabled === false) {
      return false;
    }

    const prev = this._lastStrumPos;
    this._lastStrumPos = { x: localX, y: localY };

    const vx = prev ? localX - prev.x : 0;
    const vy = prev ? localY - prev.y : 0;
    const moveDist = Math.hypot(vx, vy);
    const ux = moveDist > 1e-4 ? vx / moveDist : 0;
    const uy = moveDist > 1e-4 ? vy / moveDist : 0;
    const isFreeBonusStrum = Boolean(s.bonusClearing);

    // 正常解谜期必须有明确方向矢量，防止静止抖动或盲划
    if (!isFreeBonusStrum && moveDist < 5) {
      return false;
    }

    // 按步长插值采样，防止快速滑屏跨越箭身
    const samplePts = [];
    if (prev && moveDist > 0) {
      const stepPx = Math.max(7, this.renderer.cellSize * 0.35);
      const steps = Math.min(18, Math.max(1, Math.ceil(moveDist / stepPx)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        samplePts.push([prev.x + vx * t, prev.y + vy * t]);
      }
    } else {
      samplePts.push([localX, localY]);
    }

    s.strumTrail.push({ x: localX, y: localY, age: 0 });
    if (s.strumTrail.length > 26) s.strumTrail.shift();

    let launchedAny = false;
    for (const [px, py] of samplePts) {
      if (s.status !== 'playing') break;
      const hit = this.renderer.hitTestLocal(px, py, s.arrows, 0.44);
      if (!hit || hit.state !== 'idle') continue;
      // 🎧 听音复刻：示范中不响应；拨弦扫过乱序音符箭直接跳过（不扣心、不误奏）
      if (s.echo && !s.bonusClearing && (s.echo.demoActive || (hit.kind === 'pitch' && hit.pitchOrder !== s.nextPitchOrder))) {
        continue;
      }

      const [adx, ady] = getDirection(hit);
      const dirDot = ux * adx + uy * ady;

      // 方向匹配校验：正常游玩必须顺着箭头方向拨弦（约 ±58° 以内）
      if (!isFreeBonusStrum && dirDot < 0.52) continue;

      const active = this.getActiveArrows();
      const activeMap = new Map(active.map((a) => [a.id, a]));
      const occ = buildOccupancyGrid(active, s.width, s.height);
      const check = checkArrowEscape(hit, activeMap, occ, s.width, s.height, s.moves);
      if (!check.ok) {
        // 正常解谜期若顺着受阻箭方向精准强拨，触发公平阻挡反馈（避免乱划清屏作弊）
        if (!isFreeBonusStrum && check.reason === 'blocked' && dirDot >= 0.68 && this._lastStrumBounceId !== hit.id) {
          this._lastStrumBounceId = hit.id;
          this.triggerBlockedBounce(hit, check, false);
          break;
        }
        continue;
      }

      launchedAny = true;
      s.onboardingStrumDone = true;
      this._strumCountInGesture++;
      if (this._strumCountInGesture > this.save.stats.maxStrumEver) {
        this.save.stats.maxStrumEver = this._strumCountInGesture;
      }
      this._recordDailyQuest('maxStrum', this._strumCountInGesture, 'max');
      this.launchArrowEscape(hit, activeMap, { isStrum: true, escapeCheck: check });

      if (this._strumCountInGesture === 4) {
        const [hx, hy] = getHead(hit);
        this.spawnFloatText(hx, hy, '🎸 拨弦连扫 ×4!', '#2563EB');
        this._unlockAchievement('strum_4');
      }
    }
    return launchedAny;
  }

  endStrum() {
    this._strumCountInGesture = 0;
    this._lastStrumPos = null;
    this._lastStrumBounceId = null;
  }

  hoverAtLocal(localX, localY) {
    if (this.state.status !== 'playing') {
      this.state.hoveredId = null;
      return false;
    }
    const hit = this.renderer.hitTestLocal(localX, localY, this.state.arrows);
    this.state.hoveredId = hit ? hit.id : null;
    return Boolean(hit);
  }

  handleArrowTap(arrow) {
    if (!arrow) return;
    if (this.state.status !== 'playing') {
      this._nonPlayingTapFeedback();
      return;
    }
    if (arrow.state !== 'idle') return;
    const wasHintedArrow = this.state.hintArrowId != null && this.state.hintArrowId === arrow.id;
    const echo = this.state.echo;
    if (echo && !this.state.bonusClearing) {
      if (echo.demoActive) {
        // 示范中只听不动
        this._ignoredInputFeedback('🎧 正在示范，先听完这一句～', 'echo_demo');
        return;
      }
      if (arrow.kind === 'pitch' && arrow.pitchOrder !== this.state.nextPitchOrder && this.state.toolMode !== 'reverse') {
        this.state.hintArrowId = null;
        this._onEchoWrongNote(arrow);
        return;
      }
    }
    this.state.hintArrowId = null;

    if (this.state.toolMode === 'reverse') {
      this.applyReverseTool(arrow);
      return;
    }

    const active = this.getActiveArrows();
    const activeMap = new Map(active.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(active, this.state.width, this.state.height);
    const check = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height, this.state.moves);

    if (check.ok) {
      this.launchArrowEscape(arrow, activeMap, { wasHintedArrow, escapeCheck: check });
    } else if (check.reason === 'gate_closed') {
      arrow.flashTimer = 0.28;
      arrow.flashColor = '#F43F5E';
      if (arrow.mistCovered) arrow.mistCovered = false;
      this.audio.playBlocked?.();
      this.haptic.light?.();
      const mid = arrow.cells[Math.floor(arrow.cells.length / 2)];
      this.spawnFloatText(mid[0], mid[1], `🚧 ${check.gatePhase === 'odd' ? '单数' : '双数'}步开闸!`, '#E11D48');
    } else if (check.reason === 'ice') {
      arrow.flashTimer = 0.25;
      arrow.flashColor = '#38BDF8';
      this.audio.playIceCrack?.(false);
      this.haptic.light?.();
      const mid = arrow.cells[Math.floor(arrow.cells.length / 2)];
      this.spawnFloatText(mid[0], mid[1], `❄ 还需 ${arrow.iceCount} 步破冰`, '#0284C7');
    } else if (check.reason === 'locked') {
      arrow.flashTimer = 0.28;
      arrow.flashColor = '#F59E0B';
      const keyArrow = activeMap.get(arrow.pairId);
      if (keyArrow) {
        keyArrow.flashTimer = 0.45;
        keyArrow.flashColor = '#F59E0B';
      }
      this.audio.playBlocked?.();
      this.haptic.light?.();
      const mid = arrow.cells[Math.floor(arrow.cells.length / 2)];
      this.spawnFloatText(mid[0], mid[1], '🔒 先放飞金钥箭!', '#D97706');
    } else if (check.reason === 'twin_blocked') {
      const partner = activeMap.get(check.twinId);
      if (partner && partner.state === 'idle') {
        this.triggerBlockedBounce(partner, check, true);
      } else {
        this.triggerBlockedBounce(arrow, check, false);
      }
    } else {
      if (arrow.mistCovered) {
        arrow.mistCovered = false;
        this.state.boardRevision = (this.state.boardRevision || 0) + 1;
      }
      this.triggerBlockedBounce(arrow, check, false);
    }
  }

  applyReverseTool(arrow) {
    if (this.state.reverseCharges <= 0) return;
    const active = this.getActiveArrows();
    const validation = validateReverseMove(active, arrow.id, this.state.width, this.state.height);
    if (!validation.ok) {
      arrow.flashTimer = 0.32;
      arrow.flashColor = '#EF4444';
      this.audio.playBlocked?.();
      this.haptic.medium?.();
      const [hx, hy] = getHead(arrow);
      this.spawnFloatText(
        hx,
        hy,
        validation.reason === 'self_block' ? '⚠ 反转会撞自身' : '⚠ 反转将死锁 · 已保护',
        '#DC2626'
      );
      return;
    }

    this._pushUndoSnapshot();
    arrow.cells = arrow.cells.slice().reverse();
    arrow.mistCovered = false;
    arrow._simplifiedGrid = null;
    arrow._badgeAnchor = null;
    this.state.boardRevision = (this.state.boardRevision || 0) + 1;
    this.state.reverseCharges--;
    this.state.toolMode = 'normal';
    this._refreshOnboardingGuide();
    this.audio.playReverse?.();
    this.haptic.medium?.();

    const [hx, hy] = getHead(arrow);
    this.spawnRing(hx, hy, '#8B5CF6', 1.15);
    this.spawnSparks(hx, hy, '#A78BFA', 10);
    const activeAfter = this.getActiveArrows();
    const activeMap = new Map(activeAfter.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(activeAfter, this.state.width, this.state.height);
    const nowFree = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height, this.state.moves).ok;
    this.spawnFloatText(hx, hy, nowFree ? '🔄 反转畅通!' : '🔄 已反转', '#7C3AED');
    this.emitHud();
  }

  launchArrowEscape(arrow, activeMap, options = {}) {
    const s = this.state;
    const now = this.nowSec;
    const activeBeforeList =
      !options.isChordBurst && !options.freeMove && !s.bonusClearing ? this.getActiveArrows() : null;
    const beforeFreeIds = activeBeforeList
      ? new Set(getFreeArrows(activeBeforeList, s.width, s.height, s.moves).map((a) => a.id))
      : null;
    const seasonMut =
      this.mode === 'season' && !s.isShareChallenge
        ? s.spec?.seasonMutator || getSeasonMeta(s.seasonMatch?.seasonKey || this._getSeasonKey()).mutator
        : null;

    if (!options.skipUndo) {
      this._pushUndoSnapshot();
    }

    const comboWin = this.getComboWindowSec();
    if (now - s.lastEscapeTime <= comboWin) s.combo++;
    else s.combo = 1;
    s.lastEscapeTime = now;
    if (s.combo > s.maxCombo) s.maxCombo = s.combo;
    if (s.combo > this.save.stats.maxComboEver) {
      this.save.stats.maxComboEver = s.combo;
    }
    this._recordDailyQuest('maxCombo', s.combo, 'max');
    if (!options.freeMove) {
      s.moves++;
    }
    s.lastMoveElapsed = s.elapsedSec;
    if (s.idleNudge) s.idleNudge = false;

    const launching = [arrow];
    if (arrow.kind === 'twin' && arrow.pairId != null && activeMap.has(arrow.pairId)) {
      const partner = activeMap.get(arrow.pairId);
      if (partner.state === 'idle') launching.push(partner);
    }

    let freedBlue = false;
    let firedChime = false;
    for (const a of launching) {
      if (a.kind === 'blue') freedBlue = true;
      if (a.kind === 'chime') firedChime = true;
      if (a.kind === 'bomb') {
        this.save.stats.bombsDefused++;
        if (this.save.stats.bombsDefused >= 10) this._unlockAchievement('bomb_defuser');
      }
      // 🎼 音高箭：按 1→2→3 顺序放飞触发音阶连奏奖励（P0 修复：仅暂存 pitchBonusEarned，必须真正首通结算才入账 save.coins，彻底杜绝重开无限刷币！）
      if (a.kind === 'pitch') {
        const [phx, phy] = getHead(a);
        const curKey = s.spec ? `${this.mode}:${s.spec.id}` : '';
        const canPitchCoin =
          !s.echo &&
          this.mode !== 'custom' &&
          this.mode !== 'tower' &&
          !s.isShareChallenge &&
          !this.save.completed[curKey] &&
          !a._pitchCoinGranted;
        if (s.echo && !s.bonusClearing && a.pitchOrder === s.nextPitchOrder) {
          s.nextPitchOrder++;
          this.spawnRing(phx, phy, '#06B6D4', 1.9, 2.6);
          this.spawnFloatText(phx, phy - 0.35, `♪ ${a.pitchOrder}/${s.echo.total}`, '#0284C7');
        } else if (a.pitchOrder === s.nextPitchOrder) {
          s.nextPitchOrder++;
          s.harmonyCharge = Math.min(100, s.harmonyCharge + 20);
          this.save.stats.pitchCombos = (this.save.stats.pitchCombos || 0) + 1;
          this.spawnRing(phx, phy, '#06B6D4', 1.8, 2.6);
          if (canPitchCoin) {
            a._pitchCoinGranted = true;
            s.pitchBonusEarned = (s.pitchBonusEarned || 0) + 5;
            this.spawnFloatText(phx, phy - 0.35, `🎼 音阶 ${a.pitchOrder} · 首通+5♪`, '#0284C7');
          } else {
            this.spawnFloatText(phx, phy - 0.35, `🎼 音阶 ${a.pitchOrder} · 共鸣+20%`, '#0284C7');
          }
        } else {
          this.spawnFloatText(phx, phy - 0.35, `♪ 音高 ${a.pitchOrder}`, '#0EA5E9');
        }
      }
    }

    // 立体声声像位置 [-0.65, +0.65]：棋盘左侧偏左耳，右侧偏右耳！
    const [headX0] = getHead(arrow);
    const pan = ((headX0 + 0.5) / Math.max(1, s.width) - 0.5) * 1.25;

    const prevTier = s.musicTier;
    const musicEvt = this.melody.nextEvent(now, s.combo, freedBlue, {
      pan,
      forceRich: Boolean(options.isChordBurst || firedChime),
      comboWindow: Math.max(comboWin, 2.6),
      beatClockSec: s.isConcert ? s.elapsedSec : now,
    });
    s.musicTier = musicEvt.tier;
    s.musicPulse = 1.0;
    s.lastMusicEvent = musicEvt;
    this._recordSongPlayed(musicEvt.songId);
    if (s.echo && !s.bonusClearing) {
      // 🎧 听音复刻：音符箭奏出乐句里的那个音；普通开路箭只发出轻柔的低音拨弦，绝不干扰耳朵记谱
      const pitchArrow = launching.find((a) => a.kind === 'pitch');
      if (pitchArrow) {
        this._playEchoNote((pitchArrow.pitchOrder || 1) - 1, getHead(pitchArrow), 1.15);
      } else if (typeof this.audio.playEchoNote === 'function') {
        this.audio.playEchoNote(midiToHz((s.echo.phrase[0] || 60) - 12), 'harp', pan, 0.35);
      } else {
        this.audio.playMelodyNote?.({ ...musicEvt, harmonyHz: [], sparkleHz: null, tier: 0 }, false);
      }
    } else {
      this.audio.playMelodyNote?.(musicEvt, freedBlue);
    }
    this.haptic.light?.();

    // 统计、每日悬赏与成就
    this.save.stats.totalArrowsCleared += launching.length;
    this._recordDailyQuest('arrows', launching.length, 'sum');
    if (this.save.stats.totalArrowsCleared >= 100) this._unlockAchievement('arrows_100');
    if (this.save.stats.totalArrowsCleared >= 1000) this._unlockAchievement('arrows_1000');
    if (musicEvt.tier >= 3) this._unlockAchievement('combo_8');
    if (s.combo >= 15) this._unlockAchievement('combo_15');

    // 共鸣能量充能（Classic 前 3 关 ×2 爽感加速 + 试炼塔「疾风拨弦」×1.35 + Fever Tier3 +5%！）
    if (!options.isChordBurst) {
      let gain =
        (firedChime ? 28 : musicEvt.tier >= 2 ? 18 : 13) +
        (s.isConcert && musicEvt.beatGrade === 'perfect' ? 10 : s.isConcert && musicEvt.beatGrade === 'good' ? 5 : 0) +
        (musicEvt.tier >= 3 ? 5 : 0);
      if (this.mode === 'classic' && this.levelIdx <= 2 && !s.isShareChallenge) {
        gain = Math.round(gain * 2);
      } else if (this._hasTowerBlessing('strum_wind')) {
        gain = Math.round(gain * 1.35);
      }
      if (seasonMut && seasonMut.id === 'harmony_surge') {
        gain = Math.round(gain * 1.3);
      } else if (seasonMut && seasonMut.id === 'chime_double' && firedChime) {
        gain += 15;
      }
      if (s.relay || (s.echo && !s.bonusClearing)) gain = 0; // 接龙/复刻不开放共鸣齐飞（逐支计数 / 不打乱听音）
      s.harmonyCharge = Math.min(100, s.harmonyCharge + gain);
      if (s.harmonyCharge >= 100 && !s.chordReady) {
        s.chordReady = true;
        const [hx, hy] = getHead(arrow);
        this.spawnFloatText(hx, hy - 0.8, '✨ 共鸣已满!', '#2563EB');
      }
    }

    // 音律乐章实时计分与精准三档踩拍判定（PERFECT / GOOD / MISS）
    if (s.isConcert) {
      const [hx, hy] = getHead(arrow);
      let beatBonus = 1.0;
      if (musicEvt.beatGrade === 'perfect') {
        beatBonus = 2.0;
        s.onBeatCount++;
        s.perfectCount = (s.perfectCount || 0) + 1;
        this.spawnFloatText(hx, hy - 0.55, '♪ PERFECT', '#EC4899');
        this.spawnRing(hx, hy, '#EC4899', 1.6, 2.2);
      } else if (musicEvt.beatGrade === 'good') {
        beatBonus = 1.4;
        s.onBeatCount++;
        s.goodCount = (s.goodCount || 0) + 1;
        this.spawnFloatText(hx, hy - 0.55, '♪ GOOD', '#0EA5E9');
      }
      s.concertScore += Math.round((100 + s.combo * 15) * beatBonus);
    }

    // 改用棋盘内轻盈浮字反馈合奏升级，杜绝频繁弹窗遮挡底部说明条！
    if (musicEvt.tier === 2 && prevTier < 2) {
      const [hx, hy] = getHead(arrow);
      this.spawnFloatText(hx, hy - 0.9, '🎵 华彩和声!', '#8B5CF6');
    } else if (musicEvt.tier === 3 && prevTier < 3) {
      const [hx, hy] = getHead(arrow);
      this.spawnFloatText(hx, hy - 0.9, '✨ 音律狂想!', '#D97706');
    }

    for (const a of launching) {
      a.state = 'exiting';
      a.slideOffset = 0;
      const distOut = Math.max(s.width, s.height) + a.cells.length + 5;
      a.exitTarget = distOut;
      a.exitSpeed = Math.max(24, distOut * 1.65);
      a.exitProgress = 0;
      a.exitTrailColor =
        a.kind === 'blue'
          ? '#3B82F6'
          : a.kind === 'chime'
            ? '#FACC15'
            : musicEvt.tier >= 2
              ? musicEvt.noteColor
              : null;

      const [hx, hy] = getHead(a);
      const sparkColor =
        a.kind === 'blue'
          ? '#3B82F6'
          : a.kind === 'key' || a.kind === 'chime'
            ? '#F59E0B'
            : a.kind === 'twin'
              ? '#8B5CF6'
              : musicEvt.tier >= 2
                ? musicEvt.noteColor
                : '#64748B';
      this.spawnSparks(hx, hy, sparkColor, a.kind === 'blue' || a.kind === 'chime' ? 18 : musicEvt.tier >= 2 ? 9 : 6);

      if (musicEvt.tier >= 1 || a.kind === 'blue' || a.kind === 'chime' || options.isStrum) {
        this.spawnMusicNote(hx, hy, musicEvt);
      }
      if ((musicEvt.isPhrasePeak && musicEvt.tier >= 2) || musicEvt.tier >= 3) {
        this.spawnRing(hx, hy, musicEvt.noteColor, musicEvt.tier >= 3 ? 2.1 : 1.5, 2.2);
      }
      if (a.kind === 'blue') {
        this.spawnRing(hx, hy, '#2D85F5', 2.0, 2.8);
      }
      if (a.kind === 'chime') {
        this.spawnRing(hx, hy, '#FACC15', 3.4, 3.2);
        this.spawnFloatText(hx, hy, '🔔 清音共鸣! 冰-2 弹+2', '#CA8A04');
        this.audio.playChimeWave?.();
        this.save.stats.chimesTriggered++;
        if (this.save.stats.chimesTriggered >= 5) this._unlockAchievement('chime_master');
      }

      if (a.kind === 'key' && a.pairId != null && activeMap.has(a.pairId)) {
        const lockArrow = activeMap.get(a.pairId);
        lockArrow.keyUnlocked = true;
        lockArrow.flashTimer = 0.45;
        lockArrow.flashColor = '#F59E0B';
        const kMid = a.cells[Math.floor(a.cells.length / 2)];
        const lMid = lockArrow.cells[Math.floor(lockArrow.cells.length / 2)];
        this.state.effects.push({
          type: 'orb',
          sx: kMid[0],
          sy: kMid[1],
          ex: lMid[0],
          ey: lMid[1],
          color: '#F59E0B',
          age: 0,
          life: 0.36,
        });
        this.spawnRing(lMid[0], lMid[1], '#F59E0B', 1.2);
        this.spawnFloatText(lMid[0], lMid[1], '🔓 已解锁!', '#D97706');
        this.audio.playKeyUnlock?.();
      }

      // 🧭 转向棱镜箭：飞出时远程翻转配对目标箭的首尾朝向
      if (a.kind === 'prism' && a.pairId != null && activeMap.has(a.pairId)) {
        const targetArrow = activeMap.get(a.pairId);
        if (targetArrow && targetArrow.state === 'idle') {
          targetArrow.cells = targetArrow.cells.slice().reverse();
          targetArrow._simplifiedGrid = null;
          targetArrow._badgeAnchor = null;
          targetArrow.mistCovered = false;
          targetArrow.flashTimer = 0.5;
          targetArrow.flashColor = '#14B8A6';
          const pMid = a.cells[Math.floor(a.cells.length / 2)];
          const tMid = targetArrow.cells[Math.floor(targetArrow.cells.length / 2)];
          this.state.effects.push({
            type: 'orb',
            sx: pMid[0],
            sy: pMid[1],
            ex: tMid[0],
            ey: tMid[1],
            color: '#14B8A6',
            age: 0,
            life: 0.36,
          });
          this.spawnRing(tMid[0], tMid[1], '#14B8A6', 1.6, 2.4);
          this.spawnFloatText(tMid[0], tMid[1], '🧭 棱镜转向!', '#0D9488');
          this.audio.playReverse?.();
        }
      }
    }

    // 🌀 穿云箭穿透破障特效（融冰 -2 / 弹信 +1 / 共鸣 +10%）
    const esc = options.escapeCheck;
    if (esc && esc.reason === 'pierce' && esc.piercedId != null && activeMap.has(esc.piercedId)) {
      const pierced = activeMap.get(esc.piercedId);
      if (pierced && pierced.state === 'idle') {
        const pMid = pierced.cells[Math.floor(pierced.cells.length / 2)];
        pierced.mistCovered = false;
        pierced.flashTimer = 0.45;
        pierced.flashColor = '#F59E0B';
        if (pierced.kind === 'ice' && (pierced.iceCount || 0) > 0) {
          pierced.iceCount = Math.max(0, pierced.iceCount - 2);
        } else if (pierced.kind === 'bomb') {
          pierced.bombFuse = (pierced.bombFuse || 4) + 1;
        }
        this.spawnSparks(pMid[0], pMid[1], '#F59E0B', 14);
        this.spawnRing(pMid[0], pMid[1], '#4F46E5', 1.6, 2.5);
        this.spawnFloatText(pMid[0], pMid[1] - 0.35, '🌀 穿云破障!', '#4F46E5');
        if (!s.relay && !(s.echo && !s.bonusClearing)) {
          s.harmonyCharge = Math.min(100, s.harmonyCharge + 10);
          if (s.harmonyCharge >= 100 && !s.chordReady) s.chordReady = true;
        }
      }
    }

    // 更新冰封与炸弹（铃音箭释放时：冰封 -2，炸弹引信 +2！）
    const remainingActive = this.getActiveArrows();
    let anyIceMelted = false;
    let anyIceCracked = false;
    let lowestBomb = Infinity;
    const iceDelta = firedChime ? (seasonMut && seasonMut.id === 'chime_double' ? 3 : 2) : 1;

    const hasFrostChimeSynergy = this._hasTowerSynergy('frost_chime');
    const hasFrostThawMut = Boolean(seasonMut && seasonMut.id === 'frost_thaw');
    for (const rem of remainingActive) {
      if (rem.kind === 'ice' && (rem.iceCount || 0) > 0) {
        rem.iceCount = Math.max(0, rem.iceCount - iceDelta);
        const mid = rem.cells[Math.floor(rem.cells.length / 2)];
        this.spawnSparks(mid[0], mid[1], '#38BDF8', rem.iceCount === 0 ? 12 : 4);
        if (rem.iceCount === 0) {
          anyIceMelted = true;
          this.spawnRing(mid[0], mid[1], '#0EA5E9', 1.15);
          this.spawnFloatText(mid[0], mid[1], '❄ 破冰!', '#0284C7');
          if ((hasFrostChimeSynergy || hasFrostThawMut) && !s.chordReady) {
            s.harmonyCharge = Math.min(100, s.harmonyCharge + (hasFrostChimeSynergy ? 18 : 12));
            if (s.harmonyCharge >= 100) s.chordReady = true;
          }
        } else {
          anyIceCracked = true;
        }
      }
      if (rem.kind === 'bomb' && !freedBlue) {
        if (firedChime) {
          rem.bombFuse += 2;
          const mid = rem.cells[Math.floor(rem.cells.length / 2)];
          this.spawnFloatText(mid[0], mid[1], '🔔 +2 引信', '#CA8A04');
        } else {
          rem.bombFuse -= 1;
          if (rem.bombFuse < lowestBomb) lowestBomb = rem.bombFuse;
          if (rem.bombFuse <= 0) {
            this.triggerBombDetonation(rem);
            if (this.state.status !== 'playing') break;
          }
        }
      }
    }

    if (anyIceMelted) this.audio.playIceCrack?.(true);
    else if (anyIceCracked) this.audio.playIceCrack?.(false);
    if (lowestBomb > 0 && lowestBomb <= 3 && !freedBlue) {
      this.audio.playBombTick?.(lowestBomb <= 2);
    }

    // 🌫 迷雾消散：任意箭飞出时吹散曼哈顿距离 <= 2 内的迷雾暗箭（且第4步起自由暗箭自动明朗）
    if (remainingActive.some((r) => r.mistCovered)) {
      const launchedCells = [];
      for (const la of launching) {
        for (const c of la.cells) launchedCells.push(c);
      }
      const curFreeIds =
        s.moves >= 4 ? new Set(getFreeArrows(remainingActive, s.width, s.height, s.moves).map((a) => a.id)) : null;
      for (const rem of remainingActive) {
        if (!rem.mistCovered) continue;
        let reveal = Boolean(curFreeIds && curFreeIds.has(rem.id));
        if (!reveal) {
          outerMist: for (const [rx, ry] of rem.cells) {
            for (const [lx, ly] of launchedCells) {
              if (Math.abs(rx - lx) + Math.abs(ry - ly) <= 2) {
                reveal = true;
                break outerMist;
              }
            }
          }
        }
        if (reveal) {
          rem.mistCovered = false;
          const mMid = rem.cells[Math.floor(rem.cells.length / 2)];
          this.spawnRing(mMid[0], mMid[1], '#94A3B8', 1.3, 2.0);
          this.spawnFloatText(mMid[0], mMid[1], '🌫 云散见箭', '#475569');
        }
      }
    }

    // 🚧 节拍闸门终局防软锁：若场上无其他可走箭且仅有红灯闸门几何畅通，自动清音开闸
    if (remainingActive.length > 0 && remainingActive.some((r) => r.kind === 'gate' && !r.gateUnlocked)) {
      const freeNow = getFreeArrows(remainingActive, s.width, s.height, s.moves);
      if (freeNow.length === 0) {
        const freeNoGate = getFreeArrows(remainingActive, s.width, s.height, null);
        if (freeNoGate.some((a) => a.kind === 'gate')) {
          for (const g of remainingActive) {
            if (g.kind === 'gate') g.gateUnlocked = true;
          }
          this.spawnFloatText(s.width * 0.5, s.height * 0.25, '🚧 终局清音开闸!', '#059669');
        }
      }
    }

    // ✨「妙手破局」检测：不靠提示一手解放 ≥3 支原本受阻的箭头 → 金光夸赞 + 额外充能 + 打断关主蓄力！
    let scoredBrilliant = false;
    if (
      beforeFreeIds &&
      !options.wasHintedArrow &&
      !freedBlue &&
      s.status === 'playing' &&
      remainingActive.length > 0
    ) {
      const afterFree = getFreeArrows(remainingActive, s.width, s.height, s.moves);
      const newlyFreed = afterFree.filter((a) => !beforeFreeIds.has(a.id)).length;
      if (newlyFreed >= 3) {
        scoredBrilliant = true;
        this.save.stats.brilliantMoves = (this.save.stats.brilliantMoves || 0) + 1;
        const [bhx, bhy] = getHead(arrow);
        this.spawnRing(bhx, bhy, '#F59E0B', 2.4, 2.8);
        this.spawnFloatText(bhx, bhy - 0.7, `✨ 妙手破局! +${newlyFreed}路通`, '#D97706');
        if (!s.relay && !(s.echo && !s.bonusClearing)) {
          const brBonus = seasonMut && seasonMut.id === 'brilliant_boost' ? 30 : 12;
          s.harmonyCharge = Math.min(100, s.harmonyCharge + brBonus);
          if (s.harmonyCharge >= 100 && !s.chordReady) s.chordReady = true;
        }
        if (s.seasonMatch) s.seasonMatch.brilliantTriggered = true;
      }
    }

    // 👑 关主战真 Boss 蓄力推进 / 铃音与妙手打断破防
    if (s.bossState && s.status === 'playing' && !freedBlue && !options.freeMove) {
      if (firedChime) {
        this._interruptBoss('铃音破防');
      } else if (scoredBrilliant) {
        this._interruptBoss('妙手破防');
      } else if (!options.isChordBurst) {
        this._tickBossOnMove();
      }
    }

    s.boardRevision = (s.boardRevision || 0) + 1;
    this._refreshOnboardingGuide();

    // Fever Tier 3 正反馈：仅在放飞时单次计算当前最优自由箭，缓存 0.6s 柔和淡金微光（绝不进每帧渲染循环求解！）
    if (musicEvt.tier >= 3 && s.status === 'playing' && remainingActive.length > 0) {
      const nextBest = this._bestHint(remainingActive, this.getCurrentObjective());
      s.feverGuideId = nextBest ? nextBest.id : null;
      s.feverGuideTimer = nextBest ? 0.6 : 0;
    }

    // 👥 群接龙：记录本棒落子
    if (s.relay && s.relay.role === 'active') {
      for (const a of launching) s.relay.moves.push(a.id);
      s.relay.turnMoves += launching.length;
    }

    this.emitHud();

    if (this.state.status !== 'playing') return;
    const objective = this.getCurrentObjective();

    if (objective === 'echo') {
      if (s.echo && s.nextPitchOrder > s.echo.total) {
        this.handleVictory('echo_complete');
      } else if (remainingActive.length === 0) {
        this.handleVictory('all_cleared');
      }
      return;
    }

    if (objective === 'free_blue' && freedBlue) {
      if (this.mode === 'season' && s.seasonMatch && !s.seasonMatch.settled) {
        const sm = s.seasonMatch;
        sm.timeLeft = Math.max(0, sm.timeLimitSec - s.elapsedSec);
        const gs = evaluateSeasonGhost(sm.ghost, s.elapsedSec);
        sm.rivalProgress = gs.ratio;
        sm.rivalFinished = gs.finished;
        if (gs.finished) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this._settleSeasonResult(false, 'rival_win');
        } else if (sm.timeLeft <= 0) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this._settleSeasonResult(false, 'timeout');
        } else if (s.elapsedSec - (sm.lastHudSyncSec || 0) >= 0.25) {
          sm.lastHudSyncSec = s.elapsedSec;
          this.emitHud();
        }
      }

      if (this.mode === 'rush') {
        this.rushStage++;
        this.rushScore += 100 + s.combo * 15;
        this.rushTimeLeft = Math.min(99, this.rushTimeLeft + 15);
        if (this.rushStage > this.save.bestRush || this.rushScore > (this.save.bestRushScore || 0)) {
          if (this.rushStage > this.save.bestRush) this.save.bestRush = this.rushStage;
          if (this.rushScore > (this.save.bestRushScore || 0)) this.save.bestRushScore = this.rushScore;
          this.persistSave();
        }
        this.spawnConfetti(45);
        this.haptic.success?.();
        this.ui.onToast?.(`⚡ 蓝箭脱困！+15 秒！进入第 ${this.rushStage + 1} 波！`, 1500);
        this._schedule(() => {
          if (this.mode === 'rush' && this.state.status === 'playing') {
            this.startLevel('rush', this.rushStage, { continueRush: true });
          }
        }, 520);
      } else {
        this.handleVictory('blue_freed');
      }
    } else if (remainingActive.length === 0) {
      this.handleVictory('all_cleared');
    } else if (this.mode === 'endgame' && s.moveLimit > 0 && s.moves >= s.moveLimit && this.state.status === 'playing') {
      s.status = 'gameover';
      this.audio.playGameOver?.();
      this.emitHud();
      this._schedule(() => {
        this.ui.onGameOver?.({
          cause: 'move_limit',
          mode: 'endgame',
          canRevive: false,
          moves: s.moves,
          moveLimit: s.moveLimit,
          parMoves: s.parMoves,
          globalPassRate: s.spec?.globalPassRate || 22,
          spec: s.spec,
          fingerprint: s.fingerprint,
          initialBoard: s.initialBoard,
        });
      }, 320);
    } else if (s.relay && s.relay.role === 'active' && s.relay.turnMoves >= RELAY_MOVES_PER_TURN && this.state.status === 'playing') {
      this._finishRelayTurn('turn_end');
    } else if (s.relay && s.relay.role === 'active' && RELAY_MOVES_PER_TURN - s.relay.turnMoves === 1) {
      this.ui.onToast?.('👥 本棒还剩最后 1 支，放飞后自动交棒', 1600);
      this.haptic.light?.();
    }
  }

  /**
   * ✨ 和弦共鸣齐飞（Chord Burst）：
   * 蓄满共鸣能量后，一键按最优优先级连续扫飞最多 3 支（试炼塔「疾风拨弦」可扫 4 支）自由箭头！
   */
  triggerChordBurst() {
    const s = this.state;
    if (s.status !== 'playing' || !s.chordReady) return false;
    if (s.relay) {
      this.ui.onToast?.('👥 接龙中每支箭都要计入本棒步数，暂不开放共鸣齐飞', 2000);
      return false;
    }
    if (s.echo && s.echo.demoActive) return false;

    const initialFree = getFreeArrows(this.getActiveArrows(), s.width, s.height, s.moves);
    if (initialFree.length === 0) {
      this.ui.onToast?.('当前暂无可直接齐飞的自由箭头！');
      return false;
    }

    this._pushUndoSnapshot();
    s.harmonyCharge = 0;
    s.chordReady = false;
    s.toolMode = 'normal';
    this.save.stats.chordBurstsUsed++;
    this._recordDailyQuest('chordBurst', 1, 'sum');
    this._unlockAchievement('chord_burst');
    this.audio.playChordBurst?.();
    this.haptic.success?.();

    // U2 金色扩张声波冲击 + 打断关主蓄力
    this.spawnRing(s.width * 0.5, s.height * 0.5, '#F59E0B', Math.max(s.width, s.height) * 0.42, 3.6);
    if (s.bossState) this._interruptBoss('共鸣齐飞');

    let fired = 0;
    const hasSkySurge = this._hasTowerSynergy('sky_surge');
    const maxHits = hasSkySurge ? 5 : this._hasTowerBlessing('strum_wind') ? 4 : 3;
    const maxDomino = hasSkySurge ? 2 : 1;
    let dominoFired = 0;
    const objective = this.getCurrentObjective();
    let prevHead = null;

    const fireOne = () => {
      if (this.state.status !== 'playing') return;
      const isDomino = fired >= maxHits;
      if (isDomino && dominoFired >= maxDomino) return;
      const active = this.getActiveArrows();
      if (active.length === 0) return;
      const best = isDomino
        ? getFreeArrows(active, this.state.width, this.state.height, this.state.moves).find((a) => a.kind === 'normal' && a.state === 'idle')
        : this._bestHint(active, objective);
      if (!best || best.state !== 'idle') return;
      const activeMap = new Map(active.map((a) => [a.id, a]));
      const curHead = getHead(best);
      if (prevHead) {
        this.state.effects.push({
          type: 'chord_link',
          x1: prevHead[0],
          y1: prevHead[1],
          x2: curHead[0],
          y2: curHead[1],
          color: isDomino ? '#06B6D4' : '#F59E0B',
          age: 0,
          life: 0.42,
        });
      }
      prevHead = [curHead[0], curHead[1]];
      if (isDomino) {
        dominoFired++;
        this.spawnFloatText(curHead[0], curHead[1] - 0.5, `🌊 连锁追击 ×${dominoFired}!`, '#0284C7');
      } else {
        fired++;
      }
      this.launchArrowEscape(best, activeMap, {
        skipUndo: true,
        isChordBurst: true,
        freeMove: fired > 1 || isDomino,
      });
      if ((fired < maxHits || dominoFired < maxDomino) && this.state.status === 'playing') {
        this._schedule(fireOne, 75);
      }
    };

    fireOne();
    this.ui.onToast?.(
      hasSkySurge
        ? '🌩 觉醒【天籁狂潮】！五连齐飞+双连锁追击！'
        : maxHits >= 4
          ? '✨ 疾风共鸣齐飞！四连破阵+连锁追击！'
          : '✨ 和弦共鸣齐飞！华彩连破+追击！',
      1800
    );
    this.emitHud();
    return true;
  }

  /**
   * ⏪ 战术撤回一步（Undo）：完整还原上一手箭阵、乐章判定、音高序列与悬赏净值（铁律：绝不还原红心与试炼塔护盾！）
   */
  undo() {
    const s = this.state;
    if (s.status !== 'playing') return false;
    if (s.relay) {
      this.ui.onToast?.('👥 接龙中每一步都会传给下一棒，不能撤回', 1800);
      return false;
    }
    if (s.undoCharges <= 0 || s.undoStack.length === 0) {
      this.ui.onToast?.(s.undoCharges <= 0 ? '本关撤回次数已用完' : '暂无可撤回的操作');
      return false;
    }

    // 取消可能残留的共鸣齐飞延迟发射，避免撤回后幽灵箭飞出
    this._clearTimers();
    const snap = s.undoStack.pop();
    s.undoCharges--;
    s.moves = snap.moves;
    s.reverseCharges = snap.reverseCharges;
    s.harmonyCharge = snap.harmonyCharge;
    s.chordReady = snap.chordReady;
    s.concertScore = snap.concertScore;
    s.onBeatCount = snap.onBeatCount;
    s.perfectCount = snap.perfectCount || 0;
    s.goodCount = snap.goodCount || 0;
    s.nextPitchOrder = snap.nextPitchOrder || 1;
    s.pitchBonusEarned = snap.pitchBonusEarned || 0;
    if (s.bossState && typeof snap.bossCounter === 'number') {
      s.bossState.counter = snap.bossCounter;
    }
    if (typeof snap.noteCursor === 'number') {
      this.melody.noteCursor = snap.noteCursor;
    }
    if (typeof snap.recordedNotesLen === 'number') {
      this.melody.truncateRecordedNotes(snap.recordedNotesLen);
    }
    if (snap.statsSnap) {
      this.save.stats.totalArrowsCleared = snap.statsSnap.totalArrowsCleared;
      this.save.stats.bombsDefused = snap.statsSnap.bombsDefused;
      this.save.stats.chimesTriggered = snap.statsSnap.chimesTriggered;
      this.save.stats.pitchCombos = snap.statsSnap.pitchCombos;
    }
    if (snap.questProgressSnap && this.save.dailyQuests) {
      this.save.dailyQuests.progress = { ...snap.questProgressSnap };
    }
    s.hintArrowId = null;
    s.feverGuideId = null;
    s.feverGuideTimer = 0;
    s.toolMode = 'normal';
    s.combo = 0;
    s.boardRevision = (s.boardRevision || 0) + 1;

    const byId = new Map(snap.arrows.map((a) => [a.id, a]));
    for (const arrow of s.arrows) {
      const saved = byId.get(arrow.id);
      if (!saved) continue;
      arrow.kind = saved.kind;
      arrow.pairId = saved.pairId;
      arrow.iceCount = saved.iceCount;
      arrow.bombFuse = saved.bombFuse;
      arrow.keyUnlocked = saved.keyUnlocked;
      arrow.gatePhase = saved.gatePhase;
      arrow.gateUnlocked = Boolean(saved.gateUnlocked);
      arrow.mistCovered = Boolean(saved.mistCovered);
      arrow._pitchCoinGranted = Boolean(saved._pitchCoinGranted);
      arrow.state = saved.state;
      arrow.cells = saved.cells.map((c) => [c[0], c[1]]);
      arrow._simplifiedGrid = null;
      arrow._badgeAnchor = null;
      arrow.slideOffset = 0;
      arrow.exitProgress = 0;
      arrow.flashTimer = 0;
    }

    this._refreshOnboardingGuide();
    this.audio.playUndo?.();
    this.haptic.light?.();
    this.spawnFloatText(s.width * 0.5, s.height * 0.18, `⏪ 已撤回（余 ${s.undoCharges}）`, '#4F46E5');
    this.emitHud();
    return true;
  }

  triggerBlockedBounce(arrow, check, isTwinPartner = false) {
    arrow.state = 'bouncing';
    arrow.bounceAge = 0;
    const gap = Math.max(0, check.gap || 0);
    arrow.bouncePeak = gap + 0.24;
    arrow.bounceDur = Math.min(0.38, 0.23 + gap * 0.024);
    arrow.bounceHitTriggered = false;
    arrow.bounceMeta = {
      blockerId: check.blockerId,
      hitCell: check.hitCell,
      isTwinPartner,
    };
  }

  onBounceImpact(arrow) {
    const meta = arrow.bounceMeta || {};
    arrow.flashTimer = 0.34;
    arrow.flashColor = '#EF4444';

    const blocker = this.state.arrows.find((a) => a.id === meta.blockerId);
    if (blocker) {
      blocker.flashTimer = 0.34;
      blocker.flashColor = '#F97316';
    }

    const impactPt = meta.hitCell || getHead(arrow);
    this.spawnRing(impactPt[0], impactPt[1], '#EF4444', 0.95);
    this.spawnSparks(impactPt[0], impactPt[1], '#EF4444', 8);

    this.renderer.triggerShake(4.2, 0.2);
    this.audio.playBlocked?.();
    this.haptic.heavy?.();

    // 🌿 禅韵解压模式：永不扣心、只轻柔标出挡路箭，保持放松流畅体验
    if (this.mode === 'zen') {
      if (blocker) {
        blocker.flashTimer = 0.55;
        blocker.flashColor = '#F59E0B';
      }
      this.spawnFloatText(impactPt[0], impactPt[1], '🌿 静心微调 · 先移橙色挡路箭', '#0D9488');
      return;
    }

    // P0-4 小格子误触保护：格子宽度 < 16px 时，本关首次误触只高亮提示、绝不扣心！
    if (this.renderer.cellSize > 0 && this.renderer.cellSize < 16 && !this.state.smallCellGraceUsed) {
      this.state.smallCellGraceUsed = true;
      this.spawnFloatText(impactPt[0], impactPt[1], '🔍 格子偏小·首次误触免扣心', '#D97706');
      return;
    }

    // B2 新手第 1 关前 2 次误触免扣心保护（仅限 cellSize >= 16 与小格保护互斥不叠加，并用琥珀高亮标出挡路箭+阻挡叉）
    if (this.state.onboardingGraceLeft > 0 && this.renderer.cellSize >= 16) {
      this.state.onboardingGraceLeft--;
      if (blocker) {
        blocker.flashTimer = 0.65;
        blocker.flashColor = '#F59E0B';
      }
      this.state.effects.push({
        type: 'blocked_cross',
        gx: impactPt[0],
        gy: impactPt[1],
        color: '#EF4444',
        age: 0,
        life: 0.65,
      });
      this.spawnFloatText(impactPt[0], impactPt[1], '🛡 新手免扣心·先放飞橙色挡路箭', '#D97706');
      return;
    }

    // 连败护航（同主线关连败 ≥ 2 次重开时给予本局 1 次首错免扣心，绝不影响榜单/PK 公平性）
    if ((this.state.failAssistShieldLeft || 0) > 0) {
      this.state.failAssistShieldLeft--;
      if (blocker) {
        blocker.flashTimer = 0.65;
        blocker.flashColor = '#F59E0B';
      }
      this.state.effects.push({
        type: 'blocked_cross',
        gx: impactPt[0],
        gy: impactPt[1],
        color: '#F59E0B',
        age: 0,
        life: 0.65,
      });
      this.spawnFloatText(impactPt[0], impactPt[1], '🛡 连败护航免扣心·先移橙色挡路箭', '#D97706');
      this.ui.onShieldBreak?.();
      this.emitHud();
      return;
    }

    this.spawnFloatText(
      impactPt[0],
      impactPt[1],
      meta.isTwinPartner ? '🔗 伙伴受阻 -1❤' : '前方受阻 -1❤',
      '#DC2626'
    );
    this.deductHeart();
  }

  triggerBombDetonation(bombArrow) {
    const mid = bombArrow.cells[Math.floor(bombArrow.cells.length / 2)];
    bombArrow.flashTimer = 0.5;
    bombArrow.flashColor = '#EF4444';
    bombArrow.bombFuse = 5;
    this.spawnRing(mid[0], mid[1], '#EF4444', 2.0);
    this.spawnSparks(mid[0], mid[1], '#F97316', 18);
    this.spawnFloatText(mid[0], mid[1], '💥 引信引爆 -1❤', '#DC2626');
    this.renderer.triggerShake(7, 0.3);
    this.audio.playBombExplode?.();
    this.haptic.heavy?.();
    this.deductHeart();
  }

  deductHeart() {
    const s = this.state;
    if (s.status !== 'playing') return;

    // P1 修复：「继续清场」期绝不判负或弹出复活窗！
    if (s.bonusClearing) {
      this.spawnFloatText(s.width * 0.5, s.height * 0.2, '✨ 清场练习中 · 免扣心', '#0284C7');
      return;
    }

    // B5 试炼塔「🛡 清音护盾」：在 deductHeart 统一拦截误触与炸弹（优先级在 smallCellGrace 之后），且不可被 Undo 恢复！
    if (this.mode === 'tower' && !s.isShareChallenge && this.save.tower?.activeRun?.shieldReady) {
      this.save.tower.activeRun.shieldReady = false;
      s.towerShieldReady = false;
      this.persistSave();
      this.spawnRing(s.width * 0.5, s.height * 0.45, '#10B981', 3.0, 3.2);
      this.spawnFloatText(s.width * 0.5, s.height * 0.26, '🛡 清音护盾抵挡!', '#059669');
      this.ui.onShieldBreak?.();
      this.emitHud();
      return;
    }

    // 🎲 幸运补给「🛡 护心圣盾锦囊」：下局竞技首次误触免扣红心！
    if (s.ticketShieldReady && !s.isShareChallenge) {
      s.ticketShieldReady = false;
      this.spawnRing(s.width * 0.5, s.height * 0.45, '#10B981', 3.0, 3.2);
      this.spawnFloatText(s.width * 0.5, s.height * 0.26, '🛡 护心锦囊抵挡!', '#059669');
      this.ui.onShieldBreak?.();
      this.emitHud();
      return;
    }

    // 🐱 青瓷猫灵 Lv2+ 被动：每日主线首次误触自动护心 1 次！
    if (isCampaignMode(this.mode) && !s.isShareChallenge && this.save.companion?.activeId === 'celadon_cat') {
      const cSave = this._ensureCompanionSave();
      const catStage = getCompanionStage(cSave.xpById?.celadon_cat || 0);
      const today = this._getTodayKey();
      if (catStage.level >= 2 && cSave.guardUsedDate !== today) {
        cSave.guardUsedDate = today;
        this.persistSave();
        this.spawnRing(s.width * 0.5, s.height * 0.45, '#14B8A6', 2.8, 3.0);
        this.spawnFloatText(s.width * 0.5, s.height * 0.26, '🐱 青瓷猫灵护心!', '#0D9488');
        this.ui.onShieldBreak?.();
        this.emitHud();
        return;
      }
    }

    s.combo = 0;
    s.musicTier = 0;
    this.melody.onMistake();
    s.lives = Math.max(0, s.lives - 1);

    // B4 琴心连胜防 SL 铁律：主线关首次扣心即置 atRisk=true 并立刻写盘，仅通关或 revive() 清零！
    if (isCampaignMode(this.mode) && !s.isShareChallenge && (this.save.winStreak?.current || 0) > 0) {
      this.save.winStreak.atRisk = true;
      this.persistSave();
    }

    // B5 试炼塔血量同步持久化（防强杀回血 SL）
    if (this.mode === 'tower' && !s.isShareChallenge && this.save.tower?.activeRun) {
      this.save.tower.activeRun.lives = s.lives;
      if (s.lives <= 0) this.save.tower.activeRun.failed = true;
      this.persistSave();
    }

    this.ui.onHeartBreak?.(s.lives);
    this.emitHud();

    // 💡 首次撞箭扣心且从没用过长按预览：一次性教会「长按看路线」
    if (
      s.lives > 0 &&
      s.status === 'playing' &&
      !this.save.stats.previewUsed &&
      !this.save.stats.previewTipShown &&
      this.getJourneyCleared() >= 2
    ) {
      this.save.stats.previewTipShown = 1;
      this.persistSave();
      this._schedule(() => this.ui.onToast?.('💡 小技巧：长按箭头可预览飞行路线，看清是谁挡路（不扣心）', 3200), 900);
    }

    if (s.lives <= 0 && s.relay && s.relay.role === 'active') {
      this.audio.playGameOver?.();
      this._finishRelayTurn('failed');
      return;
    }

    if (s.lives <= 0 && this.mode === 'season' && s.seasonMatch) {
      s.status = 'gameover';
      this.audio.playGameOver?.();
      this._settleSeasonResult(false, 'hearts');
      return;
    }

    if (s.lives <= 0) {
      s.status = 'gameover';
      const failKey = `${this.mode}:${s.spec?.id}`;
      let consecutiveFails = 0;
      if (this.isFailAssistEligibleMode(this.mode, s.isShareChallenge)) {
        consecutiveFails = (Number(this._consecutiveFailsByKey[failKey]) || 0) + 1;
        const failMap = this._consecutiveFailsByKey;
        delete failMap[failKey];
        failMap[failKey] = consecutiveFails;
        const failKeys = Object.keys(failMap);
        if (failKeys.length > 30) delete failMap[failKeys[0]];
      }
      const failAssistNextRetry = this.isFailAssistEligibleMode(this.mode, s.isShareChallenge) && consecutiveFails >= 2;
      this.analytics.track(
        'level_fail',
        {
          mode: this.mode,
          levelNum: s.spec?.num || 1,
          levelKey: failKey,
          moves: s.moves,
          consecutiveFails,
        },
        this.save
      );
      this.persistSave();
      this.audio.playGameOver?.();
      const towerRun = this.mode === 'tower' ? this.save.tower?.activeRun : null;
      this._schedule(() => {
        this.ui.onGameOver?.({
          cause: 'hearts',
          mode: this.mode,
          canRevive: !this.reviveUsed && this.mode !== 'endgame',
          moves: s.moves,
          moveLimit: s.moveLimit || 0,
          parMoves: s.parMoves,
          globalPassRate: s.spec?.globalPassRate || 22,
          consecutiveFails,
          failAssistNextRetry,
          winStreak: this.save.winStreak?.current || 0,
          rushStage: this.rushStage,
          rushScore: this.rushScore,
          bestRush: this.save.bestRush,
          towerFloor: s.towerFloor || 0,
          towerScore: towerRun ? towerRun.score : 0,
          towerBuild: getTowerBuildTitle(s.towerBlessings || []),
          spec: s.spec,
          fingerprint: s.fingerprint,
          initialBoard: s.initialBoard,
        });
      }, 360);
    }
  }

  handleVictory(reason) {
    const s = this.state;
    s.status = 'victory';
    if (s.moves < 1) s.moves = 1;
    this.spawnConfetti(72);

    // 🎵 每关通关自动补完当前乐句尾音，让 5–20 步短关也有完整音乐收束感！
    const cadenceNotes = this.melody.getPhraseCompletionNotes();
    if (this.audio.playVictoryCadence) {
      this.audio.playVictoryCadence(cadenceNotes);
    } else {
      this.audio.playVictory?.();
    }
    this.haptic.success?.();

    const remaining = this.getActiveArrows().length;
    const isAllCleared = reason === 'all_cleared';
    const recital = this.melody.getRecitalData();

    // 🌿 禅韵解压模式：绝不写主线 completed / 不刷星币；温柔演奏尾音并自动平滑进入下一盘！
    if (this.mode === 'zen') {
      s.victorySettled = true;
      this.zenClearedSession = (this.zenClearedSession || 0) + 1;
      const nextZenStage = (this.zenStage || 0) + 1;
      this.persistSave();
      this.emitHud();
      this.ui.onToast?.(`🌿 清音流转 · 已静心完成第 ${this.zenClearedSession} 盘，即将切换下一盘…`, 1800);
      this._schedule(() => prewarmLevel('zen', nextZenStage), 120);
      this._schedule(() => {
        if (this.mode === 'zen' && !this.paused) {
          this.startLevel('zen', nextZenStage, { skipAbandon: true, suppressMechanicIntro: true });
        }
      }, 1350);
      return;
    }

    // 👥 群接龙：蓝箭被本棒解救 → 整条龙成功，走接龙专属结算（不入工坊记录、不进普通结算弹窗）
    if (s.relay && s.relay.role === 'active') {
      s.victorySettled = true;
      this._finishRelayTurn('done');
      return;
    }

    // 👑 赛季排位：击败对手率先解救蓝箭 → 走排位专属结算（不写主线 completed、不启继续清场）
    if (this.mode === 'season' && !s.isShareChallenge && s.seasonMatch) {
      s.victorySettled = true;
      this._settleSeasonResult(true, 'victory');
      return;
    }

    // B5 清音试炼塔专属过层结算：绝不写入主线 save.completed，不开启继续清场，立即生成确定性三选一祝福并落盘！
    if (this.mode === 'tower' && !s.isShareChallenge) {
      s.victorySettled = true;
      const t = this._ensureTowerDailyCap();
      const run = t.activeRun || {
        weekKey: s.towerWeekKey || this._getWeekKey(),
        floor: s.towerFloor || 1,
        lives: s.lives,
        shieldReady: Boolean(s.towerShieldReady),
        shieldFloorsSince: 0,
        score: 0,
        blessings: [],
        rerollsLeft: TOWER_MAX_REROLLS_PER_RUN,
        rerollCount: 0,
        pendingChoices: null,
      };
      t.activeRun = run;

      const floor = run.floor;
      const hasGolden = run.blessings.includes('golden_score');
      const activeSyns = getActiveTowerSynergies(run.blessings);
      const hasSkySurge = activeSyns.some((syn) => syn.id === 'sky_surge');
      const hasIronAegis = activeSyns.some((syn) => syn.id === 'iron_aegis');
      const isBoss = floor % TOWER_BOSS_INTERVAL === 0;
      const floorScore = Math.round(
        (120 + floor * 25 + s.lives * 30 + Math.max(0, s.parMoves - s.moves) * 10) *
          (hasGolden ? 1.25 : 1) *
          (hasSkySurge ? 1.2 : 1)
      );
      run.score += floorScore;
      run.lives = Math.max(1, Math.min(TOWER_MAX_LIVES, s.lives));
      run.failed = false;

      let healedBoss = false;
      if (isBoss && run.lives < TOWER_MAX_LIVES) {
        run.lives += 1;
        healedBoss = true;
      }

      if (run.blessings.includes('aegis_shield')) {
        run.shieldFloorsSince = (run.shieldFloorsSince || 0) + 1;
        const shieldNeeded = hasIronAegis ? 2 : TOWER_SHIELD_INTERVAL;
        if (run.shieldFloorsSince >= shieldNeeded) {
          run.shieldReady = true;
          run.shieldFloorsSince = 0;
        }
      }

      // 每日试炼塔产币独立硬上限 60♪（受 clockGuard 保护）
      let floorCoins = 0;
      if (!this.isClockRolledBack()) {
        const rawTowerCoins = (isBoss ? 8 : 4) + (hasGolden ? 3 : 0);
        const remainTowerCap = Math.max(0, MAX_DAILY_TOWER_COINS - (t.dailyCoinsEarned || 0));
        floorCoins = Math.min(rawTowerCoins, remainTowerCap);
        t.dailyCoinsEarned = (t.dailyCoinsEarned || 0) + floorCoins;
        this.save.coins += floorCoins;
      }

      // 仅当本轮锁定周次等于当前周时更新本周最高纪录（跨周完赛不污染新周纪录！）
      if (run.weekKey === this._getWeekKey()) {
        if (floor > (t.bestFloor || 0)) t.bestFloor = floor;
        if (run.score > (t.bestScore || 0)) t.bestScore = run.score;
      }
      if (floor >= 10) this._unlockAchievement('tower_10');
      this.save.stats.totalLevelsCleared++;
      this._recordDailyQuest('clears', 1, 'sum');

      run.pendingChoices = drawTowerBlessingChoices(run.weekKey, floor, run.rerollCount || 0, run.blessings);
      this._lastVictoryCoins = 0;
      this._doubleCoinsClaimed = true;
      this.persistSave();
      this.emitHud();

      // 异步预热下一层塔
      this._schedule(() => prewarmLevel('tower', { weekKey: run.weekKey, floor: floor + 1 }), 120);

      const towerPayload = {
        reason,
        isTowerFloorClear: true,
        isAllCleared,
        isBonusClearSummary: false,
        floor,
        nextFloor: floor + 1,
        weekKey: run.weekKey,
        isBoss,
        healedBoss,
        lives: run.lives,
        shieldReady: Boolean(run.shieldReady),
        floorScore,
        score: run.score,
        coinsEarned: floorCoins,
        baseCoins: floorCoins,
        chestCoins: 0,
        canDoubleCoins: false,
        rerollsLeft: run.rerollsLeft,
        rerollCost: TOWER_REROLL_COST,
        choices: run.pendingChoices
          .map((id) => {
            const b = getBlessingById(id);
            if (!b) return null;
            const syn = getPotentialSynergyForChoice(id, run.blessings);
            return syn ? { ...b, awakensSynergy: syn } : b;
          })
          .filter(Boolean),
        blessings: run.blessings.map((id) => getBlessingById(id)).filter(Boolean),
        synergies: activeSyns,
        buildTitle: getTowerBuildTitle(run.blessings),
        moves: s.moves,
        parMoves: s.parMoves,
        elapsedSec: s.elapsedSec,
        maxCombo: Math.max(1, s.maxCombo),
        remaining: 0,
        spec: s.spec,
        mode: 'tower',
        fingerprint: s.fingerprint,
        songName: this.melody.getCurrentSong().name,
        initialBoard: s.initialBoard,
        recital,
      };

      this._schedule(() => {
        if (typeof this.ui.onTowerBlessingChoice === 'function') {
          this.ui.onTowerBlessingChoice(towerPayload);
        } else {
          this.ui.onVictory?.(towerPayload);
        }
      }, 420);
      return;
    }

    // P0-7 防重复结算修复：「继续清场」完成后绝不再次累加通关数、满星数或刷成就；
    // 且追加音符币每关生涯最多发 1 次（工坊关与好友分享关不发币，彻底杜绝刷币！）
    const curKeyForBonus = s.spec ? `${this.mode}:${s.spec.id}` : '';
    const isNonRewardMode = this.mode === 'custom' || Boolean(s.isShareChallenge);
    if (s.victorySettled) {
      let bonusCoins = 0;
      const existingRec = curKeyForBonus ? this.save.completed[curKeyForBonus] : null;
      if (!isNonRewardMode && !s.bonusRewardClaimed && !existingRec?.bonusCleared) {
        s.bonusRewardClaimed = true;
        bonusCoins = 15;
        this.save.coins += bonusCoins;
        if (existingRec) {
          existingRec.bonusCleared = true;
        }
        this.persistSave();
      }
      this._lastVictoryCoins = bonusCoins;
      this._doubleCoinsClaimed = false;
      this.emitHud();
      this._schedule(() => {
        this.ui.onVictory?.({
          reason,
          isAllCleared: true,
          isBonusClearSummary: true,
          isNewRecord: false,
          stars: 3,
          starHint:
            bonusCoins > 0
              ? `✨ 全图完美清场！追加奖励 +${bonusCoins} 🎵 音符币`
              : '✨ 全图完美清场！（本关清场音符币已领取过或为非奖励模式）',
          coinsEarned: bonusCoins,
          baseCoins: bonusCoins,
          chestCoins: 0,
          canDoubleCoins: false,
          concertGrade: null,
          concertScore: s.concertScore,
          moves: s.moves,
          parMoves: s.parMoves,
          elapsedSec: s.elapsedSec,
          maxCombo: Math.max(1, s.maxCombo),
          remaining: 0,
          totalArrows: s.arrows.length,
          spec: s.spec,
          mode: this.mode,
          levelIdx: this.levelIdx,
          fingerprint: s.fingerprint,
          songName: this.melody.getCurrentSong().name,
          songShortName: this.melody.getCurrentSong().shortName,
          isShareChallenge: Boolean(s.isShareChallenge),
          challengeMeta: s.challengeMeta || null,
          initialBoard: s.initialBoard,
          nextGoalTeaser: this.getNextGoalTeaser(),
          recital,
          nextLabel: s.isShareChallenge
            ? `回到我的主线第 ${this.getMaxUnlockedIdx('classic') + 1} 关 →`
            : this.mode === 'daily' || this.mode === 'weekly'
              ? '挑战主线关卡 →'
              : this.mode === 'custom'
                ? '随机新种子再来一局 →'
                : this.mode === 'concert'
                  ? `下一乐章（第 ${this.levelIdx + 2} 乐章）→`
                  : this.mode === 'twist' || this.levelIdx + 1 < CAMPAIGN_LEVEL_COUNT
                    ? `下一关（第 ${this.levelIdx + 2} 关）→`
                    : `继续无尽第 ${this.levelIdx + 2} 关 →`,
        });
      }, 420);
      return;
    }

    s.victorySettled = true;

    // P1-8 新手前 5 关满血即三星，第 6 关起引入最优步数评级
    const isBeginnerStarGrace = this.mode === 'classic' && this.levelIdx < 5;
    let stars = 3;
    let starHint = '❤ 满血完美通关';
    if (s.lives === 2) {
      stars = 2;
      starHint = '扣除 1 颗红心（满血通关可得 ★★★）';
    } else if (s.lives <= 1) {
      stars = 1;
      starHint = '剩余 1 颗红心（减少误触可得 ★★★）';
    } else if (!isBeginnerStarGrace && reason === 'blue_freed' && s.moves > s.parMoves * 2.2) {
      stars = 2;
      starHint = `满血但步数偏多（≤ ${Math.floor(s.parMoves * 2.2)} 步可得 ★★★）`;
    } else if (reason === 'blue_freed' && s.moves <= s.parMoves) {
      starHint = '❤ 满血 + 🎯 最优步数 · 完美 ★★★！';
    } else if (isBeginnerStarGrace) {
      starHint = '❤ 新手期满血完美通关 · ★★★！';
    }
    if (reason === 'echo_complete' && stars === 3) {
      starHint = s.moves <= s.parMoves ? '🎧 完美复刻 + 🎯 最优开路 · ★★★！' : '🎧 一音不差完美复刻 · ★★★！';
    }

    // 音律乐章精准节拍评级（按 PERFECT / GOOD 真实命中率评定，提高门槛杜绝乱点拿 S！）
    let concertGrade = null;
    if (this.mode === 'concert') {
      const totalN = Math.max(1, s.arrows.length);
      const acc = ((s.perfectCount || 0) + (s.goodCount || 0) * 0.6) / totalN;
      if (s.lives === 3 && acc >= 0.8) concertGrade = 'SSS';
      else if (s.lives === 3 && acc >= 0.68) concertGrade = 'SS';
      else if (s.lives >= 2 && acc >= 0.55) concertGrade = 'S';
      else if (s.lives >= 2 && acc >= 0.4) concertGrade = 'A';
      else concertGrade = 'B';
      if (['SSS', 'SS', 'S'].includes(concertGrade)) {
        this._unlockAchievement('concert_s');
      }
      starHint = `🎼 ${concertGrade} 级 · PERFECT ${s.perfectCount || 0} / GOOD ${s.goodCount || 0} · 乐分 ${s.concertScore}`;
    }

    // 👑 最优步数皇冠差异化门槛（free_blue / clear_all / concert）
    let earnedPar = false;
    if (!isNonRewardMode) {
      if (this.mode === 'concert') {
        earnedPar = concertGrade === 'SSS';
      } else if (this.mode === 'clear_all') {
        earnedPar =
          s.lives === s.maxLives &&
          (s.hintsUsedThisLevel || 0) === 0 &&
          s.maxCombo >= Math.min(6, Math.max(1, s.arrows.length));
      } else {
        earnedPar = s.lives === s.maxLives && s.moves <= s.parMoves;
      }
    }

    // 生涯统计、音符币奖励与每日/每周打卡
    const key = `${this.mode}:${s.spec.id}`;
    const prev = this.save.completed[key];
    const isFirstClear = !prev;

    const improved =
      !prev ||
      stars > prev.stars ||
      (stars === prev.stars && s.moves < prev.moves) ||
      (stars === prev.stars && s.moves === prev.moves && s.elapsedSec < prev.time);
    const isNewRecord = Boolean(prev && improved);

    // 🔥 琴心连胜结算：通关清除 atRisk；仅主线 4 模式首通或真实提星时 +1（同/降星重玩不增不断！）
    if (this.save.winStreak) {
      this.save.winStreak.atRisk = false;
      if (isCampaignMode(this.mode) && !s.isShareChallenge && (isFirstClear || (prev && stars > prev.stars))) {
        this.save.winStreak.current = (this.save.winStreak.current || 0) + 1;
        if (this.save.winStreak.current > (this.save.winStreak.best || 0)) {
          this.save.winStreak.best = this.save.winStreak.current;
        }
        if (this.save.winStreak.best >= 10) this._unlockAchievement('streak_10');
      }
    }

    if (!isNonRewardMode) {
      this.save.stats.totalLevelsCleared++;
      this._recordDailyQuest('clears', 1, 'sum');
      this._unlockAchievement('first_clear');
      if (stars === 3) {
        this.save.stats.perfectThreeStars++;
        if (this.save.stats.perfectThreeStars >= 5) this._unlockAchievement('perfect_5');
      }
      if (this.mode === 'daily') {
        const today = this._getTodayKey();
        if (!this.save.stats.dailyCompletedDates.includes(today)) {
          this.save.stats.dailyCompletedDates.push(today);
        }
        this.save.stats.dailyStreak = computeConsecutiveStreak(this.save.stats.dailyCompletedDates, today);
        if (this.save.stats.dailyCompletedDates.length >= 3) this._unlockAchievement('daily_3');
        this._recordDailyQuest('dailyClear', 1, 'sum');
      } else if (this.mode === 'endgame') {
        const today = this._getTodayKey();
        if (!Array.isArray(this.save.stats.endgameCompletedDates)) this.save.stats.endgameCompletedDates = [];
        if (!this.save.stats.endgameCompletedDates.includes(today)) {
          this.save.stats.endgameCompletedDates.push(today);
        }
        this._unlockAchievement('endgame_1');
      } else if (this.mode === 'weekly') {
        const wk = this._getWeekKey();
        if (!this.save.stats.weeklyCompletedKeys.includes(wk)) {
          this.save.stats.weeklyCompletedKeys.push(wk);
        }
      }
    }

    // P0-1 音符币防刷经济规则 + P0 音高箭首通结算落袋 + P1 宝箱与基础双倍基数严格隔离：
    let baseCoins = 0;
    let chestCoins = 0;
    if (!isNonRewardMode) {
      if (isFirstClear) {
        baseCoins = 8 + stars * 4 + 10;
        if (this.mode === 'weekly') baseCoins += 25;
        if (this.mode === 'endgame') baseCoins += 15;
        if (concertGrade === 'SSS') baseCoins += 15;
        else if (concertGrade === 'SS') baseCoins += 10;
        else if (concertGrade === 'S') baseCoins += 5;
        // 🐱 青瓷猫灵 Lv3+ 被动：主线首通额外 +2♪
        if (isCampaignMode(this.mode) && this.save.companion?.activeId === 'celadon_cat') {
          const catSt = getCompanionStage(this.save.companion.xpById?.celadon_cat || 0);
          if (catSt.level >= 3) baseCoins += 2;
        }
        // P0 修复：音高箭奖励仅在真正首通结算时一次性入账！
        if ((s.pitchBonusEarned || 0) > 0) {
          baseCoins += s.pitchBonusEarned;
        }
      } else if (!this.isClockRolledBack()) {
        const starGain = Math.max(0, stars - (prev?.stars || 0));
        const rawReplay = starGain > 0 ? starGain * 6 : isNewRecord ? 4 : 0;
        if (rawReplay > 0) {
          const today = this._getTodayKey();
          if (!this.save.dailyReplayCoins || this.save.dailyReplayCoins.date !== today) {
            this.save.dailyReplayCoins = { date: today, earned: 0 };
          }
          const remainCap = Math.max(0, MAX_DAILY_REPLAY_COINS - (this.save.dailyReplayCoins.earned || 0));
          baseCoins = Math.min(rawReplay, remainCap);
          this.save.dailyReplayCoins.earned += baseCoins;
        }
      }
    }
    this.save.coins += baseCoins;
    this._lastVictoryCoins = baseCoins;
    this._doubleCoinsClaimed = false;

    if (!s.isShareChallenge && this.mode !== 'tower') {
      if (improved) {
        this.save.completed[key] = {
          stars,
          moves: s.moves,
          time: Number(s.elapsedSec.toFixed(1)),
          bonusCleared: Boolean(prev?.bonusCleared),
          par: Boolean(prev?.par || earnedPar),
        };
      } else if (prev && earnedPar && !prev.par) {
        this.save.completed[key].par = true;
      }
    }

    // 通关当前关后立即解锁下一关（好友分享挑战关不篡改玩家自身主线进度！）
    if (isCampaignMode(this.mode) && !s.isShareChallenge) {
      const nextIdx = this.levelIdx + 1;
      if (nextIdx > this.getMaxUnlockedIdx(this.mode)) {
        this.save.unlockedLevelByMode[this.mode] = nextIdx;
      }
      // 整百主题章节达成自动发章节大宝箱（与 _lastVictoryCoins 严格隔离，绝不进双倍！）
      if (s.spec.num % 100 === 0) {
        const realm = REALMS[Math.floor((s.spec.num - 1) / 100)];
        const chestId = `realm:${this.mode}:${realm?.id ?? 0}`;
        if (realm && !this.save.claimedChests.includes(chestId)) {
          this.save.claimedChests.push(chestId);
          chestCoins = realm.chestCoins || 50;
          this.save.coins += chestCoins;
          this.ui.onToast?.(`🎁 达成【${realm.name}】章节宝箱！追加 +${chestCoins} 🎵 音符币！`, 3000);
        }
      }
    }

    // 🗺 闯关之路推进（与进入方式无关）+ 👑 关主战首通奖励（独立于双倍基数）
    let journeyAdvance = null;
    let bossBonus = 0;
    if (isCampaignMode(this.mode) && !s.isShareChallenge) {
      journeyAdvance = this._advanceJourneyOnClear(this.mode, this.levelIdx);
      if (journeyAdvance && journeyAdvance.step.isBoss && isFirstClear) {
        bossBonus = JOURNEY_BOSS_BONUS_COINS;
        this.save.coins += bossBonus;
      }
      // 🏆 新系统接入成就 / 每日悬赏
      if (journeyAdvance) {
        this._recordDailyQuest('journeySteps', 1, 'sum');
        if (journeyAdvance.step.isBoss) this._unlockAchievement('boss_1');
        if (this.getJourneyCleared() >= 60) this._unlockAchievement('journey_60');
      }
      if (this.mode === 'echo') {
        this._recordDailyQuest('echoClear', 1, 'sum');
        if (reason === 'echo_complete' && (s.echo?.wrongNotes || 0) === 0) this._unlockAchievement('echo_perfect');
        const echoClears = Object.keys(this.save.completed).filter((k) => k.startsWith('echo:')).length;
        if (echoClears >= 10) this._unlockAchievement('echo_10');
      }
      if (journeyAdvance && journeyAdvance.newlyUnlocked.length > 0) {
        const names = journeyAdvance.newlyUnlocked.map((id) => MODE_INFO[id]?.title || (id === 'relay' ? '群接龙破阵' : id === 'custom' ? '自定义工坊' : id));
        this.ui.onToast?.(`🔓 新玩法开放：${names.join('、')}！首页即可进入`, 3000);
      }
    }

    // 通关成长：伴奏小音灵获取灵气经验
    if (!s.isShareChallenge && this.mode !== 'custom' && this.mode !== 'zen') {
      this.addCompanionXp(this.mode === 'endgame' || this.mode === 'tower' ? 10 : 6, true);
    }
    const totalCoinsEarned = baseCoins + chestCoins + bossBonus;

    // 生涯中后期成就检查
    const totalCleared = this.getClearedCampaignCount();
    if (totalCleared >= 50) this._unlockAchievement('clear_50');
    if (totalCleared >= 100) this._unlockAchievement('clear_100');
    if (totalCleared >= 300) this._unlockAchievement('clear_300');
    if (this.getTotalParCrowns() >= 10) this._unlockAchievement('par_10');

    // 同步按主线星数与章节进度自动解锁曲目、里程碑画纸与箭头皮肤
    delete this._consecutiveFailsByKey[key];
    const prevUnlockedSongs = new Set(this.save.unlockedSongs || []);
    for (const song of SONGS) this.isSongUnlocked(song.id);
    const newlyUnlockedSongs = SONGS.filter(
      (song) => !prevUnlockedSongs.has(song.id) && (this.save.unlockedSongs || []).includes(song.id)
    );
    if (newlyUnlockedSongs.length > 0) {
      this.ui.onToast?.(`🎉 解锁新唱片《${newlyUnlockedSongs[0].name}》！`, 2800);
    }
    for (const tid of THEME_ORDER) this.isThemeUnlocked(tid);
    for (const sk of ARROW_SKIN_CATALOG) this.isSkinUnlocked(sk.id);

    this.analytics.track(
      'level_clear',
      {
        mode: this.mode,
        levelNum: s.spec.num,
        levelKey: key,
        stars,
        moves: s.moves,
        parMoves: s.parMoves,
        elapsedSec: Number(s.elapsedSec.toFixed(1)),
        coinsEarned: totalCoinsEarned,
        isFirstClear,
        isShareChallenge: Boolean(s.isShareChallenge),
      },
      this.save
    );
    this.persistSave();
    this.emitHud();

    // 胜利弹窗期间异步预热下一关缓存（彻底消除高关大棋盘切换卡顿！）
    if (isCampaignMode(this.mode) && !s.isShareChallenge) {
      this._schedule(() => prewarmLevel(this.mode, this.levelIdx + 1), 120);
    }

    const friendMoves = s.challengeMeta?.friendMoves ? Number(s.challengeMeta.friendMoves) : null;
    const isHelpSolved = Boolean(s.isShareChallenge && s.challengeMeta?.isHelpRequest);
    const pkWon = Boolean(s.isShareChallenge && friendMoves && s.moves < friendMoves);
    const pkText = isHelpSolved
      ? `🆘 破局救援成功！你用 ${s.moves} 步帮好友解开了这关！`
      : s.isShareChallenge && friendMoves
        ? s.moves < friendMoves
          ? `⚔ 反杀获胜！你用 ${s.moves} 步击败了好友的 ${friendMoves} 步（少 ${friendMoves - s.moves} 步）！`
          : s.moves === friendMoves
            ? `⚔ 同题 PK 打平！与好友同为 ${s.moves} 步！`
            : `⚔ 同题挑战完成！本次 ${s.moves} 步（好友纪录 ${friendMoves} 步）`
        : null;

    const isMusicalGift = Boolean(s.spec?.giftSongId);
    const giftSong = isMusicalGift ? SONGS.find((sg) => sg.id === s.spec.giftSongId) || this.melody.getCurrentSong() : null;
    const giftMessage = isMusicalGift ? getSafeGiftMessage(s.spec.giftMsgId ?? 0) : null;
    const celebrationSong = isMusicalGift ? giftSong : null;

    this._schedule(() => {
      this.ui.onVictory?.({
        reason,
        isAllCleared,
        isBonusClearSummary: false,
        isNewRecord,
        isMusicalGift,
        giftSong,
        giftMessage,
        celebrationSong,
        stars,
        earnedPar,
        starHint: isMusicalGift && giftMessage ? `${giftMessage.label} · ${giftMessage.text}` : pkText || starHint,
        coinsEarned: totalCoinsEarned,
        baseCoins,
        chestCoins,
        canDoubleCoins: baseCoins > 0 && !isNonRewardMode,
        concertGrade,
        concertScore: s.concertScore,
        perfectCount: s.perfectCount || 0,
        goodCount: s.goodCount || 0,
        moves: s.moves,
        parMoves: s.parMoves,
        elapsedSec: s.elapsedSec,
        maxCombo: Math.max(1, s.maxCombo),
        remaining,
        totalArrows: s.arrows.length,
        spec: s.spec,
        mode: this.mode,
        levelIdx: this.levelIdx,
        fingerprint: s.fingerprint,
        songName: this.melody.getCurrentSong().name,
        songShortName: this.melody.getCurrentSong().shortName,
        dailyStreak: this.save.stats?.dailyStreak || 0,
        winStreak: this.save.winStreak?.current || 0,
        isShareChallenge: Boolean(s.isShareChallenge),
        challengeMeta: s.challengeMeta || null,
        isHelpSolved,
        pkWon,
        pkSavedMoves: friendMoves ? friendMoves - s.moves : 0,
        initialBoard: s.initialBoard,
        nextGoalTeaser: this.getNextGoalTeaser(),
        newlyUnlockedSongs,
        recital,
        bossBonus,
        journey: this._buildJourneyVictoryInfo(journeyAdvance, bossBonus),
        echoWrongNotes: s.echo ? s.echo.wrongNotes || 0 : 0,
        nextLabel: this._journeyNextLabel() || (s.isShareChallenge
          ? `回到我的主线第 ${this.getJourneyCleared() + 1} 关 →`
          : this.mode === 'daily' || this.mode === 'weekly'
            ? '挑战主线关卡 →'
            : this.mode === 'custom'
              ? '随机新种子再来一局 →'
              : this.mode === 'concert'
                ? `下一乐章（第 ${this.levelIdx + 2} 乐章）→`
                : this.mode === 'twist' || this.levelIdx + 1 < CAMPAIGN_LEVEL_COUNT
                  ? `下一关（第 ${this.levelIdx + 2} 关）→`
                  : `继续无尽第 ${this.levelIdx + 2} 关 →`),
      });
    }, 440);
  }

  /** 结算页闯关之路信息 */
  _buildJourneyVictoryInfo(journeyAdvance, bossBonus = 0) {
    const step = this.state.journey || (journeyAdvance ? journeyAdvance.step : null);
    if (!step) return null;
    const next = this.getJourneyContinueInfo(Math.min(this.getJourneyCleared(), step.stepIdx + 1));
    return {
      stepNum: step.num,
      kind: step.kind,
      label: step.label,
      icon: step.icon,
      isBoss: step.isBoss,
      advanced: Boolean(journeyAdvance),
      cleared: this.getJourneyCleared(),
      bossBonus,
      newlyUnlocked: journeyAdvance ? journeyAdvance.newlyUnlocked : [],
      unlockCards: (journeyAdvance ? journeyAdvance.newlyUnlocked : [])
        .map((id) => (JOURNEY_UNLOCK_INFO[id] ? { id, ...JOURNEY_UNLOCK_INFO[id] } : null))
        .filter(Boolean),
      blockMap: getJourneyBlockMap(step.stepIdx, this.getJourneyCleared()),
      next: { num: next.num, label: next.label, icon: next.icon, isBoss: next.isBoss, stepsToBoss: next.stepsToBoss },
    };
  }

  /** 主线语境下「下一关」按钮文案（非主线返回空串交给原逻辑） */
  _journeyNextLabel() {
    const s = this.state;
    if (s.relay) return `回到我的主线第 ${this.getJourneyCleared() + 1} 关 →`;
    if (this.journeyStepIdx == null || !isCampaignMode(this.mode) || s.isShareChallenge) {
      if (this.mode === 'daily' || this.mode === 'weekly' || this.mode === 'endgame') return `继续主线第 ${this.getJourneyCleared() + 1} 关 →`;
      return '';
    }
    const nextIdx = Math.min(this.getJourneyCleared(), this.journeyStepIdx + 1);
    const nxt = getJourneyStep(nextIdx);
    if (nxt.isBoss) return `下一关：第 ${nxt.num} 关 · 👑关主战 →`;
    if (nxt.interlude) return `下一关：第 ${nxt.num} 关 · ${nxt.icon}${nxt.label.split(' · ')[1] || nxt.label} →`;
    return `下一关（第 ${nxt.num} 关）→`;
  }

  claimDoubleVictoryCoins(options = {}) {
    if (this._doubleCoinsClaimed || this._lastVictoryCoins <= 0) return 0;
    const source = options.source || 'ad';
    this._doubleCoinsClaimed = true;
    const bonus = this._lastVictoryCoins;
    this.save.coins += bonus;
    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'double_victory', bonus }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'double_victory', bonus }, this.save);
    }
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`✨ 已双倍领取！再获 +${bonus} 🎵 音符币！`, 2200);
    return bonus;
  }

  // === 道具与控制 API ===
  triggerHint() {
    if (this.state.status !== 'playing') return { ok: false, reason: 'not_playing' };
    if (this.mode === 'season') {
      this.ui.onToast?.('⚔ 排位赛禁用智能提示，凭实力冲击清音王者！', 2000);
      return { ok: false, reason: 'season_disabled' };
    }
    if (this.mode === 'endgame') {
      this.ui.onToast?.('🎯 极限残局禁用局中提示，失手后可解锁首步思路重战！', 2200);
      return { ok: false, reason: 'endgame_disabled' };
    }
    const isFreeOnboarding = this.mode === 'classic' && this.levelIdx < 5;
    if (!isFreeOnboarding) {
      const rem = this._refreshDailyHints();
      if (rem <= 0) {
        return { ok: false, needRefill: true, cost: HINT_PACK_COST };
      }
    }

    if (this.state.echo && this.state.echo.demoActive) return { ok: false, reason: 'echo_demo' };
    const active = this.getActiveArrows();
    const objective = this.getCurrentObjective();
    const best = this._bestHint(active, objective);
    if (!best) {
      this.spawnFloatText(this.state.width * 0.5, this.state.height * 0.25, '试试「反转」或「撤回」', '#D97706');
      return { ok: false, reason: 'no_free_arrow' };
    }

    if (!isFreeOnboarding) {
      this.save.dailyHints.remaining = Math.max(0, this.save.dailyHints.remaining - 1);
      this.persistSave();
    }
    this.state.hintsUsedThisLevel = (this.state.hintsUsedThisLevel || 0) + 1;
    this.state.hintArrowId = best.id;
    this.audio.playHint?.();
    this.haptic.light?.();
    const [hx, hy] = getHead(best);
    // 若处于放大状态，丝滑聚焦镜头到推荐箭头所在区域
    if (this.renderer.zoom > 1.05) {
      const targetPanX = ((this.state.width - 1) * 0.5 - hx) * this.renderer.cellSize;
      const targetPanY = ((this.state.height - 1) * 0.5 - hy) * this.renderer.cellSize;
      const limit = this.renderer.cssWidth * 0.55;
      this.renderer.animateCameraTo(
        this.renderer.zoom,
        Math.max(-limit, Math.min(limit, targetPanX)),
        Math.max(-limit, Math.min(limit, targetPanY))
      );
    }
    this.spawnRing(hx, hy, '#10B981', 1.4);
    this.spawnFloatText(hx, hy - 0.5, '💡 推荐点击', '#059669');
    this.analytics.track(
      'hint_used',
      { mode: this.mode, levelNum: this.state.spec?.num || 1, levelKey: `${this.mode}:${this.state.spec?.id}` },
      this.save
    );
    this.emitHud();
    return { ok: true, remainingHints: this.getRemainingHints() };
  }

  buyHintsWithCoins(count = 3) {
    if (this.save.coins < HINT_PACK_COST) {
      this.ui.onToast?.(`🎵 音符币不足（需 ${HINT_PACK_COST}，当前 ${this.save.coins}）`);
      return false;
    }
    this.save.coins -= HINT_PACK_COST;
    this._refreshDailyHints();
    this.save.dailyHints.remaining += count;
    this.analytics.track('coin_spend', { scene: 'buy_hints', cost: HINT_PACK_COST, count }, this.save);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`💡 已兑换 +${count} 次智能提示！`, 2000);
    return true;
  }

  _toolBlockedReason(tool) {
    const s = this.state;
    if (s.relay) return '👥 接龙棋盘需要每棒原样传下去，暂不开放该道具';
    if (tool === 'reverse' && s.echo) return '🎧 听音复刻中音符顺序固定，不开放反转';
    if (tool === 'reverse' && this.mode === 'endgame') return '🎯 极限残局仅靠纯步法破局，不开放反转';
    if (this.mode === 'season' && (tool === 'buy_reverse' || tool === 'buy_undo')) {
      return '⚔ 排位赛每局固定 1 次撤回与 1 次反转，不可中途补买';
    }
    return '';
  }

  buyReverseWithCoins(count = 1) {
    if (this.state.status !== 'playing') return false;
    const blocked = this._toolBlockedReason('reverse') || this._toolBlockedReason('buy_reverse');
    if (blocked) {
      this.ui.onToast?.(blocked, 1800);
      return false;
    }
    if (this.save.coins < REVERSE_PACK_COST) {
      this.ui.onToast?.(`🎵 音符币不足（补充反转需 ${REVERSE_PACK_COST}，当前 ${this.save.coins}）`);
      return false;
    }
    this.save.coins -= REVERSE_PACK_COST;
    this.state.reverseCharges += count;
    this.analytics.track('coin_spend', { scene: 'buy_reverse', cost: REVERSE_PACK_COST, count }, this.save);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🔄 已用 ${REVERSE_PACK_COST} 音符币补充 +${count} 次安全反转！`, 2000);
    return true;
  }

  buyUndoWithCoins(count = 1) {
    if (this.state.status !== 'playing') return false;
    const blockedUndo = this._toolBlockedReason('undo') || this._toolBlockedReason('buy_undo');
    if (blockedUndo) {
      this.ui.onToast?.(blockedUndo, 1800);
      return false;
    }
    if (this.save.coins < UNDO_PACK_COST) {
      this.ui.onToast?.(`🎵 音符币不足（补充撤回需 ${UNDO_PACK_COST}，当前 ${this.save.coins}）`);
      return false;
    }
    this.save.coins -= UNDO_PACK_COST;
    this.state.undoCharges += count;
    this.analytics.track('coin_spend', { scene: 'buy_undo', cost: UNDO_PACK_COST, count }, this.save);
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`⏪ 已用 ${UNDO_PACK_COST} 音符币补充 +${count} 次战术撤回！`, 2000);
    return true;
  }

  reviveWithCoins() {
    if (this.mode === 'season' || this.mode === 'endgame') return false;
    if (this.reviveUsed || this.state.status !== 'gameover') return false;
    if (this.save.coins < COIN_REVIVE_COST) {
      this.ui.onToast?.(`🎵 音符币不足（续命需 ${COIN_REVIVE_COST}，当前 ${this.save.coins}）`);
      return false;
    }
    this.save.coins -= COIN_REVIVE_COST;
    this.analytics.track('coin_spend', { scene: 'revive', cost: COIN_REVIVE_COST }, this.save);
    this.revive({ source: 'coins' });
    return true;
  }

  grantExtraHints(count = 3, options = {}) {
    const source = options.source || 'ad';
    this._refreshDailyHints();
    this.save.dailyHints.remaining += count;
    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'refill_hints', count }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'refill_hints', count }, this.save);
    }
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`💡 已获赠 +${count} 次智能提示！`, 2000);
  }

  toggleSightlines() {
    this.state.showSightlines = !this.state.showSightlines;
    // 若用户主动切换射线，则接管试炼塔灵眸透视的自动关闭
    if (this.state.eagleEyeRemainingSec > 0) {
      this.state.eagleEyeRemainingSec = 0;
      this.state.eagleEyePrevSightlines = this.state.showSightlines;
    }
    this.emitHud();
    this.spawnFloatText(
      this.state.width * 0.5,
      this.state.height * 0.16,
      this.state.showSightlines ? '🔦 射线已开启' : '🔦 射线已关闭',
      '#0284C7'
    );
  }

  toggleReverseMode() {
    if (this.state.status !== 'playing') return;
    if (this.state.toolMode !== 'reverse' && this._toolBlockedReason('reverse')) {
      this.ui.onToast?.(this._toolBlockedReason('reverse'), 1800);
      return;
    }
    if (this.state.toolMode === 'reverse') {
      this.state.toolMode = 'normal';
    } else if (this.state.reverseCharges > 0) {
      this.state.toolMode = 'reverse';
    }
    this.emitHud();
  }

  cycleZoom() {
    const cur = this.renderer.targetZoom ?? this.renderer.zoom;
    const next = ZOOM_STEPS.find((z) => z > cur + 0.05) || ZOOM_STEPS[0];
    if (next === 1) {
      this.renderer.animateCameraTo(1, 0, 0);
    } else {
      this.renderer.animateCameraTo(next, this.renderer.panX, this.renderer.panY);
    }
    this.emitHud();
  }

  resetCamera() {
    this.renderer.animateCameraTo(1, 0, 0);
    this.emitHud();
    this.ui.onToast?.('◎ 视角已居中重置');
  }

  setZoom(val) {
    this.renderer.stopCameraAnim();
    this.renderer.zoom = Math.max(0.85, Math.min(2.4, val));
    if (Math.abs(this.renderer.zoom - 1) < 0.05) {
      this.renderer.zoom = 1;
      this.renderer.panX = 0;
      this.renderer.panY = 0;
    }
    this.emitHud();
  }

  setPan(panX, panY) {
    this.renderer.stopCameraAnim();
    const limit = this.renderer.cssWidth * 0.55;
    this.renderer.panX = Math.max(-limit, Math.min(limit, panX));
    this.renderer.panY = Math.max(-limit, Math.min(limit, panY));
    this.emitHud();
  }

  setVolume(vol) {
    const v = Math.max(0, Math.min(1, Number(vol) || 0));
    this.save.settings.volume = Math.round(v * 100) / 100;
    if (v > 0 && this.save.muted) {
      this.save.muted = false;
      this.audio.setMuted?.(false);
    }
    this.audio.setVolume?.(this.save.settings.volume);
    this.persistSave();
    this.emitHud();
  }

  setHapticEnabled(enabled) {
    this.save.settings.hapticEnabled = Boolean(enabled);
    this.persistSave();
    this.emitHud();
  }

  setStrumEnabled(enabled) {
    this.save.settings.strumEnabled = Boolean(enabled);
    this.persistSave();
    this.emitHud();
  }

  setAmbientEnabled(enabled) {
    this.save.settings.ambientEnabled = Boolean(enabled);
    this.persistSave();
    this._syncAmbientAudio();
    this.emitHud();
  }

  /** ♿ 减少动效：玩家设置或系统偏好任一开启即生效（关闭屏幕震动、彩纸减量） */
  _applyReduceMotion() {
    this.renderer.setReduceMotion?.(Boolean(this.save?.settings?.reduceMotion) || Boolean(this.osReduceMotion));
  }

  setReduceMotion(enabled) {
    this.save.settings.reduceMotion = Boolean(enabled);
    this._applyReduceMotion();
    this.persistSave();
    this.emitHud();
  }

  /** 由前端传入系统级 prefers-reduced-motion */
  setOsReduceMotion(enabled) {
    this.osReduceMotion = Boolean(enabled);
    this._applyReduceMotion();
  }

  setColorblindMode(enabled) {
    this.save.settings.colorblindMode = Boolean(enabled);
    this.renderer.setColorblindMode?.(this.save.settings.colorblindMode);
    this.persistSave();
    this.emitHud();
  }

  setUnlockAllModes(enabled) {
    this.save.settings.unlockAllModes = Boolean(enabled);
    this.persistSave();
    this.emitHud();
  }

  exportSaveJson() {
    return JSON.stringify(this.save);
  }

  importSaveJson(jsonStr, options = {}) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object') return false;
      this.save = mergeSave(parsed, this._getNowTs());
      this.themeIdx = Math.max(0, THEME_ORDER.indexOf(this.save.theme || 'classic'));
      this.renderer.setTheme(THEME_ORDER[this.themeIdx]);
      this.renderer.setArrowSkin?.(this.save.arrowSkin || 'classic');
      this.renderer.setColorblindMode?.(Boolean(this.save.settings.colorblindMode));
      this._applyReduceMotion();
      this.melody.setSongMode(this.save.songMode || 'auto');
      this.melody.setTimbreOverride(this.save.settings.timbreOverride || 'auto');
      this.audio.setVolume?.(this.save.settings.volume);
      this.audio.setMuted?.(Boolean(this.save.muted));
      this._syncAmbientAudio();
      this.persistSave();
      if (!options.skipStartLevel) {
        this.startLevel(this.mode, this.getSavedLevelIdx(this.mode), { clampToUnlocked: true, skipAbandon: true });
      }
      return true;
    } catch {
      return false;
    }
  }

  resetSave() {
    this.save = mergeSave({}, this._getNowTs());
    this.themeIdx = 0;
    this.renderer.setTheme('classic');
    this.renderer.setArrowSkin?.('classic');
    this.renderer.setColorblindMode?.(false);
    this._applyReduceMotion();
    this.melody.setSongMode('auto');
    this.melody.setTimbreOverride('auto');
    this.audio.setVolume?.(this.save.settings.volume);
    this.audio.setMuted?.(false);
    this._syncAmbientAudio();
    this.persistSave();
    this.startLevel('classic', 0, { skipAbandon: true });
  }

  cycleTheme() {
    const unlocked = THEME_ORDER.filter((t) => this.isThemeUnlocked(t));
    const pool = unlocked.length > 0 ? unlocked : ['classic'];
    const curId = THEME_ORDER[this.themeIdx] || 'classic';
    const nextId = pool[(pool.indexOf(curId) + 1) % pool.length];
    this.themeIdx = Math.max(0, THEME_ORDER.indexOf(nextId));
    this.renderer.setTheme(nextId);
    this.save.theme = nextId;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎨 画纸主题：${THEMES[nextId].name}`);
    return nextId;
  }

  setTheme(id) {
    const idx = THEME_ORDER.indexOf(id);
    if (idx < 0 || !this.isThemeUnlocked(id)) return false;
    this.themeIdx = idx;
    this.renderer.setTheme(id);
    this.save.theme = id;
    this.persistSave();
    this.emitHud();
    return true;
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.persistSave();
    this.audio.setMuted?.(this.save.muted);
    this._syncAmbientAudio();
    this.emitHud();
    this.ui.onToast?.(this.save.muted ? '🔇 音效已静音' : '🔊 音效已开启');
    return this.save.muted;
  }

  cycleSong() {
    const unlockedIds = SONGS.filter((s) => this.isSongUnlocked(s.id)).map((s) => s.id);
    const pool = ['auto', ...unlockedIds];
    const curMode = this.melody.mode || 'auto';
    const nextIdx = (pool.indexOf(curMode) + 1) % pool.length;
    const nextMode = pool[nextIdx] || 'auto';
    const song = this.melody.setSongMode(nextMode);
    this.save.songMode = this.melody.mode;
    this.persistSave();
    this._syncAmbientAudio();
    this.emitHud();
    const label = this.melody.mode === 'auto' ? `自动轮换（当前：${song.shortName}）` : song.name;
    this.ui.onToast?.(`🎵 演奏曲目：${label}`);
    return { mode: this.melody.mode, song };
  }

  selectSong(songModeId) {
    if (songModeId && songModeId !== 'auto' && !this.isSongUnlocked(songModeId)) {
      return false;
    }
    const song = this.melody.setSongMode(songModeId || 'auto');
    this.save.songMode = this.melody.mode;
    this.persistSave();
    this._syncAmbientAudio();
    this.emitHud();
    const label = this.melody.mode === 'auto' ? `自动随关换曲（当前：${song.shortName}）` : song.name;
    this.ui.onToast?.(`🎵 已切换曲目：${label}`);
    return true;
  }

  continueBonusClearing() {
    if (this.mode === 'tower' || this.mode === 'season' || this.mode === 'endgame') return false;
    this.state.status = 'playing';
    this.state.bonusClearing = true;
    this.emitHud();
    this.ui.onToast?.('✨ 继续拨弦扫箭抽离剩余箭头，冲击 100% 完美全清！');
    return true;
  }

  revive(options = {}) {
    if (this.reviveUsed || this.state.status !== 'gameover' || this.state.relay || this.mode === 'season' || this.mode === 'endgame') return false;
    const source = options.source || 'ad';
    this.reviveUsed = true;
    this.state.lives = 1;
    this.state.status = 'playing';
    // 续命成功保住琴心连胜与试炼塔当前攀登进度！
    if (this.save.winStreak) {
      this.save.winStreak.atRisk = false;
    }
    if (this.mode === 'tower' && !this.state.isShareChallenge && this.save.tower?.activeRun) {
      this.save.tower.activeRun.lives = 1;
      this.save.tower.activeRun.failed = false;
    }
    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'revive' }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'revive' }, this.save);
    }
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.('❤ 已续命复活（+1 颗红心）！祝你一举通关！');
    return true;
  }

  grantExtraReverse(count = 1, options = {}) {
    if (this.state.status !== 'playing') return;
    const source = options.source || 'ad';
    this.state.reverseCharges += count;
    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'refill_reverse', count }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'refill_reverse', count }, this.save);
    }
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🔄 已获赠 +${count} 次安全反转道具！`);
  }

  grantExtraUndo(count = 1, options = {}) {
    if (this.state.status !== 'playing') return;
    const source = options.source || 'ad';
    this.state.undoCharges += count;
    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'refill_undo', count }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'refill_undo', count }, this.save);
    }
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`⏪ 已获赠 +${count} 次战术撤回道具！`);
  }

  // === 特效生成 ===
  spawnRing(gx, gy, color, maxRad = 1.1, lineWidth = 2.4) {
    this.state.effects.push({ type: 'ring', gx, gy, color, maxRad, lineWidth, age: 0, life: 0.44 });
  }

  spawnSparks(gx, gy, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 2.2 + Math.random() * 4.5;
      this.state.effects.push({
        type: 'spark',
        gx,
        gy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 2.4,
        color,
        age: 0,
        life: 0.28 + Math.random() * 0.2,
      });
    }
  }

  spawnMusicNote(gx, gy, musicEvt) {
    this.state.effects.push({
      type: 'note',
      gx,
      gy,
      glyph: musicEvt.glyph,
      color: musicEvt.noteColor,
      tier: musicEvt.tier,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      life: 0.85 + musicEvt.tier * 0.12,
    });
  }

  spawnFloatText(gx, gy, text, color) {
    this.state.effects.push({ type: 'float_text', gx, gy, text, color, age: 0, life: 0.95 });
  }

  spawnConfetti(count = 60) {
    if (this.renderer?.reduceMotion) count = Math.min(count, 14);
    const colors = ['#3B82F6', '#F43F5E', '#F59E0B', '#10B981', '#8B5CF6', '#06B6D4'];
    const w = this.renderer.cssWidth;
    for (let i = 0; i < count; i++) {
      this.state.effects.push({
        type: 'confetti',
        x: w * 0.5 + (Math.random() - 0.5) * w * 0.7,
        y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 180,
        vy: 140 + Math.random() * 220,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        w: 5 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: colors[i % colors.length],
        age: 0,
        life: 1.5 + Math.random() * 0.9,
      });
    }
  }

  /** 每帧更新与渲染 */
  step(dt, nowSec) {
    this.nowSec = nowSec;
    const s = this.state;

    if (s.enterAge < 0.4) {
      s.enterAge += dt;
    }

    if (s.status === 'playing' && !this.paused) {
      s.elapsedSec += dt;

      // 🧭 卡关轻推：同一关 28 秒没有任何放飞，提示按钮呼吸一次 + 一句温和提示（每关仅一次，不打扰高手）
      if (
        !s.idleNudged &&
        s.elapsedSec - (s.lastMoveElapsed || 0) > 28 &&
        this.mode !== 'rush' &&
        this.mode !== 'season' &&
        this.mode !== 'concert' &&
        !s.bonusClearing &&
        !s.onboardingGuide &&
        !s.pendingMechanicIntro &&
        !(s.echo && s.echo.demoActive)
      ) {
        s.idleNudged = true;
        s.idleNudge = true;
        this.ui.onToast?.(
          s.echo
            ? '🎧 记不清顺序？点「重听」再听一遍，或用「提示」找下一个音'
            : '💡 卡住了？点「提示」看看下一步，或长按箭头预览它的飞行路线',
          3200
        );
        this.emitHud();
      }

      // 试炼塔「灵眸透视」6 秒免费射线倒计时（随 elapsedSec 暂停冻结，到期自动还原用户原射线开关）
      if (s.eagleEyeRemainingSec > 0) {
        s.eagleEyeRemainingSec = Math.max(0, s.eagleEyeRemainingSec - dt);
        if (s.eagleEyeRemainingSec === 0) {
          s.showSightlines = Boolean(s.eagleEyePrevSightlines);
          this.emitHud();
        }
      }

      if (this.mode === 'season' && s.seasonMatch && !s.seasonMatch.settled) {
        const sm = s.seasonMatch;
        sm.timeLeft = Math.max(0, sm.timeLimitSec - s.elapsedSec);
        const gs = evaluateSeasonGhost(sm.ghost, s.elapsedSec);
        sm.rivalProgress = gs.ratio;
        sm.rivalFinished = gs.finished;
        if (gs.finished) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this._settleSeasonResult(false, 'rival_win');
        } else if (sm.timeLeft <= 0) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this._settleSeasonResult(false, 'timeout');
        } else if (s.elapsedSec - (sm.lastHudSyncSec || 0) >= 0.25) {
          sm.lastHudSyncSec = s.elapsedSec;
          this.emitHud();
        }
      }

      if (this.mode === 'rush') {
        this.rushTimeLeft = Math.max(0, this.rushTimeLeft - dt);
        if (this.rushTimeLeft <= 0) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this.emitHud();
          this.ui.onGameOver?.({
            cause: 'timeout',
            mode: 'rush',
            canRevive: false,
            rushStage: this.rushStage,
            rushScore: this.rushScore,
            bestRush: this.save.bestRush,
          });
        }
      }
    }

    // 音律乐章节拍与踩拍分级全改由 pause-frozen 的 state.elapsedSec 驱动（暂停恢复零跳拍！）
    if (s.isConcert && s.status === 'playing' && !this.paused) {
      const beatInfo = this.melody.getBeatInfo(s.elapsedSec);
      s.beatPhase = beatInfo.phase;
      if (this._lastConcertBeatIdx !== beatInfo.beatIndex) {
        this._lastConcertBeatIdx = beatInfo.beatIndex;
        const song = this.melody.getCurrentSong();
        const chordIdx = Math.floor(beatInfo.beatIndex / 4) % song.chords.length;
        this.audio.playConcertBeat?.(beatInfo.beatIndex % 4, song.chords[chordIdx], this.melody.getActiveTimbre(song));
      }
    } else if (!s.isConcert) {
      s.beatPhase = 0;
    }

    // 🎧 听音复刻：入场动画结束、说明卡关闭后自动播放第一次示范（不消耗重听次数）
    if (s.echo && s.echo.autoDemoPending && s.status === 'playing' && !this.paused && !s.pendingMechanicIntro) {
      s.echo.demoWait = (s.echo.demoWait || 0) + dt;
      if (s.echo.demoWait >= 0.55) this.playEchoDemo();
    }

    // Fever 最优自由箭 0.6s 柔和淡金微光衰减
    if (s.feverGuideTimer > 0) {
      s.feverGuideTimer = Math.max(0, s.feverGuideTimer - dt);
      if (s.feverGuideTimer === 0) {
        s.feverGuideId = null;
      }
    }

    // 音乐律动脉冲自然衰减 + 动态连击容错窗（2.4s / 2.8s / 3.2s 与 launch / MelodyDirector 严格对齐）
    if (s.musicPulse > 0) {
      s.musicPulse = Math.max(0, s.musicPulse - dt * 2.4);
    }
    if ((s.musicTier > 0 || s.combo > 0) && nowSec - s.lastEscapeTime > this.getComboWindowSec()) {
      s.musicTier = 0;
      s.combo = 0;
      this.emitHud();
    }

    // 拨弦光带衰减
    for (let i = s.strumTrail.length - 1; i >= 0; i--) {
      s.strumTrail[i].age += dt;
      if (s.strumTrail[i].age >= 0.24) s.strumTrail.splice(i, 1);
    }

    for (const a of s.arrows) {
      if (a.flashTimer > 0) {
        a.flashTimer = Math.max(0, a.flashTimer - dt);
        if (a.flashTimer === 0) a.flashGlow = null;
      }

      if (a.state === 'exiting') {
        a.exitSpeed += 48 * dt;
        a.slideOffset += a.exitSpeed * dt;
        a.exitProgress = Math.min(1, a.slideOffset / a.exitTarget);

        if ((a.kind === 'blue' || a.kind === 'chime') && Math.random() < 0.65) {
          const [dx, dy] = getDirection(a);
          const [gx, gy] = sampleArrowTrack(a.cells, dx, dy, a.slideOffset);
          this.state.effects.push({
            type: 'spark',
            gx,
            gy,
            vx: (Math.random() - 0.5) * 1.4,
            vy: (Math.random() - 0.5) * 1.4,
            size: 2.8,
            color: a.kind === 'chime' ? '#FACC15' : '#60A5FA',
            age: 0,
            life: 0.32,
          });
        }

        if (a.slideOffset >= a.exitTarget) a.state = 'gone';
      } else if (a.state === 'bouncing') {
        a.bounceAge += dt;
        const p = Math.min(1, a.bounceAge / a.bounceDur);
        const hitAt = 0.42;
        if (p < hitAt) {
          const t = p / hitAt;
          a.slideOffset = a.bouncePeak * (1 - Math.pow(1 - t, 2.2));
        } else {
          if (!a.bounceHitTriggered) {
            a.bounceHitTriggered = true;
            this.onBounceImpact(a);
          }
          const t = (p - hitAt) / (1 - hitAt);
          a.slideOffset = a.bouncePeak * Math.pow(1 - t, 1.8);
        }
        if (p >= 1) {
          a.slideOffset = 0;
          a.state = 'idle';
        }
      }
    }

    for (let i = s.effects.length - 1; i >= 0; i--) {
      const fx = s.effects[i];
      fx.age += dt;
      if (fx.age >= fx.life) {
        s.effects.splice(i, 1);
        continue;
      }
      if (fx.type === 'spark') {
        fx.gx += fx.vx * dt;
        fx.gy += fx.vy * dt;
        fx.vx *= 0.92;
        fx.vy *= 0.92;
      } else if (fx.type === 'confetti') {
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
        fx.vy += 280 * dt;
        fx.rot += fx.vrot * dt;
      }
    }

    const renderDt = this._frameRenderDt(dt);
    this.lastFrameRendered = renderDt != null;
    if (renderDt != null) this.renderer.render(s, renderDt, nowSec);
  }
}
