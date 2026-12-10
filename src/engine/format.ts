import { DEFAULT_COURSE, guessCourse, onsiteFallback } from './courses';
import { TOPIC_BY_CODE, TOPICS } from './curriculum';
import { STANDARD_ACTIVITIES } from './rules';
import type { BranchFile, StudentRecord } from './types';

export interface RawSheet {
  sheet: string;
  data: unknown[][];
}

export class ImportError extends Error {}

const str = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim());
const num = (v: unknown) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(str(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
/** แบบฟอร์มนับช่องที่พิมพ์ x (COUNTIF ไม่สนตัวพิมพ์เล็กใหญ่) */
const isMark = (v: unknown) => str(v).toLowerCase() === 'x';
const MONTH = /^(ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.)$/;

const findSheet = (sheets: RawSheet[], ...words: string[]) => sheets.find((s) => words.every((w) => s.sheet.replace(/\s+/g, '').includes(w)));

/** แถวข้อมูลของแต่ละชีตอ้างด้วยเลขลำดับในคอลัมน์ A (1, 2, 3 …) */
function rowsBySeq(data: unknown[][], fromRow: number): Map<number, unknown[]> {
  const map = new Map<number, unknown[]>();
  for (let r = fromRow; r < data.length; r++) {
    const a = data[r]?.[0];
    if (typeof a === 'number' && Number.isInteger(a) && a > 0 && !map.has(a)) map.set(a, data[r]);
  }
  return map;
}

const findRow = (data: unknown[][], test: (row: unknown[]) => boolean, limit = 12) => {
  for (let r = 0; r < Math.min(limit, data.length); r++) if (data[r] && test(data[r])) return r;
  return -1;
};

export interface WorkbookFormat {
  id: string;
  name: string;
  detect: (sheets: RawSheet[]) => boolean;
  parse: (sheets: RawSheet[], fileName: string) => Omit<BranchFile, 'id' | 'importedAt'>;
}

/** แบบฟอร์ม "4.1 WP.ตารางบันทึกเวลาเรียนครูสมาธิ-วิทันตสาสมาธิ" (7 ชีต) */
export const FORMAT_WP41: WorkbookFormat = {
  id: 'wp41',
  name: 'แบบฟอร์ม 4.1 WP.ตารางบันทึกเวลาเรียน',
  detect: (sheets) => !!findSheet(sheets, 'ข้อมูลนักศึกษา') && !!findSheet(sheets, 'หัวข้อที่เรียน'),
  parse(sheets, fileName) {
    const notes: string[] = [];
    const info = findSheet(sheets, 'ข้อมูลนักศึกษา')!.data;
    const topics = findSheet(sheets, 'หัวข้อที่เรียน')!.data;
    const acts = findSheet(sheets, 'กิจกรรม')?.data;
    const cross = findSheet(sheets, 'ต่างสาขา')?.data;
    const homework = findSheet(sheets, 'การบ้าน')?.data;
    const hybrid = sheets.find((s) => /hybrid|ไฮบริด/i.test(s.sheet))?.data;
    const summary = findSheet(sheets, 'สรุป')?.data;
    for (const [name, d] of [['กิจกรรม-โอนหน่วยเรียน', acts], ['เรียนต่างสาขา-เรียนเสริม', cross], ['การบ้าน', homework], ['Hybrid', hybrid]] as const) {
      if (!d) notes.push(`ไม่พบชีต "${name}" ค่าส่วนนี้ถูกนับเป็น 0`);
    }

    // ---- ข้อมูลหัวไฟล์
    const headText = [info[0]?.[0], info[1]?.[0], info[2]?.[0]].map(str);
    const gen = headText.join(' ').match(/รุ่นที่\s*(\d+)/)?.[1] ?? fileName.match(/รุ่น\s*(\d+)/)?.[1] ?? '';
    const branchLine = (info[2] ?? []).map(str).filter(Boolean).join(' ').replace(/^สาขาที่\s*/, '');
    let branchCode = branchLine.match(/\d{1,4}/)?.[0] ?? '';
    let branchName = branchLine.replace(branchCode, '').replace(/^[\s\-:]+/, '').trim();
    if (!branchCode && !branchName) {
      const base = fileName.replace(/\.[^.]+$/, '');
      branchCode = base.match(/สาขา\s*(\d{1,4})/)?.[1] ?? '';
      branchName = branchCode ? '' : base.slice(0, 40);
      notes.push('ในไฟล์ไม่ได้ระบุสาขา กรุณาตรวจและแก้ชื่อสาขาในแท็บ "ข้อมูล"');
    }

    // ---- ชีตหัวข้อที่เรียน: หาคอลัมน์ของแต่ละหัวข้อจากรหัสที่หัวตาราง
    const tHead = findRow(topics, (row) => row.some((c) => /^1\.1\.00/.test(str(c))));
    if (tHead < 0) throw new ImportError('ไม่พบหัวตารางรหัสหัวข้อ (1.1.00 …) ในชีต "หัวข้อที่เรียน"');
    const topicCols: { col: number; code: string }[] = [];
    topics[tHead].forEach((c, col) => {
      const code = str(c).match(/^(\d\.\d\.\d\d)(?!\d)/)?.[1];
      if (code && TOPIC_BY_CODE.has(code) && !topicCols.some((t) => t.code === code)) topicCols.push({ col, code });
    });
    if (topicCols.length !== TOPICS.length) notes.push(`พบคอลัมน์หัวข้อ ${topicCols.length} จาก ${TOPICS.length} หัวข้อ`);
    const topicRows = rowsBySeq(topics, tHead + 1);

    // ---- ชีตกิจกรรม
    const aHead = acts ? findRow(acts, (row) => row.some((c) => str(c).includes('ปฐมนิเทศ'))) : -1;
    const actCols: Record<string, number> = { orientation: 8, rel1: 9, rel2: 10, rel3: 11, feeling: 12, transfer: 13 };
    if (acts && aHead >= 0) {
      acts[aHead].forEach((c, col) => {
        const t = str(c).replace(/\s+/g, '');
        if (t.includes('ปฐมนิเทศ')) actCols.orientation = col;
        else if (t.includes('ครั้งที่1')) actCols.rel1 = col;
        else if (t.includes('ครั้งที่2')) actCols.rel2 = col;
        else if (t.includes('ครั้งที่3')) actCols.rel3 = col;
        else if (t.includes('แสดงความรู้สึก')) actCols.feeling = col;
        else if (t.includes('โอนหน่วย')) actCols.transfer = col;
      });
    }
    const actRows = acts ? rowsBySeq(acts, Math.max(aHead, 0) + 1) : new Map<number, unknown[]>();

    // ---- ชีตรายเดือน
    const monthRowOf = (d?: unknown[][]) => (d ? findRow(d, (row) => MONTH.test(str(row[8])) && MONTH.test(str(row[9]))) : -1);
    const mRow = monthRowOf(homework) >= 0 ? monthRowOf(homework) : monthRowOf(cross);
    const monthSource = monthRowOf(homework) >= 0 ? homework! : cross;
    const months = mRow >= 0 && monthSource ? monthSource[mRow].slice(8, 14).map(str) : ['ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.'];
    const dataFrom = (d?: unknown[][]) => Math.max(monthRowOf(d), 0) + 1;
    const crossRows = cross ? rowsBySeq(cross, dataFrom(cross)) : new Map<number, unknown[]>();
    const hwRows = homework ? rowsBySeq(homework, dataFrom(homework)) : new Map<number, unknown[]>();
    const hyRows = hybrid ? rowsBySeq(hybrid, dataFrom(hybrid)) : new Map<number, unknown[]>();
    const six = (row: unknown[] | undefined, from: number) => Array.from({ length: 6 }, (_, i) => num(row?.[from + i]));

    // ---- หลักสูตร: เดาจากหัวตารางของชีตรายเดือน (ผู้ใช้แก้ได้ภายหลัง)
    const courseText = [cross, homework, hybrid]
      .map((d) => (d ? (d[Math.max(monthRowOf(d) - 1, 0)] ?? []).map(str).join(' ') : ''))
      .join(' | ');
    const named = guessCourse(courseText.split(' | ')[0]) ?? guessCourse(courseText) ?? DEFAULT_COURSE;
    // แบบฟอร์ม Excel นี้ใช้กับระบบห้องเรียน หลักสูตรออนไลน์มีเกณฑ์และวิธีบันทึกของตัวเอง
    const course = onsiteFallback(named);
    if (course !== named) notes.push(`หัวตารางในไฟล์ระบุ "${named.name}" แต่ระบบคำนวณตามเกณฑ์ระบบห้องเรียน จึงตั้งเป็น "${course.name}" ถ้าเป็นหลักสูตรออนไลน์จริง ผลจะไม่ตรงกับเกณฑ์ออนไลน์`);

    // ---- ชีตสรุป: ค่าที่ Excel คำนวณไว้
    const sHead = summary ? findRow(summary, (row) => row.some((c) => str(c) === 'สิทธิสอบ')) : -1;
    const examCol = sHead >= 0 ? summary![sHead].findIndex((c) => str(c) === 'สิทธิสอบ') : -1;
    const honorCol = sHead >= 0 ? summary![sHead].findIndex((c) => str(c) === 'ใบขยัน') : -1;
    const sumRows = summary && sHead >= 0 ? rowsBySeq(summary, sHead + 1) : new Map<number, unknown[]>();

    // ---- รายชื่อนักศึกษา
    const iHead = findRow(info, (row) => str(row[1]).includes('รหัส'));
    if (iHead < 0) throw new ImportError('ไม่พบหัวตาราง "รหัสนักศึกษา" ในชีต "ข้อมูลนักศึกษา"');
    const students: StudentRecord[] = [];
    for (const [seq, row] of rowsBySeq(info, iHead + 1)) {
      const [studentId, titleTH, firstTH, lastTH, titleEN, firstEN, lastEN] = [1, 2, 3, 4, 5, 6, 7].map((c) => str(row[c]));
      if (!studentId && !firstTH && !lastTH) continue;
      const t = topicRows.get(seq);
      const a = actRows.get(seq);
      const s = sumRows.get(seq);
      const sheetStr = (col: number) => (s && col >= 0 && str(s[col]) ? str(s[col]) : null);
      // คอลัมน์ "คะแนนการเรียน" และ "จำนวนชั่วโมงการเรียนทั้งสิ้น" อยู่ก่อนคอลัมน์สิทธิสอบ 4 และ 1 ช่อง
      const sheetNum = (col: number) => (s && typeof s[col] === 'number' ? (s[col] as number) : null);
      students.push({
        seq,
        studentId,
        titleTH,
        firstTH,
        lastTH,
        titleEN,
        firstEN,
        lastEN,
        attended: t ? topicCols.filter((c) => isMark(t[c.col])).map((c) => c.code) : [],
        activities: a ? STANDARD_ACTIVITIES.filter((d) => isMark(a[actCols[d.key]])).map((d) => d.key) : [],
        transferTopics: a ? num(a[actCols.transfer]) : 0,
        otherBranch: six(crossRows.get(seq), 8),
        extra: six(crossRows.get(seq), 14),
        hybrid: six(hyRows.get(seq), 8),
        homework: six(hwRows.get(seq), 8),
        ...(s && examCol >= 4
          ? { sheet: { points: sheetNum(examCol - 4), hours: sheetNum(examCol - 1), exam: sheetStr(examCol), honor: sheetStr(honorCol) } }
          : {}),
      });
    }
    if (!students.length) throw new ImportError('ไฟล์นี้ยังไม่มีรายชื่อนักศึกษา (แบบฟอร์มเปล่า)');
    const ids = students.map((s) => s.studentId).filter(Boolean);
    if (new Set(ids).size !== ids.length) notes.push('มีรหัสนักศึกษาซ้ำกันในไฟล์');

    return { gen, courseId: course.id, formatId: 'wp41', branchCode, branchName, fileName, months, students, notes };
  },
};

export const FORMATS: WorkbookFormat[] = [FORMAT_WP41];

export function parseWorkbook(sheets: RawSheet[], fileName: string): Omit<BranchFile, 'id' | 'importedAt'> {
  const format = FORMATS.find((f) => f.detect(sheets));
  if (!format) throw new ImportError('ไม่ใช่ไฟล์บันทึกเวลาเรียนในรูปแบบที่รู้จัก (ต้องมีชีต "ข้อมูลนักศึกษา" และ "หัวข้อที่เรียน")');
  return format.parse(sheets, fileName);
}
