/**
 * 《箭弦清音 · ArrowChime》手游版入口（PWA + Capacitor Android/iOS 兼容）
 * 直接复用 packages/core 跨端引擎 + WebAudioMusicEngine 多音色零版权合成器。
 */

import { ArrowChimeEngine } from '../core/engine.js';
import {
  CAMPAIGN_LEVEL_COUNT,
  getCampaignLength,
  getChapterSummary,
  getLevelSpec,
  MODE_INFO,
  REALMS,
} from '../core/levels.js';
import { ENSEMBLE_LABELS, SONGS } from '../core/melodies.js';
import { WebAudioMusicEngine } from './audio-web.js';

const STORAGE_KEY = 'arrowchime_mobile_save_v1';

const SHAPE_ICONS = {
  heart: '♥', diamond: '♦', star: '★', cat: '🐱', crown: '♛',
  butterfly: '🦋', lightning: '⚡', rocket: '🚀', hourglass: '⏳',
  infinity: '∞', clover: '🍀', master_heart: '💖', shield: '🛡',
  tree: '🎄', trophy: '🏆', bear: '🐻',
};

const BANNER_GRADIENTS = {
  classic: ['#619AF4', '#4F88E8'],
  clear_all: ['#3B82F6', '#2563EB'],
  twist: ['#7C5CFA', '#6243E5'],
  daily: ['#0EA5E9', '#0284C7'],
  rush: ['#F59E0B', '#D97706'],
};

function vibrate(pattern) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {}
}

class MobileApp {
  constructor() {
    this.audio = new WebAudioMusicEngine();
    this.toastTimer = null;
    this.lastFrameTs = performance.now();
    this.pointer = {
      down: false,
      dragging: false,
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

    this.audio.setMuted(Boolean(this.engine.save.muted));
    document.body.setAttribute('data-theme', this.engine.save.theme || 'classic');

    this.attachAndResizeCanvas();
    this.bindEvents();
    this.registerServiceWorker();

    // 支持链接参数直达同题关卡（如 ?mode=classic&level=328）
    const params = new URLSearchParams(window.location.search);
    const initMode = ['classic', 'clear_all', 'twist', 'daily', 'rush'].includes(params.get('mode'))
      ? params.get('mode')
      : 'classic';
    const initLvl = Math.max(0, (parseInt(params.get('level') || '1', 10) || 1) - 1);

    this.engine.startLevel(initMode, initLvl);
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
      musicTitle: $('musicTitle'),
      musicTier: $('musicTier'),
      subBanner: $('subBanner'),
      toastMsg: $('toastMsg'),
      progressFooter: $('progressFooter'),

      btnHint: $('btnHint'),
      btnSightlines: $('btnSightlines'),
      btnReverse: $('btnReverse'),
      reverseCount: $('reverseCount'),
      btnZoom: $('btnZoom'),
      zoomLabel: $('zoomLabel'),
      btnRestart: $('btnRestart'),
      btnMusic: $('btnMusic'),
      btnLevels: $('btnLevels'),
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
      victoryModal: $('victoryModal'),
      victoryStars: $('victoryStars'),
      victoryTitle: $('victoryTitle'),
      victorySub: $('victorySub'),
      statMoves: $('statMoves'),
      statPar: $('statPar'),
      statTime: $('statTime'),
      statCombo: $('statCombo'),
      btnVictoryNext: $('btnVictoryNext'),
      btnKeepClearing: $('btnKeepClearing'),
      btnVictoryReplay: $('btnVictoryReplay'),

      gameOverModal: $('gameOverModal'),
      gameOverEmoji: $('gameOverEmoji'),
      gameOverTitle: $('gameOverTitle'),
      gameOverSub: $('gameOverSub'),
      btnRevive: $('btnRevive'),
      btnRetry: $('btnRetry'),

      levelsModal: $('levelsModal'),
      levelsModalTitle: $('levelsModalTitle'),
      jumpLevelInput: $('jumpLevelInput'),
      btnJumpLevel: $('btnJumpLevel'),
      realmTabs: $('realmTabs'),
      tierTabs: $('tierTabs'),
      tierSummary: $('tierSummary'),
      levelsGrid: $('levelsGrid'),
      helpModal: $('helpModal'),
    };
  }

