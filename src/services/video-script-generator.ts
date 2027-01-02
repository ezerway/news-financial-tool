import { GoogleGenAI } from '@google/genai';
import { TrendItem, NewsArticle } from '@/types';
import { getSetting, logActivity, resolveTargetLanguage } from '@/lib/db';
import { resolveGeminiApiKey } from './ai-generator';
import { extractArticlesContent } from './article-extractor';
import { findExactNewsSources } from './crawler';
import { getOllamaConfig, queryOllama } from './ollama';

export interface VideoSlideScript {
  intro: {
    categoryLabel: string;
    mainTitle: string;
    tagline: string;
  };
  slide1: {
    category: string;
    headline: string;
    timestamp: string;
  };
  contentSlides: Array<{
    title: string;
    fragments: string[];
  }>;
  outro: {
    ctaText: string;
    subText: string;
  };
}

/**
 * Xóa sạch tất cả các từ cấm ("Google", "Slide", "Google Trends", "Trang trình bày")
 * và tiền tố đánh số thừa ("Ý chính 1:", "Ý 2:", "1.", ...)
 */
export function cleanForbiddenWords(text: string): string {
  if (!text) return '';
  return text
    .replace(/\bgoogle\s*trends\b/gi, 'Market Trends')
    .replace(/\bgoogle\b/gi, '')
    .replace(/\bslide\s*\d*\b/gi, 'News')
    .replace(/\bpresentation\b/gi, 'Report')
    .replace(/\btrang\s*trình\s*bày\b/gi, 'Bản tin')
    .replace(/スライド\s*\d*/g, 'ニュース')
    .replace(/(?:^|(?<=[.!?\n]))\s*[\s•\-\*]*(?:(?:ý\s*chính|ý|điểm|luận\s*điểm|mục)\s*\d+|ý\s*chính)[\s:.\-\/–—,]*\s*/gi, '')
    .replace(/^(?:[\s•\-\*]*(?:nội\s*dung\s*(?:chi\s*tiết)?|tiêu\s*đề|tóm\s*tắt|detailed\s*content|summary|content)[\s:.\-\/–—,]*\s*)+/gi, '')
    .replace(/\.{2,}|…/g, '.') // Loại bỏ hoàn toàn dấu ba chấm (...) và dấu lửng (…)
    .replace(/\s*\.\s*\./g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const UNKNOWN_TIMESTAMP_REGEX =
  /^(?:n\/a|na|tbd|none|null|undefined|nan|-+|—+)$|(?:không\s*xác\s*định|chưa\s*xác\s*định|chưa\s*rõ|không\s*rõ|thời\s*gian\s*không|ngày\s*không|chưa\s*có\s*(?:thời\s*gian|ngày)|không\s*có\s*(?:thời\s*gian|ngày|thông\s*tin)|unknown|unspecified|not\s*specified|undetermined|not\s*available|no\s*date|invalid\s*date|不明|未定|不詳|日時不明|時間不明)/i;

/**
 * Lọc các chuỗi timestamp rỗng hoặc placeholder không xác định do AI sinh ra
 * (vd: "Thời gian không xác định", "Không xác định", "Unknown", "N/A", "不明")
 */
export function sanitizeVideoTimestamp(raw: string | undefined, fallback: string): string {
  const cleaned = cleanForbiddenWords(raw || '').trim();
  if (!cleaned) return fallback;
  if (UNKNOWN_TIMESTAMP_REGEX.test(cleaned)) return fallback;
  return cleaned;
}

/**
 * Bọc các cụm số liệu + đơn vị bằng class `metric-nowrap` để chống ngắt dòng
 * Ví dụ: "10.000 tỷ", "+15.8%", "500 triệu USD", "85.000 đồng"
 */
export function wrapMetricsInHtml(text: string): string {
  if (!text) return '';
  // Đã có class metric-nowrap thì bỏ qua
  if (text.includes('metric-nowrap')) return text;

  // Regex phát hiện số liệu và đơn vị đi kèm:
  // (dấu +/- nếu có)(chữ số có chấm/phẩy)(khoảng trắng tùy chọn)(đơn vị đa ngôn ngữ: tỷ, triệu, nghìn, USD, VND, %, billion, million, bps, 円, 兆, 億, 万, v.v.)
  const metricRegex = /([+\-–]?\d+(?:[.,]\d+)*(?:\s*(?:%|tỷ|triệu|nghìn|USD|VND|đồng|đô|điểm|cổ phiếu|tấn|thùng|căn|vé|người|billion|million|trillion|bps|pts|points|yen|円|兆|億|万))(?:\s*(?:USD|VND|VNĐ|đồng|yen|円))?)/gi;

  return text.replace(metricRegex, (match) => {
    return `<span class="metric-nowrap font-bold text-amber-400">${match.trim()}</span>`;
  });
}

/**
 * Tạo kịch bản Slide Video 9:16 đa tầng (Gemini -> Alternate AI -> Smart Extractor Fallback)
 */
export async function generateVideoSlideScript(trend: TrendItem): Promise<VideoSlideScript> {
  // 1. Chuẩn bị nguồn bài báo gốc
  let exactArticles: NewsArticle[] = (trend.articles || []).filter(
    (a) => a.url && !a.url.includes('google.com')
  );

  if (exactArticles.length === 0) {
    exactArticles = await findExactNewsSources(trend.title, trend.geo || 'VN', 3);
  }

  // Đọc nội dung bài báo nếu chưa có
  const needsExtraction = exactArticles.some((a) => !a.content || a.content.length < 100);
  if (needsExtraction && exactArticles.length > 0) {
    try {
      exactArticles = await extractArticlesContent(exactArticles, trend.title);
    } catch { }
  }

  const targetLang = resolveTargetLanguage(trend.geo || 'VN');

  // 1. Tầng 1: Ưu tiên Ollama Local AI nếu cấu hình videoMode === 'primary'
  const ollamaConfig = getOllamaConfig();
  if (ollamaConfig.enabled && ollamaConfig.videoMode === 'primary') {
    try {
      logActivity('INFO', 'VIDEO_SCRIPT', `Chế độ Ollama Primary đang sinh kịch bản Slide (${ollamaConfig.videoModel}) cho: "${trend.title}" [${targetLang}]...`);
      const ollamaScript = await generateVideoSlideScriptWithOllama(trend, exactArticles, ollamaConfig.videoModel, targetLang);
      if (ollamaScript && ollamaScript.slide1?.headline) {
        logActivity('SUCCESS', 'VIDEO_SCRIPT', `Đã tạo kịch bản slide thành công qua Ollama Primary (${ollamaConfig.videoModel})`);
        return sanitizeAndFormatScript(ollamaScript, targetLang);
      }
    } catch (ollamaErr: any) {
      logActivity('WARN', 'VIDEO_SCRIPT', `Ollama Primary sinh slide không thành công (${ollamaErr?.message}), chuyển sang Gemini.`);
    }
  }

  // 2. Tầng 2: Google Gemini API
  const geminiApiKey = resolveGeminiApiKey();
  if (geminiApiKey) {
    try {
      logActivity('INFO', 'VIDEO_SCRIPT', `Đang sinh kịch bản Slide bằng Gemini AI [${targetLang.toUpperCase()}] cho: "${trend.title}"...`);
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });

      const articlesContext = exactArticles
        .map((a, i) => `Bài báo ${i + 1} (${a.source || 'Báo chí'} - "${a.title}"):\n${a.content?.slice(0, 3500) || a.snippet || ''}`)
        .join('\n\n');

      let prompt = '';
      if (targetLang === 'ja') {
        prompt = `
あなたは日本の経済・金融ニュースの専門編集者です。
以下の記事全文を精読し、9:16縦型ショート動画スライド用の重要ポイントを【3〜7項目】に要約してください。

テーマ: "${trend.title}"
地域: ${trend.geo || 'JP'}
言語: 日本語

記事内容:
${articlesContext || trend.title}

🚨 要約必須ルール:
1. 記事から事実と数値を正確に抽出し、3〜7個の明確な要約文（fragments）にまとめてください。
2. 各項目（fragment）は完全な1つの文とし、文末は句点（。）で終わること。
3. 禁止単語：「Google」「Slide」「スライド」は絶対に使用しないでください。
4. 項目の先頭に「1.」「2.」「・」「-」「要点1:」などの記号・番号を付けないこと。
5. 必ず以下のJSON形式のみを返してください（timestampは常に「最新情報」または「本日」とし、「不明」「未定」は絶対に使わないこと）:
{
  "intro": {
    "categoryLabel": "マーケット速報",
    "mainTitle": "Financial News",
    "tagline": "最新の経済・市場動向まとめ"
  },
  "slide1": {
    "category": "注目ニュース",
    "headline": "メインヘッドライン（15文字程度）",
    "timestamp": "最新情報"
  },
  "contentSlides": [
    {
      "title": "重要ポイントと最新数値",
      "fragments": [
        "事実と重要数値を簡潔に述べた文。",
        "背景や関連機関の動向を説明する文。",
        "市場や投資家への影響についての文。"
      ]
    }
  ],
  "outro": {
    "ctaText": "毎日のお金の情報をフォロー",
    "subText": "経済の最新トレンドをお届け"
  }
}
`;
      } else if (targetLang === 'en') {
        prompt = `
You are a professional financial & business news editor (Bloomberg / Reuters style).
Your task: Thoroughly read the articles below and summarize them into EXACTLY 3 TO 7 KEY TAKEAWAYS for a 9:16 vertical short video slide.

Topic: "${trend.title}"
Region: ${trend.geo || 'US'}
Language: English

Source Articles:
${articlesContext || trend.title}

🚨 MANDATORY RULES:
1. Extract key facts, data, percentages, and market context into 3 to 7 concise bullet points (fragments).
2. Each fragment MUST be a complete, punchy English sentence (15 to 25 words) ending with a period.
3. FORBIDDEN WORDS: Do NOT use "Google", "Slide", or "Presentation".
4. NO numbering or prefixes (do NOT use "1.", "•", "-", "Key 1:"). Write the summary statement directly.
5. Return ONLY a valid JSON (keep timestamp short like "Latest Update" or "Today"; NEVER output "Unknown", "N/A", or "Not specified"):
{
  "intro": {
    "categoryLabel": "MARKET BREAKING",
    "mainTitle": "Financial News",
    "tagline": "Top financial & market movements"
  },
  "slide1": {
    "category": "BREAKING NEWS",
    "headline": "Punchy headline summarizing the core event",
    "timestamp": "Latest Update"
  },
  "contentSlides": [
    {
      "title": "Key Highlights & Market Data",
      "fragments": [
        "Primary market movement reported with critical numbers and percentages.",
        "Catalysts and background driving the immediate business decision.",
        "Expected impact on investors, industry peers, and the wider economy."
      ]
    }
  ],
  "outro": {
    "ctaText": "Follow for daily financial updates",
    "subText": "Market moves & insights daily"
  }
}
`;
      } else {
        prompt = `
Bạn là biên tập viên tin tức kinh tế & tài chính chuyên nghiệp.
Nhiệm vụ của bạn: ĐỌC KỸ TOÀN BỘ BÀI BÁO dưới đây và TÓM TẮT THÀNH ĐÚNG TỪ 3 ĐẾN 7 Ý CHÍNH quan trọng nhất (để làm slide video ngắn 9:16).

Chủ đề: "${trend.title}"
Khu vực: ${trend.geo || 'VN'}
Thông tin bài báo nguồn:
${articlesContext || trend.title}

🚨 QUY TẮC TÓM TẮT BẮT BUỘC:
1. Đọc hiểu toàn diện bài viết, sau đó cô đọng thành ĐÚNG TỪ 3 ĐẾN 7 Ý CHÍNH (tổng số fragments trong contentSlides phải từ 3 đến 7 ý):
   - Ý 1: Diễn biến/Sự kiện cốt lõi quan trọng nhất kèm số liệu chủ đạo.
   - Ý 2: Nguyên nhân, bối cảnh hoặc động thái từ cơ quan/doanh nghiệp liên quan.
   - Ý 3: Tác động trực tiếp đến thị trường, nhà đầu tư hoặc nền kinh tế.
   - Ý 4 - 7 (nếu có thêm thông tin): Số liệu chi tiết bổ sung, dự báo hoặc khuyến nghị chuyên gia.
2. Mỗi ý chính (fragment) PHẢI LÀ MỘT CÂU VĂN HOÀN CHỈNH, ngắn gọn, súc tích (15 - 30 từ), ngữ pháp chuẩn và kết thúc bằng dấu chấm.
3. TUYỆT ĐỐI KHÔNG DÙNG DẤU BA CHẤM (... hoặc …), không viết câu lửng, không cắt ngang ý.
4. TUYỆT ĐỐI KHÔNG DÙNG TỪ CẤM: "Google", "Slide", "Trang trình bày".
5. TUYỆT ĐỐI KHÔNG thêm từ thừa hay tiền tố đánh số như "Ý chính 1:", "Ý chính 2:", "Ý 1:", "Ý 2:", "1.", "2.", "•", "-" vào đầu câu fragment. Hãy viết trực tiếp câu văn tóm tắt nội dung thông tin.
6. Cấu trúc kịch bản JSON chuẩn:
   - intro: Tiêu đề cố định "Financial News", categoryLabel chuyên nghiệp ("BẢN TIN THỊ TRƯỜNG"), tagline súc tích.
   - slide1: Headline sắc bén giật tít tóm tắt sự kiện chính (dưới 16 từ), timestamp luôn ngắn gọn như "Mới nhất" hoặc "Hôm nay" (tuyệt đối KHÔNG ghi "Thời gian không xác định", "Không xác định" hay "N/A").
   - contentSlides: Chứa danh sách 3 đến 7 ý chính (fragments) đã tóm tắt ở trên, mỗi fragment là một câu độc lập, không có tiền tố thừa.
   - outro: ctaText "Đăng ký kênh để nhận tin mỗi ngày", subText "Cập nhật chuyển động kinh tế mỗi ngày".

Trả về DUY NHẤT một JSON hợp lệ dạng:
{
  "intro": {
    "categoryLabel": "BẢN TIN THỊ TRƯỜNG",
    "mainTitle": "Financial News",
    "tagline": "Chuyển động tài chính & kinh tế nóng nhất"
  },
  "slide1": {
    "category": "TIN NÓNG",
    "headline": "Tiêu đề giật tít tóm tắt sự kiện",
    "timestamp": "Cập nhật mới nhất"
  },
  "contentSlides": [
    {
      "title": "Diễn biến & Số liệu",
      "fragments": [
        "Diễn biến chính kèm số liệu nổi bật.",
        "Nguyên nhân xuất phát từ các động thái điều chỉnh của các bên liên quan.",
        "Tác động lan tỏa trực tiếp đến thị trường tài chính và tâm lý các nhà đầu tư.",
        "Giới chuyên gia khuyến nghị tiếp tục theo dõi sát các chỉ số trong các phiên tới."
      ]
    }
  ],
  "outro": {
    "ctaText": "Đăng ký kênh để nhận tin mỗi ngày",
    "subText": "Cảm ơn bạn đã theo dõi bản tin"
  }
}
`;
      }

      const modelsToTry = [
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
        'gemini-3.8-flash',
        'gemini-flash-latest'
      ];

      for (const modelName of modelsToTry) {
        try {
          const res = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
          });
          if (res.text) {
            const cleaned = res.text.replace(/```json/g, '').replace(/```/g, '').trim();
            const parsed = JSON.parse(cleaned) as VideoSlideScript;
            if (parsed.intro && parsed.slide1 && Array.isArray(parsed.contentSlides)) {
              logActivity('SUCCESS', 'VIDEO_SCRIPT', `Đã tạo kịch bản slide thành công qua Gemini (${modelName}) [${targetLang}]`);
              return sanitizeAndFormatScript(parsed, targetLang);
            }
          }
        } catch (mErr: any) {
          // Thử model tiếp theo
        }
      }
    } catch (apiErr: any) {
      logActivity('WARN', 'VIDEO_SCRIPT', `Gemini API không phản hồi: ${apiErr?.message}, chuyển sang tầng dự phòng.`);
    }
  }

  // 3. Tầng 3: Ollama Local AI Fallback (VPS) - kích hoạt khi videoMode !== 'disabled' hoặc khi không có/hết quota Gemini
  if (ollamaConfig.enabled && ollamaConfig.videoMode !== 'disabled') {
    try {
      logActivity('INFO', 'VIDEO_SCRIPT', `Đang sinh kịch bản Slide dự phòng bằng Ollama Local AI (${ollamaConfig.videoModel}) cho: "${trend.title}" [${targetLang}]...`);
      const ollamaScript = await generateVideoSlideScriptWithOllama(trend, exactArticles, ollamaConfig.videoModel, targetLang);
      if (ollamaScript && ollamaScript.slide1?.headline) {
        logActivity('SUCCESS', 'VIDEO_SCRIPT', `Đã tạo kịch bản slide thành công qua Ollama Local AI (${ollamaConfig.videoModel})`);
        return sanitizeAndFormatScript(ollamaScript, targetLang);
      }
    } catch (ollamaErr: any) {
      logActivity('WARN', 'VIDEO_SCRIPT', `Ollama sinh kịch bản slide không thành công (${ollamaErr?.message}), chuyển sang Smart Extractor Fallback.`);
    }
  }

  // 4. Tầng 4: Smart Extractor Fallback (100% Offline, không phụ thuộc API ngoài)
  logActivity('INFO', 'VIDEO_SCRIPT', `Sử dụng Smart Extractor Fallback để tạo kịch bản slide từ bài báo nguồn.`);
  return createSmartFallbackScript(trend, exactArticles, targetLang);
}

