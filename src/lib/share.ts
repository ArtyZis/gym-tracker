// การ์ดสรุปรายสัปดาห์แชร์ได้ — วาดด้วย canvas ให้แคปแชร์ลง social

import type { Data, SetLog } from "./store";
import { computeStreak, trainingProof } from "./streak";
import { resolveAccent } from "./accent";
import { daysText, locale, setsText, t } from "./i18n";


// ผสมสองสี hex — ใช้ทำพื้นหลังการ์ดให้อมสีธีมโดยไม่สว่างจนตัวหนังสืออ่านไม่ออก
function mixHex(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(a);
  const [r2, g2, b2] = p(b);
  const m = (x: number, y: number) => Math.round(x * t + y * (1 - t));
  return "#" + [m(r1, r2), m(g1, g2), m(b1, b2)].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
}

export interface WeeklyStats {
  fromDate: string;
  toDate: string;
  volume: number;
  setsDone: number;
  daysTrained: number;
  streak: number;
  newPRs: { name: string; weight: number; unit: string }[];
}

export function weeklyStats(data: Data): WeeklyStats {
  const now = new Date();
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const fromKey = dateKey(monday);
  const toKey = dateKey(now);

  let volume = 0;
  let setsDone = 0;
  const days = new Set<string>();
  const newPRs: WeeklyStats["newPRs"] = [];

  for (const ex of data.exercises) {
    const sessions = data.history[ex.id] || [];
    let priorBest = 0;
    let weekBest = 0;
    for (const s of sessions) {
      const inWeek = s.date >= fromKey && s.date <= toKey;
      for (const st of s.sets.filter(Boolean) as SetLog[]) {
        const w = st.weight || 0;
        if (inWeek) {
          setsDone++;
          days.add(s.date);
          if (w && st.reps) volume += w * st.reps;
          if (w > weekBest) weekBest = w;
        } else if (s.date < fromKey && w > priorBest) {
          priorBest = w;
        }
      }
    }
    if (ex.type === "weight" && weekBest > priorBest && priorBest > 0)
      newPRs.push({ name: ex.name, weight: weekBest, unit: ex.unit || "kg" });
  }
  newPRs.sort((a, b) => b.weight - a.weight);

  return {
    fromDate: fromKey,
    toDate: toKey,
    volume: Math.round(volume),
    setsDone,
    daysTrained: days.size,
    streak: computeStreak(data).current,
    newPRs,
  };
}

const thDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(locale(), { day: "numeric", month: "short" });

