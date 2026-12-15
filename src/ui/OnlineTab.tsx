import { useMemo, useRef, useState } from 'react';
import { toCsv } from '../engine/exporter';
import {
  analyzeOnline,
  ONLINE_CRITERIA as C,
  ONLINE_STATUS_LABEL,
  ONLINE_STATUS_ORDER,
  ONLINE_URGENT_DAYS,
  onlineCsvRows,
  onlineMessage,
  type OnlineAnalysis,
  type OnlineFile,
  type OnlineRow,
  type OnlineStatus,
} from '../engine/online';
import { thaiDate } from '../engine/schedules';
import { downloadText } from '../io/readFile';
import { Badge, Button, Card, fmt, inputClass, Notice, Stat, td, th, type Tone } from './components';

const TONE: Record<OnlineStatus, Tone> = { eligible: 'ok', safe: 'brand', makeup: 'warn', urgent: 'danger', risk: 'danger', notEligible: 'danger' };
type Filter = 'all' | 'follow' | 'watch' | OnlineStatus;
const needsFollow = (r: OnlineRow) => ['risk', 'urgent', 'makeup', 'notEligible'].includes(r.current.status) || r.current.watch;

interface Props {
  files: OnlineFile[];
  busy: boolean;
  onImport: (files: File[]) => void;
  /** ดึงข้อมูลล่าสุดจากลิงก์ Google Sheets */
  onSync: (urls: string[]) => void;
  onUpdate: (id: string, patch: Partial<OnlineFile>) => void;
  onDelete: (id: string) => void;
}

type Item = { a: OnlineAnalysis; row: OnlineRow };

