// หน้าต่างระบบเต็มจอ — ใช้กับเหตุการณ์ที่ "ควรหยุดผู้ใช้" ไม่ใช่แค่บอกผ่าน
//
// ทำไมไม่ใช้ toast เดิม: toast หายไปใน 2.6 วินาที ซึ่งเร็วกว่าเวลาที่คนหยิบมือถือ
// ขึ้นมาแคปหน้าจอด้วยซ้ำ การทำ PR คือเหตุการณ์ที่คนอยากเก็บไว้อวด ต้องให้เวลาพอ
//
// ใช้กับ 2 เหตุการณ์เท่านั้น (ถ้าใช้พร่ำเพรื่อจะกลายเป็นตัวขวางทาง):
//   PR       — ทำสถิติน้ำหนักใหม่
//   COMPLETE — เล่นครบทุกเซตของวัน

import { useEffect, useState } from "react";
import { t } from "../lib/i18n";

export interface SystemNoticeData {
  kind: "pr" | "complete";
  title: string;
  lines: { label: string; value: string; good?: boolean }[];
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

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center px-6"
      style={{ background: "rgba(10,8,6,.84)", opacity: closing ? 0 : 1, transition: "opacity .2s" }}
      onClick={() => setClosing(true)}
      role="dialog"
      aria-live="polite"
    >
      <div className="glass strike w-full p-5" style={{ maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div className="seg-bar" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => (
            <i key={i} className="on" />
          ))}
        </div>
        <h2 className="font-disp font-bold leading-none mt-4 mb-3 text-[38px]">{notice.title}</h2>
        {notice.lines.map((l, i) => (
          <div key={i} className={`flex items-baseline justify-between gap-3 py-2 text-[14px] ${i ? "hairline" : ""}`}>
            <span style={{ color: "var(--mut)" }}>{l.label}</span>
            <span className="font-mono2 text-right font-semibold" style={{ color: l.good ? "var(--good)" : "var(--ink)" }}>
              {l.value}
            </span>
          </div>
        ))}
        {notice.footer && (
          <p className="text-[12.5px] mt-3 leading-relaxed" style={{ color: "var(--mut)" }}>
            {notice.footer}
          </p>
        )}
        <button className="btn-cy w-full mt-4" onClick={() => setClosing(true)}>
          {t("เยี่ยม", "Nice")}
        </button>
      </div>
    </div>
  );
}
