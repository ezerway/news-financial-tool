import { chromium, BrowserContext, Page } from 'playwright';
import path from 'path';
import fs from 'fs';
import { logActivity, getSetting } from '@/lib/db';
import {
  getChromiumLaunchArgs,
  cleanStaleChromeLocks,
  getUserDataDir,
  isInteractiveSessionActive,
  setInteractiveSessionActive,
} from './session';

const GOOGLE_YOUTUBE_COOKIE_DOMAIN_REGEX =
  /(^|\.)(google\.com(\.[a-z]{2})?|youtube\.com|youtu\.be|googleusercontent\.com|gstatic\.com)$/i;

const GOOGLE_YOUTUBE_ORIGINS = [
  'https://accounts.google.com',
  'https://www.google.com',
  'https://www.youtube.com',
  'https://studio.youtube.com',
  'https://myaccount.google.com',
];

/**
 * Kiểm tra xem profile có đang bị nhiễm cookie Google sai scope không
 * (ví dụ `.accounts.google.com` có dấu chấm ở đầu - nguyên nhân chính gây lỗi accounts.google.com/CookieMismatch).
 */
async function hasPoisonedGoogleCookies(browser: BrowserContext): Promise<boolean> {
  try {
    const cookies = await browser.cookies();
    for (const c of cookies) {
      const domain = (c.domain || '').toLowerCase();
      // Google không bao giờ cấp cookie domain có dấu chấm ở đầu cho accounts.google.com
      if (domain === '.accounts.google.com' || domain === '.studio.youtube.com' || domain === '.www.google.com') {
        return true;
      }
    }
  } catch {}
  return false;
}

/**
 * Xóa sạch cookie & storage của riêng Google / YouTube trong browser-profile dùng chung
 * (giữ nguyên toàn bộ phiên đăng nhập Facebook, TikTok, Zalo).
 */
export async function clearGoogleYouTubeState(browser: BrowserContext, page?: Page): Promise<void> {
  try {
    await browser.clearCookies({ domain: GOOGLE_YOUTUBE_COOKIE_DOMAIN_REGEX });
  } catch {}

  if (page && !page.isClosed()) {
    try {
      const client = await browser.newCDPSession(page);
      for (const origin of GOOGLE_YOUTUBE_ORIGINS) {
        await client
          .send('Storage.clearDataForOrigin', {
            origin,
            storageTypes: 'cookies,local_storage,indexeddb,cache_storage,service_workers',
          })
          .catch(() => {});
      }
      await client.detach().catch(() => {});
    } catch {}
  }
}

/**
 * Trả về thư mục Profile dùng chung duy nhất của hệ thống (Facebook, TikTok, YouTube).
 */
export function getYouTubeUserDataDir(): string {
  return getUserDataDir();
}

export interface YouTubeStatusResult {
  loggedIn: boolean;
  channelName?: string;
  channelHandle?: string;
  channelUrl?: string;
  message: string;
}

/**
 * Kiểm tra trạng thái đăng nhập YouTube trên browser-profile dùng chung.
 */
export async function checkYouTubeLoginStatus(): Promise<YouTubeStatusResult> {
  const userDataDir = getYouTubeUserDataDir();
  const configuredChannelUrl = getSetting('youtube_channel_url', '').trim();

  // Kiểm tra sự tồn tại của thư mục profile
  if (!fs.existsSync(userDataDir)) {
    return {
      loggedIn: false,
      channelUrl: configuredChannelUrl || undefined,
      message: 'Chưa có dữ liệu phiên trình duyệt. Vui lòng bấm Kết nối để đăng nhập Google / YouTube.',
    };
  }

  // Quét nhanh qua file Cookies SQLite hoặc Default/Network/Cookies của Chromium nếu có
  const defaultDir = path.join(/*turbopackIgnore: true*/ userDataDir, 'Default');
  const cookiesPath = path.join(/*turbopackIgnore: true*/ defaultDir, 'Network', 'Cookies');
  const oldCookiesPath = path.join(/*turbopackIgnore: true*/ defaultDir, 'Cookies');

  const hasCookieFile = fs.existsSync(/*turbopackIgnore: true*/ cookiesPath) || fs.existsSync(/*turbopackIgnore: true*/ oldCookiesPath);
  if (!hasCookieFile) {
    return {
      loggedIn: false,
      channelUrl: configuredChannelUrl || undefined,
      message: 'Chưa tìm thấy cookie trong profile. Vui lòng đăng nhập YouTube Studio.',
    };
  }

  try {
    // Đọc thông tin kênh nếu có cấu hình
    return {
      loggedIn: true,
      channelUrl: configuredChannelUrl || undefined,
      message: configuredChannelUrl
        ? `Phiên trình duyệt sẵn sàng • Kênh mục tiêu: ${configuredChannelUrl}`
        : 'Phiên trình duyệt sẵn sàng cho YouTube Studio',
    };
  } catch (err: any) {
    return {
      loggedIn: false,
      channelUrl: configuredChannelUrl || undefined,
      message: `Lỗi kiểm tra phiên: ${err.message}`,
    };
  }
}

