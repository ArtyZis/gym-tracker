import type { ProgramSeg } from "../AppContext";
import { t } from "../lib/i18n";
import AnalyzerView from "./AnalyzerView";
import LibraryView from "./LibraryView";
import ProgramView from "./ProgramView";

const SEGS: { id: ProgramSeg; label: () => string }[] = [
  { id: "plan", label: () => t("ตารางของฉัน", "My program") },
  { id: "library", label: () => t("คลังท่า", "Library") },
  { id: "analyze", label: () => t("วิเคราะห์", "Analyze") },
];

// ทุกอย่างเรื่อง "จัดตาราง" อยู่แท็บเดียว — ดูตาราง หาท่ามาเติม แล้วตรวจว่าดีไหม
export default function ProgramTab({ seg, onSeg }: { seg: ProgramSeg; onSeg: (s: ProgramSeg) => void }) {
  return (
    <>
      <div className="glass-inset flex p-1 mb-3">
        {SEGS.map((s) => (
          <button key={s.id} aria-pressed={seg === s.id} onClick={() => onSeg(s.id)} className="flex-1 py-2.5 rounded-[9px] text-[13px]" style={seg === s.id ? { background: "var(--plate-hi)", color: "var(--ink)", fontWeight: 600 } : { color: "var(--mut)" }}>
            {s.label()}
          </button>
        ))}
      </div>
      {seg === "plan" && <ProgramView />}
      {seg === "library" && <LibraryView />}
      {seg === "analyze" && <AnalyzerView />}
    </>
  );
}
