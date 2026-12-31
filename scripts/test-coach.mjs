// โค้ชบอกน้ำหนัก: ตัวเลขที่บอกต้องทำได้จริง และคนที่ทำตามต้องไปถึงน้ำหนักที่ควรใช้โดยไม่พลาดซ้ำๆ
import { coachPlan, coachState, nextSet } from "../src/lib/coach.ts";
import { suggestTarget } from "../src/lib/progression.ts";
import { createDefault, createEmpty } from "../src/lib/store.ts";
import { setLang } from "../src/lib/i18n.ts";
import { ATHLETES, simulate } from "./_sim-coach.mjs";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), `ได้ ${JSON.stringify(a)} ต้องการ ${JSON.stringify(b)}`);
const day = (b) => { const d = new Date(); d.setDate(d.getDate() - b); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const BENCH = { id: "b", name: "Barbell Bench Press", day: "mon", type: "weight", sets: 3, rmin: 8, rmax: 12, unit: "kg", inc: 2.5, order: 0 };
const S = (w, reps, rir) => reps.map((r, i) => ({ weight: w, reps: r, ...(rir !== undefined && i === reps.length - 1 ? { rir } : {}) }));
/** logs: [วันก่อน, เซต] */
const mk = (ex, ...logs) => Object.assign(createDefault(), createEmpty(), { exercises: [structuredClone(ex)], history: { [ex.id]: logs.map(([b, sets]) => ({ date: day(b), sets })) } });
const plan = (d, after) => coachPlan(d, d.exercises[0], coachState(d), after);

console.log("═══ เป้าครั้งรายเซต ═══");
{
  const p = plan(mk(BENCH, [7, S(60, [10, 9, 8])]));
  eq("ได้ 10·9·8 ขอเพิ่มเซตละครั้ง ไม่ใช่สั่งไปถึง 12", [p.weight, p.reps, p.delta], [60, [11, 10, 9], 0]);
  eq("หมดแรงแล้วขอเพิ่มแค่เซตแรก", plan(mk(BENCH, [7, S(60, [10, 9, 8], 0)])).reps, [11, 9, 8]);
  eq("เหลือแรง 3 ขอเพิ่มเซตละสอง ไม่เกินเพดาน", plan(mk(BENCH, [7, S(60, [11, 8, 8], 3)])).reps, [12, 10, 10]);
  const up = plan(mk(BENCH, [7, S(60, [12, 12, 12], 1)]));
  eq("ครบแล้วขึ้น บอกส่วนต่าง", [up.kind, up.weight, up.delta], ["up", 62.5, 2.5]);
  ok("เป้าครั้งหลังขึ้นอยู่ในช่วง", up.reps.every((r) => r >= 8 && r <= 12), JSON.stringify(up.reps));
  ok("บอก % ของแรงสูงสุดได้สมเหตุผล", up.pct > 60 && up.pct < 85, up.pct);
}

console.log("═══ ขึ้นเท่าที่มีแรงจริง ═══");
{
  const heavy = plan(mk({ ...BENCH, rmin: 5, rmax: 5 }, [7, S(80, [5, 5, 5], 4)]));
  ok("เหลือแรง 4+ ขึ้นได้มากกว่าหนึ่งสเต็ป แต่ไม่เกิน 10%", heavy.weight > 82.5 && heavy.weight + 20 <= 110, heavy.weight);
  eq("5×5 ครบแบบหมดแรงพอดี ย้ำก่อนหนึ่งรอบ", plan(mk({ ...BENCH, rmin: 5, rmax: 5 }, [7, S(80, [5, 5, 5], 0)])).weight, 80);
  eq("9 ครั้งแต่เหลือแรง 4 ในช่วง 8-12 = เบาไป ขึ้นเลย", plan(mk(BENCH, [7, S(60, [9, 9, 9], 4)])).kind, "up");
  eq("8 ครั้งเหลือแรง 3 ยังไม่เกินเพดาน อยู่ที่เดิม", plan(mk(BENCH, [7, S(60, [8, 8, 8], 3)])).weight, 60);
  eq("ทำ 1 จาก 3 เซต ยังไม่ขึ้น", plan(mk(BENCH, [7, S(60, [12])])).weight, 60);
}

console.log("═══ คนที่กำลังดีขึ้นต้องไม่โดนสั่งถอย ═══");
{
  const d = mk(BENCH, [28, S(60, [8, 8, 8])], [21, S(60, [9, 8, 8])], [14, S(60, [10, 9, 8])], [7, S(60, [11, 10, 9])]);
  eq("4 รอบที่ดีขึ้นตลอด อยู่น้ำหนักเดิมต่อ", [plan(d).kind, plan(d).weight], ["hold", 60]);
  const stuck = mk(BENCH, ...[28, 21, 14, 7].map((b) => [b, S(60, [10, 9, 8])]));
  ok("4 รอบไม่ขยับเลย ถอยราว 10% (รวมบาร์)", plan(stuck).kind === "settle" && plan(stuck).weight === 52.5, plan(stuck).weight);
  const d5 = mk({ ...BENCH, sets: 5, rmin: 5, rmax: 5 }, [7, S(100, [3, 3, 2, 2, 1])]);
  ok("หนักเกินไปมากลดเลย ไม่ให้พลาดซ้ำ", plan(d5).weight < 97.5, plan(d5).weight);
}

console.log("═══ หยุดไปแล้วกลับมา ═══");
{
  const back = (b) => plan(mk(BENCH, [b, S(80, [12, 12, 12])]));
  eq("สองสัปดาห์ยังไม่ต้องถอย", back(14).kind, "up");
  ok("หนึ่งเดือนถอยเล็กน้อย", back(30).weight < 80 && back(30).weight >= 67.5, back(30).weight);
  ok("สามเดือนถอยมากกว่า", back(90).weight < back(30).weight, back(90).weight);
  ok("บอกเหตุผลว่าไม่ได้เล่นมานาน", back(30).msg.includes("4 สัปดาห์"), back(30).msg);
  const d = mk(BENCH, [30, S(80, [12, 12, 12])]);
  d.exercises.push({ ...BENCH, id: "r", name: "Barbell Row" }); d.history.r = [{ date: day(3), sets: S(50, [10, 10, 10]) }];
  ok("ยังฝึกท่าอื่นอยู่ ถอยน้อยกว่า", plan(d).weight > back(30).weight, plan(d).weight);
}

console.log("═══ สัปดาห์เบาและความล้าทั้งตัว ═══");
{
  const d = mk(BENCH, [7, S(60, [12, 12, 12])]);
  d.deload = { from: day(1), to: day(-5) };
  eq("สัปดาห์เบาไม่ขึ้นน้ำหนัก", plan(d).weight, 60);
  const e = mk(BENCH, [7, S(60, [12, 12, 12])]);
  const tired = coachPlan(e, e.exercises[0], { ...coachState(e), ready: "deload" });
  eq("แรงตกหลายท่าพร้อมกัน ยังไม่ขึ้น", [tired.kind, tired.weight, tired.delta], ["hold", 60, 0]);
}

console.log("═══ ไล่น้ำหนักขึ้น · ท่าเดียวกันอีกวัน ═══");
{
  const p = plan(mk({ ...BENCH, rmin: 8, rmax: 10 }, [7, [{ weight: 40, reps: 10 }, { weight: 50, reps: 9 }, { weight: 60, reps: 7 }]]));
  ok("ไม่บอกว่าลดกลางท่า และเลือกน้ำหนักระหว่างนั้น", !p.msg.includes("ลดจาก") && p.weight >= 50 && p.weight <= 60, `${p.weight} ${p.msg}`);
  const d = mk({ ...BENCH, rmin: 5, rmax: 5 }, [3, S(80, [5, 5, 5])]);
  d.exercises.push({ ...BENCH, id: "b2", day: "thu" });
  const q = coachPlan(d, d.exercises[1], coachState(d));
  ok("วันที่สองคิดจากวันแรกให้ เบากว่าเพราะครั้งมากกว่า", q.weight > 50 && q.weight < 80, q.weight);
}

console.log("═══ ปรับระหว่างเซต ═══");
{
  const d = mk(BENCH), ex = d.exercises[0];
  const n = nextSet(d, ex, S(80, [5]));
  ok("ได้ 5 จาก 8 ลดเซตถัดไป", n && n.weight < 80 && n.weight >= 60 && n.msg.includes(String(n.weight)), JSON.stringify(n));
  eq("ขาดครั้งเดียวไม่ต้องทัก", nextSet(d, ex, S(80, [7])), null);
  eq("เซตแรกได้ 16 เบาไป ขึ้นเลย", nextSet(d, ex, S(60, [16])).weight, 62.5);
  eq("เซตสุดท้ายแล้วไม่ต้องพูด", nextSet(d, ex, S(80, [8, 7, 4])), null);
  const lat = { ...BENCH, name: "Lat Pulldown", machine: true, unit: "แผ่น", inc: 1 };
  eq("เครื่องเลขแผ่นลดทีละแผ่น", nextSet(mk(lat), lat, S(8, [5])).weight, 7);
  eq("แผ่นแรกสุดไม่สั่งลดเหลือศูนย์", nextSet(mk(lat), lat, S(1, [5])), null);
}

console.log("═══ เป้าครั้งหน้าหลังเล่นจบ ═══");
{
  const d = mk(BENCH, [7, S(60, [12, 12, 11])], [0, S(60, [12, 12, 12], 2)]);
  eq("วันนี้ยังยืนตามแผนเดิม", plan(d).weight, 60);
  eq("ครั้งหน้าขึ้น", [plan(d, true).weight, plan(d, true).delta], [62.5, 2.5]);
}

console.log("═══ นักยกจำลอง 24 สัปดาห์ ═══");
for (const [name, a] of ATHLETES) {
  let off = 0, miss = 0, n = 0, bad = 0;
  for (const gain of [0.008, 0.004, 0]) for (const tellRir of [true, false]) for (const start of [0.65, 0.85, 1.12]) {
    const r = simulate(suggestTarget, { ...a, gain, tellRir, start, weeks: 24 });
    off += r.off; miss += r.misses; n++;
    if (!(r.pct > 0.75 && r.pct < 1.25)) bad++;
  }
  const lim = a.inc / (a.max * 0.7) > 0.1 ? 0.11 : 0.055; // หมุดหยาบ ห่างได้มากกว่าโดยธรรมชาติ
  ok(`${name}: ห่างจากที่ควรใช้ ${(off / n * 100).toFixed(1)}% พลาดหนัก ${(miss / n).toFixed(1)}/24`, off / n < lim && miss / n <= 5 && !bad, `${bad} กรณีหลุดไปไกล`);
}

console.log("═══ ภาษาอังกฤษ ═══");
{
  setLang("en");
  const ds = [mk(BENCH, [7, S(60, [10, 9, 8], 1)]), mk(BENCH, [40, S(60, [10, 9, 8])]), mk(BENCH, [7, S(60, [12])]), mk(BENCH, [7, [{ weight: 40, reps: 10 }, { weight: 60, reps: 7 }]]), mk(BENCH, [14, S(60, [7, 6, 6])], [7, S(60, [8, 7, 6])]), mk(BENCH, [7, S(60, [3, 2, 2])]), mk({ ...BENCH, type: "bodyweight", name: "Pull Up" }, [7, [{ reps: 12 }, { reps: 12 }, { reps: 12 }]])];
  const all = ds.flatMap((d) => [plan(d).msg, plan(d).cue, nextSet(d, d.exercises[0], S(60, [4]))?.msg, nextSet(d, d.exercises[0], S(60, [16]))?.msg]).filter(Boolean);
  ok("ไม่มีไทยหลุด ไม่มี NaN", all.every((m) => !/[\u0E00-\u0E7F]|NaN|undefined|null/.test(m)), all.find((m) => /[\u0E00-\u0E7F]|NaN|undefined|null/.test(m)));
}
console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
