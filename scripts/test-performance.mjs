// เทสต์ตัววิเคราะห์ผลฝึกจริง — ใช้ "นักกีฬาจำลอง" ที่เรารู้คำตอบอยู่แล้วว่าเขาขึ้น นิ่ง หรือตก
// ตัววิเคราะห์ต้องอ่านออกเองจากเซตที่บันทึก ทั้งที่แต่ละวันแรงแกว่งแบบคนจริง
import { analyzePerformance, applyInsight, competition, dots, liftReports, readTrend } from "../src/lib/performance.ts";
import { createDefault, effectiveExercisesForDay, normalizeData, applyTransfer, exercisesForDay } from "../src/lib/store.ts";
import { suggestTarget } from "../src/lib/progression.ts";
import { setLang } from "../src/lib/i18n.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅", n); } else { fail++; console.log("  ❌", n, x); } };
const TODAY = "2026-06-29"; // วันจันทร์
const iso = (ago) => { const d = new Date(TODAY + "T12:00:00"); d.setDate(d.getDate() - ago); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const rng = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());

console.log("\n══ อ่านแนวโน้มถูกแค่ไหน (นักกีฬาจำลอง 300 คนต่อแบบ) ══");
const score = (weekly, noise, want, perWeek = 2, weeks = 8) => {
  let hit = 0;
  for (let k = 0; k < 300; k++) {
    const r = rng(k * 7919 + 13);
    const pts = [];
    for (let i = weeks * perWeek - 1; i >= 0; i--) {
      const ago = Math.round((i * 7) / perWeek);
      pts.push({ date: iso(ago), value: 100 * (1 + (weekly / 100) * (weeks - ago / 7)) * (1 + (noise / 100) * gauss(r)) });
    }
    if (want.includes(readTrend(pts, TODAY).trend)) hit++;
  }
  return Math.round(hit / 3);
};
const table = [
  ["ขึ้นสัปดาห์ละ 1% แกว่ง 2%", 1, 2, ["up"], 90],
  ["ขึ้นสัปดาห์ละ 0.7% แกว่ง 1.5%", 0.7, 1.5, ["up"], 85],
  ["ตกสัปดาห์ละ 1% แกว่ง 2%", -1, 2, ["down"], 90],
  ["นิ่งสนิท แกว่ง 1.5%", 0, 1.5, ["flat", "stalled"], 85],
];
for (const [name, w, n, want, min] of table) {
  const pct = score(w, n, want);
  ok(`${name} → อ่านถูก ${pct}%`, pct >= min, `ต้องได้ ${min}%`);
}
{
  // ขึ้น 1%/สัปดาห์อยู่ 4 สัปดาห์แล้วหยุดสนิทอีก 4 สัปดาห์ — ห้ามยังบอกว่า "กำลังขึ้น" เป็นส่วนใหญ่
  let up = 0, down = 0;
  for (let k = 0; k < 300; k++) {
    const r = rng(k * 104729 + 7), pts = [];
    for (let i = 15; i >= 0; i--) { const wk = 8 - (i * 3.5) / 7; pts.push({ date: iso(Math.round(i * 3.5)), value: 100 * (1 + 0.015 * Math.min(wk, 4)) * (1 + 0.01 * gauss(r)) }); }
    const tr = readTrend(pts, TODAY).trend; if (tr === "up") up++; if (tr === "down") down++;
  }
  ok(`เคยขึ้นแล้วตันมา 4 สัปดาห์ → ยังหลงบอกว่าขึ้นแค่ ${Math.round(up / 3)}%`, up / 3 <= 40 && down === 0);
}
ok("คนที่ขึ้นอยู่ ไม่เคยถูกบอกว่าแรงตกเกิน 1%", score(1, 2, ["down"]) <= 1);
ok("คนที่ตกอยู่ ไม่เคยถูกบอกว่าขึ้นเกิน 1%", score(-1, 2, ["up"]) <= 1);

console.log("\n══ ข้อมูลไม่พอต้องไม่เดา ══");
ok("3 ครั้ง = ยังไม่รู้ และบอกว่าขาดอีก 1", (() => { const r = readTrend([21, 14, 7].map((a, i) => ({ date: iso(a), value: 100 + i })), TODAY); return r.trend === "new" && r.need === 1 && r.pctPerWeek === null; })());
ok("5 ครั้งใน 5 วัน = ยังไม่รู้", readTrend([5, 4, 3, 2, 1].map((a, i) => ({ date: iso(a), value: 100 + i })), TODAY).trend === "new");
ok("ไม่ได้เล่นมาเดือนกว่า = เก่าเกินไป", readTrend([80, 70, 60, 50, 40].map((a, i) => ({ date: iso(a), value: 100 + i })), TODAY).trend === "stale");
ok("พิมพ์ผิดเซตเดียว (600 แทน 60) ไม่ทำให้คนที่ขึ้นอยู่กลายเป็นตก", readTrend([49, 42, 35, 28, 21, 14, 7, 0].map((a, i) => ({ date: iso(a), value: i === 3 ? 700 : 70 + i })), TODAY).trend !== "down");

