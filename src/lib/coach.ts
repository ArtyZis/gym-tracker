// โค้ชประจำท่า: วันนี้ยกเท่าไหร่ เซตละกี่ครั้ง · เซตต่อไปปรับไหม · ครั้งหน้าเท่าไหร่
//
// progression.ts ตัดสินจากประวัติของท่านั้นท่าเดียว ไฟล์นี้เติมสิ่งที่โค้ชเห็นแต่ท่าเดียวมองไม่เห็น:
// ความล้าทั้งตัว · ท่าเดียวกันที่เล่นอีกวัน · และสิ่งที่เพิ่งเกิดในเซตเมื่อกี้

import type { Data, Exercise, SetLog } from "./store";
import { isDeloading, todayStr } from "./store";
import type { LiftReport, ReadyState } from "./performance";
import { keyOf, liftReports, readiness } from "./performance";
import type { TargetSuggestion } from "./progression";
import { barExtra, epley1RM, fitLoad, stepFor, suggestTarget, weightForReps } from "./progression";
import { findTemplate } from "./exerciseDB";
import { sameUnit, unitKind, unitName } from "./units";
import { t } from "./i18n";

/** คิดครั้งเดียวต่อข้อมูลหนึ่งชุด แล้วใช้กับทุกท่าในหน้า */
export interface CoachState {
  lifts: LiftReport[];
  ready: ReadyState;
}

export function coachState(data: Data): CoachState {
  const lifts = liftReports(data);
  return { lifts, ready: readiness(data, lifts).state };
}

export interface CoachPlan extends TargetSuggestion {
  reps: number[];
  /** ต่างจากครั้งก่อนเท่าไหร่ — null = ไม่มีครั้งก่อนให้เทียบ */
  delta: number | null;
  /** หนักกี่ % ของแรงสูงสุดที่ประเมินไว้ (รวมบาร์) */
  pct: number | null;
  max: number | null;
  /** ควรหยุดเซตตอนไหน */
  cue: string;
}

const topWeight = (sets: (SetLog | null)[]): number => Math.max(0, ...sets.map((s) => s?.weight ?? 0));

function effortCue(data: Data, ex: Exercise, kind: TargetSuggestion["kind"]): string {
  if (ex.type === "time" || isDeloading(data)) return "";
  const tpl = findTemplate(ex.name);
  const heavy = tpl?.fatigue === "high";
  if (data.settings.toFailure === true && !heavy) return t("ดันจนหมดแรงได้", "Go to failure");
  // ท่าหนักคือที่ที่ฟอร์มพังแล้วเจ็บจริง แม้เปิดโหมดหมดแรงก็ยังให้เหลือไว้
  if (heavy) return t("หยุดตอนยังเหลือแรง 1-2 ครั้ง", "Stop with 1-2 reps left");
  if (kind === "start" || kind === "settle") return t("หยุดตอนยังเหลือแรง 2 ครั้ง", "Stop with 2 reps left");
  return tpl?.pattern === "isolation" ? t("เซตสุดท้ายดันจนเกือบหมดแรงได้", "Push the last set close to failure") : t("หยุดตอนยังเหลือแรง 1-2 ครั้ง", "Stop with 1-2 reps left");
}

