/**
 * 微信小程序双引擎零版权音律合成器 v2.1
 *  1. 优先使用微信官方 wx.createWebAudioContext() 实时物理合成 12 首零版权名曲 + 6 乐器音色 + 速度触发和声
 *  2. 内置 DynamicsCompressorNode 动态压限防爆音 + 立体声声像 StereoPanner + 回放和声/泛音
 *  3. 自动监听 wx.onAudioInterruptionEnd 与前台恢复 resume()，来电/切后台后永不哑音
 *  4. 降级 PCM WAV 文件缓存严格 LRU 上限（最多 32 个），自动清理旧文件避免占用用户目录配额
 */

const defaultApi = typeof wx !== 'undefined' ? wx : typeof tt !== 'undefined' ? tt : null;
export const MAX_WAV_CACHE_FILES = 32;

function encodeSineWavBase64(api, freqHz, durationSec = 0.24, sampleRate = 16000) {
  const numSamples = Math.floor(sampleRate * durationSec);
  const dataSize = numSamples * 2;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.008);
    const decay = Math.exp(-t * 9.5);
    const wave =
      Math.sin(2 * Math.PI * freqHz * t) * 0.72 +
      Math.sin(2 * Math.PI * freqHz * 2 * t) * 0.22;
    const sample = Math.max(-1, Math.min(1, wave * attack * decay * 0.55));
    view.setInt16(44 + i * 2, Math.floor(sample * 32767), true);
  }
  return api && typeof api.arrayBufferToBase64 === 'function' ? api.arrayBufferToBase64(buf) : '';
}

export class MiniGameAudioEngine {
  constructor(options = {}) {
    this.api = options.api !== undefined ? options.api : defaultApi;
    this.ctx = null;
    this.masterOut = null;
    this.compressor = null;
    this.muted = false;
    this.volume = 0.9;
    this.useWebAudio = Boolean(this.api && typeof this.api.createWebAudioContext === 'function');
    this.maxWavCache = Math.max(4, Number(options.maxWavCache) || MAX_WAV_CACHE_FILES);
    this.wavCache = new Map();
    this.innerPool = [];
    this.poolCursor = 0;
    this._recitalTimers = [];
    this._ambientNodes = null;
    this._ambientKey = '';
    this._bindInterruptionRecovery();
  }

  _bindInterruptionRecovery() {
    const api = this.api;
    if (!api) return;
    try {
      if (typeof api.onAudioInterruptionEnd === 'function') {
        api.onAudioInterruptionEnd(() => {
          this.resume();
        });
      }
      if (typeof api.onAudioInterruptionBegin === 'function') {
        api.onAudioInterruptionBegin(() => {
          this.stopRecital();
          this.stopAmbient();
        });
      }
    } catch {}
  }

  /** iOS 微信小游戏须在首次触摸回调内激活 WebAudioContext */
  unlock() {
    this._ensureCtx();
  }

