import { chromium, BrowserContext, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import {
  getUserDataDir,
  getSessionPath,
  isSessionAvailable,
  getChromiumLaunchArgs,
  injectSessionCookies,
  saveFacebookSessionState,
  cleanStaleChromeLocks,
  savePlaywrightDebugVideo,
} from './session';
import { dismissBlockingPagePopups } from './fb-automation';
import { logActivity, resolveHeadless, isDeveloperMode, withFbAssetId } from '@/lib/db';
import { replaceDateWildcards } from '@/lib/date';

export interface PostReelOptions {
  reelId?: string;
  filePath: string;
  content?: string;
  comment?: string;
  geo?: string;
  useOriginalAudio?: boolean;
  headless?: boolean;
  timeout?: number;
  onProgress?: (message: string) => void;
  keepOpen?: boolean;
}

export interface PostReelResult {
  success: boolean;
  message: string;
  filePath: string;
  error?: string;
  reelUrl?: string;
  commentSuccess?: boolean;
  screenshotPath?: string;
  debugVideoPath?: string;
}

const FB_REELS_COMPOSER_URL = 'https://business.facebook.com/latest/reels_composer';
const FB_PUBLISHED_POSTS_URL = 'https://business.facebook.com/latest/posts/published_posts/';

const VIDEOS_DIR = path.join(process.cwd(), 'storage', 'videos');
const SCREENSHOTS_DIR = path.join(process.cwd(), 'storage', 'screenshots');

if (!fs.existsSync(VIDEOS_DIR)) {
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
}
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

/**
 * Automate Facebook Reel posting qua Meta Business Suite Reels Composer:
 * 1. Mở https://business.facebook.com/latest/reels_composer
 * 2. Click [role="button"]:has-text("Add Video") để mở file uploader
 * 3. Điền nội dung vào [contenteditable="true"][aria-label="Write into the dialogue box to include text with your post."] kèm hashtag ID trong DB
 * 4. Chờ [role="button"]:has-text("Next") và click
 * 5. Chờ element li[tabindex="-1"] xuất hiện, click random 1 element li[tabindex="-1"] để thêm nhạc
 * 6. Click near left / start edge của div has-text("Original audio volume") để tắt âm gốc
 * 7. Click [role="button"]:has-text("Next")
 * 8. Click vào input[type="radio"][value="false"]
 * 9. Chờ input có placeholder="Search locations" xuất hiện, nhập target country, chờ 2s, ấn Enter
 * 10. Click [role="button"]:has-text("Save")
 * 11. Click [role="button"]:has-text("Share")
 * 12. Chờ 5s nếu có [role="button"]:has-text("Done") thì click
 * 13. Vào https://business.facebook.com/latest/posts/published_posts/ tìm ID tại ô Search by ID or caption, lấy reel ID từ [aria-label*="Select item with id"]
 */
export async function uploadFacebookReel(
  options: PostReelOptions
): Promise<PostReelResult> {
  const {
    filePath,
    content = '',
    comment = '',
    useOriginalAudio = false,
    headless: requestedHeadless = false,
    onProgress,
    keepOpen = false,
  } = options;
  const headless = resolveHeadless(requestedHeadless);

  const idTag = options.reelId ? options.reelId.replace(/[^a-zA-Z0-9_-]/g, '_') : 'standalone';
  const timestamp = Date.now();
  const screenshotFileName = `reel_error_${idTag}_${timestamp}.png`;
  const screenshotFullPath = path.join(SCREENSHOTS_DIR, screenshotFileName);
  const videoFileName = `reel_${idTag}_${timestamp}.webm`;

  const notify = (msg: string, level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS' = 'INFO') => {
    console.log(`[Reel Automation] ${msg}`);
    try {
      logActivity(level, 'POST_REEL', msg);
    } catch {
      // Ignore DB errors if running in standalone script
    }
    if (onProgress) onProgress(msg);
  };

  // 1. Validate file
  if (!filePath || typeof filePath !== 'string') {
    const errorMsg = 'Đường dẫn file video không hợp lệ.';
    notify(errorMsg, 'ERROR');
    return { success: false, message: errorMsg, filePath: '' };
  }

  const resolvedPath = path.resolve(filePath);
  if (!fs.existsSync(resolvedPath)) {
    const errorMsg = `File không tồn tại trên hệ thống: ${resolvedPath}`;
    notify(errorMsg, 'ERROR');
    return { success: false, message: errorMsg, filePath: resolvedPath, error: errorMsg };
  }

  const stat = fs.statSync(resolvedPath);
  if (!stat.isFile()) {
    const errorMsg = `Đường dẫn không phải là file: ${resolvedPath}`;
    notify(errorMsg, 'ERROR');
    return { success: false, message: errorMsg, filePath: resolvedPath, error: errorMsg };
  }

  notify(`Bắt đầu đăng Reel với file: ${resolvedPath} (${(stat.size / (1024 * 1024)).toFixed(2)} MB)`);

  if (!isSessionAvailable()) {
    notify(
      'Cảnh báo: Chưa tìm thấy session Facebook (storage/fb-session.json). Nếu chưa đăng nhập, vui lòng chạy "pnpm fb:login" trước.',
      'WARN'
    );
  }

  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let isStandaloneBrowser = false;
  let browser: any = null;
  let video: any = null;

  try {
    notify('Khởi chạy trình duyệt Playwright Chromium...');
    const launchArgs = getChromiumLaunchArgs(['--disable-notifications']);

    try {
      cleanStaleChromeLocks(getUserDataDir());
      // Try launching with persistent context profile
      context = await chromium.launchPersistentContext(getUserDataDir(), {
        headless,
        viewport: { width: 1366, height: 850 },
        recordVideo: {
          dir: VIDEOS_DIR,
          size: { width: 1366, height: 850 },
        },
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        args: launchArgs,
        permissions: ['clipboard-read', 'clipboard-write'],
      });
    } catch (err: any) {
      notify(`Không thể dùng persistent context (${err.message}). Chuyển sang launch thông thường...`, 'WARN');
      browser = await chromium.launch({
        headless,
        args: launchArgs,
      });
      isStandaloneBrowser = true;
      const sessionPath = getSessionPath();
      const storageState = fs.existsSync(sessionPath) ? sessionPath : undefined;
      context = await browser.newContext({
        viewport: { width: 1366, height: 850 },
        recordVideo: {
          dir: VIDEOS_DIR,
          size: { width: 1366, height: 850 },
        },
        storageState,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        permissions: ['clipboard-read', 'clipboard-write'],
      });
    }

    if (!context) {
      throw new Error('Không thể khởi tạo browser context.');
    }

    // Inject cookies from fb-session.json if available
    await injectSessionCookies(context);

    page = context.pages().length > 0 ? context.pages()[0] : await context.newPage();
    video = page.video();

    const dbId = options.reelId || `reel_${Date.now()}`;

    // Step 2: Open Reels Composer URL (https://business.facebook.com/latest/reels_composer)
    const reelsComposerUrl = withFbAssetId(FB_REELS_COMPOSER_URL);
    notify(`Đang mở: ${reelsComposerUrl}`);
    await page.goto(reelsComposerUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForTimeout(3000);

    // Check if redirected to login
    if (page.url().includes('login') || page.url().includes('checkpoint')) {
      notify('Facebook yêu cầu đăng nhập. Vui lòng đăng nhập tài khoản trên cửa sổ trình duyệt...', 'WARN');
      if (!headless) {
        await page.waitForURL((url) => !url.toString().includes('login'), { timeout: 120000 }).catch(() => { });
        await page.waitForTimeout(3000);
      }
    }

    await dismissBlockingPagePopups(page);

    const editor = page.locator(
      '[contenteditable="true"][aria-label="Write into the dialogue box to include text with your post."], [contenteditable="true"][aria-label*="dialogue box" i], [contenteditable="true"]'
    ).first();
    await editor.waitFor({ state: 'visible', timeout: 45000 });
    await editor.click();

    // Step 3: click [role="button"]:has-text("Add Video") để mở file uploader
    notify('Đang tìm nút [role="button"]:has-text("Add Video") để mở file uploader...');
    const addVideoBtn = page.locator(
      '[role="button"]:has-text("Add Video"), [role="button"]:has-text("Add video"), [role="button"]:has-text("Thêm video")'
    ).first();
    await addVideoBtn.waitFor({ state: 'visible', timeout: 35000 });

    notify(`Kích hoạt file chooser để nạp video: ${resolvedPath}...`);
    const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 30000 });
    await addVideoBtn.click();
    let fileChooser;
    try {
      fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(resolvedPath);
      notify('Đã nạp file video thành công qua file chooser!', 'SUCCESS');
    } catch (fcErr: any) {
      notify(`Không bắt được sự kiện filechooser (${fcErr.message}), thử nạp trực tiếp qua input[type="file"]...`, 'WARN');
      const fileInput = page.locator('input[type="file"]').first();
      if ((await fileInput.count()) > 0) {
        await fileInput.setInputFiles(resolvedPath).catch(() => { });
      }
    }
    await page.waitForTimeout(3000);

    // Step 4: điền nội dung vào selector [contenteditable="true"][aria-label="Write into the dialogue box to include text with your post."], nhớ thêm 1 hashtag là ID trong DB
    notify('Đang tìm ô nhập nội dung [contenteditable="true"][aria-label="Write into the dialogue box to include text with your post."]...');


    const finalContent = replaceDateWildcards(content);
    const hashtag = `#${dbId}`;
    let postText = finalContent ? finalContent.trim() : '';
    if (!postText.includes(hashtag)) {
      if (!postText) {
        postText = hashtag;
      } else if (/#[^\s#]+\s*$/.test(postText)) {
        // Nếu caption đã kết thúc bằng dòng hashtag, nối thẳng vào cùng dòng để Facebook không ẩn/cắt sau \n\n
        postText = `${postText} ${hashtag}`;
      } else {
        postText = `${postText}\n\n${hashtag}`;
      }
    }

    notify(`Đang nhập nội dung bài viết vào editor (kèm hashtag ID: ${hashtag})...`);
    await editor.click();
    await page.waitForTimeout(500);
    await page.keyboard.insertText(postText);
    await page.waitForTimeout(1000);
    // Đóng gợi ý mentions/hashtags nếu xuất hiện
    await page.keyboard.press('Escape').catch(() => { });
    await page.waitForTimeout(400);

    // Xác nhận chắc chắn hashtag ID đã có mặt trong editor (phòng trường hợp Meta reset focus lúc đang upload video)
    const editorTextAfterInput = await editor.innerText().catch(() => '');
    if (!editorTextAfterInput.includes(hashtag)) {
      notify(`Phát hiện hashtag ${hashtag} chưa xuất hiện trong editor, đang nhập bổ sung...`, 'WARN');
      await editor.click();
      await page.waitForTimeout(400);
      await page.keyboard.press('End').catch(() => { });
      await page.keyboard.insertText(editorTextAfterInput.trim() ? ` ${hashtag}` : postText);
      await page.waitForTimeout(600);
      await page.keyboard.press('Escape').catch(() => { });
      await page.waitForTimeout(300);
    }

    // Step 5: Chờ nút Next khả dụng và chuyển chắc chắn từ bước Create sang bước Edit
    notify('Đang chờ nút [role="button"]:has-text("Next")...');
    const nextBtnLocator = page.locator('[role="button"]:has-text("Next"), [role="button"]:has-text("Tiếp")');
    await nextBtnLocator.last().waitFor({ state: 'visible', timeout: 45000 });

    const musicListItems = page.locator('li[tabindex="-1"]');
    const origAudioLabel = page.getByText(/Original audio volume|Âm thanh gốc/i).first();

    notify('Video đang tải lên hoặc xử lý, chờ chuyển sang màn hình Edit (chọn nhạc)...');
    let reachedEditStep = false;
    for (let nextAttempt = 1; nextAttempt <= 10; nextAttempt++) {
      // Kiểm tra xem đã sang màn hình Edit (có danh sách nhạc hoặc Original audio volume) chưa
      const hasMusicNow = await musicListItems.first().isVisible({ timeout: 1000 }).catch(() => false);
      const hasOrigAudioNow = await origAudioLabel.isVisible({ timeout: 500 }).catch(() => false);
      if (hasMusicNow || hasOrigAudioNow) {
        reachedEditStep = true;
        break;
      }

      const nextBtn = nextBtnLocator.last();
      const isDisabled = await nextBtn
        .evaluate((el) => el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'))
        .catch(() => true);

      if (isDisabled) {
        notify(`Nút Next vẫn đang bị khóa (video đang xử lý, lần kiểm tra ${nextAttempt}/10)...`);
        await page.waitForTimeout(5000);
        continue;
      }

      notify(`Thực hiện click nút Next bước 1 (lần ${nextAttempt}/10)...`);
      await nextBtn.scrollIntoViewIfNeeded().catch(() => { });
      await nextBtn.click().catch(async () => {
        await nextBtn.click({ force: true }).catch(() => { });
      });

      // Chờ màn hình Edit (danh sách nhạc) xuất hiện
      const appeared = await Promise.race([
        musicListItems.first().waitFor({ state: 'visible', timeout: 7000 }).then(() => true).catch(() => false),
        origAudioLabel.waitFor({ state: 'visible', timeout: 7000 }).then(() => true).catch(() => false),
      ]);

      if (appeared) {
        reachedEditStep = true;
        break;
      }

      notify(`Chưa thấy màn hình Edit sau khi click Next (lần ${nextAttempt}/10), chờ 3 giây rồi thử lại...`, 'WARN');
      await page.waitForTimeout(3000);
    }

    if (!reachedEditStep) {
      throw new Error('Không thể chuyển từ bước Create sang bước Edit sau 10 lần click Next (video có thể vẫn đang xử lý hoặc giao diện Meta thay đổi).');
    }

    if (useOriginalAudio) {
      notify('Chế độ Âm thanh gốc: Bỏ qua chọn nhạc nền Facebook, giữ nguyên 100% âm thanh gốc của video.', 'INFO');
    } else {
      // Step 6: chờ có element li[tabindex="-1"] thì click random 1 element để thêm nhạc
      notify('Đang chờ danh sách nhạc li[tabindex="-1"] hiển thị...');
      await musicListItems.first().waitFor({ state: 'visible', timeout: 10000 }).catch(() => { });
      const musicCount = await musicListItems.count();

      notify(`Tìm thấy ${musicCount} element li[tabindex="-1"]. Đang click random 1 bài nhạc...`);
      let musicSelected = false;
      if (musicCount > 0) {
        const randomIndex = Math.floor(Math.random() * Math.min(musicCount, 6));
        const chosenMusic = musicListItems.nth(randomIndex);
        await chosenMusic.scrollIntoViewIfNeeded().catch(() => { });
        await chosenMusic.click({ force: true });
        musicSelected = true;
        notify(`Đã click random bài nhạc vị trí số ${randomIndex + 1}/${musicCount} (tổng ${musicCount}, li[tabindex="-1"]).`, 'SUCCESS');
        await page.waitForTimeout(2000);
      } else {
        notify('Không tìm thấy danh sách nhạc gợi ý trên bước Edit, giữ nguyên âm thanh gốc của video.', 'WARN');
      }

      // Step 7: Tìm ĐÚNG thanh trượt của "Original audio volume" / "Âm thanh gốc" (không lấy nhầm slider đầu trang) và kéo về 0%
      if (musicSelected) {
        notify('Đang tìm thanh trượt "Original audio volume" / "Âm thanh gốc" để tắt âm gốc...');
        const origAudioVisible = await origAudioLabel.waitFor({ state: 'visible', timeout: 15000 }).then(() => true).catch(() => false);
        if (origAudioVisible) {
          await origAudioLabel.scrollIntoViewIfNeeded().catch(() => { });
          await page.waitForTimeout(300);

          // Đi ngược từ chính text label "Original audio volume" lên ancestor nhỏ nhất chứa đúng 1 slider (._7wdw / [role="slider"] / input[type="range"])
          const sliderInfo = await origAudioLabel.evaluate((labelEl) => {
            const sliderSel = '._7wdw, [role="slider"], input[type="range"]';
            let cur: HTMLElement | null = labelEl as HTMLElement;
            let matchedSlider: HTMLElement | null = null;
            let matchedRoleSlider: HTMLElement | null = null;

            for (let depth = 0; depth < 8 && cur; depth++) {
              const trackCandidates = Array.from(cur.querySelectorAll<HTMLElement>('._7wdw'));
              const ariaCandidates = Array.from(cur.querySelectorAll<HTMLElement>('[role="slider"], input[type="range"]'));

              if (trackCandidates.length === 1) {
                matchedSlider = trackCandidates[0];
                matchedRoleSlider = ariaCandidates[0] || null;
                break;
              }
              if (ariaCandidates.length === 1) {
                matchedSlider = trackCandidates[0] || ariaCandidates[0];
                matchedRoleSlider = ariaCandidates[0];
                break;
              }
              // Nếu có nhiều hơn 1 slider (đã leo quá cao tới container chứa cả 2 thanh âm lượng), chọn slider gần phía dưới label nhất
              if (trackCandidates.length > 1 || ariaCandidates.length > 1) {
                const labelRect = (labelEl as HTMLElement).getBoundingClientRect();
                const pool = trackCandidates.length > 0 ? trackCandidates : ariaCandidates;
                const sorted = pool
                  .map((el) => ({ el, r: el.getBoundingClientRect() }))
                  .filter((item) => item.r.width > 20 && item.r.top >= labelRect.top - 10)
                  .sort((a, b) => Math.abs(a.r.top - labelRect.bottom) - Math.abs(b.r.top - labelRect.bottom));
                if (sorted.length > 0) {
                  matchedSlider = sorted[0].el;
                  matchedRoleSlider = ariaCandidates.find((a) => matchedSlider!.contains(a) || a.contains(matchedSlider!)) || null;
                }
                break;
              }
              cur = cur.parentElement;
            }

            if (!matchedSlider) return null;
            const r = matchedSlider.getBoundingClientRect();
            const beforeVal =
              matchedRoleSlider?.getAttribute('aria-valuenow') ??
              (matchedRoleSlider as HTMLInputElement | null)?.value ??
              null;
            return {
              x: r.x,
              y: r.y,
              width: r.width,
              height: r.height,
              beforeVal,
            };
          }).catch(() => null);

          if (sliderInfo && sliderInfo.width > 10) {
            const midY = sliderInfo.y + sliderInfo.height / 2;
            const rightStartX = sliderInfo.x + Math.max(10, sliderInfo.width * 0.75);
            const leftEndX = sliderInfo.x + 1;

            // 1) Click trực tiếp sát mép trái thanh trượt
            await page.mouse.click(leftEndX, midY);
            await page.waitForTimeout(250);

            // 2) Kéo chuột từ phải sang tận mép trái (vượt nhẹ sang trái -6px để đảm bảo chạm mốc 0% trên Meta slider)
            await page.mouse.move(rightStartX, midY);
            await page.mouse.down();
            await page.mouse.move(sliderInfo.x + sliderInfo.width * 0.3, midY, { steps: 5 });
            await page.mouse.move(sliderInfo.x - 6, midY, { steps: 6 });
            await page.mouse.up();
            await page.waitForTimeout(300);

            // 3) Nếu slider hỗ trợ bàn phím ([role="slider"] / input[type="range"]), nhấn phím Home để ép về 0
            await page.keyboard.press('Home').catch(() => { });
            await page.waitForTimeout(300);

            // Đọc lại giá trị sau khi kéo để log đối soát
            const afterVal = await origAudioLabel.evaluate((labelEl) => {
              let cur: HTMLElement | null = labelEl as HTMLElement;
              for (let depth = 0; depth < 8 && cur; depth++) {
                const aria = cur.querySelector<HTMLElement>('[role="slider"], input[type="range"]');
                if (aria) {
                  return aria.getAttribute('aria-valuenow') ?? (aria as HTMLInputElement).value ?? null;
                }
                cur = cur.parentElement;
              }
              return null;
            }).catch(() => null);

            notify(
              `Đã kéo thanh "Original audio volume" về 0% (box: ${JSON.stringify({ x: Math.round(sliderInfo.x), y: Math.round(sliderInfo.y), w: Math.round(sliderInfo.width), h: Math.round(sliderInfo.height) })}, val: ${sliderInfo.beforeVal ?? '?'} -> ${afterVal ?? '?'}).`,
              'SUCCESS'
            );
          } else {
            notify('Tìm thấy nhãn "Original audio volume" nhưng không xác định được tọa độ thanh trượt để kéo về 0%.', 'WARN');
          }
          await page.waitForTimeout(1200);
        } else {
          notify('Không thấy thanh trượt "Original audio volume" sau khi chọn nhạc, tiếp tục sang bước Share.', 'WARN');
        }
      }
    }

    // Step 8: Click [role="button"]:has-text("Next")
    notify('Click [role="button"]:has-text("Next") sang bước tiếp theo...');
    const nextBtn2 = nextBtnLocator.last();
    await nextBtn2.waitFor({ state: 'visible', timeout: 20000 });
    await nextBtn2.click().catch(async () => {
      await nextBtn2.click({ force: true });
    });
    notify('Đã click Next sang màn hình Share / Cài đặt chia sẻ.');
    await page.waitForTimeout(2500);

    // Step 9: click vào input[type="radio"][value="false"]
    notify('Đang tìm và click vào input[type="radio"][value="false"]...');
    const radioFalse = page.locator('input[type="radio"][value="false"]').last();
    await radioFalse.waitFor({ state: 'attached', timeout: 25000 });
    await radioFalse.scrollIntoViewIfNeeded().catch(() => { });
    await radioFalse.click({ force: true });
    notify('Đã click input[type="radio"][value="false"].', 'SUCCESS');
    await page.waitForTimeout(1500);

    // Step 10: chờ input có placeholder="Search locations" xuất hiện, thì nhập target country vào, xong chờ 2 giây, ấn enter
    notify('Chờ input có placeholder="Search locations" xuất hiện...');
    const searchLocationInput = page.locator(
      'input[aria-label="Locations"]'
    ).first();
    await searchLocationInput.waitFor({ state: 'visible', timeout: 25000 });

    const mapCountries: Record<string, string> = {
      'US': 'United States',
      'GB': 'United Kingdom',
      'SG': 'Singapore',
      'JP': 'Japan',
      'IN': 'India',
      'VN': 'Vietnam',
      'CA': 'Canada',
      'AU': 'Australia',
      'DE': 'Germany',
      'FR': 'France',
      'KR': 'South Korea',
    };
    const targetCountry = (options.geo && mapCountries[options.geo.toUpperCase()])
      ? mapCountries[options.geo.toUpperCase()]
      : (options.geo || 'United States');

    notify(`Nhập target country: "${targetCountry}" vào Search locations...`);
    await searchLocationInput.click();
    await page.keyboard.type(targetCountry, { delay: 50 });
    notify('Chờ 2 giây...');
    await page.waitForTimeout(2000);
    //role="heading"
    const countryBtn = page.locator(`[role="heading"]:has-text("${targetCountry}")`).first();
    if (await countryBtn.isVisible({ timeout: 10000 }).catch(() => false)) {
      await countryBtn.click();
      await page.waitForTimeout(2000);
    }

    // Step 11: click [role="button"]:has-text("Save")
    notify('Đang kiểm tra và click [role="button"]:has-text("Save")...');
    const saveBtn = page.locator('[role="dialog"] [role="button"]:has-text("Save"), [role="dialog"] [role="button"]:has-text("Lưu")').first();
    if (await saveBtn.isVisible({ timeout: 10000 }).catch(() => false)) {
      await saveBtn.click();
      notify('Đã click nút Save vị trí.', 'SUCCESS');
      await page.waitForTimeout(2000);
    }

    // Step 12: click [role="button"]:has-text("Share")
    notify('Đang tìm và click [role="button"]:has-text("Share")...');
    const shareBtn = page.locator('[role="button"]:has-text("Share"), [role="button"]:has-text("Chia sẻ")').last();
    await shareBtn.waitFor({ state: 'visible', timeout: 25000 });
    await shareBtn.click();
    notify('Đã click nút Share để xuất bản Reel!', 'SUCCESS');

    // Step 13: chờ 5s nếu có [role="button"]:has-text("Done"), thì click vào nó
    notify('Chờ 5 giây kiểm tra nút [role="button"]:has-text("Done")...');
    await page.waitForTimeout(5000);
    const doneBtn = page.locator('[role="button"]:has-text("Done"), [role="button"]:has-text("Xong")').first();
    if (await doneBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
      await doneBtn.click();
      notify('Đã click nút Done.', 'SUCCESS');
    }

    await page.waitForTimeout(15000);

    // Step 14: sau đó vào https://business.facebook.com/latest/posts/published_posts/ gõ ID vào thanh search có placeholder="Search by ID or caption", chờ 2s, sau đó lấy value của attribute aria-label của element [aria-label*="Select item with id"], reel id chính là value đó split(" ").at(-1)
    const publishedPostsUrl = withFbAssetId(FB_PUBLISHED_POSTS_URL);
    notify(`Điều hướng sang ${publishedPostsUrl} để lấy Reel ID...`);
    await page.goto(publishedPostsUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    });
    await page.waitForTimeout(3000);

    let extractedReelId: string | undefined;
    let reelUrl: string | undefined;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        if (attempt > 0) {
          notify(`Tải lại trang Published Posts trước lần tìm thứ ${attempt + 1}/5...`);
          await page.goto(publishedPostsUrl, {
            waitUntil: 'domcontentloaded',
            timeout: 45000,
          }).catch(() => { });
          await page.waitForTimeout(3000);
        }
        notify(`Tìm kiếm bài viết với ID "${dbId}" trên Published Posts (lần ${attempt + 1}/5)...`);
        const searchPostInput = page.locator(
          'input[placeholder="Search by ID or caption"], input[placeholder*="Search by ID or caption" i]'
        ).first();
        await searchPostInput.waitFor({ state: 'visible', timeout: 20000 });
        await searchPostInput.click();
        await searchPostInput.fill('');
        await searchPostInput.fill(dbId);
        await page.keyboard.press('Enter').catch(() => { });

        notify('Đã gõ ID vào ô search, chờ 2 giây...');
        await page.waitForTimeout(2000);

        const selectItemEl = page.locator('[aria-label*="Select item with id"]').first();
        if (await selectItemEl.isVisible({ timeout: 6000 }).catch(() => false)) {
          const ariaLabelVal = await selectItemEl.getAttribute('aria-label');
          if (ariaLabelVal) {
            const parts = ariaLabelVal.trim().split(' ');
            extractedReelId = parts.at(-1) || parts[parts.length - 1];
            notify(`Đã lấy giá trị aria-label="${ariaLabelVal}" -> Reel ID: ${extractedReelId}`, 'SUCCESS');
            if (extractedReelId) {
              reelUrl = `https://www.facebook.com/${extractedReelId}`;
              break;
            }
          }
        } else {
          notify('Chưa tìm thấy [aria-label*="Select item with id"], chờ thêm 5 giây và thử lại...');
          await page.waitForTimeout(5000);
        }
      } catch (searchErr: any) {
        notify(`Lỗi khi tìm kiếm bài đăng trên published_posts: ${searchErr.message}`, 'WARN');
        await page.waitForTimeout(3000);
      }
    }

    if (!reelUrl) {
      notify(`Chưa lấy được Reel ID từ Published Posts sau 5 lần tìm kiếm. Sử dụng ID DB: ${dbId}`, 'WARN');
    }

    // Bước 15: Tự động bình luận (Auto-comment) vào Reel nếu có nội dung bình luận
    let commentSuccess = false;
    const finalComment = comment ? replaceDateWildcards(comment).trim() : '';

    if (finalComment && reelUrl && page && !page.isClosed()) {
      notify(`Bắt đầu quy trình tự động bình luận (Auto-comment) cho Reel: ${reelUrl}`);
      try {
        // Nếu trang hiện tại chưa phải là reelUrl thì điều hướng tới reelUrl
        if (!page.url().includes(reelUrl.replace(/^https?:\/\/(www\.)?facebook\.com/, ''))) {
          await page.goto(reelUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
          await page.waitForTimeout(3000);
        }

        // Lưu URL sau redirect nếu từ link share sang link reel trực tiếp
        if (page.url() && page.url().includes('/reel/')) {
          reelUrl = page.url();
        }

        // Chờ nếu video đang xử lý ("This content isn't available right now")
        for (let attempt = 0; attempt < 4; attempt++) {
          const notAvailable = await page.locator('text="This content isn\'t available right now", text="Nội dung này hiện không khả dụng"').isVisible({ timeout: 1500 }).catch(() => false);
          if (!notAvailable) break;
          notify(`Reel đang được Facebook xử lý nền, đợi thêm 10s (lần ${attempt + 1}/4)...`);
          await page.waitForTimeout(10000);
          await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => { });
        }

        // Gửi các bình luận qua hàm dùng chung
        const commentResult = await postCommentsOnFacebookPage(page, finalComment, notify);
        commentSuccess = commentResult.success;
      } catch (cmErr: any) {
        notify(`Lỗi trong quá trình tự động bình luận Reel: ${cmErr.message}`, 'WARN');
      }
    } else if (finalComment && !reelUrl) {
      notify('Không thể tự động bình luận vì chưa xác định được link Reel công khai.', 'WARN');
    }

    // Save ONLY Facebook session state to keep cookies fresh without leaking Google/YouTube cookies
    try {
      if (context) {
        await saveFacebookSessionState(context);
      }
    } catch {
      // Ignore
    }

    let savedSuccessVideoFileName: string | undefined = undefined;

    if (keepOpen && !headless) {
      notify('Giữ trình duyệt mở để bạn theo dõi trạng thái hoàn tất của Reel...');
    } else {
      // Đóng page để hoàn thành ghi video
      if (page && !page.isClosed()) {
        await page.close().catch(() => { });
      }

      const isDevMode = isDeveloperMode();

      // Khi bật developer mode: lưu lại toàn bộ video quá trình đăng Reel thành công
      // Khi chưa bật: xóa video tạm để tiết kiệm dung lượng ổ cứng
      if (video) {
        try {
          if (isDevMode) {
            const finalVideoPath = path.join(VIDEOS_DIR, videoFileName);
            await video.saveAs(finalVideoPath);
            savedSuccessVideoFileName = videoFileName;
            notify(`[Dev Mode] Đã lưu video quá trình đăng Reel thành công: ${videoFileName}`, 'SUCCESS');
          } else {
            await video.delete().catch(() => { });
          }
        } catch { }
      }
    }

    return {
      success: true,
      message: reelUrl
        ? `Đã xuất bản Reel Facebook thành công! Link: ${reelUrl}`
        : 'Đã xuất bản Reel Facebook thành công!',
      filePath: resolvedPath,
      reelUrl,
      commentSuccess,
      debugVideoPath: savedSuccessVideoFileName,
    };
  } catch (error: any) {
    const errMsg = error?.message || String(error);
    notify(`Lỗi trong quá trình đăng Reel: ${errMsg}`, 'ERROR');

    let savedScreenshotFileName: string | undefined = undefined;
    let savedVideoFileName: string | undefined = undefined;

    // Chụp ảnh màn hình lỗi
    if (page && !page.isClosed()) {
      try {
        await page.screenshot({ path: screenshotFullPath, fullPage: false }).catch(() => { });
        savedScreenshotFileName = screenshotFileName;
        notify(`Đã lưu ảnh chụp màn hình lỗi tại: ${screenshotFileName}`);
      } catch (sErr: any) {
        notify(`Không thể chụp ảnh màn hình lỗi: ${sErr.message}`, 'WARN');
      }

      // Đóng page để Playwright kết thúc luồng ghi video
      await page.close().catch(() => { });
    }

    // Lưu video quay lại toàn bộ quá trình lỗi để debug (hỗ trợ tự khôi phục file .webm nếu browser đã bị đóng đột ngột)
    if (video) {
      const recovered = await savePlaywrightDebugVideo(video, VIDEOS_DIR, videoFileName, timestamp);
      if (recovered) {
        savedVideoFileName = recovered;
        notify(`[Video Debug] Đã lưu video quá trình đăng Reel lỗi: ${recovered}`, 'SUCCESS');
      } else {
        notify(`Không thể lưu video debug Facebook Reel.`, 'WARN');
      }
    }

    return {
      success: false,
      message: `Đăng Reel thất bại: ${errMsg}`,
      filePath: resolvedPath,
      error: errMsg,
      screenshotPath: savedScreenshotFileName,
      debugVideoPath: savedVideoFileName,
    };
  } finally {
    if (!keepOpen) {
      if (page && !page.isClosed()) await page.close().catch(() => { });
      if (context) await context.close().catch(() => { });
      if (isStandaloneBrowser && browser) await browser.close().catch(() => { });
    }
  }
}

