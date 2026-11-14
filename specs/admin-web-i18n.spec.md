# admin-web-i18n

## Service
vector-admin-web (cả hai cổng: quản trị và doanh nghiệp)

## Purpose
Web đang trộn tiếng Anh và tiếng Việt (trang đăng nhập "Welcome Back", breadcrumb "Overview") và không có cách đổi ngôn ngữ. Spec này dựng hạ tầng i18n tiếng Việt + tiếng Anh, có nút chuyển ngôn ngữ, và dịch phần khung cùng các trang dùng chung. Thân các trang nghiệp vụ chuyển dần ở các spec sau.

## API / Interface
- Thư viện: `next-intl@4.15.1`, chế độ **không routing** (URL giữ nguyên `/admin`, `/dashboard`).
- `src/i18n/config.ts`: `locales = ['vi','en']`, `defaultLocale = 'vi'`, `LOCALE_COOKIE = 'NEXT_LOCALE'`, `isLocale(value): value is Locale`.
- `src/i18n/request.ts`: `getRequestConfig` đọc cookie `NEXT_LOCALE`, trả `{ locale, timeZone: 'Asia/Ho_Chi_Minh', messages }`.
- `src/i18n/global.d.ts`: khai báo `AppConfig { Locale; Messages: typeof vi.json }` để khoá dịch được kiểm lúc biên dịch.
- `messages/vi.json`, `messages/en.json`: namespace `common`, `auth.login`, `auth.forgot`, `auth.register`, `adminShell`, `businessShell`, `account`.
- Component `LocaleSwitcher({ tone?: 'adaptive' | 'light', className?: string })`: nút hiển thị mã ngôn ngữ đích (`EN`/`VI`), `aria-label="Chuyển sang <ngôn ngữ>"`.
- `next.config.ts` bọc bằng `createNextIntlPlugin('./src/i18n/request.ts')`.

## Logic
1. Mỗi request, `request.ts` đọc cookie `NEXT_LOCALE`; giá trị không hợp lệ hoặc thiếu → `vi`.
2. Root layout (`src/app/layout.tsx`) gọi `getLocale()`, đặt `<html lang={locale}>`, bọc app trong `NextIntlClientProvider` (provider tự nhận messages), metadata lấy từ `common.meta`.
3. `LocaleSwitcher` ghi cookie `NEXT_LOCALE=<đích>; path=/; max-age=31536000; samesite=lax` rồi `router.refresh()` trong `startTransition`; không đổi URL.
4. Vị trí nút: header admin (cạnh chuông); cụm ví + chuông của cổng doanh nghiệp (desktop) và trong ngăn kéo sidebar (mobile); góc phải trên các trang auth.
5. Breadcrumb admin hiện nhãn đã dịch của mục menu đang mở (`adminShell.nav.*`), trang thông báo dùng `adminShell.page.notifications`; không còn suy từ đoạn URL.
6. Chuyển sang `useTranslations`: admin layout, `DashboardSidebar`, trang login, quên mật khẩu, đăng ký doanh nghiệp, `LogoutConfirmModal`, `NotificationBell`, `NotificationListView`, `WalletWidget` (toast), `AuthGuard`, `AccountView`, `ContactChangeCard`.
7. Bản tiếng Việt giữ nguyên chữ cũ, trừ trang auth trước đây bằng tiếng Anh nay có bản tiếng Việt, và mục menu "Điều Phối Tuyến (Dispatch)" bỏ phần "(Dispatch)".
8. Chuỗi so khớp thông báo do server trả về (vd. `message.includes('chưa được xác minh')`) giữ nguyên tiếng Việt vì là logic.

## Dependencies
- npm: `next-intl` (runtime), `intl-messageformat` (devDependency, chỉ cho test).
- Không gọi thêm service backend. Cookie `NEXT_LOCALE` chỉ đọc ở server Next.

## Edge cases
- Cookie lạ (`NEXT_LOCALE=fr`) → dùng `vi`, không lỗi.
- Đổi ngôn ngữ giữa lúc đang có thông báo ở form quên mật khẩu → state lưu **khoá** (`smsSent`, `codeSent`, `resetDone`) nên thông báo đổi theo ngôn ngữ mới.
- Đổi ngôn ngữ không được bắn lại toast biến động ví (effect của `WalletWidget` chỉ chạy khi số dư đổi).
- Root layout đọc cookie nên mọi route render động (ƒ); chấp nhận vì gần như toàn bộ là trang sau đăng nhập.
- Trên mobile, cụm ví + chuông `fixed` đè lên ngăn kéo nếu thêm nút ngôn ngữ vào đó, nên mobile đặt nút trong ngăn kéo.

## Tests
1. `src/i18n/messages.test.ts`: `vi.json` và `en.json` có đúng cùng bộ khoá.
2. Cùng file: mỗi câu dùng cùng biến `{x}` và thẻ `<x>` ở cả hai ngôn ngữ.
3. Cùng file: mọi câu là cú pháp ICU hợp lệ (`IntlMessageFormat` không ném lỗi).
4. `npx tsc --noEmit` bắt khoá dịch sai/thiếu nhờ `global.d.ts`.
5. Playwright: mở `/login` (mặc định tiếng Việt), bấm nút "Chuyển sang English" → `document.documentElement.lang === 'en'`, chữ đổi sang tiếng Anh; đăng nhập admin và business01, chuyển EN → sidebar, header, trang tài khoản, thông báo hiện tiếng Anh; không có lỗi console liên quan i18n.
6. `next build` thành công.

## Notes / Constraints
- Không dùng tiền tố URL `/vi`, `/en` (sẽ phải dời mọi route vào `app/[locale]`, sửa `proxy.ts`, `AuthGuard`).
- Khi dev, sửa `messages/*.json` cần khởi động lại `next dev` mới thấy chữ mới; bản build không bị ảnh hưởng.
