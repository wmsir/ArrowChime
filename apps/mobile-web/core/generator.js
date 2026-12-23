/**
 * Deterministic DAG-guarded interlocking snake-arrow puzzle generator.
 * Produces dense, screenshot-authentic silhouettes packed with spirals, U-bends,
 * sweeping corridors, L-hooks, and edge accents — guaranteed 100% deadlock-free.
 * Also supports Twist Lab special-mechanic injection (Key/Lock, Ice, Bomb, Twins).
 */

import { parseMask } from './shapes.js';
import {
  buildBlockingGraph,
  computeDependencies,
  getDirection,
  getHead,
  getRayCells,
  isSelfBlocking,
  verifyPuzzle,
} from './solver.js';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** Freeze generator algorithm version so level N remains bit-for-bit identical across all users forever */
export const GENERATOR_VERSION = 'V1';

/** Fast deterministic Mulberry32 PRNG (pure 32-bit integer arithmetic — identical across all JS engines) */
export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard Fisher-Yates deterministic shuffle (never uses engine-dependent Array.sort with RNG!) */
function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Compute a compact 6-digit numeric verification code for any generated board
 * so two players on different devices can verify they share the exact same layout.
 */
export function computeBoardFingerprint(width, height, arrows) {
  let h = hashString(`${GENERATOR_VERSION}:${width}x${height}:${arrows.length}`);
  for (const a of arrows) {
    h = Math.imul(h ^ hashString(`${a.kind}:${a.iceCount || 0}:${a.bombFuse || 0}:${a.pairId ?? -1}`), 16777619) >>> 0;
    for (const [x, y] of a.cells) {
      h = Math.imul(h ^ ((x << 8) | y), 16777619) >>> 0;
    }
  }
  return String((h >>> 0) % 1000000).padStart(6, '0');
}

/**
 * Incremental DAG state tracker for ultra-fast O(V+E) cycle checking.
 */
class DagBoard {
  constructor(width, height, maskGrid) {
    this.width = width;
    this.height = height;
    this.maskGrid = maskGrid;
    const totalCells = width * height;
    this.occ = new Int32Array(totalCells);
    this.occ.fill(-1);
    /** 反向射线索引：cellIdx -> 射线穿过该格的已有箭头 ID 列表（提速 3~5×，数学上与全量扫射线 100% 等价） */
    this.rayHitsByCell = new Array(totalCells);
    this._cellStamp = new Int32Array(totalCells);
    this._stampId = 0;
    this._growStamp = new Int32Array(totalCells);
    this._growStampId = 0;
    this._visitStamp = new Int32Array(256);
    this._visitId = 0;
    this._bfsQueue = new Int32Array(256);
    this._maskCells = [];
    for (let y = 0; y < height; y++) {
      const rowOff = y * width;
      for (let x = 0; x < width; x++) {
        if (maskGrid[rowOff + x] === 1) this._maskCells.push([x, y]);
      }
    }
    this._freeCache = this._maskCells.slice();
    this._freeDirty = false;
    this.arrows = [];
    this.arrowMap = new Map();
    this.blockedBy = new Map(); // id -> Set(ids in ray(id))
    this.blocks = new Map(); // id -> Set(ids whose ray hits id)
    this.nextId = 0;
  }

  inMaskAndFree(x, y) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return false;
    const idx = y * this.width + x;
    return this.maskGrid[idx] === 1 && this.occ[idx] === -1;
  }

  /**
   * Test if placing candidate cells (tail->head) preserves 100% acyclicity & no self-block.
   * Returns { valid, inSet, outSet } if valid, else { valid: false }.
   */
  testCandidate(cells) {
    const len = cells ? cells.length : 0;
    if (len < 2) return { valid: false };

    const w = this.width;
    const h = this.height;
    const maskGrid = this.maskGrid;
    const occ = this.occ;
    const cellStamp = this._cellStamp;
    const stamp = ++this._stampId;

    // 1. Check cell validity & uniqueness using reusable stamp array
    for (let i = 0; i < len; i++) {
      const c = cells[i];
      const x = c[0];
      const y = c[1];
      if (x < 0 || x >= w || y < 0 || y >= h) return { valid: false };
      const idx = y * w + x;
      if (maskGrid[idx] !== 1 || occ[idx] !== -1) return { valid: false };
      if (cellStamp[idx] === stamp) return { valid: false };
      cellStamp[idx] = stamp;
    }

    // 2. Walk candidate ray once: detect self-block & collect inSet (u -> C)
    const head = cells[len - 1];
    const prev = cells[len - 2];
    const dx = Math.sign(head[0] - prev[0]);
    const dy = Math.sign(head[1] - prev[1]);
    const inSet = new Set();
    let rx = head[0] + dx;
    let ry = head[1] + dy;
    while (rx >= 0 && rx < w && ry >= 0 && ry < h) {
      const rIdx = ry * w + rx;
      if (cellStamp[rIdx] === stamp) return { valid: false };
      const hitId = occ[rIdx];
      if (hitId !== -1) inSet.add(hitId);
      rx += dx;
      ry += dy;
    }

    // 3. Collect outSet (C -> v) via O(len) reverse rayHitsByCell lookup
    const outSet = new Set();
    const rayHits = this.rayHitsByCell;
    for (let i = 0; i < len; i++) {
      const c = cells[i];
      const hits = rayHits[c[1] * w + c[0]];
      if (hits) {
        for (let j = 0; j < hits.length; j++) {
          outSet.add(hits[j]);
        }
      }
    }

    // 4. Cycle check: does any v in outSet reach any u in inSet via existing `blocks` edges?
    if (inSet.size > 0 && outSet.size > 0) {
      if (this.nextId >= this._visitStamp.length) {
        const nextCap = Math.max(this.nextId + 64, this._visitStamp.length * 2);
        this._visitStamp = new Int32Array(nextCap);
        this._bfsQueue = new Int32Array(nextCap);
      }
      const visitStamp = this._visitStamp;
      const queue = this._bfsQueue;
      const vid = ++this._visitId;
      let qTail = 0;

      for (const v of outSet) {
        if (inSet.has(v)) return { valid: false };
        visitStamp[v] = vid;
        queue[qTail++] = v;
      }

      let qHead = 0;
      const blocks = this.blocks;
      while (qHead < qTail) {
        const cur = queue[qHead++];
        const nexts = blocks.get(cur);
        if (!nexts) continue;
        for (const nxt of nexts) {
          if (inSet.has(nxt)) return { valid: false };
          if (visitStamp[nxt] !== vid) {
            visitStamp[nxt] = vid;
            queue[qTail++] = nxt;
          }
        }
      }
    }

    return { valid: true, inSet, outSet };
  }

  addArrow(cells, kind = 'normal', precomputed = null) {
    const check = precomputed || this.testCandidate(cells);
    if (!check.valid) return null;

    const id = this.nextId++;
    const arrow = { id, kind, cells: cells.map((c) => [c[0], c[1]]) };
    this.arrows.push(arrow);
    this.arrowMap.set(id, arrow);
    this.blockedBy.set(id, new Set(check.inSet));
    this.blocks.set(id, new Set(check.outSet));

    const w = this.width;
    const h = this.height;
    for (const [x, y] of cells) {
      this.occ[y * w + x] = id;
    }

    // Update reverse ray index for newly placed arrow
    const len = cells.length;
    const head = cells[len - 1];
    const prev = cells[len - 2];
    const dx = Math.sign(head[0] - prev[0]);
    const dy = Math.sign(head[1] - prev[1]);
    let rx = head[0] + dx;
    let ry = head[1] + dy;
    const rayHits = this.rayHitsByCell;
    while (rx >= 0 && rx < w && ry >= 0 && ry < h) {
      const rIdx = ry * w + rx;
      let list = rayHits[rIdx];
      if (!list) {
        list = [];
        rayHits[rIdx] = list;
      }
      list.push(id);
      rx += dx;
      ry += dy;
    }

    for (const u of check.inSet) {
      this.blocks.get(u).add(id);
    }
    for (const v of check.outSet) {
      this.blockedBy.get(v).add(id);
    }
    this._freeDirty = true;
    return arrow;
  }

  _refreshFreeCache() {
    if (!this._freeDirty) return this._freeCache;
    const res = [];
    const occ = this.occ;
    const w = this.width;
    const maskCells = this._maskCells;
    for (let i = 0; i < maskCells.length; i++) {
      const c = maskCells[i];
      if (occ[c[1] * w + c[0]] === -1) res.push(c);
    }
    this._freeCache = res;
    this._freeDirty = false;
    return res;
  }

  getFreeCellsReadOnly() {
    return this._refreshFreeCache();
  }

  getFreeCells() {
    return this._refreshFreeCache().slice();
  }
}

