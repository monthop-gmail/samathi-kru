import { TOPIC_BY_CODE, TOPIC_INDEX } from './curriculum';
/**
 * เกณฑ์ของหลักสูตรวิทันตสาสมาธิออนไลน์ ตามประกาศ "ข้อมูล วันที่ 17/12/2564"
 * (โฟลเดอร์ "10. เกณฑ์การคิดคะแนนเรียน" ของแบบฟอร์มหลักสูตรวิทันตสาสมาธิออนไลน์) ยืนยันว่ายังใช้อยู่เมื่อ ธ.ค. 2569
 *
 * ระบบยังไม่คำนวณตามเกณฑ์นี้ เก็บไว้เป็นข้อมูลอ้างอิงสำหรับหน้าวิธีใช้ และเป็นฐานของชุดกติกาออนไลน์ในอนาคต
 */
export const ONLINE_CRITERIA = {
  source: 'ประกาศเกณฑ์การคิดคะแนนเรียนหลักสูตรวิทันตสาสมาธิออนไลน์ (ข้อมูลวันที่ 17/12/2564)',
  terms: 2,
  topicsPerTerm: 48,
  /** คะแนนที่ต้องมีในแต่ละเทอมจึงมีสิทธิสอบของเทอมนั้น */
  examPointsPerTerm: 50,
  /** ช่วงที่ชดเชยด้วยเรียนเสริมหรือการบ้านให้ครบได้ */
  makeupFromPoints: 38,
  activities: [
    { label: 'ปฐมนิเทศ', points: 0.5, term: 1 },
    { label: 'กิจกรรมสัมพันธ์ (เทอมละ 1 ครั้ง)', points: 0.5, term: 'each' },
    { label: 'แสดงความรู้สึก (เทอมละ 1 ครั้ง)', points: 0.5, term: 'each' },
    { label: 'บันทึกบทท้ายเทอม 1', points: 0.5, term: 1 },
    { label: 'บันทึกบทท้ายเทอม 2 / ปัจฉิมนิเทศ', points: 1, term: 2 },
  ],
  extraCapPerTerm: 12,
  extraOfferedPerTerm: 14,
  /** การบ้านกี่ครั้งได้ 1 คะแนน (1 ครั้ง = เดินจงกรม 30 นาที + นั่งสมาธิ 30 นาที) */
  homeworkSessionsPerPoint: 2,
  homeworkPerWeekday: 1,
  homeworkPerHoliday: 2,
  /** สาขาอนุญาตให้เข้าสอบก่อนได้เมื่อมีคะแนนและหัวข้อสะสมไม่น้อยกว่านี้ แล้วทำการบ้านให้ครบภายในกำหนด */
  earlyExam: { minPoints: 45, minTopics: 38, completeWithinDays: 15 },
  /** โอนคะแนนรวม 2 เทอมไปรุ่นถัดไป */
  transfer: { minTotal: 50, maxTotal: 74, carried: 50 },
} as const;

/* ------------------------------------------------------------------ *
 * ไฟล์ "รายงาน กลุ่ม" ของสาขาออนไลน์
 * สาขาสรุปคำตอบ Google Form เป็นตารางรายวัน 2 ชีต (การเรียน/เรียนเสริม และ การบ้าน)
 * ระบบอ่านตารางนั้น แล้วคิดคะแนนรายเทอมตาม ONLINE_CRITERIA
 * ------------------------------------------------------------------ */

export type OnlineDayKind = 'lesson' | 'extra' | 'activity' | 'exam' | 'off';

export interface OnlineDay {
  /** YYYY-MM-DD */
  date: string;
  term: 1 | 2;
  kind: OnlineDayKind;
  label: string;
  /** รหัสหัวข้อของบทเรียนหรือเรียนเสริม */
  code?: string;
  /** คะแนนที่ได้เมื่อเข้าเรียนหรือร่วมกิจกรรมวันนั้น */
  points: number;
  /** วันหยุดตามตารางของสาขา (ทำการบ้านได้ 2 ครั้ง) */
  holiday: boolean;
}

