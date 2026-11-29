import { ArrowUpRight, Building2, Landmark, Sparkles } from 'lucide-react';
import type { DualPerspectiveBrief, SourceItem } from '../types/brief';

interface DualViewCardProps {
  brief: DualPerspectiveBrief;
  itemsById: Map<string, SourceItem>;
  onSelectItem: (item: SourceItem) => void;
}

export function DualViewCard({ brief, itemsById, onSelectItem }: DualViewCardProps) {
  const wsItems = brief.wall_street_item_ids
    .map((id) => itemsById.get(id))
    .filter((x): x is SourceItem => Boolean(x));
  const cnItems = brief.china_official_item_ids
    .map((id) => itemsById.get(id))
    .filter((x): x is SourceItem => Boolean(x));

  const isSmartMining = brief.topic === '智能矿山';
  const leftLabel = isSmartMining ? '全球智能矿山与国际研报' : '华尔街巨头口径';
  const rightLabel = isSmartMining ? '中国智能矿山与政策动态' : '央视与国内权威口径';

  return (
    <article
      className="overflow-hidden rounded-xl border"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="border-b px-4 py-3" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="rounded px-2 py-0.5 text-xs font-semibold"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-primary)' }}
          >
            {brief.topic}
          </span>
          <span
            className="inline-flex items-center gap-1 text-[11px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {brief.is_ai_generated ? 'AI 双视角提炼' : '双源结构化对照'}
          </span>
        </div>
        <h2 className="font-editorial mt-2 text-base font-bold leading-snug sm:text-lg">
          {brief.headline}
        </h2>
      </div>

      <div className="grid grid-cols-1 divide-y md:grid-cols-2 md:divide-x md:divide-y-0" style={{ borderColor: 'var(--border-hairline)' }}>
        <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent-ws)' }}>
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{leftLabel}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            {brief.wall_street_angle}
          </p>
          {wsItems.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {wsItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelectItem(it)}
                  className="inline-flex max-w-full items-center gap-1 rounded-md px-2 py-1 text-left text-xs transition-opacity hover:opacity-85"
                  style={{ backgroundColor: 'var(--accent-ws-soft)', color: 'var(--accent-ws)' }}
                >
                  <span className="truncate">{it.short_name}: {it.title}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-4" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--accent-cn)' }}>
            <Landmark className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{rightLabel}</span>
          </div>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
            {brief.china_official_angle}
          </p>
          {cnItems.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {cnItems.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => onSelectItem(it)}
                  className="inline-flex max-w-full items-center gap-1 rounded-md px-2 py-1 text-left text-xs transition-opacity hover:opacity-85"
                  style={{ backgroundColor: 'var(--accent-cn-soft)', color: 'var(--accent-cn)' }}
                >
                  <span className="truncate">{it.short_name}: {it.title}</span>
                  <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        className="border-t px-4 py-3 text-xs leading-relaxed"
        style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-hairline)' }}
      >
        <p style={{ color: 'var(--text-secondary)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>对比看点：</strong>
          {brief.divergence_note}
        </p>
        {brief.watch_points.length > 0 && (
          <ul className="mt-2 space-y-1 pl-4 list-disc" style={{ color: 'var(--text-secondary)' }}>
            {brief.watch_points.map((pt, idx) => (
              <li key={idx}>{pt}</li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
