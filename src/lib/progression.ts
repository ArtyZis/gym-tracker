// คำนวณเป้าน้ำหนักวันนี้ + warm-up ramp จากประวัติครั้งล่าสุด

import type { Data, Exercise, SessionLog, SetLog } from "./store";
import { isDeloading, todayStr } from "./store";
import { muscleMap } from "./analyzer";
import { findTemplate } from "./exerciseDB";
import { pick, repsText, secText, t } from "./i18n";
import { fromKg, sameUnit, toKg, unitKind, unitName } from "./units";

export interface TargetSuggestion {
  weight: number | null;
  kind: "start" | "up" | "hold" | "push" | "settle";
  msg: string;
  /** เป้าครั้งของแต่ละเซต — ไม่มี = ใช้ช่วงครั้งของท่าตามปกติ */
  reps?: number[];
  /** เป้าครั้งเป็นขั้นต่ำ ได้มากกว่านี้ยิ่งดี — น้ำหนักเพิ่งเปลี่ยน ยังไม่รู้ว่าทำได้กี่ครั้งแน่ */
  atLeast?: boolean;
}

// ── นิสัยการขึ้นน้ำหนักต่างกันตามชนิดท่า ──
//
// ท่าเดี่ยว (isolation) โดยเฉพาะเคเบิล/ดัมเบลเล็ก ขึ้นน้ำหนักทีคือกระโดดเป็น % ที่เยอะมาก
// เทียบกับท่ารวม เช่น lateral raise 5→7.5 kg คือ +50% ซึ่งไม่มีทางทำเรปเท่าเดิมได้
// ท่าพวกนี้จึงต้อง "ดันเรปให้เต็มช่วงก่อน" แล้วค่อยขยับน้ำหนัก และคุมฟอร์มสำคัญกว่าตัวเลข
//
// คืนคำแนะนำเป็นข้อความสั้นๆ ต่อท้าย เพื่อให้ผู้ใช้รู้ว่าทำไมระบบถึงไม่รีบให้ขึ้นน้ำหนัก
export interface LiftStyle {
  /** ต้องทำเรปเต็มช่วงติดกันกี่ครั้งก่อนถึงจะแนะนำให้ขึ้นน้ำหนัก */
  holdRounds: number;
  /** ขยับน้ำหนักได้ทีละกี่เท่าของ inc */
  stepMul: number;
  note?: string;
}

export function liftStyle(ex: Exercise, toFailure = false): LiftStyle {
  const tpl = findTemplate(ex.name);
  const isolation = tpl?.pattern === "isolation";
  const cable = tpl?.equip?.includes("cable");
  const machine = tpl?.equip?.includes("machine");
  const heavy = tpl?.fatigue === "high";

  // โหมดหมดแรงไม่ได้ "ดันเรปให้เต็มช่วง" — โน้ตเดิมจะขัดกับคำแนะนำหลักที่อยู่ข้างหน้า
  if (isolation && cable)
    return {
      holdRounds: 2,
      stepMul: 1,
      note: toFailure
        ? t("ท่าเดี่ยวแบบเคเบิล — หมดแรงได้ แต่คุมฟอร์มให้นิ่งจนเซตสุดท้าย", "Cable isolation — go to failure, but keep the form tight to the last rep.")
        : t(
            "ท่าเดี่ยวแบบเคเบิล — คุมฟอร์มให้นิ่งแล้วดันเรปให้เต็มช่วงก่อน ยังไม่ต้องรีบเพิ่มน้ำหนัก",
            "Cable isolation — keep the form tight and fill out the rep range first; no rush to add weight.",
          ),
    };
  if (isolation)
    return {
      holdRounds: 2,
      stepMul: 1,
      note: toFailure
        ? t("ท่าเดี่ยว — เหมาะกับการดันจนหมดแรง ขยับน้ำหนักทีละสเต็ปเล็ก", "Isolation — a good place to go to failure; move up in small steps.")
        : t("ท่าเดี่ยว — เพิ่มเรปให้เต็มช่วงก่อน แล้วค่อยขยับน้ำหนักทีละสเต็ปเล็ก", "Isolation — max out the rep range first, then move up in small steps."),
    };
  if (machine)
    return {
      holdRounds: 1,
      stepMul: 1,
      note: t("เครื่อง — ขยับตามหมุดที่มี ถ้ากระโดดแล้วเรปตกเยอะให้กลับมาน้ำหนักเดิม", "Machine — move pin by pin; if reps drop hard after a jump, go back down."),
    };
  if (heavy)
    return {
      holdRounds: 1,
      stepMul: 1,
      // ท่าหนักคือที่ที่การหมดแรงอันตรายที่สุด — เตือนตรงนี้ที่เดียวพอ ไม่ต้องห้าม
      note: toFailure
        ? t("ท่าหนัก — เหลือไว้ 1-2 ครั้งดีกว่าหมดแรงจริง ฟอร์มพังตอนล้าคือตอนที่เจ็บ", "Heavy lift — leave 1-2 in reserve rather than true failure; form breaking under fatigue is how people get hurt.")
        : t("ท่าหนัก — ขึ้นทีละน้อยและคงฟอร์มไว้สำคัญกว่าตัวเลข", "Heavy lift — small jumps, and holding form matters more than the number."),
    };
  return { holdRounds: 1, stepMul: 1 };
}

/** เซตที่ทำได้จริง แยกตามน้ำหนัก — ใช้ดูว่ามีการลดน้ำหนักกลางท่าไหม */
interface SetGroup {
  weight: number;
  reps: number[];
}

function groupByWeight(done: SetLog[]): SetGroup[] {
  const map = new Map<number, number[]>();
  for (const s of done) {
    const w = s.weight ?? 0;
    if (!map.has(w)) map.set(w, []);
    map.get(w)!.push(s.reps || 0);
  }
  return [...map.entries()].map(([weight, reps]) => ({ weight, reps })).sort((a, b) => b.weight - a.weight);
}

/**
 * ปัดน้ำหนักให้ลงหมุด/แผ่นที่มีจริง
 *
 * เครื่องนับจากเลขที่เพิ่งใช้ (from) ไม่ใช่จากศูนย์ — แผ่นบนสุดมักหนักไม่เท่าแผ่นอื่น
 * เครื่องที่เป็น 5, 12, 19, 26 ขยับทีละ 7 แต่ไม่มีเลขไหนหาร 7 ลงตัวเลย
 */
const roundToStep = (w: number, step: number, from = 0): number => {
  const v = +(from + Math.round((w - from) / step) * step).toFixed(2);
  return v > 0 ? v : from || step;
};
/** ปัดให้ลงน้ำหนักที่ใส่ได้จริงของท่านี้ โดยนับจากเลขที่ใช้อยู่ถ้าเป็นเครื่อง */
export const fitLoad = (data: Data, ex: Exercise, x: number, from: number): number => roundToStep(x, stepFor(data, ex), pinned(ex) ? from : 0);
const pinned = (ex: Exercise): boolean => ex.machine === true || unitKind(ex.unit) === "plate";

/**
 * สเต็ปที่ขยับได้จริงของท่านี้
 *
 * ท่าบาร์เบลถูกจำกัดด้วยแผ่นที่ยิมมี ไม่ใช่ค่า inc ในคลัง — คลังตั้ง 2.5 ไว้โดยสมมติว่า
 * มีแผ่น 1.25 ให้ใส่ข้างละแผ่น แต่ยิมหลายที่ไม่มี การบอกให้ขึ้น 2.5 จึงทำตามไม่ได้จริง
 * ท่าเครื่อง/เคเบิล/ดัมเบลไม่เกี่ยว เพราะขยับตามหมุดหรือคู่ดัมเบลที่มี
 */
