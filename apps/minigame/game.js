/**
 * 《箭弦清音 · ArrowChime》微信小游戏纯 Canvas 官方主入口 v1.0.4（compileType: "game"）
 * 架构拆分：
 *  - ui/home.js      : 弹性首页（320x568~长屏自适应）+ 矢量徽标 + 琴心连胜 + 试炼塔入口 + 任意屏高必显《健康游戏忠告》
 *  - ui/play-hud.js  : 9 模式语义顶栏（含试炼塔鎏金暗紫顶栏/祝福圆标/碎盾）+ 4柱动态EQ + 红心震碎 + Ghost PK胶囊 + L1必显忠告带
 *  - ui/modals.js    : 10 类全弹窗（含试炼塔三选一 / 4-Tab 悬赏月手账 / 1-10大境界快切 / 自动随关切曲 / 深色画纸夜间皮肤）
 *  - game.js         : 生命周期管理、新号冷启动 L1、share-codec 全链路校验与去重、双指重锚/TouchCancel、云榜与海报调度
 * 合规红线：零 U+FE0E/U+FE0F/U+200D、纯 arcTo 圆角、零分享/好评利诱、未配广告位绝不发免费奖励。
 */

import { THEMES } from './core/canvas-renderer.js';
import {
  ArrowChimeEngine,
  buildLaunchQueryKey,
  HINT_PACK_COST,
  REVERSE_PACK_COST,
  UNDO_PACK_COST,
} from './core/engine.js';
import {
  ALL_SHAPE_IDS,
  getSeasonKey,
  getTodayKey,
  getWeekKey,
  prewarmLevel,
} from './core/levels.js';
import { cleanCanvasText, drawShareCard, drawSharePoster, fitCanvasText } from './core/share-card.js';
import {
  buildDailyEmojiReport,
  buildShareEntrancePath,
  encodeShareQuery,
  formatShareLevelLabel,
  formatShareTitle,
  parseShareQuery,
  pickDefaultChallengeTagId,
  SAFE_CHALLENGE_TAGS,
} from './core/share-codec.js';
import { computeHomeLayout, renderHomeScreen } from './ui/home.js';
import { renderModalOverlay } from './ui/modals.js';
import { renderPlayScreen } from './ui/play-hud.js';
import { MiniGameAdManager } from './utils/mg-ad.js';
import { MiniGameAudioEngine } from './utils/mg-audio.js';
import { MiniGameSocialManager } from './utils/mg-social.js';

const defaultApi = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
const STORAGE_KEY = 'arrowchime_minigame_save_v1';

// 微信提审标准 32 字《健康游戏忠告》（首页与新号 L1 任何屏高强制绘制）
const OFFICIAL_HEALTH_LINE1 = '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。';
const OFFICIAL_HEALTH_LINE2 = '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';

export function rrect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawVectorHeart(ctx, cx, cy, size, filled) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, s * 0.72);
  ctx.bezierCurveTo(-s * 1.18, s * 0.06, -s * 1.12, -s * 0.88, -s * 0.48, -s * 0.88);
  ctx.bezierCurveTo(-s * 0.16, -s * 0.88, 0, -s * 0.56, 0, -s * 0.42);
  ctx.bezierCurveTo(0, -s * 0.56, s * 0.16, -s * 0.88, s * 0.48, -s * 0.88);
  ctx.bezierCurveTo(s * 1.12, -s * 0.88, s * 1.18, s * 0.06, 0, s * 0.72);
  ctx.closePath();
  if (filled) {
    const g = ctx.createLinearGradient(0, -s, 0, s * 0.8);
    g.addColorStop(0, '#FF6B81');
    g.addColorStop(1, '#E11D48');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.1;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-s * 0.36, -s * 0.38, s * 0.16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.58)';
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.stroke();
  }
  ctx.restore();
}

/** 实时日期小日历图标（显示今天真实日期，避免系统字体把日历画成固定 7 月 17 日） */
export function drawLiveCalendarBadge(ctx, cx, cy, size, dayStr) {
  ctx.save();
  const w = size;
  const h = size;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  rrect(ctx, x, y, w, h, 4);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  rrect(ctx, x, y, w, h * 0.34, 4);
  ctx.fillStyle = '#EF4444';
  ctx.fill();
  ctx.fillStyle = '#1E293B';
  ctx.font = `bold ${Math.round(size * 0.5)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(dayStr, cx, y + h * 0.68);
  ctx.restore();
}

/** 实时周历小图标（显示当前真实 ISO 周数，彻底告别固定显示 7 月 17 日的日历 Emoji） */
export function drawLiveWeekBadge(ctx, cx, cy, size, weekStr) {
  ctx.save();
  const w = size;
  const h = size;
  const x = cx - w * 0.5;
  const y = cy - h * 0.5;
  rrect(ctx, x, y, w, h, 3.5);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  rrect(ctx, x, y, w, h * 0.34, 3.5);
  ctx.fillStyle = '#4F46E5';
  ctx.fill();
  ctx.fillStyle = '#1E293B';
  const cleanWeek = String(weekStr || 'W1').replace(/^W/i, '');
  ctx.font = `bold ${Math.round(size * 0.48)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cleanWeek, cx, y + h * 0.69);
  ctx.restore();
}

