'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { API_CONFIG } from '@/config/api';

interface UseRealTimeServicesOptions {
  activeOrder: any;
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
export function useRealTimeServices({
  activeOrder,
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

  const activeOrderRef = useRef(activeOrder);
  activeOrderRef.current = activeOrder;

  // ─── Connection 1 & 2: location-service + dispatcher-service ────────────────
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
    });
    locationSocket.on('connect_error', (error) => {
      console.error('[WS] Location socket connection failed:', error.message);
    });

    locationSocket.onAny((eventName: string, data: any) => {
      if (eventName.startsWith('driverLocation:')) {
        onDriverLocationRef.current(data);
      }
    });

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

  // ─── Connection 3: order-service STOMP ──────────────────────────────────────
  useEffect(() => {
    if (!activeOrder || ['DELIVERED', 'CANCELLED'].includes(activeOrder.status)) return;

    // Read JWT from localStorage (same pattern as baseApi.ts)
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_CONFIG.gatewayUrl}${API_CONFIG.orderSocketPath}`),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      onConnect: () => {
        console.log(`[WS] STOMP connected. Subscribing to order ${activeOrder.id}`);
        client.subscribe(
          `/topic/orders/${activeOrder.id}`,
          (message) => {
            const data = JSON.parse(message.body);
            if (data?.orderId) onOrderStatusChangedRef.current(data.orderId, data.status || '');
          },
          // Pass token as subscription header too for extra security
          token ? { Authorization: `Bearer ${token}` } : {}
        );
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
  }, [activeOrder?.id, activeOrder?.status]);
}
