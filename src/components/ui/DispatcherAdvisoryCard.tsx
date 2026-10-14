import React from 'react';
import type { DispatcherAdvisoryView } from '../../lib/dispatcher-advisory-demo';

/** Presentation only: the caller owns data loading and its provenance label. */
export function DispatcherAdvisoryCard({
  advisory,
  mode,
}: {
  advisory: DispatcherAdvisoryView;
  mode: 'DEMO' | 'LIVE' | 'STORED';
}) {
  const { decision, source } = advisory;

  return (
    <section aria-label={`Dispatcher Agent advisory — ${mode}`} className="rounded-xl border border-amber-300/70 bg-amber-50 p-3 text-xs space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-slate-heading">Dispatcher Agent · Advisory</h2>
        <span className="rounded-full border border-amber-300 bg-white px-2 py-0.5 text-[10px] font-bold text-amber-800">{mode}</span>
      </div>
      <p className="text-slate-body">
        {mode === 'DEMO' ? 'Fixture minh họa, không phải kết quả từ Agent live. ' : ''}
        Chỉ tham khảo; không tạo offer hoặc reservation.
      </p>
      <dl className="space-y-2 text-slate-body">
        <div>
          <dt className="font-semibold text-slate-heading">Case reference</dt>
          <dd className="font-mono break-all">{decision.caseRef}</dd>
        </div>
        <div>
          <dt className="font-semibold text-slate-heading">{source ? 'Source status' : 'Source manifest'}</dt>
          <dd className="break-words">{source ? `${source.status} · ${source.offerResolution}` : advisory.sourceManifestId ?? 'Unavailable'}</dd>
          {advisory.storedAt && <p className="mt-1">Stored: <time dateTime={advisory.storedAt}>{advisory.storedAt}</time></p>}
        </div>
        <div>
          <dt className="font-semibold text-slate-heading">Advisory reason</dt>
          <dd><span className="font-mono break-all">{decision.reason}</span><p className="mt-1">{advisory.reasonSummary}</p></dd>
        </div>
        <div>
          <dt className="font-semibold text-slate-heading">Evidence summary</dt>
          <dd>
            <ul className="list-disc pl-4 space-y-1 mt-1">
              {advisory.evidenceSummary.map((summary) => <li key={summary}>{summary}</li>)}
            </ul>
            <p className="mt-2 font-mono text-[10px] break-all">{decision.evidenceRefs.join(' · ')}</p>
          </dd>
        </div>
      </dl>
    </section>
  );
}
