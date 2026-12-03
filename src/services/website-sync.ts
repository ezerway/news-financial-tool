/**
 * Triggers GitHub repository_dispatch on ezerway/financial-news
 * whenever a new post or reel is published, so the static website rebuilds
 * and publishes the new SEO article within ~60 seconds.
 */

const REPO = process.env.FINANCIAL_NEWS_GITHUB_REPO || 'ezerway/financial-news';
const DEBOUNCE_MS = 2 * 60 * 1000;
let lastDispatchedAt = 0;

export async function triggerFinancialNewsRebuild(reason = 'post_published'): Promise<boolean> {
  const token = process.env.GITHUB_DISPATCH_TOKEN?.trim();
  if (!token) return false;

  const now = Date.now();
  if (now - lastDispatchedAt < DEBOUNCE_MS) {
    return false;
  }
  lastDispatchedAt = now;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(`https://api.github.com/repos/${REPO}/dispatches`, {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        event_type: 'news-updated',
        client_payload: { reason, timestamp: new Date().toISOString() },
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res.ok || res.status === 204;
  } catch (err: any) {
    console.warn(`[website-sync] Failed to trigger rebuild: ${err?.message || err}`);
    return false;
  }
}