/**
 * Khởi chạy trình duyệt tương tác có giao diện người dùng (hỗ trợ Xvfb / VNC trên Linux)
 * để đăng nhập Google / YouTube Studio và chọn kênh.
 */
export async function launchInteractiveYouTubeLogin(
  initialUrl?: string,
  options?: { resetCookies?: boolean }
): Promise<string> {
  if (isInteractiveSessionActive()) {
    return 'Cửa sổ trình duyệt đang được mở. Vui lòng thao tác trên cửa sổ trình duyệt đã mở!';
  }

  setInteractiveSessionActive(true);
  const target = initialUrl || getSetting('youtube_channel_url', '').trim() || 'https://studio.youtube.com/';
  logActivity('INFO', 'AUTH', `Khởi chạy trình duyệt tương tác để quản lý phiên YouTube: ${target}...`);

  const launchArgs = getChromiumLaunchArgs();
  const userDataDir = getYouTubeUserDataDir();
  cleanStaleChromeLocks(userDataDir);

  let browser: BrowserContext;
  try {
    browser = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: null,
      ignoreDefaultArgs: ['--enable-automation'],
      args: launchArgs,
    });
  } catch (err: unknown) {
    setInteractiveSessionActive(false);
    throw err;
  }

  // Ẩn navigator.webdriver trên mọi tab/popup để hạn chế Google chặn đăng nhập
  await browser.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  const page = browser.pages().length > 0 ? browser.pages()[0] : await browser.newPage();

  // Tự động phát hiện và dọn cookie Google/YouTube bị hỏng (vd .accounts.google.com gây CookieMismatch)
  // mà không ảnh hưởng đến phiên Facebook / TikTok / Zalo
  const shouldClearGoogle = Boolean(options?.resetCookies) || (await hasPoisonedGoogleCookies(browser));
  if (shouldClearGoogle) {
    logActivity(
      'WARN',
      'AUTH',
      options?.resetCookies
        ? 'Đang xóa sạch cookie Google/YouTube theo yêu cầu để đăng nhập mới (giữ nguyên Facebook/TikTok/Zalo)...'
        : 'Phát hiện cookie Google bị sai phạm vi domain (.accounts.google.com) gây lỗi CookieMismatch. Đang tự động dọn sạch cookie Google/YouTube...'
    );
    await clearGoogleYouTubeState(browser, page);
  }

  // Tự động phục hồi nếu Google vẫn chuyển hướng sang accounts.google.com/CookieMismatch
  let cookieMismatchRetries = 0;
  let isRecoveringCookieMismatch = false;
  page.on('framenavigated', (frame) => {
    if (frame !== page.mainFrame()) return;
    const url = frame.url();
    if (/accounts\.google\.com\/CookieMismatch/i.test(url) && cookieMismatchRetries < 2 && !isRecoveringCookieMismatch) {
      isRecoveringCookieMismatch = true;
      cookieMismatchRetries += 1;
      logActivity(
        'WARN',
        'AUTH',
        `Phát hiện Google báo lỗi CookieMismatch (lần ${cookieMismatchRetries}). Đang tự động xóa cookie/storage Google & YouTube và tải lại trang đăng nhập...`
      );
      void (async () => {
        try {
          await clearGoogleYouTubeState(browser, page);
          const cleanLoginUrl = `https://accounts.google.com/ServiceLogin?service=youtube&continue=${encodeURIComponent(target)}`;
          await page.goto(cleanLoginUrl, { waitUntil: 'domcontentloaded' }).catch(() => {});
        } finally {
          isRecoveringCookieMismatch = false;
        }
      })();
    }
  });

  await page.goto(target, { waitUntil: 'domcontentloaded' }).catch(() => {});

  try {
    // Giữ trình duyệt mở cho tới khi người dùng đóng cửa sổ hoặc hết hạn 15 phút
    await new Promise<void>((resolve) => {
      browser.on('close', () => {
        resolve();
      });
      setTimeout(() => {
        resolve();
      }, 15 * 60 * 1000);
    });
  } finally {
    setInteractiveSessionActive(false);
    try {
      await browser.close();
    } catch {}
    logActivity('INFO', 'AUTH', 'Cửa sổ trình duyệt YouTube đã đóng. Phiên đã được lưu vào browser-profile dùng chung.');
  }

  return 'Hoàn tất phiên tương tác YouTube.';
}
