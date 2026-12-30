import type { Seg } from "../AppContext";
import { t } from "../lib/i18n";
import LibraryView from "./LibraryView";
import ProgramView from "./ProgramView";
import { Segments } from "./ui";

export default function ProgramTab({ seg, onSeg }: { seg: "plan" | "library"; onSeg: (s: Seg) => void }) {
  return (
    <>
      <Segments
        value={seg}
        onPick={onSeg}
        items={[
          { id: "plan", label: t("ตารางของฉัน", "My program") },
          { id: "library", label: t("คลังท่า", "Library") },
        ]}
      />
      {seg === "plan" ? <ProgramView /> : <LibraryView />}
    </>
  );
}
