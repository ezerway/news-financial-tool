import { VideoSlideScript } from '../../video-script-generator';
import { TemplateRenderOptions, VideoTemplateDefinition } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const prismKineticTemplate: VideoTemplateDefinition = {
  id: 'prism_kinetic',
  name: 'Prism Slash Kinetic',
  nameEn: 'Prism Slash Kinetic',
  tagline: 'Phong cách FinTech Gen-Z tốc độ cao với Acid Lime, chuyển cảnh chém chéo Diagonal Slash & Whip-Slide',
  badge: 'Mới • Viral GenZ',
  category: 'Năng lượng & Tốc độ cao',
  previewColor: 'linear-gradient(135deg, #07070D 0%, #141726 55%, #C6FF00 100%)',
  accentColor: '#C6FF00',
  fontFamily: 'Space Grotesk / Inter',
  features: [
    'Chuyển cảnh Diagonal Shutter Slash (Acid Lime + Hyper Cyan) chém chéo toàn khung hình',
    'Thẻ nội dung Whip-Slide lao vào xen kẽ trái/phải kèm hiệu ứng nghiêng tốc độ skewX',
    'Dải ticker chạy chữ vô tận ở chân màn hình đồng bộ mượt theo timeline',
    'Tương phản mạnh #07070D & #C6FF00 cực hút mắt cho Shorts, TikTok & Reels',
  ],
  render: buildPrismKineticHtml,
};

