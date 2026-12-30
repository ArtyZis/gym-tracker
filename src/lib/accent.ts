// สีธีม (accent) — เก็บเป็น hex ใน settings.accent แล้ว set ลง --acc ที่ :root
// ไม่ตั้ง = ส้มถ่านไฟ ซึ่งเป็นสีประจำแบรนด์ RANKFORGE
export const DEFAULT_ACCENT = "#ff7a1a";

import { t } from "./i18n";

export interface AccentOption {
  color: string;
  /** ฟังก์ชันเพราะต้องอ่านภาษา ณ ตอนเรียก ไม่ใช่ตอนโหลดโมดูล */
  label: () => string;
  /** สตรีคสูงสุดที่ต้องเคยทำได้ถึงจะเลือกสีนี้ได้ · 0 = เปิดตั้งแต่แรก */
  unlockStreak: number;
}

// ทุกสีเป็นโลหะหรือความร้อน จะเลือกอันไหนก็ยังดูเป็นโรงตีเหล็ก
//
// สีที่ล็อกเป็นรางวัลของคนฝึกต่อเนื่อง — ล็อกแค่ของประดับ ไม่ล็อกของที่ต้องใช้ทำงาน
export const ACCENTS: AccentOption[] = [
  { color: "#ff7a1a", label: () => t("ถ่านไฟ", "Ember"), unlockStreak: 0 },
  { color: "#8fb3cc", label: () => t("เหล็กกล้า", "Steel"), unlockStreak: 0 },
  { color: "#d9946a", label: () => t("ทองแดง", "Copper"), unlockStreak: 7 },
  { color: "#74b89c", label: () => t("สนิมเขียว", "Patina"), unlockStreak: 20 },
  { color: "#e6b93f", label: () => t("ทอง", "Gold"), unlockStreak: 40 },
  { color: "#f2594a", label: () => t("แดงเพลิง", "Cherry red"), unlockStreak: 75 },
];

// สีของธีมเก่า -> ช่องเดียวกันในธีมใหม่ คนที่ปลดล็อกไว้แล้วต้องไม่เสียสิ่งที่ปลดมา
const LEGACY: Record<string, string> = {
  "#8b6bff": ACCENTS[0].color,
  "#3f8dff": ACCENTS[1].color,
  "#4fd8ff": ACCENTS[2].color,
  "#5fe6b0": ACCENTS[3].color,
  "#ffb454": ACCENTS[4].color,
  "#ff5c7a": ACCENTS[5].color,
};

/**
 * เลือกสีนี้ได้ไหม — ใช้ "สตรีคสูงสุดที่เคยทำได้" ไม่ใช่สตรีคปัจจุบัน
 * ไม่งั้นขาดวันเดียวธีมทั้งแอปเปลี่ยนเองโดยผู้ใช้ไม่ได้สั่ง
 */
export const accentUnlocked = (opt: AccentOption, bestStreak: number, locked: boolean): boolean =>
  !locked || opt.unlockStreak === 0 || bestStreak >= opt.unlockStreak;

/** ค่าที่ปลอดภัยเสมอ — ค่าแปลก/ไม่ตั้ง = สีแบรนด์ · สีธีมเก่าแปลงให้ */
export function resolveAccent(a?: string): string {
  if (!a || !/^#[0-9a-fA-F]{6}$/.test(a)) return DEFAULT_ACCENT;
  return LEGACY[a.toLowerCase()] ?? a;
}
