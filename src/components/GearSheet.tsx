// ตั้งหน่วยกับสเต็ปน้ำหนักของเครื่อง — เปิดจากการ์ดท่าตอนยืนอยู่หน้าเครื่อง ไม่ต้องไปหาในหน้าตาราง

import { useState } from "react";
import { useApp } from "../AppContext";
import type { Exercise } from "../lib/store";
import { normName } from "../lib/store";
import { findTemplate } from "../lib/exerciseDB";
import type { WeightKind } from "../lib/units";
import { KINDS, defaultStep, lastLogged, setGear, unitKind, unitName } from "../lib/units";
import { t } from "../lib/i18n";
import Sheet from "./Sheet";
import { Chip, FieldLabel, NumberField } from "./ui";

export interface Gear {
  kind: WeightKind;
  inc: number;
  /** เลขที่จดไว้ก่อนหน้าเป็นหน่วยใหม่อยู่แล้ว */
  relabel: boolean;
}

const KIND_LABEL: Record<WeightKind, () => string> = {
  kg: () => "kg",
  lb: () => t("ปอนด์ (lb)", "Pounds (lb)"),
  plate: () => t("เลขแผ่น", "Plate number"),
};

const STEPS = (kind: WeightKind, machine: boolean): number[] => (kind === "lb" ? (machine ? [5, 10, 15, 20] : [2.5, 5, 10]) : machine ? [2.5, 5, 7, 10] : [1, 2, 2.5, 5]);

export function GearFields({ ex, gear, onChange }: { ex: Pick<Exercise, "name" | "machine" | "unit">; gear: Gear; onChange: (g: Gear) => void }) {
  const { data } = useApp();
  // เลขแผ่นมีความหมายเฉพาะเครื่องที่เสียบหมุด บาร์กับดัมเบลไม่มี
  const tpl = findTemplate(ex.name);
  const machine = ex.machine === true;
  const kinds = KINDS.filter((k) => k !== "plate" || machine || !tpl || gear.kind === "plate");
  const last = unitKind(ex.unit) !== gear.kind ? lastLogged(data, ex.name) : null;
  const now = gear.kind === "kg" ? "kg" : unitName(gear.kind);

  return (
    <>
      <FieldLabel>{machine ? t("เลขบนเครื่องเป็นหน่วยไหน", "What do the numbers on the machine mean?") : t("จดเป็นหน่วยไหน", "Unit")}</FieldLabel>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {kinds.map((k) => (
          <Chip key={k} on={gear.kind === k} onClick={() => k !== gear.kind && onChange({ kind: k, inc: defaultStep(k, ex.name, machine), relabel: false })}>
            {KIND_LABEL[k]()}
          </Chip>
        ))}
      </div>

      {gear.kind === "plate" ? (
        <p className="text-[13.5px] leading-relaxed mb-3" style={{ color: "var(--mut)" }}>
          {t(
            "เสียบหมุดที่แผ่นไหนก็จดเลขนั้น เช่น แผ่นที่ 7 จด 7 ปุ่มบวกลบขยับทีละ 1 แผ่น ท่านี้จะไม่ถูกนับในน้ำหนักรวมของวัน เพราะไม่รู้ว่าแผ่นหนักเท่าไหร่",
            "Log the plate your pin is in: 7th plate, log 7. Plus and minus move one plate. This exercise is left out of the day's total weight, since we don't know what a plate weighs.",
          )}
        </p>
      ) : (
        <>
          <FieldLabel>{t("ขยับทีละ", "Moves up by")}</FieldLabel>
          <div className="flex flex-wrap items-center gap-1.5 mb-2">
            {STEPS(gear.kind, machine).map((v) => (
              <Chip key={v} on={gear.inc === v} onClick={() => onChange({ ...gear, inc: v })}>
                {v}
              </Chip>
            ))}
            <NumberField className="w-[76px] px-2 py-2 text-[16px] text-center" value={gear.inc} decimals={2} step="any" min={0.25} max={100} ariaLabel={t("ขยับทีละ พิมพ์เอง", "Custom step")} onCommit={(v) => onChange({ ...gear, inc: v })} />
            <span className="text-[13px]" style={{ color: "var(--mut)" }}>
              {now}
            </span>
          </div>
          {machine && (
            <p className="text-[12.5px] leading-relaxed mb-3" style={{ color: "var(--mut)" }}>
              {t("ดูเลขสองแผ่นที่ติดกันแล้วลบกัน เช่น 12 กับ 19 คือขยับทีละ 7", "Take two neighbouring plates and subtract: 12 and 19 means it moves by 7")}
            </p>
          )}
        </>
      )}

      {last && (
        <div className="mb-3">
          <FieldLabel>{t(`ที่จดไว้ก่อนหน้า (ล่าสุด ${last.weight} × ${last.reps ?? 0}) เป็นหน่วยไหน`, `Your earlier logs (last ${last.weight} × ${last.reps ?? 0}) were in`)}</FieldLabel>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={!gear.relabel} onClick={() => onChange({ ...gear, relabel: false })}>
              {t(`${unitName(ex.unit)} จริง เริ่มนับใหม่`, `Really ${unitName(ex.unit)}, start fresh`)}
            </Chip>
            <Chip on={gear.relabel} onClick={() => onChange({ ...gear, relabel: true })}>
              {t(`เป็น${now}อยู่แล้ว`, `Already ${now}`)}
            </Chip>
          </div>
          <p className="text-[12.5px] leading-relaxed mt-1.5" style={{ color: "var(--mut)" }}>
            {t("ประวัติเดิมไม่ถูกลบทั้งสองแบบ", "Your history is kept either way")}
          </p>
        </div>
      )}
    </>
  );
}

export default function GearSheet({ ex, onClose }: { ex: Exercise; onClose: (changed: boolean) => void }) {
  const { data, update, toast } = useApp();
  const [gear, setGearState] = useState<Gear>({ kind: unitKind(ex.unit), inc: ex.inc ?? 2.5, relabel: false });
  const days = data.exercises.filter((e) => normName(e.name) === normName(ex.name)).length;

  return (
    <Sheet title={t("ตั้งค่าน้ำหนัก", "Weight setup")} sub={ex.name} onClose={() => onClose(false)}>
      <GearFields ex={ex} gear={gear} onChange={setGearState} />
      <button
        className="btn-cy w-full"
        onClick={() => {
          update((d) => setGear(d, ex.name, gear.kind, gear.inc, gear.relabel));
          toast(t("ตั้งค่าแล้ว", "Saved"));
          onClose(true);
        }}
      >
        {days > 1 ? t(`ใช้กับท่านี้ทั้ง ${days} วัน`, `Use on all ${days} days`) : t("ใช้ค่านี้", "Use this")}
      </button>
    </Sheet>
  );
}
