# HỆ SINH THÁI GIAO VẬN - ĐẶC TẢ GIAO DIỆN & BẢNG MÀU

Tài liệu này tổng hợp các đề xuất về thiết kế Dashboard, Kiến trúc Dữ liệu Mobile, và Hệ thống Bảng màu cho dự án phần mềm giao vận (Logistics).

## 1. Hệ Thống Bảng Màu (Color Palette)

Dựa trên logo và yêu cầu thiết kế giao diện hiện đại, sạch sẽ, dưới đây là bảng màu chi tiết:

### 1.1. Màu Thương Hiệu (Brand Colors)
Được trích xuất từ logo, dùng để tạo độ nhận diện thương hiệu.

| Vai trò | Tên màu | Mã HEX | Mã RGB | Ứng dụng thực tế |
| :--- | :--- | :--- | :--- | :--- |
| **Primary Blue** | Xanh Tốc Độ | `#0056D2` | `rgb(0, 86, 210)` | Nút bấm chính (CTA), Header, Tiêu đề lớn, Link nội dung. |
| **Primary Green** | Xanh Năng Động | `#00D26A` | `rgb(0, 210, 106)` | Điểm nhấn logo, Trạng thái "Giao thành công", Icon, Badge. |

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
