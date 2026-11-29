/**
 * 《箭弦清音 · ArrowChime》微信小游戏纯 Canvas 官方主入口（compileType: "game"）
 *  - 100% 共享 packages/core/ 核心引擎（方向拨弦、平滑 1-20 教学曲线、十二名曲、六大机关、动态 5:4 战绩分享图、埋点）
 *  - 完整适配微信小游戏 & 抖音小游戏 API：启动参数同题挑战 PK、动态分享卡片、好友排行榜云托管、激励视频/Banner/插屏频控！
 */

import { THEMES } from './core/canvas-renderer.js';
import { ArrowChimeEngine, THEME_ORDER } from './core/engine.js';
import { formatDifficultyTier, getLevelSpec, MODE_INFO } from './core/levels.js';
import { ENSEMBLE_LABELS } from './core/melodies.js';
import { drawShareCard } from './core/share-card.js';
import { APP_VERSION } from './core/version.js';
import { MiniGameAdManager } from './utils/mg-ad.js';
import { MiniGameAudioEngine } from './utils/mg-audio.js';

const api = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
const STORAGE_KEY = 'arrowchime_minigame_save_v1';

function rrect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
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

    this.mainCanvas = api.createCanvas();
    this.mainCanvas.width = Math.floor(this.screenW * this.dpr);
    this.mainCanvas.height = Math.floor(this.screenH * this.dpr);
    this.ctx = this.mainCanvas.getContext('2d');

    // 独立离屏棋盘画布（让共享 BoardRenderer 零改动全速渲染！）
    this.boardTop = this.safeTop + 102;
    this.boardHeight = Math.max(260, this.screenH - this.boardTop - 134 - this.safeBottom);
    this.boardCanvas = api.createCanvas();
    this.boardCtx = this.boardCanvas.getContext('2d');

    this.audio = new MiniGameAudioEngine();
    this.adManager = new MiniGameAdManager();
    this.adManager.init(this.screenW, this.screenH, this.safeBottom);

    this.screen = 'home'; // 'home' | 'play'
    this.modal = null; // null | { type: 'victory' | 'gameover' | 'rank', data }
    this.toast = null;
    this.hud = null;
    this.buttons = [];
    this.touch = { down: false, strumming: false, dragging: false, moved: false, startX: 0, startY: 0, panX: 0, panY: 0 };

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

    this._setupShare();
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

  _handleLaunchOptions(opts) {
    const q = (opts && opts.query) || {};
    const valid = ['classic', 'clear_all', 'twist', 'concert', 'daily', 'weekly', 'rush'];
    if (q.mode && (q.level || q.mode === 'daily' || q.mode === 'weekly')) {
      const mode = valid.includes(q.mode) ? q.mode : 'classic';
      const idx = q.level ? Math.max(0, (parseInt(q.level, 10) || 1) - 1) : 0;
      const beyond = q.level && !this.engine.isLevelUnlocked(mode, idx);
      const fm = q.fm ? parseInt(q.fm, 10) || null : null;
      this.screen = 'play';
      this.modal = null;
      this.engine.setPaused(false);
      this.engine.startLevel(mode, idx, {
        isShareChallenge: beyond || Boolean(fm),
        challengeMeta: fm ? { friendMoves: fm, friendStars: parseInt(q.fs || '3', 10) || 3 } : null,
      });
    } else {
      this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'), { clampToUnlocked: true });
      this.engine.setPaused(true);
      this.screen = 'home';
    }
  }

  _uploadCloudScore() {
    if (!api || typeof api.setUserCloudStorage !== 'function') return;
    const cleared = this.engine.getClearedCampaignCount();
    try {
      api.setUserCloudStorage({
        KVDataList: [
          {
            key: 'arrowchime_score',
            value: JSON.stringify({ wxgame: { score: cleared, update_time: Math.floor(Date.now() / 1000) }, cleared }),
          },
        ],
      });
    } catch {}
  }

  _buildDynamicSharePayload(victoryData = null) {
    const snap = this.engine.getHudSnapshot();
    let imageUrl = '';
    try {
      const card = api.createCanvas();
      drawShareCard(card, {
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
      if (typeof card.toTempFilePathSync === 'function') {
        imageUrl = card.toTempFilePathSync({ fileType: 'jpg', quality: 0.85, destWidth: 500, destHeight: 400 });
      }
    } catch {}

    const fm = victoryData ? `&fm=${victoryData.moves}&fs=${victoryData.stars}` : '';
    return {
      title: victoryData
        ? `我在《箭弦清音》${victoryData.moves}步通关第${snap.spec.num}关（编号${snap.fingerprint}），来同题PK！`
        : `指尖拨弦奏名曲！来《箭弦清音》挑战第${snap.spec.num}关（编号${snap.fingerprint}）！`,
      query: `mode=${snap.mode}&level=${snap.spec.num}${fm}`,
      imageUrl,
    };
  }

  _setupShare() {
    if (!api) return;
    try {
      api.showShareMenu && api.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
      api.onShareAppMessage &&
        api.onShareAppMessage(() => this._buildDynamicSharePayload(this.modal?.type === 'victory' ? this.modal.data : null));
    } catch {}
  }

  _bindTouch() {
    if (!api || typeof api.onTouchStart !== 'function') return;
    api.onTouchStart((e) => {
      const t = e.touches && e.touches[0];
      if (!t) return;
      const x = t.clientX;
      const y = t.clientY;

      // 优先命中界面按钮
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
      };
      this.engine.beginStrum(x, y - this.boardTop);
    });

    api.onTouchMove((e) => {
      if (!this.touch.down || this.screen !== 'play' || this.modal) return;
      const t = e.touches && e.touches[0];
      if (!t) return;
      const dx = t.clientX - this.touch.startX;
      const dy = t.clientY - this.touch.startY;
      const dist = Math.hypot(dx, dy);
      if (dist > 10) this.touch.moved = true;
      if (dist > 8 && this.engine.renderer.zoom > 1.02) {
        this.touch.dragging = true;
        this.engine.setPan(this.touch.panX + dx, this.touch.panY + dy);
      } else if (dist > 12 && this.engine.renderer.zoom <= 1.02) {
        this.touch.strumming = true;
        this.engine.sweepAtLocal(t.clientX, t.clientY - this.boardTop);
      }
    });

    api.onTouchEnd((e) => {
      if (!this.touch.down) return;
      const wasTap = !this.touch.dragging && !this.touch.strumming && !this.touch.moved;
      const t = e.changedTouches && e.changedTouches[0];
      this.touch.down = false;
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

    if (this.modal) {
      this._renderModal(ctx, W, H, snap);
    }

    // 轻量化顶部 Toast
    if (this.toast && Date.now() < this.toast.until) {
      ctx.font = 'bold 13px sans-serif';
      const tw = Math.min(W - 36, ctx.measureText(this.toast.text).width + 28);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      rrect(ctx, (W - tw) * 0.5, this.safeTop + 56, tw, 34, 17);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.toast.text, W * 0.5, this.safeTop + 73, tw - 16);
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

    const top = this.safeTop + 18;
    // 钱包胶囊
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rrect(ctx, 18, top, 152, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`⭐ ${snap.totalStars}  ·  🎵 ${snap.coins}`, 94, top + 17);

    // 签到按钮
    const ckX = W - 114;
    ctx.fillStyle = snap.canCheckinToday ? '#F59E0B' : 'rgba(255,255,255,0.22)';
    rrect(ctx, ckX, top, 96, 34, 17);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(snap.canCheckinToday ? '🎁 签到' : `✓ ${snap.checkinStreak}天`, ckX + 48, top + 17);
    this._addBtn(ckX, top, 96, 34, () => this.engine.claimDailyCheckin());

    // 标题
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('箭弦清音', W * 0.5, top + 108);
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = '14px sans-serif';
    ctx.fillText(`指尖方向拨弦 · 奏响十二名曲 · v${APP_VERSION}`, W * 0.5, top + 140);

    // 主按钮：继续闯关
    const playY = top + 190;
    const classicIdx = this.engine.getSavedLevelIdx('classic');
    const classicSpec = getLevelSpec('classic', classicIdx);
    const tier = formatDifficultyTier(classicSpec.difficulty);
    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, 28, playY, W - 56, 68, 20);
    ctx.fill();
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`▶ 继续第 ${classicIdx + 1} 关`, W * 0.5, playY + 26);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px sans-serif';
    ctx.fillText(`解救蓝箭 · ${classicSpec.name} · ${tier.label}`, W * 0.5, playY + 49);
    this._addBtn(28, playY, W - 56, 68, () => {
      this.screen = 'play';
      this.engine.setPaused(false);
      this.engine.startLevel('classic', classicIdx);
    });

    // 快捷卡片：每日 / 每周 / 机关 / 乐章 / 好友榜
    const cards = [
      { label: '📅 每日挑战', sub: snap.dailyCompletedToday ? '今日已破' : '全球同题', mode: 'daily' },
      { label: '📆 每周试炼', sub: '首通 +45🎵', mode: 'weekly' },
      { label: '✨ 全图清空', sub: snap.unlocks.modes.clear_all ? '解压连击' : '过2关解锁', mode: 'clear_all' },
      { label: '🧩 机关奇遇', sub: snap.unlocks.modes.twist ? '五大机关' : '过4关解锁', mode: 'twist' },
      { label: '🎼 音律乐章', sub: snap.unlocks.modes.concert ? '真节拍演奏' : '过5关解锁', mode: 'concert' },
      { label: '🏆 好友排行', sub: '微信好友榜', mode: 'rank' },
    ];
    const cw = (W - 68) * 0.5;
    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = 28 + col * (cw + 12);
      const cy = playY + 86 + row * 68;
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rrect(ctx, cx, cy, cw, 58, 16);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText(c.label, cx + cw * 0.5, cy + 22);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '11px sans-serif';
      ctx.fillText(c.sub, cx + cw * 0.5, cy + 43);
      this._addBtn(cx, cy, cw, 58, () => {
        if (c.mode === 'rank') {
          this.modal = { type: 'rank', data: {} };
          if (api.getOpenDataContext) {
            api.getOpenDataContext().postMessage({ type: 'show_friend_rank' });
          }
          return;
        }
        if (c.mode !== 'daily' && c.mode !== 'weekly' && !snap.unlocks.modes[c.mode]) {
          this.toast = { text: `🔒 ${c.label}：${c.sub}`, until: Date.now() + 2000 };
          return;
        }
        this.screen = 'play';
        this.engine.setPaused(false);
        this.engine.startLevel(c.mode, c.mode === 'daily' || c.mode === 'weekly' ? 0 : this.engine.getSavedLevelIdx(c.mode));
      });
    });
  }

  _renderPlay(ctx, W, H, snap, theme) {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    // 顶部合一状态栏
    const topH = this.boardTop;
    const hdrGrad = ctx.createLinearGradient(0, 0, W, topH);
    hdrGrad.addColorStop(0, '#3B82F6');
    hdrGrad.addColorStop(1, '#1D4ED8');
    ctx.fillStyle = hdrGrad;
    ctx.fillRect(0, 0, W, topH);

    // 返回首页按钮
    const by = this.safeTop + 10;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, 14, by, 54, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🏠首页', 41, by + 15);
    this._addBtn(14, by, 54, 30, () => {
      this.screen = 'home';
      this.modal = null;
      this.engine.setPaused(true);
    });

    // 关卡与档位
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 16px sans-serif';
    const titleStr = snap.isShareChallenge ? '⚔️ 好友同题挑战' : `第 ${snap.spec.num} 关 · ${snap.spec.name}`;
    ctx.fillText(titleStr, 78, by + 14);
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '12px sans-serif';
    ctx.fillText(
      `${snap.diffTier?.label || '入门 ★'} · 步数 ${snap.moves}/${snap.parMoves} · 🎵${snap.coins}`,
      78,
      by + 36
    );

    // 红心与音乐条
    const heartStr = '❤️'.repeat(snap.lives) + '🤍'.repeat(Math.max(0, 3 - snap.lives));
    ctx.textAlign = 'left';
    ctx.font = '13px sans-serif';
    ctx.fillText(`${heartStr}   ♪ ${snap.songShortName} (${ENSEMBLE_LABELS[snap.musicTier] || '独奏'})`, 14, by + 68);

    // 棋盘离屏合成
    ctx.drawImage(this.boardCanvas, 0, this.boardTop, W, this.boardHeight);

    // 底部 5 键触控工具栏（预留底部 Banner 广告安全区！）
    const dockY = this.boardTop + this.boardHeight + 6;
    const tools = [
      { lbl: `💡提示(${snap.isFreeOnboardingHints ? '∞' : snap.remainingHints})`, fn: () => this._onHintTap() },
      { lbl: snap.showSightlines ? '🔦射线开' : '🔦射线', fn: () => this.engine.toggleSightlines() },
      { lbl: `🔄反转(${snap.reverseCharges})`, fn: () => this._onReverseTap() },
      { lbl: `⏪撤回(${snap.undoCharges})`, fn: () => this.engine.undo() },
      { lbl: '↩️重来', fn: () => this.engine.startLevel(this.engine.mode, this.engine.levelIdx) },
    ];
    const bw = (W - 28 - (tools.length - 1) * 6) / tools.length;
    tools.forEach((tb, idx) => {
      const bx = 14 + idx * (bw + 6);
      ctx.fillStyle = theme.isDark ? '#1E293B' : '#F1F5F9';
      rrect(ctx, bx, dockY, bw, 46, 12);
      ctx.fill();
      ctx.fillStyle = theme.isDark ? '#F8FAFC' : '#1E293B';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tb.lbl, bx + bw * 0.5, dockY + 23);
      this._addBtn(bx, dockY, bw, 46, tb.fn);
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

    const mw = Math.min(330, W - 36);
    const mh = this.modal.type === 'rank' ? 380 : 300;
    const mx = (W - mw) * 0.5;
    const my = (H - mh) * 0.5;

    ctx.fillStyle = '#FFFFFF';
    rrect(ctx, mx, my, mw, mh, 24);
    ctx.fill();

    if (this.modal.type === 'rank') {
      if (api.getOpenDataContext) {
        const shared = api.getOpenDataContext().canvas;
        if (shared) ctx.drawImage(shared, mx + 10, my + 10, mw - 20, mh - 70);
      }
      ctx.fillStyle = '#2563EB';
      rrect(ctx, mx + 24, my + mh - 52, mw - 48, 40, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('关闭榜单', W * 0.5, my + mh - 32);
      this._addBtn(mx + 24, my + mh - 52, mw - 48, 40, () => {
        this.modal = null;
      });
      return;
    }

    const d = this.modal.data || {};
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (this.modal.type === 'victory') {
      ctx.fillStyle = '#F59E0B';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('★'.repeat(d.stars || 3) + '☆'.repeat(3 - (d.stars || 3)), W * 0.5, my + 42);
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 21px sans-serif';
      ctx.fillText(d.isBonusClearSummary ? '全图完美清场！' : '通关成功！', W * 0.5, my + 82);
      ctx.fillStyle = '#D97706';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(`+${d.coinsEarned || 0} 🎵 音符币 · ${d.moves}步 / 最优${d.parMoves}步`, W * 0.5, my + 114);
      ctx.fillStyle = '#64748B';
      ctx.font = '12px sans-serif';
      ctx.fillText(d.starHint || '', W * 0.5, my + 142, mw - 28);

      // 主按钮：下一关（此时按频控展示插屏，绝不遮挡胜利界面！）
      ctx.fillStyle = '#2563EB';
      rrect(ctx, mx + 22, my + 170, mw - 44, 46, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(d.nextLabel || '下一关 →', W * 0.5, my + 193);
      this._addBtn(mx + 22, my + 170, mw - 44, 46, () => {
        const curMode = this.engine.mode;
        const isChallenge = Boolean(this.engine.state.isShareChallenge);
        this.modal = null;
        this.adManager.maybeShowInterstitial(curMode, this.engine.save.stats?.totalLevelsCleared || 0);
        if (isChallenge) this.engine.startLevel('classic', this.engine.getMaxUnlockedIdx('classic'));
        else this.engine.startLevel(curMode, this.engine.levelIdx + 1);
      });

      // 次按钮行：双倍音符币 / 分享动态战绩卡
      const half = (mw - 54) * 0.5;
      ctx.fillStyle = '#FEF3C7';
      rrect(ctx, mx + 22, my + 228, half, 40, 12);
      ctx.fill();
      ctx.fillStyle = '#B45309';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText('📺 双倍领币', mx + 22 + half * 0.5, my + 248);
      this._addBtn(mx + 22, my + 228, half, 40, () => {
        this.adManager.showRewardedVideo().then((r) => {
          if (r.rewarded) this.engine.claimDoubleVictoryCoins();
        });
      });

      ctx.fillStyle = '#EFF6FF';
      rrect(ctx, mx + 32 + half, my + 228, half, 40, 12);
      ctx.fill();
      ctx.fillStyle = '#1D4ED8';
      ctx.fillText('🖼️ 战绩分享', mx + 32 + half * 1.5, my + 248);
      this._addBtn(mx + 32 + half, my + 228, half, 40, () => {
        api.shareAppMessage && api.shareAppMessage(this._buildDynamicSharePayload(d));
      });
    } else if (this.modal.type === 'gameover') {
      ctx.fillStyle = '#EF4444';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('💔 红心耗尽', W * 0.5, my + 60);
      ctx.fillStyle = '#64748B';
      ctx.font = '13px sans-serif';
      ctx.fillText('观看赞助视频可立即续命 +1 ❤️ 保留进度', W * 0.5, my + 104);

      ctx.fillStyle = '#2563EB';
      rrect(ctx, mx + 24, my + 148, mw - 48, 46, 14);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 15px sans-serif';
      ctx.fillText('❤️ 续命复活 (+1心)', W * 0.5, my + 171);
      this._addBtn(mx + 24, my + 148, mw - 48, 46, () => {
        this.adManager.showRewardedVideo().then((r) => {
          if (r.rewarded) {
            this.modal = null;
            this.engine.revive();
          }
        });
      });

      ctx.fillStyle = '#F1F5F9';
      rrect(ctx, mx + 24, my + 208, mw - 48, 42, 14);
      ctx.fill();
      ctx.fillStyle = '#334155';
      ctx.fillText('重新挑战本关', W * 0.5, my + 229);
      this._addBtn(mx + 24, my + 208, mw - 48, 42, () => {
        this.modal = null;
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx);
      });
    }
  }
}

new ArrowChimeMiniGame();
