import {
  Award,
  BookOpen,
  Cpu,
  FileText,
  Play,
  Send,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState } from 'react';
import { streamHistorianChat } from '../services/api';
import type {
  ChatMessage,
  DiagnoseResponse,
  HistoricalDoc,
  MissionConfig,
  TelemetryPayload,
} from '../types';

interface AICoachDrawerProps {
  open: boolean;
  tab: 'coach' | 'historian';
  onChangeTab: (tab: 'coach' | 'historian') => void;
  onClose: () => void;
  activeMission: MissionConfig | null;
  allDocs: HistoricalDoc[];
  latestDiagnosis: DiagnoseResponse | null;
  latestTelemetry: TelemetryPayload | null;
  onLaunchDrill: (word: string) => void;
  onOpenDoc: (docId: string) => void;
}

const DEFAULT_SUGGESTIONS: string[] = [
  '龙冈“半部电台”是如何缴获的？',
  '延安新华广播电台的呼号是什么？',
  '李白烈士在上海面临哪些危险？',
  '中文汉字是如何用摩斯电码发报的？',
];

const MISSION_SUGGESTIONS: Record<string, string[]> = {
  mission_01_longgang: [
    '龙冈“半部电台”是如何缴获的？',
    '王诤、刘寅是如何加入红军无线电队的？',
    '红军无线电训练班是在什么条件下创办的？',
  ],
  mission_02_longmarch: [
    '长征途中红军电台如何解决电池没电问题？',
    '“红军千里眼”军委二局发挥了什么作用？',
    '“豪密”密码是谁主持编制的？',
  ],
  mission_03_yanan: [
    '延安新华广播电台的呼号是什么？',
    '延安窑洞里是如何对抗敌台信号干扰的？',
    '延安通信网覆盖了哪些地区？',
  ],
  mission_04_shanghai: [
    '李白烈士在上海面临哪些危险？',
    '敌军测向车如何排查上海地下电台？',
    '秦鸿钧等隐蔽战线报务英烈有何事迹？',
  ],
};

function renderWithCitations(
  text: string,
  docLookup: Map<string, HistoricalDoc>,
  onOpenDoc: (docId: string) => void,
) {
  const parts = text.split(/(\[doc_[a-zA-Z0-9_]+\])/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\[(doc_[a-zA-Z0-9_]+)\]$/);
    if (match) {
      const docId = match[1];
      const doc = docLookup.get(docId);
      return (
        <button
          key={`${docId}-${idx}`}
          type="button"
          onClick={() => onOpenDoc(docId)}
          title={doc ? `查看史料：${doc.title}` : `查看史料 ${docId}`}
          className="mx-0.5 inline-flex items-center gap-0.5 rounded border border-[#d99b26]/65 bg-[#2a2112] hover:bg-[#3a2d17] px-1.5 py-0.5 font-radio text-[10px] text-[#f5b942] align-baseline cursor-pointer transition-colors"
        >
          <FileText className="h-2.5 w-2.5" />
          {doc ? doc.title.slice(0, 8) : docId}
        </button>
      );
    }

    // Simple **bold** inline support
    const boldParts = part.split(/(\*\*[^*]+\*\*)/g);
    return (
      <Fragment key={idx}>
        {boldParts.map((bp, bi) => {
          if (bp.startsWith('**') && bp.endsWith('**')) {
            return (
              <strong key={bi} className="font-bold text-[#f2e8cf]">
                {bp.slice(2, -2)}
              </strong>
            );
          }
          return <Fragment key={bi}>{bp}</Fragment>;
        })}
      </Fragment>
    );
  });
}

