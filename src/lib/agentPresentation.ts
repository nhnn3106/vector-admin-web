import type { AgentCaseView, AgentVrpProposal } from '@/types/agent';

/** Display labels come from existing board data, never from Agent-authored identities. */
export interface AgentDisplayContext {
  drivers?: { id: string; fullName?: string | null }[];
  vehicles?: { id: string; plateNumber: string }[];
  orders?: {
    id: string;
    orderCode: string;
    contact?: { senderAddress?: string; receiverAddress?: string };
    shipmentUnits?: { id: string; unitCode: string }[];
  }[];
  manifests?: {
    id: string;
    manifestCode: string;
    stops?: { orderId: string; orderCode: string | null; stopType: string; address: string | null }[];
  }[];
}

export function agentCaseLabel(item: AgentCaseView, context: AgentDisplayContext = {}): string {
  const source = context.manifests?.find((manifest) => manifest.id === item.sourceManifestId);
  const parentId = item.decision?.snapshot.vrpSimulation?.proposals[0]?.parentOrderId;
  const orderCode = context.orders?.find((order) => order.id === parentId)?.orderCode
    ?? source?.stops?.find((stop) => stop.orderCode)?.orderCode;
  return orderCode ? `Đơn ${orderCode}` : source ? `Chuyến ${source.manifestCode}` : 'Chuyến cần tìm tài xế';
}

export function agentProposalLabels(proposal: AgentVrpProposal, context: AgentDisplayContext = {}) {
  const order = context.orders?.find((item) => item.id === proposal.parentOrderId);
  const stops = context.manifests?.flatMap((manifest) => manifest.stops ?? [])
    .filter((stop) => stop.orderId === proposal.parentOrderId) ?? [];
  return {
    driver: context.drivers?.find((item) => item.id === proposal.driverId)?.fullName?.trim() || 'Chưa tải được tên tài xế',
    vehicle: context.vehicles?.find((item) => item.id === proposal.vehicleId)?.plateNumber || 'Chưa tải được biển số',
    pickup: order?.contact?.senderAddress || stops.find((stop) => stop.stopType === 'PICKUP')?.address || 'Điểm lấy hàng',
    delivery: order?.contact?.receiverAddress || stops.find((stop) => stop.stopType === 'DELIVERY')?.address || 'Điểm giao hàng',
    unitLabel: (unitId: string) => order?.shipmentUnits?.find((unit) => unit.id === unitId)?.unitCode
      || `Kiện ${proposal.shipmentUnitIds.indexOf(unitId) + 1}`,
  };
}

export function agentDisplayTime(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }).format(date)
    : 'Chưa rõ thời gian';
}

