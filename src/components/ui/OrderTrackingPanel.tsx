import React from 'react';
import { Package, Truck, CheckCircle, MapPin, Copy, User, Clock, ChevronLeft, Star, Ban } from 'lucide-react';
import { OrderProgressDetails } from './OrderProgressDetails';
import { authFetch } from '@/lib/authFetch';
import { getActiveDriverIdsForOrder, getAssignedDriverIdsForOrder, hasDeliveredUnits, isAwaitingRedispatch, isCancellableOrder, isFinishedOrder } from '@/lib/order';
import { CancelOrderDialog } from './CancelOrderDialog';
import { useGetManifestSummariesByOrderQuery } from '@/store/api/dispatchApi';
import { ManifestEtaTimeline } from './ManifestEtaTimeline';
import { DriverRatingPanel } from '../rating/DriverRatingPanel';
import { OrderChatWidget } from '../chat/OrderChatWidget';
import { OrderCallButton } from '../call/OrderCallButton';
import {
  DriverRating,
  fetchRatingsForOrders,
  getRatableDriverIds,
  indexRatings,
  isRatableOrder,
  ratingKey,
} from '../../lib/membership';
import { getDriverPortraitUrl } from '../../lib/driverPortraitUrl';
import { tr } from '@/i18n/runtime';

interface DriverCardInfo {
  name: string;
  plate: string;
  /** Số để doanh nghiệp tự gọi ngoài app, song song với nút gọi thoại trong app. */
  phone: string | null;
  /** Link xem tạm thời ảnh chân dung; null nếu tài xế chưa có ảnh. */
  photoUrl: string | null;
}

interface OrderTrackingPanelProps {
  order: any;
  onBack: () => void;
  dispatchAttention?: { reason: string; timestamp?: string } | null;
  /** IAM id doanh nghiệp đang xem — ghi vào lịch sử khi huỷ. */
  currentUserId?: string;
  /** Đơn vừa đổi do thao tác trên panel (vd. huỷ kiện chưa giao). */
  onOrderUpdated?: (updated: any) => void;
}