/**
 * Sinh kịch bản Slide Video 9:16 bằng mô hình Ollama cục bộ (qwen2.5:3b)
 */
async function generateVideoSlideScriptWithOllama(
  trend: TrendItem,
  exactArticles: NewsArticle[],
  customModel?: string,
  targetLang: string = 'vi'
): Promise<VideoSlideScript | null> {
  const config = getOllamaConfig();
  const targetModel = customModel || config.videoModel || config.model;

  const articlesContext = exactArticles
    .slice(0, 3)
    .map((a, i) => `[${a.source || 'Báo chí'}] ${a.title}:\n${(a.content || a.snippet || '').slice(0, 700)}`)
    .join('\n\n');

  let system = '';
  let prompt = '';

  if (targetLang === 'ja') {
    system = `あなたはプロの経済・金融ニュース編集者です。
与えられたニュース記事を読み、9:16縦型動画スライド用の要約を作成してください（最も重要な事実と数値を3〜5個の重要ポイントにまとめる）。

ルール:
1. 各要約（fragment）は完全な日本語の1文（30〜50文字程度）、文末は句点（。）で終わること。
2. 省略記号（…）や中途半端な文は禁止。
3. 禁止単語：「Google」「Slide」「スライド」は使用しないこと。
4. 文頭に「要点1:」「1.」「・」「-」などの記号・番号は付けないこと。
5. 必ず以下の有効なJSON形式のみを返してください:
{
  "intro": {
    "categoryLabel": "マーケット速報",
    "mainTitle": "Financial News",
    "tagline": "最新の経済・市場動向まとめ"
  },
  "slide1": {
    "category": "注目ニュース",
    "headline": "メインヘッドライン（15文字程度）",
    "timestamp": "最新情報"
  },
  "contentSlides": [
    {
      "title": "重要ポイントと最新数値",
      "fragments": [
        "主要な出来事と重要数値を簡潔に述べた文。",
        "背景や関連機関の動向を説明する文。",
        "市場や投資家への影響についての文。"
      ]
    }
  ],
  "outro": {
    "ctaText": "毎日のお金の情報をフォロー",
    "subText": "経済の最新トレンドをお届け"
  }
}`;

    prompt = `トレンドテーマ: "${trend.title}"
地域: ${trend.geo || 'JP'}

ニュース記事情報:
${articlesContext || trend.title}

上記ルールに従い、日本語のJSON形式で返してください:`;
  } else if (targetLang === 'en') {
    system = `You are a professional financial & business news editor.
Your task: Read the provided articles and create a 9:16 vertical short video slide script with EXACTLY 3 TO 5 KEY HIGHLIGHTS containing facts and figures.

RULES:
1. Each key point (fragment) must be a punchy, complete English sentence (15-25 words) ending with a period.
2. NEVER use ellipses (...) or incomplete sentences.
3. NEVER use words like "Google", "Slide", or "Presentation".
4. NEVER prefix lines with numbering like "Key 1:", "1.", "•", or "-". Write the direct summary sentence.
5. You MUST return ONLY valid JSON in this exact structure:
{
  "intro": {
    "categoryLabel": "MARKET BREAKING",
    "mainTitle": "Financial News",
    "tagline": "Top financial & market movements"
  },
  "slide1": {
    "category": "BREAKING NEWS",
    "headline": "Concise breaking news headline",
    "timestamp": "Latest"
  },
  "contentSlides": [
    {
      "title": "Key Highlights & Market Data",
      "fragments": [
        "Primary market movement reported with critical numbers and percentages.",
        "Catalysts and background driving the immediate business decision.",
        "Expected impact on investors, industry peers, and the wider economy."
      ]
    }
  ],
  "outro": {
    "ctaText": "Follow for daily financial updates",
    "subText": "Market moves & insights daily"
  }
}`;

    prompt = `Trend Topic: "${trend.title}"
Region: ${trend.geo || 'US'}

Source Articles:
${articlesContext || trend.title}

Generate the video script in English matching the JSON format:`;
  } else {
    system = `Bạn là biên tập viên tin tức kinh tế, tài chính & xã hội chuyên nghiệp.
Nhiệm vụ của bạn: Đọc kỹ thông tin bài báo và tạo kịch bản video dọc 9:16 gồm ĐÚNG TỪ 3 ĐẾN 5 Ý CHÍNH quan trọng nhất chứa số liệu thực tế, mốc thời gian.

NGUYÊN TẮC BẮT BUỘC:
1. Mỗi ý chính (fragment) là 1 câu văn súc tích (15 - 25 từ), chuẩn ngữ pháp, kết thúc bằng dấu chấm.
2. TUYỆT ĐỐI KHÔNG dùng dấu ba chấm (... hoặc …), không viết câu lửng.
3. TUYỆT ĐỐI KHÔNG dùng từ: "Google", "Slide", "Trang trình bày".
4. TUYỆT ĐỐI KHÔNG thêm từ thừa hay tiền tố đánh số như "Ý chính 1:", "Ý 2:", "1.", "2.", "•", "-" vào đầu câu. Viết trực tiếp câu văn tóm tắt nội dung thông tin.
5. BẮT BUỘC trả về DUY NHẤT một JSON hợp lệ:
{
  "intro": {
    "categoryLabel": "BẢN TIN THỊ TRƯỜNG",
    "mainTitle": "Financial News",
    "tagline": "Chuyển động tài chính & kinh tế nóng nhất"
  },
  "slide1": {
    "category": "TIN NÓNG",
    "headline": "Tiêu đề giật tít ngắn gọn",
    "timestamp": "Mới nhất"
  },
  "contentSlides": [
    {
      "title": "Diễn biến & Số liệu",
      "fragments": [
        "Diễn biến chính kèm số liệu nổi bật.",
        "Nguyên nhân xuất phát từ động thái điều chỉnh của các bên liên quan.",
        "Tác động lan tỏa đến thị trường và phản ứng thận trọng của nhà đầu tư."
      ]
    }
  ],
  "outro": {
    "ctaText": "Đăng ký kênh để nhận tin mỗi ngày",
    "subText": "Cảm ơn bạn đã theo dõi bản tin"
  }
}`;

    prompt = `Chủ đề xu hướng: "${trend.title}"
Khu vực: ${trend.geo || 'VN'}

Thông tin bài báo nguồn:
${articlesContext || trend.title}

Hãy tạo kịch bản JSON theo đúng định dạng:`;
  }

  const response = await queryOllama(prompt, {
    model: targetModel,
    system,
    temperature: 0.3,
    numPredict: 500,
    timeoutMs: Math.max(config.timeoutMs, 75000),
  });

  const jsonMatch = response.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    const parsed = JSON.parse(jsonMatch[0]) as VideoSlideScript;
    if (parsed.intro && parsed.slide1 && Array.isArray(parsed.contentSlides)) {
      return parsed;
    }
  }

  return null;
}

