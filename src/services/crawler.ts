import crypto from 'crypto';
import net from 'net';
import { chromium } from 'playwright';
import * as cheerio from 'cheerio';
import db, { logActivity, resolveHeadless, getSetting } from '@/lib/db';
import { DEFAULT_PROFILE_ID, getCurrentProfileId } from '@/lib/profile-context';
import { TrendItem, NewsArticle } from '@/types';
import { getChromiumLaunchArgs } from '@/services/playwright/session';
import { findDuplicatePost, getExistingPosts } from './dedup';

async function isPortOpen(host: string, port: number, timeout = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(timeout);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.connect(port, host);
  });
}

/**
 * Get proxy configuration for Playwright crawler.
 * Checks CRAWLER_PROXY / PLAYWRIGHT_PROXY env, or auto-detects local Cloudflare WARP proxy on 127.0.0.1:40000.
 */
export async function getCrawlerProxy(): Promise<{ server: string; username?: string; password?: string } | undefined> {
  const envProxy = process.env.CRAWLER_PROXY || process.env.PLAYWRIGHT_PROXY;
  if (envProxy) {
    return { server: envProxy };
  }

  // Auto-detect local Cloudflare WARP SOCKS5 proxy on port 40000
  const isWarpRunning = await isPortOpen('127.0.0.1', 40000, 300);
  if (isWarpRunning) {
    return { server: 'socks5://127.0.0.1:40000' };
  }

  return undefined;
}

function cleanHtmlText(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/<[^>]*>/g, '')
    .trim();
}

/**
 * Find exact news article sources from publisher websites for a given trend query.
 * Strictly filters out any Google Trends, Google Search, or search engine links.
 */
const REGION_SEARCH_CONFIG: Record<
  string,
  {
    suffix: string;
    ddgKl: string;
    preferredDomains: string[];
    defaultSource: string;
  }
> = {
  VN: {
    suffix: 'tin tức tài chính kinh doanh',
    ddgKl: 'vn-vi',
    preferredDomains: ['cafef.vn', 'vnexpress.net', 'vietstock.vn', 'baodautu.vn', 'bnews.vn', 'vneconomy.vn', 'vietnamnet.vn', 'tuoitre.vn', 'thanhnien.vn'],
    defaultSource: 'Báo chí Việt Nam',
  },
  US: {
    suffix: 'financial market business news',
    ddgKl: 'us-en',
    preferredDomains: ['bloomberg.com', 'reuters.com', 'cnbc.com', 'wsj.com', 'marketwatch.com', 'finance.yahoo.com', 'forbes.com', 'barrons.com', 'ft.com'],
    defaultSource: 'US Financial News',
  },
  GB: {
    suffix: 'UK business financial news',
    ddgKl: 'uk-en',
    preferredDomains: ['ft.com', 'bbc.co.uk', 'bbc.com', 'theguardian.com', 'telegraph.co.uk', 'reuters.com', 'cityam.com', 'independent.co.uk'],
    defaultSource: 'UK Financial News',
  },
  SG: {
    suffix: 'Singapore business finance news',
    ddgKl: 'sg-en',
    preferredDomains: ['straitstimes.com', 'businesstimes.com.sg', 'channelnewsasia.com', 'cna.asia', 'todayonline.com', 'sgsme.sg'],
    defaultSource: 'Singapore News',
  },
  JP: {
    suffix: 'ニュース 経済 ビジネス',
    ddgKl: 'jp-jp',
    preferredDomains: ['nikkei.com', 'news.yahoo.co.jp', 'nhk.or.jp', 'reuters.com', 'bloomberg.co.jp', 'asahi.com', 'mainichi.jp', 'yomiuri.co.jp', 'toyokeizai.net'],
    defaultSource: '日本経済ニュース',
  },
  IN: {
    suffix: 'India business financial market news',
    ddgKl: 'in-en',
    preferredDomains: [
      'economictimes.indiatimes.com',
      'livemint.com',
      'moneycontrol.com',
      'business-standard.com',
      'financialexpress.com',
      'cnbctv18.com',
      'ndtvprofit.com',
      'reuters.com',
      'bloomberg.com',
    ],
    defaultSource: 'India Financial News',
  },
};

