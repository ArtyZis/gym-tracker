// คลังท่า — เปิดดูเล่นได้ตามกล้ามเนื้อ ไม่ต้องรู้ชื่อท่ามาก่อนถึงจะหาเจอ

import { useMemo, useState } from "react";
import { useApp } from "../AppContext";
import type { MuscleKey } from "../lib/muscles";
import { MUSCLE_KEYS, equipName, muscleName } from "../lib/muscles";
import { EXERCISE_COUNT, TIER_RANK, searchExercises, subName, tierOf } from "../lib/exerciseDB";
import { normName } from "../lib/store";
import { t } from "../lib/i18n";

export default function LibraryView() {
  const { data, guide } = useApp();
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleKey | null>(null);
  const mine = useMemo(() => new Set(data.exercises.map((e) => normName(e.name))), [data.exercises]);
  const list = useMemo(() => {
    const found = searchExercises(q, EXERCISE_COUNT).filter((x) => !muscle || x.pri.includes(muscle));
    // ไม่ได้พิมพ์ค้น = เรียงท่าที่คุ้มสุดขึ้นก่อน · พิมพ์แล้วใช้ลำดับความตรงของตัวค้นหา
    return q.trim() ? found : [...found].sort((a, b) => TIER_RANK[tierOf(a.name)] - TIER_RANK[tierOf(b.name)]);
  }, [q, muscle]);

  const chip = (key: MuscleKey | null, label: string) => {
    const on = muscle === key;
    return (
      <button key={key ?? "all"} aria-pressed={on} onClick={() => setMuscle(key)} className="shrink-0 px-3.5 py-2 rounded-xl text-[13px]" style={on ? { background: "var(--acc)", color: "var(--on-acc)", fontWeight: 600 } : { background: "var(--plate)", border: "1px solid var(--edge)", color: "var(--mut)" }}>
        {label}
      </button>
    );
  };

  return (
    <div className="rise">
      <input
        className="w-full px-3.5 py-3 text-[14px]"
        placeholder={t("ค้นหาท่า เช่น สควอท, อก, ดัมเบล", "Search, e.g. squat, chest, dumbbell")}
        aria-label={t("ค้นหาท่า", "Search exercises")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="scroll-x flex gap-1.5 my-3 -mx-4 px-4">
        {chip(null, t("ทั้งหมด", "All"))}
        {MUSCLE_KEYS.map((m) => chip(m, muscleName(m)))}
      </div>
      <div className="glass px-4">
        {list.map((x) => (
          <button key={x.name} onClick={() => guide(x.name)} className="hairline first:border-0 w-full text-left py-3 flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold">{x.name}</span>
              <span className="block text-[12.5px] mt-0.5" style={{ color: "var(--mut)" }}>
                {[subName(x), x.equip.map(equipName).join(" + ")].filter(Boolean).join(" · ")}
              </span>
            </span>
            {mine.has(normName(x.name)) && (
              <span className="text-[11.5px] shrink-0" style={{ color: "var(--acc)" }}>
                {t("ในตาราง", "In program")}
              </span>
            )}
            <span className="shrink-0" style={{ color: "var(--dim)" }}>
              ›
            </span>
          </button>
        ))}
        {!list.length && (
          <p className="text-[13px] py-5 text-center" style={{ color: "var(--mut)" }}>
            {t("ไม่เจอท่านี้ ลองคำอื่นหรือเปลี่ยนกล้ามเนื้อที่เลือก", "Nothing found. Try another word or muscle.")}
          </p>
        )}
      </div>
      <p className="text-[12px] text-center mt-3" style={{ color: "var(--dim)" }}>
        {t(`${list.length} จาก ${EXERCISE_COUNT} ท่า`, `${list.length} of ${EXERCISE_COUNT} exercises`)}
      </p>
    </div>
  );
}
