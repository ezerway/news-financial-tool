import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { chromium } from 'playwright';
import db, { logActivity, isReelOriginalAudioDefaultEnabled } from '@/lib/db';
import { getReelById } from './reels';
import { getFfmpegPath } from './video/video-renderer';
import { getAutoBgmForVideo } from './video/bgm-service';
import { CommoditySnapshot, CommodityType } from './market-rates';
import { ReelItem } from '@/types';

const execFileAsync = promisify(execFile);

export interface CaptureCommodityWidgetOptions {
  type: CommodityType;
  lang?: 'vi' | 'en';
  durationSec?: number;
  trendId?: string | null;
  dateStr?: string; // YYYY-MM-DD
  withBgm?: boolean;
  snapshot?: CommoditySnapshot | null;
}

export interface CaptureCommodityWidgetResult {
  reel: ReelItem;
  videoPath: string;
  widgetUrl: string;
  pageUrl: string;
  bgmName?: string;
}

function formatDateVN(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return dateStr;
}

const COMMODITY_LABELS: Record<
  CommodityType,
  {
    vi: (displayDate: string) => string;
    en: (displayDate: string) => string;
    tagsVi: string;
    tagsEn: string;
    bgmTitle: string;
  }
> = {
  gold: {
    vi: (d) => `Cập nhật Giá Vàng SJC, PNJ, 24K hôm nay (${d})`,
    en: (d) => `Vietnam Gold Prices SJC & 24K Update (${d})`,
    tagsVi: '#GiaVang #GiaVangHomNay #SJC #Vang24K #FinancialNews',
    tagsEn: '#GoldPrice #SJC #VietnamGold #FinancialNews',
    bgmTitle: 'giá vàng thị trường tài chính',
  },
  oil: {
    vi: (d) => `Cập nhật Giá Xăng Dầu Petrolimex hôm nay (${d})`,
    en: (d) => `Vietnam Fuel & Petrolimex Prices Update (${d})`,
    tagsVi: '#GiaXangDau #GiaXangHomNay #Petrolimex #RON95 #FinancialNews',
    tagsEn: '#FuelPrice #Petrolimex #RON95 #FinancialNews',
    bgmTitle: 'giá xăng dầu thị trường kinh tế',
  },
  gas: {
    vi: (d) => `Cập nhật Giá Gas 12kg & 45kg toàn quốc hôm nay (${d})`,
    en: (d) => `Vietnam LPG Gas Cylinder Prices Update (${d})`,
    tagsVi: '#GiaGas #GiaGasHomNay #FinancialNews',
    tagsEn: '#GasPrice #LPG #FinancialNews',
    bgmTitle: 'giá gas thị trường kinh tế',
  },
};

/**
 * Capture a 1080x1920 9:16 daily commodity price widget from financial-news.ezerway.com,
 * encode to H.264 MP4 (optionally with royalty-free BGM), and save/update a Reel in SQLite.
 */
