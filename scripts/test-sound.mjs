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
ok("เครื่องที่รอให้แตะก่อน แตะข้ามฉากแล้วได้ยินเลย", run(s.playSplashTap).length > 0);
ok("แตะซ้ำไม่ดังซ้อน", run(s.playSplashTap).length === 0);
// เครื่องที่ปลุกระบบเสียงช้า: ทันภาพต้องดัง ไม่ทันต้องทิ้ง
const wake = async (ms) => {
  state = "suspended";
  const real = Date.now, t0 = real();
  let go; const keep = AC.prototype.resume;
  AC.prototype.resume = () => new Promise((r) => { go = () => { state = "running"; r(); }; });
  made = []; Date.now = () => t0; s.playSplash();
  Date.now = () => t0 + ms; go(); await new Promise((r) => setImmediate(r));
  Date.now = real; AC.prototype.resume = keep;
  return made;
};
const onTime = await wake(0), slow = await wake(200);
ok("ปลุกเสียงช้าแต่ยังทันภาพ ต้องดัง", slow.length > 0);
ok("ดังช้าแล้วเสียงฉากเปิดยังตรงกับภาพ", Math.abs(Math.max(...onTime.map((m) => m.at)) - Math.max(...slow.map((m) => m.at)) - 0.2) < 0.001);
ok("ช้าจนฉากผ่านไปแล้ว ไม่ดังตามหลัง", (await wake(600)).length === 0);
state = "suspended";
ok("แตะครั้งแรกปลุกเสียงได้", run(() => s.playTick(0)).length > 0 && state === "running");
state = "interrupted";
ok("หลังมีสายเข้า (iOS) แตะแล้วเสียงกลับมา", run(() => s.playTick(0)).length > 0 && state === "running");
ok("หน้าเปิดตัว แผ่นคู่หลังเสียงสูงกว่าคู่แรก", freq(run(() => s.playPlate(2))) > freq(run(() => s.playPlate(0))));
ok("เซตหลังเสียงสูงกว่าเซตแรก", freq(run(() => s.playTick(2))) > freq(run(() => s.playTick(0))));
ok("เล่น 30 เซตเสียงไม่แหลมเกิน", freq(run(() => s.playTick(29))) < 1300);

const all = ["playTick", "playUndo", "playExerciseDone", "playPR", "playDayDone", "playWings", "playLand", "playPlate", "playSplash", "playFlutter", "playRestCount", "playRestDone"];
for (const n of all) {
  const m = run(() => s[n](0));
  const end = Math.max(...m.map((x) => x.end ?? x.at));
  ok(`${n} มีเสียงและไม่ยาวเกิน 1.2 วินาที`, m.length > 0 && end <= 1.2, `${m.length} ${end}`);
}
ok("เสียงแต่ละเหตุการณ์แยกออกจากกัน", new Set(["playUndo", "playExerciseDone", "playPR", "playDayDone", "playRestDone"].map((n) => run(() => s[n](0)).map((m) => m.at + ":" + (m.frequency?.first ?? "")).join())).size === 5);

const lines = ["อีก 20 เซต แบกไหวอยู่แล้ว", "ครบแล้ว วางบาร์ได้", "ด้วงกว่างแบกได้ราว 100 เท่าของตัวเอง", "หนึ่งแผ่นคือหนึ่งท่า ใส่ให้เต็มบาร์", "หายใจก่อนยก อย่าลืม"];
const said = lines.map((l) => run(() => s.playTalk(l)));
ok("ด้วงพูดแต่ละประโยคเสียงไม่เหมือนกัน", new Set(said.map((m) => m.map((x) => x.at + ":" + x.frequency.first).join())).size === lines.length);
ok("ด้วงพูดจบใน 1 วินาที", said.every((m) => m.length > 0 && Math.max(...m.map((x) => x.end)) <= 1));

s.setSoundEnabled(false);
ok("ปิดเสียงแล้วด้วงไม่พูดเสียงดัง", run(() => s.playTalk(lines[0])).length === 0);
ok("ปิดเสียงแล้วเงียบทุกอย่าง", all.filter((n) => n !== "playRestDone").every((n) => run(() => s[n](0)).length === 0));
ok("ยกเว้นพักครบยังเตือน", run(s.playRestDone).length > 0);
s.setSoundEnabled(true);
boom = true;
let threw = false;
try { s.playPR(); s.playTick(1); } catch { threw = true; }
ok("ระบบเสียงพัง การติ๊กเซตไม่พังตาม", !threw);

console.log(`\nผ่าน ${pass} · ไม่ผ่าน ${fail}`);
if (fail) process.exit(1);
