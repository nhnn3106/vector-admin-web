'use client';

import React, { useState } from 'react';
import toast from 'react-hot-toast';
import {
  useGetMyBankAccountsQuery,
  useAddBankAccountMutation,
  useSetDefaultBankAccountMutation,
  useDeleteBankAccountMutation,
  useGetMyWithdrawalsQuery,
  useRequestWithdrawalMutation,
} from '@/store/api/paymentApi';
import { tr } from '@/i18n/runtime';

/** Mã theo chuẩn VietQR, khớp với mã payment-service dùng khi dựng QR. */
const BANKS = [
  { code: 'MB', name: tr('bizWithdraw.bankMb') },
  { code: 'VCB', name: 'Vietcombank' },
  { code: 'TCB', name: 'Techcombank' },
  { code: 'ACB', name: 'ACB' },
  { code: 'BIDV', name: 'BIDV' },
  { code: 'VTB', name: 'VietinBank' },
  { code: 'TPB', name: 'TPBank' },
  { code: 'VPB', name: 'VPBank' },
];

function fmtVnd(amount: number) {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function WithdrawSection() {
  const { data: bankAccounts = [], isFetching: isLoadingAccounts } = useGetMyBankAccountsQuery();
  const [addBankAccount, { isLoading: isAdding }] = useAddBankAccountMutation();
  const [setDefaultBankAccount] = useSetDefaultBankAccountMutation();
  const [deleteBankAccount] = useDeleteBankAccountMutation();

  const { data: withdrawals = [] } = useGetMyWithdrawalsQuery();
  const [requestWithdrawal, { isLoading: isWithdrawing }] = useRequestWithdrawalMutation();

  const pending = withdrawals.find((w) => w.status === 'PENDING');
  const defaultAccount = bankAccounts.find((a) => a.isDefault) ?? bankAccounts[0];

  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedBank, setSelectedBank] = useState(BANKS[0]);
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  // Lỗi của lệnh rút (vd. dưới mức tối thiểu) hiện ngay dưới ô số tiền thay vì toast góc màn hình.
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  const canSaveAccount = accountNumber.trim().length >= 6 && accountHolder.trim().length >= 3 && !isAdding;

  const handleAddAccount = async () => {
    if (!canSaveAccount) return;
    try {
      await addBankAccount({
        bankCode: selectedBank.code,
        bankName: selectedBank.name,
        accountNumber: accountNumber.trim(),
        accountHolder: accountHolder.trim().toUpperCase(),
      }).unwrap();
      setAccountNumber('');
      setAccountHolder('');
      setShowAddForm(false);
      toast.success(tr('bizWithdraw.accountAdded'));
    } catch (err: any) {
      toast.error(err?.data?.message || tr('bizWithdraw.addFailed'));
    }
  };

  const handleDeleteAccount = async (id: number) => {
    try {
      await deleteBankAccount(id).unwrap();
      toast.success(tr('bizWithdraw.accountDeleted'));
    } catch (err: any) {
      toast.error(err?.data?.message || tr('bizWithdraw.deleteFailed'));
    }
  };

  const parsedAmount = Number(withdrawAmount.replace(/[^\d]/g, ''));

  const handleWithdraw = async () => {
    if (!parsedAmount || parsedAmount <= 0) return;
    setWithdrawError(null);
    try {
      const result = await requestWithdrawal({
        amount: parsedAmount,
        bankAccountId: defaultAccount?.id,
      }).unwrap();
      setWithdrawAmount('');
      toast.success(
        tr('bizWithdraw.created', { code: result.requestCode, net: fmtVnd(result.netAmount), fee: fmtVnd(
          result.feeAmount,
        ) }),
      );
    } catch (err: any) {
      setWithdrawError(err?.data?.message || tr('bizWithdraw.createFailed'));
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <h2 className="text-sm font-bold text-slate-800">{tr('bizWithdraw.title')}</h2>
      <p className="text-xs text-slate-500 mt-1">
        {tr('bizWithdraw.hint')}
      </p>

      {/* Danh sách tài khoản */}
      <div className="mt-4 space-y-2">
        {isLoadingAccounts && bankAccounts.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">{tr('bizWithdraw.loadingAccounts')}</p>
        ) : (
          bankAccounts.map((account) => (
            <div
              key={account.id}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-700 truncate">
                  {account.bankName}
                  {account.isDefault && (
                    <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-700 border border-slate-200">
                      {tr('account.addressBook.default')}
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-400 font-mono truncate">
                  {account.accountNumber} · {account.accountHolder}
                </p>
              </div>
              <div className="flex items-center gap-1 flex-shrink-0">
                {!account.isDefault && (
                  <button
                    onClick={() => setDefaultBankAccount(account.id)}
                    className="px-2 py-1 rounded-lg text-[11px] font-bold text-blue-700 hover:bg-slate-50 border border-slate-200"
                  >
                    {tr('bizWithdraw.setDefault')}
                  </button>
                )}
                <button
                  onClick={() => handleDeleteAccount(account.id)}
                  disabled={!!pending}
                  className="px-2 py-1 rounded-lg text-[11px] font-bold text-red-700 hover:bg-slate-50 disabled:opacity-40 border border-slate-200"
                >
                  {tr('common.actions.delete')}
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {showAddForm ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-300 p-3 space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {BANKS.map((bank) => (
              <button
                key={bank.code}
                onClick={() => setSelectedBank(bank)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                  bank.code === selectedBank.code
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {bank.code}
              </button>
            ))}
          </div>
          <input
            type="text"
            inputMode="numeric"
            placeholder={tr('adminWithdrawals.field.account')}
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-400"
          />
          <input
            type="text"
            placeholder={tr('bizWithdraw.holderName')}
            value={accountHolder}
            onChange={(e) => setAccountHolder(e.target.value.toUpperCase())}
            className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-400"
          />
          <div className="flex gap-2">
            <button
              onClick={handleAddAccount}
              disabled={!canSaveAccount}
              className="flex-1 rounded-lg bg-blue-600 text-white text-xs font-bold py-1.5 disabled:opacity-50"
            >
              {isAdding ? tr('common.state.savingEllipsis') : tr('bizWithdraw.saveAccount')}
            </button>
            <button
              onClick={() => setShowAddForm(false)}
              className="px-3 rounded-lg border border-slate-200 text-xs font-bold text-slate-500"
            >
              {tr('common.actions.cancel')}
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowAddForm(true)}
          className="mt-3 w-full rounded-xl border border-dashed border-slate-300 py-2 text-xs font-bold text-slate-500 hover:border-blue-300 hover:text-blue-600"
        >
          {tr('bizWithdraw.addAccount')}
        </button>
      )}

      {/* Tạo lệnh rút */}
      <div className="mt-5 pt-4 border-t border-slate-100">
        {pending ? (
          <p className="rounded-lg bg-white px-3 py-2 text-xs text-amber-700 border border-slate-200">
            {tr.rich('bizWithdraw.pending', { code: pending.requestCode, amount: fmtVnd(pending.amount), b: (chunks) => <strong className="font-mono">{chunks}</strong> })}
            
          </p>
        ) : !defaultAccount ? (
          <p className="text-xs text-slate-400">{tr('bizWithdraw.needAccount')}</p>
        ) : (
          <>
            <label className="text-[11px] text-slate-500">{tr('bizWithdraw.amountLabel')}</label>
            <div className="flex gap-2 mt-1">
              <input
                type="text"
                inputMode="numeric"
                placeholder={tr('bizWithdraw.amountPlaceholder')}
                value={withdrawAmount === '' ? '' : new Intl.NumberFormat('vi-VN').format(Number(withdrawAmount))}
                onChange={(e) => {
                  setWithdrawAmount(e.target.value.replace(/\D/g, ''));
                  setWithdrawError(null);
                }}
                aria-invalid={Boolean(withdrawError)}
                aria-describedby={withdrawError ? 'withdraw-error' : undefined}
                className={`flex-1 rounded-lg border px-3 py-1.5 text-xs font-bold text-slate-700 outline-none ${
                  withdrawError ? 'border-red-400 focus:border-red-500' : 'border-slate-200 focus:border-blue-400'
                }`}
              />
              <button
                onClick={handleWithdraw}
                disabled={!parsedAmount || isWithdrawing}
                className="px-4 rounded-lg bg-slate-800 text-white text-xs font-bold disabled:opacity-40"
              >
                {isWithdrawing ? tr('agent.approval.sending') : tr('adminFinance.tx.withdraw')}
              </button>
            </div>
            {withdrawError && (
              <p id="withdraw-error" role="alert" className="mt-1 text-xs font-semibold text-red-500">
                {withdrawError}
              </p>
            )}
            <p className="mt-1 text-xs text-slate-400">
              {tr('bizWithdraw.destination', { bank: defaultAccount.bankName, account: defaultAccount.accountNumber })}
              
            </p>
          </>
        )}
      </div>
    </section>
  );
}
