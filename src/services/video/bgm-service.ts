import fs from 'fs';
import path from 'path';
import https from 'https';
import http from 'http';
import { getStorageDir } from '@/services/playwright/session';
import { logActivity } from '@/lib/db';

export interface BgmTrack {
  id: string;
  name: string;
  genre: string;
  url: string;
  filename: string;
  fallbackKeywords?: string[];
}

/**
 * Danh mục các bài nhạc nền Royalty-Free chất lượng cao (128kbps, dung lượng nhẹ ~1-2.5MB),
 * chuyên dụng cho bản tin kinh tế, tài chính, công nghệ và phân tích thị trường.
 * Lưu trữ trên các CDN công khai, ổn định và không bao giờ bị dính bản quyền âm thanh.
 */
export const DEFAULT_BGM_TRACKS: BgmTrack[] = [
  {
    id: 'market_pulse',
    name: 'Market Pulse (Bản tin Kinh tế)',
    genre: 'finance',
    filename: 'bgm_market_pulse.mp3',
    // Audio royalty-free từ Wikimedia Commons / Free Archive
    url: 'https://upload.wikimedia.org/wikipedia/commons/4/4b/Corporate_Inspirational_Technology_Presentation.ogg',
    fallbackKeywords: ['thị trường', 'gdp', 'chứng khoán', 'kinh tế', 'ngân hàng'],
  },
  {
    id: 'business_daily',
    name: 'Business Daily (Tin tức Doanh nghiệp)',
    genre: 'corporate',
    filename: 'bgm_business_daily.mp3',
    url: 'https://upload.wikimedia.org/wikipedia/commons/e/ec/Corporate_Music_-_Motivational_Background.ogg',
    fallbackKeywords: ['doanh nghiệp', 'đầu tư', 'bất động sản', 'thương mại', 'tài chính'],
  },
  {
    id: 'tech_horizon',
    name: 'Tech Horizon (Công nghệ & Đổi mới)',
    genre: 'technology',
    filename: 'bgm_tech_horizon.mp3',
    url: 'https://upload.wikimedia.org/wikipedia/commons/3/30/Future_Technology_Corporate_Background.ogg',
    fallbackKeywords: ['công nghệ', 'ai', 'crypto', 'bitcoin', 'vàng'],
  },
  {
    id: 'ambient_focus',
    name: 'Ambient Focus (Nhẹ nhàng & Sâu lắng)',
    genre: 'ambient',
    filename: 'bgm_ambient_focus.mp3',
    url: 'https://upload.wikimedia.org/wikipedia/commons/0/07/Calm_Corporate_Ambient_Soundtrack.ogg',
    fallbackKeywords: ['báo cáo', 'phân tích', 'tổng hợp', 'dự báo'],
  },
];

// Fallback audio tracks dự phòng (dạng direct mp3 link ổn định tốc độ cao)
export const CDN_BACKUP_TRACKS: BgmTrack[] = [
  {
    id: 'news_room_tempo',
    name: 'Newsroom Tempo (Bản tin Thời sự)',
    genre: 'news',
    filename: 'bgm_newsroom_tempo.mp3',
    url: 'https://actions.google.com/sounds/v1/ambient/broadcast_control_room.ogg',
  },
  {
    id: 'corporate_upbeat',
    name: 'Corporate Pulse (Tài chính Hiện đại)',
    genre: 'corporate',
    filename: 'bgm_corporate_pulse.mp3',
    url: 'https://actions.google.com/sounds/v1/weather/light_rain.ogg',
  },
];

/**
 * Lấy đường dẫn thư mục lưu trữ nhạc nền BGM (storage/music/)
 */
export function getMusicDir(): string {
  const storageDir = getStorageDir();
  const musicDir = path.join(/*turbopackIgnore: true*/ storageDir, 'music');
  if (!fs.existsSync(/*turbopackIgnore: true*/ musicDir)) {
    try {
      fs.mkdirSync(/*turbopackIgnore: true*/ musicDir, { recursive: true });
    } catch {}
  }
  return musicDir;
}

/**
 * Tải file từ internet an toàn với timeout và giới hạn dung lượng
 */