/** after = เป้าของครั้งหน้า คิดจากที่เพิ่งเล่นจบวันนี้ */
export function coachPlan(data: Data, ex: Exercise, st: CoachState | null, after = false): CoachPlan {
  let p = suggestTarget(data, ex, after);
  const same = (n: number): number[] => Array.from({ length: ex.sets }, () => n);
  const prev = sameUnit(data.history[ex.id] || [], ex.unit).filter((s) => after || s.date !== todayStr()).at(-1);
  const last = prev ? topWeight(prev.sets) : 0;
  const kind = unitKind(ex.unit);
  const unit = unitName(ex.unit);
  const extra = barExtra(data, ex);
  const weighted = ex.type === "weight";
  const lift = weighted && kind !== "plate" ? st?.lifts.find((l) => l.metric === "kg" && l.kind === kind && (l.exIds.includes(ex.id) || l.key === keyOf(ex.name))) : undefined;

  // แรงตกหลายท่าพร้อมกัน = ทั้งตัวล้า เพิ่มน้ำหนักตอนนี้มีแต่จะพลาด
  if (weighted && p.kind === "up" && st?.ready === "deload" && last)
    p = {
      weight: last,
      kind: "hold",
      reps: same(ex.rmax),
      msg: t(
        `ท่านี้พร้อมขึ้นแล้ว แต่ช่วงนี้แรงตกพร้อมกันหลายท่า ใช้ ${last} ${unit} เท่าเดิมไปก่อน`,
        `This lift is ready to go up, but several lifts have dropped together. Keep ${last} ${unit} for now`,
      ),
    };

  // ไม่เคยเล่นในวันนี้ของตาราง แต่ท่าเดียวกันเล่นอยู่อีกวัน — รู้แรงอยู่แล้ว ไม่ต้องให้เดา
  if (weighted && p.kind === "start" && !ex.seedNoted && !ex.nextTarget && lift && ex.rmax <= 20) {
    const from = topWeight(lift.points[lift.points.length - 1].sets);
    const raw = weightForReps(lift.current, ex.rmax + 2) - extra;
    let kg = fitLoad(data, ex, raw, from);
    if (kg > raw && kg - stepFor(data, ex) > 0) kg = +(kg - stepFor(data, ex)).toFixed(2);
    if (raw > 0)
      p = {
        weight: kg,
        kind: "start",
        reps: same(ex.rmax),
        msg: t(`คิดจาก ${lift.name} ที่เล่นไว้แล้ว ลองเซตแรกแล้วปรับได้เลย`, `Worked out from the ${lift.name} you've already logged. Try a set and adjust`),
      };
  }

  const reps = p.reps ?? same(ex.rmax > 100 ? 8 : ex.rmax);
  const max = lift ? Math.round(lift.current) : null;
  const pct = max && p.weight && ex.rmax <= 12 ? Math.round(((p.weight + extra) / max) * 100) : null;
  return {
    ...p,
    reps,
    delta: p.weight !== null && last ? +(p.weight - last).toFixed(2) : null,
    pct: pct && pct <= 100 ? pct : null,
    max,
    cue: effortCue(data, ex, p.kind),
  };
}

export interface NextSet {
  weight: number;
  reps: number;
  msg: string;
}

/**
 * ปรับน้ำหนักเซตที่เหลือจากเซตที่เพิ่งจบ — ไม่ใช่รอไปแก้ครั้งหน้า
 *
 * พูดเฉพาะตอนห่างเป้าชัดๆ พลาดไปครั้งเดียวเป็นเรื่องปกติของความล้า ทักทุกเซตแล้วคนเลิกอ่าน
 */
export function nextSet(data: Data, ex: Exercise, done: SetLog[]): NextSet | null {
  const s = done[done.length - 1];
  if (ex.type !== "weight" || !s?.weight || !s.reps || done.length >= ex.sets) return null;
  const inc = stepFor(data, ex);
  const unit = unitName(ex.unit);
  const plate = unitKind(ex.unit) === "plate";
  const extra = barExtra(data, ex);

  // คนที่เล่นจนหมดแรง เซตหลังๆ ครั้งตกอยู่แล้วโดยตั้งใจ
  const miss = (data.settings.toFailure === true ? 3 : 2) + (ex.rmin >= 12 ? 1 : 0);
  if (s.reps <= ex.rmin - miss) {
    const able = weightForReps(epley1RM(s.weight + extra, s.reps), ex.rmin + 1) - extra;
    const floor = (s.weight + extra) * 0.8 - extra;
    const step = +(s.weight - inc).toFixed(2);
    const kg = plate ? step : Math.min(step, fitLoad(data, ex, Math.max(able, floor), s.weight));
    if (kg <= 0) return null;
    return {
      weight: kg,
      reps: ex.rmin,
      msg: t(`เซตเมื่อกี้ได้ ${s.reps} ครั้ง ลดเหลือ ${kg} ${unit} แล้วเอาให้ถึง ${ex.rmin}`, `That set was ${s.reps} reps. Drop to ${kg} ${unit} and get ${ex.rmin}`),
    };
  }
  // เกินเพดานไปเยอะตั้งแต่เซตแรก = เบาไปจริง ไม่ต้องเสียทั้งท่า
  if (done.length === 1 && !isDeloading(data) && s.reps >= ex.rmax + 3) {
    const kg = +(s.weight + inc).toFixed(2);
    if (plate || inc / (s.weight + extra) <= 0.2)
      return {
        weight: kg,
        reps: ex.rmax,
        msg: t(`เซตเมื่อกี้ได้ถึง ${s.reps} ครั้ง เบาไป ขึ้นเป็น ${kg} ${unit}`, `${s.reps} reps on that set, so it's too light. Go up to ${kg} ${unit}`),
      };
  }
  return null;
}
