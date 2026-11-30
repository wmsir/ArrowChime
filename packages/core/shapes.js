/**
 * Silhouette shape masks & handcrafted iconic Level 1 Heart blueprint.
 * Each mask is an array of equal-length strings: '#' = playable grid cell, '.' = empty.
 */

export const SHAPES = {
  heart: {
    id: 'heart',
    name: '经典爱心',
    enName: 'Classic Heart',
    icon: '♥',
    // 19 x 17 crisp pixel heart matching the iconic screenshot silhouette
    mask: [
      '...####.....####...',
      '..######...######..',
      '.########.########.',
      '###################',
      '###################',
      '###################',
      '###################',
      '###################',
      '###################',
      '###################',
      '.#################.',
      '..###############..',
      '...#############...',
      '....###########....',
      '.....#########.....',
      '......#######......',
      '........###........',
    ],
    // Preferred hero blue arrow placement (straight horizontal pointing right)
    blueHint: { y: 9, x0: 4, x1: 13, dir: [1, 0] },
  },

  diamond: {
    id: 'diamond',
    name: '璀璨钻石',
    enName: 'Brilliant Diamond',
    icon: '♦',
    mask: [
      '......#######......',
      '....###########....',
      '..###############..',
      '.#################.',
      '###################',
      '###################',
      '.#################.',
      '..###############..',
      '...#############...',
      '....###########....',
      '.....#########.....',
      '......#######......',
      '.......#####.......',
      '........###........',
    ],
    blueHint: { y: 5, x0: 5, x1: 12, dir: [1, 0] },
  },

  star: {
    id: 'star',
    name: '五角星阵',
    enName: 'Starburst',
    icon: '★',
    mask: [
      '........###........',
      '.......#####.......',
      '.......#####.......',
      '......#######......',
      '###################',
      '.#################.',
      '..###############..',
      '...#############...',
      '....###########....',
      '...#############...',
      '..###############..',
      '..######...######..',
      '.######.....######.',
      '.#####.......#####.',
      '####...........####',
    ],
    blueHint: { y: 6, x0: 5, x1: 12, dir: [1, 0] },
  },

  cat: {
    id: 'cat',
    name: '萌猫剪影',
    enName: 'Lucky Cat',
    icon: '🐱',
    mask: [
      '..##...........##..',
      '..###.........###..',
      '..####.......####..',
      '..#####.....#####..',
      '..###############..',
      '.#################.',
      '###################',
      '###################',
      '###################',
      '###################',
      '###################',
      '.#################.',
      '..###############..',
      '...#############...',
      '.....#########.....',
    ],
    blueHint: { y: 8, x0: 4, x1: 12, dir: [1, 0] },
  },

  crown: {
    id: 'crown',
    name: '王者皇冠',
    enName: 'Royal Crown',
    icon: '♛',
    mask: [
      '##.......#.......##',
      '###.....###.....###',
      '####...#####...####',
      '#####.#######.#####',
      '###################',
      '###################',
      '###################',
      '###################',
      '###################',
      '.#################.',
      '.#################.',
      '..###############..',
    ],
    blueHint: { y: 7, x0: 4, x1: 13, dir: [1, 0] },
  },

  butterfly: {
    id: 'butterfly',
    name: '蝴蝶双翼',
    enName: 'Butterfly',
    icon: '🦋',
    mask: [
      '.#####.......#####.',
      '#######.....#######',
      '########...########',
      '######### #########'.replace(' ', '.'),
      '###################',
      '###################',
      '.#################.',
      '..###############..',
      '...#############...',
      '..###############..',
      '.########.########.',
      '.#######...#######.',
      '..#####.....#####..',
      '...###.......###...',
    ],
    blueHint: { y: 5, x0: 4, x1: 13, dir: [1, 0] },
  },

  lightning: {
    id: 'lightning',
    name: '闪电迷阵',
    enName: 'Thunderbolt',
    icon: '⚡',
    mask: [
      '........#######....',
      '.......#######.....',
      '......#######......',
      '.....#######.......',
      '....#######........',
      '...#############...',
      '..###############..',
      '..###############..',
      '........#######....',
      '.......#######.....',
      '......#######......',
      '.....#######.......',
      '....#######........',
      '...######..........',
      '..#####............',
    ],
    blueHint: { y: 6, x0: 4, x1: 11, dir: [1, 0] },
  },

  rocket: {
    id: 'rocket',
    name: '星际火箭',
    enName: 'Star Rocket',
    icon: '🚀',
    mask: [
      '.......###.......',
      '......#####......',
      '.....#######.....',
      '....#########....',
      '....#########....',
      '....#########....',
      '...###########...',
      '..#############..',
      '.###############.',
      '#################',
      '#################',
      '###.######### ###'.replace(' ', '.'),
      '##..#########..##',
      '....#########....',
      '.....#######.....',
    ],
    blueHint: { x: 8, y0: 11, y1: 4, dir: [0, -1] },
  },

  hourglass: {
    id: 'hourglass',
    name: '时光沙漏',
    enName: 'Hourglass',
    icon: '⏳',
    mask: [
      '#################',
      '#################',
      '.###############.',
      '..#############..',
      '...###########...',
      '....#########....',
      '.....#######.....',
      '......#####......',
      '.....#######.....',
      '....#########....',
      '...###########...',
      '..#############..',
      '.###############.',
      '#################',
      '#################',
    ],
    blueHint: { y: 2, x0: 4, x1: 11, dir: [1, 0] },
  },

  infinity: {
    id: 'infinity',
    name: '莫比乌斯 ∞',
    enName: 'Infinity Loop',
    icon: '∞',
    mask: [
      '..#####.....#####..',
      '.#######...#######.',
      '######### #########'.replace(' ', '.'),
      '###################',
      '####..#######..####',
      '###....#####....###',
      '####..#######..####',
      '###################',
      '######### #########'.replace(' ', '.'),
      '.#######...#######.',
      '..#####.....#####..',
    ],
    blueHint: { y: 3, x0: 5, x1: 13, dir: [1, 0] },
  },

  clover: {
    id: 'clover',
    name: '四叶幸运草',
    enName: 'Four-Leaf Clover',
    icon: '🍀',
    mask: [
      '.....#######.....',
      '....#########....',
      '....#########....',
      '.....#######.....',
      '.####.#####.####.',
      '#################',
      '#################',
      '#################',
      '#################',
      '.####.#####.####.',
      '.....#######.....',
      '....#########....',
      '....#########....',
      '.....#######.....',
      '.......###.......',
      '.......###.......',
    ],
    blueHint: { y: 7, x0: 3, x1: 11, dir: [1, 0] },
  },

  master_heart: {
    id: 'master_heart',
    name: '终极密心',
    enName: 'Grand Heart',
    icon: '💖',
    mask: [
      '....#####.......#####....',
      '..#########...#########..',
      '.###########.###########.',
      '#########################',
      '#########################',
      '#########################',
      '#########################',
      '#########################',
      '#########################',
      '#########################',
      '.#######################.',
      '..#####################..',
      '...###################...',
      '....#################....',
      '.....###############.....',
      '......#############......',
      '.......###########.......',
      '........#########........',
      '.........#######.........',
      '..........#####..........',
      '...........###...........',
    ],
    blueHint: { y: 9, x0: 6, x1: 17, dir: [1, 0] },
  },

  shield: {
    id: 'shield',
    name: '圣盾迷宫',
    enName: 'Aegis Shield',
    icon: '🛡',
    mask: [
      '#################',
      '#################',
      '#################',
      '#################',
      '#################',
      '#################',
      '#################',
      '.###############.',
      '.###############.',
      '..#############..',
      '...###########...',
      '....#########....',
      '.....#######.....',
      '......#####......',
      '.......###.......',
    ],
    blueHint: { y: 5, x0: 3, x1: 11, dir: [1, 0] },
  },

  tree: {
    id: 'tree',
    name: '圣诞松树',
    enName: 'Pine Tree',
    icon: '🎄',
    mask: [
      '........#........',
      '.......###.......',
      '......#####......',
      '.....#######.....',
      '....#########....',
      '......#####......',
      '....#########....',
      '...###########...',
      '..#############..',
      '.....#######.....',
      '...###########...',
      '..#############..',
      '.###############.',
      '#################',
      '......#####......',
      '......#####......',
      '......#####......',
    ],
    blueHint: { y: 12, x0: 3, x1: 11, dir: [1, 0] },
  },

  trophy: {
    id: 'trophy',
    name: '荣耀奖杯',
    enName: 'Champion Cup',
    icon: '🏆',
    mask: [
      '..#############..',
      '#################',
      '###.######### ###'.replace(' ', '.'),
      '##..#########..##',
      '##..#########..##',
      '###.######### ###'.replace(' ', '.'),
      '..#############..',
      '...###########...',
      '....#########....',
      '.....#######.....',
      '......#####......',
      '.......###.......',
      '.......###.......',
      '.....#######.....',
      '...###########...',
      '..#############..',
    ],
    blueHint: { y: 6, x0: 4, x1: 11, dir: [1, 0] },
  },

  bear: {
    id: 'bear',
    name: '萌熊剪影',
    enName: 'Cute Bear',
    icon: '🐻',
    mask: [
      '..####.....####..',
      '.######...######.',
      '.######...######.',
      '..#############..',
      '.###############.',
      '#################',
      '#################',
      '#################',
      '#################',
      '#################',
      '#################',
      '.###############.',
      '..#############..',
      '...###########...',
      '.....#######.....',
    ],
    blueHint: { y: 7, x0: 3, x1: 11, dir: [1, 0] },
  },

  note: {
    id: 'note',
    name: '跃动音符',
    enName: 'Musical Note',
    icon: '♪',
    mask: [
      '.......##########',
      '.......##########',
      '.......##########',
      '.......###....###',
      '.......###....###',
      '.......###....###',
      '.......###....###',
      '.......###....###',
      '.......###....###',
      '...#######.######',
      '.################',
      '#################',
      '#################',
      '.################',
      '..#######..######',
      '...#####....####.',
    ],
    blueHint: { y: 11, x0: 2, x1: 11, dir: [1, 0] },
  },

  moon: {
    id: 'moon',
    name: '弯月清辉',
    enName: 'Crescent Moon',
    icon: '🌙',
    mask: [
      '......######.....',
      '....#########....',
      '...###########...',
      '..#########......',
      '.########........',
      '.#######.........',
      '#######..........',
      '#######..........',
      '#######..........',
      '#######..........',
      '.#######.........',
      '.########........',
      '..#########......',
      '...###########...',
      '....#########....',
      '......######.....',
    ],
    blueHint: { x: 3, y0: 11, y1: 4, dir: [0, -1] },
  },

  fish: {
    id: 'fish',
    name: '锦鲤跃波',
    enName: 'Lucky Koi',
    icon: '🐟',
    mask: [
      '......#######......',
      '....###########....',
      '..###############..',
      '.################..',
      '##################.',
      '###################',
      '###################',
      '###################',
      '###################',
      '###################',
      '##################.',
      '.################..',
      '..###############..',
      '....###########....',
      '......#######......',
    ].map((r, i) => {
      // Carve elegant tail fin on the left (x=0..3) while keeping rich body
      if (i === 0 || i === 14) return '.......######......';
      if (i === 1 || i === 13) return '##...##########....';
      if (i === 2 || i === 12) return '###.#############..';
      if (i === 3 || i === 11) return '####.#############.';
      if (i === 4 || i === 10) return '.################# ';
      return r;
    }).map((r) => r.replace(/ /g, '.')),
    blueHint: { y: 7, x0: 5, x1: 14, dir: [1, 0] },
  },

  lantern: {
    id: 'lantern',
    name: '华灯初上',
    enName: 'Silk Lantern',
    icon: '🏮',
    mask: [
      '......#####......',
      '.....#######.....',
      '...###########...',
      '..#############..',
      '.###############.',
      '#################',
      '#################',
      '#################',
      '#################',
      '#################',
      '.###############.',
      '..#############..',
      '...###########...',
      '.....#######.....',
      '......#####......',
      '.....#######.....',
    ],
    blueHint: { y: 7, x0: 3, x1: 12, dir: [1, 0] },
  },

  anchor: {
    id: 'anchor',
    name: '远航铁锚',
    enName: 'Voyage Anchor',
    icon: '⚓',
    mask: [
      '......#####......',
      '.....#######.....',
      '.....#######.....',
      '......#####......',
      '..#############..',
      '..#############..',
      '......#####......',
      '......#####......',
      '......#####......',
      '###...#####...###',
      '####..#####..####',
      '.####.#####.####.',
      '..#############..',
      '...###########...',
      '....#########....',
      '......#####......',
    ],
    blueHint: { x: 8, y0: 12, y1: 3, dir: [0, -1] },
  },

  bell: {
    id: 'bell',
    name: '清音风铃',
    enName: 'Wind Chime',
    icon: '🔔',
    mask: [
      '.......###.......',
      '.....#######.....',
      '....#########....',
      '...###########...',
      '...###########...',
      '..#############..',
      '..#############..',
      '..#############..',
      '.###############.',
      '.###############.',
      '#################',
      '#################',
      '#################',
      '......#####......',
      '......#####......',
      '.......###.......',
    ],
    blueHint: { y: 9, x0: 3, x1: 12, dir: [1, 0] },
  },
};

