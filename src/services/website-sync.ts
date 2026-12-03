/**
 * Triggers GitHub repository_dispatch on ezerway/financial-news
 * whenever a new post or reel is published, so the static website rebuilds
 * and publishes the new SEO article within ~60 seconds.
 */

import dotenv from 'dotenv';
import { logActivity } from '@/lib/db';

const DEFAULT_REPO = 'ezerway/financial-news';
const DEBOUNCE_MS = 2 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

let lastDispatchedAt = 0;
let envLoaded = false;

function ensureEnvLoaded() {
  if (envLoaded) return;
  envLoaded = true;
  if (!process.env.GITHUB_DISPATCH_TOKEN) {
    try {
      dotenv.config({ path: ['.env.local', '.env'], quiet: true });
    } catch {
      // Ignore dotenv load errors in restricted environments
    }
  }
}

export async function triggerFinancialNewsRebuild(reason = 'post_published'): Promise<boolean> {
  ensureEnvLoaded();

  const repo = process.env.FINANCIAL_NEWS_GITHUB_REPO?.trim() || DEFAULT_REPO;
  const token = process.env.GITHUB_DISPATCH_TOKEN?.trim();

  if (!token) {
    logActivity(
      'WARN',
      'WEBSITE_SYNC',
      `[Website Sync] Bỏ qua trigger rebuild ${repo} (reason: ${reason}): Chưa cấu hình GITHUB_DISPATCH_TOKEN.`,
      { repo, reason }
    );
    return false;
  }

  const now = Date.now();
  const elapsedMs = now - lastDispatchedAt;
  if (lastDispatchedAt > 0 && elapsedMs < DEBOUNCE_MS) {
    const remainingSec = Math.ceil((DEBOUNCE_MS - elapsedMs) / 1000);
    logActivity(
      'INFO',
      'WEBSITE_SYNC',
      `[Website Sync] Bỏ qua trigger rebuild ${repo} (reason: ${reason}) do đang trong thời gian chờ debounce (còn ${remainingSec}s).`,
      { repo, reason, elapsedMs, debounceMs: DEBOUNCE_MS, remainingSec }
    );
    return false;
  }

  const prevDispatchedAt = lastDispatchedAt;
  lastDispatchedAt = now;

  const timestamp = new Date().toISOString();
  const startedAt = Date.now();

  logActivity(
    'INFO',
    'WEBSITE_SYNC',
    `[Website Sync] Đang gửi yêu cầu GitHub repository_dispatch (news-updated) tới ${repo} (reason: ${reason})...`,
    { repo, eventType: 'news-updated', reason, timestamp }
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const controller = new AbortController();
    timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    const res = await fetch(`https://api.github.com/repos/${repo}/dispatches`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        event_type: 'news-updated',
        client_payload: { reason, timestamp },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    const durationMs = Date.now() - startedAt;

    if (res.ok || res.status === 204) {
      logActivity(
        'SUCCESS',
        'WEBSITE_SYNC',
        `[Website Sync] Đã kích hoạt rebuild website thành công trên ${repo} (HTTP ${res.status}, reason: ${reason}, ${durationMs}ms).`,
        { repo, reason, status: res.status, durationMs, timestamp }
      );
      return true;
    }

    lastDispatchedAt = prevDispatchedAt;
    const errorBody = await res.text().catch(() => '');
    const shortBody = errorBody.trim().slice(0, 300);

    logActivity(
      'ERROR',
      'WEBSITE_SYNC',
      `[Website Sync] Kích hoạt rebuild ${repo} thất bại (HTTP ${res.status} ${res.statusText}, reason: ${reason})${shortBody ? `: ${shortBody}` : ''}`,
      {
        repo,
        reason,
        status: res.status,
        statusText: res.statusText,
        response: errorBody.slice(0, 500),
        durationMs,
      }
    );
    return false;
  } catch (err: any) {
    if (timer) clearTimeout(timer);
    lastDispatchedAt = prevDispatchedAt;

    const durationMs = Date.now() - startedAt;
    const isTimeout = err?.name === 'AbortError';
    const errMsg = isTimeout
      ? `Quá thời gian chờ (${REQUEST_TIMEOUT_MS}ms) khi kết nối GitHub API`
      : err?.message || String(err);

    logActivity(
      'ERROR',
      'WEBSITE_SYNC',
      `[Website Sync] Lỗi khi gọi GitHub dispatch cho ${repo} (reason: ${reason}): ${errMsg}`,
      {
        repo,
        reason,
        isTimeout,
        durationMs,
        error: err?.message || String(err),
      }
    );
    return false;
  }
}
