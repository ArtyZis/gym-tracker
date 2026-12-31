// แท็บเพื่อน — บัญชี สำรองข้อมูล และดูว่าเพื่อนไปถึงไหนแล้ว
// ทุกอย่างในแท็บนี้เป็นของเสริม: ไม่ login ก็ใช้แอปได้ครบเหมือนเดิม

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { useApp } from "../AppContext";
import type { CloudErrorCode, FriendRow, RequestResult } from "../lib/cloud";
import { CloudError, acceptFriend, listFriends, removeFriend, requestFriend, signIn, signUp, usernameFree } from "../lib/cloud";
import type { FriendStats } from "../lib/social";
import { buildStats, readStats } from "../lib/social";
import { LIFT_STANDARDS, rankName } from "../lib/rank";
import { todayStr } from "../lib/store";
import { daysText, locale, t } from "../lib/i18n";
import { clearInvite, pendingInvite } from "../lib/invite";
import RankEmblem from "./RankEmblem";
import AdminView from "./AdminView";
import { Beetle } from "./Brand";
import { useShareApp } from "./ShareAppCard";
import { Kicker } from "./ui";

const ERR: Record<CloudErrorCode, () => string> = {
  offline: () => t("ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง", "No connection. Try again."),
  signed_out: () => t("หมดเวลาเข้าสู่ระบบ กรุณาเข้าใหม่", "Your session ended. Log in again."),
  bad_login: () => t("อีเมลหรือรหัสผ่านไม่ถูกต้อง", "Wrong email or password."),
  email_taken: () => t("อีเมลนี้มีบัญชีแล้ว ลองเข้าสู่ระบบแทน", "That email already has an account. Log in instead."),
  weak_password: () => t("รหัสผ่านเดาง่ายเกินไป ใช้อย่างน้อย 8 ตัว", "That password is too weak. Use at least 8 characters."),
  confirm_email: () => t("ต้องกดยืนยันในอีเมลก่อน แล้วค่อยเข้าสู่ระบบ", "Confirm your email first, then log in."),
  banned: () => t("บัญชีนี้ถูกปิดระบบออนไลน์", "Online features are off for this account."),
  rate_limit: () => t("ลองถี่เกินไป รอสักครู่แล้วลองใหม่", "Too many attempts. Wait a moment."),
  server: () => t("เซิร์ฟเวอร์มีปัญหา ข้อมูลในเครื่องยังอยู่ครบ ลองใหม่อีกครั้ง", "Server problem. Your data on this device is safe. Try again."),
};
export const errText = (e: unknown): string => ERR[e instanceof CloudError ? e.code : "server"]();

const Note = ({ children, bad }: { children: ReactNode; bad?: boolean }) => (
  <p role={bad ? "alert" : undefined} className="text-[13px] leading-relaxed" style={{ color: bad ? "var(--bad)" : "var(--mut)" }}>
    {children}
  </p>
);

export default function FriendsView() {
  const { cloud } = useApp();
  if (!cloud.uid) return <AuthCard />;
  // ยังไม่รู้ว่าเป็นใคร — โชว์หน้าเพื่อนไปก่อนแล้วสลับเป็นหน้าผู้ดูแลทีหลังจะกดผิดปุ่ม
  if (!cloud.profile && (cloud.state === "idle" || cloud.state === "syncing"))
    return (
      <div className="flex justify-center py-24" role="status" aria-label={t("กำลังโหลด", "Loading")}>
        <Beetle size={72} pose="sleep" color="var(--edge-hi)" />
      </div>
    );
  if (cloud.profile?.admin) return <AdminView />;
  if (cloud.profile?.banned) return <BannedCard />;
  if (cloud.conflict) return <ConflictCard />;
  return (
    <div className="rise">
      <MyCard />
      <FriendList />
      <AccountCard />
    </div>
  );
}

