// ซิงก์บัญชี + เพื่อน — ใช้เซิร์ฟเวอร์จำลองที่ทำตามกติกาใน supabase/schema.sql
// ข้อที่แพ้ไม่ได้: ประวัติไม่หาย · ข้อมูลไม่ไหลข้ามบัญชี · เพื่อนไม่เห็นน้ำหนักตัว
const mem = {};
globalThis.localStorage = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => void (mem[k] = String(v)), removeItem: (k) => void delete mem[k] };
const { createDefault, todayStr } = await import("../src/lib/store");
const cloud = await import("../src/lib/cloud");
const { syncOnce, plan, isEmpty, belongsToOther, fingerprint } = await import("../src/lib/sync");
const { buildStats, readStats } = await import("../src/lib/social");

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const rows = {}; let expired = false, refreshes = 0, beforeSave = null, offline = false, lastAuth;
const reply = (status, j) => ({ ok: status < 300, status, text: async () => (j === undefined ? "" : JSON.stringify(j)) });
globalThis.fetch = async (url, o) => {
  if (offline) throw new TypeError("network");
  const b = JSON.parse(o.body), tok = (o.headers.Authorization ?? "").slice(7);
  lastAuth = o.headers.Authorization;
  const grant = (uid) => ({ access_token: `${uid}#${refreshes}`, refresh_token: uid, expires_in: 3600, user: { id: uid } });
  if (url.includes("grant_type=password")) return b.password === "ถูกต้อง1" ? reply(200, grant(b.email)) : reply(400, { error_code: "invalid_credentials" });
  if (url.includes("grant_type=refresh")) { refreshes++; expired = false; await 0; return reply(200, grant(b.refresh_token)); }
  if (expired) return reply(401, {});
  const uid = tok.split("#")[0];
  if (url.endsWith("load_backup")) return reply(200, rows[uid] ? [rows[uid]] : []);
  if (url.endsWith("publish_stats")) return reply(204);
  if (url.endsWith("save_backup")) {
    beforeSave?.(); beforeSave = null;
    const cur = rows[uid];
    if ((cur?.rev ?? 0) !== b.p_rev) return reply(200, null);
    rows[uid] = { data: b.p_data, rev: b.p_rev + 1 };
    return reply(200, rows[uid].rev);
  }
  return reply(404, {});
};
const S = (w) => ({ weight: w, reps: 8 });
const mk = (id, name, date, w) => { const d = createDefault(); d.exercises = [{ id, name, day: "mon", type: "weight", sets: 3, rmin: 8, rmax: 12, order: 0 }]; d.history = { [id]: [{ date, sets: [S(w), S(w)] }] }; return d; };
const device = (d) => { const o = { d, store: {}, async run(uid, replace) { for (const k in mem) if (k === "dynast_sync_v1") delete mem[k]; Object.assign(mem, o.store); await syncOnce(uid, o.d, (n) => { o.d = n; return true; }, replace); o.store = { dynast_sync_v1: mem.dynast_sync_v1 }; } }; return o; };
const sets = (d) => Object.values(d.history).flat().reduce((a, s) => a + s.sets.filter(Boolean).length, 0);

console.log("═══ 1. login ═══");
ok("รหัสผิดบอกถูกว่าเป็นเรื่องรหัส", (await cloud.signIn("a", "x").catch((e) => e.code)) === "bad_login");
ok("ยังไม่ login ไม่ส่ง Authorization (คีย์แบบใหม่ห้ามใส่ช่องนี้)", lastAuth === undefined);
offline = true; ok("ไม่มีเน็ตบอกว่าออฟไลน์", (await cloud.signIn("a", "x").catch((e) => e.code)) === "offline"); offline = false;
await cloud.signIn("a", "ถูกต้อง1"); ok("login แล้วจำไว้", cloud.getSession()?.uid === "a");
expired = true; await Promise.all([cloud.loadBackup(), cloud.loadBackup(), cloud.loadBackup()]);
ok("โทเคนหมดอายุ คำขอพร้อมกัน 3 อัน ต่ออายุครั้งเดียว", refreshes === 1, String(refreshes));

