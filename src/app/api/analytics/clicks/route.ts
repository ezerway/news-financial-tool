import { NextRequest, NextResponse, connection } from 'next/server';
import db from '@/lib/db';

/**
 * Admin Click Analytics Summary API (protected by src/proxy.ts auth middleware).
 * Reports outbound /go/ bridge clicks grouped by platform, post ID, and destination domain.
 */
export async function GET(req: NextRequest) {
  await connection();

  try {
    const daysParam = parseInt(req.nextUrl.searchParams.get('days') || '30', 10);
    const days = Math.min(Math.max(Number.isFinite(daysParam) ? daysParam : 30, 1), 365);

    const totals = db
      .prepare(
        `
        SELECT
          COUNT(*) AS total_all,
          SUM(CASE WHEN created_at >= datetime('now', '-1 day') THEN 1 ELSE 0 END) AS last_24h,
          SUM(CASE WHEN created_at >= datetime('now', '-7 day') THEN 1 ELSE 0 END) AS last_7d,
          SUM(CASE WHEN created_at >= datetime('now', ? || ' days') THEN 1 ELSE 0 END) AS in_window
        FROM click_analytics
      `
      )
      .get(`-${days}`) as any;

    const byPlatform = db
      .prepare(
        `
        SELECT ref_platform AS platform, COUNT(*) AS clicks
        FROM click_analytics
        WHERE created_at >= datetime('now', ? || ' days')
        GROUP BY ref_platform
        ORDER BY clicks DESC
      `
      )
      .all(`-${days}`) as any[];

    const topPosts = db
      .prepare(
        `
        SELECT
          c.post_id,
          COALESCE(p.trend_title, r.caption, c.post_id) AS label,
          COUNT(*) AS clicks
        FROM click_analytics c
        LEFT JOIN posts p ON p.id = c.post_id
        LEFT JOIN reels r ON r.id = c.post_id
        WHERE c.post_id IS NOT NULL
          AND c.created_at >= datetime('now', ? || ' days')
        GROUP BY c.post_id
        ORDER BY clicks DESC
        LIMIT 15
      `
      )
      .all(`-${days}`) as any[];

    const topDomains = db
      .prepare(
        `
        SELECT target_host AS domain, COUNT(*) AS clicks
        FROM click_analytics
        WHERE target_host IS NOT NULL
          AND created_at >= datetime('now', ? || ' days')
        GROUP BY target_host
        ORDER BY clicks DESC
        LIMIT 15
      `
      )
      .all(`-${days}`) as any[];

    return NextResponse.json({
      success: true,
      window_days: days,
      totals: {
        all_time: totals?.total_all || 0,
        last_24h: totals?.last_24h || 0,
        last_7d: totals?.last_7d || 0,
        in_window: totals?.in_window || 0,
      },
      by_platform: byPlatform,
      top_posts: topPosts,
      top_domains: topDomains,
    });
  } catch (err) {
    console.error('[api/analytics/clicks] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to query click analytics' },
      { status: 500 }
    );
  }
}
