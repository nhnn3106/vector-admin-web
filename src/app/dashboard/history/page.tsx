'use client';

import React, { useEffect, useState } from 'react';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import { Search, Filter, Eye, Clock, Truck, CheckCircle, XCircle, FileText, MapPin, Package, DollarSign, X, Ban, Star } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { OrderProgressDetails } from '@/components/ui/OrderProgressDetails';
import { authFetch } from '@/lib/authFetch';
import { DriverRatingPanel } from '../../../components/rating/DriverRatingPanel';
import { StarRating } from '../../../components/rating/StarRating';
import {
  DriverRating,
  fetchRatingsForOrders,
  getRatableDriverIds,
  indexRatings,
  isRatableOrder,
  ratingKey,
} from '../../../lib/membership';

// Đơn ở các trạng thái này chưa giao xong nên vẫn huỷ được — khớp đúng logic
// phía OrderServiceImpl.cancelOrder (chặn DELIVERED/CANCELED, còn RETURNING/
// RETURNED tuy kỹ thuật gọi được nhưng không còn ý nghĩa nên cũng ẩn nút).
// DELAYED (đơn có sự cố nhẹ giữa đường — kẹt xe, hỏng xe...) cũng huỷ được
// bình thường, backend không chặn (chỉ chặn khi chính shipment unit bị đánh
// dấu DELAYED do 1 stop FAILED, không phải khi order.status = DELAYED do báo
// sự cố qua /api/v1/incidents) — thiếu DELAYED ở đây là sót, không phải chủ ý.
const CANCELLABLE_STATUSES = new Set([
  'CREATED', 'PARTIALLY_ASSIGNED', 'ASSIGNED', 'PICKING_UP',
  'PARTIALLY_PICKED_UP', 'PICKED_UP', 'PARTIALLY_IN_TRANSIT', 'IN_TRANSIT',
  'DELAYED',
]);

// Map order statuses to display formatting
// Khoá phải khớp enum OrderStatus của order-service: CANCELED một chữ L, và
// không có PENDING/ACCEPTED/COMPLETED — các khoá đó không bao giờ khớp nên đơn
// rơi về nhãn xám mặc định hiển thị nguyên trạng thái tiếng Anh.
const STATUS_CONFIG: Record<string, { bg: string, text: string, icon: any, label: string }> = {
  'CREATED': { bg: 'bg-blue-100', text: 'text-blue-700', icon: Clock, label: 'Mới tạo' },
  'PARTIALLY_ASSIGNED': { bg: 'bg-cyan-100', text: 'text-cyan-700', icon: Truck, label: 'Phân tài xế một phần' },
  'ASSIGNED': { bg: 'bg-cyan-100', text: 'text-cyan-700', icon: Truck, label: 'Đã phân tài xế' },
  'PICKING_UP': { bg: 'bg-orange-100', text: 'text-orange-700', icon: Truck, label: 'Đang lấy hàng' },
  'PARTIALLY_PICKED_UP': { bg: 'bg-orange-100', text: 'text-orange-700', icon: Truck, label: 'Đã lấy một phần' },
  'PICKED_UP': { bg: 'bg-orange-100', text: 'text-orange-700', icon: Truck, label: 'Đã lấy hàng' },
  'PARTIALLY_IN_TRANSIT': { bg: 'bg-purple-100', text: 'text-purple-700', icon: Truck, label: 'Một phần đang giao' },
  'IN_TRANSIT': { bg: 'bg-purple-100', text: 'text-purple-700', icon: Truck, label: 'Đang giao' },
  'PARTIALLY_DELIVERED': { bg: 'bg-green-100', text: 'text-green-700', icon: CheckCircle, label: 'Đã giao một phần' },
  'DELIVERED': { bg: 'bg-green-100', text: 'text-green-700', icon: CheckCircle, label: 'Đã giao' },
  'DELAYED': { bg: 'bg-yellow-100', text: 'text-yellow-700', icon: Clock, label: 'Chậm trễ' },
  'RETURNING': { bg: 'bg-amber-100', text: 'text-amber-700', icon: Truck, label: 'Đang hoàn hàng' },
  'RETURNED': { bg: 'bg-amber-100', text: 'text-amber-700', icon: XCircle, label: 'Đã hoàn hàng' },
  'CANCELED': { bg: 'bg-red-100', text: 'text-red-700', icon: XCircle, label: 'Đã hủy' },
};

