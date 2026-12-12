'use client';

import React, { useRef, useState } from 'react';
import { X, Plus, Trash, Weight, Maximize, Scale, Package, TriangleAlert, CircleHelp } from 'lucide-react';
import { tr } from '@/i18n/runtime';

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
  declaredValue: string;
  /** Người nhận đã trả tiền hàng của quy cách này — tài xế không thu tiền hàng. */
  goodsPaid: boolean;
}

interface OrderDetailsPanelProps {
  /** Bản đã lưu lần trước (kết quả onSave); không có thì bắt đầu bằng một kiện mặc định. */
  initialData?: any;
  initialCod?: number;
  onClose: () => void;
  onSave: (data: any) => void;
}

const NUMERIC_RULES: Record<NumericField, { label: string; min: number; integer: boolean }> = {
  weight: { label: tr('ui.orderDetails.field.weight'), min: 0.1, integer: false },
  quantity: { label: tr('ui.orderDetails.field.quantity'), min: 1, integer: true },
  length: { label: tr('ui.orderDetails.field.length'), min: 1, integer: true },
  width: { label: tr('ui.orderDetails.field.width'), min: 1, integer: true },
  height: { label: tr('ui.orderDetails.field.height'), min: 1, integer: true },
  // Giá khai bắt buộc > 0: căn cứ giữ ký quỹ và đền bù, kể cả kiện đã thanh toán.
  declaredValue: { label: tr('ui.orderDetails.field.declaredValue'), min: 1, integer: true },
};

const toNumber = (raw: string) => Number(String(raw).trim().replace(',', '.'));

const validateNumericField = (field: NumericField, raw: string): string | null => {
  const rule = NUMERIC_RULES[field];
  const value = String(raw ?? '').trim();

  if (!value) return tr('ui.orderDetails.rule.required', { label: rule.label });
  if (!/^\d+([.,]\d+)?$/.test(value)) return tr('ui.orderDetails.rule.numeric', { label: rule.label });

  const num = toNumber(value);
  if (!Number.isFinite(num)) return tr('ui.orderDetails.rule.numeric', { label: rule.label });
  if (rule.integer && !Number.isInteger(num)) return tr('ui.orderDetails.rule.integer', { label: rule.label });
  if (num < rule.min) return tr('ui.orderDetails.rule.min', { label: rule.label, min: rule.min });

  return null;
};

