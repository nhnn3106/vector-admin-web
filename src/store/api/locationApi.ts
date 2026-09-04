import { baseApi } from './baseApi';
import { DriverLocation } from '@/types/location';

export const locationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // Snapshot vị trí hiện tại của nhiều tài xế cùng lúc — dùng để nạp ban đầu
    // cho bản đồ (vd toàn bộ tài xế của các xe đang ACTIVE), cập nhật tiếp theo
    // qua socket location-service.
    getDriversCurrentLocations: builder.query<DriverLocation[], { driverIds: string[] }>({
      query: ({ driverIds }) => `\/v1/locations/drivers?ids=${driverIds.join(',')}`,
      transformResponse: (response: { success: boolean; data: DriverLocation[] }) => response.data,
    }),
  }),
});

export const { useGetDriversCurrentLocationsQuery } = locationApi;
