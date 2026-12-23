/**
 * Exact geometric ray-casting, blocking-DAG solver, twist-aware solvability verifier,
 * deadlock-safe reverse validator, and optimal hint selector for ArrowChime.
 */

export function getHead(arrow) {
  return arrow.cells[arrow.cells.length - 1];
}

export function getTail(arrow) {
  return arrow.cells[0];
}

export function getDirection(arrow) {
  const n = arrow.cells.length;
  const head = arrow.cells[n - 1];
  const prev = arrow.cells[n - 2];
  return [Math.sign(head[0] - prev[0]), Math.sign(head[1] - prev[1])];
}

export function getRayCells(arrow, width, height) {
  const [hx, hy] = getHead(arrow);
  const [dx, dy] = getDirection(arrow);
  const ray = [];
  let x = hx + dx;
  let y = hy + dy;
  while (x >= 0 && x < width && y >= 0 && y < height) {
    ray.push([x, y]);
    x += dx;
    y += dy;
  }
  return ray;
}

export function isSelfBlocking(arrow, width, height) {
  const occupied = new Set();
  for (const [x, y] of arrow.cells) {
    occupied.add(y * width + x);
  }
  const ray = getRayCells(arrow, width, height);
  for (const [x, y] of ray) {
    if (occupied.has(y * width + x)) return true;
  }
  return false;
}

export function buildOccupancyGrid(arrows, width, height) {
  const occ = new Int32Array(width * height);
  occ.fill(-1);
  for (const arrow of arrows) {
    for (const [x, y] of arrow.cells) {
      occ[y * width + x] = arrow.id;
    }
  }
  return occ;
}

/**
 * Cast ray from arrow's head to find first blocking cell on board.
 */
export function findFirstBlocker(arrow, occ, width, height) {
  const [hx, hy] = getHead(arrow);
  const [dx, dy] = getDirection(arrow);
  let x = hx + dx;
  let y = hy + dy;
  let gap = 0;
  while (x >= 0 && x < width && y >= 0 && y < height) {
    const id = occ[y * width + x];
    if (id !== -1) {
      return {
        blocked: true,
        blockerId: id,
        gap,
        hitCell: [x, y],
      };
    }
    gap++;
    x += dx;
    y += dy;
  }
  return {
    blocked: false,
    blockerId: -1,
    gap,
    hitCell: null,
  };
}

/**
 * Cast ray from arrow's head to collect up to `maxCount` unique blocking arrow IDs.
 */
export function findRayBlockers(arrow, occ, width, height, maxCount = 2) {
  const [hx, hy] = getHead(arrow);
  const [dx, dy] = getDirection(arrow);
  let x = hx + dx;
  let y = hy + dy;
  let gap = 0;
  let firstGap = -1;
  let firstHitCell = null;
  let selfBlocked = false;
  const blockerIds = [];
  const seen = new Set();

  while (x >= 0 && x < width && y >= 0 && y < height) {
    const id = occ[y * width + x];
    if (id !== -1) {
      if (firstGap === -1) {
        firstGap = gap;
        firstHitCell = [x, y];
      }
      if (id === arrow.id) {
        selfBlocked = true;
        break;
      }
      if (!seen.has(id)) {
        seen.add(id);
        blockerIds.push(id);
        if (blockerIds.length >= maxCount) break;
      }
    }
    gap++;
    x += dx;
    y += dy;
  }
  return {
    selfBlocked,
    blockerIds,
    gap: firstGap === -1 ? gap : firstGap,
    hitCell: firstHitCell,
  };
}

/**
 * Evaluate whether an arrow can currently escape, respecting all Twist Lab & Spatial mechanics:
 *  - ice: frozen until iceCount === 0
 *  - lock: locked until keyUnlocked === true
 *  - gate: rhythm gate open only on odd/even move parity (auto-opens on last arrow or gateUnlocked)
 *  - pierce: winged spear that can pierce through at most 1 blocking arrow along its ray
 *  - prism: escapes normally and flips its paired target arrow on escape
 *  - twin: BOTH twin partner arrows must have clear rays (neither blocked)
 *  - chime: golden bell arrow; escapes normally and emits healing resonance wave
 */
