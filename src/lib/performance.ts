// วิเคราะห์ "ผลฝึกจริง" จากเซตที่ยก — คู่กับ analyzer.ts ที่ตรวจ "ตารางที่วางไว้"
//
// ตารางสวยแค่ไหนก็ไม่ได้แปลว่าคนฝึกแข็งแรงขึ้น คำถามที่คนฝึกอยากรู้มีสามข้อ:
//   ท่าไหนขึ้น ท่าไหนตัน · ตันเพราะอะไร · สัปดาห์นี้ควรดันหรือควรเบา
//
// กติกาที่ยึดทั้งไฟล์
//   1. ข้อมูลไม่พอต้องบอกว่าไม่พอ และบอกว่าขาดอีกเท่าไหร่ ห้ามเดา
//   2. ทุกข้อสรุปต้องพกตัวเลขที่ใช้ตัดสินมาด้วย ผู้ใช้จะได้เถียงกับมันได้
//   3. ใช้สถิติที่ทนค่าเพี้ยน (Theil–Sen / Kendall) — กรอกผิดเซตเดียวต้องไม่พลิกคำตอบ

import type { WeightKind } from "./units";
import { KINDS, sessionKind, toKg, unitKind, unitName, unitsById } from "./units";
import type { Data, Exercise, SessionLog, SetLog } from "./store";
import { DELOAD_KEEP, exercisesForDay, isDeloading, normName, todayStr } from "./store";
import type { MuscleKey } from "./muscles";
import { VOLUME_CEILING_MUL, muscleName } from "./muscles";
import { analyzeProgram, muscleMap } from "./analyzer";
import { findTemplate } from "./exerciseDB";
import { barExtra, epley1RM, stepFor, weightForReps } from "./progression";
import { activeDays, cycleLen } from "./loop";
import { getMaxSetsPerSession, getVolumeTarget } from "./profile";
import { loadStatus } from "./load";
import { weightTrend } from "./recovery";
import { pick, t } from "./i18n";

const DAY = 86400000;
const ms = (iso: string): number => Date.parse(iso + "T00:00:00");
/** จำนวนวันจาก a ถึง b — ปัดเพราะเขตเวลาที่มี DST ทำให้หนึ่งวันยาว 23 หรือ 25 ชั่วโมง */
const daysBetween = (a: string, b: string): number => Math.round((ms(b) - ms(a)) / DAY);
const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / a.length;
const median = (a: number[]): number => {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const round1 = (n: number): number => Math.round(n * 10) / 10;

export const WINDOW_DAYS = 56;
export const MIN_SESSIONS = 4;
export const MIN_SPAN_DAYS = 14;
/** ไม่ได้เล่นท่านี้นานเกินนี้ = แนวโน้มเก่าใช้ตัดสินวันนี้ไม่ได้แล้ว */
const STALE_DAYS = 21;

// ── ค่าต่อเซสชัน ──

export type Metric = "kg" | "reps" | "sec";

/** ค่าที่ดีที่สุดของเซสชัน — ท่าน้ำหนักใช้ 1RM ประเมิน จึงเทียบ 60×8 กับ 65×5 ได้ */
function sessionValue(sets: SetLog[], metric: Metric, extra: number, lastRir?: number): number {
  let best = 0;
  sets.forEach((s, i) => {
    let v = 0;
    if (metric === "kg") {
      if (!s.weight || !s.reps) return;
      // RIR ถูกเก็บเฉพาะเซตสุดท้าย · 60×5 ที่ยังเหลืออีก 2 ครั้ง = แรงเท่ากับ 60×7
      const reserve = i === sets.length - 1 && lastRir !== undefined ? Math.min(lastRir, 4) : 0;
      v = epley1RM(s.weight + extra, s.reps + reserve);
    } else v = metric === "reps" ? (s.reps ?? 0) : (s.duration ?? 0);
    if (v > best) best = v;
  });
  return best;
}

// ── สถิติ ──

/** ความชันแบบ Theil–Sen = ค่ากลางของความชันทุกคู่ (ต่อวัน) */
export function theilSen(xs: number[], ys: number[]): number {
  const slopes: number[] = [];
  for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) if (xs[j] !== xs[i]) slopes.push((ys[j] - ys[i]) / (xs[j] - xs[i]));
  return slopes.length ? median(slopes) : 0;
}

/** Kendall tau: 1 = ขึ้นทุกครั้ง · -1 = ลงทุกครั้ง · ใกล้ 0 = แกว่งไปมา */
export function kendall(ys: number[]): number {
  let s = 0;
  let n = 0;
  for (let i = 0; i < ys.length; i++) for (let j = i + 1; j < ys.length; j++, n++) s += Math.sign(ys[j] - ys[i]);
  return n ? s / n : 0;
}

export type Trend = "up" | "flat" | "stalled" | "down" | "new" | "stale";

export interface TrendResult {
  trend: Trend;
  /** % ต่อสัปดาห์ — null เมื่อข้อมูลยังไม่พอ */
  pctPerWeek: number | null;
  /** เล่นมากี่ครั้งแล้วโดยไม่ชนะค่าที่ดีที่สุด */
  sinceBest: number;
  /** ต้องเล่นอีกกี่ครั้งถึงจะอ่านแนวโน้มได้ */
  need: number;
}

