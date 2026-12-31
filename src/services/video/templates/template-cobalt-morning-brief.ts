import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';
import { VI_GOOGLE_FONTS_SANS, VI_SANS_STACK, VI_MONO_STACK } from './fonts';

export const cobaltMorningBriefTemplate: VideoTemplateDefinition = {
  id: 'cobalt_morning_brief',
  name: 'Cobalt Morning Brief',
  nameEn: 'Cobalt Morning Brief',
  tagline: 'Bản tin sáng xanh Cobalt × trắng tinh × vàng nắng kiểu Morning Brew / The Economist, đọc siêu rõ trên điện thoại',
  badge: '☀️ Morning Brief',
  category: 'News & Business',
  previewColor: 'linear-gradient(135deg, #0B4CE3 0%, #1E63FF 60%, #FFD60A 100%)',
  accentColor: '#FFD60A',
  fontFamily: 'Be Vietnam Pro / JetBrains Mono',
  features: [
    'Tông xanh Cobalt điện tử × Trắng tinh × Vàng nắng nổi bật giữa feed TikTok/Reels',
    'Bố cục bản tin sáng tinh gọn, đánh số ý lớn & highlight vàng dễ lướt nhanh',
    'Chuyển cảnh Horizontal Newsprint Slide mượt mà & thanh tiến trình đỉnh khung',
  ],
  render: buildCobaltMorningBriefHtml,
};

