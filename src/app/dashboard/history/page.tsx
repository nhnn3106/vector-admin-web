'use client';

import { PageLayout } from '../../../components/layout/PageLayout';
import React, { useEffect, useState } from 'react';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import { Search, Filter, Eye, Clock, Truck, CheckCircle, XCircle, FileText, MapPin, Package, DollarSign, X, Ban, Star } from 'lucide-react';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { OrderProgressDetails } from '@/components/ui/OrderProgressDetails';
import { authFetch } from '@/lib/authFetch';
import { DriverRatingPanel } from '../../../components/rating/DriverRatingPanel';
import { CancelOrderDialog } from '../../../components/ui/CancelOrderDialog';
import { PendingPaymentPanel } from '../../../components/ui/PendingPaymentPanel';
import { GoodsPaidEditor } from '../../../components/ui/GoodsPaidEditor';
import { OrderClaimsSection } from '../../../components/claims/OrderClaimsSection';
import { getOrderDriverParticipants, hasDeliveredUnits, isCancellableOrder, orderCodDisplay } from '../../../lib/order';
import { StarRating } from '../../../components/rating/StarRating';
import { CopyTrackingLinkButton } from '../../../components/tracking/CopyTrackingLinkButton';
import {
  DriverRating,
  fetchRatingsForOrders,
  getRatableDriverIds,
  indexRatings,
  isRatableOrder,
  ratingKey,
} from '../../../lib/membership';
import { tr } from '@/i18n/runtime';
import { formatVnd } from '@/lib/money';

// Map order statuses to display formatting
// Khoá phải khớp enum OrderStatus của order-service: CANCELED một chữ L, và
// không có PENDING/ACCEPTED/COMPLETED — các khoá đó không bao giờ khớp nên đơn
// rơi về nhãn xám mặc định hiển thị nguyên trạng thái tiếng Anh.
const STATUS_CONFIG: Record<string, { bg: string, text: string, icon: any, label: string }> = {
  // Đơn trả bằng ví đang chờ giữ tiền cước (order-service PAYMENT_PENDING).
  'PAYMENT_PENDING': { bg: 'bg-slate-100', text: 'text-slate-700', icon: Clock, label: tr('enums.orderStatus.PAYMENT_PENDING') },
  'CREATED': { bg: 'bg-white border border-slate-200', text: 'text-blue-700', icon: Clock, label: tr('enums.orderStatus.CREATED') },
  'PARTIALLY_ASSIGNED': { bg: 'bg-white border border-slate-200', text: 'text-cyan-700', icon: Truck, label: tr('enums.orderStatus.PARTIALLY_ASSIGNED') },
  'ASSIGNED': { bg: 'bg-white border border-slate-200', text: 'text-cyan-700', icon: Truck, label: tr('enums.orderStatus.ASSIGNED') },
  'PICKING_UP': { bg: 'bg-white border border-slate-200', text: 'text-orange-700', icon: Truck, label: tr('enums.orderStatus.PICKING_UP') },
  'PARTIALLY_PICKED_UP': { bg: 'bg-white border border-slate-200', text: 'text-orange-700', icon: Truck, label: tr('enums.orderStatus.PARTIALLY_PICKED_UP') },
  'PICKED_UP': { bg: 'bg-white border border-slate-200', text: 'text-orange-700', icon: Truck, label: tr('enums.orderStatus.PICKED_UP') },
  'PARTIALLY_IN_TRANSIT': { bg: 'bg-white border border-slate-200', text: 'text-purple-700', icon: Truck, label: tr('enums.orderStatus.PARTIALLY_IN_TRANSIT') },
  'IN_TRANSIT': { bg: 'bg-white border border-slate-200', text: 'text-purple-700', icon: Truck, label: tr('enums.orderStatus.IN_TRANSIT') },
  'PARTIALLY_DELIVERED': { bg: 'bg-white border border-slate-200', text: 'text-green-700', icon: CheckCircle, label: tr('enums.orderStatus.PARTIALLY_DELIVERED') },
  'DELIVERED': { bg: 'bg-white border border-slate-200', text: 'text-green-700', icon: CheckCircle, label: tr('enums.orderStatus.DELIVERED') },
  'DELAYED': { bg: 'bg-white border border-slate-200', text: 'text-yellow-700', icon: Clock, label: tr('enums.orderStatus.DELAYED') },
  'RETURNING': { bg: 'bg-white border border-slate-200', text: 'text-amber-700', icon: Truck, label: tr('enums.orderStatus.RETURNING') },
  'RETURNED': { bg: 'bg-white border border-slate-200', text: 'text-amber-700', icon: XCircle, label: tr('enums.orderStatus.RETURNED') },
  'CANCELED': { bg: 'bg-white border border-slate-200', text: 'text-red-700', icon: XCircle, label: tr('enums.orderStatus.CANCELED') },
};

