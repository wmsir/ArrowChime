/**
 * 《箭弦清音 · ArrowChime》闯关之路（主线整合编排层）
 * 零 DOM / 零 wx API 依赖，三端 100% 共用，全文件严禁 U+FE0E / U+FE0F / U+200D。
 *
 * 设计要点：
 *  - 只有一条主线：玩家看到的「第 N 关」就是闯关之路的步数，回答得出「你打到第几关了」。
 *  - 不新造关卡：每一步都映射到四大战役模式 + 听音复刻里早已确定性生成的关卡（关卡指纹零漂移，
 *    老存档 completed 记录原样生效）。
 *  - 每 12 步为一个循环：10 个蓝箭主线关（第 10 个是原生关主波次 → 关主战）+ 2 个插曲：
 *      位置 5  = 变奏插曲，按循环轮换「全图清空 → 机关奇遇 → 音律乐章」；
 *      位置 10 = 听音复刻插曲（每个循环 1 关）。
 *  - 模式与功能按主线进度逐步解锁（拉开到前 60 步），不再在前 5 关全部塞给新手。
 */

export const JOURNEY_BLOCK_SIZE = 12;

/** 每个 12 步循环内，主线蓝箭关所在位置（0-based）与对应的 10 关内序号 */
const CLASSIC_SLOTS = [0, 1, 2, 3, 5, 6, 7, 8, 10, 11];
const SLOT_TO_CLASSIC_POS = { 0: 0, 1: 1, 2: 2, 3: 3, 5: 4, 6: 5, 7: 6, 8: 7, 10: 8, 11: 9 };
const VARIATION_SLOT = 4;
const ECHO_SLOT = 9;
const VARIATION_ROTATION = ['clear_all', 'twist', 'concert'];

export const JOURNEY_INTERLUDE_INFO = {
  clear_all: { icon: '✨', label: '变奏 · 全图清空', short: '全清变奏' },
  twist: { icon: '🧩', label: '变奏 · 机关奇遇', short: '机关变奏' },
  concert: { icon: '🎼', label: '变奏 · 音律乐章', short: '乐章变奏' },
  echo: { icon: '🎧', label: '插曲 · 听音复刻', short: '听音插曲' },
};

/**
 * 按主线进度（已通过的步数）解锁模式与玩法。
 * 数字 = 需要已完成的闯关之路步数（例如 clear_all: 5 表示打完第 5 步「全清变奏」后在首页开放自由模式）。
 */
export const JOURNEY_UNLOCKS = {
  season: 3,
  clear_all: 5,
  endgame: 6,
  daily: 7,
  echo: 10,
  relay: 12,
  twist: 17,
  weekly: 24,
  concert: 29,
  rush: 36,
  tower: 48,
  custom: 60,
};

export const JOURNEY_UNLOCK_LABELS = {
  season: '赛季排位',
  clear_all: '全图清空',
  endgame: '每日残局',
  daily: '每日挑战',
  echo: '听音复刻',
  relay: '群接龙破阵',
  twist: '机关奇遇',
  weekly: '每周试炼',
  concert: '音律乐章',
  rush: '限时冲刺',
  tower: '清音试炼塔',
  custom: '自定义工坊',
};

/** 新玩法解锁仪式卡片文案：图标 + 名称 + 一句话卖点（结算页「🔓 新玩法开放 · 去试试」） */
export const JOURNEY_UNLOCK_INFO = {
  season: { icon: '👑', name: '清音赛季排位', pitch: '月度 7 大段位 1v1 竞速，升星晋级冲击王者' },
  clear_all: { icon: '✨', name: '全图清空', pitch: '把整盘箭头一支不剩全部放飞' },
  endgame: { icon: '🎯', name: '每日极限残局', pitch: '1 颗红心 + 严格限步，30 秒一箭定音考智商' },
  daily: { icon: '📅', name: '每日挑战', pitch: '每天一道全球同题，连签拿奖励' },
  echo: { icon: '🎧', name: '听音复刻', pitch: '听一句名曲，按顺序把它奏回来' },
  relay: { icon: '👥', name: '群接龙破阵', pitch: '每人 4 支箭，和群友接力救蓝箭' },
  twist: { icon: '🧩', name: '机关奇遇', pitch: '金钥、冰封、棱镜、穿云等十大机关轮番登场' },
  weekly: { icon: '🗓', name: '每周试炼', pitch: '一周一题的高难同题挑战' },
  concert: { icon: '🎼', name: '音律乐章', pitch: '踩着真节拍放飞，冲击 SSS 评级' },
  rush: { icon: '⚡', name: '限时冲刺', pitch: '60 秒连闯，越快越高分' },
  tower: { icon: '🗼', name: '清音试炼塔', pitch: '每周爬塔，三选一音律祝福' },
  custom: { icon: '🛠', name: '自定义工坊', pitch: '自选剪影、难度与机关，出题考好友' },
};

