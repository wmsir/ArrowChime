/**
 * 《箭弦清音 · ArrowChime》微信小游戏局内 HUD、音乐 EQ、试炼塔顶栏与 L1 忠告安全带模块 (B2/B3/B5/B6)
 * 特性：
 *  - 9 模式顶栏语义色（含试炼塔专属鎏金暗紫顶栏 + 已选祝福圆标条 + 圣盾碎盾动效）
 *  - 音乐律动条 4 柱动态 EQ + 共鸣满格金色流光边 + 琴心连胜开局 0.4s 预充能动画
 *  - onHeartBreak 0.4s 红心震碎微动效（有限帧播完自动停帧省电）
 *  - 局内悬浮 Ghost PK / 好友求援胶囊（避让右上居中键与 Toast）
 *  - 新号冷启动 L1（snap.showL1HealthNotice）底栏下方强制常驻完整 32 字《健康游戏忠告》（任何屏高永不跳过）
 *  - 严格零 U+FE0E/U+FE0F/U+200D、纯 arcTo 圆角绘制
 */

import { ENSEMBLE_LABELS } from '../core/melodies.js';
import { HEALTH_NOTICE_LINE1, HEALTH_NOTICE_LINE2 } from './home.js';

/** 9 模式顶栏专属语义配色 */
export const MODE_HEADER_THEMES = {
  classic: { stops: ['#3B82F6', '#1D4ED8'], border: null, accent: '#FEF08A' },
  clear_all: { stops: ['#10B981', '#047857'], border: null, accent: '#FEF08A' },
  twist: { stops: ['#8B5CF6', '#5B21B6'], border: null, accent: '#FDE047' },
  concert: { stops: ['#EC4899', '#9D174D'], border: null, accent: '#FEF08A' },
  daily: { stops: ['#F59E0B', '#B45309'], border: null, accent: '#FEF9C3' },
  weekly: { stops: ['#6366F1', '#3730A3'], border: null, accent: '#FEF08A' },
  rush: { stops: ['#F97316', '#C2410C'], border: null, accent: '#FEF08A' },
  custom: { stops: ['#06B6D4', '#0E7490'], border: null, accent: '#FEF08A' },
  tower: { stops: ['#3B1C63', '#1E1038'], border: '#F59E0B', accent: '#FDE047' },
  echo: { stops: ['#14B8A6', '#0E7490'], border: null, accent: '#FEF08A' },
  relay: { stops: ['#10B981', '#065F46'], border: '#FDE047', accent: '#FEF08A' },
  boss: { stops: ['#F59E0B', '#B45309'], border: '#FEF08A', accent: '#FFFFFF' },
  zen: { stops: ['#0F766E', '#115E59'], border: '#5EEAD4', accent: '#CCFBF1' },
  gift: { stops: ['#E11D48', '#881337'], border: '#FDE68A', accent: '#FEF3C7' },
  season: { stops: ['#B91C1C', '#78350F'], border: '#FDE047', accent: '#FEF08A' },
  endgame: { stops: ['#991B1B', '#450A0A'], border: '#FDE047', accent: '#FEF08A' },
};

