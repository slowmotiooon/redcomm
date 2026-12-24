import {
  ArrowRight,
  AudioLines,
  CheckCircle2,
  Headphones,
  Radio,
  Shield,
  Star,
  Waves,
  Zap,
} from 'lucide-react';
import type { MissionConfig } from '../types';

interface HomeProps {
  missions: MissionConfig[];
  completedMissions: string[];
  onStartMission: (missionId: string) => void;
  onStartFreePractice: () => void;
}

const scenes = {
  receive_only: [Headphones, '听音抄报', '龙冈'],
  transmit_power: [Zap, '手摇发电', '黔北'],
  transmit_jamming: [Waves, '调谐抗扰', '延安'],
  transmit_stealth: [Shield, '隐蔽发报', '上海'],
} as const;

export function Home({
  missions,
  completedMissions,
  onStartMission,
  onStartFreePractice,
}: HomeProps) {
  const pending = missions.filter((m) => !completedMissions.includes(m.id));
  const next = pending[0] ?? missions[0];
  const done = missions.length - pending.length;
  return (
    <>
      <section className="poster">
        <div className="wrap">
          <div className="kicker">
            1919 — 1949 <span /> 革命通信史
          </div>
          <h1>
            永不消逝的<em>电波</em>
          </h1>
          <p>
            从龙冈的半部电台，到上海的秘密阁楼。
            <br />
            化身报务员，用摩尔斯电码重走红色通信之路。
          </p>
          <div className="cta">
            {next && (
              <button className="primary" onClick={() => onStartMission(next.id)}>
                <Radio size={20} />
                {!pending.length ? '重新体验' : done ? '继续体验' : '开始体验'}
                <ArrowRight size={18} />
              </button>
            )}
            <button onClick={onStartFreePractice}>
              <AudioLines size={19} />
              自由发报
            </button>
          </div>
        </div>
      </section>
      <section className="wrap route">
        <div className="route-head">
          <Star size={23} fill="currentColor" />
          <h2>历史航线</h2>
          <span className="rule" />
          <span>通关进度</span>
          <b>
            {done} / {missions.length}
          </b>
          <div className="segments">
            {missions.map((m) => (
              <i key={m.id} className={completedMissions.includes(m.id) ? 'filled' : ''} />
            ))}
          </div>
        </div>
        <div className="missions">
          {missions.map((m) => {
            const [Icon, action, place] = scenes[m.mode];
            const complete = completedMissions.includes(m.id);
            return (
              <button key={m.id} className="scene" onClick={() => onStartMission(m.id)}>
                <div className={'print scene-' + m.order}>
                  <span>
                    {m.date.slice(0, 4)} · {place}
                  </span>
                </div>
                <div className="caption">
                  <div>
                    <h3>{m.title}</h3>
                    <span>
                      <Icon size={16} />
                      {action}
                      {complete && (
                        <strong>
                          <CheckCircle2 size={14} />
                          已通关
                        </strong>
                      )}
                    </span>
                  </div>
                  <ArrowRight size={21} />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </>
  );
}
