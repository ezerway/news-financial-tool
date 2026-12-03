import fs from 'fs';
import path from 'path';
import db, { logActivity } from '@/lib/db';
import { parseDate } from '@/lib/date';
import { getStorageDir } from '@/services/playwright/session';

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

export function getDirStats(dirPath: string): { count: number; sizeBytes: number } {
  let count = 0;
  let sizeBytes = 0;

  if (fs.existsSync(/*turbopackIgnore: true*/ dirPath)) {
    try {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ dirPath);
      for (const file of files) {
        if (file === '.gitkeep' || file.startsWith('.')) continue;
        const filePath = path.join(/*turbopackIgnore: true*/ dirPath, file);
        try {
          const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
          if (stat.isFile()) {
            count++;
            sizeBytes += stat.size;
          }
        } catch {}
      }
    } catch {}
  }

  return { count, sizeBytes };
}

export interface CleanupResult {
  success: boolean;
  deletedTrends?: number;
  deletedPosts?: number;
  deletedReels?: number;
  deletedVideos: number;
  deletedScreenshots: number;
  deletedImages?: number;
  freedBytes: number;
  freedFormatted: string;
  affectedReels?: number;
  message?: string;
}

/**
 * Tự động dọn dẹp các Trend, Post & Reel cũ (> X ngày, mặc định 1 ngày) khỏi database
 * và đảm bảo xóa sạch toàn bộ video, ảnh đính kèm và ảnh chụp màn hình liên quan trên ổ cứng.
 */
