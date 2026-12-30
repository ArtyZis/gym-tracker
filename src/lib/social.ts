// สิ่งที่เพื่อนเห็น — สร้างจากข้อมูลในเครื่องแล้วส่งขึ้นเป็นก้อนเล็กๆ
// **ไม่ส่งน้ำหนักตัว โน้ต การนอน หรือประวัติรายเซตเด็ดขาด** เพื่อนเห็นแค่ผลลัพธ์

import type { Rank } from "./rank";
import { RANKS, computeRank } from "./rank";
import type { Data } from "./store";
import { computeStreak, setsPerDay } from "./streak";
import { currentWeekStart } from "./load";

export interface FriendStats {
  rank: Rank | null;
  streak: number;
  best: number;
  weekDays: number;
  weekSets: number;
  /** วันที่ฝึกล่าสุด YYYY-MM-DD */
  last: string | null;
  /** วันจันทร์ของสัปดาห์ที่นับ weekDays/weekSets — เพื่อนที่ไม่ได้เปิดแอปจะได้ไม่ค้างเลขสัปดาห์เก่า */
  week: string;
  /** 1RM ประเมินของท่าหลัก (key ตาม LIFT_STANDARDS) — ไม่มี = เจ้าของเลือกไม่แชร์ */
  lifts?: { key: string; kg: number }[];
}

export function buildStats(data: Data): FriendStats {
  const s = computeStreak(data);
  const r = computeRank(data);
  const perDay = [...setsPerDay(data)].sort(([a], [b]) => a.localeCompare(b));
  const week = currentWeekStart();
  const wk = perDay.filter(([d]) => d >= week);
  return {
    rank: r.rank,
    streak: s.current,
    best: s.best,
    weekDays: wk.length,
    weekSets: wk.reduce((a, [, n]) => a + n, 0),
    last: perDay.at(-1)?.[0] ?? null,
    week,
    ...(data.settings.shareLifts === false ? {} : { lifts: r.lifts.map((l) => ({ key: l.key, kg: l.oneRM })) }),
  };
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, 1e6) : 0);
const date = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

/** ก้อนนี้มาจากเครื่องคนอื่น ปลอมเป็นอะไรก็ได้ — ตรวจทุกช่องก่อนเอาขึ้นจอ */
export function readStats(raw: unknown): FriendStats | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const week = date(o.week) ?? "";
  const fresh = week === currentWeekStart();
  return {
    rank: RANKS.includes(o.rank as Rank) ? (o.rank as Rank) : null,
    streak: num(o.streak),
    best: num(o.best),
    weekDays: fresh ? Math.min(7, num(o.weekDays)) : 0,
    weekSets: fresh ? num(o.weekSets) : 0,
    last: date(o.last),
    week,
    ...(Array.isArray(o.lifts)
      ? { lifts: o.lifts.filter((l) => l && typeof l === "object" && typeof l.key === "string").slice(0, 8).map((l) => ({ key: l.key as string, kg: num(l.kg) })) }
      : {}),
  };
}