export function drawWeeklyCard(stats: WeeklyStats, accent = "#ff7a1a"): HTMLCanvasElement {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;

  // พื้นหลังธีมเดิม: มืด + glow ฟ้า
  ctx.fillStyle = "#110f0d";
  ctx.fillRect(0, 0, W, H);
  let g = ctx.createRadialGradient(W / 2, -80, 0, W / 2, -80, 900);
  g.addColorStop(0, "rgba(255,122,26,.22)");
  g.addColorStop(1, "rgba(255,122,26,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  g = ctx.createRadialGradient(W, H + 100, 0, W, H + 100, 800);
  g.addColorStop(0, "rgba(255,122,26,.14)");
  g.addColorStop(1, "rgba(255,122,26,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  const disp = '"Saira Condensed","IBM Plex Sans Thai",sans-serif';
  const thai = '"IBM Plex Sans Thai","Saira Condensed",sans-serif';
  const mono = '"Saira Semi Condensed",monospace';

  // header
  ctx.textAlign = "left";
  ctx.fillStyle = accent;
  ctx.font = `600 30px ${mono}`;
  ctx.fillText("RANKFORGE", 80, 120);
  ctx.fillStyle = "#f6efe6";
  ctx.shadowColor = "rgba(255,122,26,.55)";
  ctx.shadowBlur = 0;
  ctx.font = `700 76px ${disp}`;
  ctx.fillText(t("สรุปสัปดาห์", "Weekly recap"), 80, 216);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#b9ac9d";
  ctx.font = `500 36px ${thai}`;
  ctx.fillText(`${thDate(stats.fromDate)} – ${thDate(stats.toDate)}`, 80, 278);

  // เส้นคั่น
  ctx.strokeStyle = "rgba(185,172,157,.18)";
  ctx.setLineDash([6, 8]);
  ctx.beginPath();
  ctx.moveTo(80, 330);
  ctx.lineTo(W - 80, 330);
  ctx.stroke();
  ctx.setLineDash([]);

  // volume ใหญ่
  ctx.fillStyle = accent;
  ctx.shadowColor = "rgba(255,122,26,.65)";
  ctx.shadowBlur = 0;
  ctx.font = `700 170px ${disp}`;
  ctx.fillText(stats.volume.toLocaleString(), 80, 540);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#b9ac9d";
  ctx.font = `500 40px ${thai}`;
  ctx.fillText(t("kg ที่ยกทั้งสัปดาห์", "kg lifted this week"), 84, 608);

  // กล่องสถิติ 3 ช่อง
  const boxes = [
    { label: t("เซตที่ทำ", "Sets done"), value: String(stats.setsDone) },
    { label: t("วันที่ฝึก", "Days trained"), value: String(stats.daysTrained) },
    { label: t("สตรีค (วัน)", "Streak (days)"), value: String(stats.streak) },
  ];
  const bw = (W - 160 - 2 * 24) / 3;
  boxes.forEach((b, i) => {
    const x = 80 + i * (bw + 24);
    const y = 680;
    ctx.fillStyle = "rgba(185,172,157,.07)";
    ctx.strokeStyle = "rgba(185,172,157,.22)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, bw, 210, 26);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `700 86px ${disp}`;
    ctx.textAlign = "center";
    ctx.fillText(b.value, x + bw / 2, y + 118);
    ctx.fillStyle = "#b9ac9d";
    ctx.font = `500 30px ${thai}`;
    ctx.fillText(b.label, x + bw / 2, y + 172);
    ctx.textAlign = "left";
  });

  // PR ใหม่
  let y = 1010;
  ctx.fillStyle = accent;
  ctx.font = `600 28px ${mono}`;
  ctx.fillText("NEW PR", 80, y);
  y += 62;
  if (stats.newPRs.length) {
    for (const pr of stats.newPRs.slice(0, 3)) {
      ctx.fillStyle = "#a3c76d";
      ctx.font = `600 40px ${disp}`;
      ctx.fillText("⚡", 80, y);
      ctx.fillStyle = "#f6efe6";
      ctx.font = `600 40px ${thai}`;
      ctx.fillText(pr.name, 140, y);
      ctx.fillStyle = accent;
      ctx.font = `700 40px ${mono}`;
      ctx.textAlign = "right";
      ctx.fillText(`${pr.weight} ${pr.unit}`, W - 80, y);
      ctx.textAlign = "left";
      y += 66;
    }
  } else {
    ctx.fillStyle = "#918577";
    ctx.font = `500 34px ${thai}`;
    ctx.fillText(t("สัปดาห์นี้ยังไม่มี PR ใหม่ — สัปดาห์หน้าจัดไป", "No new PRs this week — next week then"), 80, y);
  }

  // footer
  ctx.fillStyle = "#918577";
  ctx.font = `600 30px ${disp}`;
  ctx.fillText("RANKFORGE", 80, H - 70);

  return canvas;
}

export async function shareWeeklyCard(data: Data): Promise<"shared" | "downloaded" | "failed"> {
  const stats = weeklyStats(data);
  const canvas = drawWeeklyCard(stats, resolveAccent(data.settings.accent));
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) return "failed";
  const file = new File([blob], "rankforge-week.png", { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title: t("สรุปสัปดาห์ RANKFORGE", "RANKFORGE weekly recap") });
      return "shared";
    }
  } catch (e: any) {
    if (e?.name === "AbortError") return "shared"; // ผู้ใช้ปิด share sheet เอง
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "rankforge-week.png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return "downloaded";
  } catch {
    return "failed";
  }
}

// ══════════ การ์ดสถิติสูงสุด + แรงค์ ══════════
//
// ต่างจากการ์ดสรุปสัปดาห์: อันนั้นบอก "สัปดาห์นี้ทำอะไรไป" อันนี้บอก "ตอนนี้แข็งแรงแค่ไหน"
// จึงเหมาะกับการแชร์อวดกันข้ามคน เพราะเทียบกันได้จริงด้วยอัตราส่วนต่อน้ำหนักตัว

import type { BestLift, Rank, RankResult } from "./rank";
import { RANK_COLOR, RANK_COLOR2, RANK_STARS, bestLifts, computeRank, rankName } from "./rank";


