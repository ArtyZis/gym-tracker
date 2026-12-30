// ลิงก์แชร์แอป — คนแชร์ที่มีบัญชีได้ลิงก์ที่พ่วงชื่อผู้ใช้ เพื่อนเปิดแล้วแอดกันได้โดยไม่ต้องพิมพ์ชื่อ
//
// ลิงก์แค่ "กรอกชื่อไว้ให้" ไม่แอดเอง — ไม่งั้นใครส่งลิงก์มาก็บังคับให้เราส่งคำขอเป็นเพื่อนได้

const HOME = "https://artyzis.github.io/gym-tracker/";
const PARAM = "add";
const KEY = "dynast_invite_v1";

/** กติกาเดียวกับตอนสมัคร — ค่าจาก URL เป็นของคนอื่นส่งมา ไม่ตรงรูปแบบคือทิ้ง */
const clean = (s: string | null | undefined): string | null => {
  const u = (s ?? "").trim().toLowerCase();
  return /^[a-z0-9_]{3,20}$/.test(u) ? u : null;
};

export function inviteUrl(username?: string | null): string {
  // bundle.html เปิดจากไฟล์ในเครื่อง ที่อยู่ของมันส่งให้ใครไม่ได้
  const base = location.protocol.startsWith("http") ? location.origin + location.pathname.replace(/index\.html$/, "") : HOME;
  const u = clean(username);
  return u ? `${base}?${PARAM}=${u}` : base;
}

/** เรียกครั้งเดียวตอนเปิดแอป คืนชื่อคนชวนถ้าเพิ่งเปิดมาจากลิงก์ */
export function takeInviteFromUrl(): string | null {
  const url = new URL(location.href);
  if (!url.searchParams.has(PARAM)) return null;
  const u = clean(url.searchParams.get(PARAM));
  url.searchParams.delete(PARAM);
  history.replaceState(null, "", url.pathname + url.search + url.hash);
  // เก็บลงเครื่อง เพราะคนใหม่ต้องสมัครก่อน อาจปิดแอปไปแล้วกลับมาทีหลัง
  try {
    if (u) localStorage.setItem(KEY, u);
  } catch {
    /* เก็บไม่ได้ = ต้องพิมพ์ชื่อเพื่อนเอง */
  }
  return u;
}

export function pendingInvite(): string | null {
  try {
    return clean(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

export function clearInvite(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ไม่เป็นไร */
  }
}

/** เปิดหน้าแชร์ของเครื่อง ไม่มีก็คัดลอกให้ */
export async function shareApp(text: string, url: string): Promise<"shared" | "copied" | "cancelled" | "failed"> {
  try {
    if (navigator.share) {
      await navigator.share({ text, url });
      return "shared";
    }
  } catch (e) {
    if ((e as Error).name === "AbortError") return "cancelled";
  }
  return (await copyText(`${text}\n${url}`)) ? "copied" : "failed";
}

export async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    return false;
  }
}
