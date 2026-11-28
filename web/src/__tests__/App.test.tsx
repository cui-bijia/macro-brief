import { render, screen, fireEvent, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import type { SiteBundle } from '../types/brief';

const MOCK_BUNDLE: SiteBundle = {
  generated_at: '2026-11-28T13:30:00Z',
  analysis_mode: 'rule-engine',
  stats: {
    total_items: 2,
    wall_street_count: 1,
    china_official_count: 1,
    personal_import_count: 0,
    dual_brief_count: 1,
    special_count: 1,
  },
  topics: ['利率与央行', 'AI与科技'],
  source_health: [
    { source_id: 'gs', source_name: '高盛 Goldman Sachs', camp: 'wall_street', status: 'ok', fetched_count: 1, error_message: '' },
    { source_id: 'cctv', source_name: '央视财经宏观', camp: 'china_official', status: 'ok', fetched_count: 1, error_message: '' },
  ],
  dual_briefs: [
    {
      id: 'dual-1',
      topic: '利率与央行',
      headline: '利率与央行：高盛 vs 央视财经 双视角聚焦',
      updated_at: '2026-11-28T13:30:00Z',
      wall_street_angle: '高盛关注美国通胀冲击尾声与利率定价。',
      china_official_angle: '央视财经报道央行最新存贷款利率政策。',
      divergence_note: '海外关注降息节奏，国内关注实体融资成本传导。',
      watch_points: ['核对下月 CPI 与 LPR 变动'],
      wall_street_item_ids: ['ws-1'],
      china_official_item_ids: ['cn-1'],
      is_ai_generated: false,
    },
  ],
  items: [
    {
      id: 'ws-1',
      camp: 'wall_street',
      source_id: 'gs',
      source_name: '高盛 Goldman Sachs',
      short_name: '高盛',
      title: 'US Economics Outlook: The End of the Inflation Shocks',
      title_zh: '[高盛] US Economics Outlook: The End of the Inflation Shocks',
      url: 'https://www.goldmansachs.com/insights/us-economics-outlook',
      published_at: '2026-11-23T08:00:00Z',
      raw_snippet: 'Inflation shocks are fading.',
      topics: ['利率与央行'],
      summary_zh: '高盛聚焦利率与通胀冲击尾声。',
      key_points: ['核心立场：中性跟踪'],
      metrics_cited: ['2.8%'],
      stance: 'neutral',
      is_ai_summarized: false,
    },
    {
      id: 'cn-1',
      camp: 'china_official',
      source_id: 'cctv',
      source_name: '央视财经宏观',
      short_name: '央视财经',
      title: '事关存贷款利率，央行最新发布！',
      title_zh: '事关存贷款利率，央行最新发布！',
      url: 'https://jingji.cctv.com/2026/11/27/rate.shtml',
      published_at: '2026-11-27T17:10:00Z',
      raw_snippet: '央行发布最新存贷款利率指引。',
      topics: ['利率与央行'],
      summary_zh: '央行发布最新存贷款利率指引。',
      key_points: ['来源口径：央视财经'],
      metrics_cited: [],
      stance: 'policy',
      is_ai_summarized: false,
    },
  ],
  specials: [
    {
      id: 'sp-1',
      title: '首期双视角专刊',
      subtitle: '高盛 vs 央视深度对比',
      published_at: '2026-11-28T13:30:00Z',
      source_label: 'Antigravity 专刊',
      topics: ['利率与央行'],
      summary_zh: '深度梳理中外宏观口径差异。',
      body_md: '# 首期双视角专刊\n\n## 核心结论\n\n重点关注 **利率转向** 与 `content/inbox/` 投递流程。',
      origin_url: '',
    },
  ],
};

describe('MacroBrief App', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('renders dual-perspective view by default and switches across desktop and mobile tabs', () => {
    render(<App initialBundle={MOCK_BUNDLE} />);
    expect(screen.getByText('利率与央行：高盛 vs 央视财经 双视角聚焦')).toBeInTheDocument();

    const desktopNav = screen.getByRole('navigation', { name: '主栏目导航' });
    fireEvent.click(within(desktopNav).getByRole('button', { name: '华尔街巨头' }));
    expect(screen.getByText('[高盛] US Economics Outlook: The End of the Inflation Shocks')).toBeInTheDocument();

    fireEvent.click(within(desktopNav).getByRole('button', { name: '央视与权威' }));
    expect(screen.getByText('事关存贷款利率，央行最新发布！')).toBeInTheDocument();

    const mobileNav = screen.getByRole('navigation', { name: '移动端底部导航' });
    fireEvent.click(within(mobileNav).getByRole('button', { name: '深度专刊' }));
    expect(screen.getByText('首期双视角专刊')).toBeInTheDocument();
  });

  it('filters by topic and search query, and persists bookmarks + dark mode', () => {
    render(<App initialBundle={MOCK_BUNDLE} />);

    // Filter dual view by non-matching topic
    fireEvent.click(screen.getByRole('button', { name: 'AI与科技' }));
    expect(screen.getByText(/暂无匹配的双视角主题/)).toBeInTheDocument();

    // Reset topic, open Wall Street tab, bookmark item, open saved view
    fireEvent.click(screen.getByRole('button', { name: '全部' }));
    fireEvent.click(screen.getByRole('button', { name: '华尔街巨头' }));
    fireEvent.click(screen.getByRole('button', { name: '收藏此条情报' }));
    fireEvent.click(screen.getByRole('button', { name: '只看收藏' }));
    expect(screen.getByText(/我的收藏 \(1\)/)).toBeInTheDocument();

    // Toggle dark theme
    fireEvent.click(screen.getByRole('button', { name: '切换护眼深色模式' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  it('opens and closes detail modal on Escape and renders inline markdown cleanly', () => {
    render(<App initialBundle={MOCK_BUNDLE} />);
    const mobileNav = screen.getByRole('navigation', { name: '移动端底部导航' });
    fireEvent.click(within(mobileNav).getByRole('button', { name: '深度专刊' }));
    fireEvent.click(screen.getByRole('button', { name: '阅读全文' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('利率转向').tagName).toBe('STRONG');
    expect(within(dialog).getByText('content/inbox/').tagName).toBe('CODE');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
