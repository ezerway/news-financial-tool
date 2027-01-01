# Project Guidelines — News Financial Tool

Dự án sử dụng **Next.js 16 (App Router, `cacheComponents: true`, webpack)**, **SQLite (`better-sqlite3`, WAL mode)**, **Playwright** (automation đăng Facebook, TikTok, YouTube Shorts, Zalo) và **HyperFrames** (21 mẫu video 9:16).

- Luôn tuân thủ thêm hướng dẫn trong `AGENTS.md` (Next.js 16 docs tại `node_modules/next/dist/docs/`).
- Các quy tắc chi tiết được phân tách theo chuyên đề trong `.agents/rules/`:
  - `.agents/rules/deploy-and-git.md` — Quy trình Git, CI/CD auto-deploy, bảo mật `.env` & `storage/`.
  - `.agents/rules/nextjs16-and-sqlite.md` — Ràng buộc Next.js 16 `cacheComponents`, SQLite migration & `active_geos`.
  - `.agents/rules/playwright-and-queue.md` — Hàng đợi FIFO `playwright_jobs`, không kill browser, lưu debug video, Meta selectors & `/go/` redirect proxy.
  - `.agents/rules/video-templates-and-geo.md` — Thương hiệu từ Settings (`brand_name`), chuẩn template 9:16, chống cắt số có dấu `,`, checklist thêm template & vùng `geo`.
  - `.agents/rules/ui-mobile-and-i18n.md` — Bắt buộc i18n (`vi`/`en`) cho mọi text/label, responsive Mobile & Desktop, tương thích iOS Safari/PWA.
