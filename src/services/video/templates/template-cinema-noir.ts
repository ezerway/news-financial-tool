import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const cinemaNoirTemplate: VideoTemplateDefinition = {
  id: 'cinema_noir',
  name: 'Cinema Noir 35mm Film',
  nameEn: 'Cinema Noir 35mm Film',
  tagline: 'Phong cách phim tài liệu điện ảnh 35mm, lỗ cuộn phim chạy dọc & chuyển cảnh Film Gate-Roll',
  badge: '🎞️ 35mm Film',
  category: 'Documentary & Cinema',
  previewColor: 'linear-gradient(135deg, #0B0B0D 0%, #1F1912 60%, #F5A623 100%)',
  accentColor: '#F5A623',
  fontFamily: 'Georgia Serif + Mono Timecode',
  features: [
    'Lỗ cuộn phim 35mm chạy dọc 2 biên + SMPTE Timecode đồng bộ từng frame',
    'Chuyển cảnh 35mm Vertical Film Gate-Roll kèm vệt sáng ấm (Amber Light-Leak)',
    'Typography điện ảnh serif tương phản kem Kodak (#F3EFE6) & vàng hổ phách (#F5A623)',
  ],
  render: buildCinemaNoirHtml,
};

function buildCinemaNoirHtml(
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
          const takeNum = String(pageIdx * 2 + fragIdx + 1).padStart(2, '0');
          return `
            <div class="film-frame-card" data-idx="${fragIdx}">
              <div class="take-label">SCENE ${takeNum} // FACT</div>
              <div class="film-frame-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-wrap">
            <div class="reel-meta-row">
              <span class="reel-chip">● ${t.contentBadge}</span>
              <span class="reel-counter">REEL ${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="hairline"></div>
            <div class="frames-stack">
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
  <title>${headlineTitle || 'Cinema Noir 35mm Film'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #0B0B0D;
      color: #F3EFE6;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Warm cinematic vignette */
    .vignette {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(ellipse at 50% 45%, rgba(245, 166, 35, 0.08) 0%, rgba(11, 11, 13, 0.4) 55%, rgba(0, 0, 0, 0.88) 100%);
      pointer-events: none;
      z-index: 2;
    }

    /* 35mm Sprocket Rails Left & Right */
    .sprocket-rail {
      position: absolute;
      top: -120px;
      bottom: -120px;
      width: 34px;
      background: #060608;
      border-color: rgba(245, 166, 35, 0.16);
      z-index: 35;
      background-image: repeating-linear-gradient(
        to bottom,
        transparent 0px,
        transparent 16px,
        rgba(243, 239, 230, 0.16) 16px,
        rgba(243, 239, 230, 0.16) 36px,
        transparent 36px,
        transparent 56px
      );
      background-size: 16px 56px;
      background-position: center 0px;
      background-repeat: repeat-y;
    }

    .sprocket-left { left: 0; border-right: 1px solid rgba(245, 166, 35, 0.16); }
    .sprocket-right { right: 0; border-left: 1px solid rgba(245, 166, 35, 0.16); }

    /* Warm Amber Light-Leak Transition Overlay */
    .light-leak {
      position: absolute;
      inset: 0;
      z-index: 45;
      pointer-events: none;
      opacity: 0;
      background: linear-gradient(
        180deg,
        rgba(245, 166, 35, 0.0) 0%,
        rgba(245, 166, 35, 0.55) 42%,
        rgba(255, 226, 160, 0.85) 50%,
        rgba(217, 95, 24, 0.55) 58%,
        rgba(245, 166, 35, 0.0) 100%
      );
      mix-blend-mode: screen;
    }

    /* Top HUD */
    .hud-top {
      position: absolute;
      top: 40px;
      left: 54px;
      right: 54px;
      z-index: 30;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding-bottom: 14px;
      border-bottom: 1px solid rgba(243, 239, 230, 0.18);
    }

    .hud-brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.18em;
      color: #F3EFE6;
    }

    .rec-dot {
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: #F5A623;
      box-shadow: 0 0 10px #F5A623;
    }

    .hud-tc {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #F5A623;
    }

    /* Stage */
    .stage {
      position: absolute;
      inset: 0;
      z-index: 15;
    }

    .scene {
      position: absolute;
      inset: 0;
      padding: 130px 58px 125px 58px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* INTRO */
    .intro-box {
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .film-slate-tag {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: #F5A623;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .film-slate-tag::before {
      content: "";
      width: 28px;
      height: 2px;
      background: #F5A623;
    }

    .intro-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 56px;
      font-weight: 700;
      line-height: 1.08;
      letter-spacing: -0.02em;
      color: #F3EFE6;
    }

    .intro-rule {
      width: 100%;
      height: 1px;
      background: linear-gradient(90deg, #F5A623 0%, rgba(243, 239, 230, 0.12) 100%);
    }

    .intro-tagline {
      font-size: 25px;
      line-height: 1.5;
      color: rgba(243, 239, 230, 0.78);
    }

    /* HEADLINE */
    .headline-box {
      display: flex;
      flex-direction: column;
      gap: 24px;
      border-left: 4px solid #F5A623;
      padding-left: 26px;
    }

    .headline-meta {
      display: flex;
      align-items: center;
      gap: 14px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }

    .meta-pill {
      background: rgba(245, 166, 35, 0.18);
      border: 1px solid rgba(245, 166, 35, 0.55);
      color: #F5A623;
      padding: 5px 12px;
      font-weight: 700;
    }

    .meta-date {
      color: rgba(243, 239, 230, 0.6);
    }

    .headline-text {
      font-family: Georgia, "Times New Roman", serif;
      font-size: ${headlineSize};
      font-weight: 700;
      line-height: 1.18;
      color: #F3EFE6;
    }

    .headline-note {
      font-size: 19px;
      color: rgba(243, 239, 230, 0.68);
      line-height: 1.45;
    }

    /* CONTENT */
    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .reel-meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    .reel-chip {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #F5A623;
    }

    .reel-counter {
      font-size: 14px;
      letter-spacing: 0.12em;
      color: rgba(243, 239, 230, 0.55);
    }

    .content-title {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 28px;
      font-weight: 700;
      color: #F3EFE6;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .hairline {
      height: 1px;
      background: rgba(243, 239, 230, 0.16);
    }

    .frames-stack {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .film-frame-card {
      background: rgba(255, 252, 245, 0.04);
      border: 1px solid rgba(243, 239, 230, 0.15);
      border-top: 2px solid #F5A623;
      padding: 26px 26px;
      display: flex;
      flex-direction: column;
      gap: 12px;
      will-change: transform, opacity;
    }

    .take-label {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: #F5A623;
    }

    .film-frame-text {
      font-size: 31px;
      font-weight: 600;
      line-height: 1.42;
      color: #F3EFE6;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      color: #F5A623;
      font-weight: 800;
    }

    /* OUTRO */
    .outro-box {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 22px;
      padding: 40px 28px;
      border: 1px solid rgba(245, 166, 35, 0.32);
      background: rgba(245, 166, 35, 0.05);
    }

    .outro-credit {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      letter-spacing: 0.2em;
      text-transform: uppercase;
      color: #F5A623;
    }

    .outro-headline {
      font-family: Georgia, "Times New Roman", serif;
      font-size: 40px;
      font-weight: 700;
      line-height: 1.18;
      color: #F3EFE6;
    }

    .outro-cta {
      background: #F5A623;
      color: #0B0B0D;
      font-size: 21px;
      font-weight: 900;
      padding: 16px 28px;
      width: 100%;
      letter-spacing: 0.02em;
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 6px;
    }

    .icon-frame {
      width: 48px;
      height: 48px;
      border: 1px solid rgba(243, 239, 230, 0.22);
      background: rgba(255, 255, 255, 0.05);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 24px; height: 24px; }

    /* Bottom HUD */
    .hud-bottom {
      position: absolute;
      bottom: 40px;
      left: 54px;
      right: 54px;
      z-index: 30;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .hud-bottom-meta {
      display: flex;
      justify-content: space-between;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      letter-spacing: 0.14em;
      color: rgba(243, 239, 230, 0.5);
    }

    .film-progress-track {
      height: 3px;
      background: rgba(243, 239, 230, 0.16);
      width: 100%;
    }

    .film-progress-fill {
      height: 100%;
      width: 0%;
      background: #F5A623;
      box-shadow: 0 0 10px rgba(245, 166, 35, 0.7);
    }
  </style>
</head>
<body>
  <div class="vignette"></div>
  <div class="sprocket-rail sprocket-left" id="rail-left"></div>
  <div class="sprocket-rail sprocket-right" id="rail-right"></div>
  <div class="light-leak" id="light-leak"></div>

  <div class="hud-top">
    <div class="hud-brand">
      <span class="rec-dot"></span>
      <span>FINANCIAL NEWS</span>
    </div>
    <div class="hud-tc" id="smpte-tc">00:00:00:00</div>
  </div>

  <div class="stage">
    <div class="scene" id="scene-intro">
      <div class="intro-box">
        <div class="film-slate-tag">${script.intro.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        <div class="intro-rule"></div>
        <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
      </div>
    </div>

    <div class="scene" id="scene-headline">
      <div class="headline-box">
        <div class="headline-meta">
          <span class="meta-pill">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="meta-date">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <p class="headline-note">${t.headlineFooterText}</p>
      </div>
    </div>

    ${contentScenesHtml}

    <div class="scene" id="scene-outro">
      <div class="outro-box">
        <div class="outro-credit">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} →</div>
        <div class="outro-icons">
          <div class="icon-frame"><svg viewBox="0 0 24 24" fill="#1877F2" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-frame"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-frame"><svg viewBox="0 0 24 24" fill="#FF0000" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-frame"><svg viewBox="0 0 24 24" fill="#0068FF" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="hud-bottom">
    <div class="hud-bottom-meta">
      <span>35MM • KODAK 400T</span>
      <span>${t.headlineTimestamp}</span>
    </div>
    <div class="film-progress-track">
      <div class="film-progress-fill" id="film-progress-fill"></div>
    </div>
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
    const railLeft = document.getElementById('rail-left');
    const railRight = document.getElementById('rail-right');
    const lightLeak = document.getElementById('light-leak');
    const smpteTc = document.getElementById('smpte-tc');
    const progressFill = document.getElementById('film-progress-fill');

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
    function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

    function formatSmpte(sec) {
      const s = Math.floor(sec);
      const f = Math.floor((sec - s) * 24);
      const mins = Math.floor(s / 60);
      const remS = s % 60;
      return '00:' + String(mins).padStart(2, '0') + ':' + String(remS).padStart(2, '0') + ':' + String(f).padStart(2, '0');
    }

    const GATE_DUR = 0.44;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (progressFill) progressFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (smpteTc) smpteTc.textContent = formatSmpte(clamped);

      // Continuous 35mm sprocket scroll + speed burst during gate-roll cuts
      let leakPeak = 0;
      let extraScroll = 0;
      for (let c = 0; c < cutTimes.length; c++) {
        const dist = Math.abs(clamped - cutTimes[c]);
        if (dist < GATE_DUR * 0.6) {
          const p = 1 - dist / (GATE_DUR * 0.6);
          leakPeak = Math.max(leakPeak, Math.sin(p * Math.PI * 0.5));
          extraScroll += p * 42;
        }
      }
      const railY = ((clamped * 34 + extraScroll) % 56).toFixed(1);
      if (railLeft) railLeft.style.backgroundPosition = 'center ' + railY + 'px';
      if (railRight) railRight.style.backgroundPosition = 'center ' + railY + 'px';

      if (lightLeak) {
        lightLeak.style.opacity = (leakPeak * 0.85).toFixed(3);
        lightLeak.style.transform = 'translateY(' + ((leakPeak - 0.5) * 180).toFixed(1) + 'px)';
      }

      for (let i = 0; i < allScenes.length; i++) {
        const el = allScenes[i];
        if (!el) continue;
        const r = ranges[i];
        const isFirst = i === 0;
        const isLast = i === allScenes.length - 1;
        const enterStart = isFirst ? r[0] : r[0] - GATE_DUR * 0.5;
        const exitEnd = isLast ? r[1] : r[1] + GATE_DUR * 0.5;

        if (clamped < enterStart || clamped > exitEnd) {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
          continue;
        }

        el.style.visibility = 'visible';
        const inP = isFirst
          ? easeOutExpo(clamp01(clamped / 0.6))
          : easeInOutCubic(clamp01((clamped - enterStart) / GATE_DUR));
        const outP = isLast
          ? 0
          : easeInOutCubic(clamp01((clamped - (r[1] - GATE_DUR * 0.5)) / GATE_DUR));

        // 35mm Film Strip Vertical Gate-Roll: incoming rolls up from bottom, outgoing rolls up out top
        const yIn = isFirst ? (1 - inP) * 32 : (1 - inP) * 980;
        const yOut = outP * -980;
        const opacity = clamp01(inP * 1.4) * (1 - outP * 0.9);

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = 'translate3d(0,' + (yIn + yOut).toFixed(1) + 'px,0)';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.film-frame-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutExpo(clamp01((pageRel - (0.12 + idx * 0.9)) / 0.5));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translateY(' + ((1 - cP) * 26).toFixed(1) + 'px)';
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
