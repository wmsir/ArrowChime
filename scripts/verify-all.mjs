/**
 * 《箭弦清音 · ArrowChime》v1.0.4 全套自动化验收脚本（含 T1–T16 全量回归与防刷/合规门禁）
 *  1. 跨端核心同步一致性 + PWA sw.js 全核心覆盖 + 全端语法与 ESM 导入校验 (T1)
 *  2. 确定性固定种子、36/36 千关指纹零漂移回归、1–1000 关锯齿曲线 & 1001+ 无尽神域校验 (T3)
 *  3. 22 款棋盘剪影 + 9 大模式（含音律乐章、自定义试炼 & 清音试炼塔 F1–F30）100% 可解性验证
 *  4. 零版权速度响应旋律引擎（12 首曲目 + 4 档合奏升级 + Fever 同步窗 + 通关演奏录谱）验证
 *  5. 引擎核心玩法、防刷经济、Undo 铁律、连胜防 SL、悬赏手账、试炼塔 6 祝福与存档清洗全套回归 (T4–T15)
 *  6. 全目录微信合规红线扫描、纯 ES5 开放数据域、多屏布局零重叠、小游戏 mock-wx 冒烟与 Web DOM 完整性 (T2, T16)
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { APP_VERSION, APP_VERSION_CODE } from '../packages/core/version.js';
import {
  ACHIEVEMENTS,
  ARROW_SKIN_CATALOG,
  ArrowChimeEngine,
  buildLaunchQueryKey,
  DAILY_QUEST_POOL,
  JOURNEY_BOSS_BONUS_COINS,
  MAX_DAILY_RELAY_COINS,
  NEWCOMER_GOALS,
  selectDailyQuestsForDate,
  RELAY_FINISH_COINS,
  RELAY_MOVES_PER_TURN,
  RELAY_PAR_RANGE,
  RELAY_PARTICIPANT_COINS,
  computeConsecutiveStreak,
  MAX_DAILY_QUEST_COINS,
  MAX_DAILY_REPLAY_COINS,
  MAX_DAILY_TOWER_COINS,
  THEME_ORDER,
  TOWER_BLESSINGS,
  TOWER_REROLL_COST,
  SEASON_TIERS,
  SEASON_MILESTONES,
  DAILY_FREE_TICKETS,
  MAX_DAILY_TICKET_AD_REFILLS,
  LUCKY_TICKET_BUFFS,
  getRankFromTotalStars,
  getSeasonKey,
  getSeasonMeta,
  computeInheritedStars,
  settleSeasonMatch,
  mergeSave,
} from '../packages/core/engine.js';
import { ALL_SHAPE_IDS, buildLevel, getLevelSpec, getTodayKey, getWeekKey } from '../packages/core/levels.js';
import { generateShapePuzzle } from '../packages/core/generator.js';
import { SHAPES, getScaledShape } from '../packages/core/shapes.js';
import {
  buildOccupancyGrid,
  checkArrowEscape,
  findFirstBlocker,
  getEchoHint,
  getFreeArrows,
  validateReverseMove,
  verifyEchoOrder,
  verifyPuzzle,
} from '../packages/core/solver.js';
import {
  getJourneyBlockMap,
  getJourneyBlockProgress,
  getJourneyStep,
  getJourneyStepForLevel,
  JOURNEY_UNLOCK_INFO,
  JOURNEY_UNLOCKS,
} from '../packages/core/journey.js';
import { MelodyDirector, SONGS } from '../packages/core/melodies.js';
import {
  buildDailyEmojiReport,
  buildShareEntrancePath,
  decodeRelayMoves,
  encodeRelayMoves,
  encodeShareQuery,
  formatShareTitle,
  formatShareLevelLabel,
  parseShareQuery,
  pickDefaultChallengeTagId,
  SAFE_CHALLENGE_TAGS,
  SAFE_GIFT_MESSAGES,
} from '../packages/core/share-codec.js';
import {
  FWPT_TELEMETRY_APP_KEY,
  FWPT_TELEMETRY_ENDPOINT,
  pingArrowChimeTelemetry,
} from '../packages/core/telemetry.js';
import { MAX_DAILY_AD_FALLBACK, MiniGameAdManager } from '../apps/minigame/utils/mg-ad.js';
import { computeHomeLayout } from '../apps/minigame/ui/home.js';
import { ArrowChimeMiniGame } from '../apps/minigame/game.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function walkJsFiles(dir) {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === 'node_modules' || ent.name === '.git' || ent.name === 'upload-materials') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out = out.concat(walkJsFiles(full));
    else if (ent.name.endsWith('.js') || ent.name.endsWith('.mjs')) out.push(full);
  }
  return out;
}

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    failures++;
    console.error('FAIL:', msg);
  }
}

// 1. Sync & version consistency integrity
const rootPkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const mobilePkg = JSON.parse(fs.readFileSync(path.join(root, 'apps/mobile-app/package.json'), 'utf8'));
const swText = fs.readFileSync(path.join(root, 'apps/mobile-web/sw.js'), 'utf8');
assert(rootPkg.version === APP_VERSION, `Version mismatch: package.json=${rootPkg.version} vs version.js=${APP_VERSION}`);
assert(mobilePkg.version === APP_VERSION, `Version mismatch: mobile-app/package.json=${mobilePkg.version} vs ${APP_VERSION}`);
assert(swText.includes(`arrowchime-v${APP_VERSION}`), `Service Worker cache version out of sync with ${APP_VERSION}`);
assert(Number.isInteger(APP_VERSION_CODE) && APP_VERSION_CODE >= 10000, `Invalid APP_VERSION_CODE ${APP_VERSION_CODE}`);

const coreDir = path.join(root, 'packages', 'core');
const coreFiles = fs.readdirSync(coreDir).filter((f) => f.endsWith('.js'));
assert(coreFiles.length >= 12, `T1: Expected >= 12 core modules (incl. share-codec & tower), got ${coreFiles.length}`);
for (const target of ['apps/mobile-web/core', 'apps/miniprogram/core', 'apps/minigame/core']) {
  for (const f of coreFiles) {
    const a = fs.readFileSync(path.join(coreDir, f), 'utf8');
    const bPath = path.join(root, target, f);
    assert(fs.existsSync(bPath), `Missing synced file ${target}/${f}`);
    if (fs.existsSync(bPath)) {
      const b = fs.readFileSync(bPath, 'utf8');
      assert(a === b, `Drift detected in ${target}/${f}`);
    }
  }
}
// [T1] PWA sw.js ASSETS must include every core module (prevents offline white screen)
for (const f of coreFiles) {
  assert(swText.includes(`./core/${f}`), `T1: apps/mobile-web/sw.js ASSETS missing ./core/${f}`);
}
// [T1] Syntax check all JS modules across core, minigame, mobile-web, and miniprogram
const allSourceJs = [
  ...walkJsFiles(path.join(root, 'packages/core')),
  ...walkJsFiles(path.join(root, 'apps/minigame')),
  ...walkJsFiles(path.join(root, 'apps/mobile-web')),
  ...walkJsFiles(path.join(root, 'apps/miniprogram')),
];
for (const jsFile of allSourceJs) {
  try {
    execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
  } catch (e) {
    assert(false, `T1: Syntax error in ${path.relative(root, jsFile)}: ${e.stderr?.toString()?.trim() || e.message}`);
  }
}
// [T1] Verify Mobile-Web & legacy MiniProgram ESM imports against synced core exports
const checkCoreImports = async (entryRel) => {
  const entryFull = path.join(root, entryRel);
  const src = fs.readFileSync(entryFull, 'utf8');
  for (const m of src.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']*\/core\/[^']+)'/g)) {
    const resolved = path.resolve(path.dirname(entryFull), m[2]);
    const mod = await import(pathToFileURL(resolved).href);
    const syms = m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean);
    for (const sym of syms) {
      assert(sym in mod, `T1: Missing export "${sym}" imported by ${entryRel} from ${m[2]}`);
    }
  }
};
await checkCoreImports('apps/mobile-web/src/main.js');
await checkCoreImports('apps/miniprogram/pages/index/index.js');
console.log(`[1/6] Core sync (${coreFiles.length} modules x 3 targets), SW 12/12 coverage & ${allSourceJs.length} JS syntax checks verified`);

// 2. Determinism, 36/36 v1.0.3 baseline fingerprints zero-drift (T3), sawtooth curve, Endless 1001+ & clear_all L1 fix
const BASELINE_FINGERPRINTS_V103 = {
  classic: {
    1: '687859', 10: '586126', 21: '864959', 50: '526144', 100: '601607', 328: '605804',
    500: '658337', 995: '922798', 996: '094656', 1000: '103219', 1001: '836104', 1088: '271987',
  },
  clear_all: {
    1: '562842', 10: '511261', 21: '824795', 50: '535997', 100: '495696', 328: '406776',
    500: '721839', 995: '880484', 996: '143689', 1000: '776406', 1001: '193362', 1088: '138110',
  },
  twist: {
    1: '429571', 10: '552116', 21: '325894', 50: '060779', 100: '178690', 328: '854912',
    500: '455778', 995: '858460', 996: '624826', 1000: '299946', 1001: '091805', 1088: '794675',
  },
};
const milestones = [1, 10, 21, 50, 100, 328, 500, 995, 996, 1000, 1001, 1088];
for (const mode of ['classic', 'clear_all', 'twist']) {
  for (const n of milestones) {
    const lvl = buildLevel(mode, n - 1);
    const rep = verifyPuzzle(lvl.arrows, lvl.width, lvl.height);
    assert(rep.allClearable && rep.blueClearable, `T3: Milestone ${mode} L${n} not solvable`);
    assert(
      lvl.fingerprint === BASELINE_FINGERPRINTS_V103[mode][n],
      `T3: Fingerprint drift on ${mode} L${n} (expected ${BASELINE_FINGERPRINTS_V103[mode][n]}, got ${lvl.fingerprint})`
    );
  }
}
for (const n of milestones) {
  const lvl = buildLevel('classic', n - 1);
  const rep = verifyPuzzle(lvl.arrows, lvl.width, lvl.height);
  assert(rep.allClearable && rep.blueClearable, `Milestone L${n} not solvable`);
  assert(/^\d{6}$/.test(lvl.fingerprint), `Milestone L${n} invalid fingerprint ${lvl.fingerprint}`);
  if (!lvl.spec.handcrafted) {
    const sp = lvl.spec;
    const raw2 = generateShapePuzzle(getScaledShape(sp.shapeId, sp.scale), {
      seed: sp.seed,
      hasBlue: true,
      minBlueMoves: sp.minBlueMoves,
      maxBlueMoves: sp.maxBlueMoves ?? null,
      targetMaxLen: sp.targetMaxLen,
      spiralRate: sp.spiralRate,
      trapLayers: sp.trapLayers,
      bombSlack: sp.bombSlack,
      twistConfig: sp.twistConfig,
      variant: sp.variant,
      attempts: sp.maxBlueMoves != null && sp.maxBlueMoves <= 13 ? 12 : 8,
    });
    assert(raw2.fingerprint === lvl.fingerprint, `Non-deterministic fingerprint on L${n}`);
    assert(
      JSON.stringify(raw2.arrows.map((a) => a.cells)) === JSON.stringify(lvl.arrows.map((a) => a.cells)),
      `Non-deterministic cells on L${n}`
    );
  }
}
assert(getLevelSpec('classic', 994).difficulty > getLevelSpec('classic', 995).difficulty, 'Sawtooth rest dip check (L995 > L996)');
assert(getLevelSpec('classic', 999).difficulty === 10.0, 'L1000 boss difficulty should reach 10.0');
assert(getLevelSpec('classic', 1000).difficulty >= 9.5, `Endless L1001 should stay mythic (>=9.5), got ${getLevelSpec('classic', 1000).difficulty}`);

const clearL1 = buildLevel('clear_all', 0);
assert(!clearL1.arrows.some((a) => a.kind === 'blue'), 'clear_all L1 must NOT contain a blue hero arrow');
assert(verifyPuzzle(clearL1.arrows, clearL1.width, clearL1.height).allClearable, 'clear_all L1 not solvable');
console.log('[2/6] Determinism, 36/36 v1.0.3 baseline fingerprints (0 drift), Endless curve & clear_all L1 verified');

// 3. All 22 shapes + 6 modes + custom sandbox solvability
assert(ALL_SHAPE_IDS.length === 22, `Expected 22 shapes, got ${ALL_SHAPE_IDS.length}`);
for (const sid of ALL_SHAPE_IDS) {
  const sh = SHAPES[sid];
  assert(Boolean(sh && Array.isArray(sh.mask) && sh.mask.length >= 10), `Invalid shape ${sid}`);
  const w = sh.mask[0].length;
  assert(sh.mask.every((row) => row.length === w), `Inconsistent mask row width in shape ${sid}`);
  const custom = buildLevel('custom', { shapeId: sid, difficulty: 3.5, objective: 'free_blue', twistPreset: 'chime', seed: 2026 });
  const rep = verifyPuzzle(custom.arrows, custom.width, custom.height);
  assert(rep.allClearable && rep.blueClearable, `Custom shape ${sid} not solvable`);
}

for (const mode of ['classic', 'clear_all', 'twist']) {
  for (let i = 0; i < 20; i++) {
    const n = Math.min(1088, 1 + i * 55);
    const lvl = buildLevel(mode, n - 1);
    const rep = verifyPuzzle(lvl.arrows, lvl.width, lvl.height);
    assert(rep.allClearable && rep.blueClearable, `Stress fail ${mode} L${n}`);
  }
}
for (let i = 0; i < 10; i++) {
  const lvl = buildLevel('concert', i);
  const rep = verifyPuzzle(lvl.arrows, lvl.width, lvl.height);
  assert(rep.allClearable, `Concert movement ${i + 1} not solvable`);
  assert(lvl.arrows.some((a) => a.kind === 'chime'), `Concert movement ${i + 1} missing chime arrow`);
}
// Spaced Twist onboarding L1-L15: keys(L1-2) -> ice(L3-5) -> bombs(L6-8) -> twins(L9-11) -> chimes(L12-15)
assert(buildLevel('twist', 0).arrows.some((a) => a.kind === 'key'), 'Twist L1 should introduce keys');
assert(buildLevel('twist', 2).arrows.some((a) => a.kind === 'ice'), 'Twist L3 should introduce ice');
assert(buildLevel('twist', 5).arrows.some((a) => a.kind === 'bomb'), 'Twist L6 should introduce bombs');
assert(buildLevel('twist', 8).arrows.some((a) => a.kind === 'twin'), 'Twist L9 should introduce twins');
assert(buildLevel('twist', 11).arrows.some((a) => a.kind === 'chime'), 'Twist L12 should introduce chime arrow');
console.log('[3/6] 22 shapes, 7 modes (incl. Concert & Custom) + Spaced Twist mechanics verified 100% solvable');

// 4. Royalty-Free MelodyDirector test (all 12 songs + rapid-tap tier escalation + cadence + recital capture)
const director = new MelodyDirector();
assert(SONGS.length === 12, `Expected 12 zero-copyright songs, got ${SONGS.length}`);
for (const song of SONGS) {
  director.onLevelStart(1, song.id);
  director.setSongMode(song.id);
  let t = 10.0;
  let maxTierSeen = 0;
  let harmonyCount = 0;
  let sparkleCount = 0;
  for (let combo = 1; combo <= 12; combo++) {
    t += 0.28;
    const evt = director.nextEvent(t, combo, false, { pan: 0.3 });
    assert(evt.melodyHz > 100 && evt.melodyHz < 3000, `Bad Hz in ${song.id}`);
    if (evt.tier > maxTierSeen) maxTierSeen = evt.tier;
    if (evt.harmonyHz.length > 0) harmonyCount++;
    if (evt.sparkleHz) sparkleCount++;
  }
  assert(maxTierSeen === 3, `Song ${song.id} failed to reach Tier 3 (got ${maxTierSeen})`);
  assert(harmonyCount >= 3, `Song ${song.id} missing rapid-tap harmony chords`);
  assert(sparkleCount >= 3, `Song ${song.id} missing Tier 3 sparkle overtones`);
  const cadence = director.getPhraseCompletionNotes();
  assert(cadence.length >= 2 && cadence[cadence.length - 1].isFinal, `Cadence missing final tonic note in ${song.id}`);
  const rec = director.getRecitalData();
  assert(rec.notes.length === 12, `Recital recording count mismatch in ${song.id}`);
}
console.log('[4/6] All 12 royalty-free songs, Tier 3 escalation, cadence & recital recording verified');

// 5. Headless ArrowChimeEngine gameplay unit tests
{
  let savedBlob = null;
  const eng = new ArrowChimeEngine({
    storage: { load: () => savedBlob, save: (d) => { savedBlob = JSON.parse(JSON.stringify(d)); } },
  });
  eng.startLevel('classic', 0);

  // Test Undo restores arrows & moves without restoring hearts
  const initialCount = eng.getActiveArrows().length;
  const free1 = getFreeArrows(eng.getActiveArrows(), eng.state.width, eng.state.height)[0];
  assert(Boolean(free1), 'L1 should have at least 1 free arrow');
  eng.handleArrowTap(free1);
  assert(eng.state.moves === 1, 'Expected moves === 1 after launch');
  assert(eng.getActiveArrows().length === initialCount - 1, 'Expected 1 fewer active arrow');
  eng.deductHeart();
  assert(eng.state.lives === 2, 'Expected 2 lives after 1 mistake');
  const undone = eng.undo();
  assert(undone && eng.state.moves === 0 && eng.getActiveArrows().length === initialCount, 'Undo should restore arrow & move count');
  assert(eng.state.lives === 2, 'Undo must NOT restore lost hearts');

  // Test Revive restores strictly 1 heart (not 3!)
  eng.deductHeart();
  eng.deductHeart();
  assert(eng.state.lives === 0 && eng.state.status === 'gameover', 'Should enter gameover at 0 lives');
  eng.revive();
  assert(eng.state.lives === 1 && eng.state.status === 'playing', `Revive must restore strictly 1 heart (got ${eng.state.lives})`);

  // Test Deadlock-safe Reverse validation
  const deadlockBoard = [
    { id: 0, kind: 'normal', cells: [[1, 2], [2, 2], [3, 2]] }, // points right
    { id: 1, kind: 'normal', cells: [[4, 4], [4, 3], [4, 2]] }, // points up, blocks arrow 0
    { id: 2, kind: 'normal', cells: [[2, 1], [3, 1], [4, 1]] }, // points right, blocks arrow 1
    { id: 3, kind: 'normal', cells: [[1, 1], [1, 0]] },          // points up (free)
  ];
  const revOk = validateReverseMove(deadlockBoard, 0, 7, 7);
  assert(revOk.ok === true, 'Safe reverse should pass');
  // Create cycle if arrow 0 points right into arrow 1 and arrow 1 points left into arrow 0
  const cycleBoard = [
    { id: 0, kind: 'normal', cells: [[1, 2], [2, 2]] }, // points right
    { id: 1, kind: 'normal', cells: [[4, 2], [5, 2]] }, // currently points right (free); reversing makes it point left into arrow 0 -> deadlock!
  ];
  const revDeadlock = validateReverseMove(cycleBoard, 1, 8, 5);
  assert(revDeadlock.ok === false && revDeadlock.reason === 'deadlock', 'Reverse creating mutual cycle must be rejected');

  // Test Chord Burst
  eng.startLevel('concert', 0);
  eng.state.harmonyCharge = 100;
  eng.state.chordReady = true;
  const beforeBurst = eng.getActiveArrows().length;
  const burstOk = eng.triggerChordBurst();
  assert(burstOk && eng.getActiveArrows().length < beforeBurst, 'Chord burst should launch unobstructed arrows');
  assert(eng.save.achievements.includes('chord_burst'), 'Chord burst should unlock achievement');

  // Test clearedCount excludes daily & custom
  eng.save.completed['daily:daily-2026-11-29'] = { stars: 3, moves: 10, time: 10 };
  eng.save.completed['custom:custom-note-4.0-free_blue-none-2026'] = { stars: 3, moves: 10, time: 10 };
  eng.save.completed['classic:c1'] = { stars: 3, moves: 5, time: 8 };
  assert(eng.getHudSnapshot().clearedCount === 1, `clearedCount should exclude daily/custom (got ${eng.getHudSnapshot().clearedCount})`);

  // Test strict sequential progression lock (must clear level N before level N+1!)
  const engProg = new ArrowChimeEngine({
    storage: { load: () => null, save: () => {} },
  });
  engProg.startLevel('classic', 0);
  assert(engProg.getMaxUnlockedIdx('classic') === 0, 'Fresh save should only unlock classic L1');
  assert(engProg.getHudSnapshot().canGoNext === false, 'canGoNext must be false before clearing L1');
  assert(engProg.startLevel('classic', 1) === false, 'Must block entering L2 before clearing L1');
  assert(engProg.levelIdx === 0, 'Blocked startLevel must stay on L1');
  assert(engProg.startLevel('classic', 50) === false, 'Must block jumping to L51 before clearing prior levels');

  // Clear L1 -> L2 unlocks, L3 still locked!
  engProg.handleVictory('blue_freed');
  assert(engProg.getMaxUnlockedIdx('classic') === 1, 'Clearing L1 must unlock L2');
  assert(engProg.getHudSnapshot().canGoNext === true, 'canGoNext must become true after clearing L1');
  assert(engProg.startLevel('classic', 1) === true && engProg.levelIdx === 1, 'Entering unlocked L2 must succeed');
  assert(engProg.getHudSnapshot().canGoNext === false, 'At L2 before clearing it, canGoNext must be false');
  assert(engProg.startLevel('classic', 2) === false, 'Must block entering L3 before clearing L2');
  // Replaying L1 still allows moving to L2
  assert(engProg.startLevel('classic', 0) === true && engProg.getHudSnapshot().canGoNext === true, 'Replay L1 can advance to unlocked L2');
  // URL clampToUnlocked clamps locked jump cleanly to current frontier (L2, idx=1)
  assert(engProg.startLevel('classic', 99, { clampToUnlocked: true }) === true && engProg.levelIdx === 1, 'clampToUnlocked must clamp L100 to unlocked frontier L2');
  engProg._clearTimers();

  // Test mode resume persistence (within unlocked frontier)
  eng.save.unlockedLevelByMode.classic = 30;
  eng.startLevel('classic', 25);
  assert(eng.getSavedLevelIdx('classic') === 25, 'lastLevelByMode should persist level 26 (idx 25)');
  assert(ACHIEVEMENTS.length === 28, `T15: Expected 28 achievement definitions, got ${ACHIEVEMENTS.length}`);

  // Test pause freezes rush countdown & elapsed timer
  eng.startLevel('rush', 0);
  eng.setPaused(true);
  const tBefore = eng.rushTimeLeft;
  const eBefore = eng.state.elapsedSec;
  eng.step(0.05, 100.0);
  assert(eng.rushTimeLeft === tBefore && eng.state.elapsedSec === eBefore, 'Paused engine must freeze Rush countdown & elapsedSec');
  eng.setPaused(false);
  eng.step(0.05, 100.05);
  assert(eng.rushTimeLeft < tBefore && eng.state.elapsedSec > eBefore, 'Unpaused engine must advance Rush countdown & elapsedSec');

  // Test checkArrowEscape rejects busy/bouncing arrow
  const busyArrow = { id: 0, kind: 'normal', state: 'bouncing', cells: [[0, 0], [1, 0]] };
  const busyRes = checkArrowEscape(busyArrow, new Map([[0, busyArrow]]), new Int32Array(25).fill(-1), 5, 5);
  assert(busyRes.ok === false && busyRes.reason === 'busy', 'Bouncing arrow must be rejected by checkArrowEscape');

  // Test consecutive daily streak calculation
  assert(computeConsecutiveStreak(['2026-11-27', '2026-11-28', '2026-11-29'], '2026-11-29') === 3, 'Expected 3-day consecutive streak');
  assert(computeConsecutiveStreak(['2026-11-20', '2026-11-29'], '2026-11-29') === 1, 'Gapped dates should yield streak 1');
  assert(computeConsecutiveStreak(['2026-11-28'], '2026-11-29') === 1, 'Yesterday streak should persist until today ends');
  assert(computeConsecutiveStreak(['2026-11-26'], '2026-11-29') === 0, 'Stale dates should yield streak 0');

  // P0-1: Directional Strum rejects opposite-direction blind sweep!
  const engStrum = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
  engStrum.renderer.setViewport(360, 420, 1, 19, 17);
  engStrum.startLevel('classic', 0);
  const freeArrow = getFreeArrows(engStrum.getActiveArrows(), engStrum.state.width, engStrum.state.height)[0];
  const [fGx, fGy] = freeArrow.cells[Math.floor(freeArrow.cells.length / 2)];
  const [fx, fy] = engStrum.renderer.gridToScreen(fGx, fGy);
  const fdx = Math.sign(freeArrow.cells[freeArrow.cells.length - 1][0] - freeArrow.cells[freeArrow.cells.length - 2][0]);
  const fdy = Math.sign(freeArrow.cells[freeArrow.cells.length - 1][1] - freeArrow.cells[freeArrow.cells.length - 2][1]);
  engStrum.beginStrum(fx + fdx * 14, fy + fdy * 14);
  const wrongDirHit = engStrum.sweepAtLocal(fx - fdx * 14, fy - fdy * 14);
  assert(wrongDirHit === false, 'P0-1: Opposite-direction swipe must NOT launch arrow');
  engStrum.beginStrum(fx - fdx * 14, fy - fdy * 14);
  const rightDirHit = engStrum.sweepAtLocal(fx + fdx * 14, fy + fdy * 14);
  assert(rightDirHit === true, 'P0-1: Aligned directional swipe MUST launch free arrow');
  engStrum._clearTimers();

  // P0-2: Share Challenge bypasses unlock without mutating main campaign progress!
  const engShare = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
  assert(engShare.getMaxUnlockedIdx('classic') === 0, 'Fresh save starts unlocked at L1');
  const sharedOk = engShare.startLevel('classic', 49, { isShareChallenge: true, challengeMeta: { friendMoves: 12 } });
  assert(sharedOk === true && engShare.levelIdx === 49 && engShare.state.isShareChallenge === true, 'P0-2: Share link must enter L50 directly');
  engShare.handleVictory('blue_freed');
  assert(engShare.getMaxUnlockedIdx('classic') === 0, 'P0-2: Winning a Share Challenge must NOT alter main progression unlock');
  engShare._clearTimers();

  // P0-3: Beginner curve L1-L10 has no 21-move cliff!
  for (let lv = 1; lv <= 10; lv++) {
    const b = buildLevel('classic', lv - 1);
    assert(b.parMoves <= 14, `P0-3: Beginner L${lv} parMoves too high (${b.parMoves} > 14)`);
  }

  // P0-4: Small cell (<16px) first misclick grace does NOT deduct heart!
  const engGrace = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
  engGrace.startLevel('classic', 0);
  engGrace.renderer.cellSize = 13.5;
  const dummyArrow = engGrace.getActiveArrows()[0];
  engGrace.onBounceImpact(dummyArrow);
  assert(engGrace.state.lives === 3 && engGrace.state.smallCellGraceUsed === true, 'P0-4: First tiny-cell misclick must be free grace');
  engGrace.onBounceImpact(dummyArrow);
  assert(engGrace.state.lives === 2, 'P0-4: Second tiny-cell misclick must deduct heart normally');
  engGrace._clearTimers();

  // P0-7: Bonus clearing after victory must NOT double-count totalLevelsCleared or perfectThreeStars!
  const engNoDup = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
  engNoDup.startLevel('classic', 0);
  engNoDup.handleVictory('blue_freed');
  const clearsAfterBlue = engNoDup.save.stats.totalLevelsCleared;
  const starsAfterBlue = engNoDup.save.stats.perfectThreeStars;
  engNoDup.continueBonusClearing();
  engNoDup.handleVictory('all_cleared');
  assert(engNoDup.save.stats.totalLevelsCleared === clearsAfterBlue, 'P0-7: Bonus clearing must NOT double-count totalLevelsCleared');
  assert(engNoDup.save.stats.perfectThreeStars === starsAfterBlue, 'P0-7: Bonus clearing must NOT double-count perfectThreeStars');
  engNoDup._clearTimers();

  // Weekly challenge + Daily Check-in + Colorblind + Theme lock + Reset sync
  const wk = buildLevel('weekly', 0);
  assert(verifyPuzzle(wk.arrows, wk.width, wk.height).allClearable, 'Weekly challenge must be solvable');
  eng.setColorblindMode(true);
  assert(eng.save.settings.colorblindMode === true && eng.renderer.colorblindMode === true, 'Colorblind mode must sync to renderer');
  assert(eng.claimDailyCheckin().ok === true && eng.claimDailyCheckin().ok === false, 'Daily check-in must grant once per day');
  const freshThemeEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
  const cycled1 = freshThemeEng.cycleTheme();
  const cycled2 = freshThemeEng.cycleTheme();
  assert(cycled1 === 'paper' && cycled2 === 'classic', `cycleTheme must stay within unlocked themes (got ${cycled1}, ${cycled2})`);
  freshThemeEng._clearTimers();

  // Ensure CanvasRenderer never calls native ctx.roundRect (throws sequence TypeError on WeChat DevTools Electron!)
  const rendererSrc = fs.readFileSync(path.join(root, 'packages/core/canvas-renderer.js'), 'utf8');
  assert(!rendererSrc.includes('ctx.roundRect'), 'canvas-renderer.js must not call ctx.roundRect (breaks WeChat MiniGame)');

  // Test settings persistence & save export/import round-trip
  eng.setVolume(0.55);
  eng.setHapticEnabled(false);
  eng.setStrumEnabled(false);
  const exported = eng.exportSaveJson();
  const eng2 = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
  assert(eng2.importSaveJson(exported) === true, 'Save import should succeed');
  assert(eng2.save.settings.volume === 0.55 && eng2.save.settings.hapticEnabled === false && eng2.save.settings.strumEnabled === false, 'Imported settings must match exported settings');
  eng2._clearTimers();
  eng._clearTimers();

  // === P0/P1/P2/P3 Economy, Anti-Farm, Ad, Clock, Streak & Layout Regression Suite ===

  // [P0-1] Replay coin farming blocked, daily replay cap enforced, custom/share grant 0 coins
  {
    const eco = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    const startCoins = eco.save.coins;
    eco.startLevel('classic', 0);
    eco.state.moves = 5;
    eco.handleVictory('blue_freed');
    const afterFirst = eco.save.coins;
    assert(afterFirst > startCoins, 'P0-1: First clear L1 should award coins');

    // Replay L1 with same/worse moves -> 0 coins!
    eco.startLevel('classic', 0);
    eco.state.moves = 8;
    eco.handleVictory('blue_freed');
    assert(eco.save.coins === afterFirst, `P0-1: Non-record replay must grant 0 coins (got +${eco.save.coins - afterFirst})`);

    // Custom workshop -> 0 coins!
    eco.startLevel('custom', { shapeId: 'heart', difficulty: 2.0, objective: 'free_blue', twistPreset: 'none', seed: 101 });
    eco.state.moves = 5;
    eco.handleVictory('blue_freed');
    assert(eco.save.coins === afterFirst, 'P0-1: Custom workshop clear must grant 0 coins');

    // Share challenge -> 0 coins!
    eco.startLevel('classic', 49, { isShareChallenge: true, challengeMeta: { friendMoves: 10 } });
    eco.state.moves = 8;
    eco.handleVictory('blue_freed');
    assert(eco.save.coins === afterFirst, 'P0-1: Share challenge clear must grant 0 coins');

    // Repeated record improvements hit MAX_DAILY_REPLAY_COINS cap
    const beforeCapTest = eco.save.coins;
    for (let i = 0; i < 12; i++) {
      eco.startLevel('classic', 0);
      eco.state.moves = 5;
      eco.state.elapsedSec = Math.max(0.5, 50 - i * 3);
      eco.handleVictory('blue_freed');
    }
    assert(
      eco.save.coins - beforeCapTest <= MAX_DAILY_REPLAY_COINS,
      `P0-1: Replay coins must respect daily cap ${MAX_DAILY_REPLAY_COINS}, got ${eco.save.coins - beforeCapTest}`
    );
    eco._clearTimers();
  }

  // [P0-2] Workshop/Daily/Weekly stars MUST NOT inflate getTotalStars()
  {
    const starEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    starEng.save.completed['custom:c-test-1'] = { stars: 3, moves: 5, time: 5 };
    starEng.save.completed['custom:c-test-2'] = { stars: 3, moves: 5, time: 5 };
    starEng.save.completed['daily:daily-2026-11-30'] = { stars: 3, moves: 5, time: 5 };
    starEng.save.completed['weekly:weekly-2026-W49'] = { stars: 3, moves: 5, time: 5 };
    assert(starEng.getTotalStars() === 0, `P0-2: Custom/Daily/Weekly must not count toward getTotalStars() (got ${starEng.getTotalStars()})`);
    starEng.save.completed['classic:c1'] = { stars: 3, moves: 5, time: 5 };
    starEng.save.completed['twist:t1'] = { stars: 2, moves: 8, time: 10 };
    assert(starEng.getTotalStars() === 5, `P0-2: Campaign stars should total 5 (got ${starEng.getTotalStars()})`);
    starEng._clearTimers();
  }

  // [P0-3] Unconfigured MiniGameAdManager returns rewarded:false; load_failed fallback capped daily
  {
    const adUnconf = new MiniGameAdManager({ enabled: false, rewardedUnitId: '' }, { api: null });
    const resUnconf = await adUnconf.showRewardedVideo('refill_hints');
    assert(resUnconf.rewarded === false && resUnconf.reason === 'unconfigured', 'P0-3: Unconfigured ad must NOT grant free reward');

    let fbStore = null;
    const failingAdApi = {
      createRewardedVideoAd: () => ({
        onError: () => {},
        onClose: () => {},
        show: () => Promise.reject(new Error('no_fill')),
        load: () => Promise.reject(new Error('no_fill')),
      }),
    };
    const adEvents = [];
    const adFailMgr = new MiniGameAdManager(
      { enabled: true, rewardedUnitId: 'adunit-test' },
      {
        api: failingAdApi,
        storage: { load: () => fbStore, save: (v) => { fbStore = v; } },
        onEvent: (name) => adEvents.push(name),
      }
    );
    adFailMgr.init();
    for (let i = 0; i < MAX_DAILY_AD_FALLBACK; i++) {
      const r = await adFailMgr.showRewardedVideo('refill_hints');
      assert(r.rewarded === true && r.fallback === true, `P0-3: Fallback #${i + 1} should succeed within daily cap`);
    }
    const overCap = await adFailMgr.showRewardedVideo('refill_hints');
    assert(
      overCap.rewarded === false && overCap.error === 'fallback_limit',
      'P0-3: Fallback beyond daily limit MUST be rejected'
    );
    assert(adEvents.includes('ad_show') && adEvents.includes('ad_fail') && adEvents.includes('ad_fallback'), 'P2-16: Ad lifecycle events must fire');
  }

  // [P0-4] Launch query key deduplication for onShow background resume
  {
    const k1 = buildLaunchQueryKey({ query: { mode: 'classic', level: '50', fm: '12' } });
    const k2 = buildLaunchQueryKey({ query: { fm: '12', level: '50', mode: 'classic' } });
    const k3 = buildLaunchQueryKey({ query: { mode: 'classic', level: '51', fm: '12' } });
    assert(k1 && k1 === k2, 'P0-4: Identical query params must produce identical launch key');
    assert(k1 !== k3, 'P0-4: Different level query must produce different launch key');
  }

  // [P1-7] Large boards fit 100% uncropped on 375px portrait phone at initial resetCamera()
  {
    const layEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    layEng.renderer.setViewport(375, 480, 2, 19, 17);
    for (const lvIdx of [49, 299, 999]) {
      layEng.save.unlockedLevelByMode.classic = lvIdx;
      layEng.startLevel('classic', lvIdx, { suppressMechanicIntro: true });
      const r = layEng.renderer;
      const totalW = layEng.state.width * r.cellSize;
      assert(r.zoom === 1, `P1-7: L${lvIdx + 1} must start at zoom=1 without forced cropping (got ${r.zoom})`);
      assert(r.originX >= 0 && r.originX + totalW <= 375.5, `P1-7: L${lvIdx + 1} board cropped horizontally (${r.originX}..${r.originX + totalW})`);
    }
    layEng._clearTimers();
  }

  // [P1-8] Beginner L1-L5 full hearts always earn 3 stars; L6 enforces parMoves
  {
    const starGrace = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    starGrace.startLevel('classic', 0);
    starGrace.state.moves = 25;
    starGrace.state.lives = 3;
    starGrace.handleVictory('blue_freed');
    assert(starGrace.save.completed['classic:c1']?.stars === 3, 'P1-8: Classic L1 with 3 hearts & 25 moves must still earn 3 stars');

    starGrace.save.unlockedLevelByMode.classic = 5;
    starGrace.startLevel('classic', 5);
    starGrace.state.moves = Math.ceil(starGrace.state.parMoves * 3) + 2;
    starGrace.state.lives = 3;
    starGrace.handleVictory('blue_freed');
    assert(starGrace.save.completed['classic:c6']?.stars === 2, 'P1-8: Classic L6 with excessive moves should drop to 2 stars');
    starGrace._clearTimers();
  }

  // [P1-9] First-encounter mechanic intro card fires once per mechanic
  {
    const seenIntros = [];
    const mechEng = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      ui: { onMechanicIntro: (card) => seenIntros.push(card.id) },
    });
    mechEng.startLevel('twist', 0);
    assert(seenIntros.length === 1 && seenIntros[0] === 'keys', 'P1-9: First Twist L1 entry must trigger keys intro card');
    mechEng.startLevel('twist', 0);
    assert(seenIntros.length === 1, 'P1-9: Re-entering Twist L1 must NOT repeat keys intro card');
    mechEng._clearTimers();
  }

  // [P1-10] Concert mode random tap rate (~35%) must NOT earn S grade!
  {
    const conEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    conEng.startLevel('concert', 0, { suppressMechanicIntro: true });
    const n = conEng.state.arrows.length;
    conEng.state.lives = 3;
    conEng.state.perfectCount = Math.round(n * 0.18);
    conEng.state.goodCount = Math.round(n * 0.18);
    conEng.handleVictory('all_cleared');
    assert(
      !conEng.save.achievements.includes('concert_s'),
      'P1-10: Random-tap concert accuracy (~29% weighted) must NOT unlock S-rank achievement'
    );
    conEng._clearTimers();
  }

  // [P1-11] Themes (10 incl. celadon & crimson_gold) & Arrow Skins (5) with L100 chapter milestone auto-unlock
  {
    assert(THEME_ORDER.length === 10, `P1-11: Expected 10 themes, got ${THEME_ORDER.length}`);
    assert(ARROW_SKIN_CATALOG.length === 5, `P1-11: Expected 5 arrow skins, got ${ARROW_SKIN_CATALOG.length}`);
    const msEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    assert(msEng.isThemeUnlocked('amber') === false && msEng.isSkinUnlocked('gold') === false, 'P1-11: L100 milestone theme/skin locked initially');
    msEng.save.unlockedLevelByMode.classic = 100;
    assert(msEng.isThemeUnlocked('amber') === true && msEng.isSkinUnlocked('gold') === true, 'P1-11: Reaching L100 must auto-unlock amber theme & gold skin');
    msEng._clearTimers();
  }

  // [P1-12] Streak repair only allowed when day-before-yesterday was completed & weekly limit = 1
  {
    const baseMs = Date.UTC(2026, 10, 30, 4, 0, 0); // 2026-11-30 12:00 UTC+8
    const repEng = new ArrowChimeEngine({
      now: () => baseMs,
      storage: { load: () => null, save: () => {} },
    });
    repEng.save.coins = 200;
    assert(repEng.canRepairYesterdayStreak() === false, 'P1-12: Fresh player must NOT be offered yesterday streak repair');
    assert(repEng.repairDailyStreak(true).ok === false, 'P1-12: Fresh player repairDailyStreak must fail');

    // Completed day-before-yesterday (2026-11-28), missed yesterday (2026-11-29)
    repEng.save.stats.dailyCompletedDates = ['2026-11-28'];
    assert(repEng.canRepairYesterdayStreak() === true, 'P1-12: Player who played 2 days ago and missed yesterday can repair');
    const okRep = repEng.repairDailyStreak(true);
    assert(okRep.ok === true && repEng.save.stats.dailyCompletedDates.includes('2026-11-29'), 'P1-12: Repair should fill yesterday date');
    // Remove yesterday again to verify weekly cap blocks 2nd repair
    repEng.save.stats.dailyCompletedDates = ['2026-11-28'];
    assert(repEng.canRepairYesterdayStreak() === false, 'P1-12: Weekly streak repair cap (1/week) must block second repair');
    repEng._clearTimers();
  }

  // [P1-13] Clock rollback protection refuses checkin & prevents daily hint reset
  {
    let mockNow = Date.UTC(2026, 10, 30, 4, 0, 0); // 2026-11-30
    const clkEng = new ArrowChimeEngine({
      now: () => mockNow,
      storage: { load: () => null, save: () => {} },
    });
    assert(clkEng.claimDailyCheckin().ok === true, 'P1-13: Day 1 checkin succeeds');
    clkEng.save.dailyHints.remaining = 0;

    // Advance to Dec 1 -> checkin succeeds & hints refresh
    mockNow = Date.UTC(2026, 11, 1, 4, 0, 0);
    assert(clkEng.getRemainingHints() === 5, 'P1-13: Next day refreshes daily hints');
    clkEng.save.dailyHints.remaining = 0;
    assert(clkEng.claimDailyCheckin().ok === true, 'P1-13: Day 2 checkin succeeds');

    // Roll phone clock BACK to Nov 29 -> MUST refuse checkin & MUST NOT reset hints!
    mockNow = Date.UTC(2026, 10, 29, 4, 0, 0);
    assert(clkEng.isClockRolledBack() === true, 'P1-13: Clock rollback must be detected');
    assert(clkEng.claimDailyCheckin().reason === 'clock_rollback', 'P1-13: Rollback must refuse daily checkin');
    assert(clkEng.getRemainingHints() === 0, 'P1-13: Rollback must NOT reset depleted daily hints');
    clkEng._clearTimers();
  }

  // [P2-16] Accurate level_quit & ad_reward vs ad_fallback analytics
  {
    const events = [];
    const anEng = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      analyticsHandler: (name) => events.push(name),
    });
    anEng.startLevel('classic', 0);
    anEng.state.moves = 2;
    anEng.abandonCurrentLevel('return_home');
    assert(events.includes('level_quit'), 'P2-16: Abandoning active level must record level_quit');
    anEng._lastVictoryCoins = 20;
    anEng._doubleCoinsClaimed = false;
    anEng.claimDoubleVictoryCoins({ source: 'fallback' });
    assert(
      events.includes('ad_fallback') && !events.includes('ad_reward'),
      'P2-16: Fallback reward must track ad_fallback, NOT ad_reward'
    );
    anEng._clearTimers();
  }

  // === v1.0.4 T4–T15 Anti-Farm, Undo Iron Law, Share-Codec, WinStreak, DailyQuests, Tower & Fever Suite ===

  // [T4] Pitch arrow coin reward credited ONCE on first clear, NEVER mid-level or on restart
  {
    const pitchEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    pitchEng.startLevel('weekly', 0, { suppressMechanicIntro: true });
    const startCoins = pitchEng.save.coins;
    const pitches = pitchEng.state.arrows.filter((a) => a.kind === 'pitch').sort((a, b) => a.pitchOrder - b.pitchOrder);
    assert(pitches.length === 3, `T4: weekly must contain 3 pitch arrows (got ${pitches.length})`);
    for (const p of pitches) {
      const am = new Map(pitchEng.getActiveArrows().map((a) => [a.id, a]));
      pitchEng.launchArrowEscape(p, am);
    }
    assert(pitchEng.save.coins === startCoins, `T4: Pitch arrows must NOT credit save.coins mid-level (delta=${pitchEng.save.coins - startCoins})`);
    assert(pitchEng.state.pitchBonusEarned === 15, `T4: pitchBonusEarned should accumulate to 15 (got ${pitchEng.state.pitchBonusEarned})`);
    pitchEng.restartCurrentLevel('restart');
    assert(pitchEng.save.coins === startCoins, 'T4: Restarting after pitch arrows must yield 0 coins');

    const pitches2 = pitchEng.state.arrows.filter((a) => a.kind === 'pitch').sort((a, b) => a.pitchOrder - b.pitchOrder);
    for (const p of pitches2) {
      const am = new Map(pitchEng.getActiveArrows().map((a) => [a.id, a]));
      pitchEng.launchArrowEscape(p, am);
    }
    pitchEng.handleVictory('blue_freed');
    const afterWin = pitchEng.save.coins;
    assert(afterWin >= startCoins + 15 + 20, `T4: First clear must credit accumulated pitch bonus + level reward (delta=${afterWin - startCoins})`);

    pitchEng.startLevel('weekly', 0, { suppressMechanicIntro: true });
    const pitches3 = pitchEng.state.arrows.filter((a) => a.kind === 'pitch').sort((a, b) => a.pitchOrder - b.pitchOrder);
    for (const p of pitches3) {
      const am = new Map(pitchEng.getActiveArrows().map((a) => [a.id, a]));
      pitchEng.launchArrowEscape(p, am);
    }
    assert(pitchEng.state.pitchBonusEarned === 0, 'T4: Replaying completed level must not accumulate pitchBonusEarned');
    pitchEng._clearTimers();
  }

  // [T5] Undo restores perfectCount/goodCount/nextPitchOrder/recordedNotes/stats/dailyQuests (NEVER hearts or shield)
  {
    const uEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    uEng.save.unlockedLevelByMode.concert = 2;
    assert(uEng.startLevel('concert', 2, { suppressMechanicIntro: true }) === true, 'T5: Enter unlocked concert L3');
    const arrows0 = uEng.save.stats.totalArrowsCleared;
    const p1 = uEng.state.arrows.find((a) => a.kind === 'pitch' && a.pitchOrder === 1);
    assert(Boolean(p1), 'T5: Concert L3 must have pitch arrow 1');
    if (p1) {
      uEng.state.elapsedSec = 0; // beat 0 -> PERFECT
      const am = new Map(uEng.getActiveArrows().map((a) => [a.id, a]));
      uEng.launchArrowEscape(p1, am);
      assert(uEng.state.nextPitchOrder === 2 && uEng.state.perfectCount >= 1 && uEng.melody.recordedNotes.length >= 1, 'T5: Launch must advance pitch/perfect/recordedNotes');
      assert((uEng.save.dailyQuests?.progress?.arrows || 0) >= 1, 'T5: Launch must record dailyQuest arrows');
      uEng.undo();
      assert(uEng.state.nextPitchOrder === 1, 'T5: Undo must restore nextPitchOrder');
      assert(uEng.state.perfectCount === 0 && uEng.state.goodCount === 0, 'T5: Undo must restore perfectCount & goodCount');
      assert(uEng.melody.recordedNotes.length === 0, 'T5: Undo must truncate recordedNotes');
      assert(uEng.save.stats.totalArrowsCleared === arrows0, 'T5: Undo must rollback totalArrowsCleared');
      assert((uEng.save.dailyQuests?.progress?.arrows || 0) === 0, 'T5: Undo must rollback dailyQuest arrows');
    }
    uEng._clearTimers();
  }

  // [T6] L100 chapter chest excluded from double coins + setTheme/selectSong/cycleSong enforce unlock
  {
    const lockEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    assert(lockEng.setTheme('starry') === false && lockEng.save.theme === 'classic', 'T6: setTheme must reject locked theme');
    assert(lockEng.selectSong('turkish') === false && lockEng.save.songMode === 'auto', 'T6: selectSong must reject locked song');
    for (let i = 0; i < 15; i++) {
      const r = lockEng.cycleSong();
      assert(r.mode === 'auto' || lockEng.isSongUnlocked(r.mode), `T6: cycleSong must not land on locked song (${r.mode})`);
    }
    lockEng.save.unlockedLevelByMode.classic = 99;
    lockEng.startLevel('classic', 99, { suppressMechanicIntro: true });
    lockEng.state.moves = lockEng.state.parMoves;
    lockEng.handleVictory('blue_freed');
    const coinsAfterL100 = lockEng.save.coins;
    assert(lockEng._lastVictoryCoins === 30, `T6: _lastVictoryCoins on L100 must exclude 50 chest coins (got ${lockEng._lastVictoryCoins})`);
    const doubled = lockEng.claimDoubleVictoryCoins({ source: 'ad' });
    assert(doubled === 30 && lockEng.save.coins === coinsAfterL100 + 30, `T6: Double victory coins must grant base only (30), got ${doubled}`);
    lockEng._clearTimers();
  }

  // [T7] bonusClearing immune to heart loss + revive() state guard + MiniGameAdManager re-entrancy lock
  {
    const bcEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    bcEng.startLevel('classic', 0, { suppressMechanicIntro: true });
    assert(bcEng.revive({ source: 'ad' }) === false && bcEng.state.lives === 3 && bcEng.reviveUsed === false, 'T7: revive() during playing must be rejected');
    bcEng.state.lives = 1;
    bcEng.handleVictory('blue_freed');
    bcEng.continueBonusClearing();
    bcEng.deductHeart();
    assert(bcEng.state.lives === 1 && bcEng.state.status === 'playing', 'T7: bonusClearing must NOT deduct heart or enter gameover');
    bcEng._clearTimers();

    let closeHandler = null;
    let showCalls = 0;
    const mockReentryApi = {
      createRewardedVideoAd: () => ({
        onError: () => {},
        onClose: (fn) => { closeHandler = fn; },
        show: () => { showCalls++; return Promise.resolve(); },
        load: () => Promise.resolve(),
      }),
    };
    const adLockMgr = new MiniGameAdManager({ enabled: true, rewardedUnitId: 'adunit-lock' }, { api: mockReentryApi });
    adLockMgr.init();
    const pFirst = adLockMgr.showRewardedVideo('revive');
    const pSecond = adLockMgr.showRewardedVideo('revive');
    const rSecond = await pSecond;
    assert(rSecond.rewarded === false && rSecond.reason === 'busy' && showCalls === 1, 'T7: Concurrent showRewardedVideo must return busy without overwriting resolver');
    closeHandler({ isEnded: true });
    const rFirst = await pFirst;
    assert(rFirst.rewarded === true && rFirst.source === 'ad', 'T7: Original resolver must resolve cleanly on close');
  }

  // [T8] v1.0.3 save backward compatibility & malicious JSON import whitelist sanitization
  {
    const migEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    const v103Json = JSON.stringify({
      completed: { 'classic:c1': { stars: 3, moves: 5, time: 6.2 } },
      theme: 'paper',
      coins: 88,
      unlockedLevelByMode: { classic: 1, clear_all: 0, twist: 0, concert: 0 },
    });
    assert(migEng.importSaveJson(v103Json, { skipStartLevel: true }) === true, 'T8: v1.0.3 legacy save import must succeed');
    assert(
      migEng.save.coins === 88 && migEng.save.winStreak?.current === 0 && Boolean(migEng.save.tower) && Array.isArray(migEng.save.claimedMonthMilestones),
      'T8: v1.0.3 legacy save must hydrate v1.0.4 fields cleanly'
    );

    const maliciousJson = JSON.stringify({
      coins: -500,
      theme: 'hacked_theme',
      arrowSkin: 'hacked_skin',
      songMode: 'hacked_song',
      unlockedLevelByMode: { classic: 99999999 },
      completed: { 'classic:c1': { stars: 999, moves: -10, time: -5 } },
      settings: { volume: NaN, timbreOverride: 'hacked_timbre' },
      evilExtra: 'drop_me',
    });
    assert(migEng.importSaveJson(maliciousJson, { skipStartLevel: true }) === true, 'T8: Malicious JSON must sanitize cleanly');
    assert(migEng.save.coins === 0, 'T8: Negative coins must clamp to 0');
    assert(migEng.save.theme === 'classic' && !migEng.save.unlockedThemes.includes('hacked_theme'), 'T8: Invalid theme must be rejected');
    assert(migEng.save.completed['classic:c1'].stars === 3, 'T8: Inflated stars must clamp to 3');
    assert(migEng.save.unlockedLevelByMode.classic <= 9999, 'T8: unlockedLevelByMode must be capped <= 9999');
    assert(Number.isFinite(migEng.save.settings.volume) && migEng.save.settings.volume >= 0 && migEng.save.settings.volume <= 1, 'T8: NaN volume must sanitize');
    assert(migEng.save.evilExtra === undefined, 'T8: Unknown fields must be stripped by whitelist');
    migEng._clearTimers();
  }

  // [T9] share-codec.js anti-injection, past-period, custom/tower round-trips & zero-FE0F daily report
  {
    assert(SAFE_CHALLENGE_TAGS.length === 6 && SAFE_CHALLENGE_TAGS.every((t) => !/[\uFE0E\uFE0F\u200D]/.test(t)), 'T9: 6 SAFE_CHALLENGE_TAGS must have zero variation selectors');
    const evilParsed = parseShareQuery('mode=classic&level=99999999&fm=-5&fs=99&tag=<script>alert(1)</script>&help=1', { todayKey: '2026-12-01', weekKey: '2026-W49' });
    assert(evilParsed.valid && evilParsed.levelNum === 9999, 'T9: Oversized level must clamp to 9999');
    assert(evilParsed.challengeMeta?.friendMoves === null && evilParsed.challengeMeta?.tagId === null && evilParsed.challengeMeta?.tagText === '', 'T9: Negative fm & injected tag must be rejected');
    assert(evilParsed.isHelpRequest === true, 'T9: help=1 preserved when fm invalid');

    const pastDaily = parseShareQuery('mode=daily&date=2026-11-20&fm=8&fs=3', { todayKey: '2026-12-01', weekKey: '2026-W49' });
    assert(pastDaily.valid && pastDaily.isPastPeriod === true && pastDaily.isChallenge === true, 'T9: Past daily date must enter past-period challenge mode');

    const pastTower = parseShareQuery('mode=tower&week=2026-W40&floor=12&tag=2', { todayKey: '2026-12-01', weekKey: '2026-W49' });
    assert(pastTower.valid && pastTower.floor === 12 && pastTower.isPastPeriod === true && pastTower.challengeMeta.tagId === 2, 'T9: Past tower query must parse cleanly');

    const customQ = encodeShareQuery({ mode: 'custom', customSpec: { shapeId: 'lantern', difficulty: 6.5, objective: 'clear_all', twistPreset: 'all', customSeed: 7777 }, fm: 14, fs: 3, help: true, tag: 1 });
    assert(!customQ.includes('help=1') && customQ.includes('shape=lantern') && customQ.includes('seed=7777'), 'T9: Counter-challenge with fm must clear help=1 and preserve custom params');
    const customPath = buildShareEntrancePath({ mode: 'custom', customSpec: { shapeId: 'lantern', difficulty: 6.5, objective: 'clear_all', twistPreset: 'all', customSeed: 7777 } });
    assert(customPath.startsWith('?mode=custom') && customPath.includes('shape=lantern') && customPath.includes('seed=7777'), 'T9: Custom poster entrancePath must preserve all custom params');

    const dailyLbl = formatShareLevelLabel({ mode: 'daily', date: '2026-12-01' });
    const customLbl = formatShareLevelLabel({ mode: 'custom', spec: { name: '灯笼 #7777', customSeed: 7777 } });
    assert(!dailyLbl.includes('第 1 关') && !customLbl.includes('第 7777 关'), 'T9: formatShareLevelLabel must not mislabel daily/custom levels');

    const emojiReport = buildDailyEmojiReport({ date: '2026-12-01', stars: 3, moves: 9, parMoves: 9, elapsedSec: 18.4, maxCombo: 7, dailyStreak: 5, fingerprint: '123456' });
    assert(!/[\uFE0E\uFE0F\u200D]/.test(emojiReport) && emojiReport.includes('2026-12-01'), 'T9: Daily emoji report must contain zero variation selectors');
  }

  // [T10] Beginner L1 auto-enter + dual grace mutual exclusion (>=16px vs <16px) + L1-L3 charge x2
  {
    const begEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    assert(begEng.shouldAutoEnterFirstLevel() === true, 'T10: Fresh save must satisfy shouldAutoEnterFirstLevel()');
    begEng.renderer.setViewport(375, 520, 2, 19, 17); // cellSize >= 16
    begEng.startLevel('classic', 0, { suppressMechanicIntro: true });
    assert(begEng.renderer.cellSize >= 16, 'T10: Expected cellSize >= 16 on 375x520 L1');
    const dummy = begEng.getActiveArrows()[0];
    begEng.onBounceImpact(dummy);
    begEng.onBounceImpact(dummy);
    assert(begEng.state.lives === 3, 'T10: First 2 mistakes on L1 (>=16px) must be free onboarding grace');
    begEng.onBounceImpact(dummy);
    assert(begEng.state.lives === 2, 'T10: 3rd mistake on L1 must deduct heart');

    const chgEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    chgEng.startLevel('classic', 0, { suppressMechanicIntro: true });
    for (let i = 0; i < 4; i++) {
      const frees = getFreeArrows(chgEng.getActiveArrows(), chgEng.state.width, chgEng.state.height);
      const pick = frees.find((a) => a.kind !== 'blue') || frees[0];
      if (!pick || chgEng.state.status !== 'playing') break;
      chgEng.handleArrowTap(pick);
    }
    assert(chgEng.state.chordReady === true || chgEng.state.status === 'victory', 'T10: Classic L1 x2 charge must reach chordReady within 4 taps');
    assert(chgEng.state.moves >= 1, 'T10: Moves must stay >= 1');
    assert(chgEng.shouldAutoEnterFirstLevel() === false, 'T10: After clearing arrows, shouldAutoEnterFirstLevel() becomes false');
    begEng._clearTimers();
    chgEng._clearTimers();
  }

  // [T11] WinStreak anti-SL (atRisk on FIRST heart loss!) + revive preserves + campaign-only pre-charge
  {
    let streakBlob = null;
    const streakStore = { load: () => streakBlob, save: (d) => { streakBlob = JSON.parse(JSON.stringify(d)); } };
    const wsEng = new ArrowChimeEngine({ storage: streakStore });
    wsEng.startLevel('classic', 0, { suppressMechanicIntro: true });
    wsEng.handleVictory('blue_freed');
    assert(wsEng.save.winStreak.current === 1, 'T11: First clear L1 sets winStreak=1');
    wsEng.startLevel('classic', 0, { suppressMechanicIntro: true });
    wsEng.handleVictory('blue_freed');
    assert(wsEng.save.winStreak.current === 1, 'T11: Same-star replay must NOT increment winStreak');
    wsEng.startLevel('classic', 1, { suppressMechanicIntro: true });
    wsEng.handleVictory('blue_freed');
    assert(wsEng.save.winStreak.current === 2, 'T11: Clear L2 sets winStreak=2');
    wsEng.startLevel('classic', 2, { suppressMechanicIntro: true });
    assert(wsEng.state.harmonyCharge === 25, 'T11: winStreak=2 grants 25% pre-charge on campaign');
    wsEng.startLevel('daily', 0, { suppressMechanicIntro: true });
    assert(wsEng.state.harmonyCharge === 0, 'T11: Daily mode must NOT receive winStreak pre-charge');
    wsEng.startLevel('classic', 2, { suppressMechanicIntro: true });
    wsEng.deductHeart();
    assert(wsEng.save.winStreak.atRisk === true, 'T11: First heart loss must immediately persist winStreak.atRisk=true');
    const wsReloaded = new ArrowChimeEngine({ storage: streakStore });
    assert(wsReloaded.save.winStreak.current === 0 && wsReloaded.save.winStreak.atRisk === false, 'T11: Reloading while atRisk=true must reset winStreak to 0');

    wsReloaded.save.winStreak = { current: 5, best: 5, atRisk: false };
    wsReloaded.startLevel('classic', 2, { suppressMechanicIntro: true });
    wsReloaded.deductHeart();
    wsReloaded.deductHeart();
    wsReloaded.deductHeart();
    wsReloaded.revive({ source: 'ad' });
    assert(wsReloaded.save.winStreak.current === 5 && wsReloaded.save.winStreak.atRisk === false, 'T11: Revive must preserve winStreak and clear atRisk');
    wsEng._clearTimers();
    wsReloaded._clearTimers();
  }

  // [T12] Daily Quests 55 cap + excludes custom/share + clockGuard + Monthly Calendar Milestones
  {
    let qNow = Date.UTC(2026, 11, 1, 4, 0, 0);
    const qEng = new ArrowChimeEngine({ now: () => qNow, storage: { load: () => null, save: () => {} } });
    qEng.startLevel('custom', { shapeId: 'heart', difficulty: 2.0, objective: 'free_blue', twistPreset: 'none', seed: 101 });
    const cf = getFreeArrows(qEng.getActiveArrows(), qEng.state.width, qEng.state.height)[0];
    qEng.handleArrowTap(cf);
    assert((qEng.save.dailyQuests?.progress?.arrows || 0) === 0, 'T12: Custom mode must NOT increment daily quests');

    const qs = qEng.getDailyQuestStatuses();
    assert(qs.items.length === 3, 'T12: Daily quests must offer 3 deterministic items');
    for (const item of qs.items) qEng.save.dailyQuests.progress[item.metric] = item.target;
    const c0 = qEng.save.coins;
    for (const item of qs.items) {
      assert(qEng.claimDailyQuest(item.id).ok === true, `T12: Claim quest ${item.id} should succeed`);
      assert(qEng.claimDailyQuest(item.id).ok === false, `T12: Duplicate claim ${item.id} must fail`);
    }
    assert(qEng.claimDailyQuestBonus().ok === true && qEng.claimDailyQuestBonus().ok === false, 'T12: 3/3 quest bonus must claim once');
    assert(qEng.save.coins - c0 === MAX_DAILY_QUEST_COINS, `T12: Daily quests total must equal ${MAX_DAILY_QUEST_COINS}`);

    qNow = Date.UTC(2026, 10, 25, 4, 0, 0); // clock rollback
    qEng.save.stats.dailyCompletedDates = ['2026-11-01', '2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07'];
    assert(qEng.claimMonthlyMilestone(7, '2026-11').ok === false, 'T12: Clock rollback must block monthly milestone claim');
    qNow = Date.UTC(2026, 11, 2, 4, 0, 0);
    assert(qEng.claimMonthlyMilestone(7, '2026-11').ok === true && qEng.claimMonthlyMilestone(7, '2026-11').ok === false, 'T12: Monthly 7-day milestone must claim idempotently');
    qEng._clearTimers();
  }

  // [T13] Tower Mode F1-F30 solvable + 6 blessings + shield NOT restored by Undo + reroll 15x2 + 60 cap + cross-week isolation
  {
    assert(TOWER_BLESSINGS.length === 6, `T13: Expected exactly 6 locked tower blessings, got ${TOWER_BLESSINGS.length}`);
    for (let fl = 1; fl <= 30; fl++) {
      const lvl = buildLevel('tower', { weekKey: '2026-W49', floor: fl });
      const rep = verifyPuzzle(lvl.arrows, lvl.width, lvl.height);
      assert(rep.allClearable && rep.blueClearable, `T13: Tower F${fl} not solvable`);
    }
    const f1W49 = buildLevel('tower', { weekKey: '2026-W49', floor: 1 }).fingerprint;
    const f1W50 = buildLevel('tower', { weekKey: '2026-W50', floor: 1 }).fingerprint;
    assert(f1W49 !== f1W50, 'T13: Tower seed should differ across weeks');

    let tNow = Date.UTC(2026, 11, 1, 4, 0, 0);
    let shieldBroken = 0;
    const tEvents = [];
    const tEng = new ArrowChimeEngine({
      now: () => tNow,
      storage: { load: () => null, save: () => {} },
      analyticsHandler: (name) => tEvents.push(name),
      ui: { onShieldBreak: () => { shieldBroken++; } },
    });
    tEng.save.coins = 200;
    tEng.startTowerRun({ resume: false });
    assert(tEng.mode === 'tower' && tEng.state.spec.floor === 1, 'T13: Tower starts at F1');

    // aegis_shield blocks heart loss & MUST NOT be restored by undo()
    tEng.save.tower.activeRun.blessings.push('aegis_shield');
    tEng.save.tower.activeRun.shieldReady = true;
    tEng.state.towerShieldReady = true;
    const tFree = getFreeArrows(tEng.getActiveArrows(), tEng.state.width, tEng.state.height).find((a) => a.kind !== 'blue');
    if (tFree) tEng.handleArrowTap(tFree);
    tEng.deductHeart();
    assert(tEng.state.lives === 3 && tEng.state.towerShieldReady === false && shieldBroken === 1, 'T13: aegis_shield must block heart loss');
    tEng.undo();
    assert(tEng.state.towerShieldReady === false && tEng.save.tower.activeRun.shieldReady === false, 'T13: Undo MUST NOT restore consumed aegis_shield');

    // Clear F1 -> zero star pollution, blocks continueBonusClearing, reroll 15x2 max
    tEng.handleVictory('blue_freed');
    assert(tEng.getTotalStars() === 0 && Object.keys(tEng.save.completed).length === 0, 'T13: Tower must NOT write save.completed');
    assert(tEng.continueBonusClearing() === false, 'T13: Tower must block continueBonusClearing()');
    const cBeforeReroll = tEng.save.coins;
    assert(tEng.rerollTowerBlessings().ok === true && tEng.rerollTowerBlessings().ok === true && tEng.rerollTowerBlessings().ok === false, 'T13: Reroll max 2 per run');
    assert(cBeforeReroll - tEng.save.coins === TOWER_REROLL_COST * 2, 'T13: Two rerolls must deduct 30 coins');

    // eagle_eye enables 6s sightlines + +1 undo, pauses cleanly, restores original setting after 6s
    tEng.save.tower.activeRun.pendingChoices = ['eagle_eye', 'spring_thaw', 'calm_fuse'];
    tEng.state.showSightlines = false;
    const quitBeforeFloor2 = tEvents.filter((e) => e === 'level_quit').length;
    assert(tEng.chooseTowerBlessing('eagle_eye').ok === true && tEng.state.spec.floor === 2, 'T13: Choose eagle_eye advances to F2');
    assert(tEvents.filter((e) => e === 'level_quit').length === quitBeforeFloor2, 'T13: Advancing tower floor must NOT fire level_quit');
    assert(tEng.state.showSightlines === true && tEng.state.undoCharges === 3, 'T13: eagle_eye enables sightlines and +1 undo');
    tEng.setPaused(true);
    tEng.step(0.05, 1.0);
    assert(tEng.state.eagleEyeRemainingSec === 6, 'T13: eagle_eye timer must freeze while paused');
    tEng.setPaused(false);
    for (let i = 0; i < 125; i++) tEng.step(0.05, 1.05 + i * 0.05);
    assert(tEng.state.showSightlines === false && tEng.state.eagleEyeRemainingSec === 0, 'T13: eagle_eye must restore showSightlines after 6s');

    // Daily tower coin cap 60
    tEng.save.tower.dailyCoinsEarned = MAX_DAILY_TOWER_COINS;
    const cAtCap = tEng.save.coins;
    tEng.handleVictory('blue_freed');
    assert(tEng.save.coins === cAtCap, `T13: Tower must respect daily cap ${MAX_DAILY_TOWER_COINS}`);

    // Restart in tower resets to F1; cross-week run does not pollute new week bestFloor
    tEng.restartCurrentLevel('restart');
    assert(tEng.state.spec.floor === 1, 'T13: Tower restart must reset to F1');
    tEng.save.tower.activeRun.weekKey = '2026-W48';
    tEng.save.tower.activeRun.floor = 12;
    tEng.save.tower.weekKey = '2026-W49';
    tEng.save.tower.bestFloor = 0;
    tEng.startLevel('tower', { weekKey: '2026-W48', floor: 12 }, { skipAbandon: true });
    tEng.handleVictory('blue_freed');
    assert(tEng.save.tower.bestFloor === 0, 'T13: Cross-week tower run must NOT pollute new week bestFloor');
    tEng._clearTimers();
  }

  // [T14] Fever dynamic combo window (2.4/2.8/3.2s) + Concert elapsedSec pause freeze
  {
    const fvEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    fvEng.startLevel('concert', 0, { suppressMechanicIntro: true });
    fvEng.step(0.05, 100.0);
    const p1 = fvEng.state.beatPhase;
    fvEng.setPaused(true);
    fvEng.step(0.05, 105.0); // wall clock jumps +5s while paused
    fvEng.setPaused(false);
    fvEng.step(0.001, 105.001);
    assert(Math.abs(fvEng.state.beatPhase - p1) < 0.05, 'T14: Concert beatPhase must freeze on pause using elapsedSec');

    fvEng.state.musicTier = 3;
    fvEng.state.combo = 9;
    fvEng.state.lastEscapeTime = 10.0;
    fvEng.step(0.02, 13.0);
    assert(fvEng.state.combo === 9 && fvEng.state.musicTier === 3, 'T14: Tier 3 Fever combo must survive 3.0s (< 3.2s)');
    fvEng.step(0.02, 13.5);
    assert(fvEng.state.combo === 0 && fvEng.state.musicTier === 0, 'T14: Tier 3 Fever combo must expire after 3.2s');
    fvEng._clearTimers();
  }

  // [T15] 18 Achievements + differentiated par crown rules + getNextGoalTeaser()
  {
    const parEng = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    parEng.startLevel('clear_all', 0, { suppressMechanicIntro: true });
    parEng.state.maxCombo = 2;
    parEng.handleVictory('all_cleared');
    assert(!parEng.save.completed['clear_all:c1']?.par, 'T15: clear_all with combo < 6 must NOT earn par crown');
    parEng.startLevel('clear_all', 0, { suppressMechanicIntro: true });
    parEng.state.maxCombo = 7;
    parEng.handleVictory('all_cleared');
    assert(parEng.save.completed['clear_all:c1']?.par === true, 'T15: clear_all full hearts + 0 hints + combo>=6 must earn par crown');
    const teaser = parEng.getNextGoalTeaser();
    assert(Boolean(teaser && teaser.label && teaser.target > 0), 'T15: getNextGoalTeaser() must return valid teaser object');
    parEng._clearTimers();
  }
}
console.log('[5/6] Engine mechanics, v1.0.4 T4-T15 Anti-Farm, Undo Iron Law, Share-Codec, WinStreak, Quests, Tower & Fever verified');

// 6. Mobile Web DOM binding, full-directory compliance scan (T2), layouts & mock-wx smoke (T16)
const html = fs.readFileSync(path.join(root, 'apps/mobile-web/index.html'), 'utf8');
const mainJs = fs.readFileSync(path.join(root, 'apps/mobile-web/src/main.js'), 'utf8');
const allHtmlIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
const seenHtmlIds = new Set();
for (const id of allHtmlIds) {
  assert(!seenHtmlIds.has(id), `T16: Duplicate DOM id="${id}" in apps/mobile-web/index.html`);
  seenHtmlIds.add(id);
}
const domIds = [...mainJs.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
for (const id of domIds) {
  assert(seenHtmlIds.has(id), `Missing DOM element id="${id}" in mobile-web/index.html`);
}
for (const jsonRel of [
  'apps/mobile-web/manifest.webmanifest',
  'apps/mobile-app/package.json',
  'apps/mobile-app/capacitor.config.json',
  'apps/miniprogram/app.json',
  'apps/miniprogram/project.config.json',
  'apps/miniprogram/sitemap.json',
  'apps/miniprogram/pages/index/index.json',
  'apps/minigame/project.config.json',
  'apps/minigame/game.json',
]) {
  const full = path.join(root, jsonRel);
  assert(fs.existsSync(full), `Missing config ${jsonRel}`);
  JSON.parse(fs.readFileSync(full, 'utf8'));
}
for (const mpRel of [
  'apps/miniprogram/app.js',
  'apps/miniprogram/app.wxss',
  'apps/miniprogram/utils/mp-audio.js',
  'apps/miniprogram/utils/mp-ad.js',
  'apps/miniprogram/pages/index/index.wxml',
  'apps/miniprogram/pages/index/index.wxss',
  'apps/miniprogram/pages/index/index.js',
  'apps/minigame/game.js',
  'apps/minigame/ui/home.js',
  'apps/minigame/ui/play-hud.js',
  'apps/minigame/ui/modals.js',
  'apps/minigame/utils/mg-audio.js',
  'apps/minigame/utils/mg-ad.js',
  'apps/minigame/utils/mg-social.js',
  'apps/minigame/openDataContext/index.js',
  'apps/minigame/assets/share-cover.jpg',
  'apps/minigame/upload-materials/01-微信小游戏后台逐项填写清单.md',
  'apps/minigame/upload-materials/02-自审自查报告与软著填报参考.md',
  'apps/minigame/upload-materials/03-快捷复制卡片.txt',
  'apps/minigame/upload-materials/04-We分析埋点配置清单.md',
  'apps/minigame/upload-materials/listing-info.json',
  'apps/minigame/upload-materials/images/icon-1024x1024.png',
  'apps/minigame/upload-materials/images/icon-1024x1024.jpg',
  'apps/minigame/upload-materials/images/icon-512x512.png',
  'apps/minigame/upload-materials/images/icon-144x144.png',
  'apps/minigame/upload-materials/images/share-cover-5x4-1000x800.png',
  'apps/minigame/upload-materials/images/promo-banner-16x9-1280x720.jpg',
  'apps/minigame/upload-materials/images/cover-9x16-750x1334.jpg',
  'apps/minigame/upload-materials/images/screenshots/screenshot-01-home.jpg',
  'apps/minigame/upload-materials/images/screenshots/screenshot-02-classic-play.jpg',
  'apps/minigame/upload-materials/images/screenshots/screenshot-03-twist-mechanics.jpg',
  'apps/minigame/upload-materials/images/screenshots/screenshot-04-music-album.jpg',
  'apps/minigame/upload-materials/images/screenshots/screenshot-05-victory-recital.jpg',
]) {
  assert(fs.existsSync(path.join(root, mpRel)), `Missing WeChat file ${mpRel}`);
}
const mgProjCfg = JSON.parse(fs.readFileSync(path.join(root, 'apps/minigame/project.config.json'), 'utf8'));
assert(
  Array.isArray(mgProjCfg.packOptions?.ignore) &&
    mgProjCfg.packOptions.ignore.some((e) => e.type === 'folder' && e.value === 'upload-materials'),
  'apps/minigame/project.config.json must ignore upload-materials so WeChat 4MB code bundle stays small'
);

// [T2] Recursive compliance scan across ALL packages/core/**/*.js and apps/minigame/**/*.js
const strictComplianceFiles = [
  ...walkJsFiles(path.join(root, 'packages/core')),
  ...walkJsFiles(path.join(root, 'apps/minigame')),
];
for (const filePath of strictComplianceFiles) {
  const rel = path.relative(root, filePath).replace(/\\/g, '/');
  const src = fs.readFileSync(filePath, 'utf8');
  assert(!/[\uFE0E\uFE0F\u200D]/.test(src), `T2: ${rel} must contain zero U+FE0E/U+FE0F/U+200D variation selectors`);
  assert(!/\bctx\.roundRect\b/.test(src), `T2: ${rel} must not call ctx.roundRect (breaks WeChat Canvas 2D)`);
  if (rel.startsWith('apps/minigame/') && !rel.startsWith('apps/minigame/core/')) {
    assert(
      !src.includes('age_rating') && !src.includes('适龄提示'),
      `T2: ${rel} MUST NOT hand-draw custom CADPA 8+ badge`
    );
  }
}