export function stepFor(data: Data, ex: Exercise): number {
  const base = ex.inc || 2.5;
  // ไม่เคยบอกว่ายิมมีแผ่นเล็กสุดเท่าไหร่ = เชื่อสเต็ปที่ตั้งไว้ในท่า
  if (!usesPlates(data, ex) || data.settings.minPlateKg === undefined) return base;
  return Math.max(base, barbellStep(data));
}

/** จำนวนครั้งล่าสุดติดกันที่เล่นน้ำหนักเท่านี้ — ใช้กันคำแนะนำวนไปกลับ */
function roundsAtWeight(sessions: SessionLog[], weight: number): number {
  let n = 0;
  for (let i = sessions.length - 1; i >= 0; i--) {
    const first = sessions[i].sets.find(Boolean);
    if (!first || first.weight !== weight) break;
    n++;
  }
  return n;
}

/**
 * เคยขึ้นไปลองน้ำหนักนี้แล้วทำไม่ถึงช่วงเป้าไหม
 *
 * ดูย้อนแค่ 3 ครั้งล่าสุดโดยตั้งใจ: ถ้าจำนานกว่านั้น คนที่แข็งแรงขึ้นแล้วจริงๆ
 * จะโดนกฎกันลูปล็อกไว้ที่น้ำหนักเดิมตลอดกาล ซึ่งแย่กว่าการวนไปกลับเสียอีก
 */
function failedAt(sessions: SessionLog[], weight: number, rmin: number): boolean {
  return sessions.slice(-3).some((s) => {
    const sets = s.sets.filter(Boolean) as SetLog[];
    if (!sets.length || sets[0].weight !== weight) return false;
    return Math.min(...sets.map((x) => x.reps || 0)) < rmin;
  });
}

const setsOf = (s: SessionLog): SetLog[] => s.sets.filter(Boolean) as SetLog[];
const total = (sets: SetLog[]): number => sets.reduce((a, s) => a + (s.reps || 0), 0);
const daysAgo = (date: string): number => Math.round((Date.parse(todayStr() + "T00:00:00") - Date.parse(date + "T00:00:00")) / 86400000);

/**
 * เป้าครั้งรายเซตเมื่อน้ำหนักเท่าเดิม — ขอเพิ่มเท่าที่มีหลักฐานว่าทำได้
 *
 * บอกแค่ "ดันให้ถึง 12" กับคนที่เพิ่งได้ 9·8·8 คือเป้าที่พลาดแน่ โค้ชจะขอ 10·9·8
 * เหลือแรงมากขอมาก หมดแรงแล้วขอเพิ่มแค่ครั้งเดียวทั้งท่า
 */
function repGoals(ex: Exercise, done: SetLog[], rir: number | undefined): number[] {
  const last = done.map((s) => s.reps || 0);
  const out = Array.from({ length: ex.sets }, (_, i) => last[i] ?? last[last.length - 1]);
  // เซตท้ายยังเหลือแรง เซตก่อนหน้าที่สดกว่าก็ต้องเหลือด้วย จึงขอเพิ่มได้ทุกเซต
  // หมดแรงพอดี (0) ขอเพิ่มเฉพาะเซตแรก กับเซตที่ได้เท่าเซตท้ายทั้งที่ล้าน้อยกว่า
  const each = rir !== undefined && rir >= 3 ? 2 : 1;
  const tailReps = out[out.length - 1];
  let first = true;
  for (let i = 0; i < out.length; i++) {
    if (out[i] >= ex.rmax) continue;
    if (rir === 0 && !first && (i === out.length - 1 || out[i] > tailReps)) continue;
    out[i] = Math.min(ex.rmax, out[i] + each);
    first = false;
  }
  return out;
}

/** เปลี่ยนน้ำหนักแล้วน่าจะทำได้กี่ครั้ง (ก่อนหมดแรง) — สูตรเดียวกับ 1RM */
const repsAt = (oneRM: number, weight: number): number => 30 * (oneRM / weight - 1);

/**
 * หยุดไปนานแล้วกลับมา ควรเริ่มที่กี่เท่าของเดิม
 *
 * แรงอยู่ได้ราว 3 สัปดาห์โดยแทบไม่ตก หลังจากนั้นค่อยๆ ลง แต่กลับมาเร็วกว่าตอนสร้างครั้งแรกมาก
 * ถอยแล้วไต่กลับ 2-3 รอบจึงคุ้มกว่าฝืนของเดิมแล้วเจ็บ · ถ้ายังฝึกท่าอื่นอยู่ ถอยครึ่งเดียว
 */
function comeback(data: Data, gap: number): number {
  const cut = gap >= 70 ? 0.25 : gap >= 35 ? 0.15 : gap >= 21 ? 0.1 : 0;
  if (!cut) return 1;
  const active = Object.values(data.history).some((logs) => logs.some((s) => daysAgo(s.date) > 0 && daysAgo(s.date) <= 14));
  return 1 - (active ? cut / 2 : cut);
}

/** จำนวนครั้งในสองเดือนที่ลองน้ำหนักนี้แล้วไม่ถึงช่วงเป้า */
const missesAt = (sessions: SessionLog[], weight: number, rmin: number): number =>
  sessions.filter((s) => daysAgo(s.date) <= 56 && setsOf(s)[0]?.weight === weight && setsOf(s).some((x) => (x.reps || 0) < rmin)).length;

