import {
  AlertTriangle,
  BatteryWarning,
  BookOpen,
  CheckCircle2,
  Clock,
  Crosshair,
  Radio,
  RotateCcw,
  Send,
  Signal,
  Sparkles,
} from 'lucide-react';
import type { MissionConfig, ThreatState } from '../types';

interface MissionHUDProps {
  mission: MissionConfig | null;
  threatState: ThreatState | null;
  progressCurrent: number;
  progressTotal: number;
  replayCount: number;
  isKeying: boolean;
  onSubmit: () => void;
  onRestart: () => void;
  onOpenMissionHistory: () => void;
  onRequestFreeCoach: () => void;
  submitting: boolean;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function MissionHUD({
  mission,
  threatState,
  progressCurrent,
  progressTotal,
  replayCount,
  isKeying,
  onSubmit,
  onRestart,
  onOpenMissionHistory,
  onRequestFreeCoach,
  submitting,
}: MissionHUDProps) {
  // Free Practice Mode HUD
  if (!mission) {
    return (
      <div className="chassis-panel rivet-corner rounded-xl p-4 space-y-4 h-full flex flex-col">
        <div className="border-b border-[#2e3d33] pb-3">
          <div className="inline-flex items-center gap-1.5 rounded border border-[#39ff88]/35 bg-[#0f2416] px-2 py-0.5 text-[10px] font-radio text-[#39ff88] mb-2">
            <Radio className="h-3 w-3" />
            FREE PRACTICE · 自由实训
          </div>
          <h2 className="font-history text-lg font-bold text-[#f2e8cf]">
            自由报务与明码练习台
          </h2>
          <p className="mt-1 text-xs text-[#9ba898] leading-relaxed">
            无倒计时与敌情压迫，自由练习英文呼号、自定义电文及标准中文四位数字电报明码拍发。
          </p>
        </div>

        <div className="recessed-well rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#9ba898]">当前完成度</span>
            <span className="font-radio text-[#f5b942]">
              {progressCurrent} / {progressTotal || '∞'}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#0a0f0c] overflow-hidden border border-[#243228]">
            <div
              className="h-full bg-gradient-to-r from-[#2c8c53] to-[#39ff88] transition-all duration-150"
              style={{
                width: `${progressTotal > 0 ? Math.min(100, (progressCurrent / progressTotal) * 100) : 0}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-[#839481]">
            小技巧：发报完成一批字符后，点击下方按钮可随时请 AI 教官诊断点划比与节奏。
          </p>
        </div>

        <div className="mt-auto space-y-2 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={onRequestFreeCoach}
            className="brass-button w-full rounded-lg py-2.5 px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Sparkles className="h-4 w-4" />
            {submitting ? '正在生成 AI 诊断…' : '请求 AI 教官诊断'}
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full rounded-lg border border-[#344639] bg-[#162019] hover:bg-[#1e2c23] py-2 px-3 text-xs text-[#c7d3c4] flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重置纸带与计时
          </button>
        </div>
      </div>
    );
  }

  const timeLow = (threatState?.timeRemainingSec ?? mission.mechanics.timeLimitSec) <= 20;
  const pct =
    progressTotal > 0 ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100)) : 0;
  const exposure = threatState?.exposure ?? 0;
  const battery = threatState?.battery ?? 100;
  const dangerExposure = exposure >= 75;

  return (
    <div className="chassis-panel rivet-corner rounded-xl p-4 space-y-3.5 h-full flex flex-col">
      {/* Mission Header */}
      <div className="border-b border-[#2e3d33] pb-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <span className="inline-flex items-center rounded border border-[#d99b26]/50 bg-[#271f11] px-2 py-0.5 font-radio text-[10px] tracking-wider text-[#f5b942]">
            MISSION 0{mission.order}
          </span>
          <span className="text-[11px] font-radio text-[#9ba898]">
            {mission.date}
          </span>
        </div>
        <h2 className="font-history text-lg font-bold text-[#f2e8cf]">{mission.title}</h2>
        <p className="text-[11px] text-[#d99b26]">{mission.location} · {mission.subtitle}</p>
        <p className="mt-2 text-xs text-[#b3bfb0] leading-relaxed">{mission.briefing}</p>
      </div>

      {/* Timer & Progress */}
      <div className="grid grid-cols-2 gap-2">
        <div
          className={`recessed-well rounded-lg p-2.5 text-center ${
            timeLow ? 'border-[#d64545]/70 shadow-[inset_0_0_14px_rgba(214,69,69,0.2)]' : ''
          }`}
        >
          <div className="flex items-center justify-center gap-1 text-[10px] text-[#8f9f8d] mb-0.5">
            <Clock className="h-3 w-3" />
            剩余时间
          </div>
          <div
            className={`font-radio text-xl font-bold tracking-wider ${
              timeLow ? 'text-[#ff6b6b] animate-pulse' : 'text-[#39ff88]'
            }`}
          >
            {formatTimer(threatState?.timeRemainingSec ?? mission.mechanics.timeLimitSec)}
          </div>
        </div>
        <div className="recessed-well rounded-lg p-2.5 text-center">
          <div className="flex items-center justify-center gap-1 text-[10px] text-[#8f9f8d] mb-0.5">
            <CheckCircle2 className="h-3 w-3" />
            电文进度
          </div>
          <div className="font-radio text-xl font-bold text-[#f5b942]">
            {progressCurrent}/{progressTotal}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="space-y-1">
        <div className="h-2 rounded-full bg-[#0a0f0c] overflow-hidden border border-[#243228]">
          <div
            className="h-full bg-gradient-to-r from-[#d99b26] to-[#39ff88] transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-[11px] text-[#98a896] leading-snug">{mission.displayHint}</p>
      </div>

      {/* Mission-Specific Tactical Gauge */}
      {mission.mode === 'receive_only' && (
        <div className="recessed-well rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#c5d1c2] font-medium flex items-center gap-1.5">
              <Radio className="h-3.5 w-3.5 text-[#39ff88]" />
              侦收状态
            </span>
            <span className="font-radio text-[#39ff88]">只收不发</span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#95a493]">
            <span>累计重听次数</span>
            <span className="font-radio text-[#f5b942]">{replayCount} 次</span>
          </div>
        </div>
      )}

      {mission.mode === 'transmit_power' && threatState && (
        <div
          className={`recessed-well rounded-lg p-3 space-y-2 ${
            battery < 30 ? 'border-[#d64545]/65' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#eae3d2]">
              <BatteryWarning
                className={`h-4 w-4 ${battery < 30 ? 'text-[#ff6b6b] animate-pulse' : 'text-[#f5b942]'}`}
              />
              蓄电池电量
            </span>
            <span
              className={`font-radio font-bold ${
                battery < 30 ? 'text-[#ff6b6b]' : 'text-[#39ff88]'
              }`}
            >
              {Math.round(battery)}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#090e0a] overflow-hidden border border-[#243228]">
            <div
              className={`h-full transition-all duration-100 ${
                battery < 30 ? 'bg-[#d64545]' : battery < 60 ? 'bg-[#d99b26]' : 'bg-[#39ff88]'
              }`}
              style={{ width: `${battery}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-[#93a392]">
            <span>手摇充电: {threatState.crankCount} 次</span>
            <span className={threatState.powerOutages > 0 ? 'text-[#ff7a7a]' : ''}>
              断电: {threatState.powerOutages} 次
            </span>
          </div>
        </div>
      )}

      {mission.mode === 'transmit_jamming' && threatState && (
        <div className="recessed-well rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#eae3d2]">
              <Signal
                className={`h-4 w-4 ${threatState.signalLocked ? 'text-[#39ff88]' : 'text-[#ff6b6b]'}`}
              />
              频段信噪比
            </span>
            <span
              className={`font-radio font-bold ${
                threatState.signalLocked ? 'text-[#39ff88]' : 'text-[#f5b942]'
              }`}
            >
              {Math.round(threatState.snr * 100)}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#090e0a] overflow-hidden border border-[#243228]">
            <div
              className={`h-full transition-all duration-100 ${
                threatState.signalLocked ? 'bg-[#39ff88]' : 'bg-[#d64545]'
              }`}
              style={{ width: `${Math.round(threatState.snr * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-radio text-[#95a594]">
              {threatState.currentFreqMhz.toFixed(3)} MHz
            </span>
            <span
              className={`font-medium ${
                threatState.signalLocked ? 'text-[#39ff88]' : 'text-[#ff7f7f]'
              }`}
            >
              {threatState.signalLocked ? '✓ 信道已锁定' : '⚠ 干扰淹没'}
            </span>
          </div>
        </div>
      )}

      {mission.mode === 'transmit_stealth' && threatState && (
        <div
          className={`recessed-well rounded-lg p-3 space-y-2 ${
            dangerExposure ? 'border-[#d64545] shadow-[inset_0_0_20px_rgba(214,69,69,0.28)]' : ''
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-[#eae3d2]">
              <Crosshair
                className={`h-4 w-4 ${dangerExposure ? 'text-[#ff5c5c] animate-pulse' : 'text-[#f5b942]'}`}
              />
              测向车暴露度
            </span>
            <span
              className={`font-radio font-bold ${
                dangerExposure ? 'text-[#ff5c5c]' : exposure >= 45 ? 'text-[#f5b942]' : 'text-[#39ff88]'
              }`}
            >
              {Math.round(exposure)}%
            </span>
          </div>

          {/* Animated Sweeping DF Radar SVG */}
          <div className="flex items-center gap-3">
            <div className="relative h-20 w-20 shrink-0 rounded-full border border-[#2f4b38] bg-[#07120a] overflow-hidden shadow-inner">
              <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
                <circle cx="50" cy="50" r="44" fill="none" stroke="rgba(57,255,136,0.2)" strokeWidth="1" />
                <circle cx="50" cy="50" r="28" fill="none" stroke="rgba(57,255,136,0.18)" strokeWidth="1" />
                <circle cx="50" cy="50" r="12" fill="none" stroke="rgba(57,255,136,0.18)" strokeWidth="1" />
                <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(57,255,136,0.15)" strokeWidth="1" />
                <line x1="6" y1="50" x2="94" y2="50" stroke="rgba(57,255,136,0.15)" strokeWidth="1" />
                {/* Sweeping Beam */}
                <g className={dangerExposure || isKeying ? 'animate-radar-sweep-fast' : 'animate-radar-sweep'}>
                  <path
                    d="M50 50 L50 6 A44 44 0 0 1 82 20 Z"
                    fill={dangerExposure ? 'rgba(214,69,69,0.42)' : 'rgba(57,255,136,0.28)'}
                  />
                  <line
                    x1="50"
                    y1="50"
                    x2="50"
                    y2="6"
                    stroke={dangerExposure ? '#ff5c5c' : '#39ff88'}
                    strokeWidth="2"
                  />
                </g>
                {/* Target blip closer when exposure higher */}
                <circle
                  cx={50 + Math.cos(0.9) * (38 - exposure * 0.28)}
                  cy={50 + Math.sin(0.9) * (38 - exposure * 0.28)}
                  r={dangerExposure ? 4.2 : 3}
                  fill={dangerExposure ? '#ff5c5c' : '#f5b942'}
                />
                <circle cx="50" cy="50" r="2.5" fill="#39ff88" />
              </svg>
            </div>
            <div className="flex-1 space-y-1.5">
              <div className="h-2.5 rounded-full bg-[#090e0a] overflow-hidden border border-[#243228]">
                <div
                  className={`h-full transition-all duration-100 ${
                    dangerExposure ? 'bg-[#d64545]' : exposure >= 45 ? 'bg-[#d99b26]' : 'bg-[#39ff88]'
                  }`}
                  style={{ width: `${exposure}%` }}
                />
              </div>
              <p className="text-[10px] leading-snug text-[#9ba898]">
                {dangerExposure ? (
                  <span className="text-[#ff7878] font-bold flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3 shrink-0" />
                    危险！立即停键静默冷却！
                  </span>
                ) : isKeying ? (
                  '发报中，测向车正在逼近定位…'
                ) : (
                  '静默隐蔽中，暴露度缓慢下降'
                )}
              </p>
              <p className="font-radio text-[10px] text-[#7e917f]">
                峰值暴露: {Math.round(threatState.maxExposure)}%
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Action Buttons */}
      <div className="mt-auto space-y-2 pt-2">
        <button
          type="button"
          disabled={submitting || progressCurrent === 0}
          onClick={onSubmit}
          className="brass-button w-full rounded-lg py-2.5 px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Send className="h-4 w-4" />
          {submitting ? '正在校验战报…' : '提交战报 / 完成校验'}
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onRestart}
            className="rounded-lg border border-[#344639] bg-[#162019] hover:bg-[#202e24] py-2 px-2 text-xs text-[#c7d3c4] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            重新开始
          </button>
          <button
            type="button"
            onClick={onOpenMissionHistory}
            className="rounded-lg border border-[#d99b26]/40 bg-[#231d12] hover:bg-[#312817] py-2 px-2 text-xs text-[#f5b942] flex items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <BookOpen className="h-3.5 w-3.5" />
            本关史料
          </button>
        </div>
      </div>
    </div>
  );
}