/**
 * Grow a clean, architectural polyline path (preferring long straights, U-turns, coils, L-hooks)
 * starting from `startCell`.
 */
function growCandidatePath(board, startCell, rng, archetype, maxLen) {
  const [sx, sy] = startCell;
  const path = [[sx, sy]];
  const w = board.width;
  const usedStamp = board._growStamp;
  const gStamp = ++board._growStampId;
  usedStamp[sy * w + sx] = gStamp;

  const isFree = (x, y) => {
    if (!board.inMaskAndFree(x, y)) return false;
    return usedStamp[y * w + x] !== gStamp;
  };
  const markUsed = (x, y) => {
    usedStamp[y * w + x] = gStamp;
  };

  if (archetype === 'spiral') {
    // Grow an inward-to-outward rectangular spiral coil!
    // Pick initial direction and consistent turn orientation (+1 CW or -1 CCW)
    const dirIdx0 = Math.floor(rng() * 4);
    const cw = rng() < 0.5 ? 1 : -1;
    const order = [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ];
    let di = dirIdx0;
    let cx = sx;
    let cy = sy;
    let runLen = 1;
    let stepsInRun = 0;
    let runsDone = 0;

    while (path.length < maxLen) {
      const [dx, dy] = order[di];
      const nx = cx + dx;
      const ny = cy + dy;
      if (isFree(nx, ny)) {
        cx = nx;
        cy = ny;
        path.push([cx, cy]);
        markUsed(cx, cy);
        stepsInRun++;
        if (stepsInRun >= runLen) {
          di = (di + cw + 4) % 4;
          stepsInRun = 0;
          runsDone++;
          if (runsDone % 2 === 0) runLen++;
        }
      } else {
        // Try turning in spiral direction once to escape cleanly
        di = (di + cw + 4) % 4;
        const [tdx, tdy] = order[di];
        if (isFree(cx + tdx, cy + tdy)) {
          cx += tdx;
          cy += tdy;
          path.push([cx, cy]);
          markUsed(cx, cy);
          stepsInRun = 1;
        } else {
          break;
        }
      }
    }
    return path;
  }

  if (archetype === 'u_bend') {
    // Sweep straight, make 90-degree step of 1-2 cells, sweep parallel back!
    const dirs = shuffleInPlace(DIRS.slice(), rng);
    let firstDir = null;
    for (const d of dirs) {
      if (isFree(sx + d[0], sy + d[1])) {
        firstDir = d;
        break;
      }
    }
    if (!firstDir) return path;

    let cx = sx;
    let cy = sy;
    const arm1Max = Math.max(3, Math.floor(maxLen * (0.4 + rng() * 0.2)));
    for (let i = 0; i < arm1Max; i++) {
      const nx = cx + firstDir[0];
      const ny = cy + firstDir[1];
      if (!isFree(nx, ny)) break;
      cx = nx;
      cy = ny;
      path.push([cx, cy]);
      markUsed(cx, cy);
    }

    // Perpendicular turn of 1 cell (crisp tight U-turn like the screenshot!)
    const perp =
      firstDir[0] !== 0
        ? [
            [0, 1],
            [0, -1],
          ]
        : [
            [1, 0],
            [-1, 0],
          ];
    if (rng() < 0.5) perp.reverse();
    let turned = false;
    for (const p of perp) {
      const nx = cx + p[0];
      const ny = cy + p[1];
      if (isFree(nx, ny)) {
        cx = nx;
        cy = ny;
        path.push([cx, cy]);
        markUsed(cx, cy);
        // Occasionally step 2 cells on the U bridge
        if (rng() < 0.2 && isFree(cx + p[0], cy + p[1])) {
          cx += p[0];
          cy += p[1];
          path.push([cx, cy]);
          markUsed(cx, cy);
        }
        turned = true;
        break;
      }
    }

    if (turned) {
      const backDir = [-firstDir[0], -firstDir[1]];
      while (path.length < maxLen) {
        const nx = cx + backDir[0];
        const ny = cy + backDir[1];
        if (!isFree(nx, ny)) break;
        cx = nx;
        cy = ny;
        path.push([cx, cy]);
        markUsed(cx, cy);
      }
    }
    return path;
  }

  // 'contour': hug silhouette outer rim for ultra-crisp, iconic shape boundaries!
  if (archetype === 'contour') {
    const isEdgeCell = (x, y) => {
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= board.width || ny < 0 || ny >= board.height) return true;
        if (board.maskGrid[ny * board.width + nx] === 0) return true;
      }
      return false;
    };

    let cx = sx;
    let cy = sy;
    let prevDir = null;
    let straightStreak = 0;

    while (path.length < maxLen) {
      const cands = [];
      for (const d of DIRS) {
        const nx = cx + d[0];
        const ny = cy + d[1];
        if (!isFree(nx, ny)) continue;
        const edge = isEdgeCell(nx, ny) ? 1 : 0;
        const isStraight = prevDir && d[0] === prevDir[0] && d[1] === prevDir[1] ? 1 : 0;
        const openAhead = isFree(nx + d[0], ny + d[1]) ? 1 : 0;
        cands.push({ d, nx, ny, edge, isStraight, openAhead });
      }
      if (cands.length === 0) break;

      cands.sort((a, b) => {
        if (b.edge !== a.edge) return b.edge - a.edge;
        if (straightStreak < 2 && b.isStraight !== a.isStraight) return b.isStraight - a.isStraight;
        if (b.openAhead !== a.openAhead) return b.openAhead - a.openAhead;
        if (b.isStraight !== a.isStraight) return b.isStraight - a.isStraight;
        if (a.d[0] !== b.d[0]) return a.d[0] - b.d[0];
        return a.d[1] - b.d[1];
      });

      const pick = cands[0];
      if (!pick.edge && path.length >= 4 && rng() < 0.65) break;

      if (prevDir && pick.d[0] === prevDir[0] && pick.d[1] === prevDir[1]) {
        straightStreak++;
      } else {
        straightStreak = 1;
        prevDir = pick.d;
      }
      cx = pick.nx;
      cy = pick.ny;
      path.push([cx, cy]);
      markUsed(cx, cy);
    }
    return path;
  }

  // 'corridor' or 'bend': straight-biased architectural walk with anti-staircase guard!
  let cx = sx;
  let cy = sy;
  let prevDir = null;
  let lastTurnDir = null;
  let straightStreak = 0;
  let turnCount = 0;
  const straightBias = archetype === 'corridor' ? 0.9 : 0.78;
  const minRunBeforeTurn = archetype === 'corridor' ? 3 : 2;
  const maxTurns = archetype === 'corridor' ? 2 : 3;

  while (path.length < maxLen) {
    const candidates = [];
    for (const d of DIRS) {
      const nx = cx + d[0];
      const ny = cy + d[1];
      if (!isFree(nx, ny)) continue;
      const isStraight = prevDir && d[0] === prevDir[0] && d[1] === prevDir[1];
      candidates.push({ d, nx, ny, isStraight });
    }
    if (candidates.length === 0) break;

    let pick = null;
    const straightCand = candidates.find((c) => c.isStraight);
    const turnCands = candidates.filter((c) => !c.isStraight);

    if (
      straightCand &&
      (straightStreak < minRunBeforeTurn || turnCount >= maxTurns || rng() < straightBias || turnCands.length === 0)
    ) {
      pick = straightCand;
    } else if (turnCands.length > 0 && (turnCount < maxTurns || !straightCand)) {
      // Avoid ugly zig-zag staircases: require >= 2 free cells ahead after a turn, prefer consistent curving!
      turnCands.sort((a, b) => {
        const runA =
          (isFree(a.nx + a.d[0], a.ny + a.d[1]) ? 1 : 0) +
          (isFree(a.nx + a.d[0] * 2, a.ny + a.d[1] * 2) ? 1 : 0);
        const runB =
          (isFree(b.nx + b.d[0], b.ny + b.d[1]) ? 1 : 0) +
          (isFree(b.nx + b.d[0] * 2, b.ny + b.d[1] * 2) ? 1 : 0);
        if (runB !== runA) return runB - runA;
        // Penalize reversing back into a jagged staircase if we just turned
        const zigA = lastTurnDir && a.d[0] === -lastTurnDir[0] && a.d[1] === -lastTurnDir[1] ? 1 : 0;
        const zigB = lastTurnDir && b.d[0] === -lastTurnDir[0] && b.d[1] === -lastTurnDir[1] ? 1 : 0;
        if (zigA !== zigB) return zigA - zigB;
        if (a.d[0] !== b.d[0]) return a.d[0] - b.d[0];
        return a.d[1] - b.d[1];
      });
      // Stop cleanly instead of making a dead-end 1-cell stub turn when already >= 4 cells
      const bestTurn = turnCands[0];
      if (path.length >= 4 && !isFree(bestTurn.nx + bestTurn.d[0], bestTurn.ny + bestTurn.d[1])) {
        break;
      }
      pick = rng() < 0.78 ? bestTurn : turnCands[Math.floor(rng() * turnCands.length)];
    } else {
      pick = straightCand || candidates[0];
    }

    if (prevDir && pick.d[0] === prevDir[0] && pick.d[1] === prevDir[1]) {
      straightStreak++;
    } else {
      if (prevDir) {
        lastTurnDir = prevDir;
        turnCount++;
      }
      straightStreak = 1;
      prevDir = pick.d;
    }

    cx = pick.nx;
    cy = pick.ny;
    path.push([cx, cy]);
    markUsed(cx, cy);
  }

  return path;
}

