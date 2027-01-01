'use client';

import React, { useState } from 'react';
import { PostItem, PlaywrightQueueSnapshot } from '@/types';
import {
  Send,
  ExternalLink,
  Trash2,
  Save,
  MessageSquare,
  FileText,
  CheckCircle,
  AlertCircle,
  Image as ImageIcon,
  Clock,
  X,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  Link2,
  Sparkles,
  Search,
  SlidersHorizontal,
  Upload,
  Loader2,
  Plus,
  CalendarClock,
} from 'lucide-react';
import FacebookIcon from './FacebookIcon';
import Pagination from './Pagination';
import { formatDateTime } from '@/lib/date';
import { POST_IMAGE_THEMES } from '@/lib/post-image-themes';
import { useI18n } from '@/context/I18nThemeContext';

interface PostsTabProps {
  posts: PostItem[];
  onPublish: (postId: string, force?: boolean) => Promise<void>;
  onComment?: (postId: string, postUrl?: string) => Promise<void>;
  onUpdate: (
    postId: string,
    postContent: string,
    commentContent: string,
    fbPostUrl?: string | null,
    status?: string
  ) => Promise<void>;
  onDelete: (postId: string) => Promise<void>;
  onDeleteAllFailed?: () => Promise<void>;
  onRegenerate?: (postId: string) => Promise<void>;
  onRefresh?: (silent?: boolean) => Promise<void>;
  publishingId: string | null;
  commentingId?: string | null;
  regeneratingId?: string | null;
  queueSnapshot?: PlaywrightQueueSnapshot;
}

const GEO_FLAGS: Record<string, string> = {
  VN: '🇻🇳 VN',
  US: '🇺🇸 US',
  GB: '🇬🇧 GB',
  SG: '🇸🇬 SG',
  JP: '🇯🇵 JP',
  IN: '🇮🇳 IN',
};

