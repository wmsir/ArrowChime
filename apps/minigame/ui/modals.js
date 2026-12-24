/**
 * 《箭弦清音 · ArrowChime》微信小游戏全弹窗模块 (B3/B4/B5/B6/U4)
 * 覆盖全部 10 类弹窗：
 *  1. victory（0.6s 有限帧逐星弹入 + 1行 getNextGoalTeaser 进度条 + 反杀回敬战书 + 6选1安全战书签循环胶囊 + 每日无剧透战报复制）
 *  2. tower_boon（清音试炼塔 3 行横向精致祝福三选一 + 15♪ 重掷 + 血量/下层预览 + 晒塔海报）
 *  3. gameover（琴心连胜续命提示 + 试炼塔止步海报 + 零利诱弱化次按钮「🆘 发群考大家」）
 *  4. stats（重构为清晰 4 Tab：今日悬赏 / 月度手账 7 列日历 / 新手目标 / 生涯成就[18项3页翻页]）
 *  5. levels（1~10 大境界快切条 + 统一乐章 120 关 + 关卡右上角 par 小金冠 + 自定义工坊）
 *  6. album（曲目页补回「🔀 自动随关切曲 (auto)」+ 12名曲/6乐器/8画纸/5箭肤）
 *  7. rank（闯关总榜 + 今日同题双榜 + UTC+8 刷新提示）
 *  8. settings / 9. mechanic_intro / 10. confirm_buy
 * 全弹窗自动适配深色画纸夜间皮肤（blueprint / starry）与短屏（H<560）自适应防重叠；严格零 U+FE0E/U+FE0F/U+200D、纯 arcTo 圆角绘制。
 */

import { THEMES } from '../core/canvas-renderer.js';
import {
  ACHIEVEMENTS,
  ARROW_SKIN_CATALOG,
  COIN_REVIVE_COST,
  DAILY_CHECKIN_REWARDS,
  STREAK_REPAIR_COST,
  THEME_MILESTONE_LEVELS,
  THEME_ORDER,
  THEME_UNLOCK_COSTS,
} from '../core/engine.js';
import {
  ALL_SHAPE_IDS,
  formatDifficultyTier,
  getCampaignLength,
  getLevelSpec,
  REALMS,
} from '../core/levels.js';
import { SONG_UNLOCK_RULES, SONGS, TIMBRE_CATALOG } from '../core/melodies.js';
import { SHAPES } from '../core/shapes.js';
import { SAFE_CHALLENGE_TAGS, SAFE_GIFT_MESSAGES } from '../core/share-codec.js';
import { LUCKY_TICKET_BUFFS, SEASON_TIERS, TICKET_COIN_REFILL_COST, TICKET_REFILL_LADDER } from '../core/season.js';
import { TOWER_REROLL_COST } from '../core/tower.js';
import { drawJourneyPathCanvas, getUtc8CountdownText } from './home.js';

/** 深色画纸夜间弹窗配色 / 暖瓷浅色弹窗配色 */
export function getModalPalette(theme) {
  if (theme && theme.isDark) {
    const isStarry = theme.id === 'starry';
    return {
      isDark: true,
      cardBg: isStarry ? '#1A1636' : '#151E32',
      cardBorder: isStarry ? 'rgba(196, 181, 253, 0.25)' : 'rgba(148, 163, 184, 0.24)',
      surface: isStarry ? '#251F4A' : '#1E293B',
      surfaceAlt: isStarry ? '#2F285C' : '#26354D',
      activeBg: isStarry ? '#372D73' : '#1E3A5F',
      activeBorder: isStarry ? '#A78BFA' : '#38BDF8',
      text: '#F8FAFC',
      subText: '#CBD5E1',
      muted: '#94A3B8',
      accent: isStarry ? '#C4B5FD' : '#38BDF8',
      primaryBg: isStarry ? '#7C3AED' : '#2563EB',
      primaryFg: '#FFFFFF',
      warnBg: 'rgba(245, 158, 11, 0.18)',
      warnBorder: 'rgba(251, 191, 36, 0.45)',
      warnFg: '#FDE047',
      okBg: 'rgba(16, 185, 129, 0.2)',
      okBorder: 'rgba(52, 211, 153, 0.45)',
      okFg: '#6EE7B7',
      dangerFg: '#FB7185',
      divider: 'rgba(148, 163, 184, 0.16)',
    };
  }
  return {
    isDark: false,
    cardBg: '#FFFFFF',
    cardBorder: 'rgba(15, 23, 42, 0.08)',
    surface: '#F8FAFC',
    surfaceAlt: '#F1F5F9',
    activeBg: '#EFF6FF',
    activeBorder: '#2563EB',
    text: '#1E293B',
    subText: '#334155',
    muted: '#64748B',
    accent: '#1D4ED8',
    primaryBg: '#2563EB',
    primaryFg: '#FFFFFF',
    warnBg: '#FFFBEB',
    warnBorder: '#FCD34D',
    warnFg: '#B45309',
    okBg: '#ECFDF5',
    okBorder: '#10B981',
    okFg: '#047857',
    dangerFg: '#DC2626',
    divider: '#E2E8F0',
  };
}

function wrapCanvasLines(ctx, cleanCanvasText, text, maxW, font, maxLines = 3) {
  ctx.font = font;
  const clean = cleanCanvasText(text || '');
  const lines = [];
  let cur = '';
  for (const ch of clean) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      lines.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

/** 弹窗总入口 */
export function renderModalOverlay(app, ctx, W, H, snap, theme) {
  const { rrect } = app.gfx;
  const pal = getModalPalette(theme);
  const type = app.modal.type;

  ctx.fillStyle = pal.isDark ? 'rgba(4, 8, 20, 0.72)' : 'rgba(15, 23, 42, 0.56)';
  ctx.fillRect(0, 0, W, H);

  const mw = Math.min(342, W - 24);
  const maxAvailH = H - Math.max(32, app.safeTop + app.safeBottom + 20);
  let desiredH = 360;
  if (['rank', 'album', 'stats', 'levels'].includes(type)) desiredH = 492;
  else if (type === 'season') desiredH = 492;
  else if (type === 'season_result') desiredH = 460;
  else if (type === 'season_settlement') desiredH = 390;
  else if (type === 'ticket_refill') desiredH = 472;
  else if (type === 'tower_boon') desiredH = 468;
  else if (type === 'settings') desiredH = 492;
  else if (type === 'victory') {
    // 按实际内容收紧高度（底部不再留大片空白）：有「推荐给朋友」链接时多留一行
    const vd = app.modal.data || {};
    const showRec = (vd.stars || 0) >= 3 && !(app.social && app.social.hasRecommended);
    desiredH = showRec ? 366 : 346;
  }
  else if (type === 'gameover') desiredH = 368;
  else if (type === 'mechanic_intro') desiredH = 304;
  else if (type === 'relay') desiredH = 340;
  else if (type === 'tomorrow_preview') desiredH = 312;
  else if (type === 'confirm_buy') desiredH = 248;

  const mh = Math.max(220, Math.min(desiredH, maxAvailH));
  const mx = (W - mw) * 0.5;
  const my = Math.max(12, (H - mh) * 0.5);

  if (type === 'tower_boon') {
    const tBg = ctx.createLinearGradient(mx, my, mx, my + mh);
    tBg.addColorStop(0, '#271447');
    tBg.addColorStop(1, '#160C2B');
    ctx.fillStyle = tBg;
    rrect(ctx, mx, my, mw, mh, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.62)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    renderTowerBoonModal(app, ctx, W, mx, my, mw, mh, snap);
    return;
  }

  if (type === 'season' || type === 'season_settlement' || type === 'ticket_refill') {
    const sBg = ctx.createLinearGradient(mx, my, mx, my + mh);
    sBg.addColorStop(0, type === 'ticket_refill' ? '#2E1042' : '#3B111C');
    sBg.addColorStop(0.55, '#1E1636');
    sBg.addColorStop(1, '#111827');
    ctx.fillStyle = sBg;
    rrect(ctx, mx, my, mw, mh, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (type === 'season_settlement') {
      renderSeasonSettlementModal(app, ctx, W, mx, my, mw, mh, snap);
    } else if (type === 'ticket_refill') {
      renderTicketRefillModal(app, ctx, W, mx, my, mw, mh, snap);
    } else {
      renderSeasonHubModal(app, ctx, W, mx, my, mw, mh, snap);
    }
    return;
  }

  ctx.fillStyle = pal.cardBg;
  rrect(ctx, mx, my, mw, mh, 22);
  ctx.fill();
  ctx.strokeStyle = pal.cardBorder;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (type === 'victory') {
    renderVictoryModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'gameover') {
    renderGameOverModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'rank') {
    renderRankModal(app, ctx, W, mx, my, mw, mh, pal);
  } else if (type === 'album') {
    renderAlbumModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'settings') {
    renderSettingsModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'stats') {
    renderStatsModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'levels') {
    renderLevelsModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'mechanic_intro') {
    renderMechanicIntroModal(app, ctx, W, mx, my, mw, mh, pal);
  } else if (type === 'relay') {
    renderRelayModal(app, ctx, W, mx, my, mw, mh, pal);
  } else if (type === 'tomorrow_preview') {
    renderTomorrowPreviewModal(app, ctx, W, mx, my, mw, mh, pal);
  } else if (type === 'confirm_buy') {
    renderConfirmBuyModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  } else if (type === 'season_result') {
    renderSeasonResultModal(app, ctx, W, mx, my, mw, mh, snap, pal);
  }
}

/** 1. 胜利结算弹窗（0.6s 逐星弹入 + 1行临门一脚进度条 + 回敬战书 + 6选1安全战书签 + 日战报） */
function renderVictoryModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const d = app.modal.data || {};
  const compact = mh < 340;

  // 右上角快捷返回首页按钮（打完每日/主线无需先点下一关即可直返首页）
  const homeBtnSize = 28;
  const homeBtnX = mx + mw - homeBtnSize - 12;
  const homeBtnY = my + 12;
  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, homeBtnX, homeBtnY, homeBtnSize, homeBtnSize, 10);
  ctx.fill();
  ctx.fillStyle = pal.subText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏠', homeBtnX + homeBtnSize * 0.5, homeBtnY + homeBtnSize * 0.5 + 0.5);
  app._addBtn(homeBtnX, homeBtnY, homeBtnSize, homeBtnSize, () => app._returnHome());

  // 0.6s 有限帧逐星弹入动效（结束后零重绘）
  const animAge = app._victoryAnimAge != null ? app._victoryAnimAge : 1.0;
  const stars = Math.max(1, Math.min(3, d.stars || 3));
  const starY = my + (compact ? 28 : 34);
  const starGap = 36;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 3; i++) {
    const filled = i < stars;
    const localT = Math.max(0, Math.min(1, (animAge - i * 0.16) / 0.24));
    const scale = filled
      ? localT <= 0
        ? 0.01
        : localT < 1
          ? 0.4 + 0.6 * localT + 0.34 * Math.sin(localT * Math.PI)
          : 1
      : 1;
    const sx = W * 0.5 + (i - 1) * starGap;
    ctx.save();
    ctx.translate(sx, starY);
    ctx.scale(scale, scale);
    ctx.globalAlpha = filled ? Math.min(1, localT * 1.8) : 0.42;
    ctx.fillStyle = filled ? '#F59E0B' : pal.muted;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(filled ? '★' : '☆', 0, 0);
    ctx.restore();
  }

  // 主标题 + 最优破阵 / 连胜小徽章
  const titleY = starY + (compact ? 28 : 34);
  ctx.fillStyle = pal.text;
  ctx.font = 'bold 19px sans-serif';
  const mainTitle = d.isMusicalGift
    ? '🎁 音乐礼盒已拆封！'
    : d.isBonusClearSummary
      ? '全图完美清场！'
      : d.pkWon
        ? '⚔ 反杀破阵成功！'
        : d.isHelpSolved
          ? '🆘 破局救援成功！'
          : d.mode === 'echo'
            ? d.echoWrongNotes > 0
              ? '🎧 旋律复刻成功！'
              : '🎧 一音不差 · 完美复刻！'
            : d.journey && d.journey.isBoss
              ? '👑 关主战告捷！'
              : '通关成功！';
  ctx.fillText(mainTitle, W * 0.5, titleY);

  // 音符币与步数战绩行（宝箱与基础双倍基数严格区分！）
  const rewardY = titleY + (compact ? 23 : 26);
  const baseCoins = Number(d.baseCoins != null ? d.baseCoins : d.coinsEarned || 0);
  const chestCoins = Number(d.chestCoins || 0);
  const effectiveBase = app._victoryDoubleClaimed ? baseCoins * 2 : baseCoins;
  const totalShow = effectiveBase + chestCoins;
  const badgeParts = [];
  if (d.earnedPar) badgeParts.push('👑最优');
  if (Number(d.bossBonus) > 0) badgeParts.push(`关主+${d.bossBonus}♪`);
  if ((d.winStreak || 0) >= 2 && !d.isShareChallenge) badgeParts.push(`🔥${d.winStreak}连胜`);
  const badgePrefix = badgeParts.length > 0 ? badgeParts.join(' · ') + ' · ' : '';

  ctx.fillStyle = pal.isDark ? '#FDE047' : '#D97706';
  ctx.font = 'bold 12px sans-serif';
  let rewardLine;
  if (chestCoins > 0) {
    rewardLine = `${badgePrefix}+${effectiveBase}♪ + 🎁${chestCoins}♪宝箱 · ${d.moves}步`;
  } else if (totalShow > 0) {
    rewardLine = `${badgePrefix}+${totalShow} ♪ · ${d.moves}步 / 最优${d.parMoves}步`;
  } else {
    rewardLine = `${badgePrefix}${d.moves}步 / 最优${d.parMoves}步 · 连击×${d.maxCombo || 1}`;
  }
  ctx.fillText(fitCanvasText(ctx, rewardLine, mw - 28), W * 0.5, rewardY);

  const hintY = rewardY + (compact ? 18 : 21);
  ctx.fillStyle = d.mode === 'endgame' ? '#D97706' : pal.muted;
  ctx.font = d.mode === 'endgame' ? 'bold 11px sans-serif' : '11px sans-serif';
  const hintLine =
    d.mode === 'endgame'
      ? `🎯 一箭定音！超越约 ${100 - (d.spec?.globalPassRate || 22)}% 挑战者（全网一次破局率 ${d.spec?.globalPassRate || 22}%）`
      : d.starHint || '';
  ctx.fillText(fitCanvasText(ctx, hintLine, mw - 28), W * 0.5, hintY);

  // U4：新曲解锁高光横幅（优先展示）或 1 行「临门一脚」getNextGoalTeaser() 进度条
  const firstNewSong = Array.isArray(d.newlyUnlockedSongs) && d.newlyUnlockedSongs.length > 0 ? d.newlyUnlockedSongs[0] : null;
  const teaser = d.nextGoalTeaser || app.engine.getNextGoalTeaser();
  const teaserY = hintY + (compact ? 14 : 16);
  const teaserH = compact ? 30 : 34;
  // 槽位优先级：🔓 新玩法解锁 > 🎉 新曲 > 可领取的目标 > 🗺 本轮路线图 > 其余目标进度
  const jv = d.journey && !d.isShareChallenge ? d.journey : null;
  const unlockCard = jv && Array.isArray(jv.unlockCards) && jv.unlockCards.length ? jv.unlockCards[jv.unlockCards.length - 1] : null;
  const teaserReady = Boolean(
    teaser && teaser.ratio >= 1 && ['daily_quest', 'daily_quest_bonus', 'newcomer_goal', 'pavilion'].includes(teaser.kind)
  );
  const showJourneyStrip = Boolean(jv && jv.blockMap && !unlockCard && !firstNewSong && !teaserReady);
  if (d.isMusicalGift && d.giftSong) {
    ctx.fillStyle = '#FFF1F2';
    rrect(ctx, mx + 18, teaserY, mw - 36, teaserH, 10);
    ctx.fill();
    ctx.strokeStyle = '#FDA4AF';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#BE123C';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `🎁 专属赠曲《${d.giftSong.shortName}》· 点此完整聆听 🎧`, mw - 52),
      W * 0.5,
      teaserY + teaserH * 0.5
    );
    app._addBtn(mx + 18, teaserY, mw - 36, teaserH, () => {
      app._clearVictorySongPreviewTimer?.();
      app.audio.playSongPreview(d.giftSong, { full: true });
      app._showToast(`🎧 正在聆听好友赠送的《${d.giftSong.name}》`, 2200);
    });
  } else if (unlockCard) {
    ctx.fillStyle = pal.okBg;
    rrect(ctx, mx + 18, teaserY, mw - 36, teaserH, 10);
    ctx.fill();
    ctx.strokeStyle = '#10B981';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    const goW = 58;
    ctx.fillStyle = '#059669';
    rrect(ctx, mx + mw - 18 - goW - 6, teaserY + (teaserH - 22) * 0.5, goW, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('去试试', mx + mw - 18 - goW * 0.5 - 6, teaserY + teaserH * 0.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.okFg;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `${cleanCanvasText(unlockCard.icon)} 新玩法开放：${unlockCard.name}`, mw - 36 - goW - 26),
      mx + 28,
      teaserY + teaserH * 0.5
    );
    ctx.textAlign = 'center';
    app._addBtn(mx + 18, teaserY, mw - 36, teaserH, () => app._launchModeById(unlockCard.id));
  } else if (firstNewSong) {
    ctx.fillStyle = pal.warnBg;
    rrect(ctx, mx + 18, teaserY, mw - 36, teaserH, 10);
    ctx.fill();
    ctx.strokeStyle = pal.warnBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.warnFg;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `🎉 解锁新曲《${firstNewSong.shortName}》· 点此完整试听 🎧`, mw - 52),
      W * 0.5,
      teaserY + teaserH * 0.5
    );
    app._addBtn(mx + 18, teaserY, mw - 36, teaserH, () => {
      app._clearVictorySongPreviewTimer?.();
      app.audio.playSongPreview(firstNewSong, { full: true });
      app._showToast(`🎧 正在试听新解锁曲目《${firstNewSong.name}》`, 2200);
    });
  } else if (showJourneyStrip) {
    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 18, teaserY, mw - 36, teaserH, 10);
    ctx.fill();
    const roundDone = jv.blockMap.nodes.filter((n) => n.status === 'done').length;
    const jText = jv.isBoss
      ? `🗺 第${jv.blockMap.block + 1}轮完成！下一轮从第${jv.next.num}关开始`
      : jv.next.isBoss
        ? `🗺 第${jv.blockMap.block + 1}轮 ${roundDone}/12 · 下一关就是👑关主战`
        : `🗺 第${jv.blockMap.block + 1}轮 ${roundDone}/12 · 距关主 ${jv.next.stepsToBoss} 关`;
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.subText;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(fitCanvasText(ctx, jText, mw - 56), W * 0.5, teaserY + (compact ? 9 : 11));
    const pw = Math.min(mw - 64, 230);
    drawJourneyPathCanvas(ctx, jv.blockMap.nodes, W * 0.5 - pw * 0.5, teaserY + teaserH - (compact ? 8 : 9), pw, {
      justDoneStep: jv.advanced ? jv.stepNum - 1 : null,
    });
  } else if (teaser) {
    const ready = teaserReady;
    ctx.fillStyle = ready ? pal.warnBg : pal.surface;
    rrect(ctx, mx + 18, teaserY, mw - 36, teaserH, 10);
    ctx.fill();
    if (ready) {
      ctx.strokeStyle = pal.warnBorder;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = ready ? pal.warnFg : pal.subText;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `${teaser.icon || '🎯'} ${teaser.label}`, mw - 60),
      mx + 28,
      teaserY + (compact ? 10 : 12)
    );
    const barX = mx + 28;
    const barW = mw - 56;
    const barY = teaserY + teaserH - 8;
    ctx.fillStyle = pal.divider;
    rrect(ctx, barX, barY, barW, 4, 2);
    ctx.fill();
    ctx.fillStyle = ready ? '#F59E0B' : '#2563EB';
    rrect(ctx, barX, barY, Math.max(8, barW * Math.max(0, Math.min(1, teaser.ratio || 0))), 4, 2);
    ctx.fill();
    if (ready || teaser.kind === 'companion') {
      app._addBtn(mx + 18, teaserY, mw - 36, teaserH, () => {
        if (teaser.kind === 'pavilion' || teaser.kind === 'companion') {
          app._companionSubTab = teaser.kind === 'pavilion' ? 'pavilion' : 'pet';
          app._openAlbumModal('companion');
        } else {
          app._openStatsModal(teaser.kind === 'newcomer_goal' ? 'goals' : 'quests');
        }
      });
    }
    ctx.textAlign = 'center';
  }

  // 主 CTA：下一关
  const nextY = teaserY + teaserH + (compact ? 8 : 10);
  const nextH = compact ? 38 : 42;
  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 18, nextY, mw - 36, nextH, 13);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(fitCanvasText(ctx, d.nextLabel || '下一关 →', mw - 56), W * 0.5, nextY + nextH * 0.5);
  app._addBtn(mx + 18, nextY, mw - 36, nextH, () => {
    app._clearVictorySongPreviewTimer?.();
    app.audio.stopRecital();
    const curMode = app.engine.mode;
    const target = app.engine.resolveNextLevelTarget();
    app.modal = null;
    app.adManager.maybeShowInterstitial(curMode, app.engine.save.stats?.totalLevelsCleared || 0);
    app._enterPlayMode(target.mode, target.arg, target.options);
  });

  // 分享 / 反杀战书 + 6选1安全战书签循环胶囊（+ 可选广告双倍按钮）
  const shareRowY = nextY + nextH + (compact ? 7 : 9);
  const shareRowH = compact ? 34 : 36;
  const showDoubleBtn = Boolean(app.adManager.hasRewardedAd() && d.canDoubleCoins);
  const primaryShareLabel = d.isMusicalGift
    ? '🎁 回赠一首歌'
    : d.pkWon
      ? `⚔ 回敬战书(${d.moves}步)`
      : '🎨 战绩海报';
  const onPrimaryShare = () => {
    if (d.isMusicalGift) {
      app._customOpts.giftMode = true;
      app._openLevelsModal('custom');
    } else if (d.pkWon) {
      app._shareRevengeChallenge(d);
    } else {
      app._shareVictoryPoster(d);
    }
  };

  if (showDoubleBtn) {
    const half = (mw - 44) * 0.5;
    const canDouble = !app._victoryDoubleClaimed;
    ctx.fillStyle = canDouble ? pal.warnBg : pal.surfaceAlt;
    rrect(ctx, mx + 18, shareRowY, half, shareRowH, 11);
    ctx.fill();
    ctx.fillStyle = canDouble ? pal.warnFg : pal.muted;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(app._victoryDoubleClaimed ? '✓ 已双倍领取' : '📺 双倍领币', mx + 18 + half * 0.5, shareRowY + shareRowH * 0.5);
    if (canDouble) {
      app._addBtn(mx + 18, shareRowY, half, shareRowH, () => {
        app.adManager.showRewardedVideo('double_victory').then((r) => {
          if (r.rewarded && app.engine.claimDoubleVictoryCoins({ source: r.source }) > 0) {
            app._victoryDoubleClaimed = true;
          } else if (!r.rewarded) {
            app._showToast('完整观看广告后可双倍领取本关音符币');
          }
          app._dirty = true;
        });
      });
    }

    ctx.fillStyle = pal.activeBg;
    rrect(ctx, mx + 26 + half, shareRowY, half, shareRowH, 11);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.fillText(fitCanvasText(ctx, primaryShareLabel, half - 10), mx + 26 + half * 1.5, shareRowY + shareRowH * 0.5);
    app._addBtn(mx + 26 + half, shareRowY, half, shareRowH, onPrimaryShare);
  } else {
    const tagBtnW = 96;
    const mainShareW = mw - 36 - tagBtnW - 6;
    ctx.fillStyle = d.pkWon ? '#D97706' : pal.activeBg;
    rrect(ctx, mx + 18, shareRowY, mainShareW, shareRowH, 11);
    ctx.fill();
    ctx.fillStyle = d.pkWon ? '#FFFFFF' : pal.accent;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(fitCanvasText(ctx, primaryShareLabel, mainShareW - 12), mx + 18 + mainShareW * 0.5, shareRowY + shareRowH * 0.5);
    app._addBtn(mx + 18, shareRowY, mainShareW, shareRowH, onPrimaryShare);

    const tagX = mx + 18 + mainShareW + 6;
    ctx.fillStyle = pal.surfaceAlt;
    rrect(ctx, tagX, shareRowY, tagBtnW, shareRowH, 11);
    ctx.fill();
    ctx.fillStyle = pal.subText;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`🏷 战书签 ${app._shareTagIdx + 1}/6`, tagX + tagBtnW * 0.5, shareRowY + shareRowH * 0.5);
    app._addBtn(tagX, shareRowY, tagBtnW, shareRowH, () => {
      app._cycleShareTag();
    });
  }

  // 当前选中的 6 选 1 安全战书签 1 行轻量预览（点击也可切换）
  const tagLineY = shareRowY + shareRowH + (compact ? 11 : 13);
  const tagText = SAFE_CHALLENGE_TAGS[app._shareTagIdx % SAFE_CHALLENGE_TAGS.length] || '';
  const tagPreview = showDoubleBtn ? `🏷 战书签：「${tagText}」(点换)` : `战书签：「${tagText}」`;
  ctx.fillStyle = pal.muted;
  ctx.font = '10px sans-serif';
  ctx.fillText(fitCanvasText(ctx, tagPreview, mw - 32), W * 0.5, tagLineY);
  app._addBtn(mx + 18, tagLineY - 9, mw - 36, 18, () => app._cycleShareTag());

  // 底部辅助按钮行：转发/回敬 | (每日)复制战报 | 回放 | (可清场)清场 | 重玩
  const subY = tagLineY + (compact ? 13 : 15);
  const subH = compact ? 34 : 36;
  const subBtns = [
    {
      lbl: d.pkWon ? '⚔ 回敬' : '📤 转发',
      fn: () => app._shareVictoryCard(d),
    },
  ];
  if (d.mode === 'daily') {
    subBtns.push({ lbl: '📋 日战报', fn: () => app._copyDailyReport(d) });
  }
  if (app.social && app.social.hasRecordedClip) {
    subBtns.push({ lbl: '🎬 晒视频', fn: () => app._shareRecordedVideo(d) });
  }
  subBtns.push({
    lbl: '🎧 回放',
    fn: () => {
      app._clearVictorySongPreviewTimer?.();
      if (d.recital) app.audio.playRecital(d.recital);
    },
  });
  if (d.mode !== 'tower' && d.mode !== 'endgame' && d.mode !== 'season' && !d.isMusicalGift && subBtns.length < 4) {
    subBtns.push({
      lbl: '🎁 贺卡',
      fn: () => app._shareRecitalGiftCard(d),
    });
  }
  if (
    d.remaining > 0 &&
    !d.isAllCleared &&
    !d.isBonusClearSummary &&
    d.mode !== 'tower' &&
    d.mode !== 'endgame' &&
    d.mode !== 'season'
  ) {
    subBtns.push({
      lbl: '✨ 清场',
      fn: () => {
        app._clearVictorySongPreviewTimer?.();
        app.audio.stopRecital();
        app.modal = null;
        app.engine.continueBonusClearing();
      },
    });
  }
  subBtns.push({ lbl: '↻ 重玩', fn: () => app._restartCurrentLevel() });

  const sw = (mw - 36 - (subBtns.length - 1) * 5) / subBtns.length;
  subBtns.forEach((sb, idx) => {
    const sx = mx + 18 + idx * (sw + 5);
    ctx.fillStyle = pal.surfaceAlt;
    rrect(ctx, sx, subY, sw, subH, 10);
    ctx.fill();
    ctx.fillStyle = pal.subText;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(fitCanvasText(ctx, sb.lbl, sw - 4), sx + sw * 0.5, subY + subH * 0.5);
    app._addBtn(sx, subY, sw, subH, sb.fn);
  });

  // 3 星自然推荐评价链接（绝不附带任何利诱奖励）
  const recY = subY + subH + (compact ? 14 : 18);
  if ((d.stars || 0) >= 3 && !app.social.hasRecommended && recY + 10 <= my + mh) {
    ctx.fillStyle = pal.accent;
    ctx.font = '11px sans-serif';
    ctx.fillText('👍 喜欢《箭弦清音》？点此推荐给微信朋友 ›', W * 0.5, recY);
    app._addBtn(mx + 20, recY - 12, mw - 40, 24, () => app._onRecommendTap());
  }
}