/**
 * Place the hero Blue Arrow cleanly inside the silhouette using shape.blueHint (or auto-centered).
 */
function placeHeroBlueArrow(board, shape, rng, variant = 0) {
  const hint = shape.blueHint;
  if (hint && variant === 0) {
    const cells = [];
    if (hint.y !== undefined) {
      const step = hint.x1 >= hint.x0 ? 1 : -1;
      for (let x = hint.x0; x !== hint.x1 + step; x += step) {
        if (board.inMaskAndFree(x, hint.y)) cells.push([x, hint.y]);
      }
    } else if (hint.x !== undefined) {
      const step = hint.y1 >= hint.y0 ? 1 : -1;
      for (let y = hint.y0; y !== hint.y1 + step; y += step) {
        if (board.inMaskAndFree(hint.x, y)) cells.push([hint.x, y]);
      }
    }
    if (cells.length >= 4) {
      const added = board.addArrow(cells, 'blue');
      if (added) return added;
    }
  }

  // Fallback / Endless variant: find a prominent long central horizontal or vertical blue arrow
  const midY = Math.floor(board.height * (0.45 + (rng() - 0.5) * 0.16));
  const rowCells = [];
  for (let x = 0; x < board.width; x++) {
    if (board.inMaskAndFree(x, midY)) rowCells.push([x, midY]);
  }
  if (rowCells.length >= 7) {
    // Leave at least 2 cells on the heading side so blockers can trap the blue arrow!
    const trimLeft = Math.min(3, Math.floor(rowCells.length * 0.2));
    const trimRight = Math.min(4, Math.floor(rowCells.length * 0.25));
    const slice = rowCells.slice(trimLeft, Math.max(trimLeft + 4, rowCells.length - trimRight));
    if (rng() < 0.35) slice.reverse();
    const added = board.addArrow(slice, 'blue');
    if (added) return added;
  }

  // Last resort: any valid 3-cell arrow near center (exact integer squared distance + stable tie-breaker)
  const free = board.getFreeCells();
  const cx2 = board.width;
  const cy2 = board.height;
  free.sort((a, b) => {
    const da = (2 * a[0] - cx2) * (2 * a[0] - cx2) + (2 * a[1] - cy2) * (2 * a[1] - cy2);
    const db = (2 * b[0] - cx2) * (2 * b[0] - cx2) + (2 * b[1] - cy2) * (2 * b[1] - cy2);
    return da - db || a[1] - b[1] || a[0] - b[0];
  });
  for (const cell of free) {
    const path = growCandidatePath(board, cell, rng, 'corridor', 7);
    if (path.length >= 3) {
      const added = board.addArrow(path, 'blue');
      if (added) return added;
    }
  }
  return null;
}

