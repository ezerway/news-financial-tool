import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';
import { VI_GOOGLE_FONTS_SERIF, VI_SANS_STACK, VI_MONO_STACK, VI_SERIF_WARM_STACK } from './fonts';

export const matchaQuietLuxuryTemplate: VideoTemplateDefinition = {
  id: 'matcha_quiet_luxury',
  name: 'Matcha Quiet Luxury',
  nameEn: 'Matcha Quiet Luxury',
  tagline: 'Tông xanh Matcha trầm × giấy ngà × đồng xước tinh tế, cực hợp nội dung tài chính cá nhân & đầu tư dài hạn',
  badge: '🍵 Quiet Luxury',
  category: 'Editorial & Minimal',
  previewColor: 'linear-gradient(135deg, #F3F5EC 0%, #E1E7D5 55%, #2D4030 100%)',
  accentColor: '#2D4030',
  fontFamily: 'Lora / Be Vietnam Pro / JetBrains Mono',
  features: [
    'Bảng màu Matcha & Espresso Quiet Luxury dịu mắt, độ tương phản cao trên mobile',
    'Chuyển cảnh Botanical Veil mềm mại (blur-to-sharp & float tinh tế)',
    'Thanh tiến trình mảnh mạ đồng (brushed brass) & bố cục tạp chí thoáng đãng',
  ],
  render: buildMatchaQuietLuxuryHtml,
};

function buildMatchaQuietLuxuryHtml(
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
            <div class="leaf-card" data-idx="${fragIdx}">
              <div class="leaf-num">${num}</div>
              <div class="leaf-body">
                <div class="leaf-line"></div>
                <div class="leaf-text">${frag}</div>
              </div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-wrap">
            <div class="meta-row">
              <span class="pill-tag">${t.contentBadge}</span>
              <span class="mono-step">${String(pageIdx + 1).padStart(2, '0')} / ${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="leaf-list">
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
  <title>${headlineTitle || 'Matcha Quiet Luxury'}</title>
  ${VI_GOOGLE_FONTS_SERIF}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #F3F5EC;
      color: #1A211B;
      font-family: ${VI_SANS_STACK};
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    .ambient-orb-1 {
      position: absolute;
      width: 520px;
      height: 520px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(45, 64, 48, 0.14) 0%, transparent 70%);
      top: -160px;
      right: -140px;
      pointer-events: none;
      z-index: 1;
    }

    .ambient-orb-2 {
      position: absolute;
      width: 460px;
      height: 460px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(197, 155, 95, 0.18) 0%, transparent 70%);
      bottom: -140px;
      left: -130px;
      pointer-events: none;
      z-index: 1;
    }

    .frame-line {
      position: absolute;
      inset: 26px;
      border: 1px solid rgba(45, 64, 48, 0.16);
      border-radius: 30px;
      pointer-events: none;
      z-index: 5;
    }

    .top-bar {
      position: absolute;
      top: 48px;
      left: 52px;
      right: 52px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 20;
    }

    .brand-mark {
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: ${VI_SERIF_WARM_STACK};
      font-size: 20px;
      font-weight: 700;
      color: #2D4030;
      letter-spacing: 0.01em;
    }

    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #C59B5F;
    }

    .issue-tag {
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 600;
      color: #4F6352;
      padding: 6px 14px;
      border-radius: 999px;
      border: 1px solid rgba(45, 64, 48, 0.18);
      background: rgba(255, 255, 255, 0.58);
      text-transform: uppercase;
      letter-spacing: 0.06em;
    }

    .scene {
      position: absolute;
      inset: 0;
      padding: 132px 54px 138px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      z-index: 10;
      will-change: transform, opacity, filter;
    }

    .pill-tag {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 16px;
      border-radius: 999px;
      background: #2D4030;
      color: #F3F5EC;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      align-self: flex-start;
    }

    .brass-rule {
      width: 72px;
      height: 3px;
      background: #C59B5F;
      border-radius: 99px;
      margin: 26px 0;
    }

    .intro-title {
      font-family: ${VI_SERIF_WARM_STACK};
      font-size: 52px;
      font-weight: 700;
      line-height: 1.22;
      letter-spacing: -0.01em;
      color: #1A211B;
    }

    .intro-sub {
      font-size: 22px;
      font-weight: 500;
      line-height: 1.48;
      color: #465448;
      margin-top: 18px;
      max-width: 94%;
    }

    .headline-box {
      background: rgba(255, 255, 255, 0.72);
      border: 1px solid rgba(45, 64, 48, 0.14);
      border-radius: 28px;
      padding: 40px 34px;
      box-shadow: 0 24px 50px rgba(26, 33, 27, 0.07);
    }

    .headline-text {
      font-family: ${VI_SERIF_WARM_STACK};
      font-size: ${headlineSize};
      font-weight: 700;
      line-height: 1.24;
      letter-spacing: -0.01em;
      color: #1A211B;
      margin-top: 18px;
    }

    .headline-foot {
      margin-top: 28px;
      padding-top: 20px;
      border-top: 1px solid rgba(45, 64, 48, 0.12);
      font-size: 18px;
      font-weight: 500;
      color: #4F6352;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 22px;
    }

    .meta-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .mono-step {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      color: #C59B5F;
      letter-spacing: 0.08em;
    }

    .content-title {
      font-family: ${VI_SERIF_WARM_STACK};
      font-size: 32px;
      font-weight: 700;
      line-height: 1.24;
      color: #2D4030;
    }

    .leaf-list {
      display: flex;
      flex-direction: column;
      gap: 20px;
      margin-top: 6px;
    }

    .leaf-card {
      background: rgba(255, 255, 255, 0.78);
      border: 1px solid rgba(45, 64, 48, 0.13);
      border-radius: 22px;
      padding: 26px 26px;
      display: flex;
      gap: 20px;
      align-items: flex-start;
      box-shadow: 0 14px 32px rgba(26, 33, 27, 0.05);
      opacity: 0;
    }

    .leaf-num {
      font-family: ${VI_SERIF_WARM_STACK};
      font-size: 30px;
      font-weight: 700;
      color: #C59B5F;
      line-height: 1.1;
      min-width: 44px;
    }

    .leaf-body {
      flex: 1;
    }

    .leaf-line {
      width: 32px;
      height: 2px;
      background: rgba(45, 64, 48, 0.25);
      margin-bottom: 10px;
    }

    .leaf-text {
      font-size: 24px;
      font-weight: 500;
      line-height: 1.48;
      color: #1A211B;
    }

    .outro-panel {
      background: #2D4030;
      color: #F3F5EC;
      border-radius: 32px;
      padding: 46px 36px;
      text-align: center;
      box-shadow: 0 28px 60px rgba(45, 64, 48, 0.25);
    }

    .outro-kicker {
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 700;
      color: #C59B5F;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .outro-headline {
      font-family: ${VI_SERIF_WARM_STACK};
      font-size: 40px;
      font-weight: 700;
      line-height: 1.24;
      color: #F3F5EC;
      margin-top: 18px;
    }

    .outro-sub {
      font-size: 20px;
      font-weight: 400;
      line-height: 1.45;
      color: rgba(243, 245, 236, 0.8);
      margin-top: 16px;
    }

    .outro-btn {
      display: inline-block;
      margin-top: 30px;
      padding: 16px 38px;
      border-radius: 999px;
      background: #C59B5F;
      color: #1A211B;
      font-family: ${VI_MONO_STACK};
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .footer-dock {
      position: absolute;
      bottom: 48px;
      left: 52px;
      right: 52px;
      z-index: 20;
    }

    .footer-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 600;
      color: #4F6352;
      margin-bottom: 12px;
    }

    .progress-track {
      width: 100%;
      height: 3px;
      border-radius: 999px;
      background: rgba(45, 64, 48, 0.14);
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #2D4030, #C59B5F);
    }
  </style>
