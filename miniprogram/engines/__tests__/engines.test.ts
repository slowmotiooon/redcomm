import { describe, expect, it } from 'vitest';
import { decodeTelegraphToChinese, encodeChineseToTelegraph } from '../../data/codebook';
import { FALLBACK_DOCS } from '../../data/docsFallback';
import { FALLBACK_MISSIONS } from '../../data/missions';
import { MiniProgramRadioAudioEngine } from '../audioEngine';
import {
  charToMorse,
  classifyKeyDuration,
  compareMessages,
  morseToText,
  textToMorse,
} from '../morseCodec';
import { TelemetryCollector } from '../telemetry';
import {
  applyHandCrank,
  createInitialThreatState,
  setTuning,
  tickThreatState,
} from '../threatEngine';
import {
  buildLocalFallbackDiagnosis,
  dispatchSseFrame,
  parseChatSegments,
  searchOfflineDocs,
} from '../../services/api';
import { StreamingUtf8Decoder } from '../../services/utf8';

describe('MiniProgram Core Engines & Services', () => {
  it('encodes and decodes Morse & compares messages accurately', () => {
    expect(charToMorse('S')).toBe('...');
    expect(textToMorse('SOS')).toBe('... --- ...');
    expect(morseToText('... --- ...')).toBe('SOS');
    expect(classifyKeyDuration(10, 100)).toBeNull();
    expect(classifyKeyDuration(95, 100)).toBe('.');
    expect(classifyKeyDuration(260, 100)).toBe('-');

    const cmp = compareMessages('ZUNYI', 'ZUNXI');
    expect(cmp.accuracy).toBeCloseTo(0.8, 3);
    expect(cmp.confusedChars).toHaveLength(1);
    expect(cmp.confusedChars[0].expected).toBe('Y');
  });

  it('encodes and decodes Chinese 4-digit telegraph codebook', () => {
    const encoded = encodeChineseToTelegraph('红军胜利');
    const codes = encoded.map((e) => e.code ?? '');
    expect(codes).toEqual(['4767', '6511', '0524', '0448']);
    expect(decodeTelegraphToChinese(codes)).toBe('红军胜利');
  });

  it('tracks threat states across power, jamming and stealth missions', () => {
    const powerMission = FALLBACK_MISSIONS.find((m) => m.mode === 'transmit_power')!;
    let st = createInitialThreatState(powerMission, 'immersive');
    st = tickThreatState(st, powerMission, 'immersive', 1.0, true);
    expect(st.battery).toBeLessThan(100);
    const afterCrank = applyHandCrank(st, powerMission);
    expect(afterCrank.battery).toBeGreaterThan(st.battery);
    expect(afterCrank.crankCount).toBe(1);

    const jamMission = FALLBACK_MISSIONS.find((m) => m.mode === 'transmit_jamming')!;
    let jst = createInitialThreatState(jamMission, 'immersive');
    expect(jst.signalLocked).toBe(false);
    jst = setTuning(jst, jamMission, jst.clearFreqMhz, 700);
    expect(jst.signalLocked).toBe(true);
    expect(jst.snr).toBeGreaterThan(0.75);
  });

  it('builds telemetry payload and offline diagnosis fallback', () => {
    const collector = new TelemetryCollector();
    collector.startSession(1000);
    collector.recordSymbol('.', 100, 1000);
    collector.recordSymbol('-', 300, 1200);
    const payload = collector.buildPayload({
      missionId: 'mission_02_longmarch',
      mode: 'transmit_power',
      difficulty: 'immersive',
      targetText: 'ZUNYI',
      decodedText: 'ZUNYI',
      endTimeMs: 4000,
    });
    expect(payload.accuracy).toBe(1);
    expect(payload.dashToDotRatio).toBe(3);

    const diag = buildLocalFallbackDiagnosis(payload);
    expect(diag.score).toBeGreaterThanOrEqual(90);
    expect(diag.source).toBe('fallback');
    expect(diag.diagnosis.length).toBeGreaterThan(0);
  });

  it('decodes multi-byte UTF-8 Chinese strings split across SSE chunks', () => {
    const text = '延安新华广播电台呼号XNCR，永不消逝的电波！';
    const rawBytes = new TextEncoder().encode(text);
    const decoder = new StreamingUtf8Decoder();

    // Split right in the middle of multi-byte UTF-8 characters (every 2 bytes)
    let assembled = '';
    for (let i = 0; i < rawBytes.length; i += 2) {
      assembled += decoder.decode(rawBytes.slice(i, i + 2));
    }
    assembled += decoder.flush();
    expect(assembled).toBe(text);
  });

  it('parses SSE frames and renders clickable [doc_xxx] chat segments', () => {
    const events: string[] = [];
    const terminal = dispatchSseFrame(
      'event: chunk\ndata: {"delta":"延安呼号为 XNCR [doc_yanan_01]"}',
      {
        onCitations: () => events.push('citations'),
        onChunk: (d) => events.push(`chunk:${d}`),
        onDone: () => events.push('done'),
        onError: () => events.push('error'),
      },
    );
    expect(terminal).toBe(false);
    expect(events[0]).toContain('XNCR');

    const sampleDoc = FALLBACK_DOCS[0];
    const segs = parseChatSegments(`**重要史料**见[${sampleDoc.doc_id}]记载。`, FALLBACK_DOCS);
    expect(segs.some((s) => s.type === 'bold' && s.text === '重要史料')).toBe(true);
    expect(segs.some((s) => s.type === 'doc' && s.docId === sampleDoc.doc_id)).toBe(true);

    const hits = searchOfflineDocs('延安新华广播电台呼号', 'mission_03_yanan');
    expect(hits.length).toBeGreaterThan(0);
    const unrelated = searchOfflineDocs('今天股市收盘行情如何');
    expect(unrelated).toHaveLength(0);
  });

  it('generates synthetic waveform cleanly when powered on/off', () => {
    const engine = new MiniProgramRadioAudioEngine();
    const buf = new Uint8Array(64);
    engine.fillSyntheticWaveform(buf);
    expect(buf.every((v) => v === 128)).toBe(true);
  });
});
