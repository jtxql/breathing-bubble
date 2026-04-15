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
let ambientSoundType = 'ocean'; // 'ocean', 'rain', 'birds'
let ambientNodes = null;

// 定时器状态
let timerMinutes = 15;
let timerRemainingSeconds = 0;
let timerTotalSeconds = 0;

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

// 播放提示音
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
        playTone(440, 0.2);
    } else if (phase === '呼气') {
        playTone(330, 0.25);
    } else if (phase === '屏息') {
        playTone(523, 0.15);
    }
}

// 播放周期完成音
function playCycleComplete() {
    if (!soundEnabled) return;
    playTone(523, 0.1);
    setTimeout(() => playTone(659, 0.1), 100);
    setTimeout(() => playTone(784, 0.15), 200);
}

// 播放完成提示音
function playTimerEndSound() {
    if (!soundEnabled) return;
    playTone(523, 0.2);
    setTimeout(() => playTone(523, 0.2), 250);
    setTimeout(() => playTone(523, 0.2), 500);
}

// ==================== 海浪声 ====================
function createOceanSound() {
    const bufferSize = 2 * audioContext.sampleRate;
    const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const output = noiseBuffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }

    const noise = audioContext.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    const lowpass = audioContext.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 500;
    lowpass.Q.value = 1;

    const highpass = audioContext.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 80;

    const gain = audioContext.createGain();
    gain.gain.value = 0;

    // LFO 控制音量起伏
    const lfo1 = audioContext.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.value = 0.125;

    const lfoGain1 = audioContext.createGain();
    lfoGain1.gain.value = 0.4;

    // LFO 控制滤波器
    const lfo2 = audioContext.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.08;

    const lfoGain2 = audioContext.createGain();
    lfoGain2.gain.value = 300;

    const lfo3 = audioContext.createOscillator();
    lfo3.type = 'sine';
    lfo3.frequency.value = 0.05;

    const lfoGain3 = audioContext.createGain();
    lfoGain3.gain.value = 150;

    lfo2.connect(lfoGain2);
    lfoGain2.connect(lowpass.frequency);

    lfo3.connect(lfoGain3);
    lfoGain3.connect(lowpass.frequency);

    lfo1.connect(lfoGain1);
    lfoGain1.connect(gain.gain);

    noise.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(gain);

    noise.start();
    lfo1.start();
    lfo2.start();
    lfo3.start();

    gain.gain.setValueAtTime(0, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0.5, audioContext.currentTime + 2);

    return { noise, lfo1, lfo2, lfo3, gain };
}

// ==================== 下雨声 ====================
function createRainSound() {
    const bufferSize = 2 * audioContext.sampleRate;
    const noiseBuffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
    const output = noiseBuffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }

    const noise = audioContext.createBufferSource();
    noise.buffer = noiseBuffer;
    noise.loop = true;

    // 下雨声用宽带噪音
    const lowpass = audioContext.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 2000;
    lowpass.Q.value = 0.5;

    const highpass = audioContext.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 400;

    // 中频增强
    const peaking = audioContext.createBiquadFilter();
    peaking.type = 'peaking';
    peaking.frequency.value = 1000;
    peaking.Q.value = 1;
    peaking.gain.value = 3;

    const gain = audioContext.createGain();
    gain.gain.value = 0;

    // 雨滴大小的随机调制
    const lfo1 = audioContext.createOscillator();
    lfo1.type = 'sine';
    lfo1.frequency.value = 0.3;

    const lfoGain1 = audioContext.createGain();
    lfoGain1.gain.value = 0.2;

    // 雨势强弱的变化
    const lfo2 = audioContext.createOscillator();
    lfo2.type = 'sine';
    lfo2.frequency.value = 0.05;

    const lfoGain2 = audioContext.createGain();
    lfoGain2.gain.value = 0.15;

    lfo1.connect(lfoGain1);
    lfoGain1.connect(gain.gain);

    lfo2.connect(lfoGain2);
    lfoGain2.connect(gain.gain);

    noise.connect(highpass);
    highpass.connect(lowpass);
    lowpass.connect(peaking);
    peaking.connect(gain);

    noise.start();
    lfo1.start();
    lfo2.start();

    gain.gain.setValueAtTime(0, audioContext.currentTime);
    gain.gain.linearRampToValueAtTime(0.6, audioContext.currentTime + 1);

    return { noise, lfo1, lfo2, gain };
}

