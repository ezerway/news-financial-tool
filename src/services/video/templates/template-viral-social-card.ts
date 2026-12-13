import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const viralSocialCardTemplate: VideoTemplateDefinition = {
  id: 'viral_social_card',
  name: 'Viral Social Thread',
  nameEn: 'Viral Social Thread',
  tagline: 'Phong cách bài đăng X / Threads tích xanh & cuộn feed TikTok siêu giữ chân người xem',
  badge: '📱 Viral Thread',
  category: 'Social & Viral',
  previewColor: 'linear-gradient(135deg, #FFFFFF 0%, #F1F5F9 55%, #0EA5E9 100%)',
  accentColor: '#0EA5E9',
  fontFamily: 'Inter / Native Social UI',
  features: [
    'Giao diện bài đăng Verified tích xanh + thanh tiến trình Story phân đoạn như Instagram/TikTok',
    'Chuyển cảnh Vertical Feed Snap (vuốt cuộn dọc đàn hồi tự nhiên như lướt Reels)',
    'Highlight bút dạ quang vàng chanh trên các con số & cụm dữ liệu quan trọng',
  ],
  render: buildViralSocialCardHtml,
};

function buildViralSocialCardHtml(
  script: VideoSlideScript,
  options: TemplateRenderOptions = {}
): string {
  const width = options.width || 720;
  const height = options.height || 1280;
  const duration = options.duration || calculateVideoDuration(script);
  const t = getTemplateStrings(options.language);

  const allFragments: string[] = [];
  for (const cs of script.contentSlides || []) {
    for (const f of cs.fragments || []) {
      if (f && f.trim()) allFragments.push(f.trim());
    }
  }

  const pages = paginateContentFragments(allFragments, options.language);
  const numPages = pages.length;
  const totalScenes = numPages + 3; // intro, headline, content..., outro

  const storySegmentsHtml = Array.from({ length: totalScenes })
    .map((_, idx) => `<div class="story-seg"><div class="story-seg-fill" id="story-fill-${idx}"></div></div>`)
    .join('\n');

  const verifiedSvg = `<svg viewBox="0 0 24 24" class="verified-icon" fill="#0EA5E9"><path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .494.083.964.237 1.4-1.272.65-2.147 2.018-2.147 3.6 0 1.495.782 2.798 1.942 3.486-.02.17-.032.34-.032.514 0 2.21 1.708 4 3.818 4 .47 0 .92-.086 1.335-.25.62 1.334 1.926 2.25 3.437 2.25 1.512 0 2.818-.916 3.437-2.25.415.163.865.248 1.336.248 2.11 0 3.818-1.79 3.818-4 0-.174-.012-.344-.033-.513 1.158-.687 1.943-1.99 1.943-3.484zm-6.616-3.334l-4.334 6.5a.749.749 0 0 1-1.041.208l-.115-.094-2.415-2.415a.749.749 0 1 1 1.06-1.06l1.77 1.767 3.825-5.74a.75.75 0 0 1 1.25.834z"/></svg>`;

  const contentScenesHtml = pages
    .map((pageFragments, pageIdx) => {
      const blocksHtml = pageFragments
        .map((frag, fragIdx) => {
          const threadNum = pageIdx * 2 + fragIdx + 1;
          return `
            <div class="thread-item" data-idx="${fragIdx}">
              <div class="thread-rail">
                <div class="thread-num-dot">${threadNum}</div>
                <div class="thread-line"></div>
              </div>
              <div class="thread-bubble">
                <div class="thread-text">${frag}</div>
              </div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="post-card">
            <div class="post-header">
              <div class="avatar-circle">FN</div>
              <div class="author-meta">
                <div class="author-row">
                  <span class="author-name">Financial News</span>
                  ${verifiedSvg}
                </div>
                <span class="author-handle">@financialnews • ${t.contentBadge}</span>
              </div>
              <span class="thread-pill">${pageIdx + 1}/${numPages}</span>
            </div>
            <h2 class="thread-topic">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="thread-list">
              ${blocksHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join('\n');

  const headlineTitle = script.slide1.headline || '';
  const headlineSize = headlineTitle.length > 78 ? '37px' : headlineTitle.length > 52 ? '43px' : '48px';

  return `<!DOCTYPE html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=${width}, height=${height}, initial-scale=1.0">
  <title>${headlineTitle || 'Viral Social Thread'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background: linear-gradient(180deg, #F8FAFC 0%, #EEF2F7 100%);
      color: #0F172A;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Soft ambient social accent glow */
    .bg-blob-1 {
      position: absolute;
      width: 440px;
      height: 440px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(14, 165, 233, 0.14), transparent 70%);
      top: -80px;
      right: -100px;
      pointer-events: none;
    }

    .bg-blob-2 {
      position: absolute;
      width: 420px;
      height: 420px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(99, 102, 241, 0.12), transparent 70%);
      bottom: -80px;
      left: -100px;
      pointer-events: none;
    }

    /* Instagram / TikTok Story Segmented Progress Bar at Top */
    .story-bar {
      position: absolute;
      top: 30px;
      left: 32px;
      right: 32px;
      z-index: 45;
      display: flex;
      gap: 7px;
    }

    .story-seg {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.12);
      overflow: hidden;
    }

    .story-seg-fill {
      height: 100%;
      width: 0%;
      background: #0F172A;
      border-radius: 999px;
    }

    /* Top Live Pill Bar */
    .top-status {
      position: absolute;
      top: 52px;
      left: 32px;
      right: 32px;
      z-index: 40;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
      padding: 7px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 800;
      color: #0F172A;
      letter-spacing: 0.04em;
    }

    .live-red-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #EF4444;
    }

    .time-chip {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      font-weight: 700;
      color: #64748B;
      background: rgba(255, 255, 255, 0.8);
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid #E2E8F0;
    }

    /* Stage */
    .stage {
      position: absolute;
      inset: 0;
      z-index: 20;
    }

    .scene {
      position: absolute;
      inset: 0;
      padding: 112px 32px 104px 32px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* Social Post Card */
    .post-card {
      background: #FFFFFF;
      border-radius: 30px;
      padding: 34px 30px;
      border: 1px solid rgba(15, 23, 42, 0.08);
      box-shadow:
        0 24px 60px rgba(15, 23, 42, 0.09),
        0 4px 12px rgba(15, 23, 42, 0.04);
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .post-header {
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .avatar-circle {
      width: 52px;
      height: 52px;
      border-radius: 50%;
      background: linear-gradient(135deg, #0F172A, #1E293B);
      color: #FFFFFF;
      font-size: 18px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.22);
    }

    .author-meta {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .author-row {
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .author-name {
      font-size: 19px;
      font-weight: 850;
      color: #0F172A;
    }

    .verified-icon {
      width: 20px;
      height: 20px;
      flex-shrink: 0;
    }

    .author-handle {
      font-size: 14px;
      font-weight: 600;
      color: #64748B;
    }

    .thread-pill {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 15px;
      font-weight: 800;
      color: #0284C7;
      background: #E0F2FE;
      padding: 6px 14px;
      border-radius: 999px;
    }

    /* INTRO */
    .intro-badge {
      align-self: flex-start;
      background: #FEF08A;
      color: #0F172A;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 7px 14px;
      border-radius: 10px;
    }

    .intro-title {
      font-size: 52px;
      font-weight: 900;
      line-height: 1.09;
      letter-spacing: -0.03em;
      color: #0F172A;
    }

    .intro-tagline {
      font-size: 25px;
      font-weight: 550;
      line-height: 1.45;
      color: #334155;
    }

    .social-engagement {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-top: 18px;
      border-top: 1px solid #F1F5F9;
      color: #64748B;
      font-size: 15px;
      font-weight: 700;
    }

    .eng-group {
      display: flex;
      gap: 20px;
    }

    /* HEADLINE */
    .breaking-pill {
      align-self: flex-start;
      background: #FEE2E2;
      color: #DC2626;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 7px 14px;
      border-radius: 999px;
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 900;
      line-height: 1.16;
      letter-spacing: -0.025em;
      color: #0F172A;
    }

    .quote-strip {
      background: #F8FAFC;
      border-left: 5px solid #0EA5E9;
      border-radius: 12px;
      padding: 16px 20px;
      font-size: 19px;
      font-weight: 600;
      color: #334155;
      line-height: 1.4;
    }

    /* CONTENT THREAD */
    .thread-topic {
      font-size: 24px;
      font-weight: 850;
      color: #0F172A;
      letter-spacing: -0.015em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .thread-list {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .thread-item {
      display: flex;
      gap: 16px;
      align-items: stretch;
      will-change: transform, opacity;
    }

    .thread-rail {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding-top: 4px;
    }

    .thread-num-dot {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      background: #0F172A;
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    .thread-line {
      flex: 1;
      width: 2.5px;
      border-radius: 999px;
      background: #E2E8F0;
    }

    .thread-bubble {
      flex: 1;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 20px;
      padding: 24px 24px;
    }

    .thread-text {
      font-size: 30px;
      font-weight: 700;
      line-height: 1.42;
      color: #0F172A;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      background: linear-gradient(180deg, transparent 52%, #FEF08A 52%, #FEF08A 95%, transparent 95%);
      padding: 0 4px;
      font-weight: 900;
      color: #0F172A;
    }

    /* OUTRO */
    .outro-card {
      align-items: center;
      text-align: center;
      padding: 44px 32px;
    }

    .outro-avatar {
      width: 78px;
      height: 78px;
      border-radius: 50%;
      background: linear-gradient(135deg, #0EA5E9, #2563EB);
      color: #FFFFFF;
      font-size: 28px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 14px 32px rgba(14, 165, 233, 0.35);
    }

    .outro-sub {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #0284C7;
    }

    .outro-headline {
      font-size: 38px;
      font-weight: 900;
      line-height: 1.15;
      color: #0F172A;
    }

    .outro-cta {
      width: 100%;
      background: #0F172A;
      color: #FFFFFF;
      font-size: 22px;
      font-weight: 850;
      padding: 18px 28px;
      border-radius: 999px;
      box-shadow: 0 12px 28px rgba(15, 23, 42, 0.22);
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 6px;
    }

    .icon-btn {
      width: 50px;
      height: 50px;
      border-radius: 50%;
      background: #F1F5F9;
      border: 1px solid #E2E8F0;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 24px; height: 24px; }

    /* Bottom Footer Hint */
    .bottom-hint {
      position: absolute;
      bottom: 34px;
      left: 32px;
      right: 32px;
      z-index: 40;
      display: flex;
      justify-content: center;
    }

    .hint-pill {
      font-size: 14px;
      font-weight: 700;
      color: #475569;
      background: rgba(255, 255, 255, 0.9);
      border: 1px solid #E2E8F0;
      padding: 8px 18px;
      border-radius: 999px;
      box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
    }
  </style>
</head>
<body>
  <div class="bg-blob-1"></div>
  <div class="bg-blob-2"></div>

  <div class="story-bar">
    ${storySegmentsHtml}
  </div>

  <div class="top-status">
    <div class="live-pill">
      <span class="live-red-dot" id="live-dot"></span>
      <span>${t.headlineTimestamp}</span>
    </div>
    <span class="time-chip" id="time-chip">00.0s</span>
  </div>

  <div class="stage">
    <!-- INTRO -->
    <div class="scene" id="scene-intro">
      <div class="post-card">
        <div class="post-header">
          <div class="avatar-circle">FN</div>
          <div class="author-meta">
            <div class="author-row">
              <span class="author-name">Financial News</span>
              ${verifiedSvg}
            </div>
            <span class="author-handle">@financialnews • ${t.headlineTimeFallback}</span>
          </div>
        </div>
        <div class="intro-badge">${script.intro.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
        <div class="social-engagement">
          <div class="eng-group">
            <span>♥ 12.4K</span>
            <span>💬 842</span>
            <span>↻ 3.1K</span>
          </div>
          <span>${t.introSpecialTag}</span>
        </div>
      </div>
    </div>

    <!-- HEADLINE -->
    <div class="scene" id="scene-headline">
      <div class="post-card">
        <div class="post-header">
          <div class="avatar-circle">FN</div>
          <div class="author-meta">
            <div class="author-row">
              <span class="author-name">Financial News</span>
              ${verifiedSvg}
            </div>
            <span class="author-handle">${script.slide1.timestamp || t.headlineTimeFallback}</span>
          </div>
        </div>
        <div class="breaking-pill">● ${script.slide1.category || t.headlineCategoryFallback}</div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <div class="quote-strip">${t.headlineFooterText}</div>
      </div>
    </div>

    <!-- CONTENT -->
    ${contentScenesHtml}

    <!-- OUTRO -->
    <div class="scene" id="scene-outro">
      <div class="post-card outro-card">
        <div class="outro-avatar">FN</div>
        <div class="outro-sub">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} ➔</div>
        <div class="outro-icons">
          <div class="icon-btn"><svg viewBox="0 0 24 24" fill="#1877F2" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-btn"><svg viewBox="0 0 24 24" fill="#0F172A" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-btn"><svg viewBox="0 0 24 24" fill="#FF0000" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-btn"><svg viewBox="0 0 24 24" fill="#0068FF" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="bottom-hint">
    <div class="hint-pill">${t.tickerRightText}</div>
  </div>

  <script>
    const DURATION = ${duration};
    const numPages = ${numPages};
    const introEnd = 3.2;
    const contentStart = numPages > 1 ? 6.8 : 7.2;
    const outroDuration = 4.4;
    const outroStart = DURATION - outroDuration;
    const timePerPage = (outroStart - contentStart) / numPages;

    const sceneIntro = document.getElementById('scene-intro');
    const sceneHeadline = document.getElementById('scene-headline');
    const sceneOutro = document.getElementById('scene-outro');
    const contentScenes = Array.from(document.querySelectorAll('.scene-content'));
    const allScenes = [sceneIntro, sceneHeadline].concat(contentScenes).concat([sceneOutro]);
    const timeChip = document.getElementById('time-chip');
    const liveDot = document.getElementById('live-dot');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutBack(x) {
      const c1 = 1.15;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    function easeInCubic(x) { return x * x * x; }

    const OVERLAP = 0.4;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (timeChip) timeChip.textContent = clamped.toFixed(1).padStart(4, '0') + 's';
      if (liveDot) liveDot.style.opacity = (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(clamped * 5))).toFixed(2);

      // Update Instagram/TikTok Story Segmented Progress Bar
      for (let i = 0; i < ranges.length; i++) {
        const fill = document.getElementById('story-fill-' + i);
        if (!fill) continue;
        const r = ranges[i];
        const segP = clamp01((clamped - r[0]) / Math.max(0.01, r[1] - r[0]));
        fill.style.width = (segP * 100).toFixed(2) + '%';
      }

      for (let i = 0; i < allScenes.length; i++) {
        const el = allScenes[i];
        if (!el) continue;
        const r = ranges[i];
        const isFirst = i === 0;
        const isLast = i === allScenes.length - 1;
        const enterStart = isFirst ? r[0] : r[0] - OVERLAP * 0.45;
        const exitEnd = isLast ? r[1] : r[1] + OVERLAP * 0.45;

        if (clamped < enterStart || clamped > exitEnd) {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
          continue;
        }

        el.style.visibility = 'visible';
        // Vertical Feed Swipe-Up Snap physics
        const inRaw = clamp01((clamped - enterStart) / 0.46);
        const inP = easeOutBack(inRaw);
        const outRaw = isLast ? 0 : clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.8));
        const outP = easeInCubic(outRaw);

        const enterY = isFirst ? (1 - inP) * 40 : (1 - inP) * 520;
        const exitY = -outP * 480;
        const scale = (0.94 + clamp01(inRaw) * 0.06) * (1 - outP * 0.08);
        const opacity = clamp01(inRaw * 2.2) * (1 - outP * 0.9);

        el.style.zIndex = String(10 + i);
        el.style.opacity = opacity.toFixed(3);
        el.style.transform = 'translate3d(0,' + (enterY + exitY).toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const items = el.querySelectorAll('.thread-item');
          items.forEach(function(item, idx) {
            const cRaw = clamp01((pageRel - (0.14 + idx * 0.95)) / 0.44);
            const cP = easeOutBack(cRaw);
            item.style.opacity = clamp01(cRaw * 2).toFixed(3);
            item.style.transform = 'translate3d(0,' + ((1 - cP) * 32).toFixed(1) + 'px,0)';
          });
        }
      }
    };

    window.seekTo(0);

    if (window.__AUTO_PLAY__) {
      let startTime = null;
      function step(ts) {
        if (!startTime) startTime = ts;
        const elapsed = (ts - startTime) / 1000;
        window.seekTo(elapsed);
        if (elapsed < DURATION) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
  </script>
</body>
</html>`;
}