/** after = คิดเป้าของ "ครั้งหน้า" จากที่เพิ่งเล่นจบวันนี้ */
export function suggestTarget(data: Data, ex: Exercise, after = false): TargetSuggestion {
  const all = sameUnit(data.history[ex.id] || [], ex.unit).filter((s) => after || s.date !== todayStr());
  // สัปดาห์เบาตั้งใจเล่นน้อย เอามาตัดสินว่าตันหรือทำไม่ครบไม่ได้
  const normal = all.filter((s) => !isDeloading(data, s.date));
  const sessions = normal.length ? normal : all;
  const last = sessions[sessions.length - 1];
  const done: SetLog[] = last ? (last.sets.filter(Boolean) as SetLog[]) : [];

  // น้ำหนักที่กดรับจากหน้าวิเคราะห์มาก่อนตรรกะปกติ — ไม่งั้นสองหน้าจะบอกคนละตัวเลข
  if (ex.nextTarget && ex.type === "weight" && (!last || last.date < ex.nextTarget.from))
    return {
      weight: ex.nextTarget.kg,
      kind: "settle",
      msg: t(
        `ตามแผนที่ปรับไว้: ${ex.nextTarget.kg} ${unitName(ex.unit)} × ${ex.rmin === ex.rmax ? ex.rmax : `${ex.rmin}-${ex.rmax}`} ครั้ง`,
        `From your adjusted plan: ${ex.nextTarget.kg} ${unitName(ex.unit)} × ${ex.rmin === ex.rmax ? ex.rmax : `${ex.rmin}-${ex.rmax}`} reps`,
      ),
    };

  if (!done.length) {
    // ยังไม่เคยเล่นท่านี้ — ถ้าเคยประเมินไว้จากท่าหลัก ใช้เป็นจุดตั้งต้น
    // ต้องบอกชัดว่าเป็น "ค่าประมาณ" ไม่ใช่ตัวเลขที่รู้แน่ ผู้ใช้จะได้ปรับตามจริงตั้งแต่เซตแรก
    if (ex.seededTarget && ex.type === "weight")
      return {
        weight: ex.seededTarget,
        kind: "start",
        msg: ex.seedNoted
          ? t(
              `เริ่มที่ ${ex.seededTarget} ${unitName(ex.unit)} ตามที่จดไว้ในตาราง`,
              `Start at ${ex.seededTarget} ${unitName(ex.unit)}, as written in your program.`,
            )
          : t(
              `ค่าประมาณจากท่าหลัก ~${ex.seededTarget} ${unitName(ex.unit)} — ลองเซตแรกแล้วปรับตามจริงได้เลย`,
              `Estimated from your main lifts ~${ex.seededTarget} ${unitName(ex.unit)} — try a set and adjust from there.`,
            ),
      };
    return {
      weight: null,
      kind: "start",
      msg: t("เซสชันแรก: เลือกน้ำหนักที่ทำได้ตามเป้าแบบเหลือแรง 1-2 ครั้ง", "First session: pick a weight you can hit the target reps with, leaving 1-2 in the tank."),
    };
  }

  if (ex.type === "weight") {
    const unit = unitName(ex.unit);
    const inc = stepFor(data, ex);
    const style = liftStyle(ex, data.settings.toFailure === true);
    const groups = groupByWeight(done);
    const heaviest = groups[0].weight;
    const fit = (x: number): number => roundToStep(x, inc, pinned(ex) ? heaviest : 0);
    const rir = done.map((s) => s.rir).filter((v): v is number => typeof v === "number").pop();
    const same = (n: number): number[] => Array.from({ length: ex.sets }, () => n);
    // เลขแผ่นไม่รู้ว่าหนักเท่าไหร่ คำนวณจาก 1RM ไม่ได้ ขยับได้ทีละแผ่นอย่างเดียว
    const real = unitKind(ex.unit) !== "plate";
    const extra = barExtra(data, ex);

    if (isDeloading(data))
      return {
        weight: heaviest,
        kind: "hold",
        reps: same(Math.min(ex.rmax, Math.max(1, Math.min(...done.map((s) => s.reps || 0))))),
        msg: t(
          `สัปดาห์เบา ใช้ ${heaviest} ${unit} เท่าเดิม เซตน้อยลง หยุดตอนยังเหลือแรง 3 ครั้ง`,
          `Light week: same ${heaviest} ${unit}, fewer sets, stop with 3 reps left`,
        ),
      };

    const gap = after ? 0 : daysAgo(last.date);
    const back = comeback(data, gap);
    if (back < 1) {
      const weeks = Math.round(gap / 7);
      const kg = real ? Math.min(heaviest, Math.max(fit((heaviest + extra) * back - extra), Math.min(inc, heaviest))) : fit(heaviest - inc);
      return {
        weight: kg,
        kind: "settle",
        reps: same(ex.rmin),
        atLeast: ex.rmax > ex.rmin,
        msg: t(
          `ไม่ได้เล่นท่านี้มา ${weeks} สัปดาห์ เริ่มที่ ${kg} ${unit} ก่อน เดี๋ยวก็กลับไปถึง ${heaviest} ภายใน 2-3 รอบ`,
          `${weeks} weeks since you last did this. Start at ${kg} ${unit}; you'll be back to ${heaviest} in 2-3 sessions`,
        ),
      };
    }

    // ── เคสที่เดิมพลาด: น้ำหนักไม่เท่ากันในแต่ละเซต ──
    //
    // เซตแรกหนักเกินจนทำไม่ถึงเป้า แล้วต้องลดลงมาเซตหลัง = ยังหา "น้ำหนักที่ใช่" ไม่เจอ
    // ของเดิมอ่านแค่เซตแรกแล้วสั่งให้คงน้ำหนักนั้นและดันเรปให้ถึง ซึ่งเป็นเป้าที่เพิ่ง
    // พิสูจน์ไปเองแล้วว่าทำไม่ได้ · ที่ถูกคือเสนอน้ำหนักกลางที่น่าจะทำครบได้ทั้งชุด
    if (groups.length > 1) {
      const top = groups[0]; // หนักสุด
      const bottom = groups[groups.length - 1]; // เบาสุด
      const topOk = top.reps.every((r) => r >= ex.rmax);
      // ไล่ขึ้น (60 → 70 → 80) ไม่ใช่การลดกลางท่า — คิดน้ำหนักที่ใช้ได้ทุกเซตจากเซตที่ดีที่สุด
      const climbing = done.every((s, i) => !i || (s.weight ?? 0) >= (done[i - 1].weight ?? 0));
      if (!topOk && climbing && real) {
        const one = Math.max(...done.map((s) => epley1RM((s.weight ?? 0) + extra, s.reps || 0)));
        const kg = Math.min(top.weight, Math.max(bottom.weight, fit(weightForReps(one, ex.rmax + 1) - extra)));
        return {
          weight: kg,
          kind: "settle",
          reps: same(ex.rmax),
          msg: t(
            `ครั้งก่อนไล่จาก ${bottom.weight} ไป ${top.weight} ${unit} แรงพอใช้ ${kg} ${unit} ได้ทั้ง ${ex.sets} เซต จะได้งานหนักเต็มทุกเซต`,
            `You climbed from ${bottom.weight} to ${top.weight} ${unit}. You're strong enough for ${kg} ${unit} on all ${ex.sets} sets, so every set counts`,
          ),
        };
      }
      if (!topOk) {
        const mid = fit((top.weight + bottom.weight) / 2);
        // ค่ากลางต้องอยู่ระหว่างสองฝั่งจริง ไม่งั้นเสนอเท่าเดิมก็ไม่มีประโยชน์
        const target = mid >= top.weight ? fit(top.weight - inc) : mid <= bottom.weight ? fit(bottom.weight + inc) : mid;
        return {
          weight: target,
          kind: "settle",
          reps: same(ex.rmax),
          msg: t(
            `ครั้งก่อนลดจาก ${top.weight} เหลือ ${bottom.weight} ${unit} กลางท่า — ลอง ${target} ${unit} ให้ครบ ${ex.rmax} ครั้งทั้ง ${ex.sets} เซต`,
            `Last time you dropped from ${top.weight} to ${bottom.weight} ${unit} mid-exercise — try ${target} ${unit} and hit ${ex.rmax} reps across all ${ex.sets} sets`,
          ),
        };
      }
    }

    const w = heaviest;
    const rounds = roundsAtWeight(sessions, w);
    const worst = Math.min(...done.map((s) => s.reps || 0));

    // ── โหมดเล่นจนหมดแรง ──
    //
    // คนที่ดันทุกเซตจนหมดแรงจริง เรปจะตกลงเรื่อยๆ เป็นธรรมชาติ (12/9/7)
    // ไม่ใช่เพราะน้ำหนักเกินตัว แต่เพราะเซตก่อนหน้าเอาแรงไปแล้ว
    //
    // ตรรกะเดิมตัดสินจาก "เซตที่แย่ที่สุด" จึงมองว่าเขาทำไม่ถึงเป้าตลอดกาล
    // แล้วสั่งลดน้ำหนักทั้งที่กำลังก้าวหน้า (เคสจริง: 26 -> 28 -> 30 ครั้งรวม
    // ดีขึ้นทุกสัปดาห์ แต่แอปบอกให้ลดจาก 20 เหลือ 17.5)
    //
    // โหมดนี้จึงตัดสินจาก **เซตแรก** แทน เพราะเป็นเซตเดียวที่ยังไม่โดนความล้าสะสม
    // จึงเทียบข้ามสัปดาห์ได้ตรง · ส่วน "ก้าวหน้าไหม" ใช้เรปรวมทั้งท่าเป็นตัวบอก
    const toFailure = data.settings.toFailure === true;
    const first = done[0]?.reps ?? 0;
    const totalReps = total(done);
    // เรปรวมของครั้งก่อนหน้าที่น้ำหนักเดียวกัน — ใช้บอกว่ารอบนี้ดีขึ้นหรือย่ำอยู่
    const prevTotal = (() => {
      for (let i = sessions.length - 2; i >= 0; i--) {
        const sets = sessions[i].sets.filter(Boolean) as SetLog[];
        if (!sets.length || sets[0].weight !== w) break;
        return sets.reduce((a, s) => a + (s.reps || 0), 0);
      }
      return null;
    })();

    // ดีขึ้นอยู่ไหม: สองรอบล่าสุดต้องมีสักรอบที่ชนะทุกรอบก่อนหน้าที่น้ำหนักนี้
    // นับแค่จำนวนรอบไม่พอ คนที่ได้ 24 → 26 → 28 → 30 ครั้งกำลังไปได้ดี ไม่ได้ค้าง
    const totals = sessions.slice(-rounds).map((s) => total(setsOf(s)));
    const cutAt = totals.length > 2 ? -2 : -1;
    const improving = totals.length > 1 && Math.max(...totals.slice(cutAt)) > Math.max(...totals.slice(0, cutAt)) && totalReps >= totals[totals.length - 2] * 0.9;

    // เกณฑ์ "ผ่าน" ต่างกันตามโหมด: หมดแรงดูเซตแรก · ปกติดูครบทุกเซต
    const full = toFailure ? first >= ex.rmax : done.every((s) => (s.reps || 0) >= ex.rmax);
    // ย่ำมา 3 รอบแล้วขาดอยู่ครั้งเดียว = ขึ้นได้แล้ว ช่วงครั้งกว้างพอให้เรปตกได้ อย่ารอครั้งนั้นเป็นเดือน
    const almost = !toFailure && inc / (w + extra) <= 0.1 && rounds >= 3 && ex.rmax - ex.rmin >= 3 && done.length >= ex.sets && done.reduce((a, s) => a + Math.max(0, ex.rmax - (s.reps || 0)), 0) === 1;
    // หยุดก่อนเพดานแต่ยังเหลือแรงอีกหลายครั้ง (9 ครั้ง เหลือ 4 ในช่วง 8-12) = เบาไปแล้ว ไม่ต้องไล่ครั้งให้ครบก่อน
    const light = !toFailure && !full && rir !== undefined && rir >= 3 && worst >= ex.rmin && worst + rir > ex.rmax;
    const allHit = full || almost || light;
    const shortfall = toFailure ? first : worst;

    if (allHit) {
      const easy = rir !== undefined && rir >= 3;
      const need = Math.ceil(ex.sets * 0.75);
      if (done.length < need)
        return {
          weight: w,
          kind: "hold",
          reps: same(ex.rmax),
          msg: t(
            `ครั้งก่อนทำ ${done.length} จาก ${ex.sets} เซต ทำ ${w} ${unit} ให้ครบทุกเซตก่อนแล้วค่อยขึ้น`,
            `You did ${done.length} of ${ex.sets} sets last time. Finish every set at ${w} ${unit}, then go up`,
          ),
        };

      // ขึ้นกี่สเต็ปดูจากแรงที่มีจริง: เหลือแรงเยอะ หรือเคยยกหนักกว่านี้มาแล้วในสองเดือน
      // ไม่ต้องไต่ทีละขั้นให้เสียเวลาหลายสัปดาห์ แต่กระโดดได้ไม่เกิน 10%
      const got = toFailure ? first : worst;
      const now1RM = epley1RM(w + extra, got + (rir ?? (toFailure ? 0 : 1)));
      const seen = Math.max(0, ...sessions.filter((s) => daysAgo(s.date) <= 56).flatMap((s) => setsOf(s).map((x) => epley1RM((x.weight ?? 0) + extra, x.reps || 0))));
      const one = Math.max(now1RM, seen * 0.95);
      const step = fit(w + inc * style.stepMul);
      const room = Math.min(weightForReps(one, ex.rmax + 2), (w + extra) * 1.1) - extra;
      const jump = real && ex.rmax <= 12 ? w + Math.floor((room - w) / inc + 1e-6) * inc : step;
      const next = Math.max(step, fit(jump));
      const jumpPct = Math.round(((next - w) / (w + extra)) * 100);
      const expect = real ? repsAt(one, next + extra) : ex.rmin + 1;
      const goal = same(Math.min(ex.rmax, Math.max(ex.rmin, Math.floor(expect))));

      // เคยขึ้นไปน้ำหนักนี้แล้วทำไม่ถึงช่วงเป้ามาก่อน — อย่ากระโดดกลับไปซ้ำทันที
      // ไม่งั้นจะวนอยู่สองค่านี้ไม่จบ: ครบ -> ขึ้น -> ไม่ไหว -> ถอย -> ครบ -> ขึ้น...
      // แต่ถ้าย่ำที่นี่ครบเป้ามา 3 รอบแล้วก็ให้ลองใหม่ได้ (แข็งแรงขึ้นจริงแล้ว)
      // เพิ่งพลาดที่นั่นมา แล้ววันนี้ครบแบบหมดแรงพอดี = ยังไม่แข็งแรงขึ้น ขึ้นไปก็พลาดซ้ำ
      // พลาดซ้ำที่เดิมหลายหน ยิ่งต้องย่ำให้แน่นนานขึ้นก่อนลองใหม่ ไม่ใช่กลับไปชนทุกสามสัปดาห์
      const tries = missesAt(sessions, next, ex.rmin);
      const justFailed = (rounds < 3 && failedAt(sessions, next, ex.rmin)) || (!toFailure && !easy && tries > 0 && rounds < Math.min(6, (rir !== undefined && rir >= 2 ? 0 : rir === 0 ? 4 : 2) + tries));

      // ก้าวถัดไปกระโดดเกิน 20% = หมุดหยาบเกินไปสำหรับน้ำหนักระดับนี้
      // (เคเบิล/ดัมเบลเบา 7.5 -> 10 คือ +33% ไม่มีทางทำเรปเท่าเดิมได้)
      // ข้อนี้ต้องมาก่อนการเช็คว่าเหลือแรงเยอะไหม เพราะเป็นข้อจำกัดของอุปกรณ์
      // ไม่ใช่เรื่องความพร้อมของคน — ต่อให้เหลือแรง 5 หมุดถัดไปก็ยังกระโดดเท่าเดิม
      // และถ้าคำนวณแล้วขึ้นไปจะทำได้ต่ำกว่าช่วงมาก ก็ยังไม่ต้องให้ไปพลาดก่อนถึงจะรู้
      // (ย่ำครบ 3 รอบแล้วให้ลองได้ ไม่ล็อกไว้ตลอด)
      const tooFar = rounds < 3 && ex.rmax > ex.rmin && expect < ex.rmin - (rir === undefined || easy ? 3 : 1.5);
      if ((jumpPct > 20 && justFailed) || (jumpPct > (rir === undefined || easy ? 20 : 8) && tooFar))
        return {
          weight: w,
          kind: "hold",
          reps: same(ex.rmax + 2),
          msg: t(
            `ก้าวถัดไป ${next} ${unit} กระโดด ${jumpPct}% ซึ่งเยอะเกินสำหรับท่านี้ — อยู่ที่ ${w} ${unit} แล้วดันให้เกิน ${ex.rmax} ครั้ง หรือเพิ่มอีกเซตแทน`,
            `The next step, ${next} ${unit}, is a ${jumpPct}% jump — too big for this lift. Stay at ${w} ${unit} and push past ${ex.rmax} reps, or add a set instead`,
          ),
        };

      if (!easy && justFailed)
        return {
          weight: w,
          kind: "hold",
          reps: same(ex.rmax),
          msg: t(
            `เคยลอง ${next} ${unit} แล้วยังไม่ถึง ${ex.rmin} ครั้ง — อยู่ที่ ${w} ${unit} ให้สบายกว่านี้ก่อน (เหลือแรง 3+) ค่อยขึ้นอีกที`,
            `You tried ${next} ${unit} and couldn't reach ${ex.rmin} reps — own ${w} ${unit} more comfortably first (3+ left in the tank), then go up again`,
          ),
        };

      // ท่าเดี่ยวที่ครบเป้าแบบเฉียดฉิว ให้ย้ำอีกรอบเดียว ไม่ใช่ย้ำตลอดกาล
      //
      // ข้ามในโหมดหมดแรง — คนกลุ่มนี้ RIR 0 ทุกเซตอยู่แล้วโดยตั้งใจ
      // ถ้าไม่ข้าม เขาจะโดนสั่งให้ "ย้ำน้ำหนักเดิมให้สบายขึ้นก่อน" ตลอดไป
      // ทั้งที่การหมดแรงคือสิ่งที่เขาตั้งใจทำ ไม่ใช่สัญญาณว่าหนักเกิน
      if (!toFailure && !easy && rir !== undefined && ((rir <= 1 && rounds < style.holdRounds) || (rir === 0 && rounds < 2)))
        return {
          weight: w,
          kind: "hold",
          reps: same(ex.rmax),
          msg: t(
            `ครบ ${ex.rmax} ครั้งแล้วแต่เหลือแรงแค่ ${rir} — ย้ำ ${w} ${unit} อีกรอบให้สบายขึ้นก่อนค่อยเพิ่ม`,
            `You hit ${ex.rmax} reps but only had ${rir} left — repeat ${w} ${unit} once more until it feels easier, then add weight`,
          ),
        };

      return {
        weight: next,
        kind: "up",
        reps: goal,
        atLeast: ex.rmax > ex.rmin && goal[0] < ex.rmax,
        msg: toFailure
          ? t(
              `เซตแรกได้ ${first} ครั้ง ถึงเพดาน ${ex.rmax} แล้ว — วันนี้ขึ้นเป็น ${next} ${unit} (เรปจะตกลงช่วงแรก ปกติ)`,
              `First set hit ${first} reps, at the ${ex.rmax} ceiling — go up to ${next} ${unit} today (reps will dip at first, that's normal)`,
            )
          : light
            ? t(`ครั้งก่อนได้ ${worst} ครั้งแต่ยังเหลือแรง ${rir} เบาไปแล้ว ขึ้นเป็น ${next} ${unit}`, `You got ${worst} with ${rir} still in the tank, so it's too light. Go up to ${next} ${unit}`)
          : almost
            ? t(`ขาดอีกแค่ครั้งเดียวมา ${rounds} รอบแล้ว ขึ้นเป็น ${next} ${unit} ได้เลย`, `One rep short for ${rounds} rounds is close enough. Go up to ${next} ${unit}`)
          : t(
              `ครั้งก่อนครบทุกเซต${easy ? ` และยังเหลือแรง ${rir}` : ""} — วันนี้ขึ้นเป็น ${next} ${unit}`,
              `You cleared every set last time${easy ? ` with ${rir} still in the tank` : ""} — go up to ${next} ${unit} today`,
            ),
      };
    }

    // หลุดช่วงล่าง — ให้โอกาสปรับตัวก่อน 2 ครั้ง แล้วค่อยลดจริง
    //
    // ลดทันทีที่พลาดครั้งเดียวคือต้นเหตุของการวนไปกลับ: ครั้งแรกที่ขึ้นน้ำหนัก
    // ร่างกายยังไม่ชิน ทำไม่ถึงเป็นเรื่องปกติและมักผ่านได้ในรอบถัดไป
    if (shortfall < ex.rmin) {
      const avg = totalReps / done.length;
      // ห่างเป้ามาก = หนักเกินตัวแน่ ไม่ต้องให้พลาดซ้ำอีกรอบ · เฉลี่ยถึงแล้วแต่เซตท้ายหลุด = ใกล้มาก รอได้
      const far = (toFailure ? first : avg) < ex.rmin * 0.7;
      const close = !toFailure && avg >= ex.rmin;
      // ยังไม่ถึงแต่ดีขึ้นทุกรอบ = กำลังจะผ่าน ลดตอนนี้คือทิ้งสิ่งที่เพิ่งสร้าง
      if (!far && rounds >= 2 && rounds < 4 && improving)
        return {
          weight: w,
          kind: "hold",
          reps: repGoals(ex, done, rir),
          msg: t(
            `รวม ${totalReps} ครั้ง ดีขึ้นจาก ${prevTotal} กำลังมา อยู่ที่ ${w} ${unit} อีกรอบ`,
            `${totalReps} total reps, up from ${prevTotal}. It's coming, so stay at ${w} ${unit}`,
          ),
        };
      if (!far && rounds < (close ? 3 : 2))
        return {
          weight: w,
          kind: "hold",
          reps: repGoals(ex, done, rir),
          msg: toFailure
            ? t(
                `เซตแรกได้ ${first} ครั้ง ยังไม่ถึง ${ex.rmin} — ลอง ${w} ${unit} อีกรอบก่อน ยังไม่ต้องลด`,
                `First set was ${first} reps, under ${ex.rmin} — give ${w} ${unit} another go before dropping down`,
              )
            : t(
                `ครั้งก่อนได้ ${worst} ครั้ง ยังไม่ถึงช่วงเป้า ${ex.rmin}-${ex.rmax} — ลอง ${w} ${unit} อีกรอบก่อน ยังไม่ต้องลด`,
                `You got ${worst} reps last time, short of the ${ex.rmin}-${ex.rmax} range — give ${w} ${unit} another go before dropping down`,
              ),
        };
      // ถอยไปที่ซึ่งแรงตอนนี้ทำถึงช่วงได้จริง ไม่ใช่ลดสเต็ปเดียวแล้วพลาดซ้ำ
      const able = weightForReps(epley1RM(w + extra, toFailure ? first : avg), ex.rmin + 1) - extra;
      const down = real ? Math.min(fit(w - inc), Math.max(fit(able), fit((w + extra) * 0.85 - extra))) : fit(w - inc);
      return {
        weight: down,
        kind: "settle",
        reps: same(ex.rmin),
        atLeast: ex.rmax > ex.rmin,
        msg: toFailure
          ? t(
              `เซตแรกไม่ถึง ${ex.rmin} ครั้งมา ${rounds} รอบแล้ว — ลดเป็น ${down} ${unit} หนักไปจริงๆ`,
              `First set has been under ${ex.rmin} reps for ${rounds} rounds — drop to ${down} ${unit}, it really is too heavy`,
            )
          : rounds < 2
            ? t(
                `${w} ${unit} ยังหนักไปมาก เฉลี่ยได้แค่ ${Math.round(avg)} ครั้ง — ลดเป็น ${down} ${unit} แล้วทำให้ครบก่อน`,
                `${w} ${unit} is well past you for now, averaging ${Math.round(avg)} reps — drop to ${down} ${unit} and clear it properly first`,
              )
            : t(
                `ลอง ${w} ${unit} มา ${rounds} รอบแล้วยังไม่ถึง ${ex.rmin} ครั้ง — ลดเป็น ${down} ${unit} แล้วทำให้ครบก่อน`,
                `${rounds} tries at ${w} ${unit} and still short of ${ex.rmin} reps — drop to ${down} ${unit} and clear it properly first`,
              ),
      };
    }

    // อยู่ในช่วงเป้าแต่ไม่ถึงเพดาน — คงน้ำหนักดันเรป
    // ถ้าย่ำอยู่ที่เดิมนานเกินไปต้องบอกทางออก ไม่ใช่พูดประโยคเดิมทุกสัปดาห์
    // ต้องคืนน้ำหนักที่ลดแล้วจริงๆ ด้วย ไม่งั้นข้อความบอกให้ลดแต่ช่องกรอกเติมค่าเดิม = ขัดกันเอง
    // โหมดหมดแรง: "ค้าง" ต้องวัดจากเรปรวม ไม่ใช่จำนวนรอบที่น้ำหนักเท่าเดิม
    // คนกลุ่มนี้อยู่ที่น้ำหนักเดิมได้หลายสัปดาห์โดยยังก้าวหน้า (26 -> 28 -> 30 ครั้ง)
    // ถ้าสั่งถอยเพราะนับรอบอย่างเดียว = สั่งถอยตอนที่เขากำลังไปได้ดี
    // ใกล้เต็มช่วงแล้วแต่หมุดหยาบ (ถอยทีหายเกิน 10%) ถอยไปก็เบาเกินจนไม่ได้อะไร จึงให้เวลานานกว่า
    const nearTop = inc / (w + extra) > 0.1 && totalReps / done.length >= ex.rmax - 1.5;
    if (rounds >= (nearTop ? 6 : 4) && !improving) {
      const down = real ? Math.min(fit(w - inc), fit((w + extra) * 0.9 - extra)) : fit(w - inc);
      return {
        weight: down,
        kind: "settle",
        reps: same(ex.rmax),
        msg: t(
          `ค้างที่ ${w} ${unit} มา ${rounds} รอบแล้ว — ถอยมา ${down} ${unit} สัก 1-2 รอบให้ทำครบสบายๆ แล้วค่อยไต่กลับขึ้นไป (หรือเปลี่ยนตัวแปรอื่น เช่น ลงช้าลง เพิ่มเวลาพัก)`,
          `Stuck at ${w} ${unit} for ${rounds} rounds — back off to ${down} ${unit} for a round or two until it's comfortable, then climb back up (or change something else: slower negatives, longer rest)`,
        ),
      };
    }

    if (toFailure) {
      // เรปรวมคือตัวชี้ว่าก้าวหน้าไหม — คนเล่นหมดแรงไม่ได้ดูว่า "ครบช่วงเรปหรือยัง"
      const gain = prevTotal === null ? null : totalReps - prevTotal;
      const trend =
        gain === null
          ? ""
          : gain > 0
            ? t(` (ดีขึ้นจากครั้งก่อน ${prevTotal} ครั้ง)`, ` (up from ${prevTotal} last time)`)
            : gain === 0
              ? t(` (เท่าครั้งก่อน ${prevTotal} ครั้ง)`, ` (same as last time)`)
              : t(` (ครั้งก่อนได้ ${prevTotal} ครั้ง)`, ` (last time was ${prevTotal})`);
      return {
        weight: w,
        kind: "push",
        reps: repGoals(ex, done, rir),
        msg: t(
          `ครั้งก่อนรวม ${totalReps} ครั้ง${trend} — คง ${w} ${unit} ดันให้เกิน ${totalReps} ครั้งรวม เซตแรกถึง ${ex.rmax} เมื่อไหร่ค่อยขึ้นน้ำหนัก`,
          `${totalReps} total reps last time${trend} — stay at ${w} ${unit} and beat ${totalReps}. Add weight once the first set reaches ${ex.rmax}`,
        ),
      };
    }

    const goals = repGoals(ex, done, rir);
    return {
      weight: w,
      kind: "hold",
      reps: goals,
      msg: t(
        `ครั้งก่อนได้ ${done.map((s) => s.reps || 0).join("·")}${rir !== undefined ? ` เหลือแรง ${rir}` : ""} วันนี้ขอเพิ่มอีก ${Math.max(1, goals.reduce((a, b) => a + b, 0) - totalReps)} ครั้งรวม ครบ ${ex.rmax} ทุกเซตเมื่อไหร่ค่อยขึ้น`,
        `Last time: ${done.map((s) => s.reps || 0).join("·")}${rir !== undefined ? `, ${rir} left in the tank` : ""}. Find ${Math.max(1, goals.reduce((a, b) => a + b, 0) - totalReps)} more in total today; add weight once every set hits ${ex.rmax}`,
      ),
    };
  }

  if (ex.type === "time") {
    const best = Math.max(...done.map((s) => s.duration || 0));
    return best >= ex.rmax
      ? {
          weight: null,
          kind: "up",
          msg: t(`ค้างครบแล้ว — ลองยืดเป็น ${ex.rmin + 5}-${ex.rmax + 5} วิ`, `You held the full time — stretch it to ${ex.rmin + 5}-${ex.rmax + 5}s`),
        }
      : {
          weight: null,
          kind: "push",
          msg: t(`ครั้งก่อนค้างได้ ${best} วิ — เป้าวันนี้ ${ex.rmax} วิ`, `You held ${secText(best)} last time — today's target is ${secText(ex.rmax)}`),
        };
  }

  const best = Math.max(...done.map((s) => s.reps || 0));
  return ex.amrap
    ? {
        weight: null,
        kind: best > 20 ? "up" : "push",
        msg:
          best > 20
            ? t(`ได้ ${best} ครั้งแล้ว — เพิ่มความยาก (ถ่วงน้ำหนัก/ท่ายากขึ้น)`, `${best} reps already — make it harder (add weight or a tougher variation)`)
            : t(`ครั้งก่อนได้ ${best} ครั้ง — วันนี้ลองเกินอีก 1-2`, `${repsText(best)} last time — beat it by 1-2 today`),
      }
    : {
        weight: null,
        ...(done.length >= ex.sets && done.every((s) => (s.reps || 0) >= ex.rmax)
          ? {
              kind: "up" as const,
              msg: t(`ครบ ${ex.rmax} ทุกเซตแล้ว ท่านี้ง่ายไป ถ่วงน้ำหนักเพิ่ม หรือลงช้า 3 วินาที`, `You hit ${ex.rmax} on every set. Make it harder: add weight, or lower for 3 seconds`),
            }
          : {
              kind: "push" as const,
              reps: repGoals(ex, done, done[done.length - 1].rir),
              msg: t(`ครั้งก่อนได้ ${done.map((s) => s.reps || 0).join("·")} ขอเพิ่มอีกนิด`, `Last time: ${done.map((s) => s.reps || 0).join("·")}. Add a little`),
            }),
      };
}

