import { crawlGoogleTrends, getStoredTrends, findExactNewsSources } from './crawler';
import { generateSocialPost } from './ai-generator';
import { enqueueAndWaitPlaywrightJob } from './playwright-queue';
import db, { getSetting, logActivity, repairInconsistentTrendStatuses, isAutoVideoPublishAfterPostEnabled, cleanOldActivityLogs, getActiveGeos } from '@/lib/db';
import { DEFAULT_PROFILE_ID, runWithProfile } from '@/lib/profile-context';
import { TrendItem, NewsArticle, PostItem } from '@/types';
import { findDuplicatePost, getExistingPosts } from './dedup';
import { handleAutoVideoGenerationAndPublishing } from './video/auto-video-publisher';
import { cleanOldReelsStorage, cleanTempStorage } from './storage-cleanup';

export interface AutomationCycleOptions {
  forcePublish?: boolean;
  limit?: number;
  geo?: string;
}

export async function runAutomationCycle(options?: AutomationCycleOptions) {
  // Tự động kiểm tra và sửa trạng thái các xu hướng lỗi trước khi chạy
  repairInconsistentTrendStatuses(db);

  const configuredLimit = parseInt(getSetting('posts_per_cycle', '1'), 10) || 1;
  const targetLimit = Math.max(1, options?.limit ?? configuredLimit);

  const targetGeos = options?.geo ? [options.geo] : getActiveGeos();
  logActivity('INFO', 'AUTO', `Bắt đầu chu kỳ tự động hóa cho các khu vực: [${targetGeos.join(', ')}] (Mục tiêu: tối đa ${targetLimit} bài)...`);

  const autoMode = getSetting('auto_mode', 'false') === 'true';
  const shouldPublish = typeof options?.forcePublish === 'boolean' ? options.forcePublish : autoMode;

  try {
    // Step 1: Crawl latest Google Trends Business & Finance across target regions
    const trends: TrendItem[] = [];
    for (const targetGeo of targetGeos) {
      try {
        const crawled = await crawlGoogleTrends(targetGeo);
        if (Array.isArray(crawled)) {
          trends.push(...crawled);
        }
      } catch (cErr: any) {
        logActivity('WARN', 'AUTO', `Lỗi khi cào trends cho vùng ${targetGeo}: ${cErr.message}`);
      }
    }

    if (trends.length === 0) {
      logActivity('WARN', 'AUTO', 'Không tìm thấy xu hướng mới trong chu kỳ này.');
      return { success: false, message: 'No trends found' };
    }

    // Step 2: Select up to targetLimit eligible, non-duplicate trends
    const hasSource = (t: any) =>
      Array.isArray(t.articles) &&
      t.articles.some((a: any) => a.url && !a.url.includes('google.com'));

    let currentExistingPosts = getExistingPosts(1);

    const ensureSources = async (t: TrendItem): Promise<boolean> => {
      if (hasSource(t)) return true;
      try {
        logActivity('INFO', 'AUTO', `[Tự động tìm nguồn] Xu hướng "${t.title}" chưa có source link. Đang tìm bài báo nguồn...`);
        const sources = await findExactNewsSources(t.title, t.geo || 'VN', 3);
        if (sources.length > 0) {
          t.articles = sources;
          db.prepare('UPDATE trends SET articles_json = ? WHERE id = ?').run(JSON.stringify(sources), t.id);
          logActivity('SUCCESS', 'AUTO', `[Tự động tìm nguồn] Đã tìm thấy ${sources.length} bài báo nguồn cho "${t.title}".`);
          return true;
        }
      } catch (err: any) {
        logActivity('WARN', 'AUTO', `Lỗi khi tự động tìm nguồn cho "${t.title}": ${err.message}`);
      }
      return false;
    };

    const isEligible = (t: TrendItem, selectedCandidates: TrendItem[]) => {
      if (!hasSource(t)) return false;
      if (t.status !== 'discovered') return false;

      // Kiểm tra xem xu hướng này đã có bài viết xuất bản trước đó chưa
      if (t.id) {
        const existingPostForTrend = db
          .prepare('SELECT id, status FROM posts WHERE trend_id = ?')
          .get(t.id) as { id: string; status: string } | undefined;
        if (existingPostForTrend && existingPostForTrend.status === 'published') {
          return false;
        }
      }

      // Check against database posts
      const dup = findDuplicatePost(t, currentExistingPosts);
      if (dup.isDuplicate) {
        logActivity('INFO', 'AUTO', `[Chống trùng lặp] Bỏ qua "${t.title}": ${dup.reason}`);
        return false;
      }

      // Check against other candidates selected in this same batch
      const dupInBatch = selectedCandidates.some((sc) => {
        const titleA = (sc.title || '').toLowerCase().trim();
        const titleB = (t.title || '').toLowerCase().trim();
        return titleA === titleB;
      });
      if (dupInBatch) {
        return false;
      }

      return true;
    };

    const candidates: TrendItem[] = [];
    const usedIds = new Set<string>();
    const allowedGeosSet = new Set(targetGeos.map((g) => g.toUpperCase()));

    const tryAdd = async (t: TrendItem) => {
      if (candidates.length >= targetLimit) return false;
      if (usedIds.has(t.id)) return false;
      if (!allowedGeosSet.has((t.geo || 'VN').toUpperCase())) return false;
      if (!hasSource(t)) {
        await ensureSources(t);
      }
      if (isEligible(t, candidates)) {
        candidates.push(t);
        usedIds.add(t.id);
        return true;
      }
      return false;
    };

    // 1. Fresh crawl: Finance first, then others
    for (const t of trends.filter((item) => item.category === 'finance')) {
      await tryAdd(t);
    }
    for (const t of trends.filter((item) => item.category !== 'finance')) {
      await tryAdd(t);
    }

    // 2. If still below targetLimit, look in stored discovered trends (ONLY within active targetGeos)
    if (candidates.length < targetLimit) {
      const stored = getStoredTrends({ geos: targetGeos, status: 'discovered', limit: 40 });
      for (const t of stored.filter((item) => item.category === 'finance')) {
        await tryAdd(t);
      }
      for (const t of stored.filter((item) => item.category !== 'finance')) {
        await tryAdd(t);
      }
    }

    if (candidates.length === 0) {
      logActivity(
        'INFO',
        'AUTO',
        'Tất cả xu hướng hiện tại đều đã được tạo bài hoặc xuất bản trước đó. Dừng chu kỳ để không đăng bài trùng lặp.'
      );
      return {
        success: true,
        skipped: true,
        message: 'Tất cả các xu hướng hiện tại đều đã được đăng bài hoặc có bản thảo. Đã dừng chu kỳ để tránh trùng lặp.',
      };
    }

    logActivity('INFO', 'AUTO', `Đã chọn ${candidates.length}/${targetLimit} xu hướng phù hợp để tiến hành viết bài.`);

    // Step 3 & 4: Process each candidate
    const results = [];

    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      const progressLabel = `[${i + 1}/${candidates.length}]`;

      try {
        logActivity('INFO', 'AUTO', `${progressLabel} Đang tạo nội dung AI cho xu hướng: "${candidate.title}"`);
        const post = await generateSocialPost(candidate);

        // Keep in-memory existing posts fresh to guard against any subsequent race
        currentExistingPosts.push(post);

        if (shouldPublish) {
          logActivity('INFO', 'AUTO', `${progressLabel} Đang đưa bài viết ${post.id} vào hàng đợi xuất bản lên Facebook...`);
          const pubOutcome = await enqueueAndWaitPlaywrightJob<{ success: boolean; error?: string; fbPostUrl?: string }>({
            type: 'publish_post_fb',
            targetId: post.id,
            targetLabel: (post.trend_title || candidate.title || post.id).slice(0, 100),
            payload: { headless: true, triggerAutoVideo: false },
          });
          const pubResult = pubOutcome.result || { success: pubOutcome.success, error: pubOutcome.error };
          results.push({
            success: pubOutcome.success,
            trend: candidate,
            post,
            publishResult: pubResult,
          });

          // Tự động tạo và đăng Video 9:16 ngay khi bài vừa xuất bản thành công (nếu bật cấu hình)
          if (pubOutcome.success && isAutoVideoPublishAfterPostEnabled() && candidate.id) {
            logActivity(
              'INFO',
              'AUTO',
              `${progressLabel} [Tự động tạo & đăng Video] Bắt đầu xử lý video cho xu hướng vừa xuất bản: "${candidate.title}"...`
            );
            try {
              await handleAutoVideoGenerationAndPublishing(candidate.id);
            } catch (vErr: any) {
              logActivity('WARN', 'AUTO', `Lỗi tạo/đăng video cho [${candidate.title}]: ${vErr.message}`);
            }
          }

          // Delay between posts to protect Facebook account from spam triggers
          if (i < candidates.length - 1) {
            const pauseSec = 120;
            logActivity(
              'INFO',
              'AUTO',
              `[Chống spam Facebook] Nghỉ ${pauseSec}s (2 phút) trước khi xuất bản bài tiếp theo (${i + 2}/${candidates.length})...`
            );
            await new Promise((resolve) => setTimeout(resolve, pauseSec * 1000));
          }
        } else {
          logActivity('SUCCESS', 'AUTO', `${progressLabel} Đã tạo bản thảo bài viết ${post.id} thành công.`);
          results.push({
            success: true,
            trend: candidate,
            post,
            message: 'Draft created in Post Studio awaiting approval',
          });
        }
      } catch (cErr: any) {
        logActivity('WARN', 'AUTO', `${progressLabel} Bỏ qua xu hướng "${candidate.title}": ${cErr.message}`);
      }
    }

    const successfulCount = results.filter((r) => r.success).length;
    logActivity('SUCCESS', 'AUTO', `Hoàn thành chu kỳ tự động hóa: ${successfulCount}/${candidates.length} bài thành công.`);

    // Tự động kiểm tra và dọn dẹp Trend, Post & Reel cũ (> 1 ngày) cùng toàn bộ video, ảnh liên quan và temp (> 2 giờ) sau mỗi chu kỳ
    cleanOldReelsStorage(1).catch(() => {});
    try {
      cleanTempStorage(2);
    } catch {}

    // Tự động dọn dẹp nhật ký hệ thống cũ quá 1 ngày
    try {
      const logCleanResult = cleanOldActivityLogs(1);
      if (logCleanResult.deletedCount > 0) {
        logActivity('INFO', 'AUTO', `Đã dọn dẹp ${logCleanResult.deletedCount} bản ghi nhật ký hệ thống cũ quá 1 ngày.`);
      }
    } catch {}

    return {
      success: successfulCount > 0,
      totalRequested: targetLimit,
      totalProcessed: candidates.length,
      successfulCount,
      results,
    };
  } catch (err: any) {
    logActivity('ERROR', 'AUTO', `Automation cycle failed: ${err.message}`);
    return { success: false, error: err.message };
  }
}

