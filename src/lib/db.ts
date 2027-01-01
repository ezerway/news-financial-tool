import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import { DEFAULT_PROFILE_ID, getCurrentProfileId, sanitizeProfileId } from './profile-context';
import type { ProfileItem } from '@/types';

export const PROFILE_SCOPED_SETTING_KEYS = new Set<string>([
  'active_geos',
  'target_geo',
  'crawler_category',
  'crawler_enabled',
  'multi_geo_native_lang',
  'auto_mode',
  'posts_per_cycle',
  'post_tone',
  'ai_tone',
  'ai_custom_prompt',
  'fb_target_type',
  'fb_page_name',
  'fb_page_url',
  'fb_target_url',
  'fb_asset_id',
  'youtube_channel_url',
  'fb_reel_auto_post',
  'tiktok_auto_post',
  'youtube_auto_post',
  'zalo_auto_post',
  'reel_use_original_audio_default',
  'auto_video_publish_after_post',
  'video_default_template',
  'fb_post_auto_image',
  'fb_post_image_aspect',
  'fb_post_image_theme',
  'redirect_proxy_enabled',
  'daily_commodity_enabled',
  'daily_commodity_window_start',
  'daily_commodity_window_end',
  'daily_commodity_timezone',
  'daily_commodity_items',
  'daily_commodity_widget_duration',
  'daily_commodity_last_run_gold',
  'daily_commodity_last_run_oil',
  'daily_commodity_last_run_gas',
  'webhook_enabled',
  'webhook_secret',
  'webhook_default_action',
  'brand_name',
  'brand_short',
  'brand_domain',
]);

const storageDir = path.join(/*turbopackIgnore: true*/ process.cwd(), 'storage');
if (!fs.existsSync(/*turbopackIgnore: true*/ storageDir)) {
  try {
    fs.mkdirSync(/*turbopackIgnore: true*/ storageDir, { recursive: true });
  } catch { }
}

export const dbPath = path.join(/*turbopackIgnore: true*/ storageDir, 'app.db');

