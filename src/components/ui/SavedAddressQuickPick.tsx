'use client';

import React, { useState } from 'react';
import { BookmarkCheck } from 'lucide-react';
import { useGetSavedAddressesQuery, type SavedAddress } from '@/store/api/savedAddressApi';
import { tr } from '@/i18n/runtime';

interface SavedAddressQuickPickProps {
  onSelect: (address: SavedAddress) => void;
  title?: string;
}

export function SavedAddressQuickPick({ onSelect, title = tr('ui.addressPick.title') }: SavedAddressQuickPickProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { data: addresses = [], isFetching } = useGetSavedAddressesQuery(undefined, { skip: !isOpen });

  return (
    <div className="relative">
      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          setIsOpen((prev) => !prev);
        }}
        className="p-1 text-slate-muted hover:text-primary-blue transition-colors rounded"
        title={title}
      >
        <BookmarkCheck size={16} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 top-full mt-2 w-72 max-h-80 overflow-y-auto rounded-xl border border-border-strong/60 bg-white shadow-lg z-50 no-scrollbar">
            <div className="px-4 py-2.5 border-b border-border-strong/40">
              <span className="text-xs font-semibold text-slate-heading">{tr('ui.addressPick.addressBook')}</span>
            </div>
            {isFetching ? (
              <div className="px-4 py-6 text-center text-sm text-slate-muted">{tr('common.state.loading')}</div>
            ) : addresses.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-slate-muted">
                {tr('ui.addressPick.empty')}
              </div>
            ) : (
              <ul className="divide-y divide-border-strong/30">
                {addresses.map((addr) => (
                  <li key={addr.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(addr);
                        setIsOpen(false);
                      }}
                      className="w-full text-left px-4 py-2.5 hover:bg-blue-50 transition-colors"
                    >
                      {addr.label && <p className="text-sm font-semibold text-slate-heading">{addr.label}</p>}
                      <p className="text-xs text-slate-body truncate">{addr.address}</p>
                      <p className="text-xs text-slate-muted mt-0.5">
                        {addr.recipientName} · {addr.recipientPhone}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
}
