import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import db, { getFbPostImageAspect, logActivity } from '@/lib/db';
import { formatDateDDMMYYYY } from '@/lib/date';
import {
  CommoditySnapshot,
  CommodityType,
  LatestPricesPayload,
  buildCommoditySnapshot,
  fetchLatestMarketRates,
  fmtNum,
} from './market-rates';
import { NewsArticle } from '@/types';

export type PostImageAspect = '4:5' | '1:1';

export function getPostImagesDir(): string {
  const dir = path.join(process.cwd(), 'storage', 'post-images');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getDimensions(aspect?: PostImageAspect): { width: number; height: number } {
  const resolved = aspect || getFbPostImageAspect();
  return resolved === '1:1'
    ? { width: 1080, height: 1080 }
    : { width: 1080, height: 1350 };
}

function renderDiffBadgeHtml(diff: unknown): string {
  if (typeof diff !== 'number' || diff === 0) {
    return '<span class="diff diff-flat">Đi ngang</span>';
  }
  if (diff > 0) {
    return `<span class="diff diff-up">▲ +${escapeHtml(diff.toLocaleString('vi-VN'))}</span>`;
  }
  return `<span class="diff diff-down">▼ ${escapeHtml(diff.toLocaleString('vi-VN'))}</span>`;
}

async function renderHtmlToPng(
  html: string,
  outputAbsPath: string,
  width: number,
  height: number
): Promise<void> {
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load', timeout: 15000 });
    await page.waitForTimeout(150);
    await page.screenshot({
      path: outputAbsPath,
      type: 'png',
      fullPage: false,
    });
    await context.close();
  } finally {
    await browser.close();
  }
}

interface CommodityHighlightKpi {
  label: string;
  value: string;
  diff: unknown;
  unitHint?: string;
}

function extractTopCommodityKpis(
  commodity: CommodityType,
  marketData?: LatestPricesPayload | null,
  snapshot?: CommoditySnapshot | null
): {
  kpis: CommodityHighlightKpi[];
  unit: string;
  trendDirection: 'up' | 'down' | 'flat';
} {
  if (commodity === 'gold') {
    const items = marketData?.gold?.items || [];
    const kpis: CommodityHighlightKpi[] = items.slice(0, 2).map((r: Record<string, unknown>, idx) => {
      const rawName = String(r.tensp || r.masp || (idx === 0 ? 'Vàng SJC' : 'Vàng 24K'));
      const shortName = rawName.length > 22 ? rawName.slice(0, 21).trimEnd() + '…' : rawName;
      return {
        label: shortName,
        value: fmtNum(r.giaban),
        diff: r.giaban_diff,
        unitHint: 'Bán ra',
      };
    });
    const firstDiff = items[0]?.giaban_diff;
    const trendDirection =
      typeof firstDiff === 'number' && firstDiff > 0
        ? 'up'
        : typeof firstDiff === 'number' && firstDiff < 0
          ? 'down'
          : 'flat';
    return {
      kpis,
      unit: marketData?.gold?.unit || snapshot?.unit || 'nghìn đồng/lượng',
      trendDirection,
    };
  }

  if (commodity === 'oil') {
    const items = marketData?.oil?.items || [];
    // Pick top 2 representative fuel items (e.g., RON 95 + E5 RON 92 or first 2)
    const ron95 = items.find((i: Record<string, unknown>) => /ron\s*95/i.test(String(i.title || ''))) || items[0];
    const e5OrDiesel =
      items.find((i: Record<string, unknown>) => /e5|92/i.test(String(i.title || ''))) ||
      items.find((i: Record<string, unknown>) => i !== ron95);
    const chosen = [ron95, e5OrDiesel].filter(Boolean) as Record<string, unknown>[];

    const kpis: CommodityHighlightKpi[] = chosen.map((r) => ({
      label: String(r.title || 'Xăng dầu'),
      value: `${fmtNum(r.zone1_price)}đ`,
      diff: r.zone1_price_diff,
      unitHint: 'Vùng 1',
    }));
    const firstDiff = chosen[0]?.zone1_price_diff;
    const trendDirection =
      typeof firstDiff === 'number' && firstDiff > 0
        ? 'up'
        : typeof firstDiff === 'number' && firstDiff < 0
          ? 'down'
          : 'flat';
    return {
      kpis,
      unit: marketData?.oil?.unit || snapshot?.unit || 'đồng/lít',
      trendDirection,
    };
  }

  const hanoi = marketData?.gas?.highlights?.hanoi;
  const hcm = marketData?.gas?.highlights?.hcm;
  const rawList = [hanoi, hcm].filter(Boolean);
  const chosen = (rawList.length > 0 ? rawList : (marketData?.gas?.items || []).slice(0, 2)) as Record<string, unknown>[];
  const kpis: CommodityHighlightKpi[] = chosen.slice(0, 2).map((r) => ({
    label: String(r.title || 'Gas 12kg'),
    value: `${fmtNum(r.type_1_price)}đ`,
    diff: r.type_1_price_diff,
    unitHint: 'Bình 12kg',
  }));
  const firstDiff = chosen[0]?.type_1_price_diff;
  const trendDirection =
    typeof firstDiff === 'number' && firstDiff > 0
      ? 'up'
      : typeof firstDiff === 'number' && firstDiff < 0
        ? 'down'
        : 'flat';
  return {
    kpis,
    unit: marketData?.gas?.unit || snapshot?.unit || 'đồng/bình',
    trendDirection,
  };
}

/**
 * Rich editorial SVG artwork for Gold, Oil, and Gas hero visual stage.
 */
