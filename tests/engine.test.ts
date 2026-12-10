import { describe, expect, it } from 'vitest';
import { analyzeBranch } from '../src/engine/analyze';
import { BOOK_SIZES, TOPICS } from '../src/engine/curriculum';
import { examRegisterRows, toCsv } from '../src/engine/exporter';
import { ImportError, parseWorkbook } from '../src/engine/format';
import { RULE_WP41, excelRound } from '../src/engine/rules';
import { generateSample, SAMPLE_SPECS } from '../src/engine/sample';
import type { BranchFile } from '../src/engine/types';
import { ALL_ACTS, ALL_CODES, fakeWorkbook, student } from './helpers';

const calc = (patch: Parameters<typeof student>[0]) => RULE_WP41.compute(student(patch), RULE_WP41);
const asFile = (p: Omit<BranchFile, 'id' | 'importedAt'>): BranchFile => ({ ...p, id: 't', importedAt: '2026-01-01T00:00:00Z' });

describe('หนังสือเรียน', () => {
  it('มี 96 หัวข้อ แบ่งเล่ม 30 / 37 / 29 และหัวข้อ LIVE 3 หัวข้อ', () => {
    expect(TOPICS).toHaveLength(96);
    expect(BOOK_SIZES).toEqual([30, 37, 29]);
    expect(TOPICS.filter((t) => t.live).map((t) => t.code)).toEqual(['1.1.00', '2.1.01', '3.1.01']);
    expect(new Set(ALL_CODES).size).toBe(96);
  });
  it('คะแนนเต็มของกติกา wp41 เท่ากับ 100', () => expect(RULE_WP41.maxPoints).toBe(100));
});

