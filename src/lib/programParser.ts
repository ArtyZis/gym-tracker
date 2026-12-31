// แปลงข้อความโปรแกรม (วางทีเดียว) เป็นรายการท่า — รองรับหลายรูปแบบไทย/อังกฤษ
// ตัวอย่างที่รองรับ:
//   Push Day / วันจันทร์            (หัวข้อวัน)
//   Bench Press 4x8                (เซต x เรป)
//   Incline DB Press 3 x 6-8       (ช่วงเรป)
//   Squat 5x5 100kg                (มีน้ำหนัก)
//   Plank 3x30s                    (จับเวลา)
//   Pull-up 3xAMRAP                (ทำสุด)
//   Lateral Raise 3 เซต 15 ครั้ง    (คำไทย)

import type { DayKey, ExType, Exercise } from "./store";
import { DAYS } from "./store";
import { t } from "./i18n";

export type ParsedExercise = Omit<Exercise, "id" | "order">;

export interface ParsedProgram {
  exercises: ParsedExercise[];
  dayLabels: Partial<Record<DayKey, string>>;
  warnings: string[];
  /** บรรทัดที่ดูเหมือนท่าแต่อ่านไม่ออก — มีเมื่อไหร่ควรชวนให้ AI จัดรูปแบบให้ */
  unread: number;
}

const DAY_PATTERNS: [RegExp, DayKey][] = [
  [/จันทร์|monday|\bmon\b/i, "mon"],
  [/อังคาร|tuesday|\btue(s)?\b/i, "tue"],
  [/พุธ|wednesday|\bwed\b/i, "wed"],
  [/พฤหัส|thursday|\bthu(rs?)?\b/i, "thu"],
  [/ศุกร์|friday|\bfri\b/i, "fri"],
  [/เสาร์|saturday|\bsat\b/i, "sat"],
  [/(?<!ต่อ|ละ|\d\s?)อาทิตย์|sunday|\bsun\b/i, "sun"],
];

// ท่าที่ไม่ระบุน้ำหนัก แต่ชื่อบ่งชี้ว่าเป็นน้ำหนักตัว
const BODYWEIGHT_HINT =
  /push.?up|pull.?up|chin.?up|\bdip\b|plank|sit.?up|crunch|burpee|mountain climber|superman|air squat|glute bridge|calf raise|hanging|leg raise|knee raise|australian|pike|handstand|l.?sit|dead hang|dead.?bug/i;

// ชื่อที่ชัดเจนว่าเป็นเครื่อง (คำกำกวมอย่าง chest/shoulder press เดี่ยวๆ ไม่นับ ให้ผู้ใช้กดเองทีหลัง)
const MACHINE_HINT =
  /machine|cable|pulldown|pull.?down|pec.?deck|pec.?fly|leg press|leg extension|leg curl|\bsmith\b|hack squat|hammer strength|seated row|cable row|lat.?pull/i;

// หัวข้อที่บอกว่าเป็นชื่อบล็อค/วัน (ไม่ใช่ชื่อวันตรงๆ แต่ก็ถือเป็นตัวแบ่งวัน)
const BLOCK_HINT = /\b(day|push|pull|legs?|upper|lower|full body|chest|back|shoulder|arm|core|เดย์|วัน|ขา|อก|หลัง|ไหล่|แขน|ท้อง|ดัน|ดึง)\b/i;

// "Day 1" / "วันที่ 2" — บอกว่าเป็นวันใหม่ชัดๆ แม้ไม่รู้ว่าวันไหนของสัปดาห์
const NUMBERED_DAY = /(?:\bday|เดย์|วันที่|วัน)\s*\d/i;
const REST = /พัก|\brest\b|\boff\b/i;
// มีจำนวนกับคำที่ใช้กับท่า แต่ไม่ตรงรูปแบบ เช่น "เบนช์ 60 โล 4 เซต เซตละ 8" — ห้ามทิ้งเงียบๆ ท่าจะหายโดยไม่มีใครรู้
const HAS_AMOUNT = /\d.*(เซต|เซ็ต|ชุด|ครั้ง|รอบ|โล|กก|sets?\b|reps?\b|kg|lbs?\b)|(เซตละ|เซ็ตละ|sets? of)\s*\d|\bx\s*\d/i;
// หัวข้อย่อยในวันที่ข้ามได้โดยไม่ต้องบอก — คำอังกฤษต้องเป็นทั้งบรรทัด ไม่งั้น "Face Pull" กลายเป็นหัวข้อ
const SUBHEAD = /อก|หลัง|ไหล่|แขน|ขา|ก้น|ท้อง|วอร์ม|คาร์ดิโอ|warm|cardio|ครับ|ค่ะ|คะ$|[?!]$|^((push|pull|legs?|upper|lower|body|full|chest|back|shoulders?|arms?|biceps?|triceps?|abs|core|glutes?|and|day|workout)[\s&+/,-]*)+$/i;

