/**
 * Ground-Truth Market Rates Service
 * Fetches live official Gold, Petrolimex Fuel, and Gas prices from
 * https://financial-news.ezerway.com/api/latest.json (cached 30 min in memory)
 * so AI-generated posts cite exact verified numbers instead of hallucinating.
 */

const DEFAULT_API_URL = 'https://financial-news.ezerway.com/api/latest.json';
const CACHE_TTL_MS = 30 * 60 * 1000;

interface LatestPricesPayload {
  generated_at: string;
  source: string;
  pages: { gold: string; oil: string; gas: string; news: string };
  widgets: Record<string, string>;
  gold?: { date: string | null; unit: string; highlights?: Record<string, any>; items?: any[] };
  oil?: { date: string | null; unit: string; highlights?: Record<string, any>; items?: any[] };
  gas?: { date: string | null; unit: string; highlights?: Record<string, any>; items?: any[] };
}

let cachedData: LatestPricesPayload | null = null;
let cachedAt = 0;

export async function fetchLatestMarketRates(): Promise<LatestPricesPayload | null> {
  if (cachedData && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedData;
  }

  const apiUrl = process.env.FINANCIAL_NEWS_API_URL?.trim() || DEFAULT_API_URL;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(apiUrl, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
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

function fmtNum(val: any): string {
  if (typeof val === 'number') return val.toLocaleString('vi-VN');
  if (typeof val === 'string' && /^\d+$/.test(val.trim())) {
    return Number(val.trim()).toLocaleString('vi-VN');
  }
  return String(val ?? '-');
}

function fmtDiff(diff: any): string {
  if (typeof diff !== 'number' || diff === 0) return '';
  return diff > 0 ? ` (▲ +${diff.toLocaleString('vi-VN')})` : ` (▼ ${diff.toLocaleString('vi-VN')})`;
}

export async function getMarketRateContextForTrend(
  trendTitle: string,
  targetLang: string
): Promise<{ commodity: 'gold' | 'oil' | 'gas'; contextText: string; pageUrl: string } | null> {
  const lower = (trendTitle || '').toLowerCase();
  let commodity: 'gold' | 'oil' | 'gas' | null = null;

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

  const isEn = targetLang === 'en';
  const baseOrigin = data.source || 'https://financial-news.ezerway.com';

  if (commodity === 'gold' && data.gold?.items?.length) {
    const top = data.gold.items.slice(0, 5);
    const lines = top.map(
      (r: any) =>
        `- ${r.tensp || r.masp}: ${isEn ? 'Buy' : 'Mua vào'} ${fmtNum(r.giamua)}${fmtDiff(r.giamua_diff)} | ${isEn ? 'Sell' : 'Bán ra'} ${fmtNum(r.giaban)}${fmtDiff(r.giaban_diff)} (${data.gold?.unit})`
    );
    const pageUrl = isEn ? `${baseOrigin}/en/gold/` : `${baseOrigin}/gold/`;
    return {
      commodity,
      pageUrl,
      contextText: `[DỮ LIỆU GIÁ VÀNG CHÍNH THỨC NGÀY ${data.gold.date || 'HÔM NAY'} TỪ FINANCIAL NEWS]\n${lines.join('\n')}\nTra cứu bảng giá đầy đủ: ${pageUrl}`,
    };
  }

  if (commodity === 'oil' && data.oil?.items?.length) {
    const top = data.oil.items.slice(0, 6);
    const lines = top.map(
      (r: any) =>
        `- ${r.title}: ${isEn ? 'Zone 1' : 'Vùng 1'} ${fmtNum(r.zone1_price)}đ${fmtDiff(r.zone1_price_diff)} | ${isEn ? 'Zone 2' : 'Vùng 2'} ${fmtNum(r.zone2_price)}đ${fmtDiff(r.zone2_price_diff)}`
    );
    const pageUrl = isEn ? `${baseOrigin}/en/oil/` : `${baseOrigin}/oil/`;
    return {
      commodity,
      pageUrl,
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
    const pageUrl = isEn ? `${baseOrigin}/en/gas/` : `${baseOrigin}/gas/`;
    return {
      commodity,
      pageUrl,
      contextText: `[DỮ LIỆU GIÁ GAS NGÀY ${data.gas.date || 'HÔM NAY'} TỪ FINANCIAL NEWS]\n${lines.join('\n')}\nTra cứu giá gas 34 tỉnh thành: ${pageUrl}`,
    };
  }

  return null;
}
