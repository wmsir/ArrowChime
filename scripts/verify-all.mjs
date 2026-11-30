/**
 * 《箭弦清音 · ArrowChime》v2.0 全套自动化验收脚本
 *  1. 跨端核心同步一致性检查（packages/core === mobile-web/core === miniprogram/core）
 *  2. 确定性固定种子、1–1000 关锯齿曲线 & 1001+ 无尽神域难度修复校验
 *  3. 22 款棋盘剪影 + 6 大模式（含音律乐章 & 自定义试炼）+ 铃音箭 100% 可解性验证
 *  4. 零版权速度响应旋律引擎（10 首曲目 + 4 档合奏升级 + 通关演奏录谱）验证
 *  5. 引擎核心玩法回归测试（全图清空 L1 无蓝箭、防死锁反转、撤回、共鸣齐飞、复活 +1 心、成就统计）
 *  6. 手游版 DOM 绑定完整性 + 微信小程序工程配置文件完整性校验
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_VERSION, APP_VERSION_CODE } from '../packages/core/version.js';
import { ACHIEVEMENTS, ArrowChimeEngine, computeConsecutiveStreak } from '../packages/core/engine.js';
import { ALL_SHAPE_IDS, buildLevel, getLevelSpec } from '../packages/core/levels.js';
import { generateShapePuzzle } from '../packages/core/generator.js';
import { SHAPES, getScaledShape } from '../packages/core/shapes.js';
import { checkArrowEscape, getFreeArrows, validateReverseMove, verifyPuzzle } from '../packages/core/solver.js';
import { MelodyDirector, SONGS } from '../packages/core/melodies.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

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
console.log(`[1/6] Core sync integrity checked (${coreFiles.length} modules x 3 targets)`);

// 2. Determinism, sawtooth curve, Endless 1001+ curve & clear_all L1 fix
const milestones = [1, 10, 21, 50, 100, 328, 500, 995, 996, 1000, 1001, 1088];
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
console.log(`[2/6] Determinism, Endless curve & clear_all L1 verified (${milestones.length} milestones)`);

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
const twistL5 = buildLevel('twist', 4);
assert(twistL5.arrows.some((a) => a.kind === 'chime'), 'Twist L5 should introduce chime arrow');
console.log('[3/6] 22 shapes, 6 modes (incl. Concert & Custom) + Chime mechanic verified 100% solvable');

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
  assert(ACHIEVEMENTS.length === 12, 'Expected 12 achievement definitions');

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
}
console.log('[5/6] Engine mechanics (Sequential Lock, Pause, Undo, Revive +1, Deadlock-safe Reverse, Chord Burst, Streak, Settings) verified');

// 6. Mobile Web DOM binding & WeChat Mini Program config integrity
const html = fs.readFileSync(path.join(root, 'apps/mobile-web/index.html'), 'utf8');
const mainJs = fs.readFileSync(path.join(root, 'apps/mobile-web/src/main.js'), 'utf8');
const domIds = [...mainJs.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]);
for (const id of domIds) {
  assert(html.includes(`id="${id}"`), `Missing DOM element id="${id}" in mobile-web/index.html`);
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
  'apps/minigame/utils/mg-audio.js',
  'apps/minigame/utils/mg-ad.js',
  'apps/minigame/utils/mg-social.js',
  'apps/minigame/openDataContext/index.js',
  'apps/minigame/assets/share-cover.jpg',
  'apps/minigame/upload-materials/01-微信小游戏后台逐项填写清单.md',
  'apps/minigame/upload-materials/02-自审自查报告与软著填报参考.md',
  'apps/minigame/upload-materials/03-快捷复制卡片.txt',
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
const mgGameSrc = fs.readFileSync(path.join(root, 'apps/minigame/game.js'), 'utf8');
assert(
  mgGameSrc.includes('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。') &&
    mgGameSrc.includes('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。') &&
    !mgGameSrc.includes('age_rating') &&
    !mgGameSrc.includes('适龄提示'),
  'apps/minigame/game.js must display exact official health notice and MUST NOT hand-draw custom CADPA 8+ badge (WeChat renders official CADPA badge on launch)'
);
assert(
  mgGameSrc.includes('drawVectorHeart') && !/[\uFE0E\uFE0F\u200D]/.test(mgGameSrc),
  'apps/minigame/game.js must use vector hearts and contain zero U+FE0F/U+200D variation selectors (prevents Android Canvas tofu boxes)'
);
assert(
  mgGameSrc.includes('_initOpenDataContext') &&
    mgGameSrc.includes('_openFriendRank') &&
    mgGameSrc.includes('scope.WxFriendInteraction'),
  'apps/minigame/game.js must pre-warm openDataContext and handle scope.WxFriendInteraction authorization'
);
const odcSrc = fs.readFileSync(path.join(root, 'apps/minigame/openDataContext/index.js'), 'utf8');
assert(
  !/[\uFE0E\uFE0F\u200D]/.test(odcSrc) && !/\?\./.test(odcSrc) && !/=>/.test(odcSrc),
  'apps/minigame/openDataContext/index.js must be pure ES5 (no ?., =>, or U+FE0F) for maximum WeChat subcontext compatibility'
);
const mgSocialSrc = fs.readFileSync(path.join(root, 'apps/minigame/utils/mg-social.js'), 'utf8');
assert(
  mgSocialSrc.includes('createGameClubButton') &&
    mgSocialSrc.includes('createPageManager') &&
    mgSocialSrc.includes('RECOMMEND_OPENLINK') &&
    mgSocialSrc.includes('requestSubscribeSystemMessage') &&
    mgSocialSrc.includes('SYS_MSG_TYPE_RANK') &&
    mgSocialSrc.includes('showShareImageMenu') &&
    !/[\uFE0E\uFE0F\u200D]/.test(mgSocialSrc),
  'apps/minigame/utils/mg-social.js must integrate all 4 official WeChat social capabilities with zero U+FE0F'
);
const shareCardSrc = fs.readFileSync(path.join(root, 'packages/core/share-card.js'), 'utf8');
assert(shareCardSrc.includes('export function drawSharePoster'), 'packages/core/share-card.js must export drawSharePoster');
for (const coreMod of fs.readdirSync(path.join(root, 'packages/core')).filter((f) => f.endsWith('.js'))) {
  const src = fs.readFileSync(path.join(root, 'packages/core', coreMod), 'utf8');
  assert(
    !/[\uFE0E\uFE0F\u200D]/.test(src),
    `packages/core/${coreMod} must not contain U+FE0F/U+200D variation selectors (breaks Android Canvas 2D)`
  );
}
const listingJson = JSON.parse(
  fs.readFileSync(path.join(root, 'apps/minigame/upload-materials/listing-info.json'), 'utf8')
);
assert(
  listingJson.versionUpdateNote.length <= 300 && listingJson.descriptions.standard.length <= 120,
  `WeChat listing text length exceeded (updateNote=${listingJson.versionUpdateNote.length}, desc=${listingJson.descriptions.standard.length})`
);
console.log(`[6/6] Mobile Web (${domIds.length} DOM hooks), Mini Program, Mini Game & WeChat upload materials verified`);

if (failures > 0) {
  console.error(`\nVERIFICATION FAILED with ${failures} error(s).`);
  process.exit(1);
}
console.log('\nALL VERIFICATION CHECKS PASSED (0 errors)!');
