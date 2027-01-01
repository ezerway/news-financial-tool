import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import db, { getBrandName, getBrandShort, getFbPostImageAspect, getFbPostImageTheme, logActivity } from '@/lib/db';
import { formatDateDDMMYYYY } from '@/lib/date';
import {
  POST_IMAGE_THEMES,
  PostImageAspect,
  PostImageStyleTheme,
  PostImageThemeMeta,
  isValidPostImageStyleTheme,
} from '@/lib/post-image-themes';
import {
  CommoditySnapshot,
  CommodityType,
  LatestPricesPayload,
  buildCommoditySnapshot,
  fetchLatestMarketRates,
  fmtNum,
} from './market-rates';
import { NewsArticle } from '@/types';

export { POST_IMAGE_THEMES, isValidPostImageStyleTheme };
export type { PostImageAspect, PostImageStyleTheme, PostImageThemeMeta };

let lastUsedStyleTheme: PostImageStyleTheme | null = null;

function resolvePostImageStyleTheme(preferred?: PostImageStyleTheme | 'random' | string): PostImageStyleTheme {
  const effectivePref = preferred || getFbPostImageTheme();
  if (effectivePref && effectivePref !== 'random' && isValidPostImageStyleTheme(effectivePref)) {
    lastUsedStyleTheme = effectivePref;
    return effectivePref;
  }
  const all = POST_IMAGE_THEMES.map((t) => t.id);
  const candidates = all.length > 1 && lastUsedStyleTheme ? all.filter((id) => id !== lastUsedStyleTheme) : all;
  const picked = candidates[Math.floor(Math.random() * candidates.length)] || 'obsidian_glow';
  lastUsedStyleTheme = picked;
  return picked;
}

interface CardSurfaceSkin {
  id: PostImageStyleTheme;
  isLight: boolean;
  bgCss: string;
  patternCss: string;
  topStripCss: string;
  innerFrameCss: string;
  brandMarkBg: string;
  brandMarkText: string;
  brandNameColor: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
  accentColor: string;
  accentSoft: string;
  accentBorder: string;
  stageBg: string;
  stageBorder: string;
  stageRadius: string;
  stageShadow: string;
  headlineColor: string;
  overviewColor: string;
  footerBorder: string;
  footerText: string;
  footerStrong: string;
  kpiBg: string;
  kpiLabelColor: string;
  kpiHintColor: string;
  kpiValueColor: string;
  livePrefix?: string;
  monoMeta?: boolean;
}

