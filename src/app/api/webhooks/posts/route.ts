import { NextRequest, NextResponse, connection } from 'next/server';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import db, {
  getSetting,
  isFbPostAutoImageEnabled,
  logActivity,
  resolveTargetLanguage,
} from '@/lib/db';
import { convertCommentLinks } from '@/lib/link-redirect';
import { resolveRequestProfileId, runWithProfile } from '@/lib/profile-context';
import { generateSocialPost, buildCanonicalSourceComment } from '@/services/ai-generator';
import { findExactNewsSources } from '@/services/crawler';
import { generateAndAttachImageForPost, getPostImagesDir } from '@/services/post-image-generator';
import { enqueuePlaywrightJob } from '@/services/playwright-queue';
import { NewsArticle, PostItem, TrendItem } from '@/types';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'Content-Type, Authorization, X-Webhook-Secret, X-API-Key, X-Webhook-Signature, X-Idempotency-Key, X-Profile-Id',
};

const MAX_REMOTE_IMAGES = 4;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyWebhookAuth(req: NextRequest, rawBody: string, secret: string): boolean {
  if (!secret) return false;

  // 1. Authorization: Bearer <secret>
  const authHeader = req.headers.get('authorization') || '';
  if (authHeader.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token && safeEqual(token, secret)) return true;
  }

  // 2. X-Webhook-Secret or X-API-Key
  const directSecret =
    req.headers.get('x-webhook-secret')?.trim() || req.headers.get('x-api-key')?.trim() || '';
  if (directSecret && safeEqual(directSecret, secret)) return true;

  // 3. X-Webhook-Signature: sha256=<hex>
  const sigHeader = req.headers.get('x-webhook-signature')?.trim() || '';
  if (sigHeader) {
    const providedHex = sigHeader.toLowerCase().startsWith('sha256=')
      ? sigHeader.slice(7).trim()
      : sigHeader;
    const expectedHex = crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
    if (providedHex && safeEqual(providedHex.toLowerCase(), expectedHex.toLowerCase())) {
      return true;
    }
  }

  return false;
}

function formatPostRow(row: any): PostItem {
  let sourceUrls: string[] = [];
  if (row?.source_urls) {
    try {
      const parsed = JSON.parse(row.source_urls);
      if (Array.isArray(parsed)) sourceUrls = parsed.filter((x) => typeof x === 'string');
    } catch {}
  }
  let imagePaths: string[] = [];
  if (row?.image_paths) {
    try {
      const parsed = JSON.parse(row.image_paths);
      if (Array.isArray(parsed)) imagePaths = parsed.filter((x) => typeof x === 'string');
    } catch {}
  }
  return {
    ...row,
    source_urls: sourceUrls,
    image_paths: imagePaths,
  };
}

async function saveUploadedFiles(postId: string, files: File[], maxCount: number): Promise<string[]> {
  const dir = getPostImagesDir();
  const saved: string[] = [];

  for (let i = 0; i < Math.min(files.length, maxCount); i++) {
    const file = files[i];
    if (!file || typeof file.arrayBuffer !== 'function') continue;
    const mime = (file.type || '').toLowerCase();
    const extFromName = path.extname(file.name || '').toLowerCase();
    const allowedExts = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
    if (!mime.startsWith('image/') && !allowedExts.has(extFromName)) continue;

    try {
      const buf = Buffer.from(await file.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) continue;

      const ext = mime.includes('png') || extFromName === '.png'
        ? '.png'
        : mime.includes('webp') || extFromName === '.webp'
          ? '.webp'
          : mime.includes('gif') || extFromName === '.gif'
            ? '.gif'
            : '.jpg';

      const filename = `webhook_${postId}_${Date.now()}_u${i}${ext}`;
      const absPath = path.join(/*turbopackIgnore: true*/ dir, filename);
      fs.writeFileSync(/*turbopackIgnore: true*/ absPath, buf);
      saved.push(`storage/post-images/${filename}`);
    } catch {
      // Skip invalid individual file
    }
  }

  return saved;
}

