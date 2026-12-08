import { NextRequest, NextResponse, connection } from 'next/server';
import db from '@/lib/db';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-API-Key',
};

function slugify(input: string, id: string): string {
  const normalized = (input || 'news')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72);

  const shortId = (id || '').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase();
  return shortId ? `${normalized || 'news'}-${shortId}` : normalized || 'news';
}

function detectRelatedCommodity(title: string, content: string): 'gold' | 'oil' | 'gas' | 'electric' | null {
  const text = `${title} ${content}`.toLowerCase();
  if (/(giá vàng|vàng miếng|vàng sjc|vàng nhẫn|vàng 24k|vàng 9999|\bsjc\b|\bpnj\b|\bdoji\b|gold price|bullion)/i.test(text)) {
    return 'gold';
  }
  if (/(giá xăng|xăng dầu|ron 95|e5 ron 92|petrolimex|dầu diesel|dầu thô|brent|wti|fuel price|crude oil)/i.test(text)) {
    return 'oil';
  }
  if (/(giá gas|bình gas|gas 12kg|gas 45kg|khí đốt|\blpg\b)/i.test(text)) {
    return 'gas';
  }
  if (/(giá điện|tiền điện|biểu giá điện|\bevn\b|electricity tariff)/i.test(text)) {
    return 'electric';
  }
  return null;
}

