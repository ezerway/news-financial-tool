import fs from 'fs';
import path from 'path';
import https from 'https';
import http from 'http';
import { exec } from 'child_process';
import { promisify } from 'util';
import { getStorageDir } from '@/services/playwright/session';
import { logActivity } from '@/lib/db';
import { getFfmpegPath } from './video-renderer';

const execAsync = promisify(exec);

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
    url: 'https://raw.githubusercontent.com/effacestudios/Royalty-Free-Music-Pack/master/Planning.mp3',
    fallbackKeywords: ['thị trường', 'gdp', 'chứng khoán', 'kinh tế', 'ngân hàng'],
  },
  {
    id: 'business_daily',
    name: 'Business Daily (Tin tức Doanh nghiệp)',
    genre: 'corporate',
    filename: 'bgm_business_daily.mp3',
    url: 'https://raw.githubusercontent.com/effacestudios/Royalty-Free-Music-Pack/master/commercial.mp3',
    fallbackKeywords: ['doanh nghiệp', 'đầu tư', 'bất động sản', 'thương mại', 'tài chính'],
  },
  {
    id: 'tech_horizon',
    name: 'Tech Horizon (Công nghệ & Đổi mới)',
    genre: 'technology',
    filename: 'bgm_tech_horizon.mp3',
    url: 'https://raw.githubusercontent.com/effacestudios/Royalty-Free-Music-Pack/master/technologist.mp3',
    fallbackKeywords: ['công nghệ', 'ai', 'crypto', 'bitcoin', 'vàng'],
  },
  {
    id: 'ambient_focus',
    name: 'Ambient Focus (Nhẹ nhàng & Sâu lắng)',
    genre: 'ambient',
    filename: 'bgm_ambient_focus.mp3',
    url: 'https://raw.githubusercontent.com/effacestudios/Royalty-Free-Music-Pack/master/biography.mp3',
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
 * Tự động tạo bản nhạc nền Ambient phong cách bản tin tài chính bằng FFmpeg nếu chưa có file tải từ internet.
 * Đảm bảo 100% video luôn có nhạc nền chất lượng mà không phụ thuộc vào đường truyền mạng.
 */
async function generateFallbackBgmTrack(destPath: string, trackId: string): Promise<boolean> {
  const ffmpegBin = getFfmpegPath();
  if (!ffmpegBin) return false;

  let f1 = 174, f2 = 261, f3 = 392, cutoff = 400;
  if (trackId === 'business_daily') {
    f1 = 220; f2 = 277; f3 = 330; cutoff = 450;
  } else if (trackId === 'tech_horizon') {
    f1 = 130; f2 = 196; f3 = 261; cutoff = 350;
  }

  const cmd = `"${ffmpegBin}" -y -f lavfi -i "anoisesrc=d=30:c=pink:r=44100:a=0.025,lowpass=f=${cutoff}" -f lavfi -i "sine=f=${f1}:d=30" -f lavfi -i "sine=f=${f2}:d=30" -f lavfi -i "sine=f=${f3}:d=30" -filter_complex "[1:a]volume=0.04[s1];[2:a]volume=0.03[s2];[3:a]volume=0.02[s3];[0:a][s1][s2][s3]amix=inputs=4:duration=first,afade=t=in:ss=0:d=2,afade=t=out:st=27:d=3[out]" -map "[out]" -c:a libmp3lame -b:a 128k "${destPath}"`;

  try {
    await execAsync(cmd);
    return fs.existsSync(destPath) && fs.statSync(destPath).size > 10000;
  } catch {
    return false;
  }
}

/**
 * Đảm bảo kho nhạc BGM luôn có ít nhất 1-2 bài nhạc sẵn sàng.
 * Tải ngầm tự động nếu kho nhạc đang rỗng. Giới hạn tối đa kho nhạc không vượt quá 25MB.
 */
let isSyncingBgm = false;
export async function ensureDefaultBgmTracks(): Promise<string[]> {
  const musicDir = getMusicDir();

  // 1. Tự động đồng bộ các bản nhạc mẫu được đóng gói sẵn trong public/audio/
  const publicAudioDir = path.join(process.cwd(), 'public', 'audio');
  if (fs.existsSync(publicAudioDir)) {
    try {
      const bundledFiles = fs.readdirSync(publicAudioDir);
      for (const file of bundledFiles) {
        if (file.endsWith('.mp3')) {
          const src = path.join(publicAudioDir, file);
          const dst = path.join(musicDir, file);
          if (!fs.existsSync(dst)) {
            fs.copyFileSync(src, dst);
            logActivity('SUCCESS', 'BGM', `Đã kích hoạt bản nhạc nền có sẵn: ${formatBgmName(file)}`);
          }
        }
      }
    } catch (copyErr: any) {
      console.warn('[BGM] Lỗi đồng bộ nhạc từ public/audio:', copyErr.message);
    }
  }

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
        let success = false;
        try {
          success = await downloadFile(track.url, destPath, 20000);
          if (success) {
            logActivity('SUCCESS', 'BGM', `Đã tải thành công bài nhạc nền từ CDN: ${track.name}`);
          }
        } catch (err: any) {
          console.warn(`[BGM] Không thể tải ${track.name}:`, err.message);
        }

        // Nếu tải từ mạng không thành công, tự động khởi tạo bản nhạc nền Ambient bằng FFmpeg
        if (!success && !fs.existsSync(destPath)) {
          const generated = await generateFallbackBgmTrack(destPath, track.id);
          if (generated) {
            logActivity('SUCCESS', 'BGM', `Đã tự động khởi tạo bản nhạc nền kinh tế: ${track.name}`);
          }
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
