import { getCourse } from './courses';
import { TOPICS, TOPIC_INDEX } from './curriculum';
import { getRule, type RuleSet } from './rules';
import { findSchedule, type Schedule } from './schedules';
import type { BranchFile, BranchProgress, Progress, StudentRecord, StudentResult } from './types';

export interface StudentRow {
  rec: StudentRecord;
  res: StudentResult;
  progress: Progress;
  /** สาขาระบุว่าเรียนทบทวน */
  review: boolean;
}

/** ตัวระบุนักศึกษาที่คงเดิมเมื่อนำเข้าไฟล์ใหม่: ใช้รหัสนักศึกษา ถ้าไม่มีใช้ชื่อ */
export const studentKey = (rec: StudentRecord) => rec.studentId.trim() || `name:${rec.firstTH.trim()} ${rec.lastTH.trim()}`;

/**
 * นักศึกษาเรียนทบทวน (เคยเรียนหลักสูตรนี้ในรุ่นก่อน) ไม่ได้ใบขยัน
 * แบบฟอร์มไม่มีช่องระบุ สาขาจึงต้องระบุเองในระบบ ผลอื่น (คะแนน ชั่วโมง สิทธิสอบ) ไม่เปลี่ยน
 */
export function applyReview(res: StudentResult, rec: StudentRecord): StudentResult {
  const sheetExam = rec.sheet?.exam == null ? null : rec.sheet.exam.trim() === 'มีสิทธิ';
  const flags = res.flags.filter((f) => f.code !== 'honorWithTransfer' && !(f.code === 'sheetMismatch' && (sheetExam === null || sheetExam === res.examEligible)));
  flags.push({ code: 'review', level: 'info', text: res.formHonor ? 'เรียนทบทวน: สาขาระบุว่าไม่ได้ใบขยัน (ตามสูตรของแบบฟอร์มจะขึ้นว่าได้)' : 'เรียนทบทวน' });
  return { ...res, honor: false, flags };
}

export interface BranchAnalysis {
  file: BranchFile;
  rule: RuleSet;
  schedule: Schedule | null;
  branch: BranchProgress;
  rows: StudentRow[];
  totals: {
    students: number;
    eligible: number;
    honor: number;
    honorPossible: number;
    review: number;
    onTrack: number;
    makeup: number;
    atRisk: number;
    notEligible: number;
    flagged: number;
    avgPoints: number;
    homeworkHours: number;
  };
}

/**
 * สาขาสอนถึงไหนแล้ว
 * - มีตารางสอนของรุ่นและรู้วันที่ของข้อมูล: นับหัวข้อและกิจกรรมตามตารางจนถึงวันนั้น
 * - ทุกกรณี: หัวข้อที่มีนักศึกษาอย่างน้อย 1 คนเข้าเรียน และทุกหัวข้อที่อยู่ก่อนหน้า ถือว่าสอนแล้ว (กันกรณีสาขาสอนล้ำตาราง)
 */
export function branchProgress(file: BranchFile, rule: RuleSet, schedule: Schedule | null = null): BranchProgress {
  let last = -1;
  const held = new Set<string>();
  for (const s of file.students) {
    for (const c of s.attended) last = Math.max(last, TOPIC_INDEX.get(c) ?? -1);
    for (const a of s.activities) held.add(a);
  }
  const useSchedule = !!schedule && !!file.asOf;
  const topicDates: Record<string, string> = {};
  if (useSchedule) {
    for (const e of schedule.events) {
      for (const c of e.topics ?? []) topicDates[c] = e.date;
      if (e.date > file.asOf!) continue;
      for (const c of e.topics ?? []) last = Math.max(last, TOPIC_INDEX.get(c) ?? -1);
      if (e.activity) held.add(e.activity);
    }
  }
  const taughtCodes = TOPICS.slice(0, last + 1).map((t) => t.code);
  const heldActivities = rule.activities.filter((a) => held.has(a.key)).map((a) => a.key);
  return {
    taughtCodes,
    heldActivities,
    finished: taughtCodes.length === TOPICS.length && heldActivities.length === rule.activities.length,
    source: useSchedule ? 'schedule' : 'data',
    ...(useSchedule ? { scheduleId: schedule.id, asOf: file.asOf, topicDates } : {}),
  };
}