function buildCommodityIllustrationSvg(
  commodity: CommodityType,
  trendDirection: 'up' | 'down' | 'flat'
): string {
  const wavePath =
    trendDirection === 'down'
      ? 'M 40 210 Q 170 190 290 245 T 550 285 T 820 355 T 940 385'
      : 'M 40 375 Q 170 350 290 290 T 550 235 T 800 150 T 940 110';

  if (commodity === 'gold') {
    return `
    <svg viewBox="0 0 960 560" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="goldGlow" cx="50%" cy="48%" r="50%">
          <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.42"/>
          <stop offset="55%" stop-color="#d97706" stop-opacity="0.12"/>
          <stop offset="100%" stop-color="#090d16" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="barTop" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef08a"/>
          <stop offset="45%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="barFront" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#d97706"/>
          <stop offset="50%" stop-color="#fbbf24"/>
          <stop offset="100%" stop-color="#92400e"/>
        </linearGradient>
        <linearGradient id="barSide" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#92400e"/>
          <stop offset="100%" stop-color="#451a03"/>
        </linearGradient>
        <linearGradient id="coinFace" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#fef9c3"/>
          <stop offset="50%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="waveLine" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.15"/>
          <stop offset="50%" stop-color="#fde047" stop-opacity="0.85"/>
          <stop offset="100%" stop-color="#fef08a" stop-opacity="1"/>
        </linearGradient>
        <linearGradient id="waveFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </linearGradient>
      </defs>

      <!-- Ambient golden halo -->
      <ellipse cx="480" cy="290" rx="410" ry="240" fill="url(#goldGlow)" />

      <!-- Background decorative market grid & candlesticks -->
      <g opacity="0.28">
        <line x1="60" y1="120" x2="900" y2="120" stroke="#f59e0b" stroke-width="1" stroke-dasharray="6 10"/>
        <line x1="60" y1="240" x2="900" y2="240" stroke="#f59e0b" stroke-width="1" stroke-dasharray="6 10"/>
        <line x1="60" y1="360" x2="900" y2="360" stroke="#f59e0b" stroke-width="1" stroke-dasharray="6 10"/>
        <rect x="115" y="290" width="16" height="80" rx="4" fill="#fbbf24"/>
        <rect x="175" y="255" width="16" height="105" rx="4" fill="#fbbf24"/>
        <rect x="235" y="220" width="16" height="95" rx="4" fill="#f59e0b"/>
        <rect x="730" y="160" width="16" height="110" rx="4" fill="#fbbf24"/>
        <rect x="790" y="130" width="16" height="130" rx="4" fill="#fde047"/>
        <rect x="850" y="105" width="16" height="120" rx="4" fill="#fbbf24"/>
      </g>

      <!-- Trend curve -->
      <path d="${wavePath} L 940 500 L 40 500 Z" fill="url(#waveFill)" />
      <path d="${wavePath}" fill="none" stroke="url(#waveLine)" stroke-width="6" stroke-linecap="round"/>

      <!-- Soft floor shadow -->
      <ellipse cx="475" cy="458" rx="300" ry="34" fill="#000000" opacity="0.55"/>

      <!-- Bottom Left Gold Bullion Bar -->
      <g transform="translate(185, 315)">
        <polygon points="36,0 244,0 280,76 0,76" fill="url(#barTop)"/>
        <polygon points="0,76 280,76 266,118 14,118" fill="url(#barFront)"/>
        <polygon points="280,76 296,52 256,0 244,0" fill="url(#barSide)" opacity="0.7"/>
        <line x1="48" y1="14" x2="232" y2="14" stroke="#fef9c3" stroke-width="3" opacity="0.75" stroke-linecap="round"/>
        <text x="140" y="51" text-anchor="middle" fill="#78350f" font-size="22" font-weight="900" letter-spacing="3">999.9</text>
      </g>

      <!-- Bottom Right Gold Bullion Bar -->
      <g transform="translate(485, 315)">
        <polygon points="36,0 244,0 280,76 0,76" fill="url(#barTop)"/>
        <polygon points="0,76 280,76 266,118 14,118" fill="url(#barFront)"/>
        <line x1="48" y1="14" x2="232" y2="14" stroke="#fef9c3" stroke-width="3" opacity="0.75" stroke-linecap="round"/>
        <text x="140" y="51" text-anchor="middle" fill="#78350f" font-size="22" font-weight="900" letter-spacing="3">FINE GOLD</text>
      </g>

      <!-- Top Center Hero Gold Bullion Bar -->
      <g transform="translate(335, 200)">
        <polygon points="38,0 252,0 290,82 0,82" fill="url(#barTop)"/>
        <polygon points="0,82 290,82 276,128 14,128" fill="url(#barFront)"/>
        <line x1="50" y1="15" x2="240" y2="15" stroke="#ffffff" stroke-width="4" opacity="0.85" stroke-linecap="round"/>
        <text x="145" y="47" text-anchor="middle" fill="#78350f" font-size="18" font-weight="900" letter-spacing="3">SJC • 24K</text>
        <text x="145" y="70" text-anchor="middle" fill="#92400e" font-size="15" font-weight="800" letter-spacing="2">999.9 AU</text>
      </g>

      <!-- Gleaming Gold Coin Floating Upper-Right -->
      <g transform="translate(690, 155)">
        <circle cx="0" cy="0" r="68" fill="#92400e"/>
        <circle cx="-5" cy="-4" r="66" fill="url(#coinFace)" stroke="#fef08a" stroke-width="4"/>
        <circle cx="-5" cy="-4" r="52" fill="none" stroke="#92400e" stroke-width="2" stroke-dasharray="4 4" opacity="0.65"/>
        <text x="-5" y="8" text-anchor="middle" fill="#78350f" font-size="34" font-weight="900">AU</text>
      </g>

      <!-- Sparkle stars -->
      <g fill="#fef9c3">
        <path d="M 275 165 L 281 183 L 299 189 L 281 195 L 275 213 L 269 195 L 251 189 L 269 183 Z" opacity="0.9"/>
        <path d="M 605 112 L 609 124 L 621 128 L 609 132 L 605 144 L 601 132 L 589 128 L 601 124 Z" opacity="0.85"/>
        <circle cx="200" cy="240" r="4" opacity="0.65"/>
        <circle cx="780" cy="255" r="5" opacity="0.7"/>
        <circle cx="485" cy="128" r="3.5" opacity="0.6"/>
      </g>
    </svg>`;
  }

  if (commodity === 'oil') {
    return `
    <svg viewBox="0 0 960 560" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="oilGlow" cx="50%" cy="48%" r="50%">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.38"/>
          <stop offset="55%" stop-color="#0ea5e9" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="#07111a" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="dropGrad" x1="25%" y1="10%" x2="80%" y2="95%">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="45%" stop-color="#f59e0b"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="pumpBody" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1e293b"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="screenGlow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#34d399"/>
          <stop offset="100%" stop-color="#059669"/>
        </linearGradient>
        <linearGradient id="oilWave" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.2"/>
          <stop offset="50%" stop-color="#34d399" stop-opacity="0.9"/>
          <stop offset="100%" stop-color="#fbbf24" stop-opacity="1"/>
        </linearGradient>
      </defs>

      <!-- Ambient energy glow -->
      <ellipse cx="480" cy="285" rx="420" ry="240" fill="url(#oilGlow)" />

      <!-- Orbital gauge rings -->
      <circle cx="480" cy="280" r="225" fill="none" stroke="#34d399" stroke-width="1.5" stroke-dasharray="10 12" opacity="0.28"/>
      <circle cx="480" cy="280" r="175" fill="none" stroke="#38bdf8" stroke-width="1" opacity="0.22"/>

      <!-- Energy trend wave -->
      <path d="${wavePath}" fill="none" stroke="url(#oilWave)" stroke-width="6" stroke-linecap="round"/>

      <!-- Floor shadow -->
      <ellipse cx="475" cy="462" rx="285" ry="30" fill="#000000" opacity="0.55"/>

      <!-- Stylized Modern Fuel Dispenser (Left-Center) -->
      <g transform="translate(275, 118)">
        <rect x="0" y="0" width="215" height="330" rx="26" fill="url(#pumpBody)" stroke="#34d399" stroke-width="3"/>
        <rect x="-18" y="316" width="251" height="24" rx="10" fill="#0f172a" stroke="#34d399" stroke-width="2.5"/>
        <!-- Digital screen -->
        <rect x="24" y="30" width="167" height="104" rx="14" fill="#064e3b" stroke="#34d399" stroke-width="2"/>
        <rect x="38" y="48" width="90" height="16" rx="6" fill="url(#screenGlow)" opacity="0.9"/>
        <rect x="38" y="76" width="138" height="22" rx="6" fill="#a7f3d0" opacity="0.85"/>
        <rect x="38" y="108" width="66" height="10" rx="5" fill="#34d399" opacity="0.55"/>
        <!-- Accent stripe -->
        <rect x="24" y="162" width="167" height="12" rx="6" fill="#f59e0b"/>
        <!-- Badge inside dispenser -->
        <text x="108" y="232" text-anchor="middle" fill="#34d399" font-size="26" font-weight="900" letter-spacing="2">RON 95</text>
        <text x="108" y="264" text-anchor="middle" fill="#94a3b8" font-size="16" font-weight="700" letter-spacing="2">PETROLIMEX</text>
        <!-- Curved fuel hose -->
        <path d="M 215 110 C 280 110 290 190 270 250 C 256 290 288 308 312 270 C 330 240 315 160 286 132" fill="none" stroke="#34d399" stroke-width="11" stroke-linecap="round"/>
      </g>

      <!-- Hero Golden-Amber Oil Drop (Right-Center) -->
      <g transform="translate(625, 130)">
        <path d="M 0 0 C 0 0 118 135 118 220 C 118 286 65 336 0 336 C -65 336 -118 286 -118 220 C -118 135 0 0 0 0 Z" fill="url(#dropGrad)" stroke="#fef08a" stroke-width="3.5"/>
        <!-- Gloss highlight -->
        <path d="M -42 150 C -64 190 -64 242 -36 274" fill="none" stroke="#fef9c3" stroke-width="10" stroke-linecap="round" opacity="0.72"/>
        <circle cx="-48" cy="124" r="7" fill="#fef9c3" opacity="0.8"/>
      </g>

      <!-- Floating sparkles -->
      <g fill="#6ee7b7">
        <circle cx="195" cy="180" r="6" opacity="0.7"/>
        <circle cx="775" cy="165" r="5" opacity="0.75"/>
        <circle cx="790" cy="340" r="4" opacity="0.5"/>
      </g>
    </svg>`;
  }

  // Gas illustration
  return `
  <svg viewBox="0 0 960 560" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <radialGradient id="gasGlow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fb923c" stop-opacity="0.4"/>
        <stop offset="100%" stop-color="#120d0a" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="flameOuter" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#fde047"/>
        <stop offset="55%" stop-color="#f97316"/>
        <stop offset="100%" stop-color="#dc2626"/>
      </linearGradient>
      <linearGradient id="flameInner" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#e0f2fe"/>
        <stop offset="100%" stop-color="#38bdf8"/>
      </linearGradient>
    </defs>
    <ellipse cx="480" cy="280" rx="380" ry="230" fill="url(#gasGlow)"/>
    <path d="M 480 65 C 585 185 630 265 630 345 C 630 430 565 495 480 495 C 395 495 330 430 330 345 C 330 265 375 185 480 65 Z" fill="url(#flameOuter)"/>
    <path d="M 480 215 C 535 285 555 335 555 385 C 555 435 522 470 480 470 C 438 470 405 435 405 385 C 405 335 425 285 480 215 Z" fill="url(#flameInner)"/>
  </svg>`;
}

