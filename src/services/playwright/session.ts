import { chromium } from 'playwright';
import path from 'path';
import fs from 'fs';
import { logActivity, getSetting, isDeveloperMode, resolveHeadless, withFbAssetId } from '@/lib/db';
import { DEFAULT_PROFILE_ID, getCurrentProfileId, sanitizeProfileId } from '@/lib/profile-context';

export { isDeveloperMode, resolveHeadless };

// Storage directory management with turbopackIgnore to prevent over-bundling/tracing
export function getStorageDir(): string {
  const dir = process.env.STORAGE_PATH || path.join(/*turbopackIgnore: true*/ process.cwd(), 'storage');
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    try {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    } catch {}
  }
  return dir;
}

export function getProfileStorageDir(profileId?: string): string {
  const base = getStorageDir();
  const active = sanitizeProfileId(profileId) || getCurrentProfileId();
  if (!active || active === DEFAULT_PROFILE_ID) {
    return base;
  }
  const dir = path.join(/*turbopackIgnore: true*/ base, 'profiles', active);
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    try {
      fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true });
    } catch {}
  }
  return dir;
}

export function getSessionPath(profileId?: string): string {
  return path.join(/*turbopackIgnore: true*/ getProfileStorageDir(profileId), 'fb-session.json');
}

export function getUserDataDir(profileId?: string): string {
  return path.join(/*turbopackIgnore: true*/ getProfileStorageDir(profileId), 'browser-profile');
}

/**
 * Check if a Chromium process referenced by SingletonLock symlink (<hostname>-<pid>) is still alive.
 */
export function isChromeProfileInUse(userDataDir: string = getUserDataDir()): boolean {
  try {
    const singletonLockPath = path.join(/*turbopackIgnore: true*/ userDataDir, 'SingletonLock');
    const stat = fs.lstatSync(/*turbopackIgnore: true*/ singletonLockPath);
    if (!stat.isSymbolicLink()) return false;
    const linkTarget = fs.readlinkSync(/*turbopackIgnore: true*/ singletonLockPath);
    const match = linkTarget.match(/-(\d+)$/);
    if (!match) return false;
    const pid = parseInt(match[1], 10);
    if (!Number.isFinite(pid) || pid <= 0) return false;
    try {
      process.kill(pid, 0);
      return true;
    } catch (err: any) {
      // EPERM means the process exists but belongs to another user
      return err?.code === 'EPERM';
    }
  } catch {
    return false;
  }
}

/**
 * Clean up stale Chromium lock symlinks (SingletonLock, RunningChromeVersion, etc.)
 * which can cause Turbopack / Next.js build errors or lockup subsequent launches.
 * Skips cleanup if the PID recorded in SingletonLock is still alive.
 */
export function cleanStaleChromeLocks(userDataDir: string = getUserDataDir()): void {
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ userDataDir)) return;
    if (isChromeProfileInUse(userDataDir)) {
      return;
    }
    const lockFiles = ['SingletonLock', 'SingletonCookie', 'SingletonSocket', 'RunningChromeVersion'];
    for (const file of lockFiles) {
      const filePath = path.join(/*turbopackIgnore: true*/ userDataDir, file);
      try {
        // lstatSync detects symlinks even if the target is non-existent/broken
        if (
          fs.lstatSync(/*turbopackIgnore: true*/ filePath).isSymbolicLink() ||
          fs.existsSync(/*turbopackIgnore: true*/ filePath)
        ) {
          fs.unlinkSync(/*turbopackIgnore: true*/ filePath);
        }
      } catch {}
    }

    // Clean up stale orphan 0-byte SQLite journal and lock files in Default directory
    // which cause Chromium to report: "Something went wrong when opening your profile"
    const defaultDir = path.join(/*turbopackIgnore: true*/ userDataDir, 'Default');
    if (fs.existsSync(/*turbopackIgnore: true*/ defaultDir)) {
      const entries = fs.readdirSync(/*turbopackIgnore: true*/ defaultDir);
      for (const entry of entries) {
        if (entry.endsWith('-journal') || entry === 'LOCK') {
          const filePath = path.join(/*turbopackIgnore: true*/ defaultDir, entry);
          try {
            const stat = fs.statSync(/*turbopackIgnore: true*/ filePath);
            if (stat.size === 0) {
              fs.unlinkSync(/*turbopackIgnore: true*/ filePath);
            }
          } catch {}
        }
      }
    }
  } catch {}
}