export interface OnlineStudent {
  /** คอลัมน์ "ลำดับ" ในไฟล์ของสาขา ใช้เป็นเลขประจำตัวนักศึกษา */
  seq: string;
  name: string;
  group: string;
  /** ค่าในตารางการเรียน/เรียนเสริม เรียงตาม days */
  learn: number[];
  /** จำนวนครั้งของการบ้านรายวัน เรียงตาม days */
  homework: number[];
  /** ยอดที่ชีตของสาขาคำนวณไว้ ใช้เทียบกับผลของระบบ [เทอม 1, เทอม 2] */
  sheet?: { lessons: [number, number]; extra: [number, number]; homework: [number, number] };
}

/** ไฟล์รายงาน 1 ไฟล์ = 1 กลุ่มของสาขา */
export interface OnlineFile {
  id: string;
  gen: string;
  branchCode: string;
  group: string;
  fileName: string;
  importedAt: string;
  /** ลิงก์ Google Sheets ที่ดึงข้อมูลมา ใช้ซิงก์ข้อมูลล่าสุด */
  sourceUrl?: string;
  /** เวลาที่สาขาดึงข้อมูล (YYYY-MM-DDTHH:mm) */
  asOf: string;
  days: OnlineDay[];
  students: OnlineStudent[];
  notes: string[];
}

export type OnlineStatus = 'eligible' | 'safe' | 'makeup' | 'urgent' | 'risk' | 'notEligible';

export interface OnlineTermResult {
  term: 1 | 2;
  /** คะแนนจากบทเรียนและกิจกรรม */
  lessonPoints: number;
  topicCount: number;
  extraRaw: number;
  extraCounted: number;
  homeworkSessions: number;
  homeworkPoints: number;
  total: number;
  /** บทเรียนและกิจกรรมที่จัดไปแล้วแต่ยังไม่ได้บันทึก */
  missed: OnlineDay[];
  /** คะแนนบทเรียนและกิจกรรมที่ยังไม่ถึงวัน */
  remainingPoints: number;
  /** คะแนนเมื่อเข้าเรียนที่เหลือครบ */
  projected: number;
  /** คะแนนที่ยังต้องชดเชยด้วยการบ้านหรือเรียนเสริม */
  need: number;
  homeworkRoom: number;
  extraRoom: number;
  /** ต้องเริ่มทำการบ้านชดเชยภายในวันนี้จึงจะทัน */
  startBy?: string;
  status: OnlineStatus;
  /** คะแนนบทเรียนมีแนวโน้มต่ำกว่าเกณฑ์ที่พี่เลี้ยงต้องติดตามใกล้ชิด */
  watch: boolean;
  /** เข้าเกณฑ์สอบก่อนได้ แล้วทำให้ครบภายหลัง */
  earlyExam: boolean;
  sheetMismatch: boolean;
}

export interface OnlineTermInfo {
  term: 1 | 2;
  /** คะแนนบทเรียนและกิจกรรมที่จัดไปแล้ว */
  heldPoints: number;
  maxPoints: number;
  /** วันบันทึกบทท้ายของเทอม = วันสุดท้ายที่ชดเชยได้ */
  deadline: string;
  finished: boolean;
}

export interface OnlineRow {
  student: OnlineStudent;
  terms: OnlineTermResult[];
  /** ผลของเทอมปัจจุบัน */
  current: OnlineTermResult;
}

export interface OnlineAnalysis {
  file: OnlineFile;
  today: string;
  currentTerm: 1 | 2;
  terms: OnlineTermInfo[];
  rows: OnlineRow[];
  totals: Record<OnlineStatus, number> & { students: number; watch: number; mismatch: number };
}

export const ONLINE_URGENT_DAYS = 7;
const DAY_MS = 86400000;
const utcDay = (iso: string) => new Date(`${iso}T00:00:00Z`);
export const addDays = (iso: string, n: number) => new Date(utcDay(iso).getTime() + n * DAY_MS).toISOString().slice(0, 10);
const isWeekend = (iso: string) => [0, 6].includes(utcDay(iso).getUTCDay());

/** จำนวนครั้งของการบ้านที่ทำได้ในวันนั้นตามประกาศ */
const homeworkCap = (d: OnlineDay) => (d.holiday || isWeekend(d.date) ? ONLINE_CRITERIA.homeworkPerHoliday : ONLINE_CRITERIA.homeworkPerWeekday);