export function drawHeaderVectorIcon(ctx, kind, cx, cy, muted = false) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#FFFFFF';
  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (kind === 'home') {
    ctx.beginPath();
    ctx.moveTo(-6.5, 0.5);
    ctx.lineTo(0, -5.5);
    ctx.lineTo(6.5, 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4.5, -0.5);
    ctx.lineTo(-4.5, 5.2);
    ctx.lineTo(4.5, 5.2);
    ctx.lineTo(4.5, -0.5);
    ctx.stroke();
  } else if (kind === 'disc') {
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 4.7, -Math.PI * 0.72, -Math.PI * 0.18);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (kind === 'gear') {
    ctx.beginPath();
    ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 4.5, Math.sin(a) * 4.5);
      ctx.lineTo(Math.cos(a) * 7.0, Math.sin(a) * 7.0);
      ctx.stroke();
    }
  } else if (kind === 'sound') {
    ctx.beginPath();
    ctx.moveTo(-6.8, -2.6);
    ctx.lineTo(-3.6, -2.6);
    ctx.lineTo(0.2, -5.8);
    ctx.lineTo(0.2, 5.8);
    ctx.lineTo(-3.6, 2.6);
    ctx.lineTo(-6.8, 2.6);
    ctx.closePath();
    ctx.fill();
    if (muted) {
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(2.8, -3.2);
      ctx.lineTo(7.4, 3.2);
      ctx.moveTo(7.4, -3.2);
      ctx.lineTo(2.8, 3.2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(1.2, 0, 3.4, -Math.PI * 0.36, Math.PI * 0.36);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1.2, 0, 6.1, -Math.PI * 0.38, Math.PI * 0.38);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export class ArrowChimeMiniGame {
  constructor(customApi = null) {
    const api =
      customApi ||
      (typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : defaultApi);
    this.api = api;
    if (!api || typeof api.createCanvas !== 'function') return;

    this.gfx = {
      rrect,
      cleanCanvasText,
      fitCanvasText,
      drawVectorHeart,
      drawLiveCalendarBadge,
      drawLiveWeekBadge,
      drawHeaderVectorIcon,
      healthLines: [OFFICIAL_HEALTH_LINE1, OFFICIAL_HEALTH_LINE2],
    };

    this._readWindowMetrics();

    this.mainCanvas = api.createCanvas();
    this.mainCanvas.width = Math.floor(this.screenW * this.dpr);
    this.mainCanvas.height = Math.floor(this.screenH * this.dpr);
    this.ctx = this.mainCanvas.getContext('2d');

    this.audio = new MiniGameAudioEngine({ api });
    this.adManager = new MiniGameAdManager(undefined, {
      api,
      onEvent: (name, payload) => {
        if (this.engine) {
          this.engine.analytics.track(name, payload, this.engine.save);
        }
      },
    });
    this.adManager.init(this.screenW, this.screenH, this.safeBottom);

    this._l1NoticeReserved = false;
    this._recalcPlayMetrics(false);

    this.boardCanvas = api.createCanvas();
    this.boardCtx = this.boardCanvas.getContext('2d');
    this._shareCanvas = null;
    this._posterCanvas = null;
    this._odc = null;

    this.screen = 'home'; // 'home' | 'play'
    this.modal = null;
    this._albumTab = 'songs1'; // 'songs1' | 'songs2' | 'timbres' | 'looks'
    this._looksSubTab = 'themes'; // 'themes' | 'skins'
    this._statsTab = 'quests'; // 'quests' | 'calendar' | 'goals' | 'achievements'
    this._achPage = 0;
    this._rankTab = 'campaign'; // 'campaign' | 'daily' | 'tower'
    this._rankScope = 'friend'; // 'friend' | 'group'
    this._activeShareTicket = '';
    this._hasNewGroupTicket = false;
    this._victorySongPreviewTimer = null;
    this._rankAuth = {
      status: 'checking', // 'checking' | 'granted' | 'need_privacy' | 'privacy_undeclared' | 'need_scope' | 'scope_denied' | 'unsupported'
      errMsg: '',
      privacyContractName: '',
      needPrivacy: false,
      scopeState: undefined,
    };
    this._rankBoardRect = null;
    this._rankDrag = { active: false, lastY: 0 };
    this._odcReady = false;
    this._levelsTab = 'campaign'; // 'campaign' | 'custom'
    this._levelsMode = 'classic';
    this._levelsChapter = 0;
    this._customOpts = {
      shapeIdx: ALL_SHAPE_IDS.indexOf('note') >= 0 ? ALL_SHAPE_IDS.indexOf('note') : 0,
      difficulty: 4.0,
      objective: 'free_blue',
      twistPreset: 'none',
      seed: 2026,
      giftSongIdx: 0,
      giftMsgId: 0,
      giftMode: false,
    };

    this._victoryDoubleClaimed = false;
    this._shareTagIdx = 1;
    this._shareTagManual = false;
    this._lastHandledLaunchKey = '';
    this._prewarmedKey = '';
    this._prewarmTimer = null;
    this._dirtyFlag = true;
    this._inTick = false;
    this._hidden = false;
    this._toastExpireTimer = null;
    this._tickBound = null;
    this._rafUsesTimeout = false;
    this._raf = null;
    this._lastRankDrawTs = 0;
    this._lastCalClockTs = 0;
    this._stopped = false;
    this._rafId = 0;

    // 有限帧微动效状态（播完自动归 null 停帧省电）
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this._preChargeAnim = null;
    this._victoryAnimAge = 1.0;
    this._hasPkCapsule = false;

    this.toast = null;
    this.hud = null;
    this.buttons = [];
    this.touch = {
      down: false,
      strumming: false,
      dragging: false,
      moved: false,
      startX: 0,
      startY: 0,
      panX: 0,
      panY: 0,
      pinchDist: 0,
      pinchZoom: 1,
    };

    this.engine = new ArrowChimeEngine({
      platform: 'wechat_minigame',
      audio: this.audio,
      storage: {
        load: () => {
          try {
            return api.getStorageSync ? api.getStorageSync(STORAGE_KEY) || null : null;
          } catch {
            return null;
          }
        },
        save: (obj) => {
          try {
            if (api.setStorageSync) api.setStorageSync(STORAGE_KEY, obj);
          } catch {}
        },
      },
      haptic: {
        light: () => api.vibrateShort && api.vibrateShort({ type: 'light' }),
        medium: () => api.vibrateShort && api.vibrateShort({ type: 'medium' }),
        heavy: () => api.vibrateShort && api.vibrateShort({ type: 'heavy' }),
        success: () => api.vibrateShort && api.vibrateShort({ type: 'medium' }),
      },
      ui: {
        onHud: (snap) => {
          this.hud = snap;
          const needL1Band = Boolean(snap && snap.showL1HealthNotice);
          if (needL1Band !== this._l1NoticeReserved) {
            this._recalcPlayMetrics(needL1Band);
            if (this.engine && this.boardCanvas) {
              this.engine.resize(this.screenW, this.boardHeight, this.dpr);
            }
          }
          this._dirty = true;
        },
        onToast: (text, ms = 2200) => {
          this._showToast(text, ms);
        },
        onHeartBreak: (remainingLives) => {
          this._heartBreakAnim = {
            lostIdx: Math.max(0, Math.min(2, Number(remainingLives) || 0)),
            age: 0,
            dur: 0.4,
          };
          this._dirty = true;
        },
        onShieldBreak: () => {
          this._shieldBreakAnim = { age: 0, dur: 0.45 };
          this.audio.playShieldBreak?.();
          this._dirty = true;
        },
        onMechanicIntro: (card) => {
          if (this.screen === 'play' && !this.modal) {
            this.engine.setPaused(true);
            this.modal = { type: 'mechanic_intro', data: card };
            this._dirty = true;
          } else {
            // 未展示说明卡时立即确认，避免听音复刻一直等待说明卡关闭而不开始示范
            this.engine.acknowledgeMechanicIntro();
          }
        },
        onRelayEvent: (payload) => {
          if (!payload || payload.type === 'turn_start') return;
          this.modal = { type: 'relay', data: payload };
          this._dirty = true;
        },
        onTowerBlessingChoice: (payload) => {
          this.modal = { type: 'tower_boon', data: payload };
          this._dirty = true;
          this._uploadCloudScoreIfAuthorized(null, { mode: 'tower', ...payload });
        },
        onSeasonMatchEnd: (payload) => {
          this.social.stopRecording();
          this.modal = { type: 'season_result', data: payload };
          this._dirty = true;
          this._uploadCloudScoreIfAuthorized(null, payload);
        },
        onNeedTicketRefill: (payload) => {
          this._openTicketRefillModal(payload);
        },
        onVictory: (data) => {
          this.social.stopRecording();
          this._victoryDoubleClaimed = false;
          this._victoryAnimAge = 0;
          this._shareTagIdx = pickDefaultChallengeTagId(data);
          this._shareTagManual = false;
          this.modal = { type: 'victory', data };
          this._dirty = true;
          this._uploadCloudScoreIfAuthorized(null, data);
          const previewSong =
            (data && Array.isArray(data.newlyUnlockedSongs) && data.newlyUnlockedSongs[0]) ||
            (data && data.celebrationSong) ||
            null;
          if (previewSong) {
            this._clearVictorySongPreviewTimer();
            this._victorySongPreviewTimer = setTimeout(() => {
              this._victorySongPreviewTimer = null;
              if (!this._stopped && this.modal && this.modal.type === 'victory') {
                this.audio.playSongPreview(previewSong, { full: true });
              }
            }, 1150);
          }
        },
        onGameOver: (data) => {
          this.social.stopRecording();
          this.modal = { type: 'gameover', data };
          this._dirty = true;
          if (data && (data.mode === 'tower' || data.mode === 'rush')) {
            this._uploadCloudScoreIfAuthorized(null, data);
          }
        },
      },
    });

    this.social = new MiniGameSocialManager();
    this.engine.attachCanvas(this.boardCanvas, this.boardCtx, this.screenW, this.boardHeight, this.dpr);

    this._handleLaunchOptions(api.getLaunchOptionsSync ? api.getLaunchOptionsSync() : {}, true);

    if (typeof api.onShow === 'function') {
      api.onShow((opt) => {
        this._hidden = false;
        this.audio.resume();
        if (opt && opt.shareTicket) {
          this._activeShareTicket = String(opt.shareTicket);
          this._hasNewGroupTicket = true;
        }
        const parsed = parseShareQuery(opt, { todayKey: getTodayKey(), weekKey: getWeekKey() });
        const nextKey = parsed.valid ? parsed.launchKey : buildLaunchQueryKey(opt);
        // 防切后台误重开：仅当本次 onShow 携带了新的有效分享参数时才重新进关！
        if (parsed.valid && nextKey && nextKey !== this._lastHandledLaunchKey) {
          this._handleLaunchOptions(opt, false);
        } else if (this.modal && this.modal.type === 'rank') {
          // 从微信设置页或隐私协议页返回排行榜时，自动复检授权并同步最新完整好友榜！
          this._ensureFriendRankAuth({ interactive: false, forceFetch: true });
        } else if (!this.modal && this.screen === 'play') {
          this.engine.setPaused(false);
        }
        this.wakeLoop(true);
      });
    }
    if (typeof api.onHide === 'function') {
      api.onHide(() => {
        this._hidden = true;
        this._cancelLoop();
        this.engine.setPaused(true);
        this.audio.stopRecital();
        this.audio.stopAmbient();
        this.social.stopRecording();
        this.adManager?.setBannerVisible(false);
      });
    }
    if (typeof api.onWindowResize === 'function') {
      api.onWindowResize((res) => {
        this._onWindowResize(res);
      });
    }

    this._setupShare();
    this._checkAppUpdate();
    this._initOpenDataContext();
    this._initOfficialSocialAbilities();
    const selfInit = this._getSelfRankPayload();
    if (
      selfInit.cleared > 0 ||
      selfInit.dailyMoves > 0 ||
      selfInit.towerFloor > 0 ||
      selfInit.seasonMatches > 0 ||
      selfInit.seasonStars > 0 ||
      selfInit.bestRush > 0
    ) {
      this._uploadCloudScoreIfAuthorized();
    }
    this._bindTouch();
    this._lastTs = Date.now();
    this._startLoop();
  }

  _readWindowMetrics(resizeEvt = null) {
    const api = this.api;
    const sys = api.getWindowInfo ? api.getWindowInfo() : api.getSystemInfoSync ? api.getSystemInfoSync() : {};
    this.dpr = Math.min(sys.pixelRatio || 2, 2.5);
    this.screenW = (resizeEvt && resizeEvt.windowWidth) || sys.windowWidth || 375;
    this.screenH = (resizeEvt && resizeEvt.windowHeight) || sys.windowHeight || 667;
    this.safeTop = (sys.safeArea && sys.safeArea.top) || sys.statusBarHeight || 24;
    this.safeBottom = Math.max(0, this.screenH - ((sys.safeArea && sys.safeArea.bottom) || this.screenH));

    let menuRect = null;
    try {
      if (typeof api.getMenuButtonBoundingClientRect === 'function') {
        menuRect = api.getMenuButtonBoundingClientRect();
      }
    } catch {}
    this.menuTop = menuRect && menuRect.top > 0 ? menuRect.top : this.safeTop + 6;
    this.menuHeight = menuRect && menuRect.height > 0 ? menuRect.height : 32;
    this.menuBottom = menuRect && menuRect.bottom > 0 ? menuRect.bottom : this.menuTop + this.menuHeight;
    this.menuLeft = menuRect && menuRect.left > 0 ? menuRect.left : this.screenW - 96;
  }

  _recalcPlayMetrics(showL1Notice = false) {
    this._l1NoticeReserved = Boolean(showL1Notice);
    this.headerHeight = this.menuBottom + 44;
    this.musicBarHeight = 36;
    this.boardTop = this.headerHeight + this.musicBarHeight;
    this.dockHeight = 56;
    const hasBannerAd = Boolean(this.adManager && this.adManager.isEnabled() && this.adManager.config.bannerUnitId);
    const l1NoticeReserve = this._l1NoticeReserved ? 34 : 0;
    this.bannerReserve = hasBannerAd ? Math.max(66, l1NoticeReserve) : Math.max(10, l1NoticeReserve);
    this.boardHeight = Math.max(
      210,
      this.screenH - this.boardTop - this.dockHeight - this.bannerReserve - this.safeBottom
    );
  }

  _onWindowResize(res) {
    this._readWindowMetrics(res);
    this.mainCanvas.width = Math.floor(this.screenW * this.dpr);
    this.mainCanvas.height = Math.floor(this.screenH * this.dpr);
    this._recalcPlayMetrics(this._l1NoticeReserved);
    if (this.engine) {
      this.engine.resize(this.screenW, this.boardHeight, this.dpr);
    }
    if (this.adManager && typeof this.adManager.resizeBanner === 'function') {
      this.adManager.resizeBanner(this.screenW, this.screenH, this.safeBottom);
    }
    this._syncGameClubPosition();
    this._dirty = true;
  }

  _getHomeLayout(W = this.screenW, H = this.screenH) {
    return computeHomeLayout(W, H, this.menuBottom, this.safeBottom);
  }

  _syncGameClubPosition() {
    if (!this.social) return;
    const lay = this._getHomeLayout();
    if (lay.fits) {
      this.social.initGameClubButton(lay.club);
      this.social.setGameClubVisible(this.screen === 'home' && !this.modal);
    } else {
      this.social.setGameClubVisible(false);
    }
  }

  _scheduleIdlePrewarm() {
    if (this._prewarmTimer) {
      clearTimeout(this._prewarmTimer);
      this._prewarmTimer = null;
    }
    if (!this.engine) return;
    const jInfo = this.engine.getJourneyContinueInfo();
    const idx = jInfo.levelIdx;
    const key = `${jInfo.mode}:${idx}`;
    if (this._prewarmedKey === key) return;
    this._prewarmTimer = setTimeout(() => {
      this._prewarmTimer = null;
      if (this._stopped || this.screen !== 'home') return;
      try {
        prewarmLevel(jInfo.mode, idx);
        this._prewarmedKey = key;
      } catch {}
    }, 180);
  }

  get _dirty() {
    return this._dirtyFlag;
  }

  set _dirty(val) {
    const next = Boolean(val);
    this._dirtyFlag = next;
    if (next && !this._inTick && !this._stopped && !this._hidden && this._tickBound) {
      this.wakeLoop();
    }
  }

  _cancelLoop() {
    if (!this._rafId) return;
    const id = this._rafId;
    this._rafId = 0;
    if (this._rafUsesTimeout) {
      clearTimeout(id);
    } else if (typeof cancelAnimationFrame === 'function') {
      try {
        cancelAnimationFrame(id);
      } catch {}
    }
  }

  shouldRunLoop() {
    if (this._stopped || this._hidden) return false;
    if (this._dirtyFlag) return true;
    if (this._heartBreakAnim || this._shieldBreakAnim || this._preChargeAnim) return true;
    if (this.screen === 'play' && !this.modal && !this.engine.paused) return true;
    if (this.screen === 'play' && this.modal && this.modal.type === 'victory') {
      const hasFx = Boolean(this.engine.state?.effects && this.engine.state.effects.length > 0);
      if (hasFx || this._victoryAnimAge < 0.65) return true;
    }
    if (this.modal && this.modal.type === 'rank') return true;
    if (this.modal && this.modal.type === 'stats' && this._statsTab === 'calendar') return true;
    return false;
  }

  wakeLoop(markDirty = false) {
    if (markDirty) this._dirtyFlag = true;
    if (this._stopped || this._hidden || this._rafId || !this._tickBound) return;
    if (!this.shouldRunLoop()) return;
    this._lastTs = Date.now();
    this._rafId = this._raf(this._tickBound);
  }

  _startLoop() {
    this._rafUsesTimeout = typeof requestAnimationFrame !== 'function';
    this._raf = this._rafUsesTimeout ? (fn) => setTimeout(fn, 16) : requestAnimationFrame;
    this._tickBound = () => {
      this._rafId = 0;
      if (this._stopped || this._hidden) return;
      this._inTick = true;
      try {
        const now = Date.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTs) / 1000));
        this._lastTs = now;

        const playingActive = this.screen === 'play' && !this.modal && !this.engine.paused;
        const victoryEffects =
          this.screen === 'play' &&
          this.modal &&
          this.modal.type === 'victory' &&
          this.engine.state.effects &&
          this.engine.state.effects.length > 0;

        if (playingActive || victoryEffects) {
          this.engine.step(dt, now / 1000);
          // 🔋 棋盘处于空闲降帧时不重绘整屏（HUD 变化由 onHud 单独置脏），小游戏端同样省电
          if (this.engine.lastFrameRendered !== false) this._dirty = true;
        }

        // 有限帧微动效：播完自动停帧省电
        if (this._heartBreakAnim) {
          this._heartBreakAnim.age += dt;
          if (this._heartBreakAnim.age >= this._heartBreakAnim.dur) {
            this._heartBreakAnim = null;
          }
          this._dirtyFlag = true;
        }
        if (this._shieldBreakAnim) {
          this._shieldBreakAnim.age += dt;
          if (this._shieldBreakAnim.age >= this._shieldBreakAnim.dur) {
            this._shieldBreakAnim = null;
          }
          this._dirtyFlag = true;
        }
        if (this._preChargeAnim) {
          this._preChargeAnim.age += dt;
          if (this._preChargeAnim.age >= this._preChargeAnim.dur) {
            this._preChargeAnim = null;
          }
          this._dirtyFlag = true;
        }
        if (this.modal && this.modal.type === 'victory' && this._victoryAnimAge < 0.65) {
          this._victoryAnimAge = Math.min(0.65, this._victoryAnimAge + dt);
          this._dirtyFlag = true;
        }

        if (this.toast && now >= this.toast.until) {
          this.toast = null;
          this._dirtyFlag = true;
        }

        // 好友榜弹窗打开时 ~12fps 同步子域；月度手账打开时 1fps 更新 UTC+8 倒计时；静态首页与结算页零空转
        const rankNeedSync = this.modal && this.modal.type === 'rank' && now - this._lastRankDrawTs >= 85;
        if (rankNeedSync) {
          this._lastRankDrawTs = now;
          this._dirtyFlag = true;
        }
        const calNeedTick =
          this.modal && this.modal.type === 'stats' && this._statsTab === 'calendar' && now - this._lastCalClockTs >= 1000;
        if (calNeedTick) {
          this._lastCalClockTs = now;
          this._dirtyFlag = true;
        }

        if (this._dirtyFlag) {
          this._dirtyFlag = false;
          this._render();
        }
      } finally {
        this._inTick = false;
      }
      if (this.shouldRunLoop()) {
        this._rafId = this._raf(this._tickBound);
      }
    };
    this.wakeLoop(true);
  }

  _clearVictorySongPreviewTimer() {
    if (this._victorySongPreviewTimer) {
      clearTimeout(this._victorySongPreviewTimer);
      this._victorySongPreviewTimer = null;
    }
  }

  _clearToastExpireTimer() {
    if (this._toastExpireTimer) {
      clearTimeout(this._toastExpireTimer);
      this._toastExpireTimer = null;
    }
  }

  stop() {
    this._stopped = true;
    this._clearVictorySongPreviewTimer();
    this._clearToastExpireTimer();
    if (this._prewarmTimer) {
      clearTimeout(this._prewarmTimer);
      this._prewarmTimer = null;
    }
    this._cancelLoop();
    this.audio?.stopRecital();
    this.audio?.stopAmbient();
    this.engine?._clearTimers();
    this.social?.destroy();
    this.adManager?.destroy();
  }

  _markDirty() {
    this._dirty = true;
  }

  _showToast(text, ms = 2200) {
    this._clearToastExpireTimer();
    this.toast = { text, until: Date.now() + ms };
    this._toastExpireTimer = setTimeout(() => {
      this._toastExpireTimer = null;
      if (this._stopped) return;
      if (this.toast && Date.now() >= this.toast.until) {
        this.toast = null;
        this._dirty = true;
      }
    }, Math.max(50, ms) + 30);
    this._dirty = true;
  }

  _returnHome() {
    const wasPlaying = this.screen === 'play';
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    if (this.screen === 'play' && (!this.modal || this.modal.type !== 'tower_boon')) {
      this.engine.abandonCurrentLevel('return_home');
    }
    // 修复 B1：退回首页清除 _lastHandledLaunchKey，允许再次从同一分享卡片二进！
    this._lastHandledLaunchKey = '';
    this.screen = 'home';
    this.modal = null;
    this.engine.setPaused(true);
    this._scheduleIdlePrewarm();
    if (wasPlaying) {
      const seasonSt = this.engine.getSeasonState();
      if (seasonSt && seasonSt.pendingSettlement) {
        this.modal = { type: 'season_settlement', data: { settlement: seasonSt.pendingSettlement } };
      } else {
        const preview = this.engine.getTomorrowPreview();
        if (preview && preview.shouldShowOnHome) {
          this.engine.markTomorrowPreviewSeen();
          this.modal = { type: 'tomorrow_preview', data: preview };
        }
      }
    }
    this._dirty = true;
  }

  _enterPlayMode(mode, idxOrSpec, options = {}) {
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    const ok = this.engine.startLevel(mode, idxOrSpec, options);
    if (!ok) {
      if (this.modal && this.modal.type === 'ticket_refill') {
        this.screen = 'home';
        this.engine.setPaused(true);
        this._dirty = true;
      }
      return false;
    }
    const snap = this.engine.getHudSnapshot();
    this.hud = snap;
    if (Boolean(snap.showL1HealthNotice) !== this._l1NoticeReserved) {
      this._recalcPlayMetrics(Boolean(snap.showL1HealthNotice));
      this.engine.resize(this.screenW, this.boardHeight, this.dpr);
    }
    if (snap.preChargeApplied > 0) {
      this._preChargeAnim = { age: 0, dur: 0.45 };
    }
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
    return true;
  }

  /** 统一的「进入某玩法」入口（结算页解锁卡 / 首页共用） */
  _launchModeById(id) {
    this.modal = null;
    if (id === 'season') return this._openSeasonModal();
    if (id === 'relay') return this._enterRelay(() => this.engine.startRelay());
    if (id === 'tower') return this._enterTowerMode();
    if (id === 'custom') {
      this.screen = 'play';
      return this._openLevelsModal('custom');
    }
    if (id === 'daily' || id === 'rush' || id === 'weekly' || id === 'endgame') return this._enterPlayMode(id, 0);
    return this._enterPlayMode(id, this.engine.getSavedLevelIdx(id));
  }

  /** 👥 进入群接龙（发起或接棒），fn 返回引擎 startRelay / joinRelay 的结果 */
  _enterRelay(fn) {
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    const ok = typeof fn === 'function' ? fn() : this.engine.startRelay();
    if (ok === false) {
      if (!this.engine.state || !this.engine.state.relay) this.screen = 'home';
      this._dirty = true;
      return false;
    }
    this.hud = this.engine.getHudSnapshot();
    if (Boolean(this.hud.showL1HealthNotice) !== this._l1NoticeReserved) {
      this._recalcPlayMetrics(Boolean(this.hud.showL1HealthNotice));
      this.engine.resize(this.screenW, this.boardHeight, this.dpr);
    }
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
    return true;
  }

  /** 👥 群接龙分享卡：标题按棒次/结果动态生成，query 携带完整落子历史 */
  _buildRelaySharePayload(payload = null) {
    const opts = (payload && payload.shareOpts) || this.engine.getRelayShareOpts();
    if (!opts) return null;
    let imageUrl = 'assets/share-cover.jpg';
    try {
      const visual = this._buildShareVisualData(null, { mode: 'custom' });
      visual.modeTitle = '群接龙破阵';
      visual.levelLabel = `第 ${opts.rpc + (opts.rst === 'a' ? 1 : 0)} 棒 · 共享❤${opts.rlv}`;
      if (!this._shareCanvas) this._shareCanvas = this.api.createCanvas();
      drawShareCard(this._shareCanvas, visual);
      if (typeof this._shareCanvas.toTempFilePathSync === 'function') {
        imageUrl = this._shareCanvas.toTempFilePathSync({
          x: 0,
          y: 0,
          width: 750,
          height: 600,
          destWidth: 500,
          destHeight: 400,
          fileType: 'jpg',
          quality: 0.85,
        });
      }
    } catch {}
    const title = formatShareTitle({
      mode: 'relay',
      relayTurns: opts.rpc,
      relayLives: opts.rlv,
      relayStatus: opts.rst === 'd' ? 'done' : opts.rst === 'f' ? 'failed' : 'active',
    });
    const query = encodeShareQuery(opts);
    this.engine.analytics.track('share_click', { mode: 'relay', levelNum: opts.rpc, hasVictory: opts.rst === 'd' }, this.engine.save);
    return { title, query, imageUrl };
  }

  _shareRelay(payload = null) {
    const relay = this.engine.state && this.engine.state.relay;
    if (!payload && relay && relay.role === 'active' && relay.turnMoves > 0) {
      this._showToast('👥 先点「交棒」结束本棒，再发到群里接力', 2200);
      return null;
    }
    const sharePayload = this._buildRelaySharePayload(payload);
    if (sharePayload && this.api && typeof this.api.shareAppMessage === 'function') {
      this.api.shareAppMessage(sharePayload);
    }
    return sharePayload;
  }

  _enterTowerMode() {
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    const towerSt = this.engine.getTowerState();
    const ok = this.engine.startTowerRun({ resume: Boolean(towerSt.activeRun) });
    if (!ok) {
      if (this.modal && this.modal.type === 'ticket_refill') {
        this.screen = 'home';
        this.engine.setPaused(true);
        this._dirty = true;
      }
      return false;
    }
    this.hud = this.engine.getHudSnapshot();
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
    return true;
  }

  _onChooseTowerBlessing(blessingId) {
    const res = this.engine.chooseTowerBlessing(blessingId);
    if (res && res.ok) {
      this.modal = null;
      this.screen = 'play';
      this.engine.setPaused(false);
      this.hud = this.engine.getHudSnapshot();
      this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
      this._dirty = true;
    }
  }

  _onRerollTowerBlessings() {
    const res = this.engine.rerollTowerBlessings();
    if (res && res.ok && this.modal && this.modal.type === 'tower_boon') {
      this.modal.data.choices = res.choices;
      this.modal.data.rerollsLeft = res.rerollsLeft;
      if (Array.isArray(res.synergies)) this.modal.data.synergies = res.synergies;
      this._dirty = true;
    }
  }

  _retryEndgameWithHint() {
    const run = (source) => {
      this._clearVictorySongPreviewTimer();
      this.audio.stopRecital();
      this.screen = 'play';
      this.engine.setPaused(false);
      const ok = this.engine.retryEndgameWithOpeningHint({ source });
      if (ok) {
        this.modal = null;
        this.hud = this.engine.getHudSnapshot();
        this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
      }
      this._dirty = true;
    };
    if (this.adManager.hasRewardedAd()) {
      this.adManager.showRewardedVideo('endgame_hint_retry').then((r) => {
        if (r.rewarded) run(r.source);
        else if (r.error === 'fallback_limit') run('coins');
        else if (r.reason !== 'busy') this._showToast('完整观看视频即可亮起残局首步破阵思路');
        this._dirty = true;
      });
    } else {
      run('coins');
    }
  }

  _openSeasonModal(defaultTab = 'lobby') {
    this.engine.setPaused(true);
    const st = this.engine.getSeasonState();
    if (st && st.pendingSettlement) {
      this.modal = { type: 'season_settlement', data: { settlement: st.pendingSettlement } };
    } else {
      this.modal = { type: 'season', data: { tab: defaultTab } };
    }
    this._dirty = true;
  }

  _startSeasonMatch() {
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    const ok = this.engine.startSeasonMatch();
    if (!ok) {
      this.screen = 'home';
      this._dirty = true;
      return false;
    }
    this.hud = this.engine.getHudSnapshot();
    if (Boolean(this.hud.showL1HealthNotice) !== this._l1NoticeReserved) {
      this._recalcPlayMetrics(Boolean(this.hud.showL1HealthNotice));
      this.engine.resize(this.screenW, this.boardHeight, this.dpr);
    }
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
    return true;
  }

  _onClaimSeasonMilestone(milestoneId) {
    this.engine.claimSeasonMilestone(milestoneId);
    this.hud = this.engine.getHudSnapshot();
    this._dirty = true;
  }

  _onAckSeasonSettlement() {
    this.engine.acknowledgeSeasonSettlement();
    this.hud = this.engine.getHudSnapshot();
    this.modal = { type: 'season', data: { tab: 'lobby' } };
    this._uploadCloudScoreIfAuthorized();
    this._dirty = true;
  }

  _shareSeasonPoster(seasonResultData = null) {
    const st = this.engine.getSeasonState();
    const rk = (seasonResultData && seasonResultData.nextRank) || st.rank;
    return this._shareVictoryPoster(seasonResultData, {
      mode: 'season',
      seasonLabel: `${st.meta.code} · ${rk.badge}${rk.shortLabel}`,
      isHelpRequest: false,
    });
  }

  _openTicketRefillModal(payload = {}) {
    this.engine.setPaused(true);
    this.modal = {
      type: 'ticket_refill',
      data: {
        mode: payload.mode || 'season',
        lastRefill: null,
      },
    };
    this._dirty = true;
  }

  _onRefillTicketsByAd() {
    if (!this.adManager.hasRewardedAd()) {
      this._onRefillTicketsByCoins();
      return;
    }
    this.adManager.showRewardedVideo('refill_tickets').then((r) => {
      if (r.rewarded) {
        const res = this.engine.grantTicketRefill({ source: r.source });
        if (res && res.ok && this.modal && this.modal.type === 'ticket_refill') {
          this.modal.data.lastRefill = res;
        }
        this.hud = this.engine.getHudSnapshot();
      } else if (r.error === 'fallback_limit') {
        this._showToast('广告加载受限，可用 20♪ 音符币直接补给', 2200);
      } else if (r.reason !== 'busy') {
        this._showToast('完整观看视频后即可获赠 +2 次机会与奇遇锦囊');
      }
      this._dirty = true;
    });
  }

  _onRefillTicketsByCoins() {
    const res = this.engine.grantTicketRefill({ source: 'coins' });
    if (res && res.ok && this.modal && this.modal.type === 'ticket_refill') {
      this.modal.data.lastRefill = res;
    }
    this.hud = this.engine.getHudSnapshot();
    this._dirty = true;
  }

  _continuePendingModeAfterRefill(mode = 'season') {
    this.modal = null;
    if (mode === 'tower') return this._enterTowerMode();
    if (mode === 'rush') return this._enterPlayMode('rush', 0);
    return this._startSeasonMatch();
  }

  _onSeasonEmergencyShield(resultData) {
    const applyShield = (source) => {
      const res = this.engine.redeemSeasonEmergencyShield({ source });
      if (res && res.ok) {
        resultData._shieldRedeemed = true;
        resultData.canEmergencyShield = false;
        resultData.nextRank = res.nextRank;
        resultData.starDelta = 0;
        resultData.shieldCardUsed = true;
        resultData.promoEvent = res.restoredPromo ? 'protected' : '';
        this.hud = this.engine.getHudSnapshot();
        this._uploadCloudScoreIfAuthorized();
      }
      this._dirty = true;
    };
    if (this.adManager.hasRewardedAd()) {
      this.adManager.showRewardedVideo('season_emergency_shield').then((r) => {
        if (r.rewarded) applyShield(r.source);
        else if (r.error === 'fallback_limit') applyShield('coins');
        else if (r.reason !== 'busy') this._showToast('完整观看视频即可挽回本局赛季星');
        this._dirty = true;
      });
    } else {
      applyShield('coins');
    }
  }

  _onSeasonDoubleReward(resultData) {
    if (!this.adManager.hasRewardedAd()) return;
    this.adManager.showRewardedVideo('season_double_reward').then((r) => {
      if (r.rewarded) {
        const res = this.engine.claimDoubleSeasonReward({ source: r.source });
        if (res && res.ok) {
          resultData._doubleClaimed = true;
          resultData.canDoubleReward = false;
          resultData.coinsEarned = (resultData.coinsEarned || 0) + res.extraCoins;
          resultData.braveryDelta = (resultData.braveryDelta || 0) + res.extraBravery;
          resultData.braveryAfter = res.braveryAfter;
          resultData.braveryCap = res.braveryCap;
          resultData.nextRank = res.nextRank;
          if (res.bonusStarTriggered) {
            resultData.starDelta = (resultData.starDelta || 0) + 1;
            resultData.braveryBonusStar = true;
          } else if (res.enteredPromo) {
            resultData.promoEvent = 'entered';
          }
          this.hud = this.engine.getHudSnapshot();
          this._uploadCloudScoreIfAuthorized();
        }
      } else if (r.reason !== 'busy') {
        this._showToast('完整观看视频即可双倍领取勇者积分与音符币');
      }
      this._dirty = true;
    });
  }

  _restartCurrentLevel() {
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    this.engine.restartCurrentLevel('restart');
    this.hud = this.engine.getHudSnapshot();
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
  }

  _handleLaunchOptions(opts, isInitialLaunch = false) {
    if (opts && opts.shareTicket) {
      this._activeShareTicket = String(opts.shareTicket);
      this._hasNewGroupTicket = true;
    }
    const parsed = parseShareQuery(opts, { todayKey: getTodayKey(), weekKey: getWeekKey() });
    if (parsed.valid) {
      this._lastHandledLaunchKey = parsed.launchKey;
      if (parsed.mode === 'relay' && parsed.relay) {
        // 👥 群接龙卡片：任何进度的玩家都能接棒（不受主线解锁限制）
        this._enterRelay(() => this.engine.joinRelay(parsed));
        return;
      }
      if (parsed.mode === 'custom') {
        this._enterPlayMode('custom', parsed.customSpec, {
          isShareChallenge: Boolean(parsed.isChallenge),
          challengeMeta: parsed.challengeMeta,
        });
        return;
      }
      if (parsed.mode === 'daily' || parsed.mode === 'endgame') {
        this._enterPlayMode(parsed.mode, parsed.dateKey, {
          isShareChallenge: Boolean(parsed.isChallenge),
          challengeMeta: parsed.challengeMeta,
        });
        return;
      }
      if (parsed.mode === 'weekly') {
        this._enterPlayMode('weekly', parsed.weekKey, {
          isShareChallenge: Boolean(parsed.isChallenge),
          challengeMeta: parsed.challengeMeta,
        });
        return;
      }
      if (parsed.mode === 'tower') {
        this._enterPlayMode(
          'tower',
          { weekKey: parsed.weekKey, floor: parsed.floor },
          {
            isShareChallenge: true,
            challengeMeta: parsed.challengeMeta,
          }
        );
        return;
      }
      if (parsed.mode === 'rush') {
        this._enterPlayMode('rush', 0, {
          isShareChallenge: Boolean(parsed.isChallenge),
          challengeMeta: parsed.challengeMeta,
        });
        return;
      }
      const beyond = !this.engine.isLevelUnlocked(parsed.mode, parsed.levelIdx);
      this._enterPlayMode(parsed.mode, parsed.levelIdx, {
        isShareChallenge: beyond || Boolean(parsed.isChallenge),
        challengeMeta: parsed.challengeMeta,
      });
      return;
    }

    if (isInitialLaunch) {
      // B2 新号冷启动直入闯关之路第 1 关（顶栏留首页键 + 底栏下强制常驻 32 字健康忠告 + 隐藏游戏圈）
      if (this.engine.shouldAutoEnterFirstLevel(false)) {
        this._enterPlayMode('journey', 0, { suppressMechanicIntro: true });
        return;
      }
      this.engine.startLevel('journey', this.engine.getJourneyCleared(), { suppressMechanicIntro: true });
      this.engine.setPaused(true);
      this.screen = 'home';
      const stInit = this.engine.getSeasonState();
      if (stInit && stInit.pendingSettlement) {
        this.modal = { type: 'season_settlement', data: { settlement: stInit.pendingSettlement } };
      }
      this._scheduleIdlePrewarm();
      this._dirty = true;
    }
  }

  _getSelfRankPayload() {
    const snap = this.engine.getHudSnapshot();
    const dailyRec = snap.dailyTodayRecord;
    const towerInfo = snap.tower || this.engine.getTowerState();
    const seasonInfo = snap.season || this.engine.getSeasonState();
    return {
      cleared: this.engine.getClearedCampaignCount(),
      stars: snap.totalStars || 0,
      parCrowns: snap.totalParCrowns || 0,
      bestStreak: (snap.winStreak && snap.winStreak.best) || 0,
      bestRush: this.engine.save.bestRush || 0,
      bestRushScore: this.engine.save.bestRushScore || 0,
      monthTitle: cleanCanvasText(snap.monthTitle || ''),
      dailyDate: getTodayKey(),
      dailyMoves: dailyRec ? Number(dailyRec.moves) || 0 : 0,
      dailyTime: dailyRec ? Number(dailyRec.time) || 0 : 0,
      dailyStars: dailyRec ? Number(dailyRec.stars) || 0 : 0,
      towerWeek: (towerInfo && towerInfo.weekKey) || getWeekKey(),
      towerFloor: (towerInfo && Number(towerInfo.bestFloor)) || 0,
      towerScore: (towerInfo && Number(towerInfo.bestScore)) || 0,
      towerBuild:
        (towerInfo && towerInfo.activeRun && towerInfo.activeRun.buildTitle) || '',
      seasonKey: (seasonInfo && seasonInfo.seasonKey) || getSeasonKey(),
      seasonStars: (seasonInfo && Number(seasonInfo.totalStars)) || 0,
      seasonPeakStars: (seasonInfo && Number(seasonInfo.peakStars)) || 0,
      seasonTierIdx: (seasonInfo && seasonInfo.rank && Number(seasonInfo.rank.tierIdx)) || 0,
      seasonRankLabel: cleanCanvasText((seasonInfo && seasonInfo.rank && seasonInfo.rank.fullLabel) || ''),
      seasonShortLabel: cleanCanvasText((seasonInfo && seasonInfo.rank && seasonInfo.rank.shortLabel) || ''),
      seasonBadge: cleanCanvasText((seasonInfo && seasonInfo.rank && seasonInfo.rank.badge) || ''),
      seasonWins: (seasonInfo && Number(seasonInfo.wins)) || 0,
      seasonMatches: (seasonInfo && Number(seasonInfo.matches)) || 0,
      seasonBestStreak: (seasonInfo && Number(seasonInfo.bestStreak)) || 0,
    };
  }

  /** 接入微信/抖音官方版本更新管理器，线上热修后及时提示用户重启更新 */
  _checkAppUpdate() {
    const api = this.api;
    if (!api || typeof api.getUpdateManager !== 'function') return;
    try {
      const updateManager = api.getUpdateManager();
      if (!updateManager) return;
      if (typeof updateManager.onCheckForUpdate === 'function') {
        updateManager.onCheckForUpdate(() => {});
      }
      if (typeof updateManager.onUpdateReady === 'function') {
        updateManager.onUpdateReady(() => {
          if (typeof api.showModal === 'function') {
            api.showModal({
              title: '发现新版本',
              content: '《箭弦清音》新版本已下载完成，是否立即重启更新体验最新内容？',
              confirmText: '立即更新',
              cancelText: '稍后',
              success: (res) => {
                if (res && res.confirm && typeof updateManager.applyUpdate === 'function') {
                  updateManager.applyUpdate();
                }
              },
            });
          } else if (typeof updateManager.applyUpdate === 'function') {
            updateManager.applyUpdate();
          }
        });
      }
      if (typeof updateManager.onUpdateFailed === 'function') {
        updateManager.onUpdateFailed(() => {});
      }
    } catch {}
  }

  _initOpenDataContext() {
    const api = this.api;
    if (!api || typeof api.getOpenDataContext !== 'function') return;
    try {
      this._odc = api.getOpenDataContext();
      if (this._odc && this._odc.canvas) {
        this._odc.canvas.width = 600;
        this._odc.canvas.height = 460;
      }
      setTimeout(() => {
        if (this._stopped) return;
        this._odcReady = true;
        try {
          if (this._odc && typeof this._odc.postMessage === 'function') {
            const curTheme = THEMES[this.engine.save.theme] || THEMES.classic;
            this._odc.postMessage({
              type: 'init',
              tab: this._rankTab,
              scope: this._rankScope,
              shareTicket: this._activeShareTicket,
              todayKey: getTodayKey(),
              weekKey: getWeekKey(),
              seasonKey: getSeasonKey(),
              authState: this._rankAuth.status,
              themeDark: Boolean(curTheme && curTheme.isDark),
              themeStarry: Boolean(curTheme && curTheme.id === 'starry'),
              self: this._getSelfRankPayload(),
            });
          }
        } catch {}
      }, 220);
    } catch {
      this._odc = null;
    }
  }

  _uploadCloudScoreIfAuthorized(onComplete = null, victoryData = null) {
    const api = this.api;
    if (!api || typeof api.setUserCloudStorage !== 'function') {
      if (onComplete) onComplete(false);
      return;
    }
    if (this._rankAuth.status === 'granted') {
      this._uploadCloudScore(onComplete, victoryData);
      return;
    }
    if (typeof api.getSetting === 'function') {
      try {
        api.getSetting({
          success: (res) => {
            const auth = (res && res.authSetting) || {};
            if (auth['scope.WxFriendInteraction'] === true) {
              this._rankAuth.status = 'granted';
              this._rankAuth.scopeState = true;
              this._uploadCloudScore(onComplete, victoryData);
            } else if (onComplete) {
              onComplete(false);
            }
          },
          fail: () => {
            if (onComplete) onComplete(false);
          },
        });
        return;
      } catch {}
    }
    if (onComplete) onComplete(false);
  }

  _uploadCloudScore(onComplete = null, victoryData = null) {
    const api = this.api;
    if (!api || typeof api.setUserCloudStorage !== 'function') {
      if (onComplete) onComplete(false);
      return;
    }
    const info = this._getSelfRankPayload();
    const todayKey = getTodayKey();
    const weekKey = info.towerWeek || getWeekKey();
    const seasonKey = info.seasonKey || getSeasonKey();
    const nowSec = Math.floor(Date.now() / 1000);
    const kvList = [
      {
        key: 'arrowchime_score',
        value: JSON.stringify({
          wxgame: { score: info.cleared, update_time: nowSec },
          cleared: info.cleared,
          stars: info.stars,
          parCrowns: info.parCrowns,
          bestStreak: info.bestStreak,
          bestRush: info.bestRush,
          bestRushScore: info.bestRushScore,
          monthTitle: cleanCanvasText(info.monthTitle || ''),
          towerFloor: info.towerFloor,
          towerScore: info.towerScore,
          towerWeek: weekKey,
          seasonKey: info.seasonMatches > 0 || info.seasonStars > 0 ? seasonKey : '',
          seasonBadge: info.seasonMatches > 0 || info.seasonStars > 0 ? info.seasonBadge : '',
          seasonShort: info.seasonMatches > 0 || info.seasonStars > 0 ? info.seasonShortLabel : '',
        }),
      },
    ];
    if (info.seasonMatches > 0 || info.seasonStars > 0) {
      const wr = info.seasonMatches > 0 ? Math.round((info.seasonWins / info.seasonMatches) * 100) : 0;
      kvList.push({
        key: 'arrowchime_season',
        value: JSON.stringify({
          season: seasonKey,
          totalStars: info.seasonStars,
          peakStars: info.seasonPeakStars,
          tierIdx: info.seasonTierIdx,
          badge: info.seasonBadge,
          rankLabel: info.seasonRankLabel,
          shortLabel: info.seasonShortLabel,
          wins: info.seasonWins,
          matches: info.seasonMatches,
          bestStreak: info.seasonBestStreak,
          wxgame: { score: info.seasonStars * 10000 + wr * 100 + Math.min(99, info.seasonWins), update_time: nowSec },
        }),
      });
    }
    if (info.dailyMoves > 0 || (victoryData && victoryData.mode === 'daily')) {
      const dm = info.dailyMoves || (victoryData ? Number(victoryData.moves) || 0 : 0);
      const dt = info.dailyTime || (victoryData ? Number((victoryData.elapsedSec || 0).toFixed(1)) : 0);
      const ds = info.dailyStars || (victoryData ? Number(victoryData.stars) || 3 : 3);
      if (dm > 0) {
        kvList.push({
          key: 'arrowchime_daily',
          value: JSON.stringify({
            date: todayKey,
            moves: dm,
            time: dt,
            stars: ds,
            wxgame: {
              score: Math.max(1, 10000 - dm * 10 - Math.min(9, Math.floor(dt / 10))),
              update_time: nowSec,
            },
          }),
        });
      }
    }
    const tFloor = Math.max(
      info.towerFloor,
      victoryData && victoryData.mode === 'tower' ? Number(victoryData.floor || victoryData.towerFloor || 0) || 0 : 0
    );
    const tScore = Math.max(
      info.towerScore,
      victoryData && victoryData.mode === 'tower' ? Number(victoryData.score || 0) || 0 : 0
    );
    if (tFloor > 0) {
      kvList.push({
        key: 'arrowchime_tower',
        value: JSON.stringify({
          week: weekKey,
          floor: tFloor,
          score: tScore,
          build: cleanCanvasText(info.towerBuild || (victoryData && victoryData.buildTitle) || ''),
          wxgame: { score: tFloor * 10000 + tScore, update_time: nowSec },
        }),
      });
    }
    let finished = false;
    const done = (ok) => {
      if (finished) return;
      finished = true;
      if (onComplete) onComplete(Boolean(ok));
    };
    try {
      api.setUserCloudStorage({
        KVDataList: kvList,
        success: () => done(true),
        fail: () => done(false),
        complete: () => done(true),
      });
    } catch {
      done(false);
    }
  }

  _classifyWeChatAuthError(err) {
    const raw = err && err.errMsg ? String(err.errMsg) : typeof err === 'string' ? err : '';
    const low = raw.toLowerCase();
    if (
      low.indexOf('not declared') !== -1 ||
      low.indexOf('go to mp') !== -1 ||
      low.indexOf('no privacy') !== -1 ||
      low.indexOf('official popup') !== -1 ||
      low.indexOf('112') !== -1
    ) {
      return { kind: 'privacy_undeclared', raw };
    }
    if (low.indexOf('privacy') !== -1) {
      return { kind: 'need_privacy', raw };
    }
    return { kind: 'scope_denied', raw };
  }

  _applyRankAuthState(status, errMsg = '', extra = {}) {
    this._rankAuth = {
      ...this._rankAuth,
      ...extra,
      status,
      errMsg: errMsg ? cleanCanvasText(errMsg) : '',
    };
    if (this.modal && this.modal.type === 'rank') {
      this.modal.data.authState = status;
      this.modal.data.authErrMsg = this._rankAuth.errMsg;
      this.modal.data.authDenied = status !== 'granted' && status !== 'checking' && status !== 'unsupported';
      this.modal.data.self = this._getSelfRankPayload();
    }
    this._dirty = true;
  }

  _postShowFriendRank(opts = {}) {
    const selfInfo = this._getSelfRankPayload();
    if (this.modal && this.modal.type === 'rank') {
      this.modal.data.self = selfInfo;
      this.modal.data.authState = this._rankAuth.status;
    }
    const wasFresh = !this._odc;
    if (!this._odc) this._initOpenDataContext();
    const curTheme = THEMES[this.engine.save.theme] || THEMES.classic;
    const payload = {
      type: 'show_friend_rank',
      tab: this._rankTab,
      scope: this._rankScope,
      shareTicket: this._activeShareTicket,
      todayKey: getTodayKey(),
      weekKey: getWeekKey(),
      seasonKey: getSeasonKey(),
      authState: this._rankAuth.status,
      errMsg: this._rankAuth.errMsg,
      themeDark: Boolean(curTheme && curTheme.isDark),
      themeStarry: Boolean(curTheme && curTheme.id === 'starry'),
      forceRefreshSelf: Boolean(opts.forceRefreshSelf),
      forceFetch: Boolean(opts.forceFetch),
      self: selfInfo,
    };
    const send = () => {
      try {
        if (this._odc && typeof this._odc.postMessage === 'function') {
          this._odc.postMessage(payload);
        }
      } catch {}
    };
    send();
    // 仅在开放数据域刚冷启动未就绪时补发一次，避免已就绪时双次请求闪烁
    if (wasFresh || !this._odcReady) {
      setTimeout(() => {
        if (!this._stopped && this.modal && this.modal.type === 'rank') {
          this._odcReady = true;
          send();
        }
      }, 320);
    }
  }

  _syncCloudRecordsAndShowRank(opts = {}) {
    const forceRefreshSelf = Boolean(opts.forceRefreshSelf);
    const forceFetch = opts.forceFetch !== false;
    this._uploadCloudScore(() => {
      // 给微信云托管 120ms 索引缓冲，确保刚上传的闯关/每日/试炼塔记录立即体现在好友榜中
      setTimeout(() => {
        if (this._stopped || !this.modal || this.modal.type !== 'rank') return;
        this._postShowFriendRank({ forceRefreshSelf, forceFetch });
      }, 120);
    });
  }

  _ensureFriendRankAuth(opts = {}) {
    const api = this.api;
    const interactive = Boolean(opts.interactive);
    const forceFetch = Boolean(opts.forceFetch);

    if (!api || typeof api.getOpenDataContext !== 'function') {
      this._applyRankAuthState('unsupported');
      this._postShowFriendRank({ forceFetch });
      return;
    }

    const checkScopeStep = () => {
      if (typeof api.getSetting !== 'function') {
        this._applyRankAuthState('granted', '', { scopeState: true });
        this._syncCloudRecordsAndShowRank({ forceRefreshSelf: true, forceFetch: true });
        return;
      }
      api.getSetting({
        success: (res) => {
          const auth = (res && res.authSetting) || {};
          const scopeVal = auth['scope.WxFriendInteraction'];
          if (scopeVal === true) {
            this._applyRankAuthState('granted', '', { scopeState: true });
            this._syncCloudRecordsAndShowRank({ forceRefreshSelf: true, forceFetch: true });
            return;
          }
          if (scopeVal === false) {
            this._applyRankAuthState('scope_denied', '', { scopeState: false });
            this._postShowFriendRank();
            return;
          }
          // scopeVal === undefined：系统从未弹出过好友关系授权框，绝不能跳去空白的 openSetting！
          if (interactive && typeof api.authorize === 'function') {
            api.authorize({
              scope: 'scope.WxFriendInteraction',
              success: () => {
                this._applyRankAuthState('granted', '', { scopeState: true });
                this._showToast('授权成功，正在同步全部好友与战绩记录...');
                this._syncCloudRecordsAndShowRank({ forceRefreshSelf: true, forceFetch: true });
              },
              fail: (err) => {
                const cls = this._classifyWeChatAuthError(err);
                if (cls.kind === 'privacy_undeclared' || cls.kind === 'need_privacy') {
                  this._applyRankAuthState(cls.kind, cls.raw, { scopeState: undefined });
                } else {
                  // 用户在系统好友授权弹窗中点击了拒绝，此时设置页才真正记录了该开关
                  this._applyRankAuthState('scope_denied', cls.raw, { scopeState: false });
                }
                this._postShowFriendRank();
              },
            });
            return;
          }
          this._applyRankAuthState('need_scope', '', { scopeState: undefined });
          this._postShowFriendRank();
        },
        fail: () => {
          this._applyRankAuthState('granted');
          this._syncCloudRecordsAndShowRank({ forceRefreshSelf: true, forceFetch: true });
        },
      });
    };

    const runPrivacyCheck = (needPrivacy) => {
      if (needPrivacy === false) {
        checkScopeStep();
        return;
      }
      if (!interactive) {
        if (needPrivacy === true) {
          this._applyRankAuthState('need_privacy', '', { needPrivacy: true });
          this._postShowFriendRank();
          return;
        }
        checkScopeStep();
        return;
      }
      if (typeof api.requirePrivacyAuthorize === 'function') {
        try {
          api.requirePrivacyAuthorize({
            success: () => {
              this._rankAuth.needPrivacy = false;
              checkScopeStep();
            },
            fail: (err) => {
              const cls = this._classifyWeChatAuthError(err);
              const nextStatus = cls.kind === 'privacy_undeclared' ? 'privacy_undeclared' : 'need_privacy';
              this._applyRankAuthState(nextStatus, cls.raw, { needPrivacy: true });
              this._postShowFriendRank();
            },
          });
          return;
        } catch {}
      }
      checkScopeStep();
    };

    if (typeof api.getPrivacySetting === 'function') {
      try {
        api.getPrivacySetting({
          success: (res) => {
            const need = Boolean(res && res.needAuthorization);
            this._rankAuth.needPrivacy = need;
            this._rankAuth.privacyContractName = (res && res.privacyContractName) || '';
            runPrivacyCheck(need);
          },
          fail: () => runPrivacyCheck(null),
        });
        return;
      } catch {}
    }
    runPrivacyCheck(null);
  }

  _onRankAuthTap() {
    const api = this.api;
    if (!api) return;
    const status = this._rankAuth.status;

    if (status === 'scope_denied' && typeof api.openSetting === 'function') {
      api.openSetting({
        withSubscriptions: true,
        success: (res) => {
          const auth = (res && res.authSetting) || {};
          const scopeVal = auth['scope.WxFriendInteraction'];
          if (scopeVal === true) {
            this._applyRankAuthState('granted', '', { scopeState: true });
            this._showToast('已开启好友排行权限，正在同步完整战绩...');
            this._syncCloudRecordsAndShowRank({ forceRefreshSelf: true, forceFetch: true });
          } else if (scopeVal === undefined) {
            // 设置页尚无该权限开关（未曾成功发起授权），立即改为拉起隐私+系统授权弹窗
            this._ensureFriendRankAuth({ interactive: true, forceFetch: true });
          } else {
            this._applyRankAuthState('scope_denied', '', { scopeState: false });
            this._showToast('请在设置中打开「使用你的微信朋友信息」后返回', 2600);
            this._postShowFriendRank();
          }
        },
        fail: () => {
          this._ensureFriendRankAuth({ interactive: true, forceFetch: true });
        },
      });
      return;
    }

    if (status === 'privacy_undeclared') {
      const canOpenContract = typeof api.openPrivacyContract === 'function';
      if (typeof api.showModal === 'function') {
        const detail = this._rankAuth.errMsg ? `\n（${this._rankAuth.errMsg.slice(0, 60)}）` : '';
        api.showModal({
          title: '隐私保护指引待启用',
          content:
            '当前微信暂未放行「微信朋友关系」接口。请确认小游戏后台「设置-服务内容声明-用户隐私保护指引」已勾选微信朋友关系并审核通过，且已开启官方隐私授权弹窗。' +
            detail,
          confirmText: canOpenContract ? '查看协议' : '重新检测',
          cancelText: canOpenContract ? '重新检测' : '知道了',
          success: (res) => {
            if (res && res.confirm && canOpenContract) {
              api.openPrivacyContract({
                fail: () => this._ensureFriendRankAuth({ interactive: true, forceFetch: true }),
              });
            } else if ((res && !res.confirm && canOpenContract) || (res && res.confirm && !canOpenContract)) {
              this._ensureFriendRankAuth({ interactive: true, forceFetch: true });
            }
          },
        });
        return;
      }
      if (canOpenContract) {
        api.openPrivacyContract({});
        return;
      }
    }

    // need_privacy / need_scope / checking：在用户点击手势内重新拉起官方隐私弹窗与好友关系授权
    this._ensureFriendRankAuth({ interactive: true, forceFetch: true });
  }

  _refreshFriendRank() {
    if (!this.modal || this.modal.type !== 'rank') return;
    this._showToast('正在复检权限并同步全部好友排名...', 1600);
    // 统一走全链路隐私/权限复检 + 云端同步，避免主域缓存与子域状态偏差导致死锁
    this._ensureFriendRankAuth({ interactive: true, forceFetch: true });
  }

  _switchRankScope(scope) {
    const next = scope === 'group' ? 'group' : 'friend';
    if (next === 'group' && !this._activeShareTicket) {
      this._showToast('转发到微信群并从群卡片点入，即可开启本群排行榜！', 2600);
      return;
    }
    if (this._rankScope !== next) {
      this._rankScope = next;
      this._postShowFriendRank({ forceFetch: true });
      this._dirty = true;
    }
  }

  _openFriendRank(initialTab = 'campaign', initialScope = null) {
    const validTabs = ['season', 'campaign', 'daily', 'tower', 'rush'];
    this._rankTab = validTabs.includes(initialTab) ? initialTab : 'campaign';
    if (initialScope === 'group' && this._activeShareTicket) {
      this._rankScope = 'group';
      this._hasNewGroupTicket = false;
    } else if (initialScope === 'friend') {
      this._rankScope = 'friend';
      this._hasNewGroupTicket = false;
    } else if (initialScope == null && this._hasNewGroupTicket && this._activeShareTicket) {
      this._rankScope = 'group';
      this._hasNewGroupTicket = false;
    } else if (this._rankScope === 'group' && !this._activeShareTicket) {
      this._rankScope = 'friend';
    }
    const selfInfo = this._getSelfRankPayload();
    this._rankBoardRect = null;
    this._rankDrag = { active: false, lastY: 0 };
    this.modal = {
      type: 'rank',
      data: {
        authDenied: false,
        authState: 'checking',
        authErrMsg: '',
        self: selfInfo,
      },
    };
    this._applyRankAuthState('checking');
    this._ensureFriendRankAuth({ interactive: true, forceFetch: true });
  }

  _openLevelsModal(defaultTab = 'campaign') {
    const curMode = this.engine.mode;
    this._levelsJourneyBlock = null;
    if (this.engine.state && this.engine.state.journey && defaultTab === 'campaign') {
      // 主线语境下默认打开「主线」页签，按轮回放闯关之路
      this._levelsMode = 'journey';
      this._levelsChapter = 0;
    } else if (['classic', 'clear_all', 'twist', 'concert', 'echo'].includes(curMode)) {
      this._levelsMode = curMode;
      this._levelsChapter = Math.floor(this.engine.levelIdx / 10);
    } else {
      this._levelsMode = 'classic';
      this._levelsChapter = Math.floor(this.engine.getSavedLevelIdx('classic') / 10);
    }
    this._levelsTab = defaultTab;
    this.engine.setPaused(true);
    this.modal = { type: 'levels', data: {} };
    this._dirty = true;
  }

  _openStatsModal(defaultTab = 'quests') {
    const valid = ['quests', 'calendar', 'goals', 'codex', 'achievements'];
    this._statsTab = valid.includes(defaultTab) ? defaultTab : 'quests';
    this.engine.setPaused(true);
    this.modal = { type: 'stats', data: {} };
    this._dirty = true;
  }

  _openSettingsModal() {
    this.engine.setPaused(true);
    this.modal = { type: 'settings', data: {} };
    this._dirty = true;
  }

  _openAlbumModal(defaultTab = 'songs1') {
    this._albumTab = defaultTab;
    this.engine.setPaused(true);
    this.modal = { type: 'album', data: {} };
    this._dirty = true;
  }

  _closeModal() {
    this._clearVictorySongPreviewTimer();
    this.audio.stopRecital();
    if (this.modal && this.modal.type === 'rank') {
      this._closeFriendRank();
      return;
    }
    if (this.modal && this.modal.type === 'mechanic_intro') {
      this.engine.acknowledgeMechanicIntro();
    }
    this.modal = null;
    if (this.screen === 'play') {
      this.engine.setPaused(false);
    }
    this._dirty = true;
  }

  _closeFriendRank() {
    this.modal = null;
    this._rankBoardRect = null;
    this._rankDrag = { active: false, lastY: 0 };
    if (this.screen === 'play') this.engine.setPaused(false);
    try {
      if (this._odc && typeof this._odc.postMessage === 'function') {
        this._odc.postMessage({ type: 'hide_friend_rank' });
      }
    } catch {}
    this._dirty = true;
  }

  _initOfficialSocialAbilities() {
    this._syncGameClubPosition();
    this.social.preloadRecommend();
    this.social.checkRankSubscribeStatus();
    this.social.initGameRecorder();
  }

  _toggleGameRecording() {
    if (!this.social.isRecorderSupported()) {
      this._showToast('当前微信版本暂不支持对局录屏', 2200);
      return;
    }
    if (this.social.isRecording) {
      this.social.stopRecording();
      this._showToast('🎬 对局录屏已保存，通关后可一键分享视频！', 2400);
    } else if (this.social.startRecording()) {
      this._showToast('🎬 已开启对局录屏（最多 2 分钟，通关自动保存）', 2200);
    } else {
      this._showToast('暂无法开启录屏，请稍后再试', 2000);
    }
    this._dirty = true;
  }

  _shareRecordedVideo(victoryData = null) {
    const title = formatShareTitle({
      mode: victoryData?.mode || this.engine.mode,
      spec: victoryData?.spec || this.engine.state?.spec,
      victoryData,
    });
    const query = encodeShareQuery(this._buildShareQueryOpts(victoryData, {}));
    this.social.shareRecordedVideo(title, query, (res) => {
      if (!res || !res.ok) {
        this._showToast('当前环境暂不支持视频直发，已为你切换战绩海报分享', 2400);
        this._shareVictoryPoster(victoryData);
      }
    });
  }

  _shareMusicalGift(giftSpec) {
    const payload = this._buildDynamicSharePayload(null, {
      mode: 'custom',
      customSpec: giftSpec,
      isMusicalGift: true,
    });
    if (this.api && typeof this.api.shareAppMessage === 'function') {
      this.api.shareAppMessage(payload);
    }
    this._showToast('🎁 已生成音乐礼盒卡片，快发给好友拆歌听祝福！', 2400);
    return payload;
  }

  _onRecommendTap() {
    this.social.showRecommend((res) => {
      if (res && !res.ok) {
        this._showToast(
          res.reason === 'unsupported'
            ? '请升级最新版微信以体验官方推荐评价'
            : '感谢支持，可转发好友一起体验《箭弦清音》！',
          2400
        );
      }
      this._dirty = true;
    });
  }

  _onRankRemindTap() {
    this.social.requestRankSubscribe((res) => {
      if (res && res.accepted) {
        this._showToast('✓ 已开启好友超越提醒！', 2200);
      } else if (res && res.reason === 'unsupported') {
        this._showToast('当前微信版本暂不支持系统订阅提醒', 2200);
      } else {
        this._showToast('可在微信设置中随时开启排行超越提醒', 2200);
      }
      this._dirty = true;
    });
  }

  _cycleShareTag() {
    this._shareTagIdx = (this._shareTagIdx + 1) % SAFE_CHALLENGE_TAGS.length;
    this._shareTagManual = true;
    this._showToast(`🏷 战书签：${SAFE_CHALLENGE_TAGS[this._shareTagIdx]}`, 1800);
    this._dirty = true;
  }

  /** 根据真实战绩解析默认战书签（玩家未手动切换时绝不硬套第 1 条“最优步”） */
  _resolveShareTagId(victoryData = null, extra = {}) {
    if (extra.includeTag === false) return null;
    if (extra.isHelpRequest) return pickDefaultChallengeTagId({ isHelpRequest: true });
    if (victoryData) {
      return this._shareTagManual ? this._shareTagIdx : pickDefaultChallengeTagId(victoryData);
    }
    return pickDefaultChallengeTagId({});
  }

  /** 构建 share-codec 规范化参数对象（覆盖工坊/试炼塔/跨期每日每周/反杀清 help=1） */
  _buildShareQueryOpts(victoryData = null, extra = {}) {
    const snap = this.engine.getHudSnapshot();
    const mode = extra.mode || (victoryData && victoryData.mode) || snap.mode || 'classic';
    const spec = (victoryData && victoryData.spec) || snap.spec || {};
    const isHelp = Boolean(extra.isHelpRequest);
    const resolvedTagId = this._resolveShareTagId(victoryData, extra);

    const opts = {
      mode,
      level: spec.num || 1,
      floor: extra.towerFloor || (victoryData && (victoryData.floor || victoryData.towerFloor)) || snap.towerFloor || 1,
      date:
        mode === 'daily'
          ? (spec.id && spec.id.startsWith('daily-') ? spec.id.slice(6) : getTodayKey())
          : mode === 'endgame'
            ? (spec.id && spec.id.startsWith('endgame-') ? spec.id.slice(8) : getTodayKey())
            : undefined,
      week:
        mode === 'weekly'
          ? (spec.id && spec.id.startsWith('weekly-') ? spec.id.slice(7) : getWeekKey())
          : mode === 'tower'
            ? (victoryData && victoryData.weekKey) || spec.weekKey || getWeekKey()
            : undefined,
      customSpec: mode === 'custom' ? extra.customSpec || this.engine.customSpec || spec : undefined,
      song: extra.customSpec?.giftSongId || spec.giftSongId || undefined,
      gift: extra.customSpec?.giftMsgId ?? spec.giftMsgId ?? undefined,
      tag: resolvedTagId,
    };

    if (isHelp) {
      opts.help = true;
    } else if (victoryData && Number(victoryData.moves) > 0) {
      // 反杀/普通通关均写入我方真实步数并明确清 help=1
      opts.fm = victoryData.moves;
      opts.fs = victoryData.stars || 3;
      opts.ft = Number((victoryData.elapsedSec || 0).toFixed(1));
      opts.help = false;
    }
    return opts;
  }

  /** 构建 U1 真实箭阵分享卡 / 海报绘制数据 */
  _buildShareVisualData(victoryData = null, extra = {}) {
    const snap = this.engine.getHudSnapshot();
    const mode = extra.mode || (victoryData && victoryData.mode) || snap.mode || 'classic';
    const spec = (victoryData && victoryData.spec) || snap.spec || {};
    const isHelp = Boolean(extra.isHelpRequest);
    const towerSt = snap.tower || this.engine.getTowerState();
    const towerFloor =
      extra.towerFloor || (victoryData && (victoryData.floor || victoryData.towerFloor)) || snap.towerFloor || 1;
    const buildTitle =
      extra.buildTitle ||
      (victoryData && (victoryData.buildTitle || victoryData.towerBuild)) ||
      towerSt.activeRun?.buildTitle ||
      '';
    const blessings = (victoryData && victoryData.blessings) || snap.towerBlessings || [];

    return {
      mode,
      shape: snap.shape,
      spec,
      initialBoard: (victoryData && victoryData.initialBoard) || snap.initialBoard || null,
      modeTitle: extra.mode === 'season' ? '清音赛季排位' : snap.modeInfo?.title || '解救蓝箭',
      levelLabel:
        extra.seasonLabel ||
        formatShareLevelLabel({ mode, spec, towerFloor, rushStage: victoryData?.rushStage }),
      stars: victoryData ? victoryData.stars || 3 : 3,
      moves: victoryData ? victoryData.moves : snap.moves,
      parMoves: victoryData ? victoryData.parMoves : snap.parMoves,
      elapsedSec: victoryData ? victoryData.elapsedSec || 0 : 0,
      maxCombo: victoryData ? victoryData.maxCombo || 1 : Math.max(1, snap.maxCombo),
      totalCleared: this.engine.getClearedCampaignCount(),
      totalArrows: snap.totalArrows,
      songName: (victoryData && victoryData.songName) || snap.songName,
      fingerprint: (victoryData && victoryData.fingerprint) || snap.fingerprint,
      isHelpRequest: isHelp,
      friendMoves: isHelp ? null : snap.challengeMeta?.friendMoves || null,
      towerFloor: mode === 'tower' ? towerFloor : null,
      buildTitle: mode === 'tower' ? buildTitle : '',
      blessings,
      blessingCount: Array.isArray(blessings) ? blessings.length : 0,
      concertGrade: victoryData ? victoryData.concertGrade : null,
      achievedPar: Boolean(victoryData && victoryData.earnedPar),
      dailyStreak: victoryData ? victoryData.dailyStreak : snap.stats?.dailyStreak || 0,
      winStreak: victoryData ? victoryData.winStreak : snap.winStreak?.current || 0,
      isMusicalGift: Boolean(extra.isMusicalGift || (victoryData && victoryData.isMusicalGift) || spec.giftSongId || extra.customSpec?.giftSongId),
      giftSongId: extra.customSpec?.giftSongId || spec.giftSongId || null,
      giftMsgId: extra.customSpec?.giftMsgId ?? spec.giftMsgId ?? null,
      giftText: (victoryData && victoryData.giftMessage && victoryData.giftMessage.text) || snap.giftMessage?.text || '',
      tagId: this._resolveShareTagId(victoryData, extra),
    };
  }

  _buildDynamicSharePayload(victoryData = null, extra = {}) {
    const api = this.api;
    const snap = this.engine.getHudSnapshot();
    const visualData = this._buildShareVisualData(victoryData, extra);
    const queryOpts = this._buildShareQueryOpts(victoryData, extra);
    const query = encodeShareQuery(queryOpts);
    let imageUrl = 'assets/share-cover.jpg';

    try {
      if (!this._shareCanvas) {
        this._shareCanvas = api.createCanvas();
      }
      drawShareCard(this._shareCanvas, visualData);
      if (typeof this._shareCanvas.toTempFilePathSync === 'function') {
        imageUrl = this._shareCanvas.toTempFilePathSync({
          x: 0,
          y: 0,
          width: 750,
          height: 600,
          destWidth: 500,
          destHeight: 400,
          fileType: 'jpg',
          quality: 0.85,
        });
      }
    } catch {}

    const title = formatShareTitle({
      mode: visualData.mode,
      spec: visualData.spec,
      fingerprint: visualData.fingerprint,
      victoryData: extra.isHelpRequest ? null : victoryData,
      isHelpRequest: Boolean(extra.isHelpRequest),
      giftSongId: visualData.giftSongId,
      giftMsgId: visualData.giftMsgId,
      challengeMeta: snap.challengeMeta,
      towerFloor: visualData.towerFloor,
      towerBuild: visualData.buildTitle,
      tagId: visualData.tagId,
    });

    this.engine.analytics.track(
      'share_click',
      {
        mode: visualData.mode,
        levelNum: visualData.spec?.num || 1,
        hasVictory: Boolean(victoryData),
        isHelp: Boolean(extra.isHelpRequest),
      },
      this.engine.save
    );

    return { title, query, imageUrl };
  }

  _shareVictoryCard(victoryData) {
    const payload = this._buildDynamicSharePayload(victoryData, { isHelpRequest: false });
    if (this.api && typeof this.api.shareAppMessage === 'function') {
      this.api.shareAppMessage(payload);
    }
    return payload;
  }

  _shareRecitalGiftCard(victoryData) {
    const gift = this.engine.buildRecitalGiftSpec(victoryData);
    const payload = this._buildDynamicSharePayload(victoryData, {
      mode: 'custom',
      customSpec: gift.customSpec,
      isMusicalGift: true,
      isHelpRequest: false,
    });
    payload.title = `🎁 送你我刚奏响的《${gift.songName}》（${gift.moves}步·${gift.maxCombo}连击），解开箭阵听祝福！`;
    if (this.api && typeof this.api.shareAppMessage === 'function') {
      this.api.shareAppMessage(payload);
    }
    this._showToast(`🎁 已封装《${gift.songName}》演奏箭阵贺卡！`, 2000);
    return payload;
  }

  _onFeedCompanionByAd() {
    if (!this.adManager.hasRewardedAd()) {
      this.engine.feedCompanion({ source: 'coins' });
      this._dirty = true;
      return;
    }
    this.adManager.showRewardedVideo('feed_companion').then((r) => {
      if (r.rewarded) {
        this.engine.feedCompanion({ source: r.source });
      } else if (r.error === 'fallback_limit') {
        this.engine.feedCompanion({ source: 'coins' });
      } else if (r.reason !== 'busy') {
        this._showToast('完整观看视频即可双倍喂养小音灵！');
      }
      this._dirty = true;
    });
  }

  _shareRevengeChallenge(victoryData) {
    // 胜利反杀「回敬战书」：强制刷新我方本次步数并清 help=1！
    const payload = this._buildDynamicSharePayload(victoryData, { isHelpRequest: false });
    if (this.api && typeof this.api.shareAppMessage === 'function') {
      this.api.shareAppMessage(payload);
    }
    return payload;
  }

  _shareHelpRequest(failData) {
    // 严禁任何分享利诱：零金币、零复活、零提示，纯粹发群请教同题破阵！
    const payload = this._buildDynamicSharePayload(failData, { isHelpRequest: true });
    if (this.api && typeof this.api.shareAppMessage === 'function') {
      this.api.shareAppMessage(payload);
    }
    return payload;
  }

  _shareVictoryPoster(victoryData = null, extra = {}) {
    const api = this.api;
    const visualData = this._buildShareVisualData(victoryData, extra);
    const entrancePath = buildShareEntrancePath(this._buildShareQueryOpts(victoryData, extra));
    const fallbackShare = () => {
      if (api && typeof api.shareAppMessage === 'function') {
        api.shareAppMessage(this._buildDynamicSharePayload(victoryData, extra));
      }
    };
    try {
      if (!this._posterCanvas) {
        this._posterCanvas = api.createCanvas();
      }
      drawSharePoster(this._posterCanvas, visualData);
      if (typeof this._posterCanvas.toTempFilePathSync === 'function') {
        const posterPath = this._posterCanvas.toTempFilePathSync({
          x: 0,
          y: 0,
          width: 750,
          height: 1050,
          destWidth: 750,
          destHeight: 1050,
          fileType: 'jpg',
          quality: 0.9,
        });
        this.social.sharePosterImage(posterPath, entrancePath, fallbackShare);
        return { posterPath, entrancePath };
      }
    } catch {}
    fallbackShare();
    return { posterPath: '', entrancePath };
  }

  _shareTowerPoster(towerData, isStopSummary = false) {
    return this._shareVictoryPoster(towerData, {
      mode: 'tower',
      towerFloor: towerData?.floor || towerData?.towerFloor || this.engine.state.towerFloor || 1,
      buildTitle: towerData?.buildTitle || towerData?.towerBuild || '',
      isHelpRequest: false,
      isStopSummary,
    });
  }

  _copyDailyReport(victoryData) {
    const snap = this.engine.getHudSnapshot();
    const report = buildDailyEmojiReport({
      spec: victoryData?.spec || snap.spec,
      stars: victoryData?.stars || 3,
      moves: victoryData?.moves || snap.moves,
      parMoves: victoryData?.parMoves || snap.parMoves,
      elapsedSec: victoryData?.elapsedSec || 0,
      maxCombo: victoryData?.maxCombo || snap.maxCombo,
      dailyStreak: victoryData?.dailyStreak || snap.stats?.dailyStreak || 0,
      fingerprint: victoryData?.fingerprint || snap.fingerprint,
      songShortName: victoryData?.songShortName || snap.songShortName,
      songName: victoryData?.songName || snap.songName,
    });
    const showFallbackModal = () => {
      if (this.api && typeof this.api.showModal === 'function') {
        try {
          this.api.showModal({
            title: '今日无剧透战报',
            content: report,
            showCancel: false,
            confirmText: '知道了',
          });
          return;
        } catch {}
      }
      this._showToast('📋 已生成无剧透每日战报！', 2200);
    };

    const tryCopy = (allowPrivacyRetry) => {
      try {
        this.api.setClipboardData({
          data: report,
          success: () => this._showToast('📋 已复制无剧透每日战报，快发群接龙吧！', 2200),
          fail: (err) => {
            const msg = String((err && err.errMsg) || '').toLowerCase();
            if (
              allowPrivacyRetry &&
              msg.indexOf('privacy') !== -1 &&
              typeof this.api.requirePrivacyAuthorize === 'function'
            ) {
              try {
                this.api.requirePrivacyAuthorize({
                  success: () => tryCopy(false),
                  fail: showFallbackModal,
                });
                return;
              } catch {}
            }
            showFallbackModal();
          },
        });
      } catch {
        showFallbackModal();
      }
    };

    if (this.api && typeof this.api.setClipboardData === 'function') {
      tryCopy(true);
    } else {
      showFallbackModal();
    }
    return report;
  }

  _setupShare() {
    const api = this.api;
    if (!api) return;
    try {
      api.showShareMenu && api.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      api.onShareAppMessage &&
        api.onShareAppMessage(() => {
          if (this.screen === 'play' && this.engine.state && this.engine.state.relay) {
            const rp = this._buildRelaySharePayload(this.modal && this.modal.type === 'relay' ? this.modal.data : null);
            if (rp) return rp;
          }
          return this._buildDynamicSharePayload(this.modal && this.modal.type === 'victory' ? this.modal.data : null);
        });
      api.onShareTimeline &&
        api.onShareTimeline(() =>
          this._buildDynamicSharePayload(this.modal && this.modal.type === 'victory' ? this.modal.data : null)
        );
    } catch {}
  }

  _reanchorSingleTouch(touchPoint) {
    if (!touchPoint) return;
    this.touch.pinchDist = 0;
    this.touch.dragging = true;
    this.touch.moved = true;
    this.touch.strumming = false;
    this.touch.startX = touchPoint.clientX;
    this.touch.startY = touchPoint.clientY;
    this.touch.panX = this.engine.renderer.panX;
    this.touch.panY = this.engine.renderer.panY;
  }

  _resetTouchState() {
    this.touch.down = false;
    this.touch.strumming = false;
    this.touch.dragging = false;
    this.touch.moved = false;
    this.touch.pinchDist = 0;
    this.touch.previewing = false;
    clearTimeout(this._lpTimer);
    this.engine.clearArrowPreview();
    this.engine.endStrum();
  }

  _bindTouch() {
    const api = this.api;
    if (!api || typeof api.onTouchStart !== 'function') return;

    api.onTouchStart((e) => {
      this.audio.unlock();
      if (this.screen === 'play' && !this.modal) {
        this.engine._syncAmbientAudio();
      }
      this._dirty = true;
      const touches = e.touches || [];
      if (touches.length >= 2 && this.screen === 'play' && !this.modal) {
        const d = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
        this.touch.pinchDist = Math.max(1, d);
        this.touch.pinchZoom = this.engine.renderer.zoom;
        this.touch.dragging = true;
        this.touch.moved = true;
        this.touch.strumming = false;
        this.touch.down = true;
        return;
      }

      const t = touches[0];
      if (!t) return;
      const x = t.clientX;
      const y = t.clientY;

      for (let i = this.buttons.length - 1; i >= 0; i--) {
        const b = this.buttons[i];
        if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
          b.onTap();
          this._dirty = true;
          return;
        }
      }

      if (this.modal && this.modal.type === 'rank' && this._rankBoardRect) {
        const r = this._rankBoardRect;
        if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
          this._rankDrag = { active: true, lastY: y };
        }
        return;
      }

      if (this.screen !== 'play' || this.modal) return;
      if (y < this.boardTop || y > this.boardTop + this.boardHeight) return;
      this.touch = {
        down: true,
        strumming: false,
        dragging: false,
        moved: false,
        startX: x,
        startY: y,
        panX: this.engine.renderer.panX,
        panY: this.engine.renderer.panY,
        pinchDist: 0,
        pinchZoom: this.engine.renderer.zoom,
        previewing: false,
      };
      this.engine.beginStrum(x, y - this.boardTop);
      // 👆 长按 420ms 且几乎未移动 → 预览飞行路线（不发射、不扣心）
      clearTimeout(this._lpTimer);
      this._lpTimer = setTimeout(() => {
        const tt = this.touch;
        if (!tt.down || tt.moved || tt.dragging || tt.strumming || tt.pinchDist > 0) return;
        if (this.screen !== 'play' || this.modal) return;
        if (this.engine.previewArrowAtLocal(x, y - this.boardTop)) {
          tt.previewing = true;
          this.engine.endStrum();
          this._dirty = true;
        }
      }, 420);
    });

    api.onTouchMove((e) => {
      if (this._rankDrag && this._rankDrag.active && this.modal && this.modal.type === 'rank') {
        const t = e && e.touches && e.touches[0];
        if (!t) return;
        const dy = t.clientY - this._rankDrag.lastY;
        this._rankDrag.lastY = t.clientY;
        if (Math.abs(dy) >= 1 && this._odc && typeof this._odc.postMessage === 'function') {
          const sharedH = (this._odc.canvas && this._odc.canvas.height) || 460;
          const rectH = Math.max(1, (this._rankBoardRect && this._rankBoardRect.h) || 260);
          try {
            this._odc.postMessage({
              type: 'scroll_friend_rank',
              dy: -dy * (sharedH / rectH),
            });
          } catch {}
          this._dirty = true;
        }
        return;
      }
      if (!this.touch.down || this.screen !== 'play' || this.modal) return;
      const touches = e.touches || [];
      if (touches.length >= 2 && this.touch.pinchDist > 0) {
        const d = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
        this.engine.setZoom(this.touch.pinchZoom * (d / this.touch.pinchDist));
        this._dirty = true;
        return;
      }
      const t = touches[0];
      if (!t) return;
      if (this.touch.previewing) {
        // 预览中按住滑动：切换查看手指下的箭，不拨弦不平移
        this.engine.previewArrowAtLocal(t.clientX, t.clientY - this.boardTop);
        this._dirty = true;
        return;
      }
      // 双指缩放松开一指过渡保护：切回单指瞬间重锚起点，杜绝镜头猛跳！
      if (this.touch.pinchDist > 0) {
        this._reanchorSingleTouch(t);
        return;
      }
      const dx = t.clientX - this.touch.startX;
      const dy = t.clientY - this.touch.startY;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) {
        this.touch.moved = true;
        clearTimeout(this._lpTimer);
      }
      if (dist > 8 && this.engine.renderer.zoom > 1.02) {
        this.touch.dragging = true;
        this.engine.setPan(this.touch.panX + dx, this.touch.panY + dy);
        this._dirty = true;
      } else if (dist > 12 && this.engine.renderer.zoom <= 1.02 && this.engine.state.toolMode !== 'reverse') {
        this.touch.strumming = true;
        this.engine.sweepAtLocal(t.clientX, t.clientY - this.boardTop);
        this._dirty = true;
      }
    });

    api.onTouchEnd((e) => {
      if (this._rankDrag && this._rankDrag.active) {
        this._rankDrag.active = false;
      }
      if (!this.touch.down) return;
      const remaining = e.touches || [];
      if (remaining.length > 0) {
        // 双指缩放抬起一指时重锚剩余手指，防止平移跳变！
        if (remaining.length === 1 && this.touch.pinchDist > 0) {
          this._reanchorSingleTouch(remaining[0]);
        }
        return;
      }
      const wasPreview = Boolean(this.touch.previewing);
      clearTimeout(this._lpTimer);
      this.engine.clearArrowPreview();
      const wasTap = !this.touch.dragging && !this.touch.strumming && !this.touch.moved && !wasPreview;
      const t = e.changedTouches && e.changedTouches[0];
      this._resetTouchState();
      if (wasTap && t && this.screen === 'play' && !this.modal) {
        this.engine.tapAtLocal(t.clientX, t.clientY - this.boardTop);
      }
      this._dirty = true;
    });

    // 补全 wx.onTouchCancel：系统弹窗/通知打断手势时彻底清理触控状态！
    if (typeof api.onTouchCancel === 'function') {
      api.onTouchCancel((e) => {
        if (this._rankDrag && this._rankDrag.active) {
          this._rankDrag.active = false;
        }
        if (!this.touch.down) return;
        const remaining = e && e.touches ? e.touches : [];
        if (remaining.length === 1 && this.touch.pinchDist > 0) {
          this._reanchorSingleTouch(remaining[0]);
        } else {
          this._resetTouchState();
        }
        this._dirty = true;
      });
    }
  }

  _addBtn(x, y, w, h, onTap) {
    this.buttons.push({ x, y, w, h, onTap });
  }

  _onHintTap() {
    const res = this.engine.triggerHint();
    if (res && res.needRefill) {
      if (this.adManager.hasRewardedAd()) {
        this.adManager.showRewardedVideo('refill_hints').then((r) => {
          if (r.rewarded) {
            this.engine.grantExtraHints(3, { source: r.source });
            this.engine.triggerHint();
          } else if (r.error === 'fallback_limit') {
            this._openCoinBuyModal('hints');
          } else if (r.reason !== 'busy') {
            this._showToast('完整观看后即可获赠 +3 次智能提示');
          }
          this._dirty = true;
        });
      } else {
        this._openCoinBuyModal('hints');
      }
    }
  }

  _onReverseTap() {
    if (this.engine.state.reverseCharges <= 0 && this.engine.state.toolMode !== 'reverse') {
      if (this.engine.mode === 'season') {
        this._showToast('⚔ 排位赛每局仅限 1 次安全反转，不可中途补买', 2000);
        return;
      }
      if (this.adManager.hasRewardedAd()) {
        this.adManager.showRewardedVideo('refill_reverse').then((r) => {
          if (r.rewarded) {
            this.engine.grantExtraReverse(1, { source: r.source });
          } else if (r.error === 'fallback_limit') {
            this._openCoinBuyModal('reverse');
          } else if (r.reason !== 'busy') {
            this._showToast('完整观看后即可获赠 +1 次安全反转');
          }
          this._dirty = true;
        });
      } else {
        this._openCoinBuyModal('reverse');
      }
      return;
    }
    this.engine.toggleReverseMode();
  }

  _onUndoTap() {
    if (this.engine.state.undoCharges <= 0 && this.engine.state.undoStack.length > 0) {
      if (this.engine.mode === 'season') {
        this._showToast('⚔ 排位赛每局仅限 1 次战术撤回，不可中途补买', 2000);
        return;
      }
      if (this.adManager.hasRewardedAd()) {
        this.adManager.showRewardedVideo('refill_undo').then((r) => {
          if (r.rewarded) {
            this.engine.grantExtraUndo(1, { source: r.source });
          } else if (r.error === 'fallback_limit') {
            this._openCoinBuyModal('undo');
          }
          this._dirty = true;
        });
      } else {
        this._openCoinBuyModal('undo');
      }
      return;
    }
    this.engine.undo();
  }

  _openCoinBuyModal(kind) {
    const map = {
      hints: {
        kind: 'hints',
        icon: '💡',
        title: '兑换智能提示',
        desc: `今日免费提示已用完，花费 ${HINT_PACK_COST} 音符币可兑换 +3 次智能提示！`,
        cost: HINT_PACK_COST,
      },
      reverse: {
        kind: 'reverse',
        icon: '🔄',
        title: '补充安全反转',
        desc: `本关免费反转已用完，花费 ${REVERSE_PACK_COST} 音符币可补充 +1 次安全反转！`,
        cost: REVERSE_PACK_COST,
      },
      undo: {
        kind: 'undo',
        icon: '⏪',
        title: '补充战术撤回',
        desc: `本关免费撤回已用完，花费 ${UNDO_PACK_COST} 音符币可补充 +1 次战术撤回！`,
        cost: UNDO_PACK_COST,
      },
    };
    const cfg = map[kind];
    if (!cfg) return;
    this.engine.setPaused(true);
    this.modal = { type: 'confirm_buy', data: cfg };
    this._dirty = true;
  }

  _render() {
    const ctx = this.ctx;
    const W = this.screenW;
    const H = this.screenH;
    this.buttons = [];
    this._hasPkCapsule = false;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const snap = this.hud || this.engine.getHudSnapshot();
    const theme = THEMES[snap.themeId] || THEMES.classic;

    if (this.screen === 'home') {
      renderHomeScreen(this, ctx, W, H, snap);
    } else {
      const info = renderPlayScreen(this, ctx, W, H, snap, theme);
      this._hasPkCapsule = Boolean(info && info.hasPkCapsule);
    }

    // 关键防穿透保护：弹窗激活时清空底图全部热区，确保只响应弹窗按钮！
    if (this.modal) {
      this.buttons = [];
      renderModalOverlay(this, ctx, W, H, snap, theme);
    }

    // 原生游戏圈悬浮按钮仅在首页且无任何弹窗时显示，非首页（含新号 L1 冷启动）强制隐藏！
    if (this.social) {
      this.social.setGameClubVisible(this.screen === 'home' && !this.modal);
    }

    // 底部 Banner 广告仅在正常局内、无弹窗、非后台且非 L1 健康忠告期间展示，严防遮挡首页忠告或弹窗按钮！
    if (this.adManager) {
      this.adManager.setBannerVisible(
        this.screen === 'play' && !this.modal && !this._hidden && !snap.showL1HealthNotice
      );
    }

    // Toast 气泡（若局内顶部存在 Ghost PK 胶囊则自动下移 30px，绝不互挡！）
    if (this.toast && Date.now() < this.toast.until) {
      ctx.font = 'bold 12px sans-serif';
      const maxTw = W - 36;
      const cleanToast = fitCanvasText(ctx, this.toast.text, maxTw - 24);
      const tw = Math.min(maxTw, ctx.measureText(cleanToast).width + 26);
      const ty =
        this.screen === 'play' && !this.modal
          ? this.boardTop + (this._hasPkCapsule ? 36 : 8)
          : this.menuBottom + 8;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      rrect(ctx, (W - tw) * 0.5, ty, tw, 32, 16);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanToast, W * 0.5, ty + 16);
    }

    ctx.restore();
  }
}

if (defaultApi && typeof defaultApi.createCanvas === 'function') {
  new ArrowChimeMiniGame(defaultApi);
}