export function checkArrowEscape(arrow, activeMap, occ, width, height, moveStep = null) {
  if (arrow.state && arrow.state !== 'idle') {
    return { ok: false, reason: 'busy' };
  }
  if (arrow.kind === 'ice' && (arrow.iceCount || 0) > 0) {
    return { ok: false, reason: 'ice', iceCount: arrow.iceCount };
  }
  if (arrow.kind === 'lock' && !arrow.keyUnlocked) {
    return { ok: false, reason: 'locked', pairId: arrow.pairId };
  }
  if (arrow.kind === 'gate' && !arrow.gateUnlocked && moveStep != null && activeMap && activeMap.size > 1) {
    const phase = moveStep % 2 === 0 ? 'even' : 'odd';
    const want = arrow.gatePhase || 'even';
    if (phase !== want) {
      return { ok: false, reason: 'gate_closed', gatePhase: want };
    }
  }

  const rayCheck = findFirstBlocker(arrow, occ, width, height);
  if (rayCheck.blocked) {
    if (arrow.kind === 'pierce') {
      const multi = findRayBlockers(arrow, occ, width, height, 2);
      if (!multi.selfBlocked && multi.blockerIds.length === 1) {
        return {
          ok: true,
          reason: 'pierce',
          gap: multi.gap,
          piercedId: multi.blockerIds[0],
          hitCell: multi.hitCell,
        };
      }
    }
    return { ok: false, reason: 'blocked', ...rayCheck };
  }

  if (arrow.kind === 'twin' && arrow.pairId != null && activeMap.has(arrow.pairId)) {
    const partner = activeMap.get(arrow.pairId);
    if (partner.state && partner.state !== 'idle') {
      return { ok: false, reason: 'busy' };
    }
    const partnerCheck = findFirstBlocker(partner, occ, width, height);
    if (partnerCheck.blocked) {
      return {
        ok: false,
        reason: 'twin_blocked',
        twinId: partner.id,
        ...partnerCheck,
      };
    }
  }

  return { ok: true, reason: 'ok', gap: rayCheck.gap };
}

/**
 * Return all currently unobstructed idle arrows on the board.
 */
export function getFreeArrows(activeArrows, width, height, moveStep = null) {
  if (!activeArrows || activeArrows.length === 0) return [];
  const activeMap = new Map(activeArrows.map((a) => [a.id, a]));
  const occ = buildOccupancyGrid(activeArrows, width, height);
  return activeArrows.filter(
    (a) => (!a.state || a.state === 'idle') && checkArrowEscape(a, activeMap, occ, width, height, moveStep).ok
  );
}

/**
 * Build full geometric blocking graph for a list of arrows.
 * blockedBy.get(id) = Set of arrow IDs lying in arrow id's ray.
 * blocks.get(id)    = Set of arrow IDs whose ray hits arrow id.
 */
export function buildBlockingGraph(arrows, width, height) {
  const occ = buildOccupancyGrid(arrows, width, height);
  const blockedBy = new Map();
  const blocks = new Map();
  let hasOverlap = false;
  let hasSelfBlock = false;

  const seen = new Int32Array(width * height);
  seen.fill(-1);
  for (const a of arrows) {
    blockedBy.set(a.id, new Set());
    blocks.set(a.id, new Set());
    for (const [x, y] of a.cells) {
      const idx = y * width + x;
      if (seen[idx] !== -1) hasOverlap = true;
      seen[idx] = a.id;
    }
  }

  for (const a of arrows) {
    const ray = getRayCells(a, width, height);
    for (const [x, y] of ray) {
      const hitId = occ[y * width + x];
      if (hitId !== -1) {
        if (hitId === a.id) {
          hasSelfBlock = true;
        } else {
          blockedBy.get(a.id).add(hitId);
          blocks.get(hitId).add(a.id);
        }
      }
    }
  }

  return { occ, blockedBy, blocks, hasOverlap, hasSelfBlock };
}

/**
 * Compute all transitive dependencies (ancestors) required to free targetId,
 * including geometric blockers, lock->key dependency, and twin partner blockers.
 */
