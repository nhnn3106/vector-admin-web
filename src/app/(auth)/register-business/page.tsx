'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { CheckCircle, Building, Mail, Phone, Lock, FileText, ArrowLeft, MapPin, Locate } from 'lucide-react';
import { useRegisterEnterpriseMutation, useCheckUserExistsMutation } from '@/features/auth/api/authApi';
import { LocationInput } from '@/components/ui/LocationInput';
import { API_CONFIG } from '@/config/api';

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

/** Khớp với ALLOWED_REGISTRATION_CONTENT_TYPES của storage-service. */
const ALLOWED_LICENSE_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export default function RegisterBusinessPage() {
  const router = useRouter();
  const [registerEnterprise] = useRegisterEnterpriseMutation();
  const [checkUserExists, { isLoading: isCheckingExists }] = useCheckUserExistsMutation();

  const [step, setStep] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  // Step 1: Account
  const [phoneNumber, setPhoneNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Business
  const [companyLegalName, setCompanyLegalName] = useState('');
  const [taxCode, setTaxCode] = useState('');
  
  // Address
  const [streetAddress, setStreetAddress] = useState('');
  const [longitude, setLongitude] = useState<number | null>(null);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [businessLicenseFile, setBusinessLicenseFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isLocating, setIsLocating] = useState(false);
  const [forceStreetAddress, setForceStreetAddress] = useState<string | undefined>(undefined);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Trình duyệt không hỗ trợ Geolocation');
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(async (position) => {
      const { latitude: lat, longitude: lng } = position.coords;
      try {
        const res = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${lng},${lat}.json?access_token=${MAPBOX_TOKEN}&language=vi`);
        const data = await res.json();
        if (data.features && data.features.length > 0) {
          const feature = data.features[0];
          setLongitude(lng);
          setLatitude(lat);
          setStreetAddress(feature.place_name);
          setForceStreetAddress(feature.place_name);
          if (errors.streetAddress) setErrors(prev => ({ ...prev, streetAddress: '' }));
        } else {
          alert('Không thể xác định địa chỉ từ toạ độ hiện tại.');
        }
      } catch (error) {
        console.error("Error reverse geocoding:", error);
        alert('Có lỗi xảy ra khi lấy địa chỉ.');
      } finally {
        setIsLocating(false);
      }
    }, (error) => {
      setIsLocating(false);
      alert('Không thể lấy vị trí hiện tại: ' + error.message);
    }, {
      enableHighAccuracy: true,
      timeout: 10000,
      maximumAge: 60000
    });
  };

  const validateStep1 = () => {
    const newErrors: Record<string, string> = {};
    if (!phoneNumber) newErrors.phoneNumber = 'Vui lòng nhập số điện thoại';
    else if (!/^(0|\+84)[3|5|7|8|9][0-9]{8}$/.test(phoneNumber)) newErrors.phoneNumber = 'Số điện thoại không hợp lệ';

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) newErrors.email = 'Email không hợp lệ';

    if (!password) newErrors.password = 'Vui lòng nhập mật khẩu';
    else if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(password)) {
      newErrors.password = 'Mật khẩu phải từ 8 ký tự, gồm chữ hoa, chữ thường, số và ký tự đặc biệt';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const validateStep2 = () => {
    const newErrors: Record<string, string> = {};
    if (!companyLegalName) newErrors.companyLegalName = 'Vui lòng nhập tên pháp lý';
    if (!taxCode) newErrors.taxCode = 'Vui lòng nhập mã số thuế';
    else if (!/^\d{10}(-\d{3})?$/.test(taxCode)) newErrors.taxCode = 'Mã số thuế không hợp lệ (10 số, có thể kèm -xxx cho chi nhánh)';
    
    if (!streetAddress || longitude === null || latitude === null) newErrors.streetAddress = 'Vui lòng chọn Địa chỉ từ gợi ý';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleNextStep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step === 1) {
      if (validateStep1()) {
        try {
          const res = await checkUserExists({ phoneNumber, email: email || undefined }).unwrap();
          if (res && res.status === 200) {
            setStep(2);
          }
        } catch (error: any) {
          if (error.data?.message) {
            if (error.data.message.includes('Số điện thoại')) {
              setErrors(prev => ({ ...prev, phoneNumber: error.data.message }));
            } else if (error.data.message.includes('Email')) {
              setErrors(prev => ({ ...prev, email: error.data.message }));
            } else {
              setErrors(prev => ({ ...prev, apiError: error.data.message }));
            }
          } else {
            setErrors(prev => ({ ...prev, apiError: 'Đã có lỗi xảy ra khi kiểm tra tài khoản' }));
          }
        }
      }
    } else if (step === 2) {
      if (validateStep2()) handleMockRegister();
    }
  };

  const handleMockRegister = async () => {
    setIsLoading(true);
    try {
      let businessLicenseUrl = "";
      if (businessLicenseFile) {
        // Storage chỉ ký URL cho các loại tệp giấy tờ. Chặn ngay ở đây để người
        // dùng thấy lý do, thay vì nhận 400 trống không từ backend.
        if (!ALLOWED_LICENSE_TYPES.includes(businessLicenseFile.type)) {
          throw new Error('Giấy phép kinh doanh chỉ nhận ảnh JPG, PNG, WebP hoặc tệp PDF.');
        }

        // 1. Xin Presigned URL từ Backend
        const ext = businessLicenseFile.name.split('.').pop();
        const apiBaseUrl = API_CONFIG.apiBaseUrl;
        const query = new URLSearchParams({
          fileName: `license.${ext}`,
          contentType: businessLicenseFile.type,
        });
        // Nhánh `registration` là đường public duy nhất của storage-service —
        // người đăng ký chưa có tài khoản nên chưa thể có token. Đường cũ
        // `/v1/upload/presigned-url` không tồn tại ở storage-service.
        const res = await fetch(
          `${apiBaseUrl}/v1/upload/registration/business-license/presigned-url?${query.toString()}`,
        );
        if (!res.ok) throw new Error("Could not get presigned URL");
        const { uploadUrl, fileUrl } = await res.json();

        // 2. Upload file trực tiếp lên S3 qua Presigned URL
        const uploadRes = await fetch(uploadUrl, {
          method: 'PUT',
          body: businessLicenseFile,
          headers: {
            'Content-Type': businessLicenseFile.type,
          },
        });

        if (!uploadRes.ok) throw new Error("Upload failed");
        businessLicenseUrl = fileUrl;
        console.log("File uploaded successfully. URL:", fileUrl);
      }

      // 3. Prepare data
      const registerData = {
        email: email.trim(),
        phoneNumber: phoneNumber.trim(),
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
      setErrors({ apiError: error?.data?.message || error.message || 'Có lỗi xảy ra, vui lòng thử lại' });
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-surface-paper">
      {/* Left Banner */}
      <div className="hidden md:block flex-1 relative bg-gray-50">
        <Image
          src="/images/login_banner_no_text_v2.png"
          alt="Register Banner"
          fill
          sizes="(max-width: 768px) 100vw, 50vw"
          className="object-cover"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-r from-transparent to-surface-paper pointer-events-none" />

        {/* Overlaid Information */}
        <div className="absolute bottom-12 left-12 right-12 bg-white/80 backdrop-blur-md p-6 rounded-2xl shadow-xl">
          <h2 className="text-xl font-bold text-slate-heading mb-2">Đối tác Doanh nghiệp</h2>
          <p className="text-slate-body text-sm">
            Gia nhập mạng lưới vận tải Vector Admin để tối ưu hoá chi phí logistics, quản lý đơn hàng thông minh và mở rộng quy mô kinh doanh của bạn.
          </p>
        </div>
      </div>

      {/* Right Form Area */}
      <div className="flex-1 flex flex-col justify-center items-center p-4">
        <div className="w-full max-w-[480px] px-6 sm:px-10 py-8 bg-surface-main rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-border-strong/30 relative flex flex-col max-h-full">

          {/* Back button (if step 2) */}
          {step === 2 && (
            <button
              onClick={() => setStep(1)}
              type="button"
              className="absolute top-6 left-6 flex items-center text-slate-muted hover:text-primary-blue transition-colors text-sm font-medium"
            >
              <ArrowLeft size={16} className="mr-1" /> Quay lại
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
                <h1 className="text-xl font-bold text-slate-heading mt-2">Đăng ký Doanh nghiệp</h1>
                <p className="text-slate-body text-xs text-center">
                  {step === 1 ? 'Bước 1: Thông tin tài khoản đăng nhập' : 'Bước 2: Hồ sơ doanh nghiệp'}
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
            {step === 1 && (
              <form onSubmit={handleNextStep} className="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out] px-1 pb-1">
                <div className="flex flex-col gap-1">
                  <Input
                    type="tel"
                    placeholder="Số điện thoại đăng nhập *"
                    value={phoneNumber}
                    onChange={(e) => {
                      setPhoneNumber(e.target.value);
                      if (errors.phoneNumber) setErrors(prev => ({...prev, phoneNumber: ''}));
                    }}
                    hasError={!!errors.phoneNumber}
                    leftAddon={<Phone size={18} className="text-slate-muted" />}
                  />
                  {errors.phoneNumber && <span className="text-red-500 text-xs ml-1">{errors.phoneNumber}</span>}
                </div>

                <div className="flex flex-col gap-1">
                  <Input
                    type="email"
                    placeholder="Email liên hệ (Tuỳ chọn)"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errors.email) setErrors(prev => ({...prev, email: ''}));
                    }}
                    hasError={!!errors.email}
                    leftAddon={<Mail size={18} className="text-slate-muted" />}
                  />
                  {errors.email && <span className="text-red-500 text-xs ml-1">{errors.email}</span>}
                </div>

                <div className="flex flex-col gap-1">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Mật khẩu *"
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
                        {showPassword ? 'Ẩn' : 'Hiện'}
                      </button>
                    }
                  />
                  {errors.password && <span className="text-red-500 text-xs ml-1">{errors.password}</span>}
                </div>

                {errors.apiError && (
                  <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm text-center mb-2">
                    {errors.apiError}
                  </div>
                )}
                <Button type="submit" variant="primary" fullWidth className="mt-2 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all" disabled={isCheckingExists}>
                  {isCheckingExists ? 'Đang kiểm tra...' : (
                    <>Tiếp tục <span className="ml-2">→</span></>
                  )}
                </Button>
              </form>
            )}

            {step === 2 && (
              <form onSubmit={handleNextStep} className="flex flex-col gap-4 animate-[fadeIn_0.3s_ease-out] px-1 pb-1">
                <div className="flex flex-col gap-1">
                  <Input
                    type="text"
                    placeholder="Tên pháp lý công ty *"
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
                    placeholder="Mã số thuế *"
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
                      placeholder="Tìm kiếm địa chỉ doanh nghiệp... *"
                      dotColorClass="bg-primary-blue"
                      dotBgClass="bg-blue-100"
                      hoverTextClass="hover:text-primary-blue"
                      showBorder={false}
                      className="flex-1 px-4 py-3.5"
                      rightIcon={
                        <button
                          type="button"
                          disabled={isLocating}
                          onClick={(e) => { e.preventDefault(); handleGetCurrentLocation(); }}
                          className={`p-1 transition-colors rounded ${isLocating ? 'text-blue-400 bg-blue-50 cursor-not-allowed' : 'hover:text-primary-blue hover:bg-blue-100 bg-blue-50 text-blue-500'}`}
                          title="Lấy vị trí hiện tại của thiết bị"
                        >
                          {isLocating ? <div className="w-4 h-4 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin"></div> : <Locate size={16} />}
                        </button>
                      }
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
                      externalValue={forceStreetAddress}
                    />
                  </div>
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
                        <span className="text-slate-muted">Tải lên Giấy phép kinh doanh *</span>
                      )}
                      <input 
                        type="file" 
                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                        className="hidden"
                        onChange={(e) => {
                          if (e.target.files && e.target.files[0]) {
                            setBusinessLicenseFile(e.target.files[0]);
                            if (errors.businessLicenseFile) setErrors(prev => ({...prev, businessLicenseFile: ''}));
                          }
                        }}
                      />
                      <span className="bg-gray-100 px-3 py-1 rounded text-xs font-medium text-slate-600 border border-gray-200">
                        Chọn file
                      </span>
                    </label>
                  </div>
                  {errors.businessLicenseFile && <span className="text-red-500 text-xs ml-1">{errors.businessLicenseFile}</span>}
                </div>


                
                {errors.apiError && (
                  <div className="p-3 bg-red-50 text-red-600 rounded-lg text-sm text-center">
                    {errors.apiError}
                  </div>
                )}

                <div className="text-[11px] text-slate-muted mt-1">
                  Bằng việc nhấn Đăng ký, bạn đồng ý với <a href="#" className="text-primary-blue hover:underline">Điều khoản dịch vụ</a> và <a href="#" className="text-primary-blue hover:underline">Chính sách bảo mật</a> của chúng tôi.
                </div>

                <Button type="submit" variant="primary" fullWidth className="mt-1 py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all" disabled={isLoading}>
                  {isLoading ? 'Đang xử lý...' : 'Hoàn tất đăng ký'}
                </Button>
              </form>
            )}

            {step === 3 && (
              <div className="flex flex-col items-center text-center animate-[fadeIn_0.5s_ease-out] py-2">
                <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mb-4">
                  <CheckCircle size={32} className="text-green-500" />
                </div>
                <h2 className="text-xl font-bold text-slate-heading mb-2">Đăng ký thành công!</h2>
                <p className="text-slate-body text-sm mb-6 px-2 leading-relaxed">
                  Hồ sơ doanh nghiệp <strong className="text-slate-heading">{companyLegalName}</strong> đã được gửi.<br /><br />Đội ngũ của Vector Admin sẽ xét duyệt và liên hệ qua SĐT <strong className="text-primary-blue">{phoneNumber}</strong> trong thời gian sớm nhất.
                </p>

                <Button onClick={() => router.push('/dashboard')} variant="primary" fullWidth className="py-3 shadow-md hover:-translate-y-0.5 hover:shadow-lg transition-all">
                  Đi tới Dashboard
                </Button>
              </div>
            )}

            {step < 3 && (
              <div className="mt-6 text-center text-sm text-slate-body">
                Đã có tài khoản? <Link href="/login" className="text-primary-blue font-semibold hover:opacity-80 transition-opacity">Đăng nhập ngay</Link>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
