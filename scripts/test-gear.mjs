// เครื่องแต่ละตัวไม่เหมือนกัน: สเต็ปต่างกัน บางตัวเป็นปอนด์ บางตัวบอกแค่เลขแผ่น
// กันสองเรื่อง: เอาคนละหน่วยมาเทียบกัน และประวัติหายตอนเปลี่ยนหน่วย
import { normalizeData, createDefault, createEmpty, addToProgram, applyProgram, applyTransfer, archiveHistory } from "../src/lib/store.ts";
import { barExtra, seedTargets, stepFor, suggestTarget, warmupRamp } from "../src/lib/progression.ts";
import { setGear, unitKind, unitName, lastLogged } from "../src/lib/units.ts";
import { weeklyLoad } from "../src/lib/load.ts";
import { bestLifts, computeRank } from "../src/lib/rank.ts";
import { competition, liftReports } from "../src/lib/performance.ts";
import { parseProgram } from "../src/lib/programParser.ts";
import { setLang } from "../src/lib/i18n.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const eq = (n, a, b) => ok(n, JSON.stringify(a) === JSON.stringify(b), `ได้ ${JSON.stringify(a)} ต้องการ ${JSON.stringify(b)}`);
const day = (b) => { const d = new Date(); d.setDate(d.getDate() - b); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const sets = (w, r, n = 3) => Array.from({ length: n }, () => ({ weight: w, reps: r }));
const PULL = { id: "p", name: "Lat Pulldown", day: "mon", type: "weight", sets: 3, rmin: 8, rmax: 10, unit: "kg", inc: 5, machine: true, order: 0 };
const mk = (ex, history) => Object.assign(createDefault(), createEmpty(), { exercises: structuredClone([].concat(ex)), history });
const count = (d) => Object.values(d.history).flat().reduce((a, s) => a + s.sets.filter(Boolean).length, 0);

console.log("═══ สเต็ปของเครื่อง ═══");
{
  const d = mk({ ...PULL, inc: 7 }, { p: [{ date: day(3), sets: sets(40, 10) }] });
  eq("เครื่อง 5·12·19·26·33·40 ครบแล้วขึ้นไป 47 ไม่ใช่ 49", suggestTarget(d, d.exercises[0]).weight, 47);
  d.history.p = [{ date: day(9), sets: sets(40, 5) }, { date: day(3), sets: sets(40, 5) }];
  eq("ไม่ไหวสองรอบ ลงไป 33 ไม่ใช่ 35", suggestTarget(d, d.exercises[0]).weight, 33);
  ok("วอร์มอัพลงหมุดที่มีจริง", warmupRamp(d.exercises[0], 40).every((w) => (w.weight - 5) % 7 === 0), JSON.stringify(warmupRamp(d.exercises[0], 40)));
  d.history.p = [{ date: day(9), sets: sets(5, 5) }, { date: day(3), sets: sets(5, 5) }];
  eq("อยู่แผ่นเบาสุดแล้วไม่สั่งให้ลงไปติดลบ", suggestTarget(d, d.exercises[0]).weight, 5);
  const bar = { ...PULL, name: "Barbell Curl", machine: false, inc: 1 };
  eq("บาร์ที่ตั้งเองให้ขยับทีละ 1 ต้องได้ 1", stepFor(mk(bar, {}), bar), 1);
}

console.log("═══ เลขแผ่น ═══");
{
  const d = mk([PULL, { ...PULL, id: "p2", day: "thu" }], { p: [{ date: day(10), sets: sets(45, 10) }, { date: day(0), sets: sets(7, 10, 1) }], p2: [{ date: day(6), sets: sets(50, 8) }] });
  const before = count(d);
  eq("เจอเลขล่าสุดไว้ถาม", lastLogged(d, "lat pulldown").weight, 7);
  setGear(d, "Lat Pulldown", "plate", 1, false);
  eq("เปลี่ยนทุกวันที่มีท่านี้", d.exercises.map((e) => [unitKind(e.unit), e.inc]), [["plate", 1], ["plate", 1]]);
  eq("ประวัติไม่หายสักเซต", count(d), before);
  eq("ของเก่ายังเป็น kg ของวันนี้เป็นแผ่น", d.history.p.map((s) => s.unit), ["kg", "plate"]);
  ok("ไม่เอา 45 kg มาแนะนำเป็น 46 แผ่น", suggestTarget(d, d.exercises[0]).weight === null);
  const again = normalizeData(JSON.parse(JSON.stringify(d)));
  eq("ปิดเปิดแอปแล้วหน่วยยังอยู่", again.history.p.map((s) => s.unit), ["kg", "plate"]);

  const next = structuredClone(d); next.history.p[1].date = day(3); next.history.p[1].sets = sets(7, 10);
  const tip = suggestTarget(next, next.exercises[0]);
  eq("ครบแล้วขึ้นทีละแผ่น", tip.weight, 8);
  ok("ข้อความบอกเป็นแผ่น", tip.msg.includes("8 แผ่น") && !tip.msg.includes("kg"), tip.msg);
  eq("น้ำหนักรวมนับเฉพาะที่เป็น kg", weeklyLoad(next).reduce((a, w) => a + w.volume, 0), 45 * 10 * 3 + 50 * 8 * 3);
  eq("สถิติแยกกันคนละหน่วย", bestLifts(next).map((b) => b.weight + b.unit).sort(), ["50kg", "7แผ่น"]);
  const reps = liftReports(next);
  eq("กราฟแยกคนละเส้น อันปัจจุบันเป็นแผ่น", reps.map((l) => [l.unit, l.exIds.length, l.points.length]), [["แผ่น", 2, 1], ["kg", 0, 2]]);
  eq("ประเมินน้ำหนักเริ่มต้นไม่เดาเลขแผ่น", seedTargets(mk({ ...PULL, unit: "แผ่น" }, {}), { deadlift: 100 }).length, 0);

  setGear(next, "Lat Pulldown", "kg", 5, false);
  eq("เปลี่ยนกลับเป็น kg ประวัติเดิมกลับมาใช้ต่อ", suggestTarget(next, next.exercises[1]).weight > 40, true);
  eq("ไปกลับแล้วเซตยังครบ", count(next), before + 2);
}
{
  const d = mk({ ...PULL, seededTarget: 6 }, { p: [{ date: day(3), sets: sets(7, 10) }] });
  d.historyArchive = { "lat pulldown": [{ date: day(30), sets: sets(6, 10) }] };
  setGear(d, "Lat Pulldown", "plate", 1, true);
  eq("บอกว่าเลขเดิมเป็นแผ่นอยู่แล้ว ใช้ต่อได้เลย", suggestTarget(d, d.exercises[0]).weight, 8);
  eq("ของในคลังเปลี่ยนตาม", d.historyArchive["lat pulldown"][0].unit, "plate");
  archiveHistory(d); d.exercises = []; d.history = {};
  addToProgram(d, { ...PULL }, "tue");
  eq("ลบท่าแล้วเพิ่มใหม่ยังจำได้ว่าเป็นเครื่องแบบแผ่น", [unitKind(d.exercises[0].unit), d.exercises[0].inc, suggestTarget(d, d.exercises[0]).weight], ["plate", 1, 8]);
  const other = mk([], {}); applyTransfer(other, d);
  eq("ย้ายไปอีกเครื่องหน่วยไปด้วย", other.history[d.exercises[0].id].map((s) => s.unit), ["plate", "plate"]);
}

console.log("═══ เปลี่ยนตารางแต่เครื่องตัวเดิม ═══");
{
  const paste = (d, text) => { applyProgram(d, parseProgram("จันทร์\n" + text).exercises); return d.exercises[0]; };
  const d = mk({ ...PULL, unit: "แผ่น", inc: 1 }, { p: [{ date: day(3), sets: sets(7, 10), unit: "plate" }] });
  let e = paste(d, "Lat Pulldown 4x10");
  eq("วางตารางใหม่ หน่วยแผ่นยังอยู่", [unitKind(e.unit), e.inc, suggestTarget(d, e).weight], ["plate", 1, 8]);
  e = paste(d, "Squat 5x5"); e = paste(d, "Lat Pulldown 4x10");
  eq("ตารางที่ไม่มีท่านี้คั่นกลาง ก็ยังจำได้", [unitKind(e.unit), e.inc], ["plate", 1]);
  const k = mk(PULL, { p: [{ date: day(3), sets: sets(45, 10) }] });
  e = paste(k, "Lat Pulldown 4x10 7 แผ่น");
  eq("ตารางใหม่บอกเป็นแผ่น ของเก่ายังเป็น kg", [unitKind(e.unit), k.history[e.id][0].unit, suggestTarget(k, e).weight], ["plate", "kg", 7]);
  const s7 = mk({ ...PULL, inc: 7 }, {});
  eq("สเต็ปที่ตั้งเองตามมาด้วย", paste(s7, "Lat Pulldown 4x10").inc, 7);
}

console.log("═══ ปอนด์ ═══");
{
  const bench = { ...PULL, id: "b", name: "Barbell Bench Press", machine: false, unit: "lbs" };
  const d = mk(bench, { b: [{ date: day(3), sets: sets(200, 1, 1) }] });
  d.bodyweight = [{ date: day(1), kg: 70 }];
  eq("ยอดรวมแปลงเป็น kg", weeklyLoad(d)[0].volume, 91);
  ok("บาร์ 20 kg บวกเป็นปอนด์", Math.abs(barExtra(d, bench) - 44.09) < 0.1, barExtra(d, bench));
  const one = computeRank(d).lifts[0].oneRM;
  ok("แรงค์คิดจาก kg", Math.abs(one - 110.7) < 0.2, one);
  eq("หน้าแข่งคิดจาก kg", competition(d, liftReports(d), 70).lifts[0].max, 111);
}

console.log("═══ ของเดิมและการวางตาราง ═══");
{
  ok("คนที่ไม่เคยตั้งหน่วยไม่มีอะไรเปลี่ยน", unitKind(undefined) === "kg" && unitKind("kg/ข้าง") === "kg" && unitKind("ก้อน") === "kg" && unitName("ก้อน") === "ก้อน");
  const row = (t) => { const e = parseProgram("จันทร์\n" + t).exercises[0]; return [e.name, unitKind(e.unit), e.seededTarget, e.inc]; };
  eq("วาง 7 แผ่น", row("Lat Pulldown 4x10 7 แผ่น"), ["Lat Pulldown", "plate", 7, 1]);
  eq("วาง 7 plates", row("Lat Pulldown 4x10 7 plates"), ["Lat Pulldown", "plate", 7, 1]);
  eq("บาร์ใส่ 2 แผ่น ไม่ใช่ 2 kg", row("Squat 5x5 2 แผ่น")[2], undefined);
  setLang("en"); eq("อังกฤษไม่มีไทยหลุด", [unitName("แผ่น"), unitName("lbs"), unitName("kg/ข้าง")], ["plates", "lb", "kg/side"]);
}
console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
