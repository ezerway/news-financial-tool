import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const neoBrutalistTemplate: VideoTemplateDefinition = {
  id: 'neo_brutalist',
  name: 'Neo-Brutalist Pop Zine',
  nameEn: 'Neo-Brutalist Pop Zine',
  tagline: 'Phong cách Pop-Art viền đen đậm, sticker vàng chanh & chuyển cảnh Card Slam cuốn mắt',
  badge: '🎨 Pop-Art',
  category: 'Creative & Viral',
  previewColor: 'linear-gradient(135deg, #FFF8E7 0%, #FFE600 55%, #FF4D6D 100%)',
  accentColor: '#FF4D6D',
  fontFamily: 'Space Grotesk / System Sans',
  features: [
    'Nền giấy kem chấm bi + viền mực đen 4px & đổ bóng cứng chuẩn Neo-Brutalism',
    'Chuyển cảnh Card Fling & Stamp Slam (thẻ cũ văng ngang, thẻ mới dập xuống bật nảy)',
    'Sticker xoay góc năng động & thanh tiến trình khối màu tương phản cao',
  ],
  render: buildNeoBrutalistHtml,
};

function buildNeoBrutalistHtml(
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

  const stickerColors = ['#FFE600', '#00E5A3', '#60A5FA', '#FF4D6D'];

  const contentScenesHtml = pages
    .map((pageFragments, pageIdx) => {
      const accentBg = stickerColors[pageIdx % stickerColors.length];
      const blocksHtml = pageFragments
        .map((frag, fragIdx) => {
          const globalNum = String(pageIdx * 2 + fragIdx + 1).padStart(2, '0');
          const tagBg = stickerColors[(pageIdx + fragIdx + 1) % stickerColors.length];
          return `
            <div class="brutal-card" data-idx="${fragIdx}">
              <div class="brutal-card-pin" style="background:${tagBg}">#${globalNum}</div>
              <div class="brutal-card-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="scene-shell">
            <div class="content-top-row">
              <span class="sticker-pill" style="background:${accentBg}">${t.contentBadge}</span>
              <span class="page-stamp">${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="cards-list">
              ${blocksHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join('\n');

  const headlineTitle = script.slide1.headline || '';
  const headlineSize = headlineTitle.length > 78 ? '38px' : headlineTitle.length > 52 ? '44px' : '50px';

  return `<!DOCTYPE html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=${width}, height=${height}, initial-scale=1.0">
  <title>${headlineTitle || 'Neo-Brutalist Pop Zine'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #FFF8E7;
      color: #111111;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Halftone dot-grid paper background */
    .dot-bg {
      position: absolute;
      inset: 0;
      background-image: radial-gradient(rgba(17, 17, 17, 0.16) 1.5px, transparent 1.5px);
      background-size: 24px 24px;
      pointer-events: none;
    }

    /* Decorative geometric shapes moving deterministically */
    .deco-star {
      position: absolute;
      width: 110px;
      height: 110px;
      border-radius: 50%;
      background: #FFE600;
      border: 4px solid #111111;
      box-shadow: 6px 6px 0 #111111;
      top: 118px;
      right: -36px;
      pointer-events: none;
    }

    .deco-pill {
      position: absolute;
      width: 140px;
      height: 44px;
      border-radius: 999px;
      background: #2563EB;
      border: 4px solid #111111;
      box-shadow: 5px 5px 0 #111111;
      bottom: 118px;
      left: -42px;
      pointer-events: none;
    }

    /* Top Bar */
    .top-bar {
      position: absolute;
      top: 38px;
      left: 36px;
      right: 36px;
      z-index: 40;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 18px;
      background: #FFFFFF;
      border: 4px solid #111111;
      box-shadow: 6px 6px 0 #111111;
    }

    .brand-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand-dot {
      width: 14px;
      height: 14px;
      background: #FF4D6D;
      border: 3px solid #111111;
    }

    .brand-name {
      font-size: 18px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #111111;
    }

    .live-badge {
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      background: #FFE600;
      color: #111111;
      padding: 4px 10px;
      border: 3px solid #111111;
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
      padding: 136px 36px 120px 36px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* INTRO */
    .intro-poster {
      background: #FFFFFF;
      border: 4px solid #111111;
      box-shadow: 12px 12px 0 #111111;
      padding: 44px 36px;
      display: flex;
      flex-direction: column;
      gap: 24px;
      position: relative;
    }

    .intro-sticker {
      align-self: flex-start;
      background: #FF4D6D;
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 8px 16px;
      border: 3px solid #111111;
      box-shadow: 4px 4px 0 #111111;
      transform: rotate(-2deg);
    }

    .intro-title {
      font-size: 56px;
      font-weight: 950;
      line-height: 1.06;
      letter-spacing: -0.03em;
      color: #111111;
    }

    .intro-highlight {
      height: 10px;
      width: 110px;
      background: #FFE600;
      border: 3px solid #111111;
    }

    .intro-tagline {
      font-size: 25px;
      font-weight: 600;
      line-height: 1.45;
      color: #27272A;
    }

    /* HEADLINE */
    .headline-poster {
      background: #FFE600;
      border: 4px solid #111111;
      box-shadow: 12px 12px 0 #111111;
      padding: 40px 34px;
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .headline-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .cat-tag {
      background: #111111;
      color: #FFE600;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      padding: 7px 14px;
    }

    .time-tag {
      background: #FFFFFF;
      color: #111111;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      padding: 6px 12px;
      border: 3px solid #111111;
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 900;
      line-height: 1.15;
      letter-spacing: -0.025em;
      color: #111111;
    }

    .headline-footer {
      background: #FFFFFF;
      border: 3px solid #111111;
      padding: 14px 18px;
      font-size: 19px;
      font-weight: 700;
      color: #111111;
      line-height: 1.35;
    }

    /* CONTENT */
    .scene-shell {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .content-top-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .sticker-pill {
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      padding: 7px 16px;
      border: 3px solid #111111;
      box-shadow: 4px 4px 0 #111111;
      color: #111111;
    }

    .page-stamp {
      font-size: 20px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      background: #111111;
      color: #FFFFFF;
      padding: 6px 14px;
    }

    .content-title {
      font-size: 28px;
      font-weight: 900;
      line-height: 1.2;
      color: #111111;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .cards-list {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .brutal-card {
      background: #FFFFFF;
      border: 4px solid #111111;
      box-shadow: 10px 10px 0 #111111;
      padding: 32px 28px 28px 28px;
      position: relative;
      will-change: transform, opacity;
    }

    .brutal-card-pin {
      position: absolute;
      top: -18px;
      left: 22px;
      font-size: 16px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      padding: 4px 12px;
      border: 3px solid #111111;
      box-shadow: 3px 3px 0 #111111;
      color: #111111;
    }

    .brutal-card-text {
      font-size: 32px;
      font-weight: 800;
      line-height: 1.38;
      color: #111111;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      background: #FFE600;
      padding: 0 5px;
      border-bottom: 3px solid #111111;
    }

    /* OUTRO */
    .outro-poster {
      background: #2563EB;
      border: 4px solid #111111;
      box-shadow: 12px 12px 0 #111111;
      padding: 44px 34px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 22px;
      color: #FFFFFF;
    }

    .outro-sub {
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      background: #111111;
      color: #FFE600;
      padding: 7px 16px;
    }

    .outro-headline {
      font-size: 40px;
      font-weight: 900;
      line-height: 1.15;
      color: #FFFFFF;
    }

    .outro-cta {
      background: #FFE600;
      color: #111111;
      font-size: 23px;
      font-weight: 900;
      padding: 18px 28px;
      border: 4px solid #111111;
      box-shadow: 6px 6px 0 #111111;
      width: 100%;
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 4px;
    }

    .icon-chip {
      width: 52px;
      height: 52px;
      background: #FFFFFF;
      border: 3px solid #111111;
      box-shadow: 4px 4px 0 #111111;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 26px; height: 26px; }

    /* Bottom Progress Bar */
    .bottom-bar {
      position: absolute;
      bottom: 38px;
      left: 36px;
      right: 36px;
      z-index: 40;
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .progress-box {
      flex: 1;
      height: 18px;
      background: #FFFFFF;
      border: 3px solid #111111;
      box-shadow: 4px 4px 0 #111111;
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      width: 0%;
      background: #FF4D6D;
      border-right: 3px solid #111111;
    }

    .time-pill {
      font-size: 14px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      background: #111111;
      color: #FFFFFF;
      padding: 5px 10px;
    }
  </style>
</head>
<body>
  <div class="dot-bg"></div>
  <div class="deco-star" id="deco-star"></div>
  <div class="deco-pill" id="deco-pill"></div>

  <div class="top-bar">
    <div class="brand-left">
      <div class="brand-dot"></div>
      <span class="brand-name">FINANCIAL NEWS</span>
    </div>
    <span class="live-badge">${t.headlineTimestamp}</span>
  </div>

  <div class="stage">
    <!-- INTRO -->
    <div class="scene" id="scene-intro">
      <div class="intro-poster">
        <div class="intro-sticker">${script.intro.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        <div class="intro-highlight"></div>
        <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
      </div>
    </div>

    <!-- HEADLINE -->
    <div class="scene" id="scene-headline">
      <div class="headline-poster">
        <div class="headline-meta">
          <span class="cat-tag">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="time-tag">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <div class="headline-footer">→ ${t.headlineFooterText}</div>
      </div>
    </div>

    <!-- CONTENT -->
    ${contentScenesHtml}

    <!-- OUTRO -->
    <div class="scene" id="scene-outro">
      <div class="outro-poster">
        <div class="outro-sub">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} ➔</div>
        <div class="outro-icons">
          <div class="icon-chip"><svg viewBox="0 0 24 24" fill="#1877F2" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-chip"><svg viewBox="0 0 24 24" fill="#111111" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-chip"><svg viewBox="0 0 24 24" fill="#FF0000" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-chip"><svg viewBox="0 0 24 24" fill="#0068FF" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="bottom-bar">
    <div class="progress-box"><div class="progress-fill" id="progress-fill"></div></div>
    <div class="time-pill" id="time-pill">00.0s</div>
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
    const progressFill = document.getElementById('progress-fill');
    const timePill = document.getElementById('time-pill');
    const decoStar = document.getElementById('deco-star');
    const decoPill = document.getElementById('deco-pill');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutBack(x) {
      const c1 = 1.7;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    function easeInCubic(x) { return x * x * x; }

    const OVERLAP = 0.38;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (progressFill) progressFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (timePill) timePill.textContent = clamped.toFixed(1).padStart(4, '0') + 's';
      if (decoStar) decoStar.style.transform = 'translateY(' + (Math.sin(clamped * 1.1) * 14).toFixed(1) + 'px) rotate(' + (clamped * 18).toFixed(1) + 'deg)';
      if (decoPill) decoPill.style.transform = 'translateX(' + (Math.cos(clamped * 0.9) * 16).toFixed(1) + 'px) rotate(-6deg)';

      for (let i = 0; i < allScenes.length; i++) {
        const el = allScenes[i];
        if (!el) continue;
        const r = ranges[i];
        const isFirst = i === 0;
        const isLast = i === allScenes.length - 1;
        const enterStart = isFirst ? r[0] : r[0] - OVERLAP * 0.35;
        const exitEnd = isLast ? r[1] : r[1] + OVERLAP * 0.65;

        if (clamped < enterStart || clamped > exitEnd) {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
          continue;
        }

        el.style.visibility = 'visible';
        // Signature Neo-Brutalist Transition:
        // Exit: Old card flings cleanly off-screen sideways with comic tilt (fully opaque until off-screen)
        // Enter: New card stamps in sharply on top once outgoing has mostly cleared
        const dir = i % 2 === 0 ? -1 : 1;
        const enterDelay = isFirst ? 0 : OVERLAP * 0.35;
        const inRaw = clamp01((clamped - (enterStart + enterDelay)) / 0.34);
        const inP = easeOutBack(inRaw);
        const outP = isLast ? 0 : easeInCubic(clamp01((clamped - (r[1] - OVERLAP * 0.45)) / (OVERLAP * 0.65)));

        const enterY = (1 - inP) * -60;
        const enterRot = (1 - inP) * (dir * 6);
        const enterScale = 1 + (1 - inRaw) * 0.14;

        const exitX = outP * (dir * 820);
        const exitRot = outP * (dir * 16);
        const opacity = inRaw <= 0.01 ? 0 : (1 - outP * 0.5);

        el.style.zIndex = String(10 + i);
        el.style.opacity = opacity.toFixed(3);
        el.style.transform =
          'translate3d(' + exitX.toFixed(1) + 'px,' + enterY.toFixed(1) + 'px,0) ' +
          'rotate(' + (enterRot + exitRot).toFixed(2) + 'deg) ' +
          'scale(' + enterScale.toFixed(3) + ')';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.brutal-card');
          cards.forEach(function(card, idx) {
            const cRaw = clamp01((pageRel - (0.15 + idx * 0.95)) / 0.42);
            const cP = easeOutBack(cRaw);
            card.style.opacity = clamp01(cRaw * 2).toFixed(3);
            card.style.transform = 'translateY(' + ((1 - cP) * 42).toFixed(1) + 'px) rotate(' + ((1 - cP) * (idx % 2 === 0 ? -2.5 : 2.5)).toFixed(2) + 'deg)';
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
