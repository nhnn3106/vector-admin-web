'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import toast from 'react-hot-toast';
import { useGetMeQuery } from '@/features/auth/api/authApi';

export function GlobalOrderTracker() {
  const { data: userProfileData } = useGetMeQuery();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    const customerId = userProfileData?.data?.id;
    if (!customerId) return;

    const ORDER_SERVICE_URL = process.env.NEXT_PUBLIC_ORDER_SERVICE_URL || 'http://localhost:8083';

    const client = new Client({
      webSocketFactory: () => new SockJS(`${ORDER_SERVICE_URL}/ws/orders`),
      beforeConnect: () => {
        const currentToken = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        if (currentToken) {
          client.connectHeaders = { Authorization: `Bearer ${currentToken}` };
        }
      },
      onConnect: () => {
        console.log(`[WS] Global STOMP connected. Subscribing to customer ${customerId} orders`);
        const currentToken = typeof window !== 'undefined' ? localStorage.getItem('accessToken') : null;
        
        client.subscribe(
          `/topic/customers/${customerId}/orders`,
          (message) => {
            const data = JSON.parse(message.body);
            
            // Lắng nghe khi tài xế nhận đơn
            if (data.status === 'ASSIGNED') {
              // Bắn event để DashboardPage (nếu đang bật) tự động nhận diện và bật tracking
              window.dispatchEvent(new CustomEvent('OrderAcceptedEvent', { 
                detail: { orderId: data.orderId, status: data.status, driverId: data.driverId } 
              }));

              // Xử lý auto-redirect hoặc toast dựa trên route hiện tại
              if (pathname !== '/dashboard') {
                toast.success(
                  (t) => (
                    <div className="flex flex-col gap-2">
                      <p className="font-bold">Tài xế đã nhận đơn!</p>
                      <p className="text-sm">Đơn hàng {data.orderId} của bạn đã được tài xế tiếp nhận.</p>
                      <button
                        onClick={() => {
                          toast.dismiss(t.id);
                          router.push(`/dashboard?trackOrderId=${data.orderId}`);
                        }}
                        className="mt-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-semibold hover:bg-blue-700 w-fit"
                      >
                        Xem bản đồ theo dõi
                      </button>
                    </div>
                  ),
                  { duration: 8000 }
                );
              } else {
                toast.success('Tài xế đã nhận đơn hàng của bạn! Hệ thống đang cập nhật vị trí...');
              }
            }
          },
          currentToken ? { Authorization: `Bearer ${currentToken}` } : {}
        );
      },
      onStompError: (frame) => {
        console.error('[WS] Global STOMP error:', frame.headers['message']);
      },
    });

    client.activate();

    return () => {
      client.deactivate();
    };
  }, [userProfileData?.data?.id, pathname, router]);

  return null; // Component không render gì ra màn hình, chỉ chạy logic ngầm
}
