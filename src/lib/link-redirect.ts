import { isRedirectProxyEnabled } from './db';

/**
 * Tiện ích chuyển đổi liên kết trong phần bình luận (comment link) sang dạng:
 * https://financial-news.ezerway.com/go/?to=[target_url]&ref=[platform]&pid=[post_or_reel_id]&country=[VN|US|GB|SG|JP|IN]
 * Ngoại lệ: Nếu trùng domain (financial-news.ezerway.com hoặc ezerway.com) hoặc tắt Setting thì giữ nguyên.
 */

export const REDIRECT_BASE_DOMAIN = 'financial-news.ezerway.com';
export const REDIRECT_BASE_URL = `https://${REDIRECT_BASE_DOMAIN}/go/?to=`;

export interface RedirectTrackingMeta {
  ref?: string;
  pid?: string;
  country?: string;
}

/**
 * Kiểm tra xem một URL có thuộc cùng domain hay không
 */
export function isSameDomain(url: string): boolean {
  if (!url) return false;
  return /financial-news\.ezerway\.com/i.test(url) || /ezerway\.com/i.test(url);
}

function appendTrackingMeta(redirectUrl: string, meta?: RedirectTrackingMeta): string {
  if (!meta || (!meta.ref && !meta.pid && !meta.country)) return redirectUrl;
  try {
    const parsed = new URL(redirectUrl);
    if (meta.ref && !parsed.searchParams.has('ref')) {
      parsed.searchParams.set('ref', meta.ref);
    }
    if (meta.pid && !parsed.searchParams.has('pid')) {
      parsed.searchParams.set('pid', meta.pid);
    }
    if (meta.country && !parsed.searchParams.has('country')) {
      const normalizedCountry = meta.country.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
      if (normalizedCountry) {
        parsed.searchParams.set('country', normalizedCountry);
      }
    }
    return parsed.toString();
  } catch {
    return redirectUrl;
  }
}

/**
 * Chuyển đổi một URL đơn lẻ sang dạng https://financial-news.ezerway.com/go/?to=[target_url]
 */
export function convertToRedirectUrl(
  rawUrl: string,
  force = false,
  meta?: RedirectTrackingMeta
): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();

  // Nếu đã có tiền tố redirect thì chỉ bổ sung tham số tracking (ref/pid) nếu có
  if (trimmed.includes('/go/?to=') || trimmed.includes('/go?to=')) {
    return appendTrackingMeta(trimmed, meta);
  }

  // Kiểm tra setting bật/tắt proxy
  if (!force && !isRedirectProxyEnabled()) {
    return trimmed;
  }

  // Nếu trùng domain thì thôi
  if (isSameDomain(trimmed)) {
    return trimmed;
  }

  // Chỉ chuyển đổi các URL hợp lệ bắt đầu bằng http:// hoặc https://
  if (!/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  const base = `${REDIRECT_BASE_URL}${encodeURIComponent(trimmed)}`;
  return appendTrackingMeta(base, meta);
}

/**
 * Tự động tìm và chuyển đổi tất cả các đường link trong nội dung comment
 */
export function convertCommentLinks(
  content: string,
  force = false,
  meta?: RedirectTrackingMeta
): string {
  if (!content) return '';

  // Kiểm tra setting bật/tắt proxy
  if (!force && !isRedirectProxyEnabled()) {
    return content;
  }

  const urlRegex = /(https?:\/\/[^\s\)\],>"']+)/gi;

  return content.replace(urlRegex, (match) => {
    // Tách phần dấu câu cuối cùng nếu có (.,;) để tránh bị nuốt dấu câu của văn bản
    let cleanUrl = match;
    let trailingPunct = '';
    const punctMatch = match.match(/[.,;]+$/);
    if (punctMatch) {
      trailingPunct = punctMatch[0];
      cleanUrl = match.slice(0, -trailingPunct.length);
    }

    return convertToRedirectUrl(cleanUrl, force, meta) + trailingPunct;
  });
}
