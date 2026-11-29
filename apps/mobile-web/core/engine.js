/**
 * 《箭弦清音 · ArrowChime》平台无关共享核心引擎 v2.0
 * 零 DOM / 零 wx API 依赖，手游版 (Mobile Web / PWA / Capacitor) 与微信小程序版 100% 共用！
 *
 * v2.0 新增核心玩法与完善：
 *  - ✋ 拨弦扫箭 (sweepAtLocal)：100% 视角下滑动经过无遮挡箭头如拨古筝般连片扫飞，永不误触受阻箭！
 *  - ✨ 和弦共鸣齐飞 (triggerChordBurst)：连击与铃音箭充能满 100%，一键同时扫飞 3 支自由箭并奏响华彩和弦！
 *  - ⏪ 撤回一步 (undo)：每关 2 次战术撤回（还原棋盘状态，保留公平红心机制）
 *  - 🛡️ 防死锁安全反转：反转前自动执行 DAG 可解性验证，杜绝反转卡死
 *  - 🔔 第 5 种原创机关「铃音箭」：放飞时全体冰封 -2、炸弹引信 +2、共鸣充能 +25%
 *  - 🎼 第 6 模式「音律乐章」+ 🛠️「自定义工坊试炼」+ 通关演奏回放数据
 *  - 🏆 12 项生涯成就勋章、每日打卡连签、分模式断点续关记忆
 */

import { BoardRenderer, sampleArrowTrack, THEMES } from './canvas-renderer.js';
import {
  buildLevel,
  CAMPAIGN_LEVEL_COUNT,
  getChapterSummary,
  getTodayKey,
  MODE_INFO,
} from './levels.js';
import { MelodyDirector, SONGS } from './melodies.js';
import {
  buildOccupancyGrid,
  checkArrowEscape,
  getDirection,
  getFreeArrows,
  getHead,
  getOptimalHint,
  validateReverseMove,
} from './solver.js';