// ==================== 鸟鸣声 ====================
function createBirdsSound() {
    const gain = audioContext.createGain();
    gain.gain.value = 0;
    gain.connect(audioContext.destination);

    // 添加轻微混响效果
    const reverbGain = audioContext.createGain();
    reverbGain.gain.value = 0.15;
    gain.connect(reverbGain);
    reverbGain.connect(audioContext.destination);

    // 淡入
    gain.gain.linearRampToValueAtTime(0.5, audioContext.currentTime + 2);

    // 创建带谐波的更自然的声音
    function createRichOsc(freq) {
        const osc1 = audioContext.createOscillator();
        const osc2 = audioContext.createOscillator();
        const osc3 = audioContext.createOscillator();

        osc1.type = 'sine';
        osc2.type = 'sine';
        osc3.type = 'triangle'; // 三次谐波用三角波更柔和

        osc1.frequency.value = freq;
        osc2.frequency.value = freq * 2; // 二次谐波
        osc3.frequency.value = freq * 3; // 三次谐波

        const h2Gain = audioContext.createGain();
        const h3Gain = audioContext.createGain();
        h2Gain.gain.value = 0.3; // 二次谐波较弱
        h3Gain.gain.value = 0.1; // 三次谐波更弱

        osc1.connect(gain);
        osc2.connect(h2Gain);
        h2Gain.connect(gain);
        osc3.connect(h3Gain);
        h3Gain.connect(gain);

        return [osc1, osc2, osc3];
    }

    // 1. 清亮短促叫声（带谐波）
    function shortChirp(baseFreq) {
        if (!ambientEnabled || !ambientNodes) return;
        const now = audioContext.currentTime;
        const freq = baseFreq + (Math.random() - 0.5) * 500;
        const vol = 0.3 + Math.random() * 0.2;

        const oscs = createRichOsc(freq, now, 0.2);
        const env = audioContext.createGain();
        env.gain.setValueAtTime(0, now);
        env.gain.linearRampToValueAtTime(vol, now + 0.015);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

        oscs.forEach(o => {
            o.connect(env);
            env.connect(gain);
            o.start(now);
            o.stop(now + 0.25);
        });
    }

    // 2. 婉转长叫声（频率滑音 + 颤音）
    function warbleChirp(baseFreq) {
        if (!ambientEnabled || !ambientNodes) return;
        const now = audioContext.currentTime;
        const freq = baseFreq + (Math.random() - 0.5) * 400;
        const dur = 0.8 + Math.random() * 0.6;

        const osc = audioContext.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 1.2, now + dur * 0.3);
        osc.frequency.linearRampToValueAtTime(freq * 0.9, now + dur * 0.6);
        osc.frequency.linearRampToValueAtTime(freq * 1.1, now + dur);

        // 颤音
        const vibrato = audioContext.createOscillator();
        vibrato.type = 'sine';
        vibrato.frequency.value = 15 + Math.random() * 10;
        const vibratoGain = audioContext.createGain();
        vibratoGain.gain.value = freq * 0.012;
        vibrato.connect(vibratoGain);
        vibratoGain.connect(osc.frequency);

        // 音量包络
        const env = audioContext.createGain();
        env.gain.setValueAtTime(0, now);
        env.gain.linearRampToValueAtTime(0.5, now + 0.08);
        env.gain.setValueAtTime(0.5, now + dur - 0.15);
        env.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(env);
        env.connect(gain);
        osc.start(now);
        vibrato.start(now);
        osc.stop(now + dur + 0.1);
        vibrato.stop(now + dur + 0.1);
    }

    // 3. 轻柔的颤音（快速连续小叫）
    function softTrill(baseFreq) {
        if (!ambientEnabled || !ambientNodes) return;
        const now = audioContext.currentTime;
        const freq = baseFreq + (Math.random() - 0.5) * 300;
        const numNotes = 6 + Math.floor(Math.random() * 4);

        for (let i = 0; i < numNotes; i++) {
            const t = now + i * 0.06;
            const osc = audioContext.createOscillator();
            osc.type = 'sine';
            osc.frequency.value = freq * (1 + (i % 3) * 0.03);

            const env = audioContext.createGain();
            env.gain.setValueAtTime(0, t);
            env.gain.linearRampToValueAtTime(0.35, t + 0.01);
            env.gain.exponentialRampToValueAtTime(0.001, t + 0.055);

            osc.connect(env);
            env.connect(gain);
            osc.start(t);
            osc.stop(t + 0.06);
        }
    }

    // 4. 下降音叫声（先高后低）
    function fallingChirp(baseFreq) {
        if (!ambientEnabled || !ambientNodes) return;
        const now = audioContext.currentTime;
        const freq = baseFreq + (Math.random() - 0.5) * 300;

        const osc = audioContext.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 1.3, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.8, now + 0.3);

        const env = audioContext.createGain();
        env.gain.setValueAtTime(0, now);
        env.gain.linearRampToValueAtTime(0.5, now + 0.02);
        env.gain.setValueAtTime(0.5, now + 0.1);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

        osc.connect(env);
        env.connect(gain);
        osc.start(now);
        osc.stop(now + 0.4);
    }

    // 5. 双音高叫（经典的两音节）
    function twoToneChirp(baseFreq) {
        if (!ambientEnabled || !ambientNodes) return;
        const now = audioContext.currentTime;
        const freq = baseFreq + (Math.random() - 0.5) * 250;

        // 第一音（上升）
        const osc1 = audioContext.createOscillator();
        osc1.type = 'sine';
        osc1.frequency.setValueAtTime(freq, now);
        osc1.frequency.linearRampToValueAtTime(freq * 1.4, now + 0.08);

        const env1 = audioContext.createGain();
        env1.gain.setValueAtTime(0, now);
        env1.gain.linearRampToValueAtTime(0.5, now + 0.02);
        env1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

        osc1.connect(env1);
        env1.connect(gain);
        osc1.start(now);
        osc1.stop(now + 0.15);

        // 第二音（下降）
        const osc2 = audioContext.createOscillator();
        osc2.type = 'sine';
        osc2.frequency.setValueAtTime(freq * 1.5, now + 0.12);
        osc2.frequency.linearRampToValueAtTime(freq, now + 0.35);

        const env2 = audioContext.createGain();
        env2.gain.setValueAtTime(0, now + 0.12);
        env2.gain.linearRampToValueAtTime(0.6, now + 0.14);
        env2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

        osc2.connect(env2);
        env2.connect(gain);
        osc2.start(now + 0.12);
        osc2.stop(now + 0.45);
    }

    // 6. 远处鸟叫（更轻柔，频率略低）
    function distantChirp(baseFreq) {
        if (!ambientEnabled || !ambientNodes) return;
        const now = audioContext.currentTime;
        const freq = (baseFreq + (Math.random() - 0.5) * 300) * 0.8; // 低八度

        const osc = audioContext.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * 1.1, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.95, now + 0.2);

        const env = audioContext.createGain();
        env.gain.setValueAtTime(0, now);
        env.gain.linearRampToValueAtTime(0.15, now + 0.03);
        env.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

        osc.connect(env);
        env.connect(gain);
        osc.start(now);
        osc.stop(now + 0.3);
    }

    // 随机安排鸟叫
    function scheduleLoop() {
        if (!ambientEnabled || !ambientNodes) return;

        const types = [shortChirp, warbleChirp, softTrill, fallingChirp, twoToneChirp, distantChirp];
        const freqs = [2600, 3000, 3400, 3800, 4200, 4800, 5200];

        // 每次随机叫 2-4 只鸟
        const numBirds = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < numBirds; i++) {
            setTimeout(() => {
                if (ambientEnabled && ambientNodes) {
                    const type = types[Math.floor(Math.random() * types.length)];
                    const freq = freqs[Math.floor(Math.random() * freqs.length)];
                    type(freq);
                }
            }, Math.random() * 4000);
        }

        // 随机间隔再安排下一次
        setTimeout(scheduleLoop, 2000 + Math.random() * 3500);
    }

    // 初始几只鸟叫唤醒
    setTimeout(() => shortChirp(3200), 500);
    setTimeout(() => twoToneChirp(4000), 1200);
    setTimeout(() => softTrill(2800), 2000);
    setTimeout(() => warbleChirp(3600), 3000);

    // 开始循环
    setTimeout(scheduleLoop, 4000);

    return { gain };
}

