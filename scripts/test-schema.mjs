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
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb, created_at timestamptz not null default now());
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
for (const t of ["profiles", "backups", "friendships", "admins", "active_days", "reports", "offers", "admin_log", "feedback", "plans"])
  for (const [who, uid] of [["ไม่ login", null], ["login แล้ว", C]]) {
    const r = await as(uid, `select * from public.${t}`);
    ok(`${who}: อ่านตาราง ${t} ไม่ได้`, /permission denied/.test(r.err ?? ""), JSON.stringify(r));
  }
ok("เขียนตารางตรงๆ ไม่ได้", /permission denied/.test((await as(C, "update public.profiles set display_name='hack'")).err ?? ""));
for (const f of ["my_profile()", "load_backup()", "save_backup('x',0)", "publish_stats('{}')", "list_friends()", "request_friend('dew')", `accept_friend('${A}')`, `remove_friend('${A}')`, "delete_account()", "check_in('{}')", "clear_offer()", "admin_overview()", "admin_users('','')"])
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

console.log("═══ 6. ผู้ดูแล ═══");
const ADM = await signup("boss", "ผู้ดูแล");
const ADMIN = ["admin_overview()", "admin_users('','')", `admin_user('${A}')`, `admin_ban('${A}',true,'x')`, `admin_rename('${A}','hacked','x')`, `admin_offer('${A}','x','x')`, `admin_plan('${C}','life',0)`, "admin_history()", "admin_feedback(false)", "admin_feedback_done(1,true)", "admin_feedback_delete(1)"];
for (const f of ADMIN) ok(`คนธรรมดาเรียก ${f.split("(")[0]} ไม่ได้`, /not admin/.test((await as(C, `select * from ${f}`)).err ?? ""));
for (const f of ["admin_rows()", "me()", "need_admin()", `is_admin('${A}')`]) ok(`ฟังก์ชันภายใน ${f.split("(")[0]} เรียกจากแอปไม่ได้`, /permission denied/.test((await as(C, `select * from ${f}`)).err ?? ""));
ok("ตั้งตัวเองเป็นผู้ดูแลไม่ได้", /permission denied/.test((await as(C, `insert into public.admins values ('${C}')`)).err ?? "") && (await as(C, "select * from my_profile()")).rows[0].admin === false);
await db.query("insert into public.admins values ($1)", [ADM]);
ok("ผู้ดูแลรู้ว่าตัวเองเป็นผู้ดูแล", (await as(ADM, "select * from my_profile()")).rows[0].admin === true);

