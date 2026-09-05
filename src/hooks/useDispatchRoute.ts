import { useEffect, useMemo, useState } from 'react';

import { Manifest } from '@/types/dispatch';

type Position = [number, number];

export interface DispatchRouteFeature {
  type: 'Feature';
  properties: Record<string, never>;
  geometry: {
    type: 'LineString';
    coordinates: Position[];
  };
}

const createFallbackRoute = (coordinates: Position[]): DispatchRouteFeature => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates },
});

export function useDispatchRoute(manifest: Manifest | null, accessToken: string) {
  const [route, setRoute] = useState<DispatchRouteFeature | null>(null);
  const coordinates = useMemo<Position[]>(() => {
    if (!manifest) return [];
    return manifest.stops
      .filter((stop) => stop.lat !== null && stop.lng !== null)
      .sort((left, right) => left.sequenceOrder - right.sequenceOrder)
      .map((stop) => [stop.lng!, stop.lat!]);
  }, [manifest]);

  useEffect(() => {
    if (coordinates.length === 0) {
      setRoute(null);
      return;
    }

    const fallback = createFallbackRoute(coordinates);
    if (!accessToken || coordinates.length < 2) {
      setRoute(fallback);
      return;
    }

    const controller = new AbortController();
    const coordinateString = coordinates.map(([longitude, latitude]) => `${longitude},${latitude}`).join(';');

    void fetch(
      `https://api.mapbox.com/directions/v5/mapbox/driving/${coordinateString}?geometries=geojson&overview=full&access_token=${accessToken}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error('Unable to load route');
        return response.json();
      })
      .then((data) => {
        const geometry = data.routes?.[0]?.geometry;
        setRoute(geometry?.type === 'LineString' ? { type: 'Feature', properties: {}, geometry } : fallback);
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return;
        setRoute(fallback);
      });

    return () => controller.abort();
  }, [accessToken, coordinates]);

  return { route, coordinates };
}
