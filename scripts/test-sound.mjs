// เสียง — ฟังแทนคนไม่ได้ แต่เช็กได้ว่าดังตอนที่ควรดัง และไม่ดังตอนที่ไม่ควร
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { if (c) { pass++; console.log("  ✅ " + n); } else { fail++; console.log("  ❌ " + n + " — " + x); } };
let made = [], state = "running", blocked = false, boom = false;
const param = () => ({ value: 0, peak: 0, setValueAtTime(v) { this.first ??= v; }, exponentialRampToValueAtTime(v) { if (!(v > 0)) throw new RangeError("ต้องมากกว่า 0"); this.peak = Math.max(this.peak, v); } });
const node = (kind, x = {}) => ({ kind, connect() {}, ...x });
class AC {
  currentTime = 0; sampleRate = 8000; destination = node("dest");
  get state() { return state; }
  async resume() { if (blocked) return new Promise(() => {}); state = "running"; }
  createGain() { return node("gain", { gain: param() }); }
  createBiquadFilter() { return node("filter", { frequency: param() }); }
  createBuffer(_c, n) { return { getChannelData: () => new Float32Array(n) }; }
  createOscillator() { if (boom) throw new Error("boom"); const o = node("osc", { frequency: param(), start(t) { this.at = t; made.push(this); }, stop(t) { this.end = t; } }); return o; }
  createBufferSource() { return node("src", { start(t) { this.at = t; made.push(this); } }); }
}
globalThis.window = { AudioContext: AC, setTimeout: (fn) => fn() };
const s = await import("../src/lib/sound");
const run = (fn) => { made = []; fn(); return made; };
const freq = (list) => list.find((m) => m.kind === "osc")?.frequency.first ?? 0;

blocked = true; state = "suspended";
ok("เครื่องยังไม่ให้เล่น เปิดแอปแล้วไม่มีเสียงค้างรอดังทีหลัง", run(s.playSplash).length === 0);
ok("นับถอยหลังก็ไม่ค้าง", run(s.playRestCount).length === 0);
blocked = false;
ok("แตะครั้งแรกปลุกเสียงได้", run(() => s.playTick(0)).length > 0 && state === "running");
state = "interrupted";
ok("หลังมีสายเข้า (iOS) แตะแล้วเสียงกลับมา", run(() => s.playTick(0)).length > 0 && state === "running");
ok("เซตหลังเสียงสูงกว่าเซตแรก", freq(run(() => s.playTick(2))) > freq(run(() => s.playTick(0))));
ok("เล่น 30 เซตเสียงไม่แหลมเกิน", freq(run(() => s.playTick(29))) < 1300);

const all = ["playTick", "playUndo", "playExerciseDone", "playPR", "playDayDone", "playWings", "playSplash", "playRestCount", "playRestDone"];
for (const n of all) {
  const m = run(() => s[n]());
  const end = Math.max(...m.map((x) => x.end ?? x.at));
  ok(`${n} มีเสียงและไม่ยาวเกิน 1.2 วินาที`, m.length > 0 && end <= 1.2, `${m.length} ${end}`);
}
ok("เสียงแต่ละเหตุการณ์แยกออกจากกัน", new Set(["playUndo", "playExerciseDone", "playPR", "playDayDone", "playRestDone"].map((n) => run(() => s[n]()).map((m) => m.at + ":" + (m.frequency?.first ?? "")).join())).size === 5);

s.setSoundEnabled(false);
ok("ปิดเสียงแล้วเงียบทุกอย่าง", all.filter((n) => n !== "playRestDone").every((n) => run(() => s[n]()).length === 0));
ok("ยกเว้นพักครบยังเตือน", run(s.playRestDone).length > 0);
s.setSoundEnabled(true);
boom = true;
let threw = false;
try { s.playPR(); s.playTick(1); } catch { threw = true; }
ok("ระบบเสียงพัง การติ๊กเซตไม่พังตาม", !threw);

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