/** อ่านแนวโน้มจากค่าต่อเซสชัน — แยกออกมาเพื่อให้เทสต์ป้อนนักกีฬาจำลองที่รู้คำตอบได้ */
export function readTrend(points: { date: string; value: number }[], today: string): TrendResult {
  const pts = points.filter((p) => p.value > 0 && daysBetween(p.date, today) <= WINDOW_DAYS && p.date <= today);
  const last = points[points.length - 1];
  const none = { pctPerWeek: null, sinceBest: 0, need: 0 };
  if (!last) return { trend: "new", ...none, need: MIN_SESSIONS };
  if (daysBetween(last.date, today) > STALE_DAYS) return { trend: "stale", ...none };
  const span = pts.length ? daysBetween(pts[0].date, last.date) : 0;
  if (pts.length < MIN_SESSIONS || span < MIN_SPAN_DAYS) return { trend: "new", ...none, need: Math.max(1, MIN_SESSIONS - pts.length) };

  const xs = pts.map((p) => daysBetween(pts[0].date, p.date));
  const ys = pts.map((p) => p.value);
  const pct = ((theilSen(xs, ys) * 7) / median(ys)) * 100;
  const tau = kendall(ys);

  // "ดีสุด" ต้องชนะของเดิมเกิน 0.5% ไม่งั้นเศษจากสูตรจะถูกนับเป็นสถิติใหม่
  let bestAt = 0;
  for (let i = 1; i < ys.length; i++) if (ys[i] > ys[bestAt] * 1.005) bestAt = i;
  const sinceBest = ys.length - 1 - bestAt;
  const stuckDays = daysBetween(pts[bestAt].date, last.date);

  const out = { pctPerWeek: Math.round(pct * 100) / 100, sinceBest, need: 0 };
  if (pct <= -0.3 && tau <= -0.3) return { trend: "down", ...out };
  // เส้นรวมทั้งช่วงยังชันขึ้นได้ทั้งที่หยุดไปแล้วเดือนหนึ่ง จึงต้องดู 4 สัปดาห์ล่าสุดแยกอีกที
  // วันฟลุกวันเดียวเมื่อเดือนก่อนไม่พอจะบอกว่าตัน ช่วงท้ายต้องราบจริงด้วย
  const late = pts.map((_, i) => i).filter((i) => daysBetween(pts[i].date, last.date) <= 28);
  const lateY = late.map((i) => ys[i]);
  const latePct = ((theilSen(late.map((i) => xs[i]), lateY) * 7) / median(ys)) * 100;
  const levelled = late.length >= 4 && latePct < Math.max(0, pct * 0.15);
  if (sinceBest >= 4 && stuckDays >= 21 && (levelled || late.length < 4)) return { trend: "stalled", ...out };
  if (pct >= 0.2 && tau >= 0.3 && !levelled) return { trend: "up", ...out };
  if (sinceBest >= 3 && stuckDays >= MIN_SPAN_DAYS) return { trend: "stalled", ...out };
  return { trend: "flat", ...out };
}

// ── รายท่า ──

export interface LiftPoint {
  date: string;
  /** 1RM ประเมิน (กก. รวมบาร์) / ครั้ง / วินาที */
  value: number;
  sets: SetLog[];
  rir?: number;
}

export interface LiftReport extends TrendResult {
  key: string;
  name: string;
  metric: Metric;
  unit: string;
  kind: WeightKind;
  points: LiftPoint[];
  /** ค่าดีสุดใน 28 วันล่าสุด (ไม่มี = ครั้งล่าสุดที่เล่น) */
  current: number;
  best: number;
  /** ช่วงที่น่าจะไปถึงในอีก 4 สัปดาห์ — มีเฉพาะท่าที่กำลังขึ้น */
  next4w: [number, number] | null;
  /** เอา RIR มาคิดด้วยไหม */
  usesRir: boolean;
  /** ท่าในตารางปัจจุบัน — ว่างถ้าเลิกเล่นไปแล้ว */
  exIds: string[];
}

export const keyOf = (name: string): string => normName(findTemplate(name)?.name ?? name);
const rirOf = (sets: SetLog[]): number | undefined => {
  const v = sets[sets.length - 1]?.rir;
  return typeof v === "number" ? v : undefined;
};

