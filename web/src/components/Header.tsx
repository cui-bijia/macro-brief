import { Bookmark, Moon, Sun } from 'lucide-react';
import type { ActiveTab } from '../types/brief';
import { formatDateTimeCN } from '../utils/format';

interface HeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  generatedAt: string;
  wallStreetCount: number;
  chinaCount: number;
  smartMiningCount: number;
  bookmarkCount: number;
  savedOnly: boolean;
  onToggleSavedOnly: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
}

const DESKTOP_TABS: { id: ActiveTab; label: string }[] = [
  { id: 'dual', label: '双视角对比' },
  { id: 'wall_street', label: '华尔街巨头' },
  { id: 'china_official', label: '央视与权威' },
  { id: 'smart_mining', label: '智能矿山' },
  { id: 'specials', label: '深度专刊' },
];

export function Header({
  activeTab,
  onTabChange,
  generatedAt,
  wallStreetCount,
  chinaCount,
  smartMiningCount,
  bookmarkCount,
  savedOnly,
  onToggleSavedOnly,
  darkMode,
  onToggleDark,
}: HeaderProps) {
  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-page) 92%, transparent)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div className="mx-auto max-w-5xl px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-xs font-bold tracking-tight text-white"
                style={{ backgroundColor: 'var(--accent-ws)' }}
                aria-hidden="true"
              >
                MB
              </span>
              <h1 className="font-editorial truncate text-lg font-bold tracking-tight sm:text-xl">
                MacroBrief
              </h1>
              <span
                className="hidden rounded px-1.5 py-0.5 text-[11px] font-medium sm:inline-block"
                style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
              >
                私人双视角情报站
              </span>
            </div>
            <p className="tabular-nums mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              更新于 {formatDateTimeCN(generatedAt)} · 外资 {wallStreetCount} · 权威 {chinaCount}
              {smartMiningCount > 0 ? ` · 矿山 ${smartMiningCount}` : ''}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleSavedOnly}
              aria-pressed={savedOnly}
              aria-label={savedOnly ? '退出只看收藏' : '只看收藏'}
              className="inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
              style={{
                borderColor: savedOnly ? 'var(--accent-ws)' : 'var(--border-hairline)',
                backgroundColor: savedOnly ? 'var(--accent-ws-soft)' : 'var(--bg-surface)',
                color: savedOnly ? 'var(--accent-ws)' : 'var(--text-secondary)',
              }}
            >
              <Bookmark className="h-3.5 w-3.5" fill={savedOnly ? 'currentColor' : 'none'} />
              <span className="tabular-nums">{bookmarkCount}</span>
            </button>

            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? '切换暖白纸阅读模式' : '切换护眼深色模式'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <nav aria-label="主栏目导航" className="mt-3 hidden gap-1 md:flex">
          {DESKTOP_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                aria-current={active ? 'page' : undefined}
                className="rounded-md px-3 py-1.5 text-sm font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--text-primary)' : 'transparent',
                  color: active ? 'var(--bg-page)' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
