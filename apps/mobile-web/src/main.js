/**
 * 《箭弦清音 · ArrowChime》手游版入口 v2.1.3（PWA + Capacitor Android/iOS 原生桥接）
 *  - 极简启幕首页 + 渐进式模式与道具解锁（告别新手首屏信息过载）
 *  - P0-1 方向拨弦 + P0-2 分享同题挑战直达 + P0-3 平滑教学梯度 + P0-4 大棋盘自动放大
 *  - 唱片收藏馆（12 首名曲 + 6 种乐器）+ 音符币元进度 + 每日签到 & 7 日目标 + 动态 5:4 战绩分享图
 *  - Capacitor 原生 @capacitor/haptics (iOS Taptic Engine) 与 @capacitor/preferences (持久化防清理) 自动桥接
 */

import { THEMES } from '../core/canvas-renderer.js';
import {
  ACHIEVEMENTS,
  ARROW_SKIN_CATALOG,
  ArrowChimeEngine,
  COIN_REVIVE_COST,
  DAILY_CHECKIN_REWARDS,
  HINT_PACK_COST,
  REVERSE_PACK_COST,
  THEME_MILESTONE_LEVELS,
  THEME_ORDER,
  THEME_UNLOCK_COSTS,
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
  MODE_INFO,
  REALMS,
} from '../core/levels.js';
import { ENSEMBLE_LABELS, SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from '../core/melodies.js';
import { drawShareCard } from '../core/share-card.js';
import { SHAPES } from '../core/shapes.js';
import { APP_VERSION } from '../core/version.js';
import { WebAudioMusicEngine } from './audio-web.js';

const STORAGE_KEY = 'arrowchime_mobile_save_v1';
const PRIVACY_ACCEPTED_KEY = 'arrowchime_privacy_accepted_v1';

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
  daily: ['#0EA5E9', '#0284C7'],
  weekly: ['#F59E0B', '#EA580C'],
  rush: ['#F59E0B', '#D97706'],
  custom: ['#10B981', '#059669'],
};

const HOME_MODE_CARDS = [
  { id: 'classic', icon: '💙', name: '解救蓝箭', reqText: '已开放' },
  { id: 'clear_all', icon: '✨', name: '全图清空', reqText: '过 2 关解锁' },
  { id: 'twist', icon: '🧩', name: '机关奇遇', reqText: '过 4 关解锁' },
  { id: 'concert', icon: '🎼', name: '音律乐章', reqText: '过 5 关解锁' },
  { id: 'rush', icon: '⚡', name: '限时冲刺', reqText: '过 3 关解锁' },
  { id: 'custom', icon: '🛠️', name: '自定义工坊', reqText: '自由创作' },
];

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

function getNextDailyCountdownText() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  const diffSec = Math.max(0, Math.floor((next.getTime() - now.getTime()) / 1000));
  const hh = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const ss = String(diffSec % 60).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

