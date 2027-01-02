import { VideoSlideScript, sanitizeVideoTimestamp } from '../../video-script-generator';
import { getBrandName } from '@/lib/db';
import { VideoTemplateDefinition, VideoTemplateId, VideoTemplateMeta, TemplateRenderOptions } from './types';
import { modernDarkTemplate } from './template-modern-dark';
import { bloombergTerminalTemplate } from './template-bloomberg-terminal';
import { editorialMagazineTemplate } from './template-editorial-magazine';
import { neonCyberTemplate } from './template-neon-cyber';
import { crimsonBreakingTemplate } from './template-crimson-breaking';
import { emeraldWealthTemplate } from './template-emerald-wealth';
import { sunsetGradientTemplate } from './template-sunset-gradient';
import { kineticSwissTemplate } from './template-kinetic-swiss';
import { appleSpatialTemplate } from './template-apple-spatial';
import { prismKineticTemplate } from './template-prism-kinetic';
import { neoBrutalistTemplate } from './template-neo-brutalist';
import { cinemaNoirTemplate } from './template-cinema-noir';
import { origamiHorizonTemplate } from './template-origami-horizon';
import { liquidChromeTemplate } from './template-liquid-chrome';
import { viralSocialCardTemplate } from './template-viral-social-card';
import { acidRaveKineticTemplate } from './template-acid-rave-kinetic';
import { warmClayPodcastTemplate } from './template-warm-clay-podcast';
import { matchaQuietLuxuryTemplate } from './template-matcha-quiet-luxury';
import { retroY2kCrtTemplate } from './template-retro-y2k-crt';
import { cobaltMorningBriefTemplate } from './template-cobalt-morning-brief';
import { paperCollageScrapbookTemplate } from './template-paper-collage-scrapbook';

export * from './types';
export { modernDarkTemplate } from './template-modern-dark';
export { bloombergTerminalTemplate } from './template-bloomberg-terminal';
export { editorialMagazineTemplate } from './template-editorial-magazine';
export { neonCyberTemplate } from './template-neon-cyber';
export { crimsonBreakingTemplate } from './template-crimson-breaking';
export { emeraldWealthTemplate } from './template-emerald-wealth';
export { sunsetGradientTemplate } from './template-sunset-gradient';
export { kineticSwissTemplate } from './template-kinetic-swiss';
export { appleSpatialTemplate } from './template-apple-spatial';
export { prismKineticTemplate } from './template-prism-kinetic';
export { neoBrutalistTemplate } from './template-neo-brutalist';
export { cinemaNoirTemplate } from './template-cinema-noir';
export { origamiHorizonTemplate } from './template-origami-horizon';
export { liquidChromeTemplate } from './template-liquid-chrome';
export { viralSocialCardTemplate } from './template-viral-social-card';
export { acidRaveKineticTemplate } from './template-acid-rave-kinetic';
export { warmClayPodcastTemplate } from './template-warm-clay-podcast';
export { matchaQuietLuxuryTemplate } from './template-matcha-quiet-luxury';
export { retroY2kCrtTemplate } from './template-retro-y2k-crt';
export { cobaltMorningBriefTemplate } from './template-cobalt-morning-brief';
export { paperCollageScrapbookTemplate } from './template-paper-collage-scrapbook';

export interface TemplateStrings {
  htmlLang: string;
  introCategoryFallback: string;
  introTaglineFallback: string;
  introSpecialTag: string;
  headlineTag: string;
  headlineTimestamp: string;
  headlineCategoryFallback: string;
  headlineTimeFallback: string;
  headlineFooterText: string;
  headlineLatestBadge: string;
  contentBadge: string;
  contentSummaryBadge: string;
  contentTitleFallback: string;
  contentEmptyFallback: string;
  tickerRightText: string;
  outroThanks: string;
  outroHeadline: string;
  outroCtaFallback: string;
  outroSubFallback: string;
  outroBtn: string;
}