export function computeDependencies(targetId, arrowMap, blockedBy) {
  const deps = new Set();
  const stack = [targetId];
  while (stack.length > 0) {
    const cur = stack.pop();
    const arrow = arrowMap.get(cur);
    if (!arrow) continue;

    const geo = blockedBy.get(cur);
    if (geo) {
      for (const b of geo) {
        if (b !== targetId && !deps.has(b)) {
          deps.add(b);
          stack.push(b);
        }
      }
    }
    if (arrow.kind === 'lock' && !arrow.keyUnlocked && arrow.pairId != null && arrowMap.has(arrow.pairId)) {
      if (!deps.has(arrow.pairId)) {
        deps.add(arrow.pairId);
        stack.push(arrow.pairId);
      }
    }
    if (arrow.kind === 'twin' && arrow.pairId != null && arrowMap.has(arrow.pairId)) {
      const partnerGeo = blockedBy.get(arrow.pairId);
      if (partnerGeo) {
        for (const b of partnerGeo) {
          if (b !== targetId && b !== arrow.pairId && !deps.has(b)) {
            deps.add(b);
            stack.push(b);
          }
        }
      }
    }
  }
  return deps;
}

/**
 * Compute longest DAG dependency depth of targetId (number of sequential layers locking it).
 */
export function computeDependencyDepth(targetId, blockedBy) {
  const memo = new Map();
  const visiting = new Set();

  function dfs(id) {
    if (memo.has(id)) return memo.get(id);
    if (visiting.has(id)) return Infinity;
    visiting.add(id);
    let best = 0;
    const blockers = blockedBy.get(id);
    if (blockers) {
      for (const b of blockers) {
        const d = dfs(b);
        if (d === Infinity) return Infinity;
        if (d + 1 > best) best = d + 1;
      }
    }
    visiting.delete(id);
    memo.set(id, best);
    return best;
  }

  return dfs(targetId);
}

/**
 * Full simulation verifier (supports pure geometric DAG + Twist Lab rules: ice, key/lock, twins, bombs, chimes).
 * Returns exact solvability report, solve sequence, blue arrow metrics, and bomb safety check.
 */