export function initSchema(database: Database.Database) {
  // Set busy timeout to prevent concurrency lock errors on multi-process / external drive
  try {
    database.pragma('busy_timeout = 30000');
  } catch { }

  // Check current journal mode; avoid redundant/locking switches
  try {
    const currentMode = String(database.pragma('journal_mode', { simple: true }) || '').toLowerCase();
    if (currentMode !== 'truncate' && currentMode !== 'delete') {
      try {
        database.pragma('journal_mode = TRUNCATE');
      } catch {
        try {
          database.pragma('journal_mode = DELETE');
        } catch {
          // If locked by another connection, keep current journal mode
        }
      }
    }
  } catch {
    // If pragma journal_mode check fails due to lock, safely ignore
  }

  try {
    database.pragma('synchronous = NORMAL');
  } catch { }

  // Initialize schema
  try {
    database.exec(`
      CREATE TABLE IF NOT EXISTS trends (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        geo TEXT NOT NULL DEFAULT 'VN',
        approx_traffic TEXT,
        pub_date TEXT,
        articles_json TEXT,
        category TEXT DEFAULT 'general',
        status TEXT DEFAULT 'discovered',
        video_generated INTEGER DEFAULT 0,
        video_path TEXT,
        video_created_at DATETIME,
        slide_script_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS posts (
        id TEXT PRIMARY KEY,
        trend_id TEXT,
        trend_title TEXT NOT NULL,
        geo TEXT NOT NULL DEFAULT 'VN',
        language TEXT NOT NULL DEFAULT 'vi',
        post_content TEXT NOT NULL,
        comment_content TEXT NOT NULL,
        source_urls TEXT,
        status TEXT DEFAULT 'draft',
        fb_post_url TEXT,
        fb_post_id TEXT,
        comment_id TEXT,
        error_message TEXT,
        screenshot_path TEXT,
        video_path TEXT,
        image_paths TEXT,
        record_video INTEGER DEFAULT 0,
        scheduled_at DATETIME,
        published_at DATETIME,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(trend_id) REFERENCES trends(id)
      );

      CREATE TABLE IF NOT EXISTS activity_logs (
        id TEXT PRIMARY KEY,
        level TEXT NOT NULL,
        action TEXT NOT NULL,
        message TEXT NOT NULL,
        details_json TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        brand_name TEXT NOT NULL DEFAULT 'Financial News',
        brand_short TEXT NOT NULL DEFAULT 'FN',
        brand_domain TEXT NOT NULL DEFAULT 'financial-news.ezerway.com',
        accent_color TEXT NOT NULL DEFAULT '#6366f1',
        is_enabled INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS profile_settings (
        profile_id TEXT NOT NULL,
        key TEXT NOT NULL,
        value TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (profile_id, key)
      );

      CREATE TABLE IF NOT EXISTS reels (
        id TEXT PRIMARY KEY,
        trend_id TEXT,
        geo TEXT NOT NULL DEFAULT 'VN',
        language TEXT NOT NULL DEFAULT 'vi',
        video_path TEXT NOT NULL,
        video_filename TEXT,
        caption TEXT,
        comment_content TEXT,
        comment_status TEXT DEFAULT 'idle',
        use_original_audio INTEGER DEFAULT 0,
        status TEXT DEFAULT 'draft',
        scheduled_at DATETIME,
        published_at DATETIME,
        fb_post_url TEXT,
        tiktok_post_url TEXT,
        tiktok_status TEXT DEFAULT 'idle',
        tiktok_error_message TEXT,
        tiktok_debug_video_path TEXT,
        tiktok_screenshot_path TEXT,
        screenshot_path TEXT,
        debug_video_path TEXT,
        error_message TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS playwright_jobs (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        target_id TEXT NOT NULL,
        target_label TEXT,
        payload_json TEXT,
        status TEXT NOT NULL DEFAULT 'queued',
        worker_pid INTEGER,
        heartbeat_at DATETIME,
        result_json TEXT,
        error_message TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        started_at DATETIME,
        finished_at DATETIME
      );

      CREATE TABLE IF NOT EXISTS click_analytics (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        target_url TEXT NOT NULL,
        target_host TEXT,
        ref_platform TEXT DEFAULT 'direct',
        post_id TEXT,
        locale TEXT DEFAULT 'vi',
        user_agent TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_reels_status_scheduled ON reels(status, scheduled_at);
      CREATE INDEX IF NOT EXISTS idx_trends_geo ON trends(geo);
      CREATE INDEX IF NOT EXISTS idx_playwright_jobs_status_created ON playwright_jobs(status, created_at);
      CREATE INDEX IF NOT EXISTS idx_playwright_jobs_target_type_status ON playwright_jobs(target_id, type, status);
      CREATE INDEX IF NOT EXISTS idx_click_analytics_platform_date ON click_analytics(ref_platform, created_at);
      CREATE INDEX IF NOT EXISTS idx_click_analytics_post_id ON click_analytics(post_id);
    `);
  } catch (err: any) {
    if (!err.message?.includes('already exists')) {
      console.warn('Database schema exec notice:', err.message);
    }
  }

  // Safe migration for video_path, fb_post_url, screenshot_path, debug_video_path if tables already exist
  try {
    database.exec(`ALTER TABLE posts ADD COLUMN video_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE posts ADD COLUMN image_paths TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE posts ADD COLUMN record_video INTEGER DEFAULT 0`);
  } catch { }
  try {
    database.exec(`ALTER TABLE posts ADD COLUMN geo TEXT NOT NULL DEFAULT 'VN'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE posts ADD COLUMN language TEXT NOT NULL DEFAULT 'vi'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN geo TEXT NOT NULL DEFAULT 'VN'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN language TEXT NOT NULL DEFAULT 'vi'`);
  } catch { }
  try {
    database.exec(`
      UPDATE posts 
      SET geo = (SELECT geo FROM trends WHERE trends.id = posts.trend_id)
      WHERE posts.trend_id IS NOT NULL 
        AND (posts.geo IS NULL OR posts.geo = 'VN')
        AND EXISTS (SELECT 1 FROM trends WHERE trends.id = posts.trend_id AND trends.geo != 'VN')
    `);
  } catch { }
  try {
    database.exec(`
      UPDATE reels 
      SET geo = (SELECT geo FROM trends WHERE trends.id = reels.trend_id)
      WHERE reels.trend_id IS NOT NULL 
        AND (reels.geo IS NULL OR reels.geo = 'VN')
        AND EXISTS (SELECT 1 FROM trends WHERE trends.id = reels.trend_id AND trends.geo != 'VN')
    `);
  } catch { }
  try {
    database.exec(`CREATE INDEX IF NOT EXISTS idx_posts_geo ON posts(geo)`);
  } catch { }
  try {
    database.exec(`CREATE INDEX IF NOT EXISTS idx_reels_geo ON reels(geo)`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN fb_post_url TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN screenshot_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN debug_video_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN tiktok_post_url TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN tiktok_status TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN tiktok_error_message TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN tiktok_debug_video_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN tiktok_screenshot_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN comment_content TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN comment_status TEXT DEFAULT 'idle'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN tiktok_comment_status TEXT DEFAULT 'idle'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN youtube_post_url TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN youtube_status TEXT DEFAULT 'idle'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN youtube_comment_status TEXT DEFAULT 'idle'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN youtube_error_message TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN youtube_debug_video_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN youtube_screenshot_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN zalo_post_url TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN zalo_status TEXT DEFAULT 'idle'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN zalo_comment_status TEXT DEFAULT 'idle'`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN zalo_error_message TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN zalo_debug_video_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN zalo_screenshot_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN trend_id TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE trends ADD COLUMN video_generated INTEGER DEFAULT 0`);
  } catch { }
  try {
    database.exec(`ALTER TABLE trends ADD COLUMN video_path TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE trends ADD COLUMN video_created_at DATETIME`);
  } catch { }
  try {
    database.exec(`ALTER TABLE trends ADD COLUMN slide_script_json TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN slide_script_json TEXT`);
  } catch { }
  try {
    database.exec(`ALTER TABLE reels ADD COLUMN use_original_audio INTEGER DEFAULT 0`);
  } catch { }
  try {
    database.exec(`ALTER TABLE posts ADD COLUMN external_id TEXT`);
  } catch { }
  try {
    database.exec(`CREATE INDEX IF NOT EXISTS idx_posts_external_id ON posts(external_id)`);
  } catch { }
  try {
    database.exec(`UPDATE reels SET status = 'published' WHERE status != 'published' AND (tiktok_status = 'published' OR youtube_status = 'published' OR zalo_status = 'published')`);
  } catch { }

  // Insert default settings if not exists
  try {
    const defaultSettings: Record<string, string> = {
      gemini_api_key: process.env.GEMINI_API_KEY || '',
      target_geo: 'VN',
      post_tone: 'finance_news', // finance_news, viral_engaging, concise
      auto_mode: 'false',
      developer_mode: 'false',
      tiktok_auto_post: 'true',
      youtube_auto_post: 'true',
      youtube_channel_url: '',
      zalo_auto_post: 'true',
      reel_use_original_audio_default: 'false',
      browser_notify_enabled: 'true',
      telegram_notify_enabled: 'false',
      telegram_bot_token: process.env.TELEGRAM_BOT_TOKEN || '',
      telegram_chat_id: process.env.TELEGRAM_CHAT_ID || '',
      slack_notify_enabled: 'false',
      slack_webhook_url: process.env.SLACK_WEBHOOK_URL || '',
      notify_on_success: 'true',
      notify_on_failure: 'true',
      fb_target_url: 'https://www.facebook.com/',
      crawler_interval_minutes: '60',
      crawler_category: '3',
      filter_keywords: 'tài chính, chứng khoán, ngân hàng, bất động sản, kinh tế, crypto, usd, vàng, lạm phát',
      posts_per_cycle: '1',
      redirect_proxy_enabled: 'true',
      video_default_template: 'random',
      multi_geo_native_lang: 'true',
      active_geos: JSON.stringify(['VN', 'US', 'SG', 'GB', 'JP']),
      ollama_enabled: 'false',
      ollama_endpoint: 'http://127.0.0.1:11434',
      ollama_model: 'qwen2.5:3b',
      ollama_role: 'extract_only',
      ollama_timeout_seconds: '180',
      ollama_extract_enabled: 'true',
      ollama_post_mode: 'fallback', // 'disabled' | 'fallback' | 'primary'
      ollama_post_model: '',
      ollama_video_mode: 'fallback', // 'disabled' | 'fallback' | 'primary'
      ollama_video_model: '',
      daily_commodity_enabled: 'true',
      daily_commodity_window_start: '8',
      daily_commodity_window_end: '9',
      daily_commodity_timezone: 'Asia/Ho_Chi_Minh',
      daily_commodity_items: JSON.stringify(['gold', 'oil']),
      daily_commodity_widget_duration: '21',
      daily_commodity_last_run_gold: '',
      daily_commodity_last_run_oil: '',
      daily_commodity_last_run_gas: '',
      fb_post_auto_image: 'true',
      fb_post_image_aspect: '4:5',
      fb_post_image_theme: 'random',
      webhook_enabled: 'false',
      webhook_secret: '',
      webhook_default_action: 'draft',
      crawler_enabled: 'true',
      brand_name: 'Financial News',
      brand_short: 'FN',
      brand_domain: 'financial-news.ezerway.com',
      fb_asset_id: '',
    };

    const insertSettingStmt = database.prepare(`
      INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
    `);

    for (const [key, value] of Object.entries(defaultSettings)) {
      insertSettingStmt.run(key, value);
    }

    // Seed default workspace profile
    database.prepare(`
      INSERT OR IGNORE INTO profiles (id, name, slug, brand_name, brand_short, brand_domain, accent_color, is_enabled, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0)
    `).run(DEFAULT_PROFILE_ID, 'Financial News', DEFAULT_PROFILE_ID, 'Financial News', 'FN', 'financial-news.ezerway.com', '#6366f1');

    // Idempotent profile_id columns on core tables
    const profileTables = ['trends', 'posts', 'reels', 'activity_logs', 'playwright_jobs'];
    for (const tbl of profileTables) {
      try {
        const cols = database.pragma(`table_info(${tbl})`) as { name: string }[];
        if (cols.length > 0 && !cols.some((c) => c.name === 'profile_id')) {
          database.exec(`ALTER TABLE ${tbl} ADD COLUMN profile_id TEXT NOT NULL DEFAULT '${DEFAULT_PROFILE_ID}'`);
        }
      } catch { }
    }

    // Composite indexes for workspace-scoped queries
    try {
      database.exec(`
        CREATE INDEX IF NOT EXISTS idx_trends_profile_geo ON trends(profile_id, geo);
        CREATE INDEX IF NOT EXISTS idx_posts_profile_created ON posts(profile_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_reels_profile_status ON reels(profile_id, status);
        CREATE INDEX IF NOT EXISTS idx_logs_profile_created ON activity_logs(profile_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_jobs_profile_status ON playwright_jobs(profile_id, status);
      `);
    } catch { }

    // One-time backfill of profile-scoped settings into profile_settings for default profile
    try {
      const insertProfileSetting = database.prepare(`
        INSERT OR IGNORE INTO profile_settings (profile_id, key, value)
        VALUES (?, ?, ?)
      `);
      for (const key of PROFILE_SCOPED_SETTING_KEYS) {
        const row = database.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
        if (row) {
          insertProfileSetting.run(DEFAULT_PROFILE_ID, key, row.value);
        } else if (key in defaultSettings) {
          insertProfileSetting.run(DEFAULT_PROFILE_ID, key, defaultSettings[key]);
        }
      }
    } catch { }
  } catch { }

  // Tự động kiểm tra và đồng bộ trạng thái xu hướng không hợp lệ
  try {
    repairInconsistentTrendStatuses(database);
  } catch { }
}

