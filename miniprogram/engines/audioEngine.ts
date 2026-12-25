import type { RadioParams } from '../types/index';
import { charToMorse } from './morseCodec';

export interface MorseSymbolEvent {
  charIndex: number;
  char: string;
  symbol: '.' | '-' | 'gap';
  active: boolean;
}

export interface MorsePlaybackHandle {
  stop: () => void;
  promise: Promise<void>;
}

const DEFAULT_PARAMS: RadioParams = {
  baseFreqHz: 680,
  unitMs: 100,
  noiseLevel: 0.16,
  qsbDepth: 0.25,
};

interface LooseAudioParam {
  value: number;
  setValueAtTime?: (value: number, startTime: number) => void;
  linearRampToValueAtTime?: (value: number, endTime: number) => void;
  setTargetAtTime?: (target: number, startTime: number, timeConstant: number) => void;
  cancelScheduledValues?: (cancelTime: number) => void;
}

interface LooseAudioNode {
  connect: (destination: unknown) => void;
  disconnect?: () => void;
}

interface LooseGainNode extends LooseAudioNode {
  gain: LooseAudioParam;
}

interface LooseSourceNode extends LooseAudioNode {
  start: (when?: number) => void;
  stop?: (when?: number) => void;
  loop?: boolean;
  buffer?: unknown;
  playbackRate?: LooseAudioParam;
}

interface LooseOscillatorNode extends LooseSourceNode {
  type: string;
  frequency: LooseAudioParam;
}

interface LooseBiquadFilterNode extends LooseAudioNode {
  type: string;
  frequency: LooseAudioParam;
  Q: LooseAudioParam;
}

interface LooseWebAudioContext {
  state?: string;
  sampleRate?: number;
  currentTime?: number;
  destination: unknown;
  resume?: () => Promise<void> | void;
  close?: () => Promise<void> | void;
  createGain: () => LooseGainNode;
  createBuffer: (channels: number, length: number, sampleRate: number) => {
    getChannelData: (channel: number) => Float32Array;
  };
  createBufferSource: () => LooseSourceNode;
  createOscillator?: () => LooseOscillatorNode;
  createBiquadFilter?: () => LooseBiquadFilterNode;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function setParamSmooth(
  param: LooseAudioParam | undefined,
  value: number,
  now: number,
  tc: number,
): void {
  if (!param) return;
  try {
    if (typeof param.setTargetAtTime === 'function') {
      param.setTargetAtTime(value, now, tc);
      return;
    }
  } catch {
    // Fallback to direct value assignment
  }
  param.value = value;
}

function rampParam(
  param: LooseAudioParam | undefined,
  target: number,
  now: number,
  durationSec: number,
): void {
  if (!param) return;
  try {
    if (
      typeof param.cancelScheduledValues === 'function' &&
      typeof param.setValueAtTime === 'function' &&
      typeof param.linearRampToValueAtTime === 'function'
    ) {
      param.cancelScheduledValues(now);
      param.setValueAtTime(param.value, now);
      param.linearRampToValueAtTime(target, now + durationSec);
      return;
    }
  } catch {
    // Fallback to direct value assignment
  }
  param.value = target;
}

function createToneBuffer(
  ctx: LooseWebAudioContext,
  freqHz: number,
  waveform: 'sine' | 'sawtooth',
): unknown {
  const sampleRate = ctx.sampleRate || 44100;
  // Choose an integer number of cycles closest to ~1s to eliminate loop clicks
  const cycles = Math.max(1, Math.round(freqHz));
  const length = Math.max(256, Math.round((cycles / freqHz) * sampleRate));
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const channel = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    const phase = (i / length) * cycles;
    if (waveform === 'sine') {
      channel[i] = Math.sin(2 * Math.PI * phase);
    } else {
      const frac = phase - Math.floor(phase);
      channel[i] = 2 * frac - 1;
    }
  }
  return buffer;
}

/**
 * 微信小程序短波电台音频引擎
 * - 优先使用 wx.createWebAudioContext() + OscillatorNode / BiquadFilterNode
 * - 若设备基础库缺少 OscillatorNode，则自动降级为预合成 PCM AudioBuffer 循环发声
 * - 同时提供 fillSyntheticWaveform() 驱动 Canvas 2D 示波器（规避小程序无 AnalyserNode 限制）
 */
export class MiniProgramRadioAudioEngine {
  private ctx: LooseWebAudioContext | null = null;
  private masterGain: LooseGainNode | null = null;

