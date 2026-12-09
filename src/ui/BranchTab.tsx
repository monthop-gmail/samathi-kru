import { Fragment, useMemo, useState } from 'react';
import { type BranchAnalysis, fullNameEN, fullNameTH, studentKey, type StudentRow } from '../engine/analyze';
import { getCourse } from '../engine/courses';
import { BOOK_SIZES, TOPIC_BY_CODE, TOPICS } from '../engine/curriculum';
import { branchSummaryRows, exportFileName, toCsv } from '../engine/exporter';
import type { ProgressStatus } from '../engine/types';
import { downloadText } from '../io/readFile';
import { Badge, Button, Card, fmt, inputClass, Notice, STATUS_LABEL, StatusBadge, td, th } from './components';
import { thaiDate } from '../engine/schedules';
import { branchLabel, sourceText, taughtText } from './OverviewTab';

type Filter = 'all' | ProgressStatus | 'flagged' | 'honor' | 'review';

function Detail({ row, a, onToggleReview }: { row: StudentRow; a: BranchAnalysis; onToggleReview: (key: string) => void }) {
  const { rec, res, progress } = row;
  const attended = new Set(rec.attended);
  const taught = new Set(a.branch.taughtCodes);
  const monthly: [string, number[]][] = [
    ['เรียนต่างสาขา (หัวข้อ)', rec.otherBranch],
    ['เรียนเสริม (หัวข้อ)', rec.extra],
    ['Hybrid (หัวข้อ)', rec.hybrid],
    ['การบ้าน (ชม.)', rec.homework],
  ];
  return (
    <div className="space-y-4 bg-subtle p-3 sm:p-4">
      <label className="no-print flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1 size-4 accent-[var(--color-brand)]" checked={row.review} onChange={() => onToggleReview(studentKey(rec))} />
        <span>
          <b>เรียนทบทวน</b> (เคยเรียนหลักสูตรนี้ในรุ่นก่อนแล้ว) <span className="text-muted">— ไม่ได้ใบขยัน คะแนน ชั่วโมง และสิทธิสอบไม่เปลี่ยน แบบฟอร์มไม่มีช่องนี้ จึงต้องระบุที่นี่</span>
        </span>
      </label>
      {res.flags.length > 0 && (
        <ul className="space-y-1 text-sm">
          {res.flags.map((f) => (
            <li key={f.code} className="flex gap-2">
              <Badge tone={f.level === 'warn' ? 'warn' : 'neutral'}>{f.level === 'warn' ? 'ต้องตรวจ' : 'หมายเหตุ'}</Badge>
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <h4 className="mb-1.5 text-sm font-semibold">ที่มาของชั่วโมง</h4>
          <table className="w-full text-sm">
            <tbody>
              {(
                [
                  ['หัวข้อที่เรียนที่สาขา', `${res.topicCount} หัวข้อ (เล่ม 1: ${res.books[0]}/${BOOK_SIZES[0]}, เล่ม 2: ${res.books[1]}/${BOOK_SIZES[1]}, เล่ม 3: ${res.books[2]}/${BOOK_SIZES[2]})`],
                  ['กิจกรรม', `${fmt(res.activityPoints)} คะแนน — ${a.rule.activities.filter((x) => rec.activities.includes(x.key)).map((x) => x.short).join(', ') || 'ยังไม่มี'}`],
                  ['เรียนต่างสาขา / เรียนเสริม', `นับได้ ${res.otherCounted} + ${res.extraCounted} (จริง ${res.otherRaw} + ${res.extraRaw})`],
                  ['โอนหน่วย / Hybrid', `${res.transfer} / นับได้ ${Math.max(res.hybridCounted, 0)} (จริง ${res.hybridRaw})`],
                  ['คะแนนการเรียน', `${fmt(res.points)} คะแนน = ${fmt(res.studyHours)} ชม.`],
                  ['การบ้าน', `นับได้ ${fmt(Math.max(res.homeworkCounted, 0))} ชม. (จริง ${fmt(res.homeworkRaw)} ชม.)`],
                  ['ชั่วโมงรวม', `${fmt(res.totalHours)} / ${a.rule.requiredHours} ชม.`],
                  ['คะแนนใบขยัน', `${fmt(res.honorPoints)} / ${a.rule.honorMinPoints}`],
                  ...(a.branch.finished ? [] : [['เทียบกับที่สอนไปแล้ว', `ควรมี ${fmt(progress.expectedHours)} ชม. ขาด ${fmt(progress.gapHours)} ชม. ยังชดเชยได้อีก ${fmt(progress.makeupRoomHours)} ชม.`]]),
                ] as [string, string][]
              ).map(([k, v]) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1 pr-3 text-left align-top font-normal whitespace-nowrap text-muted">{k}</th>
                  <td className="num py-1">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <h4 className="mb-1.5 text-sm font-semibold">ยอดรายเดือน</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line-strong text-right">
                  <th className="py-1 text-left font-semibold" />
                  {a.file.months.map((m, i) => (
                    <th key={i} className="px-1.5 py-1 font-semibold">{m}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {monthly.map(([label, values]) => (
                  <tr key={label} className="border-b border-line last:border-0">
                    <th scope="row" className="py-1 pr-2 text-left font-normal whitespace-nowrap text-muted">{label}</th>
                    {values.map((v, i) => (
                      <td key={i} className="num px-1.5 py-1 text-right">{v ? fmt(v) : '–'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <div>
        <h4 className="mb-1.5 text-sm font-semibold">
          หัวข้อที่ยังไม่ได้เรียนที่สาขา <span className="font-normal text-muted">({res.missing.length} หัวข้อ{a.branch.finished ? '' : ` เป็นหัวข้อที่สอนไปแล้ว ${progress.behind.length}`})</span>
        </h4>
        {[1, 2, 3].map((book) => {
          const codes = TOPICS.filter((t) => t.book === book && !attended.has(t.code) && (a.branch.finished || taught.has(t.code)));
          if (!codes.length) return null;
          return (
            <div key={book} className="mb-2 text-sm">
              <div className="mb-1 text-xs font-semibold text-muted">เล่ม {book}</div>
              <div className="flex flex-wrap gap-1.5">
                {codes.map((t) => (
                  <span key={t.code} className="rounded-md border border-line bg-surface px-2 py-0.5" title={t.title}>
                    <span className="num font-semibold">{t.code}</span> {t.title}
                    {t.live && <span className="ml-1 text-xs font-semibold text-accent">LIVE</span>}
                    {a.branch.topicDates?.[t.code] && <span className="num ml-1 text-xs text-muted">{thaiDate(a.branch.topicDates[t.code])}</span>}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
        {(a.branch.finished ? res.missing.length : progress.behind.length) === 0 && <p className="text-sm text-muted">ไม่มีหัวข้อที่ขาด</p>}
      </div>
    </div>
  );
}

export default function BranchTab({ a, onToggleReview }: { a: BranchAnalysis; onToggleReview: (key: string) => void }) {
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const t = a.totals;
  const chips: [Filter, string, number][] = [
    ['all', 'ทั้งหมด', t.students],
    ['eligible', STATUS_LABEL.eligible, t.eligible],
    ...(a.branch.finished
      ? ([['notEligible', STATUS_LABEL.notEligible, t.notEligible]] as [Filter, string, number][])
      : ([
          ['onTrack', STATUS_LABEL.onTrack, t.onTrack],
          ['makeup', STATUS_LABEL.makeup, t.makeup],
          ['atRisk', STATUS_LABEL.atRisk, t.atRisk],
        ] as [Filter, string, number][])),
    ['honor', 'ได้ใบขยัน', t.honor],
    ['review', 'เรียนทบทวน', t.review],
    ['flagged', 'ต้องตรวจ', t.flagged],
  ];
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return a.rows.filter((r) => {
      if (filter === 'flagged' && !r.res.flags.some((f) => f.level === 'warn')) return false;
      if (filter === 'honor' && !r.res.honor) return false;
      if (filter === 'review' && !r.review) return false;
      if (filter !== 'all' && filter !== 'flagged' && filter !== 'honor' && filter !== 'review' && r.progress.status !== filter) return false;
      return !q || `${r.rec.studentId} ${fullNameTH(r.rec)} ${fullNameEN(r.rec)}`.toLowerCase().includes(q);
    });
  }, [a, filter, query]);

  return (
    <Card
      title={`${branchLabel(a)} — ${getCourse(a.file.courseId).name} รุ่น ${a.file.gen || '-'}`}
      hint={`สอนถึง ${taughtText(a)} (${sourceText(a)}) · นักศึกษา ${t.students} คน · กติกา: ${a.rule.name}`}
      actions={<Button onClick={() => downloadText(exportFileName(a, 'สรุปเวลาเรียน'), toCsv(branchSummaryRows(a)), 'text/csv')}>ดาวน์โหลดสรุป (CSV)</Button>}
    >
      {a.file.notes.length > 0 && (
        <div className="mb-3">
          <Notice tone="warn" title="ข้อสังเกตตอนนำเข้า">{a.file.notes.join(' · ')}</Notice>
        </div>
      )}
      <div className="no-print mb-3 flex flex-wrap items-center gap-2">
        {chips.map(([id, label, n]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            aria-pressed={filter === id}
            className={`rounded-full border px-3 py-1 text-sm font-semibold ${filter === id ? 'border-brand bg-brand text-white' : 'border-line-strong bg-surface hover:bg-subtle'}`}
          >
            {label} <span className="num font-normal opacity-80">{n}</span>
          </button>
        ))}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหารหัสหรือชื่อ" aria-label="ค้นหารหัสหรือชื่อ" className={`${inputClass} max-w-56 sm:ml-auto`} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line-strong bg-subtle text-left">
              <th className={th}>ที่</th>
              <th className={th}>รหัส / ชื่อ</th>
              <th className={`${th} text-right`} title="หัวข้อที่เรียนในเล่ม 1 / 2 / 3">เล่ม 1/2/3</th>
              <th className={`${th} text-right`}>กิจกรรม</th>
              <th className={`${th} text-right`} title="เรียนต่างสาขา + เรียนเสริม + โอนหน่วย + Hybrid ที่นับได้">นอกสาขา</th>
              <th className={`${th} text-right`}>คะแนน</th>
              <th className={`${th} text-right`}>การบ้าน</th>
              <th className={`${th} text-right`}>ชม. รวม</th>
              <th className={th}>สถานะ</th>
              <th className={`${th} text-right`}>ขาด (ชม.)</th>
              <th className={th}>ใบขยัน</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const { rec, res, progress } = r;
              const isOpen = open === rec.seq;
              const warn = res.flags.filter((f) => f.level === 'warn').length;
              return (
                <Fragment key={rec.seq}>
                  <tr className={`border-b border-line ${isOpen ? 'bg-subtle' : ''}`}>
                    <td className={`${td} num`}>{rec.seq}</td>
                    <td className={`${td} min-w-44`}>
                      <button type="button" onClick={() => setOpen(isOpen ? null : rec.seq)} aria-expanded={isOpen} className="text-left font-semibold text-brand underline-offset-2 hover:underline">
                        {fullNameTH(rec) || '(ไม่มีชื่อ)'}
                      </button>
                      <div className="num text-xs text-muted">
                        {rec.studentId} {r.review && <Badge>ทบทวน</Badge>} {warn > 0 && <Badge tone="warn">ต้องตรวจ {warn}</Badge>}
                      </div>
                    </td>
                    <td className={`${td} num text-right whitespace-nowrap`}>{res.books.join(' / ')}</td>
                    <td className={`${td} num text-right`}>{fmt(res.activityPoints)}</td>
                    <td className={`${td} num text-right`}>{fmt(res.otherCounted + res.extraCounted + res.transfer + Math.max(res.hybridCounted, 0))}</td>
                    <td className={`${td} num text-right font-semibold`}>{fmt(res.points)}</td>
                    <td className={`${td} num text-right`}>{fmt(Math.max(res.homeworkCounted, 0))}</td>
                    <td className={`${td} num text-right font-semibold`}>{fmt(res.totalHours)}</td>
                    <td className={td}><StatusBadge status={progress.status} /></td>
                    <td className={`${td} num text-right`}>{res.examEligible ? '–' : fmt(a.branch.finished ? a.rule.requiredHours - res.totalHours : progress.gapHours)}</td>
                    <td className={`${td} whitespace-nowrap`}>
                      {res.honor ? <Badge tone="ok">ได้</Badge> : r.review ? <span className="text-muted">ไม่ได้ (ทบทวน)</span> : !a.branch.finished && progress.honorPossible ? <span className="text-muted">ยังลุ้น</span> : <span className="text-muted">ไม่ได้</span>}
                    </td>
                  </tr>
                  {isOpen && (
                    <tr className="border-b border-line">
                      <td colSpan={11} className="p-0"><Detail row={r} a={a} onToggleReview={onToggleReview} /></td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={11} className="px-3 py-6 text-center text-muted">ไม่มีนักศึกษาตามเงื่อนไขที่เลือก</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted">
        คะแนน 1 = 1 หัวข้อ = {a.rule.hoursPerPoint} ชม. · ต้องครบ {a.rule.requiredHours} ชม. จึงมีสิทธิสอบ · ใบขยันต้องมีคะแนนที่สาขารวมเรียนต่างสาขาไม่น้อยกว่า {a.rule.honorMinPoints} · หัวข้อ{' '}
        {TOPIC_BY_CODE.size} หัวข้อ
      </p>
    </Card>
  );
}