export function repairInconsistentTrendStatuses(database: Database.Database) {
  try {
    // Tìm các xu hướng bị đánh dấu là 'published' nhưng thực tế chưa có link nguồn báo chí hợp lệ
    const publishedTrends = database.prepare(`
      SELECT id, title, articles_json FROM trends 
      WHERE status = 'published'
    `).all() as { id: string; title: string; articles_json?: string }[];

    let fixedCount = 0;
    for (const t of publishedTrends) {
      let hasValidSources = false;
      try {
        const parsed = JSON.parse(t.articles_json || '[]');
        hasValidSources = Array.isArray(parsed) && parsed.some((a: any) => a.url && !a.url.includes('google.com'));
      } catch { }

      if (!hasValidSources) {
        database.prepare(`UPDATE trends SET status = 'discovered' WHERE id = ?`).run(t.id);
        fixedCount++;
      }
    }

    if (fixedCount > 0) {
      console.log(`[DB Auto-Repair] Đã phát hiện và sửa trạng thái cho ${fixedCount} xu hướng chưa có source link nhưng bị báo là 'published'.`);
    }

    // Tự động giải phóng các xu hướng cũ đã đăng hoặc tạo bản thảo hơn 1 ngày về 'discovered' nếu không có bài viết nào trong vòng 24 giờ (theo đúng profile_id)
    const resetResult = database.prepare(`
      UPDATE trends
      SET status = 'discovered'
      WHERE status IN ('published', 'drafted')
        AND NOT EXISTS (
          SELECT 1 FROM posts
          WHERE posts.profile_id = trends.profile_id
            AND posts.status != 'failed'
            AND datetime(COALESCE(posts.published_at, posts.created_at)) >= datetime('now', '-1 day')
            AND (
              posts.trend_id = trends.id
              OR LOWER(TRIM(posts.trend_title)) = LOWER(TRIM(trends.title))
            )
        )
    `).run();

    if (resetResult.changes > 0) {
      console.log(`[DB Auto-Repair] Đã cập nhật ${resetResult.changes} xu hướng cũ (> 1 ngày) về trạng thái 'discovered' để cho phép khai thác lại.`);
    }
  } catch (err: any) {
    console.error('Error repairing inconsistent trend statuses:', err.message);
  }
}

