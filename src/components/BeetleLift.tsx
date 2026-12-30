// ด้วงแบกบาร์ — ความคืบหน้าของวันนี้ในรูปเดียว
//
// หนึ่งท่า = แผ่นน้ำหนักหนึ่งคู่ ทำเซตไปครึ่งหนึ่งแผ่นก็เต็มครึ่งหนึ่ง จบท่าแผ่นเลื่อนเข้าบาร์
// บาร์งอลงตามน้ำหนักที่แบก ครบทั้งวันด้วงกางปีก — ดูจากระยะแขนก็รู้ว่าเหลืออีกเท่าไหร่

import { useEffect, useRef } from "react";
import { BeetleShape } from "./Brand";

const calm = (): boolean => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const BAR_Y = 42;
const INNER = 72; // ระยะจากกลางตัวถึงแผ่นในสุด (พ้นแขนด้วง)
const SPAN = 92;

export default function BeetleLift({ plates, pulse, label, onTap }: { plates: { done: number; big: boolean }[]; pulse: number; label: string; onTap?: () => void }) {
  const body = useRef<SVGGElement | null>(null);
  const last = useRef(pulse);

  // ติ๊กเซตแล้วด้วงยุบตัวรับน้ำหนักก่อนดันขึ้น — สั่งด้วย animate() เพราะต้องเล่นซ้ำได้ทุกครั้งที่เลขเปลี่ยน
  const heave = () =>
    !calm() &&
    body.current?.animate?.(
      [{ transform: "none" }, { transform: "translateY(9px) scale(1.03,.94)" }, { transform: "translateY(-6px) scale(.98,1.03)" }, { transform: "none" }],
      { duration: 420, easing: "ease-out" },
    );
  useEffect(() => {
    if (pulse > last.current) heave();
    last.current = pulse;
  }, [pulse]);

  const total = plates.length;
  const load = total ? plates.reduce((a, p) => a + p.done, 0) / total : 0;
  const all = total > 0 && load >= 1;
  const bend = load * 9;
  const w = Math.min(15, SPAN / Math.max(total, 1) - 2);

  return (
    <button
      type="button"
      className="block w-full"
      aria-label={label}
      onClick={() => {
        heave();
        onTap?.();
      }}
    >
      <svg viewBox="0 0 360 172" className="w-full block" style={{ overflow: "visible" }} aria-hidden>
        <g ref={body} style={{ transformOrigin: "180px 172px" }} className={all ? "bug-open" : undefined}>
          <path d={`M10 ${BAR_Y + bend} Q180 ${BAR_Y - bend} 350 ${BAR_Y + bend}`} stroke="currentColor" strokeWidth="5" strokeLinecap="round" fill="none" />
          {[1, -1].map((side) => (
            <g key={side} transform={`translate(180 ${BAR_Y}) scale(${side} 1)`}>
              {plates.map((p, i) => {
                const h = (p.big ? 74 : 54) - Math.min(i, 4) * 2;
                const x = INNER + i * (w + 2);
                const y = bend * 0.55 - h / 2;
                const fill = h * Math.min(1, p.done);
                return (
                  <g key={i}>
                    <rect x={x} y={y} width={w} height={h} rx={3} fill="currentColor" opacity={0.16} />
                    {fill > 0 && (
                      <rect key={p.done >= 1 ? "full" : "part"} className={p.done >= 1 ? "plate-in" : undefined} x={x} y={y + h - fill} width={w} height={fill} rx={3} fill="currentColor" style={{ transition: "y .3s, height .3s" }} />
                    )}
                  </g>
                );
              })}
            </g>
          ))}
          <g transform={`translate(180 ${BAR_Y + 66}) scale(.56)`}>
            <BeetleShape color="currentColor" />
          </g>
        </g>
      </svg>
    </button>
  );
}