function saveBase64Images(postId: string, items: string[], maxCount: number): string[] {
  const dir = getPostImagesDir();
  const saved: string[] = [];

  for (let i = 0; i < Math.min(items.length, maxCount); i++) {
    const raw = String(items[i] || '').trim();
    if (!raw) continue;

    try {
      let mime = 'image/jpeg';
      let base64Data = raw;
      const dataUriMatch = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
      if (dataUriMatch) {
        mime = dataUriMatch[1].toLowerCase();
        base64Data = dataUriMatch[2];
      }

      const buf = Buffer.from(base64Data, 'base64');
      if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) continue;

      const ext = mime.includes('png')
        ? '.png'
        : mime.includes('webp')
          ? '.webp'
          : mime.includes('gif')
            ? '.gif'
            : '.jpg';

      const filename = `webhook_${postId}_${Date.now()}_b${i}${ext}`;
      const absPath = path.join(/*turbopackIgnore: true*/ dir, filename);
      fs.writeFileSync(/*turbopackIgnore: true*/ absPath, buf);
      saved.push(`storage/post-images/${filename}`);
    } catch {
      // Skip invalid base64 item
    }
  }

  return saved;
}

async function downloadRemoteImages(postId: string, urls: string[], maxCount = MAX_REMOTE_IMAGES): Promise<string[]> {
  const dir = getPostImagesDir();
  const saved: string[] = [];

  for (let i = 0; i < Math.min(urls.length, maxCount); i++) {
    const raw = String(urls[i] || '').trim();
    if (!/^https?:\/\//i.test(raw)) continue;

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15_000);
      const res = await fetch(raw, { signal: controller.signal });
      clearTimeout(timeout);
      if (!res.ok) continue;

      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.startsWith('image/')) continue;

      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_IMAGE_BYTES) continue;

      const ext = contentType.includes('png')
        ? '.png'
        : contentType.includes('webp')
          ? '.webp'
          : contentType.includes('gif')
            ? '.gif'
            : '.jpg';

      const filename = `webhook_${postId}_${Date.now()}_${i}${ext}`;
      const absPath = path.join(/*turbopackIgnore: true*/ dir, filename);
      fs.writeFileSync(/*turbopackIgnore: true*/ absPath, buf);
      saved.push(`storage/post-images/${filename}`);
    } catch {
      // Skip failed individual image download without failing the webhook
    }
  }

  return saved;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * Inbound Webhook Endpoint: POST /api/webhooks/posts
 * Cho phép hệ thống ngoài (n8n, Make, Zapier, Bot, script...) tạo bài viết mới
 * theo chế độ `direct` (nội dung sẵn) hoặc `ai` (tự viết từ chủ đề/link nguồn),
 * kèm tùy chọn `draft`, `schedule`, hoặc `publish` (xếp hàng đợi FIFO không block).
 */
