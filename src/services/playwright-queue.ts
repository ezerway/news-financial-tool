import crypto from 'crypto';
import db, {
  logActivity,
  isAutoVideoPublishAfterPostEnabled,
} from '@/lib/db';
import {
  DEFAULT_PROFILE_ID,
  getCurrentProfileId,
  runWithProfile,
  sanitizeProfileId,
} from '@/lib/profile-context';
import {
  PlaywrightJob,
  PlaywrightJobType,
  PlaywrightQueueSnapshot,
  PostItem,
} from '@/types';
import {
  publishReelById,
  publishTikTokReelById,
  publishYouTubeReelById,
  publishZaloReelById,
  postCommentToPlatform,
  getReelById,
} from './reels';
import {
  executePublishAndComment,
  executeCommentOnly,
} from './playwright/fb-automation';
import { isChromeProfileInUse } from './playwright/session';

const HEARTBEAT_INTERVAL_MS = 10_000;
const STALE_HEARTBEAT_MS = 3 * 60 * 1000; // 3 minutes without heartbeat => considered dead/stale
const WORKER_RETRY_POLL_MS = 3_000;
const JOB_RETENTION_HOURS = 24;

interface QueueGlobalState {
  isWorkerLoopRunning: boolean;
  retryTimer: ReturnType<typeof setTimeout> | null;
}

const globalForQueue = globalThis as unknown as {
  __trendpulsePlaywrightQueueState?: QueueGlobalState;
};

function getQueueState(): QueueGlobalState {
  if (!globalForQueue.__trendpulsePlaywrightQueueState) {
    globalForQueue.__trendpulsePlaywrightQueueState = {
      isWorkerLoopRunning: false,
      retryTimer: null,
    };
  }
  return globalForQueue.__trendpulsePlaywrightQueueState;
}

function parseSqliteUtcDate(value?: string | null): number {
  if (!value) return 0;
  // SQLite CURRENT_TIMESTAMP produces "YYYY-MM-DD HH:MM:SS" in UTC
  const normalized = value.includes('T')
    ? value
    : `${value.replace(' ', 'T')}Z`;
  const ts = Date.parse(normalized);
  return Number.isNaN(ts) ? 0 : ts;
}

