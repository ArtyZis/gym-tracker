// ข้อความจากผู้ใช้ถึงผู้ดูแล — ส่งได้แม้ไม่มีบัญชี เพราะคนที่ติดปัญหาตอนสมัครคือคนที่ควรได้ยินที่สุด
//
// แนบแค่ของที่ใช้ไล่ปัญหา ห้ามแนบตาราง ประวัติ หรือข้อมูลร่างกาย หน้าส่งบอกผู้ใช้ไว้ตามนี้

import { detectPlatform, isInstalled } from "./install";
import { getLang } from "./i18n";

export type FeedbackKind = "bug" | "idea" | "other";
export const KINDS: FeedbackKind[] = ["bug", "idea", "other"];
export const MAX_BODY = 1000; // ตรงกับ check ใน schema.sql
export const MAX_CONTACT = 100;

export interface FeedbackInfo {
  app: string;
  os: string;
  installed: boolean;
  lang: string;
}

export const feedbackInfo = (): FeedbackInfo => ({
  app: typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "",
  os: detectPlatform(),
  installed: isInstalled(),
  lang: getLang(),
});

const str = (v: unknown): string => (typeof v === "string" ? v.slice(0, 20) : "");

/** ใครก็เรียก API ตรงๆ ได้ ข้อมูลเครื่องที่มากับข้อความจึงปลอมเป็นอะไรก็ได้ */
export function readInfo(raw: unknown): FeedbackInfo {
  const o = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return { app: str(o.app), os: str(o.os), installed: o.installed === true, lang: str(o.lang) };
}
