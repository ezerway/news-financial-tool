/**
 * Ground-Truth Market Rates Service
 * Fetches live official Gold, Petrolimex Fuel, and Gas prices from
 * https://financial-news.ezerway.com/api/latest.json (cached 30 min in memory)
 * so AI-generated posts cite exact verified numbers instead of hallucinating.
 */

const DEFAULT_API_URL = 'https://financial-news.ezerway.com/api/latest.json';
const CACHE_TTL_MS = 30 * 60 * 1000;

export type CommodityType = 'gold' | 'oil' | 'gas';

export interface LatestPricesPayload {
  generated_at: string;
  source: string;
  pages: { gold: string; oil: string; gas: string; news: string };
  widgets: Record<string, string>;
  gold?: { date: string | null; unit: string; highlights?: Record<string, any>; items?: any[] };
  oil?: { date: string | null; unit: string; highlights?: Record<string, any>; items?: any[] };
  gas?: { date: string | null; unit: string; highlights?: Record<string, any>; items?: any[] };
}

export interface CommoditySnapshot {
  commodity: CommodityType;
  date: string | null;
  unit: string;
  lines: string[];
  headlineSnippet: string;
  contextText: string;
  pageUrl: string;
  widgetUrl: string;
  itemCount: number;
}

let cachedData: LatestPricesPayload | null = null;
let cachedAt = 0;

export async function fetchLatestMarketRates(options?: {
  forceRefresh?: boolean;
}): Promise<LatestPricesPayload | null> {
  if (!options?.forceRefresh && cachedData && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedData;
  }

  const apiUrl = process.env.FINANCIAL_NEWS_API_URL?.trim() || DEFAULT_API_URL;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(apiUrl, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    clearTimeout(timer);

    if (!res.ok) return cachedData;
    const json = (await res.json()) as LatestPricesPayload;
    cachedData = json;
    cachedAt = Date.now();
    return json;
  } catch {
    return cachedData;
  }
}

export function fmtNum(val: any): string {
  if (typeof val === 'number') return val.toLocaleString('vi-VN');
  if (typeof val === 'string' && /^\d+$/.test(val.trim())) {
    return Number(val.trim()).toLocaleString('vi-VN');
  }
  return String(val ?? '-');
}

export function fmtDiff(diff: any): string {
  if (typeof diff !== 'number' || diff === 0) return '';
  return diff > 0 ? ` (▲ +${diff.toLocaleString('vi-VN')})` : ` (▼ ${diff.toLocaleString('vi-VN')})`;
}

