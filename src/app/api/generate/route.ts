import { NextRequest, NextResponse, connection } from 'next/server';
import db from '@/lib/db';
import { generateSocialPost } from '@/services/ai-generator';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import { TrendItem } from '@/types';

export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);
  try {
    const { trendId, customTone, force } = await req.json();

    if (!trendId) {
      return NextResponse.json({ success: false, error: 'trendId is required' }, { status: 400 });
    }

    return await runWithProfile(profileId, async () => {
      const row = db.prepare('SELECT * FROM trends WHERE id = ?').get(trendId) as any;
      if (!row) {
        return NextResponse.json({ success: false, error: 'Trend not found' }, { status: 404 });
      }

      const trend: TrendItem = {
        ...row,
        articles: row.articles_json ? JSON.parse(row.articles_json) : [],
      };

      const post = await generateSocialPost(trend, customTone, { force: !!force });
      return NextResponse.json({ success: true, post });
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
