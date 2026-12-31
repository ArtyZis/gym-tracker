// รายงานสำหรับผู้ดูแล — ข้อที่แพ้ไม่ได้: ของส่วนตัวต้องไม่หลุดเข้าไป และข้อมูลปลอมต้องไม่ทำหน้าผู้ดูแลพัง
import "./_install-env.mjs";
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { createDefault, applyProgram, todayStr } = await import("../src/lib/store");
const { buildReport, readReport } = await import("../src/lib/report");
const { encodeProgram, decodeProgram } = await import("../src/lib/programLink");
const { saveKey, checksumOf } = await import("../src/lib/license");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return todayStr(d); };
const ex = (id, name, day) => ({ id, name, day, type: "weight", sets: 4, rmin: 8, rmax: 10, inc: 2.5, unit: "kg", order: 0 });

// สร้างรหัสปลอมตอนรัน — ห้ามเอารหัสที่ออกจริงมาใส่ไฟล์นี้ repo เป็นสาธารณะ
const BODY = "TESTTEST";
const d = createDefault();
d.exercises = [ex("a", "เบนช์เพรส", "mon"), ex("b", "Squat", "tue")];
d.dayLabels.mon = "ดัน";
d.history = { a: [{ date: ago(9), sets: [{ weight: 60, reps: 8 }] }, { date: ago(2), sets: [{ weight: 62.5, reps: 8, rir: 1 }, null, { weight: 62.5, reps: 7 }] }], b: [{ date: ago(80), sets: [{ weight: 90, reps: 5 }] }] };
d.bodyweight = [{ date: ago(1), kg: 71.37 }];
d.dayNotes = { [ago(2)]: "โน้ตลับ" };
d.sleepLog = [{ date: ago(1), hours: 4.75 }];
d.nutritionLog = [{ date: ago(1), hit: true }];
d.profile = { experience: "intermediate", goal: "fatloss", injuries: ["shoulder"] };
ok("รหัสทดสอบใช้ได้", saveKey("COACH" + BODY + checksumOf(BODY)));
const wire = JSON.stringify(buildReport(d));
const r = readReport(JSON.parse(wire));
ok("ตารางครบ ชื่อไทยไม่เพี้ยน", r.program.exercises.length === 2 && r.program.exercises[0].name === "เบนช์เพรส" && r.program.dayLabels.mon === "ดัน");
ok("ผลครั้งล่าสุดของท่า ข้ามเซตที่ไม่ได้ติ๊ก", r.last["เบนช์เพรส"].date === ago(2) && JSON.stringify(r.last["เบนช์เพรส"].sets) === "[[62.5,8],[62.5,7]]", JSON.stringify(r.last));
ok("วันที่ฝึกใน 8 สัปดาห์ ไม่เกินนั้น", JSON.stringify(Object.entries(r.days).sort()) === JSON.stringify([[ago(9), 1], [ago(2), 2]].sort()), JSON.stringify(r.days));
ok("ปลดล็อกด้วยรหัส ผู้ดูแลต้องแยกออกจากแพลนในบัญชี", r.plan === "code", r.plan);
for (const [n, s] of [["น้ำหนักตัว", "71.37"], ["โน้ต", "โน้ตลับ"], ["การนอน", "4.75"], ["อาการบาดเจ็บ", "shoulder"], ["รหัสปลดล็อก", BODY]]) ok(`ไม่มี${n}ในรายงาน`, !wire.includes(s) && !JSON.stringify(r).includes(s));

const moved = structuredClone(d);
applyProgram(moved, [{ name: "Deadlift", day: "wed", type: "weight", sets: 3, rmin: 5, rmax: 5 }]);
ok("เปลี่ยนตารางแล้ววันที่เคยฝึกยังนับอยู่", Object.keys(readReport(buildReport(moved)).days).length === 2);
ok("เครื่องว่างเปล่าไม่ล้ม", readReport(buildReport(createDefault())) !== null);

const big = createDefault();
big.exercises = Array.from({ length: 900 }, (_, i) => ex("x" + i, "ท่าที่ชื่อยาวมากๆ ".repeat(3) + i, "mon"));
ok("ตารางใหญ่ผิดปกติไม่เกินที่เซิร์ฟเวอร์รับ", new TextEncoder().encode(JSON.stringify(buildReport(big))).length < 80000);

for (const bad of [null, 1, "x", [], { program: "<b>", last: "x", days: [] }, { last: [[1, 2, 3], ["a", "2026-01-01", [[{}, "x"], 5]]], days: { "<img>": 5, "2026-01-01": "9" }, app: {}, plan: "hacker" }]) {
  let out = "threw";
  try { out = readReport(bad); } catch { /* ล้ม = ตก */ }
  ok(`ข้อมูลปลอม ${JSON.stringify(bad).slice(0, 30)} ไม่ทำให้ล้ม`, out !== "threw" && (out === null || (out.program === null && out.plan === "free" && Object.keys(out.days).length === 0)));
}

// ผู้ดูแลปรับแล้วส่งกลับ เจ้าตัวกดรับ
const fixed = r.program.exercises.map((x) => (x.name === "Squat" ? { ...x, sets: 3, rmin: 5, rmax: 5 } : x));
const got = decodeProgram(encodeProgram({ title: "ปรับแล้ว", exercises: fixed, dayLabels: r.program.dayLabels }));
const after = structuredClone(d);
applyProgram(after, got.exercises, got.dayLabels);
ok("ตารางที่ปรับถึงมือครบ และประวัติเดิมอยู่ครบ", after.exercises.find((x) => x.name === "Squat").sets === 3 && Object.values(after.history).flat().length === 3, JSON.stringify(after.history));

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
