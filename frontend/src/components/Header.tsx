import {
  BookOpen,
  History,
  MessageSquareText,
  Power,
  Radio,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { Difficulty, MissionConfig } from '../types';

export type AppView = 'home' | 'simulator' | 'archive';

interface HeaderProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  activeMission: MissionConfig | null;
  difficulty: Difficulty;
  onChangeDifficulty: (difficulty: Difficulty) => void;
  poweredOn: boolean;
  onTogglePower: () => void;
  archiveCount: number;
  unlockedCount: number;
  hasUnreadDiagnosis: boolean;
  onOpenDrawer: (tab?: 'coach' | 'historian') => void;
}

export function Header({
  view,
  onChangeView,
  activeMission,
  difficulty,
  onChangeDifficulty,
  poweredOn,
  onTogglePower,
  archiveCount,
  unlockedCount,
  hasUnreadDiagnosis,
  onOpenDrawer,
}: HeaderProps) {
  const coordinateLabel =
    view === 'simulator'
      ? activeMission
        ? `${activeMission.date} · ${activeMission.location}`
        : '自由报务实训台 · 中文明码'
      : view === 'archive'
        ? '1919—1949 · 红色通信档案库'
        : '1919—1949 · 党史无线电沉浸航线';

  const navItems: { id: AppView; label: string; icon: typeof Radio; badge?: string }[] = [
    { id: 'home', label: '历史时间轴', icon: History },
    { id: 'simulator', label: '短波电台实训', icon: Radio },
    {
      id: 'archive',
      label: '红色史料图鉴',
      icon: BookOpen,
      badge: `${unlockedCount}/${archiveCount}`,
    },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#2e3d33] bg-[#121814]/95 backdrop-blur-md shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
      <div className="mx-auto max-w-[1440px] px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Emblem + Title + Historical Coordinate */}
        <button
          type="button"
          onClick={() => onChangeView('home')}
          className="flex items-center gap-3 text-left group cursor-pointer focus:outline-none"
        >
          <div className="relative h-10 w-10 rounded-lg border border-[#d99b26]/55 bg-gradient-to-br from-[#2a1917] to-[#19221c] flex items-center justify-center shadow-[inset_0_1px_0_rgba(245,185,66,0.3)] group-hover:border-[#f5b942] transition-colors">
            <svg viewBox="0 0 36 36" className="h-6 w-6" aria-hidden="true">
              <path
                d="M18 4l3.1 9.5H31l-8 5.8 3.1 9.5L18 23l-8.1 5.8 3.1-9.5-8-5.8h9.9z"
                fill="#d64545"
                stroke="#f5b942"
                strokeWidth="1.2"
              />
              <circle cx="18" cy="18" r="2.2" fill="#f5b942" />
            </svg>
            <span
              className={`absolute -bottom-1 -right-1 h-2.5 w-2.5 rounded-full border border-[#121814] ${
                poweredOn ? 'bg-[#39ff88] shadow-[0_0_8px_#39ff88]' : 'bg-[#d99b26]'
              }`}
            />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-history text-base sm:text-lg font-bold tracking-wider text-[#f2e8cf] group-hover:text-[#f5b942] transition-colors">
                《永不消逝的电波》
              </span>
              <span className="hidden xl:inline-flex items-center rounded border border-[#3f5245] bg-[#1a241d] px-2 py-0.5 text-[11px] font-radio text-[#d99b26]">
                {coordinateLabel}
              </span>
            </div>
            <p className="text-[11px] text-[#9ba898] tracking-wide">
              红色电台仿真与 AI 沉浸式实训平台
            </p>
          </div>
        </button>

        {/* Center Navigation Tabs */}
        <nav
          aria-label="主导航"
          className="order-3 w-full lg:order-2 lg:w-auto flex items-center gap-1 rounded-lg border border-[#2e3d33] bg-[#0f1511] p-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`flex-1 lg:flex-initial flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs sm:text-sm font-medium transition-all cursor-pointer ${
                  active
                    ? 'bg-gradient-to-b from-[#2c3b30] to-[#202c24] text-[#f5b942] border border-[#d99b26]/45 shadow-[0_0_12px_rgba(217,155,38,0.12)]'
                    : 'text-[#9ba898] hover:text-[#eae3d2] hover:bg-[#19231c] border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">{item.label}</span>
                {item.badge && (
                  <span
                    className={`hidden sm:inline-flex rounded px-1.5 py-0.2 text-[10px] font-radio ${
                      active
                        ? 'bg-[#d99b26]/20 text-[#f5b942]'
                        : 'bg-[#1f2a22] text-[#8fa18e]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="order-2 lg:order-3 flex items-center gap-2">
          {/* Difficulty Toggle */}
          <div
            className="hidden sm:flex items-center rounded-md border border-[#2e3d33] bg-[#0f1511] p-0.5 text-[11px]"
            role="group"
            aria-label="实训难度模式"
          >
            <button
              type="button"
              onClick={() => onChangeDifficulty('immersive')}
              className={`flex items-center gap-1 rounded px-2 py-1 cursor-pointer transition-colors ${
                difficulty === 'immersive'
                  ? 'bg-[#2a392e] text-[#39ff88] font-medium'
                  : 'text-[#8e9b8b] hover:text-[#eae3d2]'
              }`}
              title="沉浸体验：提供电码对照、频段提示与辅助脉冲灯"
            >
              <Sparkles className="h-3 w-3" />
              沉浸体验
            </button>
            <button
              type="button"
              onClick={() => onChangeDifficulty('pro')}
              className={`flex items-center gap-1 rounded px-2 py-1 cursor-pointer transition-colors ${
                difficulty === 'pro'
                  ? 'bg-[#3c241f] text-[#f5b942] font-medium'
                  : 'text-[#8e9b8b] hover:text-[#eae3d2]'
              }`}
              title="专业报务：隐藏电码提示、增强干扰漂移与测向风险"
            >
              <ShieldCheck className="h-3 w-3" />
              专业报务
            </button>
          </div>

          {/* Power Indicator / Toggle */}
          <button
            type="button"
            onClick={onTogglePower}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] sm:text-xs font-radio cursor-pointer transition-all ${
              poweredOn
                ? 'border-[#39ff88]/45 bg-[#112418] text-[#39ff88] shadow-[0_0_12px_rgba(57,255,136,0.12)]'
                : 'border-[#d99b26]/45 bg-[#241e12] text-[#f5b942] hover:bg-[#2f2616]'
            }`}
            title={poweredOn ? '点击切断音频电源' : '点击合闸通电开启音频引擎'}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                poweredOn
                  ? 'bg-[#39ff88] shadow-[0_0_8px_#39ff88]'
                  : 'bg-[#f5b942] animate-led-pulse'
              }`}
            />
            <Power className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{poweredOn ? '通电运行' : '待机断电'}</span>
          </button>

          {/* AI Coach & Historian Drawer Toggle */}
          <button
            type="button"
            onClick={() => onOpenDrawer(hasUnreadDiagnosis ? 'coach' : 'historian')}
            className="relative flex items-center gap-1.5 rounded-md border border-[#d99b26]/50 bg-[#251f14] hover:bg-[#312817] px-2.5 sm:px-3 py-1.5 text-xs font-medium text-[#f5b942] cursor-pointer transition-all shadow-[0_2px_10px_rgba(0,0,0,0.35)]"
          >
            <MessageSquareText className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">AI 教官 & 史料</span>
            <span className="sm:hidden">AI</span>
            {hasUnreadDiagnosis && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#39ff88] ring-2 ring-[#121814] animate-led-pulse" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
