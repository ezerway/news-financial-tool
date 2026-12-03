import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import db, {
  getSetting,
  setSetting,
  logActivity,
  isFbReelAutoPostEnabled,
  isTikTokAutoPostEnabled,
  isYouTubeAutoPostEnabled,
  isZaloAutoPostEnabled,
} from '@/lib/db';
import { convertCommentLinks } from '@/lib/link-redirect';
import {
  CommoditySnapshot,
  CommodityType,
  LatestPricesPayload,
  buildCommoditySnapshot,
  fetchLatestMarketRates,
} from './market-rates';
import { captureCommodityWidgetReel } from './commodity-widget';
import { resolveGeminiApiKey } from './ai-generator';
import { getOllamaConfig, generateFacebookPostWithOllama } from './ollama';
import { parseAiJsonPostResponse, sanitizePostAndComment } from './post-formatter';
import { enqueueAndWaitPlaywrightJob } from './playwright-queue';
import { getReelById } from './reels';
import { PostItem, ReelItem } from '@/types';

export const DEFAULT_DAILY_COMMODITIES: CommodityType[] = ['gold', 'oil'];
const VALID_COMMODITIES = new Set<CommodityType>(['gold', 'oil', 'gas']);

export interface LocalTimeParts {
  dateStr: string; // YYYY-MM-DD
  displayDate: string; // DD/MM/YYYY
  hour: number;
  minute: number;
  timeZone: string;
}

export interface DailyCommodityConfig {
  enabled: boolean;
  windowStart: number;
  windowEnd: number;
  timeZone: string;
  items: CommodityType[];
  widgetDuration: number;
  lastRuns: Record<CommodityType, string>;
}

export interface DailyCommodityItemResult {
  commodity: CommodityType;
  skipped?: boolean;
  reason?: string;
  success: boolean;
  trendId?: string;
  post?: PostItem;
  reel?: ReelItem;
  postPublished?: boolean;
  reelPublished?: {
    facebook?: boolean;
    tiktok?: boolean;
    youtube?: boolean;
    zalo?: boolean;
  };
  error?: string;
}

export interface DailyCommodityRunResult {
  success: boolean;
  skipped: boolean;
  reason?: string;
  dateStr: string;
  timeZone: string;
  shouldPublish: boolean;
  processed: number;
  results: DailyCommodityItemResult[];
}

export interface RunDailyCommodityOptions {
  commodities?: CommodityType[];
  forcePublish?: boolean;
  force?: boolean;
  ignoreWindow?: boolean;
  now?: Date;
}

/**
 * Resolve calendar date & clock hour/minute in a specific IANA timezone (default Asia/Ho_Chi_Minh).
 * Prevents UTC VPS servers from misfiring the 8-9 AM Vietnam window.
 */
export function getLocalTimeParts(
  date: Date = new Date(),
  timeZone: string = 'Asia/Ho_Chi_Minh'
): LocalTimeParts {
  let safeTz = timeZone || 'Asia/Ho_Chi_Minh';
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    safeTz = 'Asia/Ho_Chi_Minh';
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: safeTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }

  const parts = formatter.formatToParts(date);
  const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';

  const year = getPart('year');
  const month = getPart('month');
  const day = getPart('day');
  const rawHour = parseInt(getPart('hour'), 10);
  const hour = Number.isFinite(rawHour) ? rawHour % 24 : 0;
  const rawMinute = parseInt(getPart('minute'), 10);
  const minute = Number.isFinite(rawMinute) ? rawMinute : 0;

  return {
    dateStr: `${year}-${month}-${day}`,
    displayDate: `${day}/${month}/${year}`,
    hour,
    minute,
    timeZone: safeTz,
  };
}