function isBuildPhase(): boolean {
  return Boolean(
    process.env.NEXT_PHASE === 'phase-production-build' ||
    process.env.npm_lifecycle_event === 'build' ||
    (typeof process !== 'undefined' &&
      Array.isArray(process.argv) &&
      process.argv.some((a) => a.includes('build')))
  );
}

declare global {
  // eslint-disable-next-line no-var
  var __trendpulse_db: Database.Database | undefined;
}

function createDatabaseConnection(): Database.Database {
  if (globalThis.__trendpulse_db && globalThis.__trendpulse_db.open) {
    return globalThis.__trendpulse_db;
  }

  // During Next.js build, route configs are collected statically.
  // Using in-memory avoids file locking issues with running daemons on VPS.
  if (isBuildPhase()) {
    try {
      const memDb = new Database(':memory:');
      initSchema(memDb);
      globalThis.__trendpulse_db = memDb;
      return memDb;
    } catch {
      const fallbackDb = new Database(':memory:');
      globalThis.__trendpulse_db = fallbackDb;
      return fallbackDb;
    }
  }

  try {
    const db = new Database(dbPath, { timeout: 30000 });
    initSchema(db);
    globalThis.__trendpulse_db = db;
    return db;
  } catch (err: any) {
    console.error('Lỗi khi mở SQLite database:', err.message);

    // If database is locked (SQLITE_BUSY) during Next.js worker evaluation
    if (err.code === 'SQLITE_BUSY' || err.message?.includes('database is locked')) {
      console.warn('SQLite database is locked, using in-memory fallback for current worker/process.');
      try {
        const memDb = new Database(':memory:');
        initSchema(memDb);
        globalThis.__trendpulse_db = memDb;
        return memDb;
      } catch {
        const fallbackDb = new Database(':memory:');
        globalThis.__trendpulse_db = fallbackDb;
        return fallbackDb;
      }
    }

    // If corrupted or malformed (WAL/SHM desync on external drive)
    if (err.message?.includes('malformed') || err.message?.includes('corrupt')) {
      console.warn('Phát hiện SQLite database malformed, đang tự động phục hồi...');

      const walFile = path.join(/*turbopackIgnore: true*/ storageDir, 'app.db-wal');
      const shmFile = path.join(/*turbopackIgnore: true*/ storageDir, 'app.db-shm');

      // 1. Remove stale WAL & SHM files
      if (fs.existsSync(/*turbopackIgnore: true*/ walFile)) {
        try { fs.unlinkSync(/*turbopackIgnore: true*/ walFile); } catch { }
      }
      if (fs.existsSync(/*turbopackIgnore: true*/ shmFile)) {
        try { fs.unlinkSync(/*turbopackIgnore: true*/ shmFile); } catch { }
      }

      // 2. Try reopening
      try {
        const retryDb = new Database(dbPath, { timeout: 30000 });
        const check = retryDb.pragma('integrity_check') as any[];
        if (check?.[0]?.integrity_check === 'ok') {
          console.log('Phục hồi thành công sau khi dọn dẹp WAL/SHM!');
          initSchema(retryDb);
          globalThis.__trendpulse_db = retryDb;
          return retryDb;
        }
      } catch (retryErr: any) {
        console.error('Thử lại sau khi xóa WAL/SHM thất bại:', retryErr.message);
      }

      // 3. If still malformed, preserve backup of corrupted db and create fresh database
      const corruptBackup = path.join(/*turbopackIgnore: true*/ storageDir, `app_corrupted_${Date.now()}.db`);
      try {
        fs.renameSync(dbPath, corruptBackup);
        console.warn(`Đã lưu bản sao database hỏng tại: ${corruptBackup}`);
      } catch { }

      const freshDb = new Database(dbPath, { timeout: 30000 });
      initSchema(freshDb);
      globalThis.__trendpulse_db = freshDb;
      return freshDb;
    }

    throw err;
  }
}

