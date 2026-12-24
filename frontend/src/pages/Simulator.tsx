import { ArrowLeft, Radio, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MissionResultModal } from '../components/MissionResultModal';
import { PowerSwitchOverlay } from '../components/PowerSwitchOverlay';
import { RadioConsole } from '../components/RadioConsole';
import { radioAudioEngine } from '../engines/audioEngine';
import {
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
  poweredOn: boolean;
  overlayOpen: boolean;
  onPowerOn: (muted: boolean) => Promise<void>;
  allDocs: HistoricalDoc[];
  onMissionVictory: (mission: MissionConfig) => void;
  onDiagnosisReady: (diagnosis: DiagnoseResponse, telemetry: TelemetryPayload) => void;
  onLaunchDrill: (word: string) => void;
  onOpenDoc: (docId: string) => void;
  onOpenHistorian: () => void;
  onBackHome: () => void;
}

function buildMissionInitialState(
  mission: MissionConfig,
  difficulty: Difficulty,
): ThreatState {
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
  poweredOn,
  overlayOpen,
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
    () =>
      activeMissionId
        ? missions.find((m) => m.id === activeMissionId) ?? null
        : null,
    [missions, activeMissionId],
  );

  const nextMission = useMemo(() => {
    if (!mission) return null;
    return missions.find((m) => m.order === mission.order + 1) ?? null;
  }, [mission, missions]);

  const targetText = mission ? mission.targetMessage : freePracticeText.trim();
  const receiveOnly = mission?.mode === 'receive_only';

  // Radio hardware parameters
  const [speedPreset, setSpeedPreset] = useState<SpeedPreset>('standard');
  const [pitchHz, setPitchHz] = useState<number>(mission?.radioParams.baseFreqHz ?? 680);
  const [volume, setVolume] = useState<number>(0.72);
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
  const autoSubmitScheduledRef = useRef(false);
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
    setPlayCount(0);
    setStatusBanner(null);
    setResultOpen(false);
    setResultDiagnosis(null);
    setResultTelemetry(null);
    setResultFailReason(undefined);
    setPowerLocked(false);
    powerLockedRef.current = false;
    sessionEndedRef.current = false;
    autoSubmitScheduledRef.current = false;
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
  }, [mission?.id, difficulty, resetSession]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      clearMorseTimers();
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
    radioAudioEngine.setVolume(volume);
  }, [volume]);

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
                snrSamplesRef.current.reduce((s, n) => s + n, 0) /
                snrSamplesRef.current.length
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

      const diagnosis = await diagnoseTelemetry(payload);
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
    if (!mission || sessionEndedRef.current) return;
    setThreatState((prev) => {
      if (!prev || prev.status !== 'idle') return prev;
      collectorRef.current.startSession();
      return { ...prev, status: 'running' };
    });
  }, [mission]);

  // 100ms Mission Threat Engine tick
  useEffect(() => {
    if (!mission) return;
    const id = window.setInterval(() => {
      const current = threatStateRef.current;
      if (!current || current.status !== 'running' || sessionEndedRef.current) return;

      const next = tickThreatState(
        current,
        mission,
        difficulty,
        0.1,
        isKeyDownRef.current,
      );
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
  }, [difficulty, finalizeRun, mission, showTempBanner]);

  // Commit Morse character from buffer
  const commitBufferChar = useCallback(() => {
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
    if (mission && !sessionEndedRef.current && !autoSubmitScheduledRef.current) {
      const comparison = compareMessages(mission.targetMessage, nextText);
      if (comparison.isExactMatch) {
        autoSubmitScheduledRef.current = true;
        window.setTimeout(() => {
          if (!sessionEndedRef.current) {
            setThreatState((prev) => (prev ? { ...prev, status: 'victory' } : prev));
            void finalizeRun('victory', decodedRef.current);
          }
        }, 280);
      }
    }
  }, [difficulty, finalizeRun, mission, showTempBanner]);

  // KeyDown handler
  const handleKeyDown = useCallback(() => {
    if (receiveOnly || sessionEndedRef.current || resultOpen) return;
    if (isKeyDownRef.current) return;

    if (mission?.mode === 'transmit_power') {
      const batt = threatStateRef.current?.battery ?? 100;
      if (batt <= 0 || powerLockedRef.current) {
        showTempBanner('⚡ 电量耗尽！请点击手摇发电机或按 R 键补电至 15% 以上。');
        return;
      }
    }

    ensureMissionStarted();
    clearMorseTimers();

    if (!poweredOn) {
      void onPowerOn(false);
    }

    isKeyDownRef.current = true;
    keyDownAtRef.current = performance.now();
    setIsKeyDown(true);
    radioAudioEngine.keyDown();
    collectorRef.current.recordKeyDown(keyDownAtRef.current);
  }, [
    clearMorseTimers,
    ensureMissionStarted,
    mission?.mode,
    onPowerOn,
    poweredOn,
    receiveOnly,
    resultOpen,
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

    // Schedule char commit and optional word space
    clearMorseTimers();
    charTimerRef.current = setTimeout(() => {
      commitBufferChar();
    }, Math.round(CHAR_GAP_MULTIPLIER * unitMs));

    const allowSpaces = !mission || mission.targetMessage.includes(' ');
    if (allowSpaces) {
      wordTimerRef.current = setTimeout(() => {
        if (decodedRef.current && !decodedRef.current.endsWith(' ')) {
          const withSpace = `${decodedRef.current} `;
          decodedRef.current = withSpace;
          setDecodedText(withSpace);
        }
      }, Math.round(WORD_GAP_MULTIPLIER * unitMs));
    }
  }, [clearMorseTimers, commitBufferChar, mission, speedPreset]);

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

  // Global Spacebar & R hotkeys (ignored when typing in input/textarea)
  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || resultOpen || overlayOpen || !poweredOn) return;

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

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    handleHandCrank,
    handleKeyDown,
    handleKeyUp,
    mission?.mode,
    overlayOpen,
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
      if (countReplay) {
        ensureMissionStarted();
        setPlayCount((c) => c + 1);
      }
      setIsPlayingIncoming(true);
      const unitMs = SPEED_PRESETS[speedPreset].unitMs;
      const handle = radioAudioEngine.playMorseSequence(text, unitMs, (info) => {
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

  const handleBackspace = useCallback(() => {
    if (liveBufferRef.current) {
      const next = liveBufferRef.current.slice(0, -1);
      liveBufferRef.current = next;
      setLiveBuffer(next);
      return;
    }
    const next = decodedRef.current.slice(0, -1);
    decodedRef.current = next;
    setDecodedText(next);
  }, []);

  const handleClear = useCallback(() => {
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
    mission?.mode === 'transmit_power' &&
    ((threatState?.battery ?? 100) <= 0 || powerLocked);

  return (
    <div className="mx-auto max-w-[1440px] px-3 sm:px-5 py-4 sm:py-5 space-y-4">
      {/* Power Switch Ceremonial Overlay */}
      {!poweredOn && (
        <PowerSwitchOverlay
          onPowerOn={async (muted) => {
            if (muted) setVolume(0.05);
            await onPowerOn(muted);
          }}
        />
      )}

      {/* Mission Switcher Strip */}
      <div className="chassis-panel rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1 rounded-md border border-[#324437] bg-[#162019] hover:bg-[#223026] px-2.5 py-1.5 text-xs text-[#c5d1c2] cursor-pointer mr-1"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            返回时间轴
          </button>

          {missions.map((m) => {
            const active = activeMissionId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelectMission(m.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer transition-all ${
                  active
                    ? 'border-[#d99b26] bg-[#292112] text-[#f5b942] font-bold shadow-[0_0_10px_rgba(217,155,38,0.18)]'
                    : 'border-[#2d3e33] bg-[#141c16] text-[#9fb09d] hover:text-[#f2e8cf]'
                }`}
              >
                <Radio className="h-3 w-3" />
                <span>0{m.order} {m.title}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => onSelectMission(null)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs cursor-pointer transition-all ${
              activeMissionId === null
                ? 'border-[#39ff88]/60 bg-[#102619] text-[#39ff88] font-bold'
                : 'border-[#2d3e33] bg-[#141c16] text-[#9fb09d] hover:text-[#f2e8cf]'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            自由实训与明码
          </button>
        </div>
      </div>

      {/* Three-Column Vintage Radio Console */}
      <RadioConsole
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
        keyDisabled={keyDisabled}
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
          onChangeFreePracticeText(text);
          handleClear();
        }}
        onPreviewFreeMorse={(text) => void playSequence(text, false)}
        onSubmit={() => evaluateSubmission()}
        onRestart={resetSession}
        onOpenMissionHistory={onOpenHistorian}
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
          setResultOpen(false);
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
