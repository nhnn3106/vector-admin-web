import {
  REJECTION_REASON_CODES,
  WARNING_LIFECYCLES,
  type CascadingDiagnosis,
  type EvidenceBasis,
  type RejectionReasonCode,
  type RejectionWarning,
  type RejectionWarningLifecycle,
} from '@/types/rejectionWarning';

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const uuid = (value: unknown): value is string =>
  typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i.test(value);
const time = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d\d-\d\dT.*Z$/.test(value) && Number.isFinite(Date.parse(value));
const count = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const reasonCode = (value: unknown): value is RejectionReasonCode =>
  REJECTION_REASON_CODES.includes(value as RejectionReasonCode);
const lifecycle = (value: unknown): value is RejectionWarningLifecycle =>
  WARNING_LIFECYCLES.includes(value as RejectionWarningLifecycle);
const BASES: EvidenceBasis[] = ['DRIVER_REPORTED', 'SYSTEM_VERIFIED', 'UNKNOWN'];
const basis = (value: unknown): value is EvidenceBasis => BASES.includes(value as EvidenceBasis);

export const REJECTION_REASON_LABELS: Record<RejectionReasonCode, string> = {
  UNSPECIFIED: 'Không nêu lý do',
  PICKUP_ACCESS_DIFFICULT: 'Điểm lấy hàng khó tiếp cận',
  PICKUP_TOO_FAR: 'Điểm lấy hàng quá xa',
  DELIVERY_TOO_FAR: 'Điểm giao hàng quá xa',
  INSUFFICIENT_ESCROW: 'Không đủ tiền ký quỹ',
  SCHEDULE_CONFLICT: 'Trùng lịch',
  VEHICLE_CARGO_MISMATCH: 'Xe không phù hợp với hàng',
  OTHER: 'Khác',
};
export const LIFECYCLE_LABELS: Record<RejectionWarningLifecycle, string> = {
  ACTIVE: 'Đang diễn ra',
  RESOLVED: 'Đã có tài xế nhận / đơn đã huỷ',
  EXHAUSTED: 'Đã hết lượt điều phối lại',
  SUPERSEDED: 'Đã có cảnh báo hoặc phạm vi kiện mới hơn',
  STALE: 'Quá 15 phút, không còn mới',
};
export const BASIS_LABELS: Record<EvidenceBasis, string> = {
  DRIVER_REPORTED: 'Tài xế báo',
  SYSTEM_VERIFIED: 'Hệ thống xác minh',
  UNKNOWN: 'Chưa rõ',
};
export const DIAGNOSIS_LABELS: Record<string, string> = {
  REJECTION_CAUSE_UNKNOWN: 'Chưa rõ nguyên nhân (tài xế không nêu lý do)',
  MIXED_REPORTED_REASONS: 'Tài xế báo các lý do khác nhau',
  REPEATED_REPORTED_REASON: 'Nhiều tài xế báo cùng một lý do',
};
export const SUGGESTION_LABELS: Record<string, string> = {
  VERIFY_PICKUP_ACCESS: 'Kiểm tra khả năng tiếp cận điểm lấy hàng',
  REVIEW_PICKUP_DISTANCE: 'Xem lại khoảng cách tới điểm lấy hàng',
  REVIEW_DELIVERY_DISTANCE: 'Xem lại khoảng cách giao hàng',
  REVIEW_ESCROW_REQUIREMENT: 'Xem lại yêu cầu ký quỹ',
  REVIEW_SCHEDULE: 'Xem lại thời gian lấy/giao',
  VERIFY_VEHICLE_CARGO: 'Kiểm tra loại xe so với hàng',
  ASK_DRIVER_FOR_REASON: 'Hỏi tài xế lý do cụ thể',
  MANUAL_DISPATCH_REVIEW: 'Cân nhắc điều phối thủ công',
};
export const FACT_LABELS: Record<string, string> = {
  ORDER_STATUS: 'Trạng thái đơn',
  PAYMENT_STATUS: 'Thanh toán',
  SERVICE_TYPE: 'Loại dịch vụ',
  DECLARED_VALUE_TOTAL: 'Tổng giá trị khai báo',
  WALLET_BALANCE: 'Số dư ví tài xế',
  ESCROW_SUFFICIENCY: 'Đủ ký quỹ hay không',
  CUSTOMER_RATING: 'Đánh giá khách hàng',
  PICKUP_ACCESSIBILITY: 'Khả năng tiếp cận điểm lấy',
};

