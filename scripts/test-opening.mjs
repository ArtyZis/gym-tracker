// แอนิเมชันตอนเปิดแอป — ข้อที่แพ้ไม่ได้: คนกำลังฝึกอยู่ต้องได้จดต่อทันที
const mem = new Map();
let broken = false, reduced = false;
globalThis.localStorage = { getItem: (k) => { if (broken) throw new Error("blocked"); return mem.get(k) ?? null; }, setItem: (k, v) => { if (broken) throw new Error("blocked"); mem.set(k, String(v)); }, removeItem: (k) => mem.delete(k) };
globalThis.window = { matchMedia: () => ({ matches: reduced }) };
const { createDefault } = await import("../src/lib/store");
const { openingFor, markIntroSeen } = await import("../src/lib/opening");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const now = 1_800_000_000_000, min = 60_000;
const d = createDefault();
ok("เปิดครั้งแรก = แบบเต็ม", openingFor(d, now) === "intro");
markIntroSeen();
ok("ครั้งต่อไป = แบบสั้น", openingFor(d, now) === "splash");
const did = (ago, extra = {}) => ({ ...d, history: { a: [{ date: "2027-01-10", sets: [{ reps: 5 }] }, { date: "2027-01-15", sets: [{ reps: 8, at: now - ago * min }, null] }], ...extra } });
ok("เพิ่งติ๊กเซต 3 นาทีก่อน = เข้าแอปเลย", openingFor(did(3), now) === null);
ok("ฝึกจบไปนานแล้ว = แบบสั้น", openingFor(did(60), now) === "splash");
ok("ข้อมูลเก่าไม่มีเวลาติ๊ก ไม่ล้ม", openingFor({ ...d, history: { a: [{ date: "2026-01-01", sets: [{ reps: 5 }, null] }], b: [] } }, now) === "splash");
reduced = true;
ok("เครื่องตั้งลดการเคลื่อนไหว = ไม่ขึ้นแบบสั้น", openingFor(d, now) === null);
reduced = false; broken = true;
ok("เครื่องเก็บค่าไม่ได้ ไม่เจอแบบเต็มซ้ำทุกครั้ง", openingFor(d, now) === "splash");
broken = false;
console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
