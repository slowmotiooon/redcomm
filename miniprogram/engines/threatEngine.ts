import type { Difficulty, MissionConfig, ThreatState } from '../types/index';

export const DEFAULT_FILTER_BANDWIDTH_HZ = 1200;
export const MIN_FILTER_BANDWIDTH_HZ = 300;
export const MAX_FILTER_BANDWIDTH_HZ = 2400;
export const OPTIMAL_FILTER_BANDWIDTH_HZ = 650;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function computeSnr(
  currentFreqMhz: number,
  clearFreqMhz: number,
  jammingFreqMhz: number,
  filterBandwidthHz: number,
): number {
  const distToClear = Math.abs(currentFreqMhz - clearFreqMhz);
  const distToJam = Math.abs(currentFreqMhz - jammingFreqMhz);

  const clearScore = Math.exp(-((distToClear / 0.055) ** 2));
  const jamPenalty = Math.exp(-((distToJam / 0.05) ** 2)) * 0.72;

  let bwScore = 1;
  if (filterBandwidthHz > 900) {
    bwScore = clamp(1 - ((filterBandwidthHz - 900) / 1500) * 0.42, 0.52, 1);
  } else if (filterBandwidthHz < 600) {
    bwScore = clamp(1 - ((600 - filterBandwidthHz) / 300) * 0.14, 0.82, 1);
  }

  const raw = clearScore * bwScore - jamPenalty;
  return round(clamp(raw, 0.05, 0.99), 3);
}

export function createInitialThreatState(
  mission: MissionConfig,
  difficulty: Difficulty = 'immersive',
): ThreatState {
  const mech = mission.mechanics;
  const freqMin = mech.freqMinMhz ?? 7.0;
  const freqMax = mech.freqMaxMhz ?? 7.3;
  const jammingFreq = mech.jammingFreqMhz ?? 7.12;
  const clearFreq = mech.clearFreqMhz ?? 7.24;

  const initialFreq =
    mission.mode === 'transmit_jamming'
      ? round(clamp(jammingFreq + 0.02, freqMin, freqMax), 3)
      : round((freqMin + freqMax) / 2, 3);

  const initialBandwidth =
    mission.mode === 'transmit_jamming'
      ? difficulty === 'pro'
        ? 1800
        : 1400
      : DEFAULT_FILTER_BANDWIDTH_HZ;

  const snrThreshold = mech.snrThreshold ?? 0.68;
  const snr =
    mission.mode === 'transmit_jamming'
      ? computeSnr(initialFreq, clearFreq, jammingFreq, initialBandwidth)
      : 0.95;

  return {
    timeRemainingSec: mech.timeLimitSec,
    elapsedSec: 0,
    battery: 100,
    powerOutages: 0,
    crankCount: 0,
    currentFreqMhz: initialFreq,
    filterBandwidthHz: initialBandwidth,
    jammingFreqMhz: jammingFreq,
    clearFreqMhz: clearFreq,
    snr,
    signalLocked: mission.mode === 'transmit_jamming' ? snr >= snrThreshold : true,
    exposure: 0,
    maxExposure: 0,
    status: 'idle',
    failReason: undefined,
  };
}