export async function cleanOldReelsStorage(days: number = 1): Promise<CleanupResult> {
  const safeDays = Math.max(1, Number(days) || 1);
  const storageDir = getStorageDir();
  const videosDir = path.join(/*turbopackIgnore: true*/ storageDir, 'videos');
  const screenshotsDir = path.join(/*turbopackIgnore: true*/ storageDir, 'screenshots');
  const postImagesDir = path.join(/*turbopackIgnore: true*/ storageDir, 'post-images');

  let deletedTrends = 0;
  let deletedPosts = 0;
  let deletedReels = 0;
  let deletedVideos = 0;
  let deletedScreenshots = 0;
  let deletedImages = 0;
  let freedBytes = 0;
  const deletedFilePaths = new Set<string>();

  const cutoffMs = Date.now() - safeDays * 24 * 60 * 60 * 1000;

  const isOlderThanCutoff = (ts?: string | null): boolean => {
    if (!ts) return true;
    const parsed = parseDate(ts);
    if (!parsed) return true;
    return parsed.getTime() <= cutoffMs;
  };

  const safelyDeleteFile = (filePath: string, kind: 'video' | 'screenshot' | 'image'): boolean => {
    if (!filePath || deletedFilePaths.has(filePath)) return false;
    try {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        if (stat.isFile()) {
          freedBytes += stat.size;
          fs.unlinkSync(filePath);
          deletedFilePaths.add(filePath);
          if (kind === 'video') deletedVideos++;
          else if (kind === 'image') deletedImages++;
          else deletedScreenshots++;
          return true;
        }
      }
    } catch (err: any) {
      console.warn(`[Storage Cleanup] Không thể xóa file ${filePath}:`, err.message);
    }
    return false;
  };

  const resolveStorageFile = (rawPath: string | null | undefined, baseDir: string): string | null => {
    if (!rawPath || typeof rawPath !== 'string') return null;
    const trimmed = rawPath.trim();
    if (!trimmed) return null;

    const inBaseDir = path.join(baseDir, path.basename(trimmed));
    if (fs.existsSync(inBaseDir)) {
      return inBaseDir;
    }

    const resolved = path.resolve(trimmed);
    if (fs.existsSync(resolved)) {
      if (resolved.startsWith(storageDir) || resolved.startsWith(baseDir)) {
        return resolved;
      }
    }

    return null;
  };

  const deleteFilesMatchingId = (dir: string, entityId: string, kind: 'video' | 'screenshot' | 'image') => {
    if (!entityId || !fs.existsSync(dir)) return;
    try {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        if (file === '.gitkeep' || file.startsWith('.')) continue;
        if (file.includes(entityId)) {
          safelyDeleteFile(path.join(dir, file), kind);
        }
      }
    } catch {}
  };

  // ====================================================================
  // 1. DỌN DẸP REELS CŨ (> safeDays ngày) + TOÀN BỘ VIDEO & ẢNH LIÊN QUAN
  // ====================================================================
  let oldReels: any[] = [];
  try {
    oldReels = db
      .prepare(
        `
        SELECT id, trend_id, video_path, video_filename, screenshot_path, debug_video_path,
               tiktok_screenshot_path, tiktok_debug_video_path,
               youtube_screenshot_path, youtube_debug_video_path,
               zalo_screenshot_path, zalo_debug_video_path,
               status, scheduled_at, created_at
        FROM reels
        WHERE datetime(COALESCE(created_at, 'now')) <= datetime('now', '-' || ? || ' days')
          AND status != 'publishing'
          AND (status != 'scheduled' OR scheduled_at IS NULL OR datetime(scheduled_at) <= datetime('now'))
      `
      )
      .all(safeDays) as any[];
  } catch (err: any) {
    console.error('[Storage Cleanup] Lỗi truy vấn reels cũ:', err.message);
    oldReels = [];
  }

  const eligibleReels = oldReels.filter((r) => isOlderThanCutoff(r.created_at));

  for (const reel of eligibleReels) {
    // A. Xóa video chính của Reel (chỉ bỏ qua nếu còn Reel mới hơn dùng chung đúng file này)
    if (reel.video_path) {
      const vidFile = resolveStorageFile(reel.video_path, videosDir);
      if (vidFile) {
        let isSharedWithNewerReel = false;
        try {
          const sharing = db
            .prepare(
              `
              SELECT id FROM reels
              WHERE id != ?
                AND (video_path = ? OR video_filename = ?)
                AND (datetime(COALESCE(created_at, 'now')) > datetime('now', '-' || ? || ' days')
                     OR status = 'publishing'
                     OR (status = 'scheduled' AND datetime(scheduled_at) > datetime('now')))
              LIMIT 1
            `
            )
            .get(reel.id, reel.video_path, path.basename(reel.video_path), safeDays);
          if (sharing) isSharedWithNewerReel = true;
        } catch {}

        if (!isSharedWithNewerReel) {
          safelyDeleteFile(vidFile, 'video');
        }
      }
    }

    // B. Xóa toàn bộ video debug của các nền tảng (Facebook, TikTok, YouTube, Zalo)
    for (const dbgVidPath of [
      reel.debug_video_path,
      reel.tiktok_debug_video_path,
      reel.youtube_debug_video_path,
      reel.zalo_debug_video_path,
    ]) {
      if (dbgVidPath) {
        const f = resolveStorageFile(dbgVidPath, videosDir);
        if (f) safelyDeleteFile(f, 'video');
      }
    }

    // C. Xóa toàn bộ ảnh screenshot của các nền tảng (Facebook, TikTok, YouTube, Zalo)
    for (const scPath of [
      reel.screenshot_path,
      reel.tiktok_screenshot_path,
      reel.youtube_screenshot_path,
      reel.zalo_screenshot_path,
    ]) {
      if (scPath) {
        const f = resolveStorageFile(scPath, screenshotsDir);
        if (f) safelyDeleteFile(f, 'screenshot');
      }
    }

    // D. Quét thêm mọi file video/screenshot mang reel.id trên ổ cứng
    deleteFilesMatchingId(videosDir, reel.id, 'video');
    deleteFilesMatchingId(screenshotsDir, reel.id, 'screenshot');

    // E. Hủy job đang chờ trong hàng đợi Playwright (nếu có)
    try {
      db.prepare(`
        UPDATE playwright_jobs
        SET status = 'cancelled',
            error_message = 'Reel cũ đã bị tự động dọn dẹp',
            finished_at = CURRENT_TIMESTAMP
        WHERE target_id = ? AND status = 'queued'
      `).run(reel.id);
    } catch {}

    // F. Xóa bản ghi Reel khỏi DB
    try {
      const delInfo = db.prepare('DELETE FROM reels WHERE id = ?').run(reel.id);
      if (delInfo.changes > 0) deletedReels++;
    } catch (err: any) {
      console.error(`[Storage Cleanup] Không thể xóa Reel ${reel.id}:`, err.message);
    }

    // G. Reset trạng thái video trên trends nếu liên kết trend_id
    if (reel.trend_id) {
      try {
        db.prepare(`
          UPDATE trends
          SET video_generated = 0,
              video_path = NULL,
              slide_script_json = NULL
          WHERE id = ?
        `).run(reel.trend_id);
      } catch {}
    }
  }

  // ====================================================================
  // 2. DỌN DẸP POSTS CŨ (> safeDays ngày) + TOÀN BỘ VIDEO & ẢNH LIÊN QUAN
  // ====================================================================
  let oldPosts: any[] = [];
  try {
    oldPosts = db
      .prepare(
        `
        SELECT id, trend_id, screenshot_path, video_path, image_paths, status, scheduled_at, created_at
        FROM posts
        WHERE datetime(COALESCE(created_at, 'now')) <= datetime('now', '-' || ? || ' days')
          AND status != 'publishing'
          AND (scheduled_at IS NULL OR datetime(scheduled_at) <= datetime('now'))
      `
      )
      .all(safeDays) as any[];
  } catch (err: any) {
    console.error('[Storage Cleanup] Lỗi truy vấn posts cũ:', err.message);
    oldPosts = [];
  }

  const eligiblePosts = oldPosts.filter((p) => isOlderThanCutoff(p.created_at));

  for (const post of eligiblePosts) {
    // A. Xóa toàn bộ ảnh đính kèm bài viết trong storage/post-images/
    if (post.image_paths) {
      try {
        const parsedImgs = JSON.parse(post.image_paths);
        if (Array.isArray(parsedImgs)) {
          for (const rawImg of parsedImgs) {
            if (typeof rawImg === 'string') {
              const imgFile = resolveStorageFile(rawImg, postImagesDir);
              if (imgFile) safelyDeleteFile(imgFile, 'image');
            }
          }
        }
      } catch {}
    }

    // B. Xóa ảnh chụp màn hình audit của bài viết trong storage/screenshots/
    if (post.screenshot_path) {
      const scFile = resolveStorageFile(post.screenshot_path, screenshotsDir);
      if (scFile) safelyDeleteFile(scFile, 'screenshot');
    }

    // C. Xóa video quá trình đăng bài trong storage/videos/
    if (post.video_path) {
      const vidFile = resolveStorageFile(post.video_path, videosDir);
      if (vidFile) safelyDeleteFile(vidFile, 'video');
    }

    // D. Quét toàn bộ file ảnh/video có chứa post.id (card_*, news_*, upload_*, post_*, publish_*, upload_err_*)
    deleteFilesMatchingId(postImagesDir, post.id, 'image');
    deleteFilesMatchingId(screenshotsDir, post.id, 'screenshot');
    deleteFilesMatchingId(videosDir, post.id, 'video');

    // E. Hủy job đang chờ trong hàng đợi Playwright (nếu có)
    try {
      db.prepare(`
        UPDATE playwright_jobs
        SET status = 'cancelled',
            error_message = 'Bài viết cũ đã bị tự động dọn dẹp',
            finished_at = CURRENT_TIMESTAMP
        WHERE target_id = ? AND status = 'queued'
      `).run(post.id);
    } catch {}

    // F. Xóa bản ghi Post khỏi DB
    try {
      const delInfo = db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
      if (delInfo.changes > 0) deletedPosts++;
    } catch (err: any) {
      console.error(`[Storage Cleanup] Không thể xóa Post ${post.id}:`, err.message);
    }

    // G. Reset trend về 'discovered' nếu không còn bài viết nào khác của trend đó
    if (post.trend_id) {
      try {
        const otherPost = db
          .prepare('SELECT id FROM posts WHERE trend_id = ? LIMIT 1')
          .get(post.trend_id);
        if (!otherPost) {
          db.prepare(`UPDATE trends SET status = 'discovered' WHERE id = ?`).run(post.trend_id);
        }
      } catch {}
    }
  }

  // ====================================================================
  // 3. DỌN DẸP TRENDS CŨ (> safeDays ngày) + VIDEO LIÊN QUAN
  // (Chỉ xóa các trend không còn được Post hoặc Reel nào đang hoạt động tham chiếu)
  // ====================================================================
  let oldTrends: { id: string; video_path?: string | null; created_at?: string | null }[] = [];
  try {
    oldTrends = db
      .prepare(
        `
        SELECT id, video_path, created_at
        FROM trends
        WHERE datetime(COALESCE(created_at, 'now')) <= datetime('now', '-' || ? || ' days')
      `
      )
      .all(safeDays) as { id: string; video_path?: string | null; created_at?: string | null }[];
  } catch (err: any) {
    console.error('[Storage Cleanup] Lỗi truy vấn trends cũ:', err.message);
    oldTrends = [];
  }

  const eligibleTrends = oldTrends.filter((t) => isOlderThanCutoff(t.created_at));

  for (const trend of eligibleTrends) {
    try {
      const stillReferencedByPost = db
        .prepare('SELECT 1 FROM posts WHERE trend_id = ? LIMIT 1')
        .get(trend.id);
      const stillReferencedByReel = db
        .prepare('SELECT 1 FROM reels WHERE trend_id = ? LIMIT 1')
        .get(trend.id);
      if (stillReferencedByPost || stillReferencedByReel) {
        continue;
      }

      if (trend.video_path) {
        const vidFile = resolveStorageFile(trend.video_path, videosDir);
        if (vidFile) safelyDeleteFile(vidFile, 'video');
      }
      deleteFilesMatchingId(videosDir, trend.id, 'video');

      const delInfo = db.prepare('DELETE FROM trends WHERE id = ?').run(trend.id);
      if (delInfo.changes > 0) deletedTrends++;
    } catch (err: any) {
      console.error(`[Storage Cleanup] Không thể xóa Trend ${trend.id}:`, err.message);
    }
  }

  // ====================================================================
  // 4. DỌN FILE MỒ CÔI CŨ (> safeDays ngày) KHÔNG CÒN ĐƯỢC TREND/POST/REEL THAM CHIẾU
  // ====================================================================
  const referencedBasenames = new Set<string>();
  try {
    const activeReels = db
      .prepare(
        `SELECT video_path, video_filename, screenshot_path, debug_video_path,
                tiktok_screenshot_path, tiktok_debug_video_path,
                youtube_screenshot_path, youtube_debug_video_path,
                zalo_screenshot_path, zalo_debug_video_path
         FROM reels`
      )
      .all() as Record<string, string | null>[];
    for (const r of activeReels) {
      for (const val of Object.values(r)) {
        if (val && typeof val === 'string') referencedBasenames.add(path.basename(val));
      }
    }

    const activePosts = db
      .prepare(`SELECT screenshot_path, video_path, image_paths FROM posts`)
      .all() as { screenshot_path?: string | null; video_path?: string | null; image_paths?: string | null }[];
    for (const p of activePosts) {
      if (p.screenshot_path) referencedBasenames.add(path.basename(p.screenshot_path));
      if (p.video_path) referencedBasenames.add(path.basename(p.video_path));
      if (p.image_paths) {
        try {
          const imgs = JSON.parse(p.image_paths);
          if (Array.isArray(imgs)) {
            for (const img of imgs) {
              if (typeof img === 'string') referencedBasenames.add(path.basename(img));
            }
          }
        } catch {}
      }
    }

    const activeTrends = db
      .prepare(`SELECT video_path FROM trends WHERE video_path IS NOT NULL`)
      .all() as { video_path?: string | null }[];
    for (const t of activeTrends) {
      if (t.video_path) referencedBasenames.add(path.basename(t.video_path));
    }
  } catch {}

  const sweepOrphanDir = (dir: string, kind: 'video' | 'screenshot' | 'image') => {
    if (!fs.existsSync(dir)) return;
    try {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        if (file === '.gitkeep' || file.startsWith('.')) continue;
        if (referencedBasenames.has(file)) continue;
        const filePath = path.join(dir, file);
        try {
          const stat = fs.statSync(filePath);
          if (stat.isFile() && stat.mtimeMs <= cutoffMs) {
            safelyDeleteFile(filePath, kind);
          }
        } catch {}
      }
    } catch {}
  };

  sweepOrphanDir(videosDir, 'video');
  sweepOrphanDir(screenshotsDir, 'screenshot');
  sweepOrphanDir(postImagesDir, 'image');

  const totalDeletedImages = deletedScreenshots + deletedImages;
  const freedFormatted = formatBytes(freedBytes);

  if (deletedTrends > 0 || deletedPosts > 0 || deletedReels > 0 || deletedVideos > 0 || totalDeletedImages > 0) {
    logActivity(
      'SUCCESS',
      'CLEANUP',
      `[Tự động dọn dẹp] Đã xóa ${deletedTrends} xu hướng, ${deletedPosts} bài viết, ${deletedReels} Reel, ${deletedVideos} video và ${totalDeletedImages} hình ảnh cũ (> ${safeDays} ngày), giải phóng ${freedFormatted} dung lượng đĩa.`
    );
  }

  return {
    success: true,
    deletedTrends,
    deletedPosts,
    deletedReels,
    deletedVideos,
    deletedScreenshots: totalDeletedImages,
    deletedImages,
    freedBytes,
    freedFormatted,
    affectedReels: deletedReels,
    message: `Đã dọn dẹp ${deletedTrends} xu hướng, ${deletedPosts} bài viết, ${deletedReels} Reel, ${deletedVideos} video và ${totalDeletedImages} hình ảnh cũ (> ${safeDays} ngày), giải phóng ${freedFormatted}.`,
  };
}

