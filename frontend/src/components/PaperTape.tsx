import { useEffect, useRef } from 'react';
import { Delete, Trash2 } from 'lucide-react';
import { charToMorse } from '../engines/morseCodec';
import type { Difficulty } from '../types';

interface PaperTapeProps {
  targetText: string;
  decodedText: string;
  liveBuffer: string;
  difficulty: Difficulty;
  receiveOnly: boolean;
  received: string[];
  onBackspace: () => void;
  onClear: () => void;
  statusBanner?: string | null;
}

export function marks(code: string) {
  return code.replaceAll('.', '·').replaceAll('-', '−');
}

export function PaperTape({
  targetText,
  decodedText,
  liveBuffer,
  difficulty,
  receiveOnly,
  received,
  onBackspace,
  onClear,
  statusBanner,
}: PaperTapeProps) {
  const target = targetText.replace(/\s+/g, ' ').trim();
  const assisted = difficulty === 'immersive';
  const hasInput = !!(decodedText || liveBuffer);
  const index = decodedText.length;
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = strip.current;
    if (!node) return;
    const tile = node.children[index] as HTMLElement | undefined;
    node.scrollLeft = tile ? Math.max(0, tile.offsetLeft - node.clientWidth / 2) : node.scrollWidth;
  }, [index, target]);
  const expected = target[index];
  const wrong = !receiveOnly && [...decodedText].findIndex((ch, i) => ch !== target[i]);
  const error = wrong !== false && wrong >= 0;
  const pattern = expected ? charToMorse(expected) : '';
  return (
    <div className="paper-tape">
      <div className="station-row">
        <b>
          {receiveOnly ? '抄收记录' : '目标电文'}　{index} / {target.length}
        </b>
        <div className="tools">
          <button disabled={!hasInput} onClick={onBackspace}>
            <Delete size={15} />
            退格
          </button>
          <button disabled={!hasInput} onClick={onClear}>
            <Trash2 size={14} />
            清空
          </button>
        </div>
      </div>
      <div ref={strip} className={target.length > 7 ? 'letters strip' : 'letters'}>
        {Array.from({ length: Math.max(target.length, index) }, (_, i) => {
          const ch = target[i],
            actual = decodedText[i];
          const mismatch = !receiveOnly && actual && actual !== ch;
          const state = mismatch ? 'wrong' : actual ? 'done' : i === index ? 'current' : '';
          const symbol = receiveOnly ? actual : ch;
          return (
            <div key={i} className={state}>
              <b>{symbol === ' ' ? '/' : symbol || '_'}</b>
              {assisted && (
                <small>
                  {receiveOnly
                    ? marks(received[i] || '') || '　'
                    : ch === ' '
                      ? '间隔'
                      : marks(charToMorse(ch || ''))}
                </small>
              )}
              {mismatch && <span>译 {actual === ' ' ? '␣' : actual}</span>}
            </div>
          );
        })}
      </div>
      {!receiveOnly && (
        <div className="feedback" aria-live="polite">
          <strong>{marks(liveBuffer) || '…'}</strong>
          {statusBanner ||
            (error
              ? '第 ' + (wrong + 1) + ' 位有误，可退格重发'
              : !target
                ? '请先设置练习目标'
                : !expected
                  ? '电文已拍完'
                  : expected === ' '
                    ? '下一拍自动分词'
                    : !assisted
                      ? '正在拍发 ' + expected
                      : !pattern.startsWith(liveBuffer)
                        ? '点划不匹配，可退格修正'
                        : pattern === liveBuffer
                          ? '松开并等待译码'
                          : '拍发 ' +
                            expected +
                            '　' +
                            (pattern[liveBuffer.length] === '.' ? '下一拍短按 ·' : '下一拍长按 −'))}
        </div>
      )}
    </div>
  );
}