export function isSessionAvailable(): boolean {
  return fs.existsSync(/*turbopackIgnore: true*/ getSessionPath());
}

/**
 * Robust launch flags for Chromium across macOS, Windows, and Linux VPS
 * Adds --disable-dev-shm-usage and --disable-gpu on Linux to eliminate RESULT_CODE_KILLED_BAD_MESSAGE
 */
export function getChromiumLaunchArgs(extraArgs: string[] = []): string[] {
  const args = [
    '--disable-blink-features=AutomationControlled',
    ...extraArgs,
  ];

  if (process.platform === 'linux') {
    args.push(
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage', // Uses /tmp instead of 64MB /dev/shm (fixes RESULT_CODE_KILLED_BAD_MESSAGE)
      '--disable-gpu',           // Avoids GPU IPC driver crash on headless VPS
      '--disable-software-rasterizer',
      '--disable-accelerated-2d-canvas'
    );
  }

  return args;
}


export async function checkFacebookLoginStatus(): Promise<{
  loggedIn: boolean;
  username?: string;
  message: string;
  targetType?: string;
  pageUrl?: string;
  pageName?: string;
}> {
  const targetType = getSetting('fb_target_type', 'page');
  const pageUrlSetting = getSetting('fb_page_url', '').trim();
  const targetUrlSetting = getSetting('fb_target_url', '').trim();
  const isGenericRoot = (u: string) => !u || /^https?:\/\/(www\.)?facebook\.com\/?$/i.test(u);
  const pageUrl = !isGenericRoot(pageUrlSetting) ? pageUrlSetting : (!isGenericRoot(targetUrlSetting) ? targetUrlSetting : (pageUrlSetting || targetUrlSetting));
  const pageName = getSetting('fb_page_name', '');

  const sessionFile = getSessionPath();
  if (!fs.existsSync(/*turbopackIgnore: true*/ sessionFile)) {
    return {
      loggedIn: false,
      message: 'Chưa có file phiên đăng nhập (storage/fb-session.json)',
      targetType,
      pageUrl,
      pageName,
    };
  }

  try {
    const raw = fs.readFileSync(sessionFile, 'utf-8');
    const state = JSON.parse(raw);
    const cookies = state.cookies || [];

    // Check for Facebook session cookies (c_user, xs)
    const cUser = cookies.find((c: any) => c.name === 'c_user');
    const xs = cookies.find((c: any) => c.name === 'xs');

    if (!cUser || !xs) {
      return {
        loggedIn: false,
        message: 'Session cookies không hợp lệ hoặc đã hết hạn.',
        targetType,
        pageUrl,
        pageName,
      };
    }

    // Check expiration
    const nowSec = Math.floor(Date.now() / 1000);
    if (cUser.expires && cUser.expires < nowSec) {
      return {
        loggedIn: false,
        message: 'Cookie Facebook đã hết hạn.',
        targetType,
        pageUrl,
        pageName,
      };
    }

    let targetLabel = 'Trang cá nhân';
    if (targetType === 'page') {
      targetLabel = pageName ? `Fanpage: ${pageName}` : (pageUrl ? `Fanpage (${pageUrl.replace(/^https?:\/\/(www\.)?facebook\.com\/?/, '')})` : 'Fanpage (chưa nhập URL)');
    }

    return {
      loggedIn: true,
      username: `User ${cUser.value} [${targetLabel}]`,
      message: `Phiên Facebook đang hoạt động • Đích: ${targetLabel}`,
      targetType,
      pageUrl,
      pageName,
    };
  } catch (err: any) {
    return {
      loggedIn: false,
      message: `Lỗi đọc session: ${err.message}`,
      targetType,
      pageUrl,
      pageName,
    };
  }
}

let isInteractiveLoginActive = false;

export function isInteractiveSessionActive(): boolean {
  return isInteractiveLoginActive;
}

export function setInteractiveSessionActive(val: boolean): void {
  isInteractiveLoginActive = val;
}

