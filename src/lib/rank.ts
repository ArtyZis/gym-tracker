// สถิติสูงสุดต่อท่า + แรงค์รวม — ไว้แชร์อวดกัน
//
// แรงค์คิดจาก "ความแข็งแรงเทียบน้ำหนักตัว" ไม่ใช่จำนวนวันที่มายิมหรือปริมาณเซต
// เพราะเป็นตัวเดียวที่เทียบข้ามคนได้จริง — คน 60 กก. เบนช์ 80 แข็งแรงกว่าคน 90 กก. เบนช์ 90
//
// **เป็นค่าประมาณ** เกณฑ์ที่ใช้เป็นมาตรฐานความแข็งแรงที่อ้างอิงกันทั่วไปในวงการฝึกเวท
// และอิงกับผู้ชายเป็นหลัก ผู้หญิงอัตราส่วนจะต่ำกว่าราว 25-30% โดยธรรมชาติ
// จึงบอกไว้ในการ์ดตรงๆ ว่าเป็นการประเมิน ไม่ใช่การวัดที่แม่นยำ

import type { Data, Exercise } from "./store";
import { normName } from "./store";
import { findTemplate } from "./exerciseDB";
import { barExtra, epley1RM } from "./progression";
import type { WeightKind } from "./units";
import { KINDS, sessionKind, toKg, unitKind, unitName } from "./units";
import { pick, t } from "./i18n";

export type Rank = "E" | "D" | "C" | "B" | "A" | "S";

export const RANKS: Rank[] = ["E", "D", "C", "B", "A", "S"];

export const RANK_TH: Record<Rank, string> = {
  E: "เริ่มต้น",
  D: "มือใหม่",
  C: "ระดับกลาง",
  B: "ค่อนข้างแข็งแรง",
  A: "แข็งแรงมาก",
  S: "ระดับแข่งขัน",
};

export const RANK_EN: Record<Rank, string> = {
  E: "Untrained",
  D: "Novice",
  C: "Intermediate",
  B: "Advanced",
  A: "Very strong",
  S: "Competitive",
};

export const rankName = (r: Rank): string => pick(RANK_TH, RANK_EN, r);

// สีไล่แบบเปลือกแมลงปีกแข็ง จากด้านไปวาว — S ใช้สีแบรนด์
export const RANK_COLOR: Record<Rank, string> = {
  E: "#98a29a",
  D: "#cf9a62",
  C: "#4cc9b0",
  B: "#6aa8ff",
  A: "#ff8f4a",
  S: "#d8ff3e",
};

// ท่าหลักที่ใช้ตัดสินแรงค์ + เกณฑ์อัตราส่วน 1RM ต่อน้ำหนักตัว สำหรับ [D, C, B, A, S]
// ต่ำกว่าเกณฑ์ D ทั้งหมด = E
// label เป็นฟังก์ชันเพราะต้องอ่านภาษา ณ ตอนเรียก ไม่ใช่ตอนโหลดโมดูล
export const LIFT_STANDARDS: { key: string; label: () => string; names: string[]; ratios: [number, number, number, number, number] }[] = [
  { key: "squat", label: () => t("สควอท", "Squat"), names: ["Barbell Squat", "Front Squat", "Box Squat", "Smith Machine Squat"], ratios: [1.0, 1.25, 1.5, 2.0, 2.5] },
  { key: "bench", label: () => t("เบนช์", "Bench"), names: ["Barbell Bench Press", "Incline Barbell Press", "Close Grip Bench Press"], ratios: [0.75, 1.0, 1.25, 1.5, 2.0] },
  { key: "deadlift", label: () => t("เดดลิฟต์", "Deadlift"), names: ["Deadlift", "Sumo Deadlift", "Romanian Deadlift", "Stiff Leg Deadlift"], ratios: [1.25, 1.5, 1.75, 2.25, 3.0] },
  { key: "ohp", label: () => t("ดันบ่า", "Overhead press"), names: ["Overhead Press", "Push Press"], ratios: [0.45, 0.6, 0.75, 0.9, 1.1] },
];

