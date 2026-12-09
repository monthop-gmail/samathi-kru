import { TOPICS } from '../src/engine/curriculum';
import type { RawSheet } from '../src/engine/format';
import type { StudentRecord } from '../src/engine/types';

export const ALL_CODES = TOPICS.map((t) => t.code);
export const ALL_ACTS = ['orientation', 'rel1', 'rel2', 'rel3', 'feeling'];
const zero = () => [0, 0, 0, 0, 0, 0];

export function student(patch: Partial<StudentRecord> = {}): StudentRecord {
  return {
    seq: 1,
    studentId: '900000001',
    titleTH: 'นาย',
    firstTH: 'ทดสอบ',
    lastTH: 'สมมติ',
    titleEN: 'Mr.',
    firstEN: 'Test',
    lastEN: 'Demo',
    attended: [],
    activities: [],
    transferTopics: 0,
    otherBranch: zero(),
    extra: zero(),
    hybrid: zero(),
    homework: zero(),
    ...patch,
  };
}

export interface FakeStudent {
  id: string;
  first: string;
  attended: string[];
  acts?: string[];
  transfer?: number;
  other?: number[];
  extra?: number[];
  hybrid?: number[];
  homework?: number[];
}

/** สร้างตารางดิบที่วางตำแหน่งเหมือนแบบฟอร์ม 4.1 (ตามที่ตัวอ่าน Excel ส่งมา) */
export function fakeWorkbook(students: FakeStudent[], opts: { branchLine?: string; course?: string; gen?: string } = {}): RawSheet[] {
  const title = `หลักสูตรครูสมาธิ รุ่นที่ ${opts.gen ?? '56'} ฉปญฺญาสโม วิริยโพธิ`;
  const head = (name: string) => [[name], [title], [opts.branchLine ?? 'สาขาที่ 901 สาขาตัวอย่าง']];
  const names = ['คำนำหน้าชื่อ', 'ชื่อ', 'นามสกุล', 'Name Title', 'First Name', 'Last Name'];
  const pad = (row: unknown[], len: number) => [...row, ...Array(Math.max(0, len - row.length)).fill(null)];
  const months = ['ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.'];
  const course = opts.course ?? 'ครูสมาธิภาค เสาร์-อาทิตย์';

  const info: unknown[][] = [...head('ตารางบันทึกข้อมูลประวัตินักศึกษา'), ['ที่', 'รหัสนักศึกษา', ...names, 'ชื่อเล่น', 'วันเกิด (พ.ศ.)', 'การศึกษา', 'อาชีพ', 'โรคประจำตัว', 'โทรศัพท์', 'ที่อยู่']];
  students.forEach((s, i) => info.push([i + 1, s.id, 'นาย', s.first, 'สมมติ', 'Mr.', 'Test', 'Demo', 'เล่น', 2530, 'ป.ตรี', 'ครู', 'ลับ', '0800000000', 'ลับ']));
  for (let i = students.length; i < students.length + 3; i++) info.push([i + 1]);

  // ชีตหัวข้อ: คอลัมน์ I เป็นต้นไป มีคอลัมน์ผลรวมคั่นท้ายแต่ละเล่ม
  const topicHead: unknown[] = pad(['ที่', 'รหัสประจำตัว', 'ภาษาไทย'], 8);
  const colOf = new Map<string, number>();
  let book = 1;
  for (const t of TOPICS) {
    if (t.book !== book) {
      topicHead.push(`หัวข้อที่เรียนใน เล่ม ${book}`);
      book = t.book;
    }
    colOf.set(t.code, topicHead.length);
    topicHead.push(`${t.code} ${t.title}${t.live ? ' (LIVE)' : ''}`);
  }
  topicHead.push('หัวข้อที่เรียนใน เล่ม 3');
  const topics: unknown[][] = [...head('ตารางบันทึกหัวข้อที่นักศึกษาเข้าเรียน'), [], topicHead, pad([null, null, ...names], 8)];
  students.forEach((s, i) => {
    const row = pad([i + 1, s.id], topicHead.length);
    for (const c of s.attended) row[colOf.get(c)!] = 'x';
    topics.push(row);
  });

  const acts: unknown[][] = [
    ...head('ตารางการเข้าร่วมกิจกรรม'),
    [],
    pad(['ที่', 'รหัสประจำตัว'], 8).concat(['พิธีปฐมนิเทศ', 'กิจกรรมสัมพันธ์ ครั้งที่ 1', 'กิจกรรมสัมพันธ์ ครั้งที่ 2', 'กิจกรรมสัมพันธ์ ครั้งที่ 3 และพิธีปัจฉิมนิเทศ', 'นักศึกษาแสดงความรู้สึก', 'โอนหน่วยการเรียน (หัวข้อ)']),
    [],
  ];
  students.forEach((s, i) => acts.push([...pad([i + 1, s.id], 8), ...ALL_ACTS.map((k) => ((s.acts ?? []).includes(k) ? 'x' : null)), s.transfer ?? null]));

  const monthly = (name: string, pick: (s: FakeStudent) => (number[] | undefined)[]) => {
    const groups = pick(students[0] ?? ({} as FakeStudent)).length;
    const d: unknown[][] = [...head(name), [], pad(['ที่', 'รหัสประจำตัว'], 8).concat(['หลักสูตร', null, null, course]), pad([], 8).concat(...Array(groups).fill(months))];
    d.push(pad([], 8).concat(Array(groups * 6).fill('หัวข้อ')));
    students.forEach((s, i) => d.push([...pad([i + 1, s.id], 8), ...pick(s).flatMap((v) => v ?? [null, null, null, null, null, null])]));
    return d;
  };

  const summary: unknown[][] = [...head('ตารางสรุปบันทึกเวลาเรียนของนักศึกษา'), [], [], pad([], 20).concat(['คะแนน', 'ชั่วโมง', 'การบ้าน', 'จำนวนชั่วโมง', 'สิทธิสอบ', 'ใบขยัน']), []];

  return [
    { sheet: 'ข้อมูลนักศึกษา', data: info },
    { sheet: 'สรุปบันทึกเวลาเรียน', data: summary },
    { sheet: 'หัวข้อที่เรียน', data: topics },
    { sheet: 'กิจกรรม-โอนหน่วยเรียน', data: acts },
    { sheet: 'เรียนต่างสาขา-เรียนเสริม', data: monthly('ตารางบันทึกเวลาเรียนต่างสาขา/เรียนเสริม', (s) => [s.other, s.extra]) },
    { sheet: 'การบ้าน', data: monthly('ตารางบันทึกการบ้าน', (s) => [s.homework]) },
    { sheet: 'Clip ขั้นตอนการลงข้อมูล', data: [['บันทึกเวลาเรียนด้วย EXCEL']] },
    { sheet: 'Hybrid', data: monthly('ตารางบันทึกการเรียนระบบไฮบริด', (s) => [s.hybrid]) },
  ];
}
