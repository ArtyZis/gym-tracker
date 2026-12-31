// Supabase จำลองบนเครื่อง — รัน supabase/schema.sql จริงบน PGlite ไว้ลองหน้าเพื่อนโดยไม่ต้องมีบัญชี
//   1) node scripts/_mock-cloud.mjs
//   2) สร้าง .env.development.local ใส่
//        VITE_SUPABASE_URL=http://localhost:5199
//        VITE_SUPABASE_KEY=local
//   3) npm run dev
//   อยากลองหน้าผู้ดูแล เติม --demo ท้ายข้อ 1
// ข้อมูลอยู่ในหน่วยความจำ ปิดแล้วหาย · รหัสผ่านไม่ได้เข้ารหัส ห้ามใช้จริง
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const db = await PGlite.create();
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, pw text, raw_user_meta_data jsonb, created_at timestamptz not null default now());
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
await db.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
const SCALAR = ["username_free", "save_backup", "publish_stats", "request_friend", "accept_friend", "remove_friend", "delete_account", "check_in", "clear_offer", "admin_overview", "admin_user", "admin_ban", "admin_rename", "admin_offer", "admin_plan", "send_feedback", "admin_feedback_done", "admin_feedback_delete"];
const access = new Map(), refresh = new Map();
const grant = (id) => {
  const a = crypto.randomUUID(), r = crypto.randomUUID();
  access.set(a, id); refresh.set(r, id);
  return { access_token: a, refresh_token: r, expires_in: 3600, user: { id } };
};
let queue = Promise.resolve();

async function handle(path, body, token) {
  if (path === "/auth/v1/signup") {
    if ((await db.query("select 1 from auth.users where email=$1", [body.email])).rows.length) return [422, { error_code: "user_already_exists" }];
    const { rows } = await db.query("insert into auth.users (email,pw,raw_user_meta_data) values ($1,$2,$3) returning id", [body.email, body.password, JSON.stringify(body.data)]);
    return [200, grant(rows[0].id)];
  }
  if (path === "/auth/v1/token?grant_type=password") {
    const { rows } = await db.query("select id from auth.users where email=$1 and pw=$2", [body.email, body.password]);
    return rows.length ? [200, grant(rows[0].id)] : [400, { error_code: "invalid_credentials" }];
  }
  if (path === "/auth/v1/token?grant_type=refresh_token") {
    const id = refresh.get(body.refresh_token); refresh.delete(body.refresh_token);
    return id ? [200, grant(id)] : [400, { error_code: "refresh_token_not_found" }];
  }
  if (path.startsWith("/auth/v1/logout")) { access.delete(token); return [204]; }
  const fn = /^\/rest\/v1\/rpc\/([a-z_]+)$/.exec(path)?.[1];
  if (!fn) return [404, {}];
  const uid = access.get(token);
  if (!uid && token) return [401, {}];
  const keys = Object.keys(body);
  await db.exec(`select set_config('test.uid','${uid ?? ""}',false); set role ${uid ? "authenticated" : "anon"}`);
  try {
    const { rows } = await db.query(`select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(",")})`, keys.map((k) => (typeof body[k] === "object" ? JSON.stringify(body[k]) : body[k])), { parsers: { 1082: (v) => v } }); // วันที่ต้องเป็น YYYY-MM-DD แบบ PostgREST
    if (!SCALAR.includes(fn)) return [200, rows];
    const v = Object.values(rows[0] ?? {})[0];
    return v === "" || v === undefined ? [204] : [200, v];
  } catch (e) {
    return [400, { message: e.message }];
  } finally {
    await db.exec("reset role");
  }
}

