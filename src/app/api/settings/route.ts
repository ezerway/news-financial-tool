import { NextRequest, NextResponse, connection } from 'next/server';
import { getAllSettings, setSetting } from '@/lib/db';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import { checkFacebookLoginStatus } from '@/services/playwright/session';

export async function GET(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    return await runWithProfile(profileId, async () => {
      const settings = getAllSettings(profileId);
      const fbStatus = await checkFacebookLoginStatus();

      return NextResponse.json({
        success: true,
        profileId,
        settings,
        fbStatus,
      });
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
    return runWithProfile(profileId, () => {
      for (const [key, value] of Object.entries(body)) {
        if (typeof value === 'string') {
          setSetting(key, value, profileId);
        }
      }
      return NextResponse.json({ success: true, profileId, settings: getAllSettings(profileId) });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
