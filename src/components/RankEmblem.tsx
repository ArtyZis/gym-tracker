// ตราแรงค์ = ด้วงกว่างที่ประกอบร่างตามความแข็งแรง
//
// E ปีกแข็ง -> D เกราะอก -> C ขาหลัง -> B ขากลาง -> A แขน -> S เขา ครบตัว
// เห็นได้ทันทีว่าขาดชิ้นไหน ไม่ต้องจำว่าตัวอักษรไหนสูงกว่า
// share.ts วาดตราเดียวกันลง canvas จากเส้นชุดเดียวกันใน brand.ts

import type { Rank } from "../lib/rank";
import { RANKS, RANK_COLOR } from "../lib/rank";
import { t } from "../lib/i18n";
import { Beetle } from "./Brand";

export default function RankEmblem({ rank, size = 120 }: { rank: Rank | null; size?: number }) {
  return (
    <Beetle
      size={size}
      color={rank ? RANK_COLOR[rank] : undefined}
      lit={rank ? RANKS.indexOf(rank) + 1 : 0}
      label={t(`แรงค์ ${rank ?? "ยังไม่มี"}`, `Rank ${rank ?? "none yet"}`)}
    />
  );
}
