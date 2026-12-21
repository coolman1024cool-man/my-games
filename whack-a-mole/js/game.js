import { MoleAudioEngine } from './audio.js';

const DIFFICULTY_PRESETS = {
  kids_3_5: {
    id: 'kids_3_5',
    label: '3–5 歲初級',
    defaultGrid: 2,
    durationSec: 40,
    spawnIntervalMs: 1100,
    minSpawnIntervalMs: 850,
    stayMs: 2100,
    minStayMs: 1650,
    maxActive: 1,
    goldenChance: 0.15,
    bombChance: 0, // 3-5歲不出現炸彈，避免挫折
    bombPenalty: 0,
    bgmBpm: 114,
  },
  kids_5_8: {
    id: 'kids_5_8',
    label: '5–8 歲中級',
    defaultGrid: 3,
    durationSec: 45,
    spawnIntervalMs: 780,
    minSpawnIntervalMs: 560,
    stayMs: 1450,
    minStayMs: 1050,
    maxActive: 2,
    goldenChance: 0.18,
    bombChance: 0.08,
    bombPenalty: 15,
    bgmBpm: 124,
  },
  adult: {
    id: 'adult',
    label: '成人進階',
    defaultGrid: 4,
    durationSec: 45,
    spawnIntervalMs: 540,
    minSpawnIntervalMs: 340,
    stayMs: 920,
    minStayMs: 620,
    maxActive: 3,
    goldenChance: 0.16,
    bombChance: 0.16,
    bombPenalty: 30,
    bgmBpm: 134,
  },
};

class WhackAMoleGame {
  constructor() {
    this.audio = new MoleAudioEngine();

    // DOM 元素
    this.hud = document.getElementById('hud');
    this.hudTime = document.getElementById('hud-time');
    this.hudCombo = document.getElementById('hud-combo');
    this.hudScore = document.getElementById('hud-score');
    this.timeProgress = document.getElementById('time-progress');

    this.boardEl = document.getElementById('board');
    this.countdownOverlay = document.getElementById('countdown-overlay');
    this.countdownNumber = document.getElementById('countdown-number');
    this.countdownText = document.getElementById('countdown-text');

    this.screenMenu = document.getElementById('screen-menu');
    this.screenResult = document.getElementById('screen-result');
    this.screenPause = document.getElementById('screen-pause');
    this.menuBestScoreEl = document.getElementById('menu-best-score');

    this.difficultyBtns = Array.from(document.querySelectorAll('#difficulty-selector .seg-btn'));
    this.gridBtns = Array.from(document.querySelectorAll('#grid-selector .seg-btn'));
    this.bgmBtn = document.getElementById('btn-bgm');
    this.appEl = document.getElementById('app');
    this.bombFlashEl = document.getElementById('bomb-flash');

    // 狀態與記憶設定
    this.bgmEnabled = localStorage.getItem('mole_bgm_enabled') !== 'false';
    this.audio.setBgmEnabled(this.bgmEnabled);
    this._updateBgmBtn();
    this.difficultyKey = localStorage.getItem('mole_difficulty') || 'kids_3_5';
    if (!DIFFICULTY_PRESETS[this.difficultyKey]) this.difficultyKey = 'kids_3_5';
    const savedGrid = Number(localStorage.getItem('mole_grid') || DIFFICULTY_PRESETS[this.difficultyKey].defaultGrid);
    this.gridSize = [2, 3, 4, 5].includes(savedGrid) ? savedGrid : 2;

    this.state = 'MENU'; // MENU | COUNTDOWN | PLAYING | PAUSED | RESULT
    this.holes = [];
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hitCount = 0;
    this.timeLeft = 45;

    this.countdownTimer = null;
    this.tickTimer = null;
    this.spawnTimer = null;

    this._bindEvents();
    this._syncSelectors();
    this._renderBoard();
  }

  _getPreset() {
    return DIFFICULTY_PRESETS[this.difficultyKey] || DIFFICULTY_PRESETS.kids_3_5;
  }

  _getBestKey() {
    return `mole_best_${this.difficultyKey}_${this.gridSize}`;
  }

  _getBestScore() {
    return Number(localStorage.getItem(this._getBestKey()) || 0);
  }

  _syncSelectors() {
    for (const btn of this.difficultyBtns) {
      btn.classList.toggle('active', btn.dataset.difficulty === this.difficultyKey);
    }
    for (const btn of this.gridBtns) {
      btn.classList.toggle('active', Number(btn.dataset.grid) === this.gridSize);
    }
    this.menuBestScoreEl.textContent = `${this._getBestScore()} 分`;
  }