/**
 * บันทึกผลการเรียนได้ถึง 09:00 ของวันถัดไป วันที่ถือว่าปิดรับแล้วคือวันก่อน "วันล่าสุดที่ปิดรับ"
 * เช่น ดึงข้อมูล 15 ธ.ค. 13:54 → ปิดรับถึงวันที่ 14 ธ.ค.
 */
export function closedThrough(asOf: string): string {
  const [date, time = '23:59'] = asOf.split('T');
  return addDays(date, time < '09:00' ? -2 : -1);
}

export function analyzeOnlineStudent(s: OnlineStudent, file: OnlineFile, infos: OnlineTermInfo[]): OnlineTermResult[] {
  const C = ONLINE_CRITERIA;
  const today = file.asOf.slice(0, 10);
  const closed = closedThrough(file.asOf);
  return infos.map((info) => {
    const idx = file.days.map((d, i) => ({ d, i })).filter((x) => x.d.term === info.term);
    let lessonPoints = 0;
    let topicCount = 0;
    let extraRaw = 0;
    let remainingPoints = 0;
    let extraFuture = 0;
    let homeworkSessions = 0;
    const missed: OnlineDay[] = [];
    for (const { d, i } of idx) {
      const v = s.learn[i] ?? 0;
      homeworkSessions += s.homework[i] ?? 0;
      if (d.kind === 'lesson' || d.kind === 'activity') {
        if (v > 0) {
          lessonPoints += d.points;
          if (d.kind === 'lesson') topicCount++;
        } else if (d.date <= closed) missed.push(d);
        else remainingPoints += d.points;
      } else if (d.kind === 'extra') {
        if (v > 0) extraRaw++;
        else if (d.date > closed) extraFuture++;
      }
    }
    const extraCounted = Math.min(C.extraCapPerTerm, extraRaw);
    const homeworkPoints = homeworkSessions / C.homeworkSessionsPerPoint;
    const total = lessonPoints + extraCounted + homeworkPoints;
    const projected = total + remainingPoints;
    const need = Math.max(0, C.examPointsPerTerm - projected);
    const extraRoom = Math.min(C.extraCapPerTerm - extraCounted, extraFuture);

    // การบ้านที่ยังทำได้ตั้งแต่วันนี้ถึงวันบันทึกบทท้าย
    const hwDays = idx.filter((x) => x.d.date >= today && x.d.date <= info.deadline);
    const capOf = (x: { d: OnlineDay; i: number }) => Math.max(0, homeworkCap(x.d) - (x.d.date === today ? (s.homework[x.i] ?? 0) : 0));
    const homeworkRoom = hwDays.reduce((sum, x) => sum + capOf(x), 0) / C.homeworkSessionsPerPoint;

    let startBy: string | undefined;
    if (need > 0 && hwDays.length) {
      const sessions = Math.min(need, homeworkRoom) * C.homeworkSessionsPerPoint;
      let acc = 0;
      for (let k = hwDays.length - 1; k >= 0; k--) {
        acc += capOf(hwDays[k]);
        startBy = hwDays[k].d.date;
        if (acc >= sessions) break;
      }
    }

    let status: OnlineStatus;
    if (total >= C.examPointsPerTerm) status = 'eligible';
    else if (info.finished) status = 'notEligible';
    else if (need <= 0) status = 'safe';
    else if (need > homeworkRoom + extraRoom) status = 'risk';
    else if (need > homeworkRoom || (startBy !== undefined && startBy <= addDays(today, ONLINE_URGENT_DAYS))) status = 'urgent';
    else status = 'makeup';

    const sheet = s.sheet;
    const t = info.term - 1;
    const sheetMismatch = !!sheet && (Math.abs(sheet.lessons[t] - lessonPoints) > 1e-9 || Math.abs(sheet.extra[t] - extraRaw) > 1e-9 || Math.abs(sheet.homework[t] - homeworkPoints) > 1e-9);

    return {
      term: info.term,
      lessonPoints,
      topicCount,
      extraRaw,
      extraCounted,
      homeworkSessions,
      homeworkPoints,
      total,
      missed,
      remainingPoints,
      projected,
      need,
      homeworkRoom,
      extraRoom,
      startBy,
      status,
      watch: status !== 'eligible' && lessonPoints + remainingPoints < C.makeupFromPoints,
      earlyExam: status !== 'eligible' && total >= C.earlyExam.minPoints && topicCount + extraCounted >= C.earlyExam.minTopics,
      sheetMismatch,
    };
  });
}