function isPidAlive(pid?: number | null): boolean {
  if (!pid || !Number.isFinite(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code;
    return code === 'EPERM';
  }
}

export interface EnqueueJobInput {
  type: PlaywrightJobType;
  targetId: string;
  targetLabel?: string | null;
  payload?: Record<string, unknown>;
  profileId?: string | null;
}

export interface EnqueueJobResult {
  job: PlaywrightJob;
  position: number; // 0 if currently running, >= 1 if queued
  alreadyQueued: boolean;
}

function getQueuePosition(jobId: string, status: string): number {
  if (status === 'running') return 0;
  if (status !== 'queued') return -1;
  const queuedRows = db
    .prepare(
      `SELECT id FROM playwright_jobs WHERE status = 'queued' ORDER BY created_at ASC, rowid ASC`
    )
    .all() as Array<{ id: string }>;
  const idx = queuedRows.findIndex((r) => r.id === jobId);
  return idx >= 0 ? idx + 1 : 1;
}

/**
 * Reset stuck 'publishing' status on the target record when a stale/crashed job is recovered.
 */
function resetStaleTargetStatus(job: PlaywrightJob, reason: string): void {
  try {
    if (job.type === 'publish_reel_fb') {
      db.prepare(
        `UPDATE reels SET status = 'failed', error_message = COALESCE(error_message, ?) WHERE id = ? AND status = 'publishing'`
      ).run(reason, job.target_id);
    } else if (job.type === 'publish_reel_tiktok') {
      db.prepare(
        `UPDATE reels SET tiktok_status = 'failed', tiktok_error_message = COALESCE(tiktok_error_message, ?) WHERE id = ? AND tiktok_status = 'publishing'`
      ).run(reason, job.target_id);
    } else if (job.type === 'publish_reel_youtube') {
      db.prepare(
        `UPDATE reels SET youtube_status = 'failed', youtube_error_message = COALESCE(youtube_error_message, ?) WHERE id = ? AND youtube_status = 'publishing'`
      ).run(reason, job.target_id);
    } else if (job.type === 'publish_reel_zalo') {
      db.prepare(
        `UPDATE reels SET zalo_status = 'failed', zalo_error_message = COALESCE(zalo_error_message, ?) WHERE id = ? AND zalo_status = 'publishing'`
      ).run(reason, job.target_id);
    } else if (job.type === 'publish_post_fb') {
      db.prepare(
        `UPDATE posts SET status = 'failed', error_message = COALESCE(error_message, ?) WHERE id = ? AND status = 'publishing'`
      ).run(reason, job.target_id);
    }
  } catch {
    // Non-fatal recovery cleanup
  }
}

/**
 * Recover any running jobs whose worker process died or stopped heartbeating.
 * Must be called inside or before claiming the next job.
 */
function recoverStaleRunningJobs(): number {
  const runningJobs = db
    .prepare(`SELECT * FROM playwright_jobs WHERE status = 'running'`)
    .all() as PlaywrightJob[];

  let recovered = 0;
  const now = Date.now();

  for (const job of runningJobs) {
    const pidDead = !isPidAlive(job.worker_pid);
    const lastBeat = parseSqliteUtcDate(job.heartbeat_at || job.started_at || job.created_at);
    const heartbeatExpired = lastBeat > 0 && now - lastBeat > STALE_HEARTBEAT_MS;

    if (pidDead || heartbeatExpired) {
      const reason = pidDead
        ? `Tiến trình xử lý (PID ${job.worker_pid ?? 'N/A'}) đã dừng đột ngột trước khi hoàn tất.`
        : 'Tác vụ quá hạn phản hồi (heartbeat timeout).';

      db.prepare(
        `UPDATE playwright_jobs
         SET status = 'failed',
             error_message = ?,
             finished_at = CURRENT_TIMESTAMP
         WHERE id = ? AND status = 'running'`
      ).run(reason, job.id);

      resetStaleTargetStatus(job, reason);
      logActivity(
        'WARN',
        'PLAYWRIGHT_QUEUE',
        `[Queue] Tự động thu hồi tác vụ bị treo [${job.id}] (${job.type} / ${job.target_id}): ${reason}`,
        undefined,
        job.profile_id || DEFAULT_PROFILE_ID
      );
      recovered++;
    }
  }

  return recovered;
}

/**
 * Atomically claim the next FIFO queued job across all Node processes via SQLite IMMEDIATE transaction.
 */
function claimNextJob(): PlaywrightJob | null {
  const claimTx = db.transaction((): PlaywrightJob | null => {
    recoverStaleRunningJobs();

    const activeRunning = db
      .prepare(`SELECT id FROM playwright_jobs WHERE status = 'running' LIMIT 1`)
      .get() as { id: string } | undefined;

    if (activeRunning) {
      return null;
    }

    const nextJob = db
      .prepare(
        `SELECT * FROM playwright_jobs
         WHERE status = 'queued'
         ORDER BY created_at ASC, rowid ASC
         LIMIT 1`
      )
      .get() as PlaywrightJob | undefined;

    if (!nextJob) {
      return null;
    }

    const updateRes = db
      .prepare(
        `UPDATE playwright_jobs
         SET status = 'running',
             worker_pid = ?,
             heartbeat_at = CURRENT_TIMESTAMP,
             started_at = CURRENT_TIMESTAMP
         WHERE id = ? AND status = 'queued'`
      )
      .run(process.pid, nextJob.id);

    if (updateRes.changes === 0) {
      return null;
    }

    return db
      .prepare(`SELECT * FROM playwright_jobs WHERE id = ?`)
      .get(nextJob.id) as PlaywrightJob;
  });

  return claimTx.immediate();
}

function hasQueuedJobs(): boolean {
  const row = db
    .prepare(`SELECT 1 AS ok FROM playwright_jobs WHERE status = 'queued' LIMIT 1`)
    .get() as { ok: number } | undefined;
  return Boolean(row);
}

function pruneOldFinishedJobs(): void {
  try {
    db.prepare(
      `DELETE FROM playwright_jobs
       WHERE status IN ('completed', 'failed', 'cancelled')
         AND finished_at IS NOT NULL
         AND finished_at < datetime('now', ?)`
    ).run(`-${JOB_RETENTION_HOURS} hours`);
  } catch {
    // Non-fatal cleanup
  }
}

function scheduleRetryIfNeeded(): void {
  const state = getQueueState();
  if (state.retryTimer) {
    clearTimeout(state.retryTimer);
    state.retryTimer = null;
  }

  if (hasQueuedJobs()) {
    state.retryTimer = setTimeout(() => {
      state.retryTimer = null;
      kickPlaywrightWorker();
    }, WORKER_RETRY_POLL_MS);
    if (typeof state.retryTimer.unref === 'function') {
      state.retryTimer.unref();
    }
  }
}

async function executeClaimedJob(job: PlaywrightJob): Promise<{
  success: boolean;
  result?: unknown;
  error?: string;
}> {
  let payload: Record<string, unknown> = {};
  if (job.payload_json) {
    try {
      payload = JSON.parse(job.payload_json);
    } catch {
      payload = {};
    }
  }

  const headless = payload.headless !== undefined ? Boolean(payload.headless) : true;
  const useOriginalAudio =
    payload.useOriginalAudio !== undefined ? Boolean(payload.useOriginalAudio) : undefined;
  const customComment = typeof payload.customComment === 'string' ? payload.customComment : undefined;

  switch (job.type) {
    case 'publish_reel_fb': {
      const reel = getReelById(job.target_id);
      if (!reel) return { success: false, error: 'Reel không tồn tại hoặc đã bị xóa' };
      const res = await publishReelById(job.target_id, {
        headless,
        syncOtherPlatforms: false,
        useOriginalAudio,
      });
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'publish_reel_tiktok': {
      const reel = getReelById(job.target_id);
      if (!reel) return { success: false, error: 'Reel không tồn tại hoặc đã bị xóa' };
      const res = await publishTikTokReelById(job.target_id, { headless, useOriginalAudio });
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'publish_reel_youtube': {
      const reel = getReelById(job.target_id);
      if (!reel) return { success: false, error: 'Reel không tồn tại hoặc đã bị xóa' };
      const res = await publishYouTubeReelById(job.target_id, { headless, useOriginalAudio });
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'publish_reel_zalo': {
      const reel = getReelById(job.target_id);
      if (!reel) return { success: false, error: 'Reel không tồn tại hoặc đã bị xóa' };
      const res = await publishZaloReelById(job.target_id, { headless });
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'comment_reel_fb': {
      const res = await postCommentToPlatform('facebook', job.target_id, customComment);
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'comment_reel_tiktok': {
      const res = await postCommentToPlatform('tiktok', job.target_id, customComment);
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'comment_reel_youtube': {
      const res = await postCommentToPlatform('youtube', job.target_id, customComment);
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'comment_reel_zalo': {
      const res = await postCommentToPlatform('zalo', job.target_id, customComment);
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || res.message),
      };
    }

    case 'publish_post_fb': {
      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(job.target_id) as
        | (Record<string, unknown> & { source_urls?: string | null; image_paths?: string | null })
        | undefined;
      if (!row) {
        return { success: false, error: 'Bài viết không tồn tại hoặc đã bị xóa' };
      }
      let parsedImagePaths: string[] = [];
      if (row.image_paths) {
        try {
          const parsed = JSON.parse(row.image_paths);
          if (Array.isArray(parsed)) parsedImagePaths = parsed.filter((x): x is string => typeof x === 'string');
        } catch {}
      }
      const post: PostItem = {
        ...(row as unknown as PostItem),
        source_urls: row.source_urls ? JSON.parse(row.source_urls) : [],
        image_paths: parsedImagePaths,
      };
      const force = Boolean(payload.force);
      const triggerAutoVideo = payload.triggerAutoVideo !== false;

      const res = await executePublishAndComment(post, {
        headless,
        force,
      });

      // Nếu bài viết xuất bản thành công và bật tự động tạo & đăng video -> render video và đưa các nền tảng vào hàng đợi
      if (res.success && post.trend_id && triggerAutoVideo && isAutoVideoPublishAfterPostEnabled()) {
        import('./video/auto-video-publisher')
          .then(({ handleAutoVideoGenerationAndPublishing }) =>
            handleAutoVideoGenerationAndPublishing(post.trend_id!, { headless })
          )
          .catch((vErr: unknown) => {
            const msg = vErr instanceof Error ? vErr.message : String(vErr);
            logActivity(
              'WARN',
              'AUTO_VIDEO',
              `[Background] Lỗi tự tạo/đăng video cho xu hướng [${post.trend_id}]: ${msg}`
            );
          });
      }

      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || 'Xuất bản bài viết thất bại'),
      };
    }

    case 'comment_post_fb': {
      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(job.target_id) as
        | (Record<string, unknown> & { source_urls?: string | null })
        | undefined;
      if (!row) {
        return { success: false, error: 'Bài viết không tồn tại hoặc đã bị xóa' };
      }
      const post: PostItem = {
        ...(row as unknown as PostItem),
        source_urls: row.source_urls ? JSON.parse(row.source_urls) : [],
      };
      const postUrl = typeof payload.postUrl === 'string' && payload.postUrl.trim()
        ? payload.postUrl.trim()
        : undefined;
      const res = await executeCommentOnly(post, {
        postUrl,
        headless,
      });
      return {
        success: res.success,
        result: res,
        error: res.success ? undefined : (res.error || 'Bình luận bài viết thất bại'),
      };
    }

    default:
      return { success: false, error: `Loại tác vụ không hỗ trợ: ${String(job.type)}` };
  }
}

async function runWorkerLoop(): Promise<void> {
  const state = getQueueState();
  if (state.isWorkerLoopRunning) return;
  state.isWorkerLoopRunning = true;

  try {
    while (true) {
      const job = claimNextJob();
      if (!job) {
        break;
      }

      const jobProfileId = job.profile_id || DEFAULT_PROFILE_ID;
      logActivity(
        'INFO',
        'PLAYWRIGHT_QUEUE',
        `[Queue] Bắt đầu chạy tuần tự [${job.type}] cho "${job.target_label || job.target_id}" (${job.id})...`,
        undefined,
        jobProfileId
      );

      const heartbeatTimer = setInterval(() => {
        try {
          db.prepare(
            `UPDATE playwright_jobs SET heartbeat_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'running'`
          ).run(job.id);
        } catch {
          // Ignore transient DB busy during heartbeat
        }
      }, HEARTBEAT_INTERVAL_MS);

      if (typeof heartbeatTimer.unref === 'function') {
        heartbeatTimer.unref();
      }

      try {
        const outcome = await runWithProfile(jobProfileId, () => executeClaimedJob(job));
        const resultJson = outcome.result !== undefined ? JSON.stringify(outcome.result) : null;

        db.prepare(
          `UPDATE playwright_jobs
           SET status = ?,
               result_json = ?,
               error_message = ?,
               heartbeat_at = CURRENT_TIMESTAMP,
               finished_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        ).run(
          outcome.success ? 'completed' : 'failed',
          resultJson,
          outcome.error || null,
          job.id
        );
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        db.prepare(
          `UPDATE playwright_jobs
           SET status = 'failed',
               error_message = ?,
               heartbeat_at = CURRENT_TIMESTAMP,
               finished_at = CURRENT_TIMESTAMP
           WHERE id = ?`
        ).run(errorMsg, job.id);
        logActivity(
          'ERROR',
          'PLAYWRIGHT_QUEUE',
          `[Queue] Lỗi ngoại lệ khi chạy [${job.type}] (${job.id}): ${errorMsg}`,
          undefined,
          jobProfileId
        );
      } finally {
        clearInterval(heartbeatTimer);
      }
    }

    pruneOldFinishedJobs();
  } finally {
    state.isWorkerLoopRunning = false;
    scheduleRetryIfNeeded();
  }
}

/**
 * Trigger the background sequential queue worker in this Node process.
 */
export function kickPlaywrightWorker(): void {
  const state = getQueueState();
  if (state.isWorkerLoopRunning) return;
  void runWorkerLoop();
}

/**
 * Add a Playwright job to the persistent FIFO queue (deduplicates active queued/running jobs).
 */
export function enqueuePlaywrightJob(input: EnqueueJobInput): EnqueueJobResult {
  const enqueueTx = db.transaction((): EnqueueJobResult => {
    recoverStaleRunningJobs();

    const existing = db
      .prepare(
        `SELECT * FROM playwright_jobs
         WHERE target_id = ? AND type = ? AND status IN ('queued', 'running')
         ORDER BY created_at ASC, rowid ASC
         LIMIT 1`
      )
      .get(input.targetId, input.type) as PlaywrightJob | undefined;

    if (existing) {
      return {
        job: existing,
        position: getQueuePosition(existing.id, existing.status),
        alreadyQueued: true,
      };
    }

    const id = `job_${crypto.randomBytes(6).toString('hex')}`;
    const payloadJson = input.payload ? JSON.stringify(input.payload) : null;
    const label = input.targetLabel ? String(input.targetLabel).slice(0, 120) : null;
    const profileId = sanitizeProfileId(input.profileId) || getCurrentProfileId();

    db.prepare(
      `INSERT INTO playwright_jobs (id, profile_id, type, target_id, target_label, payload_json, status)
       VALUES (?, ?, ?, ?, ?, ?, 'queued')`
    ).run(id, profileId, input.type, input.targetId, label, payloadJson);

    const inserted = db
      .prepare(`SELECT * FROM playwright_jobs WHERE id = ?`)
      .get(id) as PlaywrightJob;

    return {
      job: inserted,
      position: getQueuePosition(inserted.id, inserted.status),
      alreadyQueued: false,
    };
  });

  const result = enqueueTx.immediate();

  if (!result.alreadyQueued) {
    logActivity(
      'INFO',
      'PLAYWRIGHT_QUEUE',
      `[Queue] Đã xếp hàng [${input.type}] cho "${input.targetLabel || input.targetId}" (vị trí #${result.position}).`,
      undefined,
      result.job.profile_id || DEFAULT_PROFILE_ID
    );
  }

  kickPlaywrightWorker();
  return result;
}

/**
 * Enqueue a job and wait until it completes/fails/cancels (useful for cron/CLI flows).
 */
export async function enqueueAndWaitPlaywrightJob<T = Record<string, unknown>>(
  input: EnqueueJobInput,
  options?: { timeoutMs?: number; pollMs?: number }
): Promise<{
  job: PlaywrightJob;
  success: boolean;
  result?: T;
  error?: string;
}> {
  const { job } = enqueuePlaywrightJob(input);
  const timeoutMs = options?.timeoutMs ?? 20 * 60 * 1000; // 20 minutes max wait including queue time
  const pollMs = options?.pollMs ?? 1500;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    kickPlaywrightWorker();
    const current = db
      .prepare(`SELECT * FROM playwright_jobs WHERE id = ?`)
      .get(job.id) as PlaywrightJob | undefined;

    if (!current) {
      return { job, success: false, error: 'Tác vụ không còn tồn tại trong hàng đợi' };
    }

    if (current.status === 'completed' || current.status === 'failed' || current.status === 'cancelled') {
      let parsedResult: T | undefined;
      if (current.result_json) {
        try {
          parsedResult = JSON.parse(current.result_json) as T;
        } catch {
          parsedResult = undefined;
        }
      }
      return {
        job: current,
        success: current.status === 'completed',
        result: parsedResult,
        error: current.error_message || undefined,
      };
    }

    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  const latest =
    (db.prepare(`SELECT * FROM playwright_jobs WHERE id = ?`).get(job.id) as PlaywrightJob | undefined) ||
    job;
  return {
    job: latest,
    success: false,
    error: 'Hết thời gian chờ tác vụ trong hàng đợi Playwright',
  };
}

/**
 * Cancel a queued job (cannot cancel a job that is already running).
 */
export function cancelQueuedJob(jobId: string): {
  cancelled: boolean;
  reason?: string;
} {
  const existing = db
    .prepare(`SELECT * FROM playwright_jobs WHERE id = ?`)
    .get(jobId) as PlaywrightJob | undefined;

  if (!existing) {
    return { cancelled: false, reason: 'Tác vụ không tồn tại' };
  }

  if (existing.status !== 'queued') {
    return {
      cancelled: false,
      reason:
        existing.status === 'running'
          ? 'Tác vụ đang chạy, không thể hủy ngang'
          : `Tác vụ đã ở trạng thái "${existing.status}"`,
    };
  }

  const res = db
    .prepare(
      `UPDATE playwright_jobs
       SET status = 'cancelled',
           error_message = 'Đã hủy bởi người dùng',
           finished_at = CURRENT_TIMESTAMP
       WHERE id = ? AND status = 'queued'`
    )
    .run(jobId);

  if (res.changes > 0) {
    logActivity(
      'INFO',
      'PLAYWRIGHT_QUEUE',
      `[Queue] Người dùng đã hủy tác vụ chờ [${existing.type}] cho "${existing.target_label || existing.target_id}".`,
      undefined,
      existing.profile_id || DEFAULT_PROFILE_ID
    );
    return { cancelled: true };
  }

  return { cancelled: false, reason: 'Tác vụ vừa bắt đầu chạy' };
}

/**
 * Cancel all pending queued jobs for a given reel/post ID (e.g. when deleted).
 */
export function cancelQueuedJobsForTarget(targetId: string): number {
  try {
    const res = db
      .prepare(
        `UPDATE playwright_jobs
         SET status = 'cancelled',
             error_message = 'Bản ghi đích đã bị xóa',
             finished_at = CURRENT_TIMESTAMP
         WHERE target_id = ? AND status = 'queued'`
      )
      .run(targetId);
    return res.changes;
  } catch {
    return 0;
  }
}

/**
 * Return current snapshot of the Playwright FIFO queue (running, queued, and recent finished jobs).
 */
export function getPlaywrightQueueSnapshot(): PlaywrightQueueSnapshot {
  recoverStaleRunningJobs();

  const running =
    (db
      .prepare(`SELECT * FROM playwright_jobs WHERE status = 'running' ORDER BY started_at ASC LIMIT 1`)
      .get() as PlaywrightJob | undefined) || null;

  const queued = db
    .prepare(`SELECT * FROM playwright_jobs WHERE status = 'queued' ORDER BY created_at ASC, rowid ASC`)
    .all() as PlaywrightJob[];

  const recent = db
    .prepare(
      `SELECT * FROM playwright_jobs
       WHERE status IN ('completed', 'failed', 'cancelled')
       ORDER BY finished_at DESC, rowid DESC
       LIMIT 15`
    )
    .all() as PlaywrightJob[];

  // Ensure worker is running if there are queued items and nothing running
  if (!running && queued.length > 0) {
    kickPlaywrightWorker();
  }

  return { running, queued, recent };
}

/**
 * Chờ cho đến khi không còn tác vụ Playwright nào đang chạy (cả trong bảng playwright_jobs lẫn Chromium profile lock).
 * Tuyệt đối KHÔNG kill tiến trình Playwright đang chạy.
 */
export async function waitForPlaywrightIdle(options?: {
  pollMs?: number;
  maxWaitMs?: number;
  onWaitLog?: (msg: string) => void;
}): Promise<{ waitedMs: number; timedOut: boolean }> {
  const pollMs = options?.pollMs ?? 5_000;
  const maxWaitMs = options?.maxWaitMs ?? 25 * 60 * 1000; // Tối đa 25 phút
  const startMs = Date.now();
  let lastLogMs = 0;

  while (true) {
    recoverStaleRunningJobs();

    const runningJob = db
      .prepare(`SELECT id, type, target_id, target_label, worker_pid FROM playwright_jobs WHERE status = 'running' LIMIT 1`)
      .get() as Pick<PlaywrightJob, 'id' | 'type' | 'target_id' | 'target_label' | 'worker_pid'> | undefined;

    const chromeBusy = isChromeProfileInUse();

    if (!runningJob && !chromeBusy) {
      const waitedMs = Date.now() - startMs;
      if (waitedMs > 0) {
        const doneMsg = `Playwright đã hoàn tất sau ${Math.round(waitedMs / 1000)}s chờ, tiếp tục chạy chu kỳ mới.`;
        options?.onWaitLog?.(doneMsg);
        logActivity('INFO', 'AUTO', `[Cron Wait] ${doneMsg}`);
      }
      return { waitedMs, timedOut: false };
    }

    const elapsedMs = Date.now() - startMs;
    if (elapsedMs >= maxWaitMs) {
      const timeoutMsg = `Đã chờ quá ${Math.round(maxWaitMs / 60000)} phút nhưng Playwright vẫn đang bận; tiếp tục xếp hàng tuần tự.`;
      options?.onWaitLog?.(timeoutMsg);
      logActivity('WARN', 'AUTO', `[Cron Wait] ${timeoutMsg}`);
      return { waitedMs: elapsedMs, timedOut: true };
    }

    if (lastLogMs === 0 || Date.now() - lastLogMs >= 60_000) {
      const reason = runningJob
        ? `job ${runningJob.type} (${runningJob.target_label || runningJob.target_id}, PID ${runningJob.worker_pid || '?'})`
        : 'trình duyệt Chromium đang mở trên browser-profile';
      const msg = `Đang có tiến trình Playwright hoạt động (${reason}) — chờ chạy xong trước khi bắt đầu chu kỳ mới (đã chờ ${Math.round(elapsedMs / 1000)}s)...`;
      options?.onWaitLog?.(msg);
      if (lastLogMs === 0) {
        logActivity('INFO', 'AUTO', `[Cron Wait] ${msg}`);
      }
      lastLogMs = Date.now();
    }

    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
}
