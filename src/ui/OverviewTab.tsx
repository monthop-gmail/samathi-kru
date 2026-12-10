import type { BranchAnalysis } from '../engine/analyze';
import { getCourse } from '../engine/courses';
import { TOPICS } from '../engine/curriculum';
import { localToday, type Schedule, thaiDate } from '../engine/schedules';
import { Badge, Card, fmt, Notice, Stat, StatusBar, td, th } from './components';

export const branchLabel = (a: BranchAnalysis) => [a.file.branchCode && `สาขา ${a.file.branchCode}`, a.file.branchName].filter(Boolean).join(' ') || a.file.fileName;

export function taughtText(a: BranchAnalysis) {
  if (a.branch.finished) return 'จบหลักสูตร';
  const last = a.branch.taughtCodes.at(-1);
  return last ? `${last} (${a.branch.taughtCodes.length}/${TOPICS.length})` : 'ยังไม่เริ่ม';
}

export const sourceText = (a: BranchAnalysis) => (a.branch.source === 'schedule' && a.branch.asOf ? `ตามตารางสอน ณ ${thaiDate(a.branch.asOf)}` : 'ประมาณจากข้อมูลในไฟล์');

function ScheduleCard({ schedule, today }: { schedule: Schedule; today: string }) {
  const next = schedule.events.filter((e) => e.date >= today && (e.activity || e.live)).slice(0, 4);
  const left = schedule.events.filter((e) => e.date >= today).reduce((n, e) => n + (e.topics?.length ?? 0), 0);
  const lastTopic = [...schedule.events].reverse().find((e) => e.topics?.length);
  return (
    <Card title={`กำหนดการ ${schedule.name}`} hint={`ที่มา: ${schedule.source}`}>
      <ul className="space-y-1 text-sm">
        <li>
          <span className="text-muted">หัวข้อที่เหลือตามตาราง:</span> <b className="num">{left}</b> หัวข้อ{lastTopic && left > 0 ? ` (หัวข้อสุดท้าย ${thaiDate(lastTopic.date, true)})` : ''}
        </li>
        {next.map((e) => (
          <li key={e.date + e.label}>
            <span className="num inline-block min-w-28 font-semibold">{thaiDate(e.date, true)}</span> {e.label} {e.live && <Badge tone="warn">LIVE</Badge>}
          </li>
        ))}
        {schedule.examDate && (
          <li>
            <span className="num inline-block min-w-28 font-semibold">{thaiDate(schedule.examDate, true)}</span> สอบภาคทฤษฎีและภาคปฏิบัติ
          </li>
        )}
      </ul>
    </Card>
  );
}

