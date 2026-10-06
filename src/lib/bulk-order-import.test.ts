import { describe, expect, it } from 'vitest';
import {
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  buildImportCreatePayload,
  buildImportQuotePayload,
  buildResultTable,
  normalizeHeader,
  normalizeVietnamesePhone,
  parseDecimal,
  parseImportRows,
  parseMoney,
  parsePaymentMethod,
  parseServiceType,
  templateExampleRow,
  templateHeaderRow,
  type CellValue,
  type ImportField,
  type SavedAddressLike,
} from './bulk-order-import';

const HEADERS = templateHeaderRow();

/** Dựng một dòng theo thứ tự cột của file mẫu. */
function row(values: Partial<Record<ImportField, CellValue>>): CellValue[] {
  return IMPORT_COLUMNS.map((column) => values[column.field] ?? '');
}

const VALID: Partial<Record<ImportField, CellValue>> = {
  receiverName: 'Nguyễn Văn An',
  receiverPhone: '0912345678',
  receiverAddress: '45 Lê Lợi, Bến Nghé, Quận 1, TP.HCM',
  itemName: 'Thùng nước',
  quantity: '2',
  weight: '12,5',
  length: '40',
  width: '30',
  height: '30',
  declaredValue: '150.000',
  paymentMethod: 'COD',
};

describe('chuẩn hoá giá trị ô', () => {
  it('chuẩn hoá SĐT Việt Nam, kể cả khi Excel làm mất số 0 đầu', () => {
    expect(normalizeVietnamesePhone('0912 345 678')).toBe('0912345678');
    expect(normalizeVietnamesePhone('912345678')).toBe('0912345678');
    expect(normalizeVietnamesePhone('+84 912.345.678')).toBe('0912345678');
    expect(normalizeVietnamesePhone('84912345678')).toBe('0912345678');
    expect(normalizeVietnamesePhone("'0387654321")).toBe('0387654321');
    expect(normalizeVietnamesePhone('028 3822 1234')).toBe('02838221234');
    expect(normalizeVietnamesePhone('0123456789')).toBeNull();
    expect(normalizeVietnamesePhone('09123')).toBeNull();
    expect(normalizeVietnamesePhone('09abc45678')).toBeNull();
  });

  it('đọc số thập phân dấu phẩy và số tiền có phân cách hàng nghìn', () => {
    expect(parseDecimal('12,5')).toEqual({ ok: true, value: 12.5 });
    expect(parseDecimal('')).toEqual({ ok: true, value: null });
    expect(parseDecimal('1.2.3').ok).toBe(false);
    expect(parseMoney('150.000 đ')).toEqual({ ok: true, value: 150000 });
    expect(parseMoney('1,500,000')).toEqual({ ok: true, value: 1500000 });
    expect(parseMoney('200000.0')).toEqual({ ok: true, value: 200000 });
    expect(parseMoney('12.5').ok).toBe(false);
  });

  it('nhận thanh toán/dịch vụ có dấu, không dấu, tiếng Anh', () => {
    expect(parsePaymentMethod('Ví')).toBe('PREPAID');
    expect(parsePaymentMethod('trả trước')).toBe('PREPAID');
    expect(parsePaymentMethod('cod')).toBe('COD');
    expect(parsePaymentMethod('Người nhận trả')).toBe('COD');
    expect(parsePaymentMethod('chuyển khoản')).toBeNull();
    expect(parseServiceType('')).toBe('STANDARD');
    expect(parseServiceType('Hoả tốc')).toBe('EXPRESS');
    expect(parseServiceType('Hỏa tốc')).toBe('EXPRESS');
    expect(parseServiceType('siêu tốc')).toBeNull();
  });

  it('khớp tên cột bỏ qua dấu, dấu * và phần trong ngoặc', () => {
    expect(normalizeHeader('Cân nặng mỗi kiện (kg) *')).toBe('can nang moi kien');
    expect(normalizeHeader('SĐT người nhận *')).toBe('sdt nguoi nhan');
  });
});

