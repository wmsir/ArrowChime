/**
 * 《箭弦清音 · ArrowChime》跨端统一分享参数编解码、安全战书签与每日无剧透战报模块
 * 零 DOM / 零 wx API 依赖，三端 100% 共用，全文件严禁 U+FE0E / U+FE0F / U+200D。
 *
 * 安全红线：
 *  - 全部参数采用严格白名单与数值范围裁剪（零 URL 自由文本透传，彻底杜绝 XSS 与敏感词注入）
 *  - 自定义工坊 (custom) 完整保留 shape/diff/obj/twist/seed（彻底修复海报深链丢参）
 *  - 每日/每周/试炼塔分享自动附带 date/week，跨期打开自动进入「往期练习态」（不发币/不入当日榜）
 */

import { getTodayKey, getWeekKey } from './levels.js';
import { SHAPES } from './shapes.js';

export const VALID_SHARE_MODES = [
  'classic',
  'clear_all',
  'twist',
  'concert',
  'daily',
  'weekly',
  'rush',
  'custom',
  'tower',
  'echo',
  'relay',
];

/** 👥 群接龙：落子历史最大长度（与 engine RELAY_MAX_MOVES 对齐） */
export const RELAY_MAX_SHARE_MOVES = 300;

/** 接龙落子历史：箭头 id 以 base36 编码，'.' 分隔（纯 [0-9a-z.]，天然免 XSS） */
export function encodeRelayMoves(ids) {
  if (!Array.isArray(ids)) return '';
  return ids
    .filter((id) => Number.isInteger(id) && id >= 0 && id < 46656)
    .slice(0, RELAY_MAX_SHARE_MOVES)
    .map((id) => id.toString(36))
    .join('.');
}

export function decodeRelayMoves(str) {
  if (typeof str !== 'string' || !str) return [];
  if (!/^[0-9a-z.]{1,1200}$/.test(str)) return [];
  const out = [];
  for (const seg of str.split('.')) {
    if (!seg || seg.length > 3) continue;
    const n = parseInt(seg, 36);
    if (Number.isInteger(n) && n >= 0) out.push(n);
    if (out.length >= RELAY_MAX_SHARE_MOVES) break;
  }
  return out;
}

function sanitizeRelayId(raw) {
  const s = String(raw == null ? '' : raw).trim().toLowerCase();
  return /^[a-z0-9]{6,12}$/.test(s) ? s : null;
}

const VALID_TWIST_PRESETS = ['none', 'basic', 'all', 'chime'];

/** 官方内置 6 条合规安全战书签（零自由输入、零 U+FE0F） */
export const SAFE_CHALLENGE_TAGS = [
  '这关我只用了最优步，敢来同题PK吗？',
  '送你一曲会唱歌的箭阵，听听能连几击！',
  '30秒内破局算你赢，接招吧！',
  '这局拨弦太解压了，快试试顺手滑出！',
  '我被这阵难住了，群里高手谁能破？',
  '满血三星破阵成功，不服来刷新纪录！',
];

export function stripVariationSelectors(str) {
  return String(str == null ? '' : str).replace(/[\uFE0E\uFE0F\u200D]/g, '');
}

function clampInt(val, min, max) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  const i = Math.floor(n);
  if (i < min) return min;
  if (i > max) return max;
  return i;
}

function parseStrictPositiveInt(val, min, max) {
  if (val === null || val === undefined || val === '') return null;
  const s = String(val).trim();
  if (!/^-?\d+$/.test(s)) return null;
  const n = parseInt(s, 10);
  if (!Number.isFinite(n) || n < min) return null;
  return Math.min(max, n);
}

function parseStrictFloat(val, min, max, decimals = 1) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < min) return null;
  const clamped = Math.min(max, n);
  const mul = Math.pow(10, decimals);
  return Math.round(clamped * mul) / mul;
}

