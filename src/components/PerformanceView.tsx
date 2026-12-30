// ผลฝึก — อ่านจากเซตที่ยกจริง ไม่ใช่จากตารางที่วางไว้ (ตรรกะทั้งหมดอยู่ใน lib/performance.ts)
//
// ลำดับบนหน้า = ลำดับที่คนถาม: สัปดาห์นี้ดันได้ไหม -> แก้อะไรก่อน -> ท่าไหนเป็นยังไง -> ตัวเลขประกอบ
//
// ฟรี: ตัวเลขทุกตัวที่มาจากสิ่งที่ผู้ใช้จดเอง (1RM กราฟ ประวัติ เซตต่อสัปดาห์)
// จ่าย: ข้อสรุปและคำแนะนำ (ดันหรือเบา ท่าไหนตันเพราะอะไร น้ำหนักเรียกวันแข่ง)

import { useMemo, useState } from "react";
import { useApp } from "../AppContext";
import type { Insight, LiftReport, Performance, Trend } from "../lib/performance";
import { analyzePerformance, applyInsight, compName } from "../lib/performance";
import { muscleName } from "../lib/muscles";
import { isPremium } from "../lib/premium";
import { daysText, t } from "../lib/i18n";
import { Beetle } from "./Brand";
import LiftSheet, { metricUnit } from "./LiftSheet";
import WeeklyLoad from "./WeeklyLoad";
import { Chip, CountUp, Kicker, PremiumLock, Spark, ToggleRow } from "./ui";

const TREND: Record<Trend, { color: string; text: (l: LiftReport) => string }> = {
  up: { color: "var(--good)", text: (l) => t(`ขึ้น ${l.pctPerWeek}%/สัปดาห์`, `Up ${l.pctPerWeek}%/wk`) },
  flat: { color: "var(--mut)", text: () => t("ทรงตัว", "Holding") },
  stalled: { color: "var(--warn)", text: () => t("ตัน", "Stalled") },
  down: { color: "var(--bad)", text: (l) => t(`ตก ${Math.abs(l.pctPerWeek ?? 0)}%/สัปดาห์`, `Down ${Math.abs(l.pctPerWeek ?? 0)}%/wk`) },
  new: { color: "var(--dim)", text: (l) => t(`อีก ${l.need} ครั้งถึงรู้ผล`, `${l.need} more to read`) },
  stale: { color: "var(--dim)", text: () => t("ไม่ได้เล่นนานแล้ว", "Not trained lately") },
};

