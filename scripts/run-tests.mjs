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

const run = promisify(execFile);

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "..");
const ESBUILD = path.join(ROOT, "node_modules", "esbuild", "bin", "esbuild");

const files = fs.readdirSync(path.join(ROOT, "scripts")).filter((f) => /^test-.*\.mjs$/.test(f)).sort();

let totalPass = 0;
let totalFail = 0;
const failed = [];

// รันพร้อมกันตามจำนวนคอร์ — แต่ละไฟล์มี bundle ชั่วคราวของตัวเอง จึงไม่เขียนทับกัน
async function one(f) {
  const tmp = path.join(ROOT, `.test-${f.replace(/\W/g, "_")}.mjs`);
  const opt = { cwd: ROOT, encoding: "utf8", maxBuffer: 16 << 20 };
  try {
    try {
      await run(process.execPath, [ESBUILD, path.join(ROOT, "scripts", f), "--bundle", "--platform=node", "--format=esm", "--external:@electric-sql/pglite", `--outfile=${tmp}`, "--log-level=error"], opt);
    } catch (e) {
      return { f, bundleError: String(e.stderr || e.message).slice(0, 400) };
    }
    try {
      return { f, out: (await run(process.execPath, [tmp], opt)).stdout, crashed: false };
    } catch (e) {
      return { f, out: String(e.stdout ?? "") + String(e.stderr ?? ""), crashed: true };
    }
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

// ไฟล์หนักเริ่มก่อน ไม่งั้นไฟล์ 45 วิไปเริ่มท้ายคิวแล้วทุกคนรอมันคนเดียว
const SLOW = ["test-existing.mjs", "test-reachmax.mjs", "test-logic.mjs", "test-keylog.mjs"];
const queue = [...SLOW.filter((f) => files.includes(f)), ...files.filter((f) => !SLOW.includes(f))];
const results = [];
await Promise.all(Array.from({ length: Math.min(8, Math.max(2, os.availableParallelism() - 2)) }, async () => { while (queue.length) results.push(await one(queue.shift())); }));
results.sort((a, b) => a.f.localeCompare(b.f));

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
