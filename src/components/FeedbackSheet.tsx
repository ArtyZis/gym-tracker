// ส่งข้อความถึงผู้ดูแล — ช่องเดียวที่ต้องกรอกคือสิ่งที่อยากบอก

import { useState } from "react";
import type { FormEvent } from "react";
import { useApp } from "../AppContext";
import { sendFeedback } from "../lib/cloud";
import type { FeedbackKind } from "../lib/feedback";
import { KINDS, MAX_BODY, MAX_CONTACT, feedbackInfo } from "../lib/feedback";
import { t } from "../lib/i18n";
import { errText } from "./FriendsView";
import Sheet from "./Sheet";
import { Chip, FieldLabel } from "./ui";

export const kindName: Record<FeedbackKind, () => string> = {
  bug: () => t("เจอปัญหา", "Problem"),
  idea: () => t("อยากได้เพิ่ม", "Suggestion"),
  other: () => t("เรื่องอื่น", "Other"),
};

// เผลอปิดแผ่นหรือส่งไม่ผ่านแล้วเปิดใหม่ ข้อความต้องยังอยู่
let draft: { kind: FeedbackKind; body: string; contact: string } = { kind: "bug", body: "", contact: "" };

export default function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const { cloud, toast } = useApp();
  const [f, setF] = useState(draft);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const name = cloud.uid ? cloud.profile?.username : null;
  const set = (x: Partial<typeof draft>) => setF((draft = { ...f, ...x }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!f.body.trim()) return setErr(t("พิมพ์สิ่งที่อยากบอกก่อน", "Write something first"));
    setBusy(true);
    setErr("");
    try {
      await sendFeedback(f.kind, f.body.trim(), f.contact.trim(), feedbackInfo());
      draft = { kind: "bug", body: "", contact: "" };
      toast(t("ส่งถึงทีมแล้ว ขอบคุณมาก", "Sent. Thank you!"), true);
      onClose();
    } catch (x) {
      setErr(errText(x));
      setBusy(false);
    }
  }

  return (
    <Sheet title={t("บอกทีม DYNAST", "Tell the DYNAST team")} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="flex gap-1.5 mb-3">
          {KINDS.map((k) => (
            <Chip key={k} on={f.kind === k} onClick={() => set({ kind: k })}>
              {kindName[k]()}
            </Chip>
          ))}
        </div>
        <textarea
          className="w-full px-3.5 py-3 text-[16px] min-h-[140px] leading-relaxed"
          value={f.body}
          maxLength={MAX_BODY}
          onChange={(e) => set({ body: e.target.value })}
          aria-label={t("ข้อความ", "Message")}
          placeholder={f.kind === "bug" ? t("กำลังทำอะไรอยู่ แล้วเกิดอะไรขึ้น", "What were you doing, and what happened?") : f.kind === "idea" ? t("อยากให้แอปทำอะไรได้", "What should the app do?") : t("อยากบอกอะไรก็บอกได้เลย", "Anything on your mind")}
        />
        <div className="mt-3">
          <FieldLabel>{t("ไลน์หรืออีเมล ถ้าอยากให้ติดต่อกลับ (ไม่ใส่ก็ได้)", "LINE or email if you'd like a reply (optional)")}</FieldLabel>
          <input className="w-full px-3.5 py-3 text-[16px]" value={f.contact} maxLength={MAX_CONTACT} autoCapitalize="none" autoCorrect="off" onChange={(e) => set({ contact: e.target.value })} />
        </div>
        <p className="text-[12.5px] leading-relaxed my-3" style={{ color: "var(--mut)" }}>
          {name
            ? t(`ส่งพร้อมชื่อผู้ใช้ @${name} รุ่นแอป และชนิดเครื่อง`, `Sent with your username @${name}, app version and device type.`)
            : t("ส่งพร้อมรุ่นแอปและชนิดเครื่องเท่านั้น ไม่มีตารางหรือประวัติฝึก", "Sent with your app version and device type only. No program or training history.")}
        </p>
        {err && (
          <p role="alert" className="text-[13.5px] mb-3" style={{ color: "var(--bad)" }}>
            {err}
          </p>
        )}
        <button className="btn-cy w-full !text-[16px]" disabled={busy}>
          {busy ? t("กำลังส่ง…", "Sending…") : t("ส่ง", "Send")}
        </button>
      </form>
    </Sheet>
  );
}
