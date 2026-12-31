// หน้าผู้ดูแล — แทนแท็บเพื่อนเมื่อ login ด้วยบัญชีผู้ดูแล
//
// คำถามแรกที่หน้านี้ตอบคือ "เขายังใช้อยู่ไหม" ไม่ใช่ "เขายกได้เท่าไหร่"
// แผ่นน้ำหนัก 8 แผ่นต่อคน = 8 สัปดาห์ล่าสุด สูงตามจำนวนวันที่เปิดแอป มองผ่านๆ ก็รู้ว่าใครกำลังหายไป
//
// การซ่อนหน้านี้ไม่ใช่การป้องกัน เซิร์ฟเวอร์เช็กสิทธิ์เองทุกฟังก์ชัน (need_admin ใน schema.sql)

import { unitKind, unitName } from "../lib/units";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { useApp } from "../AppContext";
import type { AdminOverview, AdminUser, AdminUserRow, UseStatus } from "../lib/cloud";
import { adminBan, adminHistory, adminOffer, adminOverview, adminPlan, adminRename, adminUser, adminUsers } from "../lib/cloud";
import type { SharedExercise } from "../lib/programLink";
import { encodeProgram } from "../lib/programLink";
import { planDate, readPlan } from "../lib/plan";
import type { Report } from "../lib/report";
import { readReport } from "../lib/report";
import { DAYS, dayName, normName, repTargetText, todayStr } from "../lib/store";
import { daysText, exText, locale, setsText, t } from "../lib/i18n";
import AdminInbox from "./AdminInbox";
import { Beetle } from "./Brand";
import { Icon, Kicker, NumberField } from "./ui";

const STATUS: Record<UseStatus, { label: () => string; color: string }> = {
  steady: { label: () => t("สม่ำเสมอ", "Steady"), color: "var(--acc)" },
  new: { label: () => t("เพิ่งสมัคร", "New"), color: "var(--ink)" },
  slipping: { label: () => t("เริ่มห่าง", "Slipping"), color: "var(--warn)" },
  gone: { label: () => t("หายไป", "Gone"), color: "var(--bad)" },
  banned: { label: () => t("โดนแบน", "Banned"), color: "var(--dim)" },
};
const ORDER: UseStatus[] = ["steady", "new", "slipping", "gone", "banned"];

