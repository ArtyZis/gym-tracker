// คำสั่งให้ AI ของผู้ใช้เองจัดตารางฝึกเป็นรูปแบบที่แอปอ่านได้
//
// ทำไมไม่ต่อ AI ในแอป: ต้องมีเซิร์ฟเวอร์และค่าใช้จ่ายต่อครั้ง ส่วนคนที่มีตารางจดไว้
// มักมี AI ในมืออยู่แล้ว ซึ่งอ่านรูปถ่ายสมุดจดได้ด้วย
//
// ตัวอย่างในคำสั่งต้องอ่านด้วย parseProgram ได้ครบทุกบรรทัด (test-aiformat คุมไว้)

import { t } from "./i18n";

export const AI_SITES = [
  { name: "ChatGPT", url: "https://chatgpt.com/" },
  { name: "Gemini", url: "https://gemini.google.com/app" },
  { name: "Claude", url: "https://claude.ai/new" },
];

export const formatExample = (): string =>
  t(
    `จันทร์ - อก
Bench Press 4x8
Incline Dumbbell Press 3x8-10
Push-up 3xAMRAP

พุธ - ขา
Squat 5x5 100kg
Plank 3x45s`,
    `Monday - Chest
Bench Press 4x8
Incline Dumbbell Press 3x8-10
Push-up 3xAMRAP

Wednesday - Legs
Squat 5x5 100kg
Plank 3x45s`,
  );

/** raw = ตารางที่ผู้ใช้วางไว้ในแอปแล้วแอปอ่านไม่ครบ ต่อท้ายให้เลยจะได้คัดลอกรอบเดียว */
export function aiPrompt(raw = ""): string {
  const head = t(
    `ช่วยจัดตารางฝึกเวทของฉันให้เป็นรูปแบบข้างล่าง ฉันจะเอาไปวางในแอป

ตัวอย่างรูปแบบ:
${formatExample()}

กติกา:
- ขึ้นต้นแต่ละวันด้วยชื่อวัน ถ้าฉันไม่ได้บอกวันให้ใช้ Day 1, Day 2 ไปเรื่อยๆ
- หนึ่งท่าต่อหนึ่งบรรทัด เขียนชื่อท่าแล้วตามด้วย เซตxครั้ง ถ้ามีน้ำหนักให้ต่อท้าย
- ใช้ชื่อท่าภาษาอังกฤษที่คนใช้กันทั่วไป
- จำนวนครั้งแต่ละเซตไม่เท่ากันให้เขียนเป็นช่วง เช่น 4x6-10 ทำจนหมดแรงใช้ AMRAP จับเวลาใช้วินาที เช่น 3x45s
- เครื่องที่ฉันจดเป็นจำนวนแผ่น ไม่ใช่กิโล ให้เขียนว่า plates เช่น Lat Pulldown 4x10 7 plates
- วันที่ฝึกเหมือนกันให้เขียนแยกครบทุกวัน
- ห้ามเพิ่ม ตัด หรือเปลี่ยนท่าของฉัน ถ้าตรงไหนไม่ชัดหรือไม่มีจำนวนเซต ให้ถามฉันก่อน
- คำตอบสุดท้ายขอเป็นกล่องโค้ดกล่องเดียว ไม่ต้องอธิบาย

ตารางของฉัน:`,
    `Please rewrite my workout program in the format below. I'll paste it into an app.

Format example:
${formatExample()}

Rules:
- Start each day with the day name. If I didn't give days, use Day 1, Day 2 and so on.
- One exercise per line: the name, then sets x reps. Add the weight at the end if there is one.
- Use common English exercise names.
- If reps differ between sets, write a range like 4x6-10. To failure is AMRAP. Timed sets use seconds, like 3x45s.
- If I logged a machine by plate number instead of kg, write plates, like Lat Pulldown 4x10 7 plates.
- If two days are the same, write both out in full.
- Don't add, remove or change my exercises. If something is unclear or has no set count, ask me first.
- Give the final answer as one code block with no explanation.

My program:`,
  );
  return `${head}\n${raw.trim()}`;
}
