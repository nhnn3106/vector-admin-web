import { describe, expect, it } from 'vitest';
import {
  availableActions,
  conditionSummary,
  discountSummary,
  emptyPromotionForm,
  monthlyFormFrom,
  monthlyRequestFrom,
  parseEnterpriseIds,
  promotionErrorMessage,
  promotionFormFrom,
  promotionRequestFrom,
  validateMonthlyForm,
  validatePromotionForm,
  type PromotionCampaign,
} from './promotions';

const campaign: PromotionCampaign = {
  id: 'c1',
  name: 'Đủ 10 đơn giảm 20%',
  description: null,
  status: 'ACTIVE',
  triggerType: 'ORDER_MILESTONE',
  requiredCompletedOrders: 10,
  countingWindow: 'CAMPAIGN_PERIOD',
  windowDays: null,
  minCountedBaseFee: 20000,
  repeatable: false,
  eligibleTiers: ['VANG'],
  newEnterpriseOnly: false,
  targetEnterpriseIds: [],
  discountType: 'PERCENT',
  discountValue: 0.2,
  maxDiscountAmount: 30000,
  minOrderBaseFee: 0,
  serviceTypes: ['STANDARD'],
  totalQuota: 100,
  maxPerEnterprise: 1,
  budgetAmount: 3000000,
  startsAt: '2026-10-15T08:00:00',
  endsAt: '2026-11-15T08:00:00',
  voucherValidDays: 30,
  voucherExpiresAt: null,
  loyaltyMilestones: [],
  minRedemptionRatio: null,
  issuedCount: 3,
  issuedValue: 90000,
  usedCount: 1,
  usedAmount: 8000,
  availableCount: 2,
  revokedCount: 0,
  enterpriseCount: 3,
  conditionsLocked: true,
  createdAt: '2026-10-14T08:00:00',
  updatedAt: '2026-10-14T08:00:00',
};

describe('nhãn chương trình', () => {
  it('tóm tắt phần thưởng theo kiểu giảm', () => {
    expect(discountSummary(campaign)).toBe('Giảm 20%, tối đa 30.000₫');
    expect(discountSummary({ ...campaign, discountType: 'FIXED', discountValue: 25000, maxDiscountAmount: null }))
      .toBe('Giảm 25.000₫');
  });

  it('tóm tắt điều kiện gồm số đơn, khoảng đếm và hạng', () => {
    expect(conditionSummary(campaign)).toBe('Đủ 10 đơn hoàn thành trong thời gian chương trình · hạng Vàng');
    expect(conditionSummary({ ...campaign, repeatable: true, countingWindow: 'LAST_N_DAYS', windowDays: 7, eligibleTiers: [] }))
      .toBe('Mỗi 10 đơn hoàn thành trong 7 ngày gần nhất');
  });

  it('chương trình tri ân tháng hiển thị các mốc', () => {
    const monthly = { ...campaign, triggerType: 'MONTHLY_LOYALTY' as const, discountType: 'FIXED' as const, maxDiscountAmount: 50000,
      loyaltyMilestones: [{ orders: 20, rate: 0.2 }, { orders: 50, rate: 0.3 }] };
    expect(conditionSummary(monthly)).toBe('Mốc 20 / 50 đơn giao thành công tháng trước');
    expect(discountSummary(monthly)).toBe('20% / 30% cước trung bình, tối đa 50.000₫');
  });
});

describe('thao tác theo trạng thái', () => {
  it('chương trình tri ân tháng không kết thúc, không xoá được', () => {
    const actions = availableActions({ status: 'ACTIVE', triggerType: 'MONTHLY_LOYALTY', issuedCount: 10 });
    expect(actions).toMatchObject({ pause: true, end: false, remove: false, grant: false });
  });

  it('chỉ nháp chưa phát mới xoá được, chỉ phát hàng loạt đang chạy mới phát ngay', () => {
    expect(availableActions({ status: 'DRAFT', triggerType: 'BULK_GRANT', issuedCount: 0 }).remove).toBe(true);
    expect(availableActions({ status: 'DRAFT', triggerType: 'BULK_GRANT', issuedCount: 0 }).grant).toBe(false);
    expect(availableActions({ status: 'ACTIVE', triggerType: 'BULK_GRANT', issuedCount: 2 }).grant).toBe(true);
    expect(availableActions({ status: 'ENDED', triggerType: 'ORDER_MILESTONE', issuedCount: 2 }).edit).toBe(false);
  });
});

