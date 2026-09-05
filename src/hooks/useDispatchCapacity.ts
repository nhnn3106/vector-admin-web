import { useCallback } from 'react';

import { Manifest, VehicleFitResult } from '@/types/dispatch';
import { Order } from '@/types/order';
import { Vehicle } from '@/types/fleet';

export interface DispatchLoad {
  weightKg: number;
  volumeCbm: number;
}

export function useDispatchCapacity() {
  const getOrderDemand = useCallback((order: Order, unitId?: string) => {
    let items = order.items || [];

    if (unitId) {
      const unit = order.shipmentUnits?.find((shipmentUnit) => shipmentUnit.id === unitId);
      const item = items.find((orderItem) => orderItem.id === unit?.orderItemId);
      items = item ? [{ ...item, quantity: 1 }] : [];
    }

    const weightKg = items.reduce((sum, item) => sum + (item.weightKg || 0) * (item.quantity || 1), 0);
    const volumeCbm = items.reduce(
      (sum, item) => sum + ((item.lengthCm || 0) * (item.widthCm || 0) * (item.heightCm || 0) / 1_000_000) * (item.quantity || 1),
      0,
    );
    const maxDimensions = items.reduce(
      (maximum, item) => ({
        length: Math.max(maximum.length, item.lengthCm || 0),
        width: Math.max(maximum.width, item.widthCm || 0),
        height: Math.max(maximum.height, item.heightCm || 0),
      }),
      { length: 0, width: 0, height: 0 },
    );

    return { weightKg, volumeCbm, maxDimensions };
  }, []);

  const getManifestLoad = useCallback((manifest: Manifest): DispatchLoad => {
    return (manifest.stops || []).reduce<DispatchLoad>((load, stop) => {
      if (!['SUCCESS', 'COMPLETED'].includes(stop.status)) return load;
      const direction = stop.stopType === 'PICKUP' ? 1 : stop.stopType === 'DELIVERY' ? -1 : 0;
      return {
        weightKg: Math.max(0, load.weightKg + direction * (stop.weightKg || 0)),
        volumeCbm: Math.max(0, load.volumeCbm + direction * (stop.volumeCbm || 0)),
      };
    }, { weightKg: 0, volumeCbm: 0 });
  }, []);

  const checkVehicleFit = useCallback((order: Order, vehicle: Vehicle, unitId?: string, currentLoad?: DispatchLoad): VehicleFitResult => {
    const demand = getOrderDemand(order, unitId);
    const maxWeightKg = vehicle.maxWeight || 0;
    const maxVolumeCbm = vehicle.boxLength && vehicle.boxWidth && vehicle.boxHeight
      ? vehicle.boxLength * vehicle.boxWidth * vehicle.boxHeight / 1_000_000
      : 0;
    const remainingWeight = maxWeightKg > 0 ? maxWeightKg - (currentLoad?.weightKg || 0) : null;
    const remainingVolume = maxVolumeCbm > 0 ? maxVolumeCbm - (currentLoad?.volumeCbm || 0) : null;
    const reasons: VehicleFitResult['reasons'] = [];

    if (vehicle.status !== 'ACTIVE') reasons.push('inactive_vehicle');
    if (!vehicle.currentDriverId) reasons.push('missing_driver');
    if (remainingWeight !== null && demand.weightKg > remainingWeight) reasons.push('weight');
    if (remainingVolume !== null && demand.volumeCbm > remainingVolume) reasons.push('volume');
    if (vehicle.boxLength && vehicle.boxWidth && vehicle.boxHeight) {
      const box = [vehicle.boxLength, vehicle.boxWidth, vehicle.boxHeight].sort((left, right) => left - right);
      const dimensions = [demand.maxDimensions.length, demand.maxDimensions.width, demand.maxDimensions.height].sort((left, right) => left - right);
      if (dimensions.some((dimension, index) => dimension > box[index])) reasons.push('dimensions');
    }

    return {
      fits: reasons.length === 0,
      reasons,
      isActive: vehicle.status === 'ACTIVE',
      hasDriver: Boolean(vehicle.currentDriverId),
      maxWeightKg,
      maxVolumeCbm,
      demand: { ...demand, maxDims: demand.maxDimensions },
      remaining: { weightKg: remainingWeight, volumeCbm: remainingVolume },
    };
  }, [getOrderDemand]);

  return { getOrderDemand, getManifestLoad, checkVehicleFit };
}