describe('กติกา wp41 ตามสูตรในแบบฟอร์ม 4.1', () => {
  it('เรียนครบทุกหัวข้อและกิจกรรม ได้ 100 คะแนน 200 ชม. มีสิทธิสอบและได้ใบขยัน', () => {
    const r = calc({ attended: ALL_CODES, activities: ALL_ACTS });
    expect(r.points).toBe(100);
    expect(r.totalHours).toBe(200);
    expect(r.examEligible).toBe(true);
    expect(r.honor).toBe(true);
    expect(r.missing).toEqual([]);
    expect(r.flags).toEqual([]);
  });

  it('กิจกรรมสัมพันธ์ครั้งที่ 1 และ 2 นับครั้งละ 0.5', () => {
    expect(calc({ activities: ['rel1'] }).activityPoints).toBe(0.5);
    expect(calc({ activities: ['rel1', 'rel2', 'orientation'] }).activityPoints).toBe(2);
  });

  it('ขาด 20 หัวข้อ ชดเชยด้วยการบ้าน 40 ชม. แล้วมีสิทธิสอบ แต่ไม่ได้ใบขยัน', () => {
    const r = calc({ attended: ALL_CODES.slice(20), activities: ALL_ACTS, homework: [10, 10, 10, 10, 0, 0] });
    expect(r.points).toBe(80);
    expect(r.studyHours).toBe(160);
    expect(r.totalHours).toBe(200);
    expect(r.examEligible).toBe(true);
    expect(r.honor).toBe(false);
  });

  it('การบ้านนับได้ไม่เกิน 50 ชม. จึงขาดเกิน 25 คะแนนไม่มีสิทธิสอบ', () => {
    const r = calc({ attended: ALL_CODES.slice(26), activities: ALL_ACTS, homework: [30, 30, 30, 0, 0, 0] });
    expect(r.points).toBe(74);
    expect(r.totalHours).toBe(198);
    expect(r.examEligible).toBe(false);
    expect(r.flags.map((f) => f.code)).toContain('homeworkCapped');
  });

  it('เรียนต่างสาขา + เรียนเสริม นับรวมกันไม่เกิน 25 โดยนับต่างสาขาก่อน', () => {
    const r = calc({ attended: ALL_CODES.slice(0, 50), otherBranch: [10, 10, 0, 0, 0, 0], extra: [10, 10, 0, 0, 0, 0] });
    expect(r.otherCounted).toBe(20);
    expect(r.extraCounted).toBe(5);
    expect(r.points).toBe(75);
    const over = calc({ otherBranch: [30, 0, 0, 0, 0, 0], extra: [9, 0, 0, 0, 0, 0] });
    expect(over.otherCounted).toBe(25);
    expect(over.extraCounted).toBe(0);
  });

  it('Hybrid นับไม่เกิน 20 และไม่ทำให้คะแนนรวมเกิน 100', () => {
    expect(calc({ hybrid: [15, 15, 0, 0, 0, 0] }).hybridCounted).toBe(20);
    const r = calc({ attended: ALL_CODES.slice(0, 90), hybrid: [15, 0, 0, 0, 0, 0] });
    expect(r.hybridCounted).toBe(10);
    expect(r.points).toBe(100);
  });

  it('ใบขยันนับคะแนนที่สาขา + เรียนต่างสาขา ไม่นับเรียนเสริม Hybrid การบ้าน และโอนหน่วย', () => {
    const base = { attended: ALL_CODES.slice(6), activities: ALL_ACTS }; // 94 คะแนนที่สาขา
    expect(calc(base).honor).toBe(false);
    expect(calc({ ...base, otherBranch: [1, 0, 0, 0, 0, 0] }).honor).toBe(true);
    expect(calc({ ...base, extra: [6, 0, 0, 0, 0, 0] }).honor).toBe(false);
    expect(calc({ ...base, hybrid: [6, 0, 0, 0, 0, 0] }).honor).toBe(false);
    expect(calc({ ...base, transferTopics: 6 }).honor).toBe(false);
    expect(calc({ ...base, homework: [50, 0, 0, 0, 0, 0] }).honor).toBe(false);
  });

  it('เรียนเสริมเกินจนคะแนนรวมเกิน 100: ตัดที่ 100 ใบขยันยังคิดจากคะแนนที่สาขา และไม่ขึ้นหมายเหตุ Hybrid ถ้าไม่มี Hybrid', () => {
    // ขาด 5 หัวข้อ เข้ากิจกรรมครบ = 95 คะแนนที่สาขา แล้วเรียนเสริม 12 หัวข้อ
    const r = calc({ attended: ALL_CODES.filter((c) => !['2.1.09', '2.1.10', '2.1.11', '2.1.12', '2.1.13'].includes(c)), activities: ALL_ACTS, extra: [0, 1, 3, 4, 3, 1] });
    expect(r.homePoints).toBe(95);
    expect(r.points).toBe(100);
    expect(r.totalHours).toBe(200);
    expect(r.honorPoints).toBe(95);
    expect(r.honor).toBe(true);
    expect(r.flags.map((f) => f.code)).toEqual(['extraOver']);
    // ขาด 6 หัวข้อ = 94 คะแนนที่สาขา เรียนเสริมไม่ช่วยเรื่องใบขยัน
    expect(calc({ attended: ALL_CODES.slice(6), activities: ALL_ACTS, extra: [8, 0, 0, 0, 0, 0] }).honor).toBe(false);
  });

  it('การบ้านปัดเป็นจำนวนเต็มแบบ Excel ROUND', () => {
    expect(excelRound(12.5)).toBe(13);
    expect(excelRound(12.4)).toBe(12);
    const r = calc({ attended: ALL_CODES, activities: ALL_ACTS.slice(1), homework: [0.5, 0.5, 0.5, 0, 0, 0] });
    expect(r.points).toBe(99);
    expect(r.totalHours).toBe(200); // 198 + ROUND(1.5) = 200
  });

  it('ขึ้นธงเตือนตามคู่มือ: เรียนที่สาขาต่ำกว่า 50% และผู้โอนหน่วยได้ใบขยัน', () => {
    const low = calc({ attended: ALL_CODES.slice(0, 40), transferTopics: 60 });
    expect(low.examEligible).toBe(true);
    expect(low.flags.map((f) => f.code)).toContain('homeBelowMin');
    const honor = calc({ attended: ALL_CODES, activities: ALL_ACTS, transferTopics: 3 });
    expect(honor.honor).toBe(true);
    expect(honor.flags.map((f) => f.code)).toEqual(expect.arrayContaining(['honorWithTransfer', 'transferOver']));
  });

  it('แจ้งเมื่อผลในชีตสรุปของไฟล์ไม่ตรงกับที่คำนวณ', () => {
    const r = calc({ attended: ALL_CODES, activities: ALL_ACTS, sheet: { points: 100, hours: 200, exam: 'ไม่มีสิทธิ', honor: 'ได้' } });
    expect(r.flags.map((f) => f.code)).toContain('sheetMismatch');
    const ok = calc({ attended: ALL_CODES, activities: ALL_ACTS, sheet: { points: 100, hours: 200, exam: 'มีสิทธิ', honor: 'ได้' } });
    expect(ok.flags).toEqual([]);
  });
});

