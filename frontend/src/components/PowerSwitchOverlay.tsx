import { Power, Volume2, VolumeX } from 'lucide-react';
import { useState } from 'react';

interface PowerSwitchOverlayProps {
  onPowerOn: (muted: boolean) => Promise<void>;
}

export function PowerSwitchOverlay({ onPowerOn }: PowerSwitchOverlayProps) {
  const [flipping, setFlipping] = useState(false);

  const handleActivate = async (muted: boolean) => {
    if (flipping) return;
    setFlipping(true);
    try {
      await onPowerOn(muted);
    } finally {
      setFlipping(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090d0a]/80 backdrop-blur-sm p-4">
      <div className="chassis-panel-brass rivet-corner w-full max-w-md rounded-2xl p-6 sm:p-7 text-center relative overflow-hidden">
        {/* Top warning bar */}
        <div className="mx-auto mb-4 inline-flex items-center gap-2 rounded-full border border-[#d99b26]/40 bg-[#231d11] px-3 py-1 text-[11px] font-radio tracking-widest text-[#f5b942] uppercase">
          <span className="h-2 w-2 rounded-full bg-[#f5b942] animate-led-pulse" />
          POWER STANDBY · 主机待机
        </div>

        <h2 className="font-history text-2xl sm:text-3xl font-bold text-[#f2e8cf] tracking-wide mb-2">
          合闸通电 · POWER ON
        </h2>
        <p className="text-xs sm:text-sm text-[#a6b3a1] leading-relaxed mb-6">
          接通短波收发信机直流电源，激活 Web Audio 物理级等幅报（CW）音频合成器、
          大气底噪与 CRT 荧光绿示波器。
        </p>

        {/* Vintage Bakelite Toggle Housing */}
        <div className="recessed-well rounded-xl p-5 mb-5 flex flex-col items-center gap-4">
          <button
            type="button"
            disabled={flipping}
            onClick={() => void handleActivate(false)}
            className="group relative flex flex-col items-center justify-center h-28 w-28 rounded-full border-4 border-[#d99b26] bg-gradient-to-b from-[#2b2a25] via-[#1c1d19] to-[#111310] shadow-[0_10px_28px_rgba(0,0,0,0.7),inset_0_2px_6px_rgba(255,255,255,0.14)] hover:border-[#f5b942] hover:shadow-[0_10px_32px_rgba(245,185,66,0.28)] active:scale-95 transition-all cursor-pointer disabled:opacity-60"
            aria-label="合闸通电启动电台"
          >
            <Power
              className={`h-10 w-10 transition-colors ${
                flipping ? 'text-[#39ff88]' : 'text-[#f5b942] group-hover:text-[#39ff88]'
              }`}
            />
            <span className="mt-1 font-radio text-[10px] tracking-[0.2em] text-[#e2d4b4]">
              {flipping ? 'BOOTING' : 'POWER ON'}
            </span>
          </button>

          <button
            type="button"
            disabled={flipping}
            onClick={() => void handleActivate(false)}
            className="brass-button w-full max-w-[240px] rounded-lg py-2.5 px-4 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Volume2 className="h-4 w-4" />
            {flipping ? '正在预热电子管…' : '合闸通电（推荐开启声音）'}
          </button>
        </div>

        <button
          type="button"
          disabled={flipping}
          onClick={() => void handleActivate(true)}
          className="inline-flex items-center gap-1.5 text-xs text-[#95a392] hover:text-[#f2e8cf] underline decoration-dotted underline-offset-4 cursor-pointer transition-colors"
        >
          <VolumeX className="h-3.5 w-3.5" />
          静音体验（适合安静环境，可在左侧随时调高音量）
        </button>
      </div>
    </div>
  );
}
