/**
 * 《箭弦清音 · ArrowChime》微信小游戏好友排行榜开放数据域（Open Data Context）
 * 支持双榜切换：
 *  1. 闯关总榜（arrowchime_score：按主线通关数与总星数排行）
 *  2. 今日同题榜（arrowchime_daily：按今日每日挑战最少步数与最快用时排行）
 * 全文件采用 100% 纯 ES5 语法、零 U+FE0F/U+200D，零白屏兜底。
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
    tab: 'campaign', // 'campaign' | 'daily'
    todayKey: '',
    statusHint: '',
    errorCode: '',
    selfInfo: { cleared: 0, stars: 0, bestRush: 0, dailyMoves: 0, dailyTime: 0, dailyStars: 0 },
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
      name: cleanText((u && u.nickname) || '清音旅人'),
      avatarUrl: (u && u.avatarUrl) || '',
      cleared: cleared,
      stars: stars,
      isSelf: false,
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
        name: cleanText((u && u.nickname) || '清音旅人'),
        avatarUrl: (u && u.avatarUrl) || '',
        moves: moves,
        time: time,
        stars: stars,
        isSelf: false,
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
    if (rankNum <= 3) {
      var bg = rankNum === 1 ? '#F59E0B' : rankNum === 2 ? '#94A3B8' : '#C27803';
      c.beginPath();
      c.arc(cx, cy, 16, 0, Math.PI * 2);
      c.fillStyle = bg;
      c.fill();
      c.fillStyle = '#FFFFFF';
      c.font = 'bold 18px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(rankNum), cx, cy + 1);
    } else {
      c.fillStyle = '#64748B';
      c.font = 'bold 20px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(String(rankNum), cx, cy + 1);
    }
  }

  function renderBoard() {
    var W = sharedCanvas.width || 600;
    var H = sharedCanvas.height || 500;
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
      drawMedal(ctx, 1, 56, 60);
      drawAvatar(ctx, 108, 60, 24, '我', '', 0);
      ctx.fillStyle = '#1E293B';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(isDaily ? '我（今日同题）' : '我（闯关战绩）', 148, 48);
      ctx.fillStyle = '#64748B';
      ctx.font = '17px sans-serif';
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
      ctx.font = 'bold 24px sans-serif';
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

      rrect(ctx, 20, 126, W - 40, H - 150, 18);
      ctx.fillStyle = '#F8FAFC';
      ctx.fill();

      ctx.fillStyle = '#334155';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        state.statusHint || (isDaily ? '今日还没有好友完成每日同题' : '还没有好友加入《箭弦清音》'),
        W * 0.5,
        220
      );

      ctx.fillStyle = '#64748B';
      ctx.font = '19px sans-serif';
      if (state.errorCode) {
        ctx.fillText('开启微信好友关系权限后', W * 0.5, 268);
        ctx.fillText('即可在此查看好友的实时成绩排名！', W * 0.5, 304);
      } else if (isDaily) {
        ctx.fillText('每天全球同一套箭阵题，比拼最少步数与用时', W * 0.5, 268);
        ctx.fillText('点击下方「邀请」叫好友一起挑战今日同题！', W * 0.5, 304);
      } else {
        ctx.fillText('点击下方「邀请」转发给微信好友', W * 0.5, 268);
        ctx.fillText('好友通关后即可在此实时同榜 PK！', W * 0.5, 304);
      }

      if (state.errorCode) {
        ctx.fillStyle = '#94A3B8';
        ctx.font = '15px sans-serif';
        ctx.fillText(state.errorCode, W * 0.5, H - 52);
      }
      return;
    }

    var rowH = 66;
    var startY = 12;
    var maxRows = Math.min(list.length, Math.floor((H - 48) / rowH));
    for (var idx = 0; idx < maxRows; idx++) {
      var item = list[idx];
      var ry = startY + idx * rowH;
      rrect(ctx, 14, ry, W - 28, rowH - 8, 14);
      ctx.fillStyle = item.isSelf ? '#EFF6FF' : idx % 2 === 0 ? '#F8FAFC' : '#FFFFFF';
      ctx.fill();
      if (item.isSelf) {
        ctx.strokeStyle = '#93C5FD';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      var midY = ry + (rowH - 8) * 0.5;
      drawMedal(ctx, idx + 1, 46, midY);
      drawAvatar(ctx, 96, midY, 21, item.name, item.avatarUrl, idx);

      ctx.fillStyle = item.isSelf ? '#1D4ED8' : '#1E293B';
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var showName = item.name.length > 8 ? item.name.slice(0, 8) + '...' : item.name;
      ctx.fillText(showName, 132, midY - 10);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '15px sans-serif';
      if (isDaily) {
        ctx.fillText(item.time + '秒 · ★ ' + item.stars, 132, midY + 14);
      } else {
        ctx.fillText('★ ' + item.stars + ' 星', 132, midY + 14);
      }

      ctx.fillStyle = '#2563EB';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(isDaily ? item.moves + ' 步' : '已通 ' + item.cleared + ' 关', W - 28, midY);
    }

    if (state.statusHint) {
      ctx.fillStyle = '#94A3B8';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.statusHint, W * 0.5, H - 20);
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
      if (state.dirty || ticks < 24 || ticks % 10 === 0) {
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

  function fetchFriends() {
    state.loading = true;
    state.statusHint = '';
    state.errorCode = '';
    state.dirty = true;
    renderBoard();

    if (typeof api.getFriendCloudStorage !== 'function') {
      state.loading = false;
      state.items = [];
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
            state.items = parsed.slice(0, 7);
            state.statusHint =
              parsed.length === 0
                ? '今日 ' + targetDate + ' 尚无好友完赛'
                : '今日同题 (' + targetDate + ') 按最少步数与用时排行';
          } else {
            parsed.sort(function (a, b) {
              if (b.cleared !== a.cleared) return b.cleared - a.cleared;
              return b.stars - a.stars;
            });
            state.items = parsed.slice(0, 7);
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
      state.statusHint = '暂时无法读取好友排行，已展示本机战绩';
      state.dirty = true;
      renderBoard();
    }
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
        state.dirty = true;
        renderBoard();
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
