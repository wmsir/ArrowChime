/**
 * 《箭弦清音 · ArrowChime》动态战绩分享图生成器（精确 5:4 · 750×600）
 * 跨端通用纯 Canvas 2D 绘制（兼容浏览器 Canvas、微信小程序/小游戏 OffscreenCanvas）：
 * 展示本局真实剪影、关卡名、星级、步数/最优步数、曲目名与 6 位同题挑战码！
 */

export function drawShareCard(canvas, data = {}) {
  const W = 750;
  const H = 600;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. 品牌天青至皇家靛蓝渐变背景
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#38A8FF');
  bg.addColorStop(0.55, '#2665DC');
  bg.addColorStop(1, '#1A308F');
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

  // 2. 顶部品牌角标与编号
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  roundRect(ctx, 32, 28, 224, 42, 21);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 20px sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('🎵 箭弦清音 · 同题PK', 50, 49);

  if (data.fingerprint) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    roundRect(ctx, W - 216, 28, 184, 42, 21);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`编号 #${data.fingerprint}`, W - 124, 49);
  }

  // 3. 左侧：真实关卡剪影瓷盘卡片
  ctx.save();
  ctx.fillStyle = '#FAF8F3';
  ctx.shadowColor = 'rgba(10, 20, 60, 0.32)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, 38, 108, 324, 344, 28);
  ctx.fill();
  ctx.restore();

  const mask = data.shape?.mask;
  if (Array.isArray(mask) && mask.length > 0) {
    const rows = mask.length;
    const cols = mask[0].length;
    const cell = Math.min(256 / cols, 256 / rows);
    const ox = 38 + (324 - cols * cell) * 0.5;
    const oy = 108 + (310 - rows * cell) * 0.5;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (mask[y][x] === '#') {
          ctx.fillStyle = '#1E293B';
          roundRect(ctx, ox + x * cell + 1, oy + y * cell + 1, Math.max(2, cell - 2), Math.max(2, cell - 2), 3);
          ctx.fill();
        }
      }
    }
    // 中央蔚蓝主箭徽标
    ctx.fillStyle = '#2563EB';
    ctx.fillRect(ox + cols * cell * 0.26, oy + rows * cell * 0.48, cols * cell * 0.38, Math.max(8, cell * 0.72));
    ctx.beginPath();
    const tipX = ox + cols * cell * 0.76;
    const midY = oy + rows * cell * 0.48 + Math.max(8, cell * 0.72) * 0.5;
    ctx.moveTo(tipX, midY);
    ctx.lineTo(tipX - cell * 1.4, midY - cell * 1.0);
    ctx.lineTo(tipX - cell * 1.4, midY + cell * 1.0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#475569';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(data.shape?.name || '经典箭阵', 200, 424);

  // 4. 右侧：战绩数据卡片
  const rx = 392;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#E0F2FE';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(data.modeTitle || '解救蓝箭', rx, 136);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(data.levelLabel || '第 1 关', rx, 182);

  // 星级
  const stars = Math.max(1, Math.min(3, Number(data.stars) || 3));
  ctx.font = 'bold 40px sans-serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < stars ? '#FBBF24' : 'rgba(255,255,255,0.28)';
    ctx.fillText('★', rx + i * 44, 236);
  }

  // 步数 / 用时 / 连击数据格
  const stats = [
    { k: '通关步数', v: `${data.moves ?? '-'} 步` },
    { k: '最优步数', v: `${data.parMoves ?? '-'} 步` },
    { k: '通关用时', v: `${Number(data.elapsedSec || 0).toFixed(1)} 秒` },
    { k: '最高连击', v: `×${data.maxCombo || 1}` },
  ];
  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = rx + col * 164;
    const sy = 274 + row * 82;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    roundRect(ctx, sx, sy, 152, 68, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(st.v, sx + 14, sy + 26);
    ctx.fillStyle = '#BFDBFE';
    ctx.font = '14px sans-serif';
    ctx.fillText(st.k, sx + 14, sy + 51);
  });

  // 5. 底部曲目与邀请条
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  roundRect(ctx, 38, 488, W - 76, 76, 20);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 21px sans-serif';
  ctx.fillText(`🎼 本局奏响《${data.songName || '卡农 · D大调清泉'}》`, 64, 518);
  ctx.fillStyle = '#E0F2FE';
  ctx.font = '16px sans-serif';
  ctx.fillText('点击链接直接进入这一关同题 PK，看看你能几步破局！', 64, 546);

  return canvas;
}

