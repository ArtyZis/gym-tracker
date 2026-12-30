// รันเทสต์ทุกไฟล์ในทีเดียว — ตัวเดียวที่ต้องจำก่อน commit
//
//   node scripts/run-tests.mjs
//
// ทำไมต้องมี: เทสต์แต่ละไฟล์ต้อง bundle ด้วย esbuild ก่อน (Node ESM ไม่ resolve
// import แบบไม่มีนามสกุล) และบางไฟล์ต้องการ --define ที่ PowerShell กัดเครื่องหมาย
// คำพูดพังประจำ — เรียกผ่าน node ส่ง argv เป็น array ตรงๆ จึงไม่ต้องสู้กับ quoting

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { build } from "esbuild";

const run = promisify(execFile);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");

const files = fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => /^test-.*\.mjs$/.test(f)).sort();

let totalPass = 0;
let totalFail = 0;
const failed = [];

// bundle ทุกไฟล์ในคำสั่งเดียว — เดิมเปิด esbuild ใหม่ทีละไฟล์ เสียเวลาเปิดโปรแกรมมากกว่าเวลาเทสต์จริง
const outOf = (f) => path.join(ROOT, `.test-out-${f}`);
const bundle = (names) =>
  build({
    entryPoints: names.map((f) => path.join(ROOT, "scripts", f)),
    outdir: ROOT,
    entryNames: ".test-out-[name]",
    outExtension: { ".js": ".mjs" },
    bundle: true,
    platform: "node",
    format: "esm",
    external: ["@electric-sql/pglite"],
    logLevel: "silent",
  });
const broken = new Map();
await bundle(files).catch(async () => {
  // มีไฟล์พัง — ลองทีละไฟล์เพื่อบอกได้ว่าไฟล์ไหน และไฟล์อื่นยังได้รัน
  for (const f of files) await bundle([f]).catch((e) => broken.set(f, String(e.message).slice(0, 400)));
});

// รันพร้อมกันตามจำนวนคอร์
async function one({ f, shard }) {
  if (broken.has(f)) return { f, shard, bundleError: broken.get(f) };
  const t0 = Date.now();
  const opt = { cwd: ROOT, encoding: "utf8", maxBuffer: 16 << 20, env: shard === undefined ? process.env : { ...process.env, TEST_SHARD: String(shard) } };
  try {
    const { stdout } = await run(process.execPath, [outOf(f)], opt);
    return { f, shard, out: stdout, crashed: false, ms: Date.now() - t0 };
  } catch (e) {
    return { f, shard, ms: Date.now() - t0, out: String(e.stdout ?? "") + String(e.stderr ?? ""), crashed: true };
  }
}

// ไฟล์หนักเริ่มก่อน ไม่งั้นไฟล์ 45 วิไปเริ่มท้ายคิวแล้วทุกคนรอมันคนเดียว
const SLOW = ["test-existing.mjs", "test-reachmax.mjs", "test-logic.mjs", "test-keylog.mjs"];
// ไฟล์ที่แบ่งสถานการณ์ได้ แยกรันคนละโปรเซส — จำนวนต้องเท่ากับจำนวน runScenario ในไฟล์
const SHARDS = { "test-existing.mjs": 3 };
const jobs = (f) => (SHARDS[f] ? Array.from({ length: SHARDS[f] }, (_, shard) => ({ f, shard })) : [{ f }]);
const queue = [...SLOW.filter((f) => files.includes(f)), ...files.filter((f) => !SLOW.includes(f))].flatMap(jobs);
const results = [];
await Promise.all(Array.from({ length: Math.min(8, Math.max(2, os.availableParallelism() - 2)) }, async () => { while (queue.length) results.push(await one(queue.shift())); }));
for (const f of files) fs.rmSync(outOf(f), { force: true });
results.sort((a, b) => a.f.localeCompare(b.f));

if (process.argv.includes("--time"))
  for (const r of [...results].sort((a, b) => (b.ms ?? 0) - (a.ms ?? 0)).slice(0, 8)) console.log(`⏱  ${((r.ms ?? 0) / 1000).toFixed(1)} วิ  ${r.f}${r.shard === undefined ? "" : " #" + r.shard}`);

for (const { f, out = "", crashed, bundleError } of results) {
  const m = /ผ่าน (\d+) · ไม่ผ่าน (\d+)/.exec(out);
  if (bundleError) {
    console.log(`❌ ${f} — bundle ไม่ผ่าน\n${bundleError}`);
    totalFail++;
    failed.push(f);
  } else if (m) {
    // เทสต์ที่พิมพ์ "ไม่ผ่าน 0" แล้วล้มทีหลัง ต้องไม่ถูกนับว่าเขียว
    const fl = +m[2] || (crashed ? 1 : 0);
    totalPass += +m[1];
    totalFail += fl;
    console.log(`${fl === 0 ? "✅" : "❌"} ${f.padEnd(26)} ผ่าน ${m[1].padStart(3)} · ไม่ผ่าน ${fl}`);
    if (fl) {
      failed.push(f);
      out.split("\n").filter((l) => l.includes("❌")).forEach((l) => console.log("     " + l.trim()));
    }
  } else if (!crashed && /ALL LOGIC TESTS PASS/.test(out)) {
    console.log(`✅ ${f.padEnd(26)} ผ่านหมด`);
  } else {
    console.log(`❌ ${f.padEnd(26)} ${crashed ? "crash" : "ไม่เจอผลสรุป"}\n     ` + out.split("\n").slice(-6).join("\n     ").slice(0, 500));
    totalFail++;
    failed.push(f);
  }
}

console.log("─".repeat(52));
console.log(`${totalFail === 0 ? "✅" : "❌"} รวม ${files.length} ไฟล์ · ผ่าน ${totalPass} · ไม่ผ่าน ${totalFail}`);
if (failed.length) console.log("   ไฟล์ที่มีปัญหา: " + [...new Set(failed)].join(", "));
process.exit(totalFail === 0 ? 0 : 1);
