import { describe, expect, it } from 'vitest';
import { analyzeOnline, closedThrough, isOnlineReport, onlineMessage, parseOnlineReport, type OnlineFile } from '../src/engine/online';

/** ตารางรายงานกลุ่มแบบย่อ: 6 วันเรียน + เรียนเสริม 1 + วันหยุด 1 + บันทึกบทท้าย (ข้อมูลสมมติ) */
const DAYS: [flag: number, label: string, date: string][] = [
  [1, 'ปฐมนิเทศ', '01/11'],
  [1, 'จุดประสงค์ของการทำสมาธิ', '02/11'],
  [1, '1.1.01 อิริยาบถ ยืน-เดิน-นั่ง-นอน', '03/11'],
  [1, 'หยุดเสาร์ (เรียนเสริม) \n จุดประสงค์ของการทำสมาธิ', '07/11'],
  [2, 'หยุดอาทิตย์', '08/11'],
  [1, '1.1.02 อาการ-กิริยา', '09/11'],
  [1, '1.1.03 สถานที่-บริเวณ', '10/11'],
  [1, 'บันทึกบทท้าย เทอม 1', '11/11'],
  [1, 'สอบข้อเขียน / สอบปฏิบัติ', '20/11'],
];
type S = { seq: string; name: string; learn: number[]; hw: number[] };
function sheets(students: S[], asOf = '11/10/2026 13:00:00') {
  const lessons = (s: S) => s.learn.reduce((sum, v, i) => sum + (/เรียนเสริม/.test(DAYS[i][1]) ? 0 : v), 0);
  const extra = (s: S) => s.learn.reduce((sum, v, i) => sum + (/เรียนเสริม/.test(DAYS[i][1]) ? v : 0), 0);
  return [
    {
      sheet: 'การเรียน_เรียนเสริม',
      data: [
        ['', '', '', '', '', '', '', ...DAYS.map((d) => d[0])],
        ['ข้อมูล ณ', asOf, '', 'เทอม 1', 'เทอม 1', 'เทอม 2', 'เทอม 2', ...DAYS.map((d) => d[1])],
        ['ลำดับ', 'ชื่อ สกุล', 'กลุ่ม', 'รวมบทเรียน', 'รวมเรียนเสริม', 'รวมบทเรียน', 'รวมเรียนเสริม', ...DAYS.map((d) => d[2])],
        ...students.map((s) => [s.seq, s.name, 'G9', lessons(s), extra(s), 0, 0, ...s.learn]),
      ],
    },
    {
      sheet: 'การบ้าน',
      data: [
        ['', '', '', '', '', ...DAYS.map((d) => d[0])],
        ['ข้อมูล ณ', asOf, '', 'เทอม 1', 'เทอม 2', ...DAYS.map((d) => d[1])],
        ['ลำดับ', 'ชื่อ สกุล', 'กลุ่ม', 'คะแนนการบ้าน', 'คะแนนการบ้าน', ...DAYS.map((d) => d[2])],
        ...students.map((s) => [s.seq, s.name, 'G9', s.hw.reduce((a, b) => a + b, 0) / 2, 0, ...s.hw]),
      ],
    },
  ];
}
const file = (students: S[], asOf?: string): OnlineFile => ({ ...parseOnlineReport(sheets(students, asOf), 'รายงาน สาขา 999 กลุ่ม 9.xlsx'), id: 't', importedAt: '' });
const Z = [0, 0, 0, 0, 0, 0, 0, 0, 0];

