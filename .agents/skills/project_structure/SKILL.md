---
name: "Configure Project Structure"
description: "Sắp xếp, tổ chức và duy trì cấu trúc thư mục chuẩn cho dự án Next.js Vector Admin Web"
---

# Hướng dẫn cấu trúc dự án Next.js (Vector Admin Web)

Skill này sẽ được sử dụng để tự động hóa hoặc hướng dẫn việc tạo mới các file, component và các module trong dự án để đảm bảo một kiến trúc đồng nhất.

## 1. Cấu trúc thư mục tiêu chuẩn
- `src/app/`: Chứa các routes, pages, layouts (App Router của Next.js). Mỗi route là một thư mục riêng biệt.
- `src/components/`: Chứa các UI Components dùng chung (Button, Card, Modal,...).
  - `src/components/ui/`: Các component độc lập, stateless (nhỏ, dùng lại nhiều).
  - `src/components/layout/`: Các component liên quan đến dàn trang (Sidebar, Header, Footer).
- `src/features/`: Chứa các module phân theo chức năng (Feature-based). Mỗi feature có thể chứa các thư mục con như `api`, `components`, `types`, `hooks` riêng của chức năng đó.
- `src/hooks/`: Chứa các custom hooks React dùng chung toàn dự án (ví dụ: `useAuth.ts`, `useFetch.ts`, `useAppDispatch.ts`, `useAppSelector.ts`).
- `src/store/`: Chứa cấu hình Redux Toolkit (Store, Slices, Selectors, Provider). Redux Toolkit là giải pháp quản lý state mặc định của dự án.
- `src/config/`: Chứa các file cấu hình của dự án (ví dụ: cấu hình API, biến môi trường, constants).
- `src/lib/`: Chứa các utilities, helper functions và các thư viện third-party đã được cấu hình (như axios instance).
- `src/services/`: Chứa logic giao tiếp với API backend (các file `.ts` chứa hàm fetch API tương ứng theo domain).
- `src/types/`: Chứa định nghĩa các Type, Interface của TypeScript được dùng lại ở nhiều nơi.
- `src/styles/`: (Tùy chọn) Nếu có thêm CSS modules chung hoặc base styles bổ sung.

*Lưu ý về biến môi trường (Environment Variables):*
- File `.env` chứa các biến môi trường thật (phải luôn được ignore trong `.gitignore`).
- File `.env.example` chứa danh sách các key biến môi trường mẫu (để commit lên source control).

## 2. Quy tắc đặt tên (Naming Conventions)
- **Thư mục route (trong `src/app`)**: Chữ thường, phân cách bởi dấu gạch ngang (kebab-case), ví dụ: `user-profile`.
- **Thư mục Component**: Viết hoa chữ cái đầu (PascalCase), ví dụ: `src/components/ui/Button/`.
- **Tên file Component**: Viết hoa chữ cái đầu (PascalCase), ví dụ: `Button.tsx`.
- **Tên file Hook**: Bắt đầu bằng `use`, camelCase, ví dụ: `useUser.ts`.
- **Tên file Logic/Utils**: camelCase, ví dụ: `formatDate.ts`.
- **CSS Modules/Style**: Hiện tại dự án ưu tiên dùng **Tailwind CSS** thông qua utility classes. Chỉ dùng CSS Modules hoặc Vanilla CSS trong các trường hợp thật sự đặc biệt cần thiết.

## 3. Quy trình tạo mới một Component/Tính năng
Mỗi khi Agent được yêu cầu tạo tính năng mới:
1. Đánh giá tính năng thuộc về page cụ thể hay component dùng chung.
2. Nếu là Component dùng chung: Tạo trong `src/components/...` với 1 file `.tsx`.
3. Nếu là Page/Route: Tạo thư mục mới trong `src/app/` và file `page.tsx` bên trong.
4. Cập nhật Export: Sử dụng cơ chế barrel export (`index.ts`) nếu cần gộp nhóm các component.

## 4. Ràng buộc về công nghệ
- Sử dụng **TypeScript** (`.ts`, `.tsx`) cho mọi file logic và giao diện.
- Sử dụng **Tailwind CSS** làm framework CSS chính. Khuyến khích dùng Tailwind utility classes. Hạn chế sử dụng Vanilla CSS truyền thống.
- Tránh tạo các thư mục ngoài thư mục `src` nếu không phải là file cấu hình (như `.env`, `next.config.js`).
