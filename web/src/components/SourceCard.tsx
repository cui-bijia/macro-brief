import { Bookmark, ExternalLink } from 'lucide-react';
import type { SourceItem } from '../types/brief';
import { formatShortDate, getCampMeta, getStanceLabel } from '../utils/format';

interface SourceCardProps {
  item: SourceItem;
  bookmarked: boolean;
  onToggleBookmark: (id: string) => void;
  onOpenDetail: (item: SourceItem) => void;
}

export function SourceCard({
  item,
  bookmarked,
  onToggleBookmark,
  onOpenDetail,
}: SourceCardProps) {
  const camp = getCampMeta(item.camp);
  const isExternal = item.url.startsWith('http://') || item.url.startsWith('https://');

  return (
    <article
      className="flex flex-col justify-between rounded-xl border p-4 transition-colors"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span
              className="rounded px-2 py-0.5 font-semibold"
              style={{ backgroundColor: camp.softVar, color: camp.accentVar }}
            >
              {item.short_name}
            </span>
            <span
              className="rounded border px-1.5 py-0.5 text-[11px]"
              style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
            >
              {getStanceLabel(item.stance)}
            </span>
            <time
              dateTime={item.published_at}
              className="tabular-nums text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              {formatShortDate(item.published_at)}
            </time>
          </div>

          <button
            type="button"
            onClick={() => onToggleBookmark(item.id)}
            aria-label={bookmarked ? '取消收藏' : '收藏此条情报'}
            aria-pressed={bookmarked}
            className="shrink-0 rounded-md p-1.5 transition-colors"
            style={{ color: bookmarked ? 'var(--accent-ws)' : 'var(--text-muted)' }}
          >
            <Bookmark className="h-4 w-4" fill={bookmarked ? 'currentColor' : 'none'} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenDetail(item)}
          className="mt-2 block w-full text-left"
        >
          <h3 className="font-editorial text-[15px] font-bold leading-snug hover:underline">
            {item.title_zh || item.title}
          </h3>
          {item.title_zh && item.title_zh !== item.title && (
            <p className="mt-1 text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
              {item.title}
            </p>
          )}
        </button>

        <p className="mt-2 line-clamp-3 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
          {item.summary_zh}
        </p>

        {item.metrics_cited.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {item.metrics_cited.map((m) => (
              <span
                key={m}
                className="tabular-nums rounded px-1.5 py-0.5 text-[11px] font-medium"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
              >
                {m}
              </span>
            ))}
          </div>
        )}
      </div>

      <div
        className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5 text-xs"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex flex-wrap gap-1">
          {item.topics.slice(0, 2).map((t) => (
            <span key={t} className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              #{t}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenDetail(item)}
            className="font-medium hover:underline"
            style={{ color: 'var(--text-primary)' }}
          >
            要点拆解
          </button>
          {isExternal && (
            <a
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 font-medium hover:underline"
              style={{ color: camp.accentVar }}
            >
              原文
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
