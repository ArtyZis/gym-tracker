// เลือกตารางจากหุ่นที่อยากได้ — ทางเข้าของคนที่ยังไม่มีตาราง
// ต้องเห็นท่าครบทุกวันก่อนกดใช้ และแตะชื่อท่าดูวิธีทำได้ตรงนั้น เพราะคนกลุ่มนี้ยังไม่รู้จักท่า

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../AppContext";
import { analyzeProgram, estimateMinutes } from "../lib/analyzer";
import { GOALS, applyGoal, goalDays } from "../lib/goals";
import type { GoalPlan, Level } from "../lib/goals";
import { daysText, setsText, t } from "../lib/i18n";
import { isLoop, todaySlot } from "../lib/loop";
import { muscleName } from "../lib/muscles";
import { DAYS, createDefault, dayName, exercisesForDay, repTargetText } from "../lib/store";
import { Segments } from "./ui";

export default function GoalPrograms({ onDone }: { onDone: () => void }) {
  const [goal, setGoal] = useState<GoalPlan | null>(null);
  const top = useRef<HTMLDivElement | null>(null);
  // เลือกแนวท้ายๆ มา ตัวเลื่อนยังค้างอยู่ข้างล่าง ต้องเริ่มอ่านจากหัวเรื่อง
  useLayoutEffect(() => {
    if (goal) top.current?.closest(".sheet-body")?.scrollTo({ top: 0 });
  }, [goal]);
  if (goal)
    return (
      <div ref={top}>
        <Detail goal={goal} onBack={() => setGoal(null)} onDone={onDone} />
      </div>
    );
  return (
    <div>
      {GOALS.map((g) => (
        <button key={g.id} className="hairline first:border-0 w-full text-left py-3.5 flex items-center gap-3" onClick={() => setGoal(g)}>
          <span className="flex-1 min-w-0">
            <b className="block font-disp font-bold text-[21px] leading-tight">{g.name()}</b>
            <span className="block text-[14px] mt-1">{t(`แนว ${g.like}`, `Like ${g.like}`)}</span>
            <span className="block text-[12.5px] mt-0.5" style={{ color: "var(--mut)" }}>
              {t("เน้น", "Focus:")} {g.focus.map(muscleName).join(" · ")}
            </span>
          </span>
          <span style={{ color: "var(--dim)" }}>›</span>
        </button>
      ))}
    </div>
  );
}

