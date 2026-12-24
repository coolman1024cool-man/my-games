// 純前端・幼兒園聖誕老公公來電專線（零後端・無額度限制）

const screens = {
  setup: document.getElementById('screen-setup'),
  ringing: document.getElementById('screen-ringing'),
  incall: document.getElementById('screen-incall'),
};

const packStatusPill = document.getElementById('pack-status-pill');
const childNameInput = document.getElementById('child-name');
const classSelect = document.getElementById('class-select');
const customClassWrap = document.getElementById('custom-class-wrap');
const customClassInput = document.getElementById('custom-class');
const habitGrid = document.getElementById('habit-grid');
const selectedCountEl = document.getElementById('selected-count');
const ringDelaySelect = document.getElementById('ring-delay');
const bgmToggle = document.getElementById('bgm-toggle');

const btnPrepareCall = document.getElementById('btn-prepare-call');
const btnCopyShare = document.getElementById('btn-copy-share');
const ringingTargetEl = document.getElementById('ringing-target');
const incallTargetEl = document.getElementById('incall-target');

const btnAccept = document.getElementById('btn-accept');
const btnDecline = document.getElementById('btn-decline');
const btnHangup = document.getElementById('btn-hangup');
const btnMute = document.getElementById('btn-mute');
const muteLabel = document.getElementById('mute-label');
const btnToggleCaptions = document.getElementById('btn-toggle-captions');
const captionsLabel = document.getElementById('captions-label');
const transcriptBox = document.getElementById('transcript-box');
const callStateText = document.getElementById('call-state-text');
const callTimerEl = document.getElementById('call-timer');
const quickJumpList = document.getElementById('quick-jump-list');

// 全域共用單一 AudioContext，確保手機瀏覽器穩定發聲
let sharedAudioCtx = null;
let manifest = [];
const bufferCache = new Map();
let currentSource = null;

let activeStream = null;
let captureProcessor = null;
let captureZeroGain = null;

let callPlaylist = [];
let playlistIndex = 0;
let isListening = false;
let childSpoke = false;
let lastSpeechTime = 0;
let listenStartTime = 0;
let hasEncouragedShy = false;
let listenTimer = null;

let timerInterval = null;
let ringTimer = null;
let bgmTimer = null;
let bgmGainNode = null;
let isMuted = false;
let isHangingUp = false;

function ensureAudioContext() {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function showScreen(name) {
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle('active', key === name);
  });
}

function getChildDisplayLabel() {
  const name = childNameInput.value.trim() || '小朋友';
  const cls = classSelect.value === '__custom__'
    ? (customClassInput.value.trim() || '幼兒園')
    : classSelect.value;
  return `${cls}・${name}`;
}

function getSelectedHabitIds() {
  return Array.from(habitGrid.querySelectorAll('input[type="checkbox"]:checked')).map((el) => el.value);
}

function updateSelectedCount() {
  const count = getSelectedHabitIds().length;
  selectedCountEl.textContent = `已選 ${count} 項`;
}

/**
 * 解析網址分享參數（方便老師先設好班別與鼓勵事項，家長直接填名字即可）
 */
function applyUrlPresets(habitItems) {
  const params = new URLSearchParams(window.location.search);
  const presetClass = params.get('class');
  const presetHabits = params.get('habits');
  const presetName = params.get('name');

  if (presetName) {
    childNameInput.value = presetName;
  }

  if (presetClass) {
    const hasOption = Array.from(classSelect.options).some((opt) => opt.value === presetClass);
    if (hasOption) {
      classSelect.value = presetClass;
    } else {
      classSelect.value = '__custom__';
      customClassWrap.classList.remove('hidden');
      customClassInput.value = presetClass;
    }
  }

  if (presetHabits !== null) {
    const allowed = new Set(presetHabits.split(',').filter(Boolean));
    habitGrid.querySelectorAll('.habit-item').forEach((labelEl) => {
      const cb = labelEl.querySelector('input');
      const checked = allowed.has(cb.value);
      cb.checked = checked;
      labelEl.classList.toggle('checked', checked);
    });
  } else {
    // 使用預設勾選
    habitGrid.querySelectorAll('.habit-item').forEach((labelEl, idx) => {
      const cb = labelEl.querySelector('input');
      const checked = Boolean(habitItems[idx]?.defaultChecked);
      cb.checked = checked;
      labelEl.classList.toggle('checked', checked);
    });
  }
  updateSelectedCount();
}

function renderHabitGrid() {
  const habitItems = manifest.filter((item) => item.category === 'habit');
  habitGrid.innerHTML = '';

  habitItems.forEach((item) => {
    const label = document.createElement('label');
    label.className = 'habit-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = item.id;

    checkbox.addEventListener('change', () => {
      label.classList.toggle('checked', checkbox.checked);
      updateSelectedCount();
    });

    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(`${item.icon} ${item.label}`));
    habitGrid.appendChild(label);
  });

  applyUrlPresets(habitItems);
}

