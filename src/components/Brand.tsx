import { BEETLE, HINDWING, WORDMARK, WORDMARK_W } from "../lib/brand";

/**
 * ตัวด้วง — lit = จำนวนชิ้นส่วนที่ติดสี (ไม่ใส่ = ครบตัว)
 * pose: open = กางปีก · fly = บิน · sleep = หายใจช้าๆ
 */
export function Beetle({
  size = 32,
  color = "var(--acc)",
  lit = BEETLE.length,
  off = "var(--edge)",
  label,
  pose,
}: {
  size?: number;
  color?: string;
  lit?: number;
  off?: string;
  label?: string;
  pose?: "open" | "fly" | "sleep";
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="-128 -133 256 256"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={pose === "fly" ? "bug-open bug-fly" : pose === "open" ? "bug-open" : pose === "sleep" ? "bug-sleep" : undefined}
      style={{ overflow: "visible", flexShrink: 0 }}
    >
      <BeetleShape color={color} lit={lit} off={off} />
    </svg>
  );
}

/** เฉพาะเส้น ไม่มี <svg> ครอบ — ไว้วางในภาพอื่น เช่น ด้วงแบกบาร์ */
export function BeetleShape({ color = "var(--acc)", lit = BEETLE.length, off = "var(--edge)" }: { color?: string; lit?: number; off?: string }) {
  return (
    <>
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path className="hindwing" d={HINDWING} fill={color} />
          {BEETLE.map((d, i) => (
            <path key={i} d={d} fill={i < lit ? color : off} className={i === 0 ? "elytron" : undefined} />
          ))}
        </g>
      ))}
    </>
  );
}

export function Wordmark({ height = 20, color = "var(--ink)" }: { height?: number; color?: string }) {
  return (
    <svg height={height} width={(height * WORDMARK_W) / 100} viewBox={`0 0 ${WORDMARK_W} 100`} role="img" aria-label="DYNAST">
      {WORDMARK.map((l, i) => (
        <path key={i} d={l.d} transform={`translate(${l.x} 0)`} fill={color} fillRule="evenodd" />
      ))}
    </svg>
  );
}