// ย้อนวันสมัครและวันเปิดแอป แล้วดูว่าอ่านความสม่ำเสมอถูก
const days = async (uid, joined, ago) => {
  await db.query("update auth.users set created_at = now() - make_interval(days => $2) where id = $1", [uid, joined]);
  await db.query("delete from active_days where user_id=$1", [uid]);
  for (const n of ago) await db.query("insert into active_days values ($1, today_th() - $2::int)", [uid, n]);
};
const row = async (u) => (await as(ADM, "select * from admin_users($1,'')", [u])).rows[0];
await as(A, `select check_in('{"v":1}')`); await as(A, `select check_in('{"v":2}')`);
ok("เปิดแอปหลายครั้งต่อวันนับวันเดียว รายงานเป็นของล่าสุด", (await db.query("select count(*)::int n from active_days where user_id=$1", [A])).rows[0].n === 1 && (await db.query("select data from reports where user_id=$1", [A])).rows[0].data.v === 2);
ok("เพิ่งสมัคร", (await row("arty_1")).status === "new");
await days(A, 60, [0, 2, 8, 9, 15, 40]);
const ra = await row("arty_1");
ok("เปิดทุกสัปดาห์ = สม่ำเสมอ", ra.status === "steady" && ra.days28 === 5, JSON.stringify(ra));
ok("แท่งรายสัปดาห์เรียงเก่าไปใหม่", JSON.stringify(ra.weeks) === "[0,0,1,0,0,1,2,2]", JSON.stringify(ra.weeks));
await days(B, 60, [10, 12, 30]);
ok("ไม่เปิดมา 10 วัน = เริ่มห่าง", (await row("dew")).status === "slipping");
await days(B, 60, [1]);
ok("เปิดแค่สัปดาห์เดียวในเดือน = เริ่มห่าง ไม่ใช่สม่ำเสมอ", (await row("dew")).status === "slipping");
await days(B, 60, [4, 9, 14, 17, 20, 24]);
ok("เปิดทุกสัปดาห์แต่น้อยลงครึ่งหนึ่ง = เริ่มห่าง", (await row("dew")).status === "slipping");
await days(B, 60, [15, 16, 22]);
ok("ไม่เปิดเกิน 2 สัปดาห์ = หายไป", (await row("dew")).status === "gone");
await db.query("insert into active_days values ($1, today_th() - 91)", [A]); await as(A, "select check_in('{}')");
ok("วันที่เกิน 90 วันถูกลบเอง", (await db.query("select count(*)::int n from active_days where user_id=$1 and day < today_th() - 90", [A])).rows[0].n === 0);
const ov = val(await as(ADM, "select admin_overview()"));
ok("ภาพรวมนับถูก และไม่นับผู้ดูแล", ov.total === 3 && ov.steady === 1 && ov.gone === 1 && ov.new === 1 && ov.week === 1, JSON.stringify(ov));
ok("กรองสถานะและค้นชื่อได้", (await as(ADM, "select * from admin_users('','gone')")).rows.length === 1 && (await as(ADM, "select * from admin_users('ใครไม่','')")).rows[0].username === "stranger");
await as(A, "select save_backup('SECRET',2)");
const one = val(await as(ADM, `select admin_user('${A}')`)); await as(ADM, `select admin_user('${A}')`);
ok("เปิดดูรายคนได้", one.username === "arty_1" && one.days.length === 6 && !!one.report, JSON.stringify(one).slice(0, 200));
ok("หน้าผู้ดูแลไม่ส่งข้อมูลสำรองดิบกับอีเมล", !/SECRET|x\.test/.test(JSON.stringify(one)));
ok("เปิดดูแล้วมีบันทึก เปิดซ้ำไม่รก", (await as(ADM, "select * from admin_history()")).rows.filter((x) => x.action === "view").length === 1);
ok("รายงานใหญ่เกินไม่รับ", /check constraint/.test((await as(C, "select check_in(jsonb_build_object('x', repeat('y', 81000)))")).err ?? ""));

ok("เปลี่ยนชื่อ: ซ้ำ/ผิดรูปแบบ/ได้", val(await as(ADM, `select admin_rename('${C}','dew','x')`)) === "taken" && val(await as(ADM, `select admin_rename('${C}','<b>','x')`)) === "bad" && val(await as(ADM, `select admin_rename('${C}','Nice_1','ชื่อใหม่')`)) === "ok" && (await as(C, "select * from my_profile()")).rows[0].username === "nice_1");
await as(ADM, `select admin_offer('${C}','CODE','ลองแบบนี้')`);
const off = (await as(C, "select * from my_profile()")).rows[0];
ok("ตารางที่ส่งให้ถึงเจ้าตัวคนเดียว", off.offer === "CODE" && off.offer_note === "ลองแบบนี้" && (await as(B, "select * from my_profile()")).rows[0].offer === null);
await as(C, "select clear_offer()");
ok("รับหรือปฏิเสธแล้วหาย", (await as(C, "select * from my_profile()")).rows[0].offer === null);

