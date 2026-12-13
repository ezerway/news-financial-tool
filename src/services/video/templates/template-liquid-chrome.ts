import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const liquidChromeTemplate: VideoTemplateDefinition = {
  id: 'liquid_chrome',
  name: 'Liquid Glass Aura',
  nameEn: 'Liquid Glass Aura',
  tagline: 'Xu hướng Liquid Glass 2026: kính lỏng khúc xạ ánh sáng, nền cực quang chuyển động & lấy nét quang học',
  badge: '🫧 Liquid Glass',
  category: 'Futuristic & Spatial',
  previewColor: 'linear-gradient(135deg, #070B19 0%, #1E1B4B 45%, #06B6D4 85%, #E0F2FE 100%)',
  accentColor: '#38BDF8',
  fontFamily: 'SF Pro Display / Inter',
  features: [
    'Thẻ Liquid Glass trong suốt với viền khúc xạ specular & dải sáng lướt đồng bộ theo thời gian',
    'Chuyển cảnh Optical Focus Morph (mờ quang học sang sắc nét kèm vệt sáng lăng kính)',
    'Nền cực quang 3 tầng màu Cobalt – Violet – Cyan chuyển động mượt mà ở mọi khung hình',
  ],
  render: buildLiquidChromeHtml,
};

function buildLiquidChromeHtml(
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
            <div class="liquid-card" data-idx="${fragIdx}">
              <div class="liquid-sheen"></div>
              <div class="liquid-card-head">
                <span class="liquid-index">${num}</span>
                <span class="liquid-dot-line"></span>
              </div>
              <div class="liquid-card-body">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-stack">
            <div class="content-header">
              <span class="glass-pill-accent">${t.contentBadge}</span>
              <span class="glass-counter">${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="cards-wrap">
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
  <title>${headlineTitle || 'Liquid Glass Aura'}</title>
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

    /* Multi-layer Liquid Aura Backdrop */
    .aura-layer {
      position: absolute;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: 1;
    }

    .orb {
      position: absolute;
      border-radius: 50%;
      filter: blur(85px);
      will-change: transform;
    }

    .orb-1 {
      width: 540px;
      height: 540px;
      top: -120px;
      left: -120px;
      background: radial-gradient(circle, rgba(56, 189, 248, 0.58) 0%, rgba(37, 99, 235, 0.12) 70%, transparent 100%);
    }

    .orb-2 {
      width: 520px;
      height: 520px;
      bottom: -80px;
      right: -130px;
      background: radial-gradient(circle, rgba(168, 85, 247, 0.52) 0%, rgba(99, 102, 241, 0.14) 70%, transparent 100%);
    }

    .orb-3 {
      width: 380px;
      height: 380px;
      top: 42%;
      left: 24%;
      background: radial-gradient(circle, rgba(45, 212, 191, 0.34) 0%, rgba(14, 165, 233, 0.08) 70%, transparent 100%);
    }

    /* Subtle noise/grid micro-texture */
    .micro-grid {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
      background-size: 48px 48px;
      z-index: 2;
      pointer-events: none;
    }

    /* Optical Refraction Sweep Flash during transitions */
    .prism-flash {
      position: absolute;
      inset: -40%;
      background: linear-gradient(
        115deg,
        transparent 35%,
        rgba(224, 242, 254, 0.24) 48%,
        rgba(165, 243, 252, 0.36) 50%,
        rgba(196, 181, 253, 0.22) 52%,
        transparent 65%
      );
      z-index: 45;
      pointer-events: none;
      opacity: 0;
      will-change: transform, opacity;
    }

    /* Floating Glass Top Island */
    .top-island {
      position: absolute;
      top: 40px;
      left: 40px;
      right: 40px;
      z-index: 35;
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 20px;
      border-radius: 999px;
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.14), rgba(255, 255, 255, 0.04));
      border: 1px solid rgba(255, 255, 255, 0.24);
      box-shadow:
        0 12px 32px rgba(0, 0, 0, 0.28),
        inset 0 1px 0 rgba(255, 255, 255, 0.35);
      backdrop-filter: blur(22px);
      -webkit-backdrop-filter: blur(22px);
    }

    .brand-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand-orb {
      width: 12px;
      height: 12px;
      border-radius: 50%;
      background: linear-gradient(135deg, #38BDF8, #C084FC);
      box-shadow: 0 0 14px rgba(56, 189, 248, 0.9);
    }

    .brand-text {
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #FFFFFF;
    }

    .live-chip {
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: #BAE6FD;
      background: rgba(56, 189, 248, 0.16);
      border: 1px solid rgba(125, 211, 252, 0.35);
      padding: 5px 12px;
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
      padding: 136px 40px 130px 40px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity, filter;
    }

    /* Liquid Glass Panel Base */
    .glass-hero {
      position: relative;
      border-radius: 34px;
      padding: 46px 36px;
      background: linear-gradient(155deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 100%);
      border: 1.5px solid rgba(255, 255, 255, 0.26);
      box-shadow:
        0 30px 70px rgba(0, 0, 0, 0.45),
        inset 0 1.5px 1px rgba(255, 255, 255, 0.45),
        inset 0 -1px 1px rgba(56, 189, 248, 0.2);
      backdrop-filter: blur(28px);
      -webkit-backdrop-filter: blur(28px);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 24px;
    }

    .glass-hero::before {
      content: "";
      position: absolute;
      top: -1px;
      left: 12%;
      right: 12%;
      height: 2px;
      background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.9), rgba(125, 211, 252, 0.8), transparent);
    }

    /* INTRO */
    .intro-pill {
      align-self: flex-start;
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: #E0F2FE;
      background: linear-gradient(90deg, rgba(56, 189, 248, 0.28), rgba(168, 85, 247, 0.24));
      border: 1px solid rgba(255, 255, 255, 0.32);
      padding: 8px 18px;
      border-radius: 999px;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4);
    }

    .intro-title {
      font-size: 54px;
      font-weight: 900;
      line-height: 1.08;
      letter-spacing: -0.03em;
      background: linear-gradient(180deg, #FFFFFF 20%, #BAE6FD 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      color: #FFFFFF;
    }

    .intro-divider {
      width: 92px;
      height: 4px;
      border-radius: 999px;
      background: linear-gradient(90deg, #38BDF8, #C084FC);
    }

    .intro-tagline {
      font-size: 25px;
      font-weight: 500;
      line-height: 1.48;
      color: rgba(241, 245, 249, 0.88);
    }

    /* HEADLINE */
    .headline-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .meta-cat {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #082F49;
      background: linear-gradient(90deg, #7DD3FC, #A5F3FC);
      padding: 7px 16px;
      border-radius: 999px;
    }

    .meta-time {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #CBD5E1;
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 850;
      line-height: 1.16;
      letter-spacing: -0.025em;
      color: #FFFFFF;
    }

    .headline-foot {
      display: flex;
      align-items: center;
      gap: 10px;
      padding-top: 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.16);
      font-size: 18px;
      font-weight: 600;
      color: #BAE6FD;
    }

    /* CONTENT */
    .content-stack {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .content-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .glass-pill-accent {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #E0F2FE;
      background: rgba(56, 189, 248, 0.22);
      border: 1px solid rgba(125, 211, 252, 0.45);
      padding: 7px 16px;
      border-radius: 999px;
    }

    .glass-counter {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 18px;
      font-weight: 800;
      color: #CBD5E1;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.18);
      padding: 5px 14px;
      border-radius: 999px;
    }

    .content-title {
      font-size: 27px;
      font-weight: 800;
      color: #FFFFFF;
      letter-spacing: -0.015em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .cards-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .liquid-card {
      position: relative;
      border-radius: 28px;
      padding: 30px 28px;
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.13) 0%, rgba(255, 255, 255, 0.04) 100%);
      border: 1px solid rgba(255, 255, 255, 0.24);
      box-shadow:
        0 20px 44px rgba(0, 0, 0, 0.35),
        inset 0 1px 0 rgba(255, 255, 255, 0.4);
      backdrop-filter: blur(24px);
      -webkit-backdrop-filter: blur(24px);
      overflow: hidden;
      display: flex;
      flex-direction: column;
      gap: 14px;
      will-change: transform, opacity;
    }

    .liquid-sheen {
      position: absolute;
      top: 0;
      bottom: 0;
      width: 140px;
      background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.14), transparent);
      transform: skewX(-20deg) translateX(-220px);
      pointer-events: none;
    }

    .liquid-card-head {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .liquid-index {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 16px;
      font-weight: 900;
      color: #38BDF8;
      background: rgba(56, 189, 248, 0.16);
      border: 1px solid rgba(56, 189, 248, 0.4);
      padding: 4px 12px;
      border-radius: 999px;
    }

    .liquid-dot-line {
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, rgba(125, 211, 252, 0.45), transparent);
    }

    .liquid-card-body {
      font-size: 31px;
      font-weight: 700;
      line-height: 1.4;
      color: #F8FAFC;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      color: #7DD3FC;
      font-weight: 900;
      text-shadow: 0 0 18px rgba(56, 189, 248, 0.45);
    }

    /* OUTRO */
    .outro-card {
      align-items: center;
      text-align: center;
    }

    .outro-sub {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #7DD3FC;
    }

    .outro-headline {
      font-size: 40px;
      font-weight: 900;
      line-height: 1.15;
      color: #FFFFFF;
    }

    .outro-cta {
      width: 100%;
      padding: 18px 28px;
      border-radius: 999px;
      font-size: 22px;
      font-weight: 900;
      color: #082F49;
      background: linear-gradient(90deg, #E0F2FE 0%, #7DD3FC 50%, #C4B5FD 100%);
      box-shadow: 0 14px 34px rgba(56, 189, 248, 0.35);
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 4px;
    }

    .icon-glass {
      width: 52px;
      height: 52px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.28);
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.4);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 24px; height: 24px; }

    /* Bottom Liquid Dock */
    .bottom-dock {
      position: absolute;
      bottom: 40px;
      left: 40px;
      right: 40px;
      z-index: 35;
      padding: 12px 18px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.2);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .dock-track {
      flex: 1;
      height: 6px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.14);
      overflow: hidden;
    }

    .dock-fill {
      height: 100%;
      width: 0%;
      border-radius: 999px;
      background: linear-gradient(90deg, #38BDF8, #C084FC, #2DD4BF);
      box-shadow: 0 0 14px rgba(56, 189, 248, 0.8);
    }

    .dock-time {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      font-weight: 800;
      color: #E2E8F0;
    }
  </style>
</head>
<body>
  <div class="aura-layer">
    <div class="orb orb-1" id="orb-1"></div>
    <div class="orb orb-2" id="orb-2"></div>
    <div class="orb orb-3" id="orb-3"></div>
  </div>
  <div class="micro-grid"></div>
  <div class="prism-flash" id="prism-flash"></div>

  <div class="top-island">
    <div class="brand-left">
      <div class="brand-orb"></div>
      <span class="brand-text">FINANCIAL NEWS</span>
    </div>
    <span class="live-chip">${t.headlineTimestamp}</span>
  </div>

  <div class="stage">
    <div class="scene" id="scene-intro">
      <div class="glass-hero">
        <div class="intro-pill">${script.intro.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        <div class="intro-divider"></div>
        <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
      </div>
    </div>

    <div class="scene" id="scene-headline">
      <div class="glass-hero">
        <div class="headline-meta">
          <span class="meta-cat">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="meta-time">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <div class="headline-foot">✦ ${t.headlineFooterText}</div>
      </div>
    </div>

    ${contentScenesHtml}

    <div class="scene" id="scene-outro">
      <div class="glass-hero outro-card">
        <div class="outro-sub">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} ➔</div>
        <div class="outro-icons">
          <div class="icon-glass"><svg viewBox="0 0 24 24" fill="#38BDF8" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-glass"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-glass"><svg viewBox="0 0 24 24" fill="#F87171" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-glass"><svg viewBox="0 0 24 24" fill="#60A5FA" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="bottom-dock">
    <div class="dock-track"><div class="dock-fill" id="dock-fill"></div></div>
    <span class="dock-time" id="dock-time">00.0s</span>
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

    const orb1 = document.getElementById('orb-1');
    const orb2 = document.getElementById('orb-2');
    const orb3 = document.getElementById('orb-3');
    const prismFlash = document.getElementById('prism-flash');
    const dockFill = document.getElementById('dock-fill');
    const dockTime = document.getElementById('dock-time');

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
    function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }
    function easeInCubic(x) { return x * x * x; }

    const OVERLAP = 0.45;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (dockFill) dockFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (dockTime) dockTime.textContent = clamped.toFixed(1).padStart(4, '0') + 's';

      // Deterministic floating aurora orbs
      if (orb1) orb1.style.transform = 'translate3d(' + (Math.sin(clamped * 0.45) * 65).toFixed(1) + 'px,' + (Math.cos(clamped * 0.35) * 55).toFixed(1) + 'px,0)';
      if (orb2) orb2.style.transform = 'translate3d(' + (Math.cos(clamped * 0.4) * -70).toFixed(1) + 'px,' + (Math.sin(clamped * 0.5) * -55).toFixed(1) + 'px,0)';
      if (orb3) orb3.style.transform = 'translate3d(' + (Math.sin(clamped * 0.65) * 48).toFixed(1) + 'px,' + (Math.cos(clamped * 0.55) * 42).toFixed(1) + 'px,0) scale(' + (1 + Math.sin(clamped * 0.8) * 0.12).toFixed(3) + ')';

      // Specular refraction sweep across cuts
      let flashPeak = 0;
      let flashDir = 0;
      for (let c = 0; c < cutTimes.length; c++) {
        const diff = clamped - cutTimes[c];
        if (Math.abs(diff) < 0.28) {
          const p = 1 - Math.abs(diff) / 0.28;
          if (p > flashPeak) {
            flashPeak = p;
            flashDir = diff / 0.28; // -1 to 1
          }
        }
      }
      if (prismFlash) {
        prismFlash.style.opacity = (flashPeak * 0.85).toFixed(3);
        prismFlash.style.transform = 'translateX(' + (flashDir * 42).toFixed(1) + '%)';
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
        const inRaw = clamp01((clamped - enterStart) / 0.52);
        const inP = easeOutCubic(inRaw);
        const outRaw = isLast ? 0 : clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.75));
        const outP = easeInCubic(outRaw);

        const yShift = (1 - inP) * 46 - outP * 42;
        const scale = (0.93 + inP * 0.07) * (1 - outP * 0.05);
        const blurPx = (1 - inP) * 14 + outP * 14;
        const opacity = clamp01(inP * (1 - outP));

        el.style.opacity = opacity.toFixed(3);
        el.style.transform = 'translate3d(0,' + yShift.toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';
        el.style.filter = blurPx > 0.2 ? 'blur(' + blurPx.toFixed(1) + 'px)' : 'none';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.liquid-card');
          cards.forEach(function(card, idx) {
            const cRaw = clamp01((pageRel - (0.12 + idx * 0.9)) / 0.48);
            const cP = easeOutCubic(cRaw);
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translate3d(0,' + ((1 - cP) * 36).toFixed(1) + 'px,0) scale(' + (0.96 + cP * 0.04).toFixed(3) + ')';
            const sheen = card.querySelector('.liquid-sheen');
            if (sheen) {
              const sPos = -220 + clamp01((pageRel - (0.3 + idx * 0.9)) / 1.1) * 1050;
              sheen.style.transform = 'skewX(-20deg) translateX(' + sPos.toFixed(1) + 'px)';
            }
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