export async function launchInteractiveLogin(initialUrl?: string): Promise<string> {
  if (isInteractiveLoginActive) {
    return 'Cửa sổ trình duyệt đang được mở. Vui lòng thao tác trên cửa sổ trình duyệt đã mở!';
  }

  isInteractiveLoginActive = true;
  logActivity('INFO', 'AUTH', 'Khởi chạy trình duyệt tương tác để quản lý phiên Facebook / Fanpage...');

  const launchArgs = getChromiumLaunchArgs();
  const userDataDir = getUserDataDir();
  cleanStaleChromeLocks(userDataDir);

  let browser;
  try {
    browser = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: null, // Crucial for macOS / Retina to eliminate viewport redraw flickering
      args: launchArgs,
    });
  } catch (err: unknown) {
    isInteractiveLoginActive = false;
    throw err;
  }

  // Inject existing cookies if available
  await injectSessionCookies(browser);

  const page = browser.pages().length > 0 ? browser.pages()[0] : await browser.newPage();
  const pageUrlSetting = getSetting('fb_page_url', '').trim();
  const targetUrlSetting = getSetting('fb_target_url', '').trim();
  const isGenericRoot = (u: string) => !u || /^https?:\/\/(www\.)?facebook\.com\/?$/i.test(u);
  const effectivePageUrl = !isGenericRoot(pageUrlSetting) ? pageUrlSetting : (!isGenericRoot(targetUrlSetting) ? targetUrlSetting : '');
  const target = withFbAssetId(initialUrl || effectivePageUrl || 'https://business.facebook.com/latest/composer');
  logActivity('INFO', 'AUTH', `Đang mở Facebook tại: ${target}. Bạn có thể đăng nhập hoặc chuyển đổi sang Fanpage cần đăng bài.`);
  await page.goto(target, { waitUntil: 'domcontentloaded' }).catch(() => {});

  // Save ONLY Facebook/Meta cookies so Google/YouTube/TikTok/Zalo cookies in shared browser-profile
  // are never leaked into fb-session.json (which previously poisoned accounts.google.com -> CookieMismatch)
  const saveState = async () => {
    await saveFacebookSessionState(browser);
  };

  page.on('load', () => {
    saveState().catch(() => {});
  });

  // Moderate periodic save (every 15s instead of 3s to avoid CDP focus & render jitter)
  const interval = setInterval(saveState, 15000);

  try {
    // Keep browser open until user closes the window or 10-minute timeout
    await new Promise<void>((resolve) => {
      browser.on('close', () => {
        clearInterval(interval);
        resolve();
      });
      setTimeout(() => {
        clearInterval(interval);
        resolve();
      }, 10 * 60 * 1000);
    });

    // Final session save
    await saveState();
    logActivity('SUCCESS', 'AUTH', 'Đã lưu trữ phiên làm việc và trạng thái tài khoản Facebook/Fanpage thành công!');
    return 'Đã lưu phiên làm việc Facebook/Fanpage thành công!';
  } finally {
    clearInterval(interval);
    isInteractiveLoginActive = false;
  }
}

/**
 * Saves Facebook cookies directly into fb-session.json for headless environments (Linux VPS)
 */
export function saveRawFacebookCookies(cUserVal: string, xsVal: string, extraCookies: Array<Record<string, unknown>> = []): { success: boolean; message: string } {
  const cleanCUser = cUserVal.trim();
  const cleanXs = xsVal.trim();
  if (!cleanCUser || !cleanXs) {
    throw new Error('Vui lòng cung cấp cả c_user và xs hợp lệ.');
  }

  const oneYearLater = Math.floor(Date.now() / 1000) + 365 * 24 * 3600;
  const cookies = [
    {
      name: 'c_user',
      value: cleanCUser,
      domain: '.facebook.com',
      path: '/',
      expires: oneYearLater,
      httpOnly: false,
      secure: true,
      sameSite: 'None',
    },
    {
      name: 'xs',
      value: cleanXs,
      domain: '.facebook.com',
      path: '/',
      expires: oneYearLater,
      httpOnly: true,
      secure: true,
      sameSite: 'None',
    },
    ...extraCookies.filter((c) => c.name !== 'c_user' && c.name !== 'xs'),
  ];

  const state = {
    cookies,
    origins: [],
  };

  fs.writeFileSync(getSessionPath(), JSON.stringify(state, null, 2), 'utf-8');
  logActivity('SUCCESS', 'AUTH', `Đã lưu cookie Facebook thủ công cho tài khoản ID: ${cleanCUser}`);
  return { success: true, message: `Đã lưu phiên đăng nhập Facebook thành công cho User ID: ${cleanCUser}` };
}

/**
 * Kiểm tra domain có thuộc hệ sinh thái Facebook/Meta hay không.
 * Dùng để tránh lưu hoặc nạp nhầm cookie Google/YouTube/TikTok/Zalo vào/từ fb-session.json.
 */