async function initManifest() {
  try {
    const res = await fetch('./audio/manifest.json');
    manifest = await res.json();
    renderHabitGrid();
    packStatusPill.textContent = '🎁 北極語音包已就緒（免費・無次數限制）';
    packStatusPill.className = 'status-pill ok';
    btnPrepareCall.disabled = false;
  } catch (err) {
    packStatusPill.textContent = '❌ 無法載入語音包，請確認網路或重新整理';
    packStatusPill.className = 'status-pill warn';
    console.error(err);
  }
}

/**
 * 預先解碼本次通話所需的所有音檔，確保在手機上 100% 順暢發聲
 */
async function decodeCallBuffers(itemsToLoad) {
  const ctx = ensureAudioContext();
  await Promise.all(
    itemsToLoad.map(async (item) => {
      if (bufferCache.has(item.id)) return;
      const res = await fetch(item.url);
      const arrBuf = await res.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrBuf);
      bufferCache.set(item.id, decoded);
    }),
  );
}

function buildPlaylistForCall() {
  const greeting = manifest.find((x) => x.id === '01_greeting');
  const askWish = manifest.find((x) => x.id === '02_ask_wish');
  const goodbye = manifest.find((x) => x.id === '99_goodbye');
  const selectedIds = new Set(getSelectedHabitIds());
  const habits = manifest.filter((x) => x.category === 'habit' && selectedIds.has(x.id));

  return [greeting, askWish, ...habits, goodbye].filter(Boolean);
}

function startRingtone() {
  stopRingtone();
  try {
    const ctx = ensureAudioContext();
    const playRingBurst = () => {
      if (!ctx || ctx.state === 'closed') return;
      const now = ctx.currentTime;
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(659.25, now);
      osc2.frequency.setValueAtTime(783.99, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.14, now + 0.05);
      gain.gain.setValueAtTime(0.14, now + 0.65);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(ctx.destination);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.85);
      osc2.stop(now + 0.85);

      if (navigator.vibrate) navigator.vibrate([250, 120, 250]);
    };

    playRingBurst();
    ringTimer = setInterval(playRingBurst, 2000);
  } catch {}
}

function stopRingtone() {
  if (ringTimer) {
    clearInterval(ringTimer);
    ringTimer = null;
  }
  if (navigator.vibrate) navigator.vibrate(0);
}

function playHangupBeep() {
  try {
    const ctx = ensureAudioContext();
    const now = ctx.currentTime;
    [0, 0.28].forEach((offset) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(480, now + offset);
      gain.gain.setValueAtTime(0.08, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  } catch {}
}

function startChristmasBgm() {
  stopChristmasBgm();
  if (!bgmToggle.checked) return;

  try {
    const ctx = ensureAudioContext();
    bgmGainNode = ctx.createGain();
    bgmGainNode.gain.value = 0.025;
    bgmGainNode.connect(ctx.destination);

    const melody = [
      [659.25, 1], [659.25, 1], [659.25, 2],
      [659.25, 1], [659.25, 1], [659.25, 2],
      [659.25, 1], [783.99, 1], [523.25, 1.5], [587.33, 0.5], [659.25, 4],
      [698.46, 1], [698.46, 1], [698.46, 1.5], [698.46, 0.5],
      [698.46, 1], [659.25, 1], [659.25, 1], [659.25, 0.5], [659.25, 0.5],
      [659.25, 1], [587.33, 1], [587.33, 1], [659.25, 1], [587.33, 2], [783.99, 2],
    ];

    const stepMs = 360;
    let idx = 0;
    let waitBeats = 0;

    const playNote = (freq, beats) => {
      if (!bgmGainNode || isHangingUp) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.65, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(beats * 0.32, 0.85));
      osc.connect(gain);
      gain.connect(bgmGainNode);
      osc.start(now);
      osc.stop(now + 0.9);
    };

    const playJingleBell = () => {
      if (!bgmGainNode || isHangingUp) return;
      const now = ctx.currentTime;
      [2637, 3136].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.001, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.25, now + i * 0.05 + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.22);
        osc.connect(gain);
        gain.connect(bgmGainNode);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.25);
      });
    };

    bgmTimer = setInterval(() => {
      if (!bgmGainNode || isHangingUp) return;
      if (waitBeats > 0) {
        waitBeats -= 1;
        return;
      }
      const [freq, beats] = melody[idx];
      playNote(freq, beats);
      if (idx % 4 === 0) playJingleBell();
      waitBeats = Math.max(0, Math.round(beats * 2) - 1);
      idx = (idx + 1) % melody.length;
    }, stepMs / 2);
  } catch {}
}

