'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Info } from '@phosphor-icons/react';

export default function DeprecatedBookingsPage() {
  return (
    <div className="max-w-xl mx-auto py-20 text-center space-y-6">
      <div className="w-16 h-16 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center mx-auto text-2xl font-bold">
        <Info size={28} weight="bold" aria-hidden="true" />
      </div>
      <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100">
        Module Đã Chuyển Tới Dispatcher Service
      </h1>
      <p className="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
        Toàn bộ chức năng Đặt lịch phương tiện (Vehicle Bookings) và Quản lý ca giao hàng đã được chuyển sang <strong className="text-slate-700 dark:text-slate-200">dispatcher-service</strong>.
      </p>
      <div className="pt-4 flex justify-center gap-4">
        <Link
          href="/admin"
          className="flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-500 text-white font-semibold text-xs shadow-md"
        >
          <ArrowLeft size={16} /> Quay Về Quản Lý Nguồn Lực
        </Link>
      </div>
    </div>
  );
}
