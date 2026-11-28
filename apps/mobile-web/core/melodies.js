/**
 * 《箭弦清音 · ArrowChime》零版权交互式旋律引擎
 *
 * 精选 5 首全球公版经典名曲（已过版权保护期，零版权风险）+ 1 首 100% 算法即兴原创五声治愈曲：
 *  1. 卡农 · D大调清泉（帕赫贝尔 1680，公版）
 *  2. 茉莉花 · 江南古筝（中国传统民歌，公版）
 *  3. 致爱丽丝 · 灵动钢琴（贝多芬 1810，公版）
 *  4. 星空小星星 · 梦幻八音盒（莫扎特/法国民谣，公版）
 *  5. 欢乐颂 · 璀璨钟琴（贝多芬 1824，公版）
 *  6. 云端箭弦 · 算法即兴（原创和声马尔可夫作曲，每次快速连点都生成悦耳新乐句！）
 *
 * 速度响应机制：
 *  - 慢速单点（间隔 > 1.1s）：清脆独奏单音，专注思考不吵闹
 *  - 流畅连点（2+ 连击 / 间隔 ≤ 1.1s）：推进曲目主旋律 + 飘出音符粒子
 *  - 高速连点（4+ 连击 且均速 ≤ 0.72s）：解锁【华彩和声】左手低音与三和弦伴奏！
 *  - 极速狂想（8+ 连击 且均速 ≤ 0.52s）：解锁【音律狂想】八度钟琴泛音 + 轻快律动 + 乐句光环！
 */

/** MIDI 音符号转赫兹频率（A4 = 69 -> 440Hz） */
export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 每首曲目定义：
 *  - melody: MIDI 音符序列
 *  - chords: 按小节（每 chordSpan 个音符切换 1 组和弦）对应的伴奏低音与和弦音（MIDI 数组）
 */
