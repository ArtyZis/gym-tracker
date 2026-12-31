// คุยกับ Supabase ด้วย fetch ตรงๆ — ใช้แค่ login กับเรียกฟังก์ชันสิบตัว
// ไม่ต้องแบก supabase-js ทั้งก้อน (เคยถอดออกมาแล้วครั้งหนึ่งเพราะแอปหนัก)
// ฟังก์ชันฝั่งเซิร์ฟเวอร์อยู่ที่ supabase/schema.sql ต้องแก้คู่กัน

import type { FeedbackInfo, FeedbackKind } from "./feedback";
import { SUPABASE_KEY, SUPABASE_URL } from "./cloudConfig";

const KEY = "dynast_session_v1";

export interface Session {
  uid: string;
  access: string;
  refresh: string;
  /** epoch ms ที่ access หมดอายุ */
  exp: number;
}

export type CloudErrorCode = "offline" | "signed_out" | "bad_login" | "email_taken" | "weak_password" | "confirm_email" | "rate_limit" | "banned" | "server";
export class CloudError extends Error {
  constructor(public code: CloudErrorCode) {
    super(code);
  }
}

let session: Session | null | undefined;

export function getSession(): Session | null {
  if (session === undefined) {
    try {
      session = JSON.parse(localStorage.getItem(KEY) ?? "null");
    } catch {
      session = null;
    }
  }
  return session ?? null;
}

function setSession(s: Session | null): void {
  session = s;
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {
    /* เก็บไม่ได้ = ต้อง login ใหม่ครั้งหน้า */
  }
}

