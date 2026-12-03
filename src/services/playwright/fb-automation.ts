import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import db, { logActivity, getSetting, resolveHeadless, isDeveloperMode } from '@/lib/db';
import { replaceDateWildcards } from '@/lib/date';
import { convertCommentLinks } from '@/lib/link-redirect';
import { triggerFinancialNewsRebuild } from '@/services/website-sync';
import { PostItem } from '@/types';
import { isSessionAvailable, getUserDataDir, injectSessionCookies, saveFacebookSessionState, getSessionPath, getChromiumLaunchArgs, cleanStaleChromeLocks } from './session';
import { checkDuplicatePublish, markTrendAsPublished } from '../dedup';
import { sendServerPushNotification } from '../notifications';

const SCREENSHOTS_DIR = path.join(process.cwd(), 'storage', 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

const VIDEOS_DIR = path.join(process.cwd(), 'storage', 'videos');
if (!fs.existsSync(VIDEOS_DIR)) {
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
}

export interface PublishResult {
  success: boolean;
  postId: string;
  fbPostUrl?: string;
  commentSuccess?: boolean;
  screenshotPath?: string;
  videoPath?: string;
  error?: string;
}

/**
 * Automatically handle Facebook "Your profiles & Pages" modal.
 * Triggered when switching profile or when Facebook prompts to choose identity.
 */
export async function handleProfileSwitcherModal(page: any, targetPageName?: string): Promise<boolean> {
  try {
    const dialogs = page.locator('div[role="dialog"]');
    const dialogCount = await dialogs.count();
    if (dialogCount === 0) return false;

    for (let i = 0; i < dialogCount; i++) {
      const dialog = dialogs.nth(i);
      if (!(await dialog.isVisible().catch(() => false))) continue;

      const dialogText = await dialog.innerText().catch(() => '');
      const isProfileSwitcher =
        dialogText.includes('Your profiles & Pages') ||
        dialogText.includes('Trang cá nhân & Trang của bạn') ||
        dialogText.includes('Switch to interact on this post') ||
        dialogText.includes('Chuyển để tương tác') ||
        dialogText.includes('Search profiles and Pages') ||
        dialogText.includes('Tìm kiếm trang cá nhân và Trang') ||
        dialogText.includes('Switch profile') ||
        dialogText.includes('Chuyển trang cá nhân');

      if (!isProfileSwitcher) continue;

      logActivity('INFO', 'AUTH', '[Bypass] Phát hiện modal "Your profiles & Pages". Đang xử lý...');

      const pageName = targetPageName || getSetting('fb_page_name', '') || 'Financial News';

      // 1. If target page is listed, click it to ensure active identity is the Fanpage
      if (pageName) {
        const pageOption = dialog.locator(
          `div[role="radio"]:has-text("${pageName}"), ` +
          `div[role="button"]:has-text("${pageName}"), ` +
          `div:has-text("${pageName}")`
        ).last();

        if ((await pageOption.count()) > 0 && (await pageOption.isVisible().catch(() => false))) {
          logActivity('INFO', 'AUTH', `[Bypass] Đang chọn "${pageName}" trong modal Profiles & Pages...`);
          await pageOption.click().catch(() => { });
          await page.waitForTimeout(2000);
        }
      }

      // 2. Close the modal by clicking the 'X' button or pressing Escape
      const closeButtons = dialog.locator(
        'div[aria-label="Close"], ' +
        'div[aria-label="Đóng"], ' +
        'button[aria-label*="Close"], ' +
        'button[aria-label*="Đóng"], ' +
        'div[role="button"][aria-label*="Close"], ' +
        'div[role="button"][aria-label*="Đóng"]'
      );

      if ((await closeButtons.count()) > 0 && (await closeButtons.first().isVisible().catch(() => false))) {
        logActivity('INFO', 'AUTH', '[Bypass] Bấm nút Đóng (X) trên modal "Your profiles & Pages"...');
        await closeButtons.first().click().catch(() => { });
      } else {
        logActivity('INFO', 'AUTH', '[Bypass] Nhấn Escape để đóng modal "Your profiles & Pages"...');
        await page.keyboard.press('Escape');
      }

      await page.waitForTimeout(1500);
      return true;
    }
  } catch (err: any) {
    logActivity('WARN', 'AUTH', `Lỗi khi xử lý modal Profiles & Pages: ${err.message}`);
  }
  return false;
}

/**
 * Automatically dismiss any blocking popups such as WhatsApp button upsell ("Make it easier to contact you"),
 * messaging button prompts, profile switcher dialogs, or audience review dialogs that prevent posting.
 */
export async function dismissBlockingPagePopups(page: any): Promise<boolean> {
  let dismissed = false;
  try {
    const notNowBtn = page.locator('div[aria-label="Not now"]').first();
    if (await notNowBtn.isVisible({ timeout: 1500 }).catch(() => false)) {
      logActivity('INFO', 'PUBLISH', `[Phát hiện popup] Đang click nút "Not now"...`);
      await notNowBtn.click();
      await page.waitForTimeout(1500);
      dismissed = true;
    } else {
      logActivity('INFO', 'PUBLISH', '[Bypass] Không tìm thấy nút "Not now"');
    }
  } catch (err: any) {
    logActivity('WARN', 'PUBLISH', `Lỗi xử lý popup: ${err.message}`);
  }

  return dismissed;
}

/**
 * Automatically handle Facebook Account Chooser / "Continue as [User]" / Remembered Profile splash screens
 */
async function handleAccountChooserOrLogin(
  page: any,
  context: any,
  targetUrl?: string
): Promise<boolean> {
  try {
    // 1. Check if Facebook cookie consent popup is present
    const cookieConsent = page
      .locator(
        'button:has-text("Allow all cookies"), ' +
        'button:has-text("Cho phép tất cả cookie"), ' +
        'button:has-text("Chấp nhận tất cả"), ' +
        'button:has-text("Allow essential and optional cookies"), ' +
        'button:has-text("Allow essential cookies"), ' +
        'div[role="button"]:has-text("Allow all cookies"), ' +
        'div[role="button"]:has-text("Cho phép tất cả cookie")'
      )
      .first();
    if ((await cookieConsent.count()) > 0 && (await cookieConsent.isVisible({ timeout: 1500 }).catch(() => false))) {
      logActivity('INFO', 'AUTH', '[Bypass] Bấm chấp nhận Cookie Facebook...');
      await cookieConsent.click().catch(() => { });
      await page.waitForTimeout(2000);
    }

    // 2. Check for Account Chooser / "Continue" button (as shown on VPS splash screen)
    const continueSelectors = [
      'button:has-text("Continue")',
      'button:has-text("Tiếp tục")',
      'div[role="button"]:has-text("Continue")',
      'div[role="button"]:has-text("Tiếp tục")',
      'div[aria-label*="Continue"]',
      'div[aria-label*="Tiếp tục"]',
      'a[role="button"]:has-text("Continue")',
      'a[role="button"]:has-text("Tiếp tục")',
      'span:has-text("Continue")',
      'span:has-text("Tiếp tục")',
    ];

    let continueBtn = null;
    for (const sel of continueSelectors) {
      const el = page.locator(sel).first();
      if ((await el.count()) > 0 && (await el.isVisible({ timeout: 1500 }).catch(() => false))) {
        continueBtn = el;
        break;
      }
    }

    if (continueBtn) {
      logActivity(
        'INFO',
        'AUTH',
        '[Bypass] Phát hiện màn hình xác nhận tài khoản ("Continue / Tiếp tục"). Đang tự động bấm "Continue"...'
      );
      await continueBtn.click({ force: true });
      await page.waitForTimeout(4000);

      // Check if password prompt appears
      const passwordInput = page.locator('input[type="password"]').first();
      if ((await passwordInput.count()) > 0 && (await passwordInput.isVisible({ timeout: 2000 }).catch(() => false))) {
        logActivity(
          'WARN',
          'AUTH',
          'Facebook yêu cầu nhập mật khẩu trên IP VPS mới. Vui lòng export đầy đủ JSON Cookie từ tiện ích Cookie-Editor trên máy tính cá nhân để bỏ qua mật khẩu.'
        );
        return false;
      }

      // Check if we entered Facebook successfully
      logActivity('SUCCESS', 'AUTH', '[Bypass] Đã kích hoạt tài khoản qua màn hình Continue, đang cập nhật session...');
      try {
        await saveFacebookSessionState(context);
      } catch { }

      // If a target URL was specified (like a Fanpage) and we are currently on facebook.com home, navigate to targetUrl
      if (targetUrl && page.url() && !page.url().includes(targetUrl.replace(/^https?:\/\/(www\.)?facebook\.com\/?/, ''))) {
        logActivity('INFO', 'AUTH', `Đang điều hướng tiếp tục đến trang đích: ${targetUrl}`);
        await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => { });
        await page.waitForTimeout(3000);
      }

      return true;
    }
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logActivity('WARN', 'AUTH', `Kiểm tra màn hình Account Chooser: ${msg}`);
  }

  return false;
}