/** รวมประวัติตาม "ท่า" ไม่ใช่ตาม id — ท่าเดียวกันที่อยู่สองวันในตารางคือท่าเดียว */
export function liftReports(data: Data, today = todayStr()): LiftReport[] {
  interface Bucket {
    name: string;
    ex?: Exercise;
    unit?: string;
    exIds: string[];
    logs: { s: SessionLog; kind: WeightKind }[];
  }
  const unit = unitsById(data);
  const buckets = new Map<string, Bucket>();
  const byId = new Map(data.exercises.map((e) => [e.id, e]));
  const at = (name: string): Bucket => {
    const k = keyOf(name);
    if (!buckets.has(k)) buckets.set(k, { name, exIds: [], logs: [] });
    return buckets.get(k)!;
  };
  for (const ex of data.exercises) {
    const b = at(ex.name);
    b.exIds.push(ex.id);
    b.ex ??= ex;
    b.unit ??= ex.unit;
  }
  for (const [id, logs] of Object.entries(data.history)) {
    const name = byId.get(id)?.name ?? data.exNames?.[id]?.name;
    if (name) at(name).logs.push(...logs.map((s) => ({ s, kind: sessionKind(s, unit(id)) })));
  }
  // ประวัติในคลังเก็บเป็น "สำเนา" ของท่าที่เคยเล่น เอามารวมกับของสดจะนับเซตซ้ำ
  for (const [name, logs] of Object.entries(data.historyArchive ?? {})) {
    const b = at(name);
    if (!b.logs.length) b.logs.push(...logs.map((s) => ({ s, kind: sessionKind(s, b.unit) })));
  }

  const out: LiftReport[] = [];
  // คนละหน่วย = คนละเส้นกราฟ ของหน่วยเก่าไปอยู่กับท่าที่ไม่ได้อยู่ในตาราง ไม่หายไปไหน
  const split = [...buckets].flatMap(([key, b]) => {
    const now = b.ex ? unitKind(b.unit) : (b.logs.at(-1)?.kind ?? "kg");
    return KINDS.map((kind) => ({ key: kind === now ? key : `${key}|${kind}`, b: kind === now ? b : { ...b, exIds: [] }, kind }));
  });
  for (const { key, b, kind } of split) {
    const byDate = new Map<string, SetLog[]>();
    for (const { s } of b.logs.filter((l) => l.kind === kind)) {
      const done = s.sets.filter(Boolean) as SetLog[];
      if (done.length && s.date <= today) byDate.set(s.date, [...(byDate.get(s.date) ?? []), ...done]);
    }
    if (!byDate.size) continue;
    const days = [...byDate.entries()].sort(([a], [c]) => a.localeCompare(c));
    const all = days.flatMap(([, s]) => s);
    const metric: Metric = all.some((s) => s.weight) ? "kg" : all.some((s) => s.reps) ? "reps" : "sec";
    const extra = metric === "kg" ? barExtra(data, { ...(b.ex ?? { name: b.name }), unit: kind }) : 0;

    // ใช้ RIR ต่อเมื่อกดบันทึกเกือบทุกครั้ง — ถ้ากดบ้างไม่กดบ้าง ครั้งที่กดจะดูแข็งแรงกว่าลอยๆ
    const recent = days.filter(([d]) => daysBetween(d, today) <= WINDOW_DAYS);
    const rirs = recent.map(([, s]) => rirOf(s)).filter((v): v is number => v !== undefined);
    const usesRir = metric === "kg" && rirs.length >= 3 && rirs.length >= recent.length * 0.7;
    const fill = usesRir ? median(rirs) : undefined;

    const points = days
      .map(([date, sets]) => ({ date, sets, rir: rirOf(sets), value: round1(sessionValue(sets, metric, extra, usesRir ? (rirOf(sets) ?? fill) : undefined)) }))
      .filter((p) => p.value > 0);
    if (!points.length) continue;

    const tr = readTrend(points, today);
    const month = points.filter((p) => daysBetween(p.date, today) <= 28);
    const current = month.length ? Math.max(...month.map((p) => p.value)) : points[points.length - 1].value;

    // เพดานของช่วง = ไปในอัตราเดิม · พื้น = เหลือครึ่งเดียว เพราะไม่มีใครขึ้นเป็นเส้นตรงตลอด
    let next4w: [number, number] | null = null;
    if (tr.trend === "up" && tr.pctPerWeek) {
      const rate = Math.min(tr.pctPerWeek, 2.5) / 100;
      next4w = [round1(current * (1 + rate * 2)), round1(current * (1 + rate * 4))];
    }

    out.push({
      ...tr,
      key,
      name: b.ex?.name ?? findTemplate(b.name)?.name ?? b.name,
      metric,
      unit: metric === "kg" ? unitName(kind) : "",
      kind,
      points,
      current,
      best: Math.max(...points.map((p) => p.value)),
      next4w,
      usesRir,
      exIds: b.exIds,
    });
  }
  // สามท่าแข่งขึ้นก่อน ตามด้วยท่าล้าสูง แล้วค่อยท่าที่เล่นบ่อย — ไม่ใช่เรียงตามน้ำหนักที่ทำให้เลกเพรสอยู่บนสุดเสมอ
  const weight = (r: LiftReport): number => (r.exIds.length ? 2000 : 0) + (COMP.some((c) => c.names.some((n) => normName(n) === r.key)) ? 1000 : 0) + (findTemplate(r.name)?.fatigue === "high" ? 500 : 0) + Math.min(r.points.length, 99);
  return out.sort((a, b) => weight(b) - weight(a));
}

// ── ทำจริงเทียบกับที่วางไว้ ──

export interface MuscleActual {
  muscle: MuscleKey;
  /** เซตต่อสัปดาห์ที่ทำจริง (กล้ามรองนับครึ่ง) */
  done: number;
  planned: number;
  min: number;
  max: number;
}

export interface Execution {
  /** ใช้ข้อมูลกี่วัน — 0 = ยังไม่พอ */
  days: number;
  donePerWeek: number;
  plannedPerWeek: number;
  pct: number | null;
  muscles: MuscleActual[];
}

const eachSession = (data: Data, fn: (name: string, s: SessionLog, done: SetLog[]) => void): void => {
  const nameOf = new Map(data.exercises.map((e) => [e.id, e.name]));
  for (const [id, logs] of Object.entries(data.history)) {
    const name = nameOf.get(id) ?? data.exNames?.[id]?.name;
    if (!name) continue;
    for (const s of logs) {
      const done = s.sets.filter(Boolean) as SetLog[];
      if (done.length) fn(name, s, done);
    }
  }
};

