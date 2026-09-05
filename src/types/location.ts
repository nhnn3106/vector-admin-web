// Location Service Types

export interface DriverLocation {
  driverId: string;
  longitude: number;
  latitude: number;
  lastSeenAt: string;
  ageSeconds: number;
  /** The driver has not sent a location update within the live freshness window. */
  isStale: boolean;
}
