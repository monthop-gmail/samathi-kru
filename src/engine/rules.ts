import { BOOK_SIZES, TOPICS, TOPIC_BY_CODE } from './curriculum';
import type { ActivityDef, Flag, StudentRecord, StudentResult } from './types';

/**
 * ชุดกติกานับเวลาเรียน 1 ชุด
 * หลักสูตรที่ใช้หนังสือครูสมาธิเหมือนกันแต่นับเวลาเรียนต่างกัน ให้เพิ่มชุดกติกาใหม่ใน RULE_SETS
 * แล้วชี้จาก courses.ts โดยไม่ต้องแก้ส่วนอื่น
 */
export interface RuleSet {
  id: string;
  name: string;
  source: string;
  activities: ActivityDef[];
  /** คะแนนการเรียนเต็ม = หัวข้อทั้งหมด + คะแนนกิจกรรมทั้งหมด */
  maxPoints: number;
  hoursPerPoint: number;
  /** ชั่วโมงของหลักสูตร และเกณฑ์สิทธิสอบ */
  requiredHours: number;
  /** เรียนต่างสาขา + เรียนเสริม นับรวมกันได้ไม่เกิน (หัวข้อ) */
  crossBranchCap: number;
  hybridCap: number;
  homeworkCapHours: number;
  /** เกณฑ์ใบขยัน: คะแนนที่สาขา + เรียนต่างสาขา */
  honorMinPoints: number;
  /** เกณฑ์ตามคู่มือที่แบบฟอร์มไม่ได้ตรวจ ใช้ขึ้นธงเตือน */
  manual: { homeMinPoints: number; makeupMinPoints: number };
  compute: (rec: StudentRecord, rule: RuleSet) => StudentResult;
}

const sum = (a: number[]) => a.reduce((s, v) => s + (Number.isFinite(v) ? v : 0), 0);

/** ปัดแบบ Excel ROUND (ครึ่งปัดขึ้นห่างจากศูนย์) */
export const excelRound = (v: number) => Math.sign(v) * Math.round(Math.abs(v));

/**
 * คำนวณตามสูตรในแบบฟอร์ม "4.1 WP.ตารางบันทึกเวลาเรียนครูสมาธิ-วิทันตสาสมาธิ" ชีตสรุปบันทึกเวลาเรียน
 * ชื่อคอลัมน์ในคอมเมนต์อ้างถึงคอลัมน์ช่วยคำนวณของชีตนั้น
 */
