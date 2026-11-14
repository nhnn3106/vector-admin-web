# mobile-layout

## Service
vector-admin-web (cổng quản trị `/admin/*` và cổng doanh nghiệp `/dashboard/*`, trang đăng nhập/đăng ký)

## Purpose
Ở bề rộng điện thoại (390px) web bị tràn mép phải và bị bóp: sidebar thu gọn vẫn chiếm 70–80px, card đăng nhập bị cắt, trang đặt đơn và điều phối bị cắt, bảng bị ép cột. Spec này đưa mọi trang về dùng được ở 390px mà không đổi giao diện desktop (≥ 768px).

## API / Interface
Không đổi API, route hay props công khai. Thay đổi trong component:
- `AdminLayout` (`src/app/(admin)/admin/layout.tsx`): thêm nút mở ngăn kéo trên header (`aria-label="Mở thanh điều hướng"`, chỉ hiện `< md`), lớp phủ `fixed inset-0` khi mở, hàm nội bộ `closeSidebarOnMobile()`.
- `DashboardSidebar`: thêm nút ☰ nổi `fixed top-4 left-4` (chỉ hiện `< md`), lớp phủ, tự đóng khi `pathname` đổi trên mobile. `LogoutConfirmModal` render ngoài `<aside>`.
- `OrderDetailsPanel`: bề rộng `w-full md:w-[450px]`.

## Logic
1. Mốc mobile là `max-width: 767px` (Tailwind `md`). Từ 768px trở lên giữ nguyên bố cục cũ.
2. Sidebar admin và sidebar doanh nghiệp trên mobile là ngăn kéo `fixed`, đóng thì `-translate-x-full` (không chiếm chỗ), mở thì rộng 240–256px, có lớp phủ tối; chạm lớp phủ hoặc chọn một mục thì đóng.
3. Nội dung admin bỏ `pl-20/pl-64` trên mobile (`md:pl-*`).
4. Cột form ở trang đăng nhập, quên mật khẩu, đăng ký thêm `min-w-0` để card không bị nội dung đẩy rộng hơn màn hình.
5. `/dashboard` (đặt đơn) và `/admin/dispatch` trên mobile xếp dọc: bản đồ thành dải cố định (35dvh / 45dvh), panel chiếm phần còn lại và tự cuộn. Dispatch đổi `-m-8` thành `-m-4 md:-m-8` cho khớp padding `p-4` của `main` trên mobile.
6. Panel khai báo hàng (`OrderDetailsPanel`) trên mobile phủ toàn màn hình.
7. Bảng ở drivers, kyc, users, promotions có `min-w` để cuộn ngang thay vì ép cột; khung bảng phí theo hạng đổi `overflow-hidden` thành `overflow-x-auto`.
8. Nút trợ lý AI nhỏ hơn trên mobile (48px); `main` admin và `PageLayout` doanh nghiệp chừa `pb-24` trên mobile để nút không che nội dung cuối; form đặt đơn chừa `pb-20`.
9. Tên hiển thị ở `AccountView` xuống dòng thay vì `truncate`.

## Dependencies
Không gọi thêm service nào. Chỉ dùng Tailwind CSS 4 có sẵn và Redux `appSlice` (`setSidebarOpen`, `toggleSidebar`) cho sidebar admin.

## Edge cases
- Xoay ngang hoặc kéo cửa sổ từ mobile lên desktop khi ngăn kéo đang mở: từ `md` trở lên lớp phủ ẩn (`md:hidden`) và sidebar luôn `translate-x-0`.
- `<aside>` có `transform` nên mọi phần tử `fixed` bên trong bị neo theo aside: modal đăng xuất phải nằm ngoài aside.
- Trang tự quản lý chiều cao (`/dashboard`, `/admin/dispatch`) không dùng `pb-24` của `main` mà tự chừa chỗ.
- Bảng rỗng vẫn giữ `min-w` nên khung cuộn ngang vẫn có, không lỗi.

## Tests
Kiểm bằng Playwright ở viewport 390×844 (mobile) và 1440×900 (desktop), đăng nhập tài khoản seed admin và business01:
1. 21 trang (`/login`, `/register-business`, `/forgot-password`, 13 trang `/admin/*`, 8 trang `/dashboard/*`) → không có phần tử nào vượt mép phải mà không nằm trong vùng cuộn ngang; `scrollWidth == innerWidth`.
2. Mobile `/admin`: bấm "Mở thanh điều hướng" → ngăn kéo hiện; bấm "Tài xế & đội xe" → chuyển trang và ngăn kéo đóng.
3. Mobile `/dashboard/history`: bấm ☰ → ngăn kéo hiện; chọn "Ví doanh nghiệp" → chuyển trang, ngăn kéo đóng.
4. Mobile `/dashboard`: bản đồ ở trên, nút "Tạo đơn hàng" thấy được khi cuộn form.
5. Desktop `/admin`, `/admin/dispatch`, `/dashboard`, `/dashboard/history` → giống hệt trước khi sửa.
6. `npx tsc --noEmit` sạch, `npx vitest run` pass toàn bộ.

## Notes / Constraints
- Không đổi màu, chữ, i18n (để các spec sau).
- `npm run lint` đang hỏng sẵn trên máy (thiếu `eslint-config-next/core-web-vitals`, `package.json` khai báo `eslint-config-next@^0.2.4`), không thuộc phạm vi spec này.
