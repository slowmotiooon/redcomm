import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Cpu,
  Headphones,
  Radio,
  ShieldAlert,
  Sparkles,
  Waves,
  Zap,
} from 'lucide-react';
import type { MissionConfig } from '../types';

interface HomeProps {
  missions: MissionConfig[];
  completedMissions: string[];
  onStartMission: (missionId: string) => void;
  onStartFreePractice: () => void;
  onOpenArchive: () => void;
}

const MECHANIC_META: Record<
  MissionConfig['mode'],
  { label: string; badgeCls: string; icon: typeof Radio }
> = {
  receive_only: {
    label: '只收不发',
    badgeCls: 'border-[#39ff88]/45 bg-[#0f2416] text-[#39ff88]',
    icon: Headphones,
  },
  transmit_power: {
    label: '手摇发电',
    badgeCls: 'border-[#f5b942]/45 bg-[#261f10] text-[#f5b942]',
    icon: Zap,
  },
  transmit_jamming: {
    label: '抗干扰调谐',
    badgeCls: 'border-[#67c1ff]/45 bg-[#11212c] text-[#80d0ff]',
    icon: Waves,
  },
  transmit_stealth: {
    label: '躲避测向车',
    badgeCls: 'border-[#d64545]/55 bg-[#2b1414] text-[#ff8888]',
    icon: ShieldAlert,
  },
};

