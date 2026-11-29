export type Camp = 'wall_street' | 'china_official' | 'mining_global' | 'mining_china' | 'personal_import';
export type Stance = 'bullish' | 'cautious' | 'neutral' | 'policy';
export type ActiveTab = 'dual' | 'wall_street' | 'china_official' | 'smart_mining' | 'specials';

export interface SourceItem {
  id: string;
  camp: Camp;
  source_id: string;
  source_name: string;
  short_name: string;
  title: string;
  title_zh: string;
  url: string;
  published_at: string;
  raw_snippet: string;
  topics: string[];
  summary_zh: string;
  key_points: string[];
  metrics_cited: string[];
  stance: Stance;
  is_ai_summarized: boolean;
}

export interface DualPerspectiveBrief {
  id: string;
  topic: string;
  headline: string;
  updated_at: string;
  wall_street_angle: string;
  china_official_angle: string;
  divergence_note: string;
  watch_points: string[];
  wall_street_item_ids: string[];
  china_official_item_ids: string[];
  is_ai_generated: boolean;
}

export interface SpecialReport {
  id: string;
  title: string;
  subtitle: string;
  published_at: string;
  source_label: string;
  topics: string[];
  summary_zh: string;
  body_md: string;
  origin_url: string;
}

export interface SourceHealth {
  source_id: string;
  source_name: string;
  camp: Camp;
  status: 'ok' | 'error' | 'skipped';
  fetched_count: number;
  error_message: string;
}

export interface SiteBundle {
  generated_at: string;
  analysis_mode: string;
  stats: {
    total_items: number;
    wall_street_count: number;
    china_official_count: number;
    smart_mining_count?: number;
    personal_import_count: number;
    dual_brief_count: number;
    special_count: number;
  };
  topics: string[];
  source_health: SourceHealth[];
  dual_briefs: DualPerspectiveBrief[];
  items: SourceItem[];
  specials: SpecialReport[];
}