/** 2. 清音试炼塔过层祝福三选一弹窗（3 行横向精致卡 + 15♪ 重掷 + 血量/下层预览 + 晒塔海报） */
function renderTowerBoonModal(app, ctx, W, mx, my, mw, mh, snap) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const d = app.modal.data || {};
  const compact = mh < 430;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText(
    fitCanvasText(ctx, `🗼 试炼塔 F${d.floor || 1} 通关！`, mw - 28),
    W * 0.5,
    my + (compact ? 24 : 28)
  );

  const subParts = [`+${d.floorScore || 0}分 (总${d.score || 0})`];
  if ((d.coinsEarned || 0) > 0) subParts.push(`+${d.coinsEarned}♪`);
  if (d.healedBoss) subParts.push('👑回+1心');
  ctx.fillStyle = '#E9D5FF';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(fitCanvasText(ctx, subParts.join(' · '), mw - 28), W * 0.5, my + (compact ? 45 : 51));

  ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
  ctx.font = '11px sans-serif';
  ctx.fillText('选择 1 项音律祝福进入下一层：', W * 0.5, my + (compact ? 64 : 72));

  // 3 行横向精致祝福卡（小游戏 ~310 x 66~74px）
  const choices = Array.isArray(d.choices) ? d.choices.slice(0, 3) : [];
  const cardStartY = my + (compact ? 78 : 88);
  const footerReserve = compact ? 86 : 98;
  const cardsAvail = Math.max(186, mh - (cardStartY - my) - footerReserve);
  const cardGap = compact ? 7 : 9;
  const cardH = Math.max(56, Math.min(76, Math.floor((cardsAvail - cardGap * 2) / 3)));

  choices.forEach((b, idx) => {
    const cy = cardStartY + idx * (cardH + cardGap);
    const cx = mx + 14;
    const cw = mw - 28;

    ctx.fillStyle = b.awakensSynergy ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255, 255, 255, 0.09)';
    rrect(ctx, cx, cy, cw, cardH, 14);
    ctx.fill();
    ctx.strokeStyle = b.awakensSynergy ? '#FDE047' : b.color || 'rgba(251, 191, 36, 0.48)';
    ctx.lineWidth = b.awakensSynergy ? 2 : 1.4;
    ctx.stroke();

    // 左侧流派色圆标
    const iconR = compact ? 18 : 20;
    const icx = cx + 14 + iconR;
    const icy = cy + cardH * 0.5;
    ctx.beginPath();
    ctx.arc(icx, icy, iconR, 0, Math.PI * 2);
    ctx.fillStyle = b.color || '#7C3AED';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = compact ? '17px sans-serif' : '19px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cleanCanvasText(b.icon || '✦'), icx, icy + 1);

    // 中部名称 + 流派标签 / 羁绊觉醒徽章 + 效果描述
    const textX = icx + iconR + 10;
    const textW = cw - (textX - cx) - 56;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    const nameStr = cleanCanvasText(b.name || '');
    ctx.fillText(nameStr, textX, cy + cardH * 0.31);
    const nameW = ctx.measureText(nameStr).width;

    if (b.awakensSynergy) {
      const synLbl = `⚡觉醒:${b.awakensSynergy.name}`;
      const tx = textX + nameW + 5;
      const maxBadgeW = Math.max(46, textW + 14 - nameW - 6);
      ctx.font = 'bold 9px sans-serif';
      const bw = Math.min(maxBadgeW, ctx.measureText(synLbl).width + 10);
      ctx.fillStyle = '#F59E0B';
      rrect(ctx, tx, cy + cardH * 0.31 - 9, bw, 17, 8);
      ctx.fill();
      ctx.fillStyle = '#1E1038';
      ctx.textAlign = 'center';
      ctx.fillText(fitCanvasText(ctx, synLbl, bw - 6), tx + bw * 0.5, cy + cardH * 0.31);
      ctx.textAlign = 'left';
    } else if (b.tag && nameW + 48 < textW + 20) {
      const tx = textX + nameW + 6;
      ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
      rrect(ctx, tx, cy + cardH * 0.31 - 9, 44, 17, 8);
      ctx.fill();
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(cleanCanvasText(b.tag), tx + 22, cy + cardH * 0.31);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = b.awakensSynergy ? '#FEF08A' : '#E2E8F0';
    ctx.font = '10px sans-serif';
    const descText = b.awakensSynergy ? `${b.shortDesc} · 羁绊：${b.awakensSynergy.desc}` : b.desc || b.shortDesc || '';
    const descLines = wrapCanvasLines(ctx, cleanCanvasText, descText, textW, '10px sans-serif', 2);
    if (descLines.length <= 1) {
      ctx.fillText(descLines[0] || '', textX, cy + cardH * 0.68);
    } else {
      ctx.fillText(descLines[0], textX, cy + cardH * 0.59);
      ctx.fillText(descLines[1], textX, cy + cardH * 0.8);
    }

    // 右侧选择徽章
    const selW = 44;
    const selX = cx + cw - selW - 8;
    const selY = cy + (cardH - 26) * 0.5;
    ctx.fillStyle = '#F59E0B';
    rrect(ctx, selX, selY, selW, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#1E1038';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('选择', selX + selW * 0.5, selY + 13);

    app._addBtn(cx, cy, cw, cardH, () => app._onChooseTowerBlessing(b.id));
  });

  // 状态预览条：当前血量/护盾 + 下一层预览 + 流派称号
  const statY = my + mh - footerReserve + (compact ? 10 : 14);
  const nextFl = d.nextFloor || (d.floor || 1) + 1;
  const nextBossTag = nextFl % 5 === 0 ? '👑塔主' : '';
  const shieldStr = d.shieldReady ? ' · 🛡护盾' : '';
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  rrect(ctx, mx + 14, statY, mw - 28, 28, 9);
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    fitCanvasText(
      ctx,
      `❤×${d.lives || 3}${shieldStr} · 下层 F${nextFl}${nextBossTag} · ✦${d.buildTitle || '纯技破塔流'}`,
      mw - 42
    ),
    W * 0.5,
    statY + 14
  );

  // 底部 3 键：15♪ 重掷(余N次) | 晒登顶海报 | 暂存回首页
  const btnY = my + mh - (compact ? 44 : 48);
  const rerollsLeft = Number(d.rerollsLeft ?? 0);
  const cost = Number(d.rerollCost || TOWER_REROLL_COST);
  const canReroll = rerollsLeft > 0 && (snap.coins || 0) >= cost;

  const rerollW = Math.round((mw - 40) * 0.44);
  const otherW = (mw - 40 - rerollW) * 0.5;

  ctx.fillStyle = canReroll ? '#F59E0B' : 'rgba(255,255,255,0.14)';
  rrect(ctx, mx + 14, btnY, rerollW, 34, 11);
  ctx.fill();
  ctx.fillStyle = canReroll ? '#1E1038' : 'rgba(255,255,255,0.45)';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(
    rerollsLeft > 0 ? `🎲 ${cost}♪ 重掷(${rerollsLeft})` : '重掷已用完',
    mx + 14 + rerollW * 0.5,
    btnY + 17
  );
  app._addBtn(mx + 14, btnY, rerollW, 34, () => app._onRerollTowerBlessings());

  const postX = mx + 20 + rerollW;
  ctx.fillStyle = 'rgba(253, 224, 71, 0.2)';
  rrect(ctx, postX, btnY, otherW, 34, 11);
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.fillText('🎨 晒塔报', postX + otherW * 0.5, btnY + 17);
  app._addBtn(postX, btnY, otherW, 34, () => app._shareTowerPoster(d));

  const homeX = postX + otherW + 6;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  rrect(ctx, homeX, btnY, otherW, 34, 11);
  ctx.fill();
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText('🏠 暂存', homeX + otherW * 0.5, btnY + 17);
  app._addBtn(homeX, btnY, otherW, 34, () => app._returnHome());
}

/** 3. 失败 / 限时结束弹窗（保连胜提示 + 试炼塔止步海报 + 零利诱「发群考大家」） */
function renderGameOverModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText } = app.gfx;
  const d = app.modal.data || {};
  const isTimeout = d.cause === 'timeout';
  const isTower = d.mode === 'tower';
  const isEndgame = d.mode === 'endgame';
  const hasAd = app.adManager.hasRewardedAd();
  const compact = mh < 340;

  // 右上角快捷返回首页按钮（红心耗尽不续命/不重玩时可一键回首页）
  const homeBtnSize = 28;
  const homeBtnX = mx + mw - homeBtnSize - 12;
  const homeBtnY = my + 12;
  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, homeBtnX, homeBtnY, homeBtnSize, homeBtnSize, 10);
  ctx.fill();
  ctx.fillStyle = pal.subText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏠', homeBtnX + homeBtnSize * 0.5, homeBtnY + homeBtnSize * 0.5 + 0.5);
  app._addBtn(homeBtnX, homeBtnY, homeBtnSize, homeBtnSize, () => app._returnHome());

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = pal.dangerFg;
  ctx.font = 'bold 21px sans-serif';
  const headText = isTimeout
    ? `⏰ 限时结束 · 连闯 ${d.rushStage || 0} 关`
    : isTower
      ? `🗼 止步试炼塔 F${d.towerFloor || 1}`
      : isEndgame
        ? d.cause === 'move_limit'
          ? '🎯 残局失手 · 步数耗尽'
          : '🎯 残局失手 · 误触箭阵'
        : '💔 红心耗尽';
  ctx.fillText(headText, W * 0.5, my + (compact ? 36 : 44));

  ctx.fillStyle = pal.muted;
  ctx.font = '12px sans-serif';
  const subMsg = isTimeout
    ? `本局总分 ${d.rushScore || 0}（最高 ${d.bestRush || 0} 关）`
    : isTower
      ? `流派【${d.towerBuild || '纯技破塔流'}】 · 本轮积分 ${d.towerScore || 0}`
      : isEndgame
        ? `今日全网一次破局率约 ${d.globalPassRate || 22}% · 最优 ${d.parMoves || 5} 步`
        : hasAd
          ? '观看赞助短片即可续命 +1 心并保留当前棋盘'
          : `可用 ${COIN_REVIVE_COST} 音符币续命 +1 心（当前余额 ${snap.coins}♪）`;
  ctx.fillText(fitCanvasText(ctx, subMsg, mw - 30), W * 0.5, my + (compact ? 66 : 78));

  // B4 琴心连胜 >= 2：续命键上方柔和提示续命可保连胜；或同关连败 >= 2 展示温和护航提示！
  let cursorY = my + (compact ? 90 : 104);
  if (d.canRevive && !isTower && (d.winStreak || 0) >= 2) {
    ctx.fillStyle = pal.warnBg;
    rrect(ctx, mx + 24, cursorY, mw - 48, 28, 10);
    ctx.fill();
    ctx.strokeStyle = pal.warnBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = pal.warnFg;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`🔥 续命可保住当前 ${d.winStreak} 连胜纪录！`, W * 0.5, cursorY + 14);
    cursorY += 36;
  } else if (!isTimeout && !isTower && d.failAssistNextRetry) {
    ctx.fillStyle = pal.activeBg;
    rrect(ctx, mx + 20, cursorY, mw - 40, 28, 10);
    ctx.fill();
    ctx.strokeStyle = pal.activeBorder;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `🛡 连败护航：点重来免费送首步提示 + 首错护心！`, mw - 52),
      W * 0.5,
      cursorY + 14
    );
    cursorY += 36;
  }

  // 主按钮 1：极限残局亮首步思路重战 / 常规续命复活
  if (isEndgame) {
    ctx.fillStyle = pal.primaryBg;
    rrect(ctx, mx + 20, cursorY, mw - 40, 44, 13);
    ctx.fill();
    ctx.fillStyle = pal.primaryFg;
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(
      hasAd ? '📺 看视频亮首步思路重战' : '♪ 15币亮首步思路重战',
      W * 0.5,
      cursorY + 22
    );
    app._addBtn(mx + 20, cursorY, mw - 40, 44, () => app._retryEndgameWithHint());
    cursorY += 54;
  } else if (d.canRevive) {
    ctx.fillStyle = pal.primaryBg;
    rrect(ctx, mx + 20, cursorY, mw - 40, 44, 13);
    ctx.fill();
    ctx.fillStyle = pal.primaryFg;
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(
      hasAd ? '📺 看广告续命复活 (+1心)' : `♪ ${COIN_REVIVE_COST}币续命复活 (+1心)`,
      W * 0.5,
      cursorY + 22
    );
    app._addBtn(mx + 20, cursorY, mw - 40, 44, () => {
      if (hasAd) {
        app.adManager.showRewardedVideo('revive').then((r) => {
          if (r.rewarded) {
            app.modal = null;
            app.engine.revive({ source: r.source });
          } else if (r.error === 'fallback_limit') {
            if (app.engine.reviveWithCoins()) app.modal = null;
          } else {
            app._showToast('完整观看后即可复活续命');
          }
          app._dirty = true;
        });
      } else {
        if (app.engine.reviveWithCoins()) {
          app.modal = null;
        }
      }
    });
    cursorY += 54;
  }

  // 主按钮 2：重新挑战本关（塔模式明确标注从 F1 重新攀塔）
  ctx.fillStyle = d.canRevive || isEndgame ? pal.surfaceAlt : pal.primaryBg;
  rrect(ctx, mx + 20, cursorY, mw - 40, 42, 13);
  ctx.fill();
  ctx.fillStyle = d.canRevive || isEndgame ? pal.text : pal.primaryFg;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(
    isTower ? '↻ 放弃本轮 · 从 F1 重爬' : isEndgame ? '↻ 直接重新推演残局' : '↻ 重新挑战本关',
    W * 0.5,
    cursorY + 21
  );
  app._addBtn(mx + 20, cursorY, mw - 40, 42, () => app._restartCurrentLevel());
  cursorY += 52;

  // 弱化次按钮行：发群考大家（严格 0 金币 / 0 复活 / 0 提示利诱！）+ 试炼塔止步海报
  const secY = Math.min(cursorY, my + mh - 46);
  if (isTower) {
    const half = (mw - 48) * 0.5;
    ctx.fillStyle = pal.warnBg;
    rrect(ctx, mx + 20, secY, half, 34, 11);
    ctx.fill();
    ctx.fillStyle = pal.warnFg;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('🎨 晒止步海报', mx + 20 + half * 0.5, secY + 17);
    app._addBtn(mx + 20, secY, half, 34, () => app._shareTowerPoster(d, true));

    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 28 + half, secY, half, 34, 11);
    ctx.fill();
    ctx.fillStyle = pal.muted;
    ctx.fillText('🆘 发群考大家', mx + 28 + half * 1.5, secY + 17);
    app._addBtn(mx + 28 + half, secY, half, 34, () => app._shareHelpRequest(d));
  } else if (!isTimeout) {
    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 20, secY, mw - 40, 34, 11);
    ctx.fill();
    ctx.strokeStyle = pal.divider;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = pal.muted;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('🆘 发群考大家（谁能破这关？）', W * 0.5, secY + 17);
    app._addBtn(mx + 20, secY, mw - 40, 34, () => app._shareHelpRequest(d));
  } else {
    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 20, secY, mw - 40, 34, 11);
    ctx.fill();
    ctx.fillStyle = pal.muted;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('🏠 返回首页', W * 0.5, secY + 17);
    app._addBtn(mx + 20, secY, mw - 40, 34, () => app._returnHome());
  }
}

