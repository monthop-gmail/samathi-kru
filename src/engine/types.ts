/** หัวข้อบรรยายในหนังสือหลักสูตรครูสมาธิ เล่ม 1–3 */
export interface Topic {
  code: string;
  title: string;
  book: 1 | 2 | 3;
  /** หัวข้อที่ถ่ายทอดสดจากส่วนกลาง */
  live?: boolean;
}

export interface ActivityDef {
  key: string;
  label: string;
  short: string;
  /** คะแนนที่นับเป็นเวลาเรียน (1 คะแนน = 1 หัวข้อ) */
  points: number;
}

/** ข้อมูลดิบของนักศึกษา 1 คนจากไฟล์ของสาขา ไม่เก็บเบอร์โทร ที่อยู่ วันเกิด และโรคประจำตัว */
export interface StudentRecord {
  seq: number;
  studentId: string;
  titleTH: string;
  firstTH: string;
  lastTH: string;
  titleEN: string;
  firstEN: string;
  lastEN: string;
  /** รหัสหัวข้อที่เข้าเรียนที่สาขาต้นสังกัด */
  attended: string[];
  /** key ของกิจกรรมที่เข้าร่วม */
  activities: string[];
  transferTopics: number;
  /** ยอดรายเดือน เรียงตาม BranchFile.months */
  otherBranch: number[];
  extra: number[];
  hybrid: number[];
  homework: number[];
  /** ค่าที่ Excel คำนวณไว้ในชีตสรุป ใช้เทียบกับผลของระบบ */
  sheet?: { points: number | null; hours: number | null; exam: string | null; honor: string | null };
}

/** ไฟล์บันทึกเวลาเรียน 1 ไฟล์ = 1 สาขา 1 รุ่น 1 หลักสูตร */
export interface BranchFile {
  id: string;
  /** เลขรุ่น เช่น "56" */
  gen: string;
  courseId: string;
  formatId: string;
  branchCode: string;
  branchName: string;
  fileName: string;
  importedAt: string;
  months: string[];
  students: StudentRecord[];
  /** ข้อมูลในไฟล์เป็นปัจจุบันถึงวันที่ใด (YYYY-MM-DD) ใช้เทียบกับตารางสอน */
  asOf?: string;
  /** วันสุดท้ายของหลักสูตร (YYYY-MM-DD) สำหรับรุ่นที่ไม่มีตารางสอนในระบบ */
  endDate?: string;
  /** นักศึกษาที่สาขาระบุว่าเรียนทบทวน (เคยเรียนรุ่นก่อนแล้ว) ไม่ต้องสอบและไม่ได้ใบขยัน เก็บเป็น key จาก studentKey() */
  reviewIds?: string[];
  /** ข้อสังเกตตอนนำเข้า */
  notes: string[];
  isSample?: boolean;
}

export type FlagLevel = 'warn' | 'info';
export interface Flag {
  code: string;
  level: FlagLevel;
  text: string;
}

export interface StudentResult {
  books: [number, number, number];
  topicCount: number;
  activityPoints: number;
  /** คะแนนที่สาขาต้นสังกัด = หัวข้อ + กิจกรรม */
  homePoints: number;
  otherRaw: number;
  otherCounted: number;
  extraRaw: number;
  extraCounted: number;
  transfer: number;
  hybridRaw: number;
  hybridCounted: number;
  /** คะแนนการเรียนรวม (เต็ม 100) */
  points: number;
  studyHours: number;
  homeworkRaw: number;
  homeworkCounted: number;
  /** ชั่วโมงการเรียนทั้งสิ้น (ตัดที่จำนวนชั่วโมงของหลักสูตร) */
  totalHours: number;
  examEligible: boolean;
  honorPoints: number;
  honor: boolean;
  /** ผลสิทธิสอบและใบขยันตามสูตรของแบบฟอร์ม ก่อนหักกรณีเรียนทบทวน */
  formExam: boolean;
  formHonor: boolean;
  missing: string[];
  liveMissing: string[];
  flags: Flag[];
}

/** review = เรียนทบทวน ไม่ต้องสอบ จึงไม่นับในกลุ่มที่ต้องติดตามสิทธิสอบ */
export type ProgressStatus = 'eligible' | 'onTrack' | 'makeup' | 'atRisk' | 'notEligible' | 'review';

export interface Progress {
  status: ProgressStatus;
  /** หัวข้อที่สาขาสอนไปแล้วแต่นักศึกษายังไม่ได้เรียน */
  behind: string[];
  /** ชั่วโมงที่ควรมี ณ ตอนนี้ */
  expectedHours: number;
  /** ชั่วโมงที่ยังขาดหลังหักการบ้านที่นับได้ */
  gapHours: number;
  /** ชั่วโมงที่ยังชดเชยได้อีก (การบ้าน + เรียนเสริม) */
  makeupRoomHours: number;
  /** ถ้าเข้าเรียนที่เหลือครบ คะแนนใบขยันยังถึงเกณฑ์ได้ */
  honorPossible: boolean;
}

export interface BranchProgress {
  taughtCodes: string[];
  heldActivities: string[];
  finished: boolean;
  /** schedule = ตามตารางสอนของรุ่น, data = ประมาณจากข้อมูลในไฟล์ */
  source: 'schedule' | 'data';
  scheduleId?: string;
  asOf?: string;
  /** วันที่สอนของแต่ละหัวข้อตามตารางสอน */
  topicDates?: Record<string, string>;
}