  _bindEvents() {
    for (const btn of this.difficultyBtns) {
      btn.addEventListener('click', () => {
        const nextDiff = btn.dataset.difficulty;
        if (!DIFFICULTY_PRESETS[nextDiff]) return;
        this.difficultyKey = nextDiff;
        this.gridSize = DIFFICULTY_PRESETS[nextDiff].defaultGrid;
        localStorage.setItem('mole_difficulty', this.difficultyKey);
        localStorage.setItem('mole_grid', String(this.gridSize));
        this._syncSelectors();
        this._renderBoard();
      });
    }

    for (const btn of this.gridBtns) {
      btn.addEventListener('click', () => {
        const nextGrid = Number(btn.dataset.grid);
        if (![2, 3, 4, 5].includes(nextGrid)) return;
        this.gridSize = nextGrid;
        localStorage.setItem('mole_grid', String(this.gridSize));
        this._syncSelectors();
        this._renderBoard();
      });
    }

    document.getElementById('btn-start').addEventListener('click', () => this.startGame());
    this.bgmBtn.addEventListener('click', () => {
      this.bgmEnabled = !this.bgmEnabled;
      localStorage.setItem('mole_bgm_enabled', String(this.bgmEnabled));
      this.audio.setBgmEnabled(this.bgmEnabled);
      this._updateBgmBtn();
    });
    document.getElementById('btn-pause').addEventListener('click', () => this.pauseGame());
    document.getElementById('btn-resume').addEventListener('click', () => this.resumeGame());
    document.getElementById('btn-pause-retry').addEventListener('click', () => this.startGame());
    document.getElementById('btn-pause-menu').addEventListener('click', () => this.showMenu());
    document.getElementById('btn-retry').addEventListener('click', () => this.startGame());
    document.getElementById('btn-back-menu').addEventListener('click', () => this.showMenu());
  }

  _renderBoard() {
    this.boardEl.className = `board grid-${this.gridSize}`;
    this.boardEl.innerHTML = '';
    this.holes = [];

    const total = this.gridSize * this.gridSize;
    for (let i = 0; i < total; i++) {
      const cell = document.createElement('div');
      cell.className = 'hole-cell';
      cell.innerHTML = `
        <div class="hole-back"></div>
        <div class="hole-mask">
          <div class="mole">
            <span class="mole-crown">👑</span>
            <span class="bomb-icon">💣</span>
            <div class="mole-face">
              <div class="mole-eyes">
                <span class="eye"></span>
                <span class="eye"></span>
              </div>
              <div class="mole-nose"></div>
              <div class="mole-belly"></div>
            </div>
          </div>
        </div>
        <div class="hole-front"></div>
      `;

      cell.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this._whackHole(i);
      });

