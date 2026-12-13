import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const warmClayPodcastTemplate: VideoTemplateDefinition = {
  id: 'warm_clay_podcast',
  name: 'Warm Editorial Podcast',
  nameEn: 'Warm Editorial Podcast',
  tagline: 'Phong cách giấy kem ấm & sóng âm Podcast tinh tế, chuẩn bản tin chuyên sâu & newsletter cao cấp',
  badge: '🎙️ Warm Editorial',
  category: 'Editorial & Premium',
  previewColor: 'linear-gradient(135deg, #F6F1E7 0%, #EFE5D5 60%, #D95D39 100%)',
  accentColor: '#D95D39',
  fontFamily: 'Georgia Serif / Inter Sans',
  features: [
    'Tông màu Warm Minimalist 2026: Giấy kem (#F6F1E7) × Đất nung Terracotta × Chữ Espresso trầm ấm',
    'Thanh sóng âm Podcast 16 cột chuyển động mượt mà đồng bộ theo thời gian thực',
    'Chuyển cảnh Editorial Page-Glide lướt trang tạp chí kèm hiệu ứng chiều sâu tinh tế',
  ],
  render: buildWarmClayPodcastHtml,
};

function buildWarmClayPodcastHtml(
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

  const waveBarsHtml = Array.from({ length: 16 })
    .map((_, idx) => `<div class="wave-bar" id="wave-bar-${idx}"></div>`)
    .join('');

  const contentScenesHtml = pages
    .map((pageFragments, pageIdx) => {
      const blocksHtml = pageFragments
        .map((frag, fragIdx) => {
          const num = String(pageIdx * 2 + fragIdx + 1).padStart(2, '0');
          return `
            <div class="paper-card" data-idx="${fragIdx}">
              <div class="paper-num-col">
                <span class="paper-num">${num}</span>
                <span class="paper-rule"></span>
              </div>
              <div class="paper-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="editorial-stack">
            <div class="editorial-meta">
              <span class="terracotta-tag">${t.contentBadge}</span>
              <span class="chapter-num">CH. ${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="paper-list">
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
  <title>${headlineTitle || 'Warm Editorial Podcast'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #F6F1E7;
      color: #1C1917;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Subtle warm editorial frame lines */
    .warm-wash {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 88% 12%, rgba(217, 93, 57, 0.12), transparent 46%),
        radial-gradient(circle at 12% 86%, rgba(61, 107, 89, 0.11), transparent 48%);
      pointer-events: none;
      z-index: 1;
    }

    .editorial-border {
      position: absolute;
      inset: 22px;
      border: 1px solid rgba(28, 25, 23, 0.12);
      border-radius: 26px;
      pointer-events: none;
      z-index: 3;
    }

    /* Top Masthead */
    .masthead {
      position: absolute;
      top: 44px;
      left: 44px;
      right: 44px;
      z-index: 35;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 16px;
      border-bottom: 1.5px solid rgba(28, 25, 23, 0.14);
    }

    .brand-col {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand-seal {
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #D95D39;
    }

    .brand-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 20px;
      font-weight: 700;
      letter-spacing: 0.04em;
      color: #1C1917;
    }

    .issue-tag {
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #3D6B59;
      background: rgba(61, 107, 89, 0.12);
      padding: 6px 12px;
      border-radius: 999px;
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
      padding: 128px 44px 144px 44px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* INTRO */
    .intro-sheet {
      background: #FFFDF9;
      border-radius: 28px;
      padding: 46px 38px;
      border: 1px solid rgba(28, 25, 23, 0.1);
      box-shadow: 0 24px 55px rgba(28, 25, 23, 0.08);
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .intro-kicker {
      align-self: flex-start;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #FFFDF9;
      background: #D95D39;
      padding: 7px 16px;
      border-radius: 999px;
    }

    .intro-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 52px;
      font-weight: 700;
      line-height: 1.1;
      letter-spacing: -0.02em;
      color: #1C1917;
    }

    .intro-sep {
      width: 72px;
      height: 3px;
      background: #D95D39;
      border-radius: 999px;
    }

    .intro-tagline {
      font-size: 24px;
      font-weight: 500;
      line-height: 1.5;
      color: #44403C;
    }

    /* HEADLINE */
    .headline-sheet {
      background: #1C1917;
      color: #F6F1E7;
      border-radius: 28px;
      padding: 44px 36px;
      box-shadow: 0 28px 65px rgba(28, 25, 23, 0.24);
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .headline-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .h-cat {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #F6F1E7;
      background: #D95D39;
      padding: 6px 14px;
      border-radius: 999px;
    }

    .h-time {
      font-size: 13px;
      font-weight: 600;
      color: #A8A29E;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .headline-text {
      font-family: Georgia, "Times New Roman", serif;
      font-size: ${headlineSize};
      font-weight: 700;
      line-height: 1.18;
      color: #FFFDF9;
    }

    .headline-note {
      padding-top: 16px;
      border-top: 1px solid rgba(246, 241, 231, 0.16);
      font-size: 18px;
      font-weight: 500;
      color: #D6D3D1;
      line-height: 1.45;
    }

    /* CONTENT */
    .editorial-stack {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .editorial-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .terracotta-tag {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #D95D39;
      background: rgba(217, 93, 57, 0.12);
      padding: 7px 14px;
      border-radius: 999px;
    }

    .chapter-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 15px;
      font-weight: 800;
      color: #78716C;
    }

    .content-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 29px;
      font-weight: 700;
      color: #1C1917;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .paper-list {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .paper-card {
      background: #FFFDF9;
      border-radius: 22px;
      padding: 28px 26px;
      border: 1px solid rgba(28, 25, 23, 0.09);
      box-shadow: 0 14px 36px rgba(28, 25, 23, 0.06);
      display: flex;
      gap: 18px;
      align-items: flex-start;
      will-change: transform, opacity;
    }

    .paper-num-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding-top: 4px;
    }

    .paper-num {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 24px;
      font-weight: 700;
      color: #D95D39;
      line-height: 1;
    }

    .paper-rule {
      width: 2px;
      height: 36px;
      background: rgba(217, 93, 57, 0.25);
      border-radius: 999px;
    }

    .paper-text {
      font-size: 30px;
      font-weight: 650;
      line-height: 1.44;
      color: #1C1917;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      color: #D95D39;
      font-weight: 900;
      border-bottom: 2.5px solid rgba(217, 93, 57, 0.35);
    }

    /* OUTRO */
    .outro-sheet {
      background: #3D6B59;
      color: #FFFDF9;
      border-radius: 30px;
      padding: 46px 34px;
      box-shadow: 0 28px 65px rgba(61, 107, 89, 0.28);
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 22px;
    }

    .outro-sub {
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #D1FAE5;
    }

    .outro-headline {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 40px;
      font-weight: 700;
      line-height: 1.15;
      color: #FFFDF9;
    }

    .outro-cta {
      width: 100%;
      background: #F6F1E7;
      color: #1C1917;
      font-size: 22px;
      font-weight: 850;
      padding: 18px 28px;
      border-radius: 999px;
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 4px;
    }

    .icon-circle {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: rgba(255, 253, 249, 0.16);
      border: 1px solid rgba(255, 253, 249, 0.28);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 23px; height: 23px; }

    /* Bottom Podcast Audio Player Dock */
    .podcast-dock {
      position: absolute;
      bottom: 42px;
      left: 44px;
      right: 44px;
      z-index: 35;
      background: #FFFDF9;
      border: 1px solid rgba(28, 25, 23, 0.12);
      border-radius: 20px;
      padding: 14px 18px;
      box-shadow: 0 12px 28px rgba(28, 25, 23, 0.08);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .dock-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .wave-group {
      display: flex;
      align-items: center;
      gap: 4px;
      height: 24px;
    }

    .wave-bar {
      width: 4px;
      height: 8px;
      border-radius: 999px;
      background: #D95D39;
    }

    .dock-caption {
      flex: 1;
      font-size: 13px;
      font-weight: 700;
      color: #57534E;
      text-align: right;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .dock-progress-bg {
      width: 100%;
      height: 4px;
      border-radius: 999px;
      background: rgba(28, 25, 23, 0.1);
      overflow: hidden;
    }

    .dock-progress-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: #D95D39;
    }
  </style>
</head>
<body>
  <div class="warm-wash"></div>
  <div class="editorial-border"></div>

  <div class="masthead">
    <div class="brand-col">
      <div class="brand-seal"></div>
      <span class="brand-title">Financial Briefing</span>
    </div>
    <span class="issue-tag">${t.headlineTimestamp}</span>
  </div>

  <div class="stage">
    <div class="scene" id="scene-intro">
      <div class="intro-sheet">
        <div class="intro-kicker">${script.intro.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        <div class="intro-sep"></div>
        <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
      </div>
    </div>

    <div class="scene" id="scene-headline">
      <div class="headline-sheet">
        <div class="headline-meta">
          <span class="h-cat">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="h-time">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <div class="headline-note">${t.headlineFooterText}</div>
      </div>
    </div>

    ${contentScenesHtml}

    <div class="scene" id="scene-outro">
      <div class="outro-sheet">
        <div class="outro-sub">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} ➔</div>
        <div class="outro-icons">
          <div class="icon-circle"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-circle"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-circle"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-circle"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="podcast-dock">
    <div class="dock-top">
      <div class="wave-group">${waveBarsHtml}</div>
      <span class="dock-caption">${t.tickerRightText}</span>
    </div>
    <div class="dock-progress-bg"><div class="dock-progress-fill" id="dock-progress-fill"></div></div>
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
    const dockFill = document.getElementById('dock-progress-fill');

    const waveBars = [];
    for (let w = 0; w < 16; w++) {
      waveBars.push(document.getElementById('wave-bar-' + w));
    }

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutQuart(x) { return 1 - Math.pow(1 - x, 4); }
    function easeInQuad(x) { return x * x; }

    const OVERLAP = 0.42;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (dockFill) dockFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';

      // Deterministic podcast audio waveform
      for (let w = 0; w < waveBars.length; w++) {
        const bar = waveBars[w];
        if (!bar) continue;
        const envelope = 0.4 + 0.6 * Math.sin((w / 15) * Math.PI);
        const wave = 0.5 + 0.5 * Math.sin(clamped * 7.2 + w * 0.85) * Math.cos(clamped * 3.1 - w * 0.4);
        const h = 5 + envelope * wave * 19;
        bar.style.height = h.toFixed(1) + 'px';
      }

      for (let i = 0; i < allScenes.length; i++) {
        const el = allScenes[i];
        if (!el) continue;
        const r = ranges[i];
        const isFirst = i === 0;
        const isLast = i === allScenes.length - 1;
        const enterStart = isFirst ? r[0] : r[0] - OVERLAP * 0.4;
        const exitEnd = isLast ? r[1] : r[1] + OVERLAP * 0.4;

        if (clamped < enterStart || clamped > exitEnd) {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
          continue;
        }

        el.style.visibility = 'visible';
        // Smooth horizontal Editorial Page-Glide
        const inRaw = clamp01((clamped - enterStart) / 0.52);
        const inP = easeOutQuart(inRaw);
        const outRaw = isLast ? 0 : clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.75));
        const outP = easeInQuad(outRaw);

        const enterX = isFirst ? 0 : (1 - inP) * 90;
        const exitX = -outP * 85;
        const scale = (0.97 + inP * 0.03) * (1 - outP * 0.03);
        const opacity = clamp01(inP * (1 - outP));

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = 'translate3d(' + (enterX + exitX).toFixed(1) + 'px,0,0) scale(' + scale.toFixed(3) + ')';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.paper-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutQuart(clamp01((pageRel - (0.14 + idx * 0.92)) / 0.5));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translate3d(0,' + ((1 - cP) * 28).toFixed(1) + 'px,0)';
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
