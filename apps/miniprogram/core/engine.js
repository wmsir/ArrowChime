/**
 * 《箭弦清音 · ArrowChime》平台无关共享核心引擎
 * 零 DOM / 零 wx API 依赖，手游版 (Mobile Web / PWA / Capacitor) 与微信小程序版 100% 共用！
 */

import { BoardRenderer, sampleArrowTrack, THEMES } from './canvas-renderer.js';
import {
  buildLevel,
  CAMPAIGN_LEVEL_COUNT,
  getChapterSummary,
  getLevelSpec,
  getTodayKey,
  MODE_INFO,
} from './levels.js';
import { MelodyDirector } from './melodies.js';
import {
  buildOccupancyGrid,
  checkArrowEscape,
  getDirection,
  getHead,
  getOptimalHint,
  isSelfBlocking,
} from './solver.js';

export const THEME_ORDER = ['classic', 'paper', 'blueprint'];
export const ZOOM_STEPS = [1, 1.35, 1.75];

const DEFAULT_SAVE = {
  completed: {},
  theme: 'classic',
  bestRush: 0,
  songMode: 'auto',
  muted: false,
};

export class ArrowChimeEngine {
  /**
   * @param {Object} adapters
   * @param {Object} adapters.audio   - 平台音频驱动（playMelodyNote, playBlocked, playIceCrack, playKeyUnlock, playBombTick, playBombExplode, playReverse, playHint, playVictory, playGameOver）
   * @param {Object} adapters.storage - { load(): obj|null, save(obj): void }
   * @param {Object} adapters.haptic  - { light(), medium(), heavy(), success() }
   * @param {Object} adapters.ui      - { onHud(snapshot), onToast(msg, ms), onVictory(data), onGameOver(data), onHeartBreak(idx) }
   */
  constructor(adapters = {}) {
    this.audio = adapters.audio || {};
    this.storage = adapters.storage || { load: () => null, save: () => {} };
    this.haptic = adapters.haptic || {};
    this.ui = adapters.ui || {};

    this.renderer = new BoardRenderer(null, null);
    this.melody = new MelodyDirector();

    this.save = { ...DEFAULT_SAVE, ...(this.storage.load() || {}) };
    this.save.completed = this.save.completed || {};
    this.themeIdx = Math.max(0, THEME_ORDER.indexOf(this.save.theme || 'classic'));
    this.renderer.setTheme(THEME_ORDER[this.themeIdx]);
    this.melody.setSongMode(this.save.songMode || 'auto');

    this.mode = 'classic';
    this.levelIdx = 0;
    this.rushStage = 0;
    this.rushTimeLeft = 60;
    this.rushScore = 0;
    this.reviveUsed = false;
    this.sessionId = 0;
    this.nowSec = 0;

    this.state = {
      width: 19,
      height: 17,
      maskGrid: null,
      arrows: [],
      fingerprint: '687859',
      effects: [],
      status: 'playing',
      bonusClearing: false,
      lives: 3,
      maxLives: 3,
      moves: 0,
      parMoves: 5,
      combo: 0,
      maxCombo: 0,
      lastEscapeTime: -99,
      elapsedSec: 0,
      hoveredId: null,
      hintArrowId: null,
      showSightlines: false,
      toolMode: 'normal',
      reverseCharges: 2,
      spec: null,
      shape: null,
      musicTier: 0,
      musicPulse: 0,
      lastMusicEvent: null,
    };

    this._pendingTimers = [];
  }

  attachCanvas(canvas, ctx, cssW, cssH, dpr) {
    this.renderer.attachCanvas(canvas, ctx);
    this.renderer.setViewport(cssW, cssH, dpr, this.state.width, this.state.height);
  }

  resize(cssW, cssH, dpr) {
    this.renderer.setViewport(cssW, cssH, dpr, this.state.width, this.state.height);
  }

  persistSave() {
    try {
      this.storage.save(this.save);
    } catch {}
  }

  _schedule(fn, ms) {
    const sid = this.sessionId;
    const id = setTimeout(() => {
      if (sid === this.sessionId) fn();
    }, ms);
    this._pendingTimers.push(id);
  }

  _clearTimers() {
    while (this._pendingTimers.length > 0) {
      clearTimeout(this._pendingTimers.pop());
    }
  }