function buildCardSurfaceSkin(
  styleTheme: PostImageStyleTheme,
  topicColors: { accent: string; accentSoft: string; bg1: string; bg2: string }
): CardSurfaceSkin {
  switch (styleTheme) {
    case 'bloomberg_terminal':
      return {
        id: styleTheme,
        isLight: false,
        bgCss: `radial-gradient(circle at 80% 20%, rgba(255, 159, 28, 0.12) 0%, transparent 50%),
                linear-gradient(180deg, #050608 0%, #0b0f17 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(255, 159, 28, 0.05) 1px, transparent 1px),
          linear-gradient(90deg, rgba(255, 159, 28, 0.05) 1px, transparent 1px);
          background-size: 36px 36px;`,
        topStripCss: 'linear-gradient(90deg, #ff9f1c 0%, #f59e0b 55%, #22d3ee 100%)',
        innerFrameCss: 'border: 1.5px solid rgba(255, 159, 28, 0.22); border-radius: 16px;',
        brandMarkBg: '#ff9f1c',
        brandMarkText: '#050608',
        brandNameColor: '#ff9f1c',
        pillBg: 'rgba(255, 159, 28, 0.1)',
        pillBorder: 'rgba(255, 159, 28, 0.35)',
        pillText: '#fde68a',
        accentColor: '#ff9f1c',
        accentSoft: 'rgba(255, 159, 28, 0.14)',
        accentBorder: 'rgba(255, 159, 28, 0.42)',
        stageBg: 'rgba(8, 12, 20, 0.88)',
        stageBorder: 'rgba(255, 159, 28, 0.3)',
        stageRadius: '14px',
        stageShadow: 'inset 0 0 40px rgba(255, 159, 28, 0.06)',
        headlineColor: '#f8fafc',
        overviewColor: '#cbd5e1',
        footerBorder: 'rgba(255, 159, 28, 0.22)',
        footerText: '#94a3b8',
        footerStrong: '#ff9f1c',
        kpiBg: 'rgba(10, 14, 23, 0.92)',
        kpiLabelColor: '#cbd5e1',
        kpiHintColor: '#fbbf24',
        kpiValueColor: '#ff9f1c',
        livePrefix: 'TERMINAL • ',
        monoMeta: true,
      };

    case 'editorial_ivory':
      return {
        id: styleTheme,
        isLight: true,
        bgCss: `radial-gradient(circle at 50% 0%, rgba(217, 119, 6, 0.08) 0%, transparent 60%),
                linear-gradient(165deg, #fcf6ec 0%, #f2e4cf 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(15, 23, 42, 0.035) 1px, transparent 1px),
          linear-gradient(90deg, rgba(15, 23, 42, 0.035) 1px, transparent 1px);
          background-size: 48px 48px;`,
        topStripCss: 'linear-gradient(90deg, #9a3412 0%, #b45309 50%, #0f172a 100%)',
        innerFrameCss: 'border: 1.5px solid rgba(15, 23, 42, 0.12); border-radius: 24px;',
        brandMarkBg: '#0f172a',
        brandMarkText: '#fcf6ec',
        brandNameColor: '#0f172a',
        pillBg: 'rgba(15, 23, 42, 0.06)',
        pillBorder: 'rgba(15, 23, 42, 0.16)',
        pillText: '#1e293b',
        accentColor: '#9a3412',
        accentSoft: 'rgba(154, 52, 18, 0.1)',
        accentBorder: 'rgba(154, 52, 18, 0.32)',
        stageBg: 'linear-gradient(160deg, #0b1120 0%, #172033 100%)',
        stageBorder: 'rgba(15, 23, 42, 0.85)',
        stageRadius: '24px',
        stageShadow: '0 22px 44px -16px rgba(15, 23, 42, 0.28)',
        headlineColor: '#0f172a',
        overviewColor: '#334155',
        footerBorder: 'rgba(15, 23, 42, 0.16)',
        footerText: '#475569',
        footerStrong: '#0f172a',
        kpiBg: 'rgba(255, 252, 245, 0.88)',
        kpiLabelColor: '#334155',
        kpiHintColor: '#78350f',
        kpiValueColor: '#0f172a',
        livePrefix: 'EDITORIAL • ',
      };

    case 'swiss_minimal':
      return {
        id: styleTheme,
        isLight: true,
        bgCss: `linear-gradient(165deg, #ffffff 0%, #eef2f7 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(15, 23, 42, 0.045) 1px, transparent 1px),
          linear-gradient(90deg, rgba(15, 23, 42, 0.045) 1px, transparent 1px);
          background-size: 64px 64px;`,
        topStripCss: 'linear-gradient(90deg, #dc2626 0%, #2563eb 100%)',
        innerFrameCss: 'border: 2px solid #0f172a; border-radius: 0px;',
        brandMarkBg: '#dc2626',
        brandMarkText: '#ffffff',
        brandNameColor: '#090d16',
        pillBg: '#f1f5f9',
        pillBorder: '#cbd5e1',
        pillText: '#0f172a',
        accentColor: '#dc2626',
        accentSoft: 'rgba(220, 38, 38, 0.09)',
        accentBorder: 'rgba(15, 23, 42, 0.22)',
        stageBg: 'linear-gradient(155deg, #090d16 0%, #162032 100%)',
        stageBorder: '#090d16',
        stageRadius: '18px',
        stageShadow: '0 20px 38px -14px rgba(9, 13, 22, 0.22)',
        headlineColor: '#090d16',
        overviewColor: '#334155',
        footerBorder: '#cbd5e1',
        footerText: '#475569',
        footerStrong: '#090d16',
        kpiBg: '#ffffff',
        kpiLabelColor: '#334155',
        kpiHintColor: '#64748b',
        kpiValueColor: '#090d16',
      };

    case 'emerald_wealth':
      return {
        id: styleTheme,
        isLight: false,
        bgCss: `radial-gradient(circle at 50% 30%, rgba(245, 184, 61, 0.14) 0%, transparent 55%),
                linear-gradient(160deg, #031712 0%, #082c22 55%, #041c16 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(245, 184, 61, 0.035) 1px, transparent 1px),
          linear-gradient(90deg, rgba(245, 184, 61, 0.035) 1px, transparent 1px);
          background-size: 54px 54px;`,
        topStripCss: 'linear-gradient(90deg, #b45309 0%, #fde047 50%, #10b981 100%)',
        innerFrameCss: 'border: 1.5px solid rgba(245, 184, 61, 0.28); border-radius: 28px;',
        brandMarkBg: 'linear-gradient(135deg, #fde047, #d97706)',
        brandMarkText: '#031712',
        brandNameColor: '#fef3c7',
        pillBg: 'rgba(245, 184, 61, 0.1)',
        pillBorder: 'rgba(245, 184, 61, 0.34)',
        pillText: '#fde68a',
        accentColor: '#f5b83d',
        accentSoft: 'rgba(245, 184, 61, 0.14)',
        accentBorder: 'rgba(245, 184, 61, 0.38)',
        stageBg: 'rgba(2, 19, 15, 0.68)',
        stageBorder: 'rgba(52, 211, 153, 0.26)',
        stageRadius: '28px',
        stageShadow: 'inset 0 0 48px rgba(16, 185, 129, 0.08)',
        headlineColor: '#f8fafc',
        overviewColor: '#d1fae5',
        footerBorder: 'rgba(245, 184, 61, 0.2)',
        footerText: '#a7f3d0',
        footerStrong: '#fde68a',
        kpiBg: 'rgba(4, 29, 23, 0.85)',
        kpiLabelColor: '#d1fae5',
        kpiHintColor: '#6ee7b7',
        kpiValueColor: '#f5b83d',
      };

    case 'crimson_gazette':
      return {
        id: styleTheme,
        isLight: false,
        bgCss: `radial-gradient(circle at 50% 32%, rgba(244, 63, 94, 0.22) 0%, transparent 56%),
                linear-gradient(160deg, #130509 0%, #280a13 60%, #12060c 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(255, 255, 255, 0.025) 1px, transparent 1px),
          linear-gradient(90deg, rgba(255, 255, 255, 0.025) 1px, transparent 1px);
          background-size: 52px 52px;`,
        topStripCss: 'linear-gradient(90deg, #e11d48 0%, #fb7185 50%, #f59e0b 100%)',
        innerFrameCss: 'border: 1.5px solid rgba(244, 63, 94, 0.28); border-radius: 26px;',
        brandMarkBg: 'linear-gradient(135deg, #f43f5e, #be123c)',
        brandMarkText: '#ffffff',
        brandNameColor: '#fff1f2',
        pillBg: 'rgba(244, 63, 94, 0.14)',
        pillBorder: 'rgba(251, 113, 133, 0.36)',
        pillText: '#fecdd3',
        accentColor: '#fb7185',
        accentSoft: 'rgba(244, 63, 94, 0.18)',
        accentBorder: 'rgba(251, 113, 133, 0.4)',
        stageBg: 'rgba(20, 6, 12, 0.68)',
        stageBorder: 'rgba(251, 113, 133, 0.24)',
        stageRadius: '28px',
        stageShadow: 'inset 0 0 48px rgba(244, 63, 94, 0.1)',
        headlineColor: '#ffffff',
        overviewColor: '#ffe4e6',
        footerBorder: 'rgba(251, 113, 133, 0.2)',
        footerText: '#fda4af',
        footerStrong: '#ffffff',
        kpiBg: 'rgba(28, 8, 16, 0.85)',
        kpiLabelColor: '#fecdd3',
        kpiHintColor: '#fda4af',
        kpiValueColor: '#fb7185',
        livePrefix: '● LIVE • ',
      };

    case 'royal_sapphire':
      return {
        id: styleTheme,
        isLight: false,
        bgCss: `radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.18) 0%, transparent 56%),
                linear-gradient(160deg, #040d21 0%, #0b224a 55%, #071633 100%)`,
        patternCss: `background-image: radial-gradient(rgba(148, 163, 184, 0.16) 1.5px, transparent 1.5px);
          background-size: 32px 32px;`,
        topStripCss: 'linear-gradient(90deg, #0284c7 0%, #38bdf8 50%, #fbbf24 100%)',
        innerFrameCss: 'border: 1.5px solid rgba(56, 189, 248, 0.24); border-radius: 28px;',
        brandMarkBg: 'linear-gradient(135deg, #38bdf8, #1d4ed8)',
        brandMarkText: '#ffffff',
        brandNameColor: '#f0f9ff',
        pillBg: 'rgba(56, 189, 248, 0.12)',
        pillBorder: 'rgba(56, 189, 248, 0.34)',
        pillText: '#bae6fd',
        accentColor: '#38bdf8',
        accentSoft: 'rgba(56, 189, 248, 0.16)',
        accentBorder: 'rgba(56, 189, 248, 0.38)',
        stageBg: 'rgba(7, 19, 44, 0.66)',
        stageBorder: 'rgba(56, 189, 248, 0.24)',
        stageRadius: '30px',
        stageShadow: 'inset 0 0 44px rgba(56, 189, 248, 0.08)',
        headlineColor: '#ffffff',
        overviewColor: '#dbeafe',
        footerBorder: 'rgba(56, 189, 248, 0.2)',
        footerText: '#93c5fd',
        footerStrong: '#f8fafc',
        kpiBg: 'rgba(8, 22, 50, 0.85)',
        kpiLabelColor: '#dbeafe',
        kpiHintColor: '#7dd3fc',
        kpiValueColor: '#fbbf24',
      };

    case 'cyber_prism':
      return {
        id: styleTheme,
        isLight: false,
        bgCss: `radial-gradient(circle at 25% 25%, rgba(34, 211, 238, 0.16) 0%, transparent 45%),
                radial-gradient(circle at 80% 45%, rgba(236, 72, 153, 0.16) 0%, transparent 48%),
                linear-gradient(160deg, #070414 0%, #170d33 55%, #0c0620 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(168, 85, 247, 0.05) 1px, transparent 1px),
          linear-gradient(90deg, rgba(34, 211, 238, 0.05) 1px, transparent 1px);
          background-size: 44px 44px;`,
        topStripCss: 'linear-gradient(90deg, #22d3ee 0%, #a855f7 50%, #ec4899 100%)',
        innerFrameCss: 'border: 1.5px solid rgba(168, 85, 247, 0.32); border-radius: 28px;',
        brandMarkBg: 'linear-gradient(135deg, #22d3ee, #a855f7, #ec4899)',
        brandMarkText: '#ffffff',
        brandNameColor: '#f5f3ff',
        pillBg: 'rgba(168, 85, 247, 0.14)',
        pillBorder: 'rgba(34, 211, 238, 0.38)',
        pillText: '#e9d5ff',
        accentColor: '#22d3ee',
        accentSoft: 'rgba(34, 211, 238, 0.14)',
        accentBorder: 'rgba(168, 85, 247, 0.44)',
        stageBg: 'rgba(11, 7, 26, 0.72)',
        stageBorder: 'rgba(34, 211, 238, 0.28)',
        stageRadius: '28px',
        stageShadow: 'inset 0 0 48px rgba(168, 85, 247, 0.12)',
        headlineColor: '#ffffff',
        overviewColor: '#e9d5ff',
        footerBorder: 'rgba(168, 85, 247, 0.25)',
        footerText: '#c4b5fd',
        footerStrong: '#22d3ee',
        kpiBg: 'rgba(15, 9, 34, 0.86)',
        kpiLabelColor: '#e9d5ff',
        kpiHintColor: '#22d3ee',
        kpiValueColor: '#f0abfc',
        monoMeta: true,
      };

    case 'obsidian_glow':
    default:
      return {
        id: 'obsidian_glow',
        isLight: false,
        bgCss: `radial-gradient(circle at 50% 35%, ${topicColors.accentSoft} 0%, transparent 55%),
                linear-gradient(160deg, ${topicColors.bg1} 0%, ${topicColors.bg2} 100%)`,
        patternCss: `background-image:
          linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px),
          linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px);
          background-size: 56px 56px;`,
        topStripCss: `linear-gradient(90deg, ${topicColors.accent}, #6366f1)`,
        innerFrameCss: '',
        brandMarkBg: `linear-gradient(135deg, ${topicColors.accent}, #4f46e5)`,
        brandMarkText: '#ffffff',
        brandNameColor: '#f8fafc',
        pillBg: 'rgba(255,255,255,0.07)',
        pillBorder: 'rgba(255,255,255,0.14)',
        pillText: '#e2e8f0',
        accentColor: topicColors.accent,
        accentSoft: topicColors.accentSoft,
        accentBorder: `${topicColors.accent}`,
        stageBg: 'rgba(15, 23, 42, 0.45)',
        stageBorder: 'rgba(255, 255, 255, 0.09)',
        stageRadius: '32px',
        stageShadow: 'none',
        headlineColor: '#ffffff',
        overviewColor: '#cbd5e1',
        footerBorder: 'rgba(255, 255, 255, 0.1)',
        footerText: '#94a3b8',
        footerStrong: '#ffffff',
        kpiBg: 'rgba(15, 23, 42, 0.8)',
        kpiLabelColor: '#cbd5e1',
        kpiHintColor: '#94a3b8',
        kpiValueColor: topicColors.accent,
      };
  }
}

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
  styleTheme: PostImageStyleTheme;
  width: number;
  height: number;
}): string {
  const { commodity, displayDate, unit, kpis, trendDirection, pageUrl, styleTheme, width, height } = params;
  const isCompact = height <= 1080;

  const baseTheme =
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

  const skin = buildCardSurfaceSkin(styleTheme, baseTheme);
  const effectiveAccent = styleTheme === 'obsidian_glow' ? baseTheme.accent : skin.accentColor;
  const effectiveAccentSoft = styleTheme === 'obsidian_glow' ? baseTheme.accentSoft : skin.accentSoft;
  const effectiveAccentBorder = styleTheme === 'obsidian_glow' ? baseTheme.accentBorder : skin.accentBorder;
  const effectiveKpiValueColor = skin.isLight ? skin.kpiValueColor : baseTheme.accent;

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
  const metaFont = skin.monoMeta
    ? `'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace`
    : 'inherit';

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
    background: ${skin.bgCss};
    color: ${skin.headlineColor};
  }
  .accent-strip {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 10px;
    background: ${skin.topStripCss};
    z-index: 4;
  }
  .inner-border {
    position: absolute;
    inset: 22px;
    pointer-events: none;
    z-index: 3;
    ${skin.innerFrameCss}
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    padding: ${isCompact ? '44px 52px' : '54px 56px'};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    ${skin.patternCss}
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
    background: ${skin.brandMarkBg};
    color: ${skin.brandMarkText};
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
    color: ${skin.brandNameColor};
  }
  .date-pill {
    padding: 11px 22px;
    border-radius: 999px;
    background: ${effectiveAccentSoft};
    border: 1.5px solid ${effectiveAccentBorder};
    color: ${effectiveAccent};
    font-size: 20px;
    font-weight: 800;
    font-family: ${metaFont};
  }
  .visual-stage {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: ${isCompact ? '360px' : '520px'};
    margin: ${isCompact ? '14px 0' : '22px 0'};
    border-radius: ${skin.stageRadius};
    background: ${skin.stageBg};
    border: 1.5px solid ${skin.stageBorder};
    box-shadow: ${skin.stageShadow};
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
    color: ${effectiveAccent};
    margin-bottom: 8px;
    font-family: ${metaFont};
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
    color: ${skin.headlineColor};
  }
  .unit-pill {
    padding: 8px 14px;
    border-radius: 10px;
    background: ${skin.pillBg};
    border: 1px solid ${skin.pillBorder};
    font-size: 15px;
    font-weight: 700;
    color: ${skin.pillText};
    white-space: nowrap;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(${Math.max(1, Math.min(kpis.length, 2))}, 1fr);
    gap: 18px;
  }
  .kpi-card {
    background: ${skin.kpiBg};
    border: 1.5px solid ${effectiveAccentBorder};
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
    color: ${skin.kpiLabelColor};
  }
  .kpi-hint {
    font-size: 14px;
    font-weight: 700;
    color: ${skin.kpiHintColor};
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
    color: ${effectiveKpiValueColor};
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
    background: ${skin.isLight ? 'rgba(5, 150, 105, 0.14)' : 'rgba(16, 185, 129, 0.2)'};
    color: ${skin.isLight ? '#047857' : '#34d399'};
  }
  .diff-down {
    background: ${skin.isLight ? 'rgba(225, 29, 72, 0.14)' : 'rgba(244, 63, 94, 0.2)'};
    color: ${skin.isLight ? '#be123c' : '#fb7185'};
  }
  .diff-flat {
    background: ${skin.isLight ? 'rgba(100, 116, 139, 0.14)' : 'rgba(148, 163, 184, 0.16)'};
    color: ${skin.isLight ? '#475569' : '#cbd5e1'};
  }
  .footer {
    position: relative;
    z-index: 2;
    margin-top: ${isCompact ? '18px' : '22px'};
    padding-top: 14px;
    border-top: 1px solid ${skin.footerBorder};
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 17px;
    color: ${skin.footerText};
    font-weight: 600;
  }
  .footer-url {
    color: ${skin.footerStrong};
    font-weight: 700;
    font-family: ${metaFont};
  }
