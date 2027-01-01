import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextRequest } from 'next/server';

export const DEFAULT_PROFILE_ID = 'default';
export const ACTIVE_PROFILE_COOKIE = 'active_profile_id';

const profileStorage = new AsyncLocalStorage<string>();

/**
 * Run a sync or async function inside a specific workspace/profile context.
 */
export function runWithProfile<T>(profileId: string | undefined | null, fn: () => T): T {
  const safeId = sanitizeProfileId(profileId) || DEFAULT_PROFILE_ID;
  return profileStorage.run(safeId, fn);
}

/**
 * Get the current active profileId from AsyncLocalStorage (defaults to 'default').
 */
export function getCurrentProfileId(): string {
  return profileStorage.getStore() || DEFAULT_PROFILE_ID;
}

/**
 * Sanitize a profileId to prevent path traversal or unexpected characters.
 */
export function sanitizeProfileId(raw?: string | null): string {
  if (!raw) return '';
  const cleaned = String(raw).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
  return cleaned.slice(0, 48);
}

/**
 * Resolve the requested profileId from NextRequest:
 * Priority: ?profileId= query -> x-profile-id header -> active_profile_id cookie -> 'default'
 */
export function resolveRequestProfileId(req?: NextRequest | Request | null): string {
  if (!req) return getCurrentProfileId();
  try {
    const url = new URL(req.url);
    const fromQuery = sanitizeProfileId(url.searchParams.get('profileId'));
    if (fromQuery) return fromQuery;

    const fromHeader = sanitizeProfileId(req.headers.get('x-profile-id'));
    if (fromHeader) return fromHeader;

    const cookieHeader = req.headers.get('cookie') || '';
    const match = cookieHeader.match(/(?:^|;\s*)active_profile_id=([^;]+)/);
    if (match && match[1]) {
      const fromCookie = sanitizeProfileId(decodeURIComponent(match[1]));
      if (fromCookie) return fromCookie;
    }
  } catch {
    // Fallback to default
  }
  return getCurrentProfileId();
}
