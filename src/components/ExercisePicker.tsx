import { useMemo, useState } from "react";
import { equipName, muscleName } from "../lib/muscles";
import { useApp } from "../AppContext";
import type { DayKey, EffectiveExercise, SwapTarget } from "../lib/store";
import { addExtra, addToProgram, clearSwap, dayName, normName, removeExtra, setSwap } from "../lib/store";
import { muscleMap } from "../lib/analyzer";
import { slotName } from "../lib/loop";
import { incFor, isMachineEx, searchExercises, subName, tierOf, tipOf, unitFor } from "../lib/exerciseDB";
import { t } from "../lib/i18n";

interface Option extends SwapTarget {
  from: string; // มาจากไหน — วันในโปรแกรม หรืออุปกรณ์ที่ใช้ (ท่าจากคลัง)
  muscles: string;
  th?: string; // ชื่อไทย — ให้รู้ว่าท่านั้นคือท่าอะไร (ชื่ออังกฤษอย่างเดียวคนไทยเดาไม่ออก)
  tip?: string; // คำแนะนำวิธีเล่น (มีเฉพาะท่าจากคลัง)
}

// เลือกท่า: ใช้ทั้งสลับแทนท่าเดิม (mode swap) และเพิ่มท่าเข้าวันนี้ (mode extra)
// ค้นได้จากคลังท่าหลักทั้งหมด (exerciseDB) ไม่ใช่แค่ท่าที่มีในโปรแกรม
export default function ExercisePicker({
  mode,
  ex,
  day,
  onClose,
}: {
  /** swap = แทนท่าเดิมวันนี้ · extra = เพิ่มเฉพาะวันนี้ · program = เพิ่มเข้าตารางถาวร */
  mode: "swap" | "extra" | "program";
  /** วันที่จะเพิ่มเข้า — ใช้กับ mode program เท่านั้น */
  day?: DayKey;
  ex?: EffectiveExercise;
  onClose: () => void;
}) {
  const { data, update, toast } = useApp();
  const [q, setQ] = useState("");
  const [openTip, setOpenTip] = useState<string | null>(null);

  const options = useMemo(() => {
    const out: Option[] = [];
    const seen = new Set<string>(ex ? [normName(ex.name)] : []);
    const query = q.trim().toLowerCase();
    const musclesOf = (name: string) =>
      muscleMap(name)
        .map((h) => muscleName(h.m))
        .slice(0, 2)
        .join("/") || "—";

    // 1) ท่าที่มีในโปรแกรมอยู่แล้ว — ขึ้นก่อนเพราะผู้ใช้คุ้นและมีประวัติสะสมไว้
    for (const o of data.exercises) {
      if (seen.has(normName(o.name))) continue;
      if (query && !o.name.toLowerCase().includes(query) && !slotName(data, o.day).includes(query)) continue;
      seen.add(normName(o.name));
      out.push({
        name: o.name,
        type: o.type,
        sets: o.sets,
        rmin: o.rmin,
        rmax: o.rmax,
        unit: o.unit,
        inc: o.inc,
        machine: o.machine,
        amrap: o.amrap,
        from: slotName(data, o.day),
        muscles: musclesOf(o.name),
      });
    }

    // 2) คลังท่าหลักทั้งหมด — ค้นได้ทั้งชื่อไทยและอังกฤษ
    for (const tpl of searchExercises(q, 80)) {
      if (seen.has(normName(tpl.name))) continue;
      seen.add(normName(tpl.name));
      out.push({
        name: tpl.name,
        type: tpl.type,
        sets: ex && mode === "swap" ? ex.sets : tpl.sets,
        rmin: tpl.rmin,
        rmax: tpl.rmax,
        unit: unitFor(tpl),
        inc: incFor(tpl),
        machine: isMachineEx(tpl) || undefined,
        amrap: tpl.amrap,
        from: tpl.equip.map((e) => equipName(e)).slice(0, 2).join("+"),
        muscles: tpl.pri.map((m) => muscleName(m)).slice(0, 2).join("/"),
        // โหมดอังกฤษไม่ต้องมีบรรทัดชื่อไทย ชื่อหลักเป็นอังกฤษอยู่แล้ว
        th: subName(tpl) || undefined,
        tip: tipOf(tpl),
      });
    }

    return out.slice(0, 60);
  }, [data.exercises, ex, mode, q]);

  function pick(picked: SwapTarget) {
    const target: SwapTarget = { ...picked, sets: ex && mode === "swap" ? ex.sets : picked.sets };
    if (mode === "program" && day) {
      const dup = data.exercises.some((e) => e.day === day && normName(e.name) === normName(target.name));
      if (dup) {
        toast(t(`${picked.name} อยู่ในวันนี้แล้ว`, `${picked.name} is already on this day`));
        return;
      }
      update((d) => void addToProgram(d, target, day));
      toast(t(`เพิ่ม ${picked.name} เข้าตารางแล้ว`, `Added ${picked.name} to your program`));
      return; // ไม่ปิด — สร้างตารางคือเพิ่มหลายท่าติดกัน ปิดทุกครั้งต้องกดเปิดใหม่ทุกท่า
    }
    update((d) => (mode === "swap" && ex ? setSwap(d, ex.origId, target) : addExtra(d, target)));
    toast(
      mode === "swap"
        ? t(`วันนี้เปลี่ยนเป็น ${picked.name}`, `Swapped to ${picked.name} for today`)
        : t(`เพิ่ม ${picked.name} เข้าวันนี้แล้ว`, `Added ${picked.name} to today`),
    );
    onClose();
  }

  return (
    <div className="glass-inset p-3 mb-3 rise">
      <div className="flex items-center justify-between mb-2">
        <div className="font-mono2 text-[11px] " style={{ color: "var(--cyan-dim)" }}>
          {mode === "swap"
            ? t("เปลี่ยนท่าเฉพาะวันนี้", "Swap for today only")
            : mode === "program" && day
              ? t(`เพิ่มเข้าตาราง${slotName(data, day)}`, `Add to ${slotName(data, day)}`)
              : t("เพิ่มท่าเฉพาะวันนี้", "Add for today only")}
        </div>
        <button className="font-mono2 text-[11px]" style={{ color: "var(--dim)" }} onClick={onClose}>
          {t("ปิด ✕", "Close ✕")}
        </button>
      </div>
      <p className="text-[11px] mb-2" style={{ color: "var(--mut)" }}>
        {mode === "swap" ? (
          <>
            {t("แทน", "Replaces")} <b style={{ color: "var(--ink)" }}>{ex?.name}</b>{" "}
            {t("เฉพาะวันนี้ — พรุ่งนี้กลับไปใช้ท่าเดิมเอง", "for today only — tomorrow it's back to normal")}
          </>
        ) : mode === "program" ? (
          <>{t("เลือกได้หลายท่าติดกัน ท่าจะอยู่ในตารางทุกสัปดาห์ — เสร็จแล้วกดปิด", "Pick as many as you like — they stay in your program every week. Close when done.")}</>
        ) : (
          <>{t("เลือกจากคลังท่าหรือท่าในโปรแกรม — เพิ่มเฉพาะวันนี้ พรุ่งนี้หายไปเอง", "Pick from the library or your own program — today only, gone tomorrow")}</>
        )}
      </p>

      <input
        className="w-full px-3 py-2 text-[13px] mb-2"
        /* ตัวอย่างฝั่งอังกฤษจงใจมีไทยติดไว้ ให้รู้ว่ายังพิมพ์ไทยค้นได้ */
        placeholder={t("ค้นหาท่า — พิมพ์ไทยหรืออังกฤษ เช่น สควอท, อก, bench, ดัมเบล", "Search — English or Thai, e.g. squat, bench, อก, ดัมเบล")} // i18n-ok
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />

      <div className="max-h-[300px] overflow-y-auto -mx-1 px-1">
        {options.map((o) => (
          <div key={o.name} className="hairline first:border-0">
            <div className="flex items-center gap-1.5 py-2 px-1">
              <button onClick={() => pick(o)} className="flex-1 min-w-0 text-left active:scale-[.99] transition-transform">
                <span className="block text-[13px] truncate">
                  {o.name}
                  {o.machine ? " ⚙" : ""}
                </span>
                {o.th && (
                  <span className="block text-[12.5px] truncate" style={{ color: "var(--mut)" }}>
                    {o.th}
                  </span>
                )}
                <span className="block font-mono2 text-[11px] mt-0.5" style={{ color: "var(--dim)" }}>
                  {o.from} · {o.muscles} · {o.sets}×{o.amrap ? t("สุดแรง", "AMRAP") : `${o.rmin}-${o.rmax}`}
                </span>
              </button>
              {o.tip && (
                <button
                  className="w-6 h-6 rounded-lg shrink-0 text-[11px] font-mono2"
                  style={{
                    background: openTip === o.name ? "var(--acc-18)" : "transparent",
                    border: "1px solid var(--edge)",
                    color: openTip === o.name ? "var(--acc)" : "var(--dim)",
                  }}
                  aria-label={t("วิธีเล่น", "How to do it")}
                  onClick={() => setOpenTip(openTip === o.name ? null : o.name)}
                >
                  ?
                </button>
              )}
              <button
                className="font-mono2 text-[11px] shrink-0 px-1"
                style={{ color: "var(--acc)" }}
                onClick={() => pick(o)}
              >
                {mode === "swap" ? t("ใช้แทน", "Use") : t("+ เพิ่ม", "+ Add")}
              </button>
            </div>
            {openTip === o.name && o.tip && (
              <p
                className="text-[12.5px] leading-relaxed px-2 pb-2.5 -mt-0.5"
                style={{ color: "var(--ink)" }}
              >
                💡 {o.tip}
              </p>
            )}
          </div>
        ))}
        {options.length === 0 && (
          <p className="text-[12.5px] py-2" style={{ color: "var(--dim)" }}>
            {t('ไม่เจอท่านี้ในคลัง — กด "ใช้ชื่อนี้" ด้านล่างเพื่อเพิ่มเองได้', 'Not in the library — hit "Use this name" below to add it yourself')}
          </p>
        )}
      </div>

      <div className="flex gap-2 mt-2.5">
        <button
          className="btn-cy w-full !py-2 !text-[12px]"
          onClick={() => {
            const name = q.trim();
            if (name.length < 2) {
              toast(t("พิมพ์ชื่อท่าในช่องค้นหาก่อน", "Type a name in the search box first"));
              return;
            }
            pick({
              name,
              type: ex?.type ?? "weight",
              sets: ex?.sets ?? 3,
              rmin: ex?.rmin ?? 8,
              rmax: ex?.rmax ?? 12,
              unit: ex?.unit ?? "kg",
              inc: ex?.inc ?? 2.5,
              machine: ex?.machine,
              amrap: ex?.amrap,
            });
          }}
        >
          {t(`ใช้ชื่อ "${q.trim() || "…"}" เป็นท่าใหม่`, `Use "${q.trim() || "…"}" as a new exercise`)}
        </button>
      </div>

      {mode === "swap" && ex?.swapped && (
        <button
          className="btn-gh w-full !py-2 !text-[12.5px] mt-2.5"
          onClick={() => {
            update((d) => clearSwap(d, ex.origId));
            toast(t("กลับไปใช้ท่าเดิมแล้ว", "Back to the original exercise"));
            onClose();
          }}
        >
          {t("↩ คืนท่าเดิมตามโปรแกรม", "↩ Restore the programmed exercise")}
        </button>
      )}
      {mode === "swap" && ex?.extra && (
        <button
          className="btn-gh w-full !py-2 !text-[12.5px] mt-2.5"
          style={{ color: "var(--bad)", borderColor: "color-mix(in srgb, var(--bad) 38%, transparent)" }}
          onClick={() => {
            update((d) => removeExtra(d, ex.name));
            toast(t("เอาท่าออกจากวันนี้แล้ว", "Removed from today"));
            onClose();
          }}
        >
          {t("✕ เอาท่านี้ออกจากวันนี้", "✕ Remove from today")}
        </button>
      )}
    </div>
  );
}
