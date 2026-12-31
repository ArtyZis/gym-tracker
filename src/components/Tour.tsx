// สอนใช้ — 3 หน้า ได้ลองติ๊กเซตจริง แล้วจบที่การเอาตารางของตัวเองเข้าแอป
//
// ข้ามได้ทุกหน้า เปิดดูอีกทีได้จากหน้าตั้งค่า ไม่แตะข้อมูลผู้ใช้เลย
// สอนเฉพาะสิ่งที่ดูเองไม่ออก ถ้าต้องเพิ่มหน้าที่ 4 แปลว่าหน้าจอนั้นควรแก้ให้ง่ายขึ้นแทน

import { useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext";
import { repsText, setsText, t } from "../lib/i18n";
import { playExerciseDone, playTick, playUndo, unlockAudio } from "../lib/sound";
import BeetleLift from "./BeetleLift";
import { CountUp, Icon } from "./ui";

const PAGES = 3;

export default function Tour({ onClose, onProgram }: { onClose: () => void; onProgram: (how: "goal" | "import") => void }) {
  const { data } = useApp();
  const [page, setPage] = useState(0);
  const [ticks, setTicks] = useState([false, false, false]);
  const done = ticks.filter(Boolean).length;
  const title = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => void (document.body.style.overflow = old);
  }, []);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  // ให้ screen reader อ่านหัวข้อใหม่ทุกครั้งที่เปลี่ยนหน้า
  useEffect(() => title.current?.focus({ preventScroll: true }), [page]);

  function tick(i: number) {
    unlockAudio();
    const next = ticks.map((v, k) => (k === i ? !v : v));
    setTicks(next);
    if (ticks[i]) playUndo();
    else if (next.every(Boolean)) playExerciseDone();
    else playTick(done);
  }

  const heads = [
    t("ทำเสร็จเซตไหน ติ๊กเซตนั้น", "Finish a set, tick it"),
    t("ครั้งหน้ายกเท่าไหร่\nแอปบอกให้", "The app tells you\nwhat to lift next"),
    t("ตารางของคุณ\nจดไว้แบบไหนก็ใช้ได้", "Bring your program,\nhowever you wrote it"),
  ];
  const texts = [
    done === 0
      ? t("ลองแตะเครื่องหมายถูกดู", "Try tapping a tick")
      : done < 3
        ? t("แผ่นเข้าบาร์แล้ว และเวลาพักเริ่มนับให้เอง แตะซ้ำถ้ากดผิด", "The plate goes on and your rest timer starts by itself. Tap again to undo.")
        : t("ครบแล้ว ด้วงกางปีก จบหนึ่งท่า", "All done. Wings open, that's one exercise."),
    t(
      "ทำครบทุกเซตก็เพิ่มน้ำหนัก ถ้ายังไม่ครบก็ให้ลองที่เดิมก่อน ส่วนนี้ใช้ฟรี 30 วันแรก การจดและประวัติฟรีตลอด",
      "Hit every set and the weight goes up. Miss some and you stay there. This part is free for 30 days. Logging and history are always free.",
    ),
    t(
      "คัดลอกคำสั่งจากแอปไปวางใน AI เช่น ChatGPT ต่อด้วยตารางหรือรูปที่ถ่ายไว้ แล้วเอาคำตอบกลับมาวาง",
      "Copy a prompt from the app into an AI such as ChatGPT, add your program or a photo of it, then paste the answer back.",
    ),
  ];

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-label={t("สอนใช้", "How it works")}>
      <div className="tour-stage">
        <div className="flex items-center justify-between h-10 shrink-0">
          <span className="text-[14px] font-semibold" style={{ opacity: 0.75 }}>
            {page + 1}/{PAGES}
          </span>
          <button className="h-10 px-3 -mr-3 text-[15px] font-semibold" onClick={onClose}>
            {t("ข้าม", "Skip")}
          </button>
        </div>
        <div key={page} className="my-auto w-full fade">
          {page === 0 && <BeetleLift plates={ticks.map((_, i) => ({ done: i < done ? 1 : 0, big: true }))} pulse={done} label="Bench Press" />}
          {page === 1 && <NextLift />}
          {page === 2 && <NoteToProgram />}
        </div>
      </div>

      <div className="tour-body">
        <h2 ref={title} tabIndex={-1} className="font-disp font-bold text-[27px] leading-tight outline-none" style={{ whiteSpace: "pre-line" }}>
          {heads[page]}
        </h2>
        <p className="text-[15px] leading-relaxed mt-2" style={{ color: "var(--mut)" }} aria-live="polite">
          {texts[page]}
        </p>

        {page === 0 && (
          <div className="mt-4">
            {ticks.map((on, i) => (
              <div key={i} className="flex items-center gap-3 py-1">
                <span className="font-disp font-bold text-[17px] w-4 text-center" style={{ color: on ? "var(--acc)" : "var(--dim)" }}>
                  {i + 1}
                </span>
                <span className="flex-1 text-[17px] font-semibold">
                  60 kg <span style={{ color: "var(--mut)" }}>× {repsText(8)}</span>
                </span>
                <button
                  onClick={() => tick(i)}
                  aria-pressed={on}
                  aria-label={t(`เซตที่ ${i + 1} เสร็จ`, `Set ${i + 1} done`)}
                  className={`tick w-[54px] h-[46px] rounded-[14px] shrink-0 flex items-center justify-center ${on ? "on" : ""}`}
                  style={on ? { background: "var(--acc)", color: "var(--on-acc)" } : { background: "transparent", border: "2px solid var(--edge-hi)", color: "var(--edge-hi)" }}
                >
                  <Icon name="check" size={20} />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-auto pt-6">
          {page < PAGES - 1 ? (
            <button className="btn-cy w-full !text-[16px]" onClick={() => setPage(page + 1)}>
              {t("ต่อไป", "Next")}
            </button>
          ) : (
            <>
              <button className="btn-cy w-full !text-[16px]" onClick={() => onProgram("import")}>
                {t("ใส่ตารางของฉัน", "Add my program")}
              </button>
              {!data.exercises.length && (
                <button className="btn-gh w-full mt-2 !text-[16px]" onClick={() => onProgram("goal")}>
                  {t("ยังไม่มีตาราง เลือกจากหุ่นที่อยากได้", "No program yet? Pick a look")}
                </button>
              )}
              <button className="w-full h-11 mt-2 text-[15px] font-semibold" style={{ color: "var(--mut)" }} onClick={onClose}>
                {data.exercises.length ? t("ปิด", "Close") : t("ไว้ทีหลัง หรือเลือกท่าเอง", "Later, or pick exercises myself")}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function NextLift() {
  // เริ่มที่น้ำหนักเดิมแล้วไหลขึ้น ให้เห็นว่ามันเปลี่ยนจากครั้งก่อน
  const [kg, setKg] = useState(60);
  useEffect(() => {
    const id = window.setTimeout(() => setKg(62.5), 500);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div>
      <div className="font-disp font-bold text-[21px]">Bench Press</div>
      <div className="text-[15px] font-semibold mt-1" style={{ opacity: 0.75 }}>
        {t("ครั้งก่อน", "Last time")} 60 kg · {setsText(3)} · 8, 8, 8
      </div>
      <div className="flex items-baseline gap-2 mt-3">
        <span className="font-disp font-bold leading-none" style={{ fontSize: "clamp(64px, 21vw, 92px)" }}>
          <CountUp to={kg} digits={1} />
        </span>
        <span className="font-disp font-bold text-[24px]">kg</span>
      </div>
      <div className="text-[16px] font-semibold mt-1">{t("วันนี้ลองเท่านี้", "Try this today")}</div>
    </div>
  );
}

/** โน้ตที่แต่ละคนจดไม่เหมือนกัน -> รูปแบบเดียวที่แอปอ่านได้ */
function NoteToProgram() {
  return (
    <div>
      <div className="tour-note">
        {t("วันจัน เล่นอก", "mon chest day")}
        <br />
        {t("เบนช์ 60 โล 4 เซต เซตละ 8", "bench 60, 4 sets of 8")}
        <br />
        {t("ดันเฉียงดัมเบล 8-10 ที 3 รอบ", "incline db 8 to 10, three rounds")}
      </div>
      <div className="flex justify-center py-2.5" aria-hidden>
        <Icon name="down" size={24} />
      </div>
      <div className="tour-clean font-mono2">
        {t("จันทร์ - อก", "Monday - Chest")}
        <br />
        Bench Press 4x8 60kg
        <br />
        Incline Dumbbell Press 3x8-10
      </div>
    </div>
  );
}
