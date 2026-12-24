import type { RadioParams } from '../types';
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

function isBrowserAudioAvailable(): boolean {
  return (
    typeof window !== 'undefined' &&
    (typeof window.AudioContext !== 'undefined' ||
      typeof (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext !== 'undefined')
  );
}

function getAudioContextConstructor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export class RadioAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  // 主发报 (TX) 等幅报振荡器
  private txOsc: OscillatorNode | null = null;
  private txGain: GainNode | null = null;

  // 接收 (RX) 来报振荡器
  private rxOsc: OscillatorNode | null = null;
  private rxGain: GainNode | null = null;

  // 短波底噪 + QSB 衰落 LFO
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private qsbLfo: OscillatorNode | null = null;
  private qsbGain: GainNode | null = null;

  // 敌台强阻塞干扰层
  private jamOsc: OscillatorNode | null = null;
  private jamNoiseSource: AudioBufferSourceNode | null = null;
  private jamFilter: BiquadFilterNode | null = null;
  private jamGain: GainNode | null = null;

  private params: RadioParams = { ...DEFAULT_PARAMS };
  private powered = false;
  private masterVolume = 0.72;
  private batteryLevel = 100;
  private jammingIntensity = 0;
  private filterBandwidthHz = 1200;
  private keyingActive = false;

  private activePlaybackStop: (() => void) | null = null;

  init(params?: Partial<RadioParams>): void {
    if (params) {
      this.params = {
        ...this.params,
        ...params,
        baseFreqHz: clamp(params.baseFreqHz ?? this.params.baseFreqHz, 500, 900),
      };
    }

    if (!isBrowserAudioAvailable()) {
      return;
    }

    if (this.ctx) {
      this.applyParams();
      return;
    }

    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;

    // Master bus -> Analyser -> destination
    const masterGain = ctx.createGain();
    masterGain.gain.value = 0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.75;

    masterGain.connect(analyser);
    analyser.connect(ctx.destination);

    this.masterGain = masterGain;
    this.analyser = analyser;

    // TX CW oscillator
    const txOsc = ctx.createOscillator();
    txOsc.type = 'sine';
    txOsc.frequency.value = this.getEffectiveTxFreq();
    const txGain = ctx.createGain();
    txGain.gain.value = 0;
    txOsc.connect(txGain);
    txGain.connect(masterGain);
    txOsc.start();
    this.txOsc = txOsc;
    this.txGain = txGain;

    // RX CW oscillator (separate for incoming Morse playback)
    const rxOsc = ctx.createOscillator();
    rxOsc.type = 'sine';
    rxOsc.frequency.value = this.params.baseFreqHz;
    const rxGain = ctx.createGain();
    rxGain.gain.value = 0;
    rxOsc.connect(rxGain);
    rxGain.connect(masterGain);
    rxOsc.start();
    this.rxOsc = rxOsc;
    this.rxGain = rxGain;

    // 2s looping white noise buffer
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    // Atmospheric shortwave static
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = noiseBuffer;
    noiseSource.loop = true;

    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1100;
    noiseFilter.Q.value = this.computeFilterQ(this.filterBandwidthHz);

    const noiseGain = ctx.createGain();
    noiseGain.gain.value = this.params.noiseLevel * 0.35;

    // QSB 0.25Hz sinusoidal fading LFO modulating atmospheric noise gain
    const qsbLfo = ctx.createOscillator();
    qsbLfo.type = 'sine';
    qsbLfo.frequency.value = 0.25;
    const qsbGain = ctx.createGain();
    qsbGain.gain.value = this.params.noiseLevel * this.params.qsbDepth * 0.28;
    qsbLfo.connect(qsbGain);
    qsbGain.connect(noiseGain.gain);
    qsbLfo.start();

    noiseSource.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(masterGain);
    noiseSource.start();

    this.noiseSource = noiseSource;
    this.noiseFilter = noiseFilter;
    this.noiseGain = noiseGain;
    this.qsbLfo = qsbLfo;
    this.qsbGain = qsbGain;

    // Enemy barrage jamming layer (sawtooth buzz + filtered noise)
    const jamOsc = ctx.createOscillator();
    jamOsc.type = 'sawtooth';
    jamOsc.frequency.value = 165;

    const jamNoiseSource = ctx.createBufferSource();
    jamNoiseSource.buffer = noiseBuffer;
    jamNoiseSource.loop = true;

    const jamFilter = ctx.createBiquadFilter();
    jamFilter.type = 'bandpass';
    jamFilter.frequency.value = 950;
    jamFilter.Q.value = 1.6;

    const jamGain = ctx.createGain();
    jamGain.gain.value = 0;

    const jamOscScale = ctx.createGain();
    jamOscScale.gain.value = 0.32;
    jamOsc.connect(jamOscScale);
    jamOscScale.connect(jamFilter);
    jamNoiseSource.connect(jamFilter);
    jamFilter.connect(jamGain);
    jamGain.connect(masterGain);

    jamOsc.start();
    jamNoiseSource.start();

    this.jamOsc = jamOsc;
    this.jamNoiseSource = jamNoiseSource;
    this.jamFilter = jamFilter;
    this.jamGain = jamGain;

    this.applyParams();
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
    const now = this.ctx.currentTime;

    if (this.txOsc) {
      this.txOsc.frequency.setTargetAtTime(this.getEffectiveTxFreq(), now, 0.025);
    }
    if (this.rxOsc) {
      this.rxOsc.frequency.setTargetAtTime(this.params.baseFreqHz, now, 0.025);
    }
    if (this.noiseFilter) {
      this.noiseFilter.Q.setTargetAtTime(this.computeFilterQ(this.filterBandwidthHz), now, 0.04);
    }
    if (this.noiseGain) {
      const targetNoise = this.powered ? this.params.noiseLevel * 0.35 : 0;
      this.noiseGain.gain.setTargetAtTime(targetNoise, now, 0.05);
    }
    if (this.qsbGain) {
      const targetQsb = this.powered
        ? this.params.noiseLevel * this.params.qsbDepth * 0.28
        : 0;
      this.qsbGain.gain.setTargetAtTime(targetQsb, now, 0.05);
    }
    if (this.jamGain) {
      const targetJam = this.powered ? clamp(this.jammingIntensity, 0, 1) * 0.28 : 0;
      this.jamGain.gain.setTargetAtTime(targetJam, now, 0.06);
    }
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.powered ? this.masterVolume : 0,
        now,
        0.04,
      );
    }
  }

  async powerOn(): Promise<void> {
    if (!this.ctx) {
      this.init();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore autoplay rejection until user gesture
      }
    }
    this.powered = true;
    this.applyParams();
  }

  powerOff(): void {
    this.powered = false;
    this.keyingActive = false;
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
    if (this.ctx && this.txOsc) {
      this.txOsc.frequency.setTargetAtTime(this.getEffectiveTxFreq(), this.ctx.currentTime, 0.03);
    }
    if (this.keyingActive && this.txGain && this.ctx) {
      const target = this.powered ? 0.52 * this.getBatteryOutputFactor() : 0;
      this.txGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }
  }

  setJammingIntensity(intensity: number): void {
    this.jammingIntensity = clamp(intensity, 0, 1);
    this.applyParams();
  }

  /**
   * 无爆音电键按下：5ms 线性爬升
   */
  keyDown(): void {
    this.keyingActive = true;
    if (!this.ctx || !this.txGain || !this.powered) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    const now = this.ctx.currentTime;
    const targetGain = 0.52 * this.getBatteryOutputFactor();
    this.txGain.gain.cancelScheduledValues(now);
    this.txGain.gain.setValueAtTime(this.txGain.gain.value, now);
    this.txGain.gain.linearRampToValueAtTime(targetGain, now + 0.005);
  }

  /**
   * 无爆音电键抬起：8ms 线性衰减至 0
   */
  keyUp(): void {
    this.keyingActive = false;
    if (!this.ctx || !this.txGain) return;
    const now = this.ctx.currentTime;
    this.txGain.gain.cancelScheduledValues(now);
    this.txGain.gain.setValueAtTime(this.txGain.gain.value, now);
    this.txGain.gain.linearRampToValueAtTime(0, now + 0.008);
  }

  private setRxTone(active: boolean): void {
    if (!this.ctx || !this.rxGain) return;
    const now = this.ctx.currentTime;
    this.rxGain.gain.cancelScheduledValues(now);
    this.rxGain.gain.setValueAtTime(this.rxGain.gain.value, now);
    if (active && this.powered) {
      this.rxGain.gain.linearRampToValueAtTime(0.46, now + 0.005);
    } else {
      this.rxGain.gain.linearRampToValueAtTime(0, now + 0.008);
    }
  }

  stopPlayback(): void {
    if (this.activePlaybackStop) {
      this.activePlaybackStop();
      this.activePlaybackStop = null;
    }
  }

  /**
   * 播放来报摩尔斯电码序列（用于任务一及自由试听）
   */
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

    // 预构建时间步队列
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

      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => undefined);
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

  getWaveformData(targetArray: Uint8Array): void {
    if (!this.analyser) {
      targetArray.fill(128);
      return;
    }
    this.analyser.getByteTimeDomainData(targetArray as Uint8Array<ArrayBuffer>);
  }

  getFrequencyData(targetArray: Uint8Array): void {
    if (!this.analyser) {
      targetArray.fill(0);
      return;
    }
    this.analyser.getByteFrequencyData(targetArray as Uint8Array<ArrayBuffer>);
  }

  dispose(): void {
    this.powerOff();
    const stopNode = (node: OscillatorNode | AudioBufferSourceNode | null) => {
      if (!node) return;
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    };

    stopNode(this.txOsc);
    stopNode(this.rxOsc);
    stopNode(this.noiseSource);
    stopNode(this.qsbLfo);
    stopNode(this.jamOsc);
    stopNode(this.jamNoiseSource);

    this.txGain?.disconnect();
    this.rxGain?.disconnect();
    this.noiseFilter?.disconnect();
    this.noiseGain?.disconnect();
    this.qsbGain?.disconnect();
    this.jamFilter?.disconnect();
    this.jamGain?.disconnect();
    this.masterGain?.disconnect();
    this.analyser?.disconnect();

    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
    }

    this.ctx = null;
    this.masterGain = null;
    this.analyser = null;
    this.txOsc = null;
    this.txGain = null;
    this.rxOsc = null;
    this.rxGain = null;
    this.noiseSource = null;
    this.noiseFilter = null;
    this.noiseGain = null;
    this.qsbLfo = null;
    this.qsbGain = null;
    this.jamOsc = null;
    this.jamNoiseSource = null;
    this.jamFilter = null;
    this.jamGain = null;
  }
}

export const radioAudioEngine = new RadioAudioEngine();