const PAGE_SIZE = 20;

// Nhóm trạng thái cho bộ lọc — doanh nghiệp quan tâm "đơn đang chạy / đã xong /
// bị huỷ", không cần phân biệt 14 trạng thái kỹ thuật của order-service.
type StatusGroupKey = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'RETURN' | 'CANCELED';
const STATUS_GROUPS: Record<StatusGroupKey, { label: string; statuses: string[] }> = {
  ALL: { label: 'Tất cả', statuses: [] },
  ACTIVE: {
    label: 'Đang xử lý',
    statuses: [
      'CREATED', 'PARTIALLY_ASSIGNED', 'ASSIGNED', 'PICKING_UP', 'PARTIALLY_PICKED_UP',
      'PICKED_UP', 'PARTIALLY_IN_TRANSIT', 'IN_TRANSIT', 'PARTIALLY_DELIVERED', 'DELAYED',
    ],
  },
  DELIVERED: { label: 'Đã giao', statuses: ['DELIVERED'] },
  RETURN: { label: 'Hoàn hàng', statuses: ['RETURNING', 'RETURNED'] },
  CANCELED: { label: 'Đã huỷ', statuses: ['CANCELED'] },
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
  const [driverNamesById, setDriverNamesById] = useState<Record<string, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<any>(null);
  const [isDetailLoading, setIsDetailLoading] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelReasonCode, setCancelReasonCode] = useState('');
  const [cancelReasonNote, setCancelReasonNote] = useState('');
  const [cancelIdempotencyKey, setCancelIdempotencyKey] = useState('');
  const [cancelResult, setCancelResult] = useState<any>(null);

  const openCancelDialog = (order: any) => {
    setCancelTarget(order);
    setCancelReasonCode('');
    setCancelReasonNote('');
    setCancelIdempotencyKey(crypto.randomUUID());
    setCancelResult(null);
  };
  const [ratings, setRatings] = useState<Record<string, DriverRating>>({});
  const [ratingTarget, setRatingTarget] = useState<any>(null);

  const [keywordInput, setKeywordInput] = useState('');
  const [keyword, setKeyword] = useState('');
  const [statusGroup, setStatusGroup] = useState<StatusGroupKey>('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(0);
  const [pageInfo, setPageInfo] = useState({ totalPages: 0, totalElements: 0 });
  const customerId = userProfileData?.data?.id;
  const activeFilterCount = (statusGroup !== 'ALL' ? 1 : 0) + (fromDate ? 1 : 0) + (toDate ? 1 : 0);

  // Đổi điều kiện lọc thì quay về trang đầu ngay trong cùng lần cập nhật — reset
  // bằng effect riêng sẽ bắn thêm một request thừa với số trang cũ.
  const withPageReset = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(0);
  };
  const changeStatusGroup = withPageReset(setStatusGroup);
  const changeFromDate = withPageReset(setFromDate);
  const changeToDate = withPageReset(setToDate);

  // Gõ tới đâu gọi API tới đó sẽ bắn một request mỗi phím — chờ người dùng ngừng gõ.
  useEffect(() => {
    const next = keywordInput.trim();
    if (next === keyword) return;
    const timer = window.setTimeout(() => {
      setKeyword(next);
      setPage(0);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [keywordInput, keyword]);

  useEffect(() => {
    if (!customerId) return;
    let isCurrent = true;
    authFetch('/api/v1/drivers')
      .then(async (driversResponse) => {
        if (!driversResponse.ok || !isCurrent) return;
        const driversResult = await driversResponse.json();
        const drivers = Array.isArray(driversResult)
          ? driversResult
          : Array.isArray(driversResult.data)
            ? driversResult.data
            : Array.isArray(driversResult.data?.content)
              ? driversResult.data.content
              : [];
        setDriverNamesById(Object.fromEntries(
          drivers.map((driver: any) => [driver.id, driver.fullName || `Tài xế ${driver.id.slice(0, 8)}`]),
        ));
      })
      .catch((error) => console.error('Failed to fetch drivers:', error));
    return () => {
      isCurrent = false;
    };
  }, [customerId]);

  useEffect(() => {
    if (!customerId) {
      if (userProfileData !== undefined) setIsLoading(false);
      return;
    }
    let isCurrent = true;
    const fetchOrders = async () => {
      setIsLoading(true);
      try {
        // includeHistories: backend gắn timeline theo lô, thay cho việc gọi
        // /orders/{id} cho từng đơn chỉ để biết tài xế nào từng nhận đơn.
        const params = new URLSearchParams({
          customerId,
          page: String(page),
          size: String(PAGE_SIZE),
          includeHistories: 'true',
        });
        if (keyword) params.set('keyword', keyword);
        STATUS_GROUPS[statusGroup].statuses.forEach((status) => params.append('statuses', status));
        if (fromDate) params.set('fromDate', fromDate);
        if (toDate) params.set('toDate', toDate);

        const res = await authFetch(`/api/v1/orders?${params.toString()}`);
        const result = await res.json().catch(() => null);
        if (!isCurrent) return;
        if (!res.ok) {
          throw new Error(result?.message || 'Không tải được danh sách đơn hàng.');
        }
        const content = result?.data?.content || [];
        setOrders(content);
        setPageInfo({
          totalPages: result?.data?.totalPages ?? 0,
          totalElements: result?.data?.totalElements ?? content.length,
        });
        const deliveredIds = content
          .filter((order: any) => isRatableOrder(order))
          .map((order: any) => order.id);
        fetchRatingsForOrders(deliveredIds)
          .then((list) => {
            if (isCurrent) setRatings((prev) => ({ ...prev, ...indexRatings(list) }));
          })
          .catch((error) => console.error('Failed to fetch ratings:', error));
      } catch (error: any) {
        console.error('Failed to fetch orders:', error);
        if (isCurrent) toast.error(error.message || 'Không tải được danh sách đơn hàng.');
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };
    void fetchOrders();
    return () => {
      isCurrent = false;
    };
  }, [customerId, userProfileData, page, keyword, statusGroup, fromDate, toDate]);

  const resetFilters = () => {
    setStatusGroup('ALL');
    setFromDate('');
    setToDate('');
    setPage(0);
  };

  useEffect(() => {
    const orderId = selectedOrder?.id;
    if (!orderId) return;

    let isCurrent = true;
    let firstLoad = true;
    setIsDetailLoading(true);
    const refreshOrder = async () => {
      try {
        const response = await authFetch(`/api/v1/orders/${orderId}`);
        const result = await response.json();
        if (isCurrent && result?.data) {
          setSelectedOrder((current: any) => current?.id === orderId ? result.data : current);
        }
      } catch (error) {
        console.error('Failed to load order detail:', error);
      } finally {
        if (isCurrent && firstLoad) setIsDetailLoading(false);
        firstLoad = false;
      }
    };

    void refreshOrder();
    const timer = window.setInterval(() => void refreshOrder(), 10_000);
    return () => {
      isCurrent = false;
      window.clearInterval(timer);
    };
  }, [selectedOrder?.id]);

  const openOrderDetails = (order: any) => {
    setSelectedOrder(order);
  };

  const handleRatingSaved = (rating: DriverRating) => {
    setRatings((prev) => ({ ...prev, [ratingKey(rating.orderId, rating.driverId)]: rating }));
  };

  /** Sao trung bình của các tài xế đã được chấm trên đơn; null khi chưa chấm ai. */
  const orderRatingSummary = (order: any) => {
    const driverIds = getRatableDriverIds(order);
    const rated = driverIds
      .map((driverId) => ratings[ratingKey(order.id, driverId)])
      .filter(Boolean) as DriverRating[];
    if (rated.length === 0) return null;
    return {
      stars: Math.round(rated.reduce((sum, rating) => sum + rating.stars, 0) / rated.length),
      complete: rated.length === driverIds.length,
    };
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || !cancelReasonCode) return;
    setIsCancelling(true);
    try {
      const res = await authFetch(`/api/v1/orders/${cancelTarget.id}/cancel`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': cancelIdempotencyKey,
        },
        body: JSON.stringify({
          reasonCode: cancelReasonCode,
          reasonNote: cancelReasonNote,
        }),
      });
      const result = await res.json().catch(() => null);
      if (!res.ok) {
        if (res.status === 409) {
          throw new Error('Đã có một yêu cầu hủy khác đang được xử lý với thông tin khác. Vui lòng làm mới trang.');
        }
        throw new Error(result?.message || 'Không thể huỷ đơn hàng.');
      }
      const updatedOrder = result?.data?.order;
      if (updatedOrder) {
        setOrders((prev) => prev.map((o) => (o.id === cancelTarget.id ? { ...o, ...updatedOrder } : o)));
        setSelectedOrder((prev: any) => (prev?.id === cancelTarget.id ? { ...prev, ...updatedOrder } : prev));
      }
      setCancelResult(result?.data);
      toast.success(`Đã xử lý yêu cầu huỷ đơn ${cancelTarget.orderCode}.`);
    } catch (error: any) {
      toast.error(error.message || 'Không thể huỷ đơn hàng.');
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    // pt-20: chừa chỗ cho ví + chuông cố định ở góc phải trên (DashboardLayout),
    // nếu không chúng che mất nút Lọc.
    <div className="h-full bg-surface-background p-6 pt-20 overflow-y-auto no-scrollbar w-full">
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
                type="search"
                value={keywordInput}
                onChange={(event) => setKeywordInput(event.target.value)}
                placeholder="Mã đơn, người nhận, SĐT, địa chỉ..."
                aria-label="Tìm đơn hàng"
                className="pl-10 pr-4 py-2 border border-border-strong rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition-all w-full md:w-72"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((value) => !value)}
              aria-expanded={showFilters}
              className={`flex items-center gap-2 px-4 py-2 border rounded-xl transition-colors text-sm font-medium ${
                showFilters || activeFilterCount > 0
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-border-strong text-slate-heading hover:bg-slate-50'
              }`}
            >
              <Filter className="w-4 h-4" />
              Lọc
              {activeFilterCount > 0 && (
                <span className="rounded-full bg-primary-600 px-1.5 text-xs font-semibold text-white">{activeFilterCount}</span>
              )}
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="bg-surface-main rounded-2xl border border-border-strong/50 shadow-sm p-4 flex flex-col gap-4 lg:flex-row lg:items-end">
            <div className="flex-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-muted mb-2">Trạng thái</p>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(STATUS_GROUPS) as StatusGroupKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => changeStatusGroup(key)}
                    aria-pressed={statusGroup === key}
                    className={`rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                      statusGroup === key
                        ? 'bg-primary-600 text-white'
                        : 'bg-slate-100 text-slate-body hover:bg-slate-200'
                    }`}
                  >
                    {STATUS_GROUPS[key].label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-muted">
                Từ ngày
                <input
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => changeFromDate(event.target.value)}
                  className="mt-2 block rounded-xl border border-border-strong px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-heading focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </label>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-muted">
                Đến ngày
                <input
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => changeToDate(event.target.value)}
                  className="mt-2 block rounded-xl border border-border-strong px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-heading focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </label>
              <button
                type="button"
                onClick={resetFilters}
                disabled={activeFilterCount === 0}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-body hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent"
              >
                Xoá bộ lọc
              </button>
            </div>
          </div>
        )}

        {/* Table Section */}
        <div className="bg-surface-main rounded-2xl border border-border-strong/50 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[950px]">
              <thead>
                <tr className="border-b border-border-strong/50 bg-slate-50/50">
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Mã Đơn</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Ngày Tạo</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Tuyến Đường</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Cước Phí</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Trạng Thái</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted uppercase tracking-wider">Tài xế nhận đơn</th>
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
                      <td className="px-6 py-5"><div className="h-6 bg-slate-200 rounded-full w-32"></div></td>
                      <td className="px-6 py-5 text-right"><div className="h-8 bg-slate-200 rounded-lg w-24 inline-block"></div></td>
                    </tr>
                  ))
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-slate-muted">
                      <div className="flex flex-col items-center justify-center">
                        <FileText className="w-12 h-12 text-slate-300 mb-4" />
                        {keyword || activeFilterCount > 0 ? (
                          <>
                            <p className="text-lg font-medium text-slate-heading">Không tìm thấy đơn phù hợp</p>
                            <p className="mt-1">Thử từ khoá khác hoặc bỏ bớt điều kiện lọc.</p>
                          </>
                        ) : (
                          <>
                            <p className="text-lg font-medium text-slate-heading">Chưa có đơn hàng nào</p>
                            <p className="mt-1">Doanh nghiệp của bạn chưa tạo đơn hàng vận chuyển nào.</p>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => {
                    const statusConfig = STATUS_CONFIG[order.status] || { bg: 'bg-gray-100', text: 'text-gray-700', icon: Clock, label: order.status };
                    const StatusIcon = statusConfig.icon;
                    // order.driverId là tài xế ĐANG giữ đơn hiện tại; các id khác trong
                    // histories là tài xế trước đó đã bàn giao (thường do tai nạn — xem
                    // FleetEventListener#handleAccidentConfirmed) — phải tách hai nhóm
                    // này ra, nếu không doanh nghiệp thấy nhiều tên tài xế lẫn lộn không
                    // rõ ai đang phụ trách đơn.
                    const historyDriverIds = [...new Set(
                      (order.histories || []).map((history: any) => history.driverId).filter(Boolean),
                    )] as string[];
                    const previousDriverIds = historyDriverIds.filter((id) => id !== order.driverId);
                    const assignedDriverIds = order.driverId
                      ? [order.driverId, ...previousDriverIds]
                      : previousDriverIds;
                    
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
                              <span
                                className={`truncate ${order.contact?.senderLabel ? 'font-semibold text-slate-heading' : 'text-slate-body'}`}
                                title={order.contact?.senderAddress}
                              >
                                {order.contact?.senderLabel || order.contact?.senderAddress || 'N/A'}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 truncate">
                              <div className="w-2 h-2 rounded-full bg-orange-500 shrink-0" />
                              <span
                                className={`truncate ${order.contact?.receiverLabel ? 'font-semibold text-slate-heading' : 'text-slate-body'}`}
                                title={order.contact?.receiverAddress}
                              >
                                {order.contact?.receiverLabel || order.contact?.receiverAddress || 'N/A'}
                              </span>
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
                          {isRatableOrder(order) && getRatableDriverIds(order).length > 0 && (() => {
                            const summary = orderRatingSummary(order);
                            return summary ? (
                              <div className="mt-1.5 flex items-center gap-1.5">
                                <StarRating value={summary.stars} size="sm" />
                                {!summary.complete && <span className="text-[11px] text-slate-muted">chưa đủ</span>}
                              </div>
                            ) : (
                              <p className="mt-1.5 text-[11px] font-medium text-amber-600">Chưa đánh giá</p>
                            );
                          })()}
                        </td>
                        <td className="px-6 py-4">
                          {assignedDriverIds.length ? (
                            <div className="flex flex-wrap gap-1.5">
                              {assignedDriverIds.map((driverId) => {
                                const isPrevious = driverId !== order.driverId;
                                return (
                                  <span
                                    key={driverId}
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                      isPrevious ? 'bg-slate-100 text-slate-500' : 'bg-cyan-50 text-cyan-700'
                                    }`}
                                    title={isPrevious ? `${driverId} — đã bàn giao đơn, không còn phụ trách` : driverId}
                                  >
                                    <Truck className="h-3.5 w-3.5" />
                                    {driverNamesById[driverId] || `Tài xế ${driverId.slice(0, 8)}`}
                                    {isPrevious ? ' (đã bàn giao)' : ''}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-sm text-slate-muted">Chưa phân tài xế</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              onClick={() => openOrderDetails(order)}
                              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-primary-600 bg-primary-50 rounded-xl hover:bg-primary-100 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                              Chi tiết
                            </button>
                            {isRatableOrder(order) && getRatableDriverIds(order).length > 0 && (
                              <button
                                onClick={() => setRatingTarget(order)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-amber-700 bg-amber-50 rounded-xl hover:bg-amber-100 transition-colors"
                              >
                                <Star className="w-4 h-4" />
                                Đánh giá
                              </button>
                            )}
                            {CANCELLABLE_STATUSES.has(order.status) && (
                              <button
                                onClick={() => openCancelDialog(order)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 rounded-xl hover:bg-red-100 transition-colors"
                              >
                                <Ban className="w-4 h-4" />
                                Huỷ đơn
                              </button>
                            )}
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
                Hiển thị{' '}
                <span className="font-medium text-slate-heading">
                  {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + orders.length}
                </span>{' '}
                trên <span className="font-medium text-slate-heading">{pageInfo.totalElements}</span> đơn hàng
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  disabled={page === 0}
                  className="px-3 py-1.5 rounded-lg border border-border-strong text-sm text-slate-heading bg-white hover:bg-slate-50 disabled:opacity-50 disabled:hover:bg-white"
                >
                  Trước
                </button>
                <span className="text-sm text-slate-muted tabular-nums">
                  {page + 1}/{Math.max(pageInfo.totalPages, 1)}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((current) => current + 1)}
                  disabled={page + 1 >= pageInfo.totalPages}
                  className="px-3 py-1.5 rounded-lg border border-border-strong text-sm text-slate-heading bg-white hover:bg-slate-50 disabled:opacity-50 disabled:hover:bg-white"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Details Modal Overlay */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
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
            <div className="p-6 overflow-y-auto no-scrollbar flex flex-col gap-6">
              {isDetailLoading && (
                <p className="text-sm text-slate-muted">Đang tải tiến trình đơn hàng...</p>
              )}
              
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
                    {selectedOrder.contact?.senderLabel && (
                      <p className="font-bold text-slate-heading">{selectedOrder.contact.senderLabel}</p>
                    )}
                    <p className="font-medium text-slate-heading">{selectedOrder.contact?.senderName} <span className="text-slate-muted font-normal">• {selectedOrder.contact?.senderPhone}</span></p>
                    <p className="text-sm text-slate-body mt-1">{selectedOrder.contact?.senderAddress}</p>
                  </div>
                  
                  {/* Dropoff */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-white border-[4px] border-orange-500 shadow-sm" />
                    <p className="text-xs font-semibold text-orange-600 uppercase tracking-wider mb-1">Điểm giao hàng</p>
                    {selectedOrder.contact?.receiverLabel && (
                      <p className="font-bold text-slate-heading">{selectedOrder.contact.receiverLabel}</p>
                    )}
                    <p className="font-medium text-slate-heading">{selectedOrder.contact?.receiverName} <span className="text-slate-muted font-normal">• {selectedOrder.contact?.receiverPhone}</span></p>
                    <p className="text-sm text-slate-body mt-1">{selectedOrder.contact?.receiverAddress}</p>
                  </div>
                </div>
              </div>

              <OrderProgressDetails
                order={selectedOrder}
              />

              {isRatableOrder(selectedOrder) && getRatableDriverIds(selectedOrder).length > 0 && (
                <div className="bg-amber-50/40 rounded-2xl p-5 border border-amber-200/60">
                  <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                    <Star className="w-5 h-5 fill-amber-400 text-amber-400" /> Đánh giá tài xế
                  </h3>
                  <DriverRatingPanel
                    order={selectedOrder}
                    ratings={ratings}
                    driverNames={driverNamesById}
                    onSaved={handleRatingSaved}
                    compact
                  />
                </div>
              )}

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
                    {selectedOrder.paymentMethod === 'COD' && (
                      <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                        <span className="text-slate-muted">Thu hộ (COD)</span>
                        <span className="font-medium text-slate-heading">
                          {VND_FORMATTER.format((selectedOrder.items || []).reduce(
                            (sum: number, item: any) => sum + (Number(item.declaredValue) || 0) * (Number(item.quantity) || 0), 0,
                          ))}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between items-center pt-1">
                      <span className="font-medium text-slate-heading">Cước vận chuyển</span>
                      <span className="text-lg font-bold text-primary-600">{selectedOrder.shippingFee ? VND_FORMATTER.format(selectedOrder.shippingFee) : '---'}</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {CANCELLABLE_STATUSES.has(selectedOrder.status) && (
              <div className="px-6 py-4 border-t border-border-strong bg-slate-50/50 flex justify-end">
                <button
                  onClick={() => openCancelDialog(selectedOrder)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-600 bg-red-50 rounded-xl hover:bg-red-100 transition-colors"
                >
                  <Ban className="w-4 h-4" />
                  Huỷ đơn hàng này
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rating Modal */}
      {ratingTarget && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={() => setRatingTarget(null)}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="rating-dialog-title"
            className="w-full max-w-lg rounded-2xl border border-white/70 bg-surface-background p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)]"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-600">Đánh giá tài xế</p>
                <h2 id="rating-dialog-title" className="mt-2 text-lg font-bold tracking-tight text-slate-900">
                  Đơn {ratingTarget.orderCode}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRatingTarget(null)}
                aria-label="Đóng"
                className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-5">
              <DriverRatingPanel
                order={ratingTarget}
                ratings={ratings}
                driverNames={driverNamesById}
                onSaved={handleRatingSaved}
              />
            </div>
          </section>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {cancelTarget && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/35 px-4 backdrop-blur-sm"
          role="presentation"
          onMouseDown={() => {
            if (!isCancelling && !cancelResult) setCancelTarget(null);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            className="w-full max-w-md rounded-2xl border border-white/70 bg-white p-6 shadow-[0_24px_60px_-20px_rgba(15,23,42,0.38)] max-h-[90vh] overflow-y-auto no-scrollbar"
            onMouseDown={(event) => event.stopPropagation()}
          >
            {cancelResult ? (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">Kết quả xử lý</p>
                <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
                  Phản hồi từ hệ thống
                </h2>
                
                <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-border-strong text-sm text-slate-800 space-y-3">
                  <div>
                    <span className="font-semibold">Trạng thái: </span>
                    <span className="font-medium text-blue-700">{cancelResult.finalAction}</span>
                  </div>
                  <div>
                    <span className="font-semibold">Chi tiết: </span>
                    {cancelResult.finalAction === 'CANCELED' && "Đơn/hạng mục đã được hủy."}
                    {cancelResult.finalAction === 'RETURNING' && "Hàng đã được lấy. Hệ thống đã chuyển sang quy trình hoàn hàng."}
                    {cancelResult.finalAction === 'MIXED' && "Đơn hàng có nhiều kiện với trạng thái khác nhau."}
                    {cancelResult.finalAction === 'NO_CHANGE' && "Yêu cầu không làm thay đổi trạng thái hiện tại của đơn hàng."}
                  </div>
                  {(cancelResult.feeAmount > 0 || cancelResult.driverCompensationAmount > 0) && (
                    <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-slate-200">
                      <div>
                        <span className="text-slate-500 text-xs">Phí huỷ</span>
                        <p className="font-semibold">{cancelResult.feeAmount} {cancelResult.currency}</p>
                      </div>
                      <div>
                        <span className="text-slate-500 text-xs">Bồi thường TX</span>
                        <p className="font-semibold">{cancelResult.driverCompensationAmount} {cancelResult.currency}</p>
                      </div>
                    </div>
                  )}
                  {cancelResult.finalAction === 'MIXED' && cancelResult.decisions?.length > 0 && (
                    <div className="mt-3 space-y-2">
                      <p className="font-semibold text-xs text-slate-500 uppercase">Chi tiết từng kiện</p>
                      {cancelResult.decisions.map((d: any, idx: number) => (
                        <div key={idx} className="bg-white p-2 rounded border border-slate-200 text-xs">
                          <div>Kiện ID: <span className="font-mono text-[10px] text-slate-500">{d.shipmentUnitId}</span></div>
                          <div className="font-medium text-slate-700 mt-1">{d.stage === 'AFTER_PICKUP' ? 'Hoàn hàng (RETURNING)' : 'Đã hủy (CANCELED)'}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-6 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setCancelResult(null);
                      setCancelTarget(null);
                    }}
                    className="rounded-xl px-4 py-2 text-sm font-semibold text-white bg-slate-800 hover:bg-slate-700 transition-all"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-red-600">Huỷ đơn hàng</p>
                <h2 className="mt-2 text-lg font-bold tracking-tight text-slate-900">
                  Huỷ đơn {cancelTarget.orderCode}?
                </h2>
                
                {['PICKED_UP', 'IN_TRANSIT', 'PARTIALLY_IN_TRANSIT'].includes(cancelTarget.status) && (
                  <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg text-amber-800 text-sm font-medium">
                    Hàng có thể đã được lấy; yêu cầu hủy có thể chuyển thành hoàn hàng.
                  </div>
                )}

                <div className="mt-4 space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Lý do huỷ <span className="text-red-500">*</span></label>
                    <select
                      value={cancelReasonCode}
                      onChange={(e) => setCancelReasonCode(e.target.value)}
                      className="w-full rounded-xl border border-border-strong px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                    >
                      <option value="" disabled>Chọn lý do</option>
                      <option value="CUSTOMER_CHANGED_MIND">Khách hàng đổi ý</option>
                      <option value="RECIPIENT_UNAVAILABLE">Người nhận không có mặt</option>
                      <option value="RECIPIENT_REFUSED">Người nhận từ chối nhận hàng</option>
                      <option value="WRONG_ADDRESS">Sai địa chỉ</option>
                      <option value="MERCHANT_REQUEST">Doanh nghiệp yêu cầu</option>
                      <option value="DAMAGED_GOODS">Hàng hoá bị hỏng</option>
                      <option value="OTHER">Lý do khác</option>
                    </select>
                  </div>
                  
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Ghi chú thêm (Tùy chọn)</label>
                    <textarea
                      value={cancelReasonNote}
                      onChange={(e) => setCancelReasonNote(e.target.value)}
                      placeholder="Nhập thêm thông tin chi tiết..."
                      rows={2}
                      className="w-full rounded-xl border border-border-strong px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 resize-none"
                    />
                  </div>
                </div>

                <div className="mt-6 flex justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setCancelTarget(null)}
                    disabled={isCancelling}
                    className="rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 transition-all duration-200 hover:bg-slate-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Đóng
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmCancel}
                    disabled={isCancelling || !cancelReasonCode}
                    className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:bg-red-700 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isCancelling ? 'Đang xử lý...' : 'Xác nhận huỷ đơn'}
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