/** Untrusted API input: a malformed response is rejected as a whole, never half-shown. */
export function parseRejectionWarnings(input: unknown): RejectionWarning[] {
  if (!record(input) || !Array.isArray(input.data) || input.data.length > 50)
    throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
  return input.data.map((item: unknown) => {
    if (!record(item) || !uuid(item.warningId) || !uuid(item.sourceManifestId) || !uuid(item.parentOrderId))
      throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
    const units = item.shipmentUnitIds;
    const threshold = item.threshold;
    const current = item.current;
    const timeline = item.timeline;
    if (
      !Array.isArray(units) || !units.every(uuid) ||
      !time(item.createdAt) || !time(item.observedAt) ||
      !lifecycle(item.lifecycle) || typeof item.lifecycleVerified !== 'boolean' ||
      !record(threshold) || !count(threshold.rejectionCount) || !count(threshold.distinctDriverCount) ||
      !count(threshold.offerAttempt) || !count(threshold.maxRedispatchAttempts) ||
      !record(current) || !count(current.rejectionCount) || !count(current.distinctDriverCount) ||
      !count(current.timeoutCount) || !record(current.reportedReasons) ||
      !Array.isArray(timeline) || timeline.length > 101
    )
      throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
    const reportedReasons: Partial<Record<RejectionReasonCode, number>> = {};
    for (const [code, value] of Object.entries(current.reportedReasons)) {
      if (!reasonCode(code) || !count(value)) throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
      if (value > 0) reportedReasons[code] = value;
    }
    return {
      warningId: item.warningId,
      sourceManifestId: item.sourceManifestId,
      parentOrderId: item.parentOrderId,
      shipmentUnitIds: units,
      createdAt: item.createdAt,
      threshold: {
        rejectionCount: threshold.rejectionCount,
        distinctDriverCount: threshold.distinctDriverCount,
        offerAttempt: threshold.offerAttempt,
        maxRedispatchAttempts: threshold.maxRedispatchAttempts,
      },
      current: {
        rejectionCount: current.rejectionCount,
        distinctDriverCount: current.distinctDriverCount,
        timeoutCount: current.timeoutCount,
        reportedReasons,
      },
      timeline: timeline.map((entry: unknown) => {
        if (
          !record(entry) || !uuid(entry.outcomeId) || !uuid(entry.manifestId) || !time(entry.at) ||
          !['DRIVER_REJECTED', 'OFFER_TIMEOUT', 'ACCEPTED'].includes(String(entry.outcome)) ||
          (entry.reasonCode !== null && !reasonCode(entry.reasonCode)) ||
          (entry.reasonNote !== null && (typeof entry.reasonNote !== 'string' || entry.reasonNote.length > 500)) ||
          (entry.driverId !== null && !uuid(entry.driverId))
        )
          throw new Error('REJECTION_WARNINGS_RESPONSE_INVALID');
        return {
          outcomeId: entry.outcomeId,
          outcome: entry.outcome as RejectionWarning['timeline'][number]['outcome'],
          reasonCode: entry.reasonCode as RejectionReasonCode | null,
          reasonNote: entry.reasonNote as string | null,
          driverId: entry.driverId as string | null,
          manifestId: entry.manifestId,
          at: entry.at,
        };
      }),
      lifecycle: item.lifecycle,
      lifecycleVerified: item.lifecycleVerified,
      observedAt: item.observedAt,
    };
  });
}

/** Only a completed deterministic advisory is shown; anything else is "no diagnosis yet". */
export function parseCascadingDiagnosis(input: unknown, warningId: string): CascadingDiagnosis {
  const data = record(input) ? input.data : null;
  if (!record(data) || !uuid(data.caseId) || data.caseKind !== 'CASCADING_REJECTION' || data.sourceWarningId !== warningId)
    throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
  const runStatus = record(data.run) && typeof data.run.status === 'string' ? data.run.status : null;
  const rawSnapshot = record(data.decision) ? data.decision.snapshot : null;
  const snapshot = record(rawSnapshot) ? rawSnapshot : null;
  const advisory = snapshot && snapshot.kind === 'ADVISORY' && snapshot.reason === 'CASCADING_REJECTION_REVIEW'
    && snapshot.executionAuthority === false ? snapshot.cascadingRejection : null;
  if (!record(advisory)) return { caseId: data.caseId, runStatus, advisory: null };
  const diagnosis = Array.isArray(advisory.diagnoses) ? advisory.diagnoses[0] : null;
  const life = record(advisory.lifecycleAtCompletion) ? advisory.lifecycleAtCompletion.lifecycle : null;
  if (
    advisory.warningId !== warningId ||
    !record(diagnosis) || typeof diagnosis.code !== 'string' || !basis(diagnosis.basis) ||
    (diagnosis.reasonCode !== null && !reasonCode(diagnosis.reasonCode)) ||
    !Array.isArray(advisory.suggestions) || !Array.isArray(advisory.verifiedFacts) ||
    !Array.isArray(advisory.unknownFields) || (life !== null && !lifecycle(life)) ||
    !time(snapshot?.preparedAt)
  )
    throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
  return {
    caseId: data.caseId,
    runStatus,
    advisory: {
      diagnosis: {
        code: diagnosis.code,
        basis: diagnosis.basis,
        reasonCode: diagnosis.reasonCode as RejectionReasonCode | null,
      },
      suggestions: advisory.suggestions.map((s: unknown) => {
        if (!record(s) || typeof s.code !== 'string' || !basis(s.basis))
          throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
        return { code: s.code, basis: s.basis };
      }),
      verifiedFacts: advisory.verifiedFacts.map((f: unknown) => {
        if (!record(f) || typeof f.field !== 'string' || typeof f.value !== 'string')
          throw new Error('AGENT_DIAGNOSIS_RESPONSE_INVALID');
        return { field: f.field, value: f.value };
      }),
      unknownFields: advisory.unknownFields.filter((f: unknown): f is string => typeof f === 'string'),
      lifecycleAtCompletion: life as RejectionWarningLifecycle | null,
      preparedAt: snapshot!.preparedAt as string,
    },
  };
}

export const label = (labels: Record<string, string>, code: string) => labels[code] ?? code;
