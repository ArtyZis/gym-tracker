// รายละเอียดหนึ่งท่า — กราฟแรง ประวัติล่าสุด และลบประวัติ
// ไม่มีอะไรในแผ่นนี้ถูกล็อก ยกเว้นการคาดการณ์ ซึ่งผู้เรียกเป็นคนส่งมาว่าให้เห็นไหม

import { useApp } from "../AppContext";
import type { SessionLog, SetLog } from "../lib/store";
import { normName } from "../lib/store";
import type { LiftReport } from "../lib/performance";
import { keyOf } from "../lib/performance";
import { sessionKind, unitsById } from "../lib/units";
import { locale, t } from "../lib/i18n";
import Sheet from "./Sheet";
import { Kicker } from "./ui";

const setText = (s: SetLog): string => (s.weight ? `${s.weight}×${s.reps ?? 0}` : s.reps ? `${s.reps}` : `${s.duration ?? 0}${t("วิ", "s")}`);
const day = (iso: string): string => new Date(iso + "T12:00:00").toLocaleDateString(locale(), { day: "numeric", month: "short" });

export const metricUnit = (l: LiftReport): string => (l.metric === "kg" ? l.unit : l.metric === "reps" ? t("ครั้ง", "reps") : t("วิ", "sec"));

export default function LiftSheet({ lift, forecast, onClose }: { lift: LiftReport; forecast: boolean; onClose: () => void }) {
  const { data, update, toast, guide } = useApp();
  const u = metricUnit(lift);
  const pts = lift.points.slice(-20);

  function wipe() {
    if (!confirm(t(`ลบประวัติทั้งหมดของ "${lift.name}"? กู้กลับไม่ได้`, `Delete all history for "${lift.name}"? This can't be undone.`))) return;
    update((d) => {
      // ท่าเดียวกันอาจอยู่หลายวัน และมีสำเนาในคลัง ต้องลบให้ครบ ไม่งั้นรีเฟรชแล้วโผล่กลับมา
      const same = (n?: string) => !!n && (keyOf(n) === lift.key.split("|")[0] || normName(n) === normName(lift.name));
      // ลบเฉพาะหน่วยที่กราฟนี้แสดง — ลบกราฟ "แผ่น" แล้วประวัติที่จดเป็น kg ต้องไม่หายตาม
      const unit = unitsById(d);
      const inProgram = (id: string) => lift.exIds.includes(id) || same(d.exercises.find((e) => e.id === id)?.name);
      const clear = (map: Record<string, SessionLog[]>, k: string, u?: string) => {
        map[k] = map[k].filter((s) => sessionKind(s, u) !== lift.kind);
        if (!map[k].length) delete map[k];
      };
      for (const id of Object.keys(d.history)) if (inProgram(id) || same(d.exNames?.[id]?.name)) clear(d.history, id, unit(id));
      for (const n of Object.keys(d.historyArchive ?? {})) if (same(n)) clear(d.historyArchive!, n, d.exercises.find((e) => same(e.name))?.unit);
    });
    toast(t("ลบประวัติท่านี้แล้ว", "History deleted"));
    onClose();
  }

  return (
    <Sheet
      title={lift.name}
      sub={lift.metric === "kg" ? t("กราฟคือน้ำหนักที่ประเมินว่ายกได้ครั้งเดียว", "The chart is your estimated one-rep max") : t("กราฟคือเซตที่ดีที่สุดของแต่ละวัน", "The chart is your best set each day")}
      onClose={onClose}
    >
      <div className="flex gap-6 mb-3">
        <Big label={t("ตอนนี้", "Now")} v={lift.current} u={u} />
        <Big label={t("ดีสุด", "Best")} v={lift.best} u={u} />
        {forecast && lift.next4w && <Big label={t("อีก 4 สัปดาห์", "In 4 weeks")} v={`${Math.round(lift.next4w[0])}-${Math.round(lift.next4w[1])}`} u={u} accent />}
      </div>
      <Chart pts={pts.map((p) => p.value)} from={pts[0]?.date} to={pts[pts.length - 1]?.date} />

      <div className="mt-5">
        <Kicker>{t("ครั้งล่าสุด", "Recent sessions")}</Kicker>
        {lift.points
          .slice(-8)
          .reverse()
          .map((p) => (
            <div key={p.date} className="flex items-baseline gap-3 py-2.5 hairline first:border-0 text-[13.5px]">
              <span className="w-[62px] shrink-0" style={{ color: "var(--mut)" }}>
                {day(p.date)}
              </span>
              <span className="flex-1 font-mono2 text-[14.5px]">{p.sets.map(setText).join("  ")}</span>
              {p.rir !== undefined && (
                <span className="text-[12px] shrink-0" style={{ color: "var(--dim)" }}>
                  {t(`เหลือ ${p.rir}`, `${p.rir} left`)}
                </span>
              )}
            </div>
          ))}
      </div>
      <div className="flex gap-2 mt-4">
        <button className="btn-gh flex-1 !text-[13px]" onClick={() => { onClose(); guide(lift.name); }}>
          {t("ดูวิธีทำ", "How to do it")}
        </button>
        <button className="btn-danger flex-1 !text-[13px]" onClick={wipe}>
          {t("ลบประวัติท่านี้", "Delete history")}
        </button>
      </div>
    </Sheet>
  );
}

