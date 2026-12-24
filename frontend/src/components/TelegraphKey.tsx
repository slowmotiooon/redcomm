import {
  ChevronDown,
  ChevronUp,
  Delete,
  Headphones,
  HelpCircle,
  Lock,
  Play,
  Square,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  CHAR_TO_MORSE,
  DASH_THRESHOLD_MULTIPLIER,
  SPEED_PRESETS,
} from '../engines/morseCodec';
import type { Difficulty, SpeedPreset } from '../types';

interface TelegraphKeyProps {
  receiveOnly: boolean;
  difficulty: Difficulty;
  speedPreset: SpeedPreset;
  onChangeSpeed: (preset: SpeedPreset) => void;
  isKeyDown: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onKeyDown: () => void;
  onKeyUp: () => void;
  // Receive-only props
  rxInput: string;
  onChangeRxInput: (val: string) => void;
  onPlayIncoming: () => void;
  onStopIncoming: () => void;
  isPlayingIncoming: boolean;
  rxPulseActive: boolean;
  rxPulseSymbol?: '.' | '-' | 'gap';
  replayCount: number;
  hasPlayed: boolean;
}

const QUICK_KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
const MORSE_CHART_ENTRIES = Object.entries(CHAR_TO_MORSE).filter(([ch]) =>
  /^[A-Z0-9]$/.test(ch),
);