await as(ADM, `select admin_ban('${A}',true,'สแปม')`);
const ban = (await as(A, "select * from my_profile()")).rows[0];
ok("โดนแบนแล้วรู้เหตุผล", ban.banned === true && ban.ban_reason === "สแปม");
for (const f of ["save_backup('x',1)", "publish_stats('{}')", "list_friends()", "request_friend('dew')", `accept_friend('${B}')`, "check_in('{}')"]) ok(`โดนแบนแล้วใช้ ${f.split("(")[0]} ไม่ได้`, /banned/.test((await as(A, `select * from ${f}`)).err ?? ""));
ok("โดนแบนแล้วยังเอาข้อมูลตัวเองกลับได้", (await as(A, "select * from load_backup()")).rows[0].data === "SECRET");
ok("เพื่อนไม่เห็นคนโดนแบน และแอดไม่ได้", !(await as(B, "select * from list_friends()")).rows.length && val(await as(C, "select request_friend('arty_1')")) === "not_found");
ok("แบนผู้ดูแลไม่ได้", /cannot ban admin/.test((await as(ADM, `select admin_ban('${ADM}',true,'x')`)).err ?? ""));
await as(ADM, `select admin_ban('${A}',false,'')`);
ok("ปลดแบนแล้วกลับมาครบ เพื่อนยังอยู่", (await as(B, "select * from list_friends()")).rows.length === 1 && val(await as(A, "select save_backup('a3',3)")) === 4);

console.log("═══ 6.4 แพลน ═══");
const planOf = async (u) => { const { rows } = await db.query("select public.today_th() t"); const p = (await as(u, "select plan_on, plan_until::text from my_profile()")).rows[0]; return [p.plan_on, p.plan_until && Math.round((Date.parse(p.plan_until) - Date.parse(new Date(rows[0].t).toLocaleDateString("sv", { timeZone: "UTC" }))) / 864e5)]; };
const give = (action, n = 0, u = C) => as(ADM, "select admin_plan($1,$2,$3)", [u, action, n]);
const is = async (n, want, u = C) => { const got = await planOf(u); ok(n, JSON.stringify(got) === JSON.stringify(want), JSON.stringify(got)); };
await is("เริ่มต้นไม่มีแพลน", [false, null]);
await give("add", 30); await is("ให้ 30 วัน", [true, 30]);
await give("add", 90); await is("ให้เพิ่มแล้วต่อจากของเดิม ไม่ทับวันที่เหลือ", [true, 120]);
await is("คนอื่นไม่ได้ไปด้วย", [false, null], B);
await give("life"); await is("ให้ถาวร", [true, null]);
await give("add", 7); await is("เปลี่ยนถาวรเป็นมีวันหมด นับจากวันนี้", [true, 7]);
await db.query("update public.plans set until = public.today_th() where user_id=$1", [C]); await is("วันสุดท้ายยังใช้ได้", [true, 0]);
await db.query("update public.plans set until = public.today_th() - 5 where user_id=$1", [C]); await is("เลยวันแล้วใช้ไม่ได้", [false, -5]);
await give("add", 10); await is("หมดไปแล้วให้ใหม่ นับจากวันนี้", [true, 10]);
ok("หน้าผู้ดูแลเห็นแพลนตรงกัน", await (async () => { const x = val(await as(ADM, `select admin_user('${C}')`)); return x.plan_on === true && /^\d{4}-\d{2}-\d{2}$/.test(x.plan_until); })());
await give("off"); await is("ยกเลิกแล้วหายทันที", [false, null]);
let badPlan = 0;
for (const [a, n] of [["add", 0], ["add", -5], ["add", 99999], ["add", null], ["x", 5], [null, 5]]) badPlan += /bad (days|action)/.test((await give(a, n)).err ?? "") ? 1 : 0;
ok("จำนวนวันหรือคำสั่งมั่วไม่รับ และไม่มีแพลนหลุดออกไป", badPlan === 6 && (await planOf(C))[0] === false, badPlan);
ok("ลงบันทึกทุกครั้งที่ให้หรือยกเลิก", (await as(ADM, "select * from admin_history()")).rows.filter((x) => x.action.startsWith("plan_")).length === 6);
await give("add", 30, A);