const mgGameSrc = fs.readFileSync(path.join(root, 'apps/minigame/game.js'), 'utf8');
const mgHomeSrc = fs.readFileSync(path.join(root, 'apps/minigame/ui/home.js'), 'utf8');
const mgHudSrc = fs.readFileSync(path.join(root, 'apps/minigame/ui/play-hud.js'), 'utf8');
const mgModalsSrc = fs.readFileSync(path.join(root, 'apps/minigame/ui/modals.js'), 'utf8');
assert(
  mgHomeSrc.includes('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。') &&
    mgHomeSrc.includes('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。') &&
    mgHudSrc.includes('HEALTH_NOTICE_LINE1') &&
    mgHudSrc.includes('HEALTH_NOTICE_LINE2'),
  'T2: MiniGame home.js and play-hud.js (L1 cold-launch) must both render full official 32-char health notice'
);
assert(
  mgGameSrc.includes('drawVectorHeart') &&
    mgGameSrc.includes('_initOpenDataContext') &&
    mgGameSrc.includes('_openFriendRank') &&
    mgGameSrc.includes('scope.WxFriendInteraction') &&
    mgGameSrc.includes('_lastHandledLaunchKey') &&
    mgGameSrc.includes('onTouchCancel') &&
    mgGameSrc.includes('onWindowResize') &&
    mgGameSrc.includes('fitCanvasText'),
  'T16: apps/minigame/game.js must handle openDataContext, scope.WxFriendInteraction, onShow dedup, onTouchCancel, onWindowResize, and fitCanvasText'
);
assert(
  mgModalsSrc.includes("selectSong('auto')"),
  'T6: apps/minigame/ui/modals.js album modal must support switching back to auto song mode'
);

