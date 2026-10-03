/**
 * Hàng đặc thù trên bảng điều phối — cùng quy tắc với dispatcher-service
 * (cargo-requirements.ts): xe chở được mức nhiệt khi năng lực lạnh ĐÃ DUYỆT
 * của xe >= mức kiện cần. Đây là kiểm nhanh trên UI; server vẫn chặn cứng.
 */
import type { OrderItem } from '../types/order';
import type { Vehicle } from '../types/fleet';

export type TemperatureRequirement = 'AMBIENT' | 'CHILLED' | 'FROZEN';
export type Refrigeration = 'NONE' | 'CHILLED' | 'FROZEN';

const RANK: Record<string, number> = { AMBIENT: 0, NONE: 0, CHILLED: 1, FROZEN: 2 };

export const TEMPERATURE_LABELS: Record<TemperatureRequirement, string> = {
  AMBIENT: 'hàng thường',
  CHILLED: 'hàng mát 0–8°C',
  FROZEN: 'hàng đông ≤ −18°C',
};

export const REFRIGERATION_LABELS: Record<Refrigeration, string> = {
  NONE: 'Thùng thường',
  CHILLED: 'Bảo ôn',
  FROZEN: 'Đông lạnh',
};

/** Năng lực lạnh có hiệu lực: chỉ khi admin đã duyệt. */
export function vehicleRefrigeration(vehicle: Pick<Vehicle, 'refrigeration' | 'refrigerationVerified'>): Refrigeration {
  if (vehicle.refrigerationVerified !== true) return 'NONE';
  return vehicle.refrigeration === 'CHILLED' || vehicle.refrigeration === 'FROZEN' ? vehicle.refrigeration : 'NONE';
}

export function canCarry(refrigeration: Refrigeration, temperature: TemperatureRequirement): boolean {
  return RANK[refrigeration] >= RANK[temperature];
}

/** Mức nhiệt của một nhóm món hàng: mức lạnh nhất (một đơn vốn chỉ một mức). */
export function itemsTemperature(items: Pick<OrderItem, 'temperatureRequirement'>[]): TemperatureRequirement {
  return items.reduce<TemperatureRequirement>((acc, item) => {
    const t = (item.temperatureRequirement || 'AMBIENT') as TemperatureRequirement;
    return RANK[t] > RANK[acc] ? t : acc;
  }, 'AMBIENT');
}

/** Kiện giữ thẳng đứng không được nằm ngang để vừa thùng: cao ≤ cao thùng, mặt đáy vừa sàn. */
export function uprightFits(
  item: Pick<OrderItem, 'lengthCm' | 'widthCm' | 'heightCm' | 'length' | 'width' | 'height'>,
  box: { boxLength: number; boxWidth: number; boxHeight: number },
): boolean {
  const dims = itemDims(item);
  const footprint = [dims.length, dims.width].sort((a, b) => a - b);
  const floor = [box.boxLength, box.boxWidth].sort((a, b) => a - b);
  return dims.height <= box.boxHeight && footprint[0] <= floor[0] && footprint[1] <= floor[1];
}

/** Kích thước/khối lượng món hàng: API trả length/width/height/weight; kiểu cũ của UI là *Cm/*Kg. */
export function itemDims(item: Partial<Pick<OrderItem, 'lengthCm' | 'widthCm' | 'heightCm' | 'weightKg' | 'length' | 'width' | 'height' | 'weight'>>) {
  return {
    length: item.lengthCm ?? item.length ?? 0,
    width: item.widthCm ?? item.width ?? 0,
    height: item.heightCm ?? item.height ?? 0,
    weight: item.weightKg ?? item.weight ?? 0,
  };
}