export function isFacebookDomain(domain?: string): boolean {
  if (!domain) return true;
  const clean = domain.trim().toLowerCase().replace(/^https?:\/\//i, '').replace(/:\d+$/, '').replace(/\/.*$/, '').replace(/^\.+/, '');
  if (!clean) return true;
  return (
    clean === 'facebook.com' ||
    clean.endsWith('.facebook.com') ||
    clean === 'messenger.com' ||
    clean.endsWith('.messenger.com') ||
    clean === 'fbcdn.net' ||
    clean.endsWith('.fbcdn.net') ||
    clean === 'instagram.com' ||
    clean.endsWith('.instagram.com') ||
    clean === 'meta.com' ||
    clean.endsWith('.meta.com')
  );
}

/**
 * Lưu trạng thái phiên Facebook (chỉ lọc cookie và origin thuộc Facebook/Meta)
 * để tránh ghi đè / làm hỏng cookie của Google/YouTube trên browser-profile dùng chung.
 */
export async function saveFacebookSessionState(context: {
  storageState: () => Promise<{ cookies: any[]; origins: any[] }>;
}): Promise<void> {
  try {
    const state = await context.storageState();
    const fbCookies = (state.cookies || []).filter((c: any) => c && isFacebookDomain(c.domain));
    const fbOrigins = (state.origins || []).filter((o: any) => o && isFacebookDomain(o.origin));
    fs.writeFileSync(
      getSessionPath(),
      JSON.stringify({ cookies: fbCookies, origins: fbOrigins }, null, 2),
      'utf-8'
    );
  } catch {}
}

/**
 * Chuẩn hóa một cookie Facebook theo tiêu chuẩn nghiêm ngặt của Chromium DevTools Protocol (CDP) / Playwright
 * Tránh lỗi: Protocol error (Storage.setCookies): Invalid cookie fields
 * Và loại bỏ hoàn toàn các cookie không phải Facebook (đặc biệt Google/YouTube để tránh lỗi CookieMismatch).
 */
function sanitizeFacebookCookieForPlaywright(c: any): any | null {
  if (!c || typeof c !== 'object') return null;
  const name = String(c.name || '').trim();
  const value = String(c.value || '').trim();
  if (!name) return null;

  // Sanitize domain: loại bỏ scheme (http/https), port, trailing slashes
  let rawDomain = typeof c.domain === 'string' ? c.domain.trim() : '';
  rawDomain = rawDomain.replace(/^https?:\/\//i, '').replace(/:\d+$/, '').replace(/\/.*$/, '');

  // CHẶN TUYỆT ĐỐI cookie ngoài Facebook/Meta (ví dụ accounts.google.com, .google.com, .youtube.com)
  // Nếu nạp nhầm sẽ làm sai scope domain (host-only -> .accounts.google.com) gây lỗi Google CookieMismatch!
  if (rawDomain && !isFacebookDomain(rawDomain)) {
    return null;
  }

  const isHostCookie = name.startsWith('__Host-');
  const isSecure = Boolean(c.secure ?? true);

  // sameSite: Theo CDP, nếu sameSite là 'None' thì bắt buộc secure phải là true
  let sameSite: 'Strict' | 'Lax' | 'None' = 'Lax';
  if (c.sameSite === 'Strict' || c.sameSite === 'Lax') {
    sameSite = c.sameSite;
  } else if (c.sameSite === 'None' || c.sameSite === 'no_restriction') {
    sameSite = isSecure ? 'None' : 'Lax';
  }

  // Giữ nguyên host-only subdomain (ví dụ www.facebook.com, business.facebook.com),
  // chỉ chuẩn hóa domain gốc facebook.com -> .facebook.com
  let domain = '.facebook.com';
  if (rawDomain) {
    domain = rawDomain.toLowerCase() === 'facebook.com' ? '.facebook.com' : rawDomain;
  }

  // Sanitize path
  const cookiePath = typeof c.path === 'string' && c.path.trim().startsWith('/') ? c.path.trim() : '/';

  // Sanitize expires: chuyển đổi milliseconds sang seconds nếu cần, loại bỏ nếu âm hoặc session
  let expires: number | undefined;
  const rawExpires = typeof c.expires === 'number' ? c.expires : (typeof c.expirationDate === 'number' ? c.expirationDate : undefined);
  if (typeof rawExpires === 'number' && !isNaN(rawExpires) && rawExpires > 0) {
    if (rawExpires > 1e11) {
      // Milliseconds sang seconds
      expires = Math.floor(rawExpires / 1000);
    } else {
      expires = Math.floor(rawExpires);
    }
  }

  const cookieObj: any = {
    name,
    value,
    httpOnly: Boolean(c.httpOnly),
    secure: isSecure,
    sameSite,
  };

  if (typeof expires === 'number') {
    cookieObj.expires = expires;
  }

  if (isHostCookie) {
    // RFC 6265bis + Playwright CDP: __Host- cookies MUST be secure, path '/', and use `url` without `domain`
    const host = rawDomain.replace(/^\.+/, '') || 'www.facebook.com';
    cookieObj.url = `https://${host}/`;
    cookieObj.secure = true;
  } else {
    cookieObj.domain = domain;
    cookieObj.path = cookiePath;
  }

  return cookieObj;
}

/**
 * Smart parse and save cookies from multiple formats:
 * - Cookie-Editor JSON array: [{ name: "c_user", value: "..." }, ...]
 * - Playwright storageState JSON: { cookies: [...], origins: [...] }
 * - Raw cookie string: c_user=...; xs=...; datr=...
 */
export function parseAndSaveFacebookCookies(rawInput: string): { success: boolean; message: string; cUser?: string } {
  const text = rawInput.trim();
  if (!text) {
    throw new Error('Dữ liệu cookie trống. Vui lòng dán cookie hợp lệ.');
  }

  let cookiesList: Array<Record<string, unknown>> = [];
  let originsList: Array<Record<string, unknown>> = [];

  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        cookiesList = parsed;
      } else if (parsed && Array.isArray(parsed.cookies)) {
        cookiesList = parsed.cookies;
        if (Array.isArray(parsed.origins)) {
          originsList = parsed.origins;
        }
      }
    } catch (e: unknown) {
      throw new Error(`Dữ liệu JSON không đúng định dạng: ${e instanceof Error ? e.message : String(e)}`);
    }
  } else {
    // Parse key=value; key=value string
    const pairs = text.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const name = pair.slice(0, idx).trim();
        const value = pair.slice(idx + 1).trim();
        if (name && value) {
          cookiesList.push({ name, value });
        }
      }
    }
  }

  // Validate c_user and xs
  const cUserObj = cookiesList.find((c) => c.name === 'c_user');
  const xsObj = cookiesList.find((c) => c.name === 'xs');

  if (!cUserObj || !cUserObj.value || !xsObj || !xsObj.value) {
    throw new Error('Không tìm thấy cookie c_user hoặc xs trong dữ liệu bạn vừa nhập. Vui lòng đảm bảo đã copy đúng cookie Facebook.');
  }

  const normalizedCookies = cookiesList
    .map((c) => sanitizeFacebookCookieForPlaywright(c))
    .filter((c): c is NonNullable<typeof c> => c !== null);

  const fbOrigins = originsList.filter((o) => o && isFacebookDomain(String((o as any).origin || '')));

  const state = {
    cookies: normalizedCookies,
    origins: fbOrigins,
  };

  fs.writeFileSync(getSessionPath(), JSON.stringify(state, null, 2), 'utf-8');
  logActivity('SUCCESS', 'AUTH', `Đã lưu thành công ${normalizedCookies.length} cookies Facebook cho User ID: ${cUserObj.value}`);

  return {
    success: true,
    message: `Đã lưu thành công ${normalizedCookies.length} cookies Facebook cho User ID: ${cUserObj.value}`,
    cUser: String(cUserObj.value),
  };
}

