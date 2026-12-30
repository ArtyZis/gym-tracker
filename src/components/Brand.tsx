import { BEETLE, WORDMARK, WORDMARK_W } from "../lib/brand";

/** ตัวด้วง — lit = จำนวนชิ้นส่วนที่ติดสี (ไม่ใส่ = ครบตัว) */
export function Beetle({ size = 32, color = "var(--acc)", lit = BEETLE.length, off = "var(--edge)", label }: { size?: number; color?: string; lit?: number; off?: string; label?: string }) {
  return (
    <svg width={size} height={size} viewBox="-128 -133 256 256" role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          {BEETLE.map((d, i) => (
            <path key={i} d={d} fill={i < lit ? color : off} />
          ))}
        </g>
      ))}
    </svg>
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