export const SONGS = [
  {
    id: 'canon',
    name: '卡农 · D大调清泉',
    shortName: '卡农清泉',
    origin: '帕赫贝尔（1680 · 零版权公版）',
    timbre: 'harp',
    accentColor: '#3B82F6',
    chordSpan: 4,
    melody: [
      // 经典下行主题 + 分解卡农华彩
      78, 76, 74, 73, 71, 69, 71, 73,
      74, 73, 71, 69, 67, 66, 67, 64,
      62, 66, 69, 67, 66, 62, 66, 64,
      62, 59, 62, 69, 67, 71, 69, 67,
      78, 74, 76, 73, 74, 78, 81, 69,
      71, 67, 69, 66, 62, 74, 74, 73,
    ],
    chords: [
      [50, 57, 62], // D
      [45, 52, 57], // A
      [47, 54, 59], // Bm
      [42, 49, 54], // F#m
      [43, 50, 55], // G
      [50, 57, 62], // D
      [43, 50, 55], // G
      [45, 52, 57], // A
    ],
  },
  {
    id: 'jasmine',
    name: '茉莉花 · 江南古筝',
    shortName: '茉莉古筝',
    origin: '中国传统民歌（零版权公版）',
    timbre: 'guzheng',
    accentColor: '#10B981',
    chordSpan: 4,
    melody: [
      // 好一朵美丽的茉莉花（C大调五声清雅版）
      76, 76, 79, 81, 84, 84, 81, 79,
      79, 81, 79, 76, 76, 79, 81, 84,
      84, 81, 79, 79, 81, 79, 79, 79,
      79, 76, 79, 81, 81, 79, 76, 74,
      76, 79, 76, 74, 72, 72, 74, 76,
      74, 72, 74, 76, 79, 81, 79, 76,
      74, 72, 74, 76, 79, 76, 74, 72,
    ],
    chords: [
      [48, 55, 60], // C
      [53, 57, 60], // F
      [55, 62, 67], // Gsus
      [48, 55, 64], // C
      [45, 52, 60], // Am
      [50, 57, 62], // Dm
      [55, 60, 62], // G5
      [48, 55, 60], // C
    ],
  },
  {
    id: 'elise',
    name: '致爱丽丝 · 灵动钢琴',
    shortName: '致爱丽丝',
    origin: '贝多芬（1810 · 零版权公版）',
    timbre: 'piano',
    accentColor: '#8B5CF6',
    chordSpan: 6,
    melody: [
      76, 75, 76, 75, 76, 71, 74, 72, 69,
      60, 64, 69, 71, 64, 68, 71, 72, 64,
      76, 75, 76, 75, 76, 71, 74, 72, 69,
      60, 64, 69, 71, 64, 72, 71, 69,
      71, 72, 74, 76, 67, 77, 76, 74, 65,
      76, 74, 72, 64, 74, 72, 71,
    ],
    chords: [
      [45, 52, 57], // Am
      [40, 47, 52], // E
      [45, 52, 57], // Am
      [48, 55, 60], // C
      [43, 50, 55], // G
      [45, 52, 57], // Am
      [41, 48, 53], // F
      [40, 47, 52], // E
    ],
  },
  {
    id: 'twinkle',
    name: '星空小星星 · 梦幻八音盒',
    shortName: '星空八音盒',
    origin: '莫扎特变奏（1781 · 零版权公版）',
    timbre: 'musicbox',
    accentColor: '#0EA5E9',
    chordSpan: 4,
    melody: [
      72, 72, 79, 79, 81, 81, 79, 77,
      77, 76, 76, 74, 74, 72, 79, 79,
      77, 77, 76, 76, 74, 79, 79, 77,
      77, 76, 76, 74, 72, 74, 76, 77,
      79, 81, 79, 77, 76, 74, 72, 76,
      79, 84, 83, 81, 79, 77, 76, 74, 72,
    ],
    chords: [
      [48, 55, 60], // C
      [53, 57, 60], // F
      [48, 55, 60], // C
      [43, 50, 55], // G
      [48, 55, 60], // C
      [53, 57, 60], // F
      [43, 50, 55], // G
      [48, 55, 60], // C
    ],
  },
  {
    id: 'ode',
    name: '欢乐颂 · 璀璨钟琴',
    shortName: '欢乐颂',
    origin: '贝多芬（1824 · 零版权公版）',
    timbre: 'chime',
    accentColor: '#F59E0B',
    chordSpan: 4,
    melody: [
      76, 76, 77, 79, 79, 77, 76, 74,
      72, 72, 74, 76, 76, 74, 74, 76,
      76, 77, 79, 79, 77, 76, 74, 72,
      72, 74, 76, 74, 72, 72, 74, 74,
      76, 72, 74, 76, 77, 76, 72, 74,
      76, 77, 76, 74, 72, 74, 67, 76,
      76, 77, 79, 79, 77, 76, 74, 72,
      72, 74, 76, 74, 72, 72,
    ],
    chords: [
      [48, 55, 60], // C
      [43, 50, 55], // G
      [45, 52, 57], // Am
      [48, 55, 60], // C
      [53, 57, 60], // F
      [48, 55, 60], // C
      [43, 50, 55], // G
      [48, 55, 60], // C
    ],
  },
  {
    id: 'improv',
    name: '云端箭弦 · 算法即兴曲',
    shortName: '算法即兴',
    origin: '原创五声和声算法（100% 原创零版权）',
    timbre: 'kalimba',
    accentColor: '#EC4899',
    chordSpan: 4,
    algorithmic: true,
    // C大调九和弦疗愈进行：Cmaj9 -> G6 -> Am7 -> Fmaj9 -> Em7 -> Am7 -> Dm9 -> G13
    chords: [
      [48, 55, 62], // Cmaj9
      [43, 50, 59], // G6
      [45, 52, 60], // Am7
      [41, 48, 57], // Fmaj9
      [40, 47, 55], // Em7
      [45, 52, 60], // Am7
      [50, 57, 64], // Dm9
      [43, 50, 57], // G13
    ],
    // 每组和弦对应的安全悦耳高音五声池
    scalePools: [
      [72, 74, 76, 79, 84],
      [71, 74, 76, 79, 83],
      [72, 76, 79, 81, 84],
      [72, 74, 76, 79, 81],
      [71, 74, 76, 79, 83],
      [72, 76, 79, 81, 84],
      [74, 76, 79, 81, 86],
      [74, 76, 79, 83, 86],
    ],
  },
];