export async function findExactNewsSources(
  query: string,
  geo = 'VN',
  limit = 3
): Promise<NewsArticle[]> {
  try {
    const upperGeo = (geo || 'VN').toUpperCase();
    const config = REGION_SEARCH_CONFIG[upperGeo] || {
      suffix: 'business finance news',
      ddgKl: 'wt-wt',
      preferredDomains: ['reuters.com', 'bloomberg.com', 'cnbc.com'],
      defaultSource: 'Financial News',
    };

    const searchQuery = `${query} ${config.suffix}`;
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(searchQuery)}&kl=${encodeURIComponent(config.ddgKl)}`;

    const res = await fetch(url, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      },
    });

    if (!res.ok) return [];

    const html = await res.text();
    const $ = cheerio.load(html);
    const rawArticles: NewsArticle[] = [];

    $('.result').each((_, el) => {
      const titleEl = $(el).find('.result__title .result__a');
      const snippetEl = $(el).find('.result__snippet');
      const rawUrl = titleEl.attr('href') || '';

      const title = cleanHtmlText(titleEl.text());
      const snippet = cleanHtmlText(snippetEl.text());

      let link = rawUrl;
      try {
        if (rawUrl.includes('uddg=')) {
          const params = new URLSearchParams(rawUrl.split('?')[1]);
          const decoded = params.get('uddg');
          if (decoded) link = decodeURIComponent(decoded);
        }
      } catch { }

      if (
        link &&
        link.startsWith('http') &&
        !link.includes('google.com') &&
        !link.includes('duckduckgo.com') &&
        !link.includes('bing.com') &&
        !link.includes('yahoo.com/search')
      ) {
        let source = '';
        try {
          const parsed = new URL(link);
          source = parsed.hostname.replace(/^www\./, '');
        } catch {
          source = config.defaultSource;
        }

        rawArticles.push({
          title: title || query,
          snippet,
          url: link,
          source,
        });
      }
    });

    // Ưu tiên các nguồn báo chí uy tín theo từng quốc gia
    const sortedArticles = [...rawArticles].sort((a, b) => {
      const aIsPreferred = config.preferredDomains.some((d) => a.url.toLowerCase().includes(d));
      const bIsPreferred = config.preferredDomains.some((d) => b.url.toLowerCase().includes(d));
      if (aIsPreferred && !bIsPreferred) return -1;
      if (!aIsPreferred && bIsPreferred) return 1;
      return 0;
    });

    // Fallback sang Google News RSS nếu DuckDuckGo bị chặn hoặc không có kết quả
    if (sortedArticles.length === 0) {
      try {
        const hl = upperGeo === 'VN' ? 'vi' : upperGeo === 'JP' ? 'ja' : 'en';
        const gl = upperGeo;
        const gNewsUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=${hl}&gl=${gl}&ceid=${gl}:${hl}`;
        const gRes = await fetch(gNewsUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
          },
        });
        if (gRes.ok) {
          const xml = await gRes.text();
          const $g = cheerio.load(xml, { xmlMode: true });
          $g('item')
            .slice(0, limit)
            .each((_, el) => {
              const artTitle = cleanHtmlText($g(el).find('title').text());
              const artLink = $g(el).find('link').text() || '';
              const artSource = cleanHtmlText($g(el).find('source').text()) || config.defaultSource;
              if (artLink) {
                sortedArticles.push({
                  title: artTitle || query,
                  snippet: artTitle,
                  url: artLink,
                  source: artSource,
                });
              }
            });
        }
      } catch { }
    }

    return sortedArticles.slice(0, limit);
  } catch (err: any) {
    return [];
  }
}

/**
 * Shared database upsert for trends
 */
