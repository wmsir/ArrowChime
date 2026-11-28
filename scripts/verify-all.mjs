/**
 * 《箭弦清音 · ArrowChime》全套自动化验收脚本
 *  1. 跨端核心同步一致性检查（packages/core === mobile-web/core === miniprogram/core）
 *  2. 确定性固定种子与 6 位棋盘校验码跨运行一致性验证
 *  3. 1000 关 + 无尽神域双规律难度曲线与 90+ 关抽样 100% 可解性验证
 *  4. 零版权速度响应旋律引擎（6 首曲目 + 4 档合奏升级）验证
 *  5. 手游版 DOM 绑定完整性 + 微信小程序工程配置文件完整性校验
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildLevel, getLevelSpec } from '../packages/core/levels.js';
import { generateShapePuzzle } from '../packages/core/generator.js';
import { getScaledShape } from '../packages/core/shapes.js';
import { verifyPuzzle } from '../packages/core/solver.js';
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

// 1. Sync integrity
const coreDir = path.join(root, 'packages', 'core');
const coreFiles = fs.readdirSync(coreDir).filter((f) => f.endsWith('.js'));
for (const target of ['apps/mobile-web/core', 'apps/miniprogram/core']) {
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
console.log(`[1/5] Core sync integrity checked (${coreFiles.length} modules x 2 targets)`);

// 2. Determinism & milestone difficulty verification
const milestones = [1, 10, 21, 50, 100, 328, 500, 995, 996, 1000, 1088];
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
      targetMaxLen: sp.targetMaxLen,
      spiralRate: sp.spiralRate,
      trapLayers: sp.trapLayers,
      bombSlack: sp.bombSlack,
      twistConfig: sp.twistConfig,
      variant: sp.variant,
      attempts: 8,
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
console.log(`[2/5] Determinism & sawtooth curve verified (${milestones.length} milestones)`);

// 3. Broad 90-level solvability stress across all 3 campaign modes
for (const mode of ['classic', 'clear_all', 'twist']) {
  for (let i = 0; i < 30; i++) {
    const n = Math.min(1088, 1 + i * 37);
    const lvl = buildLevel(mode, n - 1);
    const rep = verifyPuzzle(lvl.arrows, lvl.width, lvl.height);
    assert(rep.allClearable && rep.blueClearable, `Stress fail ${mode} L${n}`);
  }
}
console.log('[3/5] 90 sampled levels across classic/clear_all/twist (1..1088) verified 100% solvable');

// 4. Royalty-Free MelodyDirector test (all 6 songs + rapid-tap tier escalation)
const director = new MelodyDirector();
assert(SONGS.length === 6, 'Expected 6 zero-copyright songs');
for (const song of SONGS) {
  director.setSongMode(song.id);
  let t = 10.0;
  let maxTierSeen = 0;
  let harmonyCount = 0;
  let sparkleCount = 0;
  for (let combo = 1; combo <= 12; combo++) {
    t += 0.28; // rapid tapping (~3.5 taps/sec)
    const evt = director.nextEvent(t, combo, false);
    assert(evt.melodyHz > 100 && evt.melodyHz < 3000, `Bad Hz in ${song.id}`);
    if (evt.tier > maxTierSeen) maxTierSeen = evt.tier;
    if (evt.harmonyHz.length > 0) harmonyCount++;
    if (evt.sparkleHz) sparkleCount++;
  }
  assert(maxTierSeen === 3, `Song ${song.id} failed to reach Tier 3 (got ${maxTierSeen})`);
  assert(harmonyCount >= 3, `Song ${song.id} missing rapid-tap harmony chords`);
  assert(sparkleCount >= 3, `Song ${song.id} missing Tier 3 sparkle overtones`);
}
console.log('[4/5] All 6 royalty-free songs & rapid-tap ensemble tier escalation verified');

// 5. Mobile Web DOM binding & WeChat Mini Program config integrity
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
]) {
  const full = path.join(root, jsonRel);
  assert(fs.existsSync(full), `Missing config ${jsonRel}`);
  JSON.parse(fs.readFileSync(full, 'utf8'));
}
for (const mpRel of [
  'apps/miniprogram/app.js',
  'apps/miniprogram/app.wxss',
  'apps/miniprogram/utils/mp-audio.js',
  'apps/miniprogram/pages/index/index.wxml',
  'apps/miniprogram/pages/index/index.wxss',
  'apps/miniprogram/pages/index/index.js',
]) {
  assert(fs.existsSync(path.join(root, mpRel)), `Missing miniprogram file ${mpRel}`);
}
console.log(`[5/5] Mobile Web (${domIds.length} DOM hooks) & WeChat Mini Program structure verified`);

if (failures > 0) {
  console.error(`\nVERIFICATION FAILED with ${failures} error(s).`);
  process.exit(1);
}
console.log('\nALL VERIFICATION CHECKS PASSED (0 errors)!');
