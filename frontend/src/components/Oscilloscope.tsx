import { useEffect, useRef } from 'react';
import { radioAudioEngine } from '../engines/audioEngine';
import type { Difficulty, MissionConfig, ThreatState } from '../types';

interface OscilloscopeProps {
  freqHz: number;
  snr: number;
  mode: 'TX' | 'RX' | 'IDLE';
  poweredOn: boolean;
  mission: MissionConfig | null;
  difficulty: Difficulty;
  threatState: ThreatState | null;
}

export function Oscilloscope({
  freqHz,
  snr,
  mode,
  poweredOn,
  mission,
  difficulty,
  threatState,
}: OscilloscopeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const propsRef = useRef({ freqHz, snr, mode, poweredOn, mission, difficulty, threatState });
  propsRef.current = { freqHz, snr, mode, poweredOn, mission, difficulty, threatState };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const samples = new Uint8Array(512);
    let rafId = 0;

    const render = () => {
      const { width, height } = canvas;
      const { poweredOn: isOn, mode: activeMode, snr: liveSnr } = propsRef.current;

      // Clear background
      ctx.fillStyle = '#302922';
      ctx.fillRect(0, 0, width, height);

      // Graticule grid
      ctx.strokeStyle = 'rgba(241, 191, 120, 0.12)';
      ctx.lineWidth = 1;
      const cols = 10;
      const rows = 6;
      for (let i = 1; i < cols; i += 1) {
        const x = (width / cols) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let j = 1; j < rows; j += 1) {
        const y = (height / rows) * j;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Center axis crosshair
      ctx.strokeStyle = 'rgba(241, 191, 120, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.moveTo(width / 2, 0);
      ctx.lineTo(width / 2, height);
      ctx.stroke();

      // Waveform
      if (isOn) {
        radioAudioEngine.getWaveformData(samples);
      } else {
        samples.fill(128);
      }

      ctx.save();
      const isAlert =
        liveSnr < 0.45 &&
        activeMode !== 'IDLE' &&
        propsRef.current.mission?.mode === 'transmit_jamming';
      ctx.strokeStyle = !isOn ? 'rgba(241, 191, 120, 0.25)' : isAlert ? '#ffae71' : '#ffcf83';
      ctx.lineWidth = isOn ? 2.2 : 1.4;
      ctx.shadowColor = isAlert ? '#ffae71' : '#ffcf83';
      ctx.shadowBlur = isOn ? 10 : 0;

      ctx.beginPath();
      const sliceWidth = width / samples.length;
      const midY = height / 2;
      const ampScale = height * 0.42;

      for (let i = 0; i < samples.length; i += 1) {
        const v = (samples[i] - 128) / 128;
        const x = i * sliceWidth;
        const y = midY + v * ampScale * 1.45;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const isJammingMission = mission?.mode === 'transmit_jamming' && threatState !== null;
  const freqMin = mission?.mechanics.freqMinMhz ?? 7.0;
  const freqMax = mission?.mechanics.freqMaxMhz ?? 7.3;
  const pct = (freq: number) =>
    `${Math.max(2, Math.min(98, ((freq - freqMin) / (freqMax - freqMin)) * 100))}%`;

  const modeBadge =
    mode === 'TX'
      ? { label: '发报', cls: 'border-[#d99b26]/70 bg-[#2d200d] text-[#ffae71]' }
      : mode === 'RX'
        ? { label: '收报', cls: 'border-[#ffcf83]/70 bg-[#302922] text-[#ffcf83]' }
        : { label: '守听', cls: 'border-[#302922] bg-[#302922] text-[#f4e6d0]' };

  return (
    <div className={isJammingMission ? 'crt-screen spectrum' : 'crt-screen'}>
      {/* CRT Canvas */}
      <canvas
        ref={canvasRef}
        width={680}
        height={180}
        className="block w-full h-[92px]"
        aria-label="短波示波器实时波形"
      />

      {/* Scanlines Overlay */}
      <div className="crt-scanlines absolute inset-0" />

      {/* Top Live Readout Bar */}
      <div className="pointer-events-none absolute top-2 left-3 right-12 flex items-center justify-between gap-2 text-[11px] font-radio">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="rounded border border-[#ffcf83]/25 bg-[#302922]/80 px-2 py-0.5 text-[#ffcf83]">
            CW {Math.round(freqHz)} Hz
          </span>
          <span
            className={`rounded border px-2 py-0.5 ${
              snr >= 0.68
                ? 'border-[#ffcf83]/30 bg-[#302922]/80 text-[#ffcf83]'
                : snr >= 0.45
                  ? 'border-[#ffae71]/35 bg-[#1b1608]/80 text-[#ffae71]'
                  : 'border-[#d64545]/45 bg-[#220d0d]/85 text-[#ff7373]'
            }`}
          >
            <span aria-hidden="true" className="signal-meter">
              {[0.1, 0.3, 0.5, 0.7, 0.9].map((v, i) => (
                <i key={v} style={{ height: 3 + i * 2, opacity: snr >= v ? 1 : 0.25 }} />
              ))}
            </span>
            SNR {Math.round(snr * 100)}%
          </span>
        </div>
        <span
          className={`rounded border px-2 py-0.5 font-semibold tracking-wider ${modeBadge.cls}`}
        >
          {modeBadge.label}
        </span>
      </div>

      {/* Mission 3 Spectrum Overlay Bar */}
      {isJammingMission && threatState && (
        <div className="pointer-events-none absolute bottom-2 left-3 right-3 rounded-lg border border-[#ffcf83]/25 bg-[#302922]/85 px-2.5 py-1.5">
          <div className="flex items-center justify-between text-[10px] font-radio text-[#f4e6d0] mb-1">
            <span>{freqMin.toFixed(2)} MHz</span>
            <span className="text-[#ffae71]">
              当前 {threatState.currentFreqMhz.toFixed(3)} MHz
              {threatState.signalLocked ? ' · 信道已锁定' : ' · 存在阻塞干扰'}
            </span>
            <span>{freqMax.toFixed(2)} MHz</span>
          </div>
          <div className="relative h-3 rounded bg-[#302922] overflow-hidden border border-[#302922]">
            {/* Enemy Jamming Spike */}
            <div
              className="absolute top-0 bottom-0 -translate-x-1/2 w-12 bg-gradient-to-r from-transparent via-[#d64545]/80 to-transparent"
              style={{ left: pct(threatState.jammingFreqMhz) }}
              title="敌台干扰峰"
            />
            <div
              className="absolute top-0 bottom-0 -translate-x-1/2 w-0.5 bg-[#ff5c5c]"
              style={{ left: pct(threatState.jammingFreqMhz) }}
            />

            {/* Clear Target Window (hint visible in immersive mode only) */}
            {difficulty === 'immersive' && (
              <div
                className="absolute top-0 bottom-0 -translate-x-1/2 w-10 rounded-sm bg-[#ffcf83]/25 border border-[#ffcf83]/65"
                style={{ left: pct(threatState.clearFreqMhz) }}
              />
            )}

            {/* Player Tuned Frequency Needle */}
            <div
              className="absolute -top-0.5 -bottom-0.5 -translate-x-1/2 w-1 rounded-full bg-[#ffae71] shadow-[0_0_8px_#ffae71] transition-all duration-75"
              style={{ left: pct(threatState.currentFreqMhz) }}
            />
          </div>
          <div className="mt-1 flex items-center justify-between text-[9px] font-radio text-[#f4e6d0]">
            <span className="text-[#ff6b6b]">
              ▲ 敌台干扰 {threatState.jammingFreqMhz.toFixed(2)} MHz
            </span>
            {difficulty === 'immersive' ? (
              <span className="text-[#ffcf83]">
                ▓ 清晰窗口 {threatState.clearFreqMhz.toFixed(2)} MHz
              </span>
            ) : (
              <span className="text-[#f4e6d0]">专业模式：请听音辨析净空频点</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
