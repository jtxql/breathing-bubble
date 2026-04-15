// ==================== 配置 ====================
const BREATHING_MODES = {
    '4-4': {
        name: '4-4 呼吸',
        inhale: 4,
        holdAfterInhale: 4,
        exhale: 4,
        holdAfterExhale: 0
    },
    '4-7-8': {
        name: '4-7-8 呼吸',
        inhale: 4,
        holdAfterInhale: 7,
        exhale: 8,
        holdAfterExhale: 0
    },
    'box': {
        name: '方形呼吸',
        inhale: 4,
        holdAfterInhale: 4,
        exhale: 4,
        holdAfterExhale: 4
    }
};

// ==================== 状态 ====================
let currentMode = '4-4';
let isRunning = false;
let isPaused = false;
let cycleCount = 0;
let totalSeconds = 0;
let timerInterval = null;
let startTime = null;
let isDarkTheme = true;
let soundEnabled = true;
let ambientEnabled = false;
let ambientOscillator = null;
let ambientGain = null;

// ==================== 音频系统 ====================
let audioContext = null;

function initAudio() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioContext.state === 'suspended') {
        audioContext.resume();
    }
}

// 播放提示音（不同阶段不同频率）
function playTone(frequency, duration = 0.15) {
    if (!soundEnabled) return;
    initAudio();

    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = frequency;
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + duration);

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + duration);
}

// 播放阶段提示音
function playPhaseSound(phase) {
    if (phase === '吸气') {
        playTone(440, 0.2);  // A4
    } else if (phase === '呼气') {
        playTone(330, 0.25); // E4
    } else if (phase === '屏息') {
        playTone(523, 0.15); // C5
    }
}

// 播放周期完成音
function playCycleComplete() {
    if (!soundEnabled) return;
    playTone(523, 0.1);
    setTimeout(() => playTone(659, 0.1), 100);
    setTimeout(() => playTone(784, 0.15), 200);
}

// 背景音效（白噪音）
function startAmbient() {
    if (!ambientEnabled) return;
    initAudio();

    // 创建白噪音
    const bufferSize = 2 * audioContext.sampleRate;
    const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const output = noiseBuffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = audioContext.createBufferSource();
    whiteNoise.buffer = noiseBuffer;
    whiteNoise.loop = true;

    // 低通滤波让它更柔和
    const filter = audioContext.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;

    // 音量控制
    ambientGain = audioContext.createGain();
    ambientGain.gain.value = 0.08;

    whiteNoise.connect(filter);
    filter.connect(ambientGain);
    ambientGain.connect(audioContext.destination);

    whiteNoise.start();
    ambientOscillator = whiteNoise;
}

function stopAmbient() {
    if (ambientOscillator) {
        ambientOscillator.stop();
        ambientOscillator = null;
    }
}

// ==================== DOM 元素 ====================
const bubble = document.getElementById('bubble');
const bubbleRing = document.getElementById('bubbleRing');
const instruction = document.getElementById('instruction');
const cycleCountEl = document.getElementById('cycleCount');
const totalTimeEl = document.getElementById('totalTime');
const modeBtns = document.querySelectorAll('.mode-btn');
const themeBtn = document.getElementById('themeBtn');
const soundBtn = document.getElementById('soundBtn');
const ambientBtn = document.getElementById('ambientBtn');

// ==================== 初始化 ====================
function init() {
    // 加载保存的设置
    loadSettings();

    // 模式切换按钮
    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isRunning) {
                // 停止当前练习，开始新模式
                stopBreathing();
                selectMode(btn.dataset.mode);
                startBreathing();
            } else {
                selectMode(btn.dataset.mode);
            }
        });
    });

    // 气泡点击
    bubble.addEventListener('click', toggleBreathing);
    bubble.addEventListener('touchend', (e) => {
        e.preventDefault();
        toggleBreathing();
    });

    // 设置按钮
    themeBtn.addEventListener('click', toggleTheme);
    soundBtn.addEventListener('click', toggleSound);
    ambientBtn.addEventListener('click', toggleAmbient);

    updateDisplay();
    applyTheme();
    updateSettingsUI();
}

// 加载设置
function loadSettings() {
    const saved = localStorage.getItem('breathingBubbleSettings');
    if (saved) {
        const settings = JSON.parse(saved);
        isDarkTheme = settings.isDarkTheme ?? true;
        soundEnabled = settings.soundEnabled ?? true;
        ambientEnabled = settings.ambientEnabled ?? false;
    }
}

// 保存设置
function saveSettings() {
    localStorage.setItem('breathingBubbleSettings', JSON.stringify({
        isDarkTheme,
        soundEnabled,
        ambientEnabled
    }));
}

// ==================== 主题切换 ====================
function toggleTheme() {
    isDarkTheme = !isDarkTheme;
    applyTheme();
    saveSettings();
}

function applyTheme() {
    if (isDarkTheme) {
        document.body.style.setProperty('--bg-color', '#1a1a2e');
        document.body.style.setProperty('--text-color', '#e0e0e0');
        document.body.style.background = '#1a1a2e';
    } else {
        document.body.style.setProperty('--bg-color', '#f0f4f8');
        document.body.style.setProperty('--text-color', '#333');
        document.body.style.background = '#f0f4f8';
    }
}