/**
 * Bình luận trực tiếp lên một Reel Facebook đã xuất bản (hỗ trợ cả link share, link reel, và link insights)
 */
/**
 * Helper dùng chung để đăng danh sách bình luận (phân cách bởi dấu |) lên trang Facebook Reel
 */
export async function postCommentsOnFacebookPage(
  page: Page,
  rawComment: string,
  notify: (msg: string, level?: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS') => void = () => { }
): Promise<{ success: boolean; sentCount: number; total: number; error?: string }> {
  const finalComment = replaceDateWildcards(rawComment).trim();
  const commentItems = finalComment
    .split('|')
    .map((c) => c.trim())
    .filter(Boolean)
    .reverse();

  if (commentItems.length === 0) {
    return { success: true, sentCount: 0, total: 0 };
  }

  const commentBoxSelectors = [
    'div[contenteditable="true"][role="textbox"]',
    'div[aria-label*="Comment as" i]',
    'div[aria-label*="Bình luận dưới tên" i]',
    'div[aria-label*="Write a comment" i]',
    'div[aria-label*="Viết bình luận" i]',
    'div[contenteditable="true"]',
  ].join(', ');

  const commentIconSelectors = [
    '[aria-label="Comment" i][role="button"]',
    '[aria-label="Comments" i][role="button"]',
    '[aria-label*="Comment" i][role="button"]',
    '[aria-label="Bình luận" i][role="button"]',
    '[aria-label*="Bình luận" i][role="button"]',
    '[aria-label="Comment" i]',
    '[aria-label="Comments" i]',
    '[aria-label*="Comment" i]',
    '[aria-label="Bình luận" i]',
    '[aria-label*="Bình luận" i]',
  ].join(', ');

  notify(`Bắt đầu đăng ${commentItems.length} bình luận lên Facebook Reel...`);
  let sentCount = 0;

  for (let i = 0; i < commentItems.length; i++) {
    const itemComment = commentItems[i];
    notify(`Đang nhập bình luận Facebook (${i + 1}/${commentItems.length}): "${itemComment}"...`);

    let commentBox = page.locator(commentBoxSelectors).first();
    if (!(await commentBox.isVisible({ timeout: 4000 }).catch(() => false))) {
      const commentIcon = page.locator(commentIconSelectors).first();
      if (await commentIcon.isVisible({ timeout: 2000 }).catch(() => false)) {
        await commentIcon.click();
        await page.waitForTimeout(1500);
      }
      commentBox = page.locator(commentBoxSelectors).first();
    }

    if (await commentBox.isVisible({ timeout: 5000 }).catch(() => false)) {
      await commentBox.scrollIntoViewIfNeeded().catch(() => { });
      await commentBox.click();
      await page.waitForTimeout(600);
      await page.keyboard.insertText(itemComment);
      await page.waitForTimeout(1500);

      const postCommentBtn = page.locator('[aria-label="Post comment" i], [aria-label="Đăng bình luận" i]').first();
      if (await postCommentBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        notify(`Bấm nút gửi bình luận (${i + 1}/${commentItems.length})...`);
        await postCommentBtn.click();
      } else {
        notify(`Gửi bình luận (${i + 1}/${commentItems.length}) bằng phím Enter...`);
        await page.keyboard.press('Enter');
      }
      await page.waitForTimeout(3500);
      sentCount++;
      notify(`Đã gửi bình luận (${i + 1}/${commentItems.length}) thành công!`, 'SUCCESS');

      if (i < commentItems.length - 1) {
        await page.waitForTimeout(2000);
      }
    } else {
      notify(`Không tìm thấy ô nhập bình luận Facebook cho phần ${i + 1}.`, 'WARN');
    }
  }

  if (sentCount > 0) {
    notify(`Đã tự động gửi ${sentCount}/${commentItems.length} bình luận thành công cho Reel!`, 'SUCCESS');
    return { success: true, sentCount, total: commentItems.length };
  } else {
    return {
      success: false,
      sentCount: 0,
      total: commentItems.length,
      error: 'Không tìm thấy ô nhập bình luận trên giao diện Reel.',
    };
  }
}

export async function commentFacebookReelOnly(options: {
  reelUrl: string;
  comment: string;
  headless?: boolean;
  onProgress?: (message: string) => void;
}): Promise<{ success: boolean; realReelUrl?: string; error?: string }> {
  const { reelUrl, comment, headless: requestedHeadless = false, onProgress } = options;
  const headless = resolveHeadless(requestedHeadless);

  const notify = (msg: string, level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS' = 'INFO') => {
    console.log(`[Reel Comment] ${msg}`);
    try {
      logActivity(level, 'COMMENT', msg);
    } catch { }
    if (onProgress) onProgress(msg);
  };

  const finalComment = replaceDateWildcards(comment).trim();
  if (!finalComment) {
    return { success: false, error: 'Nội dung bình luận không được để trống.' };
  }

  let resolvedUrl = (reelUrl || '').trim();
  let publicReelUrl: string | undefined;

  if (!resolvedUrl) {
    return { success: false, error: 'Không có đường dẫn Reel hợp lệ để bình luận.' };
  }

  notify(`Bắt đầu bình luận lên Reel: ${resolvedUrl}`);

  let context: BrowserContext | null = null;
  let page: Page | null = null;
  let browser: any = null;
  let isStandaloneBrowser = false;

  try {
    const launchArgs = getChromiumLaunchArgs(['--disable-notifications']);
    try {
      cleanStaleChromeLocks(getUserDataDir());
      context = await chromium.launchPersistentContext(getUserDataDir(), {
        headless,
        viewport: { width: 1366, height: 850 },
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        args: launchArgs,
        permissions: ['clipboard-read', 'clipboard-write'],
      });
    } catch {
      browser = await chromium.launch({ headless, args: launchArgs });
      isStandaloneBrowser = true;
      const sessionPath = getSessionPath();
      const storageState = fs.existsSync(sessionPath) ? sessionPath : undefined;
      context = await browser.newContext({
        viewport: { width: 1366, height: 850 },
        storageState,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        permissions: ['clipboard-read', 'clipboard-write'],
      });
    }

    if (!context) throw new Error('Không thể khởi tạo browser context.');
    await injectSessionCookies(context);

    page = context.pages().length > 0 ? context.pages()[0] : await context.newPage();
    await dismissBlockingPagePopups(page);

    await page.addInitScript(() => {
      (window as any).__copiedReelUrl = '';
      if (navigator.clipboard) {
        const origWrite = navigator.clipboard.writeText;
        navigator.clipboard.writeText = function (text: string) {
          (window as any).__copiedReelUrl = text;
          return origWrite ? origWrite.apply(this, arguments as any) : Promise.resolve();
        };
      }
      const origExec = document.execCommand;
      document.execCommand = function (cmd: string) {
        if (cmd === 'copy') {
          const active = document.activeElement;
          if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
            const val = (active as any).value;
            if (val && typeof val === 'string' && val.includes('facebook.com')) {
              (window as any).__copiedReelUrl = val.trim();
            }
          }
        }
        return origExec ? origExec.apply(this, arguments as any) : true;
      };
    });

    notify(`Điều hướng đến: ${resolvedUrl}`);
    await page.goto(resolvedUrl, { waitUntil: 'domcontentloaded', timeout: 35000 });
    await page.waitForTimeout(3000);

    // Nếu đang ở trang Post Insights, thử lấy link chia sẻ công khai qua menu Actions
    if (page.url().includes('/content/insights')) {
      try {
        const actionBtn = page.locator('[aria-label*="Actions for this post" i], [aria-label*="Hành động cho bài viết" i]').first();
        if (await actionBtn.isVisible({ timeout: 3000 }).catch(() => false)) {
          await actionBtn.click();
          await page.waitForTimeout(800);

          const copyBtn = page.locator([
            '[role="menuitem"]:has-text("Copy link")',
            'div:has-text("Copy link")',
            '[role="button"]:has-text("Copy link")',
            '[role="menuitem"]:has-text("Sao chép liên kết")',
            'div:has-text("Sao chép liên kết")',
            '[role="button"]:has-text("Sao chép liên kết")'
          ].join(', ')).first();

          if (await copyBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
            await copyBtn.click();
            await page.waitForTimeout(800);

            const copied = await page.evaluate(async () => {
              try {
                return (await navigator.clipboard.readText()) || (window as any).__copiedReelUrl;
              } catch {
                return (window as any).__copiedReelUrl || null;
              }
            });

            if (copied && typeof copied === 'string' && copied.includes('facebook.com')) {
              publicReelUrl = copied.trim();
              notify(`Lấy được link Reel công khai từ Insights: ${publicReelUrl}`, 'INFO');
              // Điều hướng sang link Reel công khai
              await page.goto(publicReelUrl, { waitUntil: 'domcontentloaded', timeout: 35000 }).catch(() => { });
              await page.waitForTimeout(3000);
              if (page.url() && page.url().includes('/reel/')) {
                publicReelUrl = page.url();
              }
            }
          }
        }
      } catch { }
    } else if (page.url() && page.url().includes('/reel/')) {
      publicReelUrl = page.url();
    }

    // Chờ nếu video đang xử lý ("This content isn't available right now")
    for (let attempt = 0; attempt < 4; attempt++) {
      const notAvailable = await page.locator('text="This content isn\'t available right now", text="Nội dung này hiện không khả dụng"').isVisible({ timeout: 1500 }).catch(() => false);
      if (!notAvailable) break;
      notify(`Reel đang được Facebook xử lý nền, đợi thêm 10s (lần ${attempt + 1}/4)...`);
      await page.waitForTimeout(10000);
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 }).catch(() => { });
    }

    const commentResult = await postCommentsOnFacebookPage(page, finalComment, notify);
    if (!commentResult.success) {
      throw new Error(commentResult.error || 'Không tìm thấy ô nhập bình luận trên giao diện Reel.');
    }

    return { success: true, realReelUrl: publicReelUrl || page.url() || resolvedUrl };
  } catch (err: any) {
    const errorMsg = err?.message || String(err);
    notify(`Lỗi khi bình luận lên Reel: ${errorMsg}`, 'ERROR');
    return { success: false, error: errorMsg };
  } finally {
    if (page && !page.isClosed()) await page.close().catch(() => { });
    if (context) await context.close().catch(() => { });
    if (isStandaloneBrowser && browser) await browser.close().catch(() => { });
  }
}
