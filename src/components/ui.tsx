import type { CSSProperties, FocusEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { useApp } from "../AppContext";
import { t } from "../lib/i18n";

/**
 * แตะช่องตัวเลขแล้วเลือกทั้งหมดให้เลย — พิมพ์ทับได้ทันที ไม่ต้องกดลบทีละตัว
 *
 * ต้องรอเฟรมถัดไป เพราะ Safari บน iOS ย้าย caret หลัง focus จบ
 * ถ้า select() ทันทีจะถูกทับแล้วไม่มีอะไรถูกเลือก
 */
export function selectAllOnFocus(e: FocusEvent<HTMLInputElement>): void {
  const el = e.currentTarget;
  requestAnimationFrame(() => {
    try {
      el.select();
    } catch {
      /* เบราว์เซอร์บางตัวเลือกช่อง type=number ไม่ได้ — ไม่เป็นไร แค่ไม่ได้ความสะดวก */
    }
  });
}

/**
 * ช่องกรอกตัวเลขที่ "ลบให้ว่างได้จริง"
 *
 * ปัญหาเดิม: ช่องพวกนี้ผูกกับตัวเลขตรงๆ แล้วเขียนแบบ `+e.target.value || 3`
 * พอผู้ใช้ลบจนว่าง `+""` = 0 ซึ่งเป็น falsy -> ตกไปใช้ค่า default ทันที
 * (บางที่ใช้ `Number.isFinite(NaN)` = false แล้วไม่อัปเดต ค่าเดิมก็เด้งกลับ)
 * ผลคือ **ลบไม่ได้เลย** ต้องเอา caret ไปต่อท้ายแล้วกดลบทีละตัว ซึ่งบนมือถือทรมานมาก
 *
 * วิธีแก้: เก็บ "ข้อความที่กำลังพิมพ์" ไว้ในตัวเองระหว่างที่โฟกัสอยู่ ปล่อยให้ว่างได้
 * ส่งค่าออกเฉพาะตอนที่อ่านเป็นตัวเลขในช่วงที่ยอมรับได้ · ออกจากช่องแล้วค่อยบีบเข้าช่วง
 * ว่างทิ้งไว้แล้วออกจากช่อง = กลับไปใช้ค่าล่าสุดที่ถูกต้อง ไม่เคยกลายเป็น 0 หรือ NaN
 */
export function NumberField({
  value,
  onCommit,
  min,
  max,
  step,
  decimals = 0,
  className = "",
  style,
  placeholder,
  ariaLabel,
}: {
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  max?: number;
  step?: number | string;
  /** > 0 = รับทศนิยม (เปลี่ยนแป้นพิมพ์มือถือให้มีจุด) */
  decimals?: number;
  className?: string;
  style?: CSSProperties;
  placeholder?: string;
  ariaLabel?: string;
}) {
  // null = ไม่ได้พิมพ์อยู่ ให้แสดงค่าจริงจากข้างนอก
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (n: number): number => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));

  return (
    <input
      type="number"
      inputMode={decimals > 0 ? "decimal" : "numeric"}
      className={className}
      style={style}
      step={step}
      min={min}
      max={max}
      placeholder={placeholder}
      aria-label={ariaLabel}
      value={draft ?? String(value)}
      onFocus={(e) => {
        setDraft(String(value));
        selectAllOnFocus(e);
      }}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === "") return; // ว่างได้ระหว่างพิมพ์ ยังไม่ส่งค่าออก
        const n = Number(raw);
        // ส่งออกเฉพาะที่อยู่ในช่วงแล้ว — ไม่บีบระหว่างพิมพ์ ไม่งั้นพิมพ์ "1" ของ "150"
        // จะเด้งเป็นค่าต่ำสุดทันทีแล้วพิมพ์ต่อไม่ได้
        if (Number.isFinite(n) && n === clamp(n)) onCommit(n);
      }}
      onBlur={() => {
        const raw = (draft ?? "").trim();
        const n = Number(raw);
        // ออกจากช่องแล้วค่อยบีบเข้าช่วง · ว่างหรืออ่านไม่ได้ = คงค่าเดิมไว้
        if (raw !== "" && Number.isFinite(n) && n !== value) onCommit(clamp(n));
        setDraft(null);
      }}
    />
  );
}

