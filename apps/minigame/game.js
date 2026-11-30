/**
 * 《箭弦清音 · ArrowChime》微信小游戏纯 Canvas 官方主入口（compileType: "game"）
 *  - 自动避开微信右上角胶囊；弹窗开启清空底图热区杜绝穿透；静态页面按需脏标记重绘省电
 *  - 启动/切后台 query 去重保护（onShow 绝不误重开进行中的分享挑战关）
 *  - 未配置广告位时绝不白嫖：自动隐藏激励双倍按钮，提示/反转/撤回/复活切换为音符币兑换
 *  - 与网页版功能完全对齐：渐进工具栏、选关与自定义工坊、7日签到/补签/目标/12成就、12名曲/6乐器/8画纸/5箭肤、设置、首次机关说明卡、双榜微信好友排行（闯关总榜 + 今日同题榜）
 */

import { THEMES } from './core/canvas-renderer.js';
import {
  ACHIEVEMENTS,
  ARROW_SKIN_CATALOG,
  ArrowChimeEngine,
  buildLaunchQueryKey,
  COIN_REVIVE_COST,
  DAILY_CHECKIN_REWARDS,
  HINT_PACK_COST,
  REVERSE_PACK_COST,
  STREAK_REPAIR_COST,
  THEME_MILESTONE_LEVELS,
  THEME_ORDER,
  THEME_UNLOCK_COSTS,
  UNDO_PACK_COST,
} from './core/engine.js';
import {
  ALL_SHAPE_IDS,
  formatDifficultyTier,
  getLevelSpec,
  getTodayKey,
  MODE_INFO,
  REALMS,
} from './core/levels.js';
import { ENSEMBLE_LABELS, SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from './core/melodies.js';
import { SHAPES } from './core/shapes.js';
import { drawShareCard, drawSharePoster } from './core/share-card.js';
import { APP_VERSION } from './core/version.js';
import { MiniGameAdManager } from './utils/mg-ad.js';
import { MiniGameAudioEngine } from './utils/mg-audio.js';
import { MiniGameSocialManager } from './utils/mg-social.js';

const api = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
const STORAGE_KEY = 'arrowchime_minigame_save_v1';

function cleanCanvasText(str) {
  return String(str == null ? '' : str).replace(/[\uFE0E\uFE0F\u200D]/g, '');
}

/** 按最大像素宽度截断并追加省略号（绝不使用 fillText maxWidth 导致字体横向压扁！） */
function fitCanvasText(ctx, text, maxWidth) {
  const s = cleanCanvasText(text);
  if (!maxWidth || maxWidth <= 0) return s;
  if (ctx.measureText(s).width <= maxWidth) return s;
  const ell = '…';
  const ellW = ctx.measureText(ell).width;
  let lo = 0;
  let hi = s.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (ctx.measureText(s.slice(0, mid)).width + ellW <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return lo > 0 ? s.slice(0, lo) + ell : ell;
}

function drawVectorHeart(ctx, cx, cy, size, filled) {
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

/** 实时日期小日历图标（显示今天真实日期，避免系统字体把 📅 画成固定 7 月 17 日） */
function drawLiveCalendarBadge(ctx, cx, cy, size, dayStr) {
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

function drawHeaderVectorIcon(ctx, kind, cx, cy, muted = false) {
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

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

class ArrowChimeMiniGame {
  constructor() {
    if (!api || typeof api.createCanvas !== 'function') return;

    const sys = api.getWindowInfo ? api.getWindowInfo() : api.getSystemInfoSync();
    this.dpr = Math.min(sys.pixelRatio || 2, 2.5);
    this.screenW = sys.windowWidth || 375;
    this.screenH = sys.windowHeight || 667;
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

    this.mainCanvas = api.createCanvas();
    this.mainCanvas.width = Math.floor(this.screenW * this.dpr);
    this.mainCanvas.height = Math.floor(this.screenH * this.dpr);
    this.ctx = this.mainCanvas.getContext('2d');

    this.audio = new MiniGameAudioEngine();
    this.adManager = new MiniGameAdManager(undefined, {
      onEvent: (name, payload) => {
        if (this.engine) {
          this.engine.analytics.track(name, payload, this.engine.save);
        }
      },
    });
    this.adManager.init(this.screenW, this.screenH, this.safeBottom);

    this.headerHeight = this.menuBottom + 44;
    this.musicBarHeight = 36;
    this.boardTop = this.headerHeight + this.musicBarHeight;
    this.dockHeight = 58;
    const hasBannerAd = Boolean(this.adManager.isEnabled() && this.adManager.config.bannerUnitId);
    this.bannerReserve = hasBannerAd ? 66 : 12;
    this.boardHeight = Math.max(240, this.screenH - this.boardTop - this.dockHeight - this.bannerReserve - this.safeBottom);

    this.boardCanvas = api.createCanvas();
    this.boardCtx = this.boardCanvas.getContext('2d');
    this._shareCanvas = null;

    this.screen = 'home'; // 'home' | 'play'
    this.modal = null; // null | { type: 'victory'|'gameover'|'rank'|'album'|'settings'|'stats'|'levels'|'mechanic_intro'|'confirm_buy', data }
    this._albumTab = 'songs1'; // 'songs1' | 'songs2' | 'timbres' | 'looks'
    this._looksSubTab = 'themes'; // 'themes' | 'skins'
    this._statsTab = 'checkin'; // 'checkin' | 'goals' | 'ach1' | 'ach2'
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
    this._lastHandledLaunchKey = '';
    this._dirty = true;
    this._lastRankDrawTs = 0;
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
            return api.getStorageSync(STORAGE_KEY) || null;
          } catch {
            return null;
          }
        },
        save: (obj) => {
          try {
            api.setStorageSync(STORAGE_KEY, obj);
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
          this._dirty = true;
        },
        onToast: (text, ms = 2200) => {
          this.toast = { text, until: Date.now() + ms };
          this._dirty = true;
        },
        onMechanicIntro: (card) => {
          if (this.screen === 'play' && !this.modal) {
            this.engine.setPaused(true);
            this.modal = { type: 'mechanic_intro', data: card };
            this._dirty = true;
          }
        },
        onVictory: (data) => {
          this._victoryDoubleClaimed = false;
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

    this.engine.attachCanvas(this.boardCanvas, this.boardCtx, this.screenW, this.boardHeight, this.dpr);
    this._handleLaunchOptions(api.getLaunchOptionsSync ? api.getLaunchOptionsSync() : {}, true);

    if (typeof api.onShow === 'function') {
      api.onShow((opt) => {
        const nextKey = buildLaunchQueryKey(opt);
        // P0-4 防切后台误重开：仅当本次 onShow 携带了新的分享参数时才重新进关！
        if (nextKey && nextKey !== this._lastHandledLaunchKey) {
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

    this._odc = null;
    this._posterCanvas = null;
    this.social = new MiniGameSocialManager();
    this._setupShare();
    this._initOpenDataContext();
    this._initOfficialSocialAbilities();
    if (this.engine.getClearedCampaignCount() > 0) {
      this._uploadCloudScore();
    }
    this._bindTouch();
    this._lastTs = Date.now();
    const tick = () => {
      const now = Date.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTs) / 1000));
      this._lastTs = now;

      const playingActive = this.screen === 'play' && !this.modal;
      const victoryAnimating =
        this.screen === 'play' &&
        this.modal &&
        this.modal.type === 'victory' &&
        this.engine.state.effects &&
        this.engine.state.effects.length > 0;

      if (playingActive || victoryAnimating) {
        this.engine.step(dt, now / 1000);
        this._dirty = true;
      }

      if (this.toast && now >= this.toast.until) {
        this.toast = null;
        this._dirty = true;
      }

      // 好友榜弹窗打开时以 ~12fps 轻量化同步子域画布，静态首页与静态弹窗仅在脏标记时重绘（大幅省电！）
      const rankNeedSync = this.modal && this.modal.type === 'rank' && now - this._lastRankDrawTs >= 85;
      if (rankNeedSync) {
        this._lastRankDrawTs = now;
        this._dirty = true;
      }

      if (this._dirty) {
        this._dirty = false;
        this._render();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _markDirty() {
    this._dirty = true;
  }

  _showToast(text, ms = 2200) {
    this.toast = { text, until: Date.now() + ms };
    this._dirty = true;
  }

  _enterPlayMode(mode, idxOrSpec, options = {}) {
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this.engine.setPaused(false);
    const ok = this.engine.startLevel(mode, idxOrSpec, options);
    if (!ok) return false;
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
    return true;
  }

  _restartCurrentLevel() {
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this.engine.setPaused(false);
    this.engine.restartCurrentLevel('restart');
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
    this._dirty = true;
  }

  _handleLaunchOptions(opts, isInitialLaunch = false) {
    const q = (opts && opts.query) || {};
    const queryKey = buildLaunchQueryKey(opts);
    if (queryKey) this._lastHandledLaunchKey = queryKey;

    const valid = ['classic', 'clear_all', 'twist', 'concert', 'daily', 'weekly', 'rush', 'custom'];
    if (q.mode && (q.level || q.mode === 'daily' || q.mode === 'weekly' || q.mode === 'custom')) {
      const mode = valid.includes(q.mode) ? q.mode : 'classic';
      if (mode === 'custom') {
        this._enterPlayMode('custom', {
          shapeId: q.shape || 'note',
          difficulty: parseFloat(q.diff || '4') || 4,
          objective: q.obj || 'free_blue',
          twistPreset: q.twist || 'none',
          seed: parseInt(q.seed || '2026', 10) || 2026,
        });
        return;
      }
      const idx = q.level ? Math.max(0, (parseInt(q.level, 10) || 1) - 1) : 0;
      const beyond = Boolean(q.level && !this.engine.isLevelUnlocked(mode, idx));
      const fm = q.fm ? parseInt(q.fm, 10) || null : null;
      this._enterPlayMode(mode, idx, {
        isShareChallenge: beyond || Boolean(fm),
        challengeMeta: fm ? { friendMoves: fm, friendStars: parseInt(q.fs || '3', 10) || 3 } : null,
      });
    } else if (isInitialLaunch) {
      this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'), {
        clampToUnlocked: true,
        suppressMechanicIntro: true,
      });
      this.engine.setPaused(true);
      this.screen = 'home';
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
    if (!api || typeof api.getOpenDataContext !== 'function') return;
    try {
      this._odc = api.getOpenDataContext();
      if (this._odc && this._odc.canvas) {
        this._odc.canvas.width = 600;
        this._odc.canvas.height = 460;
      }
      setTimeout(() => {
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
      const dt = info.dailyTime || (victoryData ? Number(victoryData.elapsedSec.toFixed(1)) : 0);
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
      if (this.modal && this.modal.type === 'rank') send();
    }, 350);
  }

  _openFriendRank(initialTab = 'campaign') {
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

  _openStatsModal(defaultTab = 'checkin') {
    this._statsTab = defaultTab;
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

  _getHomeSocialBarRects(W = this.screenW, H = this.screenH) {
    const heroY = this.menuBottom + 28;
    const playY = heroY + 46;
    const shortcutY = playY + 66;
    const gridY = shortcutY + 38;
    const barY = gridY + 4 * 54 + 6;
    const footY = Math.max(barY + 42, H - this.safeBottom - 40);
    const fits = barY + 34 <= footY - 2;
    const gap = 8;
    const bw = (W - 44 - gap * 2) / 3;
    return {
      fits,
      heroY,
      playY,
      shortcutY,
      gridY,
      barY,
      footY,
      club: { x: 22, y: barY, w: bw, h: 32 },
      recommend: { x: 22 + bw + gap, y: barY, w: bw, h: 32 },
      remind: { x: 22 + (bw + gap) * 2, y: barY, w: bw, h: 32 },
    };
  }

  _initOfficialSocialAbilities() {
    const rects = this._getHomeSocialBarRects();
    if (rects.fits) {
      this.social.initGameClubButton(rects.club);
    }
    this.social.preloadRecommend();
    this.social.checkRankSubscribeStatus();
  }

  _onRecommendTap() {
    this.social.showRecommend((res) => {
      if (res && !res.ok) {
        this._showToast(
          res.reason === 'unsupported' ? '请升级最新版微信以体验官方推荐评价' : '感谢支持，可转发好友一起体验《箭弦清音》！',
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

  _shareVictoryPoster(victoryData = null) {
    const snap = this.engine.getHudSnapshot();
    const fallbackShare = () => {
      api.shareAppMessage && api.shareAppMessage(this._buildDynamicSharePayload(victoryData));
    };
    try {
      if (!this._posterCanvas) {
        this._posterCanvas = api.createCanvas();
      }
      drawSharePoster(this._posterCanvas, {
        shape: snap.shape,
        modeTitle: snap.modeInfo.title,
        levelLabel: snap.mode === 'daily' || snap.mode === 'weekly' ? snap.spec.name : `第 ${snap.spec.num} 关 · ${snap.spec.name}`,
        stars: victoryData ? victoryData.stars : 3,
        moves: victoryData ? victoryData.moves : snap.moves,
        parMoves: snap.parMoves,
        maxCombo: victoryData ? victoryData.maxCombo : Math.max(1, snap.maxCombo),
        totalCleared: this.engine.getClearedCampaignCount(),
        songName: snap.songName,
        fingerprint: snap.fingerprint,
      });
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
        const fm = victoryData ? `&fm=${victoryData.moves}&fs=${victoryData.stars}` : '';
        const levelPart = snap.mode === 'daily' || snap.mode === 'weekly' ? '' : `&level=${snap.spec.num}`;
        const entrancePath = `?mode=${snap.mode}${levelPart}${fm}`;
        this.social.sharePosterImage(posterPath, entrancePath, fallbackShare);
        return;
      }
    } catch {}
    fallbackShare();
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

  _buildDynamicSharePayload(victoryData = null) {
    const snap = this.engine.getHudSnapshot();
    let imageUrl = 'assets/share-cover.jpg';
    try {
      if (!this._shareCanvas) {
        this._shareCanvas = api.createCanvas();
      }
      drawShareCard(this._shareCanvas, {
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

    const fm = victoryData ? `&fm=${victoryData.moves}&fs=${victoryData.stars}` : '';
    let query = `mode=${snap.mode}`;
    if (snap.mode === 'custom' && snap.spec) {
      query += `&shape=${snap.spec.shapeId}&diff=${snap.spec.difficulty}&obj=${snap.spec.objective || 'free_blue'}&twist=${snap.spec.twistPreset || 'none'}&seed=${snap.spec.customSeed || 2026}`;
    } else if (snap.mode !== 'daily' && snap.mode !== 'weekly') {
      query += `&level=${snap.spec.num}`;
    }
    query += fm;

    this.engine.analytics.track('share_click', { mode: snap.mode, levelNum: snap.spec.num, hasVictory: Boolean(victoryData) }, this.engine.save);

    return {
      title: victoryData
        ? `我在《箭弦清音》${victoryData.moves}步通关第${snap.spec.num}关（编号${snap.fingerprint}），来同题PK！`
        : `指尖拨弦奏名曲！来《箭弦清音》挑战第${snap.spec.num}关（编号${snap.fingerprint}）！`,
      query,
      imageUrl,
    };
  }

  _setupShare() {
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

  _bindTouch() {
    if (!api || typeof api.onTouchStart !== 'function') return;
    api.onTouchStart((e) => {
      this.audio.unlock();
      this._dirty = true;
      const touches = e.touches || [];
      if (touches.length >= 2 && this.screen === 'play' && !this.modal) {
        const d = Math.hypot(touches[1].clientX - touches[0].clientX, touches[1].clientY - touches[0].clientY);
        this.touch.pinchDist = d;
        this.touch.pinchZoom = this.engine.renderer.zoom;
        this.touch.dragging = true;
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
      if (e.touches && e.touches.length > 0) return;
      const wasTap = !this.touch.dragging && !this.touch.strumming && !this.touch.moved;
      const t = e.changedTouches && e.changedTouches[0];
      this.touch.down = false;
      this.touch.pinchDist = 0;
      this.engine.endStrum();
      if (wasTap && t && this.screen === 'play' && !this.modal) {
        this.engine.tapAtLocal(t.clientX, t.clientY - this.boardTop);
      }
      this._dirty = true;
    });
  }

  _addBtn(x, y, w, h, onTap) {
    this.buttons.push({ x, y, w, h, onTap });
  }

  _render() {
    const ctx = this.ctx;
    const W = this.screenW;
    const H = this.screenH;
    this.buttons = [];

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const snap = this.hud || this.engine.getHudSnapshot();
    const theme = THEMES[snap.themeId] || THEMES.classic;

    if (this.screen === 'home') {
      this._renderHome(ctx, W, H, snap);
    } else {
      this._renderPlay(ctx, W, H, snap, theme);
    }

    // 关键防穿透保护：弹窗激活时清空底图全部热区，确保只响应弹窗按钮！
    if (this.modal) {
      this.buttons = [];
      this._renderModal(ctx, W, H, snap);
    }

    // 原生游戏圈悬浮按钮仅在首页且无任何弹窗时显示，绝不遮挡棋盘与弹窗！
    if (this.social) {
      this.social.setGameClubVisible(this.screen === 'home' && !this.modal);
    }

    // Toast 气泡置于棋盘顶部（绝不遮挡底部说明条与顶部 HUD！）
    if (this.toast && Date.now() < this.toast.until) {
      ctx.font = 'bold 12px sans-serif';
      const maxTw = W - 36;
      const cleanToast = fitCanvasText(ctx, this.toast.text, maxTw - 24);
      const tw = Math.min(maxTw, ctx.measureText(cleanToast).width + 26);
      const ty = this.screen === 'play' && !this.modal ? this.boardTop + 8 : this.menuBottom + 8;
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

  _renderHome(ctx, W, H, snap) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#38A8FF');
    bg.addColorStop(0.55, '#2563EB');
    bg.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const topY = this.menuTop;
    const h = this.menuHeight;
    const maxRight = this.menuLeft - 8;

    // 顶部左侧：星币钱包（点开目标/成就）+ 签到 + 设置
    const gearX = maxRight - h;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, gearX, topY, h, h, h * 0.5);
    ctx.fill();
    drawHeaderVectorIcon(ctx, 'gear', gearX + h * 0.5, topY + h * 0.5);
    this._addBtn(gearX, topY, h, h, () => this._openSettingsModal());

    const ckW = 68;
    const ckX = gearX - ckW - 6;
    ctx.fillStyle = snap.canCheckinToday ? '#F59E0B' : 'rgba(255,255,255,0.22)';
    rrect(ctx, ckX, topY, ckW, h, h * 0.5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(snap.canCheckinToday ? '🎁 签到' : `✓ ${snap.checkinStreak}天`, ckX + ckW * 0.5, topY + h * 0.5);
    this._addBtn(ckX, topY, ckW, h, () => {
      if (this.engine.canClaimDailyCheckin()) {
        this.engine.claimDailyCheckin();
      } else {
        this._openStatsModal('checkin');
      }
    });

    const walletW = Math.max(96, ckX - 20);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, 14, topY, walletW, h, h * 0.5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(fitCanvasText(ctx, `★ ${snap.totalStars} · ♪ ${snap.coins}`, walletW - 10), 14 + walletW * 0.5, topY + h * 0.5);
    this._addBtn(14, topY, walletW, h, () => this._openStatsModal('goals'));

    const sRects = this._getHomeSocialBarRects(W, H);
    const heroY = sRects.heroY;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('箭弦清音', W * 0.5, heroY);
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '12px sans-serif';
    ctx.fillText(`指尖方向拨弦 · 奏响十二名曲 · v${APP_VERSION}`, W * 0.5, heroY + 26);

    const playY = sRects.playY;
    const classicIdx = this.engine.getSavedLevelIdx('classic');
    const classicSpec = getLevelSpec('classic', classicIdx);
    const tier = formatDifficultyTier(classicSpec.difficulty);
    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, 22, playY, W - 44, 58, 18);
    ctx.fill();
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(classicIdx === 0 && snap.clearedCount === 0 ? '▶ 开始第 1 关' : `▶ 继续第 ${classicIdx + 1} 关`, W * 0.5, playY + 22);
    ctx.fillStyle = '#64748B';
    ctx.font = '11px sans-serif';
    ctx.fillText(fitCanvasText(ctx, `解救蓝箭 · ${classicSpec.name} · ${tier.label}`, W - 76), W * 0.5, playY + 43);
    this._addBtn(22, playY, W - 44, 58, () => this._enterPlayMode('classic', classicIdx));

    // 3 键快捷功能栏：选关/工坊 | 目标成就 | 好友排行
    const shortcutY = sRects.shortcutY;
    const claimableGoals = this.engine.getNewcomerGoalStatuses().filter((g) => g.done && !g.claimed).length;
    const shortcuts = [
      { lbl: '🗺 选关工坊', fn: () => this._openLevelsModal('campaign') },
      { lbl: claimableGoals > 0 ? `🎯 目标(${claimableGoals})` : '🎯 目标成就', fn: () => this._openStatsModal(claimableGoals > 0 ? 'goals' : 'checkin') },
      { lbl: '🏆 好友排行', fn: () => this._openFriendRank('campaign') },
    ];
    const sg = 8;
    const sw = (W - 44 - sg * 2) / 3;
    shortcuts.forEach((sc, i) => {
      const sx = 22 + i * (sw + sg);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      rrect(ctx, sx, shortcutY, sw, 30, 11);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sc.lbl, sx + sw * 0.5, shortcutY + 15);
      this._addBtn(sx, shortcutY, sw, 30, sc.fn);
    });

    // 今日真实日期（解决 📅 固定显示 7 月 17 日的问题）
    const todayStr = getTodayKey();
    const todayMonth = Number(todayStr.slice(5, 7));
    const todayDay = String(Number(todayStr.slice(8, 10)));

    const cards = [
      { label: `每日挑战 · ${todayMonth}/${todayDay}`, sub: snap.dailyCompletedToday ? '✓ 今日已破' : '全球同题', mode: 'daily', liveCal: true },
      { label: '📆 每周试炼', sub: snap.weeklyCompletedThisWeek ? '✓ 本周已破' : '首通 +45♪', mode: 'weekly' },
      { label: '✨ 全图清空', sub: snap.unlocks.modes.clear_all ? '解压连击' : '过2关解锁', mode: 'clear_all' },
      { label: '🧩 机关奇遇', sub: snap.unlocks.modes.twist ? '循序六大机关' : '过4关解锁', mode: 'twist' },
      { label: '🎼 音律乐章', sub: snap.unlocks.modes.concert ? '真节拍演奏' : '过5关解锁', mode: 'concert' },
      { label: '⚡ 限时冲刺', sub: snap.unlocks.modes.rush ? '60秒极速' : '过3关解锁', mode: 'rush' },
      { label: '💿 唱片与装扮', sub: '12曲/6乐器/8画纸/箭肤', mode: 'album' },
      { label: '🛠 自定义工坊', sub: '22款剪影自由造关', mode: 'custom' },
    ];
    const cw = (W - 54) * 0.5;
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 22 + col * (cw + 10);
      const cy = sRects.gridY + row * 54;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rrect(ctx, cx, cy, cw, 47, 14);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      if (c.liveCal) {
        drawLiveCalendarBadge(ctx, cx + 22, cy + 17, 17, todayDay);
        ctx.fillText(fitCanvasText(ctx, c.label, cw - 40), cx + cw * 0.5 + 8, cy + 17);
      } else {
        ctx.fillText(fitCanvasText(ctx, c.label, cw - 14), cx + cw * 0.5, cy + 17);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '10px sans-serif';
      ctx.fillText(fitCanvasText(ctx, c.sub, cw - 14), cx + cw * 0.5, cy + 34);
      this._addBtn(cx, cy, cw, 47, () => {
        if (c.mode === 'album') {
          this._openAlbumModal('songs1');
          return;
        }
        if (c.mode === 'custom') {
          this._openLevelsModal('custom');
          return;
        }
        if (c.mode !== 'daily' && c.mode !== 'weekly' && !snap.unlocks.modes[c.mode]) {
          this._showToast(`🔒 ${c.label}：${c.sub}（可在设置中一键全开）`, 2200);
          return;
        }
        const targetIdx = c.mode === 'daily' || c.mode === 'weekly' || c.mode === 'rush' ? 0 : this.engine.getSavedLevelIdx(c.mode);
        this._enterPlayMode(c.mode, targetIdx);
      });
    });

    // 微信官方开放能力 3 键社交栏：游戏圈（原生叠加槽位）| 朋友推荐/评价 | 排行超越提醒
    if (sRects.fits) {
      if (!this.social.hasNativeGameClubButton()) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        rrect(ctx, sRects.club.x, sRects.club.y, sRects.club.w, sRects.club.h, 11);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💬 游戏圈', sRects.club.x + sRects.club.w * 0.5, sRects.club.y + sRects.club.h * 0.5);
        this._addBtn(sRects.club.x, sRects.club.y, sRects.club.w, sRects.club.h, () => {
          this._showToast('请在微信手机端体验官方游戏圈社区', 2000);
        });
      }

      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rrect(ctx, sRects.recommend.x, sRects.recommend.y, sRects.recommend.w, sRects.recommend.h, 11);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        this.social.hasRecommended ? '✓ 已推荐' : '👍 推荐游戏',
        sRects.recommend.x + sRects.recommend.w * 0.5,
        sRects.recommend.y + sRects.recommend.h * 0.5
      );
      this._addBtn(sRects.recommend.x, sRects.recommend.y, sRects.recommend.w, sRects.recommend.h, () => this._onRecommendTap());

      ctx.fillStyle = this.social.rankSubscribed ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.16)';
      rrect(ctx, sRects.remind.x, sRects.remind.y, sRects.remind.w, sRects.remind.h, 11);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        this.social.rankSubscribed ? '✓ 已订提醒' : '🔔 超越提醒',
        sRects.remind.x + sRects.remind.w * 0.5,
        sRects.remind.y + sRects.remind.h * 0.5
      );
      this._addBtn(sRects.remind.x, sRects.remind.y, sRects.remind.w, sRects.remind.h, () => this._onRankRemindTap());
    }

    // 微信小游戏合规底栏：居中展示完整标准《健康游戏忠告》
    const footY = sRects.footY;
    if (footY + 32 <= H) {
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', W * 0.5, footY + 9);
      ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', W * 0.5, footY + 24);
    }
  }

  _renderPlay(ctx, W, H, snap, theme) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    const hdrGrad = ctx.createLinearGradient(0, 0, W, this.headerHeight);
    hdrGrad.addColorStop(0, '#3B82F6');
    hdrGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, this.headerHeight);

    const row1Y = this.menuTop;
    const row1H = this.menuHeight;
    const mid1Y = row1Y + row1H * 0.5;

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, 12, row1Y, 56, row1H, row1H * 0.5);
    ctx.fill();
    drawHeaderVectorIcon(ctx, 'home', 25, mid1Y);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('首页', 36, mid1Y);
    this._addBtn(12, row1Y, 56, row1H, () => {
      this.audio.stopRecital();
      this.engine.abandonCurrentLevel('return_home');
      this.screen = 'home';
      this.modal = null;
      this.engine.setPaused(true);
    });

    const iconBtns = [
      { kind: 'sound', fn: () => this.engine.toggleMute() },
      { kind: 'gear', fn: () => this._openSettingsModal() },
      { kind: 'disc', fn: () => this._openAlbumModal('songs1') },
    ];
    let rightCursor = this.menuLeft - 8;
    iconBtns.forEach((ib) => {
      rightCursor -= row1H + 4;
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      rrect(ctx, rightCursor, row1Y, row1H, row1H, row1H * 0.5);
      ctx.fill();
      drawHeaderVectorIcon(ctx, ib.kind, rightCursor + row1H * 0.5, mid1Y, Boolean(snap.muted));
      this._addBtn(rightCursor, row1Y, row1H, row1H, ib.fn);
    });

    // 标题严格截断加省略号（绝不横向压扁！点击标题可直接选关）
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    const rawTitle = snap.isShareChallenge
      ? '★ 好友同题挑战'
      : snap.mode === 'daily' || snap.mode === 'weekly' || snap.mode === 'rush' || snap.mode === 'custom'
        ? snap.spec.name
        : `第${snap.spec.num}关 · ${snap.spec.name}`;
    const titleMaxW = Math.max(72, rightCursor - 82);
    ctx.fillText(fitCanvasText(ctx, rawTitle, titleMaxW), 76, mid1Y);
    this._addBtn(74, row1Y, titleMaxW, row1H, () => this._openLevelsModal('campaign'));

    // 第 2 行：档位 + 步数/限时倒计时/音符币 + 连击 + 矢量高清红心
    const row2Y = this.menuBottom + 20;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '12px sans-serif';
    if (snap.mode === 'rush') {
      ctx.fillText(`⏰ ${Math.max(0, this.engine.rushTimeLeft).toFixed(1)}秒 · 积分 ${snap.rushScore}`, 14, row2Y);
    } else {
      const baseMeta = `${snap.diffTier?.label || '入门 ★'} · 步数 ${snap.moves}/${snap.parMoves} · `;
      ctx.fillText(baseMeta, 14, row2Y);
      const coinX = 14 + ctx.measureText(baseMeta).width;
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`♪ ${snap.coins}`, coinX, row2Y);
    }

    if (snap.combo >= 3) {
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`🔥×${snap.combo}`, W - 82, row2Y);
    }

    const totalHearts = 3;
    const heartGap = 21;
    const heartRightCx = W - 20;
    for (let i = 0; i < totalHearts; i++) {
      const hx = heartRightCx - (totalHearts - 1 - i) * heartGap;
      drawVectorHeart(ctx, hx, row2Y + 0.5, 8.2, i < snap.lives);
    }

    // 音乐律动条 + 共鸣齐飞按钮
    const barY = this.headerHeight + 4;
    const barW = snap.chordReady ? W - 126 : W - 28;
    ctx.fillStyle = theme.isDark ? '#1E293B' : '#F1F5F9';
    rrect(ctx, 14, barY, barW, 28, 14);
    ctx.fill();
    if (snap.harmonyCharge > 0) {
      ctx.fillStyle = 'rgba(59, 130, 246, 0.18)';
      rrect(ctx, 14, barY, Math.max(18, (barW * snap.harmonyCharge) / 100), 28, 14);
      ctx.fill();
    }
    ctx.fillStyle = theme.isDark ? '#F8FAFC' : '#1E293B';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    const barLabel = `♪ ${snap.songShortName} (${snap.phraseProgress?.stepInPhrase || 0}/${snap.phraseProgress?.phraseLength || 8}) · ${ENSEMBLE_LABELS[snap.musicTier] || '清音独奏'}`;
    ctx.fillText(fitCanvasText(ctx, barLabel, barW - 22), 24, barY + 14);
    this._addBtn(14, barY, barW, 28, () => this._openAlbumModal('songs1'));

    if (snap.chordReady) {
      const cbX = W - 106;
      ctx.fillStyle = '#F59E0B';
      rrect(ctx, cbX, barY, 92, 28, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText('✨ 共鸣齐飞', cbX + 46, barY + 14);
      this._addBtn(cbX, barY, 92, 28, () => this.engine.triggerChordBurst());
    }

    ctx.drawImage(this.boardCanvas, 0, this.boardTop, W, this.boardHeight);

    if (snap.isPannedOrZoomed) {
      const rcX = W - 74;
      const rcY = this.boardTop + 8;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      rrect(ctx, rcX, rcY, 62, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('◎ 居中', rcX + 31, rcY + 13);
      this._addBtn(rcX, rcY, 62, 26, () => this.engine.resetCamera());
    }

    // 棋盘底部轻盈引导条（严格省略号截断，不压扁，且与顶部 Toast 彻底分离零遮挡！）
    let subText = '';
    if (snap.toolMode === 'reverse') subText = '反转模式：点击任意箭头翻转首尾（自动防死锁）';
    else if (snap.isOnboarding) subText = '👆 点击前方无遮挡的黑色箭头飞出，解救中央蓝箭！';
    else if (snap.bonusClearing) subText = '✨ 蓝箭已脱困！全向自由拨弦清场领 +15♪！';
    else if (snap.spec && snap.spec.desc) subText = snap.spec.desc;
    if (subText) {
      const sy = this.boardTop + this.boardHeight - 28;
      ctx.fillStyle = snap.toolMode === 'reverse' ? 'rgba(124, 58, 237, 0.9)' : theme.isDark ? 'rgba(30, 41, 59, 0.88)' : 'rgba(248, 250, 252, 0.92)';
      rrect(ctx, 14, sy, W - 28, 24, 12);
      ctx.fill();
      ctx.fillStyle = snap.toolMode === 'reverse' ? '#FFFFFF' : theme.isDark ? '#E2E8F0' : '#475569';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fitCanvasText(ctx, subText, W - 46), W * 0.5, sy + 12);
    }

    // P0-6 渐进解锁工具栏（与网页版对齐：第 1 关仅展示 提示+重来，随通关逐步开放射线/撤回/反转/缩放！）
    const dockY = this.boardTop + this.boardHeight + 6;
    const uTools = snap.unlocks?.tools || { hint: true, restart: true, sightlines: true, reverse: true, undo: true, zoom: true };
    const allTools = [
      {
        key: 'hint',
        show: true,
        val: snap.isFreeOnboardingHints ? '∞' : String(snap.remainingHints),
        name: '提示',
        color: '#2563EB',
        active: false,
        disabled: false,
        fn: () => this._onHintTap(),
      },
      {
        key: 'sightlines',
        show: Boolean(uTools.sightlines),
        val: snap.showSightlines ? 'ON' : '◎',
        name: '射线',
        color: '#0284C7',
        active: snap.showSightlines,
        disabled: false,
        fn: () => this.engine.toggleSightlines(),
      },
      {
        key: 'reverse',
        show: Boolean(uTools.reverse),
        val: String(snap.reverseCharges),
        name: '反转',
        color: '#7C3AED',
        active: snap.toolMode === 'reverse',
        disabled: false,
        fn: () => this._onReverseTap(),
      },
      {
        key: 'undo',
        show: Boolean(uTools.undo),
        val: String(snap.undoCharges),
        name: '撤回',
        color: '#475569',
        active: false,
        disabled: !snap.canUndo && !(snap.undoCharges <= 0 && this.engine.state.undoStack.length > 0),
        fn: () => this._onUndoTap(),
      },
      {
        key: 'zoom',
        show: Boolean(uTools.zoom || snap.zoomPercent > 102),
        val: `${snap.zoomPercent}%`,
        name: '缩放',
        color: '#0F766E',
        active: snap.zoomPercent > 102,
        disabled: false,
        fn: () => this.engine.cycleZoom(),
      },
      {
        key: 'restart',
        show: true,
        val: '↻',
        name: '重来',
        color: '#DC2626',
        active: false,
        disabled: false,
        fn: () => this._restartCurrentLevel(),
      },
    ];
    const tools = allTools.filter((t) => t.show);
    const bw = (W - 24 - (tools.length - 1) * 5) / tools.length;
    tools.forEach((tb, idx) => {
      const bx = 12 + idx * (bw + 5);
      ctx.fillStyle = tb.active ? '#2563EB' : theme.isDark ? '#1E293B' : '#FFFFFF';
      ctx.globalAlpha = tb.disabled ? 0.42 : 1;
      rrect(ctx, bx, dockY, bw, 46, 12);
      ctx.fill();
      ctx.strokeStyle = tb.active ? '#2563EB' : theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.09)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = tb.active ? '#FFFFFF' : theme.isDark ? '#93C5FD' : tb.color;
      ctx.font = tb.val.length >= 4 ? 'bold 11px sans-serif' : 'bold 14px sans-serif';
      ctx.fillText(tb.val, bx + bw * 0.5, dockY + 16);

      ctx.fillStyle = tb.active ? 'rgba(255,255,255,0.92)' : theme.isDark ? '#CBD5E1' : '#334155';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(tb.name, bx + bw * 0.5, dockY + 34);
      ctx.globalAlpha = 1;
      if (!tb.disabled) this._addBtn(bx, dockY, bw, 46, tb.fn);
    });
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
          } else {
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
          } else {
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

  _renderModal(ctx, W, H, snap) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.fillRect(0, 0, W, H);

    const mw = Math.min(338, W - 28);
    let mh = 340;
    if (['rank', 'album', 'stats', 'levels'].includes(this.modal.type)) mh = Math.min(470, H - 72);
    else if (this.modal.type === 'settings') mh = Math.min(448, H - 72);
    else if (this.modal.type === 'mechanic_intro') mh = 304;
    else if (this.modal.type === 'confirm_buy') mh = 248;
    else if (this.modal.type === 'victory') mh = 352;
    else if (this.modal.type === 'gameover') mh = 316;

    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, mx, my, mw, mh, 22);
    ctx.fill();

    if (this.modal.type === 'rank') {
      this._renderRankModal(ctx, W, mx, my, mw, mh);
      return;
    }
    if (this.modal.type === 'album') {
      this._renderAlbumModal(ctx, W, mx, my, mw, mh, snap);
      return;
    }
    if (this.modal.type === 'settings') {
      this._renderSettingsModal(ctx, W, mx, my, mw, mh, snap);
      return;
    }
    if (this.modal.type === 'stats') {
      this._renderStatsModal(ctx, W, mx, my, mw, mh, snap);
      return;
    }
    if (this.modal.type === 'levels') {
      this._renderLevelsModal(ctx, W, mx, my, mw, mh, snap);
      return;
    }
    if (this.modal.type === 'mechanic_intro') {
      this._renderMechanicIntroModal(ctx, W, mx, my, mw, mh);
      return;
    }
    if (this.modal.type === 'confirm_buy') {
      this._renderConfirmBuyModal(ctx, W, mx, my, mw, mh, snap);
      return;
    }

    const d = this.modal.data || {};
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (this.modal.type === 'victory') {
      ctx.fillStyle = '#F59E0B';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('★'.repeat(d.stars || 3) + '☆'.repeat(3 - (d.stars || 3)), W * 0.5, my + 34);
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(d.isBonusClearSummary ? '全图完美清场！' : '通关成功！', W * 0.5, my + 68);
      ctx.fillStyle = '#D97706';
      ctx.font = 'bold 13px sans-serif';
      const coinShow = this._victoryDoubleClaimed ? (d.coinsEarned || 0) * 2 : d.coinsEarned || 0;
      const rewardLine =
        coinShow > 0
          ? `+${coinShow} ♪ 音符币 · ${d.moves}步 / 最优${d.parMoves}步`
          : `${d.moves}步 / 最优${d.parMoves}步 · 最高连击×${d.maxCombo || 1}`;
      ctx.fillText(fitCanvasText(ctx, rewardLine, mw - 28), W * 0.5, my + 98);
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.fillText(fitCanvasText(ctx, d.starHint || '', mw - 28), W * 0.5, my + 124);

      ctx.fillStyle = '#2563EB';
      rrect(ctx, mx + 20, my + 148, mw - 40, 44, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(fitCanvasText(ctx, d.nextLabel || '下一关 →', mw - 60), W * 0.5, my + 170);
      this._addBtn(mx + 20, my + 148, mw - 40, 44, () => {
        this.audio.stopRecital();
        const curMode = this.engine.mode;
        const target = this.engine.resolveNextLevelTarget();
        this.modal = null;
        this.adManager.maybeShowInterstitial(curMode, this.engine.save.stats?.totalLevelsCleared || 0);
        this._enterPlayMode(target.mode, target.arg, target.options);
      });

      // P0-3 没配广告时隐藏「看广告双倍领币」，将战绩海报铺满！
      const showDoubleBtn = Boolean(this.adManager.hasRewardedAd() && d.canDoubleCoins);
      if (showDoubleBtn) {
        const half = (mw - 50) * 0.5;
        const canDouble = !this._victoryDoubleClaimed;
        ctx.fillStyle = canDouble ? '#FEF3C7' : '#F1F5F9';
        rrect(ctx, mx + 20, my + 204, half, 38, 12);
        ctx.fill();
        ctx.fillStyle = canDouble ? '#B45309' : '#94A3B8';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(this._victoryDoubleClaimed ? '✓ 已双倍领取' : '📺 双倍领币', mx + 20 + half * 0.5, my + 223);
        if (canDouble) {
          this._addBtn(mx + 20, my + 204, half, 38, () => {
            this.adManager.showRewardedVideo('double_victory').then((r) => {
              if (r.rewarded && this.engine.claimDoubleVictoryCoins({ source: r.source }) > 0) {
                this._victoryDoubleClaimed = true;
              } else if (!r.rewarded) {
                this._showToast('完整观看广告后可双倍领取本关音符币');
              }
              this._dirty = true;
            });
          });
        }

        ctx.fillStyle = '#EFF6FF';
        rrect(ctx, mx + 30 + half, my + 204, half, 38, 12);
        ctx.fill();
        ctx.fillStyle = '#1D4ED8';
        ctx.fillText('🎨 战绩海报', mx + 30 + half * 1.5, my + 223);
        this._addBtn(mx + 30 + half, my + 204, half, 38, () => this._shareVictoryPoster(d));
      } else {
        ctx.fillStyle = '#EFF6FF';
        rrect(ctx, mx + 20, my + 204, mw - 40, 38, 12);
        ctx.fill();
        ctx.fillStyle = '#1D4ED8';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText('🎨 生成精美战绩海报分享', W * 0.5, my + 223);
        this._addBtn(mx + 20, my + 204, mw - 40, 38, () => this._shareVictoryPoster(d));
      }

      const subBtns = [
        { lbl: '📤 转发', fn: () => api.shareAppMessage && api.shareAppMessage(this._buildDynamicSharePayload(d)) },
        { lbl: '🎧 回放', fn: () => d.recital && this.audio.playRecital(d.recital) },
        ...(d.remaining > 0 && !d.isAllCleared && !d.isBonusClearSummary
          ? [{ lbl: '✨ 清场', fn: () => { this.modal = null; this.engine.continueBonusClearing(); } }]
          : []),
        { lbl: '↻ 重玩', fn: () => this._restartCurrentLevel() },
      ];
      const sw = (mw - 40 - (subBtns.length - 1) * 6) / subBtns.length;
      subBtns.forEach((sb, idx) => {
        const sx = mx + 20 + idx * (sw + 6);
        ctx.fillStyle = '#F1F5F9';
        rrect(ctx, sx, my + 252, sw, 38, 12);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(sb.lbl, sx + sw * 0.5, my + 271);
        this._addBtn(sx, my + 252, sw, 38, sb.fn);
      });

      if ((d.stars || 0) >= 3 && !this.social.hasRecommended) {
        ctx.fillStyle = '#2563EB';
        ctx.font = '12px sans-serif';
        ctx.fillText('👍 喜欢《箭弦清音》？点此推荐给微信朋友 ›', W * 0.5, my + 316);
        this._addBtn(mx + 20, my + 300, mw - 40, 30, () => this._onRecommendTap());
      }
    } else if (this.modal.type === 'gameover') {
      const isTimeout = d.cause === 'timeout';
      const hasAd = this.adManager.hasRewardedAd();
      ctx.fillStyle = '#EF4444';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(isTimeout ? `⏰ 限时结束 · 连闯 ${d.rushStage || 0} 关` : '💔 红心耗尽', W * 0.5, my + 56);
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      const subMsg = isTimeout
        ? `本局总分 ${d.rushScore || 0}（最高 ${d.bestRush || 0} 关）`
        : hasAd
          ? '观看赞助短片即可续命 +1 心并保留当前棋盘'
          : `可用 ${COIN_REVIVE_COST} 音符币续命 +1 心（当前余额 ${snap.coins}♪）`;
      ctx.fillText(fitCanvasText(ctx, subMsg, mw - 32), W * 0.5, my + 98);

      if (d.canRevive) {
        ctx.fillStyle = '#2563EB';
        rrect(ctx, mx + 22, my + 140, mw - 44, 46, 14);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(hasAd ? '📺 看广告续命复活 (+1心)' : `♪ ${COIN_REVIVE_COST}币续命复活 (+1心)`, W * 0.5, my + 163);
        this._addBtn(mx + 22, my + 140, mw - 44, 46, () => {
          if (hasAd) {
            this.adManager.showRewardedVideo('revive').then((r) => {
              if (r.rewarded) {
                this.modal = null;
                this.engine.revive({ source: r.source });
              } else if (r.error === 'fallback_limit') {
                if (this.engine.reviveWithCoins()) this.modal = null;
              } else {
                this._showToast('完整观看后即可复活续命');
              }
              this._dirty = true;
            });
          } else {
            if (this.engine.reviveWithCoins()) {
              this.modal = null;
            }
          }
        });
      }

      const retryY = d.canRevive ? my + 202 : my + 156;
      ctx.fillStyle = d.canRevive ? '#F1F5F9' : '#2563EB';
      rrect(ctx, mx + 22, retryY, mw - 44, 44, 14);
      ctx.fill();
      ctx.fillStyle = d.canRevive ? '#334155' : '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('重新挑战本关', W * 0.5, retryY + 22);
      this._addBtn(mx + 22, retryY, mw - 44, 44, () => this._restartCurrentLevel());
    }
  }

  _renderRankModal(ctx, W, mx, my, mw, mh) {
    const rd = this.modal.data || {};
    const selfInfo = rd.self || this._getSelfRankPayload();
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏆 微信好友清音榜', mx + 16, my + 24);

    ctx.fillStyle = '#EFF6FF';
    rrect(ctx, mx + mw - 122, my + 11, 108, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const badgeTxt =
      this._rankTab === 'daily'
        ? selfInfo.dailyMoves > 0
          ? `我: ${selfInfo.dailyMoves}步`
          : '今日未挑战'
        : `我: ${selfInfo.cleared}关 · ★${selfInfo.stars}`;
    ctx.fillText(fitCanvasText(ctx, badgeTxt, 98), mx + mw - 68, my + 24);

    // 双榜切换标签：闯关总榜 | 今日同题榜
    const rTabs = [
      { id: 'campaign', lbl: '🏆 闯关总榜' },
      { id: 'daily', lbl: '📅 今日同题榜' },
    ];
    const rtw = (mw - 38) * 0.5;
    rTabs.forEach((rt, idx) => {
      const tx = mx + 16 + idx * (rtw + 6);
      const on = this._rankTab === rt.id;
      ctx.fillStyle = on ? '#2563EB' : '#F1F5F9';
      rrect(ctx, tx, my + 44, rtw, 28, 10);
      ctx.fill();
      ctx.fillStyle = on ? '#FFFFFF' : '#475569';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(rt.lbl, tx + rtw * 0.5, my + 58);
      this._addBtn(tx, my + 44, rtw, 28, () => {
        if (this._rankTab !== rt.id) {
          this._rankTab = rt.id;
          this._postShowFriendRank();
        }
      });
    });

    const boardX = mx + 10;
    const boardY = my + 78;
    const boardW = mw - 20;
    const boardH = mh - 136;

    let drewShared = false;
    const shared = this._odc && this._odc.canvas ? this._odc.canvas : api.getOpenDataContext ? api.getOpenDataContext().canvas : null;
    if (shared && shared.width > 0 && shared.height > 0) {
      try {
        ctx.drawImage(shared, boardX, boardY, boardW, boardH);
        drewShared = true;
      } catch {}
    }
    if (!drewShared) {
      ctx.fillStyle = '#F8FAFC';
      rrect(ctx, boardX + 6, boardY + 12, boardW - 12, boardH - 24, 14);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        this._rankTab === 'daily'
          ? selfInfo.dailyMoves > 0
            ? `我今日成绩：${selfInfo.dailyMoves} 步 · ${selfInfo.dailyTime}秒`
            : '今日每日挑战尚未通关'
          : `我的战绩：已通 ${selfInfo.cleared} 关 · 累计 ★ ${selfInfo.stars}`,
        W * 0.5,
        boardY + boardH * 0.44
      );
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.fillText('转发邀请微信好友一起闯关同榜 PK！', W * 0.5, boardY + boardH * 0.58);
    }

    const btnY = my + mh - 48;
    const gap = 8;
    const rankBtns = [
      {
        lbl: this.social.rankSubscribed ? '✓ 提醒开' : '🔔 提醒',
        bg: this.social.rankSubscribed ? '#ECFDF5' : '#FEF3C7',
        fg: this.social.rankSubscribed ? '#047857' : '#B45309',
        fn: () => this._onRankRemindTap(),
      },
      rd.authDenied && typeof api.openSetting === 'function'
        ? {
            lbl: '🔑 授权',
            bg: '#EFF6FF',
            fg: '#1D4ED8',
            fn: () => {
              api.openSetting({
                success: (res) => {
                  if (res && res.authSetting && res.authSetting['scope.WxFriendInteraction']) {
                    if (this.modal && this.modal.type === 'rank') this.modal.data.authDenied = false;
                    this._uploadCloudScore(() => this._postShowFriendRank());
                  }
                },
              });
            },
          }
        : {
            lbl: '📤 邀请',
            bg: '#EFF6FF',
            fg: '#1D4ED8',
            fn: () => api.shareAppMessage && api.shareAppMessage(this._buildDynamicSharePayload(null)),
          },
      {
        lbl: '关闭',
        bg: '#2563EB',
        fg: '#FFFFFF',
        fn: () => this._closeFriendRank(),
      },
    ];
    const rbW = (mw - 32 - gap * (rankBtns.length - 1)) / rankBtns.length;
    rankBtns.forEach((rb, i) => {
      const bx = mx + 16 + i * (rbW + gap);
      ctx.fillStyle = rb.bg;
      rrect(ctx, bx, btnY, rbW, 36, 12);
      ctx.fill();
      ctx.fillStyle = rb.fg;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(rb.lbl, bx + rbW * 0.5, btnY + 18);
      this._addBtn(bx, btnY, rbW, 36, rb.fn);
    });
  }

  _renderAlbumModal(ctx, W, mx, my, mw, mh, snap) {
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`💿 唱片与装扮（♪ ${snap.coins}）`, mx + 16, my + 24);

    // 4 大分页：名曲1-6 | 名曲7-12 | 乐器库 | 画纸/箭肤
    const tabs = [
      { id: 'songs1', lbl: '曲1-6' },
      { id: 'songs2', lbl: '曲7-12' },
      { id: 'timbres', lbl: '乐器库' },
      { id: 'looks', lbl: '画纸/箭肤' },
    ];
    const tw = (mw - 32 - 15) / 4;
    tabs.forEach((tb, ti) => {
      const tx = mx + 16 + ti * (tw + 5);
      const on = this._albumTab === tb.id;
      ctx.fillStyle = on ? '#2563EB' : '#F1F5F9';
      rrect(ctx, tx, my + 44, tw, 28, 10);
      ctx.fill();
      ctx.fillStyle = on ? '#FFFFFF' : '#475569';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tb.lbl, tx + tw * 0.5, my + 58);
      this._addBtn(tx, my + 44, tw, 28, () => {
        this._albumTab = tb.id;
      });
    });

    if (this._albumTab === 'timbres') {
      const curT = snap.timbreOverride || 'auto';
      TIMBRE_CATALOG.forEach((tb, idx) => {
        const sy = my + 84 + idx * 46;
        const unlocked = this.engine.isTimbreUnlocked(tb.id);
        const active = curT === tb.id;
        ctx.fillStyle = active ? '#EFF6FF' : '#F8FAFC';
        rrect(ctx, mx + 16, sy, mw - 32, 39, 10);
        ctx.fill();
        ctx.fillStyle = active ? '#1D4ED8' : '#1E293B';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(fitCanvasText(ctx, `${tb.icon} ${tb.name}`, mw - 120), mx + 26, sy + 20);
        ctx.textAlign = 'right';
        ctx.fillStyle = unlocked ? '#2563EB' : '#D97706';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(active ? '使用中' : unlocked ? '装备' : `🔒 ♪${tb.coins}`, mx + mw - 26, sy + 20);
        this._addBtn(mx + 16, sy, mw - 32, 39, () => {
          if (!unlocked) this.engine.unlockTimbre(tb.id);
          else this.engine.selectTimbre(tb.id);
        });
      });
    } else if (this._albumTab === 'looks') {
      // 子分页：8套画纸主题 | 5套箭头皮肤
      const subW = (mw - 38) * 0.5;
      [
        { id: 'themes', lbl: `🎨 画纸主题 (${THEME_ORDER.length})` },
        { id: 'skins', lbl: `✦ 箭头皮肤 (${ARROW_SKIN_CATALOG.length})` },
      ].forEach((st, i) => {
        const sx = mx + 16 + i * (subW + 6);
        const on = this._looksSubTab === st.id;
        ctx.fillStyle = on ? '#EFF6FF' : '#F8FAFC';
        rrect(ctx, sx, my + 80, subW, 26, 8);
        ctx.fill();
        ctx.fillStyle = on ? '#1D4ED8' : '#64748B';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.lbl, sx + subW * 0.5, my + 93);
        this._addBtn(sx, my + 80, subW, 26, () => {
          this._looksSubTab = st.id;
        });
      });

      if (this._looksSubTab === 'themes') {
        const cw = (mw - 42) * 0.5;
        THEME_ORDER.forEach((tid, idx) => {
          const t = THEMES[tid];
          if (!t) return;
          const col = idx % 2;
          const row = Math.floor(idx / 2);
          const cx = mx + 16 + col * (cw + 10);
          const cy = my + 114 + row * 68;
          const unlocked = this.engine.isThemeUnlocked(tid);
          const active = snap.themeId === tid;
          const cost = THEME_UNLOCK_COSTS[tid] || 0;
          const ms = THEME_MILESTONE_LEVELS[tid];

          ctx.fillStyle = active ? '#EFF6FF' : '#F8FAFC';
          rrect(ctx, cx, cy, cw, 60, 12);
          ctx.fill();
          if (active) {
            ctx.strokeStyle = '#2563EB';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          // 画纸色圆预览
          ctx.beginPath();
          ctx.arc(cx + 22, cy + 30, 11, 0, Math.PI * 2);
          ctx.fillStyle = t.bg;
          ctx.fill();
          ctx.strokeStyle = 'rgba(15,23,42,0.2)';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(cx + 22, cy + 30, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = t.blue;
          ctx.fill();

          ctx.textAlign = 'left';
          ctx.fillStyle = active ? '#1D4ED8' : '#1E293B';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(fitCanvasText(ctx, t.name, cw - 44), cx + 40, cy + 21);
          ctx.fillStyle = unlocked ? '#2563EB' : '#D97706';
          ctx.font = '10px sans-serif';
          const statusTxt = active ? '✓ 使用中' : unlocked ? '点击切换' : ms ? `♪${cost} 或 ${ms}关` : `🔒 ♪${cost}`;
          ctx.fillText(fitCanvasText(ctx, statusTxt, cw - 44), cx + 40, cy + 41);

          this._addBtn(cx, cy, cw, 60, () => {
            if (!unlocked) this.engine.unlockTheme(tid);
            else this.engine.setTheme(tid);
          });
        });
      } else {
        const curSkin = snap.arrowSkin || 'classic';
        ARROW_SKIN_CATALOG.forEach((sk, idx) => {
          const sy = my + 114 + idx * 54;
          const unlocked = this.engine.isSkinUnlocked(sk.id);
          const active = curSkin === sk.id;
          ctx.fillStyle = active ? '#EFF6FF' : '#F8FAFC';
          rrect(ctx, mx + 16, sy, mw - 32, 47, 11);
          ctx.fill();
          ctx.textAlign = 'left';
          ctx.fillStyle = active ? '#1D4ED8' : '#1E293B';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`${sk.icon} ${sk.name}`, mx + 26, sy + 16);
          ctx.fillStyle = '#64748B';
          ctx.font = '10px sans-serif';
          ctx.fillText(fitCanvasText(ctx, sk.desc, mw - 122), mx + 26, sy + 34);
          ctx.textAlign = 'right';
          ctx.fillStyle = unlocked ? '#2563EB' : '#D97706';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText(active ? '使用中' : unlocked ? '装备' : `🔒 ♪${sk.coins}`, mx + mw - 24, sy + 24);
          this._addBtn(mx + 16, sy, mw - 32, 47, () => {
            if (!unlocked) this.engine.unlockSkin(sk.id);
            else this.engine.selectSkin(sk.id);
          });
        });
      }
    } else {
      const list = this._albumTab === 'songs1' ? SONGS.slice(0, 6) : SONGS.slice(6, 12);
      list.forEach((song, idx) => {
        const sy = my + 84 + idx * 46;
        const unlocked = this.engine.isSongUnlocked(song.id);
        const active = snap.songId === song.id;
        const rule = SONG_UNLOCK_RULES[song.id] || { stars: 0, coins: 60 };
        ctx.fillStyle = active ? '#EFF6FF' : '#F8FAFC';
        rrect(ctx, mx + 16, sy, mw - 32, 39, 10);
        ctx.fill();
        ctx.fillStyle = active ? '#1D4ED8' : '#1E293B';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(fitCanvasText(ctx, `${unlocked ? '💿' : '🔒'} ${song.name}`, mw - 126), mx + 26, sy + 19);
        ctx.textAlign = 'right';
        ctx.fillStyle = unlocked ? '#2563EB' : '#D97706';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(
          active ? '演奏中' : unlocked ? '选用' : `★${rule.stars}/♪${rule.coins}`,
          mx + mw - 24,
          sy + 19
        );
        this._addBtn(mx + 16, sy, mw - 32, 39, () => {
          if (!unlocked) {
            const res = this.engine.unlockSong(song.id);
            if (!res.ok) return;
          }
          this.engine.selectSong(song.id);
          this.audio.playSongPreview(song);
        });
      });
    }

    ctx.fillStyle = '#2563EB';
    rrect(ctx, mx + 20, my + mh - 48, mw - 40, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('完成返回', W * 0.5, my + mh - 30);
    this._addBtn(mx + 20, my + mh - 48, mw - 40, 36, () => this._closeModal());
  }

  _renderSettingsModal(ctx, W, mx, my, mw, mh, snap) {
    const st = snap.settings || {};
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 17px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('⚙ 偏好设置', mx + 18, my + 26);

    // 音量三档选择
    const volPct = Math.round((st.volume ?? 0.9) * 100);
    ctx.fillStyle = '#F8FAFC';
    rrect(ctx, mx + 16, my + 52, mw - 32, 54, 12);
    ctx.fill();
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`🔊 乐音音量 (${volPct}%)`, mx + 26, my + 79);
    [0, 50, 90].forEach((v, idx) => {
      const bx = mx + mw - 146 + idx * 42;
      const on = Math.abs(volPct - v) <= 15;
      ctx.fillStyle = on ? '#2563EB' : '#E2E8F0';
      rrect(ctx, bx, my + 65, 36, 28, 8);
      ctx.fill();
      ctx.fillStyle = on ? '#FFFFFF' : '#334155';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(v === 0 ? '静' : `${v}%`, bx + 18, my + 79);
      this._addBtn(bx, my + 65, 36, 28, () => this.engine.setVolume(v / 100));
    });

    const toggles = [
      {
        title: '✋ 方向拨弦手势',
        sub: '顺着箭头指向滑屏即可拨弦连扫飞出',
        on: st.strumEnabled !== false,
        fn: () => this.engine.setStrumEnabled(st.strumEnabled === false),
      },
      {
        title: '📳 触感震动反馈',
        sub: '放飞、解锁与撞击时给予轻震反馈',
        on: st.hapticEnabled !== false,
        fn: () => this.engine.setHapticEnabled(st.hapticEnabled === false),
      },
      {
        title: '👁 色弱友好纹理',
        sub: '为机关叠加独特几何边框与线型纹理',
        on: Boolean(st.colorblindMode),
        fn: () => this.engine.setColorblindMode(!st.colorblindMode),
      },
      {
        title: '🔓 解锁全部模式入口',
        sub: '跳过新手渐进解锁，立即开放全部玩法',
        on: Boolean(st.unlockAllModes),
        fn: () => this.engine.setUnlockAllModes(!st.unlockAllModes),
      },
    ];

    toggles.forEach((tg, i) => {
      const ty = my + 114 + i * 58;
      ctx.fillStyle = '#F8FAFC';
      rrect(ctx, mx + 16, ty, mw - 32, 50, 12);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(tg.title, mx + 26, ty + 18);
      ctx.fillStyle = '#64748B';
      ctx.font = '10px sans-serif';
      ctx.fillText(fitCanvasText(ctx, tg.sub, mw - 110), mx + 26, ty + 36);

      const swX = mx + mw - 66;
      ctx.fillStyle = tg.on ? '#2563EB' : '#CBD5E1';
      rrect(ctx, swX, ty + 13, 42, 24, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(tg.on ? swX + 30 : swX + 12, ty + 25, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      this._addBtn(mx + 16, ty, mw - 32, 50, tg.fn);
    });

    // 快捷入口：去装扮馆买画纸/箭肤
    const lookY = my + 350;
    ctx.fillStyle = '#EFF6FF';
    rrect(ctx, mx + 16, lookY, mw - 32, 36, 11);
    ctx.fill();
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`🎨 画纸主题与箭头皮肤（当前：${snap.themeName}） ›`, W * 0.5, lookY + 18);
    this._addBtn(mx + 16, lookY, mw - 32, 36, () => {
      this._looksSubTab = 'themes';
      this._openAlbumModal('looks');
    });

    ctx.fillStyle = '#2563EB';
    rrect(ctx, mx + 20, my + mh - 48, mw - 40, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('保存并返回', W * 0.5, my + mh - 30);
    this._addBtn(mx + 20, my + mh - 48, mw - 40, 36, () => this._closeModal());
  }

  _renderStatsModal(ctx, W, mx, my, mw, mh, snap) {
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`🎯 签到 · 目标 · 成就（♪ ${snap.coins}）`, mx + 16, my + 24);

    const tabs = [
      { id: 'checkin', lbl: '签到补签' },
      { id: 'goals', lbl: '新手目标' },
      { id: 'ach1', lbl: '成就 1-6' },
      { id: 'ach2', lbl: '成就 7-12' },
    ];
    const tw = (mw - 32 - 15) / 4;
    tabs.forEach((tb, i) => {
      const tx = mx + 16 + i * (tw + 5);
      const on = this._statsTab === tb.id;
      ctx.fillStyle = on ? '#2563EB' : '#F1F5F9';
      rrect(ctx, tx, my + 44, tw, 28, 10);
      ctx.fill();
      ctx.fillStyle = on ? '#FFFFFF' : '#475569';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tb.lbl, tx + tw * 0.5, my + 58);
      this._addBtn(tx, my + 44, tw, 28, () => {
        this._statsTab = tb.id;
      });
    });

    if (this._statsTab === 'checkin') {
      const streak = snap.checkinStreak || 0;
      const canCk = this.engine.canClaimDailyCheckin();
      ctx.fillStyle = '#F8FAFC';
      rrect(ctx, mx + 16, my + 82, mw - 32, 134, 14);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(`🎁 每日签到（连签 ${streak} 天）`, mx + 26, my + 102);

      // 立即签到按钮
      ctx.fillStyle = canCk ? '#F59E0B' : '#CBD5E1';
      rrect(ctx, mx + mw - 102, my + 90, 76, 26, 9);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(canCk ? '立即签到' : '已签到 ✓', mx + mw - 64, my + 103);
      if (canCk) {
        this._addBtn(mx + mw - 102, my + 90, 76, 26, () => this.engine.claimDailyCheckin());
      }

      const dw = (mw - 52 - 6 * 4) / 7;
      DAILY_CHECKIN_REWARDS.forEach((rew, idx) => {
        const dx = mx + 26 + idx * (dw + 4);
        const dy = my + 126;
        const dayNum = idx + 1;
        const done = dayNum <= streak && !(canCk && streak === 7);
        const isNext = canCk && dayNum === (streak % 7) + 1;
        ctx.fillStyle = done ? '#ECFDF5' : isNext ? '#FEF3C7' : '#FFFFFF';
        rrect(ctx, dx, dy, dw, 48, 8);
        ctx.fill();
        ctx.strokeStyle = done ? '#10B981' : isNext ? '#F59E0B' : '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = done ? '#059669' : isNext ? '#D97706' : '#64748B';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`D${dayNum}`, dx + dw * 0.5, dy + 15);
        ctx.fillText(`+${rew}`, dx + dw * 0.5, dy + 33);
      });

      // 昨日断签补签按钮（仅前天打过、昨天断签且本周未超限时显示！）
      if (snap.canRepairStreak) {
        ctx.fillStyle = '#EFF6FF';
        rrect(ctx, mx + 26, my + 182, mw - 52, 26, 8);
        ctx.fill();
        ctx.fillStyle = '#1D4ED8';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`恢复昨日每日挑战连签（消耗 ${STREAK_REPAIR_COST}♪ · 本周余 ${snap.streakRepairsLeft} 次）`, W * 0.5, my + 195);
        this._addBtn(mx + 26, my + 182, mw - 52, 26, () => this.engine.repairDailyStreak(true));
      } else {
        ctx.fillStyle = '#64748B';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
          `每日挑战连签 ${snap.stats?.dailyStreak || 0} 天（前天打卡昨日断签可补签，每周限1次）`,
          W * 0.5,
          my + 195
        );
      }

      // 生涯核心数据卡片（2×3）
      const st = this.engine.save.stats || {};
      const metrics = [
        { k: '主线通关', v: `${snap.clearedCount} 关` },
        { k: '主线星数', v: `★ ${snap.totalStars}` },
        { k: '最高连击', v: `×${st.maxComboEver || 0}` },
        { k: '满星通关', v: `${st.perfectThreeStars || 0} 次` },
        { k: '放飞箭数', v: `${st.totalArrowsCleared || 0}` },
        { k: '已解锁成就', v: `${snap.achievementsCount}/${snap.achievementsTotal}` },
      ];
      const cw = (mw - 42) / 3;
      metrics.forEach((m, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const cx = mx + 16 + col * (cw + 5);
        const cy = my + 228 + row * 64;
        ctx.fillStyle = '#F8FAFC';
        rrect(ctx, cx, cy, cw, 56, 12);
        ctx.fill();
        ctx.fillStyle = '#2563EB';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.v, cx + cw * 0.5, cy + 22);
        ctx.fillStyle = '#64748B';
        ctx.font = '10px sans-serif';
        ctx.fillText(m.k, cx + cw * 0.5, cy + 42);
      });
    } else if (this._statsTab === 'goals') {
      const goals = this.engine.getNewcomerGoalStatuses();
      goals.forEach((g, idx) => {
        const gy = my + 82 + idx * 46;
        ctx.fillStyle = g.claimed ? '#F1F5F9' : '#F8FAFC';
        rrect(ctx, mx + 16, gy, mw - 32, 40, 10);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = g.claimed ? '#94A3B8' : '#1E293B';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(fitCanvasText(ctx, `${g.icon} ${g.title}`, mw - 122), mx + 26, gy + 20);

        const bx = mx + mw - 92;
        ctx.fillStyle = g.claimed ? '#E2E8F0' : g.done ? '#F59E0B' : '#E2E8F0';
        rrect(ctx, bx, gy + 7, 68, 26, 9);
        ctx.fill();
        ctx.fillStyle = g.claimed ? '#64748B' : g.done ? '#FFFFFF' : '#64748B';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(g.claimed ? '已领取' : g.done ? `领 +${g.reward}♪` : `+${g.reward}♪`, bx + 34, gy + 20);
        if (g.done && !g.claimed) {
          this._addBtn(bx, gy + 7, 68, 26, () => this.engine.claimNewcomerGoal(g.id));
        }
      });
    } else {
      const unlockedSet = new Set(this.engine.save.achievements || []);
      const slice = this._statsTab === 'ach1' ? ACHIEVEMENTS.slice(0, 6) : ACHIEVEMENTS.slice(6, 12);
      slice.forEach((a, idx) => {
        const ay = my + 84 + idx * 52;
        const ok = unlockedSet.has(a.id);
        ctx.fillStyle = ok ? '#FFFBEB' : '#F8FAFC';
        rrect(ctx, mx + 16, ay, mw - 32, 45, 11);
        ctx.fill();
        if (ok) {
          ctx.strokeStyle = '#FCD34D';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = ok ? '#B45309' : '#475569';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${a.icon} ${a.name}${ok ? ' ✓' : ''}`, mx + 26, ay + 16);
        ctx.fillStyle = '#64748B';
        ctx.font = '10px sans-serif';
        ctx.fillText(fitCanvasText(ctx, a.desc, mw - 56), mx + 26, ay + 34);
      });
    }

    ctx.fillStyle = '#2563EB';
    rrect(ctx, mx + 20, my + mh - 48, mw - 40, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('完成返回', W * 0.5, my + mh - 30);
    this._addBtn(mx + 20, my + mh - 48, mw - 40, 36, () => this._closeModal());
  }

  _renderLevelsModal(ctx, W, mx, my, mw, mh, snap) {
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('🗺 章节选关与自定义工坊', mx + 16, my + 24);

    // 2 大标签：章节选关 | 自定义工坊
    const tw = (mw - 38) * 0.5;
    [
      { id: 'campaign', lbl: '🏆 章节选关' },
      { id: 'custom', lbl: '🛠 自定义工坊' },
    ].forEach((tb, i) => {
      const tx = mx + 16 + i * (tw + 6);
      const on = this._levelsTab === tb.id;
      ctx.fillStyle = on ? '#2563EB' : '#F1F5F9';
      rrect(ctx, tx, my + 44, tw, 28, 10);
      ctx.fill();
      ctx.fillStyle = on ? '#FFFFFF' : '#475569';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(tb.lbl, tx + tw * 0.5, my + 58);
      this._addBtn(tx, my + 44, tw, 28, () => {
        this._levelsTab = tb.id;
      });
    });

    if (this._levelsTab === 'campaign') {
      // 模式切换（解救蓝箭 / 全图清空 / 机关奇遇 / 音律乐章）
      const mList = [
        { id: 'classic', lbl: '蓝箭' },
        { id: 'clear_all', lbl: '全清' },
        { id: 'twist', lbl: '机关' },
        { id: 'concert', lbl: '乐章' },
      ];
      const mwBtn = (mw - 32 - 15) / 4;
      mList.forEach((m, i) => {
        const bx = mx + 16 + i * (mwBtn + 5);
        const on = this._levelsMode === m.id;
        ctx.fillStyle = on ? '#1E293B' : '#F1F5F9';
        rrect(ctx, bx, my + 80, mwBtn, 26, 8);
        ctx.fill();
        ctx.fillStyle = on ? '#FFFFFF' : '#475569';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(m.lbl, bx + mwBtn * 0.5, my + 93);
        this._addBtn(bx, my + 80, mwBtn, 26, () => {
          this._levelsMode = m.id;
          this._levelsChapter = Math.floor(this.engine.getSavedLevelIdx(m.id) / 10);
        });
      });

      const mode = this._levelsMode;
      const maxUnlockedIdx = this.engine.getMaxUnlockedIdx(mode);
      const maxChapter = mode === 'concert' ? 9 : 99;
      this._levelsChapter = Math.max(0, Math.min(maxChapter, this._levelsChapter));
      const startIdx = this._levelsChapter * 10;
      const realm = REALMS[Math.min(REALMS.length - 1, Math.floor(this._levelsChapter / 10))];

      // 章节翻页条
      const navY = my + 114;
      ctx.fillStyle = '#EFF6FF';
      rrect(ctx, mx + 16, navY, mw - 32, 30, 10);
      ctx.fill();
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      const chapTitle =
        mode === 'concert'
          ? `第 ${this._levelsChapter + 1} 轮 (${startIdx + 1}-${startIdx + 10})`
          : `${realm.badge}${realm.short} · 第 ${startIdx + 1}-${startIdx + 10} 关（已解至 ${maxUnlockedIdx + 1}）`;
      ctx.fillText(fitCanvasText(ctx, chapTitle, mw - 120), W * 0.5, navY + 15);

      ctx.fillStyle = this._levelsChapter > 0 ? '#2563EB' : '#CBD5E1';
      rrect(ctx, mx + 20, navY + 3, 34, 24, 7);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('‹', mx + 37, navY + 15);
      if (this._levelsChapter > 0) {
        this._addBtn(mx + 20, navY + 3, 34, 24, () => {
          this._levelsChapter = Math.max(0, this._levelsChapter - 1);
        });
      }

      ctx.fillStyle = this._levelsChapter < maxChapter ? '#2563EB' : '#CBD5E1';
      rrect(ctx, mx + mw - 54, navY + 3, 34, 24, 7);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText('›', mx + mw - 37, navY + 15);
      if (this._levelsChapter < maxChapter) {
        this._addBtn(mx + mw - 54, navY + 3, 34, 24, () => {
          this._levelsChapter = Math.min(maxChapter, this._levelsChapter + 1);
        });
      }

      // 2×5 关卡格
      const cw = (mw - 42) * 0.5;
      for (let i = 0; i < 10; i++) {
        const idx = startIdx + i;
        const col = i % 2;
        const row = Math.floor(i / 2);
        const cx = mx + 16 + col * (cw + 10);
        const cy = my + 152 + row * 50;
        const sp = getLevelSpec(mode, idx);
        const locked = !this.engine.isLevelUnlocked(mode, idx);
        const rec = this.engine.save.completed[`${mode}:${sp.id}`];
        const stars = rec ? rec.stars : 0;
        const current = this.engine.mode === mode && this.engine.levelIdx === idx;

        ctx.fillStyle = current ? '#EFF6FF' : locked ? '#F1F5F9' : '#F8FAFC';
        rrect(ctx, cx, cy, cw, 44, 10);
        ctx.fill();
        if (current) {
          ctx.strokeStyle = '#2563EB';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = locked ? '#94A3B8' : '#1E293B';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(fitCanvasText(ctx, `${locked ? '🔒 ' : ''}第${sp.num}关 · ${sp.name}`, cw - 14), cx + 8, cy + 15);
        ctx.fillStyle = locked ? '#94A3B8' : '#F59E0B';
        ctx.font = '10px sans-serif';
        ctx.fillText(locked ? '通关前置解锁' : '★'.repeat(stars) + '☆'.repeat(3 - stars) + (rec ? ` ${rec.moves}步` : ''), cx + 8, cy + 32);

        this._addBtn(cx, cy, cw, 44, () => {
          if (locked) {
            this._showToast(`🔒 请先通关第 ${maxUnlockedIdx + 1} 关！`);
            return;
          }
          this._enterPlayMode(mode, idx);
        });
      }
    } else {
      // 自定义工坊面板
      const co = this._customOpts;
      const shapeId = ALL_SHAPE_IDS[co.shapeIdx % ALL_SHAPE_IDS.length];
      const sh = SHAPES[shapeId] || SHAPES.note;

      const drawStepper = (y, label, valueText, onPrev, onNext) => {
        ctx.fillStyle = '#F8FAFC';
        rrect(ctx, mx + 16, y, mw - 32, 46, 11);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = '#64748B';
        ctx.font = '10px sans-serif';
        ctx.fillText(label, mx + 26, y + 14);
        ctx.fillStyle = '#1E293B';
        ctx.font = 'bold 13px sans-serif';
        ctx.fillText(fitCanvasText(ctx, valueText, mw - 140), mx + 26, y + 32);

        const bx1 = mx + mw - 92;
        const bx2 = mx + mw - 52;
        ctx.fillStyle = '#E2E8F0';
        rrect(ctx, bx1, y + 9, 32, 28, 8);
        ctx.fill();
        rrect(ctx, bx2, y + 9, 32, 28, 8);
        ctx.fill();
        ctx.fillStyle = '#1E293B';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('−', bx1 + 16, y + 23);
        ctx.fillText('+', bx2 + 16, y + 23);
        this._addBtn(bx1, y + 9, 32, 28, onPrev);
        this._addBtn(bx2, y + 9, 32, 28, onNext);
      };

      drawStepper(
        my + 84,
        `棋盘剪影（共 ${ALL_SHAPE_IDS.length} 款）`,
        `${sh.icon || '➔'} ${sh.name}`,
        () => { co.shapeIdx = (co.shapeIdx - 1 + ALL_SHAPE_IDS.length) % ALL_SHAPE_IDS.length; },
        () => { co.shapeIdx = (co.shapeIdx + 1) % ALL_SHAPE_IDS.length; }
      );

      drawStepper(
        my + 138,
        '难度系数（1.0 ~ 10.0）',
        `${co.difficulty.toFixed(1)} · ${formatDifficultyTier(co.difficulty).label}`,
        () => { co.difficulty = Math.max(1.0, Math.round((co.difficulty - 0.5) * 10) / 10); },
        () => { co.difficulty = Math.min(10.0, Math.round((co.difficulty + 0.5) * 10) / 10); }
      );

      const twistOptions = [
        { id: 'none', lbl: '纯净无机关' },
        { id: 'chime', lbl: '🔔 铃音融冰阵' },
        { id: 'basic', lbl: '🔑 钥匙+冰封+铃音' },
        { id: 'all', lbl: '🔥 全系复合机关' },
      ];
      const tIdx = Math.max(0, twistOptions.findIndex((t) => t.id === co.twistPreset));
      drawStepper(
        my + 192,
        '机关编排',
        twistOptions[tIdx].lbl,
        () => { co.twistPreset = twistOptions[(tIdx - 1 + twistOptions.length) % twistOptions.length].id; },
        () => { co.twistPreset = twistOptions[(tIdx + 1) % twistOptions.length].id; }
      );

      // 目标 + 随机种子行
      const rowY = my + 246;
      const half = (mw - 40) * 0.5;
      ctx.fillStyle = '#F8FAFC';
      rrect(ctx, mx + 16, rowY, half, 46, 11);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = '10px sans-serif';
      ctx.fillText('通关目标（点击切换）', mx + 16 + half * 0.5, rowY + 14);
      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(co.objective === 'clear_all' ? '全图清空' : '解救蓝箭', mx + 16 + half * 0.5, rowY + 32);
      this._addBtn(mx + 16, rowY, half, 46, () => {
        co.objective = co.objective === 'clear_all' ? 'free_blue' : 'clear_all';
      });

      ctx.fillStyle = '#F8FAFC';
      rrect(ctx, mx + 24 + half, rowY, half, 46, 11);
      ctx.fill();
      ctx.fillStyle = '#64748B';
      ctx.font = '10px sans-serif';
      ctx.fillText('种子编号（点击随机）', mx + 24 + half * 1.5, rowY + 14);
      ctx.fillStyle = '#0F766E';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(`#${co.seed} 🎲`, mx + 24 + half * 1.5, rowY + 32);
      this._addBtn(mx + 24 + half, rowY, half, 46, () => {
        co.seed = Math.floor(1000 + Math.random() * 98999);
      });

      ctx.fillStyle = '#64748B';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('自定义试炼适合自由练手与好友同题PK（不计主线星币）', W * 0.5, my + 314);

      ctx.fillStyle = '#10B981';
      rrect(ctx, mx + 20, my + 334, mw - 40, 42, 13);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('🚀 开启自定义试炼', W * 0.5, my + 355);
      this._addBtn(mx + 20, my + 334, mw - 40, 42, () => {
        this._enterPlayMode('custom', {
          shapeId,
          difficulty: co.difficulty,
          objective: co.objective,
          twistPreset: co.twistPreset,
          seed: co.seed,
        });
      });
    }

    ctx.fillStyle = '#F1F5F9';
    rrect(ctx, mx + 20, my + mh - 46, mw - 40, 34, 11);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('关闭返回', W * 0.5, my + mh - 29);
    this._addBtn(mx + 20, my + mh - 46, mw - 40, 34, () => this._closeModal());
  }

  _renderMechanicIntroModal(ctx, W, mx, my, mw, mh) {
    const card = this.modal.data || {};
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '34px sans-serif';
    ctx.fillText(cleanCanvasText(card.icon || '🧩'), W * 0.5, my + 42);

    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(fitCanvasText(ctx, card.title || '新机关说明', mw - 32), W * 0.5, my + 82);

    // 简洁两行折行绘制说明文案
    const wrapLines = (text, maxW, font) => {
      ctx.font = font;
      const clean = cleanCanvasText(text || '');
      const lines = [];
      let cur = '';
      for (const ch of clean) {
        if (ctx.measureText(cur + ch).width > maxW && cur) {
          lines.push(cur);
          cur = ch;
        } else {
          cur += ch;
        }
      }
      if (cur) lines.push(cur);
      return lines.slice(0, 4);
    };

    const sumLines = wrapLines(card.summary, mw - 44, '13px sans-serif');
    ctx.fillStyle = '#334155';
    sumLines.forEach((ln, i) => {
      ctx.fillText(ln, W * 0.5, my + 118 + i * 20);
    });

    if (card.tip) {
      ctx.fillStyle = '#EFF6FF';
      rrect(ctx, mx + 18, my + 196, mw - 36, 40, 10);
      ctx.fill();
      ctx.fillStyle = '#1D4ED8';
      ctx.font = '11px sans-serif';
      const tipLines = wrapLines(`💡 ${card.tip}`, mw - 52, '11px sans-serif').slice(0, 2);
      tipLines.forEach((ln, i) => {
        ctx.fillText(ln, W * 0.5, my + (tipLines.length === 1 ? 216 : 208 + i * 16));
      });
    }

    ctx.fillStyle = '#2563EB';
    rrect(ctx, mx + 22, my + mh - 52, mw - 44, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('知道了，开始挑战！', W * 0.5, my + mh - 33);
    this._addBtn(mx + 22, my + mh - 52, mw - 44, 38, () => this._closeModal());
  }

  _renderConfirmBuyModal(ctx, W, mx, my, mw, mh, snap) {
    const d = this.modal.data || {};
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '32px sans-serif';
    ctx.fillText(cleanCanvasText(d.icon || '💡'), W * 0.5, my + 40);
    ctx.fillStyle = '#1E293B';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(d.title || '音符币兑换', W * 0.5, my + 78);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px sans-serif';
    ctx.fillText(fitCanvasText(ctx, d.desc || '', mw - 32), W * 0.5, my + 112);
    ctx.fillStyle = '#D97706';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`当前余额：♪ ${snap.coins} 音符币`, W * 0.5, my + 140);

    const half = (mw - 50) * 0.5;
    ctx.fillStyle = '#F1F5F9';
    rrect(ctx, mx + 20, my + mh - 56, half, 40, 12);
    ctx.fill();
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('暂不需要', mx + 20 + half * 0.5, my + mh - 36);
    this._addBtn(mx + 20, my + mh - 56, half, 40, () => this._closeModal());

    ctx.fillStyle = '#2563EB';
    rrect(ctx, mx + 30 + half, my + mh - 56, half, 40, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`♪ ${d.cost} 确认兑换`, mx + 30 + half * 1.5, my + mh - 36);
    this._addBtn(mx + 30 + half, my + mh - 56, half, 40, () => {
      const kind = d.kind;
      this._closeModal();
      if (kind === 'hints') {
        if (this.engine.buyHintsWithCoins(3)) this.engine.triggerHint();
      } else if (kind === 'reverse') {
        if (this.engine.buyReverseWithCoins(1)) this.engine.toggleReverseMode();
      } else if (kind === 'undo') {
        if (this.engine.buyUndoWithCoins(1)) this.engine.undo();
      }
    });
  }
}

new ArrowChimeMiniGame();