  /** 前台切回 / 来电中断结束后自动恢复音频上下文 */
  resume() {
    if (this.muted || !this.useWebAudio || !this.api) return;
    if (!this.ctx) {
      this._ensureCtx();
      return;
    }
    try {
      if (this.ctx.state === 'closed') {
        this.ctx = null;
        this.masterOut = null;
        this.compressor = null;
        this._ensureCtx();
        return;
      }
      if (
        (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') &&
        typeof this.ctx.resume === 'function'
      ) {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch {}
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this._ambientNodes && this._ambientNodes.padGain && this.ctx) {
      try {
        const base = this._ambientKey.endsWith(':z') ? 0.04 : 0.022;
        this._ambientNodes.padGain.gain.setValueAtTime(Math.max(0.0005, base * this.volume), this.ctx.currentTime || 0);
      } catch {}
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) {
      this.stopRecital();
      this.stopAmbient();
    }
  }

  /** 按当前曲目调性合成轻柔低频五度环境铺底音（零体积纯 WebAudio 合成） */
  startAmbient(song, opts = {}) {
    if (this.muted || !this.useWebAudio) {
      this.stopAmbient();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'closed') return;
    const rootMidi = (song && Array.isArray(song.chords) && song.chords[0] && song.chords[0][0]) || 48;
    const isZen = Boolean(opts && opts.isZen);
    const key = `${rootMidi}:${isZen ? 'z' : 'n'}`;
    if (this._ambientNodes && this._ambientKey === key) return;

    this.stopAmbient();
    try {
      const now = ctx.currentTime || 0;
      const rootHz = 440 * Math.pow(2, (rootMidi - 69) / 12);
      const fifthHz = rootHz * 1.4983;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      const padGain = ctx.createGain();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(rootHz, now);
      osc2.frequency.setValueAtTime(fifthHz, now);

      const targetVol = Math.max(0.001, (isZen ? 0.04 : 0.022) * this.volume);
      g2.gain.setValueAtTime(0.45, now);
      padGain.gain.setValueAtTime(0.0005, now);
      if (typeof padGain.gain.linearRampToValueAtTime === 'function') {
        padGain.gain.linearRampToValueAtTime(targetVol, now + 0.8);
      } else {
        padGain.gain.setValueAtTime(targetVol, now);
      }

      osc1.connect(padGain);
      osc2.connect(g2);
      g2.connect(padGain);
      this._connectWithPan(ctx, padGain, 0);

      osc1.start(now);
      osc2.start(now);
      this._ambientNodes = { osc1, osc2, padGain };
      this._ambientKey = key;
    } catch {
      this._ambientNodes = null;
      this._ambientKey = '';
    }
  }

  stopAmbient() {
    const nodes = this._ambientNodes;
    this._ambientNodes = null;
    this._ambientKey = '';
    if (!nodes) return;
    try {
      const now = (this.ctx && this.ctx.currentTime) || 0;
      if (nodes.padGain && nodes.padGain.gain && typeof nodes.padGain.gain.linearRampToValueAtTime === 'function') {
        nodes.padGain.gain.linearRampToValueAtTime(0.0005, now + 0.16);
      }
      if (nodes.osc1) nodes.osc1.stop(now + 0.18);
      if (nodes.osc2) nodes.osc2.stop(now + 0.18);
    } catch {}
  }

  _ensureCtx() {
    if (this.muted || !this.useWebAudio || !this.api) return null;
    if (!this.ctx) {
      try {
        this.ctx = this.api.createWebAudioContext();
        this.compressor = null;
        this.masterOut = null;
        if (this.ctx && typeof this.ctx.createDynamicsCompressor === 'function') {
          try {
            const comp = this.ctx.createDynamicsCompressor();
            if (comp.threshold && typeof comp.threshold.setValueAtTime === 'function') {
              comp.threshold.setValueAtTime(-14, this.ctx.currentTime || 0);
              comp.knee.setValueAtTime(20, this.ctx.currentTime || 0);
              comp.ratio.setValueAtTime(6, this.ctx.currentTime || 0);
              comp.attack.setValueAtTime(0.005, this.ctx.currentTime || 0);
              comp.release.setValueAtTime(0.12, this.ctx.currentTime || 0);
            }
            comp.connect(this.ctx.destination);
            this.compressor = comp;
            this.masterOut = comp;
          } catch {
            this.masterOut = this.ctx.destination;
          }
        } else if (this.ctx) {
          this.masterOut = this.ctx.destination;
        }
      } catch {
        this.useWebAudio = false;
        this.ctx = null;
        this.masterOut = null;
        return null;
      }
    }
    if (
      this.ctx &&
      (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') &&
      typeof this.ctx.resume === 'function'
    ) {
      try {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch {}
    }
    return this.ctx;
  }

  _getOutputNode(ctx) {
    return this.masterOut || ctx.destination;
  }

  _connectWithPan(ctx, sourceNode, pan = 0) {
    const dest = this._getOutputNode(ctx);
    const clampedPan = Math.max(-0.75, Math.min(0.75, Number(pan) || 0));
    if (Math.abs(clampedPan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      try {
        const panner = ctx.createStereoPanner();
        if (panner.pan && typeof panner.pan.setValueAtTime === 'function') {
          panner.pan.setValueAtTime(clampedPan, ctx.currentTime || 0);
        } else if ('pan' in panner && typeof panner.pan === 'object' && panner.pan) {
          panner.pan.value = clampedPan;
        }
        sourceNode.connect(panner);
        panner.connect(dest);
        return;
      } catch {}
    }
    sourceNode.connect(dest);
  }

  _playFallbackTone(freqHz, durationSec = 0.22) {
    const api = this.api;
    if (this.muted || !api || typeof api.getFileSystemManager !== 'function') return;
    try {
      const key = `${Math.round(freqHz)}_${Math.round(durationSec * 100)}`;
      const fs = api.getFileSystemManager();
      let filePath = this.wavCache.get(key);
      if (filePath) {
        // LRU 刷新为最新使用
        this.wavCache.delete(key);
        this.wavCache.set(key, filePath);
      } else {
        // 超出 LRU 上限时淘汰最早的 WAV 临时文件，避免占满用户目录配额
        while (this.wavCache.size >= this.maxWavCache) {
          const oldestKey = this.wavCache.keys().next().value;
          const oldestPath = this.wavCache.get(oldestKey);
          this.wavCache.delete(oldestKey);
          if (oldestPath && typeof fs.unlinkSync === 'function') {
            try {
              fs.unlinkSync(oldestPath);
            } catch {}
          }
        }
        const baseDir = (api.env && api.env.USER_DATA_PATH) || '';
        filePath = `${baseDir}/ac_${key}.wav`;
        const b64 = encodeSineWavBase64(api, freqHz, durationSec);
        if (!b64) return;
        fs.writeFileSync(filePath, b64, 'base64');
        this.wavCache.set(key, filePath);
      }
      if (this.innerPool.length < 4 && typeof api.createInnerAudioContext === 'function') {
        this.innerPool.push(api.createInnerAudioContext({ useWebAudioImplement: false }));
      }
      if (this.innerPool.length === 0) return;
      const player = this.innerPool[this.poolCursor % this.innerPool.length];
      this.poolCursor++;
      player.stop();
      player.src = filePath;
      player.play();
    } catch {}
  }

  _playOsc(ctx, freq, startTime, timbre, vol = 0.16, dur = 0.48, pan = 0) {
    try {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      const g2 = ctx.createGain();

      const isPlucked = timbre === 'guzheng' || timbre === 'pipa' || timbre === 'harpsichord';
      osc.type = isPlucked ? 'sawtooth' : timbre === 'piano' ? 'triangle' : 'sine';
      osc2.type = timbre === 'musicbox' || timbre === 'chime' || timbre === 'celesta' ? 'sine' : 'triangle';

      osc.frequency.setValueAtTime(freq, startTime);
      const ratio = timbre === 'celesta' ? 4.0 : timbre === 'musicbox' ? 3.01 : 2;
      osc2.frequency.setValueAtTime(freq * ratio, startTime);

      const scaledVol = Math.max(0.002, vol * this.volume);
      g.gain.setValueAtTime(0.001, startTime);
      g.gain.linearRampToValueAtTime(scaledVol, startTime + 0.007);
      g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

      g2.gain.setValueAtTime(scaledVol * 0.22, startTime);
      g2.gain.exponentialRampToValueAtTime(0.001, startTime + dur * 0.55);

      if (isPlucked && typeof ctx.createBiquadFilter === 'function') {
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(Math.min(5400, freq * 6.5), startTime);
        lp.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.5), startTime + dur * 0.75);
        osc.connect(lp);
        lp.connect(g);
      } else {
        osc.connect(g);
      }
      osc2.connect(g2);
      g2.connect(g);
      this._connectWithPan(ctx, g, pan);

      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + dur + 0.03);
      osc2.stop(startTime + dur + 0.03);
    } catch {}
  }

  /** 🎧 听音复刻：单个清晰的乐句音（示范与玩家复刻共用） */
  playEchoNote(hz, timbre = 'harp', pan = 0, volMul = 1) {
    if (this.muted || !hz) return;
    const ctx = this._ensureCtx();
    if (!ctx) {
      this._playFallbackTone(hz, volMul < 0.6 ? 0.12 : 0.3);
      return;
    }
    const now = ctx.currentTime;
    const vol = Math.max(0.02, Math.min(0.26, 0.18 * volMul));
    this._playOsc(ctx, hz, now, timbre, vol, volMul < 0.6 ? 0.26 : 0.55, pan);
  }

  playMelodyNote(evt, isBlue = false) {
    if (this.muted || !evt) return;
    const ctx = this._ensureCtx();
    if (!ctx) {
      this._playFallbackTone(evt.melodyHz, 0.24);
      return;
    }
    const now = ctx.currentTime;
    const pan = Number(evt.pan) || 0;
    this._playOsc(ctx, evt.melodyHz, now, evt.timbre, isBlue ? 0.22 : 0.16, evt.tier >= 2 ? 0.55 : 0.42, pan);

    if (evt.harmonyHz && evt.harmonyHz.length > 0) {
      evt.harmonyHz.forEach((hz, idx) => {
        const spread = (idx - (evt.harmonyHz.length - 1) * 0.5) * 0.22;
        this._playOsc(ctx, hz, now + idx * 0.015, 'harp', idx === 0 ? 0.08 : 0.05, 0.65, pan * 0.5 + spread);
      });
    }
    if (evt.sparkleHz) {
      this._playOsc(ctx, evt.sparkleHz, now + 0.025, 'musicbox', 0.07, 0.45, -pan * 0.45);
    }
  }

  playVictoryCadence(cadenceNotes = []) {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx || !Array.isArray(cadenceNotes) || cadenceNotes.length === 0) {
      this.playVictory?.();
      return;
    }
    const now = ctx.currentTime;
    cadenceNotes.forEach((n, idx) => {
      const t = now + idx * 0.135;
      const isLast = Boolean(n.isFinal);
      const pan = ((idx % 3) - 1) * 0.18;
      this._playOsc(ctx, n.hz, t, n.timbre || 'harp', isLast ? 0.2 : 0.14, isLast ? 0.95 : 0.45, pan);
      if (n.chordHz && n.chordHz.length > 0) {
        n.chordHz.forEach((chz, ci) =>
          this._playOsc(ctx, chz, t + ci * 0.018, 'harp', 0.075, 0.95, (ci - 1) * 0.24)
        );
      }
    });
  }

  playConcertBeat(beatInBar = 0, chordMidi = [48, 55, 60], timbre = 'harp') {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isDownbeat = beatInBar === 0;
    // 清晰木鱼节拍点击（中高频，确保手机扬声器也能轻松踩拍！）
    this._playOsc(ctx, isDownbeat ? 880 : 640, now, 'piano', isDownbeat ? 0.085 : 0.048, 0.055, 0);
    if (isDownbeat && Array.isArray(chordMidi) && chordMidi.length > 0) {
      const bassHz = 440 * Math.pow(2, (chordMidi[0] - 69) / 12);
      this._playOsc(ctx, bassHz, now, timbre === 'pipa' ? 'guzheng' : 'harp', 0.085, 0.58, -0.18);
      if (chordMidi.length > 1) {
        const fifthHz = 440 * Math.pow(2, (chordMidi[1] - 69) / 12);
        this._playOsc(ctx, fifthHz, now + 0.015, 'harp', 0.045, 0.52, 0.18);
      }
    }
  }

  playSongPreview(song, options = {}) {
    if (this.muted || !song) return;
    const isFull = Boolean(options && options.full);
    if (isFull) {
      this.stopRecital();
    }
    const ctx = this._ensureCtx();
    const fullCount = isFull ? 16 : 5;
    const sample = song.algorithmic
      ? isFull
        ? [72, 74, 76, 79, 84, 81, 79, 76, 74, 76, 79, 81, 79, 76, 74, 72]
        : [72, 76, 79, 84, 79]
      : song.melody.slice(0, Math.min(fullCount, song.melody.length));
    if (!ctx) {
      this._playFallbackTone(440 * Math.pow(2, (sample[0] - 69) / 12), 0.28);
      return;
    }
    if (isFull) {
      const stepMs = Math.max(150, Math.min(230, Math.round((60000 / (song.bpm || 100)) * 0.36)));
      const chordSpan = song.chordSpan || 4;
      sample.forEach((m, i) => {
        const id = setTimeout(() => {
          const c = this._ensureCtx();
          if (!c) return;
          const t = c.currentTime;
          const pan = ((i % 5) - 2) * 0.14;
          const hz = 440 * Math.pow(2, (m - 69) / 12);
          this._playOsc(c, hz, t, song.timbre, 0.16, 0.56, pan);
          if (i % chordSpan === 0 && Array.isArray(song.chords) && song.chords.length > 0) {
            const chord = song.chords[Math.floor(i / chordSpan) % song.chords.length] || [];
            chord.forEach((cm, ci) => {
              this._playOsc(c, 440 * Math.pow(2, (cm - 69) / 12), t + ci * 0.015, 'harp', ci === 0 ? 0.07 : 0.045, 0.7, 0);
            });
          }
        }, i * stepMs);
        this._recitalTimers.push(id);
      });
      return;
    }
    const now = ctx.currentTime;
    sample.forEach((m, i) => {
      const pan = (i - 2) * 0.15;
      this._playOsc(ctx, 440 * Math.pow(2, (m - 69) / 12), now + i * 0.13, song.timbre, 0.15, 0.48, pan);
    });
  }

  /** 通关音乐盒回放：完整还原主旋律 + 华彩和声伴奏 + 狂想八度泛音 + 立体声像 */
  playRecital(recital, onDone = null) {
    this.stopRecital();
    if (this.muted || !recital || !recital.notes || recital.notes.length === 0) {
      onDone?.();
      return;
    }
    const stepMs = Math.max(130, Math.min(240, Math.round((60000 / (recital.bpm || 100)) * 0.36)));
    recital.notes.forEach((n, idx) => {
      const id = setTimeout(() => {
        const ctx = this._ensureCtx();
        if (!ctx) {
          this._playFallbackTone(n.melodyHz, 0.2);
          return;
        }
        const now = ctx.currentTime;
        const pan = Number(n.pan) || 0;
        const dur = (n.tier || 0) >= 2 ? 0.54 : 0.46;
        this._playOsc(ctx, n.melodyHz, now, n.timbre || recital.timbre, 0.15, dur, pan);
        if (Array.isArray(n.harmonyHz) && n.harmonyHz.length > 0) {
          n.harmonyHz.forEach((hz, hi) => {
            const spread = (hi - (n.harmonyHz.length - 1) * 0.5) * 0.2;
            this._playOsc(ctx, hz, now + hi * 0.015, 'harp', hi === 0 ? 0.072 : 0.048, 0.62, pan * 0.4 + spread);
          });
        }
        if (n.sparkleHz) {
          this._playOsc(ctx, n.sparkleHz, now + 0.022, 'musicbox', 0.062, 0.42, -pan * 0.45);
        }
      }, idx * stepMs);
      this._recitalTimers.push(id);
    });
    const endId = setTimeout(() => {
      this._recitalTimers = [];
      onDone?.();
    }, recital.notes.length * stepMs + 360);
    this._recitalTimers.push(endId);
  }

  stopRecital() {
    while (this._recitalTimers.length > 0) {
      clearTimeout(this._recitalTimers.pop());
    }
  }

  playShieldBreak() {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) {
      this._playFallbackTone(1318.5, 0.18);
      return;
    }
    const now = ctx.currentTime;
    [1318.5, 987.77, 783.99, 1567.98].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.032, 'celesta', 0.12, 0.32, (i - 1.5) * 0.25);
    });
  }

  playChimeWave() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.045, 'celesta', 0.12, 0.55, (i - 1.5) * 0.2);
    });
  }

  playChordBurst() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.04, 'harp', 0.13, 0.62, (i - 1.5) * 0.22);
    });
  }

  playUndo() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 523.25].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.055, 'harp', 0.1, 0.24, 0));
  }

  playBlocked() {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) {
      this._playFallbackTone(150, 0.12);
      return;
    }
    const now = ctx.currentTime;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(175, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);
      g.gain.setValueAtTime(Math.max(0.002, 0.2 * this.volume), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(g);
      this._connectWithPan(ctx, g, 0);
      osc.start(now);
      osc.stop(now + 0.14);
    } catch {}
  }

  playIceCrack(melted = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    (melted ? [1568, 2093, 2637] : [1760]).forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.035, 'musicbox', 0.09, 0.22, (i - 1) * 0.18);
    });
  }

  playKeyUnlock() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1318.5, 1760].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.055, 'chime', 0.11, 0.32, (i - 1) * 0.2);
    });
  }

  playBombTick(urgent = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    this._playOsc(ctx, urgent ? 940 : 660, ctx.currentTime, 'piano', 0.06, 0.06, 0);
  }

  playBombExplode() {
    this.playBlocked();
  }

  playReverse() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.05, 'harp', 0.11, 0.24, 0));
  }

  playHint() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.07, 'musicbox', 0.1, 0.3, 0));
  }

  playVictory() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.065, 'harp', 0.13, 0.55, (i - 2.5) * 0.16);
    });
  }

  playGameOver() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 349.23, 329.63, 261.63].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.1, 'piano', 0.11, 0.32, 0);
    });
  }
}
