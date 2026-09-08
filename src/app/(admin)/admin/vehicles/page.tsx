'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Vehicles roster was merged into the Drivers page — a driver and their vehicle
 * are a 1:1 pair, so a bare vehicle list can no longer be reviewed on its own.
 */
export default function VehiclesPageRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/admin/drivers');
  }, [router]);

  return null;
}
