import type { RedcommAppOption } from '../../app';
import {
  encodeChineseToTelegraph,
  PRESET_CHINESE_PHRASES,
  type EncodedTelegraphChar,
} from '../../data/codebook';
import { radioAudioEngine } from '../../engines/audioEngine';
import {
  CHAR_GAP_MULTIPLIER,
  CHAR_TO_MORSE,
  charToMorse,
  classifyKeyDuration,
  compareMessages,
  DASH_THRESHOLD_MULTIPLIER,
  formatMorseMarks,
  morseToChar,
  SPEED_PRESETS,
  WORD_GAP_MULTIPLIER,
} from '../../engines/morseCodec';
import { nowMs, TelemetryCollector } from '../../engines/telemetry';
import {
  applyHandCrank,
  computeJammingIntensity,
  createInitialThreatState,
  MAX_FILTER_BANDWIDTH_HZ,
  MIN_FILTER_BANDWIDTH_HZ,
  setTuning,
  tickThreatState,
} from '../../engines/threatEngine';
import { diagnoseTelemetry, fetchDocById } from '../../services/api';
import type {
  DiagnoseResponse,
  Difficulty,
  HistoricalDoc,
  MissionConfig,
  SpeedPreset,
  TelemetryPayload,
  ThreatState,
} from '../../types/index';

interface PaperTileView {
  index: number;
  symbol: string;
  morseHint: string;
  state: '' | 'done' | 'wrong' | 'current';
  mismatchActual: string;
}

interface QuickKeyItem {
  char: string;
  morse: string;
}

