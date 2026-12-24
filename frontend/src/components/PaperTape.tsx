import { Delete, Trash2 } from 'lucide-react';
import { charToMorse, compareMessages } from '../engines/morseCodec';
import type { Difficulty } from '../types';

interface PaperTapeProps {
  targetText: string;
  decodedText: string;
  liveBuffer: string;
  difficulty: Difficulty;
  receiveOnly: boolean;
  onBackspace?: () => void;
  onClear?: () => void;
  statusBanner?: string | null;
}

export function PaperTape({
  targetText,
  decodedText,
  liveBuffer,
  difficulty,
  receiveOnly,
  onBackspace,
  onClear,
  statusBanner,
}: PaperTapeProps) {
  const comparison = compareMessages(targetText, decodedText);
  const targetChars = Array.from(comparison.normalizedTarget);
  const decodedChars = Array.from(comparison.normalizedDecoded);
  const showMorseHint = !receiveOnly && difficulty === 'immersive';

  return (
    <div className="paper-tape rounded-xl overflow-hidden select-none">
      {/* Top Perforated Sprocket Row */}
      <div className="tape-sprocket-row h-3 bg-[#e5d9bc]/80 border-b border-[#c9ba96]/60" />

      <div className="p-3.5 sm:p-4 space-y-3">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#9a8a68]/60 pb-2">
          <div className="flex items-center gap-2">
            <span className="inline-block rounded bg-[#272c24] px-2 py-0.5 font-radio text-[10px] tracking-widest text-[#f2e8cf] uppercase">
              {receiveOnly ? 'RX 抄报纸带' : 'TX 发报纸带'}
            </span>
            <span className="text-[11px] font-medium text-[#4a4335]">
              {receiveOnly
                ? '听音抄收 · 目标电文已遮蔽'
                : `目标进度 ${decodedChars.length}/${targetChars.length}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            {onBackspace && (
              <button
                type="button"
                onClick={onBackspace}
                disabled={decodedText.length === 0}
                className="inline-flex items-center gap-1 rounded border border-[#9a8a68] bg-[#e7dbc0] hover:bg-[#ddd0b0] px-2 py-0.5 text-[11px] font-medium text-[#2c2a24] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Delete className="h-3 w-3" />
                退格
              </button>
            )}
            {onClear && (
              <button
                type="button"
                onClick={onClear}
                disabled={decodedText.length === 0 && liveBuffer.length === 0}
                className="inline-flex items-center gap-1 rounded border border-[#9a8a68] bg-[#e7dbc0] hover:bg-[#ddd0b0] px-2 py-0.5 text-[11px] font-medium text-[#6e2424] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
              >
                <Trash2 className="h-3 w-3" />
                清空
              </button>
            )}
          </div>
        </div>

        {/* Target Message Strip */}
        <div className="flex flex-wrap items-start gap-2 min-h-[54px]">
          {targetChars.length === 0 ? (
            <span className="text-xs italic text-[#6d6452]">
              自由发报模式：直接敲击电键即可实时译码
            </span>
          ) : (
            targetChars.map((ch, idx) => {
              const actual = decodedChars[idx];
              const isCurrent = idx === decodedChars.length;
              const code = charToMorse(ch);

              // Receive-only mode: never leak target letter or live correctness before submit
              if (receiveOnly) {
                const filled = actual !== undefined;
                return (
                  <div
                    key={`${idx}-rx`}
                    className={`flex flex-col items-center rounded-md border px-2.5 py-1.5 min-w-[40px] transition-all ${
                      isCurrent
                        ? 'border-[#b87b12] bg-[#f5b942]/30 text-[#221d12] ring-2 ring-[#d99b26]/40'
                        : filled
                          ? 'border-[#7c7056] bg-[#e9dec4] text-[#1f241e]'
                          : 'border-[#b8a986] bg-[#faf4e4]/75 text-[#4a4335]'
                    }`}
                  >
                    <span className="font-radio text-lg font-bold leading-none">
                      {filled ? (actual === ' ' ? '␣' : actual) : '•'}
                    </span>
                  </div>
                );
              }

              const isCorrect = actual !== undefined && actual === ch;
              const isWrong = actual !== undefined && actual !== ch;

              return (
                <div
                  key={`${idx}-${ch}`}
                  className={`flex flex-col items-center rounded-md border px-2.5 py-1.5 min-w-[40px] transition-all ${
                    isCorrect
                      ? 'border-[#2d6a3e] bg-[#2d6a3e]/15 text-[#184724]'
                      : isWrong
                        ? 'border-[#b93232] bg-[#d64545]/15 text-[#8a1d1d]'
                        : isCurrent
                          ? 'border-[#b87b12] bg-[#f5b942]/30 text-[#221d12] ring-2 ring-[#d99b26]/40'
                          : 'border-[#b8a986] bg-[#faf4e4]/75 text-[#4a4335]'
                  }`}
                >
                  <span className="font-radio text-lg font-bold leading-none">
                    {ch === ' ' ? '␣' : ch}
                  </span>
                  {showMorseHint && (
                    <span className="mt-1 font-radio text-[10px] tracking-wider opacity-80 leading-none">
                      {code === '/' ? ' ' : code.replace(/\./g, '·').replace(/-/g, '—')}
                    </span>
                  )}
                  {isWrong && (
                    <span className="mt-0.5 font-radio text-[9px] text-[#a12020] leading-none">
                      译:{actual}
                    </span>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Live Keying Buffer & Decoded Output */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 border-t border-dashed border-[#9a8a68]/60 pt-2.5">
          {!receiveOnly && (
            <div className="flex items-center gap-2 sm:min-w-[165px]">
              <span className="text-[11px] font-medium text-[#5c5342] shrink-0">实时电码:</span>
              <div className="flex-1 rounded border border-[#b4a482] bg-[#e9dec4] px-2.5 py-1 font-radio text-sm font-bold tracking-[0.2em] text-[#1f241e] min-h-[30px] flex items-center">
                {liveBuffer ? (
                  liveBuffer.replace(/\./g, '·').replace(/-/g, '—')
                ) : (
                  <span className="text-[11px] font-normal tracking-normal text-[#7f745e]">
                    等待拍发…
                  </span>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-1 items-center gap-2 min-w-0">
            <span className="text-[11px] font-medium text-[#5c5342] shrink-0">
              {receiveOnly ? '已抄报:' : '已译出:'}
            </span>
            <div className="flex-1 rounded border border-[#b4a482] bg-[#fffaf0] px-2.5 py-1 font-radio text-sm font-bold tracking-[0.18em] text-[#1f241e] min-h-[30px] overflow-x-auto whitespace-nowrap flex items-center">
              {decodedText || (
                <span className="text-[11px] font-normal tracking-normal text-[#8e826b]">
                  暂无内容
                </span>
              )}
            </div>
          </div>
        </div>

        {statusBanner && (
          <div className="rounded-md border border-[#b93232]/50 bg-[#d64545]/12 px-2.5 py-1.5 text-xs font-medium text-[#8a1d1d]">
            {statusBanner}
          </div>
        )}
      </div>

      {/* Bottom Perforated Sprocket Row */}
      <div className="tape-sprocket-row h-3 bg-[#e5d9bc]/80 border-t border-[#c9ba96]/60" />
    </div>
  );
}
