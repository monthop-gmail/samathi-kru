import { type BranchAnalysis, fullNameEN, fullNameTH } from './analyze';
import { getCourse } from './courses';

type Cell = string | number;

/** CSV แบบ UTF-8 มี BOM เปิดใน Excel แล้วภาษาไทยไม่เพี้ยน */
export function toCsv(rows: Cell[][]): string {
  const esc = (c: Cell) => {
    const s = String(c);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return '﻿' + rows.map((r) => r.map(esc).join(',')).join('\r\n') + '\r\n';
}

/**
 * รายชื่อผู้มีสิทธิสอบ เรียงคอลัมน์ตามแบบฟอร์ม "ทะเบียนรายชื่อนักศึกษาและคะแนนสอบ" (คอลัมน์ที่สาขาต้องกรอก)
 * เพื่อคัดลอกไปวางในแบบฟอร์มของมูลนิธิได้ทันที
 */
export function examRegisterRows(a: BranchAnalysis): Cell[][] {
  const head: Cell[] = ['ลำดับที่', 'รหัสนักศึกษา', 'คำนำหน้า ภาษาไทย', 'ชื่อ ภาษาไทย', 'นามสกุล ภาษาไทย', 'คำนำหน้า ภาษาอังกฤษ', 'ชื่อ ภาษาอังกฤษ', 'นามสกุล ภาษาอังกฤษ', 'ใบขยันเรียน'];
  const body = a.rows
    .filter((r) => r.res.examEligible)
    .map((r, i): Cell[] => [
      String(i + 1).padStart(3, '0'),
      r.rec.studentId,
      r.rec.titleTH,
      r.rec.firstTH,
      r.rec.lastTH,
      r.rec.titleEN.toUpperCase(),
      r.rec.firstEN.toUpperCase(),
      r.rec.lastEN.toUpperCase(),
      r.res.honor ? 'ได้' : '',
    ]);
  return [head, ...body];
}

const STATUS_TEXT = { eligible: 'มีสิทธิสอบ', onTrack: 'ตามทัน', makeup: 'ต้องชดเชย', atRisk: 'เสี่ยงไม่ทัน', notEligible: 'ไม่มีสิทธิสอบ', review: 'เรียนทบทวน (ไม่สอบ)' } as const;

export function branchSummaryRows(a: BranchAnalysis): Cell[][] {
  const head: Cell[] = [
    'ที่', 'รหัสนักศึกษา', 'ชื่อ-นามสกุล', 'Name', 'เล่ม 1', 'เล่ม 2', 'เล่ม 3', 'กิจกรรม', 'เรียนต่างสาขา', 'เรียนเสริม', 'โอนหน่วย', 'Hybrid',
    'คะแนนการเรียน', 'ชั่วโมงการเรียน', 'การบ้านที่นับได้', 'ชั่วโมงรวม', 'สิทธิสอบ', 'ใบขยัน', 'เรียนทบทวน', 'สถานะ ณ ตอนนี้', 'ชั่วโมงที่ยังขาด', 'หัวข้อที่ยังไม่ได้เรียน', 'ข้อสังเกต',
  ];
  const body = a.rows.map(({ rec, res, progress, review }): Cell[] => [
    rec.seq, rec.studentId, fullNameTH(rec), fullNameEN(rec), res.books[0], res.books[1], res.books[2], res.activityPoints, res.otherCounted, res.extraCounted,
    res.transfer, Math.max(res.hybridCounted, 0), res.points, res.studyHours, Math.max(res.homeworkCounted, 0), res.totalHours,
    review ? 'ไม่สอบ' : res.examEligible ? 'มีสิทธิ' : 'ไม่มีสิทธิ', res.honor ? 'ได้' : 'ไม่ได้', review ? 'ทบทวน' : '', STATUS_TEXT[progress.status], progress.gapHours, progress.behind.join(' '),
    res.flags.filter((f) => f.level === 'warn').map((f) => f.text).join(' / '),
  ]);
  return [head, ...body];
}

export const exportFileName = (a: BranchAnalysis, kind: string) =>
  `${kind}_รุ่น${a.file.gen || '-'}_${getCourse(a.file.courseId).short}_สาขา${a.file.branchCode || a.file.branchName || '-'}.csv`.replace(/[\\/:*?"<>|\s]+/g, '_');

export { STATUS_TEXT };
