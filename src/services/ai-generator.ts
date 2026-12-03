import { GoogleGenAI } from '@google/genai';
import { TrendItem, PostItem, NewsArticle } from '@/types';
import db, { getSetting, logActivity, resolveTargetLanguage } from '@/lib/db';
import { findExactNewsSources } from './crawler';
import { findDuplicatePost } from './dedup';
import { extractArticlesContent } from './article-extractor';
import { convertCommentLinks } from '@/lib/link-redirect';
import { getMarketRateContextForTrend } from './market-rates';
import { getOllamaConfig, generateFacebookPostWithOllama } from './ollama';
import { parseAiJsonPostResponse, sanitizePostAndComment } from './post-formatter';
import crypto from 'crypto';

export { parseAiJsonPostResponse, sanitizePostAndComment };

export function resolveGeminiApiKey(): string {
  const dbKey = (getSetting('gemini_api_key') || '').trim();
  const envKey = (process.env.GEMINI_API_KEY || '').trim();

  // Ưu tiên key chuẩn Google AI (luôn bắt đầu bằng 'AIza')
  if (dbKey.startsWith('AIza')) return dbKey;
  if (envKey.startsWith('AIza')) return envKey;

  // Nếu người dùng lỡ lưu mật khẩu autofill (như 'admin123') vào ô API key thì bỏ qua
  if (dbKey && dbKey !== 'admin123' && dbKey.length > 20) return dbKey;
  if (envKey && envKey !== 'admin123' && envKey.length > 20) return envKey;

  return dbKey || envKey;
}

/**
 * Tạo hashtag khu vực tương ứng cho bài viết Facebook theo ngôn ngữ và vùng miền
 */
export function getRegionHashtags(geo?: string, language?: string): string {
  const g = (geo || 'VN').toUpperCase();
  const lang = (language || 'vi').toLowerCase();

  if (lang.startsWith('ja') || g === 'JP') {
    return '#日本 #Japan #JP #トレンド';
  }

  if (lang.startsWith('en')) {
    if (g === 'SG') return '#Singapore #SG #GlobalNews';
    if (g === 'US') return '#USA #US #UnitedStates #GlobalNews';
    if (g === 'GB' || g === 'UK') return '#UK #Britain #UnitedKingdom #GlobalNews';
    if (g === 'CA') return '#Canada #CA #GlobalNews';
    if (g === 'AU') return '#Australia #AU #GlobalNews';
    return '#GlobalNews #WorldNews';
  }

  // Mặc định Tiếng Việt
  if (g === 'SG') return '#TinQuocTe #Singapore #SG';
  if (g === 'US') return '#TinQuocTe #HoaKy #My #US';
  if (g === 'GB' || g === 'UK') return '#TinQuocTe #AnhQuoc #UK';
  if (g === 'JP') return '#TinQuocTe #NhatBan #JP';
  return '#TinTrongNuoc #VietNam';
}

/**
 * Tạo bình luận chứa đầy đủ link nguồn báo chí đã xác thực (chuẩn hóa đa ngôn ngữ)
 */
export function buildCanonicalSourceComment(
  articles: NewsArticle[],
  sourceUrls: string[],
  language: string = 'vi'
): string {
  const lang = (language || 'vi').toLowerCase();

  if (lang.startsWith('en')) {
    const linksList = articles.length > 0
      ? articles.slice(0, 3).map((a, i) => `${i + 1}. [${a.source || 'News'}]: ${a.url}`).join('\n')
      : sourceUrls.slice(0, 3).map((url, i) => `${i + 1}. [Source]: ${url}`).join('\n');
    return `🔗 Verified news sources and reference articles:\n${linksList}\n\n#NewsSources #FactCheck #OfficialNews`;
  }

  if (lang.startsWith('ja')) {
    const linksList = articles.length > 0
      ? articles.slice(0, 3).map((a, i) => `${i + 1}. 【${a.source || '報道'}】: ${a.url}`).join('\n')
      : sourceUrls.slice(0, 3).map((url, i) => `${i + 1}. 【出典】: ${url}`).join('\n');
    return `🔗 記事の詳細・出典元リンク一覧：\n${linksList}\n\n#出典 #一次情報 #公式報道`;
  }

  // Mặc định Tiếng Việt 'vi'
  const linksList = articles.length > 0
    ? articles.slice(0, 3).map((a, i) => `${i + 1}. [${a.source || 'Báo chí'}]: ${a.url}`).join('\n')
    : sourceUrls.slice(0, 3).map((url, i) => `${i + 1}. [Nguồn tin]: ${url}`).join('\n');
  return `🔗 Nguồn tin và bài viết chi tiết để bạn đọc tham khảo:\n${linksList}\n\n#NguonTin #BaoChi #ThongTinChinhXac`;
}