export const TEMPLATE_STRINGS: Record<string, TemplateStrings> = {
  vi: {
    htmlLang: 'vi',
    introCategoryFallback: 'BẢN TIN KHẨN CẤP',
    introTaglineFallback: 'Cập nhật những diễn biến kinh tế và chuyển động thị trường chấn động nhất.',
    introSpecialTag: 'BẢN TIN ĐẶC BIỆT',
    headlineTag: 'BREAKING',
    headlineTimestamp: 'THỜI SỰ 24H',
    headlineCategoryFallback: 'TIN NÓNG',
    headlineTimeFallback: 'HÔM NAY',
    headlineFooterText: 'Diễn biến nổi bật trong phiên hôm nay',
    headlineLatestBadge: 'DIỄN BIẾN MỚI NHẤT',
    contentBadge: 'DIỄN BIẾN MỚI',
    contentSummaryBadge: 'TỔNG HỢP',
    contentTitleFallback: 'DIỄN BIẾN & SỐ LIỆU',
    contentEmptyFallback: 'Nội dung đang được cập nhật liên tục từ các cơ quan báo chí chính thống.',
    tickerRightText: 'Theo dõi để nhận tin tức mới nhất',
    outroThanks: 'CẢM ƠN BẠN ĐÃ THEO DÕI',
    outroHeadline: 'Đừng bỏ lỡ chuyển động thị trường & tài chính',
    outroCtaFallback: 'Đăng ký kênh để không bỏ lỡ tin nóng!',
    outroSubFallback: 'Cập nhật tin tức tài chính, kinh tế & thị trường mỗi ngày.',
    outroBtn: 'FOLLOW NGAY',
  },
  en: {
    htmlLang: 'en',
    introCategoryFallback: 'MARKET BREAKING',
    introTaglineFallback: 'Latest economic developments and market movements.',
    introSpecialTag: 'SPECIAL REPORT',
    headlineTag: 'BREAKING',
    headlineTimestamp: 'MARKET 24H',
    headlineCategoryFallback: 'BREAKING NEWS',
    headlineTimeFallback: 'TODAY',
    headlineFooterText: 'Key highlights from today\'s market',
    headlineLatestBadge: 'LATEST DEVELOPMENTS',
    contentBadge: 'LATEST UPDATES',
    contentSummaryBadge: 'SUMMARY',
    contentTitleFallback: 'KEY DATA & HIGHLIGHTS',
    contentEmptyFallback: 'Content is being updated from official news sources.',
    tickerRightText: 'Follow for the latest market updates',
    outroThanks: 'THANKS FOR WATCHING',
    outroHeadline: 'Stay ahead with daily financial updates',
    outroCtaFallback: 'Follow for daily market updates',
    outroSubFallback: 'Market moves & insights daily',
    outroBtn: 'FOLLOW NOW',
  },
  ja: {
    htmlLang: 'ja',
    introCategoryFallback: 'マーケット速報',
    introTaglineFallback: '最新の経済動向と市場トレンドを速報でお届け。',
    introSpecialTag: '特別速報',
    headlineTag: '速報',
    headlineTimestamp: '24時間ニュース',
    headlineCategoryFallback: '注目ニュース',
    headlineTimeFallback: '本日',
    headlineFooterText: '本日の注目マーケット動向',
    headlineLatestBadge: '最新動向',
    contentBadge: '最新の動向',
    contentSummaryBadge: 'まとめ',
    contentTitleFallback: '重要データ・動向',
    contentEmptyFallback: '公式報道機関からの最新情報を更新中。',
    tickerRightText: '最新情報を随時お届け',
    outroThanks: 'ご視聴ありがとうございました',
    outroHeadline: '市場の最新動向をお見逃しなく',
    outroCtaFallback: '毎日の最新情報をフォロー',
    outroSubFallback: '最新の市場トレンドをお届け',
    outroBtn: '今すぐフォロー',
  },
};

export function getTemplateStrings(language?: string): TemplateStrings {
  const lang = (language || 'vi').toLowerCase();
  if (lang.startsWith('en')) return TEMPLATE_STRINGS.en;
  if (lang.startsWith('ja')) return TEMPLATE_STRINGS.ja;
  return TEMPLATE_STRINGS.vi;
}

export const TEMPLATES: Record<VideoTemplateId, VideoTemplateDefinition> = {
  modern_dark: modernDarkTemplate,
  bloomberg_terminal: bloombergTerminalTemplate,
  editorial_magazine: editorialMagazineTemplate,
  neon_cyber: neonCyberTemplate,
  crimson_breaking: crimsonBreakingTemplate,
  emerald_wealth: emeraldWealthTemplate,
  sunset_gradient: sunsetGradientTemplate,
  kinetic_swiss: kineticSwissTemplate,
  apple_spatial: appleSpatialTemplate,
  prism_kinetic: prismKineticTemplate,
  neo_brutalist: neoBrutalistTemplate,
  cinema_noir: cinemaNoirTemplate,
  origami_horizon: origamiHorizonTemplate,
  liquid_chrome: liquidChromeTemplate,
  viral_social_card: viralSocialCardTemplate,
  acid_rave_kinetic: acidRaveKineticTemplate,
  warm_clay_podcast: warmClayPodcastTemplate,
  matcha_quiet_luxury: matchaQuietLuxuryTemplate,
  retro_y2k_crt: retroY2kCrtTemplate,
  cobalt_morning_brief: cobaltMorningBriefTemplate,
  paper_collage_scrapbook: paperCollageScrapbookTemplate,
};

