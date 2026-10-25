'use client';

import { useGetRejectionWarningsQuery } from '../../../store/api/dispatchApi';
import { useGetCascadingDiagnosisQuery } from '../../../store/api/agentApi';
import {
  BASIS_LABELS,
  DIAGNOSIS_LABELS,
  FACT_LABELS,
  LIFECYCLE_LABELS,
  REJECTION_REASON_LABELS,
  SUGGESTION_LABELS,
  label,
} from '../../../lib/rejectionWarning';
import type { RejectionWarning } from '../../../types/rejectionWarning';

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN');
const OUTCOME_LABELS = { DRIVER_REJECTED: 'Từ chối', OFFER_TIMEOUT: 'Hết giờ', ACCEPTED: 'Đã nhận' } as const;

/** Chẩn đoán của agent đọc riêng theo episode; cảnh báo vẫn hiển thị khi agent tắt, bận hay lỗi. */
function Diagnosis({ warningId }: { warningId: string }) {
  const { data, error, isLoading } = useGetCascadingDiagnosisQuery(warningId, {
    pollingInterval: 15_000,
    skipPollingIfUnfocused: true,
  });
  const status = (error as { status?: number } | undefined)?.status;
  if (isLoading) return <p className="text-[11px] text-slate-body">Chẩn đoán: đang tải…</p>;
  if (status === 404) return <p className="text-[11px] text-slate-body">Chẩn đoán: chưa có (agent chưa xử lý hoặc đang tắt).</p>;
  if (error || !data) return <p className="text-[11px] text-slate-body">Chẩn đoán: tạm thời không đọc được.</p>;
  if (!data.advisory)
    return (
      <p className="text-[11px] text-slate-body">
        Chẩn đoán: {data.runStatus === 'FAILED' || data.runStatus === 'TIMED_OUT' ? 'không hoàn tất được' : 'đang xử lý'}.
      </p>
    );
  const { advisory } = data;
  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-2 text-[11px]">
      <p className="font-semibold text-slate-heading">
        Chẩn đoán: {label(DIAGNOSIS_LABELS, advisory.diagnosis.code)}
        {advisory.diagnosis.reasonCode && advisory.diagnosis.reasonCode !== 'UNSPECIFIED' && (
          <> — {REJECTION_REASON_LABELS[advisory.diagnosis.reasonCode]}</>
        )}{' '}
        <span className="font-normal text-slate-body">({BASIS_LABELS[advisory.diagnosis.basis]})</span>
      </p>
      {advisory.lifecycleAtCompletion && advisory.lifecycleAtCompletion !== 'ACTIVE' && (
        <p className="mt-0.5 text-slate-body">
          Lúc chẩn đoán xong, cảnh báo đã ở trạng thái “{LIFECYCLE_LABELS[advisory.lifecycleAtCompletion]}” — chỉ để tham khảo.
        </p>
      )}
      <ul className="mt-1 list-disc pl-4 text-slate-heading">
        {advisory.suggestions.map((s) => (
          <li key={s.code}>
            {label(SUGGESTION_LABELS, s.code)} <span className="text-slate-body">({BASIS_LABELS[s.basis]})</span>
          </li>
        ))}
      </ul>
      {advisory.verifiedFacts.length > 0 && (
        <p className="mt-1 text-slate-body">
          Hệ thống xác minh: {advisory.verifiedFacts.map((f) => `${label(FACT_LABELS, f.field)}: ${f.value}`).join(' · ')}
        </p>
      )}
      {advisory.unknownFields.length > 0 && (
        <p className="mt-0.5 text-slate-body">Chưa rõ: {advisory.unknownFields.map((f) => label(FACT_LABELS, f)).join(', ')}</p>
      )}
    </div>
  );
}

