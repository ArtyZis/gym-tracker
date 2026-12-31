// ข้อความถึงผู้ดูแล — ไม่แอบแนบข้อมูลฝึก และของปลอมจากคนอื่นต้องไม่ทำหน้าผู้ดูแลพัง
const mem = new Map();
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
const { feedbackInfo, readInfo } = await import("../src/lib/feedback.ts");
const { sendFeedback, CloudError } = await import("../src/lib/cloud.ts");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const sent = [];
let reply = () => [200, "ok"];
globalThis.fetch = async (url, o) => {
  sent.push({ url: String(url), auth: o.headers.Authorization, body: JSON.parse(o.body) });
  const [status, json] = reply(String(url));
  return new Response(json === undefined ? null : JSON.stringify(json), { status });
};
const code = (p) => p.then(() => "ok", (e) => (e instanceof CloudError ? e.code : String(e)));

ok("แนบแค่รุ่นแอป เครื่อง ภาษา", Object.keys(feedbackInfo()).sort().join() === "app,installed,lang,os");
ok("ไม่ login ส่งได้ และไม่มีโทเคนติดไป", (await code(sendFeedback("bug", "x", "", feedbackInfo()))) === "ok" && !sent[0].auth);
reply = () => [200, "too_many"];
ok("เกินโควตา = บอกว่าถี่เกินไป", (await code(sendFeedback("bug", "x", "", feedbackInfo()))) === "rate_limit");
reply = () => [404, { message: "no function" }];
ok("ฐานข้อมูลยังไม่มีฟังก์ชันนี้ = error ไม่ใช่หลอกว่าส่งแล้ว", (await code(sendFeedback("bug", "x", "", feedbackInfo()))) === "server");
ok("ข้อมูลเครื่องปลอมไม่ทำให้พัง", [null, 5, "x", [], { app: {}, os: 9, installed: "yes" }].every((v) => { const r = readInfo(v); return r.app === "" && r.os === "" && r.installed === false; }) && readInfo({ app: "a".repeat(500) }).app.length === 20);

// login หมดอายุระหว่างทาง: ต้องส่งแบบไม่มีชื่อ ไม่ใช่ทำข้อความหาย
mem.set("dynast_session_v1", JSON.stringify({ uid: "u", access: "a", refresh: "r", exp: 1 }));
const fresh = await import("../src/lib/cloud.ts?again").catch(() => null);
if (fresh) {
  sent.length = 0;
  reply = (u) => (u.includes("refresh_token") ? [400, { error_code: "refresh_token_not_found" }] : [200, "ok"]);
  const r = await code(fresh.sendFeedback("bug", "x", "", feedbackInfo()));
  ok("login หมดอายุก็ยังส่งถึง", r === "ok" && !sent.at(-1).auth, r);
}
console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