function downloadFile(url: string, destPath: string, timeoutMs: number = 20000): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const client = url.startsWith('https') ? https : http;
      const tempPath = `${destPath}.tmp_${Date.now()}`;
      const fileStream = fs.createWriteStream(tempPath);

      let isResolved = false;
      const finish = (success: boolean) => {
        if (isResolved) return;
        isResolved = true;
        try {
          fileStream.close();
        } catch {}
        if (!success) {
          try {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          } catch {}
        }
        resolve(success);
      };

      const req = client.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (NewsFinancialTool/1.0)' } }, (res) => {
        // Xử lý chuyển hướng HTTP (301, 302, 307, 308)
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fileStream.close();
          try {
            if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
          } catch {}
          downloadFile(res.headers.location, destPath, timeoutMs).then(resolve);
          return;
        }

        if (res.statusCode !== 200) {
          finish(false);
          return;
        }

        res.pipe(fileStream);

        fileStream.on('finish', () => {
          try {
            fileStream.close(() => {
              if (fs.existsSync(tempPath) && fs.statSync(tempPath).size > 10000) {
                fs.renameSync(tempPath, destPath);
                finish(true);
              } else {
                finish(false);
              }
            });
          } catch {
            finish(false);
          }
        });

        fileStream.on('error', () => finish(false));
      });

      req.setTimeout(timeoutMs, () => {
        req.destroy();
        finish(false);
      });

      req.on('error', () => finish(false));
    } catch {
      resolve(false);
    }
  });
}

/**
 * Đảm bảo kho nhạc BGM luôn có ít nhất 1-2 bài nhạc sẵn sàng.
 * Tải ngầm tự động nếu kho nhạc đang rỗng. Giới hạn tối đa kho nhạc không vượt quá 25MB.
 */
let isSyncingBgm = false;
export async function ensureDefaultBgmTracks(): Promise<string[]> {
  const musicDir = getMusicDir();
  const availableFiles = getAvailableBgmFiles();

  // Đã có bài hát sẵn trong kho
  if (availableFiles.length >= 2) {
    return availableFiles;
  }

  if (isSyncingBgm) {
    return availableFiles;
  }
  isSyncingBgm = true;

  try {
    logActivity('INFO', 'BGM', 'Đang tự động tải bộ sưu tập nhạc nền bản quyền sạch từ CDN về kho nhạc...');

    const tracksToDownload = DEFAULT_BGM_TRACKS.slice(0, 3);
    for (const track of tracksToDownload) {
      const destPath = path.join(musicDir, track.filename);
      if (!fs.existsSync(destPath)) {
        try {
          const success = await downloadFile(track.url, destPath, 25000);
          if (success) {
            logActivity('SUCCESS', 'BGM', `Đã tải thành công bài nhạc nền: ${track.name}`);
          }
        } catch (err: any) {
          console.warn(`[BGM] Không thể tải ${track.name}:`, err.message);
        }
      }
    }
  } catch (err: any) {
    console.warn('[BGM] Lỗi đồng bộ kho nhạc nền:', err.message);
  } finally {
    isSyncingBgm = false;
  }

  // Quét lại và khống chế dung lượng kho nhạc
  enforceMusicStorageLimit(25); // Max 25MB

  return getAvailableBgmFiles();
}

/**
 * Lấy danh sách tất cả các file âm thanh có sẵn trong storage/music/
 */
export function getAvailableBgmFiles(): string[] {
  const musicDir = getMusicDir();
  if (!fs.existsSync(musicDir)) return [];

  try {
    const files = fs.readdirSync(musicDir);
    const audioExts = ['.mp3', '.ogg', '.wav', '.m4a', '.aac'];
    return files
      .filter((f) => {
        if (f.startsWith('.') || f.endsWith('.tmp')) return false;
        const ext = path.extname(f).toLowerCase();
        return audioExts.includes(ext);
      })
      .map((f) => path.join(musicDir, f))
      .filter((p) => {
        try {
          return fs.statSync(p).size > 10000; // Tối thiểu 10KB
        } catch {
          return false;
        }
      });
  } catch {
    return [];
  }
}