export function OrderDetailsPanel({ initialData, initialCod, onClose, onSave }: OrderDetailsPanelProps) {
  const nextItemId = useRef(0);
  const createItem = (item: Partial<OrderItem> = {}): OrderItem => ({
    id: nextItemId.current++,
    itemName: tr('ui.orderDetails.defaultItemName'),
    weight: '1',
    length: '10',
    width: '10',
    height: '10',
    quantity: '1',
    // Để trống buộc doanh nghiệp tự khai giá trị thật.
    declaredValue: '',
    goodsPaid: false,
    ...item,
  });

  const [items, setItems] = useState<OrderItem[]>(() => {
    if (initialData?.items) return initialData.items.map((item: any, index: number) => createItem({
      itemName: item.itemName || tr('ui.orderDetails.specN', { n: index + 1 }),
      weight: String(item.weight ?? ''),
      length: String(item.length ?? ''),
      width: String(item.width ?? ''),
      height: String(item.height ?? ''),
      quantity: String(item.quantity ?? ''),
      declaredValue: String(item.declaredValue ?? ''),
      goodsPaid: Boolean(item.goodsPaid),
    }));
    return [createItem(initialCod ? { declaredValue: String(initialCod) } : {})];
  });
  const [serviceType, setServiceType] = useState(() => initialData?.serviceType || 'STANDARD');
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
    const message = validateNumericField(field, item[field]);
    if (!message) return null;
    return showAllErrors || touched[`${item.id}-${field}`] ? message : null;
  };

  const inputClass = (hasError: boolean, extra = '') =>
    `w-full text-sm p-2.5 border rounded-lg outline-none bg-white focus:ring-1 ${
      hasError ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-primary-blue'
    } ${extra}`;

  // Switch tổng suy ra từ các ô tick: bật khi mọi quy cách đều "Đã thanh toán".
  const allPaid = items.length > 0 && items.every((item) => item.goodsPaid);

  const setAllPaid = (paid: boolean) =>
    setItems((prev: OrderItem[]) => prev.map((item) => ({ ...item, goodsPaid: paid })));

  const handleAddItem = () => {
    // Quy cách mới theo trạng thái switch tổng đang bật/tắt.
    setItems((prev: OrderItem[]) => [
      ...prev,
      createItem({
        itemName: tr('ui.orderDetails.specN', { n: prev.length + 1 }),
        goodsPaid: prev.length > 0 && prev.every((item) => item.goodsPaid),
      }),
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev: OrderItem[]) => prev.filter((_: OrderItem, i: number) => i !== index));
  };

  const hasErrors = items.some((item: OrderItem) =>
    (Object.keys(NUMERIC_RULES) as NumericField[]).some((field) => validateNumericField(field, item[field]) !== null),
  );

  const handleSave = () => {
    if (hasErrors) {
      setShowAllErrors(true);
      return;
    }

    onSave({
      items: items.map((item: OrderItem) => ({
        itemName: item.itemName,
        weight: toNumber(item.weight),
        length: toNumber(item.length),
        width: toNumber(item.width),
        height: toNumber(item.height),
        quantity: toNumber(item.quantity),
        declaredValue: toNumber(item.declaredValue),
        goodsPaid: item.goodsPaid,
      })),
      serviceType,
    });
  };

  const lineValue = (item: OrderItem) => (toNumber(item.declaredValue) || 0) * (toNumber(item.quantity) || 0);
  const declaredTotal = items.reduce((sum: number, item: OrderItem) => sum + lineValue(item), 0);
  // Tiền hàng tài xế thu của người nhận = quy cách chưa "Đã thanh toán".
  const collectTotal = items.reduce((sum: number, item: OrderItem) => sum + (item.goodsPaid ? 0 : lineValue(item)), 0);
  const paidTotal = declaredTotal - collectTotal;
  const formatVnd = (value: number) => value.toLocaleString('vi-VN');

  return (
    <div className="w-full md:w-[450px] h-full bg-white shadow-[4px_0_24px_rgba(0,0,0,0.1)] flex flex-col z-20 animate-in slide-in-from-left duration-300 border-l border-gray-100">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <h2 className="font-bold text-slate-heading text-lg flex items-center gap-2">
          <Package className="text-primary-blue" size={20} /> {tr('ui.orderDetails.title')}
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
          <h3 className="font-semibold text-slate-heading mb-3 text-sm">{tr('ui.orderDetails.serviceType')}</h3>
          <select value={serviceType} onChange={(e) => setServiceType(e.target.value)}
            className="w-full p-3 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-blue outline-none text-slate-heading font-medium cursor-pointer">
            <option value="STANDARD">{tr('ui.orderDetails.standard')}</option>
            <option value="EXPRESS">{tr('ui.orderDetails.express')}</option>
          </select>
        </div>

        {/* Hàng hoá */}
        <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
          <div className="flex justify-between items-center mb-4">
            <div>
              <h3 className="font-semibold text-slate-heading text-sm">{tr('ui.orderDetails.specs')}</h3>
              <p className="mt-1 text-xs text-slate-muted">{tr('ui.orderDetails.specsHint')}</p>
            </div>
            <button onClick={handleAddItem} className="text-primary-blue hover:text-blue-700 text-sm flex items-center gap-1 font-medium bg-white px-2 py-1 rounded-md border border-slate-200">
              <Plus size={16} /> {tr('ui.orderDetails.addSpec')}
            </button>
          </div>

          <div className="space-y-4">
            {items.map((item: OrderItem, idx: number) => (
              <div key={item.id} className="bg-gray-50 p-4 rounded-xl border border-gray-200 relative">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-sm font-bold text-slate-heading">{tr('ui.orderDetails.specN', { n: idx + 1 })}</span>
                  {items.length > 1 && (
                    <button onClick={() => handleRemoveItem(idx)} className="text-red-700 hover:text-red-600 p-1 hover:bg-slate-50 rounded border border-slate-200">
                      <Trash size={16} />
                    </button>
                  )}
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-muted font-medium mb-1.5 block">{tr('ui.orderDetails.itemName')}</label>
                  <input type="text" maxLength={100} value={item.itemName || ''} onChange={(e) => handleItemChange(idx, 'itemName', e.target.value)}
                    className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-blue outline-none bg-white" placeholder={tr('ui.orderDetails.itemNamePlaceholder')} />
                  <p className="mt-1 text-xs text-slate-muted">{tr('ui.orderDetails.itemNameHint')}</p>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Weight size={14}/> {tr('ui.orderDetails.weightKg')}</label>
                    <input type="text" inputMode="decimal" value={item.weight}
                      onChange={(e) => handleNumericChange(idx, item, 'weight', e.target.value)}
                      onBlur={() => markTouched(item, 'weight')} onFocus={selectOnFocus}
                      className={inputClass(!!errorFor(item, 'weight'))} />
                    {errorFor(item, 'weight') && <p className="mt-1 text-xs text-red-500">{errorFor(item, 'weight')}</p>}
                  </div>
                  <div>
                    <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Package size={14}/> {tr('ui.orderDetails.field.quantity')}</label>
                    <input type="text" inputMode="numeric" value={item.quantity}
                      onChange={(e) => handleNumericChange(idx, item, 'quantity', e.target.value)}
                      onBlur={() => markTouched(item, 'quantity')} onFocus={selectOnFocus}
                      className={inputClass(!!errorFor(item, 'quantity'))} />
                    {errorFor(item, 'quantity') && <p className="mt-1 text-xs text-red-500">{errorFor(item, 'quantity')}</p>}
                  </div>
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Maximize size={14}/> {tr('ui.orderDetails.dimensions')}</label>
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
                  <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Scale size={14}/> {tr('ui.orderDetails.declaredPerParcel')}</label>
                  <input type="text" inputMode="numeric" value={item.declaredValue}
                    onChange={(e) => handleNumericChange(idx, item, 'declaredValue', e.target.value)}
                    onBlur={() => markTouched(item, 'declaredValue')} onFocus={selectOnFocus}
                    className={inputClass(!!errorFor(item, 'declaredValue'), 'font-semibold text-slate-heading')} />
                  {errorFor(item, 'declaredValue') && <p className="mt-1 text-xs text-red-500">{errorFor(item, 'declaredValue')}</p>}
                  <div className="mt-3 flex items-center gap-2">
                    <input
                      id={`goods-paid-${item.id}`}
                      type="checkbox"
                      checked={item.goodsPaid}
                      onChange={(e) => handleItemChange(idx, 'goodsPaid', e.target.checked)}
                      aria-describedby={`goods-paid-hint-${item.id}`}
                      className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-primary-blue"
                    />
                    <label htmlFor={`goods-paid-${item.id}`} className="cursor-pointer text-sm font-medium text-slate-heading">
                      {tr('ui.orderDetails.goodsPaid')}
                    </label>
                    <HelpTip id={`goods-paid-hint-${item.id}`} text={tr('ui.orderDetails.goodsPaidHint')} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-gray-100 bg-white shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
        <div className="mb-3 flex items-center gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={allPaid}
            aria-labelledby="goods-paid-all-label"
            aria-describedby="goods-paid-all-hint"
            onClick={() => setAllPaid(!allPaid)}
            className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-primary-blue focus:ring-offset-1 ${
              allPaid ? 'bg-primary-blue' : 'bg-gray-300'
            }`}
          >
            <span
              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                allPaid ? 'translate-x-5' : 'translate-x-0.5'
              }`}
            />
          </button>
          <span id="goods-paid-all-label" className="text-sm font-semibold text-slate-heading">
            {tr('ui.orderDetails.goodsPaidAll')}
          </span>
          <HelpTip id="goods-paid-all-hint" text={tr('ui.orderDetails.goodsPaidAllHint')} />
        </div>
        <dl className="mb-3 space-y-1 rounded-lg border border-slate-200 bg-white p-2.5 text-xs">
          <div className="flex justify-between gap-2">
            <dt className="text-slate-muted">{tr('ui.orderDetails.collectSummary')}</dt>
            <dd className="font-bold text-orange-600">{formatVnd(collectTotal)}đ</dd>
          </div>
          {paidTotal > 0 && (
            <div className="flex justify-between gap-2">
              <dt className="text-slate-muted">{tr('ui.orderDetails.prepaidBefore')}</dt>
              <dd className="font-semibold text-slate-heading">{formatVnd(paidTotal)}đ</dd>
            </div>
          )}
          <p className="text-slate-muted">{tr('ui.orderDetails.collectShippingNote')}</p>
        </dl>
        {showAllErrors && hasErrors && (
          <p className="text-xs text-red-500 font-medium mb-3">{tr('ui.orderDetails.fixErrors')}</p>
        )}
        {initialCod !== undefined && initialCod > 0 && !hasErrors && declaredTotal < initialCod && (
          <p className="text-xs text-orange-700 font-medium mb-3 bg-white p-2.5 rounded-lg flex items-start gap-1.5 border border-slate-200">
            <TriangleAlert size={14} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
            {tr('ui.orderDetails.codWarning', { total: declaredTotal.toLocaleString('vi-VN') })}
          </p>
        )}
        <button
          onClick={handleSave}
          className="w-full py-3.5 rounded-xl font-bold text-white bg-primary-blue hover:bg-blue-700 transition-colors shadow-md shadow-slate-900/10"
        >
          {tr('ui.orderDetails.confirm')}
        </button>
      </div>
    </div>
  );
}

/** Icon (?) có chú thích: rê chuột / chạm / focus bằng bàn phím đều xem được. */
function HelpTip({ id, text }: { id: string; text: string }) {
  return (
    <span className="group relative inline-flex">
      <button
        type="button"
        aria-label={text}
        className="text-slate-muted hover:text-primary-blue focus:text-primary-blue focus:outline-none"
      >
        <CircleHelp size={15} aria-hidden="true" />
      </button>
      <span
        id={id}
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden w-64 -translate-x-1/2 rounded-lg bg-slate-800 px-3 py-2 text-xs font-normal leading-snug text-white shadow-lg group-hover:block group-focus-within:block"
      >
        {text}
      </span>
    </span>
  );
}
