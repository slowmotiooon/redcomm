import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Cpu,
  MessageSquareText,
  Play,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { DiagnoseResponse, HistoricalDoc, MissionConfig, TelemetryPayload } from '../types';

interface MissionResultModalProps {
  open: boolean;
  victory: boolean;
  failReason?: string;
  mission: MissionConfig | null;
  nextMission: MissionConfig | null;
  diagnosis: DiagnoseResponse | null;
  telemetry: TelemetryPayload | null;
  unlockedDocs: HistoricalDoc[];
  onClose: () => void;
  onRetry: () => void;
  onNextMission: () => void;
  onLaunchDrill: (word: string) => void;
  onOpenDoc: (docId: string) => void;
  onAskHistorian: () => void;
}

export function MissionResultModal({
  open,
  victory,
  failReason,
  mission,
  nextMission,
  diagnosis,
  telemetry,
  unlockedDocs,
  onClose,
  onRetry,
  onNextMission,
  onLaunchDrill,
  onOpenDoc,
  onAskHistorian,
}: MissionResultModalProps) {
  if (!open) return null;

  const accuracyPct = Math.round((telemetry?.accuracy ?? 0) * 100);
  const ratio = telemetry?.dashToDotRatio ?? 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="战报与 AI 诊断"
    >
      <div className="chassis-panel-brass rivet-corner my-auto w-full max-w-2xl rounded-2xl overflow-hidden shadow-2xl max-h-[92vh] flex flex-col">
        {/* Top Status Banner */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between gap-3 ${
            victory
              ? 'border-[var(--red)] bg-gradient-to-r from-[#f4e8d5] via-[#f4e8d5] to-[#f4e8d5]'
              : 'border-[var(--red)] bg-gradient-to-r from-[#f4e8d5] via-[#f4e8d5] to-[#f4e8d5]'
          }`}
        >
          <div className="flex items-center gap-3">
            {victory ? (
              <CheckCircle2 className="h-8 w-8 text-[var(--red)] shrink-0" />
            ) : (
              <XCircle className="h-8 w-8 text-[var(--red)] shrink-0" />
            )}
            <div>
              <h2 className="font-history text-xl sm:text-2xl font-bold text-[var(--ink)]">
                {victory ? (mission ? '任务完成' : '报务实训评估战报') : '本次未通关'}
              </h2>
              <p className="text-xs text-[#655645]">
                {mission
                  ? `MISSION 0${mission.order} · ${mission.title}（${mission.date} ${mission.location}）`
                  : '自由发报实训 · 遥测诊断报告'}
                {!victory && failReason ? ` — ${failReason}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--line)] bg-[#fffaf0] p-1.5 text-[#655645] hover:text-[var(--ink)] cursor-pointer"
            aria-label="关闭战报弹窗"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 space-y-5 overflow-y-auto">
          {!diagnosis && (
            <p role="status" className="text-sm text-[var(--red)]">
              正在整理教官点评…
            </p>
          )}
          {/* Score & Badge Strip */}
          {diagnosis && (
            <div className="recessed-well rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="relative flex h-20 w-20 flex-col items-center justify-center rounded-full border-4 border-[var(--red)] bg-[#fffaf0] shadow-[0_0_20px_rgba(217,155,38,0.25)]">
                  <span className="font-radio text-2xl font-bold text-[var(--red)] leading-none">
                    {diagnosis.score}
                  </span>
                  <span className="font-radio text-xs text-[#655645]">/ 100</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5 text-xs text-[#655645]">
                    <Award className="h-4 w-4 text-[var(--red)]" />
                    评定称号
                  </div>
                  <div className="font-history text-lg font-bold text-[var(--ink)]">
                    {diagnosis.badge}
                  </div>
                </div>
              </div>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-radio ${
                  diagnosis.source === 'llm'
                    ? 'border-[var(--red)] bg-[#f3e6cd] text-[var(--red)]'
                    : 'border-[var(--red)] bg-[#f3e6cd] text-[var(--red)]'
                }`}
              >
                {diagnosis.source === 'llm' ? (
                  <>
                    <Sparkles className="h-3 w-3" />
                    AI 教官实时诊断
                  </>
                ) : (
                  <>
                    <Cpu className="h-3 w-3" />
                    本地点评
                  </>
                )}
              </span>
            </div>
          )}

          {/* Telemetry Metrics Grid */}
          {telemetry && (
            <div
              className={
                telemetry.mode === 'receive_only'
                  ? 'grid grid-cols-2 gap-2.5'
                  : 'grid grid-cols-2 sm:grid-cols-4 gap-2.5'
              }
            >
              <div className="recessed-well rounded-lg p-2.5">
                <p className="text-xs text-[#655645]">电文准确率</p>
                <p className="font-radio text-lg font-bold text-[var(--red)]">{accuracyPct}%</p>
                <p className="font-radio text-xs text-[#655645] break-all">
                  {telemetry.decodedText || '—'} / {telemetry.targetText || '—'}
                </p>
              </div>
              {telemetry.mode === 'receive_only' ? (
                <div className="recessed-well rounded-lg p-2.5">
                  <p className="text-xs text-[#655645]">抄收用时</p>
                  <p className="font-radio text-lg font-bold text-[var(--red)]">
                    {telemetry.durationSec.toFixed(1)} 秒
                  </p>
                  <p className="text-xs">重听 {telemetry.missionMetrics.replayCount ?? 0} 次</p>
                </div>
              ) : (
                <>
                  {' '}
                  <div className="recessed-well rounded-lg p-2.5">
                    <p className="text-xs text-[#655645]">发报速率</p>
                    <p className="font-radio text-lg font-bold text-[var(--red)]">
                      {telemetry.wpm > 0 ? `${telemetry.wpm} WPM` : '抄收模式'}
                    </p>
                    <p className="font-radio text-xs text-[#655645]">
                      用时 {telemetry.durationSec.toFixed(1)}s
                    </p>
                  </div>
                  <div className="recessed-well rounded-lg p-2.5">
                    <p className="text-xs text-[#655645]">点 / 划均长</p>
                    <p className="font-radio text-sm font-bold text-[var(--ink)] pt-1">
                      {telemetry.dotAvgMs > 0 ? `${Math.round(telemetry.dotAvgMs)}ms` : '—'} /{' '}
                      {telemetry.dashAvgMs > 0 ? `${Math.round(telemetry.dashAvgMs)}ms` : '—'}
                    </p>
                    <p className="font-radio text-xs text-[#655645]">标准 1T : 3T</p>
                  </div>
                  <div className="recessed-well rounded-lg p-2.5">
                    <p className="text-xs text-[#655645]">划点比 (标准 3.0)</p>
                    <p
                      className={`font-radio text-lg font-bold ${
                        ratio === 0 ? 'text-[#655645]' : 'text-[var(--red)]'
                      }`}
                    >
                      {ratio > 0 ? `${ratio.toFixed(2)}:1` : '—'}
                    </p>
                    <p className="font-radio text-xs text-[#655645]">
                      {telemetry.missionMetrics.maxExposure !== undefined
                        ? `峰值暴露 ${Math.round(telemetry.missionMetrics.maxExposure)}%`
                        : telemetry.missionMetrics.powerOutages !== undefined
                          ? `断电 ${telemetry.missionMetrics.powerOutages} 次`
                          : telemetry.missionMetrics.avgSnr !== undefined
                            ? `均信噪比 ${Math.round(telemetry.missionMetrics.avgSnr * 100)}%`
                            : telemetry.missionMetrics.replayCount !== undefined
                              ? `重听 ${telemetry.missionMetrics.replayCount} 次`
                              : '节奏正常'}
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Diagnosis Points */}
          {diagnosis && diagnosis.diagnosis.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold tracking-wider text-[var(--red)] uppercase">
                教官诊断要点
              </h3>
              <ul className="space-y-1.5">
                {diagnosis.diagnosis.map((line, i) => (
                  <li
                    key={i}
                    className="rounded-lg border border-[var(--line)] bg-[#fffaf0] px-3 py-2 text-xs sm:text-sm text-[#655645] leading-relaxed flex gap-2"
                  >
                    <span className="font-radio text-[var(--red)] shrink-0">0{i + 1}.</span>
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Targeted Drills */}
          {diagnosis && diagnosis.drills.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold tracking-wider text-[var(--red)] uppercase">
                专项练习
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {diagnosis.drills.map((drill, i) => (
                  <div
                    key={`${drill.word}-${i}`}
                    className="recessed-well rounded-lg p-3 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <div className="font-radio text-base font-bold tracking-[0.18em] text-[var(--red)]">
                        {drill.word}
                      </div>
                      <p className="mt-1 text-xs text-[#655645] leading-snug">{drill.reason}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onLaunchDrill(drill.word)}
                      className="inline-flex items-center justify-center gap-1 rounded-md border border-[var(--red)] bg-[#fffaf0] hover:bg-[#edddc6] px-2.5 py-1.5 text-xs font-medium text-[var(--red)] cursor-pointer transition-colors"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      一键载入练习台
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Historical Comment */}
          {diagnosis?.historyComment && (
            <div className="rounded-xl border border-[var(--line)] bg-[#fffaf0] text-[var(--ink)] p-3.5 sm:p-4">
              <p className="font-history text-xs sm:text-sm leading-relaxed">
                “{diagnosis.historyComment}”
              </p>
            </div>
          )}

          {/* Unlocked Historical Docs */}
          {victory && unlockedDocs.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--red)]">
                <BookOpen className="h-3.5 w-3.5" />
                本关已解锁关联红色史料（点击查阅）
              </div>
              <div className="flex flex-wrap gap-2">
                {unlockedDocs.map((doc) => (
                  <button
                    key={doc.doc_id}
                    type="button"
                    onClick={() => onOpenDoc(doc.doc_id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[var(--red)] bg-[#fffaf0] hover:bg-[#edddc6] px-2.5 py-1 text-xs text-[var(--red)] cursor-pointer transition-colors"
                  >
                    <BookOpen className="h-3 w-3" />
                    {doc.title}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[var(--line)] bg-[#fffaf0] flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg border border-[var(--line)] bg-[#fffaf0] hover:bg-[#edddc6] px-3 py-2 text-xs text-[var(--ink)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              重新挑战
            </button>
            <button
              type="button"
              onClick={onAskHistorian}
              className="rounded-lg border border-[var(--red)] bg-[#f3e6cd] hover:bg-[#edddc6] px-3 py-2 text-xs text-[var(--red)] flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              询问教官
            </button>
          </div>

          {victory && nextMission ? (
            <button
              type="button"
              onClick={onNextMission}
              className="brass-button rounded-lg px-4 py-2 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer"
            >
              下一关：{nextMission.title}
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="brass-button rounded-lg px-4 py-2 text-xs sm:text-sm font-bold cursor-pointer"
            >
              返回电台
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