function Detail({ item }: { item: Item }) {
  const { a, row } = item;
  const r = row.current;
  const info = a.terms.find((t) => t.term === r.term)!;
  const message = onlineMessage(row, info);
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-3 rounded-lg border border-line bg-subtle p-3 text-sm">
      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        <div>บทเรียนและกิจกรรม <b className="num">{fmt(r.lessonPoints)}</b> จากที่จัดแล้ว {fmt(info.heldPoints)} (เต็ม {fmt(info.maxPoints)})</div>
        <div>เรียนเสริม <b className="num">{r.extraRaw}</b> ครั้ง นับได้ {r.extraCounted} (ไม่เกิน {C.extraCapPerTerm})</div>
        <div>การบ้าน <b className="num">{r.homeworkSessions}</b> ครั้ง = {fmt(r.homeworkPoints)} คะแนน</div>
        <div>ถ้าเข้าเรียนที่เหลือครบ <b className="num">{fmt(r.projected)}</b> คะแนน</div>
        {r.need > 0 && (
          <div className="sm:col-span-2">
            ยังขาด <b className="num">{fmt(r.need)}</b> คะแนน ชดเชยได้อีก: การบ้าน {fmt(r.homeworkRoom)} คะแนน, เรียนเสริม {r.extraRoom} ครั้ง ถึงวันบันทึกบทท้าย {thaiDate(info.deadline, true)}
          </div>
        )}
      </div>
      {r.watch && <Notice tone="warn">คะแนนบทเรียนมีแนวโน้มต่ำกว่า {C.makeupFromPoints} ตามประกาศพี่เลี้ยงต้องติดตามอย่างใกล้ชิด</Notice>}
      {r.earlyExam && (
        <Notice tone="neutral">
          มีคะแนนตั้งแต่ {C.earlyExam.minPoints} และเรียนตั้งแต่ {C.earlyExam.minTopics} หัวข้อ สาขาอนุญาตให้เข้าสอบก่อนได้ แล้วทำให้ครบภายใน {C.earlyExam.completeWithinDays} วันหลังบันทึกบทท้าย
        </Notice>
      )}
      {row.terms.some((t) => t.sheetMismatch) && <Notice tone="warn">ยอดที่ระบบนับจากตารางรายวันไม่ตรงกับยอดรวมในชีตของสาขา ควรตรวจไฟล์</Notice>}
      {r.missed.length > 0 && (
        <div>
          <div className="mb-1 font-semibold">จัดไปแล้วแต่ยังไม่ได้บันทึก ({r.missed.length})</div>
          <ul className="grid gap-x-6 text-ink-2 sm:grid-cols-2">
            {r.missed.map((d) => (
              <li key={d.date}>{thaiDate(d.date)} · {d.label}</li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="font-semibold">ข้อความถึงนักศึกษา</span>
          <Button
            onClick={async () => {
              await navigator.clipboard.writeText(message);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'คัดลอกแล้ว' : 'คัดลอกข้อความ'}
          </Button>
        </div>
        <pre className="whitespace-pre-wrap rounded-lg border border-line bg-surface p-3 font-sans text-ink-2">{message}</pre>
      </div>
    </div>
  );
}

export default function OnlineTab({ files, busy, onImport, onSync, onUpdate, onDelete }: Props) {
  const [url, setUrl] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const [group, setGroup] = useState('all');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const analyses = useMemo(() => files.map(analyzeOnline).sort((x, y) => x.file.group.localeCompare(y.file.group, 'th')), [files]);
  const shown = analyses;
  // ไฟล์รวมของสาขามีหลายกลุ่มในไฟล์เดียว จึงกรองตามกลุ่มของนักศึกษา ไม่ใช่ตามไฟล์
  const groups = [...new Set(analyses.flatMap((a) => a.rows.map((r) => r.student.group)).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'th'));
  const activeGroup = groups.includes(group) ? group : 'all';
  const items: Item[] = shown.flatMap((a) => a.rows.map((row) => ({ a, row }))).filter((i) => activeGroup === 'all' || i.row.student.group === activeGroup);
  const count = (s: OnlineStatus) => items.filter((i) => i.row.current.status === s).length;
  const watch = items.filter((i) => i.row.current.watch).length;
  const mismatch = items.filter((i) => i.row.terms.some((t) => t.sheetMismatch)).length;
  const matches = (i: Item, f: Filter) => (f === 'all' ? true : f === 'follow' ? needsFollow(i.row) : f === 'watch' ? i.row.current.watch : i.row.current.status === f);
  const q = query.trim().toLowerCase();
  // ปุ่มสถานะแบบเดียวกับฝั่ง Onsite: แสดงเฉพาะสถานะที่มีคน (ยกเว้นทั้งหมดกับต้องติดตาม)
  const chips = (
    [
      ['all', 'ทั้งหมด'],
      ['follow', 'ต้องติดตาม'],
      ...ONLINE_STATUS_ORDER.map((s) => [s, ONLINE_STATUS_LABEL[s]] as [Filter, string]),
      ['watch', `บทเรียนต่ำกว่า ${C.makeupFromPoints}`],
    ] as [Filter, string][]
  )
    .map(([id, label]) => [id, label, items.filter((i) => matches(i, id)).length] as const)
    .filter(([id, , n]) => id === 'all' || id === 'follow' || n > 0 || id === filter);
  const list = items
    .filter((i) => matches(i, filter))
    .filter((i) => !q || i.row.student.seq.toLowerCase().includes(q) || i.row.student.name.toLowerCase().includes(q))
    // ปกติเรียงตามเลขประจำตัว ส่วนมุมมอง "ต้องติดตาม" เรียงคนที่ต้องตามก่อนไว้บนสุด
    .sort(
      (x, y) =>
        (filter === 'follow' ? ONLINE_STATUS_ORDER.indexOf(x.row.current.status) - ONLINE_STATUS_ORDER.indexOf(y.row.current.status) || y.row.current.need - x.row.current.need : 0) ||
        x.row.student.seq.localeCompare(y.row.student.seq, 'th', { numeric: true }),
    );

  const picker = (
    <>
      <Button variant="primary" disabled={busy} onClick={() => inputRef.current?.click()}>{busy ? 'กำลังอ่านไฟล์…' : 'นำเข้าไฟล์บันทึกผลการเรียน (.xlsx)'}</Button>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx"
        multiple
        hidden
        onChange={(e) => {
          onImport([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </>
  );

  const linkBox = (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!url.trim()) return;
        onSync([url]);
        setUrl('');
      }}
    >
      <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="วางลิงก์ Google Sheets ของสาขา" aria-label="ลิงก์ Google Sheets" className={`${inputClass} min-w-64 flex-1`} inputMode="url" />
      <Button type="submit" variant="primary" disabled={busy || !url.trim()}>{busy ? 'กำลังดึงข้อมูล…' : 'ดึงจากลิงก์'}</Button>
    </form>
  );
  const linked = files.filter((f) => f.sourceUrl);

  if (!files.length) {
    return (
      <Card title="วิทันตสาสมาธิออนไลน์" hint={`คิดคะแนนรายเทอมตามประกาศ: ครบ ${C.examPointsPerTerm} คะแนนในเทอมจึงมีสิทธิสอบ`} actions={picker}>
        <div className="mb-4 space-y-1.5">
          <div className="text-sm font-semibold">วิธีที่ 1: วางลิงก์ แล้วกดซิงก์ได้ทุกครั้งที่ต้องการข้อมูลล่าสุด</div>
          {linkBox}
          <p className="text-sm text-muted">ไฟล์ต้องแชร์แบบ "ทุกคนที่มีลิงก์" ดูได้ ข้อมูลถูกดึงจาก Google มาที่เบราว์เซอร์นี้โดยตรง</p>
        </div>
        <div className="mb-1.5 text-sm font-semibold">วิธีที่ 2: ดาวน์โหลดเป็นไฟล์แล้วนำเข้า</div>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
          <li>เปิด Google Sheets <b>บันทึกผลการเรียน … (Responses)</b> ของสาขา ซึ่งมีชีต "รายการการเรียน/เรียนเสริม" และ "รายการการบ้าน" ไฟล์เดียวมีครบทุกกลุ่ม</li>
          <li>เลือกเมนู <b>ไฟล์ → ดาวน์โหลด → Microsoft Excel (.xlsx)</b></li>
          <li>กดปุ่มนำเข้าด้านบน เมื่อมีข้อมูลใหม่ให้ดาวน์โหลดและนำเข้าอีกครั้ง ระบบจะแทนที่ข้อมูลเดิม</li>
        </ol>
        <p className="mt-3 text-sm text-muted">ไฟล์ "รายงาน กลุ่ม" รายกลุ่มก็นำเข้าได้ แต่ไม่จำเป็นถ้าใช้ไฟล์รวมแล้ว และไม่ควรนำเข้าทั้งสองแบบพร้อมกันเพราะรายชื่อจะซ้ำ</p>
        <p className="mt-1 text-sm text-muted">ระบบอ่านเฉพาะเลขประจำตัว ชื่อ กลุ่ม และตารางรายวัน ข้อมูลอยู่ในเบราว์เซอร์เครื่องนี้เท่านั้น</p>
      </Card>
    );
  }

  const termInfo = shown[0]?.terms.find((t) => t.term === shown[0].currentTerm);
  return (
    <div className="space-y-4">
      <Card
        title="วิทันตสาสมาธิออนไลน์"
        hint={
          shown[0] && termInfo
            ? `เทอม ${shown[0].currentTerm} · ข้อมูล ณ ${thaiDate(shown[0].today, true)} ${shown[0].file.asOf.slice(11)} น. · จัดไปแล้ว ${fmt(termInfo.heldPoints)} จาก ${fmt(termInfo.maxPoints)} คะแนน · บันทึกบทท้าย ${thaiDate(termInfo.deadline, true)}`
            : undefined
        }
        actions={
          <>
            {linked.length > 0 && (
              <Button variant="primary" disabled={busy} onClick={() => onSync(linked.map((f) => f.sourceUrl!))}>{busy ? 'กำลังซิงก์…' : 'ซิงก์ข้อมูลล่าสุด'}</Button>
            )}
            {picker}
            <Button onClick={() => shown.forEach((a) => downloadText(`ออนไลน์_${a.file.branchCode || 'สาขา'}_${a.file.group.replace(/[, ]+/g, "-")}_${a.today}.csv`, toCsv(onlineCsvRows(a)), 'text/csv'))}>ดาวน์โหลดสรุป (CSV)</Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="นักศึกษา" value={items.length} sub={activeGroup === 'all' ? `${groups.length} กลุ่ม` : `กลุ่ม ${activeGroup}`} />
          <Stat label={ONLINE_STATUS_LABEL.eligible} value={count('eligible')} tone="ok" />
          <Stat label={ONLINE_STATUS_LABEL.safe} value={count('safe')} tone="brand" sub="เข้าเรียนที่เหลือครบก็ถึง 50" />
          <Stat label={ONLINE_STATUS_LABEL.makeup} value={count('makeup')} tone="warn" sub="การบ้านหรือเรียนเสริม" />
          <Stat label="ด่วนหรือเสี่ยง" value={count('urgent') + count('risk') + count('notEligible')} tone="danger" sub={`เริ่มภายใน ${ONLINE_URGENT_DAYS} วัน หรือชดเชยไม่พอ`} />
          <Stat label={`บทเรียนต่ำกว่า ${C.makeupFromPoints}`} value={watch} tone={watch ? 'danger' : 'neutral'} sub="พี่เลี้ยงติดตามใกล้ชิด" />
        </div>
        <p className="mt-3 text-sm text-muted">
          สถานะเป็นการประมาณของระบบระหว่างเทอม ไม่ใช่คำในประกาศ: <b>ตามทัน</b> = ยังไม่ถึง {C.examPointsPerTerm} แต่ถ้าเข้าเรียนที่เหลือครบจะถึง, <b>ต้องชดเชย</b> = เข้าเรียนที่เหลือครบแล้วยังขาด ต้องทำการบ้านหรือเรียนเสริมเพิ่ม
        </p>
        {mismatch > 0 && <div className="mt-3"><Notice tone="warn">มี {mismatch} คนที่ยอดจากตารางรายวันไม่ตรงกับยอดรวมในชีตของสาขา</Notice></div>}
      </Card>

      <Card
        title={`รายชื่อ (${list.length})`}
        hint="กดที่แถวเพื่อดูรายละเอียดและข้อความถึงนักศึกษา"
        actions={
          <>
            <select className={`${inputClass} w-auto`} value={activeGroup} onChange={(e) => setGroup(e.target.value)} aria-label="กลุ่ม">
              <option value="all">ทุกกลุ่ม</option>
              {groups.map((g) => (
                <option key={g} value={g}>กลุ่ม {g}</option>
              ))}
            </select>
          </>
        }
      >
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
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาเลขประจำตัวหรือชื่อ" aria-label="ค้นหาเลขประจำตัวหรือชื่อ" className={`${inputClass} max-w-56 sm:ml-auto`} />
        </div>
        {list.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{q ? 'ไม่พบเลขประจำตัวหรือชื่อที่ค้นหา' : filter === 'follow' ? 'ไม่มีคนที่ต้องติดตามในตอนนี้' : 'ไม่มีรายชื่อในสถานะนี้'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line text-ink-2">
                <tr>
                  <th className={th}>เลขประจำตัว</th>
                  <th className={th}>ชื่อ สกุล</th>
                  <th className={th}>กลุ่ม</th>
                  <th className={`${th} text-right`}>บทเรียน</th>
                  <th className={`${th} text-right`}>เรียนเสริม</th>
                  <th className={`${th} text-right`}>การบ้าน</th>
                  <th className={`${th} text-right`}>รวม</th>
                  <th className={`${th} text-right`}>ถ้าเข้าครบ</th>
                  <th className={`${th} text-right`}>ยังขาด</th>
                  <th className={th}>เริ่มชดเชยภายใน</th>
                  <th className={th}>สถานะ</th>
                </tr>
              </thead>
              <tbody>
                {list.map((item) => {
                  const { row, a } = item;
                  const r = row.current;
                  const key = `${a.file.id}:${row.student.seq}`;
                  return (
                    <FragmentRow key={key} item={item} open={open === key} onToggle={() => setOpen(open === key ? null : key)}>
                      <td className={`${td} num`}>{row.student.seq}</td>
                      <td className={`${td} font-semibold`}>{row.student.name}</td>
                      <td className={td}>{row.student.group}</td>
                      <td className={`${td} num text-right`}>{fmt(r.lessonPoints)}{r.missed.length > 0 && <span className="text-danger"> (−{r.missed.length})</span>}</td>
                      <td className={`${td} num text-right`}>{r.extraCounted}</td>
                      <td className={`${td} num text-right`}>{fmt(r.homeworkPoints)}</td>
                      <td className={`${td} num text-right font-semibold`}>{fmt(r.total)}</td>
                      <td className={`${td} num text-right`}>{fmt(r.projected)}</td>
                      <td className={`${td} num text-right`}>{r.need > 0 ? fmt(r.need) : '–'}</td>
                      <td className={td}>{r.need > 0 && r.startBy ? thaiDate(r.startBy, true) : '–'}</td>
                      <td className={td}>
                        <div className="flex flex-wrap gap-1">
                          <Badge tone={TONE[r.status]}>{ONLINE_STATUS_LABEL[r.status]}</Badge>
                          {r.watch && <Badge tone="danger">ต่ำกว่า {C.makeupFromPoints}</Badge>}
                        </div>
                      </td>
                    </FragmentRow>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="ดึงจากลิงก์ Google Sheets" hint='ไฟล์ต้องแชร์แบบ "ทุกคนที่มีลิงก์" ดูได้ ดึงครั้งแรกแล้วระบบจำลิงก์ไว้ ครั้งต่อไปกด "ซิงก์ข้อมูลล่าสุด" ได้เลย'>
        {linkBox}
      </Card>

      <Card title={`ไฟล์ที่นำเข้าแล้ว (${files.length})`} hint="ในไฟล์ไม่มีรุ่นและรหัสสาขา ใส่เองได้ ระบบจะจำไว้เมื่อนำเข้าไฟล์ใหม่มาแทน">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-ink-2">
              <tr>
                <th className={th}>กลุ่ม</th>
                <th className={th}>รุ่น</th>
                <th className={th}>รหัสสาขา</th>
                <th className={`${th} text-right`}>นักศึกษา</th>
                <th className={th}>ข้อมูล ณ</th>
                <th className={th}>ไฟล์</th>
                <th className={th} />
              </tr>
            </thead>
            <tbody>
              {analyses.map(({ file: f }) => (
                <tr key={f.id} className="border-b border-line last:border-0">
                  <td className={`${td} font-semibold`}>{f.group}</td>
                  <td className={`${td} w-28`}><input className={inputClass} defaultValue={f.gen} aria-label="รุ่น" onBlur={(e) => e.target.value.trim() !== f.gen && onUpdate(f.id, { gen: e.target.value.trim() })} /></td>
                  <td className={`${td} w-32`}><input className={inputClass} defaultValue={f.branchCode} aria-label="รหัสสาขา" onBlur={(e) => e.target.value.trim() !== f.branchCode && onUpdate(f.id, { branchCode: e.target.value.trim() })} /></td>
                  <td className={`${td} num text-right`}>{f.students.length}</td>
                  <td className={td}>{thaiDate(f.asOf.slice(0, 10))} {f.asOf.slice(11)} น.</td>
                  <td className={`${td} text-ink-2`}>
                    {f.fileName}
                    {f.sourceUrl && (
                      <div className="text-xs">
                        <a className="text-brand underline" href={f.sourceUrl} target="_blank" rel="noreferrer">เปิด Google Sheets ต้นทาง</a>
                      </div>
                    )}
                    {f.notes.map((n) => (
                      <div key={n} className="text-xs text-accent">{n}</div>
                    ))}
                  </td>
                  <td className={`${td} whitespace-nowrap`}>
                    {f.sourceUrl && <Button disabled={busy} onClick={() => onSync([f.sourceUrl!])}>ซิงก์</Button>}{' '}
                    <Button variant="danger" onClick={() => onDelete(f.id)}>ลบ</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <p className="text-xs text-muted">
        คิดตาม{C.source} สถานะระหว่างเทอมเป็นการประมาณโดยถือว่านักศึกษาเข้าเรียนที่เหลือครบ ผลสิทธิสอบจริงให้ยึดตามสาขาและสถาบัน
      </p>
    </div>
  );
}

function FragmentRow({ item, open, onToggle, children }: { item: Item; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <>
      <tr
        className="cursor-pointer border-b border-line hover:bg-subtle"
        onClick={onToggle}
        tabIndex={0}
        aria-expanded={open}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onToggle();
          }
        }}
      >
        {children}
      </tr>
      {open && (
        <tr className="border-b border-line">
          <td colSpan={11} className="p-2">
            <Detail item={item} />
          </td>
        </tr>
      )}
    </>
  );
}
