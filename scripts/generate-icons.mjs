/**
 * 零依赖高清 PNG 图标生成器（使用 Node 内置 node:zlib）
 * 自动绘制《箭弦清音 · ArrowChime》标志性矢量风格应用图标：
 * 矢车菊蓝圆角底 + 居中纯白爱心 + 蔚蓝主箭 + 金色音符点缀
 * 输出：icon-192.png / icon-512.png / icon-1024.png（供 PWA、Android APK、iOS AppIcon 使用）
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'apps', 'mobile-web', 'icons');
fs.mkdirSync(outDir, { recursive: true });

// CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const body = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 隐式心形有向判断（归一化坐标 [-1, 1]） */
function inHeart(nx, ny) {
  const x = nx * 1.48;
  const y = -ny * 1.52 + 0.14;
  const a = x * x + y * y - 1;
  return a * a * a - x * x * y * y * y <= 0;
}

/** 点到线段距离 */
function distSeg(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const c1 = vx * wx + vy * wy;
  if (c1 <= 0) return Math.hypot(px - ax, py - ay);
  const c2 = vx * vx + vy * vy;
  if (c2 <= c1) return Math.hypot(px - bx, py - by);
  const t = c1 / c2;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function inTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const s1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const s2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const s3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNeg = s1 < 0 || s2 < 0 || s3 < 0;
  const hasPos = s1 > 0 || s2 > 0 || s3 > 0;
  return !(hasNeg && hasPos);
}

function renderIcon(size, opaqueSquare = false) {
  const buf = Buffer.alloc(size * size * 4);
  const cornerR = opaqueSquare ? 0 : 0.22;

  for (let py = 0; py < size; py++) {
    const v = (py + 0.5) / size; // 0..1
    const ny = v * 2 - 1;        // -1..1
    for (let px = 0; px < size; px++) {
      const u = (px + 0.5) / size;
      const nx = u * 2 - 1;

      // 1. 矢车菊蓝渐变背景（带可选圆角）
      let alpha = 255;
      if (cornerR > 0) {
        const ax = Math.max(0, Math.abs(u - 0.5) - (0.5 - cornerR));
        const ay = Math.max(0, Math.abs(v - 0.5) - (0.5 - cornerR));
        const d = Math.hypot(ax, ay);
        if (d > cornerR) {
          alpha = 0;
        } else if (d > cornerR - 1.5 / size) {
          alpha = Math.round(255 * ((cornerR - d) / (1.5 / size)));
        }
      }

      let r = Math.round(97 + (45 - 97) * v);
      let g = Math.round(154 + (108 - 154) * v);
      let b = Math.round(244 + (223 - 244) * v);

      // 2. 纯白经典爱心主体
      if (inHeart(nx, ny)) {
        r = 255;
        g = 255;
        b = 255;

        // 3. 爱心内经典深灰交错折线装饰
        const lineW = 0.028;
        const decorSegs = [
          [-0.36, -0.34, -0.1, -0.34],
          [-0.1, -0.34, -0.1, -0.22],
          [-0.1, -0.22, -0.4, -0.22],
          [0.12, -0.34, 0.38, -0.34],
          [0.38, -0.34, 0.38, -0.16],
          [0.38, -0.16, 0.16, -0.16],
          [-0.28, 0.22, 0.0, 0.22],
          [0.0, 0.22, 0.0, 0.42],
          [0.14, 0.4, 0.14, 0.2],
          [0.14, 0.2, 0.3, 0.2],
        ];
        for (const [ax, ay, bx, by] of decorSegs) {
          if (distSeg(nx, ny, ax, ay, bx, by) < lineW) {
            r = 43;
            g = 48;
            b = 58;
            break;
          }
        }

        // 4. 居中蔚蓝英雄箭头（FREE THE BLUE ARROW 核心视觉！）
        const onShaft = distSeg(nx, ny, -0.44, -0.02, 0.28, -0.02) < 0.046;
        const onHead = inTriangle(nx, ny, 0.46, -0.02, 0.22, -0.15, 0.22, 0.11);
        if (onShaft || onHead) {
          r = 45;
          g = 133;
          b = 245;
        }
      }

      // 5. 右上角金色音符标志（代表“箭弦清音 · 连点成曲”）
      const noteHead = Math.hypot((nx - 0.56) * 1.15, (ny + 0.54) * 1.4) < 0.125;
      const noteStem = distSeg(nx, ny, 0.65, -0.55, 0.65, -0.78) < 0.028;
      const noteFlag = distSeg(nx, ny, 0.65, -0.78, 0.78, -0.7) < 0.032;
      if (noteHead || noteStem || noteFlag) {
        r = 251;
        g = 191;
        b = 36;
      }

      const idx = (py * size + px) * 4;
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = alpha;
    }
  }

  return encodePNG(size, size, buf);
}

const specs = [
  { name: 'icon-192.png', size: 192, opaque: false },
  { name: 'icon-512.png', size: 512, opaque: false },
  // iOS AppIcon 要求不透明 1024x1024 正方形（系统自动裁圆角）
  { name: 'icon-1024.png', size: 1024, opaque: true },
];

for (const s of specs) {
  const png = renderIcon(s.size, s.opaque);
  fs.writeFileSync(path.join(outDir, s.name), png);
  console.log(`Generated ${s.name} (${s.size}x${s.size}, ${(png.length / 1024).toFixed(1)} KB)`);
}
