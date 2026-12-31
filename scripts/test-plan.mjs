// แพลนที่ผูกกับบัญชี — คนจ่ายแล้วต้องไม่โดนล็อกตอนไม่มีเน็ต · คนที่โดนยกเลิกหรือยืมเครื่องต้องไม่ได้ใช้ต่อ
import "./_install-env.mjs";
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
mem.set("dynast_session_v1", JSON.stringify({ uid: "u1", access: "a", refresh: "r", exp: 0 }));
const { savePlan, accountPlan, readPlan, hadOldKey } = await import("../src/lib/plan");
const { isPaid, isPremium } = await import("../src/lib/premium");
const { createDefault, todayStr } = await import("../src/lib/store");
const { buildReport } = await import("../src/lib/report");
const { signOut } = await import("../src/lib/cloud");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const on = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return todayStr(d); };
const me = (plan_on, plan_until = null) => ({ username: "a", display_name: "a", plan_on, plan_until });
const kind = () => accountPlan().kind;
const old = createDefault(); old.settings.startedAt = new Date(Date.now() - 90 * 864e5).toISOString(); // หมดช่วงทดลองแล้ว

ok("ยังไม่เคยถามเซิร์ฟเวอร์ = ไม่มีแพลน", kind() === "none" && !isPremium(old));
savePlan("u1", me(true, on(30)));
ok("มีแพลน 30 วัน = ใช้ได้เต็ม", accountPlan().daysLeft === 30 && isPaid() && isPremium(old));
ok("รายงานบอกว่ามีแพลน", buildReport(old).plan === "paid");
savePlan("u1", { username: "a", display_name: "a" });
ok("ฐานข้อมูลรุ่นเก่าไม่บอกเรื่องแพลน = คงของเดิม ไม่ใช่ตัดสิทธิ์", isPaid());
savePlan("u1", null);
ok("ถามแล้วไม่ได้คำตอบ = คงของเดิม", isPaid());

const shift = (days) => { const p = JSON.parse(mem.get("dynast_plan_v1")); p.at -= days * 864e5; mem.set("dynast_plan_v1", JSON.stringify(p)); };
savePlan("u1", me(true)); shift(29);
ok("ไม่มีเน็ต 29 วัน คนจ่ายแล้วยังใช้ได้", kind() === "lifetime" && isPaid());
shift(2);
ok("ไม่เคยเช็กเกิน 30 วันต้องต่อเน็ตก่อน กันคนโดนยกเลิกแล้วปิดเน็ตใช้ต่อ", kind() === "none");

savePlan("u1", me(true, on(0))); ok("วันสุดท้ายยังใช้ได้", kind() === "active" && isPaid());
savePlan("u1", me(true, on(-1))); ok("จำว่ามีแพลนไว้ แต่เลยวันแล้ว = หมด แม้ไม่มีเน็ต", kind() === "expired" && !isPaid() && !isPremium(old));
ok("รายงานบอกว่าหมดอายุ", buildReport(old).plan === "expired");
savePlan("u1", me(false)); ok("โดนยกเลิก = ล็อกทันทีที่ซิงก์", kind() === "none" && !isPremium(old));
ok("โดนยกเลิกตอนยังอยู่ช่วงทดลอง ช่วงทดลองไม่หาย", isPremium(createDefault()));

savePlan("u2", me(true)); ok("แพลนของบัญชีอื่นใช้กับบัญชีนี้ไม่ได้", kind() === "none");
savePlan("u1", me(true)); globalThis.fetch = async () => { throw new Error("offline"); };
await signOut(); ok("ออกจากระบบแล้วแพลนไม่ค้างในเครื่องที่ยืมมา", kind() === "none" && !isPaid());
mem.set("gymtracker_coach_license_v1", "COACHTESTTEST2222"); ok("รหัสแบบเดิมที่ค้างในเครื่องไม่ปลดล็อกอะไรแล้ว แต่รู้ว่าเคยมีเพื่อบอกเจ้าตัว", !isPaid() && !isPremium(old) && hadOldKey() && buildReport(old).plan === "free");
for (const bad of ["x", "null", "[]", "{}", '{"uid":1}']) { mem.set("dynast_plan_v1", bad); ok(`ของที่จำไว้พัง (${bad}) ไม่ล้ม`, kind() === "none"); }
ok("ค่าแปลกจากเซิร์ฟเวอร์ไม่กลายเป็นถาวร", readPlan("yes", null).kind === "none" && readPlan(undefined, undefined).kind === "none" && readPlan(false, null).kind === "none");
console.log(`\n${fail ? "❌" : "✅"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