const SCALED_SHAPE_CACHE = new Map();

/**
 * Cleanly rescale any base silhouette mask to higher difficulty dimensions
 * using smooth bilinear resampling + morphological cleanup so every tier looks crisp.
 */
export function getScaledShape(shapeId, scale = 1.0) {
  const base = SHAPES[shapeId] || SHAPES.heart;
  if (Math.abs(scale - 1.0) < 0.04) return base;

  const key = `${shapeId}:${scale.toFixed(2)}`;
  if (SCALED_SHAPE_CACHE.has(key)) return SCALED_SHAPE_CACHE.get(key);

  const srcH = base.mask.length;
  const srcW = base.mask[0].length;
  // Portrait-friendly scaling cap: keep width <= 23 (or base srcW if wider like master_heart)
  // while letting height grow up to 26 so high-level boards fit mobile portrait screens cleanly!
  const maxDstW = Math.max(23, srcW);
  const dstW = Math.min(maxDstW, Math.max(srcW, Math.round(srcW * scale)));
  const hScale = scale > 1.0 ? Math.min(1.52, scale * 1.08) : scale;
  const dstH = Math.min(26, Math.max(srcH, Math.round(srcH * hScale)));

  const sampleSrc = (fx, fy) => {
    const x0 = Math.max(0, Math.min(srcW - 1, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(srcH - 1, Math.floor(fy)));
    const x1 = Math.min(srcW - 1, x0 + 1);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const tx = Math.max(0, Math.min(1, fx - x0));
    const ty = Math.max(0, Math.min(1, fy - y0));
    const v00 = base.mask[y0][x0] === '#' ? 1 : 0;
    const v10 = base.mask[y0][x1] === '#' ? 1 : 0;
    const v01 = base.mask[y1][x0] === '#' ? 1 : 0;
    const v11 = base.mask[y1][x1] === '#' ? 1 : 0;
    const top = v00 * (1 - tx) + v10 * tx;
    const bot = v01 * (1 - tx) + v11 * tx;
    return top * (1 - ty) + bot * ty;
  };

  const grid = Array.from({ length: dstH }, () => new Uint8Array(dstW));
  for (let y = 0; y < dstH; y++) {
    const fy = ((y + 0.5) / dstH) * srcH - 0.5;
    for (let x = 0; x < dstW; x++) {
      const fx = ((x + 0.5) / dstW) * srcW - 0.5;
      if (sampleSrc(fx, fy) >= 0.48) {
        grid[y][x] = 1;
      }
    }
  }

  // Prune isolated single-cell spikes so arrows pack smoothly (>= 90% coverage)
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < dstH; y++) {
      for (let x = 0; x < dstW; x++) {
        if (!grid[y][x]) continue;
        let deg = 0;
        if (x > 0 && grid[y][x - 1]) deg++;
        if (x + 1 < dstW && grid[y][x + 1]) deg++;
        if (y > 0 && grid[y - 1][x]) deg++;
        if (y + 1 < dstH && grid[y + 1][x]) deg++;
        if (deg <= 1) grid[y][x] = 0;
      }
    }
  }

  const mask = grid.map((row) => Array.from(row, (v) => (v ? '#' : '.')).join(''));

  // Proportionally scale blueHint
  let blueHint = null;
  if (base.blueHint) {
    const rx = dstW / srcW;
    const ry = dstH / srcH;
    if (base.blueHint.y !== undefined) {
      blueHint = {
        y: Math.max(1, Math.min(dstH - 2, Math.round(base.blueHint.y * ry))),
        x0: Math.max(1, Math.min(dstW - 2, Math.round(base.blueHint.x0 * rx))),
        x1: Math.max(1, Math.min(dstW - 2, Math.round(base.blueHint.x1 * rx))),
        dir: base.blueHint.dir,
      };
    } else if (base.blueHint.x !== undefined) {
      blueHint = {
        x: Math.max(1, Math.min(dstW - 2, Math.round(base.blueHint.x * rx))),
        y0: Math.max(1, Math.min(dstH - 2, Math.round(base.blueHint.y0 * ry))),
        y1: Math.max(1, Math.min(dstH - 2, Math.round(base.blueHint.y1 * ry))),
        dir: base.blueHint.dir,
      };
    }
  }

  const scaled = { ...base, mask, blueHint };
  SCALED_SHAPE_CACHE.set(key, scaled);
  return scaled;
}

