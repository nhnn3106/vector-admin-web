/**
 * `fetch` có kèm token cho các lời gọi không đi qua RTK Query.
 *
 * Từ khi fleet, order, payment và storage bật xác thực, mọi lời gọi thiếu
 * `Authorization` đều nhận 401. RTK Query đã tự gắn token trong `baseApi`;
 * helper này dành cho phần còn lại vẫn dùng `fetch` trực tiếp.
 */
export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
  const headers = new Headers(init.headers);
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}
