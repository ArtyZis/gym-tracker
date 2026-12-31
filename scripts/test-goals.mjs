// ตารางตามหุ่นที่อยากได้ — คนใหม่กดใช้ตามนี้ทั้งชุด ตารางจึงต้องดีจริงและตรงกับที่โฆษณา
import { GOALS, applyGoal, goalDays, goalExercises } from "../src/lib/goals.ts";
import { analyzeProgram, estimateMinutes } from "../src/lib/analyzer.ts";
import { applyProgram, createDefault, exercisesForDay } from "../src/lib/store.ts";
import { setLang } from "../src/lib/i18n.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };

ok("ไม่มี id ซ้ำ", new Set(GOALS.map((g) => g.id)).size === GOALS.length);
for (const level of ["new", "used"]) {
  const all = GOALS.map((g) => {
    const d = createDefault();
    applyGoal(d, g, level, "x");
    const a = analyzeProgram(d);
    return { g, d, a, sets: Object.fromEntries(a.stats.map((s) => [s.muscle, s.sets])) };
  });
  for (const { g, d, a, sets } of all) {
    const n = `${g.id}/${level}`;
    ok(`${n} คะแนน ${a.execution} ไม่ต่ำกว่า 95`, a.execution >= 95, (a.issues ?? []).join(" | "));
    ok(`${n} ไม่มีวันที่กล้ามเดิมโดนหนักติดกัน`, a.breakdown.recovery >= 0.999);
    const mins = goalDays(g, level).map((x) => estimateMinutes(exercisesForDay(d, x)));
    ok(`${n} แต่ละวันไม่เกิน ${level === "new" ? 60 : 80} นาที`, Math.max(...mins) <= (level === "new" ? 60 : 80), mins.join());
    ok(`${n} ไม่มีท่าซ้ำในวันเดียว`, goalDays(g, level).every((x) => { const e = exercisesForDay(d, x).map((v) => v.name); return new Set(e).size === e.length; }));
    for (const m of g.focus) {
      const avg = all.reduce((s, x) => s + x.sets[m], 0) / all.length;
      ok(`${n} เน้น ${m} จริง`, sets[m] > avg, `${sets[m]} เฉลี่ย ${avg}`);
    }
  }
  ok(`${level}: เพิ่งเริ่มต้องฝึก 3 วัน เล่นมาแล้ว 4-6 วัน`, GOALS.every((g) => (level === "new" ? goalDays(g, level).length === 3 : [4, 5, 6].includes(goalDays(g, level).length))));
}

console.log("— เปลี่ยนตารางแล้วของเดิมไม่หาย");
{
  const d = createDefault();
  applyProgram(d, [{ ...goalExercises(GOALS[0], "new")[0], name: "Barbell Bench Press", day: "fri" }], { fri: "วันอกของฉัน" });
  const id = d.exercises[0].id;
  d.history[id] = [{ date: "2026-01-02", sets: [{ weight: 60, reps: 8 }] }];
  d.loop = { len: 4, anchor: "2026-01-01" };
  applyGoal(d, GOALS.find((g) => g.id === "vtaper"), "used", "ของเดิม");
  ok("ตารางเดิมอยู่ในตารางที่เก็บไว้", d.savedPrograms?.length === 1 && d.savedPrograms[0].name === "ของเดิม" && d.savedPrograms[0].dayLabels.fri === "วันอกของฉัน");
  const bench = d.exercises.find((e) => e.name === "Barbell Bench Press");
  ok("ท่าชื่อเดิมได้ประวัติกลับมา", d.history[bench.id]?.[0]?.sets[0]?.weight === 60, JSON.stringify(d.history[bench.id]));
  ok("ชื่อวันเก่าไม่ค้างในวันพัก", d.dayLabels.fri === "" && d.dayLabels.mon === "Push");
  ok("ปิดโหมดรอบ ไม่งั้นบางวันหายจากจอ", !d.loop);
  applyProgram(d, d.savedPrograms[0].exercises, d.savedPrograms[0].dayLabels);
  ok("สลับกลับแล้วประวัติยังอยู่", d.exercises.length === 1 && d.history[d.exercises[0].id]?.length === 1);
}
{
  const d = createDefault();
  applyGoal(d, GOALS[0], "new", "x");
  ok("แอปว่างไม่สร้างตารางเก็บเปล่าๆ", !d.savedPrograms?.length);
  ok("เพิ่งเริ่ม = ตั้งระดับมือใหม่", d.profile?.experience === "beginner");
  applyGoal(d, GOALS[0], "used", "x");
  ok("เล่นมาแล้ว = เลิกเป็นมือใหม่", d.profile?.experience === "intermediate");
  d.profile.experience = "advanced";
  applyGoal(d, GOALS[0], "used", "x");
  ok("ระดับสูงกว่านั้นไม่โดนลด", d.profile?.experience === "advanced");
}

setLang("en");
ok("ภาษาอังกฤษไม่มีไทยหลุด", GOALS.every((g) => !/[ก-๙]/.test(g.name() + g.desc() + JSON.stringify(g.week))));

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
