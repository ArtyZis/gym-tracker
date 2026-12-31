// ตรวจก่อนเปิดขายจริง — เน้นสิ่งที่ "ทำให้เสียเงินหรือเสียลูกค้า" ไม่ใช่ความถูกต้องทั่วไป
//
// สองอย่างที่พังแล้วเจ็บที่สุด:
//   1. ลูกค้าจ่ายเงินแล้วปลดล็อกไม่ได้ / ปลดแล้วหลุดเอง  -> ได้เงินแต่เสียลูกค้า (ละเอียดอยู่ที่ test-plan)
//   2. ของฟรีถูกล็อกโดยไม่ตั้งใจ (ประวัติ สตรีค การ์ดแชร์) -> จับข้อมูลผู้ใช้เป็นตัวประกัน
//
// เทสต์นี้จำลองวงจรชีวิตลูกค้าจริง ไม่ได้เช็คแค่ฟังก์ชันทีละตัว

import fs from "node:fs";
import path from "node:path";

// localStorage ไม่มีใน node — ต้องมีก่อนอ่านแพลน
let store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { store = {}; },
};

const { PLANS } = await import("../src/lib/pricing");
const { savePlan } = await import("../src/lib/plan");
const { TRIAL_DAYS, trialDaysLeft, inTrial, isPremium, isPaid } = await import("../src/lib/premium");
const { createDefault } = await import("../src/lib/store");

let pass = 0;
let fail = 0;
const ok = (name, cond, extra = "") => {
  if (cond) { pass++; console.log("  ✅ " + name); }
  else { fail++; console.log("  ❌ " + name + (extra ? " — " + extra : "")); }
};

const daysAgoISO = (n) => new Date(Date.now() - n * 86400000).toISOString();
const withStart = (iso) => { const d = createDefault(); d.settings.startedAt = iso; return d; };

// ══════════ 1. ช่วงทดลอง 30 วัน ══════════
console.log("\n═══ 1. วงจรช่วงทดลอง ═══");
{
  ok("ยังไม่เคยเปิดแอป = ได้เต็ม 30 วัน", trialDaysLeft(createDefault()) === TRIAL_DAYS);

  const day0 = withStart(daysAgoISO(0));
  ok("วันแรก: อยู่ในช่วงทดลอง", inTrial(day0) && trialDaysLeft(day0) === TRIAL_DAYS);

  const day29 = withStart(daysAgoISO(29));
  ok("วันที่ 29: ยังใช้ได้ (เหลือ 1 วัน)", inTrial(day29) && trialDaysLeft(day29) === 1, `เหลือ ${trialDaysLeft(day29)}`);

  const day30 = withStart(daysAgoISO(30));
  ok("วันที่ 30: หมดพอดี ไม่ใช่ 31", !inTrial(day30) && trialDaysLeft(day30) === 0, `เหลือ ${trialDaysLeft(day30)}`);

  const day99 = withStart(daysAgoISO(99));
  ok("เลยมานาน: ยังคง 0 ไม่ติดลบ", trialDaysLeft(day99) === 0);

  // หมุนนาฬิกาไปอนาคตแล้วย้อนกลับ ไม่ควรได้ทดลองเกิน 30 วัน
  const future = withStart(new Date(Date.now() + 400 * 86400000).toISOString());
  ok("ตั้ง startedAt เป็นอนาคต = ไม่เกิน 30 วัน", trialDaysLeft(future) <= TRIAL_DAYS, `ได้ ${trialDaysLeft(future)}`);

  ok("startedAt พังก็ไม่ crash", trialDaysLeft(withStart("ไม่ใช่วันที่")) === TRIAL_DAYS);
  ok("startedAt ว่างก็ไม่ crash", trialDaysLeft(withStart("")) === TRIAL_DAYS);
}

