/**
 * 《箭弦清音 · ArrowChime》微信小游戏纯 Canvas 官方主入口（compileType: "game"）
 * 已针对微信开发者工具 2.01 / iPhone 灵动岛胶囊 / 安卓真机全面适配：
 *  - 自动读取 wx.getMenuButtonBoundingClientRect() 避开微信右上角胶囊（绝不遮挡任何按钮！）
 *  - 弹窗开启时严格清空底图按钮队列，彻底杜绝弹窗点击穿透
 *  - 完整支持限时冲刺倒计时、连击角标、新手引导/反转/清场提示条、12 首名曲分页唱片馆与 6 种乐器音色库
 *  - 完整支持好友同题挑战分享直达（重玩/重启均保持挑战态）、双指缩放、方向拨弦、动态 5:4 战绩图与好友排行榜
 */

import { THEMES } from './core/canvas-renderer.js';
import { ArrowChimeEngine } from './core/engine.js';
import { formatDifficultyTier, getLevelSpec } from './core/levels.js';
import { ENSEMBLE_LABELS, SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from './core/melodies.js';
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
    // 晶莹高光小点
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
  } else if (kind === 'palette') {
    ctx.beginPath();
    ctx.arc(0, 0, 7.2, 0.35, Math.PI * 1.9);
    ctx.quadraticCurveTo(3.2, 2.4, 2.5, 5.2);
    ctx.quadraticCurveTo(1.2, 6.8, -1.0, 6.8);
    ctx.stroke();
    const dots = [
      [-3.2, -1.8],
      [0, -3.6],
      [3.3, -1.6],
      [-2.2, 2.4],
    ];
    dots.forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(dx, dy, 1.25, 0, Math.PI * 2);
      ctx.fill();
    });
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

    // 读取微信右上角胶囊精准坐标，彻底避免顶部按钮与系统胶囊重叠！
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
    this.adManager = new MiniGameAdManager();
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
    this.modal = null; // null | { type: 'victory' | 'gameover' | 'rank' | 'album', data }
    this._albumTab = 'songs1'; // 'songs1' | 'songs2' | 'timbres'
    this._victoryDoubleClaimed = false;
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
        },
        onToast: (text, ms = 2200) => {
          this.toast = { text, until: Date.now() + ms };
        },
        onVictory: (data) => {
          this._victoryDoubleClaimed = false;
          this.modal = { type: 'victory', data };
          this._uploadCloudScore();
        },
        onGameOver: (data) => {
          this.modal = { type: 'gameover', data };
        },
      },
    });

    this.engine.attachCanvas(this.boardCanvas, this.boardCtx, this.screenW, this.boardHeight, this.dpr);
    this._handleLaunchOptions(api.getLaunchOptionsSync ? api.getLaunchOptionsSync() : {});
    if (typeof api.onShow === 'function') {
      api.onShow((opt) => {
        if (opt && opt.query && (opt.query.level || opt.query.mode)) {
          this._handleLaunchOptions(opt);
        } else if (!this.modal && this.screen === 'play') {
          this.engine.setPaused(false);
        }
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
      if (this.screen === 'play') {
        this.engine.step(dt, now / 1000);
      }
      this._render();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  _enterPlayMode(mode, idx, options = {}) {
    this.audio.stopRecital();
    this.screen = 'play';
    this.modal = null;
    this.engine.setPaused(false);
    this.engine.startLevel(mode, idx, options);
    this.engine.renderer.render(this.engine.state, 0.016, Date.now() / 1000);
  }

  _restartCurrentLevel() {
    this._enterPlayMode(this.engine.mode, this.engine.mode === 'rush' ? 0 : this.engine.levelIdx, {
      isShareChallenge: Boolean(this.engine.state.isShareChallenge),
      challengeMeta: this.engine.state.challengeMeta,
    });
  }

  _handleLaunchOptions(opts) {
    const q = (opts && opts.query) || {};
    const valid = ['classic', 'clear_all', 'twist', 'concert', 'daily', 'weekly', 'rush'];
    if (q.mode && (q.level || q.mode === 'daily' || q.mode === 'weekly')) {
      const mode = valid.includes(q.mode) ? q.mode : 'classic';
      const idx = q.level ? Math.max(0, (parseInt(q.level, 10) || 1) - 1) : 0;
      const beyond = Boolean(q.level && !this.engine.isLevelUnlocked(mode, idx));
      const fm = q.fm ? parseInt(q.fm, 10) || null : null;
      this._enterPlayMode(mode, idx, {
        isShareChallenge: beyond || Boolean(fm),
        challengeMeta: fm ? { friendMoves: fm, friendStars: parseInt(q.fs || '3', 10) || 3 } : null,
      });
    } else {
      this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'), { clampToUnlocked: true });
      this.engine.setPaused(true);
      this.screen = 'home';
    }
  }

  _getSelfRankPayload() {
    const snap = this.engine.getHudSnapshot();
    return {
      cleared: this.engine.getClearedCampaignCount(),
      stars: snap.totalStars || 0,
      bestRush: this.engine.save.bestRush || 0,
    };
  }

  _initOpenDataContext() {
    if (!api || typeof api.getOpenDataContext !== 'function') return;
    try {
      this._odc = api.getOpenDataContext();
      if (this._odc && this._odc.canvas) {
        this._odc.canvas.width = 600;
        this._odc.canvas.height = 500;
      }
      setTimeout(() => {
        try {
          if (this._odc && typeof this._odc.postMessage === 'function') {
            this._odc.postMessage({ type: 'init', self: this._getSelfRankPayload() });
          }
        } catch {}
      }, 260);
    } catch {
      this._odc = null;
    }
  }

  _uploadCloudScore(onComplete) {
    if (!api || typeof api.setUserCloudStorage !== 'function') {
      if (onComplete) onComplete();
      return;
    }
    const info = this._getSelfRankPayload();
    try {
      api.setUserCloudStorage({
        KVDataList: [
          {
            key: 'arrowchime_score',
            value: JSON.stringify({
              wxgame: { score: info.cleared, update_time: Math.floor(Date.now() / 1000) },
              cleared: info.cleared,
              stars: info.stars,
              bestRush: info.bestRush,
            }),
          },
        ],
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
          this._odc.postMessage({ type: 'show_friend_rank', self: selfInfo });
        }
      } catch {}
    };
    send();
    // 防止微信真机首次懒加载子域时漏掉首条消息，350ms 后若榜单仍开启则安全补发一次
    setTimeout(() => {
      if (this.modal && this.modal.type === 'rank') send();
    }, 350);
  }

  _openFriendRank() {
    const selfInfo = this._getSelfRankPayload();
    this.modal = { type: 'rank', data: { authDenied: false, self: selfInfo } };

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

  _getHomeSocialBarRects(W = this.screenW, H = this.screenH) {
    const heroY = this.menuBottom + 44;
    const playY = heroY + 68;
    const barY = playY + 334;
    const footY = Math.max(playY + 382, H - this.safeBottom - 44);
    const fits = barY + 36 <= footY - 4;
    const gap = 8;
    const bw = (W - 48 - gap * 2) / 3;
    return {
      fits,
      barY,
      footY,
      club: { x: 24, y: barY, w: bw, h: 34 },
      recommend: { x: 24 + bw + gap, y: barY, w: bw, h: 34 },
      remind: { x: 24 + (bw + gap) * 2, y: barY, w: bw, h: 34 },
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
        this.toast = {
          text: res.reason === 'unsupported' ? '请升级最新版微信以体验官方推荐评价' : '感谢支持，可转发好友一起体验《箭弦清音》！',
          until: Date.now() + 2400,
        };
      }
    });
  }

  _onRankRemindTap() {
    this.social.requestRankSubscribe((res) => {
      if (res && res.accepted) {
        this.toast = { text: '✓ 已开启好友超越提醒！', until: Date.now() + 2200 };
      } else if (res && res.reason === 'unsupported') {
        this.toast = { text: '当前微信版本暂不支持系统订阅提醒', until: Date.now() + 2200 };
      } else {
        this.toast = { text: '可在微信设置中随时开启排行超越提醒', until: Date.now() + 2200 };
      }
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
    try {
      if (this._odc && typeof this._odc.postMessage === 'function') {
        this._odc.postMessage({ type: 'hide_friend_rank' });
      }
    } catch {}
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
    const levelPart = snap.mode === 'daily' || snap.mode === 'weekly' ? '' : `&level=${snap.spec.num}`;
    return {
      title: victoryData
        ? `我在《箭弦清音》${victoryData.moves}步通关第${snap.spec.num}关（编号${snap.fingerprint}），来同题PK！`
        : `指尖拨弦奏名曲！来《箭弦清音》挑战第${snap.spec.num}关（编号${snap.fingerprint}）！`,
      query: `mode=${snap.mode}${levelPart}${fm}`,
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
      } else if (dist > 12 && this.engine.renderer.zoom <= 1.02 && this.engine.state.toolMode !== 'reverse') {
        this.touch.strumming = true;
        this.engine.sweepAtLocal(t.clientX, t.clientY - this.boardTop);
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

    if (this.toast && Date.now() < this.toast.until) {
      const cleanToast = cleanCanvasText(this.toast.text);
      ctx.font = 'bold 13px sans-serif';
      const tw = Math.min(W - 36, ctx.measureText(cleanToast).width + 28);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      rrect(ctx, (W - tw) * 0.5, this.menuBottom + 10, tw, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cleanToast, W * 0.5, this.menuBottom + 27, tw - 16);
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
    const maxRight = this.menuLeft - 10;
    const walletW = Math.min(138, maxRight - 104);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, 14, topY, Math.max(108, walletW), h, h * 0.5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`★ ${snap.totalStars} · ♪ ${snap.coins}`, 14 + Math.max(108, walletW) * 0.5, topY + h * 0.5);

    const ckW = 78;
    const ckX = Math.min(maxRight - ckW, 14 + Math.max(108, walletW) + 8);
    ctx.fillStyle = snap.canCheckinToday ? '#F59E0B' : 'rgba(255,255,255,0.22)';
    rrect(ctx, ckX, topY, ckW, h, h * 0.5);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(snap.canCheckinToday ? '🎁 签到' : `✓ ${snap.checkinStreak}天`, ckX + ckW * 0.5, topY + h * 0.5);
    this._addBtn(ckX, topY, ckW, h, () => this.engine.claimDailyCheckin());

    const heroY = this.menuBottom + 44;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('箭弦清音', W * 0.5, heroY);
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '13px sans-serif';
    ctx.fillText(`指尖方向拨弦 · 奏响十二名曲 · v${APP_VERSION}`, W * 0.5, heroY + 32);

    const playY = heroY + 68;
    const classicIdx = this.engine.getSavedLevelIdx('classic');
    const classicSpec = getLevelSpec('classic', classicIdx);
    const tier = formatDifficultyTier(classicSpec.difficulty);
    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, 24, playY, W - 48, 66, 20);
    ctx.fill();
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(classicIdx === 0 && snap.clearedCount === 0 ? '▶ 开始第 1 关' : `▶ 继续第 ${classicIdx + 1} 关`, W * 0.5, playY + 25);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px sans-serif';
    ctx.fillText(`解救蓝箭 · ${classicSpec.name} · ${tier.label}`, W * 0.5, playY + 47);
    this._addBtn(24, playY, W - 48, 66, () => this._enterPlayMode('classic', classicIdx));

    const cards = [
      { label: '📅 每日挑战', sub: snap.dailyCompletedToday ? '✓ 今日已破' : '全球同题', mode: 'daily' },
      { label: '📆 每周试炼', sub: '首通 +45♪', mode: 'weekly' },
      { label: '✨ 全图清空', sub: snap.unlocks.modes.clear_all ? '解压连击' : '过2关解锁', mode: 'clear_all' },
      { label: '🧩 机关奇遇', sub: snap.unlocks.modes.twist ? '五大机关' : '过4关解锁', mode: 'twist' },
      { label: '🎼 音律乐章', sub: snap.unlocks.modes.concert ? '真节拍演奏' : '过5关解锁', mode: 'concert' },
      { label: '💿 唱片收藏馆', sub: '12曲/6乐器/色弱', mode: 'album' },
      { label: '🏆 微信好友榜', sub: '看看好友进度', mode: 'rank' },
      { label: '⚡ 限时冲刺', sub: snap.unlocks.modes.rush ? '60秒极速' : '过3关解锁', mode: 'rush' },
    ];
    const cw = (W - 60) * 0.5;
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 24 + col * (cw + 12);
      const cy = playY + 82 + row * 62;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rrect(ctx, cx, cy, cw, 54, 15);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(c.label, cx + cw * 0.5, cy + 20);
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.font = '11px sans-serif';
      ctx.fillText(c.sub, cx + cw * 0.5, cy + 39);
      this._addBtn(cx, cy, cw, 54, () => {
        if (c.mode === 'rank') {
          this._openFriendRank();
          return;
        }
        if (c.mode === 'album') {
          this.modal = { type: 'album', data: {} };
          return;
        }
        if (c.mode !== 'daily' && c.mode !== 'weekly' && !snap.unlocks.modes[c.mode]) {
          this.toast = { text: `🔒 ${c.label}：${c.sub}`, until: Date.now() + 2000 };
          return;
        }
        const targetIdx = c.mode === 'daily' || c.mode === 'weekly' || c.mode === 'rush' ? 0 : this.engine.getSavedLevelIdx(c.mode);
        this._enterPlayMode(c.mode, targetIdx);
      });
    });

    // 微信官方开放能力 3 键社交栏：游戏圈（原生叠加槽位）| 朋友推荐/评价 | 排行超越提醒
    const sRects = this._getHomeSocialBarRects(W, H);
    if (sRects.fits) {
      // 1. 游戏圈槽位（真机上由 wx.createGameClubButton 原生覆盖，非真机环境绘制清晰兜底卡片）
      if (!this.social.hasNativeGameClubButton()) {
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        rrect(ctx, sRects.club.x, sRects.club.y, sRects.club.w, sRects.club.h, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💬 游戏圈', sRects.club.x + sRects.club.w * 0.5, sRects.club.y + sRects.club.h * 0.5);
        this._addBtn(sRects.club.x, sRects.club.y, sRects.club.w, sRects.club.h, () => {
          this.toast = { text: '请在微信手机端体验官方游戏圈社区', until: Date.now() + 2000 };
        });
      }

      // 2. 官方朋友推荐 / 体验评价组件（纯自然入口，不附带道具利诱）
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rrect(ctx, sRects.recommend.x, sRects.recommend.y, sRects.recommend.w, sRects.recommend.h, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        this.social.hasRecommended ? '✓ 已推荐' : '👍 推荐游戏',
        sRects.recommend.x + sRects.recommend.w * 0.5,
        sRects.recommend.y + sRects.recommend.h * 0.5
      );
      this._addBtn(sRects.recommend.x, sRects.recommend.y, sRects.recommend.w, sRects.recommend.h, () => this._onRecommendTap());

      // 3. 关系链互动提醒（排行榜超越系统通知订阅）
      ctx.fillStyle = this.social.rankSubscribed ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.16)';
      rrect(ctx, sRects.remind.x, sRects.remind.y, sRects.remind.w, sRects.remind.h, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        this.social.rankSubscribed ? '✓ 已订提醒' : '🔔 超越提醒',
        sRects.remind.x + sRects.remind.w * 0.5,
        sRects.remind.y + sRects.remind.h * 0.5
      );
      this._addBtn(sRects.remind.x, sRects.remind.y, sRects.remind.w, sRects.remind.h, () => this._onRankRemindTap());
    }

    // 微信小游戏合规底栏：居中展示完整标准《健康游戏忠告》（官方 CADPA 8+ 适龄图标由微信小游戏平台启动页统一自动渲染，严禁自行手绘！）
    const footY = sRects.footY;
    if (footY + 34 <= H) {
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', W * 0.5, footY + 10, W - 32);
      ctx.fillText('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', W * 0.5, footY + 26, W - 32);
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
    rrect(ctx, 12, row1Y, 58, row1H, row1H * 0.5);
    ctx.fill();
    drawHeaderVectorIcon(ctx, 'home', 26, mid1Y);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('首页', 37, mid1Y);
    this._addBtn(12, row1Y, 58, row1H, () => {
      this.audio.stopRecital();
      this.screen = 'home';
      this.modal = null;
      this.engine.setPaused(true);
    });

    const iconBtns = [
      { kind: 'sound', fn: () => this.engine.toggleMute() },
      { kind: 'palette', fn: () => this.engine.cycleTheme() },
      { kind: 'disc', fn: () => { this.modal = { type: 'album', data: {} }; } },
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

    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px sans-serif';
    const titleStr = cleanCanvasText(
      snap.isShareChallenge
        ? '★ 好友同题挑战'
        : snap.mode === 'daily' || snap.mode === 'weekly' || snap.mode === 'rush'
          ? snap.spec.name
          : `第${snap.spec.num}关 · ${snap.spec.name}`
    );
    ctx.fillText(titleStr, 78, mid1Y, Math.max(76, rightCursor - 84));

    // 第 2 行：档位 + 步数/限时倒计时/音符币 + 连击 + 矢量高清红心（彻底消除安卓 ❤□ 方框！）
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

    // 3 颗矢量高清红心（右对齐，间隔均匀，零 Emoji 兼容问题）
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
    ctx.fillText(
      `♪ ${snap.songShortName} (${snap.phraseProgress?.stepInPhrase || 0}/${snap.phraseProgress?.phraseLength || 8}) · ${ENSEMBLE_LABELS[snap.musicTier] || '清音独奏'}`,
      24,
      barY + 14,
      barW - 20
    );
    this._addBtn(14, barY, barW, 28, () => {
      this.modal = { type: 'album', data: {} };
    });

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

    // 棋盘离屏合成
    ctx.drawImage(this.boardCanvas, 0, this.boardTop, W, this.boardHeight);

    // 放大或平移时浮现「◎ 居中」按钮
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

    // 棋盘底部轻盈引导/机关/反转提示条
    let subText = '';
    if (snap.toolMode === 'reverse') subText = '反转模式：点击任意箭头翻转首尾（自动防死锁）';
    else if (snap.isOnboarding) subText = '👆 点击前方无遮挡的黑色箭头飞出，解救中央蓝箭！';
    else if (snap.bonusClearing) subText = '✨ 蓝箭已脱困！全向自由拨弦清场领 +15♪！';
    else if (snap.spec && snap.spec.desc) subText = snap.spec.desc;
    if (subText) {
      subText = cleanCanvasText(subText);
      const sy = this.boardTop + this.boardHeight - 28;
      ctx.fillStyle = snap.toolMode === 'reverse' ? 'rgba(124, 58, 237, 0.9)' : theme.isDark ? 'rgba(30, 41, 59, 0.88)' : 'rgba(248, 250, 252, 0.92)';
      rrect(ctx, 14, sy, W - 28, 24, 12);
      ctx.fill();
      ctx.fillStyle = snap.toolMode === 'reverse' ? '#FFFFFF' : theme.isDark ? '#E2E8F0' : '#475569';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(subText, W * 0.5, sy + 12, W - 44);
    }

    // 底部 6 键双行高清工具栏（零模糊 Emoji、零 FE0F 方框、全机型高对比直观易懂！）
    const dockY = this.boardTop + this.boardHeight + 6;
    const tools = [
      {
        val: snap.isFreeOnboardingHints ? '∞' : String(snap.remainingHints),
        name: '提示',
        color: '#2563EB',
        active: false,
        disabled: false,
        fn: () => this._onHintTap(),
      },
      {
        val: snap.showSightlines ? 'ON' : '◎',
        name: '射线',
        color: '#0284C7',
        active: snap.showSightlines,
        disabled: false,
        fn: () => this.engine.toggleSightlines(),
      },
      {
        val: String(snap.reverseCharges),
        name: '反转',
        color: '#7C3AED',
        active: snap.toolMode === 'reverse',
        disabled: false,
        fn: () => this._onReverseTap(),
      },
      {
        val: String(snap.undoCharges),
        name: '撤回',
        color: '#475569',
        active: false,
        disabled: !snap.canUndo,
        fn: () => this.engine.undo(),
      },
      {
        val: `${snap.zoomPercent}%`,
        name: '缩放',
        color: '#0F766E',
        active: snap.zoomPercent > 102,
        disabled: false,
        fn: () => this.engine.cycleZoom(),
      },
      {
        val: '↻',
        name: '重来',
        color: '#DC2626',
        active: false,
        disabled: false,
        fn: () => this._restartCurrentLevel(),
      },
    ];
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
      this.adManager.showRewardedVideo().then((r) => {
        if (r.rewarded) {
          this.engine.grantExtraHints(3);
          this.engine.triggerHint();
        }
      });
    }
  }

  _onReverseTap() {
    if (this.engine.state.reverseCharges <= 0 && this.engine.state.toolMode !== 'reverse') {
      this.adManager.showRewardedVideo().then((r) => {
        if (r.rewarded) this.engine.grantExtraReverse(1);
      });
      return;
    }
    this.engine.toggleReverseMode();
  }

  _renderModal(ctx, W, H, snap) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.56)';
    ctx.fillRect(0, 0, W, H);

    const mw = Math.min(336, W - 32);
    const mh =
      this.modal.type === 'rank' || this.modal.type === 'album'
        ? 436
        : this.modal.type === 'victory'
          ? 344
          : 326;
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, mx, my, mw, mh, 24);
    ctx.fill();

    if (this.modal.type === 'rank') {
      const rd = this.modal.data || {};
      const selfInfo = rd.self || this._getSelfRankPayload();
      // 主域即刻绘制标题与本人战绩条，绝不出现纯白空白弹窗！
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('🏆 微信好友清音榜', mx + 18, my + 27);

      ctx.fillStyle = '#EFF6FF';
      rrect(ctx, mx + mw - 122, my + 14, 106, 26, 13);
      ctx.fill();
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`我: ${selfInfo.cleared}关 · ★${selfInfo.stars}`, mx + mw - 69, my + 27);

      const boardX = mx + 10;
      const boardY = my + 48;
      const boardW = mw - 20;
      const boardH = mh - 108;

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
        ctx.fillText(`我的战绩：已通 ${selfInfo.cleared} 关 · 累计 ★ ${selfInfo.stars}`, W * 0.5, boardY + boardH * 0.44);
        ctx.fillStyle = '#64748B';
        ctx.font = '12px sans-serif';
        ctx.fillText('转发邀请微信好友一起闯关同榜 PK！', W * 0.5, boardY + boardH * 0.58);
      }

      const btnY = my + mh - 50;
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
              fn: () => {
                api.shareAppMessage && api.shareAppMessage(this._buildDynamicSharePayload(null));
              },
            },
        {
          lbl: '关闭',
          bg: '#2563EB',
          fg: '#FFFFFF',
          fn: () => this._closeFriendRank(),
        },
      ];
      const rbW = (mw - 36 - gap * (rankBtns.length - 1)) / rankBtns.length;
      rankBtns.forEach((rb, i) => {
        const bx = mx + 18 + i * (rbW + gap);
        ctx.fillStyle = rb.bg;
        rrect(ctx, bx, btnY, rbW, 38, 12);
        ctx.fill();
        ctx.fillStyle = rb.fg;
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rb.lbl, bx + rbW * 0.5, btnY + 19);
        this._addBtn(bx, btnY, rbW, 38, rb.fn);
      });
      return;
    }

    if (this.modal.type === 'album') {
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 17px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`💿 唱片馆（♪ ${snap.coins}）`, mx + 18, my + 26);

      const cbX = mx + mw - 102;
      ctx.fillStyle = snap.settings?.colorblindMode ? '#0284C7' : '#E2E8F0';
      rrect(ctx, cbX, my + 13, 86, 26, 13);
      ctx.fill();
      ctx.fillStyle = snap.settings?.colorblindMode ? '#FFFFFF' : '#334155';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(snap.settings?.colorblindMode ? '◉ 色弱:开' : '○ 色弱:关', cbX + 43, my + 26);
      this._addBtn(cbX, my + 13, 86, 26, () => {
        this.engine.setColorblindMode(!snap.settings?.colorblindMode);
      });

      // 3 分页标签：唱片 1-6 | 唱片 7-12 | 🎹 乐器（全部 12 曲 + 6 乐器完整可达！）
      const tabs = [
        { id: 'songs1', lbl: '名曲 1-6' },
        { id: 'songs2', lbl: '名曲 7-12' },
        { id: 'timbres', lbl: '🎹 乐器库' },
      ];
      const tw = (mw - 36 - 12) / 3;
      tabs.forEach((tb, ti) => {
        const tx = mx + 18 + ti * (tw + 6);
        const on = this._albumTab === tb.id;
        ctx.fillStyle = on ? '#2563EB' : '#F1F5F9';
        rrect(ctx, tx, my + 48, tw, 28, 10);
        ctx.fill();
        ctx.fillStyle = on ? '#FFFFFF' : '#475569';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(tb.lbl, tx + tw * 0.5, my + 62);
        this._addBtn(tx, my + 48, tw, 28, () => {
          this._albumTab = tb.id;
        });
      });

      if (this._albumTab === 'timbres') {
        const curT = snap.timbreOverride || 'auto';
        TIMBRE_CATALOG.forEach((tb, idx) => {
          const sy = my + 88 + idx * 45;
          const unlocked = this.engine.isTimbreUnlocked(tb.id);
          const active = curT === tb.id;
          ctx.fillStyle = active ? '#EFF6FF' : '#F8FAFC';
          rrect(ctx, mx + 16, sy, mw - 32, 38, 10);
          ctx.fill();
          ctx.fillStyle = active ? '#1D4ED8' : '#1E293B';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`${tb.icon} ${tb.name}`, mx + 26, sy + 19);
          ctx.textAlign = 'right';
          ctx.fillStyle = unlocked ? '#2563EB' : '#D97706';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(active ? '使用中' : unlocked ? '装备' : `🔒 ♪${tb.coins}`, mx + mw - 26, sy + 19);
          this._addBtn(mx + 16, sy, mw - 32, 38, () => {
            if (!unlocked) {
              this.engine.unlockTimbre(tb.id);
            } else {
              this.engine.selectTimbre(tb.id);
            }
          });
        });
      } else {
        const list = this._albumTab === 'songs1' ? SONGS.slice(0, 6) : SONGS.slice(6, 12);
        list.forEach((song, idx) => {
          const sy = my + 88 + idx * 45;
          const unlocked = this.engine.isSongUnlocked(song.id);
          const active = snap.songId === song.id;
          const rule = SONG_UNLOCK_RULES[song.id] || { coins: 40 };
          ctx.fillStyle = active ? '#EFF6FF' : '#F8FAFC';
          rrect(ctx, mx + 16, sy, mw - 32, 38, 10);
          ctx.fill();
          ctx.fillStyle = active ? '#1D4ED8' : '#1E293B';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`${unlocked ? '💿' : '🔒'} ${song.name}`, mx + 26, sy + 19, mw - 120);
          ctx.textAlign = 'right';
          ctx.fillStyle = unlocked ? '#2563EB' : '#D97706';
          ctx.fillText(active ? '演奏中' : unlocked ? '选用' : `♪${rule.coins}`, mx + mw - 26, sy + 19);
          this._addBtn(mx + 16, sy, mw - 32, 38, () => {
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
      rrect(ctx, mx + 24, my + mh - 50, mw - 48, 38, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('完成返回', W * 0.5, my + mh - 31);
      this._addBtn(mx + 24, my + mh - 50, mw - 48, 38, () => {
        this.modal = null;
      });
      return;
    }

    const d = this.modal.data || {};
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (this.modal.type === 'victory') {
      ctx.fillStyle = '#F59E0B';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText('★'.repeat(d.stars || 3) + '☆'.repeat(3 - (d.stars || 3)), W * 0.5, my + 36);
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(d.isBonusClearSummary ? '全图完美清场！' : '通关成功！', W * 0.5, my + 72);
      ctx.fillStyle = '#D97706';
      ctx.font = 'bold 13px sans-serif';
      const coinShow = this._victoryDoubleClaimed ? (d.coinsEarned || 0) * 2 : d.coinsEarned || 0;
      ctx.fillText(`+${coinShow} ♪ 音符币 · ${d.moves}步 / 最优${d.parMoves}步`, W * 0.5, my + 102);
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.fillText(cleanCanvasText(d.starHint || ''), W * 0.5, my + 128, mw - 28);

      // 主按钮：下一关（正确处理 daily / weekly / isShareChallenge！）
      ctx.fillStyle = '#2563EB';
      rrect(ctx, mx + 22, my + 152, mw - 44, 46, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(cleanCanvasText(d.nextLabel || '下一关 →'), W * 0.5, my + 175);
      this._addBtn(mx + 22, my + 152, mw - 44, 46, () => {
        this.audio.stopRecital();
        const curMode = this.engine.mode;
        const isChallenge = Boolean(this.engine.state.isShareChallenge);
        this.modal = null;
        this.adManager.maybeShowInterstitial(curMode, this.engine.save.stats?.totalLevelsCleared || 0);
        if (isChallenge) this._enterPlayMode('classic', this.engine.getMaxUnlockedIdx('classic'));
        else if (curMode === 'daily' || curMode === 'weekly') this._enterPlayMode('classic', this.engine.getSavedLevelIdx('classic'));
        else this._enterPlayMode(curMode, this.engine.levelIdx + 1);
      });

      const half = (mw - 54) * 0.5;
      const canDouble = Boolean(d.canDoubleCoins && !this._victoryDoubleClaimed);
      ctx.fillStyle = canDouble ? '#FEF3C7' : '#F1F5F9';
      rrect(ctx, mx + 22, my + 208, half, 40, 12);
      ctx.fill();
      ctx.fillStyle = canDouble ? '#B45309' : '#94A3B8';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(this._victoryDoubleClaimed ? '✓ 已双倍领取' : '📺 双倍领币', mx + 22 + half * 0.5, my + 228);
      if (canDouble) {
        this._addBtn(mx + 22, my + 208, half, 40, () => {
          this.adManager.showRewardedVideo().then((r) => {
            if (r.rewarded && this.engine.claimDoubleVictoryCoins() > 0) {
              this._victoryDoubleClaimed = true;
            }
          });
        });
      }

      ctx.fillStyle = '#EFF6FF';
      rrect(ctx, mx + 32 + half, my + 208, half, 40, 12);
      ctx.fill();
      ctx.fillStyle = '#1D4ED8';
      ctx.fillText('🎨 战绩海报', mx + 32 + half * 1.5, my + 228);
      this._addBtn(mx + 32 + half, my + 208, half, 40, () => {
        this._shareVictoryPoster(d);
      });

      const subBtns = [
        { lbl: '📤 转发', fn: () => api.shareAppMessage && api.shareAppMessage(this._buildDynamicSharePayload(d)) },
        { lbl: '🎧 回放', fn: () => d.recital && this.audio.playRecital(d.recital) },
        ...(d.remaining > 0 && !d.isAllCleared && !d.isBonusClearSummary
          ? [{ lbl: '✨ 清场', fn: () => { this.modal = null; this.engine.continueBonusClearing(); } }]
          : []),
        { lbl: '↻ 重玩', fn: () => this._restartCurrentLevel() },
      ];
      const sw = (mw - 44 - (subBtns.length - 1) * 6) / subBtns.length;
      subBtns.forEach((sb, idx) => {
        const sx = mx + 22 + idx * (sw + 6);
        ctx.fillStyle = '#F1F5F9';
        rrect(ctx, sx, my + 258, sw, 38, 12);
        ctx.fill();
        ctx.fillStyle = '#334155';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(sb.lbl, sx + sw * 0.5, my + 277);
        this._addBtn(sx, my + 258, sw, 38, sb.fn);
      });

      // 正向高光时刻柔和引导官方推荐（零利诱合规入口）
      if ((d.stars || 0) >= 3 && !this.social.hasRecommended) {
        ctx.fillStyle = '#2563EB';
        ctx.font = '12px sans-serif';
        ctx.fillText('👍 喜欢《箭弦清音》？点此推荐给微信朋友 ›', W * 0.5, my + 318);
        this._addBtn(mx + 22, my + 302, mw - 44, 30, () => this._onRecommendTap());
      }
    } else if (this.modal.type === 'gameover') {
      const isTimeout = d.cause === 'timeout';
      ctx.fillStyle = '#EF4444';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText(isTimeout ? `⏰ 限时结束 · 连闯 ${d.rushStage || 0} 关` : '💔 红心耗尽', W * 0.5, my + 62);
      ctx.fillStyle = '#64748B';
      ctx.font = '13px sans-serif';
      ctx.fillText(
        isTimeout ? `本局总分 ${d.rushScore || 0}（最高 ${d.bestRush || 0} 关）` : '观看赞助短片即可续命 +1 心并保留当前棋盘',
        W * 0.5,
        my + 106,
        mw - 32
      );

      if (d.canRevive) {
        ctx.fillStyle = '#2563EB';
        rrect(ctx, mx + 24, my + 150, mw - 48, 46, 14);
        ctx.fill();
        drawVectorHeart(ctx, W * 0.5 - 66, my + 173, 7.5, true);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText('续命复活 (+1心)', W * 0.5 + 8, my + 173);
        this._addBtn(mx + 24, my + 150, mw - 48, 46, () => {
          this.adManager.showRewardedVideo().then((r) => {
            if (r.rewarded) {
              this.modal = null;
              this.engine.revive();
            }
          });
        });
      }

      const retryY = d.canRevive ? my + 210 : my + 165;
      ctx.fillStyle = d.canRevive ? '#F1F5F9' : '#2563EB';
      rrect(ctx, mx + 24, retryY, mw - 48, 44, 14);
      ctx.fill();
      ctx.fillStyle = d.canRevive ? '#334155' : '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('重新挑战本关', W * 0.5, retryY + 22);
      this._addBtn(mx + 24, retryY, mw - 48, 44, () => this._restartCurrentLevel());
    }
  }
}

new ArrowChimeMiniGame();
