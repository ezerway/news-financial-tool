import { getSetting, logActivity } from '@/lib/db';
import { parseAiJsonPostResponse } from './post-formatter';

export interface OllamaHealthResult {
  ok: boolean;
  message: string;
  models?: string[];
  hasRequestedModel?: boolean;
}

/**
 * Lấy cấu hình Ollama từ database hoặc giá trị mặc định
 */
export function getOllamaConfig() {
  const enabled = getSetting('ollama_enabled') === 'true';
  const endpoint = getSetting('ollama_endpoint') || 'http://127.0.0.1:11434';
  const defaultModel = getSetting('ollama_model') || 'qwen2.5:3b';
  const role = getSetting('ollama_role') || 'extract_only'; // Tương thích ngược: 'extract_only' | 'extract_and_fallback'
  const timeoutSeconds = parseInt(getSetting('ollama_timeout_seconds') || '180', 10);
  const timeoutMs = (isNaN(timeoutSeconds) || timeoutSeconds < 15 ? 180 : timeoutSeconds) * 1000;

  // Cấu hình riêng cho từng tác vụ
  const extractEnabled = (getSetting('ollama_extract_enabled') || 'true') === 'true';

  // Chế độ cho bài viết: 'disabled' | 'fallback' | 'primary'
  // Nếu chưa có setting mới, map từ role cũ
  const savedPostMode = getSetting('ollama_post_mode');
  const postMode: 'disabled' | 'fallback' | 'primary' = savedPostMode
    ? (savedPostMode as any)
    : role === 'extract_and_fallback'
    ? 'fallback'
    : 'disabled';
  const postModel = (getSetting('ollama_post_model') || '').trim();

  // Chế độ cho video: 'disabled' | 'fallback' | 'primary'
  const savedVideoMode = getSetting('ollama_video_mode');
  const videoMode: 'disabled' | 'fallback' | 'primary' = savedVideoMode
    ? (savedVideoMode as any)
    : 'fallback';
  const videoModel = (getSetting('ollama_video_model') || '').trim();

  return {
    enabled,
    endpoint: endpoint.replace(/\/+$/, ''),
    model: defaultModel,
    role,
    timeoutMs,
    extractEnabled,
    postMode,
    postModel: postModel || defaultModel,
    videoMode,
    videoModel: videoModel || defaultModel,
  };
}

/**
 * Kiểm tra kết nối đến Ollama trên VPS và xác minh model đã được tải về hay chưa
 */
export async function checkOllamaHealth(customEndpoint?: string, customModel?: string): Promise<OllamaHealthResult> {
  const config = getOllamaConfig();
  const endpoint = (customEndpoint || config.endpoint).replace(/\/+$/, '');
  const targetModel = customModel || config.model;

  try {
    const res = await fetch(`${endpoint}/api/tags`, {
      method: 'GET',
      headers: { 'Accept': 'application/json' },
      signal: AbortSignal.timeout(4000),
    });

    if (!res.ok) {
      return {
        ok: false,
        message: `Máy chủ Ollama phản hồi lỗi HTTP ${res.status}: ${res.statusText}`,
      };
    }

    const data = await res.json();
    const models: string[] = (data.models || []).map((m: any) => m.name || m.model);

    const hasRequestedModel = models.some(
      (m) => m === targetModel || m.startsWith(`${targetModel}:`) || targetModel.startsWith(`${m}:`)
    );

    if (!hasRequestedModel) {
      return {
        ok: true,
        hasRequestedModel: false,
        models,
        message: `Đã kết nối Ollama thành công, nhưng chưa tìm thấy model "${targetModel}". Bạn có thể chạy lệnh: "ollama run ${targetModel}" trên VPS để tải về. Danh sách model hiện có: ${models.join(', ') || 'Chưa có model nào'}.`,
      };
    }

    return {
      ok: true,
      hasRequestedModel: true,
      models,
      message: `Kết nối thành công! Model "${targetModel}" đã sẵn sàng hoạt động trên VPS.`,
    };
  } catch (err: any) {
    let errMsg = err.message || 'Không thể kết nối đến Ollama';
    if (err.name === 'TimeoutError' || err.message?.includes('aborted')) {
      errMsg = 'Quá thời gian kết nối (Timeout 4s) tới cổng 11434';
    } else if (err.code === 'ECONNREFUSED' || errMsg.includes('ECONNREFUSED')) {
      errMsg = 'Kết nối bị từ chối (Connection Refused). Ollama chưa được bật trên VPS (thử chạy lệnh: ollama serve).';
    }
    return {
      ok: false,
      message: `Không thể kết nối Ollama tại ${endpoint}: ${errMsg}`,
    };
  }
}

/**
 * Gửi yêu cầu sinh văn bản hoặc tóm tắt tới Ollama
 */
