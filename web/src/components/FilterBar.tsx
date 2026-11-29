import { Search, X } from 'lucide-react';

interface FilterBarProps {
  query: string;
  onQueryChange: (q: string) => void;
  topics: string[];
  selectedTopic: string;
  onSelectTopic: (topic: string) => void;
  sources?: string[];
  selectedSource?: string;
  onSelectSource?: (source: string) => void;
}

export function FilterBar({
  query,
  onQueryChange,
  topics,
  selectedTopic,
  onSelectTopic,
  sources,
  selectedSource,
  onSelectSource,
}: FilterBarProps) {
  return (
    <section aria-label="筛选与检索" className="space-y-2.5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
          style={{ color: 'var(--text-muted)' }}
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="搜索机构、主题或关键词（如 高盛、利率、智能矿山、无人矿卡）"
          aria-label="搜索研报与情报"
          className="h-10 w-full rounded-lg border pl-9 pr-9 text-sm outline-none focus:ring-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
            color: 'var(--text-primary)',
          }}
        />
        {query && (
          <button
            type="button"
            onClick={() => onQueryChange('')}
            aria-label="清空搜索关键词"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {topics.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="主题筛选">
          {['全部', ...topics].map((topic) => {
            const active = selectedTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => onSelectTopic(topic)}
                aria-pressed={active}
                className="shrink-0 rounded-full border px-3 py-1 text-xs font-medium"
                style={{
                  borderColor: active ? 'var(--text-primary)' : 'var(--border-hairline)',
                  backgroundColor: active ? 'var(--text-primary)' : 'var(--bg-surface)',
                  color: active ? 'var(--bg-page)' : 'var(--text-secondary)',
                }}
              >
                {topic}
              </button>
            );
          })}
        </div>
      )}

      {sources && sources.length > 1 && onSelectSource && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="机构筛选">
          {['全部机构', ...sources].map((src) => {
            const active = (selectedSource ?? '全部机构') === src;
            return (
              <button
                key={src}
                type="button"
                onClick={() => onSelectSource(src)}
                aria-pressed={active}
                className="shrink-0 rounded-md border px-2.5 py-1 text-xs transition-colors"
                style={{
                  borderColor: active ? 'var(--accent-ws)' : 'var(--border-hairline)',
                  backgroundColor: active ? 'var(--accent-ws-soft)' : 'transparent',
                  color: active ? 'var(--accent-ws)' : 'var(--text-muted)',
                }}
              >
                {src}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