const PAGE_SIZE = 20;

// Nhóm trạng thái cho bộ lọc — doanh nghiệp quan tâm "đơn đang chạy / đã xong /
// bị huỷ", không cần phân biệt 14 trạng thái kỹ thuật của order-service.
type StatusGroupKey = 'ALL' | 'ACTIVE' | 'DELIVERED' | 'RETURN' | 'CANCELED';
const STATUS_GROUPS: Record<StatusGroupKey, { label: string; statuses: string[] }> = {
  ALL: { label: tr('common.all'), statuses: [] },
  ACTIVE: {
    label: tr('bizReports.status.inProgress'),
    statuses: [
      'CREATED', 'PARTIALLY_ASSIGNED', 'ASSIGNED', 'PICKING_UP', 'PARTIALLY_PICKED_UP',
      'PICKED_UP', 'PARTIALLY_IN_TRANSIT', 'IN_TRANSIT', 'PARTIALLY_DELIVERED', 'DELAYED',
    ],
  },
  DELIVERED: { label: tr('enums.orderStatus.DELIVERED'), statuses: ['DELIVERED'] },
  RETURN: { label: tr('lib.revenue.group.RETURNED'), statuses: ['RETURNING', 'RETURNED'] },
  CANCELED: { label: tr('enums.orderStatus.CANCELED'), statuses: ['CANCELED'] },
};