export function OrderTrackingPanel({ order, onBack, dispatchAttention, currentUserId, onOrderUpdated }: OrderTrackingPanelProps) {
  const [showCancelDialog, setShowCancelDialog] = React.useState(false);
  // Một đơn có thể tách nhiều kiện, mỗi kiện do một tài xế khác nhau đảm nhận
  // cùng lúc — nên đây là danh sách, không còn một driverId duy nhất.
  // Chỉ tài xế còn giữ kiện chưa chốt mới liên lạc được; đơn kết thúc thì đóng hẳn.
  const isOrderFinished = isFinishedOrder(order);
  const contactableDriverIds = getActiveDriverIdsForOrder(order);
  const canContactDriver = contactableDriverIds.length > 0;
  // Tài xế cũ đang chờ bàn giao không còn đứng tên kiện nhưng vẫn giữ hàng: vẫn hiện thẻ.
  const assignedDriverIds = [...new Set([...getAssignedDriverIdsForOrder(order), ...contactableDriverIds])];
  const hasAssignedDriver = assignedDriverIds.length > 0;
  const unitOwnerIds = new Set(
    (Array.isArray(order.shipmentUnits) ? order.shipmentUnits : [])
      .map((unit: { driverId?: string }) => unit.driverId)
      .filter(Boolean),
  );
  const assignedDriverIdsKey = assignedDriverIds.join('|');
  const shipmentUnitIds = Array.isArray(order.shipmentUnits)
    ? order.shipmentUnits.map((unit: { id?: string }) => unit.id).filter(Boolean) as string[]
    : [];
  const itemNameById: Record<string, string> = Object.fromEntries(
    (Array.isArray(order.items) ? order.items : [])
      .filter((item: { id?: string; itemName?: string }) => item.id && item.itemName)
      .map((item: { id: string; itemName: string }) => [item.id, item.itemName]),
  );
  const { data: manifestSummaries = [], isSuccess: manifestSummariesLoaded } = useGetManifestSummariesByOrderQuery(
    { orderId: order.id, shipmentUnitIds },
    { skip: !order?.id },
  );
  const manifestCodes = manifestSummaries.map((manifest) => manifest.manifestCode);
  // Chưa tải xong danh sách chuyến thì coi như chưa biết, tránh nháy chữ.
  const awaitingRedispatch = isAwaitingRedispatch(order, manifestSummariesLoaded ? manifestSummaries : undefined);
  const activeManifestSummaries = manifestSummaries.filter((manifest) =>
    ['ASSIGNED', 'IN_PROGRESS'].includes(manifest.status),
  );

  // Format currency
  const formatMoney = (amount: number) => {
    if (!amount) return '0đ';
    return amount.toLocaleString('vi-VN') + 'đ';
  };

  const [driverInfoById, setDriverInfoById] = React.useState<Record<string, DriverCardInfo>>({});
  const [ratings, setRatings] = React.useState<Record<string, DriverRating>>({});
  const canRate = isRatableOrder(order) && getRatableDriverIds(order).length > 0;

  React.useEffect(() => {
    if (!canRate) {
      setRatings({});
      return;
    }
    let isCurrent = true;
    fetchRatingsForOrders([order.id])
      .then((list) => {
        if (isCurrent) setRatings(indexRatings(list));
      })
      .catch((error) => console.error('Failed to fetch ratings:', error));
    return () => {
      isCurrent = false;
    };
  }, [order.id, canRate]);

  React.useEffect(() => {
    // Chuyển sang đơn khác (hoặc đổi tập tài xế) thì phải xoá thông tin tài xế
    // cũ, nếu không panel hiển thị tài xế của đơn/kiện trước đó.
    if (!assignedDriverIds.length) {
      setDriverInfoById({});
      return;
    }

    let isCurrent = true;
    const fetchDriverAndVehicle = async (driverId: string): Promise<[string, DriverCardInfo] | null> => {
      try {
        // Fetch driver to get vehicleId
        const driverRes = await authFetch(`/api/v1/drivers/${driverId}`);
        if (!driverRes.ok) return null;

        const driverData = await driverRes.json();
        const name = driverData.fullName || tr('ui.tracking.defaultDriver');
        let plate = driverData.licenseNumber || 'N/A';

        // Ảnh chân dung: storage chỉ cấp link khi tài xế thuộc đơn của doanh nghiệp này.
        const photoPromise = driverData.avatarUrl
          ? getDriverPortraitUrl(driverId, order.id).catch(() => null)
          : Promise.resolve(null);

        if (driverData.currentVehicleId) {
          // Fetch vehicle to get plateNumber
          const vehicleRes = await authFetch(`/api/v1/vehicles/${driverData.currentVehicleId}`);
          if (vehicleRes.ok) {
            const vehicleData = await vehicleRes.json();
            plate = vehicleData.plateNumber || plate;
          }
        }

        const phone = driverData.phoneNumber?.trim() || null;

        return [driverId, { name, plate, phone, photoUrl: await photoPromise }];
      } catch (e) {
        console.error('Failed to fetch driver/vehicle info', e);
        return null;
      }
    };

    // Mỗi tài xế được gán được fetch song song, thay vì tuần tự từng người.
    Promise.all(assignedDriverIds.map(fetchDriverAndVehicle)).then((results) => {
      if (!isCurrent) return;
      const next: Record<string, DriverCardInfo> = {};
      for (const result of results) {
        if (result) next[result[0]] = result[1];
      }
      // Tài xế chưa gắn xe thì vẫn phải hiện tên, không để kẹt "Đang tải...".
      setDriverInfoById(next);
    });

    return () => {
      isCurrent = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignedDriverIdsKey]);

  // Helper to get status color and icon
  const getStatusDisplay = (status: string) => {
    switch (status) {
      case 'CREATED':
        return { text: tr('ui.tracking.status.searching'), color: 'text-blue-700', bg: 'bg-white', border: 'border-slate-200', pulse: true };
      case 'ASSIGNED':
        return { text: tr('ui.tracking.status.assigned'), color: 'text-indigo-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'PARTIALLY_ASSIGNED':
        return { text: tr('ui.tracking.status.partiallyAssigned'), color: 'text-indigo-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'PICKING_UP':
        return { text: tr('ui.tracking.status.pickingUp'), color: 'text-amber-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'PICKED_UP':
        return { text: tr('ui.tracking.status.pickedUp'), color: 'text-sky-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'PARTIALLY_PICKED_UP':
        return { text: tr('ui.tracking.status.partiallyPickedUp'), color: 'text-sky-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'IN_TRANSIT':
        return { text: tr('ui.tracking.status.inTransit'), color: 'text-orange-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'PARTIALLY_IN_TRANSIT':
        return { text: tr('ui.tracking.status.partiallyInTransit'), color: 'text-orange-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'PARTIALLY_DELIVERED':
        return { text: tr('ui.tracking.status.partiallyDelivered'), color: 'text-emerald-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      case 'DELIVERED':
        return { text: tr('ui.tracking.status.delivered'), color: 'text-emerald-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
      default:
        return { text: status || tr('ui.tracking.status.pending'), color: 'text-gray-700', bg: 'bg-white', border: 'border-slate-200', pulse: false };
    }
  };

  const statusDisplay = getStatusDisplay(order.status);
  const contact = order.contact || {};

  return (
    <div className="flex flex-col h-full bg-surface-paper animate-in slide-in-from-left duration-300">
      {/* Header */}
      <div className="bg-brand-navy text-white p-6 pb-8 rounded-br-3xl relative">
        <button 
          onClick={onBack}
          className="absolute top-4 left-4 p-2 hover:bg-white/10 rounded-full transition-colors flex items-center justify-center"
        >
          <ChevronLeft size={24} />
        </button>
        <div className="mt-6 text-center">
          <p className="text-white/70 text-sm mb-1 font-medium">{tr('ui.tracking.orderCode')}</p>
          <div className="flex items-center justify-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{order.orderCode}</h1>
            <button className="p-1.5 hover:bg-white/20 rounded-lg transition-colors group relative" title={tr('ui.tracking.copyCode')}>
              <Copy size={16} className="opacity-70 group-hover:opacity-100" />
            </button>
          </div>
          {awaitingRedispatch ? (
            <p className="mt-2 text-xs font-medium text-white/80">{tr('ui.tracking.findingNew')}</p>
          ) : manifestCodes.length > 0 && (
            <p className="mt-2 text-xs font-medium text-white/80">
              {tr('ui.tracking.trip')} <span className="font-mono font-semibold text-white">{manifestCodes[0]}</span>
              {manifestCodes.length > 1 && <span> · +{manifestCodes.length - 1}</span>}
            </p>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 flex flex-col gap-4 -mt-4 z-10">
        
        {/* Status Card with Radar Animation if CREATED */}
        <div className="bg-white rounded-xl p-5 shadow-sm border border-border-strong/40 flex flex-col items-center justify-center text-center">
          <div className="relative mb-4">
            {statusDisplay.pulse && (
              <>
                <div className="absolute inset-0 rounded-full border-4 border-blue-500/30 animate-[ping_2s_cubic-bezier(0,0,0.2,1)_infinite]"></div>
                <div className="absolute inset-0 rounded-full border-4 border-blue-500/20 animate-[ping_2.5s_cubic-bezier(0,0,0.2,1)_infinite] animation-delay-300"></div>
              </>
            )}
            <div className={`w-16 h-16 rounded-full flex items-center justify-center relative z-10 ${statusDisplay.bg} ${statusDisplay.color}`}>
              {order.status === 'CREATED' ? <Clock size={28} /> : 
               order.status === 'DELIVERED' ? <CheckCircle size={28} /> : 
               <Truck size={28} />}
            </div>
          </div>
          <h2 className={`text-lg font-bold tracking-wide ${statusDisplay.color}`}>
            {statusDisplay.text}
          </h2>
          {order.status === 'CREATED' && (
            <p className="text-sm text-slate-muted mt-2">{tr('ui.tracking.searchingNote')}</p>
          )}
          {awaitingRedispatch && (
            <p className="text-sm text-slate-muted mt-2">{tr('ui.tracking.reassignNote')}</p>
          )}
        </div>

        {canRate && (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-amber-200/70">
            <h3 className="font-bold text-slate-heading mb-1 flex items-center gap-2">
              <Star size={18} className="fill-amber-400 text-amber-400" /> {tr('ui.tracking.rateDriver')}
            </h3>
            <p className="text-xs text-slate-muted mb-3">
              {order.status === 'DELIVERED'
                ? tr('ui.tracking.rateDone')
                : tr('ui.tracking.ratePartial')}
            </p>
            <DriverRatingPanel
              order={order}
              ratings={ratings}
              driverNames={Object.fromEntries(
                Object.entries(driverInfoById).map(([id, info]) => [id, info.name]),
              )}
              onSaved={(rating) =>
                setRatings((prev) => ({ ...prev, [ratingKey(rating.orderId, rating.driverId)]: rating }))
              }
              compact
            />
          </div>
        )}

        {isCancellableOrder(order) && (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-red-100">
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs text-slate-muted">
                {hasDeliveredUnits(order)
                  ? tr('ui.tracking.cancelPartialAsk')
                  : tr('ui.tracking.cancelAsk')}
              </p>
              <button
                type="button"
                onClick={() => setShowCancelDialog(true)}
                className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-red-700 transition-colors hover:bg-slate-50 border border-slate-200"
              >
                <Ban size={16} />
                {hasDeliveredUnits(order) ? tr('ui.tracking.cancelPartial') : tr('ui.pendingPayment.cancelOrder')}
              </button>
            </div>
          </div>
        )}

        {showCancelDialog && (
          <CancelOrderDialog
            order={order}
            cancelledByUserId={currentUserId}
            source="màn theo dõi đơn"
            onClose={() => setShowCancelDialog(false)}
            onCancelled={(updated) => onOrderUpdated?.(updated)}
          />
        )}

        <OrderProgressDetails
          order={order}
          dispatchAttention={dispatchAttention}
        />

        {activeManifestSummaries.map((manifest) => (
          <ManifestEtaTimeline
            key={manifest.id}
            manifestId={manifest.id}
            title={tr('ui.tracking.etaTitle', { code: manifest.manifestCode })}
          />
        ))}

        {Array.isArray(order.shipmentUnits) && order.shipmentUnits.length > 0 && (
          <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-heading flex items-center gap-2"><Package size={18} className="text-primary-blue" /> {tr('ui.tracking.parcels')}</h3>
              <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-blue-700 border border-slate-200">{tr('ui.tracking.parcelCount', { count: order.shipmentUnits.length })}</span>
            </div>
            {/* Chỉ hiện mã kiện + trạng thái — tài xế được gộp và hiện chung
                một chỗ ở khối "Thông tin tài xế" bên dưới (theo TOÀN BỘ đơn,
                không tách theo từng kiện), vì phần lớn thời gian các kiện
                cùng đơn đi chung 1-2 tài xế và lặp lại tên tài xế ở đây chỉ
                gây rối mắt không thêm thông tin gì mới. */}
            <div className="space-y-2">
              {order.shipmentUnits.map((unit: any) => (
                <div key={unit.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2">
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-semibold text-slate-heading">{unit.unitCode}</span>
                    {itemNameById[unit.orderItemId] && (
                      <p className="truncate text-xs text-slate-muted">{itemNameById[unit.orderItemId]}</p>
                    )}
                  </div>
                  <span className={`rounded-full px-2 py-1 text-[11px] font-bold ${unit.status === 'DELIVERED' ? 'bg-emerald-100 text-emerald-700' : unit.status === 'IN_TRANSIT' ? 'bg-orange-100 text-orange-700' : 'bg-slate-200 text-slate-600'}`}>{unit.status}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Driver Info (một thẻ cho mỗi tài xế đang được gán; placeholder nếu chưa có) */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40">
          <h3 className="font-bold text-slate-heading mb-3 flex items-center gap-2">
            <User size={18} className="text-blue-600" /> {assignedDriverIds.length > 1 ? tr('ui.tracking.driversInfo') : tr('ui.tracking.driverInfo')}
          </h3>
          {order.status === 'CREATED' ? (
             <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100 border-dashed">
                <div className="w-10 h-10 rounded-full bg-gray-200 animate-pulse flex-shrink-0"></div>
                <div className="space-y-2 flex-1">
                  <div className="h-3 bg-gray-200 rounded w-1/2 animate-pulse"></div>
                  <div className="h-2 bg-gray-200 rounded w-1/3 animate-pulse"></div>
                </div>
             </div>
          ) : awaitingRedispatch ? (
             <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100 border-dashed">
                <div className="w-10 h-10 rounded-full bg-white text-blue-700 flex items-center justify-center flex-shrink-0">
                  <Clock size={18} />
                </div>
                <p className="text-sm text-slate-muted">{tr('ui.tracking.findingNew')}</p>
             </div>
          ) : hasAssignedDriver ? (
             <div className="space-y-2">
               {assignedDriverIds.map((driverId) => {
                 const info = driverInfoById[driverId];
                 const isDone = !contactableDriverIds.includes(driverId);
                 return (
                   <div
                     key={driverId}
                     className={`flex items-center justify-between p-3 rounded-lg border ${isDone ? 'bg-slate-50 border-slate-200 opacity-75' : 'bg-blue-50/50 border-blue-100'}`}
                   >
                      <div className="flex items-center gap-3">
                        {info?.photoUrl ? (
                          <a href={info.photoUrl} target="_blank" rel="noopener noreferrer" title={tr('ui.tracking.viewPhoto')}>
                            <img
                              src={info.photoUrl}
                              alt={info.name}
                              className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm"
                            />
                          </a>
                        ) : (
                          <div className="w-12 h-12 rounded-full bg-white text-blue-700 flex items-center justify-center font-bold">
                            TX
                          </div>
                        )}
                        <div>
                          <p className="font-bold text-slate-heading">{info?.name || tr('common.state.loading')}</p>
                          <p className="text-xs text-slate-muted">{info?.plate || tr('common.state.loading')}</p>
                          {info && !isDone && (
                            <p className="mt-0.5 text-xs text-slate-muted">
                              {tr('ui.tracking.phone')}{' '}
                              <span className="select-all font-semibold text-slate-heading">
                                {info.phone || tr('ui.tracking.none')}
                              </span>
                            </p>
                          )}
                          {isDone && !isOrderFinished && (
                            <p className="mt-0.5 text-xs font-medium text-slate-500">{tr('ui.tracking.driverDone')}</p>
                          )}
                          {!isDone && unitOwnerIds.size > 0 && !unitOwnerIds.has(driverId) && (
                            <p className="mt-0.5 text-xs font-medium text-amber-600">{tr('ui.tracking.holding')}</p>
                          )}
                        </div>
                      </div>
                   </div>
                 );
               })}
               {canContactDriver ? (
                 <>
                   <OrderCallButton
                     orderId={order.id}
                     orderCode={order.orderCode}
                     driverName={contactableDriverIds.length === 1 ? driverInfoById[contactableDriverIds[0]]?.name : null}
                   />
                   <OrderChatWidget orderId={order.id} orderCode={order.orderCode} />
                 </>
               ) : (
                 <p className="rounded-lg bg-slate-50 px-3 py-2 text-center text-xs text-slate-muted">
                   {isOrderFinished
                     ? tr('ui.tracking.contactClosed')
                     : tr('ui.tracking.noContact')}
                 </p>
               )}
             </div>
          ) : (
             <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-100">
                <div className="w-10 h-10 rounded-full bg-gray-200 text-gray-400 flex items-center justify-center">
                  <User size={18} />
                </div>
                <p className="text-sm text-slate-muted">{tr('ui.tracking.noDriver')}</p>
             </div>
          )}
        </div>

        {/* Route Details */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40">
           <h3 className="font-bold text-slate-heading mb-4 flex items-center gap-2">
             <MapPin size={18} className="text-orange-500" /> {tr('ui.tracking.route')}
           </h3>
           <div className="flex flex-col gap-6 relative ml-2">
              <div className="absolute left-[9px] top-4 bottom-4 w-[2px] bg-gray-200" />
              
              <div className="flex gap-4 relative">
                 <div className="w-5 h-5 rounded-full bg-white border-4 border-white shadow-sm flex items-center justify-center z-10 mt-0.5">
                   <div className="w-2 h-2 rounded-full bg-blue-600"></div>
                 </div>
                 <div className="flex-1">
                   <p className="text-xs font-semibold text-blue-600 mb-1">{tr('lib.agent.pickup')}</p>
                   {contact.senderLabel && (
                     <p className="text-sm font-bold text-slate-heading">{contact.senderLabel}</p>
                   )}
                   <p className="text-sm font-bold text-slate-heading mb-1">{contact.senderName} <span className="text-slate-400 font-normal">({contact.senderPhone})</span></p>
                   <p className="text-sm text-slate-muted line-clamp-2">{contact.senderAddress}</p>
                 </div>
              </div>

              <div className="flex gap-4 relative">
                 <div className="w-5 h-5 rounded-full bg-white border-4 border-white shadow-sm flex items-center justify-center z-10 mt-0.5">
                   <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                 </div>
                 <div className="flex-1">
                   <p className="text-xs font-semibold text-orange-500 mb-1">{tr('lib.agent.delivery')}</p>
                   {contact.receiverLabel && (
                     <p className="text-sm font-bold text-slate-heading">{contact.receiverLabel}</p>
                   )}
                   <p className="text-sm font-bold text-slate-heading mb-1">{contact.receiverName} <span className="text-slate-400 font-normal">({contact.receiverPhone})</span></p>
                   <p className="text-sm text-slate-muted line-clamp-2">{contact.receiverAddress}</p>
                 </div>
              </div>
           </div>
        </div>

        {/* Payment Summary */}
        <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40">
           <h3 className="font-bold text-slate-heading mb-3 flex items-center gap-2">
             <Package size={18} className="text-slate-500" /> {tr('ui.tracking.costSummary')}
           </h3>
           <div className="space-y-3">
              {Number(order.tierDiscountAmount) > 0 && (
                <>
                  <div className="flex justify-between text-sm">
                     <span className="text-slate-muted">{tr('ui.tracking.baseFare')}</span>
                     <span className="text-slate-muted line-through">{formatMoney(order.baseShippingFee)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                     <span className="text-emerald-700">{tr('ui.tracking.tierDiscount')}</span>
                     <span className="font-semibold text-emerald-700">−{formatMoney(order.tierDiscountAmount)}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between text-sm">
                 <span className="text-slate-muted">{tr('ui.tracking.shippingFee')}</span>
                 <span className="font-semibold text-slate-heading">{formatMoney(order.shippingFee)}</span>
              </div>
              <div className="flex justify-between text-sm">
                 <span className="text-slate-muted">{tr('ui.tracking.paymentMethod')}</span>
                 <span className="font-semibold text-slate-heading">{order.paymentMethod === 'COD' ? tr('ui.tracking.cash') : order.paymentMethod}</span>
              </div>
              
              {order.paymentMethod === 'COD' && (
                <div className="pt-3 border-t border-dashed border-gray-200">
                  <div className="flex justify-between items-center bg-white p-3 rounded-lg border border-slate-200">
                     <span className="text-sm font-bold text-orange-800">{tr('ui.tracking.cod')}</span>
                     <span className="text-lg font-bold text-orange-600">
                       {formatMoney((order.items || []).reduce(
                         (sum: number, item: any) => sum + (Number(item.declaredValue) || 0) * (Number(item.quantity) || 0), 0,
                       ))}
                     </span>
                  </div>
                </div>
              )}
           </div>
        </div>

      </div>
    </div>
  );
}
