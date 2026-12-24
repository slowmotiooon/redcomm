import {
  BatteryCharging,
  BookOpenText,
  Gauge,
  Play,
  Radio,
  Sliders,
  Volume2,
  Zap,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  encodeChineseToTelegraph,
  PRESET_CHINESE_PHRASES,
} from '../data/codebook';
import {
  MAX_FILTER_BANDWIDTH_HZ,
  MIN_FILTER_BANDWIDTH_HZ,
} from '../engines/threatEngine';
import type {
  Difficulty,
  MissionConfig,
  SpeedPreset,
  ThreatState,
} from '../types';
import { MissionHUD } from './MissionHUD';
import { Oscilloscope } from './Oscilloscope';
import { PaperTape } from './PaperTape';
import { TelegraphKey } from './TelegraphKey';

interface RadioConsoleProps {
  mission: MissionConfig | null;
  difficulty: Difficulty;
  poweredOn: boolean;
  threatState: ThreatState | null;
  targetText: string;
  decodedText: string;
  liveBuffer: string;
  statusBanner: string | null;
  speedPreset: SpeedPreset;
  onChangeSpeed: (preset: SpeedPreset) => void;
  pitchHz: number;
  onChangePitch: (val: number) => void;
  volume: number;
  onChangeVolume: (val: number) => void;
  noiseLevel: number;
  onChangeNoise: (val: number) => void;
  isKeyDown: boolean;
  keyDisabled: boolean;
  keyDisabledReason?: string;
  onKeyDown: () => void;
  onKeyUp: () => void;
  onBackspace: () => void;
  onClear: () => void;
  // Receive-only
  rxInput: string;
  onChangeRxInput: (val: string) => void;
  onPlayIncoming: () => void;
  onStopIncoming: () => void;
  isPlayingIncoming: boolean;
  rxPulseActive: boolean;
  rxPulseSymbol?: '.' | '-' | 'gap';
  replayCount: number;
  hasPlayed: boolean;
  // Mission 2 & 3
  onHandCrank: () => void;
  crankSpinKey: number;
  onChangeTuning: (freqMhz: number, bandwidthHz: number) => void;
  // Free practice
  freePracticeText: string;
  onChangeFreePracticeText: (text: string) => void;
  onPreviewFreeMorse: (text: string) => void;
  // HUD actions
  onSubmit: () => void;
  onRestart: () => void;
  onOpenMissionHistory: () => void;
  onRequestFreeCoach: () => void;
  submitting: boolean;
}

