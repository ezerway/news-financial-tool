import { NextRequest, NextResponse, connection } from 'next/server';
import { createProfile, listProfiles, logActivity } from '@/lib/db';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function GET(req: NextRequest) {
  await connection();
  try {
    const activeProfileId = resolveRequestProfileId(req);
    const profiles = listProfiles();
    return NextResponse.json({ profiles, activeProfileId });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to list profiles' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  await connection();
  try {
    const body = await req.json();
    if (!body?.name || typeof body.name !== 'string' || !body.name.trim()) {
      return NextResponse.json({ error: 'Workspace name is required' }, { status: 400 });
    }
    const created = createProfile({
      name: body.name,
      brand_name: body.brand_name,
      brand_short: body.brand_short,
      brand_domain: body.brand_domain,
      accent_color: body.accent_color,
      is_enabled: body.is_enabled === false || body.is_enabled === 0 ? 0 : 1,
      cloneFromProfileId: body.cloneFromProfileId,
    });
    runWithProfile(created.id, () => {
      logActivity('SUCCESS', 'PROFILE', `Đã tạo workspace mới: ${created.name} (${created.id})`);
    });
    return NextResponse.json({ profile: created }, { status: 201 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to create profile' }, { status: 500 });
  }
}
