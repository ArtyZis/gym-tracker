// เครื่องมือจัดตารางที่นานๆ ใช้ที — ซ่อนไว้หลังปุ่มเดียว หน้าตารางจะได้มีแต่ตาราง

import { useState } from "react";
import { useApp } from "../AppContext";
import type { DayKey } from "../lib/store";
import { activeDays as slotsOf, slotName } from "../lib/loop";
import { exText, t } from "../lib/i18n";
import GoalPrograms from "./GoalPrograms";
import ImportProgramCard from "./ImportProgramCard";
import LoopCard from "./LoopCard";
import SavedProgramsCard from "./SavedProgramsCard";
import SeedWeightsCard from "./SeedWeightsCard";
import Sheet from "./Sheet";
import { FieldLabel } from "./ui";

export type Tool = "goal" | "import" | "saved" | "move" | "loop" | "seed";

const TOOLS: { id: Tool; name: () => string; desc: () => string }[] = [
  { id: "goal", name: () => t("อยากได้หุ่นแบบไหน", "Pick the look you want"), desc: () => t("ตารางพร้อมใช้ เลือกจากหุ่นที่ชอบ", "Ready-made programs, chosen by physique") },
  { id: "import", name: () => t("นำเข้าตาราง", "Import a program"), desc: () => t("วางข้อความทั้งตารางทีเดียว", "Paste a whole program as text") },
  { id: "saved", name: () => t("ตารางที่เก็บไว้", "Saved programs"), desc: () => t("เก็บหลายชุดแล้วสลับใช้", "Keep several and switch between them") },
  { id: "move", name: () => t("ย้ายหรือสลับวัน", "Move or swap days"), desc: () => t("ยกท่าทั้งวันไปไว้อีกวัน", "Send a whole day to another day") },
  { id: "loop", name: () => t("ฝึกวนเป็นรอบ", "Rotating cycle"), desc: () => t("สำหรับคนที่วันว่างไม่ตรงกันทุกสัปดาห์", "For weeks that never look the same") },
  { id: "seed", name: () => t("ตั้งน้ำหนักเริ่มต้น", "Starting weights"), desc: () => t("ประเมินทุกท่าจาก 4 ท่าหลัก", "Estimate every lift from four") },
];

export default function ProgramTools({ open, onClose }: { open?: Tool; onClose: () => void }) {
  const [tool, setTool] = useState<Tool | undefined>(open);
  const cur = TOOLS.find((x) => x.id === tool);

  return (
    <Sheet title={cur ? cur.name() : t("เครื่องมือ", "Tools")} onClose={onClose}>
      {!tool &&
        TOOLS.map((x) => (
          <button key={x.id} className="hairline first:border-0 w-full text-left py-3.5 flex items-center gap-3" onClick={() => setTool(x.id)}>
            <span className="flex-1 min-w-0">
              <b className="block text-[15px] font-semibold">{x.name()}</b>
              <span className="block text-[12.5px] mt-0.5" style={{ color: "var(--mut)" }}>
                {x.desc()}
              </span>
            </span>
            <span style={{ color: "var(--dim)" }}>›</span>
          </button>
        ))}
      {tool === "goal" && <GoalPrograms onDone={onClose} />}
      {tool === "import" && <ImportProgramCard onDone={onClose} />}
      {tool === "saved" && <SavedProgramsCard />}
      {tool === "move" && <MoveDays />}
      {tool === "loop" && <LoopCard />}
      {tool === "seed" && <SeedWeightsCard />}
    </Sheet>
  );
}

function MoveDays() {
  const { data, update, toast } = useApp();
  const days = slotsOf(data);
  const [moveFrom, setMoveFrom] = useState<DayKey>(days[0]);
  const [moveTo, setMoveTo] = useState<DayKey>(days[1] ?? days[0]);
  const inputCls = "w-full px-3.5 py-2.5 text-[15px]";
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 mb-2.5">
        <div>
          <FieldLabel>{t("จากวัน", "From")}</FieldLabel>
          <select className={inputCls} value={moveFrom} onChange={(e) => setMoveFrom(e.target.value as DayKey)}>
            {slotsOf(data).map((d) => (
              <option key={d} value={d}>
                {slotName(data, d)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <FieldLabel>{t("ไปวัน", "To")}</FieldLabel>
          <select className={inputCls} value={moveTo} onChange={(e) => setMoveTo(e.target.value as DayKey)}>
            {slotsOf(data).map((d) => (
              <option key={d} value={d}>
                {slotName(data, d)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          className="btn-gh w-full !text-[12.5px]"
          onClick={() => {
            if (moveFrom === moveTo) {
              toast(t("เลือกคนละวัน", "Pick two different days"));
              return;
            }
            let count = 0;
            update((d) => {
              d.exercises.forEach((e) => {
                if (e.day === moveFrom) {
                  e.day = moveTo;
                  count++;
                }
              });
            });
            toast(
              count
                ? t(`ย้าย ${count} ท่าไป${slotName(data, moveTo)}แล้ว`, `Moved ${exText(count)} to ${slotName(data, moveTo)}`)
                : t("วันนั้นไม่มีท่า", "That day has no exercises"),
            );
          }}
        >
          {t("ย้ายไปทับ", "Move over")}
        </button>
        {/* สลับสองวันเข้าหากัน — ใช้บ่อยกว่าย้ายทับ เพราะตารางจริงมักแค่ "วันนี้ไม่ว่าง
            ขอสลับกับอีกวัน" ถ้าใช้ย้ายทับต้องทำ 3 ขั้น (ย้ายไปวันว่าง -> ย้ายกลับ -> ย้ายอีกที)
            และเสี่ยงท่าสองวันไปกองรวมกันถ้าพลาดลำดับ */}
        <button
          className="btn-cy w-full !text-[12.5px]"
          onClick={() => {
            if (moveFrom === moveTo) {
              toast(t("เลือกคนละวัน", "Pick two different days"));
              return;
            }
            let a = 0;
            let b = 0;
            update((d) => {
              d.exercises.forEach((e) => {
                if (e.day === moveFrom) {
                  e.day = moveTo;
                  a++;
                } else if (e.day === moveTo) {
                  e.day = moveFrom;
                  b++;
                }
              });
              // ชื่อวันต้องสลับตามด้วย ไม่งั้นวันที่เป็น Push จะยังเขียนว่า Pull
              const la = d.dayLabels[moveFrom] ?? "";
              d.dayLabels[moveFrom] = d.dayLabels[moveTo] ?? "";
              d.dayLabels[moveTo] = la;
            });
            toast(
              a + b
                ? t(
                    `สลับ${slotName(data, moveFrom)} ↔ ${slotName(data, moveTo)} แล้ว`,
                    `Swapped ${slotName(data, moveFrom)} ↔ ${slotName(data, moveTo)}`,
                  )
                : t("ทั้งสองวันไม่มีท่า", "Neither day has exercises"),
            );
          }}
        >
          {t("สลับกัน ⇄", "Swap ⇄")}
        </button>
      </div>
    </div>
  );
}
