/**
 * 《箭弦清音 · ArrowChime》微信小游戏好友排行榜开放数据域（Open Data Context）
 * 支持三榜完整好友列表与垂直滑动查看：
 *  1. 闯关总榜（arrowchime_score：按主线通关数、总星数、最优皇冠排行）
 *  2. 今日同题榜（arrowchime_daily：按今日每日挑战最少步数与最快用时排行）
 *  3. 试炼塔周榜（arrowchime_tower：按本周清音试炼塔最高层数与积分排行）
 * 特性：
 *  - 修复未授权前 getUserInfo 失败导致 selfProfile 永久锁死的问题（授权后强制刷新）
 *  - 一次拉取全部三类云端记录，绝不截断前 10 名，支持触摸滑动完整浏览全部好友
 *  - 自动合并最新本机战绩防止微信云托管短暂同步延迟导致本人成绩滞后或缺失
 *  - 精准区分隐私未配置 / 待同意隐私 / 待授权好友关系 / 已拒绝需去设置，绝不误导用户
 * 全文件严格采用 100% 纯 ES5 语法、零 U+FE0E/U+FE0F/U+200D、纯 arcTo 圆角绘制。
 */

/* eslint-disable no-var, prefer-arrow-callback */
(function () {
  var api = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
  if (!api || typeof api.getSharedCanvas !== 'function') return;

  var sharedCanvas = api.getSharedCanvas();
  var ctx = sharedCanvas ? sharedCanvas.getContext('2d') : null;
  if (!sharedCanvas || !ctx) return;

  var ALL_CLOUD_KEYS = ['arrowchime_score', 'arrowchime_daily', 'arrowchime_tower', 'arrowchime_season'];
  var VALID_MONTH_TITLES = {
    '清音雅士': '🌿清音雅士',
    '听弦知音': '🎋听弦知音',
    '满月宗师': '🌙满月宗师',
  };
  var ROW_H = 60;
  var LIST_TOP = 8;

  var state = {
    visible: false,
    loading: false,
    tab: 'campaign',
    scope: 'friend',
    shareTicket: '',
    todayKey: '',
    weekKey: '',
    seasonKey: '',
    authState: 'checking',
    mainErrMsg: '',
    themeDark: false,
    themeStarry: false,
    statusHint: '',
    detailLine1: '',
    detailLine2: '',
    errorCode: '',
    selfProfile: { openId: '', nickName: '', avatarUrl: '', fetched: false },
    selfInfo: {
      cleared: 0,
      stars: 0,
      parCrowns: 0,
      bestStreak: 0,
      bestRush: 0,
      bestRushScore: 0,
      monthTitle: '',
      dailyDate: '',
      dailyMoves: 0,
      dailyTime: 0,
      dailyStars: 0,
      towerWeek: '',
      towerFloor: 0,
      towerScore: 0,
      towerBuild: '',
      seasonKey: '',
      seasonStars: 0,
      seasonPeakStars: 0,
      seasonTierIdx: 0,
      seasonRankLabel: '',
      seasonShortLabel: '',
      seasonBadge: '',
      seasonWins: 0,
      seasonMatches: 0,
      seasonBestStreak: 0,
    },
    rawFriends: null,
    lastFetchTs: 0,
    fetchSucceeded: false,
    rawGroup: null,
    groupTicket: '',
    lastGroupFetchTs: 0,
    groupFetchSucceeded: false,
    selfRank: 0,
    selfEntry: null,
    items: [],
    scrollY: 0,
    maxScrollY: 0,
    rafId: 0,
    dirty: true,
    avatarCache: {},
  };

  var AVATAR_COLORS = ['#2563EB', '#0284C7', '#059669', '#D97706', '#7C3AED', '#E11D48'];

  function getPalette() {
    if (state.themeDark) {
      if (state.themeStarry) {
        return {
          bg: '#1A1636',
          rowEven: '#251F4A',
          rowOdd: '#1F1A40',
          selfBg: '#372D73',
          selfBorder: '#A78BFA',
          selfTitle: '#EDE9FE',
          selfScore: '#C4B5FD',
          text: '#F8FAFC',
          sub: '#CBD5E1',
          muted: '#94A3B8',
          score: '#C4B5FD',
          emptyCard: '#251F4A',
          track: '#2F285C',
          thumb: '#8B5CF6',
        };
      }
      return {
        bg: '#151E32',
        rowEven: '#1E293B',
        rowOdd: '#192338',
        selfBg: '#1E3A5F',
        selfBorder: '#38BDF8',
        selfTitle: '#E0F2FE',
        selfScore: '#7DD3FC',
        text: '#F8FAFC',
        sub: '#CBD5E1',
        muted: '#94A3B8',
        score: '#38BDF8',
        emptyCard: '#1E293B',
        track: '#26354D',
        thumb: '#38BDF8',
      };
    }
    return {
      bg: '#FFFFFF',
      rowEven: '#F8FAFC',
      rowOdd: '#FFFFFF',
      selfBg: '#EFF6FF',
      selfBorder: '#3B82F6',
      selfTitle: '#1D4ED8',
      selfScore: '#1D4ED8',
      text: '#1E293B',
      sub: '#64748B',
      muted: '#94A3B8',
      score: '#2563EB',
      emptyCard: '#F8FAFC',
      track: '#E2E8F0',
      thumb: '#94A3B8',
    };
  }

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

  function sanitizeMonthTitle(raw) {
    var s = cleanText(raw || '');
    return VALID_MONTH_TITLES[s] ? s : '';
  }

  function formatMonthTitleTag(title) {
    return title && VALID_MONTH_TITLES[title] ? '[' + VALID_MONTH_TITLES[title] + ']' : '';
  }

  function fitText(c, text, maxW) {
    var str = cleanText(text);
    if (!maxW || maxW <= 0) return str;
    try {
      if (c.measureText(str).width <= maxW) return str;
      var out = str;
      while (out.length > 1 && c.measureText(out + '...').width > maxW) {
        out = out.slice(0, out.length - 1);
      }
      return out + '...';
    } catch (e) {
      return str.length > 16 ? str.slice(0, 16) + '...' : str;
    }
  }

  function getGlobalTodayKey() {
    var d = new Date(Date.now() + 8 * 3600000);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    return y + '-' + (m < 10 ? '0' + m : String(m)) + '-' + (day < 10 ? '0' + day : String(day));
  }

  function getGlobalWeekKey() {
    var d = new Date(Date.now() + 8 * 3600000);
    var dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    var weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    return d.getUTCFullYear() + '-W' + (weekNo < 10 ? '0' + weekNo : String(weekNo));
  }

  function getGlobalSeasonKey() {
    var d = new Date(Date.now() + 8 * 3600000);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    return y + '-' + (m < 10 ? '0' + m : String(m));
  }

  function fetchSelfProfile(force, cb) {
    if ((!force && state.selfProfile.fetched) || typeof api.getUserInfo !== 'function') {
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
            var oid = String(me.openId || me.openid || '');
            var nick = cleanText(me.nickName || me.nickname || '');
            var ava = String(me.avatarUrl || '');
            if (oid) state.selfProfile.openId = oid;
            if (nick) state.selfProfile.nickName = nick;
            if (ava) state.selfProfile.avatarUrl = ava;
            if (oid || nick || ava) {
              state.selfProfile.fetched = true;
            }
          }
          if (cb) cb();
        },
        fail: function () {
          // 切勿在此将 fetched 锁死为 true：未授权前必然失败，授权后必须重新拉取！
          if (cb) cb();
        },
      });
    } catch (e) {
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

  function safeParseObj(rawVal) {
    if (rawVal == null) return null;
    try {
      var obj = JSON.parse(rawVal);
      if (obj && typeof obj === 'object') return obj;
    } catch (e) {}
    return null;
  }

  function parseCampaignEntry(u, targetWeek, targetSeason) {
    var kv = findKv(u, 'arrowchime_score');
    var cleared = 0;
    var stars = 0;
    var parCrowns = 0;
    var bestRush = 0;
    var bestRushScore = 0;
    var towerFloor = 0;
    var monthTitle = '';
    var seasonTag = '';
    if (kv && kv.value != null) {
      var obj = safeParseObj(kv.value);
      if (obj) {
        var wxScore = obj.wxgame && obj.wxgame.score != null ? Number(obj.wxgame.score) : 0;
        cleared = Number(obj.cleared != null ? obj.cleared : wxScore) || 0;
        stars = Number(obj.stars || 0) || 0;
        parCrowns = Number(obj.parCrowns || 0) || 0;
        bestRush = Number(obj.bestRush || 0) || 0;
        bestRushScore = Number(obj.bestRushScore || 0) || 0;
        monthTitle = sanitizeMonthTitle(obj.monthTitle || '');
        if (!obj.towerWeek || obj.towerWeek === targetWeek) {
          towerFloor = Number(obj.towerFloor || 0) || 0;
        }
        if (obj.seasonKey && obj.seasonKey === targetSeason && obj.seasonShort) {
          seasonTag = cleanText((obj.seasonBadge ? obj.seasonBadge + '' : '') + obj.seasonShort);
        }
      } else {
        cleared = Number(kv.value) || 0;
      }
    }
    if (!towerFloor) {
      var tkv = findKv(u, 'arrowchime_tower');
      var tobj = tkv ? safeParseObj(tkv.value) : null;
      if (tobj && tobj.week === targetWeek) {
        towerFloor = Number(tobj.floor || 0) || 0;
      }
    }
    if (!seasonTag) {
      var skv0 = findKv(u, 'arrowchime_season');
      var sobj0 = skv0 ? safeParseObj(skv0.value) : null;
      if (sobj0 && sobj0.season === targetSeason && (Number(sobj0.matches || 0) > 0 || Number(sobj0.totalStars || 0) > 0)) {
        seasonTag = cleanText((sobj0.badge || '') + (sobj0.shortLabel || sobj0.rankLabel || ''));
      }
    }
    return {
      openid: String((u && (u.openid || u.openId)) || ''),
      name: cleanText((u && (u.nickname || u.nickName)) || '清音旅人'),
      avatarUrl: (u && u.avatarUrl) || '',
      cleared: cleared,
      stars: stars,
      parCrowns: parCrowns,
      bestRush: bestRush,
      bestRushScore: bestRushScore,
      monthTitle: monthTitle,
      towerFloor: towerFloor,
      seasonTag: seasonTag,
      isSelf: checkIsSelfEntry(u),
    };
  }

  function parseSeasonEntry(u, targetSeason) {
    var kv = findKv(u, 'arrowchime_season');
    var obj = kv ? safeParseObj(kv.value) : null;
    if (!obj || obj.season !== targetSeason) return null;
    var totalStars = Number(obj.totalStars || 0) || 0;
    var matches = Number(obj.matches || 0) || 0;
    if (matches <= 0 && totalStars <= 0) return null;
    var wins = Number(obj.wins || 0) || 0;
    var bestStreak = Number(obj.bestStreak || 0) || 0;
    var winRate = matches > 0 ? Math.round((wins / matches) * 100) : 0;
    return {
      openid: String((u && (u.openid || u.openId)) || ''),
      name: cleanText((u && (u.nickname || u.nickName)) || '清音旅人'),
      avatarUrl: (u && u.avatarUrl) || '',
      totalStars: totalStars,
      peakStars: Number(obj.peakStars || totalStars) || totalStars,
      tierIdx: Number(obj.tierIdx || 0) || 0,
      badge: cleanText(obj.badge || '🥉'),
      rankLabel: cleanText(obj.rankLabel || '初弦 III · 0★'),
      shortLabel: cleanText(obj.shortLabel || obj.rankLabel || '初弦III 0★'),
      wins: wins,
      matches: matches,
      winRate: winRate,
      bestStreak: bestStreak,
      isSelf: checkIsSelfEntry(u),
    };
  }

  function parseRushEntry(u) {
    var kv = findKv(u, 'arrowchime_score');
    var obj = kv ? safeParseObj(kv.value) : null;
    if (!obj) return null;
    var bestRush = Number(obj.bestRush || 0) || 0;
    var bestRushScore = Number(obj.bestRushScore || 0) || 0;
    if (bestRush <= 0 && bestRushScore <= 0) return null;
    return {
      openid: String((u && (u.openid || u.openId)) || ''),
      name: cleanText((u && (u.nickname || u.nickName)) || '清音旅人'),
      avatarUrl: (u && u.avatarUrl) || '',
      bestRush: bestRush,
      bestRushScore: bestRushScore,
      cleared: Number(obj.cleared || 0) || 0,
      isSelf: checkIsSelfEntry(u),
    };
  }

  function parseDailyEntry(u, targetDate) {
    var kv = findKv(u, 'arrowchime_daily');
    if (!kv || kv.value == null) return null;
    var obj = safeParseObj(kv.value);
    if (!obj || obj.date !== targetDate) return null;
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
  }

  function parseTowerEntry(u, targetWeek) {
    var floor = 0;
    var score = 0;
    var build = '';
    var kv = findKv(u, 'arrowchime_tower');
    var obj = kv ? safeParseObj(kv.value) : null;
    if (obj && obj.week === targetWeek) {
      floor = Number(obj.floor || 0) || 0;
      score = Number(obj.score || 0) || 0;
      build = cleanText(obj.build || '');
    }
    if (floor <= 0) {
      var skv = findKv(u, 'arrowchime_score');
      var sobj = skv ? safeParseObj(skv.value) : null;
      if (sobj && sobj.towerWeek === targetWeek && Number(sobj.towerFloor || 0) > 0) {
        floor = Number(sobj.towerFloor || 0) || 0;
        score = Number(sobj.towerScore || 0) || 0;
      }
    }
    if (floor <= 0) return null;
    return {
      openid: String((u && (u.openid || u.openId)) || ''),
      name: cleanText((u && (u.nickname || u.nickName)) || '清音旅人'),
      avatarUrl: (u && u.avatarUrl) || '',
      floor: floor,
      score: score,
      build: build,
      isSelf: checkIsSelfEntry(u),
    };
  }

  function rebuildListFromRaw() {
    var isGroup = state.scope === 'group';
    var raw = isGroup ? state.rawGroup : state.rawFriends;
    var okFetch = isGroup ? state.groupFetchSucceeded : state.fetchSucceeded;
    if (!raw || !okFetch) {
      state.items = [];
      state.selfRank = 0;
      state.selfEntry = null;
      state.scrollY = 0;
      state.maxScrollY = 0;
      return;
    }

    var tab = state.tab;
    var targetDate = state.todayKey || getGlobalTodayKey();
    var targetWeek = state.weekKey || getGlobalWeekKey();
    var targetSeason = state.seasonKey || getGlobalSeasonKey();
    var parsed = [];
    var i;

    for (i = 0; i < raw.length; i++) {
      if (tab === 'daily') {
        var de = parseDailyEntry(raw[i], targetDate);
        if (de) parsed.push(de);
      } else if (tab === 'tower') {
        var te = parseTowerEntry(raw[i], targetWeek);
        if (te) parsed.push(te);
      } else if (tab === 'season') {
        var se = parseSeasonEntry(raw[i], targetSeason);
        if (se) parsed.push(se);
      } else if (tab === 'rush') {
        var re = parseRushEntry(raw[i]);
        if (re) parsed.push(re);
      } else {
        parsed.push(parseCampaignEntry(raw[i], targetWeek, targetSeason));
      }
    }

    // 定位本人条目（先按 openId/头像/昵称，再按唯一精确成绩回退）
    var selfIdx = -1;
    for (i = 0; i < parsed.length; i++) {
      if (parsed[i].isSelf) {
        selfIdx = i;
        break;
      }
    }
    if (selfIdx === -1 && parsed.length > 0) {
      var matchedIdx = -1;
      for (i = 0; i < parsed.length; i++) {
        var p = parsed[i];
        var matchVal = false;
        if (tab === 'daily') {
          matchVal =
            state.selfInfo.dailyMoves > 0 &&
            p.moves === state.selfInfo.dailyMoves &&
            p.stars === state.selfInfo.dailyStars;
        } else if (tab === 'tower') {
          matchVal =
            state.selfInfo.towerFloor > 0 &&
            p.floor === state.selfInfo.towerFloor &&
            p.score === state.selfInfo.towerScore;
        } else if (tab === 'season') {
          matchVal =
            (state.selfInfo.seasonMatches > 0 || state.selfInfo.seasonStars > 0) &&
            p.totalStars === state.selfInfo.seasonStars &&
            p.wins === state.selfInfo.seasonWins;
        } else if (tab === 'rush') {
          matchVal =
            state.selfInfo.bestRush > 0 &&
            p.bestRush === state.selfInfo.bestRush &&
            p.bestRushScore === state.selfInfo.bestRushScore;
        } else {
          matchVal =
            state.selfInfo.cleared > 0 &&
            p.cleared === state.selfInfo.cleared &&
            p.stars === state.selfInfo.stars;
        }
        if (matchVal) {
          if (matchedIdx === -1) matchedIdx = i;
          else {
            matchedIdx = -2;
            break;
          }
        }
      }
      if (matchedIdx >= 0) {
        parsed[matchedIdx].isSelf = true;
        selfIdx = matchedIdx;
      }
    }

    // 合并本机最新战绩，避免刚通关/刚授权时因微信云托管延迟导致本人记录缺失或偏旧
    var selfName = state.selfProfile.nickName || '我';
    var selfAvatar = state.selfProfile.avatarUrl || '';
    var si = state.selfInfo;
    if (tab === 'daily') {
      if (si.dailyMoves > 0 && (!si.dailyDate || si.dailyDate === targetDate)) {
        if (selfIdx >= 0) {
          var sd = parsed[selfIdx];
          if (
            si.dailyMoves < sd.moves ||
            (si.dailyMoves === sd.moves && si.dailyTime > 0 && (sd.time <= 0 || si.dailyTime < sd.time))
          ) {
            sd.moves = si.dailyMoves;
            sd.time = si.dailyTime;
            sd.stars = Math.max(sd.stars, si.dailyStars);
          }
        } else {
          parsed.push({
            openid: state.selfProfile.openId || '__self__',
            name: selfName,
            avatarUrl: selfAvatar,
            moves: si.dailyMoves,
            time: si.dailyTime,
            stars: si.dailyStars || 3,
            isSelf: true,
          });
        }
      }
    } else if (tab === 'tower') {
      if (si.towerFloor > 0 && (!si.towerWeek || si.towerWeek === targetWeek)) {
        if (selfIdx >= 0) {
          var st = parsed[selfIdx];
          if (si.towerFloor > st.floor || (si.towerFloor === st.floor && si.towerScore > st.score)) {
            st.floor = si.towerFloor;
            st.score = si.towerScore;
            if (si.towerBuild) st.build = si.towerBuild;
          }
        } else {
          parsed.push({
            openid: state.selfProfile.openId || '__self__',
            name: selfName,
            avatarUrl: selfAvatar,
            floor: si.towerFloor,
            score: si.towerScore,
            build: si.towerBuild || '',
            isSelf: true,
          });
        }
      }
    } else if (tab === 'season') {
      if ((si.seasonMatches > 0 || si.seasonStars > 0) && (!si.seasonKey || si.seasonKey === targetSeason)) {
        var selfWr = si.seasonMatches > 0 ? Math.round((si.seasonWins / si.seasonMatches) * 100) : 0;
        if (selfIdx >= 0) {
          var ss = parsed[selfIdx];
          if (si.seasonMatches >= ss.matches || si.seasonStars > ss.totalStars) {
            ss.totalStars = si.seasonStars;
            ss.peakStars = Math.max(ss.peakStars, si.seasonPeakStars);
            ss.tierIdx = si.seasonTierIdx;
            if (si.seasonBadge) ss.badge = si.seasonBadge;
            if (si.seasonRankLabel) ss.rankLabel = si.seasonRankLabel;
            if (si.seasonShortLabel) ss.shortLabel = si.seasonShortLabel;
            ss.wins = si.seasonWins;
            ss.matches = si.seasonMatches;
            ss.winRate = selfWr;
            ss.bestStreak = Math.max(ss.bestStreak, si.seasonBestStreak);
          }
        } else {
          parsed.push({
            openid: state.selfProfile.openId || '__self__',
            name: selfName,
            avatarUrl: selfAvatar,
            totalStars: si.seasonStars,
            peakStars: si.seasonPeakStars || si.seasonStars,
            tierIdx: si.seasonTierIdx || 0,
            badge: si.seasonBadge || '🥉',
            rankLabel: si.seasonRankLabel || '初弦 III · 0★',
            shortLabel: si.seasonShortLabel || '初弦III 0★',
            wins: si.seasonWins || 0,
            matches: si.seasonMatches || 0,
            winRate: selfWr,
            bestStreak: si.seasonBestStreak || 0,
            isSelf: true,
          });
        }
      }
    } else if (tab === 'rush') {
      if (si.bestRush > 0 || si.bestRushScore > 0) {
        if (selfIdx >= 0) {
          var sr = parsed[selfIdx];
          if (si.bestRush > sr.bestRush) sr.bestRush = si.bestRush;
          if (si.bestRushScore > sr.bestRushScore) sr.bestRushScore = si.bestRushScore;
          if (si.cleared > sr.cleared) sr.cleared = si.cleared;
        } else {
          parsed.push({
            openid: state.selfProfile.openId || '__self__',
            name: selfName,
            avatarUrl: selfAvatar,
            bestRush: si.bestRush,
            bestRushScore: si.bestRushScore || 0,
            cleared: si.cleared || 0,
            isSelf: true,
          });
        }
      }
    } else {
      var selfSeasonTag =
        (si.seasonMatches > 0 || si.seasonStars > 0) && (!si.seasonKey || si.seasonKey === targetSeason) && si.seasonShortLabel
          ? cleanText((si.seasonBadge || '') + si.seasonShortLabel)
          : '';
      if (selfIdx >= 0) {
        var sc = parsed[selfIdx];
        if (si.cleared > sc.cleared) sc.cleared = si.cleared;
        if (si.stars > sc.stars) sc.stars = si.stars;
        if (si.parCrowns > sc.parCrowns) sc.parCrowns = si.parCrowns;
        if (si.bestRush > sc.bestRush) sc.bestRush = si.bestRush;
        if (si.monthTitle) sc.monthTitle = si.monthTitle;
        if (selfSeasonTag) sc.seasonTag = selfSeasonTag;
        if (si.towerFloor > sc.towerFloor && (!si.towerWeek || si.towerWeek === targetWeek)) {
          sc.towerFloor = si.towerFloor;
        }
      } else if (si.cleared > 0 || si.stars > 0 || parsed.length > 0) {
        parsed.push({
          openid: state.selfProfile.openId || '__self__',
          name: selfName,
          avatarUrl: selfAvatar,
          cleared: si.cleared,
          stars: si.stars,
          parCrowns: si.parCrowns,
          bestRush: si.bestRush,
          bestRushScore: si.bestRushScore || 0,
          monthTitle: si.monthTitle || '',
          seasonTag: selfSeasonTag,
          towerFloor: !si.towerWeek || si.towerWeek === targetWeek ? si.towerFloor : 0,
          isSelf: true,
        });
      }
    }

    // 按当前榜单规则完整排序（不截断！）
    if (tab === 'daily') {
      parsed.sort(function (a, b) {
        if (a.moves !== b.moves) return a.moves - b.moves;
        if (a.time !== b.time) return a.time - b.time;
        return b.stars - a.stars;
      });
    } else if (tab === 'tower') {
      parsed.sort(function (a, b) {
        if (b.floor !== a.floor) return b.floor - a.floor;
        return b.score - a.score;
      });
    } else if (tab === 'season') {
      parsed.sort(function (a, b) {
        if (b.totalStars !== a.totalStars) return b.totalStars - a.totalStars;
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.winRate !== a.winRate) return b.winRate - a.winRate;
        return b.bestStreak - a.bestStreak;
      });
    } else if (tab === 'rush') {
      parsed.sort(function (a, b) {
        if (b.bestRush !== a.bestRush) return b.bestRush - a.bestRush;
        if (b.bestRushScore !== a.bestRushScore) return b.bestRushScore - a.bestRushScore;
        return b.cleared - a.cleared;
      });
    } else {
      parsed.sort(function (a, b) {
        if (b.cleared !== a.cleared) return b.cleared - a.cleared;
        if (b.stars !== a.stars) return b.stars - a.stars;
        return (b.parCrowns || 0) - (a.parCrowns || 0);
      });
    }

    var selfRank = 0;
    var selfEntry = null;
    for (i = 0; i < parsed.length; i++) {
      if (parsed[i].isSelf) {
        selfRank = i + 1;
        selfEntry = parsed[i];
        break;
      }
    }

    state.items = parsed;
    state.selfRank = selfRank;
    state.selfEntry = selfEntry;
    state.errorCode = '';
    state.detailLine1 = '';
    state.detailLine2 = '';

    var H = sharedCanvas.height || 460;
    var viewH = Math.max(80, H - 94 - LIST_TOP);
    state.maxScrollY = Math.max(0, parsed.length * ROW_H - viewH);
    if (state.scrollY > state.maxScrollY) state.scrollY = state.maxScrollY;
    if (state.scrollY < 0) state.scrollY = 0;

    var scrollTip = state.maxScrollY > 0 ? ' · 上下滑动查看全部' : '';
    var scopePrefix = isGroup ? '本群 · ' : '';
    if (tab === 'daily') {
      state.statusHint =
        parsed.length === 0
          ? scopePrefix + '今日 ' + targetDate + (isGroup ? ' 尚无群友完赛' : ' 尚无好友完赛')
          : scopePrefix + '今日同题 (' + targetDate + ') · 共 ' + parsed.length + ' 人上榜' + scrollTip;
    } else if (tab === 'tower') {
      state.statusHint =
        parsed.length === 0
          ? scopePrefix + '本周 ' + targetWeek + (isGroup ? ' 尚无群友登塔' : ' 尚无好友登塔')
          : scopePrefix + '本周试炼塔 (' + targetWeek + ') · 共 ' + parsed.length + ' 人上榜' + scrollTip;
    } else if (tab === 'season') {
      state.statusHint =
        parsed.length === 0
          ? scopePrefix + '本季 (' + targetSeason + ') ' + (isGroup ? '尚无群友定级' : '尚无好友定级')
          : scopePrefix + '赛季排位 (' + targetSeason + ') · 共 ' + parsed.length + ' 人上榜' + scrollTip;
    } else if (tab === 'rush') {
      state.statusHint =
        parsed.length === 0
          ? scopePrefix + (isGroup ? '本群尚无冲刺纪录' : '尚无好友冲刺纪录')
          : scopePrefix + '60秒极限冲刺 · 共 ' + parsed.length + ' 人上榜' + scrollTip;
    } else if (isGroup) {
      state.statusHint =
        parsed.length <= 1
          ? '本群当前仅自己上榜，点击下方「邀请」邀群友同榜 PK！'
          : '本微信群 · 共 ' + parsed.length + ' 位群友上榜' + scrollTip;
    } else {
      state.statusHint =
        parsed.length <= 1
          ? '当前仅自己上榜，点击下方「邀请」叫好友同榜 PK！'
          : '共 ' + parsed.length + ' 位微信好友上榜' + scrollTip;
    }
  }

  function applyAuthBlockedCopy(authState, rawMsg) {
    state.loading = false;
    state.fetchSucceeded = false;
    state.items = [];
    state.selfRank = 0;
    state.selfEntry = null;
    state.scrollY = 0;
    state.maxScrollY = 0;
    var cleanErr = cleanText(rawMsg || '');
    if (authState === 'privacy_undeclared') {
      state.statusHint = '隐私保护指引待启用「微信朋友关系」';
      state.detailLine1 = '需在微信公众平台隐私指引勾选「微信朋友关系」';
      state.detailLine2 = '并开启官方隐私授权弹窗，审核生效后自动拉取';
      state.errorCode = cleanErr ? cleanErr.slice(0, 44) : '可点击下方「隐私指引」查看当前协议状态';
    } else if (authState === 'need_privacy') {
      state.statusHint = '请先同意《用户隐私保护指引》';
      state.detailLine1 = '同意微信官方隐私协议后';
      state.detailLine2 = '即可授权并同步完整好友列表与战绩记录！';
      state.errorCode = '请点击下方「同意隐私」完成授权';
    } else if (authState === 'scope_denied') {
      state.statusHint = '微信好友关系权限已关闭';
      state.detailLine1 = '请在权限设置页打开「使用你的微信朋友信息」';
      state.detailLine2 = '开启后返回本页面将自动同步完整好友排行！';
      state.errorCode = '请点击下方「去设置」开启权限开关';
    } else if (authState === 'need_scope') {
      state.statusHint = '尚未授权微信好友关系链';
      state.detailLine1 = '授权使用微信朋友信息后';
      state.detailLine2 = '即可查看全部好友的闯关、今日同题与试炼塔排名！';
      state.errorCode = '请点击下方「授权查看」发起系统授权';
    } else {
      state.statusHint = '当前环境暂不支持微信好友榜';
      state.detailLine1 = '请在微信客户端内打开小游戏查看好友排名';
      state.detailLine2 = '你的本机战绩已完整保存在上方卡片中';
      state.errorCode = cleanErr ? cleanErr.slice(0, 44) : '';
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
      c.font = 'bold 17px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(rankNum > 0 ? String(rankNum) : '-', cx, cy + 1);
    }
  }

  function formatRowSub(item, tab) {
    if (tab === 'daily') {
      return item.time + '秒 · ★ ' + item.stars;
    }
    if (tab === 'tower') {
      return item.build ? '积分 ' + item.score + ' · ' + item.build : '本周积分 ' + item.score;
    }
    if (tab === 'season') {
      var sp = ['胜率 ' + item.winRate + '%', item.wins + '胜/' + item.matches + '场'];
      if (item.bestStreak >= 2) sp.push(item.bestStreak + '连胜');
      return sp.join(' · ');
    }
    if (tab === 'rush') {
      return (item.bestRushScore > 0 ? '最高分 ' + item.bestRushScore + ' · ' : '') + '主线 ' + item.cleared + ' 关';
    }
    var parts = [];
    if (item.seasonTag) parts.push(item.seasonTag);
    var titleTag = formatMonthTitleTag(item.monthTitle);
    if (titleTag) parts.push(titleTag);
    parts.push('★ ' + item.stars + ' 星');
    if (item.parCrowns > 0) parts.push('冠 ' + item.parCrowns);
    if (item.towerFloor > 0) parts.push('塔 F' + item.towerFloor);
    else if (item.bestRush > 0) parts.push('冲刺 ' + item.bestRush);
    return parts.join(' · ');
  }

  function formatRowRight(item, tab) {
    if (tab === 'daily') return item.moves + ' 步';
    if (tab === 'tower') return '第 ' + item.floor + ' 层';
    if (tab === 'season') return (item.badge ? item.badge + ' ' : '') + item.shortLabel;
    if (tab === 'rush') return '连闯 ' + item.bestRush + ' 关';
    return '已通 ' + item.cleared + ' 关';
  }

  function drawSelfFooterBar(W, H, tab, pal) {
    var barH = 58;
    var barY = H - barH - 26;
    rrect(ctx, 14, barY, W - 28, barH, 14);
    ctx.fillStyle = pal.selfBg;
    ctx.fill();
    ctx.strokeStyle = pal.selfBorder;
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

    ctx.fillStyle = pal.selfTitle;
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    var rankTag = rankNum > 0 ? ' · 第' + rankNum + '名' : ' · 本机';
    ctx.fillText(fitText(ctx, selfName + ' (我)' + rankTag, W - 270), 126, midY - 10);

    ctx.fillStyle = pal.sub;
    ctx.font = '14px sans-serif';
    var rightTxt = '';
    var subTxt = '';
    if (tab === 'daily') {
      var dMoves = state.selfEntry ? state.selfEntry.moves : state.selfInfo.dailyMoves;
      var dTime = state.selfEntry ? state.selfEntry.time : state.selfInfo.dailyTime;
      var dStars = state.selfEntry ? state.selfEntry.stars : state.selfInfo.dailyStars;
      subTxt = dMoves > 0 ? dTime + '秒 · ★ ' + dStars : '今日尚未完成每日同题';
      rightTxt = dMoves > 0 ? dMoves + ' 步' : '未挑战';
    } else if (tab === 'tower') {
      var tFloor = state.selfEntry ? state.selfEntry.floor : state.selfInfo.towerFloor;
      var tScore = state.selfEntry ? state.selfEntry.score : state.selfInfo.towerScore;
      subTxt = tFloor > 0 ? '本周最高积分 ' + tScore : '本周尚未挑战清音试炼塔';
      rightTxt = tFloor > 0 ? '第 ' + tFloor + ' 层' : '未登塔';
    } else if (tab === 'season') {
      var sMatches = state.selfEntry ? state.selfEntry.matches : state.selfInfo.seasonMatches;
      var sWins = state.selfEntry ? state.selfEntry.wins : state.selfInfo.seasonWins;
      var sStars = state.selfEntry ? state.selfEntry.totalStars : state.selfInfo.seasonStars;
      var sShort = state.selfEntry ? state.selfEntry.shortLabel : state.selfInfo.seasonShortLabel;
      var sBadge = state.selfEntry ? state.selfEntry.badge : state.selfInfo.seasonBadge;
      var sWr = sMatches > 0 ? Math.round((sWins / sMatches) * 100) : 0;
      subTxt = sMatches > 0 || sStars > 0 ? '胜率 ' + sWr + '% · ' + sWins + '胜/' + sMatches + '场' : '本季尚未参与赛季排位';
      rightTxt = sMatches > 0 || sStars > 0 ? (sBadge ? sBadge + ' ' : '') + (sShort || '初弦III') : '未定级';
    } else if (tab === 'rush') {
      var rStage = state.selfEntry ? state.selfEntry.bestRush : state.selfInfo.bestRush;
      var rScore = state.selfEntry ? state.selfEntry.bestRushScore : state.selfInfo.bestRushScore;
      subTxt = rStage > 0 ? (rScore > 0 ? '最高积分 ' + rScore : '60秒极限冲刺最佳纪录') : '尚未体验 60 秒限时冲刺';
      rightTxt = rStage > 0 ? '连闯 ' + rStage + ' 关' : '未冲刺';
    } else {
      var cCleared = state.selfEntry ? state.selfEntry.cleared : state.selfInfo.cleared;
      var cStars = state.selfEntry ? state.selfEntry.stars : state.selfInfo.stars;
      var cPar = state.selfEntry ? state.selfEntry.parCrowns : state.selfInfo.parCrowns;
      var cTitle = formatMonthTitleTag(
        (state.selfEntry && state.selfEntry.monthTitle) || state.selfInfo.monthTitle
      );
      subTxt = (cTitle ? cTitle + ' · ' : '') + '★ ' + cStars + ' 星' + (cPar > 0 ? ' · 冠 ' + cPar : '');
      rightTxt = '已通 ' + cCleared + ' 关';
    }
    ctx.fillText(fitText(ctx, subTxt, W - 270), 126, midY + 13);

    ctx.fillStyle = pal.selfScore;
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(rightTxt, W - 28, midY);
  }

  function renderBoard() {
    var W = sharedCanvas.width || 600;
    var H = sharedCanvas.height || 460;
    var tab = state.tab;
    var pal = getPalette();
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, W, H);

    if (state.loading) {
      ctx.fillStyle = pal.sub;
      ctx.font = '21px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      var isGroupLoad = state.scope === 'group';
      var loadTxt =
        tab === 'daily'
          ? isGroupLoad
            ? '正在同步今日同题群友成绩...'
            : '正在同步今日同题好友成绩...'
          : tab === 'tower'
            ? isGroupLoad
              ? '正在同步本周试炼塔群友成绩...'
              : '正在同步本周试炼塔好友成绩...'
            : tab === 'season'
              ? isGroupLoad
                ? '正在同步本群赛季段位排名...'
                : '正在同步好友赛季段位排名...'
              : tab === 'rush'
                ? isGroupLoad
                  ? '正在同步本群冲刺手速榜...'
                  : '正在同步好友冲刺手速榜...'
                : isGroupLoad
                  ? '正在同步本微信群闯关成绩...'
                  : '正在同步微信好友闯关成绩...';
      ctx.fillText(loadTxt, W * 0.5, H * 0.43);
      ctx.fillStyle = pal.muted;
      ctx.font = '17px sans-serif';
      var selfPreview =
        tab === 'daily'
          ? state.selfInfo.dailyMoves > 0
            ? '我今日成绩：' + state.selfInfo.dailyMoves + ' 步 · ' + state.selfInfo.dailyTime + '秒'
            : '今日每日挑战尚未通关'
          : tab === 'tower'
            ? state.selfInfo.towerFloor > 0
              ? '我本周试炼塔：第 ' + state.selfInfo.towerFloor + ' 层 · 积分 ' + state.selfInfo.towerScore
              : '本周清音试炼塔尚未挑战'
            : tab === 'season'
              ? state.selfInfo.seasonMatches > 0 || state.selfInfo.seasonStars > 0
                ? '我本季段位：' + (state.selfInfo.seasonBadge || '') + ' ' + (state.selfInfo.seasonRankLabel || '初弦')
                : '本季清音排位尚未定级'
              : tab === 'rush'
                ? state.selfInfo.bestRush > 0
                  ? '我冲刺纪录：连闯 ' + state.selfInfo.bestRush + ' 关'
                  : '60 秒限时冲刺尚未挑战'
                : '我的战绩：已通 ' + state.selfInfo.cleared + ' 关 · ★ ' + state.selfInfo.stars;
      ctx.fillText(fitText(ctx, selfPreview, W - 60), W * 0.5, H * 0.55);
      return;
    }

    var list = state.items || [];
    if (!list.length) {
      rrect(ctx, 20, 18, W - 40, 86, 18);
      ctx.fillStyle = pal.selfBg;
      ctx.fill();
      ctx.strokeStyle = pal.selfBorder;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawMedal(ctx, 1, 56, 61);
      drawAvatar(ctx, 108, 61, 24, state.selfProfile.nickName || '我', state.selfProfile.avatarUrl || '', 0);
      ctx.fillStyle = pal.selfTitle;
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var selfTitle =
        tab === 'daily'
          ? '我（今日同题）'
          : tab === 'tower'
            ? '我（本周试炼塔）'
            : tab === 'season'
              ? '我（赛季排位）'
              : tab === 'rush'
                ? '我（冲刺手速）'
                : '我（闯关战绩）';
      ctx.fillText(selfTitle, 148, 48);
      ctx.fillStyle = pal.sub;
      ctx.font = '16px sans-serif';
      var emptySub = '';
      var emptyRight = '';
      if (tab === 'daily') {
        emptySub =
          state.selfInfo.dailyMoves > 0
            ? '用时 ' + state.selfInfo.dailyTime + '秒 · ★ ' + state.selfInfo.dailyStars
            : '快去完成今日每日挑战上榜吧';
        emptyRight = state.selfInfo.dailyMoves > 0 ? state.selfInfo.dailyMoves + ' 步' : '未挑战';
      } else if (tab === 'tower') {
        emptySub =
          state.selfInfo.towerFloor > 0
            ? '本周积分 ' + state.selfInfo.towerScore
            : '快去挑战清音试炼塔争当本周榜首';
        emptyRight = state.selfInfo.towerFloor > 0 ? '第 ' + state.selfInfo.towerFloor + ' 层' : '未登塔';
      } else if (tab === 'season') {
        var eWr = state.selfInfo.seasonMatches > 0 ? Math.round((state.selfInfo.seasonWins / state.selfInfo.seasonMatches) * 100) : 0;
        emptySub =
          state.selfInfo.seasonMatches > 0 || state.selfInfo.seasonStars > 0
            ? '胜率 ' + eWr + '% · ' + state.selfInfo.seasonWins + '胜/' + state.selfInfo.seasonMatches + '场'
            : '打一局 1v1 赛季排位即可定级上榜';
        emptyRight =
          state.selfInfo.seasonMatches > 0 || state.selfInfo.seasonStars > 0
            ? (state.selfInfo.seasonBadge || '') + ' ' + (state.selfInfo.seasonShortLabel || '初弦')
            : '未定级';
      } else if (tab === 'rush') {
        emptySub =
          state.selfInfo.bestRush > 0
            ? '最高分 ' + (state.selfInfo.bestRushScore || 0)
            : '快去挑战 60 秒限时冲刺刷新手速纪录';
        emptyRight = state.selfInfo.bestRush > 0 ? '连闯 ' + state.selfInfo.bestRush + ' 关' : '未冲刺';
      } else {
        emptySub =
          '累计 ★ ' +
          state.selfInfo.stars +
          ' 星' +
          (state.selfInfo.parCrowns > 0 ? ' · 冠 ' + state.selfInfo.parCrowns : '');
        emptyRight = '已通 ' + state.selfInfo.cleared + ' 关';
      }
      ctx.fillText(fitText(ctx, emptySub, W - 290), 148, 77);
      ctx.fillStyle = pal.selfScore;
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(emptyRight, W - 36, 61);

      rrect(ctx, 20, 122, W - 40, H - 142, 18);
      ctx.fillStyle = pal.emptyCard;
      ctx.fill();

      var isGroupEmpty = state.scope === 'group';
      ctx.fillStyle = pal.text;
      ctx.font = 'bold 21px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        fitText(
          ctx,
          state.statusHint ||
            (tab === 'daily'
              ? isGroupEmpty
                ? '今日还没有群友完成每日同题'
                : '今日还没有好友完成每日同题'
              : tab === 'tower'
                ? isGroupEmpty
                  ? '本周还没有群友挑战试炼塔'
                  : '本周还没有好友挑战试炼塔'
                : tab === 'season'
                  ? isGroupEmpty
                    ? '本季还没有群友参与赛季排位'
                    : '本季还没有好友参与赛季排位'
                  : tab === 'rush'
                    ? isGroupEmpty
                      ? '本群还没有冲刺手速纪录'
                      : '还没有好友刷新冲刺纪录'
                    : isGroupEmpty
                      ? '本群还没有群友加入《箭弦清音》'
                      : '还没有好友加入《箭弦清音》'),
          W - 76
        ),
        W * 0.5,
        208
      );

      ctx.fillStyle = pal.sub;
      ctx.font = '18px sans-serif';
      var line1 =
        state.detailLine1 ||
        (tab === 'daily'
          ? '每天全球同一套箭阵题，比拼最少步数与用时'
          : tab === 'tower'
            ? '每周全球同种子肉鸽爬塔，比拼层数与积分'
            : tab === 'season'
              ? '每月 7 大段位 1v1 竞速排位，升星冲击清音王者'
              : tab === 'rush'
                ? '60 秒极速逃脱连闯，每救 1 支蓝箭 +15 秒'
                : isGroupEmpty
                  ? '点击下方「邀请」转发到本微信群'
                  : '点击下方「邀请」转发给微信好友');
      var line2 =
        state.detailLine2 ||
        (tab === 'daily'
          ? isGroupEmpty
            ? '点击下方「邀请」叫群友一起挑战今日同题！'
            : '点击下方「邀请」叫好友一起挑战今日同题！'
          : tab === 'tower'
            ? isGroupEmpty
              ? '通关即可自动同步记录并冲击本群周榜！'
              : '通关即可自动同步记录并冲击好友周榜！'
            : tab === 'season'
              ? '完成首局排位即可同步段位徽章与好友同榜争锋！'
              : tab === 'rush'
                ? '刷新你的限时冲刺最高波次即可登上手速榜！'
                : isGroupEmpty
                  ? '群友通关后即可在此实时同榜 PK！'
                  : '好友通关后即可在此实时同榜 PK！');
      ctx.fillText(fitText(ctx, line1, W - 76), W * 0.5, 256);
      ctx.fillText(fitText(ctx, line2, W - 76), W * 0.5, 290);

      if (state.errorCode) {
        ctx.fillStyle = pal.muted;
        ctx.font = '15px sans-serif';
        ctx.fillText(fitText(ctx, state.errorCode, W - 76), W * 0.5, H - 46);
      }
      return;
    }

    // 可视滚动区域（为底部本人排名卡片 58px + 底部状态提示 26px 预留完整安全空间）
    var listBottom = H - 94;
    var viewH = Math.max(80, listBottom - LIST_TOP);
    state.maxScrollY = Math.max(0, list.length * ROW_H - viewH);
    if (state.scrollY > state.maxScrollY) state.scrollY = state.maxScrollY;
    if (state.scrollY < 0) state.scrollY = 0;

    var hasScroll = state.maxScrollY > 0;
    var rowRightPad = hasScroll ? 24 : 14;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, LIST_TOP, W, viewH);
    ctx.clip();

    var firstIdx = Math.max(0, Math.floor(state.scrollY / ROW_H) - 1);
    var lastIdx = Math.min(list.length - 1, Math.ceil((state.scrollY + viewH) / ROW_H) + 1);
    for (var idx = firstIdx; idx <= lastIdx; idx++) {
      var item = list[idx];
      var ry = LIST_TOP + idx * ROW_H - state.scrollY;
      var cardW = W - 14 - rowRightPad;
      rrect(ctx, 14, ry, cardW, ROW_H - 6, 13);
      ctx.fillStyle = item.isSelf ? pal.selfBg : idx % 2 === 0 ? pal.rowEven : pal.rowOdd;
      ctx.fill();
      if (item.isSelf) {
        ctx.strokeStyle = pal.selfBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      var midY = ry + (ROW_H - 6) * 0.5;
      drawMedal(ctx, idx + 1, 46, midY);
      drawAvatar(ctx, 94, midY, 19, item.name, item.avatarUrl, idx);

      ctx.fillStyle = item.isSelf ? pal.selfTitle : pal.text;
      ctx.font = 'bold 19px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var labelName = item.isSelf ? item.name + ' (我)' : item.name;
      ctx.fillText(fitText(ctx, labelName, cardW - 236), 126, midY - 10);

      ctx.fillStyle = pal.sub;
      ctx.font = '14px sans-serif';
      ctx.fillText(fitText(ctx, formatRowSub(item, tab), cardW - 236), 126, midY + 12);

      ctx.fillStyle = item.isSelf ? pal.selfScore : pal.score;
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(formatRowRight(item, tab), 14 + cardW - 14, midY);
    }

    // 滚动条指示器（好友超过一屏时清晰提示可下滑查看完整列表）
    if (hasScroll) {
      var trackX = W - 12;
      var trackY = LIST_TOP + 4;
      var trackH = Math.max(40, viewH - 8);
      var totalContentH = list.length * ROW_H;
      var thumbH = Math.max(36, Math.round((viewH / totalContentH) * trackH));
      var thumbRatio = state.maxScrollY > 0 ? state.scrollY / state.maxScrollY : 0;
      var thumbY = trackY + Math.round((trackH - thumbH) * thumbRatio);
      rrect(ctx, trackX, trackY, 6, trackH, 3);
      ctx.fillStyle = pal.track;
      ctx.fill();
      rrect(ctx, trackX, thumbY, 6, thumbH, 3);
      ctx.fillStyle = pal.thumb;
      ctx.fill();
    }

    ctx.restore();

    // 底部固定展示本人真实排名条（即使本人在第 20 名也随时清晰可见！）
    drawSelfFooterBar(W, H, tab, pal);

    if (state.statusHint) {
      ctx.fillStyle = pal.muted;
      ctx.font = '14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fitText(ctx, state.statusHint, W - 28), W * 0.5, H - 13);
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
      if (state.dirty || ticks < 16 || ticks % 15 === 0) {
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
      applyAuthBlockedCopy('unsupported', '');
      state.dirty = true;
      renderBoard();
      return;
    }

    try {
      api.getFriendCloudStorage({
        keyList: ALL_CLOUD_KEYS,
        success: function (res) {
          state.rawFriends = (res && res.data) || [];
          state.lastFetchTs = Date.now();
          state.fetchSucceeded = true;
          state.loading = false;
          rebuildListFromRaw();
          state.dirty = true;
          renderBoard();
        },
        fail: function (err) {
          var msg = err && err.errMsg ? String(err.errMsg) : '';
          var low = msg.toLowerCase();
          state.rawFriends = null;
          state.fetchSucceeded = false;
          if (
            low.indexOf('not declared') !== -1 ||
            low.indexOf('go to mp') !== -1 ||
            low.indexOf('no privacy') !== -1 ||
            low.indexOf('112') !== -1
          ) {
            applyAuthBlockedCopy('privacy_undeclared', msg);
          } else if (low.indexOf('privacy') !== -1) {
            applyAuthBlockedCopy('need_privacy', msg);
          } else if (low.indexOf('auth') !== -1 || low.indexOf('deny') !== -1) {
            applyAuthBlockedCopy(state.authState === 'scope_denied' ? 'scope_denied' : 'need_scope', msg);
          } else {
            state.loading = false;
            state.items = [];
            state.selfRank = 0;
            state.selfEntry = null;
            state.statusHint = '暂时无法获取好友排行，已展示本机战绩';
            state.detailLine1 = '请检查网络连接或点击右上角刷新重试';
            state.detailLine2 = '你的闯关、今日同题与试炼塔成绩已保存在本机';
            state.errorCode = cleanText(msg).slice(0, 44);
          }
          state.dirty = true;
          renderBoard();
        },
      });
    } catch (e) {
      state.loading = false;
      state.fetchSucceeded = false;
      state.items = [];
      state.selfRank = 0;
      state.selfEntry = null;
      state.statusHint = '暂时无法读取好友排行，已展示本机战绩';
      state.dirty = true;
      renderBoard();
    }
  }

  function queryGroupStorage() {
    if (!state.shareTicket) {
      state.loading = false;
      state.rawGroup = null;
      state.groupFetchSucceeded = false;
      state.items = [];
      state.selfRank = 0;
      state.selfEntry = null;
      state.statusHint = '需从微信群分享卡片进入以查看群排行';
      state.detailLine1 = '先点击下方「邀请」将本局转发到微信群';
      state.detailLine2 = '再从群聊卡片点开，即可与全群棋友同榜 PK！';
      state.errorCode = '';
      state.dirty = true;
      renderBoard();
      return;
    }
    if (typeof api.getGroupCloudStorage !== 'function') {
      applyAuthBlockedCopy('unsupported', '');
      state.dirty = true;
      renderBoard();
      return;
    }

    var ticket = state.shareTicket;
    try {
      api.getGroupCloudStorage({
        shareTicket: ticket,
        keyList: ALL_CLOUD_KEYS,
        success: function (res) {
          state.rawGroup = (res && res.data) || [];
          state.groupTicket = ticket;
          state.lastGroupFetchTs = Date.now();
          state.groupFetchSucceeded = true;
          state.loading = false;
          rebuildListFromRaw();
          state.dirty = true;
          renderBoard();
        },
        fail: function (err) {
          var msg = err && err.errMsg ? String(err.errMsg) : '';
          var low = msg.toLowerCase();
          state.rawGroup = null;
          state.groupFetchSucceeded = false;
          if (
            low.indexOf('not declared') !== -1 ||
            low.indexOf('go to mp') !== -1 ||
            low.indexOf('no privacy') !== -1 ||
            low.indexOf('112') !== -1
          ) {
            applyAuthBlockedCopy('privacy_undeclared', msg);
          } else if (low.indexOf('privacy') !== -1) {
            applyAuthBlockedCopy('need_privacy', msg);
          } else if (low.indexOf('auth') !== -1 || low.indexOf('deny') !== -1) {
            applyAuthBlockedCopy(state.authState === 'scope_denied' ? 'scope_denied' : 'need_scope', msg);
          } else {
            state.loading = false;
            state.items = [];
            state.selfRank = 0;
            state.selfEntry = null;
            state.statusHint = '暂时无法获取本群排行，请从群卡片重新进入';
            state.detailLine1 = '群凭证可能已过期或网络波动';
            state.detailLine2 = '可切回「全部好友」或重新从微信群分享卡进入';
            state.errorCode = cleanText(msg).slice(0, 44);
          }
          state.dirty = true;
          renderBoard();
        },
      });
    } catch (e) {
      state.loading = false;
      state.groupFetchSucceeded = false;
      state.items = [];
      state.selfRank = 0;
      state.selfEntry = null;
      state.statusHint = '暂时无法读取本群排行，已展示本机战绩';
      state.dirty = true;
      renderBoard();
    }
  }

  function fetchFriends(forceRefreshSelf, forceNetwork) {
    if (
      state.authState === 'privacy_undeclared' ||
      state.authState === 'need_privacy' ||
      state.authState === 'scope_denied' ||
      state.authState === 'need_scope' ||
      state.authState === 'unsupported'
    ) {
      applyAuthBlockedCopy(state.authState, state.mainErrMsg);
      state.dirty = true;
      renderBoard();
      return;
    }

    var isGroup = state.scope === 'group';
    if (isGroup) {
      if (
        !forceNetwork &&
        !forceRefreshSelf &&
        state.groupFetchSucceeded &&
        state.rawGroup &&
        state.groupTicket === state.shareTicket &&
        Date.now() - state.lastGroupFetchTs < 15000
      ) {
        state.loading = false;
        rebuildListFromRaw();
        state.dirty = true;
        renderBoard();
        return;
      }
      state.loading = true;
      state.statusHint = '';
      state.detailLine1 = '';
      state.detailLine2 = '';
      state.errorCode = '';
      state.dirty = true;
      renderBoard();
      fetchSelfProfile(Boolean(forceRefreshSelf), queryGroupStorage);
      return;
    }

    // 已有新鲜缓存且非强制刷新（如仅切换 Tab）：瞬间切换，零闪烁零重复请求！
    if (
      !forceNetwork &&
      !forceRefreshSelf &&
      state.fetchSucceeded &&
      state.rawFriends &&
      Date.now() - state.lastFetchTs < 15000
    ) {
      state.loading = false;
      rebuildListFromRaw();
      state.dirty = true;
      renderBoard();
      return;
    }

    state.loading = true;
    state.statusHint = '';
    state.detailLine1 = '';
    state.detailLine2 = '';
    state.errorCode = '';
    state.dirty = true;
    renderBoard();
    fetchSelfProfile(Boolean(forceRefreshSelf), queryFriendStorage);
  }

  renderBoard();

  if (typeof api.onMessage === 'function') {
    api.onMessage(function (msg) {
      if (!msg || typeof msg !== 'object') return;
      if (msg.todayKey) state.todayKey = String(msg.todayKey);
      if (msg.weekKey) state.weekKey = String(msg.weekKey);
      if (msg.seasonKey) state.seasonKey = String(msg.seasonKey);
      if (
        msg.tab === 'daily' ||
        msg.tab === 'campaign' ||
        msg.tab === 'tower' ||
        msg.tab === 'season' ||
        msg.tab === 'rush'
      ) {
        if (state.tab !== msg.tab) {
          state.tab = msg.tab;
          state.scrollY = 0;
        }
      }
      if (msg.scope === 'friend' || msg.scope === 'group') {
        if (state.scope !== msg.scope) {
          state.scope = msg.scope;
          state.scrollY = 0;
        }
      }
      if (msg.shareTicket != null) {
        var nextTicket = String(msg.shareTicket || '');
        if (nextTicket !== state.shareTicket) {
          state.shareTicket = nextTicket;
          state.groupFetchSucceeded = false;
        }
      }
      if (msg.authState) state.authState = String(msg.authState);
      if (msg.errMsg != null) state.mainErrMsg = String(msg.errMsg);
      if (msg.themeDark != null) state.themeDark = Boolean(msg.themeDark);
      if (msg.themeStarry != null) state.themeStarry = Boolean(msg.themeStarry);
      if (msg.self && typeof msg.self === 'object') {
        state.selfInfo = {
          cleared: Number(msg.self.cleared || 0) || 0,
          stars: Number(msg.self.stars || 0) || 0,
          parCrowns: Number(msg.self.parCrowns || 0) || 0,
          bestStreak: Number(msg.self.bestStreak || 0) || 0,
          bestRush: Number(msg.self.bestRush || 0) || 0,
          bestRushScore: Number(msg.self.bestRushScore || 0) || 0,
          monthTitle: sanitizeMonthTitle(msg.self.monthTitle || ''),
          dailyDate: String(msg.self.dailyDate || ''),
          dailyMoves: Number(msg.self.dailyMoves || 0) || 0,
          dailyTime: Number(msg.self.dailyTime || 0) || 0,
          dailyStars: Number(msg.self.dailyStars || 0) || 0,
          towerWeek: String(msg.self.towerWeek || ''),
          towerFloor: Number(msg.self.towerFloor || 0) || 0,
          towerScore: Number(msg.self.towerScore || 0) || 0,
          towerBuild: cleanText(msg.self.towerBuild || ''),
          seasonKey: String(msg.self.seasonKey || ''),
          seasonStars: Number(msg.self.seasonStars || 0) || 0,
          seasonPeakStars: Number(msg.self.seasonPeakStars || 0) || 0,
          seasonTierIdx: Number(msg.self.seasonTierIdx || 0) || 0,
          seasonRankLabel: cleanText(msg.self.seasonRankLabel || ''),
          seasonShortLabel: cleanText(msg.self.seasonShortLabel || ''),
          seasonBadge: cleanText(msg.self.seasonBadge || ''),
          seasonWins: Number(msg.self.seasonWins || 0) || 0,
          seasonMatches: Number(msg.self.seasonMatches || 0) || 0,
          seasonBestStreak: Number(msg.self.seasonBestStreak || 0) || 0,
        };
      }

      if (msg.type === 'init') {
        // init 时不要在未授权前强调 getUserInfo（避免触发隐私报错），只刷新画布即可
        state.dirty = true;
        renderBoard();
      } else if (msg.type === 'show_friend_rank') {
        state.visible = true;
        startLoop();
        fetchFriends(Boolean(msg.forceRefreshSelf), Boolean(msg.forceFetch));
      } else if (msg.type === 'scroll_friend_rank') {
        var dy = Number(msg.dy || 0) || 0;
        if (state.maxScrollY > 0 && dy !== 0) {
          state.scrollY = Math.max(0, Math.min(state.maxScrollY, state.scrollY + dy));
          state.dirty = true;
          renderBoard();
        }
      } else if (msg.type === 'page_friend_rank') {
        var dir = Number(msg.dir || 0) || 0;
        if (state.maxScrollY > 0 && dir !== 0) {
          var step = ROW_H * 4;
          state.scrollY = Math.max(0, Math.min(state.maxScrollY, state.scrollY + dir * step));
          state.dirty = true;
          renderBoard();
        }
      } else if (msg.type === 'hide_friend_rank') {
        stopLoop();
      }
    });
  }
})();
