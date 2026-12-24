/**
 * 《箭弦清音 · ArrowChime》微信小游戏首页渲染与自适应布局模块 (U3 + B4 + B5)
 * 特性：
 *  - 纯函数 computeHomeLayout 支持 320x568 / 360x640 / 375x560 / 375x667 / 长屏全面屏弹性排版，零重叠零裁切
 *  - 微信提审铁律：任何屏高均 100% 保底绘制完整 32 字《健康游戏忠告》，绝不因短屏跳过
 *  - 首页视觉减负：矢量蓝箭破弦徽标 + 主按钮内嵌境界进度条与琴心连胜焰标 + 2x2 核心卡（每日/试炼塔/唱片装扮/悬赏手账）
 *    + 紧凑玩法胶囊条 + 选关工坊/好友排行双键 + 官方 3 键社交栏（精准对齐原生游戏圈按钮）
 *  - 严格零 U+FE0E/U+FE0F/U+200D、纯 arcTo 圆角绘制
 */

import { JOURNEY_UNLOCKS } from '../core/engine.js';
import { getTodayKey, getWeekKey } from '../core/levels.js';
import { APP_VERSION } from '../core/version.js';

/**
 * 🗺 画闯关之路本轮 12 关路线图（首页主按钮 / 结算页共用）
 * done=实心蓝，current=琥珀描边放大，locked=浅灰；插曲节点青色、关主节点金色且更大。
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array} nodes getJourneyBlockMap().nodes
 * @param {number} x 左端
 * @param {number} cy 中线 y
 * @param {number} w 总宽
 * @param {{justDoneStep?: number|null}} opts
 */
export function drawJourneyPathCanvas(ctx, nodes, x, cy, w, opts = {}) {
  if (!Array.isArray(nodes) || nodes.length === 0) return;
  const n = nodes.length;
  const step = n > 1 ? w / (n - 1) : 0;
  ctx.save();
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, cy);
  ctx.lineTo(x + w, cy);
  ctx.stroke();
  // 已完成段高亮
  const lastDone = nodes.reduce((acc, nd, i) => (nd.status === 'done' ? i : acc), -1);
  const curIdx = nodes.findIndex((nd) => nd.status === 'current');
  const litTo = curIdx >= 0 ? curIdx : lastDone;
  if (litTo > 0) {
    ctx.strokeStyle = '#3B82F6';
    ctx.beginPath();
    ctx.moveTo(x, cy);
    ctx.lineTo(x + step * litTo, cy);
    ctx.stroke();
  }
  nodes.forEach((nd, i) => {
    const nx = x + step * i;
    const special = nd.kind === 'interlude';
    let r = nd.isBoss ? 5.5 : special ? 4.2 : 3.2;
    if (nd.status === 'current') r += 1.2;
    if (opts.justDoneStep != null && nd.stepIdx === opts.justDoneStep) r += 1;
    const base = nd.isBoss ? '#F59E0B' : special ? '#14B8A6' : '#3B82F6';
    ctx.beginPath();
    ctx.arc(nx, cy, r, 0, Math.PI * 2);
    if (nd.status === 'done') {
      ctx.fillStyle = base;
      ctx.fill();
    } else if (nd.status === 'current') {
      ctx.fillStyle = '#FDE047';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#F59E0B';
      ctx.stroke();
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = nd.isBoss ? '#FBBF24' : special ? '#99F6E4' : '#CBD5E1';
      ctx.stroke();
    }
  });
  ctx.restore();
}

/** 「主线 N 关解锁」统一短文案 */
export function journeyUnlockTip(modeId) {
  const need = JOURNEY_UNLOCKS[modeId];
  return need ? `主线${need}关解锁` : '继续闯关解锁';
}

export const HEALTH_NOTICE_LINE1 = '抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。';
export const HEALTH_NOTICE_LINE2 = '适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。';

/** 计算 UTC+8 距次日零点（每日同题刷新）倒计时 */
export function getUtc8CountdownText(nowTs = Date.now(), includeSec = false) {
  const shifted = nowTs + 8 * 3600000;
  const msInDay = 86400000;
  const remMs = Math.max(0, msInDay - (((shifted % msInDay) + msInDay) % msInDay));
  const totalSec = Math.floor(remMs / 1000);
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const ss = String(totalSec % 60).padStart(2, '0');
  return includeSec ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
}

