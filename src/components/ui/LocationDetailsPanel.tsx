'use client';

import React from 'react';
import { X, Info } from 'lucide-react';
import { tr } from '@/i18n/runtime';

interface LocationDetailsPanelProps {
  type: 'pickup' | 'dropoff';
  onClose: () => void;
  onSave: (data: any) => void;
}

export function LocationDetailsPanel({ type, onClose, onSave }: LocationDetailsPanelProps) {
  const isPickup = type === 'pickup';
  const title = isPickup ? tr('ui.locationDetails.senderTitle') : tr('ui.locationDetails.receiverTitle');
  

  const locationTags = [
    tr('ui.locationDetails.tag.street'),
    tr('ui.locationDetails.tag.parking'),
    tr('ui.locationDetails.tag.alley2'),
    tr('ui.locationDetails.tag.alley3'),
    tr('ui.locationDetails.tag.alleyCar')
  ];

  return (
    <div className="w-[360px] h-full bg-white shadow-[4px_0_24px_rgba(0,0,0,0.1)] flex flex-col z-20 animate-in slide-in-from-left duration-300">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <h2 className="font-bold text-slate-heading text-lg">{title}</h2>
        <button 
          onClick={onClose}
          className="text-gray-400 hover:text-gray-600 transition-colors p-1"
        >
          <X size={20} />
        </button>
      </div>

      {/* Scrollable Content */}
      <div className="flex-1 overflow-y-auto no-scrollbar p-4 flex flex-col gap-4 bg-gray-50/50">
        
        {/* Chi tiết địa điểm */}
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <h3 className="font-semibold text-slate-heading mb-3">{tr('ui.locationDetails.placeDetails')}</h3>
          
          <div className="flex flex-wrap gap-2 mb-4">
            {locationTags.map((tag) => (
              <button 
                key={tag}
                className="px-3 py-1.5 rounded-full border border-gray-200 text-sm text-slate-muted hover:border-primary-blue hover:text-primary-blue transition-colors bg-white"
              >
                {tag}
              </button>
            ))}
          </div>

          <textarea 
            placeholder={tr('ui.locationDetails.notePlaceholder')}
            className="w-full text-sm border border-gray-200 rounded-lg p-3 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue resize-none h-20 placeholder:text-gray-400"
          />
        </div>

        {/* Thông tin người gửi/nhận */}
        <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-heading capitalize">{title}</h3>
            <button className="text-sm text-primary-blue font-medium hover:underline">
              {isPickup ? tr('ui.locationDetails.iAmSender') : tr('ui.locationDetails.iAmReceiver')}
            </button>
          </div>

          <div className="flex flex-col gap-3">
            <input 
              type="text" 
              placeholder={isPickup ? tr('ui.locationDetails.senderName') : tr('ui.locationDetails.receiverName')}
              className="w-full text-sm border border-gray-200 rounded-lg p-3 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue placeholder:text-gray-400"
            />
            <input 
              type="text" 
              placeholder={tr('ui.locationDetails.phone')}
              className="w-full text-sm border border-gray-200 rounded-lg p-3 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue placeholder:text-gray-400"
            />
          </div>
        </div>

        {/* COD */}
        {!isPickup && (
          <div className="bg-white rounded-xl p-4 border border-gray-100 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <h3 className="font-semibold text-slate-heading">COD</h3>
              <Info size={16} className="text-gray-400" />
            </div>
            <input 
              type="text" 
              placeholder="0 đ"
              className="w-32 text-right text-sm border border-gray-200 rounded-lg p-2 outline-none focus:border-primary-blue focus:ring-1 focus:ring-primary-blue"
            />
          </div>
        )}

      </div>

      {/* Footer Actions */}
      <div className="p-4 border-t border-gray-100 bg-white flex gap-3">
        <button 
          onClick={onClose}
          className="flex-1 py-2.5 rounded-lg font-medium text-slate-heading hover:bg-gray-50 transition-colors"
        >
          {tr('common.actions.cancel')}
        </button>
        <button 
          onClick={() => onSave({})}
          className="flex-1 py-2.5 rounded-lg font-medium text-white bg-primary-blue hover:bg-blue-700 transition-colors"
        >
          {tr('common.actions.save')}
        </button>
      </div>
    </div>
  );
}