export function verifyPuzzle(arrows, width, height) {
  const { blockedBy, blocks, hasOverlap, hasSelfBlock } = buildBlockingGraph(arrows, width, height);

  const activeMap = new Map();
  for (const a of arrows) {
    activeMap.set(a.id, {
      ...a,
      cells: a.cells.map((c) => [c[0], c[1]]),
      iceCount: a.iceCount || 0,
      bombFuse: a.bombFuse || 0,
      keyUnlocked: a.kind === 'lock' ? Boolean(a.keyUnlocked) : true,
      gateUnlocked: Boolean(a.gateUnlocked),
    });
  }

  const blueArrow = arrows.find((a) => a.kind === 'blue') || null;
  const blueDeps = blueArrow ? computeDependencies(blueArrow.id, activeMap, blockedBy) : new Set();
  const blueDepth = blueArrow ? computeDependencyDepth(blueArrow.id, blockedBy) : 0;

  const solveOrder = [];
  let blueFreedAtStep = -1;
  let bombExploded = false;
  let stepCount = 0;

  while (activeMap.size > 0) {
    const activeList = Array.from(activeMap.values());
    const occ = buildOccupancyGrid(activeList, width, height);

    const free = [];
    const freeChecks = new Map();
    for (const a of activeList) {
      const chk = checkArrowEscape(a, activeMap, occ, width, height, stepCount);
      if (chk.ok) {
        free.push(a);
        freeChecks.set(a.id, chk);
      }
    }
    // 节拍闸门终局防软锁：若场上所有几何畅通箭均被奇偶闸门暂锁，自动开闸放行
    if (free.length === 0) {
      for (const a of activeList) {
        if (a.kind === 'gate' && !a.gateUnlocked) {
          const chk = checkArrowEscape(a, activeMap, occ, width, height, null);
          if (chk.ok) {
            a.gateUnlocked = true;
            free.push(a);
            freeChecks.set(a.id, chk);
          }
        }
      }
    }

    if (free.length === 0) break;

    const activeBombs = activeList
      .filter((a) => a.kind === 'bomb')
      .sort((a, b) => a.bombFuse - b.bombFuse || a.id - b.id);
    const urgentBombDeps =
      activeBombs.length > 0
        ? computeDependencies(activeBombs[0].id, activeMap, blockedBy)
        : null;

    free.sort((a, b) => {
      const aBomb = a.kind === 'bomb' ? 1 : 0;
      const bBomb = b.kind === 'bomb' ? 1 : 0;
      if (aBomb !== bBomb) return bBomb - aBomb;
      if (aBomb && bBomb && a.bombFuse !== b.bombFuse) return a.bombFuse - b.bombFuse;

      const aChime = a.kind === 'chime' ? 1 : 0;
      const bChime = b.kind === 'chime' ? 1 : 0;
      if (activeBombs.length > 0 && aChime !== bChime) return bChime - aChime;

      if (urgentBombDeps) {
        const aHelps = urgentBombDeps.has(a.id) ? 1 : 0;
        const bHelps = urgentBombDeps.has(b.id) ? 1 : 0;
        if (aHelps !== bHelps) return bHelps - aHelps;
      }

      const aKey = a.kind === 'key' ? 1 : 0;
      const bKey = b.kind === 'key' ? 1 : 0;
      if (aKey !== bKey) return bKey - aKey;

      const aPrism = a.kind === 'prism' ? 1 : 0;
      const bPrism = b.kind === 'prism' ? 1 : 0;
      if (aPrism !== bPrism) return bPrism - aPrism;

      const diff = (blocks.get(b.id)?.size || 0) - (blocks.get(a.id)?.size || 0);
      return diff !== 0 ? diff : a.id - b.id;
    });

    const chosen = free[0];
    const chosenCheck = freeChecks.get(chosen.id);
    stepCount++;
    solveOrder.push(chosen.id);

    const removed = [chosen];
    activeMap.delete(chosen.id);
    if (chosen.kind === 'twin' && chosen.pairId != null && activeMap.has(chosen.pairId)) {
      const partner = activeMap.get(chosen.pairId);
      removed.push(partner);
      activeMap.delete(partner.id);
    }

    let firedChime = false;
    for (const rem of removed) {
      if (rem.kind === 'chime') firedChime = true;
      if (blueArrow && rem.id === blueArrow.id && blueFreedAtStep === -1) {
        blueFreedAtStep = stepCount;
      }
      if (rem.kind === 'key' && rem.pairId != null && activeMap.has(rem.pairId)) {
        activeMap.get(rem.pairId).keyUnlocked = true;
      }
      if (rem.kind === 'prism' && rem.pairId != null && activeMap.has(rem.pairId)) {
        const target = activeMap.get(rem.pairId);
        target.cells = target.cells.slice().reverse();
        if (isSelfBlocking(target, width, height)) {
          return {
            allClearable: false,
            blueClearable: false,
            hasOverlap,
            hasSelfBlock: true,
            bombExploded,
            remainingCount: activeMap.size,
            remainingIds: Array.from(activeMap.keys()),
            solveOrder,
            blueDepth,
            blueDepsCount: blueDeps.size,
            minMovesToFreeBlue: 0,
            blueFreedAtStep,
          };
        }
      }
    }
    if (chosenCheck && chosenCheck.reason === 'pierce' && chosenCheck.piercedId != null && activeMap.has(chosenCheck.piercedId)) {
      const pierced = activeMap.get(chosenCheck.piercedId);
      if (pierced.kind === 'ice' && pierced.iceCount > 0) {
        pierced.iceCount = Math.max(0, pierced.iceCount - 2);
      }
    }

    const iceStep = firedChime ? 2 : 1;
    for (const rem of activeMap.values()) {
      if (rem.kind === 'ice' && rem.iceCount > 0) {
        rem.iceCount = Math.max(0, rem.iceCount - iceStep);
      }
      if (rem.kind === 'bomb') {
        if (firedChime) {
          rem.bombFuse += 2;
        } else {
          rem.bombFuse -= 1;
          if (rem.bombFuse <= 0) {
            bombExploded = true;
          }
        }
      }
    }
  }

  const allClearable = !hasOverlap && !hasSelfBlock && activeMap.size === 0 && !bombExploded;
  const blueClearable = !hasOverlap && !hasSelfBlock && (!blueArrow || blueFreedAtStep !== -1) && !bombExploded;

  let minMovesToFreeBlue = 0;
  if (blueArrow) {
    const countedTwins = new Set();
    for (const depId of blueDeps) {
      const a = arrows.find((x) => x.id === depId);
      if (a && a.kind === 'twin' && a.pairId != null && blueDeps.has(a.pairId)) {
        const pairKey = Math.min(a.id, a.pairId);
        if (countedTwins.has(pairKey)) continue;
        countedTwins.add(pairKey);
      }
      minMovesToFreeBlue++;
    }
    minMovesToFreeBlue += 1;
  }

  return {
    allClearable,
    blueClearable,
    hasOverlap,
    hasSelfBlock,
    bombExploded,
    remainingCount: activeMap.size,
    remainingIds: Array.from(activeMap.keys()),
    solveOrder,
    blueDepth,
    blueDepsCount: blueDeps.size,
    minMovesToFreeBlue,
    blueFreedAtStep,
  };
}

