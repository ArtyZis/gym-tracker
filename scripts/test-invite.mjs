// ลิงก์แชร์แอป — ชื่อจาก URL เป็นข้อมูลที่คนอื่นส่งมา ต้องไม่หลุดของแปลกเข้าช่องแอดเพื่อน
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log(`  ✅ ${n}`); } else { fail++; console.log(`  ❌ ${n} << ${x}`); } };
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
let href = "";
const go = (u) => { href = u; };
Object.defineProperty(globalThis, "location", { configurable: true, get: () => new URL(href) });
globalThis.history = { replaceState: (_a, _b, p) => { href = new URL(p, href).href; } };
const { inviteUrl, takeInviteFromUrl, pendingInvite, clearInvite, shareApp } = await import("../src/lib/invite.ts");
const B = "https://artyzis.github.io/gym-tracker/";

go(B);
ok("ไม่มีบัญชี = ลิงก์แอปเปล่า", inviteUrl() === B, inviteUrl());
ok("มีบัญชี = พ่วงชื่อ", inviteUrl("dew_99") === B + "?add=dew_99", inviteUrl("dew_99"));
go(B + "index.html");
ok("ตัด index.html ออก", inviteUrl() === B, inviteUrl());
go("file:///C:/x/bundle.html");
ok("เปิดจากไฟล์ = ใช้ที่อยู่เว็บจริง", inviteUrl() === B, inviteUrl());

go(B);
ok("เปิดปกติไม่มีคนชวน", takeInviteFromUrl() === null && pendingInvite() === null);
go(B + "?add=Dew_99&p=abc");
ok("อ่านชื่อคนชวน เป็นตัวเล็ก", takeInviteFromUrl() === "dew_99");
ok("เอาชื่อออกจาก URL แต่ไม่แตะลิงก์ตาราง", href === B + "?p=abc", href);
ok("จำไว้จนกว่าจะแอด", pendingInvite() === "dew_99");
clearInvite();
ok("แอดแล้วลืม", pendingInvite() === null);
for (const bad of ["<img src=x>", "ab", "a".repeat(21), "มานี", "a b c", ""]) {
  go(B + "?add=" + encodeURIComponent(bad));
  ok(`ทิ้งชื่อที่ผิดรูปแบบ ${JSON.stringify(bad.slice(0, 12))}`, takeInviteFromUrl() === null && pendingInvite() === null);
}

const nav = (v) => Object.defineProperty(globalThis, "navigator", { configurable: true, value: v });
let clip = "";
const clipboard = { writeText: async (s) => { clip = s; } };
nav({ share: async () => {}, clipboard });
ok("มีหน้าแชร์ใช้หน้าแชร์", (await shareApp("x", B)) === "shared" && clip === "");
nav({ share: async () => { throw Object.assign(new Error(), { name: "AbortError" }); }, clipboard });
ok("กดยกเลิกแล้วไม่แอบคัดลอก", (await shareApp("x", B)) === "cancelled" && clip === "");
nav({ clipboard });
ok("ไม่มีหน้าแชร์ = คัดลอกพร้อมลิงก์", (await shareApp("x", B)) === "copied" && clip === "x\n" + B, clip);
nav({});
ok("ทำอะไรไม่ได้เลยต้องบอก ไม่ล้ม", (await shareApp("x", B)) === "failed");

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
