import { VideoSlideScript } from '../../video-script-generator';
import { VideoTemplateDefinition, TemplateRenderOptions } from './types';
import { calculateVideoDuration, paginateContentFragments, getTemplateStrings } from './index';
import { VI_GOOGLE_FONTS_SANS, VI_SANS_STACK, VI_MONO_STACK } from './fonts';

export const retroY2kCrtTemplate: VideoTemplateDefinition = {
  id: 'retro_y2k_crt',
  name: 'Retro Y2K CRT Broadcast',
  nameEn: 'Retro Y2K CRT Broadcast',
  tagline: 'Màn hình CRT xanh phosphor & hổ phách VHS hoài niệm, cực hợp tin AI, công nghệ & lịch sử thị trường',
  badge: '📺 Y2K CRT',
  category: 'Tech & Retro',
  previewColor: 'linear-gradient(135deg, #0A0F14 0%, #102422 55%, #38F9A6 100%)',
  accentColor: '#38F9A6',
  fontFamily: 'JetBrains Mono / Be Vietnam Pro',
  features: [
    'Thẩm mỹ màn hình CRT / VHS Y2K với chấm REC •, timecode & scanlines siêu nhẹ',
    'Màu xanh Phosphor Mint × Hổ phách VCR sắc nét, không làm mờ chữ tiếng Việt',
    'Chuyển cảnh CRT Horizontal Snap nhanh gọn giữ chân người xem',
  ],
  render: buildRetroY2kCrtHtml,
};

