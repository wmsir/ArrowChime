/**
 * 微信小程序双引擎零版权音律合成器 v2.0
 *  1. 优先使用微信官方 wx.createWebAudioContext() 实时物理合成 10 首零版权名曲 + 9 种音色 + 速度触发和声
 *  2. 自动降级：若旧版微信不支持 WebAudioContext，则使用纯 JS 实时编码 16-bit PCM WAV 并通过 InnerAudioContext 池播放
 */

function encodeSineWavBase64(freqHz, durationSec = 0.24, sampleRate = 16000) {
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
  return wx.arrayBufferToBase64(buf);
}

export class MiniProgramAudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.9;
    this.useWebAudio = typeof wx !== 'undefined' && typeof wx.createWebAudioContext === 'function';
    this.wavCache = new Map();
    this._maxWavCache = 32;
    this.innerPool = [];
    this.poolCursor = 0;
    this._recitalTimers = [];
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.muted) this.stopRecital();
  }

  _ensureCtx() {
    if (this.muted || !this.useWebAudio) return null;
    if (!this.ctx) {
      try {
        this.ctx = wx.createWebAudioContext();
      } catch {
        this.useWebAudio = false;
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  resume() {
    if (this.muted || !this.ctx) return;
    try {
      if ((this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') && typeof this.ctx.resume === 'function') {
        this.ctx.resume();
      }
    } catch {}
  }

  destroy() {
    this.stopRecital();
    while (this.innerPool.length > 0) {
      const player = this.innerPool.pop();
      try {
        player.stop?.();
        player.destroy?.();
      } catch {}
    }
    try {
      const fs = typeof wx !== 'undefined' && wx.getFileSystemManager ? wx.getFileSystemManager() : null;
      if (fs && typeof fs.unlinkSync === 'function') {
        for (const filePath of this.wavCache.values()) {
          try {
            fs.unlinkSync(filePath);
          } catch {}
        }
      }
    } catch {}
    this.wavCache.clear();
    if (this.ctx) {
      try {
        this.ctx.close?.();
      } catch {}
      this.ctx = null;
    }
  }

  _playFallbackTone(freqHz, durationSec = 0.22) {
    if (this.muted || typeof wx === 'undefined' || !wx.getFileSystemManager) return;
    try {
      const key = `${Math.round(freqHz)}_${Math.round(durationSec * 100)}`;
      let filePath = this.wavCache.get(key);
      if (filePath) {
        // LRU 命中刷新顺序
        this.wavCache.delete(key);
        this.wavCache.set(key, filePath);
      } else {
        const fs = wx.getFileSystemManager();
        while (this.wavCache.size >= this._maxWavCache) {
          const oldestKey = this.wavCache.keys().next().value;
          const oldestPath = this.wavCache.get(oldestKey);
          this.wavCache.delete(oldestKey);
          if (oldestPath && typeof fs.unlinkSync === 'function') {
            try {
              fs.unlinkSync(oldestPath);
            } catch {}
          }
        }
        filePath = `${wx.env.USER_DATA_PATH}/ac_${key}.wav`;
        const b64 = encodeSineWavBase64(freqHz, durationSec);
        fs.writeFileSync(filePath, b64, 'base64');
        this.wavCache.set(key, filePath);
      }
      if (this.innerPool.length < 4) {
        this.innerPool.push(wx.createInnerAudioContext({ useWebAudioImplement: false }));
      }
      const player = this.innerPool[this.poolCursor % this.innerPool.length];
      this.poolCursor++;
      player.stop();
      player.src = filePath;
      player.play();
    } catch {}
  }

  _playOsc(ctx, freq, startTime, timbre, vol = 0.16, dur = 0.48) {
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
      g.connect(ctx.destination);

      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + dur + 0.03);
      osc2.stop(startTime + dur + 0.03);
    } catch {}
  }

  playMelodyNote(evt, isBlue = false) {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) {
      this._playFallbackTone(evt.melodyHz, 0.24);
      return;
    }
    const now = ctx.currentTime;
    this._playOsc(ctx, evt.melodyHz, now, evt.timbre, isBlue ? 0.22 : 0.16, evt.tier >= 2 ? 0.55 : 0.42);

    if (evt.harmonyHz && evt.harmonyHz.length > 0) {
      evt.harmonyHz.forEach((hz, idx) => {
        this._playOsc(ctx, hz, now + idx * 0.015, 'harp', idx === 0 ? 0.08 : 0.05, 0.65);
      });
    }
    if (evt.sparkleHz) {
      this._playOsc(ctx, evt.sparkleHz, now + 0.025, 'musicbox', 0.07, 0.45);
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
      this._playOsc(ctx, n.hz, t, n.timbre || 'harp', isLast ? 0.2 : 0.14, isLast ? 0.95 : 0.45);
      if (n.chordHz && n.chordHz.length > 0) {
        n.chordHz.forEach((chz, ci) => this._playOsc(ctx, chz, t + ci * 0.018, 'harp', 0.075, 0.95));
      }
    });
  }

  playConcertBeat(beatInBar = 0, chordMidi = [48, 55, 60], timbre = 'harp') {
    if (this.muted) return;
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isDownbeat = beatInBar === 0;
    this._playOsc(ctx, isDownbeat ? 880 : 640, now, 'piano', isDownbeat ? 0.085 : 0.048, 0.055);
    if (isDownbeat && Array.isArray(chordMidi) && chordMidi.length > 0) {
      const bassHz = 440 * Math.pow(2, (chordMidi[0] - 69) / 12);
      this._playOsc(ctx, bassHz, now, timbre === 'pipa' ? 'guzheng' : 'harp', 0.085, 0.58);
    }
  }

  playSongPreview(song) {
    if (this.muted || !song) return;
    const ctx = this._ensureCtx();
    const sample = song.algorithmic ? [72, 76, 79, 84, 79] : song.melody.slice(0, 5);
    if (!ctx) {
      this._playFallbackTone(440 * Math.pow(2, (sample[0] - 69) / 12), 0.28);
      return;
    }
    const now = ctx.currentTime;
    sample.forEach((m, i) => {
      this._playOsc(ctx, 440 * Math.pow(2, (m - 69) / 12), now + i * 0.13, song.timbre, 0.15, 0.48);
    });
  }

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
        this._playOsc(ctx, n.melodyHz, ctx.currentTime, n.timbre || recital.timbre, 0.15, 0.48);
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

  playChimeWave() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.045, 'celesta', 0.12, 0.55);
    });
  }

  playChordBurst() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.04, 'harp', 0.13, 0.62);
    });
  }

  playUndo() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 523.25].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.055, 'harp', 0.1, 0.24));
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
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } catch {}
  }

  playIceCrack(melted = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    (melted ? [1568, 2093, 2637] : [1760]).forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.035, 'musicbox', 0.09, 0.22);
    });
  }

  playKeyUnlock() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1318.5, 1760].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.055, 'chime', 0.11, 0.32));
  }

  playBombTick(urgent = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    this._playOsc(ctx, urgent ? 940 : 660, ctx.currentTime, 'piano', 0.06, 0.06);
  }

  playBombExplode() {
    this.playBlocked();
  }

  playReverse() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.05, 'harp', 0.11, 0.24));
  }

  playHint() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => this._playOsc(ctx, f, now + i * 0.07, 'musicbox', 0.1, 0.3));
  }

  playVictory() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.065, 'harp', 0.13, 0.55);
    });
  }

  playGameOver() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392, 349.23, 329.63, 261.63].forEach((f, i) => {
      this._playOsc(ctx, f, now + i * 0.1, 'piano', 0.11, 0.32);
    });
  }
}
