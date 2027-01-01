---
description: Quy tắc an toàn cho Playwright automation, hàng đợi FIFO, Cron daemon, Meta selectors và Link Redirect Proxy.
---

# Playwright, Queue & Publishing Rules

1. **Hàng đợi tuần tự FIFO (`playwright_jobs`)**:
   - Mọi tác vụ Playwright đăng bài, đăng Reel hoặc bình luận đều PHẢI đi qua `src/services/playwright-queue.ts` (`enqueuePlaywrightJob` / `enqueueAndWaitPlaywrightJob`) để đảm bảo chỉ mở tối đa 1 trình duyệt Chromium tại 1 thời điểm trên `browser-profile` dùng chung.
2. **Tuyệt đối không kill Playwright đang chạy**:
   - Khi cron daemon (`scripts/cron-daemon.ts`) kích hoạt chu kỳ mới, luôn chờ bằng `waitForPlaywrightIdle()` cho đến khi job đang chạy hoàn tất — không bao giờ kill tiến trình Chromium/Playwright hay cấu hình `cron_restart` ép restart PM2 trên `trendpulse-cron`.
3. **Lưu đầy đủ Debug Video & Screenshot khi lỗi**:
   - Mọi publisher Reel (`fb-reel.ts`, `tiktok-reel.ts`, `youtube-reel.ts`, `zalo-reel.ts`) khi gặp lỗi đều PHẢI lưu video debug thông qua `savePlaywrightDebugVideo()` (hỗ trợ 3 lớp fallback khôi phục file `.webm` ngay cả khi browser bị đóng đột ngột) và lưu ảnh chụp lỗi nếu page chưa đóng.
4. **Selector an toàn trên Meta Business Suite**:
   - **KHÔNG** dùng `page.locator('div:has-text("...")').first()` để tìm phần tử con (vì `:has-text` khớp từ thẻ `<div>` gốc ngoài cùng của cả trang). Hãy dùng `page.getByText(...)` rồi đi ngược lên ancestor nhỏ nhất chứa đúng phần tử mục tiêu.
   - Khi chuyển bước (`Create → Edit`), luôn dùng vòng lặp kiểm tra trạng thái nút `Next` + xác nhận màn hình đích đã xuất hiện thay vì chỉ `click({ force: true })` một lần.
   - Phần chọn nhạc nền trên Facebook Reel chỉ random trong top đầu (không random toàn bộ danh sách quá dài).
5. **Tracking `#<ID>` & Link Redirect Proxy**:
   - Luôn chèn hashtag `#<post_or_reel_id>` nối cùng dòng hashtag cuối trên cả 5 kênh đăng để phục vụ tìm kiếm lại bài đăng & auto-comment.
   - Mọi URL nguồn trong bình luận (Post & Reel) đều phải đi qua `convertCommentLinks` / `convertToRedirectUrl` kèm `{ ref, pid, country }` để sinh dạng `/go/?to=...&ref=...&pid=...&country=<ISO2>`.