export function getDailyCommodityConfig(): DailyCommodityConfig {
  const enabled = getSetting('daily_commodity_enabled', 'true') === 'true';
  const rawStart = parseInt(getSetting('daily_commodity_window_start', '8'), 10);
  const rawEnd = parseInt(getSetting('daily_commodity_window_end', '9'), 10);
  const windowStart = Number.isFinite(rawStart) ? Math.min(Math.max(rawStart, 0), 23) : 8;
  const windowEnd = Number.isFinite(rawEnd) ? Math.min(Math.max(rawEnd, windowStart + 1), 24) : 9;
  const timeZone = getSetting('daily_commodity_timezone', 'Asia/Ho_Chi_Minh') || 'Asia/Ho_Chi_Minh';
  const rawDur = parseInt(getSetting('daily_commodity_widget_duration', '21'), 10);
  const widgetDuration = Number.isFinite(rawDur) ? Math.min(Math.max(rawDur, 9), 60) : 21;

  let items: CommodityType[] = [...DEFAULT_DAILY_COMMODITIES];
  try {
    const parsed = JSON.parse(getSetting('daily_commodity_items', JSON.stringify(DEFAULT_DAILY_COMMODITIES)));
    if (Array.isArray(parsed)) {
      const filtered = parsed.filter((x): x is CommodityType => VALID_COMMODITIES.has(x));
      if (filtered.length > 0) {
        items = filtered;
      }
    }
  } catch {}

  return {
    enabled,
    windowStart,
    windowEnd,
    timeZone,
    items,
    widgetDuration,
    lastRuns: {
      gold: getSetting('daily_commodity_last_run_gold', ''),
      oil: getSetting('daily_commodity_last_run_oil', ''),
      gas: getSetting('daily_commodity_last_run_gas', ''),
    },
  };
}

export function isInDailyCommodityWindow(now: Date = new Date()): {
  inWindow: boolean;
  time: LocalTimeParts;
  config: DailyCommodityConfig;
} {
  const config = getDailyCommodityConfig();
  const time = getLocalTimeParts(now, config.timeZone);
  const inWindow = time.hour >= config.windowStart && time.hour < config.windowEnd;
  return { inWindow, time, config };
}

function getCommodityTitleVi(commodity: CommodityType, displayDate: string): string {
  switch (commodity) {
    case 'gold':
      return `Giá vàng SJC, PNJ, 24K hôm nay ${displayDate}`;
    case 'oil':
      return `Giá xăng dầu Petrolimex hôm nay ${displayDate}`;
    case 'gas':
      return `Giá gas 12kg & 45kg hôm nay ${displayDate}`;
  }
}

function getCommodityHashtagsVi(commodity: CommodityType): string {
  switch (commodity) {
    case 'gold':
      return '#GiaVang #GiaVangHomNay #SJC #Vang24K #TaiChinh #TinTrongNuoc #VietNam';
    case 'oil':
      return '#GiaXangDau #GiaXangHomNay #Petrolimex #RON95 #TaiChinh #TinTrongNuoc #VietNam';
    case 'gas':
      return '#GiaGas #GiaGasHomNay #TaiChinh #TinTrongNuoc #VietNam';
  }
}

function buildCommodityCommentVi(pageUrl: string): string {
  return convertCommentLinks(`Chi tiết xem tại: ${pageUrl}`);
}

function buildDeterministicPostVi(
  commodity: CommodityType,
  snapshot: CommoditySnapshot,
  displayDate: string
): string {
  const hashtags = getCommodityHashtagsVi(commodity);
  const dateLabel = snapshot.date || displayDate;

  if (commodity === 'gold') {
    const bulletLines = snapshot.lines.slice(0, 5).map((l) => l.replace(/^- /, '• ')).join('\n');
    return `🪙 [BẢN TIN GIÁ VÀNG SÁNG ${displayDate}] CẬP NHẬT SJC, PNJ & VÀNG 24K 🪙

📅 Dữ liệu niêm yết mới nhất (${dateLabel}) | Đơn vị: ${snapshot.unit}

📌 Bảng giá các dòng vàng tiêu biểu:
${bulletLines}

💡 Lưu ý: Giá vàng trong nước biến động sát theo diễn biến thị trường quốc tế và chênh lệch mua - bán tại từng thương hiệu. Nhà đầu tư nên theo dõi sát biểu đồ trước khi giao dịch.

👉 Theo bạn giá vàng hôm nay sẽ tiếp tục tăng hay điều chỉnh? Để lại nhận định bên dưới nhé!
👇 Xem bảng giá chi tiết & biểu đồ lịch sử 30 ngày tại bình luận đầu tiên!

${hashtags}`;
  }

  if (commodity === 'oil') {
    const bulletLines = snapshot.lines.slice(0, 6).map((l) => l.replace(/^- /, '• ')).join('\n');
    return `⛽ [BẢN TIN GIÁ XĂNG DẦU SÁNG ${displayDate}] CẬP NHẬT PETROLIMEX VÙNG 1 & VÙNG 2 ⛽

📅 Dữ liệu niêm yết mới nhất (${dateLabel}) | Đơn vị: ${snapshot.unit}

📌 Mức giá bán lẻ xăng dầu tiêu biểu:
${bulletLines}

💡 Ghi nhận: Bảng giá áp dụng theo hệ thống Petrolimex tại Vùng 1 và Vùng 2 trên toàn quốc, phản ánh sát diễn biến giá dầu thô thế giới.

👉 Bạn đánh giá mức giá xăng dầu hiện tại thế nào? Chia sẻ góc nhìn ở phần bình luận nhé!
👇 Xem bảng giá đầy đủ & biểu đồ lịch sử 30 ngày tại bình luận đầu tiên!

${hashtags}`;
  }

  const bulletLines = snapshot.lines.slice(0, 4).map((l) => l.replace(/^- /, '• ')).join('\n');
  return `🔥 [BẢN TIN GIÁ GAS SÁNG ${displayDate}] CẬP NHẬT BÌNH 12KG & 45KG 🔥

📅 Dữ liệu niêm yết mới nhất (${dateLabel})

📌 Mức giá tiêu biểu:
${bulletLines}

👇 Xem bảng giá gas toàn quốc chi tiết tại bình luận đầu tiên!

${hashtags}`;
}

