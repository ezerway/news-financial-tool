import { NextRequest, NextResponse } from 'next/server';
import { getReelById, updateReel } from '@/services/reels';
import { enqueuePlaywrightJob, enqueueAndWaitPlaywrightJob } from '@/services/playwright-queue';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const requestProfileId = resolveRequestProfileId(req);
    const { id } = await params;
    let headless = true;
    let wait = false;
    let useOriginalAudio: boolean | undefined = undefined;

    try {
      const body = await req.json();
      if (body && body.headless !== undefined) {
        headless = Boolean(body.headless);
      }
      if (body && body.wait !== undefined) {
        wait = Boolean(body.wait);
      }
      if (body && body.useOriginalAudio !== undefined) {
        useOriginalAudio = Boolean(body.useOriginalAudio);
      } else if (body && body.use_original_audio !== undefined) {
        useOriginalAudio = Boolean(body.use_original_audio);
      }
    } catch {
      // Body is optional
    }

    const reel = getReelById(id);
    if (!reel) {
      return NextResponse.json({ success: false, error: 'Không tìm thấy Reel' }, { status: 404 });
    }

    const activeProfileId = reel.profile_id || requestProfileId;
    return await runWithProfile(activeProfileId, async () => {
      if (useOriginalAudio !== undefined) {
        updateReel(id, { use_original_audio: useOriginalAudio ? 1 : 0 });
      }
      const targetLabel = (reel.caption?.split('\n')[0] || reel.video_filename || reel.id).slice(0, 100);
      const input = {
        type: 'publish_reel_youtube' as const,
        targetId: id,
        targetLabel,
        payload: {
          headless,
          ...(useOriginalAudio !== undefined ? { useOriginalAudio } : {}),
        },
        profileId: activeProfileId,
      };

      if (wait) {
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