// ── สร้างผู้ใช้ ──
const ex = (id, name, day, o = {}) => ({ id, name, day, type: "weight", sets: 4, rmin: 5, rmax: 5, inc: 2.5, unit: "kg", order: 0, ...o });
const user = (exs, logs, extra = {}) => { const d = createDefault(); d.exercises = exs; d.history = logs; d.settings.countBarWeight = true; Object.assign(d, extra); return d; };
/** เล่นทุก 7 วัน n ครั้ง ครั้งล่าสุดเมื่อ lastAgo วันก่อน */
const log = (n, fn, lastAgo = 0) => Array.from({ length: n }, (_, i) => { const s = fn(i); return { date: iso((n - 1 - i) * 7 + lastAgo), sets: Array.from({ length: s.sets ?? 4 }, (_, k, last = (s.sets ?? 4) - 1) => ({ weight: s.w, reps: s.r ?? 5, ...(k === last && s.rir !== undefined ? { rir: s.rir } : {}) })) }; });
const find = (p, key) => p.insights.find((x) => x.lift === key);

console.log("\n══ หาสาเหตุถูกไหม ══");
{
  const d = user([ex("b", "Barbell Bench Press", "mon")], { b: log(8, () => ({ w: 60, rir: 3 })) });
  const i = find(analyzePerformance(d, TODAY), "barbell bench press");
  ok("นิ่งแต่เหลือแรงเยอะ → บอกให้ขึ้นน้ำหนัก", i?.action?.kind === "target" && i.action.kg === 62.5, JSON.stringify(i));
  applyInsight(d, i.action, TODAY);
  ok("กดแล้ว ตัวเลขยังไม่ใช้กับวันนี้ที่เล่นไปแล้ว แต่ใช้ครั้งหน้า", d.exercises[0].nextTarget.from === iso(-1));
  ok("หลังกดแล้วไม่แนะนำซ้ำทันที", !find(analyzePerformance(d, TODAY), "barbell bench press"));
}
{
  const d = user([ex("b", "Barbell Bench Press", "mon", { sets: 4 }), ex("f", "Cable Fly", "mon", { sets: 4, rmin: 12, rmax: 12 }), ex("i", "Incline DB Press", "mon", { sets: 4 })], { b: log(8, () => ({ w: 60, rir: 1 }), 1), f: log(8, (i) => ({ w: 10 + i, r: 12 }), 1), i: log(8, (i) => ({ w: 20 + i, r: 5 }), 1) });
  const i = find(analyzePerformance(d, TODAY), "barbell bench press");
  ok("นิ่ง หนักพอดี เซตพอ → เปลี่ยนช่วงครั้ง พร้อมน้ำหนักใหม่ที่เบากว่าเดิม", i?.action?.kind === "reps" && i.action.rmin === 8 && i.action.kg < 60 && i.action.kg > 40, JSON.stringify(i));
  applyInsight(d, i.action, TODAY);
  const s = suggestTarget(d, d.exercises[0]);
  ok("หน้าวันนี้บอกน้ำหนักเดียวกับหน้าวิเคราะห์", s.weight === i.action.kg, JSON.stringify(s));
}
{
  const d = user([ex("b", "Barbell Bench Press", "mon", { sets: 3 })], { b: log(8, () => ({ w: 60, rir: 1, sets: 3 })) });
  const i = find(analyzePerformance(d, TODAY), "barbell bench press");
  ok("นิ่งเพราะอกได้แค่ 3 เซตต่อสัปดาห์ → เพิ่มเซต", i?.action?.kind === "sets" && i.action.delta === 1, JSON.stringify(i));
}
{
  const d = user([ex("b", "Barbell Bench Press", "mon")], { b: log(8, (i) => ({ w: 70 - i * 1.25, rir: 0 })) });
  const i = find(analyzePerformance(d, TODAY), "barbell bench press");
  ok("แรงตกและหมดแรงทุกครั้ง → ถอยน้ำหนักราว 10%", i?.tone === "bad" && i.action?.kind === "target" && i.action.kg < 61.25 && i.action.kg >= 50, JSON.stringify(i));
}
{
  const d = user([ex("b", "Barbell Bench Press", "mon"), ex("s", "Barbell Squat", "wed")], { b: [56, 49, 42, 35, 20, 6].map((a) => ({ date: iso(a), sets: [{ weight: 60, reps: 5 }] })), s: log(9, (i) => ({ w: 80 + i })) });
  const i = find(analyzePerformance(d, TODAY), "barbell bench press");
  ok("ตันเพราะเล่นแค่ครึ่งเดียวของที่วางไว้ → ไม่แก้ตาราง", !!i && !i.action && /2 จาก 4/.test(i.why), JSON.stringify(i));
}
{
  const d = user([ex("b", "Barbell Bench Press", "mon")], { b: log(8, (i) => ({ w: 50 + i * 1.25 })) });
  const p = analyzePerformance(d, TODAY);
  ok("คนที่ขึ้นอยู่ ไม่โดนจับผิดท่านั้น", !find(p, "barbell bench press") && p.lifts[0].trend === "up");
  ok("คาดการณ์ 4 สัปดาห์สูงกว่าปัจจุบันและไม่เวอร์เกิน 10%", p.lifts[0].next4w[0] > p.lifts[0].current && p.lifts[0].next4w[1] <= p.lifts[0].current * 1.1);
}