export function execution(data: Data, today = todayStr()): Execution {
  const target = getVolumeTarget(data);
  const plannedPerWeek = Math.round((activeDays(data).flatMap((d) => exercisesForDay(data, d)).reduce((a, e) => a + e.sets, 0) * 7) / cycleLen(data));
  let first = today;
  eachSession(data, (_, s) => {
    if (s.date < first) first = s.date;
  });
  const days = Math.min(28, daysBetween(first, today) + 1);
  if (days < MIN_SPAN_DAYS) return { days: 0, donePerWeek: 0, plannedPerWeek, pct: null, muscles: [] };

  const hits = new Map<MuscleKey, number>();
  let sets = 0;
  eachSession(data, (name, s, done) => {
    const ago = daysBetween(s.date, today);
    if (ago < 0 || ago >= days) return;
    sets += done.length;
    // เซตที่ยังเหลือแรง 4+ ครั้งแทบไม่กระตุ้นอะไร — ไม่นับเป็นเซตทำงาน
    const hard = done.filter((x) => (x.rir ?? 0) < 4).length;
    for (const h of muscleMap(name)) hits.set(h.m, (hits.get(h.m) ?? 0) + hard * h.w);
  });
  const perWeek = 7 / days;
  const muscles = analyzeProgram(data).stats.map((s) => ({
    muscle: s.muscle,
    done: round1((hits.get(s.muscle) ?? 0) * perWeek),
    planned: round1(s.sets),
    min: target.min,
    max: Math.round(target.max * (VOLUME_CEILING_MUL[s.muscle] ?? 1)),
  }));
  const donePerWeek = Math.round(sets * perWeek);
  return { days, donePerWeek, plannedPerWeek, pct: plannedPerWeek ? Math.min(100, Math.round((donePerWeek / plannedPerWeek) * 100)) : null, muscles };
}

// ── ความพร้อม: สัปดาห์นี้ดันหรือเบา ──

export type ReadyState = "unknown" | "push" | "watch" | "deload" | "back" | "deloading";

export interface Readiness {
  state: ReadyState;
  /** หลักฐานที่ใช้ตัดสิน เรียงตามน้ำหนัก */
  signs: string[];
  /** ต้องฝึกอีกกี่วันถึงจะอ่านได้ (เฉพาะ unknown) */
  need: number;
}

export function readiness(data: Data, lifts: LiftReport[], today = todayStr()): Readiness {
  if (isDeloading(data, today)) return { state: "deloading", signs: [], need: 0 };
  const dates = new Set<string>();
  const rirNow: number[] = [];
  const rirBefore: number[] = [];
  eachSession(data, (_, s, done) => {
    const ago = daysBetween(s.date, today);
    if (ago < 0) return;
    dates.add(s.date);
    const r = rirOf(done);
    if (r === undefined) return;
    if (ago < 14) rirNow.push(r);
    else if (ago < 42) rirBefore.push(r);
  });
  const sorted = [...dates].sort();
  if (sorted.length < 6) return { state: "unknown", signs: [], need: 6 - sorted.length };
  const gap = daysBetween(sorted[sorted.length - 1], today);
  if (gap >= 10) return { state: "back", signs: [t(`ไม่ได้ฝึกมา ${gap} วัน`, `${gap} days since your last session`)], need: 0 };

  const signs: string[] = [];
  let score = 0;

  // แรงตกพร้อมกันหลายท่า = ความล้าสะสม · ตกท่าเดียวเป็นเรื่องของท่านั้น ไม่ใช่ทั้งร่างกาย
  const live = lifts.filter((l) => l.exIds.length && l.points.length >= MIN_SESSIONS && l.trend !== "stale");
  const dropped = live.filter((l) => {
    const recent = l.points.filter((p) => daysBetween(p.date, today) <= 42);
    if (recent.length < 4) return false;
    const peak = Math.max(...recent.slice(0, -2).map((p) => p.value));
    return recent.slice(-2).every((p) => p.value < peak * 0.97);
  });
  if (dropped.length >= 2 && dropped.length >= live.length * 0.4) {
    score += 2;
    signs.push(t(`แรงตกพร้อมกัน ${dropped.length} จาก ${live.length} ท่า`, `${dropped.length} of ${live.length} lifts dropped together`));
  }

  if (rirNow.length >= 5 && rirBefore.length >= 5 && mean(rirNow) <= mean(rirBefore) - 0.7 && mean(rirNow) <= 1.2) {
    score += 1;
    signs.push(t(`แรงเหลือท้ายเซตลดจาก ${round1(mean(rirBefore))} เหลือ ${round1(mean(rirNow))} ครั้ง`, `Reps in reserve fell from ${round1(mean(rirBefore))} to ${round1(mean(rirNow))}`));
  }

  const load = loadStatus(data, new Date(today + "T12:00:00"));
  if (load.kind === "spike") {
    score += 1;
    signs.push(t(`เซตต่อสัปดาห์พุ่งขึ้น ${load.pct}%`, `Weekly sets jumped ${load.pct}%`));
  } else if (load.kind === "deloadDue") {
    score += 1;
    signs.push(t(`ดันติดกันมา ${load.weeks} สัปดาห์ยังไม่ได้พักเบา`, `${load.weeks} straight weeks without a lighter one`));
  }
  if (data.sleepLog?.length) {
    const near = data.sleepLog.filter((s) => daysBetween(s.date, today) >= 0 && daysBetween(s.date, today) < 7);
    if (near.length >= 4 && mean(near.map((s) => s.hours)) < 6.5) {
      score += 1;
      signs.push(t(`นอนเฉลี่ย ${round1(mean(near.map((s) => s.hours)))} ชม.`, `Sleeping ${round1(mean(near.map((s) => s.hours)))} h on average`));
    }
  }
  // เพิ่งพักเบาไปไม่ถึงสองสัปดาห์ — ตัวเลขช่วงก่อนพักยังค้างในหน้าต่าง ห้ามสั่งพักซ้ำ
  const rested = data.deload ? daysBetween(data.deload.to, today) : 99;
  if (rested >= 0 && rested <= 14) score = Math.min(score, 1);
  // ต้องมีหลักฐานอย่างน้อยสองทางถึงจะบอกให้เบา — ดันต่อเนื่องอย่างเดียวแต่แรงยังขึ้นอยู่ ไม่ต้องหยุด
  return { state: score >= 3 ? "deload" : score >= 1 ? "watch" : "push", signs, need: 0 };
}

