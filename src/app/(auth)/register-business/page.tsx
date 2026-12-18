'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { CheckCircle, Building, Phone, Lock, FileText, ArrowLeft, MapPin, ShieldCheck } from 'lucide-react';
import type { ConfirmationResult } from 'firebase/auth';
import {
  useRegisterEnterpriseMutation,
  useCheckUserExistsMutation,
  useVerifyRegistrationPhoneMutation,
} from '@/features/auth/api/authApi';
import { confirmPhoneCode, prepareRecaptcha, sendPhoneCode } from '@/lib/firebasePhoneAuth';
import { LocationInput } from '@/components/ui/LocationInput';
import { MapAddressPicker } from '../../../components/ui/MapAddressPicker';
import { API_CONFIG } from '@/config/api';
import { useTranslations } from 'next-intl';
import { LocaleSwitcher } from '@/components/i18n/LocaleSwitcher';

/** Khớp với ALLOWED_REGISTRATION_CONTENT_TYPES của storage-service — chỉ PDF để admin duyệt được. */
const ALLOWED_LICENSE_TYPES = ['application/pdf'];

export default function RegisterBusinessPage() {
  const router = useRouter();
  const t = useTranslations('auth.register');
  const [registerEnterprise] = useRegisterEnterpriseMutation();
  const [checkUserExists, { isLoading: isCheckingExists }] = useCheckUserExistsMutation();
  const [verifyRegistrationPhone] = useVerifyRegistrationPhoneMutation();

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Step 1: Account
  const [phoneNumber, setPhoneNumber] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Xác minh SĐT qua SMS (Firebase) như đăng ký tài xế. Token chỉ hợp lệ cho đúng số
  // đã xác minh — sửa số thì phải xác minh lại.
  const [isEnteringCode, setIsEnteringCode] = useState(false);
  const [verificationCode, setVerificationCode] = useState('');
  const [isSendingCode, setIsSendingCode] = useState(false);
  const [isVerifyingCode, setIsVerifyingCode] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState<string | null>(null);
  const [verifiedPhone, setVerifiedPhone] = useState<string | null>(null);
  const phoneConfirmationRef = useRef<ConfirmationResult | null>(null);
  // Upload PDF giấy phép bắt đầu ngay khi chọn file (trong lúc người dùng điền
  // tiếp form), để bấm "Đăng ký" không phải chờ upload nữa.
  const licenseUploadRef = useRef<{ file: File; promise: Promise<string> } | null>(null);
  const isPhoneVerified = !!phoneVerificationToken && verifiedPhone === phoneNumber.trim();

  // Step 2: Business
  const [companyLegalName, setCompanyLegalName] = useState('');
  const [taxCode, setTaxCode] = useState('');
  
  // Address
  const [streetAddress, setStreetAddress] = useState('');
  const [longitude, setLongitude] = useState<number | null>(null);
  // Địa chỉ lấy từ điểm chấm trên bản đồ — đẩy ngược vào ô tìm kiếm để DN thấy.
  const [mapPickedAddress, setMapPickedAddress] = useState<string | undefined>(undefined);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [businessLicenseFile, setBusinessLicenseFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateStep1 = () => {
    const newErrors: Record<string, string> = {};
    if (!phoneNumber) newErrors.phoneNumber = t('error.phoneRequired');
    else if (!/^(0|\+84)[3|5|7|8|9][0-9]{8}$/.test(phoneNumber)) newErrors.phoneNumber = t('error.phoneInvalid');


    if (!password) newErrors.password = t('error.passwordRequired');
    else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(password)) {
      newErrors.password = t('error.passwordRule');
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = () => {
    const newErrors: Record<string, string> = {};
    if (!companyLegalName) newErrors.companyLegalName = t('error.legalNameRequired');
    if (!taxCode) newErrors.taxCode = t('error.taxCodeRequired');
    else if (!/^\d{10}(-\d{3})?$/.test(taxCode)) newErrors.taxCode = t('error.taxCodeInvalid');
    
    if (!streetAddress || longitude === null || latitude === null) newErrors.streetAddress = t('error.addressRequired');

    if (!businessLicenseFile) newErrors.businessLicenseFile = t('error.licenseRequired');
    else if (!ALLOWED_LICENSE_TYPES.includes(businessLicenseFile.type)) newErrors.businessLicenseFile = t('error.licensePdf');

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Tải sẵn reCAPTCHA của Firebase khi mở trang để bấm "Gửi mã" không phải chờ tải.
  useEffect(() => {
    prepareRecaptcha();
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((seconds) => seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const sendVerificationCode = async () => {
    setIsSendingCode(true);
    setErrors({});
    try {
      phoneConfirmationRef.current = await sendPhoneCode(phoneNumber);
      setVerificationCode('');
      setIsEnteringCode(true);
      setResendCooldown(60);
    } catch (error: any) {
      setErrors({ apiError: error?.data?.message || t('error.sendCodeFailed') });
    } finally {
      setIsSendingCode(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(verificationCode)) {
      setErrors({ verificationCode: t('error.codeLength') });
      return;
    }
    setIsVerifyingCode(true);
    setErrors({});
    try {
      const firebaseIdToken = await confirmPhoneCode(phoneConfirmationRef.current, verificationCode);
      const res = await verifyRegistrationPhone({ firebaseIdToken }).unwrap();
      if (!res.data?.phoneVerificationToken) throw { data: { message: res.message } };
      setPhoneVerificationToken(res.data.phoneVerificationToken);
      setVerifiedPhone(phoneNumber.trim());
      setIsEnteringCode(false);
      setStep(2);
    } catch (error: any) {
      setErrors({ verificationCode: error?.data?.message || t('error.verifyFailed') });
    } finally {
      setIsVerifyingCode(false);
    }
  };

  const handleNextStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (validateStep1()) {
        try {
          const res = await checkUserExists({ phoneNumber }).unwrap();
          if (res && res.status === 200) {
            if (isPhoneVerified) setStep(2);
            else await sendVerificationCode();
          }
        } catch (error: any) {
          if (error.data?.message) {
            if (error.data.message.includes('Số điện thoại')) {
              setErrors(prev => ({ ...prev, phoneNumber: error.data.message }));
            } else {
              setErrors(prev => ({ ...prev, apiError: error.data.message }));
            }
          } else {
            setErrors(prev => ({ ...prev, apiError: t('error.checkFailed') }));
          }
        }
      }
    } else if (step === 2) {
      if (validateStep2()) handleMockRegister();
    }
  };

  /** Xin presigned URL rồi PUT thẳng lên S3; trả về URL file. */
  const uploadBusinessLicense = async (file: File): Promise<string> => {
    // Storage chỉ ký URL cho PDF. Chặn ngay ở đây để người dùng thấy lý do,
    // thay vì nhận 400 trống không từ backend.
    if (!ALLOWED_LICENSE_TYPES.includes(file.type)) {
      throw new Error(t('error.licensePdf'));
    }
    const ext = file.name.split('.').pop();
    const query = new URLSearchParams({
      fileName: `license.${ext}`,
      contentType: file.type,
    });
    // Nhánh `registration` là đường public duy nhất của storage-service —
    // người đăng ký chưa có tài khoản nên chưa thể có token. Đường cũ
    // `/v1/upload/presigned-url` không tồn tại ở storage-service.
    const res = await fetch(
      `${API_CONFIG.apiBaseUrl}/v1/upload/registration/business-license/presigned-url?${query.toString()}`,
    );
    if (!res.ok) throw new Error("Could not get presigned URL");
    const { uploadUrl, fileUrl } = await res.json();

    const uploadRes = await fetch(uploadUrl, {
      method: 'PUT',
      body: file,
      headers: { 'Content-Type': file.type },
    });
    if (!uploadRes.ok) throw new Error("Upload failed");
    return fileUrl;
  };

  const startLicenseUpload = (file: File) => {
    const promise = uploadBusinessLicense(file);
    // Tránh unhandled rejection khi chưa ai await; lỗi vẫn được báo lúc đăng ký.
    promise.catch(() => {});
    licenseUploadRef.current = { file, promise };
  };

  const handleMockRegister = async () => {
    setIsLoading(true);
    try {
      let businessLicenseUrl = "";
      if (businessLicenseFile) {
        // Dùng upload đã chạy sẵn từ lúc chọn file; chưa có hoặc đã lỗi thì chạy lại.
        const pending = licenseUploadRef.current;
        if (!pending || pending.file !== businessLicenseFile) startLicenseUpload(businessLicenseFile);
        try {
          businessLicenseUrl = await licenseUploadRef.current!.promise;
        } catch (uploadError) {
          licenseUploadRef.current = null; // lần bấm lại sẽ upload mới
          throw uploadError;
        }
      }

      // 3. Prepare data
      const registerData = {
        phoneNumber: phoneNumber.trim(),
        phoneVerificationToken: phoneVerificationToken ?? '',
        password: password,
        companyLegalName: companyLegalName.trim(),
        taxCode: taxCode.trim(),
        longitude: longitude!,
        latitude: latitude!,
        streetAddress: streetAddress.trim(),
        businessLicenseUrl: businessLicenseUrl
      };

      // 4. Call API
      const response = await registerEnterprise(registerData).unwrap();
      
      console.log("Enterprise registered successfully:", response);
      setIsLoading(false);
      setStep(3); // Success Step
    } catch (error: any) {
      console.error(error);
      setIsLoading(false);
      const message: string = error?.data?.message || error.message || t('error.generic');
      // Token xác minh hết hạn (1 giờ) hoặc không khớp số: quay lại bước 1 xác minh lại.
      if (message.includes('chưa được xác minh')) {
        setPhoneVerificationToken(null);
        setVerifiedPhone(null);
        setStep(1);
        setErrors({ phoneNumber: message });
        return;
      }
      setErrors({ apiError: message });
    }
  };

  return (
    <div className="fixed inset-0 flex overflow-hidden bg-surface-paper">
      {/* Banner làm nền phủ toàn màn hình (ẩn trên màn nhỏ) để form nằm giữa trang. */}
      <div className="hidden md:block absolute inset-0 bg-gray-50">
        <Image
          src="/images/login_banner_no_text_v2.png"
          alt=""
          fill
          sizes="100vw"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-white/40 pointer-events-none" />

        {/* Overlaid Information — chỉ hiện khi đủ chỗ bên trái thẻ form */}
        <div className="hidden xl:block absolute bottom-12 left-12 w-[22rem] bg-white/80 backdrop-blur-md p-6 rounded-2xl shadow-xl">
          <h2 className="text-xl font-bold text-slate-heading mb-2">{t('banner.title')}</h2>
          <p className="text-slate-body text-sm">
            {t('banner.body')}
          </p>
        </div>
      </div>

      {/* Form Area — căn giữa cả chiều ngang lẫn dọc */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col justify-center items-center p-4">
        <LocaleSwitcher tone="light" className="absolute right-4 top-4" />
        <div className="w-full max-w-[480px] px-6 sm:px-10 py-8 bg-surface-main rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-border-strong/30 relative flex flex-col max-h-full">

          {/* Back button (if step 2) */}
          {step === 2 && (
            <button
              onClick={() => setStep(1)}
              type="button"
              className="absolute top-6 left-6 flex items-center text-slate-muted hover:text-primary-blue transition-colors text-sm font-medium"
            >
              <ArrowLeft size={16} className="mr-1" /> {t('back')}
            </button>
          )}

          <div className="flex flex-col items-center justify-center mb-6 gap-2">
            <Image
              src="/images/logo.svg"
              alt="Vector Admin Logo"
              width={140}
              height={36}
              className="object-contain"
              priority
            />
            {step < 3 && (
              <>
                <h1 className="text-xl font-bold text-slate-heading mt-2">{t('title')}</h1>
                <p className="text-slate-body text-xs text-center">
                  {step === 2
                    ? t('step.business')
                    : isEnteringCode
                      ? t('step.verifyPhone')
                      : t('step.account')}
                </p>
                {/* Step indicators */}
                <div className="flex items-center gap-2 mt-2">
                  <div className="h-1.5 w-10 rounded-full bg-primary-blue" />
                  <div className={`h-1.5 w-10 rounded-full transition-colors ${step === 2 ? 'bg-primary-blue' : 'bg-gray-200'}`} />
                </div>
              </>
            )}
          </div>

          <div className="overflow-y-auto flex-1 no-scrollbar">
            {step === 1 && isEnteringCode && (
              <form onSubmit={handleVerifyCode} className="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out] px-1 pb-1">
                <p className="text-sm text-slate-body text-center">
                  {t.rich('codeSentTo', { phone: phoneNumber, strong: (chunks) => <strong className="text-slate-heading">{chunks}</strong> })}
                </p>
                <div className="flex flex-col gap-1">
                  <Input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder={t('codePlaceholder')}
                    value={verificationCode}
                    onChange={(e) => {
                      setVerificationCode(e.target.value.replace(/\D/g, ''));
                      if (errors.verificationCode) setErrors(prev => ({...prev, verificationCode: ''}));
                    }}
                    hasError={!!errors.verificationCode}
                    leftAddon={<ShieldCheck size={18} className="text-slate-muted" />}
                  />
                  {errors.verificationCode && <span className="text-red-500 text-xs ml-1">{errors.verificationCode}</span>}
                </div>

                {errors.apiError && (
                  <div className="p-3 bg-white text-red-700 rounded-lg text-sm text-center border border-slate-200">
                    {errors.apiError}
                  </div>
                )}

                <Button type="submit" variant="primary" fullWidth className="mt-2 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition" disabled={isVerifyingCode}>
                  {isVerifyingCode ? t('verifying') : t('verifyAndContinue')}
                </Button>

                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    onClick={() => { setIsEnteringCode(false); setErrors({}); }}
                    className="bg-transparent border-none cursor-pointer text-slate-muted hover:text-primary-blue transition-colors"
                  >
                    {t('changePhone')}
                  </button>
                  <button
                    type="button"
                    onClick={sendVerificationCode}
                    disabled={resendCooldown > 0 || isSendingCode}
                    className="bg-transparent border-none cursor-pointer text-primary-blue font-medium disabled:text-slate-muted disabled:cursor-default"
                  >
                    {isSendingCode ? t('sending') : resendCooldown > 0 ? t('resendIn', { seconds: resendCooldown }) : t('resend')}
                  </button>
                </div>
              </form>
            )}

            {step === 1 && !isEnteringCode && (
              <form onSubmit={handleNextStep} className="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out] px-1 pb-1">
                <div className="flex flex-col gap-1">
                  <Input
                    type="tel"
                    placeholder={t('phonePlaceholder')}
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      if (errors.phoneNumber) setErrors(prev => ({...prev, phoneNumber: ''}));
                    }}
                    hasError={!!errors.phoneNumber}
                    leftAddon={<Phone size={18} className="text-slate-muted" />}
                    rightAddon={isPhoneVerified ? (
                      <span className="flex items-center gap-1 text-xs font-medium text-green-600">
                        <ShieldCheck size={14} /> {t('verified')}
                      </span>
                    ) : undefined}
                  />
                  {errors.phoneNumber && <span className="text-red-500 text-xs ml-1">{errors.phoneNumber}</span>}
                </div>

                <div className="flex flex-col gap-1">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={t('passwordPlaceholder')}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) setErrors(prev => ({...prev, password: ''}));
                    }}
                    hasError={!!errors.password}
                    leftAddon={<Lock size={18} className="text-slate-muted" />}
                    rightAddon={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="bg-transparent border-none cursor-pointer text-slate-muted hover:text-slate-heading transition-colors text-sm font-medium"
                      >
                        {showPassword ? t('hidePassword') : t('showPassword')}
                      </button>
                    }
                  />
                  {errors.password && <span className="text-red-500 text-xs ml-1">{errors.password}</span>}
                </div>

                {errors.apiError && (
                  <div className="p-3 bg-white text-red-700 rounded-lg text-sm text-center mb-2 border border-slate-200">
                    {errors.apiError}
                  </div>
                )}
                <Button type="submit" variant="primary" fullWidth className="mt-2 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition" disabled={isCheckingExists || isSendingCode}>
                  {isCheckingExists ? t('checking') : isSendingCode ? t('sendingCode') : isPhoneVerified ? (
                    <>{t('continue')} <span className="ml-2">→</span></>
                  ) : t('sendCode')}
                </Button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleNextStep} className="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out] px-1 pb-1">
                <div className="flex flex-col gap-1">
                  <Input
                    type="text"
                    placeholder={t('legalNamePlaceholder')}
                    value={companyLegalName}
                    onChange={(e) => {
                      setCompanyLegalName(e.target.value);
                      if (errors.companyLegalName) setErrors(prev => ({...prev, companyLegalName: ''}));
                    }}
                    hasError={!!errors.companyLegalName}
                    leftAddon={<Building size={18} className="text-slate-muted" />}
                  />
                  {errors.companyLegalName && <span className="text-red-500 text-xs ml-1">{errors.companyLegalName}</span>}
                </div>

                <div className="flex flex-col gap-1">
                  <Input
                    type="text"
                    placeholder={t('taxCodePlaceholder')}
                    value={taxCode}
                    onChange={(e) => {
                      setTaxCode(e.target.value);
                      if (errors.taxCode) setErrors(prev => ({...prev, taxCode: ''}));
                    }}
                    hasError={!!errors.taxCode}
                    leftAddon={<FileText size={18} className="text-slate-muted" />}
                  />
                  {errors.taxCode && <span className="text-red-500 text-xs ml-1">{errors.taxCode}</span>}
                </div>

                <div className="flex flex-col gap-1">
                  <div className={`flex items-center w-full bg-surface-main rounded-lg transition-colors shadow-sm focus-within:border-primary-blue focus-within:ring-2 focus-within:ring-primary-blue/20 border ${errors.streetAddress ? 'border-red-500' : 'border-border-strong/50'}`}>
                    <div className="pl-4 pr-3 py-3.5 flex items-center text-slate-body border-r border-border-strong/50 bg-gray-50/50 rounded-l-lg">
                      <MapPin size={18} className="text-slate-muted" />
                    </div>
                    <LocationInput
                      id="enterprise-location"
                      placeholder={t('addressPlaceholder')}
                      dotColorClass="bg-primary-blue"
                      dotBgClass="bg-blue-100"
                      hoverTextClass="hover:text-primary-blue"
                      showBorder={false}
                      className="flex-1 px-4 py-3.5"
                      externalValue={mapPickedAddress}
                      onSelectLocation={(loc) => {
                        if (loc && loc.center) {
                          setLongitude(loc.center[0]);
                          setLatitude(loc.center[1]);
                          setStreetAddress(loc.place_name);
                          if (errors.streetAddress) setErrors(prev => ({...prev, streetAddress: ''}));
                        } else {
                          setLongitude(null);
                          setLatitude(null);
                          setStreetAddress('');
                        }
                      }}
                    />
                  </div>
                  {/* Chấm thẳng vị trí trên bản đồ khi địa chỉ gõ chữ không tìm ra
                      (hẻm, công trình mới). Toạ độ gửi lên là đúng chỗ ghim. */}
                  <MapAddressPicker
                    center={longitude !== null && latitude !== null ? [longitude, latitude] : null}
                    onPick={(result) => {
                      setLongitude(result.center[0]);
                      setLatitude(result.center[1]);
                      setStreetAddress(result.place_name);
                      setMapPickedAddress(result.place_name);
                      if (errors.streetAddress) setErrors(prev => ({...prev, streetAddress: ''}));
                    }}
                  />
                  {errors.streetAddress && <span className="text-red-500 text-xs ml-1">{errors.streetAddress}</span>}
                </div>

                <div className="flex flex-col gap-1">
                  <div 
                    className="flex items-center w-full bg-surface-main rounded-lg overflow-hidden transition-colors shadow-sm focus-within:border-primary-blue focus-within:ring-2 focus-within:ring-primary-blue/20 border border-border-strong/50"
                  >
                    <div className="pl-4 pr-3 py-3.5 flex items-center text-slate-body border-r border-border-strong/50 bg-gray-50/50">
                      <FileText size={18} className="text-slate-muted" />
                    </div>
                    <label className="flex-1 px-4 py-3.5 text-sm cursor-pointer overflow-hidden flex items-center justify-between hover:bg-gray-50/50 transition-colors">
                      {businessLicenseFile ? (
                        <span className="text-primary-blue font-medium truncate max-w-[200px]">{businessLicenseFile.name}</span>
                      ) : (
                        <span className="text-slate-muted">{t('licensePlaceholder')}</span>
                      )}
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            const picked = e.target.files[0];
                            setBusinessLicenseFile(picked);
                            if (ALLOWED_LICENSE_TYPES.includes(picked.type)) startLicenseUpload(picked);
                            if (errors.businessLicenseFile) setErrors(prev => ({...prev, businessLicenseFile: ''}));
                          }
                        }}
                      />
                      <span className="bg-gray-100 px-3 py-1 rounded text-xs font-medium text-slate-600 border border-gray-200">
                        {t('chooseFile')}
                      </span>
                    </label>
                  </div>
                  {errors.businessLicenseFile && <span className="text-red-500 text-xs ml-1">{errors.businessLicenseFile}</span>}
                </div>


                
                {errors.apiError && (
                  <div className="p-3 bg-white text-red-700 rounded-lg text-sm text-center border border-slate-200">
                    {errors.apiError}
                  </div>
                )}

                <div className="text-[11px] text-slate-muted mt-1">
                  {t.rich('consent', {
                    terms: (chunks) => <a href="#" className="text-primary-blue hover:underline">{chunks}</a>,
                    privacy: (chunks) => <a href="#" className="text-primary-blue hover:underline">{chunks}</a>,
                  })}
                </div>

                <Button type="submit" variant="primary" fullWidth className="mt-1 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition" disabled={isLoading}>
                  {isLoading ? t('submitting') : t('submit')}
                </Button>
              </form>
            )}

            {step === 3 && (
              <div className="flex flex-col items-center text-center animate-[fadeIn_0.5s_ease-out] py-2">
                <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mb-4">
                  <CheckCircle size={32} className="text-green-500" />
                </div>
                <h2 className="text-xl font-bold text-slate-heading mb-2">{t('success.title')}</h2>
                <p className="text-slate-body text-sm mb-6 px-2 leading-relaxed">
                  {t.rich('success.body', {
                    company: companyLegalName,
                    phone: phoneNumber,
                    name: (chunks) => <strong className="text-slate-heading">{chunks}</strong>,
                    contact: (chunks) => <strong className="text-primary-blue">{chunks}</strong>,
                    br: () => <br />,
                  })}
                </p>

                <Button onClick={() => router.push('/dashboard')} variant="primary" fullWidth className="py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition">
                  {t('success.goToDashboard')}
                </Button>
              </div>
            )}

            {step < 3 && (
              <div className="mt-6 text-center text-sm text-slate-body">
                {t('haveAccount')} <Link href="/login" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">{t('signInNow')}</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
