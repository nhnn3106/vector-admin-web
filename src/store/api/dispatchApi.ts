import { parseRejectionWarnings } from '@/lib/rejectionWarning';
import type { RejectionWarning } from '@/types/rejectionWarning';
import { baseApi } from './baseApi';
import {
  Manifest,
  ManifestEta,
  ManifestSummary,
  AutoDispatchPlanRequest,
  AutoDispatchPlanResponse,
  ManualAssignRequest,
  ManualAssignResponse,
  AwaitingHandoff,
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

    getManifestEtas: builder.query<ManifestEta, string>({
      query: (id) => `/v1/manifests/${encodeURIComponent(id)}/etas`,
      transformResponse: (response: { success?: boolean; data?: ManifestEta } | ManifestEta) => {
        if ('data' in response && response.data) return response.data;
        return response as ManifestEta;
      },
      providesTags: (result, error, id) => [{ type: 'Manifest', id }],
    }),

    getManifestSummariesByOrder: builder.query<
      ManifestSummary[],
      { orderId: string; shipmentUnitIds?: string[] }
    >({
      query: ({ orderId, shipmentUnitIds = [] }) => {
        const query = new URLSearchParams();
        if (shipmentUnitIds.length > 0) {
          query.set('shipmentUnitIds', shipmentUnitIds.join(','));
        }
        const suffix = query.size > 0 ? `?${query.toString()}` : '';
        return `/v1/manifests/by-order/${encodeURIComponent(orderId)}${suffix}`;
      },
      transformResponse: (response: { success?: boolean; data?: ManifestSummary[] } | ManifestSummary[]) => {
        if (Array.isArray(response)) return response;
        return response.data || [];
      },
      providesTags: (result) =>
        result
          ? result.map(({ id }) => ({ type: 'Manifest' as const, id }))
          : [],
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

    manualAssignOrder: builder.mutation<ManualAssignResponse, ManualAssignRequest>({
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

    getAwaitingHandoffs: builder.query<AwaitingHandoff[], void>({
      query: () => '/v1/dispatch/handoffs/awaiting',
      transformResponse: (response: { success?: boolean; data?: AwaitingHandoff[] } | AwaitingHandoff[]) => {
        if (Array.isArray(response)) return response;
        return response.data || [];
      },
      providesTags: [{ type: 'Dispatch', id: 'AWAITING_HANDOFF' }],
    }),

    // Polling only: no socket event exists for warnings. Malformed data throws so the
    // panel keeps the previous result and labels it as possibly outdated.
    getRejectionWarnings: builder.query<RejectionWarning[], { limit?: number; parentOrderId?: string } | void>({
      query: (args) => ({
        url: '/v1/dispatch/rejection-warnings',
        params: { limit: args?.limit ?? 20, ...(args?.parentOrderId ? { parentOrderId: args.parentOrderId } : {}) },
        timeout: 5000,
      }),
      transformResponse: (response: unknown) => parseRejectionWarnings(response),
    }),

    setHandoffLocation: builder.mutation<{ success: boolean }, { orderId: string; lat: number; lng: number }>({
      query: ({ orderId, lat, lng }) => ({
        url: `/v1/dispatch/orders/${encodeURIComponent(orderId)}/handoff-location`,
        method: 'POST',
        body: { lat, lng },
      }),
      invalidatesTags: [
        { type: 'Dispatch', id: 'AWAITING_HANDOFF' },
        { type: 'Manifest', id: 'LIST' },
        { type: 'Order', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetManifestsQuery,
  useGetManifestByIdQuery,
  useGetManifestEtasQuery,
  useGetManifestSummariesByOrderQuery,
  useTriggerAutoDispatchMutation,
  useManualAssignOrderMutation,
  useGetAwaitingHandoffsQuery,
  useGetRejectionWarningsQuery,
  useSetHandoffLocationMutation,
} = dispatchApi;