export function RadioConsole(props: RadioConsoleProps) {
  const { mission, threatState, difficulty } = props;
  const [freeTab, setFreeTab] = useState<'ascii' | 'chinese'>('ascii');
  const [chineseInput, setChineseInput] = useState('红军胜利');

  const encodedChinese = useMemo(
    () => encodeChineseToTelegraph(chineseInput.trim()),
    [chineseInput],
  );
  const encodedDigitsTarget = useMemo(
    () =>
      encodedChinese
        .filter((item) => item.code !== null)
        .map((item) => item.code)
        .join(' '),
    [encodedChinese],
  );

  const snr = threatState?.snr ?? 0.92;
  const needleAngleDeg = -52 + Math.max(0, Math.min(1, snr)) * 104;
  const oscilloscopeMode: 'TX' | 'RX' | 'IDLE' = props.isKeyDown
    ? 'TX'
    : props.isPlayingIncoming
      ? 'RX'
      : 'IDLE';

  const progressCurrent = props.decodedText.replace(/\s+/g, '').length;
  const progressTotal = props.targetText.replace(/\s+/g, '').length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
      {/* Left Column: Analog Controls & Special Hardware */}
      <aside className="lg:col-span-3 space-y-4 flex flex-col">
        {/* Analog S-Meter Panel */}
        <div className="chassis-panel rivet-corner rounded-xl p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[#d5dfd2]">
              <Gauge className="h-3.5 w-3.5 text-[#d99b26]" />
              S-METER 信号表
            </span>
            <span className="font-radio text-[11px] text-[#39ff88]">
              {snr >= 0.8 ? 'S9+' : snr >= 0.65 ? 'S7' : snr >= 0.45 ? 'S4' : 'S2'}
            </span>
          </div>

          <div className="recessed-well rounded-lg px-2 pt-3 pb-1 flex flex-col items-center">
            <svg viewBox="0 0 220 118" className="w-full max-w-[230px]" aria-label="模拟指针信号强度表">
              {/* Warm amber backlit dial */}
              <defs>
                <radialGradient id="smeterGlow" cx="50%" cy="95%" r="85%">
                  <stop offset="0%" stopColor="rgba(245,185,66,0.28)" />
                  <stop offset="100%" stopColor="rgba(18,26,20,0.9)" />
                </radialGradient>
              </defs>
              <path
                d="M18 104 A92 92 0 0 1 202 104 Z"
                fill="url(#smeterGlow)"
                stroke="#3f5245"
                strokeWidth="1.5"
              />
              {/* Arc scale */}
              <path
                d="M36 96 A76 76 0 0 1 146 33"
                fill="none"
                stroke="#39ff88"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.7"
              />
              <path
                d="M150 36 A76 76 0 0 1 184 96"
                fill="none"
                stroke="#d64545"
                strokeWidth="4"
                strokeLinecap="round"
                opacity="0.85"
              />
              {/* Scale labels */}
              <text x="36" y="88" fill="#a8b6a4" fontSize="9" fontFamily="monospace">S1</text>
              <text x="64" y="54" fill="#a8b6a4" fontSize="9" fontFamily="monospace">S5</text>
              <text x="104" y="39" fill="#f5b942" fontSize="9" fontFamily="monospace">S9</text>
              <text x="148" y="54" fill="#ff7d7d" fontSize="9" fontFamily="monospace">+20</text>
              <text x="166" y="88" fill="#ff7d7d" fontSize="9" fontFamily="monospace">+40</text>

              {/* Animated Brass Needle */}
              <g
                style={{
                  transform: `rotate(${needleAngleDeg}deg)`,
                  transformOrigin: '110px 104px',
                  transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                <line
                  x1="110"
                  y1="104"
                  x2="110"
                  y2="24"
                  stroke="#f5b942"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              </g>
              <circle cx="110" cy="104" r="8" fill="#2c2415" stroke="#d99b26" strokeWidth="2" />
            </svg>
            <div className="w-full flex items-center justify-between px-2 pb-1 text-[10px] font-radio text-[#92a391]">
              <span>SNR</span>
              <span className="text-[#f5b942]">{Math.round(snr * 100)}%</span>
            </div>
          </div>
        </div>

        {/* Audio Tuning Controls */}
        <div className="chassis-panel rounded-xl p-4 space-y-3.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#d5dfd2] border-b border-[#2e3d33] pb-2">
            <Sliders className="h-3.5 w-3.5 text-[#d99b26]" />
            收发信机面板旋钮
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#9ba898]">CW 音调 (Pitch)</span>
              <span className="font-radio text-[#f5b942]">{Math.round(props.pitchHz)} Hz</span>
            </div>
            <input
              type="range"
              min={500}
              max={900}
              step={10}
              value={props.pitchHz}
              onChange={(e) => props.onChangePitch(Number(e.target.value))}
              className="radio-slider"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#9ba898] flex items-center gap-1">
                <Volume2 className="h-3 w-3" />
                主音量
              </span>
              <span className="font-radio text-[#39ff88]">{Math.round(props.volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={props.volume}
              onChange={(e) => props.onChangeVolume(Number(e.target.value))}
              className="radio-slider"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#9ba898]">大气底噪 (Static)</span>
              <span className="font-radio text-[#c7d3c4]">
                {Math.round(props.noiseLevel * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={0.6}
              step={0.02}
              value={props.noiseLevel}
              onChange={(e) => props.onChangeNoise(Number(e.target.value))}
              className="radio-slider"
            />
          </div>
        </div>

        {/* Mission 2 Special: Hand-Crank Generator */}
        {mission?.mode === 'transmit_power' && threatState && (
          <div className="chassis-panel-brass rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5b942]">
                <BatteryCharging className="h-4 w-4" />
                手摇发电机
              </span>
              <span
                className={`rounded px-1.5 py-0.5 font-radio text-[11px] font-bold ${
                  threatState.battery < 30
                    ? 'bg-[#3c1919] text-[#ff6b6b] animate-pulse'
                    : 'bg-[#122b1b] text-[#39ff88]'
                }`}
              >
                {Math.round(threatState.battery)}%
              </span>
            </div>

            <div className="recessed-well rounded-lg p-3 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={props.onHandCrank}
                className="group relative h-24 w-24 rounded-full border-2 border-[#d99b26] bg-gradient-to-br from-[#2b2a24] to-[#131714] hover:border-[#f5b942] active:scale-95 flex items-center justify-center shadow-[0_6px_18px_rgba(0,0,0,0.6)] cursor-pointer transition-all"
                aria-label="手摇发电（快捷键 R）"
              >
                <svg
                  key={props.crankSpinKey}
                  viewBox="0 0 80 80"
                  className={`h-16 w-16 ${props.crankSpinKey > 0 ? 'animate-crank-once' : ''}`}
                  aria-hidden="true"
                >
                  <circle cx="40" cy="40" r="24" fill="none" stroke="#3f5245" strokeWidth="4" />
                  <circle cx="40" cy="40" r="8" fill="#d99b26" />
                  <line x1="40" y1="40" x2="62" y2="20" stroke="#f5b942" strokeWidth="5" strokeLinecap="round" />
                  <circle cx="63" cy="19" r="7" fill="#b84a32" stroke="#f5b942" strokeWidth="1.5" />
                </svg>
              </button>

              <button
                type="button"
                onClick={props.onHandCrank}
                className="brass-button w-full rounded-lg py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                手摇发电（按 R 键）
              </button>
              <p className="text-[10px] text-[#9ba898] text-center">
                每次摇动补充约 {mission.mechanics.crankChargePerTap ?? 18}% 电量；低于 30% 时侧音将明显压降！
              </p>
            </div>
          </div>
        )}

        {/* Mission 3 Special: Shortwave Tuning Dial & IF Filter */}
        {mission?.mode === 'transmit_jamming' && threatState && (
          <div className="chassis-panel-brass rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold text-[#f5b942]">
                <Radio className="h-4 w-4" />
                短波调谐与中频滤波
              </span>
              <span
                className={`h-2.5 w-2.5 rounded-full ${
                  threatState.signalLocked
                    ? 'bg-[#39ff88] shadow-[0_0_10px_#39ff88]'
                    : 'bg-[#d64545] animate-led-pulse'
                }`}
              />
            </div>

            <div className="recessed-well rounded-lg p-3 space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#c5d1c2]">调谐频率</span>
                  <span className="font-radio text-sm font-bold text-[#f5b942]">
                    {threatState.currentFreqMhz.toFixed(3)} MHz
                  </span>
                </div>
                <input
                  type="range"
                  min={mission.mechanics.freqMinMhz ?? 7.0}
                  max={mission.mechanics.freqMaxMhz ?? 7.3}
                  step={0.005}
                  value={threatState.currentFreqMhz}
                  onChange={(e) =>
                    props.onChangeTuning(Number(e.target.value), threatState.filterBandwidthHz)
                  }
                  className="radio-slider"
                />
                <div className="flex justify-between text-[9px] font-radio text-[#7d907e]">
                  <span>{(mission.mechanics.freqMinMhz ?? 7.0).toFixed(2)}</span>
                  <span className="text-[#ff7b7b]">
                    干扰 {threatState.jammingFreqMhz.toFixed(2)}
                  </span>
                  <span>{(mission.mechanics.freqMaxMhz ?? 7.3).toFixed(2)}</span>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[#c5d1c2]">IF 滤波带宽</span>
                  <span className="font-radio text-[#39ff88]">
                    {threatState.filterBandwidthHz} Hz
                  </span>
                </div>
                <input
                  type="range"
                  min={MIN_FILTER_BANDWIDTH_HZ}
                  max={MAX_FILTER_BANDWIDTH_HZ}
                  step={25}
                  value={threatState.filterBandwidthHz}
                  onChange={(e) =>
                    props.onChangeTuning(threatState.currentFreqMhz, Number(e.target.value))
                  }
                  className="radio-slider"
                />
                <p className="text-[10px] text-[#8d9e8b]">
                  收窄至 600–900 Hz 可有效剔除邻频敌台噪声。
                </p>
              </div>
            </div>
          </div>
        )}
      </aside>

      {/* Center Column: CRT Oscilloscope + Paper Tape + Telegraph Key + Free Practice Tools */}
      <section className="lg:col-span-6 space-y-4 flex flex-col">
        <Oscilloscope
          freqHz={props.pitchHz}
          snr={snr}
          mode={oscilloscopeMode}
          poweredOn={props.poweredOn}
          mission={mission}
          difficulty={difficulty}
          threatState={threatState}
        />

        <PaperTape
          targetText={props.targetText}
          decodedText={props.decodedText}
          liveBuffer={props.liveBuffer}
          difficulty={difficulty}
          receiveOnly={mission?.mode === 'receive_only'}
          onBackspace={props.onBackspace}
          onClear={props.onClear}
          statusBanner={props.statusBanner}
        />

        <TelegraphKey
          receiveOnly={mission?.mode === 'receive_only'}
          difficulty={difficulty}
          speedPreset={props.speedPreset}
          onChangeSpeed={props.onChangeSpeed}
          isKeyDown={props.isKeyDown}
          disabled={props.keyDisabled}
          disabledReason={props.keyDisabledReason}
          onKeyDown={props.onKeyDown}
          onKeyUp={props.onKeyUp}
          rxInput={props.rxInput}
          onChangeRxInput={props.onChangeRxInput}
          onPlayIncoming={props.onPlayIncoming}
          onStopIncoming={props.onStopIncoming}
          isPlayingIncoming={props.isPlayingIncoming}
          rxPulseActive={props.rxPulseActive}
          rxPulseSymbol={props.rxPulseSymbol}
          replayCount={props.replayCount}
          hasPlayed={props.hasPlayed}
        />

        {/* Free Practice & Chinese Four-Digit Telegraph Code Converter */}
        {!mission && (
          <div className="chassis-panel rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e3d33] pb-2">
              <div className="flex items-center gap-1 rounded-lg border border-[#2e3d33] bg-[#0f1511] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setFreeTab('ascii')}
                  className={`rounded-md px-3 py-1 cursor-pointer transition-colors ${
                    freeTab === 'ascii'
                      ? 'bg-[#28362c] text-[#f5b942] font-medium'
                      : 'text-[#8e9e8c] hover:text-[#eae3d2]'
                  }`}
                >
                  英文/呼号自由发报
                </button>
                <button
                  type="button"
                  onClick={() => setFreeTab('chinese')}
                  className={`flex items-center gap-1 rounded-md px-3 py-1 cursor-pointer transition-colors ${
                    freeTab === 'chinese'
                      ? 'bg-[#28362c] text-[#f5b942] font-medium'
                      : 'text-[#8e9e8c] hover:text-[#eae3d2]'
                  }`}
                >
                  <BookOpenText className="h-3.5 w-3.5" />
                  中文电报明码（四码本）
                </button>
              </div>
              <span className="text-[11px] text-[#8d9d8b]">可一键设为上方发报目标</span>
            </div>

            {freeTab === 'ascii' ? (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={props.freePracticeText}
                  onChange={(e) =>
                    props.onChangeFreePracticeText(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 24),
                    )
                  }
                  placeholder="输入目标呼号或单词，如 RED ARMY"
                  className="flex-1 min-w-[180px] rounded-lg border border-[#3a4b3e] bg-[#0e1510] px-3 py-2 font-radio text-sm tracking-widest text-[#eae3d2] focus:border-[#d99b26] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => props.onPreviewFreeMorse(props.freePracticeText)}
                  disabled={!props.freePracticeText.trim()}
                  className="rounded-lg border border-[#39ff88]/45 bg-[#112618] hover:bg-[#183622] px-3 py-2 text-xs text-[#39ff88] flex items-center gap-1.5 cursor-pointer disabled:opacity-40 transition-colors"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  试听摩尔斯
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_CHINESE_PHRASES.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => setChineseInput(phrase)}
                      className={`rounded-md border px-2 py-1 text-xs cursor-pointer transition-colors ${
                        chineseInput === phrase
                          ? 'border-[#d99b26] bg-[#2a2112] text-[#f5b942]'
                          : 'border-[#2e3d33] bg-[#131b15] text-[#b4c1b1] hover:border-[#3f5245]'
                      }`}
                    >
                      {phrase}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  value={chineseInput}
                  onChange={(e) => setChineseInput(e.target.value.slice(0, 12))}
                  placeholder="输入中文汉字（如：红军胜利）"
                  className="w-full rounded-lg border border-[#3a4b3e] bg-[#0e1510] px-3 py-2 text-sm text-[#f2e8cf] focus:border-[#d99b26] focus:outline-none"
                />

                <div className="flex flex-wrap gap-2">
                  {encodedChinese.map((item, i) => (
                    <div
                      key={`${i}-${item.char}`}
                      className={`rounded-lg border px-2.5 py-1.5 text-center min-w-[54px] ${
                        item.code
                          ? 'border-[#c9ba96]/45 bg-[#f2e8cf] text-[#1f241e]'
                          : 'border-[#d64545]/45 bg-[#2a1717] text-[#ffb2b2]'
                      }`}
                    >
                      <div className="font-history text-sm font-bold leading-none">{item.char}</div>
                      <div className="mt-1 font-radio text-[11px] font-bold tracking-wider">
                        {item.code ?? '未录'}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!encodedDigitsTarget}
                    onClick={() => props.onChangeFreePracticeText(encodedDigitsTarget)}
                    className="brass-button rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-45"
                  >
                    设为发报目标 ({encodedDigitsTarget || '空'})
                  </button>
                  <button
                    type="button"
                    disabled={!encodedDigitsTarget}
                    onClick={() => props.onPreviewFreeMorse(encodedDigitsTarget)}
                    className="rounded-lg border border-[#39ff88]/45 bg-[#112618] hover:bg-[#183622] px-3 py-2 text-xs text-[#39ff88] flex items-center gap-1.5 cursor-pointer disabled:opacity-45 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    播放明码电波
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Right Column: Mission HUD */}
      <aside className="lg:col-span-3">
        <MissionHUD
          mission={mission}
          threatState={threatState}
          progressCurrent={progressCurrent}
          progressTotal={progressTotal}
          replayCount={props.replayCount}
          isKeying={props.isKeyDown}
          onSubmit={props.onSubmit}
          onRestart={props.onRestart}
          onOpenMissionHistory={props.onOpenMissionHistory}
          onRequestFreeCoach={props.onRequestFreeCoach}
          submitting={props.submitting}
        />
      </aside>
    </div>
  );
}