</head>
<body>
  <div class="ambient-orb-1"></div>
  <div class="ambient-orb-2"></div>
  <div class="frame-line"></div>

  <div class="top-bar">
    <div class="brand-mark">
      <span class="brand-dot"></span>
      <span>${script.intro.categoryLabel || t.introCategoryFallback}</span>
    </div>
    <span class="issue-tag">${t.headlineTimestamp}</span>
  </div>

  <div class="scene" id="scene-intro">
    <span class="pill-tag">${t.introSpecialTag}</span>
    <div class="brass-rule"></div>
    <h1 class="intro-title">${script.intro.mainTitle || ''}</h1>
    <p class="intro-sub">${script.intro.tagline || t.introTaglineFallback}</p>
  </div>

  <div class="scene" id="scene-headline">
    <div class="headline-box">
      <span class="pill-tag">${t.headlineLatestBadge}</span>
      <h2 class="headline-text">${headlineTitle}</h2>
      <div class="headline-foot">
        <span>${t.headlineFooterText}</span>
        <span style="font-family: ${VI_MONO_STACK}; color: #C59B5F; font-weight: 700;">${t.headlineTimeFallback}</span>
      </div>
    </div>
  </div>

  ${contentScenesHtml}

  <div class="scene" id="scene-outro">
    <div class="outro-panel">
      <div class="outro-kicker">${t.outroThanks}</div>
      <h2 class="outro-headline">${t.outroHeadline}</h2>
      <p class="outro-sub">${script.outro.ctaText || t.outroCtaFallback}</p>
      <div class="outro-btn">${t.outroBtn}</div>
    </div>
  </div>

  <div class="footer-dock">
    <div class="footer-meta">
      <span>${t.tickerRightText}</span>
      <span id="time-label">00:00</span>
    </div>
    <div class="progress-track">
      <div class="progress-fill" id="progress-fill"></div>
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
    const progressFill = document.getElementById('progress-fill');
    const timeLabel = document.getElementById('time-label');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutQuart(x) { return 1 - Math.pow(1 - x, 4); }
    function easeInQuad(x) { return x * x; }

    const OVERLAP = 0.44;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (progressFill) progressFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (timeLabel) {
        const s = Math.floor(clamped);
        timeLabel.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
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
        const inP = easeOutQuart(clamp01((clamped - enterStart) / 0.58));
        const outP = isLast ? 0 : easeInQuad(clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.75)));

        const enterY = isFirst ? 0 : (1 - inP) * 34;
        const exitY = -outP * 26;
        const blur = (1 - inP) * 6 + outP * 5;
        const scale = (0.97 + inP * 0.03) * (1 - outP * 0.02);

        el.style.opacity = clamp01(inP * (1 - outP)).toFixed(3);
        el.style.transform = 'translate3d(0,' + (enterY + exitY).toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';
        el.style.filter = blur > 0.2 ? 'blur(' + blur.toFixed(1) + 'px)' : 'none';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.leaf-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutQuart(clamp01((pageRel - (0.14 + idx * 0.85)) / 0.5));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translate3d(0,' + ((1 - cP) * 26).toFixed(1) + 'px,0)';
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
