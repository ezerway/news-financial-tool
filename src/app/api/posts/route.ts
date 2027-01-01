import { NextRequest, NextResponse, connection } from 'next/server';
import crypto from 'node:crypto';
import path from 'path';
import fs from 'fs';
import db, { logActivity, resolveTargetLanguage } from '@/lib/db';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import { PostItem } from '@/types';
import { sanitizePostAndComment } from '@/services/post-formatter';
import { convertCommentLinks } from '@/lib/link-redirect';
import { generateAndAttachImageForPost } from '@/services/post-image-generator';

export async function GET(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    return runWithProfile(profileId, () => {
      const { searchParams } = new URL(req.url);
      const status = searchParams.get('status');
      const geo = searchParams.get('geo');

      let query = 'SELECT * FROM posts';
      const conditions: string[] = ['profile_id = ?'];
      const params: any[] = [profileId];

      if (status && status !== 'all') {
        conditions.push('status = ?');
        params.push(status);
      }

      if (geo && geo !== 'all') {
        conditions.push('geo = ?');
        params.push(geo);
      }

      query += ' WHERE ' + conditions.join(' AND ');
      query += ' ORDER BY created_at DESC';

      const rows = db.prepare(query).all(...params) as any[];
      const posts: PostItem[] = rows.map((r) => {
        const sanitized = sanitizePostAndComment(r.post_content, r.comment_content);
        let imagePaths: string[] = [];
        if (r.image_paths) {
          try {
            const parsed = JSON.parse(r.image_paths);
            if (Array.isArray(parsed)) imagePaths = parsed.filter((x) => typeof x === 'string');
          } catch {}
        }
        return {
          ...r,
          post_content: sanitized.postContent,
          comment_content: sanitized.commentContent || r.comment_content,
          source_urls: r.source_urls ? JSON.parse(r.source_urls) : [],
          image_paths: imagePaths,
        };
      });

      return NextResponse.json({ success: true, posts });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const body = await req.json();
    return await runWithProfile(profileId, async () => {
    const rawContent = typeof body.post_content === 'string' ? body.post_content.trim() : '';
    if (!rawContent) {
      return NextResponse.json(
        { success: false, error: 'Nội dung bài viết không được để trống' },
        { status: 400 }
      );
    }

    const geo = (typeof body.geo === 'string' && body.geo.trim() ? body.geo.trim() : 'VN').toUpperCase();
    const language =
      typeof body.language === 'string' && body.language.trim()
        ? body.language.trim().toLowerCase()
        : resolveTargetLanguage(geo);

    const rawTitle = typeof body.trend_title === 'string' ? body.trend_title.trim() : '';
    const firstLine = rawContent.split('\n')[0]?.replace(/#\S+/g, '').trim() || 'Bài viết thủ công';
    const trendTitle = rawTitle || (firstLine.length > 80 ? firstLine.slice(0, 77).trimEnd() + '...' : firstLine);

    const id = `post_${crypto.randomUUID().slice(0, 8)}`;
    const rawComment = typeof body.comment_content === 'string' ? body.comment_content.trim() : '';
    const commentContent = rawComment
      ? convertCommentLinks(rawComment, false, { pid: id, country: geo })
      : '';

    let scheduledAt: string | null = null;
    if (typeof body.scheduled_at === 'string' && body.scheduled_at.trim()) {
      const parsedDate = new Date(body.scheduled_at.trim());
      if (!Number.isNaN(parsedDate.getTime())) {
        scheduledAt = parsedDate.toISOString();
      }
    }
    const status = scheduledAt ? 'scheduled' : 'draft';

    db.prepare(`
      INSERT INTO posts (id, profile_id, trend_id, trend_title, geo, language, post_content, comment_content, source_urls, status, scheduled_at, created_at)
      VALUES (?, ?, NULL, ?, ?, ?, ?, ?, '[]', ?, ?, CURRENT_TIMESTAMP)
    `).run(id, profileId, trendTitle, geo, language, rawContent, commentContent, status, scheduledAt);

    if (body.autoGenerateImage === true) {
      try {
        await generateAndAttachImageForPost(id);
      } catch (imgErr: any) {
        logActivity('WARN', 'POST_IMAGE', `Tạo ảnh tự động cho bài viết thủ công [${id}] thất bại: ${imgErr?.message || imgErr}`);
      }
    }

    const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id) as any;
    let imagePaths: string[] = [];
    if (row?.image_paths) {
      try {
        const parsed = JSON.parse(row.image_paths);
        if (Array.isArray(parsed)) imagePaths = parsed.filter((x: unknown) => typeof x === 'string');
      } catch {}
    }

    const post: PostItem = {
      ...row,
      source_urls: [],
      image_paths: imagePaths,
    };

    logActivity(
      'INFO',
      'CREATE_POST_MANUAL',
      `Đã tạo bài viết thủ công [${id}] (${geo}/${language}, ${status}${scheduledAt ? `, hẹn: ${scheduledAt}` : ''}): ${trendTitle}`
    );

    return NextResponse.json({ success: true, post });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'failed';

    let selectQuery = 'SELECT id, trend_id, screenshot_path, video_path, image_paths FROM posts WHERE profile_id = ?';
    const params: any[] = [profileId];
    if (status !== 'all') {
      selectQuery += ' AND status = ?';
      params.push(status);
    }

    const postsToDelete = db.prepare(selectQuery).all(...params) as {
      id: string;
      trend_id?: string;
      screenshot_path?: string;
      video_path?: string;
      image_paths?: string | null;
    }[];

    if (postsToDelete.length === 0) {
      return NextResponse.json({ success: true, count: 0, message: 'Không có bài viết nào để xóa' });
    }

    const screenshotsDir = path.join(process.cwd(), 'storage', 'screenshots');
    const videosDir = path.join(process.cwd(), 'storage', 'videos');
    const postImagesDir = path.join(process.cwd(), 'storage', 'post-images');

    for (const post of postsToDelete) {
      // 1. Reset trend status về 'discovered'
      if (post.trend_id) {
        db.prepare("UPDATE trends SET status = 'discovered' WHERE id = ?").run(post.trend_id);
      }

      // 1b. Xóa hình ảnh đính kèm bài viết trong storage/post-images
      if (post.image_paths) {
        try {
          const parsedImgs = JSON.parse(post.image_paths);
          if (Array.isArray(parsedImgs)) {
            for (const p of parsedImgs) {
              if (typeof p === 'string') {
                const imgFile = path.join(postImagesDir, path.basename(p));
                if (fs.existsSync(imgFile)) fs.unlinkSync(imgFile);
              }
            }
          }
        } catch {}
      }

      // 2. Xóa ảnh screenshot liên quan
      if (post.screenshot_path) {
        try {
          const imgPath = path.join(screenshotsDir, path.basename(post.screenshot_path));
          if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
        } catch {}
      }
      try {
        if (fs.existsSync(screenshotsDir)) {
          const files = fs.readdirSync(screenshotsDir);
          for (const file of files) {
            if (file.includes(post.id)) {
              try { fs.unlinkSync(path.join(screenshotsDir, file)); } catch {}
            }
          }
        }
      } catch {}

      // 3. Xóa video liên quan
      if (post.video_path) {
        try {
          const vidPath = path.join(videosDir, path.basename(post.video_path));
          if (fs.existsSync(vidPath)) fs.unlinkSync(vidPath);
        } catch {}
      }
      try {
        if (fs.existsSync(videosDir)) {
          const files = fs.readdirSync(videosDir);
          for (const file of files) {
            if (file.includes(post.id)) {
              try { fs.unlinkSync(path.join(videosDir, file)); } catch {}
            }
          }
        }
      } catch {}
    }

    // Xóa các bài viết khỏi cơ sở dữ liệu
    let deleteQuery = 'DELETE FROM posts WHERE profile_id = ?';
    if (status !== 'all') {
      deleteQuery += ' AND status = ?';
    }
    db.prepare(deleteQuery).run(...params);

    return NextResponse.json({
      success: true,
      count: postsToDelete.length,
      message: `Đã xóa thành công ${postsToDelete.length} bài viết và toàn bộ file ảnh/video liên quan`,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