/** หัวข้อของแต่ละส่วน — ตัวหนาใหญ่พอให้กวาดตาหาได้ตอนเลื่อนเร็วๆ */
export function Kicker({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="panel-head">
      <h3 className="panel-title min-w-0">{children}</h3>
      <span className="flex-1 min-w-[6px]" />
      {right ?? null}
    </div>
  );
}

/** แถบสลับหน้าย่อย — ตัวเลื่อนวิ่งไปหาปุ่มที่กด */
export function Segments<T extends string>({ items, value, onPick }: { items: { id: T; label: string }[]; value: T; onPick: (v: T) => void }) {
  const at = Math.max(0, items.findIndex((x) => x.id === value));
  return (
    <div className="relative flex mb-4 rounded-full p-1" style={{ background: "var(--plate)" }}>
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 rounded-full"
        style={{ width: `calc((100% - 8px) / ${items.length})`, transform: `translateX(${at * 100}%)`, background: "var(--ink)", transition: "transform .32s cubic-bezier(.3,1.3,.5,1)" }}
      />
      {items.map((x) => (
        <button
          key={x.id}
          aria-pressed={x.id === value}
          onClick={() => onPick(x.id)}
          className="relative flex-1 py-2.5 text-[13.5px] font-semibold"
          style={{ color: x.id === value ? "var(--bg0)" : "var(--mut)", transition: "color .2s" }}
        >
          {x.label}
        </button>
      ))}
    </div>
  );
}

/** ปุ่มเลือกทีละอัน */
export const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button onClick={onClick} aria-pressed={on} className="text-[12.5px] px-3.5 py-2 rounded-full" style={on ? { background: "var(--acc)", color: "var(--on-acc)", fontWeight: 600 } : { background: "var(--plate-hi)", color: "var(--mut)" }}>
    {children}
  </button>
);

export const FieldLabel = ({ children }: { children: ReactNode }) => (
  <span className="block text-[12px] mb-1" style={{ color: "var(--mut)" }}>
    {children}
  </span>
);

export const ToggleRow = ({ label, desc, on, onToggle }: { label: string; desc?: string; on: boolean; onToggle: () => void }) => (
  <button className="flex items-center gap-3 py-3 w-full text-left hairline first:border-0" onClick={onToggle} role="switch" aria-checked={on}>
    <span className="flex-1 min-w-0">
      <span className="block text-[14.5px]">{label}</span>
      {desc && (
        <span className="block text-[12px] leading-snug mt-0.5" style={{ color: "var(--dim)" }}>
          {desc}
        </span>
      )}
    </span>
    <span className="w-[46px] h-[27px] rounded-full shrink-0 relative" style={{ background: on ? "var(--acc)" : "var(--edge)", transition: "background .2s" }}>
      <span className="absolute top-[3px] left-[3px] w-[21px] h-[21px] rounded-full" style={{ transform: on ? "translateX(19px)" : "none", background: on ? "var(--on-acc)" : "var(--mut)", transition: "transform .28s cubic-bezier(.3,1.6,.5,1)" }} />
    </span>
  </button>
);

/** ตัวเลขวิ่งขึ้นถึงค่าจริง */
export function CountUp({ to, digits = 0 }: { to: number; digits?: number }) {
  const [v, setV] = useState(to);
  const from = useRef(0);
  useEffect(() => {
    const start = from.current;
    from.current = to;
    if (start === to || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return setV(to);
    const t0 = performance.now();
    let id = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 650);
      setV(start + (to - start) * (1 - (1 - k) ** 3));
      if (k < 1) id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    // จอที่ถูกซ่อนอยู่ไม่ยิง requestAnimationFrame — ตั้งค่าจริงทิ้งท้ายไว้ ไม่ให้เลขค้างกลางทาง
    const end = window.setTimeout(() => setV(to), 900);
    return () => {
      cancelAnimationFrame(id);
      window.clearTimeout(end);
    };
  }, [to]);
  return <>{v.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits })}</>;
}

