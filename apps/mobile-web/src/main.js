/**
 * 《箭弦清音 · ArrowChime》手游版入口 v2.1（PWA + Capacitor Android/iOS 兼容）
 * 支持：6 大模式 + 自定义工坊 + 顺序通关解锁 + 智能射线 + 拨弦扫箭 + 共鸣齐飞 + 撤回 + 通关回放 + 外观设置与存档备份 + 12 项成就
 */

import { THEMES } from '../core/canvas-renderer.js';
import { ACHIEVEMENTS, ArrowChimeEngine, THEME_ORDER } from '../core/engine.js';
import {
  ALL_SHAPE_IDS,
  CAMPAIGN_LEVEL_COUNT,
  getCampaignLength,
  getChapterSummary,
  getLevelSpec,
  MODE_INFO,
  REALMS,
} from '../core/levels.js';
import { ENSEMBLE_LABELS, SONGS } from '../core/melodies.js';
import { SHAPES } from '../core/shapes.js';
import { APP_VERSION } from '../core/version.js';
import { WebAudioMusicEngine } from './audio-web.js';

const STORAGE_KEY = 'arrowchime_mobile_save_v1';

const BANNER_GRADIENTS = {
  classic: ['#619AF4', '#4F88E8'],
  clear_all: ['#3B82F6', '#2563EB'],
  twist: ['#7C5CFA', '#6243E5'],
  concert: ['#EC4899', '#DB2777'],
  daily: ['#0EA5E9', '#0284C7'],
  rush: ['#F59E0B', '#D97706'],
  custom: ['#10B981', '#059669'],
};

