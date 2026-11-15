'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import { MapPinned, Plus, Pencil, Trash2, User, Phone, X, Check, Star, Locate } from 'lucide-react';
import { LocationInput } from '@/components/ui/LocationInput';
import { MapAddressPicker } from '@/components/ui/MapAddressPicker';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import {
  useGetSavedAddressesQuery,
  useCreateSavedAddressMutation,
  useUpdateSavedAddressMutation,
  useDeleteSavedAddressMutation,
  useSetDefaultSavedAddressMutation,
  type SavedAddress,
  type SavedAddressRequest,
} from '@/store/api/savedAddressApi';
import { tr } from '@/i18n/runtime';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

const emptyDraft = (): SavedAddressRequest & { center: [number, number] | null } => ({
  label: '',
  recipientName: '',
  recipientPhone: '',
  address: '',
  latitude: 0,
  longitude: 0,
  center: null,
});

interface AddressFormProps {
  initial?: SavedAddress;
  onCancel: () => void;
  onSubmit: (data: SavedAddressRequest) => Promise<void>;
  isSubmitting: boolean;
}

function AddressForm({ initial, onCancel, onSubmit, isSubmitting }: AddressFormProps) {
  const [draft, setDraft] = useState(() => {
    const base = emptyDraft();
    if (!initial) return base;
    return {
      ...base,
      label: initial.label || '',
      recipientName: initial.recipientName,
      recipientPhone: initial.recipientPhone,
      address: initial.address,
      latitude: initial.latitude,
      longitude: initial.longitude,
      center: [initial.longitude, initial.latitude] as [number, number],
    };
  });
  const [isLocating, setIsLocating] = useState(false);
  const [forceAddress, setForceAddress] = useState<string | undefined>(undefined);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error(tr('account.addressBook.noGeolocation'));
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(async (position) => {
      const { latitude: lat, longitude: lng } = position.coords;
      try {
        const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${MAPBOX_TOKEN}&language=vi`);
        const data = await res.json();
        if (data.features && data.features.length > 0) {
          const feature = data.features[0];
          setDraft((p) => ({ ...p, address: feature.place_name, center: [lng, lat] }));
          setForceAddress(feature.place_name);
        } else {
          toast.error(tr('account.addressBook.reverseFailed'));
        }
      } catch (error) {
        console.error('Error reverse geocoding:', error);
        toast.error(tr('account.addressBook.reverseError'));
      } finally {
        setIsLocating(false);
      }
    }, (error) => {
      setIsLocating(false);
      toast.error(tr('account.addressBook.geoFailed', { error: error.message }));
    }, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000,
    });
  };

  const handleSave = async () => {
    if (!draft.center) {
      toast.error(tr('account.addressBook.pickSuggestion'));
      return;
    }
    if (!draft.recipientName.trim() || !draft.recipientPhone.trim()) {
      toast.error(tr('account.addressBook.contactRequired'));
      return;
    }
    await onSubmit({
      label: draft.label?.trim() || undefined,
      recipientName: draft.recipientName.trim(),
      recipientPhone: draft.recipientPhone.trim(),
      address: draft.address.trim(),
      latitude: draft.center[1],
      longitude: draft.center[0],
    });
  };

  return (
    <div className="rounded-xl border border-primary-blue/30 bg-blue-50/40 p-4 flex flex-col gap-3 animate-in fade-in slide-in-from-top-1 duration-200">
      <Input
        placeholder={tr('account.addressBook.labelPlaceholder')}
        value={draft.label}
        onChange={(e) => setDraft((p) => ({ ...p, label: e.target.value }))}
      />
      <div className="rounded-lg border border-border-strong/50 bg-surface-main px-4 py-3">
        <LocationInput
          id="saved-address-input"
          dotBgClass="bg-blue-100"
          dotColorClass="bg-blue-600"
          hoverTextClass="group-hover:text-primary-blue"
          placeholder={tr('account.addressBook.searchPlaceholder')}
          initialValue={initial?.address}
          externalValue={forceAddress}
          rightIcon={
            <button
              type="button"
              disabled={isLocating}
              onClick={(e) => { e.preventDefault(); handleGetCurrentLocation(); }}
              className={`p-1 transition-colors rounded ${isLocating ? 'text-slate-400 bg-white cursor-not-allowed' : 'hover:text-primary-blue hover:bg-slate-100 bg-white text-blue-500'}`}
              title={tr('account.addressBook.useCurrent')}
            >
              {isLocating ? <div className="w-4 h-4 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div> : <Locate size={16} />}
            </button>
          }
          onSelectLocation={(location) => {
            if (location?.center) {
              setDraft((p) => ({ ...p, address: location.place_name, center: location.center }));
            } else {
              setDraft((p) => ({ ...p, center: null }));
            }
          }}
        />
      </div>
      <MapAddressPicker
        center={draft.center}
        onPick={(result) => setDraft((p) => ({ ...p, address: result.place_name, center: result.center }))}
      />
      <div className="grid grid-cols-2 gap-3">
        <Input
          leftAddon={<User size={16} />}
          placeholder={tr('account.addressBook.contactName')}
          value={draft.recipientName}
          onChange={(e) => setDraft((p) => ({ ...p, recipientName: e.target.value }))}
        />
        <Input
          leftAddon={<Phone size={16} />}
          placeholder={tr('account.addressBook.phone')}
          value={draft.recipientPhone}
          onChange={(e) => setDraft((p) => ({ ...p, recipientPhone: e.target.value }))}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" onClick={handleSave} disabled={isSubmitting}>
          {isSubmitting ? tr('common.state.saving') : tr('account.addressBook.save')}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={isSubmitting}>
          {tr('common.actions.cancel')}
        </Button>
      </div>
    </div>
  );
}

export function SavedAddressBookCard() {
  const { data: addresses = [], isLoading } = useGetSavedAddressesQuery();
  const [createSavedAddress, { isLoading: isCreating }] = useCreateSavedAddressMutation();
  const [updateSavedAddress, { isLoading: isUpdating }] = useUpdateSavedAddressMutation();
  const [deleteSavedAddress] = useDeleteSavedAddressMutation();
  const [setDefaultSavedAddress] = useSetDefaultSavedAddressMutation();

  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [settingDefaultId, setSettingDefaultId] = useState<string | null>(null);

  const handleCreate = async (data: SavedAddressRequest) => {
    try {
      await createSavedAddress(data).unwrap();
      toast.success(tr('account.addressBook.saved'));
      setIsAdding(false);
    } catch (error: any) {
      toast.error(error?.data?.message || tr('account.addressBook.saveFailed'));
    }
  };

  const handleUpdate = async (id: string, data: SavedAddressRequest) => {
    try {
      await updateSavedAddress({ id, ...data }).unwrap();
      toast.success(tr('account.addressBook.updated'));
      setEditingId(null);
    } catch (error: any) {
      toast.error(error?.data?.message || tr('account.addressBook.updateFailed'));
    }
  };

  const handleSetDefault = async (id: string) => {
    setSettingDefaultId(id);
    try {
      await setDefaultSavedAddress(id).unwrap();
      toast.success(tr('account.addressBook.defaultSet'));
    } catch (error: any) {
      toast.error(error?.data?.message || tr('account.addressBook.defaultFailed'));
    } finally {
      setSettingDefaultId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await deleteSavedAddress(id).unwrap();
      toast.success(tr('account.addressBook.deleted'));
    } catch (error: any) {
      toast.error(error?.data?.message || tr('account.addressBook.deleteFailed'));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="bg-surface-main rounded-2xl border border-border-strong/60 p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center flex-shrink-0">
            <MapPinned size={18} className="text-slate-body" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-muted">{tr('account.addressBook.title')}</p>
            <p className="text-sm text-slate-heading mt-0.5">{tr('account.addressBook.subtitle')}</p>
            <p className="text-xs text-slate-muted mt-0.5">
              {tr.rich('account.addressBook.defaultNote', { mark: (chunks) => <span className="font-semibold text-amber-600">{chunks}</span> })}
            </p>
          </div>
        </div>
        {!isAdding && (
          <button
            type="button"
            onClick={() => {
              setEditingId(null);
              setIsAdding(true);
            }}
            className="flex-shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-primary-blue hover:bg-slate-100 px-3 py-2 rounded-lg transition-colors"
          >
            <Plus size={14} /> {tr('account.addressBook.add')}
          </button>
        )}
      </div>

      {isAdding && (
        <div className="mt-4">
          <AddressForm onCancel={() => setIsAdding(false)} onSubmit={handleCreate} isSubmitting={isCreating} />
        </div>
      )}

      <div className="mt-4 flex flex-col gap-2">
        {isLoading ? (
          <p className="text-sm text-slate-muted py-4 text-center">{tr('common.state.loading')}</p>
        ) : addresses.length === 0 && !isAdding ? (
          <p className="text-sm text-slate-muted py-4 text-center">{tr('account.addressBook.empty')}</p>
        ) : (
          addresses.map((addr) =>
            editingId === addr.id ? (
              <AddressForm
                key={addr.id}
                initial={addr}
                onCancel={() => setEditingId(null)}
                onSubmit={(data) => handleUpdate(addr.id, data)}
                isSubmitting={isUpdating}
              />
            ) : (
              <div
                key={addr.id}
                className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 transition-colors ${
                  addr.isDefault ? 'border-slate-200 bg-white' : 'border-border-strong/50 hover:border-primary-blue/40'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {addr.label && <p className="text-sm font-bold text-slate-heading">{addr.label}</p>}
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                        <Star size={11} className="fill-amber-500 text-amber-500" /> {tr('account.addressBook.default')}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-body truncate">{addr.address}</p>
                  <p className="text-xs text-slate-muted mt-1">
                    {addr.recipientName} · {addr.recipientPhone}
                  </p>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {!addr.isDefault && (
                    <button
                      type="button"
                      onClick={() => handleSetDefault(addr.id)}
                      disabled={settingDefaultId === addr.id}
                      className="p-2 rounded-lg text-slate-muted hover:text-amber-500 hover:bg-slate-50 transition-colors border border-slate-200"
                      title={tr('account.addressBook.setDefault')}
                    >
                      <Star size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsAdding(false);
                      setEditingId(addr.id);
                    }}
                    className="p-2 rounded-lg text-slate-muted hover:text-primary-blue hover:bg-slate-100 transition-colors"
                    title={tr('common.actions.edit')}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(addr.id)}
                    disabled={deletingId === addr.id}
                    className="p-2 rounded-lg text-slate-muted hover:text-red-500 hover:bg-slate-50 transition-colors border border-slate-200"
                    title={tr('common.actions.delete')}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            ),
          )
        )}
      </div>
    </div>
  );
}
