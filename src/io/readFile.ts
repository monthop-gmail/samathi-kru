import { ImportError, parseWorkbook, type RawSheet } from '../engine/format';
import type { BranchFile } from '../engine/types';

/** อ่านไฟล์ Excel ของสาขา ประมวลผลในเบราว์เซอร์ทั้งหมด ไม่อัปโหลดไปที่ใด */
export async function readBranchFile(file: File): Promise<Omit<BranchFile, 'id' | 'importedAt'>> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new ImportError('รองรับเฉพาะไฟล์ .xlsx (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
  // โหลดตัวอ่าน Excel เมื่อใช้จริงเท่านั้น
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const sheets = (await readXlsxFile(file)) as unknown as RawSheet[];
  return parseWorkbook(sheets, file.name);
}

export function downloadText(filename: string, text: string, type = 'text/plain') {
  const blob = new Blob([text], { type: `${type};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
