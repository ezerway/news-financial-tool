import { NextRequest, NextResponse } from 'next/server';
import { getReelById } from '@/services/reels';
import { enqueuePlaywrightJob, enqueueAndWaitPlaywrightJob } from '@/services/playwright-queue';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    let comment: string | undefined;
    let wait = false;

    try {
      const body = await req.json();
      if (body && typeof body.comment === 'string') {
        comment = body.comment;
      }
      if (body && body.wait !== undefined) {
        wait = Boolean(body.wait);
      }
    } catch {
      // Body is optional
    }

    const reel = getReelById(id);
    if (!reel) {
      return NextResponse.json({ success: false, error: 'Reel không tồn tại' }, { status: 404 });
    }

    const activeProfileId = reel.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
      const targetLabel = (reel.caption?.split('\n')[0] || reel.video_filename || reel.id).slice(0, 100);
      const input = {
        type: 'comment_reel_youtube' as const,
        targetId: id,
        targetLabel,
        payload: comment !== undefined ? { customComment: comment } : undefined,
        profileId: activeProfileId,
      };

      if (wait) {
        const outcome = await enqueueAndWaitPlaywrightJob<{ message?: string }>(input);
        return NextResponse.json({
          success: outcome.success,
          message: outcome.result?.message,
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