// 更新设置按钮 UI
function updateSettingsUI() {
    themeBtn.textContent = isDarkTheme ? '浅色' : '深色';
    soundBtn.textContent = soundEnabled ? '声音开' : '声音关';
    soundBtn.classList.toggle('active', soundEnabled);
    ambientBtn.textContent = ambientEnabled ? '白噪音开' : '白噪音';
    ambientBtn.classList.toggle('active', ambientEnabled);
}

// ==================== 声音切换 ====================
function toggleSound() {
    soundEnabled = !soundEnabled;
    updateSettingsUI();
    saveSettings();
    if (soundEnabled) {
        playTone(440, 0.1);
    }
}

// ==================== 白噪音切换 ====================
function toggleAmbient() {
    ambientEnabled = !ambientEnabled;
    updateSettingsUI();
    saveSettings();
    if (isRunning && !isPaused) {
        if (ambientEnabled) {
            startAmbient();
        } else {
            stopAmbient();
        }
    }
}

// ==================== 模式切换 ====================
function selectMode(mode) {
    currentMode = mode;
    modeBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === mode);
    });
}

// ==================== 呼吸控制 ====================
function toggleBreathing() {
    initAudio(); // 确保音频上下文启动
    if (!isRunning) {
        startBreathing();
    } else if (isPaused) {
        resumeBreathing();
    } else {
        pauseBreathing();
    }
}

function startBreathing() {
    isRunning = true;
    isPaused = false;
    cycleCount = 0;
    totalSeconds = 0;
    startTime = Date.now();

    if (ambientEnabled) {
        startAmbient();
    }

    updateStats();
    runBreathingCycle();
}

function pauseBreathing() {
    isPaused = true;
    clearTimeout(timerInterval);
    instruction.textContent = '已暂停，点击继续';
    stopAmbient();
}

function resumeBreathing() {
    isPaused = false;
    if (ambientEnabled) {
        startAmbient();
    }
    runBreathingCycle();
}

function stopBreathing() {
    isRunning = false;
    isPaused = false;
    clearTimeout(timerInterval);
    bubble.className = 'bubble';
    instruction.textContent = '点击开始';
    stopAmbient();
}

// ==================== 呼吸周期 ====================
function runBreathingCycle() {
    if (!isRunning || isPaused) return;

    const mode = BREATHING_MODES[currentMode];

    animatePhase('吸气', mode.inhale, 'inhale', () => {
        playPhaseSound('吸气');
        if (!isRunning || isPaused) return;

        if (mode.holdAfterInhale > 0) {
            animatePhase('屏息', mode.holdAfterInhale, 'hold', () => {
                playPhaseSound('屏息');
                if (!isRunning || isPaused) return;

                animatePhase('呼气', mode.exhale, 'exhale', () => {
                    playPhaseSound('呼气');
                    if (!isRunning || isPaused) return;

                    if (mode.holdAfterExhale > 0) {
                        animatePhase('屏息', mode.holdAfterExhale, 'hold', () => {
                            playPhaseSound('屏息');
                            if (!isRunning || isPaused) return;
                            cycleComplete();
                        });
                    } else {
                        cycleComplete();
                    }
                });
            });
        } else {
            animatePhase('呼气', mode.exhale, 'exhale', () => {
                playPhaseSound('呼气');
                if (!isRunning || isPaused) return;

                if (mode.holdAfterExhale > 0) {
                    animatePhase('屏息', mode.holdAfterExhale, 'hold', () => {
                        playPhaseSound('屏息');
                        if (!isRunning || isPaused) return;
                        cycleComplete();
                    });
                } else {
                    cycleComplete();
                }
            });
        }
    });
}

function cycleComplete() {
    cycleCount++;
    updateStats();
    playCycleComplete();
    runBreathingCycle();
}

function animatePhase(text, duration, cssClass, callback) {
    instruction.textContent = text;
    bubble.className = 'bubble ' + cssClass;

    bubbleRing.style.animation = 'none';
    bubbleRing.offsetHeight;
    bubbleRing.style.animation = `pulse ${duration}s ease-in-out`;

    timerInterval = setTimeout(callback, duration * 1000);
}

// ==================== 统计 ====================
function updateStats() {
    cycleCountEl.textContent = cycleCount;
    if (startTime) {
        totalSeconds = Math.floor((Date.now() - startTime) / 1000);
        totalTimeEl.textContent = totalSeconds;
    }
}

setInterval(() => {
    if (isRunning && !isPaused && startTime) {
        totalSeconds = Math.floor((Date.now() - startTime) / 1000);
        totalTimeEl.textContent = totalSeconds;
    }
}, 1000);

function updateDisplay() {
    instruction.textContent = '点击开始';
    bubble.className = 'bubble';
}

// ==================== 样式 ====================
const style = document.createElement('style');
style.textContent = `
    @keyframes pulse {
        0% { transform: scale(1); opacity: 0.3; }
        50% { transform: scale(1.8); opacity: 0.1; }
        100% { transform: scale(1); opacity: 0.3; }
    }
`;
document.head.appendChild(style);

// ==================== 启动 ====================
init();

// ==================== Service Worker 注册 ====================
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js')
      .then((registration) => {
        console.log('SW registered:', registration.scope);
      })
      .catch((error) => {
        console.log('SW registration failed:', error);
      });
  });
}