  private txSource: LooseSourceNode | null = null;
  private txIsOsc = false;
  private txBaseFreq = 680;
  private txGain: LooseGainNode | null = null;

  private rxSource: LooseSourceNode | null = null;
  private rxIsOsc = false;
  private rxBaseFreq = 680;
  private rxGain: LooseGainNode | null = null;

  private noiseSource: LooseSourceNode | null = null;
  private noiseFilter: LooseBiquadFilterNode | null = null;
  private noiseGain: LooseGainNode | null = null;

  private jamSource: LooseSourceNode | null = null;
  private jamGain: LooseGainNode | null = null;

  private qsbTimer: ReturnType<typeof setInterval> | null = null;
  private qsbPhase = 0;
  private wavePhase = 0;

  private params: RadioParams = { ...DEFAULT_PARAMS };
  private powered = false;
  private masterVolume = 0.72;
  private batteryLevel = 100;
  private jammingIntensity = 0;
  private filterBandwidthHz = 1200;
  private keyingActive = false;
  private rxToneActive = false;

  private activePlaybackStop: (() => void) | null = null;

  private canCreateWebAudio(): boolean {
    return (
      typeof wx !== 'undefined' &&
      typeof (wx as unknown as { createWebAudioContext?: () => unknown }).createWebAudioContext ===
        'function'
    );
  }