const isDate = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d);
const agoText = (d: string | null): string => {
  if (!isDate(d)) return t("ยังไม่เคย", "never");
  const n = Math.round((Date.parse(todayStr()) - Date.parse(d)) / 86400000);
  return n <= 0 ? t("วันนี้", "today") : n === 1 ? t("เมื่อวาน", "yesterday") : t(`${n} วันก่อน`, `${n} days ago`);
};
/** ไทยเว้นวรรคเฉพาะก่อนตัวเลข: เปิดวันนี้ / เปิด 4 วันก่อน */
const did = (th: string, en: string, d: string | null): string => {
  const a = agoText(d);
  return t(/^\d/.test(a) ? `${th} ${a}` : th + a, `${en} ${a}`);
};
export const when = (iso: string | null): string => (iso ? new Date(iso).toLocaleString(locale(), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : t("ยังไม่มี", "none"));
export const failed = () => t("โหลดไม่สำเร็จ ลองใหม่อีกครั้ง", "Couldn't load. Try again.");

/** 8 สัปดาห์ล่าสุดเป็นแผ่นน้ำหนักบนบาร์ ขวาสุดคือสัปดาห์นี้ */
function WeekPlates({ weeks, color }: { weeks: number[]; color: string }) {
  return (
    <span className="relative flex items-center gap-[3px] h-9 shrink-0" role="img" aria-label={t(`วันที่เปิดแอปต่อสัปดาห์: ${weeks.join(" ")}`, `Days opened per week: ${weeks.join(" ")}`)}>
      <span className="absolute inset-x-0 h-[2px] rounded" style={{ background: "var(--edge-hi)" }} />
      {weeks.map((n, i) => (
        <span key={i} className="relative w-[6px] rounded-[2px]" style={{ height: n ? 8 + Math.min(7, n) * 4 : 0, background: color }} />
      ))}
    </span>
  );
}

export default function AdminView() {
  const { cloud } = useApp();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const openUser = (id: string) => {
    setOpen(id);
    window.scrollTo({ top: 0 });
  };
  if (open)
    return (
      <UserPage
        id={open}
        onBack={() => {
          setOpen(null);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  return (
    <div className="rise">
      <People onOpen={openUser} />
      <History />
      <div className="glass">
        <Kicker>{t("บัญชีผู้ดูแล", "Admin account")}</Kicker>
        <p className="text-[13px] mb-3 leading-relaxed" style={{ color: "var(--mut)" }}>
          {t(`@${cloud.profile?.username} ใช้ดูแลอย่างเดียว ผลฝึกในเครื่องนี้ไม่ถูกส่งขึ้นหรือแก้`, `@${cloud.profile?.username} is for admin work only. Training data on this device isn't uploaded or changed.`)}
        </p>
        <button className="btn-gh w-full !text-[13.5px]" disabled={busy} onClick={() => { setBusy(true); void cloud.leave().finally(() => setBusy(false)); }}>
          {t("ออกจากระบบ", "Log out")}
        </button>
      </div>
    </div>
  );
}

function People({ onOpen }: { onOpen: (id: string) => void }) {
  const [sum, setSum] = useState<AdminOverview | null>(null);
  const [rows, setRows] = useState<AdminUserRow[] | null>(null);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<UseStatus | "">("");
  const [err, setErr] = useState(false);

  const load = useCallback(async () => {
    try {
      const [o, r] = await Promise.all([adminOverview(), adminUsers(q, only)]);
      setSum(o);
      setRows(r);
      setErr(false);
    } catch {
      setErr(true);
    }
  }, [q, only]);
  // รอให้หยุดพิมพ์ก่อนค่อยค้น
  useEffect(() => {
    const id = window.setTimeout(() => void load(), q ? 350 : 0);
    return () => window.clearTimeout(id);
  }, [load, q]);

  return (
    <>
      <div className="poster">
        <div className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-semibold">{t("เปิดแอปใน 7 วันนี้", "Opened the app in 7 days")}</div>
            <div className="font-disp font-bold leading-none mt-1">
              <span className="text-[64px]">{sum?.week ?? "–"}</span>
              <span className="text-[22px]"> / {sum?.total ?? "–"} {t("คน", "people")}</span>
            </div>
          </div>
          <Beetle size={84} color="currentColor" pose={sum && sum.total > 0 && sum.week === sum.total ? "open" : undefined} />
        </div>
        {/* แถบแบ่งตามสัดส่วนคน แตะเพื่อดูเฉพาะกลุ่ม */}
        <div className="grid grid-cols-5 gap-1.5 mt-4">
          {ORDER.map((k) => (
            <button key={k} aria-pressed={only === k} onClick={() => setOnly(only === k ? "" : k)} className="rounded-[10px] py-2 text-center" style={only === k ? { background: "var(--on-acc)", color: "var(--acc)" } : { background: "color-mix(in srgb, var(--on-acc) 11%, transparent)" }}>
              <div className="font-disp font-bold text-[21px] leading-none">{sum?.[k] ?? "–"}</div>
              <div className="text-[11px] mt-1 font-semibold">{STATUS[k].label()}</div>
            </button>
          ))}
        </div>
      </div>

      <AdminInbox onOpen={onOpen} />

      <div className="glass">
        <input className="w-full px-3.5 py-3 text-[16px] mb-2" type="search" placeholder={t("ค้นชื่อหรือชื่อผู้ใช้", "Search name or username")} aria-label={t("ค้นหาผู้ใช้", "Search users")} autoCapitalize="none" value={q} onChange={(e) => setQ(e.target.value)} />
        {err && (
          <p role="alert" className="text-[13px] py-2" style={{ color: "var(--bad)" }}>
            {failed()} <button className="underline px-1" onClick={() => void load()}>{t("ลองใหม่", "Retry")}</button>
          </p>
        )}
        {rows && !rows.length && (
          <p className="text-[13.5px] py-5 text-center" style={{ color: "var(--mut)" }}>
            {q || only ? t("ไม่มีใครตรงกับที่เลือก", "No one matches") : t("ยังไม่มีคนสมัคร", "No one has signed up yet")}
          </p>
        )}
        {rows?.map((r) => (
          <button key={r.id} className="w-full flex items-center gap-3 py-3 text-left hairline" onClick={() => onOpen(r.id)}>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold text-[15px] truncate">
                {r.display_name} <span className="font-normal text-[12.5px]" style={{ color: "var(--dim)" }}>@{r.username}</span>
              </span>
              <span className="block text-[12.5px] mt-0.5 truncate" style={{ color: "var(--mut)" }}>
                <b style={{ color: STATUS[r.status].color }}>{STATUS[r.status].label()}</b> · {did("เปิด", "opened", r.seen)} · {isDate(r.last_trained) ? did("ฝึก", "trained", r.last_trained) : t("ยังไม่เคยจดเซต", "never logged a set")}
              </span>
            </span>
            <WeekPlates weeks={r.weeks} color={STATUS[r.status].color} />
          </button>
        ))}
        {rows && rows.length > 0 && (
          <p className="text-[11.5px] mt-3 leading-relaxed" style={{ color: "var(--dim)" }}>
            {t("แผ่นละหนึ่งสัปดาห์ ขวาสุดคือสัปดาห์นี้ ยิ่งสูงยิ่งเปิดแอปหลายวัน", "One plate per week, this week on the right. Taller means more days opened.")}
            {rows.length === 100 && t(" · แสดง 100 คนแรก ค้นชื่อเพื่อดูคนอื่น", " · Showing the first 100. Search to find others.")}
          </p>
        )}
      </div>
    </>
  );
}

export const OS: Record<string, string> = { ios: "iPhone/iPad", android: "Android" };
const PLAN: Record<Report["plan"], () => string> = {
  trial: () => t("ช่วงทดลอง", "Trial"),
  free: () => t("รุ่นฟรี", "Free"),
  paid: () => t("มีแพลน", "On a plan"),
  code: () => t("ใช้รหัสปลดล็อก", "Unlock key"),
  expired: () => t("หมดอายุแล้ว", "Expired"),
};

function UserPage({ id, onBack }: { id: string; onBack: () => void }) {
  const [u, setU] = useState<AdminUser | null>(null);
  const [err, setErr] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await adminUser(id);
      setU(r);
      setErr(!r);
    } catch {
      setErr(true);
    }
  }, [id]);
  useEffect(() => void load(), [load]);
  const rep = useMemo(() => readReport(u?.report), [u]);

  return (
    <div className="rise">
      <button className="flex items-center gap-2 py-2 mb-1 text-[14px] font-semibold" style={{ color: "var(--mut)" }} onClick={onBack}>
        <span style={{ transform: "rotate(90deg)" }}><Icon name="chevron" size={14} /></span>
        {t("ทุกคน", "Everyone")}
      </button>
      {err && <p role="alert" className="text-[13.5px] py-4" style={{ color: "var(--bad)" }}>{failed()}</p>}
      {u && (
        <>
          <div className="pb-4">
            <h2 className="font-disp font-bold text-[26px] leading-tight break-words">{u.display_name}</h2>
            <p className="text-[13px]" style={{ color: "var(--dim)" }}>@{u.username}</p>
            <p className="text-[15px] mt-3 leading-relaxed">
              <b style={{ color: STATUS[u.status].color }}>{STATUS[u.status].label()}</b>{" · "}
              {t(`เปิดแอป ${u.days28} จาก 28 วันล่าสุด`, `opened on ${u.days28} of the last 28 days`)}
            </p>
            {u.ban_reason && <p className="text-[13px] mt-1" style={{ color: "var(--mut)" }}>{t(`เหตุผลที่แบน: ${u.ban_reason}`, `Ban reason: ${u.ban_reason}`)}</p>}
          </div>
          <UseGrid opened={u.days} trained={rep?.days ?? {}} joined={u.joined} />
          {u.plan_on !== undefined && <Plan u={u} rep={rep} reload={load} />}
          <div className="glass">
            <Kicker>{t("ข้อมูลไว้ไล่ปัญหา", "For troubleshooting")}</Kicker>
            {(
              [
                [t("เปิดแอปล่าสุด", "Last opened"), agoText(u.seen)],
                [t("ฝึกล่าสุด", "Last trained"), agoText(u.last_trained)],
                [t("สมัครเมื่อ", "Joined"), agoText(u.joined)],
                [t("เวอร์ชันแอป", "App version"), rep?.app || "–"],
                [t("เครื่อง", "Device"), rep ? `${OS[rep.os] ?? (rep.os === "in-app" ? t("เปิดในไลน์/เฟซบุ๊ก", "Inside LINE/Facebook") : t("คอมพิวเตอร์", "Computer"))} · ${rep.installed ? t("ติดตั้งแล้ว", "installed") : t("เปิดในเบราว์เซอร์", "in browser")}` : "–"],
                [t("สิทธิ์ในเครื่องของเขา", "Access on their device"), rep ? PLAN[rep.plan]() : "–"],
                [t("สำรองข้อมูลล่าสุด", "Last backup"), when(u.backup_at)],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 py-2 text-[13.5px] hairline">
                <span style={{ color: "var(--mut)" }}>{k}</span>
                <span className="font-semibold text-right">{v}</span>
              </div>
            ))}
          </div>
          <Program u={u} rep={rep} reload={load} />
          <Manage u={u} reload={load} />
        </>
      )}
    </div>
  );
}

/** ปฏิทิน 8 สัปดาห์: ฝึก / แค่เปิดดู / ไม่ได้เปิด — คนที่เปิดทุกวันแต่ไม่เคยจดเซต คือคนที่กำลังติดอะไรบางอย่าง */
function UseGrid({ opened, trained, joined }: { opened: string[]; trained: Record<string, number>; joined: string }) {
  const seen = new Set(opened);
  const today = todayStr();
  const start = new Date();
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7) - 49);
  const cells = Array.from({ length: 56 }, (_, i) => {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    return todayStr(d);
  });
  const all = cells.filter((d) => d <= today);
  const nTrained = all.filter((d) => trained[d]).length;
  const onlyOpened = all.filter((d) => !trained[d] && seen.has(d)).length;
  const look = (d: string) => (trained[d] ? { background: "var(--acc)" } : seen.has(d) ? { background: "var(--acc-24)", boxShadow: "inset 0 0 0 1.5px var(--acc)" } : { background: "var(--edge)", opacity: d > today || d < joined ? 0.3 : 1 });
  const word = (d: string) => (trained[d] ? t(`ฝึก ${setsText(trained[d])}`, `trained, ${setsText(trained[d])}`) : seen.has(d) ? t("เปิดแอป", "opened") : t("ไม่ได้เปิด", "not opened"));
  return (
    <div className="glass">
      <Kicker>{t("8 สัปดาห์ล่าสุด", "Last 8 weeks")}</Kicker>
      <div className="grid gap-[5px]" style={{ gridTemplateRows: "repeat(7, 1fr)", gridTemplateColumns: "repeat(8, 1fr)", gridAutoFlow: "column" }}>
        {cells.map((d) => (
          <span key={d} className="h-[22px] rounded-[5px]" style={look(d)} title={`${d} · ${word(d)}`} />
        ))}
      </div>
      <div className="flex gap-5 mt-3 text-[13px]" style={{ color: "var(--mut)" }}>
        <span className="flex items-center gap-2">
          <span className="w-4 h-3 rounded-[3px]" style={{ background: "var(--acc)" }} />
          {t(`ฝึก ${nTrained} วัน`, `Trained ${daysText(nTrained)}`)}
        </span>
        <span className="flex items-center gap-2">
          <span className="w-4 h-3 rounded-[3px]" style={{ background: "var(--acc-24)", boxShadow: "inset 0 0 0 1.5px var(--acc)" }} />
          {t(`แค่เปิดแอป ${onlyOpened} วัน`, `Only opened ${daysText(onlyOpened)}`)}
        </span>
      </div>
    </div>
  );
}

