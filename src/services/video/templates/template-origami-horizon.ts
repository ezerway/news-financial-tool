import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const origamiHorizonTemplate: VideoTemplateDefinition = {
  id: 'origami_horizon',
  name: 'Liquid Split-Horizon',
  nameEn: 'Liquid Split-Horizon',
  tagline: 'Bố cục chia đôi tương phản Sáng/Tối sang trọng & chuyển cảnh Split-Horizon Iris',
  badge: '🌗 Split-Horizon',
  category: 'Architectural & Luxury',
  previewColor: 'linear-gradient(180deg, #0F172A 0%, #0F172A 49%, #10B981 50%, #F0FDF4 51%, #F8FAFC 100%)',
  accentColor: '#10B981',
  fontFamily: 'Inter / Modern Architectural Sans',
  features: [
    'Màn hình chia đôi tương phản Dark Indigo × Alabaster Mint với tia xanh ngọc dịch chuyển theo cảnh',
    'Chuyển cảnh Split-Horizon Iris: 2 nửa trên/dưới khép mở đồng bộ dọc đường chân trời',
    'Thẻ nổi vắt ngang đường ranh giới Sáng–Tối tạo chiều sâu kiến trúc cực lạ mắt',
  ],
  render: buildOrigamiHorizonHtml,
};