/** 矢量「蓝箭破弦」小徽标（无位图依赖、高清缩放） */
function drawBrandEmblem(ctx, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  const r = size * 0.5;

  // 外圆暖瓷光盘
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // 三条竖琴斜弦
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  [-0.36, 0, 0.36].forEach((offset) => {
    ctx.beginPath();
    ctx.moveTo(offset * r - r * 0.14, -r * 0.56);
    ctx.lineTo(offset * r + r * 0.14, r * 0.56);
    ctx.stroke();
  });

  // 蓝箭破弦主箭矢（向右上 30° 疾飞）
  ctx.rotate(-0.42);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(2.2, r * 0.17);
  ctx.beginPath();
  ctx.moveTo(-r * 0.52, 0);
  ctx.lineTo(r * 0.36, 0);
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.beginPath();
  ctx.moveTo(r * 0.64, 0);
  ctx.lineTo(r * 0.18, -r * 0.34);
  ctx.lineTo(r * 0.3, 0);
  ctx.lineTo(r * 0.18, r * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * 弹性计算首页全区域矩形（保证 320x568 / 360x640 / 375x560 / 375x667 / 长屏均 0 重叠、必显 32 字忠告）
 */
export function computeHomeLayout(W = 375, H = 667, menuBottom = 64, safeBottom = 0) {
  const padX = W <= 340 ? 14 : 20;
  const contentW = W - padX * 2;
  const noticeH = 30;
  const footY = Math.max(0, H - safeBottom - noticeH - 4);
  const topStart = menuBottom + 8;
  const availH = Math.max(300, footY - topStart - 4);

  const compact = availH < 470;
  const ultraTight = availH < 410;

  const heroH = ultraTight ? 46 : compact ? 54 : 64;
  const playH = ultraTight ? 56 : compact ? 62 : 68;
  const cardH = ultraTight ? 50 : compact ? 56 : 62;
  const cardGap = ultraTight ? 6 : 9;
  const gridH = cardH * 2 + cardGap;
  const modeStripH = ultraTight ? 32 : compact ? 36 : 40;
  const utilH = ultraTight ? 32 : compact ? 35 : 38;
  const socialH = ultraTight ? 28 : 32;

  const fixedSum = heroH + playH + gridH + modeStripH + utilH + socialH;
  const gapSlots = 5;
  const rawGap = Math.floor((availH - fixedSum) / (gapSlots + 1));
  const gap = Math.max(5, Math.min(14, rawGap));
  const totalBlockH = fixedSum + gap * gapSlots;
  const extraTop = Math.max(0, Math.min(18, Math.floor((availH - totalBlockH) * 0.32)));

  const heroY = topStart + extraTop;
  const playY = heroY + heroH + gap;
  const gridY = playY + playH + gap;
  const modeStripY = gridY + gridH + gap;
  const utilY = modeStripY + modeStripH + gap;
  const barY = utilY + utilH + gap;

  const socialGap = 8;
  const sbw = (contentW - socialGap * 2) / 3;
  const fits = barY + socialH <= footY - 2;

  return {
    W,
    H,
    padX,
    contentW,
    compact,
    ultraTight,
    fits,
    heroY,
    heroH,
    playY,
    playH,
    gridY,
    cardH,
    cardGap,
    modeStripY,
    modeStripH,
    utilY,
    utilH,
    barY,
    socialH,
    footY,
    noticeH,
    club: { x: padX, y: barY, w: sbw, h: socialH },
    recommend: { x: padX + sbw + socialGap, y: barY, w: sbw, h: socialH },
    remind: { x: padX + (sbw + socialGap) * 2, y: barY, w: sbw, h: socialH },
  };
}

/** 绘制首页全屏内容与热区注册 */
export function renderHomeScreen(app, ctx, W, H, snap) {
  const { rrect, fitCanvasText, drawHeaderVectorIcon, drawLiveCalendarBadge } = app.gfx;

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#38A8FF');
  bg.addColorStop(0.55, '#2563EB');
  bg.addColorStop(1, '#1E3A8A');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // 柔光装饰声波弧（轻盈不喧宾夺主）
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(W * 0.5, app.menuBottom + 44, W * 0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W * 0.5, app.menuBottom + 44, W * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const topY = app.menuTop;
  const h = app.menuHeight;
  const maxRight = app.menuLeft - 8;

  // 顶部栏：星币钱包 + 签到 + 设置（严格避开微信右上角胶囊）
  const gearX = maxRight - h;
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rrect(ctx, gearX, topY, h, h, h * 0.5);
  ctx.fill();
  drawHeaderVectorIcon(ctx, 'gear', gearX + h * 0.5, topY + h * 0.5);
  app._addBtn(gearX, topY, h, h, () => app._openSettingsModal());

  const ckW = 66;
  const ckX = gearX - ckW - 6;
  ctx.fillStyle = snap.canCheckinToday ? '#F59E0B' : 'rgba(255,255,255,0.22)';
  rrect(ctx, ckX, topY, ckW, h, h * 0.5);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(snap.canCheckinToday ? '🎁 签到' : `✓ ${snap.checkinStreak}天`, ckX + ckW * 0.5, topY + h * 0.5);
  app._addBtn(ckX, topY, ckW, h, () => {
    if (app.engine.canClaimDailyCheckin()) {
      app.engine.claimDailyCheckin();
    } else {
      app._openStatsModal('quests');
    }
  });

  const walletW = Math.max(96, ckX - 20);
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rrect(ctx, 14, topY, walletW, h, h * 0.5);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(
    fitCanvasText(ctx, `★ ${snap.totalStars} · ♪ ${snap.coins}`, walletW - 12),
    14 + walletW * 0.5,
    topY + h * 0.5
  );
  app._addBtn(14, topY, walletW, h, () => app._openStatsModal('quests'));

  const lay = app._getHomeLayout(W, H);
  const { padX, contentW } = lay;

  // 1. 品牌区：矢量「蓝箭破弦」小徽标 + 标题 + 副标题
  const titleMidY = lay.heroY + (lay.ultraTight ? 16 : 21);
  const emblemSize = lay.ultraTight ? 28 : 34;
  ctx.font = lay.ultraTight ? 'bold 25px sans-serif' : 'bold 29px sans-serif';
  const titleW = ctx.measureText('箭弦清音').width;
  const groupW = emblemSize + 10 + titleW;
  const startX = (W - groupW) * 0.5;
  drawBrandEmblem(ctx, startX + emblemSize * 0.5, titleMidY, emblemSize);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('箭弦清音', startX + emblemSize + 10, titleMidY + 1);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = lay.ultraTight ? '10px sans-serif' : '11px sans-serif';
  ctx.textAlign = 'center';
  const seasonSt = snap.season || app.engine.getSeasonState();
  const seasonUnlocked = Boolean(snap.unlocks?.modes?.season);
  const seasonSubTag =
    seasonUnlocked && seasonSt && seasonSt.rank
      ? `${seasonSt.meta.code} · ${seasonSt.rank.badge}${seasonSt.rank.shortLabel}`
      : `十二名曲 · v${APP_VERSION}`;
  const parTxt = snap.totalParCrowns > 0 ? ` · 👑${snap.totalParCrowns}最优` : '';
  ctx.fillText(
    fitCanvasText(ctx, `${seasonSubTag}${parTxt} · v${APP_VERSION}`, contentW),
    W * 0.5,
    lay.heroY + lay.heroH - (lay.ultraTight ? 6 : 8)
  );
  if (seasonUnlocked) {
    app._addBtn(padX + 20, lay.heroY + lay.heroH - 18, contentW - 40, 20, () => app._openSeasonModal());
  }

  // 2. 主按钮：闯关之路下一关（插曲 / 关主战自动编排）+ 内嵌境界进度条 + 右上角「琴心连胜」焰标胶囊
  const jInfo = app.engine.getJourneyContinueInfo();

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  rrect(ctx, padX, lay.playY, contentW, lay.playH, 18);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = jInfo.isBoss ? '#B45309' : '#1D4ED8';
  ctx.font = lay.ultraTight ? 'bold 17px sans-serif' : 'bold 19px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const playTitle = jInfo.isFresh
    ? '▶ 开始第 1 关'
    : jInfo.isBoss
      ? `👑 挑战第 ${jInfo.num} 关 · 关主`
      : `▶ 继续第 ${jInfo.num} 关`;
  ctx.fillText(fitCanvasText(ctx, playTitle, contentW - 24), W * 0.5, lay.playY + (lay.ultraTight ? 19 : 22));

  ctx.fillStyle = '#64748B';
  ctx.font = '11px sans-serif';
  const bossTip = jInfo.isBoss ? '首通+20♪' : `距关主${jInfo.stepsToBoss}关`;
  const roundTag = `${jInfo.realm.badge}第${jInfo.blockMap.block + 1}轮`;
  const playSub = jInfo.interlude
    ? `${roundTag} · ${jInfo.icon}${jInfo.label} · ${bossTip}`
    : `${roundTag} · ${jInfo.levelName} · ${jInfo.tierLabel} · ${bossTip}`;
  ctx.fillText(fitCanvasText(ctx, playSub, contentW - 36), W * 0.5, lay.playY + (lay.ultraTight ? 36 : 42));

  // 主按钮内嵌闯关之路本轮 12 关路线图（插曲青色 / 关主金色 / 当前关琥珀）
  const pathW = Math.min(contentW - 48, 250);
  drawJourneyPathCanvas(ctx, jInfo.blockMap.nodes, W * 0.5 - pathW * 0.5, lay.playY + lay.playH - (lay.ultraTight ? 7.5 : 9), pathW);

  // 琴心连胜右上角焰标（>=1 连胜展示，>=2 金橙热焰并提示开局预充能）
  const curStreak = snap.winStreak?.current || 0;
  if (curStreak >= 1) {
    const streakLabel = curStreak >= 2 ? `🔥 ${curStreak}连胜` : `🔥 ${curStreak}胜`;
    ctx.font = 'bold 10px sans-serif';
    const stW = Math.min(82, ctx.measureText(streakLabel).width + 16);
    const stH = 20;
    const stX = padX + contentW - stW - 6;
    const stY = lay.playY - 8;
    const flameGrad = ctx.createLinearGradient(stX, stY, stX + stW, stY);
    if (curStreak >= 5) {
      flameGrad.addColorStop(0, '#DC2626');
      flameGrad.addColorStop(1, '#F59E0B');
    } else if (curStreak >= 2) {
      flameGrad.addColorStop(0, '#EA580C');
      flameGrad.addColorStop(1, '#F59E0B');
    } else {
      flameGrad.addColorStop(0, '#F59E0B');
      flameGrad.addColorStop(1, '#FBBF24');
    }
    ctx.fillStyle = flameGrad;
    rrect(ctx, stX, stY, stW, stH, 10);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(streakLabel, stX + stW * 0.5, stY + stH * 0.5 + 0.5);
  }

  app._addBtn(padX, lay.playY, contentW, lay.playH, () => app._enterPlayMode('journey', jInfo.stepIdx));

  // 3. 2×2 核心玩法与留存卡：每日挑战 | 清音试炼塔 | 唱片装扮 | 悬赏手账
  const todayStr = getTodayKey();
  const todayMonth = Number(todayStr.slice(5, 7));
  const todayDay = String(Number(todayStr.slice(8, 10)));
  const countdownHM = getUtc8CountdownText(Date.now(), false);

  const towerInfo = snap.tower || app.engine.getTowerState();
  const towerUnlocked = Boolean(snap.unlocks?.modes?.tower);
  const dailyUnlocked = Boolean(snap.unlocks?.modes?.daily);
  const towerSub = !towerUnlocked
    ? journeyUnlockTip('tower')
    : towerInfo.activeRun
      ? `续爬 F${towerInfo.activeRun.floor} · ❤×${towerInfo.activeRun.lives}`
      : towerInfo.bestFloor > 0
        ? `本周最高 F${towerInfo.bestFloor}`
        : '周同塔 · 肉鸽祝福';

  const claimableGoals = app.engine.getNewcomerGoalStatuses().filter((g) => g.done && !g.claimed).length;
  const claimableQuests = snap.dailyQuestClaimable || 0;
  const totalRedDot = claimableQuests + claimableGoals;

  const coreCards = [
    {
      id: 'daily',
      label: `每日挑战 ${todayMonth}/${todayDay}`,
      sub: !dailyUnlocked
        ? `🔒 ${journeyUnlockTip('daily')}`
        : snap.dailyCompletedToday
          ? `✓ 已破 · 余${countdownHM}`
          : `全球同题 · 余${countdownHM}`,
      bg: dailyUnlocked ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.12)',
      border: !dailyUnlocked
        ? 'rgba(255,255,255,0.2)'
        : snap.dailyCompletedToday
          ? 'rgba(52,211,153,0.55)'
          : 'rgba(254,240,138,0.45)',
      liveCal: true,
      badgeCount: 0,
      fn: () => {
        if (!dailyUnlocked) {
          app._showToast(`🔒 每日挑战：${journeyUnlockTip('daily')}（可在设置中一键全开）`, 2200);
          return;
        }
        app._enterPlayMode('daily', 0);
      },
    },
    {
      id: 'tower',
      label: '🗼 清音试炼塔',
      sub: towerSub,
      bg: towerUnlocked ? 'rgba(88, 28, 135, 0.48)' : 'rgba(255,255,255,0.14)',
      border: towerUnlocked ? 'rgba(251, 191, 36, 0.58)' : 'rgba(255,255,255,0.2)',
      liveCal: false,
      badgeCount: 0,
      highlight: towerUnlocked && Boolean(towerInfo.activeRun),
      fn: () => {
        if (!towerUnlocked) {
          app._showToast(`🔒 清音试炼塔：${journeyUnlockTip('tower')}（可在设置中一键全开）`, 2200);
          return;
        }
        app._enterTowerMode();
      },
    },
    {
      id: 'album',
      label: '💿 唱片与雅阁',
      sub: '12名曲 · 音灵 · 雅阁 · 10画纸',
      bg: 'rgba(255,255,255,0.17)',
      border: 'rgba(255,255,255,0.22)',
      liveCal: false,
      badgeCount: 0,
      fn: () => app._openAlbumModal('songs1'),
    },
    {
      id: 'stats',
      label: '🎯 悬赏与手账',
      sub: totalRedDot > 0 ? `有 ${totalRedDot} 项奖励待领取！` : '悬赏 · 月历 · 28成就',
      bg: 'rgba(255,255,255,0.17)',
      border: totalRedDot > 0 ? 'rgba(251, 191, 36, 0.72)' : 'rgba(255,255,255,0.22)',
      liveCal: false,
      badgeCount: totalRedDot,
      fn: () => app._openStatsModal(claimableQuests > 0 ? 'quests' : claimableGoals > 0 ? 'goals' : 'quests'),
    },
  ];

  const cardGapX = 10;
  const cw = (contentW - cardGapX) * 0.5;
  coreCards.forEach((c, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const cx = padX + col * (cw + cardGapX);
    const cy = lay.gridY + row * (lay.cardH + lay.cardGap);

    ctx.fillStyle = c.bg;
    rrect(ctx, cx, cy, cw, lay.cardH, 15);
    ctx.fill();
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const titleY = cy + lay.cardH * 0.36;
    const subY = cy + lay.cardH * 0.7;

    if (c.liveCal) {
      drawLiveCalendarBadge(ctx, cx + 21, titleY, 17, todayDay);
      ctx.fillText(fitCanvasText(ctx, c.label, cw - 38), cx + cw * 0.5 + 8, titleY);
    } else {
      ctx.fillText(fitCanvasText(ctx, c.label, cw - 16), cx + cw * 0.5, titleY);
    }

    ctx.fillStyle = c.highlight ? '#FDE047' : 'rgba(255,255,255,0.84)';
    ctx.font = '10px sans-serif';
    ctx.fillText(fitCanvasText(ctx, c.sub, cw - 14), cx + cw * 0.5, subY);

    if (c.badgeCount > 0) {
      const bx = cx + cw - 12;
      const by = cy + 10;
      ctx.beginPath();
      ctx.arc(bx, by, 9, 0, Math.PI * 2);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.min(9, c.badgeCount)), bx, by + 0.5);
    }

    app._addBtn(cx, cy, cw, lay.cardH, c.fn);
  });

  // 4. 紧凑 8 玩法胶囊条：残局 | 禅韵 | 复刻 | 全清 | 机关 | 乐章 | 冲刺 | 周试（随主线闯关之路逐步开放）
  const weekKeyStr = getWeekKey();
  const weekNumLabel = `W${String(Number(weekKeyStr.slice(6)) || 1)}`;
  const modePills = [
    { id: 'endgame', icon: '🎯', lbl: snap.endgameCompletedToday ? '残✓' : '残局' },
    { id: 'zen', icon: '🌿', lbl: '禅韵' },
    { id: 'echo', icon: '🎧', lbl: '复刻' },
    { id: 'clear_all', icon: '✨', lbl: '全清' },
    { id: 'twist', icon: '🧩', lbl: '机关' },
    { id: 'concert', icon: '🎼', lbl: '乐章' },
    { id: 'rush', icon: '⚡', lbl: '冲刺' },
    { id: 'weekly', icon: '', liveWeek: true, lbl: snap.weeklyCompletedThisWeek ? '周✓' : '周试' },
  ];
  const mpGap = W <= 340 ? 3 : 4;
  const mpW = (contentW - mpGap * (modePills.length - 1)) / modePills.length;
  modePills.forEach((mp, idx) => {
    const mx = padX + idx * (mpW + mpGap);
    const my = lay.modeStripY;
    const unlocked = Boolean(snap.unlocks?.modes?.[mp.id]);
    const isNextUnlock = !unlocked && snap.unlocks?.nextUnlock?.id === mp.id;

    ctx.fillStyle = unlocked ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)';
    rrect(ctx, mx, my, mpW, lay.modeStripH, 10);
    ctx.fill();
    // 下一个即将解锁的玩法：琥珀描边，提示「再过 N 关」就开放
    ctx.strokeStyle = isNextUnlock ? '#FDE047' : unlocked ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = isNextUnlock ? 1.6 : 1;
    ctx.stroke();

    ctx.fillStyle = unlocked ? '#FFFFFF' : 'rgba(255,255,255,0.62)';
    ctx.font = W <= 340 ? 'bold 9px sans-serif' : 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (mp.liveWeek && unlocked && mpW >= 42 && typeof app.gfx.drawLiveWeekBadge === 'function') {
      const badgeSize = Math.min(14, lay.modeStripH - 13);
      app.gfx.drawLiveWeekBadge(ctx, mx + 11, my + lay.modeStripH * 0.5, badgeSize, weekNumLabel);
      ctx.fillText(fitCanvasText(ctx, mp.lbl, mpW - 19), mx + mpW * 0.5 + 6, my + lay.modeStripH * 0.5);
    } else {
      const txt = unlocked ? `${mp.liveWeek ? '🏅' : mp.icon}${mp.lbl}` : `🔒${mp.lbl}`;
      if (isNextUnlock) ctx.fillStyle = '#FDE047';
      ctx.fillText(fitCanvasText(ctx, txt, mpW - 3), mx + mpW * 0.5, my + lay.modeStripH * 0.5);
    }

    app._addBtn(mx, my, mpW, lay.modeStripH, () => {
      if (!unlocked) {
        app._showToast(
          isNextUnlock
            ? `🔒 ${mp.lbl}玩法：再过 ${snap.unlocks.nextUnlock.stepsLeft} 关开放（${journeyUnlockTip(mp.id)}）`
            : `🔒 ${mp.lbl}玩法：${journeyUnlockTip(mp.id)}（可在设置中一键全开）`,
          2200
        );
        return;
      }
      const targetIdx =
        mp.id === 'weekly' || mp.id === 'rush' || mp.id === 'zen' || mp.id === 'endgame'
          ? 0
          : app.engine.getSavedLevelIdx(mp.id);
      app._enterPlayMode(mp.id, targetIdx);
    });
  });

  // 5. 四键功能栏：👑 赛季排位 | 🗺 选关 | 👥 接龙 | 🏆 排行
  const utilGap = 6;
  const uw = (contentW - utilGap * 3) / 4;
  const relayUnlocked = Boolean(snap.unlocks?.modes?.relay);
  const seasonRedDot =
    seasonUnlocked && seasonSt
      ? (seasonSt.claimableMilestoneCount || 0) + (seasonSt.pendingSettlement ? 1 : 0)
      : 0;
  const seasonUtilLbl = !seasonUnlocked
    ? '🔒 排位'
    : seasonSt && seasonSt.matches > 0
      ? `${seasonSt.rank.badge}${seasonSt.rank.tierName.slice(0, 2)}`
      : '⚔ 排位赛';
  const utils = [
    {
      lbl: seasonUtilLbl,
      seasonHot: seasonUnlocked,
      badgeCount: seasonRedDot,
      fn: () => {
        if (!seasonUnlocked) {
          app._showToast(`🔒 赛季排位：${journeyUnlockTip('season')}（可在设置中一键全开）`, 2200);
          return;
        }
        app._openSeasonModal();
      },
    },
    { lbl: '🗺 选关', fn: () => app._openLevelsModal('campaign') },
    {
      lbl: relayUnlocked ? '👥 接龙' : '🔒 接龙',
      highlight: relayUnlocked,
      fn: () => {
        if (!relayUnlocked) {
          app._showToast(`🔒 群接龙破阵：${journeyUnlockTip('relay')}（可在设置中一键全开）`, 2200);
          return;
        }
        app._enterRelay(() => app.engine.startRelay());
      },
    },
    {
      lbl: app._activeShareTicket ? '👥 群榜' : '🏆 排行',
      fn: () => app._openFriendRank(seasonSt && seasonSt.matches > 0 ? 'season' : 'campaign'),
    },
  ];
  utils.forEach((ub, i) => {
    const ux = padX + i * (uw + utilGap);
    if (ub.seasonHot) {
      const sg = ctx.createLinearGradient(ux, lay.utilY, ux + uw, lay.utilY + lay.utilH);
      sg.addColorStop(0, '#D97706');
      sg.addColorStop(1, '#B91C1C');
      ctx.fillStyle = sg;
      rrect(ctx, ux, lay.utilY, uw, lay.utilH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(254, 240, 138, 0.78)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      ctx.fillStyle = ub.highlight ? 'rgba(16, 185, 129, 0.42)' : 'rgba(255,255,255,0.21)';
      rrect(ctx, ux, lay.utilY, uw, lay.utilH, 12);
      ctx.fill();
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitCanvasText(ctx, ub.lbl, uw - 8), ux + uw * 0.5, lay.utilY + lay.utilH * 0.5);
    if (ub.badgeCount > 0) {
      const bx = ux + uw - 8;
      const by = lay.utilY + 6;
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText(String(Math.min(9, ub.badgeCount)), bx, by + 0.5);
    }
    app._addBtn(ux, lay.utilY, uw, lay.utilH, ub.fn);
  });

  // 6. 微信官方开放能力 3 键社交栏：游戏圈（原生叠加槽位）| 朋友推荐 | 排行超越提醒
  if (lay.fits) {
    if (!app.social.hasNativeGameClubButton()) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      rrect(ctx, lay.club.x, lay.club.y, lay.club.w, lay.club.h, 11);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💬 游戏圈', lay.club.x + lay.club.w * 0.5, lay.club.y + lay.club.h * 0.5);
      app._addBtn(lay.club.x, lay.club.y, lay.club.w, lay.club.h, () => {
        app._showToast('请在微信手机端体验官方游戏圈社区', 2000);
      });
    }

    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rrect(ctx, lay.recommend.x, lay.recommend.y, lay.recommend.w, lay.recommend.h, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      app.social.hasRecommended ? '✓ 已推荐' : '👍 推荐游戏',
      lay.recommend.x + lay.recommend.w * 0.5,
      lay.recommend.y + lay.recommend.h * 0.5
    );
    app._addBtn(lay.recommend.x, lay.recommend.y, lay.recommend.w, lay.recommend.h, () => app._onRecommendTap());

    ctx.fillStyle = app.social.rankSubscribed ? 'rgba(16,185,129,0.28)' : 'rgba(255,255,255,0.16)';
    rrect(ctx, lay.remind.x, lay.remind.y, lay.remind.w, lay.remind.h, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      app.social.rankSubscribed ? '✓ 已订提醒' : '🔔 超越提醒',
      lay.remind.x + lay.remind.w * 0.5,
      lay.remind.y + lay.remind.h * 0.5
    );
    app._addBtn(lay.remind.x, lay.remind.y, lay.remind.w, lay.remind.h, () => app._onRankRemindTap());
  }

  // 7. 微信小游戏提审铁律：任何屏高（含 320x568 / 360x640 / 375x560 / 375x667）必须 100% 完整绘制 32 字《健康游戏忠告》！
  const noticeFont = W <= 340 ? '9px sans-serif' : '10px sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = noticeFont;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(HEALTH_NOTICE_LINE1, W * 0.5, lay.footY + 8);
  ctx.fillText(HEALTH_NOTICE_LINE2, W * 0.5, lay.footY + 22);
}
