// สีธีม (accent) — เก็บเป็น hex ใน settings.accent แล้ว set ลง --acc ที่ :root
// ไม่ตั้ง = เขียวมะนาว สีประจำแบรนด์ DYNAST
export const DEFAULT_ACCENT = "#d8ff3e";

import { t } from "./i18n";

export interface AccentOption {
  color: string;
  /** ฟังก์ชันเพราะต้องอ่านภาษา ณ ตอนเรียก ไม่ใช่ตอนโหลดโมดูล */
  label: () => string;
  /** สตรีคสูงสุดที่ต้องเคยทำได้ถึงจะเลือกสีนี้ได้ · 0 = เปิดตั้งแต่แรก */
  unlockStreak: number;
}

// ตั้งชื่อตามสีเปลือกแมลงปีกแข็งจริง
//
// สีที่ล็อกเป็นรางวัลของคนฝึกต่อเนื่อง — ล็อกแค่ของประดับ ไม่ล็อกของที่ต้องใช้ทำงาน
export const ACCENTS: AccentOption[] = [
  { color: "#d8ff3e", label: () => t("มะนาว", "Lime"), unlockStreak: 0 },
  { color: "#e9ede4", label: () => t("งาช้าง", "Ivory"), unlockStreak: 0 },
  { color: "#5ee6d0", label: () => t("ปีกแมลงทับ", "Jewel"), unlockStreak: 7 },
  { color: "#ff9d5c", label: () => t("ทองแดง", "Copper"), unlockStreak: 20 },
  { color: "#ffd23f", label: () => t("ทอง", "Gold"), unlockStreak: 40 },
  { color: "#ff6b57", label: () => t("เต่าทอง", "Ladybird"), unlockStreak: 75 },
];

// สีของธีมเก่าทั้งหมดกลับเป็นสีแบรนด์ ไม่งั้นคนเดิมเปิดแอปมาเจอแบรนด์ใหม่ในสีเก่า
// สิทธิ์ที่ปลดล็อกไว้ไม่หาย เพราะคิดจากสตรีคสูงสุด เข้าไปเลือกสีใหม่ได้ทันที
const LEGACY = new Set(["#8b6bff", "#3f8dff", "#4fd8ff", "#5fe6b0", "#ffb454", "#ff5c7a"]);

/**
 * เลือกสีนี้ได้ไหม — ใช้ "สตรีคสูงสุดที่เคยทำได้" ไม่ใช่สตรีคปัจจุบัน
 * ไม่งั้นขาดวันเดียวธีมทั้งแอปเปลี่ยนเองโดยผู้ใช้ไม่ได้สั่ง
 */
export const accentUnlocked = (opt: AccentOption, bestStreak: number, locked: boolean): boolean =>
  !locked || opt.unlockStreak === 0 || bestStreak >= opt.unlockStreak;

/** ค่าที่ปลอดภัยเสมอ — ค่าแปลก/ไม่ตั้ง = สีแบรนด์ · สีธีมเก่ากลับเป็นสีแบรนด์ */
export function resolveAccent(a?: string): string {
  if (!a || !/^#[0-9a-fA-F]{6}$/.test(a)) return DEFAULT_ACCENT;
  return LEGACY.has(a.toLowerCase()) ? DEFAULT_ACCENT : a;
}
