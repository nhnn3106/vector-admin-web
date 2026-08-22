'use client';

import React, { useEffect, useState } from 'react';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import { Search, Filter, Eye, Clock, Truck, CheckCircle, XCircle, FileText, MapPin, Package, DollarSign, X } from 'lucide-react';
import Link from 'next/link';

// Map order statuses to display formatting
const STATUS_CONFIG: Record<string, { bg: string, text: string, icon: any, label: string }> = {
  'CREATED': { bg: 'bg-blue-100', text: 'text-blue-700', icon: Clock, label: 'Mới tạo' },
  'PENDING': { bg: 'bg-yellow-100', text: 'text-yellow-700', icon: Clock, label: 'Chờ xử lý' },
  'ACCEPTED': { bg: 'bg-indigo-100', text: 'text-indigo-700', icon: CheckCircle, label: 'Đã tiếp nhận' },
  'ASSIGNED': { bg: 'bg-cyan-100', text: 'text-cyan-700', icon: Truck, label: 'Đã phân tài xế' },
  'PICKING_UP': { bg: 'bg-orange-100', text: 'text-orange-700', icon: Truck, label: 'Đang lấy hàng' },
  'IN_TRANSIT': { bg: 'bg-purple-100', text: 'text-purple-700', icon: Truck, label: 'Đang giao' },
  'DELIVERED': { bg: 'bg-green-100', text: 'text-green-700', icon: CheckCircle, label: 'Đã giao' },
  'COMPLETED': { bg: 'bg-green-100', text: 'text-green-700', icon: CheckCircle, label: 'Hoàn thành' },
  'CANCELLED': { bg: 'bg-red-100', text: 'text-red-700', icon: XCircle, label: 'Đã hủy' },
};

const VND_FORMATTER = new Intl.NumberFormat('vi-VN', {
  style: 'currency',
  currency: 'VND',
});

const formatDate = (dateString: string) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
};