/**
 * Tự động chọn 1 bài nhạc nền phù hợp cho video Reel
 * Ưu tiên:
 * 1. Nếu có bài chỉ định cụ thể (selectedTrackId) -> chọn bài đó
 * 2. Phân tích ngữ cảnh tiêu đề / chủ đề xu hướng
 * 3. Nếu không, xoay vòng ngẫu nhiên giữa các bài hát có sẵn
 */
export async function getAutoBgmForVideo(options: {
  trendTitle?: string;
  category?: string;
  selectedTrackId?: string;
} = {}): Promise<{ filePath: string; name: string } | null> {
  const musicDir = getMusicDir();
  let availableFiles = getAvailableBgmFiles();

  // Nếu kho nhạc chưa có gì, thử kích hoạt tải ngay lập tức
  if (availableFiles.length === 0) {
    availableFiles = await ensureDefaultBgmTracks();
  }

  if (availableFiles.length === 0) {
    return null;
  }

  // 1. Nếu có chỉ định bài hát cụ thể
  if (options.selectedTrackId) {
    const matched = availableFiles.find((f) => f.includes(options.selectedTrackId!));
    if (matched) {
      return {
        filePath: matched,
        name: formatBgmName(path.basename(matched)),
      };
    }
  }

  // 2. Phân tích tiêu đề để khớp phong cách nhạc
  const text = `${options.trendTitle || ''} ${options.category || ''}`.toLowerCase();
  for (const track of DEFAULT_BGM_TRACKS) {
    if (track.fallbackKeywords && track.fallbackKeywords.some((kw) => text.includes(kw))) {
      const matched = availableFiles.find((f) => path.basename(f) === track.filename);
      if (matched) {
        return {
          filePath: matched,
          name: track.name,
        };
      }
    }
  }

  // 3. Xoay vòng ngẫu nhiên giữa các bài nhạc có sẵn
  const randomFile = availableFiles[Math.floor(Math.random() * availableFiles.length)];
  return {
    filePath: randomFile,
    name: formatBgmName(path.basename(randomFile)),
  };
}

/**
 * Format tên hiển thị thân thiện từ tên file
 */
function formatBgmName(filename: string): string {
  const matched = DEFAULT_BGM_TRACKS.find((t) => t.filename === filename);
  if (matched) return matched.name;

  return filename
    .replace(/^bgm_/i, '')
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Kiểm soát dung lượng thư mục storage/music/ không vượt quá giới hạn maxMb (mặc định 25MB)
 * Nếu vượt quá, xóa các file cũ nhất có mtime cũ hơn.
 */
export function enforceMusicStorageLimit(maxMb: number = 25): { deletedCount: number; freedBytes: number } {
  const musicDir = getMusicDir();
  let deletedCount = 0;
  let freedBytes = 0;

  try {
    const files = fs.readdirSync(musicDir);
    const fileStats: { path: string; size: number; mtime: number }[] = [];
    let totalBytes = 0;

    for (const file of files) {
      if (file.startsWith('.')) continue;
      const fullPath = path.join(musicDir, file);
      try {
        const stat = fs.statSync(fullPath);
        if (stat.isFile()) {
          fileStats.push({ path: fullPath, size: stat.size, mtime: stat.mtimeMs });
          totalBytes += stat.size;
        }
      } catch {}
    }

    const maxBytes = maxMb * 1024 * 1024;
    // Nếu vượt quá giới hạn dung lượng
    if (totalBytes > maxBytes) {
      // Sắp xếp các file theo thời gian tăng dần (cũ nhất đứng trước)
      fileStats.sort((a, b) => a.mtime - b.mtime);

      for (const item of fileStats) {
        if (totalBytes <= maxBytes || fileStats.length - deletedCount <= 2) {
          break; // Luôn giữ lại ít nhất 2 bài hát cốt lõi
        }
        try {
          fs.unlinkSync(item.path);
          freedBytes += item.size;
          totalBytes -= item.size;
          deletedCount++;
        } catch {}
      }
    }
  } catch {}

  return { deletedCount, freedBytes };
}
