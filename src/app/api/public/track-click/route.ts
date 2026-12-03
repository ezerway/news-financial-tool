import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

const ALLOWED_PLATFORMS = new Set([
  'fb',
  'facebook',
  'fb_reel',
  'tiktok',
  'yt',
  'youtube',
  'zalo',
  'web',
  'direct',
]);

function normalizePlatform(raw: string | null | undefined): string {
  const val = String(raw || '').trim().toLowerCase();
  if (!val) return 'direct';
  if (val === 'fb') return 'facebook';
  if (val === 'yt') return 'youtube';
  return ALLOWED_PLATFORMS.has(val) ? val : 'other';
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Public Click Tracking Endpoint for financial-news /go/ bridge page.
 * Accepts navigator.sendBeacon (text/plain or application/json) and records outbound clicks.
 */
export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    if (!rawBody || rawBody.length > 4096) {
      return NextResponse.json(
        { success: false, error: 'Invalid payload' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    let payload: Record<string, any>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json(
        { success: false, error: 'Malformed JSON' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const rawUrl = String(payload.target_url || payload.to || '').trim();
    if (!rawUrl) {
      return NextResponse.json(
        { success: false, error: 'Missing target_url' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        return NextResponse.json(
          { success: false, error: 'Unsupported protocol' },
          { status: 400, headers: CORS_HEADERS }
        );
      }
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid URL' },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const refPlatform = normalizePlatform(payload.ref || payload.platform);
    const postId = payload.pid ? String(payload.pid).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) : null;
    const locale = String(payload.locale || 'vi').toLowerCase() === 'en' ? 'en' : 'vi';
    const userAgent = (req.headers.get('user-agent') || '').slice(0, 256);

    db.prepare(
      `
      INSERT INTO click_analytics (target_url, target_host, ref_platform, post_id, locale, user_agent)
      VALUES (?, ?, ?, ?, ?, ?)
    `
    ).run(parsedUrl.href.slice(0, 1024), parsedUrl.hostname, refPlatform, postId, locale, userAgent);

    return NextResponse.json({ success: true }, { status: 200, headers: CORS_HEADERS });
  } catch (err) {
    console.error('[api/public/track-click] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to record click' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
