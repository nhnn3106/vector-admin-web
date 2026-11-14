'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Info } from '@phosphor-icons/react';

export default function DeprecatedBookingsPage() {
  return (
    <div className="max-w-xl mx-auto py-20 text-center space-y-6">
      <div className="w-16 h-16 rounded-full bg-white text-blue-700 flex items-center justify-center mx-auto text-2xl font-bold dark:bg-slate-900 dark:text-blue-400">
        <Info size={28} weight="bold" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
        Module đã chuyển tới Dispatcher service
      </h1>
      <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
        Toàn bộ chức năng Đặt lịch phương tiện (Vehicle Bookings) và Quản lý ca giao hàng đã được chuyển sang <strong className="text-slate-700 dark:text-slate-200">dispatcher-service</strong>.
      </p>
      <div className="pt-4 flex justify-center gap-4">
        <Link
          href="/admin"
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-500 text-white font-semibold text-xs shadow-md"
        >
          <ArrowLeft size={16} /> Quay về quản lý nguồn lực
        </Link>
      </div>
    </div>
  );
}
