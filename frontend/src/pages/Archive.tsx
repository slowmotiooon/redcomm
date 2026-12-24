import { BookMarked, CheckCircle2, Radio, Search } from 'lucide-react';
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

  const linkedIds = new Set(missions.flatMap((m) => m.relatedDocIds));
  const linkedDocs = docs.filter((doc) => linkedIds.has(doc.doc_id));
  const unlockedCount = linkedDocs.filter((doc) => unlockedSet.has(doc.doc_id)).length;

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
    <div className="library wrap">
      <div className="kicker">
        <BookMarked size={18} />
        1919 — 1949
      </div>
      <div className="shelf">
        <h1>红色通信史料馆</h1>
        <span>
          馆藏 {docs.length} 篇　·　通关点亮 {unlockedCount} / {linkedDocs.length} 篇
        </span>
      </div>
      <label>
        <Search size={19} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="搜索史料、人物或呼号"
          aria-label="搜索史料"
        />
      </label>
      <div className="filters">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            aria-pressed={cat === activeCategory}
            onClick={() => setActiveCategory(cat)}
          >
            {cat}
          </button>
        ))}
      </div>
      {!filteredDocs.length && <p>没有匹配的史料，请更换关键词或分类。</p>}
      <div className="grid md:grid-cols-2 gap-5">
        {filteredDocs.map((doc) => (
          <article
            key={doc.doc_id}
            ref={(el) => {
              cardRefs.current[doc.doc_id] = el;
            }}
            className={highlightedDocId === doc.doc_id ? 'marked' : ''}
            onClick={() => {
              if (highlightedDocId === doc.doc_id) onClearHighlight();
            }}
          >
            <div className="shelf">
              <b>
                {doc.period}　·　{doc.category}
              </b>
              {unlockedSet.has(doc.doc_id) && (
                <b>
                  <CheckCircle2 size={15} /> 已点亮
                </b>
              )}
            </div>
            <h2>{doc.title}</h2>
            <p>{doc.content}</p>
            <small>{doc.keywords.slice(0, 5).join('　')}</small>
            <div className="source">
              来源　{doc.source}
              {doc.mission_ids.map((id) => {
                const m = missionMap.get(id);
                return (
                  m && (
                    <button key={id} onClick={() => onStartMission(id)}>
                      <Radio size={16} />
                      体验「{m.title}」
                    </button>
                  )
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