export function TelegraphKey({
  receiveOnly,
  difficulty,
  speedPreset,
  onChangeSpeed,
  isKeyDown,
  disabled = false,
  disabledReason,
  onKeyDown,
  onKeyUp,
  rxInput,
  onChangeRxInput,
  onPlayIncoming,
  onStopIncoming,
  isPlayingIncoming,
  rxPulseActive,
  rxPulseSymbol,
  replayCount,
  hasPlayed,
}: TelegraphKeyProps) {
  const [showChart, setShowChart] = useState(false);
  const [pressMs, setPressMs] = useState(0);

  const unitMs = SPEED_PRESETS[speedPreset].unitMs;
  const dashThresholdMs = unitMs * DASH_THRESHOLD_MULTIPLIER;

  // Live dot/dash press timer bar
  useEffect(() => {
    if (!isKeyDown) {
      setPressMs(0);
      return;
    }
    const start = performance.now();
    const id = window.setInterval(() => {
      setPressMs(Math.min(dashThresholdMs * 2, performance.now() - start));
    }, 20);
    return () => window.clearInterval(id);
  }, [isKeyDown, dashThresholdMs]);

  const barPct = Math.min(100, (pressMs / (dashThresholdMs * 1.8)) * 100);
  const thresholdPct = Math.min(100, (dashThresholdMs / (dashThresholdMs * 1.8)) * 100);
  const isDashZone = pressMs >= dashThresholdMs;

  return (
    <div className="chassis-panel rounded-xl p-3.5 sm:p-4 space-y-3.5">
      {/* Top Toolbar: Speed Preset + Morse Cheat Sheet Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-[#9ba898] mr-1">速率档位:</span>
          {(Object.keys(SPEED_PRESETS) as SpeedPreset[]).map((preset) => {
            const cfg = SPEED_PRESETS[preset];
            const active = speedPreset === preset;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => onChangeSpeed(preset)}
                className={`rounded-md border px-2 py-1 text-[11px] font-radio cursor-pointer transition-colors ${
                  active
                    ? 'border-[#d99b26] bg-[#2a2213] text-[#f5b942]'
                    : 'border-[#2e3d33] bg-[#121914] text-[#8d9d8b] hover:text-[#eae3d2]'
                }`}
              >
                {cfg.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowChart((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-md border border-[#324437] bg-[#141c17] hover:bg-[#1e2a22] px-2.5 py-1 text-[11px] text-[#c7d3c4] cursor-pointer transition-colors"
        >
          <HelpCircle className="h-3.5 w-3.5 text-[#d99b26]" />
          摩斯电码速查表
          {showChart ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {/* Collapsible International Morse Chart */}
      {showChart && (
        <div className="recessed-well rounded-lg p-3">
          <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 gap-1.5">
            {MORSE_CHART_ENTRIES.map(([ch, code]) => (
              <div
                key={ch}
                className="flex flex-col items-center rounded border border-[#28362c] bg-[#17211a] px-1.5 py-1"
              >
                <span className="font-radio text-xs font-bold text-[#f2e8cf]">{ch}</span>
                <span className="font-radio text-[10px] text-[#39ff88] tracking-wider">
                  {code.replace(/\./g, '·').replace(/-/g, '—')}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-[10px] text-[#8fa08e]">
            标准节奏：点(·) = 1T，划(—) = 3T（约 {unitMs}ms / {unitMs * 3}ms），字符间隔 ≥ 2.2T 自动提交译码。
          </p>
        </div>
      )}

      {/* Receive-Only Mode (Mission 1: Broken Transmitter) */}
      {receiveOnly ? (
        <div className="space-y-3">
          {/* Locked Key Warning Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#d64545]/50 bg-[#2a1414]/80 px-3 py-2">
            <div className="flex items-center gap-2">
              <Lock className="h-4 w-4 text-[#ff6b6b] shrink-0" />
              <div>
                <p className="text-xs font-bold text-[#ffb0b0]">发报机损毁 · 只收不发</p>
                <p className="text-[11px] text-[#d99d9d]">
                  请点击下方播放敌台来报，在杂音与衰落中听音抄收并录入电文
                </p>
              </div>
            </div>
            <span className="rounded bg-[#441d1d] px-2 py-0.5 font-radio text-[10px] text-[#ff9999]">
              已重听 {replayCount} 次
            </span>
          </div>

          {/* Incoming Signal Playback & Pulse Lamp */}
          <div className="recessed-well rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={isPlayingIncoming ? onStopIncoming : onPlayIncoming}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-bold cursor-pointer transition-all ${
                  isPlayingIncoming
                    ? 'border border-[#d64545] bg-[#3f1c1c] text-[#ff9b9b] hover:bg-[#4e2323]'
                    : 'brass-button'
                }`}
              >
                {isPlayingIncoming ? (
                  <>
                    <Square className="h-4 w-4 fill-current" />
                    停止播放
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4 fill-current" />
                    {hasPlayed ? '重听敌台来报' : '播放敌台来报'}
                  </>
                )}
              </button>

              {difficulty === 'immersive' && (
                <div className="flex items-center gap-2 rounded-md border border-[#2c3d31] bg-[#101813] px-3 py-1.5">
                  <span
                    className={`h-3.5 w-3.5 rounded-full transition-all duration-75 ${
                      rxPulseActive
                        ? 'bg-[#39ff88] shadow-[0_0_16px_#39ff88]'
                        : 'bg-[#1f3025]'
                    }`}
                  />
                  <span className="font-radio text-xs text-[#9fb8a5]">
                    {rxPulseActive
                      ? rxPulseSymbol === '-'
                        ? '长音 —'
                        : '短音 ·'
                      : '脉冲灯待机'}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 text-[11px] text-[#9ba898]">
              <Headphones className="h-3.5 w-3.5 text-[#d99b26]" />
              {difficulty === 'immersive' ? '已开启视觉脉冲辅助' : '专业模式：纯耳力抄收'}
            </div>
          </div>

          {/* Copy Input Box */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label htmlFor="rx-copy-input" className="sr-only">
                抄报译电输入框
              </label>
              <input
                id="rx-copy-input"
                type="text"
                value={rxInput}
                onChange={(e) => onChangeRxInput(e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, ''))}
                placeholder="在此键入听到的敌台呼号/电文（字母与数字）"
                className="flex-1 rounded-lg border border-[#3f5245] bg-[#0e1510] px-3.5 py-2.5 font-radio text-base font-bold tracking-[0.22em] text-[#39ff88] placeholder:text-[#4e6152] placeholder:text-xs placeholder:tracking-normal focus:border-[#d99b26] focus:outline-none"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="button"
                onClick={() => onChangeRxInput(rxInput.slice(0, -1))}
                disabled={rxInput.length === 0}
                className="rounded-lg border border-[#324437] bg-[#17211a] px-3 py-2.5 text-[#c7d3c4] hover:bg-[#223026] disabled:opacity-40 cursor-pointer transition-colors"
                aria-label="删除最后一个字符"
              >
                <Delete className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Military Copy Keypad */}
            <div className="grid grid-cols-9 sm:grid-cols-12 gap-1">
              {QUICK_KEYS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => onChangeRxInput(`${rxInput}${ch}`)}
                  className="rounded border border-[#2b3a30] bg-[#162019] hover:border-[#d99b26]/65 hover:bg-[#222f26] py-1.5 font-radio text-xs font-bold text-[#eae3d2] active:scale-95 cursor-pointer transition-all"
                >
                  {ch}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* Transmit Mode: Physical Brass & Bakelite Straight Key */
        <div className="recessed-well rounded-xl p-4 sm:p-5 flex flex-col items-center gap-4">
          {/* TX Lamp & Press Duration Meter */}
          <div className="w-full flex items-center justify-between gap-3 text-[11px] font-radio">
            <div className="flex items-center gap-2">
              <span
                className={`h-3 w-3 rounded-full border border-black/50 transition-all ${
                  isKeyDown
                    ? 'bg-[#f5b942] shadow-[0_0_14px_#f5b942]'
                    : disabled
                      ? 'bg-[#5c2323]'
                      : 'bg-[#2a382e]'
                }`}
              />
              <span className={isKeyDown ? 'text-[#f5b942] font-bold' : 'text-[#92a391]'}>
                {isKeyDown ? (isDashZone ? '正在拍发: 划 (—)' : '正在拍发: 点 (·)') : 'TX 电键待命'}
              </span>
            </div>
            <span className="text-[#8a9a89]">
              空格键 Space / 点击或触控按压 · 划阈值 ≥ {dashThresholdMs}ms
            </span>
          </div>

          {/* Live Press Timing Bar */}
          <div className="relative w-full h-2.5 rounded-full bg-[#0a0f0b] border border-[#29382d] overflow-hidden">
            <div
              className={`h-full transition-all duration-75 ${
                isDashZone ? 'bg-[#f5b942]' : 'bg-[#39ff88]'
              }`}
              style={{ width: `${barPct}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-[#f2e8cf]/80"
              style={{ left: `${thresholdPct}%` }}
              title="点/划判定阈值"
            />
          </div>

          {/* Physical Straight Key Cap */}
          <div className="py-2 flex flex-col items-center">
            <button
              type="button"
              disabled={disabled}
              onPointerDown={(e) => {
                e.preventDefault();
                if (!disabled) {
                  try {
                    e.currentTarget.setPointerCapture?.(e.pointerId);
                  } catch {
                    // Ignore environments without pointer capture support
                  }
                  onKeyDown();
                }
              }}
              onPointerUp={(e) => {
                e.preventDefault();
                try {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture?.(e.pointerId);
                  }
                } catch {
                  // Ignore release errors
                }
                onKeyUp();
              }}
              onPointerCancel={(e) => {
                try {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture?.(e.pointerId);
                  }
                } catch {
                  // Ignore release errors
                }
                if (isKeyDown) onKeyUp();
              }}
              onLostPointerCapture={() => {
                if (isKeyDown) onKeyUp();
              }}
              onContextMenu={(e) => e.preventDefault()}
              className={`telegraph-key-cap touch-none select-none h-24 w-48 sm:h-28 sm:w-64 rounded-full flex flex-col items-center justify-center cursor-pointer ${
                isKeyDown ? 'pressed' : ''
              }`}
              aria-label="摩尔斯电键（按住空格或鼠标拍发）"
            >
              <span className="font-radio text-sm sm:text-base font-bold tracking-[0.2em] text-[#f2e8cf]">
                {isKeyDown ? 'KEY DOWN' : '直键拍发'}
              </span>
              <span className="mt-1 text-[11px] font-radio text-[#d99b26]">
                短按 · 点 / 长按 — 划
              </span>
            </button>
          </div>

          {disabled && disabledReason && (
            <div className="w-full rounded-lg border border-[#d64545]/55 bg-[#2a1414]/85 px-3 py-2 text-center text-xs font-medium text-[#ff9b9b]">
              {disabledReason}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