let activeDb: Database.Database = createDatabaseConnection();

export function checkpointDb(): void {
  try {
    activeDb.pragma('wal_checkpoint(TRUNCATE)');
  } catch (err) {
    console.error('Error checkpointing WAL:', err);
  }
}

export function reloadDb(): void {
  try {
    if (activeDb && activeDb.open) {
      activeDb.close();
    }
  } catch (err) {
    console.error('Error closing active db:', err);
  }
  globalThis.__trendpulse_db = undefined;
  activeDb = createDatabaseConnection();
}

export async function backupDb(destPath: string): Promise<void> {
  checkpointDb();
  await activeDb.backup(destPath);
}

const db = new Proxy({} as Database.Database, {
  get(target, prop) {
    const val = (activeDb as any)[prop];
    return typeof val === 'function' ? val.bind(activeDb) : val;
  },
  set(target, prop, value) {
    (activeDb as any)[prop] = value;
    return true;
  },
});

export function logActivity(level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS', action: string, message: string, details?: unknown, profileId?: string) {
  const id = 'log_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const detailsJson = details ? JSON.stringify(details) : null;
  const activeProfile = sanitizeProfileId(profileId) || getCurrentProfileId();
  try {
    db.prepare(`
      INSERT INTO activity_logs (id, profile_id, level, action, message, details_json)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, activeProfile, level, action, message, detailsJson);
  } catch {
    db.prepare(`
      INSERT INTO activity_logs (id, level, action, message, details_json)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, level, action, message, detailsJson);
  }
  console.log(`[${level}] [${activeProfile}] [${action}] ${message}`);
  return id;
}