/** Unknown server codes must never fall through as raw operator-facing text. */
const CHECK_LABELS: Record<string, string> = {
  SOURCE_EXHAUSTED: 'Chuyến trước đã hết lượt mời tài xế',
  ORDER_ELIGIBLE: 'Đơn hàng đủ điều kiện điều phối',
  UNIT_COVERAGE: 'Lộ trình bao gồm đủ các kiện cần giao',
  RESERVATION_CLEAR: 'Không trùng với chuyến hoặc lời mời đang chờ',
  FLEET_ELIGIBLE: 'Tài xế và xe đủ điều kiện hoạt động',
  PAIRING_VALID: 'Xe thuộc đúng tài xế',
  LOCATION_FRESH: 'Vị trí tài xế còn mới tại lúc phân tích',
  CAPACITY_FIT: 'Không vượt tải trọng xe',
  PARCEL_DIMENSIONS: 'Có đủ kích thước các kiện hàng',
  PACKING_FIT: 'Các kiện hàng xếp vừa khoang xe',
  PICKUP_DELIVERY_PRECEDENCE: 'Lấy hàng trước khi giao',
  TIME_WINDOWS: 'Đáp ứng khung giờ lấy và giao hàng',
  LOWER_ESTIMATED_TIME: 'Thời gian dự kiến ngắn hơn',
  SHORTER_DISTANCE: 'Quãng đường ngắn hơn',
  VERIFIED_CONSTRAINTS: 'Đáp ứng các điều kiện điều phối đã kiểm tra',
  NO_PREFERENCE: 'Chưa có phương án nổi trội',
  VRP_PROPOSALS_AVAILABLE: 'Đã tìm được tuyến và tài xế thay thế',
  SIMULATION_MISSING: 'Chưa có kết quả tính tuyến thay thế',
  ELIGIBLE_ALTERNATIVE_AFTER_RETRY_EXHAUSTED: 'Tìm tài xế thay thế sau khi chuyến trước hết lượt mời',
  NO_ELIGIBLE_ALTERNATIVE: 'Chưa có tài xế và xe thay thế đủ điều kiện',
  NO_FEASIBLE_PLAN: 'Chưa tìm được tuyến đáp ứng đủ điều kiện',
  SERVICE_TYPE_OUT_OF_SCOPE: 'Loại dịch vụ này chưa được hỗ trợ đề xuất tuyến',
  ORDER_INELIGIBLE: 'Đơn hàng không còn đủ điều kiện điều phối',
  UNIT_INELIGIBLE: 'Có kiện hàng không còn đủ điều kiện điều phối',
  PARCEL_DIMENSIONS_MISSING: 'Chưa đủ thông tin kích thước kiện hàng',
  FLEET_INELIGIBLE: 'Tài xế hoặc xe chưa đủ điều kiện hoạt động',
  LOCATION_NOT_FRESH: 'Vị trí tài xế đã cũ hoặc chưa có',
  RESOURCE_RESERVED: 'Tài xế, xe hoặc đơn đang được giữ cho chuyến khác',
  CAPACITY_EXCEEDED: 'Kiện hàng vượt tải trọng xe',
  PACKING_INVALID: 'Chưa xác nhận được các kiện hàng xếp vừa xe',
  SOURCE_NOT_EXHAUSTED: 'Chuyến trước chưa hết lượt mời tài xế',
  SOURCE_UNITS_INCOMPLETE: 'Chưa đủ thông tin kiện hàng từ chuyến trước',
  ORDER_CONTEXT_INCOMPLETE: 'Chưa đủ thông tin điều phối của đơn hàng',
  ROUTING_UNVERIFIED: 'Chưa xác minh được kết quả tính tuyến',
  UNIT_COVERAGE_INVALID: 'Lộ trình chưa bao gồm đúng các kiện cần giao',
  ROUTE_LOCATION_MISMATCH: 'Điểm dừng chưa khớp với địa chỉ đơn hàng',
  PRECEDENCE_INVALID: 'Thứ tự lấy và giao hàng chưa hợp lệ',
  TIME_WINDOWS_UNVERIFIED: 'Chưa xác minh được khung giờ lấy và giao',
  TIME_WINDOWS_INVALID: 'Lộ trình không đáp ứng khung giờ lấy và giao',
  ORDER_SCOPE_MISMATCH: 'Chưa đối chiếu được đúng đơn hàng',
  FLEET_SCOPE_MISMATCH: 'Chưa đối chiếu được đúng tài xế và xe',
  SNAPSHOT_CHANGED: 'Thông tin đã thay đổi trong lúc phân tích',
  SNAPSHOT_STALE: 'Thông tin phân tích đã quá cũ',
  DEPENDENCY_UNAVAILABLE: 'Dịch vụ cung cấp dữ liệu đang gián đoạn',
  MODEL_TIMEOUT: 'Chưa nhận được nhận định bổ sung trong thời gian chờ',
};

export function agentCheckLabels(codes: string[]): string[] {
  return [...new Set(codes.map((code) => CHECK_LABELS[code] ?? 'Một bước kiểm tra chưa có mô tả. Vui lòng kiểm tra lại trước khi xử lý.'))];
}

export function agentOfferStatus(status?: string | null): string {
  switch (status) {
    case 'OFFERED': return 'Đang chờ tài xế nhận chuyến.';
    case 'ASSIGNED':
    case 'IN_PROGRESS': return 'Tài xế đã nhận chuyến.';
    case 'COMPLETED': return 'Chuyến đã hoàn tất.';
    case 'REJECTED':
    case 'EXPIRED': return 'Lời mời không còn hiệu lực.';
    case 'CANCELED': return 'Chuyến đã hủy.';
    default: return 'Chưa cập nhật được trạng thái nhận chuyến.';
  }
}