describe('ไฟล์รายงานกลุ่มของหลักสูตรออนไลน์', () => {
  it('รู้จักไฟล์ และอ่านวัน ประเภท คะแนน และปีได้', () => {
    expect(isOnlineReport(sheets([]))).toBe(true);
    expect(isOnlineReport([{ sheet: 'ข้อมูลนักศึกษา', data: [] }])).toBe(false);
    const f = file([{ seq: '01', name: 'สมมติ หนึ่ง', learn: Z, hw: Z }]);
    expect(f.asOf).toBe('2026-11-10T13:00');
    expect(f.branchCode).toBe('999');
    expect(f.group).toBe('G9');
    expect(f.days.map((d) => d.kind)).toEqual(['activity', 'lesson', 'lesson', 'extra', 'off', 'lesson', 'lesson', 'activity', 'exam']);
    expect(f.days.map((d) => d.points)).toEqual([0.5, 1, 1, 1, 0, 1, 1, 0.5, 0]);
    expect(f.days[1].code).toBe('1.1.00');
    expect(f.days[0].date).toBe('2026-11-01');
    expect(f.days.every((d) => d.term === 1)).toBe(true);
  });

  it('ปีของหัวคอลัมน์ข้ามปีได้ เมื่อดึงข้อมูลหลังปีใหม่', () => {
    const f = file([{ seq: '01', name: 'ก', learn: Z, hw: Z }], '1/5/2027 10:00:00');
    expect(f.days[0].date).toBe('2026-11-01');
  });

  it('ปิดรับบันทึกของวันก่อนหน้าเมื่อเลย 09:00', () => {
    expect(closedThrough('2026-12-15T13:54')).toBe('2026-12-14');
    expect(closedThrough('2026-12-15T08:30')).toBe('2026-12-13');
  });

  it('คิดคะแนนเทอม: บทเรียน + เรียนเสริม + การบ้าน 2 ครั้งต่อ 1 คะแนน และยอดตรงกับชีต', () => {
    const a = analyzeOnline(file([{ seq: '01', name: 'ก', learn: [0.5, 1, 0, 1, 0, 1, 0, 0, 0], hw: [0, 1, 1, 2, 2, 1, 0, 0, 0] }]));
    const r = a.rows[0].current;
    expect(a.currentTerm).toBe(1);
    expect(a.terms[0]).toMatchObject({ heldPoints: 3.5, maxPoints: 5, deadline: '2026-11-11', finished: false });
    expect(r).toMatchObject({ lessonPoints: 2.5, topicCount: 2, extraRaw: 1, extraCounted: 1, homeworkSessions: 7, homeworkPoints: 3.5, total: 7 });
    // 1.1.01 (3/11) จัดไปแล้วแต่ไม่ได้บันทึก ส่วน 10/11 และ 11/11 ยังไม่ปิดรับ
    expect(r.missed.map((d) => d.code)).toEqual(['1.1.01']);
    expect(r.remainingPoints).toBe(1.5);
    expect(r.projected).toBe(8.5);
    expect(r.sheetMismatch).toBe(false);
    // วันนี้ (10/11) กับพรุ่งนี้ (11/11) เป็นวันธรรมดา ทำการบ้านได้วันละ 1 ครั้ง = 1 คะแนน
    expect(r.homeworkRoom).toBe(1);
  });

  it('ยอดในชีตไม่ตรงกับตารางรายวัน ขึ้นธงไม่ตรงชีต', () => {
    const sh = sheets([{ seq: '01', name: 'ก', learn: [0.5, 1, 1, 0, 0, 1, 0, 0, 0], hw: Z }]);
    sh[0].data[3][3] = 9;
    const a = analyzeOnline({ ...parseOnlineReport(sh, 'x.xlsx'), id: 't', importedAt: '' });
    expect(a.totals.mismatch).toBe(1);
  });

  it('เทอมปิดแล้วและไม่ถึงเกณฑ์ = ไม่ถึง 50', () => {
    const a = analyzeOnline(file([{ seq: '01', name: 'ก', learn: [0.5, 1, 1, 1, 0, 1, 1, 0.5, 0], hw: Z }], '11/25/2026 10:00:00'));
    expect(a.terms[0].finished).toBe(true);
    expect(a.rows[0].current.status).toBe('notEligible');
    expect(onlineMessage(a.rows[0], a.terms[0])).toContain('ติดต่อพี่เลี้ยง');
  });
});

