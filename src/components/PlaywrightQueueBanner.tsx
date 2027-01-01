'use client';

import React, { useState } from 'react';
import { Loader2, Clock, X, ListOrdered, ChevronDown, ChevronUp } from 'lucide-react';
import { PlaywrightJobType, PlaywrightQueueSnapshot, ProfileItem } from '@/types';
import { useI18n } from '@/context/I18nThemeContext';

interface PlaywrightQueueBannerProps {
  queue: PlaywrightQueueSnapshot;
  onCancelJob: (jobId: string) => Promise<void>;
  profiles?: ProfileItem[];
}

export function getPlaywrightJobLabel(type: PlaywrightJobType, lang: string): string {
  const isVi = lang === 'vi';
  switch (type) {
    case 'publish_reel_fb':
      return isVi ? 'Đăng Reel FB' : 'Post FB Reel';
    case 'publish_reel_tiktok':
      return isVi ? 'Đăng TikTok' : 'Post TikTok';
    case 'publish_reel_youtube':
      return isVi ? 'Đăng YouTube Shorts' : 'Post YT Shorts';
    case 'publish_reel_zalo':
      return isVi ? 'Đăng Zalo Video' : 'Post Zalo';
    case 'comment_reel_fb':
      return isVi ? 'Bình luận Reel FB' : 'Comment FB Reel';
    case 'comment_reel_tiktok':
      return isVi ? 'Bình luận TikTok' : 'Comment TikTok';
    case 'comment_reel_youtube':
      return isVi ? 'Bình luận YouTube' : 'Comment YT';
    case 'comment_reel_zalo':
      return isVi ? 'Bình luận Zalo' : 'Comment Zalo';
    case 'publish_post_fb':
      return isVi ? 'Đăng bài FB' : 'Post FB Article';
    case 'comment_post_fb':
      return isVi ? 'Bình luận bài FB' : 'Comment FB Post';
    default:
      return type;
  }
}

function getJobTypeBadgeClass(type: PlaywrightJobType): string {
  if (type.includes('tiktok')) {
    return 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30';
  }
  if (type.includes('youtube')) {
    return 'bg-red-500/15 text-red-700 dark:text-red-300 border-red-500/30';
  }
  if (type.includes('zalo')) {
    return 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';
  }
  return 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30';
}

export default function PlaywrightQueueBanner({
  queue,
  onCancelJob,
  profiles,
}: PlaywrightQueueBannerProps) {
  const { lang } = useI18n();
  const [expanded, setExpanded] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  if (!queue.running && queue.queued.length === 0) {
    return null;
  }

  const getWorkspaceMeta = (profileId?: string) => {
    const id = profileId || 'default';
    const matched = profiles?.find((p) => p.id === id);
    return {
      id,
      label: matched?.brand_name || matched?.name || id,
      color: matched?.accent_color || '#6366f1',
    };
  };

  const totalCount = (queue.running ? 1 : 0) + queue.queued.length;

  return (
    <div className="mb-4 rounded-xl app-card border border-indigo-300/60 dark:border-indigo-700/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 shadow-xs space-y-2 text-xs">
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
            <ListOrdered className="w-3.5 h-3.5" />
          </div>
          <span className="font-semibold text-indigo-900 dark:text-indigo-200">
            {lang === 'vi'
              ? `Hàng đợi Playwright (Chạy tuần tự FIFO • ${totalCount} tác vụ)`
              : `Playwright Queue (FIFO Sequential • ${totalCount} tasks)`}
          </span>
        </div>

        {queue.queued.length > 0 && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="btn btn-xs btn-ghost text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1 cursor-pointer"
          >
            <span>
              {expanded
                ? (lang === 'vi' ? 'Thu gọn' : 'Collapse')
                : (lang === 'vi' ? `Xem ${queue.queued.length} đang chờ` : `Show ${queue.queued.length} queued`)}
            </span>
            {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        )}
      </div>

      {/* Currently running job */}
      {queue.running && (() => {
        const ws = getWorkspaceMeta(queue.running.profile_id);
        return (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/60 border border-indigo-200/70 dark:border-indigo-800/50">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-500 shrink-0" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 shrink-0">
              {lang === 'vi' ? 'Đang chạy' : 'Running'}
            </span>
            <span
              className="px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300/70 dark:border-slate-700"
              title={`profile_id: ${ws.id}`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: ws.color }}
              />
              {ws.label}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${getJobTypeBadgeClass(queue.running.type)}`}
            >
              {getPlaywrightJobLabel(queue.running.type, lang)}
            </span>
            <span
              className="truncate text-slate-700 dark:text-slate-200 font-medium"
              title={queue.running.target_label || queue.running.target_id}
            >
              {queue.running.target_label || queue.running.target_id}
            </span>
          </div>
        </div>
        );
      })()}

      {/* Queued jobs list */}
      {expanded && queue.queued.length > 0 && (
        <div className="space-y-1">
          {queue.queued.map((job, idx) => {
            const ws = getWorkspaceMeta(job.profile_id);
            return (
            <div
              key={job.id}
              className="flex items-center justify-between gap-2 px-2.5 py-1 rounded-lg bg-white/50 dark:bg-slate-900/40 border border-[var(--app-border)]/70"
            >
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <Clock className="w-3 h-3 text-slate-400 shrink-0" />
                <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  #{idx + 1}
                </span>
                <span
                  className="px-1.5 py-0.5 rounded border text-[10px] font-medium shrink-0 inline-flex items-center gap-1 bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-300/60 dark:border-slate-700"
                  title={`profile_id: ${ws.id}`}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: ws.color }}
                  />
                  {ws.label}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${getJobTypeBadgeClass(job.type)}`}
                >
                  {getPlaywrightJobLabel(job.type, lang)}
                </span>
                <span
                  className="truncate text-slate-600 dark:text-slate-300"
                  title={job.target_label || job.target_id}
                >
                  {job.target_label || job.target_id}
                </span>
              </div>

              <button
                type="button"
                disabled={cancellingId === job.id}
                onClick={async () => {
                  setCancellingId(job.id);
                  try {
                    await onCancelJob(job.id);
                  } finally {
                    setCancellingId(null);
                  }
                }}
                className="btn btn-xs btn-ghost text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 px-1.5 py-0.5 rounded inline-flex items-center gap-0.5 shrink-0 cursor-pointer"
                title={lang === 'vi' ? 'Hủy tác vụ đang chờ này' : 'Cancel queued task'}
              >
                {cancellingId === job.id ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <>
                    <X className="w-3 h-3" />
                    <span className="text-[10px]">{lang === 'vi' ? 'Hủy' : 'Cancel'}</span>
                  </>
                )}
              </button>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
