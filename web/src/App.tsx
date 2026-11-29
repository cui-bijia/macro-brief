import { useEffect, useMemo, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { DetailModal } from './components/DetailModal';
import { DualViewCard } from './components/DualViewCard';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { HealthFooter } from './components/HealthFooter';
import { SourceCard } from './components/SourceCard';
import { SpecialCard } from './components/SpecialCard';
import type { ActiveTab, SiteBundle, SourceItem, SpecialReport } from './types/brief';

const BOOKMARK_KEY = 'macro-brief:bookmarks:v1';
const THEME_KEY = 'macro-brief:theme:v1';

interface AppProps {
  initialBundle?: SiteBundle;
}

export function App({ initialBundle }: AppProps) {
  const [bundle, setBundle] = useState<SiteBundle | null>(initialBundle ?? null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('dual');
  const [query, setQuery] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('全部');
  const [selectedSource, setSelectedSource] = useState('全部机构');
  const [miningScope, setMiningScope] = useState<'all' | 'mining_global' | 'mining_china'>('all');
  const [savedOnly, setSavedOnly] = useState(false);
  const [detailItem, setDetailItem] = useState<SourceItem | null>(null);
  const [detailSpecial, setDetailSpecial] = useState<SpecialReport | null>(null);

  const [bookmarks, setBookmarks] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(BOOKMARK_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore storage errors
    }
    return false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    if (initialBundle) return;
    let cancelled = false;
    fetch('./data/site-bundle.json', { cache: 'no-cache' })
      .then((res) => {
        if (!res.ok) throw new Error(`加载数据失败 (HTTP ${res.status})`);
        return res.json() as Promise<SiteBundle>;
      })
      .then((data) => {
        if (!cancelled) setBundle(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [initialBundle]);

  const toggleBookmark = (id: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev];
      try {
        localStorage.setItem(BOOKMARK_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    setSelectedSource('全部机构');
    setMiningScope('all');
    if (tab === 'smart_mining') {
      setSelectedTopic('全部');
    }
    setSavedOnly(false);
  };

  const itemsById = useMemo(() => {
    const map = new Map<string, SourceItem>();
    for (const item of bundle?.items ?? []) {
      map.set(item.id, item);
    }
    return map;
  }, [bundle]);

  const qLower = query.trim().toLowerCase();

  const filteredDualBriefs = useMemo(() => {
    if (!bundle) return [];
    return bundle.dual_briefs.filter((b) => {
      if (selectedTopic !== '全部' && b.topic !== selectedTopic) return false;
      if (!qLower) return true;
      const hay = `${b.topic} ${b.headline} ${b.wall_street_angle} ${b.china_official_angle} ${b.divergence_note}`.toLowerCase();
      return hay.includes(qLower);
    });
  }, [bundle, selectedTopic, qLower]);

  const campItems = useMemo(() => {
    if (!bundle) return [];
    if (savedOnly) {
      return bundle.items.filter((i) => bookmarks.includes(i.id));
    }
    if (activeTab === 'wall_street') {
      return bundle.items.filter((i) => i.camp === 'wall_street');
    }
    if (activeTab === 'china_official') {
      return bundle.items.filter((i) => i.camp === 'china_official');
    }
    if (activeTab === 'smart_mining') {
      return bundle.items.filter((i) => {
        if (i.camp !== 'mining_global' && i.camp !== 'mining_china') return false;
        if (miningScope !== 'all' && i.camp !== miningScope) return false;
        return true;
      });
    }
    if (activeTab === 'specials') {
      return bundle.items.filter((i) => i.camp === 'personal_import');
    }
    return bundle.items;
  }, [bundle, activeTab, savedOnly, bookmarks, miningScope]);

  const allMiningItems = useMemo(() => {
    if (!bundle) return [];
    return bundle.items.filter((i) => i.camp === 'mining_global' || i.camp === 'mining_china');
  }, [bundle]);

  const miningCounts = useMemo(() => {
    const globalCount = allMiningItems.filter((i) => i.camp === 'mining_global').length;
    const chinaCount = allMiningItems.filter((i) => i.camp === 'mining_china').length;
    return { all: allMiningItems.length, global: globalCount, china: chinaCount };
  }, [allMiningItems]);

  const miningDualBrief = useMemo(() => {
    if (!bundle) return null;
    const brief = bundle.dual_briefs.find((b) => b.topic === '智能矿山') ?? null;
    if (!brief || !qLower) return brief;
    const hay = `${brief.topic} ${brief.headline} ${brief.wall_street_angle} ${brief.china_official_angle} ${brief.divergence_note}`.toLowerCase();
    return hay.includes(qLower) ? brief : null;
  }, [bundle, qLower]);

  const miningSpecials = useMemo(() => {
    if (!bundle) return [];
    return bundle.specials.filter((s) => {
      if (!s.topics.includes('智能矿山')) return false;
      if (!qLower) return true;
      const hay = `${s.title} ${s.subtitle} ${s.summary_zh} ${s.body_md}`.toLowerCase();
      return hay.includes(qLower);
    });
  }, [bundle, qLower]);

  const availableSources = useMemo(() => {
    return Array.from(new Set(campItems.map((i) => i.short_name)));
  }, [campItems]);

  const filteredItems = useMemo(() => {
    return campItems.filter((item) => {
      if (selectedTopic !== '全部' && !item.topics.includes(selectedTopic)) return false;
      if (selectedSource !== '全部机构' && item.short_name !== selectedSource) return false;
      if (!qLower) return true;
      const hay = `${item.title} ${item.title_zh} ${item.source_name} ${item.summary_zh} ${item.topics.join(' ')}`.toLowerCase();
      return hay.includes(qLower);
    });
  }, [campItems, selectedTopic, selectedSource, qLower]);

  const filteredSpecials = useMemo(() => {
    if (!bundle) return [];
    return bundle.specials.filter((s) => {
      if (selectedTopic !== '全部' && !s.topics.includes(selectedTopic)) return false;
      if (!qLower) return true;
      const hay = `${s.title} ${s.subtitle} ${s.summary_zh} ${s.body_md}`.toLowerCase();
      return hay.includes(qLower);
    });
  }, [bundle, selectedTopic, qLower]);

  if (error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
        <h1 className="font-editorial text-xl font-bold">数据包加载失败</h1>
        <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>
          {error}
        </p>
        <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
          请先在项目根目录运行 <code>python -m pipeline.ingest</code> 与 <code>python -m pipeline.analyze</code> 生成数据。
        </p>
      </main>
    );
  }

  if (!bundle) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8" role="status" aria-busy="true" aria-label="正在加载情报数据">
        <div className="space-y-4">
          <div className="h-14 animate-pulse rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
          <div className="h-48 animate-pulse rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
          <div className="h-48 animate-pulse rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen pb-24 md:pb-12">
      <Header
        activeTab={activeTab}
        onTabChange={handleTabChange}
        generatedAt={bundle.generated_at}
        wallStreetCount={bundle.stats.wall_street_count}
        chinaCount={bundle.stats.china_official_count}
        smartMiningCount={bundle.stats.smart_mining_count ?? allMiningItems.length}
        bookmarkCount={bookmarks.length}
        savedOnly={savedOnly}
        onToggleSavedOnly={() => setSavedOnly((v) => !v)}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((v) => !v)}
      />

      <main className="mx-auto max-w-5xl space-y-5 px-4 pt-4">
        <FilterBar
          query={query}
          onQueryChange={setQuery}
          topics={activeTab === 'smart_mining' ? [] : bundle.topics}
          selectedTopic={selectedTopic}
          onSelectTopic={setSelectedTopic}
          sources={
            activeTab === 'wall_street' || activeTab === 'china_official' || activeTab === 'smart_mining'
              ? availableSources
              : undefined
          }
          selectedSource={selectedSource}
          onSelectSource={setSelectedSource}
        />

        {savedOnly ? (
          <section aria-label="我的收藏">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-editorial text-base font-bold">我的收藏 ({filteredItems.length})</h2>
              <button
                type="button"
                onClick={() => setSavedOnly(false)}
                className="text-xs font-medium underline"
                style={{ color: 'var(--accent-ws)' }}
              >
                返回全部栏目
              </button>
            </div>
            {filteredItems.length === 0 ? (
              <div
                role="status"
                className="rounded-xl border px-4 py-10 text-center text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                还没有收藏的情报条目，点卡片右上角书签即可保存。
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredItems.map((item) => (
                  <SourceCard
                    key={item.id}
                    item={item}
                    bookmarked={bookmarks.includes(item.id)}
                    onToggleBookmark={toggleBookmark}
                    onOpenDetail={setDetailItem}
                  />
                ))}
              </div>
            )}
          </section>
        ) : activeTab === 'dual' ? (
          <section aria-label="华尔街 vs 央视双视角对比" className="space-y-4">
            {filteredDualBriefs.length === 0 ? (
              <div
                role="status"
                className="rounded-xl border px-4 py-10 text-center text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                当前筛选条件下暂无匹配的双视角主题，试试切换「全部」或清空搜索词。
              </div>
            ) : (
              filteredDualBriefs.map((brief) => (
                <DualViewCard
                  key={brief.id}
                  brief={brief}
                  itemsById={itemsById}
                  onSelectItem={setDetailItem}
                />
              ))
            )}
          </section>
        ) : activeTab === 'smart_mining' ? (
          <section aria-label="全球与中国智能矿山专栏" className="space-y-5">
            {miningDualBrief && (
              <DualViewCard
                brief={miningDualBrief}
                itemsById={itemsById}
                onSelectItem={setDetailItem}
              />
            )}

            {miningSpecials.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-editorial text-base font-bold">智能矿山权威研报与专刊</h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {miningSpecials.map((rep) => (
                    <SpecialCard key={rep.id} report={rep} onOpen={setDetailSpecial} />
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-editorial text-base font-bold">全球与中国智能矿山最新动态</h2>
                <div className="flex gap-1.5" role="group" aria-label="矿山视角切换">
                  {(
                    [
                      { id: 'all', label: `全部 (${miningCounts.all})` },
                      { id: 'mining_global', label: `全球矿山 (${miningCounts.global})` },
                      { id: 'mining_china', label: `中国矿山 (${miningCounts.china})` },
                    ] as const
                  ).map((opt) => {
                    const active = miningScope === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setMiningScope(opt.id);
                          setSelectedSource('全部机构');
                        }}
                        aria-pressed={active}
                        className="rounded-full border px-2.5 py-1 text-xs font-medium"
                        style={{
                          borderColor: active ? 'var(--accent-mining)' : 'var(--border-hairline)',
                          backgroundColor: active ? 'var(--accent-mining-soft)' : 'var(--bg-surface)',
                          color: active ? 'var(--accent-mining)' : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {filteredItems.length === 0 ? (
                <div
                  role="status"
                  className="rounded-xl border px-4 py-10 text-center text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  当前筛选条件下暂无智能矿山动态，试试切换「全部」或清空关键词。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredItems.map((item) => (
                    <SourceCard
                      key={item.id}
                      item={item}
                      bookmarked={bookmarks.includes(item.id)}
                      onToggleBookmark={toggleBookmark}
                      onOpenDetail={setDetailItem}
                    />
                  ))}
                </div>
              )}
            </div>
          </section>
        ) : activeTab === 'specials' ? (
          <section aria-label="深度专刊与个人导入研报" className="space-y-5">
            <div className="space-y-3">
              <h2 className="font-editorial text-base font-bold">Antigravity 深度双视角专刊</h2>
              {filteredSpecials.length === 0 ? (
                <div
                  role="status"
                  className="rounded-xl border px-4 py-8 text-center text-sm"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
                >
                  暂无匹配的深度专刊。将 Markdown 放进 <code>content/specials/</code> 或让 Antigravity 拉取 Google Docs 即可生成。
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredSpecials.map((rep) => (
                    <SpecialCard key={rep.id} report={rep} onOpen={setDetailSpecial} />
                  ))}
                </div>
              )}
            </div>

            {filteredItems.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-editorial text-base font-bold">个人导入研报 ({filteredItems.length})</h2>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {filteredItems.map((item) => (
                    <SourceCard
                      key={item.id}
                      item={item}
                      bookmarked={bookmarks.includes(item.id)}
                      onToggleBookmark={toggleBookmark}
                      onOpenDetail={setDetailItem}
                    />
                  ))}
                </div>
              </div>
            )}
          </section>
        ) : (
          <section aria-label={activeTab === 'wall_street' ? '华尔街巨头洞察' : '央视与国内权威动态'}>
            {filteredItems.length === 0 ? (
              <div
                role="status"
                className="rounded-xl border px-4 py-10 text-center text-sm"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)', color: 'var(--text-muted)' }}
              >
                当前筛选下暂无条目，试试切换「全部」或清空关键词。
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {filteredItems.map((item) => (
                  <SourceCard
                    key={item.id}
                    item={item}
                    bookmarked={bookmarks.includes(item.id)}
                    onToggleBookmark={toggleBookmark}
                    onOpenDetail={setDetailItem}
                  />
                ))}
              </div>
            )}
          </section>
        )}

        <HealthFooter sourceHealth={bundle.source_health} analysisMode={bundle.analysis_mode} />
      </main>

      <BottomNav activeTab={activeTab} onTabChange={handleTabChange} />

      <DetailModal
        item={detailItem}
        special={detailSpecial}
        onClose={() => {
          setDetailItem(null);
          setDetailSpecial(null);
        }}
      />
    </div>
  );
}

export default App;
