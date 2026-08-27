import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  async rewrites() {
    const gatewayUrl = process.env.API_GATEWAY_URL || 'http://localhost:8080';

    return [
      // IAM exposes authentication endpoints at /v1/auth/*, while the admin
      // client uses the local /api prefix for same-origin requests.
      {
        source: '/api/v1/auth/:path*',
        destination: `${gatewayUrl}/v1/auth/:path*`,
      },
      {
        source: '/api/:path*',
        destination: `${gatewayUrl}/api/:path*`,
      },
    ]
  },
};

export default nextConfig;