export interface WarmupStep {
  pct: number;
  weight: number;
  reps: number;
}

export function warmupRamp(ex: Exercise, workingWeight: number | null): WarmupStep[] {
  if (ex.type !== "weight" || !workingWeight || workingWeight <= 0) return [];
  const inc = ex.inc || 2.5;
  const round = (w: number) => roundToStep(w, inc, pinned(ex) ? workingWeight : 0);
  // เลขแผ่นไม่ใช่กิโล แต่ต้องรู้คร่าวๆ ว่าหนักพอให้วอร์มกี่ขั้น — แผ่นเครื่องหนักราว 5 kg
  const kind = unitKind(ex.unit);
  const kg = kind === "plate" ? workingWeight * 5 : toKg(kind, workingWeight);
  return kg < 15
    ? [{ pct: 50, weight: round(0.5 * workingWeight), reps: 10 }]
    : kg < 40
      ? [
          { pct: 50, weight: round(0.5 * workingWeight), reps: 8 },
          { pct: 75, weight: round(0.75 * workingWeight), reps: 3 },
        ]
      : [
          { pct: 40, weight: round(0.4 * workingWeight), reps: 8 },
          { pct: 60, weight: round(0.6 * workingWeight), reps: 5 },
          { pct: 80, weight: round(0.8 * workingWeight), reps: 2 },
        ];
}