const VND_FORMATTER = { format: formatVnd };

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
          drivers.map((driver: any) => [driver.id, driver.fullName || tr('bizHistory.driverFallback', { id: driver.id.slice(0, 8) })]),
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
          throw new Error(result?.message || tr('bizHistory.loadFailed'));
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
        if (isCurrent) toast.error(error.message || tr('bizHistory.loadFailed'));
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

  const handlePendingPaymentUpdated = (updated: any) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
    setSelectedOrder((prev: any) => (prev?.id === updated.id ? { ...prev, ...updated } : prev));
  };

  const handleOrderCancelled = (updated: any) => {
    if (!cancelTarget || !updated) return;
    setOrders((prev) => prev.map((o) => (o.id === cancelTarget.id ? { ...o, ...updated } : o)));
    setSelectedOrder((prev: any) => (prev?.id === cancelTarget.id ? { ...prev, ...updated } : prev));
  };

  return (
    // pt-20 của PageLayout chừa chỗ cho ví + chuông cố định ở góc phải trên.
    <PageLayout
      variant="business"
      title={tr('bizHistory.title')}
      description={tr('bizHistory.description')}
      contentClassName="space-y-6"
      actions={
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-muted" />
            <input
              type="search"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder={tr('bizHistory.searchPlaceholder')}
              aria-label={tr('bizHistory.searchAria')}
              className="pl-10 pr-4 py-2 border border-border-strong rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 transition w-full md:w-72"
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
            {tr('bizHistory.filter')}
            {activeFilterCount > 0 && (
              <span className="rounded-full bg-primary-600 px-1.5 text-xs font-semibold text-white">{activeFilterCount}</span>
            )}
          </button>
        </div>
      }
    >

        {showFilters && (
          <div className="bg-surface-main rounded-2xl border border-border-strong/50 shadow-sm p-4 flex flex-col gap-4 lg:flex-row lg:items-end">
            <div className="flex-1">
              <p className="text-xs font-semibold text-slate-muted mb-2">{tr('adminPromotions.col.status')}</p>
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
              <label className="text-xs font-semibold text-slate-muted">
                {tr('bizReports.fromDate')}
                <input
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => changeFromDate(event.target.value)}
                  className="mt-2 block rounded-xl border border-border-strong px-3 py-2 text-sm font-normal normal-case tracking-normal text-slate-heading focus:outline-none focus:ring-2 focus:ring-primary-500/20"
                />
              </label>
              <label className="text-xs font-semibold text-slate-muted">
                {tr('bizReports.toDate')}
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
                {tr('bizHistory.clearFilters')}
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
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted">{tr('bizHistory.col.code')}</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted">{tr('adminUsers.col.created')}</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted">{tr('bizHistory.col.route')}</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted">{tr('bizHistory.col.fee')}</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted">{tr('adminPromotions.col.status')}</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted">{tr('bizHistory.col.driver')}</th>
                  <th className="px-6 py-4 text-xs font-semibold text-slate-muted text-right">{tr('common.actionsCol')}</th>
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
                            <p className="text-lg font-medium text-slate-heading">{tr('bizHistory.noMatchTitle')}</p>
                            <p className="mt-1">{tr('bizHistory.noMatchBody')}</p>
                          </>
                        ) : (
                          <>
                            <p className="text-lg font-medium text-slate-heading">{tr('bizHistory.emptyTitle')}</p>
                            <p className="mt-1">{tr('bizHistory.emptyBody')}</p>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => {
                    const statusConfig = STATUS_CONFIG[order.status] || { bg: 'bg-gray-100', text: 'text-gray-700', icon: Clock, label: order.status };
                    const StatusIcon = statusConfig.icon;
                    const driverParticipants = getOrderDriverParticipants(order);
                    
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
                                {!summary.complete && <span className="text-[11px] text-slate-muted">{tr('bizHistory.incomplete')}</span>}
                              </div>
                            ) : (
                              <p className="mt-1.5 text-xs font-medium text-amber-600">{tr('bizHistory.notRated')}</p>
                            );
                          })()}
                        </td>
                        <td className="px-6 py-4">
                          {driverParticipants.length ? (
                            <div className="flex flex-wrap gap-1.5">
                              {driverParticipants.map(({ driverId, isActive }) => {
                                return (
                                  <span
                                    key={driverId}
                                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${
                                      isActive ? 'bg-white text-cyan-700 border border-slate-200' : 'bg-slate-100 text-slate-500'
                                    }`}
                                    title={isActive ? tr('bizHistory.activeDriver', { id: driverId }) : tr('bizHistory.pastDriver', { id: driverId })}
                                  >
                                    <Truck className="h-3.5 w-3.5" />
                                    {driverNamesById[driverId] || tr('bizHistory.driverFallback', { id: driverId.slice(0, 8) })}
                                    {isActive ? '' : tr('bizHistory.pastSuffix')}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-sm text-slate-muted">{tr('bizHistory.unassigned')}</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              onClick={() => openOrderDetails(order)}
                              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-primary-600 bg-primary-50 rounded-xl hover:bg-primary-100 transition-colors"
                            >
                              <Eye className="w-4 h-4" />
                              {tr('adminUsers.col.detail')}
                            </button>
                            <CopyTrackingLinkButton orderId={order.id} orderCode={order.orderCode} />
                            {isRatableOrder(order) && getRatableDriverIds(order).length > 0 && (
                              <button
                                onClick={() => setRatingTarget(order)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-amber-700 bg-white rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
                              >
                                <Star className="w-4 h-4" />
                                {tr('bizHistory.rate')}
                              </button>
                            )}
                            {order.status === 'PAYMENT_PENDING' && (
                              <button
                                onClick={() => openOrderDetails(order)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-amber-800 bg-white rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
                              >
                                <DollarSign className="w-4 h-4" />
                                {tr('bizHistory.pay')}
                              </button>
                            )}
                            {isCancellableOrder(order) && (
                              <button
                                onClick={() => setCancelTarget(order)}
                                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-red-700 bg-white rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
                              >
                                <Ban className="w-4 h-4" />
                                {hasDeliveredUnits(order) ? tr('ui.tracking.cancelPartial') : tr('ui.pendingPayment.cancelOrder')}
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
                {tr('bizHistory.showing')}{' '}
                <span className="font-medium text-slate-heading">
                  {page * PAGE_SIZE + 1}–{page * PAGE_SIZE + orders.length}
                </span>{' '}
                {tr('bizHistory.of')} <span className="font-medium text-slate-heading">{pageInfo.totalElements}</span> {tr('bizHistory.ofOrders')}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  disabled={page === 0}
                  className="px-3 py-1.5 rounded-lg border border-border-strong text-sm text-slate-heading bg-white hover:bg-slate-50 disabled:opacity-50 disabled:hover:bg-white"
                >
                  {tr('adminUsers.prev')}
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

      {/* Details Modal Overlay */}
      {selectedOrder && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-scrim backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-border-strong flex justify-between items-center bg-slate-50/50">
              <div className="flex items-center gap-3">
                <h2 className="text-xl font-bold text-slate-heading">{tr('bizHistory.detailTitle')}</h2>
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
                <p className="text-sm text-slate-muted">{tr('bizHistory.progressLoading')}</p>
              )}
              
              {/* Route Info */}
              <div className="bg-slate-50 rounded-2xl p-5 border border-border-strong/50">
                <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                  <MapPin className="w-5 h-5 text-primary-500" /> {tr('bizHistory.col.route')}
                </h3>
                <div className="relative pl-6 space-y-6">
                  {/* Vertical dashed line */}
                  <div className="absolute left-[11px] top-4 bottom-4 w-px border-l-2 border-dashed border-slate-300"></div>
                  
                  {/* Pickup */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-white border-[4px] border-blue-500 shadow-sm" />
                    <p className="text-xs font-semibold text-blue-600 mb-1">{tr('lib.agent.pickup')}</p>
                    {selectedOrder.contact?.senderLabel && (
                      <p className="font-bold text-slate-heading">{selectedOrder.contact.senderLabel}</p>
                    )}
                    <p className="font-medium text-slate-heading">{selectedOrder.contact?.senderName} <span className="text-slate-muted font-normal">• {selectedOrder.contact?.senderPhone}</span></p>
                    <p className="text-sm text-slate-body mt-1">{selectedOrder.contact?.senderAddress}</p>
                  </div>
                  
                  {/* Dropoff */}
                  <div className="relative">
                    <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-white border-[4px] border-orange-500 shadow-sm" />
                    <p className="text-xs font-semibold text-orange-600 mb-1">{tr('lib.agent.delivery')}</p>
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

              <OrderClaimsSection order={selectedOrder} />

              {isRatableOrder(selectedOrder) && getRatableDriverIds(selectedOrder).length > 0 && (
                <div className="bg-white rounded-2xl p-5 border border-slate-200">
                  <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                    <Star className="w-5 h-5 fill-amber-400 text-amber-400" /> {tr('ui.tracking.rateDriver')}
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
                    <Package className="w-5 h-5 text-indigo-500" /> {tr('bizHistory.goods')}
                  </h3>
                  <div className="space-y-3">
                    {selectedOrder.items?.map((item: any, idx: number) => (
                      <div key={idx} className="bg-white p-3 rounded-xl border border-border-strong/50 shadow-sm flex items-start gap-3">
                        <div className="w-10 h-10 rounded-lg bg-white flex items-center justify-center shrink-0 text-indigo-700 font-bold">
                          x{item.quantity}
                        </div>
                        <div>
                          <p className="font-medium text-slate-heading text-sm">{item.itemName}</p>
                          <p className="text-xs text-slate-muted mt-0.5">{item.weight} kg • {item.length}x{item.width}x{item.height} cm</p>
                          {item.goodsPaid && (
                            <span className="mt-1 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                              {tr('ui.orderDetails.goodsPaid')}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  <GoodsPaidEditor order={selectedOrder} onUpdated={handlePendingPaymentUpdated} />
                </div>

                {selectedOrder.status === 'PAYMENT_PENDING' && (
                  <PendingPaymentPanel order={selectedOrder} onUpdated={handlePendingPaymentUpdated} />
                )}

                {/* Cost Info */}
                <div className="bg-slate-50 rounded-2xl p-5 border border-border-strong/50">
                  <h3 className="font-semibold text-slate-heading flex items-center gap-2 mb-4">
                    <DollarSign className="w-5 h-5 text-green-500" /> {tr('bizHistory.payment')}
                  </h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                      <span className="text-slate-muted">{tr('bizHistory.method')}</span>
                      <span className="font-medium text-slate-heading">{selectedOrder.paymentMethod}</span>
                    </div>
                    {(() => {
                      const cod = orderCodDisplay(selectedOrder);
                      if (cod.kind === 'hidden') return null;
                      return (
                        <div className="flex justify-between items-center pb-3 border-b border-slate-200">
                          <span className="text-slate-muted">
                            {tr(cod.kind === 'collected' ? 'bizHistory.codCollected' : 'bizHistory.codDue')}
                          </span>
                          <span className="font-medium text-slate-heading">{VND_FORMATTER.format(cod.amount)}</span>
                        </div>
                      );
                    })()}
                    <div className="flex justify-between items-center pt-1">
                      <span className="font-medium text-slate-heading">{tr('bizHistory.freight')}</span>
                      <span className="text-lg font-bold text-primary-600">{selectedOrder.shippingFee ? VND_FORMATTER.format(selectedOrder.shippingFee) : '---'}</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            <div className="px-6 py-4 border-t border-border-strong bg-slate-50/50 flex flex-wrap items-center justify-between gap-3">
              {/* Doanh nghiệp tự gửi link này cho người nhận — hệ thống không tự nhắn. */}
              <CopyTrackingLinkButton orderId={selectedOrder.id} orderCode={selectedOrder.orderCode} variant="full" />
              {isCancellableOrder(selectedOrder) && (
                <button
                  onClick={() => setCancelTarget(selectedOrder)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-red-700 bg-white rounded-xl hover:bg-slate-50 transition-colors border border-slate-200"
                >
                  <Ban className="w-4 h-4" />
                  {hasDeliveredUnits(selectedOrder) ? tr('bizHistory.cancelPartial') : tr('bizHistory.cancelThis')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Rating Modal */}
      {ratingTarget && (
        <div
          className="fixed inset-0 z-[110] flex items-center justify-center bg-scrim px-4 backdrop-blur-sm"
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
                <p className="text-xs font-semibold text-amber-700">{tr('ui.tracking.rateDriver')}</p>
                <h2 id="rating-dialog-title" className="mt-2 text-lg font-bold tracking-tight text-slate-900">
                  {tr('bizHistory.order', { code: ratingTarget.orderCode })}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setRatingTarget(null)}
                aria-label={tr('common.actions.close')}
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
        <CancelOrderDialog
          order={cancelTarget}
          cancelledByUserId={userProfileData?.data?.id}
          source="trang lịch sử đơn hàng"
          onClose={() => setCancelTarget(null)}
          onCancelled={handleOrderCancelled}
        />
      )}
    </PageLayout>
  );
}
