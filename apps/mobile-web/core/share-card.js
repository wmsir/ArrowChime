/**
 * 《箭弦清音 · ArrowChime》动态战绩分享图与海报生成器 v1.0.4
 * 跨端通用纯 Canvas 2D 绘制（兼容浏览器 Canvas、微信小程序/小游戏 OffscreenCanvas）：
 *  - 纯 moveTo + arcTo 绘制圆角（100% 兼容小游戏开发者工具 Electron）
 *  - 零 U+FE0E / U+FE0F / U+200D 变体选择符，并提供 fitCanvasText 二分省略号防压扁
 *  - 9 模式专属渐变色盘 + 真实初始箭阵线稿绘制（零普通箭 shadowBlur，70+ 箭流畅绘制）
 *  - 荣耀印章徽标（最优破阵 / 反杀省步 / 卡关求援 / 试炼塔登顶 / SSS乐章 / 连签）与安全预设战书签
 */

import { getSafeChallengeTag, stripVariationSelectors } from './share-codec.js';

export const SHARE_MODE_PALETTES = {
  classic: {
    stops: ['#38A8FF', '#2665DC', '#1A308F'],
    accent: '#FEF08A',
    sub: '#E0F2FE',
    badge: '#2563EB',
  },
  clear_all: {
    stops: ['#34D399', '#059669', '#064E3B'],
    accent: '#FEF08A',
    sub: '#D1FAE5',
    badge: '#059669',
  },
  twist: {
    stops: ['#A78BFA', '#7C3AED', '#3B0764'],
    accent: '#FDE047',
    sub: '#EDE9FE',
    badge: '#7C3AED',
  },
  concert: {
    stops: ['#F472B6', '#DB2777', '#701A75'],
    accent: '#FEF08A',
    sub: '#FCE7F3',
    badge: '#DB2777',
  },
  daily: {
    stops: ['#FBBF24', '#D97706', '#78350F'],
    accent: '#FEF9C3',
    sub: '#FEF3C7',
    badge: '#D97706',
  },
  weekly: {
    stops: ['#818CF8', '#4F46E5', '#1E1B4B'],
    accent: '#FEF08A',
    sub: '#E0E7FF',
    badge: '#4F46E5',
  },
  rush: {
    stops: ['#FB923C', '#EA580C', '#7C2D12'],
    accent: '#FEF08A',
    sub: '#FFEDD5',
    badge: '#EA580C',
  },
  custom: {
    stops: ['#22D3EE', '#0284C7', '#0C4A6E'],
    accent: '#FEF08A',
    sub: '#CFFAFE',
    badge: '#0284C7',
  },
  tower: {
    stops: ['#F59E0B', '#B45309', '#1E1B4B'],
    accent: '#FEF08A',
    sub: '#FEF3C7',
    badge: '#B45309',
  },
  zen: {
    stops: ['#2DD4BF', '#0D9488', '#134E4A'],
    accent: '#CCFBF1',
    sub: '#F0FDFA',
    badge: '#0F766E',
  },
  gift: {
    stops: ['#F43F5E', '#BE123C', '#4C0519'],
    accent: '#FDE68A',
    sub: '#FFE4E6',
    badge: '#E11D48',
  },
  season: {
    stops: ['#F59E0B', '#B91C1C', '#1E1B4B'],
    accent: '#FEF08A',
    sub: '#FEF3C7',
    badge: '#B45309',
  },
  endgame: {
    stops: ['#DC2626', '#7F1D1D', '#18181B'],
    accent: '#FDE047',
    sub: '#FEE2E2',
    badge: '#B91C1C',
  },
};

const ARROW_LINEART_PALETTE = ['#1E293B', '#334155', '#475569'];

export function cleanCanvasText(str) {
  return stripVariationSelectors(str);
}

/** 二分测量安全截断文本，杜绝 Canvas fillText(..., maxWidth) 水平压扁文字 */
export function fitCanvasText(ctx, text, maxWidth) {
  const safe = cleanCanvasText(text);
  if (!safe || !Number.isFinite(maxWidth) || maxWidth <= 0) return safe;
  if (!ctx || typeof ctx.measureText !== 'function') return safe;
  if (ctx.measureText(safe).width <= maxWidth) return safe;

  const chars = Array.from(safe);
  const ellipsis = '…';
  const ellW = ctx.measureText(ellipsis).width;
  if (ellW >= maxWidth) return ellipsis;

  let lo = 0;
  let hi = chars.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const candidate = chars.slice(0, mid).join('') + ellipsis;
    if (ctx.measureText(candidate).width <= maxWidth) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 0 ? chars.slice(0, lo).join('') + ellipsis : ellipsis;
}