export default function OrderHistoryPage() {
  const { data: userProfileData } = useGetMeQuery();
  const [orders, setOrders] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  useEffect(() => {
    if (userProfileData?.data?.id) {
      const fetchOrders = async () => {
        try {
          const res = await fetch(`/api/v1/orders?customerId=${userProfileData.data.id}&size=50&sortBy=createdAt&sortDir=desc`);
          if (res.ok) {
            const result = await res.json();
            setOrders(result.data?.content || []);
          }
        } catch (error) {
          console.error("Failed to fetch orders:", error);
        } finally {
          setIsLoading(false);
        }
      };
      fetchOrders();
    } else if (userProfileData === undefined) {
      // Still loading auth
    } else {
      setIsLoading(false);
    }
  }, [userProfileData]);

  return (
    <div className="h-full bg-surface-background p-6 overflow-y-auto w-full">
      <div className="max-w-6xl mx-auto space-y-6">
        
        {/* Header Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-heading">Lịch sử đơn hàng</h1>
            <p className="text-slate-muted mt-1">Theo dõi tất cả đơn hàng vận chuyển của doanh nghiệp</p>
          </div>
          
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-muted" />
              <input 
                type="text" 
                placeholder="Tìm mã đơn hàng..." 
                className="pl-10 pr-4 py-2 border border-border-strong rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all w-full md:w-64"
              />
            </div>
            <button className="flex items-center gap-2 px-4 py-2 border border-border-strong rounded-xl text-slate-heading hover:bg-slate-50 transition-colors text-sm font-medium">
              <Filter className="w-4 h-4" />
              Lọc
            </button>
          </div>
        </div>

        {/* Table Section */}
        <div className="bg-surface-main rounded-2xl border border-border-strong/50 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[800px]">
              <thead>
                <tr className="border-b border-border-strong/50 bg-slate-50/50">
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Mã Đơn</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Ngày Tạo</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Tuyến Đường</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Cước Phí</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Trạng Thái</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider text-right">Thao Tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-strong/50">
                {isLoading ? (
                  // Skeleton Loading
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="px-6 py-5"><div className="h-4 bg-slate-200 rounded w-24"></div></td>
                      <td className="px-6 py-5"><div className="h-4 bg-slate-200 rounded w-32"></div></td>
                      <td className="px-6 py-5">
                        <div className="h-4 bg-slate-200 rounded w-48 mb-2"></div>
                        <div className="h-4 bg-slate-200 rounded w-40"></div>
                      </td>
                      <td className="px-6 py-5"><div className="h-4 bg-slate-200 rounded w-20"></div></td>
                      <td className="px-6 py-5"><div className="h-6 bg-slate-200 rounded-full w-28"></div></td>
                      <td className="px-6 py-5 text-right"><div className="h-8 bg-slate-200 rounded-lg w-24 inline-block"></div></td>
                    </tr>
                  ))
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center text-slate-muted">
                      <div className="flex flex-col items-center justify-center">
                        <FileText className="w-12 h-12 text-slate-300 mb-4" />
                        <p className="text-lg font-medium text-slate-heading">Chưa có đơn hàng nào</p>
                        <p className="mt-1">Doanh nghiệp của bạn chưa tạo đơn hàng vận chuyển nào.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => {
                    const statusConfig = STATUS_CONFIG[order.status] || { bg: 'bg-gray-100', text: 'text-gray-700', icon: Clock, label: order.status };
                    const StatusIcon = statusConfig.icon;
                    
                    return (
                      <tr key={order.id} className="hover:bg-slate-50/50 transition-colors group">
                        <td className="px-6 py-4">
                          <span className="font-semibold text-slate-heading">{order.orderCode}</span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm text-slate-body">{formatDate(order.createdAt)}</span>
                        </td>
                        <td className="px-6 py-4 max-w-xs">
                          <div className="flex flex-col gap-1.5 text-sm">
                            <div className="flex items-center gap-2 truncate">
                              <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                              <span className="truncate text-slate-body" title={order.contact?.senderAddress}>{order.contact?.senderAddress || 'N/A'}</span>
                            </div>
                            <div className="flex items-center gap-2 truncate">
                              <div className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                              <span className="truncate text-slate-body" title={order.contact?.receiverAddress}>{order.contact?.receiverAddress || 'N/A'}</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="font-medium text-slate-heading whitespace-nowrap">
                            {order.shippingFee ? VND_FORMATTER.format(order.shippingFee) : '---'}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap ${statusConfig.bg} ${statusConfig.text}`}>
                            <StatusIcon className="w-3.5 h-3.5" />
                            {statusConfig.label}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                            {['CREATED', 'ASSIGNED', 'PICKING_UP', 'IN_TRANSIT'].includes(order.status) && (
                              <Link 
                                href={`/dashboard?trackOrderId=${order.id}`}
                                className="inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-orange-600 bg-orange-50 rounded-xl hover:bg-orange-100 transition-colors"
                              >
                                <MapPin className="w-4 h-4" />
                                Lộ trình
                              </Link>
                            )}
                            <button 
                              onClick={() => setSelectedOrder(order)}
                              className="inline-flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-primary-600 bg-primary-50 rounded-xl hover:bg-primary-100 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                              Chi tiết
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          
          {/* Pagination */}
          {!isLoading && orders.length > 0 && (
            <div className="px-6 py-4 border-t border-border-strong/50 flex items-center justify-between bg-slate-50/30">
              <p className="text-sm text-slate-muted">
                Hiển thị <span className="font-medium text-slate-heading">{orders.length}</span> đơn hàng
              </p>
              <div className="flex gap-2">
                <button disabled className="px-3 py-1.5 rounded-lg border border-border-strong text-sm text-slate-muted bg-white disabled:opacity-50">Trước</button>
                <button className="px-3 py-1.5 rounded-lg border border-border-strong text-sm text-slate-heading bg-white hover:bg-slate-50">Sau</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Details Modal Overlay */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-border-strong flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-slate-heading">Chi tiết đơn hàng</h2>
                <span className="px-3 py-1 bg-slate-200 text-slate-700 rounded-lg text-sm font-semibold tracking-wide">
                  {selectedOrder.orderCode}
                </span>
              </div>
              <button 
                onClick={() => setSelectedOrder(null)}
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto custom-scrollbar flex flex-col gap-6">
              
              {/* Route Info */}
              <div className="bg-slate-50 rounded-2xl p-5 border border-border-strong/50">
                <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                  <MapPin className="w-5 h-5 text-primary-500" /> Tuyến đường
                </h3>
                <div className="relative pl-6 space-y-6">
                  {/* Vertical dashed line */}
                  <div className="absolute left-[11px] top-4 bottom-4 w-px border-l-2 border-dashed border-slate-300"></div>
                  
                  {/* Pickup */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-white border-[4px] border-blue-500 shadow-sm" />
                    <p className="text-xs font-semibold text-blue-600 uppercase tracking-wider mb-1">Điểm lấy hàng</p>
                    <p className="font-medium text-slate-heading">{selectedOrder.contact?.senderName} <span className="text-slate-muted font-normal">• {selectedOrder.contact?.senderPhone}</span></p>
                    <p className="text-sm text-slate-body mt-1">{selectedOrder.contact?.senderAddress}</p>
                  </div>
                  
                  {/* Dropoff */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-white border-[4px] border-orange-500 shadow-sm" />
                    <p className="text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">Điểm giao hàng</p>
                    <p className="font-medium text-slate-heading">{selectedOrder.contact?.receiverName} <span className="text-slate-muted font-normal">• {selectedOrder.contact?.receiverPhone}</span></p>
                    <p className="text-sm text-slate-body mt-1">{selectedOrder.contact?.receiverAddress}</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Items Info */}
                <div className="bg-slate-50 rounded-2xl p-5 border border-border-strong/50">
                  <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                    <Package className="w-5 h-5 text-indigo-500" /> Hàng hoá
                  </h3>
                  <div className="space-y-3">
                    {selectedOrder.items?.map((item: any, idx: number) => (
                      <div key={idx} className="bg-white p-3 rounded-xl border border-border-strong/50 shadow-sm flex items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-indigo-50 flex items-center justify-center shrink-0 text-indigo-600 font-bold">
                          x{item.quantity}
                        </div>
                        <div>
                          <p className="font-medium text-slate-heading text-sm">{item.itemName}</p>
                          <p className="text-xs text-slate-muted mt-0.5">{item.weight} kg • {item.length}x{item.width}x{item.height} cm</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Cost Info */}
                <div className="bg-slate-50 rounded-2xl p-5 border border-border-strong/50">
                  <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                    <DollarSign className="w-5 h-5 text-green-500" /> Thanh toán
                  </h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                      <span className="text-slate-muted">Phương thức</span>
                      <span className="font-medium text-slate-heading">{selectedOrder.paymentMethod}</span>
                    </div>
                    <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                      <span className="text-slate-muted">Thu hộ (COD)</span>
                      <span className="font-medium text-slate-heading">{selectedOrder.codAmount ? VND_FORMATTER.format(selectedOrder.codAmount) : '0 ₫'}</span>
                    </div>
                    <div className="flex justify-between items-center pt-1">
                      <span className="font-medium text-slate-heading">Cước vận chuyển</span>
                      <span className="text-lg font-bold text-primary-600">{selectedOrder.shippingFee ? VND_FORMATTER.format(selectedOrder.shippingFee) : '---'}</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