export function tickThreatState(
  state: ThreatState,
  mission: MissionConfig,
  difficulty: Difficulty,
  dtSec: number,
  isKeying: boolean,
): ThreatState {
  if (state.status === 'victory' || state.status === 'failed') {
    return state;
  }

  const safeDt = Math.max(0, Number.isFinite(dtSec) ? dtSec : 0);
  if (safeDt === 0 && state.status === 'running') {
    return state;
  }

  const mech = mission.mechanics;
  const nextElapsed = round(state.elapsedSec + safeDt, 3);
  const nextRemaining = round(Math.max(0, state.timeRemainingSec - safeDt), 3);

  let battery = state.battery;
  let powerOutages = state.powerOutages;
  let clearFreqMhz = state.clearFreqMhz;
  let snr = state.snr;
  let signalLocked = state.signalLocked;
  let exposure = state.exposure;
  let maxExposure = state.maxExposure;
  let status: ThreatState['status'] = 'running';
  let failReason: string | undefined;

  if (mission.mode === 'transmit_power') {
    const activeDrain = mech.batteryDrainPerSec ?? 16;
    const idleDrain = mech.batteryIdleDrainPerSec ?? 2.2;
    const difficultyMultiplier = difficulty === 'pro' ? 1.2 : 1.0;
    const drainRate = (isKeying ? activeDrain : idleDrain) * difficultyMultiplier;

    const prevBattery = battery;
    battery = round(clamp(battery - drainRate * safeDt, 0, 100), 2);
    if (prevBattery > 0 && battery <= 0) {
      powerOutages += 1;
    }
  } else if (mission.mode === 'transmit_jamming') {
    const freqMin = mech.freqMinMhz ?? 7.0;
    const freqMax = mech.freqMaxMhz ?? 7.3;
    const baseClear = mech.clearFreqMhz ?? 7.24;
    const snrThreshold = mech.snrThreshold ?? 0.68;

    if (difficulty === 'pro') {
      const drift = Math.sin(nextElapsed * 0.22) * 0.032;
      clearFreqMhz = round(clamp(baseClear + drift, freqMin + 0.04, freqMax - 0.04), 3);
    }

    snr = computeSnr(
      state.currentFreqMhz,
      clearFreqMhz,
      state.jammingFreqMhz,
      state.filterBandwidthHz,
    );
    signalLocked = snr >= snrThreshold;
  } else if (mission.mode === 'transmit_stealth') {
    const riseBase = mech.exposureRisePerSec ?? 11.5;
    const coolBase = mech.exposureCoolPerSec ?? 6.5;
    const riseRate = riseBase * (difficulty === 'pro' ? 1.35 : 1.0);

    if (isKeying) {
      exposure = round(clamp(exposure + riseRate * safeDt, 0, 100), 2);
    } else {
      exposure = round(clamp(exposure - coolBase * safeDt, 0, 100), 2);
    }
    maxExposure = Math.max(maxExposure, exposure);

    if (exposure >= 100) {
      status = 'failed';
      failReason = '敌军测向车已锁定电台方位，信号被迫中断';
    }
  }

  if (status === 'running' && nextRemaining <= 0) {
    status = 'failed';
    failReason = '任务超时，未能按时送出全部密电';
  }

  return {
    ...state,
    elapsedSec: nextElapsed,
    timeRemainingSec: nextRemaining,
    battery,
    powerOutages,
    clearFreqMhz,
    snr,
    signalLocked,
    exposure,
    maxExposure,
    status,
    failReason,
  };
}

export function applyHandCrank(state: ThreatState, mission: MissionConfig): ThreatState {
  if (state.status === 'victory' || state.status === 'failed') {
    return state;
  }
  const charge = mission.mechanics.crankChargePerTap ?? 18;
  return {
    ...state,
    battery: round(clamp(state.battery + charge, 0, 100), 2),
    crankCount: state.crankCount + 1,
    status: state.status === 'idle' ? 'running' : state.status,
  };
}

export function setTuning(
  state: ThreatState,
  mission: MissionConfig,
  freqMhz: number,
  filterBandwidthHz: number,
): ThreatState {
  const mech = mission.mechanics;
  const freqMin = mech.freqMinMhz ?? 7.0;
  const freqMax = mech.freqMaxMhz ?? 7.3;
  const snrThreshold = mech.snrThreshold ?? 0.68;

  const clampedFreq = round(clamp(freqMhz, freqMin, freqMax), 3);
  const clampedBw = Math.round(
    clamp(filterBandwidthHz, MIN_FILTER_BANDWIDTH_HZ, MAX_FILTER_BANDWIDTH_HZ),
  );

  const snr =
    mission.mode === 'transmit_jamming'
      ? computeSnr(clampedFreq, state.clearFreqMhz, state.jammingFreqMhz, clampedBw)
      : state.snr;

  const signalLocked = mission.mode === 'transmit_jamming' ? snr >= snrThreshold : true;

  return {
    ...state,
    currentFreqMhz: clampedFreq,
    filterBandwidthHz: clampedBw,
    snr,
    signalLocked,
  };
}

export function computeJammingIntensity(state: ThreatState): number {
  const distToJam = Math.abs(state.currentFreqMhz - state.jammingFreqMhz);
  const proximity = Math.exp(-((distToJam / 0.06) ** 2));
  const bwFactor = clamp((state.filterBandwidthHz - 300) / 1800, 0.2, 1.0);
  return round(clamp(proximity * 0.75 + (1 - state.snr) * 0.25 * bwFactor, 0, 1), 3);
}
