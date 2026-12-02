import { VideoSlideScript } from '../../video-script-generator';
import { TemplateRenderOptions, VideoTemplateDefinition } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const appleSpatialTemplate: VideoTemplateDefinition = {
  id: 'apple_spatial',
  name: 'Spatial Glass Bento',
  nameEn: 'Spatial Glass Bento',
  tagline: 'Kính không gian kiểu Apple VisionOS, chuyển cảnh 3D Depth Zoom & Bokeh Blur mượt mà',
  badge: 'Mới • VisionOS',
  category: 'Không gian 3D & Glassmorphism',
  previewColor: 'linear-gradient(135deg, #06091A 0%, #1E1B4B 52%, #0EA5E9 100%)',
  accentColor: '#38BDF8',
  fontFamily: 'SF Pro Display / Inter',
  features: [
    'Chuyển cảnh 3D Depth Zoom + Bokeh Blur tạo chiều sâu chuẩn Keynote',
    'Thẻ Bento kính mờ có vệt sáng Specular quét ngang khi xuất hiện',
    'Thanh tiến trình phân đoạn kiểu Stories ở đỉnh màn hình theo từng cảnh',
    'Quầng sáng Aurora chuyển động mượt đồng bộ theo timeline',
  ],
  render: buildAppleSpatialHtml,
};