const NOTE_GLYPHS = ['♪', '♫', '♩', '♬'];
const NOTE_COLORS = ['#3B82F6', '#8B5CF6', '#EC4899', '#10B981', '#F59E0B', '#06B6D4'];

export const ENSEMBLE_LABELS = [
  '清音独奏',
  '旋律流淌',
  '华彩和声',
  '音律狂想',
];

/**
 * 速度感知旋律指挥官：
 * 每次成功飞出箭头时调用 nextEvent(nowSec, combo)，自动计算：
 *  - 当前演奏曲目与音色
 *  - 主音 MIDI / 频率
 *  - 根据连点手速自动生成的和弦伴奏音、八度泛音与律动脉冲
 *  - 视觉音符符号、颜色与当前合奏等级 (0..3)
 */
export class MelodyDirector {
  constructor() {
    this.mode = 'auto'; // 'auto' | song.id
    this.songIndex = 0;
    this.noteCursor = 0;
    this.recentTaps = []; // 最近 6 次有效点击时间戳（秒）
    this.lastImprovNote = 76;
    this.improvState = 1337;
    this.ensembleTier = 0; // 0: 独奏, 1: 旋律, 2: 华彩和声, 3: 音律狂想
    this.tapsPerSec = 0;
  }

  getSongList() {
    return SONGS;
  }

  getCurrentSong() {
    if (this.mode !== 'auto') {
      const found = SONGS.find((s) => s.id === this.mode);
      if (found) return found;
    }
    return SONGS[this.songIndex % SONGS.length];
  }

  setSongMode(modeId) {
    this.mode = modeId || 'auto';
    if (modeId && modeId !== 'auto') {
      const idx = SONGS.findIndex((s) => s.id === modeId);
      if (idx >= 0) this.songIndex = idx;
    }
    this.noteCursor = 0;
    return this.getCurrentSong();
  }

  cycleSong() {
    if (this.mode === 'auto') {
      this.songIndex = (this.songIndex + 1) % SONGS.length;
      this.mode = SONGS[this.songIndex].id;
    } else {
      const idx = SONGS.findIndex((s) => s.id === this.mode);
      if (idx === SONGS.length - 1) {
        this.mode = 'auto';
      } else {
        this.songIndex = (idx + 1) % SONGS.length;
        this.mode = SONGS[this.songIndex].id;
      }
    }
    this.noteCursor = 0;
    return { mode: this.mode, song: this.getCurrentSong() };
  }

  /** 进入新关卡时自然轮换曲目（auto 模式下按关号确定性配曲） */
  onLevelStart(levelNum = 1) {
    if (this.mode === 'auto') {
      this.songIndex = Math.max(0, (levelNum - 1) % SONGS.length);
    }
    this.noteCursor = 0;
    this.recentTaps = [];
    this.ensembleTier = 0;
    this.tapsPerSec = 0;
    this.improvState = (levelNum * 2654435761) >>> 0;
  }

  onMistake() {
    this.recentTaps = [];
    this.ensembleTier = 0;
    this.tapsPerSec = 0;
  }

  /** 轻量确定性随机数（用于算法即兴曲） */
  _nextImprovRand() {
    let x = this.improvState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.improvState = x >>> 0;
    return (this.improvState % 10000) / 10000;
  }

