/**
 * 《箭弦清音 · ArrowChime》微信小游戏好友排行榜开放数据域（Open Data Context）
 * 支持双榜切换：
 *  1. 闯关总榜（arrowchime_score：按主线通关数与总星数排行）
 *  2. 今日同题榜（arrowchime_daily：按今日每日挑战最少步数与最快用时排行）
 * 修复：通过 wx.getUserInfo(selfOpenId) 真实识别 isSelf 并高亮本人行 + 底部固定展示本人排名条。
 * 全文件严格采用 100% 纯 ES5 语法、零 U+FE0E/U+FE0F/U+200D、纯 arcTo 圆角绘制。
 */

/* eslint-disable no-var, prefer-arrow-callback */
(function () {
  var api = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
  if (!api || typeof api.getSharedCanvas !== 'function') return;

  var sharedCanvas = api.getSharedCanvas();
  var ctx = sharedCanvas ? sharedCanvas.getContext('2d') : null;
  if (!sharedCanvas || !ctx) return;

  var state = {
    visible: false,
    loading: false,
    tab: 'campaign',
    todayKey: '',
    statusHint: '',
    errorCode: '',
    selfProfile: { openId: '', nickName: '', avatarUrl: '', fetched: false },
    selfInfo: { cleared: 0, stars: 0, bestRush: 0, dailyMoves: 0, dailyTime: 0, dailyStars: 0 },
    selfRank: 0,
    selfEntry: null,
    items: [],
    rafId: 0,
    dirty: true,
    avatarCache: {},
  };

  var AVATAR_COLORS = ['#2563EB', '#0284C7', '#059669', '#D97706', '#7C3AED', '#E11D48'];

  function rrect(c, x, y, w, h, r) {
    var rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
    c.beginPath();
    c.moveTo(x + rad, y);
    c.arcTo(x + w, y, x + w, y + h, rad);
    c.arcTo(x + w, y + h, x, y + h, rad);
    c.arcTo(x, y + h, x, y, rad);
    c.arcTo(x, y, x + w, y, rad);
    c.closePath();
  }

  function cleanText(s) {
    return String(s == null ? '' : s).replace(/[\uFE0E\uFE0F\u200D]/g, '');
  }

  function getGlobalTodayKey() {
    var d = new Date(Date.now() + 8 * 3600000);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    return y + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (day < 10 ? '0' + day : String(day));
  }

  function fetchSelfProfile(cb) {
    if (state.selfProfile.fetched || typeof api.getUserInfo !== 'function') {
      if (cb) cb();
      return;
    }
    try {
      api.getUserInfo({
        openIdList: ['selfOpenId'],
        lang: 'zh_CN',
        success: function (res) {
          var list = (res && res.data) || [];
          var me = list.length > 0 ? list[0] : null;
          if (me) {
            state.selfProfile.openId = String(me.openId || me.openid || '');
            state.selfProfile.nickName = cleanText(me.nickName || me.nickname || '');
            state.selfProfile.avatarUrl = String(me.avatarUrl || '');
          }
          state.selfProfile.fetched = true;
          if (cb) cb();
        },
        fail: function () {
          state.selfProfile.fetched = true;
          if (cb) cb();
        },
      });
    } catch (e) {
      state.selfProfile.fetched = true;
      if (cb) cb();
    }
  }

  function checkIsSelfEntry(u) {
    if (!u || typeof u !== 'object') return false;
    var sp = state.selfProfile;
    var uId = String(u.openid || u.openId || '');
    if (sp.openId && uId && uId === sp.openId) return true;
    var uAvatar = String(u.avatarUrl || '');
    if (sp.avatarUrl && uAvatar && uAvatar === sp.avatarUrl) return true;
    var uName = cleanText(u.nickname || u.nickName || '');
    if (sp.nickName && uName && uName === sp.nickName) return true;
    return false;
  }

  function loadAvatar(url) {
    if (!url || typeof api.createImage !== 'function') return null;
    var cached = state.avatarCache[url];
    if (cached) return cached;
    var entry = { img: null, ready: false, failed: false };
    state.avatarCache[url] = entry;
    try {
      var img = api.createImage();
      img.onload = function () {
        entry.img = img;
        entry.ready = true;
        state.dirty = true;
      };
      img.onerror = function () {
        entry.failed = true;
      };
      img.src = url;
    } catch (e) {
      entry.failed = true;
    }
    return entry;
  }

  function findKv(u, keyName) {
    var list = (u && u.KVDataList) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] && list[i].key === keyName) return list[i];
    }
    return null;
  }

  function parseCampaignEntry(u) {
    var kv = findKv(u, 'arrowchime_score');
    var cleared = 0;
    var stars = 0;
    if (kv && kv.value != null) {
      try {
        var obj = JSON.parse(kv.value);
        if (obj && typeof obj === 'object') {
          var wxScore = obj.wxgame && obj.wxgame.score != null ? Number(obj.wxgame.score) : 0;
          cleared = Number(obj.cleared != null ? obj.cleared : wxScore) || 0;
          stars = Number(obj.stars || 0) || 0;
        } else {
          cleared = Number(kv.value) || 0;
        }
      } catch (e) {
        cleared = Number(kv.value) || 0;
      }
    }
    return {
      openid: String((u && (u.openid || u.openId)) || ''),
      name: cleanText((u && (u.nickname || u.nickName)) || '清音旅人'),
      avatarUrl: (u && u.avatarUrl) || '',
      cleared: cleared,
      stars: stars,
      isSelf: checkIsSelfEntry(u),
    };
  }

  function parseDailyEntry(u, targetDate) {
    var kv = findKv(u, 'arrowchime_daily');
    if (!kv || kv.value == null) return null;
    try {
      var obj = JSON.parse(kv.value);
      if (!obj || typeof obj !== 'object') return null;
      if (obj.date !== targetDate) return null;
      var moves = Number(obj.moves || 0) || 0;
      var time = Number(obj.time || 0) || 0;
      var stars = Number(obj.stars || 0) || 0;
      if (moves <= 0) return null;
      return {
        openid: String((u && (u.openid || u.openId)) || ''),
        name: cleanText((u && (u.nickname || u.nickName)) || '清音旅人'),
        avatarUrl: (u && u.avatarUrl) || '',
        moves: moves,
        time: time,
        stars: stars,
        isSelf: checkIsSelfEntry(u),
      };
    } catch (e) {
      return null;
    }
  }

  function drawAvatar(c, x, y, r, name, url, colorIdx) {
    var entry = loadAvatar(url);
    if (entry && entry.ready && entry.img) {
      c.save();
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.closePath();
      c.clip();
      try {
        c.drawImage(entry.img, x - r, y - r, r * 2, r * 2);
      } catch (e) {
        entry.failed = true;
      }
      c.restore();
      return;
    }
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = AVATAR_COLORS[colorIdx % AVATAR_COLORS.length];
    c.fill();
    c.fillStyle = '#FFFFFF';
    c.font = 'bold ' + Math.round(r * 1.05) + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    var ch = name ? name.charAt(0) : '音';
    c.fillText(ch, x, y + 1);
    c.restore();
  }

  function drawMedal(c, rankNum, cx, cy) {
    if (rankNum > 0 && rankNum <= 3) {
      var bg = rankNum === 1 ? '#F59E0B' : rankNum === 2 ? '#94A3B8' : '#C27803';
      c.beginPath();
      c.arc(cx, cy, 15, 0, Math.PI * 2);
      c.fillStyle = bg;
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.font = 'bold 17px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(rankNum), cx, cy + 1);
    } else {
      c.fillStyle = '#64748B';
      c.font = 'bold 18px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(rankNum > 0 ? String(rankNum) : '-', cx, cy + 1);
    }
  }

  function drawSelfFooterBar(W, H, isDaily) {
    var barH = 58;
    var barY = H - barH - 26;
    rrect(ctx, 14, barY, W - 28, barH, 14);
    ctx.fillStyle = '#EFF6FF';
    ctx.fill();
    ctx.strokeStyle = '#3B82F6';
    ctx.lineWidth = 2;
    ctx.stroke();

    var midY = barY + barH * 0.5;
    var rankNum = state.selfRank || 0;
    drawMedal(ctx, rankNum, 46, midY);

    var selfName = state.selfEntry
      ? state.selfEntry.name
      : state.selfProfile.nickName || '我';
    var selfAvatar = state.selfEntry
      ? state.selfEntry.avatarUrl
      : state.selfProfile.avatarUrl || '';
    drawAvatar(ctx, 94, midY, 19, selfName, selfAvatar, 0);

    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    var showName = selfName.length > 7 ? selfName.slice(0, 7) + '...' : selfName;
    var rankTag = rankNum > 0 ? ' · 第' + rankNum + '名' : ' · 本机';
    ctx.fillText(showName + ' (我)' + rankTag, 126, midY - 10);

    ctx.fillStyle = '#475569';
    ctx.font = '14px sans-serif';
    if (isDaily) {
      var dMoves = state.selfEntry ? state.selfEntry.moves : state.selfInfo.dailyMoves;
      var dTime = state.selfEntry ? state.selfEntry.time : state.selfInfo.dailyTime;
      var dStars = state.selfEntry ? state.selfEntry.stars : state.selfInfo.dailyStars;
      ctx.fillText(
        dMoves > 0 ? dTime + '秒 · ★ ' + dStars : '今日尚未完成每日同题',
        126,
        midY + 13
      );
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(dMoves > 0 ? dMoves + ' 步' : '未挑战', W - 28, midY);
    } else {
      var cCleared = state.selfEntry ? state.selfEntry.cleared : state.selfInfo.cleared;
      var cStars = state.selfEntry ? state.selfEntry.stars : state.selfInfo.stars;
      ctx.fillText('我的累计 ★ ' + cStars + ' 星', 126, midY + 13);
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('已通 ' + cCleared + ' 关', W - 28, midY);
    }
  }

  function renderBoard() {
    var W = sharedCanvas.width || 600;
    var H = sharedCanvas.height || 460;
    var isDaily = state.tab === 'daily';
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    if (state.loading) {
      ctx.fillStyle = '#64748B';
      ctx.font = '22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isDaily ? '正在读取今日同题好友成绩...' : '正在读取微信好友闯关成绩...', W * 0.5, H * 0.44);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '18px sans-serif';
      if (isDaily) {
        ctx.fillText(
          state.selfInfo.dailyMoves > 0
            ? '我今日成绩：' + state.selfInfo.dailyMoves + ' 步 · ' + state.selfInfo.dailyTime + '秒'
            : '今日每日挑战尚未通关',
          W * 0.5,
          H * 0.54
        );
      } else {
        ctx.fillText(
          '我的当前战绩：已通 ' + state.selfInfo.cleared + ' 关 · ★ ' + state.selfInfo.stars,
          W * 0.5,
          H * 0.54
        );
      }
      return;
    }

    var list = state.items || [];
    if (!list.length) {
      rrect(ctx, 20, 18, W - 40, 84, 18);
      ctx.fillStyle = '#EFF6FF';
      ctx.fill();
      ctx.strokeStyle = '#93C5FD';
      ctx.lineWidth = 2;
      ctx.stroke();
      drawMedal(ctx, 1, 56, 60);
      drawAvatar(ctx, 108, 60, 24, state.selfProfile.nickName || '我', state.selfProfile.avatarUrl || '', 0);
      ctx.fillStyle = '#1D4ED8';
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(isDaily ? '我（今日同题）' : '我（闯关战绩）', 148, 48);
      ctx.fillStyle = '#64748B';
      ctx.font = '16px sans-serif';
      if (isDaily) {
        ctx.fillText(
          state.selfInfo.dailyMoves > 0
            ? '用时 ' + state.selfInfo.dailyTime + '秒 · ★ ' + state.selfInfo.dailyStars
            : '快去完成今日每日挑战上榜吧',
          148,
          76
        );
      } else {
        ctx.fillText('累计 ★ ' + state.selfInfo.stars + ' 星', 148, 76);
      }

      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 23px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(
        isDaily
          ? state.selfInfo.dailyMoves > 0
            ? state.selfInfo.dailyMoves + ' 步'
            : '未挑战'
          : '已通 ' + state.selfInfo.cleared + ' 关',
        W - 36,
        60
      );

      rrect(ctx, 20, 122, W - 40, H - 144, 18);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();

      ctx.fillStyle = '#334155';
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.statusHint || (isDaily ? '今日还没有好友完成每日同题' : '还没有好友加入《箭弦清音》'),
        W * 0.5,
        214
      );

      ctx.fillStyle = '#64748B';
      ctx.font = '18px sans-serif';
      if (state.errorCode) {
        ctx.fillText('开启微信好友关系权限后', W * 0.5, 260);
        ctx.fillText('即可在此查看好友的实时成绩排名！', W * 0.5, 294);
      } else if (isDaily) {
        ctx.fillText('每天全球同一套箭阵题，比拼最少步数与用时', W * 0.5, 260);
        ctx.fillText('点击下方「邀请」叫好友一起挑战今日同题！', W * 0.5, 294);
      } else {
        ctx.fillText('点击下方「邀请」转发给微信好友', W * 0.5, 260);
        ctx.fillText('好友通关后即可在此实时同榜 PK！', W * 0.5, 294);
      }

      if (state.errorCode) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '15px sans-serif';
        ctx.fillText(state.errorCode, W * 0.5, H - 48);
      }
      return;
    }

    // 预留底部本人排名卡片（64px）与状态提示（26px），绝不遮挡
    var listBottom = H - 92;
    var rowH = 58;
    var startY = 10;
    var maxRows = Math.max(1, Math.min(list.length, Math.floor((listBottom - startY) / rowH)));
    for (var idx = 0; idx < maxRows; idx++) {
      var item = list[idx];
      var ry = startY + idx * rowH;
      rrect(ctx, 14, ry, W - 28, rowH - 6, 13);
      ctx.fillStyle = item.isSelf ? '#EFF6FF' : idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
      ctx.fill();
      if (item.isSelf) {
        ctx.strokeStyle = '#3B82F6';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      var midY = ry + (rowH - 6) * 0.5;
      drawMedal(ctx, idx + 1, 46, midY);
      drawAvatar(ctx, 94, midY, 19, item.name, item.avatarUrl, idx);

      ctx.fillStyle = item.isSelf ? '#1D4ED8' : '#1E293B';
      ctx.font = 'bold 19px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var showName = item.name.length > 8 ? item.name.slice(0, 8) + '...' : item.name;
      ctx.fillText(item.isSelf ? showName + ' (我)' : showName, 126, midY - 9);

      ctx.fillStyle = '#64748B';
      ctx.font = '14px sans-serif';
      if (isDaily) {
        ctx.fillText(item.time + '秒 · ★ ' + item.stars, 126, midY + 12);
      } else {
        ctx.fillText('★ ' + item.stars + ' 星', 126, midY + 12);
      }

      ctx.fillStyle = item.isSelf ? '#1D4ED8' : '#2563EB';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(isDaily ? item.moves + ' 步' : '已通 ' + item.cleared + ' 关', W - 28, midY);
    }

    // 底部固定展示本人排名条（哪怕本人排名在可见列表之外也一眼可见！）
    drawSelfFooterBar(W, H, isDaily);

    if (state.statusHint) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.statusHint, W * 0.5, H - 13);
    }
  }

  function startLoop() {
    if (state.rafId || typeof requestAnimationFrame !== 'function') return;
    var ticks = 0;
    function step() {
      if (!state.visible) {
        state.rafId = 0;
        return;
      }
      if (state.dirty || ticks < 20 || ticks % 12 === 0) {
        renderBoard();
        state.dirty = false;
      }
      ticks++;
      state.rafId = requestAnimationFrame(step);
    }
    state.rafId = requestAnimationFrame(step);
  }

  function stopLoop() {
    state.visible = false;
    if (state.rafId && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(state.rafId);
    }
    state.rafId = 0;
  }

  function queryFriendStorage() {
    if (typeof api.getFriendCloudStorage !== 'function') {
      state.loading = false;
      state.items = [];
      state.selfRank = 0;
      state.selfEntry = null;
      state.statusHint = '当前环境暂不支持微信好友榜';
      state.dirty = true;
      renderBoard();
      return;
    }

    var isDaily = state.tab === 'daily';
    var keyName = isDaily ? 'arrowchime_daily' : 'arrowchime_score';
    var targetDate = state.todayKey || getGlobalTodayKey();

    try {
      api.getFriendCloudStorage({
        keyList: [keyName],
        success: function (res) {
          var raw = (res && res.data) || [];
          var parsed = [];
          for (var i = 0; i < raw.length; i++) {
            if (isDaily) {
              var entry = parseDailyEntry(raw[i], targetDate);
              if (entry) parsed.push(entry);
            } else {
              parsed.push(parseCampaignEntry(raw[i]));
            }
          }
          if (isDaily) {
            parsed.sort(function (a, b) {
              if (a.moves !== b.moves) return a.moves - b.moves;
              if (a.time !== b.time) return a.time - b.time;
              return b.stars - a.stars;
            });
          } else {
            parsed.sort(function (a, b) {
              if (b.cleared !== a.cleared) return b.cleared - a.cleared;
              return b.stars - a.stars;
            });
          }

          // 在完整排序表中识别本人真实排名与条目
          var selfRank = 0;
          var selfEntry = null;
          for (var k = 0; k < parsed.length; k++) {
            if (parsed[k].isSelf) {
              selfRank = k + 1;
              selfEntry = parsed[k];
              break;
            }
          }
          // 若微信接口未返回 openId/头像导致未能直接匹配，且存在与本机精确一致成绩的唯一条目则回退匹配
          if (!selfEntry && parsed.length > 0) {
            var matchedIdx = -1;
            for (var m = 0; m < parsed.length; m++) {
              var p = parsed[m];
              var matchVal = isDaily
                ? state.selfInfo.dailyMoves > 0 && p.moves === state.selfInfo.dailyMoves && p.stars === state.selfInfo.dailyStars
                : state.selfInfo.cleared > 0 && p.cleared === state.selfInfo.cleared && p.stars === state.selfInfo.stars;
              if (matchVal) {
                if (matchedIdx === -1) matchedIdx = m;
                else {
                  matchedIdx = -2;
                  break;
                }
              }
            }
            if (matchedIdx >= 0) {
              parsed[matchedIdx].isSelf = true;
              selfRank = matchedIdx + 1;
              selfEntry = parsed[matchedIdx];
            }
          }

          state.selfRank = selfRank;
          state.selfEntry = selfEntry;
          state.items = parsed.slice(0, 10);

          if (isDaily) {
            state.statusHint =
              parsed.length === 0
                ? '今日 ' + targetDate + ' 尚无好友完赛'
                : '今日同题 (' + targetDate + ') 按最少步数与用时排行';
          } else {
            state.statusHint =
              parsed.length <= 1 ? '邀请更多微信好友一起闯关 PK 吧！' : '仅展示微信好友主线通关进度';
          }
          state.loading = false;
          state.dirty = true;
          renderBoard();
        },
        fail: function (err) {
          var msg = err && err.errMsg ? String(err.errMsg) : '';
          state.loading = false;
          state.items = [];
          state.selfRank = 0;
          state.selfEntry = null;
          if (msg.indexOf('privacy') !== -1) {
            state.statusHint = '隐私指引更新好友关系链后自动开启';
            state.errorCode = '需在微信后台隐私指引勾选「微信好友关系」';
          } else if (msg.indexOf('auth') !== -1 || msg.indexOf('deny') !== -1) {
            state.statusHint = '尚未授权微信好友关系链';
            state.errorCode = '请点击下方「授权」开启查看权限';
          } else {
            state.statusHint = '暂时无法获取好友排行，已展示本机战绩';
            state.errorCode = msg ? msg.slice(0, 42) : '';
          }
          state.dirty = true;
          renderBoard();
        },
      });
    } catch (e) {
      state.loading = false;
      state.items = [];
      state.selfRank = 0;
      state.selfEntry = null;
      state.statusHint = '暂时无法读取好友排行，已展示本机战绩';
      state.dirty = true;
      renderBoard();
    }
  }

  function fetchFriends() {
    state.loading = true;
    state.statusHint = '';
    state.errorCode = '';
    state.dirty = true;
    renderBoard();
    fetchSelfProfile(queryFriendStorage);
  }

  renderBoard();

  if (typeof api.onMessage === 'function') {
    api.onMessage(function (msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.todayKey) state.todayKey = String(msg.todayKey);
      if (msg.tab === 'daily' || msg.tab === 'campaign') state.tab = msg.tab;
      if (msg.self && typeof msg.self === 'object') {
        state.selfInfo = {
          cleared: Number(msg.self.cleared || 0) || 0,
          stars: Number(msg.self.stars || 0) || 0,
          bestRush: Number(msg.self.bestRush || 0) || 0,
          dailyMoves: Number(msg.self.dailyMoves || 0) || 0,
          dailyTime: Number(msg.self.dailyTime || 0) || 0,
          dailyStars: Number(msg.self.dailyStars || 0) || 0,
        };
      }
      if (msg.type === 'init') {
        fetchSelfProfile(function () {
          state.dirty = true;
          renderBoard();
        });
      } else if (msg.type === 'show_friend_rank') {
        state.visible = true;
        startLoop();
        fetchFriends();
      } else if (msg.type === 'hide_friend_rank') {
        stopLoop();
      }
    });
  }
})();
