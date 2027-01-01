import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import db, { logActivity } from '@/lib/db';
import { TrendItem } from '@/types';
import { renderTrendVideo } from '@/services/video/video-renderer';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const templateId = body.templateId as string | undefined;
    const bgmTrackId = body.bgmTrackId as string | undefined;
    const script = body.script;

    const reel = db.prepare('SELECT * FROM reels WHERE id = ?').get(id) as any;
    if (!reel) {
      return NextResponse.json(
        { success: false, error: `Không tìm thấy Reel với ID: ${id}` },
        { status: 404 }
      );
    }

    const activeProfileId = reel.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
      // 1. Tìm xu hướng tương ứng
      let trendRow: any = null;
      if (reel.trend_id) {
        trendRow = db.prepare('SELECT * FROM trends WHERE id = ?').get(reel.trend_id);
      }
      if (!trendRow && reel.video_path) {
        trendRow = db.prepare('SELECT * FROM trends WHERE video_path = ?').get(reel.video_path);
      }

      let trendToUse: TrendItem;
      if (trendRow) {
        trendToUse = {
          ...trendRow,
          articles: trendRow.articles_json ? JSON.parse(trendRow.articles_json) : [],
        };
      } else {
        const cleanTitle = reel.caption
          ? reel.caption.split('\n')[0].replace(/^🔥\s*\[.*?\]\s*/i, '').trim().slice(0, 90)
          : (reel.video_filename || 'Bản tin tài chính');
        trendToUse = {
          id: reel.id,
          profile_id: activeProfileId,
          title: cleanTitle,
          geo: reel.geo || 'VN',
          approx_traffic: '',
          category: 'Tin tức',
          status: 'drafted',
          pub_date: reel.created_at || new Date().toISOString(),
          articles: [],
        };
      }

      logActivity('INFO', 'REEL_REGENERATE_VIDEO', `Bắt đầu tạo lại video cho Reel [${id}]: "${trendToUse.title}" (Template: ${templateId || 'mặc định'})...`, undefined, activeProfileId);

      // Tạo lại video với force = true
      const result = await renderTrendVideo(trendToUse, {
        force: true,
        templateId,
        script,
        bgmTrackId,
      });

      // Cập nhật lại đường dẫn file video cho chính Reel này
      const filename = path.basename(result.videoPath);
      db.prepare(`
        UPDATE reels 
        SET video_path = ?, 
            video_filename = ?,
            status = 'draft'
        WHERE id = ?
      `).run(result.videoPath, filename, id);

      logActivity('SUCCESS', 'REEL_REGENERATE_VIDEO', `Đã tạo lại video thành công cho Reel [${id}]: ${result.videoPath}`, undefined, activeProfileId);

      return NextResponse.json({
        success: true,
        message: 'Đã tạo lại video thành công!',
        videoPath: result.videoPath,
        data: result,
      });
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi tạo lại video cho Reel' },
      { status: 500 }
    );
  }
}