export async function queryOllama(
  prompt: string,
  options?: {
    model?: string;
    system?: string;
    temperature?: number;
    timeoutMs?: number;
    numPredict?: number;
  }
): Promise<string> {
  const config = getOllamaConfig();
  const endpoint = config.endpoint;
  const targetModel = options?.model || config.model;
  const timeoutMs = options?.timeoutMs || config.timeoutMs || 90000;

  const bodyPayload: any = {
    model: targetModel,
    prompt,
    stream: false,
    keep_alive: '30m',
    options: {
      temperature: options?.temperature ?? 0.2,
      num_predict: options?.numPredict ?? 600,
    },
  };

  if (options?.system) {
    bodyPayload.system = options.system;
  }

  const res = await fetch(`${endpoint}/api/generate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
    body: JSON.stringify(bodyPayload),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Ollama API error (${res.status}): ${errText || res.statusText}`);
  }

  const data = await res.json();
  return (data.response || '').trim();
}

/**
 * Đọc hiểu toàn văn bài báo và trích xuất Fact Sheet súc tích giàu số liệu
 */
export async function summarizeAndExtractArticleWithOllama(
  fullArticleText: string,
  articleTitle: string,
  trendKeyword: string
): Promise<string> {
  if (!fullArticleText || fullArticleText.length < 150) {
    return fullArticleText;
  }

  // Cắt gọn văn bản ở mức vừa đủ (~2.500 ký tự) để CPU trên VPS xử lý nhanh, không bị nghẽn
  const truncatedSource = fullArticleText.length > 2500 ? fullArticleText.slice(0, 2500) + '...' : fullArticleText;

  const system = `Bạn là một trợ lý phân tích dữ liệu và tin tức báo chí chuyên nghiệp.
Nhiệm vụ của bạn là đọc toàn văn bài báo, loại bỏ toàn bộ quảng cáo, câu chữ rác và trích xuất ra một "BẢN TỔNG HỢP DỮ KIỆN CỐT LÕI (FACT SHEET)" bằng tiếng Việt chuẩn mực.

NGUYÊN TẮC:
1. Giữ lại đầy đủ các SỐ LIỆU ĐỊNH LƯỢNG (tỷ giá, giá tiền, phần trăm tăng/giảm, số lượng, khối lượng, mốc thời gian, ngày tháng).
2. Tóm tắt sự kiện chính (Ai, làm gì, ở đâu, khi nào, nguyên nhân, hệ quả).
3. Trích dẫn ngắn gọn phát biểu của lãnh đạo, chuyên gia hoặc cơ quan chức năng (nếu có).
4. KHÔNG suy diễn hư cấu, KHÔNG thêm nhận định ngoài bài báo.
5. Định dạng đầu ra: Ngắn gọn, có gạch đầu dòng rõ ràng, dài khoảng 200 - 300 từ.`;

  const prompt = `Từ khóa xu hướng đang theo dõi: "${trendKeyword}"
Tiêu đề bài báo: "${articleTitle}"

Toàn văn bài báo:
"""
${truncatedSource}
"""

Hãy tạo BẢN TỔNG HỢP DỮ KIỆN CỐT LÕI (Fact Sheet) từ bài báo trên:`;

  logActivity('INFO', 'OLLAMA', `Đang gửi bài báo "${articleTitle.slice(0, 50)}..." sang Ollama (${getOllamaConfig().model}) để trích xuất dữ kiện...`);

  const factSheet = await queryOllama(prompt, {
    system,
    temperature: 0.15,
    numPredict: 300,
    timeoutMs: Math.max(getOllamaConfig().timeoutMs, 180000),
  });

  if (!factSheet || factSheet.length < 50) {
    throw new Error('Ollama trả về kết quả rỗng hoặc quá ngắn');
  }

  logActivity('SUCCESS', 'OLLAMA', `Ollama đã trích xuất thành công Fact Sheet (${factSheet.length} ký tự) cho "${articleTitle.slice(0, 50)}..."`);
  return factSheet;
}

/**
 * Tạo bài đăng Facebook bằng Ollama (ưu tiên hoặc dự phòng khi Gemini gặp sự cố)
 */
