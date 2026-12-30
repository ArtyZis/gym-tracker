// Supabase จำลองบนเครื่อง — รัน supabase/schema.sql จริงบน PGlite ไว้ลองหน้าเพื่อนโดยไม่ต้องมีบัญชี
//   1) node scripts/_mock-cloud.mjs
//   2) สร้าง .env.development.local ใส่
//        VITE_SUPABASE_URL=http://localhost:5199
//        VITE_SUPABASE_KEY=local
//   3) npm run dev
// ข้อมูลอยู่ในหน่วยความจำ ปิดแล้วหาย · รหัสผ่านไม่ได้เข้ารหัส ห้ามใช้จริง
import fs from "node:fs";
import http from "node:http";
import crypto from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

const db = await PGlite.create();
await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, pw text, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated; grant execute on function auth.uid() to anon, authenticated;`);
await db.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
const SCALAR = ["username_free", "save_backup", "publish_stats", "request_friend", "accept_friend", "remove_friend", "delete_account"];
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
  if (!uid && token !== "local") return [401, {}];
  const keys = Object.keys(body);
  await db.exec(`select set_config('test.uid','${uid ?? ""}',false); set role ${uid ? "authenticated" : "anon"}`);
  try {
    const { rows } = await db.query(`select * from public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(",")})`, keys.map((k) => (typeof body[k] === "object" ? JSON.stringify(body[k]) : body[k])));
    if (!SCALAR.includes(fn)) return [200, rows];
    const v = Object.values(rows[0] ?? {})[0];
    return v === "" || v === undefined ? [204] : [200, v];
  } catch (e) {
    return [400, { message: e.message }];
  } finally {
    await db.exec("reset role");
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