// --demo = มีผู้ดูแลกับผู้ใช้ตัวอย่างให้ลองหน้าผู้ดูแล (ชื่อสมมติทั้งหมด อยู่ในหน่วยความจำของเครื่องนี้)
if (process.argv.includes("--demo")) {
  const add = async (username, display_name, joined) =>
    (await db.query("insert into auth.users (email,pw,raw_user_meta_data,created_at) values ($1,'demo-only',$2, now() - make_interval(days => $3)) returning id", [`${username}@demo.test`, JSON.stringify({ username, display_name }), joined])).rows[0].id;
  await db.query("insert into admins values ($1)", [await add("demo_admin", "ผู้ดูแล", 90)]);
  const iso = (n) => new Date(Date.now() + 7 * 36e5 - n * 864e5).toISOString().slice(0, 10);
  const EX = [["Barbell Bench Press", "mon", 4, 5, 5, 60], ["Incline DB Press", "mon", 3, 8, 10, 20], ["Cable Lateral Raise", "mon", 4, 12, 15, 7.5], ["Barbell Deadlift", "wed", 4, 5, 5, 100], ["Lat Pulldown", "wed", 3, 8, 12, 50], ["Barbell Back Squat", "fri", 5, 5, 5, 80], ["Leg Press", "fri", 3, 10, 12, 120]];
  const code = Buffer.from(["1", "", "mon\tดัน\twed\tดึง\tfri\tขา", ...EX.map((e) => [e[0], e[1], 0, e[2], e[3], e[4], 2.5, "kg", "", ""].join("\t"))].join("\n")).toString("base64url");
  const every = (step, from, to) => Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
  for (const [u, name, joined, opened, trainEvery, os, plan] of [
    ["somchai_99", "สมชาย", 70, every(1, 0, 56).filter((n) => n % 4 !== 3), 2, "ios", "paid"],
    ["ploy_lift", "พลอย", 65, every(2, 0, 56), 2, "android", "trial"],
    ["bank_gym", "แบงค์", 60, [9, 4, ...every(2, 20, 56)], 3, "ios", "free"],
    ["mint", "มิ้นท์", 58, every(3, 25, 56), 3, "in-app", "expired"],
    ["newbie_01", "น้องใหม่", 4, [0, 1, 3], 1, "android", "trial"],
    ["just_look", "เปิดดูอย่างเดียว", 40, every(1, 0, 30), 0, "ios", "free"],
  ]) {
    const id = await add(u, name, joined);
    for (const n of opened) await db.query("insert into active_days values ($1, today_th() - $2::int)", [id, n]);
    const trained = trainEvery ? opened.filter((_, i) => i % trainEvery === 0) : [];
    const days = Object.fromEntries(trained.map((n) => [iso(n), 18]));
    const last = trained.length ? EX.map((e) => [e[0], iso(trained[0]), Array(e[2]).fill([e[5], e[3]])]) : [];
    await db.query("insert into reports (user_id, data) values ($1,$2)", [id, JSON.stringify({ v: 1, app: "5.3.0", os, installed: os === "ios", plan, program: code, last, days })]);
    if (u === "somchai_99") await db.query("insert into feedback (user_id,kind,body,info,at) values ($1,'bug',$2,$3, now() - interval '3 hours')", [id, "กดจับเวลาพักแล้วเสียงไม่ดังตอนล็อกจอ", JSON.stringify({ app: "5.7.0", os: "ios", installed: true, lang: "th" })]);
    await db.query("update profiles set stats=$2 where id=$1", [id, JSON.stringify({ last: trained.length ? iso(trained[0]) : null })]);
  }
}

http.createServer((req, res) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*, authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST" };
  if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
  let raw = "";
  req.on("data", (c) => (raw += c)).on("end", () => {
    queue = queue.then(async () => {
      const [code, out] = await handle(req.url, JSON.parse(raw || "{}"), req.headers.authorization?.slice(7)).catch((e) => [500, { message: e.message }]);
      console.log(code, req.url, code >= 400 ? JSON.stringify(out) : "");
      res.writeHead(code, { ...cors, "Content-Type": "application/json" }).end(out === undefined ? "" : JSON.stringify(out));
    });
  });
}).listen(5199, "127.0.0.1", () => console.log("mock cloud http://localhost:5199"));
