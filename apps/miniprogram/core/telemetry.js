/**
 * 《箭弦清音 · ArrowChime》FWPT 统一软件装机与设备活跃统计轻量模块 (v1)
 * - 零第三方依赖，仅上报匿名持久设备 ID、平台/版本/渠道元数据
 * - 冷启动延迟 4.5 秒异步上报 + 每 30 分钟心跳（页面隐藏时自动跳过）
 * - 单次请求超时 <= 4 秒，失败静默忽略，永不阻塞启动与游玩
 * - 支持 localStorage.setItem('fwpt_telemetry_optout', '1') 随时关闭
 * - 严禁 U+FE0E / U+FE0F / U+200D，零 DOM / 零 wx 强依赖
 */

import { APP_VERSION } from './version.js';

export const FWPT_TELEMETRY_APP_KEY = 'arrowchime';
export const FWPT_TELEMETRY_ENDPOINT = 'https://fwpt.cn/api/v1/inquiry/device-ping';

const DEV_ID_KEY = 'fwpt_anon_device_id_v1';
const OPTOUT_KEY = 'fwpt_telemetry_optout';
const HEARTBEAT_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 4000;

let _started = false;
let _startTimer = null;
let _heartbeatTimer = null;

function getGlobal() {
  if (typeof window !== 'undefined') return window;
  if (typeof globalThis !== 'undefined') return globalThis;
  return {};
}

function randomHex32(g) {
  let out = '';
  try {
    if (g.crypto && typeof g.crypto.getRandomValues === 'function') {
      const bytes = new Uint8Array(16);
      g.crypto.getRandomValues(bytes);
      for (let i = 0; i < bytes.length; i++) {
        out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
      }
      return out;
    }
  } catch {}
  for (let j = 0; j < 32; j++) {
    out += Math.floor(Math.random() * 16).toString(16);
  }
  return out;
}

export function getTelemetryDeviceId() {
  const g = getGlobal();
  try {
    const saved = g.localStorage && g.localStorage.getItem(DEV_ID_KEY);
    if (saved && /^[a-f0-9]{16,64}$/i.test(saved)) return saved.toLowerCase();
    const fresh = randomHex32(g);
    if (g.localStorage) g.localStorage.setItem(DEV_ID_KEY, fresh);
    return fresh;
  } catch {
    return randomHex32(g);
  }
}

export function isTelemetryOptedOut() {
  const g = getGlobal();
  try {
    const v = g.localStorage && g.localStorage.getItem(OPTOUT_KEY);
    return v === '1' || v === 'true';
  } catch {
    return false;
  }
}

function detectClientEnv(g) {
  const ua = (g.navigator && g.navigator.userAgent) || '';
  const ual = ua.toLowerCase();
  let os = 'web';
  if (ual.includes('openharmony') || ual.includes('harmonyos')) os = 'harmonyos';
  else if (ual.includes('android')) os = 'android';
  else if (ual.includes('iphone') || ual.includes('ipad')) os = 'ios';
  else if (ual.includes('windows')) os = 'windows';
  else if (ual.includes('mac os x') || ual.includes('macintosh')) os = 'macos';
  else if (ual.includes('linux')) os = 'linux';

  let arch = '';
  if (ual.includes('arm64') || ual.includes('aarch64')) arch = 'arm64';
  else if (ual.includes('win64') || ual.includes('x86_64') || ual.includes('wow64') || ual.includes('x64')) arch = 'x86_64';

  let browser = 'Browser';
  if (ual.includes('edg/')) browser = 'Edge';
  else if (ual.includes('chrome/')) browser = 'Chrome';
  else if (ual.includes('firefox/')) browser = 'Firefox';
  else if (ual.includes('safari/')) browser = 'Safari';

  let channel = 'web';
  try {
    if (g.Capacitor && typeof g.Capacitor.isNativePlatform === 'function' && g.Capacitor.isNativePlatform()) {
      channel = 'capacitor';
    } else if (
      (typeof g.matchMedia === 'function' && g.matchMedia('(display-mode: standalone)').matches) ||
      Boolean(g.navigator && g.navigator.standalone)
    ) {
      channel = 'pwa';
    }
  } catch {}

  let screen = '';
  try {
    if (g.screen && g.screen.width && g.screen.height) {
      screen = `${g.screen.width}x${g.screen.height}`;
    }
  } catch {}

  const locale = (g.navigator && (g.navigator.language || g.navigator.userLanguage)) || '';
  return { os, arch, deviceModel: browser, channel, screen, locale };
}

