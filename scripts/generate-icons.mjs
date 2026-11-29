/**
 * 零依赖高清多端图标同步脚本（使用 Node 内置 node:zlib）
 * 优先以高清母版 apps/mobile-web/icons/icon-1024.png（1024×1024 精修立体图标）为源，
 * 通过面积加权精确下采样生成各平台所需尺寸：
 *  - icon-1024.png        ：iOS AppIcon (1024×1024 不透明) & 微信小程序/小游戏高清头像源图
 *  - icon-512.png         ：PWA 高清图标 (512×512 full-bleed any/maskable)
 *  - icon-192.png         ：PWA / Apple Touch / Android 常规图标 (192×192)
 *  - icon-adaptive-512.png：Android Adaptive Icon 安全区前景图 (512×512，自动预留 78% 圆形安全区)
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
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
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

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

/** 解码标准 8-bit 非隔行 RGB / RGBA PNG 为 RGBA Uint8Array */
function decodePNG(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  for (let i = 0; i < 8; i++) {
    if (buf[i] !== sig[i]) throw new Error('Invalid PNG signature');
  }
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idats = [];
  let off = 8;
  while (off + 8 <= buf.length) {
    const length = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.subarray(off + 8, off + 8 + length);
    off += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6) || interlace !== 0) {
        throw new Error(`Unsupported PNG format (depth=${bitDepth}, color=${colorType}, interlace=${interlace})`);
      }
    } else if (type === 'IDAT') {
      idats.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  const raw = zlib.inflateSync(Buffer.concat(idats));
  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const decoded = new Uint8Array(height * stride);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const srcRow = y * (stride + 1) + 1;
    const dstRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const val = raw[srcRow + x];
      const a = x >= bpp ? decoded[dstRow + x - bpp] : 0;
      const b = y > 0 ? decoded[prevRow + x] : 0;
      const c = y > 0 && x >= bpp ? decoded[prevRow + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(a, b, c)) & 0xff;
      decoded[dstRow + x] = recon;
    }
  }

  const rgba = new Uint8Array(width * height * 4);
  if (bpp === 4) {
    rgba.set(decoded);
  } else {
    for (let i = 0, j = 0; i < decoded.length; i += 3, j += 4) {
      rgba[j] = decoded[i];
      rgba[j + 1] = decoded[i + 1];
      rgba[j + 2] = decoded[i + 2];
      rgba[j + 3] = 255;
    }
  }
  return { width, height, rgba };
}

/** 编码不透明 8-bit RGB PNG（使用 Sub 过滤显著压缩平滑渐变体积） */
function encodeOpaquePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB opaque
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const bpp = 3;
  const stride = width * bpp;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const outOff = y * (stride + 1);
    raw[outOff] = 1; // Filter Sub
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      const di = outOff + 1 + x * 3;
      const pr = x > 0 ? rgba[si - 4] : 0;
      const pg = x > 0 ? rgba[si - 3] : 0;
      const pb = x > 0 ? rgba[si - 2] : 0;
      raw[di] = (rgba[si] - pr) & 0xff;
      raw[di + 1] = (rgba[si + 1] - pg) & 0xff;
      raw[di + 2] = (rgba[si + 2] - pb) & 0xff;
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 精确面积加权下采样（无锯齿高锐度缩放） */
function resampleArea(src, sw, sh, dw, dh) {
  const dst = new Uint8Array(dw * dh * 4);
  const scaleX = sw / dw;
  const scaleY = sh / dh;

  for (let dy = 0; dy < dh; dy++) {
    const sy0 = dy * scaleY;
    const sy1 = (dy + 1) * scaleY;
    const iy0 = Math.floor(sy0);
    const iy1 = Math.min(sh - 1, Math.floor(sy1 - 1e-6));

    for (let dx = 0; dx < dw; dx++) {
      const sx0 = dx * scaleX;
      const sx1 = (dx + 1) * scaleX;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.min(sw - 1, Math.floor(sx1 - 1e-6));

      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let wSum = 0;

      for (let iy = iy0; iy <= iy1; iy++) {
        const wy = Math.min(sy1, iy + 1) - Math.max(sy0, iy);
        if (wy <= 0) continue;
        const rowOff = iy * sw;
        for (let ix = ix0; ix <= ix1; ix++) {
          const wx = Math.min(sx1, ix + 1) - Math.max(sx0, ix);
          if (wx <= 0) continue;
          const w = wx * wy;
          const idx = (rowOff + ix) * 4;
          r += src[idx] * w;
          g += src[idx + 1] * w;
          b += src[idx + 2] * w;
          a += src[idx + 3] * w;
          wSum += w;
        }
      }

      const outIdx = (dy * dw + dx) * 4;
      const inv = wSum > 0 ? 1 / wSum : 1;
      dst[outIdx] = Math.round(r * inv);
      dst[outIdx + 1] = Math.round(g * inv);
      dst[outIdx + 2] = Math.round(b * inv);
      dst[outIdx + 3] = Math.round(a * inv);
    }
  }
  return dst;
}

