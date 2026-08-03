'use client';

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useDispatch, useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { setRoleSelected } from '@/features/auth/store/authSlice';
import { Input } from '@/components/ui/Input/Input';
import { Button } from '@/components/ui/Button/Button';
import { 
  Building2, 
  Truck, 
  Bike, 
  FileText, 
  Upload, 
  ArrowLeft, 
  ArrowRight, 
  Check, 
  AlertCircle,
  ShieldCheck,
  Scale,
  Maximize2
} from 'lucide-react';
import { VehicleCategory } from '@/features/auth/types';

export default function DriverSetupPage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { isAuthenticated, isRoleSelected } = useSelector((state: RootState) => state.auth);

  // Flow State
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [loading, setLoading] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Form Fields
  const [vehicleCategory, setVehicleCategory] = useState<VehicleCategory | null>(null);
  
  // Step 2: License info
  const [driverName, setDriverName] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseClass, setLicenseClass] = useState('B2');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [licenseFront, setLicenseFront] = useState<string | null>(null);
  const [licenseBack, setLicenseBack] = useState<string | null>(null);

  // Step 3: Vehicle info
  const [plateNumber, setPlateNumber] = useState('');
  const [registrationCert, setRegistrationCert] = useState<string | null>(null);
  const [loadCapacity, setLoadCapacity] = useState<string>('');
  const [boxLength, setBoxLength] = useState<string>('');
  const [boxWidth, setBoxWidth] = useState<string>('');
  const [boxHeight, setBoxHeight] = useState<string>('');

  // Validation / Error States
  const [validationError, setValidationError] = useState<string | null>(null);
  
  // Mock image upload states
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  useEffect(() => {
    // If not logged in, redirect to login
    if (!isAuthenticated) {
      router.push('/login');
    }
  }, [isAuthenticated, router]);

  // Handle Mock Upload
  const handleMockUpload = (field: 'licenseFront' | 'licenseBack' | 'registrationCert') => {
    setUploadingField(field);
    setTimeout(() => {
      if (field === 'licenseFront') setLicenseFront('/images/mock_front.png');
      if (field === 'licenseBack') setLicenseBack('/images/mock_back.png');
      if (field === 'registrationCert') setRegistrationCert('/images/mock_cert.png');
      setUploadingField(null);
    }, 1200);
  };

  // Check License Class Validity for vehicle types
  const validateLicenseClass = (vehicleType: VehicleCategory, licenseCls: string): boolean => {
    const isHeavyVehicle = vehicleType === 'VAN' || vehicleType === 'TRUCK';
    if (isHeavyVehicle) {
      const validClasses = ['B2', 'C', 'D', 'E', 'F'];
      return validClasses.includes(licenseCls.toUpperCase());
    }
    return true; // Motorcycle & Pickup (B1/B2) usually accept basic
  };

  const handleNextStep = () => {
    setValidationError(null);

    if (step === 1) {
      if (!vehicleCategory) {
        setValidationError('Vui lòng chọn một nhóm phương tiện.');
        return;
      }
      setStep(2);
    } else if (step === 2) {
      if (!driverName.trim()) {
        setValidationError('Vui lòng nhập tên tài xế.');
        return;
      }
      if (!licenseNumber.trim()) {
        setValidationError('Vui lòng nhập số GPLX.');
        return;
      }
      if (!licenseExpiry) {
        setValidationError('Vui lòng nhập ngày hết hạn GPLX.');
        return;
      }
      if (!licenseFront || !licenseBack) {
        setValidationError('Vui lòng tải lên hình ảnh mặt trước và mặt sau của GPLX.');
        return;
      }

      // Check validation license class
      if (vehicleCategory && !validateLicenseClass(vehicleCategory, licenseClass)) {
        setValidationError(`Hạng bằng lái ${licenseClass} không phù hợp với nhóm phương tiện ${vehicleCategory}. Yêu cầu tối thiểu hạng B2.`);
        return;
      }

      setStep(3);
    }
  };

  const handlePrevStep = () => {
    setValidationError(null);
    if (step === 2) setStep(1);
    if (step === 3) setStep(2);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    // Validate Step 3
    if (!plateNumber.trim()) {
      setValidationError('Vui lòng nhập biển số xe.');
      return;
    }
    if (!registrationCert) {
      setValidationError(
        vehicleCategory === 'MOTORCYCLE' 
          ? 'Vui lòng tải lên ảnh Giấy đăng ký xe (Cà vẹt).' 
          : 'Vui lòng tải lên ảnh Giấy đăng kiểm xe.'
      );
      return;
    }

    if (vehicleCategory !== 'MOTORCYCLE') {
      if (!loadCapacity || Number(loadCapacity) <= 0) {
        setValidationError('Vui lòng nhập khối lượng chuyên chở hợp lệ.');
        return;
      }
      if (!boxLength || !boxWidth || !boxHeight) {
        setValidationError('Vui lòng nhập đầy đủ kích thước lọt lòng thùng xe.');
        return;
      }
    }

    setLoading(true);

    // Mock API Onboarding Submit
    setTimeout(() => {
      setLoading(false);
      setSubmitSuccess(true);
      dispatch(setRoleSelected(true));
      
      // Redirect after 3s
      setTimeout(() => {
        router.push('/');
      }, 3000);
    }, 2000);
  };

  if (submitSuccess) {
    return (
      <div className="flex min-h-screen w-screen bg-surface-paper items-center justify-center p-4">
        <div className="w-full max-w-[600px] px-8 py-12 bg-surface-main rounded-2xl shadow-xl flex flex-col items-center text-center animate-[fadeIn_0.5s_ease-out]">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-500 rounded-full flex items-center justify-center mb-6 shadow-inner animate-[scaleIn_0.3s_ease-out]">
            <Check size={48} className="stroke-[3]" />
          </div>
          <h1 className="text-2xl font-bold text-slate-heading mb-4">Gửi Hồ Sơ Thành Công!</h1>
          <p className="text-slate-body text-base max-w-[450px] mb-6">
            Thông tin của bạn đã được tiếp nhận và chuyển đến bộ phận phê duyệt. 
            Tài khoản tài xế sẽ hoạt động sau khi hồ sơ được kiểm duyệt.
          </p>
          <div className="flex items-center justify-center gap-2 text-slate-muted text-sm bg-slate-50 px-4 py-2.5 rounded-lg border border-slate-200">
            <ShieldCheck size={18} className="text-emerald-500" />
            <span>Đang chuyển hướng về trang chủ...</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen w-screen bg-surface-paper items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-[800px] bg-surface-main rounded-2xl shadow-xl border border-slate-divider overflow-hidden flex flex-col">
        
        {/* Header & Steps Indicator */}
        <div className="px-8 pt-8 pb-6 border-b border-slate-divider bg-slate-50/50">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-heading">Khai Báo Thông Tin Tài Xế</h1>
              <p className="text-slate-body text-xs mt-1">Hoàn tất các bước đăng ký để bắt đầu nhận đơn vận chuyển.</p>
            </div>
            
            {/* Step Wizard indicators */}
            <div className="flex items-center gap-2">
              {[1, 2, 3].map((s) => (
                <div key={s} className="flex items-center">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-all ${
                    step === s 
                      ? 'bg-primary-blue text-white shadow-md shadow-primary-blue/20 ring-4 ring-primary-blue/15' 
                      : step > s 
                        ? 'bg-emerald-500 text-white' 
                        : 'bg-white text-slate-muted border border-slate-divider'
                  }`}>
                    {step > s ? <Check size={16} className="stroke-[2.5]" /> : s}
                  </div>
                  {s < 3 && (
                    <div className={`w-8 md:w-12 h-[2px] mx-1 transition-all ${
                      step > s ? 'bg-emerald-500' : 'bg-slate-200'
                    }`} />
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className="flex-1 p-8">
          {validationError && (
            <div className="mb-6 flex items-start gap-3 bg-red-50 text-red-700 p-4 rounded-xl border border-red-100 animate-[shake_0.5s_ease-in-out]">
              <AlertCircle size={20} className="flex-shrink-0 mt-0.5" />
              <div className="text-sm font-medium">{validationError}</div>
            </div>
          )}

          {/* STEP 1: VEHICLE CATEGORY */}
          {step === 1 && (
            <div className="animate-[fadeIn_0.3s_ease-out]">
              <h3 className="text-lg font-semibold text-slate-heading mb-6">Bước 1: Chọn Nhóm Phương Tiện</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                
                {/* Motorcycle Card */}
                <div 
                  onClick={() => setVehicleCategory('MOTORCYCLE')}
                  className={`cursor-pointer rounded-xl border-2 p-6 flex items-start gap-4 transition-all ${
                    vehicleCategory === 'MOTORCYCLE' 
                      ? 'border-primary-blue bg-primary-blue/5 shadow-md shadow-primary-blue/5' 
                      : 'border-slate-divider hover:border-primary-blue/50'
                  }`}
                >
                  <div className={`p-3 rounded-lg ${vehicleCategory === 'MOTORCYCLE' ? 'bg-primary-blue text-white' : 'bg-slate-100 text-slate-muted'}`}>
                    <Bike size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-heading text-base">Xe Máy (Motorcycle)</h4>
                    <p className="text-xs text-slate-body mt-1">Phù hợp giao đồ ăn, bưu phẩm nhỏ, giao hàng chặng cuối.</p>
                  </div>
                </div>

                {/* Pickup Card */}
                <div 
                  onClick={() => setVehicleCategory('PICKUP')}
                  className={`cursor-pointer rounded-xl border-2 p-6 flex items-start gap-4 transition-all ${
                    vehicleCategory === 'PICKUP' 
                      ? 'border-primary-blue bg-primary-blue/5 shadow-md shadow-primary-blue/5' 
                      : 'border-slate-divider hover:border-primary-blue/50'
                  }`}
                >
                  <div className={`p-3 rounded-lg ${vehicleCategory === 'PICKUP' ? 'bg-primary-blue text-white' : 'bg-slate-100 text-slate-muted'}`}>
                    <Truck size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-heading text-base">Xe Bán Tải (Pickup)</h4>
                    <p className="text-xs text-slate-body mt-1">Phù hợp hàng hóa trung bình, cồng kềnh nhẹ, chuyển nhà nhỏ.</p>
                  </div>
                </div>

                {/* Van Card */}
                <div 
                  onClick={() => setVehicleCategory('VAN')}
                  className={`cursor-pointer rounded-xl border-2 p-6 flex items-start gap-4 transition-all ${
                    vehicleCategory === 'VAN' 
                      ? 'border-primary-blue bg-primary-blue/5 shadow-md shadow-primary-blue/5' 
                      : 'border-slate-divider hover:border-primary-blue/50'
                  }`}
                >
                  <div className={`p-3 rounded-lg ${vehicleCategory === 'VAN' ? 'bg-primary-blue text-white' : 'bg-slate-100 text-slate-muted'}`}>
                    <Building2 size={24} />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-heading text-base">Xe Van</h4>
                    <p className="text-xs text-slate-body mt-1">Dành cho chuyển hàng đô thị giờ cao điểm, bảo quản kín đáo.</p>
                  </div>
                </div>

                {/* Truck Card */}
                <div 
                  onClick={() => setVehicleCategory('TRUCK')}
                  className={`cursor-pointer rounded-xl border-2 p-6 flex items-start gap-4 transition-all ${
                    vehicleCategory === 'TRUCK' 
                      ? 'border-primary-blue bg-primary-blue/5 shadow-md shadow-primary-blue/5' 
                      : 'border-slate-divider hover:border-primary-blue/50'
                  }`}
                >
                  <div className={`p-3 rounded-lg ${vehicleCategory === 'TRUCK' ? 'bg-primary-blue text-white' : 'bg-slate-100 text-slate-muted'}`}>
                    <Truck size={24} className="scale-x-[-1]" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-heading text-base">Xe Tải (Truck)</h4>
                    <p className="text-xs text-slate-body mt-1">Hàng hóa tải trọng lớn, cồng kềnh, chuyển kho hàng liên tỉnh.</p>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* STEP 2: PERSONAL ID & LICENSE */}
          {step === 2 && (
            <div className="animate-[fadeIn_0.3s_ease-out] flex flex-col gap-6">
              <h3 className="text-lg font-semibold text-slate-heading">Bước 2: Định Danh & Giấy Phép Lái Xe</h3>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-heading">Họ và Tên Tài Xế</label>
                  <Input 
                    type="text" 
                    placeholder="Nguyễn Văn A" 
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-heading">Hạng GPLX</label>
                    <select 
                      value={licenseClass} 
                      onChange={(e) => setLicenseClass(e.target.value)}
                      className="bg-surface-main border border-border-strong rounded-lg px-4 py-3.5 text-slate-heading focus:outline-none focus:border-primary-blue focus:ring-2 focus:ring-primary-blue/20"
                    >
                      <option value="A1">A1 (Mô tô nhỏ)</option>
                      <option value="A2">A2 (Mô tô lớn)</option>
                      <option value="B1">B1 (Ô tô tự động)</option>
                      <option value="B2">B2 (Ô tô số sàn)</option>
                      <option value="C">C (Xe tải &gt;3.5t)</option>
                      <option value="D">D (Khách 10-30 chỗ)</option>
                      <option value="E">E (Khách &gt;30 chỗ)</option>
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-heading">Ngày Hết Hạn</label>
                    <Input 
                      type="date" 
                      value={licenseExpiry}
                      onChange={(e) => setLicenseExpiry(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 md:col-span-2">
                  <label className="text-sm font-semibold text-slate-heading">Số Giấy Phép Lái Xe (GPLX)</label>
                  <Input 
                    type="text" 
                    placeholder="Số GPLX 12 chữ số" 
                    value={licenseNumber}
                    onChange={(e) => setLicenseNumber(e.target.value)}
                  />
                </div>
              </div>

              {/* Upload license front/back */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
                
                {/* Front Image */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-slate-body">Ảnh Mặt Trước GPLX</span>
                  <div 
                    onClick={() => handleMockUpload('licenseFront')}
                    className={`h-[150px] border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors p-4 relative overflow-hidden ${
                      licenseFront ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-divider hover:border-primary-blue'
                    }`}
                  >
                    {uploadingField === 'licenseFront' ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-6 h-6 border-2 border-primary-blue border-t-transparent rounded-full animate-spin" />
                        <span className="text-xs text-slate-muted font-medium">Đang tải lên...</span>
                      </div>
                    ) : licenseFront ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5">
                        <ShieldCheck size={36} className="text-emerald-500" />
                        <span className="text-xs font-semibold text-emerald-700">Đã tải lên mặt trước</span>
                        <span className="text-[10px] text-slate-muted hover:underline mt-1">Chụp lại</span>
                      </div>
                    ) : (
                      <>
                        <Upload size={24} className="text-slate-muted mb-2" />
                        <span className="text-xs font-medium text-slate-heading">Tải lên mặt trước</span>
                        <span className="text-[10px] text-slate-muted mt-1">PNG, JPG tối đa 5MB</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Back Image */}
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-bold text-slate-body">Ảnh Mặt Sau GPLX</span>
                  <div 
                    onClick={() => handleMockUpload('licenseBack')}
                    className={`h-[150px] border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors p-4 relative overflow-hidden ${
                      licenseBack ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-divider hover:border-primary-blue'
                    }`}
                  >
                    {uploadingField === 'licenseBack' ? (
                      <div className="flex flex-col items-center gap-2">
                        <div className="w-6 h-6 border-2 border-primary-blue border-t-transparent rounded-full animate-spin" />
                        <span className="text-xs text-slate-muted font-medium">Đang tải lên...</span>
                      </div>
                    ) : licenseBack ? (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5">
                        <ShieldCheck size={36} className="text-emerald-500" />
                        <span className="text-xs font-semibold text-emerald-700">Đã tải lên mặt sau</span>
                        <span className="text-[10px] text-slate-muted hover:underline mt-1">Chụp lại</span>
                      </div>
                    ) : (
                      <>
                        <Upload size={24} className="text-slate-muted mb-2" />
                        <span className="text-xs font-medium text-slate-heading">Tải lên mặt sau</span>
                        <span className="text-[10px] text-slate-muted mt-1">PNG, JPG tối đa 5MB</span>
                      </>
                    )}
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* STEP 3: VEHICLE DECLARATION & CONDITIONAL LOGIC */}
          {step === 3 && (
            <form onSubmit={handleSubmit} className="animate-[fadeIn_0.3s_ease-out] flex flex-col gap-6">
              <div>
                <h3 className="text-lg font-semibold text-slate-heading">Bước 3: Khai Báo Phương Tiện</h3>
                <p className="text-slate-body text-xs mt-1">
                  Nhóm phương tiện: <span className="font-bold text-primary-blue">{vehicleCategory}</span>
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="flex flex-col gap-1.5">
                  <label className="text-sm font-semibold text-slate-heading">Biển Số Xe</label>
                  <Input 
                    type="text" 
                    placeholder="Ví dụ: 59A-123.45" 
                    value={plateNumber}
                    onChange={(e) => setPlateNumber(e.target.value)}
                  />
                </div>

                {/* Conditional load capacity for non-motorcycle */}
                {vehicleCategory !== 'MOTORCYCLE' && (
                  <div className="flex flex-col gap-1.5">
                    <label className="text-sm font-semibold text-slate-heading flex items-center gap-1.5">
                      <Scale size={16} className="text-slate-muted" />
                      Tải Trọng Chuyên Chở (kg)
                    </label>
                    <Input 
                      type="number" 
                      placeholder="Ví dụ: 1500" 
                      value={loadCapacity}
                      onChange={(e) => setLoadCapacity(e.target.value)}
                    />
                  </div>
                )}
              </div>

              {/* Conditional size input for non-motorcycle */}
              {vehicleCategory !== 'MOTORCYCLE' && (
                <div className="flex flex-col gap-2 bg-slate-50/50 p-5 border border-slate-divider rounded-xl">
                  <label className="text-sm font-bold text-slate-heading flex items-center gap-1.5 mb-2">
                    <Maximize2 size={16} className="text-slate-muted" />
                    Kích Thước Thùng Xe Lọt Lòng (mm)
                  </label>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-slate-body font-semibold">Chiều Dài</span>
                      <Input 
                        type="number" 
                        placeholder="Dài" 
                        value={boxLength}
                        onChange={(e) => setBoxLength(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-slate-body font-semibold">Chiều Rộng</span>
                      <Input 
                        type="number" 
                        placeholder="Rộng" 
                        value={boxWidth}
                        onChange={(e) => setBoxWidth(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <span className="text-xs text-slate-body font-semibold">Chiều Cao</span>
                      <Input 
                        type="number" 
                        placeholder="Cao" 
                        value={boxHeight}
                        onChange={(e) => setBoxHeight(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Upload Certificate Photo */}
              <div className="flex flex-col gap-1.5">
                <label className="text-sm font-semibold text-slate-heading">
                  {vehicleCategory === 'MOTORCYCLE' 
                    ? 'Ảnh Giấy Đăng Ký Xe (Cà vẹt xe)' 
                    : 'Ảnh Giấy Chứng Nhận Đăng Kiểm Xe'
                  }
                </label>
                <div 
                  onClick={() => handleMockUpload('registrationCert')}
                  className={`h-[160px] border-2 border-dashed rounded-xl flex flex-col items-center justify-center cursor-pointer transition-colors p-4 relative overflow-hidden ${
                    registrationCert ? 'border-emerald-500 bg-emerald-50/20' : 'border-slate-divider hover:border-primary-blue'
                  }`}
                >
                  {uploadingField === 'registrationCert' ? (
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-6 h-6 border-2 border-primary-blue border-t-transparent rounded-full animate-spin" />
                      <span className="text-xs text-slate-muted font-medium">Đang tải lên tài liệu...</span>
                    </div>
                  ) : registrationCert ? (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5">
                      <FileText size={40} className="text-emerald-500" />
                      <span className="text-xs font-semibold text-emerald-700">
                        {vehicleCategory === 'MOTORCYCLE' 
                          ? 'Đã tải lên ảnh đăng ký xe' 
                          : 'Đã tải lên ảnh chứng nhận đăng kiểm'
                        }
                      </span>
                      <span className="text-[10px] text-slate-muted hover:underline mt-1">Chụp lại</span>
                    </div>
                  ) : (
                    <>
                      <Upload size={28} className="text-slate-muted mb-2" />
                      <span className="text-xs font-semibold text-slate-heading">Tải lên tài liệu xe</span>
                      <span className="text-[10px] text-slate-muted mt-1">PNG, JPG hoặc PDF tối đa 5MB</span>
                    </>
                  )}
                </div>
              </div>
            </form>
          )}
        </div>

        {/* Footer controls */}
        <div className="px-8 py-5 border-t border-slate-divider bg-slate-50/50 flex justify-between items-center">
          <div>
            {step > 1 && (
              <Button variant="secondary" onClick={handlePrevStep} className="gap-2 py-3 px-5">
                <ArrowLeft size={16} />
                <span>Quay lại</span>
              </Button>
            )}
          </div>
          <div>
            {step < 3 ? (
              <Button variant="primary" onClick={handleNextStep} className="gap-2 py-3 px-6">
                <span>Tiếp tục</span>
                <ArrowRight size={16} />
              </Button>
            ) : (
              <Button 
                variant="primary" 
                onClick={handleSubmit} 
                className="gap-2 py-3 px-8 bg-emerald-600 hover:bg-emerald-700 shadow-md shadow-emerald-600/10 text-white" 
                disabled={loading}
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Đang xử lý...</span>
                  </>
                ) : (
                  <>
                    <span>Gửi hồ sơ</span>
                    <Check size={16} />
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
