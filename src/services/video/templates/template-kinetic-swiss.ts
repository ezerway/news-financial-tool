import { VideoSlideScript } from '../../video-script-generator';
import { TemplateRenderOptions, VideoTemplateDefinition } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const kineticSwissTemplate: VideoTemplateDefinition = {
  id: 'kinetic_swiss',
  name: 'Kinetic Swiss Editorial',
  nameEn: 'Kinetic Swiss Editorial',
  tagline: 'Tối giản kiểu tạp chí Thụy Sĩ nền sáng, chuyển cảnh Curtain Wipe sắc nét và chữ Kinetic',
  badge: 'Mới • Editorial',
  category: 'Tạp chí Sáng & Tối giản',
  previewColor: 'linear-gradient(135deg, #F5F4EE 0%, #E7E5DC 60%, #FF3B1D 100%)',
  accentColor: '#FF3B1D',
  fontFamily: 'Helvetica Neue / Inter',
  features: [
    'Nền giấy sáng Ivory #F5F4EE cực kỳ nổi bật giữa feed video tối màu',
    'Chuyển cảnh Curtain Wipe (clip-path) kèm thanh gạt đỏ Vermilion sắc bén',
    'Hiệu ứng chữ Kinetic Mask-Up trượt từ rãnh ẩn cực mượt theo easeOutExpo',
    'Outro lật màn đen Obsidian tương phản mạnh giúp CTA nổi bật tức thì',
  ],
  render: buildKineticSwissHtml,
};

