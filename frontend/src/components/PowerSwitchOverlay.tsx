import { ArrowLeft, Power, VolumeX } from 'lucide-react';
import { useState } from 'react';
import type { MissionConfig } from '../types';

interface Props {
  mission: MissionConfig | null;
  onBack: () => void;
  onPowerOn: (muted: boolean) => Promise<void>;
}

export function PowerSwitchOverlay({ mission, onBack, onPowerOn }: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function start(muted: boolean) {
    setBusy(true);
    try {
      await onPowerOn(muted);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      className="brief"
      aria-labelledby="brief-title"
      onCancel={onBack}
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
    >
      <div className={mission ? 'print scene-' + mission.order : 'practice-print'} />
      <div className="brief-body">
        <div className="kicker">
          {mission ? mission.date + '　' + mission.location : '短波电台 · 自由练习'}
        </div>
        <h2 id="brief-title">{mission?.title ?? '自由发报与中文明码'}</h2>
        <p>
          {mission?.briefing ??
            '输入练习词或查找汉字对应的电码。按住空格键或屏幕电键，短按发点，长按发划。'}
        </p>
        {error && <p role="alert">无法启动电台，请检查浏览器音频权限后重试。</p>}
        <div className="cta">
          <button className="primary" disabled={busy} onClick={() => void start(false)}>
            <Power size={17} />
            开启电台
          </button>
          <button disabled={busy} onClick={() => void start(true)}>
            <VolumeX size={17} />
            静音体验
          </button>
        </div>
        <button className="return" disabled={busy} onClick={onBack}>
          <ArrowLeft size={15} />
          返回历史航线
        </button>
      </div>
    </dialog>
  );
}