console.log("\n══ ดันหรือเบา ══");
{
  const names = [["b", "Barbell Bench Press", "mon"], ["s", "Barbell Squat", "wed"], ["d", "Deadlift", "fri"]];
  const exs = names.map((n) => ex(...n));
  const tired = user(exs, Object.fromEntries(names.map(([id], k) => [id, log(8, (i) => ({ w: i < 6 ? 80 + i * 2.5 : 82, rir: i < 6 ? 2 : 0 }), k)])));
  const p = analyzePerformance(tired, TODAY);
  ok("แรงตกพร้อมกันทุกท่า + เหลือแรงน้อยลง → ให้พักเบา", p.ready.state === "deload" && p.insights[0].action?.kind === "deload", JSON.stringify(p.ready));
  const fresh = user(exs, Object.fromEntries(names.map(([id], k) => [id, log(8, (i) => ({ w: 80 + i * 2.5, rir: 2 }), k)])));
  const q = analyzePerformance(fresh, TODAY);
  ok("ดันมา 8 สัปดาห์แต่แรงยังขึ้น → ไม่สั่งให้หยุด", q.ready.state !== "deload", JSON.stringify(q.ready));
  const away = user(exs, Object.fromEntries(names.map(([id], k) => [id, log(8, () => ({ w: 80 }), 14 + k)])));
  ok("หายไป 2 สัปดาห์ → บอกให้เริ่มเบาลง", analyzePerformance(away, TODAY).ready.state === "back");
  ok("เพิ่งเริ่มใช้ → บอกว่ายังไม่รู้", analyzePerformance(user(exs, { b: log(2, () => ({ w: 60 })) }), TODAY).ready.state === "unknown");
}
{
  // ใช้วันจริงของเครื่อง เพราะหน้าวันนี้อิงวันปัจจุบัน
  const d = user([ex("b", "Barbell Bench Press", "mon", { sets: 5 })], {});
  applyInsight(d, { kind: "deload" });
  ok("กดพักเบา → หน้าวันนี้เหลือ 3 จาก 5 เซต", effectiveExercisesForDay(d, "mon", true)[0].sets === 3);
  ok("ตารางจริงไม่ถูกแตะ", exercisesForDay(d, "mon")[0].sets === 5);
  const r = normalizeData(JSON.parse(JSON.stringify(d)));
  ok("รีโหลดแล้วยังพักเบาอยู่", r.deload?.from === d.deload.from);
  const other = createDefault(); applyTransfer(other, r);
  ok("ซิงก์ไปอีกเครื่องแล้วยังพักเบาอยู่", other.deload?.to === d.deload.to);
  d.deload = { from: "2020-01-01", to: "2020-01-07" };
  ok("หมดช่วงแล้วเซตกลับมาเอง", effectiveExercisesForDay(d, "mon", true)[0].sets === 5);
  ok("ค่าพักเบาพังๆ ถูกทิ้ง", normalizeData({ ...JSON.parse(JSON.stringify(d)), deload: { from: 5 } }).deload === undefined);
}

