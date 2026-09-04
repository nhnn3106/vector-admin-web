import { baseApi } from './baseApi';
import {
  Manifest,
  AutoDispatchPlanRequest,
  AutoDispatchPlanResponse,
  ManualAssignRequest,
} from '@/types/dispatch';

export const dispatchApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getManifests: builder.query<Manifest[], void>({
      query: () => '/v1/manifests',
      transformResponse: (response: { success?: boolean; data?: Manifest[]; count?: number } | Manifest[]) => {
        if (Array.isArray(response)) return response;
        return response.data || [];
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'Manifest' as const, id })),
              { type: 'Manifest', id: 'LIST' },
            ]
          : [{ type: 'Manifest', id: 'LIST' }],
    }),

    getManifestById: builder.query<Manifest, string>({
      query: (id) => `/v1/manifests/${id}`,
      transformResponse: (response: { success?: boolean; data?: Manifest } | Manifest) => {
        if ('data' in response && response.data) return response.data;
        return response as Manifest;
      },
      providesTags: (result, error, id) => [{ type: 'Manifest', id }],
    }),

    triggerAutoDispatch: builder.mutation<AutoDispatchPlanResponse, AutoDispatchPlanRequest>({
      query: (body) => ({
        url: '/v1/dispatch/auto-plan',
        method: 'POST',
        body,
      }),
      invalidatesTags: [
        { type: 'Manifest', id: 'LIST' },
        { type: 'Order', id: 'LIST' },
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
        { type: 'Task', id: 'LIST' },
      ],
    }),

    manualAssignOrder: builder.mutation<{ success: boolean; data: Manifest }, ManualAssignRequest>({
      query: (body) => ({
        url: '/v1/dispatch/manual-assign',
        method: 'POST',
        body,
      }),
      invalidatesTags: [
        { type: 'Manifest', id: 'LIST' },
        { type: 'Order', id: 'LIST' },
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
        { type: 'Task', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetManifestsQuery,
  useGetManifestByIdQuery,
  useTriggerAutoDispatchMutation,
  useManualAssignOrderMutation,
} = dispatchApi;