function stopChristmasBgm() {
  if (bgmTimer) {
    clearInterval(bgmTimer);
    bgmTimer = null;
  }
  if (bgmGainNode) {
    try {
      bgmGainNode.disconnect();
    } catch {}
    bgmGainNode = null;
  }
}

function startCallTimer() {
  const startedAt = Date.now();
  callTimerEl.textContent = '00:00';
  timerInterval = setInterval(() => {
    const sec = Math.floor((Date.now() - startedAt) / 1000);
    const mm = String(Math.floor(sec / 60)).padStart(2, '0');
    const ss = String(sec % 60).padStart(2, '0');
    callTimerEl.textContent = `${mm}:${ss}`;
  }, 1000);
}

function appendTranscript(source, text) {
  const placeholder = transcriptBox.querySelector('.transcript-placeholder');
  if (placeholder) placeholder.remove();
  const el = document.createElement('div');
  el.className = `msg-line ${source === 'user' ? 'user' : 'model'}`;
  const speaker = source === 'user' ? `👧 ${getChildDisplayLabel()}` : '🎅 聖誕老公公';
  el.textContent = `${speaker}：${text}`;
  transcriptBox.appendChild(el);
  transcriptBox.scrollTop = transcriptBox.scrollHeight;
}

function stopCurrentAudio() {
  if (currentSource) {
    try {
      currentSource.onended = null;
      currentSource.stop();
    } catch {}
    currentSource = null;
  }
}

function playItem(item, isShyPrompt = false) {
  if (isHangingUp || !item) return;
  isListening = false;
  childSpoke = false;
  stopCurrentAudio();

  callStateText.textContent = '🎅 聖誕老公公說話中…';
  appendTranscript('model', item.text);

  const ctx = ensureAudioContext();
  const buf = bufferCache.get(item.id);
  if (!buf) {
    decodeCallBuffers([item]).then(() => {
      if (!isHangingUp) playItem(item, isShyPrompt);
    });
    return;
  }

  const source = ctx.createBufferSource();
  source.buffer = buf;
  source.connect(ctx.destination);
  currentSource = source;

  source.onended = () => {
    if (currentSource === source) currentSource = null;
    if (isHangingUp) return;

    if (item.isEnd) {
      callStateText.textContent = '🎄 聖誕老公公道別掛斷中…';
      playHangupBeep();
      setTimeout(() => hangupCall(), 650);
      return;
    }

    setTimeout(() => {
      if (isHangingUp) return;
      const name = childNameInput.value.trim() || '小朋友';
      callStateText.textContent = `👂 正在聽 ${name} 說話…`;
      isListening = true;
      childSpoke = false;
      listenStartTime = Date.now();
      lastSpeechTime = 0;
    }, 350);
  };

  source.start(0);
}

function advancePlaylist() {
  if (playlistIndex + 1 < callPlaylist.length) {
    playlistIndex += 1;
    playItem(callPlaylist[playlistIndex]);
  } else {
    callStateText.textContent = '🎄 通話圓滿結束…';
    playHangupBeep();
    setTimeout(() => hangupCall(), 650);
  }
}

function startMicListener(stream) {
  const ctx = ensureAudioContext();
  const source = ctx.createMediaStreamSource(stream);
  captureProcessor = ctx.createScriptProcessor(2048, 1, 1);

  captureProcessor.onaudioprocess = (e) => {
    if (isHangingUp || isMuted || !isListening) return;
    const data = e.inputBuffer.getChannelData(0);
    let sumSq = 0;
    for (let i = 0; i < data.length; i++) sumSq += data[i] * data[i];
    const rms = Math.sqrt(sumSq / data.length);

    if (rms > 0.014) {
      if (!childSpoke) {
        childSpoke = true;
        appendTranscript('user', '（正在回答聖誕老公公…）');
      }
      lastSpeechTime = Date.now();
    }
  };

  source.connect(captureProcessor);
  captureZeroGain = ctx.createGain();
  captureZeroGain.gain.value = 0;
  captureProcessor.connect(captureZeroGain);
  captureZeroGain.connect(ctx.destination);

  listenTimer = setInterval(() => {
    if (isHangingUp || !isListening) return;
    const now = Date.now();
    if (childSpoke && now - lastSpeechTime > 1300) {
      advancePlaylist();
      return;
    }
    if (!childSpoke && now - listenStartTime > 6500) {
      const shyItem = manifest.find((x) => x.id === '90_shy_encourage');
      if (!hasEncouragedShy && shyItem && playlistIndex < callPlaylist.length - 1) {
        hasEncouragedShy = true;
        playItem(shyItem, true);
      } else {
        advancePlaylist();
      }
    }
  }, 250);
}

