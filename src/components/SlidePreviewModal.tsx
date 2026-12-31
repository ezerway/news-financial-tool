'use client';

import React, { useState, useEffect } from 'react';
import { TrendItem, ReelItem } from '@/types';
import { VideoSlideScript } from '@/services/video-script-generator';
import {
  X,
  Film,
  Sparkles,
  RotateCcw,
  Play,
  Layers,
  ChevronRight,
  ChevronLeft,
  Check,
  CheckCircle2,
  Edit3,
  Eye,
  Loader2,
  Clock,
  Tag,
  MessageCircle,
} from 'lucide-react';
import { useI18n } from '@/context/I18nThemeContext';

export interface SlidePreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  trend?: TrendItem | null;
  reel?: ReelItem | null;
  onRenderVideo: (
    targetId: string,
    force: boolean,
    templateId?: string,
    customScript?: VideoSlideScript
  ) => Promise<void>;
  isRendering?: boolean;
}

const TEMPLATE_OPTIONS = [
  { id: 'random', nameVi: '🎲 Ngẫu nhiên thông minh', nameEn: '🎲 Smart Random', descVi: 'Tự động chọn mẫu tối ưu', descEn: 'Auto-select optimal template' },
  { id: 'modern_dark', nameVi: '🌌 Hiện đại & Tối giản', nameEn: '🌌 Modern & Minimal', descVi: 'Navy Blue & Kính mờ sang trọng', descEn: 'Navy Blue & Frosted Glass' },
  { id: 'bloomberg_terminal', nameVi: '📈 Wall Street Terminal', nameEn: '📈 Wall Street Terminal', descVi: 'Tone đen sâu & Vàng tài chính', descEn: 'Deep black & Financial gold' },
  { id: 'editorial_magazine', nameVi: '💎 Tạp chí Sang trọng', nameEn: '💎 Editorial Magazine', descVi: 'Obsidian & Vàng Champagne', descEn: 'Obsidian & Champagne gold' },
  { id: 'neon_cyber', nameVi: '⚡ Cyberpunk Neon', nameEn: '⚡ Cyberpunk Neon', descVi: 'Cyan & Magenta FinTech tương lai', descEn: 'Cyan & Magenta futuristic' },
  { id: 'crimson_breaking', nameVi: '🚨 Thời sự & Khẩn cấp', nameEn: '🚨 Breaking News', descVi: 'Đỏ Crimson rực lửa & Báo động nóng', descEn: 'Crimson Red & Urgent alerts' },
  { id: 'emerald_wealth', nameVi: '👑 Thịnh vượng & Đầu tư', nameEn: '👑 Emerald Wealth', descVi: 'Xanh ngọc lục bảo & Vàng Gold quý phái', descEn: 'Emerald Green & Rich Gold' },
  { id: 'sunset_gradient', nameVi: '🌅 TikTok GenZ Sunset', nameEn: '🌅 TikTok GenZ Sunset', descVi: 'Cam san hô & Tím Neon sôi động bắt mắt', descEn: 'Coral Orange & Neon Purple' },
  { id: 'kinetic_swiss', nameVi: '🗞️ Kinetic Swiss Editorial', nameEn: '🗞️ Kinetic Swiss Editorial', descVi: 'Nền giấy sáng, đỏ son & Curtain Wipe hiện đại', descEn: 'Light paper, Swiss vermilion & Curtain Wipe' },
  { id: 'apple_spatial', nameVi: '🫧 Spatial Glass Bento', nameEn: '🫧 Spatial Glass Bento', descVi: 'Kính VisionOS, Bento Cards & 3D Depth Bokeh', descEn: 'VisionOS glass, Bento Cards & 3D Depth Bokeh' },
  { id: 'prism_kinetic', nameVi: '⚡ Prism Slash Kinetic', nameEn: '⚡ Prism Slash Kinetic', descVi: 'Lime & Cyan, cắt chéo Shutter Slash & Whip-Slide', descEn: 'Acid Lime & Cyan, Diagonal Shutter & Whip-Slide' },
  { id: 'neo_brutalist', nameVi: '🎨 Neo-Brutalist Pop Zine', nameEn: '🎨 Neo-Brutalist Pop Zine', descVi: 'Pop-Art viền đen đậm, sticker vàng & Card Slam', descEn: 'Bold ink borders, stickers & Card Slam' },
  { id: 'cinema_noir', nameVi: '🎞️ Cinema Noir 35mm Film', nameEn: '🎞️ Cinema Noir 35mm Film', descVi: 'Phim tài liệu 35mm, timecode & Film Gate-Roll', descEn: '35mm film strip, SMPTE timecode & Gate-Roll' },
  { id: 'origami_horizon', nameVi: '🌗 Liquid Split-Horizon', nameEn: '🌗 Liquid Split-Horizon', descVi: 'Chia đôi Sáng/Tối sang trọng & Split-Horizon Iris', descEn: 'Dark/Light split horizon & Iris Curtain' },
  { id: 'liquid_chrome', nameVi: '🫧 Liquid Glass Aura', nameEn: '🫧 Liquid Glass Aura', descVi: 'Kính lỏng 2026, cực quang & lấy nét quang học', descEn: '2026 Liquid Glass, aura mesh & optical focus' },
  { id: 'viral_social_card', nameVi: '📱 Viral Social Thread', nameEn: '📱 Viral Social Thread', descVi: 'Bài đăng tích xanh, Story bar & cuộn Feed', descEn: 'Verified thread post, Story bar & Feed snap' },
  { id: 'acid_rave_kinetic', nameVi: '⚡ Acid Lime Kinetic', nameEn: '⚡ Acid Lime Kinetic', descVi: 'Đen tuyền × Acid Lime, ticker & Laser Wipe', descEn: 'Obsidian × Acid Lime, marquee & Laser Wipe' },
  { id: 'warm_clay_podcast', nameVi: '🎙️ Warm Editorial Podcast', nameEn: '🎙️ Warm Editorial Podcast', descVi: 'Giấy kem ấm, đất nung & sóng âm Podcast', descEn: 'Warm paper, terracotta & live audio waveform' },
  { id: 'matcha_quiet_luxury', nameVi: '🍵 Matcha Quiet Luxury', nameEn: '🍵 Matcha Quiet Luxury', descVi: 'Xanh Matcha trầm, đồng xước & Botanical Veil', descEn: 'Deep matcha, brushed brass & Botanical Veil' },
  { id: 'retro_y2k_crt', nameVi: '📺 Retro Y2K CRT Broadcast', nameEn: '📺 Retro Y2K CRT Broadcast', descVi: 'Màn hình CRT, VHS REC & xanh phosphor', descEn: 'CRT screen, VHS REC & phosphor mint' },
  { id: 'cobalt_morning_brief', nameVi: '☀️ Cobalt Morning Brief', nameEn: '☀️ Cobalt Morning Brief', descVi: 'Bản tin sáng xanh Cobalt, trắng & vàng nắng', descEn: 'Morning brief in electric cobalt & sun yellow' },
  { id: 'paper_collage_scrapbook', nameVi: '📎 Paper Collage Scrapbook', nameEn: '📎 Paper Collage Scrapbook', descVi: 'Giấy Kraft, washi tape & bút dạ quang kiểu Vox', descEn: 'Kraft paper, washi tape & highlighter collage' },
];