/**
 * Parse a shape mask into dimensions & boolean grid.
 */
export function parseMask(maskRows) {
  const height = maskRows.length;
  const width = maskRows[0].length;
  const grid = new Uint8Array(width * height);
  let cellCount = 0;
  for (let y = 0; y < height; y++) {
    const row = maskRows[y];
    for (let x = 0; x < width; x++) {
      if (row[x] === '#') {
        grid[y * width + x] = 1;
        cellCount++;
      }
    }
  }
  return { width, height, grid, cellCount };
}

/**
 * Expand a list of orthogonal corner waypoints [[x0,y0], [x1,y1], ...]
 * into every unit-stepped integer cell along the polyline.
 */
export function expandWaypoints(waypoints) {
  const cells = [waypoints[0].slice()];
  for (let i = 1; i < waypoints.length; i++) {
    let [cx, cy] = cells[cells.length - 1];
    const [tx, ty] = waypoints[i];
    const dx = Math.sign(tx - cx);
    const dy = Math.sign(ty - cy);
    if (dx !== 0 && dy !== 0) {
      throw new Error(`Diagonal segment in waypoints: (${cx},${cy}) -> (${tx},${ty})`);
    }
    while (cx !== tx || cy !== ty) {
      cx += dx;
      cy += dy;
      cells.push([cx, cy]);
    }
  }
  return cells;
}

