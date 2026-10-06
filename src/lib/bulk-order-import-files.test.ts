import { describe, expect, it } from 'vitest';
import { buildResultTable, parseImportRows, templateHeaderRow } from './bulk-order-import';
import {
  ImportFileError,
  buildResultXlsx,
  buildTemplateCsv,
  buildTemplateXlsx,
  decodeCsvBytes,
  parseCsv,
  readImportFile,
  toCsv,
} from './bulk-order-import-files';

describe('CSV', () => {
  it('đọc ô có ngoặc kép, dấu phẩy, xuống dòng và BOM', () => {
    const text = '﻿Tên,Địa chỉ\r\n"Nguyễn ""Út"" An","12, Lê Lợi\nQ1"\r\nB,x';
    expect(parseCsv(text)).toEqual([
      ['Tên', 'Địa chỉ'],
      ['Nguyễn "Út" An', '12, Lê Lợi\nQ1'],
      ['B', 'x'],
    ]);
  });

  it('tự nhận dấu chấm phẩy làm phân cách', () => {
    expect(parseCsv('a;b;c\n1;2,5;3')).toEqual([['a', 'b', 'c'], ['1', '2,5', '3']]);
  });

  it('ghi CSV có BOM, chặn công thức nhưng giữ SĐT +84', () => {
    const csv = toCsv([['=SUM(A1)', '+84912345678', 'a,b', '-x']]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain(',+84912345678,');
    expect(csv).toContain('"a,b"');
    expect(csv).toContain("'-x");
  });

  it('đọc UTF-8 và lùi về windows-1258 khi không phải UTF-8', () => {
    const utf8 = new TextEncoder().encode('Tên người nhận');
    expect(decodeCsvBytes(utf8)).toEqual({ text: 'Tên người nhận', encoding: 'utf-8' });
    // "Hà" trong windows-1258: H=0x48, à=0xE0 (byte đơn không hợp lệ trong UTF-8).
    const legacy = decodeCsvBytes(new Uint8Array([0x48, 0xe0]));
    expect(legacy).toEqual({ text: 'Hà', encoding: 'windows-1258' });
  });
});

describe('readImportFile', () => {
  it('file mẫu .xlsx đọc lại được: đúng tiêu đề, dòng ví dụ bị bỏ qua', async () => {
    const blob = await buildTemplateXlsx();
    const { rows } = await readImportFile(blob, 'mau.xlsx');
    expect(rows[0]).toEqual(templateHeaderRow());
    const parsed = parseImportRows(rows);
    expect(parsed.fileErrors).toEqual(['File không có dòng dữ liệu nào.']);
    expect(parsed.notices[0]).toContain('dòng ví dụ');
  });

  it('file mẫu .csv đọc lại được', async () => {
    const blob = new Blob([buildTemplateCsv()], { type: 'text/csv' });
    const { rows, notices } = await readImportFile(blob, 'mau.csv');
    expect(notices).toEqual([]);
    expect(rows[0]).toEqual(templateHeaderRow());
  });

  it('file kết quả .xlsx giữ SĐT dạng chữ và tải lên lại bỏ qua đơn đã tạo', async () => {
    const header = templateHeaderRow();
    const source = [
      header,
      header.map((title) => ({
        'Tên người nhận *': 'An', 'SĐT người nhận *': '0912345678', 'Địa chỉ giao hàng *': '1 Lê Lợi', 'Tên hàng *': 'Áo',
        'Số kiện *': '1', 'Cân nặng mỗi kiện (kg) *': '1', 'Dài (cm) *': '10', 'Rộng (cm) *': '10', 'Cao (cm) *': '10',
        'Thanh toán phí ship (COD/VÍ) *': 'COD',
      } as Record<string, string>)[title] ?? ''),
    ];
    const { orders } = parseImportRows(source);
    const table = buildResultTable(orders, () => ({ status: 'Đã tạo', orderCode: 'ORD-9-ZZZZ', fee: 25000, detail: '' }));
    const blob = await buildResultXlsx(table);
    const { rows } = await readImportFile(blob, 'ket-qua.xlsx');
    expect(rows[1][header.indexOf('SĐT người nhận *')]).toBe('0912345678');
    const reimport = parseImportRows(rows);
    expect(reimport.fileErrors).toEqual(['File không có dòng dữ liệu nào.']);
    expect(reimport.notices.join(' ')).toContain('ORD-9-ZZZZ');
  });

  it('từ chối .xls, đuôi lạ và file quá lớn', async () => {
    await expect(readImportFile(new Blob(['x']), 'cu.xls')).rejects.toBeInstanceOf(ImportFileError);
    await expect(readImportFile(new Blob(['x']), 'anh.png')).rejects.toThrow('Chỉ nhận file .xlsx hoặc .csv.');
    await expect(readImportFile(new Blob([new Uint8Array(3 * 1024 * 1024)]), 'to.csv')).rejects.toThrow('vượt giới hạn');
    await expect(readImportFile(new Blob(['khong phai zip']), 'hong.xlsx')).rejects.toThrow('Không đọc được file Excel');
  });
});
