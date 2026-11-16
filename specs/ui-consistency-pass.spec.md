# ui-consistency-pass

## Service
vector-admin-web (hai cổng; trọng tâm: trang tổng quan admin, khuyến mãi/voucher, badge trạng thái toàn app)

## Purpose
Sau khi đổi màu theo logo (`brand-palette`), giao diện vẫn chưa đồng bộ: ô số liệu tổng quan theo mẫu "icon trong ô màu + số lớn" và dùng monospace cho đơn vị, chữ 9–10px, tiêu đề/nhãn viết hoa từng chữ hoặc viết cứng chữ hoa, badge và hộp cảnh báo dùng nền nhạt cùng màu chữ, và phần khuyến mãi lệch giữa admin và doanh nghiệp (nhãn trạng thái voucher, ký hiệu tiền, màu chữ giảm giá, cơ chế dịch). Spec này đưa các phần đó về một chuẩn.

## API / Interface
- Component mới `src/components/ui/StatStrip.tsx`:
  - `StatStrip({ label: string; columns?: 3 | 4 | 5; children })` — một khối, các ô chia bằng đường kẻ, `aria-label={label}`.
  - `StatItem({ href?: string; label: string; value: ReactNode; unit?: string; valueTone?: 'neutral'|'warning'|'danger'; notes?: { text: string; tone?: StatTone }[] })` — có `href` thì cả ô là `Link`.
- `src/lib/promotions.ts`: `STATUS_STYLES` đổi sang badge trung tính; `formatVnd()` trả `"25.000đ"` (trước `"25.000₫"`).
- `messages/vi.json`, `messages/en.json`: thêm namespace `vouchers` (title, description, tabs, status, discountUpTo, discountFixed, progress.*…); `src/lib/messages.ts` bỏ các khoá `vouchers.*`, chỉ giữ khoá thông báo backend.
- `src/lib/membership.ts` (`TIER_STYLE.badge`), `src/lib/walletTransactionStatus.ts` (`STATUS_TONE_CLASS`): giá trị class mới, cùng kiểu.

## Logic
1. **Trang tổng quan admin**: 4 thẻ thay bằng `StatStrip` 4 cột (xe tải khả dụng, tổng tải trọng, tài xế sẵn sàng, tai nạn cần xử lý); số dùng font chữ thường + `tabular-nums`; ghi chú chỉ có màu khi cần hành động; mỗi ô link tới trang xử lý. Phần KYC/sự cố: danh sách `divide-y` thay thẻ lồng, bỏ nền kính mờ và viền trái màu; bỏ hiệu ứng nảy lúc vào trang (nội dung hiện ngay khi chưa chạy JS).
2. **Monospace**: số đo và tiền (`kg`, kích thước thùng, cước) đổi `font-mono` → `tabular-nums`; giữ mono cho mã, ID, biển số, số bằng lái.
3. **Cỡ chữ**: `text-[9px]`, `text-[10px]` → `text-[11px]` (tối thiểu cho nhãn/badge); thẻ `<p>` đang `text-[11px]` → `text-xs` (12px, tối thiểu cho chữ đọc liền).
4. **Viết hoa đầu câu**: chữ hiển thị tiếng Việt Viết Hoa Từng Chữ hoặc VIẾT HOA HẾT → viết hoa đầu câu; giữ từ viết tắt (KYC, GPLX, CCCD, IAM, COD, ĐP, GD…), địa danh (Gò Vấp, Thủ Đức…), "MBBank (Ngân Hàng Quân Đội)", tiêu đề văn bản in "BẢNG KÊ ĐỐI SOÁT". Không đổi chuỗi dùng trong so khớp logic (`includes`, `===`, `case`). Bỏ class `uppercase` trên chip/badge/nhãn và chấm "●" trang trí.
5. **Không dùng nền nhạt cùng màu chữ**: badge, hộp cảnh báo, ô icon, nút phụ dùng `bg-white` + `border-slate-200`, màu chỉ ở chữ (bậc 700, ≥ 4.5:1); file có dark mode thêm `dark:bg-slate-900 dark:border-slate-700 dark:text-<màu>-400`. Áp cả cho class trong `.ts`, map giá trị màu, token `primary-blue`, và khối có nền nhạt ở phần tử cha + chữ cùng màu ở phần tử con.
6. **Trạng thái đang chọn** (sidebar doanh nghiệp, hình thức thanh toán ở form đặt đơn): nền đặc `blue-600`/`primary-blue` + chữ trắng. Thẻ voucher đang chọn: nền trắng + `ring-1 ring-primary-blue`.
7. **Khuyến mãi (admin)**: badge trạng thái chương trình trung tính, `whitespace-nowrap`; chữ mức giảm `pink-600` → `blue-700`; nút trang chi tiết: Kích hoạt/Phát ngay nền đặc thương hiệu, Tạm dừng viền trung tính, Kết thúc viền chữ đỏ; ô số liệu trang chi tiết dùng `StatStrip` 5 cột; tiêu đề "Khuyến mãi & voucher"; bảng danh sách `min-w-[1100px]`.
8. **Voucher (doanh nghiệp)**: trang `/dashboard/vouchers` dùng `useTranslations('vouchers')`; nhãn trạng thái thống nhất với admin: Chưa dùng / Đã dùng / Hết hạn / Đã thu hồi / Đã thay thế; khung chương trình đang diễn ra nền trắng, rãnh tiến độ xám.
9. **Ký hiệu tiền** trong mọi màn khuyến mãi/voucher: hậu tố `đ` không dấu cách (`25.000đ`), theo cách ghi phổ biến nhất trong app.