// วาดตราแรงค์บน canvas — ต้องเหมือน RankEmblem.tsx เพราะเป็นตราเดียวกัน
function drawEmblem(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, rank: Rank | null): void {
  const c1 = rank ? RANK_COLOR[rank] : "#8d8377";
  const c2 = rank ? RANK_COLOR2[rank] : "#4d453d";
  const lit = rank ? RANK_STARS[rank] : 0;
  const k = R / 58;
  const disc = (r: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r * k, 0, Math.PI * 2);
  };

  ctx.fillStyle = "#0f0c0a";
  disc(58);
  ctx.fill();

  const heat = ctx.createLinearGradient(cx, cy - R, cx, cy + R);
  heat.addColorStop(0, c1);
  heat.addColorStop(1, c2);
  ctx.lineCap = "round";
  ctx.lineWidth = 9 * k;
  for (let i = 0; i < 5; i++) {
    ctx.strokeStyle = i < lit ? heat : "#3f3831";
    ctx.beginPath();
    ctx.arc(cx, cy, 51 * k, ((i * 72 + 6 - 90) * Math.PI) / 180, ((i * 72 + 66 - 90) * Math.PI) / 180);
    ctx.stroke();
  }

  const plate = ctx.createRadialGradient(cx, cy - 14 * k, 0, cx, cy - 14 * k, 58 * k);
  plate.addColorStop(0, "#443b33");
  plate.addColorStop(1, "#1b1613");
  ctx.fillStyle = plate;
  ctx.strokeStyle = "#55493e";
  ctx.lineWidth = 1.5 * k;
  disc(41);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = c1;
  ctx.font = `bold ${Math.round(50 * k)}px 'Saira Condensed', sans-serif`;
  ctx.fillText(rank ?? "?", cx, cy + 2 * k);
  ctx.restore();
}