function buildRetroY2kCrtHtml(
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
            <div class="crt-card" data-idx="${fragIdx}">
              <div class="crt-card-head">
                <span class="crt-index">CH_${num}</span>
                <span class="crt-dots">▪ ▪ ▪</span>
              </div>
              <div class="crt-card-text">${frag}</div>
            </div>
          `;
        })
        .join('\n');

      return `
        <div class="scene scene-content" id="scene-content-${pageIdx}" data-page-index="${pageIdx}">
          <div class="content-wrap">
            <div class="meta-bar">
              <span class="mint-badge">${t.contentBadge}</span>
              <span class="amber-counter">TAPE ${String(pageIdx + 1).padStart(2, '0')}/${String(numPages).padStart(2, '0')}</span>
            </div>
            <h2 class="content-title">${script.contentSlides[0]?.title || t.contentTitleFallback}</h2>
            <div class="crt-list">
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
  <title>${headlineTitle || 'Retro Y2K CRT Broadcast'}</title>
  ${VI_GOOGLE_FONTS_SANS}
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }

    body {
      width: ${width}px;
      height: ${height}px;
      overflow: hidden;
      background-color: #0A0F14;
      color: #E8F7F2;
      font-family: ${VI_SANS_STACK};
      position: relative;
      user-select: none;
      -webkit-font-smoothing: antialiased;
    }

    .crt-glow {
      position: absolute;
      inset: 0;
      background:
        radial-gradient(circle at 50% 18%, rgba(56, 249, 166, 0.14) 0%, transparent 52%),
        radial-gradient(circle at 82% 85%, rgba(255, 184, 77, 0.1) 0%, transparent 48%);
      pointer-events: none;
      z-index: 1;
    }

    .scanlines {
      position: absolute;
      inset: 0;
      background: repeating-linear-gradient(
        0deg,
        rgba(255, 255, 255, 0.025) 0px,
        rgba(255, 255, 255, 0.025) 1px,
        transparent 1px,
        transparent 4px
      );
      pointer-events: none;
      z-index: 30;
    }

    .crt-frame {
      position: absolute;
      inset: 24px;
      border: 2px solid rgba(56, 249, 166, 0.28);
      border-radius: 20px;
      pointer-events: none;
      z-index: 25;
      box-shadow: inset 0 0 40px rgba(56, 249, 166, 0.06);
    }

    .top-hud {
      position: absolute;
      top: 46px;
      left: 48px;
      right: 48px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      z-index: 35;
    }

    .rec-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      color: #FF5D5D;
      letter-spacing: 0.08em;
    }

    .rec-dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #FF5D5D;
      box-shadow: 0 0 12px rgba(255, 93, 93, 0.85);
    }

    .play-status {
      color: #38F9A6;
      letter-spacing: 0.08em;
    }

    .scene {
      position: absolute;
      inset: 0;
      padding: 126px 50px 136px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      opacity: 0;
      visibility: hidden;
      z-index: 15;
      will-change: transform, opacity;
    }

    .mint-badge {
      display: inline-flex;
      align-items: center;
      padding: 7px 14px;
      background: #38F9A6;
      color: #06140F;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      align-self: flex-start;
      border-radius: 6px;
    }

    .intro-title {
      font-size: 54px;
      font-weight: 800;
      line-height: 1.2;
      letter-spacing: -0.015em;
      color: #E8F7F2;
      margin-top: 22px;
      text-shadow: 0 0 24px rgba(56, 249, 166, 0.22);
    }

    .intro-sub {
      font-size: 22px;
      font-weight: 500;
      line-height: 1.46;
      color: rgba(232, 247, 242, 0.78);
      margin-top: 20px;
      padding-left: 16px;
      border-left: 4px solid #FFB84D;
    }

    .headline-panel {
      background: rgba(16, 30, 34, 0.85);
      border: 2px solid rgba(56, 249, 166, 0.4);
      border-radius: 16px;
      padding: 36px 30px;
      box-shadow: 0 0 36px rgba(56, 249, 166, 0.12);
    }

    .headline-text {
      font-size: ${headlineSize};
      font-weight: 800;
      line-height: 1.22;
      letter-spacing: -0.01em;
      color: #FFFFFF;
      margin-top: 18px;
    }

    .headline-meta {
      margin-top: 26px;
      padding-top: 18px;
      border-top: 1px dashed rgba(56, 249, 166, 0.3);
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 600;
      color: #FFB84D;
    }

    .content-wrap {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .meta-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .amber-counter {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      color: #FFB84D;
      letter-spacing: 0.08em;
    }

    .content-title {
      font-size: 32px;
      font-weight: 800;
      line-height: 1.24;
      color: #38F9A6;
    }

    .crt-list {
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .crt-card {
      background: rgba(16, 28, 33, 0.9);
      border: 1px solid rgba(56, 249, 166, 0.36);
      border-left: 6px solid #38F9A6;
      border-radius: 12px;
      padding: 22px 24px;
      opacity: 0;
    }

    .crt-card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 10px;
    }

    .crt-index { color: #FFB84D; letter-spacing: 0.08em; }
    .crt-dots { color: rgba(56, 249, 166, 0.5); }

    .crt-card-text {
      font-size: 24px;
      font-weight: 500;
      line-height: 1.46;
      color: #E8F7F2;
    }

    .outro-box {
      border: 2px solid #38F9A6;
      background: rgba(10, 24, 22, 0.92);
      border-radius: 20px;
      padding: 44px 32px;
      text-align: center;
      box-shadow: 0 0 42px rgba(56, 249, 166, 0.16);
    }

    .outro-kicker {
      font-family: ${VI_MONO_STACK};
      font-size: 14px;
      font-weight: 700;
      color: #FFB84D;
      letter-spacing: 0.12em;
      text-transform: uppercase;
    }

    .outro-headline {
      font-size: 40px;
      font-weight: 800;
      line-height: 1.24;
      color: #FFFFFF;
      margin-top: 16px;
    }

    .outro-sub {
      font-size: 20px;
      font-weight: 500;
      line-height: 1.45;
      color: rgba(232, 247, 242, 0.78);
      margin-top: 14px;
    }

    .outro-btn {
      display: inline-block;
      margin-top: 28px;
      padding: 16px 36px;
      background: #38F9A6;
      color: #06140F;
      border-radius: 8px;
      font-family: ${VI_MONO_STACK};
      font-size: 16px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    .bottom-hud {
      position: absolute;
      bottom: 46px;
      left: 48px;
      right: 48px;
      z-index: 35;
    }

    .hud-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: ${VI_MONO_STACK};
      font-size: 13px;
      font-weight: 600;
      color: rgba(232, 247, 242, 0.72);
      margin-bottom: 10px;
    }

    .bar-bg {
      width: 100%;
      height: 5px;
      background: rgba(56, 249, 166, 0.16);
      border-radius: 4px;
      overflow: hidden;
    }

    .bar-fill {
      height: 100%;
      width: 0%;
      background: linear-gradient(90deg, #38F9A6, #FFB84D);
    }
  </style>
</head>
<body>
  <div class="crt-glow"></div>
  <div class="crt-frame"></div>
  <div class="scanlines"></div>

  <div class="top-hud">
    <span class="rec-pill"><span class="rec-dot" id="rec-dot"></span>REC</span>
    <span class="play-status">PLAY ▸ ${script.intro.categoryLabel || t.introCategoryFallback}</span>
  </div>

  <div class="scene" id="scene-intro">
    <span class="mint-badge">${t.introSpecialTag}</span>
    <h1 class="intro-title">${script.intro.mainTitle || ''}</h1>
    <p class="intro-sub">${script.intro.tagline || t.introTaglineFallback}</p>
  </div>

  <div class="scene" id="scene-headline">
    <div class="headline-panel">
      <span class="mint-badge">${t.headlineTag}</span>
      <h2 class="headline-text">${headlineTitle}</h2>
      <div class="headline-meta">
        <span>${t.headlineTimestamp}</span>
        <span>${t.headlineTimeFallback}</span>
      </div>
    </div>
  </div>

  ${contentScenesHtml}

  <div class="scene" id="scene-outro">
    <div class="outro-box">
      <div class="outro-kicker">${t.outroThanks}</div>
      <h2 class="outro-headline">${t.outroHeadline}</h2>
      <p class="outro-sub">${script.outro.ctaText || t.outroCtaFallback}</p>
      <div class="outro-btn">${t.outroBtn}</div>
    </div>
  </div>

  <div class="bottom-hud">
    <div class="hud-row">
      <span>${t.tickerRightText}</span>
      <span id="tc-label">TC 00:00:00</span>
    </div>
    <div class="bar-bg"><div class="bar-fill" id="bar-fill"></div></div>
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
    const barFill = document.getElementById('bar-fill');
    const tcLabel = document.getElementById('tc-label');
    const recDot = document.getElementById('rec-dot');

    const ranges = [[0, introEnd], [introEnd, contentStart]];
    for (let i = 0; i < numPages; i++) {
      ranges.push([contentStart + i * timePerPage, contentStart + (i + 1) * timePerPage]);
    }
    ranges.push([outroStart, DURATION]);

    function clamp01(v) { return Math.max(0, Math.min(1, v)); }
    function easeOutExpo(x) { return x === 1 ? 1 : 1 - Math.pow(2, -10 * x); }

    const OVERLAP = 0.28;

    window.seekTo = function(t) {
      const clamped = Math.max(0, Math.min(DURATION, t));
      if (barFill) barFill.style.width = ((clamped / DURATION) * 100).toFixed(2) + '%';
      if (recDot) recDot.style.opacity = Math.floor(clamped * 2) % 2 === 0 ? '1' : '0.35';
      if (tcLabel) {
        const totalFrames = Math.floor(clamped * 25);
        const f = String(totalFrames % 25).padStart(2, '0');
        const s = String(Math.floor(clamped) % 60).padStart(2, '0');
        const m = String(Math.floor(clamped / 60)).padStart(2, '0');
        tcLabel.textContent = 'TC ' + m + ':' + s + ':' + f;
      }

      for (let i = 0; i < allScenes.length; i++) {
        const el = allScenes[i];
        if (!el) continue;
        const r = ranges[i];
        const isFirst = i === 0;
        const isLast = i === allScenes.length - 1;
        const enterStart = isFirst ? r[0] : r[0] - OVERLAP * 0.35;
        const exitEnd = isLast ? r[1] : r[1] + OVERLAP * 0.35;

        if (clamped < enterStart || clamped > exitEnd) {
          el.style.opacity = '0';
          el.style.visibility = 'hidden';
          continue;
        }

        el.style.visibility = 'visible';
        const inP = easeOutExpo(clamp01((clamped - enterStart) / 0.34));
        const outP = isLast ? 0 : clamp01((clamped - (r[1] - OVERLAP * 0.35)) / (OVERLAP * 0.7));

        const enterX = isFirst ? 0 : (1 - inP) * 70;
        const exitX = -outP * 70;
        const scaleY = (0.94 + inP * 0.06) * (1 - outP * 0.08);

        el.style.opacity = clamp01(inP * (1 - outP)).toFixed(3);
        el.style.transform = 'translate3d(' + (enterX + exitX).toFixed(1) + 'px,0,0) scaleY(' + scaleY.toFixed(3) + ')';

        if (i >= 2 && i < 2 + numPages) {
          const pageRel = Math.max(0, clamped - r[0]);
          const cards = el.querySelectorAll('.crt-card');
          cards.forEach(function(card, idx) {
            const cP = easeOutExpo(clamp01((pageRel - (0.1 + idx * 0.78)) / 0.38));
            card.style.opacity = cP.toFixed(3);
            card.style.transform = 'translate3d(' + ((1 - cP) * -28).toFixed(1) + 'px,0,0)';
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