function WarningRow({ warning, orderCode }: { warning: RejectionWarning; orderCode?: string }) {
  const reasons = Object.entries(warning.current.reportedReasons);
  return (
    <li className="rounded-lg border border-orange-300/60 bg-white p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-slate-heading">{orderCode ?? warning.parentOrderId.slice(0, 8)}</span>
        <span className="text-[10px] text-slate-body">{LIFECYCLE_LABELS[warning.lifecycle]}</span>
      </div>
      <p className="mt-1 text-slate-body">
        {warning.current.rejectionCount} lần từ chối · {warning.current.distinctDriverCount} tài xế
        {warning.current.timeoutCount > 0 && <> · {warning.current.timeoutCount} lần hết giờ</>}
        {' · '}lần mời {warning.threshold.offerAttempt}/{warning.threshold.maxRedispatchAttempts + 1}
        {' · '}từ {timeOf(warning.createdAt)}
      </p>
      {reasons.length > 0 && (
        <p className="mt-1 text-slate-body">
          Tài xế báo:{' '}
          {reasons.map(([code, n]) => `${REJECTION_REASON_LABELS[code as keyof typeof REJECTION_REASON_LABELS]} ×${n}`).join(', ')}
        </p>
      )}
      <ol className="mt-1 space-y-0.5 text-[11px] text-slate-body">
        {warning.timeline.map((entry) => (
          <li key={entry.outcomeId}>
            {timeOf(entry.at)} · {OUTCOME_LABELS[entry.outcome]}
            {entry.reasonCode && <> · {REJECTION_REASON_LABELS[entry.reasonCode]}</>}
            {/* Ghi chú là lời tài xế: chỉ hiển thị dạng chữ thường, React tự escape. */}
            {entry.reasonNote && <> · “{entry.reasonNote}”</>}
          </li>
        ))}
      </ol>
      {!warning.lifecycleVerified && (
        <p className="mt-1 text-[10px] text-amber-700">
          Chưa xác minh đủ trạng thái hiện tại (quan sát lúc {timeOf(warning.observedAt)}).
        </p>
      )}
      <Diagnosis warningId={warning.warningId} />
    </li>
  );
}

/**
 * Cảnh báo tài xế từ chối liên tiếp, tách khỏi khối hết lượt điều phối / can thiệp thủ công.
 * Đây là lời tài xế báo, không phải nguyên nhân đã xác minh. Không có cảnh báo đang mở thì ẩn.
 */
export function RejectionWarningPanel({ orderCodes }: { orderCodes?: Record<string, string> }) {
  const { data, error, isLoading, isError, fulfilledTimeStamp } = useGetRejectionWarningsQuery(undefined, {
    pollingInterval: 5000,
    skipPollingIfUnfocused: true,
    refetchOnFocus: true,
  });
  const warnings = (data ?? []).filter((w) => w.lifecycle === 'ACTIVE' || !w.lifecycleVerified);
  if (isLoading)
    return <p className="text-[11px] text-slate-body">Đang tải cảnh báo từ chối liên tiếp…</p>;
  if (!data && isError)
    return (
      <p className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-[11px] text-rose-700">
        Không tải được cảnh báo từ chối liên tiếp{(error as { status?: number })?.status === 503 ? ' (dịch vụ tạm thời không sẵn sàng)' : ''}.
      </p>
    );
  if (warnings.length === 0) return null;
  return (
    <section aria-label="Cảnh báo tài xế từ chối liên tiếp" className="rounded-xl border border-orange-400 bg-orange-50 p-3">
      <h2 className="text-xs font-bold text-orange-800">Tài xế từ chối liên tiếp ({warnings.length})</h2>
      <p className="mt-1 text-[11px] text-orange-900/80">
        Nhiều tài xế khác nhau vừa từ chối cùng một nhóm kiện. Hệ thống vẫn tự điều phối lại; lý do là tài xế tự báo.
      </p>
      {isError && fulfilledTimeStamp && (
        <p className="mt-1 text-[10px] text-amber-700">
          Dữ liệu có thể đã cũ — cập nhật lần cuối lúc {new Date(fulfilledTimeStamp).toLocaleTimeString('vi-VN')}.
        </p>
      )}
      <ul className="mt-2 space-y-2">
        {warnings.map((warning) => (
          <WarningRow key={warning.warningId} warning={warning} orderCode={orderCodes?.[warning.parentOrderId]} />
        ))}
      </ul>
    </section>
  );
}
