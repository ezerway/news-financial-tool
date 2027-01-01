---
description: Quy tắc bắt buộc về đa ngôn ngữ i18n cho mọi text/label và tương thích Responsive Mobile & Desktop / iOS PWA.
---

# UI, Mobile/Desktop Responsive & i18n Rules

1. **Bắt buộc hỗ trợ i18n cho 100% text & label**:
   - Mọi text, label, placeholder, tooltip (`title`), nút bấm, tiêu đề modal, trạng thái badge, tùy chọn dropdown và thông báo lỗi trên giao diện **bắt buộc phải hỗ trợ song ngữ (`vi` / `en`)** qua `useI18n()` (`t(...)` hoặc `lang === 'vi' ? ... : ...`).
   - Không được hardcode chuỗi chỉ có tiếng Việt hoặc chỉ có tiếng Anh trên UI.
2. **Bắt buộc chạy tốt trên cả Mobile lẫn Desktop**:
   - Mọi màn hình, card, form, bảng và modal phải hiển thị gọn gàng và dễ thao tác trên cả màn hình nhỏ (375px–430px) lẫn desktop:
     - Mọi thanh toolbar chứa nhiều nút hành động trong card bắt buộc có `flex-wrap` để không bao giờ bị cắt mép phải.
     - Dùng grid responsive (`grid-cols-1 sm:grid-cols-...`) và `min-w-0` / `truncate` hợp lý.
     - Modal luôn có `max-h-[90vh] overflow-y-auto` và padding an toàn trên mobile.
     - Các nút bấm có vùng chạm rõ ràng, khoảng cách hợp lý trên cảm ứng.
3. **Tương thích iOS Safari & PWA**:
   - Không dùng `overflow-x: hidden` trên phần tử cha của bottom tab bar `fixed` hoặc sticky header (dùng `overflow-x: clip`), kết hợp `min-h-dvh`, `transform-gpu`, `z-40`, và tính `env(safe-area-inset-top)` cho sticky sub-tabs.
4. **Quy ước hiển thị dữ liệu**:
   - Badge đếm số lượng trên thanh điều hướng luôn hiển thị **đúng số thực** (`{tab.count}`), không rút gọn thành `99+`.
   - Nút xác nhận xóa (confirm delete) phải thiết kế rõ ràng, cân đối, có nút Hủy đi kèm.
