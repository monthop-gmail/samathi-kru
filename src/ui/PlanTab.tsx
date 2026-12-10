import { useMemo, useState } from 'react';
import type { BranchAnalysis } from '../engine/analyze';
import { buildPlan, courseEndDate, type GradPlan, PLAN_LABEL, PLAN_ORDER, type PlanLevel, planMessage, planTitle, URGENT_SLACK_DAYS } from '../engine/plan';
import { localToday, thaiDate } from '../engine/schedules';
import { Badge, Button, Card, fmt, inputClass, Notice, type Tone } from './components';
import { branchLabel, sourceText, taughtText } from './OverviewTab';

const LEVEL_TONE: Record<PlanLevel, Tone> = { risk: 'danger', extra: 'danger', urgent: 'warn', start: 'warn', safe: 'brand', done: 'ok', review: 'neutral' };
const ACTION_LEVELS: PlanLevel[] = ['risk', 'extra', 'urgent', 'start'];

async function copyText(text: string) {
  await navigator.clipboard.writeText(text);
}

function PlanCard({ title, id, plan, message }: { title: string; id: string; plan: GradPlan; message: string }) {
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <li className="rounded-xl border border-line bg-surface p-3 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="font-semibold">
            {title} <Badge tone={LEVEL_TONE[plan.level]}>{PLAN_LABEL[plan.level]}</Badge>
          </div>
          <div className="num text-xs text-muted">
            {id} · มี {fmt(plan.haveHours)} ชม.{plan.needHours > 0 && ` · ยังขาด ${fmt(plan.needHours)} ชม. แม้เข้าเรียนที่เหลือครบ`}
            {plan.startBy && ` · เริ่มการบ้านไม่เกิน ${thaiDate(plan.startBy, true)}`}
            {plan.slackDays !== null && plan.slackDays >= 0 && ` (เผื่อได้อีก ${plan.slackDays} วัน)`}
          </div>
        </div>
        <div className="no-print flex gap-2">
          <Button onClick={() => setOpen(!open)}>{open ? 'ซ่อนข้อความ' : 'ดูข้อความ'}</Button>
          <Button
            variant="primary"
            onClick={async () => {
              await copyText(message);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}
          </Button>
        </div>
      </div>
      <ol className="mt-2 list-decimal space-y-0.5 pl-5 text-sm text-ink-2">
        {plan.steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
      {plan.warnings.map((w, i) => (
        <p key={i} className="mt-1.5 text-sm text-accent">ข้อควรตรวจ: {w}</p>
      ))}
      {open && <pre className="mt-3 rounded-lg border border-line bg-subtle p-3 font-sans text-sm whitespace-pre-wrap">{message}</pre>}
    </li>
  );
}

export default function PlanTab({ a, onEndDate }: { a: BranchAnalysis; onEndDate: (date: string | undefined) => void }) {
  const today = localToday();
  const [show, setShow] = useState<'action' | 'all'>('action');
  const [copiedAll, setCopiedAll] = useState(false);
  const endDate = courseEndDate(a);
  const items = useMemo(
    () =>
      a.rows
        .map((row) => {
          const plan = buildPlan(row, a, today);
          return { row, plan, message: planMessage(row, a, plan) };
        })
        .sort((x, y) => PLAN_ORDER.indexOf(x.plan.level) - PLAN_ORDER.indexOf(y.plan.level) || (x.plan.slackDays ?? 9999) - (y.plan.slackDays ?? 9999) || y.plan.needHours - x.plan.needHours),
    [a, today],
  );
  const count = (l: PlanLevel) => items.filter((i) => i.plan.level === l).length;
  const action = items.filter((i) => ACTION_LEVELS.includes(i.plan.level));
  const shown = show === 'action' ? action : items;

  return (
    <div className="space-y-4">
      <Card
        title={`ตามให้จบ — ${branchLabel(a)} รุ่น ${a.file.gen || '-'}`}
        hint={`สอนถึง ${taughtText(a)} (${sourceText(a)})${endDate ? ` · วันสุดท้ายของหลักสูตร ${thaiDate(endDate, true)}` : ''}`}
        actions={
          <Button
            disabled={!action.length}
            onClick={async () => {
              await copyText(action.map((i) => i.message).join('\n\n――――――――――\n\n'));
              setCopiedAll(true);
              setTimeout(() => setCopiedAll(false), 2000);
            }}
          >
            {copiedAll ? 'คัดลอกแล้ว' : `คัดลอกข้อความทุกคนที่ต้องตาม (${action.length})`}
          </Button>
        }
      >
        <div className="flex flex-wrap gap-2">
          {PLAN_ORDER.map((l) => (
            <div key={l} className="rounded-lg border border-line bg-subtle px-3 py-2 text-sm">
              <Badge tone={LEVEL_TONE[l]}>{PLAN_LABEL[l]}</Badge> <span className="num ml-1 text-lg font-bold">{count(l)}</span> <span className="text-muted">คน</span>
            </div>
          ))}
        </div>
        {a.branch.finished ? (
          <div className="mt-3">
            <Notice tone="warn">สาขานี้จบหลักสูตรแล้ว จึงชดเชยเพิ่มไม่ได้ รายการด้านล่างใช้ดูว่าใครขาดเท่าไรและควรปรึกษาเรื่องโอนผลการเรียน</Notice>
          </div>
        ) : (
          !a.schedule && (
            <div className="no-print mt-3 flex flex-wrap items-end gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-semibold text-ink-2">วันสุดท้ายของหลักสูตร (ปัจฉิมนิเทศ)</span>
                <input type="date" className={`${inputClass} w-44`} value={a.file.endDate ?? ''} onChange={(e) => onEndDate(e.target.value || undefined)} />
              </label>
              <p className="max-w-xl text-sm text-muted">รุ่นและหลักสูตรนี้ไม่มีตารางสอนในระบบ กรอกวันสุดท้ายเพื่อให้ระบบบอกว่าต้องเริ่มทำการบ้านไม่เกินวันไหน</p>
            </div>
          )
        )}
        <ul className="mt-3 list-disc space-y-0.5 pl-5 text-sm text-muted">
          <li>คิดจากข้อมูลในไฟล์ โดยถือว่านักศึกษาจะเข้าเรียนและร่วมกิจกรรมที่เหลือครบ ถ้าขาดเพิ่ม ต้องชดเชยเพิ่มหัวข้อละ {a.rule.hoursPerPoint} ชม.</li>
          <li>การบ้านทำได้วันละ 1 ชม. นับได้ไม่เกิน {a.rule.homeworkCapHours} ชม. ตลอดหลักสูตร เรียนเสริมรวมเรียนต่างสาขานับได้ไม่เกิน {a.rule.crossBranchCap} หัวข้อ</li>
          <li>"เร่งทำการบ้าน" คือเหลือเวลาเผื่อไม่เกิน {URGENT_SLACK_DAYS} วันก่อนถึงวันที่ต้องเริ่ม การบ้านที่ทำหลังวันที่ของข้อมูลยังไม่ถูกนับ ให้นำเข้าไฟล์ล่าสุดเป็นระยะ</li>
        </ul>
      </Card>

      <div className="no-print flex gap-2">
        {(
          [
            ['action', `ต้องตาม (${action.length})`],
            ['all', `ทุกคน (${items.length})`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setShow(id)}
            aria-pressed={show === id}
            className={`rounded-full border px-3 py-1 text-sm font-semibold ${show === id ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface hover:bg-subtle'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length ? (
        <ul className="space-y-3">
          {shown.map((i) => (
            <PlanCard key={i.row.rec.seq} title={planTitle(i.row)} id={i.row.rec.studentId} plan={i.plan} message={i.message} />
          ))}
        </ul>
      ) : (
        <p className="py-8 text-center text-muted">ไม่มีใครต้องตามในตอนนี้ ทุกคนเข้าเรียนที่เหลือให้ครบก็มีสิทธิสอบ</p>
      )}
    </div>
  );
}
