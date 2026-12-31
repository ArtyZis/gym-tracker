// ตารางของฉัน — ดูและแก้ที่เดียวกัน กด "แก้" แล้วปุ่มโผล่ข้างท่าแต่ละท่าเลย
// เดิมต้องออกไปแก้ในแท็บจัดการ ซึ่งเป็นรายการท่าซ้ำอีกชุดหนึ่ง

import { useState } from "react";
import type { ReactNode } from "react";
import { useApp } from "../AppContext";
import type { DayKey, Exercise } from "../lib/store";
import { DAYS, archiveOne, exercisesForDay, repTargetText } from "../lib/store";
import { activeDays as slotsOf, cycleLen, slotName, todaySlot } from "../lib/loop";
import { exText, setsText, t } from "../lib/i18n";
import { Beetle } from "./Brand";
import ExerciseEditor from "./ExerciseEditor";
import type { ExerciseDraft } from "./ExerciseEditor";
import ExercisePicker from "./ExercisePicker";
import ProgramTools from "./ProgramTools";
import type { Tool } from "./ProgramTools";
import { Icon, Kicker } from "./ui";

const blank = (day: DayKey): ExerciseDraft => ({ name: "", day, type: "weight", sets: 3, rmin: 8, rmax: 12, inc: 2.5, unit: "kg", amrap: false });

