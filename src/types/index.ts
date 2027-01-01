export interface ProfileItem {
  id: string;
  name: string;
  slug: string;
  brand_name: string;
  brand_short: string;
  brand_domain: string;
  accent_color: string;
  is_enabled: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface NewsArticle {
  title: string;
  snippet: string;
  url: string;
  source: string;
  content?: string;
  extracted_at?: string;
}

export interface TrendItem {
  id: string;
  profile_id?: string;
  title: string;
  geo: string;
  approx_traffic: string;
  pub_date: string;
  articles: NewsArticle[];
  articles_json?: string;
  category: string;
  status: 'discovered' | 'drafted' | 'published' | 'ignored';
  video_generated?: number;
  video_path?: string | null;
  video_created_at?: string | null;
  slide_script_json?: string | null;
  created_at?: string;
}

export interface PostItem {
  id: string;
  profile_id?: string;
  trend_id?: string | null;
  trend_title: string;
  geo?: string | null;
  language?: string | null;
  post_content: string;
  comment_content: string;
  source_urls: string[];
  status: 'draft' | 'scheduled' | 'queued' | 'publishing' | 'published' | 'failed';
  fb_post_url?: string | null;
  fb_post_id?: string | null;
  comment_id?: string | null;
  error_message?: string | null;
  screenshot_path?: string | null;
  image_paths?: string[];
  scheduled_at?: string | null;
  published_at?: string | null;
  created_at?: string;
}

export interface ReelItem {
  id: string;
  profile_id?: string;
  trend_id?: string | null;
  geo?: string | null;
  language?: string | null;
  video_path: string;
  video_filename?: string | null;
  caption: string;
  comment_content?: string | null;
  comment_status?: 'idle' | 'commented' | 'failed' | null;
  use_original_audio?: number | boolean | null;
  status: 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed';
  scheduled_at?: string | null;
  published_at?: string | null;
  fb_post_url?: string | null;
  tiktok_post_url?: string | null;
  tiktok_status?: 'idle' | 'publishing' | 'published' | 'failed' | null;
  tiktok_comment_status?: 'idle' | 'commented' | 'failed' | null;
  tiktok_error_message?: string | null;
  tiktok_debug_video_path?: string | null;
  tiktok_screenshot_path?: string | null;
  youtube_post_url?: string | null;
  youtube_status?: 'idle' | 'publishing' | 'published' | 'failed' | null;
  youtube_comment_status?: 'idle' | 'commented' | 'failed' | null;
  youtube_error_message?: string | null;
  youtube_debug_video_path?: string | null;
  youtube_screenshot_path?: string | null;
  zalo_post_url?: string | null;
  zalo_status?: 'idle' | 'publishing' | 'published' | 'failed' | null;
  zalo_comment_status?: 'idle' | 'commented' | 'failed' | null;
  zalo_error_message?: string | null;
  zalo_debug_video_path?: string | null;
  zalo_screenshot_path?: string | null;
  error_message?: string | null;
  screenshot_path?: string | null;
  debug_video_path?: string | null;
  created_at?: string;
}

export interface ActivityLog {
  id: string;
  profile_id?: string;
  level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS';
  action: string;
  message: string;
  details_json?: string | null;
  created_at: string;
}

export type PlaywrightJobType =
  | 'publish_reel_fb'
  | 'publish_reel_tiktok'
  | 'publish_reel_youtube'
  | 'publish_reel_zalo'
  | 'comment_reel_fb'
  | 'comment_reel_tiktok'
  | 'comment_reel_youtube'
  | 'comment_reel_zalo'
  | 'publish_post_fb'
  | 'comment_post_fb';

export type PlaywrightJobStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';

export interface PlaywrightJob {
  id: string;
  profile_id?: string;
  type: PlaywrightJobType;
  target_id: string;
  target_label?: string | null;
  payload_json?: string | null;
  status: PlaywrightJobStatus;
  worker_pid?: number | null;
  heartbeat_at?: string | null;
  result_json?: string | null;
  error_message?: string | null;
  created_at: string;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface PlaywrightQueueSnapshot {
  running: PlaywrightJob | null;
  queued: PlaywrightJob[];
  recent: PlaywrightJob[];
}