  startLevel(mode, idxOrSpec = 0, options = {}) {
    this.sessionId++;
    this._clearTimers();
    this.mode = mode;

    if (mode === 'rush' && !options.continueRush) {
      this.rushStage = 0;
      this.rushTimeLeft = 60.0;
      this.rushScore = 0;
    }
    if (mode === 'classic' || mode === 'clear_all' || mode === 'twist') {
      this.levelIdx = Math.max(0, idxOrSpec | 0);
    }

    const arg =
      mode === 'daily'
        ? getTodayKey()
        : mode === 'rush'
          ? this.rushStage
          : this.levelIdx;

    const built = buildLevel(mode, arg);
    this.reviveUsed = false;
    this.melody.onLevelStart(built.spec.num);

    const runtimeArrows = built.arrows.map((a) => ({
      ...a,
      state: 'idle',
      slideOffset: 0,
      exitSpeed: 0,
      exitTarget: 0,
      exitProgress: 0,
      bounceAge: 0,
      bounceDur: 0.28,
      bouncePeak: 0.24,
      bounceHitTriggered: false,
      bounceMeta: null,
      flashTimer: 0,
      flashColor: null,
    }));

    this.state = {
      width: built.width,
      height: built.height,
      maskGrid: built.maskGrid,
      arrows: runtimeArrows,
      fingerprint: built.fingerprint || '000000',
      effects: [],
      status: 'playing',
      bonusClearing: false,
      lives: 3,
      maxLives: 3,
      moves: 0,
      parMoves: built.parMoves,
      combo: 0,
      maxCombo: 0,
      lastEscapeTime: -99,
      elapsedSec: 0,
      hoveredId: null,
      hintArrowId: null,
      showSightlines: this.state.showSightlines,
      toolMode: 'normal',
      reverseCharges: built.spec.reverseCharges != null ? built.spec.reverseCharges : (mode === 'rush' ? 1 : 2),
      spec: built.spec,
      shape: built.shape,
      musicTier: 0,
      musicPulse: 0,
      lastMusicEvent: null,
    };

    this.renderer.resetCamera(built.width, built.height);
    this.emitHud();

    // 阶梯晋升/关主提示
    if (mode === 'classic' || mode === 'clear_all' || mode === 'twist') {
      const n = built.spec.num;
      if (n > 1 && n % 100 === 1) {
        this.ui.onToast?.(`🏆 晋升新境界【${built.spec.realm.badge}${built.spec.realm.name}】！难度 ${built.spec.difficulty.toFixed(1)}`, 3200);
      } else if (n > 1 && n % 10 === 1) {
        const chap = getChapterSummary(mode, built.spec.chapter - 1);
        this.ui.onToast?.(`🔥 踏入第 ${built.spec.chapter} 阶（${chap.range}关）！${chap.summary}`, 2800);
      } else if (n % 10 === 0) {
        this.ui.onToast?.(`👑 第 ${n} 关 · 十关大关主试炼（难度 ${built.spec.difficulty.toFixed(1)}）！`, 2500);
      }
    }
  }

  getActiveArrows() {
    return this.state.arrows.filter((a) => a.state === 'idle' || a.state === 'bouncing');
  }

  getHudSnapshot() {
    const s = this.state;
    const song = this.melody.getCurrentSong();
    const remaining = this.getActiveArrows().length;
    const clearedCount = Object.keys(this.save.completed).filter((k) => !k.startsWith('daily-')).length;

    return {
      mode: this.mode,
      modeInfo: MODE_INFO[this.mode],
      levelIdx: this.levelIdx,
      spec: s.spec,
      shape: s.shape,
      totalArrows: s.arrows.length,
      remainingArrows: remaining,
      fingerprint: s.fingerprint,
      lives: s.lives,
      moves: s.moves,
      parMoves: s.parMoves,
      combo: s.combo,
      maxCombo: s.maxCombo,
      bonusClearing: s.bonusClearing,
      showSightlines: s.showSightlines,
      toolMode: s.toolMode,
      reverseCharges: s.reverseCharges,
      zoomPercent: Math.round(this.renderer.zoom * 100),
      rushTimeLeft: this.rushTimeLeft,
      rushScore: this.rushScore,
      rushStage: this.rushStage,
      clearedCount,
      themeId: THEME_ORDER[this.themeIdx],
      themeName: THEMES[THEME_ORDER[this.themeIdx]].name,
      muted: Boolean(this.save.muted),
      // 音乐状态
      songMode: this.melody.mode,
      songId: song.id,
      songName: song.name,
      songShortName: song.shortName,
      songOrigin: song.origin,
      musicTier: s.musicTier,
      musicPulse: s.musicPulse,
      tapsPerSec: this.melody.tapsPerSec,
      lastMusicEvent: s.lastMusicEvent,
    };
  }

