// แพลนที่ผูกกับบัญชี — เซิร์ฟเวอร์เป็นคนบอก เครื่องแค่จำคำตอบล่าสุดไว้ใช้ตอนไม่มีเน็ต
//
// เคยใช้รหัสปลดล็อกที่ตรวจในเครื่อง เลิกแล้วใน v5.13.0 เพราะส่งต่อกันได้และยกเลิกไม่ได้ อย่าเอากลับมา
// คำตอบที่จำไว้มีอายุ 30 วัน: ยาวพอที่ยิมไม่มีสัญญาณหรือเซิร์ฟเวอร์ล่มจะไม่ล็อกคนที่จ่ายเงินแล้ว
// แต่ไม่ยาวจนคนที่โดนยกเลิกแล้วปิดเน็ตใช้ต่อได้ตลอดไป

import { getSession } from "./cloud";
import type { MyProfile } from "./cloud";
import { locale } from "./i18n";
import { todayStr } from "./store";

const KEY = "dynast_plan_v1";
const KEEP_MS = 30 * 86400000;

export type AccountPlan =
  | { kind: "none" }
  | { kind: "lifetime" }
  | { kind: "active"; until: string; daysLeft: number }
  | { kind: "expired"; until: string };

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** on/until ตามที่เซิร์ฟเวอร์ส่งมา -> สถานะ ณ วันนี้ */
export function readPlan(on: unknown, until: unknown): AccountPlan {
  if (!isDate(until)) return on === true ? { kind: "lifetime" } : { kind: "none" };
  const daysLeft = Math.round((Date.parse(until) - Date.parse(todayStr())) / 86400000);
  return daysLeft >= 0 ? { kind: "active", until, daysLeft } : { kind: "expired", until };
}

export function savePlan(uid: string, me: MyProfile | null): void {
  // ฐานข้อมูลยังไม่ได้อัปเดต = ไม่รู้ ไม่ใช่ "ไม่มีแพลน"
  if (!me || me.plan_on === undefined) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({ uid, on: me.plan_on, until: me.plan_until ?? null, at: Date.now() }));
  } catch {
    /* จำไม่ได้ก็แค่ต้องมีเน็ตตอนเปิดแอป */
  }
}

export function accountPlan(): AccountPlan {
  try {
    const p = JSON.parse(localStorage.getItem(KEY) ?? "null");
    // ออกจากระบบหรือสลับบัญชีแล้ว แพลนไม่ค้างอยู่ในเครื่อง
    if (!p || p.uid !== getSession()?.uid || !(Date.now() - p.at < KEEP_MS)) return { kind: "none" };
    return readPlan(p.on, p.until);
  } catch {
    return { kind: "none" };
  }
}

export const planDate = (d: string): string => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
};

/** เครื่องนี้เคยใส่รหัสแบบเดิม — ใช้บอกเจ้าตัวว่าทำไมฟีเจอร์หายและต้องทำอะไร ไม่ได้ให้สิทธิ์อะไร */
export function hadOldKey(): boolean {
  try {
    return !!localStorage.getItem("gymtracker_coach_license_v1");
  } catch {
    return false;
  }
}
