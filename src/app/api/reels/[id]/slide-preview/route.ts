import { NextRequest, NextResponse } from 'next/server';
import db, { logActivity, resolveTargetLanguage } from '@/lib/db';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import { TrendItem } from '@/types';
import { generateVideoSlideScript, sanitizeAndFormatScript } from '@/services/video-script-generator';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    const reel = db.prepare('SELECT * FROM reels WHERE id = ?').get(id) as any;
    if (!reel) {
      return NextResponse.json(
        { success: false, error: `Không tìm thấy Reel với ID: ${id}` },
        { status: 404 }
      );
    }

    const activeProfileId = reel.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
    // 1. Tìm xu hướng liên kết với Reel
    let trendRow: any = null;
    if (reel.trend_id) {
      trendRow = db.prepare('SELECT * FROM trends WHERE id = ?').get(reel.trend_id);
    }
    if (!trendRow && reel.video_path) {
      trendRow = db.prepare('SELECT * FROM trends WHERE video_path = ?').get(reel.video_path);
    }

    const targetLang = resolveTargetLanguage(trendRow?.geo || reel.geo || 'VN');

    // Nếu tìm thấy xu hướng có kịch bản đã lưu
    if (trendRow?.slide_script_json) {
      try {
        const parsed = JSON.parse(trendRow.slide_script_json);
        if (parsed && parsed.intro && parsed.slide1) {
          const sanitized = sanitizeAndFormatScript(parsed, targetLang);
          return NextResponse.json({
            success: true,
            script: sanitized,
            fromCache: true,
            trend: {
              id: trendRow.id,
              title: trendRow.title,
              video_generated: 1,
              video_path: reel.video_path,
            },
          });
        }
      } catch {}
    }

    // Nếu reel có kịch bản lưu riêng
    if (reel.slide_script_json) {
      try {
        const parsed = JSON.parse(reel.slide_script_json);
        if (parsed && parsed.intro && parsed.slide1) {
          const sanitized = sanitizeAndFormatScript(parsed, targetLang);
          return NextResponse.json({
            success: true,
            script: sanitized,
            fromCache: true,
            trend: {
              id: trendRow?.id || reel.id,
              title: trendRow?.title || reel.caption?.slice(0, 80) || reel.video_filename || 'Video Reel',
              video_generated: 1,
              video_path: reel.video_path,
            },
          });
        }
      } catch {}
    }

    // Nếu chưa có, tạo đối tượng trend để sinh kịch bản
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
        title: cleanTitle,
        geo: reel.geo || 'VN',
        approx_traffic: '',
        category: 'Tin tức',
        status: 'drafted',
        pub_date: reel.created_at || new Date().toISOString(),
        articles: [],
      };
    }

    logActivity('INFO', 'REEL_SLIDE_PREVIEW', `Đang tạo kịch bản slide cho Reel [${id}]: "${trendToUse.title}"...`);
    const script = await generateVideoSlideScript(trendToUse);

    // Lưu lại vào DB
    try {
      if (trendRow?.id) {
        db.prepare('UPDATE trends SET slide_script_json = ? WHERE id = ?').run(
          JSON.stringify(script),
          trendRow.id
        );
      }
      db.prepare('UPDATE reels SET slide_script_json = ? WHERE id = ?').run(
        JSON.stringify(script),
        reel.id
      );
    } catch {}

    return NextResponse.json({
      success: true,
      script,
      fromCache: false,
      trend: {
        id: trendToUse.id,
        title: trendToUse.title,
        video_generated: 1,
        video_path: reel.video_path,
      },
    });
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi tải bản xem trước slide cho Reel' },
      { status: 500 }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    const reel = db.prepare('SELECT * FROM reels WHERE id = ?').get(id) as any;
    if (!reel) {
      return NextResponse.json(
        { success: false, error: `Không tìm thấy Reel với ID: ${id}` },
        { status: 404 }
      );
    }

    const activeProfileId = reel.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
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
        title: cleanTitle,
        geo: reel.geo || 'VN',
        approx_traffic: '',
        category: 'Tin tức',
        status: 'drafted',
        pub_date: reel.created_at || new Date().toISOString(),
        articles: [],
      };
    }

    logActivity('INFO', 'REEL_SLIDE_PREVIEW', `Đang sinh lại kịch bản Slide cho Reel [${id}]: "${trendToUse.title}"...`);
    const script = await generateVideoSlideScript(trendToUse);

    try {
      if (trendRow?.id) {
        db.prepare('UPDATE trends SET slide_script_json = ? WHERE id = ?').run(
          JSON.stringify(script),
          trendRow.id
        );
      }
      db.prepare('UPDATE reels SET slide_script_json = ? WHERE id = ?').run(
        JSON.stringify(script),
        reel.id
      );
    } catch {}

    return NextResponse.json({
      success: true,
      message: 'Đã sinh lại kịch bản slide thành công!',
      script,
      trend: {
        id: trendToUse.id,
        title: trendToUse.title,
        video_generated: 1,
        video_path: reel.video_path,
      },
    });
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi sinh kịch bản slide' },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));

    if (!body.script) {
      return NextResponse.json(
        { success: false, error: 'Thiếu nội dung script để lưu' },
        { status: 400 }
      );
    }

    const reel = db.prepare('SELECT * FROM reels WHERE id = ?').get(id) as any;
    if (!reel) {
      return NextResponse.json(
        { success: false, error: `Không tìm thấy Reel với ID: ${id}` },
        { status: 404 }
      );
    }

    const scriptJson = JSON.stringify(body.script);
    db.prepare('UPDATE reels SET slide_script_json = ? WHERE id = ?').run(scriptJson, id);

    if (reel.trend_id) {
      db.prepare('UPDATE trends SET slide_script_json = ? WHERE id = ?').run(scriptJson, reel.trend_id);
    }

    return NextResponse.json({
      success: true,
      message: 'Đã lưu chỉnh sửa kịch bản slide thành công!',
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi lưu kịch bản slide' },
      { status: 500 }
    );
  }
}
