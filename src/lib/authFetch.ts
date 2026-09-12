/**
 * `fetch` có kèm token cho các lời gọi không đi qua RTK Query.
 *
 * Từ khi fleet, order, payment và storage bật xác thực, mọi lời gọi thiếu
 * `Authorization` đều nhận 401. RTK Query đã tự gắn token trong `baseApi`;
 * helper này dành cho phần còn lại vẫn dùng `fetch` trực tiếp.
 */
type TokenResponse = {
  accessToken: string;
  refreshToken?: string;
  refreshTokenExpiresAt?: number;
  roleSelected?: boolean;
};

let refreshPromise: Promise<string | null> | null = null;

const clearStoredCredentials = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  localStorage.removeItem('refreshTokenExpiresAt');
  localStorage.removeItem('isRoleSelected');
};

const refreshAccessToken = async (): Promise<string | null> => {
  const refreshToken = localStorage.getItem('refreshToken');
  if (!refreshToken) {
    clearStoredCredentials();
    return null;
  }

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken }),
        });
        const payload = await response.json().catch(() => null);
        const tokens = payload?.data as TokenResponse | undefined;

        if (!response.ok || !tokens?.accessToken) {
          clearStoredCredentials();
          // Xem giải thích tương ứng trong baseApi.ts: refresh 401 ở đây có
          // thể là phiên bị thu hồi do đăng nhập ở thiết bị khác.
          if (typeof window !== 'undefined') {
            sessionStorage.setItem('authNotice', 'session-revoked');
            window.location.href = '/login';
          }
          return null;
        }

        localStorage.setItem('accessToken', tokens.accessToken);
        if (tokens.refreshToken) {
          localStorage.setItem('refreshToken', tokens.refreshToken);
        } else {
          localStorage.removeItem('refreshToken');
        }
        if (typeof tokens.refreshTokenExpiresAt === 'number') {
          localStorage.setItem('refreshTokenExpiresAt', tokens.refreshTokenExpiresAt.toString());
        }
        if (typeof tokens.roleSelected === 'boolean') {
          localStorage.setItem('isRoleSelected', tokens.roleSelected.toString());
        }

        return tokens.accessToken;
      } catch {
        clearStoredCredentials();
        return null;
      }
    })().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
};

const fetchWithToken = (input: string, init: RequestInit, token: string | null) => {
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
};

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const response = await fetchWithToken(input, init, token);

  if (response.status !== 401 || !token || typeof window === 'undefined') {
    return response;
  }

  const refreshedToken = await refreshAccessToken();
  if (!refreshedToken) {
    return response;
  }

  return fetchWithToken(input, init, refreshedToken);
}