/** ตารางเต็มเทอม: 48 หัวข้อ + กิจกรรม 4 ครั้ง + เรียนเสริม ใช้ตรวจสถานะกับเกณฑ์ 50 คะแนน */
describe('สถานะเทียบเกณฑ์ 50 คะแนน', () => {
  const base = (): OnlineFile => {
    const days: OnlineFile['days'] = [];
    let n = 0;
    const add = (kind: OnlineFile['days'][number]['kind'], points: number, label: string, code?: string) => {
      const d = new Date(Date.UTC(2026, 10, 1) + n++ * 86400000).toISOString().slice(0, 10);
      days.push({ date: d, term: 1, kind, label, points, holiday: kind === 'extra', ...(code ? { code } : {}) });
    };
    add('activity', 0.5, 'ปฐมนิเทศ');
    for (let i = 0; i < 48; i++) {
      add('lesson', 1, `หัวข้อ ${i + 1}`, 'x');
      if (i % 6 === 5) add('extra', 1, 'เรียนเสริม', 'x');
    }
    add('activity', 0.5, 'กิจกรรมสัมพันธ์');
    add('activity', 0.5, 'การแสดงความรู้สึก');
    add('activity', 0.5, 'บันทึกบทท้าย เทอม 1');
    return { id: 't', gen: '', branchCode: '', group: 'G9', fileName: 'x', importedAt: '', asOf: '', days, students: [], notes: [] };
  };
  const run = (asOfDay: number, attend: (i: number) => boolean, hwPerDay = 0) => {
    const f = base();
    f.asOf = `${f.days[asOfDay].date}T12:00`;
    f.students = [{ seq: '01', name: 'ก', group: 'G9', learn: f.days.map((d, i) => (i < asOfDay && d.kind !== 'extra' && attend(i) ? d.points : 0)), homework: f.days.map((_, i) => (i < asOfDay ? hwPerDay : 0)) }];
    const a = analyzeOnline(f);
    return { a, r: a.rows[0].current };
  };

  it('เข้าเรียนครบทุกวัน = เข้าเรียนครบก็ถึง และครบ 50 เมื่อจบเทอม', () => {
    expect(run(30, () => true).r).toMatchObject({ status: 'safe', need: 0, projected: 50 });
    const end = run(base().days.length - 1, () => true);
    expect(end.a.terms[0].maxPoints).toBe(50);
  });

  it('ขาดเรียนไม่มาก ชดเชยด้วยการบ้านได้ทัน = ต้องชดเชย พร้อมวันเริ่มช้าสุด', () => {
    const { r, a } = run(20, (i) => i > 5);
    expect(r.status).toBe('makeup');
    expect(r.need).toBeGreaterThan(0);
    expect(r.need).toBeLessThanOrEqual(r.homeworkRoom);
    expect(r.startBy! > a.today).toBe(true);
    expect(onlineMessage(a.rows[0], a.terms[0])).toContain('ชดเชยด้วยการบ้าน');
  });

  it('ขาดมากจนการบ้านและเรียนเสริมที่เหลือไม่พอ = เสี่ยง และขึ้นติดตามใกล้ชิดเมื่อบทเรียนต่ำกว่า 38', () => {
    const { r } = run(50, () => false);
    expect(r.status).toBe('risk');
    expect(r.watch).toBe(true);
  });

  it('การบ้านพาให้ครบ 50 ก่อนจบเทอมได้ = ครบ 50 แล้ว', () => {
    const { r } = run(45, () => true, 1);
    expect(r.total).toBeGreaterThanOrEqual(50);
    expect(r.status).toBe('eligible');
  });

  it('เรียนเสริมนับได้ไม่เกิน 12 หัวข้อต่อเทอม', () => {
    const f = base();
    for (let i = 0; i < 10; i++) f.days.push({ date: `2027-02-${String(i + 1).padStart(2, '0')}`, term: 1, kind: 'extra', label: 'เรียนเสริม', points: 1, holiday: true });
    f.asOf = '2027-03-01T12:00';
    f.students = [{ seq: '01', name: 'ก', group: 'G9', learn: f.days.map((d) => (d.kind === 'extra' ? 1 : 0)), homework: f.days.map(() => 0) }];
    const r = analyzeOnline(f).rows[0].current;
    expect(r.extraRaw).toBe(18);
    expect(r.extraCounted).toBe(12);
  });
});
