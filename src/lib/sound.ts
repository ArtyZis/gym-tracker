// เสียงของแอป — แผ่นเหล็กกระทบกัน กับปีกด้วง
// สังเคราะห์เองด้วย Web Audio ไม่มีไฟล์เสียง (bundle เล็ก ใช้ออฟไลน์ได้ ไม่ติดลิขสิทธิ์)
//
// ทุกเสียงต้องบอกอะไรบางอย่างโดยไม่ต้องมองจอ: เซตที่เท่าไหร่ · จบท่า · จบวัน · ใกล้หมดเวลาพัก
// กดเปลี่ยนหน้า/เปิดเมนูไม่มีเสียงโดยตั้งใจ — ดังทุกปุ่มแล้วคนจะปิดเสียงทั้งแอป

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let enabled = true; // ตั้งจาก settings ผ่าน setSoundEnabled

export function setSoundEnabled(on: boolean) {
  enabled = on;
}

// ต้องเรียกใน user-gesture ครั้งแรก (กดปุ่ม) ไม่งั้น iOS บล็อกเสียง
export function unlockAudio() {
  try {
    if (!ctx) {
      // ambient = เล่นทับเพลงที่เปิดฟังอยู่ ไม่ไปหยุดเพลงเขา (Safari เท่านั้นที่มีให้ตั้ง)
      const session = (navigator as { audioSession?: { type: string } }).audioSession;
      if (session) session.type = "ambient";
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (AC) ctx = new AC();
    }
    // iOS ใช้สถานะ "interrupted" หลังมีสายเข้า/ล็อกจอ ไม่ใช่ "suspended" จึงต้องเทียบกับ running
    if (ctx && ctx.state !== "running") void ctx.resume().catch(() => {});
  } catch {
    /* ไม่มีเสียงก็ทำงานต่อได้ */
  }
}

// ไม่มีตัวบีบเสียง (compressor) โดยตั้งใจ — มันกดเสียงกระทบสั้นๆ จนแทบไม่ได้ยิน คุมด้วยค่า gain แทน รวมกันแล้วต้องไม่เกิน 1
function env(c: AudioContext, t: number, dur: number, gain: number, attack = 0.004): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(c.destination);
  return g;
}

function tone(c: AudioContext, at: number, freq: number, dur: number, gain: number, type: OscillatorType = "sine", to?: number) {
  const t = c.currentTime + at;
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  o.connect(env(c, t, dur, gain));
  o.start(t);
  o.stop(t + dur + 0.02);
}

