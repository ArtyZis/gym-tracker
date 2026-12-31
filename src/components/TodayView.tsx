import { sameUnit, sessionKg, unitKind, unitName, unitsById } from "../lib/units";
import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Beetle } from "./Brand";
import { useApp } from "../AppContext";
import type { Data, DayKey, EffectiveExercise, Exercise, SetLog } from "../lib/store";
import { DAYS, addMakeup, effectiveExercisesForDay, exercisesForDay, isDeloading, makeupSlots, removeExtra, removeMakeup, repTargetText, skippedToday, todayStr, toggleSkip } from "../lib/store";
import ExercisePicker from "./ExercisePicker";
import { CountUp, Icon, NumberField } from "./ui";
import DayNote from "./DayNote";
import BeetleLift from "./BeetleLift";
import ProgramTools from "./ProgramTools";
import type { Tool } from "./ProgramTools";
import type { CoachPlan } from "../lib/coach";
import { coachPlan, coachState, nextSet } from "../lib/coach";
import { barExtra, plateText, stepFor, suggestRest, warmupRamp } from "../lib/progression";
import { haptics } from "../lib/haptics";
import { playDayDone, playExerciseDone, playPR, playTalk, playTick, playUndo, unlockAudio } from "../lib/sound";
import { isPremium, startTrialIfNeeded } from "../lib/premium";
import { EXERCISE_COUNT, findTemplate } from "../lib/exerciseDB";
import { activeDays, isLoop, slotName, slotShort, todaySlot } from "../lib/loop";
import { exText, repsText, secText, setsText, t } from "../lib/i18n";
import GearSheet from "./GearSheet";
import InstallPrompt from "./InstallPrompt";
import TrialBanner from "./TrialBanner";
import { heavyAs } from "../lib/heavy";
import { shouldPromptInstall } from "../lib/install";

