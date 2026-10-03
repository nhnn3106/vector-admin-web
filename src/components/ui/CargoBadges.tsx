'use client';

/** Nhãn hàng đặc thù của một món hàng (OrderItemResponse): lạnh / dễ vỡ / giữ thẳng đứng. */
export function CargoBadges({ item }: { item: { isFragile?: boolean | null; keepUpright?: boolean | null; temperatureRequirement?: string | null } }) {
  const badges: { label: string; className: string }[] = [];
  if (item.temperatureRequirement === 'FROZEN') badges.push({ label: 'Đông lạnh ≤ −18°C', className: 'bg-sky-50 text-sky-700' });
  if (item.temperatureRequirement === 'CHILLED') badges.push({ label: 'Hàng mát 0–8°C', className: 'bg-cyan-50 text-cyan-700' });
  if (item.isFragile) badges.push({ label: 'Dễ vỡ', className: 'bg-amber-50 text-amber-700' });
  if (item.keepUpright) badges.push({ label: 'Giữ thẳng đứng', className: 'bg-violet-50 text-violet-700' });
  if (badges.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {badges.map((badge) => (
        <span key={badge.label} className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${badge.className}`}>
          {badge.label}
        </span>
      ))}
    </div>
  );
}
