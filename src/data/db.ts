import Dexie, { type Table } from 'dexie';
import type { OnlineFile } from '../engine/online';
import type { BranchFile } from '../engine/types';

/** ข้อมูลทุกไฟล์เก็บใน IndexedDB ของเบราว์เซอร์เครื่องนี้เท่านั้น ไม่ส่งออกไปที่ใด */
class KruDB extends Dexie {
  files!: Table<BranchFile, string>;
  /** ไฟล์รายงานกลุ่มของหลักสูตรออนไลน์ */
  online!: Table<OnlineFile, string>;
  constructor() {
    super('samathi-kru');
    this.version(1).stores({ files: 'id, gen, courseId, branchCode' });
    this.version(2).stores({ files: 'id, gen, courseId, branchCode', online: 'id' });
  }
}

export const db = new KruDB();

export const listFiles = () => db.files.toArray();
export const saveFile = (f: BranchFile) => db.files.put(f);
export const deleteFile = (id: string) => db.files.delete(id);
export const clearFiles = () => Promise.all([db.files.clear(), db.online.clear()]);

export const listOnline = () => db.online.toArray();
export const saveOnline = (f: OnlineFile) => db.online.put(f);
export const deleteOnline = (id: string) => db.online.delete(id);

export const newId = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `f-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export interface Backup {
  app: 'samathi-kru';
  version: 1;
  exportedAt: string;
  files: BranchFile[];
  online?: OnlineFile[];
}

export async function exportBackup(): Promise<Backup> {
  return { app: 'samathi-kru', version: 1, exportedAt: new Date().toISOString(), files: await listFiles(), online: await listOnline() };
}

export async function importBackup(raw: unknown): Promise<number> {
  const b = raw as Partial<Backup>;
  if (!b || b.app !== 'samathi-kru' || !Array.isArray(b.files)) throw new Error('ไฟล์นี้ไม่ใช่ไฟล์สำรองข้อมูลของระบบ');
  const valid = b.files.filter((f) => f && typeof f.id === 'string' && Array.isArray(f.students) && typeof f.courseId === 'string');
  await db.files.bulkPut(valid);
  const online = (Array.isArray(b.online) ? b.online : []).filter((f) => f && typeof f.id === 'string' && Array.isArray(f.students) && Array.isArray(f.days));
  await db.online.bulkPut(online);
  return valid.length + online.length;
}
