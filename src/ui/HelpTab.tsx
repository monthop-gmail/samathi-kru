import type { ReactNode } from 'react';
import { RULE_WP41 as R } from '../engine/rules';
import { URGENT_SLACK_DAYS } from '../engine/plan';
import { ONLINE_CRITERIA as O } from '../engine/online';
import { Badge, Button, Card, type Tone } from './components';

type Go = (tab: 'overview' | 'branch' | 'plan' | 'register' | 'online' | 'data') => void;

function Term({ tone, label, children }: { tone: Tone; label: string; children: ReactNode }) {
  return (
    <li className="flex gap-2">
      <span className="w-32 shrink-0"><Badge tone={tone}>{label}</Badge></span>
      <span>{children}</span>
    </li>
  );
}

function Q({ q, children }: { q: string; children: ReactNode }) {
  return (
    <details className="border-b border-line py-2 last:border-0">
      <summary className="cursor-pointer font-semibold">{q}</summary>
      <div className="mt-1.5 text-ink-2">{children}</div>
    </details>
  );
}

export default function HelpTab({ onGo }: { onGo: Go }) {
  return (
    <div className="space-y-4 text-sm">
      <Card title="ระบบนี้ทำอะไร">
        <p className="text-ink-2">
          อ่านไฟล์ <b>4.1 WP.ตารางบันทึกเวลาเรียน</b> ของสาขา แล้วสรุปให้ว่าใครมีสิทธิสอบ ใครได้ใบขยัน ใครขาดหัวข้อไหน และใครต้องชดเชยเท่าไรจึงจะทัน
          ระบบไม่ได้แทนไฟล์ Excel ของสาขา สาขายังบันทึกเวลาเรียนใน Excel ตามเดิม แล้วนำไฟล์ล่าสุดมาเปิดดูที่นี่
        </p>
      </Card>

      <Card title="ใช้กับหลักสูตรไหน" hint="ระบบห้องเรียน (Onsite) กับออนไลน์ใช้เกณฑ์และไฟล์คนละแบบ จึงแยกแท็บกัน">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-line p-3">
            <div className="mb-1 flex items-center gap-2 font-semibold">ระบบห้องเรียน (Onsite) <Badge tone="ok">ระบบนี้รองรับ</Badge></div>
            <ul className="list-disc space-y-1 pl-5 text-ink-2">
              <li>ครูสมาธิ ภาคจันทร์-ศุกร์ และภาคเสาร์-อาทิตย์, วิทันตสาสมาธิ (Onsite)</li>
              <li>สาขาบันทึกเวลาเรียนในไฟล์ Excel แบบฟอร์ม 4.1</li>
              <li>คิดรวมทั้งหลักสูตร: ครบ {R.requiredHours} ชั่วโมงจึงมีสิทธิสอบ ตามสูตรในแบบฟอร์ม 4.1</li>
            </ul>
          </div>
          <div className="rounded-lg border border-line p-3">
            <div className="mb-1 flex items-center gap-2 font-semibold">วิทันตสาสมาธิออนไลน์ <Badge tone="ok">รองรับในแท็บออนไลน์</Badge></div>
            <ul className="list-disc space-y-1 pl-5 text-ink-2">
              <li>นักศึกษาบันทึกผ่าน Google Form คำตอบรวมอยู่ใน Google Sheets "บันทึกผลการเรียน (Responses)" ของสาขา</li>
              <li>คิดแยก {O.terms} เทอม เทอมละ {O.topicsPerTerm} หัวข้อ ต้องได้ {O.examPointsPerTerm} คะแนนในเทอมนั้นจึงมีสิทธิสอบ</li>
              <li>
                ดาวน์โหลดไฟล์นั้นเป็น .xlsx แล้วนำเข้าใน{' '}
                <button type="button" className="font-semibold text-brand underline" onClick={() => onGo('online')}>แท็บออนไลน์</button> ระบบบอกว่าใครต้องชดเชยเท่าไรและต้องเริ่มเมื่อไร
              </li>
            </ul>
          </div>
        </div>
        <details className="mt-3 rounded-lg border border-line px-3 py-2">
          <summary className="cursor-pointer font-semibold">เกณฑ์วิทันตสาสมาธิออนไลน์ที่แท็บออนไลน์ใช้คิด</summary>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2">
            <li>เข้าเรียน 1 หัวข้อได้ 1 คะแนน เทอมละ {O.topicsPerTerm} หัวข้อ</li>
            <li>
              กิจกรรม:{' '}
              {O.activities.map((a) => `${a.label} ${a.points} คะแนน`).join(', ')}
            </li>
            <li>เรียนเสริมหัวข้อละ 1 คะแนน นับได้ไม่เกิน {O.extraCapPerTerm} หัวข้อต่อเทอม (สาขาจัดเทอมละ {O.extraOfferedPerTerm} หัวข้อ)</li>
            <li>
              การบ้าน {O.homeworkSessionsPerPoint} ครั้งได้ 1 คะแนน (1 ครั้ง = เดินจงกรม 30 นาที + นั่งสมาธิ 30 นาที) วันจันทร์-ศุกร์ทำได้วันละ {O.homeworkPerWeekday} ครั้ง
              วันหยุดไม่เกิน {O.homeworkPerHoliday} ครั้ง
            </li>
            <li>ได้ {O.makeupFromPoints}-{O.examPointsPerTerm - 1} คะแนน ชดเชยด้วยเรียนเสริมหรือการบ้านให้ครบ {O.examPointsPerTerm} ได้ ถ้าแนวโน้มต่ำกว่า {O.makeupFromPoints} พี่เลี้ยงต้องติดตามใกล้ชิด</li>
            <li>
              มีคะแนนตั้งแต่ {O.earlyExam.minPoints} และเข้าเรียนตั้งแต่ {O.earlyExam.minTopics} หัวข้อ เข้าสอบก่อนได้ แล้วต้องทำให้ครบ {O.examPointsPerTerm} คะแนนภายใน {O.earlyExam.completeWithinDays} วันหลังบันทึกบทท้าย
            </li>
            <li>โอนไปรุ่นถัดไป: คะแนนรวม 2 เทอม {O.transfer.minTotal}-{O.transfer.maxTotal} โอนได้ {O.transfer.carried} คะแนน ต่ำกว่า {O.transfer.minTotal} โอนไม่ได้</li>
          </ul>
          <p className="mt-2 text-xs text-ink-3">ที่มา: {O.source} รายละเอียดและกรณีพิเศษให้ยึดประกาศฉบับเต็มของสถาบัน</p>
        </details>
      </Card>

      <Card title="เริ่มใช้ใน 3 ขั้น" actions={<Button variant="primary" onClick={() => onGo('data')}>ไปที่แท็บข้อมูล</Button>}>
        <ol className="list-decimal space-y-1.5 pl-5 text-ink-2">
          <li>
            ไปที่แท็บ <b>ข้อมูล</b> แล้วเลือกไฟล์ 4.1 ของสาขา (นามสกุล .xlsx) เลือกหลายไฟล์พร้อมกันได้ ไฟล์ละ 1 สาขา
          </li>
          <li>
            ตรวจ <b>รุ่น หลักสูตร รหัสสาขา ชื่อสาขา</b> ที่ระบบอ่านได้ในตาราง "ไฟล์ที่นำเข้าแล้ว" ถ้าไม่ตรงให้แก้ในตารางนั้น โดยเฉพาะหลักสูตร (ครูสมาธิ จ-ศ / ส-อา / วิทันตสาสมาธิ)
          </li>
          <li>
            ดูผลในแท็บ <b>ภาพรวม</b> และ <b>รายสาขา</b> เมื่อสาขาบันทึกเพิ่มใน Excel ให้นำเข้าไฟล์ล่าสุดอีกครั้ง ระบบจะแทนที่ข้อมูลเดิมของสาขานั้น
          </li>
        </ol>
        <p className="mt-2 text-muted">ยังไม่มีไฟล์ กด "ใส่ข้อมูลตัวอย่าง" ในแท็บข้อมูลเพื่อดูหน้าจอก่อนได้ ข้อมูลตัวอย่างเป็นข้อมูลสมมติและจะหายเมื่อนำเข้าไฟล์จริง</p>
      </Card>

      <Card title="แต่ละแท็บใช้ทำอะไร">
        <ul className="space-y-2 text-ink-2">
          <li>
            <b>ภาพรวม</b> — เลือกรุ่นและหลักสูตรที่มุมขวาบน เห็นจำนวนคนแต่ละสถานะ เทียบรายสาขา และกำหนดการที่เหลือของรุ่น
          </li>
          <li>
            <b>รายสาขา</b> — รายชื่อนักศึกษาพร้อมคะแนนและชั่วโมง กรองตามสถานะและค้นหาได้ <b>กดชื่อ</b> เพื่อดูที่มาของชั่วโมง ยอดรายเดือน หัวข้อที่ยังขาด และติ๊ก "เรียนทบทวน"
          </li>
          <li>
            <b>ตามให้จบ</b> — สำหรับพี่เลี้ยง บอกรายคนว่าต้องทำการบ้านหรือเรียนเสริมเท่าไร ต้องเริ่มไม่เกินวันไหน เรียงคนที่เร่งด่วนที่สุดไว้บน มีปุ่มคัดลอกข้อความไปส่งนักศึกษา
          </li>
          <li>
            <b>ผู้มีสิทธิสอบ</b> — รายชื่อเรียงคอลัมน์ตามแบบฟอร์มทะเบียนรายชื่อและคะแนนสอบ คัดลอกไปวางใน Excel หรือดาวน์โหลดได้
          </li>
          <li>
            <b>ข้อมูล</b> — นำเข้า ลบ สำรอง และกู้คืนข้อมูล
          </li>
        </ul>
      </Card>

      <Card title="ระบบคิดอย่างไร" hint="ตามสูตรในชีตสรุปบันทึกเวลาเรียนของแบบฟอร์ม 4.1">
        <ul className="list-disc space-y-1 pl-5 text-ink-2">
          <li>
            คะแนนเต็ม {R.maxPoints} = หัวข้อบรรยาย 96 หัวข้อ + กิจกรรม 4 คะแนน ({R.activities.map((a) => `${a.short} ${a.points}`).join(', ')})
          </li>
          <li>
            บวกเรียนต่างสาขาและเรียนเสริม (รวมกันไม่เกิน {R.crossBranchCap}) โอนหน่วย และ Hybrid (ไม่เกิน {R.hybridCap}) โดยคะแนนรวมไม่เกิน {R.maxPoints}
          </li>
          <li>
            ชั่วโมง = คะแนน × {R.hoursPerPoint} บวกการบ้านที่นับได้ไม่เกิน {R.homeworkCapHours} ชม.
          </li>
          <li>
            <b>มีสิทธิสอบ</b> เมื่อชั่วโมงรวมครบ {R.requiredHours}
          </li>
          <li>
            <b>ได้ใบขยัน</b> เมื่อคะแนนที่สาขาต้นสังกัดรวมเรียนต่างสาขาไม่น้อยกว่า {R.honorMinPoints} (ไม่นับเรียนเสริม Hybrid โอนหน่วย และการบ้าน)
          </li>
        </ul>
      </Card>

      <Card title="ความหมายของสถานะ">
        <ul className="space-y-2 text-ink-2">
          <Term tone="ok" label="มีสิทธิสอบ">ชั่วโมงครบ {R.requiredHours} แล้ว</Term>
          <Term tone="brand" label="ตามทัน">ยังไม่ครบ แต่ไม่ขาดเมื่อเทียบกับหัวข้อที่สาขาสอนไปแล้ว</Term>
          <Term tone="warn" label="ต้องชดเชย">ขาดอยู่ แต่ยังชดเชยด้วยการบ้านหรือเรียนเสริมได้ทัน</Term>
          <Term tone="danger" label="เสี่ยงไม่ทัน">ขาดเกินกว่าที่ชดเชยได้ตามเพดานของหลักสูตร</Term>
          <Term tone="danger" label="ไม่มีสิทธิสอบ">จบหลักสูตรแล้วและชั่วโมงไม่ครบ</Term>
          <Term tone="neutral" label="เรียนทบทวน">สาขาระบุว่าเคยเรียนรุ่นก่อนแล้ว ไม่ต้องสอบและไม่ได้ใบขยัน</Term>
          <Term tone="warn" label="ต้องตรวจ">มีจุดที่ควรดู เช่น ผลในชีตสรุปของไฟล์ไม่ตรงกับที่ระบบคำนวณ หรือเข้าเกณฑ์ในคู่มือที่แบบฟอร์มไม่ได้ตรวจ กดชื่อเพื่ออ่านรายละเอียด</Term>
        </ul>
        <p className="mt-2 text-muted">
          "ตามทัน / ต้องชดเชย / เสี่ยงไม่ทัน" เป็นค่าประมาณระหว่างเรียน ครูสมาธิรุ่นที่มีตารางสอนในระบบจะเทียบกับตารางจริง ณ วันที่ของข้อมูล รุ่นอื่นประมาณจากหัวข้อล่าสุดที่มีผู้เข้าเรียน
        </p>
      </Card>

      <Card title="คำถามที่พบบ่อย">
        <Q q="ข้อมูลนักศึกษาถูกส่งไปที่ไหนไหม">
          ไม่ ไฟล์ถูกอ่านและเก็บในเบราว์เซอร์ของเครื่องที่ใช้เปิดเท่านั้น ระบบไม่มีเซิร์ฟเวอร์เก็บข้อมูล และไม่เก็บเบอร์โทร ที่อยู่ วันเกิด การศึกษา อาชีพ และโรคประจำตัว
        </Q>
        <Q q="เปิดจากเครื่องอื่นหรือเบราว์เซอร์อื่นแล้วไม่เห็นข้อมูล">
          เป็นปกติ เพราะข้อมูลอยู่ในเบราว์เซอร์ของแต่ละเครื่อง ให้นำเข้าไฟล์ใหม่ หรือกด "สำรองข้อมูล" จากเครื่องเดิมแล้ว "กู้คืนจากไฟล์สำรอง" ที่เครื่องใหม่ ไฟล์สำรองมีรายชื่อนักศึกษา ให้เก็บเหมือนไฟล์ต้นฉบับ
        </Q>
        <Q q="นำเข้าไฟล์ไม่ได้">
          ตรวจว่าเป็นไฟล์ .xlsx ตามแบบฟอร์ม 4.1 (มีชีต "ข้อมูลนักศึกษา" และ "หัวข้อที่เรียน") และมีรายชื่อนักศึกษาแล้ว ไฟล์ .xls ให้เปิดใน Excel แล้วบันทึกเป็น .xlsx ก่อน ระบบยังไม่อ่านใบบันทึกการบ้าน 6.1
        </Q>
        <Q q="รุ่น หลักสูตร หรือชื่อสาขาไม่ถูก">
          แก้ได้ในแท็บข้อมูล ระบบอ่านรุ่นและสาขาจากหัวชีต "ข้อมูลนักศึกษา" ถ้าในไฟล์ไม่ได้กรอกช่อง "สาขาที่" ระบบจะไม่รู้ชื่อสาขา ส่วนหลักสูตรเป็นการเดาจากหัวตาราง ควรตรวจทุกครั้ง
        </Q>
        <Q q="มีนักศึกษาเรียนทบทวน">
          ไปที่แท็บรายสาขา กดชื่อคนนั้น แล้วติ๊ก "เรียนทบทวน" คนนั้นจะไม่นับเป็นผู้มีสิทธิสอบ ไม่ได้ใบขยัน และไม่อยู่ในรายการที่ต้องตาม ระบบจำไว้แม้นำเข้าไฟล์ล่าสุดทับ
        </Q>
        <Q q="แท็บตามให้จบไม่บอกวันที่ต้องเริ่มทำการบ้าน">
          ระบบรู้วันสุดท้ายของหลักสูตรเฉพาะรุ่นที่มีตารางสอนในระบบ รุ่นหรือหลักสูตรอื่นให้กรอก "วันสุดท้ายของหลักสูตร" ที่ด้านบนของแท็บนั้น ป้าย "เร่งทำการบ้าน" หมายถึงเหลือเวลาเผื่อไม่เกิน {URGENT_SLACK_DAYS} วัน
        </Q>
        <Q q="ผลในระบบไม่ตรงกับไฟล์ของสาขา">
          ดูป้าย "ต้องตรวจ" ที่ชื่อคนนั้นก่อน แล้วแจ้งผู้ดูแลระบบพร้อมชื่อสาขา รุ่น ลำดับที่ของนักศึกษา และสิ่งที่เห็นต่าง พร้อมเลขรุ่นของระบบที่ท้ายหน้า
        </Q>
        <Q q="ใช้ตอนไม่มีอินเทอร์เน็ตได้ไหม">
          ได้ หลังเปิดครั้งแรกแล้วระบบทำงานออฟไลน์ได้ และติดตั้งเป็นแอปบนเครื่องได้จากเมนูของเบราว์เซอร์ เมื่อมีรุ่นใหม่ ให้ปิดแล้วเปิดใหม่หนึ่งครั้ง
        </Q>
      </Card>

      <p className="text-center text-xs text-muted">
        ผลที่ใช้ยื่นจริงให้ยึดตามประกาศของสาขาและสถาบัน · รุ่นของระบบ {__APP_VERSION__} ({__APP_COMMIT__})
      </p>
    </div>
  );
}