## Dependencies
Không gọi thêm service nào. Dùng `next-intl` (từ `admin-web-i18n`), token màu (từ `brand-palette`), `next/link`.

## Edge cases
- Tô nền cả dòng trong bảng (bảng giá, bảng kê) giữ nguyên: đánh dấu dòng, chữ trung tính.
- Chấm đánh dấu điểm lấy/giao (`dotBgClass`) và viền màu của thẻ chuyến hàng đang chọn ở dispatch giữ nguyên.
- Chương trình không giới hạn suất/ngân sách: `StatItem` hiển thị số + đơn vị "voucher, không giới hạn" / "không giới hạn", không vỡ dòng trên mobile.
- Trạng thái voucher lạ từ backend: hiển thị nguyên giá trị.
- Trang ví, đối soát, rút tiền, lịch sử, theo dõi đơn dùng `Intl` style currency (`0 ₫`) — ngoài phạm vi, ghi nhận để làm sau.

## Tests
1. `src/lib/promotions.test.ts`: `discountSummary` trả `'Giảm 20%, tối đa 30.000đ'`, `'Giảm 25.000đ'`, `'20% / 30% / 50% cước trung bình, tối đa 50.000đ'`.
2. `src/i18n/messages.test.ts` (sẵn có): namespace `vouchers` có đủ khoá ở cả `vi` và `en`, cùng biến `{rate}`, `{amount}`, `{count}`…
3. Script quét: 0 chuỗi class có nền nhạt họ X + chữ họ X; 0 class `uppercase`; 0 `text-[9px]`/`text-[10px]`.
4. Playwright: `/admin` dải số liệu 4 ô; `/admin/promotions`, chi tiết chương trình, form tạo; `/dashboard/vouchers` (vi + en, có voucher thử trên DB local); ô chọn voucher ở form đặt đơn; 21 trang mobile 390px không tràn.
5. `npx tsc --noEmit` sạch, `npx vitest run` pass, `next build` thành công.

## Notes / Constraints
- Đổi chữ hiển thị trực tiếp trong trang, chưa chuyển các trang nghiệp vụ sang i18n (trừ trang voucher).
- Dữ liệu thử dùng khi kiểm tra (2 chương trình, 2 voucher cho business01) đã xoá khỏi DB local sau khi kiểm.
