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
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={doc.title}
    >
      <div
        className="chassis-panel-brass rivet-corner w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-2xl p-6 text-left shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-3.5 mb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-[var(--red)] bg-[#fffaf0] px-2 py-0.5 text-xs font-radio text-[var(--red)]">
                <FileText className="h-3 w-3" />
                {doc.doc_id}
              </span>
              <span className="rounded bg-[#fffaf0] px-2 py-0.5 text-xs text-[var(--red)]">
                {doc.period}
              </span>
              <span className="rounded bg-[#fffaf0] px-2 py-0.5 text-xs text-[#655645]">
                {doc.category}
              </span>
            </div>
            <h3 className="font-history text-xl font-bold text-[var(--ink)] pt-1">{doc.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[var(--line)] bg-[#fffaf0] p-1.5 text-[#655645] hover:text-[var(--ink)] hover:border-[var(--red)] cursor-pointer transition-colors"
            aria-label="关闭史料卡片"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cream Archival Excerpt */}
        <div className="rounded-xl border border-[var(--line)] bg-[#fffaf0] text-[var(--ink)] p-4 sm:p-5 shadow-inner mb-4">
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
                className="rounded border border-[var(--line)] bg-[#fffaf0] px-2 py-0.5 text-xs text-[#655645]"
              >
                #{kw}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-3">
          <div className="flex items-center gap-1.5 text-xs text-[#655645]">
            <BookMarked className="h-3.5 w-3.5 text-[var(--red)]" />
            <span>史料来源：{doc.source}</span>
          </div>
          {onJumpToArchive && (
            <button
              type="button"
              onClick={() => {
                onJumpToArchive(doc.doc_id);
                onClose();
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--red)] bg-[#f3e6cd] hover:bg-[#edddc6] px-3 py-1.5 text-xs text-[var(--red)] cursor-pointer transition-colors"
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