      this.boardEl.appendChild(cell);
      this.holes.push({
        el: cell,
        active: false,
        type: 'normal', // normal | golden | bomb
        whacked: false,
        hideTimer: null,
      });
    }
  }

  _clearAllTimers() {
    clearInterval(this.countdownTimer);
    clearInterval(this.tickTimer);
    clearTimeout(this.spawnTimer);
    this.countdownTimer = null;
    this.tickTimer = null;
    this.spawnTimer = null;

    for (const h of this.holes) {
      clearTimeout(h.hideTimer);
      h.hideTimer = null;
      h.active = false;
      h.whacked = false;
      h.el.classList.remove('up', 'whacked', 'golden', 'bomb');
    }
  }

  async startGame() {
    await this.audio.unlock();
    this._clearAllTimers();
    this._renderBoard();

    const preset = this._getPreset();
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.hitCount = 0;
    this.timeLeft = preset.durationSec;

    this.screenMenu.classList.add('hidden');
    this.screenResult.classList.add('hidden');
    this.screenPause.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this._updateHUD();

    // 3 秒準備倒數
    this.state = 'COUNTDOWN';
    let count = 3;
    this.countdownNumber.textContent = String(count);
    this.countdownText.textContent = '準備打地鼠！';
    this.countdownOverlay.classList.remove('hidden');
    this.audio.playCountdown(false);

    this.countdownTimer = setInterval(() => {
      count -= 1;
      if (count > 0) {
        this.countdownNumber.textContent = String(count);
        this.audio.playCountdown(false);
      } else {
        clearInterval(this.countdownTimer);
        this.countdownTimer = null;
        this.countdownNumber.textContent = 'GO!';
        this.countdownText.textContent = '開始！';
        this.audio.playCountdown(true);
        setTimeout(() => {
          if (this.state !== 'COUNTDOWN') return;
          this.countdownOverlay.classList.add('hidden');
          this._beginPlaying();
        }, 420);
      }
    }, 850);
  }

  _updateBgmBtn() {
    if (!this.bgmBtn) return;
    this.bgmBtn.textContent = this.bgmEnabled ? '🔊' : '🔇';
    this.bgmBtn.setAttribute('aria-label', this.bgmEnabled ? '關閉背景音樂' : '開啟背景音樂');
  }

  _beginPlaying() {
    this.state = 'PLAYING';
    this.audio.startBgm(this._getPreset().bgmBpm);
    this._startClock();
    this._scheduleNextSpawn(150);
  }

  _startClock() {
    this.tickTimer = setInterval(() => {
      if (this.state !== 'PLAYING') return;
      this.timeLeft = Math.max(0, Number((this.timeLeft - 0.1).toFixed(1)));
      this._updateHUD();
      if (this.timeLeft <= 0) {
        this._finishGame();
      }
    }, 100);
  }

  _scheduleNextSpawn(customDelay = null) {
    if (this.state !== 'PLAYING') return;
    const preset = this._getPreset();
    const elapsedRatio = 1 - this.timeLeft / preset.durationSec;

    // 隨剩餘時間微幅加快節奏，越玩越刺激
    const interval = customDelay !== null
      ? customDelay
      : Math.round(
          preset.spawnIntervalMs - (preset.spawnIntervalMs - preset.minSpawnIntervalMs) * elapsedRatio
        );

    this.spawnTimer = setTimeout(() => {
      if (this.state !== 'PLAYING') return;
      this._spawnMole();
      this._scheduleNextSpawn();
    }, interval);
  }

  _spawnMole() {
    const preset = this._getPreset();
    const activeCount = this.holes.filter((h) => h.active).length;
    if (activeCount >= preset.maxActive) return;

    const available = this.holes
      .map((h, idx) => ({ h, idx }))
      .filter((item) => !item.h.active);
    if (available.length === 0) return;

    const chosen = available[Math.floor(Math.random() * available.length)];
    const hole = chosen.h;

    const roll = Math.random();
    let type = 'normal';
    if (roll < preset.bombChance) {
      type = 'bomb';
    } else if (roll < preset.bombChance + preset.goldenChance) {
      type = 'golden';
    }

    hole.active = true;
    hole.whacked = false;
    hole.type = type;
    hole.el.classList.remove('whacked', 'golden', 'bomb');
    if (type === 'golden') hole.el.classList.add('golden');
    if (type === 'bomb') hole.el.classList.add('bomb');
    hole.el.classList.add('up');

    this.audio.playPop();

    const elapsedRatio = 1 - this.timeLeft / preset.durationSec;
    const baseStay = preset.stayMs - (preset.stayMs - preset.minStayMs) * elapsedRatio;
    const stay = type === 'golden' ? baseStay * 0.85 : baseStay;

    hole.hideTimer = setTimeout(() => {
      this._hideHole(chosen.idx, false);
    }, stay);
  }

  _hideHole(idx, wasWhacked) {
    const hole = this.holes[idx];
    if (!hole || !hole.active) return;
    clearTimeout(hole.hideTimer);
    hole.hideTimer = null;

    if (!wasWhacked && hole.type !== 'bomb' && this.difficultyKey === 'adult') {
      this.combo = 0;
      this._updateHUD();
    }

    hole.active = false;
    hole.el.classList.remove('up');
  }

  _whackHole(idx) {
    if (this.state !== 'PLAYING') return;
    const hole = this.holes[idx];
    if (!hole || !hole.active || hole.whacked) return;

    hole.whacked = true;
    clearTimeout(hole.hideTimer);
    hole.el.classList.add('whacked');

    const preset = this._getPreset();
    if (hole.type === 'bomb') {
      this.combo = 0;
      this.score = Math.max(0, this.score - preset.bombPenalty);
      this.audio.playBomb();
      this._triggerExplosionFx(hole.el);
      this._spawnPopText(hole.el, `💥 -${preset.bombPenalty} 分`, true);
      if (navigator.vibrate) navigator.vibrate([120, 40, 180, 40, 100]);
    } else {
      const isGolden = hole.type === 'golden';
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.hitCount += 1;

      const basePts = isGolden ? 30 : 10;
      const bonus = Math.min(20, Math.floor(this.combo / 5) * 5);
      const gained = basePts + bonus;
      this.score += gained;

      this.audio.playWhack(isGolden);
      this._spawnPopText(hole.el, isGolden ? `👑 +${gained}` : `+${gained}`, false);
      if (navigator.vibrate) navigator.vibrate(12);
    }

    this._updateHUD();
    hole.hideTimer = setTimeout(() => this._hideHole(idx, true), 200);
  }

  _triggerExplosionFx(cellEl) {
    // 1. 洞口上方超大火光衝擊波 + 飛散火星粒子（極短時間內完整覆蓋洞口上方）
    cellEl.classList.add('exploding');
    const fx = document.createElement('div');
    fx.className = 'explosion-fx';
    fx.innerHTML = `
      <div class="explosion-ring"></div>
      <span class="explosion-emoji">💥</span>
    `;
    const sparkCount = 12;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (Math.PI * 2 * i) / sparkCount;
      const dist = 180 + Math.random() * 100;
      const spark = document.createElement('span');
      spark.className = 'explosion-spark';
      spark.style.setProperty('--tx', `${Math.round(Math.cos(angle) * dist)}px`);
      spark.style.setProperty('--ty', `${Math.round(Math.sin(angle) * dist)}px`);
      fx.appendChild(spark);
    }
    cellEl.appendChild(fx);
    setTimeout(() => {
      fx.remove();
      cellEl.classList.remove('exploding');
    }, 360);

    // 2. 全螢幕震動與邊緣火海閃光（重新觸發確保連續按到炸彈也流暢）
    this.appEl.classList.remove('screen-shake');
    void this.appEl.offsetWidth;
    this.appEl.classList.add('screen-shake');

    this.bombFlashEl.classList.add('hidden');
    void this.bombFlashEl.offsetWidth;
    this.bombFlashEl.classList.remove('hidden');
    clearTimeout(this._flashTimer);
    this._flashTimer = setTimeout(() => {
      this.bombFlashEl.classList.add('hidden');
      this.appEl.classList.remove('screen-shake');
    }, 480);
  }

  _spawnPopText(cellEl, text, isBomb) {
    const el = document.createElement('span');
    el.className = isBomb ? 'pop-text bomb-hit' : 'pop-text';
    el.textContent = text;
    cellEl.appendChild(el);
    setTimeout(() => el.remove(), 560);
  }

  _updateHUD() {
    const preset = this._getPreset();
    this.hudTime.textContent = `${Math.ceil(this.timeLeft)}s`;
    this.hudCombo.textContent = String(this.combo);
    this.hudScore.textContent = String(this.score);
    const ratio = Math.max(0, Math.min(100, (this.timeLeft / preset.durationSec) * 100));
    this.timeProgress.style.width = `${ratio}%`;
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.audio.stopBgm();
    this._clearAllTimers();
    this.screenPause.classList.remove('hidden');
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.screenPause.classList.add('hidden');
    this.audio.startBgm(this._getPreset().bgmBpm);
    this._startClock();
    this._scheduleNextSpawn(250);
  }

  showMenu() {
    this.audio.stopBgm();
    this._clearAllTimers();
    this.state = 'MENU';
    this.countdownOverlay.classList.add('hidden');
    this.hud.classList.add('hidden');
    this.screenPause.classList.add('hidden');
    this.screenResult.classList.add('hidden');
    this.screenMenu.classList.remove('hidden');
    this._syncSelectors();
  }

  _finishGame() {
    this.audio.stopBgm();
    this._clearAllTimers();
    this.state = 'RESULT';
    this.hud.classList.add('hidden');
    this.audio.playFinish();

    const preset = this._getPreset();
    const prevBest = this._getBestScore();
    const isNewRecord = this.score > prevBest;
    const best = Math.max(prevBest, this.score);
    if (isNewRecord) {
      localStorage.setItem(this._getBestKey(), String(best));
    }

    let stars = '⭐⭐⭐';
    let title = '太厲害了！';
    if (this.difficultyKey !== 'kids_3_5') {
      if (this.score < 80) {
        stars = '⭐';
        title = '繼續加油！';
      } else if (this.score < 180) {
        stars = '⭐⭐';
        title = '表現很棒喔！';
      }
    } else if (this.hitCount === 0) {
      stars = '⭐';
      title = '再試一次看看！';
    }

    document.getElementById('result-stars').textContent = stars;
    document.getElementById('result-title').textContent = isNewRecord ? '🎉 突破最高紀錄！' : title;
    document.getElementById('result-desc').textContent = `${preset.label}（${this.gridSize}×${this.gridSize} 盤面）挑戰完成！`;

    document.getElementById('stat-score').textContent = String(this.score);
    document.getElementById('stat-best').textContent = String(best);
    document.getElementById('stat-hits').textContent = String(this.hitCount);
    document.getElementById('stat-combo').textContent = String(this.maxCombo);

    this.screenResult.classList.remove('hidden');
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new WhackAMoleGame();
});
