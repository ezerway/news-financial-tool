/**
 * Post & Comment Formatting and Safe AI Response Parsing
 * Xử lý bóc tách và chuẩn hóa nội dung bài viết Facebook và comment nguồn từ phản hồi của AI (Gemini / Ollama).
 */

/**
 * Trích xuất an toàn nội dung bài đăng (post_content) và bình luận nguồn (comment_content)
 * từ phản hồi của AI (Gemini hoặc Ollama), xử lý triệt để:
 * - Chuẩn JSON có/không có bọc markdown
 * - JSON có unescaped literal newlines (lỗi phổ biến khiến JSON.parse bị throw)
 * - JSON bị thiếu ngoặc đóng hoặc lẫn text giải thích bên ngoài
 * - TUYỆT ĐỐI không để nguyên chuỗi JSON thô { "post_content": ... } hiển thị ra bài viết người dùng!
 */
export function parseAiJsonPostResponse(rawInput: string): { postContent: string; commentContent: string } {
  if (!rawInput || typeof rawInput !== 'string') {
    return { postContent: '', commentContent: '' };
  }

  let text = rawInput.trim();

  // 1. Loại bỏ bọc markdown ```json ... ```
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  // 2. Thử parse trực tiếp với JSON.parse tiêu chuẩn
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object') {
      const p = String(parsed.post_content || '').trim();
      const c = String(parsed.comment_content || '').trim();
      if (p || c) {
        return { postContent: p, commentContent: c };
      }
    }
  } catch {
    // Không parse được theo strict JSON, tiếp tục bóc tách bằng regex
  }

  // 3. Thử tìm khối JSON { ... } và parse
  const blockMatch = text.match(/\{[\s\S]*\}/);
  if (blockMatch) {
    try {
      const parsed = JSON.parse(blockMatch[0]);
      if (parsed && typeof parsed === 'object') {
        const p = String(parsed.post_content || '').trim();
        const c = String(parsed.comment_content || '').trim();
        if (p || c) {
          return { postContent: p, commentContent: c };
        }
      }
    } catch {
      // Tiếp tục fallback
    }
  }

  // 4. Fallback thông minh: Regex trích xuất từng trường (xử lý unescaped newlines & quotes)
  let extractedPost = '';
  let extractedComment = '';

  // Regex trích xuất post_content: từ "post_content"\s*:\s*" đến trước "comment_content" hoặc cuối chuỗi
  const postPattern = /"post_content"\s*:\s*"([\s\S]*?)(?=(?:",\s*"comment_content"|"\s*,\s*\n\s*"comment_content"|",\s*\n\s*"|"\s*\}|$))/;
  const postMatch = text.match(postPattern);
  if (postMatch && postMatch[1]) {
    extractedPost = postMatch[1];
  } else {
    const loosePost = text.match(/"post_content"\s*:\s*"([\s\S]*?)(?="comment_content"|\}\s*$|$)/i);
    if (loosePost && loosePost[1]) {
      extractedPost = loosePost[1].replace(/",?\s*$/, '');
    }
  }

  // Regex trích xuất comment_content
  const commentPattern = /"comment_content"\s*:\s*"([\s\S]*?)(?=(?:"\s*\}|"\s*$|$))/;
  const commentMatch = text.match(commentPattern);
  if (commentMatch && commentMatch[1]) {
    extractedComment = commentMatch[1];
  } else {
    const looseComment = text.match(/"comment_content"\s*:\s*"([\s\S]*?)(?=\}\s*$|$)/i);
    if (looseComment && looseComment[1]) {
      extractedComment = looseComment[1].replace(/",?\s*$/, '');
    }
  }

  const unescapeJsonString = (str: string): string => {
    return str
      .replace(/\\r\\n/g, '\n')
      .replace(/\\n/g, '\n')
      .replace(/\\t/g, '\t')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .trim();
  };

  extractedPost = unescapeJsonString(extractedPost);
  extractedComment = unescapeJsonString(extractedComment);

  // 5. Nếu vẫn chưa bóc tách được và chuỗi trông giống JSON { "post_content": ... }
  // Loại bỏ hoàn toàn các ký tự cú pháp JSON thừa
  if (!extractedPost) {
    if (text.includes('"post_content"') || text.startsWith('{')) {
      const cleanedText = text
        .replace(/\{[\s\r\n]*"post_content"[\s\r\n]*:[\s\r\n]*"?/i, '')
        .replace(/"?[\s\r\n]*,[\s\r\n]*"comment_content"[\s\r\n]*:[\s\r\n]*"?[\s\S]*$/i, '')
        .replace(/[\s\r\n]*\}[\s\r\n]*$/, '');
      extractedPost = unescapeJsonString(cleanedText);
    } else {
      extractedPost = text;
    }
  }

  return {
    postContent: extractedPost.trim(),
    commentContent: extractedComment.trim(),
  };
}

/**
 * Vệ sinh an toàn nội dung bài viết trước khi lưu DB hoặc hiển thị UI
 */
export function sanitizePostAndComment(
  postContent: string,
  commentContent?: string
): { postContent: string; commentContent: string } {
  let p = (postContent || '').trim();
  let c = (commentContent || '').trim();

  // Nếu post_content bị dính định dạng JSON { "post_content": ... }
  if (p.startsWith('{') || p.includes('"post_content"')) {
    const parsed = parseAiJsonPostResponse(p);
    if (parsed.postContent) {
      p = parsed.postContent;
    }
    if (!c && parsed.commentContent) {
      c = parsed.commentContent;
    }
  }

  return { postContent: p, commentContent: c };
}
