/**
 * 跨端通用 Canvas 2D 渲染引擎 v2.2（极致箭阵美学版 · 兼容浏览器 HTML5 Canvas 与微信小程序 Canvas 2D）
 * 特性：
 *  - 5 大精致画纸主题 × 3 阶雅致墨色浓淡层次（相邻箭阵丝毫不混杂、极富东方画意）
 *  - 柔光剪影水墨底衬 + 极淡点阵（全图清空过程中轮廓始终优雅清晰）
 *  - 动态圆角拐弯 (`arcTo`) + 燕尾流线型雕塑箭头 + 蓝箭尾饰 + 柔纸微投影
 *  - 智能直段徽章锚点（五大机关徽章自动避开拐角与箭头，居中镶嵌于最长直段！）
 *  - 智能分色射线预览（绿线直出可飞 / 灰线精准止于首个阻挡格）
 *  - 丝滑相机缩放聚焦插值、拨弦发光丝带、弦光尾迹与高对比度描边浮字
 */

import { buildOccupancyGrid, checkArrowEscape, findFirstBlocker, getDirection, getHead, getRayCells } from './solver.js';

export const THEMES = {
  classic: {
    id: 'classic',
    name: '原版纯白',
    isDark: false,
    bg: '#FFFFFF',
    maskTint: 'rgba(59, 130, 246, 0.036)',
    dot: 'rgba(15, 23, 42, 0.06)',
    shadow: 'rgba(15, 23, 42, 0.085)',
    normal: '#262E3D',
    normalPalette: ['#1E293B', '#2B364A', '#3B485E'],
    normalHover: '#0F172A',
    blue: '#2563EB',
    blueGlow: 'rgba(37, 99, 235, 0.28)',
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
    chimeGlow: 'rgba(234, 179, 8, 0.38)',
    badgeBg: '#FFFFFF',
    strumColor: 'rgba(45, 133, 245, 0.55)',
  },
  paper: {
    id: 'paper',
    name: '暖纸墨韵',
    isDark: false,
    bg: '#FAF6EE',
    maskTint: 'rgba(120, 113, 108, 0.045)',
    dot: 'rgba(68, 64, 60, 0.075)',
    shadow: 'rgba(41, 37, 36, 0.09)',
    normal: '#292524',
    normalPalette: ['#231F1E', '#352E2A', '#4A403A'],
    normalHover: '#0C0A09',
    blue: '#2563EB',
    blueGlow: 'rgba(37, 99, 235, 0.24)',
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
    maskTint: 'rgba(13, 148, 136, 0.048)',
    dot: 'rgba(15, 118, 110, 0.085)',
    shadow: 'rgba(15, 76, 70, 0.085)',
    normal: '#1E3A3A',
    normalPalette: ['#153838', '#224948', '#2F5C5A'],
    normalHover: '#0F2929',
    blue: '#0284C7',
    blueGlow: 'rgba(2, 132, 199, 0.28)',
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
    chimeGlow: 'rgba(245, 158, 11, 0.38)',
    badgeBg: '#F2F9F6',
    strumColor: 'rgba(13, 148, 136, 0.55)',
  },
  sakura: {
    id: 'sakura',
    name: '暮樱晚霞',
    isDark: false,
    bg: '#FFF6F8',
    maskTint: 'rgba(219, 39, 119, 0.04)',
    dot: 'rgba(190, 24, 93, 0.075)',
    shadow: 'rgba(88, 28, 65, 0.08)',
    normal: '#3B2838',
    normalPalette: ['#331E30', '#482B42', '#5C3955'],
    normalHover: '#1F111E',
    blue: '#2563EB',
    blueGlow: 'rgba(37, 99, 235, 0.26)',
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
    maskTint: 'rgba(56, 189, 248, 0.055)',
    dot: 'rgba(148, 163, 184, 0.14)',
    shadow: 'rgba(0, 0, 0, 0.35)',
    normal: '#E2E8F0',
    normalPalette: ['#F1F5F9', '#CBD5E1', '#B6C6DC'],
    normalHover: '#FFFFFF',
    blue: '#38BDF8',
    blueGlow: 'rgba(56, 189, 248, 0.42)',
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
  amber: {
    id: 'amber',
    name: '鎏金古卷',
    isDark: false,
    bg: '#FDF6E3',
    maskTint: 'rgba(180, 83, 9, 0.05)',
    dot: 'rgba(146, 64, 14, 0.085)',
    shadow: 'rgba(92, 45, 10, 0.1)',
    normal: '#451A03',
    normalPalette: ['#451A03', '#6B2F0B', '#7C3E18'],
    normalHover: '#290E02',
    blue: '#B45309',
    blueGlow: 'rgba(217, 119, 6, 0.34)',
    blockedFlash: '#DC2626',
    blockerFlash: '#EA580C',
    hintGlow: '#059669',
    sightline: 'rgba(180, 83, 9, 0.28)',
    key: '#D97706',
    lock: '#78350F',
    ice: '#0284C7',
    iceShell: 'rgba(56, 189, 248, 0.32)',
    bomb: '#DC2626',
    twin: '#7C3AED',
    twinTether: 'rgba(124, 58, 237, 0.34)',
    chime: '#CA8A04',
    chimeGlow: 'rgba(234, 179, 8, 0.42)',
    badgeBg: '#FDF6E3',
    strumColor: 'rgba(217, 119, 6, 0.56)',
  },
  bamboo: {
    id: 'bamboo',
    name: '墨竹竹简',
    isDark: false,
    bg: '#EFF5EC',
    maskTint: 'rgba(21, 128, 61, 0.05)',
    dot: 'rgba(22, 101, 52, 0.085)',
    shadow: 'rgba(20, 83, 45, 0.09)',
    normal: '#14532D',
    normalPalette: ['#14532D', '#1F6339', '#2E7347'],
    normalHover: '#052E16',
    blue: '#0D9488',
    blueGlow: 'rgba(13, 148, 136, 0.32)',
    blockedFlash: '#E11D48',
    blockerFlash: '#EA580C',
    hintGlow: '#16A34A',
    sightline: 'rgba(22, 163, 74, 0.28)',
    key: '#D97706',
    lock: '#92400E',
    ice: '#0284C7',
    iceShell: 'rgba(56, 189, 248, 0.32)',
    bomb: '#DC2626',
    twin: '#7C3AED',
    twinTether: 'rgba(124, 58, 237, 0.32)',
    chime: '#CA8A04',
    chimeGlow: 'rgba(234, 179, 8, 0.38)',
    badgeBg: '#EFF5EC',
    strumColor: 'rgba(22, 163, 74, 0.55)',
  },
  starry: {
    id: 'starry',
    name: '星海乐章',
    isDark: true,
    bg: '#13102B',
    maskTint: 'rgba(167, 139, 250, 0.065)',
    dot: 'rgba(196, 181, 253, 0.16)',
    shadow: 'rgba(0, 0, 0, 0.42)',
    normal: '#E9D5FF',
    normalPalette: ['#F3E8FF', '#DDD6FE', '#C4B5FD'],
    normalHover: '#FFFFFF',
    blue: '#38BDF8',
    blueGlow: 'rgba(56, 189, 248, 0.48)',
    blockedFlash: '#FB7185',
    blockerFlash: '#FB923C',
    hintGlow: '#34D399',
    sightline: 'rgba(167, 139, 250, 0.36)',
    key: '#FBBF24',
    lock: '#F59E0B',
    ice: '#67E8F9',
    iceShell: 'rgba(103, 232, 249, 0.34)',
    bomb: '#F87171',
    twin: '#C084FC',
    twinTether: 'rgba(192, 132, 252, 0.44)',
    chime: '#FDE047',
    chimeGlow: 'rgba(250, 204, 21, 0.52)',
    badgeBg: '#13102B',
    strumColor: 'rgba(192, 132, 252, 0.65)',
  },
  celadon: {
    id: 'celadon',
    name: '沧浪青瓷',
    isDark: false,
    bg: '#EAF5F4',
    maskTint: 'rgba(14, 116, 144, 0.055)',
    dot: 'rgba(15, 118, 110, 0.09)',
    shadow: 'rgba(15, 76, 82, 0.09)',
    normal: '#134E4A',
    normalPalette: ['#115E59', '#1D6B68', '#2A7B78'],
    normalHover: '#042F2E',
    blue: '#0284C7',
    blueGlow: 'rgba(14, 165, 233, 0.34)',
    blockedFlash: '#E11D48',
    blockerFlash: '#EA580C',
    hintGlow: '#059669',
    sightline: 'rgba(14, 116, 144, 0.3)',
    key: '#D97706',
    lock: '#92400E',
    ice: '#0369A1',
    iceShell: 'rgba(56, 189, 248, 0.34)',
    bomb: '#DC2626',
    twin: '#7C3AED',
    twinTether: 'rgba(124, 58, 237, 0.34)',
    chime: '#CA8A04',
    chimeGlow: 'rgba(234, 179, 8, 0.42)',
    badgeBg: '#EAF5F4',
    strumColor: 'rgba(14, 165, 233, 0.56)',
  },
  crimson_gold: {
    id: 'crimson_gold',
    name: '王者鎏金',
    isDark: true,
    bg: '#1B0D14',
    maskTint: 'rgba(245, 158, 11, 0.075)',
    dot: 'rgba(253, 224, 71, 0.14)',
    shadow: 'rgba(0, 0, 0, 0.45)',
    normal: '#FEF3C7',
    normalPalette: ['#FEF3C7', '#FDE68A', '#FCD34D'],
    normalHover: '#FFFFFF',
    blue: '#F59E0B',
    blueGlow: 'rgba(251, 191, 36, 0.52)',
    blockedFlash: '#FB7185',
    blockerFlash: '#FB923C',
    hintGlow: '#34D399',
    sightline: 'rgba(251, 191, 36, 0.36)',
    key: '#FDE047',
    lock: '#F59E0B',
    ice: '#67E8F9',
    iceShell: 'rgba(103, 232, 249, 0.34)',
    bomb: '#F87171',
    twin: '#F472B6',
    twinTether: 'rgba(244, 114, 182, 0.42)',
    chime: '#FEF08A',
    chimeGlow: 'rgba(253, 224, 71, 0.55)',
    badgeBg: '#1B0D14',
    strumColor: 'rgba(251, 191, 36, 0.68)',
  },
};

export const ARROW_SKINS = {
  classic: { id: 'classic', name: '经典素墨', accent: null, trail: null, tailBead: false },
  gold: { id: 'gold', name: '鎏金镶边', accent: '#F59E0B', trail: '#FBBF24', tailBead: true },
  neon: { id: 'neon', name: '霓虹流光', accent: '#06B6D4', trail: '#38BDF8', tailBead: true },
  jade_blade: { id: 'jade_blade', name: '青韵玉锋', accent: '#10B981', trail: '#34D399', tailBead: true },
  starlight: { id: 'starlight', name: '星尘羽箭', accent: '#A855F7', trail: '#C084FC', tailBead: true },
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

/** 精简共线中间节点，让圆角 `arcTo` 仅作用于真正 90° 拐角且长直段丝滑笔直 */
function simplifyCollinear(pts) {
  if (pts.length <= 2) return pts;
  const out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = out[out.length - 1];
    const b = pts[i];
    const c = pts[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 1e-4) {
      out.push(b);
    }
  }
  const last = pts[pts.length - 1];
  const prev = out[out.length - 1];
  if (Math.hypot(last[0] - prev[0], last[1] - prev[1]) > 1e-4) {
    out.push(last);
  }
  return out;
}

/** 计算机关徽章在箭身上的最佳直段锚点参数 s（自动避开 90° 拐角与箭头尖端！） */
function findBestBadgeOffset(cells) {
  const L = cells.length - 1;
  if (L <= 1) return L * 0.38;

  // 合并成若干直段 [startIdx, endIdx]
  let bestStart = 0;
  let bestEnd = 1;
  let bestScore = -1;
  let segStart = 0;
  let prevDx = Math.sign(cells[1][0] - cells[0][0]);
  let prevDy = Math.sign(cells[1][1] - cells[0][1]);

  const evalSeg = (s, e) => {
    const len = e - s;
    // 稍微避开最末段头部半格，优先长直段中点
    const effectiveEnd = e === L ? Math.max(s + 0.35, e - 0.55) : e;
    const effectiveLen = effectiveEnd - s;
    const mid = (s + effectiveEnd) * 0.5;
    const centerBias = 1 - Math.abs(mid / L - 0.45) * 0.35;
    const score = effectiveLen * centerBias + (len >= 2 ? 0.6 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestStart = s;
      bestEnd = effectiveEnd;
    }
  };

  for (let i = 1; i < L; i++) {
    const dx = Math.sign(cells[i + 1][0] - cells[i][0]);
    const dy = Math.sign(cells[i + 1][1] - cells[i][1]);
    if (dx !== prevDx || dy !== prevDy) {
      evalSeg(segStart, i);
      segStart = i;
      prevDx = dx;
      prevDy = dy;
    }
  }
  evalSeg(segStart, L);
  return (bestStart + bestEnd) * 0.5;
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
    this.colorblindMode = false;
    // ♿ 减少动效（跟随系统 prefers-reduced-motion）：关闭屏幕震动、彩纸减量
    this.reduceMotion = false;
    this.arrowSkin = ARROW_SKINS.classic;
    this._backdropCache = { canvas: null, key: '' };
    this._sightlineCache = { key: '', items: [] };
    this._scratchActiveArrows = [];
    this._scratchDrawOrder = [];
    this._scratchById = new Map();
    this._scratchDrawnPairs = new Set();
    this._scratchHintId = null;
    this._scratchHoverId = null;
    this._compareDrawOrder = (a, b) => {
      const ra = this._arrowDrawRank(a);
      const rb = this._arrowDrawRank(b);
      return ra - rb;
    };
  }

  _arrowDrawRank(x) {
    if (x.state === 'exiting') return 5;
    if (x.state === 'bouncing') return 4;
    if (x.kind === 'blue') return 3;
    if (x.id === this._scratchHintId || x.id === this._scratchHoverId) return 2;
    if (x.kind !== 'normal') return 1;
    return 0;
  }

  setColorblindMode(enabled) {
    this.colorblindMode = Boolean(enabled);
  }

  setArrowSkin(skinId) {
    this.arrowSkin = ARROW_SKINS[skinId] || ARROW_SKINS.classic;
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
    if (this.reduceMotion) return;
    this.shakeAmp = amp;
    this.shakeTime = duration;
  }

  setReduceMotion(enabled) {
    this.reduceMotion = Boolean(enabled);
    if (this.reduceMotion) this.shakeTime = 0;
  }

  /**
   * 画面「视图签名」：相机 / 尺寸 / 主题 / 箭肤 / 色弱模式任一变化都会改变签名，
   * 引擎据此在空闲节流期间也能立刻重绘（拖拽平移、缩放、换主题零延迟）。
   */
  getViewSignature() {
    return `${this.zoom}|${this.panX}|${this.panY}|${this.cssWidth}|${this.cssHeight}|${this.dpr}|${this.theme?.bg}|${this.arrowSkin?.id || ''}|${this.colorblindMode ? 1 : 0}|${this.targetZoom == null ? 0 : 1}|${this.shakeTime > 0 ? 1 : 0}`;
  }

  setViewport(cssWidth, cssHeight, dpr = 1, boardW = 19, boardH = 17) {
    this.dpr = Math.min(dpr || 1, 2.5);
    this.cssWidth = Math.max(240, Math.floor(cssWidth));
    this.cssHeight = Math.max(210, Math.floor(cssHeight));
    if (this.canvas) {
      this.canvas.width = Math.floor(this.cssWidth * this.dpr);
      this.canvas.height = Math.floor(this.cssHeight * this.dpr);
    }
    this.computeLayout(boardW, boardH);
  }

  computeLayout(boardW, boardH) {
    // 紧凑水平安全留白，让竖屏手机上高关大棋盘在 100% 全览视角下依然清晰舒适、绝不裁切边缘！
    const padX = Math.max(8, this.cssWidth * 0.022);
    const padTop = Math.max(8, this.cssHeight * 0.024);
    const padBottom = Math.max(30, this.cssHeight * 0.082);
    const availW = this.cssWidth - padX * 2;
    const availH = this.cssHeight - padTop - padBottom;

    this.baseCell = Math.min(availW / boardW, availH / boardH);
    this.cellSize = this.baseCell * this.zoom;

    const totalW = boardW * this.cellSize;
    const totalH = boardH * this.cellSize;
    this.originX = (this.cssWidth - totalW) * 0.5 + this.panX;
    this.originY = padTop + (availH - totalH) * 0.42 + this.panY;
  }

  resetCamera(boardW, boardH) {
    this.stopCameraAnim();
    // 始终以 100% 完整全览视角入场，绝不自动放大裁切左右箭头！玩家可随时双指捏合或点击「缩放」局部放大查看。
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

  hitTestLocal(localX, localY, arrows, tolerance = 0.5) {
    const effTol = this.cellSize < 17 ? Math.max(tolerance, 0.55) : tolerance;
    const [gx, gy] = this.screenToGrid(localX, localY);
    let bestArrow = null;
    let bestDist = effTol;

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

    // 音律狂想 / 和声 / 音律乐章：轻量 4 边线性渐变脉动光晕（替代全屏 createRadialGradient，低端机 60fps 丝滑！）
    const beatPulse = state.isConcert ? Math.max(0, 1 - (state.beatPhase || 0) * 2.8) : 0;
    const hitPulse = Math.max(0, Math.min(1, state.musicPulse || 0));
    if (state.musicTier >= 2 || beatPulse > 0.05 || hitPulse > 0.12) {
      this._drawEdgePulseVignette(ctx, state, nowSec, beatPulse, hitPulse);
    }

    // 音律乐章真节奏落点环（视觉化显示 PERFECT / GOOD 踩拍时机！）
    if (state.isConcert && state.status === 'playing') {
      const cx = this.cssWidth - 26;
      const cy = 22;
      const targetR = 10;
      const phase = state.beatPhase || 0;
      const shrinkR = targetR + (1 - phase) * 18;
      const nearBeat = Math.min(phase, 1 - phase) <= 0.14;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
      ctx.fillStyle = nearBeat ? 'rgba(236, 72, 153, 0.22)' : 'rgba(148, 163, 184, 0.12)';
      ctx.fill();
      ctx.lineWidth = nearBeat ? 2.4 : 1.6;
      ctx.strokeStyle = nearBeat ? '#EC4899' : '#94A3B8';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, shrinkR, 0, Math.PI * 2);
      ctx.lineWidth = 2;
      ctx.strokeStyle = `rgba(236, 72, 153, ${(0.25 + phase * 0.7).toFixed(2)})`;
      ctx.stroke();

      ctx.fillStyle = nearBeat ? '#EC4899' : '#64748B';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('♪', cx, cy + 0.5);
      ctx.restore();
    }

    // 微震动
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime / 0.2;
      const ox = (Math.random() * 2 - 1) * this.shakeAmp * decay;
      const oy = (Math.random() * 2 - 1) * this.shakeAmp * decay;
      ctx.translate(ox, oy);
    }

    // 柔光剪影水墨底衬 + 极淡格点（勾勒出高级画作般的剪影轮廓！）
    if (state.maskGrid) {
      this._drawSilhouetteBackdrop(ctx, state.maskGrid, state.width, state.height, theme);
    }

    const activeArrows = this._scratchActiveArrows;
    activeArrows.length = 0;
    const allArrows = state.arrows;
    for (let i = 0; i < allArrows.length; i++) {
      const a = allArrows[i];
      if (a.state !== 'gone') activeArrows.push(a);
    }
    const denseBoard = activeArrows.length > 35;

    // 1. 智能分色射线预览 & 提示引导线
    if (state.showSightlines) {
      this._drawAllSightlines(
        ctx,
        activeArrows,
        state.width,
        state.height,
        theme,
        state.boardRevision || 0,
        state.moves || 0
      );
    }
    if (state.hintArrowId != null) {
      let hintArrow = null;
      for (let i = 0; i < activeArrows.length; i++) {
        const a = activeArrows[i];
        if (a.id === state.hintArrowId && a.state === 'idle') {
          hintArrow = a;
          break;
        }
      }
      if (hintArrow) {
        this._drawHintRay(ctx, hintArrow, state.width, state.height, nowSec, theme);
      }
    }

    // 1.5 👆 长按预览：飞行路线（畅通绿 / 被挡红）
    if (state.preview && state.status === 'playing') {
      this._drawArrowPreview(ctx, state.preview, activeArrows, state.width, state.height, nowSec, false);
    }

    // 2. 双子 / 钥匙连接线
    this._drawSpecialLinks(ctx, activeArrows, state.hoveredId, nowSec, theme);

    // 3. 按层级绘制雕塑圆角箭头（复用暂存数组与比较器，杜绝每帧 GC 抖动）
    const drawOrder = this._scratchDrawOrder;
    drawOrder.length = activeArrows.length;
    for (let i = 0; i < activeArrows.length; i++) {
      drawOrder[i] = activeArrows[i];
    }
    this._scratchHintId = state.hintArrowId;
    this._scratchHoverId = state.hoveredId;
    drawOrder.sort(this._compareDrawOrder);

    for (let i = 0; i < drawOrder.length; i++) {
      this._drawArrow(ctx, drawOrder[i], state, nowSec, theme, denseBoard);
    }

    // 3.2 长按预览：挡路点红圈置于箭头之上，一眼看清「是谁挡住了我」
    if (state.preview && state.status === 'playing') {
      this._drawArrowPreview(ctx, state.preview, activeArrows, state.width, state.height, nowSec, true);
    }

    // 3.5 新手前 2 关呼吸光环 / 拨弦流光引导
    if (state.status === 'playing' && state.onboardingGuide && state.onboardingGuide.arrowId != null) {
      this._drawOnboardingGuide(ctx, state.onboardingGuide, activeArrows, nowSec, theme);
    }

    // 4. 拨弦扫箭发光丝带
    if (state.strumTrail && state.strumTrail.length >= 2) {
      this._drawStrumTrail(ctx, state.strumTrail, theme);
    }

    // 5. 特效层
    this._drawEffects(ctx, state.effects, theme);

    // 6. 放大平移时的边缘溢出提示（提醒视野外仍有箭阵，避免盲点误判！）
    this._drawViewportEdgeHints(ctx, state, theme);

    ctx.restore();
  }

  _drawViewportEdgeHints(ctx, state, theme) {
    if (this.zoom <= 1.03) return;
    const totalW = state.width * this.cellSize;
    const totalH = state.height * this.cellSize;
    const leftOut = this.originX < -4;
    const rightOut = this.originX + totalW > this.cssWidth + 4;
    const topOut = this.originY < -4;
    const bottomOut = this.originY + totalH > this.cssHeight + 4;
    if (!leftOut && !rightOut && !topOut && !bottomOut) return;

    const edgeColor = theme.isDark ? 'rgba(56, 189, 248, 0.28)' : 'rgba(37, 99, 235, 0.22)';
    const chevColor = theme.isDark ? 'rgba(226, 232, 240, 0.78)' : 'rgba(37, 99, 235, 0.78)';
    ctx.save();
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (leftOut) {
      const g = ctx.createLinearGradient(0, 0, 14, 0);
      g.addColorStop(0, edgeColor);
      g.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 14, this.cssHeight);
      ctx.fillStyle = chevColor;
      ctx.fillText('‹', 7, this.cssHeight * 0.5);
    }
    if (rightOut) {
      const g = ctx.createLinearGradient(this.cssWidth, 0, this.cssWidth - 14, 0);
      g.addColorStop(0, edgeColor);
      g.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(this.cssWidth - 14, 0, 14, this.cssHeight);
      ctx.fillStyle = chevColor;
      ctx.fillText('›', this.cssWidth - 7, this.cssHeight * 0.5);
    }
    if (topOut) {
      const g = ctx.createLinearGradient(0, 0, 0, 12);
      g.addColorStop(0, edgeColor);
      g.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, this.cssWidth, 12);
    }
    if (bottomOut) {
      const g = ctx.createLinearGradient(0, this.cssHeight, 0, this.cssHeight - 12);
      g.addColorStop(0, edgeColor);
      g.addColorStop(1, 'rgba(37, 99, 235, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, this.cssHeight - 12, this.cssWidth, 12);
    }
    ctx.restore();
  }

  _drawEdgePulseVignette(ctx, state, nowSec, beatPulse, hitPulse) {
    const isFever = state.musicTier >= 3;
    const isHarmony = state.musicTier >= 2;
    let rgb = '59, 130, 246';
    let alpha = 0;

    if (isFever) {
      rgb = '245, 158, 11';
      alpha = 0.14 + Math.sin(nowSec * 5.2) * 0.04 + hitPulse * 0.08;
    } else if (state.isConcert && beatPulse > 0.05) {
      rgb = '236, 72, 153';
      alpha = beatPulse * 0.14 + (isHarmony ? 0.05 : 0);
    } else if (isHarmony) {
      rgb = '59, 130, 246';
      alpha = 0.09 + Math.sin(nowSec * 4.5) * 0.03 + hitPulse * 0.05;
    } else {
      rgb = state.isConcert ? '236, 72, 153' : '59, 130, 246';
      alpha = hitPulse * 0.09;
    }

    alpha = Math.max(0, Math.min(0.28, alpha));
    if (alpha <= 0.01) return;

    const w = this.cssWidth;
    const h = this.cssHeight;
    const edge = Math.max(18, Math.min(34, Math.min(w, h) * 0.08));
    const c0 = `rgba(${rgb}, ${alpha.toFixed(3)})`;
    const c1 = `rgba(${rgb}, 0)`;

    ctx.save();
    const gTop = ctx.createLinearGradient(0, 0, 0, edge);
    gTop.addColorStop(0, c0);
    gTop.addColorStop(1, c1);
    ctx.fillStyle = gTop;
    ctx.fillRect(0, 0, w, edge);

    const gBot = ctx.createLinearGradient(0, h, 0, h - edge);
    gBot.addColorStop(0, c0);
    gBot.addColorStop(1, c1);
    ctx.fillStyle = gBot;
    ctx.fillRect(0, h - edge, w, edge);

    const gLeft = ctx.createLinearGradient(0, 0, edge, 0);
    gLeft.addColorStop(0, c0);
    gLeft.addColorStop(1, c1);
    ctx.fillStyle = gLeft;
    ctx.fillRect(0, 0, edge, h);

    const gRight = ctx.createLinearGradient(w, 0, w - edge, 0);
    gRight.addColorStop(0, c0);
    gRight.addColorStop(1, c1);
    ctx.fillStyle = gRight;
    ctx.fillRect(w - edge, 0, edge, h);
    ctx.restore();
  }

  _createOffscreenCanvas() {
    try {
      if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
        return document.createElement('canvas');
      }
      if (typeof wx !== 'undefined' && typeof wx.createCanvas === 'function') {
        return wx.createCanvas();
      }
    } catch {}
    return null;
  }

  _paintSilhouetteBackdropDirect(ctx, maskGrid, width, height, theme) {
    const cs = this.cellSize;
    const pad = cs * 0.08;
    const cellW = cs + pad * 2;
    const rad = Math.min(6, cs * 0.24);
    const r = Math.max(0, Math.min(rad, cellW * 0.5));

    // 单 Path 合批绘制全部柔光剪影底衬块（纯 moveTo + arcTo 实现，兼容旧版 Chromium / 微信小游戏开发者工具，且消除邻格叠色缝隙！）
    ctx.save();
    ctx.fillStyle = theme.maskTint || 'rgba(59, 130, 246, 0.035)';
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const ry = this.originY + y * cs - pad;
      for (let x = 0; x < width; x++) {
        if (!maskGrid[rowOff + x]) continue;
        const rx = this.originX + x * cs - pad;
        if (r > 0.5) {
          ctx.moveTo(rx + r, ry);
          ctx.arcTo(rx + cellW, ry, rx + cellW, ry + cellW, r);
          ctx.arcTo(rx + cellW, ry + cellW, rx, ry + cellW, r);
          ctx.arcTo(rx, ry + cellW, rx, ry, r);
          ctx.arcTo(rx, ry, rx + cellW, ry, r);
          ctx.closePath();
        } else {
          ctx.rect(rx, ry, cellW, cellW);
        }
      }
    }
    ctx.fill();

    // 单 Path 合批绘制全部精致网格微点（300+ draw calls 降为 1 次 fill！）
    ctx.fillStyle = theme.dot;
    const dotR = Math.max(0.95, Math.min(1.45, cs * 0.055));
    ctx.beginPath();
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      const py = this.originY + (y + 0.5) * cs;
      for (let x = 0; x < width; x++) {
        if (!maskGrid[rowOff + x]) continue;
        const px = this.originX + (x + 0.5) * cs;
        ctx.moveTo(px + dotR, py);
        ctx.arc(px, py, dotR, 0, Math.PI * 2);
      }
    }
    ctx.fill();
    ctx.restore();
  }

  _drawSilhouetteBackdrop(ctx, maskGrid, width, height, theme) {
    const isSteadyCamera =
      Math.abs(this.zoom - 1) < 1e-4 &&
      Math.abs(this.panX) < 0.5 &&
      Math.abs(this.panY) < 0.5;

    if (isSteadyCamera && typeof ctx.drawImage === 'function') {
      if (!maskGrid._cacheId) {
        this._maskSeq = (this._maskSeq || 0) + 1;
        maskGrid._cacheId = this._maskSeq;
      }
      const cacheKey = `${maskGrid._cacheId}:${width}x${height}:${theme.id}:${this.cssWidth}x${this.cssHeight}:${this.dpr}:${Math.round(this.originX * 10)}:${Math.round(this.originY * 10)}:${Math.round(this.cellSize * 10)}`;
      if (this._backdropCache.key !== cacheKey) {
        const off = this._backdropCache.canvas || this._createOffscreenCanvas();
        if (off) {
          const bw = Math.max(1, Math.floor(this.cssWidth * this.dpr));
          const bh = Math.max(1, Math.floor(this.cssHeight * this.dpr));
          if (off.width !== bw) off.width = bw;
          if (off.height !== bh) off.height = bh;
          const offCtx = off.getContext ? off.getContext('2d') : null;
          if (offCtx) {
            offCtx.save();
            offCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            offCtx.clearRect(0, 0, this.cssWidth, this.cssHeight);
            this._paintSilhouetteBackdropDirect(offCtx, maskGrid, width, height, theme);
            offCtx.restore();
            this._backdropCache.canvas = off;
            this._backdropCache.key = cacheKey;
          }
        }
      }
      if (this._backdropCache.canvas && this._backdropCache.key === cacheKey) {
        try {
          ctx.drawImage(this._backdropCache.canvas, 0, 0, this.cssWidth, this.cssHeight);
          return;
        } catch {}
      }
    }

    this._paintSilhouetteBackdropDirect(ctx, maskGrid, width, height, theme);
  }

  _drawOnboardingGuide(ctx, guide, activeArrows, nowSec, theme) {
    const arrow = activeArrows.find((a) => a.id === guide.arrowId && a.state === 'idle');
    if (!arrow) return;

    const [hx, hy] = getHead(arrow);
    const [dx, dy] = getDirection(arrow);

    if (guide.kind === 'tap') {
      const [sx, sy] = this.gridToScreen(hx + dx * 0.08, hy + dy * 0.08);
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 4.6);
      const rippleT = (nowSec * 0.95) % 1;
      const baseR = Math.max(10, this.cellSize * 0.52);

      ctx.save();
      // 外层扩散呼吸涟漪
      ctx.beginPath();
      ctx.arc(sx, sy, baseR * (0.9 + rippleT * 0.95), 0, Math.PI * 2);
      ctx.strokeStyle = theme.isDark ? '#34D399' : '#10B981';
      ctx.globalAlpha = (1 - rippleT) * 0.65;
      ctx.lineWidth = Math.max(1.8, this.cellSize * 0.08);
      ctx.stroke();

      // 内层柔光呼吸双环
      ctx.beginPath();
      ctx.arc(sx, sy, baseR * (0.72 + pulse * 0.14), 0, Math.PI * 2);
      ctx.fillStyle = theme.isDark ? 'rgba(52, 211, 153, 0.16)' : 'rgba(16, 185, 129, 0.14)';
      ctx.globalAlpha = 0.9;
      ctx.fill();
      ctx.lineWidth = Math.max(2.2, this.cellSize * 0.095);
      ctx.strokeStyle = theme.isDark ? '#6EE7B7' : '#059669';
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (guide.kind === 'strum') {
      const L = arrow.cells.length - 1;
      const trackPts = sliceArrowTrack(arrow.cells, dx, dy, 0, L + 0.65);
      const loopT = (nowSec % 1.2) / 1.2;
      const glideS = loopT * (L + 0.65);
      const tailS = Math.max(0, glideS - 0.9);
      const [gx, gy] = sampleArrowTrack(arrow.cells, dx, dy, glideS);
      const [sx, sy] = this.gridToScreen(gx, gy);
      const cyan = theme.isDark ? '#38BDF8' : '#0EA5E9';

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // 半透明青色虚线滑行轨迹
      ctx.strokeStyle = cyan;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = Math.max(2.4, this.cellSize * 0.13);
      ctx.setLineDash([this.cellSize * 0.24, this.cellSize * 0.18]);
      ctx.lineDashOffset = -nowSec * this.cellSize * 2.4;
      this._traceRoundedScreenPath(ctx, trackPts, false);
      ctx.stroke();
      ctx.setLineDash([]);

      // 沿箭头方向 1.2s 循环滑行的流光尾迹 + 滑动光点
      const tailPts = sliceArrowTrack(arrow.cells, dx, dy, tailS, glideS);
      if (tailPts.length >= 2) {
        ctx.strokeStyle = cyan;
        ctx.globalAlpha = 0.78;
        ctx.lineWidth = Math.max(3.6, this.cellSize * 0.2);
        this._traceRoundedScreenPath(ctx, tailPts, false);
        ctx.stroke();
      }

      const dotR = Math.max(4.5, this.cellSize * 0.22);
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = cyan;
      ctx.beginPath();
      ctx.arc(sx, sy, dotR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.96;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = cyan;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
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

  _drawAllSightlines(ctx, arrows, width, height, theme, boardRevision = 0, moveStep = 0) {
    let idleCount = 0;
    let bounceCount = 0;
    let iceSum = 0;
    let unlockSum = 0;
    let mistCount = 0;
    let idHash = 0;
    for (let i = 0; i < arrows.length; i++) {
      const a = arrows[i];
      if (a.state === 'idle' || a.state === 'bouncing') {
        if (a.state === 'idle') idleCount++;
        else bounceCount++;
        iceSum += a.iceCount || 0;
        if (a.keyUnlocked) unlockSum++;
        if (a.mistCovered) mistCount++;
        idHash = ((idHash * 31) + (a.id + 1)) | 0;
      }
    }

    const cacheKey = `${boardRevision}:${width}x${height}:${idleCount}:${bounceCount}:${iceSum}:${unlockSum}:${mistCount}:${moveStep & 1}:${idHash}`;
    if (this._sightlineCache.key !== cacheKey) {
      const activeIdle = arrows.filter((a) => a.state === 'idle' || a.state === 'bouncing');
      const occ = buildOccupancyGrid(activeIdle, width, height);
      const activeMap = new Map(activeIdle.map((a) => [a.id, a]));
      const items = [];

      for (const a of activeIdle) {
        if (a.state !== 'idle' || a.mistCovered) continue;
        const [hx, hy] = getHead(a);
        const [dx, dy] = getDirection(a);
        const check = checkArrowEscape(a, activeMap, occ, width, height, moveStep);
        if (check.ok) {
          const ray = getRayCells(a, width, height);
          items.push({
            ok: true,
            pierce: check.reason === 'pierce',
            sxG: hx + dx * 0.4,
            syG: hy + dy * 0.4,
            exG: hx + dx * (ray.length + 0.9),
            eyG: hy + dy * (ray.length + 0.9),
          });
        } else {
          const blocker = findFirstBlocker(a, occ, width, height);
          if (blocker.blocked && blocker.hitCell) {
            const stopDist = Math.max(0.42, blocker.gap + 0.72);
            items.push({
              ok: false,
              sxG: hx + dx * 0.4,
              syG: hy + dy * 0.4,
              exG: hx + dx * stopDist,
              eyG: hy + dy * stopDist,
            });
          } else if (check.reason === 'gate_closed') {
            items.push({
              ok: false,
              sxG: hx + dx * 0.4,
              syG: hy + dy * 0.4,
              exG: hx + dx * 0.95,
              eyG: hy + dy * 0.95,
            });
          }
        }
      }
      this._sightlineCache = { key: cacheKey, items };
    }

    const items = this._sightlineCache.items;
    if (items.length === 0) return;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.setLineDash([this.cellSize * 0.16, this.cellSize * 0.16]);

    // 合批绘制全部可飞绿线（1 次 stroke）
    ctx.strokeStyle = theme.isDark ? 'rgba(52, 211, 153, 0.48)' : 'rgba(16, 185, 129, 0.42)';
    ctx.lineWidth = Math.max(1.4, this.cellSize * 0.075);
    ctx.beginPath();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it.ok) continue;
      const [sx, sy] = this.gridToScreen(it.sxG, it.syG);
      const [ex, ey] = this.gridToScreen(it.exG, it.eyG);
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
    }
    ctx.stroke();

    // 合批绘制全部受阻灰线（1 次 stroke）
    ctx.strokeStyle = theme.isDark ? 'rgba(148, 163, 184, 0.24)' : 'rgba(100, 116, 139, 0.22)';
    ctx.lineWidth = Math.max(1, this.cellSize * 0.048);
    ctx.beginPath();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.ok) continue;
      const [sx, sy] = this.gridToScreen(it.sxG, it.syG);
      const [ex, ey] = this.gridToScreen(it.exG, it.eyG);
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
    }
    ctx.stroke();

    // 合批绘制全部受阻红点（1 次 fill）
    const stopR = Math.max(2, this.cellSize * 0.095);
    ctx.setLineDash([]);
    ctx.fillStyle = theme.isDark ? 'rgba(248, 113, 113, 0.55)' : 'rgba(239, 68, 68, 0.42)';
    ctx.beginPath();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.ok) continue;
      const [ex, ey] = this.gridToScreen(it.exG, it.eyG);
      ctx.moveTo(ex + stopR, ey);
      ctx.arc(ex, ey, stopR, 0, Math.PI * 2);
    }
    ctx.fill();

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
    ctx.globalAlpha = 0.48 + Math.sin(nowSec * 6) * 0.18;
    ctx.lineWidth = Math.max(2.2, this.cellSize * 0.115);
    ctx.setLineDash([this.cellSize * 0.25, this.cellSize * 0.2]);
    ctx.lineDashOffset = -nowSec * this.cellSize * 2.2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 长按预览绘制：overlay=false 画路线（箭头层之下），overlay=true 画挡路圈与终点标记（箭头层之上）
   */
  _drawArrowPreview(ctx, preview, activeArrows, width, height, nowSec, overlay) {
    const arrow = activeArrows.find((a) => a.id === preview.arrowId && a.state === 'idle');
    if (!arrow) return;
    const okColor = '#10B981';
    const badColor = '#EF4444';
    const drawRay = (a, hitCell, color) => {
      const [hx, hy] = getHead(a);
      const [dx, dy] = getDirection(a);
      const len = hitCell ? Math.abs(hitCell[0] - hx) + Math.abs(hitCell[1] - hy) - 0.45 : getRayCells(a, width, height).length + 1.1;
      const [sx, sy] = this.gridToScreen(hx + dx * 0.4, hy + dy * 0.4);
      const [ex, ey] = this.gridToScreen(hx + dx * len, hy + dy * len);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = Math.max(2.4, this.cellSize * 0.14);
      ctx.lineCap = 'round';
      ctx.setLineDash([this.cellSize * 0.28, this.cellSize * 0.18]);
      ctx.lineDashOffset = -nowSec * this.cellSize * 2.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.restore();
      return [ex, ey];
    };
    if (!overlay) {
      if (arrow.mistCovered) return;
      if (preview.reason === 'blocked' || preview.reason === 'ok') {
        drawRay(arrow, preview.reason === 'blocked' ? preview.hitCell : null, preview.ok ? okColor : badColor);
      } else if (preview.reason === 'pierce') {
        drawRay(arrow, null, '#F59E0B');
      } else if (preview.reason === 'twin_blocked' && preview.twinId != null) {
        const twin = activeArrows.find((a) => a.id === preview.twinId);
        drawRay(arrow, null, okColor);
        if (twin) drawRay(twin, preview.hitCell, badColor);
      }
      return;
    }
    // 覆盖层：挡路点脉冲红圈 / 穿云金环 / 闸门红圈 / 迷雾提示圈
    const r = this.cellSize * (0.42 + Math.sin(nowSec * 7) * 0.05);
    ctx.save();
    if (arrow.mistCovered) {
      const mid = arrow.cells[Math.floor(arrow.cells.length / 2)];
      const [cx, cy] = this.gridToScreen(mid[0], mid[1]);
      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = Math.max(2, this.cellSize * 0.09);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (preview.reason === 'pierce' && preview.hitCell) {
      const [cx, cy] = this.gridToScreen(preview.hitCell[0], preview.hitCell[1]);
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = Math.max(2.2, this.cellSize * 0.11);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.18)';
      ctx.fill();
    } else if (preview.hitCell) {
      const [cx, cy] = this.gridToScreen(preview.hitCell[0], preview.hitCell[1]);
      ctx.strokeStyle = badColor;
      ctx.lineWidth = Math.max(2, this.cellSize * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
      ctx.fill();
    } else if (preview.ok) {
      const [hx, hy] = getHead(arrow);
      const [cx, cy] = this.gridToScreen(hx, hy);
      ctx.strokeStyle = okColor;
      ctx.lineWidth = Math.max(2, this.cellSize * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else if (preview.reason === 'gate_closed') {
      const [hx, hy] = getHead(arrow);
      const [cx, cy] = this.gridToScreen(hx, hy);
      ctx.strokeStyle = '#F43F5E';
      ctx.lineWidth = Math.max(2, this.cellSize * 0.1);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // 冰封 / 上锁：在箭头处画灰色禁止圈
      const [hx, hy] = getHead(arrow);
      const [cx, cy] = this.gridToScreen(hx, hy);
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = Math.max(2, this.cellSize * 0.09);
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.moveTo(cx - r * 0.7, cy + r * 0.7);
      ctx.lineTo(cx + r * 0.7, cy - r * 0.7);
      ctx.stroke();
    }
    ctx.restore();
  }

  _drawSpecialLinks(ctx, arrows, hoveredId, nowSec, theme) {
    let hasPaired = false;
    for (let i = 0; i < arrows.length; i++) {
      if (arrows[i].state === 'idle' && arrows[i].pairId != null) {
        hasPaired = true;
        break;
      }
    }
    if (!hasPaired) return;

    const byId = this._scratchById;
    byId.clear();
    for (let i = 0; i < arrows.length; i++) {
      byId.set(arrows[i].id, arrows[i]);
    }
    const drawnPairs = this._scratchDrawnPairs;
    drawnPairs.clear();

    for (let i = 0; i < arrows.length; i++) {
      const a = arrows[i];
      if (a.state !== 'idle' || a.pairId == null) continue;
      const partner = byId.get(a.pairId);
      if (!partner || partner.state !== 'idle') continue;
      const lo = a.id < partner.id ? a.id : partner.id;
      const hi = a.id < partner.id ? partner.id : a.id;
      const key = lo * 100000 + hi;
      if (drawnPairs.has(key)) continue;
      drawnPairs.add(key);

      const isTwin = a.kind === 'twin';
      const isKeyLock = (a.kind === 'key' && partner.kind === 'lock') || (a.kind === 'lock' && partner.kind === 'key');
      const isPrism = a.kind === 'prism' || partner.kind === 'prism';
      if (!isTwin && !isKeyLock && !isPrism) continue;

      const isHovered = hoveredId === a.id || hoveredId === partner.id;
      if (isKeyLock && !isHovered) continue;

      const midA = a.cells[Math.floor(a.cells.length / 2)];
      const midB = partner.cells[Math.floor(partner.cells.length / 2)];
      const [ax, ay] = this.gridToScreen(midA[0], midA[1]);
      const [bx, by] = this.gridToScreen(midB[0], midB[1]);

      ctx.save();
      ctx.strokeStyle = isTwin
        ? theme.twinTether
        : isPrism
          ? isHovered
            ? 'rgba(20, 184, 166, 0.82)'
            : 'rgba(20, 184, 166, 0.34)'
          : 'rgba(217, 119, 6, 0.42)';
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
    const isFeverGuide =
      state.status === 'playing' &&
      arrow.state === 'idle' &&
      state.feverGuideId != null &&
      arrow.id === state.feverGuideId &&
      (state.feverGuideTimer || 0) > 0;
    const isReverseMode = state.toolMode === 'reverse';

    // 3 阶雅致墨色浓淡层次，让相邻折线与嵌套螺旋极易分辨、赏心悦目
    const palette = theme.normalPalette || [theme.normal];
    let color = palette[arrow.id % palette.length];
    let glowColor = null;
    let glowBlur = 0;
    let widthMul = 1;

    if (arrow.mistCovered) {
      color = theme.isDark ? '#64748B' : '#94A3B8';
      widthMul = 1.06;
    } else if (arrow.kind === 'blue') {
      color = theme.blue;
      glowColor = theme.blueGlow;
      glowBlur = 10;
      widthMul = 1.24;
    } else if (arrow.kind === 'key') {
      color = theme.key;
      glowColor = 'rgba(245, 158, 11, 0.28)';
      glowBlur = 7;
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
        glowColor = 'rgba(239, 68, 68, 0.48)';
        glowBlur = 8 + Math.sin(nowSec * 12) * 3;
      }
    } else if (arrow.kind === 'twin') {
      color = theme.twin;
      widthMul = 1.12;
    } else if (arrow.kind === 'chime') {
      color = theme.chime;
      glowColor = theme.chimeGlow;
      glowBlur = 8 + Math.sin(nowSec * 5) * 2.5;
      widthMul = 1.16;
    } else if (arrow.kind === 'pitch') {
      color = theme.isDark ? '#22D3EE' : '#0891B2';
      glowColor = 'rgba(6, 182, 212, 0.34)';
      glowBlur = 7 + Math.sin(nowSec * 5.5) * 2;
      widthMul = 1.14;
    } else if (arrow.kind === 'prism') {
      color = theme.isDark ? '#2DD4BF' : '#0D9488';
      glowColor = 'rgba(20, 184, 166, 0.36)';
      glowBlur = 7;
      widthMul = 1.14;
    } else if (arrow.kind === 'gate') {
      const phase = ((state.moves || 0) % 2 === 0) ? 'even' : 'odd';
      const gateOpen = Boolean(arrow.gateUnlocked) || phase === (arrow.gatePhase || 'even');
      color = gateOpen ? (theme.isDark ? '#34D399' : '#059669') : (theme.isDark ? '#FB7185' : '#9F1239');
      if (gateOpen) {
        glowColor = 'rgba(16, 185, 129, 0.34)';
        glowBlur = 6;
      }
      widthMul = 1.12;
    } else if (arrow.kind === 'pierce') {
      color = theme.isDark ? '#818CF8' : '#4F46E5';
      glowColor = 'rgba(245, 158, 11, 0.42)';
      glowBlur = 8 + Math.sin(nowSec * 6) * 2;
      widthMul = 1.18;
    }

    if (arrow.flashTimer > 0) {
      color = arrow.flashColor || theme.blockedFlash;
      glowColor = arrow.flashGlow || 'rgba(239, 68, 68, 0.48)';
      glowBlur = arrow.flashGlow ? 16 : 10;
      widthMul = arrow.flashGlow ? 1.34 : 1.26;
    } else if (isHint) {
      color = arrow.kind === 'blue' ? theme.blue : theme.hintGlow;
      glowColor = 'rgba(16, 185, 129, 0.58)';
      glowBlur = 11 + Math.sin(nowSec * 7) * 4;
      widthMul = 1.3;
    } else if (isHovered && arrow.state === 'idle') {
      if (isReverseMode) {
        color = '#8B5CF6';
        glowColor = 'rgba(139, 92, 246, 0.44)';
        glowBlur = 9;
        widthMul = 1.26;
      } else {
        if (arrow.kind === 'normal') color = theme.normalHover;
        glowColor = arrow.kind === 'blue' ? 'rgba(45, 133, 245, 0.42)' : 'rgba(59, 130, 246, 0.24)';
        glowBlur = 7;
        widthMul = Math.max(widthMul, 1.16);
      }
    } else if (isFeverGuide) {
      const fade = Math.min(1, (state.feverGuideTimer || 0) / 0.25);
      glowColor = `rgba(245, 158, 11, ${(0.55 * fade).toFixed(3)})`;
      glowBlur = (8 + Math.sin(nowSec * 9) * 2.5) * fade;
      widthMul = Math.max(widthMul, 1 + 0.16 * fade);
    }

    return { color, glowColor, glowBlur, widthMul, isHovered, isReverseMode };
  }

  _drawArrow(ctx, arrow, state, nowSec, theme, denseBoard = false) {
    const cells = arrow.cells;
    const L = cells.length - 1;
    const [dx, dy] = getDirection(arrow);
    const u = arrow.slideOffset || 0;
    // 更饱满舒展的矢量缎带线宽（随棋盘密度自适应）
    const baseStroke = Math.max(2.2, Math.min(4.4, this.cellSize * 0.18));
    const { color, glowColor, glowBlur, widthMul, isHovered, isReverseMode } = this._resolveArrowStyle(
      arrow,
      state,
      nowSec,
      theme
    );
    const strokeW = baseStroke * widthMul;

    let alpha = 1;
    if (state.enterAge != null && state.enterAge < 0.34 && arrow.state === 'idle') {
      const delay = (arrow.id % 12) * 0.012;
      alpha = Math.max(0.15, Math.min(1, (state.enterAge - delay) / 0.18));
    }
    if (arrow.state === 'exiting' && arrow.exitProgress != null && arrow.exitProgress > 0.72) {
      alpha = Math.max(0, 1 - (arrow.exitProgress - 0.72) / 0.28);
    }

    const tipInset = 0.18;
    const lineEnd = Math.max(u + 0.05, u + L - tipInset);
    let pts;
    let alreadySimplified = false;
    if (u === 0) {
      const headKey = `${cells[0][0]},${cells[0][1]}:${cells[L][0]},${cells[L][1]}:${cells.length}`;
      if (!arrow._simplifiedGrid || arrow._simplifiedHeadKey !== headKey) {
        arrow._simplifiedGrid = simplifyCollinear(sliceArrowTrack(cells, dx, dy, 0, lineEnd));
        arrow._simplifiedHeadKey = headKey;
      }
      pts = arrow._simplifiedGrid;
      alreadySimplified = true;
    } else {
      pts = sliceArrowTrack(cells, dx, dy, u, lineEnd);
    }
    const [headGx, headGy] = u === 0 ? cells[L] : sampleArrowTrack(cells, dx, dy, u + L);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 飞出弦光尾迹 + 方向速度流光丝（装备自定义箭头皮肤时呈现专属弦光尾色！）
    const skin = this.arrowSkin || ARROW_SKINS.classic;
    if (arrow.state === 'exiting' && u > 0.25) {
      const trailStart = Math.max(0, u - 2.8);
      const trailPts = sliceArrowTrack(cells, dx, dy, trailStart, u + 0.2);
      const trailColor = arrow.exitTrailColor || skin.trail || color;
      ctx.save();
      ctx.strokeStyle = trailColor;
      ctx.globalAlpha = alpha * 0.36;
      ctx.lineWidth = strokeW * 1.9;
      this._traceRoundedScreenPath(ctx, trailPts, false);
      ctx.stroke();

      // 方向速度流光细丝（双侧平行高亮流线，零 shadowBlur 高帧率）
      const streakStart = Math.max(0, u + L - 2.2);
      const streakEnd = u + L - 0.3;
      const [stx0, sty0] = sampleArrowTrack(cells, dx, dy, streakStart);
      const [stx1, sty1] = sampleArrowTrack(cells, dx, dy, streakEnd);
      const [s0x, s0y] = this.gridToScreen(stx0, sty0);
      const [s1x, s1y] = this.gridToScreen(stx1, sty1);
      const spx = -dy * strokeW * 0.95;
      const spy = dx * strokeW * 0.95;
      ctx.strokeStyle = theme.isDark ? '#FFFFFF' : trailColor;
      ctx.globalAlpha = alpha * 0.52;
      ctx.lineWidth = Math.max(1.1, strokeW * 0.34);
      ctx.beginPath();
      ctx.moveTo(s0x + spx, s0y + spy);
      ctx.lineTo(s1x + spx, s1y + spy);
      ctx.moveTo(s0x - spx, s0y - spy);
      ctx.lineTo(s1x - spx, s1y - spy);
      ctx.stroke();
      ctx.restore();
    }

    // 冰封晶体外壳 / 迷雾水墨云罩
    if (arrow.mistCovered) {
      ctx.save();
      ctx.strokeStyle = theme.isDark ? 'rgba(148, 163, 184, 0.34)' : 'rgba(148, 163, 184, 0.42)';
      ctx.lineWidth = strokeW * 2.75;
      this._traceRoundedScreenPath(ctx, pts, alreadySimplified);
      ctx.stroke();
      ctx.restore();
    } else if (arrow.kind === 'ice' && (arrow.iceCount || 0) > 0) {
      ctx.save();
      ctx.strokeStyle = theme.iceShell;
      ctx.lineWidth = strokeW * 2.85;
      this._traceRoundedScreenPath(ctx, pts, alreadySimplified);
      ctx.stroke();
      ctx.restore();
    }

    // 柔纸微投影或特效光晕（大棋盘 >35 箭时对普通无发光箭跳过 shadowBlur，大幅提升低端机帧率！）
    if (glowColor && glowBlur > 0) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = glowBlur;
      ctx.shadowOffsetY = 0;
    } else if (theme.shadow && !denseBoard) {
      ctx.shadowColor = theme.shadow;
      ctx.shadowBlur = 3;
      ctx.shadowOffsetY = 1.2;
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = strokeW;
    const gateClosed =
      !arrow.mistCovered &&
      arrow.kind === 'gate' &&
      !arrow.gateUnlocked &&
      (((state.moves || 0) % 2 === 0 ? 'even' : 'odd') !== (arrow.gatePhase || 'even'));
    if (arrow.mistCovered) {
      ctx.setLineDash([this.cellSize * 0.22, this.cellSize * 0.16]);
    } else if ((arrow.kind === 'lock' && !arrow.keyUnlocked) || gateClosed) {
      ctx.setLineDash([this.cellSize * 0.26, this.cellSize * 0.15]);
    } else if (this.colorblindMode && arrow.kind === 'bomb') {
      ctx.setLineDash([this.cellSize * 0.34, this.cellSize * 0.14, this.cellSize * 0.1, this.cellSize * 0.14]);
    } else if (this.colorblindMode && arrow.kind === 'twin') {
      ctx.setLineDash([this.cellSize * 0.14, this.cellSize * 0.12]);
    }
    this._traceRoundedScreenPath(ctx, pts, alreadySimplified);
    ctx.stroke();
    ctx.setLineDash([]);

    // 蓝色主箭尾端精致圆珠点饰（装备箭头皮肤时普通箭也带有细腻尾饰与高光点缀！）
    if ((arrow.kind === 'blue' || skin.tailBead) && pts.length >= 2) {
      const [tx, ty] = this.gridToScreen(pts[0][0], pts[0][1]);
      ctx.fillStyle = arrow.kind === 'blue' ? color : skin.accent || color;
      ctx.beginPath();
      ctx.arc(tx, ty, strokeW * (arrow.kind === 'blue' ? 0.68 : 0.48), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.badgeBg;
      ctx.beginPath();
      ctx.arc(tx, ty, strokeW * (arrow.kind === 'blue' ? 0.26 : 0.2), 0, Math.PI * 2);
      ctx.fill();
    }

    // 燕尾流线雕塑箭头（迷雾暗箭隐藏箭尖方向，改绘水墨圆珠待拨云见箭！）
    const [hx, hy] = this.gridToScreen(headGx, headGy);
    const tipLen = this.cellSize * (arrow.kind === 'blue' ? 0.38 : 0.33);
    const backLen = this.cellSize * (arrow.kind === 'blue' ? 0.24 : 0.22);
    const notchLen = backLen * 0.56;
    const wingHalf = this.cellSize * (arrow.kind === 'blue' ? 0.26 : 0.225);
    const px = -dy;
    const py = dx;

    ctx.fillStyle = color;
    if (arrow.mistCovered) {
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(3.2, strokeW * 0.85), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(hx + dx * tipLen, hy + dy * tipLen);
      ctx.lineTo(hx - dx * backLen + px * wingHalf, hy - dy * backLen + py * wingHalf);
      ctx.lineTo(hx - dx * notchLen, hy - dy * notchLen);
      ctx.lineTo(hx - dx * backLen - px * wingHalf, hy - dy * backLen - py * wingHalf);
      ctx.closePath();
      ctx.fill();
    }

    // 皮肤箭锋高光镶边（非经典素墨皮肤时绘制精致箭尖纹饰）
    if (skin.accent && arrow.kind === 'normal') {
      ctx.save();
      ctx.strokeStyle = skin.accent;
      ctx.lineWidth = Math.max(0.9, strokeW * 0.28);
      ctx.globalAlpha = alpha * 0.72;
      ctx.beginPath();
      ctx.moveTo(hx + dx * (tipLen * 0.78), hy + dy * (tipLen * 0.78));
      ctx.lineTo(hx - dx * (backLen * 0.65) + px * (wingHalf * 0.65), hy - dy * (backLen * 0.65) + py * (wingHalf * 0.65));
      ctx.moveTo(hx + dx * (tipLen * 0.78), hy + dy * (tipLen * 0.78));
      ctx.lineTo(hx - dx * (backLen * 0.65) - px * (wingHalf * 0.65), hy - dy * (backLen * 0.65) - py * (wingHalf * 0.65));
      ctx.stroke();
      ctx.restore();
    }

    // 反转模式下悬停实时预览尾部反转方向
    if (isReverseMode && isHovered && arrow.state === 'idle' && cells.length >= 2) {
      const [t0x, t0y] = cells[0];
      const [t1x, t1y] = cells[1];
      const rdx = Math.sign(t0x - t1x);
      const rdy = Math.sign(t0y - t1y);
      const [tx, ty] = this.gridToScreen(t0x, t0y);
      const rpx = -rdy;
      const rpy = rdx;
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = '#A855F7';
      ctx.beginPath();
      ctx.moveTo(tx + rdx * tipLen * 1.04, ty + rdy * tipLen * 1.04);
      ctx.lineTo(tx - rdx * backLen + rpx * wingHalf, ty - rdy * backLen + rpy * wingHalf);
      ctx.lineTo(tx - rdx * notchLen, ty - rdy * notchLen);
      ctx.lineTo(tx - rdx * backLen - rpx * wingHalf, ty - rdy * backLen - rpy * wingHalf);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    if (arrow.state !== 'exiting') {
      this._drawSpecialBadge(ctx, arrow, u, L, dx, dy, color, theme, state);
    }

    ctx.restore();
  }

  /** 动态圆角折线路径（所有 90° 拐角自适应弧度过渡，如建筑线条般丝滑舒展！） */
  _traceRoundedScreenPath(ctx, gridPts, alreadySimplified = false) {
    const clean = alreadySimplified ? gridPts : simplifyCollinear(gridPts);
    const n = clean.length;
    ctx.beginPath();
    if (n === 0) return;

    const screenPts = clean.map((p) => this.gridToScreen(p[0], p[1]));
    ctx.moveTo(screenPts[0][0], screenPts[0][1]);
    if (n === 2) {
      ctx.lineTo(screenPts[1][0], screenPts[1][1]);
      return;
    }

    const maxRad = this.cellSize * 0.3;
    for (let i = 1; i < n - 1; i++) {
      const [ax, ay] = screenPts[i - 1];
      const [bx, by] = screenPts[i];
      const [cx, cy] = screenPts[i + 1];
      const len1 = Math.hypot(bx - ax, by - ay);
      const len2 = Math.hypot(cx - bx, cy - by);
      const r = Math.min(maxRad, len1 * 0.44, len2 * 0.44);
      if (r > 0.8) {
        ctx.arcTo(bx, by, cx, cy, r);
      } else {
        ctx.lineTo(bx, by);
      }
    }
    ctx.lineTo(screenPts[n - 1][0], screenPts[n - 1][1]);
  }

  _drawSpecialBadge(ctx, arrow, u, L, dx, dy, color, theme, state = null) {
    const isMist = Boolean(arrow.mistCovered);
    const isIce = !isMist && arrow.kind === 'ice' && (arrow.iceCount || 0) > 0;
    const isLock = !isMist && arrow.kind === 'lock' && !arrow.keyUnlocked;
    const isKey = !isMist && arrow.kind === 'key';
    const isBomb = !isMist && arrow.kind === 'bomb';
    const isTwin = !isMist && arrow.kind === 'twin';
    const isChime = !isMist && arrow.kind === 'chime';
    const isPitch = !isMist && arrow.kind === 'pitch';
    const isPrism = !isMist && arrow.kind === 'prism';
    const isGate = !isMist && arrow.kind === 'gate';
    const isPierce = !isMist && arrow.kind === 'pierce';
    if (!isMist && !isIce && !isLock && !isKey && !isBomb && !isTwin && !isChime && !isPitch && !isPrism && !isGate && !isPierce) return;

    // 缓存最长直段锚点，确保机关徽章端正镶嵌于直段中心，绝不压在丑陋的拐角上！
    if (arrow._badgeAnchor == null || arrow._badgeAnchorLen !== arrow.cells.length) {
      arrow._badgeAnchor = findBestBadgeOffset(arrow.cells);
      arrow._badgeAnchorLen = arrow.cells.length;
    }
    const anchorS = u + arrow._badgeAnchor;
    const [mgx, mgy] = sampleArrowTrack(arrow.cells, dx, dy, anchorS);
    const [bx, by] = this.gridToScreen(mgx, mgy);
    const r = Math.max(6.4, Math.min(10.8, this.cellSize * 0.37));

    ctx.save();
    if (isTwin) {
      ctx.fillStyle = theme.badgeBg;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx, by - r * 0.88);
      ctx.lineTo(bx + r * 0.88, by);
      ctx.lineTo(bx, by + r * 0.88);
      ctx.lineTo(bx - r * 0.88, by);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(bx, by, r * 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const curMoves = state ? state.moves || 0 : 0;
    const gateOpen = isGate && (Boolean(arrow.gateUnlocked) || ((curMoves % 2 === 0 ? 'even' : 'odd') === (arrow.gatePhase || 'even')));

    ctx.fillStyle = isMist
      ? '#64748B'
      : isBomb
        ? '#DC2626'
        : isIce
          ? '#0284C7'
          : isChime
            ? '#EAB308'
            : isPitch
              ? '#0891B2'
              : isPrism
                ? '#0D9488'
                : isGate
                  ? gateOpen
                    ? '#059669'
                    : '#9F1239'
                  : isPierce
                    ? '#4F46E5'
                    : isKey
                      ? '#F59E0B'
                      : '#92400E';
    ctx.strokeStyle = isPierce ? '#FDE047' : theme.badgeBg;
    ctx.lineWidth = 2;

    // 色弱友好模式：为不同机关绘制独特几何底框（炸弹=三角、冰封=菱形、锁门=方形、钥匙=六边形）
    ctx.beginPath();
    if (this.colorblindMode && isBomb) {
      ctx.moveTo(bx, by - r * 1.15);
      ctx.lineTo(bx + r * 1.08, by + r * 0.88);
      ctx.lineTo(bx - r * 1.08, by + r * 0.88);
      ctx.closePath();
    } else if (this.colorblindMode && isLock) {
      ctx.rect(bx - r * 0.92, by - r * 0.92, r * 1.84, r * 1.84);
    } else if (this.colorblindMode && isKey) {
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i - Math.PI / 6;
        const px = bx + Math.cos(a) * r * 1.05;
        const py = by + Math.sin(a) * r * 1.05;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    } else if (this.colorblindMode && isIce) {
      ctx.moveTo(bx, by - r * 1.08);
      ctx.lineTo(bx + r * 1.08, by);
      ctx.lineTo(bx, by + r * 1.08);
      ctx.lineTo(bx - r * 1.08, by);
      ctx.closePath();
    } else {
      ctx.arc(bx, by, r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isChime ? '#1E293B' : isPierce ? '#FDE047' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (isMist) {
      ctx.font = `bold ${Math.round(r * 1.25)}px sans-serif`;
      ctx.fillText('?', bx, by + 0.5);
    } else if (isIce || isBomb) {
      const label = isIce ? String(arrow.iceCount) : String(arrow.bombFuse);
      ctx.font = `bold ${Math.round(r * 1.22)}px sans-serif`;
      ctx.fillText(label, bx, by + (this.colorblindMode && isBomb ? 2 : 0.5));
    } else if (isPitch) {
      ctx.font = `bold ${Math.round(r * 1.22)}px sans-serif`;
      ctx.fillText(arrow.pitchLabel ? String(arrow.pitchLabel) : String(arrow.pitchOrder || 1), bx, by + 0.5);
    } else if (isChime) {
      ctx.font = `bold ${Math.round(r * 1.32)}px sans-serif`;
      ctx.fillText('♪', bx, by + 0.5);
    } else if (isPrism) {
      ctx.font = `bold ${Math.round(r * 1.15)}px sans-serif`;
      ctx.fillText('⇄', bx, by + 0.5);
    } else if (isGate) {
      ctx.font = `bold ${Math.round(r * 1.08)}px sans-serif`;
      ctx.fillText((arrow.gatePhase || 'even') === 'odd' ? '奇' : '偶', bx, by + 0.5);
    } else if (isPierce) {
      ctx.font = `bold ${Math.round(r * 1.2)}px sans-serif`;
      ctx.fillText('≫', bx, by + 0.5);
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
      } else if (fx.type === 'chord_link') {
        const [ax, ay] = this.gridToScreen(fx.x1, fx.y1);
        const [bx, by] = this.gridToScreen(fx.x2, fx.y2);
        const fade = 1 - t;
        ctx.lineCap = 'round';
        ctx.strokeStyle = fx.color || '#F59E0B';
        ctx.globalAlpha = fade * 0.42;
        ctx.lineWidth = Math.max(4.5, this.cellSize * 0.24) * (0.75 + fade * 0.4);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        ctx.strokeStyle = '#FEF08A';
        ctx.globalAlpha = fade * 0.92;
        ctx.lineWidth = Math.max(1.8, this.cellSize * 0.09);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();

        const nodeR = Math.max(3, this.cellSize * 0.16) * (0.6 + t * 0.7);
        ctx.fillStyle = '#FEF08A';
        ctx.globalAlpha = fade * 0.85;
        ctx.beginPath();
        ctx.arc(ax, ay, nodeR, 0, Math.PI * 2);
        ctx.moveTo(bx + nodeR, by);
        ctx.arc(bx, by, nodeR, 0, Math.PI * 2);
        ctx.fill();
      } else if (fx.type === 'blocked_cross') {
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        const fade = 1 - t;
        const r = Math.max(7, this.cellSize * 0.36) * (0.9 + Math.sin(t * Math.PI) * 0.18);
        ctx.globalAlpha = fade * 0.92;
        ctx.strokeStyle = fx.color || '#EF4444';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(sx, sy, r * 1.18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.lineCap = 'round';
        ctx.lineWidth = 2.6;
        const arm = r * 0.56;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy - arm);
        ctx.lineTo(sx + arm, sy + arm);
        ctx.moveTo(sx + arm, sy - arm);
        ctx.lineTo(sx - arm, sy + arm);
        ctx.stroke();
      } else if (fx.type === 'float_text') {
        const [sx, sy] = this.gridToScreen(fx.gx, fx.gy);
        const clampedX = Math.max(54, Math.min(this.cssWidth - 54, sx));
        const drawY = sy - t * 26;
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = t < 0.65 ? 0.98 : (1 - t) / 0.35;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 4;
        const safeText = String(fx.text || '').replace(/[\uFE0E\uFE0F\u200D]/g, '');
        ctx.strokeStyle = theme.isDark ? 'rgba(15, 23, 42, 0.92)' : 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(safeText, clampedX, drawY);
        ctx.fillStyle = theme.isDark ? DARK_TEXT_REMAP[fx.color] || fx.color : fx.color;
        ctx.fillText(safeText, clampedX, drawY);
      }

      ctx.restore();
    }
  }
}
