// ตราแรงค์ = แผ่นน้ำหนักที่เผาจนร้อน มองจากด้านหน้า
//
// แรงค์คืออุณหภูมิของเหล็ก: E เหล็กเย็น -> D แดงคล้ำ -> C ส้ม -> B ส้มจ้า -> A เหลือง -> S ร้อนขาว
// วงนอกมี 5 ช่อง ติดไฟตามจำนวนขั้นที่ผ่านแล้ว ดูออกจากระยะไกลก่อนอ่านตัวอักษร
// เป็น SVG เพื่อให้คมทุกขนาด — share.ts วาดตราเดียวกันลง canvas ต้องแก้คู่กันเสมอ

import type { Rank } from "../lib/rank";
import { RANK_COLOR, RANK_COLOR2, RANK_STARS } from "../lib/rank";
import { t } from "../lib/i18n";

export const PLATE_COLD = "#3f3831";

/** ส่วนโค้งช่องที่ i จาก 5 ช่อง เริ่มจากด้านบน */
function arc(i: number, r: number): string {
  const p = (deg: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `${(60 + r * Math.cos(a)).toFixed(2)} ${(60 + r * Math.sin(a)).toFixed(2)}`;
  };
  return `M${p(i * 72 + 6)}A${r} ${r} 0 0 1 ${p(i * 72 + 66)}`;
}

export default function RankEmblem({ rank, size = 120 }: { rank: Rank | null; size?: number }) {
  const c1 = rank ? RANK_COLOR[rank] : "#8d8377";
  const c2 = rank ? RANK_COLOR2[rank] : "#4d453d";
  const lit = rank ? RANK_STARS[rank] : 0;
  const id = `rk${rank ?? "n"}`;

  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={t(`แรงค์ ${rank ?? "ยังไม่มี"}`, `Rank ${rank ?? "none yet"}`)}>
      <defs>
        <radialGradient id={id} cx="50%" cy="36%" r="72%">
          <stop offset="0%" stopColor="#443b33" />
          <stop offset="100%" stopColor="#1b1613" />
        </radialGradient>
        <linearGradient id={`${id}h`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="58" fill="#0f0c0a" />
      {[0, 1, 2, 3, 4].map((i) => (
        <path key={i} d={arc(i, 51)} fill="none" stroke={i < lit ? `url(#${id}h)` : PLATE_COLD} strokeWidth="9" strokeLinecap="round" />
      ))}
      <circle cx="60" cy="60" r="41" fill={`url(#${id})`} stroke="#55493e" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="34" fill="none" stroke={c1} strokeOpacity=".35" strokeWidth="1.5" />
      <text x="60" y="62" textAnchor="middle" dominantBaseline="central" fontFamily="'Saira Condensed', sans-serif" fontWeight="700" fontSize="50" fill={c1}>
        {rank ?? "?"}
      </text>
    </svg>
  );
}