  emitHud() {
    this.ui.onHud?.(this.getHudSnapshot());
  }

  /** 点击棋盘局部坐标 (localX, localY) */
  tapAtLocal(localX, localY) {
    if (this.state.status !== 'playing') return;
    const hit = this.renderer.hitTestLocal(localX, localY, this.state.arrows);
    if (hit) this.handleArrowTap(hit);
  }

  hoverAtLocal(localX, localY) {
    if (this.state.status !== 'playing') {
      this.state.hoveredId = null;
      return false;
    }
    const hit = this.renderer.hitTestLocal(localX, localY, this.state.arrows);
    this.state.hoveredId = hit ? hit.id : null;
    return Boolean(hit);
  }

  handleArrowTap(arrow) {
    if (!arrow || this.state.status !== 'playing' || arrow.state !== 'idle') return;
    this.state.hintArrowId = null;

    if (this.state.toolMode === 'reverse') {
      this.applyReverseTool(arrow);
      return;
    }

    const active = this.getActiveArrows();
    const activeMap = new Map(active.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(active, this.state.width, this.state.height);
    const check = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height);

    if (check.ok) {
      this.launchArrowEscape(arrow, activeMap);
    } else if (check.reason === 'ice') {
      arrow.flashTimer = 0.25;
      arrow.flashColor = '#38BDF8';
      this.audio.playIceCrack?.(false);
      this.haptic.light?.();
      const mid = arrow.cells[Math.floor(arrow.cells.length / 2)];
      this.spawnFloatText(mid[0], mid[1], `❄️ 还需 ${arrow.iceCount} 步破冰`, '#0284C7');
      this.ui.onToast?.(`❄️ 冰封箭：再放飞 ${arrow.iceCount} 支箭头即可自动解冻`);
    } else if (check.reason === 'locked') {
      arrow.flashTimer = 0.28;
      arrow.flashColor = '#F59E0B';
      const keyArrow = activeMap.get(arrow.pairId);
      if (keyArrow) {
        keyArrow.flashTimer = 0.45;
        keyArrow.flashColor = '#F59E0B';
      }
      this.audio.playBlocked?.();
      this.haptic.light?.();
      const mid = arrow.cells[Math.floor(arrow.cells.length / 2)];
      this.spawnFloatText(mid[0], mid[1], '🔒 先放飞金钥箭!', '#D97706');
      this.ui.onToast?.('🔑 请先放飞对应的金色钥匙箭来解锁！');
    } else if (check.reason === 'twin_blocked') {
      const partner = activeMap.get(check.twinId);
      this.triggerBlockedBounce(partner || arrow, check, Boolean(partner));
      this.ui.onToast?.('🔗 双子箭必须两条路径同时畅通才能起飞！');
    } else {
      this.triggerBlockedBounce(arrow, check, false);
    }
  }

  applyReverseTool(arrow) {
    if (this.state.reverseCharges <= 0) return;
    const reversedCells = arrow.cells.slice().reverse();
    if (isSelfBlocking({ ...arrow, cells: reversedCells }, this.state.width, this.state.height)) {
      arrow.flashTimer = 0.3;
      arrow.flashColor = '#EF4444';
      this.audio.playBlocked?.();
      this.haptic.medium?.();
      this.ui.onToast?.('⚠️ 该箭头反转后会撞到自身，请换一支！');
      return;
    }

    arrow.cells = reversedCells;
    this.state.reverseCharges--;
    this.state.toolMode = 'normal';
    this.audio.playReverse?.();
    this.haptic.medium?.();

    const [hx, hy] = getHead(arrow);
    this.spawnRing(hx, hy, '#8B5CF6', 1.1);
    this.spawnSparks(hx, hy, '#A78BFA', 10);
    this.spawnFloatText(hx, hy, '🔄 已反转!', '#7C3AED');

    const active = this.getActiveArrows();
    const activeMap = new Map(active.map((a) => [a.id, a]));
    const occ = buildOccupancyGrid(active, this.state.width, this.state.height);
    const nowFree = checkArrowEscape(arrow, activeMap, occ, this.state.width, this.state.height).ok;
    this.ui.onToast?.(nowFree ? '🔄 反转成功！这条路径现在畅通无阻！' : '🔄 箭头方向已成功反转！');
    this.emitHud();
  }

