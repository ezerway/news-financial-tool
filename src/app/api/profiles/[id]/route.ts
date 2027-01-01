import { NextRequest, NextResponse, connection } from 'next/server';
import { deleteProfile, getProfileById, logActivity, updateProfile } from '@/lib/db';
import { runWithProfile } from '@/lib/profile-context';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  const { id } = await context.params;
  const profile = getProfileById(id);
  if (!profile) {
    return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
  }
  return NextResponse.json({ profile });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  try {
    const { id } = await context.params;
    const body = await req.json();
    const updated = updateProfile(id, {
      name: body.name,
      brand_name: body.brand_name,
      brand_short: body.brand_short,
      brand_domain: body.brand_domain,
      accent_color: body.accent_color,
      is_enabled: body.is_enabled,
      sort_order: body.sort_order,
    });
    if (!updated) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }
    runWithProfile(updated.id, () => {
      logActivity('INFO', 'PROFILE', `Đã cập nhật workspace: ${updated.name}`);
    });
    return NextResponse.json({ profile: updated });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to update profile' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  try {
    const { id } = await context.params;
    const result = deleteProfile(id);
    if (!result.deleted) {
      return NextResponse.json({ error: result.error || 'Cannot delete profile' }, { status: 400 });
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Failed to delete profile' }, { status: 500 });
  }
}