function buildCobaltMorningBriefHtml(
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

  const contentScenesHtml = pages
    .map((pageFragments, pageIdx) => {
      const blocksHtml = pageFragments
        .map((frag, fragIdx) => {
          const num = String(pageIdx * 2 + fragIdx + 1).padStart(2, '0');
          return `
            <div class="brief-card" data-idx="${fragIdx}">
              <div class="brief-num">${num}</div>
              <div class="brief-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-wrap">
            <div class="meta-row">
              <span class="yellow-pill">${t.contentBadge}</span>
              <span class="page-chip">${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="brief-list">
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
  <title>${headlineTitle || 'Cobalt Morning Brief'}</title>
  ${VI_GOOGLE_FONTS_SANS}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #0B4CE3;
      color: #FFFFFF;
      font-family: ${VI_SANS_STACK};
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    .bg-grid {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.06) 1px, transparent 1px);
      background-size: 48px 48px;
      pointer-events: none;
      z-index: 1;
    }

    .top-progress {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 8px;
      background: rgba(255, 255, 255, 0.2);
      z-index: 30;
    }

    .top-progress-fill {
      height: 100%;
      width: 0%;
      background: #FFD60A;
    }

    .top-header {
      position: absolute;
      top: 44px;
      left: 48px;
      right: 48px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 20;
    }

    .brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: #FFFFFF;
      color: #0B4CE3;
      padding: 10px 18px;
      border-radius: 999px;
      font-weight: 800;
      font-size: 15px;
      letter-spacing: 0.02em;
    }

    .sun-dot {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: #FFD60A;
    }

    .date-tag {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      color: #FFD60A;
      letter-spacing: 0.06em;
    }

    .scene {
      position: absolute;
      inset: 0;
      padding: 128px 48px 128px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      z-index: 10;
      will-change: transform, opacity;
    }

    .yellow-pill {
      display: inline-flex;
      align-items: center;
      background: #FFD60A;
      color: #0B132B;
      padding: 8px 16px;
      border-radius: 999px;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      align-self: flex-start;
    }

    .intro-title {
      font-size: 56px;
      font-weight: 900;
      line-height: 1.18;
      letter-spacing: -0.015em;
      color: #FFFFFF;
      margin-top: 24px;
    }

    .intro-highlight {
      width: 110px;
      height: 8px;
      border-radius: 99px;
      background: #FFD60A;
      margin: 26px 0 20px;
    }

    .intro-sub {
      font-size: 23px;
      font-weight: 500;
      line-height: 1.46;
      color: rgba(255, 255, 255, 0.9);
      max-width: 94%;
    }

    .white-sheet {
      background: #F8FAFF;
      color: #0B132B;
      border-radius: 30px;
      padding: 40px 34px;
      box-shadow: 0 28px 60px rgba(7, 25, 82, 0.34);
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 800;
      line-height: 1.22;
      letter-spacing: -0.01em;
      color: #0B132B;
      margin-top: 20px;
    }

    .headline-foot {
      margin-top: 26px;
      padding-top: 18px;
      border-top: 2px solid #E2E8F0;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 17px;
      font-weight: 600;
      color: #0B4CE3;
    }

    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .page-chip {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      color: #FFFFFF;
      padding: 6px 14px;
      border-radius: 999px;
      border: 1.5px solid rgba(255, 255, 255, 0.45);
    }

    .content-title {
      font-size: 32px;
      font-weight: 800;
      line-height: 1.24;
      color: #FFFFFF;
    }

    .brief-list {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .brief-card {
      background: #F8FAFF;
      color: #0B132B;
      border-radius: 24px;
      padding: 26px 26px;
      display: flex;
      align-items: flex-start;
      gap: 20px;
      box-shadow: 0 18px 38px rgba(7, 25, 82, 0.24);
      opacity: 0;
    }

    .brief-num {
      min-width: 52px;
      height: 52px;
      border-radius: 16px;
      background: #0B4CE3;
      color: #FFD60A;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: ${VI_MONO_STACK};
      font-size: 20px;
      font-weight: 800;
      flex-shrink: 0;
    }

    .brief-text {
      font-size: 24px;
      font-weight: 600;
      line-height: 1.44;
      color: #0B132B;
    }

    .outro-card {
      background: #FFD60A;
      color: #0B132B;
      border-radius: 32px;
      padding: 48px 34px;
      text-align: center;
      box-shadow: 0 28px 60px rgba(7, 25, 82, 0.35);
    }

    .outro-kicker {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 800;
      color: #0B4CE3;
      letter-spacing: 0.1em;
      text-transform: uppercase;
    }

    .outro-headline {
      font-size: 42px;
      font-weight: 900;
      line-height: 1.2;
      color: #0B132B;
      margin-top: 16px;
    }

    .outro-sub {
      font-size: 21px;
      font-weight: 600;
      line-height: 1.44;
      color: #1E293B;
      margin-top: 14px;
    }

    .outro-btn {
      display: inline-block;
      margin-top: 28px;
      padding: 16px 40px;
      border-radius: 999px;
      background: #0B4CE3;
      color: #FFFFFF;
      font-family: ${VI_MONO_STACK};
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    .bottom-strip {
      position: absolute;
      bottom: 44px;
      left: 48px;
      right: 48px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 700;
      color: rgba(255, 255, 255, 0.85);
      z-index: 20;
    }
  </style>
</head>
<body>
  <div class="bg-grid"></div>
  <div class="top-progress"><div class="top-progress-fill" id="top-progress-fill"></div></div>

  <div class="top-header">
    <div class="brand-pill"><span class="sun-dot"></span><span>${script.intro.categoryLabel || t.introCategoryFallback}</span></div>
    <span class="date-tag">${t.headlineTimestamp}</span>
  </div>

  <div class="scene" id="scene-intro">
    <span class="yellow-pill">${t.introSpecialTag}</span>
    <h1 class="intro-title">${script.intro.mainTitle || ''}</h1>
    <div class="intro-highlight"></div>
    <p class="intro-sub">${script.intro.tagline || t.introTaglineFallback}</p>
  </div>

  <div class="scene" id="scene-headline">
    <div class="white-sheet">
      <span class="yellow-pill">${t.headlineLatestBadge}</span>
      <h2 class="headline-text">${headlineTitle}</h2>
      <div class="headline-foot">
        <span>${t.headlineFooterText}</span>
        <span>${t.headlineTimeFallback}</span>
      </div>
    </div>
  </div>

  ${contentScenesHtml}

  <div class="scene" id="scene-outro">
    <div class="outro-card">
      <div class="outro-kicker">${t.outroThanks}</div>
      <h2 class="outro-headline">${t.outroHeadline}</h2>
      <p class="outro-sub">${script.outro.ctaText || t.outroCtaFallback}</p>
      <div class="outro-btn">${t.outroBtn}</div>
    </div>
  </div>

  <div class="bottom-strip">
    <span>${t.tickerRightText}</span>
    <span id="time-readout">00:00</span>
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
    const topFill = document.getElementById('top-progress-fill');
    const timeReadout = document.getElementById('time-readout');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutQuart(x) { return 1 - Math.pow(1 - x, 4); }
    function easeInCubic(x) { return x * x * x; }

    const OVERLAP = 0.4;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (topFill) topFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (timeReadout) {
        const s = Math.floor(clamped);
        timeReadout.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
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
        const inP = easeOutQuart(clamp01((clamped - enterStart) / 0.48));
        const outP = isLast ? 0 : easeInCubic(clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.75)));

        const enterX = isFirst ? 0 : (1 - inP) * 100;
        const exitX = -outP * 100;

        el.style.opacity = clamp01(inP * (1 - outP)).toFixed(3);
        el.style.transform = 'translate3d(' + (enterX + exitX).toFixed(1) + 'px,0,0)';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.brief-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutQuart(clamp01((pageRel - (0.12 + idx * 0.85)) / 0.46));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translate3d(' + ((1 - cP) * 32).toFixed(1) + 'px,0,0)';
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