describe('form chương trình', () => {
  it('form mặc định hợp lệ và đổi % sang tỉ lệ khi gửi', () => {
    const form = { ...emptyPromotionForm(new Date(2026, 9, 14, 9, 30)), name: 'Tháng 10', discountType: 'PERCENT' as const,
      discountPercent: '15' };
    expect(validatePromotionForm(form)).toEqual([]);
    const request = promotionRequestFrom(form);
    expect(request.discountValue).toBeCloseTo(0.15);
    expect(request.maxDiscountAmount).toBe(30000);
    expect(request.startsAt).toBe('2026-10-14T09:30');
    expect(request.totalQuota).toBeNull();
  });

  it('báo lỗi các trường sai', () => {
    const form = { ...emptyPromotionForm(), name: ' ', requiredCompletedOrders: '0', discountType: 'PERCENT' as const,
      discountPercent: '150', maxDiscountAmount: '', endsAt: '2000-01-01T00:00', targetEnterpriseIds: 'abc' };
    const errors = validatePromotionForm(form);
    expect(errors).toEqual(expect.arrayContaining([
      'Nhập tên chương trình.',
      'Số đơn hoàn thành cần đạt phải là số nguyên từ 1 trở lên.',
      'Phần trăm giảm phải trong khoảng 0–100.',
      'Giảm theo % cần mức giảm tối đa lớn hơn 0.',
      'Ngày kết thúc phải sau ngày bắt đầu.',
      'Mã doanh nghiệp không hợp lệ: abc',
    ]));
  });

  it('phát hàng loạt không bắt buộc số đơn tối thiểu', () => {
    const form = { ...emptyPromotionForm(), name: 'Tết', triggerType: 'BULK_GRANT' as const, requiredCompletedOrders: '' };
    expect(validatePromotionForm(form)).toEqual([]);
    expect(promotionRequestFrom(form).countingWindow).toBeNull();
  });

  it('dựng lại form từ chương trình đã lưu', () => {
    const form = promotionFormFrom(campaign);
    expect(form.discountPercent).toBe('20');
    expect(form.startsAt).toBe('2026-10-15T08:00');
    expect(promotionRequestFrom(form).discountValue).toBeCloseTo(0.2);
  });

  it('tách danh sách mã doanh nghiệp, bỏ trùng', () => {
    const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
    expect(parseEnterpriseIds(`${id}\n${id.toUpperCase()}, x`)).toEqual({ ids: [id], invalid: ['x'] });
  });
});

describe('form tri ân hằng tháng', () => {
  it('sắp mốc tăng dần và đổi % sang tỉ lệ', () => {
    const form = monthlyFormFrom({ ...campaign, triggerType: 'MONTHLY_LOYALTY', maxDiscountAmount: 50000,
      minRedemptionRatio: 0.8, loyaltyMilestones: [{ orders: 20, rate: 0.2 }] });
    form.milestones.push({ orders: '5', percent: '10' });
    expect(validateMonthlyForm(form)).toEqual([]);
    expect(monthlyRequestFrom(form).loyaltyMilestones).toEqual([{ orders: 5, rate: 0.1 }, { orders: 20, rate: 0.2 }]);
    expect(monthlyRequestFrom(form).minRedemptionRatio).toBeCloseTo(0.8);
  });

  it('không cho mốc trùng', () => {
    const form = monthlyFormFrom({ ...campaign, triggerType: 'MONTHLY_LOYALTY', maxDiscountAmount: 50000,
      minRedemptionRatio: 0.8, loyaltyMilestones: [{ orders: 20, rate: 0.2 }, { orders: 20, rate: 0.3 }] });
    expect(validateMonthlyForm(form)).toContain('Các mốc số đơn không được trùng nhau.');
  });
});

describe('thông báo lỗi', () => {
  it('đổi mã lỗi nghiệp vụ sang câu tiếng Việt', () => {
    expect(promotionErrorMessage(409, { message: 'PROMOTION_ENDED' }, 'x')).toBe('Chương trình đã kết thúc, không sửa được nữa.');
    expect(promotionErrorMessage(400, { message: 'Ngày kết thúc phải sau ngày bắt đầu.' }, 'x'))
      .toBe('Ngày kết thúc phải sau ngày bắt đầu.');
    expect(promotionErrorMessage(403, null, 'x')).toContain('SUPER_ADMIN');
  });
});