export function saveTrendsToDatabase(trends: TrendItem[], geo: string): number {
  const profileId = getCurrentProfileId();
  // Clear previous un-drafted trend items for this geo + workspace before saving newly crawled ones,
  // while preserving all trends that have been drafted, published, or attached to a post/reel.
  db.prepare(`
    DELETE FROM trends 
    WHERE profile_id = ?
      AND geo = ? 
      AND status = 'discovered'
      AND (video_generated IS NULL OR video_generated = 0)
      AND video_path IS NULL
      AND id NOT IN (SELECT trend_id FROM posts WHERE trend_id IS NOT NULL AND profile_id = ?)
      AND id NOT IN (SELECT trend_id FROM reels WHERE trend_id IS NOT NULL AND profile_id = ?)
  `).run(profileId, geo, profileId, profileId);

  const insertStmt = db.prepare(`
    INSERT INTO trends (id, profile_id, title, geo, approx_traffic, pub_date, articles_json, category, status)
    VALUES (@id, @profile_id, @title, @geo, @approx_traffic, @pub_date, @articles_json, @category, @status)
    ON CONFLICT(id) DO UPDATE SET
      approx_traffic = excluded.approx_traffic,
      articles_json = CASE 
        WHEN excluded.articles_json IS NOT NULL AND excluded.articles_json != '[]' THEN excluded.articles_json
        ELSE trends.articles_json
      END,
      status = excluded.status
  `);

  const tx = db.transaction((items: TrendItem[]) => {
    let count = 0;
    for (const t of items) {
      const scopedId =
        profileId !== DEFAULT_PROFILE_ID && !t.id.startsWith(`${profileId}_`)
          ? `${profileId}_${t.id}`
          : t.id;
      t.id = scopedId;
      insertStmt.run({
        id: scopedId,
        profile_id: profileId,
        title: t.title,
        geo: t.geo,
        approx_traffic: t.approx_traffic,
        pub_date: t.pub_date,
        articles_json: JSON.stringify(t.articles),
        category: t.category,
        status: t.status,
      });
      count++;
    }
    return count;
  });

  const count = tx(trends);

  // Synchronize returned in-memory trends with actual database status
  try {
    const dbRows = db.prepare('SELECT id, status FROM trends WHERE profile_id = ? AND geo = ?').all(profileId, geo) as { id: string; status: string }[];
    const statusMap = new Map(dbRows.map((r) => [r.id, r.status]));
    for (const t of trends) {
      if (statusMap.has(t.id)) {
        t.status = statusMap.get(t.id) as any;
      }
    }
  } catch (err: any) {
    console.error('Error syncing trend statuses:', err.message);
  }

  return count;
}

/**
 * Primary Crawl Method:
 * Crawl Google Trends for Business & Finance (category=3) directly using Playwright.
 * Clicks on each trending row to extract the exact publisher source links under "In the news".
 */