export default function OverviewTab({ list, onOpen }: { list: BranchAnalysis[]; onOpen: (id: string) => void }) {
  const sum = (f: (a: BranchAnalysis) => number) => list.reduce((s, a) => s + f(a), 0);
  const students = sum((a) => a.totals.students);
  const eligible = sum((a) => a.totals.eligible);
  const review = sum((a) => a.totals.review);
  const pct = (n: number) => (students ? `${Math.round((n / students) * 100)}% ของนักศึกษา` : undefined);
  const allFinished = list.every((a) => a.branch.finished);
  const schedules = [...new Map(list.filter((a) => a.schedule).map((a) => [a.schedule!.id, a.schedule!])).values()];
  const today = localToday();
  const sorted = [...list].sort((a, b) => a.file.branchCode.localeCompare(b.file.branchCode, 'th', { numeric: true }) || a.file.courseId.localeCompare(b.file.courseId));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="สาขา / ไฟล์" value={list.length} sub={`${students} คน${review ? ` (เรียนทบทวน ${review})` : ''}`} />
        <Stat label="มีสิทธิสอบแล้ว" value={eligible} sub={pct(eligible)} tone="ok" />
        {allFinished ? (
          <Stat label="ไม่มีสิทธิสอบ" value={sum((a) => a.totals.notEligible)} sub={pct(sum((a) => a.totals.notEligible))} tone="danger" />
        ) : (
          <>
            <Stat label="ตามทัน" value={sum((a) => a.totals.onTrack)} sub={pct(sum((a) => a.totals.onTrack))} tone="brand" />
            <Stat label="ต้องชดเชย" value={sum((a) => a.totals.makeup)} sub={pct(sum((a) => a.totals.makeup))} tone="warn" />
            <Stat label="เสี่ยงไม่ทัน" value={sum((a) => a.totals.atRisk + a.totals.notEligible)} sub={pct(sum((a) => a.totals.atRisk + a.totals.notEligible))} tone="danger" />
          </>
        )}
        <Stat
          label={allFinished ? 'ได้ใบขยัน' : 'ยังมีลุ้นใบขยัน'}
          value={allFinished ? sum((a) => a.totals.honor) : sum((a) => a.totals.honorPossible)}
          sub={allFinished ? pct(sum((a) => a.totals.honor)) : `ได้แล้ว ${sum((a) => a.totals.honor)} คน`}
        />
        {allFinished && <Stat label="การบ้านรวม" value={fmt(sum((a) => a.totals.homeworkHours))} sub="ชั่วโมง" />}
      </div>

      {!allFinished && (
        <Notice tone="brand" title="วิธีอ่านสถานะระหว่างเรียน">
          แบบฟอร์มจะขึ้น "มีสิทธิ" เมื่อชั่วโมงครบ 200 เท่านั้น ระหว่างเรียนระบบจึงเทียบกับหัวข้อที่สาขาสอนไปแล้ว: <b>ตามทัน</b> คือไม่ขาดชั่วโมง{' '}
          <b>ต้องชดเชย</b> คือขาดแต่ยังชดเชยด้วยการบ้านหรือเรียนเสริมได้ <b>เสี่ยงไม่ทัน</b> คือขาดเกินกว่าที่ชดเชยได้ รุ่นที่มีตารางสอนในระบบจะเทียบกับตาราง ณ วันที่ของข้อมูล รุ่นอื่นประมาณจากหัวข้อล่าสุดที่มีผู้เข้าเรียน
        </Notice>
      )}

      <Card title="รายสาขา" hint="กดชื่อสาขาเพื่อดูรายชื่อนักศึกษา">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line-strong bg-subtle text-left">
                <th className={th}>สาขา</th>
                <th className={th}>หลักสูตร</th>
                <th className={th}>สอนถึง</th>
                <th className={`${th} text-right`}>นักศึกษา</th>
                <th className={`${th} text-right`}>มีสิทธิสอบ</th>
                <th className={`${th} text-right`}>ตามทัน</th>
                <th className={`${th} text-right`}>ต้องชดเชย</th>
                <th className={`${th} text-right`}>เสี่ยง</th>
                <th className={`${th} text-right`}>ใบขยัน</th>
                <th className={`${th} text-right`}>คะแนนเฉลี่ย</th>
                <th className={th}>สัดส่วน</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((a) => {
                const t = a.totals;
                return (
                  <tr key={a.file.id} className="border-b border-line last:border-0">
                    <td className={td}>
                      <button type="button" onClick={() => onOpen(a.file.id)} className="text-left font-semibold text-brand underline-offset-2 hover:underline">
                        {branchLabel(a)}
                      </button>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {a.file.isSample && <Badge>ตัวอย่าง</Badge>}
                        {t.flagged > 0 && <Badge tone="warn">ต้องตรวจ {t.flagged}</Badge>}
                      </div>
                    </td>
                    <td className={`${td} whitespace-nowrap`}>{getCourse(a.file.courseId).short}</td>
                    <td className={`${td} num whitespace-nowrap`}>
                      {taughtText(a)}
                      <div className="text-xs text-muted">{sourceText(a)}</div>
                    </td>
                    <td className={`${td} num text-right`}>{t.students}</td>
                    <td className={`${td} num text-right`}>{t.eligible}</td>
                    <td className={`${td} num text-right`}>{a.branch.finished ? '–' : t.onTrack}</td>
                    <td className={`${td} num text-right`}>{a.branch.finished ? '–' : t.makeup}</td>
                    <td className={`${td} num text-right`}>{t.atRisk + t.notEligible}</td>
                    <td className={`${td} num text-right`}>{a.branch.finished ? t.honor : `${t.honor} (ลุ้น ${t.honorPossible})`}</td>
                    <td className={`${td} num text-right`}>{fmt(Math.round(t.avgPoints * 10) / 10)}</td>
                    <td className={`${td} min-w-28`}>
                      <StatusBar
                        total={t.students}
                        parts={[
                          { status: 'eligible', n: t.eligible },
                          { status: 'onTrack', n: t.onTrack },
                          { status: 'makeup', n: t.makeup },
                          { status: 'atRisk', n: t.atRisk + t.notEligible },
                          { status: 'review', n: t.review },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {schedules.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {schedules.map((s) => (
            <ScheduleCard key={s.id} schedule={s} today={today} />
          ))}
        </div>
      )}
    </div>
  );
}