// ══════════ 1.5 ประตูจริง: isPremium ตลอดวงจรลูกค้า ══════════
console.log("\n═══ 1.5 ลูกค้าจริง: ทดลอง → หมด → จ่าย → ต่ออายุ ═══");
{
  const fresh = createDefault();
  const expired = withStart(daysAgoISO(45));

  ok("วันแรก ยังไม่จ่าย = ใช้สมองโค้ชได้", isPremium(fresh) === true);
  ok("วันแรก ยังไม่ถือว่าจ่ายแล้ว", isPaid() === false);

  ok("หมดทดลอง ยังไม่จ่าย = ถูกล็อก", isPremium(expired) === false);
  ok("หมดทดลอง ยังไม่ถือว่าจ่าย", isPaid() === false);

  store.dynast_session_v1 = JSON.stringify({ uid: "u", access: "a", refresh: "r", exp: 0 });
  const day = (n) => { const d = new Date(Date.now() + n * 86400000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const plan = (on, until = null) => savePlan("u", { username: "u", display_name: "u", plan_on: on, plan_until: until });
  plan(true, day(90));
  ok("จ่ายแล้ว = ปลดล็อกแม้หมดทดลอง", isPremium(expired) === true && isPaid() === true);
  plan(false, day(-1));
  ok("แพลนหมด = กลับไปถูกล็อก", isPremium(expired) === false && isPaid() === false);
  plan(true, day(365));
  ok("ต่ออายุ = ปลดล็อกอีกครั้ง", isPremium(expired) === true);
  plan(true);
  ok("ถาวร = ปลดล็อกตลอด", isPremium(expired) === true && isPaid() === true);
  plan(false);
  ok("โดนยกเลิก = กลับเป็นฟรี", isPremium(expired) === false);

  // ⚠️ สำคัญ: อยู่ในช่วงทดลองแม้ไม่มีแพลน ก็ต้องยังใช้ได้ (กันเคสล็อกคนที่ยังไม่ควรโดนล็อก)
  ok("ไม่มีแพลนแต่ยังอยู่ในทดลอง = ใช้ได้", isPremium(withStart(daysAgoISO(10))) === true);
}

// ══════════ 4. ของฟรีต้องไม่ถูกล็อก (ตรวจที่ระดับซอร์ส) ══════════
console.log("\n═══ 4. ขอบเขตการล็อก — กันเผลอล็อกของที่สัญญาว่าฟรี ═══");
{
  // CLAUDE.md: ห้ามล็อก บันทึกฝึก · ประวัติ · สตรีค · จับเวลาพัก · การ์ดสรุป · นำเข้า/ส่งโปรแกรม
  // ถ้าวันหนึ่งมีใครเผลอเอา isPremium ไปใส่ในไฟล์พวกนี้ ต้องรู้ทันที
  const SRC = path.join(process.cwd(), "src");
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(d, e.name);
    return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) ? [p] : [];
  });

  const users = walk(SRC)
    .filter((f) => /\bisPremium\s*\(/.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(SRC, f).replace(/\\/g, "/"))
    .filter((f) => f !== "lib/premium.ts")
    .sort();

  // เฉพาะไฟล์เหล่านี้เท่านั้นที่ล็อกได้: เป้าน้ำหนัก+warm-up / คะแนนตาราง / ข้อสรุปจากผลฝึก
  const ALLOWED = ["components/AnalyzerView.tsx", "components/PerformanceView.tsx", "components/TodayView.tsx"];
  const unexpected = users.filter((f) => !ALLOWED.includes(f));
  ok("ไม่มีการล็อกโผล่ในไฟล์ที่ไม่ควรล็อก", unexpected.length === 0, unexpected.join(", "));

  // PerformanceView ล็อกได้เฉพาะข้อสรุปกับคำแนะนำ — ตัวเลขที่ผู้ใช้จดเองต้องเห็นได้เสมอ
  // ถ้าวันหนึ่งมีคนเอาไปไว้ใต้เงื่อนไข premium เท่ากับจับประวัติเป็นตัวประกัน เทสต์นี้ต้องจับได้
  {
    const src = fs.readFileSync(path.join(SRC, "components/PerformanceView.tsx"), "utf8");
    ok("ผลฝึก: เซตต่อสัปดาห์แสดงเสมอ", /^ {6}<WeeklyLoad \/>$/m.test(src));
    ok("ผลฝึก: เซตที่ทำจริงแสดงเสมอ", /^ {6}\{p\.exec\.days > 0 && <Actual p=\{p\} \/>\}$/m.test(src));
    ok("ผลฝึก: กดดูกราฟรายท่าได้เสมอ", /^ {6}\{picked && <LiftSheet /m.test(src));
    ok("ผลฝึก: 1RM รายท่าไม่อยู่ใต้เงื่อนไข premium", /<b [^>]*>\{Math\.round\(l\.current\)\}<\/b>/.test(src));
  }

  const FORBIDDEN = [
    ["StreakCard.tsx", "สตรีค"],
    ["RestTimer.tsx", "จับเวลาพัก"],
    ["HistoryView.tsx", "หน้าประวัติ + การ์ดสรุปสัปดาห์"],
    ["WeeklyLoad.tsx", "เซตต่อสัปดาห์"],
    ["LiftSheet.tsx", "กราฟและประวัติรายท่า"],
    ["SessionHistoryCard.tsx", "ประวัติ"],
    ["ImportProgramCard.tsx", "นำเข้าโปรแกรม"],
    ["SavedProgramsCard.tsx", "โปรแกรมที่บันทึก"],
    ["RankCard.tsx", "แรงค์ + การ์ดแชร์"],
    ["lib/share.ts", "การ์ดแชร์"],
    ["lib/streak.ts", "ตรรกะสตรีค"],
  ];
  for (const [file, label] of FORBIDDEN) ok(`${label} ไม่ถูกล็อก`, !users.some((u) => u.endsWith(file)), file);

  const hv = fs.readFileSync(path.join(SRC, "components/HistoryView.tsx"), "utf8");
  ok("ปุ่มแชร์การ์ดสรุปสัปดาห์ยังอยู่", hv.includes("shareWeeklyCard(data)"));
}

// ══════════ 5. ราคาที่จะประกาศขาย ══════════
console.log("\n═══ 5. ราคา ═══");
{
  ok("มีแพ็กเกจให้เลือกอย่างน้อย 2 แบบ", PLANS.length >= 2);
  for (const p of PLANS) {
    ok(`แพ็ก ${p.months} เดือน ราคา ${p.price}฿ สมเหตุผล`, p.months > 0 && p.price > 0 && p.price < 100000);
    ok(`แพ็ก ${p.months} เดือนมีป้ายชื่อทั้งสองภาษา`, typeof p.label === "function" && !!p.label());
  }
  const perMonth = PLANS.map((p) => p.price / p.months);
  ok("ยิ่งซื้อยาวยิ่งถูกต่อเดือน", perMonth[perMonth.length - 1] < perMonth[0], perMonth.map((x) => x.toFixed(1)).join(" vs "));
}

console.log(`\n${fail === 0 ? "✅" : "❌"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail === 0 ? 0 : 1);
