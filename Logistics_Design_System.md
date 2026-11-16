# HỆ SINH THÁI GIAO VẬN - ĐẶC TẢ GIAO DIỆN & BẢNG MÀU

Tài liệu này tổng hợp các đề xuất về thiết kế Dashboard, Kiến trúc Dữ liệu Mobile, và Hệ thống Bảng màu cho dự án phần mềm giao vận (Logistics).

## 1. Hệ Thống Bảng Màu (Color Palette)

Dựa trên logo và yêu cầu thiết kế giao diện hiện đại, sạch sẽ, dưới đây là bảng màu chi tiết:

### 1.1. Màu Thương Hiệu (Brand Colors)
Lấy mẫu trực tiếp từ logo (11/2026): dải chuyển từ xanh dương `#116DBE` (hue 252) qua xanh trời `#33BEF2`, xanh ngọc `#83F6FA` tới xanh lá mạ `#A8F48E` (hue 138). Bản trước ghi `#0056D2` / `#00D26A` nhưng hai màu đó lệch tông logo (hue 260, ngả tím) nên đã thay.

Token nằm ở `src/app/globals.css`: thang `blue-*` và `green-*` của Tailwind bị ghi đè bằng dải OKLCH theo hue của logo, `emerald-*` và `indigo-*` trỏ về hai thang đó. Dùng class Tailwind như bình thường (`bg-blue-600`, `text-emerald-700`), không viết mã hex.

| Vai trò | Token | Mã HEX | Tương phản | Ứng dụng thực tế |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Blue** | `blue-600` / `primary-blue` | `#0072BE` | chữ trắng 5.1:1 | Nút bấm chính, mục menu đang chọn, link. Hover: `blue-700` `#065DA0`. |
| **Brand Navy** | `blue-900` / `brand-navy` | `#14365D` | chữ trắng 12.2:1 | Header của panel điều hướng (đặt đơn, điều phối, theo dõi đơn, cuộc gọi). |
| **Success Green** | `green-700` (`emerald-700`) | `#1B7943` | trên trắng 5.4:1 | Chữ trạng thái "Giao thành công", "Sẵn sàng". Nền nhạt: `green-50`. |
| **Brand Lime** | `brand-lime` | `#AFF586` | trên navy 9.5:1 | Điểm nhấn nhỏ trên nền navy. Không làm nền cho chữ trên trắng. |

**Quy tắc dùng màu (giao diện vận hành):** màu thương hiệu chỉ đánh dấu hành động chính, mục đang chọn và trạng thái. Không gradient xanh → tím, không bóng phát sáng màu (glow), không emoji thay icon, không nhãn CHỮ HOA giãn chữ trên bảng và thẻ.

### 1.2. Màu Nền & Giao Diện (Background & Surfaces)
Màu trung tính giúp làm nổi bật màu thương hiệu mà không gây chói mắt.

| Vai trò | Tên màu | Mã HEX | Mã RGB | Ứng dụng thực tế |
| :--- | :--- | :--- | :--- | :--- |
| **Main Background**| Trắng Thuần | `#FFFFFF` | `rgb(255, 255, 255)` | Nền trang chính, Card hiển thị đơn hàng, bảng biểu. |
| **Surface/Paper** | Xám Nhạt | `#F4F7FA` | `rgb(244, 247, 250)` | Nền Sidebar, khu vực Dashboard bao quanh các Card. |
| **Border/Divider** | Xám Đường Viền | `#E2E8F0` | `rgb(226, 232, 240)` | Đường kẻ phân cách (DataGrid), viền Input Form. |

### 1.3. Màu Văn Bản (Typography)
Không dùng đen tuyền để tránh tương phản quá gắt, sử dụng các dải màu xanh đen (Slate).

| Vai trò | Tên màu | Mã HEX | Mã RGB | Ứng dụng thực tế |
| :--- | :--- | :--- | :--- | :--- |
| **Heading Text** | Xanh Đen Tối | `#0F172A` | `rgb(15, 23, 42)` | Các thẻ H1, H2, H3 (Tên Dashboard, số liệu lớn). |
| **Body Text** | Xám Thép | `#475569` | `rgb(71, 85, 105)` | Chữ nội dung, mô tả phụ, dữ liệu trong bảng. |
| **Muted Text** | Xám Mờ | `#94A3B8` | `rgb(148, 163, 184)` | Placeholder, chú thích phụ. |

---

## 2. Dashboard Các Phân Hệ

### 2.1. Super Admin Dashboard (Quản trị tổng thể)
*   **Chỉ số kinh doanh:** Tổng doanh thu, Tổng tiền thu hộ (COD), Người dùng mới.
*   **Chỉ số vận hành:** Tỷ lệ giao thành công/thất bại, Tỷ lệ đúng hạn (SLA).
*   **Sức khỏe hệ thống:** Số lượng kết nối WebSocket, Tỷ lệ lỗi API, Tải server.

### 2.2. Dispatcher Dashboard (Điều hành thời gian thực)
*   **Bản đồ trực quan (Live Map):** Hiển thị vị trí xe theo thời gian thực (WebSocket).
*   **Chỉ số nóng:** Đơn chưa điều phối, Trạng thái tài xế, Chuyến xe nguy cơ trễ SLA.
*   **Khu vực cảnh báo:** Sự cố tai nạn, hỏng xe, ngoại lệ khi giao hàng.

### 2.3. Business Portal (Khách hàng B2B)
*   **Tổng quan luồng đơn:** Số đơn Mới / Đang lấy / Đang giao / Thành công / Hoàn trả.
*   **Chỉ số tài chính:** Phí vận chuyển, Tổng COD chờ đối soát.
*   **Giao diện lõi:** Bảng dữ liệu Grid (phân trang, filter), Import Excel (kéo thả, validate), Map tracking nhỏ cho từng đơn.

---

## 3. Kiến Trúc Dữ Liệu Mobile (Driver App)
Nên ưu tiên phát triển theo combo kiến trúc sau để đảm bảo hoạt động trơn tru cả khi Offline:
*   **Server State:** TanStack Query (React Query)
*   **Client State:** Zustand
*   **Storage / Offline:** `react-native-mmkv` + `WatermelonDB` (Hoặc OP-SQLite)
*   **Lộ trình khuyên dùng:** API/Backend Core -> Web Admin -> Driver App -> Business Portal.
