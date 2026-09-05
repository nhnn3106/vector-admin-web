'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { API_CONFIG } from '@/config/api';
import { useGetDriversCurrentLocationsQuery } from '@/store/api/locationApi';

export interface FleetLocationEntry {
  driverId: string;
  longitude: number;
  latitude: number;
  timestamp?: string;
  isStale?: boolean;
}

/**
 * Vị trí thời gian thực của một tập hợp tài xế bất kỳ (không gắn với đơn hàng
 * cụ thể nào) — dùng cho bản đồ dispatcher cần hiển thị toàn bộ xe đang active.
 *
 * Nạp snapshot qua REST trước (để có vị trí ngay khi mở trang, không phải chờ
 * lần cập nhật GPS tiếp theo), sau đó theo dõi tiếp qua socket location-service
 * giống hook useRealTimeServices của trang khách hàng.
 */
export function useFleetLocations(driverIds: string[]) {
  const idsKey = useMemo(() => [...new Set(driverIds.filter(Boolean))].sort().join('|'), [driverIds]);
  const uniqueIds = useMemo(() => (idsKey ? idsKey.split('|') : []), [idsKey]);

  const { data: snapshot } = useGetDriversCurrentLocationsQuery(
    { driverIds: uniqueIds },
    { skip: uniqueIds.length === 0, pollingInterval: 20_000 },
  );

  const [locations, setLocations] = useState<Record<string, FleetLocationEntry>>({});

  // Nạp/đồng bộ lại snapshot REST — không xoá vị trí đã có từ socket của các
  // tài xế không nằm trong snapshot lần này (vd vừa rớt tín hiệu tạm thời).
  useEffect(() => {
    if (!snapshot) return;
    setLocations((prev) => {
      const next = { ...prev };
      for (const loc of snapshot) {
        next[loc.driverId] = {
          driverId: loc.driverId,
          longitude: loc.longitude,
          latitude: loc.latitude,
          timestamp: loc.lastSeenAt,
          isStale: loc.isStale,
        };
      }
      return next;
    });
  }, [snapshot]);

  const idsRef = useRef<string[]>(uniqueIds);
  idsRef.current = uniqueIds;

  const socketRef = useRef<Socket | null>(null);
  const watchedIdsRef = useRef(new Set<string>());

  // Mở socket một lần khi mount.
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    if (!token) return;

    const socket: Socket = io(API_CONFIG.gatewayUrl, {
      path: API_CONFIG.locationSocketPath,
      auth: { token },
      transports: ['websocket'],
      autoConnect: false,
    });

    socket.on('connect', () => {
      const ids = idsRef.current;
      for (const driverId of ids) {
        socket.emit('watchDriver', { driverId });
      }
      watchedIdsRef.current = new Set(ids);
    });

    socket.on('connect_error', (error: Error) => {
      console.warn(`[WS] location-service từ chối kết nối: ${error.message}`);
    });

    socket.onAny((eventName: string, data: FleetLocationEntry) => {
      if (eventName.startsWith('driverLocation:') && data?.driverId) {
        setLocations((prev) => ({
          ...prev,
          [data.driverId]: { ...data, isStale: false },
        }));
      }
    });

    const connectTimer = window.setTimeout(() => socket.connect(), 0);
    socketRef.current = socket;

    return () => {
      window.clearTimeout(connectTimer);
      socket.disconnect();
      socketRef.current = null;
      watchedIdsRef.current = new Set();
    };
  }, []);

  // Tập tài xế cần theo dõi đổi (vd đội xe active thay đổi) thì xin/huỷ theo phòng cho đúng.
  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;

    const nextIds = new Set(uniqueIds);
    for (const driverId of watchedIdsRef.current) {
      if (!nextIds.has(driverId)) socket.emit('unwatchDriver', { driverId });
    }
    for (const driverId of nextIds) {
      if (!watchedIdsRef.current.has(driverId)) socket.emit('watchDriver', { driverId });
    }
    watchedIdsRef.current = nextIds;
  }, [idsKey, uniqueIds]);

  return locations;
}