export function buildPrismKineticHtml(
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
  const tickerText = `⚡ ${script.slide1.category || t.headlineCategoryFallback}  •  ${script.intro?.mainTitle || script.slide1.headline}  •  FINANCIAL NEWS 24/7  •  ${t.tickerRightText}  `;

  const contentScenesHtml = slidePages
    .map((pageFragments, pageIdx) => {
      const blocksHtml = pageFragments
        .map(
          (frag, blockIdx) => `
          <div class="prism-card" data-side="${blockIdx % 2 === 0 ? 'left' : 'right'}">
            <div class="prism-card-stripe ${blockIdx % 2 === 0 ? 'stripe-lime' : 'stripe-cyan'}"></div>
            <div class="prism-card-inner">
              <div class="prism-card-tag">${blockIdx % 2 === 0 ? '// INSIGHT' : '// IMPACT'} 0${pageIdx * 2 + blockIdx + 1}</div>
              <div class="prism-card-text">${frag}</div>
            </div>
          </div>
        `
        )
        .join('\n');

      return `
        <div id="scene-content-${pageIdx + 1}" class="scene scene-content">
          <div class="content-wrap">
            <div class="content-top">
              <span class="lime-tag">${t.contentBadge}</span>
              <span class="step-counter">${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="prism-cards">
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
  <title>${script.slide1.headline || 'Prism Slash Kinetic'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #07070D;
      color: #F8FAFC;
      font-family: -apple-system, BlinkMacSystemFont, "Space Grotesk", "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Angled Ambient Stripes */
    .bg-mesh {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 85% 15%, rgba(198, 255, 0, 0.14) 0%, transparent 45%),
        radial-gradient(circle at 12% 82%, rgba(0, 240, 255, 0.14) 0%, transparent 48%);
      z-index: 1;
    }

    .bg-scanlines {
      position: absolute;
      inset: 0;
      background-image: repeating-linear-gradient(
        -18deg,
        rgba(255, 255, 255, 0.022) 0px,
        rgba(255, 255, 255, 0.022) 2px,
        transparent 2px,
        transparent 44px
      );
      z-index: 2;
    }

    /* Dual-Layer Diagonal Shutter Slash Overlay */
    .slash-layer {
      position: absolute;
      inset: -120px;
      z-index: 50;
      pointer-events: none;
      will-change: transform;
      transform: translateX(-140%) skewX(-18deg);
    }

    .slash-lime {
      background: #C6FF00;
    }

    .slash-cyan {
      background: #00F0FF;
      z-index: 49;
    }

    .frame {
      position: relative;
      z-index: 10;
      width: 100%;
      height: 100%;
      padding: 40px 44px 28px 44px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    /* Top Header */
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .brand-chip {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      padding: 8px 18px;
      background: #C6FF00;
      color: #07070D;
      font-size: 18px;
      font-weight: 900;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      transform: skewX(-10deg);
    }

    .brand-chip span {
      transform: skewX(10deg);
      display: inline-block;
    }

    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 7px 14px;
      border-radius: 999px;
      background: rgba(0, 240, 255, 0.12);
      border: 1px solid rgba(0, 240, 255, 0.45);
      color: #00F0FF;
      font-size: 14px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      letter-spacing: 0.08em;
    }

    .live-pulse {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #00F0FF;
      box-shadow: 0 0 10px #00F0FF;
    }

    /* Stage */
    .stage {
      flex: 1;
      position: relative;
      overflow: hidden;
    }

    .scene {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* INTRO */
    .intro-kicker {
      display: inline-block;
      padding: 8px 18px;
      background: rgba(198, 255, 0, 0.14);
      border-left: 5px solid #C6FF00;
      color: #C6FF00;
      font-size: 17px;
      font-weight: 900;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      margin-bottom: 28px;
      width: fit-content;
    }

    .intro-title {
      font-size: 60px;
      font-weight: 900;
      line-height: 1.07;
      letter-spacing: -0.03em;
      color: #FFFFFF;
      text-shadow: 3px 0 0 rgba(0, 240, 255, 0.45), -3px 0 0 rgba(198, 255, 0, 0.45);
      margin-bottom: 28px;
    }

    .intro-slash-bar {
      height: 7px;
      width: 140px;
      background: linear-gradient(90deg, #C6FF00 0%, #00F0FF 100%);
      transform: skewX(-24deg);
      margin-bottom: 26px;
    }

    .intro-tagline {
      font-size: 26px;
      font-weight: 600;
      line-height: 1.44;
      color: #CBD5E1;
    }

    /* HEADLINE */
    .headline-wrap {
      padding: 38px 34px;
      background: rgba(18, 20, 34, 0.88);
      border: 2px solid rgba(198, 255, 0, 0.45);
      border-left: 8px solid #C6FF00;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.6);
    }

    .headline-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 22px;
    }

    .headline-cat {
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #07070D;
      background: #00F0FF;
      padding: 6px 14px;
    }

    .headline-ts {
      font-size: 15px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #94A3B8;
      font-weight: 700;
    }

    .headline-text {
      font-size: 46px;
      font-weight: 900;
      line-height: 1.16;
      letter-spacing: -0.025em;
      color: #FFFFFF;
      margin-bottom: 24px;
    }

    .headline-sub {
      font-size: 20px;
      font-weight: 700;
      color: #C6FF00;
    }

    /* CONTENT */
    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .content-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .lime-tag {
      padding: 6px 16px;
      background: #C6FF00;
      color: #07070D;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .step-counter {
      font-size: 26px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #00F0FF;
    }

    .content-title {
      font-size: 28px;
      font-weight: 900;
      line-height: 1.2;
      color: #FFFFFF;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .prism-cards {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .prism-card {
      display: flex;
      background: rgba(18, 21, 35, 0.92);
      border: 1.5px solid rgba(255, 255, 255, 0.12);
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
      will-change: transform, opacity;
    }

    .prism-card-stripe {
      width: 10px;
      flex-shrink: 0;
    }
    .stripe-lime { background: #C6FF00; }
    .stripe-cyan { background: #00F0FF; }

    .prism-card-inner {
      padding: 26px 28px;
      flex: 1;
    }

    .prism-card-tag {
      font-size: 14px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      letter-spacing: 0.1em;
      color: #94A3B8;
      margin-bottom: 10px;
    }

    .prism-card-text {
      font-size: 29px;
      font-weight: 700;
      line-height: 1.42;
      color: #F8FAFC;
    }

    /* OUTRO */
    .outro-box {
      text-align: center;
      padding: 46px 34px;
      border-radius: 24px;
      background: linear-gradient(155deg, rgba(198, 255, 0, 0.14) 0%, rgba(12, 14, 24, 0.95) 55%, rgba(0, 240, 255, 0.12) 100%);
      border: 2px solid rgba(198, 255, 0, 0.55);
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.65);
    }

    .outro-sub {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.18em;
      color: #00F0FF;
      text-transform: uppercase;
      margin-bottom: 18px;
    }

    .outro-title {
      font-size: 46px;
      font-weight: 900;
      line-height: 1.14;
      color: #FFFFFF;
      margin-bottom: 34px;
    }

    .outro-btn {
      display: inline-flex;
      align-items: center;
      gap: 12px;
      padding: 18px 36px;
      background: #C6FF00;
      color: #07070D;
      font-size: 23px;
      font-weight: 900;
      transform: skewX(-8deg);
      box-shadow: 6px 6px 0px #00F0FF;
      margin-bottom: 36px;
    }

    .outro-btn span {
      transform: skewX(8deg);
      display: inline-block;
    }

    .platforms-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 16px;
    }

    .plat-item {
      width: 54px;
      height: 54px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.08);
      border: 1.5px solid rgba(255, 255, 255, 0.18);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .plat-svg { width: 26px; height: 26px; }

    /* Bottom Live Ticker + Progress */
    .bottom-dock {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .ticker-strip {
      width: 100%;
      overflow: hidden;
      padding: 9px 0;
      background: rgba(198, 255, 0, 0.1);
      border-top: 1.5px solid rgba(198, 255, 0, 0.35);
      border-bottom: 1.5px solid rgba(0, 240, 255, 0.35);
      white-space: nowrap;
    }

    .ticker-track {
      display: inline-block;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.05em;
      color: #E2E8F0;
      will-change: transform;
    }

    .progress-track {
      width: 100%;
      height: 6px;
      background: rgba(255, 255, 255, 0.12);
      border-radius: 999px;
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #C6FF00, #00F0FF);
    }
  </style>
</head>
<body>
  <div class="bg-mesh"></div>
  <div class="bg-scanlines"></div>

  <div id="slash-cyan" class="slash-layer slash-cyan"></div>
  <div id="slash-lime" class="slash-layer slash-lime"></div>

  <div class="frame">
    <div class="top-bar">
      <div class="brand-chip"><span>FINANCIAL NEWS</span></div>
      <div class="live-pill">
        <span class="live-pulse"></span>
        <span>${t.headlineTag}</span>
      </div>
    </div>

    <div class="stage">
      <!-- Intro -->
      <div id="scene-intro" class="scene">
        <div class="intro-kicker">${script.intro?.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro?.mainTitle || script.slide1.headline}</h1>
        <div class="intro-slash-bar"></div>
        <p class="intro-tagline">${script.intro?.tagline || t.introTaglineFallback}</p>
      </div>

      <!-- Headline -->
      <div id="scene-headline" class="scene">
        <div class="headline-wrap">
          <div class="headline-meta">
            <span class="headline-cat">${script.slide1.category || t.headlineCategoryFallback}</span>
            <span class="headline-ts">${script.slide1.timestamp || t.headlineTimeFallback}</span>
          </div>
          <h2 class="headline-text">${script.slide1.headline}</h2>
          <p class="headline-sub">⚡ ${t.headlineFooterText}</p>
        </div>
      </div>

      <!-- Content Scenes -->
      ${contentScenesHtml}

      <!-- Outro -->
      <div id="scene-outro" class="scene">
        <div class="outro-box">
          <div class="outro-sub">${script.outro?.subText || t.outroThanks}</div>
          <div class="outro-title">${t.outroHeadline}</div>
          <div class="outro-btn"><span>${script.outro?.ctaText || t.outroCtaFallback} →</span></div>
          <div class="platforms-row">
            <div class="plat-item">
              <svg viewBox="0 0 24 24" fill="#1877F2" class="plat-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
            </div>
            <div class="plat-item">
              <svg viewBox="0 0 24 24" fill="#FFFFFF" class="plat-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z" /></svg>
            </div>
            <div class="plat-item">
              <svg viewBox="0 0 24 24" fill="#FF0000" class="plat-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" /></svg>
            </div>
            <div class="plat-item">
              <svg viewBox="0 0 24 24" fill="#0068FF" class="plat-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z" /></svg>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div class="bottom-dock">
      <div class="ticker-strip">
        <div id="ticker-track" class="ticker-track">${tickerText}${tickerText}${tickerText}</div>
      </div>
      <div class="progress-track">
        <div id="progress-fill" class="progress-fill"></div>
      </div>
    </div>
  </div>

  <script>
    const DURATION = ${duration};
    const numPages = ${numPages};

    const sceneIntro = document.getElementById('scene-intro');
    const sceneHeadline = document.getElementById('scene-headline');
    const sceneOutro = document.getElementById('scene-outro');
    const slashLime = document.getElementById('slash-lime');
    const slashCyan = document.getElementById('slash-cyan');
    const tickerTrack = document.getElementById('ticker-track');
    const progressFill = document.getElementById('progress-fill');
    const contentScenes = Array.from(document.querySelectorAll('.scene-content'));

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutExpo(x) { return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); }
    function easeInOutQuart(x) { return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2; }

    const introEnd = 3.2;
    const contentStart = numPages > 1 ? 6.8 : 7.2;
    const outroDuration = 4.4;
    const outroStart = DURATION - outroDuration;
    const timePerPage = (outroStart - contentStart) / numPages;

    const cutPoints = [introEnd, contentStart, outroStart];
    for (let p = 1; p < numPages; p++) {
      cutPoints.push(contentStart + p * timePerPage);
    }

    function updateDiagonalSlash(t) {
      const half = 0.22;
      let hit = null;
      for (let i = 0; i < cutPoints.length; i++) {
        if (Math.abs(t - cutPoints[i]) <= half) {
          hit = cutPoints[i];
          break;
        }
      }
      if (hit === null) {
        if (slashLime) slashLime.style.transform = 'translateX(-150%) skewX(-18deg)';
        if (slashCyan) slashCyan.style.transform = 'translateX(-150%) skewX(-18deg)';
        return;
      }
      const pLime = easeInOutQuart(clamp01((t - (hit - half)) / (half * 2)));
      const pCyan = easeInOutQuart(clamp01((t - (hit - half - 0.05)) / (half * 2)));
      if (slashLime) slashLime.style.transform = 'translateX(' + (-135 + pLime * 270).toFixed(1) + '%) skewX(-18deg)';
      if (slashCyan) slashCyan.style.transform = 'translateX(' + (-135 + pCyan * 270).toFixed(1) + '%) skewX(-18deg)';
    }

    function hideAll() {
      [sceneIntro, sceneHeadline, sceneOutro].concat(contentScenes).forEach(function(el) {
        if (!el) return;
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
      });
    }

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (progressFill) progressFill.style.width = ((clamped / DURATION) * 100) + '%';
      if (tickerTrack) {
        const px = (clamped * 115) % 900;
        tickerTrack.style.transform = 'translateX(-' + px.toFixed(1) + 'px)';
      }

      hideAll();
      updateDiagonalSlash(clamped);

      if (clamped < introEnd) {
        sceneIntro.style.visibility = 'visible';
        const p = easeOutExpo(clamp01(clamped / 0.45));
        sceneIntro.style.opacity = p.toFixed(3);
        sceneIntro.style.transform = 'translateX(' + ((1 - p) * -70).toFixed(1) + 'px) skewX(' + ((1 - p) * 8).toFixed(2) + 'deg)';
      } else if (clamped < contentStart) {
        sceneHeadline.style.visibility = 'visible';
        const rel = clamped - introEnd;
        const p = easeOutExpo(clamp01(rel / 0.42));
        sceneHeadline.style.opacity = p.toFixed(3);
        sceneHeadline.style.transform = 'translateX(' + ((1 - p) * 90).toFixed(1) + 'px) skewX(' + ((1 - p) * -7).toFixed(2) + 'deg)';
      } else if (clamped < outroStart) {
        const contentRel = clamped - contentStart;
        const pageIdx = Math.min(numPages - 1, Math.floor(contentRel / timePerPage));
        const activeScene = contentScenes[pageIdx];
        if (activeScene) {
          const pageRel = contentRel - pageIdx * timePerPage;
          activeScene.style.visibility = 'visible';
          activeScene.style.opacity = '1';

          const cards = activeScene.querySelectorAll('.prism-card');
          cards.forEach(function(card, idx) {
            const cRel = pageRel - (0.14 + idx * 1.15);
            const p = easeOutExpo(clamp01(cRel / 0.48));
            const dir = card.getAttribute('data-side') === 'left' ? -1 : 1;
            const tx = (1 - p) * 120 * dir;
            const sk = (1 - p) * -9 * dir;
            card.style.opacity = p.toFixed(3);
            card.style.transform = 'translateX(' + tx.toFixed(1) + 'px) skewX(' + sk.toFixed(2) + 'deg)';
          });
        }
      } else {
        sceneOutro.style.visibility = 'visible';
        const rel = clamped - outroStart;
        const p = easeOutExpo(clamp01(rel / 0.48));
        sceneOutro.style.opacity = p.toFixed(3);
        sceneOutro.style.transform = 'scale(' + (0.9 + p * 0.1).toFixed(3) + ')';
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