/**
 * 竖版精美战绩分享海报生成器（750×1050 · 适配 wx.showShareImageMenu 转发好友 / 朋友圈 / 保存相册）
 * 支持自动融合可选小程序太阳码图片（data.qrImage），未提供时绘制精致矢量音律徽章。
 */
export function drawSharePoster(canvas, data = {}) {
  const W = 750;
  const H = 1050;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  // 1. 品牌渐变背景 + 同心声波圆环
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#38A8FF');
  bg.addColorStop(0.5, '#2563EB');
  bg.addColorStop(1, '#1E3A8A');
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
  ctx.fillText('箭弦清音', W * 0.5, 68);

  ctx.fillStyle = 'rgba(224, 242, 254, 0.92)';
  ctx.font = '20px sans-serif';
  ctx.fillText('指尖方向拨弦 · 奏响十二经典名曲', W * 0.5, 112);

  if (data.fingerprint) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    roundRect(ctx, W * 0.5 - 120, 138, 240, 38, 19);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.font = 'bold 18px monospace';
    ctx.fillText(`同题编号 #${data.fingerprint}`, W * 0.5, 157);
  }

  // 3. 中央暖瓷剪影主卡
  ctx.save();
  ctx.fillStyle = '#FAF8F3';
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, 76, 198, W - 152, 412, 32);
  ctx.fill();
  ctx.restore();

  const mask = data.shape?.mask;
  if (Array.isArray(mask) && mask.length > 0) {
    const rows = mask.length;
    const cols = mask[0].length;
    const cell = Math.min(420 / cols, 290 / rows);
    const ox = (W - cols * cell) * 0.5;
    const oy = 224 + (310 - rows * cell) * 0.5;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (mask[y][x] === '#') {
          ctx.fillStyle = '#1E293B';
          roundRect(ctx, ox + x * cell + 1, oy + y * cell + 1, Math.max(2, cell - 2), Math.max(2, cell - 2), 3);
          ctx.fill();
        }
      }
    }
    ctx.fillStyle = '#2563EB';
    const barH = Math.max(10, cell * 0.72);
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

  ctx.fillStyle = '#1E293B';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${data.modeTitle || '解救蓝箭'} · ${data.levelLabel || '第 1 关'}`, W * 0.5, 574, W - 200);

  // 4. 星级与战绩 4 格卡片
  const stars = Math.max(1, Math.min(3, Number(data.stars) || 3));
  ctx.font = 'bold 42px sans-serif';
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < stars ? '#FBBF24' : 'rgba(255,255,255,0.28)';
    ctx.fillText('★', W * 0.5 - 50 + i * 50, 654);
  }

  const stats = [
    { k: '通关步数', v: `${data.moves ?? '-'} 步` },
    { k: '最优步数', v: `${data.parMoves ?? '-'} 步` },
    { k: '最高连击', v: `×${data.maxCombo || 1}` },
    { k: '累计过关', v: `${data.totalCleared ?? 1} 关` },
  ];
  const cardW = 148;
  const gap = 14;
  const startX = (W - (cardW * 4 + gap * 3)) * 0.5;
  stats.forEach((st, idx) => {
    const sx = startX + idx * (cardW + gap);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    roundRect(ctx, sx, 694, cardW, 78, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(st.v, sx + cardW * 0.5, 722);
    ctx.fillStyle = '#BFDBFE';
    ctx.font = '14px sans-serif';
    ctx.fillText(st.k, sx + cardW * 0.5, 752);
  });

  // 曲目条
  ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
  roundRect(ctx, 56, 792, W - 112, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`♪ 本局奏响《${data.songName || '卡农 · D大调清泉'}》`, W * 0.5, 816, W - 150);

  // 5. 底部白色名片区（含太阳码位 / 矢量音律徽章）
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, 56, 862, W - 112, 146, 24);
  ctx.fill();

  const sealX = 132;
  const sealY = 935;
  if (data.qrImage) {
    try {
      ctx.drawImage(data.qrImage, sealX - 52, sealY - 52, 104, 104);
    } catch {}
  } else {
    const g = ctx.createLinearGradient(sealX - 46, sealY - 46, sealX + 46, sealY + 46);
    g.addColorStop(0, '#38A8FF');
    g.addColorStop(1, '#1D4ED8');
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
  ctx.fillText('微信搜一搜「箭弦清音」', 206, 906);
  ctx.fillStyle = '#475569';
  ctx.font = '18px sans-serif';
  ctx.fillText('点击下方小游戏入口，直达本局同题 PK！', 206, 944, W - 280);
  ctx.fillStyle = '#2563EB';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('休闲益智 · 1000关箭阵 · 12首经典名曲', 206, 976);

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
