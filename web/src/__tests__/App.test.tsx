import { render, screen, fireEvent, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import type { SiteBundle } from '../types/brief';

const MOCK_BUNDLE: SiteBundle = {
  generated_at: '2026-11-28T13:30:00Z',
  analysis_mode: 'rule-engine',
  stats: {
    total_items: 4,
    wall_street_count: 1,
    china_official_count: 1,
    smart_mining_count: 2,
    personal_import_count: 0,
    dual_brief_count: 2,
    special_count: 2,
  },
  topics: ['利率与央行', 'AI与科技', '智能矿山'],
  source_health: [
    { source_id: 'gs', source_name: '高盛 Goldman Sachs', camp: 'wall_street', status: 'ok', fetched_count: 1, error_message: '' },
    { source_id: 'cctv', source_name: '央视财经宏观', camp: 'china_official', status: 'ok', fetched_count: 1, error_message: '' },
    { source_id: 'global_smart_mining', source_name: '全球智能矿山前沿', camp: 'mining_global', status: 'ok', fetched_count: 1, error_message: '' },
    { source_id: 'cn_smart_mining_policy', source_name: '中国矿山安监与政策', camp: 'mining_china', status: 'ok', fetched_count: 1, error_message: '' },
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
    {
      id: 'dual-mining',
      topic: '智能矿山',
      headline: '智能矿山：全球矿业 vs 矿山政策 全球与中国双视角',
      updated_at: '2026-11-29T04:25:00Z',
      wall_street_angle: '麦肯锡与全球矿业聚焦 AI 安全降本与无人矿卡。',
      china_official_angle: '国家矿山安监局推进煤矿与非煤矿山智能化落地。',
      divergence_note: '海外重存量单矿 ROI，中国重安全政策牵引与无人矿卡集群规模化。',
      watch_points: ['跟踪煤矿智能化产能占比与无人矿卡规模'],
      wall_street_item_ids: ['mg-1'],
      china_official_item_ids: ['mc-1'],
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
    {
      id: 'mg-1',
      camp: 'mining_global',
      source_id: 'global_smart_mining',
      source_name: '全球智能矿山前沿',
      short_name: '全球矿业',
      title: 'Sany unveils cab-less 100-tonne autonomous mining truck',
      title_zh: '[全球矿业] Sany unveils cab-less 100-tonne autonomous mining truck',
      url: 'https://im-mining.com/autonomous-truck',
      published_at: '2026-11-25T09:00:00Z',
      raw_snippet: 'Autonomous haulage expands globally.',
      topics: ['智能矿山'],
      summary_zh: '全球无人驾驶百吨级矿卡新品发布。',
      key_points: ['机构与主题：全球智能矿山前沿'],
      metrics_cited: [],
      stance: 'bullish',
      is_ai_summarized: false,
    },
    {
      id: 'mc-1',
      camp: 'mining_china',
      source_id: 'cn_smart_mining_policy',
      source_name: '中国矿山安监与政策',
      short_name: '矿山政策',
      title: '国家矿山安监局详解智慧矿山重大应用场景',
      title_zh: '国家矿山安监局详解智慧矿山重大应用场景',
      url: 'https://www.chinamine-safety.gov.cn/demo',
      published_at: '2026-11-27T10:00:00Z',
      raw_snippet: '推动矿山智能化常态化运行。',
      topics: ['智能矿山'],
      summary_zh: '国家矿山安监局推动智慧矿山重大应用场景落地。',
      key_points: ['来源口径：矿山政策'],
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
    {
      id: 'sp-mining',
      title: '智能矿山双视角研报精选',
      subtitle: '麦肯锡 / 德勤 / PwC 与国家矿山安监局对照',
      published_at: '2026-11-29T04:25:00Z',
      source_label: '智能矿山研报专刊',
      topics: ['智能矿山'],
      summary_zh: '全球与中国智能矿山权威研报与政策汇总。',
      body_md: [
        '# 智能矿山研报',
        '',
        '#### 核心架构图与数据表',
        '',
        '![智慧矿山四层全景架构](./images/specials/smart-mining-4layer-arch.png)',
        '',
        '| 方案 | 吨公里TCO | 较柴油降幅 |',
        '| :--- | :--- | :--- |',
        '| **纯电无人换电** | 0.54元 | **-44.9%** |',
        '',
        '- 官方门户：[国家矿山安全监察局](https://www.chinamine-safety.gov.cn/)',
      ].join('\n'),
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
    const specialHeading = screen.getByText('首期双视角专刊').closest('article');
    fireEvent.click(within(specialHeading!).getByRole('button', { name: '阅读全文' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('利率转向').tagName).toBe('STRONG');
    expect(within(dialog).getByText('content/inbox/').tagName).toBe('CODE');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders dedicated Smart Mining hub with global/china toggle and clickable report links', () => {
    render(<App initialBundle={MOCK_BUNDLE} />);
    const desktopNav = screen.getByRole('navigation', { name: '主栏目导航' });
    fireEvent.click(within(desktopNav).getByRole('button', { name: '智能矿山' }));

    expect(screen.getByText('全球智能矿山与国际研报')).toBeInTheDocument();
    expect(screen.getByText('中国智能矿山与政策动态')).toBeInTheDocument();
    expect(screen.getByText('智能矿山双视角研报精选')).toBeInTheDocument();
    expect(screen.getByText('[全球矿业] Sany unveils cab-less 100-tonne autonomous mining truck')).toBeInTheDocument();
    expect(screen.getByText('国家矿山安监局详解智慧矿山重大应用场景')).toBeInTheDocument();

    // Toggle to China Smart Mining only
    fireEvent.click(screen.getByRole('button', { name: '中国矿山 (1)' }));
    expect(screen.queryByText('[全球矿业] Sany unveils cab-less 100-tonne autonomous mining truck')).not.toBeInTheDocument();
    expect(screen.getByText('国家矿山安监局详解智慧矿山重大应用场景')).toBeInTheDocument();

    // Open Smart Mining special report and verify clickable https link, responsive table, and diagram image
    fireEvent.click(screen.getByRole('button', { name: '阅读全文' }));
    const dialog = screen.getByRole('dialog');
    const link = within(dialog).getByRole('link', { name: '国家矿山安全监察局' });
    expect(link).toHaveAttribute('href', 'https://www.chinamine-safety.gov.cn/');
    expect(link).toHaveAttribute('target', '_blank');
    expect(within(dialog).getByRole('table')).toBeInTheDocument();
    expect(within(dialog).getByText('-44.9%').tagName).toBe('STRONG');
    const img = within(dialog).getByRole('img', { name: '智慧矿山四层全景架构' });
    expect(img).toHaveAttribute('src', './images/specials/smart-mining-4layer-arch.png');
  });
});