function formatRest(sec: number): string {
  return sec < 60 ? secText(sec) : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

interface Draft {
  weight: number;
  reps: number;
}

// เซตxเรปแบบย่อสำหรับแถวท่าที่ยังไม่กาง — สั้นพอให้ชื่อท่าไม่ถูกบีบ
function setNotation(ex: Exercise): string {
  if (ex.amrap) return `${ex.sets}×AMRAP`;
  if (ex.type === "time") return `${ex.sets}×${ex.rmin}-${ex.rmax}${t("วิ", "s")}`;
  return `${ex.sets}×${ex.rmin === ex.rmax ? ex.rmin : `${ex.rmin}-${ex.rmax}`}`;
}

function todayVolume(data: Data, exIds: string[]): number {
  let vol = 0;
  const unit = unitsById(data);
  for (const id of exIds) {
    const session = (data.history[id] || []).find((s) => s.date === todayStr());
    if (session) vol += sessionKg(session, unit(id));
  }
  return Math.round(vol);
}

export default function TodayView() {
  const { data, update, toast, notice, rest, goTab, guide } = useApp();
  const premium = isPremium(data);
  // เปิดมาต้องอยู่ที่ "วันนี้" เสมอ แม้เป็นวันพัก
  //
  // เดิมวันพักจะเด้งไปวันฝึกวันแรกที่เจอ ซึ่งหลอกตา (ดูเหมือนตารางของวันนี้แต่ไม่ใช่)
  // และทำให้ปุ่มชดเชยหายไปด้วย เพราะปุ่มนั้นขึ้นเฉพาะตอนดูวันนี้ —
  // วันว่างคือวันที่คนอยากชดเชยที่สุด การเด้งออกไปจึงปิดทางที่ต้องใช้จริง
  const [day, setDay] = useState(() => todaySlot(data));
  const [openId, setOpenId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [tool, setTool] = useState<Tool | null>(null);
  const [quip, setQuip] = useState(0);
  const [gearFor, setGearFor] = useState<Exercise | null>(null); // ท่าที่กำลังตั้งหน่วยกับสเต็ป
  const [swapFor, setSwapFor] = useState<string | null>(null); // id ท่าที่กำลังเลือกเปลี่ยน
  const [adding, setAdding] = useState<"extra" | "program" | null>(null); // extra = เฉพาะวันนี้ · program = ถาวร
  const [pickMakeup, setPickMakeup] = useState(false); // กำลังเลือกวันที่จะดึงมาชดเชย

  // แอปยังว่างทั้งใบ (ไม่ใช่แค่วันนี้ว่าง) — ใช้แยก "วันพัก" ออกจาก "ยังไม่ได้ตั้งค่า"
  const blankApp = data.exercises.length === 0;

  // ชวนเพิ่มลงหน้าจอโฮม — คิดครั้งเดียวตอน mount โดยตั้งใจ
  //
  // ถ้าคิดใหม่ทุก render การ์ดจะโผล่ขึ้นกลางหน้าทันทีที่ติ๊กเซตแรกเสร็จ ดันของทั้งหน้าลง
  // ระหว่างที่เขากำลังจดอยู่ · แบบนี้จะไปโผล่รอบหน้าที่เข้าแท็บนี้แทน ซึ่งเป็นจังหวะที่
  // เขามีข้อมูลจะเสียแล้วจริง และไม่ขัดจังหวะการฝึก
  const [showInstall, setShowInstall] = useState(() =>
    shouldPromptInstall(Object.values(data.history).some((logs) => logs.length > 0)),
  );

  // วันนี้ใช้ท่าที่ผ่านการสลับชั่วคราวแล้ว (วันอื่นเป็นท่าตามโปรแกรม)
  const isToday = day === todaySlot(data);
  const exs = effectiveExercisesForDay(data, day, isToday);
  const label = data.dayLabels[day];

  const todaySession = (exId: string) => (data.history[exId] || []).find((s) => s.date === todayStr());
  const doneCount = (exId: string) => {
    const s = todaySession(exId);
    return s ? s.sets.filter(Boolean).length : 0;
  };
  const isDone = (ex: Exercise) => doneCount(ex.id) >= ex.sets;

  // วันที่ดึงมาชดเชยวันนี้ · วันที่ยังดึงมาได้ (ทุกวันที่มีท่า ยกเว้นวันของตัวเองและที่ดึงมาแล้ว)
  const mkSlots = makeupSlots(data);
  const makeupCandidates = DAYS.filter(
    (s) => s !== todaySlot(data) && exercisesForDay(data, s).length > 0 && !mkSlots.includes(s),
  );
  // ชดเชย "ครบ" = ทำครบทุกท่าของวันนั้น — ตรงกับเงื่อนไขที่สตรีคใช้กู้วันที่ขาด
  const mkDone = (s: DayKey) => {
    const list = exercisesForDay(data, s);
    return list.length > 0 && list.every(isDone);
  };
  // คนจำวันเป็น "วันขา" ไม่ใช่ "พฤหัส" — ถ้าตั้งชื่อวันไว้ให้ใช้ชื่อนั้นก่อน
  const dayTitle = (s: DayKey) => data.dayLabels[s]?.trim() || slotName(data, s);

  // ท่าที่กดข้ามไว้วันนี้ — ต้องไม่ถูกนับในความคืบหน้า ไม่งั้นแถบพลังไม่มีวันเต็ม
  // และไม่ขึ้น CLEAR ทั้งที่ผู้ใช้ตั้งใจข้ามเอง (กลายเป็นลงโทษคนที่ตัดสินใจถูก)
  const skipped = isToday ? skippedToday(data) : [];
  const isSkipped = (id: string) => skipped.includes(id);
  const counted = exs.filter((e) => !isSkipped(e.id));

  const totalSets = counted.reduce((a, e) => a + e.sets, 0);
  const doneSets = counted.reduce((a, e) => a + Math.min(doneCount(e.id), e.sets), 0);
  const allDone = totalSets > 0 && doneSets >= totalSets;

  // แตะด้วงแล้วมันพูด — บรรทัดแรกคือสิ่งที่มีประโยชน์จริง ที่เหลือมีไว้ให้ยิ้ม
  const left = totalSets - doneSets;
  const quips = [
    left > 0 ? t(`อีก ${left} เซต แบกไหวอยู่แล้ว`, `${left} sets to go. You've got this.`) : t("ครบแล้ว วางบาร์ได้", "All done. Rack it."),
    t("ด้วงกว่างแบกได้ราว 100 เท่าของตัวเอง", "A rhino beetle carries about 100 times its weight"),
    t("หนึ่งแผ่นคือหนึ่งท่า ใส่ให้เต็มบาร์", "One plate per exercise. Fill the bar."),
    t("หายใจก่อนยก อย่าลืม", "Breathe before you lift"),
  ];

  const volume = useMemo(
    () =>
      todayVolume(
        data,
        exs.map((e) => e.id),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data, day],
  );

  function talk() {
    // ยังไม่ได้ยกอะไร บรรทัดแรกขึ้นอยู่แล้ว ต้องข้ามไปบรรทัดถัดไป ไม่งั้นแตะแล้วเหมือนไม่เกิดอะไรขึ้น
    const n = quip || volume > 0 ? quip + 1 : 2;
    setQuip(n);
    playTalk(quips[(n - 1) % quips.length]);
  }

  // แผนของโค้ชคิดครั้งเดียวต่อท่าต่อการวาดหนึ่งครั้ง — ทุกเซตในการ์ดถามซ้ำ
  const coach = useMemo(() => (premium ? coachState(data) : null), [data, premium]);
  const plans = new Map<string, CoachPlan>();
  const planOf = (ex: Exercise): CoachPlan => {
    if (!plans.has(ex.id)) plans.set(ex.id, coachPlan(data, ex, coach));
    return plans.get(ex.id)!;
  };
  const adviceOf = (ex: Exercise) => (premium && isToday ? nextSet(data, ex, (todaySession(ex.id)?.sets.filter(Boolean) ?? []) as SetLog[]) : null);

  function draftFor(ex: Exercise, idx: number): Draft {
    const key = ex.id + "_" + idx;
    if (drafts[key]) return drafts[key];
    const session = todaySession(ex.id);
    if (session?.sets[idx]) {
      const st = session.sets[idx]!;
      return { weight: st.weight ?? 0, reps: st.reps ?? st.duration ?? 0 };
    }
    const plan = planOf(ex);
    // เซตที่เพิ่งจบบอกอะไรชัดพอให้ปรับ เซตที่เหลือเปลี่ยนตามทันที
    const adj = idx > 0 ? adviceOf(ex) : null;
    if (adj) return { weight: adj.weight, reps: adj.reps };
    const prev = idx > 0 ? drafts[ex.id + "_" + (idx - 1)] : undefined;
    if (prev) return prev;
    const before = idx > 0 ? session?.sets.slice(0, idx).filter(Boolean).at(-1) : undefined;
    return {
      weight: before?.weight ?? plan.weight ?? (ex.type === "weight" ? 4 * stepFor(data, ex) : 0),
      reps: ex.type === "time" ? ex.rmax : (plan.reps[idx] ?? plan.reps[plan.reps.length - 1]),
    };
  }

  function setVal(ex: Exercise, idx: number, field: "weight" | "reps", v: number) {
    const next = { ...draftFor(ex, idx), [field]: Math.max(0, +v.toFixed(2)) };
    setDrafts((d) => ({ ...d, [ex.id + "_" + idx]: next }));
    // ติ๊กไปแล้วค่อยแก้เลข ต้องแก้ในประวัติด้วย ไม่งั้นจอบอกอย่าง ประวัติเก็บอีกอย่าง
    if (todaySession(ex.id)?.sets[idx])
      update((d) => {
        const st = d.history[ex.id]?.find((x) => x.date === todayStr())?.sets[idx];
        if (!st) return;
        if (field === "weight") st.weight = next.weight;
        else if (ex.type === "time") st.duration = next.reps;
        else st.reps = next.reps;
      });
  }

  function bump(ex: Exercise, idx: number, field: "weight" | "reps", dir: number) {
    setVal(ex, idx, field, draftFor(ex, idx)[field] + dir * (field === "weight" ? stepFor(data, ex) : ex.type === "time" ? 5 : 1));
  }

  function bestPriorWeight(ex: Exercise): number {
    const sessions = sameUnit(data.history[ex.id] || [], ex.unit).filter((s) => s.date !== todayStr());
    let best = 0;
    for (const s of sessions) for (const st of s.sets) if (st?.weight && st.weight > best) best = st.weight;
    return best;
  }

  // น้ำหนักสูงสุดที่ทำได้วันนี้ของท่านี้ (รวมเซตที่กำลังจะติ๊ก)
  function todayBestWeight(exId: string, incoming: number): number {
    let best = incoming;
    const s = todaySession(exId);
    if (s) for (const st of s.sets) if (st?.weight && st.weight > best) best = st.weight;
    return best;
  }

  // RIR ผูกกับ "เซตสุดท้ายที่ติ๊กจริง" ไม่ใช่ ex.sets-1
  // เพราะผู้ใช้อาจติ๊กไม่ครบตามแผน (หมดแรงก่อน) แล้วค่าจะไปเกาะเซตที่ยังว่างอยู่
  const lastRir = (exId: string): number | undefined => {
    const s = todaySession(exId);
    if (!s) return undefined;
    for (let i = s.sets.length - 1; i >= 0; i--) if (s.sets[i]) return s.sets[i]!.rir;
    return undefined;
  };

  function setRir(ex: Exercise, value: number) {
    update((d) => {
      const s = (d.history[ex.id] || []).find((x) => x.date === todayStr());
      if (!s) return;
      for (let i = s.sets.length - 1; i >= 0; i--) {
        if (s.sets[i]) {
          // กดซ้ำค่าเดิม = ยกเลิก (เผื่อกดพลาด ไม่ต้องมีปุ่มลบแยก)
          s.sets[i]!.rir = s.sets[i]!.rir === value ? undefined : value;
          return;
        }
      }
    });
  }

  // ข้ามท่านี้วันนี้ — "วันนี้ไม่ไหว" ไม่ใช่ "เลิกเล่นท่านี้" ผูกกับวันที่ พรุ่งนี้จึงกลับมาเอง
  function skip(ex: Exercise) {
    const was = isSkipped(ex.id);
    update((d) => toggleSkip(d, ex.id));
    setOpenId(null);
    toast(was ? t(`เอา ${ex.name} กลับมาแล้ว`, `${ex.name} is back`) : t(`ข้าม ${ex.name} แล้ว ครั้งหน้ากลับมาเอง`, `Skipped ${ex.name}. It's back next time.`));
  }

  function toggleSet(ex: Exercise, idx: number, override?: Draft) {
    const draft = override ?? draftFor(ex, idx);
    const already = !!todaySession(ex.id)?.sets[idx];
    const cntBefore = doneCount(ex.id);
    const best = bestPriorWeight(ex);
    // PR ขึ้นครั้งเดียวต่อท่า และเฉพาะตอน "ทำครบทุกเซตแล้ว" เท่านั้น
    //
    // เดิมเช็คแค่ว่าน้ำหนักเซตนี้ชนะสถิติเดิมไหม ซึ่ง bestPriorWeight ไม่นับของวันนี้
    // เซตที่ 2, 3, 4 ที่น้ำหนักเท่ากันจึงชนะสถิติเดิมอยู่ดี -> หน้าต่าง PR เด้งซ้ำทุกเซต
    // และเด้งตั้งแต่เซตแรกทั้งที่ยังไม่รู้ว่าจะทำครบไหม
    // ยกหนักขึ้นได้เซตเดียวแล้วหมดแรงไม่ควรนับเป็นสถิติใหม่
    const lastSetOfEx = !already && cntBefore + 1 >= ex.sets;
    const isPR = lastSetOfEx && ex.type === "weight" && best > 0 && todayBestWeight(ex.id, draft.weight) > best;

    update((d) => {
      // เซตแรกในชีวิต = จุดเริ่มนับช่วงทดลอง (ไม่ใช่ตอนเปิดแอปครั้งแรก — ดู premium.ts)
      startTrialIfNeeded(d);
      if (!d.history[ex.id]) d.history[ex.id] = [];
      let session = d.history[ex.id].find((s) => s.date === todayStr());
      if (!session) {
        const kind = unitKind(ex.unit);
        session = { date: todayStr(), sets: [], ...(kind === "kg" ? {} : { unit: kind }) };
        d.history[ex.id].push(session);
        d.history[ex.id].sort((a, b) => a.date.localeCompare(b.date));
      }
      if (session.sets[idx]) {
        session.sets[idx] = null;
      } else {
        // บันทึกเวลาที่ติ๊กด้วย — นาฬิกาเซสชันคำนวณจาก timestamp ไม่ใช่ตัวนับถอยหลัง
        // เพราะ iOS Safari suspend JS ตอนสลับแอป ตัวนับจะเพี้ยนทันทีที่กลับมา
        const at = Date.now();
        session.sets[idx] =
          ex.type === "time"
            ? { duration: draft.reps, at }
            : ex.type === "bodyweight"
              ? { reps: draft.reps, at }
              : { weight: draft.weight, reps: draft.reps, at };
      }
      if (session.sets.every((s) => !s)) d.history[ex.id] = d.history[ex.id].filter((s) => s !== session);
    });

    if (already) playUndo();
    else {
      const lastSet = cntBefore + 1 >= ex.sets;
      // เสียง + สั่น ต่างกันตามเหตุการณ์: PR > ครบท่า > ติ๊กปกติ
      if (isPR) {
        haptics.pr();
        playPR();
      } else if (lastSet) {
        haptics.exerciseDone();
        if (doneSets + 1 >= totalSets) playDayDone();
        else playExerciseDone();
      } else {
        haptics.tick();
        playTick(cntBefore);
      }
      // PR = เหตุการณ์ที่คนอยากแคปหน้าจอเก็บไว้ ใช้หน้าต่างระบบเต็มจอแทน toast ที่หายเร็วเกิน
      if (isPR) {
        const top = todayBestWeight(ex.id, draft.weight);
        notice({
          kind: "pr",
          title: t("สถิติใหม่", "New record"),
          big: `${top} ${unitName(ex.unit)}`,
          lines: [
            { label: ex.name, value: `+${+(top - best).toFixed(2)} ${unitName(ex.unit)}` },
            { label: t("สถิติเดิม", "Old best"), value: `${best} ${unitName(ex.unit)}` },
          ],
        });
      }
      // เล่นครบทุกเซตของวัน — จบเควสต์ของวันนั้น
      else if (lastSet && cntBefore + 1 >= ex.sets && doneSets + 1 >= totalSets)
        notice({
          kind: "complete",
          title: t("จบวันนี้แล้ว", "Day done"),
          big: volume > 0 ? `${volume.toLocaleString()} kg` : undefined,
          lines: [
            { label: label || slotName(data, day), value: `${exText(counted.length)} · ${setsText(totalSets)}` },
            ...(heavyAs(volume) ? [{ label: t("ที่ยกรวมวันนี้", "Lifted today"), value: heavyAs(volume) }] : []),
          ],
          footer: t("กินให้ถึง นอนให้พอ แล้วเจอกันใหม่", "Eat, sleep, and come back for more."),
        });
      // พักอัตโนมัติด้วยเวลาที่เหมาะกับท่านั้น (ไม่พักถ้าเป็นเซตสุดท้ายของท่า)
      if (data.settings.autoRest && !lastSet) rest.current?.start(suggestRest(ex), ex.name);
    }
  }

  return (
    <div className="rise">
      <TrialBanner />
      {/* ── โปสเตอร์ของวัน ── ชื่อวันเป็นพระเอก ด้วงแบกบาร์บอกความคืบหน้า */}
      <div className={`poster ${exs.length || blankApp ? "" : "calm"}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[14px] font-semibold" style={{ opacity: 0.7 }}>
              {slotName(data, day)}
              {isToday ? t(" · วันนี้", " · today") : ""}
              {isToday && isDeloading(data) ? t(" · สัปดาห์เบา", " · light week") : ""}
            </div>
            {/* แอปยังว่างทั้งใบ ห้ามพาดหัวว่า "วันพัก" — คนใหม่จะอ่านว่าระบบบอกไม่ต้องเล่นวันนี้
                แล้วปิดแอปไปโดยไม่รู้ว่ายังไม่ได้สร้างตาราง */}
            <h2 className="font-disp font-bold text-[42px] leading-[1.02] mt-0.5" style={{ overflowWrap: "anywhere" }}>
              {blankApp ? t("เริ่มที่นี่", "Start here") : exs.length ? label || slotName(data, day) : t("วันพัก", "Rest day")}
            </h2>
          </div>
          {exs.length > 0 && (
            <div className="text-right shrink-0">
              <div className="font-disp font-bold text-[42px] leading-[1.02]">
                {doneSets}
                <span style={{ opacity: 0.5 }}>/{totalSets}</span>
              </div>
              <div className="text-[13px] font-semibold -mt-0.5" style={{ opacity: 0.7 }}>
                {t("เซต", "sets")}
              </div>
            </div>
          )}
        </div>
        {exs.length > 0 ? (
          <>
            <div className="max-w-[380px] mx-auto mt-3">
              <BeetleLift
                plates={counted.map((e) => ({ done: Math.min(1, doneCount(e.id) / e.sets), big: findTemplate(e.name)?.fatigue === "high" }))}
                pulse={doneSets}
                label={t(`ทำไป ${doneSets} จาก ${totalSets} เซต`, `${doneSets} of ${totalSets} sets done`)}
                onTap={talk}
              />
            </div>
            <p className="text-center text-[14px] font-semibold mt-2 min-h-[21px]">
              {quip ? quips[(quip - 1) % quips.length] : volume > 0 ? (
                <>
                  {t("ยกไปแล้ว", "Lifted")} <CountUp to={volume} /> kg{heavyAs(volume) && ` · ${heavyAs(volume)}`}
                </>
              ) : quips[0]}
            </p>
          </>
        ) : (
          <div className="flex justify-center pt-3 pb-1">
            <Beetle size={132} color="currentColor" pose={blankApp ? undefined : "sleep"} />
          </div>
        )}
      </div>

      <div className="flex justify-between py-3.5">
        {activeDays(data).map((d) => {
          const dayExs = exercisesForDay(data, d);
          const has = dayExs.length > 0;
          const isTodayCell = d === todaySlot(data);
          const cellExs = isTodayCell ? effectiveExercisesForDay(data, d, true).filter((e) => !skipped.includes(e.id)) : dayExs;
          const complete = has && cellExs.length > 0 && cellExs.every(isDone);
          const selected = d === day;
          return (
            <button
              key={d}
              aria-pressed={selected}
              aria-label={slotName(data, d)}
              onClick={() => {
                setDay(d);
                setOpenId(null);
              }}
              className="flex flex-col items-center gap-1.5 w-11 py-2 rounded-2xl"
              style={{ background: selected ? "var(--plate-hi)" : "transparent", color: selected ? "var(--ink)" : "var(--mut)", transition: "background .2s" }}
            >
              <span className="text-[15px] font-semibold">{slotShort(data, d)}</span>
              {/* ปีกกาง = เล่นครบ · ปีกหุบ = มีท่ารออยู่ · จาง = พัก */}
              <span className={`wings ${complete ? "open" : ""}`} style={{ color: complete ? "var(--acc)" : isTodayCell && has ? "var(--ink)" : has ? "var(--dim)" : "var(--edge)" }} />
            </button>
          );
        })}
      </div>

      {/* วันพัก = โหมดสแตนด์บาย — กรอบประให้ดูเป็นสถานะที่ตั้งใจ
          ไม่ใช่การ์ดเปล่าที่ดูเหมือนโหลดไม่ขึ้น */}
      {/* วันพักจริง กับ "ยังไม่ได้สร้างตาราง" หน้าตาเหมือนกันไม่ได้เด็ดขาด
          คนเปิดแอปครั้งแรกเคยเจอ "เสาร์ — พัก · ฟื้นตัว กินให้ถึงเป้า" แล้วเข้าใจว่า
          แอปบอกว่าวันนี้ไม่ต้องเล่น ปิดทิ้งไปโดยไม่รู้ว่าต้องสร้างตารางเองก่อน
          — คนที่ไม่เคยเห็นแอปทำงาน ไม่มีทางอยากจ่ายเงิน */}
      {exs.length === 0 &&
        (blankApp ? (
          <div className="pt-1">
            <p className="text-[15px] leading-relaxed mb-4 text-center">
              {t("ใส่ตารางครั้งเดียว แล้วแอปจะจำน้ำหนัก จับเวลาพัก และบอกว่าครั้งหน้ายกเท่าไหร่", "Set up a program once. After that the app remembers your weights, times your rest and tells you what to lift next.")}
            </p>
            <button className="btn-cy w-full" onClick={() => setTool("goal")}>
              {t("เลือกหุ่นที่อยากได้", "Pick the look you want")}
            </button>
            <button className="btn-gh w-full mt-2" onClick={() => setTool("import")}>
              {t("มีตารางอยู่แล้ว วางทีเดียว", "I have a program, paste it in")}
            </button>
            <button className="w-full h-11 mt-1 text-[15px] font-semibold" style={{ color: "var(--mut)" }} onClick={() => setAdding("program")}>
              {t(`เลือกท่าเองจาก ${EXERCISE_COUNT} ท่า`, `Pick from ${EXERCISE_COUNT} exercises myself`)}
            </button>
          </div>
        ) : (
          <p className="text-center text-[14px] leading-relaxed py-2" style={{ color: "var(--mut)" }}>
            {t("กล้ามโตตอนพัก กินให้ถึงแล้วนอนให้พอ", "Muscle grows while you rest. Eat enough, sleep enough.")}
          </p>
        ))}
      {tool && <ProgramTools open={tool} onClose={() => setTool(null)} />}

      {/* ท่าที่กำลังเล่น = ท่าแรกที่ยังทำไม่ครบ — เน้นไว้ให้รู้ทันทีว่าอยู่ตรงไหน ไม่ต้องไล่หา */}
      {exs.map((ex) => {
        const cnt = doneCount(ex.id);
        const isCurrent = !allDone && counted.find((e) => doneCount(e.id) < e.sets)?.id === ex.id;
        const complete = cnt >= ex.sets;
        const skippedNow = isSkipped(ex.id);
        const open = openId === ex.id && !skippedNow; // ท่าที่ข้ามต้องกดเอากลับก่อนถึงจะติ๊กได้
        const target = planOf(ex);
        const advice = open && cnt > 0 && !complete ? adviceOf(ex) : null;
        const firstWeight = draftFor(ex, 0).weight;
        const warmup = premium && open && ex.type === "weight" ? warmupRamp(ex, firstWeight) : [];

        return (
          <div
            key={ex.id}
            className="tile mb-2 overflow-hidden"
            style={{ background: open || isCurrent ? "var(--plate-hi)" : "var(--plate)", opacity: skippedNow ? 0.5 : 1, transition: "background .25s, opacity .25s" }}
          >
            <div className="flex items-center">
              <button className="flex items-center gap-3 flex-1 min-w-0 text-left pl-3 pr-2 py-3" aria-expanded={open} onClick={() => !skippedNow && setOpenId(open ? null : ex.id)}>
                {/* เลขลำดับท่า — ท่าที่ต้องเล่นตอนนี้เป็นก้อนสี ท่าที่จบแล้วเป็นเครื่องหมายถูก */}
                <span
                  className="w-11 h-11 rounded-[14px] flex items-center justify-center font-disp font-bold text-[23px] shrink-0"
                  style={complete ? { color: "var(--acc)" } : isCurrent ? { background: "var(--acc)", color: "var(--on-acc)" } : { background: "var(--well)", color: "var(--mut)" }}
                >
                  {complete ? <Icon name="check" size={24} /> : exs.indexOf(ex) + 1}
                </span>
                <span className="flex-1 min-w-0">
                  <b className="block text-[16px] font-semibold leading-snug" style={{ color: complete || skippedNow ? "var(--mut)" : undefined, textDecoration: skippedNow ? "line-through" : undefined }}>
                    {ex.name}
                  </b>
                  <span className="flex items-center flex-wrap gap-x-2 gap-y-1 mt-1 text-[12.5px]" style={{ color: "var(--mut)" }}>
                    <span className="font-mono2 text-[14px] font-semibold">{setNotation(ex)}</span>
                    {/* ขีดบอกเซต — เห็นว่าทำไปกี่เซตโดยไม่ต้องกางการ์ด */}
                    <span className="flex gap-[3px] items-center" aria-label={`${cnt}/${ex.sets}`}>
                      {Array.from({ length: ex.sets }, (_, i) => (
                        <span key={i} style={{ width: 5, height: 13, borderRadius: 2, background: i < cnt ? "var(--acc)" : "var(--edge)", transition: "background .2s" }} />
                      ))}
                    </span>
                    {ex.swapped && <span>{t(`แทน ${data.exercises.find((e) => e.id === ex.origId)?.name ?? "ท่าเดิม"}`, `for ${data.exercises.find((e) => e.id === ex.origId)?.name ?? "the original"}`)}</span>}
                    {ex.extra && <span>{t("เพิ่มวันนี้", "added today")}</span>}
                    {ex.makeupOf && <span>{t(`ชดเชย${dayTitle(ex.makeupOf)}`, `make-up: ${dayTitle(ex.makeupOf)}`)}</span>}
                  </span>
                </span>
                {!skippedNow && (
                  <span className="shrink-0" style={{ color: "var(--dim)", transform: open ? "rotate(180deg)" : "none", transition: "transform .25s" }}>
                    <Icon name="chevron" size={16} />
                  </span>
                )}
              </button>
              {skippedNow && (
                <button className="btn-gh !py-2 !px-3.5 !text-[13px] mr-3 shrink-0" onClick={() => skip(ex)}>
                  {t("เอากลับ", "Bring back")}
                </button>
              )}
            </div>

            {open && (
              <div className="px-3 pb-4 fade">
                {premium ? (
                  <div className="mb-3 pl-3" style={{ borderLeft: "3px solid var(--acc)" }}>
                    <PlanLine plan={target} ex={ex} />
                    <p className="text-[13.5px] leading-relaxed mt-1">{target.msg}</p>
                    {/* บอกวิธีใส่แผ่นเลย จะได้ไม่ต้องคิดเลขหน้าแร็ค */}
                    <p className="text-[12.5px] leading-relaxed mt-1" style={{ color: "var(--mut)" }}>
                      {[target.cue, plateText(data, ex, target.weight ?? firstWeight ?? 0), target.pct && t(`ราว ${target.pct}% ของแรงสูงสุด ${target.max} ${unitName(unitKind(ex.unit))}${barExtra(data, ex) ? " รวมบาร์" : ""}`, `About ${target.pct}% of your ${target.max} ${unitName(unitKind(ex.unit))} max${barExtra(data, ex) ? ", bar included" : ""}`)].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                ) : (
                  /* หมดช่วงทดลอง — รวมเป้าหมายวันนี้ + warm-up ไว้แถวเดียว ไม่ให้การ์ดรกด้วยแถวล็อกหลายอัน */
                  <button className="glass-inset w-full px-3 py-2.5 mb-3 flex items-center gap-2.5 text-left" onClick={() => goTab("settings")}>
                    <Icon name="lock" size={14} />
                    <span className="text-[13px] flex-1 leading-snug" style={{ color: "var(--mut)" }}>
                      {t("น้ำหนักที่ควรยกวันนี้ และชุดวอร์มอัพ", "Today's target weight and warm-up")}
                    </span>
                    <span className="text-[13px] font-semibold shrink-0" style={{ color: "var(--acc)" }}>
                      {t("ปลดล็อก", "Unlock")}
                    </span>
                  </button>
                )}

                {/* ปุ่มของท่านี้รวมไว้แถวเดียว — เดิม ⊘ กับ ⇄ อยู่บนทุกการ์ดตลอดเวลาทั้งที่นานๆ ใช้ที */}
                <div className="scroll-x flex gap-1.5 mb-3 -mx-3 px-3">
                  <Act
                    onClick={() => {
                      unlockAudio();
                      rest.current?.start(suggestRest(ex), ex.name);
                    }}
                  >
                    {t("พัก", "Rest")} {formatRest(suggestRest(ex))}
                  </Act>
                  {ex.type === "weight" && (
                    <Act onClick={() => setGearFor(ex)}>
                      {unitKind(ex.unit) === "plate" && ex.inc === 1 ? t("ปรับทีละแผ่น", "By plate") : `${t("ปรับทีละ", "Step")} ${stepFor(data, ex)} ${unitName(ex.unit)}`}
                    </Act>
                  )}
                  <Act onClick={() => guide(ex.name)}>{t("วิธีทำ", "How to")}</Act>
                  {isToday && !ex.extra && (
                    <Act
                      on={swapFor === ex.id}
                      onClick={() => {
                        setSwapFor(swapFor === ex.id ? null : ex.id);
                        setAdding(null);
                      }}
                    >
                      {t("เปลี่ยนท่า", "Swap")}
                    </Act>
                  )}
                  {isToday && !ex.extra && <Act onClick={() => skip(ex)}>{t("ข้ามวันนี้", "Skip today")}</Act>}
                  {isToday && ex.extra && (
                    <Act
                      onClick={() => {
                        update((d) => removeExtra(d, ex.name));
                        toast(t(`เอา ${ex.name} ออกแล้ว`, `Removed ${ex.name}`));
                      }}
                    >
                      {t("เอาออก", "Remove")}
                    </Act>
                  )}
                </div>

                {/* เปลี่ยนท่าเฉพาะวันนี้  */}
                {isToday && swapFor === ex.id && (
                  <ExercisePicker mode="swap" ex={ex} onClose={() => setSwapFor(null)} />
                )}

                {warmup.length > 0 && (
                  <div className="glass-inset px-3 py-2.5 mb-3">
                    <div
                      className="font-mono2 text-[11px] mb-1.5"
                      style={{ color: "var(--cyan-dim)" }}
                    >
                      {t("Warm-up ก่อนเซตจริง", "Warm-up before working sets")}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {warmup.map((w, i) => (
                        <span
                          key={i}
                          className="font-mono2 text-[11px] px-2.5 py-1 cut-sm"
                          style={{
                            background: "var(--acc-12)",
                            border: "1px solid color-mix(in srgb, var(--acc) 24%, transparent)",
                            color: "var(--acc)",
                          }}
                        >
                          {w.weight} × {w.reps} <span style={{ color: "var(--dim)" }}>({w.pct}%)</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {Array.from({ length: ex.sets }).map((_, idx) => {
                  const draft = draftFor(ex, idx);
                  const checked = !!todaySession(ex.id)?.sets[idx];
                  return (
                    <div key={idx} className="flex items-center gap-2 py-1">
                      <span className="font-disp font-bold text-[17px] w-4 text-center shrink-0" style={{ color: checked ? "var(--acc)" : "var(--dim)" }}>
                        {idx + 1}
                      </span>
                      {ex.type === "weight" && (
                        <Stepper val={draft.weight} unit={unitName(ex.unit)} decimals={2} onSet={(v) => setVal(ex, idx, "weight", v)} onDelta={(d) => bump(ex, idx, "weight", d)} />
                      )}
                      <Stepper
                        val={draft.reps}
                        unit={ex.type === "time" ? t("วิ", "sec") : t("ครั้ง", "reps")}
                        onDelta={(d) => bump(ex, idx, "reps", d)}
                        onSet={(v) => setVal(ex, idx, "reps", v)}
                      />
                      <button
                        onClick={() => toggleSet(ex, idx)}
                        aria-pressed={checked}
                        aria-label={t(`เซตที่ ${idx + 1} เสร็จ`, `Set ${idx + 1} done`)}
                        className={`tick w-[54px] h-[46px] rounded-[14px] shrink-0 flex items-center justify-center ${checked ? "on" : ""}`}
                        style={checked ? { background: "var(--acc)", color: "var(--on-acc)" } : { background: "transparent", border: "2px solid var(--edge-hi)", color: "var(--edge-hi)" }}
                      >
                        <Icon name="check" size={20} />
                      </button>
                    </div>
                  );
                })}

                {advice && (
                  <p className="text-[13.5px] leading-relaxed mt-2 px-3 py-2.5 rounded-[14px] fade" role="status" style={{ background: "var(--acc-12)", color: "var(--acc)" }}>
                    {advice.msg}
                  </p>
                )}

                {/* RIR ของเซตสุดท้าย — ถามครั้งเดียวตอนจบท่า ไม่ถามทุกเซต
                    เพราะการกรอกทุกเซตคือแรงเสียดทานที่คนเลิกทำภายในสัปดาห์เดียว
                    ค่านี้ทำให้ระบบรู้ว่า "ครบเป้าแบบสบาย" ต่างจาก "ครบเป้าแบบหมดแรง" */}
                {complete && (
                  <div className="mt-2 pt-2" style={{ borderTop: "1px solid var(--edge)" }}>
                    <div className="font-mono2 text-[11px] mb-1.5" style={{ color: "var(--mut)" }}>
                      {t("เซตสุดท้ายเหลือแรงอีกกี่ครั้ง", "Reps left in the tank on that last set")}
                    </div>
                    <div className="flex gap-1.5">
                      {[0, 1, 2, 3, 4].map((v) => {
                        const on = lastRir(ex.id) === v;
                        return (
                          <button
                            key={v}
                            className="flex-1 font-mono2 text-[11px] py-1.5"
                            style={{
                              color: on ? "var(--on-acc)" : "var(--mut)",
                              background: on ? "var(--acc)" : "var(--well)",
                              border: on ? "none" : "1px solid var(--edge)",
                              borderRadius: 10,
                            }}
                            onClick={() => setRir(ex, v)}
                            aria-pressed={on}
                          >
                            {v === 4 ? "4+" : v}
                          </button>
                        );
                      })}
                    </div>
                    <p className="text-[11px] mt-1.5 leading-relaxed" style={{ color: "var(--dim)" }}>
                      {t(
                        "0 = หมดแรงจริง · 1-2 = กำลังดี · 3+ = ยังเบา ครั้งหน้าจะขอมากขึ้น",
                        "0 = true failure · 1-2 = the sweet spot · 3+ = too easy, we'll ask for more next time",
                      )}
                    </p>
                    {/* เป้าครั้งหน้าขยับตามปุ่มข้างบนทันที — เห็นว่ากดแล้วมีผล คนถึงจะกด */}
                    {premium && isToday && ex.type === "weight" && (
                      <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--edge)" }} aria-live="polite">
                        <div className="text-[12.5px] mb-0.5" style={{ color: "var(--mut)" }}>
                          {t("ครั้งหน้า", "Next time")}
                        </div>
                        <PlanLine plan={coachPlan(data, ex, coach, true)} ex={ex} />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* แอปว่างยังไม่มีวันไหนให้ชดเชย */}
      {/* ชดเชยวันที่ข้าม — ดึง "ทั้งตาราง" ของวันอื่นมาเล่นวันนี้
          ต่างจากการเพิ่มท่าทีละท่าตรงที่ระบบรู้ว่ากำลังชดเชยวันไหนอยู่
          พอเล่นครบทุกท่าของวันนั้น สตรีคที่ขาดเพราะข้ามวันนั้นจะกลับมาต่อ */}
      {isToday && !blankApp && (
        <div className="mb-2.5">
          {mkSlots.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {mkSlots.map((s) => {
                const done = mkDone(s);
                return (
                  <button
                    key={s}
                    className="text-[13px] font-semibold px-3.5 py-2 flex items-center gap-1.5"
                    style={{
                      color: done ? "var(--good)" : "var(--warn)",
                      background: done ? "color-mix(in srgb, var(--good) 12%, transparent)" : "color-mix(in srgb, var(--warn) 10%, transparent)",
                      border: `1px solid ${done ? "color-mix(in srgb, var(--good) 38%, transparent)" : "color-mix(in srgb, var(--warn) 38%, transparent)"}`,
                      borderRadius: 10,
                    }}
                    onClick={() => {
                      update((d) => removeMakeup(d, s));
                      toast(t(`เอาการชดเชย${dayTitle(s)}ออกแล้ว`, `Removed the ${dayTitle(s)} make-up`));
                    }}
                    aria-label={t(`เอาการชดเชย${dayTitle(s)}ออก`, `Remove the ${dayTitle(s)} make-up`)}
                  >
                    {t("ชดเชย", "Make-up:")} {dayTitle(s)} {done ? t("· ครบแล้ว", "· done") : ""}
                    <Icon name="close" size={9} />
                  </button>
                );
              })}
            </div>
          )}

          {pickMakeup ? (
            <div className="glass-inset p-2.5">
              <div className="font-mono2 text-[11px] mb-2" style={{ color: "var(--mut)" }}>
                {t("ดึงตารางวันไหนมาเล่น", "Which day do you want to pull in?")}
              </div>
              {makeupCandidates.length === 0 ? (
                <p className="text-[11px] leading-relaxed" style={{ color: "var(--dim)" }}>
                  {t("ไม่มีวันอื่นให้ดึงมาแล้ว", "No other days left to pull in")}
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {makeupCandidates.map((s) => (
                    <button
                      key={s}
                      className="text-[13px] font-semibold px-3.5 py-2"
                      style={{
                        color: "var(--acc)",
                        background: "var(--acc-08)",
                        border: "1px solid color-mix(in srgb, var(--acc) 28%, transparent)",
                        borderRadius: 10,
                      }}
                      onClick={() => {
                        update((d) => addMakeup(d, s));
                        setPickMakeup(false);
                        setDay(todaySlot(data)); // ท่าที่ชดเชยโผล่ในวันนี้ ไม่ใช่วันที่กำลังดูอยู่
                        toast(t(`ดึงตาราง${dayTitle(s)}มาชดเชยแล้ว`, `Pulled in ${dayTitle(s)} as a make-up`));
                      }}
                    >
                      {dayTitle(s)} · {exText(exercisesForDay(data, s).length)}
                    </button>
                  ))}
                </div>
              )}
              <button className="btn-gh w-full !py-2 !text-[13px] mt-2" onClick={() => setPickMakeup(false)}>
                {t("ปิด", "Close")}
              </button>
            </div>
          ) : (
            <button
              className="btn-gh w-full !py-2.5 !text-[13px]"
              onClick={() => {
                setPickMakeup(true);
                setAdding(null);
                setSwapFor(null);
              }}
            >
              {t("ชดเชยวันที่ข้าม", "Make up a missed day")}
            </button>
          )}
        </div>
      )}

      {/* เพิ่มท่าเข้าวันนี้ชั่วคราว — เช่น ดึงท่าขาจากวันขามาเล่นเพิ่ม */}
      {adding ? (
        <ExercisePicker mode={adding} day={day} onClose={() => setAdding(null)} />
      ) : (
        !blankApp && (
          <button
            className="btn-gh w-full !py-2.5 !text-[13px]"
            onClick={() => {
              setAdding(isToday ? "extra" : "program");
              setSwapFor(null);
            }}
          >
            {isToday ? t("+ เพิ่มท่าเฉพาะวันนี้", "+ Add for today only") : t("+ เพิ่มท่าเข้าวันนี้ของตาราง", "+ Add to this day")}
          </button>
        )
      )}

      {isToday && exs.length > 0 && (
        <div className="mt-2">
          <DayNote />
        </div>
      )}
      {/* อยู่ท้ายหน้า — เรื่องติดตั้งสำคัญ แต่ไม่สำคัญกว่าเซตที่กำลังจะยก */}
      {showInstall && <InstallPrompt onDone={() => setShowInstall(false)} />}
      {gearFor && (
        <GearSheet
          ex={gearFor}
          onClose={(changed) => {
            // เลขที่ค้างในช่องเป็นของหน่วยเก่า ให้คิดใหม่
            if (changed) setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(gearFor.id + "_"))));
            setGearFor(null);
          }}
        />
      )}
    </div>
  );
}

const Act = ({ on, onClick, children }: { on?: boolean; onClick: () => void; children: ReactNode }) => (
  <button onClick={onClick} className="shrink-0 px-3.5 py-2 rounded-full text-[13px] font-semibold" style={{ background: on ? "var(--ink)" : "var(--well)", color: on ? "var(--bg0)" : "var(--ink)" }}>
    {children}
  </button>
);

function Stepper({ val, unit, decimals = 0, onSet, onDelta }: { val: number; unit: string; decimals?: number; onSet: (v: number) => void; onDelta: (dir: number) => void }) {
  return (
    <div className="flex items-center flex-1 min-w-0 rounded-[14px]" style={{ background: "var(--well)" }}>
      <button className="w-[34px] h-[46px] shrink-0 text-[20px] font-semibold" style={{ color: "var(--mut)" }} onClick={() => onDelta(-1)} aria-label={t(`ลด ${unit}`, `Less ${unit}`)}>
        −
      </button>
      <span className="flex-1 min-w-0 text-center leading-none">
        {/* แตะเลขแล้วพิมพ์ทับได้ — จาก 20 ไป 60 kg ไม่ต้องกด + สิบหกครั้ง */}
        <NumberField value={val} onCommit={onSet} min={0} max={9999} step="any" decimals={decimals} ariaLabel={unit} className="bare w-full text-center font-disp font-bold text-[21px] h-[26px]" />
        <span className="block text-[11px] mt-[2px] truncate" style={{ color: "var(--dim)" }}>
          {unit}
        </span>
      </span>
      <button className="w-[34px] h-[46px] shrink-0 text-[20px] font-semibold" style={{ color: "var(--mut)" }} onClick={() => onDelta(1)} aria-label={t(`เพิ่ม ${unit}`, `More ${unit}`)}>
        +
      </button>
    </div>
  );
}

/** น้ำหนัก × ครั้งรายเซต บรรทัดเดียวที่อ่านจบแล้วเดินไปหยิบแผ่นได้เลย */
function PlanLine({ plan, ex }: { plan: CoachPlan; ex: Exercise }) {
  if (ex.type === "time" || (ex.type === "weight" && plan.weight === null)) return null;
  if (ex.amrap) return null;
  const even = plan.reps.every((r) => r === plan.reps[0]);
  const d = plan.delta;
  return (
    <div className="flex items-baseline flex-wrap gap-x-2.5">
      <span className="font-disp font-bold text-[25px] leading-tight">
        {ex.type === "weight" && (
          <>
            {plan.weight} <span className="text-[16px]">{unitName(ex.unit)}</span> ×{" "}
          </>
        )}
        {even ? plan.reps[0] : plan.reps.join("·")}
        {plan.atLeast ? "+" : ""} <span className="text-[16px]">{t("ครั้ง", "reps")}</span>
      </span>
      {d !== null && (
        <span className="text-[13px] font-semibold" style={{ color: d > 0 ? "var(--acc)" : "var(--mut)" }}>
          {d === 0 ? t("น้ำหนักเท่าเดิม", "same weight") : `${d > 0 ? "+" : "−"}${Math.abs(d)} ${unitName(ex.unit)}`}
        </span>
      )}
    </div>
  );
}
