import { unitName, withKnownGear } from "../lib/units";
import { useMemo, useState } from "react";
import { useApp } from "../AppContext";
import type { DayKey } from "../lib/store";
import { applyProgram, applyTransfer, decodeTransfer, exercisesForDay, repTargetText, restoreHistory, transferSummary, uid } from "../lib/store";
import { parseProgram } from "../lib/programParser";
import { slotName } from "../lib/loop";
import { daysText, exText, t } from "../lib/i18n";
import AiFormatHelp from "./AiFormatHelp";

// ตัวอย่างต้องใช้คำวันในภาษาที่ผู้ใช้เห็น ไม่งั้นกด "ลองใส่ตัวอย่าง" แล้วตัว parser
// อ่านหัวข้อวันไม่ออก (มันจับได้ทั้งสองภาษา แต่ตัวอย่างควรสอนรูปแบบที่ผู้ใช้จะพิมพ์จริง)
const example = () =>
  t(
    `จันทร์ - Push
Bench Press 4x6-8
Incline DB Press 3x8-10
Lateral Raise 3x15
Overhead Tricep Extension 3x12

พุธ - Legs
Squat 5x5
Bulgarian Split Squat 3x12
Calf Raise 4x20
Plank 3x45s

ศุกร์ - Pull
Pull-up 4xAMRAP
Barbell Row 4x8
Incline DB Curl 3x12`,
    `Monday - Push
Bench Press 4x6-8
Incline DB Press 3x8-10
Lateral Raise 3x15
Overhead Tricep Extension 3x12

Wednesday - Legs
Squat 5x5
Bulgarian Split Squat 3x12
Calf Raise 4x20
Plank 3x45s

Friday - Pull
Pull-up 4xAMRAP
Barbell Row 4x8
Incline DB Curl 3x12`,
  );