const LOCALIZED_DEFAULTS: Record<string, {
  introCategory: string;
  introTagline: string;
  slide1Category: string;
  slide1Headline: string;
  slide1Timestamp: string;
  contentTitle: string;
  outroCta: string;
  outroSub: string;
  fallbackFrag1: string;
  fallbackFrag2: string;
}> = {
  vi: {
    introCategory: 'BẢN TIN TÀI CHÍNH',
    introTagline: 'Cập nhật tin tức thị trường mới nhất',
    slide1Category: 'TIN NÓNG THỊ TRƯỜNG',
    slide1Headline: 'Tiêu điểm tài chính',
    slide1Timestamp: 'Mới nhất',
    contentTitle: 'Diễn biến & Số liệu',
    outroCta: 'Đăng ký kênh để nhận tin mỗi ngày',
    outroSub: 'Theo dõi để cập nhật tin tài chính sớm nhất',
    fallbackFrag1: 'Các số liệu và dữ liệu liên quan đang tiếp tục được giới phân tích theo dõi sát sao.',
    fallbackFrag2: 'Khuyến nghị theo dõi diễn biến tiếp theo để nắm bắt kịp thời các cơ hội thị trường.',
  },
  en: {
    introCategory: 'MARKET BREAKING',
    introTagline: 'Latest Business & Financial Insights',
    slide1Category: 'BREAKING NEWS',
    slide1Headline: 'Market Focus',
    slide1Timestamp: 'Latest Update',
    contentTitle: 'Key Highlights & Market Data',
    outroCta: 'Follow for daily financial updates',
    outroSub: 'Market moves & insights daily',
    fallbackFrag1: 'Key market metrics and data indicators remain closely monitored by analysts.',
    fallbackFrag2: 'Investors are advised to track subsequent developments for emerging market opportunities.',
  },
  ja: {
    introCategory: 'マーケット速報',
    introTagline: '最新の経済・市場動向まとめ',
    slide1Category: '注目ニュース',
    slide1Headline: 'マーケット最新動向',
    slide1Timestamp: '最新情報',
    contentTitle: '重要ポイントと最新数値',
    outroCta: '毎日のお金の情報をフォロー',
    outroSub: '経済の最新トレンドをお届け',
    fallbackFrag1: '関連する主要指標や市場データについて、専門家による分析が続けられています。',
    fallbackFrag2: '今後の市場機会を捉えるため、引き続き最新の動向を注視することが推奨されます。',
  },
};

