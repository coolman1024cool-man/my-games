/**
 * 紙寮窩《抄紙與石輪節奏王》遊戲核心引擎
 * 負責狀態管理、Canvas 雙模式繪製（石輪輾料 / 竹簾抄紙）、計分與知識問答流程。
 */
(function () {
  const DATA = window.PAPER_GAME_DATA;
  const STORAGE_KEY = 'zhiliaowo_paper_rhythm_v1';

  // DOM 參照
  const screens = {
    menu: document.getElementById('screen-menu'),
    brief: document.getElementById('screen-brief'),
    play: document.getElementById('screen-play'),
    result: document.getElementById('screen-result')
  };

  const levelListEl = document.getElementById('level-list');
  const totalBestEl = document.getElementById('stat-total-best');
  const clearedCountEl = document.getElementById('stat-cleared');
  const codexCountEl = document.getElementById('stat-codex');

  const briefTitleEl = document.getElementById('brief-title');
  const briefSubEl = document.getElementById('brief-sub');
  const briefTargetEl = document.getElementById('brief-target');
  const briefTipEl = document.getElementById('brief-tip');

  const hudScoreEl = document.getElementById('hud-score');
  const hudTargetEl = document.getElementById('hud-target');
  const hudComboEl = document.getElementById('hud-combo');
  const hudTimeEl = document.getElementById('hud-time');
  const goalBarEl = document.getElementById('goal-bar-fill');
  const phaseBannerEl = document.getElementById('phase-banner');
  const tapBtnEl = document.getElementById('tap-action-btn');

  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');

  // 結果與問答 DOM
  const resTitleEl = document.getElementById('result-title');
  const resScoreEl = document.getElementById('result-score');
  const resStatusEl = document.getElementById('result-status');
  const resStatsEl = document.getElementById('result-stats');
  const quizCardEl = document.getElementById('quiz-card');
  const quizQuestionEl = document.getElementById('quiz-question');
  const quizOptionsEl = document.getElementById('quiz-options');
  const quizFeedbackEl = document.getElementById('quiz-feedback');

  // 圖鑑與音效按鈕
  const soundBtnEl = document.getElementById('btn-sound');
  const codexModalEl = document.getElementById('codex-modal');
  const codexListEl = document.getElementById('codex-list');

  // 遊戲存檔狀態
  let saveState = loadSaveState();
  let selectedLevelId = 1;

  // 進行中關卡狀態
  let currentLevel = null;
  let rafId = null;
  let lastTs = 0;
  let gameActive = false;
  let elapsed = 0;
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let hitCount = 0;
  let missCount = 0;
  let paperSheets = 0;

  // 當前模式（'wheel' 或 'scoop'）
  let activeMode = 'wheel';

  // 石輪模式狀態
  let wheelAngle = 0;
  let spawnTimer = 0;
  let trackItems = []; // { id, angle, kind: 'bamboo' | 'gold' | 'stone', hit: false }

  // 抄紙模式狀態
  let cursorPos = 0.5; // 0 ~ 1
  let cursorDir = 1;
  let scoopCooldown = 0;

  // 視覺粒子與浮動文字
  let floatTexts = []; // { text, x, y, color, life }
  let particles = []; // { x, y, vx, vy, color, life, size }

  function loadSaveState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          bestScores: parsed.bestScores || {},
          clearedLevels: parsed.clearedLevels || [],
          unlockedCodex: parsed.unlockedCodex || ['origin']
        };
      }
    } catch (_) {
      // 忽略儲存空間讀取錯誤
    }
    return {
      bestScores: {},
      clearedLevels: [],
      unlockedCodex: ['origin']
    };
  }

  function persistSaveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saveState));
    } catch (_) {
      // 忽略儲存空間寫入錯誤
    }
  }

  function showScreen(name) {
    Object.keys(screens).forEach((key) => {
      screens[key].classList.toggle('active', key === name);
    });
  }

  function renderMenu() {
    const bestSum = Object.values(saveState.bestScores).reduce((acc, v) => acc + Number(v || 0), 0);
    totalBestEl.textContent = bestSum.toLocaleString();
    clearedCountEl.textContent = `${saveState.clearedLevels.length} / ${DATA.levels.length}`;
    codexCountEl.textContent = `${saveState.unlockedCodex.length} / ${DATA.codex.length}`;

    levelListEl.innerHTML = '';
    DATA.levels.forEach((lvl) => {
      const best = saveState.bestScores[lvl.id] || 0;
      const isCleared = saveState.clearedLevels.includes(lvl.id);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `level-btn ${lvl.id === selectedLevelId ? 'selected' : ''}`;
      btn.innerHTML = `
        <div class="level-info">
          <h3>${lvl.title} ${isCleared ? '✅' : ''}</h3>
          <p>${lvl.subtitle}</p>
        </div>
        <div class="level-meta">
          <span class="level-target">過關 ${lvl.targetScore} 分</span>
          <span class="level-best">最高 ${best} 分</span>
        </div>
      `;
      btn.addEventListener('click', () => {
        selectedLevelId = lvl.id;
        renderMenu();
      });
      levelListEl.appendChild(btn);
    });
  }

  function openBrief(levelId) {
    const lvl = DATA.levels.find((l) => l.id === levelId) || DATA.levels[0];
    currentLevel = lvl;
    briefTitleEl.textContent = lvl.title;
    briefSubEl.textContent = lvl.subtitle;
    briefTargetEl.textContent = `過關目標：${lvl.duration} 秒內達成 ${lvl.targetScore.toLocaleString()} 分`;
    briefTipEl.innerHTML = `<strong>📜 紙寮窩職人筆記</strong>${lvl.tip}`;
    showScreen('brief');
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.floor(rect.width * dpr));
    const h = Math.max(240, Math.floor(rect.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function startLevel() {
    if (!currentLevel) return;
    window.paperAudio.ensureContext();

    elapsed = 0;
    score = 0;
    combo = 0;
    maxCombo = 0;
    hitCount = 0;
    missCount = 0;
    paperSheets = 0;

    wheelAngle = 0;
    spawnTimer = 0.25;
    trackItems = [];
    cursorPos = 0.5;
    cursorDir = 1;
    scoopCooldown = 0;
    floatTexts = [];
    particles = [];

    activeMode = currentLevel.mode === 'scoop' ? 'scoop' : 'wheel';
    gameActive = true;

    showScreen('play');
    resizeCanvas();
    updateHud();

    if (rafId) cancelAnimationFrame(rafId);
    lastTs = performance.now();
    rafId = requestAnimationFrame(gameLoop);
  }

  function stopLevel() {
    gameActive = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function updateHud() {
    const remaining = Math.max(0, Math.ceil(currentLevel.duration - elapsed));
    hudScoreEl.textContent = score.toLocaleString();
    hudTargetEl.textContent = currentLevel.targetScore.toLocaleString();
    hudComboEl.textContent = `${combo}x`;
    hudTimeEl.textContent = `${remaining}s`;

    const pct = Math.min(100, Math.round((score / currentLevel.targetScore) * 100));
    goalBarEl.style.width = `${pct}%`;

    if (currentLevel.mode === 'hybrid') {
      const cyclePos = elapsed % 10;
      const soonSwitch = cyclePos >= 8;
      const modeLabel = activeMode === 'wheel' ? '🐂 石輪輾料中' : '🧺 竹簾抄紙中';
      phaseBannerEl.innerHTML = `
        <span>${modeLabel}</span>
        <span>${soonSwitch ? '⚠️ 即將切換工序！' : `已抄竹紙：${paperSheets} 張`}</span>
      `;
    } else if (activeMode === 'wheel') {
      phaseBannerEl.innerHTML = `
        <span>🐂 石輪輾料（點擊竹片，避開灰石）</span>
        <span>連擊倍率 ×${getComboMultiplier().toFixed(1)}</span>
      `;
    } else {
      phaseBannerEl.innerHTML = `
        <span>🧺 竹簾抄紙（對準中央黃金區撈起）</span>
        <span>已抄竹紙：${paperSheets} 張</span>
      `;
    }

    tapBtnEl.textContent = activeMode === 'wheel' ? '🪨 輾壓竹料！（空白鍵）' : '🧺 撈起竹簾！（空白鍵）';
  }

  function getComboMultiplier() {
    if (combo >= 15) return 2.0;
    if (combo >= 8) return 1.5;
    if (combo >= 4) return 1.2;
    return 1.0;
  }

  function addFloatText(text, x, y, color) {
    floatTexts.push({ text, x, y, color, life: 0.75 });
  }

  function spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 60 + Math.random() * 110;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color,
        life: 0.45 + Math.random() * 0.2,
        size: 3 + Math.random() * 4
      });
    }
  }

  function handleActionTap() {
    if (!gameActive) return;
    window.paperAudio.ensureContext();

    const w = canvas.width;
    const h = canvas.height;

    if (activeMode === 'wheel') {
      // 判定區位於底部 Math.PI / 2
      const targetAngle = Math.PI / 2;
      let bestItem = null;
      let bestDiff = Infinity;

      for (const item of trackItems) {
        if (item.hit) continue;
        const diff = Math.abs(normalizeAngleDiff(item.angle, targetAngle));
        if (diff < bestDiff) {
          bestDiff = diff;
          bestItem = item;
        }
      }

      const cx = w / 2;
      const cy = h * 0.48;
      const r = Math.min(w, h) * 0.34;
      const hitX = cx;
      const hitY = cy + r;

      if (!bestItem || bestDiff > 0.42) {
        // 空點不扣分，僅輕微提示
        addFloatText('空揮', hitX, hitY - 26, '#7f8c8d');
        return;
      }

      bestItem.hit = true;

      if (bestItem.kind === 'stone') {
        combo = 0;
        missCount++;
        score = Math.max(0, score - 80);
        window.paperAudio.playMiss();
        addFloatText('誤觸石塊 -80', hitX, hitY - 24, '#c0392b');
        spawnParticles(hitX, hitY, '#7f8c8d', 8);
      } else {
        const isPerfect = bestDiff <= 0.19;
        const base = bestItem.kind === 'gold' ? (isPerfect ? 220 : 130) : (isPerfect ? 140 : 85);
        const pts = Math.round(base * getComboMultiplier());
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        hitCount++;
        score += pts;

        window.paperAudio.playBambooHit(isPerfect ? 'perfect' : 'good');
        addFloatText(`${isPerfect ? 'PERFECT' : 'GOOD'} +${pts}`, hitX, hitY - 28, isPerfect ? '#d9822b' : '#2e7d32');
        spawnParticles(hitX, hitY, bestItem.kind === 'gold' ? '#f5b041' : '#5a9478', isPerfect ? 14 : 8);
      }
    } else {
      // 抄紙模式
      if (scoopCooldown > 0) return;
      scoopCooldown = 0.25;

      const dist = Math.abs(cursorPos - 0.5);
      const pZone = currentLevel.perfectZone || 0.12;
      const gZone = currentLevel.goodZone || 0.26;
      const fx = w * 0.5;
      const fy = h * 0.54;

      if (dist <= pZone) {
        const pts = Math.round(200 * getComboMultiplier());
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        hitCount++;
        paperSheets++;
        score += pts;
        window.paperAudio.playPaperScoop('perfect');
        addFloatText(`特級竹紙 +${pts}`, fx, fy - 35, '#d9822b');
        spawnParticles(fx, fy, '#f5b041', 14);
      } else if (dist <= gZone) {
        const pts = Math.round(115 * getComboMultiplier());
        combo++;
        maxCombo = Math.max(maxCombo, combo);
        hitCount++;
        paperSheets++;
        score += pts;
        window.paperAudio.playPaperScoop('good');
        addFloatText(`標準竹紙 +${pts}`, fx, fy - 35, '#2e7d32');
        spawnParticles(fx, fy, '#5a9478', 9);
      } else {
        combo = 0;
        missCount++;
        window.paperAudio.playMiss();
        addFloatText('紙漿破了！', fx, fy - 35, '#c0392b');
        spawnParticles(fx, fy, '#c0392b', 8);
      }
    }

    updateHud();
  }

  function normalizeAngleDiff(a, b) {
    let d = (a - b) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function gameLoop(ts) {
    if (!gameActive) return;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    elapsed += dt;
    if (elapsed >= currentLevel.duration) {
      finishLevel();
      return;
    }

    // 混合模式每 10 秒切換工序
    if (currentLevel.mode === 'hybrid') {
      const nextMode = Math.floor(elapsed / 10) % 2 === 0 ? 'wheel' : 'scoop';
      if (nextMode !== activeMode) {
        activeMode = nextMode;
        trackItems = [];
        addFloatText(
          activeMode === 'wheel' ? '切換：石輪輾料！' : '切換：竹簾抄紙！',
          canvas.width / 2,
          canvas.height * 0.25,
          '#284b63'
        );
      }
    }

    updatePhysics(dt);
    drawScene();
    updateHud();

    rafId = requestAnimationFrame(gameLoop);
  }

  function updatePhysics(dt) {
    if (activeMode === 'wheel') {
      const spd = currentLevel.wheelSpeed || 1.5;
      wheelAngle += spd * dt;

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnTimer = currentLevel.spawnInterval || 1.1;
        const r = Math.random();
        let kind = 'bamboo';
        if (r < (currentLevel.stoneChance || 0.15)) {
          kind = 'stone';
        } else if (r > 0.82) {
          kind = 'gold';
        }
        // 從頂部（-Math.PI / 2）順時針轉向底部（Math.PI / 2）
        trackItems.push({
          angle: -Math.PI / 2,
          kind,
          hit: false
        });
      }

      const targetAngle = Math.PI / 2;
      for (const item of trackItems) {
        item.angle += spd * dt;
        if (!item.hit && item.angle > targetAngle + 0.42) {
          item.hit = true;
          if (item.kind !== 'stone') {
            combo = 0;
            missCount++;
            addFloatText('漏輾了', canvas.width / 2, canvas.height * 0.82, '#7f8c8d');
          }
        }
      }
      trackItems = trackItems.filter((it) => !it.hit && it.angle < Math.PI * 1.4);
    } else {
      const cSpd = currentLevel.cursorSpeed || 1.65;
      cursorPos += cursorDir * cSpd * dt;
      if (cursorPos >= 1) {
        cursorPos = 1;
        cursorDir = -1;
      } else if (cursorPos <= 0) {
        cursorPos = 0;
        cursorDir = 1;
      }
      if (scoopCooldown > 0) {
        scoopCooldown = Math.max(0, scoopCooldown - dt);
      }
    }

    // 更新浮動文字與粒子
    for (const ft of floatTexts) {
      ft.y -= 36 * dt;
      ft.life -= dt;
    }
    floatTexts = floatTexts.filter((ft) => ft.life > 0);

    for (const pt of particles) {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
    }
    particles = particles.filter((pt) => pt.life > 0);
  }

  function drawScene() {
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // 紙張底紋背景
    ctx.fillStyle = '#f3e7d1';
    ctx.fillRect(0, 0, w, h);

    if (activeMode === 'wheel') {
      drawWheelMode(w, h);
    } else {
      drawScoopMode(w, h);
    }

    // 繪製粒子
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life * 2);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 繪製浮動文字
    ctx.textAlign = 'center';
    ctx.font = `800 ${Math.round(w * 0.044)}px "Noto Sans TC", sans-serif`;
    for (const ft of floatTexts) {
      ctx.globalAlpha = Math.min(1, ft.life * 1.6);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  function drawWheelMode(w, h) {
    const cx = w / 2;
    const cy = h * 0.48;
    const r = Math.min(w, h) * 0.34;

    // 石碾圓槽外圈
    ctx.beginPath();
    ctx.arc(cx, cy, r + 24, 0, Math.PI * 2);
    ctx.fillStyle = '#dcd2be';
    ctx.fill();

    // 石槽軌道
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#9b917d';
    ctx.lineWidth = 34;
    ctx.stroke();

    // 底部判定區高亮圈
    const hitX = cx;
    const hitY = cy + r;
    ctx.beginPath();
    ctx.arc(hitX, hitY, 26, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(217, 130, 43, 0.28)';
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#d9822b';
    ctx.stroke();

    // 軌道上的竹片與石塊
    for (const item of trackItems) {
      const ix = cx + Math.cos(item.angle) * r;
      const iy = cy + Math.sin(item.angle) * r;

      ctx.save();
      ctx.translate(ix, iy);
      ctx.rotate(item.angle + Math.PI / 2);

      if (item.kind === 'stone') {
        ctx.fillStyle = '#636e72';
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(w * 0.032)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('石', 0, 1);
      } else {
        ctx.fillStyle = item.kind === 'gold' ? '#f5b041' : '#4a8c66';
        ctx.strokeStyle = '#24302b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-18, -10, 36, 20, 6);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // 旋轉石輪臂與中心軸
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(wheelAngle);

    ctx.strokeStyle = '#7c5836';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r - 8, 0);
    ctx.stroke();

    // 石輪本體
    ctx.fillStyle = '#7f8c8d';
    ctx.strokeStyle = '#4f5a5c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(r * 0.45, -18, 28, 36, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 中心木樁與水牛標誌
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#5c4028';
    ctx.fill();
    ctx.font = `${Math.round(w * 0.065)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐂', cx, cy + 2);
  }

  function drawScoopMode(w, h) {
    // 紙漿水池背景
    const poolX = w * 0.08;
    const poolY = h * 0.16;
    const poolW = w * 0.84;
    const poolH = h * 0.56;

    ctx.fillStyle = '#d7e8e3';
    ctx.strokeStyle = '#6c8b82';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(poolX, poolY, poolW, poolH, 18);
    ctx.fill();
    ctx.stroke();

    // 水波紋飾
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = poolY + poolH * (0.25 + i * 0.25);
      ctx.beginPath();
      ctx.moveTo(poolX + 20, wy);
      ctx.quadraticCurveTo(w * 0.5, wy + Math.sin(elapsed * 3 + i) * 8, poolX + poolW - 20, wy);
      ctx.stroke();
    }

    // 左上角已抄竹紙疊
    ctx.fillStyle = '#f8e9c6';
    ctx.strokeStyle = '#b99d6b';
    ctx.lineWidth = 2;
    const stackCount = Math.min(8, paperSheets);
    for (let s = 0; s < stackCount; s++) {
      ctx.fillRect(poolX + 18 + s * 2, poolY + 18 - s * 2, 56, 36);
      ctx.strokeRect(poolX + 18 + s * 2, poolY + 18 - s * 2, 56, 36);
    }
    ctx.fillStyle = '#24302b';
    ctx.font = `700 ${Math.round(w * 0.032)}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText(`竹紙 ${paperSheets} 張`, poolX + 18, poolY + 76);

    // 竹簾判定條
    const barX = w * 0.12;
    const barW = w * 0.76;
    const barY = h * 0.52;
    const barH = 34;

    ctx.fillStyle = '#c0392b';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 12);
    ctx.fill();

    const gZone = currentLevel.goodZone || 0.26;
    const pZone = currentLevel.perfectZone || 0.12;

    // 標準區
    ctx.fillStyle = '#4a8c66';
    ctx.fillRect(barX + barW * (0.5 - gZone), barY, barW * gZone * 2, barH);

    // 黃金區
    ctx.fillStyle = '#f5b041';
    ctx.fillRect(barX + barW * (0.5 - pZone), barY, barW * pZone * 2, barH);

    // 外框
    ctx.strokeStyle = '#24302b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 12);
    ctx.stroke();

    // 移動竹簾游標
    const cx = barX + barW * cursorPos;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#284b63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(cx - 10, barY - 12, 20, barH + 24, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#284b63';
    ctx.font = `700 ${Math.round(w * 0.036)}px "Noto Sans TC", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('對準中央黃金區撈起竹簾！', w * 0.5, h * 0.84);
  }

  function finishLevel() {
    stopLevel();

    const passed = score >= currentLevel.targetScore;
    if (passed) {
      window.paperAudio.playClearFanfare();
      if (!saveState.clearedLevels.includes(currentLevel.id)) {
        saveState.clearedLevels.push(currentLevel.id);
      }
      const unlockMap = { 1: 'wheel', 2: 'scoop', 3: 'bamboo' };
      const cardId = unlockMap[currentLevel.id];
      if (cardId && !saveState.unlockedCodex.includes(cardId)) {
        saveState.unlockedCodex.push(cardId);
      }
    }

    const prevBest = saveState.bestScores[currentLevel.id] || 0;
    if (score > prevBest) {
      saveState.bestScores[currentLevel.id] = score;
    }
    persistSaveState();

    renderResult(passed);
    showScreen('result');
  }

  function renderResult(passed) {
    resTitleEl.textContent = `${currentLevel.title} — 結算`;
    resScoreEl.textContent = score.toLocaleString();
    resStatusEl.textContent = passed ? '🎉 恭喜過關！解鎖紙寮窩知識卡' : `差一點！目標為 ${currentLevel.targetScore.toLocaleString()} 分`;
    resStatusEl.className = `status-pill ${passed ? 'pass' : 'fail'}`;
    resStatsEl.textContent = `命中 ${hitCount} 次 ｜ 最高連擊 ${maxCombo}x ｜ 失誤 ${missCount} 次`;

    // 顯示有獎知識加分題
    const q = currentLevel.quiz;
    quizCardEl.style.display = 'block';
    quizQuestionEl.textContent = `💡 文化加分題（答對 +300 分）：${q.question}`;
    quizFeedbackEl.textContent = '';
    quizOptionsEl.innerHTML = '';

    q.options.forEach((opt, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'quiz-opt';
      btn.textContent = opt;
      btn.addEventListener('click', () => {
        const allBtns = quizOptionsEl.querySelectorAll('.quiz-opt');
        allBtns.forEach((b) => {
          b.disabled = true;
        });

        if (idx === q.answerIndex) {
          btn.classList.add('correct');
          score += 300;
          resScoreEl.textContent = score.toLocaleString();
          if (score > (saveState.bestScores[currentLevel.id] || 0)) {
            saveState.bestScores[currentLevel.id] = score;
            persistSaveState();
          }
          window.paperAudio.playBambooHit('perfect');
          quizFeedbackEl.textContent = `✅ 答對了！總分 +300！${q.explanation}`;
        } else {
          btn.classList.add('wrong');
          allBtns[q.answerIndex].classList.add('correct');
          window.paperAudio.playMiss();
          quizFeedbackEl.textContent = `❌ 沒關係！正確答案是「${q.options[q.answerIndex]}」。${q.explanation}`;
        }
      });
      quizOptionsEl.appendChild(btn);
    });
  }

  function renderCodex() {
    codexListEl.innerHTML = '';
    DATA.codex.forEach((item) => {
      const unlocked = saveState.unlockedCodex.includes(item.id);
      const div = document.createElement('div');
      div.className = `codex-item ${unlocked ? '' : 'locked'}`;
      div.innerHTML = unlocked
        ? `<h4>${item.title}</h4><p>${item.body}</p>`
        : `<h4>🔒 尚未解鎖的紙寮窩記憶</h4><p>挑戰並通過更多關卡即可解鎖此篇歷史故事！</p>`;
      codexListEl.appendChild(div);
    });
  }

  // 事件綁定
  document.getElementById('btn-go-brief').addEventListener('click', () => {
    openBrief(selectedLevelId);
  });

  document.getElementById('btn-start-game').addEventListener('click', () => {
    startLevel();
  });

  document.getElementById('btn-brief-back').addEventListener('click', () => {
    renderMenu();
    showScreen('menu');
  });

  document.getElementById('btn-quit-play').addEventListener('click', () => {
    stopLevel();
    renderMenu();
    showScreen('menu');
  });

  document.getElementById('btn-retry').addEventListener('click', () => {
    startLevel();
  });

  document.getElementById('btn-back-menu').addEventListener('click', () => {
    renderMenu();
    showScreen('menu');
  });

  // 舞台與大按鈕雙重觸控支援
  tapBtnEl.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    tapBtnEl.classList.add('pressed');
    handleActionTap();
  });
  tapBtnEl.addEventListener('pointerup', () => tapBtnEl.classList.remove('pressed'));
  tapBtnEl.addEventListener('pointercancel', () => tapBtnEl.classList.remove('pressed'));

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    handleActionTap();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && gameActive) {
      e.preventDefault();
      tapBtnEl.classList.add('pressed');
      handleActionTap();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      tapBtnEl.classList.remove('pressed');
    }
  });

  window.addEventListener('resize', () => {
    if (gameActive) resizeCanvas();
  });

  soundBtnEl.addEventListener('click', () => {
    const next = !window.paperAudio.enabled;
    window.paperAudio.setEnabled(next);
    soundBtnEl.textContent = next ? '🔊 音效開' : '🔇 靜音';
  });

  document.getElementById('btn-open-codex').addEventListener('click', () => {
    renderCodex();
    codexModalEl.classList.add('open');
  });

  document.getElementById('btn-close-codex').addEventListener('click', () => {
    codexModalEl.classList.remove('open');
  });

  codexModalEl.addEventListener('click', (e) => {
    if (e.target === codexModalEl) {
      codexModalEl.classList.remove('open');
    }
  });

  // 初始化選單
  renderMenu();
  showScreen('menu');
})();
