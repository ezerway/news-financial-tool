import { NextRequest, NextResponse } from 'next/server';
import db, { logActivity } from '@/lib/db';
import { convertCommentLinks } from '@/lib/link-redirect';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    const body = await req.json();

    const existingPost = db.prepare('SELECT geo, profile_id FROM posts WHERE id = ?').get(id) as
      | { geo?: string; profile_id?: string }
      | undefined;
    const activeProfileId = existingPost?.profile_id || requestProfileId;

    return await runWithProfile(activeProfileId, async () => {
      const updates: string[] = [];
      const values: any[] = [];

      if (body.post_content !== undefined) {
        updates.push('post_content = ?');
        values.push(body.post_content);
      }
      if (body.comment_content !== undefined) {
        const postCountry = (body.geo || existingPost?.geo || 'VN').toUpperCase();
        updates.push('comment_content = ?');
        values.push(
          body.comment_content
            ? convertCommentLinks(body.comment_content, false, { pid: id, country: postCountry })
            : body.comment_content
        );
      }
      if (body.fb_post_url !== undefined) {
        updates.push('fb_post_url = ?');
        values.push(body.fb_post_url);
        logActivity(
          'INFO',
          'UPDATE_POST_LINK',
          `Đã cập nhật thủ công link bài viết Facebook [${id}]: ${body.fb_post_url || '(Đã xóa link)'}`,
          undefined,
          activeProfileId
        );
      }
      if (body.status !== undefined) {
        updates.push('status = ?');
        values.push(body.status);
      }
      if (body.scheduled_at !== undefined) {
        let normalizedSchedule: string | null = null;
        if (typeof body.scheduled_at === 'string' && body.scheduled_at.trim()) {
          const parsed = new Date(body.scheduled_at.trim());
          if (!Number.isNaN(parsed.getTime())) {
            normalizedSchedule = parsed.toISOString();
          }
        }
        updates.push('scheduled_at = ?');
        values.push(normalizedSchedule);
        if (body.status === undefined) {
          updates.push('status = ?');
          values.push(normalizedSchedule ? 'scheduled' : 'draft');
        }
        logActivity(
          'INFO',
          'SCHEDULE_POST',
          normalizedSchedule
            ? `Đã lên lịch đăng bài viết [${id}] vào ${normalizedSchedule}`
            : `Đã hủy lịch đăng bài viết [${id}]`,
          undefined,
          activeProfileId
        );
      }
      if (body.image_paths !== undefined) {
        const normalized = Array.isArray(body.image_paths)
          ? body.image_paths.filter((x: unknown) => typeof x === 'string')
          : [];
        updates.push('image_paths = ?');
        values.push(JSON.stringify(normalized));
      }

      if (updates.length === 0) {
        return NextResponse.json({ success: true, message: 'No changes provided' });
      }

      values.push(id);
      db.prepare(`UPDATE posts SET ${updates.join(', ')} WHERE id = ?`).run(...values);

      return NextResponse.json({ success: true });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

import path from 'path';
import fs from 'fs';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    // Lấy thông tin bài viết để xóa ảnh và video liên quan
    const post = db.prepare('SELECT trend_id, screenshot_path, video_path, image_paths FROM posts WHERE id = ?').get(id) as {
      trend_id?: string;
      screenshot_path?: string;
      video_path?: string;
      image_paths?: string | null;
    } | undefined;

    if (post?.trend_id) {
      db.prepare("UPDATE trends SET status = 'discovered' WHERE id = ?").run(post.trend_id);
    }

    const screenshotsDir = path.join(process.cwd(), 'storage', 'screenshots');
    const videosDir = path.join(process.cwd(), 'storage', 'videos');
    const postImagesDir = path.join(process.cwd(), 'storage', 'post-images');

    // 0. Xóa ảnh đính kèm bài viết trong storage/post-images
    if (post?.image_paths) {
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

    // 1. Xóa ảnh screenshot theo đường dẫn lưu trong db
    if (post?.screenshot_path) {
      try {
        const imgPath = path.join(screenshotsDir, path.basename(post.screenshot_path));
        if (fs.existsSync(imgPath)) {
          fs.unlinkSync(imgPath);
        }
      } catch {}
    }

    // Xóa tất cả ảnh screenshot liên quan đến ID bài viết (phòng trường hợp thử nhiều lần)
    try {
      if (fs.existsSync(screenshotsDir)) {
        const files = fs.readdirSync(screenshotsDir);
        for (const file of files) {
          if (file.includes(id)) {
            try { fs.unlinkSync(path.join(screenshotsDir, file)); } catch {}
          }
        }
      }
    } catch {}

    // 2. Xóa video theo đường dẫn lưu trong db
    if (post?.video_path) {
      try {
        const vidPath = path.join(videosDir, path.basename(post.video_path));
        if (fs.existsSync(vidPath)) {
          fs.unlinkSync(vidPath);
        }
      } catch {}
    }

    // Xóa tất cả video liên quan đến ID bài viết
    try {
      if (fs.existsSync(videosDir)) {
        const files = fs.readdirSync(videosDir);
        for (const file of files) {
          if (file.includes(id)) {
            try { fs.unlinkSync(path.join(videosDir, file)); } catch {}
          }
        }
      }
    } catch {}

    try {
      db.prepare(`
        UPDATE playwright_jobs
        SET status = 'cancelled',
            error_message = 'Bài viết đã bị xóa',
            finished_at = CURRENT_TIMESTAMP
        WHERE target_id = ? AND status = 'queued'
      `).run(id);
    } catch {}

    db.prepare('DELETE FROM posts WHERE id = ?').run(id);
    return NextResponse.json({ success: true, message: 'Post and associated media deleted successfully' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