export function Spark({ pts, color = "var(--acc)", height = 52 }: { pts: number[]; color?: string; height?: number }) {
  if (pts.length < 2)
    return (
      <div className="flex items-center text-[12px]" style={{ color: "var(--dim)", height }}>
        {t("ยังไม่มีข้อมูลพอวาดกราฟ", "Not enough data to chart yet")}
      </div>
    );
  const min = Math.min(...pts);
  const range = Math.max(...pts) - min || 1;
  const xy = pts.map((p, i) => [4 + (i * 292) / (pts.length - 1), height - 6 - ((p - min) / range) * (height - 14)] as const);
  const line = xy.map((c, i) => (i ? "L" : "M") + c[0].toFixed(1) + "," + c[1].toFixed(1)).join(" ");
  return (
    <svg viewBox={`0 0 300 ${height}`} className="w-full block draw" style={{ height }} preserveAspectRatio="none" aria-hidden>
      <path d={`${line} L296,${height} L4,${height} Z`} style={{ fill: color, opacity: 0.12 }} />
      <path d={line} fill="none" style={{ stroke: color, strokeWidth: 2.5, vectorEffect: "non-scaling-stroke", strokeLinejoin: "round", strokeLinecap: "round" }} />
    </svg>
  );
}

// ── ไอคอน SVG ──
// ห้ามใช้อักขระอย่าง ▶ ✕ ❚❚ เป็นปุ่ม — iOS เรนเดอร์เป็นอิโมจิสี ทำให้หลุดธีมทันที
// (บนวินโดวส์/แอนดรอยด์ออกมาเป็นตัวอักษรปกติ เลยไม่เห็นปัญหาตอนพัฒนา)
export function Icon({ name, size = 12 }: { name: "play" | "pause" | "close" | "trash" | "lock" | "check" | "chevron" | "up" | "down" | "edit" | "gear"; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 12 12", "aria-hidden": true } as const;
  if (name === "play")
    return (
      <svg {...common}>
        <path d="M2.5 1.5 10 6l-7.5 4.5z" fill="currentColor" />
      </svg>
    );
  if (name === "pause")
    return (
      <svg {...common}>
        <rect x="2.5" y="1.5" width="2.6" height="9" fill="currentColor" />
        <rect x="6.9" y="1.5" width="2.6" height="9" fill="currentColor" />
      </svg>
    );
  const line = (d: string, w = 1.5) => (
    <svg {...common}>
      <path d={d} fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  if (name === "check") return line("M2 6.4 4.8 9.2 10 3.2", 2);
  if (name === "chevron") return line("M3 4.5 6 7.5 9 4.5");
  if (name === "up") return line("M6 10V2.5M2.8 5.5 6 2.3l3.2 3.2");
  if (name === "down") return line("M6 2v7.500M2.8 6.500 6 9.700l3.200-3.200");
  if (name === "edit") return line("M2 10l.6-2.400L8 2.200l1.800 1.800-5.400 5.400z", 1.200);
  if (name === "gear") return line("M1.500 3.500h5M9.500 3.500h1M1.500 8.500h1M5.500 8.500h5M8 2v3M4 7v3", 1.300);
  if (name === "lock")
    return (
      <svg {...common}>
        <rect x="2.2" y="5.200" width="7.600" height="5.300" rx="1.300" fill="currentColor" />
        <path d="M4 5.200V3.700a2 2 0 0 1 4 0v1.500" fill="none" stroke="currentColor" strokeWidth="1.300" />
      </svg>
    );
  if (name === "trash")
    return (
      <svg {...common}>
        <path
          d="M2.5 3.2h7M5 3.2V2h2v1.2M3.4 3.2l.5 6.4h4.2l.5-6.4M5.2 5v3M6.8 5v3"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    );
  return (
    <svg {...common}>
      <path d="M2.5 2.5 9.5 9.5M9.5 2.5 2.5 9.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

// ครอบเนื้อหาที่ต้องจ่ายเงิน — เบลอของจริงไว้ข้างหลังแทนที่จะซ่อน
// ให้เห็นว่ามีของอยู่จริง (คนตัดสินใจจ่ายจากการเห็นว่าขาดอะไร ไม่ใช่จากคำโฆษณา)
export function PremiumLock({ label, children }: { label: string; children: ReactNode }) {
  const { goTab } = useApp();
  return (
    <div className="relative">
      <div aria-hidden style={{ filter: "blur(5px)", opacity: 0.5, pointerEvents: "none", userSelect: "none" }}>
        {children}
      </div>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-5 gap-2">
        <Icon name="lock" size={22} />
        <span className="text-[12.5px] leading-snug max-w-[240px]" style={{ color: "var(--ink)" }}>
          {label}
        </span>
        <button className="btn-cy !py-2 !px-4 !text-[12px] mt-0.5" onClick={() => goTab("settings")}>
          {t("ดูวิธีปลดล็อก", "How to unlock")}
        </button>
      </div>
    </div>
  );
}