/**
 * Hậu kiểm và làm sạch kịch bản (Xóa từ cấm, tiền tố "Ý chính 1 2 3" thừa + Bọc metric chống ngắt dòng + Chuẩn hóa 3-7 ý chính)
 */
export function sanitizeAndFormatScript(script: VideoSlideScript, targetLang = 'vi'): VideoSlideScript {
  const loc = LOCALIZED_DEFAULTS[targetLang] || LOCALIZED_DEFAULTS.en;
  // Gom và làm sạch tất cả fragments để đảm bảo đúng từ 3 đến 7 ý chính chất lượng
  const allFragments: string[] = [];
  for (const cs of script.contentSlides || []) {
    for (const f of cs.fragments || []) {
      if (!f) continue;
      let clean = cleanForbiddenWords(f.trim())
        .replace(/^(?:[\s•\-\*]*(?:(?:ý\s*chính|ý|điểm|luận\s*điểm|mục)\s*\d+|ý\s*chính)[\s:.\-\/–—,]*\s*)+/i, '')
        .replace(/^(?:[\s•\-\*]*(?:nội\s*dung\s*(?:chi\s*tiết)?|tiêu\s*đề|tóm\s*tắt|detailed\s*content|summary|content)[\s:.\-\/–—,]*\s*)+/gi, '')
        .replace(/^[•\-\*]*\s*\d+[\.\:\)\-]\s+/i, '')
        .replace(/\.{2,}|…/g, '.')
        .replace(/\s*\.\s*\./g, '.')
        .replace(/\s+/g, ' ')
        .trim();

      if (clean) {
        clean = clean.charAt(0).toUpperCase() + clean.slice(1);
      }

      if (clean.length >= 10) {
        if (!/[.!?。]$/.test(clean)) {
          clean += targetLang === 'ja' ? '。' : '.';
        }
        if (!allFragments.includes(clean)) {
          allFragments.push(clean);
        }
      }
    }
  }

  // Chuẩn hóa: Giữ tối đa 7 ý chính quan trọng nhất
  const targetFragments = allFragments.slice(0, 7);

  // Đảm bảo tối thiểu 3 ý chính
  if (targetFragments.length < 3) {
    if (targetFragments.length === 1) {
      targetFragments.push(loc.fallbackFrag1);
      targetFragments.push(loc.fallbackFrag2);
    } else if (targetFragments.length === 2) {
      targetFragments.push(loc.fallbackFrag2);
    } else if (targetFragments.length === 0) {
      targetFragments.push(loc.fallbackFrag1);
      targetFragments.push(loc.fallbackFrag2);
      targetFragments.push(
        targetLang === 'ja'
          ? '最新情報に基づき、慎重な投資判断が求められています。'
          : targetLang === 'en'
          ? 'Investors are encouraged to remain cautious and monitor latest signals.'
          : 'Nhà đầu tư được khuyến nghị thận trọng và theo sát các tín hiệu mới nhất.'
      );
    }
  }

  return {
    intro: {
      categoryLabel: cleanForbiddenWords(script.intro?.categoryLabel || loc.introCategory),
      mainTitle: 'Financial News',
      tagline: cleanForbiddenWords(script.intro?.tagline || loc.introTagline),
    },
    slide1: {
      category: cleanForbiddenWords(script.slide1?.category || loc.slide1Category),
      headline: cleanForbiddenWords(script.slide1?.headline || loc.slide1Headline),
      timestamp: sanitizeVideoTimestamp(script.slide1?.timestamp, loc.slide1Timestamp),
    },
    contentSlides: [
      {
        title: cleanForbiddenWords(script.contentSlides?.[0]?.title || loc.contentTitle),
        fragments: targetFragments.map((frag) => wrapMetricsInHtml(frag)),
      },
    ],
    outro: {
      ctaText: loc.outroCta,
      subText: cleanForbiddenWords(script.outro?.subText || loc.outroSub),
    },
  };
}

