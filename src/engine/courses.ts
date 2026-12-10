/** หลักสูตรที่ใช้หนังสือเรียนครูสมาธิ แต่ละหลักสูตรชี้ไปยังชุดกติกานับเวลาเรียนของตัวเอง */
export interface Course {
  id: string;
  name: string;
  short: string;
  family: 'ครูสมาธิ' | 'วิทันตสาสมาธิ' | 'อื่น ๆ';
  /** onsite = ระบบห้องเรียน สาขาบันทึกด้วยแบบฟอร์ม Excel, online = นักศึกษาบันทึกผ่าน Google Form */
  mode: 'onsite' | 'online';
  /** ระบบคำนวณตามเกณฑ์ของหลักสูตรนี้ได้หรือยัง */
  supported: boolean;
  ruleId: string;
  /** คำที่ใช้เดาหลักสูตรจากหัวตารางในไฟล์ */
  match: RegExp;
}

export const COURSES: Course[] = [
  { id: 'kru-weekday', name: 'ครูสมาธิ ภาคจันทร์-ศุกร์', short: 'ครูสมาธิ จ-ศ', family: 'ครูสมาธิ', mode: 'onsite', supported: true, ruleId: 'wp41', match: /ครูสมาธิ.*จันทร์/ },
  { id: 'kru-weekend', name: 'ครูสมาธิ ภาคเสาร์-อาทิตย์', short: 'ครูสมาธิ ส-อา', family: 'ครูสมาธิ', mode: 'onsite', supported: true, ruleId: 'wp41', match: /ครูสมาธิ.*เสาร์/ },
  { id: 'vitan-onsite', name: 'วิทันตสาสมาธิ (Onsite)', short: 'วิทันตสา Onsite', family: 'วิทันตสาสมาธิ', mode: 'onsite', supported: true, ruleId: 'wp41', match: /วิทันตสา.*onsite/i },
  // หลักสูตรออนไลน์ใช้เกณฑ์แยกเทอมและบันทึกผ่าน Google Form (ดู online.ts) ระบบยังไม่คำนวณตามเกณฑ์นี้
  // คงรายการไว้เพื่อให้ไฟล์ที่เคยตั้งเป็นออนไลน์ยังเปิดได้ พร้อมคำเตือน
  { id: 'vitan-online', name: 'วิทันตสาสมาธิ (Online)', short: 'วิทันตสา Online', family: 'วิทันตสาสมาธิ', mode: 'online', supported: false, ruleId: 'wp41', match: /วิทันตสา.*online/i },
];

export const DEFAULT_COURSE = COURSES[1];
const BY_ID = new Map(COURSES.map((c) => [c.id, c]));
export const getCourse = (id: string): Course => BY_ID.get(id) ?? DEFAULT_COURSE;

/** หลักสูตรที่หัวตารางของไฟล์ระบุ (รวมหลักสูตรที่ระบบยังไม่รองรับ) */
export const guessCourse = (text: string): Course | null => COURSES.find((c) => c.match.test(text.replace(/\s+/g, ' '))) ?? null;

/** หลักสูตรระบบห้องเรียนที่ใช้แทนเมื่อไฟล์ Excel ระบุหลักสูตรออนไลน์ */
export const onsiteFallback = (c: Course): Course => (c.supported ? c : (COURSES.find((x) => x.family === c.family && x.supported) ?? DEFAULT_COURSE));