/**
 * Validate whether reversing `targetArrowId` keeps the remaining board geometrically & logically deadlock-free.
 * Returns { ok: boolean, reason: 'ok' | 'self_block' | 'deadlock' }.
 */
export function validateReverseMove(activeArrows, targetArrowId, width, height) {
  const target = activeArrows.find((a) => a.id === targetArrowId);
  if (!target) return { ok: false, reason: 'missing' };

  const reversedCells = target.cells.slice().reverse();
  if (isSelfBlocking({ ...target, cells: reversedCells }, width, height)) {
    return { ok: false, reason: 'self_block' };
  }

  const simulated = activeArrows.map((a) => ({
    id: a.id,
    kind: a.kind,
    pairId: a.pairId,
    iceCount: a.iceCount || 0,
    keyUnlocked: a.kind === 'lock' ? Boolean(a.keyUnlocked) : true,
    gatePhase: a.gatePhase,
    gateUnlocked: Boolean(a.gateUnlocked),
    bombFuse: 99, // ignore fuse timing so players can reverse freely without false bomb rejections
    cells: a.id === targetArrowId ? reversedCells : a.cells,
  }));

  const report = verifyPuzzle(simulated, width, height);
  if (report.hasSelfBlock || report.remainingCount > 0) {
    return { ok: false, reason: 'deadlock' };
  }
  return { ok: true, reason: 'ok' };
}

/**
 * Select the single best hint arrow for the current board state.
 */
/**
 * 🎧 听音复刻：按乐句顺序放飞全部音高箭所需的最少步数
 * = 全部音高箭 + 它们传递阻挡依赖的并集大小（移除箭头永不新增阻挡，乐句顺序本身不增加步数）。
 */
export function computeEchoParMoves(arrows, width, height) {
  const pitches = arrows.filter((a) => a.kind === 'pitch');
  if (pitches.length === 0) return 0;
  const arrowMap = new Map(arrows.map((a) => [a.id, a]));
  const { blockedBy } = buildBlockingGraph(arrows, width, height);
  const need = new Set();
  for (const p of pitches) {
    need.add(p.id);
    for (const d of computeDependencies(p.id, arrowMap, blockedBy)) need.add(d);
  }
  return need.size;
}

/**
 * 🎧 听音复刻提示：返回推进「下一个音」所需、当前可立即放飞的一支箭。
 * 下一个音高箭本身畅通则直接返回它；否则返回它阻挡链上的畅通普通箭；绝不返回乱序音高箭。
 */
export function getEchoHint(activeArrows, width, height, nextOrder) {
  if (!activeArrows || activeArrows.length === 0) return null;
  const target = activeArrows.find((a) => a.kind === 'pitch' && a.pitchOrder === nextOrder);
  if (!target) return null;
  const activeMap = new Map(activeArrows.map((a) => [a.id, a]));
  const { occ, blockedBy, blocks } = buildBlockingGraph(activeArrows, width, height);
  if (checkArrowEscape(target, activeMap, occ, width, height).ok) return target;
  const deps = computeDependencies(target.id, activeMap, blockedBy);
  const helpers = activeArrows.filter(
    (a) =>
      deps.has(a.id) &&
      (a.kind !== 'pitch' || a.pitchOrder === nextOrder) &&
      checkArrowEscape(a, activeMap, occ, width, height).ok
  );
  if (helpers.length === 0) return null;
  helpers.sort((a, b) => {
    const aDirect = blockedBy.get(target.id)?.has(a.id) ? 1 : 0;
    const bDirect = blockedBy.get(target.id)?.has(b.id) ? 1 : 0;
    if (aDirect !== bDirect) return bDirect - aDirect;
    return (blocks.get(b.id)?.size || 0) - (blocks.get(a.id)?.size || 0);
  });
  return helpers[0];
}

