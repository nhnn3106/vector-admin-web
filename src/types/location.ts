// Location Service Types

export interface DriverLocation {
  driverId: string;
  longitude: number;
  latitude: number;
  lastSeenAt: string;
  ageSeconds: number;
}
