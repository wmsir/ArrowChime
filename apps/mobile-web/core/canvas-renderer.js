/**
 * 跨端通用 Canvas 2D 渲染引擎（同时兼容浏览器 HTML5 Canvas 与微信小程序 Canvas 2D！）
 * 特性：
 *  - 零 window/document 依赖，宿主只需调用 setViewport(cssW, cssH, dpr)
 *  - 弧长参数化折线切片（丝滑列车轨道式抽离动画）
 *  - 四大机关矢量徽章、射线预览、提示流光
 *  - 新增：快速连点音符粒子（♪ ♫ ♬）与和声律动光晕波纹！
 */

import { getDirection, getHead, getRayCells } from './solver.js';

export const THEMES = {
  classic: {
    id: 'classic',
    name: '原版纯白',
    bg: '#FFFFFF',
    dot: 'rgba(15, 23, 42, 0.045)',
    normal: '#2B303A',
    normalHover: '#111827',
    blue: '#2D85F5',
    blueGlow: 'rgba(45, 133, 245, 0.22)',
    blockedFlash: '#EF4444',
    blockerFlash: '#F97316',
    hintGlow: '#10B981',
    sightline: 'rgba(59, 130, 246, 0.26)',
    key: '#D97706',
    lock: '#92400E',
    ice: '#0284C7',
    iceShell: 'rgba(56, 189, 248, 0.34)',
    bomb: '#DC2626',
    twin: '#7C3AED',
    twinTether: 'rgba(124, 58, 237, 0.32)',
    badgeBg: '#FFFFFF',
  },
  paper: {
    id: 'paper',
    name: '暖纸墨韵',
    bg: '#FAF6EE',
    dot: 'rgba(68, 64, 60, 0.06)',
    normal: '#292524',
    normalHover: '#0C0A09',
    blue: '#2563EB',
    blueGlow: 'rgba(37, 99, 235, 0.2)',
    blockedFlash: '#DC2626',
    blockerFlash: '#EA580C',
    hintGlow: '#059669',
    sightline: 'rgba(37, 99, 235, 0.26)',
    key: '#B45309',
    lock: '#78350F',
    ice: '#0369A1',
    iceShell: 'rgba(14, 165, 233, 0.3)',
    bomb: '#B91C1C',
    twin: '#6D28D9',
    twinTether: 'rgba(109, 40, 217, 0.32)',
    badgeBg: '#FAF6EE',
  },
  blueprint: {
    id: 'blueprint',
    name: '深夜蓝图',
    bg: '#0F172A',
    dot: 'rgba(148, 163, 184, 0.14)',
    normal: '#E2E8F0',
    normalHover: '#FFFFFF',
    blue: '#38BDF8',
    blueGlow: 'rgba(56, 189, 248, 0.35)',
    blockedFlash: '#FB7185',
    blockerFlash: '#FB923C',
    hintGlow: '#34D399',
    sightline: 'rgba(56, 189, 248, 0.34)',
    key: '#FBBF24',
    lock: '#F59E0B',
    ice: '#67E8F9',
    iceShell: 'rgba(103, 232, 249, 0.3)',
    bomb: '#F87171',
    twin: '#A78BFA',
    twinTether: 'rgba(167, 139, 250, 0.42)',
    badgeBg: '#0F172A',
  },
};

export function sampleArrowTrack(cells, dx, dy, s) {
  const L = cells.length - 1;
  if (s <= 0) return [cells[0][0], cells[0][1]];
  if (s < L) {
    const i = Math.floor(s);
    const f = s - i;
    const a = cells[i];
    const b = cells[i + 1];
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  }
  const head = cells[L];
  const extra = s - L;
  return [head[0] + dx * extra, head[1] + dy * extra];
}

