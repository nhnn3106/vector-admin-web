'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { ChevronRight, MoreVertical, Truck, Locate, Hand, MapPin, Ticket } from 'lucide-react';
import toast from 'react-hot-toast';
import Map, { Source, Layer, Marker } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';

// @ts-ignore
import MapboxLanguage from '@mapbox/mapbox-gl-language';
import { LocationInput } from '@/components/ui/LocationInput';
import { OrderDetailsPanel } from '@/components/ui/OrderDetailsPanel';
import { OrderTrackingPanel } from '@/components/ui/OrderTrackingPanel';
import { SavedAddressQuickPick } from '@/components/ui/SavedAddressQuickPick';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import {
  useGetSavedAddressesQuery,
  useCreateSavedAddressMutation,
  type SavedAddress,
} from '@/store/api/savedAddressApi';
import { useGetWalletByUserIdQuery, useGetDepositQrQuery } from '@/store/api/paymentApi';
import { useRealTimeServices } from '@/hooks/useRealTimeServices';
import { useFleetLocations } from '@/hooks/useFleetLocations';
import { authFetch } from '@/lib/authFetch';
import { getActiveDriverIdsForOrder, getAssignedDriverId, isAwaitingRedispatch, isFinishedOrder, LIVE_ORDER_STATUSES } from '@/lib/order';
import { useGetManifestSummariesByOrderQuery } from '../../store/api/dispatchApi';
import { isRatableOrder } from '../../lib/membership';
import { voucherDiscountText, voucherServiceMismatch } from '../../lib/loyalty-order-flow';
import { tr, trValue } from '@/i18n/runtime';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ''; // Read from env
const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

export interface LoyaltyVoucher {
  id: string;
  code: string;
  voucherAmount: number;
  minimumEligibleBaseShippingFee: number;
  historicalAverageBaseShippingFee: number;
  expiresAt: string;
  status: string;
  campaignName?: string | null;
  discountType?: 'PERCENT' | 'FIXED' | null;
  discountRate?: number | null;
  serviceTypes?: string[] | null;
}

type PricingQuote = {
  /** Cước phải trả — đã trừ ưu đãi hạng doanh nghiệp và voucher khách hàng thân thiết. */
  shippingFee: number;
  /** Cước theo bảng giá, trước ưu đãi hạng và voucher. */
  baseShippingFee?: number;
  tier?: string | null;
  tierLabel?: string | null;
  tierDiscountRate?: number;
  tierDiscountAmount?: number;
  loyaltyVoucherId?: string | null;
  loyaltyVoucherCode?: string | null;
  loyaltyVoucherAmount?: number;
  currency: string;
  distanceKm: number;
  durationMinutes: number;
  baseFare: number;
  distanceFee: number;
  serviceMultiplier: number;
  surgeMultiplier: number;
  surgeFee: number;
  peakTime: boolean;
  /** Phần surgeFee do giờ cao điểm / do thiếu tài xế quanh điểm lấy. */
  peakFee?: number;
  demandFee?: number;
  demandSurchargeRate?: number;
  /** Phụ phí trời mưa: cường độ mưa (mm/h) lấy từ Open-Meteo tại điểm lấy/giao. */
  rainFee?: number;
  rainMmPerHour?: number | null;
  rainSurchargeRate?: number;
  /** Gửi kèm khi tạo đơn để giữ đúng giá này tới quoteExpiresAt. */
  quoteId?: string;
  quoteExpiresAt?: string;
  packageCount: number;
  totalWeightKg: number;
  totalVolumeCbm: number;
};

type DriverLocation = {
  lat: number;
  lng: number;
  lastSeenAt?: string;
  isStale?: boolean;
};

type DriverLocationEntry = DriverLocation & { driverId: string };

type DriverRouteSnapshot = {
  contextKey: string;
  lat: number;
  lng: number;
  fetchedAt: number;
};

type DriverRouteInfo = {
  routeData: any;
  routeInfo: { distance: number; duration: number } | null;
};

const DRIVER_ROUTE_REFRESH_DISTANCE_METERS = 75;
const DRIVER_ROUTE_REFRESH_INTERVAL_MS = 30_000;