export const TEMPLATE_LIST: VideoTemplateDefinition[] = [
  matchaQuietLuxuryTemplate,
  retroY2kCrtTemplate,
  cobaltMorningBriefTemplate,
  paperCollageScrapbookTemplate,
  liquidChromeTemplate,
  viralSocialCardTemplate,
  acidRaveKineticTemplate,
  warmClayPodcastTemplate,
  neoBrutalistTemplate,
  cinemaNoirTemplate,
  origamiHorizonTemplate,
  kineticSwissTemplate,
  appleSpatialTemplate,
  prismKineticTemplate,
  modernDarkTemplate,
  bloombergTerminalTemplate,
  editorialMagazineTemplate,
  neonCyberTemplate,
  crimsonBreakingTemplate,
  emeraldWealthTemplate,
  sunsetGradientTemplate,
];

/**
 * Loại bỏ triệt để các dấu ba chấm (... hoặc …), tiền tố thừa ("Ý chính 1 2 3", "Ý 1:", "1.") và làm sạch text
 */
export function removeEllipsisAndCleanText(text: string): string {
  if (!text) return '';
  let clean = text
    .replace(/\.{2,}|…/g, '.') // Thay ... hoặc … bằng dấu chấm
    .replace(/\s*\.\s*\./g, '.')
    .replace(/^(?:[\s•\-\*]*(?:(?:ý\s*chính|ý|điểm|luận\s*điểm|mục)\s*\d+|ý\s*chính)[\s:.\-\/–—,]*\s*)+/i, '')
    .replace(/^(?:[\s•\-\*]*(?:nội\s*dung\s*(?:chi\s*tiết)?|tiêu\s*đề|tóm\s*tắt|detailed\s*content|summary|content)[\s:.\-\/–—,]*\s*)+/gi, '')
    .replace(/^[•\-\*]*\s*\d+[\.\:\)\-]\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean) {
    clean = clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return clean;
}

/**
 * Phân trang thông minh cho slide nội dung:
 * - Hiển thị hết 100% nội dung, tuyệt đối không cắt lửng, không ba chấm (...).
 * - Nếu 1 block quá dài (> 125 ký tự): tự động tách thành 2 câu/ý riêng biệt.
 * - Nếu slide không đủ chỗ chứa (vượt quá 120 ký tự tổng hoặc đã có 2 block): TỰ ĐỘNG THÊM SLIDE MỚI!
 *   (Mỗi slide tối đa 2 block ngắn, hoặc 1 block dài để chữ luôn to rõ ràng, không bao giờ bị chật chội).
 */
export function paginateContentFragments(fragments: string[], language?: string): string[][] {
  const cleanedList: string[] = [];

  for (const raw of fragments) {
    if (!raw || !raw.trim()) continue;
    const clean = removeEllipsisAndCleanText(raw);

    // Nếu một đoạn văn quá dài (trên 130 ký tự), tách thành 2 câu theo dấu chấm câu hoặc liên từ
    if (clean.length > 130) {
      const splitByDot = clean.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 0);
      if (splitByDot.length > 1) {
        for (const sub of splitByDot) {
          cleanedList.push(sub.trim());
        }
        continue;
      }

      // Chỉ tách tại dấu phẩy/chấm phẩy có khoảng trắng theo sau (hoặc dấu phẩy tiếng Nhật 、),
      // tuyệt đối không cắt giữa con số có dấu phẩy ngăn cách hàng nghìn / thập phân (vd: 1,850 hoặc 3,5%).
      const searchStart = 55;
      const searchSlice = clean.slice(searchStart, 115);
      const clauseMatch = searchSlice.match(/(?:[,;:]\s+|、)/);
      if (clauseMatch && clauseMatch.index !== undefined) {
        const splitPos = searchStart + clauseMatch.index + clauseMatch[0].trimEnd().length;
        const part1 = clean.substring(0, splitPos).trim();
        const part2 = clean.substring(splitPos).trim();
        if (part1 && part2) {
          cleanedList.push(part1);
          cleanedList.push(part2);
          continue;
        }
      }
    }

    cleanedList.push(clean);
  }

  if (cleanedList.length === 0) {
    const t = getTemplateStrings(language);
    return [[t.contentEmptyFallback]];
  }

  const pages: string[][] = [];
  let currentSlide: string[] = [];
  let currentLength = 0;

  for (const item of cleanedList) {
    const itemLen = item.length;

    // Nếu slide hiện tại đã có 2 block, hoặc thêm block này làm tổng ký tự vượt quá 120, hoặc item là block dài (> 70 ký tự)
    if (
      currentSlide.length >= 2 ||
      (currentSlide.length > 0 && currentLength + itemLen > 120) ||
      (currentSlide.length > 0 && itemLen > 70)
    ) {
      pages.push(currentSlide);
      currentSlide = [item];
      currentLength = itemLen;
    } else {
      currentSlide.push(item);
      currentLength += itemLen;
    }
  }

  if (currentSlide.length > 0) {
    pages.push(currentSlide);
  }

  return pages;
}

