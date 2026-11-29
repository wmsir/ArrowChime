/**
 * 跨端通用 Canvas 2D 渲染引擎 v2.0（同时兼容浏览器 HTML5 Canvas 与微信小程序 Canvas 2D！）
 * 特性：
 *  - 5 大精致画纸主题（原版纯白 / 暖纸墨韵 / 深夜蓝图 / 江南青瓷 / 暮樱晚霞）
 *  - 极淡剪影底纹点阵（全图清空过程中依然赏心悦目）
 *  - 开局箭阵丝滑展开入场动画 + 弧长参数化折线切片抽离
 *  - 五大机关矢量徽章（金钥/锁门/冰封/炸弹/双子 + 全新 🔔 铃音箭）
 *  - 反转模式悬停实时方向预览、拨弦扫箭发光丝带、弦光尾迹、高对比度浮字描边
 *  - 音律乐章柔和节拍脉冲光环 + 疾速连点声波涟漪与音符粒子
 */

import { buildOccupancyGrid, checkArrowEscape, findFirstBlocker, getDirection, getHead, getRayCells } from './solver.js';

export const THEMES = {
  classic: {
    id: 'classic',
    name: '原版纯白',
    isDark: false,
    bg: '#FFFFFF',
    dot: 'rgba(15, 23, 42, 0.055)',
    normal: '#2B303A',
    normalHover: '#111827',
    blue: '#2D85F5',
    blueGlow: 'rgba(45, 133, 245, 0.24)',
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
    twinTether: 'rgba(124, 58, 237, 0.34)',
    chime: '#CA8A04',
    chimeGlow: 'rgba(234, 179, 8, 0.36)',
    badgeBg: '#FFFFFF',
    strumColor: 'rgba(45, 133, 245, 0.55)',
  },
  paper: {
    id: 'paper',
    name: '暖纸墨韵',
    isDark: false,
    bg: '#FAF6EE',
    dot: 'rgba(68, 64, 60, 0.07)',
    normal: '#292524',
    normalHover: '#0C0A09',
    blue: '#2563EB',
    blueGlow: 'rgba(37, 99, 235, 0.22)',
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
    chime: '#B45309',
    chimeGlow: 'rgba(217, 119, 6, 0.34)',
    badgeBg: '#FAF6EE',
    strumColor: 'rgba(180, 83, 9, 0.52)',
  },
  jade: {
    id: 'jade',
    name: '江南青瓷',
    isDark: false,
    bg: '#F2F9F6',
    dot: 'rgba(15, 118, 110, 0.08)',
    normal: '#1E3A3A',
    normalHover: '#0F2929',
    blue: '#0284C7',
    blueGlow: 'rgba(2, 132, 199, 0.26)',
    blockedFlash: '#E11D48',
    blockerFlash: '#EA580C',
    hintGlow: '#059669',
    sightline: 'rgba(13, 148, 136, 0.28)',
    key: '#D97706',
    lock: '#92400E',
    ice: '#0891B2',
    iceShell: 'rgba(34, 211, 238, 0.32)',
    bomb: '#DC2626',
    twin: '#7C3AED',
    twinTether: 'rgba(124, 58, 237, 0.32)',
    chime: '#D97706',
    chimeGlow: 'rgba(245, 158, 11, 0.36)',
    badgeBg: '#F2F9F6',
    strumColor: 'rgba(13, 148, 136, 0.55)',
  },
  sakura: {
    id: 'sakura',
    name: '暮樱晚霞',
    isDark: false,
    bg: '#FFF6F8',
    dot: 'rgba(190, 24, 93, 0.07)',
    normal: '#3B2838',
    normalHover: '#1F111E',
    blue: '#2563EB',
    blueGlow: 'rgba(37, 99, 235, 0.24)',
    blockedFlash: '#E11D48',
    blockerFlash: '#F97316',
    hintGlow: '#059669',
    sightline: 'rgba(219, 39, 119, 0.24)',
    key: '#D97706',
    lock: '#92400E',
    ice: '#0284C7',
    iceShell: 'rgba(56, 189, 248, 0.32)',
    bomb: '#DC2626',
    twin: '#9333EA',
    twinTether: 'rgba(147, 51, 234, 0.34)',
    chime: '#D97706',
    chimeGlow: 'rgba(245, 158, 11, 0.38)',
    badgeBg: '#FFF6F8',
    strumColor: 'rgba(236, 72, 153, 0.52)',
  },
  blueprint: {
    id: 'blueprint',
    name: '深夜蓝图',
    isDark: true,
    bg: '#0F172A',
    dot: 'rgba(148, 163, 184, 0.14)',
    normal: '#E2E8F0',
    normalHover: '#FFFFFF',
    blue: '#38BDF8',
    blueGlow: 'rgba(56, 189, 248, 0.38)',
    blockedFlash: '#FB7185',
    blockerFlash: '#FB923C',
    hintGlow: '#34D399',
    sightline: 'rgba(56, 189, 248, 0.34)',
    key: '#FBBF24',
    lock: '#F59E0B',
    ice: '#67E8F9',
    iceShell: 'rgba(103, 232, 249, 0.32)',
    bomb: '#F87171',
    twin: '#A78BFA',
    twinTether: 'rgba(167, 139, 250, 0.42)',
    chime: '#FDE047',
    chimeGlow: 'rgba(250, 204, 21, 0.48)',
    badgeBg: '#0F172A',
    strumColor: 'rgba(56, 189, 248, 0.65)',
  },
};

