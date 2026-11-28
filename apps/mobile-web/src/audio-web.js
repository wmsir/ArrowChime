/**
 * 《箭弦清音 · ArrowChime》高品质 Web Audio 多音色零版权合成器
 * 内置：
 *  - 动态压缩器 + 温暖双抽头立体声混响总线（高速连点 8 次/秒也不破音！）
 *  - 6 种乐器物理包络音色：竖琴(harp) / 古筝(guzheng) / 钢琴(piano) / 八音盒(musicbox) / 钟琴(chime) / 拇指琴(kalimba)
 *  - 速度响应双声部伴奏和弦、八度泛音与轻快律动
 */

export class WebAudioMusicEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbInput = null;
    this.muted = false;
    this._iosUnlocked = false;
  }

  /** iOS Safari / WKWebView 需在首次 touchstart 内同步播放静音 1-sample 缓冲解锁音频 */
  unlockIOS() {
    const ctx = this.ensureContext();
    if (!ctx || this._iosUnlocked) return;
    try {
      const buf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.start(0);
      this._iosUnlocked = true;
    } catch {}
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this._buildMasterBus();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _buildMasterBus() {
    const ctx = this.ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-14, ctx.currentTime);
    comp.knee.setValueAtTime(18, ctx.currentTime);
    comp.ratio.setValueAtTime(4, ctx.currentTime);
    comp.attack.setValueAtTime(0.006, ctx.currentTime);
    comp.release.setValueAtTime(0.18, ctx.currentTime);

    this.masterGain = ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : 0.9, ctx.currentTime);

    // 柔和双抽头厅堂混响延迟总线（极低 CPU 消耗，音色瞬间有空气感！）
    this.reverbInput = ctx.createGain();
    const d1 = ctx.createDelay(0.4);
    const d2 = ctx.createDelay(0.4);
    d1.delayTime.setValueAtTime(0.135, ctx.currentTime);
    d2.delayTime.setValueAtTime(0.215, ctx.currentTime);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2500, ctx.currentTime);

    const fb = ctx.createGain();
    fb.gain.setValueAtTime(0.22, ctx.currentTime);

    const wetGain = ctx.createGain();
    wetGain.gain.setValueAtTime(0.26, ctx.currentTime);

    this.reverbInput.connect(d1);
    d1.connect(d2);
    d2.connect(lp);
    lp.connect(fb);
    fb.connect(d1);
    lp.connect(wetGain);
    wetGain.connect(comp);

    comp.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);
    this.dryBus = comp;
  }

  /** 按音色演奏单个音符 */
  _playTimbreNote(ctx, freq, startTime, timbre, volume = 0.16, duration = 0.55) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, startTime);

    if (timbre === 'guzheng') {
      // 古筝拨弦：清亮锯齿波+三角波经低通快速滑落 + 微微滑音起音
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(freq * 0.992, startTime);
      osc.frequency.exponentialRampToValueAtTime(freq, startTime + 0.025);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(2.6, startTime);
      lp.frequency.setValueAtTime(Math.min(6200, freq * 7.5), startTime);
      lp.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 1.4), startTime + duration * 0.85);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.22, startTime);

      out.gain.linearRampToValueAtTime(volume * 0.9, startTime + 0.006);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * 1.25);

      osc.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(out);
      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + duration * 1.3);
      osc2.stop(startTime + duration * 1.3);
    } else if (timbre === 'piano') {
      // 温暖立式钢琴：基音 + 二次/三次泛音 + 轻脆琴槌起音
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc3.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);
      osc3.frequency.setValueAtTime(freq * 3, startTime);

      const g2 = ctx.createGain();
      const g3 = ctx.createGain();
      g2.gain.setValueAtTime(0.32, startTime);
      g2.gain.exponentialRampToValueAtTime(0.01, startTime + duration * 0.7);
      g3.gain.setValueAtTime(0.11, startTime);
      g3.gain.exponentialRampToValueAtTime(0.005, startTime + duration * 0.35);

      out.gain.linearRampToValueAtTime(volume, startTime + 0.005);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * 1.35);

      osc1.connect(out);
      osc2.connect(g2);
      g2.connect(out);
      osc3.connect(g3);
      g3.connect(out);

      osc1.start(startTime);
      osc2.start(startTime);
      osc3.start(startTime);
      osc1.stop(startTime + duration * 1.4);
      osc2.stop(startTime + duration * 1.4);
      osc3.stop(startTime + duration * 1.4);
    } else if (timbre === 'musicbox' || timbre === 'chime') {
      // 星空八音盒 / 璀璨钟琴：晶莹高次泛音
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * (timbre === 'musicbox' ? 3.01 : 2.756), startTime);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(timbre === 'musicbox' ? 0.16 : 0.2, startTime);
      g2.gain.exponentialRampToValueAtTime(0.002, startTime + duration * 0.65);

      out.gain.linearRampToValueAtTime(volume * 0.95, startTime + 0.004);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * 1.5);

      osc1.connect(out);
      osc2.connect(g2);
      g2.connect(out);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration * 1.55);
      osc2.stop(startTime + duration * 1.55);
    } else {
      // 竖琴(harp) / 拇指琴(kalimba)：清润柔和泛音
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(timbre === 'harp' ? 0.24 : 0.18, startTime);
      g2.gain.exponentialRampToValueAtTime(0.005, startTime + duration * 0.5);

      out.gain.linearRampToValueAtTime(volume, startTime + 0.007);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * 1.25);

      osc1.connect(out);
      osc2.connect(g2);
      g2.connect(out);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration * 1.3);
      osc2.stop(startTime + duration * 1.3);
    }

    out.connect(this.dryBus);
    out.connect(this.reverbInput);
  }

  /** 演奏连点成曲的旋律事件（主音 + 速度触发的和弦伴奏 + 泛音 + 轻快律动） */
  playMelodyNote(evt, isBlue = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const mainVol = isBlue ? 0.22 : 0.16 + evt.tier * 0.015;
    const mainDur = evt.tier >= 2 ? 0.62 : 0.45;
    this._playTimbreNote(ctx, evt.melodyHz, now, evt.timbre, mainVol, mainDur);

    // 速度达标时织入左手低音与温暖和弦伴奏！
    if (evt.harmonyHz && evt.harmonyHz.length > 0) {
      evt.harmonyHz.forEach((hz, idx) => {
        const padVol = idx === 0 ? 0.09 : 0.055;
        this._playTimbreNote(ctx, hz, now + idx * 0.014, 'harp', padVol, 0.78);
      });
    }

    // 音律狂想模式叠加晶莹高八度星光音
    if (evt.sparkleHz) {
      this._playTimbreNote(ctx, evt.sparkleHz, now + 0.025, 'musicbox', 0.075, 0.5);
    }

    // 柔和律动击拍
    if (evt.pulsePerc) {
      this._playSoftPulse(ctx, now, evt.tier >= 3 ? 0.07 : 0.04);
    }

    // 轻盈滑出风声
    this._playWhoosh(ctx, now, isBlue ? 0.1 : 0.04, isBlue ? 0.22 : 0.095, 760, isBlue ? 2400 : 1650);
  }

  /** 曲目试听（选歌面板一键试听 4 音和声） */
  playSongPreview(song) {
    const ctx = this.ensureContext();
    if (!ctx || !song) return;
    const now = ctx.currentTime;
    const sample = song.algorithmic ? [72, 76, 79, 84] : song.melody.slice(0, 4);
    sample.forEach((midi, i) => {
      const hz = 440 * Math.pow(2, (midi - 69) / 12);
      this._playTimbreNote(ctx, hz, now + i * 0.13, song.timbre, 0.15, 0.55);
    });
  }

  _playSoftPulse(ctx, startTime, vol) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, startTime);
    osc.frequency.exponentialRampToValueAtTime(52, startTime + 0.065);
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.075);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(startTime);
    osc.stop(startTime + 0.08);
  }

  _playWhoosh(ctx, startTime, vol, dur, fStart, fEnd) {
    const sampleRate = ctx.sampleRate;
    const len = Math.floor(sampleRate * dur);
    const buf = ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.8, startTime);
    filter.frequency.setValueAtTime(fStart, startTime);
    filter.frequency.exponentialRampToValueAtTime(fEnd, startTime + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.dryBus);
    src.start(startTime);
  }

  playBlocked() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(175, now);
    osc.frequency.exponentialRampToValueAtTime(68, now + 0.11);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playIceCrack(melted = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = melted ? [1568, 2093, 2637] : [1760];
    notes.forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.035, 'musicbox', melted ? 0.1 : 0.06, 0.25);
    });
  }

  playKeyUnlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [880, 1318.5, 1760].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.055, 'chime', 0.12, 0.35);
    });
  }

  playBombTick(urgent = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(urgent ? 940 : 660, now);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  playBombExplode() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.28);
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(now);
    osc.stop(now + 0.32);
    this._playWhoosh(ctx, now, 0.18, 0.26, 380, 120);
  }

  playReverse() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99, 659.25].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.045, 'harp', 0.11, 0.22);
    });
  }

  playHint() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 987.77].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.07, 'musicbox', 0.1, 0.35);
    });
  }

  playVictory() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.065, 'harp', 0.14, 0.65);
    });
  }

  playGameOver() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [392.0, 349.23, 329.63, 261.63].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.11, 'piano', 0.12, 0.38);
    });
  }
}