/**
 * ล้างรูปแบบที่ AI กับแอปโน้ตชอบใส่มา: กล่องโค้ด หัวข้อ # ตัวหนา เลขข้อ และแถวตาราง
 * คืน null = บรรทัดนี้ไม่มีเนื้อหา ข้ามเงียบๆ
 */
function cleanLine(raw: string): string | null {
  let s = raw.replace(/\u00a0/g, " ").trim();
  if (!s || /^(```|~~~)/.test(s) || /^[-=_*\s|:]+$/.test(s)) return null;
  s = s.replace(/\*\*|__|`/g, "");
  if (s.startsWith("|")) {
    const cells = s.split("|").map((c) => c.trim()).filter(Boolean);
    const at = cells.findIndex((c, i) => i > 0 && /^\d+$/.test(c) && /^(\d+(\s*[-–]\s*\d+)?\s*(s|วิ|วินาที)?|amrap)$/i.test(cells[i + 1] ?? ""));
    // แยกช่องเซตกับช่องครั้ง -> ต่อเป็น 4x8 ให้
    s = at > 0 ? `${cells.slice(0, at).filter((c) => !/^\d+$/.test(c)).join(" ")} ${cells[at]}x${cells[at + 1]} ${cells.slice(at + 2).join(" ")}` : cells.join(" ");
    // หัวตารางไม่ใช่ชื่อวัน
    if (!/\d\s*[x×]\s*(\d|amrap)/i.test(s)) return null;
  }
  return s.replace(/^[#>\s]+/, "").replace(/^\d{1,2}[.)]\s+/, "").trim() || null;
}

function detectDay(line: string): DayKey | null {
  if (line.length > 60) return null; // ประโยคอธิบาย ไม่ใช่หัวข้อวัน
  for (const [re, day] of DAY_PATTERNS) if (re.test(line)) return day;
  return null;
}

function toNum(s: string): number {
  return parseFloat(s.replace(/[,\s]/g, ""));
}

interface LineParse {
  ex: ParsedExercise | null;
  looksLikeExercise: boolean; // มี set×rep แต่ parse ไม่ครบ → เตือน
}

function parseExerciseLine(raw: string): LineParse {
  // normalize ตัวคูณและ bullet
  const line = raw
    .replace(/^[\s\-•*·▪◦]+/, "")
    .replace(/[×✕✖⨯]/g, "x")
    .trim();
  if (!line) return { ex: null, looksLikeExercise: false };

  // รูปแบบหลัก: <ชื่อ> <sets> x <reps|amrap> [หน่วยเวลา] ... [น้ำหนัก]
  // จับ set×rep pattern แรกในบรรทัด
  const setRep =
    /(\d+)\s*(?:sets?|เซต|ชุด|set)?\s*x\s*(amrap|max|สุด|\d+(?:\s*[-–]\s*\d+)?)\s*(s|sec|secs|วิ|วินาที)?/i.exec(line);

  // รูปแบบไทย: <ชื่อ> <sets> เซต <reps> ครั้ง/วิ
  const thai =
    /(\d+)\s*(?:sets?|เซต|ชุด)\s*[×x]?\s*(\d+(?:\s*[-–]\s*\d+)?)\s*(?:reps?|ครั้ง|ที|rep)/i.exec(line);
  const thaiTime = /(\d+)\s*(?:sets?|เซต|ชุด)\D{0,4}(\d+(?:\s*[-–]\s*\d+)?)\s*(?:วิ|วินาที|sec|s)\b/i.exec(line);

  let m = setRep;
  let isTime = !!setRep?.[3];
  let repsRaw = setRep?.[2] ?? "";

  if (!m && thaiTime) {
    m = thaiTime;
    isTime = true;
    repsRaw = thaiTime[2];
  } else if (!m && thai) {
    m = thai;
    repsRaw = thai[2];
  }

  if (!m) {
    // ไม่มี pattern เซต×เรป — อาจเป็นหัวข้อ ไม่ใช่ท่า
    return { ex: null, looksLikeExercise: false };
  }

  const sets = Math.max(1, Math.min(20, parseInt(m[1], 10)));
  let name = line.slice(0, m.index).replace(/[\s:.\-–—]+$/, "").trim();
  // บางคนจดจำนวนก่อนชื่อท่า: "4x8 Bench Press"
  if (!name)
    name = line
      .slice(m.index + m[0].length)
      .replace(/@?\s*\d+(?:\.\d+)?\s*(kg|กก\.?|กิโล|โล|lbs?|ปอนด์|แผ่น|plates?)?\s*$/i, "")
      .replace(/^\s*(reps?|ครั้ง)/i, "")
      .replace(/^[\s:.\-–—]+|[\s:.\-–—]+$/g, "");
  if (!name || name.length < 2) return { ex: null, looksLikeExercise: true };

  // น้ำหนัก: 100kg / 100 กก / @100 / 100 โล
  const wMatch =
    /@\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(kg|กก\.?|กิโล|โล|lbs?|ปอนด์|แผ่น|plates?)/i.exec(line.slice(m.index + m[0].length)) ||
    /@\s*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(kg|กก\.?|กิโล|โล|lbs?|ปอนด์|แผ่น|plates?)/i.exec(line);
  // "7 แผ่น" เป็นน้ำหนักได้เฉพาะเครื่องที่เสียบหมุด ของบาร์หมายถึงใส่แผ่นกี่ใบ ซึ่งไม่รู้ว่าใบละเท่าไหร่
  const plates = /แผ่น|plate/i.test(wMatch?.[3] || ""); // i18n-ok
  const weight = wMatch && (!plates || MACHINE_HINT.test(name)) ? toNum(wMatch[1] || wMatch[2]) : null;

  // ช่วงเรป
  const amrap = /amrap|max|สุด/i.test(repsRaw);
  let rmin: number;
  let rmax: number;
  if (amrap) {
    rmin = 1;
    rmax = 999;
  } else {
    const parts = repsRaw.split(/[-–]/).map((p) => parseInt(p.trim(), 10)).filter((n) => !isNaN(n));
    rmin = parts[0] ?? 8;
    rmax = parts[1] ?? parts[0] ?? 12;
    if (rmax < rmin) [rmin, rmax] = [rmax, rmin];
  }

  // ชนิดท่า
  let type: ExType;
  let unit: string | undefined;
  if (isTime) {
    type = "time";
    unit = t("วิ", "sec");
  } else if (weight != null) {
    type = "weight";
    unit = plates ? "แผ่น" : /lbs?|ปอนด์/i.test(wMatch?.[3] || "") ? "lbs" : "kg"; // i18n-ok
  } else if (amrap || BODYWEIGHT_HINT.test(name)) {
    type = "bodyweight";
  } else {
    type = "weight"; // เดาว่าเป็นท่าเวท ให้ผู้ใช้ใส่น้ำหนักเอง
    unit = "kg";
  }

  const machine = type === "weight" && MACHINE_HINT.test(name);

  return {
    ex: {
      name,
      day: "mon",
      type,
      sets,
      rmin,
      rmax,
      amrap: type === "bodyweight" && amrap ? true : false,
      inc: type === "weight" ? (weight && plates ? 1 : machine ? 5 : 2.5) : undefined,
      // "kg/ข้าง" คือหน่วยที่คนพิมพ์มาในตารางที่วาง ไม่ใช่ข้อความบนจอ — ต้องจับไทยเสมอ
      unit: machine && unit?.includes("ข้าง") ? "kg" : unit, // i18n-ok
      machine: machine || undefined,
      // น้ำหนักที่จดมา = จุดเริ่มของครั้งแรก เดิมอ่านแล้วทิ้ง ทั้งที่หน้าจอบอกว่ารองรับ
      ...(type === "weight" && weight ? { seededTarget: weight, seedNoted: true } : {}),
    },
    looksLikeExercise: true,
  };
}

export function parseProgram(text: string): ParsedProgram {
  const lines = text.split(/\r?\n/).map(cleanLine).filter((l): l is string => l !== null);
  const exercises: ParsedExercise[] = [];
  const dayLabels: Partial<Record<DayKey, string>> = {};
  const warnings: string[] = [];
  let unread = 0;

  const usedDays = new Set<DayKey>();
  const nextFreeDay = (): DayKey => DAYS.find((d) => !usedDays.has(d)) ?? "mon";
  const isHead = (l: string) => {
    const p = parseExerciseLine(l);
    return !p.ex && !p.looksLikeExercise;
  };
  // มีหัวข้อวันชัดๆ อยู่แล้ว = หัวข้ออื่น ("Chest", "วอร์มอัพ") เป็นแค่หัวข้อย่อย ไม่ใช่วันใหม่
  const strongDays = lines.some((l) => isHead(l) && (detectDay(l) !== null || (l.length < 60 && NUMBERED_DAY.test(l))));

  let currentDay: DayKey | null = null;
  let empty = true; // วันปัจจุบันยังไม่มีท่า
  let pending = ""; // หัวข้อที่รอดูว่ามีท่าตามมาไหม — คำเกริ่นของ AI จะได้ไม่กลายเป็นวันฝึก

  for (const line of lines) {
    const { ex, looksLikeExercise } = parseExerciseLine(line);

    if (ex) {
      if (currentDay == null) {
        currentDay = nextFreeDay();
        if (pending) dayLabels[currentDay] = pending;
        pending = "";
      }
      usedDays.add(currentDay);
      empty = false;
      exercises.push({ ...ex, day: currentDay });
      continue;
    }

    // ไม่ใช่ท่า
    if (looksLikeExercise || (HAS_AMOUNT.test(line) && !REST.test(line) && !NUMBERED_DAY.test(line) && line.length < 80)) {
      unread++;
      warnings.push(t(`อ่านบรรทัดนี้ไม่ออก ข้ามไป: "${line.slice(0, 40)}"`, `Couldn't read this line, skipped: "${line.slice(0, 40)}"`));
      continue;
    }

    // ถือเป็นหัวข้อวัน
    const label = line.replace(/[()#:]/g, " ").trim().slice(0, 24);
    const named = detectDay(line);
    if (named) {
      currentDay = named;
      empty = true;
      usedDays.add(named);
      const own = line.replace(DAY_PATTERNS.find(([re]) => re.test(line))![0], "").replace(/^\s*วัน(?=\s|$)/, "").replace(/[():\-–—]/g, " ").trim();
      if (own) dayLabels[named] = own.slice(0, 24);
    } else if (strongDays && !(line.length < 60 && NUMBERED_DAY.test(line))) {
      // "จันทร์" แล้วบรรทัดถัดมา "Push" = ชื่อของวันนั้น
      if (currentDay && empty && !dayLabels[currentDay] && line.length < 30 && !REST.test(line)) dayLabels[currentDay] = label;
      // ชื่อท่าที่ลืมใส่จำนวนหน้าตาเหมือนหัวข้อย่อย แยกไม่ออกก็บอกไว้ก่อน
      else if (currentDay && !empty && line.length < 40 && !REST.test(line) && !SUBHEAD.test(line))
        warnings.push(t(`ข้ามบรรทัด: "${line}"`, `Skipped line: "${line}"`));
    } else if (NUMBERED_DAY.test(line) || BLOCK_HINT.test(line) || line.length < 30) {
      currentDay = null;
      pending = label;
    } else {
      warnings.push(t(`ข้ามบรรทัด: "${line.slice(0, 40)}"`, `Skipped line: "${line.slice(0, 40)}"`));
    }
  }

  return { exercises, dayLabels, warnings, unread };
}
