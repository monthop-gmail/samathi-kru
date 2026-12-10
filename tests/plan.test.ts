import { describe, expect, it } from 'vitest';
import { analyzeBranch } from '../src/engine/analyze';
import { parseWorkbook } from '../src/engine/format';
import { buildPlan, courseEndDate, planMessage } from '../src/engine/plan';
import type { BranchFile } from '../src/engine/types';
import { ALL_ACTS, ALL_CODES, type FakeStudent, fakeWorkbook } from './helpers';

// ครูสมาธิรุ่น 56 ภาคเสาร์-อาทิตย์ ณ 9 ธ.ค. 69: สอนถึง 3.1.04 (71 หัวข้อ) กิจกรรมจัดแล้ว 3 รายการ (2 คะแนน) เหลือ 25 หัวข้อ + 2 คะแนน
const TAUGHT = ALL_CODES.slice(0, 71);
const HELD = ['orientation', 'rel1', 'rel2'];
const make = (students: Omit<FakeStudent, 'id' | 'first'>[], patch: Partial<BranchFile> = {}) => {
  const file: BranchFile = {
    ...parseWorkbook(fakeWorkbook(students.map((s, i) => ({ id: String(i + 1), first: `คน${i + 1}`, ...s }))), 'x.xlsx'),
    id: 't',
    importedAt: '',
    asOf: '2026-12-09',
    ...patch,
  };
  const a = analyzeBranch(file);
  return { a, plans: a.rows.map((r) => buildPlan(r, a, '2026-12-09')) };
};