  launchArrowEscape(arrow, activeMap) {
    const s = this.state;
    const now = this.nowSec;

    if (now - s.lastEscapeTime <= 2.4) s.combo++;
    else s.combo = 1;
    s.lastEscapeTime = now;
    if (s.combo > s.maxCombo) s.maxCombo = s.combo;
    s.moves++;

    const launching = [arrow];
    if (arrow.kind === 'twin' && arrow.pairId != null && activeMap.has(arrow.pairId)) {
      const partner = activeMap.get(arrow.pairId);
      if (partner.state === 'idle') launching.push(partner);
    }

    let freedBlue = false;
    for (const a of launching) {
      if (a.kind === 'blue') freedBlue = true;
    }

    // 🎵 触发速度响应零版权旋律事件！
    const prevTier = s.musicTier;
    const musicEvt = this.melody.nextEvent(now, s.combo, freedBlue);
    s.musicTier = musicEvt.tier;
    s.musicPulse = 1.0;
    s.lastMusicEvent = musicEvt;
    this.audio.playMelodyNote?.(musicEvt, freedBlue);
    this.haptic.light?.();

    if (musicEvt.tier === 2 && prevTier < 2) {
      this.ui.onToast?.(`🎵 疾速连击触发【华彩和声】正在演奏《${musicEvt.shortName}》！`, 1800);
    } else if (musicEvt.tier === 3 && prevTier < 3) {
      this.ui.onToast?.(`✨ 进入【音律狂想】！指尖箭阵合奏《${musicEvt.shortName}》！`, 2000);
    }

    for (const a of launching) {
      a.state = 'exiting';
      a.slideOffset = 0;
      const distOut = Math.max(s.width, s.height) + a.cells.length + 5;
      a.exitTarget = distOut;
      a.exitSpeed = Math.max(24, distOut * 1.65);
      a.exitProgress = 0;

      const [hx, hy] = getHead(a);
      const sparkColor =
        a.kind === 'blue'
          ? '#3B82F6'
          : a.kind === 'key'
            ? '#F59E0B'
            : a.kind === 'twin'
              ? '#8B5CF6'
              : musicEvt.tier >= 2
                ? musicEvt.noteColor
                : '#64748B';
      this.spawnSparks(hx, hy, sparkColor, a.kind === 'blue' ? 18 : musicEvt.tier >= 2 ? 9 : 6);

      // 飘出彩色音符粒子！
      if (musicEvt.tier >= 1 || a.kind === 'blue') {
        this.spawnMusicNote(hx, hy, musicEvt);
      }
      if (musicEvt.isPhrasePeak && musicEvt.tier >= 2) {
        this.spawnRing(hx, hy, musicEvt.noteColor, 1.6);
      }
      if (a.kind === 'blue') {
        this.spawnRing(hx, hy, '#2D85F5', 1.8);
      }

      if (a.kind === 'key' && a.pairId != null && activeMap.has(a.pairId)) {
        const lockArrow = activeMap.get(a.pairId);
        lockArrow.keyUnlocked = true;
        lockArrow.flashTimer = 0.45;
        lockArrow.flashColor = '#F59E0B';
        const kMid = a.cells[Math.floor(a.cells.length / 2)];
        const lMid = lockArrow.cells[Math.floor(lockArrow.cells.length / 2)];
        this.state.effects.push({
          type: 'orb',
          sx: kMid[0],
          sy: kMid[1],
          ex: lMid[0],
          ey: lMid[1],
          color: '#F59E0B',
          age: 0,
          life: 0.36,
        });
        this.spawnRing(lMid[0], lMid[1], '#F59E0B', 1.2);
        this.spawnFloatText(lMid[0], lMid[1], '🔓 已解锁!', '#D97706');
        this.audio.playKeyUnlock?.();
      }
    }

    // 更新冰封与炸弹
    const remainingActive = this.getActiveArrows();
    let anyIceMelted = false;
    let anyIceCracked = false;
    let lowestBomb = Infinity;

    for (const rem of remainingActive) {
      if (rem.kind === 'ice' && (rem.iceCount || 0) > 0) {
        rem.iceCount = Math.max(0, rem.iceCount - 1);
        const mid = rem.cells[Math.floor(rem.cells.length / 2)];
        this.spawnSparks(mid[0], mid[1], '#38BDF8', rem.iceCount === 0 ? 12 : 4);
        if (rem.iceCount === 0) {
          anyIceMelted = true;
          this.spawnRing(mid[0], mid[1], '#0EA5E9', 1.1);
          this.spawnFloatText(mid[0], mid[1], '❄️ 破冰!', '#0284C7');
        } else {
          anyIceCracked = true;
        }
      }
      if (rem.kind === 'bomb' && !freedBlue) {
        rem.bombFuse -= 1;
        if (rem.bombFuse < lowestBomb) lowestBomb = rem.bombFuse;
        if (rem.bombFuse <= 0) this.triggerBombDetonation(rem);
      }
    }

    if (anyIceMelted) this.audio.playIceCrack?.(true);
    else if (anyIceCracked) this.audio.playIceCrack?.(false);
    if (lowestBomb > 0 && lowestBomb <= 3 && !freedBlue) {
      this.audio.playBombTick?.(lowestBomb <= 2);
    }

    this.emitHud();

    if (this.state.status !== 'playing') return;
    const objective = s.bonusClearing ? 'clear_all' : MODE_INFO[this.mode].objective;

    if (objective === 'free_blue' && freedBlue) {
      if (this.mode === 'rush') {
        this.rushStage++;
        this.rushScore += 100 + s.combo * 15;
        this.rushTimeLeft = Math.min(99, this.rushTimeLeft + 15);
        if (this.rushStage > this.save.bestRush) {
          this.save.bestRush = this.rushStage;
          this.persistSave();
        }
        this.spawnConfetti(45);
        this.haptic.success?.();
        this.ui.onToast?.(`⚡ 蓝箭脱困！+15 秒！进入第 ${this.rushStage + 1} 波！`, 1500);
        this._schedule(() => {
          if (this.mode === 'rush' && this.state.status === 'playing') {
            this.startLevel('rush', this.rushStage, { continueRush: true });
          }
        }, 520);
      } else {
        this.handleVictory('blue_freed');
      }
    } else if (remainingActive.length === 0) {
      this.handleVictory('all_cleared');
    }
  }

