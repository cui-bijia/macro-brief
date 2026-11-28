import { BookOpenText, ChevronRight } from 'lucide-react';
import type { SpecialReport } from '../types/brief';
import { formatShortDate } from '../utils/format';

interface SpecialCardProps {
  report: SpecialReport;
  onOpen: (report: SpecialReport) => void;
}

export function SpecialCard({ report, onOpen }: SpecialCardProps) {
  return (
    <article
      className="rounded-xl border p-4 transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold"
          style={{ backgroundColor: 'var(--accent-personal-soft)', color: 'var(--accent-personal)' }}
        >
          <BookOpenText className="h-3.5 w-3.5" aria-hidden="true" />
          {report.source_label}
        </span>
        <time className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {formatShortDate(report.published_at)}
        </time>
      </div>

      <button type="button" onClick={() => onOpen(report)} className="mt-2.5 block w-full text-left">
        <h3 className="font-editorial text-base font-bold leading-snug hover:underline sm:text-lg">
          {report.title}
        </h3>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
          {report.subtitle}
        </p>
        <p className="mt-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {report.summary_zh}
        </p>
      </button>

      <div
        className="mt-3 flex items-center justify-between border-t pt-2.5 text-xs"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap gap-1.5">
          {report.topics.map((t) => (
            <span key={t} style={{ color: 'var(--text-muted)' }}>
              #{t}
            </span>
          ))}
        </div>
        <button
          type="button"
          onClick={() => onOpen(report)}
          className="inline-flex items-center gap-0.5 font-semibold"
          style={{ color: 'var(--accent-personal)' }}
        >
          阅读全文
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