/**
 * Tự động xóa các bản ghi nhật ký (activity_logs) cũ hơn số ngày chỉ định (mặc định 1 ngày)
 */
export function cleanOldActivityLogs(days = 1): { deletedCount: number } {
  const safeDays = Math.max(1, Number(days) || 1);
  try {
    const info = db.prepare(`
      DELETE FROM activity_logs
      WHERE created_at < datetime('now', '-' || ? || ' days')
    `).run(safeDays);

    const deletedCount = Number(info.changes || 0);
    if (deletedCount > 0) {
      console.log(`🧹 Đã dọn dẹp ${deletedCount} bản ghi nhật ký (activity_logs) cũ hơn ${safeDays} ngày.`);
    }
    return { deletedCount };
  } catch (err: any) {
    console.error('Lỗi khi dọn dẹp activity_logs cũ:', err?.message);
    return { deletedCount: 0 };
  }
}

export function getSetting(key: string, defaultValue = '', profileId?: string): string {
  if (PROFILE_SCOPED_SETTING_KEYS.has(key)) {
    const activeProfile = sanitizeProfileId(profileId) || getCurrentProfileId();
    try {
      const pRow = db
        .prepare('SELECT value FROM profile_settings WHERE profile_id = ? AND key = ?')
        .get(activeProfile, key) as { value: string } | undefined;
      if (pRow) return pRow.value;
    } catch { }
    if (activeProfile !== DEFAULT_PROFILE_ID) {
      return defaultValue;
    }
  }
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  return row ? row.value : defaultValue;
}

export function setSetting(key: string, value: string, profileId?: string): void {
  if (PROFILE_SCOPED_SETTING_KEYS.has(key)) {
    const activeProfile = sanitizeProfileId(profileId) || getCurrentProfileId();
    db.prepare(`
      INSERT INTO profile_settings (profile_id, key, value, updated_at)
      VALUES (?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(profile_id, key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
    `).run(activeProfile, key, value);
    // Keep global settings table in sync for default profile backward-compat
    if (activeProfile === DEFAULT_PROFILE_ID) {
      db.prepare(`
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
      `).run(key, value);
    }
    return;
  }
  db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(key, value);
}

export function getAllSettings(profileId?: string): Record<string, string> {
  const activeProfile = sanitizeProfileId(profileId) || getCurrentProfileId();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map: Record<string, string> = {};
  for (const r of rows) {
    map[r.key] = r.value;
  }
  try {
    const pRows = db
      .prepare('SELECT key, value FROM profile_settings WHERE profile_id = ?')
      .all(activeProfile) as { key: string; value: string }[];
    for (const r of pRows) {
      map[r.key] = r.value;
    }
  } catch { }
  return map;
}

export function listProfiles(): ProfileItem[] {
  try {
    return db
      .prepare('SELECT * FROM profiles ORDER BY sort_order ASC, created_at ASC')
      .all() as ProfileItem[];
  } catch {
    return [];
  }
}

export function getProfileById(id: string): ProfileItem | undefined {
  const safeId = sanitizeProfileId(id);
  if (!safeId) return undefined;
  try {
    return db.prepare('SELECT * FROM profiles WHERE id = ?').get(safeId) as ProfileItem | undefined;
  } catch {
    return undefined;
  }
}