  attachAndResizeCanvas() {
    const rect = this.dom.canvasWrap.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width));
    const cssH = Math.max(240, Math.floor(rect.height));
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
    this.dom.victoryModal.classList.add('hidden');
    this.dom.gameOverModal.classList.add('hidden');
    this.dom.levelsModal.classList.add('hidden');
    this.dom.helpModal.classList.add('hidden');
    this.dom.musicModal.classList.add('hidden');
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

    // 模式胶囊
    this.dom.modePills.querySelectorAll('.mode-pill').forEach((p) => {
      p.classList.toggle('active', p.dataset.mode === snap.mode);
    });

    // 顶部横幅
    this.dom.bannerTitle.textContent = snap.modeInfo.banner;
    const [c1, c2] = BANNER_GRADIENTS[snap.mode] || BANNER_GRADIENTS.classic;
    this.dom.cardBanner.style.background = `linear-gradient(180deg, ${c1} 0%, ${c2} 100%)`;

    if (snap.mode === 'daily') {
      this.dom.levelMeta.textContent = `📅 ${snap.spec.name} · 难度 ${snap.spec.difficulty.toFixed(1)}`;
    } else if (snap.mode === 'rush') {
      this.dom.levelMeta.textContent = `⚡ ${snap.spec.name} · 积分 ${snap.rushScore}`;
    } else {
      const numLabel = snap.spec.num <= CAMPAIGN_LEVEL_COUNT ? `第 ${snap.spec.num} 关` : `无尽第 ${snap.spec.num} 关`;
      this.dom.levelMeta.textContent = `${numLabel} · ${snap.spec.name} · 难度 ${snap.spec.difficulty.toFixed(1)}`;
    }

    if (snap.mode === 'clear_all' || snap.bonusClearing) {
      this.dom.statsMeta.textContent = `剩余 ${snap.remainingArrows}/${snap.totalArrows} · 步数 ${snap.moves}`;
    } else {
      this.dom.statsMeta.textContent = `步数 ${snap.moves} · 最优 ${snap.parMoves}`;
    }

    // 红心
    this.dom.hearts.forEach((el, idx) => el.classList.toggle('lost', idx >= snap.lives));

    // 倒计时与连击
    this.dom.rushTimer.classList.toggle('hidden', snap.mode !== 'rush');
    if (snap.mode === 'rush') {
      this.dom.rushTimer.textContent = `${Math.max(0, snap.rushTimeLeft).toFixed(1)}秒`;
      this.dom.rushTimer.classList.toggle('urgent', snap.rushTimeLeft <= 12);
    }
    this.dom.comboPill.classList.toggle('hidden', snap.combo < 3);
    if (snap.combo >= 3) this.dom.comboPill.textContent = `连击 ×${snap.combo}`;

    // 🎵 实时音律条
    this.dom.musicTitle.textContent = snap.songName;
    this.dom.musicTier.textContent = ENSEMBLE_LABELS[snap.musicTier] || '清音独奏';
    this.dom.musicChip.classList.remove('tier-0', 'tier-1', 'tier-2', 'tier-3');
    this.dom.musicChip.classList.add(`tier-${snap.musicTier}`);

    // 底部浮层提示
    if (snap.toolMode === 'reverse') {
      this.dom.subBanner.textContent = '🔄 反转模式：点击棋盘上任意一支箭头，翻转其首尾方向！';
      this.dom.subBanner.classList.remove('hidden');
      this.dom.subBanner.classList.add('reverse-active');
    } else if (snap.spec && snap.spec.desc) {
      this.dom.subBanner.textContent = snap.spec.desc;
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else if (snap.bonusClearing) {
      this.dom.subBanner.textContent = '✨ 蓝箭已脱困！高速连点继续演奏并清空全部箭头！';
      this.dom.subBanner.classList.remove('hidden', 'reverse-active');
    } else {
      this.dom.subBanner.classList.add('hidden');
    }

    // 道具栏
    this.dom.btnSightlines.classList.toggle('active', snap.showSightlines);
    this.dom.btnReverse.classList.toggle('reverse-on', snap.toolMode === 'reverse');
    this.dom.reverseCount.textContent = String(snap.reverseCharges);
    this.dom.btnReverse.disabled = snap.reverseCharges <= 0 && snap.toolMode !== 'reverse';
    this.dom.zoomLabel.textContent = `${snap.zoomPercent}%`;

    // 底栏
    this.dom.progressFooter.textContent = `剩余 ${snap.remainingArrows} 箭 · 编号 ${snap.fingerprint} · 已过 ${snap.clearedCount} 关`;
    const hasCampaign = getCampaignLength(snap.mode) > 0;
    this.dom.btnPrevLevel.classList.toggle('hidden', !hasCampaign);
    this.dom.btnPrevLevel.disabled = snap.levelIdx <= 0;
    this.dom.btnNextLevelQuick.textContent = hasCampaign ? '下一关 ›' : snap.mode === 'rush' ? '重冲' : '刷新';
  }

  openVictoryModal(data) {
    this.dom.victoryTitle.textContent = data.isAllCleared ? '全图完美清空！' : '蓝箭成功逃脱！';
    this.dom.victorySub.textContent = data.isAllCleared
      ? `伴随《${data.songName}》抽离全部 ${data.totalArrows} 支箭头！`
      : data.moves <= data.parMoves
        ? `完美最优解！演奏曲目《${data.songName}》`
        : `${data.spec.name} 通关成功，曲目《${data.songName}》！`;

    this.dom.statMoves.textContent = String(data.moves);
    this.dom.statPar.textContent = String(data.parMoves);
    this.dom.statTime.textContent = `${data.elapsedSec.toFixed(1)}秒`;
    this.dom.statCombo.textContent = `×${data.maxCombo}`;

    const stars = this.dom.victoryStars.querySelectorAll('.star');
    stars.forEach((el, i) => {
      el.classList.remove('lit');
      if (i < data.stars) setTimeout(() => el.classList.add('lit'), 120 + i * 130);
    });

    const canKeep = !data.isAllCleared && data.remaining > 0;
    this.dom.btnKeepClearing.classList.toggle('hidden', !canKeep);
    if (canKeep) this.dom.btnKeepClearing.textContent = `继续连点清空剩余 ${data.remaining} 支箭头 🎵`;
    this.dom.btnVictoryNext.textContent = data.nextLabel;
    this.dom.victoryModal.classList.remove('hidden');
  }

  openGameOverModal(data) {
    const isTimeout = data.cause === 'timeout';
    this.dom.gameOverEmoji.textContent = isTimeout ? '⏰' : '💔';
    this.dom.gameOverTitle.textContent = isTimeout ? `限时结束 · 连闯 ${data.rushStage} 关！` : '红心耗尽';
    this.dom.gameOverSub.textContent = isTimeout
      ? `本局总分 ${data.rushScore}（历史最高连闯 ${data.bestRush} 关），再来冲刺！`
      : '提示：先观察箭头正前方直线上是否无阻挡，也可开启「射线」或「提示」辅助！';
    this.dom.btnRevive.classList.toggle('hidden', !data.canRevive);
    this.dom.gameOverModal.classList.remove('hidden');
  }

  openMusicModal() {
    const curMode = this.engine.melody.mode;
    this.dom.songList.innerHTML = '';

    // 自动随关轮换选项
    const autoRow = document.createElement('div');
    autoRow.className = 'song-item' + (curMode === 'auto' ? ' active' : '');
    autoRow.innerHTML = `
      <div class="song-meta">
        <span class="song-name">✨ 自动随关换曲（推荐）</span>
        <span class="song-origin">每换一关自动轮换 6 首零版权名曲与即兴乐章</span>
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
          <span class="song-origin">${song.origin}</span>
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
  }

  getDiffClass(d) {
    if (d >= 8.0) return 'master';
    if (d >= 6.0) return 'expert';
    if (d >= 4.0) return 'hard';
    if (d >= 2.2) return 'mid';
    return '';
  }

  openLevelsModal(forcedChapterIdx = null) {
    const mode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
    const activeChapter =
      forcedChapterIdx != null
        ? Math.max(0, forcedChapterIdx)
        : this.engine.mode === mode
          ? Math.floor(this.engine.levelIdx / 10)
          : 0;
    const activeRealmIdx = Math.min(REALMS.length - 1, Math.floor(activeChapter / 10));

    this.dom.levelsModalTitle.textContent = `${MODE_INFO[mode].title} · 1000关+无尽`;
    this.dom.jumpLevelInput.value = String(this.engine.mode === mode ? this.engine.levelIdx + 1 : 1);

    this.dom.realmTabs.innerHTML = '';
    REALMS.forEach((r) => {
      const btn = document.createElement('button');
      btn.className = 'realm-tab' + (r.id === activeRealmIdx ? ' active' : '');
      btn.innerHTML = `<strong>${r.short}</strong><span>${r.range}</span>`;
      btn.addEventListener('click', () => this.openLevelsModal(r.id * 10));
      this.dom.realmTabs.appendChild(btn);
    });

    this.dom.tierTabs.innerHTML = '';
    const realmStartChap = Math.floor(activeChapter / 10) * 10;
    for (let offset = 0; offset < 10; offset++) {
      const cIdx = realmStartChap + offset;
      const sNum = cIdx * 10 + 1;
      const tab = document.createElement('button');
      tab.className = 'tier-tab' + (cIdx === activeChapter ? ' active' : '');
      tab.textContent = `${sNum}-${sNum + 9}`;
      tab.addEventListener('click', () => this.openLevelsModal(cIdx));
      this.dom.tierTabs.appendChild(tab);
    }

    const startIdx = activeChapter * 10;
    const specs = [];
    let earnedStars = 0;
    for (let i = 0; i < 10; i++) {
      const sp = getLevelSpec(mode, startIdx + i);
      specs.push(sp);
      const rec = this.engine.save.completed[`${mode}:${sp.id}`];
      if (rec) earnedStars += rec.stars;
    }

    const chapInfo = getChapterSummary(mode, activeChapter);
    this.dom.tierSummary.innerHTML = `
      <span>第 ${chapInfo.chapter} 阶（${chapInfo.range}关）· ${chapInfo.summary}</span>
      <span class="ts-stars">★ ${earnedStars}/30</span>
    `;

    this.dom.levelsGrid.innerHTML = '';
    specs.forEach((lvl, offset) => {
      const idx = startIdx + offset;
      const rec = this.engine.save.completed[`${mode}:${lvl.id}`];
      const stars = rec ? rec.stars : 0;
      const btn = document.createElement('button');
      btn.className = 'level-card' + (this.engine.mode === mode && this.engine.levelIdx === idx ? ' current' : '');
      const starHtml = [0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('');
      btn.innerHTML = `
        <span class="lc-ico">${SHAPE_ICONS[lvl.shapeId] || '➔'}</span>
        <span class="lc-name">第${lvl.num}关 · ${lvl.name}</span>
        <span class="lc-diff ${this.getDiffClass(lvl.difficulty)}">难度 ${lvl.difficulty.toFixed(1)}</span>
        <span class="lc-tag">${lvl.tag}</span>
        <span class="lc-stars">${starHtml}</span>
      `;
      btn.addEventListener('click', () => {
        this.hideAllModals();
        this.engine.startLevel(mode, idx);
      });
      this.dom.levelsGrid.appendChild(btn);
    });

    this.dom.levelsModal.classList.remove('hidden');
  }

  shareCurrentLevel() {
    const snap = this.engine.getHudSnapshot();
    const url = new URL(window.location.href);
    url.searchParams.set('mode', snap.mode);
    url.searchParams.set('level', String(snap.spec.num));
    const shareText = `我在《箭弦清音》挑战【${snap.modeInfo.title} · 第${snap.spec.num}关（难度${snap.spec.difficulty.toFixed(1)}，编号${snap.fingerprint}）】，连点箭头就能奏响《${snap.songShortName}》，来同题PK！ ${url.toString()}`;

    if (navigator.share) {
      navigator.share({ title: '箭弦清音 · 同题挑战', text: shareText, url: url.toString() }).catch(() => {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(shareText)
        .then(() => this.showToast(`📤 已复制第 ${snap.spec.num} 关同题链接（编号 ${snap.fingerprint}）！`))
        .catch(() => this.showToast(`编号 ${snap.fingerprint} · 第 ${snap.spec.num} 关`));
    } else {
      this.showToast(`本关编号 ${snap.fingerprint} · 第 ${snap.spec.num} 关`);
    }
  }

  loop(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastFrameTs) / 1000));
    this.lastFrameTs = ts;
    this.engine.step(dt, ts / 1000);
    if (this.engine.mode === 'rush' && this.engine.state.status === 'playing') {
      this.dom.rushTimer.textContent = `${Math.max(0, this.engine.rushTimeLeft).toFixed(1)}秒`;
      this.dom.rushTimer.classList.toggle('urgent', this.engine.rushTimeLeft <= 12);
    }
    requestAnimationFrame((nextTs) => this.loop(nextTs));
  }

  bindEvents() {
    window.addEventListener('resize', () => this.attachAndResizeCanvas());

    this.dom.modePills.addEventListener('click', (e) => {
      const btn = e.target.closest('.mode-pill');
      if (!btn) return;
      this.hideAllModals();
      this.engine.startLevel(btn.dataset.mode, 0);
    });

    this.dom.btnMusic.addEventListener('click', () => this.openMusicModal());
    this.dom.musicChip.addEventListener('click', () => this.openMusicModal());
    this.dom.btnLevels.addEventListener('click', () => this.openLevelsModal());
    this.dom.btnTheme.addEventListener('click', () => this.engine.cycleTheme());
    this.dom.btnMute.addEventListener('click', () => this.engine.toggleMute());
    this.dom.btnHelp.addEventListener('click', () => this.dom.helpModal.classList.remove('hidden'));
    this.dom.btnShare.addEventListener('click', () => this.shareCurrentLevel());

    // 选关直达
    const handleJump = () => {
      const val = parseInt(this.dom.jumpLevelInput.value, 10);
      if (!Number.isFinite(val) || val < 1) {
        this.showToast('请输入大于等于 1 的有效关号！');
        return;
      }
      const targetMode = this.engine.mode === 'daily' || this.engine.mode === 'rush' ? 'classic' : this.engine.mode;
      this.hideAllModals();
      this.engine.startLevel(targetMode, Math.min(9999, val) - 1);
    };
    this.dom.btnJumpLevel.addEventListener('click', handleJump);
    this.dom.jumpLevelInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handleJump();
    });

    // 工具栏
    this.dom.btnHint.addEventListener('click', () => this.engine.triggerHint());
    this.dom.btnSightlines.addEventListener('click', () => this.engine.toggleSightlines());
    this.dom.btnReverse.addEventListener('click', () => this.engine.toggleReverseMode());
    this.dom.btnZoom.addEventListener('click', () => this.engine.cycleZoom());
    this.dom.btnRestart.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.startLevel(this.engine.mode, this.engine.mode === 'rush' ? 0 : this.engine.levelIdx);
    });

    // 底栏上下关
    this.dom.btnPrevLevel.addEventListener('click', () => {
      if (this.engine.levelIdx > 0) this.engine.startLevel(this.engine.mode, this.engine.levelIdx - 1);
    });
    this.dom.btnNextLevelQuick.addEventListener('click', () => {
      if (getCampaignLength(this.engine.mode) > 0) {
        this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
      } else {
        this.engine.startLevel(this.engine.mode, 0);
      }
    });

    // 弹窗按钮
    this.dom.btnVictoryNext.addEventListener('click', () => {
      this.hideAllModals();
      if (this.engine.mode === 'daily') this.engine.startLevel('twist', 0);
      else this.engine.startLevel(this.engine.mode, this.engine.levelIdx + 1);
    });
    this.dom.btnKeepClearing.addEventListener('click', () => {
      this.dom.victoryModal.classList.add('hidden');
      this.engine.continueBonusClearing();
    });
    this.dom.btnVictoryReplay.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.startLevel(this.engine.mode, this.engine.levelIdx);
    });
    this.dom.btnRevive.addEventListener('click', () => {
      this.dom.gameOverModal.classList.add('hidden');
      this.engine.revive();
    });
    this.dom.btnRetry.addEventListener('click', () => {
      this.hideAllModals();
      this.engine.startLevel(this.engine.mode, this.engine.mode === 'rush' ? 0 : this.engine.levelIdx);
    });

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.close);
        if (el) el.classList.add('hidden');
      });
    });
    [this.dom.levelsModal, this.dom.helpModal, this.dom.musicModal].forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) bg.classList.add('hidden');
      });
    });

    // 触控与鼠标交互（点击 + 缩放后拖拽 + 双指捏合缩放）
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
        return;
      }

      this.pointer.down = true;
      this.pointer.dragging = false;
      this.pointer.startX = e.clientX;
      this.pointer.startY = e.clientY;
      this.pointer.panStartX = this.engine.renderer.panX;
      this.pointer.panStartY = this.engine.renderer.panY;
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
        if (Math.hypot(dx, dy) > 8 && (this.engine.renderer.zoom > 1.02 || e.buttons === 2 || e.buttons === 4)) {
          this.pointer.dragging = true;
          this.engine.setPan(this.pointer.panStartX + dx, this.pointer.panStartY + dy);
          return;
        }
      }
      const rect = canvas.getBoundingClientRect();
      const over = this.engine.hoverAtLocal(e.clientX - rect.left, e.clientY - rect.top);
      canvas.style.cursor = over ? 'pointer' : this.engine.renderer.zoom > 1.02 ? 'grab' : 'default';
    });

    const onUp = (e) => {
      const wasDrag = this.pointer.dragging;
      this.pointer.touches.delete(e.pointerId);
      if (this.pointer.touches.size === 0) {
        this.pointer.down = false;
        this.pointer.dragging = false;
      }
      if (!wasDrag && e.type === 'pointerup') {
        const rect = canvas.getBoundingClientRect();
        this.engine.tapAtLocal(e.clientX - rect.left, e.clientY - rect.top);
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
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'h') this.engine.triggerHint();
      else if (k === 'v') this.engine.toggleSightlines();
      else if (k === 'f') this.engine.toggleReverseMode();
      else if (k === 'r') this.dom.btnRestart.click();
      else if (k === 'z') this.engine.cycleZoom();
      else if (k === 'm') this.engine.toggleMute();
      else if (k === 'l') this.openLevelsModal();
      else if (k === 'escape') {
        if (this.engine.state.toolMode === 'reverse') this.engine.toggleReverseMode();
        else this.hideAllModals();
      }
    });
  }
}

window.__arrowChime = new MobileApp();
