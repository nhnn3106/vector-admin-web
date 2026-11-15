# ui-slop-sweep

## Service
vector-admin-web (hai cổng: quản trị và doanh nghiệp)

## Purpose
`brand-palette` và `ui-consistency-pass` mới dọn dấu hiệu "AI slop" ở cấp class và làm lại trang tổng quan admin, khuyến mãi. Các trang khác vẫn còn mẫu bố cục cũ: lưới thẻ "icon + số lớn" (có thẻ tô nền nổi bật), ô icon đóng khung trang trí, vòng tròn mờ phóng to khi rê chuột; ký hiệu tiền lệch nhau ("0 ₫" và "0đ"); số tiền dùng monospace; badge gãy dòng; trạng thái hiện nguyên mã. Spec này đưa các trang còn lại về cùng chuẩn.

## API / Interface
- Mới `src/lib/money.ts`: `formatVnd(value: number | null | undefined): string` → `"25.000đ"` (hậu tố đ, không dấu cách, làm tròn).
- `src/components/ui/StatStrip.tsx`: thêm prop `lightOnly?: boolean` cho `StatStrip` và `StatItem` — bỏ các lớp `dark:` (khu doanh nghiệp chỉ có giao diện sáng; `dark:` của Tailwind theo chế độ tối của máy).
- `messages/{vi,en}.json`: thêm `enums.txStatus.{SUCCESS,FAILED,PENDING}`, `adminRevenue.stripMain/stripFare`, `bizReports.stripLabel/stripLabel2`, `adminFinance.availableLabel/frozenLabel`; `adminRevenue.feeHint` đổi `5.500 ₫` → `5.500đ`.
- `src/lib/walletTransactionStatus.ts`: nhãn `SUCCESS/FAILED/PENDING` qua `trValue('enums.txStatus', …)`.

## Logic
1. **Ký hiệu tiền**: mọi formatter `Intl` kiểu `style: 'currency'` (ví, rút tiền, ví & đối soát, lịch sử đơn, theo dõi đơn, quản lý tài khoản, doanh thu, trợ lý AI) → `formatVnd`.
2. **Thẻ số liệu → `StatStrip`**: doanh thu nền tảng (8 thẻ, 1 thẻ nền xanh) → 2 dải 4 ô; báo cáo doanh nghiệp (6 thẻ) → 2 dải 3 ô `lightOnly`; chi tiết ví tài xế (thẻ số dư có vòng tròn mờ + ô icon) → dải 3 ô: số dư, khả dụng, đang đóng băng.
3. **Bỏ ô icon trang trí**: số liệu góc phải trang duyệt rút và quản lý tài khoản (thành chữ thường); đầu 4 thẻ trang tài khoản doanh nghiệp; trước mỗi dòng danh sách tài xế (ví & đối soát, tài xế & đội xe); dải thông tin tài xế; ô icon màu trong lịch sử giao dịch ví (giữ icon, bỏ nền).
4. **Monospace cho tiền** → `tabular-nums`: ví dụ phí ship (bảng giá doanh nghiệp), cột chênh lệch và ô nhập (bảng giá admin), ô nhập phí theo hạng, số tiền lệnh rút đang chờ.
5. **Trang tài xế**: badge trạng thái tài xế/xe, biển số, nút khoá/mở `whitespace-nowrap`; bảng `min-w-[1080px]`.
6. **Trạng thái thô**: trạng thái tài xế (danh sách và dải thông tin ở ví & đối soát) qua `enums.driverStatus`; trạng thái giao dịch qua `enums.txStatus`.

## Dependencies
Không gọi thêm service. Dùng `StatStrip` (từ `ui-consistency-pass`), `tr/trValue` (từ `i18n-full-coverage`).

## Edge cases
- `formatVnd(null | undefined)` → `"0đ"`; số âm giữ dấu `-` của `Intl`.
- Trạng thái lạ từ backend → hiện nguyên giá trị (`trValue` fallback).
- Ví chưa tải xong → ô số liệu hiện `…`.
- Máy bật chế độ tối: dải số liệu ở khu doanh nghiệp vẫn nền sáng.

## Tests
1. `src/lib/walletTransactionStatus.test.ts`: `SUCCESS` → `'Thành công'`, `PENDING` (rút tiền) → `'Đang xử lý'`, trạng thái lạ `ON_HOLD` → `'ON_HOLD'`.
2. `src/i18n/messages.test.ts` (sẵn có): khoá mới có ở cả `vi` và `en`.
3. Grep: 0 `style: 'currency'` và 0 ` ₫` trong `src/` (trừ test).
4. Playwright desktop: doanh thu, báo cáo, ví & đối soát (có chọn tài xế), duyệt rút, quản lý tài khoản, tài khoản doanh nghiệp, tài xế → không còn thẻ "icon + số lớn", không ô icon trang trí, badge một dòng, tiền dạng `0đ`.
5. `npx tsc --noEmit` sạch, `npx vitest run` pass, `next build` thành công.

## Notes / Constraints
- Không đổi chức năng, dữ liệu hay nội dung chữ (ngoài nhãn mới cho dải số liệu và trạng thái).
- Giữ nguyên: thẻ số dư nền navy ở ví doanh nghiệp (quyết định của `brand-palette`), ô icon ở trạng thái trống, các ô icon nhỏ trong trang điều phối.
