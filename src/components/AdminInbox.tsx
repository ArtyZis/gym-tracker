// ข้อความจากผู้ใช้ — อยู่เหนือรายชื่อคน เพราะเป็นอย่างเดียวในหน้าผู้ดูแลที่มีคนรออยู่

import { useCallback, useEffect, useState } from "react";
import { useApp } from "../AppContext";
import type { FeedbackRow } from "../lib/cloud";
import { adminFeedback, adminFeedbackDelete, adminFeedbackDone } from "../lib/cloud";
import { readInfo } from "../lib/feedback";
import { t } from "../lib/i18n";
import { OS, failed, when } from "./AdminView";
import { kindName } from "./FeedbackSheet";
import { Kicker } from "./ui";

const FIRST = 3;

export default function AdminInbox({ onOpen }: { onOpen: (userId: string) => void }) {
  const { toast } = useApp();
  const [done, setDone] = useState(false);
  const [rows, setRows] = useState<FeedbackRow[] | null>(null);
  const [all, setAll] = useState(false);
  const [err, setErr] = useState(false);

  const load = useCallback(async () => {
    try {
      setRows(await adminFeedback(done));
      setErr(false);
    } catch {
      setErr(true);
    }
  }, [done]);
  useEffect(() => void load(), [load]);

  async function act(id: number, run: () => Promise<unknown>) {
    try {
      await run();
      setRows((r) => r?.filter((x) => x.id !== id) ?? null);
    } catch {
      toast(failed());
    }
  }

  const shown = all ? rows : rows?.slice(0, FIRST);
  return (
    <div className="glass">
      <Kicker
        right={
          <button className="text-[13px] font-semibold py-1" style={{ color: "var(--mut)" }} onClick={() => { setRows(null); setAll(false); setDone(!done); }}>
            {done ? t("ดูที่ยังไม่จัดการ", "Show open") : t("ดูที่จัดการแล้ว", "Show handled")}
          </button>
        }
      >
        {done ? t("จัดการแล้ว", "Handled") : t("ข้อความจากผู้ใช้", "Messages")}
        {!done && !!rows?.length && <span style={{ color: "var(--acc)" }}> {rows.length}</span>}
      </Kicker>
      {err && (
        <p role="alert" className="text-[13px] py-2" style={{ color: "var(--bad)" }}>
          {failed()} <button className="underline px-1" onClick={() => void load()}>{t("ลองใหม่", "Retry")}</button>
        </p>
      )}
      {rows && !rows.length && !err && (
        <p className="text-[13.5px]" style={{ color: "var(--mut)" }}>
          {done ? t("ยังไม่มีข้อความที่จัดการแล้ว", "Nothing handled yet") : t("ไม่มีข้อความค้าง", "No open messages")}
        </p>
      )}
      {shown?.map((r) => {
        const i = readInfo(r.info);
        return (
          <article key={r.id} className="hairline py-3.5">
            <div className="text-[12.5px]" style={{ color: "var(--mut)" }}>
              <b style={{ color: r.kind === "bug" ? "var(--warn)" : "var(--ink)" }}>{(kindName[r.kind] ?? kindName.other)()}</b> · {when(r.at)}
            </div>
            <p className="text-[15px] leading-relaxed mt-1 whitespace-pre-wrap break-words">{r.body}</p>
            <div className="text-[12.5px] mt-1.5 break-words" style={{ color: "var(--mut)" }}>
              {r.user_id && r.username ? (
                <button className="underline py-1" onClick={() => onOpen(r.user_id!)}>
                  {r.display_name} @{r.username}
                </button>
              ) : (
                t("ไม่ได้ login", "Not logged in")
              )}
              {[OS[i.os] ?? i.os, i.app && `v${i.app}`, i.installed && t("ติดตั้งแล้ว", "installed")].filter(Boolean).map((x) => ` · ${x}`)}
              {r.contact && <span className="block select-all mt-0.5" style={{ color: "var(--ink)" }}>{t("ติดต่อกลับ", "Reply to")}: {r.contact}</span>}
            </div>
            <div className="flex gap-2 mt-2.5">
              <button className="btn-gh flex-1 !py-2.5 !text-[13.5px]" onClick={() => void act(r.id, () => adminFeedbackDone(r.id, !done))}>
                {done ? t("ย้ายกลับ", "Reopen") : t("จัดการแล้ว", "Mark handled")}
              </button>
              <button
                className="btn-gh !px-5 !py-2.5 !text-[13.5px]"
                style={{ color: "var(--bad)" }}
                onClick={() => confirm(t("ลบข้อความนี้ถาวร?", "Delete this message for good?")) && void act(r.id, () => adminFeedbackDelete(r.id))}
              >
                {t("ลบ", "Delete")}
              </button>
            </div>
          </article>
        );
      })}
      {rows && !all && rows.length > FIRST && (
        <button className="w-full py-3 text-[14px] font-semibold hairline" onClick={() => setAll(true)}>
          {t(`ดูอีก ${rows.length - FIRST} ข้อความ`, `Show ${rows.length - FIRST} more`)}
        </button>
      )}
    </div>
  );
}