/**
 * Injects cookies from fb-session.json into an active Playwright browser context
 */
export async function injectSessionCookies(context: { addCookies: (cookies: any[]) => Promise<void> }): Promise<number> {
  const sessionFile = getSessionPath();
  if (!fs.existsSync(/*turbopackIgnore: true*/ sessionFile)) return 0;

  try {
    const raw = fs.readFileSync(sessionFile, 'utf-8');
    const state = JSON.parse(raw);
    const cookies = state.cookies || [];
    if (!Array.isArray(cookies) || cookies.length === 0) return 0;

    const validCookies: any[] = [];
    for (const c of cookies) {
      const sanitized = sanitizeFacebookCookieForPlaywright(c);
      if (sanitized) validCookies.push(sanitized);
    }

    if (validCookies.length === 0) return 0;

    let loadedCount = 0;
    // 1. Thử nạp toàn bộ một lượt để tối ưu hiệu năng
    try {
      await context.addCookies(validCookies);
      loadedCount = validCookies.length;
    } catch {
      // 2. Fallback: Nếu có bất kỳ cookie nào bị Chrome từ chối định dạng, nạp độc lập từng cookie
      for (const cookie of validCookies) {
        try {
          await context.addCookies([cookie]);
          loadedCount++;
        } catch {
          // Bỏ qua cookie không hợp lệ để bảo toàn các cookie cốt lõi (c_user, xs, fr, datr...)
        }
      }
    }

    return loadedCount;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    logActivity('WARN', 'AUTH', `Không thể nạp cookies từ session file: ${msg}`);
  }
  return 0;
}