// [T2] Strict comment/string-stripped ES5 check on apps/minigame/openDataContext/index.js
const odcSrc = fs.readFileSync(path.join(root, 'apps/minigame/openDataContext/index.js'), 'utf8');
const odcStripped = odcSrc
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\/\/.*$/gm, '')
  .replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, '""');
for (const [label, re] of [
  ['const', /\bconst\b/],
  ['let', /\blet\b/],
  ['arrow', /=>/],
  ['optchain', /\?\./],
  ['nullish', /\?\?/],
  ['template', /`/],
  ['class', /\bclass\b/],
]) {
  assert(!re.test(odcStripped), `T2: openDataContext/index.js must be pure ES5 (found ${label})`);
}
const mgGameJson = JSON.parse(fs.readFileSync(path.join(root, 'apps/minigame/game.json'), 'utf8'));
assert(
  mgGameJson.__usePrivacyCheck__ === true,
  'T17: apps/minigame/game.json must enable "__usePrivacyCheck__": true for WeChat privacy auth compliance'
);
assert(
  odcSrc.includes('arrowchime_daily') &&
    odcSrc.includes('arrowchime_tower') &&
    odcSrc.includes('scroll_friend_rank') &&
    odcSrc.includes('isSelf'),
  'T2/T17: apps/minigame/openDataContext/index.js must support 3 tabs (campaign/daily/tower), full scrolling & isSelf highlight'
);

const mgSocialSrc = fs.readFileSync(path.join(root, 'apps/minigame/utils/mg-social.js'), 'utf8');
assert(
  mgSocialSrc.includes('createGameClubButton') &&
    mgSocialSrc.includes('createPageManager') &&
    mgSocialSrc.includes('RECOMMEND_OPENLINK') &&
    mgSocialSrc.includes('requestSubscribeSystemMessage') &&
    mgSocialSrc.includes('SYS_MSG_TYPE_RANK') &&
    mgSocialSrc.includes('showShareImageMenu'),
  'apps/minigame/utils/mg-social.js must integrate all 4 official WeChat social capabilities'
);
const shareCardSrc = fs.readFileSync(path.join(root, 'packages/core/share-card.js'), 'utf8');
assert(shareCardSrc.includes('export function drawSharePoster'), 'packages/core/share-card.js must export drawSharePoster');

// [T16] Multi-viewport MiniGame home layout zero-overlap + always-visible health notice + mock-wx L1 smoke
for (const [W, H, mb, sb] of [
  [320, 568, 58, 0],
  [360, 640, 64, 0],
  [375, 560, 62, 0],
  [375, 667, 64, 0],
  [390, 844, 88, 34],
]) {
  const L = computeHomeLayout(W, H, mb, sb);
  assert(L.footY + L.noticeH <= H + 0.5, `T16: Health notice overflows ${W}x${H}`);
  assert(L.heroY + L.heroH <= L.playY && L.playY + L.playH <= L.gridY, `T16: Upper home sections overlap at ${W}x${H}`);
  assert(L.gridY + L.cardH * 2 + L.cardGap <= L.modeStripY && L.modeStripY + L.modeStripH <= L.utilY, `T16: Middle home sections overlap at ${W}x${H}`);
  assert(L.utilY + L.utilH <= L.barY && L.barY + L.socialH <= L.footY, `T16: Social bar overlaps health notice at ${W}x${H}`);
}
{
  const drawn = [];
  const makeMockCtx = () => {
    const grad = { addColorStop() {} };
    return {
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
      bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {},
      fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(t) { return { width: String(t || '').length * 8 }; },
      fillText(t) { drawn.push(String(t)); },
      strokeText() {},
    };
  };
  let touchCancelHooked = false;
  const mockWx = {
    getWindowInfo: () => ({ windowWidth: 375, windowHeight: 560, pixelRatio: 2, safeArea: { top: 24, bottom: 560 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 26, height: 32, bottom: 58, left: 281 }),
    createCanvas: () => ({ width: 750, height: 1120, getContext: makeMockCtx, toTempFilePathSync: () => '/tmp/m.jpg' }),
    getStorageSync: () => null,
    setStorageSync: () => {},
    getLaunchOptionsSync: () => ({}),
    onShow: () => {},
    onHide: () => {},
    onTouchStart: () => {},
    onTouchMove: () => {},
    onTouchEnd: () => {},
    onTouchCancel: () => { touchCancelHooked = true; },
    onWindowResize: () => {},
    onAudioInterruptionEnd: () => {},
    showShareMenu: () => {},
    onShareAppMessage: () => {},
    onShareTimeline: () => {},
    vibrateShort: () => {},
    getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
  };
  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  const mgApp = new ArrowChimeMiniGame(mockWx);
  mgApp._render();
  globalThis.requestAnimationFrame = prevRaf;
  mgApp.engine._clearTimers();
  assert(mgApp.screen === 'play' && mgApp.engine.levelIdx === 0 && touchCancelHooked, 'T16: Fresh MiniGame cold launch must enter L1 and hook onTouchCancel');
  assert(
    drawn.some((t) => t.includes('抵制不良游戏，拒绝盗版游戏')) && drawn.some((t) => t.includes('适度游戏益脑，沉迷游戏伤身')),
    'T16: Fresh MiniGame L1 on 375x560 must draw full 32-char health notice'
  );
  mgApp.stop();
}

// [T17] WeChat Friend Auth State Machine (privacy_undeclared / need_scope / scope_denied) + Complete 3-KV Sync + Scrollable 15-Friend OpenDataContext
{
  const makeSilentCtx = () => {
    const grad = { addColorStop() {} };
    const texts = [];
    return {
      texts,
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
      bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
      fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(t) { return { width: String(t || '').length * 8 }; },
      fillText(t) { texts.push(String(t)); },
      strokeText() {},
    };
  };

  let privacyMode = 'undeclared'; // 'undeclared' | 'ok'
  let scopeState = undefined; // undefined | false | true
  let openSettingCalls = 0;
  let authorizeCalls = 0;
  let showModalCalls = 0;
  let uploadedKvList = [];
  const odcMessages = [];

  const authMockWx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
    createCanvas: () => ({ width: 780, height: 1688, getContext: makeSilentCtx, toTempFilePathSync: () => '/tmp/m.jpg' }),
    getStorageSync: () => null,
    setStorageSync: () => {},
    getLaunchOptionsSync: () => ({}),
    onShow: () => {},
    onHide: () => {},
    onTouchStart: () => {},
    onTouchMove: () => {},
    onTouchEnd: () => {},
    onTouchCancel: () => {},
    onWindowResize: () => {},
    onAudioInterruptionEnd: () => {},
    showShareMenu: () => {},
    onShareAppMessage: () => {},
    onShareTimeline: () => {},
    vibrateShort: () => {},
    getOpenDataContext: () => ({
      canvas: { width: 600, height: 460 },
      postMessage: (m) => odcMessages.push(m),
    }),
    getPrivacySetting: ({ success }) => success && success({ needAuthorization: privacyMode !== 'ok', privacyContractName: '《箭弦清音隐私保护指引》' }),
    requirePrivacyAuthorize: ({ success, fail }) => {
      if (privacyMode === 'undeclared') {
        fail && fail({ errMsg: 'requirePrivacyAuthorize:fail api scope is not declared in the privacy agreement (112)' });
      } else {
        success && success();
      }
    },
    getSetting: ({ success }) => {
      const authSetting = {};
      if (scopeState !== undefined) authSetting['scope.WxFriendInteraction'] = scopeState;
      success && success({ authSetting });
    },
    authorize: ({ scope, success, fail }) => {
      authorizeCalls++;
      if (scope === 'scope.WxFriendInteraction' && privacyMode === 'ok') {
        scopeState = true;
        success && success();
      } else {
        fail && fail({ errMsg: 'authorize:fail auth deny' });
      }
    },
    openSetting: ({ success }) => {
      openSettingCalls++;
      scopeState = true;
      success && success({ authSetting: { 'scope.WxFriendInteraction': true } });
    },
    showModal: ({ success }) => {
      showModalCalls++;
      success && success({ confirm: false, cancel: true });
    },
    openPrivacyContract: () => {},
    setUserCloudStorage: ({ KVDataList, success }) => {
      uploadedKvList = KVDataList || [];
      success && success();
    },
  };

  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  const authApp = new ArrowChimeMiniGame(authMockWx);
  const todayK = getTodayKey();
  const weekK = getWeekKey();
  authApp.engine.save.completed['classic:L001'] = { stars: 3, moves: 5, time: 9.2, par: true };
  authApp.engine.save.completed[`daily:daily-${todayK}`] = { stars: 3, moves: 16, time: 28.5, par: true };
  authApp.engine.save.tower = { weekKey: weekK, bestFloor: 7, bestScore: 2450, dailyDate: todayK, dailyCoinsEarned: 0, activeRun: null };

  // Case 1: MP privacy undeclared -> must NOT blindly open empty wx.openSetting()
  authApp._openFriendRank('campaign');
  assert(authApp._rankAuth.status === 'privacy_undeclared', 'T17: Undeclared privacy must classify as privacy_undeclared');
  authApp._onRankAuthTap();
  assert(openSettingCalls === 0 && showModalCalls === 1, 'T17: Tapping auth when privacy_undeclared must show guidance modal instead of empty wx.openSetting()');

  // Case 2: Privacy agreed, scope === undefined -> must call wx.authorize (NOT openSetting), then upload ALL 3 KV keys
  privacyMode = 'ok';
  scopeState = undefined;
  authApp._openFriendRank('daily');
  assert(authorizeCalls === 1 && openSettingCalls === 0, 'T17: Undetermined scope must call wx.authorize, not wx.openSetting');
  assert(authApp._rankAuth.status === 'granted', 'T17: Auth state must flip to granted after wx.authorize success');
  const uploadedKeys = uploadedKvList.map((k) => k.key);
  assert(
    uploadedKeys.includes('arrowchime_score') &&
      uploadedKeys.includes('arrowchime_daily') &&
      uploadedKeys.includes('arrowchime_tower'),
    `T17: Must upload all 3 cloud record keys (got ${uploadedKeys.join(',')})`
  );

  // Case 3: scope === false (genuinely denied previously) -> tapping auth opens wx.openSetting and flips granted on return
  scopeState = false;
  authApp._openFriendRank('tower');
  assert(authApp._rankAuth.status === 'scope_denied', 'T17: Denied scope must classify as scope_denied');
  authApp._onRankAuthTap();
  assert(openSettingCalls === 1 && authApp._rankAuth.status === 'granted', 'T17: Tapping auth when scope_denied must openSetting and restore granted');
  authApp.stop();
  globalThis.requestAnimationFrame = prevRaf;

  // Case 4: OpenDataContext pure-ES5 runtime test — 15 friends (no top-10 truncation), scroll, 3 tabs, retry selfProfile after pre-auth failure!
  const vm = await import('vm');
  const odcCtx = makeSilentCtx();
  let odcMsgHandler = null;
  let userInfoAttempt = 0;
  const mockFriends = Array.from({ length: 15 }, (_, idx) => ({
    openid: `oid_${idx + 1}`,
    nickname: idx === 12 ? '我自己测试号' : `棋友${idx + 1}`,
    avatarUrl: '',
    KVDataList: [
      {
        key: 'arrowchime_score',
        value: JSON.stringify({ cleared: 100 - idx * 4, stars: 250 - idx * 8, parCrowns: 15 - idx, towerFloor: 15 - idx, towerWeek: weekK }),
      },
      {
        key: 'arrowchime_daily',
        value: JSON.stringify({ date: todayK, moves: 12 + idx, time: 20 + idx, stars: 3 }),
      },
      {
        key: 'arrowchime_tower',
        value: JSON.stringify({ week: weekK, floor: 16 - idx, score: 3000 - idx * 100, build: '疾风流' }),
      },
    ],
  }));
  const odcSandbox = {
    Math, Date, JSON, Number, String, Boolean, Array, Object, Error, parseInt, parseFloat, isNaN,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    wx: {
      getSharedCanvas: () => ({ width: 600, height: 460, getContext: () => odcCtx }),
      onMessage: (cb) => { odcMsgHandler = cb; },
      getUserInfo: ({ success, fail }) => {
        userInfoAttempt++;
        if (userInfoAttempt === 1) {
          fail && fail({ errMsg: 'getUserInfo:fail auth deny' });
        } else {
          success && success({ data: [{ openId: 'oid_13', nickName: '我自己测试号', avatarUrl: '' }] });
        }
      },
      getFriendCloudStorage: ({ keyList, success }) => {
        assert(
          keyList.includes('arrowchime_score') && keyList.includes('arrowchime_daily') && keyList.includes('arrowchime_tower'),
          'T17: ODC must fetch all 3 cloud keys in one request'
        );
        success && success({ data: mockFriends });
      },
    },
  };
  vm.runInNewContext(odcSrc, odcSandbox);
  assert(typeof odcMsgHandler === 'function', 'T17: ODC must register wx.onMessage');
  // First fetch where getUserInfo fails (pre-auth), then second fetch where getUserInfo succeeds (post-auth)
  odcMsgHandler({ type: 'show_friend_rank', tab: 'campaign', todayKey: todayK, weekKey: weekK, authState: 'granted', forceRefreshSelf: false, forceFetch: true, self: { cleared: 52, stars: 154, parCrowns: 3 } });
  odcCtx.texts.length = 0;
  odcMsgHandler({ type: 'show_friend_rank', tab: 'campaign', todayKey: todayK, weekKey: weekK, authState: 'granted', forceRefreshSelf: true, forceFetch: true, self: { cleared: 52, stars: 154, parCrowns: 3 } });
  assert(userInfoAttempt >= 2, 'T17: ODC must NOT permanently lock selfProfile.fetched=true after initial getUserInfo failure');
  assert(odcCtx.texts.some((t) => t.includes('共 15 位微信好友')), `T17: ODC must show all 15 friends without top-10 truncation (got: ${odcCtx.texts.slice(-4).join(' | ')})`);
  assert(odcCtx.texts.some((t) => t.includes('第13名')), 'T17: ODC footer must show real self rank #13 beyond first page');
  // Scroll down to view friend #15
  odcCtx.texts.length = 0;
  odcMsgHandler({ type: 'scroll_friend_rank', dy: 700 });
  assert(odcCtx.texts.some((t) => t.includes('棋友15')), 'T17: Scrolling ODC must reveal friend #15');
  // Switch to tower tab seamlessly
  odcCtx.texts.length = 0;
  odcMsgHandler({ type: 'show_friend_rank', tab: 'tower', todayKey: todayK, weekKey: weekK, authState: 'granted', forceFetch: false, self: { towerWeek: weekK, towerFloor: 4, towerScore: 1800 } });
  assert(odcCtx.texts.some((t) => t.includes('第 16 层')), 'T17: ODC tower tab must render weekly tower records');

  // [T18d] Dark theme rendering inside OpenDataContext (Blueprint / Starry)
  let lastBgFill = '';
  const origFillRect = odcCtx.fillRect;
  odcCtx.fillRect = function (x, y, w, h) {
    if (x === 0 && y === 0 && w >= 600 && h >= 460) lastBgFill = this.fillStyle;
    return origFillRect.call(this, x, y, w, h);
  };
  odcMsgHandler({ type: 'show_friend_rank', tab: 'campaign', todayKey: todayK, weekKey: weekK, authState: 'granted', themeDark: true, themeStarry: true, forceFetch: false });
  assert(lastBgFill === '#1A1636', `T18: ODC dark starry mode must fill #1A1636 instead of white (got ${lastBgFill})`);
}

// [T18a/T18b] Tower dead-run resume anti-exploit & pendingChoices resume initialBoard completeness
{
  let resumedTowerPayload = null;
  let storedSave = null;
  const engT18 = new ArrowChimeEngine({
    storage: { load: () => storedSave, save: (s) => { storedSave = JSON.parse(JSON.stringify(s)); } },
    ui: {
      onTowerBlessingChoice: (p) => { resumedTowerPayload = p; },
    },
  });
  engT18.startTowerRun({ resume: false });
  engT18.save.tower.activeRun.floor = 5;
  engT18.save.tower.activeRun.lives = 1;
  engT18.state.lives = 1;
  engT18.state.towerFloor = 5;
  // Die on F5 -> live gameover still permits revive, but getTowerState() hides dead run from Home
  engT18.deductHeart();
  assert(engT18.state.status === 'gameover', 'T18: Tower death must enter gameover');
  assert(engT18.getTowerState().activeRun === null, 'T18: getTowerState() must not expose failed 0-heart activeRun');
  // Revive works while on live gameover
  assert(engT18.revive({ source: 'coins' }) === true && engT18.state.lives === 1 && !engT18.save.tower.activeRun.failed, 'T18: Live gameover revive must restore Tower activeRun');
  // Die again and leave to Home -> activeRun must be purged and resume must start fresh at F1 with 3 hearts
  engT18.deductHeart();
  engT18.abandonCurrentLevel('return_home');
  assert(engT18.save.tower.activeRun === null, 'T18: Leaving dead Tower gameover must clear activeRun');
  engT18.startTowerRun({ resume: true });
  assert(engT18.state.towerFloor === 1 && engT18.state.lives === 3, `T18: Re-entering Tower after death must start fresh F1 with 3 hearts (got F${engT18.state.towerFloor} L${engT18.state.lives})`);

  // Pending blessing resume must include initialBoard, spec, fingerprint, songName for share poster
  engT18.save.tower.activeRun.floor = 3;
  engT18.save.tower.activeRun.pendingChoices = ['strum_wind', 'aegis_shield', 'eagle_eye'];
  engT18.persistSave();
  resumedTowerPayload = null;
  engT18.startTowerRun({ resume: true });
  assert(
    resumedTowerPayload &&
      resumedTowerPayload.initialBoard &&
      Array.isArray(resumedTowerPayload.initialBoard.arrows) &&
      resumedTowerPayload.initialBoard.arrows.length > 0 &&
      resumedTowerPayload.spec &&
      resumedTowerPayload.fingerprint &&
      resumedTowerPayload.songName,
    'T18: Resumed Tower pendingChoices modal must include complete initialBoard, spec, fingerprint, and songName'
  );
  engT18._clearTimers();
}

// [T18c] MiniGame Victory/GameOver quick Home button + Clipboard fail modal fallback
{
  let clipModalContent = '';
  const drawnT18 = [];
  const makeCtxT18 = () => {
    const grad = { addColorStop() {} };
    return {
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
      bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
      fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(t) { return { width: String(t || '').length * 8 }; },
      fillText(t) { drawnT18.push(String(t)); },
      strokeText() {},
    };
  };
  const mockWx18 = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
    createCanvas: () => ({ width: 780, height: 1688, getContext: makeCtxT18, toTempFilePathSync: () => '/tmp/m.jpg' }),
    getStorageSync: () => null,
    setStorageSync: () => {},
    getLaunchOptionsSync: () => ({}),
    onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
    onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
    showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
    getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
    setClipboardData: ({ fail }) => fail && fail({ errMsg: 'setClipboardData:fail denied' }),
    showModal: ({ content }) => { clipModalContent = String(content || ''); },
  };
  const prevRaf = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  const app18 = new ArrowChimeMiniGame(mockWx18);
  app18.screen = 'play';
  app18.modal = { type: 'victory', data: { stars: 3, moves: 6, parMoves: 6, mode: 'daily', spec: app18.engine.state.spec } };
  drawnT18.length = 0;
  app18._render();
  assert(drawnT18.includes('🏠'), 'T18: Victory modal must render quick Home button');
  app18.modal = { type: 'gameover', data: { cause: 'hearts', mode: 'classic', canRevive: true } };
  drawnT18.length = 0;
  app18._render();
  assert(drawnT18.includes('🏠'), 'T18: GameOver modal must render quick Home button');
  app18._copyDailyReport({ mode: 'daily', stars: 3, moves: 12, parMoves: 12, elapsedSec: 18.5, spec: { id: `daily-${getTodayKey()}` } });
  assert(clipModalContent.includes('箭弦清音 · 每日同题'), 'T18: _copyDailyReport must show modal fallback with full report when clipboard fails');
  app18.stop();
  globalThis.requestAnimationFrame = prevRaf;
}

// [T19] v1.0.7 Audit Fixes: Smart Share Tag, Zero 📆, getUpdateManager, Group Rank + Monthly Title, Fail-Streak Assist, Early Song Unlock (9★), Tomorrow Preview
{
  // [T19a] pickDefaultChallengeTagId matches real score (never boasts optimal on 23/5!)
  assert(pickDefaultChallengeTagId({ moves: 5, parMoves: 5, stars: 3 }) === 0, 'T19a: Par moves must pick tag 0 (optimal)');
  assert(pickDefaultChallengeTagId({ moves: 23, parMoves: 5, stars: 3 }) === 4, 'T19a: 23 moves vs par 5 must pick tag 4 (stumped), NOT tag 0');
  assert(pickDefaultChallengeTagId({ moves: 7, parMoves: 5, stars: 3 }) === 5, 'T19a: Full-heart 3-star within 1.8x par must pick tag 5');
  assert(pickDefaultChallengeTagId({ isHelpRequest: true }) === 4, 'T19a: Help request must pick tag 4');
  assert(pickDefaultChallengeTagId({}) === 1, 'T19a: Non-victory/home share must pick neutral tag 1, NOT tag 0');

  // [T19b] Zero fixed Jul-17 📆 emoji anywhere in app/core source files
  for (const jsFile of allSourceJs) {
    const src = fs.readFileSync(jsFile, 'utf8');
    assert(!src.includes('📆'), `T19b: Fixed Jul-17 calendar emoji 📆 found in ${path.relative(root, jsFile)}`);
  }
  assert(!html.includes('📆'), 'T19b: Fixed Jul-17 calendar emoji 📆 found in apps/mobile-web/index.html');

  // [T19c] WeChat MiniGame & MiniProgram getUpdateManager integration
  const mpAppSrc = fs.readFileSync(path.join(root, 'apps/miniprogram/app.js'), 'utf8');
  assert(mpAppSrc.includes('getUpdateManager') && mpAppSrc.includes('applyUpdate'), 'T19c: miniprogram/app.js must wire getUpdateManager');
  let updateReadyCb = null;
  let applyUpdateCalled = 0;
  const updMockWx = {
    getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
    getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
    createCanvas: () => ({ width: 780, height: 1688, getContext: () => ({ save(){}, restore(){}, translate(){}, rotate(){}, scale(){}, setTransform(){}, beginPath(){}, closePath(){}, moveTo(){}, lineTo(){}, arc(){}, arcTo(){}, bezierCurveTo(){}, quadraticCurveTo(){}, fill(){}, stroke(){}, clip(){}, rect(){}, fillRect(){}, clearRect(){}, strokeRect(){}, drawImage(){}, setLineDash(){}, createLinearGradient(){ return { addColorStop(){} }; }, createRadialGradient(){ return { addColorStop(){} }; }, measureText(t){ return { width: String(t||'').length*8 }; }, fillText(){}, strokeText(){} }), toTempFilePathSync: () => '/tmp/u.jpg' }),
    getStorageSync: () => null,
    setStorageSync: () => {},
    getLaunchOptionsSync: () => ({ shareTicket: 'st_group_test' }),
    onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
    onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
    showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
    getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
    getUpdateManager: () => ({
      onCheckForUpdate: () => {},
      onUpdateReady: (cb) => { updateReadyCb = cb; },
      onUpdateFailed: () => {},
      applyUpdate: () => { applyUpdateCalled++; },
    }),
    showModal: ({ success }) => success && success({ confirm: true }),
  };
  const prevRaf19 = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  const updApp = new ArrowChimeMiniGame(updMockWx);
  assert(typeof updateReadyCb === 'function', 'T19c: MiniGame must register getUpdateManager().onUpdateReady');
  updateReadyCb();
  assert(applyUpdateCalled === 1, 'T19c: Confirming update modal must call updateManager.applyUpdate()');
  assert(updApp._activeShareTicket === 'st_group_test', 'T19d: MiniGame must capture shareTicket from launch options');
  // Verify 23-move victory does NOT emit optimal tag 0!
  const nonParPayload = updApp._buildDynamicSharePayload({
    mode: 'classic',
    spec: updApp.engine.state.spec,
    stars: 3,
    moves: 23,
    parMoves: 5,
    elapsedSec: 45,
    maxCombo: 3,
  });
  assert(nonParPayload.query.includes('tag=4') && !nonParPayload.title.includes('最优步'), `T19a: 23/5 share payload must use tag=4, got ${nonParPayload.query}`);
  updApp.stop();
  globalThis.requestAnimationFrame = prevRaf19;

  // [T19d] OpenDataContext Group Rank (getGroupCloudStorage) + Monthly Honor Title display
  const vm19 = await import('vm');
  const groupTexts = [];
  const makeOdcCtx19 = () => {
    const grad = { addColorStop() {} };
    return {
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
      bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
      fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
      createLinearGradient() { return grad; },
      createRadialGradient() { return grad; },
      measureText(t) { return { width: String(t || '').length * 8 }; },
      fillText(t) { groupTexts.push(String(t)); },
      strokeText() {},
    };
  };
  let odcMsg19 = null;
  let groupCalls = 0;
  const todayK19 = getTodayKey();
  const weekK19 = getWeekKey();
  const mockGroupMembers = [
    {
      openid: 'g_1',
      nickname: '群友甲',
      avatarUrl: '',
      KVDataList: [{ key: 'arrowchime_score', value: JSON.stringify({ cleared: 42, stars: 120, parCrowns: 8, monthTitle: '满月宗师' }) }],
    },
    {
      openid: 'g_2',
      nickname: '群友乙',
      avatarUrl: '',
      KVDataList: [{ key: 'arrowchime_score', value: JSON.stringify({ cleared: 25, stars: 70, parCrowns: 3, monthTitle: '清音雅士' }) }],
    },
    {
      openid: 'g_self',
      nickname: '测试本人',
      avatarUrl: '',
      KVDataList: [{ key: 'arrowchime_score', value: JSON.stringify({ cleared: 18, stars: 50, parCrowns: 2 }) }],
    },
  ];
  const odcSandbox19 = {
    Math, Date, JSON, Number, String, Boolean, Array, Object, Error, parseInt, parseFloat, isNaN,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    wx: {
      getSharedCanvas: () => ({ width: 600, height: 460, getContext: makeOdcCtx19 }),
      onMessage: (cb) => { odcMsg19 = cb; },
      getUserInfo: ({ success }) => success && success({ data: [{ openId: 'g_self', nickName: '测试本人', avatarUrl: '' }] }),
      getFriendCloudStorage: ({ success }) => success && success({ data: [] }),
      getGroupCloudStorage: ({ shareTicket, keyList, success }) => {
        groupCalls++;
        assert(shareTicket === 'st_group_test' && keyList.includes('arrowchime_score'), 'T19d: getGroupCloudStorage must pass shareTicket & all keys');
        success && success({ data: mockGroupMembers });
      },
    },
  };
  vm19.runInNewContext(odcSrc, odcSandbox19);
  odcMsg19({
    type: 'show_friend_rank',
    tab: 'campaign',
    scope: 'group',
    shareTicket: 'st_group_test',
    todayKey: todayK19,
    weekKey: weekK19,
    authState: 'granted',
    forceFetch: true,
    self: { cleared: 18, stars: 50, parCrowns: 2, monthTitle: '听弦知音' },
  });
  assert(groupCalls === 1, 'T19d: ODC group scope must invoke wx.getGroupCloudStorage');
  assert(groupTexts.some((t) => t.includes('本微信群 · 共 3 位群友上榜')), 'T19d: ODC must render group rank summary');
  assert(groupTexts.some((t) => t.includes('满月宗师')), 'T19d: ODC must render friend monthly honor title badge');
  assert(groupTexts.some((t) => t.includes('听弦知音')), 'T19d: ODC must render self monthly honor title badge');
  // Verify group empty state uses group-aware wording
  groupTexts.length = 0;
  odcMsg19({
    type: 'show_friend_rank',
    tab: 'daily',
    scope: 'group',
    shareTicket: 'st_group_test',
    todayKey: todayK19,
    weekKey: weekK19,
    authState: 'granted',
    self: { cleared: 18, stars: 50, parCrowns: 2, monthTitle: '听弦知音' },
  });
  assert(
    groupTexts.some((t) => t.includes('尚无群友完赛')) && groupTexts.some((t) => t.includes('叫群友一起挑战今日同题')),
    'T19d: ODC group empty daily state must render group-aware copy'
  );

  // [T19e] Fail-Streak Protection (2 consecutive fails on campaign -> free opening hint + 1st-mistake shield; daily excluded!)
  {
    const failEvts = [];
    let lastGoData = null;
    let shieldBreakHits = 0;
    const fEng = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      analyticsHandler: (name, evt) => { if (name === 'level_fail') failEvts.push(evt); },
      ui: {
        onGameOver: (d) => { lastGoData = d; },
        onShieldBreak: () => { shieldBreakHits++; },
      },
    });
    fEng.save.unlockedLevelByMode.classic = 5;
    fEng.renderer.setViewport(375, 520, 2, 19, 17);
    fEng.startLevel('classic', 2, { suppressMechanicIntro: true });
    // Fail #1
    fEng.deductHeart(); fEng.deductHeart(); fEng.deductHeart();
    assert(fEng._consecutiveFailsByKey['classic:c3'] === 1, 'T19e: First fail records consecutiveFails=1');
    assert(failEvts[0]?.consecutiveFails === 1, 'T19e: level_fail analytics must include consecutiveFails=1');
    fEng.startLevel('classic', 2, { suppressMechanicIntro: true });
    assert(fEng.state.failAssistActive === false, 'T19e: Fail #1 must NOT activate fail assist yet');
    // Fail #2
    fEng.deductHeart(); fEng.deductHeart(); fEng.deductHeart();
    assert(fEng._consecutiveFailsByKey['classic:c3'] === 2, 'T19e: Second consecutive fail records consecutiveFails=2');
    assert(failEvts[1]?.consecutiveFails === 2, 'T19e: level_fail analytics must include consecutiveFails=2');
    const hintsBefore = fEng.getRemainingHints();
    fEng.startLevel('classic', 2, { suppressMechanicIntro: true });
    assert(fEng.state.failAssistActive === true && fEng.state.hintArrowId != null, 'T19e: Retry after 2 fails must activate fail assist & highlight free opening hint');
    assert(fEng.getRemainingHints() === hintsBefore, 'T19e: Fail assist free opening hint must NOT consume dailyHints');
    assert(fEng.state.failAssistShieldLeft === 1 && fEng.getHudSnapshot().failAssistShieldLeft === 1, 'T19e: Fail assist must grant 1 mistake shield & expose in HUD snapshot');
    const dummyFailArrow = fEng.getActiveArrows()[0];
    fEng.onBounceImpact(dummyFailArrow);
    assert(fEng.state.lives === 3 && fEng.state.failAssistShieldLeft === 0 && shieldBreakHits === 1, 'T19e: First mistake under fail assist must be shielded without losing heart and fire onShieldBreak');
    // Daily mode must NEVER receive fail assist
    fEng.startLevel('daily', 0, { suppressMechanicIntro: true });
    fEng.deductHeart(); fEng.deductHeart(); fEng.deductHeart();
    fEng.startLevel('daily', 0, { suppressMechanicIntro: true });
    fEng.deductHeart(); fEng.deductHeart(); fEng.deductHeart();
    fEng.startLevel('daily', 0, { suppressMechanicIntro: true });
    assert(fEng.state.failAssistActive === false, 'T19e: Competitive daily mode must NEVER activate fail assist');
    fEng._clearTimers();
  }

  // [T19f] First new song (elise) unlocks at 9 stars (Classic L3 clear!) + [T19g] Tomorrow Preview
  {
    let saved19 = null;
    const eng19 = new ArrowChimeEngine({
      storage: { load: () => saved19, save: (d) => { saved19 = JSON.parse(JSON.stringify(d)); } },
    });
    assert(eng19.isSongUnlocked('elise') === false, 'T19f: elise starts locked for fresh player');
    for (let lv = 0; lv < 3; lv++) {
      eng19.startLevel('classic', lv, { suppressMechanicIntro: true });
      eng19.handleVictory('blue_freed');
    }
    assert(eng19.getTotalStars() === 9 && eng19.isSongUnlocked('elise') === true, `T19f: Clearing L1-L3 (9★) must unlock elise (stars=${eng19.getTotalStars()})`);

    // Tomorrow Preview
    eng19.claimDailyCheckin();
    const preview1 = eng19.getTomorrowPreview();
    assert(
      preview1.shouldShowOnHome === true &&
        preview1.tomorrowCheckinDay === 2 &&
        preview1.tomorrowCheckinReward === 25 &&
        Boolean(preview1.nextSong),
      'T19g: Tomorrow preview must show Day 2 +25 coin reward & next song after Day 1 play + checkin'
    );
    assert(eng19.markTomorrowPreviewSeen() === true, 'T19g: markTomorrowPreviewSeen must succeed once');
    assert(eng19.getTomorrowPreview().shouldShowOnHome === false, 'T19g: Tomorrow preview must NOT repeat on same day');
    // Round-trip via mergeSave
    const eng19Reload = new ArrowChimeEngine({
      storage: { load: () => saved19, save: () => {} },
    });
    assert(eng19Reload.getTomorrowPreview().shouldShowOnHome === false, 'T19g: lastTomorrowPreviewDate must survive save/reload whitelist');
    eng19._clearTimers();
    eng19Reload._clearTimers();
  }
}


