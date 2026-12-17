'use client';

import React, { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { X } from 'lucide-react';
import { PageLayout } from '../../../components/layout/PageLayout';
import { ClaimBadge } from '../../../components/claims/ClaimBadge';
import { ClaimDetailPanel } from '../../../components/claims/ClaimDetailPanel';
import { ReportMissingDialog } from '../../../components/claims/ReportMissingDialog';
import { EvidencePhotoPicker } from '../../../components/claims/EvidencePhotoPicker';
import {
  dismissClaim,
  fetchClaim,
  fetchMyClaims,
  fetchOrderForClaim,
  replyClaim,
  type ParcelClaim,
} from '../../../lib/parcelClaims';
import { formatVnd } from '../../../lib/money';
import { tr, dateLocale } from '@/i18n/runtime';

export default function BusinessClaimsPage() {
  const [claims, setClaims] = useState<ParcelClaim[] | null>(null);
  const [selected, setSelected] = useState<ParcelClaim | null>(null);

  const load = useCallback(() => {
    fetchMyClaims().then(setClaims).catch((error) => {
      toast.error(error.message);
      setClaims([]);
    });
  }, []);

  useEffect(() => {
    load();
    const id = new URLSearchParams(window.location.search).get('id');
    if (id) fetchClaim(id).then(setSelected).catch(() => undefined);
  }, [load]);

  return (
    <PageLayout variant="business" title={tr('claims.listTitle')} description={tr('claims.listDescription')}>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">{tr('claims.col.code')}</th>
              <th className="px-4 py-3">{tr('claims.col.order')}</th>
              <th className="px-4 py-3">{tr('claims.col.source')}</th>
              <th className="px-4 py-3 text-right">{tr('claims.col.units')}</th>
              <th className="px-4 py-3 text-right">{tr('claims.col.amount')}</th>
              <th className="px-4 py-3 text-right">{tr('claims.col.approved')}</th>
              <th className="px-4 py-3">{tr('claims.col.status')}</th>
              <th className="px-4 py-3">{tr('claims.col.createdAt')}</th>
            </tr>
          </thead>
          <tbody>
            {claims?.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                  {tr('claims.empty')}
                </td>
              </tr>
            )}
            {claims?.map((claim) => (
              <tr
                key={claim.id}
                className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
                onClick={() => fetchClaim(claim.id).then(setSelected).catch((e) => toast.error(e.message))}
              >
                <td className="px-4 py-3 font-semibold text-slate-900">{claim.claimCode}</td>
                <td className="px-4 py-3">{claim.orderCode}</td>
                <td className="px-4 py-3 text-slate-600">{tr(`claims.source.${claim.source}`)}</td>
                <td className="px-4 py-3 text-right">{claim.units.length}</td>
                <td className="px-4 py-3 text-right">{formatVnd(claim.requestedAmount ?? 0)}</td>
                <td className="px-4 py-3 text-right">
                  {claim.approvedAmount != null ? formatVnd(claim.approvedAmount) : '—'}
                </td>
                <td className="px-4 py-3">
                  <ClaimBadge status={claim.status} />
                </td>
                <td className="px-4 py-3 text-slate-500">
                  {new Date(claim.createdAt).toLocaleString(dateLocale, { hour12: false })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selected && (
        <ClaimModal
          claim={selected}
          onClose={() => setSelected(null)}
          onChanged={(claim) => {
            setSelected(claim);
            load();
          }}
        />
      )}
    </PageLayout>
  );
}

function ClaimModal({
  claim,
  onClose,
  onChanged,
}: {
  claim: ParcelClaim;
  onClose: () => void;
  onChanged: (claim: ParcelClaim) => void;
}) {
  const [note, setNote] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  // Đổi key để làm trống ô chọn ảnh sau khi gửi bổ sung.
  const [pickerKey, setPickerKey] = useState(0);
  const [busy, setBusy] = useState(false);
  // Báo của người nhận: DN chọn kiện thiếu (mở hồ sơ thật) hoặc bỏ qua.
  const [confirmOrder, setConfirmOrder] = useState<any>(null);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-scrim p-4 backdrop-blur-sm" onMouseDown={onClose}>
      <section
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-xl font-bold text-slate-900">{tr('claims.detailTitle', { code: claim.claimCode })}</h2>
          <button type="button" onClick={onClose} aria-label={tr('claims.close')} className="rounded-lg p-1 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <ClaimDetailPanel claim={claim}>
          {claim.status === 'AWAITING_BUSINESS' && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              <p className="font-semibold">{tr('claims.recipientPendingHere')}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-xl bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      setConfirmOrder(await fetchOrderForClaim(claim.orderId));
                    } catch (error: any) {
                      toast.error(error.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {tr('claims.confirmRecipient')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="rounded-xl px-4 py-2 font-semibold hover:bg-amber-100 disabled:opacity-50"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      onChanged(await dismissClaim(claim.id));
                    } catch (error: any) {
                      toast.error(error.message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {tr('claims.dismiss')}
                </button>
              </div>
            </section>
          )}
          {claim.status === 'NEED_INFO' && (
            <section className="rounded-xl border border-orange-200 bg-orange-50 p-4">
              <h3 className="text-sm font-bold text-orange-800">{tr('claims.reply')}</h3>
              <textarea
                className="mt-2 w-full rounded-xl border border-orange-200 bg-white p-3 text-sm"
                rows={3}
                value={note}
                placeholder={tr('claims.replyPlaceholder')}
                onChange={(event) => setNote(event.target.value)}
              />
              <p className="mt-3 text-sm font-semibold text-orange-800">{tr('claims.evidence')}</p>
              <div className="mt-1">
                <EvidencePhotoPicker key={pickerKey} disabled={busy} onChange={setEvidence} onUploadingChange={setUploading} />
              </div>
              <button
                type="button"
                disabled={busy || uploading || !note.trim()}
                className="mt-2 rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                onClick={async () => {
                  setBusy(true);
                  try {
                    onChanged(await replyClaim(claim.id, note.trim(), evidence));
                    setNote('');
                    setEvidence([]);
                    setPickerKey((value) => value + 1);
                  } catch (error: any) {
                    toast.error(error.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {tr('claims.sendReply')}
              </button>
            </section>
          )}
        </ClaimDetailPanel>
      </section>
      {confirmOrder && (
        // Bấm nền của hộp chọn kiện chỉ đóng hộp đó, không đóng luôn hồ sơ bên dưới.
        <div onMouseDown={(event) => event.stopPropagation()}>
        <ReportMissingDialog
          order={confirmOrder}
          onClose={() => setConfirmOrder(null)}
          onCreated={(created) => {
            setConfirmOrder(null);
            onChanged(created);
          }}
        />
        </div>
      )}
    </div>
  );
}
