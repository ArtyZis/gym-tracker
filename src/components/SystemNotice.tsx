// หน้าฉลองเต็มจอ — ใช้กับเหตุการณ์ที่ "ควรหยุดผู้ใช้" ไม่ใช่แค่บอกผ่าน
//
// ทำไมไม่ใช้ toast เดิม: toast หายไปใน 2.6 วินาที ซึ่งเร็วกว่าเวลาที่คนหยิบมือถือ
// ขึ้นมาแคปหน้าจอด้วยซ้ำ การทำ PR คือเหตุการณ์ที่คนอยากเก็บไว้อวด ต้องให้เวลาพอ
//
// ใช้กับ 2 เหตุการณ์เท่านั้น (ถ้าใช้พร่ำเพรื่อจะกลายเป็นตัวขวางทาง):
//   PR       — ทำสถิติน้ำหนักใหม่
//   COMPLETE — เล่นครบทุกเซตของวัน

import { useEffect, useState } from "react";
import { t } from "../lib/i18n";
import { Beetle } from "./Brand";

export interface SystemNoticeData {
  kind: "pr" | "complete";
  title: string;
  /** ตัวเลขใหญ่กลางหน้า — สิ่งเดียวที่ต้องอ่านออกในรูปแคปจอ */
  big?: string;
  lines: { label: string; value: string }[];
  footer?: string;
}

const AUTO_CLOSE_MS = 6000; // นานพอให้แคปหน้าจอทัน แต่ไม่ขวางจนรำคาญ

export default function SystemNotice({ notice, onClose }: { notice: SystemNoticeData | null; onClose: () => void }) {
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (!notice) return;
    setClosing(false);
    const t = window.setTimeout(() => setClosing(true), AUTO_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    if (!closing) return;
    const t = window.setTimeout(onClose, 220);
    return () => window.clearTimeout(t);
  }, [closing, onClose]);

  if (!notice) return null;
  const pr = notice.kind === "pr";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-6"
      style={{ background: "rgba(6,8,8,.84)", opacity: closing ? 0 : 1, transition: "opacity .2s" }}
      onClick={() => setClosing(true)}
      role="dialog"
      aria-live="polite"
    >
      <div className={`strike w-full px-6 pb-6 rounded-[30px] ${pr ? "jewel" : ""}`} style={{ maxWidth: 380, ...(pr ? {} : { background: "var(--acc)", color: "var(--on-acc)" }) }} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center pt-3 -mb-1">
          <Beetle size={190} color="currentColor" pose="fly" />
        </div>
        <h2 className="font-disp font-bold leading-none mb-1 text-[50px]">{notice.title}</h2>
        {notice.big && <div className="font-disp font-bold text-[74px] leading-[.95]">{notice.big}</div>}
        {notice.lines.map((l, i) => (
          <div key={i} className="flex items-baseline justify-between gap-3 py-2 text-[14.5px]" style={{ borderTop: "1.5px solid #00000024" }}>
            <span style={{ opacity: 0.75 }}>{l.label}</span>
            <b className="text-right font-semibold">{l.value}</b>
          </div>
        ))}
        {notice.footer && <p className="text-[13.5px] mt-1 leading-relaxed">{notice.footer}</p>}
        <button className="w-full mt-4 py-3.5 rounded-full font-semibold text-[15px]" style={{ background: "#0c0e0f", color: "#f3f6ef" }} onClick={() => setClosing(true)}>
          {t("เยี่ยม", "Nice")}
        </button>
      </div>
    </div>
  );
}
