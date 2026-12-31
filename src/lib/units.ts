// หน่วยของตัวเลขน้ำหนัก: กิโล ปอนด์ หรือ "เลขแผ่น" ของเครื่องที่ไม่บอกน้ำหนัก
//
// เครื่องในยิมไม่ได้บอกเป็น kg ทุกตัว บางตัวเป็นปอนด์ บางตัวมีแค่เลขแผ่น 1 2 3
// เดิมทุกตัวเลขถูกนับเป็น kg หมด แลทพูลดาวน์แผ่นที่ 7 จึงกลายเป็น 7 kg ในยอดรวมและสถิติ
//
// หน่วยประทับไว้ที่ SessionLog.unit ของวันนั้นด้วย เพราะคนเปลี่ยนหน่วยกลางทางได้
// ไม่มี = ใช้หน่วยของท่าตอนนี้ (ข้อมูลก่อนมีระบบนี้) · ห้ามเอาคนละหน่วยมาเทียบกันเด็ดขาด

import type { Data, Exercise, SessionLog, SetLog, SwapTarget } from "./store";
import { normName, todayStr } from "./store";
import { findTemplate, incFor, unitFor } from "./exerciseDB";
import { t } from "./i18n";

export type WeightKind = "kg" | "lb" | "plate";
export const KINDS: WeightKind[] = ["kg", "lb", "plate"];

const LB = 0.45359237;

/** อ่านจากข้อความหน่วยเดิมด้วย — ผู้ใช้เก่าพิมพ์ "lbs" หรือ "แผ่น" เองไว้แล้ว */
export function unitKind(unit?: string): WeightKind {
  const u = (unit ?? "").toLowerCase();
  if (/kg|กก|กิโล/.test(u)) return "kg"; // i18n-ok
  if (/lb|pound|ปอนด์/.test(u)) return "lb"; // i18n-ok
  if (/plate|แผ่น/.test(u)) return "plate"; // i18n-ok
  return "kg";
}

/** ค่าที่เก็บใน Exercise.unit — เก็บแบบเดียวทุกภาษา ตอนขึ้นจอใช้ unitName */
function unitText(kind: WeightKind, name: string): string {
  if (kind === "lb") return "lbs";
  if (kind === "plate") return "แผ่น"; // i18n-ok
  const tpl = findTemplate(name);
  return tpl?.type === "weight" ? (unitFor(tpl) ?? "kg") : "kg";
}

export function unitName(unit?: string): string {
  const k = unitKind(unit);
  if (k === "plate") return t("แผ่น", "plates");
  if (k === "lb") return t("ปอนด์", "lb");
  return unit?.includes("ข้าง") ? t("kg/ข้าง", "kg/side") : unit || "kg"; // i18n-ok
}

/** เลขแผ่นแปลงเป็นกิโลไม่ได้ (ไม่รู้ว่าแผ่นหนักเท่าไหร่) จึงไม่นับในน้ำหนักรวม ดีกว่านับผิด */
export const toKg = (kind: WeightKind, w: number): number => (kind === "lb" ? w * LB : kind === "plate" ? 0 : w);
export const fromKg = (kind: WeightKind, kg: number): number => (kind === "lb" ? kg / LB : kg);

export const sessionKind = (s: SessionLog, unit?: string): WeightKind => s.unit ?? unitKind(unit);

/** เฉพาะวันที่จดด้วยหน่วยเดียวกับที่ท่านี้ใช้อยู่ — ใช้ก่อนเทียบตัวเลขเสมอ */
export const sameUnit = (list: SessionLog[], unit?: string): SessionLog[] => list.filter((s) => sessionKind(s, unit) === unitKind(unit));

/** ติดหน่วยให้ชัดก่อนที่ประวัติจะแยกจากท่า — พอไปอยู่ในคลังแล้วไม่มีท่าให้ถามว่าเลขนี้หน่วยอะไร */
export function stampUnit(logs: SessionLog[] | undefined, unit?: string): void {
  for (const s of logs ?? []) s.unit ??= unitKind(unit);
}

/** น้ำหนัก × ครั้ง ของวันนั้นเป็นกิโล */
export function sessionKg(s: SessionLog, unit?: string): number {
  const k = sessionKind(s, unit);
  return s.sets.reduce((a, x) => a + toKg(k, x?.weight ?? 0) * (x?.reps ?? 0), 0);
}

/** หน่วยของแต่ละ id ทั้งท่าในตารางและท่านอกตาราง */
export function unitsById(data: Data): (id: string) => string | undefined {
  const m = new Map(data.exercises.map((e) => [e.id, e.unit]));
  return (id) => (m.has(id) ? m.get(id) : data.exNames?.[id]?.unit);
}