function readOneIdUserTag(g) {
  try {
    if (g.FWPTHub && typeof g.FWPTHub.getUser === 'function') {
      const u = g.FWPTHub.getUser();
      if (u && (u.username || u.email)) return String(u.username || u.email).slice(0, 64);
    }
    const raw = g.localStorage && (g.localStorage.getItem('fwpt_user') || g.localStorage.getItem('fwpt_auth_user'));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && (parsed.username || parsed.email)) return String(parsed.username || parsed.email).slice(0, 64);
    }
  } catch {}
  return '';
}

function resolveEndpoint(g, customEndpoint) {
  if (customEndpoint) return customEndpoint;
  try {
    if (g.location && (g.location.hostname === 'fwpt.cn' || g.location.hostname === 'www.fwpt.cn')) {
      return '/api/v1/inquiry/device-ping';
    }
  } catch {}
  return FWPT_TELEMETRY_ENDPOINT;
}

export function pingArrowChimeTelemetry(opts = {}) {
  const g = getGlobal();
  if (isTelemetryOptedOut()) return Promise.resolve(false);
  if (typeof g.fetch !== 'function') return Promise.resolve(false);
  const env = detectClientEnv(g);
  const payload = {
    appKey: String(opts.appKey || FWPT_TELEMETRY_APP_KEY),
    deviceId: opts.deviceId || getTelemetryDeviceId(),
    appVersion: String(opts.appVersion || APP_VERSION),
    os: opts.os || env.os,
    osVersion: opts.osVersion || '',
    arch: opts.arch || env.arch,
    channel: opts.channel || env.channel,
    deviceName: opts.deviceName || `${env.deviceModel} (${env.os})`,
    deviceModel: opts.deviceModel || env.deviceModel,
    locale: opts.locale || env.locale,
    screen: opts.screen || env.screen,
    userTag: opts.userTag || readOneIdUserTag(g),
  };
  const url = resolveEndpoint(g, opts.endpoint);
  let controller = null;
  let timer = null;
  try {
    if (typeof g.AbortController === 'function') {
      controller = new g.AbortController();
      timer = g.setTimeout(() => {
        try {
          controller.abort();
        } catch {}
      }, REQUEST_TIMEOUT_MS);
    }
    const fetchOpts = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      keepalive: true,
      credentials: 'omit',
    };
    if (controller) fetchOpts.signal = controller.signal;
    return g
      .fetch(url, fetchOpts)
      .then((r) => Boolean(r && r.ok))
      .catch(() => false)
      .finally(() => {
        if (timer) g.clearTimeout(timer);
      });
  } catch {
    if (timer) g.clearTimeout(timer);
    return Promise.resolve(false);
  }
}

export function startArrowChimeTelemetry(opts = {}) {
  const g = getGlobal();
  if (_started || typeof g.setTimeout !== 'function' || typeof g.fetch !== 'function') return false;
  if (isTelemetryOptedOut()) return false;
  _started = true;
  const delayMs = typeof opts.delayMs === 'number' ? Math.max(0, opts.delayMs) : 4500;
  _startTimer = g.setTimeout(() => {
    _startTimer = null;
    pingArrowChimeTelemetry(opts);
    if (typeof g.setInterval === 'function') {
      _heartbeatTimer = g.setInterval(() => {
        if (!g.document || !g.document.hidden) {
          pingArrowChimeTelemetry(opts);
        }
      }, HEARTBEAT_MS);
    }
  }, delayMs);
  return true;
}

export function stopArrowChimeTelemetry() {
  const g = getGlobal();
  if (_startTimer) {
    g.clearTimeout(_startTimer);
    _startTimer = null;
  }
  if (_heartbeatTimer) {
    g.clearInterval(_heartbeatTimer);
    _heartbeatTimer = null;
  }
  _started = false;
}
