import { describe, expect, it } from 'vitest';
import { analyzeBranch } from '../src/engine/analyze';
import { parseWorkbook, type RawSheet } from '../src/engine/format';

/**
 * เทียบผลของระบบกับค่าที่ Excel คำนวณไว้ในไฟล์จริง (ไม่รันใน CI เพราะ repo ไม่มีไฟล์ของสาขา)
 * วิธีใช้: SAMATHI_KRU_FILE=/path/to/4.1-ของสาขา.xlsx npm test
 */
const path = process.env.SAMATHI_KRU_FILE;

describe.skipIf(!path)('เทียบกับไฟล์จริง', () => {
  it('คะแนน ชั่วโมง สิทธิสอบ และใบขยัน ตรงกับชีตสรุปทุกคน', async () => {
    const { default: readXlsxFile } = await import('read-excel-file/node');
    const sheets = (await readXlsxFile(path!)) as unknown as RawSheet[];
    const a = analyzeBranch({ ...parseWorkbook(sheets, path!), id: 'real', importedAt: '' });
    expect(a.rows.length).toBeGreaterThan(0);
    const diffs: string[] = [];
    for (const { rec, res } of a.rows) {
      const s = rec.sheet;
      if (!s) continue;
      const exam = s.exam === 'มีสิทธิ';
      const honor = s.honor === 'ได้';
      if (exam !== res.examEligible || honor !== res.honor || (s.points ?? 0) !== res.points || (s.hours ?? 0) !== res.totalHours) {
        diffs.push(`#${rec.seq} excel=${s.points}/${s.hours}/${s.exam}/${s.honor} ระบบ=${res.points}/${res.totalHours}/${res.examEligible}/${res.honor}`);
      }
    }
    console.log(`เทียบ ${a.rows.length} คน: มีสิทธิสอบ ${a.totals.eligible} ได้ใบขยัน ${a.totals.honor} ต่างกัน ${diffs.length}`);
    expect(diffs).toEqual([]);
  });
});
