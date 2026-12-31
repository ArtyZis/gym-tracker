// เปิดแอปมาแล้วควรเห็นอะไรก่อน: หน้าเปิดตัวเต็ม (ครั้งแรก) · ด้วงกางปีกแบบสั้น · เข้าแอปเลย

import type { Data } from "./store";

// แยกจาก gymtracker_v1 เพราะเป็นเรื่องของเครื่อง ไม่ใช่ข้อมูลฝึก ไม่ต้องซิงก์ข้ามเครื่อง
const KEY = "dynast_intro_v1";
/** ติ๊กเซตล่าสุดไม่เกินเท่านี้ = ยังอยู่ในยิม */
const MID_WORKOUT = 15 * 60_000;

export type Opening = "intro" | "splash" | null;

export function introSeen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return true; // เครื่องที่เก็บค่าไม่ได้จะเจอหน้าเต็มซ้ำทุกครั้ง ไม่โชว์เลยดีกว่า
  }
}

export function markIntroSeen(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    /* ครั้งหน้าอาจเห็นอีก ไม่เสียหาย */
  }
}

export const calm = (): boolean => globalThis.window?.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** มือถือชอบปิดแอปเองระหว่างพักเซต เปิดกลับมาต้องได้จดต่อทันที ไม่ใช่ดูแอนิเมชัน */
export function midWorkout(data: Data, now = Date.now()): boolean {
  return Object.values(data.history).some((list) => list.at(-1)?.sets.some((s) => s?.at !== undefined && Math.abs(now - s.at) < MID_WORKOUT));
}

export function openingFor(data: Data, now = Date.now()): Opening {
  if (!introSeen()) return "intro";
  return calm() || midWorkout(data, now) ? null : "splash";
}