// ── ท่าแข่ง ──

export type CompKey = "squat" | "bench" | "deadlift";
// รับเฉพาะท่าที่ใช้แข่งจริง — เอาเลกเพรสหรืออินไคลน์มาคิดยอดรวมจะได้ตัวเลขที่ขึ้นเวทีแล้วพัง
const COMP: { key: CompKey; names: string[] }[] = [
  { key: "squat", names: ["Barbell Squat"] },
  { key: "bench", names: ["Barbell Bench Press"] },
  { key: "deadlift", names: ["Deadlift", "Sumo Deadlift"] },
];
const COMP_TH: Record<CompKey, string> = { squat: "สควอท", bench: "เบนช์", deadlift: "เดดลิฟต์" };
const COMP_EN: Record<CompKey, string> = { squat: "Squat", bench: "Bench", deadlift: "Deadlift" };
export const compName = (k: CompKey): string => pick(COMP_TH, COMP_EN, k);

export interface CompLift {
  key: CompKey;
  max: number;
  /** ทำได้กี่ครั้งในเซตที่ใช้ประเมิน — ยิ่งน้อยยิ่งแม่น */
  reps: number;
  sure: "high" | "mid" | "low";
  /** น้ำหนักเรียกครั้งที่ 1-3 */
  attempts: [number, number, number];
  trend: Trend;
}

export interface CompReport {
  lifts: CompLift[];
  missing: CompKey[];
  total: number | null;
  dots: number | null;
  bodyweight: number | null;
  /** ท่าที่ตามหลังท่าอื่นของตัวเอง + ตามอยู่กี่ % */
  weak: { key: CompKey; pct: number } | null;
}

const plate = (kg: number): number => Math.floor(kg / 2.5 + 1e-6) * 2.5;

/** คะแนน DOTS — เทียบยอดรวมข้ามรุ่นน้ำหนักตัว */
export function dots(total: number, bw: number, sex: "m" | "f"): number {
  const [a, b, c, d, e] =
    sex === "m"
      ? [-0.000001093, 0.0007391293, -0.1918759221, 24.0900756, -307.75076]
      : [-0.0000010706, 0.0005158568, -0.1126655495, 13.6175032, -57.96288];
  // สูตรใช้ได้เฉพาะช่วงน้ำหนักตัวที่เก็บข้อมูลมา นอกช่วงพหุนามจะเพี้ยน
  const x = Math.min(sex === "m" ? 210 : 150, Math.max(40, bw));
  return Math.round(((total * 500) / (a * x ** 4 + b * x ** 3 + c * x ** 2 + d * x + e)) * 10) / 10;
}

export function competition(data: Data, lifts: LiftReport[], bodyweight: number | null): CompReport {
  const out: CompLift[] = [];
  const missing: CompKey[] = [];
  for (const c of COMP) {
    const hits = lifts.filter((l) => l.metric === "kg" && l.kind !== "plate" && c.names.some((n) => normName(n) === l.key.split("|")[0]));
    const best = hits.sort((a, b) => toKg(b.kind, b.current) - toKg(a.kind, a.current))[0];
    if (!best) {
      missing.push(c.key);
      continue;
    }
    const from = [...best.points].reverse().find((p) => p.value === best.current) ?? best.points[best.points.length - 1];
    const extra = barExtra(data, { name: best.name, unit: best.kind });
    const top = from.sets.reduce((a, s) => (epley1RM((s.weight ?? 0) + extra, s.reps ?? 0) > epley1RM((a.weight ?? 0) + extra, a.reps ?? 0) ? s : a));
    const reps = top.reps ?? 0;
    const max = Math.round(toKg(best.kind, best.current));
    out.push({
      key: c.key,
      max,
      reps,
      sure: reps <= 5 ? "high" : reps <= 8 ? "mid" : "low",
      // 91 / 96 / 100% ของครั้งที่สาม — รูปแบบของนักกีฬาที่ยกผ่านครบในชิงแชมป์โลก IPF (Travis 2021)
      attempts: [plate(max * 0.91), plate(max * 0.96), plate(max)],
      trend: best.trend,
    });
  }
  const total = missing.length ? null : out.reduce((a, l) => a + l.max, 0);
  const sex = data.profile?.sex;

  // สัดส่วนทั่วไปของสามท่า — เทียบกับ "ท่าอื่นของตัวเอง" จึงไม่ขึ้นกับว่าแข็งแรงระดับไหน
  let weak: CompReport["weak"] = null;
  if (!missing.length) {
    const ref: Record<CompKey, number> = { squat: 1.5, bench: sex === "f" ? 0.9 : 1.1, deadlift: 1.8 };
    const rel = out.map((l) => ({ key: l.key, v: l.max / ref[l.key] })).sort((a, b) => a.v - b.v);
    const pct = Math.round((1 - rel[0].v / rel[1].v) * 100);
    if (pct >= 12) weak = { key: rel[0].key, pct };
  }
  return { lifts: out, missing, total, dots: total && bodyweight && sex ? dots(total, bodyweight, sex) : null, bodyweight, weak };
}

// ── คำแนะนำ ──

export type InsightAction =
  | { kind: "deload" }
  /** ตั้งน้ำหนักครั้งหน้าให้ท่านี้ */
  | { kind: "target"; exIds: string[]; kg: number }
  | { kind: "sets"; exId: string; delta: 1 | -1 }
  | { kind: "reps"; exIds: string[]; rmin: number; rmax: number; kg: number };

