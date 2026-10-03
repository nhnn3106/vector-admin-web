'use client';

import React, { useRef, useState } from 'react';
import { X, Plus, Trash, Weight, Maximize, Scale, Package } from 'lucide-react';

type NumericField = 'weight' | 'quantity' | 'length' | 'width' | 'height' | 'declaredValue';

interface OrderItem {
  id: number;
  itemName?: string;
  // Numeric fields are kept as raw strings while editing so the user can type
  // freely (including a temporarily empty or invalid value); they are validated
  // below and converted back to numbers on save.
  weight: string;
  length: string;
  width: string;
  height: string;
  quantity: string;
  isFragile: boolean;
  /** Hàng có chiều: chỉ được xoay quanh trục đứng khi xếp thùng. */
  keepUpright: boolean;
  declaredValue: string;
}

export type TemperatureRequirement = 'AMBIENT' | 'CHILLED' | 'FROZEN';

export const TEMPERATURE_OPTIONS: { value: TemperatureRequirement; label: string }[] = [
  { value: 'AMBIENT', label: 'Hàng thường' },
  { value: 'CHILLED', label: 'Hàng mát 0–8°C (xe bảo ôn)' },
  { value: 'FROZEN', label: 'Hàng đông ≤ −18°C (xe đông lạnh)' },
];

interface OrderDetailsPanelProps {
  /** Bản đã lưu lần trước (kết quả onSave); không có thì bắt đầu bằng một kiện mặc định. */
  initialData?: any;
  initialCod?: number;
  onClose: () => void;
  onSave: (data: any) => void;
}

const NUMERIC_RULES: Record<NumericField, { label: string; min: number; integer: boolean }> = {
  weight: { label: 'Trọng lượng', min: 0.1, integer: false },
  quantity: { label: 'Số kiện vật lý', min: 1, integer: true },
  length: { label: 'Chiều dài', min: 1, integer: true },
  width: { label: 'Chiều rộng', min: 1, integer: true },
  height: { label: 'Chiều cao', min: 1, integer: true },
  declaredValue: { label: 'Giá trị khai giá', min: 0, integer: true },
};

const toNumber = (raw: string) => Number(String(raw).trim().replace(',', '.'));

// Kiện dễ vỡ phải khai giá trị > 0 (cơ sở bồi thường khi vỡ) — order-service cũng chặn.
const validateItemField = (item: OrderItem, field: NumericField): string | null => {
  const message = validateNumericField(field, item[field]);
  if (message) return message;
  if (field === 'declaredValue' && item.isFragile && toNumber(item.declaredValue) <= 0) {
    return 'Hàng dễ vỡ phải khai giá trị lớn hơn 0 để làm cơ sở bồi thường.';
  }
  return null;
};

const validateNumericField = (field: NumericField, raw: string): string | null => {
  const rule = NUMERIC_RULES[field];
  const value = String(raw ?? '').trim();

  if (!value) return `${rule.label} không được để trống.`;
  if (!/^\d+([.,]\d+)?$/.test(value)) return `${rule.label} chỉ được nhập số.`;

  const num = toNumber(value);
  if (!Number.isFinite(num)) return `${rule.label} chỉ được nhập số.`;
  if (rule.integer && !Number.isInteger(num)) return `${rule.label} phải là số nguyên.`;
  if (num < rule.min) return `${rule.label} phải lớn hơn hoặc bằng ${rule.min}.`;

  return null;
};