export function sliceArrowTrack(cells, dx, dy, uStart, uEnd) {
  const L = cells.length - 1;
  const pts = [sampleArrowTrack(cells, dx, dy, uStart)];

  const firstIdx = Math.max(1, Math.floor(uStart) + 1);
  const lastIdx = Math.min(L, Math.ceil(uEnd) - 1);
  for (let i = firstIdx; i <= lastIdx; i++) {
    pts.push([cells[i][0], cells[i][1]]);
  }

  if (uStart < L && uEnd > L && lastIdx < L) {
    pts.push([cells[L][0], cells[L][1]]);
  }

  pts.push(sampleArrowTrack(cells, dx, dy, uEnd));
  return pts;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

export class BoardRenderer {
  constructor(canvas, ctx = null) {
    this.canvas = canvas;
    this.ctx = ctx || (canvas ? canvas.getContext('2d') : null);
    this.theme = THEMES.classic;
    this.dpr = 1;
    this.cssWidth = 360;
    this.cssHeight = 420;

    this.baseCell = 20;
    this.cellSize = 20;
    this.originX = 0;
    this.originY = 0;
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;

    this.shakeTime = 0;
    this.shakeAmp = 0;
  }

  attachCanvas(canvas, ctx = null) {
    this.canvas = canvas;
    this.ctx = ctx || canvas.getContext('2d');
  }

  setTheme(themeId) {
    this.theme = THEMES[themeId] || THEMES.classic;
  }

  triggerShake(amp = 4, duration = 0.2) {
    this.shakeAmp = amp;
    this.shakeTime = duration;
  }

  /** 宿主显式注入画布逻辑宽高与 DPR（浏览器与小程序通用） */
  setViewport(cssWidth, cssHeight, dpr = 1, boardW = 19, boardH = 17) {
    this.dpr = Math.min(dpr || 1, 2.5);
    this.cssWidth = Math.max(240, Math.floor(cssWidth));
    this.cssHeight = Math.max(240, Math.floor(cssHeight));
    if (this.canvas) {
      this.canvas.width = Math.floor(this.cssWidth * this.dpr);
      this.canvas.height = Math.floor(this.cssHeight * this.dpr);
    }
    this.computeLayout(boardW, boardH);
  }

  computeLayout(boardW, boardH) {
    const padX = Math.max(16, this.cssWidth * 0.05);
    const padTop = Math.max(8, this.cssHeight * 0.025);
    const padBottom = Math.max(28, this.cssHeight * 0.078);
    const availW = this.cssWidth - padX * 2;
    const availH = this.cssHeight - padTop - padBottom;

    this.baseCell = Math.min(availW / boardW, availH / boardH);
    this.cellSize = this.baseCell * this.zoom;

    const totalW = boardW * this.cellSize;
    const totalH = boardH * this.cellSize;
    this.originX = (this.cssWidth - totalW) * 0.5 + this.panX;
    this.originY = padTop + (availH - totalH) * 0.34 + this.panY;
  }

  resetCamera(boardW, boardH) {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.computeLayout(boardW, boardH);
  }

  gridToScreen(gx, gy) {
    return [
      this.originX + (gx + 0.5) * this.cellSize,
      this.originY + (gy + 0.5) * this.cellSize,
    ];
  }

  screenToGrid(sx, sy) {
    return [
      (sx - this.originX) / this.cellSize - 0.5,
      (sy - this.originY) / this.cellSize - 0.5,
    ];
  }

  /** 传入相对 Canvas 左上角的逻辑坐标 (localX, localY) 进行宽松线段命中判定 */
  hitTestLocal(localX, localY, arrows) {
    const [gx, gy] = this.screenToGrid(localX, localY);
    let bestArrow = null;
    let bestDist = 0.5; // 移动端友好触控容差

    for (const a of arrows) {
      if (a.state === 'exiting' || a.state === 'gone') continue;
      const cells = a.cells;
      let minD = Infinity;
      for (let i = 0; i < cells.length - 1; i++) {
        const d = distToSegment(gx, gy, cells[i][0], cells[i][1], cells[i + 1][0], cells[i + 1][1]);
        if (d < minD) minD = d;
      }
      const [hx, hy] = getHead(a);
      const [dx, dy] = getDirection(a);
      const tipD = distToSegment(gx, gy, hx, hy, hx + dx * 0.36, hy + dy * 0.36);
      if (tipD < minD) minD = tipD;

      if (minD < bestDist) {
        bestDist = minD;
        bestArrow = a;
      }
    }
    return bestArrow;
  }

  render(state, dt, nowSec) {
    const ctx = this.ctx;
    if (!ctx) return;
    const theme = this.theme;
    this.computeLayout(state.width, state.height);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 清屏
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    // 高速连点音律狂想时，画布底部浮现柔和的音律光晕
    if (state.musicTier >= 2) {
      const pulse = 0.045 + Math.sin(nowSec * 5.2) * 0.02 + (state.musicTier >= 3 ? 0.035 : 0);
      const grad = ctx.createRadialGradient(
        this.cssWidth * 0.5,
        this.cssHeight * 0.45,
        this.cssWidth * 0.05,
        this.cssWidth * 0.5,
        this.cssHeight * 0.45,
        this.cssWidth * 0.65
      );
      grad.addColorStop(0, state.musicTier >= 3 ? `rgba(245, 158, 11, ${pulse})` : `rgba(59, 130, 246, ${pulse})`);
      grad.addColorStop(1, 'rgba(59, 130, 246, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);
    }

    // 微震动
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / 0.2;
      const ox = (Math.random() * 2 - 1) * this.shakeAmp * decay;
      const oy = (Math.random() * 2 - 1) * this.shakeAmp * decay;
      ctx.translate(ox, oy);
    }

    // 深夜蓝图主题微网格点
    if (theme.id === 'blueprint' && state.maskGrid) {
      ctx.fillStyle = theme.dot;
      for (let y = 0; y < state.height; y++) {
        for (let x = 0; x < state.width; x++) {
          if (state.maskGrid[y * state.width + x]) {
            const [px, py] = this.gridToScreen(x, y);
            ctx.beginPath();
            ctx.arc(px, py, 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    const activeArrows = state.arrows.filter((a) => a.state !== 'gone');

    // 1. 射线预览 & 提示引导线
    if (state.showSightlines) {
      this._drawAllSightlines(ctx, activeArrows, state.width, state.height, theme);
    }
    if (state.hintArrowId != null) {
      const hintArrow = activeArrows.find((a) => a.id === state.hintArrowId && a.state === 'idle');
      if (hintArrow) {
        this._drawHintRay(ctx, hintArrow, state.width, state.height, nowSec, theme);
      }
    }

    // 2. 双子 / 钥匙连接线
    this._drawSpecialLinks(ctx, activeArrows, state.hoveredId, nowSec, theme);

    // 3. 按层级绘制箭头
    const drawOrder = activeArrows.slice().sort((a, b) => {
      const rank = (x) => {
        if (x.state === 'exiting') return 5;
        if (x.state === 'bouncing') return 4;
        if (x.kind === 'blue') return 3;
        if (x.id === state.hintArrowId || x.id === state.hoveredId) return 2;
        if (x.kind !== 'normal') return 1;
        return 0;
      };
      return rank(a) - rank(b);
    });

    for (const arrow of drawOrder) {
      this._drawArrow(ctx, arrow, state, nowSec, theme);
    }

    // 4. 特效层（撞击火花、光环、开锁光球、彩色音符、彩带）
    this._drawEffects(ctx, state.effects);

    ctx.restore();
  }

  _drawAllSightlines(ctx, arrows, width, height, theme) {
    ctx.save();
    ctx.strokeStyle = theme.sightline;
    ctx.lineWidth = Math.max(1, this.cellSize * 0.055);
    ctx.setLineDash([this.cellSize * 0.16, this.cellSize * 0.18]);

    for (const a of arrows) {
      if (a.state !== 'idle') continue;
      const [hx, hy] = getHead(a);
      const [dx, dy] = getDirection(a);
      const ray = getRayCells(a, width, height);
      const [sx, sy] = this.gridToScreen(hx + dx * 0.42, hy + dy * 0.42);
      const [ex, ey] = this.gridToScreen(hx + dx * (ray.length + 0.8), hy + dy * (ray.length + 0.8));
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawHintRay(ctx, arrow, width, height, nowSec, theme) {
    const [hx, hy] = getHead(arrow);
    const [dx, dy] = getDirection(arrow);
    const ray = getRayCells(arrow, width, height);
    const [sx, sy] = this.gridToScreen(hx + dx * 0.35, hy + dy * 0.35);
    const [ex, ey] = this.gridToScreen(hx + dx * (ray.length + 1.2), hy + dy * (ray.length + 1.2));

    ctx.save();
    ctx.strokeStyle = theme.hintGlow;
    ctx.globalAlpha = 0.42 + Math.sin(nowSec * 6) * 0.18;
    ctx.lineWidth = Math.max(2, this.cellSize * 0.11);
    ctx.setLineDash([this.cellSize * 0.25, this.cellSize * 0.2]);
    ctx.lineDashOffset = -nowSec * this.cellSize * 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }

  _drawSpecialLinks(ctx, arrows, hoveredId, nowSec, theme) {
    const byId = new Map(arrows.map((a) => [a.id, a]));
    const drawnPairs = new Set();

    for (const a of arrows) {
      if (a.state !== 'idle' || a.pairId == null) continue;
      const partner = byId.get(a.pairId);
      if (!partner || partner.state !== 'idle') continue;
      const key = `${Math.min(a.id, partner.id)}-${Math.max(a.id, partner.id)}`;
      if (drawnPairs.has(key)) continue;
      drawnPairs.add(key);

      const isTwin = a.kind === 'twin';
      const isKeyLock = (a.kind === 'key' && partner.kind === 'lock') || (a.kind === 'lock' && partner.kind === 'key');
      if (!isTwin && !isKeyLock) continue;

      const isHovered = hoveredId === a.id || hoveredId === partner.id;
      if (isKeyLock && !isHovered) continue;

      const midA = a.cells[Math.floor(a.cells.length / 2)];
      const midB = partner.cells[Math.floor(partner.cells.length / 2)];
      const [ax, ay] = this.gridToScreen(midA[0], midA[1]);
      const [bx, by] = this.gridToScreen(midB[0], midB[1]);

      ctx.save();
      ctx.strokeStyle = isTwin ? theme.twinTether : 'rgba(217, 119, 6, 0.36)';
      ctx.lineWidth = isHovered ? 2.2 : 1.3;
      ctx.setLineDash([5, 5]);
      ctx.lineDashOffset = -nowSec * 18;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.restore();
    }
  }

  _resolveArrowStyle(arrow, state, nowSec, theme) {
    const isHovered =
      arrow.id === state.hoveredId ||
      (arrow.kind === 'twin' && arrow.pairId === state.hoveredId);
    const isHint = arrow.id === state.hintArrowId;
    const isReverseMode = state.toolMode === 'reverse';

    let color = theme.normal;
    let glowColor = null;
    let glowBlur = 0;
    let widthMul = 1;

    if (arrow.kind === 'blue') {
      color = theme.blue;
      glowColor = theme.blueGlow;
      glowBlur = 8;
      widthMul = 1.24;
    } else if (arrow.kind === 'key') {
      color = theme.key;
      glowColor = 'rgba(245, 158, 11, 0.25)';
      glowBlur = 6;
      widthMul = 1.12;
    } else if (arrow.kind === 'lock' && !arrow.keyUnlocked) {
      color = theme.lock;
      widthMul = 1.12;
    } else if (arrow.kind === 'ice' && (arrow.iceCount || 0) > 0) {
      color = theme.ice;
      widthMul = 1.08;
    } else if (arrow.kind === 'bomb') {
      color = theme.bomb;
      widthMul = 1.14;
      if ((arrow.bombFuse || 9) <= 3) {
        glowColor = 'rgba(239, 68, 68, 0.45)';
        glowBlur = 7 + Math.sin(nowSec * 12) * 3;
      }
    } else if (arrow.kind === 'twin') {
      color = theme.twin;
      widthMul = 1.12;
    }

    if (arrow.flashTimer > 0) {
      color = arrow.flashColor || theme.blockedFlash;
      glowColor = 'rgba(239, 68, 68, 0.45)';
      glowBlur = 9;
      widthMul = 1.26;
    } else if (isHint) {
      color = arrow.kind === 'blue' ? theme.blue : theme.hintGlow;
      glowColor = 'rgba(16, 185, 129, 0.55)';
      glowBlur = 10 + Math.sin(nowSec * 7) * 4;
      widthMul = 1.32;
    } else if (isHovered && arrow.state === 'idle') {
      if (isReverseMode) {
        color = '#8B5CF6';
        glowColor = 'rgba(139, 92, 246, 0.4)';
        glowBlur = 8;
        widthMul = 1.28;
      } else {
        if (arrow.kind === 'normal') color = theme.normalHover;
        glowColor = arrow.kind === 'blue' ? 'rgba(45, 133, 245, 0.4)' : 'rgba(59, 130, 246, 0.22)';
        glowBlur = 6;
        widthMul = Math.max(widthMul, 1.18);
      }
    }

    return { color, glowColor, glowBlur, widthMul };
  }

  _drawArrow(ctx, arrow, state, nowSec, theme) {
    const cells = arrow.cells;
    const L = cells.length - 1;
    const [dx, dy] = getDirection(arrow);
    const u = arrow.slideOffset || 0;
    const baseStroke = Math.max(1.9, Math.min(3.5, this.cellSize * 0.145));
    const { color, glowColor, glowBlur, widthMul } = this._resolveArrowStyle(arrow, state, nowSec, theme);
    const strokeW = baseStroke * widthMul;

    const tipInset = 0.17;
    const lineEnd = Math.max(u + 0.05, u + L - tipInset);
    const pts = sliceArrowTrack(cells, dx, dy, u, lineEnd);
    const [headGx, headGy] = sampleArrowTrack(cells, dx, dy, u + L);

    let alpha = 1;
    if (arrow.state === 'exiting' && arrow.exitProgress != null && arrow.exitProgress > 0.72) {
      alpha = Math.max(0, 1 - (arrow.exitProgress - 0.72) / 0.28);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (arrow.kind === 'ice' && (arrow.iceCount || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = theme.iceShell;
      ctx.lineWidth = strokeW * 3.1;
      this._traceScreenPath(ctx, pts);
      ctx.stroke();
      ctx.restore();
    }

    if (glowColor && glowBlur > 0) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = glowBlur;
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    if (arrow.kind === 'lock' && !arrow.keyUnlocked) {
      ctx.setLineDash([this.cellSize * 0.26, this.cellSize * 0.14]);
    }
    this._traceScreenPath(ctx, pts);
    ctx.stroke();
    ctx.setLineDash([]);

    // 锋利三角形箭头
    const [hx, hy] = this.gridToScreen(headGx, headGy);
    const tipLen = this.cellSize * (arrow.kind === 'blue' ? 0.34 : 0.3);
    const backLen = this.cellSize * (arrow.kind === 'blue' ? 0.22 : 0.2);
    const wingHalf = this.cellSize * (arrow.kind === 'blue' ? 0.23 : 0.2);
    const px = -dy;
    const py = dx;

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(hx + dx * tipLen, hy + dy * tipLen);
    ctx.lineTo(hx - dx * backLen + px * wingHalf, hy - dy * backLen + py * wingHalf);
    ctx.lineTo(hx - dx * backLen - px * wingHalf, hy - dy * backLen - py * wingHalf);
    ctx.closePath();
    ctx.fill();

    ctx.shadowBlur = 0;

    if (arrow.state !== 'exiting') {
      this._drawSpecialBadge(ctx, arrow, u, L, dx, dy, color, theme);
    }

    ctx.restore();
  }

  _traceScreenPath(ctx, gridPts) {
    ctx.beginPath();
    for (let i = 0; i < gridPts.length; i++) {
      const [sx, sy] = this.gridToScreen(gridPts[i][0], gridPts[i][1]);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
  }

  _drawSpecialBadge(ctx, arrow, u, L, dx, dy, color, theme) {
    const isIce = arrow.kind === 'ice' && (arrow.iceCount || 0) > 0;
    const isLock = arrow.kind === 'lock' && !arrow.keyUnlocked;
    const isKey = arrow.kind === 'key';
    const isBomb = arrow.kind === 'bomb';
    const isTwin = arrow.kind === 'twin';
    if (!isIce && !isLock && !isKey && !isBomb && !isTwin) return;

    const midS = u + L * 0.42;
    const [mgx, mgy] = sampleArrowTrack(arrow.cells, dx, dy, midS);
    const [bx, by] = this.gridToScreen(mgx, mgy);
    const r = Math.max(6.2, Math.min(10.5, this.cellSize * 0.37));

    ctx.save();
    if (isTwin) {
      ctx.fillStyle = theme.badgeBg;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bx, by - r * 0.85);
      ctx.lineTo(bx + r * 0.85, by);
      ctx.lineTo(bx, by + r * 0.85);
      ctx.lineTo(bx - r * 0.85, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.fillStyle = isBomb ? '#DC2626' : isIce ? '#0284C7' : isKey ? '#F59E0B' : '#92400E';
    ctx.strokeStyle = theme.badgeBg;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isIce || isBomb) {
      const label = isIce ? String(arrow.iceCount) : String(arrow.bombFuse);
      ctx.font = `bold ${Math.round(r * 1.25)}px sans-serif`;
      ctx.fillText(label, bx, by + 0.5);
    } else if (isKey) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bx - r * 0.25, by, r * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(bx + r * 0.03, by);
      ctx.lineTo(bx + r * 0.52, by);
      ctx.moveTo(bx + r * 0.34, by);
      ctx.lineTo(bx + r * 0.34, by + r * 0.25);
      ctx.stroke();
    } else if (isLock) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bx, by - r * 0.16, r * 0.26, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(bx - r * 0.36, by - r * 0.12, r * 0.72, r * 0.54);
    }

    ctx.restore();
  }

  _drawEffects(ctx, effects) {
    for (const fx of effects) {
      const t = fx.age / fx.life;
      if (t >= 1) continue;
      ctx.save();

      if (fx.type === 'ring') {
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        const rad = this.cellSize * (0.18 + t * fx.maxRad);
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = 2.4 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.arc(sx, sy, rad, 0, Math.PI * 2);
        ctx.stroke();
      } else if (fx.type === 'spark') {
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = 1 - t;
        ctx.beginPath();
        ctx.arc(sx, sy, fx.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.type === 'note') {
        // 飘逸音符粒子（连点成曲专属视觉反馈！）
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        const swayX = Math.sin(t * Math.PI * 2.5 + fx.phase) * 10;
        const riseY = -t * (34 + fx.tier * 10);
        const scale = 0.85 + Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * (0.28 + fx.tier * 0.08);
        ctx.translate(sx + swayX, sy + riseY);
        ctx.scale(scale, scale);
        ctx.globalAlpha = t < 0.7 ? 0.95 : (1 - t) / 0.3;
        ctx.font = `bold ${15 + fx.tier * 2}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = fx.color;
        if (fx.tier >= 2) {
          ctx.shadowColor = fx.color;
          ctx.shadowBlur = 8;
        }
        ctx.fillText(fx.glyph, 0, 0);
      } else if (fx.type === 'orb') {
        const ease = 1 - Math.pow(1 - t, 3);
        const gx = fx.sx + (fx.ex - fx.sx) * ease;
        const gy = fx.sy + (fx.ey - fx.sy) * ease - Math.sin(t * Math.PI) * 1.4;
        const [px, py] = this.gridToScreen(gx, gy);
        ctx.fillStyle = fx.color;
        ctx.shadowColor = fx.color;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(px, py, 5.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.type === 'confetti') {
        ctx.translate(fx.x, fx.y);
        ctx.rotate(fx.rot);
        ctx.fillStyle = fx.color;
        ctx.globalAlpha = t > 0.75 ? (1 - t) / 0.25 : 1;
        ctx.fillRect(-fx.w * 0.5, -fx.h * 0.5, fx.w, fx.h);
      } else if (fx.type === 'float_text') {
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = fx.color;
        ctx.fillText(fx.text, sx, sy - t * 24);
      }

      ctx.restore();
    }
  }
}
