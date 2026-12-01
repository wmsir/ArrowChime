/**
 * 自动将项目版本号递增 +0.0.1，并同步全部跨端版本配置，确保 Android APK / iOS IPA / PWA 覆盖安装无冲突！
 * 用法：
 *   npm run bump            # 自动补丁位 +0.0.1（例如 2.1.1 -> 2.1.2）
 *   node scripts/bump-version.mjs --set 2.2.0  # 指定版本号
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function parseVersion(ver) {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(ver || '').trim());
  if (!m) throw new Error(`Invalid semver: ${ver}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/**
 * 单调递增基数：历史 2.1.x 最高 versionCode 为 20112，
 * 与微信小游戏 1.0.x 版本线对齐后叠加 30000（1.0.2 -> 40002，1.0.3 -> 40003），
 * 确保 Android APK / iOS IPA 覆盖安装始终单调递增、绝不降级报错！
 */
const VERSION_CODE_BASE = 30000;

export function computeVersionCode(ver) {
  const [maj, min, pat] = parseVersion(ver);
  return VERSION_CODE_BASE + maj * 10000 + min * 100 + pat;
}

const rootPkgPath = path.join(root, 'package.json');
const mobilePkgPath = path.join(root, 'apps', 'mobile-app', 'package.json');
const versionJsPath = path.join(root, 'packages', 'core', 'version.js');
const swPath = path.join(root, 'apps', 'mobile-web', 'sw.js');

const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, 'utf8'));
const setIdx = process.argv.indexOf('--set');
let nextVer;
if (setIdx >= 0 && process.argv[setIdx + 1]) {
  parseVersion(process.argv[setIdx + 1]);
  nextVer = process.argv[setIdx + 1].trim();
} else {
  const [maj, min, pat] = parseVersion(rootPkg.version);
  nextVer = `${maj}.${min}.${pat + 1}`;
}
const nextCode = computeVersionCode(nextVer);

// 1. package.json
rootPkg.version = nextVer;
fs.writeFileSync(rootPkgPath, JSON.stringify(rootPkg, null, 2) + '\n', 'utf8');

// 2. apps/mobile-app/package.json
const mobilePkg = JSON.parse(fs.readFileSync(mobilePkgPath, 'utf8'));
mobilePkg.version = nextVer;
fs.writeFileSync(mobilePkgPath, JSON.stringify(mobilePkg, null, 2) + '\n', 'utf8');

// 3. packages/core/version.js
const versionSrc = `/**
 * 《箭弦清音 · ArrowChime》统一版本元数据（由 scripts/bump-version.mjs 自动维护）
 * 每次修改代码递增 +0.0.1，versionCode = major * 10000 + minor * 100 + patch（单调递增保障 Android/iOS 覆盖安装）
 */
export const APP_VERSION = '${nextVer}';
export const APP_VERSION_CODE = ${nextCode};
`;
fs.writeFileSync(versionJsPath, versionSrc, 'utf8');

// 4. apps/mobile-web/sw.js
let swSrc = fs.readFileSync(swPath, 'utf8');
swSrc = swSrc.replace(/const CACHE_NAME = 'arrowchime-v[^']+';/, `const CACHE_NAME = 'arrowchime-v${nextVer}';`);
fs.writeFileSync(swPath, swSrc, 'utf8');

// 4b. docs/wechat-listing/listing-info.json (keep source manifest version synced)
const listingSrcPath = path.join(root, 'docs', 'wechat-listing', 'listing-info.json');
if (fs.existsSync(listingSrcPath)) {
  const listingSrc = JSON.parse(fs.readFileSync(listingSrcPath, 'utf8'));
  listingSrc.version = nextVer;
  fs.writeFileSync(listingSrcPath, JSON.stringify(listingSrc, null, 2) + '\n', 'utf8');
}

// 5. Sync core modules & WeChat upload materials
execFileSync(process.execPath, [path.join(__dirname, 'sync-core.mjs')], { stdio: 'inherit' });
if (fs.existsSync(path.join(__dirname, 'sync-wechat-materials.mjs'))) {
  execFileSync(process.execPath, [path.join(__dirname, 'sync-wechat-materials.mjs')], { stdio: 'inherit' });
}

console.log(`Bumped ArrowChime version -> v${nextVer} (versionCode ${nextCode})`);
