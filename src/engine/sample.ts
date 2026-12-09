import { TOPICS } from './curriculum';
import { STANDARD_ACTIVITIES } from './rules';
import type { BranchFile, StudentRecord } from './types';

/** ตัวสุ่มที่ให้ผลเดิมทุกครั้ง ข้อมูลตัวอย่างจึงเหมือนกันทุกเครื่อง */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Spec {
  gen: string;
  courseId: string;
  code: string;
  name: string;
  students: number;
  /** สอนถึงหัวข้อลำดับที่เท่าใด (96 = จบหลักสูตร) */
  taught: number;
  activitiesHeld: number;
  seed: number;
}

export const SAMPLE_SPECS: Spec[] = [
  { gen: '55', courseId: 'kru-weekend', code: '901', name: 'สาขาตัวอย่าง ก', students: 24, taught: 96, activitiesHeld: 5, seed: 11 },
  { gen: '56', courseId: 'kru-weekend', code: '901', name: 'สาขาตัวอย่าง ก', students: 28, taught: 77, activitiesHeld: 3, seed: 21 },
  { gen: '56', courseId: 'kru-weekday', code: '902', name: 'สาขาตัวอย่าง ข', students: 18, taught: 80, activitiesHeld: 3, seed: 22 },
  { gen: '56', courseId: 'vitan-online', code: '903', name: 'สาขาตัวอย่าง ค', students: 14, taught: 60, activitiesHeld: 2, seed: 23 },
];

const MONTHS = ['ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.'];
const TITLES: [string, string][] = [['นาย', 'MR.'], ['นาง', 'MRS.'], ['นางสาว', 'MISS']];

/** ข้อมูลตัวอย่างสังเคราะห์ทั้งหมด ไม่ได้มาจากนักศึกษาจริง */
export function generateSample(spec: Spec): Omit<BranchFile, 'id' | 'importedAt'> {
  const r = rng(spec.seed);
  const done = spec.taught / TOPICS.length;
  const monthsLive = Math.max(1, Math.round(done * MONTHS.length));
  const spread = (total: number) => {
    const out = MONTHS.map(() => 0);
    for (let i = 0; i < total; i++) out[Math.floor(r() * monthsLive)]++;
    return out;
  };
  const students: StudentRecord[] = [];
  for (let i = 1; i <= spec.students; i++) {
    // แบ่งกลุ่ม: ขยัน / ปกติ / ขาดบ่อย
    const roll = r();
    const rate = roll < 0.45 ? 0.985 + r() * 0.015 : roll < 0.85 ? 0.84 + r() * 0.12 : 0.5 + r() * 0.3;
    const attended = TOPICS.slice(0, spec.taught).filter(() => r() < rate).map((t) => t.code);
    const missed = spec.taught - attended.length;
    const activities = STANDARD_ACTIVITIES.slice(0, spec.activitiesHeld).filter(() => r() < Math.min(1, rate + 0.05)).map((a) => a.key);
    const other = Math.min(missed, Math.floor(r() * 4));
    const extra = Math.min(missed - other, Math.floor(r() * (rate < 0.8 ? 12 : 5)));
    const hybrid = spec.courseId === 'vitan-online' ? 0 : Math.min(Math.max(missed - other - extra, 0), Math.floor(r() * 4));
    const hwTotal = Math.round((rate < 0.8 ? 10 + r() * 30 : 20 + r() * 40) * done);
    const [th, en] = TITLES[Math.floor(r() * TITLES.length)];
    const no = String(i).padStart(2, '0');
    students.push({
      seq: i,
      studentId: `9${spec.gen}${spec.code}${String(i).padStart(3, '0')}`,
      titleTH: th,
      firstTH: `ตัวอย่าง${no}`,
      lastTH: `สมมติ${spec.code}`,
      titleEN: en,
      firstEN: `SAMPLE${no}`,
      lastEN: `DEMO${spec.code}`,
      attended,
      activities,
      transferTopics: r() < 0.06 ? 4 + Math.floor(r() * 10) : 0,
      otherBranch: spread(other),
      extra: spread(extra),
      hybrid: spread(hybrid),
      homework: spread(hwTotal),
    });
  }
  return {
    gen: spec.gen,
    courseId: spec.courseId,
    formatId: 'sample',
    branchCode: spec.code,
    branchName: spec.name,
    fileName: `ข้อมูลตัวอย่าง รุ่น ${spec.gen} สาขา ${spec.code}`,
    months: MONTHS,
    students,
    notes: [],
    isSample: true,
  };
}