describe('parseImportRows', () => {
  it('đọc một dòng hợp lệ thành một đơn một loại hàng', () => {
    const result = parseImportRows([HEADERS, row(VALID)]);
    expect(result.fileErrors).toEqual([]);
    expect(result.orders).toHaveLength(1);
    const [order] = result.orders;
    expect(order.errors).toEqual([]);
    expect(order.lines).toEqual([2]);
    expect(order.paymentMethod).toBe('COD');
    expect(order.serviceType).toBe('STANDARD');
    expect(order.location).toBeNull(); // cần tìm theo địa chỉ
    expect(order.items).toEqual([
      { line: 2, itemName: 'Thùng nước', quantity: 2, weight: 12.5, length: 40, width: 30, height: 30, declaredValue: 150000, isFragile: false },
    ]);
  });

  it('bỏ qua dòng ví dụ, dòng trống và báo cột lạ', () => {
    const result = parseImportRows([
      [...HEADERS, 'Cột tự thêm'],
      [...templateExampleRow(), 'x'],
      [],
      row(VALID),
    ]);
    expect(result.orders).toHaveLength(1);
    expect(result.orders[0].lines).toEqual([4]);
    expect(result.notices.join(' ')).toContain('dòng ví dụ');
    expect(result.notices.join(' ')).toContain('Cột tự thêm');
  });

  it('nhận cột theo tên không dấu và thứ tự khác file mẫu', () => {
    const result = parseImportRows([
      ['so dien thoai', 'ten nguoi nhan', 'dia chi', 'ten hang', 'so luong', 'can nang', 'dai', 'rong', 'cao', 'thanh toan'],
      ['912345678', 'Lê Thị B', '1 Nguyễn Huệ, Q1', 'Áo', '1', '0.5', '20', '15', '5', 'vi'],
    ]);
    expect(result.fileErrors).toEqual([]);
    expect(result.orders[0].errors).toEqual([]);
    expect(result.orders[0].receiverPhone).toBe('0912345678');
    expect(result.orders[0].paymentMethod).toBe('PREPAID');
  });

  it('báo thiếu cột bắt buộc ở cấp file', () => {
    const result = parseImportRows([
      ['Tên người nhận', 'SĐT người nhận', 'Địa chỉ giao hàng', 'Tên hàng'],
      ['A', '0912345678', 'x', 'y'],
    ]);
    expect(result.orders).toEqual([]);
    expect(result.fileErrors[0]).toContain('thiếu cột bắt buộc');
    expect(result.fileErrors[0]).toContain('Số kiện');
  });

  it(`chặn file quá ${MAX_IMPORT_ROWS} dòng`, () => {
    const rows = [HEADERS, ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, () => row(VALID))];
    const result = parseImportRows(rows);
    expect(result.orders).toEqual([]);
    expect(result.fileErrors[0]).toContain(`vượt giới hạn ${MAX_IMPORT_ROWS}`);
  });

  it('gom các dòng cùng mã tham chiếu thành một đơn nhiều loại hàng', () => {
    const result = parseImportRows([
      HEADERS,
      row({ ...VALID, reference: 'DH01' }),
      row({ reference: 'dh01', itemName: 'Thùng mì', quantity: '1', weight: '3', length: '20', width: '20', height: '20' }),
      row({ ...VALID, reference: 'DH02' }),
    ]);
    expect(result.orders).toHaveLength(2);
    const [first, second] = result.orders;
    expect(first.lines).toEqual([2, 3]);
    expect(first.items.map((item) => item.itemName)).toEqual(['Thùng nước', 'Thùng mì']);
    expect(first.errors).toEqual([]);
    expect(second.lines).toEqual([4]);
    // Đơn thứ hai giống hệt người nhận/địa chỉ nhưng khác hàng → không cảnh báo trùng.
    expect(second.warnings).toEqual([]);
  });

  it('báo lỗi khi dòng cùng mã ghi người nhận khác dòng đầu', () => {
    const result = parseImportRows([
      HEADERS,
      row({ ...VALID, reference: 'DH01' }),
      row({ ...VALID, reference: 'DH01', receiverName: 'Người khác' }),
    ]);
    expect(result.orders[0].errors.join(' ')).toContain('Dòng 3: Tên người nhận khác dòng 2');
  });

  it('báo lỗi tiếng Việt theo từng trường', () => {
    const result = parseImportRows([
      HEADERS,
      row({ ...VALID, receiverPhone: '12345', quantity: '1,5', weight: '0', length: 'abc', paymentMethod: 'tiền mặt', serviceType: 'nhanh lắm', fragile: 'có lẽ' }),
    ]);
    const errors = result.orders[0].errors.join('\n');
    expect(errors).toContain('SĐT người nhận "12345" không hợp lệ');
    expect(errors).toContain('Số kiện phải là số nguyên');
    expect(errors).toContain('Cân nặng mỗi kiện tối thiểu 0,1 kg');
    expect(errors).toContain('Chiều dài phải là số nguyên');
    expect(errors).toContain('chỉ nhận COD hoặc VÍ');
    expect(errors).toContain('chỉ nhận Tiêu chuẩn hoặc Hỏa tốc');
    expect(errors).toContain('ghi Có hoặc Không');
  });

  it('dùng toạ độ trong file và bắt toạ độ bị đảo cột', () => {
    const ok = parseImportRows([HEADERS, row({ ...VALID, latitude: '10,7741', longitude: '106.7009' })]);
    expect(ok.orders[0].location).toEqual({ status: 'OK', source: 'FILE', lat: 10.7741, lng: 106.7009 });

    const swapped = parseImportRows([HEADERS, row({ ...VALID, latitude: '106.7', longitude: '10.77' })]);
    expect(swapped.orders[0].errors.join(' ')).toContain('bị đảo cột');

    const half = parseImportRows([HEADERS, row({ ...VALID, latitude: '10.77' })]);
    expect(half.orders[0].errors.join(' ')).toContain('phải điền cùng nhau');
  });

  it('lấy vị trí và người nhận từ sổ địa chỉ theo tên gợi nhớ', () => {
    const book: SavedAddressLike[] = [
      { label: 'Kho Bạn hàng ABC', recipientName: 'Chị Hoa', recipientPhone: '0901234567', address: '12 Pasteur, Q1', latitude: 10.78, longitude: 106.7 },
    ];
    const result = parseImportRows(
      [HEADERS, row({ ...VALID, receiverName: '', receiverPhone: '', receiverAddress: '', savedAddressLabel: 'kho ban hang abc' })],
      { savedAddresses: book },
    );
    const [order] = result.orders;
    expect(order.errors).toEqual([]);
    expect(order.receiverName).toBe('Chị Hoa');
    expect(order.receiverPhone).toBe('0901234567');
    expect(order.receiverAddress).toBe('12 Pasteur, Q1');
    expect(order.receiverLabel).toBe('Kho Bạn hàng ABC');
    expect(order.location).toMatchObject({ status: 'OK', source: 'SAVED_ADDRESS', lat: 10.78, lng: 106.7 });

    const missing = parseImportRows([HEADERS, row({ ...VALID, savedAddressLabel: 'Không có' })], { savedAddresses: book });
    expect(missing.orders[0].errors.join(' ')).toContain('Không tìm thấy "Không có" trong sổ địa chỉ');
  });

  it('bỏ qua dòng đã có mã đơn khi tải lại file kết quả', () => {
    const table = buildResultTable(
      parseImportRows([HEADERS, row(VALID), row({ ...VALID, receiverName: 'Trần C' })]).orders,
      (id) => (id === 'L2'
        ? { status: 'Đã tạo', orderCode: 'ORD-1-AAAA', fee: 30000, detail: '' }
        : { status: 'Lỗi', orderCode: '', fee: null, detail: 'Ví không đủ' }),
    );
    const reimport = parseImportRows(table);
    expect(reimport.orders).toHaveLength(1);
    expect(reimport.orders[0].receiverName).toBe('Trần C');
    expect(reimport.notices.join(' ')).toContain('ORD-1-AAAA');
  });

  it('cảnh báo hai đơn giống hệt nhau', () => {
    const result = parseImportRows([HEADERS, row(VALID), row(VALID)]);
    expect(result.orders[1].warnings[0]).toContain('Giống hệt đơn ở dòng 2');
  });
});

