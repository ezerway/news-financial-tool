import { NextRequest, NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs';
import db from '@/lib/db';
import { PostItem } from '@/types';
import { sanitizePostAndComment } from '@/services/post-formatter';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status');
    const geo = searchParams.get('geo');

    let query = 'SELECT * FROM posts';
    const conditions: string[] = [];
    const params: any[] = [];

    if (status && status !== 'all') {
      conditions.push('status = ?');
      params.push(status);
    }

    if (geo && geo !== 'all') {
      conditions.push('geo = ?');
      params.push(geo);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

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
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || 'failed';

    let selectQuery = 'SELECT id, trend_id, screenshot_path, video_path, image_paths FROM posts';
    const params: any[] = [];
    if (status !== 'all') {
      selectQuery += ' WHERE status = ?';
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
    let deleteQuery = 'DELETE FROM posts';
    if (status !== 'all') {
      deleteQuery += ' WHERE status = ?';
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