/**
 * 为 Android Adaptive Icon 生成安全区前景图：
 * 将核心母版缩放至中央 78% 区域，外圈顺滑延展边缘蓝调渐变，
 * 确保任意手机厂商（圆/方圆/水滴）裁切均不裁切爱心与金色音符！
 */
function buildAdaptiveForeground(src, sw, sh, size, innerScale = 0.78) {
  const dst = new Uint8Array(size * size * 4);
  const invScale = 1 / innerScale;

  // 采样四角 24x24 均色，用于外圈 11% 安全区丝滑延展渐变（零边缘条纹）
  function avgCorner(x0, y0) {
    let r = 0;
    let g = 0;
    let b = 0;
    const n = 24;
    for (let dy = 0; dy < n; dy++) {
      for (let dx = 0; dx < n; dx++) {
        const idx = ((y0 + dy) * sw + (x0 + dx)) * 4;
        r += src[idx];
        g += src[idx + 1];
        b += src[idx + 2];
      }
    }
    const cnt = n * n;
    return [r / cnt, g / cnt, b / cnt];
  }
  const c00 = avgCorner(4, 4);
  const c10 = avgCorner(sw - 28, 4);
  const c01 = avgCorner(4, sh - 28);
  const c11 = avgCorner(sw - 28, sh - 28);

  function bgGrad(u, v) {
    const out = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const top = c00[c] * (1 - u) + c10[c] * u;
      const bot = c01[c] * (1 - u) + c11[c] * u;
      out[c] = top * (1 - v) + bot * v;
    }
    return out;
  }

  function sampleBilinear(u, v) {
    const cu = Math.max(0, Math.min(1, u));
    const cv = Math.max(0, Math.min(1, v));
    const fx = cu * (sw - 1);
    const fy = cv * (sh - 1);
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(sw - 1, x0 + 1);
    const y1 = Math.min(sh - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const i00 = (y0 * sw + x0) * 4;
    const i10 = (y0 * sw + x1) * 4;
    const i01 = (y1 * sw + x0) * 4;
    const i11 = (y1 * sw + x1) * 4;
    const out = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const top = src[i00 + c] * (1 - tx) + src[i10 + c] * tx;
      const bot = src[i01 + c] * (1 - tx) + src[i11 + c] * tx;
      out[c] = top * (1 - ty) + bot * ty;
    }
    return out;
  }

  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    const sv = 0.5 + (v - 0.5) * invScale;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const su = 0.5 + (u - 0.5) * invScale;
      // 径向柔和羽化（彻底避免方形接缝）
      const radDist = Math.hypot(su - 0.5, sv - 0.5) * 2;
      const tRaw = Math.max(0, Math.min(1, (radDist - 0.82) / 0.18));
      const t = tRaw * tRaw * (3 - 2 * tRaw);
      const bg = bgGrad(u, v);
      const fg = t < 1 ? sampleBilinear(su, sv) : bg;
      const di = (y * size + x) * 4;
      dst[di] = Math.round(fg[0] * (1 - t) + bg[0] * t);
      dst[di + 1] = Math.round(fg[1] * (1 - t) + bg[1] * t);
      dst[di + 2] = Math.round(fg[2] * (1 - t) + bg[2] * t);
      dst[di + 3] = 255;
    }
  }
  return dst;
}

const masterPath = path.join(outDir, 'icon-1024.png');
if (!fs.existsSync(masterPath)) {
  console.error(`Missing master icon: ${masterPath}`);
  process.exit(1);
}

const master = decodePNG(fs.readFileSync(masterPath));
console.log(`Master icon loaded: icon-1024.png (${master.width}x${master.height})`);

const derived = [
  { name: 'icon-512.png', rgba: resampleArea(master.rgba, master.width, master.height, 512, 512), size: 512 },
  { name: 'icon-192.png', rgba: resampleArea(master.rgba, master.width, master.height, 192, 192), size: 192 },
  {
    name: 'icon-adaptive-512.png',
    rgba: buildAdaptiveForeground(master.rgba, master.width, master.height, 512, 0.78),
    size: 512,
  },
];

for (const item of derived) {
  const png = encodeOpaquePNG(item.size, item.size, item.rgba);
  fs.writeFileSync(path.join(outDir, item.name), png);
  console.log(`Synced ${item.name} (${item.size}x${item.size}, ${(png.length / 1024).toFixed(1)} KB)`);
}