function upsertDailyCommodityTrend(
  commodity: CommodityType,
  dateStr: string,
  displayDate: string,
  snapshot: CommoditySnapshot
): { trendId: string; title: string } {
  const trendId = `daily_${commodity}_${dateStr}`;
  const title = getCommodityTitleVi(commodity, displayDate);
  const articles = [
    {
      title,
      snippet: snapshot.headlineSnippet || title,
      url: snapshot.pageUrl,
      source: 'Financial News',
      content: snapshot.contextText,
    },
  ];

  db.prepare(
    `
    INSERT INTO trends (id, title, geo, approx_traffic, pub_date, articles_json, category, status)
    VALUES (?, ?, 'VN', 'Daily Briefing', ?, ?, 'finance', 'discovered')
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      pub_date = excluded.pub_date,
      articles_json = excluded.articles_json
  `
  ).run(trendId, title, new Date().toISOString(), JSON.stringify(articles));

  return { trendId, title };
}

function getErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

interface RawPostRow extends Omit<PostItem, 'source_urls'> {
  source_urls?: string | null;
}

async function generateDailyCommodityPostVi(
  commodity: CommodityType,
  snapshot: CommoditySnapshot,
  trendId: string,
  title: string,
  displayDate: string,
  options?: { force?: boolean }
): Promise<PostItem> {
  const existingPostRow = db
    .prepare(`SELECT * FROM posts WHERE trend_id = ? ORDER BY created_at DESC LIMIT 1`)
    .get(trendId) as RawPostRow | undefined;

  if (existingPostRow && !options?.force) {
    logActivity(
      'INFO',
      'DAILY_COMMODITY',
      `Đã có bài viết sáng nay cho [${commodity.toUpperCase()}] (ID=${existingPostRow.id}, status=${existingPostRow.status}). Tái sử dụng.`
    );
    return {
      ...existingPostRow,
      source_urls: existingPostRow.source_urls ? JSON.parse(existingPostRow.source_urls) : [],
    };
  }

  const hashtags = getCommodityHashtagsVi(commodity);
  const canonicalComment = buildCommodityCommentVi(snapshot.pageUrl);
  const sourceUrls = [snapshot.pageUrl];
  const apiKey = resolveGeminiApiKey();
  const ollamaConfig = getOllamaConfig();

  let postContent = '';
  let commentContent = canonicalComment;

  const commodityNameVi =
    commodity === 'gold'
      ? 'Giá Vàng (SJC, PNJ, DOJI, 24K)'
      : commodity === 'oil'
        ? 'Giá Xăng Dầu (Petrolimex RON 95, E5 RON 92, Diesel)'
        : 'Giá Gas (12kg & 45kg)';

  const prompt = `
Bạn là biên tập viên tài chính chuyên nghiệp của trang Financial News.
Hãy viết 1 bài đăng Facebook bản tin buổi sáng ngày ${displayDate} bằng 【TIẾNG VIỆT】 cập nhật ${commodityNameVi} dựa HOÀN TOÀN vào dữ liệu thực tế dưới đây:

${snapshot.contextText}

══════════════════════════════════════════════════════════════════════
🚨 QUY TẮC BẮT BUỘC (TUYỆT ĐỐI TUÂN THỦ):
══════════════════════════════════════════════════════════════════════
1. CHÍNH XÁC TUYỆT ĐỐI VỀ SỐ LIỆU:
   - Mọi con số giá mua/bán, giá Vùng 1/Vùng 2, mức tăng/giảm (▲/▼) PHẢI giữ nguyên chính xác 100% từ dữ liệu gốc trên. Tuyệt đối KHÔNG tự bịa thêm số liệu hay làm tròn sai.
2. CẤU TRÚC BÀI ĐĂNG FACEBOOK (post_content):
   - Hook mở đầu bản tin sáng ${displayDate} thật cuốn hút, có emoji phù hợp (${commodity === 'gold' ? '🪙' : commodity === 'oil' ? '⛽' : '🔥'}).
   - Trình bày 4-6 gạch đầu dòng rõ ràng, dễ đọc trên điện thoại liệt kê các mức giá nổi bật nhất kèm biến động tăng/giảm (nếu có).
   - 1 nhận định ngắn gọn, khách quan (1-2 câu) về xu hướng hoặc lưu ý giao dịch.
   - 1 câu hỏi tương tác văn minh mời bạn đọc bình luận.
   - TUYỆT ĐỐI KHÔNG chèn đường link URL vào nội dung bài viết (để không bị Facebook bóp reach).
   - Kết bài bằng dòng: "👇 Xem bảng giá chi tiết & biểu đồ lịch sử 30 ngày tại bình luận đầu tiên!".
   - Cuối bài gắn đúng bộ hashtag: ${hashtags}
3. BÌNH LUẬN ĐẦU TIÊN (comment_content):
   - Giữ đúng mẫu ngắn gọn: "Chi tiết xem tại: ${snapshot.pageUrl}"

Trả về duy nhất JSON hợp lệ (không kèm markdown \`\`\`json):
{
  "post_content": "Nội dung bài đăng Facebook tiếng Việt",
  "comment_content": "Chi tiết xem tại: ${snapshot.pageUrl}"
}
`;

  // Tier 1: Ollama Primary
  if (ollamaConfig.enabled && ollamaConfig.postMode === 'primary') {
    try {
      const res = await generateFacebookPostWithOllama(
        title,
        snapshot.contextText,
        sourceUrls,
        'finance_news',
        ollamaConfig.postModel,
        hashtags,
        'vi'
      );
      if (res.postContent) {
        postContent = res.postContent;
      }
    } catch (err: unknown) {
      logActivity('WARN', 'DAILY_COMMODITY', `Ollama Primary lỗi cho [${commodity}]: ${getErrorMessage(err)}`);
    }
  }

  // Tier 2: Gemini AI
  if (!postContent && apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const modelsToTry = [
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-flash-latest',
      ];
      for (const modelName of modelsToTry) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: { responseMimeType: 'application/json' },
          });
          if (response.text) {
            const parsed = parseAiJsonPostResponse(response.text);
            if (parsed.postContent) {
              postContent = parsed.postContent;
              break;
            }
          }
        } catch (modelErr: unknown) {
          logActivity(
            'WARN',
            'DAILY_COMMODITY',
            `Gemini ${modelName} lỗi cho [${commodity}]: ${getErrorMessage(modelErr).slice(0, 100)}`
          );
        }
      }
    } catch (apiErr: unknown) {
      logActivity('WARN', 'DAILY_COMMODITY', `Gemini lỗi cho [${commodity}]: ${getErrorMessage(apiErr)}`);
    }
  }

  // Tier 3: Ollama Fallback
  if (!postContent && ollamaConfig.enabled && (ollamaConfig.postMode !== 'disabled' || !apiKey)) {
    try {
      const res = await generateFacebookPostWithOllama(
        title,
        snapshot.contextText,
        sourceUrls,
        'finance_news',
        ollamaConfig.postModel,
        hashtags,
        'vi'
      );
      if (res.postContent) {
        postContent = res.postContent;
      }
    } catch (err: unknown) {
      logActivity('WARN', 'DAILY_COMMODITY', `Ollama fallback lỗi cho [${commodity}]: ${getErrorMessage(err)}`);
    }
  }

  // Tier 4: Deterministic ground-truth template (guaranteed accurate)
  if (!postContent) {
    postContent = buildDeterministicPostVi(commodity, snapshot, displayDate);
  }

  // Strip any accidental URLs from caption and guarantee hashtags + clean formatting
  postContent = postContent.replace(/https?:\/\/\S+/gi, '').trim();
  const primaryTag = hashtags.split(' ')[0];
  if (!postContent.includes(primaryTag)) {
    postContent = `${postContent}\n\n${hashtags}`;
  }
  if (!commentContent || !commentContent.includes('http')) {
    commentContent = canonicalComment;
  }

  const sanitized = sanitizePostAndComment(postContent, commentContent);
  postContent = sanitized.postContent;
  commentContent = sanitized.commentContent || canonicalComment;

  let resultPost: PostItem;

  if (existingPostRow) {
    db.prepare(
      `
      UPDATE posts
      SET trend_title = ?,
          post_content = ?,
          comment_content = ?,
          source_urls = ?,
          geo = 'VN',
          language = 'vi',
          error_message = NULL,
          status = CASE WHEN status = 'published' THEN 'published' ELSE 'draft' END
      WHERE id = ?
    `
    ).run(title, postContent, commentContent, JSON.stringify(sourceUrls), existingPostRow.id);

    const updated = db.prepare('SELECT * FROM posts WHERE id = ?').get(existingPostRow.id) as RawPostRow;
    resultPost = {
      ...updated,
      source_urls: updated.source_urls ? JSON.parse(updated.source_urls) : [],
    };
  } else {
    const postId = `post_${crypto.randomUUID().substring(0, 8)}`;
    db.prepare(
      `
      INSERT INTO posts (id, trend_id, trend_title, geo, language, post_content, comment_content, source_urls, status)
      VALUES (?, ?, ?, 'VN', 'vi', ?, ?, ?, 'draft')
    `
    ).run(postId, trendId, title, postContent, commentContent, JSON.stringify(sourceUrls));

    const inserted = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId) as RawPostRow;
    resultPost = {
      ...inserted,
      source_urls: inserted.source_urls ? JSON.parse(inserted.source_urls) : [],
    };
  }

  db.prepare(`UPDATE trends SET status = CASE WHEN status = 'published' THEN 'published' ELSE 'drafted' END WHERE id = ?`).run(
    trendId
  );

  logActivity(
    'SUCCESS',
    'DAILY_COMMODITY',
    `Đã tạo bài viết bản tin sáng [${commodity.toUpperCase()}] (Post ID=${resultPost.id}).`
  );

  return resultPost;
}