// แผ่นน้ำหนักมาตรฐานต่อข้าง
// barOnly = เป้าน้อยกว่าหรือเท่าน้ำหนักบาร์ -> ยกบาร์เปล่า (เดิมคืน leftover ติดลบซึ่งแสดงผลแล้วงง)
export function plateCalc(target: number, bar: number): { list: number[]; leftover: number; barOnly: boolean } {
  if (target <= bar) return { list: [], leftover: 0, barOnly: true };
  let perSide = (target - bar) / 2;
  const list: number[] = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) {
    while (perSide >= p - 0.001) {
      list.push(p);
      perSide -= p;
    }
  }
  return { list, leftover: perSide, barOnly: false };
}

// น้ำหนักบาร์ที่ใช้กับท่านี้ — ตั้งรายท่าได้ ไม่ตั้งใช้ค่ากลาง
export const barKgFor = (data: Data, ex: Exercise): number => ex.barKg ?? data.settings.barWeight ?? 20;

// ท่านี้ต้องคิดเรื่องแผ่นน้ำหนักไหม — ท่าเครื่อง/เคเบิลใส่น้ำหนักรวม ไม่มีแผ่นให้ใส่
export function usesPlates(data: Data, ex: Exercise): boolean {
  if (ex.type !== "weight" || ex.machine) return false;
  const tpl = findTemplate(ex.name);
  if (!tpl) return true; // ท่าที่ผู้ใช้พิมพ์เอง — สมมติว่าใช้บาร์ (แสดงข้อมูลเพิ่มดีกว่าซ่อน)
  return tpl.equip.includes("barbell");
}

