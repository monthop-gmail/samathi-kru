import { TOPICS } from './curriculum';

export interface ScheduleEvent {
  /** วันที่แบบ YYYY-MM-DD (ค.ศ.) */
  date: string;
  topics?: string[];
  /** key ของกิจกรรมในชุดกติกา */
  activity?: string;
  label: string;
  live?: boolean;
}

/** ตารางสอนของ 1 รุ่น 1 หลักสูตร ใช้บอกว่า ณ วันหนึ่ง ๆ สาขาสอนถึงหัวข้อใดแล้ว */
export interface Schedule {
  id: string;
  gen: string;
  courseId: string;
  name: string;
  source: string;
  events: ScheduleEvent[];
  examDate?: string;
}

const iso = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
const utc = (s: string) => new Date(`${s}T00:00:00Z`);

/** หัวข้อสอนเรียงตามลำดับในหนังสือเสมอ จึงระบุแค่ว่าแต่ละวันสอนกี่หัวข้อ */
function topicEvents(days: [string, number][]): ScheduleEvent[] {
  let i = 0;
  return days.map(([date, n]) => {
    const slice = TOPICS.slice(i, i + n);
    i += n;
    return { date, topics: slice.map((t) => t.code), label: slice.map((t) => t.code).join(', '), ...(slice.some((t) => t.live) ? { live: true } : {}) };
  });
}

const act = (date: string, activity: string, label: string, live = false): ScheduleEvent => ({ date, activity, label, ...(live ? { live } : {}) });
const byDate = (a: ScheduleEvent, b: ScheduleEvent) => a.date.localeCompare(b.date);

/** วันจันทร์–ศุกร์ในช่วงที่กำหนด ยกเว้นวันหยุด */
function weekdays(from: string, to: string, holidays: string[]): string[] {
  const skip = new Set(holidays);
  const out: string[] = [];
  for (let d = utc(from); d <= utc(to); d = new Date(d.getTime() + 86400000)) {
    const day = d.getUTCDay();
    if (day >= 1 && day <= 5 && !skip.has(iso(d))) out.push(iso(d));
  }
  return out;
}

const SOURCE_56 = 'ตารางเรียน-สอน หลักสูตรครูสมาธิ รุ่นที่ 56 (2.WP.ตารางสอน รุ่น56)';

/** ครูสมาธิ รุ่น 56 ภาคเสาร์-อาทิตย์: เสาร์ 3 หัวข้อ อาทิตย์ 2 หัวข้อ */
const KRU56_WEEKEND: Schedule = {
  id: 'kru56-weekend',
  gen: '56',
  courseId: 'kru-weekend',
  name: 'ครูสมาธิ รุ่น 56 ภาคเสาร์-อาทิตย์',
  source: SOURCE_56,
  examDate: '2027-02-07',
  events: [
    act('2026-08-16', 'orientation', 'พิธีปฐมนิเทศ', true),
    ...topicEvents([
      ['2026-08-22', 3], ['2026-08-23', 2], ['2026-08-29', 3], ['2026-08-30', 2],
      ['2026-09-05', 3], ['2026-09-06', 2], ['2026-09-12', 3], ['2026-09-13', 2], ['2026-09-19', 3], ['2026-09-20', 2], ['2026-09-26', 3], ['2026-09-27', 2],
      ['2026-10-03', 3], ['2026-10-10', 3], ['2026-10-11', 2], ['2026-10-17', 3], ['2026-10-18', 2], ['2026-10-24', 3], ['2026-10-25', 2], ['2026-10-31', 3],
      ['2026-11-01', 2], ['2026-11-07', 3], ['2026-11-14', 3], ['2026-11-15', 2], ['2026-11-21', 3], ['2026-11-22', 2], ['2026-11-28', 3],
      ['2026-12-06', 2], ['2026-12-12', 3], ['2026-12-13', 2], ['2026-12-19', 3], ['2026-12-20', 2], ['2026-12-26', 3], ['2026-12-27', 2],
      ['2027-01-16', 3], ['2027-01-17', 2], ['2027-01-23', 3], ['2027-01-24', 2],
    ]),
    act('2026-10-04', 'rel1', 'กิจกรรมสัมพันธ์ครั้งที่ 1'),
    act('2026-11-29', 'rel2', 'กิจกรรมสัมพันธ์ครั้งที่ 2'),
    act('2027-01-30', 'feeling', 'นักศึกษากล่าวแสดงความรู้สึก'),
    act('2027-01-31', 'rel3', 'กิจกรรมสัมพันธ์ครั้งที่ 3 และพิธีปัจฉิมนิเทศ', true),
  ].sort(byDate),
};

/** ครูสมาธิ รุ่น 56 ภาคจันทร์-ศุกร์: วันละ 1 หัวข้อ เว้นวันหยุดตามตารางสอน */
const KRU56_WEEKDAY: Schedule = {
  id: 'kru56-weekday',
  gen: '56',
  courseId: 'kru-weekday',
  name: 'ครูสมาธิ รุ่น 56 ภาคจันทร์-ศุกร์',
  source: SOURCE_56,
  examDate: '2027-02-07',
  events: [
    act('2026-08-16', 'orientation', 'พิธีปฐมนิเทศ', true),
    ...topicEvents(weekdays('2026-08-17', '2027-01-05', ['2026-10-13', '2026-10-23', '2026-10-26', '2026-12-10', '2026-12-31', '2027-01-01']).map((d): [string, number] => [d, 1])),
    act('2026-10-04', 'rel1', 'กิจกรรมสัมพันธ์ครั้งที่ 1'),
    act('2026-11-29', 'rel2', 'กิจกรรมสัมพันธ์ครั้งที่ 2'),
    // แสดงความรู้สึกทยอยทำ 6–29 ม.ค. ถือว่าจัดครบเมื่อถึงวันสุดท้าย
    act('2027-01-29', 'feeling', 'นักศึกษากล่าวแสดงความรู้สึก (6–29 ม.ค.)'),
    act('2027-01-31', 'rel3', 'กิจกรรมสัมพันธ์ครั้งที่ 3 และพิธีปัจฉิมนิเทศ', true),
  ].sort(byDate),
};

/** หลักสูตรวิทันตสาสมาธิจัดเวลาเรียนตามบริบทของสาขา จึงไม่มีตารางกลาง */
export const SCHEDULES: Schedule[] = [KRU56_WEEKDAY, KRU56_WEEKEND];

export const findSchedule = (gen: string, courseId: string): Schedule | null => SCHEDULES.find((s) => s.gen === gen && s.courseId === courseId) ?? null;

const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const TH_DAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

/** "2026-12-06" → "อา. 6 ธ.ค. 69" */
export function thaiDate(date: string, withDay = false): string {
  const d = utc(date);
  if (Number.isNaN(d.getTime())) return date;
  const text = `${d.getUTCDate()} ${TH_MONTHS[d.getUTCMonth()]} ${String(d.getUTCFullYear() + 543).slice(2)}`;
  return withDay ? `${TH_DAYS[d.getUTCDay()]} ${text}` : text;
}

/** วันที่ของเครื่องผู้ใช้แบบ YYYY-MM-DD */
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
