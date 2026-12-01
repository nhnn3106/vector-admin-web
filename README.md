# Vector Web (Doanh nghiệp + Quản trị)

Giao diện web của **Vector**, nền tảng điều phối vận tải hàng hoá nội thành. Một codebase Next.js phục vụ hai nhóm người dùng:

- **Doanh nghiệp** (`/dashboard`): đặt đơn trên bản đồ, theo dõi xe realtime, ví và nạp tiền, lịch sử đơn, báo cáo, bảng kê, voucher, chat và gọi thoại với tài xế, trợ lý AI.
- **Quản trị viên** (`/admin`): điều phối và gán chuyến, duyệt KYC tài xế, quản lý tài xế, xe, người dùng, sự cố, bảng giá, khuyến mãi, hạng thành viên, rút tiền, báo cáo doanh thu nền tảng.

Ngoài ra có trang công khai `/track/[token]` để người nhận tra cứu đơn không cần đăng nhập.

Đây là một trong ba repo của dự án:

| Repo | Vai trò |
| :--- | :--- |
| [vector-backend](https://github.com/nhnn3106/vector-backend) | Microservice, API Gateway, hạ tầng |
| **vector-admin-web** (repo này) | Web cho doanh nghiệp và quản trị viên |
| [vector-driver-app](https://github.com/nhnn3106/vector-driver-app) | App tài xế (Expo / React Native) |

## Công nghệ

- Next.js 16 (App Router), React 19, TypeScript
- Tailwind CSS 4, Framer Motion, Phosphor / Lucide icons
- Redux Toolkit cho state
- Mapbox GL (`react-map-gl`) cho bản đồ, Socket.IO / STOMP cho dữ liệu realtime
- `next-intl` cho đa ngôn ngữ (tiếng Việt, tiếng Anh, file trong `messages/`)
- Firebase Phone Auth để xác minh số điện thoại khi đăng ký doanh nghiệp
- WebRTC cho gọi thoại với tài xế
- Vitest cho unit test

## Cấu trúc thư mục

```text
src/
  app/
    (auth)/          đăng nhập, đăng ký doanh nghiệp, quên mật khẩu
    dashboard/       trang của doanh nghiệp
    (admin)/admin/   trang của quản trị viên
    track/[token]/   tra cứu đơn công khai
  features/          logic theo tính năng (agent, auth, dispatch)
  components/        component dùng chung
  config/            cấu hình API, đường dẫn realtime
  store/  hooks/  lib/  i18n/  types/
  proxy.ts           chặn route theo vai trò và theo surface
messages/            chuỗi dịch vi / en
scripts/surface.mjs  chạy riêng bản admin hoặc bản doanh nghiệp
specs/               đặc tả các đợt chỉnh giao diện
```

## Chạy local

Yêu cầu: Node.js 22, backend đang chạy với gateway ở `http://localhost:8080` (xem repo vector-backend).

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Mở `http://localhost:3000`. Trình duyệt gọi `/api`, Next.js chuyển tiếp sang `API_GATEWAY_URL`; socket realtime kết nối thẳng tới `NEXT_PUBLIC_API_GATEWAY_URL`.

Biến môi trường chính (`.env`):

| Biến | Ý nghĩa |
| :--- | :--- |
| `API_GATEWAY_URL` | Gateway mà server Next.js chuyển tiếp `/api` tới |
| `NEXT_PUBLIC_API_GATEWAY_URL` | Gateway cho kết nối realtime từ trình duyệt |
| `NEXT_PUBLIC_MAPBOX_TOKEN` | Mapbox public token cho bản đồ |
| `NEXT_PUBLIC_FIREBASE_*` | Cấu hình Firebase Web app để gửi OTP |

### Tách bản admin và bản doanh nghiệp

Có thể chạy riêng từng bản để deploy hai tên miền khác nhau. Biến `VECTOR_WEB_SURFACE` quyết định route nào được mở.

| Lệnh | Bản | Cổng |
| :--- | :--- | :--- |
| `npm run dev:admin` | Quản trị viên | 3000 |
| `npm run dev:business` | Doanh nghiệp | 3001 |

Tương tự có `build:admin`, `build:business`, `start:admin`, `start:business`.

## Lệnh khác

```powershell
npm run build   # build production
npm test        # Vitest
npm run lint    # ESLint
```

## Triển khai

Web deploy trên Vercel từ nhánh `main`. GitHub Actions (`.github/workflows/ci.yml`) chạy test và build khi push hoặc mở pull request vào `main`, `develop`.

## Tài liệu thêm

- [Logistics_Design_System.md](Logistics_Design_System.md): màu, font, quy tắc giao diện
- [docs/auth_api.md](docs/auth_api.md): API xác thực
- `specs/`: đặc tả i18n, bảng màu, bố cục mobile
