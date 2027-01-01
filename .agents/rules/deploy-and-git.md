---
description: Quy trình Git, kiểm tra TypeScript, CI/CD auto-deploy và bảo mật cho news-financial-tool.
---

# Deploy, Git & Security Rules

1. **CI/CD Auto-Deploy (Chỉ cần `git push`)**:
   - Đẩy code lên nhánh `main` sẽ tự động kích hoạt `.github/workflows/deploy.yml` để build và deploy lên VPS.
   - **KHÔNG** tự ý SSH vào VPS để `git pull`, `npm run build` hay `pm2 restart` trừ khi người dùng yêu cầu kiểm tra log, DB hoặc xử lý sự cố trực tiếp trên VPS.
2. **Kiểm tra trước khi Push**:
   - Luôn chạy `npx tsc --noEmit` đạt 0 lỗi trước khi `git commit` và `git push`.
3. **Review trước khi Commit/Push**:
   - Với các tính năng lớn, mẫu video mới hoặc thay đổi giao diện mà người dùng yêu cầu xem trước, chỉ giữ thay đổi ở local (kèm ảnh preview nếu có) và chờ người dùng xác nhận rồi mới commit & push.
4. **Bảo mật & Giữ sạch Repo**:
   - Tuyệt đối không commit `.env`, `storage/*.db`, `storage/browser-profile`, file cookies/session, hay file scratch/tạm.
   - Khi thao tác trên repo liên quan (`/Volumes/KINGSTON/Code/financial-news`), luôn kiểm tra `git status` và chỉ `git add` đúng các file bạn chỉnh sửa — không stage nhầm file đang sửa dở khác.
