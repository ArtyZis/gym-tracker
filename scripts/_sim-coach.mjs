// นักยกจำลองที่รู้แรงจริงล่วงหน้า ให้ทำตามคำแนะนำของแอปทุกสัปดาห์ (ไม่ใช่เทสต์ ใช้ร่วมกับ test-coach)
import { barExtra } from "../src/lib/progression.ts";
import { createDefault, createEmpty, todayStr } from "../src/lib/store.ts";

const shift = (iso, n) => { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/** suggest(data, ex) -> { weight, reps? } · start = เริ่มที่กี่เท่าของน้ำหนักที่เหมาะ */
export function simulate(suggest, { name, sets, rmin, rmax, inc, machine, max, gain = 0.005, weeks = 16, start = 0.8, tellRir = true, noise = 0.02 }) {
  const ex = { id: "e", name, day: "mon", type: "weight", sets, rmin, rmax, unit: "kg", inc, order: 0, ...(machine ? { machine } : {}) };
  const d = Object.assign(createDefault(), createEmpty(), { exercises: [ex], history: { e: [] } });
  const extra = barExtra(d, ex);
  // สุ่มแบบซ้ำได้ — ผลเทสต์ต้องเหมือนเดิมทุกครั้งที่รัน
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  const drop = 0.7;
  const ideal = (m) => m / (1 + (rmax + drop * (sets - 1)) / 30) - extra;
  let w = Math.max(inc, Math.round((ideal(max) * start) / inc) * inc);
  let misses = 0, flips = 0, dir = 0, off = 0;
  const log = [];
  for (let k = 0; k < weeks; k++) {
    const p = k ? suggest(d, ex) : { weight: w };
    if (p.weight !== w) { const nd = Math.sign(p.weight - w); if (dir && nd !== dir) flips++; dir = nd; }
    w = p.weight;
    const today = max * (1 + gain * k) * (1 + noise * rnd());
    const out = [];
    let left = 0;
    for (let i = 0; i < sets; i++) {
      const can = Math.max(0, Math.floor(30 * (today / (w + extra) - 1) - drop * i + 1e-6));
      const base = p.reps?.[i] ?? rmax;
      // เป้าแบบ "อย่างน้อย" คนจริงจะเล่นต่อจนเหลือแรงราว 1 ครั้ง
      const goal = p.atLeast ? Math.min(rmax, Math.max(base, can - 1)) : base;
      const did = Math.max(1, Math.min(can, goal));
      left = Math.min(4, Math.max(0, can - did));
      out.push({ weight: w, reps: did });
    }
    if (tellRir) out[sets - 1].rir = left;
    // พลาดหนัก = ขาดเกิน 10% ของงานทั้งท่า · เซตท้ายขาดครั้งเดียวคือการฝึกปกติ
    if (out.reduce((a, s) => a + Math.min(rmin, s.reps), 0) < sets * rmin * 0.9) misses++;
    if (k >= 4) off += Math.abs((w + extra) / (ideal(max * (1 + gain * k)) + extra) - 1);
    log.push(`${w}×${out.map((s) => s.reps).join("/")}${tellRir ? "@" + left : ""}`);
    d.history.e = d.history.e.map((s) => ({ ...s, date: shift(s.date, -7) }));
    d.history.e.push({ date: shift(todayStr(), -7), sets: out });
  }
  return { final: w, pct: (w + extra) / (ideal(max * (1 + gain * (weeks - 1))) + extra), misses, flips, off: off / (weeks - 4), log };
}

export const ATHLETES = [
  ["เบนช์ 5×5 เริ่มเบา", { name: "Barbell Bench Press", sets: 5, rmin: 5, rmax: 5, inc: 2.5, max: 100 }],
  ["สควอท 5×5 เริ่มหนักไป", { name: "Barbell Squat", sets: 5, rmin: 5, rmax: 5, inc: 5, max: 140, start: 1.12 }],
  ["เบนช์ 8-12", { name: "Barbell Bench Press", sets: 4, rmin: 8, rmax: 12, inc: 2.5, max: 90 }],
  ["แลทพูลดาวน์ 8-12 เริ่มเบามาก", { name: "Lat Pulldown", sets: 3, rmin: 8, rmax: 12, inc: 5, machine: true, max: 90, start: 0.6 }],
  ["ดัมเบลเคิร์ล 8-12 สเต็ปหยาบ", { name: "Dumbbell Curl", sets: 3, rmin: 8, rmax: 12, inc: 2.5, max: 20, start: 0.9 }],
  ["เคเบิลไหล่ 12-15", { name: "Cable Lateral Raise", sets: 3, rmin: 12, rmax: 15, inc: 2.5, machine: true, max: 18 }],
  ["เดดลิฟต์ 5 แรงไม่ขึ้น", { name: "Deadlift", sets: 3, rmin: 5, rmax: 5, inc: 5, max: 160, gain: 0 }],
];
