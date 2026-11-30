/**
 * 《箭弦清音 · ArrowChime》零版权交互式旋律引擎 v2.0
 *
 * 精选 9 首全球公版经典名曲（作者逝世均超 130 年，零版权风险）+ 1 首 100% 算法即兴原创五声治愈曲：
 *  1. 卡农 · D大调清泉（帕赫贝尔 1680，竖琴）
 *  2. 茉莉花 · 江南古筝（中国传统民歌，古筝）
 *  3. 致爱丽丝 · 灵动钢琴（贝多芬 1810，钢琴）
 *  4. 星空小星星 · 梦幻八音盒（莫扎特变奏 1781，八音盒）
 *  5. 欢乐颂 · 璀璨钟琴（贝多芬 1824，钟琴）
 *  6. 云端箭弦 · 算法即兴曲（原创五声九和弦算法，拇指琴）
 *  7. 春江花月夜 · 烟波琵琶（中国明清古曲，琵琶）
 *  8. 绿袖子 · 凯尔特竖琴（英格兰古谣 1580，竖琴）
 *  9. 天鹅湖 · 晶莹钢片琴（柴可夫斯基 1876，钢片琴）
 * 10. 土耳其进行曲 · 跃动羽管键琴（莫扎特 1783，羽管键琴）
 *
 * 速度响应机制：
 *  - 慢速单点（间隔 > 1.15s）：清脆独奏单音，专注思考不吵闹
 *  - 流畅连点（2+ 连击 / 间隔 ≤ 1.15s）：推进曲目主旋律 + 飘出音符粒子
 *  - 高速连点（4+ 连击 且均速 ≤ 0.78s）：解锁【华彩和声】左手低音与三和弦伴奏！
 *  - 极速狂想（8+ 连击 且均速 ≤ 0.56s）：解锁【音律狂想】八度泛音 + 轻快律动 + 声波涟漪！
 *  - 新增：节拍共鸣窗判定（音律乐章模式）与本局演奏录谱（支持通关一键丝滑回放演奏！）
 */

/** MIDI 音符号转赫兹频率（A4 = 69 -> 440Hz） */
export function midiToHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * 每首曲目定义：
 *  - melody: MIDI 音符序列
 *  - chords: 按小节（每 chordSpan 个音符切换 1 组和弦）对应的伴奏低音与和弦音（MIDI 数组）
 *  - bpm: 自然演奏节拍速度（供「音律乐章」节拍脉冲与通关演奏回放使用）
 */