function buildOrigamiHorizonHtml(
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
            <div class="horizon-card" data-idx="${fragIdx}">
              <div class="horizon-num">${num}</div>
              <div class="horizon-card-body">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-top-dark">
            <div class="content-meta-row">
              <span class="emerald-pill">${t.contentBadge}</span>
              <span class="fraction-light">${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
          </div>
          <div class="content-cards-bridge">
            ${blocksHtml}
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
  <title>${headlineTitle || 'Liquid Split-Horizon'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #F4F7F6;
      color: #0F172A;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Dynamic Split-Horizon Backdrop */
    .horizon-top {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 52%;
      background: linear-gradient(160deg, #0B1120 0%, #111C33 100%);
      z-index: 1;
      will-change: height;
    }

    .horizon-seam {
      position: absolute;
      left: 0;
      right: 0;
      top: 52%;
      height: 4px;
      background: linear-gradient(90deg, #10B981 0%, #34D399 50%, #06B6D4 100%);
      box-shadow: 0 0 24px rgba(16, 185, 129, 0.75);
      z-index: 5;
      will-change: top;
    }

    /* Split-Horizon Iris Curtain (Top & Bottom Shutters for Transition) */
    .iris-top, .iris-bottom {
      position: absolute;
      left: 0;
      right: 0;
      height: 50%;
      z-index: 50;
      pointer-events: none;
      will-change: transform;
    }

    .iris-top {
      top: 0;
      background: #0B1120;
      border-bottom: 4px solid #10B981;
      transform: translateY(-102%);
    }

    .iris-bottom {
      bottom: 0;
      background: #ECFDF5;
      border-top: 4px solid #10B981;
      transform: translateY(102%);
    }

    /* Top Brand Bar */
    .top-bar {
      position: absolute;
      top: 42px;
      left: 44px;
      right: 44px;
      z-index: 30;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .brand-mark {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.16em;
      color: #F8FAFC;
    }

    .brand-diamond {
      width: 12px;
      height: 12px;
      background: #10B981;
      transform: rotate(45deg);
    }

    .top-stamp {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #94A3B8;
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
      padding: 120px 44px 110px 44px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* INTRO: Dark Upper Half + Light Lower Half */
    .intro-split {
      height: 100%;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      padding: 40px 0;
    }

    .intro-upper {
      display: flex;
      flex-direction: column;
      gap: 20px;
      padding-top: 30px;
    }

    .intro-tag {
      align-self: flex-start;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #10B981;
      border: 1px solid rgba(16, 185, 129, 0.45);
      background: rgba(16, 185, 129, 0.12);
      padding: 7px 14px;
      border-radius: 999px;
    }

    .intro-title {
      font-size: 56px;
      font-weight: 900;
      line-height: 1.08;
      letter-spacing: -0.03em;
      color: #FFFFFF;
    }

    .intro-lower {
      padding-bottom: 50px;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .intro-tagline {
      font-size: 27px;
      font-weight: 600;
      line-height: 1.45;
      color: #1E293B;
    }

    .intro-kicker {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #059669;
    }

    /* HEADLINE: Floating Bridge Card across the Horizon */
    .headline-bridge-card {
      background: #FFFFFF;
      border-radius: 24px;
      padding: 42px 36px;
      box-shadow: 0 30px 65px rgba(15, 23, 42, 0.22);
      border: 1px solid rgba(15, 23, 42, 0.08);
      display: flex;
      flex-direction: column;
      gap: 22px;
      position: relative;
      overflow: hidden;
    }

    .headline-bridge-card::before {
      content: "";
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 6px;
      background: linear-gradient(90deg, #10B981, #06B6D4);
    }

    .headline-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .meta-badge {
      background: #0F172A;
      color: #34D399;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      padding: 7px 14px;
      border-radius: 999px;
    }

    .meta-time {
      font-size: 14px;
      font-weight: 700;
      color: #64748B;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 900;
      line-height: 1.16;
      letter-spacing: -0.025em;
      color: #0F172A;
    }

    .headline-sub {
      font-size: 19px;
      font-weight: 500;
      color: #475569;
      line-height: 1.45;
      padding-top: 14px;
      border-top: 1px solid #E2E8F0;
    }

    /* CONTENT */
    .scene-content {
      justify-content: flex-start;
      padding-top: 138px;
      gap: 28px;
    }

    .content-top-dark {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .content-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .emerald-pill {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #064E3B;
      background: #34D399;
      padding: 6px 14px;
      border-radius: 999px;
    }

    .fraction-light {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 18px;
      font-weight: 800;
      color: #94A3B8;
    }

    .content-title {
      font-size: 28px;
      font-weight: 800;
      color: #FFFFFF;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .content-cards-bridge {
      display: flex;
      flex-direction: column;
      gap: 20px;
      margin-top: 18px;
    }

    .horizon-card {
      background: #FFFFFF;
      border-radius: 22px;
      padding: 30px 28px;
      box-shadow: 0 22px 45px rgba(15, 23, 42, 0.12);
      border: 1px solid rgba(15, 23, 42, 0.08);
      display: flex;
      gap: 20px;
      align-items: flex-start;
      will-change: transform, opacity;
    }

    .horizon-num {
      flex-shrink: 0;
      width: 48px;
      height: 48px;
      border-radius: 14px;
      background: #ECFDF5;
      border: 1.5px solid #10B981;
      color: #059669;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 20px;
      font-weight: 900;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .horizon-card-body {
      font-size: 31px;
      font-weight: 700;
      line-height: 1.4;
      color: #0F172A;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      color: #059669;
      font-weight: 900;
    }

    /* OUTRO */
    .outro-bridge {
      background: #0F172A;
      border-radius: 28px;
      padding: 46px 34px;
      box-shadow: 0 30px 70px rgba(15, 23, 42, 0.35);
      border: 1px solid rgba(52, 211, 153, 0.3);
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 22px;
      color: #FFFFFF;
    }

    .outro-sub {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #34D399;
    }

    .outro-headline {
      font-size: 40px;
      font-weight: 900;
      line-height: 1.15;
      color: #FFFFFF;
    }

    .outro-cta {
      background: linear-gradient(90deg, #10B981, #06B6D4);
      color: #042F2E;
      font-size: 22px;
      font-weight: 900;
      padding: 18px 28px;
      border-radius: 999px;
      width: 100%;
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 6px;
    }

    .icon-orb {
      width: 48px;
      height: 48px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.14);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 24px; height: 24px; }

    /* Bottom Progress */
    .bottom-progress {
      position: absolute;
      bottom: 40px;
      left: 44px;
      right: 44px;
      z-index: 30;
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .bar-bg {
      flex: 1;
      height: 5px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.14);
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #10B981, #06B6D4);
    }

    .bar-caption {
      font-size: 13px;
      font-weight: 700;
      color: #64748B;
      letter-spacing: 0.04em;
    }
  </style>
</head>
<body>
  <div class="horizon-top" id="horizon-top"></div>
  <div class="horizon-seam" id="horizon-seam"></div>

  <div class="iris-top" id="iris-top"></div>
  <div class="iris-bottom" id="iris-bottom"></div>

  <div class="top-bar">
    <div class="brand-mark">
      <div class="brand-diamond"></div>
      <span>FINANCIAL NEWS</span>
    </div>
    <span class="top-stamp">${t.headlineTimestamp}</span>
  </div>

  <div class="stage">
    <div class="scene" id="scene-intro">
      <div class="intro-split">
        <div class="intro-upper">
          <div class="intro-tag">${script.intro.categoryLabel || t.introCategoryFallback}</div>
          <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        </div>
        <div class="intro-lower">
          <span class="intro-kicker">● ${t.introSpecialTag}</span>
          <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
        </div>
      </div>
    </div>

    <div class="scene" id="scene-headline">
      <div class="headline-bridge-card">
        <div class="headline-meta">
          <span class="meta-badge">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="meta-time">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <p class="headline-sub">${t.headlineFooterText}</p>
      </div>
    </div>

    ${contentScenesHtml}

    <div class="scene" id="scene-outro">
      <div class="outro-bridge">
        <div class="outro-sub">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} ➔</div>
        <div class="outro-icons">
          <div class="icon-orb"><svg viewBox="0 0 24 24" fill="#1877F2" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-orb"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-orb"><svg viewBox="0 0 24 24" fill="#FF0000" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-orb"><svg viewBox="0 0 24 24" fill="#0068FF" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="bottom-progress">
    <div class="bar-bg"><div class="bar-fill" id="bar-fill"></div></div>
    <span class="bar-caption">${t.tickerRightText}</span>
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
    const horizonTop = document.getElementById('horizon-top');
    const horizonSeam = document.getElementById('horizon-seam');
    const irisTop = document.getElementById('iris-top');
    const irisBottom = document.getElementById('iris-bottom');
    const barFill = document.getElementById('bar-fill');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    const cutTimes = [introEnd, contentStart];
    for (let i = 0; i < numPages; i++) {
      const s = contentStart + i * timePerPage;
      const e = contentStart + (i + 1) * timePerPage;
      ranges.push([s, e]);
      if (i > 0) cutTimes.push(s);
    }
    ranges.push([outroStart, DURATION]);
    cutTimes.push(outroStart);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutExpo(x) { return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); }
    function easeInOutQuart(x) { return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2; }

    const IRIS_HALF = 0.24;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (barFill) barFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';

      // Dynamic Split-Horizon height per scene
      let horizonPct = 52;
      if (clamped < introEnd) horizonPct = 54;
      else if (clamped < contentStart) horizonPct = 46;
      else if (clamped < outroStart) horizonPct = 28;
      else horizonPct = 50;

      if (horizonTop) horizonTop.style.height = horizonPct + '%';
      if (horizonSeam) horizonSeam.style.top = horizonPct + '%';

      // Split-Horizon Iris Curtain at every scene cut
      let irisClose = 0;
      for (let c = 0; c < cutTimes.length; c++) {
        const dist = Math.abs(clamped - cutTimes[c]);
        if (dist < IRIS_HALF) {
          const p = easeInOutQuart(1 - dist / IRIS_HALF);
          irisClose = Math.max(irisClose, p);
        }
      }
      if (irisTop) irisTop.style.transform = 'translateY(' + (-102 + irisClose * 102).toFixed(2) + '%)';
      if (irisBottom) irisBottom.style.transform = 'translateY(' + (102 - irisClose * 102).toFixed(2) + '%)';

      for (let i = 0; i < allScenes.length; i++) {
        const el = allScenes[i];
        if (!el) continue;
        const r = ranges[i];
        if (clamped < r[0] || clamped > r[1]) {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
          continue;
        }
        el.style.visibility = 'visible';
        const rel = clamped - r[0];
        const inP = easeOutExpo(clamp01(rel / 0.55));
        el.style.opacity = clamp01(inP * 1.4).toFixed(3);
        el.style.transform = 'scale(' + (0.96 + inP * 0.04).toFixed(3) + ')';

        if (i >= 2 && i < 2 + numPages) {
          const cards = el.querySelectorAll('.horizon-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutExpo(clamp01((rel - (0.14 + idx * 0.9)) / 0.52));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translateY(' + ((1 - cP) * 34).toFixed(1) + 'px)';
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
