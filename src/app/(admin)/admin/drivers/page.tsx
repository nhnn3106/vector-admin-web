'use client';

import { PageLayout } from '../../../../components/layout/PageLayout';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  useGetDriversQuery,
  useUpdateDriverStatusMutation,
  useLazyGetDriverByIdQuery,
  useGetVehiclesQuery,
} from '@/store/api/fleetApi';
import { DriverStatus } from '@/types/fleet';
import {
  X,
  SteeringWheel,
  Eye,
  Car,
  CircleNotch,
  Wallet,
  Star,
} from '@phosphor-icons/react';
import toast from 'react-hot-toast';
import { DriverTier, fetchDriverTiers, formatPercent, TIER_STYLE } from '../../../../lib/membership';
import { tr, trValue } from '@/i18n/runtime';

export default function DriversPage() {
  const router = useRouter();
  const { data: drivers = [], isLoading } = useGetDriversQuery();
  const { data: vehicles = [] } = useGetVehiclesQuery();
  const [updateDriverStatus] = useUpdateDriverStatusMutation();

  // Hạng tài xế (xét mỗi tuần bên order-service) — tải theo lô cho cả bảng.
  const [tiersByDriverId, setTiersByDriverId] = useState<Record<string, DriverTier>>({});
  const driverIdsKey = drivers.map((driver) => driver.id).join('|');
  useEffect(() => {
    if (!driverIdsKey) return;
    let isCurrent = true;
    fetchDriverTiers(driverIdsKey.split('|'))
      .then((tiers) => {
        if (isCurrent) setTiersByDriverId(Object.fromEntries(tiers.map((tier) => [tier.driverId, tier])));
      })
      .catch((error) => console.error('Failed to fetch driver tiers:', error));
    return () => {
      isCurrent = false;
    };
  }, [driverIdsKey]);


  // Lazy Query for the combined detail view
  const [fetchDriverDetail, { data: selectedDriver, isFetching: isFetchingDetail }] =
    useLazyGetDriverByIdQuery();
  const selectedVehicle = selectedDriver
    ? vehicles.find((v) => v.id === selectedDriver.currentVehicleId) ?? null
    : null;

  // Trang chỉ xem: không tạo/sửa tài xế hay xe từ đây (tài xế tự đăng ký và khai xe trên app).
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);

  const handleRowClick = (driverId: string) => {
    setIsDetailModalOpen(true);
    fetchDriverDetail(driverId);
  };

  const handleSetStatus = async (id: string, newStatus: DriverStatus, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      await updateDriverStatus({ id, status: newStatus }).unwrap();
      toast.success(tr('adminDrivers.statusChanged', { status: trValue('enums.driverStatus', newStatus) }));
    } catch (err: any) {
      toast.error(err?.data?.message || tr('adminDrivers.updateFailed'));
    }
  };

  return (
    <PageLayout
      variant="admin"
      title={tr('adminDrivers.title')}
      description={tr('adminDrivers.description')}
      contentClassName="space-y-8"
    >

      {/* Main Data Grid / Table */}
      {isLoading ? (
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-16 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl"
            ></div>
          ))}
        </div>
      ) : drivers.length === 0 ? (
        <div className="bg-white/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl p-12 text-center text-slate-500">
          {tr('adminDrivers.empty')}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 font-semibold bg-slate-50/50 dark:bg-slate-950/40">
                  <th className="px-6 py-4">{tr('enums.role.DRIVER')}</th>
                  <th className="px-6 py-4">{tr('adminDrivers.col.tier')}</th>
                  <th className="px-6 py-4">{tr('adminDrivers.col.license')}</th>
                  <th className="px-6 py-4">{tr('adminDrivers.col.vehicle')}</th>
                  <th className="px-6 py-4">{tr('adminDrivers.col.driverStatus')}</th>
                  <th className="px-6 py-4">{tr('adminDrivers.col.vehicleStatus')}</th>
                  <th className="px-6 py-4 text-right">{tr('common.actionsCol')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {drivers.map((driver) => {
                  const vehicle = vehicles.find((v) => v.id === driver.currentVehicleId) ?? null;

                  return (
                    <tr
                      key={driver.id}
                      onClick={() => handleRowClick(driver.id)}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-950/40 transition-colors cursor-pointer"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center font-bold">
                            <SteeringWheel size={18} />
                          </div>
                          <div>
                            <p className="font-bold text-slate-800 dark:text-slate-200 hover:text-blue-500">
                              {driver.fullName || tr('adminDrivers.driverFallback', { id: driver.id.substring(0, 6) })}
                            </p>
                            <p className="text-xs text-slate-400 font-mono">
                              ID: {driver.id.substring(0, 8)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {(() => {
                          const tier = tiersByDriverId[driver.id];
                          if (!tier) return <span className="text-slate-400">—</span>;
                          return (
                            <div>
                              <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold ${TIER_STYLE[tier.tier].badge}`}>
                                {trValue('enums.tier', tier.tier, tier.tierLabel)}
                              </span>
                              <p className="mt-1 flex items-center gap-1 text-slate-600 dark:text-slate-300">
                                <Star size={12} weight="fill" className="text-amber-400" />
                                <span className="font-semibold">{Number(tier.avgRating).toFixed(2).replace('.', ',')}</span>
                                <span className="text-[11px] text-slate-400">({tier.ratingCount})</span>
                              </p>
                              <p className="text-xs text-slate-400">
                                {tr('adminDrivers.tierLine', { fee: formatPercent(tier.platformFeeRate), success: formatPercent(tier.successRate) })}
                              </p>
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {driver.licenseNumber}
                        </p>
                        {driver.licenseClass && (
                          <p className="text-xs text-slate-400 mt-0.5">
                            {tr('adminDrivers.licenseClass', { cls: driver.licenseClass })}
                            {driver.licenseExpiryDate ? tr('adminDrivers.expires', { date: driver.licenseExpiryDate }) : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 font-mono">
                        {vehicle ? (
                          <>
                            <span className="px-2 py-1 rounded bg-white text-blue-700 dark:text-blue-400 font-bold border border-slate-200 dark:bg-slate-900 dark:border-slate-700">
                              {vehicle.plateNumber}
                            </span>
                            <p className="text-xs text-slate-400 mt-1 font-sans">
                              {vehicle.vehicleType ?? tr('adminDrivers.unknownType')}
                            </p>
                          </>
                        ) : (
                          <span className="text-slate-400 italic font-sans">{tr('adminDrivers.noVehicle')}</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            driver.status === 'AVAILABLE'
                              ? 'bg-white border border-slate-200 text-emerald-700 dark:text-emerald-400 dark:bg-slate-900 dark:border-slate-700'
                              : driver.status === 'BUSY'
                              ? 'bg-white border border-slate-200 text-blue-700 dark:text-blue-400 dark:bg-slate-900 dark:border-slate-700'
                              : 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-400'
                          }`}
                        >
                          {driver.status === 'AVAILABLE' ? tr('enums.driverStatus.AVAILABLE') : driver.status === 'BUSY' ? tr('enums.driverStatus.BUSY') : tr('adminDrivers.offlineOrLocked')}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {vehicle ? (
                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              vehicle.status === 'ACTIVE'
                                ? 'bg-white border border-slate-200 text-emerald-700 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400'
                                : vehicle.status === 'MAINTENANCE'
                                ? 'bg-white border border-slate-200 text-amber-700 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400'
                                : 'bg-white border border-slate-200 text-rose-700 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400'
                            }`}
                          >
                            {trValue('enums.vehicleStatus', vehicle.status)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          {driver.status === 'AVAILABLE' ? (
                            <button
                              onClick={(e) => handleSetStatus(driver.id, 'OFFLINE', e)}
                              className="px-2.5 py-1 rounded-lg bg-white text-amber-700 border border-slate-200 hover:bg-slate-50 font-semibold dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400"
                              title={tr('adminDrivers.lockTitle')}
                            >
                              {tr('adminDrivers.lock')}
                            </button>
                          ) : (
                            <button
                              onClick={(e) => handleSetStatus(driver.id, 'AVAILABLE', e)}
                              className="px-2.5 py-1 rounded-lg bg-white text-emerald-700 border border-slate-200 hover:bg-slate-50 font-semibold dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400"
                              title={tr('adminDrivers.unlockTitle')}
                            >
                              {tr('adminDrivers.unlock')}
                            </button>
                          )}
                          <button
                            onClick={() => handleRowClick(driver.id)}
                            className="p-2 rounded-lg text-slate-400 hover:text-blue-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            title={tr('adminDrivers.viewDetail')}
                          >
                            <Eye size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Combined Detail Modal — driver identity + linked vehicle, expanded in one view */}
      <AnimatePresence>
        {isDetailModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailModalOpen(false)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 shadow-xl z-10 space-y-6 max-h-[90vh] overflow-y-auto no-scrollbar"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  <SteeringWheel size={22} className="text-blue-500" />
                  {tr('adminDrivers.detailTitle')}
                </h3>
                <button
                  onClick={() => setIsDetailModalOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X size={20} />
                </button>
              </div>

              {isFetchingDetail ? (
                <div className="py-12 text-center text-slate-400 animate-pulse">
                  {tr('common.state.loadingData2')}
                </div>
              ) : selectedDriver ? (
                <div className="space-y-6 text-xs">
                  {/* DRIVER SECTION */}
                  <div className="space-y-3">
                    <p className="text-slate-500 text-xs font-bold">{tr('adminDrivers.driverInfo')}</p>
                    <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl space-y-1">
                      <span className="text-slate-400 font-semibold">{tr('adminDrivers.iamAccount')}</span>
                      <p className="font-mono text-slate-800 dark:text-slate-200 font-bold">
                        {selectedDriver.userId}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <span className="text-slate-400 font-semibold">{tr('adminDrivers.licenseNo')}</span>
                        <p className="font-mono font-bold text-blue-500 text-sm mt-1">
                          {selectedDriver.licenseNumber}
                        </p>
                        {selectedDriver.licenseClass && (
                          <p className="text-slate-400 text-xs mt-1">{tr('adminDrivers.licenseClass', { cls: selectedDriver.licenseClass })}</p>
                        )}
                      </div>

                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <span className="text-slate-400 font-semibold">{tr('adminDrivers.status')}</span>
                        <p className="font-bold text-emerald-500 mt-1">
                          {selectedDriver.status}
                        </p>
                      </div>
                    </div>

                    {(selectedDriver.licenseIssueDate || selectedDriver.licenseExpiryDate || selectedDriver.licenseFrontImageUrl) && (
                      <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                        <span className="text-slate-400 font-semibold">{tr('adminDrivers.license')}</span>
                        <div className="flex flex-wrap items-center gap-2 mt-2">
                          {selectedDriver.licenseIssueDate && (
                            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              {tr('adminDrivers.issued', { date: selectedDriver.licenseIssueDate })}
                            </span>
                          )}
                          {selectedDriver.licenseExpiryDate && (
                            <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                              {tr('adminDrivers.expiry', { date: selectedDriver.licenseExpiryDate })}
                            </span>
                          )}
                          {selectedDriver.licenseFrontImageUrl && (
                            <a
                              href={selectedDriver.licenseFrontImageUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 dark:text-blue-400 font-semibold text-[11px] hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700"
                            >
                              {tr('adminDrivers.viewLicense')}
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* VEHICLE SECTION */}
                  <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-slate-500 text-xs font-bold flex items-center gap-2">
                      <Car size={16} className="text-blue-500" />
                      {tr('adminDrivers.vehicleInfo')}
                    </p>

                    {selectedVehicle ? (
                      <div className="space-y-3">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">{tr('adminDrivers.plate')}</span>
                            <p className="font-mono font-bold text-slate-800 dark:text-slate-200 text-sm mt-1">
                              {selectedVehicle.plateNumber}
                            </p>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">{tr('adminDrivers.typeBrand')}</span>
                            <p className="font-bold text-slate-800 dark:text-slate-200 mt-1">
                              {selectedVehicle.vehicleType ?? '—'}{selectedVehicle.brand ? ` · ${selectedVehicle.brand}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">{tr('adminDrivers.payload')}</span>
                            <p className="font-bold tabular-nums text-slate-700 dark:text-slate-300 mt-1">
                              {selectedVehicle.maxWeight != null ? `${selectedVehicle.maxWeight.toLocaleString()} kg` : '—'}
                            </p>
                          </div>
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">{tr('adminDrivers.boxSize')}</span>
                            <p className="font-bold tabular-nums text-slate-700 dark:text-slate-300 mt-1">
                              {selectedVehicle.boxLength != null && selectedVehicle.boxWidth != null && selectedVehicle.boxHeight != null
                                ? `${selectedVehicle.boxLength}x${selectedVehicle.boxWidth}x${selectedVehicle.boxHeight} cm`
                                : '—'}
                            </p>
                          </div>
                        </div>

                        {(selectedVehicle.inspectionExpiryDate || selectedVehicle.registrationCertificateFrontImageUrl || selectedVehicle.inspectionCertificateImageUrl) && (
                          <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl">
                            <span className="text-slate-400 font-semibold">{tr('adminDrivers.papers')}</span>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              {selectedVehicle.inspectionExpiryDate && (
                                <span className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                  {tr('adminDrivers.inspection', { date: selectedVehicle.inspectionExpiryDate })}
                                </span>
                              )}
                              {selectedVehicle.registrationCertificateFrontImageUrl && (
                                <a
                                  href={selectedVehicle.registrationCertificateFrontImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 dark:text-blue-400 font-semibold text-[11px] hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700"
                                >
                                  {tr('adminDrivers.viewRegistration')}
                                </a>
                              )}
                              {selectedVehicle.inspectionCertificateImageUrl && (
                                <a
                                  href={selectedVehicle.inspectionCertificateImageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 dark:text-blue-400 font-semibold text-[11px] hover:bg-slate-50 dark:bg-slate-900 dark:border-slate-700"
                                >
                                  {tr('adminDrivers.viewInspection')}
                                </a>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl flex items-center justify-between">
                          <span className="text-slate-400 font-semibold">{tr('adminDrivers.vehicleStatus')}</span>
                          <span
                            className={`inline-block whitespace-nowrap px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              selectedVehicle.status === 'ACTIVE'
                                ? 'bg-white border border-slate-200 text-emerald-700 dark:bg-slate-900 dark:border-slate-700 dark:text-emerald-400'
                                : selectedVehicle.status === 'MAINTENANCE'
                                ? 'bg-white border border-slate-200 text-amber-700 dark:bg-slate-900 dark:border-slate-700 dark:text-amber-400'
                                : 'bg-white border border-slate-200 text-rose-700 dark:bg-slate-900 dark:border-slate-700 dark:text-rose-400'
                            }`}
                          >
                            {trValue('enums.vehicleStatus', selectedVehicle.status)}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-4 bg-slate-50 dark:bg-slate-800 text-slate-400 rounded-lg text-center">
                        {tr('adminDrivers.noVehicleAssigned')}
                      </div>
                    )}
                  </div>

                  <div className="pt-2">
                    <button
                      onClick={() => router.push(`/admin/finance?driverId=${selectedDriver.id}`)}
                      className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold shadow-sm transition-colors active:scale-[0.98]"
                    >
                      <Wallet size={18} weight="fill" />
                      {tr('adminDrivers.viewWallet')}
                    </button>
                  </div>
                </div>
              ) : null}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </PageLayout>
  );
}