// [T20] v1.0.9 闯关之路主线整合 + 🎧 听音复刻 + 👥 群接龙破阵 + 连败计数持久化
{
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mkEngine = (blobRef = { v: null }, ui = {}, audio = undefined) =>
    new ArrowChimeEngine({
      storage: { load: () => blobRef.v, save: (d) => { blobRef.v = JSON.parse(JSON.stringify(d)); } },
      ui,
      audio,
    });
  // 用引擎自己的提示把当前关打通（每步快进动画）
  const autoSolve = (e, maxSteps = 600) => {
    let t = 0;
    let guard = 0;
    while (e.state.status === 'playing' && guard++ < maxSteps) {
      if (e.state.echo && e.state.echo.demoActive) {
        e.state.echo.demoActive = false;
        e.state.echo.demoToken++;
      }
      const h = e._bestHint(e.getActiveArrows());
      if (!h) break;
      e.handleArrowTap(h);
      for (let i = 0; i < 30; i++) {
        t += 0.05;
        e.step(0.05, t);
      }
    }
  };

  // [T20a] 闯关之路编排：12 关一轮（插曲 5/10 关 + 第 12 关关主），解锁阈值单调递增
  assert(getJourneyStep(0).mode === 'classic' && getJourneyStep(0).levelIdx === 0, 'T20a: Journey step 1 must be classic L1');
  assert(getJourneyStep(4).mode === 'clear_all' && getJourneyStep(4).kind === 'interlude', 'T20a: Journey step 5 must be a clear_all interlude');
  assert(getJourneyStep(9).mode === 'echo' && getJourneyStep(9).levelIdx === 0, 'T20a: Journey step 10 must be echo L1 interlude');
  assert(getJourneyStep(11).isBoss === true && getJourneyStep(11).mode === 'classic', 'T20a: Journey step 12 must be a classic boss level');
  assert(getJourneyStep(16).mode === 'twist' && getJourneyStep(28).mode === 'concert', 'T20a: Variation slot must rotate clear_all -> twist -> concert');
  {
    let lastClassic = -1;
    for (let i = 0; i < 240; i++) {
      const st = getJourneyStep(i);
      if (st.mode === 'classic') {
        assert(st.levelIdx === lastClassic + 1, `T20a: Classic levels must be consecutive along journey (step ${i + 1})`);
        lastClassic = st.levelIdx;
        assert(getJourneyStepForLevel('classic', st.levelIdx) === i, `T20a: getJourneyStepForLevel must invert step ${i + 1}`);
      }
    }
    assert(getJourneyBlockProgress(11).stepsToBoss === 0 && getJourneyBlockProgress(0).stepsToBoss === 11, 'T20a: Block progress must count steps to boss');
    const needs = Object.values(JOURNEY_UNLOCKS);
    assert(needs.every((n) => Number.isInteger(n) && n > 0), 'T20a: Journey unlock thresholds must be positive ints');
    assert(JOURNEY_UNLOCKS.echo <= 10 && JOURNEY_UNLOCKS.relay <= 12, 'T20a: Echo/relay must open within the first boss block');
  }

  // [T20b] 新号：只开放主线；按闯关之路推进逐步解锁 + 关主首通 +20
  {
    const ref = { v: null };
    const toasts = [];
    const jEng = mkEngine(ref, { onToast: (t) => toasts.push(t) });
    const u0 = jEng.getUnlockState();
    assert(u0.modes.classic === true && !u0.modes.clear_all && !u0.modes.daily && !u0.modes.echo && !u0.modes.relay && !u0.modes.tower, 'T20b: Fresh save must only open the mainline');
    assert(jEng.startLevel('journey', 5) !== false && jEng.state.journey.stepIdx === 0, 'T20b: Journey must clamp to the first uncleared step');
    let bossCoinsDelta = null;
    for (let k = 0; k < 12; k++) {
      const stepIdx = jEng.getJourneyCleared();
      jEng.startLevel('journey', stepIdx, { suppressMechanicIntro: true });
      assert(jEng.state.journey && jEng.state.journey.stepIdx === stepIdx, `T20b: state.journey must track step ${stepIdx + 1}`);
      const coinsBefore = jEng.save.coins;
      autoSolve(jEng);
      assert(jEng.state.status === 'victory', `T20b: Journey step ${stepIdx + 1} (${jEng.mode}) must be solvable via engine hints`);
      assert(jEng.getJourneyCleared() === stepIdx + 1, `T20b: Clearing step ${stepIdx + 1} must advance the journey`);
      if (jEng.state.journey.isBoss) bossCoinsDelta = jEng.save.coins - coinsBefore;
      if (stepIdx + 1 === JOURNEY_UNLOCKS.clear_all) assert(jEng.getUnlockState().modes.clear_all, 'T20b: clear_all must open at its journey threshold');
    }
    assert(jEng.getUnlockState().modes.echo && jEng.getUnlockState().modes.relay && jEng.getUnlockState().modes.daily, 'T20b: Echo/relay/daily must be open after the first boss block');
    assert(!jEng.getUnlockState().modes.tower, 'T20b: Tower must stay locked early (spaced unlocks)');
    assert(bossCoinsDelta != null && bossCoinsDelta >= JOURNEY_BOSS_BONUS_COINS + 30, `T20b: First boss clear must grant +${JOURNEY_BOSS_BONUS_COINS} bonus (delta=${bossCoinsDelta})`);
    assert(toasts.some((t) => t.includes('新玩法开放') && t.includes('听音复刻')), 'T20b: Unlocking echo must announce a toast');
    const t = jEng.resolveNextLevelTarget();
    assert(t.mode === 'journey' && t.arg === 12, 'T20b: Next target after boss must be journey step 13');
    // 主线语境下 canGoNext / nextLabel
    jEng.startLevel('journey', 3, { suppressMechanicIntro: true });
    assert(jEng.getHudSnapshot().canGoNext === true, 'T20b: Replaying a cleared journey step must allow next');
    jEng._clearTimers();
  }

  // [T20c] 老存档迁移：按经典进度映射闯关之路 + legacy 用户已开放玩法不回收
  {
    const legacy = mkEngine({ v: { unlockedLevelByMode: { classic: 30 }, completed: Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`classic:c${i + 1}`, { stars: 3, moves: 5, time: 9 }])) } });
    assert(legacy.getJourneyCleared() === getJourneyStepForLevel('classic', 30), `T20c: Legacy classic L31 frontier must map to its journey step (got ${legacy.getJourneyCleared()})`);
    const lu = legacy.getUnlockState().modes;
    assert(lu.tower && lu.twist && lu.concert && lu.rush && lu.weekly && lu.custom, 'T20c: Legacy players (>=5 clears) must keep every previously opened mode');
    const fresh3 = mkEngine({ v: { unlockedLevelByMode: { classic: 2 }, completed: { 'classic:c1': { stars: 3, moves: 5, time: 9 }, 'classic:c2': { stars: 3, moves: 5, time: 9 } } } });
    assert(fresh3.getJourneyCleared() === 2 && !fresh3.getUnlockState().modes.tower, 'T20c: Early saves migrate without grandfathering');
    legacy._clearTimers();
    fresh3._clearTimers();
  }

  // [T20d] 连败计数写入存档：重启后第 3 次挑战仍触发连败护航
  {
    const ref = { v: null };
    const fsEng = mkEngine(ref);
    fsEng.save.unlockedLevelByMode.classic = 5;
    for (let n = 0; n < 2; n++) {
      fsEng.startLevel('classic', 3, { suppressMechanicIntro: true });
      fsEng.deductHeart(); fsEng.deductHeart(); fsEng.deductHeart();
    }
    fsEng._clearTimers();
    const reloaded = mkEngine(ref);
    reloaded.startLevel('classic', 3, { suppressMechanicIntro: true });
    assert(reloaded.state.failAssistActive === true, 'T20d: Fail streak must survive app restart and activate fail assist');
    autoSolve(reloaded);
    assert(!reloaded.save.failStreaks['classic:c4'], 'T20d: Clearing the level must reset its persisted fail streak');
    reloaded._clearTimers();
  }

  // [T20e] 听音复刻：40 关顺序可解 + 示范 / 错音扣心 / 提示不乱序 / 复刻完成即胜
  {
    for (let i = 0; i < 40; i++) {
      const b = buildLevel('echo', i);
      const pitches = b.arrows.filter((a) => a.kind === 'pitch');
      assert(pitches.length >= 3 && b.echo && b.echo.phrase.length === pitches.length, `T20e: Echo L${i + 1} must expose a phrase matching its ${pitches.length} pitch arrows`);
      assert(!b.arrows.some((a) => ['ice', 'bomb', 'twin', 'key', 'lock', 'chime'].includes(a.kind)), `T20e: Echo L${i + 1} must not mix other mechanics`);
      const vr = verifyEchoOrder(b.arrows, b.width, b.height);
      assert(vr.ok === true, `T20e: Echo L${i + 1} must be solvable strictly in phrase order`);
    }
    const notes = [];
    const toasts = [];
    const eEng = mkEngine({ v: null }, { onToast: (t) => toasts.push(t), onMechanicIntro: () => {} }, { playEchoNote: (hz) => notes.push(hz) });
    eEng.save.settings.unlockAllModes = true;
    eEng.save.unlockedLevelByMode.echo = 10;
    eEng.startLevel('echo', 3);
    assert(eEng.state.echo && eEng.state.pendingMechanicIntro, 'T20e: First echo level must queue the echo intro card');
    assert(eEng.state.arrows.filter((a) => a.kind === 'pitch').every((a) => a.pitchLabel === '♪'), 'T20e: Echo pitch arrows must hide order numbers');
    let tt = 0;
    for (let i = 0; i < 20; i++) eEng.step(0.05, (tt += 0.05));
    assert(!eEng.state.echo.demoActive, 'T20e: Demo must wait for the intro card');
    eEng.acknowledgeMechanicIntro();
    for (let i = 0; i < 20; i++) eEng.step(0.05, (tt += 0.05));
    assert(eEng.state.echo.demoActive, 'T20e: Demo must auto-start after the intro card');
    await sleep(320 + eEng.state.echo.total * eEng.state.echo.demoStepMs + 260);
    assert(!eEng.state.echo.demoActive && notes.length === eEng.state.echo.total, `T20e: Demo must play every phrase note once (got ${notes.length})`);
    assert(eEng.state.echo.replaysLeft === 2 && eEng.replayEchoPhrase() === true && eEng.state.echo.replaysLeft === 1, 'T20e: Manual replay must cost one of 2 free replays');
    eEng.state.echo.demoActive = false;
    eEng.state.echo.demoToken++;
    const freeNow = getFreeArrows(eEng.getActiveArrows(), eEng.state.width, eEng.state.height);
    const wrong = freeNow.find((a) => a.kind === 'pitch' && a.pitchOrder !== eEng.state.nextPitchOrder);
    if (wrong) {
      const lv = eEng.state.lives;
      eEng.handleArrowTap(wrong);
      assert(eEng.state.lives === lv - 1 && wrong.state === 'idle', 'T20e: Wrong-order pitch tap must cost 1 heart and keep the arrow');
      eEng.state.echo.demoActive = false;
      eEng.state.echo.demoToken++;
    }
    for (let k = 0; k < 30; k++) {
      const h = getEchoHint(eEng.getActiveArrows(), eEng.state.width, eEng.state.height, eEng.state.nextPitchOrder);
      if (!h) break;
      assert(h.kind !== 'pitch' || h.pitchOrder === eEng.state.nextPitchOrder, 'T20e: Echo hint must never suggest an out-of-order pitch arrow');
      break;
    }
    assert(eEng.triggerChordBurst() === false || eEng.state.chordReady === false, 'T20e: Echo must not charge chord burst');
    let victoryData = null;
    eEng.ui.onVictory = (d) => { victoryData = d; };
    autoSolve(eEng);
    assert(eEng.state.status === 'victory' && eEng.state.nextPitchOrder > eEng.state.echo.total, 'T20e: Echo victory must trigger once the phrase is complete');
    await sleep(520);
    assert(victoryData && victoryData.mode === 'echo', 'T20e: Echo victory payload must be emitted');
    eEng.startLevel('echo', 3, { suppressMechanicIntro: true });
    eEng.toggleReverseMode();
    assert(eEng.state.toolMode !== 'reverse' && eEng.buyReverseWithCoins(1) === false, 'T20e: Reverse must be blocked in echo mode');
    eEng._clearTimers();
  }

  // [T20f] 群接龙：分享编解码 + 接力回放一致 + 每棒步数 + 同设备轮替 + 损坏链接 + 奖励与日上限 + 道具禁用
  {
    const ids = [0, 7, 35, 36, 200, 1295];
    assert(JSON.stringify(decodeRelayMoves(encodeRelayMoves(ids))) === JSON.stringify(ids), 'T20f: Relay move history must round-trip via base36');
    assert(decodeRelayMoves('<script>').length === 0 && decodeRelayMoves('1.2.zzzz.3').join(',') === '1,2,3', 'T20f: Relay move decoder must reject unsafe text');
    assert(parseShareQuery('mode=relay&rid=%3Cx%3E&seed=5').valid === false, 'T20f: Invalid relay ids must be rejected');
    assert(parseShareQuery('mode=echo&level=7').levelIdx === 6, 'T20f: Echo share links must parse');
    assert(!/[︎️‍]/.test(formatShareTitle({ mode: 'relay', relayTurns: 3, relayLives: 2, relayStatus: 'active' })), 'T20f: Relay share title must be compliance-safe');

    const evA = [];
    const evB = [];
    const A = mkEngine({ v: null }, { onRelayEvent: (p) => evA.push(p) });
    const B = mkEngine({ v: null }, { onRelayEvent: (p) => evB.push(p) });
    const C = mkEngine({ v: null }, { onRelayEvent: () => {} });
    for (const e of [A, B, C]) e.save.journey.cleared = 24;
    const fresh = mkEngine({ v: null });
    assert(fresh.startRelay() === false, 'T20f: Starting a relay must be gated before its journey threshold');
    fresh._clearTimers();

    assert(A.startRelay({ seed: 777 }) !== false && A.state.relay && A.state.relay.role === 'active', 'T20f: Initiator must start as turn 1');
    const par = A.state.parMoves;
    assert(par >= RELAY_PAR_RANGE[0] - 6 && par <= RELAY_PAR_RANGE[1] + 6, `T20f: Relay board par (${par}) must sit near the relay window`);
    assert(A.state.undoCharges === 0 && A.undo() === false && A.restartCurrentLevel() === false, 'T20f: Undo/restart must be blocked in relay');
    A.toggleReverseMode();
    assert(A.state.toolMode !== 'reverse', 'T20f: Reverse must be blocked in relay');
    const playN = (e, n) => {
      let t = 0;
      for (let i = 0; i < n && e.state.status === 'playing'; i++) {
        e.handleArrowTap(e._bestHint(e.getActiveArrows()));
        for (let k = 0; k < 30; k++) e.step(0.05, (t += 0.05));
      }
    };
    playN(A, RELAY_MOVES_PER_TURN);
    assert(A.state.relay.role === 'finished' && A.state.status === 'relay_wait', `T20f: Turn must auto-end after ${RELAY_MOVES_PER_TURN} moves`);
    let q = encodeShareQuery(A.getRelayShareOpts());
    A.joinRelay(parseShareQuery(q));
    assert(A.state.relay.role === 'view' && A.state.relay.reason === 'wait_others', 'T20f: Same device must wait for someone else before its next turn');
    B.joinRelay(parseShareQuery(q));
    assert(B.state.relay.role === 'active' && B.state.moves === RELAY_MOVES_PER_TURN && B.getActiveArrows().length === A.getActiveArrows().length, 'T20f: Joiner must replay the exact board state');
    const corrupt = parseShareQuery(q.replace(/rmv=[^&]*/, 'rmv=zz.zy'));
    C.joinRelay(corrupt);
    assert(C.state.relay.reason === 'corrupt' && C.state.status === 'relay_view', 'T20f: Corrupted relay history must open read-only');
    playN(B, 1);
    assert(B.endRelayTurn() === true && B.state.relay.turns === 2, 'T20f: Manual hand-off after >=1 move must work');
    // 轮流接力直到破阵
    let cur = B;
    q = encodeShareQuery(B.getRelayShareOpts());
    let guard = 0;
    while (guard++ < 40) {
      const nxt = [A, C, B].find((e) => {
        e.joinRelay(parseShareQuery(q));
        return e.state.relay.role === 'active';
      });
      if (!nxt) break;
      cur = nxt;
      const coinsBefore = cur.save.coins;
      playN(cur, RELAY_MOVES_PER_TURN);
      if (cur.state.relay.status === 'done') {
        assert(cur.save.coins - coinsBefore === RELAY_FINISH_COINS, `T20f: Finisher must earn +${RELAY_FINISH_COINS}`);
        break;
      }
      q = encodeShareQuery(cur.getRelayShareOpts());
    }
    const doneQ = encodeShareQuery(cur.getRelayShareOpts());
    if (cur.state.relay.status === 'done') {
      const others = [A, B, C].filter((e) => e !== cur && e.save.relay.chains[cur.state.relay.chainId]?.turns > 0);
      for (const e of others) {
        const c0 = e.save.coins;
        e.joinRelay(parseShareQuery(doneQ));
        assert(e.save.coins - c0 === RELAY_PARTICIPANT_COINS && e.state.relay.status === 'done', 'T20f: Participants must claim the participant reward once');
        const c1 = e.save.coins;
        e.joinRelay(parseShareQuery(doneQ));
        assert(e.save.coins === c1, 'T20f: Participant reward must not be claimable twice');
      }
    } else {
      assert(false, 'T20f: Relay chain among 3 devices should reach the blue arrow');
    }
    // 日上限
    const capE = mkEngine({ v: null });
    let got = 0;
    for (let i = 0; i < 6; i++) got += capE._grantRelayCoins(RELAY_FINISH_COINS);
    assert(got === MAX_DAILY_RELAY_COINS, `T20f: Relay coins must be capped at ${MAX_DAILY_RELAY_COINS}/day`);
    for (const e of [A, B, C, capE]) e._clearTimers();
  }
  console.log('[T20] Journey mainline + boss/unlock pacing, Echo melody mode, Group relay & persistent fail streaks verified');
}