/**
 * Score candidate orientation: prefer interlocking arrows that block the hero/chain
 * and have outgoing or incoming dependencies so the puzzle feels rich and tangled.
 */
function scoreOrientation(check, blueDepsSet, blueRayCellSet, candidateCells, rng, preferGentle = false) {
  let score = 0;
  // Reward arrows that directly block the blue arrow or its existing blockers!
  let blocksChain = false;
  for (const v of check.outSet) {
    if (blueDepsSet.has(v)) {
      score += preferGentle ? -28 : 18;
      blocksChain = true;
    }
  }
  // Reward arrows that are themselves blocked by something (interlocking!)
  if (check.inSet.size > 0) score += (preferGentle ? 3 : 7) + Math.min(check.inSet.size, 3) * (preferGentle ? 1 : 2);
  if (check.outSet.size > 0) score += preferGentle ? 2 : 5;

  // Reward placing a cell directly on blue arrow's ray early
  if (!preferGentle) {
    for (const [x, y] of candidateCells) {
      if (blueRayCellSet.has(`${x},${y}`)) {
        score += 12;
        break;
      }
    }
  }
  if (!blocksChain) score += rng() * 3;
  return score;
}

/**
 * Fill remaining small pockets cleanly (edge dead-ends first, preferring 3-6 cell L-hooks/straights
 * over tiny 2-cell stubs) so the silhouette outline reads super crisp and architectural.
 */
function fillSmallPockets(board, rng) {
  const freeDeg = (x, y) => {
    let d = 0;
    for (const [dx, dy] of DIRS) {
      if (board.inMaskAndFree(x + dx, y + dy)) d++;
    }
    return d;
  };

  // Pass A: Prefer crisp 3-6 cell fills starting from degree-1/2 pocket tips; Pass B: tidy final 2-cell accents
  for (const minLen of [3, 2]) {
    let improved = true;
    let guard = 0;
    while (improved && guard < 110) {
      improved = false;
      guard++;
      const free = board.getFreeCells();
      if (free.length < minLen) break;

      // Sort by lowest free neighbor degree first so dead-end corners merge into smooth longer paths!
      shuffleInPlace(free, rng);
      free.sort((a, b) => freeDeg(a[0], a[1]) - freeDeg(b[0], b[1]));

      for (const cell of free) {
        if (!board.inMaskAndFree(cell[0], cell[1])) continue;
        const maxLen = minLen === 3 ? 4 + Math.floor(rng() * 4) : 2 + Math.floor(rng() * 3);
        const path = growCandidatePath(board, cell, rng, 'bend', maxLen);
        if (path.length < minLen) continue;

        const fwd = board.testCandidate(path);
        const revPath = path.slice().reverse();
        const rev = board.testCandidate(revPath);

        if (fwd.valid && rev.valid) {
          const useFwd = fwd.inSet.size >= rev.inSet.size ? rng() < 0.7 : rng() < 0.3;
          board.addArrow(useFwd ? path : revPath, 'normal', useFwd ? fwd : rev);
          improved = true;
          break;
        } else if (fwd.valid) {
          board.addArrow(path, 'normal', fwd);
          improved = true;
          break;
        } else if (rev.valid) {
          board.addArrow(revPath, 'normal', rev);
          improved = true;
          break;
        }
      }
    }
  }
}

function fastIsAllClearable(arrows, blockedBy, blocks) {
  const activeMap = new Map();
  for (let i = 0; i < arrows.length; i++) {
    const a = arrows[i];
    activeMap.set(a.id, {
      id: a.id,
      kind: a.kind,
      pairId: a.pairId,
      iceCount: a.iceCount || 0,
      bombFuse: a.bombFuse || 0,
      keyUnlocked: a.kind === 'lock' ? Boolean(a.keyUnlocked) : true,
    });
  }

  const isGeoFree = (id) => {
    const blockers = blockedBy.get(id);
    if (!blockers || blockers.size === 0) return true;
    for (const bId of blockers) {
      if (activeMap.has(bId)) return false;
    }
    return true;
  };

  while (activeMap.size > 0) {
    const free = [];
    let urgentBomb = null;
    for (const a of activeMap.values()) {
      if (a.kind === 'bomb') {
        if (!urgentBomb || a.bombFuse < urgentBomb.bombFuse || (a.bombFuse === urgentBomb.bombFuse && a.id < urgentBomb.id)) {
          urgentBomb = a;
        }
      }
      if (a.kind === 'ice' && a.iceCount > 0) continue;
      if (a.kind === 'lock' && !a.keyUnlocked) continue;
      if (!isGeoFree(a.id)) continue;
      if (a.kind === 'twin' && a.pairId != null && activeMap.has(a.pairId)) {
        if (!isGeoFree(a.pairId)) continue;
      }
      free.push(a);
    }

    if (free.length === 0) return false;

    const urgentBombDeps = urgentBomb ? computeDependencies(urgentBomb.id, activeMap, blockedBy) : null;
    free.sort((a, b) => {
      const aBomb = a.kind === 'bomb' ? 1 : 0;
      const bBomb = b.kind === 'bomb' ? 1 : 0;
      if (aBomb !== bBomb) return bBomb - aBomb;
      if (aBomb && bBomb && a.bombFuse !== b.bombFuse) return a.bombFuse - b.bombFuse;

      const aChime = a.kind === 'chime' ? 1 : 0;
      const bChime = b.kind === 'chime' ? 1 : 0;
      if (urgentBomb && aChime !== bChime) return bChime - aChime;

      if (urgentBombDeps) {
        const aHelps = urgentBombDeps.has(a.id) ? 1 : 0;
        const bHelps = urgentBombDeps.has(b.id) ? 1 : 0;
        if (aHelps !== bHelps) return bHelps - aHelps;
      }

      const aKey = a.kind === 'key' ? 1 : 0;
      const bKey = b.kind === 'key' ? 1 : 0;
      if (aKey !== bKey) return bKey - aKey;

      const diff = (blocks.get(b.id)?.size || 0) - (blocks.get(a.id)?.size || 0);
      return diff !== 0 ? diff : a.id - b.id;
    });

    const chosen = free[0];
    const removed = [chosen];
    activeMap.delete(chosen.id);
    if (chosen.kind === 'twin' && chosen.pairId != null && activeMap.has(chosen.pairId)) {
      const partner = activeMap.get(chosen.pairId);
      removed.push(partner);
      activeMap.delete(partner.id);
    }

    let firedChime = false;
    for (let i = 0; i < removed.length; i++) {
      const rem = removed[i];
      if (rem.kind === 'chime') firedChime = true;
      if (rem.kind === 'key' && rem.pairId != null && activeMap.has(rem.pairId)) {
        activeMap.get(rem.pairId).keyUnlocked = true;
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
          if (rem.bombFuse <= 0) return false;
        }
      }
    }
  }
  return true;
}