/** ให้วัน ให้ถาวร หรือยกเลิก — ปุ่มบอกผลลัพธ์เป็นวันที่ก่อนกด จะได้ไม่ต้องนับเอง */
function Plan({ u, rep, reload }: { u: AdminUser; rep: Report | null; reload: () => Promise<void> }) {
  const { toast } = useApp();
  const now = readPlan(u.plan_on, u.plan_until);
  const [days, setDays] = useState(30);
  const [sure, setSure] = useState<"add" | "life" | "off" | null>(null);
  const [busy, setBusy] = useState(false);
  const has = now.kind === "active" || now.kind === "lifetime";
  const end = new Date();
  end.setDate(end.getDate() + (now.kind === "active" ? now.daysLeft : 0) + days);

  async function act(action: "add" | "life" | "off", done: string) {
    // เพิ่มวันกดทีเดียวจบ แต่ลดจากถาวรเป็นมีวันหมดคือเอาของเขาคืน ต้องถามก่อน
    if ((action !== "add" || now.kind === "lifetime") && sure !== action) return setSure(action);
    setBusy(true);
    try {
      await adminPlan(u.id, action, action === "add" ? days : 0);
      toast(done, true);
      await reload();
    } catch {
      toast(t("ทำไม่สำเร็จ ลองใหม่อีกครั้ง", "That didn't work. Try again."));
    } finally {
      setBusy(false);
      setSure(null);
    }
  }

  return (
    <div className="glass">
      <Kicker>{t("แพลน", "Plan")}</Kicker>
      <p className="font-disp font-bold text-[22px] leading-tight" style={{ color: has ? "var(--acc)" : "var(--ink)" }}>
        {now.kind === "lifetime"
          ? t("ถาวร", "Lifetime")
          : now.kind === "active"
            ? now.daysLeft === 0 ? t("วันสุดท้าย", "Last day") : t(`เหลือ ${now.daysLeft} วัน`, `${daysText(now.daysLeft)} left`)
            : now.kind === "expired" ? t("หมดแล้ว", "Expired") : t("ยังไม่มีแพลน", "No plan")}
      </p>
      {(now.kind === "active" || now.kind === "expired") && (
        <p className="text-[13px] mt-0.5" style={{ color: "var(--mut)" }}>{t(`ใช้ได้ถึง ${planDate(now.until)}`, `Good through ${planDate(now.until)}`)}</p>
      )}
      {rep?.plan === "code" && (
        <p className="text-[13px] mt-2 leading-relaxed" style={{ color: "var(--warn)" }}>
          {t("เครื่องของเขาปลดล็อกด้วยรหัสแบบเดิมอยู่ ยกเลิกแพลนตรงนี้ไม่มีผลกับรหัส", "Their device is unlocked with an old key. Cancelling here doesn't affect it.")}
        </p>
      )}
      <div className="flex items-center gap-2 mt-4 text-[13.5px]" style={{ color: "var(--mut)" }}>
        {[30, 90, 365].map((n) => (
          <button key={n} aria-pressed={days === n} className="flex-1 rounded-[10px] py-3 font-semibold" style={days === n ? { background: "var(--acc-24)", color: "var(--acc)" } : { background: "var(--well)", color: "var(--ink)" }} onClick={() => { setDays(n); setSure(null); }}>
            {n}
          </button>
        ))}
        <NumberField value={days} min={1} max={3650} onCommit={setDays} ariaLabel={t("จำนวนวันที่จะให้", "Days to give")} className="w-[72px] px-1 py-2.5 text-center text-[16px]" style={{ color: "var(--ink)" }} />
        {t("วัน", "days")}
      </div>
      <button className={`${now.kind === "lifetime" ? "btn-gh" : "btn-cy"} w-full mt-2 !text-[14px]`} disabled={busy} onClick={() => void act("add", t(`ให้ ${days} วันแล้ว`, `Gave ${daysText(days)}`))}>
        {now.kind === "active"
          ? t(`เพิ่ม ${days} วัน เป็นถึง ${planDate(todayStr(end))}`, `Add ${daysText(days)}, through ${planDate(todayStr(end))}`)
          : now.kind === "lifetime"
            ? sure === "add"
              ? t(`กดอีกครั้ง ให้หมดวันที่ ${planDate(todayStr(end))}`, `Tap again: end it ${planDate(todayStr(end))}`)
              : t(`เปลี่ยนจากถาวรเป็นถึง ${planDate(todayStr(end))}`, `Change lifetime to ${planDate(todayStr(end))}`)
            : t(`ให้ ${days} วัน ถึง ${planDate(todayStr(end))}`, `Give ${daysText(days)}, through ${planDate(todayStr(end))}`)}
      </button>
      <div className="flex gap-2 mt-2">
        {now.kind !== "lifetime" && (
          <button className="btn-gh flex-1 !text-[13.5px]" disabled={busy} onClick={() => void act("life", t("ให้ถาวรแล้ว", "Lifetime given"))}>
            {sure === "life" ? t("กดอีกครั้ง ให้ถาวร", "Tap again: lifetime") : t("ให้ถาวร", "Give lifetime")}
          </button>
        )}
        {has && (
          <button className="btn-danger flex-1 !text-[13.5px]" disabled={busy} onClick={() => void act("off", t("ยกเลิกแพลนแล้ว", "Plan cancelled"))}>
            {sure === "off" ? t("กดอีกครั้ง ยกเลิกเลย", "Tap again: cancel") : t("ยกเลิกแพลน", "Cancel plan")}
          </button>
        )}
      </div>
      <p className="text-[12px] mt-3 leading-relaxed" style={{ color: "var(--dim)" }}>
        {t("มีผลตอนเขาเปิดแอปครั้งหน้าที่มีเน็ต ยกเลิกแล้วเขายังจดผลฝึกและดูประวัติได้", "Takes effect next time they open the app online. After cancelling they can still log and see history.")}
      </p>
    </div>
  );
}