export default function ProgramView() {
  const { data, update, toast, guide, goTab } = useApp();
  const [addTo, setAddTo] = useState<DayKey | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ExerciseDraft | null>(null);
  const [tools, setTools] = useState<{ open?: Tool } | null>(null);
  const slots = slotsOf(data);
  const filled = slots.filter((d) => exercisesForDay(data, d).length > 0);
  const shown = editing ? slots : filled;
  const restDays = slots.filter((d) => !exercisesForDay(data, d).length);
  // ช่องที่อยู่นอกรอบแต่ยังมีท่าค้างอยู่ — ต้องให้เห็น ไม่งั้นผู้ใช้นึกว่าท่าโดนลบ
  const outsideDays = DAYS.filter((d) => !slots.includes(d) && exercisesForDay(data, d).length > 0);

  const sheets = (
    <>
      {draft && <ExerciseEditor initial={draft} onClose={() => setDraft(null)} />}
      {tools && <ProgramTools open={tools.open} onClose={() => setTools(null)} />}
    </>
  );

  if (!data.exercises.length)
    return (
      <div className="rise text-center pt-6">
        <div className="flex justify-center mb-4">
          <Beetle size={120} pose="sleep" />
        </div>
        <h2 className="font-disp font-bold text-[28px] leading-tight">{t("ยังไม่มีตารางฝึก", "No program yet")}</h2>
        <p className="text-[14px] mt-2 mb-5 leading-relaxed" style={{ color: "var(--mut)" }}>
          {t("ยังไม่รู้จะเริ่มยังไง เลือกจากหุ่นที่อยากได้ แล้วปรับทีหลังได้ทุกท่า", "Not sure where to start? Pick the look you want. You can change any exercise later.")}
        </p>
        <button className="btn-cy w-full" onClick={() => setTools({ open: "goal" })}>
          {t("เลือกหุ่นที่อยากได้", "Pick the look you want")}
        </button>
        <button className="btn-gh w-full mt-2" onClick={() => setTools({ open: "import" })}>
          {t("มีตารางอยู่แล้ว วางเลย", "I have a program, paste it in")}
        </button>
        <button className="w-full h-11 mt-1 text-[15px] font-semibold" style={{ color: "var(--mut)" }} onClick={() => goTab("program", "library")}>
          {t("เลือกท่าเองจากคลัง", "Pick exercises myself")}
        </button>
        {sheets}
      </div>
    );

  function reorder(ex: Exercise, dir: number) {
    update((d) => {
      const list = exercisesForDay(d, ex.day);
      const i = list.findIndex((e) => e.id === ex.id);
      if (!list[i + dir]) return;
      [list[i], list[i + dir]] = [list[i + dir], list[i]];
      // เขียนเลขลำดับใหม่ทั้งวัน — สลับค่ากันเฉยๆ ไม่ขยับถ้าสองท่าบังเอิญมีเลขเดียวกัน
      list.forEach((e, k) => (d.exercises.find((x) => x.id === e.id)!.order = k));
    });
  }

  function remove(ex: Exercise) {
    if (!confirm(t(`ลบ "${ex.name}" ออกจากตาราง? ประวัติยังเก็บไว้`, `Remove "${ex.name}" from the program? Its history is kept.`))) return;
    update((d) => {
      archiveOne(d, ex); // เก็บประวัติไว้ กู้กลับได้ถ้าเพิ่มท่าชื่อเดิม
      d.exercises = d.exercises.filter((e) => e.id !== ex.id);
      delete d.history[ex.id];
    });
    toast(t("ลบแล้ว", "Removed"));
  }

  const total = filled.flatMap((d) => exercisesForDay(data, d)).reduce((a, e) => a + e.sets, 0);

  return (
    <div className="rise">
      <div className="flex items-end justify-between gap-3 pb-4">
        <div>
          <div className="font-disp font-bold text-[34px] leading-none">{setsText(total)}</div>
          <div className="text-[13px] mt-1" style={{ color: "var(--mut)" }}>
            {cycleLen(data) === 7
              ? t(`ฝึก ${filled.length} วันต่อสัปดาห์`, `${filled.length} days a week`)
              : t(`ฝึก ${filled.length} วันในรอบ ${cycleLen(data)} วัน`, `${filled.length} days in a ${cycleLen(data)}-day cycle`)}
          </div>
        </div>
        <div className="flex gap-2">
          <button className="btn-gh !py-2.5 !px-4 !text-[13px]" onClick={() => setTools({})}>
            {t("เครื่องมือ", "Tools")}
          </button>
          <button className={`${editing ? "btn-cy" : "btn-gh"} !py-2.5 !px-4 !text-[13px]`} aria-pressed={editing} onClick={() => setEditing((v) => !v)}>
            {editing ? t("เสร็จ", "Done") : t("แก้", "Edit")}
          </button>
        </div>
      </div>

      {shown.map((d) => {
        const exs = exercisesForDay(data, d);
        const now = d === todaySlot(data);
        const name = data.dayLabels[d]?.trim();
        return (
          <section key={d} className="glass">
            <div className="flex items-end gap-3 mb-2">
              <div className="min-w-0 flex-1">
                <div className="text-[13px]" style={{ color: now ? "var(--acc)" : "var(--mut)" }}>
                  {slotName(data, d)}
                  {now && t(" · วันนี้", " · today")}
                </div>
                {editing ? (
                  <input
                    className="w-full px-3 py-2 mt-1 text-[16px]"
                    value={data.dayLabels[d]}
                    aria-label={t(`ชื่อของ${slotName(data, d)}`, `Name for ${slotName(data, d)}`)}
                    placeholder={t("ตั้งชื่อวัน เช่น วันขา", "Name this day, e.g. Legs")}
                    onChange={(e) => update((x) => void (x.dayLabels[d] = e.target.value))}
                  />
                ) : (
                  <h3 className="font-disp font-bold text-[26px] leading-tight truncate">{name || slotName(data, d)}</h3>
                )}
              </div>
              {!editing && (
                <span className="font-mono2 text-[13px] pb-1 shrink-0" style={{ color: "var(--mut)" }}>
                  {setsText(exs.reduce((a, e) => a + e.sets, 0))}
                </span>
              )}
            </div>

            {exs.map((e, i) => (
              <div key={e.id} className="flex items-center gap-1.5 hairline first:border-0">
                <button onClick={() => (editing ? setDraft({ ...e }) : guide(e.name))} className="flex-1 min-w-0 flex items-baseline gap-3 py-3 text-left">
                  <span className="text-[15px] flex-1 min-w-0">{e.name}</span>
                  <span className="font-mono2 text-[14px] font-semibold shrink-0" style={{ color: "var(--acc)" }}>
                    {e.sets}×{repTargetText(e)}
                  </span>
                </button>
                {editing && (
                  <>
                    <RowBtn dis={i === 0} label={t(`เลื่อน ${e.name} ขึ้น`, `Move ${e.name} up`)} onClick={() => reorder(e, -1)}>
                      <Icon name="up" size={14} />
                    </RowBtn>
                    <RowBtn dis={i === exs.length - 1} label={t(`เลื่อน ${e.name} ลง`, `Move ${e.name} down`)} onClick={() => reorder(e, 1)}>
                      <Icon name="down" size={14} />
                    </RowBtn>
                    <RowBtn danger label={t(`ลบ ${e.name}`, `Remove ${e.name}`)} onClick={() => remove(e)}>
                      <Icon name="trash" size={15} />
                    </RowBtn>
                  </>
                )}
              </div>
            ))}

            {editing &&
              (addTo === d ? (
                <div className="mt-2">
                  <ExercisePicker mode="program" day={d} onClose={() => setAddTo(null)} />
                  <button className="w-full py-2.5 text-[13px]" style={{ color: "var(--mut)" }} onClick={() => setDraft(blank(d))}>
                    {t("ไม่มีในคลัง? ตั้งท่าเอง", "Not in the library? Add your own")}
                  </button>
                </div>
              ) : (
                <button className="btn-gh w-full !py-2.5 !text-[13px] mt-2" onClick={() => setAddTo(d)}>
                  {t("+ เพิ่มท่า", "+ Add exercise")}
                </button>
              ))}
          </section>
        );
      })}

      {!editing && restDays.length > 0 && (
        <div className="glass flex items-center gap-3">
          <Beetle size={34} color="var(--edge-hi)" pose="sleep" />
          <span className="text-[14px]" style={{ color: "var(--mut)" }}>
            {t("พัก", "Rest")} <b style={{ color: "var(--ink)" }}>{restDays.map((d) => slotName(data, d)).join(" · ")}</b>
          </span>
        </div>
      )}

      {/* ── ท่าที่อยู่นอกรอบ ──
          โหมดรอบใช้แค่ N ช่องแรก ท่าที่ค้างอยู่ช่องที่เกินจะไม่ถูกนับและไม่โผล่ที่ไหนเลย
          แสดงไว้ตรงนี้ให้รู้ว่ายังอยู่ พร้อมบอกวิธีเอากลับมาใช้ */}
      {outsideDays.length > 0 && (
        <div className="glass" style={{ borderColor: "var(--warn)" }}>
          <Kicker>{t("ท่าที่อยู่นอกรอบ", "Outside the cycle")}</Kicker>
          <p className="text-[13px] -mt-1 mb-2.5 leading-relaxed" style={{ color: "var(--mut)" }}>
            {t(
              `รอบยาว ${cycleLen(data)} วัน ท่าพวกนี้อยู่เกินรอบจึงไม่ถูกนับและไม่ขึ้นในหน้าวันนี้ ขยายรอบหรือย้ายวันได้ในเครื่องมือ`,
              `Your cycle is ${cycleLen(data)} days, so these aren't counted or shown on Today. Lengthen the cycle or move them under Tools.`,
            )}
          </p>
          {outsideDays.flatMap((d) =>
            exercisesForDay(data, d).map((ex) => (
              <div key={ex.id} className="flex items-baseline justify-between gap-2 py-1 text-[13px]" style={{ color: "var(--mut)" }}>
                <span className="truncate">{ex.name}</span>
                <span className="shrink-0">{t(`วันที่ ${DAYS.indexOf(d) + 1}`, `Day ${DAYS.indexOf(d) + 1}`)}</span>
              </div>
            )),
          )}
        </div>
      )}
      {!editing && <p className="text-[12.5px] text-center pt-1" style={{ color: "var(--dim)" }}>{t(`${exText(data.exercises.length)} · แตะชื่อท่าเพื่อดูวิธีทำ`, `${exText(data.exercises.length)} · tap a name to see how it's done`)}</p>}
      {sheets}
    </div>
  );
}

const RowBtn = ({ onClick, children, dis, danger, label }: { onClick: () => void; children: ReactNode; dis?: boolean; danger?: boolean; label: string }) => (
  <button onClick={onClick} disabled={dis} aria-label={label} className="w-9 h-10 rounded-xl shrink-0 flex items-center justify-center" style={{ background: "var(--plate)", color: danger ? "var(--bad)" : "var(--mut)", opacity: dis ? 0.3 : 1 }}>
    {children}
  </button>
);