/**
 * Lưu video debug Playwright một cách bền vững ngay cả khi browser/context bị đóng đột ngột.
 * 1) Thử video.saveAs(finalPath)
 * 2) Nếu thất bại (Target page, context or browser has been closed), thử lấy video.path() rồi copy/rename
 * 3) Nếu RPC đã ngắt hẳn, tìm file tạm Playwright (.webm bắt đầu bằng page@ hoặc 32 ký tự hex) vừa ghi từ startedAtMs trong targetDir rồi đổi tên.
 */
export async function savePlaywrightDebugVideo(
  video: { saveAs: (p: string) => Promise<void>; path?: () => Promise<string> } | null | undefined,
  targetDir: string,
  targetFileName: string,
  startedAtMs?: number
): Promise<string | undefined> {
  const finalPath = path.join(/*turbopackIgnore: true*/ targetDir, targetFileName);

  // 1. Standard Playwright saveAs
  if (video) {
    try {
      await video.saveAs(finalPath);
      if (fs.existsSync(/*turbopackIgnore: true*/ finalPath) && fs.statSync(/*turbopackIgnore: true*/ finalPath).size > 0) {
        return targetFileName;
      }
    } catch {
      // Fall through to resilient recovery
    }

    // 2. Fallback via video.path() on disk
    try {
      if (typeof video.path === 'function') {
        const rawPath = await video.path();
        if (rawPath && fs.existsSync(/*turbopackIgnore: true*/ rawPath)) {
          await new Promise((r) => setTimeout(r, 250));
          const stat = fs.statSync(/*turbopackIgnore: true*/ rawPath);
          if (stat.size > 0) {
            try {
              fs.renameSync(/*turbopackIgnore: true*/ rawPath, /*turbopackIgnore: true*/ finalPath);
            } catch {
              fs.copyFileSync(/*turbopackIgnore: true*/ rawPath, /*turbopackIgnore: true*/ finalPath);
            }
            return targetFileName;
          }
        }
      }
    } catch {
      // Fall through to directory scan
    }
  }

  // 3. Last-resort recovery: locate Playwright raw temp .webm (page@*.webm or 32-hex.webm) written during this run
  try {
    if (!fs.existsSync(/*turbopackIgnore: true*/ targetDir)) return undefined;
    await new Promise((r) => setTimeout(r, 300));
    const cutoffMs = (startedAtMs || Date.now() - 5 * 60 * 1000) - 5000;
    const entries = fs.readdirSync(/*turbopackIgnore: true*/ targetDir);
    const candidates: Array<{ fullPath: string; mtimeMs: number; size: number }> = [];

    for (const name of entries) {
      if (!name.endsWith('.webm')) continue;
      if (!/^(page@|[0-9a-f]{32})/i.test(name)) continue;
      const fullPath = path.join(/*turbopackIgnore: true*/ targetDir, name);
      try {
        const st = fs.statSync(/*turbopackIgnore: true*/ fullPath);
        if (st.size > 0 && st.mtimeMs >= cutoffMs) {
          candidates.push({ fullPath, mtimeMs: st.mtimeMs, size: st.size });
        }
      } catch {}
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
      const best = candidates[0];
      try {
        fs.renameSync(/*turbopackIgnore: true*/ best.fullPath, /*turbopackIgnore: true*/ finalPath);
      } catch {
        fs.copyFileSync(/*turbopackIgnore: true*/ best.fullPath, /*turbopackIgnore: true*/ finalPath);
      }
      return targetFileName;
    }
  } catch {}

  return undefined;
}