/**
 * Thuật toán Extractive Summarization: Tự động đọc bài viết và tóm tắt thành đúng 3-7 ý chính
 * có trọng số cao nhất (dùng khi chạy Offline hoặc không có Gemini AI).
 */
function createSmartFallbackScript(trend: TrendItem, articles: NewsArticle[], targetLang = 'vi'): VideoSlideScript {
  const loc = LOCALIZED_DEFAULTS[targetLang] || LOCALIZED_DEFAULTS.en;
  const cleanTitle = cleanForbiddenWords(trend.title);
  const titleKeywords = cleanTitle
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);

  interface ScoredSentence {
    text: string;
    score: number;
    originalOrder: number;
  }

  const scoredList: ScoredSentence[] = [];
  const seen = new Set<string>();
  let globalOrder = 0;

  // 1. Quét toàn bộ nội dung các bài báo nguồn
  for (const art of articles) {
    const rawText = (art.content || art.snippet || '').replace(/\r?\n+/g, ' ');
    const sentences = rawText.split(/(?<=[.!?])\s+/);

    for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
      let clean = cleanForbiddenWords(sentences[sIdx].trim())
        .replace(/\.{2,}|…/g, '.')
        .replace(/\s*\.\s*\./g, '.')
        .replace(/\s+/g, ' ')
        .trim();

      // Lọc câu có độ dài chuẩn (từ 25 đến 160 ký tự) và không phải câu điều hướng
      if (clean.length < 25 || clean.length > 160) continue;
      if (/^(quảng cáo|chia sẻ|theo dõi|đọc thêm|xem thêm|bình luận|nguồn:|ảnh:|video:|liên quan:|bài viết)/i.test(clean)) continue;

      if (!/[.!?]$/.test(clean)) clean += '.';

      const norm = clean.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);

      let score = 0;

      // Điểm vị trí: Đoạn đầu (Sapo) của bài báo là tóm tắt quan trọng nhất
      if (sIdx === 0) score += 6;
      else if (sIdx <= 2) score += 4;
      else if (sIdx <= 5) score += 2;

      // Điểm số liệu tài chính (% / tỷ / triệu / USD / điểm / tăng / giảm...)
      if (/(\d+(?:[.,]\d+)?\s*(?:%|tỷ|triệu|nghìn|USD|VND|đồng|đô|điểm|cổ phiếu|tấn|thùng))/i.test(clean)) {
        score += 5;
      }
      if (/(tăng|giảm|đạt|vượt|lãi|lỗ|kỷ lục|phục hồi|doanh thu|lợi nhuận|dự báo|khuyến nghị)/i.test(clean)) {
        score += 3;
      }

      // Điểm khớp từ khóa xu hướng
      for (const kw of titleKeywords) {
        if (norm.includes(kw)) {
          score += 2;
        }
      }

      scoredList.push({
        text: clean,
        score,
        originalOrder: globalOrder++,
      });
    }
  }

  // 2. Bổ sung từ snippet hoặc tiêu đề bài báo nếu bài viết chưa đủ câu
  if (scoredList.length < 3 && articles.length > 0) {
    for (const art of articles) {
      let text = cleanForbiddenWords(art.snippet || art.title);
      if (text && text.length >= 25 && !seen.has(text.toLowerCase())) {
        if (!/[.!?]$/.test(text)) text += '.';
        seen.add(text.toLowerCase());
        scoredList.push({ text, score: 5, originalOrder: globalOrder++ });
      }
    }
  }

  // 3. Fallback tối thiểu nếu hoàn toàn không có bài báo
  if (scoredList.length === 0) {
    if (targetLang === 'ja') {
      scoredList.push({
        text: `「${cleanTitle}」に関する最新の市場動向が投資家の間で注目を集めています。`,
        score: 10,
        originalOrder: 0,
      });
      scoredList.push({
        text: `関連する主要指標や市場データについて最新の動向が報告されています。`,
        score: 8,
        originalOrder: 1,
      });
      scoredList.push({
        text: `今後の市場展開に備え、引き続き最新情報の注視が推奨されています。`,
        score: 6,
        originalOrder: 2,
      });
    } else if (targetLang === 'en') {
      scoredList.push({
        text: `Topic "${cleanTitle}" is attracting significant market and investor attention.`,
        score: 10,
        originalOrder: 0,
      });
      scoredList.push({
        text: `Key economic indicators and market data continue to reflect recent developments.`,
        score: 8,
        originalOrder: 1,
      });
      scoredList.push({
        text: `Market analysts advise investors to monitor upcoming signals and price movements.`,
        score: 6,
        originalOrder: 2,
      });
    } else {
      scoredList.push({
        text: `Chủ đề "${cleanTitle}" đang thu hút sự quan tâm lớn từ giới đầu tư và thị trường tài chính.`,
        score: 10,
        originalOrder: 0,
      });
      scoredList.push({
        text: `Các chỉ số và dữ liệu diễn biến liên tục được cập nhật theo sát các động thái mới nhất.`,
        score: 8,
        originalOrder: 1,
      });
      scoredList.push({
        text: `Giới chuyên gia khuyến nghị nhà đầu tư theo dõi sát các mốc biến động quan trọng.`,
        score: 6,
        originalOrder: 2,
      });
    }
  }

  // Lấy top câu có điểm cao nhất: từ 3 đến tối đa 7 ý chính
  const targetCount = Math.max(3, Math.min(7, scoredList.length));
  const topScored = scoredList
    .sort((a, b) => b.score - a.score)
    .slice(0, targetCount);

  // Sắp xếp lại theo thứ tự ban đầu để đảm bảo mạch tin tức tự nhiên
  topScored.sort((a, b) => a.originalOrder - b.originalOrder);

  const fragments = topScored.map((item) => wrapMetricsInHtml(item.text));

  return {
    intro: {
      categoryLabel: loc.introCategory,
      mainTitle: 'Financial News',
      tagline: loc.introTagline,
    },
    slide1: {
      category: loc.slide1Category,
      headline: cleanTitle,
      timestamp: loc.slide1Timestamp,
    },
    contentSlides: [
      {
        title: loc.contentTitle,
        fragments,
      },
    ],
    outro: {
      ctaText: loc.outroCta,
      subText: loc.outroSub,
    },
  };
}