export function AICoachDrawer({
  open,
  tab,
  onChangeTab,
  onClose,
  activeMission,
  allDocs,
  latestDiagnosis,
  latestTelemetry,
  onLaunchDrill,
  onOpenDoc,
}: AICoachDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const docLookup = new Map<string, HistoricalDoc>();
  for (const doc of allDocs) {
    docLookup.set(doc.doc_id, doc);
  }

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!open) return null;

  const suggestions =
    (activeMission && MISSION_SUGGESTIONS[activeMission.id]) || DEFAULT_SUGGESTIONS;

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const askQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || streaming) return;

    const history = messages.map((m) => ({ role: m.role, content: m.content }));
    const assistantIndex = messages.length + 1;

    setMessages((prev) => [
      ...prev,
      { role: 'user', content: question },
      { role: 'assistant', content: '', citations: [], usedDocIds: [] },
    ]);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    await streamHistorianChat(
      {
        missionId: activeMission?.id,
        question,
        history,
      },
      {
        onCitations: (docs) => {
          setMessages((prev) =>
            prev.map((m, i) => (i === assistantIndex ? { ...m, citations: docs } : m)),
          );
        },
        onChunk: (delta) => {
          setMessages((prev) =>
            prev.map((m, i) =>
              i === assistantIndex ? { ...m, content: m.content + delta } : m,
            ),
          );
        },
        onDone: ({ source, usedDocIds }) => {
          setMessages((prev) =>
            prev.map((m, i) =>
              i === assistantIndex ? { ...m, source, usedDocIds } : m,
            ),
          );
          setStreaming(false);
          abortRef.current = null;
        },
        onError: (msg) => {
          setMessages((prev) =>
            prev.map((m, i) =>
              i === assistantIndex
                ? {
                    ...m,
                    content:
                      m.content || `抱歉，史料问答服务暂不可用：${msg}`,
                    source: 'fallback',
                  }
                : m,
            ),
          );
          setStreaming(false);
          abortRef.current = null;
        },
      },
      controller.signal,
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />

      <aside
        className="relative z-10 w-full sm:w-[440px] h-full border-l border-[#3f5245] bg-[#141b16] shadow-[-12px_0_40px_rgba(0,0,0,0.6)] flex flex-col"
        role="complementary"
        aria-label="AI 教官与史料问答抽屉"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between border-b border-[#2e3d33] bg-[#111713] px-4 py-3">
          <div>
            <h2 className="font-history text-base font-bold text-[#f2e8cf]">
              AI 通信教官 · 红色史料官
            </h2>
            <p className="text-[11px] text-[#92a391]">
              {activeMission
                ? `当前联动：${activeMission.title}（${activeMission.date}）`
                : '全时期红色通信史料库检索'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#324437] bg-[#19231c] p-1.5 text-[#9ba898] hover:text-[#f2e8cf] cursor-pointer"
            aria-label="关闭抽屉"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-2 border-b border-[#2e3d33] bg-[#101612] p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => onChangeTab('coach')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium cursor-pointer transition-all ${
              tab === 'coach'
                ? 'bg-[#253229] text-[#39ff88] border border-[#39ff88]/35'
                : 'text-[#92a391] hover:text-[#eae3d2] border border-transparent'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            报务教官诊断
          </button>
          <button
            type="button"
            onClick={() => onChangeTab('historian')}
            className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium cursor-pointer transition-all ${
              tab === 'historian'
                ? 'bg-[#2a2214] text-[#f5b942] border border-[#d99b26]/40'
                : 'text-[#92a391] hover:text-[#eae3d2] border border-transparent'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            红色史料问答
          </button>
        </div>

        {/* Tab 1: AI Coach */}
        {tab === 'coach' ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {!latestDiagnosis ? (
              <div className="recessed-well rounded-xl p-6 text-center space-y-3 mt-6">
                <Award className="h-10 w-10 text-[#d99b26]/70 mx-auto" />
                <h3 className="font-history text-base font-bold text-[#f2e8cf]">
                  尚无最新报务遥测报告
                </h3>
                <p className="text-xs text-[#9ba898] leading-relaxed">
                  请先完成任意关卡，或在自由发报台拍发一段电文后点击“请求 AI 教官诊断”，
                  教官将基于你的真实点划比、准确率与易混字符生成个性化训练处方。
                </p>
              </div>
            ) : (
              <>
                <div className="recessed-well rounded-xl p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-[#92a391]">最近评定称号</div>
                    <div className="font-history text-lg font-bold text-[#f2e8cf]">
                      {latestDiagnosis.badge}
                    </div>
                    <span
                      className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-radio ${
                        latestDiagnosis.source === 'llm'
                          ? 'bg-[#102719] text-[#39ff88]'
                          : 'bg-[#251e10] text-[#f5b942]'
                      }`}
                    >
                      {latestDiagnosis.source === 'llm' ? (
                        <>
                          <Sparkles className="h-2.5 w-2.5" />
                          AI 教官实时诊断
                        </>
                      ) : (
                        <>
                          <Cpu className="h-2.5 w-2.5" />
                          离线规则引擎兜底
                        </>
                      )}
                    </span>
                  </div>
                  <div className="h-16 w-16 rounded-full border-3 border-[#d99b26] bg-[#19211b] flex flex-col items-center justify-center shrink-0">
                    <span className="font-radio text-xl font-bold text-[#f5b942] leading-none">
                      {latestDiagnosis.score}
                    </span>
                    <span className="font-radio text-[9px] text-[#92a391]">分</span>
                  </div>
                </div>

                {latestTelemetry && (
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="recessed-well rounded-lg p-2">
                      <div className="text-[10px] text-[#8d9e8b]">准确率</div>
                      <div className="font-radio text-sm font-bold text-[#39ff88]">
                        {Math.round(latestTelemetry.accuracy * 100)}%
                      </div>
                    </div>
                    <div className="recessed-well rounded-lg p-2">
                      <div className="text-[10px] text-[#8d9e8b]">速率</div>
                      <div className="font-radio text-sm font-bold text-[#f5b942]">
                        {latestTelemetry.wpm > 0 ? `${latestTelemetry.wpm}` : 'RX'}
                      </div>
                    </div>
                    <div className="recessed-well rounded-lg p-2">
                      <div className="text-[10px] text-[#8d9e8b]">点划比</div>
                      <div className="font-radio text-sm font-bold text-[#eae3d2]">
                        {latestTelemetry.dashToDotRatio > 0
                          ? latestTelemetry.dashToDotRatio.toFixed(2)
                          : '—'}
                      </div>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[#d99b26]">诊断要点</h4>
                  {latestDiagnosis.diagnosis.map((item, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[#2c3d31] bg-[#18211b] p-3 text-xs text-[#e0d8c6] leading-relaxed"
                    >
                      <span className="font-radio text-[#39ff88] mr-1.5">0{i + 1}.</span>
                      {item}
                    </div>
                  ))}
                </div>

                {latestDiagnosis.drills.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#d99b26]">靶向强化训练</h4>
                    {latestDiagnosis.drills.map((drill, i) => (
                      <div
                        key={`${drill.word}-${i}`}
                        className="recessed-well rounded-lg p-3 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-radio text-sm font-bold tracking-widest text-[#39ff88]">
                            {drill.word}
                          </div>
                          <p className="text-[11px] text-[#95a694] truncate">{drill.reason}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLaunchDrill(drill.word)}
                          className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#d99b26]/55 bg-[#282012] hover:bg-[#382d18] px-2.5 py-1.5 text-[11px] text-[#f5b942] cursor-pointer"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          载入
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="rounded-xl border border-[#c9ba96]/35 bg-[#f2e8cf] text-[#1f241e] p-3.5 text-xs font-history leading-relaxed">
                  “{latestDiagnosis.historyComment}”
                </div>
              </>
            )}
          </div>
        ) : (
          /* Tab 2: Streaming RAG Historian */
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Starter Suggestions */}
              {messages.length === 0 && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#d99b26]/30 bg-[#1e1d15] p-3.5 text-xs text-[#d6ccb4] leading-relaxed">
                    您好！我是红色通信史料官。所有回答均基于馆藏权威史料检索生成，并附可点击溯源引用编号；若史料未收录将如实告知，绝不杜撰。
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[#92a391]">推荐追问：</div>
                    {suggestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void askQuestion(q)}
                        className="w-full text-left rounded-lg border border-[#2f4034] bg-[#18211b] hover:border-[#d99b26]/55 hover:bg-[#222c23] px-3 py-2 text-xs text-[#e5dcc9] cursor-pointer transition-colors"
                      >
                        “{q}”
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Chat History */}
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#2a382e] border border-[#3f5245] text-[#f2e8cf]'
                        : 'bg-[#1a221c] border border-[#2f4034] text-[#e2dac8]'
                    }`}
                  >
                    {msg.role === 'assistant' ? (
                      <>
                        {msg.content ? (
                          renderWithCitations(msg.content, docLookup, onOpenDoc)
                        ) : (
                          <span className="text-[#8f9f8d] animate-pulse">正在检索红色史料库…</span>
                        )}
                      </>
                    ) : (
                      msg.content
                    )}
                  </div>

                  {/* Source Chips & Provenance Badge */}
                  {msg.role === 'assistant' && msg.source && (
                    <div className="mt-1.5 max-w-[92%] space-y-1.5">
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {msg.citations.map((doc) => (
                            <button
                              key={doc.doc_id}
                              type="button"
                              onClick={() => onOpenDoc(doc.doc_id)}
                              className="inline-flex items-center gap-1 rounded border border-[#d99b26]/40 bg-[#231d12] hover:bg-[#312817] px-2 py-0.5 text-[10px] text-[#f5b942] cursor-pointer transition-colors"
                            >
                              <BookOpen className="h-2.5 w-2.5" />
                              {doc.title}
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="flex items-center gap-1 text-[10px] font-radio text-[#7f917f]">
                        {msg.source === 'llm' ? (
                          <>
                            <Sparkles className="h-2.5 w-2.5 text-[#39ff88]" />
                            大模型 RAG 生成
                          </>
                        ) : (
                          <>
                            <Cpu className="h-2.5 w-2.5 text-[#d99b26]" />
                            离线史料库兜底
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <div ref={endRef} />
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void askQuestion(input);
              }}
              className="border-t border-[#2e3d33] bg-[#111713] p-3 flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="输入想了解的党史通信问题…"
                className="flex-1 rounded-lg border border-[#3a4b3e] bg-[#0c120e] px-3 py-2 text-xs text-[#f2e8cf] placeholder:text-[#667867] focus:border-[#d99b26] focus:outline-none"
                disabled={streaming}
              />
              {streaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  className="rounded-lg border border-[#d64545]/60 bg-[#3a1919] px-3 py-2 text-xs text-[#ff9999] flex items-center gap-1 cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  停止
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  className="brass-button rounded-lg px-3 py-2 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  发送
                </button>
              )}
            </form>
          </div>
        )}
      </aside>
    </div>
  );
}
