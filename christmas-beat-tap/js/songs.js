/**
 * 曲目資料庫與精準 BPM 節奏譜面
 * 完整十二平均律音符頻率表（Hz），確保加速時「只加快節奏、音調完全不變」。
 */

export const NOTE_FREQ = (() => {
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const flatAlias = { 'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb' };
  const table = {};

  // MIDI 36 (C2) 到 MIDI 84 (C6)
  for (let midi = 36; midi <= 84; midi++) {
    const freq = Number((440 * Math.pow(2, (midi - 69) / 12)).toFixed(2));
    const octave = Math.floor(midi / 12) - 1;
    const name = names[midi % 12];
    table[`${name}${octave}`] = freq;
    if (flatAlias[name]) {
      table[`${flatAlias[name]}${octave}`] = freq;
    }
  }
  return table;
})();

/**
 * 依主旋律、低音模式、和弦進行與鼓組風格建立完整多聲部譜面
 */
function buildNotes(rawMelody, bassPattern, totalBeats, beatsPerBar, options = {}) {
  const { chordPattern = null, drumStyle = 'festive' } = options;

  const melody = rawMelody.map(([beat, note, dur, lane]) => ({
    beat,
    note,
    dur,
    lane,
  }));

  const bass = [];
  for (let barStart = 0; barStart < totalBeats; barStart += beatsPerBar) {
    const barIndex = Math.floor(barStart / beatsPerBar);
    for (const [offset, note, dur] of bassPattern(barIndex)) {
      if (barStart + offset < totalBeats) {
        bass.push({ beat: barStart + offset, note, dur });
      }
    }
  }

  const chords = [];
  if (chordPattern) {
    for (let barStart = 0; barStart < totalBeats; barStart += beatsPerBar) {
      const barIndex = Math.floor(barStart / beatsPerBar);
      for (const [offset, notes, dur] of chordPattern(barIndex)) {
        if (barStart + offset < totalBeats) {
          chords.push({ beat: barStart + offset, notes, dur });
        }
      }
    }
  }

  const drums = buildDrums(totalBeats, beatsPerBar, drumStyle);

  // 互動方塊對齊主旋律節拍點，讓玩家按下去時真正踩在旋律與鼓點上
  const tiles = melody.map((m, idx) => ({
    id: idx,
    beat: m.beat,
    lane: m.lane,
    note: m.note,
  }));

  return { melody, bass, chords, drums, tiles };
}

function buildDrums(totalBeats, beatsPerBar, style) {
  const drums = [];
  for (let b = 0; b < totalBeats; b += 0.5) {
    const inBar = Number((b % beatsPerBar).toFixed(2));

    if (style === 'edm') {
      // 四四拍強勁舞曲：每拍 Kick，2/4 拍加 Clap，反拍 Hi-hat
      if (inBar % 1 === 0) {
        drums.push({ beat: b, type: 'kick' });
        if (inBar === 1 || inBar === 3) {
          drums.push({ beat: b, type: 'clap' });
        }
      } else {
        drums.push({ beat: b, type: 'hihat' });
      }
    } else if (style === 'pop') {
      // 流行 8-Beat：Kick 在 0, 1.5, 2；Snare/Clap 在 1, 3
      if (inBar === 0 || inBar === 1.5 || inBar === 2) {
        drums.push({ beat: b, type: 'kick' });
      }
      if (inBar === 1 || inBar === 3) {
        drums.push({ beat: b, type: 'snare' });
      }
      drums.push({ beat: b, type: 'hihat' });
    } else if (style === 'chiptune') {
      // 8-bit 熱血快節奏
      if (inBar === 0 || inBar === 2 || inBar === 2.5) {
        drums.push({ beat: b, type: 'kick' });
      }
      if (inBar === 1 || inBar === 3) {
        drums.push({ beat: b, type: 'snare' });
      }
      if (inBar % 0.5 === 0) {
        drums.push({ beat: b, type: 'hihat' });
      }
    } else if (style === 'waltz') {
      // 輕柔三拍華爾滋
      if (inBar === 0) {
        drums.push({ beat: b, type: 'kick' });
      } else if (inBar === 1 || inBar === 2) {
        drums.push({ beat: b, type: 'hihat' });
      }
    } else {
      // festive 預設節慶鼓點
      if (inBar === 0) {
        drums.push({ beat: b, type: 'kick' });
      } else if (beatsPerBar === 4 && inBar === 2) {
        drums.push({ beat: b, type: 'snare' });
      } else if (beatsPerBar === 3 && (inBar === 1 || inBar === 2)) {
        drums.push({ beat: b, type: 'hihat' });
      } else if (inBar % 1 === 0) {
        drums.push({ beat: b, type: 'hihat' });
      }
    }
  }
  return drums;
}

