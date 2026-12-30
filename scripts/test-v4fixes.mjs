// บั๊กที่ตรวจเจอ 31 ธ.ค. 2026 — เทสต์เดิม 883 ข้อเขียวหมดทั้งที่มีบั๊กเหล่านี้อยู่
import { addExtra, addToProgram, createDefault, effectiveExercisesForDay, JS_DAYS, normalizeData, setSwap, todayStr } from "../src/lib/store";
import { computeStreak } from "../src/lib/streak";
import { loadStatus } from "../src/lib/load";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const day = JS_DAYS[new Date().getDay()];
const T = { name: "Lat Pulldown", type: "weight", sets: 3, rmin: 8, rmax: 12, inc: 5, unit: "kg" };
const S = { weight: 50, reps: 8 };
const tomorrow = (d) => { const c = structuredClone(d); if (c.swaps) c.swaps.date = "2020-01-01"; return normalizeData(c); };

console.log("═══ 1. ท่าแรกต้องอยู่ถึงพรุ่งนี้ ═══");
{
  const d = createDefault(); d.exercises = [];
  ok("เพิ่มได้", addToProgram(d, T, day));
  ok("ข้ามวันแล้วยังอยู่", tomorrow(d).exercises.length === 1);
  ok("ท่าซ้ำวันเดียวกันไม่เพิ่ม", !addToProgram(d, { ...T, name: "lat pulldown" }, day) && d.exercises.length === 1);
  ok("ท่าเดียวกันคนละวันเพิ่มได้", addToProgram(d, T, day === "mon" ? "tue" : "mon"));
  addToProgram(d, { ...T, name: "Pull up" }, day);
  const same = d.exercises.filter((e) => e.day === day);
  ok("ต่อท้ายตามลำดับ และ id ไม่ซ้ำ", same[1].order > same[0].order && new Set(d.exercises.map((e) => e.id)).size === 3);
}
console.log("═══ 2. สลับทุกท่าแล้วสตรีคต้องนับ ═══");
{
  const d = createDefault(); d.exercises = []; addToProgram(d, T, day);
  setSwap(d, d.exercises[0].id, { ...T, name: "Pull up" });
  d.history[effectiveExercisesForDay(d, day, true)[0].id] = [{ date: todayStr(), sets: [S, S, S] }];
  ok("วันนี้นับ 1", computeStreak(d).current === 1, String(computeStreak(d).current));
  ok("วันรุ่งขึ้นยังนับ", computeStreak(tomorrow(d)).current === 1);
}
{
  const d = createDefault(); d.exercises = []; addToProgram(d, T, day); addExtra(d, { ...T, name: "Pull up" });
  d.history["x~pull_up"] = [{ date: todayStr(), sets: [S] }];
  ok("ท่าเฉพาะวันนับด้วย", computeStreak(d).current === 1);
}
{
  const d = createDefault(); d.exercises = []; addToProgram(d, T, day === "mon" ? "tue" : "mon");
  d.history[d.exercises[0].id] = [{ date: todayStr(), sets: [S] }];
  ok("ติ๊กท่าของวันอื่นยังไม่นับเหมือนเดิม", computeStreak(d).current === 0);
}
console.log("═══ 3. ทำตามคำแนะนำสัปดาห์เบาแล้วต้องไม่โดนดุ ═══");
const wk = (a) => { const d = createDefault(); const p = (n) => String(n).padStart(2, "0");
  d.history = { a: a.map((n, i) => { const x = new Date(2026, 5, 1 + i * 7); return { date: `2026-${p(x.getMonth() + 1)}-${p(x.getDate())}`, sets: Array(n).fill(S) }; }) };
  return loadStatus(d, new Date(2026, 5, 1 + a.length * 7)); };
ok("128 -> 77 -> 128 = ทรงตัว", wk([128, 128, 128, 128, 77, 128]).kind === "steady", JSON.stringify(wk([128, 128, 128, 128, 77, 128])));
ok("128 -> 77 -> 180 ยังเตือน", wk([128, 128, 77, 180]).kind === "spike");
ok("23 -> 89 -> 128 ยังเตือน", wk([23, 89, 128]).kind === "spike");
console.log(`\n${fail ? "❌" : "✅"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
