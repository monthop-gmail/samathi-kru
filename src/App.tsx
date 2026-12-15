import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { clearFiles, deleteFile, deleteOnline, exportBackup, importBackup, listFiles, listOnline, newId, saveFile, saveOnline } from './data/db';
import { analyzeBranch, type BranchAnalysis, genSortKey } from './engine/analyze';
import { COURSES, getCourse } from './engine/courses';
import { ImportError } from './engine/format';
import type { OnlineFile } from './engine/online';
import { generateSample, SAMPLE_SPECS } from './engine/sample';
import { localToday } from './engine/schedules';
import type { BranchFile } from './engine/types';
import { downloadText, fetchSheetAsFile, readBranchFile, sheetIdFromUrl } from './io/readFile';
import BranchTab from './ui/BranchTab';
import { Button, Card, inputClass, Notice } from './ui/components';
import DataTab from './ui/DataTab';
import HelpTab from './ui/HelpTab';
import OnlineTab from './ui/OnlineTab';
import OverviewTab, { branchLabel } from './ui/OverviewTab';
import PlanTab from './ui/PlanTab';
import RegisterTab from './ui/RegisterTab';

const TABS = [
  { id: 'overview', label: 'ภาพรวม' },
  { id: 'branch', label: 'รายสาขา' },
  { id: 'plan', label: 'ตามให้จบ' },
  { id: 'register', label: 'ผู้มีสิทธิสอบ' },
  { id: 'online', label: 'ออนไลน์' },
  { id: 'data', label: 'ข้อมูล' },
  { id: 'help', label: 'วิธีใช้' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const tabFromHash = (): TabId => {
  const h = window.location.hash.replace('#', '');
  return TABS.some((t) => t.id === h) ? (h as TabId) : 'overview';
};

type Message = { tone: 'ok' | 'warn' | 'danger'; text: string; details?: string[] };

const sameSlot = (a: BranchFile, b: Pick<BranchFile, 'gen' | 'courseId' | 'branchCode' | 'branchName'>) =>
  a.gen === b.gen && a.courseId === b.courseId && a.branchCode === b.branchCode && a.branchName === b.branchName;

/** ไฟล์รายงานกลุ่มไม่มีรุ่นและรหัสสาขา จึงถือว่าเป็นกลุ่มเดิมเมื่อชื่อกลุ่มตรงกันและรายชื่อซ้ำกันเกินครึ่ง */
const sameOnlineGroup = (a: OnlineFile, b: Pick<OnlineFile, 'group' | 'students'>) => {
  if (a.group !== b.group) return false;
  const names = new Set(a.students.map((s) => s.name));
  return b.students.filter((s) => names.has(s.name)).length * 2 >= b.students.length;
};

export default function App() {
  const [files, setFiles] = useState<BranchFile[]>([]);
  const [online, setOnline] = useState<OnlineFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [gen, setGen] = useState<string | null>(null);
  const [courseId, setCourseId] = useState('all');
  const [fileId, setFileId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const reload = useCallback(async () => {
    setFiles(await listFiles());
    setOnline(await listOnline());
  }, []);

  useEffect(() => {
    reload()
      .catch(() => setMessage({ tone: 'danger', text: 'เปิดที่เก็บข้อมูลในเบราว์เซอร์ไม่ได้ ตรวจว่าไม่ได้ใช้โหมดส่วนตัวที่ปิดการเก็บข้อมูล' }))
      .finally(() => setLoading(false));
  }, [reload]);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const goTab = (id: TabId) => {
    window.location.hash = id;
    setTab(id);
  };

  // คำนวณใหม่เฉพาะไฟล์ที่เปลี่ยน
  const cache = useRef(new Map<string, { file: BranchFile; analysis: BranchAnalysis }>());
  const analyses = useMemo(() => {
    const alive = new Set(files.map((f) => f.id));
    for (const id of cache.current.keys()) if (!alive.has(id)) cache.current.delete(id);
    return files.map((f) => {
      const hit = cache.current.get(f.id);
      if (hit && hit.file === f) return hit.analysis;
      const analysis = analyzeBranch(f);
      cache.current.set(f.id, { file: f, analysis });
      return analysis;
    });
  }, [files]);

  const gens = useMemo(() => [...new Set(files.map((f) => f.gen))].sort((a, b) => genSortKey(a) - genSortKey(b) || a.localeCompare(b, 'th')), [files]);
  const activeGen = gen !== null && gens.includes(gen) ? gen : (gens.at(-1) ?? null);
  const inGen = analyses.filter((a) => a.file.gen === activeGen);
  const coursesInGen = COURSES.filter((c) => inGen.some((a) => a.file.courseId === c.id));
  const activeCourse = courseId !== 'all' && coursesInGen.some((c) => c.id === courseId) ? courseId : 'all';
  const visible = inGen.filter((a) => activeCourse === 'all' || a.file.courseId === activeCourse);
  const current = visible.find((a) => a.file.id === fileId) ?? visible[0] ?? null;

  /** sourceUrls: ลิงก์ Google Sheets ของไฟล์ลำดับเดียวกันใน picked (ถ้าดึงมาจากลิงก์) */
  const handleImport = async (picked: File[], sourceUrls: (string | undefined)[] = [], preFailed: string[] = []) => {
    if (!picked.length && !preFailed.length) return;
    setBusy(true);
    const ok: string[] = [];
    const failed: string[] = [...preFailed];
    let list = await listFiles();
    let onlineList = await listOnline();
    let importedOnline = false;
    let importedOnsite = false;
    for (const [n, file] of picked.entries()) {
      const sourceUrl = sourceUrls[n];
      try {
        const read = await readBranchFile(file);
        if (read.kind === 'online') {
          const sid = sourceUrl ? sheetIdFromUrl(sourceUrl) : null;
          const old = (sid && onlineList.find((f) => f.sourceUrl && sheetIdFromUrl(f.sourceUrl) === sid)) || onlineList.find((f) => sameOnlineGroup(f, read.file));
          const link = sourceUrl ?? old?.sourceUrl;
          const saved: OnlineFile = { ...read.file, id: old?.id ?? newId(), importedAt: new Date().toISOString(), gen: old?.gen || read.file.gen, branchCode: old?.branchCode || read.file.branchCode, ...(link ? { sourceUrl: link } : {}) };
          await saveOnline(saved);
          onlineList = [...onlineList.filter((f) => f.id !== saved.id), saved];
          ok.push(`${file.name}: วิทันตสาสมาธิออนไลน์ กลุ่ม ${saved.group} ${saved.students.length} คน${old ? ' (แทนที่ข้อมูลเดิม)' : ''}`);
          importedOnline = true;
          continue;
        }
        const parsed = read.file;
        importedOnsite = true;
        const old = list.find((f) => !f.isSample && sameSlot(f, parsed));
        // ค่าที่ผู้ใช้ระบุเองในระบบ (เรียนทบทวน, วันสุดท้ายของหลักสูตร) ต้องอยู่ต่อเมื่อนำเข้าไฟล์ใหม่ทับ
        const saved: BranchFile = {
          ...parsed,
          id: old?.id ?? newId(),
          importedAt: new Date().toISOString(),
          asOf: localToday(),
          ...(old?.reviewIds ? { reviewIds: old.reviewIds } : {}),
          ...(old?.endDate ? { endDate: old.endDate } : {}),
        };
        await saveFile(saved);
        list = [...list.filter((f) => f.id !== saved.id), saved];
        ok.push(`${file.name}: รุ่น ${saved.gen || '-'} ${getCourse(saved.courseId).short} สาขา ${saved.branchCode || saved.branchName || '-'} ${saved.students.length} คน${old ? ' (แทนที่ข้อมูลเดิม)' : ''}`);
        setGen(saved.gen);
        setFileId(saved.id);
      } catch (e) {
        failed.push(`${file.name}: ${e instanceof ImportError ? e.message : 'อ่านไฟล์ไม่ได้ ไฟล์อาจเสียหายหรือไม่ใช่ .xlsx'}`);
      }
    }
    // เมื่อมีข้อมูลจริงแล้ว เอาข้อมูลตัวอย่างออกเพื่อไม่ให้ปนกัน
    if (importedOnsite) await Promise.all(list.filter((f) => f.isSample).map((f) => deleteFile(f.id)));
    await reload();
    setBusy(false);
    setMessage({
      tone: failed.length ? (ok.length ? 'warn' : 'danger') : 'ok',
      text: `${sourceUrls.length || preFailed.length ? 'ซิงก์' : 'นำเข้า'}สำเร็จ ${ok.length} ไฟล์${failed.length ? ` ไม่สำเร็จ ${failed.length} ไฟล์` : ''}`,
      details: [...failed, ...ok],
    });
    if (importedOnline && !importedOnsite) goTab('online');
  };

  /** ดึงไฟล์จากลิงก์ Google Sheets แล้วนำเข้าเหมือนไฟล์ที่เลือกเอง */
  const handleSync = async (urls: string[]) => {
    const list = [...new Set(urls.map((u) => u.trim()).filter(Boolean))];
    if (!list.length) return;
    setBusy(true);
    const got: File[] = [];
    const from: string[] = [];
    const failed: string[] = [];
    for (const url of list) {
      try {
        got.push(await fetchSheetAsFile(url));
        from.push(url);
      } catch (e) {
        failed.push(`${url.slice(0, 70)}: ${e instanceof ImportError ? e.message : 'ดึงข้อมูลจากลิงก์ไม่ได้'}`);
      }
    }
    await handleImport(got, from, failed);
  };

  const updateOnline = async (id: string, patch: Partial<OnlineFile>) => {
    const f = online.find((x) => x.id === id);
    if (!f) return;
    await saveOnline({ ...f, ...patch });
    await reload();
  };

  const removeOnline = async (id: string) => {
    const f = online.find((x) => x.id === id);
    if (!f || !window.confirm(`ลบข้อมูลของ "${f.fileName}"?`)) return;
    await deleteOnline(id);
    await reload();
  };

  const updateFile = async (id: string, patch: Partial<BranchFile>) => {
    const f = files.find((x) => x.id === id);
    if (!f) return;
    await saveFile({ ...f, ...patch });
    await reload();
  };

  const loadSample = async () => {
    await Promise.all(files.filter((f) => f.isSample).map((f) => deleteFile(f.id)));
    for (const spec of SAMPLE_SPECS) await saveFile({ ...generateSample(spec), id: newId(), importedAt: new Date().toISOString() });
    await reload();
    setGen(null);
    setMessage({ tone: 'ok', text: 'ใส่ข้อมูลตัวอย่างแล้ว เป็นข้อมูลสังเคราะห์ทั้งหมด และจะถูกเอาออกเมื่อนำเข้าไฟล์จริง' });
    goTab('overview');
  };

  const backup = async () => {
    const b = await exportBackup();
    downloadText(`samathi-kru-backup-${b.exportedAt.slice(0, 10)}.json`, JSON.stringify(b), 'application/json');
  };

  const restore = async (file: File) => {
    try {
      const n = await importBackup(JSON.parse(await file.text()));
      await reload();
      setMessage({ tone: 'ok', text: `กู้คืนข้อมูล ${n} ไฟล์แล้ว` });
    } catch (e) {
      setMessage({ tone: 'danger', text: e instanceof Error && !(e instanceof SyntaxError) ? e.message : 'อ่านไฟล์สำรองไม่ได้' });
    }
  };

  const clearAll = async () => {
    if (!window.confirm('ล้างข้อมูลทั้งหมดในเบราว์เซอร์เครื่องนี้? ควรสำรองข้อมูลก่อน')) return;
    await clearFiles();
    await reload();
    setMessage({ tone: 'ok', text: 'ล้างข้อมูลทั้งหมดแล้ว' });
  };

  const removeFile = async (id: string) => {
    const f = files.find((x) => x.id === id);
    if (!f || !window.confirm(`ลบข้อมูลของ "${f.fileName}"?`)) return;
    await deleteFile(id);
    await reload();
  };

  const hasSample = files.some((f) => f.isSample);
  const needsFile = tab === 'branch' || tab === 'register' || tab === 'plan';

  return (
    <div className="mx-auto max-w-7xl px-3 pb-16 sm:px-5">
      <header className="no-print flex flex-wrap items-end justify-between gap-3 py-4">
        <div>
          <h1 className="text-xl font-bold sm:text-2xl">สรุปเวลาเรียนหลักสูตรครูสมาธิ</h1>
          <p className="text-sm text-muted">ครูสมาธิ · วิทันตสาสมาธิ ทั้งระบบห้องเรียนและออนไลน์ — ข้อมูลอยู่ในเบราว์เซอร์เครื่องนี้เท่านั้น</p>
        </div>
        {files.length > 0 && tab !== 'online' && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-ink-2">รุ่น</span>
              <select className={`${inputClass} min-w-24`} value={activeGen ?? ''} onChange={(e) => setGen(e.target.value)}>
                {gens.map((g) => (
                  <option key={g} value={g}>{g ? `รุ่น ${g}` : 'ไม่ระบุรุ่น'}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-ink-2">หลักสูตร</span>
              <select className={`${inputClass} min-w-44`} value={activeCourse} onChange={(e) => setCourseId(e.target.value)}>
                <option value="all">ทุกหลักสูตร</option>
                {coursesInGen.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            {needsFile && visible.length > 0 && (
              <label className="text-sm">
                <span className="mb-1 block font-semibold text-ink-2">สาขา</span>
                <select className={`${inputClass} min-w-52`} value={current?.file.id ?? ''} onChange={(e) => setFileId(e.target.value)}>
                  {visible.map((a) => (
                    <option key={a.file.id} value={a.file.id}>{branchLabel(a)} · {getCourse(a.file.courseId).short}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        )}
      </header>

      <nav className="no-print mb-4 flex gap-1 overflow-x-auto border-b border-line" aria-label="เมนูหลัก">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => goTab(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`-mb-px border-b-2 px-3.5 py-2.5 text-sm font-semibold whitespace-nowrap ${tab === t.id ? 'border-brand text-brand' : 'border-transparent text-muted hover:text-ink'}`}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <div className="space-y-4">
        {message && (
          <Notice tone={message.tone} title={message.text}>
            {message.details && message.details.length > 0 && (
              <ul className="list-disc pl-5">
                {message.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
            <button type="button" className="mt-1 text-xs font-semibold underline" onClick={() => setMessage(null)}>ปิดข้อความ</button>
          </Notice>
        )}
        {tab !== 'help' && tab !== 'online' && visible.some((a) => !getCourse(a.file.courseId).supported) && (
          <Notice tone="danger" title="มีไฟล์ที่ตั้งเป็นหลักสูตรวิทันตสาสมาธิ (Online)">
            ไฟล์นั้นเป็นแบบฟอร์ม 4.1 ผลจึงคิดตามเกณฑ์ระบบห้องเรียน ใช้กับหลักสูตรออนไลน์ไม่ได้ หลักสูตรออนไลน์ให้นำเข้าไฟล์รายงานกลุ่มในแท็บออนไลน์
            ถ้าเป็นหลักสูตรระบบห้องเรียน ให้แก้หลักสูตรในแท็บข้อมูล
          </Notice>
        )}
        {hasSample && tab !== 'data' && tab !== 'help' && <Notice tone="warn">กำลังแสดงข้อมูลตัวอย่างที่สังเคราะห์ขึ้น ไม่ใช่ข้อมูลนักศึกษาจริง</Notice>}

        {loading ? (
          <p className="py-10 text-center text-muted">กำลังโหลด…</p>
        ) : tab === 'data' ? (
          <DataTab files={files} hasOnline={online.length > 0} busy={busy} onImport={(f) => handleImport(f)} onUpdate={updateFile} onDelete={removeFile} onSample={loadSample} onBackup={backup} onRestore={restore} onClear={clearAll} />
        ) : tab === 'help' ? (
          <HelpTab onGo={(id) => goTab(id)} />
        ) : tab === 'online' ? (
          <OnlineTab files={online} busy={busy} onImport={(f) => handleImport(f)} onSync={handleSync} onUpdate={updateOnline} onDelete={removeOnline} />
        ) : !files.length ? (
          <Card title="เริ่มใช้งาน">
            <p className="mb-3 text-sm text-ink-2">
              นำเข้าไฟล์ "4.1 WP.ตารางบันทึกเวลาเรียน" ของแต่ละสาขา ระบบจะสรุปคะแนนการเรียน ชั่วโมง สิทธิสอบ และใบขยันตามสูตรของแบบฟอร์ม พร้อมบอกว่าใครตามทันหรือต้องชดเชยระหว่างเรียน
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => goTab('data')}>นำเข้าไฟล์ของสาขา</Button>
              <Button onClick={loadSample}>ลองด้วยข้อมูลตัวอย่าง</Button>
              <Button onClick={() => goTab('help')}>อ่านวิธีใช้</Button>
            </div>
          </Card>
        ) : tab === 'overview' ? (
          <OverviewTab
            list={visible}
            onOpen={(id) => {
              setFileId(id);
              goTab('branch');
            }}
          />
        ) : current ? (
          tab === 'branch' ? (
            <BranchTab
              key={current.file.id}
              a={current}
              onToggleReview={(key) => {
                const cur = current.file.reviewIds ?? [];
                void updateFile(current.file.id, { reviewIds: cur.includes(key) ? cur.filter((k) => k !== key) : [...cur, key] });
              }}
            />
          ) : tab === 'plan' ? (
            <PlanTab key={current.file.id} a={current} onEndDate={(endDate) => updateFile(current.file.id, { endDate })} />
          ) : (
            <RegisterTab key={current.file.id} a={current} />
          )
        ) : (
          <p className="py-10 text-center text-muted">ไม่มีไฟล์ในรุ่นและหลักสูตรที่เลือก</p>
        )}
      </div>

      <footer className="mt-10 text-center text-xs text-muted">
        samathi-kru รุ่น {__APP_VERSION__} ({__APP_COMMIT__}) · คำนวณตามสูตรของแบบฟอร์ม ผลที่ใช้ยื่นจริงให้ยึดตามประกาศของสาขาและสถาบัน
      </footer>
    </div>
  );
}