async function call(path: string, body: unknown, token?: string): Promise<{ ok: boolean; status: number; json: any }> {
  let res: Response;
  try {
    res = await fetch(SUPABASE_URL + path, {
      method: "POST",
      // คีย์แบบใหม่ (sb_publishable_) ไม่ใช่ JWT ห้ามใส่ใน Authorization — ช่องนั้นมีไว้ให้โทเคนของผู้ใช้เท่านั้น
      headers: { apikey: SUPABASE_KEY, ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new CloudError("offline");
  }
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* หน้า error ของพร็อกซี ไม่ใช่ JSON */
  }
  return { ok: res.ok, status: res.status, json };
}

function adopt(j: any): Session {
  const s = { uid: j.user.id, access: j.access_token, refresh: j.refresh_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  setSession(s);
  return s;
}

const authError = (r: { status: number; json: any }): CloudError => {
  const c = String(r.json?.error_code ?? r.json?.code ?? "");
  if (r.status === 429) return new CloudError("rate_limit");
  if (c === "email_not_confirmed") return new CloudError("confirm_email");
  if (c === "user_already_exists" || c === "email_exists") return new CloudError("email_taken");
  if (c === "weak_password") return new CloudError("weak_password");
  if (c === "invalid_credentials" || r.json?.error === "invalid_grant") return new CloudError("bad_login");
  return new CloudError("server");
};

export async function signUp(email: string, password: string, username: string, displayName: string): Promise<Session> {
  const r = await call("/auth/v1/signup", { email, password, data: { username: username.toLowerCase(), display_name: displayName } });
  if (!r.ok) throw authError(r);
  if (!r.json?.access_token) throw new CloudError("confirm_email"); // เปิดยืนยันอีเมลไว้ที่ Supabase
  return adopt(r.json);
}

export async function signIn(email: string, password: string): Promise<Session> {
  const r = await call("/auth/v1/token?grant_type=password", { email, password });
  if (!r.ok) throw authError(r);
  return adopt(r.json);
}

export async function signOut(): Promise<void> {
  const s = getSession();
  setSession(null);
  if (s) await call("/auth/v1/logout?scope=local", {}, s.access).catch(() => {});
}

// refresh token ใช้ได้ครั้งเดียว — หลายคำขอพร้อมกันต้องรอใบเดียวกัน ไม่งั้นใบที่สองถูกปฏิเสธแล้วหลุด login
let refreshing: Promise<Session> | null = null;
function refresh(old: Session): Promise<Session> {
  refreshing ??= (async () => {
    const r = await call("/auth/v1/token?grant_type=refresh_token", { refresh_token: old.refresh });
    if (r.ok) return adopt(r.json);
    if (r.status >= 500 || r.status === 429) throw new CloudError("server"); // เซิร์ฟเวอร์ล่มชั่วคราว ยังไม่ต้องเตะออก
    setSession(null);
    throw new CloudError("signed_out");
  })().finally(() => (refreshing = null));
  return refreshing;
}

async function rpc<T>(fn: string, args: object = {}): Promise<T> {
  let s = getSession();
  if (!s) throw new CloudError("signed_out");
  if (s.exp - Date.now() < 60_000) s = await refresh(s);
  let r = await call(`/rest/v1/rpc/${fn}`, args, s.access);
  if (r.status === 401) r = await call(`/rest/v1/rpc/${fn}`, args, (await refresh(s)).access);
  if (!r.ok) throw new CloudError(r.status === 401 ? "signed_out" : r.json?.message === "banned" ? "banned" : "server");
  return r.json as T;
}

export async function usernameFree(username: string): Promise<boolean> {
  const r = await call("/rest/v1/rpc/username_free", { p_username: username });
  if (!r.ok) throw new CloudError("server");
  return r.json === true;
}

export async function sendFeedback(kind: FeedbackKind, body: string, contact: string, info: FeedbackInfo): Promise<void> {
  const args = { p_kind: kind, p_body: body, p_contact: contact, p_info: info };
  let out: string | null = null;
  try {
    if (getSession()) out = await rpc<string>("send_feedback", args);
  } catch (e) {
    if (!(e instanceof CloudError) || e.code !== "signed_out") throw e; // login หมดอายุ ส่งแบบไม่มีชื่อแทน ดีกว่าส่งไม่ได้
  }
  if (out === null) {
    const r = await call("/rest/v1/rpc/send_feedback", args);
    if (!r.ok) throw new CloudError("server");
    out = r.json;
  }
  if (out !== "ok") throw new CloudError("rate_limit");
}

export interface FriendRow {
  id: string;
  username: string;
  display_name: string;
  state: "friend" | "sent" | "received";
  stats: unknown;
  stats_at: string | null;
}
export type RequestResult = "sent" | "accepted" | "exists" | "not_found" | "self" | "too_many";

export interface MyProfile {
  username: string;
  display_name: string;
  // ไม่มี = ฐานข้อมูลยังเป็น schema รุ่นก่อนมีผู้ดูแล
  admin?: boolean;
  banned?: boolean;
  ban_reason?: string | null;
  /** ตารางที่ผู้ดูแลปรับให้ รอเจ้าตัวกดรับ */
  offer?: string | null;
  offer_note?: string | null;
  /** ไม่มี = ฐานข้อมูลยังไม่มีระบบแพลน */
  plan_on?: boolean;
  /** วันสุดท้ายที่ใช้ได้ · null ทั้งที่ plan_on = ถาวร */
  plan_until?: string | null;
}
export const myProfile = async () => (await rpc<MyProfile[]>("my_profile"))[0] ?? null;
export const checkIn = (report: object) => rpc<null>("check_in", { p_report: report });
export const clearOffer = () => rpc<null>("clear_offer");
export const loadBackup = async () => (await rpc<{ data: string; rev: number }[]>("load_backup"))[0] ?? null;
export const saveBackup = (data: string, rev: number) => rpc<number | null>("save_backup", { p_data: data, p_rev: rev });
export const publishStats = (stats: object) => rpc<null>("publish_stats", { p_stats: stats });
export const listFriends = () => rpc<FriendRow[]>("list_friends");
export const requestFriend = (username: string) => rpc<RequestResult>("request_friend", { p_username: username });
export const acceptFriend = (id: string) => rpc<null>("accept_friend", { p_user: id });
export const removeFriend = (id: string) => rpc<null>("remove_friend", { p_user: id });
// ── ผู้ดูแล ── เซิร์ฟเวอร์เช็กสิทธิ์ทุกครั้ง คนอื่นเรียกได้แค่คำว่าไม่อนุญาต
export type UseStatus = "new" | "steady" | "slipping" | "gone" | "banned";
export interface AdminUserRow {
  id: string;
  username: string;
  display_name: string;
  joined: string;
  seen: string | null;
  days28: number;
  /** จำนวนวันที่เปิดแอป 8 สัปดาห์ล่าสุด เก่าสุดก่อน */
  weeks: number[];
  last_trained: string | null;
  status: UseStatus;
}
export interface AdminUser extends AdminUserRow {
  ban_reason: string | null;
  report: unknown;
  report_at: string | null;
  backup_at: string | null;
  offer_at: string | null;
  plan_on?: boolean;
  plan_until?: string | null;
  days: string[];
}
export type AdminOverview = Record<"total" | "week" | UseStatus, number>;
export const adminOverview = () => rpc<AdminOverview>("admin_overview");
export const adminUsers = (search: string, status: UseStatus | "") => rpc<AdminUserRow[]>("admin_users", { p_search: search, p_status: status });
export const adminUser = (id: string) => rpc<AdminUser | null>("admin_user", { p_user: id });
export const adminBan = (id: string, on: boolean, reason: string) => rpc<null>("admin_ban", { p_user: id, p_on: on, p_reason: reason });
export const adminRename = (id: string, username: string, display: string) => rpc<"ok" | "taken" | "bad">("admin_rename", { p_user: id, p_username: username, p_display: display });
export const adminOffer = (id: string, code: string, note: string) => rpc<null>("admin_offer", { p_user: id, p_code: code, p_note: note });
export const adminPlan = (id: string, action: "add" | "life" | "off", days = 0) => rpc<null>("admin_plan", { p_user: id, p_action: action, p_days: days });
export const adminHistory = () => rpc<{ at: string; action: string; detail: string; username: string }[]>("admin_history");

export interface FeedbackRow {
  id: number;
  at: string;
  kind: FeedbackKind;
  body: string;
  contact: string;
  info: unknown;
  /** ว่าง = ส่งโดยไม่ได้ login */
  user_id: string | null;
  username: string | null;
  display_name: string | null;
}
export const adminFeedback = (done: boolean) => rpc<FeedbackRow[]>("admin_feedback", { p_done: done });
export const adminFeedbackDone = (id: number, on: boolean) => rpc<null>("admin_feedback_done", { p_id: id, p_on: on });
export const adminFeedbackDelete = (id: number) => rpc<null>("admin_feedback_delete", { p_id: id });

export async function deleteAccount(): Promise<void> {
  await rpc<null>("delete_account");
  setSession(null);
}
