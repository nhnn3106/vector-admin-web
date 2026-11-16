import { describe, expect, it } from 'vitest';
import { IntlMessageFormat } from 'intl-messageformat';
import vi from '../../messages/vi.json';
import en from '../../messages/en.json';

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>((acc, [key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') acc[path] = value;
    else Object.assign(acc, flatten(value, path));
    return acc;
  }, {});
}

// Tên biến {x}, {x, plural, ...} và thẻ <x> mà một câu dùng; hai ngôn ngữ phải dùng như nhau.
function placeholders(message: string) {
  const names = new Set<string>();
  // {x} lẫn {x, plural, ...}: lấy tên đứng ngay sau dấu mở ngoặc.
  for (const match of message.matchAll(/\{(\w+)\s*[},]|<(\w+)>/g)) names.add(match[1] ?? `<${match[2]}>`);
  return [...names].sort();
}

const flatVi = flatten(vi as Tree);
const flatEn = flatten(en as Tree);

describe('messages', () => {
  it('vi và en có đúng cùng bộ khoá', () => {
    expect(Object.keys(flatEn).sort()).toEqual(Object.keys(flatVi).sort());
  });

  it('mỗi câu dùng cùng biến và thẻ ở cả hai ngôn ngữ', () => {
    for (const key of Object.keys(flatVi)) {
      expect(placeholders(flatEn[key] ?? ''), key).toEqual(placeholders(flatVi[key]));
    }
  });

  it('mọi câu là cú pháp ICU hợp lệ', () => {
    for (const [locale, flat] of [['vi', flatVi], ['en', flatEn]] as const) {
      for (const [key, message] of Object.entries(flat)) {
        expect(() => new IntlMessageFormat(message, locale), `${locale}:${key}`).not.toThrow();
      }
    }
  });
});
