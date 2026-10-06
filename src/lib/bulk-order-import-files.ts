/**
 * Đọc/ghi file cho tạo đơn hàng loạt: .xlsx (read-excel-file / write-excel-file,
 * bản "universal" — chạy được cả trình duyệt lẫn Node để test) và CSV (tự
 * đọc/ghi, có BOM để Excel hiển thị đúng tiếng Việt).
 */

import {
  GUIDE_SHEET_NAME,
  IMPORT_COLUMNS,
  IMPORT_SHEET_NAME,
  MAX_IMPORT_FILE_BYTES,
  RESULT_COLUMNS,
  foldVietnamese,
  templateExampleRow,
  templateGuideRows,
  templateHeaderRow,
  type CellValue,
} from './bulk-order-import';

const BOM = '﻿';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/**
 * Giải mã file CSV. Ưu tiên UTF-8 (có/không BOM); nếu không phải UTF-8 hợp lệ
 * thì đọc theo windows-1258 — bảng mã mặc định khi Excel tiếng Việt lưu
 * "CSV (Comma delimited)" — và báo để doanh nghiệp kiểm tra dấu.
 */
export function decodeCsvBytes(bytes: Uint8Array): { text: string; encoding: 'utf-8' | 'windows-1258' } {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: text.replace(/^﻿/, '').normalize('NFC'), encoding: 'utf-8' };
  } catch {
    const text = new TextDecoder('windows-1258').decode(bytes);
    return { text: text.normalize('NFC'), encoding: 'windows-1258' };
  }
}

