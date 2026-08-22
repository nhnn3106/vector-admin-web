'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, MoreVertical, Truck, Locate } from 'lucide-react';
import Map, { Source, Layer, Marker } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';

// @ts-ignore
import MapboxLanguage from '@mapbox/mapbox-gl-language';
import { useSearchParams } from 'next/navigation';
import { LocationInput } from '@/components/ui/LocationInput';
import { OrderDetailsPanel } from '@/components/ui/OrderDetailsPanel';
import { OrderTrackingPanel } from '@/components/ui/OrderTrackingPanel';
import { useGetMeQuery } from '@/features/auth/api/authApi';
import { useRealTimeServices } from '@/hooks/useRealTimeServices';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ''; // Read from env
const VND_FORMATTER = new Intl.NumberFormat('vi-VN');

type PricingQuote = {
  shippingFee: number;
  currency: string;
  distanceKm: number;
  durationMinutes: number;
  baseFare: number;
  distanceFee: number;
  serviceMultiplier: number;
  surgeMultiplier: number;
  surgeFee: number;
  peakTime: boolean;
};

export default function DashboardPage() {
  const searchParams = useSearchParams();
  const [drivers, setDrivers] = useState<{id: string, name: string, status: string, lat: number, lng: number}[]>([]);

  // Base coordinates for HCMC center (Tan Binh/Phu Nhuan area)
  const baseLat = 10.81;
  const baseLng = 106.65;

  useEffect(() => {
    fetch('/api/v1/drivers')
      .then(res => res.json())
      .then(data => {
        const driversList = Array.isArray(data) ? data : (data.data && Array.isArray(data.data) ? data.data : null);
        if (driversList) {
          const mappedDrivers = driversList.map((d: any) => {
            return {
              id: d.id,
              name: d.fullName || `Tài xế`,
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
  
  // Location specific details
  const [pickupDetails, setPickupDetails] = useState({ name: '', phone: '', addressType: 'Mặt tiền/mặt phố', notes: '' });
  const [dropoffDetails, setDropoffDetails] = useState({ name: '', phone: '', addressType: 'Mặt tiền/mặt phố', notes: '', cod: 0 });

  const [routeData, setRouteData] = useState<any>(null);
  const [routeProgress, setRouteProgress] = useState<number>(0);
  const [routeInfo, setRouteInfo] = useState<{distance: number, duration: number} | null>(null);
  const [pricingQuote, setPricingQuote] = useState<PricingQuote | null>(null);
  const [isPricingQuoteLoading, setIsPricingQuoteLoading] = useState(false);
  const [pricingQuoteError, setPricingQuoteError] = useState<string | null>(null);
  
  const [showOrderDetails, setShowOrderDetails] = useState(false);
  const [orderDetails, setOrderDetails] = useState<any>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeOrder, setActiveOrder] = useState<any>(null);
  const [driverLocation, setDriverLocation] = useState<{lat: number, lng: number} | null>(null);
  const [orderFormError, setOrderFormError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const mapRef = useRef<any>(null);

  // Auto-load order if trackOrderId is in URL or event is received
  useEffect(() => {
    const trackOrderId = searchParams.get('trackOrderId');
    if (trackOrderId) {
      fetch(`/api/v1/orders/${trackOrderId}`)
        .then(res => res.json())
        .then(d => { if (d?.data) setActiveOrder(d.data); })
        .catch(err => console.error('Failed to load track order:', err));
    }

    const handleOrderAccepted = (event: any) => {
      const orderId = event.detail?.orderId;
      if (orderId) {
        fetch(`/api/v1/orders/${orderId}`)
          .then(res => res.json())
          .then(d => { if (d?.data) setActiveOrder(d.data); })
          .catch(err => console.error('Failed to load accepted order:', err));
      }
    };

    window.addEventListener('OrderAcceptedEvent', handleOrderAccepted);
    return () => {
      window.removeEventListener('OrderAcceptedEvent', handleOrderAccepted);
    };
  }, [searchParams]);

  // Fetch current user profile to get enterprise address
  const { data: userProfileData } = useGetMeQuery();

  useEffect(() => {
    if (userProfileData?.data?.enterpriseProfile && !pickup) {
      const enterprise = userProfileData.data.enterpriseProfile;
      if (enterprise.longitude && enterprise.latitude && enterprise.streetAddress) {
        const defaultPickup = {
          center: [enterprise.longitude, enterprise.latitude],
          place_name: enterprise.streetAddress,
          text: enterprise.companyLegalName || 'Địa chỉ doanh nghiệp',
        };
        setPickup(defaultPickup);
        setPickupDetails(prev => ({
          ...prev,
          name: enterprise.companyLegalName || '',
        }));
        setViewState(prev => ({
          ...prev,
          longitude: enterprise.longitude as number,
          latitude: enterprise.latitude as number,
          zoom: 14
        }));
      }
    }
  }, [userProfileData]);

  // All real-time WebSocket connections managed by a single hook
  useRealTimeServices({
    activeOrder,
    onDriverLocation: (data) => {
      // Update driver list locations
      setDrivers(prev => prev.map(d =>
        d.id === data.driverId ? { ...d, lat: data.latitude, lng: data.longitude } : d
      ));
      // If this is the active order's assigned driver, update driverLocation state
      if (activeOrder && activeOrder.histories) {
        const assignedHistory = activeOrder.histories.find((h: any) => h.status === 'ASSIGNED');
        if (assignedHistory && assignedHistory.driverId === data.driverId) {
          setDriverLocation({ lat: data.latitude, lng: data.longitude });
        }
      }
    },
    onIncidentAlert: (data) => {
      console.log('Received Incident Alert:', data);
      // Show an alert immediately (you can replace this with a better UI toast later)
      alert(`${data.title}\n\n${data.message}`);
      // Optional: Update driver status to 'offline' visually
      if (data.type === 'NETWORK_ISSUE' && data.driverId) {
        setDrivers(prev => prev.map(d =>
          d.id === data.driverId ? { ...d, status: 'offline' } : d
        ));
      }
    },
    onOrderStatusChanged: (orderId, newStatus) => {
      // Re-fetch full order to get latest histories
      fetch(`/api/v1/orders/${orderId}`)
        .then(res => res.json())
        .then(d => { if (d?.data) setActiveOrder(d.data); })
        .catch(error => console.error('Error fetching updated order status:', error));
    },
  });

  const handlePickupSelect = (feature: any) => {
    setPickup(feature);
    setOrderFormError(null);
    setForcePickupAddress(undefined); // Reset forced address on manual select
    if (feature && feature.center) {
      setViewState((prev) => ({ ...prev, longitude: feature.center[0], latitude: feature.center[1], zoom: 14 }));
    }
  };

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Trình duyệt không hỗ trợ Geolocation');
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
          alert('Không thể xác định địa chỉ từ toạ độ hiện tại.');
        }
      } catch (error) {
        console.error("Error reverse geocoding:", error);
        alert('Có lỗi xảy ra khi lấy địa chỉ.');
      } finally {
        setIsLocating(false);
      }
    }, (error) => {
      setIsLocating(false);
      alert('Không thể lấy vị trí hiện tại: ' + error.message);
    }, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000
    });
  };

  const handleDropoffSelect = (feature: any) => {
    setDropoff(feature);
    setOrderFormError(null);
    if (feature && feature.center) {
      setViewState((prev) => ({ ...prev, longitude: feature.center[0], latitude: feature.center[1], zoom: 14 }));
    }
  };

  const [driverRouteFetched, setDriverRouteFetched] = useState(false);

  useEffect(() => {
    if (pickup?.center && dropoff?.center && MAPBOX_TOKEN) {
      const fetchRoute = async () => {
        try {
          // Use driving-traffic profile for shortest travel time considering live traffic
          const res = await fetch(
            `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${pickup.center.join(',')};${dropoff.center.join(',')}?geometries=geojson&access_token=${MAPBOX_TOKEN}`
          );
          const data = await res.json();
          if (data.routes && data.routes.length > 0) {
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
          console.error("Error fetching route", error);
        }
      };
      fetchRoute();
    } else if (!activeOrder) {
      setRouteData(null);
      setRouteInfo(null);
      setRouteProgress(0);
      setDriverRouteFetched(false);
    }
  }, [pickup, dropoff, activeOrder]);

  // Track last fetched location for throttling Mapbox API
  const lastDriverFetchLoc = useRef<{lat: number, lng: number} | null>(null);
  
  // Helper to calculate distance (meters)
  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371e3;
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLon = (lon2 - lon1) * (Math.PI / 180);
    const a = Math.sin(dLat/2)*Math.sin(dLat/2) + Math.cos(lat1*(Math.PI/180))*Math.cos(lat2*(Math.PI/180))*Math.sin(dLon/2)*Math.sin(dLon/2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  };

  // Fetch route from assigned driver to pickup location
  useEffect(() => {
    if (activeOrder && activeOrder.contact && driverLocation && MAPBOX_TOKEN) {
      // If order is completed, don't route
      if (activeOrder.status === 'DELIVERED' || activeOrder.status === 'CANCELLED') {
        setRouteData(null);
        return;
      }

      // Check if we need to fetch (either first time, or driver moved > 50 meters)
      let shouldFetch = false;
      if (!lastDriverFetchLoc.current) {
        shouldFetch = true;
      } else {
        const dist = getDistance(driverLocation.lat, driverLocation.lng, lastDriverFetchLoc.current.lat, lastDriverFetchLoc.current.lng);
        if (dist > 50) shouldFetch = true;
      }

      if (!shouldFetch) return;

      const fetchDriverRoute = async () => {
        try {
          // Determine target location based on status
          const isDelivering = activeOrder.status === 'PICKED_UP' || activeOrder.status === 'IN_TRANSIT';
          const targetLng = isDelivering ? activeOrder.contact.receiverLng : activeOrder.contact.senderLng;
          const targetLat = isDelivering ? activeOrder.contact.receiverLat : activeOrder.contact.senderLat;
          
          const res = await fetch(
            `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${driverLocation.lng},${driverLocation.lat};${targetLng},${targetLat}?geometries=geojson&access_token=${MAPBOX_TOKEN}`
          );
          const data = await res.json();
          if (data.routes && data.routes.length > 0) {
            setRouteData(data.routes[0].geometry);
            setRouteInfo({
              distance: data.routes[0].distance,
              duration: data.routes[0].duration
            });
            
            // Only fit bounds on first fetch
            if (!lastDriverFetchLoc.current && mapRef.current) {
              const bounds = [
                [Math.min(driverLocation.lng, targetLng), Math.min(driverLocation.lat, targetLat)],
                [Math.max(driverLocation.lng, targetLng), Math.max(driverLocation.lat, targetLat)]
              ] as [[number, number], [number, number]];
              mapRef.current.fitBounds(bounds, { padding: 60, duration: 1000 });
            }

            
            lastDriverFetchLoc.current = { lat: driverLocation.lat, lng: driverLocation.lng };
          }
        } catch (error) {
          console.error("Error fetching driver route", error);
        }
      };
      fetchDriverRoute();
    } else if (!activeOrder) {
      lastDriverFetchLoc.current = null;
    }
  }, [activeOrder, driverLocation]);

  useEffect(() => {
    if (!pickup?.center || !dropoff?.center) {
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
        const response = await fetch('/api/v1/orders/quote', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            pickup: { latitude: pickup.center[1], longitude: pickup.center[0] },
            dropoff: { latitude: dropoff.center[1], longitude: dropoff.center[0] },
            serviceType,
          }),
        });
        const payload = await response.json().catch(() => null);

        if (!response.ok || !payload?.data) {
          throw new Error(payload?.message || 'Không thể tính phí vận chuyển.');
        }

        setPricingQuote(payload.data as PricingQuote);
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;

        setPricingQuote(null);
        setPricingQuoteError(
          error instanceof Error ? error.message : 'Không thể tính phí vận chuyển.',
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsPricingQuoteLoading(false);
        }
      }
    };

    fetchPricingQuote();
    return () => controller.abort();
  }, [pickup, dropoff, orderDetails?.serviceType]);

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
      return 'Vui lòng chọn địa điểm lấy hàng hợp lệ.';
    }

    if (!dropoff || !hasValidCoordinates(dropoff)) {
      return 'Vui lòng chọn địa điểm giao hàng hợp lệ.';
    }

    if (!dropoffDetails.name.trim()) {
      return 'Vui lòng nhập tên người nhận.';
    }

    const receiverPhoneDigits = dropoffDetails.phone.replace(/\D/g, '');
    if (receiverPhoneDigits.length < 9 || receiverPhoneDigits.length > 11) {
      return 'Số điện thoại người nhận không hợp lệ.';
    }

    if (!Number.isFinite(Number(dropoffDetails.cod)) || Number(dropoffDetails.cod) < 0) {
      return 'Tiền COD phải là một số không âm.';
    }

    if (!orderDetails || !Array.isArray(orderDetails.items) || orderDetails.items.length === 0) {
      return 'Vui lòng khai báo ít nhất một kiện hàng.';
    }

    const hasInvalidItem = orderDetails.items.some((item: any) =>
      !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1 ||
      ['weight', 'length', 'width', 'height'].some(
        (field) => !Number.isFinite(Number(item[field])) || Number(item[field]) <= 0,
      ) ||
      !Number.isFinite(Number(item.declaredValue)) || Number(item.declaredValue) < 0,
    );

    if (hasInvalidItem) {
      return 'Mỗi kiện hàng cần có số lượng, cân nặng, kích thước và giá trị khai báo hợp lệ.';
    }

    return null;
  };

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
        const payload = {
        customerId: userProfileData?.data?.id,
        paymentMethod: 'COD',
        codAmount: dropoffDetails.cod,
        serviceType: orderDetails.serviceType,
        priorityType: 'NORMAL',
        notes: dropoffDetails.notes,
        items: orderDetails.items.map((i: any) => ({
          itemName: 'Kiện hàng', // DTO expects itemName
          quantity: i.quantity,
          weight: i.weight,
          length: i.length,
          width: i.width,
          height: i.height,
          isFragile: i.isFragile,
          declaredValue: i.declaredValue
        })),
        contact: {
          senderName: pickupDetails.name || 'Người gửi mặc định',
          senderPhone: pickupDetails.phone || '0901234567',
          senderAddress: pickup.place_name,
          senderLat: pickup.center[1],
          senderLng: pickup.center[0],
          receiverName: dropoffDetails.name,
          receiverPhone: dropoffDetails.phone,
          receiverAddress: dropoff.place_name,
          receiverLat: dropoff.center[1],
          receiverLng: dropoff.center[0]
        }
      };

      const response = await fetch('/api/v1/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        const validationMessages = data?.data && typeof data.data === 'object'
          ? Object.values(data.data).join(' ')
          : null;
        throw new Error(validationMessages || data?.message || 'Không thể tạo đơn hàng.');
      }

      const createdOrder = data.data;

      // Set active tracking order
      setActiveOrder(createdOrder);

      // Reset form
      setPickup(null);
      setDropoff(null);
      setOrderDetails(null);
      setDropoffDetails({ name: '', phone: '', addressType: 'Mặt tiền/mặt phố', notes: '', cod: 0 });

    } catch (error) {
      console.error(error);
      setOrderFormError(error instanceof Error ? error.message : 'Có lỗi xảy ra khi tạo đơn hàng.');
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

  return (
    <div className="flex-1 min-w-0 flex h-full bg-surface-paper overflow-hidden">
      {/* Left panel - Booking Form or Tracking Panel */}
      <div className="w-[400px] flex-shrink-0 flex flex-col h-full bg-surface-paper z-10 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
        {activeOrder ? (
          <OrderTrackingPanel 
            order={activeOrder} 
            onBack={() => {
              setActiveOrder(null);
              setRouteData(null);
              setRouteInfo(null);
            }} 
          />
        ) : (
          <>
            {/* Header */}
            <div className="bg-[#00264d] text-white p-6 rounded-br-3xl">
              <h1 className="text-xl font-bold">Giao hàng xe tải</h1>
            </div>

            {/* Form Content */}
            <div className="flex-1 overflow-y-auto custom-scrollbar p-4 flex flex-col gap-4 mt-2">
              
              {/* Route Section */}
              <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40">
                <h3 className="font-bold text-slate-heading mb-4">Lộ trình</h3>
                
                <div className="flex flex-col gap-6 relative">
                  {/* Connecting line */}
                  <div className="absolute left-2.5 top-3 bottom-3 w-px bg-gray-200" />
                  
                  <div className="flex flex-col gap-3">
                    <LocationInput
                      id="pickup-input"
                      dotBgClass="bg-blue-100"
                      dotColorClass="bg-blue-600"
                      hoverTextClass="group-hover:text-primary-blue"
                      placeholder="Bạn muốn lấy hàng ở đâu?"
                      rightIcon={
                        <div className="flex items-center gap-1">
                          <button 
                            type="button" 
                            disabled={isLocating}
                            onClick={(e) => { e.preventDefault(); handleGetCurrentLocation(); }}
                            className={`p-1 transition-colors rounded ${isLocating ? 'text-blue-400 bg-blue-50 cursor-not-allowed' : 'hover:text-blue-600 hover:bg-blue-100 bg-blue-50 text-blue-500'}`}
                            title="Lấy vị trí hiện tại của thiết bị"
                          >
                            {isLocating ? <div className="w-4 h-4 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div> : <Locate size={16} />}
                          </button>
                          <ChevronRight size={16} />
                        </div>
                      }
                      onSelectLocation={handlePickupSelect}
                      proximity={dropoff?.center || [viewState.longitude, viewState.latitude]}
                      initialValue={userProfileData?.data?.enterpriseProfile?.streetAddress || ''}
                      externalValue={forcePickupAddress}
                    />
                  </div>

                  <div className="flex flex-col gap-3">
                    <LocationInput
                      id="dropoff-input"
                      dotBgClass="bg-orange-100"
                      dotColorClass="bg-orange-500"
                      hoverTextClass="group-hover:text-orange-500"
                      placeholder="Bạn muốn giao hàng đến đâu?"
                      showBorder={false}
                      rightIcon={<MoreVertical size={16} />}
                      onSelectLocation={handleDropoffSelect}
                      proximity={pickup?.center || [viewState.longitude, viewState.latitude]}
                    />
                  </div>
                </div>
              </div>

              {/* Thông tin người nhận */}
              {dropoff && (
                <div className="bg-white rounded-xl p-4 shadow-sm border border-border-strong/40 animate-in fade-in slide-in-from-top-2">
                  <h3 className="font-bold text-slate-heading mb-4">Thông tin người nhận</h3>
                  <div className="space-y-3">
                    <div className="flex gap-2">
                       <input type="text" required minLength={2} maxLength={100} placeholder="Tên người nhận *" value={dropoffDetails.name} onChange={e => { setDropoffDetails(p => ({...p, name: e.target.value})); setOrderFormError(null); }} className="min-w-0 flex-1 text-sm border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>
                       <input type="tel" required inputMode="tel" minLength={9} maxLength={20} placeholder="Số điện thoại *" value={dropoffDetails.phone} onChange={e => { setDropoffDetails(p => ({...p, phone: e.target.value})); setOrderFormError(null); }} className="min-w-0 flex-1 text-sm border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>
                    </div>
                    <input type="text" placeholder="Ghi chú địa chỉ (VD: Mặt tiền, Hẻm...)" value={dropoffDetails.notes} onChange={e => setDropoffDetails(p => ({...p, notes: e.target.value}))} className="w-full text-sm border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>
                    <div className="flex items-center gap-3 bg-orange-50/50 p-2.5 rounded-lg border border-orange-100">
                      <span className="text-sm font-medium text-slate-heading whitespace-nowrap">Thu hộ COD (VNĐ)</span>
                      <input type="number" placeholder="0" value={dropoffDetails.cod || ''} onChange={e => setDropoffDetails(p => ({...p, cod: Number(e.target.value)}))} className="min-w-0 flex-1 text-sm text-right font-bold text-orange-600 border border-gray-200 rounded-lg p-2.5 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"/>
                    </div>
                  </div>
                </div>
              )}

              {/* Route Info */}
              {routeInfo && (
                <div className="bg-blue-50 rounded-xl p-4 border border-blue-100 flex justify-between items-center animate-in fade-in slide-in-from-bottom-2 duration-500">
                   <div>
                      <p className="text-xs text-blue-600 font-medium uppercase tracking-wider mb-1">Đường đi nhanh nhất</p>
                      <p className="text-xl font-bold text-slate-heading">{Math.round((pricingQuote?.durationMinutes ?? routeInfo.duration / 60))} phút</p>
                   </div>
                   <div className="text-right">
                      <p className="text-xs text-slate-muted mb-1">Khoảng cách</p>
                      <p className="font-semibold text-slate-heading">{(pricingQuote?.distanceKm ?? routeInfo.distance / 1000).toFixed(1)} km</p>
                   </div>

                   <div className="sr-only" aria-live="polite">
                     {isPricingQuoteLoading ? 'Đang cập nhật phí vận chuyển' : pricingQuoteError}
                   </div>
                </div>
              )}

              {(isPricingQuoteLoading || pricingQuote || pricingQuoteError) && (
                <div className="rounded-xl border border-border-strong/60 bg-white px-4 py-3 text-sm animate-in fade-in slide-in-from-bottom-2 duration-300">
                  {isPricingQuoteLoading ? (
                    <p className="text-slate-muted">Đang cập nhật phí vận chuyển…</p>
                  ) : pricingQuoteError ? (
                    <p className="text-red-600" role="alert">{pricingQuoteError}</p>
                  ) : pricingQuote ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-slate-body">
                        <span>Phí vận chuyển</span>
                        <span className="font-semibold text-slate-heading">{VND_FORMATTER.format(pricingQuote.shippingFee)}đ</span>
                      </div>
                      {pricingQuote.surgeMultiplier > 1 && (
                        <div className="flex items-center justify-between rounded-md bg-orange-50 px-2 py-1.5 text-orange-700">
                          <span className="font-medium">Phụ phí giờ cao điểm ×{pricingQuote.surgeMultiplier}</span>
                          <span className="font-semibold">+{VND_FORMATTER.format(pricingQuote.surgeFee)}đ</span>
                        </div>
                      )}
                      {!pricingQuote.peakTime && (
                        <p className="text-xs text-slate-muted">Giá hiện tại chưa bao gồm phụ phí giờ cao điểm.</p>
                      )}
                    </div>
                  ) : null}
                </div>
              )}

              {/* Action to open Order Details */}
              {pickup && dropoff && (
                <button 
                  onClick={() => setShowOrderDetails(true)}
                  className="mt-2 w-full py-3.5 bg-white border-2 border-primary-blue text-primary-blue font-bold rounded-xl hover:bg-blue-50 transition-colors flex items-center justify-center gap-2"
                >
                  Khai báo thông tin đơn hàng <ChevronRight size={18} />
                </button>
              )}

               {/* Tóm tắt & Nút đặt đơn */}
               <div className="mt-auto pt-4">
                 {orderFormError && (
                   <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
                     {orderFormError}
                   </p>
                 )}
                 {orderDetails && Number(dropoffDetails.cod) > 0 && orderDetails.items.reduce((sum: number, item: any) => sum + (Number(item.declaredValue) || 0), 0) < Number(dropoffDetails.cod) && (
                   <p className="mb-3 rounded-lg bg-orange-50 px-3 py-2 text-sm text-orange-700 flex items-start gap-1.5 border border-orange-100" role="alert">
                     <span className="text-sm leading-none mt-0.5">⚠️</span>
                     Lưu ý: Tổng giá trị khai giá đang thấp hơn tiền thu hộ COD. Nếu xảy ra sự cố, hãng chỉ đền bù tối đa theo giá trị Khai giá.
                   </p>
                 )}
                 <div className="flex justify-between items-end mb-4 px-2">
                    <span className="text-slate-muted font-medium">Phí vận chuyển (Tạm tính)</span>
                    <span className="text-2xl font-bold text-orange-500">
                      {pricingQuote ? `${VND_FORMATTER.format(pricingQuote.shippingFee)}đ` : '0đ'}
                    </span>
                 </div>
                 <button 
                   onClick={handleCreateOrder}
                   disabled={!pickup || !dropoff || !orderDetails || isSubmitting || isPricingQuoteLoading || !pricingQuote}
                   className={`w-full py-3.5 rounded-xl font-bold text-white transition-colors shadow-lg flex items-center justify-center gap-2 ${
                   pickup && dropoff && orderDetails && pricingQuote && !isSubmitting && !isPricingQuoteLoading
                    ? 'bg-primary-blue hover:bg-blue-700 shadow-blue-500/30' 
                    : 'bg-gray-300 cursor-not-allowed shadow-none'
                 }`}>
                    {isSubmitting ? (
                      <>
                        <span className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></span>
                        Đang xử lý...
                      </>
                    ) : (
                      'Tạo Đơn Hàng'
                    )}
                 </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Right panel - Map Area */}
      <div className="flex-1 min-w-0 relative bg-gray-100 overflow-hidden">
        
        {/* Sliding Location Details Panel */}
        {showOrderDetails && (
          <div className="absolute top-0 left-0 h-full z-20">
            <OrderDetailsPanel 
              initialData={orderDetails}
              initialCod={Number(dropoffDetails.cod)}
              onClose={() => setShowOrderDetails(false)}
              onSave={(data) => {
                setOrderDetails(data);
                setShowOrderDetails(false);
              }}
            />
          </div>
        )}

        {MAPBOX_TOKEN ? (
          <Map
            ref={mapRef}
            {...viewState}
            onMove={(evt: any) => setViewState(evt.viewState)}
            mapStyle="mapbox://styles/mapbox/streets-v12"
            mapboxAccessToken={MAPBOX_TOKEN}
            style={{ width: '100%', height: '100%' }}
            onLoad={(evt: any) => {
              evt.target.addControl(new MapboxLanguage({ defaultLanguage: 'vi' }));
            }}
          >
            {pickup?.center && (
              <Marker longitude={pickup.center[0]} latitude={pickup.center[1]} color="#2563eb" />
            )}
            {dropoff?.center && (
              <Marker longitude={dropoff.center[0]} latitude={dropoff.center[1]} color="#f97316" />
            )}
            
            {/* Active Order Markers */}
            {activeOrder && activeOrder.contact && (
              <>
                <Marker longitude={activeOrder.contact.senderLng} latitude={activeOrder.contact.senderLat} color="#2563eb" />
                <Marker longitude={activeOrder.contact.receiverLng} latitude={activeOrder.contact.receiverLat} color="#f97316" />
              </>
            )}
            
            {/* Real-time Driver Marker */}
            {driverLocation && (
              <Marker longitude={driverLocation.lng} latitude={driverLocation.lat} anchor="bottom">
                <div className="p-2 rounded-full shadow-lg bg-blue-500 text-white relative group cursor-pointer transition-all duration-300 hover:scale-110 border-2 border-white">
                  <Truck size={16} strokeWidth={2.5} />
                  <div className="absolute inset-0 rounded-full border-2 border-blue-500 animate-ping opacity-75"></div>
                </div>
              </Marker>
            )}

            {/* Drivers Markers */}
            {drivers.filter(d => d.lat !== null && d.lng !== null).map(driver => (
              <Marker key={driver.id} longitude={driver.lng} latitude={driver.lat} anchor="bottom">
                <div className={`p-2 rounded-full shadow-[0_4px_12px_rgba(0,0,0,0.2)] ${
                  driver.status === 'active'
                    ? 'bg-[#00e676]'
                    : driver.status === 'busy'
                      ? 'bg-orange-500'
                      : 'bg-slate-500'
                } text-white relative group cursor-pointer transition-all duration-300 hover:scale-110 hover:-translate-y-1 border-2 border-white`}>
                  <Truck size={14} strokeWidth={2.5} />
                  {/* Pulse effect for active drivers */}
                  {driver.status === 'active' && (
                    <div className="absolute inset-0 rounded-full border-2 border-[#00e676] animate-ping opacity-75"></div>
                  )}
                  {/* Tooltip */}
                  <div className="absolute bottom-[calc(100%+8px)] left-1/2 -translate-x-1/2 w-max px-3 py-2 bg-slate-900/90 backdrop-blur-sm text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl border border-slate-700/50">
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
                        driver.status === 'active' ? 'Sẵn sàng' :
                        driver.status === 'busy' ? 'Đang giao hàng' : 'Ngoại tuyến'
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
                    'line-color': '#1e3a8a', // Dark blue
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
          </Map>
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6">
             <div className="w-20 h-20 bg-gray-200 rounded-full flex items-center justify-center mb-4 animate-pulse" />
             <h2 className="text-xl font-bold text-slate-heading">Bản đồ đang chờ cấu hình</h2>
             <p className="text-slate-muted mt-2 max-w-sm">
               Vui lòng thêm <strong>NEXT_PUBLIC_MAPBOX_TOKEN</strong> vào file .env để hiển thị bản đồ.
             </p>
          </div>
        )}
      </div>

    </div>
  );
}