/** 4. 悬赏 · 手账 · 目标 · 成就（重构 4 Tab） */
function renderStatsModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText } = app.gfx;
  const compact = mh < 440;

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`🎯 悬赏手账与生涯（♪ ${snap.coins}）`, mx + 16, my + 22);

  // 清晰 5 Tab：悬赏 / 手账 / 目标 / 图鉴 / 成就
  const tabs = [
    { id: 'quests', lbl: '悬赏' },
    { id: 'calendar', lbl: '手账' },
    { id: 'goals', lbl: '目标' },
    { id: 'codex', lbl: '图鉴' },
    { id: 'achievements', lbl: '成就' },
  ];
  const tw = (mw - 32 - 16) / 5;
  tabs.forEach((tb, i) => {
    const tx = mx + 16 + i * (tw + 4);
    const on = app._statsTab === tb.id;
    ctx.fillStyle = on ? pal.primaryBg : pal.surfaceAlt;
    rrect(ctx, tx, my + 40, tw, 27, 9);
    ctx.fill();
    ctx.fillStyle = on ? pal.primaryFg : pal.subText;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tb.lbl, tx + tw * 0.5, my + 53.5);
    app._addBtn(tx, my + 40, tw, 27, () => {
      app._statsTab = tb.id;
    });
  });

  const bodyTop = my + 75;
  const bodyBottom = my + mh - 52;
  const bodyH = Math.max(180, bodyBottom - bodyTop);

  if (app._statsTab === 'quests') {
    const dq = app.engine.getDailyQuestStatuses();
    const rowH = Math.min(54, Math.floor((bodyH - 116) / 3));
    const rowGap = 6;

    // 3 项确定性每日悬赏
    dq.items.forEach((q, idx) => {
      const qy = bodyTop + idx * (rowH + rowGap);
      ctx.fillStyle = q.claimed ? pal.surfaceAlt : pal.surface;
      rrect(ctx, mx + 16, qy, mw - 32, rowH, 11);
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.fillStyle = q.claimed ? pal.muted : pal.text;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(fitCanvasText(ctx, `${q.icon} ${q.title}`, mw - 122), mx + 24, qy + rowH * 0.34);

      // 进度条
      const pBarX = mx + 24;
      const pBarW = mw - 134;
      const pBarY = qy + rowH * 0.7;
      ctx.fillStyle = pal.divider;
      rrect(ctx, pBarX, pBarY - 2, pBarW, 5, 2.5);
      ctx.fill();
      ctx.fillStyle = q.done ? '#10B981' : '#3B82F6';
      const ratio = Math.max(0, Math.min(1, q.current / Math.max(1, q.target)));
      if (ratio > 0) {
        rrect(ctx, pBarX, pBarY - 2, Math.max(6, pBarW * ratio), 5, 2.5);
        ctx.fill();
      }
      ctx.fillStyle = pal.muted;
      ctx.font = '10px sans-serif';
      ctx.fillText(`${q.current}/${q.target}`, pBarX + pBarW + 6, pBarY + 1);

      const bx = mx + mw - 86;
      ctx.fillStyle = q.claimed ? pal.surfaceAlt : q.done ? '#F59E0B' : pal.surfaceAlt;
      rrect(ctx, bx, qy + (rowH - 26) * 0.5, 64, 26, 9);
      ctx.fill();
      ctx.fillStyle = q.claimed ? pal.muted : q.done ? '#FFFFFF' : pal.muted;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(q.claimed ? '✓ 已领' : q.done ? `领+${q.reward}♪` : `+${q.reward}♪`, bx + 32, qy + rowH * 0.5);
      if (q.done && !q.claimed) {
        app._addBtn(bx, qy + (rowH - 26) * 0.5, 64, 26, () => app.engine.claimDailyQuest(q.id));
      }
    });

    // 3/3 全清悬赏礼盒 (+25♪)
    const boxY = bodyTop + 3 * (rowH + rowGap) + 2;
    ctx.fillStyle = dq.canClaimBonus ? pal.warnBg : pal.surface;
    rrect(ctx, mx + 16, boxY, mw - 32, 42, 11);
    ctx.fill();
    if (dq.canClaimBonus) {
      ctx.strokeStyle = pal.warnBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = dq.canClaimBonus ? pal.warnFg : pal.text;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`🎁 今日 3/3 悬赏礼盒 (${dq.claimedCount}/3)`, mx + 24, boxY + 21);

    const bbx = mx + mw - 92;
    ctx.fillStyle = dq.bonusClaimed ? pal.surfaceAlt : dq.canClaimBonus ? '#F59E0B' : pal.surfaceAlt;
    rrect(ctx, bbx, boxY + 8, 70, 26, 9);
    ctx.fill();
    ctx.fillStyle = dq.bonusClaimed ? pal.muted : dq.canClaimBonus ? '#FFFFFF' : pal.muted;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(dq.bonusClaimed ? '已开启' : dq.canClaimBonus ? `领+${dq.bonusReward}♪` : `+${dq.bonusReward}♪`, bbx + 35, boxY + 21);
    if (dq.canClaimBonus) {
      app._addBtn(bbx, boxY + 8, 70, 26, () => app.engine.claimDailyQuestBonus());
    }

    // 底部 7 日每日签到紧凑栏（不丢签到入口！）
    const ckY = boxY + 48;
    const ckH = Math.max(54, bodyBottom - ckY - 2);
    const streak = snap.checkinStreak || 0;
    const canCk = app.engine.canClaimDailyCheckin();
    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 16, ckY, mw - 32, ckH, 11);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`🎁 每日签到（连签 ${streak} 天 · 距刷新 ${getUtc8CountdownText(Date.now(), false)}）`, mx + 24, ckY + 14);

    ctx.fillStyle = canCk ? '#F59E0B' : pal.surfaceAlt;
    rrect(ctx, mx + mw - 86, ckY + 4, 64, 21, 8);
    ctx.fill();
    ctx.fillStyle = canCk ? '#FFFFFF' : pal.muted;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(canCk ? '立即签到' : '已签 ✓', mx + mw - 54, ckY + 14.5);
    if (canCk) {
      app._addBtn(mx + mw - 86, ckY + 4, 64, 21, () => app.engine.claimDailyCheckin());
    }

    const dw = (mw - 48 - 6 * 4) / 7;
    const dotY = ckY + 27;
    const dotH = Math.max(24, ckH - 30);
    const cnDays = ['第一天', '第二天', '第三天', '第四天', '第五天', '第六天', '第七天'];
    DAILY_CHECKIN_REWARDS.forEach((rew, idx) => {
      const dx = mx + 24 + idx * (dw + 4);
      const dayNum = idx + 1;
      const done = dayNum <= streak && !(canCk && streak === 7);
      const isNext = canCk && dayNum === (streak % 7) + 1;
      ctx.fillStyle = done ? pal.okBg : isNext ? pal.warnBg : pal.cardBg;
      rrect(ctx, dx, dotY, dw, dotH, 6);
      ctx.fill();
      ctx.strokeStyle = done ? pal.okBorder : isNext ? pal.warnBorder : pal.divider;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = done ? pal.okFg : isNext ? pal.warnFg : pal.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText(fitCanvasText(ctx, cnDays[idx] || `第${dayNum}天`, dw - 2), dx + dw * 0.5, dotY + dotH * 0.34);
      ctx.font = 'bold 8px sans-serif';
      ctx.fillText(`+${rew}`, dx + dw * 0.5, dotY + dotH * 0.72);
    });
  } else if (app._statsTab === 'calendar') {
    // Tab 2：月度手账 7 列印章日历 + 月度里程碑 + 昨日补签
    const cal = app.engine.getMonthlyCalendarSummary();
    const completedSet = new Set(cal.completedDays || []);

    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 16, bodyTop, mw - 32, 30, 10);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`📅 ${cal.year}年${cal.month}月 · 打卡 ${cal.completedCount} 天`, mx + 24, bodyTop + 15);
    ctx.textAlign = 'right';
    ctx.fillStyle = cal.earnedTitle ? pal.warnFg : pal.accent;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(
      cal.earnedTitle ? `✦ ${cal.earnedTitle}` : `新题 ${getUtc8CountdownText(Date.now(), true)}`,
      mx + mw - 24,
      bodyTop + 15
    );

    // 7 列星期表头
    const weekHeadY = bodyTop + 42;
    const gridLeft = mx + 18;
    const gridW = mw - 36;
    const colW = gridW / 7;
    const wkLabels = ['日', '一', '二', '三', '四', '五', '六'];
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.muted;
    ctx.font = 'bold 10px sans-serif';
    wkLabels.forEach((wl, ci) => {
      ctx.fillText(wl, gridLeft + ci * colW + colW * 0.5, weekHeadY);
    });

    // 日历网格（最多 6 行）
    const totalSlots = cal.firstWeekday + cal.daysInMonth;
    const rows = Math.max(5, Math.ceil(totalSlots / 7));
    const calGridTop = weekHeadY + 12;
    const msReserve = 92;
    const calGridH = Math.max(118, bodyBottom - calGridTop - msReserve);
    const cellH = Math.min(30, calGridH / rows);
    const dotR = Math.min(11.5, Math.min(colW, cellH) * 0.42);

    for (let day = 1; day <= cal.daysInMonth; day++) {
      const slot = cal.firstWeekday + (day - 1);
      const col = slot % 7;
      const row = Math.floor(slot / 7);
      const cx = gridLeft + col * colW + colW * 0.5;
      const cy = calGridTop + row * cellH + cellH * 0.5;
      const done = completedSet.has(day);
      const isToday = day === cal.todayDay;

      if (done) {
        ctx.beginPath();
        ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
        ctx.fillStyle = '#10B981';
        ctx.fill();
        if (isToday) {
          ctx.strokeStyle = '#F59E0B';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(String(day), cx, cy + 0.5);
      } else {
        if (isToday) {
          ctx.beginPath();
          ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
          ctx.fillStyle = pal.activeBg;
          ctx.fill();
          ctx.strokeStyle = pal.activeBorder;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }
        ctx.fillStyle = isToday ? pal.accent : pal.muted;
        ctx.font = isToday ? 'bold 10px sans-serif' : '10px sans-serif';
        ctx.fillText(String(day), cx, cy + 0.5);
      }
    }

    // 3 档月度里程碑奖章（7天/15天/25天）
    const msY = bodyBottom - 84;
    const msW = (mw - 32 - 12) / 3;
    cal.milestones.forEach((ms, i) => {
      const bx = mx + 16 + i * (msW + 6);
      const ready = ms.done && !ms.claimed;
      ctx.fillStyle = ms.claimed ? pal.okBg : ready ? pal.warnBg : pal.surface;
      rrect(ctx, bx, msY, msW, 48, 10);
      ctx.fill();
      ctx.strokeStyle = ms.claimed ? pal.okBorder : ready ? pal.warnBorder : pal.divider;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = ms.claimed ? pal.okFg : ready ? pal.warnFg : pal.text;
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`${ms.badge} ${ms.days}天`, bx + msW * 0.5, msY + 15);
      ctx.font = 'bold 10px sans-serif';
      ctx.fillStyle = ms.claimed ? pal.okFg : ready ? '#D97706' : pal.muted;
      ctx.fillText(
        ms.claimed ? '✓ 已领称号' : ready ? `领 +${ms.reward}♪` : `${ms.title.slice(0, 4)} +${ms.reward}`,
        bx + msW * 0.5,
        msY + 34
      );
      if (ready) {
        app._addBtn(bx, msY, msW, 48, () => app.engine.claimMonthlyMilestone(ms.days, cal.monthKey));
      }
    });

    // 昨日补签条 / 连签状态与 UTC+8 倒计时
    const repY = bodyBottom - 30;
    if (snap.canRepairStreak) {
      ctx.fillStyle = pal.activeBg;
      rrect(ctx, mx + 16, repY, mw - 32, 26, 9);
      ctx.fill();
      ctx.fillStyle = pal.accent;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `恢复昨日断签（${STREAK_REPAIR_COST}♪ · 本周余 ${snap.streakRepairsLeft} 次）`,
        W * 0.5,
        repY + 13
      );
      app._addBtn(mx + 16, repY, mw - 32, 26, () => app.engine.repairDailyStreak(true));
    } else {
      ctx.fillStyle = pal.muted;
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `当前连签 ${snap.stats?.dailyStreak || 0} 天 · 距明日新题 ${getUtc8CountdownText(Date.now(), true)} (UTC+8)`,
        W * 0.5,
        repY + 13
      );
    }
  } else if (app._statsTab === 'goals') {
    // Tab 3：新手目标 + 生涯摘要条
    const goals = app.engine.getNewcomerGoalStatuses();
    const sumH = 44;
    const listAvail = Math.max(150, bodyH - sumH - 8);
    const rowStep = Math.min(44, Math.floor(listAvail / Math.max(1, goals.length)));
    const rowH = Math.max(30, rowStep - 5);

    goals.forEach((g, idx) => {
      const gy = bodyTop + idx * rowStep;
      ctx.fillStyle = g.claimed ? pal.surfaceAlt : pal.surface;
      rrect(ctx, mx + 16, gy, mw - 32, rowH, 10);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = g.claimed ? pal.muted : pal.text;
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(fitCanvasText(ctx, `${g.icon} ${g.title}`, mw - 118), mx + 24, gy + rowH * 0.5);

      const bx = mx + mw - 88;
      ctx.fillStyle = g.claimed ? pal.surfaceAlt : g.done ? '#F59E0B' : pal.surfaceAlt;
      rrect(ctx, bx, gy + (rowH - 24) * 0.5, 66, 24, 8);
      ctx.fill();
      ctx.fillStyle = g.claimed ? pal.muted : g.done ? '#FFFFFF' : pal.muted;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(g.claimed ? '已领取' : g.done ? `领 +${g.reward}♪` : `+${g.reward}♪`, bx + 33, gy + rowH * 0.5);
      if (g.done && !g.claimed) {
        app._addBtn(bx, gy + (rowH - 24) * 0.5, 66, 24, () => app.engine.claimNewcomerGoal(g.id));
      }
    });

    // 底部生涯 4 格摘要（主线 / 最优冠 / 最高连胜 / 试炼塔本周最高）
    const sumY = bodyBottom - sumH;
    const towerSt = snap.tower || app.engine.getTowerState();
    const mini = [
      { k: '闯关之路', v: `${snap.journeyCleared ?? snap.clearedCount}` },
      { k: '最优皇冠', v: `👑${snap.totalParCrowns || 0}` },
      { k: '最高连胜', v: `🔥${snap.winStreak?.best || 0}` },
      { k: '试炼塔', v: `F${towerSt.bestFloor || 0}` },
    ];
    const mcw = (mw - 32 - 15) / 4;
    mini.forEach((m, i) => {
      const mcx = mx + 16 + i * (mcw + 5);
      ctx.fillStyle = pal.surface;
      rrect(ctx, mcx, sumY, mcw, sumH, 10);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.accent;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(m.v, mcx + mcw * 0.5, sumY + 15);
      ctx.fillStyle = pal.muted;
      ctx.font = '9px sans-serif';
      ctx.fillText(m.k, mcx + mcw * 0.5, sumY + 33);
    });
  } else if (app._statsTab === 'codex') {
    // Tab 4：📖 收藏图鉴（22 款剪影收集进度 + 6 大机关百科 + 12 首名曲总览）
    const codex = app.engine.getCollectionCodex();
    ctx.fillStyle = pal.activeBg;
    rrect(ctx, mx + 16, bodyTop, mw - 32, 30, 10);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      `📖 剪影 ${codex.discoveredShapeCount}/${codex.totalShapes} · 名曲 ${codex.songsUnlocked}/${codex.songsTotal} · 机关 ${codex.seenMechanicCount}/${codex.totalMechanics}`,
      W * 0.5,
      bodyTop + 15
    );

    // 22 款剪影紧凑 4 列图鉴格（6 行，点击显示出处）
    const cols = 4;
    const rows = Math.ceil(codex.shapes.length / cols);
    const gridTop = bodyTop + 34;
    const mechReserve = 96;
    const gridH = Math.max(120, bodyBottom - gridTop - mechReserve);
    const cellGap = 4;
    const cw = (mw - 32 - cellGap * (cols - 1)) / cols;
    const ch = Math.max(19, Math.min(30, (gridH - cellGap * (rows - 1)) / rows));
    codex.shapes.forEach((sh, i) => {
      const c = i % cols;
      const r = Math.floor(i / cols);
      const sx = mx + 16 + c * (cw + cellGap);
      const sy = gridTop + r * (ch + cellGap);
      ctx.fillStyle = sh.discovered ? pal.okBg : pal.surfaceAlt;
      rrect(ctx, sx, sy, cw, ch, 8);
      ctx.fill();
      if (sh.discovered) {
        ctx.strokeStyle = pal.okBorder;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.textAlign = 'center';
      ctx.fillStyle = sh.discovered ? pal.okFg : pal.muted;
      ctx.font = sh.discovered ? 'bold 10px sans-serif' : '10px sans-serif';
      const lbl = sh.discovered ? `${sh.icon}${sh.name.slice(0, 3)}` : '🔒 未遇';
      ctx.fillText(fitCanvasText(ctx, lbl, cw - 6), sx + cw * 0.5, sy + ch * 0.5 + 0.5);
      app._addBtn(sx, sy, cw, ch, () => {
        app._showToast(
          sh.discovered
            ? `${sh.icon} 剪影【${sh.name}】· 已收录（出没：${sh.realmShort}）`
            : '🔒 神秘剪影 · 闯关或在工坊中体验即可点亮图鉴！',
          2200
        );
      });
    });

    // 底部 10 大机关收集徽章网格（2 行 × 5 列，绝不横向越界！）
    const mTop = bodyBottom - 90;
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.muted;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('🧩 十大特色机关图鉴（点看说明）', mx + 18, mTop + 6);
    const mCols = 5;
    const mGap = 4;
    const mw5 = (mw - 32 - (mCols - 1) * mGap) / mCols;
    const mhRow = 34;
    codex.mechanics.forEach((mc, i) => {
      const col = i % mCols;
      const row = Math.floor(i / mCols);
      const mcx = mx + 16 + col * (mw5 + mGap);
      const mcy = mTop + 15 + row * (mhRow + 4);
      ctx.fillStyle = mc.seen ? pal.warnBg : pal.surfaceAlt;
      rrect(ctx, mcx, mcy, mw5, mhRow, 8);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.font = '13px sans-serif';
      ctx.fillStyle = mc.seen ? pal.warnFg : pal.muted;
      ctx.fillText(mc.seen ? mc.icon : '?', mcx + mw5 * 0.5, mcy + 12);
      ctx.font = '9px sans-serif';
      ctx.fillText(fitCanvasText(ctx, mc.seen ? mc.title.slice(-2) : '未遇', mw5 - 4), mcx + mw5 * 0.5, mcy + 26);
      app._addBtn(mcx, mcy, mw5, mhRow, () => {
        app._showToast(`${mc.icon} ${mc.title}：${mc.summary}`, 2800);
      });
    });
  } else {
    // Tab 5：生涯成就
    const pageSize = 6;
    const totalPages = Math.max(1, Math.ceil(ACHIEVEMENTS.length / pageSize));
    app._achPage = Math.max(0, Math.min(totalPages - 1, app._achPage || 0));
    const unlockedSet = new Set(app.engine.save.achievements || []);

    // 翻页头
    ctx.fillStyle = pal.activeBg;
    rrect(ctx, mx + 16, bodyTop, mw - 32, 28, 9);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `已解锁 ${unlockedSet.size}/${ACHIEVEMENTS.length} · 第 ${app._achPage + 1}/${totalPages} 页`,
      W * 0.5,
      bodyTop + 14
    );

    ctx.fillStyle = app._achPage > 0 ? pal.primaryBg : pal.divider;
    rrect(ctx, mx + 20, bodyTop + 3, 44, 22, 7);
    ctx.fill();
    ctx.fillStyle = app._achPage > 0 ? '#FFFFFF' : pal.muted;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('‹ 上页', mx + 42, bodyTop + 14);
    if (app._achPage > 0) {
      app._addBtn(mx + 20, bodyTop + 3, 44, 22, () => {
        app._achPage = Math.max(0, app._achPage - 1);
      });
    }

    ctx.fillStyle = app._achPage < totalPages - 1 ? pal.primaryBg : pal.divider;
    rrect(ctx, mx + mw - 64, bodyTop + 3, 44, 22, 7);
    ctx.fill();
    ctx.fillStyle = app._achPage < totalPages - 1 ? '#FFFFFF' : pal.muted;
    ctx.fillText('下页 ›', mx + mw - 42, bodyTop + 14);
    if (app._achPage < totalPages - 1) {
      app._addBtn(mx + mw - 64, bodyTop + 3, 44, 22, () => {
        app._achPage = Math.min(totalPages - 1, app._achPage + 1);
      });
    }

    const slice = ACHIEVEMENTS.slice(app._achPage * pageSize, (app._achPage + 1) * pageSize);
    const listTop = bodyTop + 34;
    const rowStep = Math.min(50, Math.floor((bodyBottom - listTop) / pageSize));
    const rowH = Math.max(36, rowStep - 6);
    slice.forEach((a, idx) => {
      const ay = listTop + idx * rowStep;
      const ok = unlockedSet.has(a.id);
      ctx.fillStyle = ok ? pal.warnBg : pal.surface;
      rrect(ctx, mx + 16, ay, mw - 32, rowH, 10);
      ctx.fill();
      if (ok) {
        ctx.strokeStyle = pal.warnBorder;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = ok ? pal.warnFg : pal.text;
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(fitCanvasText(ctx, `${a.icon} ${a.name}${ok ? ' ✓' : ''}`, mw - 52), mx + 24, ay + rowH * 0.34);
      ctx.fillStyle = pal.muted;
      ctx.font = '10px sans-serif';
      ctx.fillText(fitCanvasText(ctx, a.desc, mw - 52), mx + 24, ay + rowH * 0.72);
    });
  }

  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 20, my + mh - (compact ? 44 : 46), mw - 40, 34, 11);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('完成返回', W * 0.5, my + mh - (compact ? 27 : 29));
  app._addBtn(mx + 20, my + mh - (compact ? 44 : 46), mw - 40, 34, () => app._closeModal());
}