export function drawRankCard(data: Data): HTMLCanvasElement {
  const W = 1080;

  const res: RankResult = computeRank(data);
  const proof = trainingProof(data);

  // ── วางเลย์เอาต์ก่อนสร้าง canvas ──
  //
  // สัดส่วนต้องเป็นค่ามาตรฐานเท่านั้น (4:5) ไม่ใช่ยืดตามเนื้อหาอิสระ
  // เพราะรูปที่สัดส่วนแปลกจะโดนโซเชียลครอปทิ้งเอง ผู้ใช้เห็นเป็น "รูปเพี้ยน"
  //
  // การ์ดนี้มีแค่ "แรงค์ + ท่าหลัก + หลักฐานการฝึก" เท่านั้น
  // สถิติสูงสุดรายท่าแยกไปเป็นการ์ดของตัวเอง (drawBestLiftsCard) เพราะยัดรวมกัน
  // แล้วกลายเป็นกำแพงตัวเลขที่ไม่มีใครอ่าน และดันให้การ์ดสูงเกินสัดส่วนมาตรฐาน
  const EMB_CY = 320;
  const EMB_R = 150;
  const ROW_MAIN = 48;
  const HEAD_GAP = 44; // จากหัวข้อย่อยถึงบรรทัดแรก
  const H = 1350; // 4:5

  const embBottom = EMB_CY + EMB_R;
  const nameY = embBottom + 58;
  const bodyY = res.bodyweight ? nameY + 38 : nameY;
  const lineY = bodyY + 32;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  // สีธีมของผู้ใช้ — การ์ดที่แชร์ควรเป็นสีเดียวกับแอปที่เขาใช้อยู่ ไม่ใช่สีตายตัว
  // แต่ "ตราแรงค์" ยังใช้สีตามระดับเสมอ เพราะสีคือข้อมูล (E เทา ... S ทอง)
  // ถ้าย้อมตราด้วยสีธีมด้วย ทุกแรงค์จะหน้าตาเหมือนกันจนดูไม่ออกว่าใครอยู่ระดับไหน
  const theme = resolveAccent(data.settings.accent);
  const acc = theme;

  // พื้นหลัง
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, mixHex(theme, "#110f0d", 0.22));
  bg.addColorStop(0.55, "#110f0d");
  bg.addColorStop(1, "#110f0d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // เรืองแสงหลังตรา
  const glow = ctx.createRadialGradient(W / 2, EMB_CY, 20, W / 2, EMB_CY, 300);
  glow.addColorStop(0, acc + "4d");
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 30, W, 640);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "#b9ac9d";
  ctx.font = "500 26px 'Saira Semi Condensed', monospace";
  ctx.fillText("RANKFORGE", W / 2, 116);

  // ตราเดียวกับที่แสดงในแอป
  drawEmblem(ctx, W / 2, EMB_CY, EMB_R, res.rank);

  ctx.fillStyle = "#f6efe6";
  ctx.font = "600 42px 'Saira Condensed', sans-serif";
  ctx.fillText(res.rank ? rankName(res.rank) : t("ข้อมูลยังไม่พอ", "Not enough data"), W / 2, nameY);

  if (res.bodyweight) {
    ctx.fillStyle = "#918577";
    ctx.font = "400 24px 'Saira Semi Condensed', monospace";
    ctx.fillText(t(`เทียบน้ำหนักตัว ${res.bodyweight} kg`, `Against ${res.bodyweight} kg bodyweight`), W / 2, bodyY);
  }

  // เส้นคั่น
  const line = ctx.createLinearGradient(120, 0, W - 120, 0);
  line.addColorStop(0, "transparent");
  line.addColorStop(0.5, acc);
  line.addColorStop(1, "transparent");
  ctx.fillStyle = line;
  ctx.fillRect(120, lineY, W - 240, 2);

  // ท่าหลัก + อัตราส่วน
  ctx.textAlign = "left";
  let y = lineY + 54;
  if (res.lifts.length) {
    ctx.fillStyle = "#b9ac9d";
    ctx.font = "500 22px 'Saira Semi Condensed', monospace";
    ctx.fillText(t("ท่าหลัก (1RM ประเมิน / น้ำหนักตัว)", "Main lifts (est. 1RM / bodyweight)"), 90, y);
    y += HEAD_GAP;
    for (const l of res.lifts) {
      ctx.fillStyle = "#f6efe6";
      ctx.font = "500 32px 'Saira Condensed', sans-serif";
      ctx.fillText(l.label, 90, y);
      ctx.textAlign = "right";
      ctx.fillStyle = RANK_COLOR[l.rank];
      ctx.font = "600 30px 'Saira Semi Condensed', monospace";
      ctx.fillText(`${l.oneRM} kg · ${l.ratio}x · ${l.rank}`, W - 90, y);
      ctx.textAlign = "left";
      y += ROW_MAIN;
    }
  }

  // ── หลักฐานการฝึก ──
  // ตัวเลขที่ปลอมไม่ได้ คู่กับแรงค์ที่พิมพ์น้ำหนักมั่วก็ได้
  // คนดูจะเทียบเองว่า "แรงค์ S แต่ฝึกมา 4 วัน" กับ "แรงค์ B ฝึกมา 300 วัน" อันไหนของจริง
  const proofTop = H - 430;
  ctx.fillStyle = theme + "0f";
  ctx.fillRect(70, proofTop, W - 140, 190);
  ctx.strokeStyle = theme + "38";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(70, proofTop, W - 140, 190);

  ctx.textAlign = "center";
  ctx.fillStyle = "#b9ac9d";
  ctx.font = "500 21px 'Saira Semi Condensed', monospace";
  ctx.fillText(t("หลักฐานการฝึก", "Training proof"), W / 2, proofTop + 40);

  const cells: [string, string][] = [
    [String(proof.days), t("วันที่ฝึกจริง", "Days trained")],
    [proof.months ? `${proof.months}` : "—", t("เดือนที่ผ่านมา", "Months in")],
    [String(proof.sets), t("เซตที่บันทึก", "Sets logged")],
  ];
  cells.forEach(([big, small], i) => {
    const cx = W / 2 + (i - 1) * 290;
    ctx.fillStyle = theme;
    ctx.font = "700 56px 'Saira Condensed', sans-serif";
    ctx.fillText(big, cx, proofTop + 115);
    ctx.fillStyle = "#918577";
    ctx.font = "400 21px 'Saira Condensed', sans-serif";
    ctx.fillText(small, cx, proofTop + 155);
  });

  if (proof.firstDate) {
    ctx.fillStyle = "#918577";
    ctx.font = "400 22px 'Saira Semi Condensed', monospace";
    ctx.fillText(t(`บันทึกครั้งแรก ${proof.firstDate}`, `First logged ${proof.firstDate}`), W / 2, proofTop + 228);
  }

  ctx.fillStyle = "#918577";
  ctx.font = "400 20px 'Saira Semi Condensed', monospace";
  ctx.fillText(t("แรงค์เป็นค่าประเมินจากมาตรฐานความแข็งแรงทั่วไป", "Rank is an estimate from common strength standards"), W / 2, H - 110);
  ctx.fillStyle = "#918577";
  ctx.font = "600 26px 'Saira Condensed', sans-serif";
  ctx.fillText("RANKFORGE", W / 2, H - 62);

  return canvas;
}

