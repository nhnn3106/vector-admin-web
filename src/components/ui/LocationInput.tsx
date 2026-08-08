'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';

interface LocationInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onSelect'> {
  dotColorClass: string;
  dotBgClass: string;
  hoverTextClass: string;
  showBorder?: boolean;
  rightIcon?: React.ReactNode;
  onSelectLocation?: (location: any) => void;
  proximity?: [number, number] | null;
}

export function LocationInput({
  dotColorClass,
  dotBgClass,
  hoverTextClass,
  showBorder = true,
  rightIcon,
  className = '',
  onSelectLocation,
  proximity,
  ...props
}: LocationInputProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const isSelectingRef = useRef(false);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Fetch locations from Mapbox API with debounce
  useEffect(() => {
    const fetchLocations = async () => {
      if (!query.trim()) {
        setResults([]);
        setIsOpen(false);
        return;
      }

      if (isSelectingRef.current) {
        isSelectingRef.current = false;
        return;
      }

      setIsLoading(true);
      try {
        const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
        if (!MAPBOX_TOKEN) throw new Error("Missing Mapbox Token");

        let url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${MAPBOX_TOKEN}&country=vn&language=vi&autocomplete=true&limit=5`;
        if (proximity) {
          url += `&proximity=${proximity[0]},${proximity[1]}`;
        }

        const res = await fetch(url);
        const data = await res.json();
        setResults(data.features || []);
        setIsOpen(true);
      } catch (error) {
        console.error("Error fetching locations:", error);
      } finally {
        setIsLoading(false);
      }
    };

    const debounceTimer = setTimeout(fetchLocations, 300);
    return () => clearTimeout(debounceTimer);
  }, [query]);

  const handleSelect = (feature: any) => {
    let finalAddress = feature.place_name;
    
    // Smartly preserve house numbers typed by the user if Mapbox only matched the street name
    if (feature.text && query.toLowerCase().includes(feature.text.toLowerCase())) {
      const placeNameLower = feature.place_name.toLowerCase();
      const textLower = feature.text.toLowerCase();
      
      // If Mapbox's place_name starts with the street name, replace it with user's specific typed query
      if (placeNameLower.startsWith(textLower)) {
        finalAddress = query.trim() + feature.place_name.substring(feature.text.length);
      }
    }

    isSelectingRef.current = true;
    setQuery(finalAddress);
    setIsOpen(false);
    if (onSelectLocation) {
      onSelectLocation({ ...feature, place_name: finalAddress });
    }
  };

  return (
    <div className={`relative ${className}`} ref={wrapperRef}>
      <div className="flex items-center gap-3 cursor-pointer group">
        <div className={`w-5 h-5 rounded-full flex items-center justify-center relative z-10 ${dotBgClass}`}>
          <div className={`w-2 h-2 rounded-full ${dotColorClass}`} />
        </div>
        <div className={`flex-1 border-b pb-2 ${showBorder ? 'border-gray-100' : 'border-transparent'}`}>
          <input
            type="text"
            autoComplete="new-password"
            className={`w-full text-sm text-slate-heading placeholder:text-slate-muted bg-transparent outline-none border-none p-0 transition-colors ${hoverTextClass}`}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (props.onChange) props.onChange(e);
            }}
            onFocus={() => {
              if (results.length > 0) setIsOpen(true);
            }}
            {...props}
          />
        </div>
        {rightIcon && <div className="text-gray-400">{rightIcon}</div>}
      </div>

      {/* Autocomplete Dropdown */}
      {isOpen && (query.trim() !== '') && (
        <div className="absolute top-full left-8 right-0 mt-2 bg-white rounded-xl shadow-lg border border-gray-100 z-50 max-h-60 overflow-y-auto custom-scrollbar py-2">
          {isLoading ? (
            <div className="px-4 py-3 text-sm text-gray-500 text-center">Đang tìm kiếm...</div>
          ) : results.length > 0 ? (
            results.map((feature) => (
              <div
                key={feature.id}
                tabIndex={0}
                className="px-4 py-3 hover:bg-gray-50 focus:bg-gray-50 focus:outline-none cursor-pointer flex items-start gap-3 transition-colors"
                onClick={() => handleSelect(feature)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleSelect(feature);
                  }
                }}
              >
                <MapPin size={16} className="text-gray-400 mt-0.5 flex-shrink-0" />
                <div>
                  <p className="text-sm text-slate-heading font-medium">
                    {feature.text}
                  </p>
                  <p className="text-xs text-slate-muted mt-0.5 line-clamp-1">
                    {feature.place_name}
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="px-4 py-3 text-sm text-gray-500 text-center">Không tìm thấy kết quả phù hợp</div>
          )}
        </div>
      )}
    </div>
  );
}