export interface Insight {
  id: string;
  tone: "bad" | "warn" | "good";
  /** ท่าที่เกี่ยวข้อง — ใช้เปิดหน้ารายละเอียด */
  lift?: string;
  title: string;
  /** ตัวเลขที่ทำให้สรุปแบบนี้ */
  why: string;
  todo: string;
  action?: InsightAction;
}

/** ปัดลงให้ใส่แผ่น/หมุดได้จริง แล้วลบบาร์ออกถ้าผู้ใช้จดเป็นแผ่นล้วน */
function loggable(data: Data, ex: Exercise, realKg: number, last: number): number {
  const step = stepFor(data, ex);
  // เครื่องต้องลงหมุดที่มีจริง นับจากเลขที่ใช้อยู่
  if (ex.machine) {
    const v = +(last + Math.floor((realKg - last) / step + 1e-6) * step).toFixed(2);
    return v > 0 ? v : last;
  }
  return Math.max(step, +(Math.floor((realKg - barExtra(data, ex)) / step + 1e-6) * step).toFixed(2));
}

const lastWeight = (l: LiftReport): number => Math.max(0, ...l.points[l.points.length - 1].sets.map((s) => s.weight ?? 0));

/** หาสาเหตุที่ท่าตัน — ไล่จากสาเหตุที่ "แก้ได้ทันทีและมีหลักฐานชัด" ไปหาสาเหตุที่ต้องเดามากขึ้น */
function diagnose(data: Data, l: LiftReport, ex: Exercise, exec: Execution, cutting: number | null, today: string): Insight {
  const down = l.trend === "down";
  const u = l.metric === "kg" ? l.unit : l.metric === "reps" ? t("ครั้ง", "reps") : t("วิ", "s");
  const base = {
    id: `lift-${l.key}`,
    lift: l.key,
    tone: down ? ("bad" as const) : ("warn" as const),
    title: down ? t(`${l.name} แรงตก`, `${l.name} is going backwards`) : t(`${l.name} ตัน`, `${l.name} has stalled`),
  };
  const fact = down
    ? t(`ลดลง ${Math.abs(l.pctPerWeek ?? 0)}% ต่อสัปดาห์`, `Down ${Math.abs(l.pctPerWeek ?? 0)}% a week`)
    : t(`${l.sinceBest} ครั้งล่าสุดยังไม่ชนะ ${Math.max(...l.points.slice(-1 - l.sinceBest).map((p) => p.value))} ${u}`, `${l.sinceBest} sessions without beating ${Math.max(...l.points.slice(-1 - l.sinceBest).map((p) => p.value))} ${u}`);

  // 1. มาฝึกไม่ถึง — สาเหตุอื่นวินิจฉัยไม่ได้เลยถ้าท่านี้แทบไม่ได้เล่น
  const did = l.points.filter((p) => daysBetween(p.date, today) < 28).length;
  const plan = (l.exIds.length * 28) / cycleLen(data);
  if (exec.days >= 28 && did < plan * 0.65)
    return {
      ...base,
      why: `${fact} · ${t(`4 สัปดาห์นี้เล่นท่านี้ ${did} จาก ${Math.round(plan)} ครั้ง`, `you did ${did} of ${Math.round(plan)} planned sessions in 4 weeks`)}`,
      todo: t("ยังไม่ต้องแก้ตาราง เอาท่านี้ขึ้นเป็นท่าแรกของวันแล้วเล่นให้ครบก่อน", "Leave the program alone. Do this lift first and get every session in."),
    };

  const rirs = l.points.slice(-4).map((p) => p.rir).filter((v): v is number => v !== undefined);
  const weightKg = l.metric === "kg" && ex.type === "weight";

  // 2. เบาไป
  if (weightKg && rirs.length >= 2 && mean(rirs) >= 2.75) {
    const kg = +(lastWeight(l) + stepFor(data, ex)).toFixed(2);
    return {
      ...base,
      why: `${fact} · ${t(`แต่ยังเหลือแรงเฉลี่ย ${round1(mean(rirs))} ครั้งท้ายเซต`, `yet you finish with ${round1(mean(rirs))} reps to spare`)}`,
      todo: t(`ขึ้นเป็น ${kg} ${l.unit} ครั้งหน้า แล้วเล่นจนเหลือ 1-2 ครั้ง`, `Go to ${kg} ${l.unit} next time and stop 1-2 reps short of failure`),
      action: { kind: "target", exIds: l.exIds, kg },
    };
  }

  // 3. กำลังลดน้ำหนักตัวเร็ว — แรงทรงตัวตอนนี้ถือว่าชนะแล้ว
  if (cutting !== null && cutting <= -0.7)
    return {
      ...base,
      tone: "warn",
      why: `${fact} · ${t(`น้ำหนักตัวลด ${Math.abs(cutting)}% ต่อสัปดาห์`, `bodyweight falling ${Math.abs(cutting)}% a week`)}`,
      todo: t("ช่วงนี้รักษาน้ำหนักที่ยกไว้ก็พอ ถ้าอยากให้แรงขึ้น ลดน้ำหนักตัวให้ช้าลงเหลือราว 0.5% ต่อสัปดาห์", "Holding your weights is a win right now. To gain strength, slow the cut to about 0.5% a week."),
    };

  // 4. ล้า: แรงตก + เล่นถึงหมดแรงทุกครั้ง -> ถอยแล้วไต่ใหม่
  if (weightKg && down && (rirs.length < 2 || mean(rirs) <= 1)) {
    const kg = loggable(data, ex, lastWeight(l) * 0.9 + barExtra(data, ex), lastWeight(l));
    if (kg < lastWeight(l))
      return {
        ...base,
        why: rirs.length >= 2 ? `${fact} · ${t(`เล่นจนเหลือแรง ${round1(mean(rirs))} ครั้งทุกครั้ง`, `finishing with only ${round1(mean(rirs))} reps in reserve`)}` : fact,
        todo: t(`ถอยเหลือ ${kg} ${l.unit} แล้วไต่กลับทีละขั้น`, `Drop to ${kg} ${l.unit} and build back up`),
        action: { kind: "target", exIds: l.exIds, kg },
      };
  }

  // 5. ปริมาณของกล้ามหลักน้อยไป
  const prime = muscleMap(ex.name).find((h) => h.w >= 1)?.m;
  const m = prime ? exec.muscles.find((x) => x.muscle === prime) : undefined;
  const daySets = exercisesForDay(data, ex.day).reduce((a, e) => a + e.sets, 0);
  if (m && m.done < m.min && m.planned < m.min && daySets < getMaxSetsPerSession(data) && ex.sets < 6)
    return {
      ...base,
      why: `${fact} · ${t(`${muscleName(m.muscle)}ได้จริง ${m.done} เซตต่อสัปดาห์`, `${muscleName(m.muscle)} gets ${m.done} sets a week`)}`,
      todo: t(`เพิ่มเป็น ${ex.sets + 1} เซต`, `Go to ${ex.sets + 1} sets`),
      action: { kind: "sets", exId: ex.id, delta: 1 },
    };

  // 6. มากไป
  if (m && down && m.done > m.max * 1.1 && ex.sets > 2)
    return {
      ...base,
      why: `${fact} · ${t(`${muscleName(m.muscle)}ได้ถึง ${m.done} เซตต่อสัปดาห์`, `${muscleName(m.muscle)} is at ${m.done} sets a week`)}`,
      todo: t(`ลดเหลือ ${ex.sets - 1} เซต`, `Cut to ${ex.sets - 1} sets`),
      action: { kind: "sets", exId: ex.id, delta: -1 },
    };

  // 7. เล่นแบบเดิมนานจนร่างกายชิน -> เปลี่ยนช่วงครั้ง พร้อมคำนวณน้ำหนักใหม่ให้เลย
  if (weightKg && !ex.amrap) {
    const [rmin, rmax] = ex.rmax <= 6 ? [8, 10] : ex.rmax <= 10 ? [5, 6] : [8, 10];
    const kg = loggable(data, ex, weightForReps(l.current, rmax + 2), lastWeight(l));
    const now = ex.rmin === ex.rmax ? ex.rmax : `${ex.rmin}-${ex.rmax}`;
    return {
      ...base,
      why: `${fact} · ${t(`อยู่ช่วง ${now} ครั้งมาตลอด`, `always in the ${now} rep range`)}`,
      todo: t(`เปลี่ยนเป็น ${rmin}-${rmax} ครั้ง ที่ ${kg} ${l.unit} สัก 4 สัปดาห์`, `Switch to ${rmin}-${rmax} reps at ${kg} ${l.unit} for 4 weeks`),
      action: { kind: "reps", exIds: l.exIds, rmin, rmax, kg },
    };
  }
  return {
    ...base,
    why: fact,
    todo: t("เพิ่มความยากทีละอย่าง เช่น ถ่วงน้ำหนัก ลงช้าลง หรือเพิ่ม 1 ครั้งในเซตแรก", "Make one thing harder: add load, slow the lowering, or add a rep to your first set"),
  };
}

