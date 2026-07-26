---
name: "Logistics Design System"
description: "Cấu hình bảng màu và quy chuẩn UI/UX cho hệ sinh thái giao vận (Logistics) của dự án Vector Admin"
---

# Logistics Design System & Styling Rules

Skill này quản lý hệ thống bảng màu (Color Palette), quy chuẩn giao diện và kiến trúc dữ liệu áp dụng riêng cho lĩnh vực Giao vận (Logistics) của dự án. 
**QUAN TRỌNG:** Phải luôn kết hợp skill này với `design-taste-frontend-v1` để đảm bảo giao diện luôn đạt chuẩn Premium, hiện đại, không bị "AI Slop".

## 1. Hệ Thống Bảng Màu (Color Palette)

Toàn bộ dự án phải tuân thủ nghiêm ngặt bảng màu sau đây. Các biến này đã được khai báo trong `globals.css` và `tailwind.config.ts`. Không tự ý sáng tạo mã màu mới ngoài danh sách này.

### 1.1. Màu Thương Hiệu (Brand Colors)
- **Primary Blue (Xanh Tốc Độ):** `#0056D2`
  - Dùng cho: Nút bấm chính (CTA), Header, Tiêu đề lớn, Link nội dung.
- **Primary Green (Xanh Năng Động):** `#00D26A`
  - Dùng cho: Trạng thái "Giao thành công", Icon, Badge.

### 1.2. Màu Nền & Giao Diện (Background & Surfaces)
- **Main Background (Trắng Thuần):** `#FFFFFF`
  - Dùng cho: Nền trang chính, Card hiển thị đơn hàng, bảng biểu.
- **Surface/Paper (Xám Nhạt):** `#F4F7FA`
  - Dùng cho: Nền Sidebar, khu vực Dashboard bao quanh các Card.
- **Border/Divider (Xám Đường Viền):** `#E2E8F0`
  - Dùng cho: Đường kẻ phân cách, viền Input Form.

### 1.3. Màu Văn Bản (Typography)
- **Heading Text (Xanh Đen Tối):** `#0F172A`
  - Dùng cho: Thẻ H1, H2, H3 (Tên Dashboard, số liệu lớn).
- **Body Text (Xám Thép):** `#475569`
  - Dùng cho: Chữ nội dung, mô tả phụ, dữ liệu trong bảng.
- **Muted Text (Xám Mờ):** `#94A3B8`
  - Dùng cho: Placeholder, chú thích phụ.

## 2. Giao Diện "Taste" Cao Cấp (Premium UI)
Để tránh hiện tượng "AI Slop" (Giao diện cứng nhắc, nhàm chán kiểu Bootstrap mặc định):
1. **Glassmorphism & Shadows:** Tận dụng tối đa Shadow mềm (`shadow-md`, `shadow-lg`) và hiệu ứng nền mờ mờ cho các hộp thoại nổi (Modals, Dropdowns).
2. **Spacing & Breathing Room:** Sử dụng Padding rộng rãi (`p-6`, `p-8`) cho các Card, không nhồi nhét quá nhiều dữ liệu vào một không gian hẹp.
3. **Micro-Interactions:** Các nút bấm (`Button`), Input fields phải có hiệu ứng `hover`, `focus-within`, `transition-all duration-200` nhẹ nhàng, tinh tế.
4. **Border Radius:** Ưu tiên bo góc mềm mại (`rounded-xl`, `rounded-2xl` cho khối lớn, `rounded-lg` cho khối nhỏ).

## 3. Kiến Trúc Phân Hệ Dashboard
Khi xây dựng giao diện, hãy phân tách rõ rệt theo 3 phân hệ chính:
- **Super Admin Dashboard:** Nhấn mạnh các chỉ số kinh doanh, vận hành (Doanh thu, COD, SLA).
- **Dispatcher Dashboard:** Tập trung vào bản đồ trực quan (Live Map), xử lý dữ liệu realtime (WebSocket).
- **Business Portal (B2B):** Thiết kế dạng lưới dữ liệu (DataGrid) phức tạp, hỗ trợ Import Excel, quản lý luồng đơn.
