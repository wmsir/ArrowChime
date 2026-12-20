/**
 * 《箭弦清音 · ArrowChime》微信小程序主页面逻辑 v2.0
 * 与手游版 100% 共享 core/ 引擎：6 大模式、拨弦扫箭、共鸣齐飞、撤回、10 首名曲、5 大主题与通关回放！
 */

import { ArrowChimeEngine } from '../../core/engine.js';
import {
  CAMPAIGN_LEVEL_COUNT,
  getCampaignLength,
  getChapterSummary,
  getLevelSpec,
  MODE_INFO,
  REALMS,
} from '../../core/levels.js';
import { ENSEMBLE_LABELS, SONGS } from '../../core/melodies.js';
import { SHAPES } from '../../core/shapes.js';
import { APP_VERSION } from '../../core/version.js';
import { MiniProgramAdManager } from '../../utils/mp-ad.js';
import { MiniProgramAudioEngine } from '../../utils/mp-audio.js';

const STORAGE_KEY = 'arrowchime_mp_save_v1';

Page({
  data: {
    statusBarHeight: 24,
    modes: [
      { id: 'classic', label: '解救蓝箭' },
      { id: 'clear_all', label: '全图清空' },
      { id: 'twist', label: '机关奇遇' },
      { id: 'concert', label: '乐章' },
      { id: 'daily', label: '每日' },
      { id: 'rush', label: '限时' },
    ],
    hud: {
      mode: 'classic',
      modeInfo: MODE_INFO.classic,
      themeId: 'classic',
      lives: 3,
      combo: 0,
      remainingArrows: 37,
      fingerprint: '687859',
      clearedCount: 0,
      reverseCharges: 2,
      undoCharges: 2,
      canUndo: false,
      harmonyCharge: 0,
      chordReady: false,
      isPannedOrZoomed: false,
      zoomPercent: 100,
      showSightlines: false,
      toolMode: 'normal',
      muted: false,
      songMode: 'auto',
      songName: '卡农 · D大调清泉',
      musicTier: 0,
      rushTimeLeft: 60,
    },
    levelMetaText: '第 1 关 · 经典爱心 · 难度 1.0',
    statsMetaText: '步数 0 · 最优 5',
    rushTimeText: '60.0秒',
    musicTierLabel: '清音独奏',
    subBannerText: '',
    toastText: '',
    hasCampaign: true,
    nextBtnText: '🔒 下一关',
    appVersion: APP_VERSION,
    adEnabled: false,
    adBannerUnitId: '',
    adBannerVisible: false,
    adVictoryCustomUnitId: '',
    adPrompt: null,
    victoryData: null,
    victoryTimeText: '0.0秒',
    gameOverData: null,
    showMusicModal: false,
    showLevelsModal: false,
    songs: SONGS,
    realms: REALMS,
    levelsModalTitle: '选择关卡',
    showRealms: true,
    showJumpBar: true,
    showTierTabs: true,
    jumpLabelText: '快速直达已解锁关号',
    jumpInput: '1',
    activeRealmIdx: 0,
    activeChapter: 0,
    chapterTabs: [],
    chapterSummaryText: '',
    chapterStarsText: '★ 0/30',
    levelCards: [],
  },

  onLoad(query = {}) {
    const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    let topPad = (sys.statusBarHeight || 24) + 6;
    try {
      if (typeof wx.getMenuButtonBoundingClientRect === 'function') {
        const cap = wx.getMenuButtonBoundingClientRect();
        if (cap && cap.bottom > 0) topPad = cap.bottom + 6;
      }
    } catch {}
    this.setData({ statusBarHeight: topPad });

    const validModes = ['classic', 'clear_all', 'twist', 'concert', 'daily', 'weekly', 'rush'];
    this._initMode = validModes.includes(query.mode) ? query.mode : 'classic';
    this._hasExplicitLevel = Boolean(query.level);
    this._initLevelIdx = Math.max(0, (parseInt(query.level || '1', 10) || 1) - 1);
    this._challengeMeta = query.fm
      ? { friendMoves: parseInt(query.fm, 10) || null, friendStars: parseInt(query.fs || '3', 10) || 3 }
      : null;

    this.audio = new MiniProgramAudioEngine();
    this.adManager = new MiniProgramAdManager();
    this.adManager.init();
    const bannerUnitId = this.adManager.getBannerUnitId();
    const customUnitId = this.adManager.getVictoryCustomUnitId();
    this.setData({
      adEnabled: this.adManager.isAdEnabled(),
      adBannerUnitId: bannerUnitId,
      adBannerVisible: Boolean(bannerUnitId),
      adVictoryCustomUnitId: customUnitId,
    });
    this._pendingAdReward = null;
    this._onAudioInterruptionEnd = () => {
      this.audio?.resume();
    };
    if (typeof wx !== 'undefined' && typeof wx.onAudioInterruptionEnd === 'function') {
      wx.onAudioInterruptionEnd(this._onAudioInterruptionEnd);
    }
    this.touchState = {
      dragging: false,
      strumming: false,
      movedBeyondTap: false,
      startX: 0,
      startY: 0,
      panStartX: 0,
      panStartY: 0,
      pinchDist: 0,
      pinchZoom: 1,
    };
    this.canvasRect = { left: 0, top: 0, width: 340, height: 420 };
    this._running = false;
    this._hidden = false;
    this._rafId = 0;
    this._needsRender = false;
    this._tickBound = null;
    this._lastTs = Date.now();
    this._lastRushText = '';
    this._toastTimer = null;

    this.engine = new ArrowChimeEngine({
      audio: this.audio,
      storage: {
        load: () => {
          try {
            return wx.getStorageSync(STORAGE_KEY) || null;
          } catch {
            return null;
          }
        },
        save: (obj) => {
          try {
            wx.setStorageSync(STORAGE_KEY, obj);
          } catch {}
        },
      },
      haptic: {
        light: () => wx.vibrateShort && wx.vibrateShort({ type: 'light' }),
        medium: () => wx.vibrateShort && wx.vibrateShort({ type: 'medium' }),
        heavy: () => wx.vibrateShort && wx.vibrateShort({ type: 'heavy' }),
        success: () => wx.vibrateShort && wx.vibrateShort({ type: 'medium' }),
      },
      ui: {
        onHud: (snap) => this._applyHud(snap),
        onToast: (msg, ms) => this._showToast(msg, ms),
        onVictory: (data) => {
          this.setData({
            victoryData: data,
            victoryTimeText: `${data.elapsedSec.toFixed(1)}秒`,
          });
          this.wakeLoop(true);
          // 插屏广告已移至 onVictoryNext，绝不遮挡通关结算与音乐盒回放！
        },
        onGameOver: (data) => {
          this.setData({ gameOverData: data });
          this.wakeLoop(true);
        },
      },
    });
    this.audio.setMuted(Boolean(this.engine.save.muted));
  },

  onReady() {
    this._initCanvas();
  },

  onHide() {
    this._hidden = true;
    this._cancelLoop();
    this.engine?.setPaused(true);
    this.audio?.stopRecital();
  },

  onShow() {
    this._hidden = false;
    this.audio?.resume();
    if (this.engine && !this._isAnyModalOpen()) {
      this.engine.setPaused(false);
    }
    this.wakeLoop(true);
  },

  onUnload() {
    this._running = false;
    this._cancelLoop();
    if (this._toastTimer) {
      clearTimeout(this._toastTimer);
      this._toastTimer = null;
    }
    if (this._onAudioInterruptionEnd && typeof wx !== 'undefined' && typeof wx.offAudioInterruptionEnd === 'function') {
      wx.offAudioInterruptionEnd(this._onAudioInterruptionEnd);
      this._onAudioInterruptionEnd = null;
    }
    this.audio?.destroy();
  },

  _isAnyModalOpen() {
    return Boolean(
      this.data.showMusicModal ||
      this.data.showLevelsModal ||
      this.data.victoryData ||
      this.data.gameOverData ||
      this.data.adPrompt
    );
  },

  _cancelLoop() {
    if (!this._rafId) return;
    const id = this._rafId;
    this._rafId = 0;
    try {
      if (this.canvasNode && typeof this.canvasNode.cancelAnimationFrame === 'function') {
        this.canvasNode.cancelAnimationFrame(id);
      } else if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(id);
      }
    } catch {}
  },

  shouldRunLoop() {
    if (!this._running || this._hidden || !this.canvasNode) return false;
    if (this._needsRender) return true;
    const fx = this.engine?.state?.effects;
    if (Array.isArray(fx) && fx.length > 0) return true;
    if (this._isAnyModalOpen()) return false;
    if (this.engine?.paused) return false;
    return true;
  },

  wakeLoop(markDirty = false) {
    if (markDirty) this._needsRender = true;
    if (!this._running || this._hidden || this._rafId || !this.canvasNode || !this._tickBound) return;
    if (!this.shouldRunLoop()) return;
    this._lastTs = Date.now();
    this._rafId = this.canvasNode.requestAnimationFrame(this._tickBound);
  },

  _initCanvas() {
    const query = wx.createSelectorQuery();
    query
      .select('#gameCanvas')
      .fields({ node: true, size: true, rect: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) return;
        const info = res[0];
        const canvas = info.node;
        const ctx = canvas.getContext('2d');
        const sys = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
        const dpr = Math.min(sys.pixelRatio || 2, 2.5);

        this.canvasNode = canvas;
        this.canvasRect = { left: info.left, top: info.top, width: info.width, height: info.height };
        this.engine.attachCanvas(canvas, ctx, info.width, info.height, dpr);
        const startIdx = this._hasExplicitLevel
          ? this._initLevelIdx
          : this.engine.getSavedLevelIdx(this._initMode);
        const beyondUnlocked = this._hasExplicitLevel && !this.engine.isLevelUnlocked(this._initMode, startIdx);
        this.engine.startLevel(this._initMode, startIdx, {
          clampToUnlocked: !this._hasExplicitLevel,
          isShareChallenge: beyondUnlocked || Boolean(this._challengeMeta),
          challengeMeta: this._challengeMeta,
        });

        this._running = true;
        this._lastTs = Date.now();
        this._tickBound = () => {
          this._rafId = 0;
          if (!this._running || this._hidden) return;
          const now = Date.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTs) / 1000));
          this._lastTs = now;
          this._needsRender = false;
          this.engine.step(dt, now / 1000);
          // 节流刷新限时文本（仅在 0.1s 变化时 setData，彻底杜绝 60fps 桥接卡顿！）
          if (this.engine.mode === 'rush' && this.engine.state.status === 'playing') {
            const nextTxt = `${Math.max(0, this.engine.rushTimeLeft).toFixed(1)}秒`;
            if (nextTxt !== this._lastRushText) {
              this._lastRushText = nextTxt;
              this.setData({ rushTimeText: nextTxt });
            }
          }
          if (this.shouldRunLoop()) {
            this._rafId = canvas.requestAnimationFrame(this._tickBound);
          }
        };
        this.wakeLoop(true);
      });
  },

  _applyHud(snap) {
    const tierLbl = snap.diffTier ? snap.diffTier.label : `难度 ${snap.spec.difficulty.toFixed(1)}`;
    let levelMetaText;
    if (snap.mode === 'daily') {
      levelMetaText = `📅 ${snap.spec.name} · ${tierLbl}`;
    } else if (snap.mode === 'weekly') {
      levelMetaText = `🏅 ${snap.spec.name} · ${tierLbl}`;
    } else if (snap.mode === 'rush') {
      levelMetaText = `⚡ ${snap.spec.name} · 积分 ${snap.rushScore}`;
    } else if (snap.mode === 'concert') {
      levelMetaText = `🎼 第 ${snap.spec.num} 乐章 · ${snap.spec.name}`;
    } else if (snap.mode === 'twist') {
      levelMetaText = `第 ${snap.spec.num} 关 · ${snap.spec.name} · ${tierLbl}`;
    } else {
      const nLbl = snap.spec.num <= CAMPAIGN_LEVEL_COUNT ? `第 ${snap.spec.num} 关` : `无尽第 ${snap.spec.num} 关`;
      levelMetaText = `${nLbl} · ${snap.spec.name} · ${tierLbl}`;
    }

    const statsMetaText =
      snap.mode === 'concert'
        ? `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 乐分 ${snap.concertScore}`
        : snap.objective === 'clear_all'
          ? `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 步数 ${snap.moves}`
          : `步数 ${snap.moves} · 最优 ${snap.parMoves}`;

    let subBannerText = '';
    if (snap.toolMode === 'reverse') subBannerText = '🔄 安全反转模式：点击任意箭头翻转首尾方向（自动防死锁）！';
    else if (snap.isOnboarding) subBannerText = '👆 点击或按住滑过「前方无遮挡」的黑色箭头飞出，助中央蓝箭脱困！';
    else if (snap.spec && snap.spec.desc) subBannerText = snap.spec.desc;
    else if (snap.bonusClearing) subBannerText = '✨ 蓝箭已脱困！滑动拨弦扫箭清空全部箭头！';

    const rushTxt = `${Math.max(0, snap.rushTimeLeft).toFixed(1)}秒`;
    this._lastRushText = rushTxt;
    const hasCampaign = getCampaignLength(snap.mode) > 0 && !snap.isShareChallenge;
    const nextBtnText = snap.isShareChallenge
      ? '回主线 ›'
      : hasCampaign
        ? snap.canGoNext
          ? snap.mode === 'concert'
            ? '下乐章 ›'
            : '下一关 ›'
          : snap.mode === 'concert'
            ? '🔒 下乐章'
            : '🔒 下一关'
        : snap.mode === 'rush'
          ? '重冲'
          : '重置今日';

    this.setData({
      hud: snap,
      levelMetaText,
      statsMetaText,
      rushTimeText: rushTxt,
      musicTierLabel: ENSEMBLE_LABELS[snap.musicTier] || '清音独奏',
      subBannerText,
      hasCampaign,
      nextBtnText,
    });
    this.wakeLoop(true);
  },

  _showToast(text, duration = 2000) {
    clearTimeout(this._toastTimer);
    this.setData({ toastText: text });
    this._toastTimer = setTimeout(() => this.setData({ toastText: '' }), duration);
  },

  // === 微信触摸：点击 + 拨弦扫箭 + 缩放拖拽 + 双指缩放 ===
  onTouchStart(e) {
    this.audio?.resume();
    this.wakeLoop(true);
    const touches = e.touches || [];
    if (touches.length === 2) {
      const dx = touches[1].clientX - touches[0].clientX;
      const dy = touches[1].clientY - touches[0].clientY;
      this.touchState.pinchDist = Math.hypot(dx, dy);
      this.touchState.pinchZoom = this.engine.renderer.zoom;
      this.touchState.dragging = true;
      this.touchState.strumming = false;
      return;
    }
    if (touches.length === 1) {
      this.touchState.dragging = false;
      this.touchState.strumming = false;
      this.touchState.movedBeyondTap = false;
      this.touchState.startX = touches[0].clientX;
      this.touchState.startY = touches[0].clientY;
      this.touchState.panStartX = this.engine.renderer.panX;
      this.touchState.panStartY = this.engine.renderer.panY;
      this.engine.beginStrum(touches[0].clientX - this.canvasRect.left, touches[0].clientY - this.canvasRect.top);
    }
  },

  onTouchMove(e) {
    const touches = e.touches || [];
    if (touches.length === 2 && this.touchState.pinchDist > 0) {
      const dist = Math.hypot(
        touches[1].clientX - touches[0].clientX,
        touches[1].clientY - touches[0].clientY
      );
      this.engine.setZoom(this.touchState.pinchZoom * (dist / this.touchState.pinchDist));
      return;
    }
    if (touches.length === 1) {
      const dx = touches[0].clientX - this.touchState.startX;
      const dy = touches[0].clientY - this.touchState.startY;
      const moveDist = Math.hypot(dx, dy);
      if (moveDist > 12) this.touchState.movedBeyondTap = true;

      if (this.engine.renderer.zoom > 1.02 && moveDist > 8) {
        this.touchState.dragging = true;
        this.engine.setPan(this.touchState.panStartX + dx, this.touchState.panStartY + dy);
      } else if (moveDist > 12 && this.engine.renderer.zoom <= 1.02 && this.engine.state.toolMode !== 'reverse') {
        this.touchState.strumming = true;
        const lx = touches[0].clientX - this.canvasRect.left;
        const ly = touches[0].clientY - this.canvasRect.top;
        this.engine.sweepAtLocal(lx, ly);
      }
    }
  },

  onTouchEnd(e) {
    const wasDrag = this.touchState.dragging;
    const wasStrum = this.touchState.strumming;
    const movedFar = this.touchState.movedBeyondTap;
    if ((e.touches || []).length === 0) {
      this.touchState.dragging = false;
      this.touchState.strumming = false;
      this.touchState.movedBeyondTap = false;
      this.engine.endStrum();
    }
    const ch = (e.changedTouches || [])[0];
    if (!wasDrag && !wasStrum && !movedFar && ch) {
      const lx = ch.clientX - this.canvasRect.left;
      const ly = ch.clientY - this.canvasRect.top;
      this.engine.tapAtLocal(lx, ly);
    }
  },

  // === 模式、工具栏与弹窗交互 ===
  onSwitchMode(e) {
    const mode = e.currentTarget.dataset.mode;
    this.onCloseModals();
    const resumeIdx = mode === 'daily' || mode === 'rush' ? 0 : this.engine.getSavedLevelIdx(mode);
    this.engine.startLevel(mode, resumeIdx);
  },
  onHint() {
    const res = this.engine.triggerHint();
    if (res && res.needRefill) {
      if (this.adManager?.hasRewardedAd()) {
        this._openAdPrompt({
          scene: 'refill_hints',
          icon: '💡',
          title: '清音礼遇 · 补充智能提示',
          desc: '今日免费提示已用完，观看一段简短赞助视频即可获赠 +3 次智能提示！',
          rewardTag: '赠 +3 次 💡 智能提示',
        });
        return;
      }
      if (!this.engine.buyHintsWithCoins(3)) {
        this._showToast('今日免费提示已用完，闯关攒 15 音符币即可兑换！');
      } else {
        this.engine.triggerHint();
      }
    }
  },
  onSightlines() { this.engine.toggleSightlines(); },
  onReverse() {
    if (this.engine.state.reverseCharges <= 0 && this.engine.state.toolMode !== 'reverse') {
      if (this.adManager?.hasRewardedAd()) {
        this._openAdPrompt({
          scene: 'refill_reverse',
          icon: '🔄',
          title: '清音礼遇 · 补充安全反转',
          desc: '观看一段简短赞助视频，即可免费获赠 +1 次安全反转机会，助你轻松破局！',
          rewardTag: '赠 +1 次 🔄 安全反转',
        });
        return;
      }
      this._showToast('本关反转次数已用完');
      return;
    }
    this.engine.toggleReverseMode();
  },
  onUndo() {
    if (this.engine.state.undoCharges <= 0 && this.engine.state.undoStack.length > 0) {
      if (this.adManager?.hasRewardedAd()) {
        this._openAdPrompt({
          scene: 'refill_undo',
          icon: '⏪',
          title: '清音礼遇 · 补充战术撤回',
          desc: '观看一段简短赞助视频，即可免费获赠 +1 次撤回步数！',
          rewardTag: '赠 +1 次 ⏪ 战术撤回',
        });
        return;
      }
    }
    this.engine.undo();
  },
  onChordBurst() { this.engine.triggerChordBurst(); },
  onRecenter() { this.engine.resetCamera(); },
  onZoom() { this.engine.cycleZoom(); },
  onRestart() {
    this.onCloseModals();
    this.engine.startLevel(this.engine.mode, this.engine.mode === 'rush' ? 0 : this.engine.levelIdx, {
      isShareChallenge: Boolean(this.engine.state.isShareChallenge),
      challengeMeta: this.engine.state.challengeMeta,
    });
  },
  onPrevLevel() {
    if (this.engine.levelIdx > 0) this.engine.startLevel(this.engine.mode, this.engine.levelIdx - 1);
  },
  onNextLevel() {
    if (this.engine.state.isShareChallenge) {
      this.engine.startLevel('classic', this.engine.getMaxUnlockedIdx('classic'));
    } else if (getCampaignLength(this.engine.mode) > 0) {
      this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
    } else {
      this.engine.startLevel(this.engine.mode, 0);
    }
  },
  onCycleTheme() { this.engine.cycleTheme(); },
  onToggleMute() { this.engine.toggleMute(); },
  onVictoryNext() {
    this.audio.stopRecital();
    const curMode = this.engine.mode;
    const isChallenge = Boolean(this.engine.state.isShareChallenge);
    this.setData({ victoryData: null });
    this.adManager?.maybeShowInterstitial(curMode, this.engine.save.stats?.totalLevelsCleared || 0);
    if (isChallenge) this.engine.startLevel('classic', this.engine.getMaxUnlockedIdx('classic'));
    else if (curMode === 'daily' || curMode === 'weekly') this.engine.startLevel('classic', this.engine.getSavedLevelIdx('classic'));
    else this.engine.startLevel(curMode, this.engine.levelIdx + 1);
  },
  onPlayRecital() {
    const rec = this.data.victoryData && this.data.victoryData.recital;
    if (rec) this.audio.playRecital(rec);
  },
  onKeepClearing() {
    this.audio.stopRecital();
    this.setData({ victoryData: null });
    this.engine.continueBonusClearing();
  },
  onVictoryReplay() {
    this.audio.stopRecital();
    this.setData({ victoryData: null });
    this.engine.startLevel(this.engine.mode, this.engine.levelIdx, {
      isShareChallenge: Boolean(this.engine.state.isShareChallenge),
      challengeMeta: this.engine.state.challengeMeta,
    });
  },
  onDoubleCoins() {
    if (this.adManager?.hasRewardedAd()) {
      this._openAdPrompt({
        scene: 'double_coins',
        icon: '🎵',
        title: '清音礼遇 · 双倍领取音符币',
        desc: '观看一段简短赞助视频，即可将本关通关音符币奖励翻倍领取！',
        rewardTag: '本关奖励 ×2 🎵',
      });
      return;
    }
    this._showToast('当前未启用广告组件，双倍领币暂未开放');
  },
  onRevive() {
    if (this.adManager?.hasRewardedAd()) {
      this._openAdPrompt({
        scene: 'revive',
        icon: '❤️',
        title: '心弦续命 · 免费复活',
        desc: '观看一段简短赞助视频，立即恢复 +1 颗红心并保留当前全部棋盘进度！',
        rewardTag: '恢复 +1 ❤️ 续命通关',
      });
      return;
    }
    if (this.engine.reviveWithCoins()) {
      this.setData({ gameOverData: null });
    }
  },
  _openAdPrompt(cfg) {
    this._pendingAdReward = cfg.scene;
    this.engine.setPaused(true);
    this.setData({ adPrompt: cfg });
  },
  onCancelAdPrompt() {
    this._pendingAdReward = null;
    this.setData({ adPrompt: null });
    this.engine.setPaused(false);
    this.wakeLoop(true);
  },
  onConfirmAdPrompt() {
    const scene = this._pendingAdReward;
    this._pendingAdReward = null;
    this.setData({ adPrompt: null });
    this.adManager.showRewardedVideo().then((res) => {
      this.engine.setPaused(false);
      this.wakeLoop(true);
      if (!res.rewarded) {
        this._showToast('完整观看后即可领取礼遇奖励哦');
        return;
      }
      const opts = { source: res.source || (res.fallback ? 'fallback' : 'ad') };
      if (scene === 'revive') {
        this.setData({ gameOverData: null });
        this.engine.revive(opts);
      } else if (scene === 'refill_reverse') {
        this.engine.grantExtraReverse(1, opts);
      } else if (scene === 'refill_undo') {
        this.engine.grantExtraUndo(1, opts);
      } else if (scene === 'refill_hints') {
        this.engine.grantExtraHints(3, opts);
      } else if (scene === 'double_coins') {
        this.engine.claimDoubleVictoryCoins(opts);
      }
    });
  },
  onBannerError() {
    this.setData({ adBannerVisible: false });
  },
  onOpenMusic() {
    this.engine.setPaused(true);
    this.setData({ showMusicModal: true });
  },
  onSelectSong(e) {
    const id = e.currentTarget.dataset.song;
    this.engine.selectSong(id);
    const found = SONGS.find((s) => s.id === id);
    if (found) this.audio.playSongPreview(found);
  },
  onPreviewSong(e) {
    const id = e.currentTarget.dataset.preview;
    const found = SONGS.find((s) => s.id === id);
    if (found) this.audio.playSongPreview(found);
  },
  onCloseModals() {
    this.audio.stopRecital();
    this.setData({ showMusicModal: false, showLevelsModal: false, victoryData: null, gameOverData: null });
    if (!this._hidden) {
      this.engine?.setPaused(false);
      this.wakeLoop(true);
    }
  },
  noop() {},

  // === 1000 关选关器 ===
  onOpenLevels() {
    const mode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
    const chap = this.engine.mode === mode ? Math.floor(this.engine.levelIdx / 10) : 0;
    this._renderLevelsSheet(mode, chap);
  },
  onSelectRealm(e) {
    const r = Number(e.currentTarget.dataset.realm);
    const mode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
    this._renderLevelsSheet(mode, r * 10);
  },
  onSelectChapter(e) {
    const c = Number(e.currentTarget.dataset.chap);
    const mode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
    this._renderLevelsSheet(mode, c);
  },
  onJumpInput(e) { this.setData({ jumpInput: e.detail.value }); },
  onJumpConfirm() {
    const val = parseInt(this.data.jumpInput, 10);
    if (!Number.isFinite(val) || val < 1) {
      this._showToast('请输入大于等于 1 的关号！');
      return;
    }
    const mode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
    const targetIdx = Math.min(9999, val) - 1;
    if (!this.engine.isLevelUnlocked(mode, targetIdx)) {
      const maxNum = this.engine.getMaxUnlockedIdx(mode) + 1;
      this._showToast(`🔒 第 ${val} 关尚未解锁，请先通关第 ${maxNum} 关！`);
      return;
    }
    this.setData({ showLevelsModal: false });
    this.engine.setPaused(false);
    this.engine.startLevel(mode, targetIdx);
    this.wakeLoop(true);
  },
  onPickLevel(e) {
    const idx = Number(e.currentTarget.dataset.idx);
    const mode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
    if (!this.engine.isLevelUnlocked(mode, idx)) {
      this.engine.startLevel(mode, idx);
      return;
    }
    this.setData({ showLevelsModal: false });
    this.engine.setPaused(false);
    this.engine.startLevel(mode, idx);
    this.wakeLoop(true);
  },

  _renderLevelsSheet(mode, activeChapter) {
    this.engine.setPaused(true);
    const isConcert = mode === 'concert';
    const isTwist = mode === 'twist';
    const maxUnlockedIdx = this.engine.getMaxUnlockedIdx(mode);
    const maxUnlockedNum = maxUnlockedIdx + 1;
    const maxUnlockedChapter = Math.floor(maxUnlockedIdx / 10);
    if (isTwist) activeChapter = Math.min(activeChapter, maxUnlockedChapter);

    const activeRealmIdx = Math.min(REALMS.length - 1, Math.floor(activeChapter / 10));
    const realmStart = Math.floor(activeChapter / 10) * 10;
    const chapterTabs = [];
    if (isTwist) {
      for (let cIdx = 0; cIdx <= maxUnlockedChapter; cIdx++) {
        chapterTabs.push({ idx: cIdx, label: `第 ${cIdx + 1} 阶` });
      }
    } else {
      const count = isConcert ? 5 : 10;
      const startC = isConcert ? 0 : realmStart;
      for (let i = 0; i < count; i++) {
        const idx = startC + i;
        chapterTabs.push({ idx, label: isConcert ? `第${i + 1}轮` : `${idx * 10 + 1}-${idx * 10 + 10}` });
      }
    }

    const startIdx = activeChapter * 10;
    const countInChapter = isTwist ? Math.min(10, Math.max(1, maxUnlockedIdx - startIdx + 1)) : 10;
    let chapterStars = 0;
    const levelCards = [];
    for (let i = 0; i < countInChapter; i++) {
      const idx = startIdx + i;
      const locked = !this.engine.isLevelUnlocked(mode, idx);
      const sp = getLevelSpec(mode, idx);
      const rec = this.engine.save.completed[`${mode}:${sp.id}`];
      const stars = rec ? rec.stars : 0;
      chapterStars += stars;
      const d = sp.difficulty;
      const diffCls = d >= 8 ? 'master' : d >= 6 ? 'expert' : d >= 4 ? 'hard' : d >= 2.2 ? 'mid' : '';
      levelCards.push({
        idx,
        num: sp.num,
        name: sp.name,
        icon: locked ? '🔒' : SHAPES[sp.shapeId]?.icon || '➔',
        diffText: d.toFixed(1),
        diffCls,
        tag: locked ? `需先通关第 ${idx} 关` : sp.tag,
        starsText: locked ? '未解锁' : '★'.repeat(stars) + '☆'.repeat(3 - stars),
        current: this.engine.mode === mode && this.engine.levelIdx === idx,
        locked,
      });
    }
    const chapInfo = getChapterSummary(mode, activeChapter);
    this.setData({
      showLevelsModal: true,
      levelsModalTitle: isConcert
        ? `🎼 音律乐章（已解锁至第 ${maxUnlockedNum} 乐章）`
        : isTwist
          ? '🧩 机关奇遇 · 关卡记录'
          : `${MODE_INFO[mode].title}（已解锁至第 ${maxUnlockedNum} 关）`,
      showRealms: !isConcert && !isTwist,
      showJumpBar: !(isTwist && maxUnlockedNum <= 1),
      showTierTabs: !(isTwist && maxUnlockedChapter === 0),
      jumpLabelText: isTwist ? '快速前往已解锁关卡' : `快速直达已解锁关号（1–${maxUnlockedNum}）`,
      jumpInput: String(this.engine.mode === mode ? this.engine.levelIdx + 1 : maxUnlockedNum),
      activeRealmIdx,
      activeChapter,
      chapterTabs,
      chapterSummaryText: isTwist
        ? '🧩 机关奇遇 · 逐关解锁挑战'
        : `第 ${chapInfo.chapter} 阶（${chapInfo.range}关）· ${chapInfo.summary}`,
      chapterStarsText: isTwist ? `★ ${chapterStars}` : `★ ${chapterStars}/30`,
      levelCards,
    });
  },

  onShareAppMessage() {
    const snap = this.engine.getHudSnapshot();
    const fm = this.data.victoryData ? `&fm=${this.data.victoryData.moves}&fs=${this.data.victoryData.stars}` : '';
    return {
      title: `我在《箭弦清音》挑战第${snap.spec.num}关（编号${snap.fingerprint}），点开直接同题 PK！`,
      path: `/pages/index/index?mode=${snap.mode}&level=${snap.spec.num}${fm}`,
      imageUrl: '/assets/share-cover.jpg',
    };
  },

  onShareTimeline() {
    const snap = this.engine.getHudSnapshot();
    return {
      title: `箭弦清音 · 第${snap.spec.num}关（编号${snap.fingerprint}）连点奏响《${snap.songShortName}》`,
      query: `mode=${snap.mode}&level=${snap.spec.num}`,
      imageUrl: '/assets/share-cover.jpg',
    };
  },
});
