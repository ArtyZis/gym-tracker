import { useEffect } from "react";
import type { ReactNode } from "react";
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

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center" style={{ background: "rgba(6,8,8,.78)" }} onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div
        className="rise w-full max-w-[520px] flex flex-col"
        style={{ maxHeight: "88dvh", background: "var(--plate)", borderRadius: "20px 20px 0 0", borderTop: "1px solid var(--edge-hi)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-4 pt-4 pb-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-disp font-bold text-[20px] leading-tight">{title}</h2>
            {sub && (
              <div className="text-[13px] mt-0.5" style={{ color: "var(--mut)" }}>
                {sub}
              </div>
            )}
          </div>
          <button className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl" style={{ background: "var(--well)", border: "1px solid var(--edge)", color: "var(--mut)" }} onClick={onClose} aria-label={t("ปิด", "Close")}>
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="overflow-y-auto px-4" style={{ overscrollBehavior: "contain", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}>
          {children}
        </div>
      </div>
    </div>
  );
}