describe('ตัวอ่านแบบฟอร์ม 4.1', () => {
  const wb = () =>
    fakeWorkbook([
      { id: '567000901', first: 'หนึ่ง', attended: ALL_CODES, acts: ALL_ACTS },
      { id: '567000902', first: 'สอง', attended: ALL_CODES.slice(0, 40), acts: ['orientation'], transfer: 4, other: [1, 2, 0, 0, 0, 0], extra: [0, 3, 0, 0, 0, 0], hybrid: [2, 0, 0, 0, 0, 0], homework: [4, 5.5, 0, 0, 0, 0] },
    ]);

  it('อ่านรุ่น สาขา หลักสูตร เดือน และข้อมูลรายคน', () => {
    const f = parseWorkbook(wb(), 'x.xlsx');
    expect(f.gen).toBe('56');
    expect(f.branchCode).toBe('901');
    expect(f.branchName).toBe('สาขาตัวอย่าง');
    expect(f.courseId).toBe('kru-weekend');
    expect(f.months).toEqual(['ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.', 'ม.ค.', 'ก.พ.']);
    expect(f.students).toHaveLength(2);
    const [a, b] = f.students;
    expect(a.attended).toHaveLength(96);
    expect(a.activities).toEqual(ALL_ACTS);
    expect(b.attended).toEqual(ALL_CODES.slice(0, 40));
    expect(b.transferTopics).toBe(4);
    expect(b.otherBranch).toEqual([1, 2, 0, 0, 0, 0]);
    expect(b.extra).toEqual([0, 3, 0, 0, 0, 0]);
    expect(b.hybrid).toEqual([2, 0, 0, 0, 0, 0]);
    expect(b.homework).toEqual([4, 5.5, 0, 0, 0, 0]);
  });

  it('ไม่เก็บเบอร์โทร ที่อยู่ วันเกิด และโรคประจำตัว', () => {
    const text = JSON.stringify(parseWorkbook(wb(), 'x.xlsx'));
    expect(text).not.toContain('0800000000');
    expect(text).not.toContain('ลับ');
    expect(text).not.toContain('2530');
  });

  it('เดาหลักสูตรจากหัวตาราง และปฏิเสธไฟล์ที่ไม่ใช่แบบฟอร์มหรือแบบฟอร์มเปล่า', () => {
    expect(parseWorkbook(fakeWorkbook([{ id: '1', first: 'ก', attended: [] }], { course: 'วิทันตสาสมาธิ (Onsite)' }), 'x.xlsx').courseId).toBe('vitan-onsite');
    // ไฟล์ Excel ที่หัวตารางเขียนว่า Online: ตั้งเป็นระบบห้องเรียนและแจ้งเตือน
    const online = parseWorkbook(fakeWorkbook([{ id: '1', first: 'ก', attended: [] }], { course: 'วิทันตสาสมาธิ (Online)' }), 'x.xlsx');
    expect(online.courseId).toBe('vitan-onsite');
    expect(online.notes.join(' ')).toContain('เกณฑ์ออนไลน์');
    expect(() => parseWorkbook([{ sheet: 'Sheet1', data: [['a']] }], 'x.xlsx')).toThrow(ImportError);
    expect(() => parseWorkbook(fakeWorkbook([]), 'x.xlsx')).toThrow(/แบบฟอร์มเปล่า/);
  });
});