export const SONGS = [
  {
    id: 'canon',
    name: '卡农 · D大调清泉',
    shortName: '卡农清泉',
    origin: '帕赫贝尔（1680 · 公版）',
    timbre: 'harp',
    bpm: 96,
    accentColor: '#3B82F6',
    chordSpan: 4,
    melody: [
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
    origin: '中国传统民歌（公版）',
    timbre: 'guzheng',
    bpm: 92,
    accentColor: '#10B981',
    chordSpan: 4,
    melody: [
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
    origin: '贝多芬（1810 · 公版）',
    timbre: 'piano',
    bpm: 108,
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
    origin: '莫扎特变奏（1781 · 公版）',
    timbre: 'musicbox',
    bpm: 104,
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
    origin: '贝多芬（1824 · 公版）',
    timbre: 'chime',
    bpm: 112,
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
    origin: '原创五声和声算法（零版权）',
    timbre: 'kalimba',
    bpm: 98,
    accentColor: '#EC4899',
    chordSpan: 4,
    algorithmic: true,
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
  {
    id: 'moonriver',
    name: '春江花月夜 · 烟波琵琶',
    shortName: '春江琵琶',
    origin: '中国明清古曲（公版）',
    timbre: 'pipa',
    bpm: 90,
    accentColor: '#14B8A6',
    chordSpan: 4,
    melody: [
      76, 79, 81, 79, 76, 74, 72, 74,
      76, 79, 81, 84, 81, 79, 76, 79,
      81, 84, 86, 84, 81, 79, 81, 79,
      76, 74, 72, 74, 76, 79, 76, 74,
      72, 74, 76, 79, 76, 74, 72, 69,
      67, 69, 72, 74, 76, 74, 72, 72,
    ],
    chords: [
      [48, 55, 62], // Csus2
      [45, 52, 60], // Am7
      [53, 57, 64], // Fmaj7
      [55, 60, 62], // Gsus4
      [50, 57, 60], // Dm7
      [52, 59, 62], // Em7
      [55, 62, 67], // G5
      [48, 55, 60], // C
    ],
  },
  {
    id: 'greensleeves',
    name: '绿袖子 · 凯尔特竖琴',
    shortName: '绿袖子',
    origin: '英格兰古谣（1580 · 公版）',
    timbre: 'harp',
    bpm: 96,
    accentColor: '#059669',
    chordSpan: 4,
    melody: [
      69, 72, 74, 76, 77, 76, 74, 71,
      67, 69, 71, 72, 69, 69, 68, 69,
      71, 68, 64, 69, 72, 74, 76, 77,
      76, 74, 71, 67, 69, 71, 72, 71,
      69, 68, 66, 68, 69, 69, 79, 79,
      78, 76, 74, 71, 67, 69, 71, 72,
      69, 69, 68, 69, 71, 68, 64, 69,
    ],
    chords: [
      [45, 52, 57], // Am
      [43, 50, 55], // G
      [41, 48, 53], // F
      [40, 47, 52], // E
      [48, 55, 60], // C
      [43, 50, 55], // G
      [45, 52, 57], // Am
      [40, 47, 52], // E
    ],
  },
  {
    id: 'swanlake',
    name: '天鹅湖 · 晶莹钢片琴',
    shortName: '天鹅湖',
    origin: '柴可夫斯基（1876 · 公版）',
    timbre: 'celesta',
    bpm: 100,
    accentColor: '#6366F1',
    chordSpan: 4,
    melody: [
      76, 69, 71, 72, 74, 76, 72, 76,
      72, 76, 69, 72, 69, 65, 72, 69,
      74, 72, 71, 76, 69, 71, 72, 74,
      76, 72, 76, 72, 76, 69, 72, 69,
      76, 77, 79, 81, 79, 77, 76, 74,
      76, 77, 79, 76, 74, 72, 71, 69,
    ],
    chords: [
      [45, 52, 57], // Am
      [50, 57, 62], // Dm
      [48, 55, 60], // C
      [41, 48, 53], // F
      [43, 50, 55], // G
      [40, 47, 52], // E
      [45, 52, 57], // Am
      [40, 47, 52], // E
    ],
  },
  {
    id: 'turkish',
    name: '土耳其进行曲 · 跃动键琴',
    shortName: '土耳其进行曲',
    origin: '莫扎特（1783 · 公版）',
    timbre: 'harpsichord',
    bpm: 124,
    accentColor: '#F97316',
    chordSpan: 4,
    melody: [
      71, 69, 68, 69, 72, 74, 72, 71,
      72, 76, 77, 76, 75, 76, 83, 81,
      80, 81, 83, 81, 80, 81, 84, 81,
      84, 79, 81, 79, 77, 76, 71, 69,
      68, 69, 72, 74, 72, 71, 72, 76,
      77, 76, 75, 76, 83, 81, 80, 81,
      84, 81, 79, 76, 74, 72, 71, 69,
    ],
    chords: [
      [45, 52, 57], // Am
      [45, 52, 57], // Am
      [48, 55, 60], // C
      [40, 47, 52], // E
      [45, 52, 57], // Am
      [41, 48, 53], // F
      [40, 47, 52], // E
      [45, 52, 57], // Am
    ],
  },
  {
    id: 'golden_snake',
    name: '金蛇狂舞 · 佳节欢歌',
    shortName: '金蛇狂舞',
    origin: '中国传统民乐（公版五声调式）',
    festival: '春节限定',
    timbre: 'pipa',
    bpm: 118,
    accentColor: '#EF4444',
    chordSpan: 4,
    melody: [
      74, 76, 79, 81, 79, 76, 74, 72,
      74, 76, 79, 76, 74, 72, 69, 67,
      74, 79, 76, 74, 79, 81, 84, 81,
      79, 76, 74, 76, 79, 74, 72, 74,
    ],
    chords: [
      [50, 57, 62], // D5
      [48, 55, 60], // C5
      [45, 52, 57], // A5
      [50, 57, 62], // D5
      [43, 50, 55], // G5
      [48, 55, 60], // C5
      [45, 52, 57], // A5
      [50, 57, 62], // D5
    ],
  },
  {
    id: 'autumn_moon',
    name: '彩云追月 · 雅韵中秋',
    shortName: '彩云追月',
    origin: '广东传统名曲（公版五声调式）',
    festival: '中秋限定',
    timbre: 'guzheng',
    bpm: 88,
    accentColor: '#F59E0B',
    chordSpan: 4,
    melody: [
      67, 72, 74, 76, 79, 76, 74, 72,
      74, 76, 79, 81, 79, 76, 74, 72,
      76, 79, 81, 84, 81, 79, 76, 74,
      72, 74, 76, 74, 72, 69, 67, 72,
    ],
    chords: [
      [48, 55, 60], // C
      [45, 52, 57], // Am
      [53, 57, 60], // F
      [55, 60, 62], // Gsus
      [48, 55, 64], // C
      [50, 57, 62], // Dm
      [55, 59, 62], // G
      [48, 55, 60], // C
    ],
  },
];

/** 唱片册曲目解锁配置（前 4 首免费开放，其余跨章节攒星自动解锁或用音符币提前珍藏） */
export const SONG_UNLOCK_RULES = {
  canon: { stars: 0, coins: 0 },
  jasmine: { stars: 0, coins: 0 },
  twinkle: { stars: 0, coins: 0 },
  ode: { stars: 0, coins: 0 },
  elise: { stars: 15, coins: 60 },
  improv: { stars: 30, coins: 80 },
  greensleeves: { stars: 50, coins: 100 },
  moonriver: { stars: 75, coins: 120 },
  autumn_moon: { stars: 100, coins: 140 },
  golden_snake: { stars: 150, coins: 160 },
  swanlake: { stars: 210, coins: 200 },
  turkish: { stars: 300, coins: 260 },
};

/** 可收集切换的乐器音色库 */
export const TIMBRE_CATALOG = [
  { id: 'auto', name: '原曲配器', icon: '🎼', desc: '自动使用每首曲目的经典原配乐器', coins: 0 },
  { id: 'harp', name: '水晶竖琴', icon: '🎻', desc: '清澈灵动，悠扬泛音', coins: 0 },
  { id: 'guzheng', name: '江南古筝', icon: '🎋', desc: '温润弹拨，国风韵味', coins: 60 },
  { id: 'piano', name: '厅堂钢琴', icon: '🎹', desc: '饱满颗粒感，经典独奏', coins: 75 },
  { id: 'celesta', name: '星夜钢片琴', icon: '✨', desc: '梦幻晶莹，音乐盒光泽', coins: 110 },
  { id: 'pipa', name: '烟波琵琶', icon: '🏮', desc: '清脆清越，急促拨弦极具节奏感', coins: 140 },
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
 * 每次成功飞出箭头时调用 nextEvent(nowSec, combo, isBlue, options)，自动计算：
 *  - 当前演奏曲目与音色
 *  - 主音 MIDI / 频率
 *  - 根据连点手速自动生成的和弦伴奏音、八度泛音与律动脉冲
 *  - 节拍共鸣窗判定（音律乐章模式下精准踩点得 PERFECT！）
 *  - 记录本局演奏的精简乐谱，支持通关后「一键回放本局演奏」！
 */
export class MelodyDirector {
  constructor() {
    this.mode = 'auto'; // 'auto' | song.id
    this.songIndex = 0;
    this.noteCursor = 0;
    this.recentTaps = [];
    this.lastImprovNote = 76;
    this.improvState = 1337;
    this.ensembleTier = 0; // 0: 独奏, 1: 旋律, 2: 华彩和声, 3: 音律狂想
    this.tapsPerSec = 0;
    this.recordedNotes = []; // 本局已演奏事件（供通关音乐盒回放）
    this.beatPhase = 0;
    this.timbreOverride = 'auto';
  }

  setTimbreOverride(timbreId) {
    this.timbreOverride = timbreId || 'auto';
  }

  getActiveTimbre(song = this.getCurrentSong()) {
    if (this.timbreOverride && this.timbreOverride !== 'auto') return this.timbreOverride;
    return song.timbre || 'harp';
  }

  /** 当前乐句演奏进度（用于顶部乐谱进度条与通关补完乐句） */
  getPhraseProgress() {
    const song = this.getCurrentSong();
    const phraseLength = Math.max(4, (song.chordSpan || 4) * 2);
    const stepInPhrase = this.noteCursor === 0 ? 0 : ((this.noteCursor - 1) % phraseLength) + 1;
    return {
      stepInPhrase,
      phraseLength,
      ratio: Math.min(1, stepInPhrase / phraseLength),
    };
  }

  /** 通关时生成 2–4 个收束尾音，将未完的乐句自然落回主和弦，赋予每关完整乐曲结束感！ */
  getPhraseCompletionNotes() {
    const song = this.getCurrentSong();
    const timbre = this.getActiveTimbre(song);
    const tonicChord = song.chords[song.chords.length - 1] || [48, 55, 60];
    const phraseLength = Math.max(4, (song.chordSpan || 4) * 2);
    const rem = phraseLength - (this.noteCursor % phraseLength);
    const tailCount = Math.max(2, Math.min(4, rem));
    const notes = [];

    if (song.algorithmic) {
      const pool = song.scalePools[song.scalePools.length - 1] || [72, 74, 76, 79];
      for (let i = 0; i < tailCount - 1; i++) {
        const midi = pool[Math.min(pool.length - 1, i + 1)];
        notes.push({ hz: midiToHz(midi), timbre, chordHz: [] });
      }
      notes.push({
        hz: midiToHz(pool[0] + 12),
        timbre,
        chordHz: tonicChord.map((m) => midiToHz(m)),
        isFinal: true,
      });
      return notes;
    }

    const mel = song.melody;
    for (let i = 0; i < tailCount; i++) {
      const midi = mel[(this.noteCursor + i) % mel.length];
      const isFinal = i === tailCount - 1;
      notes.push({
        hz: midiToHz(midi),
        timbre,
        chordHz: isFinal ? tonicChord.map((m) => midiToHz(m)) : [],
        isFinal,
      });
    }
    return notes;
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

  /** 进入新关卡时自然轮换曲目（支持音律乐章指定曲目 forcedSongId） */
  onLevelStart(levelNum = 1, forcedSongId = null) {
    if (forcedSongId) {
      const idx = SONGS.findIndex((s) => s.id === forcedSongId);
      if (idx >= 0) this.songIndex = idx;
    } else if (this.mode === 'auto') {
      this.songIndex = Math.max(0, (levelNum - 1) % SONGS.length);
    }
    this.noteCursor = 0;
    this.recentTaps = [];
    this.ensembleTier = 0;
    this.tapsPerSec = 0;
    this.recordedNotes = [];
    this.improvState = (levelNum * 2654435761) >>> 0;
  }

  onMistake() {
    this.recentTaps = [];
    this.ensembleTier = 0;
    this.tapsPerSec = 0;
  }

  /** 计算当前节拍相位 [0, 1) 与精准踩拍分级（PERFECT ≤ 0.09 / GOOD ≤ 0.18 / MISS > 0.18） */
  getBeatInfo(nowSec) {
    const song = this.getCurrentSong();
    const bpm = song.bpm || 100;
    const beatDur = 60 / bpm;
    const phase = (((nowSec % beatDur) + beatDur) % beatDur) / beatDur;
    const dist = Math.min(phase, 1 - phase); // 0 = 精准踩拍, 0.5 = 拍间正中
    const beatIndex = Math.floor(nowSec / beatDur);
    this.beatPhase = phase;
    let grade = 'miss';
    if (dist <= 0.09) grade = 'perfect';
    else if (dist <= 0.18) grade = 'good';
    return {
      bpm,
      beatDur,
      beatIndex,
      phase,
      dist,
      grade,
      onBeat: grade !== 'miss',
    };
  }

  getRecitalData() {
    const song = this.getCurrentSong();
    return {
      songId: song.id,
      songName: song.name,
      shortName: song.shortName,
      timbre: this.getActiveTimbre(song),
      bpm: song.bpm || 100,
      notes: this.recordedNotes.slice(-48),
    };
  }

  truncateRecordedNotes(len) {
    if (typeof len === 'number' && len >= 0 && len < this.recordedNotes.length) {
      this.recordedNotes.length = len;
    }
  }

  _nextImprovRand() {
    let x = this.improvState | 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.improvState = x >>> 0;
    return (this.improvState % 10000) / 10000;
  }

  /** 根据点击速度与连击数返回本次演奏事件 */
  nextEvent(nowSec, combo = 1, isBlue = false, options = {}) {
    const song = this.getCurrentSong();
    const comboWindow = Math.max(2.6, Number(options.comboWindow) || 2.6);

    // 维护最近 6 次点击窗口，计算手速
    this.recentTaps.push(nowSec);
    if (this.recentTaps.length > 6) this.recentTaps.shift();

    const prevTap = this.recentTaps.length >= 2 ? this.recentTaps[this.recentTaps.length - 2] : nowSec - 9;
    const delta = nowSec - prevTap;
    if (delta > comboWindow) {
      this.recentTaps = [nowSec];
    }

    let avgInterval = 1.5;
    if (this.recentTaps.length >= 2) {
      const span = this.recentTaps[this.recentTaps.length - 1] - this.recentTaps[0];
      avgInterval = Math.max(0.08, span / (this.recentTaps.length - 1));
    }
    this.tapsPerSec = avgInterval < Math.max(2.2, comboWindow) ? Math.min(9.9, 1 / avgInterval) : 0;

    // 速度 + 连击双维度评定合奏层次
    let tier = 0;
    if (combo >= 8 && avgInterval <= 0.56) {
      tier = 3; // 音律狂想！
    } else if ((combo >= 4 && avgInterval <= 0.78) || (combo >= 6 && avgInterval <= 0.95)) {
      tier = 2; // 华彩和声！
    } else if (combo >= 2 || delta <= 1.15) {
      tier = 1; // 旋律流淌
    }
    if (isBlue || options.forceRich) tier = Math.max(tier, 2);
    this.ensembleTier = tier;

    const beatClockSec = typeof options.beatClockSec === 'number' ? options.beatClockSec : nowSec;
    const beatInfo = this.getBeatInfo(beatClockSec);

    const step = this.noteCursor++;
    const chordIdx = Math.floor(step / song.chordSpan) % song.chords.length;
    const chordMidi = song.chords[chordIdx];
    const beatInBar = step % song.chordSpan;
    const isPhrasePeak = step > 0 && step % (song.chordSpan * 2) === 0;

    let melodyMidi;
    if (song.algorithmic) {
      const pool = song.scalePools[chordIdx];
      if (beatInBar === 0) {
        melodyMidi = pool[this._nextImprovRand() < 0.55 ? 0 : 2];
      } else {
        const scored = pool.map((m) => ({
          m,
          dist: Math.abs(m - this.lastImprovNote),
        }));
        scored.sort((a, b) => a.dist - b.dist);
        const pickIdx =
          this._nextImprovRand() < 0.72
            ? Math.min(1, scored.length - 1)
            : Math.floor(this._nextImprovRand() * scored.length);
        melodyMidi = scored[pickIdx].m;
      }
      this.lastImprovNote = melodyMidi;
    } else {
      melodyMidi = song.melody[step % song.melody.length];
    }

    const harmonyHz = [];
    if (tier >= 2 && (beatInBar % 2 === 0 || isBlue || options.forceRich)) {
      chordMidi.forEach((m) => harmonyHz.push(midiToHz(m)));
    } else if (tier === 1 && beatInBar === 0) {
      harmonyHz.push(midiToHz(chordMidi[0]));
    }

    const sparkleHz = tier >= 3 ? midiToHz(melodyMidi + 12) : null;
    const pulsePerc = tier >= 3 || (tier === 2 && beatInBar === 0);
    const pan = typeof options.pan === 'number' ? Math.max(-0.7, Math.min(0.7, options.pan)) : 0;

    const activeTimbre = this.getActiveTimbre(song);
    const evt = {
      songId: song.id,
      songName: song.name,
      shortName: song.shortName,
      timbre: activeTimbre,
      accentColor: song.accentColor,
      step,
      beatInBar,
      isPhrasePeak,
      onBeat: beatInfo.onBeat,
      beatGrade: beatInfo.grade,
      tier,
      tierLabel: ENSEMBLE_LABELS[tier],
      tapsPerSec: this.tapsPerSec,
      melodyMidi,
      melodyHz: midiToHz(melodyMidi),
      harmonyHz,
      sparkleHz,
      pulsePerc,
      pan,
      glyph: NOTE_GLYPHS[step % NOTE_GLYPHS.length],
      noteColor: tier >= 3 ? '#F59E0B' : NOTE_COLORS[step % NOTE_COLORS.length],
    };

    // 记录供通关音乐盒回放（保留最多 64 音符）
    if (this.recordedNotes.length < 64) {
      this.recordedNotes.push({
        melodyHz: evt.melodyHz,
        harmonyHz: evt.harmonyHz.slice(),
        sparkleHz: evt.sparkleHz,
        timbre: evt.timbre,
        tier: evt.tier,
        pan: evt.pan,
      });
    }

    return evt;
  }
}
