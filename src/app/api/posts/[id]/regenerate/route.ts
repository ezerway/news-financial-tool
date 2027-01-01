import { NextRequest, NextResponse } from 'next/server';
import db, { logActivity } from '@/lib/db';
import { generateSocialPost } from '@/services/ai-generator';
import { TrendItem } from '@/types';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const requestProfileId = resolveRequestProfileId(req);
  try {
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const customTone = body.customTone as string | undefined;

    // 1. Tìm thông tin bài viết hiện tại
    const postRow = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as any;
    if (!postRow) {
      return NextResponse.json(
        { success: false, error: `Không tìm thấy bài viết với ID: ${id}` },
        { status: 404 }
      );
    }

    const activeProfileId = postRow.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
      // 2. Tìm trend tương ứng
      let trendRow: any = null;
      if (postRow.trend_id) {
        trendRow = db.prepare('SELECT * FROM trends WHERE id = ?').get(postRow.trend_id);
      }
      if (!trendRow && postRow.trend_title) {
        trendRow = db.prepare('SELECT * FROM trends WHERE profile_id = ? AND LOWER(TRIM(title)) = LOWER(TRIM(?))').get(activeProfileId, postRow.trend_title);
      }

      let trend: TrendItem;
      if (trendRow) {
        trend = {
          ...trendRow,
          articles: trendRow.articles_json ? JSON.parse(trendRow.articles_json) : [],
        };
      } else {
        // Fallback nếu không có record trend trong database
        const existingUrls = postRow.source_urls ? JSON.parse(postRow.source_urls) : [];
        trend = {
          id: postRow.trend_id || 'trend_temp_' + Date.now(),
          profile_id: activeProfileId,
          title: postRow.trend_title,
          approx_traffic: 'Hàng nghìn lượt quan tâm',
          geo: postRow.geo || 'VN',
          category: 'finance',
          status: 'discovered',
          pub_date: new Date().toISOString(),
          articles: existingUrls.map((u: string) => ({
            title: postRow.trend_title,
            snippet: '',
            url: u,
            source: 'Báo chí chính thống',
          })),
          created_at: new Date().toISOString(),
        };
      }

      logActivity('INFO', 'REGENERATE_POST', `Người dùng yêu cầu viết lại nội dung bài đăng [${id}] cho: "${trend.title}"...`, undefined, activeProfileId);

      // 3. Gọi hàm sinh bài viết và ghi đè trực tiếp lên bài viết cũ (targetPostId: id)
      const updatedPost = await generateSocialPost(trend, customTone, { force: true, targetPostId: id });

      logActivity('SUCCESS', 'REGENERATE_POST', `Đã viết lại bài đăng [${id}] thành công cho: "${trend.title}".`, undefined, activeProfileId);

      return NextResponse.json({
        success: true,
        message: 'Đã tạo lại nội dung bài viết thành công!',
        post: updatedPost,
      });
    });
  } catch (err: any) {
    logActivity('ERROR', 'REGENERATE_POST', `Lỗi khi viết lại bài đăng: ${err.message}`, undefined, requestProfileId);
    return NextResponse.json(
      { success: false, error: err.message || 'Lỗi khi viết lại bài viết' },
      { status: 500 }
    );
  }
}
