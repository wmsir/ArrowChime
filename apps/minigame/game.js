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
    this._rankTab = 'campaign'; // 'campaign' | 'daily'
    this._levelsTab = 'campaign'; // 'campaign' | 'custom'
    this._levelsMode = 'classic';
    this._levelsChapter = 0;
    this._customOpts = {
      shapeIdx: ALL_SHAPE_IDS.indexOf('note') >= 0 ? ALL_SHAPE_IDS.indexOf('note') : 0,
      difficulty: 4.0,
      objective: 'free_blue',
      twistPreset: 'none',
      seed: 2026,
    };

    this._victoryDoubleClaimed = false;
    this._shareTagIdx = 0;
    this._lastHandledLaunchKey = '';
    this._prewarmedKey = '';
    this._prewarmTimer = null;
    this._dirty = true;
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
          this.toast = { text, until: Date.now() + ms };
          this._dirty = true;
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
          }
        },
        onTowerBlessingChoice: (payload) => {
          this.modal = { type: 'tower_boon', data: payload };
          this._dirty = true;
        },
        onVictory: (data) => {
          this._victoryDoubleClaimed = false;
          this._victoryAnimAge = 0;
          this.modal = { type: 'victory', data };
          this._dirty = true;
          this._uploadCloudScore(null, data);
        },
        onGameOver: (data) => {
          this.modal = { type: 'gameover', data };
          this._dirty = true;
        },
      },
    });

    this.social = new MiniGameSocialManager();
    this.engine.attachCanvas(this.boardCanvas, this.boardCtx, this.screenW, this.boardHeight, this.dpr);

    this._handleLaunchOptions(api.getLaunchOptionsSync ? api.getLaunchOptionsSync() : {}, true);

    if (typeof api.onShow === 'function') {
      api.onShow((opt) => {
        this.audio.resume();
        const parsed = parseShareQuery(opt, { todayKey: getTodayKey(), weekKey: getWeekKey() });
        const nextKey = parsed.valid ? parsed.launchKey : buildLaunchQueryKey(opt);
        // 防切后台误重开：仅当本次 onShow 携带了新的有效分享参数时才重新进关！
        if (parsed.valid && nextKey && nextKey !== this._lastHandledLaunchKey) {
          this._handleLaunchOptions(opt, false);
        } else if (!this.modal && this.screen === 'play') {
          this.engine.setPaused(false);
        }
        this._dirty = true;
      });
    }
    if (typeof api.onHide === 'function') {
      api.onHide(() => {
        this.engine.setPaused(true);
        this.audio.stopRecital();
      });
    }
    if (typeof api.onWindowResize === 'function') {
      api.onWindowResize((res) => {
        this._onWindowResize(res);
      });
    }

    this._setupShare();
    this._initOpenDataContext();
    this._initOfficialSocialAbilities();
    if (this.engine.getClearedCampaignCount() > 0) {
      this._uploadCloudScore();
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
    const idx = this.engine.getSavedLevelIdx('classic');
    const key = `classic:${idx}`;
    if (this._prewarmedKey === key) return;
    this._prewarmTimer = setTimeout(() => {
      this._prewarmTimer = null;
      if (this._stopped || this.screen !== 'home') return;
      try {
        prewarmLevel('classic', idx);
        this._prewarmedKey = key;
      } catch {}
    }, 180);
  }

  _startLoop() {
    const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn) => setTimeout(fn, 16);
    const tick = () => {
      if (this._stopped) return;
      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTs) / 1000));
      this._lastTs = now;

      const playingActive = this.screen === 'play' && !this.modal;
      const victoryEffects =
        this.screen === 'play' &&
        this.modal &&
        this.modal.type === 'victory' &&
        this.engine.state.effects &&
        this.engine.state.effects.length > 0;

      if (playingActive || victoryEffects) {
        this.engine.step(dt, now / 1000);
        this._dirty = true;
      }

      // 有限帧微动效：播完自动停帧省电
      if (this._heartBreakAnim) {
        this._heartBreakAnim.age += dt;
        if (this._heartBreakAnim.age >= this._heartBreakAnim.dur) {
          this._heartBreakAnim = null;
        }
        this._dirty = true;
      }
      if (this._shieldBreakAnim) {
        this._shieldBreakAnim.age += dt;
        if (this._shieldBreakAnim.age >= this._shieldBreakAnim.dur) {
          this._shieldBreakAnim = null;
        }
        this._dirty = true;
      }
      if (this._preChargeAnim) {
        this._preChargeAnim.age += dt;
        if (this._preChargeAnim.age >= this._preChargeAnim.dur) {
          this._preChargeAnim = null;
        }
        this._dirty = true;
      }
      if (this.modal && this.modal.type === 'victory' && this._victoryAnimAge < 0.65) {
        this._victoryAnimAge = Math.min(0.65, this._victoryAnimAge + dt);
        this._dirty = true;
      }

      if (this.toast && now >= this.toast.until) {
        this.toast = null;
        this._dirty = true;
      }

      // 好友榜弹窗打开时 ~12fps 同步子域；月度手账打开时 1fps 更新 UTC+8 倒计时；静态首页零空转
      const rankNeedSync = this.modal && this.modal.type === 'rank' && now - this._lastRankDrawTs >= 85;
      if (rankNeedSync) {
        this._lastRankDrawTs = now;
        this._dirty = true;
      }
      const calNeedTick =
        this.modal && this.modal.type === 'stats' && this._statsTab === 'calendar' && now - this._lastCalClockTs >= 1000;
      if (calNeedTick) {
        this._lastCalClockTs = now;
        this._dirty = true;
      }

      if (this._dirty) {
        this._dirty = false;
        this._render();
      }
      this._rafId = raf(tick);
    };
    this._rafId = raf(tick);
  }

  stop() {
    this._stopped = true;
    if (this._prewarmTimer) {
      clearTimeout(this._prewarmTimer);
      this._prewarmTimer = null;
    }
    if (this._rafId && typeof cancelAnimationFrame === 'function') {
      try {
        cancelAnimationFrame(this._rafId);
      } catch {}
    }
    this.audio?.stopRecital();
    this.engine?._clearTimers();
    this.social?.destroy();
  }

  _markDirty() {
    this._dirty = true;
  }

  _showToast(text, ms = 2200) {
    this.toast = { text, until: Date.now() + ms };
    this._dirty = true;
  }

  _returnHome() {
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
    this._dirty = true;
  }

  _enterPlayMode(mode, idxOrSpec, options = {}) {
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    const ok = this.engine.startLevel(mode, idxOrSpec, options);
    if (!ok) return false;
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

  _enterTowerMode() {
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this._heartBreakAnim = null;
    this._shieldBreakAnim = null;
    this.engine.setPaused(false);
    const towerSt = this.engine.getTowerState();
    const ok = this.engine.startTowerRun({ resume: Boolean(towerSt.activeRun) });
    if (!ok) return false;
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
      this._dirty = true;
    }
  }

  _restartCurrentLevel() {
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
    const parsed = parseShareQuery(opts, { todayKey: getTodayKey(), weekKey: getWeekKey() });
    if (parsed.valid) {
      this._lastHandledLaunchKey = parsed.launchKey;
      if (parsed.mode === 'custom') {
        this._enterPlayMode('custom', parsed.customSpec, {
          isShareChallenge: Boolean(parsed.isChallenge),
          challengeMeta: parsed.challengeMeta,
        });
        return;
      }
      if (parsed.mode === 'daily') {
        this._enterPlayMode('daily', parsed.dateKey, {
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
      // B2 新号冷启动直入 Classic 第 1 关（顶栏留首页键 + 底栏下强制常驻 32 字健康忠告 + 隐藏游戏圈）
      if (this.engine.shouldAutoEnterFirstLevel(false)) {
        this._enterPlayMode('classic', 0, {
          clampToUnlocked: true,
          suppressMechanicIntro: true,
        });
        return;
      }
      this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'), {
        clampToUnlocked: true,
        suppressMechanicIntro: true,
      });
      this.engine.setPaused(true);
      this.screen = 'home';
      this._scheduleIdlePrewarm();
      this._dirty = true;
    }
  }

  _getSelfRankPayload() {
    const snap = this.engine.getHudSnapshot();
    const dailyRec = snap.dailyTodayRecord;
    return {
      cleared: this.engine.getClearedCampaignCount(),
      stars: snap.totalStars || 0,
      bestRush: this.engine.save.bestRush || 0,
      dailyMoves: dailyRec ? Number(dailyRec.moves) || 0 : 0,
      dailyTime: dailyRec ? Number(dailyRec.time) || 0 : 0,
      dailyStars: dailyRec ? Number(dailyRec.stars) || 0 : 0,
    };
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
        try {
          if (this._odc && typeof this._odc.postMessage === 'function') {
            this._odc.postMessage({
              type: 'init',
              tab: this._rankTab,
              todayKey: getTodayKey(),
              self: this._getSelfRankPayload(),
            });
          }
        } catch {}
      }, 260);
    } catch {
      this._odc = null;
    }
  }

  _uploadCloudScore(onComplete, victoryData = null) {
    const api = this.api;
    if (!api || typeof api.setUserCloudStorage !== 'function') {
      if (onComplete) onComplete();
      return;
    }
    const info = this._getSelfRankPayload();
    const todayKey = getTodayKey();
    const kvList = [
      {
        key: 'arrowchime_score',
        value: JSON.stringify({
          wxgame: { score: info.cleared, update_time: Math.floor(Date.now() / 1000) },
          cleared: info.cleared,
          stars: info.stars,
          bestRush: info.bestRush,
        }),
      },
    ];
    if (info.dailyMoves > 0 || (victoryData && victoryData.mode === 'daily')) {
      const dm = info.dailyMoves || (victoryData ? victoryData.moves : 0);
      const dt = info.dailyTime || (victoryData ? Number((victoryData.elapsedSec || 0).toFixed(1)) : 0);
      const ds = info.dailyStars || (victoryData ? victoryData.stars : 3);
      if (dm > 0) {
        kvList.push({
          key: 'arrowchime_daily',
          value: JSON.stringify({
            date: todayKey,
            moves: dm,
            time: dt,
            stars: ds,
            wxgame: { score: Math.max(1, 1000 - dm), update_time: Math.floor(Date.now() / 1000) },
          }),
        });
      }
    }
    try {
      api.setUserCloudStorage({
        KVDataList: kvList,
        complete: () => {
          if (onComplete) onComplete();
        },
      });
    } catch {
      if (onComplete) onComplete();
    }
  }

  _postShowFriendRank() {
    const selfInfo = this._getSelfRankPayload();
    if (!this._odc) this._initOpenDataContext();
    const send = () => {
      try {
        if (this._odc && typeof this._odc.postMessage === 'function') {
          this._odc.postMessage({
            type: 'show_friend_rank',
            tab: this._rankTab,
            todayKey: getTodayKey(),
            self: selfInfo,
          });
        }
      } catch {}
    };
    send();
    setTimeout(() => {
      if (!this._stopped && this.modal && this.modal.type === 'rank') send();
    }, 350);
  }

  _openFriendRank(initialTab = 'campaign') {
    const api = this.api;
    this._rankTab = initialTab === 'daily' ? 'daily' : 'campaign';
    const selfInfo = this._getSelfRankPayload();
    this.modal = { type: 'rank', data: { authDenied: false, self: selfInfo } };
    this._dirty = true;

    const proceedAfterPrivacy = () => {
      const checkScopeAndShow = () => {
        if (!api || typeof api.getSetting !== 'function') {
          this._uploadCloudScore(() => this._postShowFriendRank());
          return;
        }
        api.getSetting({
          success: (res) => {
            const auth = (res && res.authSetting) || {};
            const state = auth['scope.WxFriendInteraction'];
            if (state === false) {
              if (this.modal && this.modal.type === 'rank') {
                this.modal.data.authDenied = true;
                this._dirty = true;
              }
              this._postShowFriendRank();
              return;
            }
            if (state === undefined && typeof api.authorize === 'function') {
              api.authorize({
                scope: 'scope.WxFriendInteraction',
                success: () => this._uploadCloudScore(() => this._postShowFriendRank()),
                fail: () => {
                  if (this.modal && this.modal.type === 'rank') {
                    this.modal.data.authDenied = true;
                    this._dirty = true;
                  }
                  this._postShowFriendRank();
                },
              });
              return;
            }
            this._uploadCloudScore(() => this._postShowFriendRank());
          },
          fail: () => this._uploadCloudScore(() => this._postShowFriendRank()),
        });
      };
      checkScopeAndShow();
    };

    if (api && typeof api.requirePrivacyAuthorize === 'function') {
      try {
        api.requirePrivacyAuthorize({
          success: proceedAfterPrivacy,
          fail: proceedAfterPrivacy,
        });
        return;
      } catch {}
    }
    proceedAfterPrivacy();
  }

  _openLevelsModal(defaultTab = 'campaign') {
    const curMode = this.engine.mode;
    if (['classic', 'clear_all', 'twist', 'concert'].includes(curMode)) {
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
    const valid = ['quests', 'calendar', 'goals', 'achievements'];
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
    if (this.modal && this.modal.type === 'rank') {
      this._closeFriendRank();
      return;
    }
    this.modal = null;
    if (this.screen === 'play') {
      this.engine.setPaused(false);
    }
    this._dirty = true;
  }

  _closeFriendRank() {
    this.modal = null;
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
    this._showToast(`🏷 战书签：${SAFE_CHALLENGE_TAGS[this._shareTagIdx]}`, 1800);
    this._dirty = true;
  }

  /** 构建 share-codec 规范化参数对象（覆盖工坊/试炼塔/跨期每日每周/反杀清 help=1） */
  _buildShareQueryOpts(victoryData = null, extra = {}) {
    const snap = this.engine.getHudSnapshot();
    const mode = extra.mode || (victoryData && victoryData.mode) || snap.mode || 'classic';
    const spec = (victoryData && victoryData.spec) || snap.spec || {};
    const isHelp = Boolean(extra.isHelpRequest);

    const opts = {
      mode,
      level: spec.num || 1,
      floor: extra.towerFloor || (victoryData && (victoryData.floor || victoryData.towerFloor)) || snap.towerFloor || 1,
      date:
        mode === 'daily'
          ? (spec.id && spec.id.startsWith('daily-') ? spec.id.slice(6) : getTodayKey())
          : undefined,
      week:
        mode === 'weekly'
          ? (spec.id && spec.id.startsWith('weekly-') ? spec.id.slice(7) : getWeekKey())
          : mode === 'tower'
            ? (victoryData && victoryData.weekKey) || spec.weekKey || getWeekKey()
            : undefined,
      customSpec: mode === 'custom' ? this.engine.customSpec || spec : undefined,
      tag: extra.includeTag === false ? null : this._shareTagIdx,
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
      modeTitle: snap.modeInfo?.title || '解救蓝箭',
      levelLabel: formatShareLevelLabel({ mode, spec, towerFloor, rushStage: victoryData?.rushStage }),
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
      tagId: this._shareTagIdx,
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
      challengeMeta: snap.challengeMeta,
      towerFloor: visualData.towerFloor,
      towerBuild: visualData.buildTitle,
      tagId: this._shareTagIdx,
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
    if (this.api && typeof this.api.setClipboardData === 'function') {
      try {
        this.api.setClipboardData({
          data: report,
          success: () => this._showToast('📋 已复制无剧透每日战报，快发群接龙吧！', 2200),
          fail: () => this._showToast('复制失败，请稍后重试', 1800),
        });
      } catch {
        this._showToast('当前环境暂不支持剪贴板复制', 1800);
      }
    } else {
      this._showToast('📋 已生成无剧透每日战报！', 2000);
    }
    return report;
  }

  _setupShare() {
    const api = this.api;
    if (!api) return;
    try {
      api.showShareMenu && api.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      api.onShareAppMessage &&
        api.onShareAppMessage(() =>
          this._buildDynamicSharePayload(this.modal && this.modal.type === 'victory' ? this.modal.data : null)
        );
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
    this.engine.endStrum();
  }

  _bindTouch() {
    const api = this.api;
    if (!api || typeof api.onTouchStart !== 'function') return;

    api.onTouchStart((e) => {
      this.audio.unlock();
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
      };
      this.engine.beginStrum(x, y - this.boardTop);
    });

    api.onTouchMove((e) => {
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
      // 双指缩放松开一指过渡保护：切回单指瞬间重锚起点，杜绝镜头猛跳！
      if (this.touch.pinchDist > 0) {
        this._reanchorSingleTouch(t);
        return;
      }
      const dx = t.clientX - this.touch.startX;
      const dy = t.clientY - this.touch.startY;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) this.touch.moved = true;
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
      if (!this.touch.down) return;
      const remaining = e.touches || [];
      if (remaining.length > 0) {
        // 双指缩放抬起一指时重锚剩余手指，防止平移跳变！
        if (remaining.length === 1 && this.touch.pinchDist > 0) {
          this._reanchorSingleTouch(remaining[0]);
        }
        return;
      }
      const wasTap = !this.touch.dragging && !this.touch.strumming && !this.touch.moved;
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