function buildSummary(content: string): string {
  const cleaned = (content || '')
    .replace(/#\S+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= 200) return cleaned;
  return cleaned.slice(0, 197).trimEnd() + '...';
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Public Read-Only Editorial Feed API for financial-news website integration.
 * Returns sanitized published posts (or all when ?status=all) with trend metadata,
 * verified source articles, and published social channel URLs.
 */
export async function GET(req: NextRequest) {
  await connection();

  try {
    const requiredKey = process.env.PUBLIC_FEED_API_KEY;
    if (requiredKey) {
      const providedKey =
        req.headers.get('x-api-key') || req.nextUrl.searchParams.get('key') || '';
      if (providedKey !== requiredKey) {
        return NextResponse.json(
          { success: false, error: 'Unauthorized API key' },
          { status: 401, headers: CORS_HEADERS }
        );
      }
    }

    const searchParams = req.nextUrl.searchParams;
    const limitParam = parseInt(searchParams.get('limit') || '50', 10);
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? limitParam : 50, 1), 200);
    const statusFilter = searchParams.get('status') || 'published';
    const geoFilter = (searchParams.get('country') || searchParams.get('geo') || '').trim().toUpperCase();
    const langFilter = searchParams.get('lang')?.toLowerCase() || '';
    const sinceFilter = searchParams.get('since') || '';

    const conditions: string[] = [];
    const params: any[] = [];

    if (statusFilter !== 'all') {
      conditions.push('p.status = ?');
      params.push(statusFilter);
    }
    if (geoFilter) {
      conditions.push('UPPER(p.geo) = ?');
      params.push(geoFilter);
    }
    if (langFilter) {
      conditions.push('LOWER(p.language) = ?');
      params.push(langFilter);
    }
    if (sinceFilter) {
      conditions.push('COALESCE(p.published_at, p.created_at) >= ?');
      params.push(sinceFilter);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `
        SELECT
          p.id,
          p.trend_id,
          p.trend_title,
          p.geo,
          p.language,
          p.post_content,
          p.source_urls,
          p.status,
          p.fb_post_url,
          p.published_at,
          p.created_at,
          t.category AS trend_category,
          t.approx_traffic AS approx_traffic,
          t.articles_json AS trend_articles_json
        FROM posts p
        LEFT JOIN trends t ON t.id = p.trend_id
        ${whereClause}
        ORDER BY COALESCE(p.published_at, p.created_at) DESC
        LIMIT ?
      `
      )
      .all(...params, limit) as any[];

    // Map published reels by trend_id to enrich social links
    const trendIds = [...new Set(rows.map((r) => r.trend_id).filter(Boolean))];
    const reelsByTrend = new Map<string, any>();
    if (trendIds.length > 0) {
      const placeholders = trendIds.map(() => '?').join(',');
      const reelRows = db
        .prepare(
          `
          SELECT trend_id, fb_post_url, tiktok_post_url, youtube_post_url, zalo_post_url
          FROM reels
          WHERE trend_id IN (${placeholders})
          ORDER BY COALESCE(published_at, created_at) DESC
        `
        )
        .all(...trendIds) as any[];

      for (const reel of reelRows) {
        if (!reelsByTrend.has(reel.trend_id)) {
          reelsByTrend.set(reel.trend_id, reel);
        }
      }
    }

    const articles = rows.map((row) => {
      const trendArticles = safeParseJson<any[]>(row.trend_articles_json, []);
      const sourceUrls = safeParseJson<string[]>(row.source_urls, []);

      const sources: { title: string; url: string; source?: string }[] = [];
      const seenUrls = new Set<string>();

      for (const art of trendArticles) {
        if (art?.url && /^https?:\/\//i.test(art.url) && !seenUrls.has(art.url)) {
          seenUrls.add(art.url);
          sources.push({
            title: String(art.title || art.source || art.url),
            url: String(art.url),
            source: art.source ? String(art.source) : undefined,
          });
        }
      }

      for (const u of sourceUrls) {
        if (typeof u === 'string' && /^https?:\/\//i.test(u) && !seenUrls.has(u)) {
          seenUrls.add(u);
          sources.push({ title: u, url: u });
        }
      }

      const reel = row.trend_id ? reelsByTrend.get(row.trend_id) : null;
      const socialLinks: Record<string, string> = {};
      if (row.fb_post_url) socialLinks.facebook = row.fb_post_url;
      if (reel?.fb_post_url) socialLinks.fb_reel = reel.fb_post_url;
      if (reel?.tiktok_post_url) socialLinks.tiktok = reel.tiktok_post_url;
      if (reel?.youtube_post_url) socialLinks.youtube = reel.youtube_post_url;
      if (reel?.zalo_post_url) socialLinks.zalo = reel.zalo_post_url;

      const publishedAt = row.published_at || row.created_at || new Date().toISOString();

      return {
        id: row.id,
        slug: slugify(row.trend_title, row.id),
        title: row.trend_title,
        summary: buildSummary(row.post_content),
        content: row.post_content,
        geo: (row.geo || 'VN').toUpperCase(),
        language: (row.language || 'vi').toLowerCase() === 'en' ? 'en' : 'vi',
        category: row.trend_category || 'finance',
        approx_traffic: row.approx_traffic || null,
        related_commodity: detectRelatedCommodity(row.trend_title, row.post_content),
        sources,
        social_links: socialLinks,
        published_at: publishedAt,
      };
    });

    // Latest active trending keywords (public summary, filtered by country/geo if requested)
    const trendingRows = geoFilter
      ? (db
          .prepare(
            `
            SELECT id, title, geo, approx_traffic, category, created_at
            FROM trends
            WHERE UPPER(geo) = ?
            ORDER BY created_at DESC
            LIMIT 12
          `
          )
          .all(geoFilter) as any[])
      : (db
          .prepare(
            `
            SELECT id, title, geo, approx_traffic, category, created_at
            FROM trends
            ORDER BY created_at DESC
            LIMIT 12
          `
          )
          .all() as any[]);

    // Published 9:16 short videos (Reels / TikTok / Shorts / Zalo) for /videos/ hub
    const videoGeoClause = geoFilter ? 'AND UPPER(r.geo) = ?' : '';
    const videoParams = geoFilter ? [geoFilter] : [];
    const videoRows = db
      .prepare(
        `
        SELECT
          r.id,
          r.trend_id,
          r.geo,
          r.language,
          r.caption,
          r.fb_post_url,
          r.tiktok_post_url,
          r.youtube_post_url,
          r.zalo_post_url,
          r.published_at,
          r.created_at,
          t.title AS trend_title,
          t.category AS trend_category
        FROM reels r
        LEFT JOIN trends t ON t.id = r.trend_id
        WHERE (
          (r.fb_post_url IS NOT NULL AND r.fb_post_url != '') OR
          (r.tiktok_post_url IS NOT NULL AND r.tiktok_post_url != '') OR
          (r.youtube_post_url IS NOT NULL AND r.youtube_post_url != '') OR
          (r.zalo_post_url IS NOT NULL AND r.zalo_post_url != '')
        )
        ${videoGeoClause}
        ORDER BY COALESCE(r.published_at, r.created_at) DESC
        LIMIT 30
      `
      )
      .all(...videoParams) as any[];

    const videos = videoRows.map((v) => {
      const socialLinks: Record<string, string> = {};
      if (v.fb_post_url) socialLinks.fb_reel = v.fb_post_url;
      if (v.tiktok_post_url) socialLinks.tiktok = v.tiktok_post_url;
      if (v.youtube_post_url) socialLinks.youtube = v.youtube_post_url;
      if (v.zalo_post_url) socialLinks.zalo = v.zalo_post_url;

      const title = v.trend_title || (v.caption || '').split('\n')[0]?.slice(0, 100) || 'Financial News Short';
      return {
        id: v.id,
        title,
        caption: buildSummary(v.caption || title),
        geo: (v.geo || 'VN').toUpperCase(),
        language: (v.language || 'vi').toLowerCase() === 'en' ? 'en' : 'vi',
        category: v.trend_category || 'finance',
        social_links: socialLinks,
        published_at: v.published_at || v.created_at || new Date().toISOString(),
      };
    });

    return NextResponse.json(
      {
        success: true,
        generated_at: new Date().toISOString(),
        country: geoFilter || null,
        count: articles.length,
        articles,
        videos,
        trends: trendingRows.map((t) => ({
          id: t.id,
          title: t.title,
          geo: (t.geo || 'VN').toUpperCase(),
          approx_traffic: t.approx_traffic || null,
          category: t.category || 'finance',
          created_at: t.created_at,
        })),
      },
      {
        status: 200,
        headers: {
          ...CORS_HEADERS,
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (err: any) {
    console.error('[api/public/feed] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to load public feed' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