console.log("═══ 6.5 ข้อความจากผู้ใช้ ═══");
const say = (u, body, kind = "bug", contact = "", info = "{}") => as(u, "select send_feedback($1,$2,$3,$4)", [kind, body, contact, info]);
ok("ส่งได้ทั้งมีบัญชีและไม่มี", val(await say(A, " เสียงไม่ดัง ", "bug", " line: a ", '{"app":"5.7.0"}')) === "ok" && val(await say(null, "สมัครไม่ได้")) === "ok");
const box = (await as(ADM, "select * from admin_feedback(false)")).rows;
ok("ผู้ดูแลเห็นครบ รู้ว่าใครส่ง", box.length === 2 && box[1].username === "arty_1" && box[1].body === "เสียงไม่ดัง" && box[1].contact === "line: a" && box[1].info.app === "5.7.0" && box[0].user_id === null, JSON.stringify(box));
let refused = 0;
for (const a of [["   "], ["x".repeat(1001)], ["x", "spam"], ["x", "bug", "y".repeat(101)], ["x", "bug", "", JSON.stringify({ a: "z".repeat(600) })]]) refused += /check constraint/.test((await say(A, ...a)).err ?? "") ? 1 : 0;
ok("ข้อความว่าง / ยาวเกิน / ชนิดมั่ว / ข้อมูลเครื่องก้อนใหญ่ ไม่รับ", refused === 5, refused);
await as(ADM, `select admin_feedback_done(${box[1].id}, true)`);
ok("จัดการแล้วย้ายไปอีกกอง ย้ายกลับได้", (await as(ADM, "select * from admin_feedback(false)")).rows.length === 1 && (await as(ADM, "select * from admin_feedback(true)")).rows[0].id === box[1].id && !(await as(ADM, `select admin_feedback_done(${box[1].id}, false)`)).err && (await as(ADM, "select * from admin_feedback(false)")).rows.length === 2);
for (let i = 0; i < 45; i++) await say(null, "spam");
ok("ไม่ login ส่งรัวโดนเพดานรวม", val(await say(null, "spam")) === "too_many" && (await db.query("select count(*)::int n from public.feedback where user_id is null")).rows[0].n === 40);
ok("แต่คนมีบัญชียังส่งได้", val(await say(A, "ยังส่งได้")) === "ok");
for (let i = 0; i < 12; i++) await say(C, "รัว");
ok("คนมีบัญชีได้วันละ 10", (await db.query("select count(*)::int n from public.feedback where user_id=$1", [C])).rows[0].n === 10);
await as(ADM, `select admin_ban('${C}',true,'รัว')`);
ok("คนโดนแบนส่งในชื่อตัวเองไม่ได้", /banned/.test((await say(C, "x")).err ?? "")); await as(ADM, `select admin_ban('${C}',false,'')`);
await as(ADM, `select admin_feedback_delete(${box[0].id})`);
ok("ลบแล้วหาย", !(await db.query("select 1 from public.feedback where id=$1", [box[0].id])).rows.length);

await db.query("delete from public.admins where user_id=$1", [ADM]);
ok("ถอนสิทธิ์แล้วใช้ไม่ได้ทันที", /not admin/.test((await as(ADM, "select admin_overview()")).err ?? ""));
await db.query("delete from auth.users where id=$1", [ADM]);

console.log("═══ 7. ลบบัญชี ═══");
await as(A, "select delete_account()");
const left = (await db.query("select (select count(*) from auth.users)::int u,(select count(*) from profiles)::int p,(select count(*) from backups)::int b,(select count(*) from friendships)::int f,(select count(*) from plans)::int pl,(select count(*) from active_days where user_id=$1)::int+(select count(*) from reports where user_id=$1)::int+(select count(*) from admin_log where target=$1)::int+(select count(*) from feedback where user_id=$1)::int x", [A])).rows[0];
ok("ลบเฉพาะของตัวเอง และลบครบทุกตาราง", left.u === 2 && left.p === 2 && left.b === 0 && left.f === 0 && left.pl === 0 && left.x === 0, JSON.stringify(left));

console.log(`\n${fail ? "❌" : "✅"} ผ่าน ${pass} · ไม่ผ่าน ${fail}`);
process.exit(fail ? 1 : 0);