async function publishCommodityReelMultiPlatform(
  reelId: string,
  label: string
): Promise<{ facebook?: boolean; tiktok?: boolean; youtube?: boolean; zalo?: boolean }> {
  const outcomes: { facebook?: boolean; tiktok?: boolean; youtube?: boolean; zalo?: boolean } = {};
  const targetLabel = label.slice(0, 100);

  let reel = getReelById(reelId);
  if (!reel) return outcomes;

  // 1. Facebook Reels
  if (isFbReelAutoPostEnabled() && reel.status !== 'published') {
    try {
      logActivity('INFO', 'DAILY_COMMODITY', `[Facebook Reel] Đưa vào hàng đợi đăng Reel [${reelId}]...`);
      const fbRes = await enqueueAndWaitPlaywrightJob<{ reelUrl?: string; message?: string }>({
        type: 'publish_reel_fb',
        targetId: reelId,
        targetLabel,
        payload: { headless: true },
      });
      outcomes.facebook = fbRes.success;
      if (fbRes.success) {
        logActivity('SUCCESS', 'DAILY_COMMODITY', `[Facebook Reel] Đăng thành công Reel [${reelId}]!`);
      } else {
        logActivity('WARN', 'DAILY_COMMODITY', `[Facebook Reel] Không thể đăng [${reelId}]: ${fbRes.error || fbRes.result?.message}`);
      }
    } catch (err: unknown) {
      outcomes.facebook = false;
      logActivity('WARN', 'DAILY_COMMODITY', `[Facebook Reel] Lỗi ngoại lệ [${reelId}]: ${getErrorMessage(err)}`);
    }
  }

  // 2. TikTok (VN geo)
  reel = getReelById(reelId) || reel;
  if (isTikTokAutoPostEnabled() && reel.tiktok_status !== 'published') {
    try {
      logActivity('INFO', 'DAILY_COMMODITY', `[TikTok] Đưa vào hàng đợi đăng Reel [${reelId}]...`);
      const ttRes = await enqueueAndWaitPlaywrightJob<{ tiktokUrl?: string; message?: string }>({
        type: 'publish_reel_tiktok',
        targetId: reelId,
        targetLabel,
        payload: { headless: true },
      });
      outcomes.tiktok = ttRes.success;
      if (ttRes.success) {
        logActivity('SUCCESS', 'DAILY_COMMODITY', `[TikTok] Đăng thành công Reel [${reelId}]!`);
      } else {
        logActivity('WARN', 'DAILY_COMMODITY', `[TikTok] Không thể đăng [${reelId}]: ${ttRes.error || ttRes.result?.message}`);
      }
    } catch (err: unknown) {
      outcomes.tiktok = false;
      logActivity('WARN', 'DAILY_COMMODITY', `[TikTok] Lỗi ngoại lệ [${reelId}]: ${getErrorMessage(err)}`);
    }
  }

  // 3. YouTube Shorts
  reel = getReelById(reelId) || reel;
  if (isYouTubeAutoPostEnabled() && reel.youtube_status !== 'published') {
    try {
      logActivity('INFO', 'DAILY_COMMODITY', `[YouTube Shorts] Đưa vào hàng đợi đăng Reel [${reelId}]...`);
      const ytRes = await enqueueAndWaitPlaywrightJob<{ youtubeUrl?: string; message?: string }>({
        type: 'publish_reel_youtube',
        targetId: reelId,
        targetLabel,
        payload: { headless: true },
      });
      outcomes.youtube = ytRes.success;
      if (ytRes.success) {
        logActivity('SUCCESS', 'DAILY_COMMODITY', `[YouTube Shorts] Đăng thành công Reel [${reelId}]!`);
      } else {
        logActivity('WARN', 'DAILY_COMMODITY', `[YouTube Shorts] Không thể đăng [${reelId}]: ${ytRes.error || ytRes.result?.message}`);
      }
    } catch (err: unknown) {
      outcomes.youtube = false;
      logActivity('WARN', 'DAILY_COMMODITY', `[YouTube Shorts] Lỗi ngoại lệ [${reelId}]: ${getErrorMessage(err)}`);
    }
  }

  // 4. Zalo Video (VN geo)
  reel = getReelById(reelId) || reel;
  if (isZaloAutoPostEnabled() && reel.zalo_status !== 'published') {
    try {
      logActivity('INFO', 'DAILY_COMMODITY', `[Zalo Video] Đưa vào hàng đợi đăng Reel [${reelId}]...`);
      const zlRes = await enqueueAndWaitPlaywrightJob<{ zaloUrl?: string; message?: string }>({
        type: 'publish_reel_zalo',
        targetId: reelId,
        targetLabel,
        payload: { headless: true },
      });
      outcomes.zalo = zlRes.success;
      if (zlRes.success) {
        logActivity('SUCCESS', 'DAILY_COMMODITY', `[Zalo Video] Đăng thành công Reel [${reelId}]!`);
      } else {
        logActivity('WARN', 'DAILY_COMMODITY', `[Zalo Video] Không thể đăng [${reelId}]: ${zlRes.error || zlRes.result?.message}`);
      }
    } catch (err: unknown) {
      outcomes.zalo = false;
      logActivity('WARN', 'DAILY_COMMODITY', `[Zalo Video] Lỗi ngoại lệ [${reelId}]: ${getErrorMessage(err)}`);
    }
  }

  return outcomes;
}