export function OrderDetailsPanel({ initialData, initialCod, onClose, onSave }: OrderDetailsPanelProps) {
  const nextItemId = useRef(0);
  const createItem = (item: Partial<OrderItem> = {}): OrderItem => ({
    id: nextItemId.current++,
    itemName: 'Kiện tiêu chuẩn',
    weight: '1',
    length: '10',
    width: '10',
    height: '10',
    quantity: '1',
    isFragile: false,
    keepUpright: false,
    declaredValue: '0',
    ...item,
  });

  const [items, setItems] = useState<OrderItem[]>(() => {
    if (initialData?.items) return initialData.items.map((item: any, index: number) => createItem({
      itemName: item.itemName || `Quy cách ${index + 1}`,
      weight: String(item.weight ?? ''),
      length: String(item.length ?? ''),
      width: String(item.width ?? ''),
      height: String(item.height ?? ''),
      quantity: String(item.quantity ?? ''),
      isFragile: !!item.isFragile,
      keepUpright: !!item.keepUpright,
      declaredValue: String(item.declaredValue ?? ''),
    }));
    return [createItem({ declaredValue: String(initialCod || 0) })];
  });
  const [serviceType, setServiceType] = useState(() => initialData?.serviceType || 'STANDARD');
  // Một mức nhiệt cho cả đơn: xe lạnh chỉ có một vùng nhiệt, không chở chung hàng khác mức.
  const [temperatureRequirement, setTemperatureRequirement] = useState<TemperatureRequirement>(
    () => initialData?.temperatureRequirement || 'AMBIENT',
  );
  // A field's error stays hidden until the user has touched it, or until they
  // try to save while something is still invalid.
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [showAllErrors, setShowAllErrors] = useState(false);

  // Number inputs here always carry a pre-filled default (weight: 1, size: 10...).
  // Without this, clicking in just places the caret next to the existing digit
  // instead of replacing it, so typing merges into it (e.g. "1" + "90" -> "190" in
  // the wrong order, like "00190") instead of overwriting.
  const selectOnFocus = (e: React.FocusEvent<HTMLInputElement>) => e.target.select();

  const handleItemChange = (index: number, field: string, value: any) => {
    setItems((prev: OrderItem[]) => {
      const newItems = [...prev];
      newItems[index] = { ...newItems[index], [field]: value };
      return newItems;
    });
  };

  const markTouched = (item: OrderItem, field: NumericField) =>
    setTouched((prev) => ({ ...prev, [`${item.id}-${field}`]: true }));

  const handleNumericChange = (index: number, item: OrderItem, field: NumericField, value: string) => {
    handleItemChange(index, field, value);
    markTouched(item, field);
  };

  const errorFor = (item: OrderItem, field: NumericField): string | null => {
    const message = validateItemField(item, field);
    if (!message) return null;
    // Bật "dễ vỡ" mà chưa khai giá trị thì báo ngay, không đợi chạm vào ô giá trị.
    if (field === 'declaredValue' && item.isFragile) return message;
    return showAllErrors || touched[`${item.id}-${field}`] ? message : null;
  };

  const inputClass = (hasError: boolean, extra = '') =>
    `w-full text-sm p-2.5 border rounded-lg outline-none bg-white focus:ring-1 ${
      hasError ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-primary-blue'
    } ${extra}`;

  const handleAddItem = () => {
    setItems((prev: OrderItem[]) => [...prev, createItem({ itemName: `Quy cách ${prev.length + 1}` })]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev: OrderItem[]) => prev.filter((_: OrderItem, i: number) => i !== index));
  };

  const hasErrors = items.some((item: OrderItem) =>
    (Object.keys(NUMERIC_RULES) as NumericField[]).some((field) => validateItemField(item, field) !== null),
  );

  const handleSave = () => {
    if (hasErrors) {
      setShowAllErrors(true);
      return;
    }

    onSave({
      items: items.map((item: OrderItem) => ({
        itemName: item.itemName,
        isFragile: item.isFragile,
        keepUpright: item.keepUpright,
        temperatureRequirement,
        weight: toNumber(item.weight),
        length: toNumber(item.length),
        width: toNumber(item.width),
        height: toNumber(item.height),
        quantity: toNumber(item.quantity),
        declaredValue: toNumber(item.declaredValue),
      })),
      serviceType,
      temperatureRequirement,
    });
  };

  const declaredTotal = items.reduce(
    (sum: number, item: OrderItem) => sum + ((toNumber(item.declaredValue) || 0) * (toNumber(item.quantity) || 0)),
    0,
  );

  return (
    <div className="w-[450px] h-full bg-white shadow-[4px_0_24px_rgba(0,0,0,0.1)] flex flex-col z-20 animate-in slide-in-from-left duration-300 border-l border-gray-100">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <h2 className="font-bold text-slate-heading text-lg flex items-center gap-2">
          <Package className="text-primary-blue" size={20} /> Thông tin đơn hàng
        </h2>
        <button
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 transition-colors p-1"
        >
          <X size={20} />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 flex flex-col gap-6 bg-gray-50/50">

        {/* Dịch vụ */}
        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
          <h3 className="font-semibold text-slate-heading mb-3 text-sm">Loại dịch vụ</h3>
          <select value={serviceType} onChange={(e) => setServiceType(e.target.value)}
            className="w-full p-3 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-blue outline-none text-slate-heading font-medium cursor-pointer">
            <option value="STANDARD">Giao hàng Tiêu Chuẩn</option>
            <option value="EXPRESS">Giao hàng Hỏa Tốc</option>
          </select>

          <h3 className="font-semibold text-slate-heading mt-4 mb-3 text-sm">Nhiệt độ hàng (cả đơn)</h3>
          <select value={temperatureRequirement} onChange={(e) => setTemperatureRequirement(e.target.value as TemperatureRequirement)}
            className="w-full p-3 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-blue outline-none text-slate-heading font-medium cursor-pointer">
            {TEMPERATURE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </select>
          {temperatureRequirement !== 'AMBIENT' && (
            <p className="mt-2 text-xs text-slate-muted">
              Hàng lạnh chỉ đi xe lạnh đã được duyệt và có phụ phí. Hàng khác nhiệt độ cần tạo đơn riêng.
            </p>
          )}
        </div>

        {/* Hàng hoá */}
        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-semibold text-slate-heading text-sm">Quy cách kiện hàng</h3>
              <p className="mt-1 text-xs text-slate-muted">Mỗi quy cách có thể sinh nhiều kiện vật lý cùng kích thước; hệ thống tạo mã riêng cho từng kiện.</p>
            </div>
            <button onClick={handleAddItem} className="text-primary-blue hover:text-blue-700 text-sm flex items-center gap-1 font-medium bg-blue-50 px-2 py-1 rounded-md">
              <Plus size={16} /> Thêm quy cách
            </button>
          </div>

          <div className="space-y-4">
            {items.map((item: OrderItem, idx: number) => (
              <div key={item.id} className="bg-gray-50 p-4 rounded-xl border border-gray-200 relative">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-sm font-bold text-slate-heading">Quy cách {idx + 1}</span>
                  {items.length > 1 && (
                    <button onClick={() => handleRemoveItem(idx)} className="text-red-500 hover:text-red-600 p-1 hover:bg-red-50 rounded">
                      <Trash size={16} />
                    </button>
                  )}
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-muted font-medium mb-1.5 block">Tên kiện hàng</label>
                  <input type="text" maxLength={100} value={item.itemName || ''} onChange={(e) => handleItemChange(idx, 'itemName', e.target.value)}
                    className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-blue outline-none bg-white" placeholder="Ví dụ: Áo thun size M - chị Lan" />
                  <p className="mt-1 text-[11px] text-slate-muted">Tài xế thấy tên này khi lấy/giao để nhận đúng kiện.</p>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Weight size={14}/> Trọng lượng (kg)</label>
                    <input type="text" inputMode="decimal" value={item.weight}
                      onChange={(e) => handleNumericChange(idx, item, 'weight', e.target.value)}
                      onBlur={() => markTouched(item, 'weight')} onFocus={selectOnFocus}
                      className={inputClass(!!errorFor(item, 'weight'))} />
                    {errorFor(item, 'weight') && <p className="mt-1 text-xs text-red-500">{errorFor(item, 'weight')}</p>}
                  </div>
                  <div>
                    <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Package size={14}/> Số kiện vật lý</label>
                    <input type="text" inputMode="numeric" value={item.quantity}
                      onChange={(e) => handleNumericChange(idx, item, 'quantity', e.target.value)}
                      onBlur={() => markTouched(item, 'quantity')} onFocus={selectOnFocus}
                      className={inputClass(!!errorFor(item, 'quantity'))} />
                    {errorFor(item, 'quantity') && <p className="mt-1 text-xs text-red-500">{errorFor(item, 'quantity')}</p>}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Maximize size={14}/> Kích thước (D x R x C cm)</label>
                  <div className="flex items-start gap-2">
                    {([['length', 'D'], ['width', 'R'], ['height', 'C']] as [NumericField, string][]).map(([field, placeholder], fieldIdx) => (
                      <React.Fragment key={field}>
                        {fieldIdx > 0 && <span className="text-gray-400 text-xs font-medium pt-3.5">x</span>}
                        <div className="flex-1 min-w-0">
                          <input type="text" inputMode="numeric" value={item[field]} placeholder={placeholder}
                            onChange={(e) => handleNumericChange(idx, item, field, e.target.value)}
                            onBlur={() => markTouched(item, field)} onFocus={selectOnFocus}
                            className={inputClass(!!errorFor(item, field), 'text-center')} />
                          {errorFor(item, field) && <p className="mt-1 text-xs text-red-500">{errorFor(item, field)}</p>}
                        </div>
                      </React.Fragment>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Scale size={14}/> Giá trị khai giá / kiện (VNĐ)</label>
                  <input type="text" inputMode="numeric" value={item.declaredValue}
                    onChange={(e) => handleNumericChange(idx, item, 'declaredValue', e.target.value)}
                    onBlur={() => markTouched(item, 'declaredValue')} onFocus={selectOnFocus}
                    className={inputClass(!!errorFor(item, 'declaredValue'), 'font-semibold text-slate-heading')} />
                  {errorFor(item, 'declaredValue') && <p className="mt-1 text-xs text-red-500">{errorFor(item, 'declaredValue')}</p>}
                </div>

                <div className="mt-4 flex items-center">
                  <label className="flex items-center cursor-pointer group">
                    <div className="relative">
                      <input type="checkbox" className="sr-only"
                        checked={item.isFragile}
                        onChange={(e) => handleItemChange(idx, 'isFragile', e.target.checked)} />
                      <div className={`block w-10 h-6 rounded-full transition-colors duration-300 ${item.isFragile ? 'bg-primary-blue' : 'bg-gray-300'}`}></div>
                      <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform duration-300 ${item.isFragile ? 'translate-x-4' : ''}`}></div>
                    </div>
                    <span className="ml-3 text-sm font-medium text-slate-heading group-hover:text-primary-blue transition-colors">Hàng dễ vỡ</span>
                  </label>
                  <label className="ml-6 flex items-center cursor-pointer group">
                    <div className="relative">
                      <input type="checkbox" className="sr-only"
                        checked={item.keepUpright}
                        onChange={(e) => handleItemChange(idx, 'keepUpright', e.target.checked)} />
                      <div className={`block w-10 h-6 rounded-full transition-colors duration-300 ${item.keepUpright ? 'bg-primary-blue' : 'bg-gray-300'}`}></div>
                      <div className={`absolute left-1 top-1 bg-white w-4 h-4 rounded-full transition-transform duration-300 ${item.keepUpright ? 'translate-x-4' : ''}`}></div>
                    </div>
                    <span className="ml-3 text-sm font-medium text-slate-heading group-hover:text-primary-blue transition-colors">Giữ thẳng đứng</span>
                  </label>
                </div>
                {item.isFragile && (
                  <p className="mt-2 text-[11px] text-slate-muted">Kiện dễ vỡ không bị xếp hàng khác đè lên; có phí thao tác theo kiện.</p>
                )}
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-gray-100 bg-white shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
        {showAllErrors && hasErrors && (
          <p className="text-xs text-red-500 font-medium mb-3">Vui lòng kiểm tra lại các trường số đang báo đỏ ở trên.</p>
        )}
        {initialCod !== undefined && initialCod > 0 && !hasErrors && declaredTotal < initialCod && (
          <p className="text-xs text-orange-700 font-medium mb-3 bg-orange-50 p-2.5 rounded-lg flex items-start gap-1.5 border border-orange-100">
            <span className="text-sm leading-none mt-0.5">⚠️</span>
            Lưu ý: Tổng giá trị khai giá ({declaredTotal.toLocaleString('vi-VN')}đ) đang thấp hơn tiền thu hộ COD. Nếu xảy ra sự cố, hãng chỉ đền bù tối đa theo giá trị Khai giá.
          </p>
        )}
        <button
          onClick={handleSave}
          className="w-full py-3.5 rounded-xl font-bold text-white bg-primary-blue hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20"
        >
          Xác nhận thông tin đơn
        </button>
      </div>
    </div>
  );
}
