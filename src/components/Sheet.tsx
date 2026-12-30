import { useEffect } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { t } from "../lib/i18n";
import { Icon } from "./ui";

/** แผ่นเลื่อนขึ้นจากล่าง — นิ้วโป้งเอื้อมถึง แตะพื้นหลังหรือกด Esc เพื่อปิด */
export default function Sheet({ title, sub, onClose, children }: { title: string; sub?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", esc);
    return () => {
      document.body.style.overflow = old;
      window.removeEventListener("keydown", esc);
    };
  }, [onClose]);

  // ย้ายไปอยู่ใต้ body — ถ้าอยู่ในหน้า แอนิเมชันของหน้าจะพาแผ่นนี้เลื่อนตามไปด้วย
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center fade" style={{ background: "rgba(6,8,8,.78)" }} onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="slide-up w-full max-w-[520px] flex flex-col" style={{ maxHeight: "90dvh", background: "var(--plate)", borderRadius: "26px 26px 0 0" }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start gap-3 px-5 pt-5 pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-disp font-bold text-[25px] leading-tight">{title}</h2>
            {sub && (
              <div className="text-[13px] mt-0.5" style={{ color: "var(--mut)" }}>
                {sub}
              </div>
            )}
          </div>
          <button className="w-10 h-10 shrink-0 flex items-center justify-center rounded-full" style={{ background: "var(--well)", color: "var(--mut)" }} onClick={onClose} aria-label={t("ปิด", "Close")}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="sheet-body overflow-y-auto px-5" style={{ overscrollBehavior: "contain", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