export default function PerformanceView() {
  const { data, update, toast, goTab } = useApp();
  const p = useMemo(() => analyzePerformance(data), [data]);
  const premium = isPremium(data);
  const [open, setOpen] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const picked = p.lifts.find((l) => l.key === open);

  if (!p.lifts.length)
    return (
      <div className="rise text-center pt-6">
        <div className="flex justify-center mb-4">
          <Beetle size={120} lit={1} />
        </div>
        <h2 className="font-disp font-bold text-[28px] leading-tight">{t("ยังไม่มีอะไรให้อ่าน", "Nothing to read yet")}</h2>
        <p className="text-[14px] mt-2 mb-5 leading-relaxed" style={{ color: "var(--mut)" }}>
          {t("ติ๊กเซตแรกในหน้าวันนี้ พอเล่นท่าเดิมครบ 4 ครั้งจะเริ่มบอกได้ว่าแรงขึ้นหรือตัน", "Tick your first set on Today. After four sessions of a lift we can tell if it's climbing or stuck.")}
        </p>
        <button className="btn-cy w-full" onClick={() => goTab("today")}>
          {t("ไปหน้าวันนี้", "Go to Today")}
        </button>
      </div>
    );

  function apply(i: Insight) {
    if (!i.action) return;
    update((d) => applyInsight(d, i.action!));
    toast(i.action.kind === "deload" ? t("เริ่มสัปดาห์เบาแล้ว", "Light week started") : t("ปรับแล้ว หน้าวันนี้จะใช้ค่าใหม่", "Done. Today will use the new numbers."), true);
  }

  const mine = p.lifts.filter((l) => l.exIds.length);
  const old = p.lifts.filter((l) => !l.exIds.length);
  const list = all ? [...mine, ...old] : mine.slice(0, 6);

  return (
    <div className="rise">
      {premium ? <Verdict p={p} onStop={() => update((d) => void (d.deload = undefined))} /> : null}

      {!premium ? (
        <PremiumLock label={t("ปลดล็อกเพื่อดูว่าสัปดาห์นี้ควรดันหรือเบา ท่าไหนตันเพราะอะไร และต้องแก้ยังไง", "Unlock to see whether to push or back off, which lifts are stuck and why, and what to change")}>
          <div className="h-44 rounded-[18px]" style={{ background: "var(--acc-24)" }} />
        </PremiumLock>
      ) : p.insights.length > 0 ? (
        <div className="glass">
          <Kicker>{t("แก้ตรงนี้ก่อน", "Fix these first")}</Kicker>
          {p.insights.map((i, n) => (
            <div key={i.id} className="flex gap-3.5 py-4 hairline first:border-0 first:pt-0">
              <span className="font-disp font-bold text-[40px] leading-[.9] w-6 shrink-0" style={{ color: i.tone === "bad" ? "var(--bad)" : "var(--warn)" }}>
                {n + 1}
              </span>
              <div className="min-w-0 flex-1">
                <b className="block text-[16px] font-semibold leading-snug">{i.title}</b>
                <p className="text-[13px] mt-1 leading-relaxed" style={{ color: "var(--mut)" }}>
                  {i.why}
                </p>
                <p className="text-[14px] mt-1.5 leading-relaxed">{i.todo}</p>
                <div className="flex gap-2 mt-2.5 empty:hidden">
                  {i.action && (
                    <button className="btn-cy !py-2 !px-4 !text-[13px]" onClick={() => apply(i)}>
                      {i.action.kind === "deload" ? t("เริ่มสัปดาห์เบา", "Start light week") : t("ปรับให้เลย", "Do it for me")}
                    </button>
                  )}
                  {i.lift && (
                    <button className="btn-gh !py-2 !px-4 !text-[13px]" onClick={() => setOpen(i.lift!)}>
                      {t("ดูกราฟ", "See chart")}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="glass">
        <Kicker right={<span className="text-[12px]" style={{ color: "var(--dim)" }}>{t("ประเมิน 1RM", "Est. 1RM")}</span>}>{t("แรงของแต่ละท่า", "Strength by lift")}</Kicker>
        {list.map((l) => {
          const tr = TREND[l.trend];
          return (
            <button key={l.key} className="w-full flex items-center gap-3 py-3 hairline first:border-0 text-left" onClick={() => setOpen(l.key)}>
              <span className="min-w-0 flex-1">
                <span className="block text-[14.5px] font-semibold truncate">{l.name}</span>
                {premium && (
                  <span className="block text-[12.5px] mt-0.5" style={{ color: tr.color }}>
                    {tr.text(l)}
                  </span>
                )}
              </span>
              <span className="w-[74px] shrink-0">{l.points.length > 1 && <Spark pts={l.points.slice(-10).map((x) => x.value)} color={premium ? tr.color : "var(--mut)"} height={30} />}</span>
              <span className="w-[66px] text-right shrink-0">
                <b className="font-disp text-[21px] leading-none">{Math.round(l.current)}</b> <span className="text-[11.5px]" style={{ color: "var(--dim)" }}>{metricUnit(l)}</span>
              </span>
            </button>
          );
        })}
        {p.lifts.length > list.length || all ? (
          <button className="w-full pt-3 text-[13.5px] font-semibold" style={{ color: "var(--acc)" }} onClick={() => setAll((v) => !v)}>
            {all ? t("ย่อ", "Show less") : t(`ดูทั้งหมด ${p.lifts.length} ท่า`, `Show all ${p.lifts.length}`)}
          </button>
        ) : null}
      </div>

      {p.exec.days > 0 && <Actual p={p} />}
      <WeeklyLoad />
      <Competition p={p} premium={premium} />

      {p.gaps.length > 0 && (
        <div className="glass">
          <Kicker>{t("ทำให้แม่นขึ้น", "Make this sharper")}</Kicker>
          {p.gaps.map((g) => (
            <p key={g} className="text-[13.5px] py-1.5 leading-relaxed" style={{ color: "var(--mut)" }}>
              {g}
            </p>
          ))}
        </div>
      )}

      {picked && <LiftSheet lift={picked} forecast={premium} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Verdict({ p, onStop }: { p: Performance; onStop: () => void }) {
  const { data } = useApp();
  const n = (k: Trend[]) => p.lifts.filter((l) => l.exIds.length && k.includes(l.trend)).length;
  const s = p.ready.state;
  const [title, body] = {
    unknown: [t("กำลังทำความรู้จัก", "Getting to know you"), t(`ฝึกอีก ${p.ready.need} วันแล้วจะบอกได้ว่าควรดันหรือเบา`, `${daysText(p.ready.need)} more training and we can say push or back off`)],
    push: [t("ดันต่อได้เลย", "Keep pushing"), t("ไม่มีสัญญาณล้าสะสม", "No sign of built-up fatigue")],
    watch: [t("ดันได้ แต่ระวัง", "Push, carefully"), p.ready.signs.join(" · ")],
    deload: [t("ถึงเวลาพักเบา", "Time to back off"), p.ready.signs.join(" · ")],
    back: [t("ยินดีต้อนรับกลับ", "Welcome back"), p.ready.signs.join(" · ")],
    deloading: [t("อยู่ในสัปดาห์เบา", "Light week"), t(`ถึงวันที่ ${data.deload?.to.slice(8)} เซตลดให้แล้ว น้ำหนักเท่าเดิม`, `Until the ${data.deload?.to.slice(8)}. Sets are trimmed, weights stay.`)],
  }[s];
  return (
    <div className={`poster ${s === "deload" ? "alert" : s === "unknown" || s === "deloading" ? "calm" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-disp font-bold text-[36px] leading-[1.05]">{title}</h2>
          <p className="text-[14px] mt-2 leading-relaxed" style={{ opacity: 0.8 }}>
            {body}
          </p>
        </div>
        <Beetle size={82} color="currentColor" pose={s === "push" ? "open" : s === "deload" || s === "deloading" || s === "back" ? "sleep" : undefined} lit={s === "unknown" ? 2 : undefined} off="var(--edge)" />
      </div>
      {s !== "unknown" && (
        <div className="flex gap-7 mt-4">
          {(
            [
              [n(["up"]), t("ท่าขึ้น", "climbing")],
              [n(["flat"]), t("ทรงตัว", "holding")],
              [n(["stalled", "down"]), t("ตันหรือตก", "stuck")],
            ] as [number, string][]
          ).map(([v, label]) => (
            <div key={label}>
              <div className="font-disp font-bold text-[34px] leading-none">
                <CountUp to={v} />
              </div>
              <div className="text-[12.5px] mt-1" style={{ opacity: 0.75 }}>
                {label}
              </div>
            </div>
          ))}
        </div>
      )}
      {s === "deloading" && (
        <button className="btn-gh !py-2 !px-4 !text-[13px] mt-3" onClick={onStop}>
          {t("เลิกพักเบา", "End it early")}
        </button>
      )}
    </div>
  );
}

/** เซตที่ทำจริงต่อกล้ามเนื้อ — แถบเข้มคือเป้า ขีดคือที่วางไว้ในตาราง */
function Actual({ p }: { p: Performance }) {
  const rows = p.exec.muscles.filter((m) => m.planned > 0 || m.done > 0);
  const top = Math.max(...rows.map((m) => Math.max(m.done, m.planned, m.max)), 1);
  const x = (v: number) => `${(v / top) * 100}%`;
  return (
    <div className="glass">
      <Kicker>{t("ทำจริงกี่เซตต่อสัปดาห์", "Sets you really did per week")}</Kicker>
      <p className="text-[13px] -mt-1 mb-3 leading-relaxed" style={{ color: "var(--mut)" }}>
        {t(`เฉลี่ย ${p.exec.days} วันล่าสุด ทำได้ ${p.exec.donePerWeek} จาก ${p.exec.plannedPerWeek} เซตที่วางไว้`, `Over the last ${p.exec.days} days you did ${p.exec.donePerWeek} of ${p.exec.plannedPerWeek} planned sets`)}
      </p>
      {rows.map((m) => (
        <div key={m.muscle} className="flex items-center gap-3 py-[5px]">
          <span className="w-[76px] shrink-0 text-[13px]" style={{ color: "var(--mut)" }}>
            {muscleName(m.muscle)}
          </span>
          <span className="relative flex-1 h-[14px]">
            <span className="absolute inset-y-0 rounded-[4px]" style={{ left: x(m.min), width: x(m.max - m.min), background: "var(--plate-hi)" }} />
            <span className="absolute top-[3px] bottom-[3px] left-0 rounded-[3px] grow-x" style={{ width: x(m.done), background: m.done < m.min * 0.9 ? "var(--warn)" : "var(--acc)" }} />
            <span className="absolute -top-[1px] -bottom-[1px] w-[2px]" style={{ left: x(m.planned), background: "var(--ink)" }} />
          </span>
          <span className="w-8 text-right font-mono2 text-[14px] font-semibold shrink-0">{Math.round(m.done)}</span>
        </div>
      ))}
      <p className="text-[12px] mt-2.5" style={{ color: "var(--dim)" }}>
        {t("ช่องเทา = ช่วงเป้า · ขีดขาว = ที่วางไว้ในตาราง", "Grey band = target range · white line = what's planned")}
      </p>
    </div>
  );
}

function Competition({ p, premium }: { p: Performance; premium: boolean }) {
  const { data, update } = useApp();
  const c = p.comp;
  const sex = data.profile?.sex;
  if (!c.lifts.length) return null;
  const table = (
    <div className="mt-3">
      <div className="flex text-[12px] pb-1.5" style={{ color: "var(--dim)" }}>
        <span className="flex-1">{t("น้ำหนักเรียก (kg)", "Attempts (kg)")}</span>
        {[1, 2, 3].map((n) => (
          <span key={n} className="w-[58px] text-right">
            {t(`ครั้งที่ ${n}`, `No. ${n}`)}
          </span>
        ))}
      </div>
      {c.lifts.map((l) => (
        <div key={l.key} className="flex items-baseline py-2 hairline">
          <span className="flex-1 text-[14.5px] font-semibold">
            {compName(l.key)}
            {l.sure === "low" && (
              <span className="block text-[12px] font-normal" style={{ color: "var(--warn)" }}>
                {t(`คิดจากเซต ${l.reps} ครั้ง ยังไม่แม่น`, `From a ${l.reps}-rep set, rough`)}
              </span>
            )}
          </span>
          {l.attempts.map((a, i) => (
            <span key={i} className="w-[58px] text-right font-disp font-bold text-[20px]" style={i === 2 ? { color: "var(--acc)" } : undefined}>
              {a}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
  return (
    <div className="glass">
      <Kicker>{t("ถ้าขึ้นแข่งวันนี้", "If you competed today")}</Kicker>
      <div className="flex items-end gap-7">
        <div>
          <div className="font-disp font-bold text-[52px] leading-[.85]">{c.total ? <CountUp to={c.total} /> : c.lifts.reduce((a, l) => a + l.max, 0)}</div>
          <div className="text-[12.5px] mt-1.5" style={{ color: "var(--mut)" }}>
            {c.total ? t("kg รวมสามท่า", "kg total") : t(`kg · ยังขาด${c.missing.map(compName).join(" กับ ")}`, `kg · no ${c.missing.map((k) => compName(k).toLowerCase()).join(" or ")} yet`)}
          </div>
        </div>
        {c.dots !== null && (
          <div>
            <div className="font-disp font-bold text-[36px] leading-[.85]" style={{ color: "var(--acc)" }}>
              <CountUp to={c.dots} digits={1} />
            </div>
            <div className="text-[12.5px] mt-1.5" style={{ color: "var(--mut)" }}>
              {t(`DOTS ที่ ${c.bodyweight} kg`, `DOTS at ${c.bodyweight} kg`)}
            </div>
          </div>
        )}
      </div>

      {premium ? table : (
        <div className="mt-3">
          <PremiumLock label={t("ปลดล็อกเพื่อดูน้ำหนักเรียกทั้งสามครั้ง", "Unlock to see all three attempts")}>{table}</PremiumLock>
        </div>
      )}

      {c.total !== null && c.dots === null && (
        <div className="flex items-center gap-2 mt-3 text-[13px]" style={{ color: "var(--mut)" }}>
          <span className="flex-1">
            {c.bodyweight ? t("เลือกรุ่นเพื่อคิดคะแนน DOTS ที่ใช้เทียบข้ามน้ำหนักตัว", "Pick a class for a DOTS score that compares across bodyweights") : t("ชั่งน้ำหนักตัวก่อน ถึงจะคิดคะแนน DOTS ได้", "Log your bodyweight to get a DOTS score")}
          </span>
          {c.bodyweight &&
            (["m", "f"] as const).map((k) => (
              <Chip key={k} on={sex === k} onClick={() => update((d) => void (d.profile = { ...d.profile, sex: k }))}>
                {k === "m" ? t("ชาย", "Men") : t("หญิง", "Women")}
              </Chip>
            ))}
        </div>
      )}
      {/* ถ้าค่านี้ผิด ทุกตัวเลขในการ์ดจะคลาดไป 20 กก. ต่อท่า จึงวางไว้ตรงที่เห็นผลทันที */}
      <div className="mt-1">
        <ToggleRow
          label={t("ตัวเลขที่จดรวมน้ำหนักบาร์แล้ว", "My logged weights include the bar")}
          desc={data.settings.countBarWeight ? undefined : t(`ปิดอยู่ จึงบวกบาร์ ${data.settings.barWeight ?? 20} kg ให้ท่าบาร์เบล`, `Off, so we add a ${data.settings.barWeight ?? 20} kg bar to barbell lifts`)}
          on={data.settings.countBarWeight === true}
          onToggle={() => update((d) => void (d.settings.countBarWeight = d.settings.countBarWeight ? undefined : true))}
        />
      </div>
    </div>
  );
}
