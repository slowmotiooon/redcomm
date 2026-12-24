import type { Difficulty, MissionMetrics, TelemetryPayload } from '../types';
import { compareMessages } from './morseCodec';

export interface KeystrokeRecord {
  downAt: number;
  upAt: number;
  durationMs: number;
  symbol: '.' | '-';
}

export interface BuildTelemetryOptions {
  missionId: string;
  mode: string;
  difficulty: Difficulty;
  targetText: string;
  decodedText: string;
  missionMetrics?: MissionMetrics;
  endTimeMs?: number;
}

export interface TelemetryStats {
  durationSec: number;
  wpm: number;
  dotAvgMs: number;
  dashAvgMs: number;
  dashToDotRatio: number;
  dotCount: number;
  dashCount: number;
  totalSymbols: number;
}

function round(value: number, digits = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function nowMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export class TelemetryCollector {
  private sessionStartMs: number | null = null;
  private activeKeyDownMs: number | null = null;
  private keystrokes: KeystrokeRecord[] = [];
  private gapsMs: number[] = [];

  private pausedAt: number | null = null;
  private pausedMs = 0;

  pause(at = nowMs()): void {
    if (this.sessionStartMs !== null && this.pausedAt === null) this.pausedAt = at;
    this.activeKeyDownMs = null;
  }

  resume(at = nowMs()): void {
    if (this.pausedAt === null) return;
    this.pausedMs += Math.max(0, at - this.pausedAt);
    this.pausedAt = null;
  }

  startSession(timestampMs: number = nowMs()): void {
    this.pausedAt = null;
    this.pausedMs = 0;
    this.sessionStartMs = timestampMs;
    this.activeKeyDownMs = null;
    this.keystrokes = [];
    this.gapsMs = [];
  }

  reset(): void {
    this.pausedMs = 0;
    this.pausedAt = null;
    this.sessionStartMs = null;
    this.activeKeyDownMs = null;
    this.keystrokes = [];
    this.gapsMs = [];
  }

  recordKeyDown(timestampMs: number = nowMs()): void {
    if (this.sessionStartMs === null) {
      this.sessionStartMs = timestampMs;
    }
    const last = this.keystrokes[this.keystrokes.length - 1];
    if (last && timestampMs >= last.upAt) {
      this.gapsMs.push(timestampMs - last.upAt);
    }
    this.activeKeyDownMs = timestampMs;
  }

  recordKeyUp(symbol: '.' | '-' | null, timestampMs: number = nowMs()): KeystrokeRecord | null {
    if (this.activeKeyDownMs === null) {
      return null;
    }
    const downAt = this.activeKeyDownMs;
    this.activeKeyDownMs = null;

    if (symbol === null) {
      return null;
    }

    const durationMs = Math.max(0, timestampMs - downAt);
    const record: KeystrokeRecord = {
      downAt,
      upAt: Math.max(downAt, timestampMs),
      durationMs,
      symbol,
    };
    this.keystrokes.push(record);
    return record;
  }

  /**
   * 直接记录一次完整的点/划事件（适用于单元测试或触控快速发键）
   */
  recordSymbol(symbol: '.' | '-', durationMs: number, downAt: number = nowMs()): KeystrokeRecord {
    if (this.sessionStartMs === null) {
      this.sessionStartMs = downAt;
    }
    const last = this.keystrokes[this.keystrokes.length - 1];
    if (last && downAt >= last.upAt) {
      this.gapsMs.push(downAt - last.upAt);
    }
    const safeDuration = Math.max(0, Number.isFinite(durationMs) ? durationMs : 0);
    const record: KeystrokeRecord = {
      downAt,
      upAt: downAt + safeDuration,
      durationMs: safeDuration,
      symbol,
    };
    this.keystrokes.push(record);
    return record;
  }

  getKeystrokes(): readonly KeystrokeRecord[] {
    return this.keystrokes;
  }

  getGapsMs(): readonly number[] {
    return this.gapsMs;
  }

  getStats(endTimeMs: number = nowMs()): TelemetryStats {
    const dotDurations: number[] = [];
    const dashDurations: number[] = [];

    for (const k of this.keystrokes) {
      if (k.symbol === '.') {
        dotDurations.push(k.durationMs);
      } else {
        dashDurations.push(k.durationMs);
      }
    }

    const dotAvgMs =
      dotDurations.length > 0
        ? dotDurations.reduce((sum, d) => sum + d, 0) / dotDurations.length
        : 0;
    const dashAvgMs =
      dashDurations.length > 0
        ? dashDurations.reduce((sum, d) => sum + d, 0) / dashDurations.length
        : 0;

    const dashToDotRatio = dotAvgMs > 0 && dashAvgMs > 0 ? dashAvgMs / dotAvgMs : 0;

    let wpm = 0;
    if (dotAvgMs > 0) {
      // 标准 CW PARIS 折算：1 WPM = 1200ms / 点时长(ms)
      wpm = 1200 / dotAvgMs;
    } else if (dashAvgMs > 0) {
      wpm = 1200 / (dashAvgMs / 3);
    }

    let durationSec = 0;
    if (this.sessionStartMs !== null) {
      const latestKeyEnd =
        this.keystrokes.length > 0 ? this.keystrokes[this.keystrokes.length - 1].upAt : endTimeMs;
      const effectiveEnd = Math.max(endTimeMs, latestKeyEnd);
      durationSec = Math.max(
        0,
        ((this.pausedAt ?? effectiveEnd) - this.sessionStartMs - this.pausedMs) / 1000,
      );
    }

    return {
      durationSec: round(durationSec, 2),
      wpm: round(wpm, 1),
      dotAvgMs: round(dotAvgMs, 1),
      dashAvgMs: round(dashAvgMs, 1),
      dashToDotRatio: round(dashToDotRatio, 2),
      dotCount: dotDurations.length,
      dashCount: dashDurations.length,
      totalSymbols: this.keystrokes.length,
    };
  }

  buildPayload(options: BuildTelemetryOptions): TelemetryPayload {
    const stats = this.getStats(options.endTimeMs);
    const comparison = compareMessages(options.targetText, options.decodedText);

    // receive_only 模式下若无按键记录，仍保证 WPM/点划比等指标无 NaN/Infinity
    const safeMetrics: MissionMetrics = { ...(options.missionMetrics ?? {}) };

    return {
      missionId: options.missionId,
      mode: options.mode,
      difficulty: options.difficulty,
      targetText: comparison.normalizedTarget,
      decodedText: comparison.normalizedDecoded,
      durationSec: stats.durationSec,
      wpm: stats.wpm,
      dotAvgMs: stats.dotAvgMs,
      dashAvgMs: stats.dashAvgMs,
      dashToDotRatio: stats.dashToDotRatio,
      accuracy: comparison.accuracy,
      confusedChars: comparison.confusedChars,
      missionMetrics: safeMetrics,
    };
  }
}