// [T21] v1.0.10 交互完善：闯关路线图 / 解锁仪式 / 关主说明卡 / 示范防切后台 / 忽略输入反馈 / 接龙末步预警
{
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mk = (ui = {}, audio = undefined) => {
    const ref = { v: null };
    return new ArrowChimeEngine({
      storage: { load: () => ref.v, save: (d) => { ref.v = JSON.parse(JSON.stringify(d)); } },
      ui,
      audio,
    });
  };
  const solve = (e) => {
    let t = 0;
    let g = 0;
    while (e.state.status === 'playing' && g++ < 500) {
      if (e.state.echo && e.state.echo.demoActive) {
        e.state.echo.demoActive = false;
        e.state.echo.demoToken++;
      }
      const h = e._bestHint(e.getActiveArrows());
      if (!h) break;
      e.handleArrowTap(h);
      for (let k = 0; k < 30; k++) e.step(0.05, (t += 0.05));
    }
  };

  // [T21a] 路线图：done / current / locked + 插曲与关主位置
  const bm = getJourneyBlockMap(15, 15);
  assert(bm.block === 1 && bm.nodes.length === 12, 'T21a: Block map must cover the 12 steps of the current round');
  assert(bm.nodes[2].status === 'done' && bm.nodes[3].status === 'current' && bm.nodes[4].status === 'locked', 'T21a: Node statuses must follow cleared steps');
  assert(bm.nodes[4].kind === 'interlude' && bm.nodes[9].interlude === 'echo' && bm.nodes[11].isBoss, 'T21a: Interlude and boss nodes must sit at slots 5/10/12');
  assert(Object.keys(JOURNEY_UNLOCK_INFO).every((id) => JOURNEY_UNLOCKS[id] && JOURNEY_UNLOCK_INFO[id].pitch), 'T21a: Every unlockable mode needs a ceremony card');

  // [T21b] 解锁仪式：跨过阈值的那一关结算携带 unlockCards + 路线图
  {
    let vData = null;
    const e = mk({ onVictory: (d) => { vData = d; } });
    e.save.journey.cleared = JOURNEY_UNLOCKS.clear_all - 1;
    e.startLevel('journey', e.getJourneyCleared(), { suppressMechanicIntro: true });
    solve(e);
    await sleep(520);
    assert(vData && vData.journey && vData.journey.blockMap, 'T21b: Victory payload must carry the journey block map');
    assert(vData.journey.unlockCards.length === 1 && vData.journey.unlockCards[0].id === 'clear_all', 'T21b: Crossing an unlock threshold must emit its ceremony card');
    assert(e.getJourneyContinueInfo().blockMap.nodes[JOURNEY_UNLOCKS.clear_all].status === 'current', 'T21b: Continue info must expose the refreshed block map');
    e._clearTimers();
  }

  // [T21c] 第一次关主战弹关主说明卡，之后不再弹
  {
    const cards = [];
    const e = mk({ onMechanicIntro: (c) => cards.push(c.id) });
    e.save.journey.cleared = 11;
    e.startLevel('journey', 11);
    assert(cards[0] === 'boss' && e.state.pendingMechanicIntro, 'T21c: First boss must queue the boss intro card');
    e.acknowledgeMechanicIntro();
    e.startLevel('journey', 11);
    assert(cards.length === 1, 'T21c: Boss intro card must only show once');
    e._clearTimers();
  }

  // [T21d] 示范中暂停（切后台/弹窗）作废示范、退还手动重听并在恢复后免费重放
  {
    const notes = [];
    const e = mk({}, { playEchoNote: (hz) => notes.push(hz) });
    e.save.settings.unlockAllModes = true;
    e.startLevel('echo', 0, { suppressMechanicIntro: true });
    let t = 0;
    for (let i = 0; i < 20; i++) e.step(0.05, (t += 0.05));
    assert(e.state.echo.demoActive, 'T21d: Auto demo must start');
    e.setPaused(true);
    assert(!e.state.echo.demoActive && e.state.echo.autoDemoPending, 'T21d: Pausing mid-demo must cancel and re-queue the demo');
    await sleep(320 + e.state.echo.total * e.state.echo.demoStepMs);
    assert(notes.length <= 1, `T21d: Cancelled demo must stop playing notes (played ${notes.length})`);
    e.setPaused(false);
    for (let i = 0; i < 20; i++) e.step(0.05, (t += 0.05));
    assert(e.state.echo.demoActive && e.state.echo.replaysLeft === 2, 'T21d: Resumed demo must replay for free');
    e.state.echo.demoActive = false;
    e.state.echo.demoToken++;
    assert(e.replayEchoPhrase() && e.state.echo.replaysLeft === 1, 'T21d: Manual replay must cost one');
    e.setPaused(true);
    assert(e.state.echo.replaysLeft === 2, 'T21d: Interrupted manual replay must be refunded');
    // 示范中点箭头：有反馈、不扣心、不放飞
    const toasts = [];
    e.ui.onToast = (txt) => toasts.push(txt);
    e.setPaused(false);
    for (let i = 0; i < 20; i++) e.step(0.05, (t += 0.05));
    const lv = e.state.lives;
    const any = e.getActiveArrows()[0];
    e.handleArrowTap(any);
    assert(toasts.some((x) => x.includes('正在示范')) && e.state.lives === lv && any.state === 'idle', 'T21d: Taps during demo must give feedback without side effects');
    e._clearTimers();
  }

  // [T21e] 接龙：末步预警 + 交棒后点棋盘有引导
  {
    const toasts = [];
    const e = mk({ onToast: (txt) => toasts.push(txt) });
    e.save.journey.cleared = 30;
    e.startRelay({ seed: 4242 });
    let t = 0;
    for (let i = 0; i < RELAY_MOVES_PER_TURN; i++) {
      e.handleArrowTap(e._bestHint(e.getActiveArrows()));
      for (let k = 0; k < 30; k++) e.step(0.05, (t += 0.05));
    }
    assert(toasts.some((x) => x.includes('最后 1 支')), 'T21e: Relay must warn before the last move of a turn');
    assert(e.state.status === 'relay_wait', 'T21e: Turn must end after the last move');
    e.handleArrowTap(e.getActiveArrows()[0]);
    assert(toasts.some((x) => x.includes('本棒已交出')), 'T21e: Tapping after hand-off must explain what to do next');
    e._clearTimers();
  }
  console.log('[T21] Journey path map, unlock ceremony, boss intro, demo pause-safety & ignored-input feedback verified');
}