export async function generateSocialPost(
  trend: TrendItem,
  customTone?: string,
  options?: { force?: boolean; targetPostId?: string }
): Promise<PostItem> {
  const apiKey = resolveGeminiApiKey();
  const tone = customTone || getSetting('post_tone', 'finance_news');

  // Xác định bài viết mục tiêu nếu đã tồn tại để CẬP NHẬT đè thay vì tạo mới
  let targetPostId = options?.targetPostId;
  if (!targetPostId && trend.id) {
    const existingPost = db
      .prepare(`SELECT id, status FROM posts WHERE trend_id = ? ORDER BY created_at DESC LIMIT 1`)
      .get(trend.id) as { id: string; status: string } | undefined;

    if (existingPost) {
      if (!options?.force) {
        if (existingPost.status === 'published') {
          const err = `Xu hướng "${trend.title}" đã được xuất bản trên Facebook trước đó. Không thể tạo bài mới để tránh trùng lặp.`;
          logActivity('WARN', 'GENERATE', err);
          throw new Error(err);
        }
        logActivity(
          'INFO',
          'GENERATE',
          `Xu hướng "${trend.title}" đã có bản thảo (ID: ${existingPost.id}). Trả về bản thảo hiện có để tránh tạo bài trùng lặp.`
        );
        const p = db.prepare('SELECT * FROM posts WHERE id = ?').get(existingPost.id) as any;
        return {
          ...p,
          source_urls: p.source_urls ? JSON.parse(p.source_urls) : [],
        };
      } else {
        // Khi force = true: gán targetPostId để ghi đè cập nhật lên bài viết này
        targetPostId = existingPost.id;
      }
    }
  }

  // Deduplication guard phụ phòng trường hợp trend_id khác nhưng cùng chủ đề
  if (!options?.force && !targetPostId) {
    const dup = findDuplicatePost(trend);
    if (dup.isDuplicate && dup.matchedPost) {
      if (dup.matchedPost.status === 'published' && dup.matchedPost.fb_post_url) {
        const err = `Xu hướng "${trend.title}" đã được xuất bản trên Facebook trước đó (${dup.matchedPost.published_at || ''}). Không thể tạo bài mới để tránh trùng lặp.`;
        logActivity('WARN', 'GENERATE', err);
        throw new Error(err);
      }
      return dup.matchedPost;
    }
  }

  // STRICT REQUIREMENT: Only use exact publisher source links, filter out ANY google.com / google trend URLs
  let exactArticles: NewsArticle[] = (trend.articles || []).filter(
    (a) => a.url && !a.url.includes('google.com')
  );

  // If no exact press articles exist for this trend yet, search and find exact publisher links on-demand
  if (exactArticles.length === 0) {
    logActivity('INFO', 'GENERATE', `Đang tìm kiếm liên kết nguồn báo chí chính thống cho: "${trend.title}"...`);
    exactArticles = await findExactNewsSources(trend.title, trend.geo, 3);
    if (exactArticles.length > 0) {
      trend.articles = exactArticles;
      // Persist the discovered real news sources to SQLite
      db.prepare('UPDATE trends SET articles_json = ? WHERE id = ?').run(
        JSON.stringify(exactArticles),
        trend.id
      );
      logActivity('SUCCESS', 'GENERATE', `Đã tìm thấy ${exactArticles.length} liên kết báo chí nguồn cho "${trend.title}".`);
    }
  }

  const sourceUrls = exactArticles.map((a) => a.url).filter(Boolean);

  // STRICT REQUIREMENT: Chỉ cho phép tạo bài nếu có source link báo chí chính thống!
  if (sourceUrls.length === 0) {
    logActivity('WARN', 'GENERATE', `Từ chối tạo bài cho xu hướng "${trend.title}": Không có liên kết nguồn (source link) báo chí chính thống.`);
    throw new Error(`Chỉ cho phép tạo bài khi có liên kết nguồn (source link). Xu hướng "${trend.title}" hiện chưa tìm thấy link bài báo nguồn.`);
  }

  // TỰ ĐỘNG ĐỌC VÀ TRÍCH XUẤT NỘI DUNG TỪ CÁC LINK NGUỒN BÁO CHÍ
  // Giúp AI đọc hiểu toàn văn, trích xuất chính xác số liệu, mốc thời gian và sự kiện thực tế
  const needsExtraction = exactArticles.some((a) => !a.content || a.content.length < 100);
  if (needsExtraction) {
    try {
      logActivity('INFO', 'GENERATE', `Đang đọc và trích xuất nội dung từ ${exactArticles.length} bài báo nguồn cho "${trend.title}"...`);
      exactArticles = await extractArticlesContent(exactArticles, trend.title);
      trend.articles = exactArticles;
      if (trend.id) {
        db.prepare('UPDATE trends SET articles_json = ? WHERE id = ?').run(
          JSON.stringify(exactArticles),
          trend.id
        );
      }
      logActivity('SUCCESS', 'GENERATE', `Đã hoàn tất trích xuất nội dung nguồn cho "${trend.title}".`);
    } catch (extErr: any) {
      logActivity('WARN', 'GENERATE', `Lỗi trong quá trình trích xuất nội dung bài báo: ${extErr?.message}`);
    }
  }

  logActivity('INFO', 'GENERATE', `Generating post for trend: "${trend.title}" with ${sourceUrls.length} source links (Tone: ${tone})`);

  let postContent = '';
  let commentContent = '';

  const targetLang = resolveTargetLanguage(trend.geo || 'VN');
  const regionHashtags = getRegionHashtags(trend.geo, targetLang);
  const marketRateContext = await getMarketRateContextForTrend(trend.title, targetLang);

  const ollamaConfig = getOllamaConfig();
  const buildOllamaArticlesContext = () => {
    const base = exactArticles
      .slice(0, 3)
      .map((a, i) => `Bài báo ${i + 1} [${a.source || 'Báo chí'}] "${a.title}":\n${(a.content || a.snippet || '').slice(0, 700)}`)
      .join('\n\n');
    return marketRateContext ? `${marketRateContext.contextText}\n\n${base}` : base;
  };

  // ƯU TIÊN 1: Nếu người dùng cấu hình "Ưu tiên chạy Ollama" cho bài viết (Primary Mode)
  if (ollamaConfig.enabled && ollamaConfig.postMode === 'primary') {
    try {
      logActivity('INFO', 'GENERATE', `Chế độ Ollama Primary đang chạy (${ollamaConfig.postModel}) để tạo bài viết cho: "${trend.title}" [${targetLang}]...`);
      const res = await generateFacebookPostWithOllama(
        trend.title,
        buildOllamaArticlesContext(),
        sourceUrls,
        tone,
        ollamaConfig.postModel,
        regionHashtags,
        targetLang
      );
      if (res.postContent) {
        postContent = res.postContent;
        if (res.commentContent && res.commentContent.includes('http')) {
          commentContent = res.commentContent;
        } else {
          commentContent = buildCanonicalSourceComment(exactArticles, sourceUrls, targetLang);
        }
        logActivity('SUCCESS', 'GENERATE', `Ollama Primary (${ollamaConfig.postModel}) đã tạo bài viết thành công [${targetLang}].`);
      }
    } catch (ollamaPrimaryErr: any) {
      logActivity('WARN', 'GENERATE', `Ollama Primary gặp sự cố (${ollamaPrimaryErr?.message}), tự động chuyển sang Gemini.`);
    }
  }

  // TẦNG 2: Google Gemini AI (nếu chưa có bài viết từ Ollama Primary)
  if (!postContent && apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });

      const rawArticlesContext = exactArticles
        .map((a, i) => {
          const bodySnippet = a.content || a.snippet || '(Không có nội dung chi tiết)';
          return `══════════════════════════════════════════════════════════════════════
BÀI BÁO ${i + 1}: [${a.source || 'Báo chí'}] "${a.title}"
URL nguồn: ${a.url}
NỘI DUNG CHI TIẾT BÀI BÁO:
${bodySnippet}
══════════════════════════════════════════════════════════════════════`;
        })
        .join('\n\n');

      const articlesContext = marketRateContext
        ? `${marketRateContext.contextText}\n\n${rawArticlesContext}`
        : rawArticlesContext;

      // Facebook text post đã hỗ trợ target theo region của bài viết
      // Do đó, nội dung bài viết và bình luận nguồn được tạo theo đúng ngôn ngữ bản địa của region (targetLang: en, ja, vi...)
      let prompt = '';
      if (targetLang === 'ja') {
        prompt = `
あなたは日本の経済・金融・トレンドニュースに精通したトップクラスのSNSコンテンツ編集者です。
Facebookの地域ターゲティング機能（日本地域向け）に最適化された、深く洞察力のあるFacebook投稿を【日本語】で作成してください。

■ トピック情報:
- トピック: "${trend.title}"
- 推定トラフィック/関心度: ${trend.approx_traffic || '多数の関心'}
- 対象地域: ${trend.geo || 'JP'}
- 文体・トーン: ${tone}

■ 提供された公式報道・ニュース記事:
${articlesContext}

══════════════════════════════════════════════════════════════════════
🚨 必須ルール（厳格に遵守してください）:
══════════════════════════════════════════════════════════════════════
1. 言語: 必ず自然で洗練された【日本語】で執筆してください。専門用語や固有名詞は正確に表記してください。
2. 報道内容の精読とデータ抽出:
   - 記事に記載された実際の数値、統計、パーセンテージ、関係機関・企業名、時系列、背景を的確に抽出して盛り込んでください。
3. 剽窃の禁止・独自要約:
   - 記事の文章をそのままコピー＆ペーストせず、自分自身の言葉で自然かつ魅力的に再構成してください。
4. 正確性と客観性:
   - 事実を歪曲したり誇張したりせず、公式報道に基づいた信頼性の高い内容にしてください。

══════════════════════════════════════════════════════════════════════
投稿の構成・フォーマット:
1. Facebook投稿本文 (post_content):
   - 読者の興味を引く魅力的なフック（関連絵文字付き）。
   - 本文は箇条書き（3〜4項目）で、具体的な数値・ファクトを分かりやすく整理。
   - 読者の建設的な意見を促す1つの問いかけ。
   - 必須ハッシュタグ: #ニュース #トレンド #${trend.category === 'finance' ? '金融 #ビジネス #経済' : '社会 #最新トレンド'} ${regionHashtags}
   - Facebookのリーチ低下を防ぐため、本文中にURLリンクは絶対に記載しないでください。投稿の末尾は必ず「👇 元記事・出典リンク一覧は最初のコメント欄に掲載しています！」で締めくくってください。

2. 最初のコメント (comment_content):
   - 読者が確認・検証できるよう、上記の公式報道リンク一覧を整理したコメント。
   例:
   "🔗 記事の詳細・出典元リンク一覧：
   1. [メディア名]: [URL]
   2. [メディア名]: [URL]

   #出典 #一次情報 #公式報道"

必ず有効なJSONのみを返してください（markdown \`\`\`json 等の装飾は含めないでください）:
{
  "post_content": "ここに日本語のFacebook投稿本文",
  "comment_content": "ここに日本語の出典コメント"
}
`;
      } else if (targetLang === 'en') {
        prompt = `
You are a professional social media content editor and business/finance journalist (Bloomberg / Reuters style).
Your task is to write an engaging, insightful Facebook post in 【ENGLISH】 optimized for Facebook region audience targeting (${trend.geo || 'US/Global'}).

■ Topic Information:
- Trend Topic: "${trend.title}"
- Estimated Traffic / Volume: ${trend.approx_traffic || 'High search volume'}
- Target Region: ${trend.geo || 'US'}
- Tone: ${tone}

■ Source News Articles:
${articlesContext}

══════════════════════════════════════════════════════════════════════
🚨 MANDATORY GUIDELINES (STRICT COMPLIANCE REQUIRED):
══════════════════════════════════════════════════════════════════════
1. LANGUAGE: Write entirely in natural, authoritative, punchy 【ENGLISH】.
2. EXTRACT CONCRETE DATA & FACTS:
   - Highlight key statistics, dates, figures, names of organizations/people, and verified event details mentioned in the articles above.
3. DO NOT COPY-PASTE:
   - Synthesize and rewrite the narrative in your own clear, engaging style. Never copy article paragraphs verbatim.
4. ACCURACY & INTEGRITY:
   - Maintain journalistic balance and objective analysis. Never fabricate or speculate beyond what official sources report.

══════════════════════════════════════════════════════════════════════
OUTPUT STRUCTURE:
1. FACEBOOK POST (post_content):
   - An attention-grabbing hook opening with relevant emojis.
   - Body with 3-4 bullet points detailing key facts and numbers.
   - 1 civil, engaging call-to-action question encouraging thoughtful discussion.
   - MANDATORY hashtags: #BreakingNews #Trending #${trend.category === 'finance' ? 'Finance #Markets #Economy' : 'Headlines #WorldNews'} ${regionHashtags}
   - NEVER put external links in the caption (to preserve Facebook Reach distribution). End the post with: "👇 Detailed source articles and official links are in the first comment below!".

2. FIRST COMMENT (comment_content):
   - A clean list of verified publisher source links for reader reference:
   Example:
   "🔗 Verified news sources and reference articles:
   1. [Publisher Name]: [URL]
   2. [Publisher Name]: [URL]

   #NewsSources #FactCheck #OfficialNews"

Return ONLY valid JSON (no markdown \`\`\`json wrappers):
{
  "post_content": "Facebook post content in English here",
  "comment_content": "Source comment content in English here"
}
`;
      } else {
        prompt = `
Bạn là một chuyên gia sáng tạo nội dung mạng xã hội chuyên nghiệp, có tư duy báo chí chuẩn mực, chuyên viết về tin tức thị trường, kinh tế, tài chính và các xu hướng nóng.

Hãy đọc và nghiên cứu kỹ NỘI DUNG CHI TIẾT từ các bài báo chính thống dưới đây để viết 1 bài đăng Facebook tổng hợp sâu sắc bằng 【TIẾNG VIỆT】:
- Chủ đề xu hướng: "${trend.title}"
- Lượt tìm kiếm ước tính: ${trend.approx_traffic || 'quan tâm lớn'}
- Khu vực địa lý: ${trend.geo || 'VN'}
- Phong cách viết (Tone): ${tone}

${articlesContext}

══════════════════════════════════════════════════════════════════════
🚨 NGUYÊN TẮC BẮT BUỘC KHI TỔNG HỢP NỘI DUNG (TUYỆT ĐỐI TUÂN THỦ):
══════════════════════════════════════════════════════════════════════
1. BẢN TIN CHUẨN TIẾNG VIỆT TỰ NHIÊN:
   - Viết bài bằng tiếng Việt tự nhiên, mạch lạc, hấp dẫn. Giữ nguyên các danh xưng, tên riêng tổ chức/nhân vật quốc tế và các mã chứng khoán/đơn vị tiền tệ chuẩn (USD, SGD, JPY, EUR).
2. ĐỌC HIỂU VÀ CHẮT LỌC SỐ LIỆU TỪ NỘI DUNG BÀI BÁO:
   - Phải khai thác các SỐ LIỆU THỰC TẾ, MỐC THỜI GIAN, TÊN TỔ CHỨC / CÁ NHÂN LIÊN QUAN, BỐI CẢNH đã được đề cập trong nội dung các bài báo phía trên.
3. KHÔNG COPY-PASTE NGUYÊN VĂN CÂU CHỮ:
   - Nội dung bài đăng phải do bạn TỰ TỔNG HỢP VÀ VIẾT LẠI hoàn toàn bằng văn phong tự nhiên, mạch lạc, súc tích và hấp dẫn.
4. THÔNG TIN CHUẨN XÁC, KHÔNG BỊA ĐẶT / SUY DIỄN SAI LỆCH:
   - Không bóp méo sự thật, không suy diễn sai lệch so với bản tin gốc của báo chí chính thống.

══════════════════════════════════════════════════════════════════════
QUY CÁCH ĐỊNH DẠNG:
1. BÀI ĐĂNG FACEBOOK (post_content):
   - Hook mở đầu cuốn hút bằng tiếng Việt, có biểu tượng cảm xúc (emoji) phù hợp với chủ đề.
   - Thân bài gồm 3-4 ý chính được tổng hợp lại bằng tiếng Việt, chứa số liệu và dữ kiện thực tế từ bài báo (sử dụng gạch đầu dòng rõ ràng).
   - 1 câu hỏi tương tác văn minh kích thích bạn đọc chia sẻ quan điểm.
   - BẮT BUỘC có các hashtag: #TinTuc #XuHuong #${trend.category === 'finance' ? 'TaiChinh #KinhDoanh' : 'XaHoi'} ${regionHashtags}
   - TUYỆT ĐỐI KHÔNG chèn link bài báo vào caption bài viết. Kết bài bằng câu: "👇 Chi tiết các bài báo gốc và nguồn tin được để ở phần bình luận đầu tiên!".

2. BÌNH LUẬN ĐẦU TIÊN (comment_content):
   - Bình luận chứa đầy đủ danh sách các liên kết nguồn gốc bài báo chính thống được cung cấp ở trên:
   Ví dụ:
   "🔗 Nguồn tin và bài viết chi tiết để bạn đọc tham khảo:
   1. [Tên báo]: [URL báo chí thật]
   2. [Tên báo]: [URL báo chí thật]

   #NguonTin #BaoChi #ThongTinChinhXac"

Trả về duy nhất JSON hợp lệ (không kèm markdown \`\`\`json):
{
  "post_content": "nội dung bài viết Facebook ở đây",
  "comment_content": "nội dung bình luận nguồn ở đây"
}
`;
      }

      let responseText = '';
      const modelsToTry = [
        'gemini-2.5-flash-lite',
        'gemini-2.5-flash',
        'gemini-3.1-flash-lite',
        'gemini-3.5-flash-lite',
        'gemini-3.6-flash',
        'gemini-3.8-flash',
        'gemini-flash-latest'
      ];
      for (const modelName of modelsToTry) {
        try {
          const response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
            },
          });
          if (response.text) {
            responseText = response.text;
            break;
          }
        } catch (modelErr: any) {
          logActivity('WARN', 'GENERATE', `Model ${modelName} gặp lỗi, thử model tiếp theo: ${modelErr?.message?.slice(0, 100)}`);
        }
      }

      if (responseText) {
        const parsedRes = parseAiJsonPostResponse(responseText);
        postContent = parsedRes.postContent;
        if (parsedRes.commentContent) {
          commentContent = parsedRes.commentContent;
        }
      }
    } catch (apiErr: any) {
      logActivity('WARN', 'GENERATE', `Gemini API call failed, attempting fallback: ${apiErr?.message}`);
    }
  }

  // TẦNG 3: Dự phòng Ollama cục bộ trên VPS (nếu chế độ postMode !== 'disabled' hoặc khi không có Gemini Key)
  if (!postContent) {
    try {
      if (ollamaConfig.enabled && (ollamaConfig.postMode !== 'disabled' || !apiKey)) {
        logActivity('INFO', 'GENERATE', `Kích hoạt Ollama (${ollamaConfig.postModel}) tạo bài viết thay thế cho "${trend.title}" [${targetLang}]...`);
        const articlesContext = buildOllamaArticlesContext();
        const fallbackRes = await generateFacebookPostWithOllama(
          trend.title,
          articlesContext,
          sourceUrls,
          tone,
          ollamaConfig.postModel,
          regionHashtags,
          targetLang
        );
        if (fallbackRes.postContent) {
          postContent = fallbackRes.postContent;
          if (fallbackRes.commentContent && fallbackRes.commentContent.includes('http')) {
            commentContent = fallbackRes.commentContent;
          } else {
            commentContent = buildCanonicalSourceComment(exactArticles, sourceUrls, targetLang);
          }
          logActivity('SUCCESS', 'GENERATE', `Ollama (${ollamaConfig.postModel}) đã tạo bài viết thành công thay thế Gemini [${targetLang}].`);
        }
      }
    } catch (ollamaFallbackErr: any) {
      logActivity('WARN', 'GENERATE', `Ollama fallback không thành công: ${ollamaFallbackErr?.message}`);
    }
  }

  // TẦNG 4: Mẫu định dạng dự phòng thông minh theo ngôn ngữ vùng miền (targetLang)
  if (!postContent) {
    const topicUpper = trend.title.toUpperCase();

    if (targetLang === 'ja') {
      const articleSummaries = exactArticles.length > 0
        ? exactArticles.slice(0, 3).map((a) => {
          let summary = '';
          if (a.content && a.content.length > 50) {
            summary = a.content.slice(0, 160).replace(/\n/g, ' ') + '...';
          }
          return `• 【${a.source || '報道'}】: ${summary || `「${a.title}」に関する動向が大きな注目を集めています。`}`;
        }).join('\n')
        : `• 「${trend.title}」に関する最新情報が各メディアで報じられています。`;

      postContent = `🔥【トレンド速報】${topicUpper} 🔥

📈 本日大きな注目と検索数を集めている最新ニュースです（${trend.approx_traffic || '多数の関心'}）。

📌 主要ポイントまとめ（公式報道より）:
${articleSummaries}

💡 客観的な視点: 信頼できる主要メディアから最新の情報が随時更新されています。詳細は出典元をご参照ください。

👉 このニュースについてどう思いますか？コメント欄でご意見をお聞かせください！
👇 元記事・出典リンク一覧は最初のコメント欄に掲載しています！

#ニュース #トレンド #${trend.category === 'finance' ? '金融 #ビジネス' : '社会 #速報'} ${regionHashtags}`;
    } else if (targetLang === 'en') {
      const articleSummaries = exactArticles.length > 0
        ? exactArticles.slice(0, 3).map((a) => {
          let summary = '';
          if (a.content && a.content.length > 50) {
            summary = a.content.slice(0, 160).replace(/\n/g, ' ') + '...';
          }
          return `• According to ${a.source || 'media'}: ${summary || `Reporting on "${a.title}" is drawing major public attention.`}`;
        }).join('\n')
        : `• Developments regarding "${trend.title}" are being actively covered by major outlets.`;

      postContent = `🔥 [TRENDING DIGEST] ${topicUpper} 🔥

📈 High search volume and market attention today (${trend.approx_traffic || 'thousands of searches'}).

📌 Key Highlights (compiled from verified news sources):
${articleSummaries}

💡 Objective Outlook: Authoritative news media continue to update coverage on these developments. Readers are encouraged to check official sources for comprehensive details.

👉 What are your thoughts on this? Let us know in the comments below!
👇 Detailed source articles and official links are in the first comment below!

#Trending #BreakingNews #${trend.category === 'finance' ? 'Finance #Markets' : 'News #Update'} ${regionHashtags}`;
    } else {
      const articleSummaries = exactArticles.length > 0
        ? exactArticles.slice(0, 3).map((a) => {
          let summary = '';
          if (a.content && a.content.length > 50) {
            const firstPara = a.content
              .replace(/^(?:[\s•\-\*]*(?:nội\s*dung\s*(?:chi\s*tiết)?|tiêu\s*đề|tóm\s*tắt|detailed\s*content|summary|content)[\s:.\-\/–—,]*\s*)+/gi, '')
              .replace(/^Tiêu đề:.*?\n+/i, '')
              .replace(/^Tóm tắt:.*?\n+/i, '')
              .replace(/^Nội dung chi tiết:.*?\n+/i, '')
              .trim();
            summary = firstPara.slice(0, 160).replace(/\n/g, ' ') + '...';
          }
          return `• Theo ${a.source || 'báo chí'}: ${summary || `Ghi nhận tình hình xoay quanh "${a.title}" đang thu hút sự chú ý lớn từ dư luận.`}`;
        }).join('\n')
        : `• Diễn biến liên quan đến "${trend.title}" đang được các phương tiện truyền thông cập nhật liên tục.`;

      postContent = `🔥 [ĐIỂM TIN XU HƯỚNG] ${topicUpper} 🔥

📈 Xu hướng đang thu hút lượng tìm kiếm và quan tâm lớn hôm nay (${trend.approx_traffic || 'hàng nghìn lượt quan tâm'}).

📌 Tóm tắt các diễn biến chính (tổng hợp từ báo chí chính thống):
${articleSummaries}

💡 Nhận định khách quan: Các cơ quan báo chí chính thống đang tiếp tục cập nhật thông tin chuẩn xác về diễn biến này. Độc giả nên tham khảo thông tin từ các nguồn uy tín để có cái nhìn toàn diện nhất.

👉 Bạn đánh giá thế nào về diễn biến này? Hãy để lại ý kiến bình luận văn minh bên dưới nhé!
👇 Chi tiết các bài báo gốc và nguồn tin được để ở phần bình luận đầu tiên!

#TinNong #XuHuong #${trend.category === 'finance' ? 'TaiChinh #KinhDoanh' : 'XaHoi #CapNhat'} ${regionHashtags}`;
    }

    if (!commentContent) {
      commentContent = buildCanonicalSourceComment(exactArticles, sourceUrls, targetLang);
    }
  }

  // ĐẢM BẢO HASHTAG REGION:
  // Nếu bài viết chưa có hashtag khu vực, tự động chèn vào cuối bài
  const primaryRegionTag = regionHashtags.split(' ')[0];
  if (!postContent.includes(primaryRegionTag)) {
    postContent = postContent.trim() + '\n\n' + regionHashtags;
  }

  // ĐẢM BẢO BẢO VỆ BÌNH LUẬN NGUỒN:
  // Nếu AI không sinh bình luận, hoặc bình luận do AI sinh ra không chứa bất kỳ liên kết URL nào
  if (!commentContent || !commentContent.includes('http')) {
    logActivity('INFO', 'GENERATE', `Bình luận từ AI không chứa link nguồn hợp lệ. Tự động áp dụng danh sách link nguồn chuẩn cho [${trend.title}] [${targetLang}].`);
    commentContent = buildCanonicalSourceComment(exactArticles, sourceUrls, targetLang);
  }

  // Tự động chuyển đổi các link nguồn sang dạng https://financial-news.ezerway.com/go/?to=[target_url]
  if (commentContent) {
    commentContent = convertCommentLinks(commentContent);
  }

  // ĐẢM BẢO BẢO VỆ ĐA TẦNG: Tuyệt đối không lưu raw JSON { "post_content": ... } vào DB
  const sanitized = sanitizePostAndComment(postContent, commentContent);
  postContent = sanitized.postContent;
  if (sanitized.commentContent) {
    commentContent = sanitized.commentContent;
  }

  let resultPost: PostItem;

  const postGeo = trend.geo || 'VN';

  if (targetPostId) {
    // CẬP NHẬT TRỰC TIẾP LÊN BẢN GHI CŨ (Giữ nguyên ID, không tạo bản ghi mới)
    db.prepare(`
      UPDATE posts 
      SET post_content = @post_content,
          comment_content = @comment_content,
          source_urls = @source_urls,
          geo = @geo,
          language = @language,
          error_message = NULL,
          status = CASE WHEN status = 'published' THEN 'published' ELSE 'draft' END
      WHERE id = @id
    `).run({
      id: targetPostId,
      post_content: postContent,
      comment_content: commentContent,
      source_urls: JSON.stringify(sourceUrls),
      geo: postGeo,
      language: targetLang,
    });

    const updatedRow = db.prepare('SELECT * FROM posts WHERE id = ?').get(targetPostId) as any;
    resultPost = {
      ...updatedRow,
      source_urls: updatedRow.source_urls ? JSON.parse(updatedRow.source_urls) : [],
    };
    logActivity('SUCCESS', 'GENERATE', `Đã cập nhật đè nội dung bài viết [${targetPostId}] cho "${trend.title}".`);
  } else {
    // TẠO BẢN GHI MỚI NẾU CHƯA CÓ BẢN GHI NÀO
    const postId = 'post_' + crypto.randomUUID().substring(0, 8);
    resultPost = {
      id: postId,
      trend_id: trend.id,
      trend_title: trend.title,
      geo: postGeo,
      language: targetLang,
      post_content: postContent,
      comment_content: commentContent,
      source_urls: sourceUrls,
      status: 'draft',
    };

    db.prepare(`
      INSERT INTO posts (id, trend_id, trend_title, geo, language, post_content, comment_content, source_urls, status)
      VALUES (@id, @trend_id, @trend_title, @geo, @language, @post_content, @comment_content, @source_urls, @status)
    `).run({
      id: resultPost.id,
      trend_id: resultPost.trend_id || null,
      trend_title: resultPost.trend_title,
      geo: resultPost.geo || 'VN',
      language: resultPost.language || 'vi',
      post_content: resultPost.post_content,
      comment_content: resultPost.comment_content,
      source_urls: JSON.stringify(resultPost.source_urls),
      status: resultPost.status,
    });
    logActivity('SUCCESS', 'GENERATE', `Tạo bài viết mới ${postId} cho "${trend.title}".`);
  }

  // Mark trend status as drafted
  if (trend.id) {
    db.prepare(`UPDATE trends SET status = 'drafted' WHERE id = ?`).run(trend.id);
  }
  db.prepare(`UPDATE trends SET status = 'drafted' WHERE LOWER(TRIM(title)) = LOWER(TRIM(?))`).run(trend.title);
  trend.status = 'drafted';

  return resultPost;
}