const QUICK_KEYS: QuickKeyItem[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
  .split('')
  .map((ch) => ({ char: ch, morse: formatMorseMarks(CHAR_TO_MORSE[ch] || '') }));

const SPEED_OPTIONS: { key: SpeedPreset; label: string; wpm: number }[] = [
  { key: 'novice', label: '新手', wpm: 9 },
  { key: 'standard', label: '标准', wpm: 12 },
  { key: 'veteran', label: '老练', wpm: 16 },
];

const MISSION_INSTRUCTIONS: Record<MissionConfig['mode'], { immersive: string; pro: string }> = {
  receive_only: {
    immersive: '播放来报，把每组点划和下方键盘对照，依次填入 6 个字符。可反复收听。',
    pro: '听音抄收 6 个字符。可重听，请先开启有声模式。',
  },
  transmit_power: {
    immersive: '按目标点划依次发报。电量不足时，点击「手摇发电」及时补电。',
    pro: '按目标点划依次发报。电量不足时请及时手摇发电，避免断电。',
  },
  transmit_jamming: {
    immersive: '拖动频率和带宽滑块，避开敌台干扰峰，锁定信道后再拍发呼号。',
    pro: '听音调谐频率与中频滤波带宽，越过信噪比门限后拍发呼号。',
  },
  transmit_stealth: {
    immersive: '分段拍发电文。暴露度接近上限时松开电键冷却，避开测向车定位。',
    pro: '短促分段发报，严控测向暴露度，切勿持续长按。',
  },
};

function buildMissionInitialState(mission: MissionConfig, difficulty: Difficulty): ThreatState {
  const base = createInitialThreatState(mission, difficulty);
  if (mission.mode === 'transmit_power') {
    return { ...base, battery: 68 };
  }
  return base;
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

Page({
  data: {
    // Route & Mission state
    missions: [] as MissionConfig[],
    activeMissionId: '' as string, // '' means free practice
    mission: null as MissionConfig | null,
    missionImage: '/assets/radio.jpg',
    missionInstruction: '自由拍发摩尔斯电码，或通过中文四码电报本查译汉字电文。',
    showHistoryDetail: false,
    showAudioPanel: false,
    showMorseChart: false,
    difficulty: 'immersive' as Difficulty,

    // Power & Pause
    poweredOn: false,
    paused: false,
    volume: 72, // 0..100 for slider
    pitchHz: 680,
    noisePct: 14, // 0..100 for slider

    // Speed & Mode
    speedPreset: 'standard' as SpeedPreset,
    speedOptions: SPEED_OPTIONS,
    currentWpm: 12,
    dashThresholdMs: 200,
    charGapMs: 220,
    receiveOnly: false,

    // Paper Tape & Input
    targetText: 'RED ARMY',
    decodedText: '',
    liveBuffer: '',
    liveBufferMarks: '…',
    tiles: [] as PaperTileView[],
    feedbackText: '准备就绪，按住下方直键拍发',
    statusBanner: '',
    hasInput: false,
    canSubmit: false,

    // Free practice & Chinese codebook
    freeTab: 'ascii' as 'ascii' | 'chinese',
    freePracticeText: 'RED ARMY',
    chineseInput: '红军胜利',
    presetPhrases: PRESET_CHINESE_PHRASES as unknown as string[],
    encodedChinese: [] as EncodedTelegraphChar[],
    encodedDigitsTarget: '',

    // Receive-only state
    rxInput: '',
    isPlayingIncoming: false,
    rxPulseActive: false,
    rxPulseLabel: '待机',
    playCount: 0,
    replayCount: 0,
    quickKeys: QUICK_KEYS,

    // Straight key state
    isKeyDown: false,
    pressBarPct: 0,
    thresholdPct: 55.5,
    isDashZone: false,
    keyDisabled: false,
    keyDisabledReason: '',

    // Threat & Oscilloscope HUD
    threatState: null as ThreatState | null,
    timerText: '00:00',
    timerUrgent: false,
    hudLevel: 100,
    oscMode: 'IDLE' as 'TX' | 'RX' | 'IDLE',
    oscSnr: 0.92,
    freqMinMhz: 7.0,
    freqMaxMhz: 7.3,
    freqSliderMin: 7000,
    freqSliderMax: 7300,
    freqSliderVal: 7150,
    currentFreqText: '7.150',
    clearFreqText: '7.24',
    bwMin: MIN_FILTER_BANDWIDTH_HZ,
    bwMax: MAX_FILTER_BANDWIDTH_HZ,

    // Modals & Drawer
    drawerOpen: false,
    drawerTab: 'historian' as 'coach' | 'historian',
    hasUnreadDiagnosis: false,
    allDocs: [] as HistoricalDoc[],
    latestDiagnosis: null as DiagnoseResponse | null,
    latestTelemetry: null as TelemetryPayload | null,

    docModalOpen: false,
    modalDoc: null as HistoricalDoc | null,

    resultOpen: false,
    resultVictory: false,
    resultFailReason: '',
    resultDiagnosis: null as DiagnoseResponse | null,
    resultTelemetry: null as TelemetryPayload | null,
    unlockedMissionDocs: [] as HistoricalDoc[],
    hasNextMission: false,
    submitting: false,
  },

  // Non-reactive runtime refs
  _collector: new TelemetryCollector(),
  _tickTimer: null as ReturnType<typeof setInterval> | null,
  _pressTimer: null as ReturnType<typeof setInterval> | null,
  _charTimer: null as ReturnType<typeof setTimeout> | null,
  _wordTimer: null as ReturnType<typeof setTimeout> | null,
  _bannerTimer: null as ReturnType<typeof setTimeout> | null,
  _isKeyDown: false,
  _keyDownAt: 0,
  _liveBuffer: '',
  _decodedText: '',
  _received: [] as string[],
  _threatState: null as ThreatState | null,
  _powerLocked: false,
  _sessionEnded: false,
  _snrSamples: [] as number[],
  _runId: 0,
  _initialized: false,

  onLoad() {
    this.updateChineseEncoding(this.data.chineseInput);
  },

  onShow() {
    const app = getApp<RedcommAppOption>();
    const missions = app.globalData.missions;
    const docs = app.globalData.docs;
    const difficulty = app.globalData.difficulty;

    let targetMissionId = this.data.activeMissionId;
    let shouldReset = false;

    if (app.globalData.pendingMissionId !== undefined) {
      targetMissionId = app.globalData.pendingMissionId ?? '';
      app.globalData.pendingMissionId = undefined;
      shouldReset = true;
    } else if (!this._initialized && missions.length > 0) {
      targetMissionId = missions[0].id;
      shouldReset = true;
    }

    if (app.globalData.pendingFreePracticeText) {
      this.setData({ freePracticeText: app.globalData.pendingFreePracticeText });
      app.globalData.pendingFreePracticeText = null;
      targetMissionId = '';
      shouldReset = true;
    }

    this._initialized = true;
    this.setData({
      missions,
      allDocs: docs,
      difficulty,
      latestDiagnosis: app.globalData.latestDiagnosis,
      latestTelemetry: app.globalData.latestTelemetry,
      hasUnreadDiagnosis: app.globalData.hasUnreadDiagnosis,
    });

    if (shouldReset || targetMissionId !== this.data.activeMissionId) {
      this.applyMissionSelection(targetMissionId);
    } else {
      this.syncAudioSuspendState();
    }
  },

  onHide() {
    this.handleAppBackground();
  },

  onUnload() {
    this.clearAllTimers();
    radioAudioEngine.powerOff();
  },

  handleAppBackground() {
    if (this._isKeyDown) {
      this.forceReleaseKey();
    }
    radioAudioEngine.stopPlayback();
    if (this.data.isPlayingIncoming) {
      this.setData({ isPlayingIncoming: false, rxPulseActive: false, rxPulseLabel: '待机' });
    }
    if (
      this.data.poweredOn &&
      !this.data.resultOpen &&
      this._threatState &&
      this._threatState.status === 'running'
    ) {
      this.setData({ paused: true });
    }
    radioAudioEngine.setVolume(0);
    this._collector.pause();
    this.stopTickLoop();
  },

  isSuspended(): boolean {
    return (
      this.data.paused ||
      this.data.drawerOpen ||
      this.data.docModalOpen ||
      !this.data.poweredOn ||
      this.data.resultOpen
    );
  },

  isGuidedMode(): boolean {
    return this.data.difficulty === 'immersive' && this.data.speedPreset === 'novice';
  },

  isBusy(): boolean {
    if (this.data.mission) {
      return this._threatState?.status === 'running';
    }
    return Boolean(this._decodedText || this._liveBuffer || this._isKeyDown);
  },

  confirmIfBusy(message: string, onConfirm: () => void) {
    if (!this.isBusy()) {
      onConfirm();
      return;
    }
    wx.showModal({
      title: '确认切换',
      content: message,
      confirmColor: '#ac271c',
      success(res) {
        if (res.confirm) onConfirm();
      },
    });
  },

  clearMorseTimers() {
    if (this._charTimer) {
      clearTimeout(this._charTimer);
      this._charTimer = null;
    }
    if (this._wordTimer) {
      clearTimeout(this._wordTimer);
      this._wordTimer = null;
    }
  },

  stopPressTimer() {
    if (this._pressTimer) {
      clearInterval(this._pressTimer);
      this._pressTimer = null;
    }
  },

  stopTickLoop() {
    if (this._tickTimer) {
      clearInterval(this._tickTimer);
      this._tickTimer = null;
    }
  },

  clearAllTimers() {
    this.clearMorseTimers();
    this.stopPressTimer();
    this.stopTickLoop();
    if (this._bannerTimer) {
      clearTimeout(this._bannerTimer);
      this._bannerTimer = null;
    }
  },

  showTempBanner(msg: string, ms = 3200) {
    this.setData({ statusBanner: msg });
    this.refreshPaperTape();
    if (this._bannerTimer) clearTimeout(this._bannerTimer);
    this._bannerTimer = setTimeout(() => {
      this.setData({ statusBanner: '' });
      this.refreshPaperTape();
    }, ms);
  },

  applyMissionSelection(missionId: string) {
    const mission = missionId
      ? (this.data.missions.find((m) => m.id === missionId) ?? null)
      : null;

    const targetText = mission
      ? mission.targetMessage
      : this.data.freePracticeText.trim().replace(/\s+/g, ' ');
    const receiveOnly = mission?.mode === 'receive_only';
    const nextMission = mission
      ? this.data.missions.find((m) => m.order === mission.order + 1) ?? null
      : null;

    const instruction = mission
      ? MISSION_INSTRUCTIONS[mission.mode][this.data.difficulty]
      : '自由拍发摩尔斯电码，或切换到中文四码电报本体验汉字编码。';

    this.setData({
      activeMissionId: mission ? mission.id : '',
      mission,
      missionImage: mission ? `/assets/scene-${mission.order}.jpg` : '/assets/radio.jpg',
      missionInstruction: instruction,
      targetText,
      receiveOnly,
      hasNextMission: Boolean(nextMission),
      showHistoryDetail: false,
    });

    this.resetSession();
  },

  resetSession() {
    this.clearAllTimers();
    radioAudioEngine.stopPlayback();
    radioAudioEngine.keyUp();

    this._isKeyDown = false;
    this._keyDownAt = 0;
    this._liveBuffer = '';
    this._decodedText = '';
    this._received = [];
    this._powerLocked = false;
    this._sessionEnded = false;
    this._snrSamples = [];
    this._runId += 1;
    this._collector.reset();

    const mission = this.data.mission;
    const difficulty = this.data.difficulty;

    if (mission) {
      const pitchHz = mission.radioParams.baseFreqHz;
      const noisePct = Math.round(mission.radioParams.noiseLevel * 100);
      const initial = buildMissionInitialState(mission, difficulty);
      this._threatState = initial;

      radioAudioEngine.setParams({
        baseFreqHz: pitchHz,
        noiseLevel: mission.radioParams.noiseLevel,
        qsbDepth: mission.radioParams.qsbDepth,
      });
      radioAudioEngine.setBatteryLevel(initial.battery);
      radioAudioEngine.setFilterBandwidthHz(initial.filterBandwidthHz);
      radioAudioEngine.setJammingIntensity(
        mission.mode === 'transmit_jamming' ? computeJammingIntensity(initial) : 0,
      );

      const freqMin = mission.mechanics.freqMinMhz ?? 7.0;
      const freqMax = mission.mechanics.freqMaxMhz ?? 7.3;

      this.setData({
        pitchHz,
        noisePct,
        threatState: initial,
        freqMinMhz: freqMin,
        freqMaxMhz: freqMax,
        freqSliderMin: Math.round(freqMin * 1000),
        freqSliderMax: Math.round(freqMax * 1000),
        freqSliderVal: Math.round(initial.currentFreqMhz * 1000),
        currentFreqText: initial.currentFreqMhz.toFixed(3),
        clearFreqText: initial.clearFreqMhz.toFixed(2),
      });
    } else {
      this._threatState = null;
      radioAudioEngine.setBatteryLevel(100);
      radioAudioEngine.setJammingIntensity(0);
      radioAudioEngine.setFilterBandwidthHz(1200);
      this.setData({
        threatState: null,
        oscSnr: 0.92,
      });
    }

    this.setData({
      isKeyDown: false,
      pressBarPct: 0,
      isDashZone: false,
      isPlayingIncoming: false,
      rxPulseActive: false,
      rxPulseLabel: '待机',
      decodedText: '',
      rxInput: '',
      liveBuffer: '',
      liveBufferMarks: '…',
      paused: false,
      playCount: 0,
      replayCount: 0,
      statusBanner: '',
      resultOpen: false,
      resultDiagnosis: null,
      resultTelemetry: null,
      resultFailReason: '',
      submitting: false,
    });

    this.refreshSpeedMetrics();
    this.refreshThreatHud();
    this.refreshPaperTape();
    this.syncAudioSuspendState();
  },

  syncAudioSuspendState() {
    const suspended = this.isSuspended();
    if (suspended) {
      if (this._isKeyDown) this.forceReleaseKey();
      radioAudioEngine.stopPlayback();
      radioAudioEngine.setVolume(0);
      this.clearMorseTimers();
      this._collector.pause();
      this.stopTickLoop();
      if (this.data.isPlayingIncoming) {
        this.setData({ isPlayingIncoming: false, rxPulseActive: false, rxPulseLabel: '待机' });
      }
    } else {
      radioAudioEngine.setVolume(this.data.volume / 100);
      this._collector.resume();
      this.startTickLoopIfNeeded();
      // Restore pending char timer if user resumes with buffered symbols
      if (this._liveBuffer && !this._isKeyDown && !this.isGuidedMode() && !this._charTimer) {
        const unitMs = SPEED_PRESETS[this.data.speedPreset].unitMs;
        this._charTimer = setTimeout(
          () => this.commitBufferChar(),
          Math.round(CHAR_GAP_MULTIPLIER * unitMs),
        );
      }
    }
    this.refreshKeyAvailability();
  },

  startTickLoopIfNeeded() {
    if (!this.data.mission || this.isSuspended() || this._tickTimer) return;
    this._tickTimer = setInterval(() => {
      const current = this._threatState;
      const mission = this.data.mission;
      if (!current || !mission || current.status !== 'running' || this._sessionEnded) return;

      const next = tickThreatState(
        current,
        mission,
        this.data.difficulty,
        0.1,
        this._isKeyDown,
      );
      this._threatState = next;

      if (mission.mode === 'transmit_power') {
        radioAudioEngine.setBatteryLevel(next.battery);
        if (next.battery <= 0 && !this._powerLocked) {
          this._powerLocked = true;
          if (this._isKeyDown) this.forceReleaseKey();
          this.showTempBanner('⚡ 蓄电池电量耗尽！请点击手摇发电补电至 15% 以上。', 4500);
        }
      } else if (mission.mode === 'transmit_jamming') {
        radioAudioEngine.setJammingIntensity(computeJammingIntensity(next));
        radioAudioEngine.setFilterBandwidthHz(next.filterBandwidthHz);
      }

      this.refreshThreatHud();

      if (next.status === 'failed') {
        void this.finalizeRun('failed', this._decodedText, next.failReason);
      }
    }, 100);
  },

  refreshSpeedMetrics() {
    const cfg = SPEED_PRESETS[this.data.speedPreset];
    const dashThresholdMs = Math.round(cfg.unitMs * DASH_THRESHOLD_MULTIPLIER);
    const charGapMs = Math.round(cfg.unitMs * CHAR_GAP_MULTIPLIER);
    this.setData({
      currentWpm: cfg.wpm,
      dashThresholdMs,
      charGapMs,
      thresholdPct: Number(((dashThresholdMs / (dashThresholdMs * 1.8)) * 100).toFixed(1)),
    });
  },

  refreshThreatHud() {
    const t = this._threatState;
    const mission = this.data.mission;
    const oscMode: 'TX' | 'RX' | 'IDLE' = this._isKeyDown
      ? 'TX'
      : this.data.isPlayingIncoming
        ? 'RX'
        : 'IDLE';

    if (!t || !mission) {
      this.setData({
        oscMode,
        oscSnr: 0.92,
      });
      this.refreshKeyAvailability();
      return;
    }

    const hudLevel = Math.round(
      mission.mode === 'transmit_power' ? t.battery : t.exposure,
    );

    this.setData({
      threatState: t,
      timerText: formatCountdown(t.timeRemainingSec),
      timerUrgent: Math.ceil(t.timeRemainingSec) <= 20,
      hudLevel,
      oscMode,
      oscSnr: t.snr,
      currentFreqText: t.currentFreqMhz.toFixed(3),
      clearFreqText: t.clearFreqMhz.toFixed(2),
    });
    this.refreshKeyAvailability();
  },

  refreshKeyAvailability() {
    const mission = this.data.mission;
    const t = this._threatState;
    let keyDisabled = false;
    let keyDisabledReason = '';

    if (this.isSuspended() || this._sessionEnded) {
      keyDisabled = true;
      keyDisabledReason = this.data.paused ? '已暂停' : '';
    } else if (mission?.mode === 'transmit_power' && this._powerLocked) {
      keyDisabled = true;
      keyDisabledReason = '电量耗尽，请点击「手摇发电」补电至 15% 以上';
    } else if (
      mission?.mode === 'transmit_jamming' &&
      this.data.difficulty === 'immersive' &&
      t &&
      !t.signalLocked
    ) {
      keyDisabled = true;
      keyDisabledReason = '请先调谐频率与带宽锁定信道后再拍发';
    }

    this.setData({ keyDisabled, keyDisabledReason });
  },

  refreshPaperTape() {
    const target = this.data.targetText.replace(/\s+/g, ' ').trim();
    const decoded = this._decodedText;
    const liveBuffer = this._liveBuffer;
    const receiveOnly = this.data.receiveOnly;
    const assisted = this.data.difficulty === 'immersive';
    const index = decoded.length;
    const len = Math.max(target.length, index);

    const tiles: PaperTileView[] = [];
    for (let i = 0; i < len; i += 1) {
      const ch = target[i] || '';
      const actual = decoded[i] || '';
      const mismatch = !receiveOnly && Boolean(actual) && actual !== ch;
      const state: PaperTileView['state'] = mismatch
        ? 'wrong'
        : actual
          ? 'done'
          : i === index
            ? 'current'
            : '';
      const symbolRaw = receiveOnly ? actual : ch;
      const symbol = symbolRaw === ' ' ? '/' : symbolRaw || '_';

      let morseHint = '';
      if (assisted) {
        if (receiveOnly) {
          morseHint = formatMorseMarks(this._received[i] || '') || ' ';
        } else {
          morseHint = ch === ' ' ? '间隔' : formatMorseMarks(charToMorse(ch));
        }
      }

      tiles.push({
        index: i,
        symbol,
        morseHint,
        state,
        mismatchActual: mismatch ? (actual === ' ' ? '␣' : actual) : '',
      });
    }

    let feedbackText = this.data.statusBanner;
    if (!feedbackText && !receiveOnly) {
      let wrongIdx = -1;
      for (let i = 0; i < decoded.length; i += 1) {
        if (decoded[i] !== target[i]) {
          wrongIdx = i;
          break;
        }
      }
      const expected = target[index] || '';
      const pattern = expected ? charToMorse(expected) : '';
      if (wrongIdx >= 0) {
        feedbackText = `第 ${wrongIdx + 1} 位有误，可点击退格重发`;
      } else if (!target) {
        feedbackText = '请先设置练习目标';
      } else if (!expected) {
        feedbackText = '电文已拍完，可提交教官点评';
      } else if (expected === ' ') {
        feedbackText = '下一拍自动分词';
      } else if (!assisted) {
        feedbackText = `正在拍发 ${expected}`;
      } else if (!pattern.startsWith(liveBuffer)) {
        feedbackText = '点划不匹配，可退格修正';
      } else if (pattern === liveBuffer) {
        feedbackText = '松开并等待译码';
      } else {
        const nextSym = pattern[liveBuffer.length] === '.' ? '短按 ·' : '长按 −';
        feedbackText = `拍发 ${expected} · 下一拍${nextSym}`;
      }
    }

    const complete = decoded.trim().length >= target.length && target.length > 0;
    const canSubmit =
      !this.data.submitting &&
      !this._isKeyDown &&
      !liveBuffer &&
      Boolean(decoded.trim()) &&
      Boolean(target) &&
      (!this.data.mission || complete);

    this.setData({
      tiles,
      decodedText: decoded,
      liveBuffer,
      liveBufferMarks: formatMorseMarks(liveBuffer) || '…',
      feedbackText,
      hasInput: Boolean(decoded || liveBuffer),
      canSubmit,
    });
  },

  ensureMissionStarted() {
    const current = this._threatState;
    if (!this.data.mission || this._sessionEnded || current?.status !== 'idle') return;
    this._collector.startSession(nowMs());
    this._threatState = { ...current, status: 'running' };
    this.refreshThreatHud();
    this.startTickLoopIfNeeded();
  },

  // --- Power & Top Actions ---
  async onPowerOnTap(e: WechatMiniprogram.TouchEvent) {
    const muted = e.currentTarget.dataset.muted === '1';
    const vol = muted ? 0 : 72;
    radioAudioEngine.init();
    radioAudioEngine.setVolume(vol / 100);
    await radioAudioEngine.powerOn();
    this.setData({ poweredOn: true, volume: vol });
    this.syncAudioSuspendState();
    if (!muted) {
      void radioAudioEngine.playMorseSequence('R', 55).promise;
    }
  },

  onToggleMute() {
    const nextVol = this.data.volume > 0 ? 0 : 72;
    this.setData({ volume: nextVol });
    if (!this.isSuspended()) {
      radioAudioEngine.setVolume(nextVol / 100);
    }
  },

  onTogglePause() {
    if (!this.data.mission || this._threatState?.status !== 'running') return;
    this.setData({ paused: !this.data.paused });
    this.syncAudioSuspendState();
  },

  onSelectMissionPill(e: WechatMiniprogram.TouchEvent) {
    const nextId = (e.currentTarget.dataset.id as string) || '';
    if (nextId === this.data.activeMissionId) return;
    this.confirmIfBusy('当前练习还未完成，切换后将清空本次电文和计时。是否继续？', () => {
      this.applyMissionSelection(nextId);
    });
  },

  onToggleDifficulty() {
    const nextDiff: Difficulty = this.data.difficulty === 'immersive' ? 'pro' : 'immersive';
    this.confirmIfBusy('切换难度会重置当前练习。是否继续？', () => {
      const app = getApp<RedcommAppOption>();
      app.setDifficulty(nextDiff);
      this.setData({ difficulty: nextDiff });
      this.applyMissionSelection(this.data.activeMissionId);
    });
  },

  onSelectSpeed(e: WechatMiniprogram.TouchEvent) {
    if (this._isKeyDown || this.data.isPlayingIncoming) return;
    const preset = e.currentTarget.dataset.key as SpeedPreset;
    if (!preset || preset === this.data.speedPreset) return;
    this.setData({ speedPreset: preset });
    this.refreshSpeedMetrics();
    this.refreshPaperTape();
  },

  onToggleHistoryDetail() {
    this.setData({ showHistoryDetail: !this.data.showHistoryDetail });
  },

  onToggleAudioPanel() {
    this.setData({ showAudioPanel: !this.data.showAudioPanel });
  },

  onToggleMorseChart() {
    this.setData({ showMorseChart: !this.data.showMorseChart });
  },

  // --- Hardware Sliders & Special Mechanics ---
  onHandCrank() {
    const mission = this.data.mission;
    if (!mission || mission.mode !== 'transmit_power' || this._sessionEnded || this.isSuspended()) {
      return;
    }
    this.ensureMissionStarted();
    if (!this._threatState) return;
    const next = applyHandCrank(this._threatState, mission);
    this._threatState = next;
    radioAudioEngine.setBatteryLevel(next.battery);
    if (next.battery >= 15 && this._powerLocked) {
      this._powerLocked = false;
      this.setData({ statusBanner: '' });
    }
    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'medium' });
    }
    this.refreshThreatHud();
    this.refreshPaperTape();
  },

  onFreqChanging(e: WechatMiniprogram.SliderChange) {
    const freqMhz = Number(e.detail.value) / 1000;
    this.applyTuning(freqMhz, this._threatState?.filterBandwidthHz ?? 1200);
  },

  onBwChanging(e: WechatMiniprogram.SliderChange) {
    const bw = Number(e.detail.value);
    this.applyTuning(this._threatState?.currentFreqMhz ?? 7.15, bw);
  },

  applyTuning(freqMhz: number, bwHz: number) {
    const mission = this.data.mission;
    if (!mission || mission.mode !== 'transmit_jamming' || !this._threatState) return;
    this.ensureMissionStarted();
    const next = setTuning(this._threatState, mission, freqMhz, bwHz);
    this._threatState = next;
    radioAudioEngine.setJammingIntensity(computeJammingIntensity(next));
    radioAudioEngine.setFilterBandwidthHz(next.filterBandwidthHz);
    this.setData({
      freqSliderVal: Math.round(next.currentFreqMhz * 1000),
      statusBanner: '',
    });
    this.refreshThreatHud();
  },

  onPitchChange(e: WechatMiniprogram.SliderChange) {
    const pitchHz = Number(e.detail.value);
    this.setData({ pitchHz });
    radioAudioEngine.setFrequencyHz(pitchHz);
  },

  onNoiseChange(e: WechatMiniprogram.SliderChange) {
    const noisePct = Number(e.detail.value);
    this.setData({ noisePct });
    radioAudioEngine.setParams({ noiseLevel: noisePct / 100 });
  },

  onVolumeChange(e: WechatMiniprogram.SliderChange) {
    const volume = Number(e.detail.value);
    this.setData({ volume });
    if (!this.isSuspended()) {
      radioAudioEngine.setVolume(volume / 100);
    }
  },

  // --- Receive-Only Mode (Mission 1) ---
  async onPlayIncoming() {
    if (this.data.isPlayingIncoming) {
      radioAudioEngine.stopPlayback();
      this.setData({ isPlayingIncoming: false, rxPulseActive: false, rxPulseLabel: '待机' });
      this.refreshThreatHud();
      return;
    }
    const target = this.data.targetText;
    if (!target) return;
    if (!this.data.poweredOn) {
      await radioAudioEngine.powerOn();
      this.setData({ poweredOn: true });
    }
    this.ensureMissionStarted();
    this._received = [];
    const nextPlayCount = this.data.playCount + 1;
    this.setData({
      isPlayingIncoming: true,
      playCount: nextPlayCount,
      replayCount: Math.max(0, nextPlayCount - 1),
      rxPulseLabel: '收听中',
    });
    this.refreshThreatHud();

    const unitMs = SPEED_PRESETS[this.data.speedPreset].unitMs;
    const handle = radioAudioEngine.playMorseSequence(target, unitMs, (info) => {
      if (info.active && info.symbol !== 'gap') {
        this._received[info.charIndex] = (this._received[info.charIndex] ?? '') + info.symbol;
        this.refreshPaperTape();
      }
      this.setData({
        rxPulseActive: info.active,
        rxPulseLabel: info.active ? (info.symbol === '-' ? '长音' : '短音') : '收听中',
      });
    });

    await handle.promise;
    this.setData({
      isPlayingIncoming: false,
      rxPulseActive: false,
      rxPulseLabel: '待机',
    });
    this.refreshThreatHud();
  },

  onRxInputChange(e: WechatMiniprogram.Input) {
    this.applyRxText(e.detail.value);
  },

  onTapQuickKey(e: WechatMiniprogram.TouchEvent) {
    const ch = e.currentTarget.dataset.ch as string;
    if (!ch) return;
    this.applyRxText(`${this._decodedText}${ch}`);
  },

  applyRxText(raw: string) {
    const maxLen = this.data.targetText.length;
    const cleaned = raw
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, maxLen);
    if (cleaned.length > 0) this.ensureMissionStarted();
    this._decodedText = cleaned;
    this.setData({ rxInput: cleaned });
    this.refreshPaperTape();
  },

  // --- Straight Telegraph Key (Touch Events) ---
  onKeyTouchStart() {
    if (this.data.receiveOnly || this._sessionEnded || this.isSuspended()) return;

    if (this.isGuidedMode() && this._decodedText.length >= this.data.targetText.length) {
      this.showTempBanner(
        this.data.targetText ? '目标已拍完，可提交点评或退格修改。' : '请先设置练习目标。',
      );
      return;
    }

    if (this.data.isPlayingIncoming) {
      radioAudioEngine.stopPlayback();
      this.setData({ isPlayingIncoming: false });
    }

    if (this._isKeyDown) return;

    const mission = this.data.mission;
    if (
      mission?.mode === 'transmit_jamming' &&
      this.data.difficulty === 'immersive' &&
      !this._threatState?.signalLocked
    ) {
      this.showTempBanner('请先调整频率与带宽，锁定信道后再拍发。');
      return;
    }

    if (mission?.mode === 'transmit_power') {
      const batt = this._threatState?.battery ?? 100;
      if (batt <= 0 || this._powerLocked) {
        this.showTempBanner('⚡ 电量耗尽！请点击「手摇发电」补电至 15% 以上。');
        return;
      }
    }

    this.ensureMissionStarted();
    this.clearMorseTimers();

    if (this.data.targetText[this._decodedText.length] === ' ') {
      this._decodedText += ' ';
    }

    this._isKeyDown = true;
    this._keyDownAt = nowMs();
    radioAudioEngine.keyDown();
    this._collector.recordKeyDown(this._keyDownAt);

    if (typeof wx.vibrateShort === 'function') {
      wx.vibrateShort({ type: 'light' });
    }

    this.setData({ isKeyDown: true, pressBarPct: 0, isDashZone: false });
    this.refreshThreatHud();

    const threshold = this.data.dashThresholdMs;
    this.stopPressTimer();
    this._pressTimer = setInterval(() => {
      if (!this._isKeyDown) return;
      const elapsed = Math.min(threshold * 2, nowMs() - this._keyDownAt);
      const pct = Math.min(100, (elapsed / (threshold * 1.8)) * 100);
      this.setData({
        pressBarPct: Math.round(pct),
        isDashZone: elapsed >= threshold,
      });
    }, 30);
  },

  onKeyTouchEnd() {
    if (!this._isKeyDown) return;
    this.stopPressTimer();
    this._isKeyDown = false;
    radioAudioEngine.keyUp();

    const unitMs = SPEED_PRESETS[this.data.speedPreset].unitMs;
    const upAt = nowMs();
    const durationMs = Math.max(0, upAt - this._keyDownAt);
    this._keyDownAt = 0;

    const symbol = classifyKeyDuration(durationMs, unitMs);
    const record = this._collector.recordKeyUp(symbol, upAt);

    this.setData({ isKeyDown: false, pressBarPct: 0, isDashZone: false });
    this.refreshThreatHud();

    if (!record || symbol === null) return;

    this._liveBuffer = `${this._liveBuffer}${symbol}`;
    this.refreshPaperTape();

    // Assisted novice mode auto-commits once buffer matches expected letter
    if (this.isGuidedMode()) {
      const expectedChar = this.data.targetText[this._decodedText.length] ?? '';
      if (this._liveBuffer === charToMorse(expectedChar)) {
        this.commitBufferChar();
      }
      return;
    }

    this.clearMorseTimers();
    this._charTimer = setTimeout(
      () => this.commitBufferChar(),
      Math.round(CHAR_GAP_MULTIPLIER * unitMs),
    );

    const allowSpaces = !this.data.mission || this.data.mission.targetMessage.includes(' ');
    if (allowSpaces) {
      this._wordTimer = setTimeout(() => {
        if (this._decodedText && this.data.targetText[this._decodedText.length] === ' ') {
          this._decodedText += ' ';
          this.refreshPaperTape();
        }
      }, Math.round(WORD_GAP_MULTIPLIER * unitMs));
    }
  },

  forceReleaseKey() {
    this.stopPressTimer();
    this._isKeyDown = false;
    this._keyDownAt = 0;
    radioAudioEngine.keyUp();
    this.setData({ isKeyDown: false, pressBarPct: 0, isDashZone: false });
    this.refreshThreatHud();
  },

  commitBufferChar() {
    this._charTimer = null;
    const code = this._liveBuffer;
    if (!code) return;
    this._liveBuffer = '';

    let decodedChar = morseToChar(code);
    const mission = this.data.mission;
    const ts = this._threatState;

    if (mission?.mode === 'transmit_jamming' && ts) {
      this._snrSamples.push(ts.snr);
      if (!ts.signalLocked) {
        if (this.data.difficulty === 'pro') {
          decodedChar = '?';
          this.showTempBanner('信噪比过低，电文被敌台干扰淹没！请先调谐至清晰频点');
        } else {
          this.showTempBanner('⚠ 当前频段信噪比偏低，建议先调谐避开敌台干扰峰');
        }
      }
    }

    this._decodedText = `${this._decodedText}${decodedChar}`;
    this.refreshPaperTape();

    if (
      mission &&
      !this._sessionEnded &&
      compareMessages(mission.targetMessage, this._decodedText).isExactMatch
    ) {
      if (this._threatState) {
        this._threatState = { ...this._threatState, status: 'victory' };
      }
      void this.finalizeRun('victory', this._decodedText);
    }
  },

  // --- Paper Tape Tools ---
  onBackspace() {
    this.setData({ statusBanner: '' });
    this.clearMorseTimers();
    if (this._liveBuffer) {
      this._liveBuffer = this._liveBuffer.slice(0, -1);
      this.refreshPaperTape();
      return;
    }
    this._decodedText = this._decodedText.slice(0, -1);
    this.setData({ rxInput: this._decodedText });
    this.refreshPaperTape();
  },

  onClearTape() {
    this.clearMorseTimers();
    this._liveBuffer = '';
    this._decodedText = '';
    this.setData({ rxInput: '', statusBanner: '' });
    this.refreshPaperTape();
  },

  // --- Free Practice & Chinese 4-Digit Codebook ---
  onSwitchFreeTab(e: WechatMiniprogram.TouchEvent) {
    const tab = e.currentTarget.dataset.tab as 'ascii' | 'chinese';
    this.setData({ freeTab: tab });
  },

  onFreeTargetInput(e: WechatMiniprogram.Input) {
    const cleaned = e.detail.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 24);
    this.setData({ freePracticeText: cleaned, targetText: cleaned.trim().replace(/\s+/g, ' ') });
    this.onClearTape();
  },

  async onPreviewFreeMorse() {
    const text = this.data.targetText;
    if (!text) return;
    if (!this.data.poweredOn) {
      await radioAudioEngine.powerOn();
      this.setData({ poweredOn: true });
    }
    this.setData({ isPlayingIncoming: true });
    this.refreshThreatHud();
    const unitMs = SPEED_PRESETS[this.data.speedPreset].unitMs;
    await radioAudioEngine.playMorseSequence(text, unitMs).promise;
    this.setData({ isPlayingIncoming: false });
    this.refreshThreatHud();
  },

  onChineseInput(e: WechatMiniprogram.Input) {
    const val = e.detail.value.slice(0, 8);
    this.setData({ chineseInput: val });
    this.updateChineseEncoding(val);
  },

  onTapChinesePreset(e: WechatMiniprogram.TouchEvent) {
    const phrase = e.currentTarget.dataset.phrase as string;
    if (!phrase) return;
    this.setData({ chineseInput: phrase });
    this.updateChineseEncoding(phrase);
  },

  updateChineseEncoding(text: string) {
    const encoded = encodeChineseToTelegraph(text.trim());
    const allValid = encoded.length > 0 && encoded.every((item) => Boolean(item.code));
    const target = allValid ? encoded.map((item) => item.code).join(' ') : '';
    this.setData({
      encodedChinese: encoded,
      encodedDigitsTarget: target,
    });
  },

  onLoadChineseTarget() {
    const digits = this.data.encodedDigitsTarget;
    if (!digits) return;
    this.setData({
      freePracticeText: digits,
      targetText: digits,
      freeTab: 'ascii',
    });
    this.onClearTape();
    wx.showToast({ title: '已载入电码目标', icon: 'none' });
  },

  // --- Submit / Restart / Finalize ---
  onSubmitTap() {
    if (!this.data.canSubmit) return;
    const mission = this.data.mission;
    if (!mission) {
      void this.finalizeRun('free', this._decodedText);
      return;
    }
    const text = this._decodedText.trim();
    const comparison = compareMessages(mission.targetMessage, text);
    const minAcc = this.data.difficulty === 'pro' ? 0.85 : 0.7;

    if (comparison.accuracy >= minAcc) {
      if (this._threatState) this._threatState = { ...this._threatState, status: 'victory' };
      void this.finalizeRun('victory', text);
    } else {
      const reason = `译码准确率仅 ${Math.round(comparison.accuracy * 100)}%，未达${
        this.data.difficulty === 'pro' ? '专业(85%)' : '通关(70%)'
      }标准`;
      if (this._threatState) {
        this._threatState = { ...this._threatState, status: 'failed', failReason: reason };
      }
      void this.finalizeRun('failed', text, reason);
    }
  },

  onRestartTap() {
    this.confirmIfBusy('重新开始将清空本次电文和计时，是否继续？', () => {
      this.resetSession();
    });
  },

  async finalizeRun(
    outcome: 'victory' | 'failed' | 'free',
    overrideDecoded?: string,
    failReason?: string,
  ) {
    if (this._sessionEnded && outcome !== 'free') return;
    if (outcome !== 'free') this._sessionEnded = true;

    this.clearAllTimers();
    radioAudioEngine.stopPlayback();
    radioAudioEngine.keyUp();
    this._isKeyDown = false;

    const mission = this.data.mission;
    const ts = this._threatState;
    const finalDecoded = (overrideDecoded ?? this._decodedText).trim();
    const avgSnr =
      this._snrSamples.length > 0
        ? Number(
            (this._snrSamples.reduce((s, n) => s + n, 0) / this._snrSamples.length).toFixed(3),
          )
        : ts?.snr;

    const payload = this._collector.buildPayload({
      missionId: mission?.id ?? 'free_practice',
      mode: mission?.mode ?? 'free_practice',
      difficulty: this.data.difficulty,
      targetText: this.data.targetText,
      decodedText: finalDecoded,
      missionMetrics: mission
        ? {
            maxExposure: mission.mode === 'transmit_stealth' ? ts?.maxExposure : undefined,
            powerOutages: mission.mode === 'transmit_power' ? ts?.powerOutages : undefined,
            avgSnr: mission.mode === 'transmit_jamming' ? avgSnr : undefined,
            replayCount: mission.mode === 'receive_only' ? this.data.replayCount : undefined,
            crankCount: mission.mode === 'transmit_power' ? ts?.crankCount : undefined,
          }
        : {},
    });

    const app = getApp<RedcommAppOption>();
    const unlockedDocs =
      mission && outcome === 'victory'
        ? this.data.allDocs.filter((d) => mission.relatedDocIds.includes(d.doc_id))
        : [];

    if (outcome === 'victory' && mission) {
      app.markMissionVictory(mission);
    }

    this.setData({
      isKeyDown: false,
      isPlayingIncoming: false,
      submitting: true,
      resultOpen: true,
      resultVictory: outcome === 'victory' || outcome === 'free',
      resultFailReason: failReason || '',
      resultTelemetry: payload,
      resultDiagnosis: null,
      unlockedMissionDocs: unlockedDocs,
    });
    this.syncAudioSuspendState();

    const submittedRun = ++this._runId;
    const diagnosis = await diagnoseTelemetry(payload);
    if (submittedRun !== this._runId) return;

    app.setLatestDiagnosis(diagnosis, payload);
    this.setData({
      resultDiagnosis: diagnosis,
      latestDiagnosis: diagnosis,
      latestTelemetry: payload,
      hasUnreadDiagnosis: true,
      submitting: false,
    });
  },

  // --- Drawer & Modals ---
  onOpenCoachDrawer(e: WechatMiniprogram.TouchEvent) {
    const tab = (e.currentTarget.dataset.tab as 'coach' | 'historian') || 'historian';
    const app = getApp<RedcommAppOption>();
    if (tab === 'coach') app.clearUnreadDiagnosis();
    this.setData({
      drawerTab: tab,
      drawerOpen: true,
      hasUnreadDiagnosis: tab === 'coach' ? false : this.data.hasUnreadDiagnosis,
    });
    this.syncAudioSuspendState();
  },

  onChangeDrawerTab(e: WechatMiniprogram.CustomEvent<{ tab: 'coach' | 'historian' }>) {
    const tab = e.detail.tab;
    const app = getApp<RedcommAppOption>();
    if (tab === 'coach') app.clearUnreadDiagnosis();
    this.setData({
      drawerTab: tab,
      hasUnreadDiagnosis: tab === 'coach' ? false : this.data.hasUnreadDiagnosis,
    });
  },

  onCloseDrawer() {
    this.setData({ drawerOpen: false });
    this.syncAudioSuspendState();
  },

  async onOpenDocEvent(e: WechatMiniprogram.CustomEvent<{ docId: string }>) {
    const docId = e.detail.docId;
    if (!docId) return;
    let doc = this.data.allDocs.find((d) => d.doc_id === docId) ?? null;
    if (!doc) doc = await fetchDocById(docId);
    if (!doc) return;
    this.setData({ modalDoc: doc, docModalOpen: true });
    this.syncAudioSuspendState();
  },

  onCloseDocModal() {
    this.setData({ docModalOpen: false, modalDoc: null });
    this.syncAudioSuspendState();
  },

  onJumpDocToArchive(e: WechatMiniprogram.CustomEvent<{ docId: string }>) {
    const docId = e.detail.docId;
    const app = getApp<RedcommAppOption>();
    app.globalData.pendingHighlightDocId = docId;
    this.setData({ docModalOpen: false, drawerOpen: false });
    wx.switchTab({ url: '/pages/archive/index' });
  },

  onLaunchDrill(e: WechatMiniprogram.CustomEvent<{ word: string }>) {
    const cleaned = (e.detail.word || '')
      .toUpperCase()
      .replace(/[^A-Z0-9 ]/g, '')
      .trim();
    this.setData({
      drawerOpen: false,
      resultOpen: false,
      freePracticeText: cleaned || 'CQ',
    });
    this.applyMissionSelection('');
  },

  onCloseResult() {
    this.setData({ resultOpen: false });
    this.syncAudioSuspendState();
  },

  onRetryResult() {
    this.setData({ resultOpen: false });
    this.resetSession();
  },

  onNextMissionResult() {
    const mission = this.data.mission;
    if (!mission) return;
    const next = this.data.missions.find((m) => m.order === mission.order + 1);
    this.setData({ resultOpen: false });
    if (next) {
      this.applyMissionSelection(next.id);
    }
  },

  onAskHistorianFromResult() {
    this.setData({
      resultOpen: false,
      drawerTab: 'historian',
      drawerOpen: true,
    });
    this.syncAudioSuspendState();
  },
});