// [T22] v1.0.12 闯关之路按轮回放 / 群接龙新人引导 / PWA 发版更新防混版
{
  const mk = (ui = {}) => {
    const ref = { v: null };
    return new ArrowChimeEngine({
      storage: { load: () => ref.v, save: (d) => { ref.v = JSON.parse(JSON.stringify(d)); } },
      ui,
    });
  };
  // [T22a] 按轮总览：轮次夹取 / 完成数 / 星数 / 可玩性
  {
    const e = mk();
    const r0 = e.getJourneyRound();
    assert(r0.block === 0 && r0.maxBlock === 0 && r0.doneCount === 0 && r0.nodes[0].playable && !r0.nodes[1].playable, 'T22a: Fresh journey overview must expose only step 1 as playable');
    e.startLevel('journey', 0, { suppressMechanicIntro: true });
    let t = 0;
    let g = 0;
    while (e.state.status === 'playing' && g++ < 400) {
      e.handleArrowTap(e._bestHint(e.getActiveArrows()));
      for (let k = 0; k < 30; k++) e.step(0.05, (t += 0.05));
    }
    const r1 = e.getJourneyRound(5);
    assert(r1.block === 0 && r1.doneCount === 1 && r1.stars >= 1 && r1.nodes[1].status === 'current', 'T22a: Overview must clamp to the current round and count stars');
    e.save.journey.cleared = 30;
    const r2 = e.getJourneyRound(1);
    assert(r2.block === 1 && r2.doneCount === 12 && r2.nodes.every((n) => n.playable) && r2.nodes[11].isBoss, 'T22a: Completed rounds must be fully replayable');
    assert(e.getJourneyRound().block === 2 && e.getJourneyRound().maxBlock === 2, 'T22a: Default round must be the in-progress one');
    e._clearTimers();
  }
  // [T22b] 群接龙新玩家：免费高亮首步 + 结算回传 newcomer
  {
    const host = mk();
    host.save.journey.cleared = 20;
    host.startRelay({ seed: 2468 });
    let t = 0;
    for (let i = 0; i < RELAY_MOVES_PER_TURN; i++) {
      host.handleArrowTap(host._bestHint(host.getActiveArrows()));
      for (let k = 0; k < 30; k++) host.step(0.05, (t += 0.05));
    }
    const link = parseShareQuery(encodeShareQuery(host.getRelayShareOpts()));
    const evs = [];
    const fresh = mk({ onRelayEvent: (p) => evs.push(p) });
    assert(fresh.isNewcomer(), 'T22b: Zero-progress player must count as newcomer');
    fresh.joinRelay(link);
    const hinted = fresh.state.arrows.find((a) => a.id === fresh.state.hintArrowId);
    assert(hinted && hinted.state === 'idle' && fresh.getHudSnapshot().relay.newcomer, 'T22b: Newcomer joining a relay must get a free first-move highlight');
    const free = getFreeArrows(fresh.getActiveArrows(), fresh.state.width, fresh.state.height);
    assert(free.some((a) => a.id === hinted.id), 'T22b: Highlighted arrow must be immediately launchable');
    const vet = mk();
    vet.save.journey.cleared = 20;
    vet.joinRelay(link);
    assert(vet.state.hintArrowId == null && !vet.getHudSnapshot().relay.newcomer, 'T22b: Experienced players must not get the free highlight');
    for (const e of [host, fresh, vet]) e._clearTimers();
  }
  // [T22c] PWA：同源资源重新验证防新旧模块混用 + 发版接管后回首页自动刷新
  {
    const swSrc = fs.readFileSync(path.join(root, 'apps/mobile-web/sw.js'), 'utf8');
    assert(/cache:\s*'no-cache'/.test(swSrc) && /mode !== 'navigate'/.test(swSrc), 'T22c: SW must revalidate same-origin assets (no-cache) except navigations');
    const mainSrc = fs.readFileSync(path.join(root, 'apps/mobile-web/src/main.js'), 'utf8');
    assert(/controllerchange/.test(mainSrc) && /_applySwUpdate\(\)/.test(mainSrc) && /location\.replace\(window\.location\.pathname\)/.test(mainSrc), 'T22c: Web must auto-refresh to the new SW version on returning home (without replaying share links)');
  }
  console.log('[T22] Journey round overview, relay newcomer onboarding & PWA update safety verified');
}

// [T23] v1.0.13 长按预览飞行路线 / 空闲渲染节流省电 / 减少动效
{
  const mk = (ui = {}) => {
    const ref = { v: null };
    return new ArrowChimeEngine({
      storage: { load: () => ref.v, save: (d) => { ref.v = JSON.parse(JSON.stringify(d)); } },
      ui,
    });
  };
  // [T23a] 长按预览：畅通 / 被挡（挡路箭与 findFirstBlocker 一致）/ 不扣心不计步 / 松手清除
  {
    const toasts = [];
    const e = mk({ onToast: (t) => toasts.push(t) });
    e.save.unlockedLevelByMode.classic = 20;
    e.startLevel('classic', 12, { suppressMechanicIntro: true });
    const s = e.state;
    e.renderer.setViewport(420, 420, 1, s.width, s.height);
    e.renderer.computeLayout(s.width, s.height);
    const at = (a) => {
      const c = a.cells[Math.floor(a.cells.length / 2)];
      return e.renderer.gridToScreen(c[0], c[1]).map((v) => v - 0);
    };
    const active = e.getActiveArrows();
    const occ = buildOccupancyGrid(active, s.width, s.height);
    const freeA = getFreeArrows(active, s.width, s.height).find((a) => a.kind === 'normal');
    const blockedA = active.find((a) => a.kind === 'normal' && findFirstBlocker(a, occ, s.width, s.height).blocked);
    assert(freeA && blockedA, 'T23a: Test board must contain a free and a blocked arrow');
    const lives0 = s.lives;
    const moves0 = s.moves;
    const [fx, fy] = at(freeA);
    assert(e.previewArrowAtLocal(fx, fy) && s.preview.arrowId === freeA.id && s.preview.ok === true, 'T23a: Previewing a free arrow must report a clear flight path');
    const [bx, by] = at(blockedA);
    assert(e.previewArrowAtLocal(bx, by) && s.preview.ok === false, 'T23a: Previewing a blocked arrow must report it as blocked');
    assert(s.preview.blockerId === findFirstBlocker(blockedA, occ, s.width, s.height).blockerId && Array.isArray(s.preview.hitCell), 'T23a: Preview must point at the first blocking arrow');
    assert(s.lives === lives0 && s.moves === moves0 && freeA.state === 'idle' && blockedA.state === 'idle', 'T23a: Preview must not launch arrows or cost hearts/moves');
    e.clearArrowPreview();
    assert(s.preview == null && e.save.stats.previewUsed === 1, 'T23a: Releasing must clear the preview and remember the feature was used');
    e._clearTimers();
  }
  // [T23b] 首次撞箭扣心且没用过长按：一次性教学提示
  {
    const toasts = [];
    const e = mk({ onToast: (t) => toasts.push(t) });
    e.save.journey.cleared = 3;
    e.save.unlockedLevelByMode.classic = 5;
    e.startLevel('classic', 3, { suppressMechanicIntro: true });
    e.deductHeart();
    await new Promise((r) => setTimeout(r, 950));
    assert(toasts.some((t) => t.includes('长按箭头可预览')), 'T23b: First heart loss must teach long-press preview once');
    const n = toasts.length;
    e.deductHeart();
    await new Promise((r) => setTimeout(r, 950));
    assert(toasts.length === n || !toasts.slice(n).some((t) => t.includes('长按箭头可预览')), 'T23b: Long-press tip must only show once');
    e._clearTimers();
  }
  // [T23c] 空闲渲染节流：静止时降到约 15fps，平移 / 状态变化立即满帧
  {
    const e = mk();
    let renders = 0;
    e.renderer.render = () => {
      renders++;
    };
    e.startLevel('classic', 0, { suppressMechanicIntro: true });
    let t = 0;
    for (let i = 0; i < 600; i++) e.step(1 / 60, (t += 1 / 60));
    assert(renders < 600 * 0.45, `T23c: 10s of idle must render well under 60fps (rendered ${renders})`);
    renders = 0;
    e.renderer.panX += 6;
    e.step(1 / 60, (t += 1 / 60));
    assert(renders === 1, 'T23c: Camera change must render immediately');
    renders = 0;
    e.emitHud();
    e.step(1 / 60, (t += 1 / 60));
    assert(renders === 1, 'T23c: HUD/state change must render immediately');
    renders = 0;
    e.handleArrowTap(e._bestHint(e.getActiveArrows()));
    for (let i = 0; i < 20; i++) e.step(1 / 60, (t += 1 / 60));
    assert(renders === 20, 'T23c: Flying arrows must render at full frame rate');
    const off = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} }, idleThrottle: false });
    let r2 = 0;
    off.renderer.render = () => {
      r2++;
    };
    off.startLevel('classic', 0, { suppressMechanicIntro: true });
    for (let i = 0; i < 120; i++) off.step(1 / 60, (t += 1 / 60));
    assert(r2 === 120, 'T23c: idleThrottle=false must render every frame');
    e._clearTimers();
    off._clearTimers();
  }
  // [T23d] 减少动效：屏幕震动关闭、彩纸减量
  {
    const e = mk();
    e.renderer.setReduceMotion(true);
    e.renderer.triggerShake(6, 0.3);
    assert(!(e.renderer.shakeTime > 0), 'T23d: Reduced motion must disable screen shake');
    e.startLevel('classic', 0, { suppressMechanicIntro: true });
    e.state.effects.length = 0;
    e.spawnConfetti(60);
    assert(e.state.effects.filter((f) => f.type === 'confetti').length <= 14, 'T23d: Reduced motion must cut confetti');
    e._clearTimers();
  }
  // [T23e] 设置「减少动效」持久化 + 与系统偏好合并
  {
    const ref = { v: null };
    const e = new ArrowChimeEngine({ storage: { load: () => ref.v, save: (d) => { ref.v = JSON.parse(JSON.stringify(d)); } } });
    assert(e.renderer.reduceMotion === false, 'T23e: Reduced motion must default off');
    e.setReduceMotion(true);
    const e2 = new ArrowChimeEngine({ storage: { load: () => ref.v, save: () => {} } });
    assert(e2.save.settings.reduceMotion === true && e2.renderer.reduceMotion === true, 'T23e: Reduced motion setting must persist across restarts');
    e2.setReduceMotion(false);
    e2.setOsReduceMotion(true);
    assert(e2.renderer.reduceMotion === true, 'T23e: OS reduced-motion preference must apply even when the in-game toggle is off');
    e._clearTimers();
    e2._clearTimers();
  }
  // [T23f] 卡关轻推：28 秒无放飞 → 提示按钮呼吸 + 一次性提示；放飞后自动停止；冲刺模式不打扰
  {
    const toasts = [];
    const e = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} }, ui: { onToast: (t) => toasts.push(t) } });
    e.save.unlockedLevelByMode.classic = 10;
    e.startLevel('classic', 5, { suppressMechanicIntro: true });
    let t = 0;
    for (let i = 0; i < 27 * 10; i++) e.step(0.1, (t += 0.1));
    assert(!e.getHudSnapshot().idleNudge, 'T23f: No nudge before the idle threshold');
    for (let i = 0; i < 20; i++) e.step(0.1, (t += 0.1));
    assert(e.getHudSnapshot().idleNudge && toasts.some((x) => x.includes('卡住了')), 'T23f: Idle player must get a gentle hint nudge');
    e.handleArrowTap(e._bestHint(e.getActiveArrows()));
    assert(!e.getHudSnapshot().idleNudge, 'T23f: Nudge must stop after the next move');
    const n = toasts.length;
    for (let i = 0; i < 400; i++) e.step(0.1, (t += 0.1));
    assert(toasts.length === n || !toasts.slice(n).some((x) => x.includes('卡住了')), 'T23f: Nudge must only fire once per level');
    e.startLevel('rush', 0, { suppressMechanicIntro: true });
    for (let i = 0; i < 300; i++) e.step(0.1, (t += 0.1));
    assert(!e.state.idleNudged, 'T23f: Timed rush mode must never be nudged');
    e._clearTimers();
  }
  console.log('[T23] Long-press flight preview, idle render throttling, reduced motion & stuck nudge verified');
}

// [T24] v1.0.14 新系统接入成就 / 每日悬赏 / 新手目标 + 小游戏空闲降帧联动
{
  const mk = (ui = {}) => {
    const ref = { v: null };
    return new ArrowChimeEngine({ storage: { load: () => ref.v, save: (d) => { ref.v = JSON.parse(JSON.stringify(d)); } }, ui });
  };
  const solve = (e) => {
    let t = 0;
    let g = 0;
    while (e.state.status === 'playing' && g++ < 500) {
      if (e.state.echo && e.state.echo.demoActive) {
        e.state.echo.demoActive = false;
        e.state.echo.demoToken++;
      }
      const h = e._bestHint(e.getActiveArrows());
      if (!h) break;
      e.handleArrowTap(h);
      for (let k = 0; k < 30; k++) e.step(0.05, (t += 0.05));
    }
  };
  // [T24a] 未开放玩法的悬赏绝不会被抽到；全开放时新悬赏会出现
  {
    let sawLocked = false;
    let sawNew = false;
    for (let d = 1; d <= 90; d++) {
      const key = `2027-${String(1 + Math.floor((d - 1) / 28)).padStart(2, '0')}-${String(1 + ((d - 1) % 28)).padStart(2, '0')}`;
      const fresh = selectDailyQuestsForDate(key, () => false);
      if (fresh.some((q) => q.requires)) sawLocked = true;
      assert(fresh.length === 3, 'T24a: Daily quests must always pick 3');
      const all = selectDailyQuestsForDate(key, () => true);
      if (all.some((q) => ['q_echo_1', 'q_relay_1', 'q_journey_3'].includes(q.id))) sawNew = true;
    }
    assert(!sawLocked && sawNew, 'T24a: Quest pool must respect unlocks and include the new journey/echo/relay quests');
    assert(DAILY_QUEST_POOL.filter((q) => !q.requires).length >= 3, 'T24a: At least 3 always-available quests are required for new players');
  }
  // [T24b] 当日悬赏冻结：白天解锁新玩法不换题；跨日重新抽取
  {
    const e = mk();
    const before = e.getDailyQuestStatuses().items.map((q) => q.id).join(',');
    e.save.journey.cleared = 40;
    const after = e.getDailyQuestStatuses().items.map((q) => q.id).join(',');
    assert(before === after, 'T24b: Unlocking modes mid-day must not reshuffle today\'s quests');
    e._clearTimers();
  }
  // [T24c] 闯关之路推进计入悬赏；关主成就；新手目标
  {
    const toasts = [];
    const e = mk({ onToast: (x) => toasts.push(x) });
    e.save.journey.cleared = 11;
    e.startLevel('journey', 11, { suppressMechanicIntro: true });
    solve(e);
    assert(e.save.achievements.includes('boss_1'), 'T24c: Beating a boss must unlock 初斩关主');
    assert((e.save.dailyQuests.progress.journeySteps || 0) === 1, 'T24c: Journey advancement must count toward daily quests');
    assert(e.getNewcomerGoalStatuses().find((g) => g.id === 'goal_boss').done, 'T24c: Newcomer goal for the first boss must complete');
    assert(NEWCOMER_GOALS.length === 8, 'T24c: Newcomer goals must include the boss goal');
    e._clearTimers();
  }
  // [T24d] 听音复刻：一音不差成就 + 复刻悬赏计数
  {
    const e = mk();
    e.save.settings.unlockAllModes = true;
    e.save.unlockedLevelByMode.echo = 12;
    e.startLevel('echo', 0, { suppressMechanicIntro: true });
    solve(e);
    assert(e.save.achievements.includes('echo_perfect') && (e.save.dailyQuests.progress.echoClear || 0) === 1, 'T24d: Flawless echo clear must unlock 绝对音感 and count the echo quest');
    for (let i = 1; i < 10; i++) {
      e.startLevel('echo', i, { suppressMechanicIntro: true });
      solve(e);
    }
    assert(e.save.achievements.includes('echo_10'), 'T24d: 10 echo clears must unlock 复刻名家');
    e._clearTimers();
  }
  // [T24e] 群接龙：接一棒计入悬赏；破阵 / 领参与奖解锁成就
  {
    const A = mk();
    const B = mk();
    for (const e of [A, B]) e.save.journey.cleared = 20;
    A.startRelay({ seed: 909 });
    let t = 0;
    const playN = (e, n) => {
      for (let i = 0; i < n && e.state.status === 'playing'; i++) {
        e.handleArrowTap(e._bestHint(e.getActiveArrows()));
        for (let k = 0; k < 30; k++) e.step(0.05, (t += 0.05));
      }
    };
    playN(A, RELAY_MOVES_PER_TURN);
    assert((A.save.dailyQuests.progress.relayTurn || 0) === 1, 'T24e: Handing off a relay turn must count the relay quest');
    let cur = A;
    let q = encodeShareQuery(A.getRelayShareOpts());
    for (let guard = 0; guard < 30; guard++) {
      const nxt = [B, A].find((e) => {
        e.joinRelay(parseShareQuery(q));
        return e.state.relay.role === 'active';
      });
      if (!nxt) break;
      cur = nxt;
      playN(cur, RELAY_MOVES_PER_TURN);
      if (cur.state.relay.status === 'done') break;
      q = encodeShareQuery(cur.getRelayShareOpts());
    }
    if (cur.state.relay.status === 'done') {
      assert(cur.save.achievements.includes('relay_done'), 'T24e: Finisher must unlock 众志成城');
      const other = cur === A ? B : A;
      other.joinRelay(parseShareQuery(encodeShareQuery(cur.getRelayShareOpts())));
      assert(other.save.achievements.includes('relay_done'), 'T24e: Participants claiming the reward must unlock 众志成城');
    }
    A._clearTimers();
    B._clearTimers();
  }
  // [T24f] 引擎暴露 lastFrameRendered，供小游戏在空闲降帧时跳过整屏重绘
  {
    const e = mk();
    e.startLevel('classic', 0, { suppressMechanicIntro: true });
    let t = 0;
    let skipped = 0;
    for (let i = 0; i < 300; i++) {
      e.step(1 / 60, (t += 1 / 60));
      if (e.lastFrameRendered === false) skipped++;
    }
    assert(skipped > 120, `T24f: Idle board must report skipped frames (${skipped})`);
    const gameSrc = fs.readFileSync(path.join(root, 'apps/minigame/game.js'), 'utf8');
    assert(/lastFrameRendered !== false\) this\._dirty = true/.test(gameSrc), 'T24f: MiniGame loop must only repaint when the board actually rendered');
    e._clearTimers();
  }
  console.log('[T24] New systems wired into achievements, daily quests & newcomer goals; MiniGame idle repaint verified');
}