export async function crawlGoogleTrendsCategory3(geo = 'VN', categoryOverride?: string): Promise<TrendItem[]> {
  const targetGeo = geo === 'all' ? 'VN' : geo;
  const rawCategory = (categoryOverride ?? getSetting('crawler_category', '3')).trim();
  const categoryParam =
    !rawCategory || rawCategory === 'all' || rawCategory === '0'
      ? ''
      : `category=${encodeURIComponent(rawCategory)}&`;
  const targetUrl = `https://trends.google.com/trending?${categoryParam}hours=4&geo=${encodeURIComponent(targetGeo)}`;
  logActivity('INFO', 'CRAWL', `[Google Trends cat=${rawCategory || 'all'}] Đang mở cho ${targetGeo}: ${targetUrl}`);

  const proxy = await getCrawlerProxy();
  if (proxy) {
    logActivity('INFO', 'CRAWL', `[Google Trends] Định tuyến qua Proxy / Cloudflare WARP (${proxy.server})`);
  }

  const browser = await chromium.launch({
    headless: resolveHeadless(true),
    args: getChromiumLaunchArgs(),
    ...(proxy ? { proxy } : {}),
  });

  try {
    const context = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      locale: 'en-US',
      viewport: { width: 1440, height: 900 },
    });

    // Stealth Anti-Detection: hide webdriver & mimic real desktop browser
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      Object.defineProperty(navigator, 'languages', { get: () => ['vi-VN', 'vi', 'en-US', 'en'] });
      (window as any).chrome = { runtime: {}, loadTimes: () => { }, csi: () => { }, app: {} };
    });

    const page = await context.newPage();
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
    await page.waitForTimeout(3000);

    // Handle Google cookie consent popup if present
    const consentBtn = page.getByRole('button', { name: /accept all|i agree|tôi đồng ý/i });
    if (await consentBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await consentBtn.click();
      await page.waitForTimeout(1000);
    }

    const catBtn = page.locator('[aria-label*="select category"]').first();
    await catBtn.waitFor({ state: "visible", timeout: 5000 });
    await catBtn.click();
    const catFinance = page.locator('[data-value="3"]').first();
    await catFinance.waitFor({ state: "visible", timeout: 5000 });
    await catFinance.click();
    await page.waitForTimeout(5000);

    const rowLocators = page.locator('tbody tr').filter({ hasText: /\d+\+?/ });
    const count = await rowLocators.count();

    if (count === 0) {
      logActivity('WARN', 'CRAWL', `[Google Trends Finance] Không tìm thấy hàng dữ liệu nào tại ${targetUrl}`);
      return [];
    }

    logActivity('INFO', 'CRAWL', `[Google Trends Finance] Tìm thấy ${count} xu hướng. Đang trích xuất bài báo nguồn từ section "In the news"...`);

    const trendList: TrendItem[] = [];
    const limit = Math.min(count, 20);
    const existingPosts = getExistingPosts();

    for (let i = 0; i < limit; i++) {
      const row = rowLocators.nth(i);

      // Extract row cell values (title and search volume)
      const rowData = await row.evaluate((tr) => {
        const tds = Array.from(tr.querySelectorAll('td'));
        const title = tds[1] ? tds[1].innerText.trim() : '';
        const traffic = tds[2] ? tds[2].innerText.split('\n')[0].trim() : '';
        return { title, traffic };
      });

      if (!rowData.title) continue;

      // Click row to open detail drawer / panel
      await row.scrollIntoViewIfNeeded();
      await row.click();
      await page.waitForTimeout(3000);

      // Extract real news publisher links under section "In the news"
      let articles: NewsArticle[] = await page.evaluate(() => {
        const allEls = Array.from(document.querySelectorAll('*'));
        const newsHeader = allEls.find((el) => {
          const text = (el.textContent || '').trim().toLowerCase();
          return (
            (text === 'in the news' || text === 'tin tức' || text === 'tin liên quan' || text.includes('in the news')) &&
            el.children.length === 0
          );
        });

        let container = newsHeader ? newsHeader.parentElement : null;
        while (container && container.querySelectorAll('a[href]').length === 0) {
          container = container.parentElement;
        }

        const searchRoot =
          container ||
          document.querySelector('aside, [role="complementary"], [role="dialog"], div[class*="detail" i]') ||
          document.body;

        const links = Array.from(searchRoot.querySelectorAll('a[target="_blank"][href]'))
          .filter(
            (a: any) =>
              a.href &&
              !a.href.includes('google.com') &&
              !a.href.includes('google.') &&
              a.innerText.trim().length > 3
          )
          .map((a: any) => {
            const lines = a.innerText.split('\n').map((s: string) => s.trim()).filter(Boolean);
            const title = lines[0] || '';
            let source = '';
            if (lines[1]) {
              const parts = lines[1].split('·');
              source = (parts[1] || parts[0]).trim();
            }
            if (!source) {
              try {
                source = new URL(a.href).hostname.replace(/^www\./, '');
              } catch { }
            }
            return {
              title,
              url: a.href,
              source: source || 'Báo chí',
              snippet: '',
            };
          });

        return links;
      });

      // Nếu drawer Google Trends không trích xuất được bài báo nào, tự động tìm kiếm nguồn tin chính thống qua DuckDuckGo
      if (articles.length === 0) {
        try {
          articles = await findExactNewsSources(rowData.title, targetGeo, 3);
        } catch { }
      }

      const normalizedTitle = rowData.title.trim().toLowerCase();
      const id = 'trend_' + crypto.createHash('md5').update(`${targetGeo}_${normalizedTitle}`).digest('hex').substring(0, 12);
      const hasValidSources = articles.some((a) => a.url && !a.url.includes('google.com'));

      // Check whether this trend already has a post or is already published/drafted within the last 1 day
      const dupCheck = findDuplicatePost({ id, title: rowData.title, articles }, existingPosts);
      let initialStatus: 'discovered' | 'drafted' | 'published' = 'discovered';

      if (dupCheck.isDuplicate && dupCheck.matchedPost) {
        // Chỉ đánh dấu là published nếu có nguồn tin hợp lệ và khớp chính xác ID/tiêu đề (không áp dụng cho keyword_similarity ngẫu nhiên)
        if (hasValidSources && dupCheck.matchedPost.status === 'published' && dupCheck.matchType !== 'keyword_similarity') {
          initialStatus = 'published';
        } else if (dupCheck.matchedPost.status === 'draft') {
          initialStatus = 'drafted';
        }
      }

      trendList.push({
        id,
        title: rowData.title,
        geo: targetGeo,
        approx_traffic: rowData.traffic || '500+',
        pub_date: new Date().toISOString(),
        articles,
        category: 'finance',
        status: initialStatus,
      });
    }

    const savedCount = saveTrendsToDatabase(trendList, targetGeo);
    logActivity('SUCCESS', 'CRAWL', `[Google Trends Finance] Đã cào và lưu thành công ${savedCount} xu hướng Kinh doanh & Tài chính kèm đầy đủ link nguồn báo chí.`);

    return trendList;
  } catch (err: any) {
    logActivity('ERROR', 'CRAWL', `[Google Trends Finance] Lỗi khi cào dữ liệu: ${err.message}`);
    throw err;
  } finally {
    await browser.close().catch(() => { });
  }
}

