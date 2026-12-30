// ซิงก์ข้อมูลกับบัญชี — localStorage ยังเป็นตัวจริงเสมอ ใช้ตอนไม่มีเน็ตได้เหมือนเดิม
//
// เซิร์ฟเวอร์เก็บเลขรอบ (rev) เครื่องนี้จำ rev กับลายนิ้วมือของข้อมูลตอนซิงก์ล่าสุดไว้
//   rev ตรง + ข้อมูลไม่เปลี่ยน  -> ไม่ต้องทำอะไร
//   rev ตรง + ข้อมูลเปลี่ยน     -> ส่งขึ้น
//   rev ต่าง + ข้อมูลไม่เปลี่ยน  -> เครื่องอื่นใหม่กว่า ดึงลงมาแทน
//   rev ต่าง + ข้อมูลเปลี่ยน     -> รวมสองฝั่ง ประวัติไม่มีฝั่งไหนหาย (กฎเหล็กข้อ 1)
//                                ส่วนตาราง ใช้ของเครื่องนี้เฉพาะเมื่อเครื่องนี้แก้ตารางจริง
//                                ไม่งั้นแค่ติ๊กเซตในมือถือจะเอาตารางเก่าไปทับที่เพิ่งแก้ในคอม

import { loadBackup, publishStats, saveBackup } from "./cloud";
import { buildStats } from "./social";
import type { Data } from "./store";
import { applyTransfer, archiveHistory, createDefault, decodeTransfer, normalizeData } from "./store";
import { encodeTransferCode } from "./transferCode";

const META = "dynast_sync_v1";
export interface SyncMeta {
  uid: string;
  rev: number;
  hash: string;
  /** ลายนิ้วมือเฉพาะตารางกับการตั้งค่า */
  prog: string;
  at: number;
}

export function readMeta(): SyncMeta | null {
  try {
    return JSON.parse(localStorage.getItem(META) ?? "null");
  } catch {
    return null;
  }
}
function writeMeta(m: SyncMeta): void {
  try {
    localStorage.setItem(META, JSON.stringify(m));
  } catch {
    /* เขียนไม่ได้ = รอบหน้าถือว่าไม่เคยซิงก์ ซึ่งจะรวมข้อมูล ไม่ทับ */
  }
}

/** ลืมว่าข้อมูลในเครื่องเป็นของบัญชีไหน — ใช้ตอนลบบัญชี หรือผู้ใช้สั่งรวมเข้าบัญชีใหม่ */
export function forgetOwner(): void {
  try {
    localStorage.removeItem(META);
  } catch {
    /* ไม่เป็นไร */
  }
}

function hash(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x1000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = Math.imul(b + c, 0x5bd1e995) ^ (b >>> 13);
  }
  return `${s.length}.${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}`;
}

// ผ่าน normalizeData ก่อนเสมอ เพราะ store.load() ก็ทำ — ไม่งั้นแค่ปิดเปิดแอปก็ดูเหมือนข้อมูลเปลี่ยน
// ตัด swaps ออก: เป็นของชั่วคราวรายวันที่หายเองตอนข้ามคืน
const settled = (d: Data): Data => {
  const { swaps: _, ...rest } = normalizeData(JSON.parse(JSON.stringify(d))) ?? d;
  return rest;
};

/** ลายนิ้วมือสั้นๆ ไว้ดูว่าเปลี่ยนไหม ไม่ได้ใช้เรื่องความปลอดภัย */
export const fingerprint = (d: Data): string => hash(JSON.stringify(settled(d)));

function programPrint(d: Data): string {
  const s = settled(d);
  return hash(JSON.stringify([s.exercises, s.dayLabels, s.settings, s.loop, s.profile, s.constraints, s.dayEquip, s.dayWindows]));
}

const meta = (uid: string, rev: number, d: Data): SyncMeta => ({ uid, rev, hash: fingerprint(d), prog: programPrint(d), at: Date.now() });