  triggerBlockedBounce(arrow, check, isTwinPartner = false) {
    arrow.state = 'bouncing';
    arrow.bounceAge = 0;
    const gap = Math.max(0, check.gap || 0);
    arrow.bouncePeak = gap + 0.24;
    arrow.bounceDur = Math.min(0.38, 0.23 + gap * 0.024);
    arrow.bounceHitTriggered = false;
    arrow.bounceMeta = {
      blockerId: check.blockerId,
      hitCell: check.hitCell,
      isTwinPartner,
    };
  }

  onBounceImpact(arrow) {
    const meta = arrow.bounceMeta || {};
    arrow.flashTimer = 0.34;
    arrow.flashColor = '#EF4444';

    const blocker = this.state.arrows.find((a) => a.id === meta.blockerId);
    if (blocker) {
      blocker.flashTimer = 0.34;
      blocker.flashColor = '#F97316';
    }

    const impactPt = meta.hitCell || getHead(arrow);
    this.spawnRing(impactPt[0], impactPt[1], '#EF4444', 0.95);
    this.spawnSparks(impactPt[0], impactPt[1], '#EF4444', 8);
    if (meta.isTwinPartner) {
      this.spawnFloatText(impactPt[0], impactPt[1], '🔗 伙伴受阻!', '#DC2626');
    }

    this.renderer.triggerShake(4.2, 0.2);
    this.audio.playBlocked?.();
    this.haptic.heavy?.();
    this.deductHeart();
  }