// ── การ์ดสถิติสูงสุดรายท่า (แยกจากการ์ดแรงค์) ──
//
// แยกออกมาเพราะเป็นคนละเรื่องกัน: การ์ดแรงค์ตอบว่า "แข็งแรงแค่ไหนเทียบน้ำหนักตัว"
// การ์ดนี้ตอบว่า "เคยยกอะไรได้เท่าไหร่บ้าง" — คนอยากแชร์คนละโอกาสกัน
export function drawBestLiftsCard(data: Data): HTMLCanvasElement {
  const W = 1080;
  const ROW = 62;
  const HEAD_END = 250; // ท้ายหัวการ์ด (ชื่อเรื่อง + เส้นคั่น)
  const FOOT = 210; // แถบหลักฐานการฝึก + ชื่อแอป

  const all = bestLifts(data);
  const proof = trainingProof(data);

  // ใส่ได้กี่แถวในการ์ด 4:5 ก่อน ไม่พอค่อยขยับเป็น 3:4 (ไม่ยืดเป็นสัดส่วนแปลกๆ)
  const fits = (h: number) => Math.floor((h - HEAD_END - FOOT) / ROW);
  const H = all.length <= fits(1350) ? 1350 : 1440;
  const shown = Math.min(all.length, fits(H));
  const lifts = all.slice(0, shown);
  const more = all.length - shown;

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const theme = resolveAccent(data.settings.accent);

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, mixHex(theme, "#110f0d", 0.22));
  bg.addColorStop(0.55, "#110f0d");
  bg.addColorStop(1, "#110f0d");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = theme + "14";
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 60) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y < H; y += 60) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#b9ac9d";
  ctx.font = "500 26px 'Saira Semi Condensed', monospace";
  ctx.fillText("P E R S O N A L   B E S T", W / 2, 120);
  ctx.fillStyle = "#f6efe6";
  ctx.font = "600 46px 'Saira Condensed', sans-serif";
  ctx.fillText(t("สถิติสูงสุดที่เคยทำ", "All-time bests"), W / 2, 186);

  const line = ctx.createLinearGradient(120, 0, W - 120, 0);
  line.addColorStop(0, "transparent");
  line.addColorStop(0.5, theme);
  line.addColorStop(1, "transparent");
  ctx.fillStyle = line;
  ctx.fillRect(120, 220, W - 240, 2);

  let y = HEAD_END + 44;
  ctx.textAlign = "left";
  lifts.forEach((l, i) => {
    // แถบสลับสีอ่อนๆ ให้กวาดตาตามแถวได้ ไม่หลงบรรทัดตอนมีหลายท่า
    if (i % 2 === 0) {
      ctx.fillStyle = theme + "0b";
      ctx.fillRect(70, y - 42, W - 140, ROW);
    }
    ctx.fillStyle = "#c3cfe6";
    ctx.font = "400 30px 'Saira Condensed', sans-serif";
    const name = l.name.length > 24 ? l.name.slice(0, 23) + "…" : l.name;
    ctx.fillText(name, 90, y);
    ctx.textAlign = "right";
    ctx.fillStyle = theme;
    ctx.font = "600 30px 'Saira Semi Condensed', monospace";
    ctx.fillText(`${l.weight} ${l.unit} × ${l.reps} · ${setsText(l.sets)}`, W - 90, y);
    ctx.textAlign = "left";
    y += ROW;
  });

  if (more > 0) {
    ctx.fillStyle = "#918577";
    ctx.font = "400 24px 'Saira Condensed', sans-serif";
    ctx.fillText(t(`และอีก ${more} ท่า`, `and ${more} more`), 90, y);
  }

  ctx.textAlign = "center";
  ctx.fillStyle = "#918577";
  ctx.font = "400 24px 'Saira Semi Condensed', monospace";
  ctx.fillText(t(`ฝึกจริง ${proof.days} วัน · ${proof.sets} เซต`, `${daysText(proof.days)} trained · ${setsText(proof.sets)}`), W / 2, H - 118);
  ctx.fillStyle = "#918577";
  ctx.font = "600 26px 'Saira Condensed', sans-serif";
  ctx.fillText("RANKFORGE", W / 2, H - 62);

  return canvas;
}

export const shareRankCard = (data: Data) =>
  shareCanvas(drawRankCard(data), "rankforge-rank.png", t("แรงค์ความแข็งแรง RANKFORGE", "RANKFORGE strength rank"));

export const shareBestLiftsCard = (data: Data) =>
  shareCanvas(drawBestLiftsCard(data), "rankforge-best.png", t("สถิติสูงสุด RANKFORGE", "RANKFORGE personal bests"));

async function shareCanvas(canvas: HTMLCanvasElement, filename: string, title: string): Promise<"shared" | "downloaded" | "failed"> {
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/png"));
  if (!blob) return "failed";
  const file = new File([blob], filename, { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
  } catch (e: any) {
    if (e?.name === "AbortError") return "shared";
  }
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return "downloaded";
  } catch {
    return "failed";
  }
}