export const THEME_ORDER = ['classic', 'paper', 'jade', 'sakura', 'blueprint'];
export const ZOOM_STEPS = [1, 1.35, 1.75];
export const CAMPAIGN_MODES = ['classic', 'clear_all', 'twist', 'concert'];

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
  bestRush: 0,
  songMode: 'auto',
  muted: false,
  settings: {
    volume: 0.9,
    hapticEnabled: true,
    strumEnabled: true,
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
  stats: {
    totalArrowsCleared: 0,
    totalLevelsCleared: 0,
    perfectThreeStars: 0,
    maxComboEver: 0,
    maxStrumEver: 0,
    chordBurstsUsed: 0,
    bombsDefused: 0,
    chimesTriggered: 0,
    dailyCompletedDates: [],
    dailyStreak: 0,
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

function mergeSave(raw) {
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

  return {
    ...DEFAULT_SAVE,
    ...base,
    settings: {
      ...DEFAULT_SAVE.settings,
      ...(base.settings || {}),
    },
    completed,
    lastLevelByMode,
    unlockedLevelByMode,
    achievements: Array.isArray(base.achievements) ? base.achievements.slice() : [],
    stats: {
      ...DEFAULT_SAVE.stats,
      ...(base.stats || {}),
      dailyCompletedDates,
      dailyStreak: computeConsecutiveStreak(dailyCompletedDates),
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

    this.save = mergeSave(this.storage.load());
    this.themeIdx = Math.max(0, THEME_ORDER.indexOf(this.save.theme || 'classic'));
    this.renderer.setTheme(THEME_ORDER[this.themeIdx]);
    this.melody.setSongMode(this.save.songMode || 'auto');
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

  startLevel(mode, idxOrSpec = 0, options = {}) {
    let targetIdx = Math.max(0, idxOrSpec | 0);

    // 严格闯关顺序校验：上一关通过以后才可以继续下一关！
    if (isCampaignMode(mode)) {
      const maxUnlocked = this.getMaxUnlockedIdx(mode);
      if (targetIdx > maxUnlocked) {
        if (options.clampToUnlocked) {
          this.ui.onToast?.(`🔒 第 ${targetIdx + 1} 关尚未解锁，已定位至当前第 ${maxUnlocked + 1} 关！`, 2400);
          targetIdx = maxUnlocked;
        } else {
          this.audio.playBlocked?.();
          this.haptic.light?.();
          this.ui.onToast?.(`🔒 请先通关第 ${maxUnlocked + 1} 关，才可解锁后续关卡！`, 2200);
          return false;
        }
      }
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
      this.save.lastLevelByMode[mode] = this.levelIdx;
      this.persistSave();
    } else if (mode === 'custom') {
      this.customSpec = idxOrSpec && typeof idxOrSpec === 'object' ? idxOrSpec : this.customSpec || {};
    }

    const arg =
      mode === 'daily'
        ? getTodayKey()
        : mode === 'rush'
          ? this.rushStage
          : mode === 'custom'
            ? this.customSpec
            : this.levelIdx;

    const built = buildLevel(mode, arg);
    this.reviveUsed = false;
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
      concertScore: 0,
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
    this.emitHud();

    if (mode === 'classic' || mode === 'clear_all' || mode === 'twist') {
      const n = built.spec.num;
      if (n > 1 && n % 100 === 1) {
        this.ui.onToast?.(
          `🏆 晋升新境界【${built.spec.realm.badge}${built.spec.realm.name}】！难度 ${built.spec.difficulty.toFixed(1)}`,
          3000
        );
      } else if (n > 1 && n % 10 === 1) {
        const chap = getChapterSummary(mode, built.spec.chapter - 1);
        this.ui.onToast?.(`🔥 踏入第 ${built.spec.chapter} 阶（${chap.range}关）！${chap.summary}`, 2600);
      } else if (n % 10 === 0) {
        this.ui.onToast?.(`👑 第 ${n} 关 · 十关大关主试炼（难度 ${built.spec.difficulty.toFixed(1)}）！`, 2400);
      }
    } else if (mode === 'concert') {
      const song = this.melody.getCurrentSong();
      this.ui.onToast?.(`🎼 第 ${built.spec.num} 乐章：《${song.name}》按住滑动可拨弦连奏！`, 2600);
    }
    return true;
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
    const clearedCount = Object.keys(this.save.completed).filter(
      (k) => !k.startsWith('daily:') && !k.startsWith('custom:')
    ).length;

    const todayKey = getTodayKey();
    const dailyRec = this.save.completed[`daily:daily-${todayKey}`] || null;

    return {
      mode: this.mode,
      modeInfo: MODE_INFO[this.mode] || MODE_INFO.classic,
      levelIdx: this.levelIdx,
      maxUnlockedIdx: this.getMaxUnlockedIdx(this.mode),
      canGoNext: !isCampaignMode(this.mode) || this.isLevelUnlocked(this.mode, this.levelIdx + 1),
      isOnboarding: this.mode === 'classic' && this.levelIdx === 0 && clearedCount === 0 && s.moves < 2,
      dailyCompletedToday: Boolean(dailyRec),
      dailyTodayRecord: dailyRec,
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
    this._lastStrumPos = localX != null && localY != null ? { x: localX, y: localY } : null;
  }

  /**
   * ✋ 拨弦扫箭（Swipe-to-Strum）：
   * 支持高速滑动线段插值，绝不漏扫，且仅放飞当前畅通无阻的箭头，绝不误伤受阻箭头！
   */
  sweepAtLocal(localX, localY) {
    const s = this.state;
    if (s.status !== 'playing' || s.toolMode === 'reverse' || this.save.settings.strumEnabled === false) {
      return false;
    }

    const prev = this._lastStrumPos;
    this._lastStrumPos = { x: localX, y: localY };

    // 按步长插值采样，防止快速滑屏跨越箭身
    const samplePts = [];
    if (prev) {
      const dist = Math.hypot(localX - prev.x, localY - prev.y);
      const stepPx = Math.max(7, this.renderer.cellSize * 0.35);
      const steps = Math.min(18, Math.max(1, Math.ceil(dist / stepPx)));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        samplePts.push([prev.x + (localX - prev.x) * t, prev.y + (localY - prev.y) * t]);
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

      const active = this.getActiveArrows();
      const activeMap = new Map(active.map((a) => [a.id, a]));
      const occ = buildOccupancyGrid(active, s.width, s.height);
      const check = checkArrowEscape(hit, activeMap, occ, s.width, s.height);
      if (!check.ok) continue;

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
      this.spawnFloatText(mid[0], mid[1], `❄️ 还需 ${arrow.iceCount} 步破冰`, '#0284C7');
      this.ui.onToast?.(`❄️ 冰封箭：再放飞 ${arrow.iceCount} 支箭头即可解冻（不扣心）`);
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
      this.ui.onToast?.('🔑 请先放飞对应的金色钥匙箭来解锁（不扣心）！');
    } else if (check.reason === 'twin_blocked') {
      const partner = activeMap.get(check.twinId);
      if (partner && partner.state === 'idle') {
        this.triggerBlockedBounce(partner, check, true);
      } else {
        this.triggerBlockedBounce(arrow, check, false);
      }
      this.ui.onToast?.('🔗 双子箭必须两条路径同时畅通才能起飞！');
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
      this.ui.onToast?.(
        validation.reason === 'self_block'
          ? '⚠️ 该箭头反转后会撞到自身，请换一支！'
          : '⚠️ 该箭头反转后会导致棋盘死锁，已保护未扣次数！'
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
    this.spawnFloatText(hx, hy, '🔄 已反转!', '#7C3AED');

    const activeAfter = this.getActiveArrows();
    const activeMap = new Map(activeAfter.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(activeAfter, this.state.width, this.state.height);
    const nowFree = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height).ok;
    this.ui.onToast?.(nowFree ? '🔄 反转成功！这条路径现在畅通无阻！' : '🔄 箭头方向已成功反转！');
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
      const gain = (firedChime ? 28 : musicEvt.tier >= 2 ? 18 : 13) + (s.isConcert && musicEvt.onBeat ? 6 : 0);
      s.harmonyCharge = Math.min(100, s.harmonyCharge + gain);
      if (s.harmonyCharge >= 100 && !s.chordReady) {
        s.chordReady = true;
        this.ui.onToast?.('✨ 共鸣已蓄满！点击「✨ 共鸣齐飞」一键扫飞 3 支自由箭！', 2200);
      }
    }

    // 音律乐章实时计分与精准踩拍反馈
    if (s.isConcert) {
      const beatBonus = musicEvt.onBeat ? 1.5 : 1.0;
      if (musicEvt.onBeat) {
        s.onBeatCount++;
        const [hx, hy] = getHead(arrow);
        if (s.combo >= 2 && s.combo % 3 === 0) {
          this.spawnFloatText(hx, hy - 0.5, '♪ PERFECT', '#EC4899');
        }
      }
      s.concertScore += Math.round((100 + s.combo * 15) * beatBonus);
    }

    if (musicEvt.tier === 2 && prevTier < 2) {
      this.ui.onToast?.(`🎵 疾速连击触发【华彩和声】正在演奏《${musicEvt.shortName}》！`, 1800);
    } else if (musicEvt.tier === 3 && prevTier < 3) {
      this.ui.onToast?.(`✨ 进入【音律狂想】！指尖箭阵合奏《${musicEvt.shortName}》！`, 2000);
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
          this.spawnFloatText(mid[0], mid[1], '❄️ 破冰!', '#0284C7');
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
    this.ui.onToast?.(`⏪ 已撤回上一步（剩余 ${s.undoCharges} 次）`);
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
    this.spawnFloatText(
      impactPt[0],
      impactPt[1],
      meta.isTwinPartner ? '🔗 伙伴受阻 -1❤️' : '前方受阻 -1❤️',
      '#DC2626'
    );

    if (!meta.isTwinPartner) {
      this.ui.onToast?.('💥 前方被橙色箭头挡住（扣除 1 颗 ❤️），先移开阻挡箭再点击！', 2000);
    }

    this.renderer.triggerShake(4.2, 0.2);
    this.audio.playBlocked?.();
    this.haptic.heavy?.();
    this.deductHeart();
  }

  triggerBombDetonation(bombArrow) {
    const mid = bombArrow.cells[Math.floor(bombArrow.cells.length / 2)];
    bombArrow.flashTimer = 0.5;
    bombArrow.flashColor = '#EF4444';
    bombArrow.bombFuse = 5;
    this.spawnRing(mid[0], mid[1], '#EF4444', 2.0);
    this.spawnSparks(mid[0], mid[1], '#F97316', 18);
    this.spawnFloatText(mid[0], mid[1], '💥 引信引爆!', '#DC2626');
    this.renderer.triggerShake(7, 0.3);
    this.audio.playBombExplode?.();
    this.haptic.heavy?.();
    this.ui.onToast?.('💥 炸弹引信归零爆炸！扣除 1 颗红心，引信重置为 5');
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
    this.audio.playVictory?.();
    this.haptic.success?.();

    let stars = 3;
    let starHint = '❤️ 满血完美通关';
    if (s.lives === 2) {
      stars = 2;
      starHint = '扣除 1 颗红心（满血通关可得 ★★★）';
    } else if (s.lives <= 1) {
      stars = 1;
      starHint = '剩余 1 颗红心（减少误触可得 ★★★）';
    } else if (reason === 'blue_freed' && s.moves > s.parMoves * 2.2) {
      stars = 2;
      starHint = `满血但步数偏多（≤ ${Math.floor(s.parMoves * 2.2)} 步可得 ★★★）`;
    } else if (reason === 'blue_freed' && s.moves <= s.parMoves) {
      starHint = '❤️ 满血 + 🎯 最优步数 · 完美 ★★★！';
    }

    // 音律乐章评级
    let concertGrade = null;
    if (this.mode === 'concert') {
      const beatRatio = s.arrows.length > 0 ? s.onBeatCount / s.arrows.length : 0;
      if (s.lives === 3 && (s.maxCombo >= 12 || beatRatio >= 0.45)) concertGrade = 'SSS';
      else if (s.lives === 3 && s.maxCombo >= 6) concertGrade = 'SS';
      else if (s.lives >= 2) concertGrade = 'S';
      else concertGrade = 'A';
      if (['SSS', 'SS', 'S'].includes(concertGrade)) {
        this._unlockAchievement('concert_s');
      }
      starHint = `🎼 乐章评级 ${concertGrade} · 演奏分 ${s.concertScore} · 踩拍 ${s.onBeatCount} 次`;
    }

    // 生涯统计 & 每日打卡
    this.save.stats.totalLevelsCleared++;
    this._unlockAchievement('first_clear');
    if (stars === 3) {
      this.save.stats.perfectThreeStars++;
      if (this.save.stats.perfectThreeStars >= 5) this._unlockAchievement('perfect_5');
    }
    if (this.mode === 'daily') {
      const today = getTodayKey();
      if (!this.save.stats.dailyCompletedDates.includes(today)) {
        this.save.stats.dailyCompletedDates.push(today);
      }
      this.save.stats.dailyStreak = computeConsecutiveStreak(this.save.stats.dailyCompletedDates, today);
      if (this.save.stats.dailyCompletedDates.length >= 3) this._unlockAchievement('daily_3');
    }

    const key = `${this.mode}:${s.spec.id}`;
    const prev = this.save.completed[key];
    const improved =
      !prev ||
      stars > prev.stars ||
      (stars === prev.stars && s.moves < prev.moves) ||
      (stars === prev.stars && s.moves === prev.moves && s.elapsedSec < prev.time);
    const isNewRecord = Boolean(prev && improved);
    if (improved) {
      this.save.completed[key] = { stars, moves: s.moves, time: Number(s.elapsedSec.toFixed(1)) };
    }
    // 通关当前关后立即解锁下一关！
    if (isCampaignMode(this.mode)) {
      const nextIdx = this.levelIdx + 1;
      if (nextIdx > this.getMaxUnlockedIdx(this.mode)) {
        this.save.unlockedLevelByMode[this.mode] = nextIdx;
      }
    }
    this.persistSave();

    this.emitHud();
    const remaining = this.getActiveArrows().length;
    const isAllCleared = reason === 'all_cleared';
    const recital = this.melody.getRecitalData();

    this._schedule(() => {
      this.ui.onVictory?.({
        reason,
        isAllCleared,
        isNewRecord,
        stars,
        starHint,
        concertGrade,
        concertScore: s.concertScore,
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
        recital,
        nextLabel:
          this.mode === 'daily'
            ? '挑战机关奇遇 →'
            : this.mode === 'custom'
              ? '随机新种子再来一局 →'
              : this.mode === 'concert'
                ? `下一乐章（第 ${this.levelIdx + 2} 乐章）→`
                : this.mode === 'twist' || this.levelIdx + 1 < CAMPAIGN_LEVEL_COUNT
                  ? `下一关（第 ${this.levelIdx + 2} 关）→`
                  : `继续无尽第 ${this.levelIdx + 2} 关 →`,
      });
    }, 460);
  }

  // === 道具与控制 API ===
  triggerHint() {
    if (this.state.status !== 'playing') return;
    const active = this.getActiveArrows();
    const objective = this.getCurrentObjective();
    const best = getOptimalHint(active, this.state.width, this.state.height, objective);
    if (!best) {
      this.ui.onToast?.('当前没有可直接飞出的箭头，试试「🔄 反转」或「⏪ 撤回」！');
      return;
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
    this.ui.onToast?.('💡 已高亮推荐下一步可自由飞出的箭头！');
  }

  toggleSightlines() {
    this.state.showSightlines = !this.state.showSightlines;
    this.emitHud();
    this.ui.onToast?.(
      this.state.showSightlines ? '🔦 智能射线已开启（绿线可飞，灰线止于阻挡点）' : '🔦 射线预览已关闭'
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
    this.ui.onToast?.('⌖ 视角已居中重置');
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
      this.melody.setSongMode(this.save.songMode || 'auto');
      this.audio.setVolume?.(this.save.settings.volume);
      this.audio.setMuted?.(Boolean(this.save.muted));
      this.persistSave();
      this.startLevel(this.mode, this.getSavedLevelIdx(this.mode), { clampToUnlocked: true });
      return true;
    } catch {
      return false;
    }
  }

  resetSave() {
    this.save = mergeSave({});
    this.themeIdx = 0;
    this.renderer.setTheme('classic');
    this.melody.setSongMode('auto');
    this.audio.setVolume?.(this.save.settings.volume);
    this.audio.setMuted?.(false);
    this.persistSave();
    this.startLevel('classic', 0);
  }

  cycleTheme() {
    this.themeIdx = (this.themeIdx + 1) % THEME_ORDER.length;
    const id = THEME_ORDER[this.themeIdx];
    this.renderer.setTheme(id);
    this.save.theme = id;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎨 画纸主题：${THEMES[id].name}`);
    return id;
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

  revive() {
    this.reviveUsed = true;
    this.state.lives = 1;
    this.state.status = 'playing';
    this.emitHud();
    this.ui.onToast?.('❤️ 已续命复活（+1 颗红心）！祝你一举通关！');
  }

  grantExtraReverse(count = 1) {
    if (this.state.status !== 'playing') return;
    this.state.reverseCharges += count;
    this.emitHud();
    this.ui.onToast?.(`🔄 已获赠 +${count} 次安全反转道具！`);
  }

  grantExtraUndo(count = 1) {
    if (this.state.status !== 'playing') return;
    this.state.undoCharges += count;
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

    if (s.isConcert && s.status === 'playing') {
      s.beatPhase = this.melody.getBeatInfo(nowSec).phase;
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