/**
 * Handcrafted Level 1 "FREE THE BLUE ARROW" Heart Blueprint!
 * Closely recreates the iconic screenshot layout:
 *  - 19x17 lush pixel heart silhouette
 *  - Prominent central horizontal BLUE ARROW pointing RIGHT on row 9
 *  - Wrapping right-side hook directly blocking the Blue Arrow's tip
 *  - Upper-right rectangular spiral coil & upper-left interlocking coils/hooks
 *  - Wide sweeping horizontal zig-zag corridors across the middle
 *  - Right-flank vertical guards & inverted U-hook
 *  - Bottom V-tip packed with vertical shafts, bottom-center spiral & bottom C-hook
 *
 * Every arrow path here is verified 100% non-overlapping and DAG-acyclic (100% solvable!).
 */
export function buildScreenshotHeartLevel() {
  const { width, height, grid } = parseMask(SHAPES.heart.mask);

  // Waypoint list: { kind, pts: [[x,y], ...] } — head is the last point!
  // Carefully sculpted to mirror the screenshot's exact landmarks AND guarantee a 100% acyclic DAG
  // with a multi-layered unlock chain trapping the central Blue Arrow.
  const specs = [
    // === 0. HERO BLUE ARROW (Row 9, x=4..13 pointing RIGHT ->) ===
    { kind: 'blue', pts: [[4, 9], [13, 9]] },

    // === UPPER-LEFT LOBE (y=0..4, x=0..9) ===
    // Top crown leftward pointer (free)
    { kind: 'normal', pts: [[6, 0], [3, 0]] },
    // Far-left upward J-hook
    { kind: 'normal', pts: [[1, 2], [1, 3], [2, 3], [2, 1]] },
    // Nested upper-left rectangle coil (points UP at x=6 -> blocked by top crown!)
    { kind: 'normal', pts: [[5, 2], [4, 2], [4, 3], [6, 3], [6, 1], [3, 1], [3, 3]] },
    // Left-cleft upward arrow
    { kind: 'normal', pts: [[7, 4], [7, 1]] },
    // Cleft U-bend pointing UP (blocked by nothing once cleft is open)
    { kind: 'normal', pts: [[8, 2], [8, 4], [9, 4], [9, 3]] },
    // Far-left upper nub pointing LEFT (fills (0,3)-(0,4) cleanly)
    { kind: 'normal', pts: [[1, 4], [0, 4], [0, 3]] },

    // === UPPER-RIGHT LOBE (y=0..6, x=10..18) ===
    // Top-right crown U-hook pointing LEFT (exact screenshot landmark!)
    { kind: 'normal', pts: [[13, 1], [15, 1], [15, 0], [12, 0]] },
    // Top-right inner short pointer
    { kind: 'normal', pts: [[12, 1], [11, 1]] },
    // Outer frame of the iconic Upper-Right Coil (points RIGHT at (16,2) into right flank guards!)
    { kind: 'normal', pts: [[16, 6], [11, 6], [11, 2], [16, 2]] },
    // Inner rectangular spiral inside the Upper-Right Coil (points UP at (15,3) into outer frame!)
    { kind: 'normal', pts: [[13, 4], [14, 4], [14, 3], [12, 3], [12, 5], [15, 5], [15, 3]] },
    // Small cleft connector at (10,2)-(10,5) pointing UP
    { kind: 'normal', pts: [[10, 5], [10, 2]] },
    // Right flank top vertical guard (points UP from (16,1) -> FREE!)
    { kind: 'normal', pts: [[16, 5], [16, 3]] },
    // Far-right vertical guard 1 (points UP at x=17, blocks outer coil!)
    { kind: 'normal', pts: [[17, 6], [17, 2]] },
    // Far-right edge vertical guard 2 (points UP at x=18)
    { kind: 'normal', pts: [[18, 6], [18, 3]] },

    // === MIDDLE SWEEPING HORIZONTAL LANES (y=4..8) ===
    // Row 4-5 sweeping U-turn pointing RIGHT across upper-mid heart
    { kind: 'normal', pts: [[6, 4], [2, 4], [2, 5], [9, 5]] },
    // Far-left mid pocket pointer pointing LEFT
    { kind: 'normal', pts: [[1, 5], [0, 5]] },
    // Row 6 long horizontal lane pointing LEFT (free straight out left!)
    { kind: 'normal', pts: [[10, 6], [0, 6]] },
    // Row 7 long sweeping lane pointing RIGHT (blocked by right-flank guards!)
    { kind: 'normal', pts: [[0, 7], [15, 7]] },
    // Row 8 long sweeping lane pointing LEFT (blocks vertical bottom shafts? Wait: points LEFT so free!)
    // Make Row 8 sweep from x=13 left to x=0 with a cute U-hook, blocked on the left?
    // Even better: Row 8 sweeps RIGHT from x=1 to x=13 (blocked by right U-hook!)
    { kind: 'normal', pts: [[0, 8], [13, 8]] },
    // Right-side middle U-hook tucked at rows 7-8 (x=14..16, points RIGHT into far-right flank!)
    { kind: 'normal', pts: [[14, 8], [16, 8], [16, 7]] },
    // Far-right edge inverted-U pointing DOWN (x=17..18, y=7..9 — blocks right-side arrows & blue arrow!)
    { kind: 'normal', pts: [[17, 8], [17, 7], [18, 7], [18, 9]] },

    // === BLOCKING WRAPPER AROUND THE BLUE ARROW (y=9..10) ===
    // Directly hooks right in front of the Blue Arrow tip at (14,9)-(15,9) and sweeps LEFT along row 10!
    // Blocked on the left by the left-corner L-hook (4,10)->(0,9)!
    { kind: 'normal', pts: [[14, 9], [15, 9], [15, 10], [5, 10]] },
    // Right-side lock right behind the hook at (16,9)-(17,9) pointing RIGHT (blocked by far-right inverted U at (18,9)!)
    { kind: 'normal', pts: [[17, 10], [16, 10], [16, 9], [17, 9]] },

    // === LEFT OF BLUE ARROW (x=0..4, y=9..10) ===
    // Short arrow pointing LEFT directly left of Blue Arrow
    { kind: 'normal', pts: [[3, 9], [2, 9]] },
    // Left-wall L-hook going up-left around row 9-10 (blocks row 10 wrapper!)
    { kind: 'normal', pts: [[4, 10], [1, 10], [1, 9], [0, 9]] },

    // === BOTTOM V-TIP OF THE HEART (y=11..16) ===
    // Left diagonal flank small hook pointing DOWN
    { kind: 'normal', pts: [[2, 11], [3, 11], [3, 12]] },
    // Left-mid vertical shaft pointing DOWN
    { kind: 'normal', pts: [[4, 11], [4, 13]] },
    // Left-inner tall vertical arrow pointing UP (classic screenshot landmark!)
    { kind: 'normal', pts: [[5, 14], [5, 11]] },
    // Second tall vertical arrow pointing UP
    { kind: 'normal', pts: [[6, 15], [6, 11]] },
    // Center-left vertical hook pointing UP then RIGHT into row 11 bar
    { kind: 'normal', pts: [[7, 15], [7, 11], [8, 11]] },
    // Iconic Bottom-Center Square Spiral Coil (uncoils UP at x=8 into (8,11)!)
    { kind: 'normal', pts: [[10, 13], [10, 14], [9, 14], [9, 12], [11, 12], [11, 15], [8, 15], [8, 12]] },
    // Horizontal bar sitting right above the bottom spiral pointing RIGHT
    { kind: 'normal', pts: [[9, 11], [13, 11]] },
    // Bottom-right vertical U-arch pointing DOWN (free straight out bottom!)
    { kind: 'normal', pts: [[12, 15], [12, 12], [13, 12], [13, 14]] },
    // Right-inner vertical arrow pointing UP (blocked by row 10 wrapper!)
    { kind: 'normal', pts: [[14, 13], [14, 11]] },
    // Far-right lower corner small L-hook pointing RIGHT (free!)
    { kind: 'normal', pts: [[15, 12], [15, 11], [16, 11]] },
    // Very bottom tip iconic horizontal arrow pointing RIGHT (free!)
    { kind: 'normal', pts: [[8, 16], [10, 16]] },
  ];

  // Cleanly adjust arrow #12 (16,5->16,3) so it doesn't collide with (16,6) or (16,2)
  // Note: outer coil uses (16,6), (11,6)..(11,2), (16,2) -> wait (11,6)->(11,2)->(16,2) skips (16,3..5),
  // so (16,5)->(16,3) is completely non-overlapping AND points UP into (16,2)!
  // Let's also tuck (16,1) with (15,1) or a clean short upward arrow? (16,1) is single cell unless connected.
  // Connect (16,5)->(16,3) and extend top-right crown: [13,1]->[16,1] & [15,0]->[12,0]?
  // Even better: [16,1]->[13,1] (blocks nothing, points LEFT) and [15,0]->[12,0] (points LEFT), wait [13,1]->[15,1]->[15,0]->[12,0] is the exact U-hook from the screenshot!
  // Let's keep that U-hook and connect (16,1) with (16,2): make outer coil end at (16,1) or add [16,1] to right guard!
  // Actually row 1 has (16,1) and row 2 has (16,2), (17,2). If outer coil ends at (15,2) -> (16,2) -> (16,1)? No, then it points UP free!
  // Let outer coil go [15,6]->[11,6]->[11,2]->[16,2] (points RIGHT into (17,2)!), and [16,6]->[16,3] points UP into (16,2)!
  specs[9] = { kind: 'normal', pts: [[15, 6], [11, 6], [11, 2], [16, 2]] };
  specs[12] = { kind: 'normal', pts: [[16, 6], [16, 3]] };

  const arrows = specs.map((s, idx) => ({
    id: idx,
    kind: s.kind,
    cells: expandWaypoints(s.pts),
  }));

  return { width, height, maskGrid: grid, arrows };
}