// 1. Jingle Bells (鈴兒響叮噹) - 4/4 拍, 128 BPM
const jingleMelody = [
  [0, 'E5', 0.9, 1], [1, 'E5', 0.9, 2], [2, 'E5', 1.8, 1],
  [4, 'E5', 0.9, 2], [5, 'E5', 0.9, 1], [6, 'E5', 1.8, 2],
  [8, 'E5', 0.9, 2], [9, 'G5', 0.9, 3], [10, 'C5', 1.4, 0], [11.5, 'D5', 0.45, 1],
  [12, 'E5', 3.6, 2],

  [16, 'F5', 0.9, 3], [17, 'F5', 0.9, 2], [18, 'F5', 1.4, 3], [19.5, 'F5', 0.45, 2],
  [20, 'F5', 0.9, 3], [21, 'E5', 0.9, 2], [22, 'E5', 0.9, 1], [23, 'E5', 0.45, 2], [23.5, 'E5', 0.45, 1],
  [24, 'E5', 0.9, 2], [25, 'D5', 0.9, 1], [26, 'D5', 0.9, 0], [27, 'E5', 0.9, 2],
  [28, 'D5', 1.8, 1], [30, 'G5', 1.8, 3],

  [32, 'E5', 0.9, 1], [33, 'E5', 0.9, 2], [34, 'E5', 1.8, 1],
  [36, 'E5', 0.9, 2], [37, 'E5', 0.9, 1], [38, 'E5', 1.8, 2],
  [40, 'E5', 0.9, 2], [41, 'G5', 0.9, 3], [42, 'C5', 1.4, 0], [43.5, 'D5', 0.45, 1],
  [44, 'E5', 3.6, 2],

  [48, 'F5', 0.9, 3], [49, 'F5', 0.9, 2], [50, 'F5', 1.4, 3], [51.5, 'F5', 0.45, 2],
  [52, 'F5', 0.9, 3], [53, 'E5', 0.9, 2], [54, 'E5', 0.9, 1], [55, 'E5', 0.45, 2], [55.5, 'E5', 0.45, 1],
  [56, 'G5', 0.9, 3], [57, 'G5', 0.9, 2], [58, 'F5', 0.9, 1], [59, 'D5', 0.9, 0],
  [60, 'C5', 3.8, 0],
];

