// วิธีทำท่า — ขั้นตอน จุดที่พลาดบ่อย กล้ามที่ใช้ และปุ่มเพิ่มเข้าตารางในแผ่นเดียว

import { useApp } from "../AppContext";
import { addToProgram, normName } from "../lib/store";
import { activeDays, slotName, slotShort } from "../lib/loop";
import { findTemplate, incFor, isMachineEx, subName, tipOf, unitFor } from "../lib/exerciseDB";
import { equipName, injuryName, muscleName } from "../lib/muscles";
import { getInjuries } from "../lib/profile";
import { howTo, videoUrl } from "../lib/howto";
import { t } from "../lib/i18n";
import Sheet from "./Sheet";

export default function ExerciseGuide({ name, onClose }: { name: string; onClose: () => void }) {
  const { data, update, toast } = useApp();
  const tpl = findTemplate(name);
  const guide = howTo(name);
  const hurts = tpl?.avoid?.filter((a) => getInjuries(data).includes(a)) ?? [];
  const has = (d: string) => data.exercises.some((e) => e.day === d && normName(e.name) === normName(name));

  return (
    <Sheet title={name} sub={tpl && subName(tpl)} onClose={onClose}>
      {tpl && (
        <div className="flex flex-wrap gap-1.5 mb-4 text-[12px]">
          {tpl.pri.map((m) => (
            <span key={m} className="px-2.5 py-1 rounded-lg font-semibold" style={{ background: "var(--acc-18)", color: "var(--acc)" }}>
              {muscleName(m)}
            </span>
          ))}
          {tpl.sec?.map((m) => (
            <span key={m} className="px-2.5 py-1 rounded-lg" style={{ background: "var(--well)", color: "var(--mut)" }}>
              {muscleName(m)}
            </span>
          ))}
          <span className="py-1 pl-1" style={{ color: "var(--dim)" }}>
            {tpl.equip.map(equipName).join(" + ")}
          </span>
        </div>
      )}

      {hurts.length > 0 && (
        <p className="text-[13px] leading-relaxed px-3 py-2.5 mb-4 rounded-xl" style={{ background: "color-mix(in srgb, var(--warn) 13%, transparent)", color: "var(--warn)" }}>
          {t(`คุณแจ้งไว้ว่ามีปัญหา${hurts.map(injuryName).join(" ")} ท่านี้ลงน้ำหนักตรงนั้นโดยตรง`, `You flagged ${hurts.map(injuryName).join(", ").toLowerCase()} — this lift loads it directly.`)}
        </p>
      )}

      {guide ? (
        <>
          <ol className="m-0 p-0 list-none flex flex-col gap-3.5">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center font-disp font-bold text-[14px]" style={{ background: "var(--acc)", color: "var(--on-acc)" }}>
                  {i + 1}
                </span>
                <span className="text-[14.5px] leading-relaxed">{s}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 px-3 py-3 rounded-xl" style={{ background: "var(--well)", border: "1px solid var(--edge)" }}>
            <div className="text-[12px] font-semibold mb-1" style={{ color: "var(--bad)" }}>
              {t("พลาดบ่อย", "Common mistake")}
            </div>
            <div className="text-[13.5px] leading-relaxed">{guide.mistake}</div>
            {tpl && (
              <>
                <div className="text-[12px] font-semibold mt-3 mb-1" style={{ color: "var(--good)" }}>
                  {t("เคล็ดลับของท่านี้", "Tip for this lift")}
                </div>
                <div className="text-[13.5px] leading-relaxed">{tipOf(tpl)}</div>
              </>
            )}
          </div>
        </>
      ) : (
        <p className="text-[13.5px] leading-relaxed" style={{ color: "var(--mut)" }}>
          {t("ท่านี้คุณตั้งชื่อเอง ยังไม่มีขั้นตอนในคลัง ลองดูจากวิดีโอแทน", "You named this one yourself, so there are no steps for it. Try the videos instead.")}
        </p>
      )}

      <a className="btn-gh w-full !py-3 !text-[13.5px] mt-4 block text-center no-underline" href={videoUrl(name)} target="_blank" rel="noopener noreferrer">
        {t("ค้นคลิปท่านี้ใน YouTube", "Find videos on YouTube")}
      </a>

      {tpl && (
        <div className="mt-5">
          <div className="text-[13px] font-semibold mb-2">{t("เพิ่มเข้าตารางวันไหน", "Add to which day?")}</div>
          <div className="flex gap-1.5">
            {activeDays(data).map((d) => {
              const on = has(d);
              return (
                <button
                  key={d}
                  disabled={on}
                  className="flex-1 py-3 rounded-xl text-[13px] font-semibold"
                  style={on ? { background: "var(--acc-18)", color: "var(--acc)" } : { background: "var(--well)", border: "1px solid var(--edge-hi)", color: "var(--ink)" }}
                  aria-label={on ? t(`อยู่ใน${slotName(data, d)}แล้ว`, `Already on ${slotName(data, d)}`) : t(`เพิ่มเข้า${slotName(data, d)}`, `Add to ${slotName(data, d)}`)}
                  onClick={() => {
                    update((x) => void addToProgram(x, { name: tpl.name, type: tpl.type, sets: tpl.sets, rmin: tpl.rmin, rmax: tpl.rmax, unit: unitFor(tpl), inc: incFor(tpl), machine: isMachineEx(tpl) || undefined, amrap: tpl.amrap }, d));
                    toast(t(`เพิ่มเข้า${slotName(data, d)}แล้ว`, `Added to ${slotName(data, d)}`));
                  }}
                >
                  {slotShort(data, d)}
                  {on && " ✓"}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </Sheet>
  );
}