export function buildAppleSpatialHtml(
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
      if (f && f.trim()) {
        allFragments.push(f.trim());
      }
    }
  }

  const slidePages = paginateContentFragments(allFragments, options.language);
  const numPages = slidePages.length;
  const totalSegments = numPages + 3; // Intro + Headline + N Content + Outro

  const segmentsHtml = Array.from({ length: totalSegments })
    .map(
      (_, idx) => `
      <div class="seg-track">
        <div id="seg-fill-${idx}" class="seg-fill"></div>
      </div>`
    )
    .join('');

  const contentScenesHtml = slidePages
    .map((pageFragments, pageIdx) => {
      const blocksHtml = pageFragments
        .map(
          (frag, blockIdx) => `
          <div class="bento-card" data-block-idx="${blockIdx}">
            <div class="bento-sheen"></div>
            <div class="bento-top-row">
              <span class="bento-chip">0${pageIdx * 2 + blockIdx + 1}</span>
              <span class="bento-dot"></span>
            </div>
            <div class="bento-text">${frag}</div>
          </div>
        `
        )
        .join('\n');

      return `
        <div id="scene-content-${pageIdx + 1}" class="scene scene-content">
          <div class="content-wrap">
            <div class="glass-pill-row">
              <span class="glass-pill">${t.contentBadge}</span>
              <span class="glass-step">${pageIdx + 1} / ${numPages}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="bento-grid">
              ${blocksHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=${width}, height=${height}, initial-scale=1.0">
  <title>${script.slide1.headline || 'Spatial Glass Bento'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #050816;
      color: #F8FAFC;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Orbiting Volumetric Aurora Orbs */
    .aurora-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      z-index: 1;
    }

    .orb {
      position: absolute;
      border-radius: 50%;
      filter: blur(90px);
      opacity: 0.55;
      will-change: transform;
    }

    .orb-1 {
      width: 520px;
      height: 520px;
      background: radial-gradient(circle, #4F46E5 0%, rgba(79, 70, 229, 0) 70%);
      top: -120px;
      left: -100px;
    }

    .orb-2 {
      width: 480px;
      height: 480px;
      background: radial-gradient(circle, #0EA5E9 0%, rgba(14, 165, 233, 0) 70%);
      bottom: -80px;
      right: -110px;
    }

    .orb-3 {
      width: 380px;
      height: 380px;
      background: radial-gradient(circle, #A855F7 0%, rgba(168, 85, 247, 0) 70%);
      top: 42%;
      left: 25%;
      opacity: 0.35;
    }

    /* Fine noise / starlight overlay */
    .spatial-vignette {
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at 50% 50%, transparent 45%, rgba(2, 4, 14, 0.72) 100%);
      z-index: 2;
    }

    .shell {
      position: relative;
      z-index: 10;
      width: 100%;
      height: 100%;
      padding: 36px 44px 40px 44px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    /* Stories-style Segmented Top Bar */
    .segments-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-bottom: 22px;
    }

    .seg-track {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.16);
      overflow: hidden;
    }

    .seg-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #38BDF8, #818CF8);
    }

    .top-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 9px 18px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(20px);
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.08em;
      color: #FFFFFF;
    }

    .brand-glow-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #38BDF8;
      box-shadow: 0 0 12px #38BDF8;
    }

    .top-time {
      font-size: 15px;
      font-weight: 600;
      color: rgba(226, 232, 240, 0.72);
    }

    /* 3D Perspective Stage */
    .stage {
      flex: 1;
      position: relative;
      perspective: 1100px;
      transform-style: preserve-3d;
    }

    .scene {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity, filter;
    }

    /* Glass Hero Panel (Intro) */
    .spatial-hero-card {
      position: relative;
      overflow: hidden;
      padding: 46px 40px;
      border-radius: 36px;
      background: linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 100%);
      border: 1px solid rgba(255, 255, 255, 0.24);
      box-shadow:
        0 30px 70px rgba(0, 0, 0, 0.55),
        inset 0 1px 0 rgba(255, 255, 255, 0.35);
      backdrop-filter: blur(26px);
    }

    .hero-kicker {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 18px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.18);
      border: 1px solid rgba(56, 189, 248, 0.45);
      color: #7DD3FC;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      margin-bottom: 28px;
    }

    .hero-title {
      font-size: 54px;
      font-weight: 900;
      line-height: 1.12;
      letter-spacing: -0.03em;
      background: linear-gradient(180deg, #FFFFFF 0%, #CBD5E1 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 24px;
    }

    .hero-tagline {
      font-size: 25px;
      font-weight: 500;
      line-height: 1.48;
      color: rgba(226, 232, 240, 0.85);
    }

    /* Headline Scene */
    .headline-panel {
      padding: 44px 38px;
      border-radius: 34px;
      background: linear-gradient(160deg, rgba(14, 165, 233, 0.16) 0%, rgba(15, 23, 42, 0.65) 100%);
      border: 1px solid rgba(125, 211, 252, 0.32);
      box-shadow:
        0 28px 65px rgba(0, 0, 0, 0.5),
        inset 0 1px 0 rgba(255, 255, 255, 0.28);
      backdrop-filter: blur(24px);
    }

    .headline-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 26px;
    }

    .headline-badge {
      padding: 8px 18px;
      border-radius: 999px;
      background: linear-gradient(90deg, #38BDF8, #6366F1);
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .headline-ts {
      font-size: 16px;
      color: #94A3B8;
      font-weight: 600;
    }

    .headline-main {
      font-size: 46px;
      font-weight: 900;
      line-height: 1.18;
      letter-spacing: -0.025em;
      color: #FFFFFF;
      margin-bottom: 26px;
    }

    .headline-sub {
      font-size: 20px;
      color: #93C5FD;
      font-weight: 600;
    }

    /* Content Bento Scene */
    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .glass-pill-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .glass-pill {
      padding: 8px 18px;
      border-radius: 999px;
      background: rgba(129, 140, 248, 0.18);
      border: 1px solid rgba(129, 140, 248, 0.42);
      color: #C7D2FE;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .glass-step {
      font-size: 17px;
      font-weight: 700;
      color: rgba(203, 213, 225, 0.8);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .content-title {
      font-size: 28px;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: -0.02em;
      color: #FFFFFF;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .bento-grid {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .bento-card {
      position: relative;
      overflow: hidden;
      padding: 30px 32px;
      border-radius: 28px;
      background: linear-gradient(155deg, rgba(255, 255, 255, 0.12) 0%, rgba(255, 255, 255, 0.04) 100%);
      border: 1px solid rgba(255, 255, 255, 0.2);
      box-shadow:
        0 20px 45px rgba(0, 0, 0, 0.35),
        inset 0 1px 0 rgba(255, 255, 255, 0.3);
      backdrop-filter: blur(22px);
      will-change: transform, opacity;
    }

    .bento-sheen {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 140px;
      background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.22), transparent);
      transform: translateX(-220px) skewX(-20deg);
      pointer-events: none;
    }

    .bento-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
    }

    .bento-chip {
      padding: 4px 12px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.2);
      border: 1px solid rgba(56, 189, 248, 0.4);
      color: #7DD3FC;
      font-size: 14px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .bento-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.35);
    }

    .bento-text {
      font-size: 29px;
      font-weight: 600;
      line-height: 1.44;
      color: #F1F5F9;
    }

    /* Outro Scene */
    .outro-card {
      text-align: center;
      padding: 50px 38px;
      border-radius: 36px;
      background: linear-gradient(160deg, rgba(255, 255, 255, 0.14) 0%, rgba(15, 23, 42, 0.65) 100%);
      border: 1px solid rgba(255, 255, 255, 0.26);
      box-shadow:
        0 32px 72px rgba(0, 0, 0, 0.55),
        inset 0 1px 0 rgba(255, 255, 255, 0.35);
      backdrop-filter: blur(26px);
    }

    .outro-sub {
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.16em;
      color: #7DD3FC;
      text-transform: uppercase;
      margin-bottom: 20px;
    }

    .outro-head {
      font-size: 44px;
      font-weight: 900;
      line-height: 1.16;
      color: #FFFFFF;
      margin-bottom: 34px;
    }

    .outro-pill-cta {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 18px 34px;
      border-radius: 999px;
      background: linear-gradient(90deg, #38BDF8 0%, #6366F1 100%);
      color: #FFFFFF;
      font-size: 22px;
      font-weight: 800;
      box-shadow: 0 14px 36px rgba(56, 189, 248, 0.38);
      margin-bottom: 36px;
    }

    .platforms-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
    }

    .platform-orb {
      width: 54px;
      height: 54px;
      border-radius: 18px;
      background: rgba(255, 255, 255, 0.1);
      border: 1px solid rgba(255, 255, 255, 0.22);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .platform-svg {
      width: 26px;
      height: 26px;
    }

    .bottom-caption {
      text-align: center;
      font-size: 15px;
      font-weight: 600;
      color: rgba(148, 163, 184, 0.78);
      letter-spacing: 0.04em;
    }
  </style>
</head>
<body>
  <div class="aurora-layer">
    <div id="orb-1" class="orb orb-1"></div>
    <div id="orb-2" class="orb orb-2"></div>
    <div id="orb-3" class="orb orb-3"></div>
  </div>
  <div class="spatial-vignette"></div>

  <div class="shell">
    <div>
      <div class="segments-bar">${segmentsHtml}</div>
      <div class="top-header">
        <div class="brand-pill">
          <span class="brand-glow-dot"></span>
          <span>FINANCIAL NEWS</span>
        </div>
        <div class="top-time">${t.headlineTimestamp}</div>
      </div>
    </div>

    <div class="stage">
      <!-- Intro -->
      <div id="scene-intro" class="scene">
        <div class="spatial-hero-card">
          <div class="hero-kicker">✦ ${script.intro?.categoryLabel || t.introCategoryFallback}</div>
          <h1 class="hero-title">${script.intro?.mainTitle || script.slide1.headline}</h1>
          <p class="hero-tagline">${script.intro?.tagline || t.introTaglineFallback}</p>
        </div>
      </div>

      <!-- Headline -->
      <div id="scene-headline" class="scene">
        <div class="headline-panel">
          <div class="headline-meta">
            <span class="headline-badge">${script.slide1.category || t.headlineCategoryFallback}</span>
            <span class="headline-ts">${script.slide1.timestamp || t.headlineTimeFallback}</span>
          </div>
          <h2 class="headline-main">${script.slide1.headline}</h2>
          <p class="headline-sub">${t.headlineFooterText}</p>
        </div>
      </div>

      <!-- Dynamic Content Bento Slides -->
      ${contentScenesHtml}

      <!-- Outro -->
      <div id="scene-outro" class="scene">
        <div class="outro-card">
          <div class="outro-sub">${script.outro?.subText || t.outroThanks}</div>
          <div class="outro-head">${t.outroHeadline}</div>
          <div class="outro-pill-cta">
            <span>${script.outro?.ctaText || t.outroCtaFallback}</span>
            <span>→</span>
          </div>
          <div class="platforms-row">
            <div class="platform-orb">
              <svg viewBox="0 0 24 24" fill="#1877F2" class="platform-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
            </div>
            <div class="platform-orb">
              <svg viewBox="0 0 24 24" fill="#FFFFFF" class="platform-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z" /></svg>
            </div>
            <div class="platform-orb">
              <svg viewBox="0 0 24 24" fill="#FF0000" class="platform-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" /></svg>
            </div>
            <div class="platform-orb">
              <svg viewBox="0 0 24 24" fill="#0068FF" class="platform-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z" /></svg>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="bottom-caption">${t.tickerRightText}</div>
  </div>

  <script>
    const DURATION = ${duration};
    const numPages = ${numPages};
    const totalSegments = ${totalSegments};

    const orb1 = document.getElementById('orb-1');
    const orb2 = document.getElementById('orb-2');
    const orb3 = document.getElementById('orb-3');
    const sceneIntro = document.getElementById('scene-intro');
    const sceneHeadline = document.getElementById('scene-headline');
    const sceneOutro = document.getElementById('scene-outro');
    const contentScenes = Array.from(document.querySelectorAll('.scene-content'));

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
    function easeOutBack(x) {
      const c1 = 1.45;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }

    const introEnd = 3.2;
    const contentStart = numPages > 1 ? 6.8 : 7.2;
    const outroDuration = 4.4;
    const outroStart = DURATION - outroDuration;
    const timePerPage = (outroStart - contentStart) / numPages;

    const segRanges = [
      [0, introEnd],
      [introEnd, contentStart],
    ];
    for (let i = 0; i < numPages; i++) {
      segRanges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    segRanges.push([outroStart, DURATION]);

    const allScenes = [sceneIntro, sceneHeadline].concat(contentScenes).concat([sceneOutro]);
    const OVERLAP = 0.36;

    function renderSceneAt(el, start, end, clamped, isFirst, isLast, contentIdx) {
      if (!el) return;
      const enterStart = isFirst ? start : start - OVERLAP * 0.45;
      const exitEnd = isLast ? end : end + OVERLAP * 0.55;

      if (clamped < enterStart || clamped > exitEnd) {
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        el.style.filter = 'none';
        return;
      }

      el.style.visibility = 'visible';
      const inP = easeOutCubic(clamp01((clamped - enterStart) / 0.52));
      const outP = isLast ? 0 : easeOutCubic(clamp01((clamped - (end - OVERLAP * 0.45)) / OVERLAP));

      const opacity = inP * (1 - outP);
      const scale = (0.86 + inP * 0.14) + (outP * 0.12);
      const rotX = (1 - inP) * 10 - outP * 7;
      const blurPx = (1 - inP) * 14 + outP * 14;

      el.style.opacity = opacity.toFixed(3);
      el.style.transform = 'scale(' + scale.toFixed(3) + ') rotateX(' + rotX.toFixed(2) + 'deg)';
      el.style.filter = blurPx > 0.25 ? 'blur(' + blurPx.toFixed(1) + 'px)' : 'none';

      if (contentIdx >= 0) {
        const pageRel = Math.max(0, clamped - start);
        const cards = el.querySelectorAll('.bento-card');
        cards.forEach(function(card, idx) {
          const cRel = pageRel - (0.14 + idx * 1.1);
          const raw = clamp01(cRel / 0.55);
          const sp = easeOutBack(raw);
          card.style.opacity = clamp01(raw * 1.4).toFixed(3);
          card.style.transform = 'translateY(' + ((1 - sp) * 34).toFixed(1) + 'px) scale(' + (0.94 + sp * 0.06).toFixed(3) + ')';

          const sheen = card.querySelector('.bento-sheen');
          if (sheen) {
            const shP = clamp01((cRel - 0.15) / 0.85);
            sheen.style.transform = 'translateX(' + (-220 + shP * 920).toFixed(1) + 'px) skewX(-20deg)';
          }
        });
      }
    }

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));

      // Deterministic orbiting aurora mesh
      if (orb1) orb1.style.transform = 'translate(' + (Math.sin(clamped * 0.55) * 70).toFixed(1) + 'px,' + (Math.cos(clamped * 0.45) * 55).toFixed(1) + 'px)';
      if (orb2) orb2.style.transform = 'translate(' + (Math.cos(clamped * 0.5) * -65).toFixed(1) + 'px,' + (Math.sin(clamped * 0.4) * -60).toFixed(1) + 'px)';
      if (orb3) orb3.style.transform = 'translate(' + (Math.sin(clamped * 0.7) * 50).toFixed(1) + 'px,' + (Math.cos(clamped * 0.6) * 45).toFixed(1) + 'px)';

      // Segmented Stories progress bar
      for (let i = 0; i < totalSegments; i++) {
        const fill = document.getElementById('seg-fill-' + i);
        if (!fill) continue;
        const r = segRanges[i];
        const p = clamped <= r[0] ? 0 : clamped >= r[1] ? 1 : (clamped - r[0]) / (r[1] - r[0]);
        fill.style.width = (p * 100).toFixed(1) + '%';
      }

      for (let i = 0; i < allScenes.length; i++) {
        const r = segRanges[i];
        const isFirst = i === 0;
        const isLast = i === allScenes.length - 1;
        const contentIdx = (i >= 2 && i < 2 + numPages) ? (i - 2) : -1;
        renderSceneAt(allScenes[i], r[0], r[1], clamped, isFirst, isLast, contentIdx);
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
