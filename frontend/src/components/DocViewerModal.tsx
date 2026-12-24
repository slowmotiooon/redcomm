import { BookMarked, ExternalLink, FileText, X } from 'lucide-react';
import type { HistoricalDoc } from '../types';

interface DocViewerModalProps {
  doc: HistoricalDoc | null;
  onClose: () => void;
  onJumpToArchive?: (docId: string) => void;
}

export function DocViewerModal({ doc, onClose, onJumpToArchive }: DocViewerModalProps) {
  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
    >
      <div
        className="chassis-panel-brass rivet-corner w-full max-w-xl rounded-2xl p-6 text-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#2e3d33] pb-3.5 mb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-[#d99b26]/50 bg-[#272011] px-2 py-0.5 text-[10px] font-radio text-[#f5b942]">
                <FileText className="h-3 w-3" />
                {doc.doc_id}
              </span>
              <span className="rounded bg-[#1e2d23] px-2 py-0.5 text-[11px] text-[#39ff88]">
                {doc.period}
              </span>
              <span className="rounded bg-[#222c26] px-2 py-0.5 text-[11px] text-[#c7d1c3]">
                {doc.category}
              </span>
            </div>
            <h3 className="font-history text-xl font-bold text-[#f2e8cf] pt-1">
              {doc.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#324236] bg-[#17201a] p-1.5 text-[#9ba898] hover:text-[#f2e8cf] hover:border-[#d99b26]/50 cursor-pointer transition-colors"
            aria-label="关闭史料卡片"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cream Archival Excerpt */}
        <div className="rounded-xl border border-[#c9ba96]/45 bg-[#f2e8cf] text-[#1f241e] p-4 sm:p-5 shadow-inner mb-4">
          <p className="font-history text-sm sm:text-[15px] leading-7 tracking-wide">
            {doc.content}
          </p>
        </div>

        {/* Keywords */}
        {doc.keywords.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {doc.keywords.map((kw) => (
              <span
                key={kw}
                className="rounded border border-[#2e3d33] bg-[#121914] px-2 py-0.5 text-[11px] text-[#9fb09d]"
              >
                #{kw}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2e3d33] pt-3">
          <div className="flex items-center gap-1.5 text-xs text-[#9ba898]">
            <BookMarked className="h-3.5 w-3.5 text-[#d99b26]" />
            <span>史料来源：{doc.source}</span>
          </div>
          {onJumpToArchive && (
            <button
              type="button"
              onClick={() => {
                onJumpToArchive(doc.doc_id);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[#d99b26]/45 bg-[#251f14] hover:bg-[#332a19] px-3 py-1.5 text-xs text-[#f5b942] cursor-pointer transition-colors"
            >
              前往史料图鉴查看
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