export function analyzeOnline(file: OnlineFile): OnlineAnalysis {
  const today = file.asOf.slice(0, 10);
  const closed = closedThrough(file.asOf);
  const terms: OnlineTermInfo[] = ([1, 2] as const)
    .filter((t) => file.days.some((d) => d.term === t && (d.kind === 'lesson' || d.kind === 'activity')))
    .map((term) => {
      const scored = file.days.filter((d) => d.term === term && (d.kind === 'lesson' || d.kind === 'activity'));
      const wrap = scored.find((d) => d.kind === 'activity' && /บทท้าย|ปัจฉิม/.test(d.label));
      const deadline = (wrap ?? scored.at(-1)!).date;
      return {
        term,
        heldPoints: scored.filter((d) => d.date <= closed).reduce((s, d) => s + d.points, 0),
        maxPoints: scored.reduce((s, d) => s + d.points, 0),
        deadline,
        finished: today > deadline,
      };
    });
  if (!terms.length) terms.push({ term: 1, heldPoints: 0, maxPoints: 0, deadline: today, finished: false });
  const started = terms.filter((t) => file.days.some((d) => d.term === t.term && d.kind !== 'off' && d.date <= today));
  const currentTerm = (started.at(-1) ?? terms[0]).term;

  const rows = file.students.map((student) => {
    const res = analyzeOnlineStudent(student, file, terms);
    return { student, terms: res, current: res.find((r) => r.term === currentTerm) ?? res[0] };
  });
  const totals = { students: rows.length, watch: 0, mismatch: 0, eligible: 0, safe: 0, makeup: 0, urgent: 0, risk: 0, notEligible: 0 };
  for (const r of rows) {
    totals[r.current.status]++;
    if (r.current.watch) totals.watch++;
    if (r.terms.some((t) => t.sheetMismatch)) totals.mismatch++;
  }
  return { file, today, currentTerm, terms, rows, totals };
}

export const ONLINE_STATUS_LABEL: Record<OnlineStatus, string> = {
  eligible: 'ครบ 50 แล้ว',
  safe: 'ตามทัน',
  makeup: 'ต้องชดเชย',
  urgent: 'ต้องเริ่มชดเชยด่วน',
  risk: 'เสี่ยงไม่ถึง 50',
  notEligible: 'ไม่ถึง 50',
};
/** เรียงจากคนที่ต้องตามก่อน */
export const ONLINE_STATUS_ORDER: OnlineStatus[] = ['risk', 'urgent', 'notEligible', 'makeup', 'safe', 'eligible'];

const n1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
const dm = (iso: string) => `${Number(iso.slice(8, 10))}/${Number(iso.slice(5, 7))}`;

