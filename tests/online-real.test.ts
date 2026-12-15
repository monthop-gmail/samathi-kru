import { describe, expect, it } from 'vitest';
import { analyzeOnline, isOnlineReport, parseOnlineReport } from '../src/engine/online';

/**
 * เทียบผลของระบบกับยอดในไฟล์รายงานกลุ่มจริงของสาขาออนไลน์ (ไม่รันใน CI เพราะ repo ไม่มีไฟล์ของสาขา)
 * วิธีใช้: SAMATHI_ONLINE_FILES=/path/a.xlsx,/path/b.xlsx npm test
 */
const paths = (process.env.SAMATHI_ONLINE_FILES ?? '').split(',').filter(Boolean);

describe.skipIf(!paths.length)('เทียบกับไฟล์รายงานกลุ่มจริง', () => {
  it('ยอดบทเรียน เรียนเสริม และการบ้าน ตรงกับชีตของสาขาทุกคน', async () => {
    const { default: readXlsxFile } = await import('read-excel-file/node');
    for (const path of paths) {
      const sheets = (await readXlsxFile(path)) as unknown as { sheet: string; data: unknown[][] }[];
      expect(isOnlineReport(sheets)).toBe(true);
      const a = analyzeOnline({ ...parseOnlineReport(sheets, path), id: 'real', importedAt: '' });
      const t = a.totals;
      console.log(
        `${a.file.group}: ${t.students} คน ข้อมูล ณ ${a.file.asOf} เทอม ${a.currentTerm} จัดแล้ว ${a.terms[0].heldPoints}/${a.terms[0].maxPoints} บันทึกบทท้าย ${a.terms[0].deadline}`,
        `| ครบ ${t.eligible} ถึงแน่ ${t.safe} ชดเชย ${t.makeup} ด่วน ${t.urgent} เสี่ยง ${t.risk} | ต่ำกว่า 38 ${t.watch} | ไม่ตรงชีต ${t.mismatch}`,
        a.file.notes,
      );
      expect(t.mismatch).toBe(0);
    }
  });
});
