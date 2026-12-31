import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';
import { VI_GOOGLE_FONTS_SERIF, VI_SANS_STACK, VI_MONO_STACK, VI_SERIF_CINEMA_STACK } from './fonts';

export const paperCollageScrapbookTemplate: VideoTemplateDefinition = {
  id: 'paper_collage_scrapbook',
  name: 'Paper Collage Scrapbook',
  nameEn: 'Paper Collage Scrapbook',
  tagline: 'Phong cách cắt dán báo chí kiểu Vox / Johnny Harris với giấy Kraft, băng dính washi & bút dạ quang vàng',
  badge: '📎 Paper Collage',
  category: 'Explainer & Creative',
  previewColor: 'linear-gradient(135deg, #EFE9DC 0%, #E4DAC4 58%, #E63946 100%)',
  accentColor: '#E63946',
  fontFamily: 'Playfair Display / Be Vietnam Pro / JetBrains Mono',
  features: [
    'Nền giấy Kraft + lưới ô ly mờ, băng dính washi tape & thẻ dán nghiêng nhẹ',
    'Điểm nhấn đỏ bút lông, vàng dạ quang & con dấu xanh kiểu explainer viral',
    'Chuyển cảnh Paper Stamp Drop sống động & chữ tiếng Việt siêu rõ nét',
  ],
  render: buildPaperCollageScrapbookHtml,
};