export function resolveTargetUrl(): { targetType: string; targetUrl: string; pageName: string } {
  const targetType = getSetting('fb_target_type', 'page');
  const pageName = getSetting('fb_page_name', '').trim() || 'Financial News';
  const targetUrl = 'https://business.facebook.com/latest/composer';
  return { targetType, targetUrl, pageName };
}

export interface PublishOptions {
  headless?: boolean;
  force?: boolean;
  recordVideo?: boolean;
}

const ALLOWED_IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

/**
 * Resolve and validate local image paths attached to a post.
 */
function resolveValidPostImagePaths(imagePaths?: string[] | null): string[] {
  if (!Array.isArray(imagePaths) || imagePaths.length === 0) return [];
  const valid: string[] = [];
  for (const raw of imagePaths) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const abs = path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
    const ext = path.extname(abs).toLowerCase();
    if (!ALLOWED_IMAGE_EXTS.has(ext)) continue;
    try {
      const stat = fs.statSync(abs);
      if (stat.isFile() && stat.size > 0) {
        valid.push(abs);
      }
    } catch { }
    if (valid.length >= 10) break;
  }
  return valid;
}

/**
 * Upload 1 or more images to Meta Business Suite Composer (https://business.facebook.com/latest/composer).
 * Uses multi-layer strategy (filechooser via Add photo -> Upload from desktop -> direct input[type=file]).
 * Never throws: returns { uploaded: false, error } so caller can safely fallback to text-only publishing.
 */