const DARK_TEXT_REMAP = {
  '#0284C7': '#7DD3FC',
  '#D97706': '#FDE047',
  '#7C3AED': '#C4B5FD',
  '#DC2626': '#FCA5A5',
  '#059669': '#6EE7B7',
  '#CA8A04': '#FDE047',
  '#2563EB': '#93C5FD',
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
    this.targetZoom = null;
    this.targetPanX = null;
    this.targetPanY = null;

    this.shakeTime = 0;
    this.shakeAmp = 0;
  }

  animateCameraTo(zoom, panX, panY) {
    this.targetZoom = zoom;
    this.targetPanX = panX;
    this.targetPanY = panY;
  }

  stopCameraAnim() {
    this.targetZoom = null;
    this.targetPanX = null;
    this.targetPanY = null;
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
    this.originY = padTop + (availH - totalH) * 0.36 + this.panY;
  }

  resetCamera(boardW, boardH) {
    this.stopCameraAnim();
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

  /** 传入相对 Canvas 左上角的逻辑坐标进行宽松线段命中判定 */
  hitTestLocal(localX, localY, arrows, tolerance = 0.5) {
    const [gx, gy] = this.screenToGrid(localX, localY);
    let bestArrow = null;
    let bestDist = tolerance;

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

    // 丝滑相机缩放/聚焦插值（仅用于按钮缩放/居中/提示聚焦；手势拖拽与捏合保持 1:1 零延迟）
    if (this.targetZoom != null) {
      const k = Math.min(1, dt * 14);
      this.zoom += (this.targetZoom - this.zoom) * k;
      this.panX += (this.targetPanX - this.panX) * k;
      this.panY += (this.targetPanY - this.panY) * k;
      if (
        Math.abs(this.targetZoom - this.zoom) < 0.004 &&
        Math.abs(this.targetPanX - this.panX) < 0.6 &&
        Math.abs(this.targetPanY - this.panY) < 0.6
      ) {
        this.zoom = this.targetZoom;
        this.panX = this.targetPanX;
        this.panY = this.targetPanY;
        this.stopCameraAnim();
      }
    }

    this.computeLayout(state.width, state.height);

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 清屏
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, this.cssWidth, this.cssHeight);

    // 音律狂想 / 和声 / 音律乐章节拍脉动光晕
    const beatPulse = state.isConcert ? Math.max(0, 1 - (state.beatPhase || 0) * 2.8) : 0;
    if (state.musicTier >= 2 || beatPulse > 0.05) {
      const baseAlpha =
        state.musicTier >= 3
          ? 0.09 + Math.sin(nowSec * 5.2) * 0.025
          : state.musicTier >= 2
            ? 0.055 + Math.sin(nowSec * 4.5) * 0.02
            : beatPulse * 0.06;
      const grad = ctx.createRadialGradient(
        this.cssWidth * 0.5,
        this.cssHeight * 0.44,
        this.cssWidth * 0.04,
        this.cssWidth * 0.5,
        this.cssHeight * 0.44,
        this.cssWidth * 0.66
      );
      const glowRgba =
        state.musicTier >= 3
          ? `rgba(245, 158, 11, ${baseAlpha})`
          : state.isConcert
            ? `rgba(236, 72, 153, ${baseAlpha})`
            : `rgba(59, 130, 246, ${baseAlpha})`;
      grad.addColorStop(0, glowRgba);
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

    // 全主题极淡剪影点阵底纹（清空过程中始终保留优雅剪影感！）
    if (state.maskGrid) {
      ctx.fillStyle = theme.dot;
      const dotR = theme.isDark ? 1.2 : 1.15;
      for (let y = 0; y < state.height; y++) {
        for (let x = 0; x < state.width; x++) {
          if (state.maskGrid[y * state.width + x]) {
            const [px, py] = this.gridToScreen(x, y);
            ctx.beginPath();
            ctx.arc(px, py, dotR, 0, Math.PI * 2);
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

    // 3. 按层级绘制箭头（含优雅开局展开动效）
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

    // 4. 拨弦扫箭发光丝带（Swipe-to-Strum）
    if (state.strumTrail && state.strumTrail.length >= 2) {
      this._drawStrumTrail(ctx, state.strumTrail, theme);
    }

    // 5. 特效层（撞击火花、光环、开锁光球、彩色音符、彩带、高对比度浮字）
    this._drawEffects(ctx, state.effects, theme);

    ctx.restore();
  }

  _drawStrumTrail(ctx, trail, theme) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 1; i < trail.length; i++) {
      const p0 = trail[i - 1];
      const p1 = trail[i];
      const alpha = Math.max(0, 1 - p1.age / 0.24) * 0.72;
      if (alpha <= 0.02) continue;
      ctx.strokeStyle = theme.strumColor;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = Math.max(2, (1 - p1.age / 0.24) * 6.5);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawAllSightlines(ctx, arrows, width, height, theme) {
    const idleArrows = arrows.filter((a) => a.state === 'idle' || a.state === 'bouncing');
    const occ = buildOccupancyGrid(idleArrows, width, height);
    const activeMap = new Map(idleArrows.map((a) => [a.id, a]));

    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([this.cellSize * 0.16, this.cellSize * 0.16]);

    for (const a of idleArrows) {
      if (a.state !== 'idle') continue;
      const [hx, hy] = getHead(a);
      const [dx, dy] = getDirection(a);
      const check = checkArrowEscape(a, activeMap, occ, width, height);
      const blocker = findFirstBlocker(a, occ, width, height);

      const [sx, sy] = this.gridToScreen(hx + dx * 0.4, hy + dy * 0.4);
      if (check.ok) {
        // 畅通可飞箭头：翠绿清透射线直通棋盘外，一眼分辨最优突破口！
        const ray = getRayCells(a, width, height);
        const [ex, ey] = this.gridToScreen(hx + dx * (ray.length + 0.9), hy + dy * (ray.length + 0.9));
        ctx.strokeStyle = theme.isDark ? 'rgba(52, 211, 153, 0.48)' : 'rgba(16, 185, 129, 0.42)';
        ctx.lineWidth = Math.max(1.4, this.cellSize * 0.075);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      } else if (blocker.blocked && blocker.hitCell) {
        // 受阻箭头：射线精准止于首个阻挡点并标示微弱截断点，告别全屏乱线！
        const stopDist = Math.max(0.42, blocker.gap + 0.72);
        const [ex, ey] = this.gridToScreen(hx + dx * stopDist, hy + dy * stopDist);
        ctx.strokeStyle = theme.isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(100, 116, 139, 0.22)';
        ctx.lineWidth = Math.max(1, this.cellSize * 0.048);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.save();
        ctx.setLineDash([]);
        ctx.fillStyle = theme.isDark ? 'rgba(248, 113, 113, 0.55)' : 'rgba(239, 68, 68, 0.42)';
        ctx.beginPath();
        ctx.arc(ex, ey, Math.max(2, this.cellSize * 0.095), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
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
    ctx.globalAlpha = 0.45 + Math.sin(nowSec * 6) * 0.18;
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
      ctx.strokeStyle = isTwin ? theme.twinTether : 'rgba(217, 119, 6, 0.42)';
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
    } else if (arrow.kind === 'chime') {
      color = theme.chime;
      glowColor = theme.chimeGlow;
      glowBlur = 7 + Math.sin(nowSec * 5) * 2.5;
      widthMul = 1.16;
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
        glowColor = 'rgba(139, 92, 246, 0.42)';
        glowBlur = 8;
        widthMul = 1.28;
      } else {
        if (arrow.kind === 'normal') color = theme.normalHover;
        glowColor = arrow.kind === 'blue' ? 'rgba(45, 133, 245, 0.4)' : 'rgba(59, 130, 246, 0.22)';
        glowBlur = 6;
        widthMul = Math.max(widthMul, 1.18);
      }
    }

    return { color, glowColor, glowBlur, widthMul, isHovered, isReverseMode };
  }

  _drawArrow(ctx, arrow, state, nowSec, theme) {
    const cells = arrow.cells;
    const L = cells.length - 1;
    const [dx, dy] = getDirection(arrow);
    const u = arrow.slideOffset || 0;
    const baseStroke = Math.max(1.9, Math.min(3.5, this.cellSize * 0.145));
    const { color, glowColor, glowBlur, widthMul, isHovered, isReverseMode } = this._resolveArrowStyle(
      arrow,
      state,
      nowSec,
      theme
    );
    const strokeW = baseStroke * widthMul;

    // 轻盈开局渐显入场（不阻挡任何点击）
    let alpha = 1;
    if (state.enterAge != null && state.enterAge < 0.34 && arrow.state === 'idle') {
      const delay = (arrow.id % 12) * 0.012;
      alpha = Math.max(0.15, Math.min(1, (state.enterAge - delay) / 0.18));
    }
    if (arrow.state === 'exiting' && arrow.exitProgress != null && arrow.exitProgress > 0.72) {
      alpha = Math.max(0, 1 - (arrow.exitProgress - 0.72) / 0.28);
    }

    const tipInset = 0.17;
    const lineEnd = Math.max(u + 0.05, u + L - tipInset);
    const pts = sliceArrowTrack(cells, dx, dy, u, lineEnd);
    const [headGx, headGy] = sampleArrowTrack(cells, dx, dy, u + L);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 飞出弦光尾迹（Exiting sonic trail）
    if (arrow.state === 'exiting' && u > 0.25) {
      const trailStart = Math.max(0, u - 2.6);
      const trailPts = sliceArrowTrack(cells, dx, dy, trailStart, u + 0.2);
      ctx.save();
      ctx.strokeStyle = arrow.exitTrailColor || color;
      ctx.globalAlpha = alpha * 0.32;
      ctx.lineWidth = strokeW * 1.9;
      this._traceScreenPath(ctx, trailPts);
      ctx.stroke();
      ctx.restore();
    }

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

    // 反转模式下悬停实时预览尾部反转方向！
    if (isReverseMode && isHovered && arrow.state === 'idle' && cells.length >= 2) {
      const [t0x, t0y] = cells[0];
      const [t1x, t1y] = cells[1];
      const rdx = Math.sign(t0x - t1x);
      const rdy = Math.sign(t0y - t1y);
      const [tx, ty] = this.gridToScreen(t0x, t0y);
      const rpx = -rdy;
      const rpy = rdx;
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.moveTo(tx + rdx * tipLen * 1.05, ty + rdy * tipLen * 1.05);
      ctx.lineTo(tx - rdx * backLen + rpx * wingHalf, ty - rdy * backLen + rpy * wingHalf);
      ctx.lineTo(tx - rdx * backLen - rpx * wingHalf, ty - rdy * backLen - rpy * wingHalf);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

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
    const isChime = arrow.kind === 'chime';
    if (!isIce && !isLock && !isKey && !isBomb && !isTwin && !isChime) return;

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

    ctx.fillStyle = isBomb
      ? '#DC2626'
      : isIce
        ? '#0284C7'
        : isChime
          ? '#EAB308'
          : isKey
            ? '#F59E0B'
            : '#92400E';
    ctx.strokeStyle = theme.badgeBg;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isChime ? '#1E293B' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isIce || isBomb) {
      const label = isIce ? String(arrow.iceCount) : String(arrow.bombFuse);
      ctx.font = `bold ${Math.round(r * 1.25)}px sans-serif`;
      ctx.fillText(label, bx, by + 0.5);
    } else if (isChime) {
      ctx.font = `bold ${Math.round(r * 1.32)}px sans-serif`;
      ctx.fillText('♪', bx, by + 0.5);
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

  _drawEffects(ctx, effects, theme) {
    for (const fx of effects) {
      const t = fx.age / fx.life;
      if (t >= 1) continue;
      ctx.save();

      if (fx.type === 'ring') {
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        const rad = this.cellSize * (0.18 + t * fx.maxRad);
        ctx.strokeStyle = fx.color;
        ctx.globalAlpha = (1 - t) * 0.85;
        ctx.lineWidth = (fx.lineWidth || 2.4) * (1 - t * 0.5);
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
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        const swayX = Math.sin(t * Math.PI * 2.5 + fx.phase) * 10;
        const riseY = -t * (36 + fx.tier * 10);
        const scale = 0.85 + Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * (0.28 + fx.tier * 0.08);
        ctx.translate(sx + swayX, sy + riseY);
        ctx.scale(scale, scale);
        ctx.globalAlpha = t < 0.7 ? 0.96 : (1 - t) / 0.3;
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
        const clampedX = Math.max(54, Math.min(this.cssWidth - 54, sx));
        const drawY = sy - t * 26;
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = t < 0.65 ? 0.98 : (1 - t) / 0.35;
        // 高对比度背景描边，彻底修复深色主题与重叠箭阵下浮字难以辨认的问题
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        ctx.strokeStyle = theme.isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(fx.text, clampedX, drawY);
        ctx.fillStyle = theme.isDark ? DARK_TEXT_REMAP[fx.color] || fx.color : fx.color;
        ctx.fillText(fx.text, clampedX, drawY);
      }

      ctx.restore();
    }
  }
}
