'use client';

import React, { useEffect, useState } from 'react';
import Map, { Marker } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';
import { tr } from '@/i18n/runtime';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';
const DEFAULT_CENTER: [number, number] = [106.6297, 10.8231]; // Trung tâm TP.HCM

interface MapAddressPickerProps {
  center: [number, number] | null;
  onPick: (result: { place_name: string; center: [number, number] }) => void;
  height?: number;
}

/**
 * Bản đồ nhỏ để chọn vị trí bằng cách nhấp trực tiếp, bổ sung cho ô tìm kiếm
 * địa chỉ dạng gõ chữ (LocationInput) — vài nơi (nhà trong hẻm, công trình
 * chưa lên Mapbox) tìm bằng chữ không ra nhưng chỉ thẳng trên bản đồ thì được.
 */
export function MapAddressPicker({ center, onPick, height = 220 }: MapAddressPickerProps) {
  const [viewState, setViewState] = useState({
    longitude: center?.[0] ?? DEFAULT_CENTER[0],
    latitude: center?.[1] ?? DEFAULT_CENTER[1],
    zoom: center ? 15 : 12,
  });
  const [isResolving, setIsResolving] = useState(false);

  // Đồng bộ khi vị trí được chọn từ ô tìm kiếm chữ thay vì từ bản đồ.
  useEffect(() => {
    if (center) {
      setViewState((prev) => ({ ...prev, longitude: center[0], latitude: center[1], zoom: Math.max(prev.zoom, 15) }));
    }
  }, [center]);

  const handleClick = async (evt: any) => {
    const { lng, lat } = evt.lngLat;
    setIsResolving(true);
    try {
      const res = await fetch(
        `https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${MAPBOX_TOKEN}&language=vi`,
      );
      const data = await res.json();
      const feature = data.features?.[0];
      onPick({ place_name: feature?.place_name || `${lat.toFixed(6)}, ${lng.toFixed(6)}`, center: [lng, lat] });
    } catch (error) {
      console.error('Reverse geocode failed', error);
      onPick({ place_name: `${lat.toFixed(6)}, ${lng.toFixed(6)}`, center: [lng, lat] });
    } finally {
      setIsResolving(false);
    }
  };

  if (!MAPBOX_TOKEN) {
    return (
      <div
        className="rounded-lg border border-dashed border-border-strong/60 bg-surface-paper flex items-center justify-center text-xs text-slate-muted text-center px-4"
        style={{ height }}
      >
        {tr('ui.mapPicker.missingToken')}
      </div>
    );
  }

  return (
    <div className="relative rounded-lg overflow-hidden border border-border-strong/50" style={{ height }}>
      <Map
        {...viewState}
        onMove={(evt: any) => setViewState(evt.viewState)}
        onClick={handleClick}
        cursor="crosshair"
        mapStyle="mapbox://styles/mapbox/streets-v12"
        mapboxAccessToken={MAPBOX_TOKEN}
        style={{ width: '100%', height: '100%' }}
      >
        {center && <Marker longitude={center[0]} latitude={center[1]} color="#0072be" /* --color-blue-600 */ />}
      </Map>
      {isResolving && (
        <div className="absolute inset-0 bg-white/70 flex items-center justify-center text-xs text-slate-body">
          {tr('ui.mapPicker.resolving')}
        </div>
      )}
      <p className="absolute bottom-1.5 left-1/2 -translate-x-1/2 text-xs bg-white/90 px-2 py-0.5 rounded-full text-slate-muted pointer-events-none shadow-sm">
        {tr('ui.mapPicker.hint')}
      </p>
    </div>
  );
}
