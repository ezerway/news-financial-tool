import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import db from '@/lib/db';
import { getStorageDir } from '@/services/playwright/session';
import {
  formatBytes,
  getDirStats,
  cleanOldReelsStorage,
  cleanAllStorage,
  cleanTempStorage,
} from '@/services/storage-cleanup';

export async function GET() {
  try {
    const storageDir = getStorageDir();
    const screenshotsDir = path.join(/*turbopackIgnore: true*/ storageDir, 'screenshots');
    const postImagesDir = path.join(/*turbopackIgnore: true*/ storageDir, 'post-images');
    const videosDir = path.join(/*turbopackIgnore: true*/ storageDir, 'videos');
    const tempDir = path.join(/*turbopackIgnore: true*/ storageDir, 'temp');
    const musicDir = path.join(/*turbopackIgnore: true*/ storageDir, 'music');

    const scStats = getDirStats(screenshotsDir);
    const postImgStats = getDirStats(postImagesDir);
    const vdStats = getDirStats(videosDir);
    const tmpStats = getDirStats(tempDir);
    const musicStats = getDirStats(musicDir);

    const combinedImagesCount = scStats.count + postImgStats.count;
    const combinedImagesBytes = scStats.sizeBytes + postImgStats.sizeBytes;
    const totalBytes = combinedImagesBytes + vdStats.sizeBytes + tmpStats.sizeBytes + musicStats.sizeBytes;

    let postsCount = 0;
    let reelsCount = 0;
    let trendsCount = 0;
    try {
      const p = db.prepare('SELECT COUNT(*) as c FROM posts').get() as any;
      postsCount = p?.c || 0;
      const r = db.prepare('SELECT COUNT(*) as c FROM reels').get() as any;
      reelsCount = r?.c || 0;
      const t = db.prepare('SELECT COUNT(*) as c FROM trends').get() as any;
      trendsCount = t?.c || 0;
    } catch {}

    return NextResponse.json({
      success: true,
      screenshots: {
        count: combinedImagesCount,
        sizeBytes: combinedImagesBytes,
        sizeFormatted: formatBytes(combinedImagesBytes),
      },
      postImages: {
        count: postImgStats.count,
        sizeBytes: postImgStats.sizeBytes,
        sizeFormatted: formatBytes(postImgStats.sizeBytes),
      },
      videos: {
        count: vdStats.count,
        sizeBytes: vdStats.sizeBytes,
        sizeFormatted: formatBytes(vdStats.sizeBytes),
      },
      temp: {
        count: tmpStats.count,
        sizeBytes: tmpStats.sizeBytes,
        sizeFormatted: formatBytes(tmpStats.sizeBytes),
      },
      music: {
        count: musicStats.count,
        sizeBytes: musicStats.sizeBytes,
        sizeFormatted: formatBytes(musicStats.sizeBytes),
      },
      totalCount: combinedImagesCount + vdStats.count + tmpStats.count + musicStats.count,
      totalSizeBytes: totalBytes,
      totalFormatted: formatBytes(totalBytes),
      postsCount,
      reelsCount,
      trendsCount,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    let body: any = {};
    try {
      body = await req.json();
    } catch {}

    const type = body?.type || 'all';
    const days = typeof body?.days === 'number' ? body.days : 1;

    if (type === 'temp') {
      const result = cleanTempStorage(0);
      return NextResponse.json({
        type: 'temp',
        ...result,
      });
    }

    if (type === 'old_posts_reels' || type === 'old_reels' || type === 'reels') {
      const result = await cleanOldReelsStorage(days);
      return NextResponse.json({
        type: 'old_posts_reels',
        days,
        ...result,
      });
    }

    // Mặc định: Dọn dẹp toàn bộ screenshots và videos
    const result = await cleanAllStorage();
    return NextResponse.json({
      type: 'all',
      ...result,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
