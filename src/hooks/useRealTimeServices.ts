'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { API_CONFIG } from '@/config/api';

interface UseRealTimeServicesOptions {
  trackedOrders: any[];
  onDriverLocation: (data: { driverId: string; latitude: number; longitude: number; timestamp?: string }) => void;
  onIncidentAlert: (data: any) => void;
  onDispatchAttention: (data: { orderIds?: string[]; reason?: string; timestamp?: string }) => void;
  onOrderStatusChanged: (orderId: string, newStatus: string) => void;
}

/**
 * Custom hook to manage all real-time WebSocket connections for the Dashboard.
 *
 * Connections managed:
 *  1. location-service  (Socket.IO) — receives driverLocation events
 *  2. dispatcher-service (Socket.IO) — receives incidentAlert events
 *  3. order-service (STOMP/SockJS)  — receives order status push events
 *
 * Lifecycle rules:
 *  - Connections 1 & 2 open on mount, close on unmount.
 *  - Connection 3 opens when activeOrder is set and not terminal (DELIVERED/CANCELLED),
 *    closes when the order reaches a terminal status or component unmounts.
 */
/**
 * Đơn hàng không mang sẵn driverId; tài xế được ghi vào timeline ở bước
 * ASSIGNED, giống cách dashboard đang đối chiếu khi nhận toạ độ.
 */
function assignedDriverIdOf(order: any): string | null {
  const assigned = order?.histories?.find((h: any) => h.status === 'ASSIGNED');
  return assigned?.driverId ?? null;
}

function assignedDriverIdsOf(orders: any[]): string[] {
  return [...new Set(orders.map(assignedDriverIdOf).filter(Boolean))] as string[];
}

