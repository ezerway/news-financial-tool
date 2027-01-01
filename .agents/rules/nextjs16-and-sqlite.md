---
description: Ràng buộc bắt buộc cho Next.js 16 Route Handlers, SQLite WAL migrations và lọc vùng active_geos.
---

# Next.js 16 & SQLite Rules

1. **Next.js 16 `cacheComponents: true`**:
   - Dự án bật `cacheComponents: true` trong `next.config.ts`.
   - **TUYỆT ĐỐI KHÔNG** sử dụng `export const dynamic = 'force-dynamic'` trong Route Handler (sẽ làm lỗi `next build`).
   - Thay vào đó, luôn gọi `await connection()` từ `'next/server'` ở đầu handler khi cần dynamic rendering.
2. **SQLite (`better-sqlite3`, WAL mode)**:
   - Mọi thay đổi schema trong `src/lib/db.ts` phải **idempotent** (`CREATE TABLE IF NOT EXISTS`, `ALTER TABLE ... ADD COLUMN` bọc `try/catch`).
   - Không suy đoán tên cột:
     - Bảng `posts` và `reels` dùng `created_at` / `published_at` (KHÔNG có cột `updated_at`).
     - Bảng `activity_logs` dùng cột `action` (KHÔNG có cột `category` hay `module`).
     - Trạng thái `posts.status` hợp lệ: `'draft' | 'scheduled' | 'queued' | 'publishing' | 'published' | 'failed'`.
3. **Tuân thủ `active_geos`**:
   - Mọi luồng cào dữ liệu, fallback stored trends và bulk retry (`crawler.ts`, `auto-runner.ts`) bắt buộc phải lọc chặt theo danh sách `getActiveGeos()` đang bật trong Cài đặt.