function buildCommodityInfographicHtml(params: {
  commodity: CommodityType;
  displayDate: string;
  unit: string;
  kpis: CommodityHighlightKpi[];
  trendDirection: 'up' | 'down' | 'flat';
  pageUrl: string;
  width: number;
  height: number;
}): string {
  const { commodity, displayDate, unit, kpis, trendDirection, pageUrl, width, height } = params;
  const isCompact = height <= 1080;

  const theme =
    commodity === 'gold'
      ? {
          bg1: '#090d16',
          bg2: '#171c2b',
          accent: '#f5b83d',
          accentSoft: 'rgba(245, 184, 61, 0.14)',
          accentBorder: 'rgba(245, 184, 61, 0.38)',
          title: 'GIÁ VÀNG HÔM NAY',
          kicker: 'GOLD MARKET • VIETNAM',
        }
      : commodity === 'oil'
        ? {
            bg1: '#07111a',
            bg2: '#0f2233',
            accent: '#34d399',
            accentSoft: 'rgba(52, 211, 153, 0.14)',
            accentBorder: 'rgba(52, 211, 153, 0.38)',
            title: 'GIÁ XĂNG DẦU HÔM NAY',
            kicker: 'FUEL & ENERGY • PETROLIMEX',
          }
        : {
            bg1: '#120d0a',
            bg2: '#241812',
            accent: '#fb923c',
            accentSoft: 'rgba(251, 146, 60, 0.14)',
            accentBorder: 'rgba(251, 146, 60, 0.38)',
            title: 'GIÁ GAS HÔM NAY',
            kicker: 'LPG GAS • VIETNAM',
          };

  const illustrationSvg = buildCommodityIllustrationSvg(commodity, trendDirection);

  const kpiCardsHtml = kpis
    .slice(0, 2)
    .map(
      (k) => `
      <div class="kpi-card">
        <div class="kpi-top">
          <span class="kpi-label">${escapeHtml(k.label)}</span>
          ${k.unitHint ? `<span class="kpi-hint">${escapeHtml(k.unitHint)}</span>` : ''}
        </div>
        <div class="kpi-bottom">
          <span class="kpi-value">${escapeHtml(k.value)}</span>
          ${renderDiffBadgeHtml(k.diff)}
        </div>
      </div>
    `
    )
    .join('');

  const shortUrl = pageUrl.replace(/^https?:\/\//i, '');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    background: radial-gradient(circle at 50% 34%, ${theme.accentSoft} 0%, transparent 55%),
                linear-gradient(160deg, ${theme.bg1} 0%, ${theme.bg2} 100%);
    color: #f8fafc;
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    padding: ${isCompact ? '42px 50px' : '52px 54px'};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px);
    background-size: 56px 56px;
    pointer-events: none;
  }
  .top-bar {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-mark {
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: ${theme.accent};
    color: #090d16;
    font-weight: 900;
    font-size: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .brand-name {
    font-size: 24px;
    font-weight: 900;
    letter-spacing: 2px;
  }
  .date-pill {
    padding: 11px 22px;
    border-radius: 999px;
    background: ${theme.accentSoft};
    border: 1.5px solid ${theme.accentBorder};
    color: ${theme.accent};
    font-size: 20px;
    font-weight: 800;
  }
  .visual-stage {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: ${isCompact ? '420px' : '600px'};
    margin: ${isCompact ? '14px 0' : '22px 0'};
    border-radius: 32px;
    background: rgba(15, 23, 42, 0.42);
    border: 1.5px solid rgba(255, 255, 255, 0.08);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    padding: 14px;
  }
  .bottom-content {
    position: relative;
    z-index: 2;
  }
  .kicker {
    font-size: 16px;
    font-weight: 800;
    letter-spacing: 2.2px;
    color: ${theme.accent};
    margin-bottom: 8px;
  }
  .title-row {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: ${isCompact ? '18px' : '24px'};
  }
  .title {
    font-size: ${isCompact ? '52px' : '62px'};
    font-weight: 900;
    line-height: 1.05;
    letter-spacing: -1.2px;
    color: #ffffff;
  }
  .unit-pill {
    padding: 8px 14px;
    border-radius: 10px;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.12);
    font-size: 15px;
    font-weight: 700;
    color: #cbd5e1;
    white-space: nowrap;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(${Math.max(1, Math.min(kpis.length, 2))}, 1fr);
    gap: 18px;
  }
  .kpi-card {
    background: rgba(15, 23, 42, 0.8);
    border: 1.5px solid ${theme.accentBorder};
    border-radius: 22px;
    padding: ${isCompact ? '20px 24px' : '24px 28px'};
  }
  .kpi-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 10px;
  }
  .kpi-label {
    font-size: 20px;
    font-weight: 700;
    color: #cbd5e1;
  }
  .kpi-hint {
    font-size: 14px;
    font-weight: 700;
    color: #94a3b8;
    text-transform: uppercase;
    letter-spacing: 0.8px;
  }
  .kpi-bottom {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 12px;
  }
  .kpi-value {
    font-size: ${isCompact ? '40px' : '46px'};
    font-weight: 900;
    color: ${theme.accent};
    font-variant-numeric: tabular-nums;
    letter-spacing: -1px;
  }
  .diff {
    font-size: 18px;
    font-weight: 800;
    padding: 5px 12px;
    border-radius: 9px;
    white-space: nowrap;
  }
  .diff-up {
    background: rgba(16, 185, 129, 0.2);
    color: #34d399;
  }
  .diff-down {
    background: rgba(244, 63, 94, 0.2);
    color: #fb7185;
  }
  .diff-flat {
    background: rgba(148, 163, 184, 0.16);
    color: #cbd5e1;
  }
  .footer {
    position: relative;
    z-index: 2;
    margin-top: ${isCompact ? '18px' : '22px'};
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 17px;
    color: #94a3b8;
    font-weight: 600;
  }
  .footer-url {
    color: #e2e8f0;
    font-weight: 700;
  }
