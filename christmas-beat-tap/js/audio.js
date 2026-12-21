import { NOTE_FREQ } from './songs.js';

/**
 * Web Audio API 多聲部合成器與高精度排程引擎
 * 支援多樂器音色預設（bell / epiano / marimba / chiptune / synth / strings）、
 * 主輸出動態壓縮（防破音）與立體聲空間殘響（Delay FX），
 * 並透過調整拍長來加速，確保「加速不變調」。
 */
export class RhythmAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.compressor = null;
    this.fxSend = null;
    this.noiseBuffer = null;

    this.song = null;
    this.speed = 1.0;
    this.isPlaying = false;
    this.isPaused = false;

    this.songStartAudioTime = 0; // Beat 0 對應的 AudioContext 時間
    this.pausedSongTime = 0;

    this.melodyIdx = 0;
    this.chordIdx = 0;
    this.bassIdx = 0;
    this.drumIdx = 0;
    this.scheduleTimer = null;
  }

  /**
   * 必須在使用者點擊互動時呼叫，以解鎖手機瀏覽器（iOS/Android）音訊限制
   */
  async unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      // 主輸出動態壓縮器，避免多聲部同時發聲時破音
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-16, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.15, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.78;

      this.masterGain.connect(this.compressor);
      this.compressor.connect(this.ctx.destination);

      // 建立立體聲空間延遲殘響匯流排（Stereo Delay FX）
      this.fxSend = this.ctx.createGain();
      this.fxSend.gain.value = 0.24;

      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.21;

      const feedback = this.ctx.createGain();
      feedback.gain.value = 0.26;

      const wetFilter = this.ctx.createBiquadFilter();
      wetFilter.type = 'lowpass';
      wetFilter.frequency.value = 2600;

      this.fxSend.connect(delay);
      delay.connect(wetFilter);
      wetFilter.connect(feedback);
      feedback.connect(delay);
      wetFilter.connect(this.masterGain);

      this.noiseBuffer = this._createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  _createNoiseBuffer() {
    const bufferSize = this.ctx.sampleRate * 0.3;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  getBeatDuration() {
    return 60 / (this.song.bpm * this.speed);
  }

  /**
   * 取得目前歌曲播放進度（秒，相對於 Beat 0；Lead-in 期間為負值）
   */
  getCurrentSongTime() {
    if (!this.ctx) return 0;
    if (this.isPaused) return this.pausedSongTime;
    return this.ctx.currentTime - this.songStartAudioTime;
  }

  start(song, speed = 1.0) {
    this.stop();
    this.song = song;
    this.speed = speed;
    this.isPlaying = true;
    this.isPaused = false;

    this.melodyIdx = 0;
    this.chordIdx = 0;
    this.bassIdx = 0;
    this.drumIdx = 0;

    const leadInSeconds = song.leadInBeats * this.getBeatDuration();
    this.songStartAudioTime = this.ctx.currentTime + leadInSeconds;

    // 排程前奏預備拍（節拍提示音，讓玩家知道何時開始）
    const beatDur = this.getBeatDuration();
    for (let i = 0; i < song.leadInBeats; i++) {
      const clickTime = this.ctx.currentTime + i * beatDur;
      const isLastCountIn = i === song.leadInBeats - 1;
      this._playCountInClick(clickTime, isLastCountIn);
    }

    this.scheduleTimer = setInterval(() => this._scheduler(), 25);
  }

  _playCountInClick(time, isAccent) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isAccent ? 987.77 : 659.25, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(isAccent ? 0.28 : 0.18, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + 0.09);
  }

  pause() {
    if (!this.isPlaying || this.isPaused) return;
    this.pausedSongTime = this.getCurrentSongTime();
    this.isPaused = true;
    clearInterval(this.scheduleTimer);
    this.scheduleTimer = null;
  }

  resume() {
    if (!this.isPlaying || !this.isPaused) return;
    this.songStartAudioTime = this.ctx.currentTime - this.pausedSongTime;
    this.isPaused = false;
    this.scheduleTimer = setInterval(() => this._scheduler(), 25);
  }

  stop() {
    this.isPlaying = false;
    this.isPaused = false;
    if (this.scheduleTimer) {
      clearInterval(this.scheduleTimer);
      this.scheduleTimer = null;
    }
  }

  _scheduler() {
    if (!this.isPlaying || this.isPaused || !this.ctx) return;

    const lookAhead = 0.14; // 預先排程 140ms 內的音符，確保零卡頓
    const beatDur = this.getBeatDuration();
    const horizon = this.ctx.currentTime + lookAhead;
    const instrument = this.song.instrument || 'bell';
    const bassStyle = this.song.bassStyle || 'warm';

    while (this.melodyIdx < this.song.melody.length) {
      const m = this.song.melody[this.melodyIdx];
      const t = this.songStartAudioTime + m.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playLeadNote(NOTE_FREQ[m.note], t, m.dur * beatDur, instrument);
      }
      this.melodyIdx++;
    }

    const chords = this.song.chords || [];
    while (this.chordIdx < chords.length) {
      const c = chords[this.chordIdx];
      const t = this.songStartAudioTime + c.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playChord(c.notes, t, c.dur * beatDur, instrument);
      }
      this.chordIdx++;
    }

    while (this.bassIdx < this.song.bass.length) {
      const b = this.song.bass[this.bassIdx];
      const t = this.songStartAudioTime + b.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playBass(NOTE_FREQ[b.note], t, b.dur * beatDur, bassStyle);
      }
      this.bassIdx++;
    }

    while (this.drumIdx < this.song.drums.length) {
      const d = this.song.drums[this.drumIdx];
      const t = this.songStartAudioTime + d.beat * beatDur;
      if (t > horizon) break;
      if (t >= this.ctx.currentTime - 0.05) {
        this._playDrum(d.type, t);
      }
      this.drumIdx++;
    }
  }

  /**
   * 依曲風選擇主奏樂器音色
   */
  _playLeadNote(freq, time, dur, instrument) {
    if (!freq) return;
    const safeDur = Math.max(0.08, dur);

    switch (instrument) {
      case 'epiano':
        this._synthEPiano(freq, time, safeDur);
        break;
      case 'marimba':
        this._synthMarimba(freq, time, safeDur);
        break;
      case 'chiptune':
        this._synthChiptune(freq, time, safeDur);
        break;
      case 'synth':
        this._synthLead(freq, time, safeDur);
        break;
      case 'strings':
        this._synthStrings(freq, time, safeDur);
        break;
      case 'bell':
      default:
        this._synthBell(freq, time, safeDur);
        break;
    }
  }

  _connectWithFX(node, wetLevel = 0.25) {
    node.connect(this.masterGain);
    if (this.fxSend && wetLevel > 0) {
      const sendGain = this.ctx.createGain();
      sendGain.gain.value = wetLevel;
      node.connect(sendGain);
      sendGain.connect(this.fxSend);
    }
  }

  _synthBell(freq, time, dur) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.24, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.28, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.06);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    this._connectWithFX(gain, 0.3);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.08);
    osc2.stop(time + dur + 0.08);
  }

  _synthEPiano(freq, time, dur) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 2, time);
    osc2.detune.setValueAtTime(4, time);

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.22, time);
    g2.gain.exponentialRampToValueAtTime(0.03, time + Math.min(0.25, dur));

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, time);
    filter.frequency.exponentialRampToValueAtTime(950, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.32, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.14);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    this._connectWithFX(gain, 0.32);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.16);
    osc2.stop(time + dur + 0.16);
  }

  _synthMarimba(freq, time, dur) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq * 4, time); // 木琴敲擊四倍泛音

    const g2 = this.ctx.createGain();
    g2.gain.setValueAtTime(0.26, time);
    g2.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    const decay = Math.min(dur + 0.05, 0.42);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.34, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + decay);

    osc1.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    this._connectWithFX(gain, 0.2);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + decay + 0.03);
    osc2.stop(time + decay + 0.03);
  }

  _synthChiptune(freq, time, dur) {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.16, time + 0.005);
    gain.gain.setValueAtTime(0.14, time + dur * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.02);

    osc.connect(filter);
    filter.connect(gain);
    this._connectWithFX(gain, 0.12);

    osc.start(time);
    osc.stop(time + dur + 0.04);
  }

  _synthLead(freq, time, dur) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc1.detune.setValueAtTime(-9, time);
    osc2.detune.setValueAtTime(9, time);

    filter.type = 'lowpass';
    filter.Q.value = 3.2;
    filter.frequency.setValueAtTime(900, time);
    filter.frequency.linearRampToValueAtTime(3600, time + 0.04);
    filter.frequency.exponentialRampToValueAtTime(1200, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.17, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.08);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    this._connectWithFX(gain, 0.35);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.1);
    osc2.stop(time + dur + 0.1);
  }

  _synthStrings(freq, time, dur) {
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, time);
    osc2.frequency.setValueAtTime(freq, time);
    osc1.detune.setValueAtTime(6, time);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, time);

    const attack = Math.min(0.06, dur * 0.25);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.19, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur + 0.18);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    this._connectWithFX(gain, 0.42);

    osc1.start(time);
    osc2.start(time);
    osc1.stop(time + dur + 0.2);
    osc2.stop(time + dur + 0.2);
  }

  /**
   * 飽滿多聲部和弦合成（支援長音 Pad、切分 Comping 與 8-bit 風格）
   */
  _playChord(notes, time, dur, instrument) {
    if (!notes || !notes.length) return;
    const safeDur = Math.max(0.08, dur);
    const isChip = instrument === 'chiptune';
    const isSynth = instrument === 'synth';

    // 依聲部數量自動平衡音量，避免 4 音七和弦過大聲
    const voiceScale = 3 / Math.max(3, notes.length);
    const peak = (isChip ? 0.052 : isSynth ? 0.09 : 0.095) * voiceScale;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = isSynth ? 1.8 : 0.8;
    filter.frequency.setValueAtTime(isSynth ? 2400 : 1950, time);
    filter.frequency.exponentialRampToValueAtTime(900, time + safeDur + 0.08);

    const attack = Math.min(0.04, safeDur * 0.25);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peak, time + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, time + safeDur + 0.14);

    filter.connect(gain);
    this._connectWithFX(gain, isChip ? 0.16 : 0.36);

    for (const noteName of notes) {
      const freq = NOTE_FREQ[noteName];
      if (!freq) continue;

      const osc1 = this.ctx.createOscillator();
      osc1.type = isChip ? 'square' : isSynth ? 'sawtooth' : 'triangle';
      osc1.frequency.setValueAtTime(freq, time);
      osc1.detune.setValueAtTime(-6, time);
      osc1.connect(filter);
      osc1.start(time);
      osc1.stop(time + safeDur + 0.16);

      // 非 8-bit 時疊加第二層微失諧泛音，製造合唱般的厚實空間感
      if (!isChip) {
        const osc2 = this.ctx.createOscillator();
        osc2.type = isSynth ? 'triangle' : 'sine';
        osc2.frequency.setValueAtTime(freq, time);
        osc2.detune.setValueAtTime(7, time);
        osc2.connect(filter);
        osc2.start(time);
        osc2.stop(time + safeDur + 0.16);
      }
    }
  }

  _playBass(freq, time, dur, bassStyle = 'warm') {
    if (!freq) return;
    const safeDur = Math.max(0.08, dur);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (bassStyle === 'punch') {
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(650, time);
      filter.frequency.exponentialRampToValueAtTime(180, time + safeDur);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.22, time + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, time + safeDur);

      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, time);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.25, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + safeDur);

      osc.connect(gain);
    }

    gain.connect(this.masterGain);
    osc.start(time);
    osc.stop(time + safeDur + 0.04);
  }

  _playDrum(type, time) {
    if (type === 'kick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.frequency.setValueAtTime(140, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.12);
      gain.gain.setValueAtTime(0.46, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.16);
    } else if (type === 'snare') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.11);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.12);
    } else if (type === 'clap') {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 1.4;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.22, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
      src.connect(filter);
      filter.connect(gain);
      this._connectWithFX(gain, 0.25);
      src.start(time);
      src.stop(time + 0.14);
    } else {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 6500;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.06, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.05);
    }
  }

  /**
   * 玩家擊中時的即時回饋音效
   */
  playHitFeedback(isPerfect) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isPerfect ? 1046.5 : 880, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }
}
