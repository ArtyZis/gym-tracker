// ด้วงกางปีกสั้นๆ ทุกครั้งที่เปิดแอป — ราว 1 วินาทีแล้วเข้าแอปเอง แตะเพื่อข้ามได้
// บอกสตรีคไปด้วย คนเปิดแอปได้เห็นสิ่งที่กำลังรักษาไว้ก่อนอย่างอื่น

import { useEffect, useState } from "react";
import { useApp } from "../AppContext";
import { daysText, t } from "../lib/i18n";
import { playSplash, playSplashTap, unlockAudio } from "../lib/sound";
import { computeStreak } from "../lib/streak";
import { Beetle, Wordmark } from "./Brand";

export default function Splash({ onDone }: { onDone: () => void }) {
  const { data } = useApp();
  const [step, setStep] = useState(0); // 0 หุบปีก · 1 กางปีก · 2 ฉากแยกออก
  const [streak] = useState(() => computeStreak(data).current);

  useEffect(() => {
    unlockAudio(); // บางเครื่องปลุกระบบเสียงช้า เริ่มปลุกก่อนด้วงกางปีก
    const ids = [window.setTimeout(() => (setStep(1), playSplash()), 140), window.setTimeout(() => setStep(2), 700), window.setTimeout(onDone, 1080)];
    return () => ids.forEach((id) => window.clearTimeout(id));
    // เล่นรอบเดียว ห้ามเริ่มนับใหม่ตอน App วาดซ้ำ ไม่งั้นฉากค้าง
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`intro splash ${step === 2 ? "leaving" : ""}`} aria-hidden onClick={() => (playSplashTap(), onDone())}>
      <span className="intro-wing l" />
      <span className="intro-wing r" />
      <div className="intro-body items-center justify-center">
        <Beetle size={190} color="var(--on-acc)" pose={step ? "open" : undefined} />
        <div className="mt-6">
          <Wordmark height={34} color="var(--on-acc)" />
        </div>
        {/* จองที่ไว้เสมอ ด้วงจะได้อยู่กลางจอเท่ากันทุกครั้ง */}
        <p className="h-7 mt-3 text-[17px] font-semibold">{streak > 0 && t(`สตรีค ${daysText(streak)}`, `${streak}-day streak`)}</p>
      </div>
    </div>
  );
}
