/**
 * 将 apps/mobile-web 的纯运行时资源（含 core 与 PNG 图标）干净拷贝至 apps/mobile-app/www/
 * 供 Capacitor 同步打包为 Android APK 与 iOS IPA，绝不混入 node_modules！
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcWeb = path.join(root, 'apps', 'mobile-web');
const dstWww = path.join(root, 'apps', 'mobile-app', 'www');

function copyRecursive(src, dest) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (entry === 'node_modules' || entry === 'capacitor.config.json') continue;
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else {
    fs.copyFileSync(src, dest);
  }
}

fs.rmSync(dstWww, { recursive: true, force: true });
copyRecursive(srcWeb, dstWww);
console.log(`Prepared clean Capacitor webDir -> ${path.relative(root, dstWww)}`);