export function computeStandard(rec: StudentRecord, rule: RuleSet): StudentResult {
  const attended = new Set(rec.attended.filter((c) => TOPIC_BY_CODE.has(c)));
  const books: [number, number, number] = [0, 0, 0];
  for (const c of attended) books[TOPIC_BY_CODE.get(c)!.book - 1]++;
  const topicCount = books[0] + books[1] + books[2];
  const acts = new Set(rec.activities);
  const activityPoints = rule.activities.reduce((s, a) => s + (acts.has(a.key) ? a.points : 0), 0);

  const homePoints = topicCount + activityPoints; // CD
  const otherRaw = sum(rec.otherBranch); // BL
  const otherCounted = Math.min(rule.crossBranchCap, otherRaw); // BM
  const extraRaw = sum(rec.extra); // BN
  const extraCapped = Math.min(rule.crossBranchCap, extraRaw); // BO
  const extraCounted = otherCounted + extraCapped > rule.crossBranchCap ? rule.crossBranchCap - otherCounted : extraCapped; // BP
  const transfer = rec.transferTopics || 0; // CE
  const hybridRaw = sum(rec.hybrid); // BU (Hybrid)
  const hybridCapped = Math.min(rule.hybridCap, hybridRaw); // CF
  const base = homePoints + transfer + extraCounted + otherCounted;
  const hybridCounted = base + hybridCapped < rule.maxPoints ? hybridCapped : rule.maxPoints - base; // CA
  const points = base + hybridCounted; // BZ
  const studyHours = points * rule.hoursPerPoint; // BX
  const homeworkRaw = sum(rec.homework); // BT
  const homeworkCapped = homeworkRaw > rule.homeworkCapHours ? rule.homeworkCapHours : excelRound(homeworkRaw); // BY
  const totalHours = Math.min(rule.requiredHours, studyHours + homeworkCapped); // BU
  const homeworkCounted = studyHours + homeworkCapped > rule.requiredHours ? rule.requiredHours - studyHours : homeworkCapped; // CG
  const examEligible = totalHours >= rule.requiredHours;

  // ใบขยัน: SUM(I:Q) ของชีตสรุป = คะแนนที่สาขา + เรียนต่างสาขา (ช่องต่างสาขาเป็นข้อความเมื่อหัวข้อเกิน จึงไม่ถูกนับ)
  const otherOver = homePoints + otherCounted > rule.maxPoints;
  const honorPoints = homePoints + (otherOver ? 0 : otherCounted);
  const honor = honorPoints >= rule.honorMinPoints;

  const missing = TOPICS.filter((t) => !attended.has(t.code)).map((t) => t.code);
  const liveMissing = TOPICS.filter((t) => t.live && !attended.has(t.code)).map((t) => t.code);

  const flags: Flag[] = [];
  const add = (code: string, level: Flag['level'], text: string) => flags.push({ code, level, text });
  if (otherOver) add('otherOver', 'warn', 'หัวข้อเกิน: คะแนนที่สาขารวมเรียนต่างสาขาเกิน 100 แบบฟอร์มจะไม่นับเรียนต่างสาขาในใบขยัน');
  if (base > rule.maxPoints && transfer > 0) add('transferOver', 'warn', 'โอนไม่ได้: โอนหน่วยรวมกับคะแนนอื่นแล้วเกิน 100');
  if (otherRaw + extraRaw > rule.crossBranchCap) add('crossCapped', 'info', `เรียนต่างสาขา + เรียนเสริมจริง ${otherRaw + extraRaw} หัวข้อ นับได้ ${otherCounted + extraCounted}`);
  if (!otherOver && extraCounted > 0 && homePoints + otherCounted + extraCounted > rule.maxPoints) {
    add('extraOver', 'info', `หัวข้อเกิน: เรียนเสริม ${extraCounted} หัวข้อรวมกับคะแนนที่สาขาแล้วเกิน ${rule.maxPoints} คะแนนการเรียนถูกตัดที่ ${rule.maxPoints}`);
  }
  if (hybridRaw > Math.max(hybridCounted, 0)) add('hybridCapped', 'info', `Hybrid จริง ${hybridRaw} หัวข้อ นับได้ ${Math.max(hybridCounted, 0)}`);
  if (homeworkRaw > rule.homeworkCapHours) add('homeworkCapped', 'info', `การบ้านจริง ${homeworkRaw} ชม. นับได้ ${rule.homeworkCapHours}`);
  // เกณฑ์ตามคู่มือที่แบบฟอร์มไม่ได้ตรวจ
  if (examEligible && homePoints < rule.manual.homeMinPoints) {
    add('homeBelowMin', 'warn', `คู่มือกำหนดเวลาเรียนที่สาขาต้นสังกัดไม่น้อยกว่า ${rule.manual.homeMinPoints}% แต่มี ${homePoints}%`);
  }
  if (examEligible && homePoints + otherCounted + transfer + Math.max(hybridCounted, 0) <= rule.manual.makeupMinPoints) {
    add('makeupBelowMin', 'warn', `คู่มือให้ชดเชยด้วยเรียนเสริม/การบ้านได้เมื่อมาเรียนเกิน ${rule.manual.makeupMinPoints}%`);
  }
  if (honor && transfer > 0) add('honorWithTransfer', 'warn', 'คู่มือกำหนดว่าผู้โอนชั่วโมงเรียนจากรุ่นก่อนไม่ได้ใบขยัน');
  if (rec.sheet) {
    const sheetExam = rec.sheet.exam === null ? null : rec.sheet.exam.trim() === 'มีสิทธิ';
    const sheetHonor = rec.sheet.honor === null ? null : rec.sheet.honor.trim() === 'ได้';
    if ((sheetExam !== null && sheetExam !== examEligible) || (sheetHonor !== null && sheetHonor !== honor)) {
      add('sheetMismatch', 'warn', `ผลในชีตสรุปของไฟล์ (สิทธิสอบ: ${rec.sheet.exam ?? '-'}, ใบขยัน: ${rec.sheet.honor ?? '-'}) ไม่ตรงกับที่ระบบคำนวณ`);
    }
  }

  return {
    books,
    topicCount,
    activityPoints,
    homePoints,
    otherRaw,
    otherCounted,
    extraRaw,
    extraCounted,
    transfer,
    hybridRaw,
    hybridCounted,
    points,
    studyHours,
    homeworkRaw,
    homeworkCounted,
    totalHours,
    examEligible,
    honorPoints,
    honor,
    formExam: examEligible,
    formHonor: honor,
    missing,
    liveMissing,
    flags,
  };
}

export const STANDARD_ACTIVITIES: ActivityDef[] = [
  { key: 'orientation', label: 'พิธีปฐมนิเทศ', short: 'ปฐมนิเทศ', points: 1 },
  { key: 'rel1', label: 'กิจกรรมสัมพันธ์ ครั้งที่ 1', short: 'สัมพันธ์ 1', points: 0.5 },
  { key: 'rel2', label: 'กิจกรรมสัมพันธ์ ครั้งที่ 2', short: 'สัมพันธ์ 2', points: 0.5 },
  { key: 'rel3', label: 'กิจกรรมสัมพันธ์ ครั้งที่ 3 และพิธีปัจฉิมนิเทศ', short: 'สัมพันธ์ 3', points: 1 },
  { key: 'feeling', label: 'นักศึกษาแสดงความรู้สึก', short: 'แสดงความรู้สึก', points: 1 },
];

export const RULE_WP41: RuleSet = {
  id: 'wp41',
  name: 'ครูสมาธิ / วิทันตสาสมาธิ (แบบฟอร์ม 4.1)',
  source: 'สูตรในแบบฟอร์ม 4.1 WP.ตารางบันทึกเวลาเรียน และคู่มือการจัดหลักสูตรครูสมาธิและหลักสูตรวิทันตสาสมาธิ',
  activities: STANDARD_ACTIVITIES,
  maxPoints: BOOK_SIZES[0] + BOOK_SIZES[1] + BOOK_SIZES[2] + STANDARD_ACTIVITIES.reduce((s, a) => s + a.points, 0),
  hoursPerPoint: 2,
  requiredHours: 200,
  crossBranchCap: 25,
  hybridCap: 20,
  homeworkCapHours: 50,
  honorMinPoints: 95,
  manual: { homeMinPoints: 50, makeupMinPoints: 75 },
  compute: computeStandard,
};

export const RULE_SETS: RuleSet[] = [RULE_WP41];
const BY_ID = new Map(RULE_SETS.map((r) => [r.id, r]));
export const getRule = (id: string): RuleSet => BY_ID.get(id) ?? RULE_WP41;