export default function SlidePreviewModal({
  isOpen,
  onClose,
  trend,
  reel,
  onRenderVideo,
  isRendering = false,
}: SlidePreviewModalProps) {
  const { lang } = useI18n();

  const isForReel = !!reel && !trend;
  const targetId = trend?.id || reel?.id;
  const apiBase = isForReel ? `/api/reels/${reel?.id}/slide-preview` : `/api/trends/${trend?.id}/slide-preview`;
  const displayTitle =
    trend?.title ||
    reel?.caption?.split('\n')[0].replace(/^🔥\s*\[.*?\]\s*/i, '').trim() ||
    reel?.video_filename ||
    'Video Reel';
  const hasVideo = trend ? trend.video_generated === 1 : !!reel?.video_path;

  const [script, setScript] = useState<VideoSlideScript | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isFromCache, setIsFromCache] = useState(false);
  const [isSavingEdits, setIsSavingEdits] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState('random');
  const [activeTab, setActiveTab] = useState<'preview' | 'edit'>('preview');

  // Fetch script khi mở modal (Ưu tiên lấy kịch bản đã sinh trước đó)
  useEffect(() => {
    if (isOpen && targetId) {
      setErrorMsg(null);
      setIsLoading(true);
      setIsFromCache(false);
      fetch(apiBase)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.script) {
            setScript(data.script);
            setIsFromCache(!!data.fromCache);
          } else {
            setErrorMsg(data.error || (lang === 'vi' ? 'Không thể tải kịch bản slide' : 'Could not load slide script'));
          }
        })
        .catch((err) => {
          setErrorMsg(err.message || (lang === 'vi' ? 'Lỗi kết nối khi tải slide' : 'Connection error loading slides'));
        })
        .finally(() => {
          setIsLoading(false);
        });
    }
  }, [isOpen, targetId, apiBase, lang]);

  // Sinh lại script bằng AI khi người dùng chủ động yêu cầu
  const handleRegenerateScript = async () => {
    if (!targetId) return;
    setIsRegenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true }),
      });
      const data = await res.json();
      if (data.success && data.script) {
        setScript(data.script);
        setIsFromCache(false);
      } else {
        setErrorMsg(data.error || (lang === 'vi' ? 'Lỗi sinh lại kịch bản slide' : 'Error regenerating slide script'));
      }
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'vi' ? 'Lỗi kết nối' : 'Connection error'));
    } finally {
      setIsRegenerating(false);
    }
  };

  // Lưu chỉnh sửa kịch bản vào CSDL
  const handleSaveEdits = async () => {
    if (!targetId || !script) return;
    setIsSavingEdits(true);
    setErrorMsg(null);
    try {
      const res = await fetch(apiBase, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ script }),
      });
      const data = await res.json();
      if (data.success) {
        setSaveSuccessMsg(true);
        setTimeout(() => setSaveSuccessMsg(false), 2500);
      } else {
        setErrorMsg(data.error || (lang === 'vi' ? 'Lỗi khi lưu kịch bản' : 'Error saving script'));
      }
    } catch (err: any) {
      setErrorMsg(err.message || (lang === 'vi' ? 'Lỗi kết nối' : 'Connection error'));
    } finally {
      setIsSavingEdits(false);
    }
  };

  // Kích hoạt render video
  const handleStartRender = async () => {
    if (!targetId || !script) return;
    await onRenderVideo(targetId, true, selectedTemplate, script);
    onClose();
  };

  if (!isOpen || (!trend && !reel)) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-xs pt-safe pb-safe animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 bg-slate-50/80 dark:bg-slate-950/50 shrink-0">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                <Film className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                <span>{lang === 'vi' ? 'Xem trước kịch bản Video 9:16' : 'Video 9:16 Slide Preview'}</span>
              </span>
              {hasVideo && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 font-medium">
                  {lang === 'vi' ? 'Đã có video' : 'Has existing video'}
                </span>
              )}
              {isFromCache && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300 font-medium">
                  {lang === 'vi' ? '✓ Đã lưu kịch bản' : '✓ Saved script'}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              {displayTitle}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Toolbar: Template select + Regenerate + Mode switch */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 shrink-0">
              {lang === 'vi' ? 'Mẫu video:' : 'Template:'}
            </label>
            <select
              value={selectedTemplate}
              onChange={(e) => setSelectedTemplate(e.target.value)}
              className="h-8 px-2.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium text-inherit focus:outline-hidden focus:border-purple-500"
            >
              {TEMPLATE_OPTIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {lang === 'vi' ? t.nameVi : t.nameEn}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {/* Chuyển tab xem trước / chỉnh sửa */}
            <div className="inline-flex rounded-lg p-0.5 bg-slate-100 dark:bg-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('preview')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  activeTab === 'preview'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <Eye className="w-3.5 h-3.5 inline mr-1" />
                {lang === 'vi' ? 'Xem trước' : 'Preview'}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('edit')}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  activeTab === 'edit'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5 inline mr-1" />
                {lang === 'vi' ? 'Sửa chữ' : 'Edit'}
              </button>
            </div>

            {/* Nút sinh lại kịch bản với AI */}
            <button
              type="button"
              onClick={handleRegenerateScript}
              disabled={isLoading || isRegenerating || isRendering}
              className="btn btn-sm btn-secondary text-xs gap-1.5 font-semibold text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800 hover:bg-purple-50 dark:hover:bg-purple-950/40"
              title={lang === 'vi' ? 'Yêu cầu AI viết lại kịch bản slide khác' : 'Regenerate slide script with AI'}
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin text-purple-500' : ''}`} />
              <span>{isRegenerating ? (lang === 'vi' ? 'Đang viết lại...' : 'Regenerating...') : (lang === 'vi' ? 'Viết lại slide' : 'Regenerate')}</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {isLoading ? (
            <div className="py-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-purple-600 dark:text-purple-400 animate-spin mx-auto" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                {lang === 'vi' ? 'Đang đọc báo và xây dựng kịch bản slide 9:16...' : 'Generating 9:16 slide script...'}
              </p>
            </div>
          ) : errorMsg ? (
            <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs">
              {errorMsg}
            </div>
          ) : script ? (
            activeTab === 'preview' ? (
              /* TAB 1: VISUAL PREVIEW OF ALL SLIDES */
              <div className="space-y-4">
                {/* 1. SLIDE MỞ ĐẦU (INTRO) */}
                <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-800/80 bg-purple-50/40 dark:bg-purple-950/20 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-purple-700 dark:text-purple-400">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      {lang === 'vi' ? 'SLIDE 1: MỞ ĐẦU (INTRO - 3 GIÂY)' : 'SLIDE 1: INTRO (3 SECONDS)'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-purple-200/60 dark:bg-purple-900/60 font-mono">
                      {script.intro?.categoryLabel || (lang === 'vi' ? 'BẢN TIN' : 'NEWS')}
                    </span>
                  </div>
                  <h3 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">
                    {script.intro?.mainTitle || displayTitle}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 italic">
                    "{script.intro?.tagline || (lang === 'vi' ? 'Cập nhật tin tức thị trường nhanh nhất' : 'Fastest market updates')}"
                  </p>
                </div>

                {/* 2. SLIDE TIÊU ĐỀ (HEADLINE) */}
                <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-800/80 bg-blue-50/40 dark:bg-blue-950/20 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-blue-700 dark:text-blue-400">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      {lang === 'vi' ? 'SLIDE 2: TIÊU ĐỀ CHÍNH (HEADLINE)' : 'SLIDE 2: HEADLINE'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-blue-200/60 dark:bg-purple-900/60 font-mono">
                      {script.slide1?.timestamp || (lang === 'vi' ? 'Hôm nay' : 'Today')}
                    </span>
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    {script.slide1?.headline || displayTitle}
                  </h3>
                </div>

                {/* 3. CÁC SLIDE NỘI DUNG (CONTENT SLIDES) */}
                <div className="space-y-3">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-indigo-500" />
                    <span>
                      {lang === 'vi'
                        ? `NỘI DUNG CHI TIẾT & SỐ LIỆU (${script.contentSlides?.length || 0} NHÓM SLIDE)`
                        : `DETAILS & DATA (${script.contentSlides?.length || 0} SLIDE GROUPS)`}
                    </span>
                  </div>

                  {(script.contentSlides || []).map((cs, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400">
                        <span>{lang === 'vi' ? `NHÓM ${idx + 1}:` : `GROUP ${idx + 1}:`} {cs.title}</span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {cs.fragments?.length || 0} {lang === 'vi' ? 'ý chính' : 'points'}
                        </span>
                      </div>
                      <div className="space-y-1.5 pl-2 border-l-2 border-indigo-500/40">
                        {(cs.fragments || []).map((frag, fIdx) => (
                          <div
                            key={fIdx}
                            className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed"
                            dangerouslySetInnerHTML={{ __html: frag }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* 4. SLIDE KẾT THÚC (OUTRO) */}
                <div className="p-4 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/40 dark:bg-emerald-950/20 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>{lang === 'vi' ? 'SLIDE KẾT THÚC (OUTRO & KÊU GỌI TƯƠNG TÁC)' : 'OUTRO SLIDE & CALL TO ACTION'}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {script.outro?.ctaText || (lang === 'vi' ? 'Theo dõi kênh để đón xem bản tin tiếp theo!' : 'Follow our channel for next updates!')}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    {script.outro?.subText || (lang === 'vi' ? 'Bình luận ý kiến của bạn bên dưới.' : 'Leave your comment below.')}
                  </p>
                </div>
              </div>
            ) : (
              /* TAB 2: INLINE TEXT EDITING */
              <div className="space-y-4">
                {/* Edit Intro */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <h4 className="text-xs font-bold text-purple-600 dark:text-purple-400">
                    {lang === 'vi' ? 'Slide Mở đầu (Intro)' : 'Intro Slide'}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-0.5">{lang === 'vi' ? 'Nhãn chuyên mục:' : 'Category label:'}</label>
                      <input
                        type="text"
                        value={script.intro?.categoryLabel || ''}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            intro: { ...script.intro, categoryLabel: e.target.value },
                          })
                        }
                        className="w-full h-8 px-2.5 app-input rounded text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-0.5">Tagline:</label>
                      <input
                        type="text"
                        value={script.intro?.tagline || ''}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            intro: { ...script.intro, tagline: e.target.value },
                          })
                        }
                        className="w-full h-8 px-2.5 app-input rounded text-xs"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-0.5">{lang === 'vi' ? 'Tiêu đề lớn:' : 'Main title:'}</label>
                    <input
                      type="text"
                      value={script.intro?.mainTitle || ''}
                      onChange={(e) =>
                        setScript({
                          ...script,
                          intro: { ...script.intro, mainTitle: e.target.value },
                        })
                      }
                      className="w-full h-8 px-2.5 app-input rounded text-xs font-bold"
                    />
                  </div>
                </div>

                {/* Edit Headline */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <h4 className="text-xs font-bold text-blue-600 dark:text-blue-400">
                    {lang === 'vi' ? 'Slide Tiêu đề (Headline)' : 'Headline Slide'}
                  </h4>
                  <div>
                    <label className="text-[11px] text-slate-500 block mb-0.5">{lang === 'vi' ? 'Tiêu đề tin tức:' : 'News headline:'}</label>
                    <input
                      type="text"
                      value={script.slide1?.headline || ''}
                      onChange={(e) =>
                        setScript({
                          ...script,
                          slide1: { ...script.slide1, headline: e.target.value },
                        })
                      }
                      className="w-full h-8 px-2.5 app-input rounded text-xs font-bold"
                    />
                  </div>
                </div>

                {/* Edit Content Slides */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                    {lang === 'vi' ? 'Nội dung chi tiết & Đoạn dẫn' : 'Details & Key Points'}
                  </h4>
                  {(script.contentSlides || []).map((cs, cIdx) => (
                    <div key={cIdx} className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                      <label className="text-[11px] font-bold text-slate-500 block">
                        {lang === 'vi' ? `Nhóm ${cIdx + 1} - Tiêu đề nhóm:` : `Group ${cIdx + 1} - Title:`}
                      </label>
                      <input
                        type="text"
                        value={cs.title}
                        onChange={(e) => {
                          const newCS = [...script.contentSlides];
                          newCS[cIdx].title = e.target.value;
                          setScript({ ...script, contentSlides: newCS });
                        }}
                        className="w-full h-8 px-2.5 app-input rounded text-xs font-bold"
                      />

                      <div className="space-y-1.5 pt-1">
                        <label className="text-[10px] text-slate-400 block">{lang === 'vi' ? 'Các đoạn dẫn dữ kiện:' : 'Key data fragments:'}</label>
                        {(cs.fragments || []).map((frag, fIdx) => (
                          <textarea
                            key={fIdx}
                            rows={2}
                            value={frag.replace(/<[^>]*>/g, '')}
                            onChange={(e) => {
                              const newCS = [...script.contentSlides];
                              newCS[cIdx].fragments[fIdx] = e.target.value;
                              setScript({ ...script, contentSlides: newCS });
                            }}
                            className="w-full p-2 app-input rounded text-xs font-mono resize-y"
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Edit Outro */}
                <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                  <h4 className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                    {lang === 'vi' ? 'Slide Kết (Outro)' : 'Outro Slide'}
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-0.5">{lang === 'vi' ? 'Lời kêu gọi (CTA):' : 'Call to Action (CTA):'}</label>
                      <input
                        type="text"
                        value={script.outro?.ctaText || ''}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            outro: { ...script.outro, ctaText: e.target.value },
                          })
                        }
                        className="w-full h-8 px-2.5 app-input rounded text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500 block mb-0.5">{lang === 'vi' ? 'Câu kết phụ:' : 'Sub-text:'}</label>
                      <input
                        type="text"
                        value={script.outro?.subText || ''}
                        onChange={(e) =>
                          setScript({
                            ...script,
                            outro: { ...script.outro, subText: e.target.value },
                          })
                        }
                        className="w-full h-8 px-2.5 app-input rounded text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-sm btn-ghost text-xs"
          >
            {lang === 'vi' ? 'Đóng' : 'Close'}
          </button>

          <div className="flex items-center gap-2">
            {activeTab === 'edit' && (
              <button
                type="button"
                onClick={handleSaveEdits}
                disabled={isSavingEdits || !script}
                className="btn btn-sm btn-secondary text-xs gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>
                  {isSavingEdits
                    ? (lang === 'vi' ? 'Đang lưu...' : 'Saving...')
                    : saveSuccessMsg
                    ? (lang === 'vi' ? '✓ Đã lưu!' : '✓ Saved!')
                    : (lang === 'vi' ? 'Lưu kịch bản' : 'Save script')}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleStartRender}
              disabled={isLoading || isRendering || !script}
              className="btn btn-sm bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs gap-1.5 shadow-md active:scale-95 disabled:opacity-50"
            >
              {isRendering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{lang === 'vi' ? 'Đang tạo video...' : 'Rendering...'}</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-white" />
                  <span>{lang === 'vi' ? 'Tạo Video với kịch bản này' : 'Render Video with this script'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
