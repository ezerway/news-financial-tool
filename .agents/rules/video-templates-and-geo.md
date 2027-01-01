---
description: Chuẩn thiết kế Video Template 9:16, ảnh bài viết, thương hiệu cấu hình qua Settings và checklist mở rộng khu vực geo.
---

# Video Templates, Post Images & Geo Rules

1. **Thương hiệu cấu hình trong Settings (Không hardcode)**:
   - Tuyệt đối không hardcode `TRENDPULSE` hoặc tên thương hiệu cố định trong template video hay ảnh bài viết.
   - Luôn đọc tên thương hiệu từ Settings (`brand_name`, mặc định `Financial News`) để người dùng có thể đổi thương hiệu linh hoạt.
2. **Chuẩn Video Template 9:16 (`src/services/video/templates/`)**:
   - Mỗi template xuất HTML độc lập (720×1280), expose hàm `window.seekTo(t)` deterministic (`0..DURATION`) và tự chạy qua `requestAnimationFrame` khi `window.__AUTO_PLAY__ = true`.
   - Sử dụng `calculateVideoDuration`, `paginateContentFragments`, `getTemplateStrings` từ `./index` để hỗ trợ đầy đủ đa ngôn ngữ (`vi` / `en` / `ja`).
   - Khóa tiêu đề slide nội dung gọn **1 dòng** (`white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0;`).
   - Khi tách đoạn dài trong `paginateContentFragments`, chỉ tách tại dấu câu có khoảng trắng theo sau (`/(?:[,;:]\s+|、)/`), **tuyệt đối không cắt giữa con số có dấu phẩy** (`1,850`, `12,5%`).
   - Câu footer/fallback trên slide phải ngắn gọn, tránh tràn nhiều dòng.
3. **Checklist khi thêm Video Template mới (đủ 5 nơi)**:
   - `src/services/video/templates/types.ts` (`VideoTemplateId`)
   - `src/services/video/templates/index.ts` (`TEMPLATES`, `TEMPLATE_LIST`, `getRandomTemplateId()`)
   - `src/components/SettingsTab.tsx`
   - `src/components/SlidePreviewModal.tsx`
   - `src/components/TrendsTab.tsx`
4. **Checklist khi thêm Khu vực (`geo`) mới**:
   - Backend: `src/lib/db.ts` (`resolveTargetLanguage`), `src/services/crawler.ts` (`REGION_SEARCH_CONFIG`), `src/services/ai-generator.ts` (`getRegionHashtags`), `src/services/post-image-generator.ts` (`detectNewsIllustrationTheme`).
   - Playwright targeting: `fb-automation.ts`, `fb-reel.ts`, `youtube-reel.ts` (`mapCountries`).
   - Frontend UI: `SettingsTab.tsx`, `TrendsTab.tsx`, `PostsTab.tsx`, `ReelsTab.tsx`.