export function buildCommoditySnapshot(
  commodity: CommodityType,
  data: LatestPricesPayload,
  targetLang: string = 'vi'
): CommoditySnapshot | null {
  const isEn = targetLang === 'en';
  const baseOrigin = (process.env.FINANCIAL_NEWS_SITE_URL || data.source || 'https://financial-news.ezerway.com').replace(/\/$/, '');
  const pageUrl = isEn ? `${baseOrigin}/en/${commodity}/` : `${baseOrigin}/${commodity}/`;
  const widgetUrl = isEn ? `${baseOrigin}/en/${commodity}/widget/` : `${baseOrigin}/${commodity}/widget/`;

  if (commodity === 'gold' && data.gold?.items?.length) {
    const top = data.gold.items.slice(0, 6);
    const lines = top.map(
      (r: any) =>
        `- ${r.tensp || r.masp}: ${isEn ? 'Buy' : 'Mua vào'} ${fmtNum(r.giamua)}${fmtDiff(r.giamua_diff)} | ${isEn ? 'Sell' : 'Bán ra'} ${fmtNum(r.giaban)}${fmtDiff(r.giaban_diff)} (${data.gold?.unit || 'nghìn đồng/lượng'})`
    );
    const first = top[0];
    const headlineSnippet = first
      ? `${first.tensp || first.masp}: Mua ${fmtNum(first.giamua)} - Bán ${fmtNum(first.giaban)} ${data.gold.unit || ''}`.trim()
      : '';
    return {
      commodity,
      date: data.gold.date || null,
      unit: data.gold.unit || 'nghìn đồng/lượng',
      lines,
      headlineSnippet,
      pageUrl,
      widgetUrl,
      itemCount: data.gold.items.length,
      contextText: `[DỮ LIỆU GIÁ VÀNG CHÍNH THỨC NGÀY ${data.gold.date || 'HÔM NAY'} TỪ FINANCIAL NEWS]\n${lines.join('\n')}\nTra cứu bảng giá đầy đủ: ${pageUrl}`,
    };
  }

  if (commodity === 'oil' && data.oil?.items?.length) {
    const top = data.oil.items.slice(0, 6);
    const lines = top.map(
      (r: any) =>
        `- ${r.title}: ${isEn ? 'Zone 1' : 'Vùng 1'} ${fmtNum(r.zone1_price)}đ${fmtDiff(r.zone1_price_diff)} | ${isEn ? 'Zone 2' : 'Vùng 2'} ${fmtNum(r.zone2_price)}đ${fmtDiff(r.zone2_price_diff)}`
    );
    const first = top[0];
    const headlineSnippet = first
      ? `${first.title}: Vùng 1 ${fmtNum(first.zone1_price)}đ/lít${fmtDiff(first.zone1_price_diff)}`
      : '';
    return {
      commodity,
      date: data.oil.date || null,
      unit: data.oil.unit || 'đồng/lít',
      lines,
      headlineSnippet,
      pageUrl,
      widgetUrl,
      itemCount: data.oil.items.length,
      contextText: `[DỮ LIỆU GIÁ XĂNG DẦU PETROLIMEX NGÀY ${data.oil.date || 'HÔM NAY'} TỪ FINANCIAL NEWS]\n${lines.join('\n')}\nTra cứu biểu đồ 30 ngày: ${pageUrl}`,
    };
  }

  if (commodity === 'gas' && data.gas?.items?.length) {
    const top = [data.gas.highlights?.hanoi, data.gas.highlights?.hcm].filter(Boolean);
    const rows = top.length > 0 ? top : data.gas.items.slice(0, 4);
    const lines = rows.map(
      (r: any) =>
        `- ${r.title}: 12kg ${fmtNum(r.type_1_price)}đ${fmtDiff(r.type_1_price_diff)} | 45kg ${fmtNum(r.type_2_price)}đ${fmtDiff(r.type_2_price_diff)}`
    );
    const first = rows[0];
    const headlineSnippet = first
      ? `${first.title}: Bình 12kg ${fmtNum(first.type_1_price)}đ${fmtDiff(first.type_1_price_diff)}`
      : '';
    return {
      commodity,
      date: data.gas.date || null,
      unit: data.gas.unit || 'đồng/bình',
      lines,
      headlineSnippet,
      pageUrl,
      widgetUrl,
      itemCount: data.gas.items.length,
      contextText: `[DỮ LIỆU GIÁ GAS NGÀY ${data.gas.date || 'HÔM NAY'} TỪ FINANCIAL NEWS]\n${lines.join('\n')}\nTra cứu giá gas 34 tỉnh thành: ${pageUrl}`,
    };
  }

  return null;
}

export async function getMarketRateContextForTrend(
  trendTitle: string,
  targetLang: string
): Promise<{ commodity: CommodityType; contextText: string; pageUrl: string } | null> {
  const lower = (trendTitle || '').toLowerCase();
  let commodity: CommodityType | null = null;

  if (/(giá vàng|vàng miếng|vàng sjc|vàng nhẫn|vàng 24k|\bsjc\b|\bpnj\b|\bdoji\b|gold price)/i.test(lower)) {
    commodity = 'gold';
  } else if (/(giá xăng|xăng dầu|ron 95|e5 ron 92|petrolimex|dầu diesel|fuel price)/i.test(lower)) {
    commodity = 'oil';
  } else if (/(giá gas|bình gas|gas 12kg|gas 45kg|\blpg\b)/i.test(lower)) {
    commodity = 'gas';
  }

  if (!commodity) return null;

  const data = await fetchLatestMarketRates();
  if (!data) return null;

  const snapshot = buildCommoditySnapshot(commodity, data, targetLang);
  if (!snapshot) return null;

  return {
    commodity: snapshot.commodity,
    contextText: snapshot.contextText,
    pageUrl: snapshot.pageUrl,
  };
}