export type Plan = "none" | "push" | "pull" | "merge-local" | "merge-remote";

/** ตัดสินใจล้วนๆ ไม่แตะเน็ต — merge-local = ตารางของเครื่องนี้ชนะ · merge-remote = ตารางในบัญชีชนะ */
export function plan(uid: string, meta: Omit<SyncMeta, "at"> | null, hash: string, prog: string, localEmpty: boolean, remoteRev: number | null): Plan {
  if (remoteRev === null) return "push";
  if (!meta || meta.uid !== uid) return localEmpty ? "pull" : "merge-remote"; // เพิ่งผูกเครื่องนี้กับบัญชี
  const dirty = meta.hash !== hash;
  if (remoteRev === meta.rev) return dirty ? "push" : "none";
  if (!dirty) return "pull";
  return meta.prog === prog ? "merge-remote" : "merge-local";
}

export const isEmpty = (d: Data): boolean => !d.exercises.length && !Object.keys(d.history).length && !d.bodyweight.length;

function merge(base: Data, winner: Data): Data {
  const out = structuredClone(base);
  archiveHistory(out); // ตารางของ base กำลังจะถูกแทน เก็บประวัติไว้ตามชื่อท่าก่อน
  applyTransfer(out, structuredClone(winner));
  // ช่วงทดลองนับจากวันที่เริ่มก่อนเสมอ
  const starts = [base, winner].map((d) => d.settings.startedAt).filter((x): x is string => Boolean(x)).sort();
  if (starts.length) out.settings.startedAt = starts[0];
  return out;
}

/** ข้อมูลในเครื่องเป็นของบัญชีอื่น — ห้ามรวมให้เอง ไม่งั้นประวัติคนหนึ่งไปโผล่ในบัญชีอีกคน */
export const belongsToOther = (uid: string, data: Data): boolean => {
  const m = readMeta();
  return !!m && m.uid !== uid && !isEmpty(data);
};

/**
 * ซิงก์หนึ่งรอบ — คืนข้อมูลใหม่ถ้าเครื่องนี้ต้องเปลี่ยน ไม่งั้นคืน null
 * apply ต้องคืน true เมื่อเอาไปใช้สำเร็จ · false = ผู้ใช้แก้ข้อมูลระหว่างรอ ให้รอบหน้าทำใหม่
 */
export async function syncOnce(uid: string, data: Data, apply: (next: Data) => boolean, replaceLocal = false): Promise<void> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const remote = await loadBackup();
    if (replaceLocal && !remote) {
      // บัญชีใหม่ที่ยังไม่มีข้อมูล และผู้ใช้เลือกไม่เอาของเดิมในเครื่องมาด้วย = เริ่มว่าง
      const fresh = createDefault();
      if (data.settings.lang) fresh.settings.lang = data.settings.lang;
      if (!apply(fresh)) return;
      data = fresh;
    }
    const p = replaceLocal && remote ? "pull" : plan(uid, replaceLocal ? null : readMeta(), fingerprint(data), programPrint(data), isEmpty(data), remote?.rev ?? null);
    if (p === "none") return;

    let next = data;
    if (p !== "push") {
      const theirs = await decodeTransfer(remote!.data);
      if (!theirs) throw new Error("backup unreadable"); // อ่านไม่ออก = หยุด ห้ามเขียนทับ
      next = p === "pull" ? theirs : p === "merge-local" ? { ...merge(theirs, data), swaps: data.swaps } : merge(data, theirs);
      if (!apply(next)) return;
      if (p === "pull") {
        writeMeta(meta(uid, remote!.rev, next));
        return;
      }
    }

    const rev = await saveBackup(await encodeTransferCode(next), remote?.rev ?? 0);
    if (rev !== null) {
      writeMeta(meta(uid, rev, next));
      await publishStats(buildStats(next));
      return;
    }
    data = next; // เครื่องอื่นเขียนตัดหน้าไปพอดี ดึงของใหม่มารวมอีกรอบ
  }
  throw new Error("sync conflict");
}
