import { createApi, fetchBaseQuery } from '@reduxjs/toolkit/query/react';

// Create our base API slice
export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery: fetchBaseQuery({ 
    baseUrl: process.env.NEXT_PUBLIC_API_URL || '/api',
    prepareHeaders: (headers) => {
      // Ví dụ lấy token từ cookie hoặc local storage nếu cần
      // const token = localStorage.getItem('token');
      // if (token) {
      //   headers.set('authorization', `Bearer ${token}`);
      // }
      return headers;
    },
  }),
  // Các tags dùng cho caching/invalidation
  tagTypes: ['User', 'Dashboard', 'Driver', 'Vehicle', 'VehicleCategory', 'Task', 'VehicleBooking', 'Incident'],
  endpoints: () => ({}),
});