/** ข้อความสั้น ๆ สำหรับส่งให้นักศึกษา */
export function onlineMessage(row: OnlineRow, info: OnlineTermInfo): string {
  const C = ONLINE_CRITERIA;
  const r = row.current;
  const head = `คุณ${row.student.name} (เลขประจำตัว ${row.student.seq}) เทอม ${r.term}`;
  const now = `ตอนนี้มี ${n1(r.total)} คะแนน (บทเรียน ${n1(r.lessonPoints)} เรียนเสริม ${n1(r.extraCounted)} การบ้าน ${n1(r.homeworkPoints)}) เกณฑ์สิทธิสอบ ${C.examPointsPerTerm} คะแนน`;
  if (r.status === 'eligible') return `${head}\n${now}\nครบเกณฑ์สิทธิสอบของเทอมนี้แล้ว อนุโมทนาครับ/ค่ะ`;
  if (r.status === 'notEligible') return `${head}\n${now}\nเทอมนี้ปิดบันทึกแล้วและคะแนนยังไม่ถึงเกณฑ์ กรุณาติดต่อพี่เลี้ยงกลุ่ม`;
  const lines = [head, now];
  if (r.missed.length) lines.push(`ยังไม่ได้บันทึก ${r.missed.length} ครั้ง: ${r.missed.map((d) => `${dm(d.date)} ${d.code ?? d.label}`).join(', ')}`);
  if (r.status === 'safe') {
    lines.push(`ถ้าเข้าเรียนที่เหลือครบจะได้ ${n1(r.projected)} คะแนน ถึงเกณฑ์ ขอให้เข้าเรียนต่อเนื่อง และทำการบ้านเผื่อไว้`);
    return lines.join('\n');
  }
  lines.push(`ถ้าเข้าเรียนที่เหลือครบจะได้ ${n1(r.projected)} คะแนน ยังขาดอีก ${n1(r.need)} คะแนน`);
  const hw = Math.min(r.need, r.homeworkRoom);
  if (hw > 0) lines.push(`ชดเชยด้วยการบ้าน ${n1(hw * C.homeworkSessionsPerPoint)} ครั้ง (${C.homeworkSessionsPerPoint} ครั้ง = 1 คะแนน)${r.startBy && r.startBy < info.deadline ? ` เริ่มได้ตั้งแต่วันนี้ ช้าสุดต้องเริ่มวันที่ ${dm(r.startBy)}` : ' เริ่มได้ตั้งแต่วันนี้'} และทำให้ครบภายในวันที่ ${dm(info.deadline)}`);
  if (r.need > r.homeworkRoom && r.extraRoom > 0) lines.push(`และเข้าเรียนเสริมวันเสาร์-อาทิตย์อีก ${n1(Math.min(r.need - r.homeworkRoom, r.extraRoom))} ครั้ง`);
  if (r.status === 'risk') lines.push('การบ้านและเรียนเสริมที่เหลือรวมกันยังไม่พอ กรุณาติดต่อพี่เลี้ยงกลุ่มโดยเร็ว');
  return lines.join('\n');
}

export function onlineCsvRows(a: OnlineAnalysis): (string | number)[][] {
  const head = ['เลขประจำตัว', 'ชื่อ สกุล', 'กลุ่ม', 'เทอม', 'บทเรียน', 'เรียนเสริม (นับได้)', 'การบ้าน', 'รวม', 'ถ้าเข้าเรียนครบ', 'ยังขาด', 'เริ่มชดเชยภายใน', 'สถานะ', 'ยังไม่ได้บันทึก'];
  return [
    head,
    ...a.rows.map(({ student: s, current: r }) => [
      s.seq, s.name, s.group, r.term, r.lessonPoints, r.extraCounted, r.homeworkPoints, r.total, r.projected, r.need, r.startBy ?? '', ONLINE_STATUS_LABEL[r.status],
      r.missed.map((d) => `${dm(d.date)} ${d.code ?? d.label}`).join(' | '),
    ]),
  ];
}

/* ---------- ตัวอ่านไฟล์รายงานกลุ่ม ---------- */

interface Sheet { sheet: string; data: unknown[][] }
export class OnlineImportError extends Error {}