  triggerBombDetonation(bombArrow) {
    const mid = bombArrow.cells[Math.floor(bombArrow.cells.length / 2)];
    bombArrow.flashTimer = 0.5;
    bombArrow.flashColor = '#EF4444';
    bombArrow.bombFuse = 5;
    this.spawnRing(mid[0], mid[1], '#EF4444', 2.0);
    this.spawnSparks(mid[0], mid[1], '#F97316', 18);
    this.spawnFloatText(mid[0], mid[1], '💥 引信引爆!', '#DC2626');
    this.renderer.triggerShake(7, 0.3);
    this.audio.playBombExplode?.();
    this.haptic.heavy?.();
    this.ui.onToast?.('💥 炸弹引信归零爆炸！扣除 1 颗红心，引信重置为 5');
    this.deductHeart();
  }

  deductHeart() {
    const s = this.state;
    if (s.status !== 'playing') return;
    s.combo = 0;
    s.musicTier = 0;
    this.melody.onMistake();
    s.lives = Math.max(0, s.lives - 1);
    this.ui.onHeartBreak?.(s.lives);
    this.emitHud();

    if (s.lives <= 0) {
      s.status = 'gameover';
      this.audio.playGameOver?.();
      this._schedule(() => {
        this.ui.onGameOver?.({
          cause: 'hearts',
          canRevive: !this.reviveUsed,
          rushStage: this.rushStage,
          rushScore: this.rushScore,
          bestRush: this.save.bestRush,
        });
      }, 360);
    }
  }

  handleVictory(reason) {
    const s = this.state;
    s.status = 'victory';
    this.spawnConfetti(72);
    this.audio.playVictory?.();
    this.haptic.success?.();

    let stars = 3;
    if (s.lives === 2) stars = 2;
    if (s.lives <= 1) stars = 1;
    if (reason === 'blue_freed' && s.moves > s.parMoves * 2.2 && stars === 3) {
      stars = 2;
    }

    const key = `${this.mode}:${s.spec.id}`;
    const prev = this.save.completed[key];
    if (!prev || stars > prev.stars || (stars === prev.stars && s.moves < prev.moves)) {
      this.save.completed[key] = { stars, moves: s.moves, time: Number(s.elapsedSec.toFixed(1)) };
      this.persistSave();
    }

    this.emitHud();
    const remaining = this.getActiveArrows().length;
    const isAllCleared = reason === 'all_cleared';

    this._schedule(() => {
      this.ui.onVictory?.({
        reason,
        isAllCleared,
        stars,
        moves: s.moves,
        parMoves: s.parMoves,
        elapsedSec: s.elapsedSec,
        maxCombo: Math.max(1, s.maxCombo),
        remaining,
        totalArrows: s.arrows.length,
        spec: s.spec,
        mode: this.mode,
        levelIdx: this.levelIdx,
        fingerprint: s.fingerprint,
        songName: this.melody.getCurrentSong().name,
        nextLabel:
          this.mode === 'daily'
            ? '挑战机关奇遇 →'
            : this.levelIdx + 1 >= CAMPAIGN_LEVEL_COUNT
              ? `继续无尽第 ${this.levelIdx + 2} 关 →`
              : `下一关（第 ${this.levelIdx + 2} 关）→`,
      });
    }, 460);
  }

  // === 道具与控制 API ===
  triggerHint() {
    if (this.state.status !== 'playing') return;
    const active = this.getActiveArrows();
    const objective = this.state.bonusClearing ? 'clear_all' : MODE_INFO[this.mode].objective;
    const best = getOptimalHint(active, this.state.width, this.state.height, objective);
    if (!best) {
      this.ui.onToast?.('当前没有可直接飞出的箭头，试试「🔄 反转」道具！');
      return;
    }
    this.state.hintArrowId = best.id;
    this.audio.playHint?.();
    this.haptic.light?.();
    const [hx, hy] = getHead(best);
    this.spawnRing(hx, hy, '#10B981', 1.4);
    this.ui.onToast?.('💡 已高亮推荐下一步可自由飞出的箭头！');
  }