</style>
</head>
<body>
  <div class="accent-strip"></div>
  ${skin.innerFrameCss ? '<div class="inner-border"></div>' : ''}
  <div class="frame">
    <div class="grid-overlay"></div>

    <div class="top-bar">
      <div class="brand">
        <div class="brand-mark">${escapeHtml(getBrandShort())}</div>
        <div class="brand-name">${escapeHtml(getBrandName().toUpperCase())}</div>
      </div>
      <div class="date-pill">${escapeHtml(displayDate)}</div>
    </div>

    <div class="visual-stage">
      ${illustrationSvg}
    </div>

    <div class="bottom-content">
      <div class="kicker">${escapeHtml((skin.livePrefix || '') + baseTheme.kicker)}</div>
      <div class="title-row">
        <div class="title">${baseTheme.title}</div>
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
  styleTheme?: PostImageStyleTheme | 'random';
}): Promise<string> {
  const { width, height } = getDimensions(options.aspect);
  const styleTheme = resolvePostImageStyleTheme(options.styleTheme);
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
    styleTheme,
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
    `Đã tạo ảnh Infographic [${options.commodity.toUpperCase()} | ${styleTheme}] (${width}x${height}) cho bài viết ${options.postId}: ${relPath}`
  );
  return relPath;
}

export type NewsIllustrationTheme =
  | 'stocks'
  | 'banking'
  | 'forex_currency'
  | 'crypto_tech'
  | 'realestate'
  | 'global_trade'
  | 'commodity'
  | 'fuel_oil'
  | 'vehicles'
  | 'energy_ev'
  | 'people'
  | 'corporate_ma'
  | 'macro_policy'
  | 'consumer_retail'
  | 'cyber_security'
  | 'breaking';