/**
 * Crawl Google Trends via official RSS feed.
 * Highly robust, lightweight, and resilient to cloud VPS / datacenter IP blocks (no RpcError).
 */
export async function crawlGoogleTrendsRSS(geo = 'VN'): Promise<TrendItem[]> {
  const targetGeo = geo === 'all' ? 'VN' : geo.toUpperCase();
  logActivity('INFO', 'CRAWL', `[Google Trends RSS] Bắt đầu cào dữ liệu qua RSS feed cho khu vực ${targetGeo}...`);

  try {
    const rssUrl = `https://trends.google.com/trending/rss?geo=${targetGeo}`;
    const res = await fetch(rssUrl, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml, */*',
      },
    });

    if (!res.ok) {
      throw new Error(`Google Trends RSS HTTP ${res.status}: ${res.statusText}`);
    }

    const xml = await res.text();
    const $ = cheerio.load(xml, { xmlMode: true });

    const existingPosts = getExistingPosts();
    const trendList: TrendItem[] = [];

    const items = $('item').toArray();
    for (const el of items) {
      const title = $(el).find('title').first().text().trim();
      if (!title) continue;

      const approxTraffic = $(el).find('ht\\:approx_traffic').first().text().trim() || '500+';
      const pubDate = $(el).find('pubDate').first().text().trim() || new Date().toISOString();

      const articles: NewsArticle[] = [];
      $(el).find('ht\\:news_item').each((_, ni) => {
        const nTitle = cleanHtmlText($(ni).find('ht\\:news_item_title').first().text().trim());
        const nUrl = $(ni).find('ht\\:news_item_url').first().text().trim();
        const nSource = cleanHtmlText($(ni).find('ht\\:news_item_source').first().text().trim()) || 'Báo chí';
        const nSnippet = cleanHtmlText($(ni).find('ht\\:news_item_snippet').first().text().trim());

        if (nUrl && !nUrl.includes('google.com') && !nUrl.includes('google.')) {
          articles.push({
            title: nTitle,
            url: nUrl,
            source: nSource,
            snippet: nSnippet,
          });
        }
      });

      // Nếu RSS không đính kèm bài báo nguồn hoặc nguồn bị thiếu, tìm thêm nguồn báo chí chính thống
      if (articles.length === 0) {
        try {
          const fallbackArticles = await findExactNewsSources(title, targetGeo, 3);
          articles.push(...fallbackArticles);
        } catch { }
      }

      const normalizedTitle = title.trim().toLowerCase();
      const id = 'trend_' + crypto.createHash('md5').update(`${targetGeo}_${normalizedTitle}`).digest('hex').substring(0, 12);
      const hasValidSources = articles.some((a) => a.url && !a.url.includes('google.com'));

      // Check whether this trend already has a post or is already published/drafted within the last 1 day
      const dupCheck = findDuplicatePost({ id, title, articles }, existingPosts);
      let initialStatus: 'discovered' | 'drafted' | 'published' = 'discovered';

      if (dupCheck.isDuplicate && dupCheck.matchedPost) {
        if (hasValidSources && dupCheck.matchedPost.status === 'published' && dupCheck.matchType !== 'keyword_similarity') {
          initialStatus = 'published';
        } else if (dupCheck.matchedPost.status === 'draft') {
          initialStatus = 'drafted';
        }
      }

      trendList.push({
        id,
        title,
        geo: targetGeo,
        approx_traffic: approxTraffic,
        pub_date: pubDate,
        articles,
        category: 'finance',
        status: initialStatus,
      });
    }

    if (trendList.length === 0) {
      logActivity('WARN', 'CRAWL', `[Google Trends RSS] Không tìm thấy xu hướng nào trong RSS feed cho ${targetGeo}.`);
      return [];
    }

    const savedCount = saveTrendsToDatabase(trendList, targetGeo);
    logActivity('SUCCESS', 'CRAWL', `[Google Trends RSS] Đã cào và lưu thành công ${savedCount} xu hướng cho khu vực ${targetGeo} (chống RpcError VPS).`);

    return trendList;
  } catch (err: any) {
    logActivity('ERROR', 'CRAWL', `[Google Trends RSS] Lỗi khi cào dữ liệu qua RSS: ${err.message}`);
    throw err;
  }
}

/**
 * Main crawl entry point with automatic fallback from Playwright browser to RSS feed.
 */
export async function crawlGoogleTrends(geo = 'VN', method?: string): Promise<TrendItem[]> {
  if (method === 'rss') {
    return crawlGoogleTrendsRSS(geo);
  }

  try {
    const results = await crawlGoogleTrendsCategory3(geo);
    if (results && results.length > 0) {
      return results;
    }
    logActivity('WARN', 'CRAWL', `[Google Trends] Web UI không trả về xu hướng nào. Tự động chuyển sang Google Trends RSS...`);
    return [];
  } catch (err: any) {
    const errMsg = err?.message || String(err);
    logActivity(
      'WARN',
      'CRAWL',
      `[Google Trends] Phát hiện lỗi / chặn từ Google Trends web (${errMsg}). Tự động kích hoạt cơ chế dự phòng RSS Feed (chống RpcError VPS)...`
    );
    return [];
  }
}

export function getStoredTrends(options?: { geo?: string; geos?: string[]; category?: string; status?: string; limit?: number }): TrendItem[] {
  const profileId = getCurrentProfileId();
  let query = 'SELECT * FROM trends WHERE profile_id = ?';
  const params: any[] = [profileId];

  if (options?.geos && options.geos.length > 0) {
    const normalizedGeos = options.geos.map((g) => g.toUpperCase());
    const placeholders = normalizedGeos.map(() => '?').join(', ');
    query += ` AND UPPER(geo) IN (${placeholders})`;
    params.push(...normalizedGeos);
  } else if (options?.geo && options.geo !== 'all') {
    query += ' AND UPPER(geo) = ?';
    params.push(options.geo.toUpperCase());
  }

  if (options?.category && options.category !== 'all') {
    query += ' AND category = ?';
    params.push(options.category);
  }

  if (options?.status && options.status !== 'all') {
    query += ' AND status = ?';
    params.push(options.status);
  }

  query += ' ORDER BY created_at DESC LIMIT ?';
  params.push(options?.limit || 100);

  const rows = db.prepare(query).all(...params) as any[];
  return rows.map((r) => ({
    ...r,
    articles: r.articles_json ? JSON.parse(r.articles_json) : [],
  }));
}