class MobileApp {
  constructor() {
    this.audio = new WebAudioMusicEngine();
    this.toastTimer = null;
    this.lastFrameTs = performance.now();
    this._lastRushText = '';
    this._lastVictoryData = null;
    this._lastVictoryRecital = null;
    this._selectedCustomShape = 'note';
    this._lastEmptyTapTs = 0;
    this._activeMusicTab = 'songs';
    this._inHome = true;
    this._nativeHydrated = false;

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
            // P3-24 修复：在 Capacitor 原生存档恢复完成前绝不将默认空存档反写覆盖原生备份！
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
        onMechanicIntro: (card) => this.openMechanicIntroModal(card),
        onVictory: (data) => this.openVictoryModal(data),
        onGameOver: (data) => this.openGameOverModal(data),
      },
    });

    this.bindEvents();
    this.registerServiceWorker();
    this._boot();
  }

  /** P3-24 异步安全启动：先等待 Capacitor Preferences 恢复存档，再执行首次开局与首屏渲染 */
  async _boot() {
    await this._hydrateFromNativePreferences();
    this._nativeHydrated = true;

    this.audio.setVolume(this.engine.save.settings?.volume ?? 0.9);
    this.audio.setMuted(Boolean(this.engine.save.muted));
    document.body.setAttribute('data-theme', this.engine.save.theme || 'classic');

    // P0-2 修复：若带有好友分享参数 (?mode=classic&level=50&fm=12)，直接以「同题挑战关」入场！
    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mode');
    const hasExplicitChallenge = Boolean(paramMode && (params.has('level') || paramMode === 'custom' || paramMode === 'daily' || paramMode === 'weekly'));

    if (hasExplicitChallenge) {
      this.enterGameView();
      if (paramMode === 'custom') {
        const customOpts = {
          shapeId: params.get('shape') || 'note',
          difficulty: parseFloat(params.get('diff') || '4') || 4,
          objective: params.get('obj') || 'free_blue',
          twistPreset: params.get('twist') || 'none',
          seed: parseInt(params.get('seed') || '2026', 10) || 2026,
        };
        this.engine.startLevel('custom', customOpts);
      } else {
        const validModes = ['classic', 'clear_all', 'twist', 'concert', 'daily', 'weekly', 'rush'];
        const initMode = validModes.includes(paramMode) ? paramMode : 'classic';
        const initLvl = params.has('level')
          ? Math.max(0, (parseInt(params.get('level') || '1', 10) || 1) - 1)
          : this.engine.getSavedLevelIdx(initMode);
        const friendMoves = params.has('fm') ? parseInt(params.get('fm'), 10) || null : null;
        const friendStars = params.has('fs') ? parseInt(params.get('fs'), 10) || null : null;
        const beyondUnlocked = !this.engine.isLevelUnlocked(initMode, initLvl);
        this.engine.startLevel(initMode, initLvl, {
          isShareChallenge: beyondUnlocked || Boolean(friendMoves),
          challengeMeta: friendMoves ? { friendMoves, friendStars } : null,
        });
      }
    } else {
      // 默认进入极简首页，预加载当前主线关卡等待点击「继续游戏」（首页静默预载不弹出机关卡）
      this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'), {
        clampToUnlocked: true,
        suppressMechanicIntro: true,
      });
      this.showHomeScreen();
    }

    // P3-21 App 上架合规：在 Capacitor 原生安装包首次启动时展示隐私政策同意弹窗
    this._checkNativePrivacyConsent();

    requestAnimationFrame((ts) => this.loop(ts));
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

  openMechanicIntroModal(card) {
    if (!card || this._inHome) return;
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
        this.engine.importSaveJson(res.value);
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
      btnHomeCheckin: $('btnHomeCheckin'),
      btnHomeSettings: $('btnHomeSettings'),
      btnHomeContinue: $('btnHomeContinue'),
      homePlayMain: $('homePlayMain'),
      homePlaySub: $('homePlaySub'),
      btnHomeDaily: $('btnHomeDaily'),
      homeDailyMonth: $('homeDailyMonth'),
      homeDailyDay: $('homeDailyDay'),
      homeDailyMeta: $('homeDailyMeta'),
      btnHomeWeekly: $('btnHomeWeekly'),
      homeWeeklyMeta: $('homeWeeklyMeta'),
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
      rushTimer: $('rushTimer'),
      comboPill: $('comboPill'),
      musicChip: $('musicChip'),
      harmonyFill: $('harmonyFill'),
      beatDot: $('beatDot'),
      musicTitle: $('musicTitle'),
      phraseProgress: $('phraseProgress'),
      musicTier: $('musicTier'),
      btnChordBurst: $('btnChordBurst'),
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
      btnTheme: $('btnTheme'),
      btnMute: $('btnMute'),
      iconSoundOn: $('iconSoundOn'),
      iconSoundOff: $('iconSoundOff'),
      btnHelp: $('btnHelp'),
      btnShare: $('btnShare'),
      btnPrevLevel: $('btnPrevLevel'),
      btnNextLevelQuick: $('btnNextLevelQuick'),

      musicModal: $('musicModal'),
      tabSongs: $('tabSongs'),
      tabTimbres: $('tabTimbres'),
      musicAlbumHint: $('musicAlbumHint'),
      songList: $('songList'),
      timbreList: $('timbreList'),

      statsModal: $('statsModal'),
      checkinCard: $('checkinCard'),
      checkinSub: $('checkinSub'),
      btnClaimCheckin: $('btnClaimCheckin'),
      checkinDays: $('checkinDays'),
      btnRepairStreak: $('btnRepairStreak'),
      goalsList: $('goalsList'),
      careerGrid: $('careerGrid'),
      achProgressLabel: $('achProgressLabel'),
      achList: $('achList'),

      settingsModal: $('settingsModal'),
      themeGrid: $('themeGrid'),
      skinGrid: $('skinGrid'),
      settingVolume: $('settingVolume'),
      settingVolumeVal: $('settingVolumeVal'),
      settingHaptic: $('settingHaptic'),
      settingStrum: $('settingStrum'),
      settingColorblind: $('settingColorblind'),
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
      victoryCoinBadge: $('victoryCoinBadge'),
      victoryCoinText: $('victoryCoinText'),
      btnDoubleCoins: $('btnDoubleCoins'),
      victoryStarReason: $('victoryStarReason'),
      victoryTitle: $('victoryTitle'),
      victorySub: $('victorySub'),
      statMoves: $('statMoves'),
      statPar: $('statPar'),
      statTime: $('statTime'),
      statCombo: $('statCombo'),
      btnVictoryNext: $('btnVictoryNext'),
      btnPlayRecital: $('btnPlayRecital'),
      btnKeepClearing: $('btnKeepClearing'),
      btnVictoryShare: $('btnVictoryShare'),
      btnVictoryReplay: $('btnVictoryReplay'),

      gameOverModal: $('gameOverModal'),
      gameOverEmoji: $('gameOverEmoji'),
      gameOverTitle: $('gameOverTitle'),
      gameOverSub: $('gameOverSub'),
      btnRevive: $('btnRevive'),
      btnRetry: $('btnRetry'),

      levelsModal: $('levelsModal'),
      levelsModalTitle: $('levelsModalTitle'),
      tabCampaign: $('tabCampaign'),
      tabCustom: $('tabCustom'),
      campaignPanel: $('campaignPanel'),
      customPanel: $('customPanel'),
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
      btnStartCustom: $('btnStartCustom'),

      helpModal: $('helpModal'),
    };
  }

  showHomeScreen() {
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
  }

  renderHomeScreen() {
    const snap = this.engine.getHudSnapshot();
    const unlocks = snap.unlocks;
    this.dom.homeStars.textContent = String(snap.totalStars);
    this.dom.homeCoins.textContent = String(snap.coins);

    this.dom.btnHomeCheckin.textContent = snap.canCheckinToday ? '🎁 每日签到' : `✓ 已签 ${snap.checkinStreak}天`;
    this.dom.btnHomeCheckin.classList.toggle('accent', snap.canCheckinToday);
    this.dom.btnHomeCheckin.classList.toggle('claimed', !snap.canCheckinToday);

    const classicIdx = this.engine.getSavedLevelIdx('classic');
    const classicSpec = getLevelSpec('classic', classicIdx);
    const tier = formatDifficultyTier(classicSpec.difficulty);
    this.dom.homePlayMain.textContent = classicIdx === 0 && snap.clearedCount === 0 ? '▶ 开始第 1 关' : `▶ 继续第 ${classicIdx + 1} 关`;
    this.dom.homePlaySub.textContent = `解救蓝箭 · ${classicSpec.name} · ${tier.label}`;

    const todayStr = getTodayKey();
    if (this.dom.homeDailyMonth) this.dom.homeDailyMonth.textContent = `${Number(todayStr.slice(5, 7))}月`;
    if (this.dom.homeDailyDay) this.dom.homeDailyDay.textContent = String(Number(todayStr.slice(8, 10)));
    this.dom.homeDailyMeta.textContent = snap.dailyCompletedToday
      ? `✓ 今日已破 · 连签 ${snap.stats.dailyStreak || 1}天`
      : `连签 ${snap.stats.dailyStreak || 0}天 · 今日同题`;
    this.dom.homeWeeklyMeta.textContent = snap.weeklyCompletedThisWeek ? '✓ 本周已完成' : '音律大阵 · 首通 +45🎵';
    const unlockedSongCnt = SONGS.filter((s) => this.engine.isSongUnlocked(s.id)).length;
    this.dom.homeAlbumMeta.textContent = `已收藏 ${unlockedSongCnt}/${SONGS.length} 首名曲`;
    const claimableGoals = this.engine.getNewcomerGoalStatuses().filter((g) => g.done && !g.claimed).length;
    this.dom.homeGoalsMeta.textContent = claimableGoals > 0 ? `🎁 ${claimableGoals} 项奖励可领!` : `成就 ${snap.achievementsCount}/${snap.achievementsTotal}`;

    this.dom.homeModesGrid.innerHTML = '';
    HOME_MODE_CARDS.forEach((m) => {
      const unlocked = m.id === 'custom' ? true : Boolean(unlocks.modes[m.id]);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'home-mode-btn' + (unlocked ? '' : ' locked');
      btn.innerHTML = `
        <span class="hm-ico">${unlocked ? m.icon : '🔒'}</span>
        <span class="hm-name">${m.name}</span>
        <span class="hm-hint">${unlocked ? (m.id === 'custom' ? '22款剪影' : '点击进入') : m.reqText}</span>
      `;
      btn.addEventListener('click', () => {
        if (!unlocked) {
          this.showToast(`🔒 ${m.name}：${m.reqText}（也可在设置中一键全开）`);
          return;
        }
        this.enterGameView();
        if (m.id === 'custom') {
          this.openLevelsModal();
          this.setLevelsTab('custom');
        } else {
          const resumeIdx = m.id === 'rush' ? 0 : this.engine.getSavedLevelIdx(m.id);
          this.engine.startLevel(m.id, resumeIdx);
        }
      });
      this.dom.homeModesGrid.appendChild(btn);
    });
  }

  getAllModals() {
    return [
      this.dom.victoryModal,
      this.dom.gameOverModal,
      this.dom.levelsModal,
      this.dom.helpModal,
      this.dom.musicModal,
      this.dom.statsModal,
      this.dom.settingsModal,
      this.dom.mechanicIntroModal,
      this.dom.privacyModal,
    ];
  }

  isAnyModalOpen() {
    return this.getAllModals().some((m) => m && !m.classList.contains('hidden'));
  }

  syncPauseState() {
    this.engine.setPaused(this._inHome || document.hidden || this.isAnyModalOpen());
  }

  attachAndResizeCanvas() {
    const rect = this.dom.canvasWrap.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width));
    const cssH = Math.max(210, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.dom.canvas.style.width = `${cssW}px`;
    this.dom.canvas.style.height = `${cssH}px`;
    this.engine.attachCanvas(this.dom.canvas, this.dom.canvas.getContext('2d'), cssW, cssH, dpr);
  }

  registerServiceWorker() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  }

  showToast(text, durationMs = 2000) {
    clearTimeout(this.toastTimer);
    this.dom.toastMsg.textContent = text;
    this.dom.toastMsg.classList.remove('hidden');
    this.toastTimer = setTimeout(() => this.dom.toastMsg.classList.add('hidden'), durationMs);
  }

  hideAllModals() {
    this.audio.stopRecital();
    this.getAllModals().forEach((m) => m && m.classList.add('hidden'));
    this.syncPauseState();
  }

  animateHeartBreak(idx) {
    const el = this.dom.hearts[idx];
    if (!el) return;
    el.classList.add('breaking', 'lost');
    setTimeout(() => el.classList.remove('breaking'), 380);
  }

  renderHud(snap) {
    document.body.setAttribute('data-theme', snap.themeId);
    this.dom.iconSoundOn.classList.toggle('hidden', snap.muted);
    this.dom.iconSoundOff.classList.toggle('hidden', !snap.muted);
    this.dom.hudCoins.textContent = `🎵 ${snap.coins}`;

    const unlocks = snap.unlocks;
    this.dom.modePills.querySelectorAll('.mode-pill').forEach((p) => {
      const m = p.dataset.mode;
      const unlocked = Boolean(unlocks.modes[m]);
      p.classList.toggle('active', m === snap.mode);
      p.classList.toggle('locked', !unlocked);
      // 前 2 关仅展示简洁模式栏，渐进开放其他模式！
      p.classList.toggle('hidden', !unlocked && unlocks.clears < 2 && m !== 'classic');
    });

    this.dom.bannerTitle.textContent = snap.isShareChallenge ? '⚔️ 好友同题挑战' : snap.modeInfo.banner;
    const [c1, c2] = BANNER_GRADIENTS[snap.mode] || BANNER_GRADIENTS.classic;
    this.dom.cardBanner.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', snap.themeId === 'blueprint' ? '#070D19' : snap.themeId === 'starry' ? '#0A081A' : c1);
    }

    const tierLabel = snap.diffTier?.label || formatDifficultyTier(snap.spec?.difficulty).label;
    if (snap.mode === 'daily') {
      const doneTag = snap.dailyCompletedToday ? ' ✓今日已破' : '';
      this.dom.levelMeta.textContent = `📅 ${snap.spec.name}${doneTag} · ${tierLabel}`;
    } else if (snap.mode === 'weekly') {
      const doneTag = snap.weeklyCompletedThisWeek ? ' ✓本周已破' : '';
      this.dom.levelMeta.textContent = `📆 ${snap.spec.name}${doneTag} · ${tierLabel}`;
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

    if (snap.mode === 'concert') {
      this.dom.statsMeta.textContent = `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 乐分 ${snap.concertScore}`;
    } else if (snap.objective === 'clear_all') {
      this.dom.statsMeta.textContent = `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 步数 ${snap.moves}`;
    } else {
      this.dom.statsMeta.textContent = `步数 ${snap.moves} · 最优 ${snap.parMoves}`;
    }

    this.dom.hearts.forEach((el, idx) => el.classList.toggle('lost', idx >= snap.lives));

    this.dom.rushTimer.classList.toggle('hidden', snap.mode !== 'rush');
    if (snap.mode === 'rush') {
      const txt = `${Math.max(0, snap.rushTimeLeft).toFixed(1)}秒`;
      this._lastRushText = txt;
      this.dom.rushTimer.textContent = txt;
      this.dom.rushTimer.classList.toggle('urgent', snap.rushTimeLeft <= 12);
    }

    this.dom.comboPill.classList.toggle('hidden', snap.combo < 3);
    if (snap.combo >= 3) this.dom.comboPill.textContent = `连击 ×${snap.combo}`;

    // 🎵 实时音律条、乐句进度与共鸣充能槽
    this.dom.beatDot.classList.toggle('hidden', snap.mode !== 'concert');
    this.dom.musicTitle.textContent = snap.songName;
    if (snap.phraseProgress) {
      this.dom.phraseProgress.textContent = `${snap.phraseProgress.stepInPhrase}/${snap.phraseProgress.phraseLength}`;
    }
    this.dom.musicTier.textContent = ENSEMBLE_LABELS[snap.musicTier] || '清音独奏';
    this.dom.musicChip.classList.remove('tier-0', 'tier-1', 'tier-2', 'tier-3');
    this.dom.musicChip.classList.add(`tier-${snap.musicTier}`);
    this.dom.harmonyFill.style.width = `${snap.harmonyCharge}%`;
    this.dom.btnChordBurst.classList.toggle('hidden', !snap.chordReady);
    this.dom.btnRecenter.classList.toggle('hidden', !snap.isPannedOrZoomed);

    // 底部轻盈说明条
    if (snap.toolMode === 'reverse') {
      this.dom.subBanner.textContent = '🔄 安全反转模式：点击箭头翻转首尾（自动防死锁）';
      this.dom.subBanner.classList.remove('hidden');
      this.dom.subBanner.classList.add('reverse-active');
    } else if (snap.isOnboarding) {
      this.dom.subBanner.textContent = '👆 点击「前方无遮挡」的黑色箭头飞出，清空通道解救中央蓝箭！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.mode === 'daily' && snap.dailyCompletedToday && snap.dailyTodayRecord) {
      const r = snap.dailyTodayRecord;
      this.dom.subBanner.textContent = `✓ 今日已破（${'★'.repeat(r.stars)} · ${r.moves}步）· 距明日新题 ${getNextDailyCountdownText()}`;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.spec && snap.spec.desc) {
      this.dom.subBanner.textContent = snap.spec.desc;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.bonusClearing) {
      this.dom.subBanner.textContent = '✨ 蓝箭已脱困！现在可全向自由拨弦扫飞剩余箭头，拿追加 +15🎵！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else {
      this.dom.subBanner.classList.add('hidden');
    }

    // 道具栏（含渐进解锁 + 提示免费余量展示）
    this.dom.hintCount.textContent = snap.isFreeOnboardingHints ? '∞' : String(snap.remainingHints);
    this.dom.btnSightlines.classList.toggle('hidden', !unlocks.tools.sightlines);
    this.dom.btnUndo.classList.toggle('hidden', !unlocks.tools.undo);
    this.dom.btnReverse.classList.toggle('hidden', !unlocks.tools.reverse);
    this.dom.btnZoom.classList.toggle('hidden', !unlocks.tools.zoom);

    this.dom.btnSightlines.classList.toggle('active', snap.showSightlines);
    this.dom.btnReverse.classList.toggle('reverse-on', snap.toolMode === 'reverse');
    this.dom.reverseCount.textContent = String(snap.reverseCharges);
    this.dom.btnReverse.disabled = false;
    this.dom.undoCount.textContent = String(snap.undoCharges);
    this.dom.btnUndo.disabled = !snap.canUndo && !(snap.undoCharges <= 0 && this.engine.state.undoStack.length > 0);
    this.dom.zoomLabel.textContent = `${snap.zoomPercent}%`;

    // 底栏
    this.dom.brandTitle.textContent = `箭弦清音 · v${APP_VERSION}`;
    this.dom.progressFooter.textContent = `剩余 ${snap.remainingArrows} 箭 · 编号 ${snap.fingerprint} · 已过 ${snap.clearedCount} 关`;
    const hasCampaign = getCampaignLength(snap.mode) > 0 && !snap.isShareChallenge;
    this.dom.btnPrevLevel.classList.toggle('hidden', !hasCampaign);
    this.dom.btnPrevLevel.disabled = snap.levelIdx <= 0;
    const nextLocked = hasCampaign && !snap.canGoNext;
    this.dom.btnNextLevelQuick.classList.toggle('locked', nextLocked);
    this.dom.btnNextLevelQuick.textContent = snap.isShareChallenge
      ? '回主线 ›'
      : hasCampaign
        ? nextLocked
          ? snap.mode === 'concert'
            ? '🔒 下乐章'
            : '🔒 下一关'
          : snap.mode === 'concert'
            ? '下乐章 ›'
            : '下一关 ›'
        : snap.mode === 'rush'
          ? '重冲'
          : snap.mode === 'custom'
            ? '新种子'
            : '重玩';

    if (this._inHome) this.renderHomeScreen();
  }

  openVictoryModal(data) {
    this._lastVictoryData = data;
    this._lastVictoryRecital = data.recital || null;
    this.dom.victoryNewRecord.classList.toggle('hidden', !data.isNewRecord);
    this.dom.victoryCoinBadge.classList.toggle('hidden', !(data.coinsEarned > 0));
    this.dom.victoryCoinText.textContent = `+${data.coinsEarned || 0} 🎵 音符币`;
    // P0-3 / P1-15 修复：未接入真实激励广告 SDK 时隐藏「双倍领取」，杜绝免费双倍导致音符币通胀！
    const showDouble = Boolean(data.canDoubleCoins && hasWebRewardedAd());
    this.dom.btnDoubleCoins.classList.toggle('hidden', !showDouble);
    this.dom.btnDoubleCoins.disabled = false;
    this.dom.btnDoubleCoins.textContent = '📺 广告双倍';

    this.dom.victoryTitle.textContent = data.isBonusClearSummary
      ? '全图完美清场！'
      : data.mode === 'concert'
        ? `乐章完成 · ${data.concertGrade || 'S'} 级！`
        : data.isAllCleared
          ? '全图完美清空！'
          : '蓝箭成功逃脱！';
    this.dom.victorySub.textContent = `乐句完美收束 ·《${data.songName}》`;

    this.dom.victoryStarReason.textContent = data.starHint || '❤️ 满血通关可得 ★★★';
    this.dom.statMoves.textContent = String(data.moves);
    this.dom.statPar.textContent = String(data.parMoves);
    this.dom.statTime.textContent = `${data.elapsedSec.toFixed(1)}秒`;
    this.dom.statCombo.textContent = `×${data.maxCombo}`;

    const stars = this.dom.victoryStars.querySelectorAll('.star');
    stars.forEach((el, i) => {
      el.classList.remove('lit');
      if (i < data.stars) setTimeout(() => el.classList.add('lit'), 120 + i * 130);
    });

    const hasRecital = Boolean(data.recital && data.recital.notes && data.recital.notes.length >= 2);
    this.dom.btnPlayRecital.classList.toggle('hidden', !hasRecital);
    this.dom.btnPlayRecital.innerHTML = '🎧<span>回放</span>';

    const canKeep = !data.isAllCleared && !data.isBonusClearSummary && data.remaining > 0;
    this.dom.btnKeepClearing.classList.toggle('hidden', !canKeep);
    this.dom.btnVictoryNext.textContent = data.nextLabel;
    this.dom.victoryModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openGameOverModal(data) {
    const isTimeout = data.cause === 'timeout';
    this.dom.gameOverEmoji.textContent = isTimeout ? '⏰' : '💔';
    this.dom.gameOverTitle.textContent = isTimeout ? `限时结束 · 连闯 ${data.rushStage} 关！` : '红心耗尽';
    this.dom.gameOverSub.textContent = isTimeout
      ? `本局总分 ${data.rushScore}（历史最高连闯 ${data.bestRush} 关），再来冲刺！`
      : hasWebRewardedAd()
        ? '观看赞助短片即可续命 +1 ❤️ 并保留当前棋盘，也可重新挑战本关！'
        : `消耗 ${COIN_REVIVE_COST} 🎵 音符币即可续命 +1 ❤️ 并保留当前棋盘（当前余额 ${this.engine.save.coins}🎵）`;
    this.dom.btnRevive.textContent = hasWebRewardedAd()
      ? '📺 看广告续命 (+1 ❤️)'
      : `🎵 ${COIN_REVIVE_COST} 币续命复活 (+1 ❤️)`;
    this.dom.btnRevive.classList.toggle('hidden', !data.canRevive);
    this.dom.gameOverModal.classList.remove('hidden');
    this.syncPauseState();
  }

  setMusicTab(tab) {
    this._activeMusicTab = tab;
    const isSongs = tab === 'songs';
    this.dom.tabSongs.classList.toggle('active', isSongs);
    this.dom.tabTimbres.classList.toggle('active', !isSongs);
    this.dom.songList.classList.toggle('hidden', !isSongs);
    this.dom.timbreList.classList.toggle('hidden', isSongs);
    this.dom.musicAlbumHint.textContent = isSongs
      ? `⭐ 当前总星数 ${this.engine.getTotalStars()} · 🎵 音符币 ${this.engine.save.coins}（攒星自动解锁或用币珍藏，均可免费试听！）`
      : `🎹 选择喜欢的乐器音色覆盖演奏（当前音符币 ${this.engine.save.coins}）`;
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

    // 乐器音色库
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
      const lockText = ms ? `🔒 ${cost}🎵/${ms}关` : `🔒 ${cost}🎵`;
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

    // 箭头外观皮肤列表（整百章节免费解锁或用音符币收藏）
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
    this.dom.settingHaptic.checked = snap.settings?.hapticEnabled !== false;
    this.dom.settingStrum.checked = snap.settings?.strumEnabled !== false;
    this.dom.settingColorblind.checked = Boolean(snap.settings?.colorblindMode);
    this.dom.settingUnlockAll.checked = Boolean(snap.settings?.unlockAllModes);

    this.dom.settingsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openStatsModal() {
    const snap = this.engine.getHudSnapshot();
    const st = this.engine.save.stats;
    const unlocked = new Set(this.engine.save.achievements || []);

    // 每日签到 7 日视图
    const canCheckin = this.engine.canClaimDailyCheckin();
    const streak = snap.checkinStreak || 0;
    this.dom.btnClaimCheckin.textContent = canCheckin ? '立即签到' : '今日已签 ✓';
    this.dom.btnClaimCheckin.disabled = !canCheckin;
    this.dom.checkinSub.textContent = `当前连签 ${streak} 天 · 音符币余额 ${snap.coins}🎵`;
    this.dom.checkinDays.innerHTML = DAILY_CHECKIN_REWARDS.map((rew, idx) => {
      const dayNum = idx + 1;
      const done = dayNum <= streak && !(canCheckin && streak === 7);
      const isNext = canCheckin && dayNum === (streak % 7) + 1;
      return `<div class="checkin-day ${done ? 'done' : isNext ? 'today' : ''}">D${dayNum}<br>+${rew}</div>`;
    }).join('');

    // 断签补签按钮
    this.dom.btnRepairStreak.classList.toggle('hidden', !snap.canRepairStreak);

    // 7 日新手目标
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
        if (this.engine.claimNewcomerGoal(g.id).ok) this.openStatsModal();
      });
      this.dom.goalsList.appendChild(row);
    });

    const cells = [
      { v: snap.clearedCount, k: '通关总数' },
      { v: `⭐ ${snap.totalStars}`, k: '累计星数' },
      { v: `🎵 ${snap.coins}`, k: '音符币' },
      { v: `×${st.maxComboEver || 0}`, k: '最高连击' },
      { v: st.perfectThreeStars || 0, k: '满星 ★★★' },
      { v: st.totalArrowsCleared || 0, k: '放飞箭数' },
      { v: `${st.dailyStreak || 0}天`, k: `连签(共${st.dailyCompletedDates?.length || 0}天)` },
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
    this.dom.tabCampaign.classList.toggle('active', !isCustom);
    this.dom.tabCustom.classList.toggle('active', isCustom);
    this.dom.campaignPanel.classList.toggle('hidden', isCustom);
    this.dom.customPanel.classList.toggle('hidden', !isCustom);
    if (isCustom) this.renderCustomShapeGrid();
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
    const mode =
      this.engine.mode === 'daily' || this.engine.mode === 'weekly' || this.engine.mode === 'rush' || this.engine.mode === 'custom'
        ? 'classic'
        : this.engine.mode;
    const isConcert = mode === 'concert';
    const isTwist = mode === 'twist';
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
        ? '🧩 机关奇遇 · 关卡记录'
        : `${MODE_INFO[mode].title}（已解锁至第 ${maxUnlockedNum} 关）`;
    this.dom.jumpLevelInput.value = String(this.engine.mode === mode ? this.engine.levelIdx + 1 : maxUnlockedNum);
    this.dom.jumpLevelInput.max = String(maxUnlockedNum);
    const jumpBar = this.dom.jumpLevelInput.closest('.jump-bar');
    if (jumpBar) jumpBar.classList.toggle('hidden', isTwist && maxUnlockedNum <= 1);
    const jumpLbl = document.querySelector('label[for="jumpLevelInput"]');
    if (jumpLbl) {
      jumpLbl.textContent = isTwist ? '快速前往已解锁关卡' : `快速直达已解锁关号（1–${maxUnlockedNum}）`;
    }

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
      const realmStartChap = isConcert ? 0 : Math.floor(activeChapter / 10) * 10;
      const chapCount = isConcert ? 5 : 10;
      for (let offset = 0; offset < chapCount; offset++) {
        const cIdx = realmStartChap + offset;
        const sNum = cIdx * 10 + 1;
        const tab = document.createElement('button');
        tab.className = 'tier-tab' + (cIdx === activeChapter ? ' active' : '');
        tab.textContent = isConcert ? `第${offset + 1}轮` : `${sNum}-${sNum + 9}`;
        tab.addEventListener('click', () => this.openLevelsModal(cIdx));
        this.dom.tierTabs.appendChild(tab);
      }
    }

    const startIdx = activeChapter * 10;
    const countInChapter = isTwist ? Math.min(10, Math.max(1, maxUnlockedIdx - startIdx + 1)) : 10;
    const specs = [];
    let earnedStars = 0;
    for (let i = 0; i < countInChapter; i++) {
      const sp = getLevelSpec(mode, startIdx + i);
      specs.push(sp);
      const rec = this.engine.save.completed[`${mode}:${sp.id}`];
      if (rec) earnedStars += rec.stars;
    }

    const chapInfo = getChapterSummary(mode, activeChapter);
    this.dom.tierSummary.innerHTML = isTwist
      ? `
      <span>🧩 机关奇遇 · 逐关解锁挑战</span>
      <span class="ts-stars">★ ${earnedStars}</span>
    `
      : `
      <span>第 ${chapInfo.chapter} 阶（${chapInfo.range}关）· ${chapInfo.realm.badge}${chapInfo.realm.name}</span>
      <span class="ts-stars">★ ${earnedStars}/30</span>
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
      const icon = locked ? '🔒' : SHAPES[lvl.shapeId]?.icon || '➔';
      btn.innerHTML = `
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

    this.setLevelsTab(this.engine.mode === 'custom' ? 'custom' : 'campaign');
    this.dom.levelsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  /** 生成动态 5:4 战绩分享图并附带可直达同题 PK 链接！ */
  async shareCurrentLevel(victoryData = null) {
    const snap = this.engine.getHudSnapshot();
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('mode', snap.mode);
    if (snap.mode === 'custom' && snap.spec) {
      url.searchParams.set('shape', snap.spec.shapeId);
      url.searchParams.set('diff', String(snap.spec.difficulty));
      url.searchParams.set('obj', snap.spec.objective || 'free_blue');
      url.searchParams.set('twist', snap.spec.twistPreset || 'none');
      url.searchParams.set('seed', String(snap.spec.customSeed || 2026));
    } else if (snap.mode !== 'daily' && snap.mode !== 'weekly') {
      url.searchParams.set('level', String(snap.spec.num));
    }
    if (victoryData) {
      url.searchParams.set('fm', String(victoryData.moves));
      url.searchParams.set('fs', String(victoryData.stars));
    }

    const shareText = victoryData
      ? `我在《箭弦清音》以 ${'★'.repeat(victoryData.stars)}（${victoryData.moves}步 · ${victoryData.elapsedSec.toFixed(1)}秒）通关【${snap.modeInfo.title} · 第${snap.spec.num}关（编号${snap.fingerprint}）】，奏响《${snap.songShortName}》！点链接直接进入这一关和我 PK：${url.toString()}`
      : `我在《箭弦清音》挑战【${snap.modeInfo.title} · 第${snap.spec.num}关（编号${snap.fingerprint}）】，点链接直接同题 PK：${url.toString()}`;

    this.engine.analytics.track('share_click', { mode: snap.mode, levelNum: snap.spec.num, hasVictory: Boolean(victoryData) }, this.engine.save);

    // 渲染动态 5:4 战绩卡片
    let shareFile = null;
    try {
      const cardCanvas = document.createElement('canvas');
      drawShareCard(cardCanvas, {
        shape: snap.shape,
        modeTitle: snap.modeInfo.title,
        levelLabel: snap.mode === 'daily' ? snap.spec.name : `第 ${snap.spec.num} 关 · ${snap.spec.name}`,
        stars: victoryData ? victoryData.stars : 3,
        moves: victoryData ? victoryData.moves : snap.moves,
        parMoves: snap.parMoves,
        elapsedSec: victoryData ? victoryData.elapsedSec : 0,
        maxCombo: victoryData ? victoryData.maxCombo : Math.max(1, snap.maxCombo),
        songName: snap.songName,
        fingerprint: snap.fingerprint,
      });
      const blob = await new Promise((res) => cardCanvas.toBlob(res, 'image/png'));
      if (blob) {
        shareFile = new File([blob], `ArrowChime-${snap.fingerprint}.png`, { type: 'image/png' });
        // 若支持 Web Share Files 则直接弹出系统图文分享；用户取消分享时安静退出不重复弹窗
        if (navigator.canShare && shareFile && navigator.canShare({ files: [shareFile] })) {
          try {
            await navigator.share({ title: '箭弦清音 · 同题PK', text: shareText, files: [shareFile] });
            return;
          } catch (err) {
            if (err && err.name === 'AbortError') return;
          }
        }
        if (victoryData) {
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
            victoryData ? `🖼️ 已保存战绩图并复制同题 PK 链接（编号 ${snap.fingerprint}）！` : `📤 已复制同题 PK 链接（好友点开直达本关）！`
          )
        )
        .catch(() => this.showToast(`编号 ${snap.fingerprint} · ${snap.spec.name}`));
    } else {
      this.showToast(`本关编号 ${snap.fingerprint} · ${snap.spec.name}`);
    }
  }

  loop(ts) {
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
    requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      if (!this._inHome) this.attachAndResizeCanvas();
    });
    window.addEventListener('touchstart', () => this.audio.unlockIOS(), { once: true, passive: true });
    document.addEventListener('visibilitychange', () => this.syncPauseState());

    // 首页按钮
    this.dom.btnHomeContinue.addEventListener('click', () => {
      this.audio.ensureContext();
      this.enterGameView();
      this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'));
    });
    this.dom.btnHomeCheckin.addEventListener('click', () => {
      if (this.engine.canClaimDailyCheckin()) {
        this.engine.claimDailyCheckin();
        this.renderHomeScreen();
      } else {
        this.openStatsModal();
      }
    });
    this.dom.btnHomeSettings.addEventListener('click', () => this.openSettingsModal());
    this.dom.btnHomeDaily.addEventListener('click', () => {
      this.audio.ensureContext();
      this.enterGameView();
      this.engine.startLevel('daily', 0);
    });
    this.dom.btnHomeWeekly.addEventListener('click', () => {
      this.audio.ensureContext();
      this.enterGameView();
      this.engine.startLevel('weekly', 0);
    });
    this.dom.btnHomeAlbum.addEventListener('click', () => this.openMusicModal('songs'));
    this.dom.btnHomeGoals.addEventListener('click', () => this.openStatsModal());
    this.dom.btnHomeLevels.addEventListener('click', () => this.openLevelsModal());
    this.dom.btnBackHome.addEventListener('click', () => {
      this.engine.abandonCurrentLevel('return_home');
      this.showHomeScreen();
    });

    this.dom.modePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-pill');
      if (!btn) return;
      const targetMode = btn.dataset.mode;
      const unlocks = this.engine.getUnlockState();
      if (!unlocks.modes[targetMode]) {
        this.showToast('🔒 继续闯关即可解锁该模式（或在设置中一键全开）');
        return;
      }
      this.hideAllModals();
      const resumeIdx = targetMode === 'daily' || targetMode === 'rush' ? 0 : this.engine.getSavedLevelIdx(targetMode);
      this.engine.startLevel(targetMode, resumeIdx);
    });

    this.dom.btnMusic.addEventListener('click', () => this.openMusicModal('songs'));
    this.dom.musicChip.addEventListener('click', () => this.openMusicModal('songs'));
    this.dom.tabSongs.addEventListener('click', () => this.setMusicTab('songs'));
    this.dom.tabTimbres.addEventListener('click', () => this.setMusicTab('timbres'));

    this.dom.btnChordBurst.addEventListener('click', () => {
      this.audio.ensureContext();
      this.engine.triggerChordBurst();
    });
    this.dom.btnRecenter.addEventListener('click', () => this.engine.resetCamera());
    this.dom.btnLevels.addEventListener('click', () => this.openLevelsModal());
    this.dom.btnStats.addEventListener('click', () => this.openStatsModal());
    this.dom.btnTheme.addEventListener('click', () => this.openSettingsModal());
    this.dom.btnMute.addEventListener('click', () => this.engine.toggleMute());
    this.dom.btnHelp.addEventListener('click', () => {
      this.dom.helpModal.classList.remove('hidden');
      this.syncPauseState();
    });
    this.dom.btnShare.addEventListener('click', () => this.shareCurrentLevel());

    this.dom.btnClaimCheckin.addEventListener('click', () => {
      if (this.engine.claimDailyCheckin().ok) {
        this.openStatsModal();
      }
    });
    this.dom.btnRepairStreak.addEventListener('click', () => {
      if (this.engine.repairDailyStreak(true).ok) {
        this.openStatsModal();
      }
    });

    // 设置弹窗控件绑定
    this.dom.settingVolume.addEventListener('input', () => {
      const pct = parseInt(this.dom.settingVolume.value, 10) || 0;
      this.dom.settingVolumeVal.textContent = `${pct}%`;
      this.engine.setVolume(pct / 100);
    });
    this.dom.settingHaptic.addEventListener('change', () => {
      this.engine.setHapticEnabled(this.dom.settingHaptic.checked);
    });
    this.dom.settingStrum.addEventListener('change', () => {
      this.engine.setStrumEnabled(this.dom.settingStrum.checked);
    });
    this.dom.settingColorblind.addEventListener('change', () => {
      this.engine.setColorblindMode(this.dom.settingColorblind.checked);
      this.showToast(this.dom.settingColorblind.checked ? '👁️ 色弱友好几何纹理已开启' : '👁️ 已关闭色弱纹理模式');
    });
    this.dom.settingUnlockAll.addEventListener('change', () => {
      this.engine.setUnlockAllModes(this.dom.settingUnlockAll.checked);
      this.renderHomeScreen();
    });
    this.dom.btnExportSave.addEventListener('click', () => {
      const code = this.engine.exportSaveJson();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard
          .writeText(code)
          .then(() => this.showToast('💾 存档码已复制到剪贴板，可粘贴保存备份！'))
          .catch(() => window.prompt('请复制下方存档码妥善保存：', code));
      } else {
        window.prompt('请复制下方存档码妥善保存：', code);
      }
    });
    this.dom.btnImportSave.addEventListener('click', () => {
      const pasted = window.prompt('请粘贴之前导出的箭弦清音存档 JSON：');
      if (!pasted) return;
      if (this.engine.importSaveJson(pasted)) {
        this.hideAllModals();
        this.showToast('✅ 存档已成功恢复！');
      } else {
        this.showToast('⚠️ 存档格式无效，未改动当前进度');
      }
    });
    this.dom.btnResetSave.addEventListener('click', () => {
      if (!window.confirm('确定清空全部闯关进度、成就与音符币并从第 1 关重新开始吗？')) return;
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
      this.syncPauseState();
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

    this.dom.tabCampaign.addEventListener('click', () => this.setLevelsTab('campaign'));
    this.dom.tabCustom.addEventListener('click', () => this.setLevelsTab('custom'));

    this.dom.customDiff.addEventListener('input', () => {
      this.dom.customDiffVal.textContent = Number(this.dom.customDiff.value).toFixed(1);
    });
    this.dom.btnRandomSeed.addEventListener('click', () => {
      this.dom.customSeed.value = String(Math.floor(1000 + Math.random() * 98999));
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
      const targetMode =
        this.engine.mode === 'daily' || this.engine.mode === 'weekly' || this.engine.mode === 'rush' || this.engine.mode === 'custom'
          ? 'classic'
          : this.engine.mode;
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

    // 工具栏（提示支持每日免费次数耗尽后用音符币兑换 +3 次）
    this.dom.btnHint.addEventListener('click', () => {
      const res = this.engine.triggerHint();
      if (res && res.needRefill) {
        if (window.confirm(`今日免费提示已用完，是否花费 ${HINT_PACK_COST} 🎵 音符币兑换 +3 次智能提示？`)) {
          if (this.engine.buyHintsWithCoins(3)) {
            this.engine.triggerHint();
          }
        }
      }
    });
    this.dom.btnSightlines.addEventListener('click', () => this.engine.toggleSightlines());
    this.dom.btnReverse.addEventListener('click', () => {
      if (this.engine.state.reverseCharges <= 0 && this.engine.state.toolMode !== 'reverse') {
        if (window.confirm(`本关安全反转已用完，是否花费 ${REVERSE_PACK_COST} 🎵 音符币补充 +1 次安全反转？`)) {
          if (this.engine.buyReverseWithCoins(1)) {
            this.engine.toggleReverseMode();
          }
        }
        return;
      }
      this.engine.toggleReverseMode();
    });
    this.dom.btnUndo.addEventListener('click', () => {
      if (this.engine.state.undoCharges <= 0 && this.engine.state.undoStack.length > 0) {
        if (window.confirm(`本关战术撤回已用完，是否花费 ${UNDO_PACK_COST} 🎵 音符币补充 +1 次撤回？`)) {
          if (this.engine.buyUndoWithCoins(1)) {
            this.engine.undo();
          }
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
      if (this.engine.levelIdx > 0) this.engine.startLevel(this.engine.mode, this.engine.levelIdx - 1);
    });
    this.dom.btnNextLevelQuick.addEventListener('click', () => {
      if (this.engine.state.isShareChallenge) {
        this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'));
      } else if (getCampaignLength(this.engine.mode) > 0) {
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
      } else if (this.engine.mode === 'custom') {
        const nextSeed = Math.floor(1000 + Math.random() * 98999);
        this.engine.startLevel('custom', { ...(this.engine.customSpec || {}), seed: nextSeed });
      } else {
        this.engine.startLevel(this.engine.mode, 0);
      }
    });

    // 胜利弹窗按钮（仅接入真实激励广告桥接器时才可双倍领币，彻底防止免费刷币！）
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
    this.dom.btnVictoryNext.addEventListener('click', () => {
      this.hideAllModals();
      const target = this.engine.resolveNextLevelTarget();
      this.engine.startLevel(target.mode, target.arg, target.options);
    });
    this.dom.btnPlayRecital.addEventListener('click', () => {
      if (!this._lastVictoryRecital) return;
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
    this.dom.btnVictoryShare.addEventListener('click', () => {
      this.shareCurrentLevel(this._lastVictoryData);
    });
    this.dom.btnKeepClearing.addEventListener('click', () => {
      this.audio.stopRecital();
      this.dom.victoryModal.classList.add('hidden');
      this.syncPauseState();
      this.engine.continueBonusClearing();
    });
    this.dom.btnVictoryReplay.addEventListener('click', () => {
      this.hideAllModals();
      if (this.engine.mode === 'custom') this.engine.startLevel('custom', this.engine.customSpec);
      else
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx, {
          isShareChallenge: Boolean(this.engine.state.isShareChallenge),
          challengeMeta: this.engine.state.challengeMeta,
        });
    });
    this.dom.btnRevive.addEventListener('click', async () => {
      const bridge = getExternalAdBridge();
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

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.close);
        if (el) el.classList.add('hidden');
        this.syncPauseState();
      });
    });
    [this.dom.levelsModal, this.dom.helpModal, this.dom.musicModal, this.dom.statsModal, this.dom.settingsModal].forEach(
      (bg) => {
        bg.addEventListener('click', (e) => {
          if (e.target === bg) {
            bg.classList.add('hidden');
            this.syncPauseState();
          }
        });
      }
    );

    // 触控与鼠标交互：点击 + 方向拨弦扫箭 + 缩放后拖拽平移 + 双击空白居中 + 双指捏合缩放
    const canvas = this.dom.canvas;
    canvas.addEventListener('pointerdown', (e) => {
      this.audio.ensureContext();
      canvas.setPointerCapture(e.pointerId);
      this.pointer.touches.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this.pointer.touches.size === 2) {
        const pts = Array.from(this.pointer.touches.values());
        this.pointer.pinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pointer.pinchZoom = this.engine.renderer.zoom;
        this.pointer.dragging = true;
        this.pointer.strumming = false;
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
      this.engine.beginStrum(e.clientX - rect.left, e.clientY - rect.top);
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
      if (this.pointer.down) {
        const dx = e.clientX - this.pointer.startX;
        const dy = e.clientY - this.pointer.startY;
        const moveDist = Math.hypot(dx, dy);
        if (moveDist > 12) this.pointer.movedBeyondTap = true;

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
      this.pointer.touches.delete(e.pointerId);
      if (this.pointer.touches.size === 0) {
        this.pointer.down = false;
        this.pointer.dragging = false;
        this.pointer.strumming = false;
        this.pointer.movedBeyondTap = false;
        this.engine.endStrum();
      }
      if (!wasDrag && !wasStrum && !movedFar && e.type === 'pointerup') {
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
        if (k === 'escape') {
          this.hideAllModals();
        } else if (k === 'enter' && !this.dom.victoryModal.classList.contains('hidden')) {
          e.preventDefault();
          this.dom.btnVictoryNext.click();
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
      } else if (k === 'h') this.dom.btnHint.click();
      else if (k === 'v') this.engine.toggleSightlines();
      else if (k === 'f') this.engine.toggleReverseMode();
      else if (k === 'u') this.engine.undo();
      else if (k === 'z') this.engine.cycleZoom();
      else if (k === 'c') this.engine.resetCamera();
      else if (k === 'r') this.dom.btnRestart.click();
      else if (k === 'm') this.engine.toggleMute();
      else if (k === 'l') this.openLevelsModal();
      else if (k === 'a') this.openStatsModal();
      else if (e.key === 'ArrowLeft') this.dom.btnPrevLevel.click();
      else if (e.key === 'ArrowRight') this.dom.btnNextLevelQuick.click();
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__arrowChimeApp = new MobileApp();
});