export interface Performance {
  lifts: LiftReport[];
  exec: Execution;
  ready: Readiness;
  comp: CompReport;
  insights: Insight[];
  /** สิ่งที่ผู้ใช้เติมแล้วผลจะแม่นขึ้น */
  gaps: string[];
}

const MAX_INSIGHTS = 4;
/** ปรับอะไรไปแล้วต้องรอเห็นผลก่อน ถึงจะแนะนำเรื่องเดิมซ้ำ */
export const SETTLE_DAYS = 21;

export function analyzePerformance(data: Data, today = todayStr()): Performance {
  const lifts = liftReports(data, today);
  const exec = execution(data, today);
  const ready = readiness(data, lifts, today);
  const bws = [...data.bodyweight].filter((b) => b.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  const bodyweight = bws[bws.length - 1]?.kg ?? null;
  const comp = competition(data, lifts, bodyweight);
  const wt = weightTrend(data);
  const cutting = wt.enough && wt.kgPerWeek !== null && bodyweight ? round1((wt.kgPerWeek / bodyweight) * 100) : null;
  const insights: Insight[] = [];

  if (ready.state === "deload")
    insights.push({
      id: "deload",
      tone: "bad",
      title: t("ร่างกายล้าสะสม ควรพักเบา 1 สัปดาห์", "Fatigue is building. Take a light week."),
      why: ready.signs.join(" · "),
      todo: t(`น้ำหนักเท่าเดิม แต่เหลือ ${Math.round(DELOAD_KEEP * 100)}% ของจำนวนเซต แอปปรับเซตในหน้าวันนี้ให้เอง ${DELOAD_DAYS} วัน`, `Same weights, ${Math.round(DELOAD_KEEP * 100)}% of the sets. The app trims Today for you for ${DELOAD_DAYS} days.`),
      action: { kind: "deload" },
    });
  if (ready.state === "back")
    insights.push({
      id: "back",
      tone: "warn",
      title: t("กลับมาครั้งแรก อย่าเพิ่งยกหนักเท่าเดิม", "First session back: don't chase old numbers"),
      why: ready.signs.join(" · "),
      todo: t("เริ่มที่ราว 90% ของน้ำหนักเดิม แล้วค่อยกลับเข้าที่ใน 1-2 สัปดาห์", "Start near 90% of your old weights and work back over 1-2 weeks"),
    });

  // ช่วงพักเบาหรือเพิ่งกลับมา แรงตกเป็นเรื่องปกติ การไล่แก้รายท่าตอนนั้นจะแก้ผิดจุด
  if (ready.state !== "deload" && ready.state !== "back" && ready.state !== "deloading") {
    const byId = new Map(data.exercises.map((e) => [e.id, e]));
    const settling = (l: LiftReport): boolean => l.exIds.some((id) => {
      const at = byId.get(id)?.tunedAt;
      return !!at && daysBetween(at, today) < SETTLE_DAYS;
    });
    const stuck = lifts.filter((l) => l.exIds.length && !settling(l) && (l.trend === "down" || l.trend === "stalled")).sort((a, b) => Number(b.trend === "down") - Number(a.trend === "down"));
    for (const l of stuck.slice(0, 3)) insights.push(diagnose(data, l, byId.get(l.exIds[0])!, exec, cutting, today));
  }

  const missed = exec.days >= 21 ? exec.muscles.filter((m) => m.planned >= 4 && m.done < m.planned * 0.6).sort((a, b) => a.done / a.planned - b.done / b.planned) : [];
  if (missed.length)
    insights.push({
      id: "missed",
      tone: "warn",
      title: t(`${missed.slice(0, 2).map((m) => muscleName(m.muscle)).join(" กับ")} ฝึกไม่ถึงที่วางไว้`, `${missed.slice(0, 2).map((m) => muscleName(m.muscle)).join(" and ")} trained less than planned`),
      why: missed.slice(0, 2).map((m) => t(`${muscleName(m.muscle)} ทำจริง ${m.done} จาก ${m.planned} เซต`, `${muscleName(m.muscle)}: ${m.done} of ${m.planned} sets`)).join(" · "),
      todo: t("ย้ายวันที่ข้ามบ่อยไปวันที่ว่างแน่ๆ หรือย้ายท่าของมัดนี้ขึ้นมาเล่นก่อน", "Move the day you keep skipping, or put this muscle first"),
    });

  // ท่าที่เพิ่งบอกให้ถอยหรือเปลี่ยนอยู่แล้ว ห้ามบอกซ้ำว่าให้เล่นหนักขึ้น สองข้อจะขัดกันเอง
  const weakNames = COMP.find((c) => c.key === comp.weak?.key)?.names.map(normName) ?? [];
  if (comp.weak && insights.length < MAX_INSIGHTS && !insights.some((i) => i.lift && weakNames.includes(i.lift)))
    insights.push({
      id: "weak",
      tone: "warn",
      title: t(`${compName(comp.weak.key)}ตามท่าอื่นอยู่`, `Your ${compName(comp.weak.key).toLowerCase()} is lagging`),
      why: t(`ต่ำกว่าสัดส่วนของอีกสองท่าราว ${comp.weak.pct}%`, `About ${comp.weak.pct}% behind the proportions of your other two lifts`),
      todo: t("เล่นท่านี้เป็นท่าแรกของวันตอนแรงเต็ม และให้โดนสัปดาห์ละ 2 ครั้ง ยอดรวมจะขึ้นเร็วที่สุดจากตรงนี้", "Do it first while fresh, twice a week. This is the quickest way to raise your total."),
    });

  const gaps: string[] = [];
  const recentSets = lifts.filter((l) => l.exIds.length && l.metric === "kg").flatMap((l) => l.points.slice(-4));
  if (recentSets.length >= 4 && recentSets.filter((p) => p.rir !== undefined).length < recentSets.length * 0.5)
    gaps.push(t("กดบอกแรงที่เหลือหลังจบท่า จะแยกได้ว่าตันเพราะเบาไปหรือเพราะล้า", "Tap reps-in-reserve after each lift, so we can tell too light from too tired"));
  if (!bodyweight) gaps.push(t("ชั่งน้ำหนักตัว จะได้แรงค์และคะแนนเทียบรุ่น", "Log your bodyweight to get a rank and a score across weight classes"));

  return { lifts, exec, ready, comp, insights: insights.slice(0, MAX_INSIGHTS), gaps };
}

// ── กดแล้วเกิดขึ้นจริง ──

export const DELOAD_DAYS = 7;

const addDays = (iso: string, n: number): string => {
  const d = new Date(iso + "T12:00:00");
  d.setDate(d.getDate() + n);
  return todayStr(d);
};

export function applyInsight(d: Data, a: InsightAction, today = todayStr()): void {
  if (a.kind === "deload") {
    d.deload = { from: today, to: addDays(today, DELOAD_DAYS - 1) };
    return;
  }
  for (const id of a.kind === "sets" ? [a.exId] : a.exIds) {
    const ex = d.exercises.find((e) => e.id === id);
    if (!ex) continue;
    ex.tunedAt = today;
    if (a.kind === "sets") {
      ex.sets = Math.max(1, ex.sets + a.delta);
      continue;
    }
    if (a.kind === "reps") {
      ex.rmin = a.rmin;
      ex.rmax = a.rmax;
    }
    // เล่นท่านี้ไปแล้ววันนี้ = น้ำหนักใหม่เริ่มใช้ครั้งหน้า ไม่งั้นเซตของวันนี้จะถูกนับว่า "ใช้ไปแล้ว"
    const trainedToday = d.history[id]?.some((s) => s.date === today && s.sets.some(Boolean));
    ex.nextTarget = { kg: a.kg, from: trainedToday ? addDays(today, 1) : today };
  }
}
