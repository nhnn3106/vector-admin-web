import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  turbopack: {
    root: process.cwd(),
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/auth/:path*',
        destination: `${process.env.IAM_SERVICE_URL || 'http://localhost:8081'}/api/v1/auth/:path*`,
      },
      {
        source: '/api/v1/admin/kyc/:path*',
        destination: `${process.env.IAM_SERVICE_URL || 'http://localhost:8081'}/api/v1/admin/kyc/:path*`,
      },
      {
        source: '/api/v1/upload/:path*',
        destination: `${process.env.STORAGE_SERVICE_URL || 'http://localhost:8088'}/v1/upload/:path*`,
      },
      {
        source: '/api/v1/orders/:path*',
        destination: `${process.env.ORDER_SERVICE_URL || 'http://localhost:8083'}/api/v1/orders/:path*`,
      },
      {
        source: '/api/:path*',
        destination: `${process.env.FLEET_SERVICE_URL || 'http://localhost:8082'}/api/:path*`,
      },
    ]
  },
};

export default nextConfig;