/** Đoán dấu phân cách từ dòng tiêu đề (Excel một số vùng xuất CSV bằng dấu chấm phẩy). */
function detectDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const counts = [',', ';', '\t'].map((delimiter) => ({
    delimiter,
    count: firstLine.split(delimiter).length - 1,
  }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count > 0 ? counts[0].delimiter : ',';
}

/** CSV theo RFC 4180: ô trong ngoặc kép, "" là một dấu ngoặc kép, xuống dòng trong ô. */
export function parseCsv(input: string, delimiter = detectDelimiter(input)): string[][] {
  const text = input.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"' && cell === '') {
      quoted = true;
    } else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  // Chặn CSV injection: ô bắt đầu bằng = @ (hoặc + - không phải số) bị Excel hiểu là công thức.
  // Số như "+84912345678" để nguyên — tiền tố ' sẽ làm hỏng SĐT khi tải file lên lại.
  const formulaLike = /^[=@\t\r]/.test(text) || (/^[+-]/.test(text) && !/^[+-]?\d+([.,]\d+)?$/.test(text));
  const safe = formulaLike ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV UTF-8 có BOM (Excel đọc đúng tiếng Việt), xuống dòng CRLF. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return BOM + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// Đọc file tải lên
// ---------------------------------------------------------------------------

export class ImportFileError extends Error {}

function extensionOf(fileName: string): string {
  const match = /\.([a-z0-9]+)$/i.exec(fileName.trim());
  return match ? match[1].toLowerCase() : '';
}

function pickDataSheet(sheets: { sheet: string; data: CellValue[][] }[]): CellValue[][] {
  const wanted = foldVietnamese(IMPORT_SHEET_NAME);
  const byName = sheets.find((sheet) => foldVietnamese(sheet.sheet) === wanted);
  const guide = foldVietnamese(GUIDE_SHEET_NAME);
  const firstNonGuide = sheets.find((sheet) => foldVietnamese(sheet.sheet) !== guide);
  return (byName ?? firstNonGuide ?? sheets[0])?.data ?? [];
}

export async function readImportFile(
  file: Blob,
  fileName: string,
): Promise<{ rows: CellValue[][]; notices: string[]; bytes: ArrayBuffer }> {
  if (file.size === 0) throw new ImportFileError('File rỗng.');
  if (file.size > MAX_IMPORT_FILE_BYTES) {
    throw new ImportFileError(`File nặng ${(file.size / 1024 / 1024).toFixed(1)} MB, vượt giới hạn ${MAX_IMPORT_FILE_BYTES / 1024 / 1024} MB.`);
  }
  const extension = extensionOf(fileName);
  const bytes = await file.arrayBuffer();

  if (extension === 'xls') {
    throw new ImportFileError('File .xls (Excel 97–2003) chưa được hỗ trợ — mở file và lưu lại dưới dạng .xlsx hoặc CSV UTF-8.');
  }
  if (extension === 'xlsx') {
    const { default: readXlsxFile } = await import('read-excel-file/universal');
    try {
      // Đọc số dưới dạng chuỗi gốc: giữ nguyên chữ số (SĐT, tiền) và tránh sai số dấu phẩy động.
      const sheets = await readXlsxFile<string>(bytes, { parseNumber: (value: string) => value });
      return { rows: pickDataSheet(sheets as { sheet: string; data: CellValue[][] }[]), notices: [], bytes };
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'XLS_FILE_NOT_SUPPORTED') {
        throw new ImportFileError('Đây là file Excel 97–2003 (.xls) đổi đuôi — hãy lưu lại dưới dạng .xlsx.');
      }
      throw new ImportFileError('Không đọc được file Excel. Kiểm tra file không bị hỏng hoặc đặt mật khẩu, rồi lưu lại dưới dạng .xlsx.');
    }
  }
  if (extension === 'csv' || extension === 'txt') {
    const { text, encoding } = decodeCsvBytes(new Uint8Array(bytes));
    const notices = encoding === 'windows-1258'
      ? ['File CSV không ở dạng UTF-8 nên đã đọc theo bảng mã Windows tiếng Việt — kiểm tra lại dấu tiếng Việt; lần sau hãy lưu bằng "CSV UTF-8".']
      : [];
    return { rows: parseCsv(text), notices, bytes };
  }
  throw new ImportFileError('Chỉ nhận file .xlsx hoặc .csv.');
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// Ghi file mẫu / file kết quả
// ---------------------------------------------------------------------------

const HEADER_STYLE = { fontWeight: 'bold' as const, backgroundColor: '#E2E8F0', wrap: true };
const TEMPLATE_BLANK_ROWS = 200;

type XlsxCell = { value?: string | number | null; type?: StringConstructor | NumberConstructor; format?: string } & Record<string, unknown>;

/** Ô trống định dạng Text ("@") để Excel không bỏ số 0 đầu SĐT khi người dùng gõ vào. */
function textCell(value: string | number | null | undefined): XlsxCell {
  return { type: String, value: value === null || value === undefined ? '' : String(value), format: '@' };
}

export async function buildTemplateXlsx(): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/universal');
  const header = templateHeaderRow().map((title) => ({ value: title, ...HEADER_STYLE }));
  const example = IMPORT_COLUMNS.map((column) =>
    column.text ? textCell(column.example) : { value: column.example === '' ? null : column.example, textColor: '#64748B' },
  );
  const blanks = Array.from({ length: TEMPLATE_BLANK_ROWS }, () =>
    IMPORT_COLUMNS.map((column) => (column.text ? textCell('') : null)),
  );
  const guide = templateGuideRows().map((row, index) =>
    row.map((value) => (index === 0 ? { value, ...HEADER_STYLE } : { value, wrap: true })),
  );
  return (writeXlsxFile as any)([
    {
      sheet: IMPORT_SHEET_NAME,
      data: [header, example, ...blanks],
      columns: IMPORT_COLUMNS.map((column) => ({ width: column.width ?? 14 })),
      stickyRowsCount: 1,
    },
    {
      sheet: GUIDE_SHEET_NAME,
      data: guide,
      columns: [{ width: 32 }, { width: 110 }],
    },
  ]).toBlob();
}

export function buildTemplateCsv(): string {
  return toCsv([templateHeaderRow(), templateExampleRow()]);
}

export async function buildResultXlsx(table: (string | number)[][]): Promise<Blob> {
  const { default: writeXlsxFile } = await import('write-excel-file/universal');
  const textFields = new Set(IMPORT_COLUMNS.map((column, index) => (column.text ? index : -1)));
  const [header, ...rows] = table;
  const data = [
    header.map((title) => ({ value: String(title), ...HEADER_STYLE })),
    ...rows.map((row) =>
      row.map((value, index) => (textFields.has(index) ? textCell(value) : { value: value === '' ? null : value })),
    ),
  ];
  const columns = [...IMPORT_COLUMNS, ...RESULT_COLUMNS].map((column) => ({ width: column.width ?? 14 }));
  return (writeXlsxFile as any)(data, { sheet: IMPORT_SHEET_NAME, columns, stickyRowsCount: 1 }).toBlob();
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Trình duyệt cần URL còn sống tới khi bắt đầu tải.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