export async function captureCommodityWidgetReel(
  options: CaptureCommodityWidgetOptions
): Promise<CaptureCommodityWidgetResult> {
  const type = options.type;
  const lang: 'vi' | 'en' = options.lang === 'en' ? 'en' : 'vi';
  const durationSec = Math.min(Math.max(Math.round(options.durationSec ?? 21) || 21, 9), 60);
  const withBgm = options.withBgm !== false;

  const baseUrl = (process.env.FINANCIAL_NEWS_SITE_URL || 'https://financial-news.ezerway.com').replace(/\/$/, '');
  const widgetUrl =
    options.snapshot?.widgetUrl ||
    `${baseUrl}${lang === 'en' ? `/en/${type}/widget/` : `/${type}/widget/`}`;
  const pageUrl =
    options.snapshot?.pageUrl ||
    `${baseUrl}${lang === 'en' ? `/en/${type}/` : `/${type}/`}`;

  const dateStr = options.dateStr || new Date().toISOString().slice(0, 10);
  const displayDate = formatDateVN(dateStr);

  const storageVideosDir = path.join(process.cwd(), 'storage', 'videos');
  const tempDir = path.join(process.cwd(), 'storage', 'temp', `widget_${type}_${Date.now()}`);
  fs.mkdirSync(storageVideosDir, { recursive: true });
  fs.mkdirSync(tempDir, { recursive: true });

  logActivity(
    'INFO',
    'WIDGET_CAPTURE',
    `Bắt đầu quay Price Widget 9:16 [${type.toUpperCase()}] (${durationSec}s): ${widgetUrl}`
  );

  const browser = await chromium.launch({ headless: true });
  let recordedWebmPath = '';

  try {
    const context = await browser.newContext({
      viewport: { width: 1080, height: 1920 },
      recordVideo: {
        dir: tempDir,
        size: { width: 1080, height: 1920 },
      },
    });
    const page = await context.newPage();
    await page.goto(widgetUrl, { waitUntil: 'networkidle', timeout: 45000 });
    await page.waitForTimeout(durationSec * 1000);

    const video = page.video();
    await context.close();
    if (video) {
      recordedWebmPath = await video.path();
    }
  } finally {
    await browser.close();
  }

  if (!recordedWebmPath || !fs.existsSync(recordedWebmPath)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw new Error(`Không ghi được file video widget từ ${widgetUrl}`);
  }

  const outBasename = `widget_${type}_${lang}_${dateStr}_${Date.now()}`;
  const outMp4Path = path.join(storageVideosDir, `${outBasename}.mp4`);
  let finalOutputPath = '';
  let usedBgmName: string | undefined;

  const ffmpegBin = getFfmpegPath();

  try {
    if (ffmpegBin) {
      let bgmInfo: { filePath: string; name: string } | null = null;
      if (withBgm) {
        try {
          bgmInfo = await getAutoBgmForVideo({
            trendTitle: COMMODITY_LABELS[type].bgmTitle,
            category: 'finance',
          });
        } catch (bgmErr: unknown) {
          const msg = bgmErr instanceof Error ? bgmErr.message : String(bgmErr);
          logActivity('WARN', 'WIDGET_CAPTURE', `Không tải được nhạc nền BGM: ${msg}`);
        }
      }

      if (bgmInfo && fs.existsSync(bgmInfo.filePath)) {
        try {
          const fadeOutStart = Math.max(0, Math.round((durationSec - 1.5) * 10) / 10);
          await execFileAsync(ffmpegBin, [
            '-y',
            '-i',
            recordedWebmPath,
            '-stream_loop',
            '-1',
            '-i',
            bgmInfo.filePath,
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-filter_complex',
            `[1:a]volume=0.35,afade=t=in:ss=0:d=1,afade=t=out:st=${fadeOutStart}:d=1.5[a]`,
            '-c:a',
            'aac',
            '-b:a',
            '128k',
            '-ar',
            '44100',
            '-map',
            '0:v',
            '-map',
            '[a]',
            '-shortest',
            '-movflags',
            '+faststart',
            outMp4Path,
          ]);
          if (fs.existsSync(outMp4Path)) {
            finalOutputPath = outMp4Path;
            usedBgmName = bgmInfo.name;
          }
        } catch (ffAudioErr: unknown) {
          const msg = ffAudioErr instanceof Error ? ffAudioErr.message : String(ffAudioErr);
          logActivity(
            'WARN',
            'WIDGET_CAPTURE',
            `Lỗi ghép nhạc nền FFmpeg cho widget [${type}]: ${msg}. Chuyển sang mã hóa MP4 không tiếng...`
          );
        }
      }

      if (!finalOutputPath) {
        try {
          await execFileAsync(ffmpegBin, [
            '-y',
            '-i',
            recordedWebmPath,
            '-c:v',
            'libx264',
            '-preset',
            'fast',
            '-crf',
            '22',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            outMp4Path,
          ]);
          if (fs.existsSync(outMp4Path)) {
            finalOutputPath = outMp4Path;
          }
        } catch (ffErr: unknown) {
          const msg = ffErr instanceof Error ? ffErr.message : String(ffErr);
          logActivity('WARN', 'WIDGET_CAPTURE', `Lỗi mã hóa FFmpeg: ${msg}. Dùng file WebM gốc.`);
        }
      }
    }

    if (!finalOutputPath) {
      const outWebmPath = path.join(storageVideosDir, `${outBasename}.webm`);
      fs.copyFileSync(recordedWebmPath, outWebmPath);
      finalOutputPath = outWebmPath;
    }
  } finally {
    try {
      fs.rmSync(tempDir, { recursive: true, force: true });
    } catch {}
  }

  const outFilename = path.basename(finalOutputPath);
  const relVideoPath = `storage/videos/${outFilename}`.replace(/\\/g, '/');

  const meta = COMMODITY_LABELS[type];
  const titleLine = lang === 'en' ? meta.en(displayDate) : meta.vi(displayDate);
  const tags = lang === 'en' ? meta.tagsEn : meta.tagsVi;
  const snippetLine = options.snapshot?.headlineSnippet ? `\n📌 ${options.snapshot.headlineSnippet}` : '';

  const existingReel = options.trendId
    ? (db.prepare('SELECT id FROM reels WHERE trend_id = ?').get(options.trendId) as { id: string } | undefined)
    : undefined;

  const reelId = existingReel?.id || `reel_${crypto.randomBytes(4).toString('hex')}`;
  const caption = `${titleLine}${snippetLine}\n\n${tags} #${reelId}`;
  const commentContent =
    lang === 'en'
      ? `View details at: ${pageUrl}`
      : `Chi tiết xem tại: ${pageUrl}`;
  const geo = lang === 'en' ? 'US' : 'VN';

  if (existingReel) {
    db.prepare(
      `
      UPDATE reels
      SET geo = ?,
          language = ?,
          video_path = ?,
          video_filename = ?,
          caption = ?,
          comment_content = ?,
          comment_status = 'idle'
      WHERE id = ?
    `
    ).run(geo, lang, relVideoPath, outFilename, caption, commentContent, reelId);
  } else {
    db.prepare(
      `
      INSERT INTO reels (id, trend_id, geo, language, video_path, video_filename, caption, comment_content, comment_status, use_original_audio, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'idle', ?, 'draft')
    `
    ).run(reelId, options.trendId || null, geo, lang, relVideoPath, outFilename, caption, commentContent, isReelOriginalAudioDefaultEnabled() ? 1 : 0);
  }

  if (options.trendId) {
    try {
      db.prepare(
        `UPDATE trends SET video_generated = 1, video_path = ?, video_created_at = CURRENT_TIMESTAMP WHERE id = ?`
      ).run(relVideoPath, options.trendId);
    } catch {}
  }

  logActivity(
    'SUCCESS',
    'WIDGET_CAPTURE',
    `Đã quay xong Widget Reel [${type.toUpperCase()}] (ID=${reelId}${usedBgmName ? `, BGM: ${usedBgmName}` : ''}) -> ${relVideoPath}`
  );

  const reel = getReelById(reelId);
  if (!reel) {
    throw new Error(`Không tìm thấy bản ghi Reel vừa tạo (${reelId})`);
  }

  return {
    reel,
    videoPath: relVideoPath,
    widgetUrl,
    pageUrl,
    bgmName: usedBgmName,
  };
}