function Detail({ goal, onBack, onDone }: { goal: GoalPlan; onBack: () => void; onDone: () => void }) {
  const { data, update, toast, guide, goTab } = useApp();
  const had = data.exercises.length > 0;
  const [level, setLevel] = useState<Level>(had && data.profile?.experience !== "beginner" ? "used" : "new");

  // ประกอบเป็นข้อมูลจริงแล้วให้ตัววิเคราะห์นับ ตัวเลขบนหน้านี้จึงตรงกับที่เห็นหลังกดใช้
  const { draft, stats, mins } = useMemo(() => {
    const draft = createDefault();
    applyGoal(draft, goal, level, "");
    const mins = goalDays(goal, level).map((d) => estimateMinutes(exercisesForDay(draft, d)));
    return { draft, stats: analyzeProgram(draft).stats, mins };
  }, [goal, level]);
  const days = goalDays(goal, level);

  function use() {
    const old = t(`ตารางก่อนเปลี่ยนเป็น ${goal.name()}`, `Before ${goal.name()}`);
    if (
      had &&
      !confirm(
        t(
          "เปลี่ยนไปใช้ตารางนี้? ตารางเดิมจะเก็บไว้ในเครื่องมือ > ตารางที่เก็บไว้ และประวัติไม่หาย",
          "Switch to this program? Your current one is kept in Tools > Saved programs, and your history stays.",
        ) + (isLoop(data) ? t("\n\nการฝึกวนเป็นรอบจะปิด เพราะตารางนี้ใช้วันในสัปดาห์", "\n\nYour rotating cycle turns off, because this program uses weekdays.") : ""),
      )
    )
      return;
    update((d) => applyGoal(d, goal, level, old));
    // วันที่กดอาจเป็นวันพัก ต้องบอกว่าเริ่มวันไหน ไม่งั้นเปิดหน้าวันนี้แล้วนึกว่าตารางไม่เข้า
    const at = DAYS.indexOf(todaySlot(draft));
    const first = DAYS.map((_, i) => DAYS[(at + i) % 7]).find((d) => days.includes(d))!;
    toast(first === DAYS[at] ? t("ใส่ตารางแล้ว เริ่มได้วันนี้เลย", "Program added. You can start today.") : t(`ใส่ตารางแล้ว เริ่มวัน${dayName(first)}`, `Program added. First day: ${dayName(first)}`), true);
    onDone();
    goTab("program", "plan");
  }

  const lo = Math.round(Math.min(...mins) / 5) * 5;
  const hi = Math.round(Math.max(...mins) / 5) * 5;

  return (
    <div>
      <button className="text-[14px] font-semibold py-2 -mt-1" style={{ color: "var(--mut)" }} onClick={onBack}>
        ‹ {t("ดูแนวอื่น", "Other goals")}
      </button>
      <h3 className="font-disp font-bold text-[32px] leading-[1.05]">{goal.name()}</h3>
      <p className="text-[15px] mt-1">{t(`แนว ${goal.like}`, `Like ${goal.like}`)}</p>
      <p className="text-[14px] mt-2 mb-4 leading-relaxed" style={{ color: "var(--mut)" }}>
        {goal.desc()}
      </p>

      <Segments
        value={level}
        onPick={setLevel}
        items={(["new", "used"] as Level[]).map((l) => ({
          id: l,
          label: `${l === "new" ? t("เพิ่งเริ่ม", "New to lifting") : t("เล่นมาแล้ว", "Experienced")} · ${daysText(goalDays(goal, l).length)}`,
        }))}
      />

      <div className="flex gap-6 mb-1">
        {goal.focus.map((m) => (
          <div key={m}>
            <div className="font-disp font-bold text-[30px] leading-none" style={{ color: "var(--acc)" }}>
              {Math.round(stats.find((s) => s.muscle === m)?.sets ?? 0)}
            </div>
            <div className="text-[12.5px] mt-1">{muscleName(m)}</div>
          </div>
        ))}
      </div>
      <p className="text-[12.5px] mb-4" style={{ color: "var(--mut)" }}>
        {t("เซตต่อสัปดาห์ของกล้ามที่เน้น", "Weekly sets for the focus muscles")} · {lo === hi ? t(`วันละราว ${lo} นาที`, `about ${lo} min a day`) : t(`วันละราว ${lo}-${hi} นาที`, `about ${lo}-${hi} min a day`)}
      </p>

      {days.map((d) => {
        const exs = exercisesForDay(draft, d);
        return (
          <section key={d} className="hairline py-3">
            <div className="flex items-baseline justify-between mb-1">
              <b className="font-disp font-bold text-[19px]">
                {dayName(d)} · {draft.dayLabels[d]}
              </b>
              <span className="text-[12.5px]" style={{ color: "var(--mut)" }}>
                {setsText(exs.reduce((a, e) => a + e.sets, 0))}
              </span>
            </div>
            {exs.map((ex) => (
              <button key={ex.id} className="w-full flex items-center gap-3 text-left min-h-[40px]" onClick={() => guide(ex.name)}>
                <span className="flex-1 min-w-0 text-[14.5px]">{ex.name}</span>
                <span className="font-mono2 text-[14px] shrink-0" style={{ color: "var(--mut)" }}>
                  {ex.sets}×{repTargetText(ex)}
                </span>
              </button>
            ))}
          </section>
        );
      })}

      <p className="hairline text-[12.5px] leading-relaxed py-3" style={{ color: "var(--mut)" }}>
        {t(
          `แตะชื่อท่าเพื่อดูวิธีทำ · DYNAST จัดตารางนี้เองจากกล้ามที่เด่นของหุ่นแนวนี้ ไม่ใช่ตารางของ ${goal.like} และเขาไม่เกี่ยวข้องกับแอป โครงร่างแต่ละคนต่างกัน ใช้เป็นทิศทาง ไม่ใช่คำสัญญาว่าจะออกมาเหมือน`,
          `Tap an exercise to see how it's done. DYNAST wrote this program around the muscles that stand out in this look. It isn't ${goal.like}'s own program, and there is no link to the app. Frames differ, so treat it as a direction, not a promise.`,
        )}
      </p>
      {/* ติดขอบล่างจริงของแผ่น — กินช่องว่างใต้แผ่นด้วย ไม่งั้นรายชื่อท่าลอดออกมาใต้ปุ่ม */}
      <div className="sticky pt-2" style={{ background: "var(--plate)", bottom: "calc(-20px - env(safe-area-inset-bottom))", marginBottom: "calc(-20px - env(safe-area-inset-bottom))", paddingBottom: "calc(20px + env(safe-area-inset-bottom))" }}>
        <button className="btn-cy w-full" onClick={use}>
          {t("ใช้ตารางนี้", "Use this program")}
        </button>
      </div>
    </div>
  );
}
