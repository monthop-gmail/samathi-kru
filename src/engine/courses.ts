/** หลักสูตรที่ใช้หนังสือเรียนครูสมาธิ แต่ละหลักสูตรชี้ไปยังชุดกติกานับเวลาเรียนของตัวเอง */
export interface Course {
  id: string;
  name: string;
  short: string;
  family: 'ครูสมาธิ' | 'วิทันตสาสมาธิ' | 'อื่น ๆ';
  ruleId: string;
  /** คำที่ใช้เดาหลักสูตรจากหัวตารางในไฟล์ */
  match: RegExp;
}

export const COURSES: Course[] = [
  { id: 'kru-weekday', name: 'ครูสมาธิ ภาคจันทร์-ศุกร์', short: 'ครูสมาธิ จ-ศ', family: 'ครูสมาธิ', ruleId: 'wp41', match: /ครูสมาธิ.*จันทร์/ },
  { id: 'kru-weekend', name: 'ครูสมาธิ ภาคเสาร์-อาทิตย์', short: 'ครูสมาธิ ส-อา', family: 'ครูสมาธิ', ruleId: 'wp41', match: /ครูสมาธิ.*เสาร์/ },
  { id: 'vitan-onsite', name: 'วิทันตสาสมาธิ (Onsite)', short: 'วิทันตสา Onsite', family: 'วิทันตสาสมาธิ', ruleId: 'wp41', match: /วิทันตสา.*onsite/i },
  { id: 'vitan-online', name: 'วิทันตสาสมาธิ (Online)', short: 'วิทันตสา Online', family: 'วิทันตสาสมาธิ', ruleId: 'wp41', match: /วิทันตสา.*online/i },
];

export const DEFAULT_COURSE = COURSES[1];
const BY_ID = new Map(COURSES.map((c) => [c.id, c]));
export const getCourse = (id: string): Course => BY_ID.get(id) ?? DEFAULT_COURSE;
export const guessCourse = (text: string): Course | null => COURSES.find((c) => c.match.test(text.replace(/\s+/g, ' '))) ?? null;