// [T25] Zen mode, Ambient audio toggle, Collection Codex, Musical Gift Cards & FWPT device-ping telemetry
{
  // T25a: Zen mode solvable, zero heart loss, no campaign pollution
  const zenBuilt = buildLevel('zen', 0);
  const zenRep = verifyPuzzle(zenBuilt.arrows, zenBuilt.width, zenBuilt.height);
  assert(zenRep.allClearable && !zenBuilt.arrows.some((a) => a.kind === 'blue'), 'T25a: Zen board must be solvable without blue hero arrow');

  let ambStarts = 0;
  let ambStops = 0;
  const eng = new ArrowChimeEngine({
    storage: { load: () => null, save: () => {} },
    audio: {
      startAmbient: () => { ambStarts++; },
      stopAmbient: () => { ambStops++; },
    },
  });
  eng.startLevel('zen', 0, { suppressMechanicIntro: true });
  assert(ambStarts >= 1, 'T25b: Starting Zen level with ambientEnabled=true must start ambient audio');
  const dummy = eng.getActiveArrows()[0];
  eng.onBounceImpact(dummy);
  assert(eng.state.lives === 3, 'T25a: Zen mode bounce must never deduct hearts');
  eng.setAmbientEnabled(false);
  assert(eng.save.settings.ambientEnabled === false && ambStops >= 1, 'T25b: Disabling ambient must stop ambient audio');
  eng.handleVictory('all_cleared');
  assert(Object.keys(eng.save.completed).length === 0 && eng.zenClearedSession === 1, 'T25a: Zen clear must not pollute campaign completed');

  // T25c: Collection Codex shape discovery + 10 core mechanics
  const codex = eng.getCollectionCodex();
  assert(codex.totalShapes === 22 && codex.discoveredShapeCount >= 1 && codex.totalMechanics === 10, 'T25c: Codex must track 22 shapes and 10 core mechanics');

  // T25d: Musical Gift Card share-codec round-trip & anti-injection + zero FE0F
  assert(SAFE_GIFT_MESSAGES.length === 8 && SAFE_GIFT_MESSAGES.every((m) => !/[\uFE0E\uFE0F\u200D]/.test(m.label + m.text)), 'T25d: SAFE_GIFT_MESSAGES must be compliance-safe');
  const giftQ = encodeShareQuery({ mode: 'custom', customSpec: { shapeId: 'heart', difficulty: 3.0, objective: 'free_blue', twistPreset: 'none', seed: 8888, giftSongId: 'canon', giftMsgId: 2 } });
  const giftParsed = parseShareQuery(giftQ);
  assert(giftParsed.valid && giftParsed.isMusicalGift && giftParsed.customSpec.giftSongId === 'canon' && giftParsed.customSpec.giftMsgId === 2, 'T25d: Musical gift query must round-trip cleanly');
  const badGift = parseShareQuery('mode=custom&shape=heart&song=<script>&gift=999');
  assert(badGift.valid && !badGift.isMusicalGift && badGift.customSpec.giftSongId === null, 'T25d: Invalid gift song/msg must be rejected');

  // T25e: FWPT device-ping telemetry spec compliance + opt-out respect
  assert(FWPT_TELEMETRY_APP_KEY === 'arrowchime' && FWPT_TELEMETRY_ENDPOINT === 'https://fwpt.cn/api/v1/inquiry/device-ping', 'T25e: Telemetry appKey & endpoint must match FWPT spec');
  const sentPayloads = [];
  const prevFetch = globalThis.fetch;
  const prevStorage = globalThis.localStorage;
  const memStore = new Map();
  globalThis.localStorage = {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => { memStore.set(k, String(v)); },
    removeItem: (k) => { memStore.delete(k); },
  };
  globalThis.fetch = async (url, init) => {
    sentPayloads.push({ url, body: JSON.parse(init.body) });
    return { ok: true };
  };
  try {
    const ok1 = await pingArrowChimeTelemetry();
    assert(ok1 === true && sentPayloads.length === 1 && sentPayloads[0].body.appKey === 'arrowchime' && sentPayloads[0].body.appVersion === APP_VERSION, 'T25e: Telemetry ping must send arrowchime + APP_VERSION');
    memStore.set('fwpt_telemetry_optout', '1');
    const ok2 = await pingArrowChimeTelemetry();
    assert(ok2 === false && sentPayloads.length === 1, 'T25e: Telemetry must respect fwpt_telemetry_optout=1');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
  eng._clearTimers();
  console.log('[T25] Zen mode, Ambient audio, Collection Codex, Musical Gift Cards & FWPT device-ping telemetry verified');
}

// [T26] Phase 1: 清音赛季排位（7 大段位 + 1v1 Ghost 竞速 + BO3 晋级赛 + 勇者积分保星/加星 + 跨月软继承 + 5 榜开放数据域）
{
  // [T26a] 7 大段位映射、荣耀/传奇王者、赛季元信息与段位软继承
  assert(SEASON_TIERS.length === 7, 'T26a: Must define 7 ranked tiers');
  assert(getRankFromTotalStars(0).tierId === 'bronze' && getRankFromTotalStars(0).subLabel === 'III' && getRankFromTotalStars(0).noDrop === true, 'T26a: 0★ must be Bronze III with noDrop');
  assert(getRankFromTotalStars(9).tierId === 'silver' && getRankFromTotalStars(9).noDrop === true, 'T26a: 9★ must be Silver III with noDrop');
  assert(getRankFromTotalStars(17).atMajorPromotionEdge === true, 'T26a: 17★ (Silver I 2★) must be at major promotion edge');
  assert(getRankFromTotalStars(18).tierId === 'gold' && getRankFromTotalStars(18).noDrop === false, 'T26a: 18★ must be Gold IV without noDrop');
  assert(getRankFromTotalStars(100).isKing === true && getRankFromTotalStars(100).kingStars === 0, 'T26a: 100★ must be King 0★');
  assert(getRankFromTotalStars(150).isGloryKing === true && getRankFromTotalStars(200).isLegendKing === true, 'T26a: 150★ Glory King, 200★ Legend King');
  assert(getSeasonMeta('2026-12').code === 'S1' && getSeasonMeta('2027-01').code === 'S2', 'T26a: Season numbering must anchor 2026-12 as S1');
  assert(computeInheritedStars(155) === 75 && computeInheritedStars(100) === 55 && computeInheritedStars(12) === 12, 'T26a: Soft inheritance curve check');

  // [T26b] 全 7 段位赛季排位棋盘 100% 可解且确定性一致
  for (let tierIdx = 0; tierIdx < 7; tierIdx++) {
    const b1 = buildLevel('season', { seasonKey: '2026-12', tierIdx, matchIdx: 2 });
    const b2 = buildLevel('season', { seasonKey: '2026-12', tierIdx, matchIdx: 2 });
    const rep = verifyPuzzle(b1.arrows, b1.width, b1.height);
    assert(rep.allClearable && rep.blueClearable, `T26b: Season tier ${tierIdx} board must be solvable`);
    assert(b1.fingerprint === b2.fingerprint, `T26b: Season tier ${tierIdx} board must be deterministic`);
  }

  // [T26c] 勇者积分保星、保星卡护航、BO3 晋级赛与跨大段晋级纯逻辑验证
  {
    const baseSt = { totalStars: 17, peakStars: 17, bravery: 0, shieldCards: 1, streak: 0, bestStreak: 0, wins: 0, matches: 0, promo: null };
    const rEnter = settleSeasonMatch(baseSt, { won: true, lives: 3, moves: 6, parMoves: 6, leadSec: 10, maxCombo: 6 });
    assert(rEnter.summary.promoEvent === 'entered' && rEnter.nextState.promo && rEnter.nextState.promo.targetTierIdx === 2, 'T26c: Winning at 17★ must enter Gold BO3 promo');
    const rWin1 = settleSeasonMatch(rEnter.nextState, { won: true, lives: 3, moves: 7, parMoves: 6, leadSec: 5, maxCombo: 4 });
    assert(rWin1.summary.promoEvent === 'win' && rWin1.nextState.promo.wins === 1, 'T26c: 1st promo win must record 1W');
    // 败局触发勇者或保星卡保护晋级赛
    const rProt = settleSeasonMatch(rWin1.nextState, { won: false, lives: 0, progressRatio: 0.6 });
    assert(rProt.summary.promoEvent === 'protected' && (rProt.summary.braveryShieldUsed || rProt.summary.shieldCardUsed), 'T26c: Bravery/shield card must protect promo loss');
    const rPromoted = settleSeasonMatch(rProt.nextState, { won: true, lives: 3, moves: 6, parMoves: 6, leadSec: 9, maxCombo: 6 });
    assert(rPromoted.summary.promoEvent === 'succeeded' && rPromoted.nextState.totalStars === 18 && rPromoted.nextState.promo === null, 'T26c: 2nd promo win must promote to Gold 18★');
    // 黄金段位掉星测试（无保星卡且勇者不足）
    const rDrop = settleSeasonMatch({ ...rPromoted.nextState, bravery: 0, shieldCards: 0 }, { won: false, lives: 0, progressRatio: 0.2 });
    assert(rDrop.summary.starDelta === -1 && rDrop.nextState.totalStars === 17, 'T26c: Gold loss without shield must deduct 1 star');
    // 勇者满槽额外 +1★ 测试
    const rBonus = settleSeasonMatch({ totalStars: 20, peakStars: 20, bravery: 145, shieldCards: 0, streak: 3, bestStreak: 3, wins: 5, matches: 5, promo: null }, { won: true, lives: 3, moves: 6, parMoves: 6, leadSec: 10, maxCombo: 6 });
    assert(rBonus.summary.braveryBonusStar === true && rBonus.summary.starDelta === 2 && rBonus.nextState.totalStars === 22, 'T26c: Full bravery on win must grant extra +1 star');
  }

  // [T26d] 引擎完整排位闭环：禁提示/禁续命、Ghost 胜负判定、弃权防 SL、里程碑领奖与跨月结算继承
  {
    let blob = null;
    const ended = [];
    const sEng = new ArrowChimeEngine({
      storage: { load: () => blob, save: (d) => { blob = JSON.parse(JSON.stringify(d)); } },
      ui: { onSeasonMatchEnd: (p) => ended.push(p) },
    });
    assert(sEng.getUnlockState().modes.season === false, 'T26d: Fresh save must keep season locked until L3');
    sEng.save.journey.cleared = 3;
    assert(sEng.getUnlockState().modes.season === true, 'T26d: Season must unlock at L3');
    assert(sEng.startSeasonMatch() === true && sEng.mode === 'season' && Boolean(sEng.state.seasonMatch), 'T26d: startSeasonMatch must launch ranked match with ghost');
    assert(sEng.triggerHint().reason === 'season_disabled', 'T26d: Ranked mode must disable hints');
    assert(sEng.continueBonusClearing() === false, 'T26d: Ranked mode must disallow bonus clearing');
    // 模拟通关获胜
    let t = 0;
    let guard = 0;
    while (sEng.state.status === 'playing' && guard++ < 400) {
      const h = sEng._bestHint(sEng.getActiveArrows(), 'free_blue');
      if (!h) break;
      sEng.handleArrowTap(h);
      for (let k = 0; k < 25; k++) sEng.step(0.02, (t += 0.02));
    }
    assert(sEng.state.status === 'victory' && sEng.save.season.wins === 1 && sEng.save.season.totalStars >= 1, 'T26d: Winning ranked match must grant star & win count');

    // 模拟对手 Ghost 率先完成 → rival_win 判负且不可续命
    sEng.startSeasonMatch({ skipAbandon: true });
    const finishT = sEng.state.seasonMatch.ghost.finishSec + 1;
    sEng.step(finishT, finishT + 10);
    assert(sEng.state.status === 'gameover' && sEng.revive() === false && sEng.reviveWithCoins() === false, 'T26d: Ghost finishing first must end match as defeat with revive disabled');

    // 模拟强杀防 SL（inMatch=true 冷启动重启判负）
    sEng.save.season.totalStars = 20;
    sEng.save.season.peakStars = 20;
    sEng.save.season.bravery = 0;
    sEng.save.season.shieldCards = 0;
    sEng.save.season.inMatch = true;
    const reloaded = mergeSave(sEng.save);
    assert(reloaded.season.inMatch === false && reloaded.season.totalStars === 19, 'T26d: Force-quitting during ranked match (inMatch=true) must deduct 1 star on reload');

    // 里程碑领奖 + 跨月自动换季结算软继承
    sEng.save.season.peakStars = 20;
    const mRes = sEng.claimSeasonMilestone('gold');
    assert(mRes.ok && mRes.coins === 40 && sEng.save.season.shieldCards >= 1, 'T26d: Claiming Gold milestone must grant 40 coins + 1 shield card');

    const prevMonthSave = JSON.parse(JSON.stringify(sEng.save));
    prevMonthSave.season.seasonKey = '2026-11';
    prevMonthSave.season.totalStars = 100;
    prevMonthSave.season.peakStars = 105;
    prevMonthSave.season.wins = 30;
    prevMonthSave.season.matches = 40;
    prevMonthSave.season.inMatch = false;
    prevMonthSave.clockGuard = { maxTs: 0, maxDateKey: '2026-11-30' };
    const rolled = mergeSave(prevMonthSave, Date.UTC(2026, 11, 23, 6, 0, 0));
    assert(
      rolled.season.seasonKey === '2026-12' &&
        rolled.season.totalStars === 55 &&
        Boolean(rolled.season.pendingSettlement) &&
        rolled.season.pendingSettlement.rewardCoins === 260 &&
        rolled.season.history.length === 1,
      'T26d: Month rollover must create pendingSettlement, archive history, and soft-inherit King -> 55★'
    );
    sEng._clearTimers();
  }

  // [T26e] OpenDataContext 纯 ES5 运行期测试：season（赛季段位榜）+ rush（冲刺手速榜）+ campaign 段位徽标
  {
    const vm26 = await import('vm');
    const texts26 = [];
    const makeCtx26 = () => {
      const grad = { addColorStop() {} };
      return {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
        fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        measureText(t) { return { width: String(t || '').length * 8 }; },
        fillText(t) { texts26.push(String(t)); },
        strokeText() {},
      };
    };
    let onMsg26 = null;
    const sk26 = getSeasonKey();
    const mockFriends26 = [
      {
        openid: 'f_king',
        nickname: '琴圣甲',
        avatarUrl: '',
        KVDataList: [
          { key: 'arrowchime_score', value: JSON.stringify({ cleared: 80, stars: 220, bestRush: 12, bestRushScore: 2400, seasonKey: sk26, seasonBadge: '👑', seasonShort: '王者5★' }) },
          { key: 'arrowchime_season', value: JSON.stringify({ season: sk26, totalStars: 105, peakStars: 105, tierIdx: 6, badge: '👑', rankLabel: '清音王者 5★', shortLabel: '王者5★', wins: 35, matches: 42, bestStreak: 9 }) },
        ],
      },
      {
        openid: 'f_self',
        nickname: '本机棋手',
        avatarUrl: '',
        KVDataList: [
          { key: 'arrowchime_score', value: JSON.stringify({ cleared: 20, stars: 55, bestRush: 6, bestRushScore: 980 }) },
          { key: 'arrowchime_season', value: JSON.stringify({ season: sk26, totalStars: 22, peakStars: 22, tierIdx: 2, badge: '🥇', rankLabel: '雅律 III · 0★', shortLabel: '雅律III 0★', wins: 10, matches: 14, bestStreak: 4 }) },
        ],
      },
    ];
    const sb26 = {
      Math, Date, JSON, Number, String, Boolean, Array, Object, Error, parseInt, parseFloat, isNaN,
      requestAnimationFrame: () => 1,
      cancelAnimationFrame: () => {},
      wx: {
        getSharedCanvas: () => ({ width: 600, height: 460, getContext: makeCtx26 }),
        onMessage: (cb) => { onMsg26 = cb; },
        getUserInfo: ({ success }) => success && success({ data: [{ openId: 'f_self', nickName: '本机棋手', avatarUrl: '' }] }),
        getFriendCloudStorage: ({ keyList, success }) => {
          assert(keyList.includes('arrowchime_season'), 'T26e: OpenDataContext must fetch arrowchime_season KV');
          success && success({ data: mockFriends26 });
        },
        getGroupCloudStorage: ({ success }) => success && success({ data: [] }),
      },
    };
    vm26.runInNewContext(odcSrc, sb26);
    onMsg26({ type: 'show_friend_rank', tab: 'season', scope: 'friend', seasonKey: sk26, authState: 'granted', self: { seasonKey: sk26, seasonStars: 22, seasonWins: 10, seasonMatches: 14, seasonBadge: '🥇', seasonShortLabel: '雅律III 0★' } });
    assert(texts26.some((t) => t.includes('王者5★')) && texts26.some((t) => t.includes('琴圣甲')), 'T26e: Season leaderboard tab must render King tier & rank order');
    texts26.length = 0;
    onMsg26({ type: 'show_friend_rank', tab: 'rush', scope: 'friend', seasonKey: sk26, authState: 'granted', self: { bestRush: 6, bestRushScore: 980 } });
    assert(texts26.some((t) => t.includes('连闯 12 关')) && texts26.some((t) => t.includes('连闯 6 关')), 'T26e: Rush leaderboard tab must render bestRush records');
  }

  // [T26f] MiniGame 赛季大厅 / 结算 / 5 榜弹窗渲染冒烟
  {
    const drawn26 = [];
    const makeCtx26m = () => {
      const grad = { addColorStop() {} };
      return {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
        fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        measureText(t) { return { width: String(t || '').length * 8 }; },
        fillText(t) { drawn26.push(String(t)); },
        strokeText() {},
      };
    };
    const wx26 = {
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
      createCanvas: () => ({ width: 780, height: 1688, getContext: makeCtx26m, toTempFilePathSync: () => '/tmp/s.jpg' }),
      getStorageSync: () => null,
      setStorageSync: () => {},
      getLaunchOptionsSync: () => ({}),
      onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
      onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
      showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
      getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
    };
    const prevRaf26 = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    const app26 = new ArrowChimeMiniGame(wx26);
    app26.engine.save.journey.cleared = 5;
    app26._openSeasonModal();
    drawn26.length = 0;
    app26._render();
    assert(drawn26.some((t) => t.includes('开始 1v1 排位') && t.includes('余5次')), 'T26f: Season Hub modal must render match button with ticket count');
    app26._openFriendRank('season');
    drawn26.length = 0;
    app26._render();
    assert(drawn26.some((t) => t.includes('👑赛季')) && drawn26.some((t) => t.includes('⚡冲刺')), 'T26f: Rank modal must render 5 leaderboard tabs including season & rush');
    app26.stop();
    globalThis.requestAnimationFrame = prevRaf26;
  }
  console.log('[T26] Season Ranked Mode (7 tiers, BO3 promo, bravery shield/bonus, Ghost 1v1, rollover & 5-tab rank) verified');
}

// [T27] 每日竞技机会 + 看广告幸运补给锦囊 + 阶梯保星卡 + 连胜返令 + 紧急保星/双倍领奖 + 中文签到（第一天~第七天）
{
  // [T27a] 签到文案中文化校验（零 D1~D7 英文缩写）
  const mgModalsSrc = fs.readFileSync(path.join(root, 'apps/minigame/ui/modals.js'), 'utf8');
  const webMainSrc27 = fs.readFileSync(path.join(root, 'apps/mobile-web/src/main.js'), 'utf8');
  assert(!mgModalsSrc.includes('`D${dayNum}') && mgModalsSrc.includes('第一天') && mgModalsSrc.includes('第七天'), 'T27a: MiniGame daily check-in must show 第一天~第七天 instead of D1~D7');
  assert(!webMainSrc27.includes('>D${dayNum}') && webMainSrc27.includes('第一天') && webMainSrc27.includes('第七天'), 'T27a: Mobile Web daily check-in must show 第一天~第七天 instead of D1~D7');

  // [T27b] 每日 5 次机会消耗、用完触发补给回调、看广告 +2 次抽锦囊 + 阶梯第2/4次自动加赠保星卡
  {
    let blob27 = null;
    const refillPrompts = [];
    const e27 = new ArrowChimeEngine({
      storage: { load: () => blob27, save: (d) => { blob27 = JSON.parse(JSON.stringify(d)); } },
      ui: { onNeedTicketRefill: (p) => refillPrompts.push(p) },
    });
    e27.save.journey.cleared = 60;
    assert(e27.getDailyTicketsState().remaining === DAILY_FREE_TICKETS, 'T27b: Fresh day must start with 5 free tickets');
    for (let i = 0; i < DAILY_FREE_TICKETS; i++) {
      assert(e27.startLevel('rush', 0, { skipAbandon: true }) === true, `T27b: Rush #${i + 1} must succeed`);
    }
    assert(e27.getDailyTicketsState().remaining === 0, 'T27b: 5 rush runs must deplete tickets to 0');
    assert(e27.startSeasonMatch({ skipAbandon: true }) === false && refillPrompts.length === 1, 'T27b: Starting ranked at 0 tickets must block & invoke onNeedTicketRefill');

    // 连续补给 5 次：验证 +2/+3 次、奇遇锦囊、第 2 次和第 4 次阶梯大奖及第 6 次触发每日上限
    const coinsBeforeLad = e27.save.coins;
    const r1 = e27.grantTicketRefill({ source: 'ad', seed: 'seed_a' });
    assert(r1.ok && r1.ticketsAdded >= 2 && LUCKY_TICKET_BUFFS.some((b) => b.id === r1.buff.id), 'T27b: Ad refill #1 must grant >=2 tickets and valid buff');
    const r2 = e27.grantTicketRefill({ source: 'ad', seed: 'seed_b' });
    assert(r2.ok && r2.ladderBonuses.some((x) => x.at === 2) && e27.save.season.shieldCards >= 1, 'T27b: Refill #2 must trigger ladder bonus shield card');
    e27.grantTicketRefill({ source: 'ad', seed: 'seed_c' });
    const r4 = e27.grantTicketRefill({ source: 'ad', seed: 'seed_d' });
    assert(r4.ok && r4.ladderBonuses.some((x) => x.at === 4) && e27.save.coins >= coinsBeforeLad + 50, 'T27b: Refill #4 must trigger ladder +50 coins & shield card');
    e27.grantTicketRefill({ source: 'ad', seed: 'seed_e' });
    const r6 = e27.grantTicketRefill({ source: 'ad', seed: 'seed_f' });
    assert(!r6.ok && r6.reason === 'daily_cap' && e27.getDailyTicketsState().adRefillsUsed === MAX_DAILY_TICKET_AD_REFILLS, 'T27b: Refill #6 must respect daily cap 5');

    // [T27c] 奇遇锦囊真实生效：护心圣盾首错免扣心 + 凝时沙漏延长时间
    e27.save.dailyTickets.pendingBuff = 'guardian_shield';
    e27.startSeasonMatch({ skipAbandon: true });
    assert(e27.state.ticketShieldReady === true, 'T27c: guardian_shield buff must equip on season match');
    e27.deductHeart();
    assert(e27.state.lives === 3 && e27.state.ticketShieldReady === false, 'T27c: guardian_shield must intercept first heart deduction');

    e27.save.dailyTickets.pendingBuff = 'chrono_sand';
    e27.startLevel('rush', 0, { skipAbandon: true });
    assert(e27.rushTimeLeft === 72, 'T27c: chrono_sand buff must boost rush start time to 72s');

    // [T27d] 连胜返还机会 + 赛后双倍勇者积分(满槽触发额外+1★) + 赛后紧急保星
    e27.save.dailyTickets.remaining = 2;
    e27.save.dailyTickets.streakRefundsUsed = 0;
    e27.save.season.totalStars = 20;
    e27.save.season.peakStars = 20;
    e27.save.season.streak = 1;
    e27.save.season.bravery = 110;
    e27.save.season.shieldCards = 0;
    e27.startSeasonMatch({ skipAbandon: true });
    const tkAfterStart = e27.save.dailyTickets.remaining; // 1
    e27.handleVictory('blue_freed');
    assert(e27.save.dailyTickets.remaining === tkAfterStart + 1 && e27.save.dailyTickets.streakRefundsUsed === 1, 'T27d: 2+ win streak must refund +1 daily ticket');
    const dbl = e27.claimDoubleSeasonReward({ source: 'ad' });
    assert(dbl.ok && dbl.extraBravery > 0 && dbl.extraCoins > 0, 'T27d: claimDoubleSeasonReward must double bravery & coins');

    // 败局掉星 + 紧急保星挽回
    e27.save.season.totalStars = 22;
    e27.save.season.bravery = 0;
    e27.save.season.shieldCards = 0;
    e27.save.dailyTickets.emergencyShieldsUsed = 0;
    e27.startSeasonMatch({ skipAbandon: true });
    const gFinish = e27.state.seasonMatch.ghost.finishSec + 1;
    e27.step(gFinish, gFinish + 5);
    assert(e27.save.season.totalStars === 21, 'T27d: Gold defeat without shield must drop 22 -> 21');
    const em = e27.redeemSeasonEmergencyShield({ source: 'ad' });
    assert(em.ok && e27.save.season.totalStars === 22 && e27.save.dailyTickets.emergencyShieldsUsed === 1, 'T27d: Emergency shield must restore dropped star 21 -> 22');
    e27._clearTimers();
  }

  // [T27e] MiniGame 补给站弹窗 + 中文签到渲染冒烟
  {
    const drawn27 = [];
    const makeCtx27 = () => {
      const grad = { addColorStop() {} };
      return {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
        fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        measureText(t) { return { width: String(t || '').length * 8 }; },
        fillText(t) { drawn27.push(String(t)); },
        strokeText() {},
      };
    };
    const wx27 = {
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
      createCanvas: () => ({ width: 780, height: 1688, getContext: makeCtx27, toTempFilePathSync: () => '/tmp/t.jpg' }),
      getStorageSync: () => null,
      setStorageSync: () => {},
      getLaunchOptionsSync: () => ({}),
      onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
      onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
      showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
      getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
    };
    const prevRaf27 = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    const app27 = new ArrowChimeMiniGame(wx27);
    app27._openStatsModal('quests');
    drawn27.length = 0;
    app27._render();
    assert(drawn27.some((t) => t.includes('第一天')) && drawn27.some((t) => t.includes('第七天')) && !drawn27.some((t) => /^D[1-7]\+/.test(t)), 'T27e: MiniGame stats modal must draw 第一天~第七天');
    app27._openTicketRefillModal({ mode: 'season' });
    drawn27.length = 0;
    app27._render();
    assert(drawn27.some((t) => t.includes('幸运加场补给站')) && drawn27.some((t) => t.includes('今日补给阶梯')), 'T27e: MiniGame ticket refill modal must render lucky draw & ladder');
    app27.stop();
    globalThis.requestAnimationFrame = prevRaf27;
  }
  console.log('[T27] Daily competitive tickets, ad-refill lucky buffs, ladder rewards, emergency shield & Chinese check-in verified');

  // === [T28] 阶段一：每日极限残局 + 妙手破局 + 多米诺连射 + 关主真Boss蓄力破防 + 试炼塔流派觉醒羁绊 ===
  {
    const {
      TOWER_SYNERGIES,
      getActiveTowerSynergies,
      getPotentialSynergyForChoice,
      getTowerBuildTitle,
    } = await import('../packages/core/tower.js');

    // [T28a] 试炼塔双卡觉醒羁绊判定
    assert(TOWER_SYNERGIES.length === 4, `T28a: Expected 4 TOWER_SYNERGIES, got ${TOWER_SYNERGIES.length}`);
    const synSky = getActiveTowerSynergies(['strum_wind', 'golden_score']);
    assert(synSky.length === 1 && synSky[0].id === 'sky_surge', 'T28a: strum_wind + golden_score must awaken sky_surge');
    const pot = getPotentialSynergyForChoice('eagle_eye', ['aegis_shield']);
    assert(pot && pot.id === 'iron_aegis', 'T28a: eagle_eye with owned aegis_shield must return iron_aegis');
    assert(getTowerBuildTitle(['strum_wind', 'golden_score']).includes('天籁狂潮'), 'T28a: Build title must prioritize awakened synergy');

    // [T28b] 每日极限残局：确定性、可解、1心限步、步数耗尽失败、首步提示重战与首通奖励
    let egOverPayload = null;
    const e28 = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      now: () => Date.UTC(2026, 4, 10, 4, 0, 0),
      ui: {
        onGameOver: (p) => { egOverPayload = p; },
      },
    });
    e28.save.coins = 50;
    const okEg = e28.startLevel('endgame', '2026-05-10');
    assert(okEg && e28.mode === 'endgame', 'T28b: Endgame mode must start cleanly');
    assert(e28.state.lives === 1 && e28.state.maxLives === 1, 'T28b: Endgame must have 1 heart');
    assert(e28.state.moveLimit === e28.state.parMoves + 1 && e28.state.moveLimit >= 2, 'T28b: Endgame moveLimit must be parMoves + 1');
    assert(e28.state.reverseCharges === 0, 'T28b: Endgame must disable reverse charges');
    assert(e28.triggerHint().ok === false, 'T28b: Endgame must block mid-game hints');
    assert(e28.reviveWithCoins() === false, 'T28b: Endgame must block reviveWithCoins');

    // 验证确定性与首步思路重战
    const fp1 = e28.state.fingerprint;
    const okRetry = e28.retryEndgameWithOpeningHint({ source: 'coins' });
    assert(okRetry && e28.state.fingerprint === fp1 && e28.state.hintArrowId != null && e28.save.coins === 35, 'T28b: Opening-hint retry must spend 15 coins, keep same board & highlight opening hint');

    // 验证残局首通加币与解锁 endgame_1 成就
    const coinsBeforeEg = e28.save.coins;
    e28.handleVictory('blue_freed');
    assert(e28.save.achievements.includes('endgame_1'), 'T28b: First endgame clear must unlock endgame_1');
    assert(e28.save.coins >= coinsBeforeEg + 25, 'T28b: First endgame clear must grant bonus coins');
    assert(e28.getHudSnapshot().endgameCompletedToday === true, 'T28b: endgameCompletedToday must become true');

    // [T28c] 关主战真 Boss 蓄力与破防（主线第12关关主 + 试炼塔 F5 塔主）
    e28.save.settings.unlockAllModes = true;
    e28.save.journey.cleared = 11;
    assert(e28.startLevel('journey', 11, { skipAbandon: true }) === true, 'T28c: Journey step 11 must start'); // stepIdx 11 = 第12关关主战
    assert(Boolean(e28.state.bossState) && e28.state.bossState.counter === 4, 'T28c: Mainline Boss level must initialize bossState with counter=4');
    e28._tickBossOnMove();
    assert(e28.state.bossState.counter === 3, 'T28c: Boss counter must decrement on move');
    assert(e28._interruptBoss('测试破防') === true && e28.state.bossState.counter === 4 && e28.state.bossState.interruptedCount === 1, 'T28c: _interruptBoss must reset counter to 4 and increment interruptedCount');
    // 推进 4 步触发一次真实寒霜/催引干扰且不产生死锁
    for (let k = 0; k < 4; k++) e28._tickBossOnMove();
    assert(e28.state.bossState.triggeredCount >= 1, 'T28c: Boss must trigger interference when counter hits 0');

    // [T28d] 试炼塔天音激流 + 共鸣齐飞多米诺追击连射 + Boss 破防
    e28.save.tower.activeRun = {
      weekKey: e28._getWeekKey(),
      floor: 5,
      lives: 3,
      failed: false,
      shieldReady: true,
      shieldFloorsSince: 0,
      score: 500,
      blessings: ['strum_wind', 'golden_score', 'spring_thaw', 'calm_fuse'],
      rerollsLeft: 2,
      rerollCount: 0,
      pendingChoices: null,
    };
    e28.startTowerRun({ resume: true, skipAbandon: true, skipTicket: true });
    assert(Boolean(e28.state.bossState), 'T28d: Tower F5 boss must have bossState');
    assert(e28.getHudSnapshot().towerSynergies.length === 3, 'T28d: Hud snapshot must expose 3 awakened synergies (sky_surge + still_waters + frost_chime)');
    e28.state.bossState.counter = 2;
    e28.state.harmonyCharge = 100;
    e28.state.chordReady = true;
    const burstOk = e28.triggerChordBurst();
    assert(burstOk === true && e28.state.bossState.counter === 4, 'T28d: triggerChordBurst must interrupt boss & fire cascade');

    // [T28e] 妙手破局检测（1步解放 >= 3 支被挡箭头 -> brilliantMoves++ & 共鸣充能）
    e28.startLevel('classic', 0, { skipAbandon: true });
    const prevBrilliant = e28.save.stats.brilliantMoves || 0;
    // 构造一个 1 支横向自由箭挡住 3 支纵向箭头的微型局面验证妙手破局
    e28.state.width = 7;
    e28.state.height = 7;
    e28.state.arrows = [
      { id: 1, cells: [[1, 1], [2, 1], [3, 1], [4, 1]], dir: [1, 0], kind: 'normal', state: 'idle', iceCount: 0, keyUnlocked: true },
      { id: 2, cells: [[1, 4], [1, 3], [1, 2]], dir: [0, -1], kind: 'normal', state: 'idle', iceCount: 0, keyUnlocked: true },
      { id: 3, cells: [[2, 4], [2, 3], [2, 2]], dir: [0, -1], kind: 'normal', state: 'idle', iceCount: 0, keyUnlocked: true },
      { id: 4, cells: [[3, 4], [3, 3], [3, 2]], dir: [0, -1], kind: 'normal', state: 'idle', iceCount: 0, keyUnlocked: true },
      { id: 5, cells: [[5, 5], [5, 4]], dir: [0, 1], kind: 'blue', state: 'idle', iceCount: 0, keyUnlocked: true },
    ];
    e28.state.harmonyCharge = 0;
    e28.state.hintArrowId = null;
    e28.launchArrowEscape(e28.state.arrows[0], { x: 1, y: 0 });
    assert((e28.save.stats.brilliantMoves || 0) === prevBrilliant + 1, 'T28e: Unlocking >=3 blocked arrows without hint must trigger Brilliant Move');
    assert(e28.state.harmonyCharge >= 20, 'T28e: Brilliant Move must award extra harmonyCharge');

    // [T28f] MiniGame 残局 HUD + Boss 胶囊 + 觉醒祝福卡渲染冒烟
    const drawn28 = [];
    const makeCtx28 = () => {
      const grad = { addColorStop() {} };
      return {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
        fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        measureText(t) { return { width: String(t || '').length * 8 }; },
        fillText(t) { drawn28.push(String(t)); },
        strokeText() {},
      };
    };
    const wx28 = {
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
      createCanvas: () => ({ width: 780, height: 1688, getContext: makeCtx28, toTempFilePathSync: () => '/tmp/t28.jpg' }),
      getStorageSync: () => null,
      setStorageSync: () => {},
      getLaunchOptionsSync: () => ({}),
      onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
      onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
      showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
      getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
    };
    const prevRaf28 = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    const app28 = new ArrowChimeMiniGame(wx28);
    app28._enterPlayMode('endgame', '2026-05-10');
    drawn28.length = 0;
    app28._render();
    assert(drawn28.some((t) => t.includes('极限残局')) && drawn28.some((t) => t.includes('破局率')), 'T28f: MiniGame endgame HUD must render title & pass rate');
    app28.engine.save.settings.unlockAllModes = true;
    app28.engine.save.journey.cleared = 11;
    app28._enterPlayMode('journey', 11);
    drawn28.length = 0;
    app28._render();
    assert(drawn28.some((t) => t.includes('蓄力：剩')), 'T28f: MiniGame mainline Boss HUD must render Boss intent countdown pill');
    app28.stop();
    e28._clearTimers();
    globalThis.requestAnimationFrame = prevRaf28;
    void egOverPayload;
  }
  console.log('[T28] Daily Endgame, Brilliant Move, Domino Chain, Boss Intent & Tower Dual-Blessing Synergies verified');

  // === [T29] 阶段二：4大空间与规则机制（棱镜/闸门/穿云/迷雾）+ 12月赛季词缀全量校验 ===
  {
    const { SEASON_MUTATORS, getSeasonMeta } = await import('../packages/core/season.js');

    // [T29a] 12 月赛季专属环境词缀完整性
    assert(SEASON_MUTATORS.length === 12, `T29a: Expected 12 SEASON_MUTATORS, got ${SEASON_MUTATORS.length}`);
    const mutIds = new Set(SEASON_MUTATORS.map((m) => m.id));
    assert(mutIds.size === 12, 'T29a: All 12 SEASON_MUTATORS must have unique IDs');
    const s7Meta = getSeasonMeta('2027-06'); // S7 碧海潮生季 (tidal_time)
    assert(s7Meta.mutator && s7Meta.mutator.id === 'tidal_time', 'T29a: S7 must map to tidal_time mutator');

    // [T29b] 工坊「空间奇阵」预设 100% 生成且 100% 可解
    const spatialBuilt = buildLevel('custom', {
      shapeId: 'crown',
      difficulty: 6.0,
      objective: 'free_blue',
      twistPreset: 'spatial',
      seed: 202605,
    });
    assert(spatialBuilt.report.allClearable === true, 'T29b: Custom spatial preset must be 100% solvable');
    assert(
      spatialBuilt.arrows.some((a) => a.kind === 'prism') &&
        spatialBuilt.arrows.some((a) => a.kind === 'gate') &&
        spatialBuilt.arrows.some((a) => a.kind === 'pierce') &&
        spatialBuilt.arrows.some((a) => a.mistCovered),
      'T29b: Custom spatial preset must inject prism, gate, pierce & mist arrows'
    );

    // [T29c] 赛季高段位 (T3~T6) 与试炼塔 F6~F12 空间机制 100% 可解
    for (let t = 3; t <= 6; t++) {
      for (let m = 0; m < 3; m++) {
        const sb = buildLevel('season', { seasonKey: '2026-12', tierIdx: t, matchIdx: m });
        assert(sb.report.allClearable === true, `T29c: Season T${t} M${m} with spatial twists must be 100% solvable`);
      }
    }
    for (let f = 6; f <= 12; f++) {
      const tb = buildLevel('tower', { weekKey: '2026-W50', floor: f });
      assert(tb.report.allClearable === true, `T29c: Tower F${f} with spatial twists must be 100% solvable`);
    }

    // [T29d] 引擎交互单元测试：节拍闸门奇偶开关 + 穿云箭穿透破冰 + 棱镜箭远程翻转 + 迷雾消散
    const e29 = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      now: () => Date.UTC(2027, 5, 10, 4, 0, 0), // S7 tidal_time (+10s)
    });
    e29.startLevel('classic', 0, { skipAbandon: true });
    e29.state.width = 8;
    e29.state.height = 8;
    e29.state.moves = 0; // 偶步
    e29.state.arrows = [
      // id=1: 奇步闸门箭（第0步应关闭不扣心，第1步开启）
      { id: 1, cells: [[1, 1], [2, 1], [3, 1]], dir: [1, 0], kind: 'gate', gatePhase: 'odd', gateUnlocked: false, state: 'idle', iceCount: 0, keyUnlocked: true },
      // id=2: 穿云箭，前方仅有 id=3 冰封箭阻挡 -> 可穿云直飞并融冰 -2
      { id: 2, cells: [[1, 3], [2, 3], [3, 3]], dir: [1, 0], kind: 'pierce', state: 'idle', iceCount: 0, keyUnlocked: true },
      // id=3: 冰封箭 (iceCount=3)，位于 x=5 挡住 id=2
      { id: 3, cells: [[5, 2], [5, 3], [5, 4]], dir: [0, 1], kind: 'ice', iceCount: 3, state: 'idle', keyUnlocked: true },
      // id=4: 转向棱镜箭（箭尖在 [1,6] 向左畅通飞出），配对 id=5
      { id: 4, cells: [[3, 6], [2, 6], [1, 6]], dir: [-1, 0], kind: 'prism', pairId: 5, state: 'idle', iceCount: 0, keyUnlocked: true },
      // id=5: 目标箭（被迷雾覆盖），飞出 id=4 后应翻转首尾且吹散迷雾
      { id: 5, cells: [[6, 5], [6, 6], [6, 7]], dir: [0, 1], kind: 'normal', mistCovered: true, state: 'idle', iceCount: 0, keyUnlocked: true },
      // id=6: 蓝箭
      { id: 6, cells: [[0, 7], [1, 7]], dir: [-1, 0], kind: 'blue', state: 'idle', iceCount: 0, keyUnlocked: true },
    ];
    // 1) 第0步点奇步闸门箭 -> 关闸拦截但不扣心
    e29.handleArrowTap(e29.state.arrows[0]);
    assert(e29.state.lives === 3 && e29.state.arrows[0].state === 'idle', 'T29d: Closed gate tap must block without deducting hearts');
    // 2) 点穿云箭 id=2 -> 穿透 id=3 飞出并融冰 (3 -> -2 pierce -> -1 move = 0)
    e29.handleArrowTap(e29.state.arrows[1]);
    assert(e29.state.arrows[1].state === 'exiting' && e29.state.arrows[2].iceCount === 0, 'T29d: Pierce arrow must escape through 1 blocker & melt ice');
    // 3) 现在 moves=1（奇步），再次点奇步闸门箭 id=1 -> 成功飞出！
    e29.handleArrowTap(e29.state.arrows[0]);
    assert(e29.state.arrows[0].state === 'exiting', 'T29d: Odd gate must open on move 1');
    // 4) 点棱镜箭 id=4 -> 翻转 id=5 首尾并清除其迷雾！
    const prevHead5 = e29.state.arrows[4].cells[e29.state.arrows[4].cells.length - 1].join(',');
    e29.handleArrowTap(e29.state.arrows[3]);
    const newHead5 = e29.state.arrows[4].cells[e29.state.arrows[4].cells.length - 1].join(',');
    assert(e29.state.arrows[3].state === 'exiting' && newHead5 !== prevHead5 && e29.state.arrows[4].mistCovered === false, 'T29d: Prism must flip paired target cells & clear mist');

    // [T29e] 赛季词缀实战生效校验（S7 tidal_time: 倒计时 +10s；S8 master_reverse: 反转 +1）
    e29.save.settings.unlockAllModes = true;
    e29.startSeasonMatch({ skipTicket: true, skipAbandon: true });
    assert(e29.state.seasonMatch.timeLimitSec === 105, `T29e: S7 tidal_time must grant +10s (95->105, got ${e29.state.seasonMatch.timeLimitSec})`);

    const e29s8 = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      now: () => Date.UTC(2027, 6, 10, 4, 0, 0), // S8 丹枫雅集季 master_reverse
    });
    e29s8.save.settings.unlockAllModes = true;
    e29s8.startSeasonMatch({ skipTicket: true, skipAbandon: true });
    assert(e29s8.state.reverseCharges === 2, `T29e: S8 master_reverse must grant +1 reverse (1->2, got ${e29s8.state.reverseCharges})`);
    e29._clearTimers();
    e29s8._clearTimers();
  }
  console.log('[T29] 4 Spatial Mechanics (Prism/Gate/Pierce/Mist) & 12 Monthly Season Mutators verified');

  // === [T30] 阶段三：伴奏小音灵养成 + 清音雅阁互动摆件 + 2款赛季/雅阁专属画纸 + 真实演奏贺卡 ===
  {
    const {
      COMPANION_CATALOG,
      COMPANION_STAGES,
      PAVILION_ITEMS,
      getCompanionStage,
      getPavilionSummary,
    } = await import('../packages/core/companion.js');

    // [T30a] 目录完整性
    assert(COMPANION_CATALOG.length === 3 && COMPANION_STAGES.length === 5, 'T30a: Must define 3 spirit companions and 5 evolution stages');
    assert(PAVILION_ITEMS.length === 8 && PAVILION_ITEMS.every((it) => it.freqHz > 200), 'T30a: Must define 8 chime pavilion ornaments');
    assert(getCompanionStage(0).level === 1 && getCompanionStage(160).level === 3 && getCompanionStage(600).isMax, 'T30a: Companion stage curve check');

    // [T30b] 音灵喂养、升阶被动（猫灵护心 + 锦鲤机会+1 + 鹤灵预充能）与成就
    const e30 = new ArrowChimeEngine({
      storage: { load: () => null, save: () => {} },
      now: () => Date.UTC(2026, 11, 15, 4, 0, 0),
    });
    e30.save.coins = 500;
    const f1 = e30.feedCompanion({ source: 'ad' }); // +50 XP
    const f2 = e30.feedCompanion({ source: 'coins' }); // +25 XP -> 75 XP (Lv.2)
    assert(f1.ok && f2.ok && e30.getCompanionState().active.stage.level === 2, 'T30b: Feeding companion via ad + coins must level celadon_cat to Lv.2');

    // 猫灵 Lv2 主线护心被动
    e30.startLevel('classic', 0, { skipAbandon: true });
    e30.deductHeart();
    assert(e30.state.lives === 3 && e30.save.companion.guardUsedDate === e30._getTodayKey(), 'T30b: Lv.2 celadon_cat must shield 1 campaign mistake per day');
    // 升至 Lv.3 解锁 companion_lv3 成就
    e30.addCompanionXp(100, true);
    assert(e30.save.achievements.includes('companion_lv3'), 'T30b: Reaching Lv.3 must unlock companion_lv3 achievement');

    // 锦鲤音灵解锁（赛季雅律18★自动免费解锁）+ Lv3 每日机会 +1
    e30.save.season.peakStars = 20;
    assert(e30.isCompanionUnlocked('koi_spirit') === true, 'T30b: Season Gold (18★+) must auto-unlock koi_spirit');
    e30.selectCompanion('koi_spirit');
    e30.addCompanionXp(170, true, 'koi_spirit');
    assert(e30.getDailyTicketsState().freeBase === 6, 'T30b: Lv.3 koi_spirit must increase daily free ticket base to 6');

    // 竹叶鹤灵（试炼塔 F10 免费解锁）+ Lv2 试炼塔开局 +15% 共鸣
    e30.save.tower.bestFloor = 10;
    assert(e30.isCompanionUnlocked('bamboo_crane') === true, 'T30b: Tower F10 must auto-unlock bamboo_crane');
    e30.selectCompanion('bamboo_crane');
    e30.addCompanionXp(70, true, 'bamboo_crane');
    e30.startTowerRun({ resume: false, skipTicket: true, skipAbandon: true });
    assert(e30.state.harmonyCharge >= 15, `T30b: Lv.2 bamboo_crane must start Tower with >=15% harmony (got ${e30.state.harmonyCharge})`);

    // [T30c] 清音雅阁收录、免费里程碑、雅致称号、自动解锁青瓷/鎏金主题 & 成就
    assert(e30.isPavilionItemFreeClaimable('celadon_seal') === true && e30.isPavilionItemFreeClaimable('tower_pagoda') === true, 'T30c: Milestones must mark celadon_seal & tower_pagoda free claimable');
    assert(e30.unlockPavilionItem('celadon_seal').free === true, 'T30c: Free claim celadon_seal must succeed');
    assert(e30.unlockPavilionItem('tower_pagoda').free === true, 'T30c: Free claim tower_pagoda must succeed');
    assert(e30.unlockPavilionItem('porcelain_bell').ok === true, 'T30c: Buying porcelain_bell with coins must succeed');
    assert(e30.unlockPavilionItem('guzheng_stand').ok === true, 'T30c: Buying guzheng_stand must unlock pavilion_4');
    assert(e30.save.achievements.includes('pavilion_4'), 'T30c: Owning 4 pavilion items must unlock pavilion_4');
    assert(getPavilionSummary(e30.save.pavilion.owned).grace >= 80, 'T30c: Pavilion grace must sum owned items (>=80)');
    assert(e30.isThemeUnlocked('celadon') === true, 'T30c: Grace >= 80 / Season Gold must auto-unlock celadon theme');
    e30.save.season.peakStars = 105;
    assert(e30.isThemeUnlocked('crimson_gold') === true, 'T30c: Season King (100★+) must auto-unlock crimson_gold theme');

    // [T30d] 真实演奏箭阵贺卡封装 + MiniGame 音灵雅阁与局内挂件渲染冒烟
    const giftSpec = e30.buildRecitalGiftSpec({ moves: 6, maxCombo: 7, recital: { songId: 'jasmine', notes: [1, 2, 3] } });
    assert(giftSpec.customSpec.giftSongId === 'jasmine' && giftSpec.notesCount === 3, 'T30d: buildRecitalGiftSpec must package real played song & notes');

    const drawn30 = [];
    const makeCtx30 = () => {
      const grad = { addColorStop() {} };
      return {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
        fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        measureText(t) { return { width: String(t || '').length * 8 }; },
        fillText(t) { drawn30.push(String(t)); },
        strokeText() {},
      };
    };
    const wx30 = {
      getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844, pixelRatio: 2, safeArea: { top: 44, bottom: 810 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 48, height: 32, bottom: 80, left: 290 }),
      createCanvas: () => ({ width: 780, height: 1688, getContext: makeCtx30, toTempFilePathSync: () => '/tmp/t30.jpg' }),
      getStorageSync: () => null,
      setStorageSync: () => {},
      getLaunchOptionsSync: () => ({}),
      onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
      onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
      showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
      getOpenDataContext: () => ({ canvas: { width: 600, height: 460 }, postMessage: () => {} }),
    };
    const prevRaf30 = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    const app30 = new ArrowChimeMiniGame(wx30);
    app30._openAlbumModal('companion');
    drawn30.length = 0;
    app30._render();
    assert(drawn30.some((t) => t.includes('青瓷猫灵')) && drawn30.some((t) => t.includes('清音雅阁')), 'T30d: MiniGame Album companion tab must render pet & pavilion tabs');
    app30._companionSubTab = 'pavilion';
    drawn30.length = 0;
    app30._render();
    assert(drawn30.some((t) => t.includes('青瓷风铃')) && drawn30.some((t) => t.includes('王者鎏金钟')), 'T30d: MiniGame Pavilion tab must render interactive chime ornaments');
    app30.stop();
    e30._clearTimers();
    globalThis.requestAnimationFrame = prevRaf30;
  }
  console.log('[T30] Spirit Companions, Clear-Sound Pavilion, 2 Seasonal Themes & Recital Gift Card verified');

  // === [T31] 全面打磨回归：残局深链分享 + 空间射线/长按预览 + 关主Undo还原 + 10机关图鉴与10画纸窄屏零溢出 ===
  {
    // [T31a] endgame 分享编解码 + 往期态 + 专属标题
    const egQ = encodeShareQuery({ mode: 'endgame', date: '2026-05-10', fm: 5, fs: 3 });
    const egParsed = parseShareQuery(egQ, { todayKey: '2026-05-11', weekKey: '2026-W19' });
    assert(
      egParsed.valid && egParsed.mode === 'endgame' && egParsed.dateKey === '2026-05-10' && egParsed.isPastPeriod === true,
      'T31a: Endgame share query must round-trip dateKey and detect past period'
    );
    const egTitle = formatShareTitle({
      mode: 'endgame',
      spec: { name: '一箭定音 · 05-10', globalPassRate: 19 },
      victoryData: { moves: 5, stars: 3 },
    });
    assert(egTitle.includes('极限残局') && egTitle.includes('19%'), 'T31a: Endgame share title must highlight pass rate');

    // [T31b] 关主战 Undo 同步还原 Boss 蓄力计数 + 反转迷雾暗箭自动破雾 + getNextGoalTeaser 雅阁免费领
    const e31 = new ArrowChimeEngine({ storage: { load: () => null, save: () => {} } });
    e31.save.settings.unlockAllModes = true;
    e31.save.journey.cleared = 11;
    e31.startLevel('journey', 11, { skipAbandon: true });
    assert(e31.state.bossState && e31.state.bossState.counter === 4, 'T31b: Boss starts at counter=4');
    const free31 = getFreeArrows(e31.getActiveArrows(), e31.state.width, e31.state.height, e31.state.moves);
    const nonChimeFree = free31.find((a) => a.kind !== 'chime' && a.kind !== 'blue');
    if (nonChimeFree) {
      e31.handleArrowTap(nonChimeFree);
      const afterMoveCounter = e31.state.bossState.counter;
      e31.undo();
      assert(
        e31.state.bossState.counter === 4 && (afterMoveCounter === 3 || afterMoveCounter === 4),
        `T31b: Undo on Boss level must restore bossState.counter to 4 (got ${e31.state.bossState.counter})`
      );
    }

    // 反转迷雾暗箭清雾
    e31.startLevel('classic', 0, { skipAbandon: true });
    e31.state.reverseCharges = 2;
    const revCand = e31.state.arrows.find((a) => a.kind === 'normal' && a.cells.length >= 3);
    if (revCand) {
      revCand.mistCovered = true;
      const beforeMist = revCand.mistCovered;
      e31.applyReverseTool(revCand);
      assert(beforeMist === true && (e31.state.reverseCharges === 2 || revCand.mistCovered === false), 'T31b: Successful reverse must clear mistCovered');
    }

    // getNextGoalTeaser 雅阁免费荣誉摆件优先级
    e31.save.season.peakStars = 20;
    const pavTeaser = e31.getNextGoalTeaser();
    assert(pavTeaser && (pavTeaser.kind === 'pavilion' || pavTeaser.ratio === 1), 'T31b: getNextGoalTeaser must surface free-claimable pavilion honor ornament');

    // [T31c] 射线预览保护迷雾暗箭（不泄密）+ 随闸门步数奇偶切换
    const { BoardRenderer, THEMES } = await import('../packages/core/canvas-renderer.js');
    const br31 = new BoardRenderer(null, null);
    const dummyCtx31 = {
      save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
      fill() {}, stroke() {}, fillRect() {}, clearRect() {}, setLineDash() {},
    };
    br31.attachCanvas({ width: 400, height: 400 }, dummyCtx31);
    br31.setViewport(400, 400, 1, 8, 8);
    const arrows31 = [
      { id: 1, cells: [[1, 1], [2, 1], [3, 1]], kind: 'gate', gatePhase: 'odd', gateUnlocked: false, state: 'idle' },
      { id: 2, cells: [[1, 4], [2, 4], [3, 4]], kind: 'normal', mistCovered: true, state: 'idle' },
    ];
    br31._drawAllSightlines(dummyCtx31, arrows31, 8, 8, THEMES.classic, 1, 0);
    const itemsEven = br31._sightlineCache.items;
    assert(itemsEven.length === 1 && itemsEven[0].ok === false, 'T31c: Sightlines must hide mistCovered arrow and show closed odd-gate on even move');
    br31._drawAllSightlines(dummyCtx31, arrows31, 8, 8, THEMES.classic, 1, 1);
    const itemsOdd = br31._sightlineCache.items;
    assert(itemsOdd.length === 1 && itemsOdd[0].ok === true, 'T31c: Sightlines must flip odd-gate ray to green on odd move');

    // [T31d] 小游戏 320x568 极窄屏图鉴 10 大机关（2×5 零越界）+ 10 画纸装扮渲染冒烟
    const rects31 = [];
    const makeCtx31 = () => {
      const grad = { addColorStop() {} };
      return {
        save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
        bezierCurveTo() {}, quadraticCurveTo() {}, fill() {}, stroke() {}, clip() {}, rect() {},
        fillRect() {}, clearRect() {}, strokeRect() {}, drawImage() {}, setLineDash() {},
        createLinearGradient() { return grad; },
        createRadialGradient() { return grad; },
        measureText(t) { return { width: String(t || '').length * 7 }; },
        fillText() {},
        strokeText() {},
      };
    };
    const wx31 = {
      getWindowInfo: () => ({ windowWidth: 320, windowHeight: 568, pixelRatio: 2, safeArea: { top: 20, bottom: 568 } }),
      getMenuButtonBoundingClientRect: () => ({ top: 24, height: 30, bottom: 54, left: 230 }),
      createCanvas: () => ({ width: 640, height: 1136, getContext: makeCtx31, toTempFilePathSync: () => '/tmp/t31.jpg' }),
      getStorageSync: () => null,
      setStorageSync: () => {},
      getLaunchOptionsSync: () => ({}),
      onShow: () => {}, onHide: () => {}, onTouchStart: () => {}, onTouchMove: () => {},
      onTouchEnd: () => {}, onTouchCancel: () => {}, onWindowResize: () => {}, onAudioInterruptionEnd: () => {},
      showShareMenu: () => {}, onShareAppMessage: () => {}, onShareTimeline: () => {}, vibrateShort: () => {},
      getOpenDataContext: () => ({ canvas: { width: 520, height: 380 }, postMessage: () => {} }),
    };
    const prevRaf31 = globalThis.requestAnimationFrame;
    globalThis.requestAnimationFrame = () => 1;
    const app31 = new ArrowChimeMiniGame(wx31);
    app31._openStatsModal('codex');
    app31._render();
    for (const b of app31.buttons || []) {
      rects31.push(b);
      assert(b.x >= 0 && b.x + b.w <= 321, `T31d: Codex button must stay inside 320px screen (x=${b.x}, w=${b.w})`);
    }
    app31._openAlbumModal('looks');
    app31._looksSubTab = 'themes';
    app31._render();
    for (const b of app31.buttons || []) {
      assert(b.y + b.h <= 569, `T31d: 10-theme Looks button must stay inside 568px screen (y=${b.y}, h=${b.h})`);
    }
    app31.stop();
    e31._clearTimers();
    globalThis.requestAnimationFrame = prevRaf31;
    void rects31;
  }
  console.log('[T31] Endgame share-codec, spatial sightline/preview parity, Boss Undo & 320px 10-mech codex verified');

  // === [T32] 广告生命周期安全联动：Banner 仅在无弹窗/非 L1 忠告局内展示 + 激励视频期间自动隐藏并在结束恢复 ===
  {
    const { MiniGameAdManager } = await import('../apps/minigame/utils/mg-ad.js');
    let bannerShows = 0;
    let bannerHides = 0;
    let bannerDestroyed = false;
    let rewardCloseCb = null;
    const mockAdApi = {
      createBannerAd: () => ({
        style: { left: 0, top: 0, width: 320 },
        onResize: () => {},
        onError: () => {},
        show: () => {
          bannerShows++;
          return Promise.resolve();
        },
        hide: () => {
          bannerHides++;
        },
        destroy: () => {
          bannerDestroyed = true;
        },
      }),
      createRewardedVideoAd: () => ({
        onError: () => {},
        onClose: (cb) => {
          rewardCloseCb = cb;
        },
        load: () => Promise.resolve(),
        show: () => Promise.resolve(),
      }),
    };
    const adMgr32 = new MiniGameAdManager(
      { enabled: true, rewardedUnitId: 'adunit-test-rv', bannerUnitId: 'adunit-test-bn' },
      { api: mockAdApi, storage: { load: () => null, save: () => {} } }
    );
    adMgr32.init(375, 667, 0);
    assert(bannerShows === 0, 'T32: Banner must NOT auto-show on init before entering play screen');
    adMgr32.setBannerVisible(false);
    assert(bannerShows === 0, 'T32: Banner stays hidden on Home / L1 Health Notice / Modals');
    adMgr32.setBannerVisible(true);
    assert(bannerShows === 1, 'T32: Banner must show when entering normal play without modal');
    // 播放激励视频时自动隐藏 Banner，结束后自动恢复
    const rvPromise = adMgr32.showRewardedVideo('refill_tickets');
    assert(bannerHides === 1, 'T32: Banner must auto-hide while rewarded video is playing');
    rewardCloseCb({ isEnded: true });
    const rvRes = await rvPromise;
    assert(rvRes.rewarded === true && bannerShows === 2, 'T32: Banner must restore after rewarded video closes when still in play');
    adMgr32.setBannerVisible(false);
    assert(bannerHides === 2, 'T32: Banner must hide when opening a modal or returning Home');
    adMgr32.destroy();
    assert(bannerDestroyed === true, 'T32: destroy() must dispose native bannerAd cleanly');
  }
  console.log('[T32] Banner scene-aware auto-show/hide lifecycle & rewarded video coordination verified');
}

