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
import {
  buildLevel,
  CAMPAIGN_LEVEL_COUNT,
  formatDifficultyTier,
  getChapterSummary,
  getTodayKey,
  getWeekKey,
  MODE_INFO,
  prewarmLevel,
  REALMS,
} from './levels.js';
import { MelodyDirector, SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from './melodies.js';
import {
  buildOccupancyGrid,
  checkArrowEscape,
  getDirection,
  getFreeArrows,
  getHead,
  getOptimalHint,
  validateReverseMove,
} from './solver.js';

export const THEME_ORDER = ['classic', 'paper', 'jade', 'sakura', 'blueprint', 'amber', 'bamboo', 'starry'];
export const THEME_UNLOCK_COSTS = {
  classic: 0,
  paper: 0,
  jade: 60,
  sakura: 80,
  blueprint: 100,
  amber: 140,
  bamboo: 180,
  starry: 240,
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
export const CAMPAIGN_MODES = ['classic', 'clear_all', 'twist', 'concert'];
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
};

/** 规范化启动/分享参数签名（用于小游戏 onShow 防切后台重复开局） */
export function buildLaunchQueryKey(opts) {
  const q = (opts && opts.query) || {};
  const fields = ['mode', 'level', 'fm', 'fs', 'shape', 'diff', 'obj', 'twist', 'seed'];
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

export const NEWCOMER_GOALS = [
  { id: 'goal_clear_1', icon: '🌱', title: '完成第 1 关', reward: 20, check: (s) => (s.stats.totalLevelsCleared || 0) >= 1 },
  { id: 'goal_star_3', icon: '⭐', title: '获得 1 次满星 ★★★', reward: 25, check: (s) => (s.stats.perfectThreeStars || 0) >= 1 },
  { id: 'goal_strum', icon: '🎸', title: '体验方向拨弦连扫 2+ 箭', reward: 30, check: (s) => (s.stats.maxStrumEver || 0) >= 2 },
  { id: 'goal_clear_5', icon: '🏹', title: '累计通关 5 关', reward: 35, check: (s) => (s.stats.totalLevelsCleared || 0) >= 5 },
  { id: 'goal_daily', icon: '📅', title: '完成 1 次每日挑战', reward: 40, check: (s) => (s.stats.dailyCompletedDates?.length || 0) >= 1 },
  { id: 'goal_song', icon: '💿', title: '在唱片馆收藏 1 首新曲', reward: 40, check: (s) => (s.unlockedSongs?.length || 0) >= 5 },
  { id: 'goal_arrows_80', icon: '✨', title: '累计放飞 80 支箭头', reward: 60, check: (s) => (s.stats.totalArrowsCleared || 0) >= 80 },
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
];

const DEFAULT_SAVE = {
  completed: {},
  theme: 'classic',
  arrowSkin: 'classic',
  bestRush: 0,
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
  checkin: {
    streak: 0,
    lastDate: '',
  },
  dailyHints: {
    date: '',
    remaining: FREE_DAILY_HINTS,
  },
  dailyReplayCoins: {
    date: '',
    earned: 0,
  },
  streakRepairs: {},
  clockGuard: {
    maxTs: 0,
    maxDateKey: '',
  },
  settings: {
    volume: 0.9,
    hapticEnabled: true,
    strumEnabled: true,
    colorblindMode: false,
    unlockAllModes: false,
    timbreOverride: 'auto',
  },
  lastLevelByMode: {
    classic: 0,
    clear_all: 0,
    twist: 0,
    concert: 0,
  },
  unlockedLevelByMode: {
    classic: 0,
    clear_all: 0,
    twist: 0,
    concert: 0,
  },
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
    weeklyCompletedKeys: [],
    songsPlayed: [],
  },
};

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

function mergeSave(raw, nowTs = Date.now()) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const completed = { ...(base.completed || {}) };
  const unlockedLevelByMode = { ...DEFAULT_SAVE.unlockedLevelByMode };
  const lastLevelByMode = { ...DEFAULT_SAVE.lastLevelByMode, ...(base.lastLevelByMode || {}) };

  for (const m of CAMPAIGN_MODES) {
    const prefix = getSpecIdPrefix(m);
    let consecutive = 0;
    while (completed[`${m}:${prefix}${consecutive + 1}`]) {
      consecutive++;
    }
    const savedUnlocked = Math.max(0, (base.unlockedLevelByMode?.[m] || 0) | 0);
    unlockedLevelByMode[m] = Math.max(consecutive, savedUnlocked);
    lastLevelByMode[m] = Math.min(Math.max(0, (lastLevelByMode[m] || 0) | 0), unlockedLevelByMode[m]);
  }

  const dailyCompletedDates = Array.isArray(base.stats?.dailyCompletedDates)
    ? base.stats.dailyCompletedDates.slice()
    : [];
  const today = getTodayKey(new Date(nowTs));
  const prevMaxTs = Number(base.clockGuard?.maxTs) || 0;
  const prevMaxDate = typeof base.clockGuard?.maxDateKey === 'string' ? base.clockGuard.maxDateKey : '';
  const rolledBack = (prevMaxTs > 0 && nowTs < prevMaxTs - 60000) || (prevMaxDate && today < prevMaxDate);
  const clockGuard = {
    maxTs: Math.max(prevMaxTs, nowTs),
    maxDateKey: prevMaxDate && prevMaxDate > today ? prevMaxDate : today,
  };

  let savedHints;
  if (base.dailyHints && typeof base.dailyHints.date === 'string' && base.dailyHints.date) {
    if (!rolledBack && today > base.dailyHints.date) {
      savedHints = { date: today, remaining: FREE_DAILY_HINTS };
    } else {
      savedHints = {
        date: base.dailyHints.date,
        remaining: Math.max(0, Number(base.dailyHints.remaining) || 0),
      };
    }
  } else {
    savedHints = { date: today, remaining: FREE_DAILY_HINTS };
  }

  const dailyReplayCoins =
    base.dailyReplayCoins && base.dailyReplayCoins.date === today
      ? { date: today, earned: Math.max(0, Number(base.dailyReplayCoins.earned) || 0) }
      : { date: today, earned: 0 };

  const unlockedSongs = Array.from(
    new Set([...DEFAULT_SAVE.unlockedSongs, ...(Array.isArray(base.unlockedSongs) ? base.unlockedSongs : [])])
  );
  const unlockedTimbres = Array.from(
    new Set([...DEFAULT_SAVE.unlockedTimbres, ...(Array.isArray(base.unlockedTimbres) ? base.unlockedTimbres : [])])
  );
  const unlockedThemes = Array.from(
    new Set([...DEFAULT_SAVE.unlockedThemes, ...(Array.isArray(base.unlockedThemes) ? base.unlockedThemes : [])])
  );
  if (base.theme && !unlockedThemes.includes(base.theme)) unlockedThemes.push(base.theme);
  const unlockedSkins = Array.from(
    new Set([...DEFAULT_SAVE.unlockedSkins, ...(Array.isArray(base.unlockedSkins) ? base.unlockedSkins : [])])
  );
  const arrowSkin = base.arrowSkin && ARROW_SKINS[base.arrowSkin] ? base.arrowSkin : 'classic';
  if (!unlockedSkins.includes(arrowSkin)) unlockedSkins.push(arrowSkin);

  return {
    ...DEFAULT_SAVE,
    ...base,
    arrowSkin,
    coins: Number.isFinite(Number(base.coins)) ? Math.max(0, Math.floor(Number(base.coins))) : DEFAULT_SAVE.coins,
    unlockedSongs,
    unlockedTimbres,
    unlockedThemes,
    unlockedSkins,
    seenMechanics: Array.isArray(base.seenMechanics) ? base.seenMechanics.slice() : [],
    claimedChests: Array.isArray(base.claimedChests) ? base.claimedChests.slice() : [],
    claimedGoals: Array.isArray(base.claimedGoals) ? base.claimedGoals.slice() : [],
    checkin: {
      ...DEFAULT_SAVE.checkin,
      ...(base.checkin || {}),
    },
    dailyHints: savedHints,
    dailyReplayCoins,
    streakRepairs: base.streakRepairs && typeof base.streakRepairs === 'object' ? { ...base.streakRepairs } : {},
    clockGuard,
    settings: {
      ...DEFAULT_SAVE.settings,
      ...(base.settings || {}),
    },
    completed,
    lastLevelByMode,
    unlockedLevelByMode,
    achievements: Array.isArray(base.achievements) ? base.achievements.slice() : [],
    telemetry: {
      levels: { ...(base.telemetry?.levels || {}) },
      totals: { ...(base.telemetry?.totals || {}) },
    },
    stats: {
      ...DEFAULT_SAVE.stats,
      ...(base.stats || {}),
      dailyCompletedDates,
      dailyStreak: computeConsecutiveStreak(dailyCompletedDates),
      weeklyCompletedKeys: Array.isArray(base.stats?.weeklyCompletedKeys) ? base.stats.weeklyCompletedKeys.slice() : [],
      songsPlayed: Array.isArray(base.stats?.songsPlayed) ? base.stats.songsPlayed.slice() : [],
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
    this.reviveUsed = false;
    this.paused = false;
    this.sessionId = 0;
    this.nowSec = 0;
    this._strumCountInGesture = 0;
    this._lastStrumPos = null;
    this._lastStrumBounceId = null;
    this._lastConcertBeatIdx = -1;
    this._lastVictoryCoins = 0;
    this._doubleCoinsClaimed = false;

    this.state = {
      width: 19,
      height: 17,
      maskGrid: null,
      arrows: [],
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
      concertScore: 0,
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
      spec: null,
      shape: null,
      musicTier: 0,
      musicPulse: 0,
      lastMusicEvent: null,
    };

    this._pendingTimers = [];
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

  getMaxCampaignFrontier() {
    let maxLvl = 0;
    for (const m of CAMPAIGN_MODES) {
      maxLvl = Math.max(maxLvl, this.getMaxUnlockedIdx(m));
    }
    return maxLvl;
  }

  /** 渐进式模式与工具解锁状态（避免新手首屏信息过载；老玩家或开启「全模式预览」则全开） */
  getUnlockState() {
    const clears = Math.max(this.getClearedCampaignCount(), this.save.stats?.totalLevelsCleared || 0);
    const all = Boolean(this.save.settings?.unlockAllModes) || clears >= 5;
    return {
      clears,
      modes: {
        classic: true,
        clear_all: all || clears >= 2,
        daily: all || clears >= 2,
        weekly: all || clears >= 3,
        rush: all || clears >= 3,
        twist: all || clears >= 4,
        concert: all || clears >= 5,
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
    return false;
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

  /** 跨端统一：计算点击「下一关」时的目标模式与参数 */
  resolveNextLevelTarget() {
    const s = this.state;
    if (s.isShareChallenge) {
      return { mode: 'classic', arg: this.getMaxUnlockedIdx('classic'), options: {} };
    }
    if (this.mode === 'daily' || this.mode === 'weekly') {
      return { mode: 'classic', arg: this.getSavedLevelIdx('classic'), options: { clampToUnlocked: true } };
    }
    if (this.mode === 'custom') {
      const nextSeed = Math.floor(1000 + Math.random() * 98999);
      return { mode: 'custom', arg: { ...(this.customSpec || {}), seed: nextSeed }, options: {} };
    }
    if (this.mode === 'rush') {
      return { mode: 'rush', arg: 0, options: {} };
    }
    return { mode: this.mode, arg: this.levelIdx + 1, options: {} };
  }

  /** 跨端统一：重开当前关（自动保留好友同题挑战态或自定义种子） */
  restartCurrentLevel(reason = 'restart') {
    this.abandonCurrentLevel(reason);
    if (this.mode === 'custom') {
      return this.startLevel('custom', this.customSpec, { skipAbandon: true });
    }
    return this.startLevel(this.mode, this.mode === 'rush' ? 0 : this.levelIdx, {
      skipAbandon: true,
      isShareChallenge: Boolean(this.state.isShareChallenge),
      challengeMeta: this.state.challengeMeta,
    });
  }

  startLevel(mode, idxOrSpec = 0, options = {}) {
    let targetIdx = Math.max(0, idxOrSpec | 0);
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
    }

    this.sessionId++;
    this._clearTimers();
    this.mode = mode;

    if (mode === 'rush' && !options.continueRush) {
      this.rushStage = 0;
      this.rushTimeLeft = 60.0;
      this.rushScore = 0;
    }
    if (isCampaignMode(mode)) {
      this.levelIdx = targetIdx;
      if (!isShareChallenge) {
        this.save.lastLevelByMode[mode] = this.levelIdx;
        this.persistSave();
      }
    } else if (mode === 'custom') {
      this.customSpec = idxOrSpec && typeof idxOrSpec === 'object' ? idxOrSpec : this.customSpec || {};
    }

    const arg =
      mode === 'daily'
        ? this._getTodayKey()
        : mode === 'weekly'
          ? this._getWeekKey()
          : mode === 'rush'
            ? this.rushStage
            : mode === 'custom'
              ? this.customSpec
              : this.levelIdx;

    const built = buildLevel(mode, arg);
    this.reviveUsed = false;
    this._lastStrumBounceId = null;
    this._lastConcertBeatIdx = -1;
    this._lastVictoryCoins = 0;
    this._doubleCoinsClaimed = false;
    this.melody.onLevelStart(built.spec.num, built.spec.forcedSongId || null);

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
    }));

    this.state = {
      width: built.width,
      height: built.height,
      maskGrid: built.maskGrid,
      arrows: runtimeArrows,
      fingerprint: built.fingerprint || '000000',
      effects: [],
      strumTrail: [],
      undoStack: [],
      undoCharges: mode === 'rush' ? 1 : 2,
      harmonyCharge: 0,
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
      isShareChallenge,
      challengeMeta: options.challengeMeta || null,
      victorySettled: false,
      bonusRewardClaimed: false,
      smallCellGraceUsed: false,
      status: 'playing',
      bonusClearing: false,
      lives: 3,
      maxLives: 3,
      moves: 0,
      parMoves: built.parMoves,
      combo: 0,
      maxCombo: 0,
      lastEscapeTime: -99,
      elapsedSec: 0,
      hoveredId: null,
      hintArrowId: null,
      showSightlines: this.state.showSightlines,
      toolMode: 'normal',
      reverseCharges: built.spec.reverseCharges != null ? built.spec.reverseCharges : mode === 'rush' ? 1 : 2,
      spec: built.spec,
      shape: built.shape,
      musicTier: 0,
      musicPulse: 0,
      lastMusicEvent: null,
    };

    this.renderer.resetCamera(built.width, built.height);
    this.analytics.track(
      'level_start',
      {
        mode,
        levelNum: built.spec.num,
        levelKey: `${mode}:${built.spec.id}`,
        isShareChallenge,
      },
      this.save
    );
    this.emitHud();

    // 首次遇见新机关时弹出清晰说明卡（每个机关生涯仅自动展示 1 次，不打扰老玩家！）
    if (!options.suppressMechanicIntro) {
      const introCard = this._detectFirstEncounterMechanic(runtimeArrows);
      if (introCard) {
        this.state.pendingMechanicIntro = introCard;
        this.ui.onMechanicIntro?.(introCard);
      }
    }

    if (isShareChallenge) {
      const fm = options.challengeMeta?.friendMoves;
      this.ui.onToast?.(
        fm ? `⚔ 好友同题挑战！目标击败 ${fm} 步纪录（不影响你的主线进度）` : '⚔ 好友同题挑战已开启（不影响你的主线进度）！',
        2600
      );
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
    const checks = [
      ['keys', (a) => a.kind === 'key' || a.kind === 'lock'],
      ['ice', (a) => a.kind === 'ice'],
      ['bombs', (a) => a.kind === 'bomb'],
      ['twins', (a) => a.kind === 'twin'],
      ['chimes', (a) => a.kind === 'chime'],
      ['pitches', (a) => a.kind === 'pitch'],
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
    const weeklyRec = this.save.completed[`weekly:weekly-${weekKey}`] || null;
    const diffTier = s.spec?.diffTier || formatDifficultyTier(s.spec?.difficulty || 1.0);
    const phraseProgress = this.melody.getPhraseProgress();

    return {
      mode: this.mode,
      modeInfo: MODE_INFO[this.mode] || MODE_INFO.classic,
      levelIdx: this.levelIdx,
      maxUnlockedIdx: this.getMaxUnlockedIdx(this.mode),
      canGoNext: !isCampaignMode(this.mode) || (!s.isShareChallenge && this.isLevelUnlocked(this.mode, this.levelIdx + 1)),
      isShareChallenge: Boolean(s.isShareChallenge),
      challengeMeta: s.challengeMeta || null,
      isOnboarding: this.mode === 'classic' && this.levelIdx === 0 && clearedCount === 0 && s.moves < 2,
      dailyCompletedToday: Boolean(dailyRec),
      dailyTodayRecord: dailyRec,
      weeklyCompletedThisWeek: Boolean(weeklyRec),
      weeklyRecord: weeklyRec,
      canRepairStreak: this.canRepairYesterdayStreak(),
      streakRepairsLeft: Math.max(0, MAX_WEEKLY_STREAK_REPAIRS - this.getWeeklyStreakRepairsUsed()),
      clockRolledBack: this.isClockRolledBack(),
      canCheckinToday: this.canClaimDailyCheckin(),
      checkinStreak: this.save.checkin?.streak || 0,
      coins: this.save.coins || 0,
      arrowSkin: this.save.arrowSkin || 'classic',
      totalStars: this.getTotalStars(),
      remainingHints: this.getRemainingHints(),
      isFreeOnboardingHints: this.mode === 'classic' && this.levelIdx < 5,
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
      tapsPerSec: this.melody.tapsPerSec,
      lastMusicEvent: s.lastMusicEvent,
      achievementsCount: this.save.achievements.length,
      achievementsTotal: ACHIEVEMENTS.length,
      stats: this.save.stats,
    };
  }

  emitHud() {
    this.ui.onHud?.(this.getHudSnapshot());
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
  }

  _pushUndoSnapshot() {
    const s = this.state;
    const snap = {
      moves: s.moves,
      reverseCharges: s.reverseCharges,
      harmonyCharge: s.harmonyCharge,
      chordReady: s.chordReady,
      concertScore: s.concertScore,
      onBeatCount: s.onBeatCount,
      noteCursor: this.melody.noteCursor,
      arrows: s.arrows.map((a) => ({
        id: a.id,
        kind: a.kind,
        pairId: a.pairId,
        iceCount: a.iceCount || 0,
        bombFuse: a.bombFuse || 0,
        keyUnlocked: a.keyUnlocked,
        state: a.state === 'exiting' || a.state === 'gone' ? 'gone' : 'idle',
        cells: a.cells.map((c) => [c[0], c[1]]),
      })),
    };
    s.undoStack.push(snap);
    if (s.undoStack.length > 10) s.undoStack.shift();
  }

  /** 点击棋盘局部坐标 (localX, localY) */
  tapAtLocal(localX, localY) {
    if (this.state.status !== 'playing') return;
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

      const [adx, ady] = getDirection(hit);
      const dirDot = ux * adx + uy * ady;

      // 方向匹配校验：正常游玩必须顺着箭头方向拨弦（约 ±58° 以内）
      if (!isFreeBonusStrum && dirDot < 0.52) continue;

      const active = this.getActiveArrows();
      const activeMap = new Map(active.map((a) => [a.id, a]));
      const occ = buildOccupancyGrid(active, s.width, s.height);
      const check = checkArrowEscape(hit, activeMap, occ, s.width, s.height);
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
      this._strumCountInGesture++;
      if (this._strumCountInGesture > this.save.stats.maxStrumEver) {
        this.save.stats.maxStrumEver = this._strumCountInGesture;
      }
      this.launchArrowEscape(hit, activeMap, { isStrum: true });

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
    if (!arrow || this.state.status !== 'playing' || arrow.state !== 'idle') return;
    this.state.hintArrowId = null;

    if (this.state.toolMode === 'reverse') {
      this.applyReverseTool(arrow);
      return;
    }

    const active = this.getActiveArrows();
    const activeMap = new Map(active.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(active, this.state.width, this.state.height);
    const check = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height);

    if (check.ok) {
      this.launchArrowEscape(arrow, activeMap);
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
    this.state.reverseCharges--;
    this.state.toolMode = 'normal';
    this.audio.playReverse?.();
    this.haptic.medium?.();

    const [hx, hy] = getHead(arrow);
    this.spawnRing(hx, hy, '#8B5CF6', 1.15);
    this.spawnSparks(hx, hy, '#A78BFA', 10);
    const activeAfter = this.getActiveArrows();
    const activeMap = new Map(activeAfter.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(activeAfter, this.state.width, this.state.height);
    const nowFree = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height).ok;
    this.spawnFloatText(hx, hy, nowFree ? '🔄 反转畅通!' : '🔄 已反转', '#7C3AED');
    this.emitHud();
  }

  launchArrowEscape(arrow, activeMap, options = {}) {
    const s = this.state;
    const now = this.nowSec;

    if (!options.skipUndo) {
      this._pushUndoSnapshot();
    }

    if (now - s.lastEscapeTime <= 2.4) s.combo++;
    else s.combo = 1;
    s.lastEscapeTime = now;
    if (s.combo > s.maxCombo) s.maxCombo = s.combo;
    if (s.combo > this.save.stats.maxComboEver) {
      this.save.stats.maxComboEver = s.combo;
    }
    if (!options.freeMove) {
      s.moves++;
    }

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
      // 🎼 音高箭：按 1→2→3 顺序放飞触发音阶连奏奖励（仅非工坊/非分享首通发币，防重复刷币！）
      if (a.kind === 'pitch') {
        const [phx, phy] = getHead(a);
        const curKey = s.spec ? `${this.mode}:${s.spec.id}` : '';
        const canPitchCoin =
          this.mode !== 'custom' &&
          !s.isShareChallenge &&
          !this.save.completed[curKey] &&
          !a._pitchCoinGranted;
        if (a.pitchOrder === s.nextPitchOrder) {
          s.nextPitchOrder++;
          s.harmonyCharge = Math.min(100, s.harmonyCharge + 20);
          this.save.stats.pitchCombos = (this.save.stats.pitchCombos || 0) + 1;
          this.spawnRing(phx, phy, '#06B6D4', 1.8, 2.6);
          if (canPitchCoin) {
            a._pitchCoinGranted = true;
            s.pitchBonusEarned = (s.pitchBonusEarned || 0) + 5;
            this.save.coins += 5;
            this.spawnFloatText(phx, phy - 0.35, `🎼 音阶 ${a.pitchOrder} · +5🎵`, '#0284C7');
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
    });
    s.musicTier = musicEvt.tier;
    s.musicPulse = 1.0;
    s.lastMusicEvent = musicEvt;
    this._recordSongPlayed(musicEvt.songId);
    this.audio.playMelodyNote?.(musicEvt, freedBlue);
    this.haptic.light?.();

    // 统计与成就
    this.save.stats.totalArrowsCleared += launching.length;
    if (this.save.stats.totalArrowsCleared >= 100) this._unlockAchievement('arrows_100');
    if (this.save.stats.totalArrowsCleared >= 1000) this._unlockAchievement('arrows_1000');
    if (musicEvt.tier >= 3) this._unlockAchievement('combo_8');
    if (s.combo >= 15) this._unlockAchievement('combo_15');

    // 共鸣能量充能（满 100% 即可释放「✨ 和弦共鸣齐飞」！）
    if (!options.isChordBurst) {
      const gain =
        (firedChime ? 28 : musicEvt.tier >= 2 ? 18 : 13) +
        (s.isConcert && musicEvt.beatGrade === 'perfect' ? 10 : s.isConcert && musicEvt.beatGrade === 'good' ? 5 : 0);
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
    }

    // 更新冰封与炸弹（铃音箭释放时：冰封 -2，炸弹引信 +2！）
    const remainingActive = this.getActiveArrows();
    let anyIceMelted = false;
    let anyIceCracked = false;
    let lowestBomb = Infinity;
    const iceDelta = firedChime ? 2 : 1;

    for (const rem of remainingActive) {
      if (rem.kind === 'ice' && (rem.iceCount || 0) > 0) {
        rem.iceCount = Math.max(0, rem.iceCount - iceDelta);
        const mid = rem.cells[Math.floor(rem.cells.length / 2)];
        this.spawnSparks(mid[0], mid[1], '#38BDF8', rem.iceCount === 0 ? 12 : 4);
        if (rem.iceCount === 0) {
          anyIceMelted = true;
          this.spawnRing(mid[0], mid[1], '#0EA5E9', 1.15);
          this.spawnFloatText(mid[0], mid[1], '❄ 破冰!', '#0284C7');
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

    this.emitHud();

    if (this.state.status !== 'playing') return;
    const objective = this.getCurrentObjective();

    if (objective === 'free_blue' && freedBlue) {
      if (this.mode === 'rush') {
        this.rushStage++;
        this.rushScore += 100 + s.combo * 15;
        this.rushTimeLeft = Math.min(99, this.rushTimeLeft + 15);
        if (this.rushStage > this.save.bestRush) {
          this.save.bestRush = this.rushStage;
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
    }
  }

  /**
   * ✨ 和弦共鸣齐飞（Chord Burst）：
   * 蓄满共鸣能量后，一键按最优优先级连续扫飞最多 3 支自由箭头！
   */
  triggerChordBurst() {
    const s = this.state;
    if (s.status !== 'playing' || !s.chordReady) return false;

    const initialFree = getFreeArrows(this.getActiveArrows(), s.width, s.height);
    if (initialFree.length === 0) {
      this.ui.onToast?.('当前暂无可直接齐飞的自由箭头！');
      return false;
    }

    this._pushUndoSnapshot();
    s.harmonyCharge = 0;
    s.chordReady = false;
    s.toolMode = 'normal';
    this.save.stats.chordBurstsUsed++;
    this._unlockAchievement('chord_burst');
    this.audio.playChordBurst?.();
    this.haptic.success?.();

    let fired = 0;
    const maxHits = 3;
    const objective = this.getCurrentObjective();

    const fireOne = () => {
      if (this.state.status !== 'playing' || fired >= maxHits) return;
      const active = this.getActiveArrows();
      if (active.length === 0) return;
      const best = getOptimalHint(active, s.width, s.height, objective);
      if (!best || best.state !== 'idle') return;
      const activeMap = new Map(active.map((a) => [a.id, a]));
      fired++;
      this.launchArrowEscape(best, activeMap, {
        skipUndo: true,
        isChordBurst: true,
        freeMove: fired > 1,
      });
      if (fired < maxHits && this.state.status === 'playing') {
        this._schedule(fireOne, 75);
      }
    };

    fireOne();
    this.ui.onToast?.('✨ 和弦共鸣齐飞！华彩三连破阵！', 1800);
    this.emitHud();
    return true;
  }

  /**
   * ⏪ 战术撤回一步（Undo）：还原上一手箭阵与机关状态（保留红心公平性）
   */
  undo() {
    const s = this.state;
    if (s.status !== 'playing') return false;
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
    if (typeof snap.noteCursor === 'number') {
      this.melody.noteCursor = snap.noteCursor;
    }
    s.hintArrowId = null;
    s.toolMode = 'normal';
    s.combo = 0;

    const byId = new Map(snap.arrows.map((a) => [a.id, a]));
    for (const arrow of s.arrows) {
      const saved = byId.get(arrow.id);
      if (!saved) continue;
      arrow.kind = saved.kind;
      arrow.pairId = saved.pairId;
      arrow.iceCount = saved.iceCount;
      arrow.bombFuse = saved.bombFuse;
      arrow.keyUnlocked = saved.keyUnlocked;
      arrow.state = saved.state;
      arrow.cells = saved.cells.map((c) => [c[0], c[1]]);
      arrow.slideOffset = 0;
      arrow.exitProgress = 0;
      arrow.flashTimer = 0;
    }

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

    // P0-4 小格子误触保护：格子宽度 < 16px 时，本关首次误触只高亮提示、绝不扣心！
    if (this.renderer.cellSize > 0 && this.renderer.cellSize < 16 && !this.state.smallCellGraceUsed) {
      this.state.smallCellGraceUsed = true;
      this.spawnFloatText(impactPt[0], impactPt[1], '🔍 格子偏小·首次误触免扣心', '#D97706');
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
    s.combo = 0;
    s.musicTier = 0;
    this.melody.onMistake();
    s.lives = Math.max(0, s.lives - 1);
    this.ui.onHeartBreak?.(s.lives);
    this.emitHud();

    if (s.lives <= 0) {
      s.status = 'gameover';
      this.analytics.track(
        'level_fail',
        { mode: this.mode, levelNum: s.spec?.num || 1, levelKey: `${this.mode}:${s.spec?.id}`, moves: s.moves },
        this.save
      );
      this.persistSave();
      this.audio.playGameOver?.();
      this._schedule(() => {
        this.ui.onGameOver?.({
          cause: 'hearts',
          canRevive: !this.reviveUsed,
          rushStage: this.rushStage,
          rushScore: this.rushScore,
          bestRush: this.save.bestRush,
        });
      }, 360);
    }
  }

  handleVictory(reason) {
    const s = this.state;
    s.status = 'victory';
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
          isShareChallenge: Boolean(s.isShareChallenge),
          challengeMeta: s.challengeMeta || null,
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

    if (!isNonRewardMode) {
      this.save.stats.totalLevelsCleared++;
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
      } else if (this.mode === 'weekly') {
        const wk = this._getWeekKey();
        if (!this.save.stats.weeklyCompletedKeys.includes(wk)) {
          this.save.stats.weeklyCompletedKeys.push(wk);
        }
      }
    }

    // P0-1 音符币防刷经济规则：
    //  - 好友分享挑战关与自定义工坊关不发币
    //  - 首通全额发币；重玩仅在提星（每增 1 星 +6 币）或破纪录（+4 币）时发币，且受每日重玩发币上限（24 币/天）约束！
    let coinsEarned = 0;
    if (!isNonRewardMode) {
      if (isFirstClear) {
        coinsEarned = 8 + stars * 4 + 10;
        if (this.mode === 'weekly') coinsEarned += 25;
        if (concertGrade === 'SSS') coinsEarned += 15;
        else if (concertGrade === 'SS') coinsEarned += 10;
        else if (concertGrade === 'S') coinsEarned += 5;
      } else if (!this.isClockRolledBack()) {
        const starGain = Math.max(0, stars - (prev?.stars || 0));
        const rawReplay = starGain > 0 ? starGain * 6 : isNewRecord ? 4 : 0;
        if (rawReplay > 0) {
          const today = this._getTodayKey();
          if (!this.save.dailyReplayCoins || this.save.dailyReplayCoins.date !== today) {
            this.save.dailyReplayCoins = { date: today, earned: 0 };
          }
          const remainCap = Math.max(0, MAX_DAILY_REPLAY_COINS - (this.save.dailyReplayCoins.earned || 0));
          coinsEarned = Math.min(rawReplay, remainCap);
          this.save.dailyReplayCoins.earned += coinsEarned;
        }
      }
    }
    this.save.coins += coinsEarned;
    this._lastVictoryCoins = coinsEarned;
    this._doubleCoinsClaimed = false;

    if (improved && !s.isShareChallenge) {
      this.save.completed[key] = {
        stars,
        moves: s.moves,
        time: Number(s.elapsedSec.toFixed(1)),
        bonusCleared: Boolean(prev?.bonusCleared),
      };
    }

    // 通关当前关后立即解锁下一关（好友分享挑战关不篡改玩家自身主线进度！）
    if (isCampaignMode(this.mode) && !s.isShareChallenge) {
      const nextIdx = this.levelIdx + 1;
      if (nextIdx > this.getMaxUnlockedIdx(this.mode)) {
        this.save.unlockedLevelByMode[this.mode] = nextIdx;
      }
      // 整百主题章节达成自动发章节大宝箱 + 同步解锁章节画纸与箭头皮肤！
      if (s.spec.num % 100 === 0) {
        const realm = REALMS[Math.floor((s.spec.num - 1) / 100)];
        const chestId = `realm:${this.mode}:${realm?.id ?? 0}`;
        if (realm && !this.save.claimedChests.includes(chestId)) {
          this.save.claimedChests.push(chestId);
          this.save.coins += realm.chestCoins || 50;
          coinsEarned += realm.chestCoins || 50;
          this.ui.onToast?.(`🎁 达成【${realm.name}】章节宝箱！追加 +${realm.chestCoins} 🎵 音符币！`, 3000);
        }
      }
    }

    // 同步按主线星数与章节进度自动解锁曲目、里程碑画纸与箭头皮肤
    for (const song of SONGS) this.isSongUnlocked(song.id);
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
        coinsEarned,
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
    const pkText =
      s.isShareChallenge && friendMoves
        ? s.moves < friendMoves
          ? `⚔ 同题 PK 获胜！你用 ${s.moves} 步击败了好友的 ${friendMoves} 步！`
          : s.moves === friendMoves
            ? `⚔ 同题 PK 打平！与好友同为 ${s.moves} 步！`
            : `⚔ 同题挑战完成！本次 ${s.moves} 步（好友纪录 ${friendMoves} 步）`
        : null;

    this._schedule(() => {
      this.ui.onVictory?.({
        reason,
        isAllCleared,
        isBonusClearSummary: false,
        isNewRecord,
        stars,
        starHint: pkText || starHint,
        coinsEarned,
        canDoubleCoins: coinsEarned > 0 && !isNonRewardMode,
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
        isShareChallenge: Boolean(s.isShareChallenge),
        challengeMeta: s.challengeMeta || null,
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
    }, 440);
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
    const isFreeOnboarding = this.mode === 'classic' && this.levelIdx < 5;
    if (!isFreeOnboarding) {
      const rem = this._refreshDailyHints();
      if (rem <= 0) {
        return { ok: false, needRefill: true, cost: HINT_PACK_COST };
      }
    }

    const active = this.getActiveArrows();
    const objective = this.getCurrentObjective();
    const best = getOptimalHint(active, this.state.width, this.state.height, objective);
    if (!best) {
      this.spawnFloatText(this.state.width * 0.5, this.state.height * 0.25, '试试「反转」或「撤回」', '#D97706');
      return { ok: false, reason: 'no_free_arrow' };
    }

    if (!isFreeOnboarding) {
      this.save.dailyHints.remaining = Math.max(0, this.save.dailyHints.remaining - 1);
      this.persistSave();
    }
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

  buyReverseWithCoins(count = 1) {
    if (this.state.status !== 'playing') return false;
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

  importSaveJson(jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (!parsed || typeof parsed !== 'object') return false;
      this.save = mergeSave(parsed);
      this.themeIdx = Math.max(0, THEME_ORDER.indexOf(this.save.theme || 'classic'));
      this.renderer.setTheme(THEME_ORDER[this.themeIdx]);
      this.renderer.setArrowSkin?.(this.save.arrowSkin || 'classic');
      this.renderer.setColorblindMode?.(Boolean(this.save.settings.colorblindMode));
      this.melody.setSongMode(this.save.songMode || 'auto');
      this.melody.setTimbreOverride(this.save.settings.timbreOverride || 'auto');
      this.audio.setVolume?.(this.save.settings.volume);
      this.audio.setMuted?.(Boolean(this.save.muted));
      this.persistSave();
      this.startLevel(this.mode, this.getSavedLevelIdx(this.mode), { clampToUnlocked: true, skipAbandon: true });
      return true;
    } catch {
      return false;
    }
  }

  resetSave() {
    this.save = mergeSave({});
    this.themeIdx = 0;
    this.renderer.setTheme('classic');
    this.renderer.setArrowSkin?.('classic');
    this.renderer.setColorblindMode?.(false);
    this.melody.setSongMode('auto');
    this.melody.setTimbreOverride('auto');
    this.audio.setVolume?.(this.save.settings.volume);
    this.audio.setMuted?.(false);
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
    if (idx < 0) return;
    this.themeIdx = idx;
    this.renderer.setTheme(id);
    this.save.theme = id;
    this.persistSave();
    this.emitHud();
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.persistSave();
    this.audio.setMuted?.(this.save.muted);
    this.emitHud();
    this.ui.onToast?.(this.save.muted ? '🔇 音效已静音' : '🔊 音效已开启');
    return this.save.muted;
  }

  cycleSong() {
    const res = this.melody.cycleSong();
    this.save.songMode = res.mode;
    this.persistSave();
    this.emitHud();
    const label = res.mode === 'auto' ? `自动轮换（当前：${res.song.shortName}）` : res.song.name;
    this.ui.onToast?.(`🎵 演奏曲目：${label}`);
    return res;
  }

  selectSong(songModeId) {
    const song = this.melody.setSongMode(songModeId);
    this.save.songMode = this.melody.mode;
    this.persistSave();
    this.emitHud();
    const label = this.melody.mode === 'auto' ? `自动随关换曲（当前：${song.shortName}）` : song.name;
    this.ui.onToast?.(`🎵 已切换曲目：${label}`);
  }

  continueBonusClearing() {
    this.state.status = 'playing';
    this.state.bonusClearing = true;
    this.emitHud();
    this.ui.onToast?.('✨ 继续拨弦扫箭抽离剩余箭头，冲击 100% 完美全清！');
  }

  revive(options = {}) {
    const source = options.source || 'ad';
    this.reviveUsed = true;
    this.state.lives = 1;
    this.state.status = 'playing';
    if (source === 'ad') {
      this.analytics.track('ad_reward', { scene: 'revive' }, this.save);
    } else if (source === 'fallback') {
      this.analytics.track('ad_fallback', { scene: 'revive' }, this.save);
    }
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.('❤ 已续命复活（+1 颗红心）！祝你一举通关！');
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

    if (s.isConcert && s.status === 'playing' && !this.paused) {
      const beatInfo = this.melody.getBeatInfo(nowSec);
      s.beatPhase = beatInfo.phase;
      // 音律乐章真节奏伴奏：在每个整拍边界触发轻柔节拍脉冲与低音和弦呼吸！
      if (this._lastConcertBeatIdx !== beatInfo.beatIndex) {
        this._lastConcertBeatIdx = beatInfo.beatIndex;
        const song = this.melody.getCurrentSong();
        const chordIdx = Math.floor(beatInfo.beatIndex / 4) % song.chords.length;
        this.audio.playConcertBeat?.(beatInfo.beatIndex % 4, song.chords[chordIdx], this.melody.getActiveTimbre(song));
      }
    } else {
      s.beatPhase = 0;
    }

    // 音乐律动脉冲自然衰减 + 同步重置静默后的残留连击
    if (s.musicPulse > 0) {
      s.musicPulse = Math.max(0, s.musicPulse - dt * 2.4);
    }
    if ((s.musicTier > 0 || s.combo > 0) && nowSec - s.lastEscapeTime > 2.6) {
      s.musicTier = 0;
      s.combo = 0;
      this.emitHud();
    }

    // 拨弦光带衰减
    for (let i = s.strumTrail.length - 1; i >= 0; i--) {
      s.strumTrail[i].age += dt;
      if (s.strumTrail[i].age >= 0.24) s.strumTrail.splice(i, 1);
    }

    if (s.status === 'playing' && !this.paused) {
      s.elapsedSec += dt;
      if (this.mode === 'rush') {
        this.rushTimeLeft = Math.max(0, this.rushTimeLeft - dt);
        if (this.rushTimeLeft <= 0) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this.emitHud();
          this.ui.onGameOver?.({
            cause: 'timeout',
            canRevive: false,
            rushStage: this.rushStage,
            rushScore: this.rushScore,
            bestRush: this.save.bestRush,
          });
        }
      }
    }

    for (const a of s.arrows) {
      if (a.flashTimer > 0) a.flashTimer = Math.max(0, a.flashTimer - dt);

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

    this.renderer.render(s, dt, nowSec);
  }
}
