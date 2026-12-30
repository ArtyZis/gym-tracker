import type { Seg } from "../AppContext";
import { t } from "../lib/i18n";
import AnalyzerView from "./AnalyzerView";
import HistoryView from "./HistoryView";
import PerformanceView from "./PerformanceView";
import { Segments } from "./ui";

// สามคำถามคนละเรื่องกัน: แข็งแรงขึ้นไหม · ตารางดีไหม · ที่ผ่านมาทำอะไรไปบ้าง
export default function AnalyzeTab({ seg, onSeg }: { seg: "results" | "score" | "history"; onSeg: (s: Seg) => void }) {
  return (
    <>
      <Segments
        value={seg}
        onPick={onSeg}
        items={[
          { id: "results", label: t("ผลฝึก", "Results") },
          { id: "score", label: t("คะแนนตาราง", "Program") },
          { id: "history", label: t("ประวัติ", "History") },
        ]}
      />
      {seg === "results" && <PerformanceView />}
      {seg === "score" && <AnalyzerView />}
      {seg === "history" && <HistoryView />}
    </>
  );
}
