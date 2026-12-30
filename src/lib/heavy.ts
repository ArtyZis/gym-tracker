// เทียบน้ำหนักที่ยกรวมกับของจริง — "2,400 kg" อ่านแล้วเฉยๆ แต่ "รถกระบะ 1.3 คัน" จำได้และอยากเล่าต่อ
//
// น้ำหนักเป็นค่าประมาณของตัวทั่วไป ข้อความจึงขึ้นต้นด้วย "ราว" เสมอ

import { t } from "./i18n";

const THINGS: { kg: number; text: (n: number) => string }[] = [
  { kg: 110, text: (n) => t(`ราวมอเตอร์ไซค์ ${n} คัน`, `about ${n} motorbikes`) },
  { kg: 500, text: (n) => t(`ราวควาย ${n} ตัว`, `about ${n} water buffalo`) },
  { kg: 1900, text: (n) => t(`ราวรถกระบะ ${n} คัน`, `about ${n} pickup trucks`) },
  { kg: 4000, text: (n) => t(`ราวช้าง ${n} เชือก`, `about ${n} elephants`) },
  { kg: 11000, text: (n) => t(`ราวรถเมล์ ${n} คัน`, `about ${n} city buses`) },
];

/** ว่าง = ยังเบาเกินจะเทียบ */
export function heavyAs(kg: number): string {
  const x = [...THINGS].reverse().find((o) => kg >= o.kg);
  return x ? x.text(Math.round((kg / x.kg) * 10) / 10) : "";
}