function Program({ u, rep, reload }: { u: AdminUser; rep: Report | null; reload: () => Promise<void> }) {
  const { toast } = useApp();
  const p = rep?.program ?? null;
  const [edit, setEdit] = useState<SharedExercise[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const list = edit ?? p?.exercises ?? [];
  const set = (i: number, patch: Partial<SharedExercise>) => setEdit((e) => e!.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  async function send() {
    if (!edit?.length || !p) return;
    setBusy(true);
    try {
      await adminOffer(u.id, encodeProgram({ title: t("ตารางที่ปรับให้แล้ว", "Your adjusted program"), exercises: edit, dayLabels: p.dayLabels }), note.trim().slice(0, 300));
      toast(t("ส่งแล้ว เขาจะเห็นตอนเปิดแอปครั้งหน้า", "Sent. They'll see it next time they open the app."), true);
      setEdit(null);
      setNote("");
      await reload();
    } catch {
      toast(t("ส่งไม่สำเร็จ ลองใหม่อีกครั้ง", "Couldn't send. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="glass">
      <Kicker
        right={
          p ? (
            <button className="text-[13px] font-semibold px-2 py-1.5" style={{ color: edit ? "var(--mut)" : "var(--acc)" }} onClick={() => setEdit(edit ? null : p.exercises.map((x) => ({ ...x })))}>
              {edit ? t("ยกเลิก", "Cancel") : t("ปรับให้เขา", "Adjust")}
            </button>
          ) : undefined
        }
      >
        {t("ตารางของเขา", "Their program")}
      </Kicker>
      {u.offer_at && !edit && <p className="text-[13px] mb-3" style={{ color: "var(--warn)" }}>{t(`ส่งตารางที่ปรับไปเมื่อ ${when(u.offer_at)} เขายังไม่ตอบ`, `Adjusted program sent ${when(u.offer_at)}. No answer yet.`)}</p>}
      {!p && <p className="text-[13.5px]" style={{ color: "var(--mut)" }}>{t("ยังไม่มีตาราง หรือยังไม่ได้เปิดแอปตั้งแต่อัปเดต", "No program yet, or they haven't opened the app since the update.")}</p>}
      {DAYS.filter((d) => list.some((x) => x.day === d)).map((d) => (
        <div key={d} className="mb-4">
          <div className="flex items-baseline gap-2 mb-1">
            <span className="font-disp font-bold text-[16px]">{dayName(d)}</span>
            <span className="text-[12.5px] truncate" style={{ color: "var(--mut)" }}>{p?.dayLabels[d]}</span>
            <span className="flex-1" />
            <span className="text-[12px]" style={{ color: "var(--dim)" }}>{exText(list.filter((x) => x.day === d).length)}</span>
          </div>
          {list.map((x, i) => {
            if (x.day !== d) return null;
            const last = rep?.last[normName(x.name)];
            return (
              <div key={i} className="py-2 hairline">
                <div className="flex items-baseline gap-3 text-[14px]">
                  <span className="min-w-0 flex-1 break-words">{x.name}</span>
                  {!edit && <span className="font-semibold shrink-0">{x.sets} × {repTargetText({ ...x, id: "", order: 0 })}</span>}
                </div>
                {edit ? (
                  <div className="flex items-center gap-1.5 mt-2 text-[13px]" style={{ color: "var(--mut)" }}>
                    <Num value={x.sets} max={20} label={t(`จำนวนเซต ${x.name}`, `Sets, ${x.name}`)} onSet={(v) => set(i, { sets: v })} />
                    {t("เซต", "sets")}
                    <span className="flex-1" />
                    <Num value={x.rmin} max={600} label={t(`ครั้งต่ำสุด ${x.name}`, `Min reps, ${x.name}`)} onSet={(v) => set(i, { rmin: v, rmax: Math.max(v, x.rmax) })} />
                    –
                    <Num value={x.rmax} max={600} label={t(`ครั้งสูงสุด ${x.name}`, `Max reps, ${x.name}`)} onSet={(v) => set(i, { rmax: v, rmin: Math.min(v, x.rmin) })} />
                    {x.type === "time" ? t("วิ", "s") : t("ครั้ง", "reps")}
                    <button className="w-10 h-10 flex items-center justify-center" style={{ color: "var(--bad)" }} aria-label={t(`เอา ${x.name} ออก`, `Remove ${x.name}`)} onClick={() => setEdit(edit.filter((_, k) => k !== i))}>
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                ) : (
                  <div className="text-[12.5px] mt-0.5" style={{ color: "var(--mut)" }}>
                    {last ? `${last.sets.map(([w, r]) => (w ? `${w}×${r}` : r)).join("  ")}${unitKind(x.unit) === "kg" ? "" : ` ${unitName(x.unit)}`} · ${agoText(last.date)}` : t("ยังไม่เคยเล่น", "Not done yet")}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      {edit && (
        <>
          <label className="block text-[12.5px] mb-1" style={{ color: "var(--mut)" }} htmlFor="offer-note">{t("บอกเขาว่าปรับอะไร", "Tell them what changed")}</label>
          <textarea id="offer-note" className="w-full px-3.5 py-3 text-[16px] mb-2" rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-cy w-full" disabled={busy || !edit.length} onClick={() => void send()}>{t("ส่งให้เขากดรับ", "Send for them to accept")}</button>
          <p className="text-[12px] mt-2 leading-relaxed" style={{ color: "var(--dim)" }}>{t("ตารางเดิมของเขาจะไม่เปลี่ยนจนกว่าเขาจะกดรับ ประวัติฝึกไม่หาย", "Their program stays as it is until they accept. No history is lost.")}</p>
        </>
      )}
    </div>
  );
}

const Num = ({ value, max, label, onSet }: { value: number; max: number; label: string; onSet: (v: number) => void }) => (
  <NumberField value={value} min={1} max={max} onCommit={onSet} ariaLabel={label} className="w-14 px-1 py-2 text-center text-[16px]" style={{ color: "var(--ink)" }} />
);

function Manage({ u, reload }: { u: AdminUser; reload: () => Promise<void> }) {
  const { toast } = useApp();
  const banned = u.status === "banned";
  const [name, setName] = useState({ username: u.username, display: u.display_name });
  const [why, setWhy] = useState("");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const changed = name.username !== u.username || name.display !== u.display_name;

  async function act(fn: () => Promise<string>) {
    setBusy(true);
    try {
      toast(await fn());
      await reload();
    } catch {
      toast(t("ทำไม่สำเร็จ ลองใหม่อีกครั้ง", "That didn't work. Try again."));
    } finally {
      setBusy(false);
      setSure(false);
    }
  }
  const input = (label: string, value: string, onChange: (v: string) => void, max: number): ReactNode => (
    <label className="block mb-3">
      <span className="block text-[12.5px] mb-1" style={{ color: "var(--mut)" }}>{label}</span>
      <input className="w-full px-3.5 py-3 text-[16px]" autoCapitalize="none" maxLength={max} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );

  return (
    <>
      <div className="glass">
        <Kicker>{t("เปลี่ยนชื่อ", "Rename")}</Kicker>
        {input(t("ชื่อที่เพื่อนเห็น", "Display name"), name.display, (display) => setName({ ...name, display }), 30)}
        {input(t("ชื่อผู้ใช้", "Username"), name.username, (username) => setName({ ...name, username }), 20)}
        <button
          className="btn-gh w-full !text-[13.5px]"
          disabled={busy || !changed}
          onClick={() =>
            void act(async () => {
              const r = await adminRename(u.id, name.username, name.display);
              return r === "ok" ? t("เปลี่ยนชื่อแล้ว", "Renamed") : r === "taken" ? t("มีคนใช้ชื่อผู้ใช้นี้แล้ว", "That username is taken") : t("ชื่อผู้ใช้ต้องเป็น a-z 0-9 หรือ _ ยาว 3-20 ตัว และชื่อห้ามว่าง", "Username: 3–20 of a–z, 0–9 or _. The name can't be empty.");
            })
          }
        >
          {t("บันทึกชื่อ", "Save name")}
        </button>
      </div>
      <div className="glass">
        <Kicker>{banned ? t("ปลดแบน", "Unban") : t("แบน", "Ban")}</Kicker>
        <p className="text-[13px] mb-3 leading-relaxed" style={{ color: "var(--mut)" }}>
          {banned
            ? t("เขาจะกลับมาสำรองข้อมูลและเห็นเพื่อนได้เหมือนเดิม", "They get backup and friends back.")
            : t("ปิดสำรองข้อมูลและเพื่อน คนอื่นจะไม่เห็นเขา แต่เขายังจดผลฝึกในเครื่องตัวเองได้", "Turns off backup and friends and hides them from others. They can still log on their own device.")}
        </p>
        {!banned && input(t("เหตุผล (เขาจะเห็นข้อความนี้)", "Reason (they will see this)"), why, setWhy, 200)}
        <button
          className={`${banned ? "btn-gh" : "btn-danger"} w-full !text-[13.5px]`}
          disabled={busy || (!banned && !why.trim())}
          onClick={() => (banned || sure ? void act(async () => (await adminBan(u.id, !banned, why), banned ? t("ปลดแบนแล้ว", "Unbanned") : t("แบนแล้ว", "Banned"))) : setSure(true))}
        >
          {banned ? t("ปลดแบน", "Unban") : sure ? t(`กดอีกครั้งเพื่อแบน @${u.username}`, `Tap again to ban @${u.username}`) : t("แบนบัญชีนี้", "Ban this account")}
        </button>
      </div>
    </>
  );
}

const ACTION: Record<string, () => string> = {
  view: () => t("เปิดดู", "Viewed"),
  ban: () => t("แบน", "Banned"),
  unban: () => t("ปลดแบน", "Unbanned"),
  rename: () => t("เปลี่ยนชื่อ", "Renamed"),
  offer: () => t("ส่งตารางให้", "Sent a program to"),
  plan_add: () => t("ให้แพลน", "Gave plan days to"),
  plan_life: () => t("ให้แพลนถาวร", "Gave lifetime to"),
  plan_off: () => t("ยกเลิกแพลน", "Cancelled plan of"),
};

function History() {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof adminHistory>> | null>(null);
  const [on, setOn] = useState(false);
  return (
    <div className="glass">
      <button
        className="w-full flex items-center text-left"
        aria-expanded={on}
        onClick={() => {
          setOn(!on);
          if (!on) adminHistory().then(setRows, () => setRows([]));
        }}
      >
        <span className="panel-title flex-1">{t("บันทึกการดูแล", "Admin log")}</span>
        <span style={{ transform: on ? "rotate(180deg)" : undefined }}><Icon name="chevron" size={14} /></span>
      </button>
      {on && rows && !rows.length && <p className="text-[13px] mt-3" style={{ color: "var(--mut)" }}>{t("ยังไม่มีบันทึก", "Nothing yet")}</p>}
      {on &&
        rows?.map((r, i) => (
          <div key={i} className="flex justify-between gap-3 py-2 text-[13px] hairline">
            <span className="min-w-0 break-words">
              {(ACTION[r.action] ?? (() => r.action))()} @{r.username}
              {r.detail && <span style={{ color: "var(--dim)" }}> · {r.detail}</span>}
            </span>
            <span className="shrink-0" style={{ color: "var(--mut)" }}>{when(r.at)}</span>
          </div>
        ))}
    </div>
  );
}
