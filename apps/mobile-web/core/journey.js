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
  clear_all: 5,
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
  clear_all: '全图清空',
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