/**
 * Inject Twist Lab special arrow mechanics into a verified base DAG while preserving 100% solvability.
 * twistConfig: { keys?: number, ice?: number, bombs?: number, twins?: number }
 */
function injectTwists(arrows, width, height, twistConfig, rng, bombSlack = 4) {
  if (!twistConfig) return arrows;
  const clone = arrows.map((a) => ({ ...a, cells: a.cells.map((c) => [...c]) }));
  const baseReport = verifyPuzzle(clone, width, height);
  if (!baseReport.allClearable) return clone;

  const { blockedBy, blocks } = buildBlockingGraph(clone, width, height);
  const arrowMap = new Map(clone.map((a) => [a.id, a]));
  const blue = clone.find((a) => a.kind === 'blue');
  const blueDeps = blue ? computeDependencies(blue.id, arrowMap, blockedBy) : new Set();

  const orderIndex = new Map();
  baseReport.solveOrder.forEach((id, idx) => orderIndex.set(id, idx));

  const usedIds = new Set();
  if (blue) usedIds.add(blue.id);

  const isAncestor = (candidateAncId, nodeId) => {
    const deps = computeDependencies(nodeId, arrowMap, blockedBy);
    return deps.has(candidateAncId);
  };

  // 1. Key & Lock pairs
  const keyPairs = twistConfig.keys || 0;
  for (let p = 0; p < keyPairs; p++) {
    const lockCands = clone
      .filter((a) => !usedIds.has(a.id) && a.cells.length >= 3 && (orderIndex.get(a.id) || 0) >= 4)
      .sort((a, b) => {
        const aIn = blueDeps.has(a.id) ? 1 : 0;
        const bIn = blueDeps.has(b.id) ? 1 : 0;
        if (aIn !== bIn) return bIn - aIn;
        const ordDiff = (orderIndex.get(b.id) || 0) - (orderIndex.get(a.id) || 0);
        return ordDiff !== 0 ? ordDiff : a.id - b.id;
      });

    let placed = false;
    for (const lockCand of lockCands) {
      const keyCands = clone.filter(
        (a) =>
          !usedIds.has(a.id) &&
          a.id !== lockCand.id &&
          a.cells.length >= 3 &&
          !isAncestor(lockCand.id, a.id) &&
          !isAncestor(a.id, lockCand.id)
      );
      if (keyCands.length === 0) continue;

      // Pick key furthest spatially using exact integer squared distance + deterministic id tie-breaker
      const [lx, ly] = getHead(lockCand);
      keyCands.sort((a, b) => {
        const [ax, ay] = getHead(a);
        const [bx, by] = getHead(b);
        const da = (ax - lx) * (ax - lx) + (ay - ly) * (ay - ly);
        const db = (bx - lx) * (bx - lx) + (by - ly) * (by - ly);
        return db - da || a.id - b.id;
      });

      const keyCand = keyCands[Math.floor(rng() * Math.min(3, keyCands.length))];
      const prevLock = { ...lockCand };
      const prevKey = { ...keyCand };
      lockCand.kind = 'lock';
      lockCand.pairId = keyCand.id;
      lockCand.keyUnlocked = false;
      keyCand.kind = 'key';
      keyCand.pairId = lockCand.id;

      if (fastIsAllClearable(clone, blockedBy, blocks)) {
        usedIds.add(lockCand.id);
        usedIds.add(keyCand.id);
        placed = true;
        break;
      } else {
        Object.assign(lockCand, prevLock);
        Object.assign(keyCand, prevKey);
      }
    }
    if (!placed) break;
  }

  // 2. Linked Twin pairs
  const twinPairs = twistConfig.twins || 0;
  for (let p = 0; p < twinPairs; p++) {
    const pool = clone.filter((a) => !usedIds.has(a.id) && a.cells.length >= 3);
    pool.sort((a, b) => ((blueDeps.has(b.id) ? 1 : 0) - (blueDeps.has(a.id) ? 1 : 0)) || a.id - b.id);
    let placed = false;
    for (let i = 0; i < Math.min(pool.length, 10) && !placed; i++) {
      const a = pool[i];
      for (let j = i + 1; j < pool.length; j++) {
        const b = pool[j];
        if (isAncestor(a.id, b.id) || isAncestor(b.id, a.id)) continue;
        if (blockedBy.get(a.id)?.has(b.id) || blockedBy.get(b.id)?.has(a.id)) continue;

        const prevA = { ...a };
        const prevB = { ...b };
        a.kind = 'twin';
        a.pairId = b.id;
        b.kind = 'twin';
        b.pairId = a.id;

        if (fastIsAllClearable(clone, blockedBy, blocks)) {
          usedIds.add(a.id);
          usedIds.add(b.id);
          placed = true;
          break;
        } else {
          Object.assign(a, prevA);
          Object.assign(b, prevB);
        }
      }
    }
  }

  // 3. Frozen Ice arrows
  const iceCount = twistConfig.ice || 0;
  const iceCands = clone
    .filter((a) => !usedIds.has(a.id) && a.cells.length >= 3 && (orderIndex.get(a.id) || 0) >= 3)
    .sort((a, b) => {
      const aIn = blueDeps.has(a.id) ? 1 : 0;
      const bIn = blueDeps.has(b.id) ? 1 : 0;
      if (aIn !== bIn) return bIn - aIn;
      const ordDiff = (orderIndex.get(a.id) || 0) - (orderIndex.get(b.id) || 0);
      return ordDiff !== 0 ? ordDiff : a.id - b.id;
    });

  let icePlaced = 0;
  for (const cand of iceCands) {
    if (icePlaced >= iceCount) break;
    const idx = orderIndex.get(cand.id) || 3;
    const frost = Math.max(2, Math.min(5, Math.floor(idx * 0.6)));
    const prev = { ...cand };
    cand.kind = 'ice';
    cand.iceCount = frost;
    if (fastIsAllClearable(clone, blockedBy, blocks)) {
      usedIds.add(cand.id);
      icePlaced++;
    } else {
      Object.assign(cand, prev);
    }
  }

  // 4. Fuse Bomb arrows (slack scales cleanly with difficulty!)
  const bombCount = twistConfig.bombs || 0;
  const bombCands = clone
    .filter((a) => !usedIds.has(a.id) && a.cells.length >= 3)
    .map((a) => ({ a, deps: computeDependencies(a.id, arrowMap, blockedBy).size }))
    .filter((x) => x.deps >= 1 && x.deps <= 7)
    .sort((x, y) => x.deps - y.deps || x.a.id - y.a.id);

  let bombsPlaced = 0;
  for (const { a, deps } of bombCands) {
    if (bombsPlaced >= bombCount) break;
    const prev = { ...a };
    a.kind = 'bomb';
    a.bombFuse = Math.max(4, deps + bombSlack + bombsPlaced * 3);
    if (fastIsAllClearable(clone, blockedBy, blocks)) {
      usedIds.add(a.id);
      bombsPlaced++;
    } else {
      Object.assign(a, prev);
    }
  }

  // 5. Harmonic Chime arrows (铃音箭: frees with a sonic wave that melts ice -2 & extends bomb fuse +2!)
  const chimeCount = twistConfig.chimes || 0;
  if (chimeCount > 0) {
    const chimeCands = clone
      .filter((a) => !usedIds.has(a.id) && a.cells.length >= 3)
      .sort((a, b) => (orderIndex.get(a.id) || 0) - (orderIndex.get(b.id) || 0) || a.id - b.id);
    let chimesPlaced = 0;
    for (const cand of chimeCands) {
      if (chimesPlaced >= chimeCount) break;
      const prev = { ...cand };
      cand.kind = 'chime';
      if (fastIsAllClearable(clone, blockedBy, blocks)) {
        usedIds.add(cand.id);
        chimesPlaced++;
      } else {
        Object.assign(cand, prev);
      }
    }
  }

  // 6. Pitch Scale Arrows (🎼 音高箭：按 1→2→3 顺序放飞触发音阶升华奖励，严格沿拓扑解序放置，永不破坏可解性)
  const pitchCount = twistConfig.pitches || 0;
  if (pitchCount > 0) {
    const pitchCands = clone
      .filter((a) => !usedIds.has(a.id) && a.kind === 'normal' && a.cells.length >= 3)
      .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0));
    if (pitchCands.length >= pitchCount) {
      const span = Math.max(1, pitchCands.length - 1);
      for (let i = 0; i < pitchCount; i++) {
        const pickIdx = Math.min(
          pitchCands.length - 1,
          Math.floor(((i + 0.5) / pitchCount) * Math.min(span, Math.max(pitchCount * 2, Math.floor(span * 0.65))))
        );
        const cand = pitchCands[pickIdx];
        if (!cand || usedIds.has(cand.id)) continue;
        cand.kind = 'pitch';
        cand.pitchOrder = i + 1;
        usedIds.add(cand.id);
      }
    }
  }

  // 7. 🧭 转向棱镜箭 (prism): 放飞时远程翻转配对目标箭的首尾朝向，严格经 verifyPuzzle 零死锁核验
  const prismCount = twistConfig.prisms || 0;
  if (prismCount > 0) {
    const prismCands = clone
      .filter((a) => !usedIds.has(a.id) && a.kind === 'normal' && a.cells.length >= 3)
      .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0) || a.id - b.id);
    let prismsPlaced = 0;
    for (const prismCand of prismCands) {
      if (prismsPlaced >= prismCount) break;
      const pOrd = orderIndex.get(prismCand.id) ?? 0;
      const targets = clone
        .filter(
          (t) =>
            !usedIds.has(t.id) &&
            t.id !== prismCand.id &&
            t.kind === 'normal' &&
            t.cells.length >= 3 &&
            (orderIndex.get(t.id) ?? 0) > pOrd &&
            !isAncestor(t.id, prismCand.id)
        )
        .sort((a, b) => (orderIndex.get(b.id) ?? 0) - (orderIndex.get(a.id) ?? 0) || a.id - b.id);
      for (const targetCand of targets.slice(0, 8)) {
        const revCells = targetCand.cells.slice().reverse();
        if (isSelfBlocking({ ...targetCand, cells: revCells }, width, height)) continue;
        const prevPrism = { ...prismCand };
        const prevTargetCells = targetCand.cells.map((c) => [...c]);
        prismCand.kind = 'prism';
        prismCand.pairId = targetCand.id;
        // 优先尝试“预翻转目标箭，放飞棱镜箭后翻正破局”，否则保持正向由棱镜换道
        targetCand.cells = revCells;
        if (verifyPuzzle(clone, width, height).allClearable) {
          usedIds.add(prismCand.id);
          usedIds.add(targetCand.id);
          prismsPlaced++;
          break;
        }
        targetCand.cells = prevTargetCells;
        if (verifyPuzzle(clone, width, height).allClearable) {
          usedIds.add(prismCand.id);
          usedIds.add(targetCand.id);
          prismsPlaced++;
          break;
        }
        Object.assign(prismCand, prevPrism);
        targetCand.cells = prevTargetCells;
      }
    }
  }

  // 8. 🚧 节拍闸门箭 (gate): 奇偶步数交替开闸，放置于前 75% 解序并经 verifyPuzzle 校验
  const gateCount = twistConfig.gates || 0;
  if (gateCount > 0) {
    const maxOrd = Math.max(1, Math.floor(clone.length * 0.75));
    const gateCands = clone
      .filter((a) => !usedIds.has(a.id) && a.kind === 'normal' && a.cells.length >= 3 && (orderIndex.get(a.id) ?? 0) <= maxOrd)
      .sort((a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0) || a.id - b.id);
    let gatesPlaced = 0;
    for (const cand of gateCands) {
      if (gatesPlaced >= gateCount) break;
      const prev = { ...cand };
      cand.kind = 'gate';
      cand.gatePhase = gatesPlaced % 2 === 0 ? 'odd' : 'even';
      cand.gateUnlocked = false;
      if (verifyPuzzle(clone, width, height).allClearable) {
        usedIds.add(cand.id);
        gatesPlaced++;
      } else {
        Object.assign(cand, prev);
      }
    }
  }

  // 9. 🌀 穿云箭 (pierce): 可穿透前方至多 1 支阻挡箭直飞脱困，优先选有阻挡的普通箭提供高燃捷径
  const pierceCount = twistConfig.pierce || 0;
  if (pierceCount > 0) {
    const pierceCands = clone
      .filter((a) => !usedIds.has(a.id) && a.kind === 'normal' && a.cells.length >= 3)
      .sort((a, b) => {
        const ba = blockedBy.get(a.id)?.size || 0;
        const bb = blockedBy.get(b.id)?.size || 0;
        const aIdeal = ba === 1 ? 2 : ba >= 2 ? 1 : 0;
        const bIdeal = bb === 1 ? 2 : bb >= 2 ? 1 : 0;
        if (bIdeal !== aIdeal) return bIdeal - aIdeal;
        return (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0) || a.id - b.id;
      });
    let piercePlaced = 0;
    for (const cand of pierceCands) {
      if (piercePlaced >= pierceCount) break;
      const prev = { ...cand };
      cand.kind = 'pierce';
      if (verifyPuzzle(clone, width, height).allClearable) {
        usedIds.add(cand.id);
        piercePlaced++;
      } else {
        Object.assign(cand, prev);
      }
    }
  }

  // 10. 🌫 迷雾暗箭 (mistCovered): 视觉云雾遮罩，清除邻近 2 格内任意箭头即吹散，零改 DAG 100% 可解
  const mistCount = twistConfig.mist || 0;
  if (mistCount > 0) {
    const mistCands = clone
      .filter(
        (a) =>
          a.kind !== 'blue' &&
          a.kind !== 'bomb' &&
          a.kind !== 'pitch' &&
          (orderIndex.get(a.id) ?? 0) >= 2
      )
      .sort((a, b) => (orderIndex.get(b.id) ?? 0) - (orderIndex.get(a.id) ?? 0) || a.id - b.id);
    for (let i = 0; i < Math.min(mistCount, mistCands.length); i++) {
      mistCands[i].mistCovered = true;
    }
  }

  return clone;
}