export async function generateFacebookPostWithOllama(
  trendTitle: string,
  factsContext: string,
  sourceUrls: string[],
  tone = 'chuyên gia, sắc sảo, khách quan',
  customModel?: string,
  regionHashtags?: string,
  targetLang: string = 'vi'
): Promise<{ postContent: string; commentContent: string }> {
  const config = getOllamaConfig();
  const targetModel = customModel || config.postModel || config.model;
  const lang = (targetLang || 'vi').toLowerCase();

  let system = '';
  let defaultHashtags = '';
  let fallbackPost = '';

  if (lang.startsWith('en')) {
    defaultHashtags = `#BreakingNews #Trending ${regionHashtags || ''}`.trim();
    system = `You are a top social media content creator specializing in business, finance, and breaking news.
Your task is to write an engaging, insightful Facebook post in ENGLISH based on the provided facts for a targeted region audience.

POST GUIDELINES:
1. Hook at the beginning with topic-appropriate emojis.
2. Body consisting of 3-4 bullet points highlighting key numbers, statistics, and verifiable facts from the provided data.
3. 1 engaging question encouraging civil discussion.
4. Relevant hashtags: #BreakingNews #Trending ${regionHashtags || ''}.
5. NEVER insert article links into the post body. End with: "👇 Detailed source articles and official links are in the first comment below!".
6. Output MUST be valid JSON only:
{
  "post_content": "your Facebook post content here"
}`;
    fallbackPost = `🔥 TRENDING: ${trendTitle}\n\nLatest updates and key takeaways on this developing story.\n\n👇 Full source articles and references are in the first comment below!\n\n${defaultHashtags}`;
  } else if (lang.startsWith('ja')) {
    defaultHashtags = `#ニュース #トレンド ${regionHashtags || ''}`.trim();
    system = `あなたは金融・経済・社会ニュースのトップレベルのソーシャルメディア（Facebook）コンテンツ作成者です。
提供されたデータに基づいて、魅力的で深い洞察に満ちたFacebook投稿を【日本語】で作成してください（日本地域ターゲティング向け）。

投稿ルール:
1. トピックに適した絵文字（emoji）を交えた引き込まれるフック。
2. 提供データからの主要な数値や事実をまとめた3〜4箇条書きの本文。
3. 読者の建設的な議論を促す1つの問いかけ。
4. 適切なハッシュタグ: #ニュース #トレンド ${regionHashtags || ''}。
5. 投稿本文にURLリンクを絶対に記載しないでください。末尾には必ず「👇 元記事・出典リンク一覧は最初のコメント欄に掲載しています！」と記載すること。
6. 出力は以下のJSON形式のみを返すこと:
{
  "post_content": "日本語のFacebook投稿内容"
}`;
    fallbackPost = `🔥 トレンド速報: ${trendTitle}\n\n現在注目を集めているニュースの最新まとめです。\n\n👇 詳細な元記事と出典リンクは最初のコメント欄をご確認ください！\n\n${defaultHashtags}`;
  } else {
    defaultHashtags = `#TinTuc #XuHuong #KinhTe ${regionHashtags || ''}`.trim();
    system = `Bạn là một chuyên gia sáng tạo nội dung mạng xã hội hàng đầu về tài chính, kinh tế và tin tức xã hội tại Việt Nam.
Nhiệm vụ của bạn là viết một bài đăng Facebook hấp dẫn, sâu sắc bằng TIẾNG VIỆT dựa trên các dữ kiện được cung cấp.

QUY CÁCH BÀI VIẾT:
1. Hook mở đầu thu hút, có emoji phù hợp chủ đề.
2. Thân bài gồm 3-4 ý chính có số liệu thực tế, sự kiện từ dữ liệu cung cấp (gạch đầu dòng rõ ràng, không sao chép nguyên văn).
3. 1 câu hỏi tương tác văn minh kích thích thảo luận.
4. Bắt buộc có các hashtag phù hợp (#TinTuc #XuHuong #KinhTe ${regionHashtags || ''}).
5. TUYỆT ĐỐI KHÔNG chèn link bài báo vào bài viết (để không bị bóp tương tác). Cuối bài ghi: "👇 Chi tiết các bài báo gốc và nguồn tin được để ở phần bình luận đầu tiên!".
6. Định dạng đầu ra JSON duy nhất:
{
  "post_content": "nội dung bài đăng Facebook ở đây"
}`;
    fallbackPost = `🔥 XU HƯỚNG MỚI: ${trendTitle}\n\nThông tin cập nhật chi tiết về sự việc đang thu hút sự chú ý của dư luận.\n\n👇 Chi tiết các bài báo gốc và nguồn tin được để ở phần bình luận đầu tiên!\n\n${defaultHashtags}`;
  }

  // Cắt gọn ngữ cảnh dữ kiện tối đa ~2.400 ký tự để prompt gọn nhẹ, tốc độ sinh trên VPS CPU nhanh gấp 4 lần
  const trimmedFacts = factsContext.length > 2400 ? factsContext.slice(0, 2400) + '...' : factsContext;

  const prompt = `Chủ đề xu hướng: "${trendTitle}"
Phong cách / Tone: ${tone}
Ngôn ngữ / Language: ${lang}

Dữ kiện và số liệu báo chí:
${trimmedFacts}

Hãy tạo bài viết Facebook theo định dạng JSON yêu cầu:`;

  logActivity('INFO', 'OLLAMA', `Đang gọi Ollama (${targetModel}) để tạo bài viết cho: "${trendTitle}" [${lang}] (timeout: ${Math.round(Math.max(config.timeoutMs, 90000) / 1000)}s)...`);

  const response = await queryOllama(prompt, {
    model: targetModel,
    system,
    temperature: 0.4,
    numPredict: 500,
    timeoutMs: Math.max(config.timeoutMs, 90000),
  });

  // Trích xuất an toàn JSON từ phản hồi của Ollama
  const parsed = parseAiJsonPostResponse(response);
  let postContent = parsed.postContent;

  if (!postContent) {
    postContent = fallbackPost;
  }

  logActivity('SUCCESS', 'OLLAMA', `Ollama (${targetModel}) đã tạo bài viết thành công cho "${trendTitle}" [${lang}].`);
  return { postContent, commentContent: '' };
}
