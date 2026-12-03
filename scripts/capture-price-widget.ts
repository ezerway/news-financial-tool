/**
 * Capture a 1080x1920 9:16 daily commodity price widget from financial-news.ezerway.com
 * and register a ready-to-publish Reel draft in SQLite for multi-platform publishing.
 *
 * Usage:
 *   pnpm widget:capture -- --type=gold --lang=vi --duration=21
 *   pnpm widget:capture -- --type=oil --lang=vi --duration=21
 *   pnpm widget:capture -- --type=gas --lang=vi --duration=21
 */

import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import db from '../src/lib/db';

type WidgetType = 'gold' | 'oil' | 'gas';

function parseArg(name: string, fallback: string): string {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

const VALID_TYPES = new Set<WidgetType>(['gold', 'oil', 'gas']);

async function main() {
  const typeArg = parseArg('type', 'gold').toLowerCase() as WidgetType;
  if (!VALID_TYPES.has(typeArg)) {
    console.error(`Invalid --type=${typeArg}. Expected: gold | oil | gas`);
    process.exit(1);
  }

  const lang = parseArg('lang', 'vi').toLowerCase() === 'en' ? 'en' : 'vi';
  const durationSec = Math.min(Math.max(parseInt(parseArg('duration', '21'), 10) || 21, 9), 60);
  const baseUrl = (process.env.FINANCIAL_NEWS_SITE_URL || 'https://financial-news.ezerway.com').replace(/\/$/, '');

  const widgetPath = lang === 'en' ? `/en/${typeArg}/widget/` : `/${typeArg}/widget/`;
  const pagePath = lang === 'en' ? `/en/${typeArg}/` : `/${typeArg}/`;
  const widgetUrl = `${baseUrl}${widgetPath}`;
  const pageUrl = `${baseUrl}${pagePath}`;

  const storageVideosDir = path.join(process.cwd(), 'storage', 'videos');
  const tempDir = path.join(process.cwd(), 'storage', 'temp', `widget_${typeArg}_${Date.now()}`);
  fs.mkdirSync(storageVideosDir, { recursive: true });
  fs.mkdirSync(tempDir, { recursive: true });

  console.log(`[widget:capture] Capturing ${widgetUrl} for ${durationSec}s (1080x1920)...`);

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
    console.error('[widget:capture] Failed to record video file.');
    process.exit(1);
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const outFilename = `widget_${typeArg}_${lang}_${todayStr}_${Date.now()}.mp4`;
  const outMp4Path = path.join(storageVideosDir, outFilename);
  const relVideoPath = `storage/videos/${outFilename}`;

  console.log(`[widget:capture] Converting to H.264 MP4: ${outMp4Path}`);
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i',
      recordedWebmPath,
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      outMp4Path,
    ],
    { stdio: 'inherit' }
  );

  // Clean up temp webm folder
  fs.rmSync(tempDir, { recursive: true, force: true });

  const labels: Record<WidgetType, { vi: string; en: string; tags: string }> = {
    gold: {
      vi: `Cập nhật Giá Vàng SJC, PNJ, 24K hôm nay (${todayStr})`,
      en: `Vietnam Gold Prices SJC & 24K Update (${todayStr})`,
      tags: '#GiaVang #GiaVangHomNay #SJC #FinancialNews',
    },
    oil: {
      vi: `Cập nhật Giá Xăng Dầu Petrolimex hôm nay (${todayStr})`,
      en: `Vietnam Fuel & Petrolimex Prices Update (${todayStr})`,
      tags: '#GiaXangDau #Petrolimex #RON95 #FinancialNews',
    },
    gas: {
      vi: `Cập nhật Giá Gas 12kg & 45kg toàn quốc (${todayStr})`,
      en: `Vietnam LPG Gas Cylinder Prices Update (${todayStr})`,
      tags: '#GiaGas #GiaGasHomNay #FinancialNews',
    },
  };

  const reelId = `reel_${crypto.randomBytes(4).toString('hex')}`;
  const caption = `${labels[typeArg][lang]}\n\n${labels[typeArg].tags} #${reelId}`;
  const commentContent =
    lang === 'en'
      ? `📊 Full interactive chart & 30-day price history: ${pageUrl}`
      : `📊 Xem bảng giá chi tiết & biểu đồ lịch sử 30 ngày tại: ${pageUrl}`;

  db.prepare(
    `
    INSERT INTO reels (id, geo, language, video_path, video_filename, caption, comment_content, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'draft')
  `
  ).run(reelId, lang === 'en' ? 'US' : 'VN', lang, relVideoPath, outFilename, caption, commentContent);

  console.log(`[widget:capture] Done! Created Reel draft ID=${reelId} -> ${relVideoPath}`);
}

main().catch((err) => {
  console.error('[widget:capture] Fatal error:', err);
  process.exit(1);
});