function vibrate(pattern) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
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
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
          } catch {}
        },
      },
      haptic: {
        light: () => vibrate(10),
        medium: () => vibrate(20),
        heavy: () => vibrate([28, 32, 28]),
        success: () => vibrate([16, 40, 22, 40, 38]),
      },
      ui: {
        onHud: (snap) => this.renderHud(snap),
        onToast: (msg, ms) => this.showToast(msg, ms),
        onHeartBreak: (idx) => this.animateHeartBreak(idx),
        onVictory: (data) => this.openVictoryModal(data),
        onGameOver: (data) => this.openGameOverModal(data),
      },
    });

    this.audio.setVolume(this.engine.save.settings?.volume ?? 0.9);
    this.audio.setMuted(Boolean(this.engine.save.muted));
    document.body.setAttribute('data-theme', this.engine.save.theme || 'classic');

    this.attachAndResizeCanvas();
    this.bindEvents();
    this.registerServiceWorker();

    // 支持链接参数直达（含 custom 工坊与 concert 乐章），否则自动恢复上次进度
    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mode');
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
      const validModes = ['classic', 'clear_all', 'twist', 'concert', 'daily', 'rush'];
      const initMode = validModes.includes(paramMode) ? paramMode : 'classic';
      const initLvl = params.has('level')
        ? Math.max(0, (parseInt(params.get('level') || '1', 10) || 1) - 1)
        : this.engine.getSavedLevelIdx(initMode);
      this.engine.startLevel(initMode, initLvl, { clampToUnlocked: true });
    }

    requestAnimationFrame((ts) => this.loop(ts));
  }

  cacheDom() {
    const $ = (id) => document.getElementById(id);
    this.dom = {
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
      musicTier: $('musicTier'),
      btnChordBurst: $('btnChordBurst'),
      btnRecenter: $('btnRecenter'),
      subBanner: $('subBanner'),
      toastMsg: $('toastMsg'),
      brandTitle: $('brandTitle'),
      progressFooter: $('progressFooter'),

      btnHint: $('btnHint'),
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
      songList: $('songList'),
      statsModal: $('statsModal'),
      careerGrid: $('careerGrid'),
      achProgressLabel: $('achProgressLabel'),
      achList: $('achList'),

      settingsModal: $('settingsModal'),
      themeGrid: $('themeGrid'),
      settingVolume: $('settingVolume'),
      settingVolumeVal: $('settingVolumeVal'),
      settingHaptic: $('settingHaptic'),
      settingStrum: $('settingStrum'),
      btnExportSave: $('btnExportSave'),
      btnImportSave: $('btnImportSave'),
      btnResetSave: $('btnResetSave'),

      victoryModal: $('victoryModal'),
      victoryStars: $('victoryStars'),
      victoryNewRecord: $('victoryNewRecord'),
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

  getAllModals() {
    return [
      this.dom.victoryModal,
      this.dom.gameOverModal,
      this.dom.levelsModal,
      this.dom.helpModal,
      this.dom.musicModal,
      this.dom.statsModal,
      this.dom.settingsModal,
    ];
  }

  isAnyModalOpen() {
    return this.getAllModals().some((m) => m && !m.classList.contains('hidden'));
  }

  syncPauseState() {
    this.engine.setPaused(document.hidden || this.isAnyModalOpen());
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

    this.dom.modePills.querySelectorAll('.mode-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.mode === snap.mode);
    });

    this.dom.bannerTitle.textContent = snap.modeInfo.banner;
    const [c1, c2] = BANNER_GRADIENTS[snap.mode] || BANNER_GRADIENTS.classic;
    this.dom.cardBanner.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;

    // 动态同步移动端浏览器状态栏 theme-color
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', snap.themeId === 'blueprint' ? '#070D19' : c1);
    }

    if (snap.mode === 'daily') {
      const doneTag = snap.dailyCompletedToday ? ' ✓今日已破关' : '';
      this.dom.levelMeta.textContent = `📅 ${snap.spec.name}${doneTag} · 难度 ${snap.spec.difficulty.toFixed(1)}`;
    } else if (snap.mode === 'rush') {
      this.dom.levelMeta.textContent = `⚡ ${snap.spec.name} · 积分 ${snap.rushScore}`;
    } else if (snap.mode === 'concert') {
      this.dom.levelMeta.textContent = `🎼 第 ${snap.spec.num} 乐章 · ${snap.spec.name}`;
    } else if (snap.mode === 'custom') {
      this.dom.levelMeta.textContent = `🛠️ ${snap.spec.name} · 难度 ${snap.spec.difficulty.toFixed(1)}`;
    } else if (snap.mode === 'twist') {
      this.dom.levelMeta.textContent = `第 ${snap.spec.num} 关 · ${snap.spec.name} · 难度 ${snap.spec.difficulty.toFixed(1)}`;
    } else {
      const numLabel = snap.spec.num <= CAMPAIGN_LEVEL_COUNT ? `第 ${snap.spec.num} 关` : `无尽第 ${snap.spec.num} 关`;
      this.dom.levelMeta.textContent = `${numLabel} · ${snap.spec.name} · 难度 ${snap.spec.difficulty.toFixed(1)}`;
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

    // 🎵 实时音律条、BPM 节拍点与共鸣充能槽
    this.dom.beatDot.classList.toggle('hidden', snap.mode !== 'concert');
    this.dom.musicTitle.textContent = snap.songName;
    this.dom.musicTier.textContent = ENSEMBLE_LABELS[snap.musicTier] || '清音独奏';
    this.dom.musicChip.classList.remove('tier-0', 'tier-1', 'tier-2', 'tier-3');
    this.dom.musicChip.classList.add(`tier-${snap.musicTier}`);
    this.dom.harmonyFill.style.width = `${snap.harmonyCharge}%`;
    this.dom.btnChordBurst.classList.toggle('hidden', !snap.chordReady);

    // 缩放/平移时浮现居中重置按钮
    this.dom.btnRecenter.classList.toggle('hidden', !snap.isPannedOrZoomed);

    // 底部浮层提示（含首次上手引导与每日破关倒计时）
    if (snap.toolMode === 'reverse') {
      this.dom.subBanner.textContent = '🔄 安全反转模式：悬停预览方向，点击翻转箭头首尾（自动防死锁）！';
      this.dom.subBanner.classList.remove('hidden');
      this.dom.subBanner.classList.add('reverse-active');
    } else if (snap.isOnboarding) {
      this.dom.subBanner.textContent = '👆 点击或按住滑过「前方无遮挡」的黑色箭头飞出，清空通道解救中央蓝色箭头！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.mode === 'daily' && snap.dailyCompletedToday && snap.dailyTodayRecord) {
      const r = snap.dailyTodayRecord;
      this.dom.subBanner.textContent = `✓ 今日已通关（${'★'.repeat(r.stars)} · ${r.moves}步 · ${r.time}秒）· 距明日新题 ${getNextDailyCountdownText()}`;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.spec && snap.spec.desc) {
      this.dom.subBanner.textContent = snap.spec.desc;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.bonusClearing) {
      this.dom.subBanner.textContent = '✨ 蓝箭已脱困！按住滑动拨弦扫箭，连奏清空全部箭头！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else {
      this.dom.subBanner.classList.add('hidden');
    }

    // 道具栏
    this.dom.btnSightlines.classList.toggle('active', snap.showSightlines);
    this.dom.btnReverse.classList.toggle('reverse-on', snap.toolMode === 'reverse');
    this.dom.reverseCount.textContent = String(snap.reverseCharges);
    this.dom.btnReverse.disabled = snap.reverseCharges <= 0 && snap.toolMode !== 'reverse';
    this.dom.undoCount.textContent = String(snap.undoCharges);
    this.dom.btnUndo.disabled = !snap.canUndo;
    this.dom.zoomLabel.textContent = `${snap.zoomPercent}%`;

    // 底栏
    this.dom.brandTitle.textContent = `箭弦清音 · v${APP_VERSION}`;
    this.dom.progressFooter.textContent = `剩余 ${snap.remainingArrows} 箭 · 编号 ${snap.fingerprint} · 已过 ${snap.clearedCount} 关`;
    const hasCampaign = getCampaignLength(snap.mode) > 0;
    this.dom.btnPrevLevel.classList.toggle('hidden', !hasCampaign);
    this.dom.btnPrevLevel.disabled = snap.levelIdx <= 0;
    const nextLocked = hasCampaign && !snap.canGoNext;
    this.dom.btnNextLevelQuick.classList.toggle('locked', nextLocked);
    this.dom.btnNextLevelQuick.title = nextLocked
      ? `请先通关当前第 ${snap.levelIdx + 1} 关后再继续下一关`
      : '下一关 [→]';
    this.dom.btnNextLevelQuick.textContent = hasCampaign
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
          : '重置今日';
  }

  openVictoryModal(data) {
    this._lastVictoryData = data;
    this._lastVictoryRecital = data.recital || null;
    this.dom.victoryNewRecord.classList.toggle('hidden', !data.isNewRecord);
    this.dom.victoryTitle.textContent =
      data.mode === 'concert'
        ? `乐章演奏完成 · ${data.concertGrade || 'S'} 级！`
        : data.isAllCleared
          ? '全图完美清空！'
          : '蓝箭成功逃脱！';
    this.dom.victorySub.textContent =
      data.mode === 'concert'
        ? `完整奏响《${data.songName}》，共抽离 ${data.totalArrows} 支箭弦！`
        : data.isAllCleared
          ? `伴随《${data.songName}》抽离全部 ${data.totalArrows} 支箭头！`
          : data.moves <= data.parMoves
            ? `完美最优解！演奏曲目《${data.songName}》`
            : `${data.spec.name} 通关成功，曲目《${data.songName}》！`;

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
    this.dom.btnPlayRecital.textContent = '🎧 回放本局演奏';

    const canKeep = !data.isAllCleared && data.remaining > 0;
    this.dom.btnKeepClearing.classList.toggle('hidden', !canKeep);
    if (canKeep) this.dom.btnKeepClearing.textContent = `继续拨弦清空剩余 ${data.remaining} 支箭头 🎵`;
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
      : '提示：先观察箭头正前方直线上是否无阻挡，也可使用「🔦 射线」「💡 提示」或按住滑动安全拨弦！';
    this.dom.btnRevive.classList.toggle('hidden', !data.canRevive);
    this.dom.gameOverModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openMusicModal() {
    const curMode = this.engine.melody.mode;
    this.dom.songList.innerHTML = '';

    const autoRow = document.createElement('div');
    autoRow.className = 'song-item' + (curMode === 'auto' ? ' active' : '');
    autoRow.innerHTML = `
      <div class="song-meta">
        <span class="song-name">✨ 自动随关换曲（10 首轮换 · 推荐）</span>
      </div>
      <span class="song-preview-btn">${curMode === 'auto' ? '当前' : '选用'}</span>
    `;
    autoRow.addEventListener('click', () => {
      this.engine.selectSong('auto');
      this.openMusicModal();
    });
    this.dom.songList.appendChild(autoRow);

    SONGS.forEach((song) => {
      const item = document.createElement('div');
      item.className = 'song-item' + (curMode === song.id ? ' active' : '');
      item.innerHTML = `
        <div class="song-meta">
          <span class="song-name">🎵 ${song.name}</span>
        </div>
        <button class="song-preview-btn" type="button">试听</button>
      `;
      item.addEventListener('click', (e) => {
        if (e.target.closest('.song-preview-btn')) {
          this.audio.playSongPreview(song);
          return;
        }
        this.engine.selectSong(song.id);
        this.audio.playSongPreview(song);
        this.openMusicModal();
      });
      this.dom.songList.appendChild(item);
    });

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
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-card' + (tid === curTheme ? ' active' : '');
      btn.innerHTML = `
        <span class="theme-swatch" style="background:${t.bg};">
          <span class="theme-swatch-dot" style="background:${t.blue};"></span>
        </span>
        <span>${t.name}</span>
      `;
      btn.addEventListener('click', () => {
        this.engine.setTheme(tid);
        this.showToast(`🎨 已切换画纸主题：${t.name}`);
        this.openSettingsModal();
      });
      this.dom.themeGrid.appendChild(btn);
    });

    const volPct = Math.round((snap.settings?.volume ?? 0.9) * 100);
    this.dom.settingVolume.value = String(volPct);
    this.dom.settingVolumeVal.textContent = `${volPct}%`;
    this.dom.settingHaptic.checked = snap.settings?.hapticEnabled !== false;
    this.dom.settingStrum.checked = snap.settings?.strumEnabled !== false;

    this.dom.settingsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  openStatsModal() {
    const st = this.engine.save.stats;
    const unlocked = new Set(this.engine.save.achievements || []);
    const totalCleared = Object.keys(this.engine.save.completed || {}).filter(
      (k) => !k.startsWith('daily:') && !k.startsWith('custom:')
    ).length;

    const cells = [
      { v: totalCleared, k: '通关总数' },
      { v: st.totalArrowsCleared || 0, k: '放飞箭数' },
      { v: `×${st.maxComboEver || 0}`, k: '历史最高连击' },
      { v: st.perfectThreeStars || 0, k: '满星 ★★★' },
      { v: st.maxStrumEver || 0, k: '单次拨弦扫箭' },
      { v: st.chordBurstsUsed || 0, k: '共鸣齐飞次数' },
      { v: `${st.dailyStreak || 0}天`, k: `连签(累计${st.dailyCompletedDates?.length || 0}天)` },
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
      this.engine.mode === 'daily' || this.engine.mode === 'rush' || this.engine.mode === 'custom'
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
        btn.innerHTML = `<strong>${r.short}</strong><span>${r.range}</span>`;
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
      <span>第 ${chapInfo.chapter} 阶（${chapInfo.range}关）· ${chapInfo.summary}</span>
      <span class="ts-stars">★ ${earnedStars}/30</span>
    `;

    this.dom.levelsGrid.innerHTML = '';
    specs.forEach((lvl, offset) => {
      const idx = startIdx + offset;
      const locked = !this.engine.isLevelUnlocked(mode, idx);
      const rec = this.engine.save.completed[`${mode}:${lvl.id}`];
      const stars = rec ? rec.stars : 0;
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
        <span class="lc-diff ${this.getDiffClass(lvl.difficulty)}">难度 ${lvl.difficulty.toFixed(1)}</span>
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
        this.engine.startLevel(mode, idx);
      });
      this.dom.levelsGrid.appendChild(btn);
    });

    this.setLevelsTab(this.engine.mode === 'custom' ? 'custom' : 'campaign');
    this.dom.levelsModal.classList.remove('hidden');
    this.syncPauseState();
  }

  shareCurrentLevel(victoryData = null) {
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
    } else {
      url.searchParams.set('level', String(snap.spec.num));
    }
    const shareText = victoryData
      ? `我在《箭弦清音》以 ${'★'.repeat(victoryData.stars)}（${victoryData.moves}步 · ${victoryData.elapsedSec.toFixed(1)}秒 · 最高×${victoryData.maxCombo}连击）通关【${snap.modeInfo.title} · ${snap.spec.name}（编号${snap.fingerprint}）】，伴奏《${snap.songShortName}》！敢来同题PK吗？ ${url.toString()}`
      : `我在《箭弦清音》挑战【${snap.modeInfo.title} · ${snap.spec.name}（难度${snap.spec.difficulty.toFixed(1)}，编号${snap.fingerprint}）】，拨弦连点奏响《${snap.songShortName}》，来同题PK！ ${url.toString()}`;

    if (navigator.share) {
      navigator.share({ title: '箭弦清音 · 同题挑战', text: shareText, url: url.toString() }).catch(() => {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard
        .writeText(shareText)
        .then(() => this.showToast(`📤 已复制战绩与同题链接（编号 ${snap.fingerprint}）！`))
        .catch(() => this.showToast(`编号 ${snap.fingerprint} · ${snap.spec.name}`));
    } else {
      this.showToast(`本关编号 ${snap.fingerprint} · ${snap.spec.name}`);
    }
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.engine.step(dt, ts / 1000);

    // 音律乐章 BPM 节拍脉冲视觉同步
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
    window.addEventListener('resize', () => this.attachAndResizeCanvas());
    window.addEventListener('touchstart', () => this.audio.unlockIOS(), { once: true, passive: true });
    document.addEventListener('visibilitychange', () => this.syncPauseState());

    this.dom.modePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-pill');
      if (!btn) return;
      const targetMode = btn.dataset.mode;
      this.hideAllModals();
      const resumeIdx =
        targetMode === 'daily' || targetMode === 'rush' ? 0 : this.engine.getSavedLevelIdx(targetMode);
      this.engine.startLevel(targetMode, resumeIdx);
    });

    this.dom.btnMusic.addEventListener('click', () => this.openMusicModal());
    this.dom.musicChip.addEventListener('click', () => this.openMusicModal());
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

    // 设置弹窗控件绑定
    this.dom.settingVolume.addEventListener('input', () => {
      const pct = parseInt(this.dom.settingVolume.value, 10) || 0;
      this.dom.settingVolumeVal.textContent = `${pct}%`;
      this.engine.setVolume(pct / 100);
    });
    this.dom.settingHaptic.addEventListener('change', () => {
      this.engine.setHapticEnabled(this.dom.settingHaptic.checked);
      this.showToast(this.dom.settingHaptic.checked ? '📳 触感震动已开启' : '📳 触感震动已关闭');
    });
    this.dom.settingStrum.addEventListener('change', () => {
      this.engine.setStrumEnabled(this.dom.settingStrum.checked);
      this.showToast(this.dom.settingStrum.checked ? '✋ 拨弦扫箭手势已开启' : '✋ 已切换为纯点按模式');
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
      if (!window.confirm('确定清空全部闯关进度、成就与统计数据并从第 1 关重新开始吗？')) return;
      this.hideAllModals();
      this.engine.resetSave();
      this.showToast('🔄 存档已重置，重新开启音律之旅！');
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
      this.engine.startLevel('custom', opts);
      this.showToast(`🛠️ 已开启自定义试炼：${SHAPES[opts.shapeId]?.name} #${opts.seed}`);
    });

    // 选关直达
    const handleJump = () => {
      const val = parseInt(this.dom.jumpLevelInput.value, 10);
      if (!Number.isFinite(val) || val < 1) {
        this.showToast('请输入大于等于 1 的有效关号！');
        return;
      }
      const targetMode =
        this.engine.mode === 'daily' || this.engine.mode === 'rush' || this.engine.mode === 'custom'
          ? 'classic'
          : this.engine.mode;
      const targetIdx = Math.min(9999, val) - 1;
      if (!this.engine.isLevelUnlocked(targetMode, targetIdx)) {
        const maxNum = this.engine.getMaxUnlockedIdx(targetMode) + 1;
        this.showToast(`🔒 第 ${val} 关尚未解锁，请先通关第 ${maxNum} 关！`);
        return;
      }
      this.hideAllModals();
      this.engine.startLevel(targetMode, targetIdx);
    };
    this.dom.btnJumpLevel.addEventListener('click', handleJump);
    this.dom.jumpLevelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJump();
    });

    // 工具栏
    this.dom.btnHint.addEventListener('click', () => this.engine.triggerHint());
    this.dom.btnSightlines.addEventListener('click', () => this.engine.toggleSightlines());
    this.dom.btnReverse.addEventListener('click', () => this.engine.toggleReverseMode());
    this.dom.btnUndo.addEventListener('click', () => this.engine.undo());
    this.dom.btnZoom.addEventListener('click', () => this.engine.cycleZoom());
    this.dom.btnRestart.addEventListener('click', () => {
      this.hideAllModals();
      if (this.engine.mode === 'custom') {
        this.engine.startLevel('custom', this.engine.customSpec);
      } else {
        this.engine.startLevel(this.engine.mode, this.engine.mode === 'rush' ? 0 : this.engine.levelIdx);
      }
    });

    // 底栏上下关
    this.dom.btnPrevLevel.addEventListener('click', () => {
      if (this.engine.levelIdx > 0) this.engine.startLevel(this.engine.mode, this.engine.levelIdx - 1);
    });
    this.dom.btnNextLevelQuick.addEventListener('click', () => {
      if (getCampaignLength(this.engine.mode) > 0) {
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
      } else if (this.engine.mode === 'custom') {
        const nextSeed = Math.floor(1000 + Math.random() * 98999);
        this.engine.startLevel('custom', { ...(this.engine.customSpec || {}), seed: nextSeed });
      } else {
        this.engine.startLevel(this.engine.mode, 0);
      }
    });

    // 弹窗按钮
    this.dom.btnVictoryNext.addEventListener('click', () => {
      this.hideAllModals();
      if (this.engine.mode === 'daily') {
        this.engine.startLevel('twist', this.engine.getSavedLevelIdx('twist'));
      } else if (this.engine.mode === 'custom') {
        const nextSeed = Math.floor(1000 + Math.random() * 98999);
        this.engine.startLevel('custom', { ...(this.engine.customSpec || {}), seed: nextSeed });
      } else {
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
      }
    });
    this.dom.btnPlayRecital.addEventListener('click', () => {
      if (!this._lastVictoryRecital) return;
      this.audio.ensureContext();
      this.dom.btnPlayRecital.textContent = '🎵 正在演奏本局乐曲...';
      this.audio.playRecital(
        this._lastVictoryRecital,
        (cur, total) => {
          this.dom.btnPlayRecital.textContent = `🎵 回放中 (${cur}/${total} 音符)...`;
        },
        () => {
          this.dom.btnPlayRecital.textContent = '🎧 再次回放本局演奏';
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
      else this.engine.startLevel(this.engine.mode, this.engine.levelIdx);
    });
    this.dom.btnRevive.addEventListener('click', () => {
      this.dom.gameOverModal.classList.add('hidden');
      this.syncPauseState();
      this.engine.revive();
    });
    this.dom.btnRetry.addEventListener('click', () => {
      this.hideAllModals();
      if (this.engine.mode === 'custom') this.engine.startLevel('custom', this.engine.customSpec);
      else this.engine.startLevel(this.engine.mode, this.engine.mode === 'rush' ? 0 : this.engine.levelIdx);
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

    // 触控与鼠标交互：点击 + 100% 视角拨弦扫箭 + 缩放后拖拽平移 + 双击空白居中 + 双指捏合缩放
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
          // 放大状态下双击棋盘空白区域一键居中重置视角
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
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
      const k = e.key.toLowerCase();

      // 弹窗开启时隔离游戏快捷键，避免误操作后台棋盘！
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
        if (this.engine.state.chordReady) {
          e.preventDefault();
          this.audio.ensureContext();
          this.engine.triggerChordBurst();
        }
        return;
      }
      if (k === 'h') this.engine.triggerHint();
      else if (k === 'v') this.engine.toggleSightlines();
      else if (k === 'f') this.engine.toggleReverseMode();
      else if (k === 'u') this.engine.undo();
      else if (k === 'c') this.engine.resetCamera();
      else if (k === 'r') this.dom.btnRestart.click();
      else if (k === 'z') this.engine.cycleZoom();
      else if (k === 'm') this.engine.toggleMute();
      else if (k === 'l') this.openLevelsModal();
      else if (k === 'a') this.openStatsModal();
      else if (e.key === 'ArrowLeft' && !this.dom.btnPrevLevel.disabled && !this.dom.btnPrevLevel.classList.contains('hidden')) {
        this.dom.btnPrevLevel.click();
      } else if (e.key === 'ArrowRight') {
        this.dom.btnNextLevelQuick.click();
      } else if (k === 'escape') {
        if (this.engine.state.toolMode === 'reverse') this.engine.toggleReverseMode();
      }
    });
  }
}

window.__arrowChime = new MobileApp();