/**
 * แผ่นเล็กสุดที่ยิมมี (ต่อข้าง) และสเต็ปที่ขยับได้จริงของท่าบาร์เบล
 *
 * ต้องคูณสอง เพราะใส่แผ่นทีละคู่เสมอ — ยิมที่มีแผ่นเล็กสุด 5 kg ขยับได้ทีละ 10 kg
 * ระบบเคยแนะนำให้ขึ้น 2.5 kg ตลอด ซึ่งเป็นคำแนะนำที่ทำตามไม่ได้ถ้าไม่มีแผ่น 1.25
 */
export const minPlate = (data: Data): number => data.settings.minPlateKg ?? 1.25;
export const barbellStep = (data: Data): number => minPlate(data) * 2;

/** ตัวเลขที่ผู้ใช้บันทึกรวมน้ำหนักบาร์ไว้ด้วยไหม — ไม่ตั้ง = ไม่รวม (บันทึกแค่แผ่น) */
export const countsBar = (data: Data): boolean => data.settings.countBarWeight === true;

/** กก. ของบาร์ที่ต้องบวกเข้าไป — ตัวเลขที่จดเป็นแผ่นล้วนถ้าไม่ได้เปิด countBarWeight */
export function barExtra(data: Data, ex: Pick<Exercise, "name"> & Partial<Exercise>): number {
  if (countsBar(data)) return 0;
  // ท่าที่พิมพ์ชื่อเองไม่รู้ว่าใช้บาร์ไหม — ไม่บวก ดีกว่าแถมน้ำหนักให้ฟรี 20 กก.
  if (!findTemplate(ex.name)) return 0;
  const full = { type: "weight", ...ex } as Exercise;
  const kind = unitKind(ex.unit);
  if (kind === "plate" || !usesPlates(data, full)) return 0;
  return fromKg(kind, barKgFor(data, full)); // คืนเป็นหน่วยเดียวกับที่ท่านี้จด
}

