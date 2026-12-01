'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Header from '@/components/Header';
import StatsCards from '@/components/StatsCards';
import OverviewReelsSection from '@/components/OverviewReelsSection';
import TrendsTab from '@/components/TrendsTab';
import PostsTab from '@/components/PostsTab';
import ReelsTab from '@/components/ReelsTab';
import SettingsTab from '@/components/SettingsTab';
import FacebookConnectModal from '@/components/FacebookConnectModal';
import PlaywrightQueueBanner, { getPlaywrightJobLabel } from '@/components/PlaywrightQueueBanner';
import { TrendItem, PostItem, ReelItem, ActivityLog, PlaywrightQueueSnapshot } from '@/types';
import { formatTime } from '@/lib/date';
import { useI18n } from '@/context/I18nThemeContext';
import { ToastContainer, ToastItem, ToastType } from '@/components/Toast';
import { showBrowserNotification } from '@/lib/browser-notifications';
import {
  TrendingUp,
  FileText,
  Film,
  Palette,
  Activity,
  Settings,
  Sparkles,
  ArrowRight,
  CheckCircle,
  Play,
  Info,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';

export default function DashboardPage() {
  const { t, lang } = useI18n();
  const [activeTab, setActiveTab] = useState<'overview' | 'trends' | 'posts' | 'reels' | 'settings'>('overview');
  const [settingsSubTab, setSettingsSubTab] = useState<'general' | 'templates' | 'logs'>('general');
  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [reels, setReels] = useState<ReelItem[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [logsLimit, setLogsLimit] = useState<string>('200');
  const logsLimitRef = useRef(logsLimit);
  logsLimitRef.current = logsLimit;
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [fbStatus, setFbStatus] = useState({
    loggedIn: false,
    username: '',
    message: lang === 'vi' ? 'Đang kiểm tra...' : 'Checking...',
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isRunningCycle, setIsRunningCycle] = useState(false);
  const [isCrawling, setIsCrawling] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [isRetryingAll, setIsRetryingAll] = useState<boolean>(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [publishingReelId, setPublishingReelId] = useState<string | null>(null);
  const [publishingTikTokId, setPublishingTikTokId] = useState<string | null>(null);
  const [publishingYouTubeId, setPublishingYouTubeId] = useState<string | null>(null);
  const [publishingZaloId, setPublishingZaloId] = useState<string | null>(null);
  const [commentingReelId, setCommentingReelId] = useState<string | null>(null);
  const [commentingTikTokId, setCommentingTikTokId] = useState<string | null>(null);
  const [commentingYouTubeId, setCommentingYouTubeId] = useState<string | null>(null);
  const [commentingZaloId, setCommentingZaloId] = useState<string | null>(null);
  const [commentingId, setCommentingId] = useState<string | null>(null);
  const [generatingVideoId, setGeneratingVideoId] = useState<string | null>(null);
  const [isBatchGeneratingVideos, setIsBatchGeneratingVideos] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isFbModalOpen, setIsFbModalOpen] = useState(false);
  const [fbTargetUrlForModal, setFbTargetUrlForModal] = useState<string | undefined>(undefined);
  const [playwrightQueue, setPlaywrightQueue] = useState<PlaywrightQueueSnapshot>({
    running: null,
    queued: [],
    recent: [],
  });
  const seenFinishedJobIdsRef = useRef<Set<string> | null>(null);
  const langRef = useRef(lang);
  langRef.current = lang;

  const showToast = useCallback((text: string, type: ToastType = 'info', title?: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, type, title }]);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Fetch all dashboard data
  const fetchData = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [trendsRes, postsRes, reelsRes, logsRes, settingsRes, queueRes] = await Promise.all([
        fetch('/api/trends'),
        fetch('/api/posts'),
        fetch('/api/reels'),
        fetch(`/api/logs?limit=${encodeURIComponent(logsLimitRef.current)}`),
        fetch('/api/settings'),
        fetch('/api/queue'),
      ]);

      if (trendsRes.ok) {
        const data = await trendsRes.json();
        setTrends(data.trends || []);
      }
      if (postsRes.ok) {
        const data = await postsRes.json();
        setPosts(data.posts || []);
      }
      if (reelsRes.ok) {
        const data = await reelsRes.json();
        setReels(data.reels || []);
      }
      if (logsRes.ok) {
        const data = await logsRes.json();
        setLogs(data.logs || []);
      }
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        setSettings(data.settings || {});
        if (data.fbStatus) setFbStatus(data.fbStatus);
      }
      if (queueRes.ok) {
        const qData = await queueRes.json();
        if (qData.success) {
          const snapshot: PlaywrightQueueSnapshot = {
            running: qData.running || null,
            queued: qData.queued || [],
            recent: qData.recent || [],
          };
          if (seenFinishedJobIdsRef.current === null) {
            seenFinishedJobIdsRef.current = new Set(snapshot.recent.map((j) => j.id));
          }
          setPlaywrightQueue(snapshot);
        }
      }
    } catch (err: any) {
      console.error('Fetch error:', err);
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, []);

  const fetchQueue = useCallback(async () => {
    try {
      const res = await fetch('/api/queue');
      if (!res.ok) return;
      const data = await res.json();
      if (!data.success) return;

      const snapshot: PlaywrightQueueSnapshot = {
        running: data.running || null,
        queued: data.queued || [],
        recent: data.recent || [],
      };

      if (seenFinishedJobIdsRef.current === null) {
        seenFinishedJobIdsRef.current = new Set(snapshot.recent.map((j) => j.id));
      } else {
        let shouldRefreshData = false;
        const currentLang = langRef.current;

        for (const job of snapshot.recent) {
          if (!seenFinishedJobIdsRef.current.has(job.id)) {
            seenFinishedJobIdsRef.current.add(job.id);
            if (job.status === 'completed' || job.status === 'failed') {
              shouldRefreshData = true;
              const actionLabel = getPlaywrightJobLabel(job.type, currentLang);
              const targetLabel = job.target_label || job.target_id;
              let resultUrl: string | undefined;
              if (job.result_json) {
                try {
                  const parsed = JSON.parse(job.result_json);
                  resultUrl = parsed?.reelUrl || parsed?.tiktokUrl || parsed?.youtubeUrl || parsed?.zaloUrl || parsed?.fbPostUrl;
                } catch {}
              }

              if (job.status === 'completed') {
                showToast(
                  currentLang === 'vi'
                    ? `${actionLabel} thành công: ${targetLabel}`
                    : `${actionLabel} succeeded: ${targetLabel}`,
                  'success'
                );
                showBrowserNotification(`✅ ${actionLabel}`, {
                  body: targetLabel,
                  url: resultUrl,
                });
              } else {
                const errText = job.error_message || (currentLang === 'vi' ? 'Có lỗi xảy ra' : 'An error occurred');
                showToast(
                  currentLang === 'vi'
                    ? `${actionLabel} thất bại: ${errText}`
                    : `${actionLabel} failed: ${errText}`,
                  'error'
                );
                showBrowserNotification(`❌ ${actionLabel}`, {
                  body: `${targetLabel}: ${errText}`,
                });
              }
            }
          }
        }

        if (shouldRefreshData) {
          void fetchData(true);
        }
      }

      setPlaywrightQueue(snapshot);
    } catch {
      // Ignore transient poll errors
    }
  }, [fetchData, showToast]);

  // Poll queue rapidly while there are running or queued Playwright tasks
  const hasActiveQueueJobs = Boolean(playwrightQueue.running || playwrightQueue.queued.length > 0);
  useEffect(() => {
    if (!hasActiveQueueJobs) return;
    const timer = setInterval(() => {
      void fetchQueue();
    }, 2500);
    return () => clearInterval(timer);
  }, [hasActiveQueueJobs, fetchQueue]);

  const handleCancelQueueJob = useCallback(
    async (jobId: string) => {
      try {
        const res = await fetch(`/api/queue/${jobId}`, { method: 'DELETE' });
        const data = await res.json();
        if (res.ok && data.success) {
          showToast(
            lang === 'vi' ? 'Đã hủy tác vụ khỏi hàng đợi.' : 'Cancelled queued task.',
            'info'
          );
          await fetchQueue();
        } else {
          showToast(
            data.error || (lang === 'vi' ? 'Không thể hủy tác vụ' : 'Could not cancel task'),
            'error'
          );
          await fetchQueue();
        }
      } catch (err: any) {
        showToast(err.message || 'Error cancelling task', 'error');
      }
    },
    [fetchQueue, lang, showToast]
  );

  // Active running IDs derived from live Playwright queue (combined with brief local state while enqueuing)
  const activePublishingPostId =
    playwrightQueue.running?.type === 'publish_post_fb'
      ? playwrightQueue.running.target_id
      : publishingId;
  const activeCommentingPostId =
    playwrightQueue.running?.type === 'comment_post_fb'
      ? playwrightQueue.running.target_id
      : commentingId;
  const activePublishingReelId =
    playwrightQueue.running?.type === 'publish_reel_fb'
      ? playwrightQueue.running.target_id
      : publishingReelId;
  const activePublishingTikTokId =
    playwrightQueue.running?.type === 'publish_reel_tiktok'
      ? playwrightQueue.running.target_id
      : publishingTikTokId;
  const activePublishingYouTubeId =
    playwrightQueue.running?.type === 'publish_reel_youtube'
      ? playwrightQueue.running.target_id
      : publishingYouTubeId;
  const activePublishingZaloId =
    playwrightQueue.running?.type === 'publish_reel_zalo'
      ? playwrightQueue.running.target_id
      : publishingZaloId;
  const activeCommentingReelId =
    playwrightQueue.running?.type === 'comment_reel_fb'
      ? playwrightQueue.running.target_id
      : commentingReelId;
  const activeCommentingTikTokId =
    playwrightQueue.running?.type === 'comment_reel_tiktok'
      ? playwrightQueue.running.target_id
      : commentingTikTokId;
  const activeCommentingYouTubeId =
    playwrightQueue.running?.type === 'comment_reel_youtube'
      ? playwrightQueue.running.target_id
      : commentingYouTubeId;
  const activeCommentingZaloId =
    playwrightQueue.running?.type === 'comment_reel_zalo'
      ? playwrightQueue.running.target_id
      : commentingZaloId;

  // Auto-refresh interval (in seconds: 0 = off, 15, 30, 60, 120)
  const [autoRefreshInterval, setAutoRefreshInterval] = useState<number>(30);
  const [secondsUntilRefresh, setSecondsUntilRefresh] = useState<number>(30);

  // Load saved preference on mount
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('trendpulse_auto_refresh');
      if (saved !== null) {
        const val = parseInt(saved, 10);
        setAutoRefreshInterval(val);
        setSecondsUntilRefresh(val > 0 ? val : 0);
      }
    }
  }, []);

  const handleChangeAutoRefresh = (seconds: number) => {
    setAutoRefreshInterval(seconds);
    setSecondsUntilRefresh(seconds);
    if (typeof window !== 'undefined') {
      localStorage.setItem('trendpulse_auto_refresh', seconds.toString());
    }
    if (seconds > 0) {
      showToast(`Đã bật tự động làm mới: mỗi ${seconds >= 60 ? `${seconds / 60} phút` : `${seconds}s`}`, 'info');
    } else {
      showToast('Đã tắt tự động làm mới', 'info');
    }
  };

  // Timer loop for auto-refresh
  useEffect(() => {
    if (autoRefreshInterval <= 0) return;

    setSecondsUntilRefresh(autoRefreshInterval);

    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) {
        return;
      }

      setSecondsUntilRefresh((prev) => {
        if (prev <= 1) {
          fetchData(true);
          return autoRefreshInterval;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [autoRefreshInterval, fetchData]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && autoRefreshInterval > 0) {
        fetchData(true);
        setSecondsUntilRefresh(autoRefreshInterval);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [autoRefreshInterval, fetchData]);

  useEffect(() => {
    fetchData();
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab');
      if (tabParam && ['overview', 'trends', 'posts', 'logs', 'settings'].includes(tabParam)) {
        setActiveTab(tabParam as any);
      }
    }
  }, [fetchData]);

  // Crawl trends handler
  const handleCrawl = async (geo: string) => {
    setIsCrawling(true);
    showToast(
      lang === 'vi'
        ? `Đang cào xu hướng Kinh doanh & Tài chính cho ${geo}...`
        : `Crawling Business & Finance trends for ${geo}...`,
      'info'
    );
    try {
      const res = await fetch('/api/trends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geo }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(
          lang === 'vi'
            ? `Đã cào thành công ${data.count} xu hướng Kinh doanh & Tài chính!`
            : `Successfully crawled ${data.count} Business & Finance trends!`,
          'success'
        );
        await fetchData();
      } else {
        showToast(`${lang === 'vi' ? 'Lỗi cào dữ liệu' : 'Crawl error'}: ${data.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi mạng' : 'Network error'}: ${err.message}`, 'error');
    } finally {
      setIsCrawling(false);
    }
  };

  // Generate AI post handler
  const handleGenerate = async (trendId: string, force = false) => {
    setGeneratingId(trendId);
    showToast(
      force
        ? (lang === 'vi' ? 'Đang viết lại bài đăng bằng AI...' : 'Regenerating post with AI...')
        : (lang === 'vi' ? 'Đang tạo bài viết và comment nguồn bằng AI...' : 'Generating post and source comment with AI...'),
      'info'
    );
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trendId, force }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(force ? 'Đã viết lại xong bài viết!' : 'Đã tạo xong bài viết và bình luận nguồn!', 'success');
        await fetchData();
        setActiveTab('posts');
      } else {
        showToast(`Lỗi tạo bài viết: ${data.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi mạng: ${err.message}`, 'error');
    } finally {
      setGeneratingId(null);
    }
  };

  // Regenerate Post handler
  const handleRegeneratePost = async (postId: string) => {
    showToast('Đang phân tích tin tức và viết lại nội dung bài đăng...', 'info');
    try {
      const res = await fetch(`/api/posts/${postId}/regenerate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (data.success) {
        showToast('Đã viết lại bài đăng thành công!', 'success');
        if (data.post) {
          setPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
        }
        await fetchData(true);
      } else {
        showToast(`Lỗi viết lại bài viết: ${data.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi mạng: ${err.message}`, 'error');
    }
  };

  // Generate 9:16 Video handler
  const handleGenerateVideo = async (
    trendId: string,
    force = false,
    templateId?: string,
    customScript?: any
  ) => {
    setGeneratingVideoId(trendId);
    showToast('Đang tạo video dọc 9:16 bản tin...', 'info');
    try {
      const res = await fetch(`/api/trends/${trendId}/generate-video`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force, templateId, script: customScript }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message || 'Đã tạo xong video 9:16!', 'success');
        await fetchData(true);
      } else {
        showToast(`Lỗi tạo video: ${data.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi mạng: ${err.message}`, 'error');
    } finally {
      setGeneratingVideoId(null);
    }
  };

  // Batch Generate 9:16 Videos handler
  const handleBatchGenerateVideos = async (templateId?: string, limit = 5) => {
    setIsBatchGeneratingVideos(true);
    showToast('Đang tạo video hàng loạt cho các xu hướng chưa có video...', 'info');
    try {
      const res = await fetch('/api/trends/generate-videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ limit, templateId }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(data.message, 'success');
        await fetchData(true);
      } else {
        showToast(`Lỗi tạo video hàng loạt: ${data.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi mạng: ${err.message}`, 'error');
    } finally {
      setIsBatchGeneratingVideos(false);
    }
  };

  // Find sources for trend handler
  const handleFindSources = async (trendId: string) => {
    showToast('Đang tìm bài báo nguồn cho xu hướng...', 'info');
    try {
      const res = await fetch('/api/trends/find-sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trendId }),
      });
      const data = await res.json();
      if (data.success) {
        showToast(`Đã tìm thấy ${data.count} liên kết báo chí nguồn!`, 'success');
        await fetchData();
      } else {
        showToast(data.error || 'Không tìm thấy link nguồn', 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi: ${err.message}`, 'error');
    }
  };

  // Retry finding sources and publish handler
  const handleRetryAndPublish = async (trendId?: string, allMissing?: boolean) => {
    if (trendId) setRetryingId(trendId);
    if (allMissing) setIsRetryingAll(true);

    showToast(
      allMissing
        ? 'Đang quét và chạy lại tìm nguồn & đăng bài hàng loạt...'
        : 'Đang tìm link báo chí nguồn và tiến hành đăng bài lên Facebook...',
      'info'
    );

    try {
      const res = await fetch('/api/trends/retry-publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trendId, allMissing }),
      });
      const data = await res.json();
      if (data.success) {
        if (allMissing) {
          const processed = data.result?.processed || 0;
          const successful = data.result?.successfulCount || 0;
          showToast(
            `Đã hoàn thành quét: ${successful}/${processed} bài tìm nguồn và đăng thành công!`,
            successful > 0 ? 'success' : 'warning'
          );
        } else {
          showToast(
            data.result?.message || 'Đã tìm nguồn và xuất bản bài viết thành công!',
            data.result?.success ? 'success' : 'warning'
          );
        }
        await fetchData();
      } else {
        showToast(data.error || 'Có lỗi xảy ra khi chạy lại', 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi: ${err.message}`, 'error');
    } finally {
      if (trendId) setRetryingId(null);
      if (allMissing) setIsRetryingAll(false);
    }
  };

  // Delete trend handler
  const handleDeleteTrend = async (trendId: string) => {
    // Optimistic update
    setTrends((prev) => prev.filter((t) => t.id !== trendId));

    try {
      const res = await fetch(`/api/trends/${trendId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(data.message || 'Đã xóa xu hướng thành công!', 'success');
        await fetchData();
      } else {
        showToast(`Lỗi xóa xu hướng: ${data.error || 'Không thể xóa'}`, 'error');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
      await fetchData();
    }
  };

  const notifyQueueEnqueue = (
    resData: { queued?: boolean; alreadyQueued?: boolean; position?: number },
    actionLabelVi: string,
    actionLabelEn: string
  ) => {
    const label = lang === 'vi' ? actionLabelVi : actionLabelEn;
    if (resData.alreadyQueued) {
      showToast(
        lang === 'vi'
          ? `${label} đã có trong hàng đợi${resData.position ? ` (vị trí #${resData.position})` : ' (đang chạy)'}.`
          : `${label} is already in queue${resData.position ? ` (#${resData.position})` : ' (running)'}.`,
        'info'
      );
      return;
    }
    if (resData.position && resData.position > 1) {
      showToast(
        lang === 'vi'
          ? `Đã xếp hàng ${label} ở vị trí #${resData.position} (chạy tuần tự FIFO).`
          : `Queued ${label} at #${resData.position} (FIFO sequential).`,
        'info'
      );
    } else if (playwrightQueue.running) {
      showToast(
        lang === 'vi'
          ? `Đã xếp hàng ${label} ở vị trí #${resData.position || 1} (chờ tác vụ hiện tại hoàn tất).`
          : `Queued ${label} at #${resData.position || 1} (waiting for current task).`,
        'info'
      );
    } else {
      showToast(
        lang === 'vi'
          ? `Đã đưa ${label} vào hàng đợi và đang khởi chạy Playwright...`
          : `Queued ${label} and starting Playwright...`,
        'info'
      );
    }
  };

  // Publish handler
  const handlePublish = async (postId: string, force = false) => {
    setPublishingId(postId);
    try {
      const res = await fetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId, force }),
      });
      const data = await res.json();

      if (res.ok && data.success) {
        if (data.queued) {
          notifyQueueEnqueue(
            data,
            force ? 'đăng lại bài viết Facebook' : 'đăng bài viết Facebook',
            force ? 'Facebook post republish' : 'Facebook post publish'
          );
          await fetchQueue();
        } else {
          showToast(
            force
              ? 'Đã đăng lại bài viết lên Facebook thành công!'
              : 'Đã xuất bản bài viết và bình luận nguồn thành công!',
            'success'
          );
          await fetchData();
        }
      } else {
        const errorMsg = data.error || data.result?.error || 'Có lỗi xảy ra khi xuất bản bài viết';
        showToast(`Lỗi xuất bản: ${errorMsg}`, 'error');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
    } finally {
      setPublishingId(null);
    }
  };

  // Comment-only handler for existing posts
  const handleCommentOnly = async (postId: string, postUrl?: string) => {
    setCommentingId(postId);
    try {
      const res = await fetch('/api/comment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId, postUrl }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        if (data.queued) {
          notifyQueueEnqueue(data, 'bình luận bài viết Facebook', 'Facebook post comment');
          await fetchQueue();
        } else {
          showToast('Đã gửi bình luận link nguồn thành công!', 'success');
          await fetchData();
        }
      } else {
        showToast(`Lỗi gửi bình luận: ${data.error || data.result?.error}`, 'error');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi kết nối: ${err.message}`, 'error');
    } finally {
      setCommentingId(null);
    }
  };

  // Update post edits
  const handleUpdatePost = async (
    postId: string,
    postContent: string,
    commentContent: string,
    fbPostUrl?: string | null,
    status?: string
  ) => {
    try {
      const payload: any = { post_content: postContent, comment_content: commentContent };
      if (fbPostUrl !== undefined) {
        payload.fb_post_url = fbPostUrl;
      }
      if (status !== undefined) {
        payload.status = status;
      }
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast('Đã lưu bài viết thành công!', 'success');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi lưu: ${err.message}`, 'error');
    }
  };

  // Toggle post video recording
  const handleToggleRecordVideo = async (postId: string, enabled: boolean) => {
    // Optimistic update
    setPosts((prevPosts) =>
      prevPosts.map((p) => (p.id === postId ? { ...p, record_video: enabled ? 1 : 0 } : p))
    );

    try {
      const res = await fetch(`/api/posts/${postId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ record_video: enabled ? 1 : 0 }),
      });
      if (res.ok) {
        showToast(
          enabled
            ? 'Đã bật ghi lại video khi đăng bài này'
            : 'Đã tắt ghi lại video khi đăng bài này',
          'info'
        );
      } else {
        await fetchData();
        showToast('Lỗi cập nhật cài đặt quay video', 'error');
      }
    } catch (err: any) {
      await fetchData();
      showToast(`Lỗi: ${err.message}`, 'error');
    }
  };

  // Delete post
  const handleDeletePost = async (postId: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    try {
      const res = await fetch(`/api/posts/${postId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast('Đã xóa bài viết thành công!', 'success');
        await fetchData();
      } else {
        showToast(`Lỗi xóa: ${data.error || 'Không thể xóa bài viết'}`, 'error');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi xóa: ${err.message}`, 'error');
      await fetchData();
    }
  };

  // Delete all failed posts
  const handleDeleteAllFailedPosts = async () => {
    try {
      const res = await fetch('/api/posts?status=failed', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        showToast(`Đã xóa ${data.count || 0} bài viết lỗi và các tệp liên quan!`, 'success');
        await fetchData();
      } else {
        showToast(`Lỗi xóa: ${data.error || 'Không thể xóa các bài viết lỗi'}`, 'error');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi xóa: ${err.message}`, 'error');
      await fetchData();
    }
  };

  // Run full cycle
  const handleRunCycle = async () => {
    setIsRunningCycle(true);
    showToast('Đang thực thi chu kỳ: Cào -> Viết -> Đăng...', 'info');
    try {
      const res = await fetch('/api/run-cycle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forcePublish: true }),
      });
      const data = await res.json();
      if (data.success) {
        showToast('Chu kỳ tự động hoàn tất thành công!', 'success');
        await fetchData();
      } else {
        showToast(`Lỗi chu kỳ: ${data.error || data.result?.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi mạng: ${err.message}`, 'error');
    } finally {
      setIsRunningCycle(false);
    }
  };

  // Clear activity logs
  const handleClearLogs = async () => {
    try {
      await fetch('/api/logs', { method: 'DELETE' });
      showToast('Đã dọn dẹp nhật ký hoạt động!', 'success');
      await fetchData();
    } catch (err: any) {
      showToast(`Lỗi: ${err.message}`, 'error');
    }
  };

  const handleLogsLimitChange = async (newLimit: string) => {
    setLogsLimit(newLimit);
    logsLimitRef.current = newLimit;
    try {
      const res = await fetch(`/api/logs?limit=${encodeURIComponent(newLimit)}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
      }
    } catch (err: any) {
      console.error('Fetch logs error:', err);
    }
  };

  const handleRefreshLogs = async () => {
    try {
      const res = await fetch(`/api/logs?limit=${encodeURIComponent(logsLimitRef.current)}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.logs || []);
        showToast('Đã làm mới danh sách nhật ký!', 'success');
      }
    } catch (err: any) {
      showToast(`Lỗi làm mới nhật ký: ${err.message}`, 'error');
    }
  };

  // Save settings
  const handleSaveSettings = async (newSettings: Record<string, string>) => {
    try {
      const res = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings),
      });
      if (res.ok) {
        showToast('Đã cập nhật cài đặt!', 'success');
        await fetchData();
      }
    } catch (err: any) {
      showToast(`Lỗi: ${err.message}`, 'error');
    }
  };

  // Reel Handlers
  const handleCreateReel = async (data: {
    video_path: string;
    video_filename?: string;
    caption: string;
    comment_content?: string | null;
    scheduled_at?: string | null;
    status?: 'draft' | 'scheduled' | 'publishing' | 'published' | 'failed';
  }) => {
    try {
      const res = await fetch('/api/reels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        showToast(
          data.status === 'scheduled'
            ? 'Đã lên lịch đăng Reel thành công!'
            : 'Đã lưu Reel thành công!',
          'success'
        );
        await fetchData(true);
      } else {
        showToast(`Lỗi tạo Reel: ${resData.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi tạo Reel: ${err.message}`, 'error');
    }
  };

  const handleUpdateReel = async (
    reelId: string,
    data: {
      caption?: string;
      comment_content?: string | null;
      scheduled_at?: string | null;
      status?: string;
      fb_post_url?: string | null;
      tiktok_post_url?: string | null;
      tiktok_status?: string | null;
      tiktok_comment_status?: string | null;
      youtube_post_url?: string | null;
      youtube_status?: string | null;
      youtube_comment_status?: string | null;
      zalo_post_url?: string | null;
      zalo_status?: string | null;
      zalo_comment_status?: string | null;
    }
  ) => {
    try {
      const res = await fetch(`/api/reels/${reelId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        showToast('Đã cập nhật Reel thành công!', 'success');
        await fetchData(true);
      } else {
        showToast(`Lỗi cập nhật: ${resData.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi cập nhật: ${err.message}`, 'error');
    }
  };

  const handleDeleteReel = async (reelId: string) => {
    try {
      const res = await fetch(`/api/reels/${reelId}`, { method: 'DELETE' });
      const resData = await res.json();
      if (res.ok && resData.success) {
        showToast('Đã xóa Reel thành công!', 'success');
        await fetchData(true);
      } else {
        showToast(`Lỗi xóa: ${resData.error}`, 'error');
      }
    } catch (err: any) {
      showToast(`Lỗi xóa: ${err.message}`, 'error');
    }
  };

  const handlePublishReel = async (reelId: string) => {
    setPublishingReelId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headless: true }),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'đăng Facebook Reel', 'Facebook Reel publish');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã xuất bản Reel Facebook thành công!' : 'Published Facebook Reel successfully!', 'success');
          await fetchData(true);
        }
      } else {
        const errorMsg = resData.error || resData.result?.message || (lang === 'vi' ? 'Có lỗi xảy ra' : 'An error occurred');
        showToast(`${lang === 'vi' ? 'Xuất bản Reel thất bại: ' : 'Failed to publish Reel: '}${errorMsg}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi xuất bản: ' : 'Publish error: '}${err.message}`, 'error');
    } finally {
      setPublishingReelId(null);
    }
  };

  const handlePublishTikTok = async (reelId: string) => {
    setPublishingTikTokId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/publish-tiktok`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headless: true }),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'đăng TikTok', 'TikTok publish');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã xuất bản video lên TikTok thành công!' : 'Published TikTok video successfully!', 'success');
          await fetchData(true);
        }
      } else {
        const errorMsg = resData.error || resData.result?.message || (lang === 'vi' ? 'Có lỗi xảy ra' : 'An error occurred');
        showToast(`${lang === 'vi' ? 'Xuất bản TikTok thất bại: ' : 'TikTok publish failed: '}${errorMsg}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi xuất bản TikTok: ' : 'TikTok publish error: '}${err.message}`, 'error');
    } finally {
      setPublishingTikTokId(null);
    }
  };

  const handlePublishYouTube = async (reelId: string) => {
    setPublishingYouTubeId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/publish-youtube`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headless: true }),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'đăng YouTube Shorts', 'YouTube Shorts publish');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã xuất bản video lên YouTube Shorts thành công!' : 'Published YouTube Shorts successfully!', 'success');
          await fetchData(true);
        }
      } else {
        const errorMsg = resData.error || resData.result?.message || (lang === 'vi' ? 'Có lỗi xảy ra' : 'An error occurred');
        showToast(`${lang === 'vi' ? 'Xuất bản YouTube Shorts thất bại: ' : 'YouTube Shorts publish failed: '}${errorMsg}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi xuất bản YouTube Shorts: ' : 'YouTube Shorts publish error: '}${err.message}`, 'error');
    } finally {
      setPublishingYouTubeId(null);
    }
  };

  const handleCommentReel = async (reelId: string) => {
    setCommentingReelId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/comment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'bình luận Facebook Reel', 'Facebook Reel comment');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã gửi bình luận vào Reel Facebook thành công!' : 'Commented on Facebook Reel successfully!', 'success');
          await fetchData(true);
        }
      } else {
        showToast(`${lang === 'vi' ? 'Lỗi bình luận Reel: ' : 'Reel comment error: '}${resData.error || resData.message}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi kết nối bình luận Reel: ' : 'Reel comment connection error: '}${err.message}`, 'error');
    } finally {
      setCommentingReelId(null);
    }
  };

  const handleCommentTikTokReel = async (reelId: string) => {
    setCommentingTikTokId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/comment-tiktok`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'bình luận TikTok', 'TikTok comment');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã gửi bình luận vào video TikTok thành công!' : 'Commented on TikTok video successfully!', 'success');
          await fetchData(true);
        }
      } else {
        showToast(`${lang === 'vi' ? 'Lỗi bình luận TikTok: ' : 'TikTok comment error: '}${resData.error || resData.message}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi kết nối bình luận TikTok: ' : 'TikTok comment connection error: '}${err.message}`, 'error');
    } finally {
      setCommentingTikTokId(null);
    }
  };

  const handleCommentYouTubeReel = async (reelId: string) => {
    setCommentingYouTubeId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/comment-youtube`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'bình luận YouTube Shorts', 'YouTube Shorts comment');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã gửi bình luận vào video YouTube Shorts thành công!' : 'Commented on YouTube Shorts video successfully!', 'success');
          await fetchData(true);
        }
      } else {
        showToast(`${lang === 'vi' ? 'Lỗi bình luận YouTube: ' : 'YouTube comment error: '}${resData.error || resData.message}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi kết nối bình luận YouTube: ' : 'YouTube comment connection error: '}${err.message}`, 'error');
    } finally {
      setCommentingYouTubeId(null);
    }
  };

  const handlePublishZalo = async (reelId: string) => {
    setPublishingZaloId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/publish-zalo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ headless: true }),
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'đăng Zalo Video', 'Zalo Video publish');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã xuất bản video lên Zalo Video thành công!' : 'Published Zalo Video successfully!', 'success');
          await fetchData(true);
        }
      } else {
        const errorMsg = resData.error || resData.result?.message || (lang === 'vi' ? 'Có lỗi xảy ra' : 'An error occurred');
        showToast(`${lang === 'vi' ? 'Xuất bản Zalo Video thất bại: ' : 'Zalo Video publish failed: '}${errorMsg}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi xuất bản Zalo Video: ' : 'Zalo Video publish error: '}${err.message}`, 'error');
    } finally {
      setPublishingZaloId(null);
    }
  };

  const handleCommentZaloReel = async (reelId: string) => {
    setCommentingZaloId(reelId);
    try {
      const res = await fetch(`/api/reels/${reelId}/comment-zalo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const resData = await res.json();
      if (res.ok && resData.success) {
        if (resData.queued) {
          notifyQueueEnqueue(resData, 'bình luận Zalo Video', 'Zalo Video comment');
          await fetchQueue();
        } else {
          showToast(lang === 'vi' ? 'Đã gửi bình luận vào video Zalo Video thành công!' : 'Commented on Zalo Video successfully!', 'success');
          await fetchData(true);
        }
      } else {
        showToast(`${lang === 'vi' ? 'Lỗi bình luận Zalo Video: ' : 'Zalo Video comment error: '}${resData.error || resData.message}`, 'error');
        await fetchData(true);
      }
    } catch (err: any) {
      showToast(`${lang === 'vi' ? 'Lỗi kết nối bình luận Zalo Video: ' : 'Zalo Video comment connection error: '}${err.message}`, 'error');
    } finally {
      setCommentingZaloId(null);
    }
  };

  const handleConnectFb = (url?: string) => {
    setFbTargetUrlForModal(url);
    setIsFbModalOpen(true);
  };

  const tabItems: Array<{
    id: 'overview' | 'trends' | 'posts' | 'reels' | 'settings';
    label: string;
    icon: any;
    count?: number;
  }> = [
    { id: 'overview', label: t('tab_overview'), icon: Sparkles },
    { id: 'trends', label: t('tab_trends'), icon: TrendingUp, count: trends.length },
    { id: 'posts', label: t('tab_posts'), icon: FileText, count: posts.length },
    { id: 'reels', label: t('tab_reels') || 'Reels', icon: Film, count: reels.length },
    { id: 'settings', label: t('tab_settings'), icon: Settings },
  ];

  return (
    <div className="min-h-screen flex flex-col transition-colors duration-150" style={{ backgroundColor: 'var(--app-bg)', color: 'var(--app-text)' }}>
      {/* Modern Luxury Toast Notification Container */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />

      {/* Header with Integrated Tab Navigation */}
      <Header
        fbStatus={fbStatus}
        onRunCycle={handleRunCycle}
        onRefresh={() => fetchData(false)}
        onConnectFb={handleConnectFb}
        isRunning={isRunningCycle || isLoading}
        autoRefreshInterval={autoRefreshInterval}
        onChangeAutoRefresh={handleChangeAutoRefresh}
        secondsUntilRefresh={secondsUntilRefresh}
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
        tabCounts={{
          trends: trends.length,
          posts: posts.length,
          reels: reels.length,
          logs: logs.length,
        }}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-5 space-y-5 pb-36 md:pb-8 min-w-0">
        {/* Global Playwright Sequential Queue Banner */}
        <PlaywrightQueueBanner
          queue={playwrightQueue}
          onCancelJob={handleCancelQueueJob}
        />

        {/* Tab Content Display */}
        <div>
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {/* KPI Stat Cards (Bao gồm Trends, Bản thảo, Reels 9:16, Xuất bản, Logs) */}
              <StatsCards trends={trends} posts={posts} logs={logs} reels={reels} />

              {/* Quick Actions & System Info Banner */}
              <div className="p-4 rounded-xl app-card shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800">
                      AI FinTech Automation
                    </span>
                    <span className="text-sm font-bold text-slate-900 dark:text-white">
                      {lang === 'vi' ? 'Google Trends Kinh Doanh & Tài Chính' : 'Google Trends Business & Finance'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {lang === 'vi'
                      ? 'Tự động cào xu hướng nóng, sinh bài viết & tạo video Reels 9:16 đa nền tảng (Facebook, TikTok, Shorts, Zalo).'
                      : 'Automatically crawl hot trends, generate AI articles & render 9:16 Reels across platforms (Facebook, TikTok, Shorts, Zalo).'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
                  <button
                    onClick={() => handleCrawl('VN')}
                    disabled={isCrawling}
                    className="btn btn-md btn-secondary flex-1 md:flex-initial"
                  >
                    <TrendingUp className={`w-3.5 h-3.5 text-blue-500 ${isCrawling ? 'animate-spin' : ''}`} />
                    <span>{isCrawling ? t('crawling') : (lang === 'vi' ? 'Cào Trends VN' : 'Crawl VN Trends')}</span>
                  </button>
                </div>
              </div>

              {/* Showcase Video Reels 9:16 Mới Nhất */}
              <OverviewReelsSection
                reels={reels}
                onNavigateToReels={() => setActiveTab('reels')}
                onNavigateToTrends={() => setActiveTab('trends')}
              />

              {/* Two Column Layout: Recent Published Posts & Recent Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
                {/* Left: Recent Published Posts */}
                <div className="rounded-xl app-card shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--app-border)] mb-3">
                      <h3 className="font-semibold text-sm flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-emerald-500" /> {t('recent_published_title')}
                      </h3>
                      <button
                        onClick={() => setActiveTab('posts')}
                        className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {t('view_all')} <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    {posts.filter((p) => p.status === 'published').length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">
                        {t('no_published_posts')}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {posts
                          .filter((p) => p.status === 'published')
                          .slice(0, 3)
                          .map((p) => (
                            <div
                              key={p.id}
                              className="p-3 rounded-lg app-tag space-y-2 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold capitalize text-inherit">
                                  {p.trend_title}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="text-[10px] text-slate-400" suppressHydrationWarning>
                                    {formatTime(p.published_at || p.created_at)}
                                  </span>
                                  {p.fb_post_url && (
                                    <a
                                      href={p.fb_post_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                                    >
                                      {lang === 'vi' ? 'Xem FB ↗' : 'View FB ↗'}
                                    </a>
                                  )}
                                </div>
                              </div>

                              <p className="line-clamp-2 text-xs leading-relaxed text-inherit opacity-90">
                                {p.post_content}
                              </p>

                              {/* Comment bubble */}
                              <div className="p-2 rounded bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/50 dark:border-emerald-800/40 text-[11px] text-emerald-800 dark:text-emerald-300 flex items-start gap-1.5 font-mono">
                                <span className="shrink-0 font-bold text-emerald-600">
                                  {lang === 'vi' ? '💬 Nguồn:' : '💬 Source:'}
                                </span>
                                <span className="line-clamp-1 opacity-80 text-[10px]">
                                  {p.comment_content.replace(/\n/g, ' ')}
                                </span>
                              </div>
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Recent Activity Log */}
                <div className="rounded-xl app-card shadow-xs p-4 sm:p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between pb-3 border-b border-[var(--app-border)] mb-3">
                      <h3 className="font-semibold text-sm flex items-center gap-2">
                        <Activity className="w-4 h-4 text-indigo-500" /> {t('tab_logs')}
                      </h3>
                      <button
                        onClick={() => {
                          setSettingsSubTab('logs');
                          setActiveTab('settings');
                        }}
                        className="flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        {t('view_all')} <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    {logs.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400">{t('no_logs_title')}</div>
                    ) : (
                      <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                        {logs.slice(0, 6).map((l) => (
                          <div
                            key={l.id}
                            className="flex items-start gap-2.5 p-2 rounded-lg app-tag text-xs"
                          >
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/10 text-indigo-500 shrink-0">
                              {l.action}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-[11px] truncate text-inherit">
                                {l.message}
                              </p>
                              <span className="text-[10px] text-slate-400 font-mono" suppressHydrationWarning>
                                {formatTime(l.created_at)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}



          {activeTab === 'trends' && (
            <TrendsTab
              trends={trends}
              posts={posts}
              onCrawl={handleCrawl}
              onGenerate={handleGenerate}
              onFindSources={handleFindSources}
              onRetryAndPublish={handleRetryAndPublish}
              onPublishPost={handlePublish}
              onNavigateToPostsTab={() => setActiveTab('posts')}
              onDeleteTrend={handleDeleteTrend}
              onGenerateVideo={handleGenerateVideo}
              generatingVideoId={generatingVideoId}
              onBatchGenerateVideos={handleBatchGenerateVideos}
              isBatchGeneratingVideos={isBatchGeneratingVideos}
              isCrawling={isCrawling}
              generatingId={generatingId}
              retryingId={retryingId}
              isRetryingAll={isRetryingAll}
              publishingId={publishingId}
            />
          )}

          {activeTab === 'posts' && (
            <PostsTab
              posts={posts}
              onPublish={handlePublish}
              onComment={handleCommentOnly}
              onUpdate={handleUpdatePost}
              onDelete={handleDeletePost}
              onDeleteAllFailed={handleDeleteAllFailedPosts}
              onToggleRecordVideo={handleToggleRecordVideo}
              onRegenerate={handleRegeneratePost}
              publishingId={activePublishingPostId}
              commentingId={activeCommentingPostId}
              queueSnapshot={playwrightQueue}
            />
          )}

          {activeTab === 'reels' && (
            <ReelsTab
              reels={reels}
              onRefresh={fetchData}
              onPublishReel={handlePublishReel}
              onPublishTikTok={handlePublishTikTok}
              onPublishYouTube={handlePublishYouTube}
              onPublishZalo={handlePublishZalo}
              onDeleteReel={handleDeleteReel}
              onUpdateReel={handleUpdateReel}
              onCreateReel={handleCreateReel}
              publishingReelId={activePublishingReelId}
              publishingTikTokId={activePublishingTikTokId}
              publishingYouTubeId={activePublishingYouTubeId}
              publishingZaloId={activePublishingZaloId}
              onCommentReel={handleCommentReel}
              commentingReelId={activeCommentingReelId}
              onCommentTikTokReel={handleCommentTikTokReel}
              commentingTikTokId={activeCommentingTikTokId}
              onCommentYouTubeReel={handleCommentYouTubeReel}
              commentingYouTubeId={activeCommentingYouTubeId}
              onCommentZaloReel={handleCommentZaloReel}
              commentingZaloId={activeCommentingZaloId}
              queueSnapshot={playwrightQueue}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsTab
              settings={settings}
              fbStatus={fbStatus}
              onSaveSettings={handleSaveSettings}
              onConnectFb={handleConnectFb}
              onRefreshData={fetchData}
              logs={logs}
              onClearLogs={handleClearLogs}
              logsLimit={logsLimit}
              onLogsLimitChange={handleLogsLimitChange}
              onRefreshLogs={handleRefreshLogs}
              isLoadingLogs={isLoading}
              onNotify={showToast}
              initialSubTab={settingsSubTab}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-white/95 dark:bg-slate-900/95 border-t border-slate-200 dark:border-slate-800 backdrop-blur-xl px-2 pt-2 pb-[max(0.375rem,env(safe-area-inset-bottom,0px))] flex items-center justify-around shadow-lg transform-gpu"
        style={{ WebkitTransform: 'translate3d(0, 0, 0)' }}
      >
        {tabItems.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex flex-col items-center justify-center flex-1 py-1 transition-colors ${
                isActive ? 'text-indigo-600 dark:text-indigo-400 font-bold' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'
              }`}
            >
              <div className="relative inline-flex items-center justify-center">
                <Icon className="w-[18px] h-[18px]" />
                {tab.count !== undefined && tab.count > 0 && (
                  <span className="absolute -top-1.5 left-full -ml-1 px-1 min-w-[16px] h-3.5 rounded-full bg-indigo-600 text-[9px] leading-none font-bold text-white flex items-center justify-center ring-2 ring-white dark:ring-slate-900 pointer-events-none whitespace-nowrap">
                    {tab.count}
                  </span>
                )}
              </div>
              <span className="text-[10px] mt-0.5 truncate max-w-[60px]">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Facebook Connect Modal */}
      <FacebookConnectModal
        isOpen={isFbModalOpen}
        onClose={() => setIsFbModalOpen(false)}
        onSuccess={() => {
          fetchData();
          showToast('Đã lưu phiên đăng nhập Facebook thành công!', 'success');
        }}
        fbStatus={fbStatus}
        initialTargetUrl={fbTargetUrlForModal}
      />
    </div>
  );
}