export function Home({
  missions,
  completedMissions,
  onStartMission,
  onStartFreePractice,
  onOpenArchive,
}: HomeProps) {
  const firstMission = missions[0];
  const progressPct =
    missions.length > 0 ? Math.round((completedMissions.length / missions.length) * 100) : 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-6 sm:py-10 space-y-10">
      {/* Hero Banner */}
      <section className="chassis-panel-brass rivet-corner rounded-2xl p-6 sm:p-10 relative overflow-hidden">
        {/* Decorative Radio Waves SVG */}
        <svg
          viewBox="0 0 500 320"
          className="pointer-events-none absolute -right-16 -top-12 h-[340px] w-[500px] opacity-[0.11]"
          aria-hidden="true"
        >
          <circle cx="380" cy="160" r="55" fill="none" stroke="#39ff88" strokeWidth="2" />
          <circle cx="380" cy="160" r="105" fill="none" stroke="#d99b26" strokeWidth="1.5" />
          <circle cx="380" cy="160" r="160" fill="none" stroke="#39ff88" strokeWidth="1.2" />
          <circle cx="380" cy="160" r="220" fill="none" stroke="#d99b26" strokeWidth="1" />
        </svg>

        <div className="relative z-10 max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#d99b26]/50 bg-[#251e10] px-3 py-1 text-[11px] font-radio tracking-widest text-[#f5b942]">
            <span className="h-2 w-2 rounded-full bg-[#39ff88] shadow-[0_0_8px_#39ff88]" />
            1919 — 1949 · 新民主主义革命红色通信数字体验
          </div>

          <h1 className="font-history text-3xl sm:text-5xl font-bold tracking-wider text-[#f2e8cf] leading-tight">
            《永不消逝的电波》
          </h1>

          <p className="font-history text-base sm:text-xl text-[#d99b26] tracking-wide">
            新民主主义革命红色电台仿真与 AI 沉浸式实训平台（1919—1949）
          </p>

          <p className="text-sm sm:text-[15px] text-[#b8c4b5] leading-7 max-w-2xl">
            握紧黄铜电键，穿越龙冈“半部电台”、长征手摇发电机、延安窑洞 XNCR 呼号与上海隐蔽战线阁楼。
            在实时合成的短波底噪、QSB 衰落与 CRT 示波器波形中，亲手拍发改变历史进程的红色电波。
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            {firstMission && (
              <button
                type="button"
                onClick={() => onStartMission(firstMission.id)}
                className="brass-button rounded-xl px-5 py-3 text-sm font-bold flex items-center gap-2 cursor-pointer"
              >
                <Radio className="h-4 w-4" />
                从第一关起航（龙冈半部电台）
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onStartFreePractice}
              className="rounded-xl border border-[#39ff88]/45 bg-[#102418] hover:bg-[#173322] px-4 py-3 text-sm font-medium text-[#39ff88] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              进入自由发报与中文明码台
            </button>

            <button
              type="button"
              onClick={onOpenArchive}
              className="rounded-xl border border-[#3f5245] bg-[#19231c] hover:bg-[#233127] px-4 py-3 text-sm font-medium text-[#eae3d2] flex items-center gap-2 cursor-pointer transition-colors"
            >
              <BookOpen className="h-4 w-4 text-[#d99b26]" />
              浏览红色通信史料库
            </button>
          </div>
        </div>
      </section>

      {/* Interactive 4-Stage Historical Timeline */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-history text-2xl font-bold text-[#f2e8cf] tracking-wide">
              四段烽火电波航线（1930 — 1948）
            </h2>
            <p className="text-xs sm:text-sm text-[#9ba898] mt-1">
              选择任意历史节点接入对应短波电台，解锁专属通信机制与关联党史档案。
            </p>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-[#2e3d33] bg-[#141c16] px-3 py-1.5 text-xs">
            <Award className="h-4 w-4 text-[#f5b942]" />
            <span className="text-[#a9b6a7]">通关进度</span>
            <span className="font-radio font-bold text-[#39ff88]">
              {completedMissions.length}/{missions.length} ({progressPct}%)
            </span>
          </div>
        </div>

        <div className="relative">
          {/* Desktop timeline connecting brass rail */}
          <div
            className="hidden lg:block absolute top-11 left-12 right-12 h-0.5 bg-gradient-to-r from-[#d99b26]/30 via-[#d99b26]/70 to-[#39ff88]/50"
            aria-hidden="true"
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {missions.map((mission) => {
              const completed = completedMissions.includes(mission.id);
              const meta = MECHANIC_META[mission.mode];
              const Icon = meta.icon;

              return (
                <article
                  key={mission.id}
                  className={`chassis-panel rounded-xl p-5 flex flex-col justify-between gap-4 transition-all hover:-translate-y-1 hover:border-[#d99b26]/65 ${
                    completed ? 'border-[#39ff88]/45 shadow-[0_0_24px_rgba(57,255,136,0.08)]' : ''
                  }`}
                >
                  <div className="space-y-3">
                    {/* Year Node + Status */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d99b26]/55 bg-[#251f11] px-2.5 py-0.5 font-radio text-xs font-bold text-[#f5b942]">
                        0{mission.order} · {mission.date}
                      </span>
                      {completed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#112a1a] px-2 py-0.5 text-[10px] font-medium text-[#39ff88]">
                          <CheckCircle2 className="h-3 w-3" />
                          已通关
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-history text-xl font-bold text-[#f2e8cf]">
                        {mission.title}
                      </h3>
                      <p className="text-xs text-[#d99b26] mt-0.5">
                        {mission.location} · {mission.subtitle}
                      </p>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium ${meta.badgeCls}`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      核心机制：{meta.label}
                    </span>

                    <p className="text-xs text-[#a8b6a6] leading-relaxed line-clamp-3">
                      {mission.briefing}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[#2c3b30] flex items-center justify-between gap-2">
                    <span className="font-radio text-[11px] text-[#839481]">
                      呼号: <strong className="text-[#e6dcc6]">{mission.mode === 'receive_only' ? '••••••' : mission.targetMessage}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => onStartMission(mission.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-all ${
                        completed
                          ? 'border border-[#39ff88]/45 bg-[#122a1b] text-[#39ff88] hover:bg-[#193b25]'
                          : 'brass-button'
                      }`}
                    >
                      {completed ? '再次挑战' : '接入电台'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* Feature Highlights Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="chassis-panel rounded-xl p-5 space-y-2.5">
          <div className="h-10 w-10 rounded-lg border border-[#39ff88]/35 bg-[#0f2416] flex items-center justify-center text-[#39ff88]">
            <Waves className="h-5 w-5" />
          </div>
          <h3 className="font-history text-lg font-bold text-[#f2e8cf]">
            Web Audio 物理级短波仿真
          </h3>
          <p className="text-xs sm:text-sm text-[#9fb09d] leading-relaxed">
            纯浏览器实时合成无爆音 CW 侧音、0.25Hz QSB 信号衰落、带通滤波敌台阻塞干扰，
            并驱动 60fps CRT 荧光绿示波器与低压音调下坠效应。
          </p>
        </div>

        <div className="chassis-panel rounded-xl p-5 space-y-2.5">
          <div className="h-10 w-10 rounded-lg border border-[#d99b26]/45 bg-[#251e10] flex items-center justify-center text-[#f5b942]">
            <Cpu className="h-5 w-5" />
          </div>
          <h3 className="font-history text-lg font-bold text-[#f2e8cf]">
            遥测驱动 AI 报务教官
          </h3>
          <p className="text-xs sm:text-sm text-[#9fb09d] leading-relaxed">
            毫秒级采集每次按键的点划比、WPM 速率与易混字符明细，生成针对性诊断处方；
            支持一键载入靶向强化词，离线也可平滑切换规则评估引擎。
          </p>
        </div>

        <div className="chassis-panel rounded-xl p-5 space-y-2.5">
          <div className="h-10 w-10 rounded-lg border border-[#d64545]/45 bg-[#291515] flex items-center justify-center text-[#ff8888]">
            <BookOpen className="h-5 w-5" />
          </div>
          <h3 className="font-history text-lg font-bold text-[#f2e8cf]">
            史料溯源防幻觉 RAG 问答
          </h3>
          <p className="text-xs sm:text-sm text-[#9fb09d] leading-relaxed">
            严格依托权威党史与通信兵史料库流式回答，句内标注可点击引用徽章直达原文；
            遇到馆藏未收录细节时主动坦诚拒答，严守历史真实性底线。
          </p>
        </div>
      </section>
    </div>
  );
}