describe('แผนให้จบ', () => {
  it('ใช้วันปัจฉิมนิเทศจากตารางสอนเป็นวันสุดท้าย และนับวันที่เหลือ', () => {
    const { a, plans } = make([{ attended: TAUGHT, acts: HELD }]);
    expect(courseEndDate(a)).toBe('2027-01-31');
    expect(plans[0].daysLeft).toBe(53);
  });

  it('เข้าเรียนครบ: แค่เข้าเรียนที่เหลือให้ครบ และยังได้ใบขยัน', () => {
    const { plans } = make([{ attended: TAUGHT, acts: HELD }]);
    expect(plans[0]).toMatchObject({ level: 'safe', needHours: 0, homeworkHours: 0, extraTopics: 0, honor: 'possible', honorSpare: 5 });
  });

  it('ขาด 10 หัวข้อ: ต้องทำการบ้าน 20 ชม. เริ่มไม่เกิน 11 ม.ค. 70 และหมดสิทธิ์ใบขยัน', () => {
    const { plans } = make([{ attended: TAUGHT.slice(10), acts: HELD }]);
    expect(plans[0]).toMatchObject({ level: 'start', needHours: 20, homeworkHours: 20, extraTopics: 0, shortHours: 0, startBy: '2027-01-11', slackDays: 33, honor: 'lost' });
    expect(plans[0].steps.join(' ')).toContain('ทำการบ้านเพิ่ม 20 ชม.');
  });

  it('การบ้านที่ทำไปแล้วถูกหักออก', () => {
    const { plans } = make([{ attended: TAUGHT.slice(10), acts: HELD, homework: [8, 6, 0, 0, 0, 0] }]);
    expect(plans[0]).toMatchObject({ level: 'start', needHours: 6, homeworkHours: 6 });
  });

  it('เหลือเวลาน้อยกว่าที่ต้องทำการบ้าน: เร่งด่วน', () => {
    const { a } = make([{ attended: TAUGHT.slice(10), acts: HELD }]);
    const p = buildPlan(a.rows[0], a, '2027-01-05');
    expect(p).toMatchObject({ level: 'urgent', homeworkHours: 20, daysLeft: 26, slackDays: 6 });
  });

  it('ขาด 30 หัวข้อ: การบ้านเต็มเพดาน 50 ชม. แล้วต้องเรียนเสริมอีก 5 หัวข้อ', () => {
    const { plans } = make([{ attended: TAUGHT.slice(30), acts: HELD }]);
    expect(plans[0]).toMatchObject({ level: 'extra', needHours: 60, homeworkHours: 50, extraTopics: 5, shortHours: 0 });
    expect(plans[0].warnings.join(' ')).toContain('75%');
  });

  it('ขาดเกินกว่าที่ชดเชยได้: เสี่ยงไม่จบ และแนะนำเรื่องโอนผลการเรียน', () => {
    const { plans } = make([{ attended: TAUGHT.slice(0, 15), acts: ['orientation'] }]);
    expect(plans[0].level).toBe('risk');
    expect(plans[0].homeworkHours).toBe(50);
    expect(plans[0].extraTopics).toBe(25);
    expect(plans[0].shortHours).toBeGreaterThan(0);
    expect(plans[0].steps.join(' ')).toContain('โอนผลการเรียน');
  });

  it('วันที่เหลือน้อยกว่าเพดานการบ้าน: การบ้านทำได้เท่าจำนวนวัน ที่เหลือต้องเรียนเสริม', () => {
    const { a } = make([{ attended: TAUGHT.slice(20), acts: HELD }]);
    const p = buildPlan(a.rows[0], a, '2027-01-11');
    expect(p.daysLeft).toBe(20);
    expect(p).toMatchObject({ level: 'extra', needHours: 40, homeworkHours: 20, extraTopics: 10 });
  });

  it('ไม่มีตารางสอน: ยังบอกจำนวนที่ต้องชดเชย แต่ไม่มีกำหนดวัน จนกว่าจะกรอกวันสุดท้ายของหลักสูตร', () => {
    const students = [{ attended: TAUGHT.slice(10), acts: HELD }, { attended: TAUGHT, acts: HELD }];
    const none = make(students, { courseId: 'vitan-online' });
    expect(courseEndDate(none.a)).toBeNull();
    expect(none.plans[0]).toMatchObject({ level: 'start', homeworkHours: 20, daysLeft: null, startBy: null });
    const withEnd = make(students, { courseId: 'vitan-online', endDate: '2026-12-31' });
    expect(withEnd.plans[0]).toMatchObject({ level: 'urgent', daysLeft: 22, startBy: '2026-12-11', slackDays: 2 });
  });

  it('มีสิทธิสอบแล้ว และจบหลักสูตรแล้ว', () => {
    const { plans } = make([{ attended: ALL_CODES, acts: ALL_ACTS }, { attended: ALL_CODES.slice(0, 60), acts: ALL_ACTS }], { asOf: '2027-02-01' });
    expect(plans[0]).toMatchObject({ level: 'done', honor: 'got' });
    expect(plans[1]).toMatchObject({ level: 'risk', homeworkHours: 0, extraTopics: 0, shortHours: 72 });
  });

  it('ผู้เรียนทบทวนไม่ต้องชดเชย และไม่อยู่ในกลุ่มที่ต้องตาม', () => {
    const { plans } = make([{ attended: TAUGHT.slice(30), acts: HELD }, { attended: TAUGHT.slice(30), acts: HELD }], { reviewIds: ['1'] });
    expect(plans[0]).toMatchObject({ level: 'review', needHours: 0, homeworkHours: 0, extraTopics: 0, honor: 'lost' });
    expect(plans[1].level).toBe('extra');
  });

  it('ข้อความถึงนักศึกษามีชื่อ ชั่วโมง หัวข้อที่ขาด ขั้นตอน และวันสำคัญ', () => {
    const { a, plans } = make([{ attended: TAUGHT.slice(10), acts: HELD }]);
    const msg = planMessage(a.rows[0], a, plans[0]);
    expect(msg).toContain('เรียน คุณคน1 สมมติ (รหัส 1)');
    expect(msg).toContain('จาก 200 ชม.');
    expect(msg).toContain('หัวข้อที่ยังไม่ได้เรียน 10 หัวข้อ: 1.1.00 จุดประสงค์ของการทำสมาธิ');
    expect(msg).toContain('จะยังขาดอีก 20 ชม.');
    expect(msg).toContain('เริ่มไม่เกิน จ. 11 ม.ค. 70');
    expect(msg).toContain('วันสุดท้ายของหลักสูตร อา. 31 ม.ค. 70 · วันสอบ อา. 7 ก.พ. 70');
  });
});