function AuthCard() {
  const { cloud } = useApp();
  const [mode, setMode] = useState<"up" | "in">("up");
  const [f, setF] = useState({ username: "", name: "", email: "", password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const up = mode === "up";
  const from = pendingInvite();

  async function submit(e: FormEvent) {
    e.preventDefault();
    const username = f.username.trim().toLowerCase();
    const email = f.email.trim();
    if (up && !/^[a-z0-9_]{3,20}$/.test(username)) return setErr(t("ชื่อผู้ใช้ต้องเป็น a-z 0-9 หรือ _ ยาว 3-20 ตัว", "Username: 3–20 characters, a–z, 0–9 or _."));
    if (!/^\S+@\S+\.\S+$/.test(email)) return setErr(t("อีเมลไม่ถูกต้อง", "That email doesn't look right."));
    if (f.password.length < (up ? 8 : 1)) return setErr(ERR.weak_password());
    setErr("");
    setBusy(true);
    try {
      if (up) {
        if (!(await usernameFree(username))) {
          setErr(t("มีคนใช้ชื่อผู้ใช้นี้แล้ว", "That username is taken."));
          return;
        }
        await signUp(email, f.password, username, f.name.trim() || username);
      } else await signIn(email, f.password);
      cloud.signedIn();
    } catch (x) {
      setErr(errText(x));
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof f, label: string, props: object) => (
    <label className="block mb-3">
      <span className="block text-[12.5px] mb-1" style={{ color: "var(--mut)" }}>
        {label}
      </span>
      {/* 16px กัน iOS ซูมเข้าเองตอนแตะช่อง */}
      <input className="w-full px-3.5 py-3 text-[16px]" value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...props} />
    </label>
  );

  return (
    <div className="rise">
      <div className="text-center px-3 pt-3 pb-5">
        <div className="flex justify-center items-end gap-1 mb-3" aria-hidden>
          <Beetle size={46} color="var(--edge-hi)" />
          <Beetle size={76} />
          <Beetle size={46} color="var(--edge-hi)" />
        </div>
        <h2 className="font-disp font-bold text-[21px]">{from ? t(`@${from} ชวนคุณมาฝึกด้วยกัน`, `@${from} wants to train with you`) : t("ฝึกไปพร้อมเพื่อน", "Train with friends")}</h2>
        <p className="text-[13.5px] mt-1.5 leading-relaxed" style={{ color: "var(--mut)" }}>
          {t("ดูแรงค์ สตรีค และสัปดาห์นี้ฝึกไปกี่วัน พร้อมสำรองข้อมูลให้ เปลี่ยนเครื่องแล้วประวัติไม่หาย", "See each other's rank, streak and training week. Your log is backed up too, so a new phone won't lose it.")}
        </p>
      </div>
      <form className="glass p-4" onSubmit={submit} noValidate>
        <div className="glass-inset flex p-1 mb-4">
          {(["up", "in"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => { setMode(m); setErr(""); }} className="flex-1 py-2.5 rounded-[9px] text-[13.5px]" style={mode === m ? { background: "var(--plate-hi)", color: "var(--ink)", fontWeight: 600 } : { color: "var(--mut)" }}>
              {m === "up" ? t("สมัคร", "Sign up") : t("เข้าสู่ระบบ", "Log in")}
            </button>
          ))}
        </div>
        {up && field("username", t("ชื่อผู้ใช้ (เพื่อนใช้ค้นหาคุณ)", "Username (friends add you with this)"), { autoComplete: "username", autoCapitalize: "none", spellCheck: false, maxLength: 20, placeholder: "somchai_99" })}
        {up && field("name", t("ชื่อที่เพื่อนเห็น (ไม่ใส่ก็ได้)", "Display name (optional)"), { autoComplete: "nickname", maxLength: 30 })}
        {field("email", t("อีเมล", "Email"), { type: "email", autoComplete: "email", autoCapitalize: "none", inputMode: "email" })}
        {field("password", up ? t("รหัสผ่าน (อย่างน้อย 8 ตัว)", "Password (8+ characters)") : t("รหัสผ่าน", "Password"), { type: "password", autoComplete: up ? "new-password" : "current-password" })}
        {err && (
          <div className="mb-3">
            <Note bad>{err}</Note>
          </div>
        )}
        <button className="btn-cy w-full !text-[14px]" disabled={busy}>
          {busy ? t("กำลังดำเนินการ…", "Working…") : up ? t("สมัคร", "Sign up") : t("เข้าสู่ระบบ", "Log in")}
        </button>
        {up && (
          <div className="mt-4 text-[12.5px] leading-relaxed" style={{ color: "var(--mut)" }}>
            <p>{t("จดรหัสผ่านไว้ด้วย ตอนนี้ยังรีเซ็ตผ่านอีเมลไม่ได้", "Keep your password somewhere safe — it can't be reset by email yet.")}</p>
            <p className="mt-2">
              {t(
                "เพื่อนเห็น: ชื่อ แรงค์ สตรีค จำนวนวันและเซตของสัปดาห์นี้ วันที่ฝึกล่าสุด และ 1RM ท่าหลัก (ปิดได้) เพื่อนไม่เห็นน้ำหนักตัว โน้ต หรือการนอน",
                "Friends see your name, rank, streak, this week's days and sets, last workout and main-lift 1RMs (you can hide those). Never your bodyweight, notes or sleep.",
              )}
            </p>
            <p className="mt-2">
              {t(
                "ผู้ดูแล DYNAST เห็นวันที่คุณเปิดแอป ตาราง วันที่ฝึก ผลครั้งล่าสุดของแต่ละท่า สถานะการซื้อ และชนิดเครื่อง ไว้ช่วยแก้ปัญหา ข้อมูลฝึกทั้งหมดสำรองอยู่บนเซิร์ฟเวอร์ของเรา ลบบัญชีและข้อมูลได้เองทุกเมื่อ",
                "To help fix problems, DYNAST's operator can see which days you open the app, your program, training days, latest result per lift, purchase status and device type. Your full log is backed up on our server. You can delete your account and its data at any time.",
              )}
            </p>
          </div>
        )}
      </form>
    </div>
  );
}

function BannedCard() {
  const { cloud } = useApp();
  const why = cloud.profile?.ban_reason;
  return (
    <div className="rise">
      <div className="glass">
        <h2 className="font-disp font-bold text-[19px] mb-2">{t("บัญชีนี้ถูกปิดระบบออนไลน์", "Online features are off for this account")}</h2>
        {why && <p className="text-[14px] mb-2">{t(`เหตุผล: ${why}`, `Reason: ${why}`)}</p>}
        <Note>{t("สำรองข้อมูลและเพื่อนใช้ไม่ได้ แต่ตารางกับประวัติในเครื่องนี้ยังอยู่ครบ จดผลฝึกต่อได้ตามปกติ", "Backup and friends are unavailable. Your program and history on this device are intact, and you can keep logging.")}</Note>
      </div>
      <AccountCard />
    </div>
  );
}

function ConflictCard() {
  const { cloud } = useApp();
  return (
    <div className="glass p-5 rise">
      <h2 className="font-disp font-bold text-[18px] mb-2">{t("เครื่องนี้มีข้อมูลของบัญชีอื่นอยู่", "This device holds another account's data")}</h2>
      <Note>{t("เลือกก่อนว่าจะทำยังไง ประวัติของสองคนจะได้ไม่ปนกัน", "Choose what to do so two people's logs don't get mixed.")}</Note>
      <button className="btn-cy w-full !text-[14px] mt-4" onClick={() => cloud.resolve(true)}>
        {t("ใช้ข้อมูลของบัญชีนี้", "Use this account's data")}
      </button>
      <p className="text-[12.5px] mt-1.5 mb-3" style={{ color: "var(--warn)" }}>
        {t("ข้อมูลเดิมจะหายจากเครื่องนี้ ส่วนที่บัญชีเดิมสำรองไว้แล้วยังอยู่ในบัญชีนั้น", "The current data leaves this device. Whatever the other account backed up stays in that account.")}
      </p>
      <button className="btn-gh w-full !text-[13.5px] mb-2" onClick={() => cloud.resolve(false)}>
        {t("เป็นของฉันเอง รวมเข้าบัญชีนี้", "It's mine — merge it into this account")}
      </button>
      <button className="btn-gh w-full !text-[13.5px]" onClick={() => void cloud.leave()}>
        {t("ยังไม่ทำอะไร ออกจากระบบ", "Do nothing, log out")}
      </button>
    </div>
  );
}

const lastText = (d: string | null): string => {
  if (!d) return t("ยังไม่เคยบันทึก", "Nothing logged yet");
  const n = Math.round((Date.parse(todayStr()) - Date.parse(d)) / 86400000);
  return n <= 0 ? t("ฝึกวันนี้", "Trained today") : n === 1 ? t("ฝึกเมื่อวาน", "Trained yesterday") : t(`ฝึกล่าสุด ${n} วันก่อน`, `Last trained ${n} days ago`);
};

function PersonRow({ name, handle, s, me }: { name: string; handle: string; s: FriendStats | null; me?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <RankEmblem rank={s?.rank ?? null} size={54} />
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-[15px] truncate">
          {name} <span className="font-normal text-[12.5px]" style={{ color: "var(--dim)" }}>@{handle}</span>
        </div>
        <div className="text-[12.5px] mt-0.5" style={{ color: "var(--mut)" }}>
          {s?.rank ? t(`แรงค์ ${s.rank} ${rankName(s.rank)}`, `Rank ${s.rank} ${rankName(s.rank)}`) : t("ยังไม่มีแรงค์", "Unranked")}
          {!me && ` · ${lastText(s?.last ?? null)}`}
        </div>
      </div>
    </div>
  );
}

function Numbers({ s }: { s: FriendStats }) {
  const cells = [
    [String(s.streak), t("สตรีค", "Streak")],
    [`${s.weekDays}`, t("วันสัปดาห์นี้", "Days this week")],
    [`${s.weekSets}`, t("เซตสัปดาห์นี้", "Sets this week")],
  ];
  return (
    <div className="grid grid-cols-3 gap-1.5 mt-3">
      {cells.map(([v, l]) => (
        <div key={l} className="glass-inset text-center py-2">
          <div className="font-disp font-bold text-[20px] leading-none">{v}</div>
          <div className="text-[11.5px] mt-1" style={{ color: "var(--mut)" }}>
            {l}
          </div>
        </div>
      ))}
    </div>
  );
}

function MyCard() {
  const { data, cloud } = useApp();
  const { share } = useShareApp();
  const stats = useMemo(() => buildStats(data), [data]);
  const p = cloud.profile;

  return (
    <div className="glass p-4 mb-3">
      <PersonRow me name={p?.display_name ?? "…"} handle={p?.username ?? "…"} s={stats} />
      <Numbers s={stats} />
      <button className="btn-gh w-full !py-2.5 !text-[13px] mt-3" disabled={!p} onClick={() => void share()}>
        {t("ชวนเพื่อน", "Invite a friend")}
      </button>
    </div>
  );
}

const RESULT: Record<RequestResult, () => string> = {
  sent: () => t("ส่งคำขอแล้ว รอเพื่อนตอบรับ", "Request sent"),
  accepted: () => t("เป็นเพื่อนกันแล้ว", "You're now friends"),
  exists: () => t("ส่งคำขอหรือเป็นเพื่อนกันอยู่แล้ว", "Already friends or requested"),
  not_found: () => t("ไม่พบชื่อผู้ใช้นี้", "No one has that username"),
  self: () => t("นี่คือชื่อของคุณเอง", "That's you"),
  too_many: () => t("มีคำขอค้างเยอะเกินไป ยกเลิกบางคำขอก่อน", "Too many pending requests — cancel some first"),
};

function FriendList() {
  const { toast, cloud } = useApp();
  const [rows, setRows] = useState<FriendRow[] | null>(null);
  const [err, setErr] = useState("");
  const [name, setName] = useState(() => pendingInvite() ?? "");
  const [from, setFrom] = useState(pendingInvite);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [sure, setSure] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRows(await listFriends());
      setErr("");
    } catch (e) {
      setErr(errText(e));
    }
  }, []);
  useEffect(() => {
    void load();
    const back = () => document.visibilityState === "visible" && void load();
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, [load, cloud.uid]);

  async function act(fn: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      await load();
    } catch (e) {
      toast(errText(e));
    } finally {
      setBusy(false);
    }
  }

  const friends = (rows ?? [])
    .filter((r) => r.state === "friend")
    .map((r) => ({ r, s: readStats(r.stats) }))
    .sort((a, b) => (b.s?.weekDays ?? 0) - (a.s?.weekDays ?? 0) || (b.s?.weekSets ?? 0) - (a.s?.weekSets ?? 0));
  const inbox = (rows ?? []).filter((r) => r.state === "received");
  const sent = (rows ?? []).filter((r) => r.state === "sent");

  return (
    <>
      <form
        className="glass p-4 mb-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void act(async () => {
            const res = await requestFriend(name);
            toast(RESULT[res]());
            if (res !== "too_many") {
              clearInvite();
              setFrom(null);
            }
            if (res === "sent" || res === "accepted") setName("");
          });
        }}
      >
        <Kicker>{from ? t(`@${from} ชวนคุณ กดเพิ่มได้เลย`, `@${from} invited you. Tap Add.`) : t("เพิ่มเพื่อน", "Add a friend")}</Kicker>
        <div className="flex gap-2">
          <input className="flex-1 min-w-0 px-3.5 py-3 text-[16px]" placeholder={t("ชื่อผู้ใช้ของเพื่อน", "Their username")} aria-label={t("ชื่อผู้ใช้ของเพื่อน", "Their username")} autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn-cy !px-5 !text-[13.5px]" disabled={busy || !name.trim()}>
            {t("เพิ่ม", "Add")}
          </button>
        </div>
      </form>

      {inbox.length > 0 && (
        <div className="glass p-4 mb-3 edge-glow">
          <Kicker>{t("คำขอเป็นเพื่อน", "Friend requests")}</Kicker>
          {inbox.map((r) => (
            <div key={r.id} className="flex items-center gap-2 py-1.5">
              <span className="min-w-0 flex-1 truncate text-[14px]">
                {r.display_name} <span style={{ color: "var(--dim)" }}>@{r.username}</span>
              </span>
              <button className="btn-gh !py-2 !px-3 !text-[12.5px]" disabled={busy} onClick={() => void act(() => removeFriend(r.id))}>
                {t("ลบ", "Decline")}
              </button>
              <button className="btn-cy !py-2 !px-3.5 !text-[12.5px]" disabled={busy} onClick={() => void act(() => acceptFriend(r.id), t("เป็นเพื่อนกันแล้ว", "You're now friends"))}>
                {t("ตอบรับ", "Accept")}
              </button>
            </div>
          ))}
        </div>
      )}

      {err && (
        <div className="glass p-4 mb-3">
          <Note bad>{err}</Note>
          <button className="btn-gh w-full !py-2.5 !text-[13px] mt-3" onClick={() => void load()}>
            {t("ลองใหม่", "Try again")}
          </button>
        </div>
      )}

      {rows && !friends.length && !err && (
        <div className="px-4 py-5 mb-3 text-center rounded-2xl" style={{ border: "1px dashed var(--edge-hi)" }}>
          <Note>{t("ยังไม่มีเพื่อน กดชวนเพื่อน หรือใส่ชื่อผู้ใช้ของเขาด้านบน", "No friends yet. Invite one, or type their username above.")}</Note>
        </div>
      )}

      {friends.map(({ r, s }) => {
        const on = open === r.id;
        return (
          <div key={r.id} className="glass p-4 mb-3">
            <button className="w-full text-left" aria-expanded={on} onClick={() => { setOpen(on ? null : r.id); setSure(null); }}>
              <PersonRow name={r.display_name} handle={r.username} s={s} />
              {s && <Numbers s={s} />}
            </button>
            {on && (
              <div className="mt-3">
                {s?.lifts?.map((l) => {
                  const std = LIFT_STANDARDS.find((x) => x.key === l.key);
                  return (
                    std && (
                      <div key={l.key} className="flex justify-between py-1.5 text-[13.5px] hairline">
                        <span style={{ color: "var(--mut)" }}>{std.label()}</span>
                        <span className="font-semibold">1RM {Math.round(l.kg * 10) / 10} kg</span>
                      </div>
                    )
                  );
                })}
                {s && (
                  <div className="flex justify-between py-1.5 text-[13.5px] hairline">
                    <span style={{ color: "var(--mut)" }}>{t("สตรีคสูงสุด", "Best streak")}</span>
                    <span className="font-semibold">{daysText(s.best)}</span>
                  </div>
                )}
                <button className="btn-danger w-full !py-2.5 !text-[13px] mt-2" disabled={busy} onClick={() => (sure === r.id ? void act(() => removeFriend(r.id)) : setSure(r.id))}>
                  {sure === r.id ? t("กดอีกครั้งเพื่อยืนยัน", "Tap again to confirm") : t("ลบเพื่อน", "Remove friend")}
                </button>
              </div>
            )}
          </div>
        );
      })}

      {sent.map((r) => (
        <div key={r.id} className="flex items-center gap-2 px-4 py-2 mb-2 text-[13px]" style={{ color: "var(--mut)" }}>
          <span className="flex-1 min-w-0 truncate">{t(`รอ @${r.username} ตอบรับ`, `Waiting for @${r.username}`)}</span>
          <button className="px-2 py-1.5 underline" disabled={busy} onClick={() => void act(() => removeFriend(r.id))}>
            {t("ยกเลิก", "Cancel")}
          </button>
        </div>
      ))}
    </>
  );
}