/**
 * Main entry point for Daily Commodity Briefing (Oil & Gold Post + 9:16 Widget Reel).
 * Runs once per commodity per calendar day (VN timezone) inside the configured 8-9 AM window.
 */
export async function runDailyCommodityBriefing(
  options?: RunDailyCommodityOptions
): Promise<DailyCommodityRunResult> {
  const now = options?.now || new Date();
  const { inWindow, time, config } = isInDailyCommodityWindow(now);

  const autoMode = getSetting('auto_mode', 'false') === 'true';
  const shouldPublish =
    typeof options?.forcePublish === 'boolean' ? options.forcePublish : autoMode;

  if (!options?.ignoreWindow) {
    if (!config.enabled) {
      return {
        success: true,
        skipped: true,
        reason: 'Tính năng bản tin sáng Oil & Gold đang tắt trong Cài đặt.',
        dateStr: time.dateStr,
        timeZone: time.timeZone,
        shouldPublish,
        processed: 0,
        results: [],
      };
    }

    if (!inWindow) {
      return {
        success: true,
        skipped: true,
        reason: `Ngoài khung giờ ${String(config.windowStart).padStart(2, '0')}:00–${String(config.windowEnd).padStart(2, '0')}:00 (${time.timeZone}, hiện tại ${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}).`,
        dateStr: time.dateStr,
        timeZone: time.timeZone,
        shouldPublish,
        processed: 0,
        results: [],
      };
    }
  }

  const requestedItems =
    options?.commodities && options.commodities.length > 0
      ? options.commodities.filter((c): c is CommodityType => VALID_COMMODITIES.has(c))
      : config.items;

  // Determine which commodities still need to run today
  const pendingItems: CommodityType[] = [];
  const results: DailyCommodityItemResult[] = [];

  for (const commodity of requestedItems) {
    const lastRunDate = getSetting(`daily_commodity_last_run_${commodity}`, '');
    if (!options?.force && lastRunDate === time.dateStr) {
      results.push({
        commodity,
        skipped: true,
        success: true,
        reason: `Đã chạy hôm nay (${time.dateStr})`,
      });
    } else {
      pendingItems.push(commodity);
    }
  }

  if (pendingItems.length === 0) {
    return {
      success: true,
      skipped: true,
      reason: `Tất cả danh mục (${requestedItems.join(', ')}) đã chạy trong ngày ${time.dateStr}.`,
      dateStr: time.dateStr,
      timeZone: time.timeZone,
      shouldPublish,
      processed: 0,
      results,
    };
  }

  logActivity(
    'INFO',
    'DAILY_COMMODITY',
    `Bắt đầu bản tin sáng ngày ${time.displayDate} cho [${pendingItems.join(', ').toUpperCase()}] (Chế độ: ${shouldPublish ? 'Tự động xuất bản (Auto-Pilot)' : 'Lưu Draft'}).`
  );

  // Fetch fresh morning ground-truth market rates (bypass 30-min cache)
  const marketData: LatestPricesPayload | null = await fetchLatestMarketRates({ forceRefresh: true });
  if (!marketData) {
    const errMsg = 'Không thể lấy dữ liệu giá mới nhất từ financial-news.ezerway.com/api/latest.json.';
    logActivity('ERROR', 'DAILY_COMMODITY', errMsg);
    return {
      success: false,
      skipped: false,
      reason: errMsg,
      dateStr: time.dateStr,
      timeZone: time.timeZone,
      shouldPublish,
      processed: 0,
      results: pendingItems.map((commodity) => ({
        commodity,
        success: false,
        error: errMsg,
      })),
    };
  }

  let processedCount = 0;

  for (let i = 0; i < pendingItems.length; i++) {
    const commodity = pendingItems[i];
    try {
      const snapshot = buildCommoditySnapshot(commodity, marketData, 'vi');
      if (!snapshot) {
        const msg = `API latest.json không có dữ liệu cho [${commodity.toUpperCase()}].`;
        logActivity('WARN', 'DAILY_COMMODITY', msg);
        results.push({ commodity, success: false, error: msg });
        continue;
      }

      // 1. Upsert daily trend (links Post + Reel cleanly and integrates with /api/public/feed)
      const { trendId, title } = upsertDailyCommodityTrend(
        commodity,
        time.dateStr,
        time.displayDate,
        snapshot
      );

      // 2. Generate Vietnamese Post with ground-truth numbers
      const post = await generateDailyCommodityPostVi(
        commodity,
        snapshot,
        trendId,
        title,
        time.displayDate,
        { force: options?.force }
      );

      // 3. Capture 9:16 Widget Video & register Reel (reuse today's reel if already captured and !force)
      let reel: ReelItem | null = null;
      const existingReelRow = db
        .prepare('SELECT id FROM reels WHERE trend_id = ? ORDER BY created_at DESC LIMIT 1')
        .get(trendId) as { id: string } | undefined;

      if (existingReelRow && !options?.force) {
        const existingReel = getReelById(existingReelRow.id);
        if (existingReel && existingReel.video_path) {
          const absPath = path.isAbsolute(existingReel.video_path)
            ? existingReel.video_path
            : path.join(process.cwd(), existingReel.video_path);
          if (fs.existsSync(absPath)) {
            reel = existingReel;
            logActivity(
              'INFO',
              'DAILY_COMMODITY',
              `Đã có Widget Reel sáng nay cho [${commodity.toUpperCase()}] (ID=${existingReel.id}). Tái sử dụng.`
            );
          }
        }
      }

      if (!reel) {
        const captureRes = await captureCommodityWidgetReel({
          type: commodity,
          lang: 'vi',
          durationSec: config.widgetDuration,
          trendId,
          dateStr: time.dateStr,
          withBgm: true,
          snapshot,
        });
        reel = captureRes.reel;
      }

      let postPublished: boolean | undefined;
      let reelPublished: DailyCommodityItemResult['reelPublished'];

      // 4. Publish Post + Reel sequentially through Playwright FIFO Queue if auto_mode / --publish is on
      if (shouldPublish) {
        if (post.status !== 'published') {
          logActivity(
            'INFO',
            'DAILY_COMMODITY',
            `Đưa bài viết [${commodity.toUpperCase()}] (${post.id}) vào hàng đợi xuất bản Facebook...`
          );
          const pubOutcome = await enqueueAndWaitPlaywrightJob<{
            success: boolean;
            error?: string;
            fbPostUrl?: string;
          }>({
            type: 'publish_post_fb',
            targetId: post.id,
            targetLabel: title.slice(0, 100),
            // triggerAutoVideo: false prevents rendering a duplicate slide video on top of our Widget Reel
            // force: true prevents 24h token-similarity dedup from false-blocking consecutive daily briefings
            payload: { headless: true, triggerAutoVideo: false, force: true },
          });
          postPublished = pubOutcome.success;
          if (!pubOutcome.success) {
            logActivity(
              'WARN',
              'DAILY_COMMODITY',
              `Xuất bản bài viết Facebook [${commodity.toUpperCase()}] thất bại: ${pubOutcome.error || pubOutcome.result?.error}`
            );
          }
        } else {
          postPublished = true;
        }

        // Publish Widget Reel to all enabled short-video platforms
        reelPublished = await publishCommodityReelMultiPlatform(reel.id, title);
      }

      // Mark commodity done for today so repeated cron runs in 8-9 AM window do not duplicate
      setSetting(`daily_commodity_last_run_${commodity}`, time.dateStr);
      processedCount++;

      results.push({
        commodity,
        success: true,
        trendId,
        post,
        reel,
        postPublished,
        reelPublished,
      });

      // Anti-spam pause between commodities when auto-publishing
      if (shouldPublish && i < pendingItems.length - 1) {
        const pauseSec = 25;
        logActivity(
          'INFO',
          'DAILY_COMMODITY',
          `[Chống spam] Nghỉ ${pauseSec}s trước khi xử lý mặt hàng tiếp theo...`
        );
        await new Promise((resolve) => setTimeout(resolve, pauseSec * 1000));
      }
    } catch (err: unknown) {
      const errorMsg = getErrorMessage(err);
      logActivity(
        'ERROR',
        'DAILY_COMMODITY',
        `Lỗi tạo bản tin sáng [${commodity.toUpperCase()}]: ${errorMsg}`
      );
      results.push({
        commodity,
        success: false,
        error: errorMsg,
      });
    }
  }

  const anySuccess = results.some((r) => !r.skipped && r.success);
  logActivity(
    anySuccess ? 'SUCCESS' : 'WARN',
    'DAILY_COMMODITY',
    `Hoàn tất bản tin sáng ${time.displayDate}: ${processedCount}/${pendingItems.length} danh mục thành công.`
  );

  return {
    success: anySuccess,
    skipped: false,
    dateStr: time.dateStr,
    timeZone: time.timeZone,
    shouldPublish,
    processed: processedCount,
    results,
  };
}