/** สถานะ ณ ตอนนี้เทียบกับสิ่งที่สาขาสอนไปแล้ว เป็นค่าประมาณ ไม่ใช่ผลตามแบบฟอร์ม */
export function studentProgress(rec: StudentRecord, res: StudentResult, branch: BranchProgress, rule: RuleSet): Progress {
  const attended = new Set(rec.attended);
  const behind = branch.taughtCodes.filter((c) => !attended.has(c));
  const heldPoints = rule.activities.filter((a) => branch.heldActivities.includes(a.key)).reduce((s, a) => s + a.points, 0);
  const expectedHours = Math.min(rule.requiredHours, (branch.taughtCodes.length + heldPoints) * rule.hoursPerPoint);
  const have = Math.min(rule.requiredHours, res.studyHours + Math.max(res.homeworkCounted, 0));
  const gapHours = Math.max(0, expectedHours - have);
  const homeworkRoom = Math.max(0, rule.homeworkCapHours - Math.min(rule.homeworkCapHours, res.homeworkRaw));
  const crossRoom = Math.max(0, rule.crossBranchCap - res.otherCounted - res.extraCounted) * rule.hoursPerPoint;
  const makeupRoomHours = homeworkRoom + crossRoom;
  let status: Progress['status'];
  if (res.examEligible) status = 'eligible';
  else if (branch.finished) status = 'notEligible';
  else if (gapHours === 0) status = 'onTrack';
  else if (gapHours <= makeupRoomHours) status = 'makeup';
  else status = 'atRisk';
  const remaining = TOPICS.length - branch.taughtCodes.length + rule.activities.reduce((s, a) => s + a.points, 0) - heldPoints;
  const honorPossible = res.honorPoints + remaining >= rule.honorMinPoints;
  return { status, behind, expectedHours, gapHours, makeupRoomHours, honorPossible };
}

export function analyzeBranch(file: BranchFile): BranchAnalysis {
  const rule = getRule(getCourse(file.courseId).ruleId);
  const schedule = file.isSample ? null : findSchedule(file.gen, file.courseId);
  const branch = branchProgress(file, rule, schedule);
  const reviewSet = new Set(file.reviewIds ?? []);
  const rows = file.students.map((rec): StudentRow => {
    const review = reviewSet.has(studentKey(rec));
    const computed = rule.compute(rec, rule);
    const res = review ? applyReview(computed, rec) : computed;
    const progress = studentProgress(rec, res, branch, rule);
    return { rec, res, progress: review ? { ...progress, honorPossible: false } : progress, review };
  });
  const count = (f: (r: StudentRow) => boolean) => rows.filter(f).length;
  const n = rows.length;
  return {
    file,
    rule,
    schedule,
    branch,
    rows,
    totals: {
      students: n,
      eligible: count((r) => r.res.examEligible),
      honor: count((r) => r.res.honor),
      honorPossible: count((r) => r.progress.honorPossible),
      review: count((r) => r.review),
      onTrack: count((r) => r.progress.status === 'onTrack'),
      makeup: count((r) => r.progress.status === 'makeup'),
      atRisk: count((r) => r.progress.status === 'atRisk'),
      notEligible: count((r) => r.progress.status === 'notEligible'),
      flagged: count((r) => r.res.flags.some((f) => f.level === 'warn')),
      avgPoints: n ? rows.reduce((s, r) => s + r.res.points, 0) / n : 0,
      homeworkHours: rows.reduce((s, r) => s + r.res.homeworkRaw, 0),
    },
  };
}

export const genSortKey = (gen: string) => {
  const m = gen.match(/\d+/);
  return m ? Number(m[0]) : Number.MAX_SAFE_INTEGER;
};

export const fullNameTH = (r: StudentRecord) => `${r.titleTH}${r.firstTH} ${r.lastTH}`.trim();
export const fullNameEN = (r: StudentRecord) => [r.titleEN, r.firstEN, r.lastEN].filter(Boolean).join(' ');
