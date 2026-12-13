import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';

export const acidRaveKineticTemplate: VideoTemplateDefinition = {
  id: 'acid_rave_kinetic',
  name: 'Acid Lime Kinetic',
  nameEn: 'Acid Lime Kinetic',
  tagline: 'Tương phản Đen Tuyền × Acid Lime siêu sắc nét, thanh ticker chạy & chuyển cảnh Laser Wipe',
  badge: '⚡ Acid Kinetic',
  category: 'Bold & Kinetic',
  previewColor: 'linear-gradient(135deg, #070709 0%, #111318 60%, #CCFF00 100%)',
  accentColor: '#CCFF00',
  fontFamily: 'Space Grotesk / JetBrains Mono',
  features: [
    'Bảng màu Fintech / Gen-Z chuẩn xu hướng: Đen Obsidian × Vàng Chanh Acid Lime (#CCFF00)',
    'Chuyển cảnh Kinetic Laser Wipe (dải sáng Acid Lime quét cắt ngang khung hình dứt khoát)',
    'Dải ticker marquee chạy đồng bộ + khung ngắm kỹ thuật (HUD crosshair) đậm chất hiện đại',
  ],
  render: buildAcidRaveKineticHtml,
};

function buildAcidRaveKineticHtml(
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
            <div class="acid-card" data-idx="${fragIdx}">
              <div class="acid-card-bar">
                <span class="acid-num">DATA // ${num}</span>
                <span class="acid-arrow">↗</span>
              </div>
              <div class="acid-card-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-wrap">
            <div class="content-top">
              <span class="acid-chip">${t.contentBadge}</span>
              <span class="mono-page">[ ${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')} ]</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="acid-list">
              ${blocksHtml}
            </div>
          </div>
        </div>
      `;
    })
    .join('\n');

  const headlineTitle = script.slide1.headline || '';
  const headlineSize = headlineTitle.length > 78 ? '38px' : headlineTitle.length > 52 ? '44px' : '50px';
  const marqueeUnit = `⚡ ${t.headlineTag} • FINANCIAL NEWS • ${t.headlineTimestamp} • `;

  return `<!DOCTYPE html>
<html lang="${t.htmlLang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=${width}, height=${height}, initial-scale=1.0">
  <title>${headlineTitle || 'Acid Lime Kinetic'}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #070709;
      color: #FAFAFA;
      font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif;
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    /* Technical grid background */
    .tech-grid {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(rgba(204, 255, 0, 0.06) 1px, transparent 1px),
        linear-gradient(90deg, rgba(204, 255, 0, 0.06) 1px, transparent 1px);
      background-size: 40px 40px;
      z-index: 1;
      pointer-events: none;
    }

    /* Ambient acid lime spotlight */
    .acid-glow {
      position: absolute;
      width: 520px;
      height: 520px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(204, 255, 0, 0.16) 0%, transparent 68%);
      top: 26%;
      left: 50%;
      transform: translate(-50%, -50%);
      z-index: 2;
      pointer-events: none;
    }

    /* Corner HUD reticles */
    .corner {
      position: absolute;
      width: 22px;
      height: 22px;
      border-color: #CCFF00;
      border-style: solid;
      z-index: 35;
      pointer-events: none;
      opacity: 0.75;
    }
    .c-tl { top: 24px; left: 24px; border-width: 2.5px 0 0 2.5px; }
    .c-tr { top: 24px; right: 24px; border-width: 2.5px 2.5px 0 0; }
    .c-bl { bottom: 24px; left: 24px; border-width: 0 0 2.5px 2.5px; }
    .c-br { bottom: 24px; right: 24px; border-width: 0 2.5px 2.5px 0; }

    /* Top Marquee Tape */
    .marquee-strip {
      position: absolute;
      top: 44px;
      left: 0;
      right: 0;
      height: 38px;
      background: #CCFF00;
      color: #070709;
      z-index: 36;
      display: flex;
      align-items: center;
      overflow: hidden;
      border-top: 2px solid #070709;
      border-bottom: 2px solid #070709;
    }

    .marquee-track {
      display: flex;
      white-space: nowrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      will-change: transform;
    }

    /* Kinetic Laser Wipe Curtain */
    .laser-wipe {
      position: absolute;
      top: 0;
      bottom: 0;
      left: 0;
      width: 100%;
      background: linear-gradient(90deg, transparent 0%, #CCFF00 35%, #FFFFFF 50%, #CCFF00 65%, transparent 100%);
      z-index: 50;
      pointer-events: none;
      transform: translateX(-120%);
      will-change: transform;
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
      padding: 120px 38px 116px 38px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      will-change: transform, opacity;
    }

    /* INTRO */
    .intro-frame {
      border: 1.5px solid rgba(204, 255, 0, 0.35);
      background: rgba(15, 16, 21, 0.88);
      padding: 46px 36px;
      display: flex;
      flex-direction: column;
      gap: 24px;
      position: relative;
      box-shadow: 0 28px 70px rgba(0, 0, 0, 0.65);
    }

    .intro-frame::before {
      content: "";
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 5px;
      background: #CCFF00;
    }

    .intro-kicker {
      align-self: flex-start;
      background: #CCFF00;
      color: #070709;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      padding: 7px 14px;
    }

    .intro-title {
      font-size: 56px;
      font-weight: 950;
      line-height: 1.05;
      letter-spacing: -0.035em;
      color: #FFFFFF;
      text-transform: uppercase;
    }

    .intro-rule {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .rule-bar {
      height: 3px;
      width: 84px;
      background: #CCFF00;
    }

    .rule-tag {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.14em;
      color: #CCFF00;
      text-transform: uppercase;
    }

    .intro-tagline {
      font-size: 25px;
      font-weight: 550;
      line-height: 1.45;
      color: #D4D4D8;
    }

    /* HEADLINE */
    .headline-box {
      background: #101116;
      border: 2px solid #CCFF00;
      padding: 40px 34px;
      display: flex;
      flex-direction: column;
      gap: 22px;
      box-shadow: 10px 10px 0 rgba(204, 255, 0, 0.22);
    }

    .headline-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .cat-box {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #070709;
      background: #CCFF00;
      padding: 6px 14px;
    }

    .time-box {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      font-weight: 700;
      color: #A1A1AA;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 900;
      line-height: 1.14;
      letter-spacing: -0.025em;
      color: #FFFFFF;
    }

    .headline-footer {
      border-top: 1px solid rgba(255, 255, 255, 0.14);
      padding-top: 16px;
      font-size: 18px;
      font-weight: 600;
      color: #CCFF00;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    /* CONTENT */
    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .content-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .acid-chip {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #070709;
      background: #CCFF00;
      padding: 6px 14px;
    }

    .mono-page {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 17px;
      font-weight: 800;
      color: #CCFF00;
    }

    .content-title {
      font-size: 28px;
      font-weight: 900;
      color: #FFFFFF;
      letter-spacing: -0.015em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .acid-list {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    .acid-card {
      background: #101116;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-left: 5px solid #CCFF00;
      padding: 28px 26px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      will-change: transform, opacity;
    }

    .acid-card-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .acid-num {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      font-weight: 900;
      letter-spacing: 0.14em;
      color: #CCFF00;
    }

    .acid-arrow {
      font-size: 18px;
      font-weight: 900;
      color: #CCFF00;
    }

    .acid-card-text {
      font-size: 31px;
      font-weight: 750;
      line-height: 1.4;
      color: #F4F4F5;
    }

    .metric-nowrap {
      white-space: nowrap;
      display: inline-block;
      color: #070709;
      background: #CCFF00;
      padding: 0 6px;
      font-weight: 900;
    }

    /* OUTRO */
    .outro-box {
      background: #101116;
      border: 2px solid #CCFF00;
      padding: 46px 34px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 22px;
      box-shadow: 0 0 60px rgba(204, 255, 0, 0.14);
    }

    .outro-sub {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 900;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: #CCFF00;
    }

    .outro-headline {
      font-size: 40px;
      font-weight: 950;
      line-height: 1.12;
      color: #FFFFFF;
    }

    .outro-cta {
      width: 100%;
      background: #CCFF00;
      color: #070709;
      font-size: 22px;
      font-weight: 950;
      padding: 18px 28px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }

    .outro-icons {
      display: flex;
      gap: 14px;
      margin-top: 6px;
    }

    .icon-sq {
      width: 50px;
      height: 50px;
      background: #18181B;
      border: 1px solid rgba(204, 255, 0, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .icon-svg { width: 24px; height: 24px; }

    /* Bottom Telemetry Bar */
    .bottom-hud {
      position: absolute;
      bottom: 42px;
      left: 38px;
      right: 38px;
      z-index: 35;
      display: flex;
      align-items: center;
      gap: 14px;
    }

    .hud-track {
      flex: 1;
      height: 8px;
      background: #18181B;
      border: 1px solid rgba(255, 255, 255, 0.16);
      overflow: hidden;
    }

    .hud-fill {
      height: 100%;
      width: 0%;
      background: #CCFF00;
      box-shadow: 0 0 16px rgba(204, 255, 0, 0.8);
    }

    .hud-clock {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 14px;
      font-weight: 900;
      color: #CCFF00;
    }
  </style>
</head>
<body>
  <div class="tech-grid"></div>
  <div class="acid-glow" id="acid-glow"></div>

  <div class="corner c-tl"></div>
  <div class="corner c-tr"></div>
  <div class="corner c-bl"></div>
  <div class="corner c-br"></div>

  <div class="marquee-strip">
    <div class="marquee-track" id="marquee-track">
      <span>${marqueeUnit}${marqueeUnit}${marqueeUnit}${marqueeUnit}</span>
    </div>
  </div>

  <div class="laser-wipe" id="laser-wipe"></div>

  <div class="stage">
    <div class="scene" id="scene-intro">
      <div class="intro-frame">
        <div class="intro-kicker">${script.intro.categoryLabel || t.introCategoryFallback}</div>
        <h1 class="intro-title">${script.intro.mainTitle || 'Financial News'}</h1>
        <div class="intro-rule">
          <div class="rule-bar"></div>
          <span class="rule-tag">${t.introSpecialTag}</span>
        </div>
        <p class="intro-tagline">${script.intro.tagline || t.introTaglineFallback}</p>
      </div>
    </div>

    <div class="scene" id="scene-headline">
      <div class="headline-box">
        <div class="headline-meta">
          <span class="cat-box">${script.slide1.category || t.headlineCategoryFallback}</span>
          <span class="time-box">${script.slide1.timestamp || t.headlineTimeFallback}</span>
        </div>
        <h2 class="headline-text">${headlineTitle}</h2>
        <div class="headline-footer">▸ ${t.headlineFooterText}</div>
      </div>
    </div>

    ${contentScenesHtml}

    <div class="scene" id="scene-outro">
      <div class="outro-box">
        <div class="outro-sub">${script.outro.subText || t.outroSubFallback}</div>
        <h2 class="outro-headline">${t.outroHeadline}</h2>
        <div class="outro-cta">${script.outro.ctaText || t.outroCtaFallback} ➔</div>
        <div class="outro-icons">
          <div class="icon-sq"><svg viewBox="0 0 24 24" fill="#38BDF8" class="icon-svg"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg></div>
          <div class="icon-sq"><svg viewBox="0 0 24 24" fill="#FFFFFF" class="icon-svg"><path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298-.002.595.042.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 3 15.66a6.34 6.34 0 0 0 10.82 4.49 6.27 6.27 0 0 0 1.87-4.48V8.69a8.18 8.18 0 0 0 4.9 1.63v-3.63h-1z"/></svg></div>
          <div class="icon-sq"><svg viewBox="0 0 24 24" fill="#FF3B30" class="icon-svg"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg></div>
          <div class="icon-sq"><svg viewBox="0 0 24 24" fill="#60A5FA" class="icon-svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M12 2C6.48 2 2 6.03 2 11c0 2.87 1.48 5.43 3.79 7.04-.16 1.25-.77 3.16-.81 3.25-.06.18.08.36.27.32 1.63-.33 3.68-1.12 4.55-1.51.72.16 1.45.25 2.2.25 5.52 0 10-4.03 10-9s-4.48-9-10-9zm-4.2 13.5l4.6-6H8.2V7.7h6.2v1.7l-4.6 6h4.8v1.8H7.8v-1.7z"/></svg></div>
        </div>
      </div>
    </div>
  </div>

  <div class="bottom-hud">
    <div class="hud-track"><div class="hud-fill" id="hud-fill"></div></div>
    <span class="hud-clock" id="hud-clock">00.0s</span>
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

    const marqueeTrack = document.getElementById('marquee-track');
    const laserWipe = document.getElementById('laser-wipe');
    const hudFill = document.getElementById('hud-fill');
    const hudClock = document.getElementById('hud-clock');
    const acidGlow = document.getElementById('acid-glow');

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

    const WIPE_HALF = 0.2;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (hudFill) hudFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (hudClock) hudClock.textContent = clamped.toFixed(1).padStart(4, '0') + 's';

      // Continuous deterministic marquee scroll
      if (marqueeTrack) {
        const offset = (clamped * 85) % 480;
        marqueeTrack.style.transform = 'translate3d(' + (-offset).toFixed(1) + 'px,0,0)';
      }

      if (acidGlow) {
        const gy = 26 + Math.sin(clamped * 0.7) * 14;
        acidGlow.style.top = gy.toFixed(1) + '%';
      }

      // Kinetic Laser Wipe across every scene transition
      let wipePos = -125;
      for (let c = 0; c < cutTimes.length; c++) {
        const diff = clamped - cutTimes[c];
        if (Math.abs(diff) < WIPE_HALF) {
          const norm = (diff + WIPE_HALF) / (2 * WIPE_HALF); // 0 -> 1
          wipePos = -120 + norm * 240;
          break;
        }
      }
      if (laserWipe) {
        laserWipe.style.transform = 'translateX(' + wipePos.toFixed(1) + '%)';
      }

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
        const inP = easeOutExpo(clamp01(rel / 0.44));
        const shiftX = (1 - inP) * 54;
        const skew = (1 - inP) * -4;

        el.style.opacity = clamp01(inP * 1.5).toFixed(3);
        el.style.transform = 'translate3d(' + shiftX.toFixed(1) + 'px,0,0) skewX(' + skew.toFixed(2) + 'deg)';

        if (i >= 2 && i < 2 + numPages) {
          const cards = el.querySelectorAll('.acid-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutExpo(clamp01((rel - (0.1 + idx * 0.88)) / 0.45));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translate3d(' + ((1 - cP) * -46).toFixed(1) + 'px,0,0)';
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