console.log("═══ 2. สองเครื่อง บัญชีเดียว ═══");
const phone = device(mk("a1", "Bench Press", "2026-12-01", 60)); await phone.run("a");
ok("เครื่องแรกส่งขึ้น", rows.a?.rev === 1);
const laptop = device(createDefault()); laptop.d.exercises = []; laptop.d.history = {}; await laptop.run("a");
ok("เครื่องใหม่ว่างเปล่า ดึงลงมาครบ", sets(laptop.d) === 2 && laptop.d.exercises.length === 1);
await laptop.run("a"); ok("ไม่มีอะไรเปลี่ยน ไม่เขียนซ้ำ", rows.a.rev === 1);
phone.d.history.a1.push({ date: "2026-12-08", sets: [S(62)] }); laptop.d.history.a1.push({ date: "2026-12-09", sets: [S(65), S(65)] });
await phone.run("a"); await laptop.run("a"); await phone.run("a");
ok("ฝึกคนละเครื่องแบบออฟไลน์ รวมกันครบ 5 เซต", sets(phone.d) === 5 && sets(laptop.d) === 5, `${sets(phone.d)} ${sets(laptop.d)}`);
const old = device(mk("z9", "Deadlift", "2026-11-01", 100)); await old.run("a");
ok("เครื่องที่มีข้อมูลเดิมเพิ่งผูกบัญชี: ตารางในบัญชีชนะ ประวัติเดิมไม่หาย", old.d.exercises[0].id === "a1" && sets(old.d) === 7 && !!old.d.historyArchive.deadlift);
{ const c = device(structuredClone(old.d)); c.store = { ...old.store }; c.d.dayNotes = { x: "1" };
  beforeSave = () => { rows.a = { ...rows.a, rev: rows.a.rev + 1 }; };
  const r = rows.a.rev; await c.run("a"); ok("โดนเขียนตัดหน้าระหว่างส่ง ลองใหม่แล้วสำเร็จ", rows.a.rev === r + 2, `${r} -> ${rows.a.rev}`); }
{ const c = device(createDefault()); const keep = rows.a; rows.a = { data: "RFZ1:พัง", rev: 99 };
  const e = await c.run("a").catch((x) => x.message); ok("ของบนเซิร์ฟเวอร์อ่านไม่ออก = หยุด ไม่เขียนทับ", e === "backup unreadable" && rows.a.rev === 99, String(e)); rows.a = keep; }

{ const a = device(mk("m1", "Squat", "2026-12-01", 80)), b = device(createDefault()); await cloud.signIn("m", "ถูกต้อง1");
  await a.run("m"); await b.run("m");
  b.d.exercises.push({ ...b.d.exercises[0], id: "m2", name: "Leg Press" }); await b.run("m"); // แก้ตารางในคอม
  a.d.history.m1.push({ date: "2026-12-03", sets: [S(85)] }); await a.run("m"); await b.run("m"); // แค่ติ๊กเซตในมือถือ
  ok("ติ๊กเซตในเครื่องหนึ่ง ไม่เอาตารางเก่าไปทับที่แก้ในอีกเครื่อง", a.d.exercises.length === 2 && b.d.exercises.length === 2 && sets(b.d) === 3, `${a.d.exercises.length} ${b.d.exercises.length} ${sets(b.d)}`);
  const { normalizeData } = await import("../src/lib/store");
  ok("ปิดเปิดแอปเฉยๆ ไม่นับว่าข้อมูลเปลี่ยน", fingerprint(normalizeData(JSON.parse(JSON.stringify(a.d)))) === fingerprint(a.d));
  ok("เปลี่ยนท่าเฉพาะวันนี้ ไม่นับว่าข้อมูลเปลี่ยน", fingerprint({ ...a.d, swaps: { date: todayStr(), map: {}, skipped: ["m1"] } }) === fingerprint(a.d));
  a.d.settings.startedAt = "2026-12-01T00:00:00Z"; b.d.settings.startedAt = "2026-12-20T00:00:00Z"; await b.run("m"); a.d.dayNotes = { x: "y" }; await a.run("m");
  ok("รวมแล้ววันทดลองไม่ยืดออก", a.d.settings.startedAt.startsWith("2026-12-01"));
  await cloud.signIn("fresh", "ถูกต้อง1"); a.d.settings.lang = "en"; await a.run("fresh", true);
  ok("บัญชีใหม่ + ไม่เอาของเดิม = เริ่มว่าง แต่ภาษาเดิมอยู่", isEmpty(a.d) && a.d.settings.lang === "en" && rows.fresh.rev === 1);
}