  toggleSightlines() {
    this.state.showSightlines = !this.state.showSightlines;
    this.emitHud();
    this.ui.onToast?.(this.state.showSightlines ? '🔦 射线预览已开启' : '🔦 射线预览已关闭');
  }

  toggleReverseMode() {
    if (this.state.status !== 'playing') return;
    if (this.state.toolMode === 'reverse') {
      this.state.toolMode = 'normal';
    } else if (this.state.reverseCharges > 0) {
      this.state.toolMode = 'reverse';
    }
    this.emitHud();
  }

  cycleZoom() {
    const cur = this.renderer.zoom;
    const next = ZOOM_STEPS.find((z) => z > cur + 0.05) || ZOOM_STEPS[0];
    this.renderer.zoom = next;
    if (next === 1) {
      this.renderer.panX = 0;
      this.renderer.panY = 0;
    }
    this.emitHud();
  }

  setZoom(val) {
    this.renderer.zoom = Math.max(0.85, Math.min(2.4, val));
    if (Math.abs(this.renderer.zoom - 1) < 0.05) {
      this.renderer.zoom = 1;
      this.renderer.panX = 0;
      this.renderer.panY = 0;
    }
    this.emitHud();
  }

  setPan(panX, panY) {
    const limit = this.renderer.cssWidth * 0.55;
    this.renderer.panX = Math.max(-limit, Math.min(limit, panX));
    this.renderer.panY = Math.max(-limit, Math.min(limit, panY));
  }

  cycleTheme() {
    this.themeIdx = (this.themeIdx + 1) % THEME_ORDER.length;
    const id = THEME_ORDER[this.themeIdx];
    this.renderer.setTheme(id);
    this.save.theme = id;
    this.persistSave();
    this.emitHud();
    this.ui.onToast?.(`🎨 画纸主题：${THEMES[id].name}`);
    return id;
  }

  toggleMute() {
    this.save.muted = !this.save.muted;
    this.persistSave();
    this.audio.setMuted?.(this.save.muted);
    this.emitHud();
    this.ui.onToast?.(this.save.muted ? '🔇 音效已静音' : '🔊 音效已开启');
    return this.save.muted;
  }

  cycleSong() {
    const res = this.melody.cycleSong();
    this.save.songMode = res.mode;
    this.persistSave();
    this.emitHud();
    const label = res.mode === 'auto' ? `自动轮换（当前：${res.song.shortName}）` : res.song.name;
    this.ui.onToast?.(`🎵 演奏曲目：${label}`);
    return res;
  }

  selectSong(songModeId) {
    const song = this.melody.setSongMode(songModeId);
    this.save.songMode = this.melody.mode;
    this.persistSave();
    this.emitHud();
    const label = this.melody.mode === 'auto' ? `自动随关换曲（当前：${song.shortName}）` : song.name;
    this.ui.onToast?.(`🎵 已切换曲目：${label}`);
  }

  continueBonusClearing() {
    this.state.status = 'playing';
    this.state.bonusClearing = true;
    this.emitHud();
    this.ui.onToast?.('✨ 继续抽离剩余箭头，连点合奏冲击 100% 完美全清！');
  }

  revive() {
    this.reviveUsed = true;
    this.state.lives = 1;
    this.state.status = 'playing';
    this.emitHud();
    this.ui.onToast?.('❤️ 已复活！祝你一举通关！');
  }

  // === 特效生成 ===
  spawnRing(gx, gy, color, maxRad = 1.1) {
    this.state.effects.push({ type: 'ring', gx, gy, color, maxRad, age: 0, life: 0.42 });
  }