const sourceListingJson = JSON.parse(
  fs.readFileSync(path.join(root, 'docs/wechat-listing/listing-info.json'), 'utf8')
);
assert(
  sourceListingJson.version === APP_VERSION,
  `T18: docs/wechat-listing/listing-info.json version (${sourceListingJson.version}) must match APP_VERSION (${APP_VERSION})`
);

const listingJson = JSON.parse(
  fs.readFileSync(path.join(root, 'apps/minigame/upload-materials/listing-info.json'), 'utf8')
);
assert(
  listingJson.versionUpdateNote.length <= 300 && listingJson.descriptions.standard.length <= 120,
  `WeChat listing text length exceeded (updateNote=${listingJson.versionUpdateNote.length}, desc=${listingJson.descriptions.standard.length})`
);
assert(
  listingJson.privacySummary.includes('scope.WxFriendInteraction') &&
    !listingJson.privacyMode.includes('不收集任何用户隐私信息'),
  'P0-5: listing-info.json privacy disclosure must match actual WeChat friend-chain / cloud-storage / reportEvent usage'
);
console.log(`[6/6] Mobile Web (${domIds.length} DOM hooks, ${seenHtmlIds.size} unique IDs), ${strictComplianceFiles.length} compliance-scanned JS files, Multi-viewport & MiniGame mock-wx verified`);

if (failures > 0) {
  console.error(`\nVERIFICATION FAILED with ${failures} error(s).`);
  process.exit(1);
}
console.log('\nALL VERIFICATION CHECKS PASSED (0 errors)!');