export const defaultStep = (kind: WeightKind, name: string, machine?: boolean): number => {
  if (kind === "plate") return 1;
  if (kind === "lb") return machine ? 10 : 5;
  const tpl = findTemplate(name);
  return (tpl && incFor(tpl)) || (machine ? 5 : 2.5);
};

/** ครั้งล่าสุดที่จดน้ำหนักของท่านี้ด้วยหน่วยที่ใช้อยู่ — ใช้ถามว่าเลขเก่าเป็นหน่วยไหน */
export function lastLogged(data: Data, name: string): SetLog | null {
  const key = normName(name);
  const unit = unitsById(data);
  let found: { date: string; set: SetLog } | null = null;
  for (const [id, logs] of Object.entries(data.history)) {
    const n = data.exercises.find((e) => e.id === id)?.name ?? data.exNames?.[id]?.name;
    if (!n || normName(n) !== key) continue;
    for (const s of sameUnit(logs, unit(id))) {
      const set = s.sets.find((x) => x?.weight);
      if (set && (!found || s.date > found.date)) found = { date: s.date, set };
    }
  }
  return found?.set ?? null;
}

/**
 * ตั้งหน่วยกับสเต็ปของท่า — ใช้กับท่าชื่อนี้ทุกที่ (ทุกวันในตาราง ท่าแทน ตารางที่บันทึกไว้) เพราะเป็นเครื่องเดียวกัน
 *
 * relabel = เลขที่จดไว้เป็นหน่วยใหม่อยู่แล้ว แค่แอปเรียกผิด · ไม่ใช่ = ของเก่าคงหน่วยเดิมไว้ ไม่แปลงและไม่ลบ
 * เซตของวันนี้ถือเป็นหน่วยใหม่เสมอ เพราะคนกดเปลี่ยนตอนยืนอยู่หน้าเครื่อง
 */
export function setGear(d: Data, name: string, kind: WeightKind, inc: number, relabel: boolean, today = todayStr()): void {
  const key = normName(name);
  const same = (n?: string): boolean => !!n && normName(n) === key;
  const stamp = (logs: SessionLog[] | undefined, unit?: string): void => {
    const was = unitKind(unit);
    if (was === kind) return;
    for (const s of logs ?? []) {
      const k = sessionKind(s, unit);
      s.unit = s.date === today || (relabel && k === was) ? kind : k;
    }
  };

  const mine = d.exercises.filter((e) => same(e.name) && e.type === "weight");
  const outside = Object.entries(d.exNames ?? {}).filter(([id, v]) => same(v.name) && !d.exercises.some((e) => e.id === id));
  stamp(d.historyArchive?.[key], mine[0]?.unit ?? outside[0]?.[1].unit);
  for (const e of mine) stamp(d.history[e.id], e.unit);
  for (const [id, v] of outside) {
    stamp(d.history[id], v.unit);
    if (unitKind(v.unit) !== kind) v.unit = unitText(kind, name);
  }

  const saved = (d.savedPrograms ?? []).flatMap((p) => p.exercises).filter((e) => same(e.name) && e.type === "weight");
  const temp = [...Object.values(d.swaps?.map ?? {}), ...(d.swaps?.extras ?? [])].filter((x) => same(x.name) && x.type === "weight");
  for (const e of [...mine, ...saved, ...temp] as (Exercise | SwapTarget)[]) {
    e.inc = inc;
    if (unitKind(e.unit) === kind) continue;
    e.unit = unitText(kind, name);
    if (!("id" in e)) continue;
    // เป้าที่ตั้งไว้เป็นเลขของหน่วยเก่า
    delete e.nextTarget;
    if (!relabel) {
      delete e.seededTarget;
      delete e.seedNoted;
    }
  }
}

/** เพิ่มท่าที่เคยตั้งเครื่องไว้แล้ว ต้องได้หน่วยกับสเต็ปเดิม ไม่ใช่ค่ากลางจากคลัง */
export function withKnownGear<T extends SwapTarget>(d: Data, target: T): T {
  if (target.type !== "weight") return target;
  const known = d.exercises.find((e) => e.type === "weight" && normName(e.name) === normName(target.name));
  if (known) return { ...target, unit: known.unit, inc: known.inc };
  return { ...target, ...gearFromLogs(d.historyArchive?.[normName(target.name)], target) };
}

/** หน่วยจากครั้งล่าสุดที่จดไว้ ถ้าต่างจากที่ท่านี้ถืออยู่ */
export function gearFromLogs(logs: SessionLog[] | undefined, x: SwapTarget): Pick<SwapTarget, "unit" | "inc"> | null {
  const kind = logs?.at(-1)?.unit;
  return kind && kind !== unitKind(x.unit) ? { unit: unitText(kind, x.name), inc: defaultStep(kind, x.name, x.machine) } : null;
}
