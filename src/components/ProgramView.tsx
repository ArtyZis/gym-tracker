import { useState } from "react";
import { useApp } from "../AppContext";
import type { DayKey } from "../lib/store";
import ExercisePicker from "./ExercisePicker";
import { DAYS, exercisesForDay, repTargetText } from "../lib/store";
import { activeDays as slotsOf, cycleLen, slotName, slotShort } from "../lib/loop";
import { exText, setsText, t } from "../lib/i18n";
import { Kicker } from "./ui";

export default function ProgramView() {
  const { data, guide, goTab } = useApp();
  const [addTo, setAddTo] = useState<DayKey | null>(null);
  const activeDays = slotsOf(data).filter((d) => exercisesForDay(data, d).length > 0);
  const restDays = slotsOf(data).filter((d) => !exercisesForDay(data, d).length);
  // ช่องที่อยู่นอกรอบแต่ยังมีท่าค้างอยู่ — ต้องให้เห็น ไม่งั้นผู้ใช้นึกว่าท่าโดนลบ
  const inCycle = new Set(slotsOf(data));
  const outsideDays = DAYS.filter((d) => !inCycle.has(d) && exercisesForDay(data, d).length > 0);

  if (!activeDays.length && !outsideDays.length)
    return (
      <div className="glass p-6 text-center rise">
        <div className="font-disp font-bold text-[17px]">{t("ยังไม่มีตารางฝึก", "No program yet")}</div>
        <p className="text-[13px] mt-2 mb-4 leading-relaxed" style={{ color: "var(--mut)" }}>
          {t("เปิดคลังท่า แตะท่าที่สนใจ แล้วเลือกวันที่จะฝึก", "Open the library, tap an exercise, then pick the day you'll train it.")}
        </p>
        <button className="btn-cy w-full !py-2.5 !text-[13px]" onClick={() => goTab("program", "library")}>
          {t("เปิดคลังท่า", "Open the library")}
        </button>
        <button className="btn-gh w-full !py-2.5 !text-[13px] mt-2" onClick={() => goTab("manage")}>
          {t("มีตารางอยู่แล้ว นำเข้าเลย", "I have a program — import it")}
        </button>
      </div>
    );

  return (
    <div className="rise">
      {activeDays.map((d) => {
        const exs = exercisesForDay(data, d);
        const sets = exs.reduce((a, e) => a + e.sets, 0);
        return (
          <div key={d} className="glass p-4 mb-3">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className="font-mono2 text-[11px] font-bold shrink-0 rounded-lg px-2.5 py-[5px]"
                  style={{ color: "var(--on-acc)", background: "var(--acc)" }}
                >
                  {slotShort(data, d)}
                </span>
                <div className="min-w-0">
                  <div className="font-disp font-bold text-[15px] leading-none">{slotName(data, d)}</div>
                  {data.dayLabels[d] && (
                    <div className="text-[11px] mt-[2px]" style={{ color: "var(--mut)" }}>
                      {data.dayLabels[d]}
                    </div>
                  )}
                </div>
              </div>
              <span className="font-mono2 text-[11px] text-right shrink-0 leading-snug" style={{ color: "var(--cyan-dim)" }}>
                {exText(exs.length)}
                <br />
                {setsText(sets)}
              </span>
            </div>
            <div className="flex flex-col">
              {exs.map((e, i) => (
                <button
                  key={e.id}
                  onClick={() => guide(e.name)}
                  className="flex items-baseline gap-2.5 py-2.5 text-left"
                  style={i ? { borderTop: "1px dashed var(--edge)" } : undefined}
                >
                  <span className="text-[13.5px]" style={{ color: "var(--ink)" }}>
                    {e.name}
                  </span>
                  <span className="flex-1 border-b border-dotted" style={{ borderColor: "var(--edge)", transform: "translateY(-3px)" }} />
                  <span className="font-mono2 text-[11px] shrink-0" style={{ color: "var(--acc)" }}>
                    {e.sets}×{repTargetText(e)}
                  </span>
                </button>
              ))}
            </div>
            {addTo === d ? (
              <div className="mt-2">
                <ExercisePicker mode="program" day={d} onClose={() => setAddTo(null)} />
              </div>
            ) : (
              <button className="btn-gh w-full !py-2 !text-[12.5px] mt-2" onClick={() => setAddTo(d)}>
                {t("+ เพิ่มท่า", "+ Add exercise")}
              </button>
            )}
          </div>
        );
      })}
      {restDays.length > 0 && (
        <div className="glass-inset flex items-center justify-center gap-2" style={{ padding: "12px 14px" }}>
          <span className="text-[13px]">🌙</span>
          <span className="text-[12px]" style={{ color: "var(--mut)" }}>
            {t("วันพัก", "Rest days")} · <b style={{ color: "var(--ink)" }}>{restDays.map((d) => slotName(data, d)).join(" · ")}</b>
          </span>
        </div>
      )}

      {/* ── ท่าที่อยู่นอกรอบ ──
          โหมดรอบใช้แค่ N ช่องแรก ท่าที่ค้างอยู่ช่องที่เกินจะไม่ถูกนับและไม่โผล่ที่ไหนเลย
          ซึ่งน่ากลัวเพราะผู้ใช้เห็นท่าหายไปเฉยๆ แล้วนึกว่าโดนลบ
          แสดงไว้ตรงนี้ให้รู้ว่ายังอยู่ พร้อมบอกวิธีเอากลับมาใช้ */}
      {outsideDays.length > 0 && (
        <div className="glass p-4 mt-3" style={{ borderColor: "color-mix(in srgb, var(--warn) 38%, transparent)" }}>
          <Kicker right={<span className="font-mono2 text-[11px]" style={{ color: "var(--warn)" }}>{t("ไม่ถูกนับ", "not counted")}</span>}>
            {t("ท่าที่อยู่นอกรอบ", "Exercises outside the cycle")}
          </Kicker>
          <p className="text-[12.5px] -mt-1 mb-2.5 leading-relaxed" style={{ color: "var(--mut)" }}>
            {t(
              `รอบตอนนี้ยาว ${cycleLen(data)} วัน — ท่าเหล่านี้อยู่ช่องที่เกินรอบ ยังไม่หายไปไหน แต่จะไม่ถูกนับในคะแนนและไม่ขึ้นในแท็บวันนี้ · ขยายรอบหรือย้ายท่าได้ที่แท็บจัดการ`,
              `Your cycle is ${cycleLen(data)} days long — these sit in slots past the end. Nothing is deleted, but they don't count toward your score and won't show up on Today · lengthen the cycle or move them on the Manage tab.`,
            )}
          </p>
          {outsideDays.map((d) => (
            <div key={d} className="mb-2 last:mb-0">
              <div className="font-mono2 text-[11px] mb-1" style={{ color: "var(--warn)" }}>
                {t(`วันที่ ${DAYS.indexOf(d) + 1}`, `Day ${DAYS.indexOf(d) + 1}`)}
              </div>
              {exercisesForDay(data, d).map((ex) => (
                <div key={ex.id} className="flex items-baseline justify-between gap-2 py-[3px] text-[12px]">
                  <span className="truncate" style={{ color: "var(--mut)" }}>
                    {ex.name}
                  </span>
                  <span className="font-mono2 text-[11px] shrink-0" style={{ color: "var(--dim)" }}>
                    {repTargetText(ex)}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