export interface BestLift {
  name: string;
  weight: number; // น้ำหนักสูงสุดที่เคยทำ
  reps: number; // จำนวนครั้งที่ทำได้ที่น้ำหนักนั้น
  sets: number; // จำนวนเซตที่ทำได้ที่น้ำหนักนั้นในวันเดียว
  unit: string;
  kind: WeightKind;
  oneRM: number; // ประเมินจากสูตร Epley เป็น kg — ท่าที่จดเป็นเลขแผ่นเป็นจำนวนแผ่น เทียบกับท่าอื่นไม่ได้
  date: string;
}

/**
 * สถิติสูงสุดของทุกท่าที่เคยเล่น เรียงจากหนักสุด
 *
 * รวมท่า "นอกโปรแกรม" ด้วย — ท่าที่เพิ่มชั่วคราวและท่าที่ใช้แทน ใช้ id คนละชุด
 * (x~... / origId~...) ซึ่งไม่มีใน data.exercises เดิมจึงถูกข้ามทิ้งหมด
 * ทั้งที่ผู้ใช้ยกจริงและอยากเห็นในสถิติ · ชื่อมาจาก data.exNames ที่จำไว้ตอนเพิ่ม
 */
export function bestLifts(data: Data): BestLift[] {
  const out: BestLift[] = [];
  const byId = new Map(data.exercises.map((e) => [e.id, e]));

  for (const [exId, all] of Object.entries(data.history)) {
    const known = byId.get(exId);
    const outside = known ? undefined : data.exNames?.[exId];
    if (!known && !outside) continue; // ท่าถูกลบและไม่รู้ชื่อ — ไม่เดา
    if (known && known.type !== "weight") continue;
    const own = known ?? ({ name: outside!.name, unit: outside!.unit || "kg" } as Exercise);
    // เปลี่ยนหน่วยกลางทาง = คนละสถิติ ของเก่ายังอยู่ แค่ไม่เอามาเทียบกัน
    for (const kind of KINDS) {
      const sessions = all.filter((s) => sessionKind(s, own.unit) === kind);
      const ex = unitKind(own.unit) === kind ? own : { ...own, unit: kind };

      let best = 0;
      let bestReps = 0;
      let bestDate = "";
      for (const s of sessions)
        for (const st of s.sets) {
          if (!st?.weight || !st.reps) continue;
          // หนักกว่าเดิม หรือหนักเท่ากันแต่ทำได้มากครั้งกว่า = สถิติที่ดีกว่า
          if (st.weight > best || (st.weight === best && st.reps > bestReps)) {
            best = st.weight;
            bestReps = st.reps;
            bestDate = s.date;
          }
        }
      if (!best) continue;

      // นับว่าวันนั้นทำน้ำหนักสูงสุดนี้ได้กี่เซต
      const day = sessions.find((s) => s.date === bestDate);
      const sets = day ? day.sets.filter((st) => st?.weight === best).length : 1;

      out.push({
        name: ex.name,
        weight: best,
        reps: bestReps,
        sets,
        unit: unitName(ex.unit),
        kind,
        // จดเป็นแผ่นล้วนต้องบวกบาร์กลับก่อน ไม่งั้นแรงค์ต่ำกว่าจริงไป 20 กก.
        oneRM: Math.round(epley1RM(kind === "plate" ? best : toKg(kind, best + barExtra(data, ex)), bestReps) * 10) / 10,
        date: bestDate,
      });
    }
  }

  // ท่าชื่อเดียวกันต้องเหลือบรรทัดเดียว — เก็บสถิติที่ดีที่สุด
  //
  // ท่าที่อยู่หลายวันในตาราง (เช่น Cable Lateral Raise ทั้งวันดันหนักและวันดันปริมาณ)
  // ใช้ id คนละตัว จึงกลายเป็นคนละแถวในสถิติ ผู้ใช้เห็นท่าเดียวโผล่ 2-3 บรรทัด
  // ด้วยตัวเลขคนละชุดแล้วไม่รู้ว่าอันไหนคือสถิติจริง
  const bestByName = new Map<string, BestLift>();
  for (const b of out) {
    const key = normName(b.name) + "|" + b.kind;
    const cur = bestByName.get(key);
    // ยึด 1RM เป็นตัวตัดสินว่าอันไหน "ดีกว่า" เพราะเทียบข้ามช่วงเรปได้
    if (!cur || b.oneRM > cur.oneRM) bestByName.set(key, b);
  }
  return [...bestByName.values()].sort((a, b) => b.oneRM - a.oneRM);
}