export interface RetryTrendOptions {
  trendId?: string;
  allMissing?: boolean;
  forcePublish?: boolean;
  limit?: number;
}

/**
 * Cơ chế chạy lại tìm kiếm source link báo chí và đăng bài lên Facebook.
 * Tự động sửa chữa các xu hướng chưa có nguồn báo chí và hỗ trợ cả từng bài hoặc hàng loạt.
 */
export async function retryTrendSourcesAndPublish(options: RetryTrendOptions): Promise<any> {
  // Sửa chữa các xu hướng bị đánh dấu nhầm 'published' khi thiếu source link
  repairInconsistentTrendStatuses(db);

  const forcePublish = options.forcePublish ?? true;

  // Trường hợp 1: Chạy lại cho 1 xu hướng cụ thể
  if (options.trendId) {
    const trendRow = db.prepare('SELECT * FROM trends WHERE id = ?').get(options.trendId) as any;
    if (!trendRow) {
      throw new Error(`Không tìm thấy xu hướng có ID: ${options.trendId}`);
    }

    let articles: NewsArticle[] = [];
    try {
      articles = JSON.parse(trendRow.articles_json || '[]');
    } catch { }

    const hasValidSources = (arts: NewsArticle[]) =>
      Array.isArray(arts) && arts.some((a) => a.url && !a.url.includes('google.com'));

    // B1: Nếu chưa có nguồn báo chí chính thống, tự động tìm kiếm ngay
    if (!hasValidSources(articles)) {
      logActivity('INFO', 'RETRY', `[Chạy lại] Đang tìm kiếm bài báo nguồn cho xu hướng: "${trendRow.title}"...`);
      const foundSources = await findExactNewsSources(trendRow.title, trendRow.geo || 'VN', 3);
      if (!hasValidSources(foundSources)) {
        throw new Error(`Không tìm thấy bài báo nguồn nào cho "${trendRow.title}". Không thể đăng bài khi thiếu source link.`);
      }
      articles = foundSources;
      db.prepare(`UPDATE trends SET articles_json = ?, status = 'discovered' WHERE id = ?`).run(
        JSON.stringify(articles),
        trendRow.id
      );
      logActivity('SUCCESS', 'RETRY', `[Chạy lại] Đã tìm thấy ${articles.length} bài báo nguồn cho "${trendRow.title}".`);
    }

    const trendItem: TrendItem = {
      id: trendRow.id,
      title: trendRow.title,
      geo: trendRow.geo || 'VN',
      approx_traffic: trendRow.approx_traffic || '500+',
      pub_date: trendRow.pub_date || new Date().toISOString(),
      articles,
      category: trendRow.category || 'finance',
      status: 'discovered',
    };

    // B2: Tạo bài viết AI với các link nguồn vừa tìm được (force: true để ghi đè bài lỗi cũ nếu có)
    logActivity('INFO', 'RETRY', `[Chạy lại] Đang tạo bài viết AI mới cho xu hướng "${trendItem.title}"...`);
    const post = await generateSocialPost(trendItem, undefined, { force: true });

    // B3: Đăng bài lên Facebook Fanpage (hoặc lưu nháp nếu không bật forcePublish)
    if (forcePublish) {
      logActivity('INFO', 'RETRY', `[Chạy lại] Đang đưa bài viết ${post.id} vào hàng đợi xuất bản lên Facebook Fanpage...`);
      const pubOutcome = await enqueueAndWaitPlaywrightJob<{ success: boolean; error?: string; fbPostUrl?: string }>({
        type: 'publish_post_fb',
        targetId: post.id,
        targetLabel: (post.trend_title || trendItem.title || post.id).slice(0, 100),
        payload: { headless: true, triggerAutoVideo: false },
      });
      const pubResult = pubOutcome.result || { success: pubOutcome.success, error: pubOutcome.error };

      if (pubOutcome.success && isAutoVideoPublishAfterPostEnabled()) {
        handleAutoVideoGenerationAndPublishing(trendItem.id).catch((vErr) => {
          logActivity('WARN', 'RETRY', `Lỗi tạo/đăng video cho [${trendItem.title}]: ${vErr.message}`);
        });
      }

      return {
        success: pubOutcome.success,
        trend: trendItem,
        post,
        publishResult: pubResult,
        message: pubOutcome.success
          ? `Đã tìm nguồn và xuất bản thành công bài viết lên Facebook!`
          : `Đã tìm nguồn nhưng xuất bản thất bại: ${pubResult.error || pubOutcome.error}`,
      };
    } else {
      return {
        success: true,
        trend: trendItem,
        post,
        message: 'Đã tìm nguồn và tạo bản thảo bài viết thành công trong Studio!',
      };
    }
  }

  // Trường hợp 2: Chạy lại hàng loạt cho các xu hướng chưa có nguồn / chưa đăng được (chỉ trong active_geos)
  if (options.allMissing) {
    const limit = Math.max(1, options.limit || 5);
    const activeGeos = getActiveGeos().map((g) => g.toUpperCase());
    const geoPlaceholders = activeGeos.map(() => '?').join(', ');
    logActivity('INFO', 'RETRY', `[Chạy lại hàng loạt] Bắt đầu quét tìm nguồn & đăng bài cho các xu hướng còn thiếu thuộc [${activeGeos.join(', ')}] (Tối đa: ${limit} xu hướng)...`);

    const rows = db
      .prepare(`SELECT * FROM trends WHERE UPPER(geo) IN (${geoPlaceholders}) ORDER BY created_at DESC`)
      .all(...activeGeos) as any[];
    const candidates: TrendItem[] = [];

    for (const r of rows) {
      if (candidates.length >= limit) break;
      let arts: NewsArticle[] = [];
      try { arts = JSON.parse(r.articles_json || '[]'); } catch { }
      const hasSrc = Array.isArray(arts) && arts.some((a) => a.url && !a.url.includes('google.com'));

      const publishedPost = db.prepare(`
        SELECT id, fb_post_url FROM posts 
        WHERE trend_id = ? AND status = 'published' AND fb_post_url IS NOT NULL
      `).get(r.id);

      // Nếu chưa có bài đăng thành công thực tế hoặc chưa có source link
      if (!publishedPost || !hasSrc || r.status !== 'published') {
        candidates.push({
          id: r.id,
          title: r.title,
          geo: r.geo || 'VN',
          approx_traffic: r.approx_traffic || '500+',
          pub_date: r.pub_date || new Date().toISOString(),
          articles: arts,
          category: r.category || 'finance',
          status: 'discovered',
        });
      }
    }

    if (candidates.length === 0) {
      return {
        success: true,
        message: 'Không có xu hướng nào bị thiếu nguồn hoặc cần chạy lại.',
        processed: 0,
        results: [],
      };
    }

    logActivity('INFO', 'RETRY', `[Chạy lại hàng loạt] Đã chọn được ${candidates.length} xu hướng cần xử lý.`);
    const results = [];

    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      try {
        const res = await retryTrendSourcesAndPublish({
          trendId: c.id,
          forcePublish,
        });
        results.push(res);
      } catch (err: any) {
        logActivity('ERROR', 'RETRY', `Lỗi khi xử lý xu hướng "${c.title}": ${err.message}`);
        results.push({
          success: false,
          trend: c,
          error: err.message,
        });
      }

      // Giãn cách giữa các bài để bảo vệ tài khoản Facebook khỏi checkpoint
      if (i < candidates.length - 1 && forcePublish) {
        const pauseSec = 120;
        logActivity(
          'INFO',
          'RETRY',
          `[Chống spam Facebook] Nghỉ ${pauseSec}s (2 phút) trước khi xử lý bài tiếp theo (${i + 2}/${candidates.length})...`
        );
        await new Promise((r) => setTimeout(r, pauseSec * 1000));
      }
    }

    const successfulCount = results.filter((r) => r.success).length;
    return {
      success: successfulCount > 0,
      totalRequested: limit,
      processed: candidates.length,
      successfulCount,
      results,
    };
  }

  throw new Error('Vui lòng cung cấp trendId hoặc allMissing: true');
}