export default function PostsTab({
  posts,
  onPublish,
  onComment,
  onUpdate,
  onDelete,
  onDeleteAllFailed,
  onRegenerate,
  onRefresh,
  publishingId,
  commentingId,
  regeneratingId,
  queueSnapshot,
}: PostsTabProps) {
  const { t, lang } = useI18n();

  const [filter, setFilter] = useState<'all' | 'draft' | 'scheduled' | 'published' | 'failed'>('all');
  const [selectedGeo, setSelectedGeo] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<'all' | 'has_fb'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest'>('newest');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPostContent, setEditPostContent] = useState('');
  const [editCommentContent, setEditCommentContent] = useState('');
  const [editFbPostUrl, setEditFbPostUrl] = useState('');

  // Quick correct link modal
  const [correctingLinkPost, setCorrectingLinkPost] = useState<PostItem | null>(null);
  const [correctFbUrl, setCorrectFbUrl] = useState('');
  const [correctMarkPublished, setCorrectMarkPublished] = useState(true);
  const [isSavingCorrectLink, setIsSavingCorrectLink] = useState(false);

  // Attached post images state (manual upload / auto-generated Infographic & News Card)
  const [localImagesMap, setLocalImagesMap] = useState<Record<string, string[]>>({});
  const [uploadingImagePostId, setUploadingImagePostId] = useState<string | null>(null);
  const [generatingImagePostId, setGeneratingImagePostId] = useState<string | null>(null);

  // Manual Create Post Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newGeo, setNewGeo] = useState('VN');
  const [newLang, setNewLang] = useState('vi');
  const [newContent, setNewContent] = useState('');
  const [newComment, setNewComment] = useState('');
  const [newScheduledAt, setNewScheduledAt] = useState('');
  const [newAutoImage, setNewAutoImage] = useState(true);
  const [isCreatingPost, setIsCreatingPost] = useState(false);
  const [createError, setCreateError] = useState('');

  // Quick Schedule / Reschedule Modal state
  const [schedulingPost, setSchedulingPost] = useState<PostItem | null>(null);
  const [scheduleInput, setScheduleInput] = useState('');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  const handleCreateManualPost = async (publishNow = false) => {
    if (!newContent.trim()) {
      setCreateError(lang === 'vi' ? 'Vui lòng nhập nội dung bài viết.' : 'Please enter post content.');
      return;
    }
    setCreateError('');
    setIsCreatingPost(true);
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trend_title: newTitle.trim(),
          geo: newGeo,
          language: newLang,
          post_content: newContent.trim(),
          comment_content: newComment.trim(),
          scheduled_at: !publishNow && newScheduledAt ? new Date(newScheduledAt).toISOString() : null,
          autoGenerateImage: newAutoImage,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setCreateError(data.error || (lang === 'vi' ? 'Không thể tạo bài viết' : 'Failed to create post'));
        return;
      }
      setShowCreateModal(false);
      setNewTitle('');
      setNewContent('');
      setNewComment('');
      setNewScheduledAt('');
      if (onRefresh) await onRefresh(true);
      if (publishNow && data.post?.id) {
        await onPublish(data.post.id, true);
      }
    } catch (err: any) {
      setCreateError(err?.message || 'Error');
    } finally {
      setIsCreatingPost(false);
    }
  };

  const handleSaveSchedule = async (clearSchedule = false) => {
    if (!schedulingPost) return;
    setIsSavingSchedule(true);
    try {
      const nextVal = clearSchedule || !scheduleInput ? null : new Date(scheduleInput).toISOString();
      const res = await fetch(`/api/posts/${schedulingPost.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scheduled_at: nextVal }),
      });
      if (res.ok) {
        setSchedulingPost(null);
        setScheduleInput('');
        if (onRefresh) await onRefresh(true);
      }
    } finally {
      setIsSavingSchedule(false);
    }
  };
  const [selectedCardThemeMap, setSelectedCardThemeMap] = useState<Record<string, string>>({});
  const [previewPostImage, setPreviewPostImage] = useState<string | null>(null);
  const [imageActionError, setImageActionError] = useState<Record<string, string>>({});

  const CARD_STYLE_THEME_OPTIONS = [
    { value: 'random', labelVi: '🎨 Theme: Ngẫu nhiên', labelEn: '🎨 Theme: Random' },
    ...POST_IMAGE_THEMES.map((t) => ({
      value: t.id,
      labelVi: t.labelVi,
      labelEn: t.labelEn,
    })),
  ];

  const getPostImages = (post: PostItem): string[] => {
    if (localImagesMap[post.id] !== undefined) {
      return localImagesMap[post.id];
    }
    return Array.isArray(post.image_paths) ? post.image_paths : [];
  };

  const getPostImageUrl = (rawPath: string): string => {
    const filename = rawPath.split('/').pop() || rawPath;
    return `/api/post-images/${encodeURIComponent(filename)}`;
  };

  const handleUploadPostImages = async (postId: string, files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingImagePostId(postId);
    setImageActionError((prev) => ({ ...prev, [postId]: '' }));
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append('files', f));
      const res = await fetch(`/api/posts/${postId}/images`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Tải ảnh lên thất bại');
      }
      setLocalImagesMap((prev) => ({ ...prev, [postId]: data.image_paths || [] }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setImageActionError((prev) => ({ ...prev, [postId]: msg }));
    } finally {
      setUploadingImagePostId(null);
    }
  };

  const handleGeneratePostImage = async (postId: string) => {
    setGeneratingImagePostId(postId);
    setImageActionError((prev) => ({ ...prev, [postId]: '' }));
    const styleTheme = selectedCardThemeMap[postId] || 'random';
    try {
      const res = await fetch(`/api/posts/${postId}/images`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', styleTheme }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Tạo ảnh tự động thất bại');
      }
      setLocalImagesMap((prev) => ({ ...prev, [postId]: data.image_paths || [] }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setImageActionError((prev) => ({ ...prev, [postId]: msg }));
    } finally {
      setGeneratingImagePostId(null);
    }
  };

  const handleDeletePostImage = async (postId: string, imgPath: string) => {
    setImageActionError((prev) => ({ ...prev, [postId]: '' }));
    try {
      const res = await fetch(`/api/posts/${postId}/images?path=${encodeURIComponent(imgPath)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Xóa ảnh thất bại');
      }
      setLocalImagesMap((prev) => ({ ...prev, [postId]: data.image_paths || [] }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setImageActionError((prev) => ({ ...prev, [postId]: msg }));
    }
  };

  const [previewScreenshot, setPreviewScreenshot] = useState<string | null>(null);
  const [commentModalPost, setCommentModalPost] = useState<PostItem | null>(null);
  const [customPostUrl, setCustomPostUrl] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [confirmDeleteAllFailed, setConfirmDeleteAllFailed] = useState(false);
  const [isDeletingAllFailed, setIsDeletingAllFailed] = useState(false);
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [localRegeneratingId, setLocalRegeneratingId] = useState<string | null>(null);

  const handleLocalRegenerate = async (postId: string) => {
    setLocalRegeneratingId(postId);
    try {
      if (onRegenerate) {
        await onRegenerate(postId);
      } else {
        const res = await fetch(`/api/posts/${postId}/regenerate`, { method: 'POST' });
        const data = await res.json();
        if (data.success && data.post) {
          await onUpdate(postId, data.post.post_content, data.post.comment_content, data.post.fb_post_url, data.post.status);
        }
      }
    } finally {
      setLocalRegeneratingId(null);
    }
  };

  const toggleExpand = (id: string) => {
    setExpandedPosts((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredPosts = posts
    .filter((p) => {
      if (filter !== 'all' && p.status !== filter) return false;
      if (selectedGeo !== 'all' && (p.geo || 'VN').toUpperCase() !== selectedGeo) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchContent = p.post_content?.toLowerCase().includes(q);
        const matchComment = p.comment_content?.toLowerCase().includes(q);
        const matchFb = p.fb_post_url?.toLowerCase().includes(q);
        const matchId = p.id?.toLowerCase().includes(q);
        if (!matchContent && !matchComment && !matchFb && !matchId) return false;
      }

      if (mediaFilter === 'has_fb') {
        if (!p.fb_post_url) return false;
      }

      return true;
    })
    .sort((a, b) => {
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      return sortBy === 'newest' ? timeB - timeA : timeA - timeB;
    });

  const totalItems = filteredPosts.length;
  const startIndex = (currentPage - 1) * pageSize;
  const paginatedPosts = filteredPosts.slice(startIndex, startIndex + pageSize);

  const handleStartEdit = (post: PostItem) => {
    setEditingId(post.id);
    setEditPostContent(post.post_content);
    setEditCommentContent(post.comment_content);
    setEditFbPostUrl(post.fb_post_url || '');
  };

  const handleSaveEdit = async (postId: string) => {
    await onUpdate(postId, editPostContent, editCommentContent, editFbPostUrl.trim() || null);
    setEditingId(null);
  };

  const handleStartCorrectLink = (post: PostItem) => {
    setCorrectingLinkPost(post);
    setCorrectFbUrl(post.fb_post_url || '');
    setCorrectMarkPublished(post.status !== 'published');
  };

  const handleSaveCorrectLink = async () => {
    if (!correctingLinkPost) return;
    setIsSavingCorrectLink(true);

    try {
      const trimmedFb = correctFbUrl.trim() || null;
      let newStatus: string | undefined = undefined;
      if (trimmedFb && correctMarkPublished && correctingLinkPost.status !== 'published') {
        newStatus = 'published';
      }

      await onUpdate(
        correctingLinkPost.id,
        correctingLinkPost.post_content,
        correctingLinkPost.comment_content,
        trimmedFb,
        newStatus
      );
      setCorrectingLinkPost(null);
    } catch (err: any) {
      alert(`${lang === 'vi' ? 'Lỗi cập nhật liên kết' : 'Error updating link'}: ${err.message}`);
    } finally {
      setIsSavingCorrectLink(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Status Filter Tabs & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar p-1 rounded-xl app-card text-xs">
          {(['all', 'draft', 'scheduled', 'published', 'failed'] as const).map((st) => {
            const count = st === 'all' ? posts.length : posts.filter((p) => p.status === st).length;
            const labels: Record<string, string> = {
              all: t('filter_all'),
              draft: t('filter_draft'),
              scheduled: lang === 'vi' ? 'Đã lên lịch' : 'Scheduled',
              published: t('filter_published'),
              failed: t('filter_failed'),
            };
            const isActive = filter === st;
            return (
              <button
                key={st}
                onClick={() => {
                  setFilter(st);
                  setCurrentPage(1);
                  setConfirmDeleteAllFailed(false);
                }}
                className={`btn btn-sm ${
                  isActive
                    ? 'btn-primary'
                    : 'btn-ghost text-slate-500'
                }`}
              >
                <span>{labels[st]}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-black/20 text-white' : 'app-tag'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Create Manual Post Button + Delete All Failed */}
        <div className="shrink-0 flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCreateError('');
              setShowCreateModal(true);
            }}
            className="btn btn-sm btn-primary text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{lang === 'vi' ? 'Tạo bài viết' : 'Create Post'}</span>
          </button>

        {/* Delete All Failed button when viewing 'failed' filter */}
        {filter === 'failed' && filteredPosts.length > 0 && onDeleteAllFailed && (
          <div className="shrink-0 flex items-center gap-2">
            {!confirmDeleteAllFailed ? (
              <button
                onClick={() => setConfirmDeleteAllFailed(true)}
                disabled={isDeletingAllFailed}
                className="btn btn-sm text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-800 transition-colors"
                title={lang === 'vi' ? 'Xóa tất cả bài viết lỗi và các ảnh, video đính kèm' : 'Delete all failed posts and attached media'}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t('delete_all_failed')} ({filteredPosts.length})</span>
              </button>
            ) : (
              <div className="flex items-center gap-1.5 p-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-xs">
                <span className="text-[11px] font-medium text-rose-700 dark:text-rose-300 px-1">
                  {t('delete_all_failed_confirm')} ({filteredPosts.length})
                </span>
                <button
                  disabled={isDeletingAllFailed}
                  onClick={async () => {
                    setIsDeletingAllFailed(true);
                    try {
                      await onDeleteAllFailed();
                    } finally {
                      setIsDeletingAllFailed(false);
                      setConfirmDeleteAllFailed(false);
                    }
                  }}
                  className="btn btn-sm px-2.5 py-1 text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 rounded shadow-xs"
                >
                  {isDeletingAllFailed ? '...' : t('delete_all_btn')}
                </button>
                <button
                  disabled={isDeletingAllFailed}
                  onClick={() => setConfirmDeleteAllFailed(false)}
                  className="btn btn-ghost btn-sm px-2 py-1 text-[11px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                >
                  {t('btn_cancel')}
                </button>
              </div>
            )}
          </div>
        )}
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 p-2 rounded-xl app-card text-xs">
        {/* Search Bar */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder={lang === 'vi' ? 'Tìm bài theo nội dung, link FB, ID...' : 'Search by content, FB link, ID...'}
            className="w-full pl-8 pr-8 py-1.5 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-input)] text-[var(--app-text)] placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 text-xs"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                setCurrentPage(1);
              }}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filters & Sort */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Region Filter */}
          <select
            value={selectedGeo}
            onChange={(e) => {
              setSelectedGeo(e.target.value);
              setCurrentPage(1);
            }}
            className="py-1.5 px-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-input)] text-[var(--app-text)] text-xs font-medium focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
          >
            <option value="all">{lang === 'vi' ? '🌍 Tất cả vùng' : '🌍 All Regions'}</option>
            <option value="VN">🇻🇳 {lang === 'vi' ? 'Việt Nam' : 'Vietnam'}</option>
            <option value="US">🇺🇸 {lang === 'vi' ? 'Hoa Kỳ' : 'United States'}</option>
            <option value="SG">🇸🇬 Singapore</option>
            <option value="GB">🇬🇧 {lang === 'vi' ? 'Anh' : 'UK'}</option>
            <option value="JP">🇯🇵 {lang === 'vi' ? 'Nhật Bản' : 'Japan'}</option>
            <option value="IN">🇮🇳 {lang === 'vi' ? 'Ấn Độ' : 'India'}</option>
          </select>

          {/* Media Filter */}
          <div className="flex items-center gap-1">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={mediaFilter}
              onChange={(e) => {
                setMediaFilter(e.target.value as any);
                setCurrentPage(1);
              }}
              className="py-1.5 px-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-input)] text-[var(--app-text)] text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="all">{lang === 'vi' ? 'Tất cả bài viết' : 'All posts'}</option>
              <option value="has_fb">{lang === 'vi' ? '🔗 Đã có link FB' : '🔗 Has FB link'}</option>
            </select>
          </div>

          {/* Sort By */}
          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as any);
              setCurrentPage(1);
            }}
            className="py-1.5 px-2 rounded-lg border border-[var(--app-border)] bg-[var(--app-bg-input)] text-[var(--app-text)] text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500"
          >
            <option value="newest">{lang === 'vi' ? 'Mới nhất' : 'Newest'}</option>
            <option value="oldest">{lang === 'vi' ? 'Cũ nhất' : 'Oldest'}</option>
          </select>

          {/* Reset Filters */}
          {(searchQuery || selectedGeo !== 'all' || mediaFilter !== 'all' || sortBy !== 'newest') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedGeo('all');
                setMediaFilter('all');
                setSortBy('newest');
                setCurrentPage(1);
              }}
              className="btn btn-ghost btn-sm text-[11px] text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 px-2 py-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{lang === 'vi' ? 'Đặt lại' : 'Reset'}</span>
            </button>
          )}

          {/* Results count badge */}
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium pl-1">
            {lang === 'vi'
              ? `${filteredPosts.length} bài viết`
              : `${filteredPosts.length} posts`}
          </span>
        </div>
      </div>

      {/* Posts List */}
      {filteredPosts.length === 0 ? (
        <div className="p-10 text-center rounded-xl app-card">
          <FileText className="w-10 h-10 text-slate-400 mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-inherit">{t('no_posts_title')}</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">{t('no_posts_desc')}</p>
        </div>
      ) : (
        <div className="space-y-3 sm:space-y-4">
          {paginatedPosts.map((post) => {
            const isEditing = editingId === post.id;
            const publishQueuedIdx = queueSnapshot
              ? queueSnapshot.queued.findIndex(
                  (j) => j.target_id === post.id && j.type === 'publish_post_fb'
                )
              : -1;
            const commentQueuedIdx = queueSnapshot
              ? queueSnapshot.queued.findIndex(
                  (j) => j.target_id === post.id && j.type === 'comment_post_fb'
                )
              : -1;
            const isPublishQueued = publishQueuedIdx >= 0;
            const isCommentQueued = commentQueuedIdx >= 0;
            const isPublishing = publishingId === post.id;
            const isCommenting = commentingId === post.id;
            const isExpanded = !!expandedPosts[post.id];

            return (
              <div
                key={post.id}
                className="p-4 sm:p-5 rounded-xl app-card shadow-xs space-y-3.5 overflow-hidden"
              >
                {/* Header Row: Title, Created Date, Status */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--app-border)]">
                  <div className="flex items-center gap-2 min-w-0 max-w-full">
                    {post.geo && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                        {GEO_FLAGS[post.geo.toUpperCase()] || `🌍 ${post.geo}`}
                      </span>
                    )}
                    <span className="font-bold text-base text-inherit capitalize truncate max-w-[200px] sm:max-w-none">
                      {post.trend_title}
                    </span>
                    <span className="text-xs text-slate-400 shrink-0" suppressHydrationWarning>
                      • {formatDateTime(post.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {post.status === 'published' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        <CheckCircle className="w-3 h-3 text-emerald-500" /> {t('filter_published')}
                      </span>
                    )}
                    {post.status === 'draft' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                        <Clock className="w-3 h-3 text-amber-500" /> {t('filter_draft')}
                      </span>
                    )}
                    {post.status === 'failed' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800">
                        <AlertCircle className="w-3 h-3 text-rose-500" /> {t('filter_failed')}
                      </span>
                    )}
                    {post.status === 'publishing' && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800 animate-pulse">
                        {t('filter_publishing')}
                      </span>
                    )}
                  </div>
                </div>

                {/* Error Banner */}
                {post.status === 'failed' && post.error_message && (
                  <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    <span>{t('error_prefix')} {post.error_message}</span>
                  </div>
                )}

                {/* Content Section */}
                {isEditing ? (
                  <div className="space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        <span>{t('fb_post_title')}</span>
                        <span className="text-[10px] font-mono text-slate-400">{editPostContent.length} {t('char_count')}</span>
                      </div>
                      <textarea
                        rows={7}
                        value={editPostContent}
                        onChange={(e) => setEditPostContent(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 font-mono leading-relaxed resize-y max-w-full"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        <span>{t('comment_source_title')}</span>
                        <span className="text-[10px] font-mono text-slate-400">{editCommentContent.length} {t('char_count')}</span>
                      </div>
                      <textarea
                        rows={4}
                        value={editCommentContent}
                        onChange={(e) => setEditCommentContent(e.target.value)}
                        className="w-full p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 font-mono leading-relaxed resize-y max-w-full"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        <span className="flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-blue-500" />
                          <span>{lang === 'vi' ? 'Link Facebook bài viết (Tùy chọn)' : 'Facebook Post URL (Optional)'}</span>
                        </span>
                        {editFbPostUrl && (
                          <a
                            href={editFbPostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[10px] text-blue-500 hover:underline inline-flex items-center gap-0.5"
                          >
                            <span>{lang === 'vi' ? 'Mở thử' : 'Test'}</span> ↗
                          </a>
                        )}
                      </div>
                      <input
                        type="url"
                        value={editFbPostUrl}
                        onChange={(e) => setEditFbPostUrl(e.target.value)}
                        placeholder={lang === 'vi' ? 'https://www.facebook.com/... (Link bài viết trên Facebook)' : 'https://www.facebook.com/... (Facebook post URL)'}
                        className="w-full p-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white focus:outline-hidden focus:border-indigo-500 font-mono max-w-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Post Copy */}
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800 text-xs leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words">
                      <div className={!isExpanded ? 'line-clamp-4' : ''}>
                        {post.post_content}
                      </div>

                      {post.post_content.length > 200 && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(post.id)}
                          className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronUp className="w-3.5 h-3.5" />
                              <span>{t('collapse')}</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>{t('read_more')}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    {/* Attached Post Images (Infographic / News Card / Manual Uploads) */}
                    {(() => {
                      const postImages = getPostImages(post);
                      const isUploadingImg = uploadingImagePostId === post.id;
                      const isGeneratingImg = generatingImagePostId === post.id;
                      const imgErr = imageActionError[post.id];

                      return (
                        <div className="p-3 rounded-lg bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-200/60 dark:border-indigo-800/40 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-800 dark:text-indigo-300">
                              <ImageIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                              <span>
                                {lang === 'vi'
                                  ? `Hình ảnh đính kèm Facebook (${postImages.length})`
                                  : `Attached Facebook Images (${postImages.length})`}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <label
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
                                  isUploadingImg || isPublishing
                                    ? 'opacity-50 pointer-events-none bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400'
                                    : 'bg-white dark:bg-slate-900 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50'
                                }`}
                              >
                                {isUploadingImg ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Upload className="w-3 h-3" />
                                )}
                                <span>{lang === 'vi' ? 'Upload ảnh' : 'Upload'}</span>
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp"
                                  multiple
                                  className="hidden"
                                  disabled={isUploadingImg || isPublishing}
                                  onChange={(e) => {
                                    handleUploadPostImages(post.id, e.target.files);
                                    e.target.value = '';
                                  }}
                                />
                              </label>

                              <select
                                value={selectedCardThemeMap[post.id] || 'random'}
                                disabled={isGeneratingImg || isPublishing}
                                onChange={(e) =>
                                  setSelectedCardThemeMap((prev) => ({
                                    ...prev,
                                    [post.id]: e.target.value,
                                  }))
                                }
                                className="px-2 py-1 rounded-md text-[11px] font-semibold bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-slate-700 dark:text-slate-200 focus:outline-hidden focus:border-indigo-500 disabled:opacity-50 cursor-pointer"
                                title={
                                  lang === 'vi'
                                    ? 'Chọn giao diện Theme cho ảnh Card'
                                    : 'Select Card Style Theme'
                                }
                              >
                                {CARD_STYLE_THEME_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {lang === 'vi' ? opt.labelVi : opt.labelEn}
                                  </option>
                                ))}
                              </select>

                              <button
                                type="button"
                                disabled={isGeneratingImg || isPublishing}
                                onClick={() => handleGeneratePostImage(post.id)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition-colors cursor-pointer"
                                title={
                                  lang === 'vi'
                                    ? 'Tự động tạo lại ảnh Infographic / News Card thương hiệu Financial News'
                                    : 'Auto-generate branded Financial News Infographic / News Card'
                                }
                              >
                                {isGeneratingImg ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3 h-3" />
                                )}
                                <span>{lang === 'vi' ? 'Tạo ảnh Card' : 'Generate Card'}</span>
                              </button>
                            </div>
                          </div>

                          {imgErr && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-md px-2 py-1">
                              {imgErr}
                            </div>
                          )}

                          {postImages.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                              {postImages.map((imgPath) => {
                                const imgUrl = getPostImageUrl(imgPath);
                                return (
                                  <div
                                    key={imgPath}
                                    className="relative group w-20 h-24 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-900 shrink-0"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={imgUrl}
                                      alt="Post attachment"
                                      onClick={() => setPreviewPostImage(imgUrl)}
                                      className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform"
                                    />
                                    {!isPublishing && (
                                      <button
                                        type="button"
                                        onClick={() => handleDeletePostImage(post.id, imgPath)}
                                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 hover:bg-rose-600 text-white flex items-center justify-center opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                                        title={lang === 'vi' ? 'Xóa ảnh này' : 'Remove image'}
                                      >
                                        <X className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {lang === 'vi'
                                ? 'Chưa có ảnh đính kèm (sẽ đăng text-only). Bấm "Upload ảnh" hoặc "Tạo ảnh Card" để đính kèm.'
                                : 'No attached images yet (text-only post). Click "Upload" or "Generate Card".'}
                            </p>
                          )}
                        </div>
                      );
                    })()}

                    {/* Auto-comment preview */}
                    <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/40 text-xs space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          <span>{t('comment_source_title')}</span>
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{post.comment_content.length} {lang === 'vi' ? 'ký tự' : 'chars'}</span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-all line-clamp-2">
                        {post.comment_content}
                      </div>
                    </div>
                  </div>
                )}

                {/* Footer Toolbar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2.5 border-t border-[var(--app-border)] text-xs">
                  {/* Left: Meta links & options */}
                  <div className="flex items-center justify-between gap-2 w-full sm:w-auto">
                    <div className="flex flex-wrap items-center gap-1.5 py-0.5">
                      {post.fb_post_url && (
                        <a
                          href={post.fb_post_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 hover:underline shrink-0"
                        >
                          <FacebookIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>{t('open_fb')} ↗</span>
                        </a>
                      )}

                      {post.screenshot_path && (
                        <button
                          type="button"
                          onClick={() => setPreviewScreenshot(post.screenshot_path || null)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/60 hover:text-slate-900 dark:hover:text-white shrink-0 cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                          <span>{t('screenshot')}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-1.5 w-full sm:w-auto">
                    {isEditing ? (
                      <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="btn btn-sm btn-ghost flex-1 sm:flex-initial"
                        >
                          {t('btn_cancel')}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(post.id)}
                          className="btn btn-sm btn-emerald flex-1 sm:flex-initial"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{t('btn_save')}</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* Secondary Toolbar: Edit, Regenerate, Comment, Edit link, Delete */}
                        <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(post)}
                            className="btn btn-sm btn-secondary px-2.5 justify-center cursor-pointer h-8 shrink-0"
                          >
                            {t('btn_edit')}
                          </button>

                          {/* Regenerate AI Post Button */}
                          <button
                            type="button"
                            onClick={() => handleLocalRegenerate(post.id)}
                            disabled={isPublishing || isCommenting || regeneratingId === post.id || localRegeneratingId === post.id}
                            className="btn btn-sm btn-secondary px-2.5 flex-1 sm:flex-initial justify-center inline-flex items-center gap-1 cursor-pointer text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 h-8 whitespace-nowrap"
                            title={lang === 'vi' ? 'Yêu cầu AI viết lại nội dung bài đăng này' : 'Regenerate post content with AI'}
                          >
                            <Sparkles className={`w-3.5 h-3.5 shrink-0 text-indigo-500 ${(regeneratingId === post.id || localRegeneratingId === post.id) ? 'animate-spin' : ''}`} />
                            <span>
                              {(regeneratingId === post.id || localRegeneratingId === post.id)
                                ? (lang === 'vi' ? 'Đang viết...' : 'Regenerating...')
                                : (lang === 'vi' ? 'Viết lại' : 'Regenerate')}
                            </span>
                          </button>

                          {/* Manual Link Correction Button */}
                          <button
                            type="button"
                            onClick={() => handleStartCorrectLink(post)}
                            disabled={isPublishing || isCommenting}
                            className="btn btn-sm btn-secondary px-2 sm:px-2.5 inline-flex items-center gap-1 cursor-pointer h-8 shrink-0"
                            title={lang === 'vi' ? 'Chỉnh sửa liên kết Facebook bài viết thủ công' : 'Correct Facebook post link manually'}
                          >
                            <Link2 className="w-3.5 h-3.5 text-blue-500" />
                            <span className="hidden sm:inline">{lang === 'vi' ? 'Sửa link' : 'Edit link'}</span>
                          </button>

                          {/* Schedule / Reschedule Button */}
                          {post.status !== 'published' && (
                            <button
                              type="button"
                              onClick={() => {
                                setSchedulingPost(post);
                                if (post.scheduled_at) {
                                  const d = new Date(post.scheduled_at);
                                  if (!Number.isNaN(d.getTime())) {
                                    const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
                                      .toISOString()
                                      .slice(0, 16);
                                    setScheduleInput(localIso);
                                  } else {
                                    setScheduleInput('');
                                  }
                                } else {
                                  const def = new Date(Date.now() + 30 * 60000);
                                  const localIso = new Date(def.getTime() - def.getTimezoneOffset() * 60000)
                                    .toISOString()
                                    .slice(0, 16);
                                  setScheduleInput(localIso);
                                }
                              }}
                              disabled={isPublishing || isCommenting}
                              className={`btn btn-sm btn-secondary px-2 sm:px-2.5 inline-flex items-center gap-1 cursor-pointer h-8 shrink-0 ${
                                post.status === 'scheduled'
                                  ? 'text-amber-600 dark:text-amber-400 border-amber-300 dark:border-amber-700/60 bg-amber-50/60 dark:bg-amber-950/30'
                                  : ''
                              }`}
                              title={lang === 'vi' ? 'Lên lịch hoặc đổi giờ đăng tự động' : 'Schedule or reschedule auto-publish'}
                            >
                              <CalendarClock className="w-3.5 h-3.5 text-amber-500" />
                              <span className="hidden sm:inline">
                                {post.status === 'scheduled' && post.scheduled_at
                                  ? formatDateTime(post.scheduled_at)
                                  : (lang === 'vi' ? 'Lên lịch' : 'Schedule')}
                              </span>
                            </button>
                          )}

                          {onComment && (
                            <button
                              type="button"
                              onClick={() => {
                                setCommentModalPost(post);
                                setCustomPostUrl(post.fb_post_url || '');
                              }}
                              disabled={isCommenting || isCommentQueued}
                              className="btn btn-sm btn-secondary px-2.5 flex-1 sm:flex-initial justify-center inline-flex items-center gap-1 h-8 whitespace-nowrap"
                              title={t('btn_comment')}
                            >
                              {isCommentQueued ? (
                                <>
                                  <Clock className="w-3.5 h-3.5 text-amber-500" />
                                  <span>{lang === 'vi' ? `Chờ #${commentQueuedIdx + 1}` : `#${commentQueuedIdx + 1}`}</span>
                                </>
                              ) : (
                                <>
                                  <MessageSquare className={`w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 ${isCommenting ? 'animate-spin' : ''}`} />
                                  <span>{t('btn_comment')}</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* Delete confirmation */}
                          {confirmDeleteId === post.id ? (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  setIsDeletingId(post.id);
                                  try {
                                    await onDelete(post.id);
                                  } finally {
                                    setIsDeletingId(null);
                                    setConfirmDeleteId(null);
                                  }
                                }}
                                disabled={isDeletingId === post.id}
                                className="btn btn-sm btn-danger px-2 text-[11px] h-8"
                              >
                                {isDeletingId === post.id ? '...' : t('btn_delete')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="btn btn-sm btn-secondary px-2 text-[11px] h-8"
                              >
                                {t('btn_cancel')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(post.id)}
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-slate-200 dark:border-slate-800 transition-colors shrink-0"
                              title={t('btn_delete')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {/* Primary Publish / Republish Button */}
                        {post.status === 'published' ? (
                          <button
                            type="button"
                            onClick={() => onPublish(post.id, true)}
                            disabled={isPublishing || isPublishQueued}
                            className="btn btn-sm btn-secondary text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 hover:border-indigo-400 dark:hover:border-indigo-600 w-full sm:w-auto justify-center font-semibold h-9 sm:h-8"
                            title={lang === 'vi' ? 'Đăng lại bài viết này lên Facebook' : 'Republish this post to Facebook'}
                          >
                            {isPublishQueued ? (
                              <>
                                <Clock className="w-3.5 h-3.5 text-amber-500" />
                                <span>{lang === 'vi' ? `Chờ #${publishQueuedIdx + 1}` : `Queued #${publishQueuedIdx + 1}`}</span>
                              </>
                            ) : (
                              <>
                                <RotateCcw className={`w-3.5 h-3.5 ${isPublishing ? 'animate-spin' : ''}`} />
                                <span>
                                  {isPublishing
                                    ? (lang === 'vi' ? 'Đang đăng lại...' : 'Republishing...')
                                    : (t('btn_republish') || 'Đăng lại')}
                                </span>
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onPublish(post.id, post.status === 'failed')}
                            disabled={isPublishing || isPublishQueued}
                            className="btn btn-sm btn-primary w-full sm:w-auto justify-center font-semibold h-9 sm:h-8"
                          >
                            {isPublishQueued ? (
                              <>
                                <Clock className="w-3.5 h-3.5" />
                                <span>{lang === 'vi' ? `Chờ #${publishQueuedIdx + 1}` : `Queued #${publishQueuedIdx + 1}`}</span>
                              </>
                            ) : (
                              <>
                                <Send className={`w-3.5 h-3.5 ${isPublishing ? 'animate-spin' : ''}`} />
                                <span>
                                  {isPublishing
                                    ? t('filter_publishing')
                                    : post.status === 'failed'
                                    ? (lang === 'vi' ? 'Đăng lại (Thử lại)' : 'Retry publish')
                                    : t('publish_now')}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          <Pagination
            currentPage={currentPage}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[5, 10, 20, 50]}
          />
        </div>
      )}

      {/* Attached Post Image Lightbox Modal */}
      {previewPostImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs pt-safe pb-safe"
          onClick={() => setPreviewPostImage(null)}
        >
          <div
            className="relative max-w-2xl w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-indigo-400" />
                <span>{lang === 'vi' ? 'Xem trước hình ảnh đính kèm Facebook Post' : 'Facebook Post Attached Image Preview'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setPreviewPostImage(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 max-h-[78vh] overflow-y-auto rounded-xl bg-slate-950 p-2 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewPostImage}
                alt="Attached post preview"
                className="max-w-full max-h-[72vh] h-auto rounded-lg border border-slate-800"
              />
            </div>
          </div>
        </div>
      )}

      {/* Screenshot Preview Modal */}
      {previewScreenshot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs pt-safe pb-safe">
          <div className="relative max-w-4xl w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-indigo-400" /> {lang === 'vi' ? 'Ảnh chụp màn hình đối soát Playwright' : 'Playwright Audit Screenshot'}
              </h3>
              <button
                onClick={() => setPreviewScreenshot(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 max-h-[75vh] overflow-y-auto rounded-xl bg-slate-950 p-2 flex items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/screenshots/${previewScreenshot}`}
                alt="Audit Screenshot"
                className="max-w-full h-auto rounded-lg border border-slate-800"
              />
            </div>
          </div>
        </div>
      )}

      {/* Comment Modal */}
      {commentModalPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs pt-safe pb-safe">
          <div className="relative max-w-lg w-full bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden p-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-emerald-400" /> {lang === 'vi' ? 'Tự động gửi bình luận vào bài đã đăng' : 'Auto-send comment to published post'}
              </h3>
              <button
                onClick={() => setCommentModalPost(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <span className="text-slate-400 font-medium">{lang === 'vi' ? 'Chủ đề bài viết:' : 'Post Topic:'}</span>
                <p className="font-bold text-white mt-0.5">{commentModalPost.trend_title}</p>
              </div>

              <div>
                <label className="block text-slate-300 font-medium mb-1">
                  {lang === 'vi' ? 'Đường dẫn bài viết Facebook (Tùy chọn):' : 'Facebook Post URL (Optional):'}
                </label>
                <input
                  type="text"
                  placeholder={lang === 'vi' ? 'https://www.facebook.com/... (để trống nếu muốn gửi vào bài mới nhất Fanpage)' : 'https://www.facebook.com/... (leave blank to post to latest Page post)'}
                  value={customPostUrl}
                  onChange={(e) => setCustomPostUrl(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-white placeholder-slate-500 focus:outline-hidden focus:border-emerald-500 font-mono"
                />
              </div>

              <div>
                <span className="text-slate-400 font-medium">{lang === 'vi' ? 'Bình luận nguồn sẽ gửi:' : 'Source comment to send:'}</span>
                <div className="mt-1 p-2.5 rounded-lg bg-slate-950 border border-slate-800 text-emerald-300 font-mono whitespace-pre-wrap max-h-36 overflow-y-auto leading-relaxed">
                  {commentModalPost.comment_content}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                <button
                  onClick={() => setCommentModalPost(null)}
                  className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  {t('btn_cancel')}
                </button>
                <button
                  onClick={async () => {
                    const postId = commentModalPost.id;
                    const url = customPostUrl.trim() || undefined;
                    setCommentModalPost(null);
                    if (onComment) {
                      await onComment(postId, url);
                    }
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{lang === 'vi' ? 'Bắt đầu gửi bình luận' : 'Send Comment'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CORRECT LINK MODAL (Quick edit Facebook Post link) */}
      {correctingLinkPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-3 sm:px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] bg-black/75 backdrop-blur-xs">
          <div className="relative max-w-lg w-full app-card rounded-2xl p-5 shadow-2xl border border-[var(--app-border)] space-y-4 max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 text-blue-500" />
                <h3 className="font-bold text-sm sm:text-base text-[var(--app-text)]">
                  {lang === 'vi' ? 'Chỉnh sửa liên kết Facebook bài viết' : 'Correct Facebook Post Link'}
                </h3>
              </div>
              <button
                onClick={() => setCorrectingLinkPost(null)}
                className="text-[var(--app-text-muted)] hover:text-[var(--app-text)] p-1 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Post title display */}
            <div className="p-2.5 rounded-lg app-subcard border border-[var(--app-border)] flex items-center gap-2 text-xs">
              <FileText className="w-4 h-4 text-indigo-400 shrink-0" />
              <span className="font-semibold truncate text-[var(--app-text)]">
                {correctingLinkPost.trend_title}
              </span>
            </div>

            {/* Facebook Post Link */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--app-text)] flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <FacebookIcon className="w-3.5 h-3.5 text-blue-500" />
                  <span>{lang === 'vi' ? 'Link bài viết Facebook:' : 'Facebook Post Link:'}</span>
                </span>
                {correctFbUrl && (
                  <a
                    href={correctFbUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-blue-500 hover:underline inline-flex items-center gap-1"
                  >
                    <span>{lang === 'vi' ? 'Mở thử' : 'Test open'}</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </label>
              <input
                type="url"
                value={correctFbUrl}
                onChange={(e) => setCorrectFbUrl(e.target.value)}
                placeholder={lang === 'vi' ? 'https://www.facebook.com/... (Link bài viết trên Fanpage)' : 'https://www.facebook.com/... (Fanpage post URL)'}
                className="app-input w-full text-xs p-2.5 rounded-lg border border-[var(--app-border)] font-mono text-[var(--app-text)] placeholder:text-[var(--app-text-muted)]"
              />
              <p className="text-[10px] text-[var(--app-text-secondary)]">
                {lang === 'vi'
                  ? 'Dán link bài viết trực tiếp trên Facebook để tiện theo dõi và gửi bình luận nguồn tin tự động.'
                  : 'Paste the direct Facebook post link to easily view and auto-send source comments.'}
              </p>
            </div>

            {/* Status option */}
            {correctingLinkPost.status !== 'published' && (
              <div className="p-3 rounded-lg app-subcard border border-[var(--app-border)] space-y-2">
                <div className="text-[11px] font-semibold text-[var(--app-text)]">
                  {lang === 'vi' ? 'Tùy chọn trạng thái:' : 'Status option:'}
                </div>
                <label className="flex items-center gap-2 text-xs text-[var(--app-text)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={correctMarkPublished}
                    onChange={(e) => setCorrectMarkPublished(e.target.checked)}
                    className="rounded border-[var(--app-border)] text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>
                    {lang === 'vi'
                      ? 'Đánh dấu bài viết là "Đã xuất bản" (Published) nếu có link'
                      : 'Mark post as "Published" if link is provided'}
                  </span>
                </label>
              </div>
            )}

            {/* Actions */}
            <div className="pt-2 border-t border-[var(--app-border)] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCorrectingLinkPost(null)}
                disabled={isSavingCorrectLink}
                className="btn btn-sm btn-ghost text-xs cursor-pointer"
              >
                {t('btn_cancel')}
              </button>
              <button
                type="button"
                onClick={handleSaveCorrectLink}
                disabled={isSavingCorrectLink}
                className="btn btn-sm btn-primary text-xs cursor-pointer"
              >
                {isSavingCorrectLink ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    <span>{t('saving')}</span>
                  </>
                ) : (
                  <>
                    <Save className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'Lưu liên kết' : 'Save Link'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CREATE MANUAL POST MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-3 sm:px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl app-card border border-[var(--app-border)] p-5 shadow-2xl space-y-4 max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-indigo-500" />
                <h3 className="text-sm font-bold text-inherit">
                  {lang === 'vi' ? 'Tạo Bài viết Thủ công' : 'Create Manual Post'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Khu vực (Geo)' : 'Region (Geo)'}
                </label>
                <select
                  value={newGeo}
                  onChange={(e) => {
                    const g = e.target.value;
                    setNewGeo(g);
                    setNewLang(g === 'VN' ? 'vi' : g === 'JP' ? 'ja' : 'en');
                  }}
                  className="w-full h-9 px-2.5 app-input rounded-lg text-xs"
                >
                  <option value="VN">🇻🇳 VN</option>
                  <option value="US">🇺🇸 US</option>
                  <option value="GB">🇬🇧 GB</option>
                  <option value="SG">🇸🇬 SG</option>
                  <option value="JP">🇯🇵 JP</option>
                  <option value="IN">🇮🇳 IN</option>
                </select>
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Ngôn ngữ' : 'Language'}
                </label>
                <select
                  value={newLang}
                  onChange={(e) => setNewLang(e.target.value)}
                  className="w-full h-9 px-2.5 app-input rounded-lg text-xs"
                >
                  <option value="vi">Tiếng Việt (vi)</option>
                  <option value="en">English (en)</option>
                  <option value="ja">日本語 (ja)</option>
                </select>
              </div>
              <div className="sm:col-span-1">
                <label className="block text-xs font-semibold text-inherit mb-1">
                  {lang === 'vi' ? 'Hẹn giờ đăng (Tùy chọn)' : 'Schedule Time (Optional)'}
                </label>
                <input
                  type="datetime-local"
                  value={newScheduledAt}
                  onChange={(e) => setNewScheduledAt(e.target.value)}
                  className="w-full h-9 px-2.5 app-input rounded-lg text-xs"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-inherit mb-1">
                {lang === 'vi' ? 'Tiêu đề / Chủ đề (dùng cho thẻ & tạo ảnh AI)' : 'Title / Topic (for display & AI image)'}
              </label>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={lang === 'vi' ? 'VD: Giá vàng SJC bật tăng mạnh đầu phiên...' : 'e.g. Gold prices surge at market open...'}
                className="w-full h-9 px-3 app-input rounded-lg text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-inherit">
                  {lang === 'vi' ? 'Nội dung bài viết *' : 'Post Content *'}
                </label>
                <span className="text-[11px] font-mono text-slate-400">{newContent.length} chars</span>
              </div>
              <textarea
                rows={6}
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder={lang === 'vi' ? 'Nhập nội dung bài đăng Facebook...' : 'Write your Facebook post content...'}
                className="w-full p-3 app-input rounded-lg text-xs leading-relaxed"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-inherit mb-1">
                {lang === 'vi' ? 'Bình luận nguồn / Link (tự động bọc link /go/)' : 'Source Comment / Links (auto-wrapped via /go/)'}
              </label>
              <textarea
                rows={2}
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder={lang === 'vi' ? 'https://... (phân cách nhiều bình luận bằng dấu |)' : 'https://... (separate multiple comments with |)'}
                className="w-full p-2.5 app-input rounded-lg text-xs font-mono"
              />
            </div>

            <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
              <input
                type="checkbox"
                checked={newAutoImage}
                onChange={(e) => setNewAutoImage(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{lang === 'vi' ? 'Tự động tạo ảnh minh họa AI theo tiêu đề' : 'Auto-generate AI illustration image from title'}</span>
            </label>

            {createError && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-600 dark:text-rose-400">
                {createError}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[var(--app-border)]">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                disabled={isCreatingPost}
                className="btn btn-sm btn-ghost text-xs"
              >
                {t('btn_cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleCreateManualPost(false)}
                disabled={isCreatingPost}
                className="btn btn-sm btn-secondary text-xs font-semibold cursor-pointer"
              >
                {isCreatingPost ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : newScheduledAt ? (
                  <CalendarClock className="w-3.5 h-3.5 text-amber-500" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>
                  {newScheduledAt
                    ? (lang === 'vi' ? 'Lưu & Lên lịch' : 'Save & Schedule')
                    : (lang === 'vi' ? 'Lưu bản nháp' : 'Save Draft')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleCreateManualPost(true)}
                disabled={isCreatingPost}
                className="btn btn-sm btn-primary text-xs font-semibold cursor-pointer"
              >
                {isCreatingPost ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{lang === 'vi' ? 'Lưu & Đăng ngay' : 'Save & Publish Now'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QUICK SCHEDULE / RESCHEDULE MODAL */}
      {schedulingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl app-card border border-[var(--app-border)] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--app-border)]">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-amber-500" />
                <h3 className="text-sm font-bold text-inherit">
                  {lang === 'vi' ? 'Lên lịch đăng Bài viết' : 'Schedule Post'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSchedulingPost(null)}
                className="p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
              {schedulingPost.trend_title}
            </p>

            <div>
              <label className="block text-xs font-semibold text-inherit mb-1">
                {lang === 'vi' ? 'Chọn ngày & giờ tự động đăng' : 'Select date & time to auto-publish'}
              </label>
              <input
                type="datetime-local"
                value={scheduleInput}
                onChange={(e) => setScheduleInput(e.target.value)}
                className="w-full h-9 px-3 app-input rounded-lg text-xs"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--app-border)]">
              {schedulingPost.status === 'scheduled' ? (
                <button
                  type="button"
                  onClick={() => handleSaveSchedule(true)}
                  disabled={isSavingSchedule}
                  className="btn btn-sm btn-ghost text-xs text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                >
                  {lang === 'vi' ? 'Hủy lịch' : 'Clear schedule'}
                </button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSchedulingPost(null)}
                  disabled={isSavingSchedule}
                  className="btn btn-sm btn-ghost text-xs"
                >
                  {t('btn_cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSchedule(false)}
                  disabled={isSavingSchedule || !scheduleInput}
                  className="btn btn-sm btn-primary text-xs cursor-pointer"
                >
                  {isSavingSchedule ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{lang === 'vi' ? 'Lưu lịch' : 'Save Schedule'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
