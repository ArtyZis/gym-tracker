// ฐานข้อมูลออนไลน์ — รัน supabase/schema.sql บน Postgres จริง (PGlite) แล้วลองเจาะ
// คีย์ในแอปเป็นของสาธารณะ ใครก็เรียก API ตรงๆ ได้ ข้อที่แพ้ไม่ได้คือ "เห็นของคนอื่น"
import fs from "node:fs";

let PGlite;
try {
  ({ PGlite } = await import("@electric-sql/pglite"));
} catch {
  console.log("⚠️  ไม่มี PGlite ในเครื่องนี้ — ข้ามการทดสอบฐานข้อมูล (ยังไม่ได้ตรวจ ไม่ใช่ผ่าน)");
  console.log("\n✅ ผ่าน 0 · ไม่ผ่าน 0");
  process.exit(0);
}

let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
const db = await PGlite.create();
// ของที่ Supabase มีให้อยู่แล้ว จำลองเท่าที่ schema ใช้ · default privileges ตั้งใจให้หลวมเท่าของจริง
await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;
`);
const sql = fs.readFileSync("supabase/schema.sql", "utf8");
console.log("═══ 1. ติดตั้ง ═══");
ok("รันผ่าน", await db.exec(sql).then(() => true, (e) => (console.log(e.message), false)));
ok("รันซ้ำได้", await db.exec(sql).then(() => true, (e) => (console.log(e.message), false)));

const signup = async (username, display) =>
  (await db.query("insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id", [`${username}@x.test`, JSON.stringify({ username, display_name: display })])).rows[0].id;
/** รันในฐานะผู้ใช้คนหนึ่ง (null = ยังไม่ login) */
const as = async (uid, q, params = []) => {
  await db.exec(`select set_config('test.uid', '${uid ?? ""}', false); set role ${uid ? "authenticated" : "anon"};`);
  try { return { rows: (await db.query(q, params)).rows }; } catch (e) { return { err: e.message }; } finally { await db.exec("reset role"); }
};
const val = (r) => (r.rows?.[0] ? Object.values(r.rows[0])[0] : r.err);

console.log("═══ 2. สมัคร ═══");
const A = await signup("Arty_1", " อาร์ต "), B = await signup("dew", ""), C = await signup("stranger", "ใครไม่รู้");
ok("ชื่อผู้ใช้เป็นตัวเล็ก · ไม่กรอกชื่อเล่นใช้ชื่อผู้ใช้แทน", (await as(A, "select * from my_profile()")).rows[0].username === "arty_1" && (await as(B, "select * from my_profile()")).rows[0].display_name === "dew");
ok("ชื่อซ้ำสมัครไม่ได้ และไม่มีบัญชีค้าง", (await signup("DEW", "x").catch(() => "blocked")) === "blocked" && (await db.query("select count(*)::int n from auth.users")).rows[0].n === 3);
ok("ชื่อแปลกๆ สมัครไม่ได้", (await signup("<b>", "x").catch(() => "blocked")) === "blocked");
ok("เช็คชื่อว่างได้ก่อน login", val(await as(null, "select username_free('Dew')")) === false && val(await as(null, "select username_free('newbie')")) === true);

console.log("═══ 3. เจาะตรงๆ ═══");
for (const t of ["profiles", "backups", "friendships"])
  for (const [who, uid] of [["ไม่ login", null], ["login แล้ว", C]]) {
    const r = await as(uid, `select * from public.${t}`);
    ok(`${who}: อ่านตาราง ${t} ไม่ได้`, /permission denied/.test(r.err ?? ""), JSON.stringify(r));
  }
ok("เขียนตารางตรงๆ ไม่ได้", /permission denied/.test((await as(C, "update public.profiles set display_name='hack'")).err ?? ""));
for (const f of ["my_profile()", "load_backup()", "save_backup('x',0)", "publish_stats('{}')", "list_friends()", "request_friend('dew')", `accept_friend('${A}')`, `remove_friend('${A}')`, "delete_account()"])
  ok(`ไม่ login เรียก ${f.split("(")[0]} ไม่ได้`, /permission denied/.test((await as(null, `select ${f}`)).err ?? ""));

console.log("═══ 4. สำรองข้อมูล ═══");
ok("ครั้งแรกได้ rev 1", val(await as(A, "select save_backup('a1',0)")) === 1);
ok("rev ตรง เขียนได้", val(await as(A, "select save_backup('a2',1)")) === 2);
ok("rev เก่า เขียนทับไม่ได้", val(await as(A, "select save_backup('old',1)")) === null && val(await as(A, "select save_backup('old',0)")) === null);
ok("อ่านของตัวเองได้", (await as(A, "select * from load_backup()")).rows[0].data === "a2");
ok("คนอื่นไม่เห็น", (await as(B, "select * from load_backup()")).rows.length === 0);
ok("ก้อนใหญ่เกิน 2 MB ไม่รับ", /check constraint/.test((await as(B, "select save_backup(repeat('x', 2000001),0)")).err ?? ""));

console.log("═══ 5. เพื่อน ═══");
await as(A, `select publish_stats('{"rank":"B"}')`); await as(B, `select publish_stats('{"rank":"C"}')`);
ok("ไม่มีชื่อนี้ / ชื่อตัวเอง", val(await as(A, "select request_friend('nobody')")) === "not_found" && val(await as(A, "select request_friend('arty_1')")) === "self");
ok("ส่งคำขอ (พิมพ์ใหญ่ เว้นวรรคได้)", val(await as(A, "select request_friend(' DEW ')")) === "sent");
ok("ส่งซ้ำไม่ซ้อน", val(await as(A, "select request_friend('dew')")) === "exists");
let fa = (await as(A, "select * from list_friends()")).rows[0], fb = (await as(B, "select * from list_friends()")).rows[0];
ok("ยังไม่รับ = เห็นแค่ชื่อ ทั้งสองฝั่ง", fa.state === "sent" && fb.state === "received" && fa.stats === null && fb.stats === null);
await as(A, `select accept_friend('${B}')`);
ok("คนส่งรับคำขอแทนอีกฝ่ายไม่ได้", (await as(A, "select * from list_friends()")).rows[0].state === "sent");
await as(C, `select accept_friend('${A}')`); await as(C, `select remove_friend('${A}')`);
ok("คนนอกยุ่งกับคำขอของคู่อื่นไม่ได้", (await as(B, "select * from list_friends()")).rows.length === 1 && (await as(C, "select * from list_friends()")).rows.length === 0);
await as(B, `select accept_friend('${A}')`);
fa = (await as(A, "select * from list_friends()")).rows[0]; fb = (await as(B, "select * from list_friends()")).rows[0];
ok("รับแล้วเห็นกันทั้งคู่", fa.state === "friend" && fa.stats.rank === "C" && fb.stats.rank === "B");
await as(A, `select remove_friend('${B}')`);
ok("ลบเพื่อนแล้วหายทั้งสองฝั่ง", !(await as(A, "select * from list_friends()")).rows.length && !(await as(B, "select * from list_friends()")).rows.length);
await as(B, "select request_friend('arty_1')");
ok("ต่างคนต่างขอ = เป็นเพื่อนทันที", val(await as(A, "select request_friend('dew')")) === "accepted");
ok("สถิติก้อนใหญ่เกินไม่รับ", /too large/.test((await as(C, `select publish_stats(jsonb_build_object('x', repeat('y', 5000)))`)).err ?? ""));

console.log("═══ 6. ลบบัญชี ═══");
await as(A, "select delete_account()");
const left = (await db.query("select (select count(*) from auth.users)::int u,(select count(*) from profiles)::int p,(select count(*) from backups)::int b,(select count(*) from friendships)::int f")).rows[0];
ok("ลบเฉพาะของตัวเอง และลบครบทุกตาราง", left.u === 2 && left.p === 2 && left.b === 0 && left.f === 0, JSON.stringify(left));

console.log(`\n${fail ? "❌" : "✅"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