export function isValidDateKey(str) {
  if (typeof str !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function isValidWeekKey(str) {
  return typeof str === 'string' && /^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(str);
}

export function sanitizeTagId(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).trim();
  if (!/^\d+$/.test(s)) return null;
  const idx = parseInt(s, 10);
  if (idx < 0 || idx >= SAFE_CHALLENGE_TAGS.length) return null;
  return idx;
}

export function getSafeChallengeTag(tagId) {
  const idx = sanitizeTagId(tagId);
  return idx != null ? SAFE_CHALLENGE_TAGS[idx] : '';
}

/**
 * 按本局真实成绩挑选最契合的默认安全战书签（杜绝“用了 23 步却写只用了最优步”穿帮！）
 * SAFE_CHALLENGE_TAGS 索引映射：
 *  0: 这关我只用了最优步，敢来同题PK吗？
 *  1: 送你一曲会唱歌的箭阵，听听能连几击！
 *  2: 30秒内破局算你赢，接招吧！
 *  3: 这局拨弦太解压了，快试试顺手滑出！
 *  4: 我被这阵难住了，群里高手谁能破？
 *  5: 满血三星破阵成功，不服来刷新纪录！
 */
export function pickDefaultChallengeTagId(data = {}) {
  if (!data || typeof data !== 'object') return 1;
  if (data.isHelpRequest || data.help) return 4;

  const moves = Number(data.moves);
  const parMoves = Number(data.parMoves);
  const stars = Number(data.stars);
  const elapsedSec = Number(data.elapsedSec);
  const hasResult = Number.isFinite(moves) && moves > 0;

  // 首页或局中尚未通关时：使用中性邀请文案，绝不提前宣称最优步/三星
  if (!hasResult) return 1;

  // 1. 真正打出最优步（或达成最优皇冠）
  const isPar = Boolean(data.earnedPar || data.achievedPar) || (Number.isFinite(parMoves) && parMoves > 0 && moves <= parMoves);
  if (isPar) return 0;

  // 2. 步数明显偏多（如最优 5 步却打了 23 步，或未满星且超 1.4 倍最优步）：自嘲求助挑战高手
  if (Number.isFinite(parMoves) && parMoves > 0) {
    if (moves > parMoves * 1.8) return 4;
    if (Number.isFinite(stars) && stars < 3 && moves > parMoves * 1.4) return 4;
  }

  // 3. 满血三星（且步数合理）
  if (Number.isFinite(stars) && stars >= 3) return 5;

  // 4. 30 秒内快速破局
  if (Number.isFinite(elapsedSec) && elapsedSec > 0 && elapsedSec <= 30) return 2;

  // 5. 其余通关场景：轻松解压推荐
  return 3;
}

function normalizeRawQuery(input) {
  if (!input) return {};
  if (typeof input === 'string') {
    const cleaned = input.startsWith('?') ? input.slice(1) : input;
    const out = {};
    if (!cleaned) return out;
    for (const seg of cleaned.split('&')) {
      if (!seg) continue;
      const eq = seg.indexOf('=');
      const rawK = eq >= 0 ? seg.slice(0, eq) : seg;
      const rawV = eq >= 0 ? seg.slice(eq + 1) : '';
      try {
        const k = decodeURIComponent(rawK);
        const v = decodeURIComponent(rawV);
        if (k) out[k] = v;
      } catch {
        if (rawK) out[rawK] = rawV;
      }
    }
    return out;
  }
  if (typeof URLSearchParams !== 'undefined' && input instanceof URLSearchParams) {
    const out = {};
    input.forEach((v, k) => {
      out[k] = v;
    });
    return out;
  }
  if (typeof input === 'object') {
    if (input.query && typeof input.query === 'object') {
      return { ...input.query };
    }
    return { ...input };
  }
  return {};
}

/**
 * 编码跨端规范化分享参数串（不含前导 '?'）。
 * 用于 Mobile-Web URL、微信小游戏 shareAppMessage.query 与 showShareImageMenu.entrancePath。
 */
export function encodeShareQuery(opts = {}) {
  const mode = VALID_SHARE_MODES.includes(opts.mode) ? opts.mode : 'classic';
  const pairs = [['mode', mode]];

  if (mode === 'custom') {
    const spec = opts.spec || opts.customSpec || opts;
    const shape = SHAPES[spec.shapeId || spec.shape] ? spec.shapeId || spec.shape : 'note';
    const diff = parseStrictFloat(spec.difficulty ?? spec.diff ?? 4.0, 1.0, 10.0, 1) ?? 4.0;
    const obj = (spec.objective || spec.obj) === 'clear_all' ? 'clear_all' : 'free_blue';
    const twistRaw = spec.twistPreset || spec.twist || 'none';
    const twist = VALID_TWIST_PRESETS.includes(twistRaw) ? twistRaw : 'none';
    const seed = clampInt(spec.customSeed ?? spec.seed ?? 2026, 1, 999999) ?? 2026;
    pairs.push(['shape', shape], ['diff', String(diff)], ['obj', obj], ['twist', twist], ['seed', String(seed)]);
  } else if (mode === 'relay') {
    const spec = opts.spec || opts.customSpec || {};
    const shape = SHAPES[spec.shapeId || spec.shape] ? spec.shapeId || spec.shape : 'note';
    const diff = parseStrictFloat(spec.difficulty ?? spec.diff ?? 3.0, 1.0, 10.0, 1) ?? 3.0;
    const seed = clampInt(spec.customSeed ?? spec.seed ?? 2026, 1, 999999) ?? 2026;
    const rid = sanitizeRelayId(opts.rid) || 'relay000';
    const rlv = clampInt(opts.rlv ?? 3, 1, 3) ?? 3;
    const rpc = clampInt(opts.rpc ?? 0, 0, 99) ?? 0;
    const rst = opts.rst === 'd' || opts.rst === 'f' ? opts.rst : 'a';
    pairs.push(
      ['shape', shape],
      ['diff', String(diff)],
      ['seed', String(seed)],
      ['rid', rid],
      ['rmv', encodeRelayMoves(opts.rmv)],
      ['rlv', String(rlv)],
      ['rpc', String(rpc)],
      ['rst', rst]
    );
  } else if (mode === 'daily') {
    const dateKey = isValidDateKey(opts.date) ? opts.date : getTodayKey();
    pairs.push(['date', dateKey]);
  } else if (mode === 'weekly') {
    const weekKey = isValidWeekKey(opts.week) ? opts.week : getWeekKey();
    pairs.push(['week', weekKey]);
  } else if (mode === 'tower') {
    const weekKey = isValidWeekKey(opts.week) ? opts.week : getWeekKey();
    const floor = clampInt(opts.floor ?? opts.level ?? 1, 1, 99) ?? 1;
    pairs.push(['week', weekKey], ['floor', String(floor)]);
  } else if (mode !== 'rush') {
    const levelNum = clampInt(opts.level ?? (opts.spec && opts.spec.num) ?? 1, 1, 9999) ?? 1;
    pairs.push(['level', String(levelNum)]);
  }

  const fm = parseStrictPositiveInt(opts.fm ?? opts.friendMoves, 1, 999);
  const isHelp = Boolean(opts.help || opts.isHelpRequest) && fm == null;

  if (fm != null) {
    pairs.push(['fm', String(fm)]);
    const fs = clampInt(opts.fs ?? opts.friendStars ?? 3, 1, 3) ?? 3;
    pairs.push(['fs', String(fs)]);
    const ft = parseStrictFloat(opts.ft ?? opts.friendTime, 0.1, 9999, 1);
    if (ft != null) pairs.push(['ft', String(ft)]);
  } else if (isHelp) {
    pairs.push(['help', '1']);
  }

  const tagId = sanitizeTagId(opts.tag ?? opts.tagId);
  if (tagId != null) {
    pairs.push(['tag', String(tagId)]);
  }

  return pairs.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
}

export function buildShareEntrancePath(opts = {}) {
  const q = encodeShareQuery(opts);
  return q ? `?${q}` : '';
}

/**
 * 严格白名单解析分享/启动参数，杜绝越界关号、负数步数与任意文本注入。
 */
export function parseShareQuery(input, options = {}) {
  const raw = normalizeRawQuery(input);
  const rawMode = typeof raw.mode === 'string' ? raw.mode.trim() : '';
  if (!VALID_SHARE_MODES.includes(rawMode)) {
    return { valid: false, reason: 'missing_or_invalid_mode', launchKey: '' };
  }

  const todayKey = isValidDateKey(options.todayKey) ? options.todayKey : getTodayKey();
  const weekKey = isValidWeekKey(options.weekKey) ? options.weekKey : getWeekKey();

  const hasTarget =
    rawMode === 'daily' ||
    rawMode === 'weekly' ||
    rawMode === 'custom' ||
    rawMode === 'relay' ||
    rawMode === 'tower' ||
    rawMode === 'rush' ||
    raw.level !== undefined;
  if (!hasTarget) {
    return { valid: false, reason: 'missing_target', launchKey: '' };
  }

  const fm = parseStrictPositiveInt(raw.fm, 1, 999);
  const fs = fm != null ? clampInt(raw.fs ?? 3, 1, 3) ?? 3 : null;
  const ft = fm != null ? parseStrictFloat(raw.ft, 0.1, 9999, 1) : null;
  const isHelpRequest = (raw.help === '1' || raw.help === 1 || raw.help === true) && fm == null;
  const tagId = sanitizeTagId(raw.tag);
  const tagText = tagId != null ? SAFE_CHALLENGE_TAGS[tagId] : '';

  let levelNum = 1;
  let levelIdx = 0;
  let floor = 1;
  let dateKey = null;
  let parsedWeekKey = null;
  let customSpec = null;
  let relay = null;
  let isPastPeriod = false;

  if (rawMode === 'custom') {
    const shapeId = SHAPES[raw.shape] ? raw.shape : 'note';
    const difficulty = parseStrictFloat(raw.diff ?? 4.0, 1.0, 10.0, 1) ?? 4.0;
    const objective = raw.obj === 'clear_all' ? 'clear_all' : 'free_blue';
    const twistPreset = VALID_TWIST_PRESETS.includes(raw.twist) ? raw.twist : 'none';
    const seed = clampInt(raw.seed ?? 2026, 1, 999999) ?? 2026;
    customSpec = { shapeId, difficulty, objective, twistPreset, seed };
    levelNum = seed;
  } else if (rawMode === 'relay') {
    const rid = sanitizeRelayId(raw.rid);
    if (!rid) return { valid: false, reason: 'invalid_relay', launchKey: '' };
    const shapeId = SHAPES[raw.shape] ? raw.shape : 'note';
    const difficulty = parseStrictFloat(raw.diff ?? 3.0, 1.0, 10.0, 1) ?? 3.0;
    const seed = clampInt(raw.seed ?? 2026, 1, 999999) ?? 2026;
    customSpec = { shapeId, difficulty, objective: 'free_blue', twistPreset: 'none', seed };
    relay = {
      chainId: rid,
      moves: decodeRelayMoves(raw.rmv),
      lives: clampInt(raw.rlv ?? 3, 1, 3) ?? 3,
      turns: clampInt(raw.rpc ?? 0, 0, 99) ?? 0,
      status: raw.rst === 'd' ? 'done' : raw.rst === 'f' ? 'failed' : 'active',
    };
    levelNum = seed;
  } else if (rawMode === 'daily') {
    dateKey = isValidDateKey(raw.date) ? raw.date : todayKey;
    isPastPeriod = dateKey !== todayKey;
  } else if (rawMode === 'weekly') {
    parsedWeekKey = isValidWeekKey(raw.week) ? raw.week : weekKey;
    isPastPeriod = parsedWeekKey !== weekKey;
  } else if (rawMode === 'tower') {
    parsedWeekKey = isValidWeekKey(raw.week) ? raw.week : weekKey;
    floor = clampInt(raw.floor ?? raw.level ?? 1, 1, 99) ?? 1;
    levelNum = floor;
    levelIdx = floor - 1;
    isPastPeriod = parsedWeekKey !== weekKey;
  } else if (rawMode === 'rush') {
    levelNum = 1;
    levelIdx = 0;
  } else {
    levelNum = clampInt(raw.level ?? 1, 1, 9999) ?? 1;
    levelIdx = Math.max(0, levelNum - 1);
  }

  const challengeMeta =
    fm != null || isHelpRequest || tagId != null || isPastPeriod
      ? {
          friendMoves: fm,
          friendStars: fs,
          friendTime: ft,
          isHelpRequest,
          tagId,
          tagText,
          isPastPeriod,
          date: dateKey,
          week: parsedWeekKey,
          floor: rawMode === 'tower' ? floor : null,
        }
      : null;

  const canonical = relay
    ? encodeShareQuery({
        mode: 'relay',
        spec: customSpec,
        rid: relay.chainId,
        rmv: relay.moves,
        rlv: relay.lives,
        rpc: relay.turns,
        rst: relay.status === 'done' ? 'd' : relay.status === 'failed' ? 'f' : 'a',
      })
    : encodeShareQuery({
    mode: rawMode,
    level: levelNum,
    floor,
    fm,
    fs,
    ft,
    help: isHelpRequest,
    tag: tagId,
    date: dateKey,
    week: parsedWeekKey,
    customSpec,
  });

  const shareTicket = input && typeof input === 'object' && input.shareTicket ? `&st=${String(input.shareTicket)}` : '';

  return {
    valid: true,
    mode: rawMode,
    levelNum,
    levelIdx,
    floor,
    dateKey,
    weekKey: parsedWeekKey,
    customSpec,
    relay,
    isPastPeriod,
    isHelpRequest,
    isChallenge: Boolean(fm != null || isHelpRequest || isPastPeriod),
    challengeMeta,
    launchKey: canonical + shareTicket,
  };
}

/** 规范化模式专属关卡名称，彻底告别每日/每周/工坊出现“第1关/第2026关” */
export function formatShareLevelLabel(data = {}) {
  const mode = data.mode || 'classic';
  const spec = data.spec || {};
  if (mode === 'daily') {
    return stripVariationSelectors(spec.name || `每日挑战 · ${data.date || getTodayKey()}`);
  }
  if (mode === 'weekly') {
    return stripVariationSelectors(spec.name || `每周试炼 · ${data.week || getWeekKey()}`);
  }
  if (mode === 'tower') {
    const fl = data.towerFloor || spec.floor || spec.num || 1;
    return stripVariationSelectors(`清音试炼塔 · 第 ${fl} 层`);
  }
  if (mode === 'custom') {
    return stripVariationSelectors(`自定义工坊 · ${spec.name || `#${spec.customSeed || 2026}`}`);
  }
  if (mode === 'concert') {
    return stripVariationSelectors(`第 ${spec.num || 1} 乐章 · ${spec.name || '音律乐章'}`);
  }
  if (mode === 'echo') {
    return stripVariationSelectors(`听音复刻 · 第 ${spec.num || 1} 句${spec.echoSongName ? `《${spec.echoSongName}》` : ''}`);
  }
  if (mode === 'relay') {
    return stripVariationSelectors('群接龙破阵');
  }
  if (mode === 'rush') {
    return stripVariationSelectors(`限时冲刺 · 连闯 ${data.rushStage ?? spec.num ?? 1} 波`);
  }
  return stripVariationSelectors(`第 ${spec.num || 1} 关 · ${spec.name || '箭阵'}`);
}

/** 生成合规、高点击率的分享卡片/转发标题（纯安全字符，零 U+FE0F） */
export function formatShareTitle(data = {}) {
  const mode = data.mode || 'classic';
  const label = formatShareLevelLabel(data);
  const fp = data.fingerprint ? `（#${data.fingerprint}）` : '';
  const tagText = getSafeChallengeTag(data.tagId ?? data.tag);

  if (data.isHelpRequest || data.help) {
    return stripVariationSelectors(`🆘 我被《箭弦清音》${label}${fp}难住了，谁能帮我破阵？`);
  }

  if (mode === 'relay') {
    const turns = clampInt(data.relayTurns ?? 0, 0, 99) ?? 0;
    const lives = clampInt(data.relayLives ?? 3, 0, 3) ?? 3;
    if (data.relayStatus === 'done') {
      return stripVariationSelectors(`🎉 我们群 ${turns} 棒接力破阵成功！快来看看《箭弦清音》群接龙全程`);
    }
    if (data.relayStatus === 'failed') {
      return stripVariationSelectors(`💔 群接龙第 ${turns} 棒心碎了…《箭弦清音》谁来重开一条龙？`);
    }
    return stripVariationSelectors(
      turns > 0
        ? `👥 群接龙第 ${turns + 1} 棒等你！《箭弦清音》已有 ${turns} 位群友接力，剩 ${lives} 颗心，接住这一棒`
        : '👥 《箭弦清音》群接龙开始啦！每人放飞 4 支箭，一起把蓝箭救出来'
    );
  }

  if (mode === 'tower' && (data.towerFloor || data.victoryData)) {
    const fl = data.towerFloor || data.spec?.floor || 1;
    const build = data.towerBuild ? `【${data.towerBuild}】` : '';
    return stripVariationSelectors(`🗼 我在《箭弦清音》本周试炼塔登顶 F${fl}${build}，来同周爬塔PK！`);
  }

  const vd = data.victoryData || null;
  if (vd) {
    const friendMoves = data.challengeMeta?.friendMoves ? Number(data.challengeMeta.friendMoves) : null;
    if (friendMoves && vd.moves < friendMoves) {
      const saved = friendMoves - vd.moves;
      return stripVariationSelectors(
        `⚔ 反杀成功！我比好友少用 ${saved} 步（${vd.moves}步）破掉《箭弦清音》${label}，敢接战书吗？`
      );
    }
    if (tagText) {
      return stripVariationSelectors(`《箭弦清音》${label} ${vd.moves}步破阵 · ${tagText}`);
    }
    return stripVariationSelectors(`我在《箭弦清音》${vd.moves}步通关${label}${fp}，来同题PK！`);
  }

  if (tagText) {
    return stripVariationSelectors(`《箭弦清音》${label}${fp} · ${tagText}`);
  }
  return stripVariationSelectors(`指尖拨弦奏名曲！来《箭弦清音》挑战${label}${fp}！`);
}

/**
 * 生成每日同题极简无剧透微信群接龙战报（严格零 U+FE0E / U+FE0F / U+200D）
 */
export function buildDailyEmojiReport(data = {}) {
  const dateStr = isValidDateKey(data.date)
    ? data.date
    : data.spec && typeof data.spec.id === 'string' && data.spec.id.startsWith('daily-')
      ? data.spec.id.slice(6)
      : getTodayKey();
  const stars = clampInt(data.stars ?? 3, 1, 3) ?? 3;
  const moves = clampInt(data.moves ?? 1, 1, 999) ?? 1;
  const parMoves = clampInt(data.parMoves ?? moves, 1, 999) ?? moves;
  const sec = Number.isFinite(Number(data.elapsedSec)) ? Number(data.elapsedSec).toFixed(1) : '0.0';
  const combo = clampInt(data.maxCombo ?? 1, 1, 999) ?? 1;
  const streak = clampInt(data.dailyStreak ?? 1, 0, 9999) ?? 0;
  const fp = data.fingerprint ? `#${data.fingerprint}` : '';
  const isPar = moves <= parMoves && stars === 3;
  const starBar = '★'.repeat(stars) + '☆'.repeat(3 - stars);

  // 无剧透进度块（每 2 步 1 块，最多 8 块）
  const blocks = Math.max(3, Math.min(8, Math.ceil(moves / 2)));
  const ratio = Math.min(1, parMoves / Math.max(1, moves));
  const perfectBlocks = Math.max(1, Math.round(blocks * ratio));
  const track = '🟦'.repeat(perfectBlocks) + '⬜'.repeat(Math.max(0, blocks - perfectBlocks));

  const lines = [
    `【箭弦清音 · 每日同题 ${dateStr}】${fp}`,
    `${starBar} ${moves}步(最优${parMoves}步) · ${sec}秒 · 连击×${combo}${isPar ? ' · 👑最优破阵' : ''}`,
    `${track}${streak > 0 ? ` · 🔥连签${streak}天` : ''}`,
    `♪ 演奏《${stripVariationSelectors(data.songShortName || data.songName || '卡农清泉')}》`,
  ];
  return stripVariationSelectors(lines.join('\n'));
}
