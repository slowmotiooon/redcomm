export type MissionMode =
  | 'receive_only'
  | 'transmit_power'
  | 'transmit_jamming'
  | 'transmit_stealth'
  | 'free_practice';

export type Difficulty = 'immersive' | 'pro';

export type SpeedPreset = 'novice' | 'standard' | 'veteran';

export interface RadioParams {
  baseFreqHz: number;
  unitMs: number;
  noiseLevel: number;
  qsbDepth: number;
}

export interface MissionMechanics {
  timeLimitSec: number;
  exposureRisePerSec?: number;
  exposureCoolPerSec?: number;
  batteryDrainPerSec?: number;
  batteryIdleDrainPerSec?: number;
  crankChargePerTap?: number;
  jammingFreqMhz?: number;
  clearFreqMhz?: number;
  freqMinMhz?: number;
  freqMaxMhz?: number;
  snrThreshold?: number;
}

export interface MissionConfig {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  date: string;
  location: string;
  mode: Exclude<MissionMode, 'free_practice'>;
  briefing: string;
  historicalContext: string;
  targetMessage: string;
  displayHint: string;
  radioParams: RadioParams;
  mechanics: MissionMechanics;
  relatedDocIds: string[];
}

export interface ConfusedChar {
  expected: string;
  actual: string;
  expectedCode: string;
  actualCode: string;
}

export interface MissionMetrics {
  maxExposure?: number;
  powerOutages?: number;
  avgSnr?: number;
  replayCount?: number;
  crankCount?: number;
}

export interface TelemetryPayload {
  missionId: string;
  mode: string;
  difficulty: Difficulty;
  targetText: string;
  decodedText: string;
  durationSec: number;
  wpm: number;
  dotAvgMs: number;
  dashAvgMs: number;
  dashToDotRatio: number;
  accuracy: number;
  confusedChars: ConfusedChar[];
  missionMetrics: MissionMetrics;
}

export interface DrillItem {
  word: string;
  reason: string;
}

export interface DiagnoseResponse {
  score: number;
  badge: string;
  diagnosis: string[];
  drills: DrillItem[];
  historyComment: string;
  source: 'llm' | 'fallback';
}

export interface HistoricalDoc {
  doc_id: string;
  title: string;
  period: string;
  category: string;
  mission_ids: string[];
  keywords: string[];
  content: string;
  source: string;
}

export interface ChatSegment {
  type: 'text' | 'bold' | 'doc';
  text: string;
  docId?: string;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  segments?: ChatSegment[];
  citations?: HistoricalDoc[];
  usedDocIds?: string[];
  source?: 'llm' | 'fallback';
}

export interface ThreatState {
  timeRemainingSec: number;
  elapsedSec: number;
  battery: number;
  powerOutages: number;
  crankCount: number;
  currentFreqMhz: number;
  filterBandwidthHz: number;
  jammingFreqMhz: number;
  clearFreqMhz: number;
  snr: number;
  signalLocked: boolean;
  exposure: number;
  maxExposure: number;
  status: 'idle' | 'running' | 'victory' | 'failed';
  failReason?: string;
}