  spawnSparks(gx, gy, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = 2.2 + Math.random() * 4.5;
      this.state.effects.push({
        type: 'spark',
        gx,
        gy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        size: 2.2 + Math.random() * 2.4,
        color,
        age: 0,
        life: 0.28 + Math.random() * 0.2,
      });
    }
  }

  spawnMusicNote(gx, gy, musicEvt) {
    this.state.effects.push({
      type: 'note',
      gx,
      gy,
      glyph: musicEvt.glyph,
      color: musicEvt.noteColor,
      tier: musicEvt.tier,
      phase: Math.random() * Math.PI * 2,
      age: 0,
      life: 0.85 + musicEvt.tier * 0.12,
    });
  }

  spawnFloatText(gx, gy, text, color) {
    this.state.effects.push({ type: 'float_text', gx, gy, text, color, age: 0, life: 0.9 });
  }

  spawnConfetti(count = 60) {
    const colors = ['#3B82F6', '#F43F5E', '#F59E0B', '#10B981', '#8B5CF6', '#06B6D4'];
    const w = this.renderer.cssWidth;
    for (let i = 0; i < count; i++) {
      this.state.effects.push({
        type: 'confetti',
        x: w * 0.5 + (Math.random() - 0.5) * w * 0.7,
        y: -10 - Math.random() * 40,
        vx: (Math.random() - 0.5) * 180,
        vy: 140 + Math.random() * 220,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        w: 5 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: colors[i % colors.length],
        age: 0,
        life: 1.5 + Math.random() * 0.9,
      });
    }
  }

  /** 每帧更新与渲染 */
  step(dt, nowSec) {
    this.nowSec = nowSec;
    const s = this.state;

    // 音乐律动脉冲自然衰减
    if (s.musicPulse > 0) {
      s.musicPulse = Math.max(0, s.musicPulse - dt * 2.4);
    }
    if (s.musicTier > 0 && nowSec - s.lastEscapeTime > 2.6) {
      s.musicTier = 0;
      this.emitHud();
    }

    if (s.status === 'playing') {
      s.elapsedSec += dt;
      if (this.mode === 'rush') {
        this.rushTimeLeft = Math.max(0, this.rushTimeLeft - dt);
        if (this.rushTimeLeft <= 0) {
          s.status = 'gameover';
          this.audio.playGameOver?.();
          this.emitHud();
          this.ui.onGameOver?.({
            cause: 'timeout',
            canRevive: false,
            rushStage: this.rushStage,
            rushScore: this.rushScore,
            bestRush: this.save.bestRush,
          });
        }
      }
    }

    for (const a of s.arrows) {
      if (a.flashTimer > 0) a.flashTimer = Math.max(0, a.flashTimer - dt);

      if (a.state === 'exiting') {
        a.exitSpeed += 48 * dt;
        a.slideOffset += a.exitSpeed * dt;
        a.exitProgress = Math.min(1, a.slideOffset / a.exitTarget);

        if (a.kind === 'blue' && Math.random() < 0.65) {
          const [dx, dy] = getDirection(a);
          const [gx, gy] = sampleArrowTrack(a.cells, dx, dy, a.slideOffset);
          this.state.effects.push({
            type: 'spark',
            gx,
            gy,
            vx: (Math.random() - 0.5) * 1.4,
            vy: (Math.random() - 0.5) * 1.4,
            size: 2.8,
            color: '#60A5FA',
            age: 0,
            life: 0.32,
          });
        }

        if (a.slideOffset >= a.exitTarget) a.state = 'gone';
      } else if (a.state === 'bouncing') {
        a.bounceAge += dt;
        const p = Math.min(1, a.bounceAge / a.bounceDur);
        const hitAt = 0.42;
        if (p < hitAt) {
          const t = p / hitAt;
          a.slideOffset = a.bouncePeak * (1 - Math.pow(1 - t, 2.2));
        } else {
          if (!a.bounceHitTriggered) {
            a.bounceHitTriggered = true;
            this.onBounceImpact(a);
          }
          const t = (p - hitAt) / (1 - hitAt);
          a.slideOffset = a.bouncePeak * Math.pow(1 - t, 1.8);
        }
        if (p >= 1) {
          a.slideOffset = 0;
          a.state = 'idle';
        }
      }
    }

    for (let i = s.effects.length - 1; i >= 0; i--) {
      const fx = s.effects[i];
      fx.age += dt;
      if (fx.age >= fx.life) {
        s.effects.splice(i, 1);
        continue;
      }
      if (fx.type === 'spark') {
        fx.gx += fx.vx * dt;
        fx.gy += fx.vy * dt;
        fx.vx *= 0.92;
        fx.vy *= 0.92;
      } else if (fx.type === 'confetti') {
        fx.x += fx.vx * dt;
        fx.y += fx.vy * dt;
        fx.vy += 280 * dt;
        fx.rot += fx.vrot * dt;
      }
    }

    this.renderer.render(s, dt, nowSec);
  }
}