function getPaletteForMode(mode, data = {}) {
  if (data && (data.isMusicalGift || data.giftSongId || data.spec?.giftSongId)) {
    return SHARE_MODE_PALETTES.gift;
  }
  return SHARE_MODE_PALETTES[mode] || SHARE_MODE_PALETTES.classic;
}

function resolveTagText(data) {
  if (data.giftText) return cleanCanvasText(data.giftText);
  if (data.tagText) return cleanCanvasText(data.tagText);
  if (data.tagId != null && Number.isFinite(Number(data.tagId))) {
    return cleanCanvasText(getSafeChallengeTag(data.tagId));
  }
  return '';
}

function resolveSealBadge(data) {
  if (data.sealBadge && typeof data.sealBadge === 'object' && data.sealBadge.text) {
    return {
      text: cleanCanvasText(data.sealBadge.text),
      bg: data.sealBadge.bg || '#CA8A04',
      fg: data.sealBadge.fg || '#FFFFFF',
    };
  }
  if (data.isMusicalGift || data.giftSongId || data.spec?.giftSongId) {
    return { text: '🎁 音乐祝福礼盒', bg: '#E11D48', fg: '#FEF3C7' };
  }
  if (data.isHelpRequest) {
    return { text: '🆘 谁能破这关?', bg: '#DC2626', fg: '#FFFFFF' };
  }
  const fm = Number(data.friendMoves) || 0;
  const mv = Number(data.moves) || 0;
  if (fm > 0 && mv > 0 && mv < fm) {
    return { text: `⚔ 反杀省${fm - mv}步`, bg: '#D97706', fg: '#FFFFFF' };
  }
  if (data.mode === 'tower' && (data.towerFloor || data.floor)) {
    const fl = data.towerFloor || data.floor;
    return { text: `🗼 登顶 F${fl}`, bg: '#B45309', fg: '#FEF08A' };
  }
  if (data.concertGrade === 'SSS' || data.concertGrade === 'SS') {
    return { text: `🎼 ${data.concertGrade} 乐章`, bg: '#BE185D', fg: '#FFFFFF' };
  }
  if (data.achievedPar || (mv > 0 && Number(data.parMoves) > 0 && mv <= Number(data.parMoves))) {
    return { text: '👑 最优破阵', bg: '#CA8A04', fg: '#FFFFFF' };
  }
  if ((Number(data.dailyStreak) || 0) >= 3) {
    return { text: `🔥 ${Math.floor(data.dailyStreak)}连签`, bg: '#EA580C', fg: '#FFFFFF' };
  }
  if ((Number(data.winStreak) || 0) >= 3) {
    return { text: `🔥 ${Math.floor(data.winStreak)}连胜`, bg: '#D97706', fg: '#FFFFFF' };
  }
  return null;
}

function simplifyGridPoints(cells) {
  if (!Array.isArray(cells) || cells.length <= 2) return cells || [];
  const out = [cells[0]];
  for (let i = 1; i < cells.length - 1; i++) {
    const a = out[out.length - 1];
    const b = cells[i];
    const c = cells[i + 1];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > 1e-4) out.push(b);
  }
  out.push(cells[cells.length - 1]);
  return out;
}

function drawRoundedPolyline(ctx, screenPts, maxRad) {
  const n = screenPts.length;
  if (n < 2) return;
  ctx.beginPath();
  ctx.moveTo(screenPts[0][0], screenPts[0][1]);
  if (n === 2) {
    ctx.lineTo(screenPts[1][0], screenPts[1][1]);
    return;
  }
  for (let i = 1; i < n - 1; i++) {
    const [ax, ay] = screenPts[i - 1];
    const [bx, by] = screenPts[i];
    const [cx, cy] = screenPts[i + 1];
    const len1 = Math.hypot(bx - ax, by - ay);
    const len2 = Math.hypot(cx - bx, cy - by);
    const r = Math.min(maxRad, len1 * 0.44, len2 * 0.44);
    if (r > 0.6) {
      ctx.arcTo(bx, by, cx, cy, r);
    } else {
      ctx.lineTo(bx, by);
    }
  }
  ctx.lineTo(screenPts[n - 1][0], screenPts[n - 1][1]);
}

