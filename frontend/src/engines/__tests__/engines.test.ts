import { describe, expect, it } from 'vitest';
import { decodeTelegraphToChinese, encodeChineseToTelegraph } from '../../data/codebook';
import { FALLBACK_DOCS } from '../../data/docsFallback';
import { FALLBACK_MISSIONS } from '../../data/missions';
import {
  classifyKeyDuration,
  compareMessages,
  morseToChar,
  morseToText,
  SPEED_PRESETS,
  textToMorse,
} from '../morseCodec';
import { TelemetryCollector } from '../telemetry';
import {
  applyHandCrank,
  createInitialThreatState,
  setTuning,
  tickThreatState,
} from '../threatEngine';

describe('morseCodec', () => {
  it('roundtrips all four mission callsigns accurately', () => {
    const targets = ['LONG18', 'ZUNYI', 'XNCR', 'VICTORY'];
    for (const target of targets) {
      const encoded = textToMorse(target);
      expect(encoded.length).toBeGreaterThan(0);
      expect(morseToText(encoded)).toBe(target);
    }
  });

  it('returns ? for unknown Morse sequences', () => {
    expect(morseToChar('..--..--')).toBe('?');
    expect(morseToChar('')).toBe('');
  });

  it('classifies key press durations into dot, dash, or debounce noise', () => {
    const unitMs = SPEED_PRESETS.standard.unitMs; // 100ms
    expect(classifyKeyDuration(5, unitMs)).toBeNull();
    expect(classifyKeyDuration(14, unitMs)).toBeNull();
    expect(classifyKeyDuration(20, unitMs)).toBe('.');
    expect(classifyKeyDuration(110, unitMs)).toBe('.');
    expect(classifyKeyDuration(199, unitMs)).toBe('.');
    expect(classifyKeyDuration(200, unitMs)).toBe('-');
    expect(classifyKeyDuration(310, unitMs)).toBe('-');
  });

  it('compares messages and reports accuracy plus confusedChars with Morse codes', () => {
    const result = compareMessages('LONG18', 'LOMG19');
    expect(result.normalizedTarget).toBe('LONG18');
    expect(result.normalizedDecoded).toBe('LOMG19');
    expect(result.accuracy).toBeCloseTo(4 / 6, 3);
    expect(result.isComplete).toBe(true);
    expect(result.isExactMatch).toBe(false);
    expect(result.confusedChars).toEqual([
      {
        expected: 'N',
        actual: 'M',
        expectedCode: '-.',
        actualCode: '--',
      },
      {
        expected: '8',
        actual: '9',
        expectedCode: '---..',
        actualCode: '----.',
      },
    ]);
  });

  it('handles Chinese telegraph codebook encoding and decoding', () => {
    const encoded = encodeChineseToTelegraph('红军胜利');
    expect(encoded).toEqual([
      { char: '红', code: '4767' },
      { char: '军', code: '6511' },
      { char: '胜', code: '0524' },
      { char: '利', code: '0448' },
    ]);
    expect(decodeTelegraphToChinese(['4767', '6511', '0524', '0448'])).toBe('红军胜利');
    expect(decodeTelegraphToChinese(['1693', '1344', '9999'])).toBe('延安?');
  });
});

describe('TelemetryCollector', () => {
  it('computes WPM, dotAvgMs, dashAvgMs, and dashToDotRatio accurately', () => {
    const collector = new TelemetryCollector();
    collector.startSession(0);

    collector.recordSymbol('.', 100, 100);
    collector.recordSymbol('.', 100, 300);
    collector.recordSymbol('-', 300, 500);
    collector.recordSymbol('-', 300, 900);

    const payload = collector.buildPayload({
      missionId: 'mission_04_shanghai',
      mode: 'transmit_stealth',
      difficulty: 'immersive',
      targetText: 'SOS',
      decodedText: 'SOS',
      endTimeMs: 5000,
    });

    expect(payload.dotAvgMs).toBe(100);
    expect(payload.dashAvgMs).toBe(300);
    expect(payload.dashToDotRatio).toBe(3);
    expect(payload.wpm).toBe(12);
    expect(payload.durationSec).toBe(5);
    expect(payload.accuracy).toBe(1);
    expect(payload.confusedChars).toHaveLength(0);
  });

  it('returns safe zeros without NaN or Infinity when there are zero keystrokes', () => {
    const collector = new TelemetryCollector();
    const payload = collector.buildPayload({
      missionId: 'mission_01_longgang',
      mode: 'receive_only',
      difficulty: 'immersive',
      targetText: 'LONG18',
      decodedText: 'LONG18',
      missionMetrics: { replayCount: 2 },
    });

    expect(payload.wpm).toBe(0);
    expect(payload.dotAvgMs).toBe(0);
    expect(payload.dashAvgMs).toBe(0);
    expect(payload.dashToDotRatio).toBe(0);
    expect(payload.durationSec).toBe(0);
    expect(Number.isFinite(payload.wpm)).toBe(true);
    expect(Number.isFinite(payload.dashToDotRatio)).toBe(true);
    expect(payload.missionMetrics.replayCount).toBe(2);
  });
});