const jingleBass = (bar) => {
  const roots = ['C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'D3', 'G3', 'C3', 'C3', 'C3', 'C3', 'F3', 'C3', 'G3', 'C3'];
  const root = roots[bar % roots.length];
  return [
    [0, root, 0.8],
    [1, 'G3', 0.5],
    [2, root, 0.8],
    [3, 'G3', 0.5],
  ];
};

// 2. We Wish You a Merry Christmas - 3/4 拍, 138 BPM
const wishMelody = [
  [0, 'G4', 0.9, 0],
  [1, 'C5', 0.9, 1], [2, 'C5', 0.45, 2], [2.5, 'D5', 0.45, 3], [3, 'C5', 0.45, 2], [3.5, 'B4', 0.45, 1],
  [4, 'A4', 0.9, 0], [5, 'A4', 0.9, 1], [6, 'A4', 0.9, 0],
  [7, 'D5', 0.9, 2], [8, 'D5', 0.45, 3], [8.5, 'E5', 0.45, 3], [9, 'D5', 0.45, 2], [9.5, 'C5', 0.45, 1],
  [10, 'B4', 0.9, 1], [11, 'G4', 0.9, 0], [12, 'G4', 0.9, 0],
  [13, 'E5', 0.9, 2], [14, 'E5', 0.45, 3], [14.5, 'F5', 0.45, 3], [15, 'E5', 0.45, 2], [15.5, 'D5', 0.45, 1],
  [16, 'C5', 0.9, 2], [17, 'A4', 0.9, 0], [18, 'G4', 0.45, 0], [18.5, 'G4', 0.45, 1],
  [19, 'A4', 0.9, 1], [20, 'D5', 0.9, 3], [21, 'B4', 0.9, 2],
  [22, 'C5', 1.8, 1], [24, 'G4', 0.9, 0],

  [25, 'C5', 0.9, 1], [26, 'C5', 0.9, 2], [27, 'C5', 0.9, 1],
  [28, 'B4', 1.8, 0], [30, 'B4', 0.9, 1],
  [31, 'C5', 0.9, 2], [32, 'B4', 0.9, 1], [33, 'A4', 0.9, 0],
  [34, 'G4', 1.8, 0], [36, 'D5', 0.9, 2],
  [37, 'E5', 0.9, 3], [38, 'D5', 0.9, 2], [39, 'C5', 0.9, 1],
  [40, 'G5', 0.9, 3], [41, 'G4', 0.9, 0], [42, 'G4', 0.45, 0], [42.5, 'G4', 0.45, 1],
  [43, 'A4', 0.9, 1], [44, 'D5', 0.9, 3], [45, 'B4', 0.9, 2],
  [46, 'C5', 2.8, 1],
];

const wishBass = (bar) => {
  const roots = ['C3', 'F3', 'D3', 'G3', 'E3', 'F3', 'G3', 'C3', 'C3', 'G3', 'A3', 'G3', 'C3', 'G3', 'F3', 'C3'];
  const root = roots[bar % roots.length];
  return [
    [0, root, 0.8],
    [1, 'G3', 0.4],
    [2, 'G3', 0.4],
  ];
};

// 3. 小星星爵士漫步 (Twinkle Jazz) - 輕爵士電鋼琴, 4/4 拍, 112 BPM
const twinkleJazzMelody = [
  [0, 'C5', 0.9, 0], [1, 'C5', 0.9, 1], [2, 'G5', 0.9, 2], [3, 'G5', 0.9, 3],
  [4, 'A5', 0.9, 3], [5, 'A5', 0.9, 2], [6, 'G5', 1.7, 1],
  [8, 'F5', 0.9, 2], [9, 'F5', 0.9, 1], [10, 'E5', 0.9, 2], [11, 'E5', 0.9, 0],
  [12, 'D5', 0.9, 1], [13, 'D5', 0.9, 2], [14, 'C5', 1.7, 0],

  [16, 'G5', 0.9, 3], [17, 'G5', 0.9, 2], [18, 'F5', 0.9, 1], [19, 'F5', 0.9, 2],
  [20, 'E5', 0.9, 1], [21, 'E5', 0.9, 0], [22, 'D5', 1.2, 1], [23.5, 'E5', 0.45, 2],
  [24, 'G5', 0.9, 3], [25, 'G5', 0.9, 2], [26, 'F5', 0.9, 1], [27, 'F5', 0.9, 2],
  [28, 'E5', 0.9, 1], [29, 'D5', 0.9, 0], [30, 'C5', 1.7, 1],

  // 爵士轉調加花樂段
  [32, 'C5', 0.65, 0], [32.75, 'E5', 0.65, 1], [33.5, 'G5', 0.45, 2], [34, 'B5', 0.9, 3], [35, 'A5', 0.9, 2],
  [36, 'F5', 0.9, 1], [37, 'A5', 0.9, 3], [38, 'G5', 1.7, 2],
  [40, 'F5', 0.65, 2], [40.75, 'E5', 0.65, 1], [41.5, 'D5', 0.45, 0], [42, 'E5', 0.9, 2], [43, 'C5', 0.9, 0],
  [44, 'D5', 0.9, 1], [45, 'G5', 0.9, 3], [46, 'C5', 1.9, 0],
];

const twinkleJazzBass = (bar) => {
  const walk = [
    [['C3', 'E3', 'G3', 'A3'], ['F3', 'A3', 'C4', 'G3'], ['F3', 'D3', 'G3', 'B2'], ['G3', 'D3', 'C3', 'G2']],
  ][0];
  const pattern = walk[bar % walk.length];
  return [
    [0, pattern[0], 0.8],
    [1, pattern[1], 0.8],
    [2, pattern[2], 0.8],
    [3, pattern[3], 0.8],
  ];
};

const twinkleJazzChords = (bar) => {
  const prog = [
    ['C4', 'E4', 'G4', 'B4'],
    ['F4', 'A4', 'C5', 'E5'],
    ['D4', 'F4', 'A4', 'C5'],
    ['G4', 'B4', 'D5', 'F5'],
  ];
  const chord = prog[bar % prog.length];
  return [
    [0, chord, 1.5],
    [2.5, chord, 1.2],
  ];
};

// 4. 像素勇者大冒險 (Pixel Hero) - 8-bit 復古電玩, 4/4 拍, 142 BPM
const pixelHeroMelody = [
  [0, 'E5', 0.45, 1], [0.5, 'G5', 0.45, 2], [1, 'A5', 0.9, 3], [2, 'E5', 0.45, 1], [2.5, 'G5', 0.45, 2], [3, 'B5', 0.9, 3],
  [4, 'A5', 0.45, 2], [4.5, 'G5', 0.45, 1], [5, 'E5', 0.9, 0], [6, 'D5', 0.9, 1], [7, 'E5', 0.9, 2],
  [8, 'C5', 0.45, 0], [8.5, 'E5', 0.45, 1], [9, 'G5', 0.9, 2], [10, 'F#5', 0.9, 3], [11, 'G5', 0.9, 2],
  [12, 'A5', 0.9, 3], [13, 'G5', 0.45, 2], [13.5, 'E5', 0.45, 1], [14, 'D5', 1.7, 0],

  [16, 'E5', 0.45, 1], [16.5, 'G5', 0.45, 2], [17, 'A5', 0.9, 3], [18, 'C6', 0.9, 3], [19, 'B5', 0.9, 2],
  [20, 'A5', 0.45, 1], [20.5, 'G5', 0.45, 2], [21, 'E5', 0.9, 0], [22, 'F5', 0.9, 1], [23, 'G5', 0.9, 2],
  [24, 'A5', 0.45, 3], [24.5, 'G5', 0.45, 2], [25, 'F5', 0.45, 1], [25.5, 'E5', 0.45, 0],
  [26, 'D5', 0.9, 1], [27, 'G5', 0.9, 3],
  [28, 'E5', 0.45, 2], [28.5, 'D5', 0.45, 1], [29, 'C5', 0.9, 0], [30, 'C5', 1.8, 0],

  // Boss 衝刺段
  [32, 'A4', 0.45, 0], [32.5, 'C5', 0.45, 1], [33, 'E5', 0.45, 2], [33.5, 'A5', 0.45, 3],
  [34, 'G5', 0.45, 2], [34.5, 'E5', 0.45, 1], [35, 'C5', 0.9, 0],
  [36, 'B4', 0.45, 1], [36.5, 'D5', 0.45, 2], [37, 'F5', 0.45, 3], [37.5, 'B5', 0.45, 2],
  [38, 'A5', 0.9, 3], [39, 'G5', 0.9, 2],
  [40, 'E5', 0.45, 1], [40.5, 'G5', 0.45, 2], [41, 'A5', 0.45, 3], [41.5, 'B5', 0.45, 2],
  [42, 'C6', 0.9, 3], [43, 'G5', 0.9, 1],
  [44, 'A5', 0.9, 2], [45, 'B5', 0.9, 3], [46, 'C6', 1.8, 3],
];

const pixelHeroBass = (bar) => {
  const roots = ['A2', 'G2', 'F2', 'G2', 'C3', 'G2', 'F2', 'C3', 'A2', 'G2', 'F2', 'G2'];
  const r = roots[bar % roots.length];
  return [
    [0, r, 0.4], [0.5, r, 0.4], [1, r, 0.4], [1.5, r, 0.4],
    [2, r, 0.4], [2.5, r, 0.4], [3, r, 0.4], [3.5, r, 0.4],
  ];
};

// 5. 霓虹夜奔 (Neon Runner) - Synthwave 電音舞曲, 4/4 拍, 134 BPM
const neonRunnerMelody = [
  [0, 'A4', 0.9, 0], [1, 'C5', 0.45, 1], [1.5, 'E5', 0.45, 2], [2, 'A5', 0.9, 3], [3, 'E5', 0.9, 2],
  [4, 'G5', 0.9, 3], [5, 'D5', 0.45, 1], [5.5, 'B4', 0.45, 0], [6, 'G4', 1.7, 0],
  [8, 'F4', 0.9, 0], [9, 'A4', 0.45, 1], [9.5, 'C5', 0.45, 2], [10, 'F5', 0.9, 3], [11, 'E5', 0.9, 2],
  [12, 'D5', 0.9, 1], [13, 'E5', 0.9, 2], [14, 'B4', 1.7, 0],

  [16, 'A4', 0.45, 0], [16.5, 'E5', 0.45, 2], [17, 'C5', 0.45, 1], [17.5, 'E5', 0.45, 2],
  [18, 'A5', 0.9, 3], [19, 'G5', 0.9, 2],
  [20, 'F5', 0.45, 2], [20.5, 'E5', 0.45, 1], [21, 'D5', 0.45, 0], [21.5, 'C5', 0.45, 1],
  [22, 'B4', 0.9, 0], [23, 'E5', 0.9, 3],
  [24, 'F5', 0.9, 3], [25, 'E5', 0.45, 2], [25.5, 'D5', 0.45, 1], [26, 'C5', 0.9, 0], [27, 'D5', 0.9, 1],
  [28, 'E5', 0.9, 2], [29, 'G5', 0.9, 3], [30, 'A5', 1.8, 3],

  // Drop 副歌高潮
  [32, 'A5', 0.45, 3], [32.5, 'E5', 0.45, 2], [33, 'C5', 0.45, 1], [33.5, 'E5', 0.45, 2],
  [34, 'A5', 0.45, 3], [34.5, 'G5', 0.45, 2], [35, 'E5', 0.9, 1],
  [36, 'F5', 0.45, 2], [36.5, 'C5', 0.45, 1], [37, 'A4', 0.45, 0], [37.5, 'C5', 0.45, 1],
  [38, 'F5', 0.9, 3], [39, 'E5', 0.9, 2],
  [40, 'D5', 0.45, 1], [40.5, 'F5', 0.45, 2], [41, 'A5', 0.45, 3], [41.5, 'G5', 0.45, 2],
  [42, 'E5', 0.9, 1], [43, 'B4', 0.9, 0],
  [44, 'C5', 0.9, 1], [45, 'E5', 0.9, 2], [46, 'A5', 1.8, 3],
];

const neonRunnerBass = (bar) => {
  const roots = ['A2', 'G2', 'F2', 'E2'];
  const r = roots[bar % roots.length];
  return [
    [0, r, 0.35], [0.5, r, 0.35], [1, r, 0.35], [1.5, r, 0.35],
    [2, r, 0.35], [2.5, r, 0.35], [3, r, 0.35], [3.5, r, 0.35],
  ];
};

const neonRunnerChords = (bar) => {
  const prog = [
    ['A3', 'C4', 'E4'],
    ['G3', 'B3', 'D4'],
    ['F3', 'A3', 'C4'],
    ['E3', 'G#3', 'B3'],
  ];
  return [[0, prog[bar % prog.length], 3.6]];
};

// 6. 卡農變奏・星空音樂盒 (Canon Spark) - 古典弦樂改編, 4/4 拍, 108 BPM
const canonSparkMelody = [
  [0, 'E5', 1.8, 2], [2, 'D5', 1.8, 1],
  [4, 'C5', 1.8, 0], [6, 'B4', 1.8, 1],
  [8, 'A4', 1.8, 0], [10, 'G4', 1.8, 1],
  [12, 'A4', 1.8, 2], [14, 'B4', 1.8, 3],

  // 漸進分解八分音符
  [16, 'C5', 0.9, 1], [17, 'E5', 0.9, 2], [18, 'G5', 0.9, 3], [19, 'D5', 0.9, 1],
  [20, 'E5', 0.9, 2], [21, 'C5', 0.9, 0], [22, 'D5', 0.9, 1], [23, 'B4', 0.9, 0],
  [24, 'C5', 0.9, 1], [25, 'A4', 0.9, 0], [26, 'G4', 0.9, 1], [27, 'C5', 0.9, 2],
  [28, 'F5', 0.9, 3], [29, 'E5', 0.9, 2], [30, 'D5', 1.8, 1],

  // 十六分音符華麗變奏
  [32, 'E5', 0.45, 2], [32.5, 'G5', 0.45, 3], [33, 'C6', 0.45, 3], [33.5, 'G5', 0.45, 2],
  [34, 'D5', 0.45, 1], [34.5, 'G5', 0.45, 2], [35, 'B5', 0.45, 3], [35.5, 'G5', 0.45, 2],
  [36, 'C5', 0.45, 0], [36.5, 'E5', 0.45, 1], [37, 'A5', 0.45, 3], [37.5, 'E5', 0.45, 2],
  [38, 'B4', 0.45, 0], [38.5, 'D5', 0.45, 1], [39, 'G5', 0.9, 2],
  [40, 'F5', 0.45, 2], [40.5, 'A5', 0.45, 3], [41, 'C6', 0.45, 3], [41.5, 'A5', 0.45, 2],
  [42, 'E5', 0.45, 1], [42.5, 'G5', 0.45, 2], [43, 'C6', 0.45, 3], [43.5, 'G5', 0.45, 2],
  [44, 'F5', 0.9, 2], [45, 'D5', 0.9, 1], [46, 'C5', 1.8, 0],
];

const canonSparkBass = (bar) => {
  const pairs = [
    ['C3', 'G2'], ['A2', 'E2'], ['F2', 'C3'], ['F2', 'G2'],
  ];
  const [b1, b2] = pairs[bar % pairs.length];
  return [
    [0, b1, 1.8],
    [2, b2, 1.8],
  ];
};

const canonSparkChords = (bar) => {
  const pairs = [
    [['C4', 'E4', 'G4'], ['G3', 'B3', 'D4']],
    [['A3', 'C4', 'E4'], ['E3', 'G3', 'B3']],
    [['F3', 'A3', 'C4'], ['C4', 'E4', 'G4']],
    [['F3', 'A3', 'C4'], ['G3', 'B3', 'D4']],
  ];
  const [c1, c2] = pairs[bar % pairs.length];
  return [
    [0, c1, 1.8],
    [2, c2, 1.8],
  ];
};

// 7. 海島陽光漫步 (Island Breeze) - 熱帶木琴 Marimba, 4/4 拍, 120 BPM
const islandBreezeMelody = [
  [0, 'G5', 0.7, 2], [0.75, 'E5', 0.7, 1], [1.5, 'G5', 0.45, 2], [2, 'A5', 0.9, 3], [3, 'G5', 0.9, 2],
  [4, 'F5', 0.7, 1], [4.75, 'D5', 0.7, 0], [5.5, 'F5', 0.45, 1], [6, 'G5', 1.7, 2],
  [8, 'E5', 0.7, 1], [8.75, 'C5', 0.7, 0], [9.5, 'E5', 0.45, 1], [10, 'G5', 0.9, 3], [11, 'E5', 0.9, 2],
  [12, 'D5', 0.9, 1], [13, 'E5', 0.9, 2], [14, 'C5', 1.7, 0],

  [16, 'C5', 0.45, 0], [16.5, 'D5', 0.45, 1], [17, 'E5', 0.9, 2], [18, 'G5', 0.9, 3], [19, 'E5', 0.9, 1],
  [20, 'F5', 0.45, 2], [20.5, 'G5', 0.45, 3], [21, 'A5', 0.9, 3], [22, 'G5', 1.7, 2],
  [24, 'A5', 0.7, 3], [24.75, 'G5', 0.7, 2], [25.5, 'E5', 0.45, 1], [26, 'D5', 0.9, 0], [27, 'E5', 0.9, 1],
  [28, 'G5', 0.9, 2], [29, 'D5', 0.9, 0], [30, 'C5', 1.8, 1],
];

const islandBreezeBass = (bar) => {
  const roots = ['C3', 'G2', 'A2', 'F2', 'C3', 'F2', 'G2', 'C3'];
  const r = roots[bar % roots.length];
  return [
    [0, r, 0.7],
    [1.5, r, 0.7],
    [3, 'G2', 0.5],
  ];
};

const islandBreezeChords = (bar) => {
  const prog = [
    ['C4', 'E4', 'G4'],
    ['G3', 'B3', 'D4'],
    ['A3', 'C4', 'E4'],
    ['F3', 'A3', 'C4'],
  ];
  const c = prog[bar % prog.length];
  return [
    [0.75, c, 0.5],
    [2.25, c, 0.5],
  ];
};

// 8. 星光圓舞曲 (Starlight Waltz) - 夢幻三拍鐘琴, 3/4 拍, 132 BPM
const starlightWaltzMelody = [
  [0, 'G4', 0.9, 0], [1, 'C5', 0.9, 1], [2, 'E5', 0.9, 2],
  [3, 'G5', 1.8, 3], [5, 'E5', 0.9, 2],
  [6, 'F5', 0.9, 2], [7, 'D5', 0.9, 1], [8, 'B4', 0.9, 0],
  [9, 'C5', 1.8, 1], [11, 'G4', 0.9, 0],

  [12, 'A4', 0.9, 0], [13, 'C5', 0.9, 1], [14, 'F5', 0.9, 3],
  [15, 'E5', 1.8, 2], [17, 'C5', 0.9, 1],
  [18, 'D5', 0.9, 1], [19, 'E5', 0.9, 2], [20, 'F5', 0.9, 3],
  [21, 'D5', 2.7, 1],

  [24, 'G5', 0.9, 3], [25, 'E5', 0.9, 2], [26, 'C5', 0.9, 1],
  [27, 'A5', 1.8, 3], [29, 'F5', 0.9, 2],
  [30, 'G5', 0.9, 3], [31, 'D5', 0.9, 1], [32, 'B4', 0.9, 0],
  [33, 'C5', 2.8, 1],
];

const starlightWaltzBass = (bar) => {
  const roots = ['C3', 'C3', 'G2', 'C3', 'F2', 'C3', 'G2', 'G2', 'C3', 'F2', 'G2', 'C3'];
  return [[0, roots[bar % roots.length], 0.9]];
};

const starlightWaltzChords = (bar) => {
  const prog = [
    ['C4', 'E4', 'G4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'],
    ['F3', 'A3', 'C4'], ['C4', 'E4', 'G4'], ['G3', 'B3', 'D4'], ['G3', 'B3', 'D4'],
    ['C4', 'E4', 'G4'], ['F3', 'A3', 'C4'], ['G3', 'B3', 'D4'], ['C4', 'E4', 'G4'],
  ];
  const c = prog[bar % prog.length];
  return [
    [1, c, 0.5],
    [2, c, 0.5],
  ];
};

export const SONGS = [
  {
    id: 'jingle-bells',
    title: 'Jingle Bells (鈴兒響叮噹)',
    styleTag: '🔔 鐘琴節慶',
    subtitle: '輕快電子鈴音・4/4 拍強節奏',
    instrument: 'bell',
    bassStyle: 'warm',
    bpm: 128,
    leadInBeats: 4,
    totalBeats: 64,
    passRatio: 0.6,
    ...buildNotes(jingleMelody, jingleBass, 64, 4, { drumStyle: 'festive' }),
  },
  {
    id: 'we-wish-you',
    title: 'We Wish You a Merry Christmas',
    styleTag: '🔔 三拍派對',
    subtitle: '歡樂三拍圓舞曲・節慶派對風',
    instrument: 'bell',
    bassStyle: 'warm',
    bpm: 138,
    leadInBeats: 3,
    totalBeats: 49,
    passRatio: 0.6,
    ...buildNotes(wishMelody, wishBass, 49, 3, { drumStyle: 'festive' }),
  },
  {
    id: 'twinkle-jazz',
    title: '小星星爵士漫步 (Twinkle Jazz)',
    styleTag: '🎹 輕爵士電鋼琴',
    subtitle: '暖色電鋼琴＋Walking Bass 律動',
    instrument: 'epiano',
    bassStyle: 'warm',
    bpm: 112,
    leadInBeats: 4,
    totalBeats: 48,
    passRatio: 0.6,
    ...buildNotes(twinkleJazzMelody, twinkleJazzBass, 48, 4, {
      chordPattern: twinkleJazzChords,
      drumStyle: 'pop',
    }),
  },
  {
    id: 'pixel-hero',
    title: '像素勇者大冒險 (Pixel Hero)',
    styleTag: '🕹️ 8-bit 電玩',
    subtitle: '復古方波遊戲配樂・熱血連擊挑戰',
    instrument: 'chiptune',
    bassStyle: 'punch',
    bpm: 142,
    leadInBeats: 4,
    totalBeats: 48,
    passRatio: 0.6,
    ...buildNotes(pixelHeroMelody, pixelHeroBass, 48, 4, {
      drumStyle: 'chiptune',
    }),
  },
  {
    id: 'neon-runner',
    title: '霓虹夜奔 (Neon Runner)',
    styleTag: '⚡ Synthwave 電音',
    subtitle: '合成器掃頻＋四四拍重低音舞曲',
    instrument: 'synth',
    bassStyle: 'punch',
    bpm: 134,
    leadInBeats: 4,
    totalBeats: 48,
    passRatio: 0.6,
    ...buildNotes(neonRunnerMelody, neonRunnerBass, 48, 4, {
      chordPattern: neonRunnerChords,
      drumStyle: 'edm',
    }),
  },
  {
    id: 'canon-spark',
    title: '卡農變奏・星空音樂盒',
    styleTag: '🎻 古典弦樂',
    subtitle: '經典卡農和弦＋漸進十六分變奏',
    instrument: 'strings',
    bassStyle: 'warm',
    bpm: 108,
    leadInBeats: 4,
    totalBeats: 48,
    passRatio: 0.6,
    ...buildNotes(canonSparkMelody, canonSparkBass, 48, 4, {
      chordPattern: canonSparkChords,
      drumStyle: 'pop',
    }),
  },
  {
    id: 'island-breeze',
    title: '海島陽光漫步 (Island Breeze)',
    styleTag: '🌴 熱帶木琴',
    subtitle: '清脆木琴跳音＋輕快切分節奏',
    instrument: 'marimba',
    bassStyle: 'warm',
    bpm: 120,
    leadInBeats: 4,
    totalBeats: 32,
    passRatio: 0.6,
    ...buildNotes(islandBreezeMelody, islandBreezeBass, 32, 4, {
      chordPattern: islandBreezeChords,
      drumStyle: 'pop',
    }),
  },
  {
    id: 'starlight-waltz',
    title: '星光圓舞曲 (Starlight Waltz)',
    styleTag: '✨ 夢幻華爾滋',
    subtitle: '優雅三拍流動感＋星空殘響',
    instrument: 'bell',
    bassStyle: 'warm',
    bpm: 132,
    leadInBeats: 3,
    totalBeats: 36,
    passRatio: 0.6,
    ...buildNotes(starlightWaltzMelody, starlightWaltzBass, 36, 3, {
      chordPattern: starlightWaltzChords,
      drumStyle: 'waltz',
    }),
  },
];
