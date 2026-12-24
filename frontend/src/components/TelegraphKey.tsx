import { Play, Square, BookOpen } from 'lucide-react';
import { marks } from './PaperTape';
import { useEffect, useState } from 'react';
import {
  CHAR_GAP_MULTIPLIER,
  CHAR_TO_MORSE,
  DASH_THRESHOLD_MULTIPLIER,
  SPEED_PRESETS,
} from '../engines/morseCodec';
import type { Difficulty, SpeedPreset } from '../types';

interface TelegraphKeyProps {
  receiveOnly: boolean;
  maxLength: number;
  editing: boolean;
  onSubmit: () => void;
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
const MORSE_CHART_ENTRIES = Object.entries(CHAR_TO_MORSE).filter(([ch]) => /^[A-Z0-9]$/.test(ch));

export function TelegraphKey({
  receiveOnly,
  maxLength,
  onSubmit,
  editing,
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

  const aided = difficulty === 'immersive';
  const clean = (val: string) =>
    onChangeRxInput(
      val
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, maxLength),
    );
  return (
    <div className="key-area">
      <div className="station-row">
        <div className="speed">
          {(Object.keys(SPEED_PRESETS) as SpeedPreset[]).map((k) => (
            <button
              key={k}
              title={SPEED_PRESETS[k].label}
              aria-pressed={speedPreset === k}
              disabled={isKeyDown || isPlayingIncoming || editing}
              onClick={() => onChangeSpeed(k)}
            >
              {SPEED_PRESETS[k].label.split(' ')[0]}
            </button>
          ))}
        </div>
        {!receiveOnly && aided ? (
          <button
            className="link-btn"
            aria-expanded={showChart}
            onClick={() => setShowChart(!showChart)}
          >
            <BookOpen size={15} />
            电码表
          </button>
        ) : (
          <span>
            {SPEED_PRESETS[speedPreset].wpm} WPM{' '}
            {receiveOnly && replayCount > 0 && ' · 重听 ' + replayCount + ' 次'}
          </span>
        )}
      </div>
      {!receiveOnly && aided && showChart && (
        <div className="alphabet">
          {MORSE_CHART_ENTRIES.map(([ch, code]) => (
            <div key={ch}>
              {ch}
              <small>{marks(code)}</small>
            </div>
          ))}
        </div>
      )}
      {receiveOnly ? (
        <>
          <div className="listen">
            <button className="solid" onClick={isPlayingIncoming ? onStopIncoming : onPlayIncoming}>
              {isPlayingIncoming ? (
                <>
                  <Square size={14} fill="currentColor" />
                  停止播放
                </>
              ) : (
                <>
                  <Play size={15} fill="currentColor" />
                  {hasPlayed ? '重听敌台来报' : '播放敌台来报'}
                </>
              )}
            </button>
            {aided && (
              <span className="pulse">
                <i className={rxPulseActive ? 'lit' : ''} />
                {rxPulseActive
                  ? rxPulseSymbol === '-'
                    ? '长音'
                    : '短音'
                  : isPlayingIncoming
                    ? '收听中'
                    : '待机'}
              </span>
            )}
            <input
              id="rx-copy-input"
              aria-label="抄报译电输入框"
              value={rxInput}
              autoComplete="off"
              spellCheck={false}
              onChange={(e) => clean(e.target.value)}
              placeholder={'输入 ' + maxLength + ' 位字母或数字'}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && rxInput.length === maxLength) onSubmit();
              }}
            />
          </div>
          <div className="alphabet">
            {QUICK_KEYS.map((ch) => (
              <button
                key={ch}
                aria-label={ch}
                disabled={rxInput.length >= maxLength}
                onClick={() => clean(rxInput + ch)}
              >
                {ch}
                {aided && <small>{marks(CHAR_TO_MORSE[ch])}</small>}
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className="tx-pad">
            <div>
              <b>短按 · 点　长按 − 划</b>
              <p>
                按空格或屏幕电键。
                {aided && speedPreset === 'novice'
                  ? '新手档可逐拍停顿，拍对后自动换字。'
                  : '松开后停顿 ' + Math.round(unitMs * CHAR_GAP_MULTIPLIER) + ' ms 换字。'}
              </p>
              <div className="meter">
                <i style={{ width: barPct + '%' }} />
                <span style={{ left: thresholdPct + '%' }} />
              </div>
              <div className="station-row">
                <span>点</span>
                <span>{Math.round(dashThresholdMs)} ms</span>
                <span>划</span>
              </div>
            </div>
            <button
              className="straight-key"
              aria-label="摩尔斯电键（按住空格或鼠标拍发）"
              aria-pressed={isKeyDown}
              disabled={disabled}
              onPointerDown={(e) => {
                if (!e.isPrimary || e.button !== 0) return;
                e.preventDefault();
                e.currentTarget.setPointerCapture(e.pointerId);
                onKeyDown();
              }}
              onLostPointerCapture={(e) => {
                if (e.isPrimary) onKeyUp();
              }}
              onPointerUp={(e) => {
                if (e.isPrimary) onKeyUp();
              }}
              onPointerCancel={(e) => {
                if (e.isPrimary) onKeyUp();
              }}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.repeat) onKeyDown();
              }}
              onKeyUp={(e) => {
                if (e.key === 'Enter') onKeyUp();
              }}
            >
              {isKeyDown ? (isDashZone ? '长划 −' : '短点 ·') : '直键拍发'}
            </button>
          </div>
          {disabled && disabledReason && <p role="status">{disabledReason}</p>}
        </>
      )}
    </div>
  );
}