/**
 * Generate a dense, 100% verified solvable Arrow Puzzle for any silhouette shape!
 */
export function generateShapePuzzle(shape, options = {}) {
  const {
    seed = 1001,
    hasBlue = true,
    minBlueMoves = 7,
    maxBlueMoves = null,
    targetMaxLen = 14,
    spiralRate = 0.22,
    trapLayers = 6,
    bombSlack = 4,
    twistConfig = null,
    variant = 0,
    attempts = 8,
  } = options;

  const { width, height, grid: maskGrid, cellCount } = parseMask(shape.mask);
  let bestResult = null;
  let bestScore = -Infinity;

  for (let attempt = 0; attempt < attempts; attempt++) {
    const rng = createRng(seed + attempt * 7919);
    const board = new DagBoard(width, height, maskGrid);

    let blueArrow = null;
    const blueRaySet = new Set();

    if (hasBlue) {
      blueArrow = placeHeroBlueArrow(board, shape, rng, variant);
      if (blueArrow) {
        for (const [rx, ry] of getRayCells(blueArrow, width, height)) {
          blueRaySet.add(`${rx},${ry}`);
        }
      }
    }

    const blueDeps = new Set();
    if (blueArrow) blueDeps.add(blueArrow.id);

    // Phase 1: Seed trapLayers key blockers directly across the Blue Arrow's escape ray & its blockers' rays
    if (blueArrow) {
      let frontierCells = getRayCells(blueArrow, width, height).filter(([x, y]) =>
        board.inMaskAndFree(x, y)
      );

      for (let layer = 0; layer < trapLayers && frontierCells.length > 0; layer++) {
        const start = frontierCells[Math.floor(rng() * frontierCells.length)];
        if (!board.inMaskAndFree(start[0], start[1])) {
          frontierCells = frontierCells.filter(([x, y]) => board.inMaskAndFree(x, y));
          continue;
        }
        const arch = layer % 2 === 0 ? 'u_bend' : 'bend';
        const maxLen = Math.min(targetMaxLen, 6 + Math.floor(rng() * 8));
        const path = growCandidatePath(board, start, rng, arch, maxLen);
        if (path.length < 3) {
          frontierCells = frontierCells.filter((c) => c[0] !== start[0] || c[1] !== start[1]);
          continue;
        }

        const fwd = board.testCandidate(path);
        const revPath = path.slice().reverse();
        const rev = board.testCandidate(revPath);

        let chosenPath = null;
        let chosenCheck = null;
        if (fwd.valid && rev.valid) {
          const gentle = maxBlueMoves != null && blueDeps.size >= Math.max(2, maxBlueMoves - 2);
          const sf = scoreOrientation(fwd, blueDeps, blueRaySet, path, rng, gentle);
          const sr = scoreOrientation(rev, blueDeps, blueRaySet, revPath, rng, gentle);
          if (sf >= sr) {
            chosenPath = path;
            chosenCheck = fwd;
          } else {
            chosenPath = revPath;
            chosenCheck = rev;
          }
        } else if (fwd.valid) {
          chosenPath = path;
          chosenCheck = fwd;
        } else if (rev.valid) {
          chosenPath = revPath;
          chosenCheck = rev;
        }

        if (chosenPath) {
          const added = board.addArrow(chosenPath, 'normal', chosenCheck);
          if (added) {
            const blocksBlueChain = Array.from(chosenCheck.outSet).some((id) => blueDeps.has(id));
            if (blocksBlueChain) {
              blueDeps.add(added.id);
              const nextRay = getRayCells(added, width, height).filter(([x, y]) =>
                board.inMaskAndFree(x, y)
              );
              frontierCells = nextRay.length > 0 ? nextRay : frontierCells;
            }
          }
        }
        frontierCells = frontierCells.filter(([x, y]) => board.inMaskAndFree(x, y));
      }
    }

    // Phase 1.5: Contour-framing pass — hug the outer silhouette edge with 3-5 sleek arrows so shapes read unmistakably crisp!
    const edgeFree = board.getFreeCells().filter(([x, y]) => {
      for (const [dx, dy] of DIRS) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || nx >= width || ny < 0 || ny >= height || maskGrid[ny * width + nx] === 0) {
          return true;
        }
      }
      return false;
    });
    shuffleInPlace(edgeFree, rng);
    let contourPlaced = 0;
    for (const start of edgeFree) {
      if (contourPlaced >= 5) break;
      if (!board.inMaskAndFree(start[0], start[1])) continue;
      const path = growCandidatePath(board, start, rng, 'contour', Math.min(targetMaxLen, 6 + Math.floor(rng() * 6)));
      if (path.length < 4) continue;
      const fwd = board.testCandidate(path);
      const revPath = path.slice().reverse();
      const rev = board.testCandidate(revPath);
      let chosenPath = null;
      let chosenCheck = null;
      if (fwd.valid && rev.valid) {
        const gentle = maxBlueMoves != null && blueDeps.size >= Math.max(2, maxBlueMoves - 2);
        const sf = scoreOrientation(fwd, blueDeps, blueRaySet, path, rng, gentle);
        const sr = scoreOrientation(rev, blueDeps, blueRaySet, revPath, rng, gentle);
        chosenPath = sf >= sr ? path : revPath;
        chosenCheck = sf >= sr ? fwd : rev;
      } else if (fwd.valid) {
        chosenPath = path;
        chosenCheck = fwd;
      } else if (rev.valid) {
        chosenPath = revPath;
        chosenCheck = rev;
      }
      if (chosenPath) {
        const added = board.addArrow(chosenPath, 'normal', chosenCheck);
        if (added) {
          contourPlaced++;
          if (Array.from(chosenCheck.outSet).some((id) => blueDeps.has(id))) {
            blueDeps.add(added.id);
          }
        }
      }
    }

    // Phase 2: Main dense packing pass (spirals, U-bends, sweeping corridors, L-bends)
    let failures = 0;
    const uBendCut = Math.min(0.68, spiralRate + 0.34);
    const corridorCut = Math.min(0.86, uBendCut + 0.22);

    while (failures < 65) {
      const free = board.getFreeCellsReadOnly();
      if (free.length < 3) break;

      const start = free[Math.floor(rng() * free.length)];
      const r = rng();
      let arch = 'bend';
      let maxLen = 5 + Math.floor(rng() * Math.max(3, targetMaxLen - 4));
      if (r < spiralRate) {
        arch = 'spiral';
        maxLen = Math.min(targetMaxLen + 6, 10 + Math.floor(rng() * 11));
      } else if (r < uBendCut) {
        arch = 'u_bend';
        maxLen = 6 + Math.floor(rng() * Math.max(3, targetMaxLen - 3));
      } else if (r < corridorCut) {
        arch = 'corridor';
        maxLen = 4 + Math.floor(rng() * Math.max(4, targetMaxLen - 4));
      }

      const path = growCandidatePath(board, start, rng, arch, maxLen);
      if (path.length < 3) {
        failures++;
        continue;
      }

      const fwd = board.testCandidate(path);
      const revPath = path.slice().reverse();
      const rev = board.testCandidate(revPath);

      let chosenPath = null;
      let chosenCheck = null;
      if (fwd.valid && rev.valid) {
        const gentle = maxBlueMoves != null && blueDeps.size >= Math.max(2, maxBlueMoves - 2);
        const sf = scoreOrientation(fwd, blueDeps, blueRaySet, path, rng, gentle);
        const sr = scoreOrientation(rev, blueDeps, blueRaySet, revPath, rng, gentle);
        if (sf >= sr) {
          chosenPath = path;
          chosenCheck = fwd;
        } else {
          chosenPath = revPath;
          chosenCheck = rev;
        }
      } else if (fwd.valid) {
        chosenPath = path;
        chosenCheck = fwd;
      } else if (rev.valid) {
        chosenPath = revPath;
        chosenCheck = rev;
      }

      if (chosenPath) {
        const added = board.addArrow(chosenPath, 'normal', chosenCheck);
        if (added) {
          if (Array.from(chosenCheck.outSet).some((id) => blueDeps.has(id))) {
            blueDeps.add(added.id);
          }
          failures = 0;
        } else {
          failures++;
        }
      } else {
        failures++;
      }
    }

    // Phase 3: Cleanly fill small 2-4 cell pockets for razor-sharp silhouette coverage
    fillSmallPockets(board, rng);

    // Optional Phase 4: Inject Twist Lab mechanics
    const finalArrows = twistConfig
      ? injectTwists(board.arrows, width, height, twistConfig, rng, bombSlack)
      : board.arrows;

    const report = verifyPuzzle(finalArrows, width, height);
    if (!report.allClearable) continue;

    let filledCells = 0;
    let gracefulCount = 0;
    let stubCount = 0;
    for (const a of finalArrows) {
      filledCells += a.cells.length;
      if (a.cells.length >= 4 && a.cells.length <= 16) gracefulCount++;
      if (a.cells.length <= 2) stubCount++;
    }
    const coverage = filledCells / cellCount;
    let blueQuality = 0;
    if (hasBlue) {
      const bm = report.minMovesToFreeBlue;
      if (maxBlueMoves != null) {
        if (bm >= minBlueMoves && bm <= maxBlueMoves) {
          blueQuality = 38 + Math.min(bm, maxBlueMoves) * 2.2;
        } else if (bm > maxBlueMoves) {
          blueQuality = 18 - (bm - maxBlueMoves) * 28;
        } else {
          blueQuality = bm * 3 - (minBlueMoves - bm) * 10;
        }
      } else {
        blueQuality = Math.min(bm, minBlueMoves + 8) * 3 + report.blueDepth * 6;
      }
    }
    // 美学综合评分：高剪影饱满度 + 流畅舒展中长箭 + 精确步数带 + 抑制零碎 2 格短箭！
    const quality = coverage * 125 + blueQuality + gracefulCount * 1.4 - stubCount * 3.0;

    if (quality > bestScore) {
      bestScore = quality;
      bestResult = {
        width,
        height,
        maskGrid,
        arrows: finalArrows,
        coverage,
        report,
        fingerprint: computeBoardFingerprint(width, height, finalArrows),
      };
    }

    const blueInBand =
      !hasBlue ||
      (report.minMovesToFreeBlue >= minBlueMoves &&
        (maxBlueMoves == null || report.minMovesToFreeBlue <= maxBlueMoves));
    if (coverage >= 0.94 && stubCount <= 3 && blueInBand) {
      break;
    }
  }

  return bestResult;
}

/**
 * Helper to take a handcrafted arrow blueprint, resolve any residual empty pockets cleanly,
 * and verify 100% solvability.
 */
export function finalizeBlueprint(width, height, maskGrid, arrows, seed = 42) {
  const board = new DagBoard(width, height, maskGrid);
  for (const a of arrows) {
    board.addArrow(a.cells, a.kind);
  }
  const rng = createRng(seed);
  fillSmallPockets(board, rng);
  const report = verifyPuzzle(board.arrows, width, height);
  return {
    width,
    height,
    maskGrid,
    arrows: board.arrows,
    report,
  };
}