/** น้ำหนักตัวล่าสุดที่บันทึกไว้ — ไม่มี = ประเมินแรงค์ไม่ได้ */
export function latestBodyweight(data: Data): number | null {
  const bw = [...data.bodyweight].sort((a, b) => a.date.localeCompare(b.date)).pop();
  if (bw?.kg) return bw.kg;
  const scan = [...data.bodyScans].sort((a, b) => a.date.localeCompare(b.date)).pop();
  return scan?.weightKg ?? null;
}

export interface LiftRank {
  key: string;
  label: string;
  name: string;
  oneRM: number;
  ratio: number;
  rank: Rank;
}

export interface RankResult {
  rank: Rank | null; // null = ข้อมูลไม่พอ
  lifts: LiftRank[];
  bodyweight: number | null;
  missing: string[]; // ท่าหลักที่ยังไม่มีข้อมูล
}

const rankOf = (ratio: number, ratios: [number, number, number, number, number]): Rank => {
  let r: Rank = "E";
  for (let i = 0; i < ratios.length; i++) if (ratio >= ratios[i]) r = RANKS[i + 1];
  return r;
};

/** เกณฑ์ที่ต้องถึงของแรงค์นั้นในแต่ละท่าหลัก (เท่าของน้ำหนักตัว) — ใช้โชว์ว่าอีกไกลแค่ไหน */
export function requirementFor(rank: Rank): { label: string; ratio: number }[] {
  const i = RANKS.indexOf(rank) - 1; // E ไม่มีเกณฑ์ (เป็นระดับเริ่มต้น)
  if (i < 0) return [];
  return LIFT_STANDARDS.map((s) => ({ label: s.label(), ratio: s.ratios[i] }));
}

export function computeRank(data: Data): RankResult {
  const bw = latestBodyweight(data);
  const lifts = bestLifts(data);
  const out: LiftRank[] = [];
  const missing: string[] = [];

  for (const std of LIFT_STANDARDS) {
    // จับคู่ทั้งชื่อตรงและชื่อที่ผู้ใช้ตั้งเองที่ map กลับไปท่าเดียวกันได้
    const hit = lifts.find((l) => {
      const canon = findTemplate(l.name)?.name ?? l.name;
      return l.kind !== "plate" && std.names.includes(canon);
    });
    if (!hit || !bw) {
      missing.push(std.label());
      continue;
    }
    const ratio = hit.oneRM / bw;
    out.push({ key: std.key, label: std.label(), name: hit.name, oneRM: hit.oneRM, ratio: +ratio.toFixed(2), rank: rankOf(ratio, std.ratios) });
  }

  // ต้องมีอย่างน้อย 2 ท่าหลักถึงจะให้แรงค์ — ท่าเดียวตัดสินความแข็งแรงรวมไม่ได้
  if (out.length < 2) return { rank: null, lifts: out, bodyweight: bw, missing };

  const avg = out.reduce((a, l) => a + RANKS.indexOf(l.rank), 0) / out.length;
  return { rank: RANKS[Math.floor(avg)], lifts: out, bodyweight: bw, missing };
}
