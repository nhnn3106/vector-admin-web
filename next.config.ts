import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

// i18n không routing: ngôn ngữ lấy từ cookie trong src/i18n/request.ts.
const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Tách thư mục build để chạy admin + business song song trên một máy. Trên Vercel mỗi
  // project build riêng và Vercel chỉ đọc .next, nên giữ mặc định.
  distDir: process.env.VECTOR_WEB_SURFACE && !process.env.VERCEL
    ? `.next-${process.env.VECTOR_WEB_SURFACE}`
    : '.next',
  // AuthGuard cần biết đang chạy cổng nào để không đẩy người dùng sang khu vực mà
  // proxy.ts của cổng này lại đẩy ngược về (vòng lặp /admin ⇄ /dashboard).
  env: {
    NEXT_PUBLIC_VECTOR_WEB_SURFACE: process.env.VECTOR_WEB_SURFACE ?? '',
  },
  turbopack: {
    root: process.cwd(),
  },
  // Chỉ áp dụng khi dev: cho phép mở dev server qua tunnel ngrok (Firebase Phone Auth
  // không gửi SMS tới số thật khi chạy trên localhost).
  allowedDevOrigins: ['*.ngrok-free.dev'],
  experimental: {
    // Proxy rewrite mặc định cắt sau 30s; trợ lý AI soạn đơn từ file (tìm toạ
    // độ + báo giá tới 200 đơn) có thể lâu hơn thế.
    proxyTimeout: 120_000,
  },
  async rewrites() {
    // Explicit local test realm. Production and default development routing stay unchanged.
    const isolatedAgentE2E = process.env.NODE_ENV === 'development' &&
      process.env.AGENT_E2E_GATEWAY_URL === 'http://127.0.0.1:18080';
    const gatewayUrl = isolatedAgentE2E
      ? 'http://127.0.0.1:18080'
      : process.env.API_GATEWAY_URL || 'http://localhost:8080';

    return [
      // IAM exposes authentication endpoints at /v1/auth/*, while the admin
      // client uses the local /api prefix for same-origin requests.
      {
        source: '/api/v1/auth/:path*',
        destination: `${gatewayUrl}/v1/auth/:path*`,
      },
      // Ví và thanh toán đi chung đường với mọi thứ còn lại: gateway đã định
      // tuyến /api/v1/wallets và /api/v1/payments sang payment-service. Trỏ
      // thẳng cổng 8084 ở đây là chừa lại một đường vòng qua mặt gateway, và
      // sẽ chết ngay khi ánh xạ cổng nội bộ bị đóng.
      {
        source: '/api/:path*',
        destination: `${gatewayUrl}/api/:path*`,
      },
    ]
  },
};

export default withNextIntl(nextConfig);