/**
 * Quét và đưa các bài viết (Posts) đã đến hẹn (`status = 'scheduled'`) vào hàng đợi Playwright FIFO.
 */
export async function processScheduledPosts(): Promise<{
  processed: number;
  successful: number;
  failed: number;
}> {
  const duePosts = db
    .prepare(
      `SELECT * FROM posts
       WHERE status = 'scheduled'
         AND scheduled_at IS NOT NULL
         AND datetime(scheduled_at) <= datetime('now')
       ORDER BY scheduled_at ASC
       LIMIT 5`
    )
    .all() as any[];

  if (duePosts.length === 0) {
    return { processed: 0, successful: 0, failed: 0 };
  }

  let successful = 0;
  let failed = 0;

  for (const row of duePosts) {
    const post: PostItem = {
      ...row,
      source_urls: row.source_urls ? JSON.parse(row.source_urls) : [],
    };
    const postProfileId = post.profile_id || DEFAULT_PROFILE_ID;
    await runWithProfile(postProfileId, async () => {
      try {
        logActivity(
          'INFO',
          'SCHEDULE_POST',
          `Đến hẹn đăng bài viết [${post.id}]: ${post.trend_title}`,
          undefined,
          postProfileId
        );
        const res = await enqueueAndWaitPlaywrightJob({
          type: 'publish_post_fb',
          targetId: post.id,
          targetLabel: post.trend_title,
          payload: { post },
          profileId: postProfileId,
        });
        if (res?.success) {
          successful++;
        } else {
          failed++;
        }
      } catch (err: any) {
        failed++;
        logActivity(
          'ERROR',
          'SCHEDULE_POST',
          `Lỗi đăng bài viết hẹn giờ [${post.id}]: ${err?.message || err}`,
          undefined,
          postProfileId
        );
      }
    });
  }

  return { processed: duePosts.length, successful, failed };
}
