'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';

interface UseRealTimeServicesOptions {
  activeOrder: any;
  onDriverLocation: (data: { driverId: string; latitude: number; longitude: number }) => void;
  onIncidentAlert: (data: any) => void;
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
  onOrderStatusChanged,
}: UseRealTimeServicesOptions) {

  // Use refs to ensure stable references inside effects
  const onDriverLocationRef = useRef(onDriverLocation);
  const onIncidentAlertRef = useRef(onIncidentAlert);
  const onOrderStatusChangedRef = useRef(onOrderStatusChanged);
  onDriverLocationRef.current = onDriverLocation;
  onIncidentAlertRef.current = onIncidentAlert;
  onOrderStatusChangedRef.current = onOrderStatusChanged;

  const activeOrderRef = useRef(activeOrder);
  activeOrderRef.current = activeOrder;

  // ─── Connection 1 & 2: location-service + dispatcher-service ────────────────
  useEffect(() => {
    // 1. Location service socket
    const locationSocket: Socket = io(
      process.env.NEXT_PUBLIC_LOCATION_SERVICE_URL || 'http://localhost:8085'
    );

    locationSocket.on('connect', () => {
      console.log('[WS] Connected to location-service');
    });

    locationSocket.onAny((eventName: string, data: any) => {
      if (eventName.startsWith('driverLocation:')) {
        onDriverLocationRef.current(data);
      }
    });

    // 2. Dispatcher service socket
    const dispatcherSocket: Socket = io(
      process.env.NEXT_PUBLIC_DISPATCHER_SERVICE_URL || 'http://localhost:8086'
    );

    dispatcherSocket.on('connect', () => {
      console.log('[WS] Connected to dispatcher-service');
    });

    dispatcherSocket.on('incidentAlert', (data: any) => {
      onIncidentAlertRef.current(data);
    });

    // Cleanup: disconnect both on unmount
    return () => {
      locationSocket.disconnect();
      dispatcherSocket.disconnect();
      console.log('[WS] Disconnected from location-service and dispatcher-service');
    };
  }, []); // mount once, no dependency needed — callbacks are via refs

  // ─── Connection 3: order-service STOMP ──────────────────────────────────────
  useEffect(() => {
    if (!activeOrder || ['DELIVERED', 'CANCELLED'].includes(activeOrder.status)) return;

    const ORDER_SERVICE_URL =
      process.env.NEXT_PUBLIC_ORDER_SERVICE_URL || 'http://localhost:8083';

    const client = new Client({
      webSocketFactory: () => new SockJS(`${ORDER_SERVICE_URL}/ws/orders`),
      beforeConnect: () => {
        const currentToken = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        if (currentToken) {
          client.connectHeaders = { Authorization: `Bearer ${currentToken}` };
        }
      },
      onConnect: () => {
        console.log(`[WS] STOMP connected. Subscribing to order ${activeOrder.id}`);
        const currentToken = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        client.subscribe(
          `/topic/orders/${activeOrder.id}`,
          (message) => {
            const data = JSON.parse(message.body);
            if (data.status && data.status !== activeOrderRef.current?.status) {
              onOrderStatusChangedRef.current(data.orderId, data.status);
            }
          },
          // Pass token as subscription header too for extra security
          currentToken ? { Authorization: `Bearer ${currentToken}` } : {}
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
