import { useRef, useState } from 'react';
import { COURSES, getCourse } from '../engine/courses';
import { RULE_SETS } from '../engine/rules';
import type { BranchFile } from '../engine/types';
import { Badge, Button, Card, inputClass, Notice, td, th } from './components';

interface Props {
  files: BranchFile[];
  busy: boolean;
  /** มีไฟล์รายงานกลุ่มออนไลน์อยู่ (สำรองและล้างข้อมูลรวมไฟล์เหล่านี้ด้วย) */
  hasOnline?: boolean;
  onImport: (files: File[]) => void;
  onUpdate: (id: string, patch: Partial<BranchFile>) => void;
  onDelete: (id: string) => void;
  onSample: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onClear: () => void;
}

export default function DataTab({ files, hasOnline = false, busy, onImport, onUpdate, onDelete, onSample, onBackup, onRestore, onClear }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const backupRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const small = `${inputClass} min-h-9 px-2 py-1`;
  return (
    <div className="space-y-4">
      <Card title="นำเข้าไฟล์บันทึกเวลาเรียนของสาขา" hint="สำหรับหลักสูตรระบบห้องเรียน (Onsite) ที่สาขาบันทึกด้วยแบบฟอร์ม 4.1 WP.ตารางบันทึกเวลาเรียนครูสมาธิ-วิทันตสาสมาธิ (.xlsx) เลือกได้หลายไฟล์พร้อมกัน ไฟล์ละ 1 สาขา">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            onImport([...e.dataTransfer.files]);
          }}
          className={`rounded-xl border-2 border-dashed p-6 text-center ${over ? 'border-brand bg-brand-soft' : 'border-line-strong bg-subtle'}`}
        >
          <p className="mb-3 text-sm text-ink-2">ลากไฟล์มาวางที่นี่ หรือ</p>
          <Button variant="primary" disabled={busy} onClick={() => fileRef.current?.click()}>{busy ? 'กำลังอ่านไฟล์…' : 'เลือกไฟล์ .xlsx'}</Button>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx"
            multiple
            hidden
            onChange={(e) => {
              onImport([...(e.target.files ?? [])]);
              e.target.value = '';
            }}
          />
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">
          <li>ไฟล์ถูกอ่านในเบราว์เซอร์เครื่องนี้เท่านั้น ไม่ถูกส่งไปที่ใด</li>
          <li>ระบบไม่เก็บเบอร์โทร ที่อยู่ วันเกิด การศึกษา อาชีพ และโรคประจำตัว เก็บเฉพาะรหัส ชื่อ และข้อมูลเวลาเรียน</li>
          <li>นำเข้าไฟล์ของสาขาเดิม รุ่นเดิม หลักสูตรเดิมอีกครั้ง ระบบจะแทนที่ข้อมูลชุดก่อน</li>
          <li>รุ่นที่มีตารางสอนในระบบ ระบบจะเทียบกับตาราง ณ "ข้อมูล ณ วันที่" ของไฟล์ (ตั้งเป็นวันที่นำเข้า แก้ได้ถ้าไฟล์เก่ากว่านั้น)</li>
        </ul>
      </Card>

      <Card
        title={`ไฟล์ที่นำเข้าแล้ว (${files.length})`}
        hint="แก้รุ่น หลักสูตร และสาขาได้ ถ้าระบบอ่านจากไฟล์มาไม่ตรง"
        actions={
          <>
            <Button onClick={onSample}>ใส่ข้อมูลตัวอย่าง</Button>
            <Button onClick={onBackup} disabled={!files.length && !hasOnline}>สำรองข้อมูล (.json)</Button>
            <Button onClick={() => backupRef.current?.click()}>กู้คืนจากไฟล์สำรอง</Button>
            <Button variant="danger" onClick={onClear} disabled={!files.length && !hasOnline}>ล้างข้อมูลทั้งหมด</Button>
            <input
              ref={backupRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onRestore(f);
                e.target.value = '';
              }}
            />
          </>
        }
      >
        {files.length ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line-strong bg-subtle text-left">
                  <th className={th}>รุ่น</th>
                  <th className={th}>หลักสูตร</th>
                  <th className={th}>รหัสสาขา</th>
                  <th className={th}>ชื่อสาขา</th>
                  <th className={th} title="ข้อมูลในไฟล์เป็นปัจจุบันถึงวันที่ใด ใช้เทียบกับตารางสอนของรุ่น">ข้อมูล ณ วันที่</th>
                  <th className={`${th} text-right`}>นักศึกษา</th>
                  <th className={th}>ไฟล์</th>
                  <th className={th} />
                </tr>
              </thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id} className="border-b border-line last:border-0">
                    <td className={td}>
                      <input aria-label="รุ่น" className={`${small} w-16`} defaultValue={f.gen} onBlur={(e) => e.target.value.trim() !== f.gen && onUpdate(f.id, { gen: e.target.value.trim() })} />
                    </td>
                    <td className={td}>
                      <select aria-label="หลักสูตร" className={`${small} min-w-44`} value={f.courseId} onChange={(e) => onUpdate(f.id, { courseId: e.target.value })}>
                        {COURSES.filter((c) => c.supported || c.id === f.courseId).map((c) => (
                          <option key={c.id} value={c.id}>{c.name}{c.supported ? '' : ' — ยังไม่รองรับ'}</option>
                        ))}
                      </select>
                    </td>
                    <td className={td}>
                      <input aria-label="รหัสสาขา" className={`${small} w-20`} defaultValue={f.branchCode} onBlur={(e) => e.target.value.trim() !== f.branchCode && onUpdate(f.id, { branchCode: e.target.value.trim() })} />
                    </td>
                    <td className={td}>
                      <input aria-label="ชื่อสาขา" className={`${small} min-w-40`} defaultValue={f.branchName} onBlur={(e) => e.target.value.trim() !== f.branchName && onUpdate(f.id, { branchName: e.target.value.trim() })} />
                    </td>
                    <td className={td}>
                      {f.isSample ? (
                        <span className="text-muted">–</span>
                      ) : (
                        <input aria-label="ข้อมูล ณ วันที่" type="date" className={`${small} w-40`} value={f.asOf ?? ''} onChange={(e) => onUpdate(f.id, { asOf: e.target.value || undefined })} />
                      )}
                    </td>
                    <td className={`${td} num text-right`}>{f.students.length}</td>
                    <td className={td}>
                      <div className="max-w-64 truncate" title={f.fileName}>{f.fileName}</div>
                      <div className="text-xs text-muted">
                        {new Date(f.importedAt).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' })} {f.isSample && <Badge>ตัวอย่าง</Badge>}
                      </div>
                      {f.notes.length > 0 && <div className="mt-1 text-xs text-accent">{f.notes.join(' · ')}</div>}
                    </td>
                    <td className={`${td} text-right`}>
                      <Button variant="danger" onClick={() => onDelete(f.id)}>ลบ</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">ยังไม่มีข้อมูล นำเข้าไฟล์ของสาขา หรือกด "ใส่ข้อมูลตัวอย่าง" เพื่อลองดูหน้าจอ</p>
        )}
        <div className="mt-3">
          <Notice>ไฟล์สำรอง (.json) มีรายชื่อนักศึกษา ให้เก็บรักษาเหมือนไฟล์ต้นฉบับของสาขา</Notice>
        </div>
      </Card>

      <Card title="กติกานับเวลาเรียนที่ระบบรองรับ" hint="หลักสูตรที่ใช้หนังสือครูสมาธิแต่นับเวลาเรียนต่างกัน เพิ่มเป็นชุดกติกาใหม่ได้โดยไม่กระทบชุดเดิม">
        {RULE_SETS.map((r) => (
          <div key={r.id} className="text-sm">
            <div className="font-semibold">{r.name}</div>
            <div className="mb-2 text-xs text-muted">ที่มา: {r.source}</div>
            <ul className="list-disc space-y-1 pl-5 text-ink-2">
              <li>คะแนนเต็ม {r.maxPoints}: หัวข้อบรรยาย 96 หัวข้อ และกิจกรรม ({r.activities.map((a) => `${a.short} ${a.points}`).join(', ')})</li>
              <li>เรียนต่างสาขา + เรียนเสริม นับรวมกันไม่เกิน {r.crossBranchCap} หัวข้อ · Hybrid ไม่เกิน {r.hybridCap} หัวข้อ · คะแนนรวมไม่เกิน {r.maxPoints}</li>
              <li>ชั่วโมงการเรียน = คะแนน × {r.hoursPerPoint} บวกการบ้านที่นับได้ไม่เกิน {r.homeworkCapHours} ชม. · มีสิทธิสอบเมื่อครบ {r.requiredHours} ชม.</li>
              <li>ใบขยัน: คะแนนที่สาขาต้นสังกัดรวมเรียนต่างสาขาไม่น้อยกว่า {r.honorMinPoints}</li>
              <li>ธงเตือนตามคู่มือ (แบบฟอร์มไม่ได้ตรวจ): เรียนที่สาขาต้นสังกัดต่ำกว่า {r.manual.homeMinPoints}%, ชดเชยทั้งที่มาเรียนไม่เกิน {r.manual.makeupMinPoints}%, ผู้โอนหน่วยได้ใบขยัน</li>
            </ul>
            <div className="mt-2 text-xs text-muted">ใช้กับ: {COURSES.filter((c) => c.ruleId === r.id && c.supported).map((c) => getCourse(c.id).name).join(' · ')}</div>
          </div>
        ))}
      </Card>
    </div>
  );
}