async function uploadImagesToMetaComposer(
  page: any,
  imagePaths: string[],
  postId: string
): Promise<{ uploaded: boolean; count: number; error?: string }> {
  const validFiles = resolveValidPostImagePaths(imagePaths);
  if (validFiles.length === 0) {
    return { uploaded: false, count: 0 };
  }

  const notify = (msg: string, level: 'INFO' | 'WARN' | 'ERROR' | 'SUCCESS' = 'INFO') => {
    logActivity(level, 'PUBLISH', msg);
  };

  notify(
    `[Bước 1b] Phát hiện ${validFiles.length} hình ảnh đính kèm cho bài ${postId}. Đang tải ảnh lên Meta Business Suite Composer...`,
    "INFO"
  );

  try {
    const addPhotoBtn = page.locator(
      '[role="button"]:has-text("Add photo"), [role="button"]:has-text("Add photo"), [role="button"]:has-text("Thêm ảnh")'
    ).first();
    await addPhotoBtn.waitFor({ state: 'visible', timeout: 35000 });

    notify(`Kích hoạt file chooser để nạp photo...`);
    const fileChooserPromise = page.waitForEvent('filechooser', { timeout: 30000 });
    await addPhotoBtn.click();
    let fileChooser;
    try {
      fileChooser = await fileChooserPromise;
      await fileChooser.setFiles(validFiles);
      notify('Đã nạp file photo thành công qua file chooser!', 'SUCCESS');
    } catch (fcErr: any) {
      notify(`Không bắt được sự kiện filechooser, thử nạp trực tiếp qua input[type="file"]...`, 'WARN');
      const fileInput = page.locator('input[type="file"]').first();
      if ((await fileInput.count()) > 0) {
        await fileInput.setInputFiles(validFiles).catch(() => { });
      }
    }
    await page.waitForTimeout(3000);
    return { uploaded: true, count: validFiles.length };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    await page.keyboard.press('Escape').catch(() => { });
    await page.waitForTimeout(400);
    notify(
      `[Fallback Text-Only] Tải ảnh lên Composer thất bại (${errorMsg}). Tự động tiếp tục đăng bài dạng chữ (text-only)...`,
      'WARN',
    );
    return { uploaded: false, count: 0, error: errorMsg };
  }
}

