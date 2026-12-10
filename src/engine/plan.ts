import { type BranchAnalysis, fullNameTH, type StudentRow } from './analyze';
import { TOPIC_BY_CODE, TOPICS } from './curriculum';
import { thaiDate } from './schedules';

/**
 * ระดับความเร่งด่วนของแผนให้จบหลักสูตร
 * done = มีสิทธิสอบแล้ว, safe = เข้าเรียนที่เหลือครบก็พอ, start = ต้องทำการบ้านเพิ่ม ยังมีเวลา,
 * urgent = ต้องเริ่มการบ้านเร็ว ๆ นี้, extra = การบ้านอย่างเดียวไม่พอ ต้องเรียนเสริมด้วย, risk = ชดเชยเต็มที่แล้วยังไม่ถึง
 */
export type PlanLevel = 'risk' | 'extra' | 'urgent' | 'start' | 'safe' | 'done' | 'review';
export const PLAN_ORDER: PlanLevel[] = ['risk', 'extra', 'urgent', 'start', 'safe', 'done', 'review'];

export interface GradPlan {
  level: PlanLevel;
  /** ชั่วโมงที่มีตอนนี้ */
  haveHours: number;
  /** ชั่วโมงที่ยังขาด ถ้าเข้าเรียนและร่วมกิจกรรมที่เหลือครบโดยไม่ชดเชยเพิ่ม */
  needHours: number;
  /** การบ้านที่ควรทำเพิ่ม (ชม.) */
  homeworkHours: number;
  /** เรียนเสริมที่ต้องไปเรียนเพิ่ม (หัวข้อ) */
  extraTopics: number;
  /** ชั่วโมงที่ยังขาดแม้ชดเชยเต็มที่แล้ว */
  shortHours: number;
  /** จำนวนวันถึงวันสุดท้ายของหลักสูตร (null = ไม่ทราบวัน) */
  daysLeft: number | null;
  /** ต้องเริ่มทำการบ้านวันละ 1 ชม. ไม่เกินวันนี้ */
  startBy: string | null;
  /** วันที่เหลือเผื่อไว้ก่อนถึง startBy */
  slackDays: number | null;
  endDate: string | null;
  honor: 'got' | 'possible' | 'lost';
  /** ยังขาดได้อีกกี่คะแนนโดยยังได้ใบขยัน */
  honorSpare: number;
  behind: string[];
  steps: string[];
  warnings: string[];
}

const DAY = 86400000;
const utc = (s: string) => new Date(`${s}T00:00:00Z`).getTime();
const addDays = (s: string, n: number) => new Date(utc(s) + n * DAY).toISOString().slice(0, 10);
const n1 = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1));

/** วันก่อนวันนี้กี่วันถือว่าเร่งด่วน */
export const URGENT_SLACK_DAYS = 14;

/** วันสุดท้ายของหลักสูตร: จากตารางสอนของรุ่น ถ้าไม่มีใช้ค่าที่ผู้ใช้กรอกให้ไฟล์ */
export function courseEndDate(a: BranchAnalysis): string | null {
  return a.schedule?.events.at(-1)?.date ?? a.file.endDate ?? null;
}

/**
 * แผนให้จบของนักศึกษา 1 คน ตามกติกาของหลักสูตรและคู่มือ:
 * การบ้านทำได้วันละ 1 ชม. นับรวมไม่เกินเพดาน, เรียนเสริม/เรียนต่างสาขานับรวมกันไม่เกินเพดาน, คะแนนรวมไม่เกินคะแนนเต็ม
 */
