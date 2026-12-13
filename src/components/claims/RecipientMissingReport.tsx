'use client';

import React, { useState } from 'react';
import { PackageX } from 'lucide-react';
import { tr } from '@/i18n/runtime';
import { reportMissingAsRecipient } from '../../lib/parcelClaims';

const REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Người nhận báo nhận thiếu kiện trên trang tra cứu công khai (Q1: chỉ báo cho
 * doanh nghiệp, DN xác nhận mới thành hồ sơ). Cần 4 số cuối SĐT người nhận.
 */
export function RecipientMissingReport({
  token,
  deliveredAt,
  packageCount,
}: {
  token: string;
  deliveredAt: string | null;
  packageCount: number;
}) {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [received, setReceived] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  if (!deliveredAt || now - new Date(deliveredAt).getTime() > REPORT_WINDOW_MS) return null;

  if (sent) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
        {tr('claims.recipientSent')}
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-border-strong bg-surface-main p-5 shadow-sm">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex w-full items-center gap-3 text-left"
        >
          <PackageX className="h-5 w-5 text-red-500" />
          <span className="flex-1">
            <span className="block text-sm font-semibold text-slate-heading">{tr('claims.recipientTitle')}</span>
            <span className="block text-xs text-slate-muted">{tr('claims.recipientHint')}</span>
          </span>
        </button>
      ) : (
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError(null);
            try {
              await reportMissingAsRecipient(token, phone.trim(), received === '' ? null : Number(received), description.trim());
              setSent(true);
            } catch (e: any) {
              setError(e.message || tr('claims.failed'));
            } finally {
              setBusy(false);
            }
          }}
        >
          <h2 className="text-sm font-semibold text-slate-heading">{tr('claims.recipientTitle')}</h2>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-slate-body">
              {tr('claims.phoneLast4')}
              <input
                inputMode="numeric"
                maxLength={4}
                pattern="\d{4}"
                required
                value={phone}
                onChange={(event) => setPhone(event.target.value.replace(/\D/g, ''))}
                className="mt-1 w-full rounded-xl border border-border-strong px-3 py-2 text-sm"
              />
            </label>
            <label className="text-xs text-slate-body">
              {tr('claims.receivedCount')}
              <input
                type="number"
                min={0}
                max={Math.max(packageCount - 1, 0)}
                required
                value={received}
                onChange={(event) => setReceived(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border-strong px-3 py-2 text-sm"
              />
            </label>
          </div>
          <textarea
            rows={2}
            value={description}
            placeholder={tr('claims.describePlaceholder')}
            onChange={(event) => setDescription(event.target.value)}
            className="w-full rounded-xl border border-border-strong px-3 py-2 text-sm"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setOpen(false)} className="rounded-xl px-3 py-2 text-sm text-slate-body">
              {tr('claims.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy || phone.length !== 4}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {tr('claims.recipientSubmit')}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
