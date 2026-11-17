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
import { tr } from '@/i18n/runtime';

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('vi-VN');
const OUTCOME_LABELS = { DRIVER_REJECTED: tr('dispatch.rejection.outcome.DRIVER_REJECTED'), OFFER_TIMEOUT: tr('dispatch.rejection.outcome.OFFER_TIMEOUT'), ACCEPTED: tr('dispatch.rejection.outcome.ACCEPTED') } as const;

/** Chẩn đoán của agent đọc riêng theo episode; cảnh báo vẫn hiển thị khi agent tắt, bận hay lỗi. */
function Diagnosis({ warningId }: { warningId: string }) {
  const { data, error, isLoading } = useGetCascadingDiagnosisQuery(warningId, {
    pollingInterval: 15_000,
    skipPollingIfUnfocused: true,
  });
  const status = (error as { status?: number } | undefined)?.status;
  if (isLoading) return <p className="text-xs text-slate-body">{tr('dispatch.rejection.diagnosisLoading')}</p>;
  if (status === 404) return <p className="text-xs text-slate-body">{tr('dispatch.rejection.diagnosisNone')}</p>;
  if (error || !data) return <p className="text-xs text-slate-body">{tr('dispatch.rejection.diagnosisUnreadable')}</p>;
  if (!data.advisory)
    return (
      <p className="text-xs text-slate-body">
        {tr('dispatch.rejection.diagnosisRun', { state: data.runStatus === 'FAILED' || data.runStatus === 'TIMED_OUT' ? tr('dispatch.rejection.runFailed') : tr('dispatch.rejection.runPending') })}
      </p>
    );
  const { advisory } = data;
  return (
    <div className="mt-2 rounded-lg border border-border-strong bg-slate-50 p-2 text-[11px]">
      <p className="font-semibold text-slate-heading">
        {tr('dispatch.rejection.diagnosis', { label: label(DIAGNOSIS_LABELS, advisory.diagnosis.code) })}
        {advisory.diagnosis.reasonCode && advisory.diagnosis.reasonCode !== 'UNSPECIFIED' && (
          <> — {REJECTION_REASON_LABELS[advisory.diagnosis.reasonCode]}</>
        )}{' '}
        <span className="font-normal text-slate-body">({BASIS_LABELS[advisory.diagnosis.basis]})</span>
      </p>
      {advisory.lifecycleAtCompletion && advisory.lifecycleAtCompletion !== 'ACTIVE' && (
        <p className="mt-0.5 text-slate-body">
          {tr('dispatch.rejection.lifecycleNote', { state: LIFECYCLE_LABELS[advisory.lifecycleAtCompletion] })}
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
          {tr('dispatch.rejection.verified', { facts: advisory.verifiedFacts.map((f) => `${label(FACT_LABELS, f.field)}: ${f.value}`).join(' · ') })}
        </p>
      )}
      {advisory.unknownFields.length > 0 && (
        <p className="mt-0.5 text-slate-body">{tr('dispatch.rejection.unknown', { fields: advisory.unknownFields.map((f) => label(FACT_LABELS, f)).join(', ') })}</p>
      )}
    </div>
  );
}

function WarningRow({ warning, orderCode }: { warning: RejectionWarning; orderCode?: string }) {
  const reasons = Object.entries(warning.current.reportedReasons);
  return (
    <li className="rounded-lg border border-orange-300/60 bg-surface-main p-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono font-bold text-slate-heading">{orderCode ?? warning.parentOrderId.slice(0, 8)}</span>
        <span className="text-[11px] text-slate-body">{LIFECYCLE_LABELS[warning.lifecycle]}</span>
      </div>
      <p className="mt-1 text-slate-body">
        {tr('dispatch.rejection.counts', { rejections: warning.current.rejectionCount, drivers: warning.current.distinctDriverCount })}
        {warning.current.timeoutCount > 0 && tr('dispatch.rejection.timeouts', { count: warning.current.timeoutCount })}
        {' · '}{tr('dispatch.rejection.attempt', { attempt: warning.threshold.offerAttempt, max: warning.threshold.maxRedispatchAttempts + 1 })}
        {' · '}{tr('dispatch.rejection.since', { time: timeOf(warning.createdAt) })}
      </p>
      {reasons.length > 0 && (
        <p className="mt-1 text-slate-body">
          {tr('dispatch.rejection.driverReported')}{' '}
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
        <p className="mt-1 text-xs text-amber-700">
          {tr('dispatch.rejection.unverified', { time: timeOf(warning.observedAt) })}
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
    return <p className="text-xs text-slate-body">{tr('dispatch.rejection.loading')}</p>;
  if (!data && isError)
    return (
      <p className="rounded-xl border border-border-strong bg-surface-main p-3 text-xs text-rose-700">
        {tr('dispatch.rejection.loadFailed', { suffix: (error as { status?: number })?.status === 503 ? tr('dispatch.rejection.unavailable') : '' })}
      </p>
    );
  if (warnings.length === 0) return null;
  return (
    <section aria-label={tr('dispatch.rejection.aria')} className="rounded-xl border border-border-strong bg-surface-main p-3">
      <h2 className="text-xs font-bold text-orange-800">{tr('dispatch.rejection.title', { count: warnings.length })}</h2>
      <p className="mt-1 text-xs text-orange-900/80">
        {tr('dispatch.rejection.intro')}
      </p>
      {isError && fulfilledTimeStamp && (
        <p className="mt-1 text-xs text-amber-700">
          {tr('dispatch.rejection.staleData', { time: new Date(fulfilledTimeStamp).toLocaleTimeString('vi-VN') })}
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