export async function executePublishAndComment(
  post: PostItem,
  options?: PublishOptions
): Promise<PublishResult> {
  const force = options?.force ?? false;
  const headless = resolveHeadless(options?.headless ?? true);
  const shouldRecordVideo =
    options?.recordVideo !== undefined
      ? Boolean(options.recordVideo)
      : Boolean(post.record_video);

  const { targetType, targetUrl, pageName } = resolveTargetUrl();

  // DEDUPLICATION GUARD: Check if post or topic was already published (bypass if force is true)
  if (!force) {
    const dupCheck = checkDuplicatePublish(post);
    if (dupCheck.isDuplicate) {
      const errorMsg = `Hủy đăng bài để tránh trùng lặp: ${dupCheck.reason}`;
      logActivity('WARN', 'PUBLISH', errorMsg);
      return { success: false, postId: post.id, error: errorMsg };
    }
  }

  logActivity(
    'INFO',
    'PUBLISH',
    `Starting publish process for post ${post.id}: "${post.trend_title}" (Target: Meta Business Suite Composer)`
  );

  // Update status to publishing
  db.prepare(`UPDATE posts SET status = 'publishing' WHERE id = ?`).run(post.id);

  if (!isSessionAvailable()) {
    const errorMsg = 'Chưa thiết lập session Facebook. Vui lòng kết nối tài khoản Facebook trước.';
    db.prepare(`UPDATE posts SET status = 'failed', error_message = ? WHERE id = ?`).run(errorMsg, post.id);
    logActivity('ERROR', 'PUBLISH', errorMsg);
    return { success: false, postId: post.id, error: errorMsg };
  }

  let context: any;
  let page: any;
  let video: any;
  const screenshotFileName = `post_${post.id}_${Date.now()}.png`;
  const screenshotFullPath = path.join(SCREENSHOTS_DIR, screenshotFileName);
  const videoFileName = `publish_${post.id}_${Date.now()}.webm`;

  try {
    const launchOptions: any = {
      headless: headless,
      viewport: { width: 1280, height: 900 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      args: getChromiumLaunchArgs(['--disable-notifications']),
      permissions: ['clipboard-read', 'clipboard-write'],
    };

    if (shouldRecordVideo) {
      launchOptions.recordVideo = {
        dir: VIDEOS_DIR,
        size: { width: 1280, height: 900 },
      };
    }

    cleanStaleChromeLocks(getUserDataDir());
    context = await chromium.launchPersistentContext(getUserDataDir(), launchOptions);

    // Inject cookies from fb-session.json into context
    await injectSessionCookies(context);

    page = context.pages().length > 0 ? context.pages()[0] : await context.newPage();
    video = shouldRecordVideo ? page.video() : null;
    page.on('crash', () => {
      logActivity('ERROR', 'PUBLISH', 'Playwright page crashed (Bộ nhớ RAM trên VPS bị cạn kiệt hoặc tiến trình bị ngắt).');
    });

    // Only abort actual video streaming files (avoids proxying hundreds of normal requests through DevTools Protocol)
    await page.route(/\.(mp4|webm|avi|mov)($|\?)/i, (route: any) => route.abort().catch(() => { }));

    const composerUrl = 'https://business.facebook.com/latest/composer';
    logActivity('INFO', 'PUBLISH', `[Bước 1] Đang điều hướng đến Meta Business Suite Composer: ${composerUrl}`);
    await page.goto(composerUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);

    // Bypass Account Chooser / Continue splash screen if present
    await handleAccountChooserOrLogin(page, context, composerUrl);
    await handleProfileSwitcherModal(page, pageName);

    // BƯỚC 1: Điền nội dung vào selector [contenteditable="true"][aria-label="Write into the dialogue box to include text with your post."]
    // Nhớ thêm 1 hashtag là ID trong DB
    logActivity('INFO', 'PUBLISH', '[Bước 1] Chờ ô nhập nội dung bài viết...');
    const editorSelector = '[contenteditable="true"][aria-label="Write into the dialogue box to include text with your post."]';
    let editor = page.locator(editorSelector).first();
    const isEditorFound = await editor.isVisible({ timeout: 15000 }).catch(() => false);
    if (!isEditorFound) {
      const fallbackEditor = page.locator('[contenteditable="true"][role="textbox"], [contenteditable="true"]').first();
      if (await fallbackEditor.isVisible({ timeout: 10000 }).catch(() => false)) {
        editor = fallbackEditor;
      }
    }
    await editor.waitFor({ state: 'visible', timeout: 35000 });

    const hashtag = `#${post.id}`;
    const cleanContent = replaceDateWildcards(post.post_content).trim();
    const fullPostContent = cleanContent
      ? cleanContent.includes(hashtag)
        ? cleanContent
        : `${cleanContent}\n\n${hashtag}`
      : hashtag;

    logActivity('INFO', 'PUBLISH', `Đang điền nội dung bài viết kèm hashtag ${hashtag}...`);
    await editor.click();
    await page.waitForTimeout(600);
    await page.keyboard.insertText(fullPostContent);
    await page.waitForTimeout(1500);

    // Đóng gợi ý mention nếu có
    const mentionsSuggestions = page.locator('[aria-label="Mentions suggestions"]');
    if (await mentionsSuggestions.first().isVisible({ timeout: 1500 }).catch(() => false)) {
      await page.keyboard.press('Escape').catch(() => { });
      await page.waitForTimeout(500);
    }

    // BƯỚC 1b: Upload hình ảnh đính kèm nếu bài viết có image_paths (lỗi sẽ tự động fallback text-only)
    let uploadedImageCount = 0;
    if (Array.isArray(post.image_paths) && post.image_paths.length > 0) {
      const uploadRes = await uploadImagesToMetaComposer(page, post.image_paths, post.id);
      if (uploadRes.uploaded) {
        uploadedImageCount = uploadRes.count;
      }
    }

    // BƯỚC 2: Click vào input[type="radio"][value="false"]
    logActivity('INFO', 'PUBLISH', '[Bước 2] Click vào input[type="radio"][value="false"]...');
    const radio = page.locator('input[type="radio"][value="false"]').first();
    await radio.waitFor({ state: 'attached', timeout: 15000 });
    await radio.scrollIntoViewIfNeeded().catch(() => { });
    await radio.click({ force: true });
    await page.waitForTimeout(1000);

    // BƯỚC 3: Chờ input có placeholder="Search locations" xuất hiện, thì nhập target country vào, xong chờ 2 giây, ấn enter
    logActivity('INFO', 'PUBLISH', '[Bước 3] Chờ input placeholder="Search locations"...');
    const locationInput = page.locator('input[placeholder="Search locations"]').first();
    await locationInput.waitFor({ state: 'visible', timeout: 20000 });
    await locationInput.click();
    await page.waitForTimeout(500);

    const mapCountries: Record<string, string> = {
      VN: 'Vietnam',
      US: 'United States',
      GB: 'United Kingdom',
      SG: 'Singapore',
      JP: 'Japan',
    };
    const targetCountry = (post.geo && mapCountries[post.geo.toUpperCase()]) || post.geo || 'Vietnam';
    logActivity('INFO', 'PUBLISH', `Đang nhập target country "${targetCountry}"...`);
    await page.keyboard.type(targetCountry, { delay: 40 });
    logActivity('INFO', 'PUBLISH', 'Chờ 2 giây...');
    await page.waitForTimeout(2000);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(1500);

    // BƯỚC 4: Click [role="button"]:has-text("Save")
    logActivity('INFO', 'PUBLISH', '[Bước 4] Click [role="button"]:has-text("Save")...');
    const saveBtn = page.locator('[role="button"]:has-text("Save")').first();
    await saveBtn.waitFor({ state: 'visible', timeout: 15000 });
    await saveBtn.click();
    await page.waitForTimeout(2000);

    // BƯỚC 5: Click [role="button"]:has-text("Publish")
    logActivity(
      'INFO',
      'PUBLISH',
      `[Bước 5] Click [role="button"]:has-text("Publish")${uploadedImageCount > 0 ? ` (kèm ${uploadedImageCount} hình ảnh)` : ''}...`
    );
    const publishBtn = page.locator('[role="button"]:has-text("Publish")').first();
    await publishBtn.waitFor({ state: 'visible', timeout: 20000 });
    // Nếu có upload ảnh, chờ nút Publish hết trạng thái aria-disabled="true"
    if (uploadedImageCount > 0) {
      const readyDeadline = Date.now() + 25000;
      while (Date.now() < readyDeadline) {
        const disabledAttr = await publishBtn.getAttribute('aria-disabled').catch(() => null);
        if (disabledAttr !== 'true') break;
        await page.waitForTimeout(1000);
      }
    }
    await publishBtn.click();

    // BƯỚC 6: Chờ 5s nếu có [role="button"]:has-text("Maybe later"), thì click vào nó
    logActivity('INFO', 'PUBLISH', '[Bước 6] Chờ 5 giây kiểm tra nút "Maybe later"...');
    await page.waitForTimeout(5000);
    const maybeLaterBtn = page.locator('[role="button"]:has-text("Maybe later")').first();
    if (await maybeLaterBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      logActivity('INFO', 'PUBLISH', 'Phát hiện nút "Maybe later", đang click...');
      await maybeLaterBtn.click().catch(() => { });
      await page.waitForTimeout(2000);
    }

    // BƯỚC 7: Vào https://business.facebook.com/latest/posts/published_posts/
    // gõ ID vào thanh search có placeholder="Search by ID or caption", chờ 2s,
    // sau đó lấy value của attribute aria-label của element [aria-label*="Select item with id"],
    // post id chính là value đó split(" ").at(-1)
    logActivity('INFO', 'PUBLISH', '[Bước 7] Điều hướng đến https://business.facebook.com/latest/posts/published_posts/ để lấy Facebook Post ID...');
    const publishedPostsUrl = 'https://business.facebook.com/latest/posts/published_posts/';
    await page.goto(publishedPostsUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);

    const searchInput = page.locator('input[placeholder="Search by ID or caption"]').first();
    await searchInput.waitFor({ state: 'visible', timeout: 30000 });
    await searchInput.click();
    await page.waitForTimeout(500);

    logActivity('INFO', 'PUBLISH', `Nhập ID "${post.id}" vào ô tìm kiếm...`);
    await searchInput.fill(post.id);
    logActivity('INFO', 'PUBLISH', 'Chờ 2 giây...');
    await page.waitForTimeout(2000);

    const itemCheckbox = page.locator('[aria-label*="Select item with id"]').first();
    await itemCheckbox.waitFor({ state: 'visible', timeout: 25000 });
    const ariaLabelVal = await itemCheckbox.getAttribute('aria-label');
    logActivity('INFO', 'PUBLISH', `Lấy được attribute aria-label: "${ariaLabelVal}"`);

    let realFbPostId = '';
    if (ariaLabelVal) {
      realFbPostId = ariaLabelVal.trim().split(' ').at(-1) || '';
    }

    if (!realFbPostId) {
      throw new Error(`Không trích xuất được Facebook Post ID từ attribute aria-label: "${ariaLabelVal}"`);
    }

    const exactPostUrl = `https://www.facebook.com/${realFbPostId}`;
    logActivity('SUCCESS', 'PUBLISH', `Trích xuất Facebook Post ID thành công: ${realFbPostId} | Link: ${exactPostUrl}`);

    // BƯỚC 5: Tự động bình luận bài viết (thực hiện ngay trên trang insights bài viết hoặc link công khai)
    let commentSuccess = false;

    try {
      const comments = convertCommentLinks(post.comment_content || '', false, {
        ref: 'fb',
        pid: post.id,
      })
        .split('|')
        .map((c) => replaceDateWildcards(c.trim()))
        .filter(Boolean);

      if (comments.length === 0) {
        logActivity('INFO', 'COMMENT', 'Không có nội dung bình luận để gửi.');
      } else {
        logActivity('INFO', 'COMMENT', `Bắt đầu gửi ${comments.length} bình luận cho bài viết ${post.id}...`);

        // Điều hướng trực tiếp đến bài viết công khai để bình luận
        if (exactPostUrl) {
          await page.goto(exactPostUrl, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => { });
          await page.waitForTimeout(2500);
        }

        let sentCount = 0;

        for (let i = 0; i < comments.length; i++) {
          const cmt = comments[i];
          logActivity('INFO', 'COMMENT', `Đang nhập bình luận (${i + 1}/${comments.length}): "${cmt.slice(0, 50)}..."`);

          const commentBoxSelectors = [
            'div[contenteditable="true"][role="textbox"]',
            'div[aria-label*="Comment as" i]',
            'div[aria-label*="Bình luận dưới tên" i]',
            'div[aria-label*="Write a comment" i]',
            'div[aria-label*="Viết bình luận" i]',
            'div[contenteditable="true"]',
          ];

          let commentBox = null;
          for (const sel of commentBoxSelectors) {
            const el = page.locator(sel).first();
            if (await el.isVisible({ timeout: 2500 }).catch(() => false)) {
              commentBox = el;
              break;
            }
          }

          if (!commentBox) {
            const commentIcon = page.locator('[aria-label*="Comment" i][role="button"], [aria-label*="Bình luận" i][role="button"]').first();
            if (await commentIcon.isVisible({ timeout: 2000 }).catch(() => false)) {
              await commentIcon.click();
              await page.waitForTimeout(1500);
              for (const sel of commentBoxSelectors) {
                const el = page.locator(sel).first();
                if (await el.isVisible({ timeout: 2000 }).catch(() => false)) {
                  commentBox = el;
                  break;
                }
              }
            }
          }

          if (commentBox && (await commentBox.isVisible({ timeout: 4000 }).catch(() => false))) {
            await commentBox.scrollIntoViewIfNeeded().catch(() => { });
            await commentBox.click();
            await page.waitForTimeout(600);
            await page.keyboard.insertText(cmt);
            await page.waitForTimeout(1500);

            const postCommentBtnSelectors = [
              '[aria-label="Post comment" i]',
              '[aria-label="Đăng bình luận" i]',
              '[aria-label="Comment" i][role="button"]',
              '[aria-label="Bình luận" i][role="button"]',
            ];

            let postCommentBtn = null;
            for (const sel of postCommentBtnSelectors) {
              const el = page.locator(sel).first();
              if ((await el.count()) > 0 && (await el.isVisible({ timeout: 1500 }).catch(() => false))) {
                postCommentBtn = el;
                break;
              }
            }

            if (postCommentBtn) {
              logActivity('INFO', 'COMMENT', `Bấm nút gửi bình luận (${i + 1}/${comments.length})...`);
              await postCommentBtn.click();
            } else {
              logActivity('INFO', 'COMMENT', `Gửi bình luận (${i + 1}/${comments.length}) bằng phím Enter...`);
              await page.keyboard.press('Enter');
            }
            await page.waitForTimeout(3000);
            sentCount++;
            logActivity('SUCCESS', 'COMMENT', `Đã gửi bình luận (${i + 1}/${comments.length}) thành công!`);

            if (i < comments.length - 1) {
              await page.waitForTimeout(2500);
            }
          } else {
            logActivity('WARN', 'COMMENT', `Không tìm thấy ô nhập bình luận cho phần ${i + 1}.`);
          }
        }

        if (sentCount > 0) {
          commentSuccess = true;
          logActivity('SUCCESS', 'COMMENT', `Đã tự động gửi ${sentCount}/${comments.length} bình luận thành công cho bài viết ${post.id}`);
        } else {
          logActivity('WARN', 'COMMENT', 'Không gửi được bình luận nào cho bài viết.');
        }
      }
    } catch (commentErr: any) {
      logActivity('WARN', 'COMMENT', `Bước auto-comment gặp sự cố: ${commentErr.message}`);
    }

    // Step 6: Save audit screenshot
    await page.screenshot({ path: screenshotFullPath, fullPage: false }).catch(() => { });

    // Close page to complete video recording
    if (page && !page.isClosed()) {
      await page.close().catch(() => { });
    }

    const isDevMode = isDeveloperMode();
    let savedVideoFileName: string | undefined = undefined;

    // Lưu video khi bài viết bật toggle record_video hoặc developer mode
    if (video) {
      try {
        if (shouldRecordVideo) {
          const finalVideoPath = path.join(VIDEOS_DIR, videoFileName);
          await video.saveAs(finalVideoPath);
          savedVideoFileName = videoFileName;
          logActivity('INFO', 'PUBLISH', `[Video] Đã lưu video quá trình đăng thành công: ${videoFileName}`);
        } else {
          await video.delete().catch(() => { });
        }
      } catch (vErr: any) {
        logActivity('WARN', 'PUBLISH', `Lỗi xử lý video đăng bài: ${vErr.message}`);
      }
    }

    if (context) {
      await context.close().catch(() => { });
    }

    // Nếu bài viết trước đó từng lỗi và có video_path cũ (và khác video mới tạo), xóa file video cũ đi
    if (post.video_path && post.video_path !== savedVideoFileName) {
      try {
        const oldVidPath = path.join(VIDEOS_DIR, path.basename(post.video_path));
        if (fs.existsSync(oldVidPath)) fs.unlinkSync(oldVidPath);
      } catch { }
    }

    // Update database with exact post URL, fb_post_id and video_path
    db.prepare(`
      UPDATE posts 
      SET status = 'published', published_at = CURRENT_TIMESTAMP, screenshot_path = ?, video_path = ?, fb_post_url = ?, fb_post_id = ?, error_message = NULL
      WHERE id = ?
    `).run(screenshotFileName, savedVideoFileName || null, exactPostUrl, realFbPostId || null, post.id);

    markTrendAsPublished({ trend_id: post.trend_id, trend_title: post.trend_title });

    // Tự động kích hoạt rebuild website financial-news (non-blocking)
    triggerFinancialNewsRebuild(`post_${post.id}`).catch(() => {});

    logActivity('SUCCESS', 'PUBLISH', `Post ${post.id} successfully published to Facebook (${exactPostUrl})!`);

    // Gửi push notification khi post thành công
    await sendServerPushNotification({
      type: 'post',
      status: 'success',
      title: post.trend_title,
      url: exactPostUrl,
      details: `Đã đăng lên Facebook (${exactPostUrl})`,
    }).catch(() => { });

    return {
      success: true,
      postId: post.id,
      fbPostUrl: exactPostUrl,
      commentSuccess,
      screenshotPath: screenshotFileName,
      videoPath: savedVideoFileName,
    };
  } catch (err: any) {
    const errorMsg = err.message || 'Lỗi không xác định khi đăng bài';
    logActivity('ERROR', 'PUBLISH', `Failed to publish post ${post.id}: ${errorMsg}`);

    let savedVideoFileName: string | undefined = undefined;
    if (context) {
      try {
        const p = page || context.pages()[0];
        if (p && !p.isClosed()) {
          await p.screenshot({ path: screenshotFullPath }).catch(() => { });
          await p.close().catch(() => { });
        }
      } catch (_) { }

      if (video) {
        try {
          const finalVideoPath = path.join(VIDEOS_DIR, videoFileName);
          await video.saveAs(finalVideoPath);
          savedVideoFileName = videoFileName;
          logActivity('INFO', 'PUBLISH', `[Video] Đã lưu video ghi lại quá trình đăng (lỗi): ${videoFileName}`);
        } catch (vErr: any) {
          logActivity('WARN', 'PUBLISH', `Lỗi lưu video lỗi: ${vErr.message}`);
        }
      }

      await context.close().catch(() => { });
    }

    db.prepare(`
      UPDATE posts 
      SET status = 'failed', error_message = ?, screenshot_path = ?, video_path = ?
      WHERE id = ?
    `).run(errorMsg, screenshotFileName, savedVideoFileName || null, post.id);

    // Gửi push notification khi post thất bại
    await sendServerPushNotification({
      type: 'post',
      status: 'failed',
      title: post.trend_title,
      error: errorMsg,
    }).catch(() => { });

    return {
      success: false,
      postId: post.id,
      error: errorMsg,
      screenshotPath: screenshotFileName,
      videoPath: savedVideoFileName,
    };
  }
}

/**
 * Execute comment-only automation on an already published Facebook post.
 */
export async function executeCommentOnly(
  post: PostItem,
  options?: { postUrl?: string; headless?: boolean }
): Promise<{ success: boolean; error?: string; screenshotPath?: string; videoPath?: string }> {
  if (!isSessionAvailable()) {
    throw new Error('Chưa thiết lập session Facebook. Vui lòng kết nối tài khoản Facebook trước.');
  }

  const directPostUrl = (options?.postUrl || post.fb_post_url || '').trim();
  if (!directPostUrl) {
    throw new Error('Chưa có liên kết bài viết Facebook (directPostUrl / fb_post_url). executeCommentOnly chỉ chạy khi có directPostUrl.');
  }

  const headless = resolveHeadless(options?.headless ?? true);
  const shouldRecordVideo = Boolean(post.record_video);
  const { pageName } = resolveTargetUrl();
  const targetUrl = directPostUrl;

  const screenshotFileName = `comment_${post.id}_${Date.now()}.png`;
  const screenshotFullPath = path.join(SCREENSHOTS_DIR, screenshotFileName);
  const videoFileName = `comment_${post.id}_${Date.now()}.webm`;

  let context: any;
  let page: any;
  let video: any;
  try {
    const launchOptions: any = {
      headless: headless,
      viewport: { width: 1280, height: 900 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      args: getChromiumLaunchArgs(['--disable-notifications']),
      permissions: ['clipboard-read', 'clipboard-write'],
    };

    if (shouldRecordVideo) {
      launchOptions.recordVideo = {
        dir: VIDEOS_DIR,
        size: { width: 1280, height: 900 },
      };
    }

    cleanStaleChromeLocks(getUserDataDir());
    context = await chromium.launchPersistentContext(getUserDataDir(), launchOptions);

    // Inject cookies from fb-session.json into context
    await injectSessionCookies(context);

    page = context.pages().length > 0 ? context.pages()[0] : await context.newPage();
    video = shouldRecordVideo ? page.video() : null;
    page.on('crash', () => {
      logActivity('ERROR', 'COMMENT', 'Playwright page crashed (Bộ nhớ RAM trên VPS bị cạn kiệt hoặc tiến trình bị ngắt).');
    });

    // Only abort actual video streaming files (avoids proxying hundreds of normal requests through DevTools Protocol)
    await page.route(/\.(mp4|webm|avi|mov)($|\?)/i, (route: any) => route.abort().catch(() => { }));

    let resolvedPostUrl = targetUrl;
    logActivity('INFO', 'COMMENT', `[Comment Only] Điều hướng trực tiếp đến bài viết: ${targetUrl}`);
    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3000);
    await handleProfileSwitcherModal(page, pageName);

    const comments = convertCommentLinks(post.comment_content || '', false, {
      ref: 'fb',
      pid: post.id,
    })
      .split('|')
      .map((c) => replaceDateWildcards(c.trim()))
      .filter(Boolean);

    if (comments.length === 0) {
      logActivity('INFO', 'COMMENT', '[Comment Only] Không có nội dung bình luận để gửi.');
    } else {
      logActivity('INFO', 'COMMENT', `[Comment Only] Bắt đầu gửi ${comments.length} bình luận cho bài viết ${post.id}...`);
      let sentCount = 0;

      for (let i = 0; i < comments.length; i++) {
        const cmt = comments[i];
        logActivity('INFO', 'COMMENT', `[Comment Only] Đang nhập bình luận (${i + 1}/${comments.length}): "${cmt.slice(0, 50)}..."`);

        let commentBox = page.locator('div[contenteditable="true"][role="textbox"], div[aria-label*="Comment as" i], div[aria-label*="Bình luận dưới tên" i], div[contenteditable="true"]').first();
        if (!(await commentBox.isVisible({ timeout: 4000 }).catch(() => false))) {
          const commentIcon = page.locator('[aria-label="Comment" i][role="button"], [aria-label="Bình luận" i][role="button"]').first();
          if (await commentIcon.isVisible({ timeout: 2000 }).catch(() => false)) {
            await commentIcon.click();
            await page.waitForTimeout(1500);
          }
          commentBox = page.locator('div[contenteditable="true"]').first();
        }

        if (await commentBox.isVisible({ timeout: 5000 }).catch(() => false)) {
          await commentBox.scrollIntoViewIfNeeded().catch(() => { });
          await commentBox.click();
          await page.waitForTimeout(600);
          await page.keyboard.insertText(cmt);
          await page.waitForTimeout(1500);

          const postCommentBtnSelectors = [
            '[aria-label="Post comment" i]',
            '[aria-label="Đăng bình luận" i]',
            '[aria-label="Post comment"]',
          ];

          let postCommentBtn = null;
          for (const sel of postCommentBtnSelectors) {
            const el = page.locator(sel).first();
            if ((await el.count()) > 0 && (await el.isVisible({ timeout: 2000 }).catch(() => false))) {
              postCommentBtn = el;
              break;
            }
          }

          if (postCommentBtn) {
            logActivity('INFO', 'COMMENT', `[Comment Only] Bấm nút gửi bình luận (${i + 1}/${comments.length})...`);
            await postCommentBtn.click();
          } else {
            logActivity('INFO', 'COMMENT', `[Comment Only] Gửi bình luận (${i + 1}/${comments.length}) bằng phím Enter...`);
            await page.keyboard.press('Enter');
          }
          await page.waitForTimeout(3000);
          sentCount++;
          logActivity('SUCCESS', 'COMMENT', `[Comment Only] Đã gửi bình luận (${i + 1}/${comments.length}) thành công!`);

          if (i < comments.length - 1) {
            await page.waitForTimeout(2500);
          }
        } else {
          logActivity('WARN', 'COMMENT', `[Comment Only] Không tìm thấy ô nhập bình luận cho phần ${i + 1}.`);
        }
      }

      if (sentCount === 0) {
        logActivity('WARN', 'COMMENT', '[Comment Only] Không tìm thấy thẻ nhập bình luận nào.');
        throw new Error('Không tìm thấy ô nhập bình luận trên bài viết.');
      } else {
        logActivity('SUCCESS', 'COMMENT', `[Comment Only] Đã tự động gửi ${sentCount}/${comments.length} bình luận thành công cho bài viết ${post.id}`);
      }
    }

    await page.screenshot({ path: screenshotFullPath, fullPage: false }).catch(() => { });

    let savedVideoFileName: string | undefined = undefined;
    if (page && !page.isClosed()) {
      await page.close().catch(() => { });
    }

    const isDevMode = isDeveloperMode();
    if (video) {
      try {
        if (shouldRecordVideo) {
          const finalVideoPath = path.join(VIDEOS_DIR, videoFileName);
          await video.saveAs(finalVideoPath);
          savedVideoFileName = videoFileName;
          logActivity('INFO', 'COMMENT', `[Video] Đã lưu video quá trình bình luận thành công: ${videoFileName}`);
        } else {
          await video.delete().catch(() => { });
        }
      } catch (vErr: any) {
        logActivity('WARN', 'COMMENT', `Lỗi xử lý video bình luận: ${vErr.message}`);
      }
    }

    if (context) {
      await context.close().catch(() => { });
    }

    // Mark post comment status in db and update fb_post_url with exact link
    db.prepare(`UPDATE posts SET comment_id = 'commented', screenshot_path = ?, video_path = COALESCE(?, video_path), fb_post_url = ?, error_message = NULL WHERE id = ?`).run(
      screenshotFileName,
      savedVideoFileName || null,
      resolvedPostUrl,
      post.id
    );
    logActivity('SUCCESS', 'COMMENT', `[Comment Only] Đã gửi bình luận nguồn thành công cho bài viết ${post.id}`);

    return { success: true, screenshotPath: screenshotFileName, videoPath: savedVideoFileName };
  } catch (err: any) {
    let savedVideoFileName: string | undefined = undefined;
    if (context) {
      try {
        const p = page || context.pages()[0];
        if (p && !p.isClosed()) {
          await p.screenshot({ path: screenshotFullPath }).catch(() => { });
          await p.close().catch(() => { });
        }
      } catch (_) { }

      if (video) {
        try {
          const finalVideoPath = path.join(VIDEOS_DIR, videoFileName);
          await video.saveAs(finalVideoPath);
          savedVideoFileName = videoFileName;
        } catch (_) { }
      }

      await context.close().catch(() => { });
    }

    if (savedVideoFileName) {
      db.prepare(`UPDATE posts SET video_path = ? WHERE id = ?`).run(savedVideoFileName, post.id);
    }

    logActivity('ERROR', 'COMMENT', `[Comment Only] Thất bại: ${err.message}`);
    return { success: false, error: err.message, screenshotPath: screenshotFileName, videoPath: savedVideoFileName };
  }
}

export { uploadFacebookReel, type PostReelOptions, type PostReelResult } from './fb-reel';