// ==================== 背景音控制 ====================
function startAmbient() {
    if (!ambientEnabled) return;
    stopAmbient();
    initAudio();

    switch (ambientSoundType) {
        case 'ocean':
            ambientNodes = createOceanSound();
            break;
        case 'rain':
            ambientNodes = createRainSound();
            break;
        case 'birds':
            ambientNodes = createBirdsSound();
            break;
    }

    if (ambientNodes && ambientNodes.gain) {
        ambientNodes.gain.connect(audioContext.destination);
    }
}

function stopAmbient() {
    if (ambientNodes) {
        try {
            if (ambientNodes.noise) ambientNodes.noise.stop();
            if (ambientNodes.osc) ambientNodes.osc.stop();
            if (ambientNodes.lfo1) ambientNodes.lfo1.stop();
            if (ambientNodes.lfo2) ambientNodes.lfo2.stop();
            if (ambientNodes.lfo3) ambientNodes.lfo3.stop();
            if (ambientNodes.vibrato) ambientNodes.vibrato.stop();
            if (ambientNodes.oscillators) {
                ambientNodes.oscillators.forEach(o => {
                    try { o.osc.stop(); } catch (e) {}
                    try { o.vibrato.stop(); } catch (e) {}
                });
            }
        } catch (e) {}
        ambientNodes = null;
    }
}