export function buildPlan(row: StudentRow, a: BranchAnalysis, today: string): GradPlan {
  const { res, progress } = row;
  const rule = a.rule;
  const endDate = courseEndDate(a);
  if (row.review) {
    // ผู้เรียนทบทวนไม่ต้องสอบ จึงไม่มีอะไรต้องชดเชย
    return {
      level: 'review', haveHours: res.totalHours, needHours: 0, homeworkHours: 0, extraTopics: 0, shortHours: 0, daysLeft: null, startBy: null, slackDays: null, endDate,
      honor: 'lost', honorSpare: 0, behind: progress.behind, steps: ['เรียนทบทวน: ไม่ต้องสอบและไม่ได้ใบขยัน จึงไม่ต้องชดเชยเวลาเรียน'], warnings: [],
    };
  }
  const finished = a.branch.finished;
  const heldPoints = rule.activities.filter((x) => a.branch.heldActivities.includes(x.key)).reduce((s, x) => s + x.points, 0);
  const totalActPoints = rule.activities.reduce((s, x) => s + x.points, 0);
  const remainingPoints = finished ? 0 : TOPICS.length - a.branch.taughtCodes.length + totalActPoints - heldPoints;

  const projectedPoints = Math.min(rule.maxPoints, res.points + remainingPoints);
  const homeworkNow = Math.min(rule.homeworkCapHours, Math.round(res.homeworkRaw));
  const haveHours = res.totalHours;
  const needHours = res.examEligible ? 0 : Math.max(0, rule.requiredHours - projectedPoints * rule.hoursPerPoint - homeworkNow);

  const daysLeft = endDate && !finished ? Math.max(0, Math.round((utc(endDate) - utc(today)) / DAY)) : null;
  const homeworkRoom = rule.homeworkCapHours - homeworkNow;
  // การบ้านทำได้วันละ 1 ชม. จึงทำได้ไม่เกินจำนวนวันที่เหลือ
  const homeworkPossible = finished ? 0 : Math.min(homeworkRoom, daysLeft ?? homeworkRoom);
  const homeworkHours = Math.min(needHours, homeworkPossible);
  const rest = needHours - homeworkHours;
  const extraRoom = finished ? 0 : Math.max(0, Math.min(rule.crossBranchCap - res.otherCounted - res.extraCounted, rule.maxPoints - projectedPoints));
  const extraWanted = Math.ceil(rest / rule.hoursPerPoint);
  const extraTopics = Math.min(extraWanted, extraRoom);
  const shortHours = Math.max(0, rest - extraTopics * rule.hoursPerPoint);

  const startBy = endDate && homeworkHours > 0 ? addDays(endDate, -homeworkHours) : null;
  const slackDays = daysLeft !== null && homeworkHours > 0 ? daysLeft - homeworkHours : null;

  let level: PlanLevel;
  if (res.examEligible) level = 'done';
  else if (shortHours > 0) level = 'risk';
  else if (needHours === 0) level = 'safe';
  else if (extraTopics > 0) level = 'extra';
  else if (slackDays !== null && slackDays <= URGENT_SLACK_DAYS) level = 'urgent';
  else level = 'start';

  const honorProjected = res.honorPoints + remainingPoints;
  const honor: GradPlan['honor'] = res.honor ? 'got' : honorProjected >= rule.honorMinPoints && !finished ? 'possible' : 'lost';
  const honorSpare = honor === 'possible' ? honorProjected - rule.honorMinPoints : 0;

  const steps: string[] = [];
  const warnings: string[] = [];
  if (level === 'done') {
    steps.push('ชั่วโมงครบแล้ว เข้าเรียนที่เหลือตามปกติ');
  } else {
    if (!finished) steps.push('เข้าเรียนและร่วมกิจกรรมที่เหลือให้ครบทุกครั้ง');
    if (homeworkHours > 0) {
      const when = startBy ? ` เริ่มไม่เกิน ${thaiDate(startBy, true)}` : '';
      steps.push(`ทำการบ้านเพิ่ม ${n1(homeworkHours)} ชม. (เดินจงกรม 30 นาที + นั่งสมาธิ 30 นาที วันละ 1 ชม.)${when} แล้วส่งใบบันทึกการบ้านให้สาขา`);
    }
    if (extraTopics > 0) steps.push(`เรียนเสริมที่สาขาอื่นอีก ${extraTopics} หัวข้อ (เรียนหัวข้อใดก็ได้) และนำใบรับรองการเรียนเสริมมาส่งสาขา`);
    if (shortHours > 0) {
      steps.push(`ชดเชยเต็มที่แล้วยังขาดอีก ${n1(shortHours)} ชม. ให้ปรึกษาสาขา ถ้ามีเวลาเรียนสะสมไม่น้อยกว่า 50% ขอโอนผลการเรียนไปเรียนต่อรุ่นถัดไปได้`);
    }
    if (needHours === 0 && !finished) steps.push('ถ้าต้องขาดเรียน ให้เรียนต่างสาขาในวันเดียวกัน หรือทำการบ้านชดเชย (2 ชม. แทน 1 หัวข้อ)');
    // เกณฑ์ตามคู่มือที่แบบฟอร์มไม่ได้ตรวจ
    const attendProjected = res.homePoints + res.otherCounted + res.transfer + Math.max(res.hybridCounted, 0) + remainingPoints;
    if (needHours > 0 && attendProjected <= rule.manual.makeupMinPoints) {
      warnings.push(`คู่มือให้ชดเชยได้เมื่อมาเรียนเกิน ${rule.manual.makeupMinPoints}% คนนี้จะมาเรียนได้ราว ${n1(attendProjected)}% ให้สาขาพิจารณา`);
    }
    if (res.homePoints + remainingPoints < rule.manual.homeMinPoints) {
      warnings.push(`เวลาเรียนที่สาขาต้นสังกัดจะไม่ถึง ${rule.manual.homeMinPoints}% ตามที่คู่มือกำหนด`);
    }
  }
  if (honor === 'possible') {
    steps.push(honorSpare > 0 ? `ใบขยัน: ยังขาดได้อีกไม่เกิน ${n1(honorSpare)} คะแนน ถ้าต้องขาดให้เรียนต่างสาขาในวันเดียวกันจึงยังนับ` : 'ใบขยัน: ขาดไม่ได้อีกแล้ว ถ้าต้องขาดให้เรียนต่างสาขาในวันเดียวกันจึงยังนับ');
  }

  return { level, haveHours, needHours, homeworkHours, extraTopics, shortHours, daysLeft, startBy, slackDays, endDate, honor, honorSpare, behind: progress.behind, steps, warnings };
}

