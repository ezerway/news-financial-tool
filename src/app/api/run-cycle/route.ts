import { NextRequest, NextResponse, connection } from 'next/server';
import { runAutomationCycle } from '@/services/auto-runner';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const body = await req.json().catch(() => ({}));
    return await runWithProfile(profileId, async () => {
      const result = await runAutomationCycle({
        forcePublish: body.forcePublish,
        limit: body.limit ? parseInt(body.limit, 10) : undefined,
      });
      return NextResponse.json({ success: true, result });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
