# i18n-full-coverage

## Service
vector-admin-web (hai cổng: quản trị và doanh nghiệp)

## Purpose
Sau `admin-web-i18n`, chỉ khung trang, đăng nhập và component dùng chung được dịch; phần lớn chữ trong trang nghiệp vụ, thông báo lỗi, toast, mã trạng thái do hệ thống trả về vẫn là tiếng Việt khi chọn EN. Đồng thời việc đọc cookie ngôn ngữ trên server (`getRequestConfig`) biến mọi route thành dynamic: Next không prefetch, mỗi lần chuyển tab phải chờ server dựng trang. Spec này dịch hết chữ do frontend tạo ra và chuyển việc chọn ngôn ngữ sang phía trình duyệt để trang trở lại static.

## API / Interface
- Mới `src/i18n/runtime.ts` (client): đọc cookie `NEXT_LOCALE` một lần lúc nạp module.
  - `activeLocale: Locale`, `activeMessages`, `dateLocale` (`'vi-VN' | 'en-US'`), `TIME_ZONE = 'Asia/Ho_Chi_Minh'`.
  - `tr = createTranslator({ locale, messages })` — dùng được ngoài component (lib, map nhãn cấp module); `tr.rich` cho chuỗi có thẻ.
  - `trValue(prefix, value, fallback?)`: dịch mã hệ thống theo `prefix.value`; thiếu khoá thì trả `fallback ?? value`.
- Mới `src/components/i18n/I18nProvider.tsx`: render phía client (`useSyncExternalStore`), bọc `NextIntlClientProvider` với `activeLocale/activeMessages`, đặt `document.documentElement.lang` và `document.title`.
- `src/app/layout.tsx`: metadata tĩnh từ `vi.common.meta`, `<html lang={defaultLocale}>`, bọc `<I18nProvider>`.
- `next.config.ts`: bỏ `createNextIntlPlugin`. Xoá `src/i18n/request.ts`.
- `LocaleSwitcher`: ghi cookie rồi `window.location.reload()`.
- Mới `src/app/(admin)/admin/loading.tsx`, `src/app/dashboard/loading.tsx`: khung chờ dạng pulse.
- `messages/{vi,en}.json`: thêm các namespace `lib.*`, `ui.*`, `chat.*`, `account.*`, `agent.*`, `dispatch.*`, `assistant.*` (`card`, `widget`, `withdrawal`, `report`, `location`), `admin*`, `biz*`, `statement.*`, `tracking`, `enums.*` (`orderStatus`, `driverStatus` + `INCIDENT`, `vehicleStatus`, `tier`, `role`, `serviceType`, `incidentType`), `notifications.loyaltyVoucherIssued*`.
- Xoá `src/lib/messages.ts`; `notificationText.ts` dùng `tr`.

## Logic
1. Chọn ngôn ngữ ở client: `runtime.ts` đọc cookie; server không đọc cookie nữa nên mọi trang danh sách là static (○) và được prefetch.
2. Chuỗi trong component, lib, map nhãn cấp module → `tr('<namespace>.<key>')`; chuỗi có thẻ → `tr.rich`; đoạn văn nhiều dòng có số liệu → một khoá có biến (`{count}`, `{amount}`, ICU plural ở bản EN).
3. Mã trạng thái/loại từ backend (đơn, tài xế, xe, hạng thành viên…) → `trValue('enums.<x>', code, nhãnBackend)`; hạng thành viên dịch theo `tier` thay vì `tierLabel` tiếng Việt của backend.
4. Bảng kê đối soát: dịch cả trang và file Excel/CSV xuất ra (tiêu đề cột, tên sheet, dòng tổng hợp, ghi chú).
5. Trợ lý AI: khung chat, câu gợi ý, thẻ nháp đơn (trạng thái, chip, bảng, báo giá, kết quả).
6. Ngày giờ trong chuỗi dịch dùng `dateLocale`.
7. Giữ nguyên tiếng Việt: chuỗi so khớp với thông báo lỗi backend (`includes(...)`), lý do huỷ đơn gửi xuống backend, log console, metadata server của `/track/[token]`, ký hiệu tiền `đ`.

## Dependencies
`next-intl` 4.15 (dùng `createTranslator`, `NextIntlClientProvider`, không dùng plugin). Không gọi thêm service nào.

## Edge cases
- Cookie lạ hoặc không có → `defaultLocale` (`vi`).
- Mã hệ thống chưa có khoá → hiện nguyên mã/nhãn backend, không lỗi.
- Câu tự do backend trả bằng tiếng Việt (thông báo lỗi, ví dụ bảng giá) → hiện nguyên văn; muốn dịch backend phải trả mã.
- Đổi ngôn ngữ → tải lại trang để map nhãn cấp module nạp lại theo ngôn ngữ mới.

## Tests
1. `src/i18n/messages.test.ts`: `vi` và `en` cùng tập khoá; cùng biến và thẻ ở mỗi câu (chấp nhận ICU plural).
2. `src/lib/business-statement.test.ts` (sẵn có) pass với bản dịch `vi`.
3. `npx tsc --noEmit` sạch (khoá dịch được kiểm kiểu theo `vi.json`); `npx vitest run` pass toàn bộ.
4. `next build`: các route danh sách admin và doanh nghiệp là static (○).
5. Playwright bản production: chuyển 8 tab admin 2 vòng, trễ mạng giả lập 150 ms → 0 request RSC, ~45 ms/lần (bản cũ ~210 ms, 1 request/lần).
6. Playwright EN: bảng kê, bảng giá, tài khoản, tài xế, trợ lý AI không còn chữ tiếng Việt do frontend tạo (trừ ký hiệu `đ` và dữ liệu backend).

## Notes / Constraints
- Không đổi bố cục hay màu; mọi thay đổi giao diện thuộc spec `ui-slop-sweep`.
- Từ chối tạm: dịch câu tự do của backend (cần backend trả mã lỗi).