function AccountCard() {
  const { data, update, toast, cloud } = useApp();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const share = data.settings.shareLifts !== false;
  const at = cloud.lastAt && new Date(cloud.lastAt).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const status = {
    idle: at ? t(`สำรองล่าสุด ${at}`, `Last backup ${at}`) : t("ยังไม่ได้สำรอง", "Not backed up yet"),
    syncing: t("กำลังสำรอง…", "Backing up…"),
    ok: t(`สำรองล่าสุด ${at}`, `Last backup ${at}`),
    offline: t("ออฟไลน์อยู่ จะสำรองเองเมื่อมีเน็ต", "Offline — backs up when you reconnect"),
    error: t("สำรองไม่สำเร็จ ข้อมูลในเครื่องยังอยู่ครบ", "Backup failed. Data on this device is safe."),
  }[cloud.state];

  async function go(fn: () => Promise<void>, msg: string) {
    setBusy(true);
    try {
      await fn();
      toast(msg);
    } catch (e) {
      toast(errText(e));
      setBusy(false);
    }
  }

  return (
    <div className="glass p-4 mt-5">
      <Kicker>{t("บัญชี", "Account")}</Kicker>
      {/* โดนแบน: เหลือเฉพาะปุ่มที่กดแล้วทำงานจริง */}
      {!cloud.profile?.banned && (
        <>
      <div className="flex items-center gap-3 mb-3">
        <span className="flex-1 text-[13px]" style={{ color: cloud.state === "error" ? "var(--bad)" : "var(--mut)" }}>
          {status}
        </span>
        <button className="btn-gh !py-2 !px-3 !text-[12.5px]" disabled={cloud.state === "syncing"} onClick={cloud.syncNow}>
          {t("สำรองเลย", "Back up now")}
        </button>
      </div>
      <button
        role="switch"
        aria-checked={share}
        className="w-full flex items-center gap-3 py-3 text-left hairline"
        onClick={() =>
          update((d) => {
            d.settings.shareLifts = share ? false : undefined;
          })
        }
      >
        <span className="flex-1 text-[13.5px]">{t("ให้เพื่อนเห็น 1RM ท่าหลัก", "Let friends see my main-lift 1RMs")}</span>
        <span className="w-11 h-6 rounded-full p-[3px] shrink-0" style={{ background: share ? "var(--acc)" : "var(--edge-hi)" }}>
          <span className="block w-[18px] h-[18px] rounded-full transition-transform" style={{ background: share ? "var(--on-acc)" : "var(--ink)", transform: share ? "translateX(20px)" : undefined }} />
        </span>
      </button>
        </>
      )}
      <button className="btn-gh w-full !py-2.5 !text-[13px] mt-2" disabled={busy} onClick={() => void go(cloud.leave, t("ออกจากระบบแล้ว ข้อมูลในเครื่องยังอยู่", "Logged out. Your data is still on this device."))}>
        {t("ออกจากระบบ", "Log out")}
      </button>
      <button className="btn-danger w-full !py-2.5 !text-[13px] mt-2" disabled={busy} onClick={() => (sure ? void go(cloud.destroy, t("ลบบัญชีแล้ว", "Account deleted")) : setSure(true))}>
        {sure ? t("กดอีกครั้ง ลบบัญชีและข้อมูลบนเซิร์ฟเวอร์ถาวร", "Tap again: permanently delete account and server data") : t("ลบบัญชี", "Delete account")}
      </button>
      {sure && (
        <p className="text-[12.5px] mt-2" style={{ color: "var(--mut)" }}>
          {t("ข้อมูลในเครื่องนี้ไม่ถูกลบ ใช้แอปต่อได้ตามปกติ", "Data on this device stays, and the app keeps working.")}
          {cloud.profile?.plan_on && <b style={{ color: "var(--bad)" }}> {t("แต่แพลนที่มีอยู่จะหายไปพร้อมบัญชี", "But your plan is deleted along with the account.")}</b>}
        </p>
      )}
    </div>
  );
}
