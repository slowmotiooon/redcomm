import type { ConfusedChar, SpeedPreset } from '../types/index';

export const CHAR_GAP_MULTIPLIER = 2.2;
export const WORD_GAP_MULTIPLIER = 5.5;
export const MIN_KEY_DEBOUNCE_MS = 15;
export const DASH_THRESHOLD_MULTIPLIER = 2.0;

export interface SpeedPresetConfig {
  label: string;
  shortLabel: string;
  unitMs: number;
  wpm: number;
}

export const SPEED_PRESETS: Record<SpeedPreset, SpeedPresetConfig> = {
  novice: { label: '新手 (9 WPM)', shortLabel: '新手', unitMs: 130, wpm: 9 },
  standard: { label: '标准 (12 WPM)', shortLabel: '标准', unitMs: 100, wpm: 12 },
  veteran: { label: '老练 (16 WPM)', shortLabel: '老练', unitMs: 75, wpm: 16 },
};

/**
 * ITU-R M.1677 国际摩尔斯电码对照表（A-Z, 0-9, 基础标点）
 */
export const CHAR_TO_MORSE: Record<string, string> = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  '0': '-----',
  '1': '.----',
  '2': '..---',
  '3': '...--',
  '4': '....-',
  '5': '.....',
  '6': '-....',
  '7': '--...',
  '8': '---..',
  '9': '----.',
  '.': '.-.-.-',
  ',': '--..--',
  '?': '..--..',
  '/': '-..-.',
  '-': '-....-',
};

export const MORSE_TO_CHAR: Record<string, string> = Object.entries(CHAR_TO_MORSE).reduce<
  Record<string, string>
>((acc, [char, code]) => {
  acc[code] = char;
  return acc;
}, {});

export function charToMorse(ch: string): string {
  if (!ch) return '';
  const upper = ch.toUpperCase();
  if (upper === ' ') return '/';
  return CHAR_TO_MORSE[upper] ?? '';
}

export function morseToChar(code: string): string {
  const trimmed = code.trim();
  if (!trimmed) return '';
  return MORSE_TO_CHAR[trimmed] ?? '?';
}

export function formatMorseMarks(code: string): string {
  return code.replace(/\./g, '·').replace(/-/g, '−');
}

export function textToMorse(text: string): string {
  return text
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) =>
      Array.from(word)
        .map((ch) => CHAR_TO_MORSE[ch.toUpperCase()] ?? '')
        .filter(Boolean)
        .join(' '),
    )
    .join(' / ');
}

export function morseToText(morse: string): string {
  return morse
    .trim()
    .split(/\s*\/\s*/)
    .filter(Boolean)
    .map((word) =>
      word
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((code) => morseToChar(code))
        .join(''),
    )
    .join(' ');
}

export function classifyKeyDuration(durationMs: number, unitMs: number): '.' | '-' | null {
  if (!Number.isFinite(durationMs) || durationMs < MIN_KEY_DEBOUNCE_MS) {
    return null;
  }
  const safeUnit = unitMs > 0 ? unitMs : SPEED_PRESETS.standard.unitMs;
  if (durationMs < DASH_THRESHOLD_MULTIPLIER * safeUnit) {
    return '.';
  }
  return '-';
}

export type CharAlignmentStatus = 'correct' | 'wrong' | 'pending' | 'extra';

export interface AlignedChar {
  index: number;
  expected: string;
  actual: string;
  status: CharAlignmentStatus;
  expectedCode: string;
  actualCode: string;
}

export interface MessageComparisonResult {
  normalizedTarget: string;
  normalizedDecoded: string;
  accuracy: number;
  correctCount: number;
  totalTarget: number;
  isComplete: boolean;
  isExactMatch: boolean;
  alignment: AlignedChar[];
  confusedChars: ConfusedChar[];
}

function normalizeMessage(input: string): string {
  return input.toUpperCase().replace(/\s+/g, ' ').trim();
}

export function compareMessages(target: string, decoded: string): MessageComparisonResult {
  const normalizedTarget = normalizeMessage(target);
  const normalizedDecoded = normalizeMessage(decoded);

  const maxLen = Math.max(normalizedTarget.length, normalizedDecoded.length);
  const alignment: AlignedChar[] = [];
  const confusedChars: ConfusedChar[] = [];
  let correctCount = 0;

  for (let i = 0; i < maxLen; i += 1) {
    const expected = normalizedTarget[i] ?? '';
    const actual = normalizedDecoded[i] ?? '';
    const expectedCode = expected ? charToMorse(expected) : '';
    const actualCode = actual ? charToMorse(actual) : '';

    let status: CharAlignmentStatus;
    if (i < normalizedTarget.length && i < normalizedDecoded.length) {
      if (expected === actual) {
        status = 'correct';
        correctCount += 1;
      } else {
        status = 'wrong';
        confusedChars.push({ expected, actual, expectedCode, actualCode });
      }
    } else if (i < normalizedTarget.length) {
      status = 'pending';
    } else {
      status = 'extra';
      confusedChars.push({ expected: '', actual, expectedCode: '', actualCode });
    }

    alignment.push({
      index: i,
      expected,
      actual,
      status,
      expectedCode,
      actualCode,
    });
  }

  const totalTarget = normalizedTarget.length;
  const accuracy =
    totalTarget === 0
      ? normalizedDecoded.length === 0
        ? 1
        : 0
      : Number(Math.max(0, Math.min(1, correctCount / totalTarget)).toFixed(4));

  const isComplete = normalizedDecoded.length >= totalTarget && totalTarget > 0;
  const isExactMatch = normalizedTarget === normalizedDecoded && totalTarget > 0;

  return {
    normalizedTarget,
    normalizedDecoded,
    accuracy,
    correctCount,
    totalTarget,
    isComplete,
    isExactMatch,
    alignment,
    confusedChars,
  };
}
