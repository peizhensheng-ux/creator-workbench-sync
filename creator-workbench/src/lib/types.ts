export type Market = "domestic" | "overseas";

export type Platform =
  | "xiaohongshu"
  | "douyin"
  | "bilibili"
  | "wechat_channels"
  | "tiktok"
  | "instagram"
  | "threads"
  | "youtube"
  | "x"
  | "reddit"
  | "pinterest"
  | "google_trends";

export type WatchlistType = "keyword" | "account" | "subreddit";
export type TrackType = "taoism_cn" | "taoist_meditation_en" | "affiliate_ai" | "affiliate_tech";

export interface WatchlistItem {
  id: number;
  market: Market;
  platform: Platform;
  type: WatchlistType;
  track: TrackType;
  value: string;
  label: string;
  enabled: number;
  created_at: string;
}

export interface TrendItem {
  id: number;
  external_id: string;
  market: Market;
  platform: Platform;
  track: TrackType;
  keyword: string;
  title: string;
  author: string;
  url: string;
  views: number;
  likes: number;
  comments_count: number;
  is_outlier: number;
  summary: string;
  opening_hook: string;
  raw_json: string;
  fetched_at: string;
}

export interface CommentInsight {
  id: number;
  trend_id: number | null;
  product_id: number | null;
  source_platform: string;
  source_title: string;
  category: "question" | "complaint" | "recommendation" | "want_more";
  quote: string;
  likes: number;
  created_at: string;
}

export interface AccountItem {
  id: number;
  name: string;
  handle: string;
  market: Market;
  platform: Platform;
  language: "zh" | "en";
  niche: string;
  cta_template: string;
  followers: number;
  created_at: string;
}

export type ContentStatus = "idea" | "drafting" | "scheduled" | "published";
export type ContentFormat = "video" | "carousel" | "post";

export interface ContentPost {
  id: number;
  title: string;
  market: Market;
  language: "zh" | "en";
  format: ContentFormat;
  status: ContentStatus;
  target_platforms: string; // JSON string array
  account_ids: string; // JSON number array
  source_trend_id: number | null;
  reference_notes: string;
  hook: string;
  body: string;
  cta: string;
  tags: string;
  scheduled_date: string;
  published_url: string;
  created_at: string;
  updated_at: string;
}

export type ProductCategory = "ai_tool" | "tech_gadget";

export interface AffiliateProduct {
  id: number;
  name_cn: string;
  name_en: string;
  category: ProductCategory;
  brand: string;
  asin: string;
  price_usd: number;
  affiliate_network: string;
  commission_rate: string;
  affiliate_url: string;
  image_url: string;
  holiday_tags: string; // JSON string array e.g. ["christmas", "bfcm"]
  rating: number;
  priority: "high" | "medium" | "low";
  domestic_feedback: string; // JSON summary/quotes
  overseas_feedback: string; // JSON summary/quotes
  verified_pros: string; // JSON string array
  hidden_cons: string; // JSON string array
  best_for: string;
  avoid_for: string;
  review_draft: string;
  created_at: string;
  updated_at: string;
}

export interface HolidayCampaign {
  id: number;
  slug: string;
  name: string;
  date_label: string;
  target_category: string;
  audience: string;
  product_ids: string; // JSON number array
  generated_guide: string;
  created_at: string;
  updated_at: string;
}

export type KnowledgeCategory =
  | "taoism_material"
  | "meditation_guide"
  | "viral_hook"
  | "audience_pain"
  | "product_insight"
  | "holiday_template";

export interface KnowledgeItem {
  id: number;
  title: string;
  category: KnowledgeCategory;
  tags: string; // comma-separated
  source_type: string;
  source_url: string;
  content: string;
  file_path: string;
  created_at: string;
  updated_at: string;
}

export interface MonidRunLog {
  id: number;
  run_id: string;
  provider: string;
  endpoint: string;
  purpose: string;
  status: string;
  cost_usd: number;
  is_free: number;
  duration_ms: number;
  error_message: string;
  created_at: string;
}

export interface AppSettings {
  daily_budget_usd: number;
  cron_enabled: boolean;
  cron_time: string; // HH:MM
  cron_interval_days: number; // 1 | 2 | 3
  include_paid_in_cron: boolean;
  custom_llm_base_url: string;
  custom_llm_api_key: string;
  custom_llm_model: string;
  site_sync_mode: "wordpress" | "local_dir" | "webhook";
  wp_site_url: string;
  wp_username: string;
  wp_app_password: string;
  local_posts_dir: string;
  webhook_url: string;
  webhook_secret: string;
  impact_account_sid: string;
  impact_auth_token: string;
  partnerboost_token: string;
}