</style>
</head>
<body>
  <div class="frame">
    <div class="grid-overlay"></div>

    <div class="top-bar">
      <div class="brand">
        <div class="brand-mark">FN</div>
        <div class="brand-name">FINANCIAL NEWS</div>
      </div>
      <div class="date-pill">${escapeHtml(displayDate)}</div>
    </div>

    <div class="visual-stage">
      ${illustrationSvg}
    </div>

    <div class="bottom-content">
      <div class="kicker">${theme.kicker}</div>
      <div class="title-row">
        <div class="title">${theme.title}</div>
        <div class="unit-pill">${escapeHtml(unit)}</div>
      </div>
      <div class="kpi-grid">
        ${kpiCardsHtml}
      </div>
      <div class="footer">
        <span>Xem bảng giá đầy đủ tại bình luận</span>
        <span class="footer-url">${escapeHtml(shortUrl)}</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generate a visual-first, low-text branded Infographic PNG for Gold / Oil / Gas daily briefings.
 */
export async function generateCommodityPostImage(options: {
  postId: string;
  commodity: CommodityType;
  marketData?: LatestPricesPayload | null;
  snapshot?: CommoditySnapshot | null;
  displayDate?: string;
  aspect?: PostImageAspect;
}): Promise<string> {
  const { width, height } = getDimensions(options.aspect);
  const marketData = options.marketData ?? (await fetchLatestMarketRates({ forceRefresh: false }));
  const snapshot =
    options.snapshot ?? (marketData ? buildCommoditySnapshot(options.commodity, marketData, 'vi') : null);
  const displayDate = options.displayDate || formatDateDDMMYYYY(new Date());

  const { kpis, unit, trendDirection } = extractTopCommodityKpis(
    options.commodity,
    marketData,
    snapshot
  );

  if (kpis.length === 0) {
    throw new Error(`Không có dữ liệu bảng giá để tạo ảnh Infographic cho ${options.commodity}`);
  }

  const pageUrl =
    snapshot?.pageUrl ||
    `${(process.env.FINANCIAL_NEWS_SITE_URL || 'https://financial-news.ezerway.com').replace(/\/$/, '')}/${options.commodity}/`;

  const html = buildCommodityInfographicHtml({
    commodity: options.commodity,
    displayDate,
    unit,
    kpis,
    trendDirection,
    pageUrl,
    width,
    height,
  });

  const dir = getPostImagesDir();
  const filename = `card_${options.commodity}_${options.postId}_${Date.now()}.png`;
  const absPath = path.join(dir, filename);

  await renderHtmlToPng(html, absPath, width, height);

  const relPath = `storage/post-images/${filename}`;
  logActivity(
    'SUCCESS',
    'POST_IMAGE',
    `Đã tạo ảnh Infographic [${options.commodity.toUpperCase()}] (${width}x${height}) cho bài viết ${options.postId}: ${relPath}`
  );
  return relPath;
}