describe('threatEngine', () => {
  const mission2 = FALLBACK_MISSIONS.find((m) => m.id === 'mission_02_longmarch')!;
  const mission3 = FALLBACK_MISSIONS.find((m) => m.id === 'mission_03_yanan')!;
  const mission4 = FALLBACK_MISSIONS.find((m) => m.id === 'mission_04_shanghai')!;

  it('Mission 2: drains battery, counts power outages once per depletion, and restores via hand crank', () => {
    let state = createInitialThreatState(mission2, 'immersive');
    expect(state.battery).toBe(100);
    expect(state.powerOutages).toBe(0);

    // 持续发报 8 秒应耗尽电量 (13%/s * 8 = 104%)
    state = tickThreatState(state, mission2, 'immersive', 8, true);
    expect(state.battery).toBe(0);
    expect(state.powerOutages).toBe(1);

    // 电量维持 0 时不应重复累加断电次数
    state = tickThreatState(state, mission2, 'immersive', 1, true);
    expect(state.powerOutages).toBe(1);

    // 手摇发电机充电
    state = applyHandCrank(state, mission2);
    expect(state.battery).toBe(mission2.mechanics.crankChargePerTap);
    expect(state.crankCount).toBe(1);

    // 再次耗尽电量应计数为 2
    state = tickThreatState(state, mission2, 'immersive', 2, true);
    expect(state.battery).toBe(0);
    expect(state.powerOutages).toBe(2);
  });

  it('Mission 3: separates jamming vs clear frequency lock via tuning and filter bandwidth', () => {
    const initial = createInitialThreatState(mission3, 'immersive');
    expect(initial.signalLocked).toBe(false);

    // 调到敌台强干扰中心 7.12 MHz，信噪比低且未锁定
    const jammed = setTuning(initial, mission3, 7.12, 1800);
    expect(jammed.snr).toBeLessThan(0.4);
    expect(jammed.signalLocked).toBe(false);

    // 调到清晰窗口 7.24 MHz 并收窄带宽至 650 Hz，信号锁定
    const locked = setTuning(jammed, mission3, 7.24, 650);
    expect(locked.snr).toBeGreaterThanOrEqual(mission3.mechanics.snrThreshold ?? 0.68);
    expect(locked.signalLocked).toBe(true);
  });

  it('Mission 4: raises exposure while keying, cools when silent, and fails at 100%', () => {
    let state = createInitialThreatState(mission4, 'immersive');

    // 发报 2 秒: +23%
    state = tickThreatState(state, mission4, 'immersive', 2, true);
    expect(state.exposure).toBeCloseTo(23, 1);
    expect(state.maxExposure).toBeCloseTo(23, 1);
    expect(state.status).toBe('running');

    // 静默 1 秒: -6.5%
    state = tickThreatState(state, mission4, 'immersive', 1, false);
    expect(state.exposure).toBeCloseTo(16.5, 1);
    expect(state.maxExposure).toBeCloseTo(23, 1);

    // 持续发报直至暴露度达到 100% 触发失败
    state = tickThreatState(state, mission4, 'immersive', 8, true);
    expect(state.exposure).toBe(100);
    expect(state.status).toBe('failed');
    expect(state.failReason).toContain('测向车');
  });
});

it('ships all archive entries offline and links every award to its mission', () => {
  const ids = new Set(FALLBACK_DOCS.map((doc) => doc.doc_id));
  expect(ids.size).toBe(25);
  const awards = FALLBACK_MISSIONS.flatMap((m) => m.relatedDocIds);
  expect(new Set(awards).size).toBe(12);
  for (const m of FALLBACK_MISSIONS) {
    for (const id of m.relatedDocIds) {
      expect(FALLBACK_DOCS.find((doc) => doc.doc_id === id)?.mission_ids).toContain(m.id);
    }
  }
});

it('excludes time reading material or pausing from the mission duration', () => {
  const stats = new TelemetryCollector();
  stats.startSession(0);
  stats.pause(1000);
  expect(stats.getStats(3000).durationSec).toBe(1);
  stats.resume(5000);
  stats.pause(6000);
  stats.resume(7000);
  expect(stats.getStats(8000).durationSec).toBe(3);
  stats.reset();
  stats.startSession(9000);
  expect(stats.getStats(10000).durationSec).toBe(1);
});
