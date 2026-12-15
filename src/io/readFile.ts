import { ImportError, parseWorkbook, type RawSheet } from '../engine/format';
import { isOnlineReport, OnlineImportError, parseOnlineReport, type OnlineFile } from '../engine/online';
import type { BranchFile } from '../engine/types';

export type ReadResult =
  | { kind: 'onsite'; file: Omit<BranchFile, 'id' | 'importedAt'> }
  | { kind: 'online'; file: Omit<OnlineFile, 'id' | 'importedAt'> };

/** อ่านไฟล์ Excel ของสาขา (แบบฟอร์ม 4.1 หรือรายงานกลุ่มของหลักสูตรออนไลน์) ประมวลผลในเบราว์เซอร์ทั้งหมด ไม่อัปโหลดไปที่ใด */
export async function readBranchFile(file: File): Promise<ReadResult> {
  if (!file.name.toLowerCase().endsWith('.xlsx')) throw new ImportError('รองรับเฉพาะไฟล์ .xlsx (ถ้าเป็น .xls ให้บันทึกเป็น .xlsx ก่อน)');
  // โหลดตัวอ่าน Excel เมื่อใช้จริงเท่านั้น
  const { default: readXlsxFile } = await import('read-excel-file/browser');
  const sheets = (await readXlsxFile(file)) as unknown as RawSheet[];
  if (isOnlineReport(sheets)) {
    try {
      return { kind: 'online', file: parseOnlineReport(sheets, file.name) };
    } catch (e) {
      throw e instanceof OnlineImportError ? new ImportError(e.message) : e;
    }
  }
  return { kind: 'onsite', file: parseWorkbook(sheets, file.name) };
}

/** รหัสไฟล์จากลิงก์ Google Sheets (แบบ .../spreadsheets/d/<รหัส>/...) */
export const sheetIdFromUrl = (url: string) => url.trim().match(/\/spreadsheets\/d\/([\w-]{20,})/)?.[1] ?? null;

/**
 * ดึง Google Sheets เป็นไฟล์ .xlsx จาก Google มาที่เบราว์เซอร์โดยตรง ไม่ผ่านเซิร์ฟเวอร์ของระบบ
 * ใช้ได้เมื่อไฟล์แชร์แบบ "ทุกคนที่มีลิงก์" ดูได้ เพราะเบราว์เซอร์ไม่ส่งการเข้าสู่ระบบ Google ไปด้วย
 */
export async function fetchSheetAsFile(url: string): Promise<File> {
  const id = sheetIdFromUrl(url);
  if (!id) throw new ImportError('ลิงก์นี้ไม่ใช่ลิงก์ Google Sheets (ต้องมี /spreadsheets/d/…)');
  let res: Response;
  try {
    res = await fetch(`https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`, { credentials: 'omit', cache: 'no-store' });
  } catch {
    throw new ImportError('ดึงข้อมูลจากลิงก์ไม่ได้ ตรวจอินเทอร์เน็ต และตรวจว่าไฟล์แชร์แบบ "ทุกคนที่มีลิงก์" ดูได้ ถ้าไม่ได้ให้ดาวน์โหลดเป็น .xlsx แล้วนำเข้าแทน');
  }
  const type = res.headers.get('content-type') ?? '';
  if (!res.ok || !type.includes('spreadsheetml')) {
    throw new ImportError('เปิดไฟล์จากลิงก์ไม่ได้ ไฟล์อาจไม่ได้แชร์แบบ "ทุกคนที่มีลิงก์" ดูได้ ให้ปรับการแชร์ หรือดาวน์โหลดเป็น .xlsx แล้วนำเข้าแทน');
  }
  const cd = res.headers.get('content-disposition') ?? '';
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  let name = 'Google Sheets.xlsx';
  try {
    if (star) name = decodeURIComponent(star);
  } catch {
    // ใช้ชื่อเริ่มต้น
  }
  return new File([await res.blob()], name.toLowerCase().endsWith('.xlsx') ? name : `${name}.xlsx`);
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