/**
 * Tính toán thời lượng video chuẩn xác linh hoạt dựa theo số lượng slide nội dung
 * Công thức: 12 giây cơ bản (Intro ~3.5s + Headline ~3.5s + Outro ~5.0s)
 *            + mỗi slide nội dung ~5.5 giây để người xem kịp đọc.
 * Giới hạn chặt chẽ trong khoảng từ 20 giây đến 60 giây.
 */
export function calculateVideoDuration(script: VideoSlideScript): number {
  const allFragments: string[] = [];
  for (const cs of script.contentSlides || []) {
    for (const f of cs.fragments || []) {
      if (f && f.trim()) {
        allFragments.push(f.trim());
      }
    }
  }

  const pages = paginateContentFragments(allFragments);
  const numPages = pages.length;

  // 12s cho phần khung (Intro + Headline + Outro), cộng thêm 5.5s cho mỗi slide nội dung
  const estimated = 12 + numPages * 5.5;

  // Giới hạn trong khoảng từ 20s đến 60s
  return Math.max(20, Math.min(60, Math.round(estimated)));
}

/**
 * Lấy danh sách metadata của tất cả templates có sẵn
 */
export function getAllVideoTemplates(): VideoTemplateMeta[] {
  return TEMPLATE_LIST.map(({ render, ...meta }) => meta);
}

/**
 * Chọn ngẫu nhiên một template ID
 */
export function getRandomTemplateId(): VideoTemplateId {
  const ids: VideoTemplateId[] = [
    'modern_dark',
    'bloomberg_terminal',
    'editorial_magazine',
    'neon_cyber',
    'crimson_breaking',
    'emerald_wealth',
    'sunset_gradient',
    'kinetic_swiss',
    'apple_spatial',
    'prism_kinetic',
    'neo_brutalist',
    'cinema_noir',
    'origami_horizon',
    'liquid_chrome',
    'viral_social_card',
    'acid_rave_kinetic',
    'warm_clay_podcast',
    'matcha_quiet_luxury',
    'retro_y2k_crt',
    'cobalt_morning_brief',
    'paper_collage_scrapbook',
  ];
  const randomIndex = Math.floor(Math.random() * ids.length);
  return ids[randomIndex];
}

/**
 * Lấy template definition theo ID hoặc random nếu ID là 'random' hoặc không tìm thấy
 */
export function resolveTemplate(templateId?: string): { template: VideoTemplateDefinition; resolvedId: VideoTemplateId } {
  if (!templateId || templateId === 'random' || !(templateId in TEMPLATES)) {
    const randomId = getRandomTemplateId();
    return { template: TEMPLATES[randomId], resolvedId: randomId };
  }
  const id = templateId as VideoTemplateId;
  return { template: TEMPLATES[id], resolvedId: id };
}

/**
 * Render HTML cho video dựa theo templateId (hoặc random)
 */
export function renderVideoTemplate(
  templateId: string | undefined,
  script: VideoSlideScript,
  options?: TemplateRenderOptions
): { html: string; usedTemplateId: VideoTemplateId; duration: number } {
  const duration = options?.duration || calculateVideoDuration(script);
  const resolvedOptions: TemplateRenderOptions = {
    ...options,
    duration,
  };
  const { template, resolvedId } = resolveTemplate(templateId);
  const t = getTemplateStrings(resolvedOptions.language);
  const safeScript: VideoSlideScript = {
    ...script,
    slide1: {
      ...script.slide1,
      timestamp: sanitizeVideoTimestamp(script.slide1?.timestamp, t.headlineTimeFallback),
    },
  };
  let html = template.render(safeScript, resolvedOptions);
  const brandName = getBrandName();
  if (brandName && brandName.toLowerCase() !== 'financial news') {
    const escapedUpper = brandName
      .toUpperCase()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    const escapedNormal = brandName
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
    html = html
      .replace(/FINANCIAL NEWS/g, escapedUpper)
      .replace(/Financial News/g, escapedNormal);
  }
  return { html, usedTemplateId: resolvedId, duration };
}
