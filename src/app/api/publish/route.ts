import { NextRequest, NextResponse, connection } from 'next/server';
import db from '@/lib/db';
import { enqueuePlaywrightJob, enqueueAndWaitPlaywrightJob } from '@/services/playwright-queue';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import { PostItem } from '@/types';

export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const { postId, headless, force, wait } = await req.json();
    return await runWithProfile(profileId, async () => {

    if (!postId) {
      return NextResponse.json({ success: false, error: 'postId is required' }, { status: 400 });
    }

    const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId) as
      | (Record<string, unknown> & { source_urls?: string | null; image_paths?: string | null })
      | undefined;
    if (!row) {
      return NextResponse.json({ success: false, error: 'Post not found' }, { status: 404 });
    }

    let parsedImagePaths: string[] = [];
    if (row.image_paths) {
      try {
        const parsed = JSON.parse(row.image_paths);
        if (Array.isArray(parsed)) parsedImagePaths = parsed.filter((x): x is string => typeof x === 'string');
      } catch {}
    }

    const post: PostItem = {
      ...(row as unknown as PostItem),
      source_urls: row.source_urls ? JSON.parse(row.source_urls) : [],
      image_paths: parsedImagePaths,
    };

    if (post.status === 'published' && !Boolean(force)) {
      return NextResponse.json(
        {
          success: false,
          error: `Bài viết "${post.trend_title}" đã được xuất bản trước đó vào ${post.published_at || 'trước đây'}. Không thể đăng lại để tránh trùng lặp bài viết.`,
        },
        { status: 400 }
      );
    }

    const input = {
      type: 'publish_post_fb' as const,
      targetId: post.id,
      targetLabel: (post.trend_title || post.id).slice(0, 100),
      payload: {
        headless: headless !== undefined ? Boolean(headless) : true,
        force: Boolean(force),
        triggerAutoVideo: true,
      },
    };

    if (Boolean(wait)) {
      const outcome = await enqueueAndWaitPlaywrightJob(input);
      return NextResponse.json({
        success: outcome.success,
        result: outcome.result,
        error: outcome.error,
        job: outcome.job,
      });
    }

    const queued = enqueuePlaywrightJob(input);
    return NextResponse.json(
      {
        success: true,
        queued: true,
        alreadyQueued: queued.alreadyQueued,
        position: queued.position,
        job: queued.job,
      },
      { status: 202 }
    );
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