describe('นักศึกษาเรียนทบทวน', () => {
  const base = () =>
    asFile(
      parseWorkbook(
        fakeWorkbook([
          { id: '567000901', first: 'ทบทวน', attended: ALL_CODES.slice(1), acts: ALL_ACTS, homework: [2, 0, 0, 0, 0, 0] },
          { id: '567000902', first: 'ปกติ', attended: ALL_CODES.slice(1), acts: ALL_ACTS, homework: [2, 0, 0, 0, 0, 0] },
          { id: '', first: 'ไม่มีรหัส', attended: ALL_CODES, acts: ALL_ACTS },
        ]),
        'x.xlsx',
      ),
    );

  it('คนที่ระบุว่าเรียนทบทวนไม่ต้องสอบและไม่ได้ใบขยัน คะแนนและชั่วโมงไม่เปลี่ยน', () => {
    const plain = analyzeBranch(base());
    expect(plain.rows.map((r) => r.res.examEligible)).toEqual([true, true, true]);
    expect(plain.rows.map((r) => r.res.honor)).toEqual([true, true, true]);
    const a = analyzeBranch({ ...base(), reviewIds: ['567000901', 'name:ไม่มีรหัส สมมติ'] });
    expect(a.rows.map((r) => r.review)).toEqual([true, false, true]);
    expect(a.rows.map((r) => r.res.examEligible)).toEqual([false, true, false]);
    expect(a.rows.map((r) => r.res.honor)).toEqual([false, true, false]);
    expect(a.rows.map((r) => r.progress.status)).toEqual(['review', 'eligible', 'review']);
    expect(a.rows[0].res).toMatchObject({ formExam: true, formHonor: true, points: plain.rows[0].res.points, totalHours: plain.rows[0].res.totalHours });
    expect(a.rows[0].res.flags.map((f) => f.code)).toEqual(['review']);
    expect(a.totals).toMatchObject({ students: 3, eligible: 1, honor: 1, review: 2, notEligible: 0, atRisk: 0 });
    // รายชื่อผู้มีสิทธิสอบไม่มีผู้เรียนทบทวน
    expect(examRegisterRows(a).slice(1).map((r) => r[1])).toEqual(['567000902']);
  });

  it('ผู้เรียนทบทวนไม่ขึ้นธงต้องตรวจ แม้ผลในไฟล์จะต่างจากระบบ', () => {
    const f = base();
    f.students[0].sheet = { points: 99, hours: 198, exam: 'ไม่มีสิทธิ', honor: 'ได้' };
    expect(analyzeBranch(f).rows[0].res.flags.map((x) => x.code)).toContain('sheetMismatch');
    const a = analyzeBranch({ ...f, reviewIds: ['567000901'] });
    expect(a.rows[0].res.flags.map((x) => x.code)).toEqual(['review']);
    expect(a.totals.flagged).toBe(0);
  });
});

describe('สรุปรายสาขาและสถานะ ณ ตอนนี้', () => {
  it('ประมาณว่าสอนถึงไหนจากหัวข้อล่าสุดที่มีคนเข้าเรียน และจัดสถานะรายคน', () => {
    const taught = ALL_CODES.slice(0, 60);
    const f = parseWorkbook(
      fakeWorkbook([
        { id: '1', first: 'ครบ', attended: taught, acts: ['orientation', 'rel1'] },
        { id: '2', first: 'ขาดน้อย', attended: taught.slice(5), acts: ['orientation', 'rel1'] },
        { id: '3', first: 'ชดเชยแล้ว', attended: taught.slice(5), acts: ['orientation', 'rel1'], homework: [10, 0, 0, 0, 0, 0] },
        { id: '4', first: 'ขาดมาก', attended: taught.slice(0, 10), acts: [] },
      ]),
      'x.xlsx',
    );
    const a = analyzeBranch(asFile(f));
    expect(a.branch.taughtCodes).toHaveLength(60);
    expect(a.branch.heldActivities).toEqual(['orientation', 'rel1']);
    expect(a.branch.finished).toBe(false);
    expect(a.rows.map((r) => r.progress.status)).toEqual(['onTrack', 'makeup', 'onTrack', 'atRisk']);
    expect(a.rows[1].progress.gapHours).toBe(10);
    expect(a.rows[1].progress.behind).toEqual(taught.slice(0, 5));
    expect(a.totals).toMatchObject({ students: 4, eligible: 0, onTrack: 2, makeup: 1, atRisk: 1 });
  });

  it('เมื่อจบหลักสูตรแล้ว เหลือเพียงมีสิทธิสอบหรือไม่มีสิทธิสอบ', () => {
    const a = analyzeBranch(asFile(generateSample(SAMPLE_SPECS[0])));
    expect(a.branch.finished).toBe(true);
    expect(new Set(a.rows.map((r) => r.progress.status))).toEqual(new Set(['eligible', 'notEligible']));
    expect(a.totals.eligible + a.totals.notEligible).toBe(a.totals.students);
  });

  it('ข้อมูลตัวอย่างให้ผลเดิมทุกครั้ง', () => {
    expect(generateSample(SAMPLE_SPECS[1])).toEqual(generateSample(SAMPLE_SPECS[1]));
  });

  it('ทะเบียนสอบมีเฉพาะผู้มีสิทธิสอบ ชื่ออังกฤษเป็นตัวพิมพ์ใหญ่', () => {
    const a = analyzeBranch(asFile(generateSample(SAMPLE_SPECS[0])));
    const rows = examRegisterRows(a);
    expect(rows).toHaveLength(a.totals.eligible + 1);
    expect(rows[1][0]).toBe('001');
    expect(String(rows[1][6])).toMatch(/^SAMPLE\d+$/);
    expect(rows.slice(1).filter((r) => r[8] === 'ได้')).toHaveLength(a.rows.filter((r) => r.res.examEligible && r.res.honor).length);
    expect(toCsv([['a,b', 'c"d']])).toBe('﻿"a,b","c""d"\r\n');
  });
});