export function createProfile(input: {
  name: string;
  brand_name?: string;
  brand_short?: string;
  brand_domain?: string;
  accent_color?: string;
  is_enabled?: number;
  cloneFromProfileId?: string;
}): ProfileItem {
  const cleanName = String(input.name || '').trim() || 'New Workspace';
  const baseSlug = sanitizeProfileId(cleanName.replace(/\s+/g, '-')) || 'workspace';
  const suffix = Math.random().toString(36).slice(2, 6);
  const id = `prof_${baseSlug.slice(0, 20)}_${suffix}`;
  const slug = `${baseSlug}-${suffix}`;
  const brandName = (input.brand_name || cleanName).trim();
  const brandShort = (input.brand_short || brandName.slice(0, 2).toUpperCase()).trim().slice(0, 4);
  const brandDomain = (input.brand_domain || 'financial-news.ezerway.com').trim();
  const accentColor = (input.accent_color || '#6366f1').trim();
  const isEnabled = input.is_enabled === 0 ? 0 : 1;

  const maxSortRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM profiles').get() as { m: number };
  const nextSort = (maxSortRow?.m ?? 0) + 1;

  db.prepare(`
    INSERT INTO profiles (id, name, slug, brand_name, brand_short, brand_domain, accent_color, is_enabled, sort_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, cleanName, slug, brandName, brandShort, brandDomain, accentColor, isEnabled, nextSort);

  // Clone profile-scoped settings if requested, otherwise copy safe defaults
  const insertStmt = db.prepare(`
    INSERT OR IGNORE INTO profile_settings (profile_id, key, value)
    VALUES (?, ?, ?)
  `);
  if (input.cloneFromProfileId) {
    const sourceId = sanitizeProfileId(input.cloneFromProfileId) || DEFAULT_PROFILE_ID;
    const rows = db
      .prepare('SELECT key, value FROM profile_settings WHERE profile_id = ?')
      .all(sourceId) as { key: string; value: string }[];
    for (const r of rows) {
      if (r.key === 'webhook_secret') continue;
      insertStmt.run(id, r.key, r.value);
    }
  }
  insertStmt.run(id, 'brand_name', brandName);
  insertStmt.run(id, 'brand_short', brandShort);
  insertStmt.run(id, 'brand_domain', brandDomain);
  insertStmt.run(id, 'crawler_enabled', 'true');
  insertStmt.run(id, 'daily_commodity_enabled', 'false');

  return getProfileById(id)!;
}

export function updateProfile(
  id: string,
  patch: Partial<Pick<ProfileItem, 'name' | 'brand_name' | 'brand_short' | 'brand_domain' | 'accent_color' | 'is_enabled' | 'sort_order'>>
): ProfileItem | undefined {
  const existing = getProfileById(id);
  if (!existing) return undefined;

  const nextName = patch.name !== undefined ? String(patch.name).trim() || existing.name : existing.name;
  const nextBrandName = patch.brand_name !== undefined ? String(patch.brand_name).trim() || existing.brand_name : existing.brand_name;
  const nextBrandShort = patch.brand_short !== undefined ? String(patch.brand_short).trim().slice(0, 4) || existing.brand_short : existing.brand_short;
  const nextBrandDomain = patch.brand_domain !== undefined ? String(patch.brand_domain).trim() || existing.brand_domain : existing.brand_domain;
  const nextAccent = patch.accent_color !== undefined ? String(patch.accent_color).trim() || existing.accent_color : existing.accent_color;
  const nextEnabled = patch.is_enabled !== undefined ? (patch.is_enabled ? 1 : 0) : existing.is_enabled;
  const nextSort = patch.sort_order !== undefined ? Number(patch.sort_order) || 0 : existing.sort_order;

  db.prepare(`
    UPDATE profiles
    SET name = ?, brand_name = ?, brand_short = ?, brand_domain = ?, accent_color = ?, is_enabled = ?, sort_order = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(nextName, nextBrandName, nextBrandShort, nextBrandDomain, nextAccent, nextEnabled, nextSort, existing.id);

  setSetting('brand_name', nextBrandName, existing.id);
  setSetting('brand_short', nextBrandShort, existing.id);
  setSetting('brand_domain', nextBrandDomain, existing.id);

  return getProfileById(existing.id);
}

export function deleteProfile(id: string): { deleted: boolean; error?: string } {
  const safeId = sanitizeProfileId(id);
  if (!safeId || safeId === DEFAULT_PROFILE_ID) {
    return { deleted: false, error: 'Cannot delete default profile' };
  }
  const existing = getProfileById(safeId);
  if (!existing) {
    return { deleted: false, error: 'Profile not found' };
  }

  db.prepare('DELETE FROM profile_settings WHERE profile_id = ?').run(safeId);
  db.prepare('DELETE FROM profiles WHERE id = ?').run(safeId);

  try {
    const profileDir = path.join(/*turbopackIgnore: true*/ storageDir, 'profiles', safeId);
    if (fs.existsSync(/*turbopackIgnore: true*/ profileDir)) {
      fs.rmSync(/*turbopackIgnore: true*/ profileDir, { recursive: true, force: true });
    }
  } catch { }

  return { deleted: true };
}

export function isDeveloperMode(): boolean {
  try {
    return getSetting('developer_mode', 'false') === 'true';
  } catch {
    return false;
  }
}

export function isRedirectProxyEnabled(): boolean {
  try {
    const val = getSetting('redirect_proxy_enabled', 'true');
    return val !== 'false' && val !== '0';
  } catch {
    return true;
  }
}

export function getDefaultVideoTemplate(): string {
  try {
    return getSetting('video_default_template', 'random') || 'random';
  } catch {
    return 'random';
  }
}

export function isAutoVideoPublishAfterPostEnabled(): boolean {
  try {
    const val = getSetting('auto_video_publish_after_post', 'false');
    return val === 'true' || val === '1';
  } catch {
    return false;
  }
}

export function isFbPostAutoImageEnabled(): boolean {
  try {
    const val = getSetting('fb_post_auto_image', 'true');
    return val !== 'false' && val !== '0';
  } catch {
    return true;
  }
}

export function getFbPostImageAspect(): '4:5' | '1:1' {
  try {
    return getSetting('fb_post_image_aspect', '4:5') === '1:1' ? '1:1' : '4:5';
  } catch {
    return '4:5';
  }
}

export function getFbPostImageTheme(): string {
  try {
    return getSetting('fb_post_image_theme', 'random') || 'random';
  } catch {
    return 'random';
  }
}

export function getBrandName(): string {
  try {
    return getSetting('brand_name', 'Financial News').trim() || 'Financial News';
  } catch {
    return 'Financial News';
  }
}

export function getBrandShort(): string {
  try {
    const val = getSetting('brand_short', '').trim();
    if (val) return val.slice(0, 4).toUpperCase();
    const name = getBrandName();
    const words = name.split(/\s+/).filter(Boolean);
    if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
    return name.slice(0, 2).toUpperCase() || 'FN';
  } catch {
    return 'FN';
  }
}

export function getBrandDomain(): string {
  try {
    return getSetting('brand_domain', 'financial-news.ezerway.com').trim() || 'financial-news.ezerway.com';
  } catch {
    return 'financial-news.ezerway.com';
  }
}

export function withFbAssetId(url: string, assetIdOverride?: string): string {
  const assetId = (assetIdOverride !== undefined ? assetIdOverride : getSetting('fb_asset_id', '')).trim();
  if (!assetId) return url;
  try {
    const parsed = new URL(url);
    if (parsed.hostname.toLowerCase() === 'business.facebook.com') {
      parsed.searchParams.set('asset_id', assetId);
      return parsed.toString();
    }
  } catch {
    // ignore invalid URL
  }
  return url;
}

export function resolveHeadless(preferredHeadless = true): boolean {
  if (isDeveloperMode()) {
    // Trên Linux VPS không có màn hình GUI ($DISPLAY), nếu chưa cấu hình Xvfb ảo thì bắt buộc chạy headless để tránh crash
    if (process.platform === 'linux' && !process.env.DISPLAY) {
      return true;
    }
    return false;
  }
  return preferredHeadless;
}

export function isFbReelAutoPostEnabled(): boolean {
  try {
    return getSetting('fb_reel_auto_post', 'true') === 'true';
  } catch {
    return true;
  }
}

export function isTikTokAutoPostEnabled(): boolean {
  try {
    return getSetting('tiktok_auto_post', 'true') === 'true';
  } catch {
    return true;
  }
}

export function isYouTubeAutoPostEnabled(): boolean {
  try {
    return getSetting('youtube_auto_post', 'true') === 'true';
  } catch {
    return true;
  }
}

export function isZaloAutoPostEnabled(): boolean {
  try {
    return getSetting('zalo_auto_post', 'true') === 'true';
  } catch {
    return true;
  }
}

export function isReelOriginalAudioDefaultEnabled(): boolean {
  try {
    return getSetting('reel_use_original_audio_default', 'false') === 'true';
  } catch {
    return false;
  }
}

export function getYouTubeChannelUrl(): string {
  try {
    return getSetting('youtube_channel_url', '').trim();
  } catch {
    return '';
  }
}

export function parseYouTubeChannelHandle(urlOrHandle: string): string {
  if (!urlOrHandle) return '';
  let clean = urlOrHandle.trim();
  // Strip trailing slashes
  clean = clean.replace(/\/+$/, '');
  // Extract handle from URL if full URL is given (e.g. https://www.youtube.com/@channel or https://youtube.com/@channel)
  const match = clean.match(/(?:https?:\/\/)?(?:www\.)?youtube\.com\/(?:@|c\/|channel\/)?([^\s\/?#]+)/i);
  if (match && match[1]) {
    const raw = match[1];
    return raw.startsWith('@') ? raw : `@${raw}`;
  }
  // If it's already a handle
  if (clean.startsWith('@')) return clean;
  // If user only typed the name
  return `@${clean.replace(/^https?:\/\//i, '').replace(/^[^\/]+\//, '')}`;
}

export function isNativeLanguageEnabled(): boolean {
  try {
    return getSetting('multi_geo_native_lang', 'true') === 'true';
  } catch {
    return true;
  }
}

export function getActiveGeos(): string[] {
  try {
    const raw = getSetting('active_geos', '["VN","US","SG","GB","JP"]');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['VN', 'US', 'SG', 'GB', 'JP'];
  } catch {
    return ['VN', 'US', 'SG', 'GB', 'JP'];
  }
}

export function resolveTargetLanguage(geo = 'VN'): string {
  if (!isNativeLanguageEnabled()) {
    return 'vi';
  }
  const upperGeo = (geo || 'VN').toUpperCase();
  switch (upperGeo) {
    case 'VN':
      return 'vi';
    case 'JP':
      return 'ja';
    case 'US':
    case 'GB':
    case 'SG':
    case 'IN':
      return 'en';
    default:
      return 'en';
  }
}

export default db;