console.log("\n══ ท่าแข่ง ══");
{
  const exs = [ex("s", "Barbell Squat", "mon"), ex("b", "Barbell Bench Press", "wed"), ex("d", "Deadlift", "fri"), ex("l", "Leg Press", "fri", { machine: true })];
  const logs = { s: log(4, () => ({ w: 140, r: 1 })), b: log(4, () => ({ w: 100, r: 1 })), d: log(4, () => ({ w: 180, r: 1 })), l: log(4, () => ({ w: 400, r: 1 })) };
  const d = user(exs, logs, { profile: { sex: "m" }, bodyweight: [{ date: iso(1), kg: 80 }] });
  const c = analyzePerformance(d, TODAY).comp;
  ok("ยอดรวม 420 และไม่เอาเลกเพรสมาปน", c.total === 420, JSON.stringify(c));
  ok("น้ำหนักเรียก 91/96/100% ปัดลงทีละ 2.5", JSON.stringify(c.lifts[0].attempts) === "[125,132.5,140]", JSON.stringify(c.lifts[0].attempts));
  // ค่าอ้างอิงคำนวณมือจากสูตร DOTS: ชาย 80 กก. ยอดรวม 420
  ok("DOTS ชาย 80 กก. ยอด 420 อยู่ราว 289", Math.abs(c.dots - 289) < 3, `ได้ ${c.dots}`);
  ok("ไม่บอกเพศ = ไม่เดาคะแนน", analyzePerformance({ ...d, profile: undefined }, TODAY).comp.dots === null);
  ok("น้ำหนักตัวสุดโต่งไม่ได้คะแนนติดลบ", dots(420, 20, "m") > 0 && dots(420, 400, "f") > 0);
  const weak = user(exs, { ...logs, b: log(4, () => ({ w: 60, r: 1 })) });
  ok("เบนช์ตามหลัง → ชี้ว่าเป็นเบนช์", analyzePerformance(weak, TODAY).comp.weak?.key === "bench");
  ok("ขาดท่าใดท่าหนึ่ง = ไม่มียอดรวม", competition(user(exs.slice(0, 2), { s: logs.s, b: logs.b }), liftReports(user(exs.slice(0, 2), { s: logs.s, b: logs.b }), TODAY), 80).total === null);
}

console.log("\n══ รวมประวัติ ══");
{
  const d = user([ex("a", "Cable Lateral Raise", "mon", { machine: true }), ex("b", "Cable Lateral Raise", "thu", { machine: true })], { a: log(4, () => ({ w: 5, r: 12 })), b: log(4, () => ({ w: 5, r: 15 }), 3) });
  d.historyArchive = { "cable lateral raise": log(4, () => ({ w: 5, r: 12 })) };
  const l = liftReports(d, TODAY);
  ok("ท่าเดียวกันสองวัน = แถวเดียว 8 ครั้ง ไม่นับซ้ำจากคลัง", l.length === 1 && l[0].points.length === 8, `${l.length} แถว ${l[0]?.points.length}`);
  const bar = user([ex("b", "Barbell Bench Press", "mon")], { b: log(4, () => ({ w: 60, r: 1 })) });
  bar.settings.countBarWeight = undefined;
  ok("จดเป็นแผ่นล้วน 60 → คิดเป็น 80 รวมบาร์", liftReports(bar, TODAY)[0].current === 80);
}

console.log("\n══ ภาษาอังกฤษ ══");
{
  setLang("en");
  const d = user([ex("b", "Barbell Bench Press", "mon")], { b: log(8, () => ({ w: 60, rir: 3 })) });
  ok("ไม่มีไทยหลุดในคำแนะนำ", !/[ก-๙]/.test(JSON.stringify(analyzePerformance(d, TODAY).insights)));
  setLang("th");
}
{
  const d = user(Array.from({ length: 36 }, (_, i) => ex("e" + i, i % 2 ? "Cable Fly" : "Lat Pulldown", ["mon", "tue", "wed", "thu", "sat", "sun"][i % 6])), {});
  for (const e of d.exercises) d.history[e.id] = Array.from({ length: 104 }, (_, i) => ({ date: iso(i * 7), sets: Array(4).fill({ weight: 40, reps: 10 }) }));
  // เอาครั้งที่เร็วสุดจาก 3 — วัดครั้งเดียวตอนเครื่องยุ่งได้ 1,900 ทั้งที่โค้ดใช้จริงราว 100 (โค้ดช้าจริงจะช้าทั้งสามครั้ง)
  const took = Math.min(...[1, 2, 3].map(() => { const t0 = performance.now(); analyzePerformance(d, TODAY); return performance.now() - t0; }));
  ok(`ข้อมูลสองปียังคิดเสร็จใน ${Math.round(took)} มิลลิวินาที`, took < 400);
}

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
