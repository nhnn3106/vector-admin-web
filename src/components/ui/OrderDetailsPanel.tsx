'use client';

import React, { useState } from 'react';
import { X, Plus, Trash, Weight, Maximize, Scale, Package } from 'lucide-react';

interface OrderItem {
  itemName?: string;
  weight: number;
  length: number;
  width: number;
  height: number;
  quantity: number;
  isFragile: boolean;
  declaredValue: number;
}

interface OrderDetailsPanelProps {
  onClose: () => void;
  onSave: (data: any) => void;
}

export function OrderDetailsPanel({ initialData, initialCod, onClose, onSave }: OrderDetailsPanelProps & { initialData?: any, initialCod?: number }) {
  const [items, setItems] = useState<OrderItem[]>(() => {
    if (initialData?.items) return initialData.items.map((item: OrderItem, index: number) => ({
      ...item,
      itemName: item.itemName || `Quy cách ${index + 1}`,
    }));
    return [{ itemName: 'Kiện tiêu chuẩn', weight: 1, length: 10, width: 10, height: 10, quantity: 1, isFragile: false, declaredValue: initialCod || 0 }];
  });
  const [serviceType, setServiceType] = useState(() => initialData?.serviceType || 'STANDARD');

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

  const handleAddItem = () => {
    setItems((prev: OrderItem[]) => [...prev, { itemName: `Quy cách ${prev.length + 1}`, weight: 1, length: 10, width: 10, height: 10, quantity: 1, isFragile: false, declaredValue: 0 }]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length <= 1) return;
    setItems((prev: OrderItem[]) => prev.filter((_: OrderItem, i: number) => i !== index));
  };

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
              <div key={idx} className="bg-gray-50 p-4 rounded-xl border border-gray-200 relative">
                <div className="flex justify-between items-center mb-3">
                  <span className="text-sm font-bold text-slate-heading">Quy cách {idx + 1}</span>
                  {items.length > 1 && (
                    <button onClick={() => handleRemoveItem(idx)} className="text-red-500 hover:text-red-600 p-1 hover:bg-red-50 rounded">
                      <Trash size={16} />
                    </button>
                  )}
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-muted font-medium mb-1.5 block">Tên loại kiện</label>
                  <input type="text" value={item.itemName || ''} onChange={(e) => handleItemChange(idx, 'itemName', e.target.value)}
                    className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-blue outline-none bg-white" placeholder="Ví dụ: Thùng carton 30×20×15" />
                </div>
                
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Weight size={14}/> Trọng lượng (kg)</label>
                    <input type="number" min="0.1" step="0.1" value={item.weight} onChange={(e) => handleItemChange(idx, 'weight', Number(e.target.value))} onFocus={selectOnFocus}
                      className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-blue outline-none bg-white" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Package size={14}/> Số kiện vật lý</label>
                    <input type="number" min="1" step="1" value={item.quantity} onChange={(e) => handleItemChange(idx, 'quantity', Number(e.target.value))} onFocus={selectOnFocus}
                      className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-blue outline-none bg-white" />
                  </div>
                </div>

                <div className="mb-4">
                  <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Maximize size={14}/> Kích thước (D x R x C cm)</label>
                  <div className="flex items-center gap-2">
                    <input type="number" min="1" value={item.length} onChange={(e) => handleItemChange(idx, 'length', Number(e.target.value))} onFocus={selectOnFocus} className="w-full text-sm p-2.5 border border-gray-300 rounded-lg text-center outline-none focus:ring-1 focus:ring-primary-blue bg-white" placeholder="D" />
                    <span className="text-gray-400 text-xs font-medium">x</span>
                    <input type="number" min="1" value={item.width} onChange={(e) => handleItemChange(idx, 'width', Number(e.target.value))} onFocus={selectOnFocus} className="w-full text-sm p-2.5 border border-gray-300 rounded-lg text-center outline-none focus:ring-1 focus:ring-primary-blue bg-white" placeholder="R" />
                    <span className="text-gray-400 text-xs font-medium">x</span>
                    <input type="number" min="1" value={item.height} onChange={(e) => handleItemChange(idx, 'height', Number(e.target.value))} onFocus={selectOnFocus} className="w-full text-sm p-2.5 border border-gray-300 rounded-lg text-center outline-none focus:ring-1 focus:ring-primary-blue bg-white" placeholder="C" />
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-muted font-medium mb-1.5 flex items-center gap-1"><Scale size={14}/> Giá trị khai giá / kiện (VNĐ)</label>
                  <input type="number" min="0" value={item.declaredValue} onChange={(e) => handleItemChange(idx, 'declaredValue', Number(e.target.value))} onFocus={selectOnFocus}
                    className="w-full text-sm p-2.5 border border-gray-300 rounded-lg focus:ring-1 focus:ring-primary-blue outline-none bg-white font-semibold text-slate-heading" />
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
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-gray-100 bg-white shadow-[0_-4px_10px_rgba(0,0,0,0.02)]">
        {initialCod !== undefined && initialCod > 0 && items.reduce((sum: number, item: OrderItem) => sum + ((Number(item.declaredValue) || 0) * (Number(item.quantity) || 0)), 0) < initialCod && (
          <p className="text-xs text-orange-700 font-medium mb-3 bg-orange-50 p-2.5 rounded-lg flex items-start gap-1.5 border border-orange-100">
            <span className="text-sm leading-none mt-0.5">⚠️</span>
            Lưu ý: Tổng giá trị khai giá ({items.reduce((sum: number, item: OrderItem) => sum + ((Number(item.declaredValue) || 0) * (Number(item.quantity) || 0)), 0).toLocaleString('vi-VN')}đ) đang thấp hơn tiền thu hộ COD. Nếu xảy ra sự cố, hãng chỉ đền bù tối đa theo giá trị Khai giá.
          </p>
        )}
        <button 
          onClick={() => onSave({ items, serviceType })}
          className="w-full py-3.5 rounded-xl font-bold text-white bg-primary-blue hover:bg-blue-700 transition-colors shadow-md shadow-blue-500/20"
        >
          Xác nhận thông tin đơn
        </button>
      </div>
    </div>
  );
}
