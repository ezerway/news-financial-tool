import { runAutomationCycle, processScheduledPosts } from '../src/services/auto-runner';
import { runDailyCommodityBriefing, getDailyCommodityConfig } from '../src/services/daily-commodity';
import { processScheduledReels } from '../src/services/reels';
import { kickPlaywrightWorker, waitForPlaywrightIdle } from '../src/services/playwright-queue';
import { cleanOldReelsStorage } from '../src/services/storage-cleanup';
import { logActivity, getSetting, cleanOldActivityLogs, listProfiles } from '../src/lib/db';
import { runWithProfile, DEFAULT_PROFILE_ID } from '../src/lib/profile-context';

function formatTime(date: Date): string {
  return date.toLocaleTimeString('vi-VN', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function runLogsCleanup(days: number, contextLabel: string) {
  try {
    const res = cleanOldActivityLogs(days);
    if (res.deletedCount > 0) {
      console.log(
        `🧹 [${formatTime(new Date())}] [${contextLabel}] Đã dọn dẹp ${res.deletedCount} bản ghi nhật ký hệ thống cũ (> ${days} ngày).`
      );
    } else {
      console.log(
        `🧹 [${formatTime(new Date())}] [${contextLabel}] Đã kiểm tra nhật ký: Không có bản ghi cũ (> ${days} ngày) cần xóa.`
      );
    }
  } catch (err: any) {
    console.error(`❌ [${formatTime(new Date())}] [${contextLabel}] Lỗi dọn dẹp nhật ký:`, err.message);
  }
}

async function runReelsStorageCleanup(days: number, contextLabel: string) {
  try {
    const cleanRes = await cleanOldReelsStorage(days);
    const delTrends = cleanRes.deletedTrends ?? 0;
    const delPosts = cleanRes.deletedPosts ?? 0;
    const delReels = cleanRes.deletedReels ?? 0;
    if (delTrends > 0 || delPosts > 0 || delReels > 0 || cleanRes.deletedVideos > 0 || cleanRes.deletedScreenshots > 0) {
      console.log(
        `🧹 [${formatTime(new Date())}] [${contextLabel}] Đã dọn dẹp ${delTrends} Trend, ${delPosts} Post, ${delReels} Reel, ${cleanRes.deletedVideos} video và ${cleanRes.deletedScreenshots} hình ảnh cũ (> ${days} ngày), giải phóng ${cleanRes.freedFormatted}.`
      );
    } else {
      console.log(
        `🧹 [${formatTime(new Date())}] [${contextLabel}] Đã kiểm tra dọn dẹp: Không có Trend/Post/Reel hay media cũ (> ${days} ngày) cần xóa.`
      );
    }
  } catch (err: any) {
    console.error(`❌ [${formatTime(new Date())}] [${contextLabel}] Lỗi dọn dẹp Trend/Post/Reel & bộ nhớ:`, err.message);
  }
}

async function startDaemon() {
  let customLimit: number | undefined;
  let customIntervalMinutes: number | undefined;
  let customCleanDays: number | undefined;
  // Chỉ ép xuất bản (true) nếu có cờ --publish trên CLI. Ngược lại để undefined để tuân theo cài đặt auto_mode trong DB
  const forcePublish = process.argv.includes('--publish') ? true : undefined;

  for (let i = 0; i < process.argv.length; i++) {
    const arg = process.argv[i];
    if (arg.startsWith('--limit=')) {
      customLimit = parseInt(arg.split('=')[1], 10);
    } else if (arg === '--limit' || arg === '--count' || arg === '-l') {
      const next = process.argv[i + 1];
      if (next && !next.startsWith('-')) {
        customLimit = parseInt(next, 10);
      }
    } else if (arg.startsWith('--interval=')) {
      customIntervalMinutes = parseInt(arg.split('=')[1], 10);
    } else if (arg === '--interval' || arg === '-i') {
      const next = process.argv[i + 1];
      if (next && !next.startsWith('-')) {
        customIntervalMinutes = parseInt(next, 10);
      }
    } else if (arg.startsWith('--clean-days=')) {
      customCleanDays = parseInt(arg.split('=')[1], 10);
    } else if (arg === '--clean-days' || arg === '-c') {
      const next = process.argv[i + 1];
      if (next && !next.startsWith('-')) {
        customCleanDays = parseInt(next, 10);
      }
    }
  }

  // Khoảng thời gian lặp lại: ưu tiên CLI -> settings DB -> mặc định 60 phút
  const intervalMinutes =
    customIntervalMinutes ||
    parseInt(getSetting('crawler_interval_minutes', '60'), 10) ||
    60;
  const intervalMs = intervalMinutes * 60 * 1000;

  // Số ngày để dọn Post, Reel & toàn bộ video/ảnh liên quan cũ: ưu tiên CLI -> settings DB -> mặc định 1 ngày
  const cleanDays =
    customCleanDays ||
    parseInt(getSetting('clean_reels_days', '1'), 10) ||
    1;

  const dailyCfg = getDailyCommodityConfig();
  console.log(`\n======================================================`);
  console.log(`🚀 TrendPulse Cron Daemon Đã Khởi Động`);
  console.log(`⏰ Chu kỳ lặp lại: Cứ mỗi ${intervalMinutes} phút chạy 1 lần`);
  console.log(`📤 Tự động xuất bản lên Facebook: ${forcePublish ? 'CÓ (bật qua --publish)' : 'Theo cài đặt Auto-Pilot trong Web'}`);
  console.log(`📊 Số bài viết tối đa mỗi lần: ${customLimit ? `${customLimit} bài (qua CLI)` : 'Theo cấu hình trong Cài đặt'}`);
  console.log(
    `🪙 Bản tin sáng Oil & Gold (Post + Reel): ${
      dailyCfg.enabled
        ? `BẬT (${String(dailyCfg.windowStart).padStart(2, '0')}:00–${String(dailyCfg.windowEnd).padStart(2, '0')}:00 ${dailyCfg.timeZone}, mục: ${dailyCfg.items.join(', ')})`
        : 'TẮT'
    }`
  );
  console.log(`🧹 Dọn dẹp hệ thống: Tự động xóa nhật ký (logs), Trend, Post & Reel cũ (> ${cleanDays} ngày) cùng toàn bộ video & ảnh liên quan`);
  console.log(`🕒 Thời gian bắt đầu: ${new Date().toLocaleString('vi-VN')}`);
  console.log(`======================================================\n`);

  logActivity(
    'INFO',
    'AUTO',
    `Cron daemon khởi động - chu kỳ chạy mỗi ${intervalMinutes} phút, tự động dọn dẹp log, Trend, Post & Reel cũ > ${cleanDays} ngày cùng toàn bộ video & ảnh liên quan.`
  );

  // Vòng lặp đánh thức worker hàng đợi Playwright mỗi 10 giây (đảm bảo job không bao giờ bị bỏ sót giữa các tiến trình)
  setInterval(() => {
    try {
      kickPlaywrightWorker();
    } catch {}
  }, 10 * 1000);
  kickPlaywrightWorker();

  // Vòng lặp kiểm tra và đăng Reel & Post đã đặt lịch mỗi 30 giây
  setInterval(async () => {
    try {
      const scheduledResult = await processScheduledReels();
      if (scheduledResult.processed > 0) {
        console.log(`🎬 [${formatTime(new Date())}] Đã xử lý ${scheduledResult.processed} Reel theo lịch (Thành công: ${scheduledResult.successful}, Thất bại: ${scheduledResult.failed})`);
      }
    } catch (err: any) {
      console.error(`❌ [${formatTime(new Date())}] Lỗi xử lý Reel hẹn giờ:`, err.message);
    }

    try {
      const scheduledPostsRes = await processScheduledPosts();
      if (scheduledPostsRes.processed > 0) {
        console.log(`📝 [${formatTime(new Date())}] Đã xử lý ${scheduledPostsRes.processed} Bài viết theo lịch (Thành công: ${scheduledPostsRes.successful}, Thất bại: ${scheduledPostsRes.failed})`);
      }
    } catch (err: any) {
      console.error(`❌ [${formatTime(new Date())}] Lỗi xử lý Bài viết hẹn giờ:`, err.message);
    }
  }, 30 * 1000);

  // Kiểm tra lịch Reel & Post ngay khi khởi động
  processScheduledReels().catch(() => {});
  processScheduledPosts().catch(() => {});

  // Dọn dẹp logs và media post Reel cũ (> 2 ngày) ngay khi khởi động
  runLogsCleanup(cleanDays, 'Khởi động');
  await runReelsStorageCleanup(cleanDays, 'Khởi động');

  // Hàm thực thi chu kỳ và hẹn giờ cho lần kế tiếp
  const executeCycle = async (isFirstRun = false) => {
    const runTime = new Date();
    console.log(
      `\n🔔 [${formatTime(runTime)}] ${
        isFirstRun ? 'Khởi động lần đầu: Chạy ngay lập tức!' : 'Đến hẹn chu kỳ: Kích hoạt tự động hóa TrendPulse...'
      }`
    );

    // Nếu đang có tiến trình Playwright đang chạy (từ đăng bài/Reel thủ công, hẹn giờ, hoặc chu kỳ trước),
    // chờ cho chạy xong hoàn toàn thay vì cắt ngang hay kill browser.
    await waitForPlaywrightIdle({
      onWaitLog: (msg) => console.log(`⏳ [${formatTime(new Date())}] ${msg}`),
    });

    // Chạy tuần tự qua từng workspace đang bật (is_enabled === 1)
    const enabledProfiles = listProfiles().filter((p) => p.is_enabled === 1);
    const activeProfiles = enabledProfiles.length > 0
      ? enabledProfiles
      : [{ id: DEFAULT_PROFILE_ID, name: 'Financial News', is_enabled: 1 }];

    for (const profile of activeProfiles) {
      await runWithProfile(profile.id, async () => {
        const dailyEnabled = getSetting('daily_commodity_enabled', 'true', profile.id) === 'true';
        const crawlerEnabled = getSetting('crawler_enabled', 'true', profile.id) === 'true';

        console.log(`\n🏢 [${formatTime(new Date())}] Workspace: ${profile.name} (${profile.id}) | Daily Oil&Gold: ${dailyEnabled ? 'BẬT' : 'TẮT'} | Crawl Trend: ${crawlerEnabled ? 'BẬT' : 'TẮT'}`);

        // 1. Kiểm tra và chạy bản tin sáng Oil & Gold (Post + Reel) nếu đang bật cho workspace này
        if (dailyEnabled) {
          try {
            const dailyRes = await runDailyCommodityBriefing({ forcePublish });
            if (!dailyRes.skipped) {
              console.log(
                `🪙 [${formatTime(new Date())}] [${profile.id}] Bản tin sáng Oil & Gold hoàn tất (đã xử lý ${dailyRes.processed} danh mục):`,
                JSON.stringify(
                  dailyRes.results.map((r) => ({
                    commodity: r.commodity,
                    success: r.success,
                    skipped: r.skipped,
                    postId: r.post?.id,
                    reelId: r.reel?.id,
                    postPublished: r.postPublished,
                    reelPublished: r.reelPublished,
                    error: r.error,
                  })),
                  null,
                  2
                )
              );
            }
          } catch (dailyErr: any) {
            console.error(`❌ [${formatTime(new Date())}] [${profile.id}] Lỗi bản tin sáng Oil & Gold:`, dailyErr.message);
          }
        } else {
          console.log(`⏭️ [${formatTime(new Date())}] [${profile.id}] Bỏ qua bản tin sáng Oil & Gold (đang tắt trong cấu hình workspace).`);
        }

        // 2. Chạy chu kỳ Google Trends bình thường nếu đang bật cho workspace này
        if (crawlerEnabled) {
          try {
            const res = await runAutomationCycle({ limit: customLimit, forcePublish });
            console.log(`✅ [${formatTime(new Date())}] [${profile.id}] Chu kỳ hoàn tất:`, JSON.stringify(res, null, 2));
          } catch (err: any) {
            console.error(`❌ [${formatTime(new Date())}] [${profile.id}] Lỗi thực thi chu kỳ:`, err.message);
          }
        } else {
          console.log(`⏭️ [${formatTime(new Date())}] [${profile.id}] Bỏ qua Crawl Google Trends (đang tắt trong cấu hình workspace).`);
        }
      });
    }

    // Tự động dọn dẹp nhật ký hệ thống và video/screenshot Reel cũ sau mỗi chu kỳ
    runLogsCleanup(cleanDays, 'Chu kỳ');
    await runReelsStorageCleanup(cleanDays, 'Chu kỳ');

    const nextRunTime = new Date(Date.now() + intervalMs);
    console.log(`\n⏳ [Hẹn giờ] Lần chạy tiếp theo sẽ diễn ra lúc: ${formatTime(nextRunTime)} (sau ${intervalMinutes} phút)`);

    setTimeout(() => {
      executeCycle(false);
    }, intervalMs);
  };

  // Chạy ngay lần đầu tiên khi daemon vừa khởi động
  await executeCycle(true);
}

startDaemon();
