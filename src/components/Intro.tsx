// หน้าเปิดตัว — ขึ้นครั้งเดียวตอนเปิดแอปครั้งแรกบนเครื่องนี้ (ครั้งต่อไปเป็นแบบสั้นใน Splash.tsx)
//
// ด้วงขึ้นแบกบาร์ แผ่นเข้าทีละคู่ แต่ละคู่คือหนึ่งอย่างที่แอปทำให้ ครบแล้วกางปีก
// กดเข้าแอป ฉากแยกสองข้างแบบปีกแข็งด้วงแล้วเห็นแอปอยู่ข้างหลัง
//
// ปุ่มเข้าแอปกดได้ตั้งแต่วินาทีแรก — คนรีบเข้ายิมต้องไม่ถูกบังคับให้ดูจนจบ

import { useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext";
import { WORDMARK, WORDMARK_W } from "../lib/brand";
import { cloudReady } from "../lib/cloudConfig";
import { t } from "../lib/i18n";
import { calm, markIntroSeen } from "../lib/opening";
import { audioRunning, playLand, playPlate, playWings, unlockAudio } from "../lib/sound";
import BeetleLift from "./BeetleLift";

export default function Intro({ onDone }: { onDone: (teach: boolean) => void }) {
  const { data, update } = useApp();
  const lines = [
    t("บอกว่าวันนี้ต้องยกเท่าไหร่", "Know what to lift today"),
    t("เห็นว่าท่าไหนขึ้น ท่าไหนตัน", "See which lifts climb or stall"),
    ...(cloudReady ? [t("ฝึกไปพร้อมเพื่อน", "Train alongside friends")] : []),
  ];
  const [step, setStep] = useState(() => (calm() ? lines.length : 0));
  const [take, setTake] = useState(0); // เล่นรอบที่เท่าไหร่
  const [silent, setSilent] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const go = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    go.current?.focus({ preventScroll: true });
    if (calm()) return;
    unlockAudio();
    const ids = [
      window.setTimeout(playLand, 420),
      // iPhone ไม่ให้เว็บมีเสียงก่อนแตะจอ จึงต้องมีปุ่มให้แตะ เครื่องที่ดังเองได้จะไม่เห็นปุ่มนี้
      window.setTimeout(() => setSilent(!audioRunning()), 700),
      ...lines.map((_, i) => window.setTimeout(() => (setStep(i + 1), playPlate(i)), 1050 + i * 560)),
    ];
    return () => ids.forEach((id) => window.clearTimeout(id));
    // เริ่มใหม่เฉพาะตอนกดฟังเสียง สลับภาษากลางคันต้องไม่เริ่มใหม่
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take]);

  function replay() {
    unlockAudio();
    setSilent(false);
    setStep(0);
    setTake((n) => n + 1);
  }

  function enter(teach: boolean) {
    if (leaving) return;
    markIntroSeen();
    playWings();
    setLeaving(true);
    window.setTimeout(() => onDone(teach), calm() ? 0 : 620);
  }

  return (
    <div className={`intro ${leaving ? "leaving" : ""}`} role="dialog" aria-modal="true" aria-label="DYNAST">
      <span className="intro-wing l" aria-hidden />
      <span className="intro-wing r" aria-hidden />
      <div className="intro-body">
        <div className="w-full flex justify-between shrink-0">
          {silent && data.settings.soundEnabled !== false ? (
            <button className="h-10 -ml-1 px-1 text-[13px] font-semibold" onClick={replay}>
              {t("เล่นพร้อมเสียง", "Play with sound")}
            </button>
          ) : (
            <span />
          )}
          <button
            className="h-10 px-3 text-[13px] font-semibold"
            onClick={() =>
              update((d) => {
                d.settings.lang = (d.settings.lang ?? "th") === "th" ? "en" : "th";
              })
            }
            aria-label={t("Switch to English", "เปลี่ยนเป็นภาษาไทย")} // i18n-ok
          >
            {t("EN", "ไทย")} {/* i18n-ok — ปุ่มภาษาเขียนด้วยภาษาที่จะเปลี่ยนไป */}
          </button>
        </div>

        <div key={take} className="my-auto w-full py-4">
          <div className="intro-bug">
            <BeetleLift plates={lines.map((_, i) => ({ done: i < step ? 1 : 0, big: i < 2 }))} pulse={step} label="DYNAST" />
          </div>
          <svg viewBox={`0 0 ${WORDMARK_W} 100`} className="w-full block mt-7" role="img" aria-label="DYNAST">
            {WORDMARK.map((l, i) => (
              <g key={i} transform={`translate(${l.x} 0)`}>
                <path className="intro-letter" style={{ animationDelay: `${0.38 + i * 0.07}s` }} d={l.d} fill="currentColor" fillRule="evenodd" />
              </g>
            ))}
          </svg>
          <p className="intro-tag font-disp font-bold text-[25px] mt-3.5 leading-tight">{t("แบกให้เกินตัว", "Lift past your weight")}</p>
          <ul className="mt-5">
            {lines.map((l, i) => (
              <li key={i} className={`intro-line text-[16px] font-semibold py-2.5 ${i < step ? "on" : ""}`}>
                {l}
              </li>
            ))}
          </ul>
        </div>

        <button ref={go} className="intro-go font-disp font-bold text-[19px]" onClick={() => enter(true)}>
          {t("สอนใช้ก่อน 1 นาที", "Show me how, 1 minute")}
        </button>
        <button className="shrink-0 w-full h-12 mt-1 text-[16px] font-semibold" onClick={() => enter(false)}>
          {t("ข้าม เข้าแอปเลย", "Skip, open the app")}
        </button>
      </div>
    </div>
  );
}