export const cleanOldPostsAndReelsStorage = cleanOldReelsStorage;

/**
 * Dọn dẹp toàn bộ screenshots và videos trong hệ thống (thao tác thủ công từ Cài đặt).
 */
export async function cleanAllStorage(): Promise<CleanupResult> {
  const storageDir = getStorageDir();
  const screenshotsDir = path.join(/*turbopackIgnore: true*/ storageDir, 'screenshots');
  const postImagesDir = path.join(/*turbopackIgnore: true*/ storageDir, 'post-images');
  const videosDir = path.join(/*turbopackIgnore: true*/ storageDir, 'videos');

  let deletedScreenshots = 0;
  let deletedImages = 0;
  let deletedVideos = 0;
  let freedBytes = 0;

  // 1. Dọn dẹp screenshots
  if (fs.existsSync(/*turbopackIgnore: true*/ screenshotsDir)) {
    try {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ screenshotsDir);
      for (const file of files) {
        if (file === '.gitkeep' || file.startsWith('.')) continue;
        const filePath = path.join(/*turbopackIgnore: true*/ screenshotsDir, file);
        try {
          const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
          if (stat.isFile()) {
            freedBytes += stat.size;
            fs.unlinkSync(/*turbopackIgnore: true*/ filePath);
            deletedScreenshots++;
          }
        } catch {}
      }
    } catch {}
  }

  // 1b. Dọn dẹp post-images
  if (fs.existsSync(/*turbopackIgnore: true*/ postImagesDir)) {
    try {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ postImagesDir);
      for (const file of files) {
        if (file === '.gitkeep' || file.startsWith('.')) continue;
        const filePath = path.join(/*turbopackIgnore: true*/ postImagesDir, file);
        try {
          const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
          if (stat.isFile()) {
            freedBytes += stat.size;
            fs.unlinkSync(/*turbopackIgnore: true*/ filePath);
            deletedImages++;
          }
        } catch {}
      }
    } catch {}
  }

  // 2. Dọn dẹp videos
  if (fs.existsSync(/*turbopackIgnore: true*/ videosDir)) {
    try {
      const files = fs.readdirSync(/*turbopackIgnore: true*/ videosDir);
      for (const file of files) {
        if (file === '.gitkeep' || file.startsWith('.')) continue;
        const filePath = path.join(/*turbopackIgnore: true*/ videosDir, file);
        try {
          const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
          if (stat.isFile()) {
            freedBytes += stat.size;
            fs.unlinkSync(/*turbopackIgnore: true*/ filePath);
            deletedVideos++;
          }
        } catch {}
      }
    } catch {}
  }

  // 3. Dọn dẹp temp
  const tempResult = cleanTempStorage(0); // xóa toàn bộ temp khi dọn dẹp toàn bộ
  freedBytes += tempResult.freedBytes;

  // 4. Reset các đường dẫn trong database
  try {
    db.prepare(`UPDATE posts SET screenshot_path = NULL, video_path = NULL, image_paths = '[]'`).run();
  } catch {}
  try {
    db.prepare(
      `UPDATE reels SET screenshot_path = NULL, debug_video_path = NULL, tiktok_screenshot_path = NULL, tiktok_debug_video_path = NULL, youtube_screenshot_path = NULL, youtube_debug_video_path = NULL, zalo_screenshot_path = NULL, zalo_debug_video_path = NULL`
    ).run();
  } catch {}

  const totalImages = deletedScreenshots + deletedImages;
  const freedFormatted = formatBytes(freedBytes);
  logActivity(
    'SUCCESS',
    'CLEANUP',
    `Đã xóa toàn bộ ${totalImages} hình ảnh, ${deletedVideos} video và ${tempResult.deletedFiles} file tạm, giải phóng ${freedFormatted} dung lượng ổ cứng.`
  );

  return {
    success: true,
    deletedScreenshots: totalImages,
    deletedImages,
    deletedVideos,
    freedBytes,
    freedFormatted,
    message: `Đã dọn dẹp thành công! Đã xóa ${totalImages} hình ảnh, ${deletedVideos} video và ${tempResult.deletedFiles} file tạm (${freedFormatted}).`,
  };
}