export function buildKineticSwissHtml(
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

  const contentScenesHtml = slidePages
    .map((pageFragments, pageIdx) => {
      const pageNumStr = String(pageIdx + 1).padStart(2, '0');
      const totalStr = String(numPages).padStart(2, '0');
      const blocksHtml = pageFragments
        .map(
          (frag, blockIdx) => `
          <div class="swiss-card" data-block-idx="${blockIdx}">
            <div class="swiss-card-meta">
              <span class="swiss-index">${String(pageIdx * 2 + blockIdx + 1).padStart(2, '0')}</span>
              <div class="swiss-rule"></div>
            </div>
            <div class="mask-line">
              <div class="swiss-card-text">${frag}</div>
            </div>
          </div>
        `
        )
        .join('\n');

      return `
        <div id="scene-content-${pageIdx + 1}" class="scene scene-content" data-page-idx="${pageIdx}">
          <div class="content-wrap">
            <div class="content-top-meta">
              <div class="swiss-pill">${t.contentBadge}</div>
              <div class="page-fraction">${pageNumStr} <span>/ ${totalStr}</span></div>
            </div>
            <div class="mask-line">
              <h2 class="content-heading">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            </div>
            <div class="swiss-divider"></div>
            <div class="cards-stack">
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
  <title>${script.slide1.headline || 'Kinetic Swiss Editorial'}</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #F5F4EE;
      color: #0D1117;
      font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Architectural Swiss Grid Background */
    .swiss-grid-bg {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(to right, rgba(13, 17, 23, 0.055) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(13, 17, 23, 0.055) 1px, transparent 1px);
      background-size: 90px 90px;
      z-index: 1;
    }

    .swiss-corner-mark {
      position: absolute;
      width: 24px;
      height: 24px;
      border-color: rgba(13, 17, 23, 0.25);
      border-style: solid;
      z-index: 4;
    }
    .cm-tl { top: 24px; left: 24px; border-width: 2px 0 0 2px; }
    .cm-tr { top: 24px; right: 24px; border-width: 2px 2px 0 0; }
    .cm-bl { bottom: 24px; left: 24px; border-width: 0 0 2px 2px; }
    .cm-br { bottom: 24px; right: 24px; border-width: 0 2px 2px 0; }

    /* Curtain Wipe Transition Overlay */
    .curtain-wipe {
      position: absolute;
      inset: 0;
      z-index: 45;
      pointer-events: none;
      background: #FF3B1D;
      transform: translateX(-110%);
      will-change: transform;
    }
    .curtain-wipe-inner {
      position: absolute;
      top: 0;
      bottom: 0;
      right: 0;
      width: 28px;
      background: #0D1117;
    }

    .frame {
      position: relative;
      z-index: 10;
      width: 100%;
      height: 100%;
      padding: 46px 48px 34px 48px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    /* Top Header */
    .top-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 18px;
      border-bottom: 2px solid #0D1117;
      transition: border-color 0.2s;
    }

    .brand-lockup {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .brand-square {
      width: 16px;
      height: 16px;
      background: #FF3B1D;
      display: inline-block;
    }

    .brand-name {
      font-size: 20px;
      font-weight: 900;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #0D1117;
    }

    .issue-tag {
      font-size: 15px;
      font-weight: 700;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      letter-spacing: 0.08em;
      color: #525866;
      text-transform: uppercase;
    }

    /* Scene Stage */
    .stage {
      flex: 1;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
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
      will-change: transform, opacity, clip-path;
    }

    .mask-line {
      overflow: hidden;
    }

    /* INTRO SCENE */
    .intro-kicker {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: #0D1117;
      color: #F5F4EE;
      padding: 10px 20px;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      width: fit-content;
      margin-bottom: 30px;
    }

    .intro-dot {
      width: 8px;
      height: 8px;
      background: #FF3B1D;
      border-radius: 50%;
    }

    .intro-title {
      font-size: 62px;
      font-weight: 900;
      line-height: 1.06;
      letter-spacing: -0.035em;
      color: #0D1117;
      margin-bottom: 28px;
    }

    .intro-accent-bar {
      width: 110px;
      height: 8px;
      background: #FF3B1D;
      margin-bottom: 26px;
      transform-origin: left center;
    }

    .intro-tagline {
      font-size: 27px;
      font-weight: 500;
      line-height: 1.45;
      color: #3D4350;
      max-width: 96%;
    }

    /* HEADLINE SCENE */
    .headline-badge-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 26px;
    }

    .headline-red-badge {
      background: #FF3B1D;
      color: #FFFFFF;
      padding: 8px 18px;
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 0.14em;
      text-transform: uppercase;
    }

    .headline-time {
      font-size: 16px;
      font-weight: 700;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #525866;
    }

    .headline-box {
      border-top: 4px solid #0D1117;
      border-bottom: 4px solid #0D1117;
      padding: 36px 0;
      margin-bottom: 28px;
    }

    .headline-text {
      font-size: 50px;
      font-weight: 900;
      line-height: 1.15;
      letter-spacing: -0.03em;
      color: #0D1117;
    }

    .headline-foot {
      display: flex;
      align-items: center;
      gap: 14px;
      font-size: 20px;
      font-weight: 600;
      color: #4B5563;
    }

    .headline-foot-arrow {
      font-size: 26px;
      color: #FF3B1D;
      font-weight: 900;
    }

    /* CONTENT SCENES */
    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
      width: 100%;
    }

    .content-top-meta {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .swiss-pill {
      display: inline-block;
      padding: 7px 16px;
      border: 2px solid #0D1117;
      font-size: 15px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #0D1117;
    }

    .page-fraction {
      font-size: 40px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #FF3B1D;
      line-height: 1;
    }

    .page-fraction span {
      font-size: 22px;
      color: #8A909E;
    }

    .content-heading {
      font-size: 28px;
      font-weight: 900;
      line-height: 1.2;
      letter-spacing: -0.025em;
      color: #0D1117;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .swiss-divider {
      width: 100%;
      height: 2px;
      background: rgba(13, 17, 23, 0.18);
    }

    .cards-stack {
      display: flex;
      flex-direction: column;
      gap: 22px;
      margin-top: 6px;
    }

    .swiss-card {
      background: #FFFFFF;
      border: 2px solid #0D1117;
      box-shadow: 8px 8px 0px #0D1117;
      padding: 28px 30px;
      will-change: transform, opacity;
    }

    .swiss-card-meta {
      display: flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 14px;
    }

    .swiss-index {
      font-size: 18px;
      font-weight: 900;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #FF3B1D;
    }

    .swiss-rule {
      flex: 1;
      height: 1.5px;
      background: rgba(13, 17, 23, 0.14);
    }

    .swiss-card-text {
      font-size: 29px;
      font-weight: 700;
      line-height: 1.42;
      color: #111827;
    }

    /* OUTRO SCENE (Full Dark Obsidian Flip) */
    #scene-outro {
      position: fixed;
      inset: 0;
      z-index: 35;
      background: #0B0E14;
      color: #F5F4EE;
      padding: 64px 52px;
      align-items: center;
      justify-content: center;
      text-align: center;
    }

    .outro-kicker {
      font-size: 17px;
      font-weight: 800;
      letter-spacing: 0.2em;
      color: #FF3B1D;
      text-transform: uppercase;
      margin-bottom: 24px;
    }

    .outro-title {
      font-size: 52px;
      font-weight: 900;
      line-height: 1.12;
      letter-spacing: -0.03em;
      color: #FFFFFF;
      margin-bottom: 36px;
      max-width: 92%;
    }

    .outro-cta-btn {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      background: #FF3B1D;
      color: #FFFFFF;
      padding: 20px 38px;
      font-size: 24px;
      font-weight: 900;
      letter-spacing: 0.04em;
      box-shadow: 8px 8px 0px #FFFFFF;
      margin-bottom: 44px;
    }

    .platforms-row {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 18px;
    }

    .platform-chip {
      width: 56px;
      height: 56px;
      border-radius: 14px;
      background: rgba(255, 255, 255, 0.08);
      border: 1.5px solid rgba(255, 255, 255, 0.18);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .platform-svg {
      width: 28px;
      height: 28px;
    }

    /* Footer Progress */
    .footer-bar {
      padding-top: 16px;
      border-top: 1.5px solid rgba(13, 17, 23, 0.2);
      display: flex;
      align-items: center;
      gap: 16px;
    }

    .progress-track {
      flex: 1;
      height: 6px;
      background: rgba(13, 17, 23, 0.12);
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      width: 0%;
      background: #FF3B1D;
    }

    .time-code {
      font-size: 14px;
      font-weight: 800;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      color: #0D1117;
      min-width: 58px;
      text-align: right;
    }
  </style>
</head>
<body>
  <div class="swiss-grid-bg"></div>
  <div class="swiss-corner-mark cm-tl"></div>
  <div class="swiss-corner-mark cm-tr"></div>
  <div class="swiss-corner-mark cm-bl"></div>
  <div class="swiss-corner-mark cm-br"></div>

  <div id="curtain-wipe" class="curtain-wipe">
    <div class="curtain-wipe-inner"></div>
  </div>

  <div class="frame">
    <div class="top-bar">
      <div class="brand-lockup">
        <span class="brand-square"></span>
        <span class="brand-name">FINANCIAL NEWS</span>
      </div>
      <div class="issue-tag">${t.headlineTimestamp}</div>
    </div>

    <div class="stage">
      <!-- Scene 1: Intro -->
      <div id="scene-intro" class="scene">
        <div class="intro-kicker">
          <span class="intro-dot"></span>
          <span>${script.intro?.categoryLabel || t.introCategoryFallback}</span>
        </div>
        <div class="mask-line">
          <h1 id="intro-title" class="intro-title">${script.intro?.mainTitle || script.slide1.headline}</h1>
        </div>
        <div id="intro-bar" class="intro-accent-bar"></div>
        <div class="mask-line">
          <p id="intro-tagline" class="intro-tagline">${script.intro?.tagline || t.introTaglineFallback}</p>
        </div>
      </div>

      <!-- Scene 2: Headline -->
      <div id="scene-headline" class="scene">
        <div class="headline-badge-row">
          <span class="headline-red-badge">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="headline-time">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <div class="headline-box">
          <div class="mask-line">
            <h2 id="headline-text" class="headline-text">${script.slide1.headline}</h2>
          </div>
        </div>
        <div class="headline-foot">
          <span class="headline-foot-arrow">→</span>
          <span>${t.headlineFooterText}</span>
        </div>
      </div>

      <!-- Dynamic Content Scenes -->
      ${contentScenesHtml}
    </div>

    <div class="footer-bar">
      <div class="progress-track">
        <div id="progress-fill" class="progress-fill"></div>
      </div>
      <div id="time-code" class="time-code">00.0s</div>
    </div>
  </div>

  <!-- Outro Scene (Dark Curtain Sweep) -->
  <div id="scene-outro" class="scene">
    <div class="outro-kicker">${script.outro?.subText || t.outroThanks}</div>
    <div class="outro-title">${t.outroHeadline}</div>
    <div class="outro-cta-btn">
      <span>${script.outro?.ctaText || t.outroCtaFallback}</span>
      <span>→</span>
    </div>
    <div class="platforms-row">
      <div class="platform-chip">
        <svg viewBox="0 0 24 24" fill="#1877F2" class="platform-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" /></svg>
      </div>
      <div class="platform-chip">
        <svg viewBox="0 0 24 24" fill="#FFFFFF" class="platform-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z" /></svg>
      </div>
      <div class="platform-chip">
        <svg viewBox="0 0 24 24" fill="#FF0000" class="platform-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" /></svg>
      </div>
      <div class="platform-chip">
        <svg viewBox="0 0 24 24" fill="#0068FF" class="platform-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z" /></svg>
      </div>
    </div>
  </div>

  <script>
    const DURATION = ${duration};
    const numPages = ${numPages};

    const sceneIntro = document.getElementById('scene-intro');
    const sceneHeadline = document.getElementById('scene-headline');
    const sceneOutro = document.getElementById('scene-outro');
    const curtainWipe = document.getElementById('curtain-wipe');
    const introTitle = document.getElementById('intro-title');
    const introBar = document.getElementById('intro-bar');
    const introTagline = document.getElementById('intro-tagline');
    const headlineText = document.getElementById('headline-text');
    const progressFill = document.getElementById('progress-fill');
    const timeCode = document.getElementById('time-code');
    const contentScenes = Array.from(document.querySelectorAll('.scene-content'));

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutExpo(x) { return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x); }
    function easeInOutCubic(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }

    function hideAll() {
      [sceneIntro, sceneHeadline, sceneOutro].concat(contentScenes).forEach(function(el) {
        if (!el) return;
        el.style.opacity = '0';
        el.style.visibility = 'hidden';
        el.style.clipPath = 'none';
      });
    }

    // Build exact cut timestamps for curtain wipe transitions
    const introEnd = 3.2;
    const contentStart = numPages > 1 ? 6.8 : 7.2;
    const outroDuration = 4.4;
    const outroStart = DURATION - outroDuration;
    const timePerPage = (outroStart - contentStart) / numPages;

    const cutPoints = [introEnd, contentStart];
    for (let p = 1; p < numPages; p++) {
      cutPoints.push(contentStart + p * timePerPage);
    }

    function updateCurtainWipe(t) {
      if (!curtainWipe) return;
      const halfDur = 0.22;
      let activeCut = null;
      for (let i = 0; i < cutPoints.length; i++) {
        if (Math.abs(t - cutPoints[i]) <= halfDur) {
          activeCut = cutPoints[i];
          break;
        }
      }
      if (activeCut === null) {
        curtainWipe.style.transform = 'translateX(-115%)';
        return;
      }
      const p = clamp01((t - (activeCut - halfDur)) / (halfDur * 2));
      const eased = easeInOutCubic(p);
      // Sweep from -105% -> +105% across frame
      const tx = -105 + eased * 210;
      curtainWipe.style.transform = 'translateX(' + tx.toFixed(2) + '%)';
    }

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (progressFill) progressFill.style.width = ((clamped / DURATION) * 100) + '%';
      if (timeCode) timeCode.textContent = clamped.toFixed(1).padStart(4, '0') + 's';

      hideAll();
      updateCurtainWipe(clamped);

      if (clamped < introEnd) {
        sceneIntro.style.visibility = 'visible';
        sceneIntro.style.opacity = '1';
        const pTitle = easeOutExpo(clamp01(clamped / 0.65));
        const pBar = easeOutExpo(clamp01((clamped - 0.2) / 0.5));
        const pTag = easeOutExpo(clamp01((clamped - 0.35) / 0.65));
        if (introTitle) introTitle.style.transform = 'translateY(' + ((1 - pTitle) * 105).toFixed(1) + '%)';
        if (introBar) introBar.style.transform = 'scaleX(' + pBar.toFixed(3) + ')';
        if (introTagline) introTagline.style.transform = 'translateY(' + ((1 - pTag) * 110).toFixed(1) + '%)';
      } else if (clamped < contentStart) {
        sceneHeadline.style.visibility = 'visible';
        sceneHeadline.style.opacity = '1';
        const rel = clamped - introEnd;
        const pWipe = easeOutExpo(clamp01(rel / 0.45));
        sceneHeadline.style.clipPath = 'inset(0 ' + ((1 - pWipe) * 100).toFixed(1) + '% 0 0)';
        const pText = easeOutExpo(clamp01((rel - 0.1) / 0.55));
        if (headlineText) headlineText.style.transform = 'translateY(' + ((1 - pText) * 100).toFixed(1) + '%)';
      } else if (clamped < outroStart) {
        const contentRel = clamped - contentStart;
        const pageIdx = Math.min(numPages - 1, Math.floor(contentRel / timePerPage));
        const activeScene = contentScenes[pageIdx];
        if (activeScene) {
          const pageRel = contentRel - pageIdx * timePerPage;
          activeScene.style.visibility = 'visible';
          activeScene.style.opacity = '1';
          const pReveal = easeOutExpo(clamp01(pageRel / 0.4));
          activeScene.style.clipPath = 'inset(0 ' + ((1 - pReveal) * 100).toFixed(1) + '% 0 0)';

          const cards = activeScene.querySelectorAll('.swiss-card');
          cards.forEach(function(card, idx) {
            const cRel = pageRel - (0.15 + idx * 1.15);
            const cp = easeOutExpo(clamp01(cRel / 0.5));
            card.style.opacity = cp.toFixed(3);
            card.style.transform = 'translateY(' + ((1 - cp) * 42).toFixed(1) + 'px)';
          });
        }
      } else {
        // Outro sweeps up from bottom as full dark obsidian screen
        const rel = clamped - outroStart;
        const pSweep = easeOutExpo(clamp01(rel / 0.55));
        sceneOutro.style.visibility = 'visible';
        sceneOutro.style.opacity = '1';
        sceneOutro.style.clipPath = 'inset(' + ((1 - pSweep) * 100).toFixed(1) + '% 0 0 0)';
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