  /** 根据点击速度与连击数返回本次演奏事件 */
  nextEvent(nowSec, combo = 1, isBlue = false) {
    const song = this.getCurrentSong();

    // 维护最近 6 次点击窗口，计算手速
    this.recentTaps.push(nowSec);
    if (this.recentTaps.length > 6) this.recentTaps.shift();

    // 若停顿超过 2.6 秒，手速回落但乐句柔和重启
    const prevTap = this.recentTaps.length >= 2 ? this.recentTaps[this.recentTaps.length - 2] : nowSec - 9;
    const delta = nowSec - prevTap;
    if (delta > 2.6) {
      this.recentTaps = [nowSec];
    }

    let avgInterval = 1.5;
    if (this.recentTaps.length >= 2) {
      const span = this.recentTaps[this.recentTaps.length - 1] - this.recentTaps[0];
      avgInterval = Math.max(0.08, span / (this.recentTaps.length - 1));
    }
    this.tapsPerSec = avgInterval < 2.2 ? Math.min(9.9, 1 / avgInterval) : 0;

    // 速度 + 连击双维度评定合奏层次
    let tier = 0;
    if (combo >= 8 && avgInterval <= 0.56) {
      tier = 3; // 音律狂想！
    } else if ((combo >= 4 && avgInterval <= 0.78) || (combo >= 6 && avgInterval <= 0.95)) {
      tier = 2; // 华彩和声！
    } else if (combo >= 2 || delta <= 1.15) {
      tier = 1; // 旋律流淌
    }
    if (isBlue) tier = Math.max(tier, 2);
    this.ensembleTier = tier;

    // 选取本次音符与对应和弦
    const step = this.noteCursor++;
    const chordIdx = Math.floor(step / song.chordSpan) % song.chords.length;
    const chordMidi = song.chords[chordIdx];
    const beatInBar = step % song.chordSpan;
    const isPhrasePeak = step > 0 && step % (song.chordSpan * 2) === 0;

    let melodyMidi;
    if (song.algorithmic) {
      // 原创和声马尔可夫即兴：每小节第 1 拍落在稳定和弦主音，其余音优先邻近级进，保证如行云流水般好听！
      const pool = song.scalePools[chordIdx];
      if (beatInBar === 0) {
        melodyMidi = pool[this._nextImprovRand() < 0.55 ? 0 : 2];
      } else {
        // 偏向距离上一音符 <= 4 半音的丝滑级进
        const scored = pool.map((m) => ({
          m,
          dist: Math.abs(m - this.lastImprovNote),
        }));
        scored.sort((a, b) => a.dist - b.dist);
        const pickIdx = this._nextImprovRand() < 0.72 ? Math.min(1, scored.length - 1) : Math.floor(this._nextImprovRand() * scored.length);
        melodyMidi = scored[pickIdx].m;
      }
      this.lastImprovNote = melodyMidi;
    } else {
      melodyMidi = song.melody[step % song.melody.length];
    }

    // 依据合奏层次决定伴奏和弦与泛音
    const harmonyHz = [];
    if (tier >= 2 && (beatInBar === 0 || beatInBar === 2 || isBlue)) {
      chordMidi.forEach((m) => harmonyHz.push(midiToHz(m)));
    } else if (tier === 1 && beatInBar === 0) {
      // 流畅连点时每小节首拍加 1 个轻柔低音托底
      harmonyHz.push(midiToHz(chordMidi[0]));
    }

    // 音律狂想模式叠加晶莹高八度泛音与轻快击拍
    const sparkleHz = tier >= 3 ? midiToHz(melodyMidi + 12) : null;
    const pulsePerc = tier >= 3 || (tier === 2 && beatInBar === 0);

    return {
      songId: song.id,
      songName: song.name,
      shortName: song.shortName,
      timbre: song.timbre,
      accentColor: song.accentColor,
      step,
      beatInBar,
      isPhrasePeak,
      tier,
      tierLabel: ENSEMBLE_LABELS[tier],
      tapsPerSec: this.tapsPerSec,
      melodyMidi,
      melodyHz: midiToHz(melodyMidi),
      harmonyHz,
      sparkleHz,
      pulsePerc,
      glyph: NOTE_GLYPHS[step % NOTE_GLYPHS.length],
      noteColor: tier >= 3 ? '#F59E0B' : NOTE_COLORS[step % NOTE_COLORS.length],
    };
  }
}
