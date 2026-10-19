const trimTrailingSlash = (url: string) => url.replace(/\/$/, '');

export const API_CONFIG = {
  apiBaseUrl: process.env.NEXT_PUBLIC_API_BASE_URL || '/api',
  gatewayUrl: trimTrailingSlash(
    process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_AGENT_E2E_REALM === 'agent-e2e'
      ? 'http://localhost:18080'
      : process.env.NEXT_PUBLIC_API_GATEWAY_URL || 'http://localhost:8080',
  ),
  locationSocketPath: '/location/socket.io',
  dispatchSocketPath: '/dispatch/socket.io',
  orderSocketPath: '/ws/orders',
  notificationSocketPath: '/notification/socket.io',
  // chat-service tự mount socket.io ở /chat-socket.io, gateway chuyển nguyên path.
  chatSocketPath: '/chat-socket.io',
} as const;