/** 5. 选关与自定义工坊（1~10 大境界快切 + 统一 concert 120 关 + 右上角 par 最优金冠） */
function renderLevelsModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText } = app.gfx;
  const compact = mh < 450;

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('🗺 章节选关与自定义工坊', mx + 16, my + 22);

  const tw = (mw - 38) * 0.5;
  [
    { id: 'campaign', lbl: '🏆 章节选关' },
    { id: 'custom', lbl: '🛠 自定义工坊' },
  ].forEach((tb, i) => {
    const tx = mx + 16 + i * (tw + 6);
    const on = app._levelsTab === tb.id;
    ctx.fillStyle = on ? pal.primaryBg : pal.surfaceAlt;
    rrect(ctx, tx, my + 40, tw, 27, 9);
    ctx.fill();
    ctx.fillStyle = on ? pal.primaryFg : pal.subText;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tb.lbl, tx + tw * 0.5, my + 53.5);
    app._addBtn(tx, my + 40, tw, 27, () => {
      app._levelsTab = tb.id;
    });
  });

  if (app._levelsTab === 'campaign') {
    const mList = [
      { id: 'journey', lbl: '主线' },
      { id: 'classic', lbl: '蓝箭' },
      { id: 'clear_all', lbl: '全清' },
      { id: 'twist', lbl: '机关' },
      { id: 'concert', lbl: '乐章' },
      { id: 'echo', lbl: '复刻' },
    ].filter(
      (m) => m.id === 'journey' || m.id === 'classic' || m.id === app._levelsMode || Boolean(snap.unlocks?.modes?.[m.id])
    );
    const mwBtn = (mw - 32 - 5 * (mList.length - 1)) / mList.length;
    mList.forEach((m, i) => {
      const bx = mx + 16 + i * (mwBtn + 5);
      const on = app._levelsMode === m.id;
      ctx.fillStyle = on ? (pal.isDark ? pal.activeBg : '#1E293B') : pal.surfaceAlt;
      rrect(ctx, bx, my + 73, mwBtn, 24, 8);
      ctx.fill();
      if (on && pal.isDark) {
        ctx.strokeStyle = pal.activeBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = on ? '#FFFFFF' : pal.subText;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.lbl, bx + mwBtn * 0.5, my + 85);
      app._addBtn(bx, my + 73, mwBtn, 24, () => {
        app._levelsMode = m.id;
        if (m.id === 'journey') app._levelsJourneyBlock = null;
        else app._levelsChapter = Math.floor(app.engine.getSavedLevelIdx(m.id) / 10);
      });
    });

    if (app._levelsMode === 'journey') {
      renderJourneyRoundPanel(app, ctx, W, mx, my, mw, mh, pal);
      return;
    }

    const mode = app._levelsMode;
    const maxUnlockedIdx = app.engine.getMaxUnlockedIdx(mode);
    // 双端统一：concert 为 120 关（12 轮，chapter 0..11），其余主线 1000 关（chapter 0..99）
    const totalLen = getCampaignLength(mode) || 1000;
    const maxChapter = Math.max(0, Math.ceil(totalLen / 10) - 1);
    app._levelsChapter = Math.max(0, Math.min(maxChapter, app._levelsChapter));
    const startIdx = app._levelsChapter * 10;
    const endNum = Math.min(totalLen, startIdx + 10);

    // 1~10 大境界快切条（乐章模式为 1~12 轮快切条）
    const realmBarY = my + 103;
    const quickCount = mode === 'concert' ? maxChapter + 1 : 10;
    const qGap = 3;
    const qW = (mw - 32 - qGap * (quickCount - 1)) / quickCount;
    const activeQuick = mode === 'concert' ? app._levelsChapter : Math.min(9, Math.floor(app._levelsChapter / 10));
    for (let q = 0; q < quickCount; q++) {
      const qx = mx + 16 + q * (qW + qGap);
      const isAct = q === activeQuick;
      const targetStart = mode === 'concert' ? q * 10 : q * 100;
      const unlockedRealm = targetStart <= maxUnlockedIdx;
      ctx.fillStyle = isAct ? pal.primaryBg : unlockedRealm ? pal.activeBg : pal.surfaceAlt;
      rrect(ctx, qx, realmBarY, qW, 21, 6);
      ctx.fill();
      ctx.fillStyle = isAct ? '#FFFFFF' : unlockedRealm ? pal.accent : pal.muted;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(q + 1), qx + qW * 0.5, realmBarY + 10.5);
      app._addBtn(qx, realmBarY, qW, 21, () => {
        app._levelsChapter = mode === 'concert' ? q : q * 10;
      });
    }

    const realm = REALMS[Math.min(REALMS.length - 1, Math.floor(app._levelsChapter / 10))];
    const navY = realmBarY + 26;
    ctx.fillStyle = pal.activeBg;
    rrect(ctx, mx + 16, navY, mw - 32, 27, 9);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    const chapTitle =
      mode === 'concert'
        ? `第 ${app._levelsChapter + 1}/${maxChapter + 1} 轮 (${startIdx + 1}-${endNum} 乐章)`
        : `${realm.badge}${realm.short} · ${startIdx + 1}-${endNum}关（解至 ${maxUnlockedIdx + 1}）`;
    ctx.fillText(fitCanvasText(ctx, chapTitle, mw - 116), W * 0.5, navY + 13.5);

    ctx.fillStyle = app._levelsChapter > 0 ? pal.primaryBg : pal.divider;
    rrect(ctx, mx + 20, navY + 3, 32, 21, 6);
    ctx.fill();
    ctx.fillStyle = app._levelsChapter > 0 ? '#FFFFFF' : pal.muted;
    ctx.fillText('‹', mx + 36, navY + 13.5);
    if (app._levelsChapter > 0) {
      app._addBtn(mx + 20, navY + 3, 32, 21, () => {
        app._levelsChapter = Math.max(0, app._levelsChapter - 1);
      });
    }

    ctx.fillStyle = app._levelsChapter < maxChapter ? pal.primaryBg : pal.divider;
    rrect(ctx, mx + mw - 52, navY + 3, 32, 21, 6);
    ctx.fill();
    ctx.fillStyle = app._levelsChapter < maxChapter ? '#FFFFFF' : pal.muted;
    ctx.fillText('›', mx + mw - 36, navY + 13.5);
    if (app._levelsChapter < maxChapter) {
      app._addBtn(mx + mw - 52, navY + 3, 32, 21, () => {
        app._levelsChapter = Math.min(maxChapter, app._levelsChapter + 1);
      });
    }

    // 2×5 关卡格 + 右上角 par 最优小金冠
    const gridTop = navY + 33;
    const gridAvailH = Math.max(180, my + mh - 52 - gridTop);
    const cellStep = Math.min(48, Math.floor(gridAvailH / 5));
    const cellH = Math.max(32, cellStep - 5);
    const cw = (mw - 42) * 0.5;
    for (let i = 0; i < 10; i++) {
      const idx = startIdx + i;
      if (idx >= totalLen) break;
      const col = i % 2;
      const row = Math.floor(i / 2);
      const cx = mx + 16 + col * (cw + 10);
      const cy = gridTop + row * cellStep;
      const sp = getLevelSpec(mode, idx);
      const locked = !app.engine.isLevelUnlocked(mode, idx);
      const rec = app.engine.save.completed[`${mode}:${sp.id}`];
      const stars = rec ? rec.stars : 0;
      const hasParCrown = Boolean(rec && rec.par);
      const current = app.engine.mode === mode && app.engine.levelIdx === idx;

      ctx.fillStyle = current ? pal.activeBg : locked ? pal.surfaceAlt : pal.surface;
      rrect(ctx, cx, cy, cw, cellH, 9);
      ctx.fill();
      if (current) {
        ctx.strokeStyle = pal.activeBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = locked ? pal.muted : pal.text;
      ctx.font = 'bold 11px sans-serif';
      const titleReserve = hasParCrown ? 26 : 12;
      ctx.fillText(
        fitCanvasText(ctx, `${locked ? '🔒 ' : ''}第${sp.num}关 · ${sp.name}`, cw - titleReserve),
        cx + 8,
        cy + cellH * 0.34
      );
      ctx.fillStyle = locked ? pal.muted : '#F59E0B';
      ctx.font = '10px sans-serif';
      ctx.fillText(
        locked ? '通关前置解锁' : '★'.repeat(stars) + '☆'.repeat(3 - stars) + (rec ? ` ${rec.moves}步` : ''),
        cx + 8,
        cy + cellH * 0.72
      );

      // 右上角 par 最优小金冠
      if (hasParCrown) {
        ctx.textAlign = 'right';
        ctx.font = '11px sans-serif';
        ctx.fillStyle = '#F59E0B';
        ctx.fillText('👑', cx + cw - 5, cy + cellH * 0.34);
      }

      app._addBtn(cx, cy, cw, cellH, () => {
        if (locked) {
          app._showToast(`🔒 请先通关第 ${maxUnlockedIdx + 1} 关！`);
          return;
        }
        app._enterPlayMode(mode, idx);
      });
    }
  } else {
    // 自定义工坊面板
    const co = app._customOpts;
    const shapeId = ALL_SHAPE_IDS[co.shapeIdx % ALL_SHAPE_IDS.length];
    const sh = SHAPES[shapeId] || SHAPES.note;
    const stepH = compact ? 36 : 40;
    const stepGap = compact ? 4 : 6;

    const drawStepper = (y, label, valueText, onPrev, onNext) => {
      ctx.fillStyle = pal.surface;
      rrect(ctx, mx + 16, y, mw - 32, stepH, 11);
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.muted;
      ctx.font = '10px sans-serif';
      ctx.fillText(label, mx + 26, y + stepH * 0.3);
      ctx.fillStyle = pal.text;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(fitCanvasText(ctx, valueText, mw - 140), mx + 26, y + stepH * 0.7);

      const bx1 = mx + mw - 92;
      const bx2 = mx + mw - 52;
      const by = y + (stepH - 26) * 0.5;
      ctx.fillStyle = pal.surfaceAlt;
      rrect(ctx, bx1, by, 32, 26, 8);
      ctx.fill();
      rrect(ctx, bx2, by, 32, 26, 8);
      ctx.fill();
      ctx.fillStyle = pal.text;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('−', bx1 + 16, by + 13);
      ctx.fillText('+', bx2 + 16, by + 13);
      app._addBtn(bx1, by, 32, 26, onPrev);
      app._addBtn(bx2, by, 32, 26, onNext);
    };

    const y0 = my + 78;
    drawStepper(
      y0,
      `棋盘剪影（共 ${ALL_SHAPE_IDS.length} 款）`,
      `${sh.icon || '➔'} ${sh.name}`,
      () => {
        co.shapeIdx = (co.shapeIdx - 1 + ALL_SHAPE_IDS.length) % ALL_SHAPE_IDS.length;
      },
      () => {
        co.shapeIdx = (co.shapeIdx + 1) % ALL_SHAPE_IDS.length;
      }
    );

    drawStepper(
      y0 + (stepH + stepGap),
      '难度系数（1.0 ~ 10.0）',
      `${co.difficulty.toFixed(1)} · ${formatDifficultyTier(co.difficulty).label}`,
      () => {
        co.difficulty = Math.max(1.0, Math.round((co.difficulty - 0.5) * 10) / 10);
      },
      () => {
        co.difficulty = Math.min(10.0, Math.round((co.difficulty + 0.5) * 10) / 10);
      }
    );

    const twistOptions = [
      { id: 'none', lbl: '纯净无机关' },
      { id: 'chime', lbl: '🔔 铃音融冰阵' },
      { id: 'basic', lbl: '🔑 钥匙+冰封+铃音' },
      { id: 'all', lbl: '🔥 全系复合机关' },
      { id: 'spatial', lbl: '🧭 空间奇阵(棱镜/闸门/穿云/迷雾)' },
    ];
    const tIdx = Math.max(0, twistOptions.findIndex((t) => t.id === co.twistPreset));
    drawStepper(
      y0 + (stepH + stepGap) * 2,
      '机关编排',
      twistOptions[tIdx].lbl,
      () => {
        co.twistPreset = twistOptions[(tIdx - 1 + twistOptions.length) % twistOptions.length].id;
      },
      () => {
        co.twistPreset = twistOptions[(tIdx + 1) % twistOptions.length].id;
      }
    );

    const rowY = y0 + (stepH + stepGap) * 3;
    const half = (mw - 40) * 0.5;
    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 16, rowY, half, stepH, 11);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.muted;
    ctx.font = '10px sans-serif';
    ctx.fillText('通关目标（点击切换）', mx + 16 + half * 0.5, rowY + stepH * 0.3);
    ctx.fillStyle = pal.accent;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(co.objective === 'clear_all' ? '全图清空' : '解救蓝箭', mx + 16 + half * 0.5, rowY + stepH * 0.7);
    app._addBtn(mx + 16, rowY, half, stepH, () => {
      co.objective = co.objective === 'clear_all' ? 'free_blue' : 'clear_all';
    });

    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 24 + half, rowY, half, stepH, 11);
    ctx.fill();
    ctx.fillStyle = pal.muted;
    ctx.font = '10px sans-serif';
    ctx.fillText('种子编号（点击随机）', mx + 24 + half * 1.5, rowY + stepH * 0.3);
    ctx.fillStyle = pal.okFg;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(`#${co.seed} 🎲`, mx + 24 + half * 1.5, rowY + stepH * 0.7);
    app._addBtn(mx + 24 + half, rowY, half, stepH, () => {
      co.seed = Math.floor(1000 + Math.random() * 98999);
    });

    const giftSongList = SONGS.filter((sg) => app.engine.isSongUnlocked(sg.id));
    const activeGiftSong = giftSongList[(co.giftSongIdx || 0) % Math.max(1, giftSongList.length)] || SONGS[0];
    const activeGiftMsg = SAFE_GIFT_MESSAGES[(co.giftMsgId || 0) % SAFE_GIFT_MESSAGES.length] || SAFE_GIFT_MESSAGES[0];

    // 🎁 用箭阵送一首歌（选曲 + 内置 8 款合规温情祝福，零自由输入！）
    const giftY = rowY + stepH + (compact ? 6 : 8);
    const giftH = compact ? 52 : 58;
    ctx.fillStyle = pal.isDark ? '#3B1224' : '#FFF1F2';
    rrect(ctx, mx + 16, giftY, mw - 32, giftH, 11);
    ctx.fill();
    ctx.strokeStyle = '#FDA4AF';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    const gHalf = (mw - 48) * 0.5;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#E11D48';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('🎁 用箭阵送一首歌（点切换曲目 / 祝福）', mx + 24, giftY + 14);

    ctx.fillStyle = pal.isDark ? 'rgba(255,255,255,0.1)' : '#FFFFFF';
    rrect(ctx, mx + 22, giftY + 24, gHalf, 24, 8);
    ctx.fill();
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fitCanvasText(ctx, `💿 ${activeGiftSong.shortName} ↻`, gHalf - 8), mx + 22 + gHalf * 0.5, giftY + 36);
    app._addBtn(mx + 22, giftY + 24, gHalf, 24, () => {
      co.giftSongIdx = ((co.giftSongIdx || 0) + 1) % Math.max(1, giftSongList.length);
      app.audio.playSongPreview(giftSongList[co.giftSongIdx] || SONGS[0]);
    });

    ctx.fillStyle = pal.isDark ? 'rgba(255,255,255,0.1)' : '#FFFFFF';
    rrect(ctx, mx + 26 + gHalf, giftY + 24, gHalf, 24, 8);
    ctx.fill();
    ctx.fillStyle = pal.text;
    ctx.fillText(fitCanvasText(ctx, `${activeGiftMsg.label} ↻`, gHalf - 8), mx + 26 + gHalf * 1.5, giftY + 36);
    app._addBtn(mx + 26 + gHalf, giftY + 24, gHalf, 24, () => {
      co.giftMsgId = ((co.giftMsgId || 0) + 1) % SAFE_GIFT_MESSAGES.length;
    });

    const launchY = Math.min(giftY + giftH + 8, my + mh - 90);
    const lHalf = (mw - 46) * 0.5;
    ctx.fillStyle = '#10B981';
    rrect(ctx, mx + 18, launchY, lHalf, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('🚀 开始试炼', mx + 18 + lHalf * 0.5, launchY + 19);
    app._addBtn(mx + 18, launchY, lHalf, 38, () => {
      app._enterPlayMode('custom', {
        shapeId,
        difficulty: co.difficulty,
        objective: co.objective,
        twistPreset: co.twistPreset,
        seed: co.seed,
      });
    });

    ctx.fillStyle = '#E11D48';
    rrect(ctx, mx + 28 + lHalf, launchY, lHalf, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('🎁 打包送歌', mx + 28 + lHalf * 1.5, launchY + 19);
    app._addBtn(mx + 28 + lHalf, launchY, lHalf, 38, () => {
      const giftSpec = {
        shapeId,
        difficulty: Math.min(4.5, co.difficulty),
        objective: co.objective,
        twistPreset: co.twistPreset,
        seed: co.seed,
        giftSongId: activeGiftSong.id,
        giftMsgId: activeGiftMsg.id,
      };
      app._enterPlayMode('custom', giftSpec);
      app._shareMusicalGift(giftSpec);
    });
  }

  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, mx + 20, my + mh - 44, mw - 40, 32, 10);
  ctx.fill();
  ctx.fillStyle = pal.subText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('关闭返回', W * 0.5, my + mh - 28);
  app._addBtn(mx + 20, my + mh - 44, mw - 40, 32, () => app._closeModal());
}