// ==================== DOM 元素 ====================
const bubble = document.getElementById('bubble');
const bubbleRing = document.getElementById('bubbleRing');
const instruction = document.getElementById('instruction');
const cycleCountEl = document.getElementById('cycleCount');
const totalTimeEl = document.getElementById('totalTime');
const modeBtns = document.querySelectorAll('.mode-btn');
const timerBtns = document.querySelectorAll('.timer-btn');
const remainingTimeEl = document.getElementById('remainingTime');
const themeBtn = document.getElementById('themeBtn');
const soundBtn = document.getElementById('soundBtn');
const ambientBtn = document.getElementById('ambientBtn');
const ambientSelect = document.getElementById('ambientSelect');

// ==================== 初始化 ====================
function init() {
    loadSettings();

    // 模式切换按钮
    modeBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            if (isRunning) {
                stopBreathing();
                selectMode(btn.dataset.mode);
                startBreathing();
            } else {
                selectMode(btn.dataset.mode);
            }
        });
    });

    // 定时器切换按钮
    timerBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const minutes = parseInt(btn.dataset.minutes);
            if (!isNaN(minutes) && minutes > 0) {
                selectTimer(minutes);
                if (isRunning) {
                    stopBreathing();
                    startBreathing();
                }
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

    // 背景音选择
    ambientSelect.addEventListener('change', () => {
        ambientSoundType = ambientSelect.value;
        saveSettings();
        if (isRunning && !isPaused) {
            stopAmbient();
            if (ambientEnabled) {
                startAmbient();
            }
        }
    });

    updateDisplay();
    applyTheme();
    updateSettingsUI();
    updateTimerDisplay();
}

// 加载设置
function loadSettings() {
    const saved = localStorage.getItem('breathingBubbleSettings');
    if (saved) {
        const settings = JSON.parse(saved);
        isDarkTheme = settings.isDarkTheme ?? true;
        soundEnabled = settings.soundEnabled ?? true;
        ambientEnabled = settings.ambientEnabled ?? false;
        ambientSoundType = settings.ambientSoundType ?? 'ocean';
        timerMinutes = settings.timerMinutes ?? 15;
    }
}

// 保存设置
function saveSettings() {
    localStorage.setItem('breathingBubbleSettings', JSON.stringify({
        isDarkTheme,
        soundEnabled,
        ambientEnabled,
        ambientSoundType,
        timerMinutes
    }));
}

// ==================== 定时器功能 ====================
function selectTimer(minutes) {
    timerMinutes = minutes;
    updateTimerDisplay();
    updateTimerButtons();
    saveSettings();
}

function updateTimerDisplay() {
    remainingTimeEl.textContent = formatTime(timerMinutes * 60);
}

function updateTimerButtons() {
    timerBtns.forEach(btn => {
        const minutes = parseInt(btn.dataset.minutes);
        if (!isNaN(minutes)) {
            btn.classList.toggle('active', minutes === timerMinutes);
        }
    });
}

function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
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
    ambientBtn.textContent = ambientEnabled ? '播放' : '关闭';
    ambientBtn.classList.toggle('active', ambientEnabled);
    ambientSelect.value = ambientSoundType;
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

