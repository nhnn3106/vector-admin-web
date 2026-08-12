'use client';

import React, { useState, useEffect, useRef } from 'react';
import { ChevronRight, MoreVertical, Truck } from 'lucide-react';
import Map, { Source, Layer, Marker, MapRef } from 'react-map-gl/mapbox';
import 'mapbox-gl/dist/mapbox-gl.css';

const MOCK_DRIVERS = [
  { id: 'd1', name: 'Nguyễn Văn A', status: 'active', lat: 10.8251, lng: 106.6297 },
  { id: 'd2', name: 'Trần Thị B', status: 'busy', lat: 10.8120, lng: 106.6450 },
  { id: 'd3', name: 'Lê Văn C', status: 'offline', lat: 10.8350, lng: 106.6100 },
  { id: 'd4', name: 'Phạm Văn D', status: 'active', lat: 10.7900, lng: 106.6500 },
  { id: 'd5', name: 'Hoàng Văn E', status: 'active', lat: 10.7800, lng: 106.6800 },
];
// @ts-ignore
import MapboxLanguage from '@mapbox/mapbox-gl-language';
import { LocationInput } from '@/components/ui/LocationInput';
import { LocationDetailsPanel } from '@/components/ui/LocationDetailsPanel';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || ''; // Read from env

export default function DashboardPage() {
  const [viewState, setViewState] = useState({
    longitude: 106.6297, // TPHCM Coordinates
    latitude: 10.8231,
    zoom: 12
  });

  const [pickup, setPickup] = useState<any>(null);
  const [dropoff, setDropoff] = useState<any>(null);
  const [routeData, setRouteData] = useState<any>(null);
  const [routeProgress, setRouteProgress] = useState<number>(0);
  const [routeInfo, setRouteInfo] = useState<{distance: number, duration: number} | null>(null);
  const [activePanel, setActivePanel] = useState<'pickup' | 'dropoff' | null>(null);
  const mapRef = useRef<MapRef>(null);

  const handlePickupSelect = (feature: any) => {
    setPickup(feature);
    if (feature && feature.center) {
      setViewState((prev) => ({ ...prev, longitude: feature.center[0], latitude: feature.center[1], zoom: 14 }));
    }
    // Automatically focus dropoff input
    document.getElementById('dropoff-input')?.focus();
    setActivePanel('pickup');
  };

  const handleDropoffSelect = (feature: any) => {
    setDropoff(feature);
    if (feature && feature.center) {
      setViewState((prev) => ({ ...prev, longitude: feature.center[0], latitude: feature.center[1], zoom: 14 }));
    }
    setActivePanel('dropoff');
  };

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
    } else {
      setRouteData(null);
      setRouteInfo(null);
      setRouteProgress(0);
    }
  }, [pickup, dropoff]);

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

  const animatedRoute = routeData
    ? {
        ...routeData,
        coordinates: routeData.coordinates.slice(0, Math.max(2, Math.floor(routeProgress)))
      }
    : null;

  return (
    <div className="flex-1 flex h-full bg-surface-paper overflow-hidden">
      {/* Left panel - Booking Form */}
      <div className="w-[400px] flex-shrink-0 flex flex-col h-full bg-surface-paper z-10 shadow-[4px_0_24px_rgba(0,0,0,0.02)]">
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
              
              {/* Pickup */}
              <LocationInput
                id="pickup-input"
                dotBgClass="bg-blue-100"
                dotColorClass="bg-blue-600"
                hoverTextClass="group-hover:text-primary-blue"
                placeholder="Bạn muốn lấy hàng ở đâu?"
                rightIcon={<ChevronRight size={16} />}
                onSelectLocation={handlePickupSelect}
                proximity={dropoff?.center || [viewState.longitude, viewState.latitude]}
              />

              {/* Dropoff */}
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

          {/* Route Info */}
          {routeInfo && (
            <div className="bg-blue-50 rounded-xl p-4 border border-blue-100 flex justify-between items-center animate-in fade-in slide-in-from-bottom-2 duration-500">
               <div>
                  <p className="text-xs text-blue-600 font-medium uppercase tracking-wider mb-1">Đường đi nhanh nhất</p>
                  <p className="text-xl font-bold text-slate-heading">{Math.round(routeInfo.duration / 60)} phút</p>
               </div>
               <div className="text-right">
                  <p className="text-xs text-slate-muted mb-1">Khoảng cách</p>
                  <p className="font-semibold text-slate-heading">{(routeInfo.distance / 1000).toFixed(1)} km</p>
               </div>
            </div>
          )}
        </div>
      </div>

      {/* Right panel - Map Area */}
      <div className="flex-1 relative bg-gray-100">
        
        {/* Sliding Location Details Panel */}
        {activePanel && (
          <div className="absolute top-0 left-0 h-full z-20">
            <LocationDetailsPanel 
              type={activePanel}
              onClose={() => setActivePanel(null)}
              onSave={() => setActivePanel(null)}
            />
          </div>
        )}

        {MAPBOX_TOKEN ? (
          <Map
            ref={mapRef}
            {...viewState}
            onMove={evt => setViewState(evt.viewState)}
            mapStyle="mapbox://styles/mapbox/streets-v12"
            mapboxAccessToken={MAPBOX_TOKEN}
            style={{ width: '100%', height: '100%' }}
            onLoad={(evt) => {
              evt.target.addControl(new MapboxLanguage({ defaultLanguage: 'vi' }));
            }}
          >
            {pickup?.center && (
              <Marker longitude={pickup.center[0]} latitude={pickup.center[1]} color="#2563eb" />
            )}
            {dropoff?.center && (
              <Marker longitude={dropoff.center[0]} latitude={dropoff.center[1]} color="#f97316" />
            )}
            
            {/* Drivers Markers */}
            {MOCK_DRIVERS.map(driver => (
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