function resolveLineArtColor(kind, idx) {
  if (kind === 'blue') return '#2563EB';
  if (kind === 'key') return '#D97706';
  if (kind === 'lock') return '#92400E';
  if (kind === 'ice') return '#0284C7';
  if (kind === 'bomb') return '#DC2626';
  if (kind === 'twin') return '#7C3AED';
  if (kind === 'chime') return '#CA8A04';
  if (kind === 'pitch') return '#0891B2';
  return ARROW_LINEART_PALETTE[idx % ARROW_LINEART_PALETTE.length];
}

/**
 * 在指定矩形内绘制真实初始箭阵线稿（无普通箭 shadowBlur，超快且精准呈现关卡格局！）
 * 若调用方未传入 boardSnapshot / initialBoard，则平滑回退到 shape.mask 剪影。
 */
function drawBoardArtwork(ctx, data, boxX, boxY, boxW, boxH) {
  const snapshot = data.boardSnapshot || data.initialBoard || null;
  const mask = data.shape?.mask;

  if (snapshot && Array.isArray(snapshot.arrows) && snapshot.arrows.length > 0 && snapshot.width > 0 && snapshot.height > 0) {
    const cols = snapshot.width;
    const rows = snapshot.height;
    const cell = Math.min(boxW / cols, boxH / rows);
    const ox = boxX + (boxW - cols * cell) * 0.5;
    const oy = boxY + (boxH - rows * cell) * 0.5;
    const toScreen = (gx, gy) => [ox + (gx + 0.5) * cell, oy + (gy + 0.5) * cell];

    // 若有剪影蒙版，先铺极淡底衬（1 次 fill 合批）
    if (Array.isArray(mask) && mask.length > 0) {
      const mRows = mask.length;
      const mCols = mask[0].length;
      const mOffX = Math.floor((cols - mCols) * 0.5);
      const mOffY = Math.floor((rows - mRows) * 0.5);
      ctx.save();
      ctx.fillStyle = 'rgba(37, 99, 235, 0.065)';
      ctx.beginPath();
      for (let y = 0; y < mRows; y++) {
        for (let x = 0; x < mCols; x++) {
          if (mask[y][x] === '#') {
            ctx.rect(ox + (x + mOffX) * cell, oy + (y + mOffY) * cell, cell, cell);
          }
        }
      }
      ctx.fill();
      ctx.restore();
    }

    const baseStroke = Math.max(1.8, Math.min(5.2, cell * 0.22));
    const maxRad = cell * 0.3;

    // 排序：普通箭先画，特殊箭居中，蔚蓝主箭最后压顶（绝不误画无蓝箭模式的假蓝箭）
    const ordered = snapshot.arrows.slice().sort((a, b) => {
      const r = (k) => (k === 'blue' ? 2 : k !== 'normal' ? 1 : 0);
      return r(a.kind) - r(b.kind);
    });

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < ordered.length; i++) {
      const a = ordered[i];
      const cells = a.cells;
      if (!Array.isArray(cells) || cells.length < 2) continue;
      const head = cells[cells.length - 1];
      const prev = cells[cells.length - 2];
      const dx = Math.sign(head[0] - prev[0]);
      const dy = Math.sign(head[1] - prev[1]);
      if (dx === 0 && dy === 0) continue;

      const color = resolveLineArtColor(a.kind, i);
      const isBlue = a.kind === 'blue';
      const strokeW = baseStroke * (isBlue ? 1.32 : a.kind !== 'normal' ? 1.12 : 1);

      // 尾部到箭头前方微缩点，避免折线顶穿箭尖
      const trimmed = cells.slice();
      trimmed[trimmed.length - 1] = [head[0] - dx * 0.16, head[1] - dy * 0.16];
      const clean = simplifyGridPoints(trimmed);
      const sPts = clean.map((p) => toScreen(p[0], p[1]));

      if (a.kind === 'ice') {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.lineWidth = strokeW * 2.4;
        drawRoundedPolyline(ctx, sPts, maxRad);
        ctx.stroke();
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = strokeW;
      if (a.kind === 'lock') {
        ctx.setLineDash([Math.max(2.5, cell * 0.25), Math.max(1.8, cell * 0.15)]);
      } else {
        ctx.setLineDash([]);
      }
      drawRoundedPolyline(ctx, sPts, maxRad);
      ctx.stroke();
      ctx.setLineDash([]);

      // 蓝箭尾珠点缀
      if (isBlue && sPts.length >= 2) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(sPts[0][0], sPts[0][1], strokeW * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // 燕尾雕塑小箭头
      const [hx, hy] = toScreen(head[0], head[1]);
      const tipLen = cell * (isBlue ? 0.42 : 0.36);
      const backLen = cell * (isBlue ? 0.26 : 0.23);
      const notchLen = backLen * 0.54;
      const wingHalf = cell * (isBlue ? 0.28 : 0.24);
      const px = -dy;
      const py = dx;

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(hx + dx * tipLen, hy + dy * tipLen);
      ctx.lineTo(hx - dx * backLen + px * wingHalf, hy - dy * backLen + py * wingHalf);
      ctx.lineTo(hx - dx * notchLen, hy - dy * notchLen);
      ctx.lineTo(hx - dx * backLen - px * wingHalf, hy - dy * backLen - py * wingHalf);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // 向后兼容回退：未传 boardSnapshot 时绘制剪影点阵
  if (Array.isArray(mask) && mask.length > 0) {
    const rows = mask.length;
    const cols = mask[0].length;
    const cell = Math.min(boxW / cols, boxH / rows);
    const ox = boxX + (boxW - cols * cell) * 0.5;
    const oy = boxY + (boxH - rows * cell) * 0.5;
    ctx.save();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (mask[y][x] === '#') {
          ctx.rect(ox + x * cell + 1, oy + y * cell + 1, Math.max(2, cell - 2), Math.max(2, cell - 2));
        }
      }
    }
    ctx.fill();

    const showHeroBlue = !data.mode || data.mode === 'classic' || data.mode === 'twist' || data.mode === 'daily' || data.mode === 'weekly';
    if (showHeroBlue) {
      ctx.fillStyle = '#2563EB';
      const barH = Math.max(8, cell * 0.72);
      ctx.fillRect(ox + cols * cell * 0.26, oy + rows * cell * 0.48, cols * cell * 0.38, barH);
      ctx.beginPath();
      const tipX = ox + cols * cell * 0.76;
      const midY = oy + rows * cell * 0.48 + barH * 0.5;
      ctx.moveTo(tipX, midY);
      ctx.lineTo(tipX - cell * 1.4, midY - cell * 1.0);
      ctx.lineTo(tipX - cell * 1.4, midY + cell * 1.0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawSealStamp(ctx, badge, rightX, topY) {
  if (!badge) return;
  ctx.save();
  ctx.font = 'bold 17px sans-serif';
  const label = fitCanvasText(ctx, badge.text, 176);
  const textW = typeof ctx.measureText === 'function' ? ctx.measureText(label).width : label.length * 14;
  const pillW = Math.max(106, Math.min(196, textW + 28));
  const pillH = 34;
  const px = rightX - pillW;
  const py = topY;

  ctx.fillStyle = badge.bg;
  roundRect(ctx, px, py, pillW, pillH, 17);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = badge.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, px + pillW * 0.5, py + pillH * 0.5 + 0.5);
  ctx.restore();
}

export function drawShareCard(canvas, data = {}) {
  const W = 750;
  const H = 600;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = getPaletteForMode(data.mode, data);
  const seal = resolveSealBadge(data);
  const tagText = resolveTagText(data);

  // 1. 模式专属渐变背景
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, palette.stops[0]);
  bg.addColorStop(0.55, palette.stops[1]);
  bg.addColorStop(1, palette.stops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 柔光声波涟漪装饰
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.arc(210, 310, 120 + i * 42, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 2. 顶部品牌角标与 6 位编号
  const isGift = Boolean(data.isMusicalGift || data.giftSongId || data.spec?.giftSongId);
  const topHeader = isGift
    ? '🎁 箭弦清音 · 音乐礼盒'
    : data.isHelpRequest
      ? '🆘 箭弦清音 · 箭阵求援'
      : data.mode === 'tower'
        ? '🗼 箭弦清音 · 试炼塔战报'
        : '🎵 箭弦清音 · 同题PK';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  roundRect(ctx, 32, 26, 268, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(fitCanvasText(ctx, topHeader, 240), 48, 47);

  if (data.fingerprint) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    roundRect(ctx, W - 216, 26, 184, 42, 21);
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(fitCanvasText(ctx, `编号 #${data.fingerprint}`, 168), W - 124, 47);
  }

  // 3. 左侧：暖瓷画盘（真实初始箭阵线稿 + 荣耀印章）
  ctx.save();
  ctx.fillStyle = '#FAF8F3';
  ctx.shadowColor = 'rgba(10, 20, 60, 0.3)';
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 9;
  roundRect(ctx, 36, 98, 328, 362, 28);
  ctx.fill();
  ctx.restore();

  drawBoardArtwork(ctx, data, 58, 128, 284, 276);
  drawSealStamp(ctx, seal, 354, 108);

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fitCanvasText(ctx, data.shape?.name || '经典箭阵', 292), 200, 436);

  // 4. 右侧：战绩数据卡片
  const rx = 392;
  const rightMaxW = W - rx - 32;
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.sub;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(fitCanvasText(ctx, data.modeTitle || '解救蓝箭', rightMaxW), rx, 126);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 32px sans-serif';
  ctx.fillText(fitCanvasText(ctx, data.levelLabel || '第 1 关', rightMaxW), rx, 170);

  // 第三行：星级 / 试炼塔流派 / 求援标识
  if (data.isHelpRequest) {
    ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
    roundRect(ctx, rx, 202, 214, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🆘 卡关求助 · 邀你破局', rx + 107, 221);
    ctx.textAlign = 'left';
  } else if (data.mode === 'tower' && data.buildTitle) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    roundRect(ctx, rx, 202, Math.min(rightMaxW, 250), 38, 19);
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(fitCanvasText(ctx, `✦ ${data.buildTitle}`, Math.min(rightMaxW, 250) - 24), rx + 14, 221);
  } else {
    const stars = Math.max(1, Math.min(3, Number(data.stars) || 3));
    ctx.font = 'bold 38px sans-serif';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? '#FBBF24' : 'rgba(255,255,255,0.28)';
      ctx.fillText('★', rx + i * 42, 224);
    }
    if (Number(data.friendMoves) > 0 && Number(data.moves) > 0) {
      const diff = Number(data.friendMoves) - Number(data.moves);
      const vsText = diff > 0 ? `VS 胜${diff}步` : diff === 0 ? 'VS 战平' : `VS 差${-diff}步`;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      roundRect(ctx, rx + 136, 204, 152, 34, 17);
      ctx.fill();
      ctx.fillStyle = palette.accent;
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(fitCanvasText(ctx, vsText, 136), rx + 212, 221);
      ctx.textAlign = 'left';
    }
  }

  // 2×2 核心战绩格
  let stats;
  if (data.isHelpRequest) {
    const snapArrows = (data.boardSnapshot || data.initialBoard)?.arrows;
    stats = [
      { k: '最优参考', v: `${data.parMoves ?? '-'} 步` },
      { k: '箭阵规模', v: `${snapArrows ? snapArrows.length : data.totalArrows || '-'} 箭` },
      { k: '已试步数', v: `${data.moves ?? 0} 步` },
      { k: '挑战性质', v: '同题求援' },
    ];
  } else if (data.mode === 'tower') {
    stats = [
      { k: '挑战层数', v: `F${data.towerFloor || data.floor || 1}` },
      { k: '本层步数', v: `${data.moves ?? '-'} 步` },
      { k: '携带祝福', v: `${data.blessingCount ?? (Array.isArray(data.blessings) ? data.blessings.length : 0)} 项` },
      { k: '最高连击', v: `×${data.maxCombo || 1}` },
    ];
  } else if (Number(data.friendMoves) > 0) {
    stats = [
      { k: '我的步数', v: `${data.moves ?? '-'} 步` },
      { k: '好友步数', v: `${data.friendMoves} 步` },
      { k: '通关用时', v: `${Number(data.elapsedSec || 0).toFixed(1)} 秒` },
      { k: '最高连击', v: `×${data.maxCombo || 1}` },
    ];
  } else {
    stats = [
      { k: '通关步数', v: `${data.moves ?? '-'} 步` },
      { k: '最优步数', v: `${data.parMoves ?? '-'} 步` },
      { k: '通关用时', v: `${Number(data.elapsedSec || 0).toFixed(1)} 秒` },
      { k: '最高连击', v: `×${data.maxCombo || 1}` },
    ];
  }

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = rx + col * 164;
    const sy = 262 + row * 82;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    roundRect(ctx, sx, sy, 152, 68, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 23px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(fitCanvasText(ctx, st.v, 128), sx + 14, sy + 26);
    ctx.fillStyle = palette.sub;
    ctx.font = '14px sans-serif';
    ctx.fillText(fitCanvasText(ctx, st.k, 128), sx + 14, sy + 51);
  });

  // 5. 底部曲目 / 预设战书签与 VS 邀战条
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  roundRect(ctx, 36, 484, W - 72, 82, 20);
  ctx.fill();

  const barMaxW = W - 124;
  ctx.textAlign = 'left';
  ctx.fillStyle = palette.accent;
  ctx.font = 'bold 21px sans-serif';
  const topLine = tagText
    ? `◆ ${tagText}`
    : `🎼 本局奏响《${cleanCanvasText(data.songName || '卡农 · D大调清泉')}》`;
  ctx.fillText(fitCanvasText(ctx, topLine, barMaxW), 62, 513);

  ctx.fillStyle = palette.sub;
  ctx.font = '16px sans-serif';
  const subLine = data.isHelpRequest
    ? '这关我卡住了！点进来帮我破阵，看看最优几步可解'
    : tagText
      ? `🎼《${cleanCanvasText(data.songName || '卡农 · D大调清泉')}》 · VS 你敢接战吗？点击直达同题 PK!`
      : 'VS 你敢接战吗？点击直达这一关同题 PK，看看谁的步数更少！';
  ctx.fillText(fitCanvasText(ctx, subLine, barMaxW), 62, 543);

  return canvas;
}

/**
 * 竖版精美战绩分享海报生成器（750×1050 · 适配 wx.showShareImageMenu 转发好友 / 朋友圈 / 保存相册）
 * 支持真实初始箭阵线稿、荣耀印章、预设战书签、以及可选小程序太阳码图片（data.qrImage）。
 */
export function drawSharePoster(canvas, data = {}) {
  const W = 750;
  const H = 1050;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palette = getPaletteForMode(data.mode, data);
  const seal = resolveSealBadge(data);
  const tagText = resolveTagText(data);

  // 1. 模式专属渐变背景 + 同心声波圆环
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, palette.stops[0]);
  bg.addColorStop(0.52, palette.stops[1]);
  bg.addColorStop(1, palette.stops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.arc(W * 0.5, 410, 140 + i * 64, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 2. 顶部品牌标题 + 6 位同题编号
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('箭弦清音', W * 0.5, 62);

  ctx.fillStyle = palette.sub;
  ctx.font = '20px sans-serif';
  ctx.fillText('指尖方向拨弦 · 奏响十二经典名曲', W * 0.5, 104);

  if (data.fingerprint) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
    roundRect(ctx, W * 0.5 - 126, 128, 252, 38, 19);
    ctx.fill();
    ctx.fillStyle = palette.accent;
    ctx.font = 'bold 18px monospace';
    ctx.fillText(fitCanvasText(ctx, `同题编号 #${data.fingerprint}`, 232), W * 0.5, 147);
  }

  // 3. 中央暖瓷画盘（真实初始箭阵线稿 + 荣耀印章）
  ctx.save();
  ctx.fillStyle = '#FAF8F3';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, 72, 186, W - 144, 414, 32);
  ctx.fill();
  ctx.restore();

  drawBoardArtwork(ctx, data, 108, 214, W - 216, 322);
  drawSealStamp(ctx, seal, W - 84, 198);

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const titleText = `${data.modeTitle || '解救蓝箭'} · ${data.levelLabel || '第 1 关'}`;
  ctx.fillText(fitCanvasText(ctx, titleText, W - 196), W * 0.5, 568);

  // 4. 星级 / VS 战书签 + 4 格核心战绩卡片
  if (data.isHelpRequest) {
    ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
    roundRect(ctx, W * 0.5 - 160, 620, 320, 42, 21);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('🆘 这关我卡住了 · 谁能破局?', W * 0.5, 641);
  } else {
    const stars = Math.max(1, Math.min(3, Number(data.stars) || 3));
    ctx.font = 'bold 42px sans-serif';
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < stars ? '#FBBF24' : 'rgba(255,255,255,0.28)';
      ctx.fillText('★', W * 0.5 - 50 + i * 50, 642);
    }
  }

  const stats =
    data.mode === 'tower'
      ? [
          { k: '登顶层数', v: `F${data.towerFloor || data.floor || 1}` },
          { k: '本层步数', v: `${data.moves ?? '-'} 步` },
          { k: '最高连击', v: `×${data.maxCombo || 1}` },
          { k: '流派构筑', v: data.buildTitle || '音律行者' },
        ]
      : [
          { k: Number(data.friendMoves) > 0 ? '我的步数' : '通关步数', v: `${data.moves ?? '-'} 步` },
          {
            k: Number(data.friendMoves) > 0 ? '好友步数' : '最优步数',
            v: `${Number(data.friendMoves) > 0 ? data.friendMoves : data.parMoves ?? '-'} 步`,
          },
          { k: '最高连击', v: `×${data.maxCombo || 1}` },
          { k: '累计过关', v: `${data.totalCleared ?? 1} 关` },
        ];

  const cardW = 148;
  const gap = 14;
  const startX = (W - (cardW * 4 + gap * 3)) * 0.5;
  stats.forEach((st, idx) => {
    const sx = startX + idx * (cardW + gap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    roundRect(ctx, sx, 682, cardW, 78, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 23px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fitCanvasText(ctx, st.v, cardW - 14), sx + cardW * 0.5, 710);
    ctx.fillStyle = palette.sub;
    ctx.font = '14px sans-serif';
    ctx.fillText(fitCanvasText(ctx, st.k, cardW - 14), sx + cardW * 0.5, 740);
  });

  // 曲目 / 预设战书条
  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  roundRect(ctx, 56, 782, W - 112, 54, 27);
  ctx.fill();
  ctx.fillStyle = palette.accent;
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  const ribbonText = tagText
    ? `◆ ${tagText}  |  ♪《${cleanCanvasText(data.songName || '卡农 · D大调清泉')}》`
    : `♪ 本局奏响《${cleanCanvasText(data.songName || '卡农 · D大调清泉')}》`;
  ctx.fillText(fitCanvasText(ctx, ribbonText, W - 156), W * 0.5, 809);

  // 5. 底部白色名片区（含太阳码位 / 矢量音律徽章）
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 56, 858, W - 112, 150, 24);
  ctx.fill();

  const sealX = 132;
  const sealY = 933;
  if (data.qrImage) {
    try {
      ctx.drawImage(data.qrImage, sealX - 52, sealY - 52, 104, 104);
    } catch {}
  } else {
    const g = ctx.createLinearGradient(sealX - 46, sealY - 46, sealX + 46, sealY + 46);
    g.addColorStop(0, palette.stops[0]);
    g.addColorStop(1, palette.stops[2]);
    ctx.beginPath();
    ctx.arc(sealX, sealY, 46, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♪', sealX, sealY + 2);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(fitCanvasText(ctx, '微信搜一搜「箭弦清音」', W - 280), 206, 902);
  ctx.fillStyle = '#475569';
  ctx.font = '18px sans-serif';
  const isGiftPoster = Boolean(data.isMusicalGift || data.giftSongId || data.spec?.giftSongId);
  const footerCta = isGiftPoster
    ? '扫码或点击入口，解开箭阵即可完整聆听这首歌与祝福！'
    : data.isHelpRequest
      ? '扫码或点击入口，直接帮好友破掉这一关！'
      : 'VS 你敢接战吗？直达本局同题 PK 比拼步数！';
  ctx.fillText(fitCanvasText(ctx, footerCta, W - 280), 206, 940);
  ctx.fillStyle = palette.badge;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(fitCanvasText(ctx, '休闲益智 · 1000关箭阵 · 12首经典名曲 · 试炼塔', W - 280), 206, 974);

  return canvas;
}

function roundRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
