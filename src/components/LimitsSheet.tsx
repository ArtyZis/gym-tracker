// ข้อจำกัดของผู้ฝึก — ระดับ อาการเจ็บ เวลาและเซตต่อครั้ง
//
// เหลือเท่าที่ตัววิเคราะห์อ่านจริง ไม่ตั้งเลยก็ใช้ได้ (ค่ากลางอยู่ใน lib/profile.ts)

import { useApp } from "../AppContext";
import type { Experience, InjuryKey } from "../lib/muscles";
import { VOLUME_TARGETS, experienceDesc, experienceName, injuryName } from "../lib/muscles";
import { getExperience, getInjuries, getMaxSetsPerSession, getTimeCap } from "../lib/profile";
import { t } from "../lib/i18n";
import Sheet from "./Sheet";
import { Chip, NumberField } from "./ui";

const EXPERIENCES: Experience[] = ["beginner", "intermediate", "advanced"];
const INJURIES: InjuryKey[] = ["lower_back", "shoulder", "knee", "elbow", "wrist"];

export default function LimitsSheet({ onClose }: { onClose: () => void }) {
  const { data, update, toast } = useApp();
  const exp = getExperience(data);
  const injuries = getInjuries(data);
  const timeCap = getTimeCap(data);
  const maxSets = getMaxSetsPerSession(data);
  const target = VOLUME_TARGETS[exp];

  return (
    <Sheet title={t("ข้อจำกัดของฉัน", "My limits")} sub={t("ไม่ตั้งก็ได้ ตั้งแล้วคำแนะนำจะตรงกับคุณขึ้น", "Optional. Fill it in and suggestions fit you better.")} onClose={onClose}>
      <div className="text-[15px] font-semibold mb-2">{t("ระดับประสบการณ์", "Experience level")}</div>
      <div className="flex flex-wrap gap-1.5 mb-1">
        {EXPERIENCES.map((e) => (
          <Chip key={e} on={exp === e} onClick={() => update((d) => { d.profile = { ...d.profile, experience: e }; })}>
            {experienceName(e)}
          </Chip>
        ))}
      </div>
      <p className="text-[12.5px] mb-5" style={{ color: "var(--mut)" }}>
        {experienceDesc(exp)} · {t("เป้าหมาย", "target")}{" "}
        <b style={{ color: "var(--acc)" }}>
          {t(`${target.min}-${target.max} เซต/สัปดาห์`, `${target.min}-${target.max} sets/week`)}
        </b>{" "}
        {t("ต่อกล้ามเนื้อ", "per muscle")}
      </p>

      <div className="text-[15px] font-semibold mb-1">{t("อาการบาดเจ็บ (ถ้ามี)", "Injuries (if any)")}</div>
      <p className="text-[12.5px] mb-1.5" style={{ color: "var(--mut)" }}>
        {t(
          "ระบบจะไม่เสนอท่าที่เสี่ยงซ้ำเติม — แต่ควรปรึกษาแพทย์/นักกายภาพก่อนฝึกต่อ",
          "We won't suggest lifts that could make it worse — but see a doctor or physio before training on it",
        )}
      </p>
      <div className="flex flex-wrap gap-1.5 mb-5">
        {INJURIES.map((k) => {
          const on = injuries.includes(k);
          return (
            <Chip
              key={k}
              on={on}
              onClick={() =>
                update((d) => {
                  const cur = d.profile?.injuries ?? [];
                  d.profile = { ...d.profile, injuries: on ? cur.filter((x) => x !== k) : [...cur, k] };
                })
              }
            >
              {on ? "✓ " : ""}
              {injuryName(k)}
            </Chip>
          );
        })}
      </div>

      <div className="hairline pt-3">
        <div className="text-[15px] font-semibold mb-2">{t("ข้อจำกัดต่อครั้ง", "Per-session limits")}</div>
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="block text-[12.5px] mb-1" style={{ color: "var(--mut)" }}>{t("เวลาสูงสุด (นาที)", "Max time (min)")}</span>
            <NumberField
              className="w-full px-3 py-2 text-[16px]"
              value={timeCap}
              min={20}
              max={240}
              onCommit={(v) => update((d) => { d.constraints = { ...d.constraints, sessionTimeCapMinutes: v }; })}
            />
          </label>
          <label className="flex-1">
            <span className="block text-[12.5px] mb-1" style={{ color: "var(--mut)" }}>{t("เซตสูงสุด", "Max sets")}</span>
            <NumberField
              className="w-full px-3 py-2 text-[16px]"
              value={maxSets}
              min={5}
              max={60}
              onCommit={(v) => update((d) => { d.constraints = { ...d.constraints, maxSetsPerSession: v }; })}
            />
          </label>
        </div>
        <button
          className="btn-gh w-full !py-2 !text-[12.5px] mt-2.5"
          onClick={() => {
            update((d) => { d.profile = undefined; d.constraints = undefined; });
            toast(t("คืนค่าเริ่มต้นแล้ว", "Reset to defaults"));
          }}
        >
          {t("คืนค่าเริ่มต้น", "Reset to defaults")}
        </button>
      </div>
    </Sheet>
  );
}
