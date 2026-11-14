# brand-palette

## Service
vector-admin-web (toàn bộ giao diện hai cổng)

## Purpose
Màu chính của web (`#0056D2`, hue 260, ngả tím) và `#00D26A` lệch tông logo, trong khi tài liệu ghi là "trích từ logo". Giao diện còn nhiều dấu hiệu "AI-slop" (gradient xanh → tím, bóng phát sáng màu, emoji làm icon, icon sidebar cầu vồng, nhãn CHỮ HOA giãn chữ). Spec này đưa màu về đúng logo và dọn các dấu hiệu đó theo hướng dẫn của hallmark và impeccable cho giao diện vận hành.

## API / Interface
Token trong `src/app/globals.css` (`@theme`):
- Thang `--color-blue-50…950` ghi đè bằng dải OKLCH theo hue logo (240–256). `--color-blue-600 = #0072be` (chữ trắng 5.1:1), `--color-blue-900 = #14365d`.
- Thang `--color-green-50…950` theo đuôi logo (hue 150–156); `--color-emerald-*` trỏ về `green-*`; `--color-indigo-*` trỏ về bậc tối hơn của `blue-*`.
- `--color-primary-blue = blue-600`, `--color-primary-green = green-600`, mới: `--color-brand-navy = blue-900`, `--color-brand-navy-hover = blue-800`, `--color-brand-lime = #aff586`.
- Lớp base mới: `:focus-visible` (outline 2px `blue-500`, offset 2px), `::selection`, `caret-color`, `scrollbar-color`, `font-variant-numeric: tabular-nums` cho `table` và `.tabular-nums`, `overflow-x: clip` trên `html, body`, khối `prefers-reduced-motion: reduce`.
- Bỏ utility `.text-gradient` (không còn nơi dùng).

## Logic
1. Lấy mẫu màu logo (`public/images/logo.png`): `#0D5391 → #116DBE → #33BEF2 → #83F6FA → #6BD48A → #A8F48E`. Dựng dải 11 bậc trong gam sRGB, giữ hue theo logo.
2. Ghi đè thang Tailwind thay vì sửa từng class, để mọi `bg-blue-600`, `text-emerald-700` sẵn có đổi theo.
3. Thay mã màu viết cứng: `#00264d` → `bg-brand-navy`/`text-brand-navy`, `#003b76` → `hover:bg-brand-navy-hover`, `#0056d2` → `bg-primary-blue` (marker Mapbox cần chuỗi màu: `#0072be` kèm chú thích).
4. Bỏ 8 gradient xanh → tím/indigo: thay bằng màu đặc (`bg-blue-600`, `bg-brand-navy`, chữ "Vector Fleet" màu đặc). Giữ gradient mờ ảnh banner ở trang auth.
5. Bóng màu `shadow-(blue|indigo|violet)-*` → `shadow-slate-900/10`.
6. Emoji làm icon (💸 💰 🔔 ⚠️ 🛰️ 🗺️ 🏢 📦 🏠 ℹ️ 👋) → icon Phosphor/Lucide hoặc bỏ.
7. Sidebar doanh nghiệp: bỏ màu riêng từng mục; mục đang chọn `bg-blue-50` + icon `text-blue-600`.
8. Bỏ `uppercase tracking-wide*` (76 chỗ) và eyebrow trên tiêu đề modal (đăng xuất, huỷ đơn: xoá; duyệt rút, đánh giá, sửa địa điểm: bỏ chữ hoa).
9. Khung admin: mục menu đang chọn `blue-500` → `blue-600`; nút "Đăng xuất" từ đỏ sang nút viền trung tính; nhãn menu tiếng Việt viết hoa đầu câu.
10. Trang voucher và phần chọn tài xế ở trang ví: màu tím → màu thương hiệu.
11. `transition-all` → `transition`, trừ sidebar co giãn chiều rộng.
12. Cập nhật `Logistics_Design_System.md` § 1.1 với bảng màu và quy tắc dùng màu mới.

## Dependencies
Không gọi service nào. Tailwind CSS 4 (`@theme`), `@phosphor-icons/react`, `lucide-react` có sẵn.

## Edge cases
- Dark mode admin (`.admin-themed`): `emerald-600/700` trỏ về `green-400`; nền nhạt dùng `color-mix` với `green-500`.
- Component đặt `outline-none` vẫn dùng vòng `focus:ring-*` riêng (utility layer thắng base).
- `prefers-reduced-motion`: animation và transition rút về 0.01ms.
- Nút ngôn ngữ mất `uppercase` khi bỏ class: hiển thị bằng `next.toUpperCase()`.

## Tests
1. `npx tsc --noEmit` sạch; `npx vitest run` pass toàn bộ (thêm 0 test, sửa 0 test).
2. Playwright desktop 1440×900: `/login`, `/admin`, `/admin/dispatch`, `/admin/drivers`, `/admin/users`, `/admin/finance`, `/dashboard`, `/dashboard/wallet` → nút chính màu `#0072BE`, không còn gradient tím, không glow, thẻ số dư nền navy.
3. Playwright mobile 390×844: 21 trang không tràn mép phải.
4. Grep: không còn `bg-gradient-to-* … to-indigo`, `shadow-blue-*/`, `uppercase tracking-wide`, mã `#00264d|#0056d2` trong `src/`.
5. `next build` thành công.

## Notes / Constraints
- Không đổi bố cục, chức năng hay nội dung chữ ngoài nhãn menu.
- Tiêu đề và nhãn trong thân trang vẫn viết hoa từng chữ, cỡ chữ 9–10px chưa nâng, ô số liệu trang tổng quan chưa làm lại: thuộc spec `ui-consistency-pass`.
