// ฟอร์มเพิ่ม/แก้ท่า — เปิดเป็นแผ่นจากหน้าตารางตรงท่าที่กด ไม่ต้องไปหาที่หน้าอื่น

import { useMemo, useState } from "react";
import { useApp } from "../AppContext";
import type { Exercise, ExType } from "../lib/store";
import { exercisesForDay, normName, uid } from "../lib/store";
import { equipName, muscleName } from "../lib/muscles";
import { EXERCISE_COUNT, findTemplate, incFor, isMachineEx, searchExercises, tipOf, unitFor } from "../lib/exerciseDB";
import { activeDays as slotsOf, slotName } from "../lib/loop";
import { isEN, t } from "../lib/i18n";
import { defaultStep, setGear, stampUnit, unitKind, withKnownGear } from "../lib/units";
import type { Gear } from "./GearSheet";
import { GearFields } from "./GearSheet";
import Sheet from "./Sheet";
import { Chip, FieldLabel, NumberField, selectAllOnFocus } from "./ui";

export type ExerciseDraft = Omit<Exercise, "id" | "order"> & Partial<Pick<Exercise, "id" | "order">>;

export default function ExerciseEditor({ initial, onClose }: { initial: ExerciseDraft; onClose: () => void }) {
  const { data, update, toast } = useApp();
  const [draft, setDraft] = useState<ExerciseDraft>(initial);
  const [gear, setGearState] = useState<Gear>({ kind: unitKind(initial.unit), inc: initial.inc ?? 2.5, relabel: false });
  const [touched, setTouched] = useState(false); // ผู้ใช้เลือกหน่วยหรือสเต็ปเองแล้ว
  const editingId = initial.id;
  const inputCls = "w-full px-3.5 py-2.5 text-[15px]";

  return (
    <Sheet title={editingId ? t("แก้ท่า", "Edit exercise") : t("เพิ่มท่าเอง", "Add your own")} sub={initial.name || undefined} onClose={onClose}>
        <ExerciseSearchField
          onPick={(patch) => {
            const next = { ...draft, ...patch, day: draft.day, id: draft.id, order: draft.order };
            const known = withKnownGear(data, next);
            setDraft({ ...next, unit: known.unit });
            setGearState({ kind: unitKind(known.unit), inc: known.inc ?? 2.5, relabel: false });
          }}
        />

        <FieldLabel>{t("ชื่อท่า", "Exercise name")}</FieldLabel>
        <input
          className={inputCls + " mb-2.5"}
          value={draft.name || ""}
          placeholder={t("เช่น Cable Fly", "e.g. Cable Fly")}
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
        {findTemplate(draft.name || "") && (
          <p className="text-[12.5px] -mt-1.5 mb-2.5 leading-relaxed" style={{ color: "var(--mut)" }}>
            {tipOf(findTemplate(draft.name || "")!)}
          </p>
        )}
        <FieldLabel>{t("ฝึกวันไหน", "Which day")}</FieldLabel>
        <div className="flex flex-wrap gap-1.5 mb-2.5">
          {slotsOf(data).map((d) => (
            <Chip key={d} on={draft.day === d} onClick={() => setDraft({ ...draft, day: d })}>
              {slotName(data, d)}
            </Chip>
          ))}
        </div>
        <FieldLabel>{t("วัดผลด้วยอะไร", "Measured by")}</FieldLabel>
        <div className="flex gap-1.5 mb-2.5">
          {(
            [
              ["weight", t("น้ำหนัก", "Weight")],
              ["bodyweight", t("น้ำหนักตัว", "Bodyweight")],
              ["time", t("จับเวลา", "Time")],
            ] as [ExType, string][]
          ).map(([kind, label]) => (
            <Chip key={kind} on={draft.type === kind} onClick={() => setDraft({ ...draft, type: kind })}>
              {label}
            </Chip>
          ))}
        </div>
        {draft.type === "weight" && (
          <>
            <FieldLabel>{t("ประเภทน้ำหนัก", "Weight type")}</FieldLabel>
            <div className="flex gap-1.5 mb-2.5">
              <Chip
                on={!draft.machine}
                onClick={() => {
                  setDraft({ ...draft, machine: false });
                  if (gear.kind === "plate") setGearState({ kind: "kg", inc: 2.5, relabel: false });
                }}
              >
                {t("ฟรีเวท (บาร์/ดัมเบล)", "Free weight (bar/dumbbell)")}
              </Chip>
              <Chip
                on={!!draft.machine}
                onClick={() => {
                  // "kg/ข้าง" คือหน่วยที่ผู้ใช้เดิมเคยพิมพ์ไว้ — เทียบข้อมูลเก่า ไม่ใช่ข้อความบนจอ
                  setDraft({ ...draft, machine: true, unit: draft.unit?.includes("ข้าง") ? "kg" : draft.unit || "kg" }); // i18n-ok
                  if (gear.inc === 2.5) setGearState({ ...gear, inc: defaultStep(gear.kind, "", true) });
                }}
              >
                {t("เครื่อง (machine)", "Machine")}
              </Chip>
            </div>
          </>
        )}
        <div className="grid grid-cols-2 gap-2 mb-2.5">
          <div>
            <FieldLabel>{t("เซต", "Sets")}</FieldLabel>
            <NumberField
              className={inputCls}
              value={draft.sets ?? 3}
              min={1}
              max={20}
              onCommit={(v) => setDraft({ ...draft, sets: v })}
            />
          </div>
        </div>
        {!(draft.type === "bodyweight" && draft.amrap) && (
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <div>
              <FieldLabel>{draft.type === "time" ? t("วิ ต่ำสุด", "Min seconds") : t("ครั้งต่ำสุด", "Min reps")}</FieldLabel>
              <NumberField
                className={inputCls}
                value={draft.rmin ?? 8}
                min={1}
                max={999}
                onCommit={(v) => setDraft({ ...draft, rmin: v })}
              />
            </div>
            <div>
              <FieldLabel>{draft.type === "time" ? t("วิ สูงสุด", "Max seconds") : t("ครั้งสูงสุด", "Max reps")}</FieldLabel>
              <NumberField
                className={inputCls}
                value={draft.rmax ?? 12}
                min={1}
                max={999}
                onCommit={(v) => setDraft({ ...draft, rmax: v })}
              />
            </div>
          </div>
        )}
        {draft.type === "weight" && <GearFields ex={draft} gear={gear} onChange={(g) => (setTouched(true), setGearState(g))} />}
        {draft.type === "bodyweight" && (
          <label className="flex items-center gap-2.5 mb-3 text-[13px]">
            <input
              type="checkbox"
              checked={!!draft.amrap}
              onChange={(e) => setDraft({ ...draft, amrap: e.target.checked })}
              style={{ width: "auto" }}
            />
            {t("ทำให้สุดแรง (ไม่กำหนดช่วงครั้ง)", "Go to failure (no rep range)")}
          </label>
        )}
        <div className="mb-2.5">
          <FieldLabel>{t("เวลาพัก (วิ) — เว้นว่าง = ให้ระบบแนะนำ", "Rest (sec) — leave blank to use the suggestion")}</FieldLabel>
          <input
            type="number"
            onFocus={selectAllOnFocus}
            className={inputCls}
            value={draft.restSec ?? ""}
            placeholder={t("อัตโนมัติ", "Auto")}
            onChange={(e) => {
              const v = e.target.value.trim();
              setDraft({ ...draft, restSec: v ? Math.max(10, +v) : undefined });
            }}
          />
        </div>
        <div className="flex gap-2">
          <button
            className="btn-cy flex-1 !text-[13px]"
            onClick={() => {
              if (!draft?.name?.trim()) {
                toast(t("ใส่ชื่อท่าก่อน", "Give it a name first"));
                return;
              }
              // พิมพ์ชื่อท่าที่มีอยู่แล้วโดยไม่ได้แตะหน่วย = เครื่องเดิม อย่าไปล้างค่าที่ตั้งไว้
              const twin = normName(draft.name) !== normName(initial.name ?? "") && !touched ? data.exercises.find((e) => e.id !== editingId && e.type === "weight" && normName(e.name) === normName(draft.name!)) : undefined;
              const g = twin ? { kind: unitKind(twin.unit), inc: twin.inc ?? 2.5, relabel: false } : gear;
              update((d) => {
                if (editingId) {
                  const ex = d.exercises.find((e) => e.id === editingId);
                  if (ex) {
                    if (unitKind(ex.unit) !== unitKind(draft.unit)) stampUnit(d.history[ex.id], ex.unit);
                    Object.assign(ex, draft, { id: editingId });
                  }
                  if (draft.type === "weight") setGear(d, draft.name, g.kind, g.inc, g.relabel);
                } else {
                  d.exercises.push({ ...(draft as Exercise), id: uid(), order: exercisesForDay(d, draft.day).length });
                  if (draft.type === "weight") setGear(d, draft.name, g.kind, g.inc, g.relabel);
                }
              });
              toast(editingId ? t("แก้ไขแล้ว", "Saved") : t("เพิ่มท่าแล้ว", "Exercise added"));
              onClose();
            }}
          >
            {editingId ? t("บันทึกการแก้ไข", "Save changes") : t("เพิ่มท่านี้", "Add exercise")}
          </button>
          <button
            className="btn-gh flex-1 !text-[13px]"
            onClick={onClose}
          >
            {t("ยกเลิก", "Cancel")}
          </button>
        </div>
    </Sheet>
  );
}