/** แผ่นเหล็กกระทบ: เสียงโลหะมีเสียงย่อยที่ไม่ลงตัวกัน ตัวสูงหายก่อน บวกเสียงกระแทกสั้นๆ ตอนชน */
function clank(c: AudioContext, at: number, base: number, gain: number, ring = 1) {
  for (const [ratio, vol, dur] of [
    [1, 1, 0.24],
    [1.51, 0.6, 0.17],
    [2.32, 0.45, 0.11],
    [3.17, 0.25, 0.07],
  ])
    tone(c, at, base * ratio, dur * ring, gain * vol);
  if (!noise) {
    noise = c.createBuffer(1, Math.ceil(c.sampleRate * 0.03), c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + at;
  const hit = c.createBufferSource();
  hit.buffer = noise;
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 2600;
  hit.connect(hp);
  hp.connect(env(c, t, 0.025, gain * 0.7, 0.001));
  hit.start(t);
}

/** ปีกด้วง: เสียงหึ่งที่สั่นเป็นจังหวะตามการกระพือ */
function wings(c: AudioContext, at: number, dur: number, gain: number) {
  const t = c.currentTime + at;
  const o = c.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(150, t);
  o.frequency.exponentialRampToValueAtTime(265, t + dur);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1500;
  const flap = c.createGain();
  flap.gain.value = 0.55;
  const lfo = c.createOscillator();
  lfo.frequency.value = 34;
  const depth = c.createGain();
  depth.gain.value = 0.45;
  lfo.connect(depth);
  depth.connect(flap.gain);
  o.connect(lp);
  lp.connect(flap);
  flap.connect(env(c, t, dur, gain, dur * 0.4));
  o.start(t);
  lfo.start(t);
  o.stop(t + dur + 0.02);
  lfo.stop(t + dur + 0.02);
}

/** เสียงจากการกด — ปลุกเสียงได้เพราะอยู่ในจังหวะที่ผู้ใช้แตะ */
function tapped(draw: (c: AudioContext) => void, always = false) {
  if (!enabled && !always) return;
  unlockAudio();
  try {
    if (ctx) draw(ctx);
  } catch {
    /* เสียงพังต้องไม่ทำให้บันทึกเซตพังตาม */
  }
}

/** เสียงที่ดังเองไม่ได้มาจากการกด — ถ้าเครื่องยังไม่ให้เล่นต้องทิ้ง ไม่งั้นจะค้างไปดังตอนแตะครั้งหน้า */
function selfPlayed(draw: (c: AudioContext) => void) {
  if (ctx?.state === "running") tapped(draw);
}

const SCALE = [0, 2, 4, 7, 9, 12]; // เพนทาโทนิก — ไล่ขึ้นกี่เซตก็ไม่เพี้ยน

/** ติ๊กเซต — แผ่นเหล็กเข้าบาร์ เซตหลังๆ เสียงสูงขึ้น (nth เริ่มที่ 0) */
export const playTick = (nth = 0) => tapped((c) => clank(c, 0, 587 * 2 ** (SCALE[Math.min(Math.max(0, nth), SCALE.length - 1)] / 12), 0.22));

/** เอาติ๊กออก — เสียงลง ให้รู้ว่าเผลอกดโดนเซตที่ทำไปแล้ว */
export const playUndo = () => tapped((c) => tone(c, 0, 420, 0.16, 0.3, "triangle", 250));

/** จบท่า — แผ่นคู่เข้าบาร์สองข้าง */
export const playExerciseDone = () =>
  tapped((c) => {
    clank(c, 0, 659, 0.2);
    clank(c, 0.11, 988, 0.24, 1.5);
  });

/** สถิติใหม่ — เหล็กหนักลงพื้น แล้วไล่ขึ้น */
export const playPR = () =>
  tapped((c) => {
    clank(c, 0, 330, 0.24, 1.8);
    [659, 880, 1319].forEach((f, i) => tone(c, 0.12 + i * 0.09, f, i === 2 ? 0.5 : 0.16, 0.18, "triangle"));
    clank(c, 0.3, 1319, 0.08, 2);
  });

/** จบวัน — ด้วงกางปีกบิน */
export const playDayDone = () =>
  tapped((c) => {
    wings(c, 0, 0.6, 0.3);
    [523, 659, 784, 1047].forEach((f, i) => tone(c, 0.22 + i * 0.1, f, i === 3 ? 0.58 : 0.28, 0.26, "triangle"));
  });

/** เสียงประจำแอป — แผ่นเข้าบาร์แล้วก้องเป็นคอร์ด ดังตอนฉากเปิดเสมอ ได้ยินแล้วรู้ว่าเข้าแอปแล้ว */
function chime(c: AudioContext, at: number) {
  clank(c, at, 523, 0.17, 2);
  [392, 523, 784].forEach((f, i) => tone(c, at + i * 0.03, f, 0.54, 0.15, "triangle"));
}

/** ด้วงขึ้นมาตั้งท่าใต้บาร์ (หน้าเปิดตัวครั้งแรก) */
export const playLand = () =>
  selfPlayed((c) => {
    tone(c, 0, 150, 0.3, 0.5, "triangle", 62);
    clank(c, 0.02, 247, 0.12, 1.6);
  });

/** แผ่นเข้าบาร์ทีละคู่ในหน้าเปิดตัว — คู่หลังสูงขึ้น */
export const playPlate = (nth: number) =>
  selfPlayed((c) => {
    const f = [392, 494, 587][Math.min(nth, 2)];
    clank(c, 0, f, 0.26, 1.5);
    tone(c, 0, f / 4, 0.18, 0.3, "triangle");
  });

/** กดเข้าแอปจากหน้าเปิดตัว — ฉากปีกเปิด */
export const playWings = () =>
  tapped((c) => {
    wings(c, 0, 0.5, 0.3);
    chime(c, 0.32);
  });

/** แตะด้วงบนหัวแอป — กระพือปีกสั้นๆ */
export const playFlutter = () => tapped((c) => wings(c, 0, 0.4, 0.26));

/** ด้วงพูด — เสียงจิ๊บๆ แบบด้วงจริงถูปีก จังหวะกับสูงต่ำมาจากตัวหนังสือ แต่ละประโยคจึงฟังไม่เหมือนกัน */
export const playTalk = (text: string) =>
  tapped((c) => {
    const n = Math.min(7, Math.max(3, Math.round(text.length / 6)));
    let at = 0;
    for (let i = 0; i < n; i++) {
      const code = text.charCodeAt(Math.floor((i * text.length) / n));
      const f = 440 * 2 ** (SCALE[code % SCALE.length] / 12);
      // พยางค์ท้ายลากยาวและเสียงขึ้น ฟังเป็นจบประโยค
      const end = i === n - 1;
      const dur = end ? 0.16 : 0.08;
      tone(c, at, f, dur, 0.34, "triangle", f * (end ? 1.35 : 0.86));
      tone(c, at, f * 2, dur * 0.7, 0.1, "square", f * (end ? 2.6 : 1.8));
      at += code % 3 === 0 ? 0.105 : 0.08;
    }
  });

const SPLASH_OPENS = 0.56; // ฉากแยกหลังด้วงเริ่มกางปีก (วินาที) ต้องตรงกับเวลาใน Splash.tsx
const SPLASH_WAIT = 350; // เครื่องปลุกระบบเสียงช้ากว่านี้ภาพผ่านไปแล้ว ไม่ต้องเล่น
let splashDue = false;

/** ด้วงกางปีกตอนเปิดแอป — iPhone ไม่ให้เว็บมีเสียงก่อนแตะจอ จึงได้ยินเฉพาะเครื่องที่อนุญาต */
export function playSplash() {
  if (!enabled) return;
  unlockAudio();
  splashDue = true;
  const from = Date.now();
  const play = () => {
    const late = Date.now() - from;
    if (!splashDue || late > SPLASH_WAIT) return;
    splashDue = false;
    const left = SPLASH_OPENS - late / 1000;
    selfPlayed((c) => {
      tone(c, 0, 130, 0.2, 0.3, "triangle", 70);
      wings(c, 0, left, 0.28);
      chime(c, left);
    });
  };
  if (ctx?.state === "running") play();
  else void ctx?.resume().then(play).catch(() => {});
}

/** แตะข้ามฉากเปิดแอป — ถ้ายังไม่ได้ดังเพราะเครื่องรอให้แตะก่อน ก็ดังตอนนี้เลย */
export function playSplashTap() {
  if (!splashDue) return;
  splashDue = false;
  tapped((c) => chime(c, 0));
}

/** เครื่องยอมให้มีเสียงแล้วหรือยัง */
export const audioRunning = () => ctx?.state === "running";

/** 3 2 1 ก่อนหมดเวลาพัก — เตรียมตัวได้โดยไม่ต้องจ้องจอ */
export const playRestCount = () => selfPlayed((c) => tone(c, 0, 587, 0.12, 0.4, "triangle"));

/** พักครบ — ดังแม้ปิดเสียงอื่น เพราะเป็นการแจ้งเตือน ไม่ใช่ลูกเล่น */
export const playRestDone = () =>
  tapped((c) => {
    tone(c, 0, 880, 0.16, 0.32, "triangle");
    tone(c, 0.13, 1320, 0.5, 0.34, "triangle");
    clank(c, 0.13, 880, 0.12, 1.6);
  }, true);
