import {
  BookMarked,
  CheckCircle2,
  FileText,
  Radio,
  Search,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { HistoricalDoc, MissionConfig } from '../types';

interface ArchiveProps {
  docs: HistoricalDoc[];
  missions: MissionConfig[];
  unlockedDocIds: string[];
  highlightedDocId: string | null;
  onClearHighlight: () => void;
  onStartMission: (missionId: string) => void;
}

const CATEGORIES = [
  '全部',
  '初创探索',
  '反围剿与苏区',
  '长征通信',
  '延安电波',
  '隐蔽战线',
  '通信技术与密电',
];

export function Archive({
  docs,
  missions,
  unlockedDocIds,
  highlightedDocId,
  onClearHighlight,
  onStartMission,
}: ArchiveProps) {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('全部');
  const cardRefs = useRef<Record<string, HTMLElement | null>>({});

  const missionMap = useMemo(() => {
    const map = new Map<string, MissionConfig>();
    for (const m of missions) map.set(m.id, m);
    return map;
  }, [missions]);

  const unlockedSet = useMemo(() => new Set(unlockedDocIds), [unlockedDocIds]);

  const unlockedCount = useMemo(
    () => docs.filter((d) => unlockedSet.has(d.doc_id)).length,
    [docs, unlockedSet],
  );

  // Scroll & flash highlight when navigating directly to a doc
  useEffect(() => {
    if (!highlightedDocId) return;
    setActiveCategory('全部');
    setQuery('');
    const timer = window.setTimeout(() => {
      const el = cardRefs.current[highlightedDocId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [highlightedDocId]);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((doc) => {
      if (activeCategory !== '全部' && doc.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.content.toLowerCase().includes(q) ||
        doc.period.toLowerCase().includes(q) ||
        doc.keywords.some((kw) => kw.toLowerCase().includes(q)) ||
        doc.doc_id.toLowerCase().includes(q)
      );
    });
  }, [docs, query, activeCategory]);

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Banner */}
      <section className="chassis-panel-brass rivet-corner rounded-2xl p-5 sm:p-7 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-radio text-[#f5b942] tracking-widest">
            <BookMarked className="h-3.5 w-3.5" />
            RED COMMUNICATIONS ARCHIVE · 1919—1949
          </div>
          <h1 className="font-history text-2xl sm:text-3xl font-bold text-[#f2e8cf]">
            红色通信史料图鉴
          </h1>
          <p className="text-xs sm:text-sm text-[#aebbae]">
            全部史料开放研读；完成对应关卡后将点亮“通关解锁”荣誉印记。
          </p>
        </div>

        <div className="recessed-well rounded-xl px-4 py-3 text-center min-w-[210px]">
          <div className="text-[11px] text-[#92a391]">通关解锁进度</div>
          <div className="font-radio text-xl font-bold text-[#39ff88] mt-0.5">
            {unlockedCount} <span className="text-sm text-[#9ba898]">/ {docs.length}</span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-[#0a0f0b] overflow-hidden border border-[#243228]">
            <div
              className="h-full bg-gradient-to-r from-[#d99b26] to-[#39ff88] transition-all"
              style={{
                width: `${docs.length > 0 ? (unlockedCount / docs.length) * 100 : 0}%`,
              }}
            />
          </div>
          <p className="mt-1 text-[10px] text-[#839481]">
            已通过关卡解锁关联史料 {unlockedCount} 篇 / 馆藏总计 {docs.length} 篇
          </p>
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="chassis-panel rounded-xl p-4 space-y-3">
        <div className="relative">
          <Search className="h-4 w-4 text-[#8fa18e] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索标题、关键词、历史人物或电报制度（如：半部电台、王诤、XNCR、豪密）…"
            className="w-full rounded-lg border border-[#3a4b3e] bg-[#0e1510] pl-9 pr-4 py-2.5 text-sm text-[#f2e8cf] placeholder:text-[#667867] focus:border-[#d99b26] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`rounded-md border px-3 py-1.5 text-xs cursor-pointer transition-all ${
                  active
                    ? 'border-[#d99b26] bg-[#292112] text-[#f5b942] font-medium'
                    : 'border-[#2e3d33] bg-[#141c16] text-[#9fb09d] hover:text-[#f2e8cf] hover:border-[#3f5245]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </section>

      {/* Archive Cards Grid */}
      {filteredDocs.length === 0 ? (
        <div className="chassis-panel rounded-xl p-10 text-center text-sm text-[#9ba898]">
          未检索到匹配“{query}”的红色通信史料，请更换关键词或切换分类。
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredDocs.map((doc) => {
            const isUnlocked = unlockedSet.has(doc.doc_id);
            const isHighlighted = highlightedDocId === doc.doc_id;
            const linkedMissions = doc.mission_ids
              .map((id) => missionMap.get(id))
              .filter((m): m is MissionConfig => Boolean(m));

            return (
              <article
                key={doc.doc_id}
                ref={(el) => {
                  cardRefs.current[doc.doc_id] = el;
                }}
                onClick={() => {
                  if (isHighlighted) onClearHighlight();
                }}
                className={`chassis-panel rounded-xl p-5 flex flex-col gap-3 transition-all ${
                  isHighlighted
                    ? 'ring-2 ring-[#f5b942] border-[#f5b942] shadow-[0_0_28px_rgba(245,185,66,0.28)]'
                    : ''
                }`}
              >
                {/* Meta Stamps */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded border border-[#d99b26]/45 bg-[#251e10] px-2 py-0.5 font-radio text-[10px] text-[#f5b942]">
                      <FileText className="h-3 w-3" />
                      {doc.period}
                    </span>
                    <span className="rounded bg-[#1f2a22] px-2 py-0.5 text-[11px] text-[#c5d1c2]">
                      {doc.category}
                    </span>
                  </div>

                  {isUnlocked ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#39ff88]/40 bg-[#0f2517] px-2.5 py-0.5 text-[10px] font-medium text-[#39ff88]">
                      <CheckCircle2 className="h-3 w-3" />
                      已解锁荣誉印记
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#3d4d41] bg-[#17201a] px-2.5 py-0.5 text-[10px] text-[#9eb09d]">
                      <Sparkles className="h-3 w-3 text-[#d99b26]" />
                      史料馆藏
                    </span>
                  )}
                </div>

                {/* Title */}
                <h2 className="font-history text-lg sm:text-xl font-bold text-[#f2e8cf]">
                  {doc.title}
                </h2>

                {/* Content */}
                <div className="rounded-lg border border-[#c9ba96]/35 bg-[#f2e8cf]/95 text-[#1f241e] p-3.5 text-xs sm:text-[13px] leading-6 font-history">
                  {doc.content}
                </div>

                {/* Keywords & Linked Missions */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {doc.keywords.slice(0, 5).map((kw) => (
                      <span
                        key={kw}
                        className="rounded border border-[#2c3b30] bg-[#121914] px-1.5 py-0.5 text-[10px] text-[#8fa18e]"
                      >
                        #{kw}
                      </span>
                    ))}
                  </div>

                  {linkedMissions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedMissions.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartMission(m.id);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#39ff88]/35 bg-[#102418] hover:bg-[#173623] px-2 py-0.5 text-[10px] text-[#39ff88] cursor-pointer transition-colors"
                        >
                          <Radio className="h-2.5 w-2.5" />
                          第{m.order}关：{m.title}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer Source */}
                <div className="mt-auto pt-2.5 border-t border-[#2c3b30] flex items-center justify-between gap-2 text-[11px] text-[#8e9e8c]">
                  <span className="truncate">来源：{doc.source}</span>
                  <span className="font-radio text-[10px] text-[#6d7f6d] shrink-0">
                    {doc.doc_id}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