// นำเข้าโปรแกรมทีเดียว: วางข้อความ -> preview -> แทนที่/เพิ่ม
export default function ImportProgramCard({ onDone }: { onDone: () => void }) {
  const { data, update, toast } = useApp();
  const [text, setText] = useState("");
  const blank = data.exercises.length === 0;

  // โค้ดย้ายเครื่องรุ่นก่อนมีบัญชี — ปุ่มสร้างโค้ดเอาออกแล้ว แต่คนที่เก็บโค้ดไว้ต้องกู้ได้เสมอ
  // จึงรับที่ช่องเดียวกันนี้เงียบๆ: หัว RFZ1: หรือ eyJ (= {" ในรูป base64) ไม่มีทางเป็นตารางที่คนพิมพ์
  // ตัดช่องว่างก่อนเทียบ เพราะแอปแชตชอบแทรกขึ้นบรรทัดใหม่ในก้อนยาวๆ
  const code = text.replace(/\s+/g, "");
  const isCode = /^(RFZ1:|eyJ)[A-Za-z0-9+/=_-]{60,}$/.test(code);
  const parsed = useMemo(() => (text.trim() && !isCode ? parseProgram(text) : null), [text, isCode]);

  async function restore() {
    const old = await decodeTransfer(code);
    if (!old) return toast(t("โค้ดไม่ครบหรือเสียหาย", "That code is incomplete or damaged"));
    const n = transferSummary(old);
    if (
      !confirm(
        t(
          `โค้ดนี้มี ${n.exercises} ท่า ${n.sets} เซต จาก ${n.days} วันที่ฝึก\n\nประวัติจะรวมกับของเครื่องนี้ ไม่มีอะไรหาย แต่ตารางและการตั้งค่าจะใช้ของในโค้ด`,
          `This code holds ${n.exercises} exercises and ${n.sets} sets from ${n.days} training days.\n\nHistory is merged with this device and nothing is lost. The program and settings come from the code.`,
        ),
      )
    )
      return;
    update((d) => applyTransfer(d, old));
    toast(t("กู้ข้อมูลแล้ว", "Data restored"), true);
    onDone();
  }

  // จัดกลุ่มตามวันสำหรับ preview
  const byDay = useMemo(() => {
    if (!parsed) return [];
    const groups = new Map<DayKey, typeof parsed.exercises>();
    for (const ex of parsed.exercises) {
      if (!groups.has(ex.day)) groups.set(ex.day, []);
      groups.get(ex.day)!.push(ex);
    }
    return [...groups.entries()];
  }, [parsed]);

  function apply(mode: "replace" | "append") {
    if (!parsed || !parsed.exercises.length) {
      toast(t("ยังไม่มีท่าที่อ่านได้", "Nothing readable yet"));
      return;
    }
    update((d) => {
      if (mode === "replace") {
        // แทนที่ทั้งหมด แต่เก็บประวัติไว้ตามชื่อท่า (ท่าชื่อเดิมกลับมา ประวัติตามมา)
        applyProgram(d, parsed.exercises, parsed.dayLabels);
      } else {
        for (const day of Object.keys(parsed.dayLabels) as DayKey[]) {
          const label = parsed.dayLabels[day];
          if (label) d.dayLabels[day] = label;
        }
        const orderStart: Partial<Record<DayKey, number>> = {};
        for (const ex of parsed.exercises) {
          if (orderStart[ex.day] == null) orderStart[ex.day] = exercisesForDay(d, ex.day).length;
          const newEx = { ...(ex.seededTarget ? ex : withKnownGear(d, ex)), id: uid() + d.exercises.length, order: orderStart[ex.day]! };
          orderStart[ex.day]!++;
          d.exercises.push(newEx);
          restoreHistory(d, newEx); // ถ้าเคยทำท่านี้มาก่อน ดึงประวัติกลับ
        }
      }
    });
    toast(
      blank
        ? t(`ใส่ตารางแล้ว ${parsed.exercises.length} ท่า`, `Program added, ${exText(parsed.exercises.length)}`)
        : mode === "replace"
        ? t(`แทนที่ด้วย ${parsed.exercises.length} ท่าแล้ว (เก็บประวัติไว้)`, `Replaced with ${exText(parsed.exercises.length)} — history kept`)
        : t(`เพิ่ม ${parsed.exercises.length} ท่าแล้ว`, `Added ${exText(parsed.exercises.length)}`),
    );
    onDone();
  }

  return (
    <div>
          <p className="text-[12.5px] leading-relaxed mb-2" style={{ color: "var(--mut)" }}>
            {t("พิมพ์วันเป็นหัวข้อ แล้วท่าบรรทัดละท่า เช่น", "Put the day as a heading, then one exercise per line — e.g.")}{" "}
            <b style={{ color: "var(--ink)" }}>Bench Press 4x8</b>, <b style={{ color: "var(--ink)" }}>Squat 5x5 100kg</b>,{" "}
            <b style={{ color: "var(--ink)" }}>Plank 3x45s</b>, <b style={{ color: "var(--ink)" }}>Pull-up 3xAMRAP</b>{" "}
            {t("— รองรับช่วงเรป (6-8), น้ำหนัก, วินาที และคำไทย", "— it handles rep ranges (6-8), weights, seconds, and Thai or English")}
          </p>
          <textarea
            className="w-full px-3 py-2.5 text-[12px] min-h-[130px] mb-2"
            style={{ fontFamily: "Saira Semi Condensed, sans-serif", lineHeight: 1.5 }}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={example()}
          />
          {!text.trim() && (
            <button className="btn-gh w-full !py-2 !text-[12.5px] mb-4" onClick={() => setText(example())}>
              {t("ลองใส่ตัวอย่าง", "Fill in an example")}
            </button>
          )}

          {/* อ่านได้ครบแล้วไม่ต้องเห็น — โผล่ตอนยังไม่มีอะไร กับตอนที่แอปอ่านไม่ออก */}
          {!isCode && (!parsed || parsed.unread > 0 || !parsed.exercises.length) && <AiFormatHelp raw={text} />}

          {isCode && (
            <button className="btn-cy w-full mb-3" onClick={() => void restore()}>
              {t("กู้ข้อมูลจากโค้ดเก่า", "Restore from old code")}
            </button>
          )}

          {parsed && (
            <div className="glass-inset p-3 mb-3">
              <div className="flex items-baseline justify-between mb-2">
                <span className="font-mono2 text-[11px] " style={{ color: "var(--cyan-dim)" }}>
                  {t("พรีวิว", "Preview")}
                </span>
                <span className="font-mono2 text-[11px]" style={{ color: "var(--cyan)" }}>
                  {exText(parsed.exercises.length)} · {daysText(byDay.length)}
                </span>
              </div>
              {parsed.exercises.length === 0 && (
                <p className="text-[12px]" style={{ color: "var(--dim)" }}>
                  {t('ยังอ่านท่าไม่ได้ — เช็กรูปแบบ เช่น "ชื่อท่า 3x10"', 'Can\'t read any exercises — check the format, e.g. "Exercise name 3x10"')}
                </p>
              )}
              {byDay.map(([day, exs]) => (
                <div key={day} className="mb-2">
                  <div className="font-disp text-[12px] mb-1" style={{ color: "var(--cyan-dim)" }}>
                    {slotName(data, day)}
                  </div>
                  {exs.map((ex, i) => (
                    <div key={i} className="flex items-baseline gap-2 py-0.5 text-[12px]">
                      <span className="flex-1 truncate">{ex.name}</span>
                      <span className="font-mono2 text-[11px]" style={{ color: "var(--cyan)" }}>
                        {ex.sets}×{repTargetText(ex as any)}
                        {ex.seededTarget ? ` · ${ex.seededTarget} ${unitName(ex.unit)}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
              {parsed.warnings.length > 0 && (
                <div className="mt-2 pt-2 hairline">
                  {parsed.warnings.slice(0, 4).map((w, i) => (
                    <div key={i} className="text-[11px]" style={{ color: "var(--warn)" }}>
                      {w}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {parsed && parsed.exercises.length > 0 && (
            blank ? (
              <button className="btn-cy w-full" onClick={() => apply("replace")}>
                {t("ใช้ตารางนี้", "Use this program")}
              </button>
            ) : (
            <div className="flex gap-2">
              <button className="btn-cy flex-1 !py-2.5 !text-[12.5px]" onClick={() => apply("append")}>
                {t("เพิ่มต่อของเดิม", "Add to existing")}
              </button>
              <button
                className="btn-gh flex-1 !py-2.5 !text-[12.5px]"
                style={{ color: "var(--warn)", borderColor: "color-mix(in srgb, var(--warn) 38%, transparent)" }}
                onClick={() => {
                  if (
                    confirm(
                      t(
                        "แทนที่โปรแกรมทั้งหมดด้วยของใหม่? (ประวัติการฝึกยังเก็บไว้ตามชื่อท่า)",
                        "Replace the whole program with this one? Training history is kept, matched by exercise name.",
                      ),
                    )
                  )
                    apply("replace");
                }}
              >
                {t("แทนที่ทั้งหมด", "Replace all")}
              </button>
            </div>
            )
          )}
    </div>
  );
}