/**
 * 🎧 听音复刻可解性校验：严格按 1→N 顺序放飞音高箭（只允许借助普通箭开路）能否奏完整句。
 * 返回 { ok, flown, total }。
 */
export function verifyEchoOrder(arrows, width, height) {
  let active = arrows.map((a) => ({ ...a, state: 'idle', cells: a.cells.map((c) => [c[0], c[1]]) }));
  const total = active.filter((a) => a.kind === 'pitch').length;
  let next = 1;
  let guard = active.length + 5;
  while (next <= total && guard-- > 0) {
    const pick = getEchoHint(active, width, height, next);
    if (!pick) return { ok: false, flown: next - 1, total };
    if (pick.kind === 'pitch') next++;
    active = active.filter((a) => a.id !== pick.id);
  }
  return { ok: next > total, flown: next - 1, total };
}

export function getOptimalHint(activeArrows, width, height, objective = 'free_blue', moveStep = null) {
  if (activeArrows.length === 0) return null;
  const activeMap = new Map(activeArrows.map((a) => [a.id, a]));
  const { occ, blockedBy, blocks } = buildBlockingGraph(activeArrows, width, height);

  const free = activeArrows.filter((a) => checkArrowEscape(a, activeMap, occ, width, height, moveStep).ok);
  if (free.length === 0) return null;

  // 1. Save an imminent bomb first if it's free
  const urgentFreeBomb = free
    .filter((a) => a.kind === 'bomb' && a.bombFuse <= 3)
    .sort((a, b) => a.bombFuse - b.bombFuse)[0];
  if (urgentFreeBomb) return urgentFreeBomb;

  // 2. If a bomb is critically low (<= 4), prefer a free Chime arrow (adds +2 fuse!) or direct bomb helper
  const urgentBoardBomb = activeArrows
    .filter((a) => a.kind === 'bomb' && a.bombFuse <= 4)
    .sort((a, b) => a.bombFuse - b.bombFuse)[0];
  if (urgentBoardBomb) {
    const freeChime = free.find((a) => a.kind === 'chime');
    if (freeChime) return freeChime;
    const bombDeps = computeDependencies(urgentBoardBomb.id, activeMap, blockedBy);
    const helpers = free.filter((a) => bombDeps.has(a.id));
    if (helpers.length > 0) return helpers[0];
  }

  // 3. In "free_blue" objective, target the shortest path to freeing the blue arrow
  const blue = activeArrows.find((a) => a.kind === 'blue');
  if (objective === 'free_blue' && blue) {
    if (free.some((a) => a.id === blue.id)) return blue;
    const deps = computeDependencies(blue.id, activeMap, blockedBy);
    const directHelpers = free.filter((a) => deps.has(a.id));
    if (directHelpers.length > 0) {
      directHelpers.sort((a, b) => {
        const aDirect = blockedBy.get(blue.id)?.has(a.id) ? 1 : 0;
        const bDirect = blockedBy.get(blue.id)?.has(b.id) ? 1 : 0;
        if (aDirect !== bDirect) return bDirect - aDirect;
        const aKey = a.kind === 'key' ? 1 : 0;
        const bKey = b.kind === 'key' ? 1 : 0;
        if (aKey !== bKey) return bKey - aKey;
        return (blocks.get(b.id)?.size || 0) - (blocks.get(a.id)?.size || 0);
      });
      return directHelpers[0];
    }
  }

  // 4. Prefer chime when frozen arrows exist, else key, else highest fan-out blocker
  const hasFrozen = activeArrows.some((a) => a.kind === 'ice' && (a.iceCount || 0) > 0);
  free.sort((a, b) => {
    if (hasFrozen) {
      const aCh = a.kind === 'chime' ? 1 : 0;
      const bCh = b.kind === 'chime' ? 1 : 0;
      if (aCh !== bCh) return bCh - aCh;
    }
    const aKey = a.kind === 'key' ? 1 : 0;
    const bKey = b.kind === 'key' ? 1 : 0;
    if (aKey !== bKey) return bKey - aKey;
    return (blocks.get(b.id)?.size || 0) - (blocks.get(a.id)?.size || 0);
  });
  return free[0];
}
