import { useState } from 'react';
import type { BranchAnalysis } from '../engine/analyze';
import { examRegisterRows, exportFileName, toCsv } from '../engine/exporter';
import { downloadText } from '../io/readFile';
import { Button, Card, Notice, td, th } from './components';
import { branchLabel } from './OverviewTab';

export default function RegisterTab({ a }: { a: BranchAnalysis }) {
  const [copied, setCopied] = useState(false);
  const rows = examRegisterRows(a);
  const [head, ...body] = rows;
  const copy = async () => {
    // คั่นด้วยแท็บ วางลงในแบบฟอร์ม Excel ได้ตรงคอลัมน์
    await navigator.clipboard.writeText(body.map((r) => r.join('\t')).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const noEN = a.rows.filter((r) => r.res.examEligible && (!r.rec.firstEN || !r.rec.lastEN)).length;
  return (
    <Card
      title={`รายชื่อผู้มีสิทธิสอบ — ${branchLabel(a)} รุ่น ${a.file.gen || '-'}`}
      hint="เรียงคอลัมน์ตามแบบฟอร์มทะเบียนรายชื่อนักศึกษาและคะแนนสอบ (ส่วนที่สาขากรอก) ชื่อภาษาอังกฤษเป็นตัวพิมพ์ใหญ่"
      actions={
        <>
          <Button onClick={copy} disabled={!body.length}>{copied ? 'คัดลอกแล้ว' : 'คัดลอกไปวางใน Excel'}</Button>
          <Button variant="primary" disabled={!body.length} onClick={() => downloadText(exportFileName(a, 'ผู้มีสิทธิสอบ'), toCsv(rows), 'text/csv')}>ดาวน์โหลด CSV</Button>
        </>
      }
    >
      <div className="mb-3 space-y-2">
        {!a.branch.finished && (
          <Notice tone="warn" title="ยังไม่จบหลักสูตร">
            รายชื่อนี้มีเฉพาะผู้ที่ชั่วโมงครบ {a.rule.requiredHours} แล้ว ณ ข้อมูลในไฟล์ ให้นำเข้าไฟล์ล่าสุดอีกครั้งหลังปัจฉิมนิเทศก่อนส่งทะเบียน
          </Notice>
        )}
        {a.totals.review > 0 && <Notice>ไม่รวมผู้เรียนทบทวน {a.totals.review} คน ซึ่งไม่ต้องสอบ</Notice>}
        {noEN > 0 && <Notice tone="warn">มีผู้มีสิทธิสอบ {noEN} คนที่ยังไม่มีชื่อหรือนามสกุลภาษาอังกฤษ ซึ่งต้องใช้ออกใบประกาศนียบัตร</Notice>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line-strong bg-subtle text-left">
              {head.map((h) => (
                <th key={String(h)} className={th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {body.map((r) => (
              <tr key={String(r[0])} className="border-b border-line last:border-0">
                {r.map((c, i) => (
                  <td key={i} className={`${td} ${i < 2 ? 'num' : ''}`}>{c}</td>
                ))}
              </tr>
            ))}
            {!body.length && (
              <tr>
                <td colSpan={head.length} className="px-3 py-6 text-center text-muted">ยังไม่มีผู้ที่ชั่วโมงครบตามเกณฑ์สิทธิสอบ</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
