'use client';

import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { API_CONFIG } from '@/config/api';
import { getAssignedDriverIds, isTerminalOrderStatus } from '@/lib/order';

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
 *  - Connection 3 opens while there is at least one đơn chưa kết thúc và chỉ
 *    dựng lại khi tập id đơn đổi, không dựng lại theo trạng thái.
 */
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

  const liveOrders = trackedOrders.filter((order) => !isTerminalOrderStatus(order?.status));
  const liveOrdersRef = useRef(liveOrders);
  liveOrdersRef.current = liveOrders;

  // Khoá effect bằng chuỗi id, không kèm trạng thái: chính socket này là nơi
  // báo đổi trạng thái, nên khoá kèm trạng thái làm mỗi sự kiện nhận được lại
  // ngắt và dựng lại toàn bộ kết nối — mất luôn các sự kiện rơi vào khoảng hở.
  // Danh sách đơn cũng là mảng mới sau mỗi lần poll 10s nên không dùng được
  // trực tiếp làm dependency.
  const liveOrderIdsKey = liveOrders
    .map((order) => order.id)
    .filter(Boolean)
    .sort()
    .join('|');
  const assignedDriverIdsKey = getAssignedDriverIds(liveOrders).sort().join('|');

  const locationSocketRef = useRef<Socket | null>(null);
  const watchedDriverIdsRef = useRef(new Set<string>());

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
      const driverIds = getAssignedDriverIds(liveOrdersRef.current);
      for (const driverId of driverIds) {
        locationSocket.emit('watchDriver', { driverId });
      }
      // Ghi lại đúng những phòng vừa xin vào; nếu không, lần đồng bộ sau tưởng
      // đã theo dõi rồi nên bỏ qua và toạ độ không bao giờ về.
      watchedDriverIdsRef.current = new Set(driverIds);
    });

    locationSocket.on('connect_error', (error: Error) => {
      console.warn(`[WS] location-service từ chối kết nối: ${error.message}`);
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

    // Chrome đóng cứng mọi WebSocket khi trang vào bfcache (back/forward).
    // Component không unmount nên effect này không tự chạy lại — phải tự
    // bắt pageshow để nối lại, nếu không dashboard câm luôn realtime tới
    // khi user F5 thủ công. connect() là no-op nếu socket đã kết nối rồi.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        console.log('[WS] Trang phục hồi từ bfcache, kết nối lại location/dispatcher-service');
        locationSocket.connect();
        dispatcherSocket.connect();
      }
    };
    window.addEventListener('pageshow', handlePageShow);

    // Cleanup: disconnect both on unmount
    return () => {
      window.clearTimeout(connectTimer);
      window.removeEventListener('pageshow', handlePageShow);
      locationSocket.disconnect();
      dispatcherSocket.disconnect();
      // Socket mới sẽ vào lại phòng từ đầu, nên phải quên các phòng của socket cũ.
      locationSocketRef.current = null;
      watchedDriverIdsRef.current = new Set();
      console.log('[WS] Disconnected from location-service and dispatcher-service');
    };
  }, []); // mount once, no dependency needed — callbacks are via refs

  // Đơn đang theo dõi đổi tài xế thì chuyển phòng cho đúng.
  useEffect(() => {
    const socket = locationSocketRef.current;
    if (!socket) return;

    const nextDriverIds = new Set(assignedDriverIdsKey ? assignedDriverIdsKey.split('|') : []);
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
  }, [assignedDriverIdsKey]);

  // ─── Connection 3: order-service STOMP ──────────────────────────────────────
  useEffect(() => {
    const orderIds = liveOrderIdsKey ? liveOrderIdsKey.split('|') : [];
    if (!orderIds.length) return;

    // Read JWT from localStorage (same pattern as baseApi.ts)
    const token = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;

    const client = new Client({
      webSocketFactory: () => new SockJS(`${API_CONFIG.gatewayUrl}${API_CONFIG.orderSocketPath}`),
      connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
      onConnect: () => {
        console.log(`[WS] STOMP connected. Subscribing to ${orderIds.length} order(s)`);
        for (const orderId of orderIds) {
          client.subscribe(
            `/topic/orders/${orderId}`,
            (message) => {
              try {
                const data = JSON.parse(message.body);
                if (data?.orderId) onOrderStatusChangedRef.current(data.orderId, data.status || '');
              } catch {
                console.warn(`[WS] Bỏ qua message không đọc được của đơn ${orderId}`);
              }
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

    // Cũng chết theo bfcache như hai socket kia — activate() tự no-op nếu
    // client đã active nên gọi lại vô tội vạ ở đây là an toàn.
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        console.log('[WS] Trang phục hồi từ bfcache, kết nối lại STOMP order-service');
        client.activate();
      }
    };
    window.addEventListener('pageshow', handlePageShow);

    // Cleanup: deactivate when the tracked order set changes or on unmount
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      void client.deactivate();
    };
  }, [liveOrderIdsKey]);
}