console.log("═══ 3. คนละบัญชีบนเครื่องเดียว ═══");
Object.assign(mem, phone.store);
ok("รู้ว่าข้อมูลในเครื่องเป็นของคนอื่น", belongsToOther("b", phone.d) && !belongsToOther("a", phone.d));
await cloud.signIn("b", "ถูกต้อง1"); rows.b = structuredClone(rows.a); { const x = device(mk("b1", "Squat", "2026-12-02", 80)); delete rows.b; await x.run("b"); }
const swap = device(phone.d); swap.store = { ...phone.store }; await swap.run("b", true);
ok("เลือกใช้ข้อมูลของบัญชีใหม่ = ไม่มีของคนเดิมปน", sets(swap.d) === 2 && swap.d.exercises[0].id === "b1");
const M = { uid: "a", rev: 3, hash: "h", prog: "p" };
ok("ตารางตัดสินใจครบทุกกรณี", plan("a", null, "h", "p", true, 3) === "pull" && plan("a", null, "h", "p", false, 3) === "merge-remote" && plan("a", M, "h", "p", false, 3) === "none" && plan("a", M, "x", "p", false, 3) === "push" && plan("a", M, "h", "p", false, 4) === "pull" && plan("a", M, "x", "p", false, 4) === "merge-remote" && plan("a", M, "x", "q", false, 4) === "merge-local" && plan("b", M, "h", "p", false, null) === "push");
ok("ลายนิ้วมือเปลี่ยนเมื่อข้อมูลเปลี่ยน", fingerprint(phone.d) !== fingerprint(swap.d) && !isEmpty(phone.d));

console.log("═══ 4. สิ่งที่เพื่อนเห็น ═══");
{ const d = mk("s", "Barbell Squat", todayStr(), 100); d.exercises.push({ ...d.exercises[0], id: "b", name: "Barbell Bench Press" }); d.history.b = [{ date: todayStr(), sets: [S(70)] }];
  d.bodyweight = [{ date: todayStr(), kg: 63.7 }]; d.dayNotes = { [todayStr()]: "ความลับ" };
  const s = buildStats(d), t = JSON.stringify(s);
  ok("ไม่มีน้ำหนักตัวหรือโน้ต", !t.includes("63.7") && !t.includes("ความลับ"), t);
  ok("มีแรงค์ เซตสัปดาห์นี้ และท่าหลัก", s.rank && s.weekSets === 3 && s.lifts.length === 2, t);
  d.settings.shareLifts = false; ok("ปิดแชร์ท่าหลักได้", buildStats(d).lifts === undefined);
  ok("ไป-กลับแล้วเหมือนเดิม", readStats(JSON.parse(t)).weekSets === 3);
  ok("เลขของสัปดาห์เก่าไม่ค้าง", readStats({ ...s, week: "2020-01-06" }).weekSets === 0); }
for (const bad of [null, 5, "x", [], { rank: "ZZZ", streak: "9", lifts: [null, 3, { key: {} }], last: "<img>" }]) {
  let r, threw = false; try { r = readStats(bad); } catch { threw = true; }
  ok(`ข้อมูลเพื่อนพิกล ${JSON.stringify(bad)?.slice(0, 20)} ไม่ทำแอปล้ม`, !threw && (r === null || (r.rank === null && r.last === null && r.lifts.length === 0)));
}
console.log(`\n${fail ? "❌" : "✅"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