// ข้อความสั้นบอกว่าต้องใส่แผ่นอะไรข้างละกี่แผ่น
//
// โหมดเริ่มต้นคือ "ตัวเลขที่บันทึก = แผ่นล้วน" จึงหารสองตรงๆ ไม่ต้องลบบาร์ออกก่อน
// เปิด countBarWeight เมื่อไหร่ค่อยกลับไปคิดแบบเดิม (ยอดรวมแล้วลบบาร์)
export function plateText(data: Data, ex: Exercise, target: number): string | null {
  if (!usesPlates(data, ex) || !target || unitKind(ex.unit) !== "kg") return null; // แผ่นที่คิดให้เป็นกิโล
  const unit = ex.unit || "kg";
  if (!countsBar(data)) {
    const { list, leftover } = plateCalc(target, 0);
    if (!list.length) return null;
    const txt = t(`ข้างละ ${list.join("+")} (รวมแผ่น ${target} ${unit})`, `${list.join("+")} per side (${target} ${unit} of plates)`);
    return leftover > 0.01 ? `${txt} · ${t(`ขาดอีก ${(leftover * 2).toFixed(1)}`, `${(leftover * 2).toFixed(1)} short`)}` : txt;
  }
  const bar = barKgFor(data, ex);
  const { list, leftover, barOnly } = plateCalc(target, bar);
  if (barOnly) return t(`บาร์เปล่า (${bar} ${unit})`, `Empty bar (${bar} ${unit})`);
  if (!list.length) return null;
  const txt = t(`บาร์ ${bar} + (${list.join("+")})×2`, `${bar} bar + (${list.join("+")})×2`);
  return leftover > 0.01 ? `${txt} · ${t(`ขาดอีก ${(leftover * 2).toFixed(1)}`, `${(leftover * 2).toFixed(1)} short`)}` : txt;
}

// ══════════ ประเมินน้ำหนักเริ่มต้นจากท่าหลัก ══════════
//
// ปัญหา: สร้างโปรแกรมใหม่ 40 ท่า แล้วต้องเดาน้ำหนักเองทุกท่า เสียเวลาและเดาผิดบ่อย
// วิธี: กรอกท่าหลัก 4 ท่า -> ประเมิน 1RM -> เทียบสัดส่วนไปท่าอื่น
//
// **ค่าที่ได้เป็นค่าประมาณเท่านั้น** สัดส่วนพวกนี้เป็นค่าเฉลี่ยประชากร ของจริงต่างกันมาก
// ตามสัดส่วนร่างกาย ช่วงการเคลื่อนไหว และประสบการณ์ของแต่ละท่า
// สัปดาห์แรกต้องปรับตามจริง — UI ต้องบอกชัดว่าเป็นค่าประมาณ ห้ามทำเหมือนรู้แน่

export type LiftKey = "bench" | "squat" | "deadlift" | "ohp";

export const LIFT_TH: Record<LiftKey, string> = {
  bench: "เบนช์เพรส",
  squat: "สควอท",
  deadlift: "เดดลิฟต์",
  ohp: "ดันบ่าเหนือหัว",
};

export const LIFT_EN: Record<LiftKey, string> = {
  bench: "Bench press",
  squat: "Squat",
  deadlift: "Deadlift",
  ohp: "Overhead press",
};

export const liftName = (k: LiftKey): string => pick(LIFT_TH, LIFT_EN, k);

// ชื่อท่าในคลังที่ตรงกับท่าหลักแต่ละตัว (ใช้ prefill ถ้ามีประวัติอยู่แล้ว)
export const LIFT_EXERCISE: Record<LiftKey, string> = {
  bench: "Barbell Bench Press",
  squat: "Barbell Squat",
  deadlift: "Deadlift",
  ohp: "Overhead Press",
};

// สูตร Epley — แม่นพอในช่วง 1-10 เรป เกินกว่านั้นเริ่มประเมินสูงเกินจริง
export const epley1RM = (weight: number, reps: number): number =>
  reps <= 1 ? weight : weight * (1 + reps / 30);

// น้ำหนักที่ควรใช้สำหรับเรปเป้าหมาย (ผกผันของ Epley)
export const weightForReps = (oneRM: number, reps: number): number =>
  reps <= 1 ? oneRM : oneRM / (1 + reps / 30);