type NewsIllustrationTheme =
  | 'stocks'
  | 'banking'
  | 'crypto_tech'
  | 'realestate'
  | 'global_trade'
  | 'commodity'
  | 'breaking';

function detectNewsIllustrationTheme(text: string): NewsIllustrationTheme {
  const lower = (text || '').toLowerCase();
  if (/(chứng khoán|vn-index|cổ phiếu|hose|hnx|nasdaq|s&p|dow jones|khối ngoại|thanh khoản|stock|shares|equity|ipo|nhà đầu tư)/i.test(lower)) {
    return 'stocks';
  }
  if (/(giá vàng|vàng sjc|vàng 24k|xăng dầu|dầu thô|brent|wti|petrolimex|gold|crude oil|energy)/i.test(lower)) {
    return 'commodity';
  }
  if (/(ngân hàng|lãi suất|\bfed\b|tỷ giá|\busd\b|lạm phát|\bgdp\b|tiền tệ|tín dụng|bank|central bank|interest rate|inflation|economy)/i.test(lower)) {
    return 'banking';
  }
  if (/(bitcoin|\bbtc\b|\beth\b|crypto|tiền mã hóa|blockchain|\bai\b|trí tuệ nhân tạo|công nghệ|bán dẫn|chip|nvidia|apple|openai|tech)/i.test(lower)) {
    return 'crypto_tech';
  }
  if (/(bất động sản|chung cư|nhà đất|đất đai|đô thị|dự án nhà|real estate|housing|property|mortgage)/i.test(lower)) {
    return 'realestate';
  }
  if (/(xuất khẩu|nhập khẩu|thuế quan|thương mại|tariff|trade|global|quốc tế|hải quan|vận tải biển|chuỗi cung ứng)/i.test(lower)) {
    return 'global_trade';
  }
  return 'breaking';
}

