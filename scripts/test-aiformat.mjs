// วางตารางจาก AI / จากโน้ตของคนจริง — ท่าต้องครบ อยู่ถูกวัน และคำเกริ่นของ AI ต้องไม่กลายเป็นวันฝึก
import { parseProgram } from "../src/lib/programParser.ts";
import { aiPrompt, formatExample } from "../src/lib/aiPrompt.ts";
import { applyProgram, createDefault } from "../src/lib/store.ts";
import { suggestTarget } from "../src/lib/progression.ts";
import { setLang } from "../src/lib/i18n.ts";

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const show = (p) => p.exercises.map((e) => `${e.day}:${e.name} ${e.sets}x${e.rmin}${e.rmax !== e.rmin ? "-" + e.rmax : ""}`).join(" | ");
const is = (n, text, want, labels) => {
  const p = parseProgram(text), got = show(p);
  ok(n, got === want && p.unread === 0 && (!labels || JSON.stringify(p.dayLabels) === JSON.stringify(labels)), `${got} ${JSON.stringify(p.dayLabels)} unread=${p.unread}`);
};

for (const lang of ["th", "en"]) {
  setLang(lang);
  const p = parseProgram(formatExample());
  ok(`ตัวอย่างในคำสั่ง (${lang}) แอปอ่านได้ครบ`, p.exercises.length === 5 && p.unread === 0 && p.warnings.length === 0 && Object.keys(p.dayLabels).join() === "mon,wed", show(p));
  ok(`คำสั่ง (${lang}) ต่อท้ายด้วยตารางของผู้ใช้`, aiPrompt("  Bench 60 โล ").endsWith(":\nBench 60 โล"));
}
setLang("th");

const PP = "mon:Bench Press 4x8 | mon:Cable Fly 3x12-15 | wed:Squat 5x5";
is("กล่องโค้ดพร้อมคำเกริ่นและคำลงท้าย", "นี่คือตารางของคุณครับ\n```text\nจันทร์ - อก\nBench Press 4x8\nCable Fly 3x12-15\n\nพุธ - ขา\nSquat 5x5\n```\nมีอะไรให้ช่วยอีกไหมครับ", PP, { mon: "อก", wed: "ขา" });
is("markdown ตัวหนา หัวข้อ เลขข้อ", "## **วันจันทร์ – อก**\n1. **Bench Press** — 4×8\n2) Cable Fly: 3 x 12–15\n---\n### วันพุธ (ขา)\n* Squat 5x5", PP, { mon: "อก", wed: "ขา" });
is("ตารางแยกช่องเซตกับครั้ง", "จันทร์\n| ท่า | เซต | ครั้ง | พัก |\n|---|:-:|---|---|\n| Bench Press | 4 | 8 | 2 นาที |\n| Cable Fly | 3 | 12-15 | 60 วิ |\nพุธ\n| 1 | Squat | 5 | 5 | - |", PP);
is("ตารางรวมช่อง", "Monday\n| Exercise | Sets x Reps |\n|---|---|\n| Bench Press | 4x8 |\n| Cable Fly | 3 x 12-15 |\nWednesday\n| Squat | 5x5 |", PP);
is("Day 1 Day 2 = จันทร์ อังคาร", "Here is your program:\nDay 1 - Push\nBench Press 4x8\nDay 2 - Pull\nBarbell Row 4x8", "mon:Bench Press 4x8 | tue:Barbell Row 4x8", { mon: "Day 1 - Push", tue: "Day 2 - Pull" });
is("หัวข้อย่อยในวันไม่แตกเป็นวันใหม่", "จันทร์ - บน\nอก\nBench Press 4x8\nแขน\nCurl 3x10\nอังคาร - ล่าง\nSquat 5x5", "mon:Bench Press 4x8 | mon:Curl 3x10 | tue:Squat 5x5", { mon: "บน", tue: "ล่าง" });
is("ชื่อวันบรรทัดหนึ่ง ชื่อกล้ามบรรทัดถัดไป", "Monday\nPush\nBench Press 4x8\nTuesday\nPull\nBarbell Row 4x8", "mon:Bench Press 4x8 | tue:Barbell Row 4x8", { mon: "Push", tue: "Pull" });
is("ไม่มีชื่อวันเลย มีแค่ Push Pull", "Push\nBench Press 4x8\nPull\nBarbell Row 4x8", "mon:Bench Press 4x8 | tue:Barbell Row 4x8", { mon: "Push", tue: "Pull" });
is("คำว่า ต่ออาทิตย์ ไม่ใช่วันอาทิตย์", "ฝึก 3 วันต่ออาทิตย์\nจันทร์\nSquat 5x5", "mon:Squat 5x5");
is("จดจำนวนก่อนชื่อท่า", "จันทร์\n4x8 Bench Press\n3x12-15 Cable Fly 20kg", "mon:Bench Press 4x8 | mon:Cable Fly 3x12-15");

{
  const p = parseProgram("จันทร์\nSquat 5x5 100kg\nDumbbell Press 3x10 @22.5kg\nPull-up 3xAMRAP");
  ok("น้ำหนักที่จดมากลายเป็นน้ำหนักเริ่ม", p.exercises.map((e) => e.seededTarget).join() === "100,22.5,", p.exercises.map((e) => e.seededTarget).join());
  const d = createDefault();
  applyProgram(d, p.exercises, p.dayLabels);
  ok("และตามไปถึงตารางจริง", d.exercises.find((e) => e.name === "Squat")?.seededTarget === 100);
  const sq = d.exercises.find((e) => e.name === "Squat");
  ok("ข้อความบอกว่าเป็นเลขที่จดไว้เอง ไม่เรียกว่าค่าประมาณ", /จดไว้/.test(suggestTarget(d, sq).msg ?? "") && !/ประมาณ/.test(suggestTarget(d, sq).msg ?? ""), JSON.stringify(suggestTarget(d, sq)));
}
{
  const p = parseProgram("จันทร์\nBench Press 4x8\n4x8");
  ok("บรรทัดที่อ่านไม่ออกถูกนับ จะได้ชวนให้ AI จัดให้", p.unread === 1 && p.exercises.length === 1);
}
{
  const p = parseProgram("จันทร์\nเบนช์ 60 โล 4 เซต เซตละ 8\nBench Press 4x8\nFace Pull\nแขน\nCurl 3x10\nพัก 90 วิ ระหว่างเซต");
  ok("ท่าที่จำนวนเขียนคนละแบบ ไม่หายเงียบๆ", p.unread === 1 && p.exercises.length === 2, `${p.unread} ${show(p)}`);
  ok("ท่าที่ลืมใส่จำนวนก็บอก แต่หัวข้อย่อยไม่บอก", p.warnings.length === 2 && /Face Pull/.test(p.warnings[1]), p.warnings.join(" / "));
}
ok("ข้อความที่ไม่ใช่ตาราง ไม่ล้มและไม่มีท่า", parseProgram("```\n|||\n---\n**\n## \n1. ").exercises.length === 0);

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
