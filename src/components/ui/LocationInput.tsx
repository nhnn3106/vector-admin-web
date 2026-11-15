'use client';

import React, { useState, useEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';
import { tr } from '@/i18n/runtime';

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
  externalValue?: string;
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
  externalValue,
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

  useEffect(() => {
    if (externalValue) {
      setQuery(externalValue);
      selectedQueryRef.current = externalValue;
      hasSelectedLocationRef.current = true;
      setHasSelectedLocation(true);
    }
  }, [externalValue]);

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

  const sessionTokenRef = useRef<string>('');

  useEffect(() => {
    if (!sessionTokenRef.current && typeof crypto !== 'undefined' && crypto.randomUUID) {
      sessionTokenRef.current = crypto.randomUUID();
    }
  }, []);

  const proxLng = proximity?.[0];
  const proxLat = proximity?.[1];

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

      // If the query is exactly what was selected, don't refetch
      if (selectedQueryRef.current === trimmedQuery) {
        return;
      }

      const tokenCount = countMapboxQueryTokens(trimmedQuery);
      if (trimmedQuery.length > MAX_MAPBOX_QUERY_LENGTH || tokenCount > MAX_MAPBOX_QUERY_TOKENS) {
        setResults([]);
        setIsOpen(true);
        setSearchError(
          tr('ui.locationInput.tooLong', { max: MAX_MAPBOX_QUERY_TOKENS }),
        );
        return;
      }

      setIsLoading(true);
      setSearchError(null);
      try {
        const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
        if (!MAPBOX_TOKEN) throw new Error("Missing Mapbox Token");

        // Use Mapbox Search Box API for much better POI results
        let url = `https://api.mapbox.com/search/searchbox/v1/suggest?q=${encodeURIComponent(trimmedQuery)}&access_token=${MAPBOX_TOKEN}&language=vi&country=vn`;
        
        if (sessionTokenRef.current) {
          url += `&session_token=${sessionTokenRef.current}`;
        }
        if (proxLng !== undefined && proxLat !== undefined) {
          url += `&proximity=${proxLng},${proxLat}`;
        }

        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.message || `Mapbox returned HTTP ${res.status}`);
        }

        // Map suggestions to the format expected by the component
        const mappedResults = (data.suggestions || []).map((s: any) => ({
          id: s.mapbox_id,
          text: s.name,
          place_name: s.place_formatted ? `${s.name}, ${s.place_formatted}` : s.name,
          ...s
        }));

        setResults(mappedResults);
        setIsOpen(true);
      } catch (error) {
        console.error("Error fetching locations:", error);
        setResults([]);
        setIsOpen(true);
        setSearchError(error instanceof Error ? error.message : tr('ui.locationInput.searchFailed'));
      } finally {
        setIsLoading(false);
      }
    };

    const debounceTimer = setTimeout(fetchLocations, 300);
    return () => clearTimeout(debounceTimer);
  }, [query, proxLng, proxLat]);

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

  const handleSelect = async (feature: any) => {
    const finalAddress = feature.place_name;

    selectedQueryRef.current = finalAddress.trim();
    hasSelectedLocationRef.current = true;
    setQuery(finalAddress);
    setSearchError(null);
    setHasSelectedLocation(true);
    setIsOpen(false);
    
    // For Mapbox Search Box API, we need to retrieve the actual coordinates
    if (feature.mapbox_id) {
      try {
        const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
        let retrieveUrl = `https://api.mapbox.com/search/searchbox/v1/retrieve/${feature.mapbox_id}?access_token=${MAPBOX_TOKEN}`;
        if (sessionTokenRef.current) {
          retrieveUrl += `&session_token=${sessionTokenRef.current}`;
        }
        
        const res = await fetch(retrieveUrl);
        const data = await res.json();
        
        if (data.features && data.features.length > 0) {
          const retrievedFeature = data.features[0];
          const coords = retrievedFeature.geometry.coordinates;
          
          onSelectLocation?.({ 
            ...feature, 
            place_name: finalAddress,
            center: coords // [longitude, latitude]
          });
          return;
        }
      } catch (err) {
        console.error("Error retrieving location coordinates:", err);
      }
    }

    // Fallback if no retrieve API is needed or it fails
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
              // editability until right after (via a microtask, not a timer)
              // prevents its native popup while guaranteeing the field is
              // editable before the browser processes the user's next
              // keystroke — a macrotask-based delay can be pushed back by
              // unrelated main-thread work (e.g. a Mapbox GL map mounting
              // alongside this input) and silently swallow typed characters.
              queueMicrotask(() => {
                if (document.activeElement === input) {
                  setIsInputEditable(true);
                }
              });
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
          {tr('ui.locationInput.pickSuggestion')}
        </p>
      )}

      {/* Autocomplete Dropdown */}
      {isOpen && (query.trim() !== '') && (
        <div className="absolute top-full left-8 right-0 mt-2 bg-white rounded-xl shadow-lg border border-gray-100 z-50 max-h-60 overflow-y-auto no-scrollbar py-2">
          {searchError ? (
            <div className="px-4 py-3 text-sm text-red-600" role="alert">{searchError}</div>
          ) : isLoading ? (
            <div className="px-4 py-3 text-sm text-gray-500 text-center">{tr('ui.locationInput.searching')}</div>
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
            <div className="px-4 py-3 text-sm text-gray-500 text-center">{tr('ui.locationInput.noResults')}</div>
          )}
        </div>
      )}
    </div>
  );
}