function buildNewsIllustrationSvg(theme: NewsIllustrationTheme): {
  svg: string;
  accent: string;
  accentSoft: string;
  bg1: string;
  bg2: string;
} {
  switch (theme) {
    case 'stocks':
      return {
        accent: '#38bdf8',
        accentSoft: 'rgba(56, 189, 248, 0.16)',
        bg1: '#060c18',
        bg2: '#0d1b33',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="stGlow" cx="55%" cy="45%" r="52%">
              <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.34"/>
              <stop offset="60%" stop-color="#10b981" stop-opacity="0.14"/>
              <stop offset="100%" stop-color="#060c18" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="stArea" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#34d399" stop-opacity="0.45"/>
              <stop offset="100%" stop-color="#34d399" stop-opacity="0"/>
            </linearGradient>
            <linearGradient id="stLine" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="60%" stop-color="#34d399"/>
              <stop offset="100%" stop-color="#a7f3d0"/>
            </linearGradient>
          </defs>
          <ellipse cx="500" cy="290" rx="430" ry="250" fill="url(#stGlow)"/>
          <!-- Subtle chart grid -->
          <g stroke="#38bdf8" stroke-opacity="0.16" stroke-width="1.5">
            <line x1="70" y1="120" x2="890" y2="120"/>
            <line x1="70" y1="220" x2="890" y2="220"/>
            <line x1="70" y1="320" x2="890" y2="320"/>
            <line x1="70" y1="420" x2="890" y2="420"/>
            <line x1="70" y1="500" x2="890" y2="500"/>
          </g>
          <!-- Candlestick series -->
          <g>
            <line x1="150" y1="350" x2="150" y2="475" stroke="#38bdf8" stroke-width="4"/>
            <rect x="132" y="380" width="36" height="68" rx="7" fill="#38bdf8" opacity="0.85"/>

            <line x1="250" y1="300" x2="250" y2="445" stroke="#34d399" stroke-width="4"/>
            <rect x="232" y="325" width="36" height="88" rx="7" fill="#34d399"/>

            <line x1="350" y1="310" x2="350" y2="430" stroke="#fb7185" stroke-width="4"/>
            <rect x="332" y="335" width="36" height="64" rx="7" fill="#fb7185" opacity="0.85"/>

            <line x1="450" y1="240" x2="450" y2="390" stroke="#34d399" stroke-width="4"/>
            <rect x="432" y="265" width="36" height="96" rx="7" fill="#34d399"/>

            <line x1="550" y1="200" x2="550" y2="365" stroke="#38bdf8" stroke-width="4"/>
            <rect x="532" y="228" width="36" height="106" rx="7" fill="#38bdf8"/>

            <line x1="650" y1="150" x2="650" y2="320" stroke="#34d399" stroke-width="4"/>
            <rect x="632" y="182" width="36" height="108" rx="7" fill="#34d399"/>

            <line x1="750" y1="95" x2="750" y2="275" stroke="#6ee7b7" stroke-width="4"/>
            <rect x="732" y="128" width="36" height="118" rx="7" fill="#6ee7b7"/>
          </g>
          <!-- Glowing surge curve + arrow -->
          <path d="M 90 460 Q 230 390 350 350 T 600 220 T 845 102 L 845 500 L 90 500 Z" fill="url(#stArea)"/>
          <path d="M 90 460 Q 230 390 350 350 T 600 220 T 845 102" fill="none" stroke="url(#stLine)" stroke-width="9" stroke-linecap="round"/>
          <polygon points="865,92 812,92 848,142" fill="#a7f3d0"/>
          <circle cx="845" cy="102" r="14" fill="#ffffff"/>
          <circle cx="845" cy="102" r="28" fill="#34d399" opacity="0.28"/>
        </svg>`,
      };

    case 'banking':
      return {
        accent: '#818cf8',
        accentSoft: 'rgba(129, 140, 248, 0.18)',
        bg1: '#080b18',
        bg2: '#151936',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="bkGlow" cx="50%" cy="48%" r="50%">
              <stop offset="0%" stop-color="#818cf8" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#080b18" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="bkPillar" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#c7d2fe"/>
              <stop offset="100%" stop-color="#4f46e5"/>
            </linearGradient>
            <linearGradient id="bkRoof" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#6366f1"/>
              <stop offset="50%" stop-color="#a5b4fc"/>
              <stop offset="100%" stop-color="#4338ca"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="295" rx="410" ry="240" fill="url(#bkGlow)"/>
          <circle cx="480" cy="290" r="220" fill="none" stroke="#818cf8" stroke-width="1.5" stroke-dasharray="8 12" opacity="0.3"/>
          <!-- Central Bank Temple Silhouette -->
          <g transform="translate(220, 105)">
            <polygon points="260,0 520,108 0,108" fill="url(#bkRoof)" stroke="#e0e7ff" stroke-width="2.5"/>
            <circle cx="260" cy="64" r="22" fill="#080b18" stroke="#c7d2fe" stroke-width="3"/>
            <rect x="20" y="108" width="480" height="24" rx="6" fill="#4f46e5"/>
            <!-- 4 Pillars -->
            <rect x="58" y="140" width="48" height="190" rx="8" fill="url(#bkPillar)"/>
            <rect x="176" y="140" width="48" height="190" rx="8" fill="url(#bkPillar)"/>
            <rect x="296" y="140" width="48" height="190" rx="8" fill="url(#bkPillar)"/>
            <rect x="414" y="140" width="48" height="190" rx="8" fill="url(#bkPillar)"/>
            <!-- Steps -->
            <rect x="16" y="330" width="488" height="26" rx="7" fill="#6366f1"/>
            <rect x="-12" y="360" width="544" height="28" rx="8" fill="#3730a3"/>
          </g>
          <!-- Floating Currency Coins -->
          <g transform="translate(175, 225)">
            <circle cx="0" cy="0" r="54" fill="#fbbf24" stroke="#fef08a" stroke-width="4"/>
            <text x="0" y="14" text-anchor="middle" fill="#78350f" font-size="42" font-weight="900">$</text>
          </g>
          <g transform="translate(785, 210)">
            <circle cx="0" cy="0" r="48" fill="#34d399" stroke="#a7f3d0" stroke-width="4"/>
            <text x="0" y="13" text-anchor="middle" fill="#064e3b" font-size="36" font-weight="900">%</text>
          </g>
        </svg>`,
      };

    case 'crypto_tech':
      return {
        accent: '#a78bfa',
        accentSoft: 'rgba(167, 139, 250, 0.18)',
        bg1: '#09071a',
        bg2: '#1b1138',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="ctGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#a855f7" stop-opacity="0.42"/>
              <stop offset="60%" stop-color="#38bdf8" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#09071a" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="ctCore" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="50%" stop-color="#a855f7"/>
              <stop offset="100%" stop-color="#ec4899"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#ctGlow)"/>
          <!-- Circuit trace lines -->
          <g stroke="#a78bfa" stroke-width="3" opacity="0.45" fill="none">
            <path d="M 110 180 H 280 L 340 240"/>
            <path d="M 110 400 H 280 L 340 340"/>
            <path d="M 850 180 H 680 L 620 240"/>
            <path d="M 850 400 H 680 L 620 340"/>
            <path d="M 480 65 V 150"/>
            <path d="M 480 430 V 515"/>
          </g>
          <g fill="#38bdf8">
            <circle cx="110" cy="180" r="10"/>
            <circle cx="110" cy="400" r="10"/>
            <circle cx="850" cy="180" r="10"/>
            <circle cx="850" cy="400" r="10"/>
            <circle cx="480" cy="65" r="10"/>
            <circle cx="480" cy="515" r="10"/>
          </g>
          <!-- Glowing central AI / Digital Processor Hexagon -->
          <polygon points="480,115 630,202 630,378 480,465 330,378 330,202" fill="rgba(15,23,42,0.85)" stroke="url(#ctCore)" stroke-width="6"/>
          <polygon points="480,168 584,228 584,352 480,412 376,352 376,228" fill="url(#ctCore)" opacity="0.22"/>
          <polygon points="480,210 548,250 548,330 480,370 412,330 412,250" fill="url(#ctCore)"/>
          <circle cx="480" cy="290" r="24" fill="#ffffff" opacity="0.9"/>
        </svg>`,
      };

    case 'realestate':
      return {
        accent: '#f59e0b',
        accentSoft: 'rgba(245, 158, 11, 0.18)',
        bg1: '#0b101b',
        bg2: '#1a2335',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="reGlow" cx="50%" cy="40%" r="55%">
              <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.34"/>
              <stop offset="100%" stop-color="#0b101b" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="towerMain" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#334155"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="260" rx="420" ry="230" fill="url(#reGlow)"/>
          <!-- Skyline towers -->
          <rect x="130" y="255" width="125" height="255" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
          <rect x="275" y="150" width="150" height="360" rx="12" fill="url(#towerMain)" stroke="#f59e0b" stroke-width="3"/>
          <rect x="445" y="95" width="175" height="415" rx="14" fill="url(#towerMain)" stroke="#fbbf24" stroke-width="3.5"/>
          <rect x="640" y="195" width="145" height="315" rx="12" fill="#1e293b" stroke="#64748b" stroke-width="2.5"/>
          <!-- Illuminated Golden Windows -->
          <g fill="#fbbf24" opacity="0.85">
            <rect x="475" y="135" width="38" height="22" rx="4"/><rect x="530" y="135" width="60" height="22" rx="4"/>
            <rect x="475" y="180" width="60" height="22" rx="4"/><rect x="552" y="180" width="38" height="22" rx="4"/>
            <rect x="475" y="225" width="115" height="22" rx="4"/>
            <rect x="475" y="270" width="52" height="22" rx="4"/><rect x="542" y="270" width="48" height="22" rx="4"/>
            <rect x="475" y="315" width="115" height="22" rx="4"/>
            <rect x="305" y="190" width="90" height="18" rx="4"/>
            <rect x="305" y="230" width="50" height="18" rx="4"/>
            <rect x="305" y="270" width="90" height="18" rx="4"/>
            <rect x="670" y="235" width="85" height="18" rx="4"/>
            <rect x="670" y="275" width="55" height="18" rx="4"/>
          </g>
          <line x1="70" y1="510" x2="890" y2="510" stroke="#f59e0b" stroke-width="4" stroke-linecap="round"/>
        </svg>`,
      };

    case 'global_trade':
      return {
        accent: '#2dd4bf',
        accentSoft: 'rgba(45, 212, 191, 0.16)',
        bg1: '#061218',
        bg2: '#0f2830',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="gtGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.38"/>
              <stop offset="100%" stop-color="#061218" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="400" ry="230" fill="url(#gtGlow)"/>
          <!-- Stylized Meridian Globe -->
          <g transform="translate(480, 290)" fill="none" stroke="#2dd4bf">
            <circle r="195" stroke-width="4" opacity="0.9"/>
            <ellipse rx="115" ry="195" stroke-width="2.5" opacity="0.6"/>
            <ellipse rx="48" ry="195" stroke-width="2" opacity="0.45"/>
            <line x1="-195" y1="0" x2="195" y2="0" stroke-width="2.5" opacity="0.65"/>
            <ellipse rx="195" ry="75" stroke-width="2" opacity="0.45"/>
            <ellipse rx="195" ry="135" stroke-width="1.5" opacity="0.3"/>
            <!-- Orbital trade arcs -->
            <path d="M -290 70 C -170 -160 170 -160 290 -55" stroke="#fbbf24" stroke-width="5" stroke-linecap="round"/>
            <circle cx="-290" cy="70" r="12" fill="#fbbf24" stroke="none"/>
            <circle cx="290" cy="-55" r="14" fill="#fbbf24" stroke="none"/>
            <circle cx="0" cy="-102" r="10" fill="#ffffff" stroke="none"/>
          </g>
        </svg>`,
      };

    case 'commodity':
      return {
        accent: '#f5b83d',
        accentSoft: 'rgba(245, 184, 61, 0.16)',
        bg1: '#090d16',
        bg2: '#181d2c',
        svg: buildCommodityIllustrationSvg('gold', 'up'),
      };

    default:
      return {
        accent: '#f43f5e',
        accentSoft: 'rgba(244, 63, 94, 0.18)',
        bg1: '#0c0814',
        bg2: '#1f1024',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="brGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#f43f5e" stop-opacity="0.42"/>
              <stop offset="60%" stop-color="#6366f1" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#0c0814" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="brPrism" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fb7185"/>
              <stop offset="100%" stop-color="#6366f1"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#brGlow)"/>
          <!-- Concentric broadcast / pulse rings -->
          <circle cx="480" cy="290" r="235" fill="none" stroke="#f43f5e" stroke-width="2" opacity="0.22"/>
          <circle cx="480" cy="290" r="175" fill="none" stroke="#fb7185" stroke-width="2.5" opacity="0.38" stroke-dasharray="12 10"/>
          <circle cx="480" cy="290" r="118" fill="none" stroke="#fda4af" stroke-width="3" opacity="0.55"/>
          <!-- Central lightning / headline prism -->
          <circle cx="480" cy="290" r="82" fill="url(#brPrism)"/>
          <polygon points="494,234 446,298 480,298 466,348 516,282 482,282" fill="#ffffff"/>
          <!-- Signal nodes -->
          <circle cx="245" cy="210" r="12" fill="#fb7185" opacity="0.8"/>
          <circle cx="725" cy="200" r="10" fill="#818cf8" opacity="0.85"/>
          <circle cx="700" cy="390" r="14" fill="#fb7185" opacity="0.7"/>
          <circle cx="270" cy="380" r="9" fill="#818cf8" opacity="0.75"/>
        </svg>`,
      };
  }
}

