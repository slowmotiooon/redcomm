import { Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MissionResultModal } from '../components/MissionResultModal';
import { PowerSwitchOverlay } from '../components/PowerSwitchOverlay';
import { RadioConsole } from '../components/RadioConsole';
import { radioAudioEngine } from '../engines/audioEngine';
import {
  charToMorse,
  CHAR_GAP_MULTIPLIER,
  classifyKeyDuration,
  compareMessages,
  morseToChar,
  SPEED_PRESETS,
  WORD_GAP_MULTIPLIER,
} from '../engines/morseCodec';
import { TelemetryCollector } from '../engines/telemetry';
import {
  applyHandCrank,
  computeJammingIntensity,
  createInitialThreatState,
  setTuning,
  tickThreatState,
} from '../engines/threatEngine';
import { diagnoseTelemetry } from '../services/api';
import type {
  DiagnoseResponse,
  Difficulty,
  HistoricalDoc,
  MissionConfig,
  SpeedPreset,
  TelemetryPayload,
  ThreatState,
} from '../types';

interface SimulatorProps {
  missions: MissionConfig[];
  activeMissionId: string | null;
  onSelectMission: (missionId: string | null) => void;
  freePracticeText: string;
  onChangeFreePracticeText: (text: string) => void;
  difficulty: Difficulty;
  volume: number;
  setVolume: (n: number) => void;
  poweredOn: boolean;
  overlayOpen: boolean;
  onBusyChange: (busy: boolean) => void;
  onPowerOn: (muted: boolean) => Promise<void>;
  allDocs: HistoricalDoc[];
  onMissionVictory: (mission: MissionConfig) => void;
  onDiagnosisReady: (diagnosis: DiagnoseResponse, telemetry: TelemetryPayload) => void;
  onLaunchDrill: (word: string) => void;
  onOpenDoc: (docId: string) => void;
  onOpenHistorian: () => void;
  onBackHome: () => void;
}

function buildMissionInitialState(mission: MissionConfig, difficulty: Difficulty): ThreatState {
  const base = createInitialThreatState(mission, difficulty);
  if (mission.mode === 'transmit_power') {
    // 起始电量设为 68%，让学员在 5 字符电文内即可真实体验手摇发电补电
    return { ...base, battery: 68 };
  }
  return base;
}