const text = (v: unknown) => (v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v)).replace(/\s+/g, ' ').trim();
const numOf = (v: unknown) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const n = Number(text(v).replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const pad = (n: number) => String(n).padStart(2, '0');
const findOnlineSheet = (sheets: Sheet[], ...words: string[]) => sheets.find((s) => words.every((w) => s.sheet.replace(/\s+/g, '').includes(w)));

export const isOnlineReport = (sheets: Sheet[]) =>
  !!findOnlineSheet(sheets, 'การเรียน', 'เรียนเสริม') && !!findOnlineSheet(sheets, 'การบ้าน') && !findOnlineSheet(sheets, 'ข้อมูลนักศึกษา');

/** "12/15/2026 13:54:14" (เดือน/วัน/ปี ตามที่ Google Sheets ส่งออก) หรือค่าวันที่ของ Excel */
function parseAsOf(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return v.toISOString().slice(0, 16);
  const m = text(v).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (!m) return null;
  const [, a, b, y, hh = '23', mm = '59'] = m;
  // เดือนมาก่อน เว้นแต่ค่าแรกเกิน 12
  const [mo, d] = Number(a) > 12 ? [Number(b), Number(a)] : [Number(a), Number(b)];
  return `${y}-${pad(mo)}-${pad(d)}T${pad(Number(hh))}:${mm}`;
}

/** หัวคอลัมน์วันที่ "01/11" (วัน/เดือน) หรือค่าวันที่ของ Excel → [เดือน, วัน] */
function parseDayMonth(v: unknown): [number, number] | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return [v.getUTCMonth() + 1, v.getUTCDate()];
  const m = text(v).match(/^(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?$/);
  if (!m) return null;
  const d = Number(m[1]);
  const mo = Number(m[2]);
  return d >= 1 && d <= 31 && mo >= 1 && mo <= 12 ? [mo, d] : null;
}

interface Grid { flags: unknown[]; labels: unknown[]; dates: unknown[]; rows: unknown[][]; groupCol: number; first: number; asOf: string | null }

function readGrid(sheet: Sheet, name: string): Grid {
  const data = sheet.data;
  const r = data.findIndex((row, i) => i < 15 && text(row?.[0]) === 'ลำดับ');
  if (r < 2) throw new OnlineImportError(`ชีต "${name}" ไม่มีแถวหัวตาราง (ลำดับ / ชื่อ สกุล / กลุ่ม)`);
  const dates = data[r];
  const first = dates.findIndex((v) => parseDayMonth(v) !== null);
  const groupCol = dates.findIndex((v) => text(v) === 'กลุ่ม');
  if (first < 0 || groupCol < 0) throw new OnlineImportError(`ชีต "${name}" ไม่มีคอลัมน์วันที่หรือคอลัมน์กลุ่ม`);
  const labels = data[r - 1] ?? [];
  const asOfCell = labels.findIndex((v) => text(v).startsWith('ข้อมูล ณ'));
  return {
    flags: data[r - 2] ?? [],
    labels,
    dates,
    rows: data.slice(r + 1).filter((row) => row && text(row[0]) !== '' && text(row[1]) !== ''),
    groupCol,
    first,
    asOf: asOfCell >= 0 ? parseAsOf(labels[asOfCell + 1]) : null,
  };
}

const ACTIVITY_POINTS: [RegExp, (term: 1 | 2) => number][] = [
  [/ปฐมนิเทศ/, () => 0.5],
  [/กิจกรรมสัมพันธ์/, () => 0.5],
  [/แสดงความรู้สึก/, () => 0.5],
  [/บทท้าย|ปัจฉิมนิเทศ/, (term) => (term === 1 ? 0.5 : 1)],
];
const FIRST_TERM2_INDEX = ONLINE_CRITERIA.topicsPerTerm;
const codeIn = (label: string) => {
  const m = label.match(/(\d\.\d\.\d\d)/);
  if (m && TOPIC_BY_CODE.has(m[1])) return m[1];
  return /จุดประสงค์ของการทำสมาธิ/.test(label) ? '1.1.00' : undefined;
};

export function parseOnlineReport(sheets: Sheet[], fileName: string, now = new Date()): Omit<OnlineFile, 'id' | 'importedAt'> {
  const learnSheet = findOnlineSheet(sheets, 'การเรียน', 'เรียนเสริม');
  const hwSheet = findOnlineSheet(sheets, 'การบ้าน');
  if (!learnSheet || !hwSheet) throw new OnlineImportError('ไม่พบชีต "การเรียน/เรียนเสริม" และ "การบ้าน"');
  const L = readGrid(learnSheet, 'การเรียน/เรียนเสริม');
  const H = readGrid(hwSheet, 'การบ้าน');
  const notes: string[] = [];

  let asOf = L.asOf ?? H.asOf;
  if (!asOf) {
    asOf = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    notes.push('ไม่พบเวลา "ข้อมูล ณ" ในไฟล์ ใช้เวลาที่นำเข้าแทน');
  }

  // หัวคอลัมน์มีแค่วัน/เดือน: ไล่ปีจากคอลัมน์แรก โดยให้คอลัมน์แรกไม่อยู่หลังวันที่ของข้อมูล
  const cols: { col: number; mo: number; d: number }[] = [];
  for (let c = L.first; c < L.dates.length; c++) {
    const md = parseDayMonth(L.dates[c]);
    if (md) cols.push({ col: c, mo: md[0], d: md[1] });
  }
  const asOfYear = Number(asOf.slice(0, 4));
  let year = `${pad(cols[0].mo)}-${pad(cols[0].d)}` <= asOf.slice(5, 10) ? asOfYear : asOfYear - 1;
  let term: 1 | 2 = 1;
  let prevMo = cols[0].mo;
  const days: OnlineDay[] = [];
  const learnCols: number[] = [];
  for (const c of cols) {
    if (c.mo < prevMo) year++;
    prevMo = c.mo;
    const label = text(L.labels[c.col]);
    const code = codeIn(label);
    const isExtra = /เรียนเสริม/.test(label);
    if (/เทอม\s*2/.test(label) || (code && !isExtra && (TOPIC_INDEX.get(code) ?? 0) >= FIRST_TERM2_INDEX)) term = 2;
    const act = ACTIVITY_POINTS.find(([re]) => re.test(label));
    let kind: OnlineDayKind = 'off';
    let points = 0;
    if (isExtra) [kind, points] = ['extra', 1];
    else if (code) [kind, points] = ['lesson', 1];
    else if (act) [kind, points] = ['activity', act[1](term)];
    else if (/สอบ/.test(label) && !/เตรียมสอบ/.test(label)) kind = 'exam';
    days.push({ date: `${year}-${pad(c.mo)}-${pad(c.d)}`, term, kind, label, ...(code ? { code } : {}), points, holiday: numOf(L.flags[c.col]) === 2 || isExtra });
    learnCols.push(c.col);
  }
  if (!days.some((d) => d.kind === 'lesson')) throw new OnlineImportError('ไม่พบคอลัมน์บทเรียนในชีต "การเรียน/เรียนเสริม"');

  // ตารางการบ้านใช้หัววันที่ชุดเดียวกัน จับคู่ตามลำดับคอลัมน์วันที่
  const hwCols: number[] = [];
  for (let c = H.first; c < H.dates.length; c++) if (parseDayMonth(H.dates[c])) hwCols.push(c);
  if (hwCols.length !== learnCols.length) notes.push(`จำนวนวันในชีตการบ้าน (${hwCols.length}) ไม่เท่ากับชีตการเรียน (${learnCols.length}) จับคู่ตามลำดับวันเท่าที่มี`);
  const hwBySeq = new Map(H.rows.map((r) => [text(r[0]), r]));

  const sumCols = (row: unknown[], from: number, to: number) => {
    const v: number[] = [];
    for (let c = from; c < to; c++) v.push(numOf(row[c]));
    return v;
  };
  const students: OnlineStudent[] = L.rows.map((row) => {
    const seq = text(row[0]);
    const h = hwBySeq.get(seq);
    const ls = sumCols(row, L.groupCol + 1, L.first);
    const hs = h ? sumCols(h, H.groupCol + 1, H.first) : [];
    return {
      seq,
      name: text(row[1]),
      group: text(row[L.groupCol]),
      learn: learnCols.map((c) => numOf(row[c])),
      homework: learnCols.map((_, i) => (h && hwCols[i] !== undefined ? numOf(h[hwCols[i]]) : 0)),
      ...(ls.length >= 4 && hs.length >= 2 ? { sheet: { lessons: [ls[0], ls[2]] as [number, number], extra: [ls[1], ls[3]] as [number, number], homework: [hs[0], hs[1]] as [number, number] } } : {}),
    };
  });
  if (!students.length) throw new OnlineImportError('ไฟล์นี้ยังไม่มีรายชื่อนักศึกษา');
  if (students.some((s) => !hwBySeq.has(s.seq))) notes.push('มีนักศึกษาที่ไม่พบในชีตการบ้าน นับการบ้านเป็น 0');

  const groups = [...new Set(students.map((s) => s.group).filter(Boolean))];
  const branch = fileName.match(/(?:สาขา\s*)?(\d{3})(?!\d)/);
  return { gen: '', branchCode: branch ? branch[1] : '', group: groups.join(', ') || fileName.replace(/\.xlsx$/i, ''), fileName, asOf, days, students, notes };
}
