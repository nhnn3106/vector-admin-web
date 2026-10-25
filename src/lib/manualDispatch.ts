import type { ManualAssignRequest, ManualAssignResponse } from '@/types/dispatch';

/** A submitted offer is successful only for the requested destination and pending state. */
export function assertManualOfferResponse(result: ManualAssignResponse, request: ManualAssignRequest): void {
  const valid = result?.success === true && !!result.data?.id && (
    request.vehicleId
      ? result.kind === 'manifest' && result.data.vehicleId === request.vehicleId && result.data.status === 'OFFERED'
      : result.kind === 'addon-offer' && result.data.manifestId === request.targetManifestId && result.data.status === 'PENDING'
  );
  if (!valid) throw new Error('Phản hồi điều phối không hợp lệ. Vui lòng tải lại danh sách để kiểm tra.');
}

export function manualDispatchErrorMessage(error: unknown): string {
  const failure = error as { data?: { code?: string; message?: unknown }; message?: string } | null;
  const message = failure?.data?.message;
  const code = failure?.data?.code || (typeof message === 'string' ? message : '');
  const messages: Record<string, string> = {
    INSUFFICIENT_DRIVER_BALANCE: 'Số dư khả dụng của tài xế không đủ ký quỹ cho các kiện được chọn.',
    DRIVER_BALANCE_UNAVAILABLE: 'Chưa kiểm tra được số dư tài xế. Vui lòng thử lại.',
    DRIVER_PAYMENT_IDENTITY_UNAVAILABLE: 'Chưa xác minh được ví của tài xế. Vui lòng kiểm tra hồ sơ.',
    MANUAL_ROUTE_MUST_COVER_ALL_SELECTED_UNITS: 'Không thể xếp đủ các kiện đã chọn vào đích này. Chưa gửi lời mời.',
    MANUAL_ROUTE_INFEASIBLE: 'Không tìm được tuyến hợp lệ cho các kiện đã chọn.',
    MANUAL_INSERTION_POLICY_EXCEEDED: 'Ghép đơn vượt giới hạn thời gian hoặc làm trễ chuyến đang chạy.',
    MANUAL_DISPATCH_SNAPSHOT_STALE: 'Dữ liệu đơn, xe hoặc vị trí đã thay đổi. Vui lòng tải lại và thử lại.',
    ADDON_SNAPSHOT_STALE: 'Chuyến đang chạy đã thay đổi. Vui lòng tải lại và thử lại.',
    TARGET_IN_DECLINED_OFFER_COOLDOWN: 'Tài xế vừa từ chối hoặc hết hạn nhận đơn này. Vui lòng chọn đích khác hoặc chờ hết thời gian chờ.',
    MANUAL_ROUTING_UNAVAILABLE: 'Chưa tính được tuyến. Vui lòng thử lại.',
    VRP_VALIDATION_UNAVAILABLE: 'Chưa xác minh được tuyến. Vui lòng thử lại.',
    MANUAL_ROUTING_RESPONSE_INVALID: 'Kết quả tính tuyến chưa hợp lệ. Chưa gửi lời mời; vui lòng thử lại.',
    MANUAL_DEPENDENCY_UNAVAILABLE: 'Chưa xác minh được dữ liệu đơn hoặc xe. Vui lòng thử lại.',
    MANUAL_PACKING_RESPONSE_INVALID: 'Chưa xác minh được khả năng xếp đủ kiện. Vui lòng thử lại.',
    MANUAL_PACKING_INFEASIBLE: 'Không xếp được đủ các kiện vào thùng xe này.',
    INVALID_DECLARED_VALUE: 'Giá trị khai báo của kiện chưa hợp lệ. Vui lòng kiểm tra đơn hàng.',
    INVALID_PARCEL_DIMENSIONS_OR_WEIGHT: 'Kiện thiếu hoặc sai kích thước, khối lượng. Vui lòng kiểm tra đơn hàng.',
    PARCEL_EXCEEDS_VEHICLE_DIMENSIONS: 'Có kiện vượt kích thước thùng xe.',
    MANIFEST_ROUTE_DATA_INCOMPLETE: 'Chuyến đang chạy thiếu dữ liệu tải hoặc điểm dừng. Vui lòng kiểm tra chuyến.',
  };
  return messages[code] || (typeof message === 'string' && !/^[A-Z][A-Z0-9_]+$/.test(message) ? message : undefined)
    || failure?.message || 'Chưa gửi được lời mời điều phối. Vui lòng kiểm tra dữ liệu và thử lại.';
}
