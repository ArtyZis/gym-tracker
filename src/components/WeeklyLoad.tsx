// งานจริงต่อสัปดาห์ — ตัวเลขที่ผู้ใช้บันทึกเอง ห้ามล็อก (คำแนะนำอยู่ใน PerformanceView)

import { useApp } from "../AppContext";
import { currentWeekStart, weeklyLoad } from "../lib/load";
import { daysText, setsText, t } from "../lib/i18n";
import { Kicker } from "./ui";

const shortDate = (iso: string): string => {
  const [, m, d] = iso.split("-");
  return `${Number(d)}/${Number(m)}`;
};

export default function WeeklyLoad() {
  const { data } = useApp();
  const weeks = weeklyLoad(data, 8);
  // ต้องมีอย่างน้อย 2 สัปดาห์ถึงจะมีอะไรให้เทียบ
  if (weeks.length < 2) return null;
  const thisWeek = currentWeekStart();
  const peak = Math.max(...weeks.map((w) => w.sets), 1);
  const last = weeks[weeks.length - 1];

  return (
    <div className="glass">
      <Kicker>{t("เซตต่อสัปดาห์", "Sets per week")}</Kicker>
      <div className="flex items-end gap-2" style={{ height: 116 }}>
        {weeks.map((w) => {
          const running = w.start === thisWeek; // ยังไม่จบสัปดาห์ แท่งจึงเป็นเส้นประ ไม่ให้เข้าใจว่าฝึกน้อยลง
          return (
            <div key={w.start} className="flex-1 flex flex-col items-center justify-end gap-1" title={`${w.start} · ${setsText(w.sets)} · ${w.volume.toLocaleString()} kg`}>
              <span className="font-mono2 text-[13px] font-semibold leading-none">{w.sets}</span>
              <div
                className="w-full grow-y"
                style={{
                  height: Math.max(4, (w.sets / peak) * 74),
                  borderRadius: "5px 5px 2px 2px",
                  background: running ? "transparent" : "var(--acc)",
                  border: running ? "1.5px dashed var(--acc)" : "none",
                }}
              />
              <span className="font-mono2 text-[11.5px]" style={{ color: "var(--dim)" }}>
                {shortDate(w.start)}
              </span>
            </div>
          );
        })}
      </div>
      <p className="text-[13px] mt-3" style={{ color: "var(--mut)" }}>
        {last.start === thisWeek ? t("สัปดาห์นี้ถึงตอนนี้", "This week so far") : t("สัปดาห์ล่าสุด", "Latest week")} {daysText(last.days)} · {setsText(last.sets)}{last.volume > 0 && ` · ${last.volume.toLocaleString()} kg`}
      </p>
    </div>
  );
}