const Big = ({ label, v, u, accent }: { label: string; v: number | string; u: string; accent?: boolean }) => (
  <div>
    <div className="text-[12px]" style={{ color: "var(--mut)" }}>
      {label}
    </div>
    <div className="font-disp font-bold text-[30px] leading-none mt-1" style={accent ? { color: "var(--acc)" } : undefined}>
      {v} <span className="text-[14px]" style={{ color: "var(--mut)" }}>{u}</span>
    </div>
  </div>
);

function Chart({ pts, from, to }: { pts: number[]; from?: string; to?: string }) {
  if (pts.length < 2)
    return (
      <p className="text-[13px] py-4" style={{ color: "var(--dim)" }}>
        {t("เล่นอีกครั้งแล้วกราฟจะขึ้น", "Train it once more and a chart appears")}
      </p>
    );
  const H = 130;
  const lo = Math.min(...pts);
  const hi = Math.max(...pts);
  const pad = Math.max((hi - lo) * 0.15, hi * 0.01, 0.5);
  const y = (v: number) => H - 8 - ((v - lo + pad) / (hi - lo + pad * 2)) * (H - 16);
  const x = (i: number) => 34 + (i * 296) / (pts.length - 1);
  const line = pts.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const top = pts.indexOf(hi);
  return (
    <>
      <svg viewBox={`0 0 340 ${H}`} className="w-full block draw" role="img" aria-label={t(`จาก ${pts[0]} ไป ${pts[pts.length - 1]}`, `From ${pts[0]} to ${pts[pts.length - 1]}`)}>
        {(hi > lo ? [hi, lo] : [hi]).map((v) => (
          <g key={v}>
            <line x1="34" x2="334" y1={y(v)} y2={y(v)} stroke="var(--edge)" />
            <text x="28" y={y(v) + 4} textAnchor="end" fontSize="12" fill="var(--mut)" className="font-mono2">
              {Math.round(v)}
            </text>
          </g>
        ))}
        <path d={`${line}L${x(pts.length - 1)} ${H}L34 ${H}Z`} fill="var(--acc)" opacity="0.1" />
        <path d={line} fill="none" stroke="var(--acc)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={x(top)} cy={y(hi)} r="4.5" fill="var(--acc)" stroke="var(--plate)" strokeWidth="2" />
      </svg>
      <div className="flex justify-between text-[12px] pl-8" style={{ color: "var(--dim)" }}>
        <span>{from && day(from)}</span>
        <span>{to && day(to)}</span>
      </div>
    </>
  );
}