export interface TempCleanupResult {
  success: boolean;
  deletedFiles: number;
  freedBytes: number;
  freedFormatted: string;
}

/**
 * Tự động dọn dẹp các file rác và thư mục tạm thời trong storage/temp/
 * Mặc định xóa các file/thư mục có thời gian chỉnh sửa > maxAgeHours (mặc định 2 giờ).
 */
export function cleanTempStorage(maxAgeHours: number = 2): TempCleanupResult {
  const storageDir = getStorageDir();
  const tempDir = path.join(/*turbopackIgnore: true*/ storageDir, 'temp');

  let deletedFiles = 0;
  let freedBytes = 0;

  if (!fs.existsSync(/*turbopackIgnore: true*/ tempDir)) {
    return { success: true, deletedFiles: 0, freedBytes: 0, freedFormatted: '0 B' };
  }

  const cutoffMs = maxAgeHours <= 0 ? Infinity : Date.now() - maxAgeHours * 60 * 60 * 1000;

  const removeRecursively = (dir: string) => {
    try {
      const items = fs.readdirSync(dir);
      for (const item of items) {
        if (item === '.gitkeep' || item === '.gitignore') continue;
        const itemPath = path.join(dir, item);
        try {
          const stat = fs.statSync(itemPath);
          if (stat.isDirectory()) {
            removeRecursively(itemPath);
            // Sau khi xóa các file con, nếu thư mục rỗng và cũ thì xóa thư mục
            try {
              if (fs.readdirSync(itemPath).length === 0 && (maxAgeHours <= 0 || stat.mtimeMs <= cutoffMs)) {
                fs.rmdirSync(itemPath);
              }
            } catch {}
          } else if (stat.isFile()) {
            if (maxAgeHours <= 0 || stat.mtimeMs <= cutoffMs) {
              freedBytes += stat.size;
              fs.unlinkSync(itemPath);
              deletedFiles++;
            }
          }
        } catch {}
      }
    } catch {}
  };

  removeRecursively(tempDir);

  const freedFormatted = formatBytes(freedBytes);
  if (deletedFiles > 0) {
    logActivity(
      'INFO',
      'CLEANUP',
      `[Dọn rác Temp] Đã xóa ${deletedFiles} file tạm trong storage/temp/, giải phóng ${freedFormatted} dung lượng ổ cứng.`
    );
  }

  return {
    success: true,
    deletedFiles,
    freedBytes,
    freedFormatted,
  };
}