// ช่องค้นหาท่าจากคลัง — เลือกแล้วกรอกฟอร์มให้ทั้งชุด (ชื่อ ชนิด เซต เรป หน่วย ระยะขยับ)
function ExerciseSearchField({ onPick }: { onPick: (patch: Partial<ExerciseDraft>) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => (q.trim() ? searchExercises(q, 8) : []), [q]);

  return (
    <div className="mb-3">
      <FieldLabel>{t(`ค้นจากคลังท่า (${EXERCISE_COUNT} ท่า)`, `Search the library (${EXERCISE_COUNT} exercises)`)}</FieldLabel>
      <input
        className="w-full px-3.5 py-2.5 text-[14px]"
        /* ค้นภาษาไทยได้เสมอแม้ตั้ง UI เป็นอังกฤษ — คนไทยที่สลับภาษายังพิมพ์ "อก" ค้นอยู่
           ฝั่งอังกฤษจึงจงใจมีตัวอย่างไทยติดไว้ ให้รู้ว่ายังพิมพ์ไทยได้ */
        placeholder={t("พิมพ์ไทยหรืออังกฤษ เช่น หลัง, อก, ทีบาร์, squat", "Type in English or Thai — e.g. squat, bench, หลัง, อก")} // i18n-ok
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
      />
      {open && results.length > 0 && (
        <div className="glass-inset mt-1.5 max-h-[220px] overflow-y-auto">
          {results.map((tpl) => (
            <button
              key={tpl.name}
              className="w-full text-left px-3 py-2 hairline first:border-0 active:scale-[.99] transition-transform"
              onClick={() => {
                onPick({
                  name: tpl.name,
                  type: tpl.type,
                  sets: tpl.sets,
                  rmin: tpl.rmin,
                  rmax: tpl.rmax,
                  amrap: tpl.amrap ?? false,
                  unit: unitFor(tpl),
                  inc: incFor(tpl),
                  machine: isMachineEx(tpl),
                });
                setQ("");
                setOpen(false);
              }}
            >
              <span className="block text-[13px]">
                {tpl.name}
                {isMachineEx(tpl) ? t(" · เครื่อง", " · machine") : ""}
              </span>
              {/* ชื่อไทยมีไว้ให้คนไทยรู้ว่าท่านี้คือท่าอะไร — โหมดอังกฤษไม่ต้องแสดง
                  เพราะชื่ออังกฤษด้านบนคือชื่อจริงอยู่แล้ว บรรทัดนี้จะกลายเป็นขยะ */}
              {!isEN() && (
                <span className="block text-[12.5px]" style={{ color: "var(--mut)" }}>
                  {tpl.th}
                </span>
              )}
              <span className="block font-mono2 text-[11px] mt-0.5" style={{ color: "var(--dim)" }}>
                {tpl.pri.map((m) => muscleName(m)).join("/")} ·{" "}
                {tpl.equip.map((e) => equipName(e)).slice(0, 2).join("+")} · {tpl.sets}×
                {tpl.amrap ? t("สุดแรง", "AMRAP") : `${tpl.rmin}-${tpl.rmax}`}
              </span>
            </button>
          ))}
        </div>
      )}
      {open && q.trim() && results.length === 0 && (
        <p className="text-[12.5px] mt-1.5" style={{ color: "var(--dim)" }}>
          {t("ไม่เจอในคลัง — พิมพ์ชื่อเองในช่องด้านล่างได้", "Not in the library — just type your own name below")}
        </p>
      )}
    </div>
  );
}

