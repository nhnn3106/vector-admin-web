---
name: "Tech Conventions"
description: "Các quy ước về công nghệ, kiến trúc, và code conventions cho dự án Vector Admin Web"
---

# Tech Conventions & Best Practices

Skill này quy định các chuẩn mực về mặt công nghệ, cách viết code và các thư viện được sử dụng trong dự án **Vector Admin Web** để đảm bảo tính đồng nhất.

## 1. Stack công nghệ chính
- **Framework**: Next.js (Sử dụng App Router `src/app`).
- **Ngôn ngữ**: TypeScript (`.ts`, `.tsx`). Luôn sử dụng TypeScript thay vì JavaScript. Hạn chế tối đa dùng `any`. Định nghĩa Interface/Type rõ ràng.
- **State Management & Data Fetching**: Redux Toolkit, React-Redux & RTK Query. 
  - (Custom hooks `useAppDispatch`, `useAppSelector` nằm trong `src/store/hooks.ts`).
  - Sử dụng **RTK Query** làm phương pháp mặc định để gọi API và quản lý server state.
- **Styling**: Tailwind CSS. Sử dụng Tailwind utility classes. Cấu hình theme color palette trong `tailwind.config.ts`. Có thể kết hợp CSS Variables trong `globals.css` nếu cần thiết cho theaming động.

## 2. Quy chuẩn viết Code (Code Conventions)
- **Component**: Sử dụng Functional Components (Arrow Functions).
- **Hooks**: Tuân thủ luật của React Hooks (không gọi hook trong vòng lặp, điều kiện).
- **Import/Export**: 
  - Khuyến khích sử dụng alias `@/` thay vì đường dẫn tương đối dài (vd: `@/components/ui/Button`).
  - Ưu tiên Named Exports hơn Default Exports (Ngoại trừ các file Page/Layout mặc định của Next.js yêu cầu Default Export).
- **Xử lý Bất đồng bộ (Async/Await)**:
  - Luôn sử dụng `async/await` thay cho `.then().catch()`.
  - Bọc các call API bằng khối `try...catch`.
- **Naming**:
  - Components, Interfaces, Types: `PascalCase`.
  - Biến, Functions, Hooks: `camelCase`.
  - Hằng số (Constants), Biến môi trường: `UPPER_SNAKE_CASE`.

## 3. Quy chuẩn giao diện (UI/UX)
- Giao diện phải đi theo hướng hiện đại, cao cấp (Premium UI Design).
- Áp dụng các kỹ thuật như Glassmorphism (làm mờ phông nền), Gradients, và bóng đổ tinh tế.
- Hỗ trợ cả hai chế độ **Light Mode** và **Dark Mode** qua bộ biến số trong CSS `:root` và `@media (prefers-color-scheme: dark)`.

## 4. Xử lý API & Dữ liệu
- BẮT BUỘC sử dụng **RTK Query** (`createApi`) cho tất cả các tác vụ fetch data từ server (GET, POST, PUT, DELETE).
- Định nghĩa các file api slice trong `src/store/api/` hoặc `src/services/`.
- Hạn chế sử dụng `createAsyncThunk` trừ khi có logic cực kỳ phức tạp không phù hợp với RTK Query.
- Tận dụng cơ chế tự động tạo hook của RTK Query (ví dụ: `useGetUsersQuery`, `useUpdateUserMutation`).