/** 6. 唱片与装扮弹窗（补回「🔀 自动随关切曲 (auto)」+ 深色皮肤适配） */
function renderAlbumModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`💿 唱片 · 音灵 · 雅阁（♪ ${snap.coins}）`, mx + 16, my + 22);

  const tabs = [
    { id: 'songs1', lbl: '曲1-6' },
    { id: 'songs2', lbl: '曲7-12' },
    { id: 'timbres', lbl: '乐器' },
    { id: 'looks', lbl: '装扮' },
    { id: 'companion', lbl: '音灵雅阁' },
  ];
  const tw = (mw - 32 - 4 * (tabs.length - 1)) / tabs.length;
  tabs.forEach((tb, ti) => {
    const tx = mx + 16 + ti * (tw + 4);
    const on = app._albumTab === tb.id;
    ctx.fillStyle = on ? pal.primaryBg : pal.surfaceAlt;
    rrect(ctx, tx, my + 40, tw, 27, 9);
    ctx.fill();
    ctx.fillStyle = on ? pal.primaryFg : pal.subText;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fitCanvasText(ctx, tb.lbl, tw - 4), tx + tw * 0.5, my + 53.5);
    app._addBtn(tx, my + 40, tw, 27, () => {
      app._albumTab = tb.id;
    });
  });

  const bodyTop = my + 75;
  const bodyBottom = my + mh - 50;
  const bodyH = Math.max(180, bodyBottom - bodyTop);

  if (app._albumTab === 'companion') {
    const subTab = app._companionSubTab || 'pet';
    const subW = (mw - 38) * 0.5;
    [
      { id: 'pet', lbl: '🐾 伴奏小音灵' },
      { id: 'pavilion', lbl: '🏯 清音雅阁' },
    ].forEach((st, i) => {
      const sx = mx + 16 + i * (subW + 6);
      const on = subTab === st.id;
      ctx.fillStyle = on ? pal.activeBg : pal.surface;
      rrect(ctx, sx, bodyTop, subW, 25, 8);
      ctx.fill();
      ctx.fillStyle = on ? pal.accent : pal.muted;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.lbl, sx + subW * 0.5, bodyTop + 12.5);
      app._addBtn(sx, bodyTop, subW, 25, () => {
        app._companionSubTab = st.id;
      });
    });

    const subTop = bodyTop + 31;
    const subAvail = Math.max(160, bodyBottom - subTop);

    if (subTab === 'pet') {
      const cs = snap.companion || app.engine.getCompanionState();
      const act = cs.active;
      const stg = act.stage;
      const hasAd = app.adManager.hasRewardedAd();

      // 顶部当前音灵互动养成卡
      const heroH = Math.min(118, Math.floor(subAvail * 0.44));
      ctx.fillStyle = pal.surface;
      rrect(ctx, mx + 16, subTop, mw - 32, heroH, 12);
      ctx.fill();
      ctx.strokeStyle = act.color || '#0D9488';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(mx + 46, subTop + heroH * 0.36, 20, 0, Math.PI * 2);
      ctx.fillStyle = act.color || '#0D9488';
      ctx.fill();
      ctx.font = '21px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(cleanCanvasText(act.icon), mx + 46, subTop + heroH * 0.36 + 1);

      ctx.textAlign = 'left';
      ctx.fillStyle = pal.text;
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(
        fitCanvasText(ctx, `${act.name} · Lv.${stg.level} ${stg.name}`, mw - 104),
        mx + 74,
        subTop + 18
      );
      ctx.fillStyle = pal.muted;
      ctx.font = '10px sans-serif';
      ctx.fillText(fitCanvasText(ctx, act.perkDesc, mw - 104), mx + 74, subTop + 36);

      // 灵气进度条
      const xpX = mx + 74;
      const xpY = subTop + 49;
      const xpW = mw - 104;
      ctx.fillStyle = pal.surfaceAlt;
      rrect(ctx, xpX, xpY, xpW, 7, 3.5);
      ctx.fill();
      if (stg.progress > 0) {
        ctx.fillStyle = act.color || '#0D9488';
        rrect(ctx, xpX, xpY, Math.max(7, xpW * stg.progress), 7, 3.5);
        ctx.fill();
      }

      // 喂养双键（视频双倍喂养 / 15♪ 音符币喂养）
      const feedY = subTop + heroH - 34;
      const feedW = (mw - 50) * 0.5;
      const canFeed = cs.feedsLeft > 0;
      ctx.fillStyle = canFeed ? '#F59E0B' : pal.surfaceAlt;
      rrect(ctx, mx + 22, feedY, feedW, 27, 9);
      ctx.fill();
      ctx.fillStyle = canFeed ? '#FFFFFF' : pal.muted;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        hasAd ? `📺 视频双倍(+${cs.feedXpAd}灵气)` : `🎵 投喂(+${cs.feedXpCoins}·余${cs.feedsLeft})`,
        mx + 22 + feedW * 0.5,
        feedY + 13.5
      );
      app._addBtn(mx + 22, feedY, feedW, 27, () => {
        if (hasAd) app._onFeedCompanionByAd();
        else app.engine.feedCompanion({ source: 'coins' });
      });

      const coinBtnX = mx + 28 + feedW;
      ctx.fillStyle = canFeed ? pal.primaryBg : pal.surfaceAlt;
      rrect(ctx, coinBtnX, feedY, feedW, 27, 9);
      ctx.fill();
      ctx.fillStyle = canFeed ? pal.primaryFg : pal.muted;
      ctx.fillText(
        `♪ ${cs.feedCoinCost}币喂养 (余${cs.feedsLeft})`,
        coinBtnX + feedW * 0.5,
        feedY + 13.5
      );
      app._addBtn(coinBtnX, feedY, feedW, 27, () => app.engine.feedCompanion({ source: 'coins' }));

      // 下方 3 位音灵切换/领养列表
      const listTop = subTop + heroH + 8;
      const step = Math.min(54, Math.floor((bodyBottom - listTop) / cs.list.length));
      const rh = Math.max(38, step - 5);
      cs.list.forEach((pet, idx) => {
        const py = listTop + idx * step;
        ctx.fillStyle = pet.active ? pal.activeBg : pal.surface;
        rrect(ctx, mx + 16, py, mw - 32, rh, 10);
        ctx.fill();
        if (pet.active) {
          ctx.strokeStyle = pet.color || pal.activeBorder;
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = pet.active ? pal.accent : pal.text;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(
          `${cleanCanvasText(pet.icon)} ${pet.name} · Lv.${pet.stage.level}`,
          mx + 24,
          py + rh * 0.34
        );
        ctx.fillStyle = pal.muted;
        ctx.font = '10px sans-serif';
        ctx.fillText(fitCanvasText(ctx, pet.perkLabel, mw - 120), mx + 24, py + rh * 0.72);

        ctx.textAlign = 'right';
        ctx.fillStyle = pet.unlocked ? pal.accent : pal.warnFg;
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(
          pet.active ? '陪伴中' : pet.unlocked ? '切换' : fitCanvasText(ctx, pet.unlockHint, 92),
          mx + mw - 24,
          py + rh * 0.5
        );
        app._addBtn(mx + 16, py, mw - 32, rh, () => {
          if (!pet.unlocked) app.engine.unlockCompanion(pet.id);
          else app.engine.selectCompanion(pet.id);
        });
      });
    } else {
      // 🏯 清音雅阁：雅致称号头栏 + 2×4 八件交互摆件（点已藏摆件可实时奏响清音！）
      const pv = snap.pavilion || app.engine.getPavilionState();
      const sum = pv.summary;
      const hdrH = 30;
      ctx.fillStyle = pal.surface;
      rrect(ctx, mx + 16, subTop, mw - 32, hdrH, 9);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.accent;
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(
        fitCanvasText(ctx, `${sum.badge} ${sum.title} · 雅致 ${sum.grace} · 已藏 ${sum.ownedCount}/${sum.totalCount}（点摆件听音）`, mw - 44),
        W * 0.5,
        subTop + hdrH * 0.5
      );

      const gridTop = subTop + hdrH + 7;
      const rows = Math.ceil(pv.items.length / 2);
      const cw = (mw - 42) * 0.5;
      const step = Math.min(62, Math.floor((bodyBottom - gridTop) / rows));
      const ch = Math.max(42, step - 6);
      pv.items.forEach((it, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = mx + 16 + col * (cw + 10);
        const cy = gridTop + row * step;
        ctx.fillStyle = it.owned ? pal.activeBg : it.freeClaimable ? pal.warnBg : pal.surface;
        rrect(ctx, cx, cy, cw, ch, 10);
        ctx.fill();
        if (it.owned || it.freeClaimable) {
          ctx.strokeStyle = it.freeClaimable ? '#F59E0B' : pal.activeBorder;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = it.owned ? pal.accent : pal.text;
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(fitCanvasText(ctx, `${cleanCanvasText(it.icon)} ${it.name}`, cw - 14), cx + 9, cy + ch * 0.34);
        ctx.fillStyle = it.owned ? pal.okFg : it.freeClaimable ? pal.warnFg : pal.muted;
        ctx.font = '10px sans-serif';
        const stLbl = it.owned
          ? `♪ 试听 ${it.noteName}`
          : it.freeClaimable
            ? '🎁 达标免费领!'
            : `🔒 ${it.unlockHint}`;
        ctx.fillText(fitCanvasText(ctx, stLbl, cw - 14), cx + 9, cy + ch * 0.72);
        app._addBtn(cx, cy, cw, ch, () => {
          if (it.owned) app.engine.playPavilionChime(it.id);
          else app.engine.unlockPavilionItem(it.id);
        });
      });
    }
  } else if (app._albumTab === 'timbres') {
    const curT = snap.timbreOverride || 'auto';
    const step = Math.min(46, Math.floor(bodyH / TIMBRE_CATALOG.length));
    const rh = Math.max(32, step - 6);
    TIMBRE_CATALOG.forEach((tb, idx) => {
      const sy = bodyTop + idx * step;
      const unlocked = app.engine.isTimbreUnlocked(tb.id);
      const active = curT === tb.id;
      ctx.fillStyle = active ? pal.activeBg : pal.surface;
      rrect(ctx, mx + 16, sy, mw - 32, rh, 10);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = pal.activeBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = active ? pal.accent : pal.text;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fitCanvasText(ctx, `${tb.icon} ${tb.name}`, mw - 120), mx + 26, sy + rh * 0.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = unlocked ? pal.accent : pal.warnFg;
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(active ? '使用中' : unlocked ? '装备' : `🔒 ♪${tb.coins}`, mx + mw - 26, sy + rh * 0.5);
      app._addBtn(mx + 16, sy, mw - 32, rh, () => {
        if (!unlocked) app.engine.unlockTimbre(tb.id);
        else app.engine.selectTimbre(tb.id);
      });
    });
  } else if (app._albumTab === 'looks') {
    const subW = (mw - 38) * 0.5;
    [
      { id: 'themes', lbl: `🎨 画纸主题 (${THEME_ORDER.length})` },
      { id: 'skins', lbl: `✦ 箭头皮肤 (${ARROW_SKIN_CATALOG.length})` },
    ].forEach((st, i) => {
      const sx = mx + 16 + i * (subW + 6);
      const on = app._looksSubTab === st.id;
      ctx.fillStyle = on ? pal.activeBg : pal.surface;
      rrect(ctx, sx, bodyTop, subW, 25, 8);
      ctx.fill();
      ctx.fillStyle = on ? pal.accent : pal.muted;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(st.lbl, sx + subW * 0.5, bodyTop + 12.5);
      app._addBtn(sx, bodyTop, subW, 25, () => {
        app._looksSubTab = st.id;
      });
    });

    const subTop = bodyTop + 32;
    const subAvail = Math.max(160, bodyBottom - subTop);

    if (app._looksSubTab === 'themes') {
      const cw = (mw - 42) * 0.5;
      const rows = Math.ceil(THEME_ORDER.length / 2);
      const step = Math.min(60, Math.floor(subAvail / rows));
      const ch = Math.max(36, step - 5);
      THEME_ORDER.forEach((tid, idx) => {
        const t = THEMES[tid];
        if (!t) return;
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const cx = mx + 16 + col * (cw + 10);
        const cy = subTop + row * step;
        const unlocked = app.engine.isThemeUnlocked(tid);
        const active = snap.themeId === tid;
        const cost = THEME_UNLOCK_COSTS[tid] || 0;
        const ms = THEME_MILESTONE_LEVELS[tid];

        ctx.fillStyle = active ? pal.activeBg : pal.surface;
        rrect(ctx, cx, cy, cw, ch, 11);
        ctx.fill();
        if (active) {
          ctx.strokeStyle = pal.activeBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(cx + 21, cy + ch * 0.5, 10, 0, Math.PI * 2);
        ctx.fillStyle = t.bg;
        ctx.fill();
        ctx.strokeStyle = pal.divider;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx + 21, cy + ch * 0.5, 4, 0, Math.PI * 2);
        ctx.fillStyle = t.blue;
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = active ? pal.accent : pal.text;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(fitCanvasText(ctx, t.name, cw - 42), cx + 38, cy + ch * 0.34);
        ctx.fillStyle = unlocked ? pal.accent : pal.warnFg;
        ctx.font = '10px sans-serif';
        const specialLock =
          tid === 'celadon'
            ? `雅律/雅阁80 或 ♪${cost}`
            : tid === 'crimson_gold'
              ? `王者/雅阁160 或 ♪${cost}`
              : ms
                ? `♪${cost} 或 ${ms}关`
                : `🔒 ♪${cost}`;
        const statusTxt = active ? '✓ 使用中' : unlocked ? '点击切换' : specialLock;
        ctx.fillText(fitCanvasText(ctx, statusTxt, cw - 42), cx + 38, cy + ch * 0.7);

        app._addBtn(cx, cy, cw, ch, () => {
          if (!unlocked) app.engine.unlockTheme(tid);
          else app.engine.setTheme(tid);
        });
      });
    } else {
      const curSkin = snap.arrowSkin || 'classic';
      const step = Math.min(54, Math.floor(subAvail / ARROW_SKIN_CATALOG.length));
      const rh = Math.max(38, step - 6);
      ARROW_SKIN_CATALOG.forEach((sk, idx) => {
        const sy = subTop + idx * step;
        const unlocked = app.engine.isSkinUnlocked(sk.id);
        const active = curSkin === sk.id;
        ctx.fillStyle = active ? pal.activeBg : pal.surface;
        rrect(ctx, mx + 16, sy, mw - 32, rh, 10);
        ctx.fill();
        ctx.textAlign = 'left';
        ctx.fillStyle = active ? pal.accent : pal.text;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${sk.icon} ${sk.name}`, mx + 24, sy + rh * 0.34);
        ctx.fillStyle = pal.muted;
        ctx.font = '10px sans-serif';
        ctx.fillText(fitCanvasText(ctx, sk.desc, mw - 122), mx + 24, sy + rh * 0.72);
        ctx.textAlign = 'right';
        ctx.fillStyle = unlocked ? pal.accent : pal.warnFg;
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(active ? '使用中' : unlocked ? '装备' : `🔒 ♪${sk.coins}`, mx + mw - 24, sy + rh * 0.5);
        app._addBtn(mx + 16, sy, mw - 32, rh, () => {
          if (!unlocked) app.engine.unlockSkin(sk.id);
          else app.engine.selectSkin(sk.id);
        });
      });
    }
  } else {
    // 唱片馆补回「自动随关切曲 (auto)」置顶选项！
    const isAuto = snap.songMode === 'auto';
    const autoH = 34;
    ctx.fillStyle = isAuto ? pal.activeBg : pal.surface;
    rrect(ctx, mx + 16, bodyTop, mw - 32, autoH, 10);
    ctx.fill();
    if (isAuto) {
      ctx.strokeStyle = pal.activeBorder;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = isAuto ? pal.accent : pal.text;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `🔀 自动随关切曲（当前：${snap.songShortName}）`, mw - 104),
      mx + 24,
      bodyTop + autoH * 0.5
    );
    ctx.textAlign = 'right';
    ctx.fillStyle = isAuto ? pal.accent : pal.muted;
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(isAuto ? '✓ 已启用' : '启用', mx + mw - 24, bodyTop + autoH * 0.5);
    app._addBtn(mx + 16, bodyTop, mw - 32, autoH, () => {
      app.engine.selectSong('auto');
    });

    const list = app._albumTab === 'songs1' ? SONGS.slice(0, 6) : SONGS.slice(6, 12);
    const listTop = bodyTop + autoH + 7;
    const step = Math.min(44, Math.floor((bodyBottom - listTop) / 6));
    const rh = Math.max(30, step - 5);
    list.forEach((song, idx) => {
      const sy = listTop + idx * step;
      const unlocked = app.engine.isSongUnlocked(song.id);
      const active = !isAuto && snap.songId === song.id;
      const rule = SONG_UNLOCK_RULES[song.id] || { stars: 0, coins: 60 };
      ctx.fillStyle = active ? pal.activeBg : pal.surface;
      rrect(ctx, mx + 16, sy, mw - 32, rh, 10);
      ctx.fill();
      if (active) {
        ctx.strokeStyle = pal.activeBorder;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.fillStyle = active ? pal.accent : pal.text;
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(fitCanvasText(ctx, `${unlocked ? '💿' : '🔒'} ${song.name}`, mw - 126), mx + 24, sy + rh * 0.5);
      ctx.textAlign = 'right';
      ctx.fillStyle = unlocked ? pal.accent : pal.warnFg;
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(
        active ? '演奏中' : unlocked ? '选用' : `★${rule.stars}/♪${rule.coins}`,
        mx + mw - 24,
        sy + rh * 0.5
      );
      app._addBtn(mx + 16, sy, mw - 32, rh, () => {
        if (!unlocked) {
          const res = app.engine.unlockSong(song.id);
          if (!res.ok) return;
        }
        if (app.engine.selectSong(song.id)) {
          app.audio.playSongPreview(song);
        }
      });
    });
  }

  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 20, my + mh - 44, mw - 40, 34, 11);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('完成返回', W * 0.5, my + mh - 27);
  app._addBtn(mx + 20, my + mh - 44, mw - 40, 34, () => app._closeModal());
}

/** 7. 微信好友三榜弹窗（闯关总榜 / 今日同题 / 试炼塔周榜，支持完整列表滚动与隐私/权限精准引导） */
function renderRankModal(app, ctx, W, mx, my, mw, mh, pal) {
  const { rrect, fitCanvasText } = app.gfx;
  const api = app.api;
  const rd = app.modal.data || {};
  const selfInfo = rd.self || app._getSelfRankPayload();
  const authState = rd.authState || (app._rankAuth && app._rankAuth.status) || 'checking';

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const rankHeading = app._rankScope === 'group' ? '👥 本群清音排行' : '🏆 微信好友清音榜';
  ctx.fillText(fitCanvasText(ctx, rankHeading, mw - 148), mx + 14, my + 22);

  // 顶部右侧：本人战绩胶囊 + 刷新按钮
  const refreshSize = 25;
  const refreshX = mx + mw - 14 - refreshSize;
  const badgeW = 94;
  const badgeX = refreshX - 6 - badgeW;

  ctx.fillStyle = pal.activeBg;
  rrect(ctx, badgeX, my + 10, badgeW, 25, 12);
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  const badgeTxt =
    app._rankTab === 'daily'
      ? selfInfo.dailyMoves > 0
        ? `我: ${selfInfo.dailyMoves}步`
        : '今日未挑战'
      : app._rankTab === 'tower'
        ? selfInfo.towerFloor > 0
          ? `我: 第${selfInfo.towerFloor}层`
          : '本周未登塔'
        : app._rankTab === 'season'
          ? selfInfo.seasonMatches > 0 || selfInfo.seasonStars > 0
            ? `${selfInfo.seasonBadge || ''}${selfInfo.seasonShortLabel || '初弦'}`
            : '本季未定级'
          : app._rankTab === 'rush'
            ? selfInfo.bestRush > 0
              ? `我: ${selfInfo.bestRush}关`
              : '未冲刺'
            : `我: ${selfInfo.cleared}关 · ★${selfInfo.stars}`;
  ctx.fillText(fitCanvasText(ctx, badgeTxt, badgeW - 10), badgeX + badgeW * 0.5, my + 22.5);

  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, refreshX, my + 10, refreshSize, 25, 12);
  ctx.fill();
  ctx.fillStyle = pal.subText;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('↻', refreshX + refreshSize * 0.5, my + 22.5);
  app._addBtn(refreshX, my + 10, refreshSize, 25, () => app._refreshFriendRank());

  const rTabs = [
    { id: 'season', lbl: '👑赛季' },
    { id: 'campaign', lbl: '🏆闯关' },
    { id: 'daily', lbl: '📅今日' },
    { id: 'tower', lbl: '🗼试炼' },
    { id: 'rush', lbl: '⚡冲刺' },
  ];
  const tabGap = 4;
  const rtw = (mw - 28 - tabGap * (rTabs.length - 1)) / rTabs.length;
  rTabs.forEach((rt, idx) => {
    const tx = mx + 14 + idx * (rtw + tabGap);
    const on = app._rankTab === rt.id;
    ctx.fillStyle = on ? (rt.id === 'season' ? '#D97706' : pal.primaryBg) : pal.surfaceAlt;
    rrect(ctx, tx, my + 42, rtw, 27, 9);
    ctx.fill();
    ctx.fillStyle = on ? '#FFFFFF' : pal.subText;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fitCanvasText(ctx, rt.lbl, rtw - 4), tx + rtw * 0.5, my + 55.5);
    app._addBtn(tx, my + 42, rtw, 27, () => {
      if (app._rankTab !== rt.id) {
        app._rankTab = rt.id;
        app._postShowFriendRank({ forceFetch: false });
      }
    });
  });

  // 好友榜 / 本群排行切换条（支持 withShareTicket 微信群内同榜 PK）
  const scopeY = my + 74;
  const scopeH = 23;
  const scopeGap = 6;
  const scopeW = (mw - 28 - scopeGap) * 0.5;
  const hasGroupTicket = Boolean(app._activeShareTicket);
  const scopes = [
    { id: 'friend', lbl: '👫 全部好友' },
    { id: 'group', lbl: hasGroupTicket ? '👥 本群排行 ●' : '👥 本群排行' },
  ];
  scopes.forEach((sc, idx) => {
    const sx = mx + 14 + idx * (scopeW + scopeGap);
    const on = app._rankScope === sc.id;
    ctx.fillStyle = on ? pal.activeBg : pal.surface;
    rrect(ctx, sx, scopeY, scopeW, scopeH, 8);
    ctx.fill();
    if (on) {
      ctx.strokeStyle = pal.activeBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = on ? pal.accent : sc.id === 'group' && !hasGroupTicket ? pal.muted : pal.subText;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(sc.lbl, sx + scopeW * 0.5, scopeY + scopeH * 0.5);
    app._addBtn(sx, scopeY, scopeW, scopeH, () => app._switchRankScope(sc.id));
  });

  const boardX = mx + 10;
  const boardY = scopeY + scopeH + 5;
  const boardW = mw - 20;
  const boardH = Math.max(120, my + mh - 52 - boardY);
  app._rankBoardRect = { x: boardX, y: boardY, w: boardW, h: boardH };

  let drewShared = false;
  const shared =
    app._odc && app._odc.canvas
      ? app._odc.canvas
      : api && typeof api.getOpenDataContext === 'function'
        ? api.getOpenDataContext()?.canvas
        : null;
  if (shared && shared.width > 0 && shared.height > 0) {
    try {
      ctx.drawImage(shared, boardX, boardY, boardW, boardH);
      drewShared = true;
    } catch {}
  }
  if (!drewShared) {
    ctx.fillStyle = pal.surface;
    rrect(ctx, boardX + 6, boardY + 10, boardW - 12, boardH - 20, 14);
    ctx.fill();
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center';
    const fallbackMain =
      app._rankTab === 'daily'
        ? selfInfo.dailyMoves > 0
          ? `我今日成绩：${selfInfo.dailyMoves} 步 · ${selfInfo.dailyTime}秒`
          : '今日每日挑战尚未通关'
        : app._rankTab === 'tower'
          ? selfInfo.towerFloor > 0
            ? `我本周试炼塔：第 ${selfInfo.towerFloor} 层 · 积分 ${selfInfo.towerScore}`
            : '本周清音试炼塔尚未登塔'
          : app._rankTab === 'season'
            ? selfInfo.seasonMatches > 0 || selfInfo.seasonStars > 0
              ? `我本季段位：${selfInfo.seasonBadge || ''} ${selfInfo.seasonRankLabel || '初弦'}`
              : '本季赛季排位尚未定级'
            : app._rankTab === 'rush'
              ? selfInfo.bestRush > 0
                ? `我冲刺纪录：连闯 ${selfInfo.bestRush} 关 · 最高分 ${selfInfo.bestRushScore || 0}`
                : '60 秒极限冲刺尚未挑战'
              : `我的战绩：已通 ${selfInfo.cleared} 关 · 累计 ★ ${selfInfo.stars}`;
    ctx.fillText(fitCanvasText(ctx, fallbackMain, boardW - 28), W * 0.5, boardY + boardH * 0.42);
    ctx.fillStyle = pal.muted;
    ctx.font = '12px sans-serif';
    ctx.fillText('转发邀请微信好友一起闯关同榜 PK！', W * 0.5, boardY + boardH * 0.58);
  }

  let midBtn;
  if (authState === 'need_privacy') {
    midBtn = {
      lbl: '🔑 同意隐私',
      bg: pal.activeBg,
      fg: pal.accent,
      fn: () => app._onRankAuthTap(),
    };
  } else if (authState === 'need_scope') {
    midBtn = {
      lbl: '🔑 授权查看',
      bg: pal.activeBg,
      fg: pal.accent,
      fn: () => app._onRankAuthTap(),
    };
  } else if (authState === 'scope_denied') {
    midBtn = {
      lbl: '⚙ 去设置',
      bg: pal.activeBg,
      fg: pal.accent,
      fn: () => app._onRankAuthTap(),
    };
  } else if (authState === 'privacy_undeclared') {
    midBtn = {
      lbl: '📄 隐私指引',
      bg: pal.activeBg,
      fg: pal.accent,
      fn: () => app._onRankAuthTap(),
    };
  } else {
    midBtn = {
      lbl: '📤 邀请',
      bg: pal.activeBg,
      fg: pal.accent,
      fn: () => api && api.shareAppMessage && api.shareAppMessage(app._buildDynamicSharePayload(null)),
    };
  }

  const btnY = my + mh - 46;
  const gap = 8;
  const rankBtns = [
    {
      lbl: app.social.rankSubscribed ? '✓ 提醒开' : '🔔 提醒',
      bg: app.social.rankSubscribed ? pal.okBg : pal.warnBg,
      fg: app.social.rankSubscribed ? pal.okFg : pal.warnFg,
      fn: () => app._onRankRemindTap(),
    },
    midBtn,
    {
      lbl: '关闭',
      bg: pal.primaryBg,
      fg: pal.primaryFg,
      fn: () => app._closeFriendRank(),
    },
  ];
  const rbW = (mw - 28 - gap * (rankBtns.length - 1)) / rankBtns.length;
  rankBtns.forEach((rb, i) => {
    const bx = mx + 14 + i * (rbW + gap);
    ctx.fillStyle = rb.bg;
    rrect(ctx, bx, btnY, rbW, 34, 11);
    ctx.fill();
    ctx.fillStyle = rb.fg;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fitCanvasText(ctx, rb.lbl, rbW - 8), bx + rbW * 0.5, btnY + 17);
    app._addBtn(bx, btnY, rbW, 34, rb.fn);
  });
}

/** 8. 偏好设置弹窗 */
function renderSettingsModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText } = app.gfx;
  const st = snap.settings || {};
  const compact = mh < 420;

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('⚙ 偏好设置', mx + 18, my + 24);

  const volPct = Math.round((st.volume ?? 0.9) * 100);
  const volY = my + 48;
  const volH = compact ? 44 : 50;
  ctx.fillStyle = pal.surface;
  rrect(ctx, mx + 16, volY, mw - 32, volH, 11);
  ctx.fill();
  ctx.fillStyle = pal.text;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`🔊 乐音音量 (${volPct}%)`, mx + 24, volY + volH * 0.5);
  [0, 50, 90].forEach((v, idx) => {
    const bx = mx + mw - 142 + idx * 41;
    const on = Math.abs(volPct - v) <= 15;
    ctx.fillStyle = on ? pal.primaryBg : pal.surfaceAlt;
    rrect(ctx, bx, volY + (volH - 26) * 0.5, 36, 26, 8);
    ctx.fill();
    ctx.fillStyle = on ? '#FFFFFF' : pal.subText;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(v === 0 ? '静' : `${v}%`, bx + 18, volY + volH * 0.5);
    app._addBtn(bx, volY + (volH - 26) * 0.5, 36, 26, () => app.engine.setVolume(v / 100));
  });

  const toggles = [
    {
      title: '🌊 调性环境铺底音',
      sub: '按当前曲目调性铺一层轻柔环境音（禅模式更舒缓）',
      on: st.ambientEnabled !== false,
      fn: () => app.engine.setAmbientEnabled(st.ambientEnabled === false),
    },
    {
      title: '✋ 方向拨弦手势',
      sub: '顺着箭头指向滑屏即可拨弦连扫飞出',
      on: st.strumEnabled !== false,
      fn: () => app.engine.setStrumEnabled(st.strumEnabled === false),
    },
    {
      title: '📳 触感震动反馈',
      sub: '放飞、解锁与撞击时给予轻震反馈',
      on: st.hapticEnabled !== false,
      fn: () => app.engine.setHapticEnabled(st.hapticEnabled === false),
    },
    {
      title: '👁 色弱友好纹理',
      sub: '为机关叠加独特几何边框与线型纹理',
      on: Boolean(st.colorblindMode),
      fn: () => app.engine.setColorblindMode(!st.colorblindMode),
    },
    {
      title: '🌙 减少动效',
      sub: '关闭屏幕震动、减少彩纸，晕动敏感更舒适',
      on: Boolean(st.reduceMotion),
      fn: () => app.engine.setReduceMotion(!st.reduceMotion),
    },
    {
      title: '🔓 解锁全部模式入口',
      sub: '跳过新手渐进解锁，立即开放全部玩法',
      on: Boolean(st.unlockAllModes),
      fn: () => app.engine.setUnlockAllModes(!st.unlockAllModes),
    },
  ];

  const togTop = volY + volH + 7;
  const togAvail = Math.max(170, my + mh - 96 - togTop);
  const togStep = Math.min(54, Math.floor(togAvail / toggles.length));
  const togH = Math.max(38, togStep - 6);

  toggles.forEach((tg, i) => {
    const ty = togTop + i * togStep;
    ctx.fillStyle = pal.surface;
    rrect(ctx, mx + 16, ty, mw - 32, togH, 11);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText(tg.title, mx + 24, ty + togH * 0.35);
    ctx.fillStyle = pal.muted;
    ctx.font = '10px sans-serif';
    ctx.fillText(fitCanvasText(ctx, tg.sub, mw - 110), mx + 24, ty + togH * 0.72);

    const swX = mx + mw - 66;
    const swY = ty + (togH - 22) * 0.5;
    ctx.fillStyle = tg.on ? pal.primaryBg : pal.divider;
    rrect(ctx, swX, swY, 42, 22, 11);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(tg.on ? swX + 31 : swX + 11, swY + 11, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFFFFF';
    ctx.fill();
    app._addBtn(mx + 16, ty, mw - 32, togH, tg.fn);
  });

  const lookY = my + mh - 88;
  ctx.fillStyle = pal.activeBg;
  rrect(ctx, mx + 16, lookY, mw - 32, 34, 10);
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`🎨 画纸主题与箭头皮肤（当前：${snap.themeName}） ›`, W * 0.5, lookY + 17);
  app._addBtn(mx + 16, lookY, mw - 32, 34, () => {
    app._looksSubTab = 'themes';
    app._openAlbumModal('looks');
  });

  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 20, my + mh - 44, mw - 40, 34, 11);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('保存并返回', W * 0.5, my + mh - 27);
  app._addBtn(mx + 20, my + mh - 44, mw - 40, 34, () => app._closeModal());
}

/** 9. 首次机关说明弹窗 */
function renderMechanicIntroModal(app, ctx, W, mx, my, mw, mh, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const card = app.modal.data || {};
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '32px sans-serif';
  ctx.fillText(cleanCanvasText(card.icon || '🧩'), W * 0.5, my + 38);

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(fitCanvasText(ctx, card.title || '新机关说明', mw - 32), W * 0.5, my + 76);

  const sumLines = wrapCanvasLines(ctx, cleanCanvasText, card.summary, mw - 44, '12px sans-serif', 4);
  ctx.fillStyle = pal.subText;
  sumLines.forEach((ln, i) => {
    ctx.fillText(ln, W * 0.5, my + 110 + i * 19);
  });

  if (card.tip) {
    const tipY = Math.min(my + 190, my + mh - 102);
    ctx.fillStyle = pal.activeBg;
    rrect(ctx, mx + 18, tipY, mw - 36, 38, 10);
    ctx.fill();
    ctx.fillStyle = pal.accent;
    const tipLines = wrapCanvasLines(ctx, cleanCanvasText, `💡 ${card.tip}`, mw - 52, '11px sans-serif', 2);
    tipLines.forEach((ln, i) => {
      ctx.fillText(ln, W * 0.5, tipY + (tipLines.length === 1 ? 19 : 12 + i * 14));
    });
  }

  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 22, my + mh - 50, mw - 44, 36, 11);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('知道了，开始挑战！', W * 0.5, my + mh - 32);
  app._addBtn(mx + 22, my + mh - 50, mw - 44, 36, () => app._closeModal());
}

/** 🗺 选关弹窗「主线」页签：按轮翻页回放闯关之路（2×6 卡片，关主金边 / 插曲青边） */
function renderJourneyRoundPanel(app, ctx, W, mx, my, mw, mh, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const round = app.engine.getJourneyRound(app._levelsJourneyBlock);
  app._levelsJourneyBlock = round.block;

  // 轮次导航条
  const navY = my + 103;
  ctx.fillStyle = pal.activeBg;
  rrect(ctx, mx + 16, navY, mw - 32, 30, 9);
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const navTitle = `第 ${round.block + 1} 轮${round.block === round.maxBlock ? '·进行中' : ''} · ${round.doneCount}/12 · ★${round.stars}/${round.maxStars}`;
  ctx.fillText(fitCanvasText(ctx, navTitle, mw - 116), W * 0.5, navY + 15);
  const canPrev = round.block > 0;
  const canNext = round.block < round.maxBlock;
  [
    { x: mx + 20, on: canPrev, t: '‹', fn: () => (app._levelsJourneyBlock = round.block - 1) },
    { x: mx + mw - 52, on: canNext, t: '›', fn: () => (app._levelsJourneyBlock = round.block + 1) },
  ].forEach((b) => {
    ctx.fillStyle = b.on ? pal.primaryBg : pal.divider;
    rrect(ctx, b.x, navY + 4, 32, 22, 6);
    ctx.fill();
    ctx.fillStyle = b.on ? '#FFFFFF' : pal.muted;
    ctx.fillText(b.t, b.x + 16, navY + 15);
    if (b.on) app._addBtn(b.x, navY + 4, 32, 22, b.fn);
  });

  // 2×6 关卡卡片
  const gridTop = navY + 38;
  const gridAvailH = Math.max(200, my + mh - 18 - gridTop);
  const cellStep = Math.min(46, Math.floor(gridAvailH / 6));
  const cellH = Math.max(30, cellStep - 5);
  const cw = (mw - 42) * 0.5;
  const curStep = app.engine.state && app.engine.state.journey ? app.engine.state.journey.stepIdx : -1;
  round.nodes.forEach((n, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = mx + 16 + col * (cw + 10);
    const cy = gridTop + row * cellStep;
    const locked = !n.playable;
    const special = n.kind === 'interlude';
    ctx.fillStyle = n.stepIdx === curStep ? pal.activeBg : locked ? pal.surfaceAlt : pal.surface;
    rrect(ctx, cx, cy, cw, cellH, 9);
    ctx.fill();
    if (n.isBoss || special || n.stepIdx === curStep) {
      ctx.strokeStyle = n.stepIdx === curStep ? pal.activeBorder : n.isBoss ? '#F59E0B' : '#14B8A6';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = locked ? pal.muted : pal.text;
    ctx.font = 'bold 11px sans-serif';
    const head = n.isBoss ? '👑' : special ? cleanCanvasText(n.icon) : '';
    ctx.fillText(
      fitCanvasText(ctx, `${locked ? '🔒' : head}第${n.num}关 · ${n.isBoss ? '关主战' : special ? n.label.split(' · ')[1] || n.label : n.name}`, cw - (n.par ? 24 : 12)),
      cx + 8,
      cy + cellH * 0.34
    );
    ctx.fillStyle = locked ? pal.muted : '#F59E0B';
    ctx.font = '10px sans-serif';
    ctx.fillText(
      locked ? '先通关上一关' : n.status === 'current' ? '▶ 下一关' : '★'.repeat(n.stars) + '☆'.repeat(3 - n.stars),
      cx + 8,
      cy + cellH * 0.72
    );
    if (n.par && !locked) {
      ctx.textAlign = 'right';
      ctx.font = '11px sans-serif';
      ctx.fillText('👑', cx + cw - 5, cy + cellH * 0.34);
    }
    app._addBtn(cx, cy, cw, cellH, () => {
      if (locked) {
        app._showToast('🔒 先通关闯关之路的上一关');
        return;
      }
      app.modal = null;
      app._enterPlayMode('journey', n.stepIdx);
    });
  });
}

/** 👥 群接龙：交棒 / 破阵 / 心碎 / 只读回放 结算弹窗 */
export function describeRelayModal(p = {}) {
  const t = p.type;
  if (t === 'turn_end') {
    return {
      icon: '👥',
      title: `第 ${p.turns} 棒交棒成功！`,
      sub: '把卡片发到群里，下一位群友点开就能接着拆。全群共享红心，一起把蓝箭救出来！',
      tip: '🎁 破阵后，接过棒的群友点开最终捷报卡片都能领 +15♪',
      canShare: true,
      shareLabel: '📤 发到群里接龙',
    };
  }
  if (t === 'done') {
    return {
      icon: '🎉',
      title: '接龙破阵成功！',
      sub: p.coins > 0 ? `第 ${p.turns} 棒由你救出蓝箭 · +${p.coins}♪` : `第 ${p.turns} 棒由你救出蓝箭！`,
      tip: '📤 把捷报发回群里：接过棒的群友点开即可领参与奖',
      canShare: true,
      shareLabel: '📤 把捷报发回群里',
    };
  }
  if (t === 'failed') {
    return {
      icon: '💔',
      title: '共享红心耗尽 · 接龙失败',
      sub: `在第 ${p.turns} 棒心碎了…告诉群友结果，或者马上重开一条新龙！`,
      tip: '',
      canShare: true,
      shareLabel: '📤 告诉群友接龙结果',
    };
  }
  if (p.reason === 'corrupt') {
    return { icon: '⚠', title: '接龙卡片已损坏', sub: '请让群友重新转发，或者发起一条新接龙。', tip: '', canShare: false };
  }
  if (p.status === 'done') {
    return {
      icon: '🎉',
      title: `这条龙 ${p.turns} 棒已破阵！`,
      sub: p.coins > 0 ? `你也接过棒，领取参与奖 +${p.coins}♪！` : '棋盘上就是全群接力的最终局面，想玩就发起一条新接龙吧。',
      tip: '',
      canShare: false,
    };
  }
  if (p.status === 'failed') {
    return { icon: '💔', title: '这条龙已心碎', sub: '共享红心已经用完啦，发起一条新接龙重新挑战吧！', tip: '', canShare: false };
  }
  if (p.reason === 'wait_others') {
    return {
      icon: '⏳',
      title: '等待群友接棒中',
      sub: `你刚接过第 ${p.turns} 棒，需要其他群友接过之后才能再接，可以再发一次催催大家！`,
      tip: '',
      canShare: true,
      shareLabel: '📤 再发一次催接龙',
    };
  }
  if (p.reason === 'stale') {
    return { icon: '🕰', title: '这是一条旧的接龙卡片', sub: '你已经接过后面的棒啦，请点开群里最新的接龙卡片继续。', tip: '', canShare: false };
  }
  if (p.reason === 'max_turns') {
    return { icon: '🙌', title: '你已接满 3 棒', sub: '把机会留给群友吧！破阵后点开最终卡片即可领参与奖。', tip: '', canShare: false };
  }
  return { icon: '👥', title: '群接龙', sub: '当前只能查看这条龙的进度。', tip: '', canShare: false };
}

function renderRelayModal(app, ctx, W, mx, my, mw, mh, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const p = app.modal.data || {};
  const info = describeRelayModal(p);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '30px sans-serif';
  ctx.fillText(cleanCanvasText(info.icon), W * 0.5, my + 34);

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(fitCanvasText(ctx, info.title, mw - 32), W * 0.5, my + 68);

  const subLines = wrapCanvasLines(ctx, cleanCanvasText, info.sub, mw - 44, '12px sans-serif', 3);
  ctx.fillStyle = pal.subText;
  subLines.forEach((ln, i) => ctx.fillText(ln, W * 0.5, my + 96 + i * 18));

  // 进度胶囊
  const chips = [];
  if (p.reason !== 'corrupt') {
    chips.push(`已传 ${p.turns || 0} 棒`, `全龙 ${p.totalMoves || 0} 步`);
    if (p.status === 'active') chips.push(`共享❤${p.lives}`);
  }
  let chipY = my + 96 + subLines.length * 18 + 10;
  if (chips.length > 0) {
    ctx.font = 'bold 11px sans-serif';
    const widths = chips.map((c) => ctx.measureText(c).width + 18);
    const total = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 6;
    let cx = W * 0.5 - total * 0.5;
    chips.forEach((c, i) => {
      ctx.fillStyle = pal.surfaceAlt;
      rrect(ctx, cx, chipY, widths[i], 22, 11);
      ctx.fill();
      ctx.fillStyle = pal.text;
      ctx.fillText(c, cx + widths[i] * 0.5, chipY + 11);
      cx += widths[i] + 6;
    });
    chipY += 30;
  }
  if (info.tip) {
    ctx.fillStyle = pal.okBg;
    rrect(ctx, mx + 18, chipY, mw - 36, 30, 10);
    ctx.fill();
    ctx.fillStyle = pal.okFg;
    ctx.font = '11px sans-serif';
    ctx.fillText(fitCanvasText(ctx, info.tip, mw - 50), W * 0.5, chipY + 15);
  }

  // 底部按钮：主分享 + 发起新接龙 / 回主线
  const btnH = 36;
  const rowY = my + mh - 14 - btnH;
  const primaryY = rowY - 8 - btnH;
  if (info.canShare) {
    ctx.fillStyle = '#059669';
    rrect(ctx, mx + 22, primaryY, mw - 44, btnH, 11);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(fitCanvasText(ctx, info.shareLabel || '📤 发到群里', mw - 60), W * 0.5, primaryY + btnH * 0.5);
    app._addBtn(mx + 22, primaryY, mw - 44, btnH, () => app._shareRelay(p));
  }
  const halfW = (mw - 44 - 8) * 0.5;
  const secondary = [
    { lbl: '🔁 新接龙', fn: () => app._enterRelay(() => app.engine.startRelay({ force: true })) },
    {
      lbl: p.newcomer ? '▶ 开始第1关' : '回主线',
      fn: () => {
        app.modal = null;
        app._enterPlayMode('journey', app.engine.getJourneyCleared());
      },
    },
  ];
  secondary.forEach((b, i) => {
    const bx = mx + 22 + i * (halfW + 8);
    ctx.fillStyle = pal.surfaceAlt;
    rrect(ctx, bx, rowY, halfW, btnH, 11);
    ctx.fill();
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(b.lbl, bx + halfW * 0.5, rowY + btnH * 0.5);
    app._addBtn(bx, rowY, halfW, btnH, b.fn);
  });
}

/** 10. 首日/日常「明日清音预告」弹窗（每日最多主动展示 1 次，附带下一首新曲试听入口） */
function renderTomorrowPreviewModal(app, ctx, W, mx, my, mw, mh, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const p = app.modal.data || {};
  const nextSong = p.nextSong || null;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '32px sans-serif';
  ctx.fillText('🌙', W * 0.5, my + 36);

  ctx.fillStyle = pal.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('明日清音预告', W * 0.5, my + 72);

  // 明日签到预告卡片
  const c1Y = my + 96;
  ctx.fillStyle = pal.warnBg;
  rrect(ctx, mx + 18, c1Y, mw - 36, 48, 12);
  ctx.fill();
  ctx.strokeStyle = pal.warnBorder;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = pal.warnFg;
  ctx.font = 'bold 12px sans-serif';
  const checkinHeadline = p.canCheckinToday
    ? `🎁 今日签到 +${p.todayCheckinReward}♪ 未领 · 明日再领 +${p.tomorrowCheckinReward}♪`
    : `🎁 明天第 ${p.tomorrowCheckinDay} 天签到可领 +${p.tomorrowCheckinReward}♪ 音符币`;
  ctx.fillText(fitCanvasText(ctx, checkinHeadline, mw - 52), W * 0.5, c1Y + 17);
  ctx.fillStyle = pal.subText;
  ctx.font = '10px sans-serif';
  ctx.fillText(`距明日全球每日同题刷新还有 ${getUtc8CountdownText(Date.now(), false)}`, W * 0.5, c1Y + 36);

  // 下一首曲目抢先试听卡
  const c2Y = c1Y + 56;
  ctx.fillStyle = pal.activeBg;
  rrect(ctx, mx + 18, c2Y, mw - 36, 56, 12);
  ctx.fill();
  ctx.strokeStyle = pal.activeBorder;
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.font = 'bold 12px sans-serif';
  const songTitle = nextSong ? `💿 下一首新曲：《${cleanCanvasText(nextSong.name)}》` : '💿 12 首经典名曲静候演奏';
  ctx.fillText(fitCanvasText(ctx, songTitle, mw - 52), W * 0.5, c2Y + 19);
  ctx.fillStyle = pal.subText;
  ctx.font = '10px sans-serif';
  const songSub =
    nextSong && p.starsNeeded > 0
      ? `再攒 ${p.starsNeeded} ★ 即可解锁 · 点击下方提前试听 🎧`
      : '点下方立即免费试听完整主题旋律 🎧';
  ctx.fillText(fitCanvasText(ctx, songSub, mw - 52), W * 0.5, c2Y + 39);

  // 底部按钮：抢先试听 | 明天见
  const btnY = my + mh - 50;
  if (nextSong) {
    const half = (mw - 46) * 0.5;
    ctx.fillStyle = pal.primaryBg;
    rrect(ctx, mx + 18, btnY, half, 36, 11);
    ctx.fill();
    ctx.fillStyle = pal.primaryFg;
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('🎧 试听下一首', mx + 18 + half * 0.5, btnY + 18);
    app._addBtn(mx + 18, btnY, half, 36, () => {
      app.audio.playSongPreview(nextSong, { full: true });
      app._showToast(`🎧 正在试听《${nextSong.shortName}》`, 2200);
    });

    ctx.fillStyle = pal.surfaceAlt;
    rrect(ctx, mx + 28 + half, btnY, half, 36, 11);
    ctx.fill();
    ctx.fillStyle = pal.subText;
    ctx.fillText('明天再来 ♪', mx + 28 + half * 1.5, btnY + 18);
    app._addBtn(mx + 28 + half, btnY, half, 36, () => app._closeModal());
  } else {
    ctx.fillStyle = pal.primaryBg;
    rrect(ctx, mx + 22, btnY, mw - 44, 36, 11);
    ctx.fill();
    ctx.fillStyle = pal.primaryFg;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('明天再来 ♪', W * 0.5, btnY + 18);
    app._addBtn(mx + 22, btnY, mw - 44, 36, () => app._closeModal());
  }
}

/** 11. 音符币兑换确认弹窗 */
function renderConfirmBuyModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const d = app.modal.data || {};
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '30px sans-serif';
  ctx.fillText(cleanCanvasText(d.icon || '💡'), W * 0.5, my + 38);
  ctx.fillStyle = pal.text;
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(d.title || '音符币兑换', W * 0.5, my + 74);
  ctx.fillStyle = pal.muted;
  ctx.font = '12px sans-serif';
  ctx.fillText(fitCanvasText(ctx, d.desc || '', mw - 32), W * 0.5, my + 108);
  ctx.fillStyle = pal.warnFg;
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(`当前余额：♪ ${snap.coins} 音符币`, W * 0.5, my + 136);

  const half = (mw - 50) * 0.5;
  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, mx + 20, my + mh - 54, half, 38, 11);
  ctx.fill();
  ctx.fillStyle = pal.subText;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('暂不需要', mx + 20 + half * 0.5, my + mh - 35);
  app._addBtn(mx + 20, my + mh - 54, half, 38, () => app._closeModal());

  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 30 + half, my + mh - 54, half, 38, 11);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.fillText(`♪ ${d.cost} 确认兑换`, mx + 30 + half * 1.5, my + mh - 35);
  app._addBtn(mx + 30 + half, my + mh - 54, half, 38, () => {
    const kind = d.kind;
    app._closeModal();
    if (kind === 'hints') {
      if (app.engine.buyHintsWithCoins(3)) app.engine.triggerHint();
    } else if (kind === 'reverse') {
      if (app.engine.buyReverseWithCoins(1)) app.engine.toggleReverseMode();
    } else if (kind === 'undo') {
      if (app.engine.buyUndoWithCoins(1)) app.engine.undo();
    }
  });
}

/** 12. 👑 清音赛季排位大厅弹窗（7 大段位 + BO3 晋级赛 + 勇者积分 + 5 档赛季赏 + 历史荣誉） */
function renderSeasonHubModal(app, ctx, W, mx, my, mw, mh, snap) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const st = snap.season || app.engine.getSeasonState();
  const rank = st.rank;
  const meta = st.meta;
  const compact = mh < 450;
  const showHistory = Boolean(app.modal.data && app.modal.data.tab === 'history');

  // 顶栏：赛季名 + 剩余天数 + 关闭键
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText(fitCanvasText(ctx, `👑 ${meta.fullName}`, mw - 124), mx + 16, my + 24);

  const dayW = 54;
  const closeX = mx + mw - 40;
  const dayX = closeX - dayW - 6;
  ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
  rrect(ctx, dayX, my + 12, dayW, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`余${st.daysLeft}天`, dayX + dayW * 0.5, my + 24);

  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rrect(ctx, closeX, my + 12, 26, 24, 10);
  ctx.fill();
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('✕', closeX + 13, my + 24);
  app._addBtn(closeX, my + 12, 26, 24, () => app._closeModal());

  // 顶部子页切换：排位大厅 | 荣誉与规则
  const tabY = my + 44;
  const tabW = (mw - 38) * 0.5;
  [
    { id: 'lobby', lbl: '⚔ 赛季排位大厅' },
    { id: 'history', lbl: '📜 荣誉墙与规则' },
  ].forEach((tb, idx) => {
    const tx = mx + 16 + idx * (tabW + 6);
    const active = (tb.id === 'history') === showHistory;
    ctx.fillStyle = active ? 'rgba(251, 191, 36, 0.28)' : 'rgba(255,255,255,0.08)';
    rrect(ctx, tx, tabY, tabW, 26, 9);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.65)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
    ctx.fillStyle = active ? '#FEF08A' : '#CBD5E1';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tb.lbl, tx + tabW * 0.5, tabY + 13);
    app._addBtn(tx, tabY, tabW, 26, () => {
      app.modal.data = { ...(app.modal.data || {}), tab: tb.id };
      app._dirty = true;
    });
  });

  if (showHistory) {
    // 荣誉墙 + 7 大段位阶梯与规则速览
    let cy = tabY + 36;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rrect(ctx, mx + 16, cy, mw - 32, 134, 14);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('7 大国风段位阶梯（每月自动换季软继承）', mx + 26, cy + 18);
    const tierRow = SEASON_TIERS.map((t) => `${t.badge}${t.name}`).join(' › ');
    ctx.fillStyle = '#F8FAFC';
    ctx.font = '10px sans-serif';
    ctx.fillText(fitCanvasText(ctx, tierRow, mw - 52), mx + 26, cy + 40);

    const rules = [
      '• 1v1 限时竞速：抢先对手救出蓝箭即胜 (+1★)；禁用提示，公平对决',
      '• 勇者积分：连胜/满血/最优步数/速胜涨分，满槽自动保星或额外+1★',
      '• 晋级赛：轻音起跨大段位触发 3 局 2 胜晋级赛，初弦/轻音不掉星',
      '• 防弃权：排位开始后强退或认输计负，公平维护排行榜含金量',
    ];
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '10px sans-serif';
    rules.forEach((line, idx) => {
      ctx.fillText(fitCanvasText(ctx, line, mw - 52), mx + 26, cy + 62 + idx * 17);
    });

    cy += 144;
    const histH = Math.max(96, my + mh - 56 - cy);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    rrect(ctx, mx + 16, cy, mw - 32, histH, 14);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('📜 历届赛季荣誉墙', mx + 26, cy + 18);

    const hist = st.history || [];
    if (hist.length === 0) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('当前为您的首个赛季，月末结算后将永久铭刻荣誉！', W * 0.5, cy + histH * 0.56);
    } else {
      const showList = hist.slice(-4).reverse();
      showList.forEach((item, idx) => {
        const ry = cy + 38 + idx * 24;
        if (ry + 16 > cy + histH) return;
        ctx.textAlign = 'left';
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(fitCanvasText(ctx, item.seasonName, 128), mx + 26, ry);
        ctx.textAlign = 'right';
        ctx.fillStyle = '#FDE047';
        ctx.fillText(
          `${item.peakRank.badge} ${item.peakRank.shortLabel} · 胜率${item.winRate}%`,
          mx + mw - 26,
          ry
        );
      });
    }
  } else {
    // 1. 段位徽章主卡
    const heroY = tabY + 34;
    const heroH = compact ? 106 : 118;
    const hg = ctx.createLinearGradient(mx + 16, heroY, mx + mw - 16, heroY + heroH);
    hg.addColorStop(0, 'rgba(245, 158, 11, 0.24)');
    hg.addColorStop(1, 'rgba(185, 28, 28, 0.28)');
    ctx.fillStyle = hg;
    rrect(ctx, mx + 16, heroY, mw - 32, heroH, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.52)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 左侧段位大徽标圆盾
    const cx = mx + 58;
    const cy = heroY + heroH * 0.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 29, 0, Math.PI * 2);
    ctx.fillStyle = rank.color || '#D97706';
    ctx.fill();
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(cleanCanvasText(rank.badge || '🥉'), cx, cy + 2);

    // 右侧段位文字 + 星槽 + 晋级赛状态
    const tx = mx + 98;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(fitCanvasText(ctx, rank.fullLabel, mw - 124), tx, heroY + 26);

    // 星槽可视化
    if (rank.isKing) {
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 12px sans-serif';
      const nextKingTag = rank.isLegendKing ? '传奇之巅' : rank.isGloryKing ? '距传奇 100★' : '距荣耀王者 50★';
      ctx.fillText(`★ 王者 ${rank.kingStars} 颗星 · ${nextKingTag}`, tx, heroY + 52);
    } else {
      const maxS = rank.maxStarsInSub || 3;
      let starStr = '';
      for (let i = 0; i < maxS; i++) starStr += i < rank.starsInSub ? '★ ' : '☆ ';
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText(starStr.trim(), tx, heroY + 52);
      if (rank.noDrop) {
        ctx.fillStyle = '#6EE7B7';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText('🛡 新手保护不掉星', tx + maxS * 18 + 6, heroY + 52);
      }
    }

    // 晋级赛胶囊 或 赛季标语
    if (st.promo) {
      const pTarget = st.promo.targetTier ? `${st.promo.targetTier.badge}${st.promo.targetTier.name}` : '高段位';
      ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
      rrect(ctx, tx, heroY + 68, mw - 122, 26, 10);
      ctx.fill();
      ctx.strokeStyle = '#FCA5A5';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(
        fitCanvasText(ctx, `⚔ 晋级赛(${pTarget})：${st.promo.wins}胜 ${st.promo.losses}负`, mw - 134),
        tx + 8,
        heroY + 81
      );
    } else {
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 10px sans-serif';
      const mut = meta.mutator;
      const mutStr = mut ? `${mut.icon}季词缀·${mut.name}：${mut.desc}` : meta.tagline;
      const streakStr = st.streak >= 2 ? `🔥 ${st.streak}连胜 · ${mut ? `${mut.icon}${mut.name}` : meta.tagline}` : mutStr;
      ctx.fillText(fitCanvasText(ctx, streakStr, mw - 124), tx, heroY + 80);
    }

    // 2. 勇者积分进度条 + 保星卡
    const brY = heroY + heroH + 10;
    const brH = 44;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    rrect(ctx, mx + 16, brY, mw - 32, brH, 12);
    ctx.fill();

    const brPct = Math.min(1, (st.bravery || 0) / Math.max(1, st.braveryCap || 100));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(`🛡 勇者积分 ${st.bravery}/${st.braveryCap}`, mx + 26, brY + 14);
    ctx.textAlign = 'right';
    ctx.fillStyle = st.shieldCards > 0 ? '#6EE7B7' : '#94A3B8';
    ctx.fillText(`🛡 保星卡 ×${st.shieldCards}`, mx + mw - 26, brY + 14);

    const barX = mx + 26;
    const barW = mw - 52;
    const barY = brY + 27;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    rrect(ctx, barX, barY, barW, 8, 4);
    ctx.fill();
    if (brPct > 0) {
      const bg2 = ctx.createLinearGradient(barX, barY, barX + barW, barY);
      bg2.addColorStop(0, '#F59E0B');
      bg2.addColorStop(1, '#34D399');
      ctx.fillStyle = bg2;
      rrect(ctx, barX, barY, Math.max(8, barW * brPct), 8, 4);
      ctx.fill();
    }

    // 3. 赛季 4 格战绩条
    const statY = brY + brH + 8;
    const statH = 44;
    const statItems = [
      { k: '胜率', v: `${st.winRate}%` },
      { k: '胜/场', v: `${st.wins}/${st.matches}` },
      { k: '最高连胜', v: `${st.bestStreak}连` },
      { k: '本季最高', v: `${st.peakRank.badge}${st.peakRank.tierName.slice(0, 2)}` },
    ];
    const sw = (mw - 32 - 18) / 4;
    statItems.forEach((it, idx) => {
      const sx = mx + 16 + idx * (sw + 6);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      rrect(ctx, sx, statY, sw, statH, 10);
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(fitCanvasText(ctx, it.v, sw - 6), sx + sw * 0.5, statY + 16);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '9px sans-serif';
      ctx.fillText(it.k, sx + sw * 0.5, statY + 33);
    });

    // 4. 5 档赛季里程碑奖励（点击直接领取音符币 + 保星卡）
    const msY = statY + statH + 8;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#FDE047';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(
      `🎁 赛季段位赏（今日排位币 ${st.dailyCoinsEarned}/${st.dailyCoinsCap}♪）`,
      mx + 16,
      msY + 8
    );

    const msRowY = msY + 18;
    const msH = compact ? 48 : 52;
    const msList = st.milestones || [];
    const msGap = 5;
    const msW = (mw - 32 - msGap * Math.max(0, msList.length - 1)) / Math.max(1, msList.length);
    msList.forEach((m, idx) => {
      const rx = mx + 16 + idx * (msW + msGap);
      ctx.fillStyle = m.claimable
        ? 'rgba(245, 158, 11, 0.34)'
        : m.claimed
          ? 'rgba(16, 185, 129, 0.2)'
          : 'rgba(255,255,255,0.06)';
      rrect(ctx, rx, msRowY, msW, msH, 10);
      ctx.fill();
      ctx.strokeStyle = m.claimable ? '#FDE047' : m.claimed ? '#34D399' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = m.claimable ? 1.5 : 1;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '13px sans-serif';
      ctx.fillText(cleanCanvasText(m.badge), rx + msW * 0.5, msRowY + 13);
      ctx.fillStyle = m.claimable ? '#FEF08A' : m.claimed ? '#6EE7B7' : '#CBD5E1';
      ctx.font = 'bold 9px sans-serif';
      ctx.fillText(m.tierName, rx + msW * 0.5, msRowY + 28);
      ctx.fillStyle = m.claimable ? '#FFFFFF' : '#94A3B8';
      ctx.font = '9px sans-serif';
      ctx.fillText(m.claimed ? '✓已领' : m.claimable ? '点领!' : `+${m.coins}♪`, rx + msW * 0.5, msRowY + msH - 9);
      app._addBtn(rx, msRowY, msW, msH, () => app._onClaimSeasonMilestone(m.id));
    });

    // 5. 今日竞技机会 & 已装备幸运锦囊状态条（可一键打开补给站）
    const tk = snap.tickets || app.engine.getDailyTicketsState();
    const tkY = Math.min(msRowY + msH + 6, my + mh - 78);
    ctx.fillStyle = tk.remaining > 0 ? 'rgba(255,255,255,0.09)' : 'rgba(239, 68, 68, 0.24)';
    rrect(ctx, mx + 16, tkY, mw - 32, 24, 10);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = tk.remaining > 0 ? '#E2E8F0' : '#FCA5A5';
    ctx.font = 'bold 10px sans-serif';
    const buffStr = tk.pendingBuff ? ` · 已装${tk.pendingBuff.icon}${tk.pendingBuff.name.slice(0, 4)}` : ' · 2连胜返机会';
    ctx.fillText(
      fitCanvasText(ctx, `🎫 今日机会 ${tk.remaining}/${tk.freeBase}${buffStr}`, mw - 118),
      mx + 24,
      tkY + 12
    );
    const refBtnW = 74;
    const refBtnX = mx + mw - 16 - refBtnW - 4;
    ctx.fillStyle = 'rgba(245, 158, 11, 0.34)';
    rrect(ctx, refBtnX, tkY + 3, refBtnW, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#FEF08A';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('+ 补给抽增益', refBtnX + refBtnW * 0.5, tkY + 12);
    app._addBtn(refBtnX - 2, tkY, refBtnW + 4, 24, () => app._openTicketRefillModal({ mode: 'season' }));
  }

  // 底部按钮栏：主按钮「⚔ 开始 1v1 排位匹配（余 X 次）」或「🎁 补给领 +2 次」+ 「🏆 赛季榜」
  const tkFoot = snap.tickets || app.engine.getDailyTicketsState();
  const btnY = my + mh - 46;
  const rankBtnW = 88;
  const playBtnW = mw - 32 - rankBtnW - 8;
  const playGrad = ctx.createLinearGradient(mx + 16, btnY, mx + 16 + playBtnW, btnY);
  playGrad.addColorStop(0, tkFoot.remaining > 0 ? '#F59E0B' : '#EC4899');
  playGrad.addColorStop(1, tkFoot.remaining > 0 ? '#DC2626' : '#9333EA');
  ctx.fillStyle = playGrad;
  rrect(ctx, mx + 16, btnY, playBtnW, 36, 12);
  ctx.fill();
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  const mainBtnLabel =
    tkFoot.remaining > 0
      ? st.promo
        ? `⚔ 晋级赛匹配 (余${tkFoot.remaining}次)`
        : `⚔ 开始 1v1 排位 (余${tkFoot.remaining}次)`
      : app.adManager.hasRewardedAd()
        ? '📺 看视频 +2 次 & 抽增益'
        : '🎁 补给 +2 次 & 抽增益';
  ctx.fillText(fitCanvasText(ctx, mainBtnLabel, playBtnW - 12), mx + 16 + playBtnW * 0.5, btnY + 18);
  app._addBtn(mx + 16, btnY, playBtnW, 36, () => {
    if (tkFoot.remaining > 0) app._startSeasonMatch();
    else app._openTicketRefillModal({ mode: 'season' });
  });

  const rbX = mx + 16 + playBtnW + 8;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rrect(ctx, rbX, btnY, rankBtnW, 36, 12);
  ctx.fill();
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('🏆 赛季榜', rbX + rankBtnW * 0.5, btnY + 18);
  app._addBtn(rbX, btnY, rankBtnW, 36, () => app._openFriendRank('season'));
}

/** 13. ⚔ 赛季排位单局结算弹窗（胜负 / 升星保星 / 晋级赛 / 勇者积分 / 晒段位） */
function renderSeasonResultModal(app, ctx, W, mx, my, mw, mh, snap, pal) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const d = app.modal.data || {};
  const won = Boolean(d.won);
  const nextRank = d.nextRank || (snap.season && snap.season.rank);
  const compact = mh < 380;

  // 右上角返回首页
  const homeBtnX = mx + mw - 40;
  const homeBtnY = my + 12;
  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, homeBtnX, homeBtnY, 28, 28, 10);
  ctx.fill();
  ctx.fillStyle = pal.subText;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🏠', homeBtnX + 14, homeBtnY + 14.5);
  app._addBtn(homeBtnX, homeBtnY, 28, 28, () => app._returnHome());

  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#D97706' : pal.dangerFg;
  ctx.font = 'bold 21px sans-serif';
  const headline =
    d.promoEvent === 'succeeded'
      ? `🎉 晋级成功 · ${nextRank ? nextRank.tierName : ''}！`
      : won
        ? '⚔ 排位大捷！'
        : '💔 排位惜败';
  ctx.fillText(fitCanvasText(ctx, headline, mw - 72), W * 0.5, my + (compact ? 30 : 36));

  ctx.fillStyle = pal.muted;
  ctx.font = '12px sans-serif';
  const rv = d.rival || { name: '琴师对手', badge: '', rankLabel: '' };
  const causeMsg = won
    ? `抢先 ${d.leadSec || 0} 秒击败 ${rv.badge}${rv.name}（${rv.rankLabel}）`
    : d.cause === 'rival_win'
      ? `对手 ${rv.badge}${rv.name} 率先完成破阵`
      : d.cause === 'timeout'
        ? '排位倒计时结束，未能及时救出蓝箭'
        : d.cause === 'abandoned'
          ? '中途退出排位赛，按规则判负'
          : '红心耗尽，本局排位失利';
  ctx.fillText(fitCanvasText(ctx, causeMsg, mw - 30), W * 0.5, my + (compact ? 56 : 64));

  // 中央段位变动卡
  const cardY = my + (compact ? 74 : 84);
  const cardH = compact ? 132 : 146;
  ctx.fillStyle = pal.surface;
  rrect(ctx, mx + 18, cardY, mw - 36, cardH, 16);
  ctx.fill();
  ctx.strokeStyle = won ? '#F59E0B' : pal.divider;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (nextRank) {
    ctx.font = '30px sans-serif';
    ctx.fillText(cleanCanvasText(nextRank.badge || '🥉'), W * 0.5, cardY + 28);
    ctx.fillStyle = pal.text;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(nextRank.fullLabel, W * 0.5, cardY + 58);
  }

  // 星数变动主标签
  let deltaTxt = '段位持平';
  let deltaBg = pal.surfaceAlt;
  let deltaFg = pal.subText;
  if (d.promoEvent === 'succeeded') {
    deltaTxt = `👑 晋级成功！+${d.starDelta}★`;
    deltaBg = pal.warnBg;
    deltaFg = pal.warnFg;
  } else if (d.promoEvent === 'entered') {
    deltaTxt = '⚔ 已触发跨大段晋级赛（3局2胜）！';
    deltaBg = pal.warnBg;
    deltaFg = pal.warnFg;
  } else if (d.promoEvent === 'win') {
    deltaTxt = `⚔ 晋级赛获胜（当前 ${d.promoAfter?.wins || 1}胜 ${d.promoAfter?.losses || 0}负）`;
    deltaBg = pal.okBg;
    deltaFg = pal.okFg;
  } else if (d.promoEvent === 'protected') {
    deltaTxt = d.braveryShieldUsed ? '🛡 勇者积分保住晋级赛！' : '🛡 保星卡护航晋级赛！';
    deltaBg = pal.activeBg;
    deltaFg = pal.accent;
  } else if (d.promoEvent === 'failed') {
    deltaTxt = '晋级赛暂告失利，再赢 1 局即可重返晋级赛';
    deltaBg = pal.dangerBg;
    deltaFg = pal.dangerFg;
  } else if (d.promoEvent === 'loss') {
    deltaTxt = `晋级赛当前 ${d.promoAfter?.wins || 0}胜 ${d.promoAfter?.losses || 1}负`;
    deltaBg = pal.dangerBg;
    deltaFg = pal.dangerFg;
  } else if (d.starDelta > 0) {
    deltaTxt = d.braveryBonusStar ? `🔥 赛季星 +${d.starDelta}★（勇者满槽额外+1★）` : `★ 赛季星 +${d.starDelta}★`;
    deltaBg = pal.okBg;
    deltaFg = pal.okFg;
  } else if (d.braveryShieldUsed) {
    deltaTxt = '🛡 勇者积分满槽保星成功！不掉星';
    deltaBg = pal.activeBg;
    deltaFg = pal.accent;
  } else if (d.shieldCardUsed) {
    deltaTxt = '🛡 赛季保星卡生效！不掉星';
    deltaBg = pal.activeBg;
    deltaFg = pal.accent;
  } else if (d.noDropProtected) {
    deltaTxt = '🛡 初弦/轻音新手段位保护！不掉星';
    deltaBg = pal.activeBg;
    deltaFg = pal.accent;
  } else if (d.starDelta < 0) {
    deltaTxt = `赛季星 ${d.starDelta}★`;
    deltaBg = pal.dangerBg;
    deltaFg = pal.dangerFg;
  }

  ctx.fillStyle = deltaBg;
  rrect(ctx, mx + 30, cardY + 76, mw - 60, 26, 10);
  ctx.fill();
  ctx.fillStyle = deltaFg;
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(fitCanvasText(ctx, deltaTxt, mw - 72), W * 0.5, cardY + 89);

  // 勇者积分 + 音符币 + 赛季词缀 + 连胜返令行
  const infoParts = [];
  if ((d.braveryDelta || 0) > 0) infoParts.push(`🛡 勇者 +${d.braveryDelta} (${d.braveryAfter}/${d.braveryCap})`);
  if ((d.coinsEarned || 0) > 0) infoParts.push(`♪ +${d.coinsEarned}`);
  if (d.streakTicketRefunded) infoParts.push('🔥连胜返+1机会');
  else if (d.seasonMeta && d.seasonMeta.mutator) infoParts.push(`${d.seasonMeta.mutator.icon}${d.seasonMeta.mutator.name}`);
  else infoParts.push(`${d.moves || 0}步 · ${d.elapsedSec || 0}s`);
  ctx.fillStyle = d.streakTicketRefunded ? pal.okFg : pal.subText;
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText(fitCanvasText(ctx, infoParts.join(' · '), mw - 48), W * 0.5, cardY + cardH - 16);

  // 高情绪变现动作槽：胜局「📺 双倍勇者+音符币」 / 败局掉星「📺 紧急保星」
  let curBtnY = cardY + cardH + 10;
  const hasAd = app.adManager.hasRewardedAd();
  const showDoubleSeason = Boolean(won && d.canDoubleReward && !d._doubleClaimed && hasAd);
  const showEmergencyShield = Boolean(!won && d.canEmergencyShield && !d._shieldRedeemed);

  if (showDoubleSeason) {
    const dg = ctx.createLinearGradient(mx + 20, curBtnY, mx + mw - 20, curBtnY);
    dg.addColorStop(0, '#F59E0B');
    dg.addColorStop(1, '#EA580C');
    ctx.fillStyle = dg;
    rrect(ctx, mx + 20, curBtnY, mw - 40, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('📺 看视频双倍勇者积分 & 音符币（满槽+1★）', W * 0.5, curBtnY + 19);
    app._addBtn(mx + 20, curBtnY, mw - 40, 38, () => app._onSeasonDoubleReward(d));
    curBtnY += 46;
  } else if (showEmergencyShield) {
    const eg = ctx.createLinearGradient(mx + 20, curBtnY, mx + mw - 20, curBtnY);
    eg.addColorStop(0, '#D97706');
    eg.addColorStop(1, '#DC2626');
    ctx.fillStyle = eg;
    rrect(ctx, mx + 20, curBtnY, mw - 40, 38, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    const eLbl = hasAd
      ? `📺 看视频紧急保星（挽回掉星 · 余${d.emergencyShieldsLeft || 1}次）`
      : `🛡 ${d.emergencyShieldCoinCost || 35}♪ 紧急保星（挽回掉星 · 余${d.emergencyShieldsLeft || 1}次）`;
    ctx.fillText(fitCanvasText(ctx, eLbl, mw - 52), W * 0.5, curBtnY + 19);
    app._addBtn(mx + 20, curBtnY, mw - 40, 38, () => app._onSeasonEmergencyShield(d));
    curBtnY += 46;
  }

  // 主操作按钮：⚔ 再来一局排位（自动感知剩余机会）
  const tkRes = snap.tickets || app.engine.getDailyTicketsState();
  const btn1Y = curBtnY;
  ctx.fillStyle = pal.primaryBg;
  rrect(ctx, mx + 20, btn1Y, mw - 40, 40, 13);
  ctx.fill();
  ctx.fillStyle = pal.primaryFg;
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(
    tkRes.remaining > 0 ? `⚔ 再来一局排位（余 ${tkRes.remaining} 次）` : '🎁 补给 +2 次机会 & 抽增益',
    W * 0.5,
    btn1Y + 20
  );
  app._addBtn(mx + 20, btn1Y, mw - 40, 40, () => {
    if (tkRes.remaining > 0) app._startSeasonMatch();
    else app._openTicketRefillModal({ mode: 'season' });
  });

  // 底部双次按钮：👑 赛季大厅 | 🎨 晒段位战报
  const btn2Y = Math.min(btn1Y + 48, my + mh - 44);
  const half = (mw - 48) * 0.5;
  ctx.fillStyle = pal.surfaceAlt;
  rrect(ctx, mx + 20, btn2Y, half, 34, 11);
  ctx.fill();
  ctx.fillStyle = pal.text;
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('👑 赛季大厅', mx + 20 + half * 0.5, btn2Y + 17);
  app._addBtn(mx + 20, btn2Y, half, 34, () => {
    app._returnHome();
    app._openSeasonModal();
  });

  ctx.fillStyle = pal.warnBg;
  rrect(ctx, mx + 28 + half, btn2Y, half, 34, 11);
  ctx.fill();
  ctx.fillStyle = pal.warnFg;
  ctx.fillText('🎨 晒段位战报', mx + 28 + half * 1.5, btn2Y + 17);
  app._addBtn(mx + 28 + half, btn2Y, half, 34, () => app._shareSeasonPoster(d));
}

/** 14. 🏆 跨月赛季结算与段位软继承弹窗 */
function renderSeasonSettlementModal(app, ctx, W, mx, my, mw, mh, snap) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const st = snap.season || app.engine.getSeasonState();
  const ps = (app.modal.data && app.modal.data.settlement) || st.pendingSettlement;
  if (!ps) {
    app._closeModal();
    return;
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`🏆 ${ps.prevSeasonName} 荣耀收官`, W * 0.5, my + 34);

  ctx.fillStyle = '#CBD5E1';
  ctx.font = '12px sans-serif';
  ctx.fillText(`新赛季【${st.meta.fullName}】已正式启幕！`, W * 0.5, my + 60);

  // 上季荣誉卡
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  rrect(ctx, mx + 20, my + 82, mw - 40, 120, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.stroke();

  ctx.font = '32px sans-serif';
  ctx.fillText(cleanCanvasText(ps.peakRank.badge || '👑'), W * 0.5, my + 114);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`上季最高：${ps.peakRank.fullLabel}`, W * 0.5, my + 148);
  ctx.fillStyle = '#CBD5E1';
  ctx.font = '11px sans-serif';
  ctx.fillText(`战绩 ${ps.wins}胜/${ps.matches}场（胜率 ${ps.winRate}%）· 最高 ${ps.bestStreak} 连胜`, W * 0.5, my + 176);

  // 新季继承 + 奖励
  ctx.fillStyle = 'rgba(16, 185, 129, 0.2)';
  rrect(ctx, mx + 20, my + 216, mw - 40, 62, 14);
  ctx.fill();
  ctx.fillStyle = '#6EE7B7';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText(`新季继承段位：${ps.inheritedRank.badge} ${ps.inheritedRank.fullLabel}`, W * 0.5, my + 236);
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText(`🎁 赛季结算赏：+${ps.rewardCoins || 0} ♪ 音符币`, W * 0.5, my + 260);

  const btnY = my + mh - 54;
  const g = ctx.createLinearGradient(mx + 20, btnY, mx + mw - 20, btnY);
  g.addColorStop(0, '#F59E0B');
  g.addColorStop(1, '#DC2626');
  ctx.fillStyle = g;
  rrect(ctx, mx + 20, btnY, mw - 40, 40, 13);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('🎁 领取奖励并开启新赛季', W * 0.5, btnY + 20);
  app._addBtn(mx + 20, btnY, mw - 40, 40, () => app._onAckSeasonSettlement());
}

/** 15. 🎁 幸运加场补给站弹窗（看视频 +2 次竞技机会 + 100% 抽奇遇锦囊 + 每日补给阶梯保星卡） */
function renderTicketRefillModal(app, ctx, W, mx, my, mw, mh, snap) {
  const { rrect, fitCanvasText, cleanCanvasText } = app.gfx;
  const d = app.modal.data || {};
  const tk = snap.tickets || app.engine.getDailyTicketsState();
  const hasAd = app.adManager.hasRewardedAd();
  const lastRefill = d.lastRefill || null;
  const targetMode = d.mode || 'season';
  const compact = mh < 440;

  // 顶栏
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FEF08A';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('🎁 幸运加场补给站', mx + 16, my + 24);

  const closeX = mx + mw - 40;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rrect(ctx, closeX, my + 12, 26, 24, 10);
  ctx.fill();
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('✕', closeX + 13, my + 24);
  app._addBtn(closeX, my + 12, 26, 24, () => app._closeModal());

  // 1. 当前机会与揭晓卡
  const bannerY = my + 46;
  const bannerH = lastRefill ? 74 : 58;
  ctx.fillStyle = lastRefill ? 'rgba(16, 185, 129, 0.24)' : 'rgba(255, 255, 255, 0.08)';
  rrect(ctx, mx + 16, bannerY, mw - 32, bannerH, 14);
  ctx.fill();
  ctx.strokeStyle = lastRefill ? '#34D399' : 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  ctx.textAlign = 'center';
  if (lastRefill && lastRefill.buff) {
    const bf = lastRefill.buff;
    ctx.fillStyle = '#FEF08A';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(
      fitCanvasText(ctx, `${bf.icon} 抽中【${bf.name}】！+${lastRefill.ticketsAdded} 次机会`, mw - 48),
      W * 0.5,
      bannerY + 22
    );
    ctx.fillStyle = '#D1FAE5';
    ctx.font = '11px sans-serif';
    ctx.fillText(fitCanvasText(ctx, bf.desc || bf.shortDesc, mw - 48), W * 0.5, bannerY + 46);
    if (lastRefill.ladderBonuses && lastRefill.ladderBonuses.length > 0) {
      ctx.fillStyle = '#FDE047';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(
        `🎯 阶梯加赠：${lastRefill.ladderBonuses.map((x) => x.label).join(' + ')}`,
        W * 0.5,
        bannerY + 63
      );
    }
  } else {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(
      tk.remaining > 0
        ? `🎫 当前剩余 ${tk.remaining} 次竞技机会（可提前囤锦囊）`
        : '🎫 今日 5 次免费竞技机会已用完',
      W * 0.5,
      bannerY + 20
    );
    ctx.fillStyle = '#CBD5E1';
    ctx.font = '11px sans-serif';
    ctx.fillText('每次补给获 +2 次机会 + 100% 抽 1 项强力奇遇锦囊！', W * 0.5, bannerY + 42);
  }

  // 2. 今日补给阶梯进度条（累计 2 次送保星卡，4 次送保星卡 + 50♪）
  const ladY = bannerY + bannerH + 10;
  const ladH = 54;
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  rrect(ctx, mx + 16, ladY, mw - 32, ladH, 12);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FDE047';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText(`🎯 今日补给阶梯（已补 ${tk.adRefillsUsed}/${tk.adRefillsMax} 次）`, mx + 26, ladY + 15);
  const nextStep = TICKET_REFILL_LADDER.find((s) => tk.adRefillsUsed < s.at);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#6EE7B7';
  ctx.font = '10px sans-serif';
  ctx.fillText(
    nextStep ? `再补${nextStep.at - tk.adRefillsUsed}次送${nextStep.label}` : '今日阶梯大奖已全领 ✓',
    mx + mw - 26,
    ladY + 15
  );

  // 阶梯节点胶囊
  const stepGap = 8;
  const stepW = (mw - 52 - stepGap) * 0.5;
  TICKET_REFILL_LADDER.forEach((st, idx) => {
    const sx = mx + 26 + idx * (stepW + stepGap);
    const done = tk.adRefillsUsed >= st.at;
    ctx.fillStyle = done ? 'rgba(16, 185, 129, 0.28)' : 'rgba(255,255,255,0.08)';
    rrect(ctx, sx, ladY + 27, stepW, 20, 8);
    ctx.fill();
    ctx.fillStyle = done ? '#6EE7B7' : '#CBD5E1';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(done ? `✓ 第${st.at}次：${st.label}` : `第${st.at}次送：${st.label}`, sx + stepW * 0.5, ladY + 37);
  });

  // 3. 5 种奇遇锦囊奖池展示（高期待感盲盒卡片）
  const poolY = ladY + ladH + 10;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#E2E8F0';
  ctx.font = 'bold 11px sans-serif';
  ctx.fillText('🎲 补给必得 1 项奇遇锦囊（下局竞技自动生效）', mx + 16, poolY + 8);

  const rowStart = poolY + 20;
  const rowH = compact ? 24 : 26;
  const rowGap = 4;
  LUCKY_TICKET_BUFFS.forEach((b, idx) => {
    const ry = rowStart + idx * (rowH + rowGap);
    const isHit = lastRefill && lastRefill.buff && lastRefill.buff.id === b.id;
    ctx.fillStyle = isHit ? 'rgba(245, 158, 11, 0.3)' : 'rgba(255,255,255,0.06)';
    rrect(ctx, mx + 16, ry, mw - 32, rowH, 8);
    ctx.fill();
    if (isHit) {
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = b.isJackpot ? '#F472B6' : '#FFFFFF';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`${cleanCanvasText(b.icon)} ${b.name}`, mx + 24, ry + rowH * 0.5);
    ctx.textAlign = 'right';
    ctx.fillStyle = isHit ? '#FEF08A' : '#94A3B8';
    ctx.font = '10px sans-serif';
    ctx.fillText(fitCanvasText(ctx, b.shortDesc, mw - 146), mx + mw - 24, ry + rowH * 0.5);
  });

  // 4. 底部操作按钮
  const btnY = my + mh - 48;
  const canRefill = tk.adRefillsLeft > 0;
  if (lastRefill && tk.remaining > 0) {
    const half = (mw - 40) * 0.5;
    const goGrad = ctx.createLinearGradient(mx + 16, btnY, mx + 16 + half, btnY);
    goGrad.addColorStop(0, '#10B981');
    goGrad.addColorStop(1, '#059669');
    ctx.fillStyle = goGrad;
    rrect(ctx, mx + 16, btnY, half, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('⚔ 携增益立即开打', mx + 16 + half * 0.5, btnY + 18);
    app._addBtn(mx + 16, btnY, half, 36, () => app._continuePendingModeAfterRefill(targetMode));

    ctx.fillStyle = canRefill ? '#F59E0B' : 'rgba(255,255,255,0.14)';
    rrect(ctx, mx + 24 + half, btnY, half, 36, 12);
    ctx.fill();
    ctx.fillStyle = canRefill ? '#1E1038' : '#94A3B8';
    ctx.fillText(
      canRefill ? (hasAd ? '📺 再补 +2 次' : `♪ ${TICKET_COIN_REFILL_COST}币再补`) : '今日已补满',
      mx + 24 + half * 1.5,
      btnY + 18
    );
    if (canRefill) {
      app._addBtn(mx + 24 + half, btnY, half, 36, () =>
        hasAd ? app._onRefillTicketsByAd() : app._onRefillTicketsByCoins()
      );
    }
  } else if (canRefill) {
    if (hasAd) {
      const coinW = 86;
      const adW = mw - 32 - coinW - 8;
      const ag = ctx.createLinearGradient(mx + 16, btnY, mx + 16 + adW, btnY);
      ag.addColorStop(0, '#F59E0B');
      ag.addColorStop(1, '#DC2626');
      ctx.fillStyle = ag;
      rrect(ctx, mx + 16, btnY, adW, 36, 12);
      ctx.fill();
      ctx.strokeStyle = '#FEF08A';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('📺 看视频 +2 次 & 抽锦囊', mx + 16 + adW * 0.5, btnY + 18);
      app._addBtn(mx + 16, btnY, adW, 36, () => app._onRefillTicketsByAd());

      const cx2 = mx + 16 + adW + 8;
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      rrect(ctx, cx2, btnY, coinW, 36, 12);
      ctx.fill();
      ctx.fillStyle = '#FEF08A';
      ctx.font = 'bold 11px sans-serif';
      ctx.fillText(`♪ ${TICKET_COIN_REFILL_COST}币补`, cx2 + coinW * 0.5, btnY + 18);
      app._addBtn(cx2, btnY, coinW, 36, () => app._onRefillTicketsByCoins());
    } else {
      const cg = ctx.createLinearGradient(mx + 16, btnY, mx + mw - 16, btnY);
      cg.addColorStop(0, '#F59E0B');
      cg.addColorStop(1, '#EA580C');
      ctx.fillStyle = cg;
      rrect(ctx, mx + 16, btnY, mw - 32, 36, 12);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`♪ ${TICKET_COIN_REFILL_COST}音符币补 +2 次 & 抽奇遇锦囊`, W * 0.5, btnY + 18);
      app._addBtn(mx + 16, btnY, mw - 32, 36, () => app._onRefillTicketsByCoins());
    }
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rrect(ctx, mx + 16, btnY, mw - 32, 36, 12);
    ctx.fill();
    ctx.fillStyle = '#E2E8F0';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('今日补给已满 · 明日免费领 5 次（主线/禅韵免费畅玩）', W * 0.5, btnY + 18);
    app._addBtn(mx + 16, btnY, mw - 32, 36, () => app._closeModal());
  }
}