function buildPaperCollageScrapbookHtml(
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
          const tilt = fragIdx % 2 === 0 ? '-1.1deg' : '1.1deg';
          const tapeColor = fragIdx % 2 === 0 ? 'rgba(244, 196, 48, 0.72)' : 'rgba(43, 89, 195, 0.35)';
          return `
            <div class="note-card" data-idx="${fragIdx}" data-tilt="${tilt}">
              <div class="washi-tape" style="background: ${tapeColor};"></div>
              <div class="note-head">
                <span class="stamp-num">#${num}</span>
                <span class="note-dot"></span>
              </div>
              <div class="note-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-wrap">
            <div class="meta-row">
              <span class="red-stamp">${t.contentBadge}</span>
              <span class="mono-page">P.${String(pageIdx + 1).padStart(2, '0')}/${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title"><span>${script.contentSlides[0]?.title || t.contentTitleFallback}</span></h2>
            <div class="note-list">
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
  <title>${headlineTitle || 'Paper Collage Scrapbook'}</title>
  ${VI_GOOGLE_FONTS_SERIF}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #EFE9DC;
      color: #191816;
      font-family: ${VI_SANS_STACK};
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    .grid-paper {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(rgba(25, 24, 22, 0.06) 1px, transparent 1px),
        linear-gradient(90deg, rgba(25, 24, 22, 0.06) 1px, transparent 1px);
      background-size: 36px 36px;
      pointer-events: none;
      z-index: 1;
    }

    .top-bar {
      position: absolute;
      top: 44px;
      left: 46px;
      right: 46px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      z-index: 25;
    }

    .clip-label {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: #191816;
      color: #EFE9DC;
      padding: 8px 16px;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      transform: rotate(-1.5deg);
      box-shadow: 4px 4px 0 rgba(230, 57, 70, 0.85);
    }

    .blue-stamp {
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 800;
      color: #2B59C3;
      border: 2.5px solid #2B59C3;
      padding: 5px 12px;
      border-radius: 6px;
      letter-spacing: 0.08em;
      transform: rotate(2deg);
    }

    .scene {
      position: absolute;
      inset: 0;
      padding: 128px 48px 132px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      z-index: 15;
      will-change: transform, opacity;
    }

    .red-stamp {
      display: inline-flex;
      align-items: center;
      background: #E63946;
      color: #FFFFFF;
      padding: 8px 16px;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      align-self: flex-start;
      box-shadow: 4px 4px 0 #191816;
    }

    .intro-sheet {
      position: relative;
      background: #FFFDF8;
      border: 3px solid #191816;
      padding: 44px 34px;
      box-shadow: 10px 10px 0 #191816;
      transform: rotate(-1deg);
    }

    .intro-tape {
      position: absolute;
      top: -16px;
      left: 50%;
      width: 140px;
      height: 30px;
      margin-left: -70px;
      background: rgba(244, 196, 48, 0.78);
      transform: rotate(2deg);
    }

    .intro-title {
      font-family: ${VI_SERIF_CINEMA_STACK};
      font-size: 50px;
      font-weight: 800;
      line-height: 1.22;
      letter-spacing: -0.01em;
      color: #191816;
      margin-top: 20px;
    }

    .intro-sub {
      font-size: 22px;
      font-weight: 500;
      line-height: 1.46;
      color: #3B3732;
      margin-top: 20px;
    }

    .headline-sheet {
      position: relative;
      background: #FFFDF8;
      border: 3px solid #191816;
      padding: 42px 32px;
      box-shadow: 10px 10px 0 #2B59C3;
      transform: rotate(0.8deg);
    }

    .headline-text {
      font-family: ${VI_SERIF_CINEMA_STACK};
      font-size: ${headlineSize};
      font-weight: 800;
      line-height: 1.24;
      color: #191816;
      margin-top: 18px;
    }

    .highlighter {
      background: linear-gradient(transparent 58%, rgba(244, 196, 48, 0.75) 58%);
      padding: 0 4px;
    }

    .headline-foot {
      margin-top: 26px;
      padding-top: 16px;
      border-top: 2px dashed rgba(25, 24, 22, 0.25);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      color: #2B59C3;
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

    .mono-page {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 800;
      color: #191816;
    }

    .content-title {
      font-family: ${VI_SERIF_CINEMA_STACK};
      font-size: 32px;
      font-weight: 800;
      line-height: 1.26;
      color: #191816;
    }

    .content-title span {
      background: linear-gradient(transparent 60%, rgba(244, 196, 48, 0.72) 60%);
      padding: 0 6px;
    }

    .note-list {
      display: flex;
      flex-direction: column;
      gap: 24px;
      margin-top: 8px;
    }

    .note-card {
      position: relative;
      background: #FFFDF8;
      border: 2.5px solid #191816;
      padding: 26px 26px 24px;
      box-shadow: 7px 7px 0 #191816;
      opacity: 0;
    }

    .washi-tape {
      position: absolute;
      top: -12px;
      right: 26px;
      width: 92px;
      height: 22px;
      transform: rotate(3deg);
    }

    .note-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
    }

    .stamp-num {
      font-family: ${VI_MONO_STACK};
      font-size: 15px;
      font-weight: 800;
      color: #E63946;
      letter-spacing: 0.06em;
    }

    .note-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #2B59C3;
    }

    .note-text {
      font-size: 24px;
      font-weight: 500;
      line-height: 1.46;
      color: #191816;
    }

    .outro-sheet {
      background: #191816;
      color: #EFE9DC;
      border: 3px solid #191816;
      padding: 46px 34px;
      text-align: center;
      box-shadow: 12px 12px 0 #E63946;
      transform: rotate(-0.8deg);
    }

    .outro-kicker {
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 800;
      color: #F4C430;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .outro-headline {
      font-family: ${VI_SERIF_CINEMA_STACK};
      font-size: 40px;
      font-weight: 800;
      line-height: 1.24;
      color: #FFFDF8;
      margin-top: 16px;
    }

    .outro-sub {
      font-size: 20px;
      font-weight: 500;
      line-height: 1.45;
      color: rgba(239, 233, 220, 0.84);
      margin-top: 14px;
    }

    .outro-btn {
      display: inline-block;
      margin-top: 28px;
      padding: 16px 38px;
      background: #F4C430;
      color: #191816;
      border: 2.5px solid #FFFDF8;
      font-family: ${VI_MONO_STACK};
      font-size: 15px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .bottom-bar {
      position: absolute;
      bottom: 42px;
      left: 46px;
      right: 46px;
      z-index: 25;
    }

    .bottom-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 700;
      color: #191816;
      margin-bottom: 10px;
    }

    .track-bg {
      width: 100%;
      height: 8px;
      background: rgba(25, 24, 22, 0.15);
      border: 1.5px solid #191816;
      overflow: hidden;
    }

    .track-fill {
      height: 100%;
      width: 0%;
      background: #E63946;
    }
  </style>
</head>
<body>
  <div class="grid-paper"></div>

  <div class="top-bar">
    <span class="clip-label">${script.intro.categoryLabel || t.introCategoryFallback}</span>
    <span class="blue-stamp">${t.headlineTimestamp}</span>
  </div>

  <div class="scene" id="scene-intro">
    <div class="intro-sheet">
      <div class="intro-tape"></div>
      <span class="red-stamp">${t.introSpecialTag}</span>
      <h1 class="intro-title">${script.intro.mainTitle || ''}</h1>
      <p class="intro-sub">${script.intro.tagline || t.introTaglineFallback}</p>
    </div>
  </div>

  <div class="scene" id="scene-headline">
    <div class="headline-sheet">
      <div class="intro-tape"></div>
      <span class="red-stamp">${t.headlineLatestBadge}</span>
      <h2 class="headline-text"><span class="highlighter">${headlineTitle}</span></h2>
      <div class="headline-foot">
        <span>${t.headlineFooterText}</span>
        <span>${t.headlineTimeFallback}</span>
      </div>
    </div>
  </div>

  ${contentScenesHtml}

  <div class="scene" id="scene-outro">
    <div class="outro-sheet">
      <div class="outro-kicker">${t.outroThanks}</div>
      <h2 class="outro-headline">${t.outroHeadline}</h2>
      <p class="outro-sub">${script.outro.ctaText || t.outroCtaFallback}</p>
      <div class="outro-btn">${t.outroBtn}</div>
    </div>
  </div>

  <div class="bottom-bar">
    <div class="bottom-meta">
      <span>${t.tickerRightText}</span>
      <span id="clip-time">00:00</span>
    </div>
    <div class="track-bg"><div class="track-fill" id="track-fill"></div></div>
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
    const trackFill = document.getElementById('track-fill');
    const clipTime = document.getElementById('clip-time');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutBack(x) {
      const c1 = 1.4;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    }
    function easeInQuad(x) { return x * x; }

    const OVERLAP = 0.36;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (trackFill) trackFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (clipTime) {
        const s = Math.floor(clamped);
        clipTime.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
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
        const inRaw = clamp01((clamped - enterStart) / 0.46);
        const inP = easeOutBack(inRaw);
        const outP = isLast ? 0 : easeInQuad(clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.72)));

        const enterY = isFirst ? 0 : (1 - inRaw) * 44;
        const exitY = -outP * 32;
        const scale = (0.9 + inP * 0.1) * (1 - outP * 0.04);

        el.style.opacity = clamp01(inRaw * 2 * (1 - outP)).toFixed(3);
        el.style.transform = 'translate3d(0,' + (enterY + exitY).toFixed(1) + 'px,0) scale(' + scale.toFixed(3) + ')';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.note-card');
          cards.forEach(function(card, idx) {
            const cRaw = clamp01((pageRel - (0.12 + idx * 0.85)) / 0.45);
            const cP = easeOutBack(cRaw);
            const tilt = card.getAttribute('data-tilt') || '0deg';
            card.style.opacity = clamp01(cRaw * 2).toFixed(3);
            card.style.transform = 'translate3d(0,' + ((1 - cRaw) * 30).toFixed(1) + 'px,0) rotate(' + tilt + ') scale(' + (0.92 + cP * 0.08).toFixed(3) + ')';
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
