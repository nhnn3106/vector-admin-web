'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';

const MAX_MAPBOX_QUERY_LENGTH = 256;
const MAX_MAPBOX_QUERY_TOKENS = 20;

function countMapboxQueryTokens(query: string) {
  return query.trim().split(/[\s,./#-]+/u).filter(Boolean).length;
}

interface LocationInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onSelect'> {
  dotColorClass: string;
  dotBgClass: string;
  hoverTextClass: string;
  showBorder?: boolean;
  rightIcon?: React.ReactNode;
  onSelectLocation?: (location: any | null) => void;
  proximity?: [number, number] | null;
  initialValue?: string;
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
  initialValue,
  onChange: onChangeProp,
  onInput: onInputProp,
  onFocus: onFocusProp,
  onBlur: onBlurProp,
  id,
  name,
  ...props
}: LocationInputProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSelectedLocation, setHasSelectedLocation] = useState(false);
  const [isInputEditable, setIsInputEditable] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const selectedQueryRef = useRef<string | null>(null);
  const hasSelectedLocationRef = useRef(false);

  useEffect(() => {
    if (initialValue && !query) {
      setQuery(initialValue);
      selectedQueryRef.current = initialValue;
      hasSelectedLocationRef.current = true;
      setHasSelectedLocation(true);
    }
  }, [initialValue]);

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
      const trimmedQuery = query.trim();

      if (!trimmedQuery) {
        setResults([]);
        setIsOpen(false);
        setSearchError(null);
        return;
      }

      if (selectedQueryRef.current === trimmedQuery) {
        selectedQueryRef.current = null;
        return;
      }
      selectedQueryRef.current = null;

      const tokenCount = countMapboxQueryTokens(trimmedQuery);
      if (trimmedQuery.length > MAX_MAPBOX_QUERY_LENGTH || tokenCount > MAX_MAPBOX_QUERY_TOKENS) {
        setResults([]);
        setIsOpen(true);
        setSearchError(
          `Địa chỉ quá dài. Vui lòng nhập tối đa ${MAX_MAPBOX_QUERY_TOKENS} từ hoặc số.`,
        );
        return;
      }

      setIsLoading(true);
      setSearchError(null);
      try {
        const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
        if (!MAPBOX_TOKEN) throw new Error("Missing Mapbox Token");

        let url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(trimmedQuery)}.json?access_token=${MAPBOX_TOKEN}&country=vn&language=vi&autocomplete=true&limit=5`;
        if (proximity) {
          url += `&proximity=${proximity[0]},${proximity[1]}`;
        }

        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || `Mapbox returned HTTP ${res.status}`);
        }

        setResults(data.features || []);
        setIsOpen(true);
      } catch (error) {
        console.error("Error fetching locations:", error);
        setResults([]);
        setIsOpen(true);
        setSearchError(error instanceof Error ? error.message : 'Không thể tìm kiếm địa điểm.');
      } finally {
        setIsLoading(false);
      }
    };

    const debounceTimer = setTimeout(fetchLocations, 300);
    return () => clearTimeout(debounceTimer);
  }, [query]);

  const handleQueryEdited = (nextQuery: string) => {
    selectedQueryRef.current = null;
    setQuery(nextQuery);
    setSearchError(null);
    setResults([]);
    setIsOpen(false);

    if (hasSelectedLocationRef.current) {
      hasSelectedLocationRef.current = false;
      setHasSelectedLocation(false);
      onSelectLocation?.(null);
    }
  };

  const handleSelect = (feature: any) => {
    // Mapbox already returns the complete canonical address. Re-prepending text
    // the user typed can duplicate administrative parts of the address.
    const finalAddress = feature.place_name;

    selectedQueryRef.current = finalAddress.trim();
    hasSelectedLocationRef.current = true;
    setQuery(finalAddress);
    setSearchError(null);
    setHasSelectedLocation(true);
    setIsOpen(false);
    onSelectLocation?.({ ...feature, place_name: finalAddress });
  };

  return (
    <div className={`relative ${className}`} ref={wrapperRef}>
      <div className="flex items-center gap-3 cursor-pointer group">
        <div className={`w-5 h-5 rounded-full flex items-center justify-center relative z-10 ${dotBgClass}`}>
          <div className={`w-2 h-2 rounded-full ${dotColorClass}`} />
        </div>
        <div className={`min-w-0 flex-1 border-b pb-2 ${showBorder ? 'border-gray-100' : 'border-transparent'}`}>
          <input
            {...props}
            type="text"
            id={id}
            name={name ?? `${id ?? 'location'}-mapbox-search`}
            // Keep the standard hint as well as blocking the field only while it
            // receives focus. Chrome can otherwise override autocomplete="off"
            // with its Saved info popup for an address-like field.
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            readOnly={!isInputEditable}
            className={`w-full text-sm text-slate-heading placeholder:text-slate-muted bg-transparent outline-none border-none p-0 transition-colors ${hoverTextClass}`}
            value={query}
            onChange={(e) => {
              handleQueryEdited(e.target.value);
              onChangeProp?.(e);
            }}
            onInput={(e) => {
              handleQueryEdited(e.currentTarget.value);
              onInputProp?.(e);
            }}
            onFocus={(event) => {
              const input = event.currentTarget;
              // Chrome evaluates autofill when the field gains focus. Deferring
              // editability until the next task prevents its native popup while
              // preserving normal click, keyboard, and Mapbox interactions.
              window.setTimeout(() => {
                if (document.activeElement === input) {
                  setIsInputEditable(true);
                }
              }, 0);
              if (results.length > 0) setIsOpen(true);
              onFocusProp?.(event);
            }}
            onBlur={(event) => {
              setIsInputEditable(false);
              onBlurProp?.(event);
            }}
            maxLength={Math.min(props.maxLength ?? MAX_MAPBOX_QUERY_LENGTH, MAX_MAPBOX_QUERY_LENGTH)}
            aria-invalid={Boolean(searchError)}
          />
        </div>
        {rightIcon && <div className="text-gray-400">{rightIcon}</div>}
      </div>

      {query.trim() && !hasSelectedLocation && !searchError && (
        <p className="ml-8 mt-1 text-xs text-slate-muted" role="status">
          Chọn một gợi ý từ Mapbox để xác nhận vị trí.
        </p>
      )}

      {/* Autocomplete Dropdown */}
      {isOpen && (query.trim() !== '') && (
        <div className="absolute top-full left-8 right-0 mt-2 bg-white rounded-xl shadow-lg border border-gray-100 z-50 max-h-60 overflow-y-auto custom-scrollbar py-2">
          {searchError ? (
            <div className="px-4 py-3 text-sm text-red-600" role="alert">{searchError}</div>
          ) : isLoading ? (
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