export async function POST(req: NextRequest) {
  await connection();
  const profileId = resolveRequestProfileId(req);

  return runWithProfile(profileId, async () => {
  try {
    const webhookEnabled = getSetting('webhook_enabled', 'false') === 'true';
    if (!webhookEnabled) {
      return NextResponse.json(
        { success: false, error: 'Inbound webhook is disabled in Settings.' },
        { status: 403, headers: CORS_HEADERS }
      );
    }

    const configuredSecret = getSetting('webhook_secret', '').trim();
    if (!configuredSecret) {
      return NextResponse.json(
        { success: false, error: 'Webhook secret is not configured in Settings.' },
        { status: 503, headers: CORS_HEADERS }
      );
    }

    const contentType = (req.headers.get('content-type') || '').toLowerCase();
    const isMultipart = contentType.includes('multipart/form-data');

    let body: Record<string, any> = {};
    const uploadedFiles: File[] = [];

    if (isMultipart) {
      if (!verifyWebhookAuth(req, '', configuredSecret)) {
        logActivity('WARN', 'WEBHOOK_POST', 'Từ chối yêu cầu webhook multipart không hợp lệ (sai hoặc thiếu secret).');
        return NextResponse.json(
          { success: false, error: 'Unauthorized webhook request.' },
          { status: 401, headers: CORS_HEADERS }
        );
      }
      try {
        const formData = await req.formData();
        const payloadField = formData.get('payload');
        if (typeof payloadField === 'string' && payloadField.trim()) {
          body = JSON.parse(payloadField);
        }
        for (const [key, value] of formData.entries()) {
          if (key === 'payload') continue;
          if (value instanceof File) {
            if (value.size > 0) uploadedFiles.push(value);
          } else if (typeof value === 'string') {
            if (key === 'source_urls' || key === 'image_urls' || key === 'images_base64') {
              try {
                const parsed = JSON.parse(value);
                if (Array.isArray(parsed)) {
                  body[key] = parsed;
                  continue;
                }
              } catch {}
              body[key] = value.split(',').map((s) => s.trim()).filter(Boolean);
            } else if (key === 'auto_generate_image') {
              body[key] = value === 'true' || value === '1';
            } else {
              body[key] = value;
            }
          }
        }
      } catch {
        return NextResponse.json(
          { success: false, error: 'Invalid multipart/form-data payload.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }
    } else {
      const rawBody = await req.text();
      if (!verifyWebhookAuth(req, rawBody, configuredSecret)) {
        logActivity('WARN', 'WEBHOOK_POST', 'Từ chối yêu cầu webhook không hợp lệ (sai hoặc thiếu secret/signature).');
        return NextResponse.json(
          { success: false, error: 'Unauthorized webhook request.' },
          { status: 401, headers: CORS_HEADERS }
        );
      }
      try {
        body = rawBody ? JSON.parse(rawBody) : {};
      } catch {
        return NextResponse.json(
          { success: false, error: 'Invalid JSON body.' },
          { status: 400, headers: CORS_HEADERS }
        );
      }
    }

    // Collect image links & base64 inputs (supports both singular and plural keys)
    const remoteImageUrls: string[] = [];
    if (Array.isArray(body.image_urls)) {
      for (const u of body.image_urls) {
        if (typeof u === 'string' && /^https?:\/\//i.test(u.trim())) remoteImageUrls.push(u.trim());
      }
    }
    if (typeof body.image_url === 'string' && /^https?:\/\//i.test(body.image_url.trim())) {
      if (!remoteImageUrls.includes(body.image_url.trim())) {
        remoteImageUrls.unshift(body.image_url.trim());
      }
    }

    const base64Images: string[] = [];
    if (Array.isArray(body.images_base64)) {
      for (const b of body.images_base64) {
        if (typeof b === 'string' && b.trim()) base64Images.push(b.trim());
      }
    }
    if (typeof body.image_base64 === 'string' && body.image_base64.trim()) {
      base64Images.unshift(body.image_base64.trim());
    }

    const attachProvidedImages = async (postId: string): Promise<string[]> => {
      const attached: string[] = [];
      if (uploadedFiles.length > 0 && attached.length < MAX_REMOTE_IMAGES) {
        const saved = await saveUploadedFiles(postId, uploadedFiles, MAX_REMOTE_IMAGES - attached.length);
        attached.push(...saved);
      }
      if (base64Images.length > 0 && attached.length < MAX_REMOTE_IMAGES) {
        const saved = saveBase64Images(postId, base64Images, MAX_REMOTE_IMAGES - attached.length);
        attached.push(...saved);
      }
      if (remoteImageUrls.length > 0 && attached.length < MAX_REMOTE_IMAGES) {
        const saved = await downloadRemoteImages(postId, remoteImageUrls, MAX_REMOTE_IMAGES - attached.length);
        attached.push(...saved);
      }
      if (attached.length > 0) {
        db.prepare('UPDATE posts SET image_paths = ? WHERE id = ?').run(JSON.stringify(attached), postId);
      }
      return attached;
    };

    // 1. Idempotency check via external_id or X-Idempotency-Key
    const externalId = String(
      body.external_id || req.headers.get('x-idempotency-key') || ''
    )
      .trim()
      .slice(0, 128);

    if (externalId) {
      const existing = db
        .prepare('SELECT * FROM posts WHERE external_id = ? AND profile_id = ? LIMIT 1')
        .get(externalId, profileId);
      if (existing) {
        const existingPost = formatPostRow(existing);
        return NextResponse.json(
          { success: true, duplicate: true, post: existingPost },
          { status: 200, headers: CORS_HEADERS }
        );
      }
    }

    const geo = String(body.geo || body.country || 'VN').trim().toUpperCase() || 'VN';
    const language =
      typeof body.language === 'string' && body.language.trim()
        ? body.language.trim().toLowerCase()
        : resolveTargetLanguage(geo);

    const rawTitle = String(body.title || body.trend_title || '').trim();
    const rawContent = String(body.content || body.post_content || '').trim();
    const rawComment = String(body.comment || body.comment_content || '').trim();

    const sourceUrls: string[] = [];
    if (Array.isArray(body.source_urls)) {
      for (const u of body.source_urls) {
        if (typeof u === 'string' && /^https?:\/\//i.test(u.trim())) {
          sourceUrls.push(u.trim());
        }
      }
    }
    if (typeof body.source_url === 'string' && /^https?:\/\//i.test(body.source_url.trim())) {
      if (!sourceUrls.includes(body.source_url.trim())) {
        sourceUrls.unshift(body.source_url.trim());
      }
    }

    const explicitMode = String(body.mode || '').trim().toLowerCase();
    const mode: 'direct' | 'ai' =
      explicitMode === 'ai' || (!rawContent && (rawTitle || sourceUrls.length > 0))
        ? 'ai'
        : 'direct';

    if (mode === 'direct' && !rawContent) {
      return NextResponse.json(
        {
          success: false,
          error: 'Missing required field: provide `content` (direct mode) or `title`/`source_url` (ai mode).',
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    // Parse schedule & action
    let scheduledAt: string | null = null;
    if (typeof body.scheduled_at === 'string' && body.scheduled_at.trim()) {
      const parsedDate = new Date(body.scheduled_at.trim());
      if (!Number.isNaN(parsedDate.getTime())) {
        scheduledAt = parsedDate.toISOString();
      }
    }

    const defaultAction = getSetting('webhook_default_action', 'draft');
    const requestedAction = String(body.action || '').trim().toLowerCase();
    const effectiveAction: 'draft' | 'schedule' | 'publish' =
      requestedAction === 'publish'
        ? 'publish'
        : requestedAction === 'schedule' || (scheduledAt && requestedAction !== 'draft')
          ? 'schedule'
          : requestedAction === 'draft'
            ? 'draft'
            : defaultAction === 'publish'
              ? 'publish'
              : 'draft';

    const autoGenerateImage =
      typeof body.auto_generate_image === 'boolean'
        ? body.auto_generate_image
        : isFbPostAutoImageEnabled();

    let createdPost: PostItem;

    if (mode === 'ai') {
      const topicTitle = rawTitle || sourceUrls[0] || 'Financial News Update';
      let articles: NewsArticle[] = sourceUrls.map((url) => {
        let host = 'News';
        try {
          host = new URL(url).hostname.replace(/^www\./, '');
        } catch {}
        return { title: topicTitle, url, source: host, snippet: '' };
      });

      if (articles.length === 0) {
        try {
          articles = await findExactNewsSources(topicTitle, geo, 3);
        } catch {}
      }

      const syntheticTrend: TrendItem = {
        id: `webhook_trend_${crypto.randomUUID().slice(0, 8)}`,
        title: topicTitle,
        geo,
        approx_traffic: 'Webhook',
        pub_date: new Date().toISOString(),
        articles,
        category: String(body.category || 'finance'),
        status: 'discovered',
      };

      const aiPost = await generateSocialPost(syntheticTrend, body.tone, { force: true });

      // Attach external_id, custom comment override, schedule if requested
      const updates: string[] = [];
      const values: any[] = [];
      if (externalId) {
        updates.push('external_id = ?');
        values.push(externalId);
      }
      if (rawComment) {
        updates.push('comment_content = ?');
        values.push(convertCommentLinks(rawComment, false, { pid: aiPost.id, country: geo }));
      }
      if (effectiveAction === 'schedule' && scheduledAt) {
        updates.push('scheduled_at = ?');
        values.push(scheduledAt);
        updates.push("status = 'scheduled'");
      }
      if (updates.length > 0) {
        values.push(aiPost.id);
        db.prepare(`UPDATE posts SET ${updates.join(', ')} WHERE id = ?`).run(...values);
      }

      // If caller provided custom images (upload / base64 / image_url), attach them (overriding auto card)
      await attachProvidedImages(aiPost.id);

      const refreshed = db.prepare('SELECT * FROM posts WHERE id = ?').get(aiPost.id);
      createdPost = formatPostRow(refreshed || aiPost);
    } else {
      const id = `post_${crypto.randomUUID().slice(0, 8)}`;
      const firstLine = rawContent.split('\n')[0]?.replace(/#\S+/g, '').trim() || 'Webhook Post';
      const trendTitle =
        rawTitle || (firstLine.length > 80 ? firstLine.slice(0, 77).trimEnd() + '...' : firstLine);

      let finalComment = rawComment;
      if (!finalComment && sourceUrls.length > 0) {
        finalComment = buildCanonicalSourceComment([], sourceUrls, language);
      }
      if (finalComment) {
        finalComment = convertCommentLinks(finalComment, false, { pid: id, country: geo });
      }

      const initialStatus = effectiveAction === 'schedule' && scheduledAt ? 'scheduled' : 'draft';

      db.prepare(`
        INSERT INTO posts (
          id, profile_id, trend_id, trend_title, geo, language,
          post_content, comment_content, source_urls,
          status, scheduled_at, external_id, created_at
        )
        VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      `).run(
        id,
        profileId,
        trendTitle,
        geo,
        language,
        rawContent,
        finalComment || '',
        JSON.stringify(sourceUrls),
        initialStatus,
        initialStatus === 'scheduled' ? scheduledAt : null,
        externalId || null
      );

      // Attach images: uploaded files / base64 / remote image_url(s) take priority; else auto-generate News Card if enabled
      const attachedImages = await attachProvidedImages(id);
      if (attachedImages.length === 0 && autoGenerateImage) {
        try {
          await generateAndAttachImageForPost(id);
        } catch (imgErr: any) {
          logActivity(
            'WARN',
            'WEBHOOK_POST',
            `Không thể tạo ảnh tự động cho bài webhook [${id}]: ${imgErr?.message || imgErr}`
          );
        }
      }

      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
      createdPost = formatPostRow(row);
    }

    logActivity(
      'SUCCESS',
      'WEBHOOK_POST',
      `Đã nhận webhook tạo bài [${createdPost.id}] (mode=${mode}, action=${effectiveAction}, geo=${geo}): ${createdPost.trend_title}`
    );

    // If action=publish, enqueue into FIFO Playwright queue without blocking webhook HTTP response
    if (effectiveAction === 'publish') {
      const queued = enqueuePlaywrightJob({
        type: 'publish_post_fb',
        targetId: createdPost.id,
        targetLabel: createdPost.trend_title,
        payload: { post: createdPost },
      });

      return NextResponse.json(
        {
          success: true,
          mode,
          action: 'publish',
          queued: true,
          job_id: queued.job.id,
          position: queued.position,
          post: createdPost,
        },
        { status: 202, headers: CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        mode,
        action: effectiveAction,
        post: createdPost,
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (err: any) {
    logActivity('ERROR', 'WEBHOOK_POST', `Lỗi xử lý webhook tạo bài: ${err?.message || err}`);
    return NextResponse.json(
      { success: false, error: err?.message || 'Internal webhook error' },
      { status: 500, headers: CORS_HEADERS }
    );
  }
  });
}
