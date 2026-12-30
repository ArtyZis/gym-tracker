// ทุกท่าในคลังต้องมีวิธีทำ และต้องครบทั้งสองภาษา
import { EXERCISE_DB } from "../src/lib/exerciseDB";
import { howTo, videoUrl } from "../src/lib/howto";
import { setLang } from "../src/lib/i18n";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const none = EXERCISE_DB.filter((e) => !howTo(e.name)).map((e) => e.name);
ok(`ครบทั้ง ${EXERCISE_DB.length} ท่า`, none.length === 0, none.join(", "));
ok("ทุกท่ามี 3 ขั้น + จุดที่พลาดบ่อย", EXERCISE_DB.every((e) => { const h = howTo(e.name); return h && h.steps.length === 3 && h.mistake; }));
setLang("en");
const thai = EXERCISE_DB.filter((e) => { const h = howTo(e.name); return h && /[ก-๙]/.test(h.steps.join("") + h.mistake); });
ok("โหมดอังกฤษไม่มีไทยหลุด", thai.length === 0, thai.map((e) => e.name).join(", "));
setLang("th");
ok("ชื่อที่ผู้ใช้พิมพ์เองก็เจอ", howTo("Barbell Back Squat")?.steps[0] === howTo("Barbell Squat")?.steps[0]);
ok("ท่านอกคลังไม่เดา", howTo("ท่าลับของผม") === undefined);
ok("ลิงก์วิดีโอเข้ารหัสถูก", videoUrl("Farmer's Walk").startsWith("https://www.youtube.com/results?search_query=Farmer"));
console.log(`\n${fail ? "❌" : "✅"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