function toStepIdx(stepIdx) {
  const n = Math.floor(Number(stepIdx));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * 计算闯关之路第 stepIdx 步（0-based）的确定性映射。
 * @returns {{ stepIdx:number, num:number, block:number, slot:number, mode:string, levelIdx:number,
 *            kind:'main'|'boss'|'interlude', interlude:string|null, isBoss:boolean, label:string, icon:string }}
 */
export function getJourneyStep(stepIdx) {
  const idx = toStepIdx(stepIdx);
  const block = Math.floor(idx / JOURNEY_BLOCK_SIZE);
  const slot = idx % JOURNEY_BLOCK_SIZE;

  if (slot === VARIATION_SLOT) {
    const mode = VARIATION_ROTATION[block % VARIATION_ROTATION.length];
    const info = JOURNEY_INTERLUDE_INFO[mode];
    return {
      stepIdx: idx,
      num: idx + 1,
      block,
      slot,
      mode,
      levelIdx: Math.floor(block / VARIATION_ROTATION.length),
      kind: 'interlude',
      interlude: mode,
      isBoss: false,
      label: info.label,
      icon: info.icon,
    };
  }

  if (slot === ECHO_SLOT) {
    const info = JOURNEY_INTERLUDE_INFO.echo;
    return {
      stepIdx: idx,
      num: idx + 1,
      block,
      slot,
      mode: 'echo',
      levelIdx: block,
      kind: 'interlude',
      interlude: 'echo',
      isBoss: false,
      label: info.label,
      icon: info.icon,
    };
  }

  const pos = SLOT_TO_CLASSIC_POS[slot];
  const isBoss = pos === 9;
  return {
    stepIdx: idx,
    num: idx + 1,
    block,
    slot,
    mode: 'classic',
    levelIdx: block * 10 + pos,
    kind: isBoss ? 'boss' : 'main',
    interlude: null,
    isBoss,
    label: isBoss ? '关主战' : '解救蓝箭',
    icon: isBoss ? '👑' : '🏹',
  };
}

/**
 * 本轮 12 关路线图：用于首页主按钮与结算页的路线可视化。
 * @param {number} stepIdx 关注的那一步（决定显示哪一轮）
 * @param {number} cleared 已完成步数（决定 done/current/locked）
 * @returns {{block:number, nodes:Array<{stepIdx:number,num:number,kind:string,icon:string,isBoss:boolean,interlude:string|null,status:'done'|'current'|'locked'}>}}
 */
export function getJourneyBlockMap(stepIdx, cleared) {
  const idx = toStepIdx(stepIdx);
  const done = toStepIdx(cleared);
  const block = Math.floor(idx / JOURNEY_BLOCK_SIZE);
  const start = block * JOURNEY_BLOCK_SIZE;
  const nodes = [];
  for (let i = 0; i < JOURNEY_BLOCK_SIZE; i++) {
    const st = getJourneyStep(start + i);
    nodes.push({
      stepIdx: st.stepIdx,
      num: st.num,
      kind: st.kind,
      icon: st.icon,
      isBoss: st.isBoss,
      interlude: st.interlude,
      status: st.stepIdx < done ? 'done' : st.stepIdx === done ? 'current' : 'locked',
    });
  }
  return { block, nodes };
}

/**
 * 反查：某个战役模式关卡对应闯关之路的哪一步（0-based）；不在主线中返回 -1。
 */
export function getJourneyStepForLevel(mode, levelIdx) {
  const li = Math.floor(Number(levelIdx));
  if (!Number.isFinite(li) || li < 0) return -1;
  if (mode === 'classic') {
    const block = Math.floor(li / 10);
    const pos = li % 10;
    return block * JOURNEY_BLOCK_SIZE + CLASSIC_SLOTS[pos];
  }
  if (mode === 'echo') {
    return li * JOURNEY_BLOCK_SIZE + ECHO_SLOT;
  }
  const rot = VARIATION_ROTATION.indexOf(mode);
  if (rot >= 0) {
    const block = li * VARIATION_ROTATION.length + rot;
    return block * JOURNEY_BLOCK_SIZE + VARIATION_SLOT;
  }
  return -1;
}

/** 当前步所在 12 步循环内的进度（用于首页进度条与「距关主还有 X 关」提示） */
export function getJourneyBlockProgress(stepIdx) {
  const idx = toStepIdx(stepIdx);
  const block = Math.floor(idx / JOURNEY_BLOCK_SIZE);
  const slot = idx % JOURNEY_BLOCK_SIZE;
  return {
    block,
    doneInBlock: slot,
    blockSize: JOURNEY_BLOCK_SIZE,
    stepsToBoss: JOURNEY_BLOCK_SIZE - 1 - slot,
  };
}

/** 下一个将要解锁的模式（首页/通关页「下一个目标」提示用） */
export function getNextJourneyUnlock(clearedSteps) {
  const cleared = toStepIdx(clearedSteps);
  let best = null;
  for (const [id, need] of Object.entries(JOURNEY_UNLOCKS)) {
    if (need > cleared && (!best || need < best.need)) {
      best = { id, need, name: JOURNEY_UNLOCK_LABELS[id] || id, stepsLeft: need - cleared };
    }
  }
  return best;
}
