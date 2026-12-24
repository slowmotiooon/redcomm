import { Clock, Zap, Radio, BatteryCharging, Eye } from 'lucide-react';
import { MIN_FILTER_BANDWIDTH_HZ, MAX_FILTER_BANDWIDTH_HZ } from '../engines/threatEngine';
import type { RadioConsoleProps } from './RadioConsole';

export function MissionHUD({
  mission,
  threatState: t,
  difficulty,
  onHandCrank,
  onChangeTuning,
  crankSpinKey,
}: RadioConsoleProps) {
  const time = Math.ceil(t?.timeRemainingSec ?? 0);
  const timer = [Math.floor(time / 60), time % 60].map((v) => String(v).padStart(2, '0')).join(':');
  const rx = mission?.mode === 'receive_only';
  const power = mission?.mode === 'transmit_power';
  const jam = mission?.mode === 'transmit_jamming';
  const stealth = mission?.mode === 'transmit_stealth';
  const level = Math.round((power ? t?.battery : t?.exposure) ?? 0);
  return (
    <>
      <div className="station-row heading">
        <h2>
          <Radio size={21} />
          {rx ? '听音抄报' : mission ? '电键发报' : '自由发报'}
        </h2>
        {mission && (
          <div className={'countdown ' + (time <= 20 ? 'urgent' : '')}>
            <span>
              {t?.status === 'idle' ? '待开始' : t?.status === 'running' ? '剩余时间' : '已结束'}
            </span>
            <Clock size={16} />
            {timer}
          </div>
        )}
      </div>
      {(power || stealth) && t && (
        <div className="special">
          <div className="grow">
            <div className="station-row">
              <b>
                {power ? <BatteryCharging size={16} /> : <Eye size={16} />}
                {power ? '电池电量' : '暴露度'} {level}%
              </b>
              <span>
                {power
                  ? '每次 +' + mission.mechanics.crankChargePerTap + '%'
                  : level >= 70
                    ? '危险，请暂停拍发'
                    : '松开电键可降低暴露度'}
              </span>
            </div>
            <div className="meter">
              <i style={{ width: level + '%' }} />
            </div>
          </div>
          {power && (
            <button onClick={onHandCrank} className="solid">
              <Zap
                key={crankSpinKey}
                size={16}
                className={crankSpinKey ? 'animate-crank-once' : ''}
              />
              手摇发电 <kbd>R</kbd>
            </button>
          )}
        </div>
      )}
      {jam && t && (
        <div className="special tuning">
          <label>
            调谐频率　<b>{t.currentFreqMhz.toFixed(3)} MHz</b>
            <input
              type="range"
              aria-label="调谐频率"
              min={mission.mechanics.freqMinMhz ?? 7}
              max={mission.mechanics.freqMaxMhz ?? 7.3}
              step={0.005}
              value={t.currentFreqMhz}
              onChange={(e) => onChangeTuning(+e.target.value, t.filterBandwidthHz)}
            />
          </label>
          <label>
            滤波带宽　<b>{t.filterBandwidthHz} Hz</b>
            <input
              type="range"
              aria-label="滤波带宽"
              min={MIN_FILTER_BANDWIDTH_HZ}
              max={MAX_FILTER_BANDWIDTH_HZ}
              step={25}
              value={t.filterBandwidthHz}
              onChange={(e) => onChangeTuning(t.currentFreqMhz, +e.target.value)}
            />
          </label>
          <b>
            {t.signalLocked
              ? '已锁定，可以拍发'
              : difficulty === 'immersive'
                ? '调至 ' + t.clearFreqMhz.toFixed(2) + ' MHz，带宽 600–900 Hz'
                : '请先锁定信道'}
          </b>
        </div>
      )}
    </>
  );
}
