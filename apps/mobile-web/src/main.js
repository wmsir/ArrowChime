/**
 * 《箭弦清音 · ArrowChime》手游版入口 v1.0.4（PWA + Capacitor Android/iOS 原生桥接）
 *  - 新号零秒直入第 1 关 + 画布手势微引导 + 精简首屏零滚动 + 首页/静态弹窗 rAF 休眠省电
 *  - 跨端统一 share-codec 参数白名单反注入 + 真实箭阵海报 + 局内 Ghost PK/求援标尺 + 6 选 1 安全战书签 + 每日无剧透战报
 *  - 清音试炼塔（周同种子 6 祝福轻肉鸽爬塔）+ 琴心连胜 + 最优破阵皇冠 + 每日三阶悬赏 + 月度手账日历 + 18 项生涯成就
 *  - Capacitor 原生 @capacitor/haptics / @capacitor/preferences（无双重开局）+ 首次隐私弹窗暂停保护 + UTC+8 统一倒计时
 */

import { THEMES } from '../core/canvas-renderer.js';
import {
  ACHIEVEMENTS,
  ARROW_SKIN_CATALOG,
  ArrowChimeEngine,
  COIN_REVIVE_COST,
  DAILY_CHECKIN_REWARDS,
  EMERGENCY_SHIELD_COIN_COST,
  HINT_PACK_COST,
  JOURNEY_UNLOCKS,
  LUCKY_TICKET_BUFFS,
  RELAY_MOVES_PER_TURN,
  REVERSE_PACK_COST,
  THEME_MILESTONE_LEVELS,
  THEME_ORDER,
  THEME_UNLOCK_COSTS,
  TICKET_COIN_REFILL_COST,
  TICKET_REFILL_LADDER,
  TOWER_REROLL_COST,
  UNDO_PACK_COST,
} from '../core/engine.js';
import {
  ALL_SHAPE_IDS,
  CAMPAIGN_LEVEL_COUNT,
  formatDifficultyTier,
  getCampaignLength,
  getChapterSummary,
  getLevelSpec,
  getTodayKey,
  getWeekKey,
  MODE_INFO,
  prewarmLevel,
  REALMS,
} from '../core/levels.js';
import { ENSEMBLE_LABELS, SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from '../core/melodies.js';
import { drawShareCard } from '../core/share-card.js';
import {
  buildDailyEmojiReport,
  encodeShareQuery,
  formatShareLevelLabel,
  formatShareTitle,
  getSafeChallengeTag,
  parseShareQuery,
  pickDefaultChallengeTagId,
  SAFE_CHALLENGE_TAGS,
  SAFE_GIFT_MESSAGES,
} from '../core/share-codec.js';
import { SHAPES } from '../core/shapes.js';
import { startArrowChimeTelemetry } from '../core/telemetry.js';
import { APP_VERSION } from '../core/version.js';
import { WebAudioMusicEngine } from './audio-web.js';

const STORAGE_KEY = 'arrowchime_mobile_save_v1';
const PRIVACY_ACCEPTED_KEY = 'arrowchime_privacy_accepted_v1';
const GLOBAL_TZ_OFFSET_MS = 8 * 3600000;

/** 可插拔原生/Web 激励广告桥接器（接入 Capacitor AdMob / TopOn 等插件后只需挂载 window.ArrowChimeAdBridge） */
function getExternalAdBridge() {
  const bridge = window.ArrowChimeAdBridge;
  if (bridge && typeof bridge.hasRewardedAd === 'function' && typeof bridge.showRewardedVideo === 'function') {
    return bridge;
  }
  return null;
}

function hasWebRewardedAd() {
  const b = getExternalAdBridge();
  return Boolean(b && b.hasRewardedAd());
}

const BANNER_GRADIENTS = {
  classic: ['#3B82F6', '#2563EB'],
  clear_all: ['#2563EB', '#1D4ED8'],
  twist: ['#7C5CFA', '#6243E5'],
  concert: ['#EC4899', '#DB2777'],
  echo: ['#14B8A6', '#0891B2'],
  relay: ['#10B981', '#047857'],
  daily: ['#0EA5E9', '#0284C7'],
  weekly: ['#6366F1', '#4338CA'],
  tower: ['#D97706', '#4338CA'],
  rush: ['#F59E0B', '#D97706'],
  custom: ['#10B981', '#059669'],
  zen: ['#14B8A6', '#0F766E'],
  gift: ['#F43F5E', '#BE123C'],
  season: ['#DC2626', '#92400E'],
  endgame: ['#991B1B', '#450A0A'],
};

/** 首页底部更多玩法卡（含赛季排位与禅韵通栏卡 + 渐进解锁玩法） */
const HOME_MODE_CARDS = [
  { id: 'season', icon: '👑', name: '清音赛季排位 · 1v1 冲王者', fullRow: true },
  { id: 'zen', icon: '🌿', name: '禅韵解压 · 轻音不扣心', fullRow: true },
  { id: 'endgame', icon: '🎯', name: '每日残局' },
  { id: 'echo', icon: '🎧', name: '听音复刻' },
  { id: 'relay', icon: '👥', name: '群接龙' },
  { id: 'clear_all', icon: '✨', name: '全图清空' },
  { id: 'twist', icon: '🧩', name: '机关奇遇' },
  { id: 'concert', icon: '🎼', name: '音律乐章' },
  { id: 'weekly', icon: '', liveWeek: true, name: '每周试炼' },
  { id: 'rush', icon: '⚡', name: '限时冲刺' },
  { id: 'custom', icon: '🎁', name: '工坊与送歌' },
];

/**
 * 🗺 渲染闯关之路本轮 12 关路线图（首页主按钮 / 结算页共用）
 * @param {HTMLElement} el 容器
 * @param {{nodes: Array}} blockMap engine 提供的 getJourneyBlockMap 结果
 * @param {{justDoneStep?: number}} opts justDoneStep：刚通关的那一步，播放点亮动画
 */
function renderJourneyPath(el, blockMap, opts = {}) {
  if (!el) return;
  el.textContent = '';
  if (!blockMap || !Array.isArray(blockMap.nodes)) return;
  for (const n of blockMap.nodes) {
    const node = document.createElement('i');
    const special = n.kind === 'interlude';
    node.className =
      'jp-node ' +
      n.status +
      (special ? ' is-special' : '') +
      (n.isBoss ? ' is-boss' : '') +
      (opts.justDoneStep === n.stepIdx ? ' just-done' : '');
    if (special || n.isBoss) node.textContent = n.icon;
    node.title = `第 ${n.num} 关${n.isBoss ? ' · 关主战' : special ? ' · 插曲' : ''}`;
    el.appendChild(node);
  }
}

/** 「主线第 N 关解锁」统一文案 */
function journeyReqText(modeId) {
  const need = JOURNEY_UNLOCKS[modeId];
  return need ? `主线${need}关解锁` : '继续闯关解锁';
}

/** 原生 Capacitor Haptics（iOS Taptic Engine / Android）+ 网页 navigator.vibrate 自动降级 */
function triggerNativeHaptic(kind) {
  try {
    const capHaptics = window.Capacitor?.Plugins?.Haptics;
    if (capHaptics) {
      if (kind === 'success') {
        capHaptics.notification({ type: 'SUCCESS' }).catch(() => {});
      } else {
        const style = kind === 'heavy' ? 'HEAVY' : kind === 'medium' ? 'MEDIUM' : 'LIGHT';
        capHaptics.impact({ style }).catch(() => {});
      }
      return;
    }
    if (navigator && typeof navigator.vibrate === 'function') {
      const patterns = { light: 10, medium: 20, heavy: [28, 32, 28], success: [16, 40, 22, 40, 38] };
      navigator.vibrate(patterns[kind] || 12);
    }
  } catch {}
}

/** 将存档同步写入 @capacitor/preferences（iOS UserDefaults / Android SharedPreferences 防系统清缓存丢失） */
function syncSaveToNativePreferences(jsonStr) {
  try {
    const prefs = window.Capacitor?.Plugins?.Preferences;
    if (prefs && typeof prefs.set === 'function') {
      prefs.set({ key: STORAGE_KEY, value: jsonStr }).catch(() => {});
    }
  } catch {}
}

/** 统一按东八区（UTC+8）计算距明日新题的倒计时，与 Core getTodayKey 严格对齐 */
function getNextDailyCountdownText(nowMs = Date.now()) {
  const shifted = nowMs + GLOBAL_TZ_OFFSET_MS;
  const nextMidnightShifted = (Math.floor(shifted / 86400000) + 1) * 86400000;
  const diffSec = Math.max(0, Math.floor((nextMidnightShifted - shifted) / 1000));
  const hh = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const ss = String(diffSec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** 统一按东八区（UTC+8）计算距下周一 00:00 的每周轮换倒计时 */
function getNextWeeklyCountdownText(nowMs = Date.now()) {
  const shifted = new Date(nowMs + GLOBAL_TZ_OFFSET_MS);
  const utcDay = shifted.getUTCDay(); // 0=周日..6=周六
  const daysToMon = utcDay === 0 ? 1 : 8 - utcDay;
  const nextMonShifted = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() + daysToMon,
    0,
    0,
    0
  );
  const diffSec = Math.max(0, Math.floor((nextMonShifted - (nowMs + GLOBAL_TZ_OFFSET_MS)) / 1000));
  const dd = Math.floor(diffSec / 86400);
  const hh = Math.floor((diffSec % 86400) / 3600);
  return dd > 0 ? `${dd}天${hh}小时` : `${hh}小时`;
}

class MobileApp {
  constructor() {
    this.audio = new WebAudioMusicEngine();
    this.toastTimer = null;
    this.lastFrameTs = performance.now();
    this._rafId = 0;
    this._lastRushText = '';
    this._lastEagleText = '';
    this._lastVictoryData = null;
    this._lastVictoryRecital = null;
    this._lastGameOverData = null;
    this._lastTowerPayload = null;
    this._selectedTagIdx = null;
    this._selectedCustomShape = 'note';
    this._lastEmptyTapTs = 0;
    this._activeMusicTab = 'songs';
    this._activeStatsTab = 'quests';
    this._inHome = true;
    this._nativeHydrated = false;
    this._animTimers = new Set();
    this._lastSessionId = -1;
    this._appDialogResolver = null;
    this._mediaRecorder = null;
    this._recordChunks = [];
    this._recordedBlobUrl = null;
    this._recordedMimeType = 'video/webm';
    this._isRecording = false;

    this.pointer = {
      down: false,
      dragging: false,
      strumming: false,
      movedBeyondTap: false,
      startX: 0,
      startY: 0,
      panStartX: 0,
      panStartY: 0,
      touches: new Map(),
      pinchDist: 0,
      pinchZoom: 1,
    };

    this.cacheDom();

    this.engine = new ArrowChimeEngine({
      platform: window.Capacitor ? 'capacitor' : 'web',
      analyticsEndpoint: window.ARROWCHIME_CONFIG?.analyticsEndpoint || '',
      audio: this.audio,
      storage: {
        load: () => {
          try {
            const raw = localStorage.getItem(STORAGE_KEY);
            return raw ? JSON.parse(raw) : null;
          } catch {
            return null;
          }
        },
        save: (data) => {
          try {
            const str = JSON.stringify(data);
            localStorage.setItem(STORAGE_KEY, str);
            if (this._nativeHydrated) {
              syncSaveToNativePreferences(str);
            }
          } catch {}
        },
      },
      haptic: {
        light: () => triggerNativeHaptic('light'),
        medium: () => triggerNativeHaptic('medium'),
        heavy: () => triggerNativeHaptic('heavy'),
        success: () => triggerNativeHaptic('success'),
      },
      ui: {
        onHud: (snap) => this.renderHud(snap),
        onToast: (msg, ms) => this.showToast(msg, ms),
        onHeartBreak: (idx) => this.animateHeartBreak(idx),
        onShieldBreak: () => this.animateShieldBreak(),
        onMechanicIntro: (card) => this.openMechanicIntroModal(card),
        onRelayEvent: (payload) => this.openRelayModal(payload),
        onTowerBlessingChoice: (payload) => this.openTowerBlessingModal(payload),
        onSeasonMatchEnd: (payload) => this.openSeasonResultModal(payload),
        onNeedTicketRefill: (payload) => this.openTicketRefillModal(payload),
        onVictory: (data) => this.openVictoryModal(data),
        onGameOver: (data) => this.openGameOverModal(data),
      },
    });

    // ♿ 跟随系统「减少动效」：关闭屏幕震动、彩纸减量
    try {
      const rm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      if (rm) {
        this.engine.setOsReduceMotion(rm.matches);
        rm.addEventListener?.('change', (e) => this.engine.setOsReduceMotion(e.matches));
      }
    } catch {}
    this.bindEvents();
    this._setupBackNavigation();
    this.registerServiceWorker();
    this._boot();
  }

  /** 安全启动：先恢复原生存档（零双重开局）→ 解析分享参数 / 新号零秒直入 L1 / 首页 → 隐私合规检查 */
  async _boot() {
    await this._hydrateFromNativePreferences();
    this._nativeHydrated = true;

    this.audio.setVolume(this.engine.save.settings?.volume ?? 0.9);
    this.audio.setMuted(Boolean(this.engine.save.muted));
    document.body.setAttribute('data-theme', this.engine.save.theme || 'classic');

    const parsedShare = parseShareQuery(window.location.search, {
      todayKey: getTodayKey(),
      weekKey: getWeekKey(),
    });

    if (parsedShare.valid) {
      this.enterGameView();
      this._launchParsedShare(parsedShare);
    } else if (this.engine.shouldAutoEnterFirstLevel()) {
      // 新手零秒直入闯关之路第 1 关（顶部留有首页返回键，Capacitor 下隐私同意前保持暂停）
      this.enterGameView();
      this.engine.startLevel('journey', 0);
    } else {
      // 老玩家进入精简首页，静默预载闯关之路当前关并空闲预热缓存
      const info = this.engine.getJourneyContinueInfo();
      this.engine.startLevel('journey', info.stepIdx, { suppressMechanicIntro: true });
      this.showHomeScreen();
      setTimeout(() => prewarmLevel(info.mode, info.levelIdx), 180);
    }

    // Capacitor 原生 App 首次启动弹隐私政策同意框，同意前引擎保持 paused=true
    this._checkNativePrivacyConsent();
    startArrowChimeTelemetry();
    this.wakeLoop();
  }

  _launchParsedShare(parsed) {
    if (!parsed || !parsed.valid) return;
    const mode = parsed.mode;
    if (mode === 'relay' && parsed.relay) {
      // 👥 群接龙链接：任何进度的玩家都能接棒（最强拉新入口，不受主线解锁限制）
      this.engine.joinRelay(parsed);
      return;
    }
    if (mode === 'custom' && parsed.customSpec) {
      this.engine.startLevel('custom', parsed.customSpec, {
        isShareChallenge: Boolean(parsed.isChallenge),
        challengeMeta: parsed.challengeMeta,
      });
      return;
    }
    if (mode === 'daily' || mode === 'endgame') {
      this.engine.startLevel(mode, parsed.dateKey || getTodayKey(), {
        isShareChallenge: Boolean(parsed.isChallenge),
        challengeMeta: parsed.challengeMeta,
      });
      return;
    }
    if (mode === 'weekly') {
      this.engine.startLevel('weekly', parsed.weekKey || getWeekKey(), {
        isShareChallenge: Boolean(parsed.isChallenge),
        challengeMeta: parsed.challengeMeta,
      });
      return;
    }
    if (mode === 'tower') {
      this.engine.startLevel(
        'tower',
        { weekKey: parsed.weekKey || getWeekKey(), floor: parsed.floor || 1 },
        {
          isShareChallenge: Boolean(parsed.isChallenge || parsed.isPastPeriod || parsed.floor > 1),
          challengeMeta: parsed.challengeMeta,
        }
      );
      return;
    }
    if (mode === 'rush') {
      this.engine.startLevel('rush', 0, {
        isShareChallenge: Boolean(parsed.isChallenge),
        challengeMeta: parsed.challengeMeta,
      });
      return;
    }
    const beyondUnlocked = !this.engine.isLevelUnlocked(mode, parsed.levelIdx);
    this.engine.startLevel(mode, parsed.levelIdx, {
      isShareChallenge: beyondUnlocked || Boolean(parsed.isChallenge),
      challengeMeta: parsed.challengeMeta,
    });
  }

  _checkNativePrivacyConsent() {
    if (!window.Capacitor) return;
    try {
      if (localStorage.getItem(PRIVACY_ACCEPTED_KEY) === '1') return;
    } catch {}
    this.openPrivacyModal(true);
  }

  openPrivacyModal(isFirstConsent = false) {
    this.dom.btnPrivacyClose.classList.toggle('hidden', isFirstConsent);
    this.dom.btnPrivacyDecline.classList.toggle('hidden', !isFirstConsent);
    this.dom.btnPrivacyAgree.textContent = isFirstConsent ? '同意并继续使用' : '我已知晓';
    this.dom.privacyModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openTomorrowPreviewModal(preview) {
    if (!preview) return;
    this._tomorrowPreviewData = preview;
    this.dom.tomorrowPreviewCheckin.textContent = preview.canCheckinToday
      ? `🎁 今日签到 (+${preview.todayCheckinReward}🎵) 还未领，明日续签再得 +${preview.tomorrowCheckinReward}🎵！`
      : `🎁 明天第 ${preview.tomorrowCheckinDay} 天签到可领 +${preview.tomorrowCheckinReward} 🎵 音符币`;
    this.dom.tomorrowPreviewCountdown.textContent = `距明日全球每日同题刷新还有 ${getNextDailyCountdownText().slice(0, 5)} (UTC+8)`;
    const ns = preview.nextSong;
    this.dom.tomorrowPreviewSongTitle.textContent = ns ? `💿 下一首新曲：《${ns.name}》` : '💿 12 首经典名曲静候演奏';
    this.dom.tomorrowPreviewSongSub.textContent =
      ns && preview.starsNeeded > 0
        ? `再攒 ${preview.starsNeeded} ★ 即可解锁，现在就可抢先试听完整主题 🎧`
        : '点击下方立即试听完整主题旋律，明天再来一起奏响！';
    this.dom.btnTomorrowPreviewSong.classList.toggle('hidden', !ns);
    this.dom.tomorrowPreviewModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openMechanicIntroModal(card) {
    if (!card) return;
    if (this._inHome) {
      // 首页静默预载时不弹说明卡，直接确认，避免听音复刻等待说明卡而不开始示范
      this.engine.acknowledgeMechanicIntro();
      return;
    }
    this.dom.mechIntroIcon.textContent = card.icon || '🧩';
    this.dom.mechIntroTitle.textContent = card.title || '新机关说明';
    this.dom.mechIntroSummary.textContent = card.summary || '';
    this.dom.mechIntroTip.textContent = card.tip ? `💡 ${card.tip}` : '';
    this.dom.mechIntroTip.classList.toggle('hidden', !card.tip);
    this.dom.mechanicIntroModal.classList.remove('hidden');
    this.syncPauseState();
  }

  async _hydrateFromNativePreferences() {
    try {
      const prefs = window.Capacitor?.Plugins?.Preferences;
      if (!prefs || typeof prefs.get !== 'function') return;
      const localRaw = localStorage.getItem(STORAGE_KEY);
      if (localRaw) return;
      const res = await prefs.get({ key: STORAGE_KEY });
      if (res && res.value) {
        localStorage.setItem(STORAGE_KEY, res.value);
        // 传入 skipStartLevel: true 杜绝原生存档恢复触发双重开局！
        this.engine.importSaveJson(res.value, { skipStartLevel: true });
      }
    } catch {}
  }

  cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.dom = {
      homeScreen: $('homeScreen'),
      gameShell: $('gameShell'),
      homeWallet: $('homeWallet'),
      homeStars: $('homeStars'),
      homeCoins: $('homeCoins'),
      homeCrownSep: $('homeCrownSep'),
      homeCrownWrap: $('homeCrownWrap'),
      homeCrowns: $('homeCrowns'),
      btnHomeCheckin: $('btnHomeCheckin'),
      btnHomeSettings: $('btnHomeSettings'),
      btnHomeContinue: $('btnHomeContinue'),
      homeStreakBadge: $('homeStreakBadge'),
      homePlayMain: $('homePlayMain'),
      homeJourneyPath: $('homeJourneyPath'),
      victoryJourney: $('victoryJourney'),
      victoryJourneyPath: $('victoryJourneyPath'),
      victoryJourneyText: $('victoryJourneyText'),
      victoryUnlockCard: $('victoryUnlockCard'),
      victoryUnlockIcon: $('victoryUnlockIcon'),
      victoryUnlockTitle: $('victoryUnlockTitle'),
      victoryUnlockPitch: $('victoryUnlockPitch'),
      homePlaySub: $('homePlaySub'),
      homeRealmText: $('homeRealmText'),
      btnHomeDaily: $('btnHomeDaily'),
      homeDailyMonth: $('homeDailyMonth'),
      homeDailyDay: $('homeDailyDay'),
      homeDailyMeta: $('homeDailyMeta'),
      btnHomeTower: $('btnHomeTower'),
      homeTowerMeta: $('homeTowerMeta'),
      btnHomeAlbum: $('btnHomeAlbum'),
      homeAlbumMeta: $('homeAlbumMeta'),
      btnHomeGoals: $('btnHomeGoals'),
      homeGoalsMeta: $('homeGoalsMeta'),
      btnHomeLevels: $('btnHomeLevels'),
      homeModesGrid: $('homeModesGrid'),

      btnBackHome: $('btnBackHome'),
      hudCoins: $('hudCoins'),
      canvas: $('gameCanvas'),
      canvasWrap: $('canvasWrap'),
      modePills: $('modePills'),
      cardBanner: $('cardBanner'),
      bannerTitle: $('bannerTitle'),
      levelMeta: $('levelMeta'),
      statsMeta: $('statsMeta'),
      hearts: Array.from(document.querySelectorAll('#heartsBar .heart')),
      hudShieldBadge: $('hudShieldBadge'),
      rushTimer: $('rushTimer'),
      comboPill: $('comboPill'),
      hudStreakPill: $('hudStreakPill'),
      musicChip: $('musicChip'),
      harmonyFill: $('harmonyFill'),
      beatDot: $('beatDot'),
      musicTitle: $('musicTitle'),
      phraseProgress: $('phraseProgress'),
      musicTier: $('musicTier'),
      btnChordBurst: $('btnChordBurst'),
      btnEchoReplay: $('btnEchoReplay'),
      btnRelayPass: $('btnRelayPass'),
      relayModal: $('relayModal'),
      relayModalEmoji: $('relayModalEmoji'),
      relayModalTitle: $('relayModalTitle'),
      relayModalSub: $('relayModalSub'),
      relayModalStats: $('relayModalStats'),
      relayModalTip: $('relayModalTip'),
      btnRelayShare: $('btnRelayShare'),
      btnRelayNew: $('btnRelayNew'),
      btnRelayHome: $('btnRelayHome'),
      pkStatusPill: $('pkStatusPill'),
      towerBlessingsBar: $('towerBlessingsBar'),
      hudCompanionPill: $('hudCompanionPill'),
      btnRecenter: $('btnRecenter'),
      subBanner: $('subBanner'),
      toastMsg: $('toastMsg'),
      brandTitle: $('brandTitle'),
      progressFooter: $('progressFooter'),

      btnHint: $('btnHint'),
      hintCount: $('hintCount'),
      btnSightlines: $('btnSightlines'),
      btnReverse: $('btnReverse'),
      reverseCount: $('reverseCount'),
      btnUndo: $('btnUndo'),
      undoCount: $('undoCount'),
      btnZoom: $('btnZoom'),
      zoomLabel: $('zoomLabel'),
      btnRestart: $('btnRestart'),
      btnMusic: $('btnMusic'),
      btnLevels: $('btnLevels'),
      btnStats: $('btnStats'),
      statsRedDot: $('statsRedDot'),
      btnTheme: $('btnTheme'),
      btnMute: $('btnMute'),
      iconSoundOn: $('iconSoundOn'),
      iconSoundOff: $('iconSoundOff'),
      btnHelp: $('btnHelp'),
      btnShare: $('btnShare'),
      btnRecord: $('btnRecord'),
      btnPrevLevel: $('btnPrevLevel'),
      btnNextLevelQuick: $('btnNextLevelQuick'),

      musicModal: $('musicModal'),
      tabSongs: $('tabSongs'),
      tabTimbres: $('tabTimbres'),
      tabCompanion: $('tabCompanion'),
      tabPavilion: $('tabPavilion'),
      musicAlbumHint: $('musicAlbumHint'),
      songList: $('songList'),
      timbreList: $('timbreList'),
      companionPanel: $('companionPanel'),
      pavilionPanel: $('pavilionPanel'),

      statsModal: $('statsModal'),
      tabStatsQuests: $('tabStatsQuests'),
      tabStatsCalendar: $('tabStatsCalendar'),
      tabStatsCodex: $('tabStatsCodex'),
      tabStatsCareer: $('tabStatsCareer'),
      statsQuestsPanel: $('statsQuestsPanel'),
      statsCalendarPanel: $('statsCalendarPanel'),
      statsCodexPanel: $('statsCodexPanel'),
      statsCareerPanel: $('statsCareerPanel'),
      codexSummary: $('codexSummary'),
      codexShapeGrid: $('codexShapeGrid'),
      codexMechGrid: $('codexMechGrid'),
      checkinCard: $('checkinCard'),
      checkinSub: $('checkinSub'),
      btnClaimCheckin: $('btnClaimCheckin'),
      checkinDays: $('checkinDays'),
      dailyQuestsProgress: $('dailyQuestsProgress'),
      dailyQuestsList: $('dailyQuestsList'),
      btnClaimQuestBonus: $('btnClaimQuestBonus'),
      calMonthTitle: $('calMonthTitle'),
      calMonthCount: $('calMonthCount'),
      btnRepairStreak: $('btnRepairStreak'),
      monthCalendarGrid: $('monthCalendarGrid'),
      calEarnedTitle: $('calEarnedTitle'),
      monthMilestonesList: $('monthMilestonesList'),
      goalsList: $('goalsList'),
      careerGrid: $('careerGrid'),
      achProgressLabel: $('achProgressLabel'),
      achList: $('achList'),

      towerBlessingModal: $('towerBlessingModal'),
      towerModalFloorPill: $('towerModalFloorPill'),
      towerModalScorePill: $('towerModalScorePill'),
      towerModalTitle: $('towerModalTitle'),
      towerModalStatus: $('towerModalStatus'),
      towerChoicesList: $('towerChoicesList'),
      towerOwnedStrip: $('towerOwnedStrip'),
      btnTowerReroll: $('btnTowerReroll'),
      btnTowerMidShare: $('btnTowerMidShare'),

      seasonModal: $('seasonModal'),
      seasonModalTitle: $('seasonModalTitle'),
      seasonDaysLeft: $('seasonDaysLeft'),
      seasonSettlementBanner: $('seasonSettlementBanner'),
      seasonSettlementText: $('seasonSettlementText'),
      btnAckSeasonSettlement: $('btnAckSeasonSettlement'),
      seasonEmblem: $('seasonEmblem'),
      seasonRankLabel: $('seasonRankLabel'),
      seasonStarsRow: $('seasonStarsRow'),
      seasonPromoPill: $('seasonPromoPill'),
      seasonTagline: $('seasonTagline'),
      seasonBraveryLabel: $('seasonBraveryLabel'),
      seasonShieldLabel: $('seasonShieldLabel'),
      seasonBraveryFill: $('seasonBraveryFill'),
      seasonStatsGrid: $('seasonStatsGrid'),
      seasonDailyCoinsLabel: $('seasonDailyCoinsLabel'),
      seasonMilestonesGrid: $('seasonMilestonesGrid'),
      seasonTicketRow: $('seasonTicketRow'),
      seasonTicketStatus: $('seasonTicketStatus'),
      btnOpenTicketRefill: $('btnOpenTicketRefill'),
      seasonHistoryBox: $('seasonHistoryBox'),
      btnStartSeasonMatch: $('btnStartSeasonMatch'),

      seasonResultModal: $('seasonResultModal'),
      seasonResultTitle: $('seasonResultTitle'),
      seasonResultSub: $('seasonResultSub'),
      seasonResultBadge: $('seasonResultBadge'),
      seasonResultRank: $('seasonResultRank'),
      seasonResultDelta: $('seasonResultDelta'),
      seasonResultMeta: $('seasonResultMeta'),
      btnSeasonDoubleReward: $('btnSeasonDoubleReward'),
      btnSeasonEmergencyShield: $('btnSeasonEmergencyShield'),
      btnSeasonNextMatch: $('btnSeasonNextMatch'),
      btnSeasonBackHub: $('btnSeasonBackHub'),

      ticketRefillModal: $('ticketRefillModal'),
      ticketRefillBanner: $('ticketRefillBanner'),
      ticketLadderTitle: $('ticketLadderTitle'),
      ticketLadderHint: $('ticketLadderHint'),
      ticketLadderSteps: $('ticketLadderSteps'),
      ticketBuffPool: $('ticketBuffPool'),
      btnTicketRefillPrimary: $('btnTicketRefillPrimary'),
      btnTicketRefillGoPlay: $('btnTicketRefillGoPlay'),

      settingsModal: $('settingsModal'),
      themeGrid: $('themeGrid'),
      skinGrid: $('skinGrid'),
      settingVolume: $('settingVolume'),
      settingVolumeVal: $('settingVolumeVal'),
      settingAmbient: $('settingAmbient'),
      settingHaptic: $('settingHaptic'),
      settingStrum: $('settingStrum'),
      settingColorblind: $('settingColorblind'),
      settingReduceMotion: $('settingReduceMotion'),
      settingUnlockAll: $('settingUnlockAll'),
      btnExportSave: $('btnExportSave'),
      btnImportSave: $('btnImportSave'),
      btnResetSave: $('btnResetSave'),
      btnOpenPrivacy: $('btnOpenPrivacy'),

      mechanicIntroModal: $('mechanicIntroModal'),
      mechIntroIcon: $('mechIntroIcon'),
      mechIntroTitle: $('mechIntroTitle'),
      mechIntroSummary: $('mechIntroSummary'),
      mechIntroTip: $('mechIntroTip'),
      btnMechIntroOk: $('btnMechIntroOk'),

      privacyModal: $('privacyModal'),
      btnPrivacyClose: $('btnPrivacyClose'),
      btnPrivacyAgree: $('btnPrivacyAgree'),
      btnPrivacyDecline: $('btnPrivacyDecline'),

      victoryModal: $('victoryModal'),
      victoryStars: $('victoryStars'),
      victoryNewRecord: $('victoryNewRecord'),
      victoryParCrown: $('victoryParCrown'),
      victoryGiftCard: $('victoryGiftCard'),
      victoryGiftTitle: $('victoryGiftTitle'),
      victoryGiftText: $('victoryGiftText'),
      victoryCoinBadge: $('victoryCoinBadge'),
      victoryCoinText: $('victoryCoinText'),
      victoryChestText: $('victoryChestText'),
      btnDoubleCoins: $('btnDoubleCoins'),
      victoryStarReason: $('victoryStarReason'),
      victoryTitle: $('victoryTitle'),
      victorySub: $('victorySub'),
      statMoves: $('statMoves'),
      statPar: $('statPar'),
      statTime: $('statTime'),
      statCombo: $('statCombo'),
      victoryNewSongBanner: $('victoryNewSongBanner'),
      victoryGoalTeaser: $('victoryGoalTeaser'),
      victoryGoalLabel: $('victoryGoalLabel'),
      victoryGoalPct: $('victoryGoalPct'),
      victoryGoalFill: $('victoryGoalFill'),
      btnCycleVictoryTag: $('btnCycleVictoryTag'),
      victoryTagText: $('victoryTagText'),
      btnVictoryNext: $('btnVictoryNext'),
      btnPlayRecital: $('btnPlayRecital'),
      btnVictoryGiftCard: $('btnVictoryGiftCard'),
      btnKeepClearing: $('btnKeepClearing'),
      btnVictoryShare: $('btnVictoryShare'),
      victoryShareLabel: $('victoryShareLabel'),
      btnExportVideo: $('btnExportVideo'),
      btnCopyDailyReport: $('btnCopyDailyReport'),
      btnVictoryReplay: $('btnVictoryReplay'),

      gameOverModal: $('gameOverModal'),
      gameOverEmoji: $('gameOverEmoji'),
      gameOverTitle: $('gameOverTitle'),
      gameOverSub: $('gameOverSub'),
      gameOverStreakHint: $('gameOverStreakHint'),
      gameOverAssistHint: $('gameOverAssistHint'),
      btnRevive: $('btnRevive'),
      btnRetry: $('btnRetry'),
      btnTowerOverShare: $('btnTowerOverShare'),
      btnGameOverHelp: $('btnGameOverHelp'),

      tomorrowPreviewModal: $('tomorrowPreviewModal'),
      tomorrowPreviewCheckin: $('tomorrowPreviewCheckin'),
      tomorrowPreviewCountdown: $('tomorrowPreviewCountdown'),
      tomorrowPreviewSongTitle: $('tomorrowPreviewSongTitle'),
      tomorrowPreviewSongSub: $('tomorrowPreviewSongSub'),
      btnTomorrowPreviewSong: $('btnTomorrowPreviewSong'),
      btnTomorrowPreviewClose: $('btnTomorrowPreviewClose'),

      levelsModal: $('levelsModal'),
      levelsModalTitle: $('levelsModalTitle'),
      tabCampaign: $('tabCampaign'),
      tabCustom: $('tabCustom'),
      tabJourney: $('tabJourney'),
      campaignPanel: $('campaignPanel'),
      customPanel: $('customPanel'),
      journeyPanel: $('journeyPanel'),
      journeyRoundTitle: $('journeyRoundTitle'),
      journeyRoundMeta: $('journeyRoundMeta'),
      journeyRoundPath: $('journeyRoundPath'),
      journeyGrid: $('journeyGrid'),
      btnJourneyPrevRound: $('btnJourneyPrevRound'),
      btnJourneyNextRound: $('btnJourneyNextRound'),
      jumpLevelInput: $('jumpLevelInput'),
      btnJumpLevel: $('btnJumpLevel'),
      realmTabs: $('realmTabs'),
      tierTabs: $('tierTabs'),
      tierSummary: $('tierSummary'),
      levelsGrid: $('levelsGrid'),

      customShapeGrid: $('customShapeGrid'),
      customDiff: $('customDiff'),
      customDiffVal: $('customDiffVal'),
      customSeed: $('customSeed'),
      btnRandomSeed: $('btnRandomSeed'),
      customObj: $('customObj'),
      customTwist: $('customTwist'),
      customGiftSong: $('customGiftSong'),
      customGiftMsg: $('customGiftMsg'),
      btnSendMusicalGift: $('btnSendMusicalGift'),
      btnStartCustom: $('btnStartCustom'),

      helpModal: $('helpModal'),
      appDialogModal: $('appDialogModal'),
      appDialogTitle: $('appDialogTitle'),
      appDialogMessage: $('appDialogMessage'),
      appDialogInput: $('appDialogInput'),
      btnAppDialogClose: $('btnAppDialogClose'),
      btnAppDialogCancel: $('btnAppDialogCancel'),
      btnAppDialogConfirm: $('btnAppDialogConfirm'),
    };
  }

  /** 判断当前是否需要驱动 60fps 渲染循环（首页与静态弹窗期间自动休眠省电！） */
  shouldRunLoop() {
    if (this._inHome || document.hidden) return false;
    if (!this.isAnyModalOpen()) return true;
    const fx = this.engine.state?.effects;
    return Boolean(Array.isArray(fx) && fx.length > 0);
  }

  wakeLoop() {
    if (this._rafId || !this.shouldRunLoop()) return;
    this.lastFrameTs = performance.now();
    this._rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  showHomeScreen() {
    if (this._swUpdateReady && !this._swReloading) {
      this._applySwUpdate();
      return;
    }
    this.stopCanvasRecording();
    this._inHome = true;
    this.hideAllModals();
    this.dom.gameShell.classList.add('hidden');
    this.dom.homeScreen.classList.remove('hidden');
    this.engine.setPaused(true);
    this.renderHomeScreen();
  }

  enterGameView() {
    this._inHome = false;
    this.dom.homeScreen.classList.add('hidden');
    this.dom.gameShell.classList.remove('hidden');
    this.attachAndResizeCanvas();
    this.syncPauseState();
    this.wakeLoop();
  }

  renderHomeScreen() {
    const snap = this.engine.getHudSnapshot();
    const unlocks = snap.unlocks;
    this.dom.homeStars.textContent = String(snap.totalStars);
    this.dom.homeCoins.textContent = String(snap.coins);

    const crowns = snap.totalParCrowns || 0;
    this.dom.homeCrownSep.classList.toggle('hidden', crowns <= 0);
    this.dom.homeCrownWrap.classList.toggle('hidden', crowns <= 0);
    this.dom.homeCrowns.textContent = String(crowns);

    this.dom.btnHomeCheckin.textContent = snap.canCheckinToday ? '🎁 签到' : `✓ ${snap.checkinStreak}天`;
    this.dom.btnHomeCheckin.classList.toggle('accent', snap.canCheckinToday);
    this.dom.btnHomeCheckin.classList.toggle('claimed', !snap.canCheckinToday);

    // 🗺 闯关之路：主 CTA 永远指向主线下一关（插曲 / 关主战自动编排）
    const jInfo = this.engine.getJourneyContinueInfo();
    this.dom.homePlayMain.textContent = jInfo.isFresh
      ? '▶ 开始第 1 关'
      : jInfo.isBoss
        ? `👑 挑战第 ${jInfo.num} 关 · 关主`
        : `▶ 继续第 ${jInfo.num} 关`;
    const bossTip = jInfo.isBoss ? '首通 +20🎵' : `距关主 ${jInfo.stepsToBoss} 关`;
    this.dom.homePlaySub.textContent = jInfo.interlude
      ? `${jInfo.icon} ${jInfo.label} · ${jInfo.tierLabel} · ${bossTip}`
      : `${jInfo.isBoss ? '👑 关主战' : '解救蓝箭'} · ${jInfo.levelName} · ${jInfo.tierLabel}${jInfo.isBoss ? ` · ${bossTip}` : ''}`;

    // 琴心连胜火焰标
    const streakCur = snap.winStreak?.current || 0;
    const prePct = streakCur >= 10 ? 65 : streakCur >= 5 ? 45 : streakCur >= 2 ? 25 : 0;
    this.dom.homeStreakBadge.classList.toggle('hidden', streakCur < 2);
    if (streakCur >= 2) {
      this.dom.homeStreakBadge.textContent = `🔥 ${streakCur}连胜 · 预充${prePct}%`;
    }

    // 主按钮内嵌闯关之路本轮路线图（12 关一轮，第 12 关为关主）
    renderJourneyPath(this.dom.homeJourneyPath, jInfo.blockMap);
    this.dom.homeRealmText.textContent = `${jInfo.realm.badge}第 ${jInfo.blockMap.block + 1} 轮`;
    this.dom.btnHomeContinue.setAttribute(
      'aria-label',
      `${this.dom.homePlayMain.textContent}，${this.dom.homePlaySub.textContent}，本轮已完成 ${jInfo.blockDone}/${jInfo.blockSize} 关`
    );

    // 每日挑战动态日历
    const todayStr = getTodayKey();
    this.dom.homeDailyMonth.textContent = `${Number(todayStr.slice(5, 7))}月`;
    this.dom.homeDailyDay.textContent = String(Number(todayStr.slice(8, 10)));
    const dailyUnlocked = Boolean(unlocks.modes.daily);
    this.dom.btnHomeDaily.classList.toggle('locked', !dailyUnlocked);
    this.dom.homeDailyMeta.textContent = !dailyUnlocked
      ? `🔒 ${journeyReqText('daily')}`
      : snap.dailyCompletedToday
        ? `✓ 今日已破 · 连签 ${snap.stats.dailyStreak || 1}天`
        : `连签 ${snap.stats.dailyStreak || 0}天 · 距新题 ${getNextDailyCountdownText().slice(0, 5)}`;

    // 清音试炼塔核心卡
    const towerUnlocked = Boolean(unlocks.modes.tower);
    const towerInfo = snap.tower || this.engine.getTowerState();
    this.dom.btnHomeTower.classList.toggle('locked', !towerUnlocked);
    if (!towerUnlocked) {
      this.dom.homeTowerMeta.textContent = `🔒 ${journeyReqText('tower')}`;
    } else if (towerInfo.activeRun) {
      this.dom.homeTowerMeta.textContent = `▶ 继续第 ${towerInfo.activeRun.floor} 层 · ❤️${towerInfo.activeRun.lives}`;
    } else if (towerInfo.bestFloor > 0) {
      this.dom.homeTowerMeta.textContent = `本周最高 F${towerInfo.bestFloor} · 余 ${getNextWeeklyCountdownText()}`;
    } else {
      this.dom.homeTowerMeta.textContent = `周同塔爬层 · 6祝福+4觉醒`;
    }

    const unlockedSongCnt = SONGS.filter((s) => this.engine.isSongUnlocked(s.id)).length;
    const activePet = snap.companion?.active;
    const pavSum = snap.pavilion?.summary;
    this.dom.homeAlbumMeta.textContent = activePet && pavSum
      ? `${unlockedSongCnt}/${SONGS.length}曲 · ${activePet.icon}Lv.${activePet.stage?.level || 1} · 雅阁${pavSum.ownedCount}/${pavSum.totalCount}`
      : `已收藏 ${unlockedSongCnt}/${SONGS.length} 首名曲`;

    const claimableGoals = this.engine.getNewcomerGoalStatuses().filter((g) => g.done && !g.claimed).length;
    const totalClaimable = (snap.dailyQuestClaimable || 0) + claimableGoals;
    this.dom.homeGoalsMeta.textContent =
      totalClaimable > 0
        ? `🎁 ${totalClaimable} 项奖励可领!`
        : `图鉴 ${snap.discoveredShapeCount}/${snap.totalShapes} · 成就 ${snap.achievementsCount}/${snap.achievementsTotal}`;

    this.dom.homeModesGrid.innerHTML = '';
    const curWeekNum = `W${String(Number(getWeekKey().slice(6)) || 1)}`;
    const nextUnlockId = unlocks.nextUnlock ? unlocks.nextUnlock.id : null;
    HOME_MODE_CARDS.forEach((m) => {
      const unlocked = Boolean(unlocks.modes[m.id]);
      const reqText = journeyReqText(m.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      if (m.fullRow) btn.style.gridColumn = '1 / -1';
      const isFreshNew = unlocked && (m.id === 'echo' || m.id === 'relay' || m.id === 'endgame') && !this.engine._hasModeProgress(m.id);
      const isNextUnlock = !unlocked && m.id === nextUnlockId;
      btn.className =
        'home-mode-btn' +
        (unlocked ? '' : ' locked') +
        (m.id === 'season' && unlocked ? ' season-card' : '') +
        (isFreshNew ? ' is-new' : '') +
        (isNextUnlock ? ' is-next' : '');
      let hint = unlocked ? '点击进入' : m.id === nextUnlockId ? `再过${unlocks.nextUnlock.stepsLeft}关` : reqText;
      if (unlocked && m.id === 'season') {
        const st = snap.season || this.engine.getSeasonState();
        hint = `${st.meta.code} · ${st.rank.badge}${st.rank.shortLabel} · 余${st.daysLeft}天`;
      }
      if (unlocked && m.id === 'endgame') hint = snap.endgameCompletedToday ? '✓ 今日已破' : '1心限步 · 脑力残局';
      if (unlocked && m.id === 'zen') hint = '无扣心自动续盘 · 调性轻音';
      if (unlocked && m.id === 'custom') hint = '22剪影 · 打包送歌';
      if (unlocked && m.id === 'echo') hint = '听旋律·记顺序';
      if (unlocked && m.id === 'relay') hint = '群友轮流拆';
      if (unlocked && m.id === 'weekly') hint = snap.weeklyCompletedThisWeek ? '✓ 本周已破' : '首通 +45🎵';
      const icoHtml = !unlocked
        ? '<span class="hm-ico">🔒</span>'
        : m.liveWeek
          ? `<span class="live-cal-badge weekly weekly-sm" aria-hidden="true"><em>周试</em><strong>${curWeekNum}</strong></span>`
          : `<span class="hm-ico">${m.icon}</span>`;
      btn.innerHTML = `
        ${icoHtml}
        <span class="hm-name">${m.name}</span>
        <span class="hm-hint">${hint}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`🔒 ${m.name}：${reqText}（也可在设置中一键全开）`);
          return;
        }
        this.launchModeById(m.id);
      });
      this.dom.homeModesGrid.appendChild(btn);
    });
  }

  /** 统一的「进入某玩法」入口（首页玩法卡 / 结算页解锁卡 / 返回导航共用） */
  launchModeById(id) {
    this.audio.ensureContext();
    this.hideAllModals();
    if (id === 'season') {
      this.openSeasonModal();
      return;
    }
    this.enterGameView();
    if (id === 'custom') {
      this.openLevelsModal();
      this.setLevelsTab('custom');
    } else if (id === 'relay') {
      this.engine.startRelay();
    } else if (id === 'tower') {
      this.engine.startTowerRun({ resume: Boolean(this.engine.getTowerState().activeRun) });
    } else if (id === 'daily' || id === 'rush' || id === 'weekly' || id === 'zen' || id === 'endgame') {
      this.engine.startLevel(id, 0);
    } else {
      this.engine.startLevel(id, this.engine.getSavedLevelIdx(id));
    }
  }

  getAllModals() {
    return [
      this.dom.victoryModal,
      this.dom.gameOverModal,
      this.dom.towerBlessingModal,
      this.dom.seasonModal,
      this.dom.seasonResultModal,
      this.dom.ticketRefillModal,
      this.dom.levelsModal,
      this.dom.helpModal,
      this.dom.musicModal,
      this.dom.statsModal,
      this.dom.settingsModal,
      this.dom.mechanicIntroModal,
      this.dom.relayModal,
      this.dom.tomorrowPreviewModal,
      this.dom.privacyModal,
      this.dom.appDialogModal,
    ];
  }

  isAnyModalOpen() {
    return this.getAllModals().some((m) => m && !m.classList.contains('hidden'));
  }

  _isOpen(el) {
    return Boolean(el) && !el.classList.contains('hidden');
  }

  /**
   * ⬅ 统一「返回」语义（Android 物理返回键 / 浏览器与 PWA 返回手势 / Esc 共用）：
   * 关闭最上层弹窗 → 结算或失败弹窗直接回首页 → 局内回首页；在首页时返回 false 交给系统。
   * @returns {boolean} 是否已消费本次返回
   */
  handleBackAction() {
    const d = this.dom;
    if (this.isAnyModalOpen()) {
      if (this._isOpen(d.appDialogModal)) {
        this._resolveAppDialog(null);
        return true;
      }
      // 隐私协议：返回键交给系统（再按一次退出），不视为同意；试炼塔三选一必须明确选择
      if (this._isOpen(d.privacyModal)) return false;
      if (this._isOpen(d.towerBlessingModal)) return true;
      if (this._isOpen(d.mechanicIntroModal)) {
        d.btnMechIntroOk.click();
        return true;
      }
      if (
        this._isOpen(d.victoryModal) ||
        this._isOpen(d.gameOverModal) ||
        this._isOpen(d.relayModal) ||
        this._isOpen(d.seasonResultModal)
      ) {
        this.hideAllModals();
        d.btnBackHome.click();
        return true;
      }
      this.hideAllModals();
      this.syncPauseState();
      return true;
    }
    if (!this._inHome) {
      d.btnBackHome.click();
      return true;
    }
    return false;
  }

  /** Android（Capacitor）物理返回键 + 网页/PWA 历史返回：逐层返回，首页再按一次才退出 */
  _setupBackNavigation() {
    const capApp = window.Capacitor?.Plugins?.App;
    const isNative = Boolean(window.Capacitor?.isNativePlatform?.());
    if (isNative && capApp && typeof capApp.addListener === 'function') {
      capApp.addListener('backButton', () => {
        if (this.handleBackAction()) {
          this._lastBackPressAt = 0; // 被游戏内消费的返回不计入「连按两次退出」
          return;
        }
        const now = Date.now();
        if (now - (this._lastBackPressAt || 0) < 2000) {
          capApp.exitApp?.();
          return;
        }
        this._lastBackPressAt = now;
        this.showToast('再按一次返回键退出游戏', 1800);
      });
      return;
    }
    if (isNative || !window.history || typeof window.history.pushState !== 'function') return;
    try {
      window.history.replaceState({ acRoot: true }, '');
      window.history.pushState({ acGuard: true }, '');
    } catch {
      return;
    }
    window.addEventListener('popstate', () => {
      if (this.handleBackAction()) {
        // 已在应用内消费：补回守卫记录，下一次返回仍由游戏接管
        try {
          window.history.pushState({ acGuard: true }, '');
        } catch {}
      } else {
        // 首页无可关闭内容：真正离开（回到上一个网页 / 退出 PWA）
        window.history.back();
      }
    });
  }

  syncPauseState() {
    this.engine.setPaused(this._inHome || document.hidden || this.isAnyModalOpen());
    this.wakeLoop();
  }

  attachAndResizeCanvas() {
    const rect = this.dom.canvasWrap.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width));
    const cssH = Math.max(210, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dom.canvas.style.width = `${cssW}px`;
    this.dom.canvas.style.height = `${cssH}px`;
    this.engine.attachCanvas(this.dom.canvas, this.dom.canvas.getContext('2d'), cssW, cssH, dpr);
    this.engine.renderer.render(this.engine.state, 0.016, performance.now() / 1000);
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      // 已有旧版 SW 在控制页面时，新版 SW 接管 = 发版更新：回到首页（或已在首页且无弹窗）时自动刷新到新版本
      const hadController = Boolean(navigator.serviceWorker.controller);
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || this._swUpdateReady) return;
        this._swUpdateReady = true;
        if (this._inHome && !this.isAnyModalOpen()) this._applySwUpdate();
        else this.showToast('✨ 新版本已下载，回到首页时自动更新', 2600);
      });
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    // 刷新后告知玩家已更新到哪个版本
    try {
      const updatedFrom = sessionStorage.getItem('ac_sw_updated');
      if (updatedFrom) {
        sessionStorage.removeItem('ac_sw_updated');
        setTimeout(() => this.showToast(`🎉 已更新到 v${APP_VERSION}`, 2400), 600);
      }
    } catch {}
  }

  _applySwUpdate() {
    if (!this._swUpdateReady || this._swReloading) return;
    this._swReloading = true;
    try {
      sessionStorage.setItem('ac_sw_updated', APP_VERSION);
    } catch {}
    this.engine.persistSave?.();
    // 去掉分享深链参数再刷新，避免更新后重复进入同一条分享 / 接龙
    window.location.replace(window.location.pathname);
  }

  showToast(text, durationMs = 2000) {
    clearTimeout(this.toastTimer);
    this.dom.toastMsg.textContent = text;
    this.dom.toastMsg.classList.remove('hidden');
    this.toastTimer = setTimeout(() => this.dom.toastMsg.classList.add('hidden'), durationMs);
  }

  _clearNewSongPreviewTimer() {
    if (this._newSongPreviewTimer) {
      clearTimeout(this._newSongPreviewTimer);
      this._newSongPreviewTimer = null;
    }
  }

  _scheduleAnimTimer(fn, ms) {
    const id = setTimeout(() => {
      this._animTimers.delete(id);
      fn();
    }, ms);
    this._animTimers.add(id);
    return id;
  }

  _clearAnimTimers() {
    for (const id of this._animTimers) {
      clearTimeout(id);
    }
    this._animTimers.clear();
    if (Array.isArray(this.dom.hearts)) {
      this.dom.hearts.forEach((el) => el && el.classList.remove('breaking'));
    }
    if (this.dom.hudShieldBadge) {
      this.dom.hudShieldBadge.classList.remove('breaking');
    }
  }

  _resolveAppDialog(result) {
    const resolver = this._appDialogResolver;
    this._appDialogResolver = null;
    if (this.dom.appDialogModal) {
      this.dom.appDialogModal.classList.add('hidden');
    }
    this.syncPauseState();
    if (resolver) resolver(result);
  }

  openConfirmDialog({ title = '确认操作', message = '', confirmText = '确定', cancelText = '取消', danger = false } = {}) {
    if (this._appDialogResolver) {
      this._resolveAppDialog(false);
    }
    this._appDialogMode = 'confirm';
    this.dom.appDialogTitle.textContent = title;
    this.dom.appDialogMessage.textContent = message;
    this.dom.appDialogInput.classList.add('hidden');
    this.dom.appDialogInput.value = '';
    this.dom.appDialogInput.readOnly = false;
    this.dom.btnAppDialogCancel.textContent = cancelText;
    this.dom.btnAppDialogCancel.classList.remove('hidden');
    this.dom.btnAppDialogConfirm.textContent = confirmText;
    this.dom.btnAppDialogConfirm.classList.toggle('btn-danger', Boolean(danger));
    this.dom.appDialogModal.classList.remove('hidden');
    this.syncPauseState();
    return new Promise((resolve) => {
      this._appDialogResolver = (val) => resolve(Boolean(val));
      this.dom.btnAppDialogConfirm.focus();
    });
  }

  openPromptDialog({
    title = '请输入',
    message = '',
    defaultValue = '',
    placeholder = '',
    readOnly = false,
    confirmText = readOnly ? '关闭' : '确定',
    cancelText = '取消',
  } = {}) {
    if (this._appDialogResolver) {
      this._resolveAppDialog(null);
    }
    this._appDialogMode = readOnly ? 'copy' : 'prompt';
    this.dom.appDialogTitle.textContent = title;
    this.dom.appDialogMessage.textContent = message;
    this.dom.appDialogInput.value = defaultValue;
    this.dom.appDialogInput.placeholder = placeholder;
    this.dom.appDialogInput.readOnly = Boolean(readOnly);
    this.dom.appDialogInput.classList.remove('hidden');
    this.dom.btnAppDialogCancel.textContent = cancelText;
    this.dom.btnAppDialogCancel.classList.toggle('hidden', Boolean(readOnly));
    this.dom.btnAppDialogConfirm.textContent = confirmText;
    this.dom.btnAppDialogConfirm.classList.remove('btn-danger');
    this.dom.appDialogModal.classList.remove('hidden');
    this.syncPauseState();
    return new Promise((resolve) => {
      this._appDialogResolver = (val) => resolve(typeof val === 'string' ? val : null);
      this.dom.appDialogInput.focus();
      if (readOnly || defaultValue) {
        this.dom.appDialogInput.select();
      }
    });
  }

  hideAllModals() {
    this._clearNewSongPreviewTimer();
    this._clearAnimTimers();
    if (this._appDialogResolver) {
      this._resolveAppDialog(null);
    }
    this.audio.stopRecital();
    this.getAllModals().forEach((m) => m && m.classList.add('hidden'));
    this.syncPauseState();
  }

  animateHeartBreak(idx) {
    const el = this.dom.hearts[idx];
    if (!el) return;
    el.classList.add('breaking', 'lost');
    this._scheduleAnimTimer(() => el.classList.remove('breaking'), 380);
  }

  animateShieldBreak() {
    this.audio.playShieldBreak();
    const el = this.dom.hudShieldBadge;
    if (!el) return;
    el.classList.remove('hidden');
    el.classList.add('breaking');
    this._scheduleAnimTimer(() => {
      el.classList.remove('breaking');
      const hasTowerShield = this.engine.mode === 'tower' && Boolean(this.engine.state?.towerShieldReady);
      const hasTicketShield = Boolean(this.engine.state?.ticketShieldReady);
      const hasAssistShield = (this.engine.state?.failAssistShieldLeft || 0) > 0;
      if (!hasTowerShield && !hasTicketShield && !hasAssistShield) {
        el.classList.add('hidden');
      }
    }, 450);
  }

  renderHud(snap) {
    if (this._lastSessionId !== this.engine.sessionId) {
      this._lastSessionId = this.engine.sessionId;
      this._clearAnimTimers();
    }
    document.body.setAttribute('data-theme', snap.themeId);
    this.dom.iconSoundOn.classList.toggle('hidden', snap.muted);
    this.dom.iconSoundOff.classList.toggle('hidden', !snap.muted);
    this.dom.hudCoins.textContent = `🎵 ${snap.coins}`;

    const claimableNewcomer = this.engine.getNewcomerGoalStatuses().filter((g) => g.done && !g.claimed).length;
    const hasRedDot = Boolean(snap.canCheckinToday || (snap.dailyQuestClaimable || 0) > 0 || claimableNewcomer > 0);
    this.dom.statsRedDot.classList.toggle('hidden', !hasRedDot);

    const unlocks = snap.unlocks;
    this.dom.modePills.querySelectorAll('.mode-pill').forEach((p) => {
      const m = p.dataset.mode;
      // 各模式严格对齐主线「闯关之路」解锁（未解锁的远期模式直接隐藏，减少新手选择负担）
      const unlocked = Boolean(unlocks.modes[m]);
      p.classList.toggle('active', m === snap.mode && !snap.relay);
      p.classList.toggle('locked', !unlocked);
      const isNextUnlock = unlocks.nextUnlock && unlocks.nextUnlock.id === m;
      p.classList.toggle('hidden', !unlocked && m !== 'classic' && !isNextUnlock);
    });

    if (snap.isMusicalGift) {
      this.dom.bannerTitle.textContent = '🎁 好友音乐礼盒';
    } else if (snap.relay) {
      this.dom.bannerTitle.textContent = '👥 群接龙 · 合力解救蓝箭';
    } else if (snap.isShareChallenge && snap.challengeMeta?.isHelpRequest) {
      this.dom.bannerTitle.textContent = '🆘 好友求援破阵';
    } else if (snap.isShareChallenge) {
      this.dom.bannerTitle.textContent = '⚔️ 好友同题挑战';
    } else if (snap.journey && snap.journey.isBoss) {
      this.dom.bannerTitle.textContent = '👑 关主战 · 解救蓝箭';
    } else {
      this.dom.bannerTitle.textContent = snap.modeInfo.banner;
    }

    const [c1, c2] = snap.isMusicalGift
      ? BANNER_GRADIENTS.gift
      : snap.relay
        ? BANNER_GRADIENTS.relay
        : snap.journey && snap.journey.isBoss
          ? ['#F59E0B', '#B45309']
          : BANNER_GRADIENTS[snap.mode] || BANNER_GRADIENTS.classic;
    this.dom.cardBanner.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', snap.themeId === 'blueprint' ? '#070D19' : snap.themeId === 'starry' ? '#0A081A' : c1);
    }

    const tierLabel = snap.diffTier?.label || formatDifficultyTier(snap.spec?.difficulty).label;
    if (snap.isMusicalGift) {
      this.dom.levelMeta.textContent = `🎁 音乐礼盒 ·《${snap.songShortName || '神秘名曲'}》`;
    } else if (snap.mode === 'zen') {
      this.dom.levelMeta.textContent = `🌿 禅韵第 ${snap.spec.num} 盘 · ${snap.shape?.name || '清音'} · 静心解压`;
    } else if (snap.relay) {
      const r = snap.relay;
      const roleTxt = r.role === 'active' ? `你是第 ${r.myTurnNum} 棒` : r.status === 'done' ? '已破阵' : r.status === 'failed' ? '已心碎' : `已传 ${r.turns} 棒`;
      this.dom.levelMeta.textContent = `👥 群接龙 · ${roleTxt} · ${tierLabel}`;
    } else if (snap.journey && !snap.isShareChallenge) {
      const j = snap.journey;
      const tag = j.isBoss ? '👑关主战' : j.interlude ? `${j.icon}${j.label.split(' · ')[1] || j.label}` : snap.spec.name;
      this.dom.levelMeta.textContent = `第 ${j.num} 关 · ${tag} · ${tierLabel}`;
    } else if (snap.mode === 'echo') {
      this.dom.levelMeta.textContent = `🎧 第 ${snap.spec.num} 句 · 《${snap.echo?.songName || snap.spec.name}》`;
    } else if (snap.mode === 'daily') {
      const doneTag = snap.dailyCompletedToday && !snap.isShareChallenge ? ' ✓今日已破' : '';
      this.dom.levelMeta.textContent = `📅 ${snap.spec.name}${doneTag} · ${tierLabel}`;
    } else if (snap.mode === 'endgame') {
      const doneTag = snap.endgameCompletedToday ? ' ✓今日已破' : '';
      this.dom.levelMeta.textContent = `🎯 ${snap.spec.name}${doneTag} · 全网破局率${snap.spec?.globalPassRate || 22}%`;
    } else if (snap.mode === 'weekly') {
      const doneTag = snap.weeklyCompletedThisWeek && !snap.isShareChallenge ? ' ✓本周已破' : '';
      this.dom.levelMeta.textContent = `🏅 ${snap.spec.name}${doneTag} · ${tierLabel}`;
    } else if (snap.mode === 'tower') {
      const bossTag = snap.spec?.isTowerBoss ? ' · 👑塔主回血' : '';
      this.dom.levelMeta.textContent = `🗼 试炼塔 F${snap.towerFloor || snap.spec?.floor || 1}${bossTag} · ${tierLabel}`;
    } else if (snap.mode === 'rush') {
      this.dom.levelMeta.textContent = `⚡ ${snap.spec.name} · 积分 ${snap.rushScore}`;
    } else if (snap.mode === 'concert') {
      this.dom.levelMeta.textContent = `🎼 第 ${snap.spec.num} 乐章 · ${snap.spec.name}`;
    } else if (snap.mode === 'custom') {
      this.dom.levelMeta.textContent = `🛠️ ${snap.spec.name} · ${tierLabel}`;
    } else if (snap.mode === 'twist') {
      this.dom.levelMeta.textContent = `第 ${snap.spec.num} 关 · ${snap.spec.name} · ${tierLabel}`;
    } else {
      const numLabel = snap.spec.num <= CAMPAIGN_LEVEL_COUNT ? `第 ${snap.spec.num} 关` : `无尽第 ${snap.spec.num} 关`;
      this.dom.levelMeta.textContent = `${numLabel} · ${snap.spec.name} · ${tierLabel}`;
    }

    if (snap.mode === 'zen') {
      this.dom.statsMeta.textContent = `🌿 零扣心 · 已静心完成 ${snap.zenClearedSession || 0} 盘`;
    } else if (snap.relay) {
      this.dom.statsMeta.textContent =
        snap.relay.role === 'active'
          ? `本棒剩 ${snap.relay.turnMovesLeft} 步 · 全龙 ${snap.relay.totalMoves} 步`
          : `全龙 ${snap.relay.totalMoves} 步 · 最优 ${snap.parMoves}`;
    } else if (snap.echo) {
      this.dom.statsMeta.textContent = `复刻 ${snap.echo.played}/${snap.echo.total} · 步数 ${snap.moves}`;
    } else if (snap.mode === 'concert') {
      this.dom.statsMeta.textContent = `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 乐分 ${snap.concertScore}`;
    } else if (snap.mode === 'tower' && snap.tower?.activeRun) {
      this.dom.statsMeta.textContent = `步数 ${snap.moves} · 塔分 ${snap.tower.activeRun.score}`;
    } else if (snap.mode === 'endgame') {
      const remSteps = Math.max(0, (snap.moveLimit || snap.parMoves + 1) - (snap.moves || 0));
      this.dom.statsMeta.textContent = `剩余 ${remSteps}/${snap.moveLimit || snap.parMoves + 1} 步 · 最优 ${snap.parMoves}`;
    } else if (snap.objective === 'clear_all') {
      this.dom.statsMeta.textContent = `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 步数 ${snap.moves}`;
    } else {
      this.dom.statsMeta.textContent = `步数 ${snap.moves} · 最优 ${snap.parMoves}`;
    }

    this.dom.heartsBar.classList.toggle('hidden', snap.mode === 'zen');
    const maxHearts = Math.max(1, Math.min(3, Number(snap.maxLives) || 3));
    this.dom.hearts.forEach((el, idx) => {
      el.classList.toggle('hidden', idx >= maxHearts);
      el.classList.toggle('lost', idx >= snap.lives);
    });
    if (!this.dom.hudShieldBadge.classList.contains('breaking')) {
      const hasTowerShield = snap.mode === 'tower' && Boolean(snap.towerShieldReady);
      const hasTicketShield = !hasTowerShield && Boolean(snap.ticketShieldReady);
      const hasAssistShield = !hasTowerShield && !hasTicketShield && (snap.failAssistShieldLeft || 0) > 0;
      this.dom.hudShieldBadge.classList.toggle('hidden', !hasTowerShield && !hasTicketShield && !hasAssistShield);
      if (hasAssistShield) {
        this.dom.hudShieldBadge.title = '连败护航护盾：本局首次误触免扣心';
      } else if (hasTicketShield) {
        this.dom.hudShieldBadge.title = '护心圣盾锦囊就绪：本局首次误触免扣心';
      } else if (hasTowerShield) {
        this.dom.hudShieldBadge.title = '清音护盾已就绪，可抵挡 1 次失误';
      }
    }

    const showTimer = snap.mode === 'rush' || (snap.mode === 'season' && Boolean(snap.seasonMatch));
    this.dom.rushTimer.classList.toggle('hidden', !showTimer);
    if (snap.mode === 'rush') {
      const txt = `${Math.max(0, snap.rushTimeLeft).toFixed(1)}秒`;
      this._lastRushText = txt;
      this.dom.rushTimer.textContent = txt;
      this.dom.rushTimer.classList.toggle('urgent', snap.rushTimeLeft <= 12);
    } else if (snap.mode === 'season' && snap.seasonMatch) {
      const secLeft = Math.ceil(snap.seasonMatch.timeLeft || 0);
      this.dom.rushTimer.textContent = `⏰ ${secLeft}秒`;
      this.dom.rushTimer.classList.toggle('urgent', secLeft <= 15);
    }

    this.dom.comboPill.classList.toggle('hidden', snap.combo < 3);
    if (snap.combo >= 3) this.dom.comboPill.textContent = `×${snap.combo}`;

    const showStreakHud =
      !snap.isShareChallenge &&
      ['classic', 'clear_all', 'twist', 'concert'].includes(snap.mode) &&
      (snap.winStreak?.current || 0) >= 2;
    this.dom.hudStreakPill.classList.toggle('hidden', !showStreakHud);
    if (showStreakHud) {
      this.dom.hudStreakPill.textContent = `🔥${snap.winStreak.current}`;
    }

    // 局内顶部居中 Ghost PK 标尺 / 音乐礼盒 / 好友求援 / 往期练习悬浮胶囊
    const pkEl = this.dom.pkStatusPill;
    pkEl.classList.remove('is-ahead', 'is-tied', 'is-behind', 'is-help', 'is-past', 'is-gift');
    if (snap.isMusicalGift) {
      pkEl.textContent = `🎁 好友送你《${snap.songShortName || '神秘曲'}》· 解开听祝福`;
      pkEl.classList.add('is-gift');
      pkEl.classList.remove('hidden');
    } else if (snap.mode === 'season' && snap.seasonMatch) {
      const sm = snap.seasonMatch;
      const myP = Math.round((sm.playerProgress || 0) * 100);
      const rvP = Math.round((sm.rivalProgress || 0) * 100);
      const promoPrefix = sm.promoActive ? `晋级(${sm.promoWins}胜${sm.promoLosses}负) · ` : '';
      pkEl.textContent = `${promoPrefix}⚔ 我 ${myP}% vs ${rvP}% ${sm.rivalBadge}${sm.rivalName}`;
      pkEl.classList.add(myP > rvP ? 'is-ahead' : myP === rvP ? 'is-tied' : 'is-behind');
      pkEl.classList.remove('hidden');
    } else if (snap.relay) {
      const r = snap.relay;
      pkEl.textContent =
        r.role === 'active'
          ? `👥 第 ${r.myTurnNum} 棒 · 本棒还可放飞 ${r.turnMovesLeft}/${r.movesPerTurn} 支 · 共享❤${snap.lives}`
          : r.status === 'done'
            ? `🎉 ${r.turns} 棒接力破阵成功`
            : r.status === 'failed'
              ? `💔 第 ${r.turns} 棒心碎`
              : `⏳ 等待群友接第 ${r.turns + 1} 棒`;
      pkEl.classList.add(r.role === 'active' ? 'is-ahead' : 'is-past');
      pkEl.classList.remove('hidden');
    } else if (snap.echo && (snap.echo.demoActive || snap.echo.played < snap.echo.total)) {
      pkEl.textContent = snap.echo.demoActive
        ? '🎧 认真听：发光的音符箭就是演奏顺序'
        : `🎧 下一个音：第 ${snap.echo.nextOrder}/${snap.echo.total} 个`;
      pkEl.classList.add(snap.echo.demoActive ? 'is-tied' : 'is-ahead');
      pkEl.classList.remove('hidden');
    } else if (snap.isShareChallenge && snap.challengeMeta?.isHelpRequest) {
      pkEl.textContent = '🆘 好友求援 · 帮TA破局!';
      pkEl.classList.add('is-help');
      pkEl.classList.remove('hidden');
    } else if (snap.isShareChallenge && snap.challengeMeta?.friendMoves) {
      const fm = Number(snap.challengeMeta.friendMoves);
      pkEl.textContent = `⚔ 好友 ${fm}步 · 当前 ${snap.moves}步`;
      pkEl.classList.add(snap.moves < fm ? 'is-ahead' : snap.moves === fm ? 'is-tied' : 'is-behind');
      pkEl.classList.remove('hidden');
    } else if (snap.bossState && snap.status === 'playing') {
      const bs = snap.bossState;
      pkEl.textContent = `👑 ${bs.name}蓄力：剩 ${bs.counter} 步【${bs.abilityLabel}】· 铃音/共鸣/妙手可破防`;
      pkEl.classList.add(bs.counter <= 1 ? 'is-behind' : 'is-tied');
      pkEl.classList.remove('hidden');
    } else if (snap.isShareChallenge && snap.challengeMeta?.isPastPeriod) {
      pkEl.textContent = '📅 往期练习态（不发币 · 不上榜）';
      pkEl.classList.add('is-past');
      pkEl.classList.remove('hidden');
    } else {
      pkEl.classList.add('hidden');
    }

    // 试炼塔已持有祝福徽标条
    const tBar = this.dom.towerBlessingsBar;
    const isTowerActive = snap.mode === 'tower' && !snap.isShareChallenge;
    const hasTowerBadges =
      isTowerActive &&
      ((snap.towerBlessings && snap.towerBlessings.length > 0) || snap.towerShieldReady || (snap.eagleEyeRemainingSec || 0) > 0);
    tBar.classList.toggle('hidden', !hasTowerBadges);
    if (hasTowerBadges) {
      const chips = [];
      if (snap.towerShieldReady) {
        chips.push('<span class="tower-hud-chip shield-on">🛡 护盾就绪</span>');
      }
      if ((snap.eagleEyeRemainingSec || 0) > 0) {
        const secTxt = Math.ceil(snap.eagleEyeRemainingSec);
        this._lastEagleText = String(secTxt);
        chips.push(`<span class="tower-hud-chip">🔦 透视 ${secTxt}s</span>`);
      }
      (snap.towerSynergies || []).forEach((sy) => {
        chips.push(`<span class="tower-hud-chip shield-on" title="${sy.name}：${sy.desc}">⚡ ${sy.name}</span>`);
      });
      (snap.towerBlessings || []).slice(0, 5).forEach((b) => {
        chips.push(`<span class="tower-hud-chip" title="${b.name}：${b.shortDesc}">${b.icon} ${b.name.slice(0, 2)}</span>`);
      });
      tBar.innerHTML = chips.join('');
    }

    // 🐾 伴奏小音灵局内律动挂件
    const activePet = snap.companion && snap.companion.active;
    const showPetPill = Boolean(activePet && snap.status === 'playing' && !snap.isOnboarding);
    this.dom.hudCompanionPill.classList.toggle('hidden', !showPetPill);
    if (showPetPill) {
      this.dom.hudCompanionPill.textContent = `${activePet.icon} Lv.${activePet.stage?.level || 1}`;
      this.dom.hudCompanionPill.style.borderColor = snap.combo >= 3 ? '#F59E0B' : activePet.color || '#0D9488';
      this.dom.hudCompanionPill.classList.toggle('is-combo', snap.combo >= 3);
      this.dom.hudCompanionPill.title = `${activePet.name}(${activePet.stage?.name || '幼灵'})：${activePet.perkDesc}`;
    }

    // 🎵 实时音律条、乐句进度与共鸣充能槽
    this.dom.beatDot.classList.toggle('hidden', snap.mode !== 'concert');
    if (snap.echo) {
      // 🎧 听音复刻：音律条显示要复刻的乐句与进度
      this.dom.musicTitle.textContent = `《${snap.echo.songName}》`;
      this.dom.phraseProgress.textContent = `${snap.echo.played}/${snap.echo.total}`;
      this.dom.musicTier.textContent = snap.echo.demoActive ? '示范中' : '复刻中';
    } else {
      this.dom.musicTitle.textContent = snap.songName;
      if (snap.phraseProgress) {
        this.dom.phraseProgress.textContent = `${snap.phraseProgress.stepInPhrase}/${snap.phraseProgress.phraseLength}`;
      }
      this.dom.musicTier.textContent = ENSEMBLE_LABELS[snap.musicTier] || '清音独奏';
    }
    this.dom.musicChip.classList.remove('tier-0', 'tier-1', 'tier-2', 'tier-3');
    this.dom.musicChip.classList.add(`tier-${snap.musicTier}`);
    this.dom.harmonyFill.style.width = `${snap.harmonyCharge}%`;
    this.dom.btnChordBurst.classList.toggle('hidden', !snap.chordReady || Boolean(snap.relay));
    const showEchoBtn = Boolean(snap.echo) && snap.status === 'playing';
    this.dom.btnEchoReplay.classList.toggle('hidden', !showEchoBtn);
    if (showEchoBtn) {
      this.dom.btnEchoReplay.disabled = snap.echo.demoActive || snap.echo.replaysLeft <= 0;
      this.dom.btnEchoReplay.textContent = snap.echo.demoActive
        ? '🎧 示范中…'
        : `🎧 重听 ×${snap.echo.replaysLeft}`;
    }
    const showRelayBtn = Boolean(snap.relay) && snap.relay.role === 'active';
    this.dom.btnRelayPass.classList.toggle('hidden', !showRelayBtn);
    if (showRelayBtn) {
      this.dom.btnRelayPass.disabled = !snap.relay.canEndTurn;
      this.dom.btnRelayPass.textContent = snap.relay.canEndTurn ? '👥 交棒' : `👥 先放飞 1 支`;
    }
    this.dom.btnRecenter.classList.toggle('hidden', !snap.isPannedOrZoomed);

    // 底部轻盈说明条
    if (snap.toolMode === 'reverse') {
      this.dom.subBanner.textContent = '🔄 安全反转模式：点击箭头翻转首尾（自动防死锁）';
      this.dom.subBanner.classList.remove('hidden');
      this.dom.subBanner.classList.add('reverse-active');
    } else if (snap.isOnboarding) {
      this.dom.subBanner.textContent = '👆 点击「前方无遮挡」的黑色箭头飞出，清空通道解救中央蓝箭！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.relay && snap.relay.role === 'active' && snap.relay.newcomer) {
      this.dom.subBanner.textContent = `👆 玩法：点「前方没有遮挡」的箭头让它飞出（发光的那支就能飞）；每棒最多 ${snap.relay.movesPerTurn} 支，群友合力救出中央蓝箭！`;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.relay && snap.relay.role === 'active') {
      this.dom.subBanner.textContent = `👥 每棒最多放飞 ${snap.relay.movesPerTurn} 支，用完自动交棒；全群共享红心，谁救出蓝箭谁拿 +30🎵！`;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.relay) {
      this.dom.subBanner.textContent = '👥 点「分享」把接龙链接发到群里，或在首页发起一条新接龙';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.echo && !snap.bonusClearing) {
      this.dom.subBanner.textContent = '🎧 先听示范：音符箭按发光顺序奏响，你要按同样顺序放飞它们；奏错音扣 1 ❤，普通箭可随意开路';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.mode === 'daily' && !snap.isShareChallenge && snap.dailyCompletedToday && snap.dailyTodayRecord) {
      const r = snap.dailyTodayRecord;
      this.dom.subBanner.textContent = `✓ 今日已破（${'★'.repeat(r.stars)} · ${r.moves}步）· 距明日新题 ${getNextDailyCountdownText()}`;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.bonusClearing) {
      this.dom.subBanner.textContent = '✨ 蓝箭已脱困！现在可全向自由拨弦扫飞剩余箭头，拿追加 +15🎵！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.spec && snap.spec.desc) {
      this.dom.subBanner.textContent = snap.spec.desc;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else {
      this.dom.subBanner.classList.add('hidden');
    }

    // 道具栏（含渐进解锁 + 提示免费余量展示）
    const isEndgameMode = snap.mode === 'endgame';
    this.dom.hintCount.textContent =
      snap.mode === 'season' || isEndgameMode ? '禁' : snap.isFreeOnboardingHints ? '∞' : String(snap.remainingHints);
    this.dom.btnSightlines.classList.toggle('hidden', !unlocks.tools.sightlines);
    this.dom.btnUndo.classList.toggle('hidden', !unlocks.tools.undo || Boolean(snap.relay));
    // 接龙棋盘要原样传给下一棒，不提供「重来」（分享入口在底栏）
    this.dom.btnRestart.classList.toggle('hidden', Boolean(snap.relay));
    this.dom.btnReverse.classList.toggle(
      'hidden',
      !unlocks.tools.reverse || Boolean(snap.relay) || Boolean(snap.echo) || isEndgameMode
    );
    this.dom.btnZoom.classList.toggle('hidden', !unlocks.tools.zoom);

    this.dom.btnSightlines.classList.toggle('active', snap.showSightlines);
    this.dom.btnReverse.classList.toggle('reverse-on', snap.toolMode === 'reverse');
    this.dom.btnHint.classList.toggle('nudge', Boolean(snap.idleNudge));
    this.dom.reverseCount.textContent = String(snap.reverseCharges);
    this.dom.btnReverse.disabled = false;
    this.dom.undoCount.textContent = String(snap.undoCharges);
    this.dom.btnUndo.disabled = !snap.canUndo && !(snap.undoCharges <= 0 && this.engine.state.undoStack.length > 0);
    this.dom.zoomLabel.textContent = `${snap.zoomPercent}%`;

    // 底栏
    this.dom.brandTitle.textContent = `箭弦清音 · v${APP_VERSION}`;
    // 底栏信息精简为一行：剩余箭数 · 关卡编号 · 主线进度（窄屏不再折行）
    this.dom.progressFooter.textContent = `剩 ${snap.remainingArrows} 箭 · #${snap.fingerprint} · 主线 ${snap.journeyCleared ?? snap.clearedCount} 关`;
    this.dom.progressFooter.title = `剩余 ${snap.remainingArrows} 箭 · 关卡编号 ${snap.fingerprint} · 主线已过 ${snap.journeyCleared ?? snap.clearedCount} 关`;
    const hasCampaign = getCampaignLength(snap.mode) > 0 && !snap.isShareChallenge && !snap.relay;
    this.dom.btnPrevLevel.classList.toggle('hidden', !hasCampaign);
    this.dom.btnPrevLevel.disabled = snap.journey ? snap.journey.stepIdx <= 0 : snap.levelIdx <= 0;
    const nextLocked = hasCampaign && !snap.canGoNext;
    this.dom.btnNextLevelQuick.classList.toggle('locked', nextLocked);
    this.dom.btnNextLevelQuick.textContent = snap.isShareChallenge || snap.relay
      ? '回主线 ›'
      : hasCampaign
        ? nextLocked
          ? snap.mode === 'concert'
            ? '🔒 下乐章'
            : '🔒 下一关'
          : snap.mode === 'concert'
            ? '下乐章 ›'
            : '下一关 ›'
        : snap.mode === 'zen'
          ? '换一盘 ›'
          : snap.mode === 'tower'
            ? '重爬 F1'
            : snap.mode === 'rush'
              ? '重冲'
              : snap.mode === 'custom'
                ? '新种子'
                : '重玩';

    if (this._inHome) {
      this.renderHomeScreen();
    } else if (this.shouldRunLoop()) {
      this.wakeLoop();
    } else if (this.engine.renderer?.ctx) {
      this.engine.renderer.render(this.engine.state, 0, performance.now() / 1000);
    }
  }

  /** 🗼 清音试炼塔 · 三选一祝福弹窗（3 行横向精致卡） */
  openTowerBlessingModal(payload) {
    if (!payload) return;
    this._lastTowerPayload = payload;
    this.dom.towerModalFloorPill.textContent = payload.isBoss
      ? `👑 F${payload.floor} 塔主破阵`
      : `🗼 F${payload.floor} 通关`;
    this.dom.towerModalScorePill.textContent = `总分 ${payload.score || 0}${payload.coinsEarned > 0 ? ` · +${payload.coinsEarned}🎵` : ''}`;
    this.dom.towerModalTitle.textContent = `选择 1 项音律祝福（冲向 F${payload.nextFloor}）`;

    const parts = [`❤️ ${payload.lives}/3`];
    if (payload.shieldReady) parts.push('🛡 圣盾就绪');
    if (payload.healedBoss) parts.push('👑 塔主回血 +1');
    if (payload.nextFloor % 5 === 0) parts.push(`下一层 F${payload.nextFloor} 👑塔主`);
    else parts.push(`下一层 F${payload.nextFloor}`);
    this.dom.towerModalStatus.textContent = parts.join(' · ');

    this._renderTowerChoiceCards(payload.choices || []);

    const owned = payload.blessings || [];
    const syns = payload.synergies || [];
    this.dom.towerOwnedStrip.classList.toggle('hidden', owned.length === 0 && syns.length === 0);
    if (owned.length > 0 || syns.length > 0) {
      this.dom.towerOwnedStrip.innerHTML =
        `<span class="tower-owned-chip">✦ ${payload.buildTitle || '清音流'}</span>` +
        syns.map((sy) => `<span class="tower-owned-chip">⚡ 觉醒·${sy.name}</span>`).join('') +
        owned.map((b) => `<span class="tower-owned-chip">${b.icon} ${b.name}</span>`).join('');
    }

    const rerollsLeft = payload.rerollsLeft ?? 0;
    const cost = payload.rerollCost ?? TOWER_REROLL_COST;
    this.dom.btnTowerReroll.disabled = rerollsLeft <= 0;
    this.dom.btnTowerReroll.textContent =
      rerollsLeft > 0 ? `🎲 换一批 (${cost}🎵 · 剩${rerollsLeft}次)` : '🎲 本轮重掷已用完';

    this.dom.towerBlessingModal.classList.remove('hidden');
    this.syncPauseState();
  }

  /** 👑 清音赛季排位大厅弹窗 */
  openSeasonModal() {
    this.hideAllModals();
    this.renderSeasonModal();
    this.dom.seasonModal.classList.remove('hidden');
    this.syncPauseState();
  }

  renderSeasonModal() {
    const st = this.engine.getSeasonState();
    const rk = st.rank;
    this.dom.seasonModalTitle.textContent = `👑 ${st.meta.fullName}`;
    this.dom.seasonDaysLeft.textContent = `余 ${st.daysLeft} 天`;
    this.dom.seasonEmblem.textContent = rk.badge;
    this.dom.seasonEmblem.style.background = rk.color || '#D97706';
    this.dom.seasonRankLabel.textContent = rk.fullLabel;
    if (rk.isKing) {
      this.dom.seasonStarsRow.textContent = `★ 王者 ${rk.kingStars} 颗星`;
    } else {
      const maxS = rk.maxStarsInSub || 3;
      let s = '';
      for (let i = 0; i < maxS; i++) s += i < rk.starsInSub ? '★ ' : '☆ ';
      this.dom.seasonStarsRow.textContent = s.trim() + (rk.noDrop ? ' · 🛡新手不掉星' : '');
    }
    if (st.promo) {
      const tName = st.promo.targetTier ? `${st.promo.targetTier.badge}${st.promo.targetTier.name}` : '高段位';
      this.dom.seasonPromoPill.textContent = `⚔ 晋级赛(${tName})：${st.promo.wins}胜 ${st.promo.losses}负`;
      this.dom.seasonPromoPill.classList.remove('hidden');
    } else {
      this.dom.seasonPromoPill.classList.add('hidden');
    }
    const mut = st.meta.mutator;
    const mutTxt = mut ? `${mut.icon} 赛季词缀【${mut.name}】：${mut.desc}` : st.meta.tagline;
    this.dom.seasonTagline.textContent = st.streak >= 2 ? `🔥 当前 ${st.streak} 连胜 · ${mutTxt}` : mutTxt;

    const brPct = Math.min(100, Math.round(((st.bravery || 0) / Math.max(1, st.braveryCap || 100)) * 100));
    this.dom.seasonBraveryLabel.textContent = `🛡 勇者积分 ${st.bravery}/${st.braveryCap}`;
    this.dom.seasonShieldLabel.textContent = `🛡 保星卡 ×${st.shieldCards}`;
    this.dom.seasonBraveryFill.style.width = `${brPct}%`;

    this.dom.seasonStatsGrid.innerHTML = [
      ['胜率', `${st.winRate}%`],
      ['胜/场', `${st.wins}/${st.matches}`],
      ['最高连胜', `${st.bestStreak}连`],
      ['本季最高', `${st.peakRank.badge}${st.peakRank.tierName.slice(0, 2)}`],
    ]
      .map(([k, v]) => `<div class="season-stat-cell"><strong>${v}</strong><span>${k}</span></div>`)
      .join('');

    this.dom.seasonDailyCoinsLabel.textContent = `今日排位币 ${st.dailyCoinsEarned}/${st.dailyCoinsCap}♪`;
    this.dom.seasonMilestonesGrid.innerHTML = '';
    (st.milestones || []).forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'season-ms-btn' + (m.claimable ? ' claimable' : m.claimed ? ' claimed' : '');
      btn.innerHTML = `<span class="ms-ico">${m.badge}</span><strong>${m.tierName}</strong><span>${m.claimed ? '✓已领' : m.claimable ? '点领!' : `+${m.coins}♪`}</span>`;
      btn.addEventListener('click', () => {
        this.engine.claimSeasonMilestone(m.id);
        this.renderSeasonModal();
      });
      this.dom.seasonMilestonesGrid.appendChild(btn);
    });

    const ps = st.pendingSettlement;
    this.dom.seasonSettlementBanner.classList.toggle('hidden', !ps);
    if (ps) {
      this.dom.seasonSettlementText.textContent = `🏆 上季【${ps.prevSeasonName}】最高 ${ps.peakRank.badge}${ps.peakRank.fullLabel}（胜率 ${ps.winRate}%），新季软继承 ${ps.inheritedRank.badge}${ps.inheritedRank.shortLabel}，可领 +${ps.rewardCoins}♪！`;
    }

    const hist = st.history || [];
    this.dom.seasonHistoryBox.classList.toggle('hidden', hist.length === 0);
    if (hist.length > 0) {
      this.dom.seasonHistoryBox.innerHTML =
        '<strong>📜 历届荣誉</strong><br>' +
        hist
          .slice(-3)
          .reverse()
          .map((h) => `${h.seasonName}：${h.peakRank.badge} ${h.peakRank.shortLabel}（胜率 ${h.winRate}%）`)
          .join('<br>');
    }
    const tk = this.engine.getDailyTicketsState();
    const buffStr = tk.pendingBuff ? ` · 已装 ${tk.pendingBuff.icon}${tk.pendingBuff.name}` : ' · 2连胜返机会';
    this.dom.seasonTicketStatus.textContent = `🎫 今日机会 ${tk.remaining}/${tk.freeBase}${buffStr}`;
    this.dom.btnStartSeasonMatch.textContent =
      tk.remaining > 0
        ? st.promo
          ? `⚔ 晋级赛匹配 (余${tk.remaining}次)`
          : `⚔ 开始 1v1 排位 (余${tk.remaining}次)`
        : hasWebRewardedAd()
          ? '📺 看视频 +2 次机会 & 抽增益'
          : '🎁 补给 +2 次机会 & 抽增益';
  }

  /** 🎁 幸运加场补给站弹窗 */
  openTicketRefillModal(payload = {}) {
    this._ticketRefillMode = payload.mode || 'season';
    this._lastTicketRefill = null;
    this.hideAllModals();
    this.renderTicketRefillModal();
    this.dom.ticketRefillModal.classList.remove('hidden');
    this.syncPauseState();
  }

  renderTicketRefillModal() {
    const tk = this.engine.getDailyTicketsState();
    const last = this._lastTicketRefill;
    const hasAd = hasWebRewardedAd();
    this.dom.ticketRefillBanner.classList.toggle('is-hit', Boolean(last && last.buff));
    if (last && last.buff) {
      const ladderStr =
        last.ladderBonuses && last.ladderBonuses.length > 0
          ? `<br><strong>🎯 阶梯加赠：${last.ladderBonuses.map((x) => x.label).join(' + ')}</strong>`
          : '';
      this.dom.ticketRefillBanner.innerHTML = `<strong>${last.buff.icon} 抽中【${last.buff.name}】！+${last.ticketsAdded} 次机会</strong><br>${last.buff.desc}${ladderStr}`;
    } else {
      this.dom.ticketRefillBanner.innerHTML = `<strong>${tk.remaining > 0 ? `🎫 当前剩余 ${tk.remaining} 次竞技机会` : '🎫 今日 5 次免费竞技机会已用完'}</strong><br>每次补给立得 +2 次机会 + 100% 抽 1 项强力奇遇锦囊（排位 2 连胜起自动返机会）`;
    }

    this.dom.ticketLadderTitle.textContent = `🎯 今日补给阶梯（已补 ${tk.adRefillsUsed}/${tk.adRefillsMax} 次）`;
    const nextStep = TICKET_REFILL_LADDER.find((s) => tk.adRefillsUsed < s.at);
    this.dom.ticketLadderHint.textContent = nextStep ? `再补 ${nextStep.at - tk.adRefillsUsed} 次送 ${nextStep.label}` : '今日阶梯大奖已全领 ✓';
    this.dom.ticketLadderSteps.innerHTML = TICKET_REFILL_LADDER.map((st) => {
      const done = tk.adRefillsUsed >= st.at;
      return `<div class="ticket-ladder-chip ${done ? 'done' : ''}">${done ? `✓ 第${st.at}次：${st.label}` : `第${st.at}次送：${st.label}`}</div>`;
    }).join('');

    this.dom.ticketBuffPool.innerHTML = LUCKY_TICKET_BUFFS.map((b) => {
      const hit = last && last.buff && last.buff.id === b.id;
      return `<div class="ticket-buff-row ${hit ? 'is-hit' : ''}"><strong>${b.icon} ${b.name}</strong><span>${b.shortDesc}</span></div>`;
    }).join('');

    const canRefill = tk.adRefillsLeft > 0;
    this.dom.btnTicketRefillPrimary.disabled = !canRefill;
    this.dom.btnTicketRefillPrimary.textContent = !canRefill
      ? '今日补给已满 · 明日免费领 5 次'
      : hasAd
        ? '📺 看视频 +2 次机会 & 抽奇遇锦囊'
        : `♪ ${TICKET_COIN_REFILL_COST} 音符币补 +2 次 & 抽奇遇锦囊`;
    this.dom.btnTicketRefillGoPlay.classList.toggle('hidden', !(last && tk.remaining > 0));
  }

  /** ⚔ 赛季排位单局结算弹窗 */
  openSeasonResultModal(payload) {
    if (!payload) return;
    this._lastSeasonResultPayload = payload;
    this.hideAllModals();
    this._renderSeasonResultModal();
    this.dom.seasonResultModal.classList.remove('hidden');
    this.syncPauseState();
  }

  _renderSeasonResultModal() {
    const payload = this._lastSeasonResultPayload;
    if (!payload) return;
    const rk = payload.nextRank || this.engine.getSeasonState().rank;
    const rv = payload.rival || { name: '琴师对手', badge: '', rankLabel: '' };
    this.dom.seasonResultTitle.textContent =
      payload.promoEvent === 'succeeded'
        ? `🎉 晋级成功 · ${rk.tierName}！`
        : payload.won
          ? '⚔ 排位大捷！'
          : '💔 排位惜败';
    this.dom.seasonResultSub.textContent = payload.won
      ? `抢先 ${payload.leadSec || 0} 秒击败 ${rv.badge}${rv.name}（${rv.rankLabel}）`
      : payload.cause === 'rival_win'
        ? `对手 ${rv.badge}${rv.name} 率先破阵`
        : payload.cause === 'timeout'
          ? '排位倒计时结束'
          : '红心耗尽，本局失利';
    this.dom.seasonResultBadge.textContent = rk.badge;
    this.dom.seasonResultRank.textContent = rk.fullLabel;

    let delta = '段位持平';
    if (payload.promoEvent === 'succeeded') delta = `👑 晋级成功！+${payload.starDelta}★`;
    else if (payload.promoEvent === 'entered') delta = '⚔ 触发 3 局 2 胜跨大段晋级赛！';
    else if (payload.promoEvent === 'win') delta = `⚔ 晋级赛 ${payload.promoAfter?.wins || 1}胜 ${payload.promoAfter?.losses || 0}负`;
    else if (payload.promoEvent === 'protected') delta = '🛡 晋级赛受保护！不计负场';
    else if (payload.promoEvent === 'failed') delta = '晋级赛暂告失利，再赢 1 局重返';
    else if (payload.promoEvent === 'loss') delta = `晋级赛 ${payload.promoAfter?.wins || 0}胜 ${payload.promoAfter?.losses || 1}负`;
    else if (payload.starDelta > 0) delta = payload.braveryBonusStar ? `🔥 赛季星 +${payload.starDelta}★（勇者加星）` : `★ 赛季星 +${payload.starDelta}★`;
    else if (payload.braveryShieldUsed) delta = '🛡 勇者积分保星成功！不掉星';
    else if (payload.shieldCardUsed) delta = '🛡 赛季保星卡生效！不掉星';
    else if (payload.noDropProtected) delta = '🛡 初弦/轻音新手段位保护！不掉星';
    else if (payload.starDelta < 0) delta = `赛季星 ${payload.starDelta}★`;
    this.dom.seasonResultDelta.textContent = delta;

    const metaParts = [];
    if ((payload.braveryDelta || 0) > 0) metaParts.push(`🛡 勇者 +${payload.braveryDelta} (${payload.braveryAfter}/${payload.braveryCap})`);
    if ((payload.coinsEarned || 0) > 0) metaParts.push(`♪ +${payload.coinsEarned}`);
    if (payload.streakTicketRefunded) metaParts.push('🔥 连胜返 +1 机会');
    metaParts.push(`${payload.moves || 0}步 · ${payload.elapsedSec || 0}s`);
    this.dom.seasonResultMeta.textContent = metaParts.join(' · ');

    const hasAd = hasWebRewardedAd();
    const showDouble = Boolean(payload.won && payload.canDoubleReward && !payload._doubleClaimed && hasAd);
    const showShield = Boolean(!payload.won && payload.canEmergencyShield && !payload._shieldRedeemed);
    this.dom.btnSeasonDoubleReward.classList.toggle('hidden', !showDouble);
    this.dom.btnSeasonEmergencyShield.classList.toggle('hidden', !showShield);
    if (showShield) {
      this.dom.btnSeasonEmergencyShield.textContent = hasAd
        ? `📺 看视频紧急保星（挽回掉星 · 余${payload.emergencyShieldsLeft || 1}次）`
        : `🛡 ${EMERGENCY_SHIELD_COIN_COST}♪ 紧急保星（挽回掉星 · 余${payload.emergencyShieldsLeft || 1}次）`;
    }
    const tk = this.engine.getDailyTicketsState();
    this.dom.btnSeasonNextMatch.textContent =
      tk.remaining > 0 ? `⚔ 再来一局排位（余 ${tk.remaining} 次）` : '🎁 补给 +2 次机会 & 抽增益';
  }

  _renderTowerChoiceCards(choices) {
    this.dom.towerChoicesList.innerHTML = '';
    choices.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tower-choice-card';
      btn.style.setProperty('--choice-color', b.awakensSynergy ? '#F59E0B' : b.color || '#2563EB');
      const synTag = b.awakensSynergy ? `<span class="tc-tag">⚡ 觉醒·${b.awakensSynergy.name}</span>` : `<span class="tc-tag">${b.tag}</span>`;
      const descTxt = b.awakensSynergy ? `${b.shortDesc} · 羁绊：${b.awakensSynergy.desc}` : b.desc;
      btn.innerHTML = `
        <span class="tc-icon">${b.icon}</span>
        <span class="tc-body">
          <span class="tc-top">
            <strong class="tc-name">${b.name}</strong>
            ${synTag}
          </span>
          <small class="tc-desc">${descTxt}</small>
        </span>
      `;
      btn.addEventListener('click', () => {
        this.audio.ensureContext();
        const res = this.engine.chooseTowerBlessing(b.id);
        if (res.ok) {
          this.dom.towerBlessingModal.classList.add('hidden');
          this._lastTowerPayload = null;
          this.syncPauseState();
        }
      });
      this.dom.towerChoicesList.appendChild(btn);
    });
  }

  _updateVictoryTagUi() {
    const idx =
      this._selectedTagIdx != null ? this._selectedTagIdx : pickDefaultChallengeTagId(this._lastVictoryData);
    const txt = getSafeChallengeTag(idx);
    const matchedMark = idx === this._recommendedTagIdx ? '（匹配成绩）' : '';
    this.dom.victoryTagText.textContent = `战书签 ${idx + 1}/6${matchedMark}：${txt}`;
  }

  openVictoryModal(data) {
    this._clearNewSongPreviewTimer();
    this._clearAnimTimers();
    this.stopCanvasRecording();
    this._lastVictoryData = data;
    this._lastVictoryRecital = data.recital || null;
    this._recommendedTagIdx = pickDefaultChallengeTagId(data);
    this._selectedTagIdx = this._recommendedTagIdx;
    this._updateVictoryTagUi();

    const firstNewSong =
      Array.isArray(data.newlyUnlockedSongs) && data.newlyUnlockedSongs.length > 0 ? data.newlyUnlockedSongs[0] : null;
    const previewSong = firstNewSong || data.celebrationSong || null;
    this._newlyUnlockedSong = previewSong;
    this.dom.victoryNewSongBanner.classList.toggle('hidden', !previewSong);
    if (previewSong) {
      this.dom.victoryNewSongBanner.textContent = firstNewSong
        ? `🎉 解锁新唱片《${firstNewSong.name}》· 点击完整试听 🎧`
        : `🎁 好友专属赠曲《${previewSong.name}》· 点击完整聆听 🎧`;
      this._newSongPreviewTimer = setTimeout(() => {
        this._newSongPreviewTimer = null;
        if (!this.dom.victoryModal.classList.contains('hidden') && this._newlyUnlockedSong === previewSong) {
          this.audio.playSongPreview(previewSong, { full: true });
        }
      }, 1150);
    }

    this.dom.victoryNewRecord.classList.toggle('hidden', !data.isNewRecord);
    this.dom.victoryParCrown.classList.toggle('hidden', !data.earnedPar);
    this.dom.victoryGiftCard.classList.toggle('hidden', !(data.isMusicalGift && data.giftMessage));
    if (data.isMusicalGift && data.giftMessage) {
      this.dom.victoryGiftTitle.textContent = `${data.giftMessage.label} · 专属赠曲《${data.giftSong?.shortName || data.songShortName}》`;
      this.dom.victoryGiftText.textContent = data.giftMessage.text;
    }
    this.dom.btnVictoryGiftCard.classList.toggle('hidden', data.mode === 'tower' || Boolean(data.isMusicalGift));
    this.dom.btnExportVideo.classList.toggle('hidden', !this._recordedBlobUrl);

    // 清晰拆分 baseCoins 与百关 chestCoins（宝箱绝不混入双倍显示！）
    const baseCoins = data.baseCoins != null ? data.baseCoins : data.coinsEarned || 0;
    const chestCoins = data.chestCoins || 0;
    const hasAnyCoins = baseCoins > 0 || chestCoins > 0;
    this.dom.victoryCoinBadge.classList.toggle('hidden', !hasAnyCoins);
    this.dom.victoryCoinText.textContent = baseCoins > 0 ? `+${baseCoins} 🎵 音符币` : '通关奖励';
    this.dom.victoryChestText.classList.toggle('hidden', chestCoins <= 0);
    if (chestCoins > 0) {
      this.dom.victoryChestText.textContent = `🎁 章节宝箱 +${chestCoins}🎵`;
    }

    const showDouble = Boolean(data.canDoubleCoins && baseCoins > 0 && hasWebRewardedAd());
    this.dom.btnDoubleCoins.classList.toggle('hidden', !showDouble);
    this.dom.btnDoubleCoins.disabled = false;
    this.dom.btnDoubleCoins.textContent = '📺 广告双倍';

    this.dom.victoryTitle.textContent = data.isMusicalGift
      ? '🎁 音乐礼盒已拆封！'
      : data.isBonusClearSummary
      ? '全图完美清场！'
      : data.isHelpSolved
        ? '🆘 破局救援成功！'
        : data.pkWon
          ? `⚔️ 反杀好友省 ${data.pkSavedMoves} 步！`
          : data.mode === 'concert'
            ? `乐章完成 · ${data.concertGrade || 'S'} 级！`
            : data.mode === 'echo'
              ? data.echoWrongNotes > 0
                ? '旋律复刻成功！'
                : '🎧 一音不差 · 完美复刻！'
              : data.journey && data.journey.isBoss
                ? '👑 关主战告捷！'
                : data.isAllCleared
                  ? '全图完美清空！'
                  : '蓝箭成功逃脱！';
    // 关主距离已由下方路线图展示，副标题只保留关主首通奖励
    const journeyLine = data.journey && data.journey.bossBonus > 0 ? ` · 关主首通 +${data.journey.bossBonus}🎵` : '';
    this.dom.victorySub.textContent = `乐句完美收束 ·《${data.songName}》${journeyLine}`;

    // 🗺 闯关之路：本轮路线图（刚打过的节点播放点亮动画）
    const jv = data.journey;
    const showJourney = Boolean(jv && jv.blockMap && !data.isShareChallenge);
    this.dom.victoryJourney.classList.toggle('hidden', !showJourney);
    if (showJourney) {
      renderJourneyPath(this.dom.victoryJourneyPath, jv.blockMap, { justDoneStep: jv.advanced ? jv.stepNum - 1 : null });
      const roundDone = jv.blockMap.nodes.filter((n) => n.status === 'done').length;
      this.dom.victoryJourneyText.textContent = jv.isBoss
        ? `第 ${jv.blockMap.block + 1} 轮完成！下一轮从第 ${jv.next.num} 关开始`
        : jv.next.isBoss
          ? `第 ${jv.blockMap.block + 1} 轮 ${roundDone}/12 · 下一关就是 👑关主战`
          : `第 ${jv.blockMap.block + 1} 轮 ${roundDone}/12 · 距关主 ${jv.next.stepsToBoss} 关`;
    }

    // 🔓 新玩法解锁仪式（一次只展示一个，最新解锁优先）
    const unlockCard = jv && Array.isArray(jv.unlockCards) && jv.unlockCards.length ? jv.unlockCards[jv.unlockCards.length - 1] : null;
    this._victoryUnlockId = unlockCard ? unlockCard.id : null;
    this.dom.victoryUnlockCard.classList.toggle('hidden', !unlockCard);
    if (unlockCard) {
      this.dom.victoryUnlockIcon.textContent = unlockCard.icon;
      this.dom.victoryUnlockTitle.textContent = `🔓 新玩法：${unlockCard.name}`;
      this.dom.victoryUnlockPitch.textContent = unlockCard.pitch;
    }

    this.dom.victoryStarReason.textContent =
      data.mode === 'endgame'
        ? `🎯 一箭定音！超越约 ${100 - (data.spec?.globalPassRate || 22)}% 挑战者（全网一次破局率 ${data.spec?.globalPassRate || 22}%）`
        : data.starHint || '❤️ 满血通关可得 ★★★';
    this.dom.statMoves.textContent = String(data.moves);
    this.dom.statPar.textContent = String(data.parMoves);
    this.dom.statTime.textContent = `${data.elapsedSec.toFixed(1)}秒`;
    this.dom.statCombo.textContent = `×${data.maxCombo}`;

    // U4 临门一脚进度条
    const teaser = data.nextGoalTeaser || this.engine.getNextGoalTeaser();
    this._currentGoalTeaser = teaser;
    this.dom.victoryGoalTeaser.classList.toggle('hidden', !teaser);
    if (teaser) {
      const pct = Math.max(5, Math.min(100, Math.round((teaser.ratio || 0) * 100)));
      this.dom.victoryGoalLabel.textContent = `${teaser.icon || '🎯'} ${teaser.label}`;
      this.dom.victoryGoalPct.textContent = pct >= 100 ? '可领!' : `${pct}%`;
      this.dom.victoryGoalFill.style.width = `${pct}%`;
    }

    const stars = this.dom.victoryStars.querySelectorAll('.star');
    stars.forEach((el, i) => {
      el.classList.remove('lit');
      if (i < data.stars) this._scheduleAnimTimer(() => el.classList.add('lit'), 120 + i * 130);
    });

    const hasRecital = Boolean(data.recital && data.recital.notes && data.recital.notes.length >= 2);
    this.dom.btnPlayRecital.classList.toggle('hidden', !hasRecital);
    this.dom.btnPlayRecital.innerHTML = '🎧<span>回放</span>';

    const canKeep =
      !data.isAllCleared &&
      !data.isBonusClearSummary &&
      data.remaining > 0 &&
      data.mode !== 'tower' &&
      data.mode !== 'endgame' &&
      data.mode !== 'season';
    this.dom.btnKeepClearing.classList.toggle('hidden', !canKeep);

    this.dom.victoryShareLabel.textContent = data.isMusicalGift ? '回赠一首歌' : data.pkWon ? '回敬战书' : data.isHelpSolved ? '晒破局' : '战绩图';
    this.dom.btnCopyDailyReport.classList.toggle('hidden', data.mode !== 'daily');
    this.dom.btnVictoryNext.textContent = data.nextLabel;
    this.dom.victoryModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openGameOverModal(data) {
    this.stopCanvasRecording();
    this._lastGameOverData = data;
    const isTimeout = data.cause === 'timeout';
    const isTower = data.mode === 'tower';
    const isEndgame = data.mode === 'endgame';
    this.dom.gameOverEmoji.textContent = isTimeout ? '⏰' : isTower ? '🗼' : isEndgame ? '🎯' : '💔';
    this.dom.gameOverTitle.textContent = isTimeout
      ? `限时结束 · 连闯 ${data.rushStage} 关！`
      : isTower
        ? `止步试炼塔 F${data.towerFloor || 1}`
        : isEndgame
          ? data.cause === 'move_limit'
            ? '残局失手 · 步数耗尽'
            : '残局失手 · 误触箭阵'
          : '红心耗尽';
    this.dom.gameOverSub.textContent = isTimeout
      ? `本局总分 ${data.rushScore}（历史最高连闯 ${data.bestRush} 关），再来冲刺！`
      : isEndgame
        ? `今日全网一次破局率约 ${data.globalPassRate || 22}%（最优 ${data.parMoves || 5} 步）。可点亮首步最优思路再战！`
        : hasWebRewardedAd()
          ? '观看赞助短片即可续命 +1 ❤️ 并保留当前棋盘，也可重新挑战本关！'
          : `消耗 ${COIN_REVIVE_COST} 🎵 音符币即可续命 +1 ❤️ 并保留当前棋盘（当前余额 ${this.engine.save.coins}🎵）`;

    // 连胜保连胜柔和提示 / 试炼塔流派战绩小结 / 同关连败保护提示
    if (isTower) {
      this.dom.gameOverStreakHint.textContent = `✦ ${data.towerBuild || '纯技破塔流'} · 本轮总分 ${data.towerScore || 0}`;
      this.dom.gameOverStreakHint.classList.remove('hidden');
    } else if (!isTimeout && data.canRevive && (data.winStreak || 0) >= 2) {
      this.dom.gameOverStreakHint.textContent = `🔥 当前 ${data.winStreak} 连胜！续命即可保住连胜`;
      this.dom.gameOverStreakHint.classList.remove('hidden');
    } else {
      this.dom.gameOverStreakHint.classList.add('hidden');
    }

    const showFailAssist = Boolean(!isTimeout && !isTower && data.failAssistNextRetry);
    this.dom.gameOverAssistHint.classList.toggle('hidden', !showFailAssist);
    if (showFailAssist) {
      this.dom.gameOverAssistHint.textContent = `🛡 已挑战 ${data.consecutiveFails} 次 · 重来将免费送首步提示 + 首错免扣心！`;
    }

    if (isEndgame) {
      this.dom.btnRevive.textContent = hasWebRewardedAd()
        ? '📺 看视频亮首步思路重战'
        : '🎵 15 币亮首步思路重战';
      this.dom.btnRevive.classList.remove('hidden');
      this.dom.btnRetry.textContent = '直接重新推演残局';
    } else {
      this.dom.btnRevive.textContent = hasWebRewardedAd()
        ? '📺 看广告续命 (+1 ❤️)'
        : `🎵 ${COIN_REVIVE_COST} 币续命复活 (+1 ❤️)`;
      this.dom.btnRevive.classList.toggle('hidden', !data.canRevive);
      this.dom.btnRetry.textContent = isTower ? '从 F1 重新爬塔' : '重新挑战本关';
    }
    this.dom.btnTowerOverShare.classList.toggle('hidden', !isTower);
    // 🆘 发群考大家：纯自愿弱化次按钮，严禁任何金币/复活利诱
    this.dom.btnGameOverHelp.classList.toggle('hidden', isTimeout || isTower || data.mode === 'rush');
    this.dom.gameOverModal.classList.remove('hidden');
    this.syncPauseState();
  }

  /** 👥 群接龙：交棒 / 破阵 / 心碎 / 只读回放 结算弹窗 */
  openRelayModal(payload) {
    if (!payload || payload.type === 'turn_start') return;
    this._lastRelayPayload = payload;
    const d = this.dom;
    const t = payload.type;
    let emoji = '👥';
    let title = '';
    let sub = '';
    let tip = '';
    let canShare = true;
    if (t === 'turn_end') {
      title = `第 ${payload.turns} 棒交棒成功！`;
      sub = '把链接发到群里，下一位群友打开就能接着拆。全群共享红心，一起把蓝箭救出来！';
      tip = '🎁 破阵后，接过棒的每位群友打开最终捷报链接都能领 +15🎵 参与奖';
    } else if (t === 'done') {
      emoji = '🎉';
      title = '接龙破阵成功！';
      sub = payload.coins > 0 ? `第 ${payload.turns} 棒由你救出蓝箭 · +${payload.coins}🎵` : `第 ${payload.turns} 棒由你救出蓝箭！`;
      tip = '📤 把捷报发回群里：接过棒的群友打开即可领参与奖';
    } else if (t === 'failed') {
      emoji = '💔';
      title = '共享红心耗尽 · 接龙失败';
      sub = `在第 ${payload.turns} 棒心碎了…发到群里告诉大家，或者马上重开一条新龙！`;
    } else {
      // 只读回放：链接已结束 / 需等待他人 / 已接满 / 链接损坏
      if (payload.reason === 'corrupt') {
        emoji = '⚠️';
        title = '接龙链接已损坏';
        sub = '链接可能被截断了，请让群友重新转发，或者发起一条新接龙。';
        canShare = false;
      } else if (payload.status === 'done') {
        emoji = '🎉';
        title = `这条龙 ${payload.turns} 棒已破阵！`;
        sub = payload.coins > 0 ? `你也接过棒，领取参与奖 +${payload.coins}🎵！` : '棋盘上就是全群接力的最终局面，想玩就发起一条新接龙吧。';
        canShare = false;
      } else if (payload.status === 'failed') {
        emoji = '💔';
        title = '这条龙已心碎';
        sub = '共享红心已经用完啦，发起一条新接龙重新挑战吧！';
        canShare = false;
      } else if (payload.reason === 'wait_others') {
        emoji = '⏳';
        title = '等待群友接棒中';
        sub = `你刚接过第 ${payload.turns} 棒，需要其他群友接过之后才能再接。可以再把链接发一遍催催大家！`;
      } else if (payload.reason === 'stale') {
        emoji = '🕰️';
        title = '这是一条旧的接龙链接';
        sub = '你已经接过后面的棒啦，请打开群里最新的接龙链接继续。';
        canShare = false;
      } else if (payload.reason === 'max_turns') {
        emoji = '🙌';
        title = '你已接满 3 棒';
        sub = '把机会留给群友吧！破阵后打开最终链接即可领参与奖。';
      } else {
        title = '群接龙';
        sub = '当前只能查看这条龙的进度。';
      }
    }
    d.relayModalEmoji.textContent = emoji;
    d.relayModalTitle.textContent = title;
    d.relayModalSub.textContent = sub;
    d.relayModalTip.textContent = tip;
    d.relayModalTip.classList.toggle('hidden', !tip);
    const stats = [];
    if (payload.reason !== 'corrupt') {
      stats.push(`已传 ${payload.turns} 棒`, `全龙 ${payload.totalMoves} 步`);
      if (payload.status === 'active') stats.push(`共享 ❤${payload.lives}`);
    }
    d.relayModalStats.innerHTML = stats.map((x) => `<span>${x}</span>`).join('');
    d.btnRelayShare.classList.toggle('hidden', !canShare);
    d.btnRelayShare.textContent =
      t === 'done' ? '📤 把捷报发回群里' : t === 'failed' ? '📤 告诉群友接龙结果' : '📤 复制接龙链接发到群里';
    // 从接龙链接进来的新玩家：把「回主线」换成更明确的新手入口
    d.btnRelayHome.textContent = payload.newcomer ? '▶ 开始我的第 1 关' : '回到我的主线';
    d.relayModal.classList.remove('hidden');
    this.syncPauseState();
  }

  async shareRelayLink() {
    const payload = this._lastRelayPayload;
    const opts = payload?.shareOpts || this.engine.getRelayShareOpts();
    if (!opts) return;
    const url = new URL(window.location.href);
    url.search = `?${encodeShareQuery(opts)}`;
    const titleText = formatShareTitle({
      mode: 'relay',
      relayTurns: opts.rpc,
      relayLives: opts.rlv,
      relayStatus: opts.rst === 'd' ? 'done' : opts.rst === 'f' ? 'failed' : 'active',
    });
    const shareText = `${titleText} ${url.toString()}`;
    this.engine.analytics.track('share_click', { mode: 'relay', levelNum: opts.rpc, hasVictory: opts.rst === 'd' }, this.engine.save);
    if (navigator.share) {
      try {
        await navigator.share({ title: titleText, text: titleText, url: url.toString() });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareText)
        .then(() => this.showToast('📋 已复制接龙链接，粘贴到群里即可接力！', 2400))
        .catch(() => this.showToast('复制失败，请长按地址栏手动复制链接'));
    } else {
      this.showToast('请复制地址栏链接发到群里接力');
    }
  }

  setMusicTab(tab) {
    this._activeMusicTab = tab;
    this.dom.tabSongs.classList.toggle('active', tab === 'songs');
    this.dom.tabTimbres.classList.toggle('active', tab === 'timbres');
    this.dom.tabCompanion.classList.toggle('active', tab === 'companion');
    this.dom.tabPavilion.classList.toggle('active', tab === 'pavilion');
    this.dom.songList.classList.toggle('hidden', tab !== 'songs');
    this.dom.timbreList.classList.toggle('hidden', tab !== 'timbres');
    this.dom.companionPanel.classList.toggle('hidden', tab !== 'companion');
    this.dom.pavilionPanel.classList.toggle('hidden', tab !== 'pavilion');
    if (tab === 'songs') {
      this.dom.musicAlbumHint.textContent = `⭐ 当前总星数 ${this.engine.getTotalStars()} · 🎵 音符币 ${this.engine.save.coins}（攒星自动解锁或用币珍藏，均可免费试听！）`;
    } else if (tab === 'timbres') {
      this.dom.musicAlbumHint.textContent = `🎹 选择喜欢的乐器音色覆盖演奏（当前音符币 ${this.engine.save.coins}）`;
    } else if (tab === 'companion') {
      this.dom.musicAlbumHint.textContent = `🐾 培养伴奏小音灵解锁护心/加场/预充能被动（当前音符币 ${this.engine.save.coins}）`;
    } else {
      this.dom.musicAlbumHint.textContent = `🏯 收藏雅阁音律摆件提升雅致等级并解锁专属画纸（点已藏摆件可奏响清音！）`;
    }
  }

  _renderCompanionAndPavilionPanels() {
    const cs = this.engine.getCompanionState();
    const act = cs.active;
    const stg = act.stage;
    const hasAd = hasWebRewardedAd();
    this.dom.companionPanel.innerHTML = `
      <div class="companion-hero-card" style="border-color:${act.color}">
        <div class="companion-hero-top">
          <div class="companion-avatar" style="background:${act.color}">${act.icon}</div>
          <div>
            <strong>${act.name} · Lv.${stg.level} ${stg.name}</strong>
            <div style="font-size:11px;color:#64748b;">${act.perkDesc}</div>
            <div style="font-size:11px;color:#0f766e;font-weight:700;">灵气 ${stg.xp}${stg.isMax ? ' (已满级)' : ` / ${stg.nextXp}`} · 今日余 ${cs.feedsLeft}/${cs.feedsMax} 次喂养</div>
          </div>
        </div>
        <div class="companion-xp-track"><i style="width:${Math.round(stg.progress * 100)}%"></i></div>
        <div class="companion-feed-row">
          <button type="button" class="btn-primary btn-sm" data-comp-act="feed_ad">${hasAd ? `📺 看视频双倍(+${cs.feedXpAd})` : `🎵 投喂(+${cs.feedXpCoins})`}</button>
          <button type="button" class="btn-secondary btn-sm" data-comp-act="feed_coin">🎵 ${cs.feedCoinCost}币喂养(+${cs.feedXpCoins})</button>
        </div>
      </div>
      <div class="song-list">
        ${cs.list
          .map(
            (pet) => `
          <div class="song-item ${pet.active ? 'active' : ''}" data-pet-id="${pet.id}">
            <div class="song-meta">
              <span class="song-name">${pet.icon} ${pet.name} · Lv.${pet.stage.level} ${pet.stage.name}</span>
              <small class="song-lock-meta">${pet.perkLabel}${pet.unlocked ? '' : ` · ${pet.unlockHint}`}</small>
            </div>
            <span class="song-preview-btn">${pet.active ? '陪伴中' : pet.unlocked ? '切换' : '领养'}</span>
          </div>`
          )
          .join('')}
      </div>
    `;
    this.dom.companionPanel.querySelector('[data-comp-act="feed_ad"]')?.addEventListener('click', async () => {
      const bridge = getExternalAdBridge();
      if (bridge && bridge.hasRewardedAd()) {
        const res = await bridge.showRewardedVideo('feed_companion');
        if (res && res.rewarded) this.engine.feedCompanion({ source: res.fallback ? 'fallback' : 'ad' });
        else this.showToast('完整观看视频即可双倍喂养小音灵！');
      } else {
        this.engine.feedCompanion({ source: 'coins' });
      }
      this.openMusicModal('companion');
    });
    this.dom.companionPanel.querySelector('[data-comp-act="feed_coin"]')?.addEventListener('click', () => {
      this.engine.feedCompanion({ source: 'coins' });
      this.openMusicModal('companion');
    });
    this.dom.companionPanel.querySelectorAll('[data-pet-id]').forEach((row) => {
      row.addEventListener('click', () => {
        const id = row.dataset.petId;
        const target = cs.list.find((x) => x.id === id);
        if (!target) return;
        if (!target.unlocked) this.engine.unlockCompanion(id);
        else this.engine.selectCompanion(id);
        this.openMusicModal('companion');
      });
    });

    const pv = this.engine.getPavilionState();
    const sum = pv.summary;
    this.dom.pavilionPanel.innerHTML = `
      <div class="pavilion-header">
        <span>${sum.badge} ${sum.title} · 雅致值 ${sum.grace}</span>
        <span>已藏 ${sum.ownedCount}/${sum.totalCount}</span>
      </div>
      <div class="pavilion-grid">
        ${pv.items
          .map(
            (it) => `
          <button type="button" class="pavilion-card ${it.owned ? 'owned' : it.freeClaimable ? 'free-ready' : ''}" data-pav-id="${it.id}">
            <strong>${it.icon} ${it.name}</strong>
            <small style="color:#64748b;font-size:10.5px;">${it.desc}</small>
            <small style="color:${it.owned ? '#2563eb' : it.freeClaimable ? '#d97706' : '#64748b'};font-weight:700;">${
              it.owned ? `♪ 点此试听 ${it.noteName}` : it.freeClaimable ? '🎁 达标免费收录!' : `🔒 ${it.unlockHint}`
            }</small>
          </button>`
          )
          .join('')}
      </div>
    `;
    this.dom.pavilionPanel.querySelectorAll('[data-pav-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.ensureContext();
        const id = btn.dataset.pavId;
        const item = pv.items.find((x) => x.id === id);
        if (!item) return;
        if (item.owned) this.engine.playPavilionChime(id);
        else this.engine.unlockPavilionItem(id);
        this.openMusicModal('pavilion');
      });
    });
  }

  openMusicModal(tab = this._activeMusicTab) {
    const curMode = this.engine.melody.mode;
    const totalStars = this.engine.getTotalStars();
    this.dom.songList.innerHTML = '';

    const autoRow = document.createElement('div');
    autoRow.className = 'song-item' + (curMode === 'auto' ? ' active' : '');
    autoRow.innerHTML = `
      <div class="song-meta">
        <span class="song-name">✨ 自动随关换曲（智能轮换已藏唱片）</span>
      </div>
      <span class="song-preview-btn">${curMode === 'auto' ? '当前' : '选用'}</span>
    `;
    autoRow.addEventListener('click', () => {
      this.engine.selectSong('auto');
      this.openMusicModal('songs');
    });
    this.dom.songList.appendChild(autoRow);

    SONGS.forEach((song) => {
      const unlocked = this.engine.isSongUnlocked(song.id);
      const rule = SONG_UNLOCK_RULES[song.id] || { stars: 0, coins: 0 };
      const item = document.createElement('div');
      item.className = 'song-item' + (curMode === song.id ? ' active' : '');
      const festTag = song.festival ? ` [${song.festival}]` : '';
      const lockInfo = unlocked
        ? ''
        : `<small class="song-lock-meta">⭐ ${totalStars}/${rule.stars} 自动解锁 · 或 🎵 ${rule.coins} 币立即珍藏</small>`;
      item.innerHTML = `
        <div class="song-meta">
          <span class="song-name">${unlocked ? '💿' : '🔒'} ${song.name}${festTag}</span>
          ${lockInfo}
        </div>
        <div style="display:flex;gap:5px;align-items:center;">
          <button class="song-preview-btn" data-act="preview" type="button">试听</button>
          ${unlocked ? '' : `<button class="goal-btn" data-act="buy" type="button">🎵${rule.coins}</button>`}
        </div>
      `;
      item.addEventListener('click', (e) => {
        const previewBtn = e.target.closest('[data-act="preview"]');
        if (previewBtn) {
          this.audio.playSongPreview(song);
          return;
        }
        const buyBtn = e.target.closest('[data-act="buy"]');
        if (buyBtn || !unlocked) {
          const res = this.engine.unlockSong(song.id);
          if (res.ok) {
            this.engine.selectSong(song.id);
            this.audio.playSongPreview(song);
            this.openMusicModal('songs');
          }
          return;
        }
        this.engine.selectSong(song.id);
        this.audio.playSongPreview(song);
        this.openMusicModal('songs');
      });
      this.dom.songList.appendChild(item);
    });

    const curTimbre = this.engine.save.settings?.timbreOverride || 'auto';
    this.dom.timbreList.innerHTML = '';
    TIMBRE_CATALOG.forEach((tb) => {
      const unlocked = this.engine.isTimbreUnlocked(tb.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'timbre-card' + (curTimbre === tb.id ? ' active' : '');
      btn.innerHTML = `
        <strong>${tb.icon} ${tb.name}${curTimbre === tb.id ? ' ✓' : ''}</strong>
        <small>${tb.desc}</small>
        <small style="color:var(--accent-blue);font-weight:700;">${unlocked ? (curTimbre === tb.id ? '使用中' : '点击装备') : `🔒 🎵 ${tb.coins} 音符币解锁`}</small>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          const res = this.engine.unlockTimbre(tb.id);
          if (res.ok) this.openMusicModal('timbres');
        } else {
          this.engine.selectTimbre(tb.id);
          this.showToast(`🎹 已切换乐器音色：${tb.name}`);
          this.openMusicModal('timbres');
        }
      });
      this.dom.timbreList.appendChild(btn);
    });

    this._renderCompanionAndPavilionPanels();
    this.setMusicTab(tab);
    this.dom.musicModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openSettingsModal() {
    const snap = this.engine.getHudSnapshot();
    const curTheme = snap.themeId;

    this.dom.themeGrid.innerHTML = '';
    THEME_ORDER.forEach((tid) => {
      const t = THEMES[tid];
      if (!t) return;
      const unlocked = this.engine.isThemeUnlocked(tid);
      const cost = THEME_UNLOCK_COSTS[tid] || 0;
      const ms = THEME_MILESTONE_LEVELS[tid];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-card' + (tid === curTheme ? ' active' : '');
      const lockText =
        tid === 'celadon'
          ? `🔒 雅律/雅阁80或${cost}🎵`
          : tid === 'crimson_gold'
            ? `🔒 王者/雅阁160或${cost}🎵`
            : ms
              ? `🔒 ${cost}🎵/${ms}关`
              : `🔒 ${cost}🎵`;
      btn.innerHTML = `
        <span class="theme-swatch" style="background:${t.bg};">
          <span class="theme-swatch-dot" style="background:${t.blue};"></span>
        </span>
        <span>${unlocked ? t.name : lockText}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          const res = this.engine.unlockTheme(tid);
          if (res.ok) this.openSettingsModal();
          return;
        }
        this.engine.setTheme(tid);
        this.showToast(`🎨 已切换画纸主题：${t.name}`);
        this.openSettingsModal();
      });
      this.dom.themeGrid.appendChild(btn);
    });

    const curSkin = snap.arrowSkin || 'classic';
    this.dom.skinGrid.innerHTML = '';
    ARROW_SKIN_CATALOG.forEach((sk) => {
      const unlocked = this.engine.isSkinUnlocked(sk.id);
      const active = curSkin === sk.id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skin-card' + (active ? ' active' : '');
      btn.innerHTML = `
        <strong>${sk.icon} ${sk.name}${active ? ' ✓' : ''}</strong>
        <small>${sk.desc}</small>
        <small class="skin-status">${active ? '使用中' : unlocked ? '点击装备' : `🔒 🎵 ${sk.coins} 音符币`}</small>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          if (this.engine.unlockSkin(sk.id).ok) this.openSettingsModal();
        } else {
          this.engine.selectSkin(sk.id);
          this.showToast(`✦ 已装备箭头皮肤：${sk.name}`);
          this.openSettingsModal();
        }
      });
      this.dom.skinGrid.appendChild(btn);
    });

    const volPct = Math.round((snap.settings?.volume ?? 0.9) * 100);
    this.dom.settingVolume.value = String(volPct);
    this.dom.settingVolumeVal.textContent = `${volPct}%`;
    this.dom.settingAmbient.checked = snap.settings?.ambientEnabled !== false;
    this.dom.settingHaptic.checked = snap.settings?.hapticEnabled !== false;
    this.dom.settingStrum.checked = snap.settings?.strumEnabled !== false;
    this.dom.settingColorblind.checked = Boolean(snap.settings?.colorblindMode);
    this.dom.settingReduceMotion.checked = Boolean(snap.settings?.reduceMotion);
    this.dom.settingUnlockAll.checked = Boolean(snap.settings?.unlockAllModes);

    this.dom.settingsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  setStatsTab(tab) {
    this._activeStatsTab = tab;
    this.dom.tabStatsQuests.classList.toggle('active', tab === 'quests');
    this.dom.tabStatsCalendar.classList.toggle('active', tab === 'calendar');
    this.dom.tabStatsCodex.classList.toggle('active', tab === 'codex');
    this.dom.tabStatsCareer.classList.toggle('active', tab === 'career');
    this.dom.statsQuestsPanel.classList.toggle('hidden', tab !== 'quests');
    this.dom.statsCalendarPanel.classList.toggle('hidden', tab !== 'calendar');
    this.dom.statsCodexPanel.classList.toggle('hidden', tab !== 'codex');
    this.dom.statsCareerPanel.classList.toggle('hidden', tab !== 'career');
  }

  openStatsModal(defaultTab = this._activeStatsTab) {
    const snap = this.engine.getHudSnapshot();
    const st = this.engine.save.stats;
    const unlocked = new Set(this.engine.save.achievements || []);

    // === Tab 1: 每日签到 + 今日三阶悬赏 ===
    const canCheckin = this.engine.canClaimDailyCheckin();
    const streak = snap.checkinStreak || 0;
    this.dom.btnClaimCheckin.textContent = canCheckin ? '立即签到' : '今日已签 ✓';
    this.dom.btnClaimCheckin.disabled = !canCheckin;
    this.dom.checkinSub.textContent = `当前连签 ${streak} 天 · 音符币余额 ${snap.coins}🎵`;
    const cnDays = ['第一天', '第二天', '第三天', '第四天', '第五天', '第六天', '第七天'];
    this.dom.checkinDays.innerHTML = DAILY_CHECKIN_REWARDS.map((rew, idx) => {
      const dayNum = idx + 1;
      const done = dayNum <= streak && !(canCheckin && streak === 7);
      const isNext = canCheckin && dayNum === (streak % 7) + 1;
      return `<div class="checkin-day ${done ? 'done' : isNext ? 'today' : ''}">${cnDays[idx] || `第${dayNum}天`}<br>+${rew}</div>`;
    }).join('');

    const dq = this.engine.getDailyQuestStatuses();
    this.dom.dailyQuestsProgress.textContent = `${dq.claimedCount} / ${dq.items.length}`;
    this.dom.dailyQuestsList.innerHTML = '';
    dq.items.forEach((q) => {
      const row = document.createElement('div');
      row.className = 'goal-row' + (q.claimed ? ' claimed' : '');
      row.innerHTML = `
        <span class="quest-row-meta">
          <strong>${q.icon} ${q.title}</strong>
          <small>进度 ${q.current}/${q.target}</small>
        </span>
        <button class="goal-btn" type="button" ${q.claimed || !q.done ? 'disabled' : ''}>
          ${q.claimed ? '已领取' : q.done ? `领 +${q.reward}🎵` : `+${q.reward}🎵`}
        </button>
      `;
      row.querySelector('.goal-btn').addEventListener('click', () => {
        if (this.engine.claimDailyQuest(q.id).ok) this.openStatsModal('quests');
      });
      this.dom.dailyQuestsList.appendChild(row);
    });
    this.dom.btnClaimQuestBonus.disabled = !dq.canClaimBonus;
    this.dom.btnClaimQuestBonus.textContent = dq.bonusClaimed
      ? '✓ 今日 3/3 悬赏礼盒已领取'
      : dq.canClaimBonus
        ? `🎁 开启今日 3/3 悬赏礼盒 (+${dq.bonusReward}🎵)`
        : `🎁 领取全部 3 项悬赏可开礼盒 (+${dq.bonusReward}🎵)`;

    // === Tab 2: 月度 7 列每日手账日历 + 月里程碑 + 补签 ===
    const cal = this.engine.getMonthlyCalendarSummary();
    this.dom.calMonthTitle.textContent = `${cal.year}年${cal.month}月 · 每日同题手账`;
    this.dom.calMonthCount.textContent = `本月已破 ${cal.completedCount} 天 · 当前连签 ${st.dailyStreak || 0} 天`;
    this.dom.btnRepairStreak.classList.toggle('hidden', !snap.canRepairStreak);

    const completedSet = new Set(cal.completedDays);
    const calCells = [];
    for (let b = 0; b < cal.firstWeekday; b++) {
      calCells.push('<div class="cal-day-cell empty"></div>');
    }
    for (let d = 1; d <= cal.daysInMonth; d++) {
      const cls = ['cal-day-cell'];
      if (completedSet.has(d)) cls.push('done');
      if (d === cal.todayDay) cls.push('today');
      calCells.push(`<div class="${cls.join(' ')}">${completedSet.has(d) ? '✓' : d}</div>`);
    }
    this.dom.monthCalendarGrid.innerHTML = calCells.join('');
    this.dom.calEarnedTitle.textContent = cal.earnedTitle ? `已获【${cal.earnedTitle}】` : '满 7 天解锁月称号';

    this.dom.monthMilestonesList.innerHTML = '';
    cal.milestones.forEach((ms) => {
      const row = document.createElement('div');
      row.className = 'month-ms-row' + (ms.claimed ? ' claimed' : '');
      row.innerHTML = `
        <span>${ms.badge} <strong>${ms.title}</strong> <small>(本月 ${Math.min(cal.completedCount, ms.days)}/${ms.days}天)</small></span>
        <button class="goal-btn" type="button" ${ms.claimed || !ms.done ? 'disabled' : ''}>
          ${ms.claimed ? '已领取' : ms.done ? `领 +${ms.reward}🎵` : `+${ms.reward}🎵`}
        </button>
      `;
      row.querySelector('.goal-btn').addEventListener('click', () => {
        if (this.engine.claimMonthlyMilestone(ms.days, cal.monthKey).ok) this.openStatsModal('calendar');
      });
      this.dom.monthMilestonesList.appendChild(row);
    });

    // === Tab 3: 📖 收藏图鉴 ===
    const codex = this.engine.getCollectionCodex();
    this.dom.codexSummary.textContent = `📖 剪影 ${codex.discoveredShapeCount}/${codex.totalShapes} · 名曲 ${codex.songsUnlocked}/${codex.songsTotal} · 机关 ${codex.seenMechanicCount}/${codex.totalMechanics}`;
    this.dom.codexShapeGrid.innerHTML = codex.shapes
      .map(
        (sh) =>
          `<div class="codex-shape-cell ${sh.discovered ? 'discovered' : ''}" title="${sh.discovered ? `${sh.name} · 出没：${sh.realmShort}` : '闯关或工坊体验即可点亮'}"><span>${sh.discovered ? sh.icon : '🔒'}</span><span>${sh.discovered ? sh.name : '未遇'}</span><small>${sh.discovered ? sh.realmShort : '待探索'}</small></div>`
      )
      .join('');
    this.dom.codexMechGrid.innerHTML = codex.mechanics
      .map(
        (mc) =>
          `<div class="codex-mech-card ${mc.seen ? 'seen' : ''}"><strong>${mc.seen ? mc.icon : '🔒'} ${mc.title.replace(/^新机关 · /, '')}</strong><small>${mc.seen ? mc.summary : '在闯关或机关奇遇中遇见后自动收录'}</small></div>`
      )
      .join('');

    // === Tab 4: 新手目标 + 生涯统计 + 全部生涯成就 ===
    const goals = this.engine.getNewcomerGoalStatuses();
    this.dom.goalsList.innerHTML = '';
    goals.forEach((g) => {
      const row = document.createElement('div');
      row.className = 'goal-row' + (g.claimed ? ' claimed' : '');
      row.innerHTML = `
        <span>${g.icon} <strong>${g.title}</strong></span>
        <button class="goal-btn" type="button" ${g.claimed || !g.done ? 'disabled' : ''}>
          ${g.claimed ? '已领取' : g.done ? `领 +${g.reward}🎵` : `+${g.reward}🎵`}
        </button>
      `;
      row.querySelector('.goal-btn').addEventListener('click', () => {
        if (this.engine.claimNewcomerGoal(g.id).ok) this.openStatsModal('career');
      });
      this.dom.goalsList.appendChild(row);
    });

    const towerBest = snap.tower?.bestFloor || 0;
    const cells = [
      { v: snap.clearedCount, k: '通关总数' },
      { v: `⭐ ${snap.totalStars}`, k: '主线星数' },
      { v: `👑 ${snap.totalParCrowns || 0}`, k: '最优皇冠' },
      { v: `🔥 ${snap.winStreak?.best || 0}`, k: '最高连胜' },
      { v: `×${st.maxComboEver || 0}`, k: '最高连击' },
      { v: st.perfectThreeStars || 0, k: '满星 ★★★' },
      { v: towerBest > 0 ? `F${towerBest}` : '-', k: '本周试炼塔' },
      { v: `${st.songsPlayed?.length || 0}/${SONGS.length}`, k: '已奏曲目' },
    ];
    this.dom.careerGrid.innerHTML = cells
      .map((c) => `<div class="career-cell"><strong>${c.v}</strong><span>${c.k}</span></div>`)
      .join('');

    this.dom.achProgressLabel.textContent = `${unlocked.size} / ${ACHIEVEMENTS.length}`;
    this.dom.achList.innerHTML = ACHIEVEMENTS.map(
      (a) => `
      <div class="ach-card ${unlocked.has(a.id) ? 'unlocked' : ''}">
        <span class="ach-ico">${a.icon}</span>
        <div class="ach-info">
          <strong>${a.name}${unlocked.has(a.id) ? ' ✓' : ''}</strong>
          <small>${a.desc}</small>
        </div>
      </div>`
    ).join('');

    this.setStatsTab(defaultTab || 'quests');
    this.dom.statsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  getDiffClass(d) {
    if (d >= 8.0) return 'master';
    if (d >= 6.0) return 'expert';
    if (d >= 4.0) return 'hard';
    if (d >= 2.2) return 'mid';
    return '';
  }

  setLevelsTab(tab) {
    const isCustom = tab === 'custom';
    const isJourney = tab === 'journey';
    this.dom.tabCampaign.classList.toggle('active', !isCustom && !isJourney);
    this.dom.tabCustom.classList.toggle('active', isCustom);
    this.dom.tabJourney.classList.toggle('active', isJourney);
    this.dom.campaignPanel.classList.toggle('hidden', isCustom || isJourney);
    this.dom.customPanel.classList.toggle('hidden', !isCustom);
    this.dom.journeyPanel.classList.toggle('hidden', !isJourney);
    if (isCustom) {
      this.renderCustomShapeGrid();
      this.populateGiftSelectors();
    }
    if (isJourney) {
      this.dom.levelsModalTitle.textContent = '🗺 闯关之路 · 按轮回放';
      this.renderJourneyRound(this._journeyRoundView);
    }
  }

  /** 🗺 闯关之路总览：渲染某一轮 12 关卡片（已解锁可回放，关主/插曲高亮） */
  renderJourneyRound(block = null) {
    const round = this.engine.getJourneyRound(block);
    this._journeyRoundView = round.block;
    this.dom.journeyRoundTitle.textContent = `第 ${round.block + 1} 轮${round.block === round.maxBlock ? ' · 进行中' : ''}`;
    this.dom.journeyRoundMeta.textContent = `已完成 ${round.doneCount}/12 · ★ ${round.stars}/${round.maxStars}${round.crowns ? ` · 👑${round.crowns}` : ''}`;
    this.dom.btnJourneyPrevRound.disabled = round.block <= 0;
    this.dom.btnJourneyNextRound.disabled = round.block >= round.maxBlock;
    renderJourneyPath(this.dom.journeyRoundPath, { nodes: round.nodes });
    const grid = this.dom.journeyGrid;
    grid.innerHTML = '';
    const curStep = this.engine.state?.journey ? this.engine.state.journey.stepIdx : -1;
    round.nodes.forEach((n) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      const locked = !n.playable;
      btn.className =
        'level-card' +
        (n.isBoss ? ' jr-boss' : n.kind === 'interlude' ? ' jr-interlude' : '') +
        (n.stepIdx === curStep ? ' current' : '') +
        (locked ? ' locked' : '');
      const tierLabel = formatDifficultyTier(n.difficulty).label;
      const tag = n.isBoss ? '👑 关主战 · 首通 +20🎵' : n.kind === 'interlude' ? n.label : n.status === 'current' ? '▶ 下一关' : '解救蓝箭';
      const starHtml = locked
        ? '<span class="lc-lock-txt">🔒 先通关上一关</span>'
        : [0, 1, 2].map((i) => `<span class="${i < n.stars ? 'on' : ''}">★</span>`).join('');
      const crownHtml = !locked && n.par ? '<span class="lc-crown" title="最优步数/完美皇冠">👑</span>' : '';
      const icon = locked ? '🔒' : n.isBoss || n.kind === 'interlude' ? n.icon : SHAPES[n.shapeId]?.icon || '➔';
      btn.innerHTML = `
        ${crownHtml}
        <span class="lc-ico">${icon}</span>
        <span class="lc-name">第${n.num}关 · ${n.name}</span>
        <span class="lc-diff ${this.getDiffClass(n.difficulty)}">${tierLabel}</span>
        <span class="lc-tag">${tag}</span>
        <span class="lc-stars">${starHtml}</span>
      `;
      btn.setAttribute('aria-label', `第 ${n.num} 关，${tag}${locked ? '，未解锁' : `，${n.stars} 星`}`);
      btn.addEventListener('click', () => {
        if (locked) {
          this.showToast(`🔒 先通关第 ${round.nodes.find((x) => x.status === 'current')?.num || n.num - 1} 关`);
          return;
        }
        this.audio.ensureContext();
        this.hideAllModals();
        this.enterGameView();
        this.engine.startLevel('journey', n.stepIdx);
      });
      grid.appendChild(btn);
    });
  }

  populateGiftSelectors() {
    const unlockedSongs = SONGS.filter((sg) => this.engine.isSongUnlocked(sg.id));
    const list = unlockedSongs.length > 0 ? unlockedSongs : SONGS.slice(0, 4);
    const prevSong = this.dom.customGiftSong.value;
    this.dom.customGiftSong.innerHTML = list
      .map((sg) => `<option value="${sg.id}">💿 ${sg.shortName}</option>`)
      .join('');
    if (prevSong && list.some((sg) => sg.id === prevSong)) {
      this.dom.customGiftSong.value = prevSong;
    }
    if (!this.dom.customGiftMsg.options.length) {
      this.dom.customGiftMsg.innerHTML = SAFE_GIFT_MESSAGES.map(
        (m) => `<option value="${m.id}">${m.label}</option>`
      ).join('');
    }
  }

  _updateRecordButtonUi() {
    if (!this.dom.btnRecord) return;
    this.dom.btnRecord.classList.toggle('recording', this._isRecording);
    this.dom.btnRecord.textContent = this._isRecording ? '⏹ 停止' : '🎬 录屏';
  }

  toggleCanvasRecording() {
    if (this._isRecording) {
      this.stopCanvasRecording(true);
    } else {
      this.startCanvasRecording();
    }
  }

  startCanvasRecording() {
    const canvas = this.dom.canvas;
    if (!canvas || typeof canvas.captureStream !== 'function' || typeof window.MediaRecorder !== 'function') {
      this.showToast('当前浏览器暂不支持画布录屏导出', 2400);
      return false;
    }
    try {
      this.stopCanvasRecording(false);
      if (this._recordedBlobUrl) {
        URL.revokeObjectURL(this._recordedBlobUrl);
        this._recordedBlobUrl = null;
      }
      const stream = canvas.captureStream(30);
      const candidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
      const mimeType = candidates.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
      this._recordChunks = [];
      this._recordedMimeType = mimeType || 'video/webm';
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      rec.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) this._recordChunks.push(ev.data);
      };
      rec.onstop = () => {
        if (this._recordChunks.length > 0) {
          const blob = new Blob(this._recordChunks, { type: this._recordedMimeType });
          if (this._recordedBlobUrl) URL.revokeObjectURL(this._recordedBlobUrl);
          this._recordedBlobUrl = URL.createObjectURL(blob);
          if (this.dom.btnExportVideo && !this.dom.victoryModal.classList.contains('hidden')) {
            this.dom.btnExportVideo.classList.remove('hidden');
          }
        }
        try {
          stream.getTracks().forEach((tr) => tr.stop());
        } catch {}
      };
      rec.start(250);
      this._mediaRecorder = rec;
      this._isRecording = true;
      this._updateRecordButtonUi();
      this.showToast('🎬 已开启对局录屏，通关后可一键导出视频！', 2200);
      return true;
    } catch {
      this._isRecording = false;
      this._mediaRecorder = null;
      this._updateRecordButtonUi();
      this.showToast('暂无法开启画布录屏，请稍后再试', 2200);
      return false;
    }
  }

  stopCanvasRecording(notify = false) {
    if (!this._mediaRecorder) {
      this._isRecording = false;
      this._updateRecordButtonUi();
      return;
    }
    const rec = this._mediaRecorder;
    this._mediaRecorder = null;
    this._isRecording = false;
    this._updateRecordButtonUi();
    try {
      if (rec.state !== 'inactive') rec.stop();
      if (notify) this.showToast('🎬 对局录屏已保存，通关后可导出视频！', 2200);
    } catch {}
  }

  exportRecordedVideo() {
    if (!this._recordedBlobUrl) {
      this.showToast('暂无可导出的录屏视频，请先点击底部「🎬 录屏」', 2200);
      return;
    }
    const ext = this._recordedMimeType.includes('mp4') ? 'mp4' : 'webm';
    const fp = this.engine.state?.fingerprint || 'replay';
    const a = document.createElement('a');
    a.href = this._recordedBlobUrl;
    a.download = `ArrowChime-${fp}.${ext}`;
    a.click();
    this.showToast('🎬 正在导出本局演奏录屏视频！', 2200);
  }

  renderCustomShapeGrid() {
    this.dom.customShapeGrid.innerHTML = '';
    ALL_SHAPE_IDS.forEach((sid) => {
      const sh = SHAPES[sid];
      if (!sh) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'shape-opt' + (sid === this._selectedCustomShape ? ' active' : '');
      btn.innerHTML = `<span class="so-ico">${sh.icon || '➔'}</span><span>${sh.name}</span>`;
      btn.addEventListener('click', () => {
        this._selectedCustomShape = sid;
        this.renderCustomShapeGrid();
      });
      this.dom.customShapeGrid.appendChild(btn);
    });
  }

  openLevelsModal(forcedChapterIdx = null) {
    const mode = ['classic', 'clear_all', 'twist', 'concert', 'echo'].includes(this.engine.mode) ? this.engine.mode : 'classic';
    const isConcert = mode === 'concert';
    // 机关奇遇与听音复刻：只罗列已解锁关卡（逐关开放）
    const isTwist = mode === 'twist' || mode === 'echo';
    const maxUnlockedIdx = this.engine.getMaxUnlockedIdx(mode);
    const maxUnlockedNum = maxUnlockedIdx + 1;
    const maxUnlockedChapter = Math.floor(maxUnlockedIdx / 10);

    let activeChapter =
      forcedChapterIdx != null
        ? Math.max(0, forcedChapterIdx)
        : this.engine.mode === mode
          ? Math.floor(this.engine.levelIdx / 10)
          : 0;
    if (isTwist) activeChapter = Math.min(activeChapter, maxUnlockedChapter);
    const activeRealmIdx = Math.min(REALMS.length - 1, Math.floor(activeChapter / 10));

    this.dom.levelsModalTitle.textContent = isConcert
      ? `🎼 音律乐章（已解锁至第 ${maxUnlockedNum} 乐章）`
      : isTwist
        ? mode === 'echo'
          ? '🎧 听音复刻 · 关卡记录'
          : '🧩 机关奇遇 · 关卡记录'
        : `${MODE_INFO[mode].title}（已解锁至第 ${maxUnlockedNum} 关）`;
    this.dom.jumpLevelInput.value = String(this.engine.mode === mode ? this.engine.levelIdx + 1 : maxUnlockedNum);
    this.dom.jumpLevelInput.max = String(maxUnlockedNum);
    const jumpBar = this.dom.jumpLevelInput.closest('.jump-bar');
    if (jumpBar) jumpBar.classList.toggle('hidden', isTwist && maxUnlockedNum <= 1);
    const jumpLbl = document.querySelector('label[for="jumpLevelInput"]');
    if (jumpLbl) {
      jumpLbl.textContent = isTwist ? '快速前往已解锁关卡' : `快速直达已解锁关号（1–${maxUnlockedNum}）`;
    }

    // 1~10 大境界快切行
    this.dom.realmTabs.classList.toggle('hidden', isConcert || isTwist);
    if (!isConcert && !isTwist) {
      this.dom.realmTabs.innerHTML = '';
      REALMS.forEach((r) => {
        const btn = document.createElement('button');
        btn.className = 'realm-tab' + (r.id === activeRealmIdx ? ' active' : '');
        btn.innerHTML = `<strong>${r.badge}${r.short}</strong><span>${r.range}</span>`;
        btn.addEventListener('click', () => this.openLevelsModal(r.id * 10));
        this.dom.realmTabs.appendChild(btn);
      });
    }

    this.dom.tierTabs.innerHTML = '';
    if (isTwist) {
      this.dom.tierTabs.classList.toggle('hidden', maxUnlockedChapter === 0);
      for (let cIdx = 0; cIdx <= maxUnlockedChapter; cIdx++) {
        const tab = document.createElement('button');
        tab.className = 'tier-tab' + (cIdx === activeChapter ? ' active' : '');
        tab.textContent = `第 ${cIdx + 1} 阶`;
        tab.addEventListener('click', () => this.openLevelsModal(cIdx));
        this.dom.tierTabs.appendChild(tab);
      }
    } else {
      this.dom.tierTabs.classList.remove('hidden');
      // 音律乐章统一对齐 Core 的 120 关（12 曲 × 10 轮 = 12 章节页）！
      const totalConcertChaps = Math.max(10, Math.ceil(getCampaignLength('concert') / 10));
      const realmStartChap = isConcert ? 0 : Math.floor(activeChapter / 10) * 10;
      const chapCount = isConcert ? totalConcertChaps : 10;
      for (let offset = 0; offset < chapCount; offset++) {
        const cIdx = realmStartChap + offset;
        const sNum = cIdx * 10 + 1;
        const tab = document.createElement('button');
        tab.className = 'tier-tab' + (cIdx === activeChapter ? ' active' : '');
        tab.textContent = isConcert ? `第${offset + 1}组` : `${sNum}-${sNum + 9}`;
        tab.addEventListener('click', () => this.openLevelsModal(cIdx));
        this.dom.tierTabs.appendChild(tab);
      }
    }

    const startIdx = activeChapter * 10;
    const countInChapter = isTwist ? Math.min(10, Math.max(1, maxUnlockedIdx - startIdx + 1)) : 10;
    const specs = [];
    let earnedStars = 0;
    let earnedCrowns = 0;
    for (let i = 0; i < countInChapter; i++) {
      const sp = getLevelSpec(mode, startIdx + i);
      specs.push(sp);
      const rec = this.engine.save.completed[`${mode}:${sp.id}`];
      if (rec) {
        earnedStars += rec.stars;
        if (rec.par) earnedCrowns++;
      }
    }

    const chapInfo = getChapterSummary(mode, activeChapter);
    this.dom.tierSummary.innerHTML = isTwist
      ? `
      <span>${mode === 'echo' ? '🎧 听音复刻' : '🧩 机关奇遇'} · 逐关解锁挑战</span>
      <span class="ts-stars">★ ${earnedStars}${earnedCrowns > 0 ? ` · 👑${earnedCrowns}` : ''}</span>
    `
      : `
      <span>第 ${chapInfo.chapter} 阶（${chapInfo.range}关）· ${chapInfo.realm.badge}${chapInfo.realm.name}</span>
      <span class="ts-stars">★ ${earnedStars}/30${earnedCrowns > 0 ? ` · 👑${earnedCrowns}` : ''}</span>
    `;

    this.dom.levelsGrid.innerHTML = '';
    specs.forEach((lvl, offset) => {
      const idx = startIdx + offset;
      const locked = !this.engine.isLevelUnlocked(mode, idx);
      const rec = this.engine.save.completed[`${mode}:${lvl.id}`];
      const stars = rec ? rec.stars : 0;
      const diffTier = lvl.diffTier || formatDifficultyTier(lvl.difficulty);
      const btn = document.createElement('button');
      btn.className =
        'level-card' +
        (this.engine.mode === mode && this.engine.levelIdx === idx ? ' current' : '') +
        (locked ? ' locked' : '');
      const starHtml = locked
        ? '<span class="lc-lock-txt">🔒 通关前置解锁</span>'
        : [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
      const bestHtml = !locked && rec ? `<span class="lc-best">最佳 ${rec.moves}步 · ${rec.time}s</span>` : '';
      const crownHtml = !locked && rec?.par ? '<span class="lc-crown" title="最优步数/完美皇冠">👑</span>' : '';
      const icon = locked ? '🔒' : SHAPES[lvl.shapeId]?.icon || '➔';
      btn.innerHTML = `
        ${crownHtml}
        <span class="lc-ico">${icon}</span>
        <span class="lc-name">第${lvl.num}关 · ${lvl.name}</span>
        <span class="lc-diff ${this.getDiffClass(lvl.difficulty)}">${diffTier.label}</span>
        <span class="lc-tag">${locked ? `需先通关第 ${idx} 关` : lvl.tag}</span>
        <span class="lc-stars">${starHtml}</span>
        ${bestHtml}
      `;
      btn.addEventListener('click', () => {
        if (locked) {
          this.engine.startLevel(mode, idx);
          return;
        }
        this.hideAllModals();
        this.enterGameView();
        this.engine.startLevel(mode, idx);
      });
      this.dom.levelsGrid.appendChild(btn);
    });

    const defaultTab =
      this.engine.mode === 'custom' && !this.engine.state?.relay
        ? 'custom'
        : this.engine.state?.journey && !this._levelsForceCampaign
          ? 'journey'
          : 'campaign';
    this._levelsForceCampaign = false;
    this._journeyRoundView = null;
    this.setLevelsTab(defaultTab);
    this.dom.levelsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  /** 生成动态 5:4 真实箭阵战绩/求援/试炼塔分享图并附带 share-codec 规范化同题链接 */
  async shareCurrentLevel(victoryData = null, extra = {}) {
    const snap = this.engine.getHudSnapshot();
    const isHelp = Boolean(extra.isHelpRequest);
    const towerPayload = extra.towerPayload || null;
    const goData = extra.gameOverData || null;
    const mode = towerPayload ? 'tower' : snap.mode;
    const spec = towerPayload?.spec || goData?.spec || snap.spec;
    const towerFloor = towerPayload?.floor || goData?.towerFloor || snap.towerFloor || spec?.floor || 1;
    const towerBuild =
      towerPayload?.buildTitle ||
      goData?.towerBuild ||
      snap.tower?.activeRun?.buildTitle ||
      '';
    const initialBoard =
      victoryData?.initialBoard || towerPayload?.initialBoard || goData?.initialBoard || snap.initialBoard || null;
    const tagId = isHelp
      ? pickDefaultChallengeTagId({ isHelpRequest: true })
      : victoryData
        ? this._selectedTagIdx != null
          ? this._selectedTagIdx
          : pickDefaultChallengeTagId(victoryData)
        : pickDefaultChallengeTagId({});

    // 统一由 share-codec 编码参数：反杀回敬强制写入我方步数并清除 help=1；daily/weekly/tower 强制带 date/week
    const dateKey =
      mode === 'daily'
        ? spec?.id?.startsWith('daily-')
          ? spec.id.slice(6)
          : getTodayKey()
        : mode === 'endgame'
          ? spec?.id?.startsWith('endgame-')
            ? spec.id.slice(8)
            : getTodayKey()
          : undefined;
    const weekKey =
      mode === 'weekly' || mode === 'tower'
        ? spec?.weekKey || (spec?.id?.startsWith('weekly-') ? spec.id.slice(7) : getWeekKey())
        : undefined;

    const queryStr = encodeShareQuery({
      mode,
      spec,
      level: spec?.num,
      floor: towerFloor,
      date: dateKey,
      week: weekKey,
      fm: !isHelp && victoryData ? victoryData.moves : null,
      fs: !isHelp && victoryData ? victoryData.stars : null,
      ft: !isHelp && victoryData ? Number(victoryData.elapsedSec.toFixed(1)) : null,
      help: isHelp,
      tag: tagId,
      customSpec: mode === 'custom' ? extra.customSpec || spec : null,
      song: extra.customSpec?.giftSongId || spec?.giftSongId || undefined,
      gift: extra.customSpec?.giftMsgId ?? spec?.giftMsgId ?? undefined,
    });

    const url = new URL(window.location.href);
    url.search = queryStr ? `?${queryStr}` : '';

    const isMusicalGift = Boolean(extra.isMusicalGift || extra.customSpec?.giftSongId || spec?.giftSongId);
    const giftSongId = extra.customSpec?.giftSongId || spec?.giftSongId || null;
    const giftMsgId = extra.customSpec?.giftMsgId ?? spec?.giftMsgId ?? null;
    const titleText = formatShareTitle({
      mode,
      spec,
      fingerprint: snap.fingerprint,
      isHelpRequest: isHelp,
      giftSongId,
      giftMsgId,
      towerFloor,
      towerBuild,
      victoryData,
      challengeMeta: snap.challengeMeta,
      tagId,
    });
    const shareText = `${titleText} ${url.toString()}`;

    this.engine.analytics.track(
      'share_click',
      { mode, levelNum: spec?.num || 1, hasVictory: Boolean(victoryData), isHelp },
      this.engine.save
    );

    // 渲染真实初始箭阵 5:4 战绩/战书/求援卡
    let shareFile = null;
    try {
      const cardCanvas = document.createElement('canvas');
      drawShareCard(cardCanvas, {
        mode,
        initialBoard,
        shape: snap.shape,
        modeTitle: snap.modeInfo.title,
        levelLabel: formatShareLevelLabel({ mode, spec, towerFloor, date: dateKey, week: weekKey, rushStage: snap.rushStage }),
        stars: victoryData ? victoryData.stars : 3,
        moves: victoryData ? victoryData.moves : towerPayload ? towerPayload.moves : snap.moves,
        parMoves: snap.parMoves,
        totalArrows: snap.totalArrows,
        elapsedSec: victoryData ? victoryData.elapsedSec : towerPayload ? towerPayload.elapsedSec : 0,
        maxCombo: victoryData ? victoryData.maxCombo : Math.max(1, snap.maxCombo),
        songName: snap.songName,
        fingerprint: snap.fingerprint,
        isHelpRequest: isHelp,
        friendMoves: victoryData?.challengeMeta?.friendMoves || null,
        towerFloor: mode === 'tower' ? towerFloor : null,
        buildTitle: towerBuild,
        blessings: towerPayload?.blessings || snap.towerBlessings || [],
        concertGrade: victoryData?.concertGrade || null,
        achievedPar: Boolean(victoryData?.earnedPar),
        dailyStreak: victoryData?.dailyStreak ?? snap.stats?.dailyStreak ?? 0,
        winStreak: victoryData?.winStreak ?? snap.winStreak?.current ?? 0,
        isMusicalGift,
        giftSongId,
        giftMsgId,
        giftText: victoryData?.giftMessage?.text || snap.giftMessage?.text || '',
        tagId,
      });

      const blob = await new Promise((res) => cardCanvas.toBlob(res, 'image/png'));
      if (blob) {
        shareFile = new File([blob], `ArrowChime-${snap.fingerprint}.png`, { type: 'image/png' });
        if (navigator.canShare && shareFile && navigator.canShare({ files: [shareFile] })) {
          try {
            await navigator.share({ title: titleText, text: shareText, files: [shareFile] });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        if (victoryData || isHelp || towerPayload || goData) {
          const dlUrl = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = dlUrl;
          a.download = `ArrowChime-${snap.fingerprint}.png`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(dlUrl), 3000);
        }
      }
    } catch {}

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareText)
        .then(() =>
          this.showToast(
            isHelp
              ? `🆘 已保存求援图并复制群考链接（#${snap.fingerprint}）！`
              : victoryData || towerPayload || goData
                ? `🖼️ 已保存真实箭阵战绩图并复制同题链接（#${snap.fingerprint}）！`
                : `📤 已复制同题 PK 链接（好友点开直达本关）！`
          )
        )
        .catch(() => this.showToast(`编号 ${snap.fingerprint} · ${spec?.name || ''}`));
    } else {
      this.showToast(`本关编号 ${snap.fingerprint} · ${spec?.name || ''}`);
    }
  }

  loop(ts) {
    this._rafId = 0;
    if (!this.shouldRunLoop()) return;

    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.engine.step(dt, ts / 1000);

    if (this.engine.mode === 'concert' && this.engine.state.status === 'playing' && !this.engine.paused) {
      const p = this.engine.state.beatPhase || 0;
      const pulse = Math.max(0, 1 - p * 3.0);
      this.dom.beatDot.style.transform = `scale(${(0.85 + pulse * 0.55).toFixed(2)})`;
      this.dom.beatDot.style.opacity = String((0.45 + pulse * 0.55).toFixed(2));
    }

    if (this.engine.mode === 'rush' && this.engine.state.status === 'playing') {
      const txt = `${Math.max(0, this.engine.rushTimeLeft).toFixed(1)}秒`;
      if (txt !== this._lastRushText) {
        this._lastRushText = txt;
        this.dom.rushTimer.textContent = txt;
        this.dom.rushTimer.classList.toggle('urgent', this.engine.rushTimeLeft <= 12);
      }
    }

    if (this.engine.mode === 'tower' && (this.engine.state.eagleEyeRemainingSec || 0) > 0) {
      const secTxt = String(Math.ceil(this.engine.state.eagleEyeRemainingSec));
      if (secTxt !== this._lastEagleText) {
        this._lastEagleText = secTxt;
        this.renderHud(this.engine.getHudSnapshot());
      }
    }

    if (this.shouldRunLoop()) {
      this._rafId = requestAnimationFrame((nextTs) => this.loop(nextTs));
    }
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      if (!this._inHome) this.attachAndResizeCanvas();
    });
    const onFirstTouch = () => {
      this.audio.unlockIOS();
      this.audio.resumeIfNeeded();
      if (this.audio.ctx && this.audio.ctx.state === 'running') {
        window.removeEventListener('touchstart', onFirstTouch);
      } else if (this.audio.ctx && typeof this.audio.ctx.resume === 'function') {
        this.audio.ctx
          .resume()
          .then(() => {
            if (this.audio.ctx && this.audio.ctx.state === 'running') {
              window.removeEventListener('touchstart', onFirstTouch);
            }
          })
          .catch(() => {});
      }
    };
    window.addEventListener('touchstart', onFirstTouch, { passive: true });
    window.addEventListener('pageshow', () => {
      this.audio.resumeIfNeeded();
      this.syncPauseState();
    });
    window.addEventListener('focus', () => {
      this.audio.resumeIfNeeded();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        this.audio.resumeIfNeeded();
      } else {
        this.audio.stopRecital();
        this.audio.stopAmbient();
        this.stopCanvasRecording();
      }
      this.syncPauseState();
    });

    // 首页按钮
    this.dom.btnHomeContinue.addEventListener('click', () => {
      this.audio.ensureContext();
      this.enterGameView();
      this.engine.startLevel('journey', this.engine.getJourneyCleared());
    });
    this.dom.btnHomeCheckin.addEventListener('click', () => {
      if (this.engine.canClaimDailyCheckin()) {
        this.engine.claimDailyCheckin();
        this.renderHomeScreen();
      } else {
        this.openStatsModal('quests');
      }
    });
    this.dom.btnHomeSettings.addEventListener('click', () => this.openSettingsModal());
    this.dom.btnHomeDaily.addEventListener('click', () => {
      if (!this.engine.getUnlockState().modes.daily) {
        this.showToast(`🔒 每日挑战：${journeyReqText('daily')}（也可在设置中一键全开）`);
        return;
      }
      this.audio.ensureContext();
      this.enterGameView();
      this.engine.startLevel('daily', 0);
    });
    this.dom.btnHomeTower.addEventListener('click', () => {
      const unlocks = this.engine.getUnlockState();
      if (!unlocks.modes.tower) {
        this.showToast(`🔒 清音试炼塔：${journeyReqText('tower')}（也可在设置中一键全开）`);
        return;
      }
      this.audio.ensureContext();
      this.enterGameView();
      const hasActive = Boolean(this.engine.getTowerState().activeRun);
      this.engine.startTowerRun({ resume: hasActive });
    });
    this.dom.btnHomeAlbum.addEventListener('click', () => this.openMusicModal('songs'));
    this.dom.btnHomeGoals.addEventListener('click', () => this.openStatsModal('quests'));
    this.dom.btnHomeLevels.addEventListener('click', () => this.openLevelsModal());
    this.dom.btnStartSeasonMatch.addEventListener('click', () => {
      const tk = this.engine.getDailyTicketsState();
      if (tk.remaining <= 0) {
        this.openTicketRefillModal({ mode: 'season' });
        return;
      }
      this.audio.ensureContext();
      this.hideAllModals();
      this.enterGameView();
      this.engine.startSeasonMatch();
    });
    this.dom.btnOpenTicketRefill.addEventListener('click', () => {
      this.openTicketRefillModal({ mode: 'season' });
    });
    this.dom.btnTicketRefillPrimary.addEventListener('click', () => {
      const bridge = getExternalAdBridge();
      if (bridge && hasWebRewardedAd()) {
        Promise.resolve(bridge.showRewardedVideo('refill_tickets')).then((r) => {
          if (r && r.rewarded) {
            const res = this.engine.grantTicketRefill({ source: r.source || 'ad' });
            if (res.ok) this._lastTicketRefill = res;
            this.renderTicketRefillModal();
          } else {
            this.showToast('完整观看视频后即可获赠 +2 次机会与奇遇锦囊');
          }
        });
      } else {
        const res = this.engine.grantTicketRefill({ source: 'coins' });
        if (res.ok) this._lastTicketRefill = res;
        this.renderTicketRefillModal();
      }
    });
    this.dom.btnTicketRefillGoPlay.addEventListener('click', () => {
      const target = this._ticketRefillMode || 'season';
      this.audio.ensureContext();
      this.hideAllModals();
      this.enterGameView();
      if (target === 'tower') this.engine.startTowerRun({ resume: false });
      else if (target === 'rush') this.engine.startLevel('rush', 0);
      else this.engine.startSeasonMatch();
    });
    this.dom.btnSeasonDoubleReward.addEventListener('click', () => {
      const payload = this._lastSeasonResultPayload;
      const bridge = getExternalAdBridge();
      if (!payload || !bridge || !hasWebRewardedAd()) return;
      Promise.resolve(bridge.showRewardedVideo('season_double_reward')).then((r) => {
        if (r && r.rewarded) {
          const res = this.engine.claimDoubleSeasonReward({ source: r.source || 'ad' });
          if (res.ok) {
            payload._doubleClaimed = true;
            payload.canDoubleReward = false;
            payload.coinsEarned = (payload.coinsEarned || 0) + res.extraCoins;
            payload.braveryDelta = (payload.braveryDelta || 0) + res.extraBravery;
            payload.braveryAfter = res.braveryAfter;
            payload.braveryCap = res.braveryCap;
            payload.nextRank = res.nextRank;
            if (res.bonusStarTriggered) {
              payload.starDelta = (payload.starDelta || 0) + 1;
              payload.braveryBonusStar = true;
            }
            this._renderSeasonResultModal();
          }
        }
      });
    });
    this.dom.btnSeasonEmergencyShield.addEventListener('click', () => {
      const payload = this._lastSeasonResultPayload;
      if (!payload) return;
      const apply = (source) => {
        const res = this.engine.redeemSeasonEmergencyShield({ source });
        if (res.ok) {
          payload._shieldRedeemed = true;
          payload.canEmergencyShield = false;
          payload.nextRank = res.nextRank;
          payload.starDelta = 0;
          payload.shieldCardUsed = true;
          payload.promoEvent = res.restoredPromo ? 'protected' : '';
          this._renderSeasonResultModal();
        }
      };
      const bridge = getExternalAdBridge();
      if (bridge && hasWebRewardedAd()) {
        Promise.resolve(bridge.showRewardedVideo('season_emergency_shield')).then((r) => {
          if (r && r.rewarded) apply(r.source || 'ad');
        });
      } else {
        apply('coins');
      }
    });
    this.dom.btnAckSeasonSettlement.addEventListener('click', () => {
      this.engine.acknowledgeSeasonSettlement();
      this.renderSeasonModal();
      this.renderHomeScreen(this.engine.getHudSnapshot());
    });
    this.dom.btnSeasonNextMatch.addEventListener('click', () => {
      const tk = this.engine.getDailyTicketsState();
      if (tk.remaining <= 0) {
        this.openTicketRefillModal({ mode: 'season' });
        return;
      }
      this.audio.ensureContext();
      this.hideAllModals();
      this.enterGameView();
      this.engine.startSeasonMatch();
    });
    this.dom.btnSeasonBackHub.addEventListener('click', () => {
      this.hideAllModals();
      this.showHomeScreen();
      this.openSeasonModal();
    });
    this.dom.btnBackHome.addEventListener('click', () => {
      this.engine.abandonCurrentLevel('return_home');
      this.showHomeScreen();
      const preview = this.engine.getTomorrowPreview();
      if (preview && preview.shouldShowOnHome) {
        this.engine.markTomorrowPreviewSeen();
        this.openTomorrowPreviewModal(preview);
      }
    });

    this.dom.modePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-pill');
      if (!btn) return;
      const targetMode = btn.dataset.mode;
      const unlocks = this.engine.getUnlockState();
      if (!unlocks.modes[targetMode]) {
        this.showToast(`🔒 ${journeyReqText(targetMode)}（或在设置中一键全开）`);
        return;
      }
      if (targetMode === 'classic') {
        // 「蓝箭」页签 = 回到主线闯关之路
        this.audio.ensureContext();
        this.hideAllModals();
        this.engine.startLevel('journey', this.engine.getJourneyCleared());
        return;
      }
      this.audio.ensureContext();
      this.hideAllModals();
      if (targetMode === 'tower') {
        const hasActive = Boolean(this.engine.getTowerState().activeRun);
        this.engine.startTowerRun({ resume: hasActive });
        return;
      }
      if (targetMode === 'season') {
        this.openSeasonModal();
        return;
      }
      const resumeIdx = targetMode === 'daily' || targetMode === 'weekly' || targetMode === 'rush' || targetMode === 'zen' || targetMode === 'endgame' ? 0 : this.engine.getSavedLevelIdx(targetMode);
      this.engine.startLevel(targetMode, resumeIdx);
    });

    this.dom.btnMusic.addEventListener('click', () => this.openMusicModal('songs'));
    this.dom.musicChip.addEventListener('click', () => this.openMusicModal('songs'));
    this.dom.tabSongs.addEventListener('click', () => this.setMusicTab('songs'));
    this.dom.tabTimbres.addEventListener('click', () => this.setMusicTab('timbres'));
    this.dom.tabCompanion.addEventListener('click', () => this.setMusicTab('companion'));
    this.dom.tabPavilion.addEventListener('click', () => this.setMusicTab('pavilion'));
    this.dom.hudCompanionPill.addEventListener('click', () => {
      if (this.engine.mode === 'season' || this.engine.mode === 'rush') {
        const pet = this.engine.getCompanionState().active;
        this.showToast(`${pet.icon} ${pet.name}(Lv.${pet.stage.level})：${pet.perkDesc}`, 2400);
      } else {
        this.openMusicModal('companion');
      }
    });

    this.dom.tabStatsQuests.addEventListener('click', () => this.setStatsTab('quests'));
    this.dom.tabStatsCalendar.addEventListener('click', () => this.setStatsTab('calendar'));
    this.dom.tabStatsCodex.addEventListener('click', () => this.setStatsTab('codex'));
    this.dom.tabStatsCareer.addEventListener('click', () => this.setStatsTab('career'));

    this.dom.btnChordBurst.addEventListener('click', () => {
      this.audio.ensureContext();
      this.engine.triggerChordBurst();
    });
    this.dom.btnRecenter.addEventListener('click', () => this.engine.resetCamera());
    this.dom.btnLevels.addEventListener('click', () => this.openLevelsModal());
    this.dom.btnStats.addEventListener('click', () => this.openStatsModal('quests'));
    this.dom.btnTheme.addEventListener('click', () => this.openSettingsModal());
    this.dom.btnMute.addEventListener('click', () => {
      const willUnmute = Boolean(this.engine.save.muted);
      if (willUnmute) {
        this.audio.unlockIOS();
        this.audio.resumeIfNeeded();
      }
      const muted = this.engine.toggleMute();
      if (!muted) {
        this.audio.unlockIOS();
        this.audio.resumeIfNeeded();
        if (this.audio.ctx && this.audio.ctx.state !== 'running' && typeof this.audio.ctx.resume === 'function') {
          this.audio.ctx
            .resume()
            .then(() => {
              if (!this.engine.save.muted && !this._inHome && !this.isAnyModalOpen()) {
                this.engine._syncAmbientAudio();
              }
            })
            .catch(() => {});
        } else if (!this._inHome && !this.isAnyModalOpen()) {
          this.engine._syncAmbientAudio();
        }
      }
    });
    this.dom.btnHelp.addEventListener('click', () => {
      this.dom.helpModal.classList.remove('hidden');
      this.syncPauseState();
    });
    this.dom.btnRecord.addEventListener('click', () => this.toggleCanvasRecording());
    this.dom.btnShare.addEventListener('click', () => {
      const relay = this.engine.state.relay;
      if (relay) {
        if (relay.role === 'active' && relay.turnMoves > 0) {
          this.showToast('👥 先点「交棒」结束本棒，再把链接发到群里接力', 2200);
          return;
        }
        this._lastRelayPayload = null;
        this.shareRelayLink();
        return;
      }
      this.shareCurrentLevel();
    });

    this.dom.btnClaimCheckin.addEventListener('click', () => {
      if (this.engine.claimDailyCheckin().ok) {
        this.openStatsModal('quests');
      }
    });
    this.dom.btnClaimQuestBonus.addEventListener('click', () => {
      if (this.engine.claimDailyQuestBonus().ok) {
        this.openStatsModal('quests');
      }
    });
    this.dom.btnRepairStreak.addEventListener('click', () => {
      if (this.engine.repairDailyStreak(true).ok) {
        this.openStatsModal('calendar');
      }
    });

    // 试炼塔祝福三选一弹窗按钮
    this.dom.btnTowerReroll.addEventListener('click', () => {
      const res = this.engine.rerollTowerBlessings();
      if (res.ok && this._lastTowerPayload) {
        this._lastTowerPayload.choices = res.choices;
        this._lastTowerPayload.rerollsLeft = res.rerollsLeft;
        this._renderTowerChoiceCards(res.choices);
        const cost = this._lastTowerPayload.rerollCost ?? TOWER_REROLL_COST;
        this.dom.btnTowerReroll.disabled = res.rerollsLeft <= 0;
        this.dom.btnTowerReroll.textContent =
          res.rerollsLeft > 0 ? `🎲 换一批 (${cost}🎵 · 剩${res.rerollsLeft}次)` : '🎲 本轮重掷已用完';
      }
    });
    this.dom.btnTowerMidShare.addEventListener('click', () => {
      this.shareCurrentLevel(null, { towerPayload: this._lastTowerPayload });
    });

    // 设置弹窗控件绑定
    this.dom.settingVolume.addEventListener('input', () => {
      const pct = parseInt(this.dom.settingVolume.value, 10) || 0;
      this.dom.settingVolumeVal.textContent = `${pct}%`;
      this.engine.setVolume(pct / 100);
    });
    this.dom.settingAmbient.addEventListener('change', () => {
      this.engine.setAmbientEnabled(this.dom.settingAmbient.checked);
    });
    this.dom.settingHaptic.addEventListener('change', () => {
      this.engine.setHapticEnabled(this.dom.settingHaptic.checked);
    });
    this.dom.settingStrum.addEventListener('change', () => {
      this.engine.setStrumEnabled(this.dom.settingStrum.checked);
    });
    this.dom.settingReduceMotion.addEventListener('change', () => {
      this.engine.setReduceMotion(this.dom.settingReduceMotion.checked);
    });
    this.dom.settingColorblind.addEventListener('change', () => {
      this.engine.setColorblindMode(this.dom.settingColorblind.checked);
      this.showToast(this.dom.settingColorblind.checked ? '👁️ 色弱友好几何纹理已开启' : '👁️ 已关闭色弱纹理模式');
    });
    this.dom.settingUnlockAll.addEventListener('change', () => {
      this.engine.setUnlockAllModes(this.dom.settingUnlockAll.checked);
      this.renderHomeScreen();
    });
    this.dom.btnExportSave.addEventListener('click', async () => {
      const code = this.engine.exportSaveJson();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(code);
          this.showToast('💾 存档码已复制到剪贴板，可粘贴保存备份！');
          return;
        } catch {}
      }
      await this.openPromptDialog({
        title: '导出存档码',
        message: '请长按或全选复制下方存档码妥善保存：',
        defaultValue: code,
        readOnly: true,
        confirmText: '完成',
      });
    });
    this.dom.btnImportSave.addEventListener('click', async () => {
      const pasted = await this.openPromptDialog({
        title: '导入存档',
        message: '请粘贴之前导出的箭弦清音存档 JSON：',
        placeholder: '粘贴存档 JSON 内容...',
        confirmText: '恢复存档',
      });
      if (!pasted) return;
      if (this.engine.importSaveJson(pasted)) {
        this.hideAllModals();
        this.showToast('✅ 存档已成功恢复！');
      } else {
        this.showToast('⚠️ 存档格式无效，未改动当前进度');
      }
    });
    this.dom.btnResetSave.addEventListener('click', async () => {
      const ok = await this.openConfirmDialog({
        title: '重置全部存档',
        message: '确定清空全部闯关进度、成就与音符币并从第 1 关重新开始吗？',
        confirmText: '确认重置',
        danger: true,
      });
      if (!ok) return;
      this.hideAllModals();
      this.engine.resetSave();
      this.showHomeScreen();
      this.showToast('🔄 存档已重置，重新开启音律之旅！');
    });
    this.dom.btnOpenPrivacy.addEventListener('click', () => {
      this.dom.settingsModal.classList.add('hidden');
      this.openPrivacyModal(false);
    });
    this.dom.btnMechIntroOk.addEventListener('click', () => {
      this.dom.mechanicIntroModal.classList.add('hidden');
      this.engine.acknowledgeMechanicIntro();
      this.syncPauseState();
    });
    this.dom.btnEchoReplay.addEventListener('click', () => {
      this.audio.ensureContext();
      this.engine.replayEchoPhrase();
    });
    this.dom.btnRelayPass.addEventListener('click', () => this.engine.endRelayTurn());
    this.dom.btnRelayShare.addEventListener('click', () => this.shareRelayLink());
    this.dom.btnRelayNew.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.startRelay({ force: true });
    });
    this.dom.btnRelayHome.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.startLevel('journey', this.engine.getJourneyCleared());
    });
    this.dom.btnTomorrowPreviewSong.addEventListener('click', () => {
      const ns = this._tomorrowPreviewData?.nextSong;
      if (ns) {
        this.audio.ensureContext();
        this.audio.playSongPreview(ns, { full: true });
        this.showToast(`🎧 正在试听《${ns.name}》`, 2400);
      }
    });
    this.dom.btnTomorrowPreviewClose.addEventListener('click', () => {
      this.audio.stopRecital();
      this.dom.tomorrowPreviewModal.classList.add('hidden');
      this.syncPauseState();
    });
    this.dom.victoryUnlockCard.addEventListener('click', () => {
      if (this._victoryUnlockId) this.launchModeById(this._victoryUnlockId);
    });
    this.dom.victoryNewSongBanner.addEventListener('click', () => {
      if (this._newlyUnlockedSong) {
        this._clearNewSongPreviewTimer();
        this.audio.ensureContext();
        this.audio.playSongPreview(this._newlyUnlockedSong, { full: true });
        this.showToast(`🎧 正在试听新解锁曲目《${this._newlyUnlockedSong.name}》`, 2400);
      }
    });
    this.dom.btnPrivacyAgree.addEventListener('click', () => {
      try {
        localStorage.setItem(PRIVACY_ACCEPTED_KEY, '1');
      } catch {}
      this.dom.privacyModal.classList.add('hidden');
      this.syncPauseState();
    });
    this.dom.btnPrivacyDecline.addEventListener('click', () => {
      this.showToast('需同意隐私政策后方可继续使用本应用', 2600);
    });

    this.dom.tabCampaign.addEventListener('click', () => {
      this._levelsForceCampaign = true;
      this.openLevelsModal();
    });
    this.dom.tabCustom.addEventListener('click', () => this.setLevelsTab('custom'));
    this.dom.tabJourney.addEventListener('click', () => {
      this._journeyRoundView = null;
      this.setLevelsTab('journey');
    });
    this.dom.btnJourneyPrevRound.addEventListener('click', () => this.renderJourneyRound((this._journeyRoundView || 0) - 1));
    this.dom.btnJourneyNextRound.addEventListener('click', () => this.renderJourneyRound((this._journeyRoundView || 0) + 1));

    this.dom.customDiff.addEventListener('input', () => {
      this.dom.customDiffVal.textContent = Number(this.dom.customDiff.value).toFixed(1);
    });
    this.dom.btnRandomSeed.addEventListener('click', () => {
      this.dom.customSeed.value = String(Math.floor(1000 + Math.random() * 98999));
    });
    this.dom.btnSendMusicalGift.addEventListener('click', () => {
      const giftSongId = this.dom.customGiftSong.value || SONGS[0].id;
      const giftMsgId = parseInt(this.dom.customGiftMsg.value, 10) || 0;
      const giftSpec = {
        shapeId: this._selectedCustomShape,
        difficulty: Math.min(4.5, parseFloat(this.dom.customDiff.value) || 3.0),
        objective: this.dom.customObj.value,
        twistPreset: this.dom.customTwist.value,
        seed: parseInt(this.dom.customSeed.value, 10) || 2026,
        giftSongId,
        giftMsgId,
      };
      this.hideAllModals();
      this.enterGameView();
      this.engine.startLevel('custom', giftSpec);
      this.shareCurrentLevel(null, { customSpec: giftSpec, isMusicalGift: true });
    });
    this.dom.btnStartCustom.addEventListener('click', () => {
      const opts = {
        shapeId: this._selectedCustomShape,
        difficulty: parseFloat(this.dom.customDiff.value) || 4.0,
        objective: this.dom.customObj.value,
        twistPreset: this.dom.customTwist.value,
        seed: parseInt(this.dom.customSeed.value, 10) || 2026,
      };
      this.hideAllModals();
      this.enterGameView();
      this.engine.startLevel('custom', opts);
    });

    // 选关直达
    const handleJump = () => {
      const val = parseInt(this.dom.jumpLevelInput.value, 10);
      if (!Number.isFinite(val) || val < 1) {
        this.showToast('请输入大于等于 1 的有效关号！');
        return;
      }
      const targetMode = ['classic', 'clear_all', 'twist', 'concert', 'echo'].includes(this.engine.mode)
        ? this.engine.mode
        : 'classic';
      const targetIdx = Math.min(9999, val) - 1;
      if (!this.engine.isLevelUnlocked(targetMode, targetIdx)) {
        const maxNum = this.engine.getMaxUnlockedIdx(targetMode) + 1;
        this.showToast(`🔒 第 ${val} 关尚未解锁，请先通关第 ${maxNum} 关！`);
        return;
      }
      this.hideAllModals();
      this.enterGameView();
      this.engine.startLevel(targetMode, targetIdx);
    };
    this.dom.btnJumpLevel.addEventListener('click', handleJump);
    this.dom.jumpLevelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJump();
    });

    // 工具栏（已挂载外部激励广告桥时优先看视频免费补给，未接广告时走音符币兑换）
    this.dom.btnHint.addEventListener('click', async () => {
      const res = this.engine.triggerHint();
      if (res && res.needRefill) {
        const bridge = getExternalAdBridge();
        if (bridge && bridge.hasRewardedAd()) {
          const adRes = await bridge.showRewardedVideo('refill_hints');
          if (adRes && adRes.rewarded) {
            this.engine.grantExtraHints(3, { source: adRes.fallback ? 'fallback' : 'ad' });
            this.engine.triggerHint();
            return;
          }
          if (adRes && adRes.reason !== 'busy') {
            this.showToast('完整观看视频即可免费补充 +3 次提示');
          }
          return;
        }
        const ok = await this.openConfirmDialog({
          title: '兑换智能提示',
          message: `今日免费提示已用完，是否花费 ${HINT_PACK_COST} 🎵 音符币兑换 +3 次智能提示？`,
          confirmText: `花费 ${HINT_PACK_COST}🎵 兑换`,
        });
        if (ok && this.engine.buyHintsWithCoins(3)) {
          this.engine.triggerHint();
        }
      }
    });
    this.dom.btnSightlines.addEventListener('click', () => this.engine.toggleSightlines());
    this.dom.btnReverse.addEventListener('click', async () => {
      if (this.engine.state.reverseCharges <= 0 && this.engine.state.toolMode !== 'reverse') {
        if (this.engine.mode === 'season' || this.engine.mode === 'endgame') {
          this.engine.toggleReverseMode();
          return;
        }
        const bridge = getExternalAdBridge();
        if (bridge && bridge.hasRewardedAd()) {
          const adRes = await bridge.showRewardedVideo('refill_reverse');
          if (adRes && adRes.rewarded) {
            this.engine.grantExtraReverse(1, { source: adRes.fallback ? 'fallback' : 'ad' });
            this.engine.toggleReverseMode();
            return;
          }
          if (adRes && adRes.reason !== 'busy') {
            this.showToast('完整观看视频即可免费补充 +1 次反转');
          }
          return;
        }
        const ok = await this.openConfirmDialog({
          title: '补充安全反转',
          message: `本关安全反转已用完，是否花费 ${REVERSE_PACK_COST} 🎵 音符币补充 +1 次安全反转？`,
          confirmText: `花费 ${REVERSE_PACK_COST}🎵 补充`,
        });
        if (ok && this.engine.buyReverseWithCoins(1)) {
          this.engine.toggleReverseMode();
        }
        return;
      }
      this.engine.toggleReverseMode();
    });
    this.dom.btnUndo.addEventListener('click', async () => {
      if (this.engine.state.undoCharges <= 0 && this.engine.state.undoStack.length > 0) {
        if (this.engine.mode === 'season') {
          this.engine.undo();
          return;
        }
        const bridge = getExternalAdBridge();
        if (bridge && bridge.hasRewardedAd()) {
          const adRes = await bridge.showRewardedVideo('refill_undo');
          if (adRes && adRes.rewarded) {
            this.engine.grantExtraUndo(1, { source: adRes.fallback ? 'fallback' : 'ad' });
            this.engine.undo();
            return;
          }
          if (adRes && adRes.reason !== 'busy') {
            this.showToast('完整观看视频即可免费补充 +1 次撤回');
          }
          return;
        }
        const ok = await this.openConfirmDialog({
          title: '补充战术撤回',
          message: `本关战术撤回已用完，是否花费 ${UNDO_PACK_COST} 🎵 音符币补充 +1 次撤回？`,
          confirmText: `花费 ${UNDO_PACK_COST}🎵 补充`,
        });
        if (ok && this.engine.buyUndoWithCoins(1)) {
          this.engine.undo();
        }
        return;
      }
      this.engine.undo();
    });
    this.dom.btnZoom.addEventListener('click', () => this.engine.cycleZoom());
    this.dom.btnRestart.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.restartCurrentLevel('restart');
    });

    // 底栏上下关
    this.dom.btnPrevLevel.addEventListener('click', () => {
      const j = this.engine.state.journey;
      if (j) {
        if (j.stepIdx > 0) this.engine.startLevel('journey', j.stepIdx - 1);
        return;
      }
      if (this.engine.levelIdx > 0) this.engine.startLevel(this.engine.mode, this.engine.levelIdx - 1);
    });
    this.dom.btnNextLevelQuick.addEventListener('click', () => {
      const j = this.engine.state.journey;
      if (this.engine.state.isShareChallenge || this.engine.state.relay) {
        this.hideAllModals();
        this.engine.startLevel('journey', this.engine.getJourneyCleared());
      } else if (j) {
        if (j.stepIdx < this.engine.getJourneyCleared()) {
          this.engine.startLevel('journey', j.stepIdx + 1);
        } else {
          this.showToast('🔒 先通关本关，闯关之路的下一关才会开放');
        }
      } else if (getCampaignLength(this.engine.mode) > 0) {
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
      } else if (this.engine.mode === 'zen') {
        this.engine.startLevel('zen', (this.engine.zenStage || 0) + 1);
      } else if (this.engine.mode === 'tower') {
        this.engine.startTowerRun({ resume: false });
      } else if (this.engine.mode === 'custom') {
        const nextSeed = Math.floor(1000 + Math.random() * 98999);
        this.engine.startLevel('custom', { ...(this.engine.customSpec || {}), seed: nextSeed });
      } else {
        this.engine.startLevel(this.engine.mode, 0);
      }
    });

    // 胜利弹窗交互
    this.dom.btnDoubleCoins.addEventListener('click', async () => {
      const bridge = getExternalAdBridge();
      if (!bridge || !bridge.hasRewardedAd()) return;
      this.dom.btnDoubleCoins.disabled = true;
      const res = await bridge.showRewardedVideo('double_victory');
      if (res && res.rewarded) {
        const added = this.engine.claimDoubleVictoryCoins({ source: res.fallback ? 'fallback' : 'ad' });
        if (added > 0) {
          this.dom.btnDoubleCoins.textContent = '✓ 已双倍领取';
          this.dom.victoryCoinText.textContent = `+${added * 2} 🎵 音符币`;
          return;
        }
      }
      this.dom.btnDoubleCoins.disabled = false;
    });

    this.dom.victoryGoalTeaser.addEventListener('click', () => {
      const kind = this._currentGoalTeaser?.kind;
      if (kind === 'daily_quest' || kind === 'daily_quest_bonus') {
        this.hideAllModals();
        this.openStatsModal('quests');
      } else if (kind === 'newcomer_goal') {
        this.hideAllModals();
        this.openStatsModal('career');
      } else if (kind === 'song_unlock') {
        this.hideAllModals();
        this.openMusicModal('songs');
      } else if (kind === 'pavilion') {
        this.hideAllModals();
        this.openMusicModal('pavilion');
      } else if (kind === 'companion') {
        this.hideAllModals();
        this.openMusicModal('companion');
      } else if (kind === 'cosmetic') {
        this.hideAllModals();
        this.openSettingsModal();
      }
    });

    this.dom.btnCycleVictoryTag.addEventListener('click', () => {
      const cur =
        this._selectedTagIdx != null ? this._selectedTagIdx : pickDefaultChallengeTagId(this._lastVictoryData);
      this._selectedTagIdx = (cur + 1) % SAFE_CHALLENGE_TAGS.length;
      this._updateVictoryTagUi();
    });

    this.dom.btnVictoryNext.addEventListener('click', () => {
      this.hideAllModals();
      const target = this.engine.resolveNextLevelTarget();
      this.engine.startLevel(target.mode, target.arg, target.options);
    });

    this.dom.btnPlayRecital.addEventListener('click', () => {
      if (!this._lastVictoryRecital) return;
      this._clearNewSongPreviewTimer();
      this.audio.ensureContext();
      this.dom.btnPlayRecital.innerHTML = '🎵<span>演奏中</span>';
      this.audio.playRecital(
        this._lastVictoryRecital,
        (cur, total) => {
          this.dom.btnPlayRecital.innerHTML = `🎵<span>${cur}/${total}</span>`;
        },
        () => {
          this.dom.btnPlayRecital.innerHTML = '🎧<span>再听</span>';
        }
      );
    });

    this.dom.btnVictoryGiftCard.addEventListener('click', () => {
      const gift = this.engine.buildRecitalGiftSpec(this._lastVictoryData);
      this.shareCurrentLevel(this._lastVictoryData, { customSpec: gift.customSpec, isMusicalGift: true });
      this.showToast(`🎁 已封装《${gift.songName}》演奏箭阵贺卡！`, 2200);
    });

    this.dom.btnVictoryShare.addEventListener('click', () => {
      if (this._lastVictoryData?.isMusicalGift) {
        this.hideAllModals();
        this.openLevelsModal();
        this.setLevelsTab('custom');
        return;
      }
      this.shareCurrentLevel(this._lastVictoryData);
    });
    this.dom.btnExportVideo.addEventListener('click', () => this.exportRecordedVideo());

    this.dom.btnCopyDailyReport.addEventListener('click', async () => {
      const report = buildDailyEmojiReport(this._lastVictoryData || {});
      if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
          await navigator.clipboard.writeText(report);
          this.showToast('📋 已复制每日无剧透战报，快去群里接龙！', 2400);
          return;
        } catch {}
      }
      await this.openPromptDialog({
        title: '每日无剧透战报',
        message: '长按或全选复制下方每日战报发到群里接龙：',
        defaultValue: report,
        readOnly: true,
        confirmText: '完成',
      });
    });

    this.dom.btnKeepClearing.addEventListener('click', () => {
      this._clearNewSongPreviewTimer();
      this.audio.stopRecital();
      this.dom.victoryModal.classList.add('hidden');
      this.syncPauseState();
      this.engine.continueBonusClearing();
    });

    this.dom.btnVictoryReplay.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.restartCurrentLevel('replay');
    });

    // 失败弹窗按钮
    this.dom.btnRevive.addEventListener('click', async () => {
      const bridge = getExternalAdBridge();
      if (this._lastGameOverData && this._lastGameOverData.mode === 'endgame') {
        if (bridge && bridge.hasRewardedAd()) {
          const res = await bridge.showRewardedVideo('endgame_hint_retry');
          if (res && res.rewarded) {
            this.dom.gameOverModal.classList.add('hidden');
            this.syncPauseState();
            this.engine.retryEndgameWithOpeningHint({ source: res.fallback ? 'fallback' : 'ad' });
          } else {
            this.showToast('完整观看广告后即可点亮残局首步思路');
          }
          return;
        }
        if (this.engine.retryEndgameWithOpeningHint({ source: 'coins' })) {
          this.dom.gameOverModal.classList.add('hidden');
          this.syncPauseState();
        }
        return;
      }
      if (bridge && bridge.hasRewardedAd()) {
        const res = await bridge.showRewardedVideo('revive');
        if (res && res.rewarded) {
          this.dom.gameOverModal.classList.add('hidden');
          this.syncPauseState();
          this.engine.revive({ source: res.fallback ? 'fallback' : 'ad' });
        } else {
          this.showToast('完整观看广告后即可续命复活');
        }
        return;
      }
      if (this.engine.reviveWithCoins()) {
        this.dom.gameOverModal.classList.add('hidden');
        this.syncPauseState();
      }
    });

    this.dom.btnRetry.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.restartCurrentLevel('retry');
    });

    this.dom.btnTowerOverShare.addEventListener('click', () => {
      this.shareCurrentLevel(null, { gameOverData: this._lastGameOverData });
    });

    this.dom.btnGameOverHelp.addEventListener('click', () => {
      this.shareCurrentLevel(null, { isHelpRequest: true, gameOverData: this._lastGameOverData });
    });

    // 应用内通用确认 / 输入对话框按钮绑定
    this.dom.btnAppDialogClose.addEventListener('click', () => this._resolveAppDialog(null));
    this.dom.btnAppDialogCancel.addEventListener('click', () => this._resolveAppDialog(null));
    this.dom.btnAppDialogConfirm.addEventListener('click', () => {
      if (this._appDialogMode === 'prompt') {
        this._resolveAppDialog(this.dom.appDialogInput.value);
      } else {
        this._resolveAppDialog(true);
      }
    });
    this.dom.appDialogModal.addEventListener('click', (e) => {
      if (e.target === this.dom.appDialogModal) {
        this._resolveAppDialog(null);
      }
    });
    this.dom.appDialogInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        this._resolveAppDialog(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        this.dom.btnAppDialogConfirm.click();
      }
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.close);
        if (el === this.dom.musicModal || el === this.dom.tomorrowPreviewModal) {
          this.audio.stopRecital();
        }
        if (el) el.classList.add('hidden');
        this.syncPauseState();
      });
    });
    [this.dom.levelsModal, this.dom.helpModal, this.dom.musicModal, this.dom.statsModal, this.dom.settingsModal].forEach(
      (bg) => {
        bg.addEventListener('click', (e) => {
          if (e.target === bg) {
            if (bg === this.dom.musicModal) this.audio.stopRecital();
            bg.classList.add('hidden');
            this.syncPauseState();
          }
        });
      }
    );

    // 触控与鼠标交互：点击 + 方向拨弦扫箭 + 缩放后拖拽平移 + 双击空白居中 + 双指捏合重锚防跳变
    const canvas = this.dom.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensureContext();
      this.audio.resumeIfNeeded();
      if (!this._inHome && !this.isAnyModalOpen()) this.engine._syncAmbientAudio();
      canvas.setPointerCapture(e.pointerId);
      this.pointer.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointer.touches.size === 2) {
        const pts = Array.from(this.pointer.touches.values());
        this.pointer.pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pointer.pinchZoom = this.engine.renderer.zoom;
        this.pointer.dragging = true;
        this.pointer.strumming = false;
        this.pointer.movedBeyondTap = true;
        return;
      }

      const rect = canvas.getBoundingClientRect();
      this.pointer.down = true;
      this.pointer.dragging = false;
      this.pointer.strumming = false;
      this.pointer.movedBeyondTap = false;
      this.pointer.startX = e.clientX;
      this.pointer.startY = e.clientY;
      this.pointer.panStartX = this.engine.renderer.panX;
      this.pointer.panStartY = this.engine.renderer.panY;
      this.pointer.previewing = false;
      this.engine.beginStrum(e.clientX - rect.left, e.clientY - rect.top);
      // 👆 长按 420ms 且几乎未移动 → 预览飞行路线（不发射、不扣心）
      clearTimeout(this.pointer.lpTimer);
      const lpX = e.clientX - rect.left;
      const lpY = e.clientY - rect.top;
      this.pointer.lpTimer = setTimeout(() => {
        if (!this.pointer.down || this.pointer.movedBeyondTap || this.pointer.dragging || this.pointer.strumming) return;
        if (this.pointer.touches.size !== 1) return;
        if (this.engine.previewArrowAtLocal(lpX, lpY)) {
          this.pointer.previewing = true;
          this.engine.endStrum();
          this.wakeLoop();
        }
      }, 420);
      this.wakeLoop();
    });

    canvas.addEventListener('pointermove', (e) => {
      if (this.pointer.touches.has(e.pointerId)) {
        this.pointer.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (this.pointer.touches.size === 2) {
        const pts = Array.from(this.pointer.touches.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.pointer.pinchDist > 0) {
          this.engine.setZoom(this.pointer.pinchZoom * (dist / this.pointer.pinchDist));
        }
        return;
      }
      if (this.pointer.down && this.pointer.previewing) {
        // 预览中按住滑动：切换查看手指下的箭，不拨弦不平移
        const rect = canvas.getBoundingClientRect();
        this.engine.previewArrowAtLocal(e.clientX - rect.left, e.clientY - rect.top);
        return;
      }
      if (this.pointer.down) {
        const dx = e.clientX - this.pointer.startX;
        const dy = e.clientY - this.pointer.startY;
        const moveDist = Math.hypot(dx, dy);
        if (moveDist > 12) {
          this.pointer.movedBeyondTap = true;
          clearTimeout(this.pointer.lpTimer);
        }

        if (moveDist > 8 && (this.engine.renderer.zoom > 1.02 || e.buttons === 2 || e.buttons === 4)) {
          this.pointer.dragging = true;
          this.engine.setPan(this.pointer.panStartX + dx, this.pointer.panStartY + dy);
          return;
        }
        if (
          moveDist > 12 &&
          this.engine.renderer.zoom <= 1.02 &&
          this.engine.state.toolMode !== 'reverse' &&
          this.engine.save.settings?.strumEnabled !== false
        ) {
          this.pointer.strumming = true;
          const rect = canvas.getBoundingClientRect();
          this.engine.sweepAtLocal(e.clientX - rect.left, e.clientY - rect.top);
          return;
        }
      }
      const rect = canvas.getBoundingClientRect();
      const over = this.engine.hoverAtLocal(e.clientX - rect.left, e.clientY - rect.top);
      canvas.style.cursor = over ? 'pointer' : this.engine.renderer.zoom > 1.02 ? 'grab' : 'default';
    });

    const onUp = (e) => {
      const wasDrag = this.pointer.dragging;
      const wasStrum = this.pointer.strumming;
      const movedFar = this.pointer.movedBeyondTap;
      const wasPreview = this.pointer.previewing;
      clearTimeout(this.pointer.lpTimer);
      this.pointer.previewing = false;
      this.engine.clearArrowPreview();
      this.pointer.touches.delete(e.pointerId);

      // 双指捏合先松开一指时重锚剩余触点，彻底杜绝棋盘瞬移或误拨弦！
      if (this.pointer.touches.size === 1) {
        const remain = Array.from(this.pointer.touches.values())[0];
        this.pointer.pinchDist = 0;
        this.pointer.startX = remain.x;
        this.pointer.startY = remain.y;
        this.pointer.panStartX = this.engine.renderer.panX;
        this.pointer.panStartY = this.engine.renderer.panY;
        this.pointer.dragging = true;
        this.pointer.strumming = false;
        this.pointer.movedBeyondTap = true;
        this.engine.endStrum();
        return;
      }

      if (this.pointer.touches.size === 0) {
        this.pointer.down = false;
        this.pointer.dragging = false;
        this.pointer.strumming = false;
        this.pointer.movedBeyondTap = false;
        this.pointer.pinchDist = 0;
        this.engine.endStrum();
      }
      if (!wasDrag && !wasStrum && !movedFar && !wasPreview && e.type === 'pointerup') {
        const rect = canvas.getBoundingClientRect();
        const lx = e.clientX - rect.left;
        const ly = e.clientY - rect.top;
        const hit = this.engine.renderer.hitTestLocal(lx, ly, this.engine.state.arrows);
        if (hit) {
          this.engine.handleArrowTap(hit);
          this._lastEmptyTapTs = 0;
        } else if (this.engine.renderer.zoom > 1.02) {
          const now = performance.now();
          if (now - this._lastEmptyTapTs < 340) {
            this.engine.resetCamera();
            this._lastEmptyTapTs = 0;
          } else {
            this._lastEmptyTapTs = now;
          }
        }
      }
    };
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', () => {
      this.engine.state.hoveredId = null;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        this.engine.setZoom(this.engine.renderer.zoom * (e.deltaY < 0 ? 1.12 : 0.89));
      },
      { passive: false }
    );

    window.addEventListener('keydown', (e) => {
      if (this._inHome) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();

      if (this.isAnyModalOpen()) {
        if (this._isOpen(this.dom.appDialogModal)) {
          if (k === 'escape') {
            e.preventDefault();
            this._resolveAppDialog(null);
          } else if (k === 'enter' && this._appDialogMode !== 'prompt') {
            e.preventDefault();
            this.dom.btnAppDialogConfirm.click();
          }
          return;
        }
        if (k === 'escape' && this.dom.privacyModal.classList.contains('hidden') && this.dom.towerBlessingModal.classList.contains('hidden')) {
          if (this._isOpen(this.dom.mechanicIntroModal)) this.dom.btnMechIntroOk.click();
          else this.hideAllModals();
          this.syncPauseState();
        } else if (k === 'enter' && !this.dom.victoryModal.classList.contains('hidden')) {
          e.preventDefault();
          this.dom.btnVictoryNext.click();
        } else if (k === 'enter' && this._isOpen(this.dom.mechanicIntroModal)) {
          e.preventDefault();
          this.dom.btnMechIntroOk.click();
        } else if (k === 'enter' && this._isOpen(this.dom.relayModal) && !this.dom.btnRelayShare.classList.contains('hidden')) {
          e.preventDefault();
          this.dom.btnRelayShare.click();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        this.engine.undo();
        return;
      }
      if (k === ' ') {
        e.preventDefault();
        this.engine.triggerChordBurst();
      } else if (k === 'e' && this.engine.state.echo) this.engine.replayEchoPhrase();
      else if ((k === 'p' || k === 'enter') && this.engine.state.relay) this.engine.endRelayTurn();
      else if (k === 'h') this.dom.btnHint.click();
      else if (k === 'v') this.engine.toggleSightlines();
      else if (k === 'f') this.engine.toggleReverseMode();
      else if (k === 'u') this.engine.undo();
      else if (k === 'z') this.engine.cycleZoom();
      else if (k === 'c') this.engine.resetCamera();
      else if (k === 'r') this.dom.btnRestart.click();
      else if (k === 'm') this.engine.toggleMute();
      else if (k === 'l') this.openLevelsModal();
      else if (k === 'a') this.openStatsModal('quests');
      else if (e.key === 'ArrowLeft') this.dom.btnPrevLevel.click();
      else if (e.key === 'ArrowRight') this.dom.btnNextLevelQuick.click();
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__arrowChimeApp = new MobileApp();
});