export function Simulator({
  missions,
  activeMissionId,
  onSelectMission,
  freePracticeText,
  onChangeFreePracticeText,
  difficulty,
  volume,
  setVolume,
  poweredOn,
  overlayOpen,
  onBusyChange,
  onPowerOn,
  allDocs,
  onMissionVictory,
  onDiagnosisReady,
  onLaunchDrill,
  onOpenDoc,
  onOpenHistorian,
  onBackHome,
}: SimulatorProps) {
  const mission = useMemo(
    () => (activeMissionId ? (missions.find((m) => m.id === activeMissionId) ?? null) : null),
    [missions, activeMissionId],
  );

  const nextMission = useMemo(() => {
    if (!mission) return null;
    return missions.find((m) => m.order === mission.order + 1) ?? null;
  }, [mission, missions]);

  const targetText = mission ? mission.targetMessage : freePracticeText.trim().replace(/\s+/g, ' ');
  const receiveOnly = mission?.mode === 'receive_only';

  // Radio hardware parameters
  const [speedPreset, setSpeedPreset] = useState<SpeedPreset>('standard');
  const [pitchHz, setPitchHz] = useState<number>(mission?.radioParams.baseFreqHz ?? 680);

  const [noiseLevel, setNoiseLevel] = useState<number>(mission?.radioParams.noiseLevel ?? 0.14);

  // Live keying / RX state
  const [decodedText, setDecodedText] = useState('');
  const [liveBuffer, setLiveBuffer] = useState('');
  const [isKeyDown, setIsKeyDown] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Receive-only playback state
  const [isPlayingIncoming, setIsPlayingIncoming] = useState(false);
  const [rxPulseActive, setRxPulseActive] = useState(false);
  const [rxPulseSymbol, setRxPulseSymbol] = useState<'.' | '-' | 'gap'>('gap');
  const [received, setReceived] = useState<string[]>([]);
  const [paused, setPaused] = useState(false);

  const [playCount, setPlayCount] = useState(0);
  const replayCount = Math.max(0, playCount - 1);

  // Threat & hardware state
  const [threatState, setThreatState] = useState<ThreatState | null>(() =>
    mission ? buildMissionInitialState(mission, difficulty) : null,
  );
  const [crankSpinKey, setCrankSpinKey] = useState(0);
  const [powerLocked, setPowerLocked] = useState(false);

  // Result modal state
  const [resultOpen, setResultOpen] = useState(false);
  const suspended = paused || overlayOpen || !poweredOn || resultOpen;
  const guided = difficulty === 'immersive' && speedPreset === 'novice';
  const busy = mission
    ? threatState?.status === 'running'
    : !!(decodedText || liveBuffer || isKeyDown);
  useEffect(() => {
    onBusyChange(busy);
  }, [busy, onBusyChange]);
  const [resultVictory, setResultVictory] = useState(false);
  const [resultFailReason, setResultFailReason] = useState<string | undefined>(undefined);
  const [resultDiagnosis, setResultDiagnosis] = useState<DiagnoseResponse | null>(null);
  const [resultTelemetry, setResultTelemetry] = useState<TelemetryPayload | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Refs for real-time timers without stale closures
  const collectorRef = useRef<TelemetryCollector>(new TelemetryCollector());
  const liveBufferRef = useRef('');
  const decodedRef = useRef('');
  const isKeyDownRef = useRef(false);
  const keyDownAtRef = useRef<number | null>(null);
  const charTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wordTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const threatStateRef = useRef<ThreatState | null>(threatState);
  const sessionEndedRef = useRef(false);
  const snrSamplesRef = useRef<number[]>([]);
  const powerLockedRef = useRef(false);
  const runId = useRef(0);
  const lastBannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  threatStateRef.current = threatState;
  decodedRef.current = decodedText;
  liveBufferRef.current = liveBuffer;
  powerLockedRef.current = powerLocked;

  const showTempBanner = useCallback((msg: string, ms = 3200) => {
    setStatusBanner(msg);
    if (lastBannerTimerRef.current) clearTimeout(lastBannerTimerRef.current);
    lastBannerTimerRef.current = setTimeout(() => {
      setStatusBanner(null);
    }, ms);
  }, []);

  const clearMorseTimers = useCallback(() => {
    if (charTimerRef.current) {
      clearTimeout(charTimerRef.current);
      charTimerRef.current = null;
    }
    if (wordTimerRef.current) {
      clearTimeout(wordTimerRef.current);
      wordTimerRef.current = null;
    }
  }, []);

  const resetSession = useCallback(() => {
    clearMorseTimers();
    radioAudioEngine.stopPlayback();
    radioAudioEngine.keyUp();

    setIsKeyDown(false);
    isKeyDownRef.current = false;
    setIsPlayingIncoming(false);
    setRxPulseActive(false);
    setDecodedText('');
    decodedRef.current = '';
    setLiveBuffer('');
    liveBufferRef.current = '';
    setReceived([]);
    setPaused(false);
    setPlayCount(0);
    setStatusBanner(null);
    setResultOpen(false);
    setResultDiagnosis(null);
    setResultTelemetry(null);
    setResultFailReason(undefined);
    setPowerLocked(false);
    powerLockedRef.current = false;
    sessionEndedRef.current = false;
    runId.current++;
    setSubmitting(false);
    snrSamplesRef.current = [];
    collectorRef.current.reset();

    if (mission) {
      const nextPitch = mission.radioParams.baseFreqHz;
      const nextNoise = mission.radioParams.noiseLevel;
      setPitchHz(nextPitch);
      setNoiseLevel(nextNoise);
      radioAudioEngine.setParams({
        baseFreqHz: nextPitch,
        noiseLevel: nextNoise,
        qsbDepth: mission.radioParams.qsbDepth,
      });
      const initial = buildMissionInitialState(mission, difficulty);
      setThreatState(initial);
      threatStateRef.current = initial;
      radioAudioEngine.setBatteryLevel(initial.battery);
      radioAudioEngine.setFilterBandwidthHz(initial.filterBandwidthHz);
      radioAudioEngine.setJammingIntensity(
        mission.mode === 'transmit_jamming' ? computeJammingIntensity(initial) : 0,
      );
    } else {
      setThreatState(null);
      threatStateRef.current = null;
      radioAudioEngine.setBatteryLevel(100);
      radioAudioEngine.setJammingIntensity(0);
      radioAudioEngine.setFilterBandwidthHz(1200);
    }
  }, [clearMorseTimers, difficulty, mission]);

  // Reset when mission or difficulty changes
  useEffect(() => {
    resetSession();
    window.scrollTo(0, 0);
  }, [mission?.id, difficulty, resetSession]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      clearMorseTimers();
      runId.current++;
      if (lastBannerTimerRef.current) clearTimeout(lastBannerTimerRef.current);
      radioAudioEngine.stopPlayback();
      radioAudioEngine.keyUp();
    };
  }, [clearMorseTimers]);

  // Sync audio knob adjustments
  useEffect(() => {
    radioAudioEngine.setFrequencyHz(pitchHz);
  }, [pitchHz]);

  useEffect(() => {
    radioAudioEngine.setVolume(suspended ? 0 : volume);
  }, [suspended, volume]);

  useEffect(() => {
    radioAudioEngine.setParams({ noiseLevel });
  }, [noiseLevel]);

  // Finalize & evaluate telemetry
  const finalizeRun = useCallback(
    async (
      outcome: 'victory' | 'failed' | 'free',
      overrideDecoded?: string,
      failReason?: string,
    ) => {
      if (sessionEndedRef.current && outcome !== 'free') return;
      if (outcome !== 'free') {
        sessionEndedRef.current = true;
      }

      clearMorseTimers();
      radioAudioEngine.stopPlayback();
      radioAudioEngine.keyUp();
      setIsKeyDown(false);
      isKeyDownRef.current = false;
      setIsPlayingIncoming(false);

      const finalDecoded = (overrideDecoded ?? decodedRef.current).trim();
      const ts = threatStateRef.current;

      const avgSnr =
        snrSamplesRef.current.length > 0
          ? Number(
              (
                snrSamplesRef.current.reduce((s, n) => s + n, 0) / snrSamplesRef.current.length
              ).toFixed(3),
            )
          : ts?.snr;

      const payload = collectorRef.current.buildPayload({
        missionId: mission?.id ?? 'free_practice',
        mode: mission?.mode ?? 'free_practice',
        difficulty,
        targetText,
        decodedText: finalDecoded,
        missionMetrics: mission
          ? {
              maxExposure: mission.mode === 'transmit_stealth' ? ts?.maxExposure : undefined,
              powerOutages: mission.mode === 'transmit_power' ? ts?.powerOutages : undefined,
              avgSnr: mission.mode === 'transmit_jamming' ? avgSnr : undefined,
              replayCount: mission.mode === 'receive_only' ? replayCount : undefined,
              crankCount: mission.mode === 'transmit_power' ? ts?.crankCount : undefined,
            }
          : {},
      });

      setSubmitting(true);
      setResultTelemetry(payload);
      setResultVictory(outcome === 'victory' || outcome === 'free');
      setResultFailReason(failReason);
      setResultOpen(true);

      if (outcome === 'victory' && mission) {
        onMissionVictory(mission);
      }

      const submittedRun = ++runId.current;
      const diagnosis = await diagnoseTelemetry(payload);
      if (submittedRun !== runId.current) return;
      setResultDiagnosis(diagnosis);
      setSubmitting(false);
      onDiagnosisReady(diagnosis, payload);
    },
    [
      clearMorseTimers,
      difficulty,
      mission,
      onDiagnosisReady,
      onMissionVictory,
      replayCount,
      targetText,
    ],
  );

  // Check manual or auto submission
  const evaluateSubmission = useCallback(
    (candidateDecoded?: string) => {
      if (!mission) {
        void finalizeRun('free', candidateDecoded);
        return;
      }
      const text = (candidateDecoded ?? decodedRef.current).trim();
      const comparison = compareMessages(mission.targetMessage, text);
      const minAcc = difficulty === 'pro' ? 0.85 : 0.7;

      if (comparison.accuracy >= minAcc) {
        setThreatState((prev) => (prev ? { ...prev, status: 'victory' } : prev));
        void finalizeRun('victory', text);
      } else {
        setThreatState((prev) =>
          prev
            ? {
                ...prev,
                status: 'failed',
                failReason: `译码准确率仅 ${Math.round(comparison.accuracy * 100)}%，未达${difficulty === 'pro' ? '专业(85%)' : '通关(70%)'}标准`,
              }
            : prev,
        );
        void finalizeRun(
          'failed',
          text,
          `译码准确率仅 ${Math.round(comparison.accuracy * 100)}%，未达${difficulty === 'pro' ? '专业(85%)' : '通关(70%)'}标准`,
        );
      }
    },
    [difficulty, finalizeRun, mission],
  );

  // Ensure mission threat engine starts on first user interaction
  const ensureMissionStarted = useCallback(() => {
    const current = threatStateRef.current;
    if (!mission || sessionEndedRef.current || current?.status !== 'idle') return;
    // Initialize before recordKeyDown. React may defer or replay a state updater,
    // which would clear the first pending keystroke if startSession ran there.
    collectorRef.current.startSession();
    const running: ThreatState = { ...current, status: 'running' };
    threatStateRef.current = running;
    setThreatState(running);
  }, [mission]);

  // 100ms Mission Threat Engine tick
  useEffect(() => {
    if (!mission || suspended) return;
    const id = window.setInterval(() => {
      const current = threatStateRef.current;
      if (!current || current.status !== 'running' || sessionEndedRef.current) return;

      const next = tickThreatState(current, mission, difficulty, 0.1, isKeyDownRef.current);
      threatStateRef.current = next;
      setThreatState(next);

      // Sync audio engine with live battery & jamming state
      if (mission.mode === 'transmit_power') {
        radioAudioEngine.setBatteryLevel(next.battery);
        if (next.battery <= 0 && !powerLockedRef.current) {
          powerLockedRef.current = true;
          setPowerLocked(true);
          if (isKeyDownRef.current) {
            radioAudioEngine.keyUp();
            isKeyDownRef.current = false;
            setIsKeyDown(false);
          }
          showTempBanner('⚡ 蓄电池电量耗尽！请手摇发电至 15% 以上恢复发报。', 4500);
        }
      } else if (mission.mode === 'transmit_jamming') {
        radioAudioEngine.setJammingIntensity(computeJammingIntensity(next));
        radioAudioEngine.setFilterBandwidthHz(next.filterBandwidthHz);
      }

      if (next.status === 'failed') {
        void finalizeRun('failed', decodedRef.current, next.failReason);
      }
    }, 100);

    return () => window.clearInterval(id);
  }, [difficulty, finalizeRun, mission, suspended, showTempBanner]);

  // Commit Morse character from buffer
  const commitBufferChar = useCallback(() => {
    charTimerRef.current = null;
    const code = liveBufferRef.current;
    if (!code) return;

    liveBufferRef.current = '';
    setLiveBuffer('');

    const ts = threatStateRef.current;
    let decodedChar = morseToChar(code);

    if (mission?.mode === 'transmit_jamming' && ts) {
      snrSamplesRef.current.push(ts.snr);
      if (!ts.signalLocked) {
        if (difficulty === 'pro') {
          decodedChar = '?';
          showTempBanner('信噪比过低，电文被敌台干扰淹没！请先调谐至清晰频点');
        } else {
          showTempBanner('⚠ 当前频段信噪比偏低，建议先调谐避开敌台干扰峰');
        }
      }
    }

    const nextText = `${decodedRef.current}${decodedChar}`;
    decodedRef.current = nextText;
    setDecodedText(nextText);

    // Check auto-completion for exact mission target match
    if (
      mission &&
      !sessionEndedRef.current &&
      compareMessages(mission.targetMessage, nextText).isExactMatch
    ) {
      setThreatState((prev) => (prev ? { ...prev, status: 'victory' } : prev));
      void finalizeRun('victory', nextText);
    }
  }, [difficulty, finalizeRun, mission, showTempBanner]);

  // KeyDown handler
  const handleKeyDown = useCallback(() => {
    if (guided && decodedRef.current.length >= targetText.length) {
      showTempBanner(targetText ? '目标已拍完，可提交点评或退格修改。' : '请先设置练习目标。');
      return;
    }
    if (receiveOnly || sessionEndedRef.current || resultOpen || suspended) return;
    if (isPlayingIncoming) radioAudioEngine.stopPlayback();
    if (isKeyDownRef.current) return;

    if (
      mission?.mode === 'transmit_jamming' &&
      !threatStateRef.current?.signalLocked &&
      difficulty === 'immersive'
    ) {
      showTempBanner('先调整频率与带宽，锁定信道后拍发。');
      return;
    }
    if (mission?.mode === 'transmit_power') {
      const batt = threatStateRef.current?.battery ?? 100;
      if (batt <= 0 || powerLockedRef.current) {
        showTempBanner('⚡ 电量耗尽！请点击手摇发电机或按 R 键补电至 15% 以上。');
        return;
      }
    }

    ensureMissionStarted();
    clearMorseTimers();

    if (targetText[decodedRef.current.length] === ' ') {
      decodedRef.current += ' ';
      setDecodedText(decodedRef.current);
    }

    isKeyDownRef.current = true;
    keyDownAtRef.current = performance.now();
    setIsKeyDown(true);
    radioAudioEngine.keyDown();
    collectorRef.current.recordKeyDown(keyDownAtRef.current);
  }, [
    clearMorseTimers,
    ensureMissionStarted,
    guided,
    difficulty,
    mission?.mode,
    targetText,
    receiveOnly,
    resultOpen,
    suspended,
    isPlayingIncoming,
    showTempBanner,
  ]);

  // KeyUp handler
  const handleKeyUp = useCallback(() => {
    if (!isKeyDownRef.current) return;

    isKeyDownRef.current = false;
    setIsKeyDown(false);
    radioAudioEngine.keyUp();

    const unitMs = SPEED_PRESETS[speedPreset].unitMs;
    const now = performance.now();
    const downAt = keyDownAtRef.current ?? now;
    keyDownAtRef.current = null;
    const durationMs = Math.max(0, now - downAt);
    const actualSymbol = classifyKeyDuration(durationMs, unitMs);

    const record = collectorRef.current.recordKeyUp(actualSymbol, now);
    if (!record || actualSymbol === null) {
      return;
    }

    const nextBuf = `${liveBufferRef.current}${actualSymbol}`;
    liveBufferRef.current = nextBuf;
    setLiveBuffer(nextBuf);

    // In assisted novice mode a learner can stop between elements of one letter.
    if (guided) {
      if (nextBuf === charToMorse(targetText[decodedRef.current.length] ?? '')) commitBufferChar();
      return;
    }
    // Schedule char commit and optional word space
    clearMorseTimers();
    charTimerRef.current = setTimeout(
      () => {
        commitBufferChar();
      },
      Math.round(CHAR_GAP_MULTIPLIER * unitMs),
    );

    const allowSpaces = !mission || mission.targetMessage.includes(' ');
    if (allowSpaces) {
      wordTimerRef.current = setTimeout(
        () => {
          if (decodedRef.current && targetText[decodedRef.current.length] === ' ') {
            const withSpace = `${decodedRef.current} `;
            decodedRef.current = withSpace;
            setDecodedText(withSpace);
          }
        },
        Math.round(WORD_GAP_MULTIPLIER * unitMs),
      );
    }
  }, [clearMorseTimers, commitBufferChar, mission, speedPreset, targetText, guided]);

  // Mission 2 Hand-Crank handler
  const handleHandCrank = useCallback(() => {
    if (!mission || mission.mode !== 'transmit_power' || sessionEndedRef.current) return;
    ensureMissionStarted();
    setCrankSpinKey((k) => k + 1);
    setThreatState((prev) => {
      if (!prev) return prev;
      const next = applyHandCrank(prev, mission);
      threatStateRef.current = next;
      radioAudioEngine.setBatteryLevel(next.battery);
      if (next.battery >= 15 && powerLockedRef.current) {
        powerLockedRef.current = false;
        setPowerLocked(false);
        setStatusBanner(null);
      }
      return next;
    });
  }, [ensureMissionStarted, mission]);

  // Mission 3 Tuning handler
  const handleChangeTuning = useCallback(
    (freqMhz: number, bandwidthHz: number) => {
      if (!mission || mission.mode !== 'transmit_jamming') return;
      ensureMissionStarted();
      setStatusBanner(null);
      setThreatState((prev) => {
        if (!prev) return prev;
        const next = setTuning(prev, mission, freqMhz, bandwidthHz);
        threatStateRef.current = next;
        radioAudioEngine.setJammingIntensity(computeJammingIntensity(next));
        radioAudioEngine.setFilterBandwidthHz(next.filterBandwidthHz);
        return next;
      });
    },
    [ensureMissionStarted, mission],
  );

  const handleBackspace = useCallback(() => {
    setStatusBanner(null);
    clearMorseTimers();
    if (liveBufferRef.current) {
      const next = liveBufferRef.current.slice(0, -1);
      liveBufferRef.current = next;
      setLiveBuffer(next);
      return;
    }
    const next = decodedRef.current.slice(0, -1);
    decodedRef.current = next;
    setDecodedText(next);
  }, [clearMorseTimers]);

  useEffect(() => {
    if (!suspended) return;
    radioAudioEngine.stopPlayback();
    radioAudioEngine.keyUp();
    isKeyDownRef.current = false;
    setIsKeyDown(false);
    clearMorseTimers();
    collectorRef.current.pause();
    return () => collectorRef.current.resume();
  }, [suspended, clearMorseTimers]);

  useEffect(() => {
    const hide = () => {
      if (
        document.hidden &&
        poweredOn &&
        !resultOpen &&
        threatStateRef.current?.status === 'running'
      )
        setPaused(true);
    };
    document.addEventListener('visibilitychange', hide);
    return () => document.removeEventListener('visibilitychange', hide);
  }, [poweredOn, resultOpen]);

  // Restore the pending character timer after pausing or deleting a symbol.
  useEffect(() => {
    if (suspended || !liveBuffer || isKeyDown || guided || charTimerRef.current) return;
    charTimerRef.current = setTimeout(
      commitBufferChar,
      Math.round(CHAR_GAP_MULTIPLIER * SPEED_PRESETS[speedPreset].unitMs),
    );
  }, [suspended, liveBuffer, isKeyDown, guided, commitBufferChar, speedPreset]);

  // Global Spacebar & R hotkeys (ignored when typing in input/textarea)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return (
        (el instanceof HTMLInputElement && el.type !== 'range') ||
        tag === 'textarea' ||
        tag === 'select' ||
        el.isContentEditable
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || resultOpen || suspended || e.metaKey || e.ctrlKey || e.altKey)
        return;
      if (e.code === 'Backspace') {
        e.preventDefault();
        if (!sessionEndedRef.current && !isKeyDownRef.current) handleBackspace();
        return;
      }

      if (e.code === 'Space') {
        if (receiveOnly) return;
        e.preventDefault();
        if (!e.repeat) {
          handleKeyDown();
        }
      } else if (e.key === 'r' || e.key === 'R') {
        if (mission?.mode === 'transmit_power' && !e.repeat) {
          e.preventDefault();
          handleHandCrank();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        if (isKeyDownRef.current) {
          e.preventDefault();
          handleKeyUp();
        }
      }
    };

    window.addEventListener('blur', handleKeyUp);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('blur', handleKeyUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    handleHandCrank,
    handleKeyDown,
    handleKeyUp,
    mission?.mode,
    suspended,
    handleBackspace,
    poweredOn,
    receiveOnly,
    resultOpen,
  ]);

  // Incoming Morse playback (Mission 1 & Free Practice preview)
  const playSequence = useCallback(
    async (text: string, countReplay: boolean) => {
      if (!text.trim()) return;
      if (!poweredOn) {
        await onPowerOn(false);
      }
      setReceived([]);
      if (countReplay) {
        ensureMissionStarted();
        setPlayCount((c) => c + 1);
      }
      setIsPlayingIncoming(true);
      const unitMs = SPEED_PRESETS[speedPreset].unitMs;
      const handle = radioAudioEngine.playMorseSequence(text, unitMs, (info) => {
        if (countReplay && info.active && info.symbol !== 'gap') {
          setReceived((prev) => {
            const next = [...prev];
            next[info.charIndex] = (next[info.charIndex] ?? '') + info.symbol;
            return next;
          });
        }
        setRxPulseActive(info.active);
        setRxPulseSymbol(info.symbol);
      });
      await handle.promise;
      setIsPlayingIncoming(false);
      setRxPulseActive(false);
      setRxPulseSymbol('gap');
    },
    [ensureMissionStarted, onPowerOn, poweredOn, speedPreset],
  );

  const handleStopIncoming = useCallback(() => {
    radioAudioEngine.stopPlayback();
    setIsPlayingIncoming(false);
    setRxPulseActive(false);
  }, []);

  const handleRxInputChange = useCallback(
    (val: string) => {
      ensureMissionStarted();
      setDecodedText(val);
      decodedRef.current = val;
    },
    [ensureMissionStarted],
  );

  const handleClear = useCallback(() => {
    setStatusBanner(null);
    clearMorseTimers();
    liveBufferRef.current = '';
    setLiveBuffer('');
    decodedRef.current = '';
    setDecodedText('');
  }, [clearMorseTimers]);

  const unlockedMissionDocs = useMemo(() => {
    if (!mission) return [];
    return allDocs.filter((d) => mission.relatedDocIds.includes(d.doc_id));
  }, [allDocs, mission]);

  const keyDisabled =
    mission?.mode === 'transmit_power' && ((threatState?.battery ?? 100) <= 0 || powerLocked);

  return (
    <div className="desk wrap">
      {/* Power Switch Ceremonial Overlay */}
      {!poweredOn && (
        <PowerSwitchOverlay mission={mission} onBack={onBackHome} onPowerOn={onPowerOn} />
      )}

      <div className="route-switch">
        <select
          aria-label="切换任务"
          value={activeMissionId ?? ''}
          onChange={(e) => onSelectMission(e.target.value || null)}
        >
          {missions.map((m) => (
            <option key={m.id} value={m.id}>
              0{m.order}　{m.title}
            </option>
          ))}
          <option value="">自由发报</option>
        </select>
        <div>
          {missions.map((m) => (
            <button
              key={m.id}
              aria-pressed={activeMissionId === m.id}
              onClick={() => onSelectMission(m.id)}
            >
              <span>0{m.order}</span>
              {m.title}
            </button>
          ))}
          <button aria-pressed={!mission} onClick={() => onSelectMission(null)}>
            自由发报
          </button>
        </div>
        <button
          className="link-btn"
          disabled={sessionEndedRef.current}
          onClick={() => setPaused(true)}
        >
          <Pause size={15} />
          暂停
        </button>
      </div>
      {paused && (
        <dialog
          className="brief"
          aria-label="已暂停"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setPaused(false)}
        >
          <div className="brief-body">
            <h2>电台已暂停</h2>
            <p>已保留当前电文。{receiveOnly ? '继续后可重新播放来报。' : ''}</p>
            <div className="cta">
              <button className="primary" autoFocus onClick={() => setPaused(false)}>
                <Play size={15} />
                继续
              </button>
              <button onClick={onBackHome}>退出实训</button>
            </div>
          </div>
        </dialog>
      )}
      <RadioConsole
        key={activeMissionId ?? 'free'}
        received={received}
        onReview={() => setResultOpen(true)}
        mission={mission}
        difficulty={difficulty}
        poweredOn={poweredOn}
        threatState={threatState}
        targetText={targetText}
        decodedText={decodedText}
        liveBuffer={liveBuffer}
        statusBanner={statusBanner}
        speedPreset={speedPreset}
        onChangeSpeed={setSpeedPreset}
        pitchHz={pitchHz}
        onChangePitch={setPitchHz}
        volume={volume}
        onChangeVolume={setVolume}
        noiseLevel={noiseLevel}
        onChangeNoise={setNoiseLevel}
        isKeyDown={isKeyDown}
        keyDisabled={
          keyDisabled ||
          (mission?.mode === 'transmit_jamming' &&
            difficulty === 'immersive' &&
            !threatState?.signalLocked)
        }
        keyDisabledReason={
          keyDisabled ? '蓄电池电量耗尽！请手摇发电至 15% 以上恢复发报。' : undefined
        }
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        onBackspace={handleBackspace}
        onClear={handleClear}
        rxInput={decodedText}
        onChangeRxInput={handleRxInputChange}
        onPlayIncoming={() => void playSequence(targetText, true)}
        onStopIncoming={handleStopIncoming}
        isPlayingIncoming={isPlayingIncoming}
        rxPulseActive={rxPulseActive}
        rxPulseSymbol={rxPulseSymbol}
        replayCount={replayCount}
        hasPlayed={playCount > 0}
        onHandCrank={handleHandCrank}
        crankSpinKey={crankSpinKey}
        onChangeTuning={handleChangeTuning}
        freePracticeText={freePracticeText}
        onChangeFreePracticeText={(text) => {
          if (busy && !window.confirm('更换目标将清空本次练习，是否继续？')) return;
          onChangeFreePracticeText(text);
          resetSession();
        }}
        onPreviewFreeMorse={(text) => void playSequence(text, false)}
        onSubmit={() => evaluateSubmission()}
        onRestart={() => {
          if (!busy || window.confirm('重新开始将清空本次电文和计时，是否继续？')) resetSession();
        }}
        onOpenMissionHistory={() =>
          unlockedMissionDocs.length ? onOpenDoc(unlockedMissionDocs[0].doc_id) : onOpenHistorian
        }
        onRequestFreeCoach={() => void finalizeRun('free')}
        submitting={submitting}
      />

      {/* Post-Mission / Free Practice Battle Report Modal */}
      <MissionResultModal
        open={resultOpen}
        victory={resultVictory}
        failReason={resultFailReason}
        mission={mission}
        nextMission={nextMission}
        diagnosis={resultDiagnosis}
        telemetry={resultTelemetry}
        unlockedDocs={unlockedMissionDocs}
        onClose={() => setResultOpen(false)}
        onRetry={resetSession}
        onNextMission={() => {
          if (nextMission) {
            setResultOpen(false);
            onSelectMission(nextMission.id);
          }
        }}
        onLaunchDrill={(word) => {
          resetSession();
          onLaunchDrill(word);
        }}
        onOpenDoc={onOpenDoc}
        onAskHistorian={() => {
          setResultOpen(false);
          onOpenHistorian();
        }}
      />
    </div>
  );
}