// ==================== 背景音切换 ====================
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
    initAudio();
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
    timerTotalSeconds = timerMinutes * 60;
    timerRemainingSeconds = timerTotalSeconds;

    if (ambientEnabled) {
        startAmbient();
    }

    updateStats();
    updateTimerDisplay();

    // 重新启动计时器间隔
    clearInterval(timerTickInterval);
    timerTickInterval = setInterval(() => {
        if (isRunning && !isPaused) {
            totalSeconds = Math.floor((Date.now() - startTime) / 1000);
            totalTimeEl.textContent = totalSeconds;

            if (timerTotalSeconds > 0) {
                timerRemainingSeconds = timerTotalSeconds - totalSeconds;
                if (timerRemainingSeconds <= 0) {
                    timerRemainingSeconds = 0;
                    timerEnd();
                } else {
                    remainingTimeEl.textContent = formatTime(timerRemainingSeconds);
                }
            }
        }
    }, 1000);

    runBreathingCycle();
}

function pauseBreathing() {
    isPaused = true;
    clearTimeout(timerInterval);
    clearInterval(timerTickInterval);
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
    clearInterval(timerTickInterval);
    bubble.className = 'bubble';
    instruction.textContent = '点击开始';
    stopAmbient();
    timerRemainingSeconds = 0;
    updateTimerDisplay();
}

function timerEnd() {
    isRunning = false;
    isPaused = false;
    clearTimeout(timerInterval);
    clearInterval(timerTickInterval);
    bubble.className = 'bubble';
    instruction.textContent = '时间到！';
    stopAmbient();
    playTimerEndSound();
    timerRemainingSeconds = 0;
}

// ==================== 呼吸周期 ====================
function runBreathingCycle() {
    if (!isRunning || isPaused) return;

    if (timerRemainingSeconds <= 0) {
        timerEnd();
        return;
    }

    const mode = BREATHING_MODES[currentMode];

    animatePhase('吸气', mode.inhale, 'inhale', () => {
        playPhaseSound('吸气');
        if (!isRunning || isPaused) return;
        if (timerRemainingSeconds <= 0) { timerEnd(); return; }

        if (mode.holdAfterInhale > 0) {
            animatePhase('屏息', mode.holdAfterInhale, 'hold', () => {
                playPhaseSound('屏息');
                if (!isRunning || isPaused) return;
                if (timerRemainingSeconds <= 0) { timerEnd(); return; }

                animatePhase('呼气', mode.exhale, 'exhale', () => {
                    playPhaseSound('呼气');
                    if (!isRunning || isPaused) return;
                    if (timerRemainingSeconds <= 0) { timerEnd(); return; }

                    if (mode.holdAfterExhale > 0) {
                        animatePhase('屏息', mode.holdAfterExhale, 'hold', () => {
                            playPhaseSound('屏息');
                            if (!isRunning || isPaused) return;
                            if (timerRemainingSeconds <= 0) { timerEnd(); return; }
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
                if (timerRemainingSeconds <= 0) { timerEnd(); return; }

                if (mode.holdAfterExhale > 0) {
                    animatePhase('屏息', mode.holdAfterExhale, 'hold', () => {
                        playPhaseSound('屏息');
                        if (!isRunning || isPaused) return;
                        if (timerRemainingSeconds <= 0) { timerEnd(); return; }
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
let timerTickInterval = null;

function updateStats() {
    cycleCountEl.textContent = cycleCount;
    if (startTime) {
        totalSeconds = Math.floor((Date.now() - startTime) / 1000);
        totalTimeEl.textContent = totalSeconds;
    }
}

timerTickInterval = setInterval(() => {
    if (isRunning && !isPaused) {
        totalSeconds = Math.floor((Date.now() - startTime) / 1000);
        totalTimeEl.textContent = totalSeconds;

        if (timerTotalSeconds > 0) {
            timerRemainingSeconds = timerTotalSeconds - totalSeconds;
            if (timerRemainingSeconds <= 0) {
                timerRemainingSeconds = 0;
                timerEnd();
            } else {
                remainingTimeEl.textContent = formatTime(timerRemainingSeconds);
            }
        }
    }
}, 1000);

function updateDisplay() {
    instruction.textContent = '点击开始';
    bubble.className = 'bubble';
}

// ==================== 样式 ====================
const styleEl = document.createElement('style');
styleEl.textContent = `
    @keyframes pulse {
        0% { transform: scale(1); opacity: 0.3; }
        50% { transform: scale(1.8); opacity: 0.1; }
        100% { transform: scale(1); opacity: 0.3; }
    }
`;
document.head.appendChild(styleEl);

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
