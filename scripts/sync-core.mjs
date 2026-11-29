/**
 * 将 packages/core 共享核心引擎同步到：
 *  - apps/mobile-web/core/  （让手游版/PWA/Capacitor 自包含零外部路径，可直接独立部署到 GitHub Pages / APK）
 *  - apps/miniprogram/core/ （让微信开发者工具直接导入 apps/miniprogram 即可运行！）
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'packages', 'core');
const targets = [
  path.join(root, 'apps', 'mobile-web', 'core'),
  path.join(root, 'apps', 'miniprogram', 'core'),
  path.join(root, 'apps', 'minigame', 'core'),
];

const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.js'));

for (const dest of targets) {
  fs.mkdirSync(dest, { recursive: true });
  for (const file of files) {
    fs.copyFileSync(path.join(srcDir, file), path.join(dest, file));
  }
  console.log(`Synced ${files.length} core modules -> ${path.relative(root, dest)}`);
}