export const PLAN_LABEL: Record<PlanLevel, string> = {
  risk: 'เสี่ยงไม่จบ',
  extra: 'ต้องเรียนเสริม',
  urgent: 'เร่งทำการบ้าน',
  start: 'ต้องทำการบ้าน',
  safe: 'เข้าเรียนให้ครบ',
  done: 'ชั่วโมงครบแล้ว',
  review: 'เรียนทบทวน',
};

/** ข้อความสำหรับพี่เลี้ยงคัดลอกไปส่งให้นักศึกษา */
export function planMessage(row: StudentRow, a: BranchAnalysis, plan: GradPlan): string {
  const { rec, res } = row;
  const lines: string[] = [];
  lines.push(`เรียน คุณ${rec.firstTH} ${rec.lastTH}`.trim() + (rec.studentId ? ` (รหัส ${rec.studentId})` : ''));
  lines.push(`สรุปเวลาเรียน${a.branch.asOf ? ` ณ ${thaiDate(a.branch.asOf)}` : ''}: ${n1(res.totalHours)} จาก ${a.rule.requiredHours} ชม.`);
  if (plan.behind.length) {
    const shown = plan.behind.slice(0, 10).map((c) => `${c} ${TOPIC_BY_CODE.get(c)?.title ?? ''}`.trim());
    lines.push(`หัวข้อที่ยังไม่ได้เรียน ${plan.behind.length} หัวข้อ: ${shown.join(', ')}${plan.behind.length > shown.length ? ' …' : ''}`);
  }
  if (plan.level !== 'done' && plan.needHours > 0) lines.push(`ถ้าเข้าเรียนที่เหลือครบ จะยังขาดอีก ${n1(plan.needHours)} ชม.`);
  lines.push('', 'สิ่งที่ขอให้ทำ:');
  plan.steps.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  if (plan.endDate) lines.push('', `วันสุดท้ายของหลักสูตร ${thaiDate(plan.endDate, true)}${a.schedule?.examDate ? ` · วันสอบ ${thaiDate(a.schedule.examDate, true)}` : ''}`);
  return lines.join('\n');
}

export const planTitle = (row: StudentRow) => fullNameTH(row.rec) || '(ไม่มีชื่อ)';
