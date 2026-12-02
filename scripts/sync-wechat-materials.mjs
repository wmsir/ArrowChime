/**
 * 零依赖同步微信小游戏 / 小程序上架提审素材包
 *  - 同步 5:4 轻量化分享封面至 apps/minigame/assets/share-cover.jpg 与 apps/miniprogram/assets/share-cover.jpg
 *  - 同步全规格图标、宣传封面、5 张真实竖屏实机截图与全套提审填报资料至 apps/minigame/upload-materials/
 *  - apps/minigame/project.config.json 已将 upload-materials 加入 packOptions.ignore，
 *    确保资料包随小游戏 ZIP 一并打包方便查阅，同时绝不占用微信小游戏 4MB 代码包体积！
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;

const assetsSrc = path.join(root, 'docs', 'wechat-assets');
const listingSrc = path.join(root, 'docs', 'wechat-listing');
const uploadOut = path.join(root, 'apps', 'minigame', 'upload-materials');
const imgOut = path.join(uploadOut, 'images');
const shotOut = path.join(imgOut, 'screenshots');

fs.mkdirSync(shotOut, { recursive: true });
fs.mkdirSync(path.join(root, 'apps', 'minigame', 'assets'), { recursive: true });
fs.mkdirSync(path.join(root, 'apps', 'miniprogram', 'assets'), { recursive: true });

// 1. 同步小游戏与小程序工程内置 5:4 轻量化分享封面（~26KB）
const lightShareSrc = path.join(assetsSrc, 'wechat-share-5x4-500x400.jpg');
if (fs.existsSync(lightShareSrc)) {
  fs.copyFileSync(lightShareSrc, path.join(root, 'apps', 'minigame', 'assets', 'share-cover.jpg'));
  fs.copyFileSync(lightShareSrc, path.join(root, 'apps', 'miniprogram', 'assets', 'share-cover.jpg'));
}

// 2. 同步图标与宣传封面（标准化易读文件名）
const imageMap = [
  ['wechat-avatar-1024.png', 'icon-1024x1024.png'],
  ['wechat-avatar-1024.jpg', 'icon-1024x1024.jpg'],
  ['wechat-avatar-512.png', 'icon-512x512.png'],
  ['wechat-avatar-144.png', 'icon-144x144.png'],
  ['wechat-avatar-circle-preview.png', 'icon-circle-preview.png'],
  ['wechat-share-5x4.png', 'share-cover-5x4-1000x800.png'],
  ['wechat-share-5x4-500x400.jpg', 'share-cover-5x4-500x400.jpg'],
  ['wechat-promo-banner-16x9.jpg', 'promo-banner-16x9-1280x720.jpg'],
  ['wechat-cover-9x16.jpg', 'cover-9x16-750x1334.jpg'],
];

let copiedImgs = 0;
for (const [srcName, dstName] of imageMap) {
  const from = path.join(assetsSrc, srcName);
  if (fs.existsSync(from)) {
    fs.copyFileSync(from, path.join(imgOut, dstName));
    copiedImgs++;
  }
}

// 3. 同步 5 张基础竖屏实机截图 + 微信提审表单分类目录（1-场景截图 / 2-玩法截图 / 3-系统功能截图）
const shotSrcDir = path.join(assetsSrc, 'screenshots');
let copiedShots = 0;
if (fs.existsSync(shotSrcDir)) {
  for (const file of fs.readdirSync(shotSrcDir).sort()) {
    if (!/\.(png|jpe?g)$/i.test(file)) continue;
    fs.copyFileSync(path.join(shotSrcDir, file), path.join(shotOut, file));
    copiedShots++;
  }
}
const submitSetsSrc = path.join(assetsSrc, 'submit-sets');
if (fs.existsSync(submitSetsSrc)) {
  for (const sub of fs.readdirSync(submitSetsSrc).sort()) {
    const fromSub = path.join(submitSetsSrc, sub);
    if (!fs.statSync(fromSub).isDirectory()) continue;
    const toSub = path.join(imgOut, sub);
    fs.rmSync(toSub, { recursive: true, force: true });
    fs.mkdirSync(toSub, { recursive: true });
    for (const file of fs.readdirSync(fromSub).sort()) {
      if (!/\.(png|jpe?g)$/i.test(file)) continue;
      fs.copyFileSync(path.join(fromSub, file), path.join(toSub, file));
      copiedShots++;
    }
  }
}

// 4. 同步全套文字/JSON 提审资料，并自动同步当前 package.json 版本号
let copiedDocs = 0;
if (fs.existsSync(listingSrc)) {
  for (const file of fs.readdirSync(listingSrc).sort()) {
    if (!/\.(md|txt|json)$/i.test(file)) continue;
    const srcPath = path.join(listingSrc, file);
    if (!fs.statSync(srcPath).isFile()) continue;
    let content = fs.readFileSync(srcPath, 'utf8');
    content = content.replace(/v\d+\.\d+\.\d+/g, `v${version}`);
    content = content.replace(/"version":\s*"\d+\.\d+\.\d+"/, `"version": "${version}"`);
    content = content.replace(/版本号填 `\d+\.\d+\.\d+`/g, `版本号填 \`${version}\``);
    fs.writeFileSync(path.join(uploadOut, file), content, 'utf8');
    copiedDocs++;
  }
}

console.log(
  `Synced WeChat upload materials (v${version}): ${copiedImgs} icons/covers + ${copiedShots} screenshots + ${copiedDocs} docs -> apps/minigame/upload-materials/`
);