// สัดส่วนของแต่ละท่าเทียบ 1RM ของท่าหลัก
// ที่มา: ค่าเฉลี่ยที่ใช้กันทั่วไปในวงการฝึกความแข็งแรง ไม่ใช่ค่าที่วัดจากผู้ใช้คนนี้
// ใส่เฉพาะท่าที่เทียบกันได้ตรงๆ — ท่าที่ไม่มีในตารางนี้จะไม่ประเมินให้ (ปล่อยให้ผู้ใช้กรอกเอง
// ดีกว่าเดามั่วแล้วเขาเชื่อ)
const LIFT_RATIO: { name: string; base: LiftKey; ratio: number }[] = [
  // ดัน — ฐานเบนช์
  { name: "Barbell Bench Press", base: "bench", ratio: 1.0 },
  { name: "Incline Barbell Press", base: "bench", ratio: 0.8 },
  { name: "Close Grip Bench Press", base: "bench", ratio: 0.85 },
  { name: "Dumbbell Bench Press", base: "bench", ratio: 0.4 }, // ต่อข้าง
  { name: "Incline DB Press", base: "bench", ratio: 0.35 }, // ต่อข้าง
  // ดันเหนือหัว — ฐาน OHP
  { name: "Overhead Press", base: "ohp", ratio: 1.0 },
  { name: "Overhead Press (DB)", base: "ohp", ratio: 0.4 }, // ต่อข้าง
  { name: "Push Press", base: "ohp", ratio: 1.2 },
  { name: "Arnold Press", base: "ohp", ratio: 0.35 },
  // สควอท
  { name: "Barbell Squat", base: "squat", ratio: 1.0 },
  { name: "Front Squat", base: "squat", ratio: 0.8 },
  { name: "Hack Squat", base: "squat", ratio: 0.9 },
  { name: "Leg Press", base: "squat", ratio: 1.8 },
  { name: "Bulgarian Split Squat", base: "squat", ratio: 0.25 }, // ต่อข้าง
  { name: "Goblet Squat", base: "squat", ratio: 0.35 },
  // บานพับสะโพก — ฐานเดดลิฟต์
  { name: "Deadlift", base: "deadlift", ratio: 1.0 },
  { name: "Romanian Deadlift", base: "deadlift", ratio: 0.75 },
  { name: "Stiff Leg Deadlift", base: "deadlift", ratio: 0.7 },
  { name: "Sumo Deadlift", base: "deadlift", ratio: 1.0 },
  { name: "Barbell Hip Thrust", base: "deadlift", ratio: 0.9 },
  // ดึง — ฐานเดดลิฟต์ (หลังแข็งแรงตามกัน)
  { name: "Barbell Row", base: "deadlift", ratio: 0.5 },
  { name: "Chest Supported Row", base: "deadlift", ratio: 0.4 },
  { name: "Lat Pulldown", base: "deadlift", ratio: 0.45 },
  { name: "Seated Cable Row", base: "deadlift", ratio: 0.5 },
  { name: "Dumbbell Row", base: "deadlift", ratio: 0.22 }, // ต่อข้าง
  // แขน — ฐาน OHP (ไตรเซป) / เบนช์ (ไบเซปเทียบหยาบๆ)
  { name: "Barbell Curl", base: "ohp", ratio: 0.55 },
  { name: "Dumbbell Curl", base: "ohp", ratio: 0.22 },
  { name: "Tricep Pushdown", base: "ohp", ratio: 0.6 },
];

export interface OneRMInput {
  weight: number;
  reps: number;
}

export type OneRMMap = Partial<Record<LiftKey, number>>; // 1RM ที่ประเมินได้

export function estimate1RMs(inputs: Partial<Record<LiftKey, OneRMInput>>): OneRMMap {
  const out: OneRMMap = {};
  for (const k of Object.keys(inputs) as LiftKey[]) {
    const v = inputs[k];
    if (!v || !(v.weight > 0) || !(v.reps > 0)) continue;
    out[k] = Math.round(epley1RM(v.weight, v.reps) * 10) / 10;
  }
  return out;
}

export interface SeedResult {
  exId: string;
  name: string;
  weight: number;
}

// ประเมินเป้าเริ่มต้นของทุกท่าในโปรแกรมที่เทียบสัดส่วนได้
// ข้ามท่าที่มีประวัติจริงแล้ว — ของจริงย่อมดีกว่าค่าประมาณเสมอ
export function seedTargets(data: Data, oneRM: OneRMMap): SeedResult[] {
  const out: SeedResult[] = [];
  for (const ex of data.exercises) {
    if (ex.type !== "weight") continue;
    if ((data.history[ex.id] ?? []).some((s) => s.sets.some(Boolean))) continue; // เคยเล่นจริงแล้ว
    const tpl = findTemplate(ex.name);
    const canon = tpl?.name ?? ex.name;
    const row = LIFT_RATIO.find((r) => r.name === canon);
    if (!row) continue;
    const base = oneRM[row.base];
    if (!base) continue;
    // เป้าคือน้ำหนักที่ทำได้ตามจำนวนเรปของท่านั้น ไม่ใช่ 1RM
    const reps = ex.amrap ? 10 : Math.round((ex.rmin + ex.rmax) / 2);
    const kind = unitKind(ex.unit);
    if (kind === "plate") continue; // ไม่รู้ว่าแผ่นหนักเท่าไหร่ เดาไปก็ผิด
    const raw = fromKg(kind, 1) * weightForReps(base * row.ratio, Math.max(1, Math.min(15, reps)));
    const inc = ex.inc || 2.5;
    const weight = Math.max(inc, Math.round(raw / inc) * inc);
    out.push({ exId: ex.id, name: ex.name, weight });
  }
  return out;
}

// ท่า compound (โดนหลายกล้ามเนื้อ) ต้องพักนานกว่า เพราะใช้ระบบประสาท/พลังงานเยอะกว่า
function isCompound(ex: Exercise): boolean {
  const hits = muscleMap(ex.name);
  if (hits.length >= 2) return true; // โดนตั้งแต่ 2 กลุ่มขึ้นไป
  return hits.some((h) => h.w >= 1) && /squat|deadlift|press|row|pull.?up|chin.?up|lunge|thrust|dip/i.test(ex.name);
}

// เวลาพักที่แนะนำต่อท่า (วินาที) — อิงหลัก: ยิ่งหนัก/เรปต่ำ ยิ่งพักนาน, compound พักนานกว่า isolation
export function suggestRest(ex: Exercise): number {
  if (ex.restSec != null) return ex.restSec; // ผู้ใช้ตั้งเองมาก่อน

  if (ex.type === "time") return 60;

  const compound = isCompound(ex);
  const top = ex.amrap ? 12 : ex.rmax; // AMRAP ถือเป็นช่วงกลาง

  let base: number;
  if (top <= 5) base = 180; // แรงล้วน 1-5 ครั้ง
  else if (top <= 8) base = compound ? 165 : 135; // หนัก 6-8
  else if (top <= 12) base = compound ? 120 : 90; // สร้างกล้าม 8-12
  else if (top <= 15) base = compound ? 90 : 75; // 12-15
  else base = 60; // เรปสูง 15+

  if (!compound && base > 90) base -= 15; // isolation ที่เรปต่ำก็ไม่ต้องพักนานเท่า compound

  return base;
}

// จัดข้อความสั้นบอกเหตุผลเวลาพัก
export function restReason(ex: Exercise): string {
  if (ex.restSec != null) return t("ตั้งเอง", "your setting");
  if (ex.type === "time") return t("ท่าจับเวลา", "timed hold");
  const compound = isCompound(ex);
  const top = ex.amrap ? 12 : ex.rmax;
  if (top <= 5) return t("ยกหนักมาก ฟื้นแรงเต็มที่", "very heavy, full recovery");
  if (top <= 8) return compound ? t("compound หนัก", "heavy compound") : t("ยกหนัก", "heavy lift");
  if (top <= 12) return compound ? t("compound สร้างกล้าม", "hypertrophy compound") : t("สร้างกล้าม", "hypertrophy");
  if (top <= 15) return t("เรปสูง พักสั้น", "high reps, short rest");
  return t("เรปสูงมาก พักสั้น", "very high reps, short rest");
}