/** 绘制小型矢量护盾徽标（试炼塔清音护盾） */
function drawVectorShield(ctx, cx, cy, r, active = true) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.86, -r * 0.56);
  ctx.lineTo(r * 0.72, r * 0.34);
  ctx.quadraticCurveTo(0, r * 1.04, 0, r * 1.04);
  ctx.quadraticCurveTo(0, r * 1.04, -r * 0.72, r * 0.34);
  ctx.lineTo(-r * 0.86, -r * 0.56);
  ctx.closePath();
  if (active) {
    const g = ctx.createLinearGradient(0, -r, 0, r);
    g.addColorStop(0, '#34D399');
    g.addColorStop(1, '#059669');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

/** 绘制 4 柱动态音乐 EQ */
function drawMiniEq(ctx, x, cy, snap, nowSec, isDark) {
  const pulse = Math.max(0, Math.min(1, snap.musicPulse || 0));
  const tier = snap.musicTier || 0;
  const active = pulse > 0.04 || tier > 0;
  const barW = 2.6;
  const gap = 2.2;
  const maxH = 14;
  const phases = [0.2, 1.4, 2.7, 4.1];

  ctx.save();
  for (let i = 0; i < 4; i++) {
    const wave = active
      ? 0.25 + 0.75 * Math.abs(Math.sin(nowSec * (5.5 + i * 1.3 + tier * 1.4) + phases[i])) * (0.45 + pulse * 0.55)
      : 0.22 + (i % 2) * 0.14;
    const h = Math.max(3, Math.round(maxH * wave));
    const bx = x + i * (barW + gap);
    const by = cy - h * 0.5;
    ctx.fillStyle =
      tier >= 3
        ? '#F59E0B'
        : tier >= 2
          ? '#3B82F6'
          : isDark
            ? '#7DD3FC'
            : '#2563EB';
    ctx.fillRect(bx, by, barW, h);
  }
  ctx.restore();
}

/** 绘制局内全屏（顶栏 + 音乐条 + 棋盘 + 悬浮胶囊 + 工具栏 + L1 强制忠告带） */
export function renderPlayScreen(app, ctx, W, H, snap, theme) {
  const { rrect, fitCanvasText, drawHeaderVectorIcon, drawVectorHeart } = app.gfx;
  const nowSec = Date.now() / 1000;

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, W, H);

  // 1. 模式专属语义渐变顶栏（音乐礼盒切换玫瑰金，禅韵切青碧）
  const themeKey = snap.isMusicalGift
    ? 'gift'
    : snap.relay
      ? 'relay'
      : snap.journey && snap.journey.isBoss && !snap.isShareChallenge
        ? 'boss'
        : snap.mode;
  const modeTheme = MODE_HEADER_THEMES[themeKey] || MODE_HEADER_THEMES.classic;
  const hdrGrad = ctx.createLinearGradient(0, 0, W, app.headerHeight);
  hdrGrad.addColorStop(0, modeTheme.stops[0]);
  hdrGrad.addColorStop(1, modeTheme.stops[1]);
  ctx.fillStyle = hdrGrad;
  ctx.fillRect(0, 0, W, app.headerHeight);
  if (modeTheme.border) {
    ctx.fillStyle = modeTheme.border;
    ctx.fillRect(0, app.headerHeight - 2, W, 2);
  }

  const row1Y = app.menuTop;
  const row1H = app.menuHeight;
  const mid1Y = row1Y + row1H * 0.5;

  // 左侧「首页」圆键（与右侧功能键同规格，把宽度让给关卡标题；新号冷启动 L1 也保留随时回首页）
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rrect(ctx, 12, row1Y, row1H, row1H, row1H * 0.5);
  ctx.fill();
  drawHeaderVectorIcon(ctx, 'home', 12 + row1H * 0.5, mid1Y);
  ctx.textBaseline = 'middle';
  app._addBtn(12, row1Y, row1H, row1H, () => app._returnHome());
  const titleX = 12 + row1H + 10;

  // 右侧 3 枚功能圆键（严格左移避让微信胶囊）
  const iconBtns = [
    { kind: 'sound', fn: () => app.engine.toggleMute() },
    { kind: 'gear', fn: () => app._openSettingsModal() },
    { kind: 'disc', fn: () => app._openAlbumModal('songs1') },
  ];
  let rightCursor = app.menuLeft - 8;
  iconBtns.forEach((ib) => {
    rightCursor -= row1H + 4;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, rightCursor, row1Y, row1H, row1H, row1H * 0.5);
    ctx.fill();
    drawHeaderVectorIcon(ctx, ib.kind, rightCursor + row1H * 0.5, mid1Y, Boolean(snap.muted));
    app._addBtn(rightCursor, row1Y, row1H, row1H, ib.fn);
  });

  // 关卡标题（绝不压扁；点击非塔模式直接选关）
  ctx.textAlign = 'left';
  ctx.fillStyle = snap.mode === 'tower' || snap.mode === 'season' ? '#FDE047' : '#FFFFFF';
  const INTERLUDE_SHORT = { clear_all: '全清', twist: '机关', concert: '乐章', echo: '复刻' };
  const journeyTag = snap.journey
    ? snap.journey.isBoss
      ? '👑关主'
      : snap.journey.interlude
        ? `${snap.journey.icon}${INTERLUDE_SHORT[snap.journey.interlude] || snap.modeInfo?.title || ''}`
        : snap.spec.name
    : '';
  const rawTitle = snap.isMusicalGift
    ? `🎁 音乐礼盒 ·《${snap.songShortName || '神秘曲'}》`
    : snap.mode === 'endgame'
      ? `🎯 极限残局 · ${(snap.spec?.date || '').slice(5) || '今日'}`
      : snap.mode === 'season' && snap.seasonMatch
      ? `${snap.seasonMatch.promoActive ? '⚔ 晋级赛' : `⚔ ${snap.season?.meta?.code || 'S1'}排位`} · ${snap.season?.rank?.badge || ''}${snap.season?.rank?.shortLabel || ''}`
      : snap.mode === 'zen'
      ? `🌿 禅韵第 ${snap.spec.num} 盘 · ${snap.shape?.name || ''}`
      : snap.relay
    ? snap.relay.role === 'active'
      ? `👥 接龙第${snap.relay.myTurnNum}棒`
      : '👥 群接龙'
    : snap.journey && !snap.isShareChallenge
      ? `第${snap.journey.num}关·${journeyTag}`
      : snap.mode === 'echo' && !snap.isShareChallenge
        ? `🎧 第${snap.spec.num}句 · ${snap.echo?.songName || snap.spec.name}`
        : snap.isShareChallenge
    ? snap.challengeMeta?.isHelpRequest
      ? '🆘 好友求援破阵'
      : snap.challengeMeta?.isPastPeriod
        ? '📅 往期同题练习'
        : '⚔ 好友同题挑战'
    : snap.mode === 'tower'
      ? `🗼 试炼塔 F${snap.towerFloor || 1}${snap.spec?.isTowerBoss ? ' · 塔主' : ''}`
      : snap.mode === 'daily' || snap.mode === 'weekly' || snap.mode === 'rush' || snap.mode === 'custom'
        ? snap.spec.name
        : snap.mode === 'concert'
          ? `第${snap.spec.num}乐章 · ${snap.spec.name}`
          : `第${snap.spec.num}关 · ${snap.spec.name}`;
  // 自适应字号：14 → 13 → 12px 仍放不下才省略，长标题不再一律被截成「第10关 · …」
  const titleMaxW = Math.max(72, rightCursor - titleX - 6);
  for (const fs of [14, 13, 12]) {
    ctx.font = `bold ${fs}px sans-serif`;
    if (ctx.measureText(rawTitle).width <= titleMaxW) break;
  }
  ctx.fillText(fitCanvasText(ctx, rawTitle, titleMaxW), titleX, mid1Y);
  app._addBtn(titleX - 2, row1Y, titleMaxW, row1H, () => {
    if (snap.mode === 'tower') {
      const ts = snap.tower || app.engine.getTowerState();
      const bt = ts.activeRun?.buildTitle || '纯技破塔流';
      app._showToast(`🗼 试炼塔 F${snap.towerFloor || 1} · ${bt} · 今日塔币 ${ts.dailyCoinsEarned}/60♪`, 2400);
    } else if (snap.mode === 'season') {
      const ss = snap.season || app.engine.getSeasonState();
      app._showToast(
        `👑 ${ss.meta.fullName} · ${ss.rank.fullLabel} · 勇者 ${ss.bravery}/${ss.braveryCap}`,
        2400
      );
    } else if (snap.mode === 'zen') {
      app._openAlbumModal('songs1');
    } else {
      app._openLevelsModal('campaign');
    }
  });

  // 第 2 行：模式数据 + 试炼塔祝福圆标条 + 连击 + 护盾 + 3 颗高清矢量红心（含碎心动画）
  const row2Y = app.menuBottom + 20;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  const totalHearts = Math.max(1, Math.min(3, Number(snap.maxLives) || 3));
  const heartGap = 21;
  const heartRightCx = W - 20;
  const heartsLeftEdge = heartRightCx - (totalHearts - 1) * heartGap - 12;

  const hasTowerShield = snap.mode === 'tower' && Boolean(snap.towerShieldReady);
  const hasTicketShield = !hasTowerShield && Boolean(snap.ticketShieldReady);
  const hasAssistShield = !hasTowerShield && !hasTicketShield && (snap.failAssistShieldLeft || 0) > 0;
  const showShieldSlot = hasTowerShield || hasTicketShield || hasAssistShield || Boolean(app._shieldBreakAnim);
  const shieldCx = heartsLeftEdge - 10;
  const rightStatsLimit = showShieldSlot ? shieldCx - 16 : heartsLeftEdge - 8;

  if (snap.mode === 'zen') {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`🌿 静心解压 · 已完成 ${snap.zenClearedSession || 0} 盘 · 零扣心`, 14, row2Y);

    // 禅模式右侧快捷胶囊：换一盘 | 环境音开关
    const nextW = 54;
    const ambW = 58;
    const nextX = W - 12 - nextW;
    const ambX = nextX - 6 - ambW;
    const ambOn = snap.settings?.ambientEnabled !== false;

    ctx.fillStyle = ambOn ? 'rgba(94, 234, 212, 0.34)' : 'rgba(255,255,255,0.16)';
    rrect(ctx, ambX, row2Y - 10, ambW, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ambOn ? '🌊轻音开' : '🌊轻音关', ambX + ambW * 0.5, row2Y + 0.5);
    app._addBtn(ambX, row2Y - 11, ambW, 22, () => app.engine.setAmbientEnabled(!ambOn));

    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    rrect(ctx, nextX, row2Y - 10, nextW, 20, 10);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('换一盘 ›', nextX + nextW * 0.5, row2Y + 0.5);
    app._addBtn(nextX, row2Y - 11, nextW, 22, () => {
      app._enterPlayMode('zen', (snap.zenStage || 0) + 1);
    });
    ctx.textAlign = 'left';
  } else if (snap.relay) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 12px sans-serif';
    const r = snap.relay;
    const relayMeta =
      r.role === 'active'
        ? `本棒剩 ${r.turnMovesLeft}/${r.movesPerTurn} 步 · 全龙 ${r.totalMoves} 步`
        : `已传 ${r.turns} 棒 · 全龙 ${r.totalMoves} 步`;
    ctx.fillText(fitCanvasText(ctx, relayMeta, rightStatsLimit - 18), 14, row2Y);
  } else if (snap.echo) {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 12px sans-serif';
    const echoMeta = `🎧 复刻 ${snap.echo.played}/${snap.echo.total} · ${snap.moves}步 · ♪${snap.coins}`;
    ctx.fillText(fitCanvasText(ctx, echoMeta, rightStatsLimit - 18), 14, row2Y);
  } else if (snap.mode === 'season' && snap.seasonMatch) {
    const sm = snap.seasonMatch;
    const lowTime = sm.timeLeft <= 15;
    ctx.fillStyle = lowTime ? '#FEF08A' : 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 12px sans-serif';
    const promoPart = sm.promoActive ? `晋级 ${sm.promoWins}胜${sm.promoLosses}负 · ` : '';
    const seasonMeta = `${promoPart}⏰ ${Math.ceil(sm.timeLeft)}秒 · ${snap.moves}/${snap.parMoves}步`;
    ctx.fillText(fitCanvasText(ctx, seasonMeta, rightStatsLimit - 18), 14, row2Y);
  } else if (snap.mode === 'endgame') {
    const remSteps = Math.max(0, (snap.moveLimit || snap.parMoves + 1) - (snap.moves || 0));
    ctx.fillStyle = remSteps <= 1 ? '#FEF08A' : 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 12px sans-serif';
    const egMeta = `🎯 剩 ${remSteps} 步 · 限${snap.moveLimit || snap.parMoves + 1}步 · 破局率${snap.spec?.globalPassRate || 22}%`;
    ctx.fillText(fitCanvasText(ctx, egMeta, rightStatsLimit - 18), 14, row2Y);
  } else if (snap.mode === 'rush') {
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`⏰ ${Math.max(0, app.engine.rushTimeLeft).toFixed(1)}秒 · 积分 ${snap.rushScore}`, 14, row2Y);
  } else if (snap.mode === 'tower') {
    const tRun = snap.tower?.activeRun;
    const tScore = tRun ? tRun.score : 0;
    const baseTxt = `分 ${tScore} · `;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(baseTxt, 14, row2Y);
    let curX = 14 + ctx.measureText(baseTxt).width;
    ctx.fillStyle = '#FDE047';
    const coinTxt = `♪${snap.coins}`;
    ctx.fillText(coinTxt, curX, row2Y);
    curX += ctx.measureText(coinTxt).width + 8;

    // 试炼塔已选祝福小圆标条（可点击查看流派祝福说明）
    const ownedBlessings = snap.towerBlessings || [];
    const maxBadges = Math.min(ownedBlessings.length, Math.max(0, Math.floor((rightStatsLimit - curX) / 22)));
    for (let i = 0; i < maxBadges; i++) {
      const b = ownedBlessings[i];
      const bcx = curX + i * 22 + 9;
      ctx.beginPath();
      ctx.arc(bcx, row2Y, 9.5, 0, Math.PI * 2);
      ctx.fillStyle = b.color || '#7C3AED';
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(b.icon || '✦', bcx, row2Y + 0.5);
      app._addBtn(bcx - 10, row2Y - 11, 20, 22, () => {
        app._showToast(`${b.icon} ${b.name}：${b.shortDesc}`, 2200);
      });
    }
    ctx.textAlign = 'left';
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '12px sans-serif';
    const baseMeta = `${snap.diffTier?.label || '入门 ★'} · ${snap.moves}/${snap.parMoves}步 · `;
    ctx.fillText(baseMeta, 14, row2Y);
    let curX = 14 + ctx.measureText(baseMeta).width;
    ctx.fillStyle = modeTheme.accent || '#FEF08A';
    ctx.font = 'bold 12px sans-serif';
    const coinStr = `♪${snap.coins}`;
    ctx.fillText(coinStr, curX, row2Y);
    curX += ctx.measureText(coinStr).width + 6;
    const ws = snap.winStreak?.current || 0;
    if (ws >= 2 && !snap.isShareChallenge && curX + 46 < rightStatsLimit && snap.combo < 3) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`🔥${ws}连胜`, curX, row2Y);
    }
  }

  // 连击火焰徽标
  if (snap.combo >= 3) {
    ctx.fillStyle = snap.feverActive ? '#FDE047' : '#FEF08A';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(snap.feverActive ? `⚡×${snap.combo}` : `🔥×${snap.combo}`, rightStatsLimit, row2Y);
  }

  // 试炼塔清音护盾 / 幸运护心锦囊 / 连败护航首错护盾 + 碎盾动效
  if (showShieldSlot) {
    if (hasTowerShield || hasTicketShield || hasAssistShield) {
      drawVectorShield(ctx, shieldCx, row2Y, 8.2, true);
      app._addBtn(shieldCx - 11, row2Y - 11, 22, 22, () => {
        app._showToast(
          hasTowerShield
            ? '🛡 试炼塔清音护盾就绪：可抵挡 1 次失误免扣心'
            : hasTicketShield
              ? '🛡 护心圣盾锦囊就绪：本局首次误触免扣红心'
              : '🛡 连败护航已开启：本局首次误触免扣心',
          2200
        );
      });
    }
    if (app._shieldBreakAnim) {
      const p = Math.min(1, app._shieldBreakAnim.age / app._shieldBreakAnim.dur);
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2.4 * (1 - p * 0.5);
      ctx.beginPath();
      ctx.arc(shieldCx, row2Y, 8 + p * 18, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI * 2 * k) / 6 + 0.3;
        const dist = 6 + p * 20;
        ctx.fillStyle = k % 2 === 0 ? '#34D399' : '#FDE047';
        ctx.fillRect(shieldCx + Math.cos(ang) * dist - 2, row2Y + Math.sin(ang) * dist - 2, 4, 4);
      }
      ctx.restore();
    }
  }

  // 3 颗矢量红心 + onHeartBreak 0.4s 震碎动效（禅韵解压模式零扣心不显示红心）
  if (snap.mode !== 'zen') {
    const hb = app._heartBreakAnim;
    for (let i = 0; i < totalHearts; i++) {
      let hx = heartRightCx - (totalHearts - 1 - i) * heartGap;
      let hy = row2Y + 0.5;
      if (hb && i === hb.lostIdx) {
        const p = Math.min(1, hb.age / hb.dur);
        const shake = Math.sin(p * Math.PI * 6) * (1 - p) * 3.8;
        hx += shake;
        drawVectorHeart(ctx, hx, hy, 8.2, false);
        // 飞溅红心碎片
        ctx.save();
        ctx.globalAlpha = 1 - p;
        for (let s = 0; s < 6; s++) {
          const ang = (Math.PI * 2 * s) / 6 - 0.5;
          const dist = 5 + p * 16;
          ctx.fillStyle = s % 2 === 0 ? '#FF6B81' : '#E11D48';
          ctx.beginPath();
          ctx.arc(hx + Math.cos(ang) * dist, hy + Math.sin(ang) * dist + p * 6, 2.3 * (1 - p * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      } else {
        drawVectorHeart(ctx, hx, hy, 8.2, i < snap.lives);
      }
    }
  }

  // 2. 音乐律动条（4 柱动态 EQ + 共鸣满格金色流光边 + 预充能动画）
  const barY = app.headerHeight + 4;
  // 右侧动作键：共鸣齐飞 / 🎧 重听 / 👥 交棒（同一槽位，互斥）
  const showEchoBtn = Boolean(snap.echo) && snap.status === 'playing';
  const showRelayBtn = Boolean(snap.relay) && snap.relay.role === 'active';
  const hasSideBtn = snap.chordReady || showEchoBtn || showRelayBtn;
  const barW = hasSideBtn ? W - 126 : W - 28;
  ctx.fillStyle = theme.isDark ? '#1E293B' : '#F1F5F9';
  rrect(ctx, 14, barY, barW, 28, 14);
  ctx.fill();

  let displayCharge = snap.harmonyCharge || 0;
  if (app._preChargeAnim && snap.preChargeApplied > 0) {
    const p = Math.min(1, app._preChargeAnim.age / app._preChargeAnim.dur);
    const eased = 1 - Math.pow(1 - p, 3);
    displayCharge = Math.round(snap.harmonyCharge * eased);
  }
  if (displayCharge > 0) {
    const fillGrad = ctx.createLinearGradient(14, barY, 14 + barW, barY);
    if (snap.chordReady) {
      fillGrad.addColorStop(0, 'rgba(245, 158, 11, 0.28)');
      fillGrad.addColorStop(1, 'rgba(250, 204, 21, 0.36)');
    } else if (app._preChargeAnim) {
      fillGrad.addColorStop(0, 'rgba(249, 115, 22, 0.28)');
      fillGrad.addColorStop(1, 'rgba(245, 158, 11, 0.24)');
    } else {
      fillGrad.addColorStop(0, 'rgba(59, 130, 246, 0.2)');
      fillGrad.addColorStop(1, 'rgba(99, 102, 241, 0.22)');
    }
    ctx.fillStyle = fillGrad;
    rrect(ctx, 14, barY, Math.max(18, (barW * displayCharge) / 100), 28, 14);
    ctx.fill();
  }

  // 共鸣满格流光边框
  if (snap.chordReady) {
    const shimmer = 0.5 + 0.5 * Math.sin(nowSec * 5.2);
    const borderGrad = ctx.createLinearGradient(
      14 + shimmer * barW * 0.4,
      barY,
      14 + barW - (1 - shimmer) * barW * 0.3,
      barY + 28
    );
    borderGrad.addColorStop(0, '#F59E0B');
    borderGrad.addColorStop(0.5, '#FEF08A');
    borderGrad.addColorStop(1, '#EA580C');
    ctx.strokeStyle = borderGrad;
    ctx.lineWidth = 2;
    rrect(ctx, 14, barY, barW, 28, 14);
    ctx.stroke();
  }

  // 4 柱动态 EQ
  drawMiniEq(ctx, 24, barY + 14, snap, nowSec, theme.isDark);

  ctx.fillStyle = theme.isDark ? '#F8FAFC' : '#1E293B';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const barLabel = snap.echo
    ? `《${snap.echo.songName}》 ${snap.echo.played}/${snap.echo.total} 音${snap.echo.demoActive ? ' · 示范中' : ''}`
    : `${snap.songShortName} (${snap.phraseProgress?.stepInPhrase || 0}/${snap.phraseProgress?.phraseLength || 8}) · ${ENSEMBLE_LABELS[snap.musicTier] || '清音独奏'}`;
  ctx.fillText(fitCanvasText(ctx, barLabel, barW - 44), 48, barY + 14);
  app._addBtn(14, barY, barW, 28, () => app._openAlbumModal('songs1'));

  if (snap.chordReady) {
    const cbX = W - 106;
    const pulseScale = 0.96 + 0.04 * Math.sin(nowSec * 6.5);
    ctx.save();
    ctx.translate(cbX + 46, barY + 14);
    ctx.scale(pulseScale, pulseScale);
    const cbGrad = ctx.createLinearGradient(-46, -14, 46, 14);
    cbGrad.addColorStop(0, '#F59E0B');
    cbGrad.addColorStop(1, '#EA580C');
    ctx.fillStyle = cbGrad;
    rrect(ctx, -46, -14, 92, 28, 14);
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('✨ 共鸣齐飞', 0, 0.5);
    ctx.restore();
    app._addBtn(cbX, barY, 92, 28, () => app.engine.triggerChordBurst());
  } else if (showEchoBtn || showRelayBtn) {
    const sbX = W - 106;
    const enabled = showEchoBtn
      ? !snap.echo.demoActive && snap.echo.replaysLeft > 0
      : Boolean(snap.relay.canEndTurn);
    const label = showEchoBtn
      ? snap.echo.demoActive
        ? '🎧 示范中'
        : `🎧 重听×${snap.echo.replaysLeft}`
      : snap.relay.canEndTurn
        ? '👥 交棒'
        : '👥 先放1支';
    ctx.save();
    ctx.globalAlpha = enabled ? 1 : 0.55;
    const sbGrad = ctx.createLinearGradient(sbX, barY, sbX + 92, barY + 28);
    sbGrad.addColorStop(0, showEchoBtn ? '#06B6D4' : '#10B981');
    sbGrad.addColorStop(1, showEchoBtn ? '#0E7490' : '#047857');
    ctx.fillStyle = sbGrad;
    rrect(ctx, sbX, barY, 92, 28, 14);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(label, sbX + 46, barY + 14.5);
    ctx.restore();
    if (enabled) {
      app._addBtn(sbX, barY, 92, 28, () => {
        if (showEchoBtn) app.engine.replayEchoPhrase();
        else app.engine.endRelayTurn();
      });
    }
  }

  // 3. 主棋盘画布
  ctx.drawImage(app.boardCanvas, 0, app.boardTop, W, app.boardHeight);

  // 4. 局内悬浮 Ghost PK / 音乐礼盒 / 好友求援胶囊（顶部居中 24px，避开右上居中键与 Toast）
  const hasPkCapsule = Boolean(
    snap.isMusicalGift ||
      (snap.isShareChallenge &&
        snap.challengeMeta &&
        (snap.challengeMeta.isHelpRequest ||
          Number(snap.challengeMeta.friendMoves) > 0 ||
          snap.challengeMeta.isPastPeriod))
  );
  let modeCapsule = null;
  if (snap.mode === 'season' && snap.seasonMatch && snap.status === 'playing') {
    const sm = snap.seasonMatch;
    const myPct = Math.round((sm.playerProgress || 0) * 100);
    const rvPct = Math.round((sm.rivalProgress || 0) * 100);
    const leading = myPct >= rvPct;
    const danger = rvPct >= 80 && !leading;
    const barMaxW = snap.isPannedOrZoomed ? Math.max(168, W - 156) : W - 28;
    const bx0 = snap.isPannedOrZoomed ? Math.max(12, Math.min((W - barMaxW) * 0.5, W - 82 - barMaxW)) : 14;
    const by0 = app.boardTop + 6;
    const bh = 26;

    ctx.fillStyle = danger ? 'rgba(185, 28, 28, 0.92)' : 'rgba(15, 23, 42, 0.84)';
    rrect(ctx, bx0, by0, barMaxW, bh, 13);
    ctx.fill();
    ctx.strokeStyle = danger ? '#FCA5A5' : leading ? 'rgba(52, 211, 153, 0.72)' : 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // 迷你双侧进度底条
    const innerPad = 8;
    const trackX = bx0 + innerPad;
    const trackY = by0 + bh - 6;
    const trackW = barMaxW - innerPad * 2;
    const halfW = (trackW - 4) * 0.5;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rrect(ctx, trackX, trackY, halfW, 3.2, 1.6);
    ctx.fill();
    rrect(ctx, trackX + halfW + 4, trackY, halfW, 3.2, 1.6);
    ctx.fill();
    if (myPct > 0) {
      ctx.fillStyle = '#34D399';
      rrect(ctx, trackX, trackY, Math.max(3, (halfW * myPct) / 100), 3.2, 1.6);
      ctx.fill();
    }
    if (rvPct > 0) {
      const rw = Math.max(3, (halfW * rvPct) / 100);
      ctx.fillStyle = '#FB7185';
      rrect(ctx, trackX + trackW - rw, trackY, rw, 3.2, 1.6);
      ctx.fill();
    }

    ctx.font = 'bold 10px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#6EE7B7';
    ctx.fillText(`我 ${myPct}%`, bx0 + 10, by0 + 10.5);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FDE047';
    ctx.fillText(danger ? '⚠ 紧追' : '⚔ VS', bx0 + barMaxW * 0.5, by0 + 10.5);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FDA4AF';
    ctx.fillText(
      fitCanvasText(ctx, `${sm.rivalBadge}${sm.rivalName} ${rvPct}%`, Math.max(66, barMaxW * 0.45)),
      bx0 + barMaxW - 10,
      by0 + 10.5
    );
    modeCapsule = { customDrawn: true };
  } else if (snap.relay) {
    const r = snap.relay;
    modeCapsule =
      r.role === 'active'
        ? { bg: '#059669', txt: `👥 第${r.myTurnNum}棒 · 还可放飞 ${r.turnMovesLeft} 支 · 共享❤${snap.lives}` }
        : r.status === 'done'
          ? { bg: '#D97706', txt: `🎉 ${r.turns} 棒接力破阵成功` }
          : r.status === 'failed'
            ? { bg: '#DC2626', txt: `💔 第 ${r.turns} 棒心碎` }
            : { bg: '#475569', txt: `⏳ 等待群友接第 ${r.turns + 1} 棒` };
  } else if (snap.echo && snap.status === 'playing') {
    modeCapsule = snap.echo.demoActive
      ? { bg: '#0891B2', txt: '🎧 认真听：发光的音符箭就是演奏顺序' }
      : { bg: '#0F766E', txt: `🎧 下一个音：第 ${snap.echo.nextOrder}/${snap.echo.total} 个` };
  } else if (snap.bossState && snap.status === 'playing') {
    const bs = snap.bossState;
    const urgent = bs.counter <= 1;
    modeCapsule = {
      bg: urgent ? '#B91C1C' : '#92400E',
      txt: `👑 ${bs.name}蓄力：剩${bs.counter}步【${bs.abilityLabel}】· 铃音/共鸣/妙手可破防`,
    };
  } else if (snap.mode === 'tower' && Array.isArray(snap.towerSynergies) && snap.towerSynergies.length > 0 && snap.status === 'playing') {
    const synNames = snap.towerSynergies.map((sy) => `${sy.icon}${sy.name}`).join(' · ');
    modeCapsule = { bg: '#6D28D9', txt: `⚡ 流派觉醒：${synNames}` };
  }
  if (!hasPkCapsule && modeCapsule && !modeCapsule.customDrawn) {
    ctx.font = 'bold 11px sans-serif';
    const maxCapW = snap.isPannedOrZoomed ? Math.max(130, W - 168) : W - 40;
    const capTxt = fitCanvasText(ctx, modeCapsule.txt, maxCapW - 22);
    const cw = Math.min(maxCapW, ctx.measureText(capTxt).width + 24);
    const cx0 = snap.isPannedOrZoomed ? Math.min((W - cw) * 0.5, W - 82 - cw) : (W - cw) * 0.5;
    const cy0 = app.boardTop + 6;
    ctx.fillStyle = modeCapsule.bg;
    rrect(ctx, Math.max(12, cx0), cy0, cw, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(capTxt, Math.max(12, cx0) + cw * 0.5, cy0 + 12);
  }
  if (hasPkCapsule) {
    const meta = snap.challengeMeta || {};
    let pillBg = '#475569';
    let pillTxt = '📅 往期同题练习';
    if (snap.isMusicalGift) {
      pillBg = '#E11D48';
      pillTxt = `🎁 好友送你《${snap.songShortName || '神秘曲'}》· 解开听祝福`;
    } else if (meta.isHelpRequest) {
      pillBg = '#EA580C';
      pillTxt = '🆘 好友求援 · 帮TA破局';
    } else if (Number(meta.friendMoves) > 0) {
      const fm = Number(meta.friendMoves);
      pillBg = snap.moves < fm ? '#059669' : snap.moves === fm ? '#D97706' : '#EA580C';
      pillTxt = `⚔ 好友 ${fm}步 · 当前 ${snap.moves}步`;
    }
    ctx.font = 'bold 11px sans-serif';
    const maxPillW = snap.isPannedOrZoomed ? Math.max(130, W - 168) : W - 40;
    const fitTxt = fitCanvasText(ctx, pillTxt, maxPillW - 22);
    const pw = Math.min(maxPillW, ctx.measureText(fitTxt).width + 24);
    const px = snap.isPannedOrZoomed ? Math.min((W - pw) * 0.5, W - 82 - pw) : (W - pw) * 0.5;
    const py = app.boardTop + 6;
    ctx.fillStyle = pillBg;
    rrect(ctx, Math.max(12, px), py, pw, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitTxt, Math.max(12, px) + pw * 0.5, py + 12);
  }

  // 左上轻量对局录屏胶囊（仅在微信/抖音支持录屏且无居中胶囊时展示，绝不遮挡居中胶囊）
  if (app.social && app.social.isRecorderSupported() && !hasPkCapsule && !modeCapsule) {
    const recOn = Boolean(app.social.isRecording);
    const recX = 12;
    const recY = app.boardTop + 6;
    ctx.fillStyle = recOn ? 'rgba(220, 38, 38, 0.88)' : 'rgba(15, 23, 42, 0.62)';
    rrect(ctx, recX, recY, 64, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(recOn ? '⏹ 录屏中' : '🎬 录屏', recX + 32, recY + 12);
    app._addBtn(recX, recY, 64, 24, () => app._toggleGameRecording());
  }

  // 右上「◎ 居中」重置相机胶囊
  if (snap.isPannedOrZoomed) {
    const rcX = W - 74;
    const rcY = app.boardTop + 6;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    rrect(ctx, rcX, rcY, 62, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('◎ 居中', rcX + 31, rcY + 12);
    app._addBtn(rcX, rcY, 62, 24, () => app.engine.resetCamera());
  }

  // 🐾 伴奏小音灵局内律动挂件（坐落于棋盘左下安全角，随音乐脉冲轻盈律动，绝不遮挡箭头与操作栏）
  const activePet = snap.companion && snap.companion.active;
  if (activePet && snap.status === 'playing' && !snap.isOnboarding && app.boardHeight >= 250) {
    const bob = Math.sin(nowSec * 3.4) * 2.2 - (snap.musicPulse || 0) * 3.8;
    const petR = 17;
    const pcx = 30;
    const pcy = app.boardTop + app.boardHeight - 54 + bob;
    ctx.save();
    if (snap.combo >= 3) {
      ctx.beginPath();
      ctx.arc(pcx, pcy, petR + 4 + Math.sin(nowSec * 8) * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(pcx, pcy, petR, 0, Math.PI * 2);
    ctx.fillStyle = theme.isDark ? 'rgba(30, 41, 59, 0.88)' : 'rgba(255, 255, 255, 0.92)';
    ctx.fill();
    ctx.strokeStyle = snap.combo >= 3 ? '#F59E0B' : activePet.color || '#0D9488';
    ctx.lineWidth = snap.combo >= 3 ? 2 : 1.5;
    ctx.stroke();

    ctx.font = '15px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(activePet.icon || '🐱', pcx, pcy - 1);

    // 底部等级小标签
    ctx.fillStyle = activePet.color || '#0D9488';
    rrect(ctx, pcx - 14, pcy + 10, 28, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 8px sans-serif';
    ctx.fillText(`Lv.${activePet.stage?.level || 1}`, pcx, pcy + 16.5);
    ctx.restore();

    app._addBtn(pcx - petR - 4, app.boardTop + app.boardHeight - 74, petR * 2 + 8, petR * 2 + 12, () => {
      if (snap.mode === 'season' || snap.mode === 'rush') {
        app._showToast(`${activePet.icon} ${activePet.name}(Lv.${activePet.stage?.level || 1})：${activePet.perkDesc}`, 2400);
      } else {
        app._openAlbumModal('companion');
      }
    });
  }

  // 棋盘底部轻盈引导条
  let subText = '';
  if (snap.toolMode === 'reverse') subText = '反转模式：点击任意箭头翻转首尾（自动防死锁）';
  else if (snap.eagleEyeRemainingSec > 0)
    subText = `🔦 灵眸透视生效中（剩余 ${Math.ceil(snap.eagleEyeRemainingSec)} 秒免费射线预览）`;
  else if (snap.isOnboarding) subText = '👆 点击前方无遮挡的黑色箭头飞出，解救中央蓝箭！';
  else if (snap.relay && snap.relay.role === 'active' && snap.relay.newcomer)
    subText = '👆 点前方无遮挡的箭头让它飞出（发光的那支就能飞），群友合力救出蓝箭';
  else if (snap.relay && snap.relay.role === 'active')
    subText = `👥 每棒最多 ${snap.relay.movesPerTurn} 支，用完自动交棒 · 救出蓝箭的人 +30♪`;
  else if (snap.relay) subText = '👥 点「分享」把接龙卡片发到群里，或回首页发起一条新接龙';
  else if (snap.echo && !snap.bonusClearing) subText = '🎧 按示范的发光顺序放飞音符箭；奏错扣 1 心，普通箭可随意开路';
  else if (snap.bonusClearing) subText = '✨ 蓝箭已脱困！全向自由拨弦清场领 +15♪！';
  else if (snap.spec && snap.spec.desc) subText = snap.spec.desc;
  if (subText) {
    const sy = app.boardTop + app.boardHeight - 27;
    ctx.fillStyle =
      snap.toolMode === 'reverse'
        ? 'rgba(124, 58, 237, 0.9)'
        : theme.isDark
          ? 'rgba(30, 41, 59, 0.9)'
          : 'rgba(248, 250, 252, 0.92)';
    rrect(ctx, 14, sy, W - 28, 23, 11.5);
    ctx.fill();
    ctx.fillStyle = snap.toolMode === 'reverse' ? '#FFFFFF' : theme.isDark ? '#E2E8F0' : '#475569';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitCanvasText(ctx, subText, W - 46), W * 0.5, sy + 11.5);
  }

  // 5. 渐进解锁工具栏
  const dockY = app.boardTop + app.boardHeight + 6;
  const uTools = snap.unlocks?.tools || {
    hint: true,
    restart: true,
    sightlines: true,
    reverse: true,
    undo: true,
    zoom: true,
  };
  const isSeasonMode = snap.mode === 'season';
  const isEndgameMode = snap.mode === 'endgame';
  const isHintBlocked = isSeasonMode || isEndgameMode;
  const allTools = [
    {
      key: 'hint',
      show: true,
      val: isHintBlocked ? '禁' : snap.isFreeOnboardingHints ? '∞' : String(snap.remainingHints),
      name: isSeasonMode ? '排位公平' : isEndgameMode ? '残局禁示' : '提示',
      color: isHintBlocked ? '#94A3B8' : '#2563EB',
      active: !isHintBlocked && Boolean(snap.idleNudge),
      disabled: isHintBlocked,
      fn: () => app._onHintTap(),
    },
    {
      key: 'sightlines',
      show: Boolean(uTools.sightlines || snap.eagleEyeRemainingSec > 0),
      val: snap.eagleEyeRemainingSec > 0 ? `${Math.ceil(snap.eagleEyeRemainingSec)}s` : snap.showSightlines ? 'ON' : '◎',
      name: '射线',
      color: '#0284C7',
      active: snap.showSightlines,
      disabled: false,
      fn: () => app.engine.toggleSightlines(),
    },
    {
      key: 'reverse',
      show: Boolean(uTools.reverse) && !snap.relay && !snap.echo && !isEndgameMode,
      val: String(snap.reverseCharges),
      name: '反转',
      color: '#7C3AED',
      active: snap.toolMode === 'reverse',
      disabled: false,
      fn: () => app._onReverseTap(),
    },
    {
      key: 'undo',
      show: Boolean(uTools.undo) && !snap.relay,
      val: String(snap.undoCharges),
      name: '撤回',
      color: '#475569',
      active: false,
      disabled: !snap.canUndo && !(snap.undoCharges <= 0 && app.engine.state.undoStack.length > 0),
      fn: () => app._onUndoTap(),
    },
    {
      key: 'zoom',
      show: Boolean(uTools.zoom || snap.zoomPercent > 102),
      val: `${snap.zoomPercent}%`,
      name: '缩放',
      color: '#0F766E',
      active: snap.zoomPercent > 102,
      disabled: false,
      fn: () => app.engine.cycleZoom(),
    },
    {
      key: 'restart',
      show: true,
      val: snap.relay ? '📤' : isSeasonMode ? '🏳' : '↻',
      name: snap.mode === 'tower' && !snap.isShareChallenge ? '重爬' : snap.relay ? '分享' : isSeasonMode ? '认输换局' : '重来',
      color: snap.relay ? '#059669' : '#DC2626',
      active: false,
      disabled: false,
      fn: () => (snap.relay ? app._shareRelay() : app._restartCurrentLevel()),
    },
  ];
  const tools = allTools.filter((t) => t.show);
  const bw = (W - 24 - (tools.length - 1) * 5) / tools.length;
  tools.forEach((tb, idx) => {
    const bx = 12 + idx * (bw + 5);
    ctx.fillStyle = tb.active ? '#2563EB' : theme.isDark ? '#1E293B' : '#FFFFFF';
    ctx.globalAlpha = tb.disabled ? 0.42 : 1;
    rrect(ctx, bx, dockY, bw, 46, 12);
    ctx.fill();
    ctx.strokeStyle = tb.active ? '#2563EB' : theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.09)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tb.active ? '#FFFFFF' : theme.isDark ? '#93C5FD' : tb.color;
    ctx.font = tb.val.length >= 4 ? 'bold 11px sans-serif' : 'bold 14px sans-serif';
    ctx.fillText(tb.val, bx + bw * 0.5, dockY + 16);

    ctx.fillStyle = tb.active ? 'rgba(255,255,255,0.92)' : theme.isDark ? '#CBD5E1' : '#334155';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(tb.name, bx + bw * 0.5, dockY + 34);
    ctx.globalAlpha = 1;
    if (!tb.disabled) app._addBtn(bx, dockY, bw, 46, tb.fn);
  });

  // 6. 微信提审铁律：新号冷启动直进 L1 时，底栏下方独立安全带强制常驻完整 32 字《健康游戏忠告》（任何屏高绝不跳过！）
  if (snap.showL1HealthNotice) {
    const noticeY = Math.min(H - app.safeBottom - 30, dockY + 50);
    ctx.fillStyle = theme.isDark ? 'rgba(226, 232, 240, 0.78)' : 'rgba(71, 85, 105, 0.85)';
    ctx.font = W <= 340 ? '9px sans-serif' : '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(HEALTH_NOTICE_LINE1, W * 0.5, noticeY + 8);
    ctx.fillText(HEALTH_NOTICE_LINE2, W * 0.5, noticeY + 22);
  }

  // 听音复刻 / 群接龙状态胶囊与 Ghost PK 胶囊占同一位置：Toast 统一下移避让
  return { hasPkCapsule: hasPkCapsule || Boolean(modeCapsule) };
}
