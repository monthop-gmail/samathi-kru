import { describe, expect, it } from 'vitest';
import { analyzeBranch } from '../src/engine/analyze';
import { TOPICS } from '../src/engine/curriculum';
import { parseWorkbook } from '../src/engine/format';
import { STANDARD_ACTIVITIES } from '../src/engine/rules';
import { findSchedule, SCHEDULES, thaiDate } from '../src/engine/schedules';
import type { BranchFile } from '../src/engine/types';
import { ALL_CODES, fakeWorkbook } from './helpers';

const dateOf = (id: string, code: string) => SCHEDULES.find((s) => s.id === id)!.events.find((e) => e.topics?.includes(code))?.date;
const actDate = (id: string, key: string) => SCHEDULES.find((s) => s.id === id)!.events.find((e) => e.activity === key)?.date;

describe('ตารางสอนรุ่น 56', () => {
  it.each(SCHEDULES.map((s) => [s.id, s] as const))('%s ครบ 96 หัวข้อ เรียงตามหนังสือ และมีกิจกรรมครบ', (_, s) => {
    const codes = s.events.flatMap((e) => e.topics ?? []);
    expect(codes).toEqual(TOPICS.map((t) => t.code));
    expect(s.events.filter((e) => e.activity).map((e) => e.activity).sort()).toEqual(STANDARD_ACTIVITIES.map((a) => a.key).sort());
    expect([...s.events].sort((a, b) => a.date.localeCompare(b.date))).toEqual(s.events);
    expect(s.examDate).toBe('2027-02-07');
  });

  it('ภาคเสาร์-อาทิตย์ ตรงกับตารางสอนในจุดสำคัญ', () => {
    expect(dateOf('kru56-weekend', '1.1.00')).toBe('2026-08-22');
    expect(dateOf('kru56-weekend', '1.4.07')).toBe('2026-09-27');
    expect(dateOf('kru56-weekend', '2.1.01')).toBe('2026-10-03');
    expect(dateOf('kru56-weekend', '2.2.08')).toBe('2026-11-07');
    expect(dateOf('kru56-weekend', '2.3.08')).toBe('2026-11-28');
    expect(dateOf('kru56-weekend', '3.1.01')).toBe('2026-11-28');
    expect(dateOf('kru56-weekend', '3.1.03')).toBe('2026-12-06');
    expect(dateOf('kru56-weekend', '3.1.19')).toBe('2026-12-27');
    expect(dateOf('kru56-weekend', '3.1.20')).toBe('2027-01-16');
    expect(dateOf('kru56-weekend', '3.2.09')).toBe('2027-01-24');
    // เสาร์ 3 หัวข้อ อาทิตย์ 2 หัวข้อ
    for (const e of findSchedule('56', 'kru-weekend')!.events.filter((x) => x.topics)) {
      expect(e.topics).toHaveLength(new Date(`${e.date}T00:00:00Z`).getUTCDay() === 6 ? 3 : 2);
    }
  });

  it('ภาคจันทร์-ศุกร์ ตรงกับตารางสอนในจุดสำคัญ', () => {
    expect(dateOf('kru56-weekday', '1.1.00')).toBe('2026-08-17');
    expect(dateOf('kru56-weekday', '1.2.04')).toBe('2026-08-31');
    expect(dateOf('kru56-weekday', '1.4.07')).toBe('2026-09-25');
    expect(dateOf('kru56-weekday', '2.1.01')).toBe('2026-09-28');
    expect(dateOf('kru56-weekday', '2.1.11')).toBe('2026-10-12');
    expect(dateOf('kru56-weekday', '2.1.12')).toBe('2026-10-14');
    expect(dateOf('kru56-weekday', '2.1.18')).toBe('2026-10-22');
    expect(dateOf('kru56-weekday', '2.2.01')).toBe('2026-10-27');
    expect(dateOf('kru56-weekday', '2.3.08')).toBe('2026-11-20');
    expect(dateOf('kru56-weekday', '3.1.01')).toBe('2026-11-23');
    expect(dateOf('kru56-weekday', '3.1.13')).toBe('2026-12-09');
    expect(dateOf('kru56-weekday', '3.1.14')).toBe('2026-12-11');
    expect(dateOf('kru56-weekday', '3.2.07')).toBe('2026-12-30');
    expect(dateOf('kru56-weekday', '3.2.09')).toBe('2027-01-05');
    expect(actDate('kru56-weekday', 'rel2')).toBe('2026-11-29');
  });

  it('แปลงวันที่เป็นแบบไทย', () => {
    expect(thaiDate('2026-12-06', true)).toBe('อา. 6 ธ.ค. 69');
    expect(thaiDate('2027-02-07')).toBe('7 ก.พ. 70');
  });
});

describe('ใช้ตารางสอนบอกว่าสอนถึงไหน', () => {
  const file = (asOf?: string, attended = ALL_CODES.slice(0, 60)): BranchFile => ({
    ...parseWorkbook(fakeWorkbook([{ id: '1', first: 'ก', attended, acts: ['orientation', 'rel1'] }]), 'x.xlsx'),
    id: 't',
    importedAt: '',
    ...(asOf ? { asOf } : {}),
  });

  it('ไฟล์เก่ากว่าตาราง: นับตามตาราง ณ วันที่ของข้อมูล นักศึกษาที่ขาดหัวข้อหลังสุดจึงถูกนับว่าขาด', () => {
    const a = analyzeBranch(file('2026-12-09'));
    expect(a.branch.source).toBe('schedule');
    expect(a.branch.taughtCodes.at(-1)).toBe('3.1.04');
    expect(a.branch.taughtCodes).toHaveLength(71);
    expect(a.branch.heldActivities).toEqual(['orientation', 'rel1', 'rel2']);
    expect(a.rows[0].progress.behind).toHaveLength(11);
    expect(a.branch.topicDates?.['3.1.04']).toBe('2026-12-06');
  });

  it('ไม่มีวันที่ของข้อมูล หรือรุ่น/หลักสูตรที่ไม่มีตาราง: ประมาณจากข้อมูลในไฟล์', () => {
    expect(analyzeBranch(file()).branch).toMatchObject({ source: 'data' });
    expect(analyzeBranch(file()).branch.taughtCodes).toHaveLength(60);
    expect(analyzeBranch({ ...file('2026-12-09'), gen: '57' }).branch.source).toBe('data');
    expect(analyzeBranch({ ...file('2026-12-09'), courseId: 'vitan-online' }).branch.source).toBe('data');
  });

  it('สาขาสอนล้ำตาราง: ยึดหัวข้อล่าสุดที่มีผู้เข้าเรียน', () => {
    const a = analyzeBranch(file('2026-09-01', ALL_CODES.slice(0, 40)));
    expect(a.branch.taughtCodes).toHaveLength(40);
  });

  it('หลังวันปัจฉิมนิเทศถือว่าจบหลักสูตร', () => {
    const a = analyzeBranch(file('2027-02-01'));
    expect(a.branch.finished).toBe(true);
    expect(a.rows[0].progress.status).toBe('notEligible');
  });
});