function distanceInMeters(
  first: { lat: number; lng: number },
  second: { lat: number; lng: number },
): number {
  const earthRadiusMeters = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(second.lat - first.lat);
  const longitudeDelta = toRadians(second.lng - first.lng);
  const a =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(toRadians(first.lat)) *
      Math.cos(toRadians(second.lat)) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Chỉ đơn DELAYED mới phải tra chuyến: tài xế cũ còn nằm trên kiện dù chuyến đã bị từ chối/huỷ.
const ActiveOrderDriverLabel = ({ order, driverName, hasDriver }: { order: any; driverName?: string; hasDriver: boolean }) => {
  const { data: manifests, isSuccess } = useGetManifestSummariesByOrderQuery(
    { orderId: order.id },
    { skip: order.status !== 'DELAYED' },
  );
  const label = isAwaitingRedispatch(order, isSuccess ? manifests : undefined)
    ? tr('ui.tracking.findingNew')
    : driverName ?? (hasDriver ? tr('bizOrder.driverAccepted') : tr('ui.tracking.status.searching'));
  return <p className="mt-1 truncate text-xs text-slate-muted">{label}</p>;
};

const ActiveOrdersStrip = ({
  orders,
  selectedOrderId,
  drivers,
  onSelectOrder,
}: {
  orders: any[];
  selectedOrderId?: string;
  drivers: { id: string; name: string }[];
  onSelectOrder: (order: any) => void;
}) => (
  <div className="border-b border-border-strong/50 bg-white px-4 py-3">
    <div className="mb-2 flex items-center justify-between">
      <p className="text-xs font-bold text-slate-muted">{tr('bizOrder.tracking')}</p>
      <span className="rounded-full bg-primary-50 px-2 py-0.5 text-xs font-semibold text-primary-700">{orders.length}</span>
    </div>
    <div className="flex gap-2 overflow-x-auto pb-1 custom-scrollbar">
      {orders.map((order) => {
        const driverId = getAssignedDriverId(order);
        const driver = drivers.find((item) => item.id === driverId);
        const isSelected = order.id === selectedOrderId;

        return (
          <button
            key={order.id}
            type="button"
            onClick={() => onSelectOrder(order)}
            className={`min-w-[168px] rounded-xl border px-3 py-2 text-left transition duration-200 active:scale-[0.98] ${
              isSelected
                ? 'border-primary-500 bg-primary-50 shadow-sm'
                : 'border-border-strong/60 bg-slate-50 hover:border-primary-300 hover:bg-white'
            }`}
          >
            <p className="truncate text-sm font-bold text-slate-heading">{order.orderCode}</p>
            {order.contact?.receiverLabel && (
              <p className="mt-0.5 truncate text-xs font-semibold text-orange-600">
                → {order.contact.receiverLabel}
              </p>
            )}
            <ActiveOrderDriverLabel order={order} driverName={driver?.name} hasDriver={Boolean(driverId)} />
          </button>
        );
      })}
    </div>
  </div>
);

export default function DashboardPage() {
  const [drivers, setDrivers] = useState<{id: string, name: string, status: string, lat: number, lng: number}[]>([]);

  // Base coordinates for HCMC center (Tan Binh/Phu Nhuan area)
  const baseLat = 10.81;
  const baseLng = 106.65;

  useEffect(() => {
    authFetch('/api/v1/drivers')
      .then(res => res.json())
      .then(data => {
        const driversList = Array.isArray(data) ? data : (data.data && Array.isArray(data.data) ? data.data : null);
        if (driversList) {
          const mappedDrivers = driversList.map((d: any) => {
            return {
              id: d.id,
              name: d.fullName || tr('enums.role.DRIVER'),
              status: d.status === 'AVAILABLE' ? 'active' : d.status === 'BUSY' ? 'busy' : 'offline',
              lat: null,
              lng: null
            };
          });
          setDrivers(mappedDrivers);
        }
      })
      .catch(err => console.error('Failed to load drivers:', err));
  }, []);

  const [viewState, setViewState] = useState({
    longitude: 106.6297, // TPHCM Coordinates
    latitude: 10.8231,
    zoom: 12
  });

  const [pickup, setPickup] = useState<any>(null);
  const [dropoff, setDropoff] = useState<any>(null);
  const [forcePickupAddress, setForcePickupAddress] = useState<string | undefined>(undefined);
  const [forceDropoffAddress, setForceDropoffAddress] = useState<string | undefined>(undefined);
  const [activeLocationInput, setActiveLocationInput] = useState<'pickup' | 'dropoff'>('pickup');
  
  // Location specific details
  const [pickupDetails, setPickupDetails] = useState({ name: '', phone: '', addressType: 'Mặt tiền/mặt phố', notes: '' });
  const [dropoffDetails, setDropoffDetails] = useState({ name: '', phone: '', addressType: 'Mặt tiền/mặt phố', notes: '' });

  // Tên gợi nhớ điểm lấy/giao do doanh nghiệp tự đặt ("Kho Quận 7", "Bạn hàng
  // ABC"). Thuần nội bộ doanh nghiệp: gửi kèm đơn để lịch sử đơn đọc lại được,
  // nhưng cố ý không đi vào luồng điều phối — dispatcher và app tài xế vẫn chỉ
  // làm việc trên địa chỉ thật.
  const [pickupLabel, setPickupLabel] = useState('');
  const [dropoffLabel, setDropoffLabel] = useState('');
  const [saveDropoffToBook, setSaveDropoffToBook] = useState(false);

  const [routeData, setRouteData] = useState<any>(null);
  const [routeProgress, setRouteProgress] = useState<number>(0);
  const [routeInfo, setRouteInfo] = useState<{distance: number, duration: number} | null>(null);
  const [pricingQuote, setPricingQuote] = useState<PricingQuote | null>(null);
  // Giá cước gốc = cước theo quãng đường, trước mọi phụ phí và ưu đãi. surgeFee
  // là tổng các phụ phí (cao điểm + mưa + cung – cầu) đã tính trên giá làm tròn,
  // nên gốc + phụ phí − ưu đãi luôn cộng đúng bằng tổng giá cước.
  const pricingQuoteFareBeforeAdjustments = pricingQuote
    ? (pricingQuote.baseShippingFee ?? pricingQuote.shippingFee + (pricingQuote.tierDiscountAmount ?? 0))
      - (pricingQuote.surgeFee ?? 0)
    : 0;
  const pricingQuoteHasAdjustments = !!pricingQuote
    && ((pricingQuote.surgeFee ?? 0) > 0 || (pricingQuote.tierDiscountAmount ?? 0) > 0);
  const [isPricingQuoteLoading, setIsPricingQuoteLoading] = useState(false);
  const [pricingQuoteError, setPricingQuoteError] = useState<string | null>(null);
  // Tăng lên để báo giá lại: báo giá sắp hết hạn giữ giá, hoặc server từ chối báo giá cũ.
  const [quoteRefreshNonce, setQuoteRefreshNonce] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'PREPAID'>('COD');
  const [availableVouchers, setAvailableVouchers] = useState<LoyaltyVoucher[]>([]);
  const [selectedVoucherId, setSelectedVoucherId] = useState<string | null>(null);
  const [isVouchersLoading, setIsVouchersLoading] = useState(false);
  const [vouchersError, setVouchersError] = useState<string | null>(null);


  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [orderDetails, setOrderDetails] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeOrders, setActiveOrders] = useState<any[]>([]);
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [driverLocations, setDriverLocations] = useState<Record<string, DriverLocation>>({});
  const [dispatchAttention, setDispatchAttention] = useState<{reason: string, timestamp?: string} | null>(null);
  const [orderFormError, setOrderFormError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const mapRef = useRef<any>(null);
  const createSubmissionRef = useRef<{ payload: string; key: string } | null>(null);
  const driverRouteSnapshotRef = useRef<DriverRouteSnapshot | null>(null);
  const driverRouteRequestRef = useRef<{
    contextKey: string;
    controller: AbortController;
  } | null>(null);
  // Đơn nhiều kiện có thể đang được nhiều tài xế khác nhau cầm cùng lúc — mỗi
  // tài xế cần lộ trình RIÊNG (không phải chỉ tài xế "chính"/đầu tiên), nên
  // theo dõi snapshot/request theo từng driverId thay vì một giá trị chung.
  const [driverRoutes, setDriverRoutes] = useState<Record<string, DriverRouteInfo>>({});
  const driverRouteSnapshotsRef = useRef<Record<string, DriverRouteSnapshot>>({});
  const driverRouteRequestsRef = useRef<
    Record<string, { contextKey: string; controller: AbortController }>
  >({});
  // Địa chỉ mặc định chỉ điền một lần; người dùng xoá ô để gõ lại thì không
  // được nhảy về địa chỉ doanh nghiệp giữa chừng.
  const pickupSeededRef = useRef(false);

  // Fetch current user profile to get enterprise address
  const { data: userProfileData, isLoading: isProfileLoading } = useGetMeQuery();

  // Thông tin người gửi lấy từ hồ sơ doanh nghiệp: form không có ô nhập nào cho
  // bên gửi, mà order-service bắt buộc senderName/senderPhone không rỗng.
  useEffect(() => {
    const profile = userProfileData?.data;
    if (!profile?.enterpriseProfile) return;

    setPickupDetails(prev => ({
      ...prev,
      name: prev.name || profile.enterpriseProfile?.companyLegalName || '',
      phone: prev.phone || profile.phoneNumber || '',
    }));
  }, [userProfileData]);

  const enterpriseId = userProfileData?.data?.enterpriseProfile?.id;
  const fetchAvailableVouchers = useCallback(async () => {
    setIsVouchersLoading(true);
    setVouchersError(null);
    try {
      const url = enterpriseId
        ? `/api/v1/enterprise-loyalty/vouchers/available?enterpriseId=${enterpriseId}`
        : '/api/v1/enterprise-loyalty/vouchers/available';
      const response = await authFetch(url);
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.data) {
        throw new Error(payload?.message || tr('bizOrder.vouchersFailed'));
      }
      setAvailableVouchers(payload.data || []);
    } catch (err) {
      setVouchersError(err instanceof Error ? err.message : tr('bizOrder.vouchersError'));
      setAvailableVouchers([]);
    } finally {
      setIsVouchersLoading(false);
    }
  }, [enterpriseId]);

  useEffect(() => {
    fetchAvailableVouchers();
  }, [fetchAvailableVouchers]);

  // Đổi loại dịch vụ mà voucher đang chọn không áp dụng được nữa thì bỏ chọn.
  const orderServiceType = orderDetails?.serviceType === 'EXPRESS' ? 'EXPRESS' : 'STANDARD';
  useEffect(() => {
    const selected = availableVouchers.find((v) => v.id === selectedVoucherId);
    if (selected && voucherServiceMismatch(selected, orderServiceType)) {
      setSelectedVoucherId(null);
    }
  }, [availableVouchers, selectedVoucherId, orderServiceType]);

  const { data: savedAddresses, isLoading: isSavedAddressesLoading } = useGetSavedAddressesQuery(undefined, {
    skip: !userProfileData?.data?.enterpriseProfile,
  });
  const [createSavedAddress] = useCreateSavedAddressMutation();

  // Sổ địa chỉ chỉ bắt đầu tải sau khi hồ sơ (có enterpriseProfile) tải xong,
  // nên luôn có một khoảng savedAddresses = undefined. Nếu seed pickup ngay
  // lúc đó, defaultEnterprisePickup sẽ rơi về địa chỉ KYC (fallback) thay vì
  // địa chỉ mặc định thật trong sổ, và ref khoá lại khiến nó không bao giờ
  // được cập nhật nữa dù sổ địa chỉ tải xong sau đó.
  const isAddressBookSettled = !isProfileLoading && !isSavedAddressesLoading;

  // Ví doanh nghiệp — chỉ cần khi chọn thanh toán trực tuyến, nhưng cứ giữ nóng
  // sẵn để không có độ trễ lúc người dùng bấm đổi phương thức thanh toán.
  const businessUserId = userProfileData?.data?.id;
  const { data: wallet, refetch: refetchWallet } = useGetWalletByUserIdQuery(businessUserId!, {
    skip: !businessUserId,
  });
  // Điểm giao đã nằm sẵn trong sổ thì không mời lưu lại nữa. So khớp theo toạ
  // độ với sai số ~1e-4 độ (~11m): cùng một địa điểm chọn lại từ bản đồ hiếm
  // khi trả về đúng tới từng chữ số lẻ.
  const isDropoffAlreadySaved = useMemo(() => {
    if (!dropoff?.center || !savedAddresses) return false;
    return savedAddresses.some(
      (item) =>
        Math.abs(item.latitude - dropoff.center[1]) < 1e-4 &&
        Math.abs(item.longitude - dropoff.center[0]) < 1e-4,
    );
  }, [dropoff, savedAddresses]);

  // Tiền hàng tài xế thu của người nhận: quy cách chưa "Đã thanh toán", ở cả hai cách trả ship.
  const collectGoods = Array.isArray(orderDetails?.items)
    ? orderDetails.items.reduce(
        (sum: number, item: any) =>
          sum + (item.goodsPaid ? 0 : (Number(item.declaredValue) || 0) * (Number(item.quantity) || 0)),
        0,
      )
    : 0;
  const walletShortfall = paymentMethod === 'PREPAID' && pricingQuote
    ? Math.max(0, pricingQuote.shippingFee - (wallet?.balance ?? 0))
    : 0;
  const { data: depositQr } = useGetDepositQrQuery(
    { userId: businessUserId!, amount: walletShortfall },
    { skip: !businessUserId || walletShortfall <= 0 },
  );

  // Ví ghi có gần như tức thời qua webhook Sepay; nhưng người dùng đang đứng
  // nhìn màn hình đợi nạp nên vẫn cần tự làm mới thay vì bắt họ bấm lại từ đầu.
  useEffect(() => {
    if (walletShortfall <= 0) return;
    const timer = window.setInterval(() => void refetchWallet(), 4000);
    return () => window.clearInterval(timer);
  }, [walletShortfall, refetchWallet]);

  /**
   * Điểm lấy hàng mặc định: ưu tiên địa chỉ được đánh dấu "mặc định" trong sổ
   * địa chỉ (quản lý ở trang Tài khoản); nếu doanh nghiệp chưa thiết lập thì
   * quay về địa chỉ đăng ký KYC như trước. Tách ra khỏi effect để dùng lại
   * được lúc dọn form sau khi tạo đơn.
   */
  const defaultEnterprisePickup = useMemo(() => {
    const defaultAddress = savedAddresses?.find((address) => address.isDefault);
    if (defaultAddress) {
      return {
        center: [defaultAddress.longitude, defaultAddress.latitude] as [number, number],
        place_name: defaultAddress.address,
        text: defaultAddress.label || tr('bizOrder.defaultAddress'),
        // Tách khỏi `text` (vốn có sẵn giá trị dự phòng để hiển thị): chỉ tên
        // doanh nghiệp thực sự đặt mới được coi là alias, tránh điền sẵn một
        // nhãn máy sinh vào ô mà họ tưởng là mình đã tự đặt.
        label: defaultAddress.label || '',
      };
    }

    const enterprise = userProfileData?.data?.enterpriseProfile;
    if (!enterprise?.longitude || !enterprise?.latitude || !enterprise?.streetAddress) return null;

    return {
      center: [enterprise.longitude, enterprise.latitude] as [number, number],
      place_name: enterprise.streetAddress,
      text: enterprise.companyLegalName || tr('adminKyc.address'),
      label: '',
    };
  }, [userProfileData, savedAddresses]);

  useEffect(() => {
    if (!isAddressBookSettled || !defaultEnterprisePickup || pickupSeededRef.current) return;

    pickupSeededRef.current = true;
    setPickup(defaultEnterprisePickup);
    // LocationInput chỉ tự đồng bộ initialValue lúc query còn rỗng; đến lúc
    // effect này chạy, initialValue có thể đã bị khoá vào giá trị fallback
    // (địa chỉ KYC) render trước đó khi savedAddresses chưa tải xong — phải
    // ép ghi đè qua externalValue để ô input hiển thị đúng địa chỉ mặc định.
    setForcePickupAddress(defaultEnterprisePickup.place_name);
    setPickupLabel(defaultEnterprisePickup.label || '');
    setViewState(prev => ({
      ...prev,
      longitude: defaultEnterprisePickup.center[0],
      latitude: defaultEnterprisePickup.center[1],
      zoom: 14
    }));
  }, [defaultEnterprisePickup, isAddressBookSettled]);

  useEffect(() => {
    const customerId = userProfileData?.data?.id;
    if (!customerId) return;

    let isCurrent = true;
    const refreshActiveOrders = async () => {
      try {
        // Lọc đơn còn chạy ngay ở backend và lấy timeline theo lô: trước đây lấy
        // 50 đơn mới nhất rồi gọi /orders/{id} cho từng đơn mỗi 10 giây, và đơn
        // đang chạy nhưng cũ hơn 50 đơn gần nhất thì biến mất khỏi bản đồ.
        const params = new URLSearchParams({ customerId, size: '100', includeHistories: 'true' });
        LIVE_ORDER_STATUSES.forEach((status) => params.append('statuses', status));
        const response = await authFetch(`/api/v1/orders?${params.toString()}`);
        if (!response.ok) return;

        const result = await response.json();
        const ordersWithHistories = (result.data?.content || []).filter(
          (order: any) => !isFinishedOrder(order),
        );

        if (!isCurrent) return;
        setActiveOrders(ordersWithHistories);
        setActiveOrder((current: any) => {
          if (!current) return current;
          return ordersWithHistories.find((order: any) => order.id === current.id) || current;
        });
      } catch (error) {
        console.error('Failed to refresh active orders:', error);
      }
    };

    void refreshActiveOrders();
    const refreshTimer = window.setInterval(() => void refreshActiveOrders(), 10_000);
    return () => {
      isCurrent = false;
      window.clearInterval(refreshTimer);
    };
  }, [userProfileData?.data?.id]);

  // All real-time WebSocket connections managed by a single hook
  useRealTimeServices({
    trackedOrders: activeOrders,
    onDriverLocation: (data) => {
      // Update driver list locations
      setDrivers(prev => prev.map(d =>
        d.id === data.driverId ? { ...d, lat: data.latitude, lng: data.longitude } : d
      ));
      setDriverLocations(prev => ({
        ...prev,
        [data.driverId]: {
          lat: data.latitude,
          lng: data.longitude,
          lastSeenAt: data.timestamp,
          isStale: false,
        },
      }));
    },
    onIncidentAlert: (data) => {
      console.log('Received Incident Alert:', data);
      // Optional: Update driver status to 'offline' visually
      if (data.type === 'NETWORK_ISSUE' && data.driverId) {
        setDrivers(prev => prev.map(d =>
          d.id === data.driverId ? { ...d, status: 'offline' } : d
        ));
      }
    },
    onDispatchAttention: (data) => {
      if (activeOrder?.id && data.orderIds?.includes(activeOrder.id)) {
        setDispatchAttention({
          reason: data.reason || tr('bizOrder.noDriverFound'),
          timestamp: data.timestamp,
        });
      }
    },
    onOrderStatusChanged: (orderId) => {
      const refreshOrder = async () => {
        try {
          const response = await authFetch(`/api/v1/orders/${orderId}`);
          const result = await response.json();
          if (!result?.data) return;

          const refreshedOrder = result.data;
          setActiveOrders((current) => {
            if (isFinishedOrder(refreshedOrder)) {
              return current.filter((order) => order.id !== refreshedOrder.id);
            }
            const isKnownOrder = current.some((order) => order.id === refreshedOrder.id);
            return isKnownOrder
              ? current.map((order) => order.id === refreshedOrder.id ? refreshedOrder : order)
              : [refreshedOrder, ...current];
          });
          // Đơn đang xem vừa giao xong thì GIỮ LẠI trên panel để doanh nghiệp
          // chấm sao tài xế ngay (panel hiện khối đánh giá khi DELIVERED); bấm
          // quay lại mới rời đi. Đơn vẫn đã bị bỏ khỏi dải đơn đang chạy ở trên.
          // Đơn giao một phần mà phần còn lại đã huỷ/hoàn cũng chấm được (chỉ
          // tài xế đã giao thành công) — nhắc đúng một lần, lúc đơn vừa chốt.
          const becameRatable = activeOrder?.id === refreshedOrder.id
            && isRatableOrder(refreshedOrder)
            && !isRatableOrder(activeOrder);
          // Đơn đang xem đã kết thúc mà không còn gì để chấm (huỷ/hoàn hết) thì
          // đóng hẳn chế độ theo dõi; đơn chấm được thì giữ panel nhưng panel tự
          // tắt liên lạc + theo dõi tài xế (getActiveDriverIdsForOrder trả rỗng).
          if (
            activeOrder?.id === refreshedOrder.id
            && isFinishedOrder(refreshedOrder)
            && !isRatableOrder(refreshedOrder)
          ) {
            setActiveOrder(null);
            setDispatchAttention(null);
            setRouteData(null);
            setRouteInfo(null);
            toast(tr('bizOrder.ended', { code: refreshedOrder.orderCode }));
            return;
          }
          setActiveOrder((current: any) => (current?.id === refreshedOrder.id ? refreshedOrder : current));
          if (becameRatable) {
            toast.success(
              refreshedOrder.status === 'DELIVERED'
                ? tr('bizOrder.delivered', { code: refreshedOrder.orderCode })
                : tr('bizOrder.partlyDelivered', { code: refreshedOrder.orderCode }),
            );
          }
          if (refreshedOrder.status !== 'CREATED') setDispatchAttention(null);
        } catch (error) {
          console.error('Error fetching updated order status:', error);
        }
      };

      void refreshOrder();
    },
  });

  // Đơn có thể tách nhiều kiện, mỗi kiện do một tài xế khác nhau đảm nhận
  // cùng lúc, nên panel/bản đồ cần theo dõi TẤT CẢ tài xế của đơn đang xem,
  // không chỉ một người.
  // Tài xế đã xong phần của mình (hoặc đơn đã kết thúc) thì thôi theo dõi trên bản đồ.
  const selectedDriverIds = getActiveDriverIdsForOrder(activeOrder);
  const trackedFleetLocations = useFleetLocations(selectedDriverIds);

  // The socket supplies live updates, while the snapshot supplies the last
  // successful GPS fix after reconnecting or during a temporary driver outage.
  // Never let an older snapshot overwrite a newer socket update.
  useEffect(() => {
    const snapshots = Object.values(trackedFleetLocations);
    if (!snapshots.length) return;

    setDriverLocations((previous) => {
      let changed = false;
      const next = { ...previous };

      for (const snapshot of snapshots) {
        const incomingTimestamp = snapshot.timestamp ? Date.parse(snapshot.timestamp) : Number.NaN;
        const currentTimestamp = next[snapshot.driverId]?.lastSeenAt
          ? Date.parse(next[snapshot.driverId].lastSeenAt!)
          : Number.NaN;
        if (
          Number.isFinite(currentTimestamp) &&
          (!Number.isFinite(incomingTimestamp) || currentTimestamp > incomingTimestamp)
        ) {
          continue;
        }

        next[snapshot.driverId] = {
          lat: snapshot.latitude,
          lng: snapshot.longitude,
          lastSeenAt: snapshot.timestamp,
          isStale: snapshot.isStale,
        };
        changed = true;
      }

      return changed ? next : previous;
    });
  }, [trackedFleetLocations]);
  const selectedDriverLocations: DriverLocationEntry[] = useMemo(
    () =>
      selectedDriverIds
        .map((driverId) => {
          const location = driverLocations[driverId];
          return location ? { driverId, ...location } : null;
        })
        .filter((entry): entry is DriverLocationEntry => entry !== null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedDriverIds.join(','), driverLocations]
  );
  // Vẫn giữ "tài xế chính" (đầu tiên có toạ độ) cho khối tóm tắt ETA/km dưới
  // bản đồ (chỉ có chỗ cho một số liệu) — lộ trình vẽ trên bản đồ thì tách
  // riêng theo từng tài xế ở dưới, không dùng biến này nữa.
  const primaryDriverLocation = useMemo(
    () => selectedDriverLocations[0] ?? null,
    [selectedDriverLocations]
  );
  // Đơn nhiều kiện có thể đang được nhiều tài xế cầm cùng lúc, mỗi người có
  // thể ở một giai đoạn khác nhau (người đã lấy hàng xong đang giao, người
  // khác vẫn trên đường tới lấy) — nên đích đến phải tính RIÊNG cho từng tài
  // xế theo trạng thái của chính (các) kiện họ đang cầm, không dùng chung
  // trạng thái tổng hợp của cả đơn (trạng thái tổng hợp chỉ đúng khi cả đơn
  // có 1 tài xế duy nhất).
  const getDriverDestination = useCallback(
    (driverId: string) => {
      const contact = activeOrder?.contact;
      if (!contact) return null;

      const unitsForDriver = Array.isArray(activeOrder?.shipmentUnits)
        ? activeOrder.shipmentUnits.filter((unit: any) => unit?.driverId === driverId)
        : [];
      // Tài xế đã giao xong (hoặc kiện đã hoàn/huỷ) hết phần của mình thì không
      // còn đích nào nữa — nếu để lọt xuống dưới, "không có kiện PICKED_UP/
      // IN_TRANSIT" sẽ bị hiểu nhầm là đang đi lấy hàng và vẽ route về điểm lấy.
      if (
        unitsForDriver.length > 0 &&
        unitsForDriver.every((unit: any) => ['DELIVERED', 'RETURNED', 'CANCELED'].includes(unit.status))
      ) {
        return null;
      }
      // Có driverId theo từng kiện (sau fix ShipmentUnitResponse) thì dùng
      // đúng trạng thái của các kiện tài xế NÀY đang cầm; lùi về trạng thái
      // tổng hợp của đơn cho các đơn cũ/chưa có dữ liệu theo kiện.
      const isDeliveryPhase = unitsForDriver.length > 0
        ? unitsForDriver.some((unit: any) => ['PICKED_UP', 'IN_TRANSIT'].includes(unit.status))
        : [
            'PICKED_UP',
            'PARTIALLY_PICKED_UP',
            'IN_TRANSIT',
            'PARTIALLY_IN_TRANSIT',
            'PARTIALLY_DELIVERED',
          ].includes(activeOrder.status);
      const lng = isDeliveryPhase ? contact.receiverLng : contact.senderLng;
      const lat = isDeliveryPhase ? contact.receiverLat : contact.senderLat;

      if (!Number.isFinite(Number(lng)) || !Number.isFinite(Number(lat))) {
        return null;
      }

      return {
        lng: Number(lng),
        lat: Number(lat),
        phase: isDeliveryPhase ? 'DELIVERY' : 'PICKUP',
      };
    },
    [
      activeOrder?.status,
      activeOrder?.contact,
      activeOrder?.shipmentUnits,
    ],
  );

  const handlePickupSelect = (feature: any) => {
    pickupSeededRef.current = true;
    setPickup(feature);
    setOrderFormError(null);
    setForcePickupAddress(undefined); // Reset forced address on manual select
    // Đổi địa điểm thì tên gợi nhớ cũ không còn đúng nữa. Các handler quick-pick
    // gọi hàm này trước rồi mới set label nên không bị xoá nhầm.
    setPickupLabel('');
    if (feature && feature.center) {
      setViewState((prev) => ({ ...prev, longitude: feature.center[0], latitude: feature.center[1], zoom: 14 }));
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert(tr('account.addressBook.noGeolocation'));
      return;
    }
    
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(async (position) => {
      const { latitude, longitude } = position.coords;
      try {
        const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${longitude},${latitude}.json?access_token=${MAPBOX_TOKEN}&language=vi`);
        const data = await res.json();
        if (data.features && data.features.length > 0) {
          const feature = data.features[0];
          setPickup(feature);
          setForcePickupAddress(feature.place_name);
          setViewState((prev) => ({ ...prev, longitude, latitude, zoom: 14 }));
          setOrderFormError(null);
        } else {
          alert(tr('account.addressBook.reverseFailed'));
        }
      } catch (error) {
        console.error("Error reverse geocoding:", error);
        alert(tr('account.addressBook.reverseError'));
      } finally {
        setIsLocating(false);
      }
    }, (error) => {
      setIsLocating(false);
      alert(tr('bizOrder.geoFailed', { error: error.message }));
    }, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000
    });
  };

  const handleDropoffSelect = (feature: any) => {
    setDropoff(feature);
    setOrderFormError(null);
    setForceDropoffAddress(undefined);
    setDropoffLabel('');
    setSaveDropoffToBook(false);
    if (feature && feature.center) {
      setViewState((prev) => ({ ...prev, longitude: feature.center[0], latitude: feature.center[1], zoom: 14 }));
    }
  };

  // Chọn nhanh từ sổ địa chỉ: điểm lấy hàng chỉ cần đổi vị trí (người gửi vẫn
  // là doanh nghiệp), còn điểm giao hàng thì điền cả vị trí lẫn người nhận.
  const handlePickupQuickPick = (address: SavedAddress) => {
    handlePickupSelect({ center: [address.longitude, address.latitude], place_name: address.address });
    setForcePickupAddress(address.address);
    setPickupLabel(address.label || '');
  };

  const handleDropoffQuickPick = (address: SavedAddress) => {
    handleDropoffSelect({ center: [address.longitude, address.latitude], place_name: address.address });
    setForceDropoffAddress(address.address);
    setDropoffLabel(address.label || '');
    setDropoffDetails((prev) => ({ ...prev, name: address.recipientName, phone: address.recipientPhone }));
    // Đã có sẵn trong sổ thì không hỏi lưu lại nữa.
    setSaveDropoffToBook(false);
  };

  const handleMapClick = async (evt: any) => {
    const { lng, lat } = evt.lngLat;
    
    try {
      const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${MAPBOX_TOKEN}&language=vi`);
      const data = await res.json();
      if (data.features && data.features.length > 0) {
        const feature = data.features[0];
        if (activeLocationInput === 'pickup') {
          handlePickupSelect(feature);
          setForcePickupAddress(feature.place_name);
        } else if (activeLocationInput === 'dropoff') {
          handleDropoffSelect(feature);
          setForceDropoffAddress(feature.place_name);
        }
      }
    } catch (error) {
      console.error("Error reverse geocoding:", error);
    }
  };

  useEffect(() => {
    driverRouteRequestRef.current?.controller.abort();
    driverRouteRequestRef.current = null;
    driverRouteSnapshotRef.current = null;
    setRouteData(null);
    setRouteInfo(null);
    setRouteProgress(0);
  }, [activeOrder?.id, activeOrder?.status, primaryDriverLocation?.driverId]);

  // Đổi đơn đang xem, hoặc đổi hẳn tập tài xế của đơn đó (vd redispatch), thì
  // lộ trình cũ của TỪNG tài xế không còn dùng được nữa — huỷ mọi request
  // đang bay và xoá sạch để không hiện nhầm route của tài xế/đơn trước.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    for (const pending of Object.values(driverRouteRequestsRef.current)) {
      pending.controller.abort();
    }
    driverRouteRequestsRef.current = {};
    driverRouteSnapshotsRef.current = {};
    setDriverRoutes({});
  }, [activeOrder?.id, selectedDriverIds.join(',')]);

  useEffect(() => {
    const controller = new AbortController();

    if (!activeOrder && pickup?.center && dropoff?.center && MAPBOX_TOKEN) {
      const fetchRoute = async () => {
        try {
          // Use driving-traffic profile for shortest travel time considering live traffic
          const res = await fetch(
            `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${pickup.center.join(',')};${dropoff.center.join(',')}?geometries=geojson&access_token=${MAPBOX_TOKEN}`,
            { signal: controller.signal },
          );
          const data = await res.json();
          if (!controller.signal.aborted && data.routes && data.routes.length > 0) {
            setRouteData(data.routes[0].geometry);
            setRouteInfo({
              distance: data.routes[0].distance,
              duration: data.routes[0].duration
            });
            
            // Fit bounds
            if (mapRef.current) {
              const bounds = [
                [Math.min(pickup.center[0], dropoff.center[0]), Math.min(pickup.center[1], dropoff.center[1])],
                [Math.max(pickup.center[0], dropoff.center[0]), Math.max(pickup.center[1], dropoff.center[1])]
              ] as [[number, number], [number, number]];
              mapRef.current.fitBounds(bounds, { padding: 60, duration: 1000 });
            }
          }
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          console.error("Error fetching route", error);
        }
      };
      fetchRoute();
    } else if (!activeOrder) {
      setRouteData(null);
      setRouteInfo(null);
      setRouteProgress(0);
    }
    return () => controller.abort();
  }, [pickup, dropoff, activeOrder]);

  // Fetch route riêng cho TỪNG tài xế đang được gán cho đơn — trước đây chỉ
  // vẽ lộ trình cho "tài xế chính" (người đầu tiên có toạ độ), nên khi đơn bị
  // chia cho nhiều xe thì các xe còn lại không có route nào cả (đường vẽ ra
  // vô tình trông như nối giữa 2 xe, dù thực ra chỉ là lộ trình của MỘT xe
  // tới đích, và xe kia tình cờ đứng gần đích đó).
  useEffect(() => {
    if (!activeOrder || !MAPBOX_TOKEN || selectedDriverLocations.length === 0) return;

    for (const driverLocation of selectedDriverLocations) {
      const destination = getDriverDestination(driverLocation.driverId);
      if (!destination) {
        // Hết đích (vd đã giao xong phần của mình) thì gỡ route đang vẽ của
        // tài xế này, kể cả request còn đang bay, thay vì để đường cũ treo lại.
        driverRouteRequestsRef.current[driverLocation.driverId]?.controller.abort();
        delete driverRouteRequestsRef.current[driverLocation.driverId];
        delete driverRouteSnapshotsRef.current[driverLocation.driverId];
        setDriverRoutes((prev) => {
          if (!(driverLocation.driverId in prev)) return prev;
          const next = { ...prev };
          delete next[driverLocation.driverId];
          return next;
        });
        continue;
      }

      const contextKey = [
        activeOrder.id,
        driverLocation.driverId,
        destination.phase,
        destination.lng,
        destination.lat,
      ].join(':');
      const previousSnapshot = driverRouteSnapshotsRef.current[driverLocation.driverId];
      const elapsedSinceLastRoute = previousSnapshot
        ? Date.now() - previousSnapshot.fetchedAt
        : Number.POSITIVE_INFINITY;
      const driverMovedMeters =
        previousSnapshot?.contextKey === contextKey
          ? distanceInMeters(driverLocation, previousSnapshot)
          : Number.POSITIVE_INFINITY;
      const shouldRefreshRoute =
        previousSnapshot?.contextKey !== contextKey ||
        driverMovedMeters >= DRIVER_ROUTE_REFRESH_DISTANCE_METERS ||
        elapsedSinceLastRoute >= DRIVER_ROUTE_REFRESH_INTERVAL_MS;

      const pendingRequest = driverRouteRequestsRef.current[driverLocation.driverId];
      if (!shouldRefreshRoute || pendingRequest?.contextKey === contextKey) continue;

      // Route khác (đích/xe/đơn khác) cho CÙNG tài xế này không được ghi đè.
      pendingRequest?.controller.abort();
      const controller = new AbortController();
      driverRouteRequestsRef.current[driverLocation.driverId] = { contextKey, controller };

      const isFirstRouteForContext = previousSnapshot?.contextKey !== contextKey;

      const fetchDriverRoute = async () => {
        try {
          const res = await fetch(
            `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${driverLocation.lng},${driverLocation.lat};${destination.lng},${destination.lat}?geometries=geojson&access_token=${MAPBOX_TOKEN}`,
            { signal: controller.signal },
          );
          const data = await res.json();
          const isCurrentRequest =
            driverRouteRequestsRef.current[driverLocation.driverId]?.controller === controller;
          if (!controller.signal.aborted && isCurrentRequest && data.routes && data.routes.length > 0) {
            driverRouteSnapshotsRef.current[driverLocation.driverId] = {
              contextKey,
              lat: driverLocation.lat,
              lng: driverLocation.lng,
              fetchedAt: Date.now(),
            };
            setDriverRoutes((prev) => ({
              ...prev,
              [driverLocation.driverId]: {
                routeData: data.routes[0].geometry,
                routeInfo: {
                  distance: data.routes[0].distance,
                  duration: data.routes[0].duration,
                },
              },
            }));

            // Chỉ tự fitBounds lần đầu có route cho tài xế/đích này — các lần
            // cập nhật GPS sau đó không được giật camera. Với nhiều xe, khung
            // hình gộp cả tài xế lẫn đích của MỌI xe đang có route, để không
            // xe nào bị đẩy ra ngoài khung nhìn ban đầu.
            if (mapRef.current && isFirstRouteForContext) {
              const points: [number, number][] = [[destination.lng, destination.lat]];
              for (const loc of selectedDriverLocations) points.push([loc.lng, loc.lat]);
              const lngs = points.map((p) => p[0]);
              const lats = points.map((p) => p[1]);
              const bounds = [
                [Math.min(...lngs), Math.min(...lats)],
                [Math.max(...lngs), Math.max(...lats)],
              ] as [[number, number], [number, number]];
              mapRef.current.fitBounds(bounds, { padding: 60, duration: 1000 });
            }
          }
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          console.error(`Error fetching route for driver ${driverLocation.driverId}`, error);
        } finally {
          if (driverRouteRequestsRef.current[driverLocation.driverId]?.controller === controller) {
            delete driverRouteRequestsRef.current[driverLocation.driverId];
          }
        }
      };

      void fetchDriverRoute();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOrder?.id, selectedDriverLocations, getDriverDestination]);

  useEffect(
    () => () => {
      driverRouteRequestRef.current?.controller.abort();
      for (const pending of Object.values(driverRouteRequestsRef.current)) {
        pending.controller.abort();
      }
    },
    [],
  );

  useEffect(() => {
    if (!pickup?.center || !dropoff?.center || !Array.isArray(orderDetails?.items) || orderDetails.items.length === 0) {
      setPricingQuote(null);
      setPricingQuoteError(null);
      setIsPricingQuoteLoading(false);
      return;
    }

    const controller = new AbortController();
    const serviceType = orderDetails?.serviceType === 'EXPRESS' ? 'EXPRESS' : 'STANDARD';

    const fetchPricingQuote = async () => {
      setIsPricingQuoteLoading(true);
      setPricingQuoteError(null);

      try {
        const quotePayload: any = {
          pickup: { latitude: pickup.center[1], longitude: pickup.center[0] },
          dropoff: { latitude: dropoff.center[1], longitude: dropoff.center[0] },
          serviceType,
          packages: orderDetails.items.map((item: any) => ({
            weight: Number(item.weight),
            length: Number(item.length),
            width: Number(item.width),
            height: Number(item.height),
            quantity: Number(item.quantity),
          })),
        };
        if (userProfileData?.data?.enterpriseProfile?.id) {
          quotePayload.enterpriseId = userProfileData.data.enterpriseProfile.id;
        }
        if (selectedVoucherId) {
          quotePayload.loyaltyVoucherId = selectedVoucherId;
        }

        const response = await authFetch('/api/v1/orders/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify(quotePayload),
        });
          const payload = await response.json().catch(() => null);

          if (!response.ok || !payload?.data) {
            throw new Error(payload?.message || tr('bizOrder.quoteFailed'));
          }

          setPricingQuote(payload.data as PricingQuote);
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;

          setPricingQuote(null);
          setPricingQuoteError(
            error instanceof Error ? error.message : tr('bizOrder.quoteFailed'),
          );
        } finally {
          if (!controller.signal.aborted) {
            setIsPricingQuoteLoading(false);
          }
        }
      };

    fetchPricingQuote();
    return () => controller.abort();
  }, [pickup, dropoff, orderDetails, quoteRefreshNonce, selectedVoucherId]);

  // Giá chỉ được giữ tới quoteExpiresAt (phụ phí cao điểm / cung – cầu đổi theo
  // phút). Báo giá lại trước hạn 30 giây để nút tạo đơn luôn gửi một mã còn hạn.
  useEffect(() => {
    if (!pricingQuote?.quoteExpiresAt) return;
    const refreshInMs = new Date(pricingQuote.quoteExpiresAt).getTime() - Date.now() - 30_000;
    const timer = setTimeout(
      () => setQuoteRefreshNonce((value) => value + 1),
      Math.max(0, refreshInMs),
    );
    return () => clearTimeout(timer);
  }, [pricingQuote?.quoteExpiresAt]);

  useEffect(() => {
    if (!routeData || !routeData.coordinates) return;

    let animationFrameId: number;
    const duration = 1000; // 1s loop
    const totalPoints = routeData.coordinates.length;

    const animate = (timestamp: number) => {
      // 0 to 1 loop every 1000ms
      const progressRatio = (timestamp % duration) / duration;
      
      const currentPointIndex = progressRatio * totalPoints;
      setRouteProgress(currentPointIndex);

      animationFrameId = requestAnimationFrame(animate);
    };

    animationFrameId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [routeData]);

  const validateOrder = () => {
    const hasValidCoordinates = (location: any) =>
      Array.isArray(location?.center) &&
      location.center.length === 2 &&
      location.center.every((coordinate: unknown) => Number.isFinite(Number(coordinate)));

    if (!pickup || !hasValidCoordinates(pickup)) {
      return tr('bizOrder.validate.pickup');
    }

    if (!dropoff || !hasValidCoordinates(dropoff)) {
      return tr('bizOrder.validate.dropoff');
    }

    // Bên gửi lấy từ hồ sơ doanh nghiệp. Thiếu thì báo thẳng thay vì gửi số
    // điện thoại giả — tài xế sẽ gọi vào số đó khi cần liên hệ lấy hàng.
    if (!pickupDetails.name.trim() || !pickupDetails.phone.trim()) {
      return tr('bizOrder.validate.profile');
    }

    if (!dropoffDetails.name.trim()) {
      return tr('bizOrder.validate.recipientName');
    }

    const receiverPhoneDigits = dropoffDetails.phone.replace(/\D/g, '');
    if (receiverPhoneDigits.length < 9 || receiverPhoneDigits.length > 11) {
      return tr('bizOrder.validate.recipientPhone');
    }

    if (!orderDetails || !Array.isArray(orderDetails.items) || orderDetails.items.length === 0) {
      return tr('bizOrder.validate.items');
    }

    const hasInvalidItem = orderDetails.items.some((item: any) =>
      !String(item.itemName || '').trim() ||
      !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 ||
      ['weight', 'length', 'width', 'height'].some(
        (field) => !Number.isFinite(Number(item[field])) || Number(item[field]) <= 0,
      ) ||
      // Giá khai bắt buộc > 0 (căn cứ ký quỹ / đền bù, kể cả kiện đã thanh toán).
      !Number.isFinite(Number(item.declaredValue)) || Number(item.declaredValue) <= 0,
    );

    if (hasInvalidItem) {
      return tr('bizOrder.validate.itemFields');
    }

    return null;
  };

  // Chỉ doanh nghiệp đã được duyệt KYC mới tạo đơn (order-service cũng chặn).
  const enterpriseVerifyStatus = userProfileData?.data?.enterpriseProfile?.verifyStatus;
  const isEnterpriseApproved = enterpriseVerifyStatus === 'APPROVED';

  const handleCreateOrder = async () => {
    const validationError = validateOrder();
    if (validationError) {
      setOrderFormError(validationError);
      return;
    }

    // validateOrder guarantees these values are present and have valid coordinates.
    if (!pickup || !dropoff || !orderDetails) return;
    
    setOrderFormError(null);
    setIsSubmitting(true);
    try {
        const payload: any = {
        customerId: userProfileData?.data?.id,
        enterpriseId: userProfileData?.data?.enterpriseProfile?.id,
        paymentMethod,
        // Giữ đúng giá đang hiển thị; hết hạn thì server trả 409 và ta báo giá lại.
        quoteId: pricingQuote?.quoteId,
        serviceType: orderDetails.serviceType,
        priorityType: 'NORMAL',
        notes: dropoffDetails.notes,
        ...(selectedVoucherId ? { loyaltyVoucherId: selectedVoucherId } : {}),
        items: orderDetails.items.map((i: any, iIndex: number) => ({
          itemName: i.itemName?.trim() || tr('bizOrder.specN', { n: iIndex + 1 }),
          quantity: i.quantity,
          weight: i.weight,
          length: i.length,
          width: i.width,
          height: i.height,
          isFragile: i.isFragile,
          declaredValue: i.declaredValue,
          goodsPaid: Boolean(i.goodsPaid),
        })),
        contact: {
          senderLabel: pickupLabel.trim() || undefined,
          senderName: pickupDetails.name,
          senderPhone: pickupDetails.phone,
          senderAddress: pickup.place_name,
          senderLat: pickup.center[1],
          senderLng: pickup.center[0],
          receiverLabel: dropoffLabel.trim() || undefined,
          receiverName: dropoffDetails.name,
          receiverPhone: dropoffDetails.phone,
          receiverAddress: dropoff.place_name,
          receiverLat: dropoff.center[1],
          receiverLng: dropoff.center[0]
        }
      };

      const serializedPayload = JSON.stringify(payload);
      if (createSubmissionRef.current?.payload !== serializedPayload) {
        createSubmissionRef.current = { payload: serializedPayload, key: crypto.randomUUID() };
      }
      const response = await authFetch('/api/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': createSubmissionRef.current.key,
        },
        body: serializedPayload
      });

      const data = await response.json().catch(() => null);
      if (response.status === 409) {
        // Báo giá hết hạn hoặc không còn khớp: lấy giá mới để doanh nghiệp xem lại.
        setQuoteRefreshNonce((value) => value + 1);
      }
      if (!response.ok) {
        // A durable terminal response ends this submission. Transport errors
        // retain the key so a manual/network retry replays the same operation.
        if (data?.data?.operationStatus === 'FAILED_TERMINAL' || data?.message?.includes('LOYALTY_VOUCHER')) {
          createSubmissionRef.current = null;
        }
        if (data?.message?.includes('LOYALTY_VOUCHER') || response.status === 409) {
          fetchAvailableVouchers();
        }
        const validationMessages = data?.data && typeof data.data === 'object'
          ? Object.values(data.data).join(' ')
          : null;
        throw new Error(validationMessages || data?.message || tr('lib.loyaltyOrder.createFailed'));
      }

      const createdOrder = data.data;
      createSubmissionRef.current = null;
      setSelectedVoucherId(null);
      fetchAvailableVouchers();
      if (response.status === 202) toast(tr('bizOrder.savedAwaitingPayment'));

      // Điểm giao vừa nhập tay: lưu vào sổ để lần sau chọn nhanh bằng tên thay
      // vì gõ lại địa chỉ. Cố ý không await — sổ địa chỉ lỗi thì đơn vẫn đã tạo
      // thành công, không được để nó làm hỏng luồng tạo đơn.
      const bookLabel = dropoffLabel.trim();
      if (saveDropoffToBook && bookLabel) {
        createSavedAddress({
          label: bookLabel,
          recipientName: dropoffDetails.name.trim(),
          recipientPhone: dropoffDetails.phone.trim(),
          address: dropoff.place_name,
          latitude: dropoff.center[1],
          longitude: dropoff.center[0],
        })
          .unwrap()
          .then(() => toast.success(tr('bizOrder.savedToBook', { label: bookLabel })))
          .catch(() => toast.error(tr('bizOrder.bookSaveFailed')));
      }

      // Set active tracking order
      setDispatchAttention(null);
      setActiveOrders((current) => [createdOrder, ...current.filter((order) => order.id !== createdOrder.id)]);
      setActiveOrder(createdOrder);

      // Reset form. Điểm lấy hàng quay về địa chỉ doanh nghiệp thay vì để
      // trống: LocationInput được dựng lại vẫn hiển thị địa chỉ đó, nếu state
      // rỗng thì form nhìn như đã điền mà nút tạo đơn lại bị khoá.
      setPickup(defaultEnterprisePickup);
      setForcePickupAddress(defaultEnterprisePickup?.place_name);
      setDropoff(null);
      setForceDropoffAddress(undefined);
      setOrderDetails(null);
      // Panel khai báo kiện có thể còn đang mở (bấm tạo đơn khi chưa lưu/đóng
      // panel); đơn đã tạo xong thì phải đóng, không để form cũ còn trượt ra.
      setShowOrderDetails(false);
      setDropoffDetails({ name: '', phone: '', addressType: 'Mặt tiền/mặt phố', notes: '' });
      setPickupLabel(defaultEnterprisePickup?.label || '');
      setDropoffLabel('');
      setSaveDropoffToBook(false);

    } catch (error) {
      console.error(error);
      setOrderFormError(error instanceof Error ? error.message : tr('bizOrder.createError'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const animatedRoute = routeData
    ? {
        ...routeData,
        coordinates: routeData.coordinates.slice(0, Math.max(2, Math.floor(routeProgress)))
      }
    : null;
  // Đơn nhiều tài xế: mỗi đơn có thể đóng góp nhiều driverId khác nhau. Chỉ
  // tài xế còn giữ hàng chưa chốt: ai giao xong / đã bàn giao thì thôi hiện.
  const trackedDriverIds = [...new Set(activeOrders.flatMap(getActiveDriverIdsForOrder))];
  const handleSelectTrackedOrder = (order: any) => {
    if (order.id === activeOrder?.id) return;

    // Đổi đơn phải gỡ toàn bộ dữ liệu phụ thuộc đơn cũ ngay trong cùng render.
    // Các effect fetch tuyến sẽ nạp lại bằng tài xế và điểm lấy của đơn mới.
    setRouteData(null);
    setRouteInfo(null);
    setRouteProgress(0);
    driverRouteRequestRef.current?.controller.abort();
    driverRouteRequestRef.current = null;
    driverRouteSnapshotRef.current = null;
    setDispatchAttention(null);
    setActiveOrder(order);
  };

  return (
    // Mobile: bản đồ thành dải phía trên, form chiếm phần còn lại và tự cuộn.
    <div className="flex-1 min-w-0 flex flex-col md:flex-row h-full bg-surface-paper overflow-hidden">
      {/* Left panel - Booking Form or Tracking Panel */}
      <div className="w-full md:w-[400px] flex-1 md:flex-none min-h-0 flex-shrink-0 flex flex-col md:h-full bg-surface-paper z-10 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
        {activeOrders.length > 0 && (
          <ActiveOrdersStrip
            orders={activeOrders}
            selectedOrderId={activeOrder?.id}
            drivers={drivers}
            onSelectOrder={handleSelectTrackedOrder}
          />
        )}
        <div className="flex min-h-0 flex-1 flex-col">
          {activeOrder ? (
            <OrderTrackingPanel
              order={activeOrder}
              dispatchAttention={dispatchAttention}
              currentUserId={userProfileData?.data?.id}
              onOrderUpdated={(updated) => {
                if (!updated) return;
                setActiveOrder((current: any) => (current?.id === updated.id ? { ...current, ...updated } : current));
              }}
              onBack={() => {
                setActiveOrder(null);
                setDispatchAttention(null);
                setRouteData(null);
                setRouteInfo(null);
              }}
            />
          ) : (
          <>
            {/* Header */}
            <div className="bg-brand-navy text-white p-6 rounded-br-3xl">
              <h1 className="text-xl font-bold">{tr('bizOrder.title')}</h1>
            </div>

            {/* Form Content */}
            <div className="flex-1 overflow-y-auto no-scrollbar p-4 pb-20 md:pb-4 flex flex-col gap-4 mt-2">
              
              {/* Route Section */}
              <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40">
                <h3 className="font-bold text-slate-heading mb-4">{tr('adminDispatch.route')}</h3>
                
                <div className="flex flex-col gap-6 relative">
                  {/* Connecting line */}
                  <div className="absolute left-2.5 top-3 bottom-3 w-px bg-gray-200" />
                  
                  <div className="flex flex-col gap-3">
                    <LocationInput
                      id="pickup-input"
                      dotBgClass="bg-blue-100"
                      dotColorClass="bg-blue-600"
                      hoverTextClass="group-hover:text-primary-blue"
                      placeholder={tr('bizOrder.pickupPlaceholder')}
                      onFocus={() => setActiveLocationInput('pickup')}
                      rightIcon={
                        <div className="flex items-center gap-1">
                          <SavedAddressQuickPick onSelect={handlePickupQuickPick} title={tr('bizOrder.pickupFromBook')} />
                          <button
                            type="button"
                            disabled={isLocating}
                            onClick={(e) => { e.preventDefault(); handleGetCurrentLocation(); }}
                            className={`p-1 transition-colors rounded ${isLocating ? 'text-slate-400 bg-white cursor-not-allowed' : 'hover:text-blue-600 hover:bg-slate-100 bg-white text-blue-500'}`}
                            title={tr('account.addressBook.useCurrent')}
                          >
                            {isLocating ? <div className="w-4 h-4 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div> : <Locate size={16} />}
                          </button>
                          <ChevronRight size={16} />
                        </div>
                      }
                      onSelectLocation={handlePickupSelect}
                      proximity={dropoff?.center || [viewState.longitude, viewState.latitude]}
                      initialValue={defaultEnterprisePickup?.place_name || ''}
                      externalValue={forcePickupAddress}
                    />
                    <input
                      type="text"
                      maxLength={100}
                      placeholder={tr('bizOrder.pickupLabel')}
                      value={pickupLabel}
                      onChange={(e) => setPickupLabel(e.target.value)}
                      className="ml-8 rounded-lg border border-dashed border-gray-300 bg-slate-50/60 p-2 text-xs text-slate-heading outline-none placeholder:text-slate-400 focus:border-primary-blue focus:bg-white focus:ring-1 focus:ring-primary-blue"
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <LocationInput
                      id="dropoff-input"
                      dotBgClass="bg-orange-100"
                      dotColorClass="bg-orange-500"
                      hoverTextClass="group-hover:text-orange-500"
                      placeholder={tr('bizOrder.dropoffPlaceholder')}
                      onFocus={() => setActiveLocationInput('dropoff')}
                      showBorder={false}
                      rightIcon={
                        <div className="flex items-center gap-1">
                          <SavedAddressQuickPick onSelect={handleDropoffQuickPick} title={tr('bizOrder.dropoffFromBook')} />
                          <MoreVertical size={16} />
                        </div>
                      }
                      onSelectLocation={handleDropoffSelect}
                      proximity={pickup?.center || [viewState.longitude, viewState.latitude]}
                      externalValue={forceDropoffAddress}
                    />
                    <input
                      type="text"
                      maxLength={100}
                      placeholder={tr('bizOrder.dropoffLabel')}
                      value={dropoffLabel}
                      onChange={(e) => setDropoffLabel(e.target.value)}
                      className="ml-8 rounded-lg border border-dashed border-gray-300 bg-slate-50/60 p-2 text-xs text-slate-heading outline-none placeholder:text-slate-400 focus:border-primary-blue focus:bg-white focus:ring-1 focus:ring-primary-blue"
                    />
                  </div>
                </div>
              </div>

              {/* Thông tin người nhận */}
              {dropoff && (
                <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40 animate-in fade-in slide-in-from-top-2">
                  <h3 className="font-bold text-slate-heading mb-4">{tr('ui.locationDetails.receiverTitle')}</h3>
                  <div className="space-y-3">
                    <div className="flex gap-2">
                       <input type="text" required minLength={2} maxLength={100} placeholder={tr('ui.locationDetails.receiverName')} value={dropoffDetails.name} onChange={e => { setDropoffDetails(p => ({...p, name: e.target.value})); setOrderFormError(null); }} className="min-w-0 flex-1 text-sm border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>
                       <input type="tel" required inputMode="tel" minLength={9} maxLength={20} placeholder={tr('ui.locationDetails.phone')} value={dropoffDetails.phone} onChange={e => { setDropoffDetails(p => ({...p, phone: e.target.value})); setOrderFormError(null); }} className="min-w-0 flex-1 text-sm border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>
                    </div>
                    <input type="text" placeholder={tr('bizOrder.addressNote')} value={dropoffDetails.notes} onChange={e => setDropoffDetails(p => ({...p, notes: e.target.value}))} className="w-full text-sm border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>

                    {/* Chỉ mời lưu khi doanh nghiệp đã đặt tên và địa chỉ chưa
                        có trong sổ — lưu một mục không tên thì lần sau vẫn phải
                        đọc lại địa chỉ thô, đúng thứ tính năng này muốn tránh. */}
                    {dropoffLabel.trim() && !isDropoffAlreadySaved && (
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg bg-slate-50 p-2.5">
                        <input
                          type="checkbox"
                          checked={saveDropoffToBook}
                          onChange={(e) => setSaveDropoffToBook(e.target.checked)}
                          className="mt-0.5 h-4 w-4 flex-shrink-0 accent-blue-600"
                        />
                        <span className="text-xs text-slate-body">
                          {tr('bizOrder.saveLabelPre')} <span className="font-semibold text-slate-heading">{dropoffLabel.trim()}</span> {tr('bizOrder.saveLabelPost')}
                          {tr('bizOrder.saveLabelHint')}
                        </span>
                      </label>
                    )}

                    <div>
                      <span className="text-sm font-medium text-slate-heading">{tr('bizOrder.payShipping')}</span>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('COD')}
                          className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                            paymentMethod === 'COD'
                              ? 'border-primary-blue bg-primary-blue text-white'
                              : 'border-gray-200 text-slate-muted hover:border-blue-300'
                          }`}
                        >
                          {tr('bizOrder.payCod')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setPaymentMethod('PREPAID')}
                          className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition-colors ${
                            paymentMethod === 'PREPAID'
                              ? 'border-primary-blue bg-primary-blue text-white'
                              : 'border-gray-200 text-slate-muted hover:border-blue-300'
                          }`}
                        >
                          {tr('bizOrder.payWallet')}
                        </button>
                      </div>

                      <p className="mt-3 text-xs text-slate-muted">
                        {paymentMethod === 'COD' ? tr('bizOrder.codNote') : tr('bizOrder.walletNote')}
                      </p>

                      {paymentMethod === 'PREPAID' && pricingQuote && (
                        walletShortfall > 0 ? (
                          <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                            <p className="text-xs font-semibold text-amber-800">
                              {tr('bizOrder.shortfall', { amount: VND_FORMATTER.format(walletShortfall) })}
                              
                            </p>
                            {depositQr && (
                              <div className="mt-3 flex flex-col items-center gap-3">
                                {/* Ảnh compact2 có cả logo và chữ nên phần mã thật chỉ ~60% ảnh:
                                    240px cho mã ~145px, quét bằng điện thoại thoải mái; vẫn lọt cột 400px. */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={depositQr.qrImageUrl}
                                  alt={tr('bizOrder.qrAlt', { amount: VND_FORMATTER.format(walletShortfall) })}
                                  className="h-60 w-60 max-w-full rounded-md bg-white object-contain"
                                />
                                <dl className="w-full space-y-1 text-xs">
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-amber-700">{tr('adminWithdrawals.field.amount')}</dt>
                                    <dd className="font-bold text-amber-900">
                                      {VND_FORMATTER.format(Number(depositQr.suggestedAmount) || walletShortfall)}đ
                                    </dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-amber-700">{tr('adminWithdrawals.field.bank')}</dt>
                                    <dd className="font-semibold text-amber-900">{depositQr.bankName}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-amber-700">{tr('adminWithdrawals.field.account')}</dt>
                                    <dd className="font-mono font-semibold text-amber-900">{depositQr.accountNumber}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-amber-700">{tr('adminWithdrawals.field.holder')}</dt>
                                    <dd className="text-right font-semibold text-amber-900">{depositQr.accountHolder}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2">
                                    <dt className="text-amber-700">{tr('adminWithdrawals.field.content')}</dt>
                                    <dd className="break-all font-mono font-semibold text-amber-900">{depositQr.transferContent}</dd>
                                  </div>
                                </dl>
                              </div>
                            )}
                          </div>
                        ) : (
                          <p className="mt-2 text-xs text-emerald-600">
                            {tr('bizOrder.walletOk')}
                          </p>
                        )
                      )}

                      {/* Loyalty Voucher Section */}
                      <div className="mt-4 pt-4 border-t border-gray-100" data-testid="loyalty-voucher-section">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-sm font-medium text-slate-heading flex items-center gap-1.5">
                            <Ticket size={16} className="text-primary-blue" />
                            {tr('lib.loyaltyOrder.loyaltyVoucher')}
                          </span>
                          {isVouchersLoading && (
                            <span className="text-xs text-slate-muted animate-pulse">{tr('common.state.loadingEllipsis')}</span>
                          )}
                        </div>

                        {vouchersError && (
                          <p className="text-xs text-red-600 mb-2" role="alert">{vouchersError}</p>
                        )}

                        {!isVouchersLoading && !vouchersError && availableVouchers.length === 0 && (
                          <p className="text-xs text-slate-muted italic">{tr('bizOrder.noVouchers')}</p>
                        )}

                        {availableVouchers.length > 0 && (
                          <div className="space-y-2">
                            {availableVouchers.map((voucher) => {
                              const isSelected = selectedVoucherId === voucher.id;
                              const serviceMismatch = voucherServiceMismatch(voucher, orderServiceType);
                              const expiresDateStr = voucher.expiresAt
                                ? new Date(voucher.expiresAt).toLocaleDateString('vi-VN')
                                : '';
                              return (
                                <div
                                  key={voucher.id}
                                  className={`flex items-center justify-between gap-3 rounded-lg border p-3 text-xs transition-colors ${
                                    isSelected
                                      ? 'border-primary-blue bg-white ring-1 ring-primary-blue'
                                      : 'border-gray-200 bg-white hover:border-slate-300'
                                  }`}
                                >
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    {voucher.campaignName && (
                                      <p className="line-clamp-2 break-words text-xs font-semibold text-slate-500" title={voucher.campaignName}>
                                        {voucher.campaignName}
                                      </p>
                                    )}
                                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                                      <span className="min-w-0 max-w-full truncate font-bold text-slate-heading font-mono text-sm" title={voucher.code}>{voucher.code}</span>
                                      <span className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-bold text-blue-700">
                                        {voucherDiscountText(voucher)}
                                      </span>
                                    </div>
                                    <p className="text-slate-muted">
                                      {tr('bizOrder.minOrder', { amount: VND_FORMATTER.format(voucher.minimumEligibleBaseShippingFee) })}
                                    </p>
                                    {expiresDateStr && (
                                      <p className="text-xs text-slate-400">
                                        HSD: {expiresDateStr}
                                      </p>
                                    )}
                                    {serviceMismatch && (
                                      <p className="text-xs font-medium text-amber-700">{serviceMismatch}</p>
                                    )}
                                  </div>
                                  <div className="shrink-0">
                                    {isSelected ? (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedVoucherId(null)}
                                        className="whitespace-nowrap rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-slate-50 transition-colors"
                                      >
                                        {tr('bizOrder.deselect')}
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setSelectedVoucherId(voucher.id)}
                                        disabled={Boolean(serviceMismatch)}
                                        className="whitespace-nowrap rounded-md bg-primary-blue px-2.5 py-1 text-xs font-semibold text-white hover:bg-blue-700 transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                                      >
                                        {tr('bizOrder.apply')}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Route Info */}
              {routeInfo && (
                <div className="bg-white rounded-xl p-4 border border-slate-200 flex justify-between items-center animate-in fade-in slide-in-from-bottom-2 duration-500">
                   <div>
                      <p className="text-xs text-slate-muted font-medium mb-1">{tr('bizOrder.fastest')}</p>
                      <p className="text-xl font-bold text-slate-heading">{tr('bizOrder.minutes', { count: Math.round(activeOrder ? routeInfo.duration / 60 : (pricingQuote?.durationMinutes ?? routeInfo.duration / 60)) })}</p>
                   </div>
                   <div className="text-right">
                      <p className="text-xs text-slate-muted mb-1">{tr('bizOrder.distance')}</p>
                      <p className="font-semibold text-slate-heading">{(activeOrder ? routeInfo.distance / 1000 : (pricingQuote?.distanceKm ?? routeInfo.distance / 1000)).toFixed(1)} km</p>
                   </div>

                   <div className="sr-only" aria-live="polite">
                     {isPricingQuoteLoading ? tr('bizOrder.updatingFee') : pricingQuoteError}
                   </div>
                </div>
              )}

              {(isPricingQuoteLoading || pricingQuote || pricingQuoteError) && (
                <div className="rounded-xl border border-border-strong/60 bg-white px-4 py-3 text-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
                  {isPricingQuoteLoading ? (
                    <p className="text-slate-muted">{tr('bizOrder.updatingFeeEllipsis')}</p>
                  ) : pricingQuoteError ? (
                    <p className="text-red-600" role="alert">{pricingQuoteError}</p>
                  ) : pricingQuote ? (
                    <div className="space-y-2">
                      {pricingQuoteHasAdjustments && (
                        <div className="flex items-center justify-between text-slate-body">
                          <span>
                            {tr('bizOrder.baseFare', { km: pricingQuote.distanceKm.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) })}
                          </span>
                          <span className="font-semibold text-slate-heading">
                            {VND_FORMATTER.format(pricingQuoteFareBeforeAdjustments)}đ
                          </span>
                        </div>
                      )}
                      <p className="rounded-md bg-slate-50 px-2 py-1.5 text-xs text-slate-muted">
                        {tr('bizOrder.quoteFor', { count: pricingQuote.packageCount, kg: pricingQuote.totalWeightKg.toFixed(1), cbm: pricingQuote.totalVolumeCbm.toFixed(3) })}
                      </p>
                      {(pricingQuote.peakFee ?? (pricingQuote.peakTime ? pricingQuote.surgeFee : 0)) > 0 && (
                        <div className="flex items-center justify-between rounded-md bg-white px-2 py-1.5 text-orange-700 border border-slate-200">
                          <span className="font-medium">{tr('bizOrder.peakFee')}</span>
                          <span className="font-semibold">+{VND_FORMATTER.format(pricingQuote.peakFee ?? pricingQuote.surgeFee)}đ</span>
                        </div>
                      )}
                      {(pricingQuote.rainFee ?? 0) > 0 && (
                        <div className="flex items-center justify-between rounded-md bg-white px-2 py-1.5 text-sky-700 border border-slate-200">
                          <span className="font-medium">
                            {tr('bizOrder.rain', { mm: (pricingQuote.rainMmPerHour ?? 0).toLocaleString('vi-VN', { maximumFractionDigits: 1 }), rate: Math.round((pricingQuote.rainSurchargeRate ?? 0) * 100) })}
                          </span>
                          <span className="font-semibold">+{VND_FORMATTER.format(pricingQuote.rainFee ?? 0)}đ</span>
                        </div>
                      )}
                      {(pricingQuote.demandFee ?? 0) > 0 && (
                        <div className="flex items-center justify-between rounded-md bg-white px-2 py-1.5 text-orange-700 border border-slate-200">
                          <span className="font-medium">
                            {tr('bizOrder.demand', { rate: Math.round((pricingQuote.demandSurchargeRate ?? 0) * 100) })}
                          </span>
                          <span className="font-semibold">+{VND_FORMATTER.format(pricingQuote.demandFee ?? 0)}đ</span>
                        </div>
                      )}
                      {(pricingQuote.tierDiscountAmount ?? 0) > 0 && (
                        <div className="flex items-center justify-between rounded-md bg-white px-2 py-1.5 text-emerald-700 border border-slate-200">
                          <span className="font-medium">
                            {tr('bizOrder.tierDiscount', { tier: trValue('enums.tier', pricingQuote.tier, pricingQuote.tierLabel ?? undefined) || tr('lib.loyaltyOrder.tierFallback'), rate: Math.round((pricingQuote.tierDiscountRate ?? 0) * 100) })}
                          </span>
                          <span className="font-semibold">−{VND_FORMATTER.format(pricingQuote.tierDiscountAmount ?? 0)}đ</span>
                        </div>
                      )}
                      {(pricingQuote.loyaltyVoucherAmount ?? 0) > 0 && (
                        <div className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-2 py-1.5 text-blue-700">
                          <span className="font-medium">
                            {tr('bizOrder.loyalty', { code: pricingQuote.loyaltyVoucherCode ? `(${pricingQuote.loyaltyVoucherCode})` : '' })}
                          </span>
                          <span className="font-semibold">−{VND_FORMATTER.format(pricingQuote.loyaltyVoucherAmount ?? 0)}đ</span>
                        </div>
                      )}
                      <div
                        className={`flex items-center justify-between text-slate-body ${
                          pricingQuoteHasAdjustments || (pricingQuote.loyaltyVoucherAmount ?? 0) > 0 ? 'border-t border-border-strong/60 pt-2' : ''
                        }`}
                      >
                        <span className={pricingQuoteHasAdjustments || (pricingQuote.loyaltyVoucherAmount ?? 0) > 0 ? 'font-medium text-slate-heading' : ''}>{tr('lib.loyaltyOrder.total')}</span>
                        <span className="font-bold text-lg text-primary-blue">{VND_FORMATTER.format(pricingQuote.shippingFee)}đ</span>
                      </div>
                      {pricingQuote.quoteExpiresAt && (
                        <p className="text-xs text-slate-muted">
                          {tr('bizOrder.quoteHold', { time: new Date(pricingQuote.quoteExpiresAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) })}
                        </p>
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Action to open Order Details */}
              {pickup && dropoff && (
                <button 
                  onClick={() => setShowOrderDetails(true)}
                  className="mt-2 w-full py-3.5 bg-white border-2 border-primary-blue text-primary-blue font-bold rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
                >
                  {tr('bizOrder.declare')} <ChevronRight size={18} />
                </button>
              )}

               {/* Tóm tắt & Nút đặt đơn */}
               <div className="mt-auto pt-4">
                 {enterpriseVerifyStatus && enterpriseVerifyStatus !== 'APPROVED' && (
                   <p className={`mb-3 rounded-lg px-3 py-2 text-sm ${enterpriseVerifyStatus === 'REJECTED' ? 'bg-white text-red-700' : 'bg-white text-amber-800'}`} role="status">
                     {enterpriseVerifyStatus === 'REJECTED'
                       ? tr('bizOrder.profileRejected')
                       : tr('bizOrder.profilePending')}
                     <a href="/dashboard/account" className="font-semibold underline">{tr('bizOrder.viewProfile')}</a>
                   </p>
                 )}
                 {orderFormError && (
                   <p className="mb-3 rounded-lg bg-white px-3 py-2 text-sm text-red-700 border border-slate-200" role="alert">
                     {orderFormError}
                   </p>
                 )}
                 {orderDetails && (
                   <div className="mb-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm" role="status">
                     <div className="flex justify-between gap-2">
                       <span className="text-slate-muted">{tr('bizOrder.collectPreview')}</span>
                       <span className="font-bold text-orange-600">
                         {VND_FORMATTER.format(collectGoods + (paymentMethod === 'COD' ? Number(pricingQuote?.shippingFee) || 0 : 0))}đ
                       </span>
                     </div>
                     <p className="mt-0.5 text-xs text-slate-muted">
                       {VND_FORMATTER.format(collectGoods)}đ {tr('bizOrder.collectPreviewGoods')}
                       {paymentMethod === 'COD' && ` + ${VND_FORMATTER.format(Number(pricingQuote?.shippingFee) || 0)}đ ${tr('bizOrder.collectPreviewShipping')}`}
                     </p>
                   </div>
                 )}
                 <div className="flex justify-between items-end mb-4 px-2">
                    <span className="text-slate-muted font-medium">{tr('bizOrder.estimatedTotal')}</span>
                    <span className="text-2xl font-bold text-orange-500">
                      {pricingQuote ? `${VND_FORMATTER.format(pricingQuote.shippingFee)}đ` : '0đ'}
                    </span>
                 </div>
                 <button
                   onClick={handleCreateOrder}
                   disabled={!pickup || !dropoff || !orderDetails || isSubmitting || isPricingQuoteLoading || !pricingQuote || walletShortfall > 0 || !isEnterpriseApproved}
                   className={`w-full py-3.5 rounded-xl font-bold text-white transition-colors shadow-lg flex items-center justify-center gap-2 ${
                   pickup && dropoff && orderDetails && pricingQuote && !isSubmitting && !isPricingQuoteLoading && walletShortfall <= 0 && isEnterpriseApproved
                    ? 'bg-primary-blue hover:bg-blue-700 shadow-slate-900/10'
                    : 'bg-gray-300 cursor-not-allowed shadow-none'
                 }`}>
                    {isSubmitting ? (
                      <>
                        <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                        {tr('common.state.processing')}
                      </>
                    ) : (
                      tr('bizOrder.create')
                    )}
                 </button>
              </div>
            </div>
          </>
          )}
        </div>
      </div>

      {/* Right panel - Map Area */}
      <div className="order-first md:order-none h-[35dvh] md:h-auto flex-none md:flex-1 min-w-0 relative bg-gray-100 overflow-hidden">

        {/* Sliding Location Details Panel — mobile phủ toàn màn hình vì dải bản đồ quá thấp. */}
        {showOrderDetails && (
          <div className="fixed inset-0 z-[60] md:absolute md:inset-auto md:top-0 md:left-0 md:h-full md:z-20">
            <OrderDetailsPanel
              // Panel bị gỡ khỏi cây mỗi lần đóng; truyền lại bản đã lưu để mở
              // lại không reset về kiện mặc định.
              initialData={orderDetails}
              onClose={() => setShowOrderDetails(false)}
              onSave={(data) => {
                setOrderDetails(data);
                setShowOrderDetails(false);
              }}
            />
          </div>
        )}

        {MAPBOX_TOKEN ? (
          <>
            <Map
              ref={mapRef}
              {...viewState}
              onMove={(evt: any) => setViewState(evt.viewState)}
              onClick={activeOrder ? undefined : handleMapClick}
              cursor={activeOrder ? 'grab' : 'crosshair'}
              mapStyle="mapbox://styles/mapbox/streets-v12"
            mapboxAccessToken={MAPBOX_TOKEN}
            style={{ width: '100%', height: '100%' }}
            onLoad={(evt: any) => {
              evt.target.addControl(new MapboxLanguage({ defaultLanguage: 'vi' }));
            }}
          >
            {!activeOrder && pickup?.center && (
              <Marker longitude={pickup.center[0]} latitude={pickup.center[1]} color="#2563eb" />
            )}
            {!activeOrder && dropoff?.center && (
              <Marker longitude={dropoff.center[0]} latitude={dropoff.center[1]} color="#f97316" />
            )}
            
            {/* Active Order Markers */}
            {activeOrder && activeOrder.contact && (
              <>
                <Marker longitude={activeOrder.contact.senderLng} latitude={activeOrder.contact.senderLat} color="#2563eb" />
                <Marker longitude={activeOrder.contact.receiverLng} latitude={activeOrder.contact.receiverLat} color="#f97316" />
              </>
            )}
            
            {/* Khi theo dõi một đơn, chỉ hiển thị tài xế của chính đơn đó. */}
            {selectedDriverLocations.map((location) => {
              const isStale = Boolean(location.isStale);
              return (
                <Marker key={location.driverId} longitude={location.lng} latitude={location.lat} anchor="bottom">
                  <div
                    title={isStale ? tr('bizOrder.staleLocation') : tr('bizOrder.liveLocation')}
                    className={`relative cursor-pointer rounded-full border-2 border-white p-2 text-white shadow-lg transition duration-300 hover:scale-110 ${
                      isStale ? 'bg-slate-500' : 'bg-blue-500'
                    }`}
                  >
                    <Truck size={16} strokeWidth={2.5} />
                    {!isStale && <div className="absolute inset-0 animate-ping rounded-full border-2 border-blue-500 opacity-75"></div>}
                  </div>
                </Marker>
              );
            })}

            {/* Drivers Markers */}
            {!activeOrder && drivers.filter(d => d.lat !== null && d.lng !== null && !trackedDriverIds.includes(d.id)).map(driver => (
              <Marker key={driver.id} longitude={driver.lng} latitude={driver.lat} anchor="bottom">
                <div className={`p-2 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.2)] ${
                  driver.status === 'active'
                    ? 'bg-[#00e676]'
                    : driver.status === 'busy'
                      ? 'bg-orange-500'
                      : 'bg-slate-500'
                } text-white relative group cursor-pointer transition duration-300 hover:scale-110 hover:-translate-y-1 border-2 border-white`}>
                  <Truck size={14} strokeWidth={2.5} />
                  {/* Pulse effect for active drivers */}
                  {driver.status === 'active' && (
                    <div className="absolute inset-0 rounded-full border-2 border-[#00e676] animate-ping opacity-75"></div>
                  )}
                  {/* Tooltip */}
                  <div className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 w-max px-3 py-2 bg-ink/90 backdrop-blur-sm text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl border border-slate-700/50">
                    <p className="font-bold text-sm mb-0.5">{driver.name}</p>
                    <div className="flex items-center gap-1.5 opacity-90">
                      <div className={`w-1.5 h-1.5 rounded-full ${
                        driver.status === 'active'
                          ? 'bg-[#00e676]'
                          : driver.status === 'busy'
                            ? 'bg-orange-400'
                            : 'bg-slate-400'
                      }`} />
                      <p>{
                        driver.status === 'active' ? tr('enums.driverStatus.AVAILABLE') :
                        driver.status === 'busy' ? tr('bizOrder.delivering') : tr('enums.driverStatus.OFFLINE')
                      }</p>
                    </div>
                    {/* Tooltip Arrow */}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-900/90" />
                  </div>
                </div>
              </Marker>
            ))}

            {/* Base Route (Dark Blue) */}
            {routeData && (
              <Source id="route-base" type="geojson" data={{ type: 'Feature', properties: {}, geometry: routeData }}>
                <Layer
                  id="route-base-layer"
                  type="line"
                  source="route-base"
                  layout={{
                    'line-join': 'round',
                    'line-cap': 'round'
                  }}
                  paint={{
                    'line-color': '#13497e', // blue-800 của thang thương hiệu
                    'line-width': 5
                  }}
                />
              </Source>
            )}

            {/* Animated Route Overlay (Light Blue) */}
            {animatedRoute && (
              <Source id="route-animated" type="geojson" data={{ type: 'Feature', properties: {}, geometry: animatedRoute }}>
                <Layer
                  id="route-animated-layer"
                  type="line"
                  source="route-animated"
                  layout={{
                    'line-join': 'round',
                    'line-cap': 'round'
                  }}
                  paint={{
                    'line-color': '#93c5fd', // Light blue
                    'line-width': 5
                  }}
                />
              </Source>
            )}

            {/* Lộ trình RIÊNG cho từng tài xế đang theo dõi (đơn nhiều kiện có
                thể đang được nhiều tài xế cầm cùng lúc) — mỗi tài xế 1 cặp
                Source/Layer id riêng, không dùng chung route-base/route-animated
                ở trên (chỗ đó chỉ phục vụ bản xem trước lúc tạo đơn). */}
            {activeOrder && Object.entries(driverRoutes).map(([driverId, { routeData: driverRouteData }]) => (
              driverRouteData && (
                <Source
                  key={driverId}
                  id={`route-driver-${driverId}`}
                  type="geojson"
                  data={{ type: 'Feature', properties: {}, geometry: driverRouteData }}
                >
                  <Layer
                    id={`route-driver-${driverId}-base`}
                    type="line"
                    source={`route-driver-${driverId}`}
                    layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                    paint={{ 'line-color': '#13497e', 'line-width': 5, 'line-opacity': 0.3 }}
                  />
                  <Layer
                    id={`route-driver-${driverId}-overlay`}
                    type="line"
                    source={`route-driver-${driverId}`}
                    layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                    paint={{ 'line-color': '#2563eb', 'line-width': 4, 'line-opacity': 0.9 }}
                  />
                </Source>
              )
            ))}
          </Map>
          </>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
             <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mb-4 animate-pulse" />
             <h2 className="text-xl font-bold text-slate-heading">{tr('bizOrder.mapPending')}</h2>
             <p className="text-slate-muted mt-2 max-w-sm">
               {tr.rich('bizOrder.mapToken', { b: (chunks) => <strong>{chunks}</strong> })}
             </p>
          </div>
        )}
      </div>
    </div>
  );
}
