/**
 * Web Audio API 可愛打地鼠即時合成音效引擎
 * 無需外部音檔，離線秒開且完全支援手機瀏覽器互動解鎖。
 */
export class MoleAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.bgmGain = null;
    this.noiseBuffer = null;

    this.bgmEnabled = true;
    this.bgmPlaying = false;
    this.bgmTimer = null;
    this.bgmStep = 0;
    this.nextStepTime = 0;
  }

  async unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.68;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmEnabled ? 0.3 : 0;
      this.bgmGain.connect(this.masterGain);

      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  _createNoiseBuffer() {
    const bufferSize = this.ctx.sampleRate * 0.12;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  setBgmEnabled(enabled) {
    this.bgmEnabled = enabled;
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(enabled ? 0.3 : 0, this.ctx.currentTime, 0.04);
    }
  }

  startBgm(bpm = 124) {
    if (!this.ctx) return;
    this.stopBgm();
    this.bgmPlaying = true;
    this.bgmStep = 0;
    this.nextStepTime = this.ctx.currentTime + 0.03;

    const stepDur = 60 / bpm / 2; // 八分音符步長
    this.bgmTimer = setInterval(() => {
      if (!this.bgmPlaying || !this.ctx) return;
      const horizon = this.ctx.currentTime + 0.14;
      while (this.nextStepTime <= horizon) {
        this._scheduleBgmStep(this.bgmStep, this.nextStepTime, stepDur);
        this.nextStepTime += stepDur;
        this.bgmStep = (this.bgmStep + 1) % 32; // 4 小節 × 8 步循環
      }
    }, 25);
  }

  stopBgm() {
    this.bgmPlaying = false;
    if (this.bgmTimer) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  _scheduleBgmStep(step, time, stepDur) {
    if (!this.bgmEnabled) return;

    // 4 小節歡樂進行：C -> G -> Am -> F
    const bars = [
      {
        bass: 130.81, // C3
        chord: [261.63, 329.63, 392.0], // C4-E4-G4
        melody: [523.25, 0, 659.25, 587.33, 523.25, 0, 783.99, 659.25],
      },
      {
        bass: 196.0, // G3
        chord: [246.94, 293.66, 392.0], // B3-D4-G4
        melody: [587.33, 0, 783.99, 659.25, 587.33, 493.88, 587.33, 0],
      },
      {
        bass: 220.0, // A3
        chord: [261.63, 329.63, 440.0], // C4-E4-A4
        melody: [659.25, 0, 880.0, 783.99, 659.25, 0, 523.25, 587.33],
      },
      {
        bass: 174.61, // F3
        chord: [261.63, 349.23, 440.0], // C4-F4-A4
        melody: [698.46, 0, 659.25, 587.33, 523.25, 587.33, 659.25, 0],
      },
    ];

    const barIdx = Math.floor(step / 8);
    const inBar = step % 8;
    const bar = bars[barIdx];

    // 1. 彈性低音 Bass（正拍與跳拍）
    if (inBar === 0 || inBar === 4) {
      this._playBgmTone(bar.bass, time, stepDur * 1.4, 'sine', 0.34);
    } else if (inBar === 2 || inBar === 6) {
      this._playBgmTone(bar.bass * 1.5, time, stepDur * 0.9, 'sine', 0.2);
    }

    // 2. 歡樂節奏三和弦（Ump-Pah 彈跳感）
    if (inBar === 1 || inBar === 3 || inBar === 5 || inBar === 7) {
      for (const freq of bar.chord) {
        this._playBgmTone(freq, time, stepDur * 0.75, 'triangle', 0.11);
      }
      this._playBgmHat(time);
    } else if (inBar === 0 || inBar === 4) {
      this._playBgmKick(time);
    }

    // 3. 輕快木琴感主旋律
    const melFreq = bar.melody[inBar];
    if (melFreq > 0) {
      this._playBgmTone(melFreq, time, stepDur * 0.95, 'triangle', 0.18);
    }
  }

  _playBgmTone(freq, time, dur, type, peakGain) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peakGain, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  _playBgmKick(time) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.frequency.setValueAtTime(125, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.09);
    gain.gain.setValueAtTime(0.28, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
    osc.connect(gain);
    gain.connect(this.bgmGain);
    osc.start(time);
    osc.stop(time + 0.12);
  }

  _playBgmHat(time) {
    if (!this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6000;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.06, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.035);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);
    src.start(time);
    src.stop(time + 0.045);
  }

  playCountdown(isGo = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 523.25, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.25, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.22 : 0.12));
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  playPop() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.07);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playWhack(isGolden = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 敲擊低音「咚」
    const thud = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(220, now);
    thud.frequency.exponentialRampToValueAtTime(90, now + 0.09);
    thudGain.gain.setValueAtTime(0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.11);

    // 清脆獎勵音
    const chime = this.ctx.createOscillator();
    const chimeGain = this.ctx.createGain();
    chime.type = 'sine';
    if (isGolden) {
      chime.frequency.setValueAtTime(783.99, now);
      chime.frequency.setValueAtTime(1046.5, now + 0.06);
      chime.frequency.setValueAtTime(1318.5, now + 0.12);
    } else {
      chime.frequency.setValueAtTime(659.25, now);
      chime.frequency.exponentialRampToValueAtTime(987.77, now + 0.08);
    }
    chimeGain.gain.setValueAtTime(0.18, now);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + (isGolden ? 0.24 : 0.12));
    chime.connect(chimeGain);
    chimeGain.connect(this.masterGain);
    chime.start(now);
    chime.stop(now + 0.25);
  }

  playBomb() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // 1. 低頻重擊「轟！」
    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sawtooth';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.34);
    subGain.gain.setValueAtTime(0.42, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.38);

    // 2. 爆炸白噪音爆裂聲
    if (this.noiseBuffer) {
      const noise = this.ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.28);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.45, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.3);
    }
  }

  playFinish() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }
}
