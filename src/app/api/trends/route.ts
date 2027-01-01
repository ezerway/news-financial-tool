import { NextRequest, NextResponse, connection } from 'next/server';
import { crawlGoogleTrends, getStoredTrends } from '@/services/crawler';
import db, { getSetting } from '@/lib/db';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';

export async function GET(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    return runWithProfile(profileId, () => {
      const { searchParams } = new URL(req.url);
      const geo = searchParams.get('geo') || 'all';
      const category = searchParams.get('category') || 'all';
      const status = searchParams.get('status') || 'all';
      const limit = parseInt(searchParams.get('limit') || '100', 10);

      const trends = getStoredTrends({ geo, category, status, limit });
      return NextResponse.json({ success: true, trends });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const body = await req.json().catch(() => ({}));
    return await runWithProfile(profileId, async () => {
      const geo = body.geo || getSetting('target_geo', 'VN');
      const trends = await crawlGoogleTrends(geo);
      return NextResponse.json({ success: true, count: trends.length, trends });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    return runWithProfile(profileId, () => {
      const { searchParams } = new URL(req.url);
      const id = searchParams.get('id');
      const status = searchParams.get('status');
      const all = searchParams.get('all') === 'true';

      if (id) {
        db.prepare('DELETE FROM trends WHERE id = ? AND profile_id = ?').run(id, profileId);
        return NextResponse.json({ success: true, message: 'Đã xóa xu hướng thành công' });
      }

      if (all) {
        db.prepare('DELETE FROM trends WHERE profile_id = ?').run(profileId);
        return NextResponse.json({ success: true, message: 'Đã xóa tất cả xu hướng' });
      }

      if (status) {
        const res = db.prepare('DELETE FROM trends WHERE status = ? AND profile_id = ?').run(status, profileId);
        return NextResponse.json({ success: true, message: `Đã xóa ${res.changes} xu hướng có trạng thái ${status}` });
      }

      return NextResponse.json({ success: false, error: 'Vui lòng cung cấp id hoặc status hoặc all=true' }, { status: 400 });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