export function useRealTimeServices({
  trackedOrders,
  onDriverLocation,
  onIncidentAlert,
  onDispatchAttention,
  onOrderStatusChanged,
}: UseRealTimeServicesOptions) {

  // Use refs to ensure stable references inside effects
  const onDriverLocationRef = useRef(onDriverLocation);
  const onIncidentAlertRef = useRef(onIncidentAlert);
  const onDispatchAttentionRef = useRef(onDispatchAttention);
  const onOrderStatusChangedRef = useRef(onOrderStatusChanged);
  onDriverLocationRef.current = onDriverLocation;
  onIncidentAlertRef.current = onIncidentAlert;
  onDispatchAttentionRef.current = onDispatchAttention;
  onOrderStatusChangedRef.current = onOrderStatusChanged;

  const trackedOrdersRef = useRef(trackedOrders);
  trackedOrdersRef.current = trackedOrders;
  const trackedOrderSubscriptionKey = trackedOrders
    .filter((order) => !['DELIVERED', 'CANCELLED', 'COMPLETED', 'RETURNED'].includes(order.status))
    .map((order) => `${order.id}:${order.status}`)
    .sort()
    .join('|');

  const locationSocketRef = useRef<Socket | null>(null);

  // ─── Connection 1 & 2: location-service + dispatcher-service ────────────────
  // Cả hai socket đều xác thực ngay ở bước bắt tay: thiếu token là bị từ chối.
  useEffect(() => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
    if (!token) return;
    const auth = { token };

    // 1. Location service socket
    const locationSocket: Socket = io(API_CONFIG.gatewayUrl, {
      path: API_CONFIG.locationSocketPath,
      auth,
      transports: ['websocket'],
      autoConnect: false,
    });

    locationSocket.on('connect', () => {
      console.log('[WS] Connected to location-service');
      // Gateway chỉ phát cho các phòng đã đăng ký, nên phải xin theo dõi lại
      // sau mỗi lần kết nối (kể cả khi tự kết nối lại).
      for (const driverId of assignedDriverIdsOf(trackedOrdersRef.current)) {
        locationSocket.emit('watchDriver', { driverId });
      }
    });

    locationSocket.on('connect_error', (error: Error) => {
      console.warn(`[WS] location-service từ chối kết nối: ${error.message}`);
    });
    locationSocket.on('connect_error', (error) => {
      console.error('[WS] Location socket connection failed:', error.message);
    });

    locationSocket.onAny((eventName: string, data: any) => {
      if (eventName.startsWith('driverLocation:')) {
        onDriverLocationRef.current(data);
      }
    });

    locationSocketRef.current = locationSocket;

    // 2. Dispatcher service socket
    const dispatcherSocket: Socket = io(API_CONFIG.gatewayUrl, {
      path: API_CONFIG.dispatchSocketPath,
      auth,
      transports: ['websocket'],
      autoConnect: false,
    });

    dispatcherSocket.on('connect', () => {
      console.log('[WS] Connected to dispatcher-service');
    });
    dispatcherSocket.on('connect_error', (error) => {
      console.error('[WS] Dispatcher socket connection failed:', error.message);
    });

    dispatcherSocket.on('connect_error', (error: Error) => {
      console.warn(`[WS] dispatcher-service từ chối kết nối: ${error.message}`);
    });

    dispatcherSocket.on('incidentAlert', (data: any) => {
      onIncidentAlertRef.current(data);
    });

    dispatcherSocket.on('dispatcher.manual_intervention_required', (data: any) => {
      onDispatchAttentionRef.current(data);
    });

    // React Strict Mode runs an extra setup/cleanup cycle in development.
    // Defer the handshake so the temporary setup is cleaned up before it opens
    // a WebSocket that would immediately be closed.
    const connectTimer = window.setTimeout(() => {
      locationSocket.connect();
      dispatcherSocket.connect();
    }, 0);

    // Cleanup: disconnect both on unmount
    return () => {
      window.clearTimeout(connectTimer);
      locationSocket.disconnect();
      dispatcherSocket.disconnect();
      console.log('[WS] Disconnected from location-service and dispatcher-service');
    };
  }, []); // mount once, no dependency needed — callbacks are via refs

  // Đơn đang theo dõi đổi tài xế thì chuyển phòng cho đúng.
  const watchedDriverIdsRef = useRef(new Set<string>());
  useEffect(() => {
    const socket = locationSocketRef.current;
    if (!socket) return;

    const nextDriverIds = new Set(assignedDriverIdsOf(trackedOrders));
    for (const driverId of watchedDriverIdsRef.current) {
      if (!nextDriverIds.has(driverId)) {
        socket.emit('unwatchDriver', { driverId });
      }
    }
    for (const driverId of nextDriverIds) {
      if (!watchedDriverIdsRef.current.has(driverId)) {
        socket.emit('watchDriver', { driverId });
      }
    }
    watchedDriverIdsRef.current = nextDriverIds;
  }, [trackedOrders]);

  // ─── Connection 3: order-service STOMP ──────────────────────────────────────
  useEffect(() => {
    const liveOrders = trackedOrders.filter(
      (order) => !['DELIVERED', 'CANCELLED', 'COMPLETED', 'RETURNED'].includes(order.status),
    );
    if (!liveOrders.length) return;

    // Read JWT from localStorage (same pattern as baseApi.ts)
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_CONFIG.gatewayUrl}${API_CONFIG.orderSocketPath}`),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      onConnect: () => {
        for (const order of liveOrders) {
          console.log(`[WS] STOMP connected. Subscribing to order ${order.id}`);
          client.subscribe(
            `/topic/orders/${order.id}`,
            (message) => {
              const data = JSON.parse(message.body);
              if (data?.orderId) onOrderStatusChangedRef.current(data.orderId, data.status || '');
            },
            // Pass token as subscription header too for extra security
            token ? { Authorization: `Bearer ${token}` } : {}
          );
        }
      },
      onStompError: (frame) => {
        console.error('[WS] STOMP broker error:', frame.headers['message']);
        console.error('[WS] Details:', frame.body);
      },
      onDisconnect: () => {
        console.log('[WS] STOMP disconnected from order-service');
      },
    });

    client.activate();

    // Cleanup: deactivate when order changes or reaches terminal status
    return () => {
      client.deactivate();
    };
  }, [trackedOrderSubscriptionKey]);
}