/**
 * Extract 1 short, high-level takeaway phrase (max ~90 chars) for minimal-text visual cards.
 */
function extractShortOverviewLine(postContent: string, headline: string): string {
  const rawLines = (postContent || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  for (const line of rawLines) {
    if (line.startsWith('#')) continue;
    if (/bình luận|comment|nguồn tin|出典|コメント|元記事/i.test(line)) continue;
    if (/^👉|^👇|^🔥/.test(line)) continue;

    if (/^[•\-\*▪▸📌🔹✅📈📉💰🏦⚡]/.test(line)) {
      const cleaned = line
        .replace(/^[•\-\*▪▸📌🔹✅📈📉💰🏦⚡\s]+/, '')
        .replace(/#\S+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length >= 18 && cleaned.toLowerCase() !== headline.toLowerCase()) {
        return cleaned.length > 96 ? cleaned.slice(0, 93).trimEnd() + '…' : cleaned;
      }
    }
  }
  return '';
}

function buildNewsCardHtml(params: {
  headline: string;
  overviewLine: string;
  categoryLabel: string;
  geo: string;
  displayDate: string;
  illustration: ReturnType<typeof buildNewsIllustrationSvg>;
  width: number;
  height: number;
}): string {
  const { headline, overviewLine, categoryLabel, geo, displayDate, illustration, width, height } = params;
  const isCompact = height <= 1080;
  const headlineLen = headline.length;
  const headlineSize =
    headlineLen > 85
      ? isCompact
        ? 40
        : 44
      : headlineLen > 55
        ? isCompact
          ? 46
          : 52
        : isCompact
          ? 52
          : 58;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
    background: radial-gradient(circle at 50% 35%, ${illustration.accentSoft} 0%, transparent 55%),
                linear-gradient(160deg, ${illustration.bg1} 0%, ${illustration.bg2} 100%);
    color: #f8fafc;
  }
  .accent-strip {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 10px;
    background: linear-gradient(90deg, ${illustration.accent}, #6366f1);
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    padding: ${isCompact ? '44px 50px' : '54px 54px'};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px);
    background-size: 56px 56px;
    pointer-events: none;
  }
  .top-bar {
    position: relative;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 14px;
  }
  .brand-mark {
    width: 46px;
    height: 46px;
    border-radius: 12px;
    background: linear-gradient(135deg, ${illustration.accent}, #4f46e5);
    color: #ffffff;
    font-weight: 900;
    font-size: 22px;
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .brand-name {
    font-size: 24px;
    font-weight: 900;
    letter-spacing: 2px;
  }
  .meta-pills {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .pill {
    padding: 9px 18px;
    border-radius: 999px;
    background: rgba(255,255,255,0.07);
    border: 1px solid rgba(255,255,255,0.14);
    font-size: 18px;
    font-weight: 700;
    color: #e2e8f0;
  }
  .pill-geo {
    background: ${illustration.accentSoft};
    border-color: ${illustration.accent};
    color: ${illustration.accent};
  }
  .visual-stage {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: ${isCompact ? '430px' : '620px'};
    margin: ${isCompact ? '16px 0' : '24px 0'};
    border-radius: 32px;
    background: rgba(15, 23, 42, 0.45);
    border: 1.5px solid rgba(255, 255, 255, 0.09);
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    padding: 16px;
  }
  .bottom-content {
    position: relative;
    z-index: 2;
  }
  .category-tag {
    display: inline-block;
    padding: 7px 16px;
    border-radius: 8px;
    background: ${illustration.accentSoft};
    border-left: 5px solid ${illustration.accent};
    color: ${illustration.accent};
    font-size: 16px;
    font-weight: 800;
    letter-spacing: 1.6px;
    margin-bottom: 16px;
  }
  .headline {
    font-size: ${headlineSize}px;
    font-weight: 900;
    line-height: 1.16;
    letter-spacing: -1px;
    color: #ffffff;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .overview {
    margin-top: 16px;
    font-size: ${isCompact ? '22px' : '24px'};
    line-height: 1.4;
    font-weight: 500;
    color: #cbd5e1;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .footer {
    margin-top: ${isCompact ? '18px' : '24px'};
    padding-top: 16px;
    border-top: 1px solid rgba(255, 255, 255, 0.1);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 17px;
    color: #94a3b8;
    font-weight: 600;
  }
  .footer-brand {
    color: #ffffff;
    font-weight: 800;
  }
</style>
</head>
<body>
  <div class="accent-strip"></div>
  <div class="frame">
    <div class="grid-overlay"></div>

    <div class="top-bar">
      <div class="brand">
        <div class="brand-mark">FN</div>
        <div class="brand-name">FINANCIAL NEWS</div>
      </div>
      <div class="meta-pills">
        <div class="pill pill-geo">${escapeHtml(geo)}</div>
        <div class="pill">${escapeHtml(displayDate)}</div>
      </div>
    </div>

    <div class="visual-stage">
      ${illustration.svg}
    </div>

    <div class="bottom-content">
      <div class="category-tag">${escapeHtml(categoryLabel)}</div>
      <div class="headline">${escapeHtml(headline)}</div>
      ${overviewLine ? `<div class="overview">${escapeHtml(overviewLine)}</div>` : ''}
      <div class="footer">
        <span>Chi tiết xem tại bình luận</span>
        <span class="footer-brand">financial-news.ezerway.com</span>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/**
 * Generate a visual-first, minimal-text branded Financial News Card PNG for Google Trends posts.
 */
export async function generateNewsPostImage(options: {
  postId: string;
  headline: string;
  postContent: string;
  category?: string;
  geo?: string;
  language?: string;
  sources?: string[];
  aspect?: PostImageAspect;
}): Promise<string> {
  const { width, height } = getDimensions(options.aspect);
  const geo = (options.geo || 'VN').toUpperCase();
  const lang = (options.language || 'vi').toLowerCase();
  const isFinance = (options.category || 'finance') === 'finance';

  const categoryLabel =
    lang === 'ja'
      ? isFinance
        ? '金融・マーケット'
        : 'トレンド速報'
      : lang === 'en'
        ? isFinance
          ? 'FINANCE & MARKETS'
          : 'TRENDING NOW'
        : isFinance
          ? 'TÀI CHÍNH • THỊ TRƯỜNG'
          : 'ĐIỂM TIN NỔI BẬT';

  const theme = detectNewsIllustrationTheme(`${options.headline} ${options.postContent}`);
  const illustration = buildNewsIllustrationSvg(theme);
  const overviewLine = extractShortOverviewLine(options.postContent, options.headline);
  const displayDate = formatDateDDMMYYYY(new Date());

  const html = buildNewsCardHtml({
    headline: options.headline,
    overviewLine,
    categoryLabel,
    geo,
    displayDate,
    illustration,
    width,
    height,
  });

  const dir = getPostImagesDir();
  const filename = `news_${options.postId}_${Date.now()}.png`;
  const absPath = path.join(dir, filename);

  await renderHtmlToPng(html, absPath, width, height);

  const relPath = `storage/post-images/${filename}`;
  logActivity(
    'SUCCESS',
    'POST_IMAGE',
    `Đã tạo ảnh News Card [${theme}] (${width}x${height}) cho bài viết ${options.postId}: ${relPath}`
  );
  return relPath;
}

/**
 * Safely parse stored posts.image_paths JSON column into a string array.
 */
export function parsePostImagePaths(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
      }
    } catch {}
  }
  return [];
}

/**
 * Remove old auto-generated card files for a post when regenerating a fresh card,
 * while keeping any manually uploaded images intact.
 */
export function replaceAutoGeneratedPostImage(existingPaths: string[], newCardPath: string): string[] {
  const dir = getPostImagesDir();
  const kept: string[] = [];
  for (const p of existingPaths) {
    const base = path.basename(p);
    if (base.startsWith('card_') || base.startsWith('news_')) {
      try {
        const full = path.join(dir, base);
        if (fs.existsSync(full)) fs.unlinkSync(full);
      } catch {}
    } else {
      kept.push(p);
    }
  }
  return [newCardPath, ...kept];
}

/**
 * Generate (or regenerate) the branded image card for any existing post ID in SQLite.
 * Automatically picks Commodity Infographic for daily_gold / daily_oil / daily_gas posts,
 * or Financial News Card for Google Trends posts.
 */
export async function generateAndAttachImageForPost(
  postId: string,
  options?: { aspect?: PostImageAspect }
): Promise<{ imagePath: string; imagePaths: string[] }> {
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId) as
    | {
        id: string;
        trend_id?: string | null;
        trend_title: string;
        geo?: string | null;
        language?: string | null;
        post_content: string;
        image_paths?: string | null;
      }
    | undefined;

  if (!row) {
    throw new Error(`Không tìm thấy bài viết với ID: ${postId}`);
  }

  const existingPaths = parsePostImagePaths(row.image_paths);
  let newImagePath = '';

  const dailyMatch = row.trend_id?.match(/^daily_(gold|oil|gas)_(\d{4}-\d{2}-\d{2})$/);
  if (dailyMatch) {
    const commodity = dailyMatch[1] as CommodityType;
    const dateParts = dailyMatch[2].split('-');
    const displayDate = `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}`;
    const marketData = await fetchLatestMarketRates({ forceRefresh: true });
    newImagePath = await generateCommodityPostImage({
      postId: row.id,
      commodity,
      marketData,
      displayDate,
      aspect: options?.aspect,
    });
  } else {
    let category = 'finance';
    let sources: string[] = [];
    if (row.trend_id) {
      const trendRow = db
        .prepare('SELECT category, articles_json FROM trends WHERE id = ?')
        .get(row.trend_id) as { category?: string; articles_json?: string } | undefined;
      if (trendRow?.category) category = trendRow.category;
      if (trendRow?.articles_json) {
        try {
          const arts = JSON.parse(trendRow.articles_json) as NewsArticle[];
          sources = [...new Set(arts.map((a) => a.source).filter(Boolean))];
        } catch {}
      }
    }

    newImagePath = await generateNewsPostImage({
      postId: row.id,
      headline: row.trend_title,
      postContent: row.post_content,
      category,
      geo: row.geo || 'VN',
      language: row.language || 'vi',
      sources,
      aspect: options?.aspect,
    });
  }

  const updatedPaths = replaceAutoGeneratedPostImage(existingPaths, newImagePath);
  db.prepare('UPDATE posts SET image_paths = ? WHERE id = ?').run(
    JSON.stringify(updatedPaths),
    row.id
  );

  return { imagePath: newImagePath, imagePaths: updatedPaths };
}