function renderQuickJumpButtons() {
  quickJumpList.innerHTML = '';
  callPlaylist.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'chip';
    btn.textContent = item.icon ? `${item.icon} ${item.label}` : item.label;
    btn.addEventListener('click', () => {
      if (isHangingUp) return;
      playlistIndex = idx;
      playItem(item);
    });
    quickJumpList.appendChild(btn);
  });
}

async function startInCall() {
  isHangingUp = false;
  isMuted = false;
  hasEncouragedShy = false;
  playlistIndex = 0;
  btnMute.classList.remove('muted');
  muteLabel.textContent = '麥克風開啟';
  transcriptBox.innerHTML = '<div class="transcript-placeholder">北極電話線已接通…</div>';

  incallTargetEl.textContent = getChildDisplayLabel();
  renderQuickJumpButtons();

  const shyItem = manifest.find((x) => x.id === '90_shy_encourage');
  const toDecode = [...callPlaylist, shyItem].filter(Boolean);
  await decodeCallBuffers(toDecode);

  try {
    activeStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    startMicListener(activeStream);
  } catch {
    callStateText.textContent = '🔴 播放模式（未開啟麥克風）';
  }

  startCallTimer();
  startChristmasBgm();
  playItem(callPlaylist[0]);
}

function hangupCall() {
  isHangingUp = true;
  isListening = false;
  stopRingtone();
  stopChristmasBgm();
  stopCurrentAudio();

  if (listenTimer) {
    clearInterval(listenTimer);
    listenTimer = null;
  }
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
  if (captureProcessor) {
    captureProcessor.disconnect();
    captureProcessor = null;
  }
  if (captureZeroGain) {
    captureZeroGain.disconnect();
    captureZeroGain = null;
  }
  if (activeStream) {
    activeStream.getTracks().forEach((t) => t.stop());
    activeStream = null;
  }

  showScreen('setup');
}

// 事件綁定
classSelect.addEventListener('change', () => {
  customClassWrap.classList.toggle('hidden', classSelect.value !== '__custom__');
});

btnPrepareCall.addEventListener('click', () => {
  ensureAudioContext();
  callPlaylist = buildPlaylistForCall();
  const shyItem = manifest.find((x) => x.id === '90_shy_encourage');
  decodeCallBuffers([...callPlaylist, shyItem].filter(Boolean)).catch(() => {});

  const targetText = getChildDisplayLabel();
  ringingTargetEl.textContent = `致電給：${targetText}`;

  const delaySec = Number(ringDelaySelect.value || 0);
  btnPrepareCall.disabled = true;
  btnPrepareCall.textContent = delaySec > 0 ? `⏳ ${delaySec} 秒後響鈴…` : '⏳ 準備響鈴…';

  setTimeout(() => {
    btnPrepareCall.disabled = false;
    btnPrepareCall.textContent = '📞 模擬聖誕老公公來電';
    showScreen('ringing');
    startRingtone();
  }, delaySec * 1000);
});

btnCopyShare.addEventListener('click', async () => {
  const cls = classSelect.value === '__custom__'
    ? (customClassInput.value.trim() || '幼兒園')
    : classSelect.value;
  const habits = getSelectedHabitIds().join(',');
  const url = new URL(window.location.href);
  url.searchParams.set('class', cls);
  url.searchParams.set('habits', habits);
  if (childNameInput.value.trim()) {
    url.searchParams.set('name', childNameInput.value.trim());
  } else {
    url.searchParams.delete('name');
  }

  try {
    await navigator.clipboard.writeText(url.toString());
    btnCopyShare.textContent = '✅ 已複製！可貼給家長群組使用';
    setTimeout(() => {
      btnCopyShare.textContent = '🔗 複製班級設定分享連結（可傳給家長群組）';
    }, 2500);
  } catch {
    prompt('請複製以下班級設定連結：', url.toString());
  }
});

btnAccept.addEventListener('click', () => {
  ensureAudioContext();
  stopRingtone();
  showScreen('incall');
  startInCall();
});

btnDecline.addEventListener('click', hangupCall);
btnHangup.addEventListener('click', hangupCall);

btnMute.addEventListener('click', () => {
  isMuted = !isMuted;
  if (activeStream) {
    activeStream.getAudioTracks().forEach((t) => {
      t.enabled = !isMuted;
    });
  }
  btnMute.classList.toggle('muted', isMuted);
  muteLabel.textContent = isMuted ? '麥克風靜音' : '麥克風開啟';
});

btnToggleCaptions.addEventListener('click', () => {
  const hidden = transcriptBox.classList.toggle('hidden');
  captionsLabel.textContent = hidden ? '顯示字幕' : '隱藏字幕';
});

initManifest();