function detectNewsIllustrationTheme(text: string): NewsIllustrationTheme {
  const lower = (text || '').toLowerCase();
  if (/(xăng dầu|giá xăng|xăng ron|xăng e5|xăng e10|dầu diesel|dầu hỏa|dầu mazut|dầu thô|dầu mỏ|khí đốt|khí hóa lỏng|\bbrent\b|\bwti\b|\bopec\b|petrolimex|pvoil|pv gas|giá gas|bình gas|cây xăng|lọc dầu|gasoline|petrol|diesel|crude oil|oil price|natural gas|ガソリン|原油|石油)/i.test(lower)) {
    return 'fuel_oil';
  }
  if (/(giá vàng|vàng sjc|vàng 24k|vàng nhẫn|\bgold\b|bullion|bạc nguyên chất|giá bạc|cà phê|hồ tiêu|lúa gạo|金価格|銀価格)/i.test(lower)) {
    return 'commodity';
  }
  if (/(an ninh mạng|lừa đảo|bảo mật|mã độc|hacker|tấn công mạng|rò rỉ dữ liệu|sinh trắc học|định danh|cyber|ransomware|phishing|scam|data breach|セキュリティ|詐欺)/i.test(lower)) {
    return 'cyber_security';
  }
  if (/(xe điện|\bev\b|vinfast|tesla|\bbyd\b|trạm sạc|pin xe|năng lượng tái tạo|điện mặt trời|điện gió|điện hạt nhân|quy hoạch điện|\bevn\b|giá điện|solar|renewable|clean energy|battery|電気自動車|再生可能エネルギー)/i.test(lower)) {
    return 'energy_ev';
  }
  if (/(ô tô|xe hơi|xe máy|xe cộ|xe xăng|xe hybrid|xe tải|xe khách|xe buýt|xe sang|siêu xe|đăng kiểm|biển số|giao thông|lệ phí trước bạ|toyota|honda|hyundai|\bkia\b|mazda|ford|mercedes|\bbmw\b|audi|porsche|lexus|mitsubishi|suzuki|yamaha|thaco|maruti|mahindra|tata motors|bajaj|automotive|car sales|automaker|vehicle|motorcycle|自動車|バイク|車両)/i.test(lower)) {
    return 'vehicles';
  }
  if (/(tỷ giá|ngoại tệ|ngoại hối|usd\/vnd|usd\/inr|\bdxy\b|đồng yên|nhân dân tệ|đồng euro|rupee|\binr\b|phá giá tiền|dự trữ ngoại hối|forex|\bfx\b|exchange rate|\bjpy\b|\beur\b|\bcny\b|円安|円高|為替)/i.test(lower)) {
    return 'forex_currency';
  }
  if (/(chứng khoán|vn-index|vnindex|cổ phiếu|hose|hnx|upcom|nasdaq|s&p|dow jones|nikkei|nifty|sensex|\bbse\b|\bnse\b|\bsebi\b|khối ngoại|thanh khoản|cổ tức|\bstock\b|shares|equity|\bipo\b|nhà đầu tư|株価|日経平均|株式)/i.test(lower)) {
    return 'stocks';
  }
  if (/(bitcoin|\bbtc\b|\beth\b|ethereum|crypto|tiền mã hóa|tiền ảo|blockchain|\bai\b|trí tuệ nhân tạo|công nghệ|bán dẫn|chip|nvidia|apple|openai|chatgpt|semiconductor|tech|ビットコイン|半導体|人工知能)/i.test(lower)) {
    return 'crypto_tech';
  }
  if (/(bất động sản|chung cư|nhà đất|đất nền|đất đai|nhà ở xã hội|đô thị|dự án nhà|sổ đỏ|real estate|housing|property|mortgage|不動産|住宅)/i.test(lower)) {
    return 'realestate';
  }
  if (/(ngân hàng|lãi suất|\bfed\b|\brbi\b|reserve bank of india|nhnn|lạm phát|\bgdp\b|tiền tệ|tín dụng|nợ xấu|bank|central bank|interest rate|inflation|economy|金利|銀行|インフレ)/i.test(lower)) {
    return 'banking';
  }
  if (/(tỷ phú|doanh nhân|chủ tịch|tổng giám đốc|thủ tướng|tổng thống|chủ tịch nước|bộ trưởng|thống đốc|nhà sáng lập|người giàu|người dân|người lao động|nhân vật|diễn viên|ca sĩ|cầu thủ|vận động viên|elon musk|donald trump|warren buffett|jensen huang|tim cook|sam altman|phạm nhật vượng|trương gia bình|nguyễn thị phương thảo|narendra modi|mukesh ambani|gautam adani|billionaire|founder|president|minister|politician|celebrity|people|person|workforce|citizen|人物|大統領|首相|億万長者)/i.test(lower)) {
    return 'people';
  }
  if (/(thuế|ngân sách|đầu tư công|quốc hội|chính phủ|kho bạc|trái phiếu chính phủ|gói kích thích|tài khóa|nghị định|fiscal|treasury|tax|stimulus|public debt|国債|税制|財政)/i.test(lower)) {
    return 'macro_policy';
  }
  if (/(xuất khẩu|nhập khẩu|thuế quan|thương mại|hải quan|vận tải biển|chuỗi cung ứng|logistics|\bfdi\b|tariff|trade|global|supply chain|輸出|輸入|関税|貿易)/i.test(lower)) {
    return 'global_trade';
  }
  if (/(sáp nhập|\bm&a\b|thâu tóm|thương vụ|tập đoàn|doanh nghiệp|lợi nhuận|doanh thu|báo cáo tài chính|\bceo\b|tái cơ cấu|phá sản|earnings|revenue|merger|acquisition|決算|買収|企業)/i.test(lower)) {
    return 'corporate_ma';
  }
  if (/(tiêu dùng|bán lẻ|siêu thị|thương mại điện tử|shopee|tiktok shop|hàng không|du lịch|vé máy bay|việc làm|tiền lương|nhân sự|retail|e-commerce|airline|tourism|consumer|layoff|小売|観光|雇用)/i.test(lower)) {
    return 'consumer_retail';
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

    case 'forex_currency':
      return {
        accent: '#22d3ee',
        accentSoft: 'rgba(34, 211, 238, 0.18)',
        bg1: '#05101c',
        bg2: '#0d263b',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="fxGlow" cx="50%" cy="48%" r="52%">
              <stop offset="0%" stop-color="#22d3ee" stop-opacity="0.38"/>
              <stop offset="60%" stop-color="#fbbf24" stop-opacity="0.14"/>
              <stop offset="100%" stop-color="#05101c" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="fxCoinGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="50%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#b45309"/>
            </linearGradient>
            <linearGradient id="fxCoinCyan" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#a5f3fc"/>
              <stop offset="50%" stop-color="#06b6d4"/>
              <stop offset="100%" stop-color="#0e7490"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#fxGlow)"/>
          <!-- Exchange orbital arrows -->
          <path d="M 270 185 C 380 75 580 75 690 185" fill="none" stroke="#22d3ee" stroke-width="6" stroke-linecap="round"/>
          <polygon points="704,198 666,188 692,162" fill="#22d3ee"/>
          <path d="M 690 395 C 580 505 380 505 270 395" fill="none" stroke="#fbbf24" stroke-width="6" stroke-linecap="round"/>
          <polygon points="256,382 294,392 268,418" fill="#fbbf24"/>
          <!-- Spread pulse wave -->
          <path d="M 90 290 Q 200 225 310 290 T 530 290 T 750 290 T 870 250" fill="none" stroke="#38bdf8" stroke-width="3" stroke-dasharray="8 8" opacity="0.5"/>
          <!-- Primary USD Disc -->
          <g transform="translate(365, 290)">
            <circle r="112" fill="url(#fxCoinGold)" stroke="#fef9c3" stroke-width="5"/>
            <circle r="88" fill="none" stroke="#78350f" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.6"/>
            <text x="0" y="34" text-anchor="middle" fill="#78350f" font-size="102" font-weight="900">$</text>
          </g>
          <!-- Secondary Global FX Disc -->
          <g transform="translate(595, 290)">
            <circle r="112" fill="url(#fxCoinCyan)" stroke="#ecfeff" stroke-width="5"/>
            <circle r="88" fill="none" stroke="#083344" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.6"/>
            <text x="0" y="32" text-anchor="middle" fill="#083344" font-size="94" font-weight="900">¥€</text>
          </g>
          <!-- Satellite badges -->
          <g transform="translate(175, 165)">
            <circle r="38" fill="rgba(15,23,42,0.85)" stroke="#22d3ee" stroke-width="3"/>
            <text x="0" y="10" text-anchor="middle" fill="#22d3ee" font-size="28" font-weight="900">₫</text>
          </g>
          <g transform="translate(785, 415)">
            <circle r="38" fill="rgba(15,23,42,0.85)" stroke="#fbbf24" stroke-width="3"/>
            <text x="0" y="10" text-anchor="middle" fill="#fbbf24" font-size="24" font-weight="900">FX</text>
          </g>
        </svg>`,
      };

    case 'energy_ev':
      return {
        accent: '#10b981',
        accentSoft: 'rgba(16, 185, 129, 0.18)',
        bg1: '#041410',
        bg2: '#0b2c24',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="evGlow" cx="50%" cy="48%" r="52%">
              <stop offset="0%" stop-color="#10b981" stop-opacity="0.42"/>
              <stop offset="60%" stop-color="#22d3ee" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#041410" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="evCell" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#34d399"/>
              <stop offset="100%" stop-color="#059669"/>
            </linearGradient>
            <linearGradient id="evBolt" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="100%" stop-color="#34d399"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#evGlow)"/>
          <!-- Clean energy orbital arcs -->
          <circle cx="480" cy="290" r="225" fill="none" stroke="#34d399" stroke-width="2" stroke-dasharray="14 10" opacity="0.35"/>
          <circle cx="480" cy="290" r="175" fill="none" stroke="#22d3ee" stroke-width="1.5" opacity="0.28"/>
          <!-- High-capacity EV Power Cell -->
          <g transform="translate(260, 175)">
            <rect x="0" y="0" width="410" height="230" rx="32" fill="rgba(6, 36, 28, 0.9)" stroke="#34d399" stroke-width="5"/>
            <rect x="410" y="72" width="32" height="86" rx="10" fill="#34d399"/>
            <!--Glowing Charge Bars -->
            <rect x="34" y="36" width="74" height="158" rx="14" fill="url(#evCell)"/>
            <rect x="128" y="36" width="74" height="158" rx="14" fill="url(#evCell)"/>
            <rect x="222" y="36" width="74" height="158" rx="14" fill="url(#evCell)"/>
            <rect x="316" y="36" width="60" height="158" rx="14" fill="#34d399" opacity="0.35"/>
          </g>
          <!-- Center Lightning Surge Emblem -->
          <polygon points="505,112 418,286 484,286 452,468 562,272 492,272" fill="url(#evBolt)" stroke="#ffffff" stroke-width="3"/>
          <!-- Energy nodes -->
          <circle cx="170" cy="210" r="11" fill="#34d399"/>
          <circle cx="790" cy="200" r="13" fill="#22d3ee"/>
          <circle cx="775" cy="390" r="9" fill="#fde047"/>
        </svg>`,
      };

    case 'fuel_oil':
      return {
        accent: '#f97316',
        accentSoft: 'rgba(249, 115, 22, 0.18)',
        bg1: '#0d0906',
        bg2: '#23160c',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="oilGlow" cx="50%" cy="48%" r="54%">
              <stop offset="0%" stop-color="#f97316" stop-opacity="0.4"/>
              <stop offset="55%" stop-color="#fbbf24" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#0d0906" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="oilDrop" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fde047"/>
              <stop offset="48%" stop-color="#f97316"/>
              <stop offset="100%" stop-color="#9a3412"/>
            </linearGradient>
            <linearGradient id="pumpBody" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#292018"/>
              <stop offset="100%" stop-color="#140f0b"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="430" ry="240" fill="url(#oilGlow)"/>
          <circle cx="480" cy="290" r="228" fill="none" stroke="#f97316" stroke-width="2" stroke-dasharray="12 10" opacity="0.34"/>
          <circle cx="480" cy="290" r="178" fill="none" stroke="#fbbf24" stroke-width="1.5" opacity="0.22"/>
          <!-- Modern Fuel Dispenser Station -->
          <g transform="translate(270, 120)">
            <rect x="0" y="0" width="210" height="330" rx="26" fill="url(#pumpBody)" stroke="#f97316" stroke-width="4"/>
            <rect x="26" y="34" width="158" height="92" rx="14" fill="#0c0a09" stroke="#fbbf24" stroke-width="2.5"/>
            <text x="105" y="76" text-anchor="middle" fill="#fbbf24" font-size="22" font-weight="900" font-family="ui-monospace, monospace">RON95 / OIL</text>
            <rect x="44" y="92" width="122" height="14" rx="7" fill="#f97316" opacity="0.85"/>
            <!-- Gauge bars -->
            <rect x="28" y="156" width="154" height="16" rx="8" fill="#fbbf24" opacity="0.24"/>
            <rect x="28" y="156" width="114" height="16" rx="8" fill="#f97316"/>
            <rect x="28" y="188" width="154" height="16" rx="8" fill="#fbbf24" opacity="0.18"/>
            <rect x="28" y="188" width="84" height="16" rx="8" fill="#fbbf24"/>
            <!-- Base pedestal -->
            <rect x="-16" y="324" width="242" height="22" rx="10" fill="#f97316"/>
            <!-- Fuel hose & nozzle -->
            <path d="M 210 95 C 268 95, 274 265, 232 285 C 206 298, 210 240, 210 218" fill="none" stroke="#fbbf24" stroke-width="10" stroke-linecap="round"/>
            <rect x="242" y="76" width="26" height="54" rx="8" fill="#f97316" stroke="#fde68a" stroke-width="2.5"/>
          </g>
          <!-- Hero Glowing Oil / Energy Droplet -->
          <g transform="translate(565, 136)">
            <path d="M 92 0 C 92 0, 184 128, 184 202 C 184 256, 142 296, 92 296 C 42 296, 0 256, 0 202 C 0 128, 92 0, 92 0 Z" fill="url(#oilDrop)" stroke="#fef08a" stroke-width="3.5"/>
            <path d="M 56 202 C 56 226, 72 246, 94 252" fill="none" stroke="#ffffff" stroke-width="8" stroke-linecap="round" opacity="0.68"/>
          </g>
          <!-- Floating market pills -->
          <g transform="translate(115, 200)">
            <rect x="0" y="0" width="122" height="44" rx="22" fill="rgba(249, 115, 22, 0.16)" stroke="#f97316" stroke-width="2"/>
            <text x="61" y="29" text-anchor="middle" fill="#fed7aa" font-size="18" font-weight="800" font-family="ui-monospace, monospace">BRENT</text>
          </g>
          <g transform="translate(755, 420)">
            <rect x="0" y="0" width="110" height="44" rx="22" fill="rgba(251, 191, 36, 0.16)" stroke="#fbbf24" stroke-width="2"/>
            <text x="55" y="29" text-anchor="middle" fill="#fef08a" font-size="18" font-weight="800" font-family="ui-monospace, monospace">WTI</text>
          </g>
        </svg>`,
      };

    case 'vehicles':
      return {
        accent: '#38bdf8',
        accentSoft: 'rgba(56, 189, 248, 0.18)',
        bg1: '#070b14',
        bg2: '#132038',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="vehGlow" cx="50%" cy="54%" r="55%">
              <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.38"/>
              <stop offset="55%" stop-color="#ef4444" stop-opacity="0.14"/>
              <stop offset="100%" stop-color="#070b14" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="carBody" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#1e293b"/>
              <stop offset="50%" stop-color="#334155"/>
              <stop offset="100%" stop-color="#0f172a"/>
            </linearGradient>
            <linearGradient id="speedArc" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stop-color="#38bdf8"/>
              <stop offset="65%" stop-color="#818cf8"/>
              <stop offset="100%" stop-color="#ef4444"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="310" rx="440" ry="225" fill="url(#vehGlow)"/>
          <!-- Digital Speedometer Gauge Arc -->
          <path d="M 225 320 A 255 255 0 0 1 735 320" fill="none" stroke="rgba(148, 163, 184, 0.2)" stroke-width="14" stroke-linecap="round"/>
          <path d="M 225 320 A 255 255 0 0 1 680 175" fill="none" stroke="url(#speedArc)" stroke-width="14" stroke-linecap="round"/>
          <!-- Speed Motion Lines -->
          <line x1="90" y1="255" x2="225" y2="255" stroke="#38bdf8" stroke-width="4" stroke-linecap="round" opacity="0.65"/>
          <line x1="120" y1="286" x2="210" y2="286" stroke="#38bdf8" stroke-width="3" stroke-linecap="round" opacity="0.4"/>
          <line x1="745" y1="255" x2="870" y2="255" stroke="#ef4444" stroke-width="4" stroke-linecap="round" opacity="0.55"/>
          <!-- Sleek Aerodynamic Coupe Silhouette -->
          <g transform="translate(165, 225)">
            <path d="M 48 152 L 96 104 L 222 54 C 296 36, 398 38, 468 78 L 575 112 C 612 122, 628 144, 628 168 L 628 190 L 36 190 L 36 172 C 36 160, 40 156, 48 152 Z" fill="url(#carBody)" stroke="#38bdf8" stroke-width="4.5" stroke-linejoin="round"/>
            <!-- Cabin Glass -->
            <path d="M 218 68 C 288 54, 378 56, 438 88 L 468 112 L 154 112 Z" fill="#0ea5e9" fill-opacity="0.28" stroke="#7dd3fc" stroke-width="2.5"/>
            <!-- Glowing Front LED Headlight -->
            <polygon points="552,126 616,136 606,154 544,142" fill="#e0f2fe" stroke="#38bdf8" stroke-width="2"/>
            <!-- Glowing Rear Crimson Taillight -->
            <rect x="44" y="132" width="44" height="16" rx="6" fill="#ef4444"/>
            <!-- Alloy Wheels -->
            <g transform="translate(158, 190)">
              <circle cx="0" cy="0" r="54" fill="#090d16" stroke="#94a3b8" stroke-width="8"/>
              <circle cx="0" cy="0" r="28" fill="#1e293b" stroke="#38bdf8" stroke-width="4"/>
              <circle cx="0" cy="0" r="9" fill="#38bdf8"/>
            </g>
            <g transform="translate(496, 190)">
              <circle cx="0" cy="0" r="54" fill="#090d16" stroke="#94a3b8" stroke-width="8"/>
              <circle cx="0" cy="0" r="28" fill="#1e293b" stroke="#38bdf8" stroke-width="4"/>
              <circle cx="0" cy="0" r="9" fill="#38bdf8"/>
            </g>
          </g>
          <!-- Road Horizon Line -->
          <line x1="110" y1="472" x2="850" y2="472" stroke="#38bdf8" stroke-width="3" opacity="0.45"/>
          <line x1="250" y1="490" x2="710" y2="490" stroke="#94a3b8" stroke-width="2" stroke-dasharray="28 18" opacity="0.35"/>
        </svg>`,
      };

    case 'people':
      return {
        accent: '#c084fc',
        accentSoft: 'rgba(192, 132, 252, 0.18)',
        bg1: '#0c0a1d',
        bg2: '#1f173d',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="pplGlow" cx="50%" cy="44%" r="54%">
              <stop offset="0%" stop-color="#c084fc" stop-opacity="0.42"/>
              <stop offset="55%" stop-color="#fbbf24" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#0c0a1d" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="heroFig" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#e9d5ff"/>
              <stop offset="55%" stop-color="#a855f7"/>
              <stop offset="100%" stop-color="#6b21a8"/>
            </linearGradient>
            <linearGradient id="sideFig" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#94a3b8"/>
              <stop offset="100%" stop-color="#334155"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="275" rx="420" ry="240" fill="url(#pplGlow)"/>
          <!-- Editorial Portrait Spotlight Rings -->
          <circle cx="480" cy="285" r="228" fill="none" stroke="#c084fc" stroke-width="2" stroke-dasharray="12 10" opacity="0.38"/>
          <circle cx="480" cy="285" r="176" fill="none" stroke="#fbbf24" stroke-width="1.8" opacity="0.32"/>
          <!-- Flanking People Silhouettes -->
          <g opacity="0.62">
            <circle cx="280" cy="240" r="46" fill="url(#sideFig)" stroke="#c084fc" stroke-width="2.5"/>
            <path d="M 192 430 C 192 356, 228 312, 280 312 C 332 312, 368 356, 368 430 Z" fill="url(#sideFig)" stroke="#c084fc" stroke-width="2.5"/>
            <circle cx="680" cy="240" r="46" fill="url(#sideFig)" stroke="#c084fc" stroke-width="2.5"/>
            <path d="M 592 430 C 592 356, 628 312, 680 312 C 732 312, 768 356, 768 430 Z" fill="url(#sideFig)" stroke="#c084fc" stroke-width="2.5"/>
          </g>
          <!-- Central Spotlight Hero Figure -->
          <g>
            <circle cx="480" cy="196" r="64" fill="url(#heroFig)" stroke="#fef08a" stroke-width="4"/>
            <path d="M 352 456 C 352 356, 404 294, 480 294 C 556 294, 608 356, 608 456 Z" fill="url(#heroFig)" stroke="#fef08a" stroke-width="4"/>
            <!-- Subtle executive collar accent -->
            <polygon points="452,296 480,356 508,296" fill="#0c0a1d" opacity="0.72"/>
            <polygon points="472,306 480,348 488,306" fill="#fbbf24"/>
          </g>
          <!-- Editorial Reticle Corners -->
          <path d="M 210 132 L 210 100 L 242 100" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M 750 132 L 750 100 L 718 100" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M 210 448 L 210 480 L 242 480" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round"/>
          <path d="M 750 448 L 750 480 L 718 480" fill="none" stroke="#fbbf24" stroke-width="3.5" stroke-linecap="round"/>
        </svg>`,
      };

    case 'corporate_ma':
      return {
        accent: '#fbbf24',
        accentSoft: 'rgba(251, 191, 36, 0.18)',
        bg1: '#0d0b1e',
        bg2: '#1d183b',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="maGlow" cx="50%" cy="48%" r="52%">
              <stop offset="0%" stop-color="#fbbf24" stop-opacity="0.34"/>
              <stop offset="60%" stop-color="#818cf8" stop-opacity="0.18"/>
              <stop offset="100%" stop-color="#0d0b1e" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="maGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="55%" stop-color="#f59e0b"/>
              <stop offset="100%" stop-color="#b45309"/>
            </linearGradient>
            <linearGradient id="maIndigo" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#a5b4fc"/>
              <stop offset="100%" stop-color="#4f46e5"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#maGlow)"/>
          <!-- Ascending quarterly revenue bars backdrop -->
          <g opacity="0.32">
            <rect x="150" y="340" width="54" height="140" rx="10" fill="#818cf8"/>
            <rect x="240" y="290" width="54" height="190" rx="10" fill="#818cf8"/>
            <rect x="666" y="220" width="54" height="260" rx="10" fill="#fbbf24"/>
            <rect x="756" y="150" width="54" height="330" rx="10" fill="#fde047"/>
          </g>
          <!-- Interlocking M&A Corporate Diamonds -->
          <g transform="translate(410, 290) rotate(45)">
            <rect x="-115" y="-115" width="230" height="230" rx="28" fill="rgba(15,23,42,0.82)" stroke="url(#maIndigo)" stroke-width="8"/>
          </g>
          <g transform="translate(550, 290) rotate(45)">
            <rect x="-115" y="-115" width="230" height="230" rx="28" fill="rgba(30,27,75,0.72)" stroke="url(#maGold)" stroke-width="8"/>
          </g>
          <!-- Synergy Crown Core -->
          <circle cx="480" cy="290" r="46" fill="url(#maGold)"/>
          <polygon points="456,302 464,272 480,288 496,272 504,302" fill="#451a03"/>
        </svg>`,
      };

    case 'macro_policy':
      return {
        accent: '#eab308',
        accentSoft: 'rgba(234, 179, 8, 0.18)',
        bg1: '#0c101a',
        bg2: '#1a2234',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="mpGlow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stop-color="#eab308" stop-opacity="0.36"/>
              <stop offset="100%" stop-color="#0c101a" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="mpGold" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stop-color="#fef08a"/>
              <stop offset="100%" stop-color="#ca8a04"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="285" rx="410" ry="235" fill="url(#mpGlow)"/>
          <!-- Scales of Fiscal & Monetary Policy -->
          <rect x="340" y="465" width="280" height="28" rx="12" fill="url(#mpGold)"/>
          <rect x="466" y="135" width="28" height="335" rx="8" fill="url(#mpGold)"/>
          <circle cx="480" cy="128" r="28" fill="#fef08a" stroke="#ca8a04" stroke-width="5"/>
          <!-- Balance Beam -->
          <line x1="210" y1="195" x2="750" y2="175" stroke="#fde047" stroke-width="10" stroke-linecap="round"/>
          <!-- Left Scale Pan -->
          <line x1="230" y1="195" x2="180" y2="325" stroke="#cbd5e1" stroke-width="3.5"/>
          <line x1="230" y1="195" x2="280" y2="325" stroke="#cbd5e1" stroke-width="3.5"/>
          <path d="M 150 325 Q 230 390 310 325 Z" fill="url(#mpGold)"/>
          <!-- Right Scale Pan -->
          <line x1="730" y1="175" x2="680" y2="305" stroke="#cbd5e1" stroke-width="3.5"/>
          <line x1="730" y1="175" x2="780" y2="305" stroke="#cbd5e1" stroke-width="3.5"/>
          <path d="M 650 305 Q 730 370 810 305 Z" fill="url(#mpGold)"/>
        </svg>`,
      };

    case 'consumer_retail':
      return {
        accent: '#fb7185',
        accentSoft: 'rgba(251, 113, 133, 0.18)',
        bg1: '#140914',
        bg2: '#291228',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="crGlow" cx="50%" cy="48%" r="52%">
              <stop offset="0%" stop-color="#fb7185" stop-opacity="0.38"/>
              <stop offset="60%" stop-color="#f59e0b" stop-opacity="0.16"/>
              <stop offset="100%" stop-color="#140914" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="crBag" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#fb7185"/>
              <stop offset="100%" stop-color="#e11d48"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#crGlow)"/>
          <!-- Upward demand trajectory -->
          <path d="M 120 430 Q 310 390 480 280 T 840 135" fill="none" stroke="#fbbf24" stroke-width="6" stroke-linecap="round" stroke-dasharray="12 10"/>
          <!-- Stylized Commerce Tote / Retail Cube -->
          <g transform="translate(335, 165)">
            <path d="M 85 55 C 85 -15 205 -15 205 55" fill="none" stroke="#fde047" stroke-width="12" stroke-linecap="round"/>
            <rect x="20" y="55" width="250" height="255" rx="30" fill="url(#crBag)" stroke="#ffe4e6" stroke-width="4"/>
            <circle cx="95" cy="100" r="12" fill="#ffe4e6"/>
            <circle cx="195" cy="100" r="12" fill="#ffe4e6"/>
            <!-- Growth tag inside bag -->
            <rect x="65" y="155" width="160" height="88" rx="18" fill="rgba(15,23,42,0.35)"/>
            <text x="145" y="212" text-anchor="middle" fill="#ffffff" font-size="44" font-weight="900">▲ +%</text>
          </g>
          <!-- Floating rating & commerce badges -->
          <circle cx="235" cy="220" r="34" fill="#fbbf24" opacity="0.9"/>
          <circle cx="735" cy="245" r="42" fill="#f43f5e" stroke="#ffe4e6" stroke-width="3"/>
        </svg>`,
      };

    case 'cyber_security':
      return {
        accent: '#2dd4bf',
        accentSoft: 'rgba(45, 212, 191, 0.18)',
        bg1: '#041417',
        bg2: '#0a292f',
        svg: `
        <svg viewBox="0 0 960 580" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="csGlow" cx="50%" cy="48%" r="52%">
              <stop offset="0%" stop-color="#2dd4bf" stop-opacity="0.4"/>
              <stop offset="60%" stop-color="#0ea5e9" stop-opacity="0.15"/>
              <stop offset="100%" stop-color="#041417" stop-opacity="0"/>
            </radialGradient>
            <linearGradient id="csShield" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#2dd4bf"/>
              <stop offset="100%" stop-color="#0284c7"/>
            </linearGradient>
          </defs>
          <ellipse cx="480" cy="290" rx="420" ry="240" fill="url(#csGlow)"/>
          <!-- Radar scan rings -->
          <circle cx="480" cy="290" r="230" fill="none" stroke="#2dd4bf" stroke-width="1.5" stroke-dasharray="8 10" opacity="0.32"/>
          <circle cx="480" cy="290" r="175" fill="none" stroke="#38bdf8" stroke-width="2" opacity="0.28"/>
          <!-- Cyber Shield -->
          <path d="M 480 95 L 650 162 V 292 C 650 398 576 472 480 505 C 384 472 310 398 310 292 V 162 Z" fill="rgba(8, 32, 38, 0.9)" stroke="url(#csShield)" stroke-width="7"/>
          <path d="M 480 132 L 616 186 V 288 C 616 372 558 434 480 462 C 402 434 344 372 344 288 V 186 Z" fill="url(#csShield)" opacity="0.2"/>
          <!-- Padlock Core -->
          <rect x="432" y="272" width="96" height="82" rx="16" fill="#2dd4bf"/>
          <path d="M 452 272 V 242 C 452 222 508 222 508 242 V 272" fill="none" stroke="#ccfbf1" stroke-width="12" stroke-linecap="round"/>
          <circle cx="480" cy="312" r="11" fill="#042f2e"/>
        </svg>`,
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
  styleTheme: PostImageStyleTheme;
  width: number;
  height: number;
}): string {
  const { headline, overviewLine, categoryLabel, geo, displayDate, illustration, styleTheme, width, height } = params;
  const isCompact = height <= 1080;
  const skin = buildCardSurfaceSkin(styleTheme, illustration);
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

  const metaFont = skin.monoMeta
    ? `'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace`
    : 'inherit';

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
    background: ${skin.bgCss};
    color: ${skin.headlineColor};
  }
  .accent-strip {
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 10px;
    background: ${skin.topStripCss};
    z-index: 4;
  }
  .inner-border {
    position: absolute;
    inset: 22px;
    pointer-events: none;
    z-index: 3;
    ${skin.innerFrameCss}
  }
  .frame {
    position: relative;
    width: 100%;
    height: 100%;
    padding: ${isCompact ? '44px 52px' : '54px 56px'};
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .grid-overlay {
    position: absolute;
    inset: 0;
    ${skin.patternCss}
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
    background: ${skin.brandMarkBg};
    color: ${skin.brandMarkText};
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
    color: ${skin.brandNameColor};
  }
  .meta-pills {
    display: flex;
    align-items: center;
    gap: 10px;
    font-family: ${metaFont};
  }
  .pill {
    padding: 9px 18px;
    border-radius: 999px;
    background: ${skin.pillBg};
    border: 1px solid ${skin.pillBorder};
    font-size: 18px;
    font-weight: 700;
    color: ${skin.pillText};
  }
  .pill-geo {
    background: ${skin.accentSoft};
    border-color: ${skin.accentBorder};
    color: ${skin.accentColor};
  }
  .visual-stage {
    position: relative;
    z-index: 2;
    flex: 1;
    min-height: ${isCompact ? '370px' : '520px'};
    margin: ${isCompact ? '16px 0' : '24px 0'};
    border-radius: ${skin.stageRadius};
    background: ${skin.stageBg};
    border: 1.5px solid ${skin.stageBorder};
    box-shadow: ${skin.stageShadow};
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
    background: ${skin.accentSoft};
    border-left: 5px solid ${skin.accentColor};
    color: ${skin.accentColor};
    font-size: 16px;
    font-weight: 800;
    letter-spacing: 1.6px;
    margin-bottom: 16px;
    font-family: ${metaFont};
  }
  .headline {
    font-size: ${headlineSize}px;
    font-weight: 900;
    line-height: 1.16;
    letter-spacing: -1px;
    color: ${skin.headlineColor};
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
    color: ${skin.overviewColor};
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .footer {
    margin-top: ${isCompact ? '18px' : '24px'};
    padding-top: 16px;
    border-top: 1px solid ${skin.footerBorder};
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 17px;
    color: ${skin.footerText};
    font-weight: 600;
  }
  .footer-brand {
    color: ${skin.footerStrong};
    font-weight: 800;
    font-family: ${metaFont};
  }
</style>
</head>
<body>
  <div class="accent-strip"></div>
  ${skin.innerFrameCss ? '<div class="inner-border"></div>' : ''}
  <div class="frame">
    <div class="grid-overlay"></div>

    <div class="top-bar">
      <div class="brand">
        <div class="brand-mark">${escapeHtml(getBrandShort())}</div>
        <div class="brand-name">${escapeHtml(getBrandName().toUpperCase())}</div>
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
      <div class="category-tag">${escapeHtml((skin.livePrefix || '') + categoryLabel)}</div>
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
  styleTheme?: PostImageStyleTheme | 'random';
}): Promise<string> {
  const { width, height } = getDimensions(options.aspect);
  const styleTheme = resolvePostImageStyleTheme(options.styleTheme);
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
    styleTheme,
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
    `Đã tạo ảnh News Card [${theme} | ${styleTheme}] (${width}x${height}) cho bài viết ${options.postId}: ${relPath}`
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
  options?: { aspect?: PostImageAspect; styleTheme?: PostImageStyleTheme | 'random' }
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
      styleTheme: options?.styleTheme || 'random',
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
      styleTheme: options?.styleTheme,
    });
  }

  const updatedPaths = replaceAutoGeneratedPostImage(existingPaths, newImagePath);
  db.prepare('UPDATE posts SET image_paths = ? WHERE id = ?').run(
    JSON.stringify(updatedPaths),
    row.id
  );

  return { imagePath: newImagePath, imagePaths: updatedPaths };
}