  init(params?: Partial<RadioParams>): void {
    if (params) {
      this.params = {
        ...this.params,
        ...params,
        baseFreqHz: clamp(params.baseFreqHz ?? this.params.baseFreqHz, 500, 900),
      };
    }

    if (typeof wx !== 'undefined' && typeof wx.setInnerAudioOption === 'function') {
      try {
        wx.setInnerAudioOption({ obeyMuteSwitch: false });
      } catch {
        // Ignore on unsupported clients
      }
    }

    if (!this.canCreateWebAudio()) {
      return;
    }

    if (this.ctx) {
      this.applyParams();
      return;
    }

    try {
      const ctx = (
        wx as unknown as { createWebAudioContext: () => LooseWebAudioContext }
      ).createWebAudioContext();
      this.ctx = ctx;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(ctx.destination);
      this.masterGain = masterGain;

      // TX CW source
      const txGain = ctx.createGain();
      txGain.gain.value = 0;
      txGain.connect(masterGain);
      this.txGain = txGain;

      if (typeof ctx.createOscillator === 'function') {
        const txOsc = ctx.createOscillator();
        txOsc.type = 'sine';
        txOsc.frequency.value = this.getEffectiveTxFreq();
        txOsc.connect(txGain);
        txOsc.start();
        this.txSource = txOsc;
        this.txIsOsc = true;
      } else {
        this.txBaseFreq = 680;
        const txBuf = ctx.createBufferSource();
        txBuf.buffer = createToneBuffer(ctx, this.txBaseFreq, 'sine');
        txBuf.loop = true;
        txBuf.connect(txGain);
        txBuf.start();
        this.txSource = txBuf;
        this.txIsOsc = false;
      }

      // RX CW source
      const rxGain = ctx.createGain();
      rxGain.gain.value = 0;
      rxGain.connect(masterGain);
      this.rxGain = rxGain;

      if (typeof ctx.createOscillator === 'function') {
        const rxOsc = ctx.createOscillator();
        rxOsc.type = 'sine';
        rxOsc.frequency.value = this.params.baseFreqHz;
        rxOsc.connect(rxGain);
        rxOsc.start();
        this.rxSource = rxOsc;
        this.rxIsOsc = true;
      } else {
        this.rxBaseFreq = 680;
        const rxBuf = ctx.createBufferSource();
        rxBuf.buffer = createToneBuffer(ctx, this.rxBaseFreq, 'sine');
        rxBuf.loop = true;
        rxBuf.connect(rxGain);
        rxBuf.start();
        this.rxSource = rxBuf;
        this.rxIsOsc = false;
      }

      // 2s looping shortwave white-noise buffer
      const sampleRate = ctx.sampleRate || 44100;
      const noiseLen = sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, noiseLen, sampleRate);
      const noiseData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLen; i += 1) {
        noiseData[i] = Math.random() * 2 - 1;
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;

      if (typeof ctx.createBiquadFilter === 'function') {
        const noiseFilter = ctx.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 1100;
        noiseFilter.Q.value = this.computeFilterQ(this.filterBandwidthHz);
        noiseSource.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        this.noiseFilter = noiseFilter;
      } else {
        noiseSource.connect(noiseGain);
      }

      noiseGain.connect(masterGain);
      noiseSource.start();
      this.noiseSource = noiseSource;
      this.noiseGain = noiseGain;

      // Enemy jamming buzz source
      const jamGain = ctx.createGain();
      jamGain.gain.value = 0;
      jamGain.connect(masterGain);
      this.jamGain = jamGain;

      if (typeof ctx.createOscillator === 'function') {
        const jamOsc = ctx.createOscillator();
        jamOsc.type = 'sawtooth';
        jamOsc.frequency.value = 165;
        jamOsc.connect(jamGain);
        jamOsc.start();
        this.jamSource = jamOsc;
      } else {
        const jamBuf = ctx.createBufferSource();
        jamBuf.buffer = createToneBuffer(ctx, 165, 'sawtooth');
        jamBuf.loop = true;
        jamBuf.connect(jamGain);
        jamBuf.start();
        this.jamSource = jamBuf;
      }

      this.startQsbLoop();
      this.applyParams();
    } catch {
      // Allow UI & visual practice even if WebAudio fails on a specific device
      this.ctx = null;
    }
  }

  private startQsbLoop(): void {
    if (this.qsbTimer !== null) return;
    this.qsbTimer = setInterval(() => {
      this.qsbPhase = (this.qsbPhase + 0.12) % (Math.PI * 2);
      if (!this.ctx || !this.noiseGain || !this.powered) return;
      const now = this.ctx.currentTime ?? 0;
      const baseNoise = this.params.noiseLevel * 0.24;
      const qsbMod = 1 + Math.sin(this.qsbPhase) * this.params.qsbDepth * 0.45;
      setParamSmooth(this.noiseGain.gain, Math.max(0, baseNoise * qsbMod), now, 0.08);
    }, 80);
  }

  private computeFilterQ(bandwidthHz: number): number {
    const safeBw = clamp(bandwidthHz, 250, 2600);
    return clamp(1100 / safeBw, 0.45, 5.5);
  }

  private getEffectiveTxFreq(): number {
    if (this.batteryLevel < 30) {
      const ratio = clamp(this.batteryLevel / 30, 0, 1);
      const droopFactor = 0.76 + 0.24 * ratio;
      return this.params.baseFreqHz * droopFactor;
    }
    return this.params.baseFreqHz;
  }

  private getBatteryOutputFactor(): number {
    if (this.batteryLevel <= 0) return 0;
    if (this.batteryLevel < 30) {
      return clamp(0.35 + (this.batteryLevel / 30) * 0.65, 0.35, 1);
    }
    return 1;
  }

  private applyParams(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime ?? 0;

    if (this.txSource) {
      const txFreq = this.getEffectiveTxFreq();
      if (this.txIsOsc) {
        setParamSmooth((this.txSource as LooseOscillatorNode).frequency, txFreq, now, 0.025);
      } else if (this.txSource.playbackRate) {
        this.txSource.playbackRate.value = txFreq / this.txBaseFreq;
      }
    }

    if (this.rxSource) {
      if (this.rxIsOsc) {
        setParamSmooth(
          (this.rxSource as LooseOscillatorNode).frequency,
          this.params.baseFreqHz,
          now,
          0.025,
        );
      } else if (this.rxSource.playbackRate) {
        this.rxSource.playbackRate.value = this.params.baseFreqHz / this.rxBaseFreq;
      }
    }

    if (this.noiseFilter) {
      setParamSmooth(this.noiseFilter.Q, this.computeFilterQ(this.filterBandwidthHz), now, 0.04);
    }

    if (this.noiseGain) {
      const targetNoise = this.powered ? this.params.noiseLevel * 0.24 : 0;
      setParamSmooth(this.noiseGain.gain, targetNoise, now, 0.05);
    }

    if (this.jamGain) {
      const targetJam = this.powered ? clamp(this.jammingIntensity, 0, 1) * 0.14 : 0;
      setParamSmooth(this.jamGain.gain, targetJam, now, 0.06);
    }

    if (this.masterGain) {
      setParamSmooth(this.masterGain.gain, this.powered ? this.masterVolume : 0, now, 0.04);
    }
  }

  async powerOn(): Promise<void> {
    if (!this.ctx) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore resume failure
      }
    }
    this.powered = true;
    this.applyParams();
  }

  powerOff(): void {
    this.powered = false;
    this.keyingActive = false;
    this.rxToneActive = false;
    this.stopPlayback();
    this.keyUp();
    this.applyParams();
  }

  isPoweredOn(): boolean {
    return this.powered;
  }

  setParams(params: Partial<RadioParams>): void {
    this.params = {
      ...this.params,
      ...params,
      baseFreqHz: clamp(params.baseFreqHz ?? this.params.baseFreqHz, 500, 900),
      noiseLevel: clamp(params.noiseLevel ?? this.params.noiseLevel, 0, 1),
      qsbDepth: clamp(params.qsbDepth ?? this.params.qsbDepth, 0, 1),
    };
    this.applyParams();
  }

  setFrequencyHz(freqHz: number): void {
    this.params.baseFreqHz = clamp(freqHz, 500, 900);
    this.applyParams();
  }

  setVolume(volume: number): void {
    this.masterVolume = clamp(volume, 0, 1);
    this.applyParams();
  }

  setFilterBandwidthHz(bandwidthHz: number): void {
    this.filterBandwidthHz = clamp(bandwidthHz, 250, 2600);
    this.applyParams();
  }

  setBatteryLevel(level: number): void {
    this.batteryLevel = clamp(level, 0, 100);
    this.applyParams();
    if (this.keyingActive && this.txGain && this.ctx) {
      const target = this.powered ? 0.52 * this.getBatteryOutputFactor() : 0;
      setParamSmooth(this.txGain.gain, target, this.ctx.currentTime ?? 0, 0.015);
    }
  }

  setJammingIntensity(intensity: number): void {
    this.jammingIntensity = clamp(intensity, 0, 1);
    this.applyParams();
  }

  keyDown(): void {
    this.keyingActive = true;
    if (!this.ctx || !this.txGain || !this.powered) return;
    if (this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
      try {
        void this.ctx.resume();
      } catch {
        // Ignore
      }
    }
    const now = this.ctx.currentTime ?? 0;
    const targetGain = 0.52 * this.getBatteryOutputFactor();
    rampParam(this.txGain.gain, targetGain, now, 0.005);
  }

  keyUp(): void {
    this.keyingActive = false;
    if (!this.ctx || !this.txGain) return;
    const now = this.ctx.currentTime ?? 0;
    rampParam(this.txGain.gain, 0, now, 0.008);
  }

  private setRxTone(active: boolean): void {
    this.rxToneActive = active && this.powered;
    if (!this.ctx || !this.rxGain) return;
    const now = this.ctx.currentTime ?? 0;
    if (active && this.powered) {
      rampParam(this.rxGain.gain, 0.46, now, 0.005);
    } else {
      rampParam(this.rxGain.gain, 0, now, 0.008);
    }
  }

  stopPlayback(): void {
    if (this.activePlaybackStop) {
      this.activePlaybackStop();
      this.activePlaybackStop = null;
    }
  }

  playMorseSequence(
    text: string,
    unitMs: number,
    onSymbol?: (info: MorseSymbolEvent) => void,
  ): MorsePlaybackHandle {
    this.stopPlayback();

    const safeUnitMs = clamp(unitMs, 35, 300);
    let stopped = false;
    let timerId: ReturnType<typeof setTimeout> | null = null;
    let resolvePromise: (() => void) | null = null;

    const finish = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
      this.setRxTone(false);
      if (this.activePlaybackStop === stop) {
        this.activePlaybackStop = null;
      }
      if (resolvePromise) {
        const res = resolvePromise;
        resolvePromise = null;
        res();
      }
    };

    const stop = () => {
      if (stopped) return;
      stopped = true;
      finish();
    };

    this.activePlaybackStop = stop;

    interface PlaybackStep {
      charIndex: number;
      char: string;
      symbol: '.' | '-' | 'gap';
      active: boolean;
      durationMs: number;
    }

    const steps: PlaybackStep[] = [];
    const chars = Array.from(text);

    for (let ci = 0; ci < chars.length; ci += 1) {
      const ch = chars[ci];
      if (ch === ' ') {
        steps.push({
          charIndex: ci,
          char: ch,
          symbol: 'gap',
          active: false,
          durationMs: safeUnitMs * 4,
        });
        continue;
      }
      const code = charToMorse(ch);
      if (!code || code === '/') continue;

      for (let si = 0; si < code.length; si += 1) {
        const sym = code[si] === '-' ? '-' : '.';
        steps.push({
          charIndex: ci,
          char: ch,
          symbol: sym,
          active: true,
          durationMs: sym === '-' ? safeUnitMs * 3 : safeUnitMs,
        });
        if (si < code.length - 1) {
          steps.push({
            charIndex: ci,
            char: ch,
            symbol: 'gap',
            active: false,
            durationMs: safeUnitMs,
          });
        }
      }

      if (ci < chars.length - 1 && chars[ci + 1] !== ' ') {
        steps.push({
          charIndex: ci,
          char: ch,
          symbol: 'gap',
          active: false,
          durationMs: safeUnitMs * 3,
        });
      }
    }

    const promise = new Promise<void>((resolve) => {
      resolvePromise = resolve;
      if (steps.length === 0) {
        finish();
        return;
      }

      if (this.ctx && this.ctx.state === 'suspended' && typeof this.ctx.resume === 'function') {
        try {
          void this.ctx.resume();
        } catch {
          // Ignore
        }
      }

      let idx = 0;
      const runNext = () => {
        if (stopped || idx >= steps.length) {
          finish();
          return;
        }
        const step = steps[idx];
        idx += 1;

        this.setRxTone(step.active);
        onSymbol?.({
          charIndex: step.charIndex,
          char: step.char,
          symbol: step.symbol,
          active: step.active,
        });

        timerId = setTimeout(runNext, step.durationMs);
      };

      runNext();
    });

    return { stop, promise };
  }

  /**
   * 为 Canvas 2D 示波器合成实时时域波形（0..255，128 为零线）
   * 规避微信小程序 WebAudioContext 缺失 AnalyserNode 的限制
   */
  fillSyntheticWaveform(target: Uint8Array): void {
    const len = target.length;
    if (!this.powered) {
      target.fill(128);
      return;
    }

    this.wavePhase = (this.wavePhase + 0.55) % (Math.PI * 200);
    const freqCycles = 4 + ((this.params.baseFreqHz - 500) / 400) * 6;
    const carrierActive = this.keyingActive || this.rxToneActive;
    const carrierAmp = this.keyingActive
      ? 0.62 * this.getBatteryOutputFactor()
      : this.rxToneActive
        ? 0.52
        : 0;

    const qsbScale = 0.72 + Math.sin(this.qsbPhase) * this.params.qsbDepth * 0.28;
    const staticAmp = this.params.noiseLevel * 0.34 * qsbScale;
    const jamAmp = this.jammingIntensity * 0.42;

    for (let i = 0; i < len; i += 1) {
      const t = i / len;
      let sample = 0;

      if (carrierActive) {
        sample += Math.sin(t * Math.PI * 2 * freqCycles + this.wavePhase) * carrierAmp;
      }

      if (staticAmp > 0) {
        sample += (Math.random() * 2 - 1) * staticAmp;
      }

      if (jamAmp > 0.02) {
        const jamPhase = (t * 11 + this.wavePhase * 0.35) % 1;
        sample += (jamPhase * 2 - 1) * jamAmp * 0.55;
      }

      const clamped = clamp(sample, -0.98, 0.98);
      target[i] = Math.round(128 + clamped * 118);
    }
  }

  dispose(): void {
    this.powerOff();
    if (this.qsbTimer !== null) {
      clearInterval(this.qsbTimer);
      this.qsbTimer = null;
    }
    const stopNode = (node: LooseSourceNode | null) => {
      if (!node) return;
      try {
        node.stop?.();
        node.disconnect?.();
      } catch {
        // Ignore already stopped
      }
    };

    stopNode(this.txSource);
    stopNode(this.rxSource);
    stopNode(this.noiseSource);
    stopNode(this.jamSource);

    this.txGain?.disconnect?.();
    this.rxGain?.disconnect?.();
    this.noiseFilter?.disconnect?.();
    this.noiseGain?.disconnect?.();
    this.jamGain?.disconnect?.();
    this.masterGain?.disconnect?.();

    if (this.ctx && typeof this.ctx.close === 'function') {
      try {
        void this.ctx.close();
      } catch {
        // Ignore
      }
    }

    this.ctx = null;
    this.masterGain = null;
    this.txSource = null;
    this.txGain = null;
    this.rxSource = null;
    this.rxGain = null;
    this.noiseSource = null;
    this.noiseFilter = null;
    this.noiseGain = null;
    this.jamSource = null;
    this.jamGain = null;
  }
}

export const radioAudioEngine = new MiniProgramRadioAudioEngine();
