import { BookOpen, History, MessagesSquare, Power, Radio } from 'lucide-react';
import type { Difficulty } from '../types';

export type AppView = 'home' | 'simulator' | 'archive';

interface HeaderProps {
  view: AppView;
  onChangeView: (view: AppView) => void;
  difficulty: Difficulty;
  onChangeDifficulty: (difficulty: Difficulty) => void;
  poweredOn: boolean;
  onTogglePower: () => void;
  hasUnreadDiagnosis: boolean;
  onOpenDrawer: (tab: 'coach' | 'historian') => void;
}

const tabs = [
  ['home', '历史航线', History],
  ['simulator', '电台实训', Radio],
  ['archive', '史料馆', BookOpen],
] as const;

export function Header({
  view,
  onChangeView,
  difficulty,
  onChangeDifficulty,
  poweredOn,
  onTogglePower,
  hasUnreadDiagnosis,
  onOpenDrawer,
}: HeaderProps) {
  return (
    <header className="mast">
      <div className="wrap">
        <button className="brand" onClick={() => onChangeView('home')}>
          <svg viewBox="0 0 64 48" width="52" aria-hidden="true">
            <path
              fill="currentColor"
              d="M32 6l4.3 12.3H50l-11 8.2L43 40l-11-8-11 8 4-13.5-11-8.2h13.7z"
            />
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              d="M12 6Q-6 24 12 42M16 12Q4 24 16 36M52 6Q70 24 52 42M48 12Q60 24 48 36"
            />
          </svg>
          红色通信
        </button>
        <nav aria-label="主导航">
          {tabs.map(([id, label, Icon]) => (
            <button
              key={id}
              aria-current={view === id ? 'page' : undefined}
              onClick={() => onChangeView(id)}
            >
              <Icon size={17} />
              {label}
            </button>
          ))}
        </nav>
        <div className="actions">
          {view === 'simulator' && poweredOn && (
            <>
              <select
                aria-label="实训难度（切换会重置进度）"
                value={difficulty}
                onChange={(e) => onChangeDifficulty(e.target.value as Difficulty)}
              >
                <option value="immersive">沉浸体验</option>
                <option value="pro">专业报务</option>
              </select>
              <button title="关闭电台" onClick={onTogglePower}>
                <Power size={18} />
              </button>
            </>
          )}
          <button
            className="ask"
            onClick={() => onOpenDrawer(hasUnreadDiagnosis ? 'coach' : 'historian')}
          >
            <MessagesSquare size={17} />
            {hasUnreadDiagnosis ? '查看诊断' : 'AI 教官'}
          </button>
        </div>
      </div>
    </header>
  );
}
