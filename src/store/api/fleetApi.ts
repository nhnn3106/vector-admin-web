import { baseApi } from './baseApi';
import {
  VehicleCategory,
  VehicleCategoryCreateRequest,
  VehicleCategoryUpdateRequest,
  VehicleType,
  VehicleStatus,
  Driver,
  DriverCreateRequest,
  DriverUpdateRequest,
  DriverStatus,
  Vehicle,
  VehicleCreateRequest,
  VehicleUpdateRequest,
  Task,
  TaskCreateRequest,
  TaskUpdateRequest,
  TaskStatus,
  TaskType,
  VehicleBooking,
  VehicleBookingCreateRequest,
  VehicleBookingUpdateRequest,
  VehicleBookingStatus,
  Incident,
  IncidentCreateRequest,
  IncidentUpdateDetailsRequest,
  IncidentStatus,
  IncidentType,
  IncidentSeverity,
} from '@/types/fleet';

export const fleetApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // =========================================================
    // Vehicle Categories
    // =========================================================
    getVehicleCategories: builder.query<VehicleCategory[], { vehicleType?: VehicleType } | void>({
      query: (params) => {
        if (params?.vehicleType) {
          return `/api/v1/vehicle-categories?vehicleType=${params.vehicleType}`;
        }
        return '/api/v1/vehicle-categories';
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'VehicleCategory' as const, id })),
              { type: 'VehicleCategory', id: 'LIST' },
            ]
          : [{ type: 'VehicleCategory', id: 'LIST' }],
    }),
    getVehicleCategoryById: builder.query<VehicleCategory, string>({
      query: (id) => `/api/v1/vehicle-categories/${id}`,
      providesTags: (result, error, id) => [{ type: 'VehicleCategory', id }],
    }),
    createVehicleCategory: builder.mutation<VehicleCategory, VehicleCategoryCreateRequest>({
      query: (body) => ({
        url: '/api/v1/vehicle-categories',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'VehicleCategory', id: 'LIST' }],
    }),
    updateVehicleCategory: builder.mutation<VehicleCategory, { id: string; body: VehicleCategoryUpdateRequest }>({
      query: ({ id, body }) => ({
        url: `/api/v1/vehicle-categories/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'VehicleCategory', id },
        { type: 'VehicleCategory', id: 'LIST' },
      ],
    }),
    deleteVehicleCategory: builder.mutation<string, string>({
      query: (id) => ({
        url: `/api/v1/vehicle-categories/${id}`,
        method: 'DELETE',
      }),
      invalidatesTags: [{ type: 'VehicleCategory', id: 'LIST' }],
    }),

    // =========================================================
    // Drivers
    // =========================================================
    getDrivers: builder.query<Driver[], void>({
      query: () => '/api/v1/drivers',
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'Driver' as const, id })),
              { type: 'Driver', id: 'LIST' },
            ]
          : [{ type: 'Driver', id: 'LIST' }],
    }),
    getDriverById: builder.query<Driver, string>({
      query: (id) => `/api/v1/drivers/${id}`,
      providesTags: (result, error, id) => [{ type: 'Driver', id }],
    }),
    createDriver: builder.mutation<Driver, DriverCreateRequest>({
      query: (body) => ({
        url: '/api/v1/drivers',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'Driver', id: 'LIST' }],
    }),
    updateDriver: builder.mutation<Driver, { id: string; body: DriverUpdateRequest }>({
      query: ({ id, body }) => ({
        url: `/api/v1/drivers/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Driver', id },
        { type: 'Driver', id: 'LIST' },
      ],
    }),
    updateDriverStatus: builder.mutation<Driver, { id: string; status: DriverStatus }>({
      query: ({ id, status }) => ({
        url: `/api/v1/drivers/${id}/status`,
        method: 'PATCH',
        body: { status },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Driver', id },
        { type: 'Driver', id: 'LIST' },
        { type: 'Vehicle', id: 'LIST' }, // status update might affect vehicle association status
      ],
    }),

    // =========================================================
    // Vehicles
    // =========================================================
    getVehicles: builder.query<Vehicle[], { vehicleType?: VehicleType; status?: VehicleStatus } | void>({
      query: (params) => {
        if (params) {
          const searchParams = new URLSearchParams();
          if (params.vehicleType) searchParams.append('vehicleType', params.vehicleType);
          if (params.status) searchParams.append('status', params.status);
          return `/api/v1/vehicles?${searchParams.toString()}`;
        }
        return '/api/v1/vehicles';
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'Vehicle' as const, id })),
              { type: 'Vehicle', id: 'LIST' },
            ]
          : [{ type: 'Vehicle', id: 'LIST' }],
    }),
    getVehicleById: builder.query<Vehicle, string>({
      query: (id) => `/api/v1/vehicles/${id}`,
      providesTags: (result, error, id) => [{ type: 'Vehicle', id }],
    }),
    createVehicle: builder.mutation<Vehicle, VehicleCreateRequest>({
      query: (body) => ({
        url: '/api/v1/vehicles',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'Vehicle', id: 'LIST' }],
    }),
    updateVehicle: builder.mutation<Vehicle, { id: string; body: VehicleUpdateRequest }>({
      query: ({ id, body }) => ({
        url: `/api/v1/vehicles/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Vehicle', id },
        { type: 'Vehicle', id: 'LIST' },
      ],
    }),
    assignDriverToVehicle: builder.mutation<Vehicle, { vehicleId: string; driverId: string }>({
      query: ({ vehicleId, driverId }) => ({
        url: `/api/v1/vehicles/${vehicleId}/assign/${driverId}`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, { vehicleId, driverId }) => [
        { type: 'Vehicle', id: vehicleId },
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: driverId },
        { type: 'Driver', id: 'LIST' },
      ],
    }),
    revokeDriverFromVehicle: builder.mutation<Vehicle, { vehicleId: string }>({
      query: ({ vehicleId }) => ({
        url: `/api/v1/vehicles/${vehicleId}/revoke`,
        method: 'POST',
      }),
      invalidatesTags: (result) => [
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
      ],
    }),
    getVehicleStatus: builder.query<Vehicle, string>({
      query: (id) => `/api/v1/vehicles/${id}/status`,
      providesTags: (result, error, id) => [{ type: 'Vehicle', id }],
    }),

    // =========================================================
    // Tasks
    // =========================================================
    getTasks: builder.query<Task[], { status?: TaskStatus; taskType?: TaskType; manifestId?: string; orderId?: string } | void>({
      query: (params) => {
        let queryString = '';
        if (params) {
          const searchParams = new URLSearchParams();
          if (params.status) searchParams.append('status', params.status);
          if (params.taskType) searchParams.append('taskType', params.taskType);
          if (params.manifestId) searchParams.append('manifestId', params.manifestId);
          if (params.orderId) searchParams.append('orderId', params.orderId);
          queryString = '?' + searchParams.toString();
        }
        return `/api/v1/tasks${queryString}`;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'Task' as const, id })),
              { type: 'Task', id: 'LIST' },
            ]
          : [{ type: 'Task', id: 'LIST' }],
    }),
    getTaskById: builder.query<Task, string>({
      query: (id) => `/api/v1/tasks/${id}`,
      providesTags: (result, error, id) => [{ type: 'Task', id }],
    }),
    createTask: builder.mutation<Task, TaskCreateRequest>({
      query: (body) => ({
        url: '/api/v1/tasks',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'Task', id: 'LIST' }],
    }),
    updateTask: builder.mutation<Task, { id: string; body: TaskUpdateRequest }>({
      query: ({ id, body }) => ({
        url: `/api/v1/tasks/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Task', id },
        { type: 'Task', id: 'LIST' },
      ],
    }),
    updateTaskStatus: builder.mutation<Task, { id: string; status: TaskStatus }>({
      query: ({ id, status }) => ({
        url: `/api/v1/tasks/${id}/status`,
        method: 'PATCH',
        body: { status },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Task', id },
        { type: 'Task', id: 'LIST' },
      ],
    }),
    getTasksByOrderId: builder.query<Task[], string>({
      query: (orderId) => `/api/v1/tasks/by-order/${orderId}`,
      providesTags: [{ type: 'Task', id: 'LIST' }],
    }),
    getTasksByManifestId: builder.query<Task[], string>({
      query: (manifestId) => `/api/v1/tasks/by-manifest/${manifestId}`,
      providesTags: [{ type: 'Task', id: 'LIST' }],
    }),

    // =========================================================
    // Vehicle Bookings
    // =========================================================
    getBookings: builder.query<
      VehicleBooking[],
      { status?: VehicleBookingStatus; vehicleId?: string; driverId?: string; orderId?: string; manifestId?: string; taskId?: string } | void
    >({
      query: (params) => {
        let queryString = '';
        if (params) {
          const searchParams = new URLSearchParams();
          if (params.status) searchParams.append('status', params.status);
          if (params.vehicleId) searchParams.append('vehicleId', params.vehicleId);
          if (params.driverId) searchParams.append('driverId', params.driverId);
          if (params.orderId) searchParams.append('orderId', params.orderId);
          if (params.manifestId) searchParams.append('manifestId', params.manifestId);
          if (params.taskId) searchParams.append('taskId', params.taskId);
          queryString = '?' + searchParams.toString();
        }
        return `/api/v1/vehicle-bookings${queryString}`;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'VehicleBooking' as const, id })),
              { type: 'VehicleBooking', id: 'LIST' },
            ]
          : [{ type: 'VehicleBooking', id: 'LIST' }],
    }),
    getBookingById: builder.query<VehicleBooking, string>({
      query: (id) => `/api/v1/vehicle-bookings/${id}`,
      providesTags: (result, error, id) => [{ type: 'VehicleBooking', id }],
    }),
    createBooking: builder.mutation<VehicleBooking, VehicleBookingCreateRequest>({
      query: (body) => ({
        url: '/api/v1/vehicle-bookings',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'VehicleBooking', id: 'LIST' }],
    }),
    updateBooking: builder.mutation<VehicleBooking, { id: string; body: VehicleBookingUpdateRequest }>({
      query: ({ id, body }) => ({
        url: `/api/v1/vehicle-bookings/${id}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'VehicleBooking', id },
        { type: 'VehicleBooking', id: 'LIST' },
      ],
    }),
    updateBookingStatus: builder.mutation<VehicleBooking, { id: string; status: VehicleBookingStatus }>({
      query: ({ id, status }) => ({
        url: `/api/v1/vehicle-bookings/${id}/status`,
        method: 'PATCH',
        body: { status },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'VehicleBooking', id },
        { type: 'VehicleBooking', id: 'LIST' },
      ],
    }),
    startBooking: builder.mutation<VehicleBooking, string>({
      query: (id) => ({
        url: `/api/v1/vehicle-bookings/${id}/start`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'VehicleBooking', id },
        { type: 'VehicleBooking', id: 'LIST' },
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
      ],
    }),
    completeBooking: builder.mutation<VehicleBooking, string>({
      query: (id) => ({
        url: `/api/v1/vehicle-bookings/${id}/complete`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'VehicleBooking', id },
        { type: 'VehicleBooking', id: 'LIST' },
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
      ],
    }),
    cancelBooking: builder.mutation<VehicleBooking, string>({
      query: (id) => ({
        url: `/api/v1/vehicle-bookings/${id}/cancel`,
        method: 'POST',
      }),
      invalidatesTags: (result, error, id) => [
        { type: 'VehicleBooking', id },
        { type: 'VehicleBooking', id: 'LIST' },
        { type: 'Vehicle', id: 'LIST' },
        { type: 'Driver', id: 'LIST' },
      ],
    }),
    getAvailableVehicles: builder.query<string[], { plannedStartAt: string; plannedEndAt: string }>({
      query: ({ plannedStartAt, plannedEndAt }) => {
        const searchParams = new URLSearchParams();
        searchParams.append('plannedStartAt', plannedStartAt);
        searchParams.append('plannedEndAt', plannedEndAt);
        return `/api/v1/vehicle-bookings/available-vehicles?${searchParams.toString()}`;
      },
      providesTags: [{ type: 'VehicleBooking', id: 'LIST' }],
    }),

    // =========================================================
    // Incidents
    // =========================================================
    getIncidents: builder.query<
      Incident[],
      { status?: IncidentStatus; incidentType?: IncidentType; driverId?: string; taskId?: string; vehicleId?: string } | void
    >({
      query: (params) => {
        let queryString = '';
        if (params) {
          const searchParams = new URLSearchParams();
          if (params.status) searchParams.append('status', params.status);
          if (params.incidentType) searchParams.append('incidentType', params.incidentType);
          if (params.driverId) searchParams.append('driverId', params.driverId);
          if (params.taskId) searchParams.append('taskId', params.taskId);
          if (params.vehicleId) searchParams.append('vehicleId', params.vehicleId);
          queryString = '?' + searchParams.toString();
        }
        return `/api/v1/incidents${queryString}`;
      },
      providesTags: (result) =>
        result
          ? [
              ...result.map(({ id }) => ({ type: 'Incident' as const, id })),
              { type: 'Incident', id: 'LIST' },
            ]
          : [{ type: 'Incident', id: 'LIST' }],
    }),
    getIncidentById: builder.query<Incident, string>({
      query: (id) => `/api/v1/incidents/${id}`,
      providesTags: (result, error, id) => [{ type: 'Incident', id }],
    }),
    reportIncident: builder.mutation<Incident, IncidentCreateRequest>({
      query: (body) => ({
        url: '/api/v1/incidents',
        method: 'POST',
        body,
      }),
      invalidatesTags: [{ type: 'Incident', id: 'LIST' }],
    }),
    updateIncidentDetails: builder.mutation<Incident, { id: string; body: IncidentUpdateDetailsRequest }>({
      query: ({ id, body }) => ({
        url: `/api/v1/incidents/${id}/details`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Incident', id },
        { type: 'Incident', id: 'LIST' },
      ],
    }),
    updateIncidentStatus: builder.mutation<Incident, { id: string; incidentStatus: IncidentStatus }>({
      query: ({ id, incidentStatus }) => ({
        url: `/api/v1/incidents/${id}/status`,
        method: 'PATCH',
        body: { incidentStatus },
      }),
      invalidatesTags: (result, error, { id }) => [
        { type: 'Incident', id },
        { type: 'Incident', id: 'LIST' },
      ],
    }),
  }),
});

export const {
  useGetVehicleCategoriesQuery,
  useGetVehicleCategoryByIdQuery,
  useCreateVehicleCategoryMutation,
  useUpdateVehicleCategoryMutation,
  useDeleteVehicleCategoryMutation,
  useGetDriversQuery,
  useGetDriverByIdQuery,
  useLazyGetDriverByIdQuery,
  useCreateDriverMutation,
  useUpdateDriverMutation,
  useUpdateDriverStatusMutation,
  useGetVehiclesQuery,
  useGetVehicleByIdQuery,
  useLazyGetVehicleByIdQuery,
  useCreateVehicleMutation,
  useUpdateVehicleMutation,
  useAssignDriverToVehicleMutation,
  useRevokeDriverFromVehicleMutation,
  useGetVehicleStatusQuery,
  useGetTasksQuery,
  useGetTaskByIdQuery,
  useCreateTaskMutation,
  useUpdateTaskMutation,
  useUpdateTaskStatusMutation,
  useGetTasksByOrderIdQuery,
  useGetTasksByManifestIdQuery,
  useGetBookingsQuery,
  useGetBookingByIdQuery,
  useCreateBookingMutation,
  useUpdateBookingMutation,
  useUpdateBookingStatusMutation,
  useStartBookingMutation,
  useCompleteBookingMutation,
  useCancelBookingMutation,
  useGetAvailableVehiclesQuery,
  useLazyGetAvailableVehiclesQuery,
  useGetIncidentsQuery,
  useGetIncidentByIdQuery,
  useLazyGetIncidentByIdQuery,
  useReportIncidentMutation,
  useUpdateIncidentDetailsMutation,
  useUpdateIncidentStatusMutation,
} = fleetApi;
