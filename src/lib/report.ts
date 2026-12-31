// รายงานสำหรับผู้ดูแล — สิ่งเดียวที่หน้าผู้ดูแลเห็นเกี่ยวกับการฝึกของแต่ละคน
//
// สร้างในเครื่องของเจ้าตัว ไม่ได้ให้ผู้ดูแลเปิดข้อมูลสำรองทั้งก้อน เพราะในนั้นมีของที่ไม่เกี่ยวกับการแก้ปัญหา
// **ห้ามใส่น้ำหนักตัว โน้ต การนอน โภชนาการ หรือรหัสปลดล็อก** หน้าสมัครสัญญาไว้
// เพิ่มอะไรในนี้ต้องแก้ข้อความในหน้าสมัคร (FriendsView) ด้วย

import type { Data } from "./store";
import { normName, todayStr } from "./store";
import type { SharedProgram } from "./programLink";
import { decodeProgram, encodeProgram } from "./programLink";
import { setsPerDay } from "./streak";
import { detectPlatform, isInstalled } from "./install";
import { inTrial } from "./premium";
import { licenseStatus } from "./license";
import { accountPlan } from "./plan";

export interface LastSets {
  date: string;
  /** [น้ำหนัก, ครั้งหรือวินาที] */
  sets: [number, number][];
}
export interface Report {
  app: string;
  os: string;
  installed: boolean;
  /** code = ปลดล็อกด้วยรหัสในเครื่อง ผู้ดูแลยกเลิกจากหน้าแพลนไม่ได้ */
  plan: "trial" | "free" | "paid" | "code" | "expired";
  program: SharedProgram | null;
  /** ผลครั้งล่าสุดของแต่ละท่า ตามชื่อท่า */
  last: Record<string, LastSets>;
  /** วันที่ฝึกใน 8 สัปดาห์ล่าสุด -> จำนวนเซต */
  days: Record<string, number>;
}

const DAYS_BACK = 56;
const LIMIT = 75_000; // เซิร์ฟเวอร์รับ 80,000 ไบต์

function plan(data: Data): Report["plan"] {
  const a = accountPlan().kind;
  if (a === "lifetime" || a === "active") return "paid";
  const k = licenseStatus().kind;
  if (k === "lifetime" || k === "active") return "code";
  if (inTrial(data)) return "trial";
  return k === "expired" || a === "expired" ? "expired" : "free";
}

export function buildReport(data: Data): object {
  const from = new Date();
  from.setDate(from.getDate() - DAYS_BACK + 1);
  const since = todayStr(from);
  // หลังเปลี่ยนตาราง ประวัติของท่าเก่าย้ายไปอยู่ใน archive ต้องนับด้วย ไม่งั้นดูเหมือนคนไม่ฝึก
  const days: Record<string, number> = {};
  for (const src of [data.history, data.historyArchive ?? {}])
    for (const [d, n] of setsPerDay({ ...data, history: src })) if (d >= since) days[d] = Math.max(days[d] ?? 0, n);

  const last: [string, string, [number, number][]][] = [];
  for (const ex of data.exercises.slice(0, 100)) {
    const s = [...(data.history[ex.id] ?? [])].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    const sets = (s?.sets ?? []).filter((x) => !!x).slice(0, 12);
    if (s && sets.length) last.push([ex.name, s.date, sets.map((x) => [x.weight ?? 0, x.reps ?? x.duration ?? 0])]);
  }
  const out = {
    v: 1,
    app: typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "",
    os: detectPlatform(),
    installed: isInstalled(),
    plan: plan(data),
    program: data.exercises.length ? encodeProgram({ title: "", exercises: data.exercises, dayLabels: data.dayLabels }) : "",
    last,
    days,
  };
  return new TextEncoder().encode(JSON.stringify(out)).length > LIMIT ? { ...out, program: "", last: [] } : out;
}

const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.min(v, 1e5) : 0);
const str = (v: unknown): string => (typeof v === "string" ? v.slice(0, 40) : "");

/** มาจากเครื่องคนอื่น ปลอมเป็นอะไรก็ได้ และอาจมาจากแอปรุ่นเก่า — อ่านเท่าที่รู้จัก */
export function readReport(raw: unknown): Report | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const last: Report["last"] = {};
  for (const r of Array.isArray(o.last) ? o.last.slice(0, 100) : [])
    if (Array.isArray(r) && typeof r[0] === "string" && isDate(r[1]) && Array.isArray(r[2]))
      last[normName(r[0])] = { date: r[1], sets: r[2].filter(Array.isArray).slice(0, 12).map((s: unknown[]) => [num(s[0]), num(s[1])]) };
  const days: Report["days"] = {};
  if (o.days && typeof o.days === "object") for (const [d, n] of Object.entries(o.days).slice(0, 100)) if (isDate(d) && num(n)) days[d] = num(n);
  return {
    app: str(o.app),
    os: str(o.os),
    installed: o.installed === true,
    plan: ["trial", "paid", "code", "expired"].includes(o.plan as string) ? (o.plan as Report["plan"]) : "free",
    program: typeof o.program === "string" ? decodeProgram(o.program) : null,
    last,
    days,
  };
}
