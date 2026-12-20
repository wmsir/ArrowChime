/**
 * 《箭弦清音 · ArrowChime》高品质 Web Audio 多音色零版权合成器 v2.0
 * 内置：
 *  - 动态压缩器 + 温暖双抽头立体声混响总线 + 立体声声像定位 (StereoPannerNode)
 *  - 预分配可复用噪声缓冲（杜绝高速拨弦扫箭时的 GC 抖动）
 *  - 9 种乐器物理包络音色：竖琴(harp) / 古筝(guzheng) / 钢琴(piano) / 八音盒(musicbox) / 钟琴(chime) / 拇指琴(kalimba) / 琵琶(pipa) / 钢片琴(celesta) / 羽管键琴(harpsichord)
 *  - 铃音共鸣声波、和弦共鸣齐飞、撤回轻拨、通关音乐盒回放引擎 (playRecital)
 */

export class WebAudioMusicEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbInput = null;
    this.dryBus = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.volume = 0.9;
    this._iosUnlocked = false;
    this._recitalTimers = [];
    this._ambientNodes = null;
    this._ambientKey = '';
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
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
    if (this.muted) {
      this.stopRecital();
      this.stopAmbient();
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.02);
    }
  }

  /** 按当前曲目调性实时合成极轻柔低频五度环境铺底音（零音频文件包体，禅模式更温暖丰润） */
  startAmbient(song, opts = {}) {
    if (this.muted) {
      this.stopAmbient();
      return;
    }
    const ctx = this.ctx;
    // 严格守卫：仅当 AudioContext 已处于 running 态时才创建铺底振荡器，避免 suspended 态持续泄漏节点
    if (!ctx || ctx.state !== 'running') return;
    const rootMidi = (song && Array.isArray(song.chords) && song.chords[0] && song.chords[0][0]) || 48;
    const isZen = Boolean(opts && opts.isZen);
    const key = `${rootMidi}:${isZen ? 'z' : 'n'}`;
    if (this._ambientNodes && this._ambientKey === key) return;

    this.stopAmbient();
    try {
      const now = ctx.currentTime;
      const rootHz = 440 * Math.pow(2, (rootMidi - 69) / 12);
      const fifthHz = rootHz * 1.4983;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      const padGain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(rootHz, now);
      osc2.frequency.setValueAtTime(fifthHz, now);

      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(isZen ? 460 : 380, now);

      const targetVol = isZen ? 0.042 : 0.024;
      padGain.gain.setValueAtTime(0.0001, now);
      padGain.gain.linearRampToValueAtTime(targetVol, now + 0.85);

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(isZen ? 0.14 : 0.11, now);
      lfoGain.gain.setValueAtTime(targetVol * 0.28, now);
      lfo.connect(lfoGain);
      lfoGain.connect(padGain.gain);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.42, now);

      osc1.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(padGain);
      padGain.connect(this.dryBus);
      padGain.connect(this.reverbInput);

      osc1.start(now);
      osc2.start(now);
      lfo.start(now);

      this._ambientNodes = { osc1, osc2, lfo, lfoGain, lp, g2, padGain };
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

    let cleaned = false;
    const disconnectAll = () => {
      if (cleaned) return;
      cleaned = true;
      for (const n of [nodes.osc1, nodes.osc2, nodes.lfo, nodes.lfoGain, nodes.lp, nodes.g2, nodes.padGain]) {
        if (n && typeof n.disconnect === 'function') {
          try {
            n.disconnect();
          } catch {}
        }
      }
    };

    try {
      const ctx = this.ctx;
      const now = ctx ? ctx.currentTime : 0;
      if (nodes.padGain && ctx && ctx.state === 'running') {
        nodes.padGain.gain.cancelScheduledValues(now);
        nodes.padGain.gain.setValueAtTime(Math.max(0.0001, nodes.padGain.gain.value || 0.02), now);
        nodes.padGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
      }
      const stopAt = ctx && ctx.state === 'running' ? now + 0.22 : now;
      if (nodes.osc1) {
        nodes.osc1.onended = disconnectAll;
        nodes.osc1.stop(stopAt);
      }
      if (nodes.osc2) nodes.osc2.stop(stopAt);
      if (nodes.lfo) nodes.lfo.stop(stopAt);
      if (!ctx || ctx.state !== 'running') {
        disconnectAll();
      } else {
        setTimeout(disconnectAll, 280);
      }
    } catch {
      disconnectAll();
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
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** 来电中断或应用切回前台时稳健恢复 Web Audio 上下文（兼容 iOS WKWebView interrupted 态） */
  resumeIfNeeded() {
    if (this.muted || !this.ctx) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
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
    this.masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime);

    // 柔和双抽头厅堂混响延迟总线
    this.reverbInput = ctx.createGain();
    const d1 = ctx.createDelay(0.4);
    const d2 = ctx.createDelay(0.4);
    d1.delayTime.setValueAtTime(0.135, ctx.currentTime);
    d2.delayTime.setValueAtTime(0.215, ctx.currentTime);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, ctx.currentTime);

    const fb = ctx.createGain();
    fb.gain.setValueAtTime(0.23, ctx.currentTime);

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

    // 预生成 0.35s 复用噪声缓冲，消除高频连击/拨弦时的 GC 分配
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    this.noiseBuffer = buf;
  }

  _routeOutput(ctx, node, pan = 0) {
    if (Math.abs(pan) > 0.03 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.setValueAtTime(Math.max(-0.75, Math.min(0.75, pan)), ctx.currentTime);
      node.connect(panner);
      panner.connect(this.dryBus);
      panner.connect(this.reverbInput);
    } else {
      node.connect(this.dryBus);
      node.connect(this.reverbInput);
    }
  }

  /** 按音色演奏单个音符 */
  _playTimbreNote(ctx, freq, startTime, timbre, volume = 0.16, duration = 0.55, pan = 0) {
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, startTime);

    if (timbre === 'guzheng' || timbre === 'pipa') {
      const isPipa = timbre === 'pipa';
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc2.type = isPipa ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq * (isPipa ? 1.008 : 0.992), startTime);
      osc.frequency.exponentialRampToValueAtTime(freq, startTime + (isPipa ? 0.014 : 0.025));
      osc2.frequency.setValueAtTime(freq * (isPipa ? 2.0 : 2.0), startTime);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.Q.setValueAtTime(isPipa ? 3.4 : 2.6, startTime);
      lp.frequency.setValueAtTime(Math.min(7200, freq * (isPipa ? 9.0 : 7.5)), startTime);
      lp.frequency.exponentialRampToValueAtTime(
        Math.max(400, freq * (isPipa ? 1.25 : 1.4)),
        startTime + duration * (isPipa ? 0.6 : 0.85)
      );

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(isPipa ? 0.14 : 0.22, startTime);
      g2.gain.exponentialRampToValueAtTime(0.004, startTime + duration * 0.45);

      out.gain.linearRampToValueAtTime(volume * 0.9, startTime + 0.005);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * (isPipa ? 0.95 : 1.25));

      osc.connect(lp);
      osc2.connect(g2);
      g2.connect(lp);
      lp.connect(out);
      osc.start(startTime);
      osc2.start(startTime);
      osc.stop(startTime + duration * 1.3);
      osc2.stop(startTime + duration * 1.3);
    } else if (timbre === 'harpsichord') {
      // 巴洛克羽管键琴：清脆颗粒拨弦泛音
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, startTime);
      osc2.frequency.setValueAtTime(freq * 2, startTime);

      const bp = ctx.createBiquadFilter();
      bp.type = 'lowpass';
      bp.Q.setValueAtTime(1.8, startTime);
      bp.frequency.setValueAtTime(Math.min(6800, freq * 8.5), startTime);
      bp.frequency.exponentialRampToValueAtTime(Math.max(550, freq * 1.8), startTime + duration * 0.5);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.28, startTime);

      out.gain.linearRampToValueAtTime(volume * 0.82, startTime + 0.003);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * 0.88);

      osc1.connect(bp);
      osc2.connect(g2);
      g2.connect(bp);
      bp.connect(out);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration * 0.95);
      osc2.stop(startTime + duration * 0.95);
    } else if (timbre === 'piano') {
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
    } else if (timbre === 'musicbox' || timbre === 'chime' || timbre === 'celesta') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, startTime);
      const ratio = timbre === 'celesta' ? 4.0 : timbre === 'musicbox' ? 3.01 : 2.756;
      osc2.frequency.setValueAtTime(freq * ratio, startTime);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(timbre === 'celesta' ? 0.14 : timbre === 'musicbox' ? 0.16 : 0.2, startTime);
      g2.gain.exponentialRampToValueAtTime(0.002, startTime + duration * 0.6);

      out.gain.linearRampToValueAtTime(volume * 0.95, startTime + 0.004);
      out.gain.exponentialRampToValueAtTime(0.0008, startTime + duration * (timbre === 'celesta' ? 1.65 : 1.5));

      osc1.connect(out);
      osc2.connect(g2);
      g2.connect(out);
      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration * 1.7);
      osc2.stop(startTime + duration * 1.7);
    } else {
      // 竖琴(harp) / 拇指琴(kalimba)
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

    this._routeOutput(ctx, out, pan);
  }

  /** 🎧 听音复刻：单个清晰的乐句音（示范与玩家复刻共用，音色固定、无和声干扰） */
  playEchoNote(hz, timbre = 'harp', pan = 0, volMul = 1) {
    const ctx = this.ensureContext();
    if (!ctx || !hz) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.02, Math.min(0.26, 0.18 * volMul));
    this._playTimbreNote(ctx, hz, now, timbre, vol, volMul < 0.6 ? 0.28 : 0.62, pan);
    if (volMul >= 0.6) this._playTimbreNote(ctx, hz * 2, now + 0.01, 'celesta', vol * 0.22, 0.4, pan * 0.5);
  }

  /** 演奏连点成曲的旋律事件 */
  playMelodyNote(evt, isBlue = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = evt.pan || 0;

    const mainVol = isBlue ? 0.22 : 0.16 + evt.tier * 0.015;
    const mainDur = evt.tier >= 2 ? 0.62 : 0.45;
    this._playTimbreNote(ctx, evt.melodyHz, now, evt.timbre, mainVol, mainDur, pan);

    if (evt.harmonyHz && evt.harmonyHz.length > 0) {
      evt.harmonyHz.forEach((hz, idx) => {
        const padVol = idx === 0 ? 0.09 : 0.055;
        this._playTimbreNote(ctx, hz, now + idx * 0.014, 'harp', padVol, 0.78, pan * 0.4);
      });
    }

    if (evt.sparkleHz) {
      this._playTimbreNote(ctx, evt.sparkleHz, now + 0.025, 'musicbox', 0.075, 0.5, -pan * 0.5);
    }

    if (evt.pulsePerc) {
      this._playSoftPulse(ctx, now, evt.tier >= 3 ? 0.07 : 0.04);
    }

    this._playWhoosh(ctx, now, isBlue ? 0.095 : 0.036, isBlue ? 0.2 : 0.09, 760, isBlue ? 2400 : 1650);
  }

  /** 通关时自动补完未演奏完的乐句尾音并落回主和弦，让短关也有完整乐曲收束感！ */
  playVictoryCadence(cadenceNotes = []) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (!Array.isArray(cadenceNotes) || cadenceNotes.length === 0) {
      this.playVictory();
      return;
    }
    cadenceNotes.forEach((n, idx) => {
      const t = now + idx * 0.135;
      const isLast = Boolean(n.isFinal);
      this._playTimbreNote(ctx, n.hz, t, n.timbre || 'harp', isLast ? 0.2 : 0.15, isLast ? 1.15 : 0.52, (idx - 1) * 0.15);
      if (n.chordHz && n.chordHz.length > 0) {
        n.chordHz.forEach((chz, ci) => {
          this._playTimbreNote(ctx, chz, t + ci * 0.018, 'harp', 0.085, 1.25, (ci - 1) * 0.2);
        });
      }
      if (isLast) {
        this._playTimbreNote(ctx, n.hz * 2, t + 0.04, 'celesta', 0.07, 0.95, 0);
      }
    });
  }

  /** 音律乐章真节奏清晰轻伴奏（木鱼节拍器音轨 + 重拍低音和弦，手机外放清晰可辨！） */
  playConcertBeat(beatInBar = 0, chordMidi = [48, 55, 60], timbre = 'harp') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const isDownbeat = beatInBar === 0;
    // 清脆木鱼节拍点击音（中高频 880Hz / 640Hz，确保手机小扬声器清晰听拍）
    const click = ctx.createOscillator();
    const cg = ctx.createGain();
    click.type = 'triangle';
    click.frequency.setValueAtTime(isDownbeat ? 880 : 640, now);
    click.frequency.exponentialRampToValueAtTime(isDownbeat ? 520 : 420, now + 0.045);
    cg.gain.setValueAtTime(isDownbeat ? 0.085 : 0.048, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    click.connect(cg);
    cg.connect(this.dryBus);
    click.start(now);
    click.stop(now + 0.06);

    this._playSoftPulse(ctx, now, isDownbeat ? 0.075 : 0.038);
    if (isDownbeat && Array.isArray(chordMidi) && chordMidi.length > 0) {
      const bassHz = 440 * Math.pow(2, (chordMidi[0] - 69) / 12);
      const fifthHz = chordMidi.length > 1 ? 440 * Math.pow(2, (chordMidi[1] - 69) / 12) : null;
      this._playTimbreNote(ctx, bassHz, now, timbre === 'pipa' ? 'guzheng' : 'harp', 0.085, 0.72, -0.15);
      if (fifthHz) {
        this._playTimbreNote(ctx, fifthHz, now + 0.015, 'harp', 0.045, 0.65, 0.15);
      }
    }
  }

  /** 曲目试听（默认 5 音快听；full=true 演奏 16 音完整代表乐段 + 柔和伴奏） */
  playSongPreview(song, options = {}) {
    const ctx = this.ensureContext();
    if (!ctx || !song) return;
    const isFull = Boolean(options && options.full);
    if (isFull) {
      this.stopRecital();
      const sample = song.algorithmic
        ? [72, 74, 76, 79, 84, 81, 79, 76, 74, 76, 79, 81, 79, 76, 74, 72]
        : song.melody.slice(0, Math.min(16, song.melody.length));
      const stepMs = Math.max(150, Math.min(230, Math.round((60000 / (song.bpm || 100)) * 0.36)));
      const chordSpan = song.chordSpan || 4;
      sample.forEach((midi, i) => {
        const id = setTimeout(() => {
          const c = this.ensureContext();
          if (!c) return;
          const t = c.currentTime;
          const hz = 440 * Math.pow(2, (midi - 69) / 12);
          this._playTimbreNote(c, hz, t, song.timbre, 0.16, 0.58, ((i % 5) - 2) * 0.14);
          if (i % chordSpan === 0 && Array.isArray(song.chords) && song.chords.length > 0) {
            const chord = song.chords[Math.floor(i / chordSpan) % song.chords.length] || [];
            chord.forEach((cm, ci) => {
              this._playTimbreNote(
                c,
                440 * Math.pow(2, (cm - 69) / 12),
                t + ci * 0.015,
                'harp',
                ci === 0 ? 0.075 : 0.045,
                0.76,
                0
              );
            });
          }
        }, i * stepMs);
        this._recitalTimers.push(id);
      });
      return;
    }
    const now = ctx.currentTime;
    const sample = song.algorithmic ? [72, 76, 79, 84, 79] : song.melody.slice(0, 5);
    sample.forEach((midi, i) => {
      const hz = 440 * Math.pow(2, (midi - 69) / 12);
      this._playTimbreNote(ctx, hz, now + i * 0.135, song.timbre, 0.15, 0.55, (i - 2) * 0.18);
    });
  }

  /** 通关后回放本局所奏乐曲（音乐盒连奏安可！） */
  playRecital(recital, onProgress = null, onDone = null) {
    this.stopRecital();
    const ctx = this.ensureContext();
    if (!ctx || !recital || !recital.notes || recital.notes.length === 0) {
      onDone?.();
      return false;
    }

    const stepMs = Math.max(125, Math.min(240, Math.round((60000 / (recital.bpm || 100)) * 0.36)));
    const notes = recital.notes;

    notes.forEach((n, idx) => {
      const id = setTimeout(() => {
        const c = this.ensureContext();
        if (!c) return;
        const now = c.currentTime;
        this._playTimbreNote(c, n.melodyHz, now, n.timbre || recital.timbre, 0.16, 0.56, n.pan || 0);
        if (n.harmonyHz && n.harmonyHz.length > 0 && idx % 2 === 0) {
          n.harmonyHz.forEach((hz, hi) => {
            this._playTimbreNote(c, hz, now + hi * 0.015, 'harp', hi === 0 ? 0.075 : 0.045, 0.72, 0);
          });
        }
        if (n.sparkleHz) {
          this._playTimbreNote(c, n.sparkleHz, now + 0.02, 'celesta', 0.06, 0.45, -(n.pan || 0) * 0.5);
        }
        onProgress?.(idx + 1, notes.length);
      }, idx * stepMs);
      this._recitalTimers.push(id);
    });

    const endId = setTimeout(() => {
      this._recitalTimers = [];
      onDone?.();
    }, notes.length * stepMs + 420);
    this._recitalTimers.push(endId);
    return true;
  }

  stopRecital() {
    while (this._recitalTimers.length > 0) {
      clearTimeout(this._recitalTimers.pop());
    }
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
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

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
    src.stop(startTime + Math.min(dur, 0.34));
  }

  playChimeWave() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.045, 'celesta', 0.13, 0.65, (i - 2) * 0.25);
    });
  }

  playChordBurst() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.035, 'harp', 0.14, 0.72, (i - 2) * 0.28);
    });
  }

  playUndo() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 523.25].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.055, 'harp', 0.11, 0.24);
    });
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
      this._playTimbreNote(ctx, f, now + i * 0.065, 'harp', 0.14, 0.65, (i - 2.5) * 0.18);
    });
  }

  playShieldBreak() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // 晶莹清音圣盾抵挡音效：清脆高音玻璃共鸣 + 温暖五度回响
    [1318.51, 987.77, 1567.98].forEach((f, i) => {
      this._playTimbreNote(ctx, f, now + i * 0.032, 'celesta', 0.14, 0.42, (i - 1) * 0.25);
    });
    this._playSoftPulse(ctx, now, 0.09);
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