describe('payload báo giá / tạo đơn', () => {
  const [order] = parseImportRows([HEADERS, row({ ...VALID, paymentMethod: 'VÍ', serviceType: 'Hỏa tốc', note: 'Gọi trước' })]).orders;
  const location = { status: 'OK' as const, source: 'GEOCODE' as const, lat: 10.77, lng: 106.7 };
  const pickup = { lat: 10.8, lng: 106.65, address: 'Kho Tân Bình', label: 'Kho chính' };

  it('báo giá theo đúng hình dạng của luồng đơn lẻ', () => {
    expect(buildImportQuotePayload(order, location, pickup, 'ent-1')).toEqual({
      pickup: { latitude: 10.8, longitude: 106.65 },
      dropoff: { latitude: 10.77, longitude: 106.7 },
      serviceType: 'EXPRESS',
      packages: [{ weight: 12.5, length: 40, width: 30, height: 30, quantity: 2 }],
      enterpriseId: 'ent-1',
    });
  });

  it('tạo đơn kèm quoteId, không gửi shippingFee/voucher, alias chỉ nằm ở nhãn liên hệ', () => {
    const payload = buildImportCreatePayload({
      order,
      location,
      pickup,
      sender: { name: 'Công ty A', phone: '0281234567' },
      customerId: 'user-1',
      enterpriseId: 'ent-1',
      quoteId: 'quote-1',
    }) as Record<string, any>;
    expect(payload).toMatchObject({
      customerId: 'user-1',
      enterpriseId: 'ent-1',
      paymentMethod: 'PREPAID',
      serviceType: 'EXPRESS',
      priorityType: 'NORMAL',
      notes: 'Gọi trước',
      quoteId: 'quote-1',
    });
    expect(payload).not.toHaveProperty('shippingFee');
    expect(payload).not.toHaveProperty('loyaltyVoucherId');
    expect(payload.items).toEqual([
      { itemName: 'Thùng nước', quantity: 2, weight: 12.5, length: 40, width: 30, height: 30, isFragile: false, declaredValue: 150000 },
    ]);
    expect(payload.contact).toMatchObject({
      senderLabel: 'Kho chính',
      senderName: 'Công ty A',
      senderLat: 10.8,
      senderLng: 106.65,
      receiverName: 'Nguyễn Văn An',
      receiverPhone: '0912345678',
      receiverAddress: '45 Lê Lợi, Bến Nghé, Quận 1, TP.HCM',
      receiverLat: 10.77,
      receiverLng: 106.7,
    });
    expect(payload.contact.receiverLabel).toBeUndefined();
  });
});
