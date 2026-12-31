// ตารางตามหุ่นที่อยากได้ — สำหรับคนที่ยังไม่มีตาราง เลือกจากภาพในหัวได้โดยไม่ต้องรู้จัก Push/Pull/Legs
//
// ชื่อคนกับตัวละครเป็นแค่ "ภาพเทียบ" ให้นึกออก ไม่ใช่ตารางของเขาและเขาไม่เกี่ยวกับแอป
// จึงใช้ชื่อแนวหุ่นของเราเป็นหัวข้อเสมอ ห้ามใส่รูปหรือโลโก้ของใคร และห้ามเขียนว่าเป็นตารางจริงของเขา
//
// ทุกชุดต้องผ่าน scripts/test-goals.mjs: คะแนนตารางสูงพอ เวลาไม่บาน และกล้ามที่บอกว่าเน้นต้องได้เซตมากกว่าแนวอื่นจริง

import { applyProgram, DAYS, uid } from "./store";
import type { Data, DayKey, Exercise } from "./store";
import type { MuscleKey } from "./muscles";
import { exerciseFromTemplate } from "./analyzer";
import { findTemplate } from "./exerciseDB";
import { t } from "./i18n";

export type Level = "new" | "used";

/** วัน -> [ชื่อวัน, "ชื่อท่าในคลัง เซตxครั้ง"...] · ครั้งเป็น 8, 8-12, 45s หรือ MAX */
type Week = Partial<Record<DayKey, [string, ...string[]]>>;

export interface GoalPlan {
  id: string;
  name: () => string;
  /** คนหรือตัวละครที่หุ่นไปทางเดียวกัน */
  like: string;
  desc: () => string;
  /** กล้ามที่แนวนี้ให้มากกว่าแนวอื่น */
  focus: MuscleKey[];
  week: Record<Level, Week>;
}

export const GOALS: GoalPlan[] = [
  {
    id: "vtaper",
    name: () => t("ไหล่กว้าง เอวเล็ก", "Wide shoulders, small waist"),
    like: "David Laid",
    desc: () => t("เน้นไหล่ข้างกับปีกหลัง ให้ช่วงบนกว้างจนเอวดูเล็กลง", "Side delts and back do the work, so your upper body gets wider and your waist looks smaller."),
    focus: ["side_delts", "back"],
    week: {
      new: {
        mon: ["Full Body 1", "Leg Press 3x10-12", "Incline DB Press 3x8-12", "Lat Pulldown 4x8-12", "Lateral Raise 4x12-15", "Dumbbell Curl 2x10-12", "Plank 3x30s"],
        wed: ["Full Body 2", "Dumbbell RDL 3x8-12", "Overhead Press (DB) 3x8-12", "Seated Cable Row 4x8-12", "Lateral Raise 3x12-15", "Rope Pushdown 3x10-12", "Standing Calf Raise 3x12-15"],
        fri: ["Full Body 3", "Goblet Squat 3x10-12", "Chest Press Machine 3x8-12", "Chest Supported Row 3x8-12", "Lateral Raise 3x12-15", "Seated Leg Curl 3x10-12", "Face Pull 3x12-15", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Push", "Barbell Bench Press 4x5", "Incline DB Press 3x8-10", "Overhead Press 3x6-8", "Cable Lateral Raise 4x12-15", "Rope Pushdown 3x10-12"],
        tue: ["Pull", "Pull-up 4x6-10", "Barbell Row 4x6-8", "Lat Pulldown 3x10-12", "Rear Delt Fly 3x12-15", "Barbell Curl 3x8-10"],
        wed: ["Legs", "Barbell Squat 4x5", "Romanian Deadlift 3x8", "Leg Press 3x10-12", "Seated Leg Curl 3x10-12", "Standing Calf Raise 4x10-12", "Hanging Leg Raise 3xMAX"],
        thu: ["Push 2", "Incline Barbell Press 4x8", "Overhead Press (DB) 3x8-10", "Cable Fly 3x12-15", "Cable Lateral Raise 5x12-15", "Overhead Tricep Extension 3x10-12"],
        sat: ["Pull 2", "Lat Pulldown 4x8-12", "Seated Cable Row 4x8-12", "Straight Arm Pulldown 3x12-15", "Face Pull 3x12-15", "Incline DB Curl 3x10-12", "Hammer Curl 3x10-12"],
        sun: ["Legs 2", "Front Squat 3x8", "Bulgarian Split Squat 3x10", "Leg Extension 3x12-15", "Lying Leg Curl 3x12-15", "Seated Calf Raise 4x12-15", "Cable Crunch 3x12-15"],
      },
    },
  },
  {
    id: "hunter",
    name: () => t("ลีน หลังหนา แรงดึงเยอะ", "Lean with a thick back"),
    like: "Toji Fushiguro",
    desc: () => t("เน้นหลังกับแขนหน้า และแกนกลางที่แข็งแรง ให้ดูคมโดยไม่เทอะทะ", "Back, biceps and a strong core. Sharp rather than bulky."),
    focus: ["back", "biceps", "core"],
    week: {
      new: {
        mon: ["Full Body 1", "Lat Pulldown 4x8-12", "Leg Press 3x10-12", "Dumbbell Bench Press 3x8-12", "Dumbbell Curl 3x10-12", "Lateral Raise 3x12-15", "Hanging Knee Raise 3x8-12"],
        wed: ["Full Body 2", "Dumbbell RDL 3x8-12", "Seated Cable Row 4x8-12", "Overhead Press (DB) 3x8-12", "Hammer Curl 3x10-12", "Standing Calf Raise 3x12-15", "Plank 3x30s"],
        fri: ["Full Body 3", "Goblet Squat 3x10-12", "Dumbbell Row 4x8-12", "Incline DB Press 3x8-12", "Seated Leg Curl 3x10-12", "Rope Pushdown 3x10-12", "Face Pull 3x12-15", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Pull", "Pull-up 4x6-10", "Barbell Row 4x6-8", "Seated Cable Row 3x10-12", "Face Pull 3x12-15", "Barbell Curl 3x8-10", "Hanging Leg Raise 3xMAX"],
        tue: ["Legs", "Barbell Squat 4x5-6", "Romanian Deadlift 3x8", "Leg Press 3x10-12", "Seated Leg Curl 3x10-12", "Standing Calf Raise 4x10-12"],
        thu: ["Push", "Barbell Bench Press 4x6-8", "Overhead Press 3x6-8", "Incline DB Press 3x8-10", "Cable Lateral Raise 4x12-15", "Rope Pushdown 3x10-12", "Ab Wheel Rollout 3x8-12"],
        fri: ["Pull 2", "Lat Pulldown 4x8-12", "T-Bar Row 4x8-10", "Straight Arm Pulldown 3x12-15", "Rear Delt Fly 3x12-15", "Incline DB Curl 3x10-12", "Hammer Curl 3x10-12"],
        sat: ["Legs + Push", "Front Squat 3x8", "Lying Leg Curl 3x10-12", "Dumbbell Bench Press 3x8-12", "Lateral Raise 4x12-15", "Overhead Tricep Extension 3x10-12", "Seated Calf Raise 4x12-15", "Cable Crunch 3x12-15"],
      },
    },
  },
  {
    id: "fighter",
    name: () => t("แน่นทั้งตัวแบบนักสู้", "Dense like a fighter"),
    like: "Baki Hanma",
    desc: () => t("ท่าใช้น้ำหนักตัวกับท่าใหญ่ แรงบีบมือ และหน้าท้อง ให้ใช้แรงได้จริงทั้งตัว", "Bodyweight and big lifts, plus grip and abs, for strength you can use everywhere."),
    focus: ["core", "forearms"],
    week: {
      new: {
        mon: ["Full Body 1", "Goblet Squat 3x10-12", "Push-up 3x8-15", "Lat Pulldown 3x8-12", "Lateral Raise 3x12-15", "Hammer Curl 3x10-12", "Hanging Knee Raise 4x8-12"],
        wed: ["Full Body 2", "Dumbbell RDL 3x8-12", "Overhead Press (DB) 3x8-12", "Seated Cable Row 3x8-12", "Rope Pushdown 3x10-12", "Standing Calf Raise 3x12-15", "Plank 3x40s", "Farmer's Walk 3x30s"],
        fri: ["Full Body 3", "Reverse Lunge 3x10-12", "Dumbbell Bench Press 3x8-12", "Dumbbell Row 3x8-12", "Seated Leg Curl 3x10-12", "Face Pull 3x12-15", "Dead Hang 3x25s", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Upper", "Barbell Bench Press 4x5-6", "Pull-up 4x6-10", "Overhead Press 3x6-8", "Barbell Row 3x8", "Lateral Raise 4x12-15", "Farmer's Walk 3x40s"],
        tue: ["Lower", "Barbell Squat 4x5-6", "Romanian Deadlift 3x8", "Walking Lunge 3x10-12", "Seated Leg Curl 3x10-12", "Standing Calf Raise 4x10-15", "Hanging Leg Raise 4xMAX"],
        thu: ["Upper 2", "Dip 4x8-12", "Chin-up 4x6-10", "Incline DB Press 3x8-12", "Dumbbell Row 3x10-12", "Lateral Raise 4x12-15", "Face Pull 4x12-15", "Dead Hang 3x40s"],
        fri: ["Lower 2", "Front Squat 4x6-8", "Barbell Hip Thrust 3x8-10", "Lying Leg Curl 3x10-12", "Seated Calf Raise 4x12-15", "Ab Wheel Rollout 4x8-12", "Russian Twist 3x15-20"],
      },
    },
  },
  {
    id: "classic",
    name: () => t("คลาสสิก สมส่วนทั้งตัว", "Classic, balanced all over"),
    like: "Chris Bumstead",
    desc: () => t("ให้ต้นขาเด่นพอกับช่วงบน ไม่มีส่วนไหนตามหลัง", "Legs that match your upper body, with nothing left behind."),
    focus: ["quads", "hamstrings"],
    week: {
      new: {
        mon: ["Full Body 1", "Leg Press 4x10-12", "Dumbbell Bench Press 3x8-12", "Lat Pulldown 3x8-12", "Seated Leg Curl 3x10-12", "Lateral Raise 3x12-15", "Plank 3x30s"],
        wed: ["Full Body 2", "Dumbbell RDL 4x8-12", "Leg Extension 3x12-15", "Overhead Press (DB) 3x8-12", "Seated Cable Row 3x8-12", "Dumbbell Curl 3x10-12", "Standing Calf Raise 3x12-15"],
        fri: ["Full Body 3", "Goblet Squat 4x10-12", "Incline DB Press 3x8-12", "Chest Supported Row 3x8-12", "Lying Leg Curl 3x10-12", "Rope Pushdown 3x10-12", "Face Pull 3x12-15", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Upper", "Barbell Bench Press 4x6-8", "Barbell Row 4x6-8", "Overhead Press (DB) 3x8-10", "Lat Pulldown 3x10-12", "Barbell Curl 3x8-10", "Rope Pushdown 3x10-12"],
        tue: ["Legs", "Barbell Squat 4x6-8", "Romanian Deadlift 4x8", "Leg Press 3x10-12", "Seated Leg Curl 3x10-12", "Standing Calf Raise 4x10-12", "Hanging Leg Raise 3xMAX"],
        thu: ["Push", "Incline Barbell Press 4x6-8", "Shoulder Press Machine 3x8-12", "Cable Fly 3x12-15", "Cable Lateral Raise 4x12-15", "Overhead Tricep Extension 3x10-12"],
        fri: ["Pull", "Pull-up 4x6-10", "Seated Cable Row 4x8-12", "Face Pull 3x12-15", "Rear Delt Fly 3x12-15", "Incline DB Curl 3x10-12", "Lateral Raise 3x12-15"],
        sat: ["Legs 2", "Hack Squat 4x8-10", "Bulgarian Split Squat 3x10", "Leg Extension 3x12-15", "Lying Leg Curl 4x10-12", "Seated Calf Raise 4x12-15", "Cable Crunch 3x12-15"],
      },
    },
  },
  {
    id: "golden",
    name: () => t("อกหนา แขนใหญ่", "Big chest, big arms"),
    like: "Arnold Schwarzenegger",
    desc: () => t("เน้นอกกับแขนทั้งหน้าและหลัง แต่ยังฝึกหลังกับขาครบเพื่อไม่ให้ไหล่ห่อ", "Chest and arms first, with enough back and legs to keep your shoulders healthy."),
    focus: ["chest", "biceps", "triceps"],
    week: {
      new: {
        mon: ["Full Body 1", "Dumbbell Bench Press 4x8-12", "Lat Pulldown 3x8-12", "Leg Press 3x10-12", "Dumbbell Curl 3x10-12", "Rope Pushdown 3x10-12", "Plank 3x30s"],
        wed: ["Full Body 2", "Incline DB Press 4x8-12", "Dumbbell RDL 3x8-12", "Seated Cable Row 3x8-12", "Lateral Raise 3x12-15", "Hammer Curl 3x10-12", "Standing Calf Raise 3x12-15"],
        fri: ["Full Body 3", "Goblet Squat 3x10-12", "Chest Press Machine 3x8-12", "Chest Supported Row 3x8-12", "Seated Leg Curl 3x10-12", "Overhead Tricep Extension 3x10-12", "Face Pull 3x12-15", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Chest + Back", "Barbell Bench Press 4x6-8", "Barbell Row 4x6-8", "Incline DB Press 3x8-10", "Chest Supported Row 4x8-12", "Cable Fly 3x12-15"],
        tue: ["Legs", "Barbell Squat 4x6-8", "Romanian Deadlift 3x8", "Leg Press 3x10-12", "Seated Leg Curl 3x10-12", "Standing Calf Raise 4x10-12", "Hanging Leg Raise 3xMAX"],
        thu: ["Shoulders + Arms", "Overhead Press 3x6-8", "Barbell Curl 4x8-10", "Skull Crusher 4x8-10", "Cable Lateral Raise 4x12-15", "Rear Delt Fly 3x12-15", "Incline DB Curl 3x10-12"],
        fri: ["Chest + Back 2", "Incline Barbell Press 4x6-8", "Pull-up 4x6-10", "Dumbbell Bench Press 3x8-12", "Seated Cable Row 4x10-12", "Pec Deck 3x12-15"],
        sat: ["Legs + Arms", "Front Squat 3x8", "Lying Leg Curl 3x10-12", "Seated Calf Raise 4x12-15", "Lateral Raise 4x12-15", "Hammer Curl 4x10-12", "Overhead Tricep Extension 4x10-12", "Cable Crunch 3x12-15"],
      },
    },
  },
  {
    id: "lean",
    name: () => t("เบา คล่อง หน้าท้องชัด", "Light, quick, defined abs"),
    like: "Bruce Lee",
    desc: () => t("เซตไม่เยอะ จบไว เน้นแกนกลาง หน้าท้องจะชัดได้ต้องคุมอาหารไปด้วย", "Short sessions built around your core. Visible abs also depend on what you eat."),
    focus: ["core"],
    week: {
      new: {
        mon: ["Full Body 1", "Goblet Squat 3x10-12", "Push-up 3x8-15", "Lat Pulldown 3x8-12", "Lateral Raise 3x12-15", "Hanging Knee Raise 3x8-12", "Plank 3x40s"],
        wed: ["Full Body 2", "Dumbbell RDL 3x8-12", "Overhead Press (DB) 3x8-12", "Seated Cable Row 3x8-12", "Dumbbell Curl 3x10-12", "Standing Calf Raise 3x12-15", "Cable Crunch 3x12-15"],
        fri: ["Full Body 3", "Reverse Lunge 3x10-12", "Dumbbell Bench Press 3x8-12", "Dumbbell Row 3x8-12", "Seated Leg Curl 3x10-12", "Face Pull 3x12-15", "Rope Pushdown 3x10-12", "Lying Leg Raise 3x10-15"],
      },
      used: {
        mon: ["Upper", "Barbell Bench Press 3x6-8", "Pull-up 4x6-10", "Overhead Press 3x6-8", "Seated Cable Row 4x8-12", "Lateral Raise 4x12-15", "Hanging Leg Raise 4xMAX"],
        tue: ["Lower", "Barbell Squat 4x5-6", "Romanian Deadlift 3x8", "Seated Leg Curl 3x10-12", "Standing Calf Raise 4x12-15", "Cable Crunch 3x12-15", "Pallof Press 3x10-12"],
        thu: ["Upper 2", "Dip 4x8-12", "Chin-up 4x6-10", "Incline DB Press 3x8-12", "Lateral Raise 4x12-15", "Dumbbell Row 3x10-12", "Face Pull 4x12-15", "Overhead Tricep Extension 3x10-12"],
        fri: ["Lower 2", "Front Squat 3x8", "Bulgarian Split Squat 3x10", "Lying Leg Curl 4x10-12", "Seated Calf Raise 4x12-15", "Ab Wheel Rollout 4x8-12", "Bicycle Crunch 3x15-20"],
      },
    },
  },
  {
    id: "legs",
    name: () => t("ขากับก้นแข็งแรง", "Strong legs and glutes"),
    like: "Lara Croft",
    desc: () => t("เน้นก้น ต้นขา และหลังขา ช่วงบนฝึกพอให้กระชับและได้สัดส่วน", "Glutes, quads and hamstrings lead. Upper body gets enough to stay toned and balanced."),
    focus: ["glutes", "hamstrings"],
    week: {
      new: {
        mon: ["Full Body 1", "Dumbbell Hip Thrust 4x10-12", "Goblet Squat 3x10-12", "Lat Pulldown 3x8-12", "Dumbbell Bench Press 3x8-12", "Seated Leg Curl 3x10-12", "Lateral Raise 3x12-15", "Plank 3x30s"],
        wed: ["Full Body 2", "Dumbbell RDL 4x8-12", "Reverse Lunge 3x10-12", "Seated Cable Row 3x8-12", "Overhead Press (DB) 3x8-12", "Hammer Curl 3x10-12", "Standing Calf Raise 3x12-15"],
        fri: ["Full Body 3", "Leg Press 3x10-12", "Incline DB Press 3x8-12", "Dumbbell Row 3x8-12", "Glute Bridge 3x12-15", "Rope Pushdown 3x10-12", "Face Pull 3x12-15", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Lower", "Barbell Hip Thrust 4x8-10", "Barbell Squat 4x6-8", "Seated Leg Curl 4x10-12", "Hip Abduction Machine 3x15-20", "Standing Calf Raise 4x10-12", "Cable Crunch 3x12-15"],
        tue: ["Upper", "Dumbbell Bench Press 4x8-10", "Lat Pulldown 4x8-12", "Overhead Press (DB) 3x8-10", "Seated Cable Row 3x8-12", "Lateral Raise 4x12-15", "Dumbbell Curl 3x10-12"],
        thu: ["Lower 2", "Romanian Deadlift 4x8", "Bulgarian Split Squat 3x10", "Leg Press 3x10-12", "Lying Leg Curl 3x10-12", "Cable Kickback 3x12-15", "Seated Calf Raise 4x12-15"],
        fri: ["Upper 2", "Incline DB Press 4x8-12", "Dumbbell Row 4x8-12", "Pec Deck 3x12-15", "Lateral Raise 4x12-15", "Face Pull 3x12-15", "Rope Pushdown 4x10-12", "Hanging Knee Raise 3x10-15"],
      },
    },
  },
  {
    id: "power",
    name: () => t("ตัวใหญ่ แรงเยอะ", "Big and strong"),
    like: "Guts (Berserk)",
    desc: () => t("ยกบาร์หนัก ครั้งน้อย ให้สควอท เบนช์ และเดดลิฟต์ขึ้นไปเรื่อยๆ", "Heavy barbell work at low reps, to keep your squat, bench and deadlift climbing."),
    focus: ["quads", "back"],
    week: {
      new: {
        mon: ["Full Body 1", "Barbell Squat 3x6-8", "Barbell Bench Press 3x6-8", "Lat Pulldown 4x8-10", "Lateral Raise 3x12-15", "Dumbbell Curl 3x10-12", "Plank 3x30s"],
        wed: ["Full Body 2", "Romanian Deadlift 3x6-8", "Overhead Press 3x6-8", "Seated Cable Row 4x8-10", "Leg Extension 3x10-12", "Rope Pushdown 3x10-12", "Standing Calf Raise 3x10-15"],
        fri: ["Full Body 3", "Leg Press 4x8-10", "Incline DB Press 3x8-10", "Barbell Row 3x6-8", "Seated Leg Curl 3x10-12", "Face Pull 3x12-15", "Cable Crunch 3x12-15"],
      },
      used: {
        mon: ["Squat", "Barbell Squat 5x5", "Leg Press 4x8-10", "Seated Leg Curl 4x10-12", "Standing Calf Raise 4x10-12", "Hanging Leg Raise 3xMAX"],
        tue: ["Bench", "Barbell Bench Press 5x5", "Barbell Row 4x6", "Incline DB Press 3x8-10", "Lat Pulldown 4x8-10", "Cable Lateral Raise 4x12-15", "Rope Pushdown 3x10-12"],
        thu: ["Deadlift", "Deadlift 4x4-5", "Front Squat 3x6-8", "Chest Supported Row 3x8-10", "Lying Leg Curl 3x10-12", "Seated Calf Raise 4x12-15", "Cable Crunch 3x12-15"],
        fri: ["Press", "Overhead Press 5x5", "Close Grip Bench Press 4x6-8", "Lat Pulldown 4x8-10", "Lateral Raise 4x12-15", "Face Pull 4x12-15", "Barbell Curl 3x8-10"],
      },
    },
  },
];

type Draft = Omit<Exercise, "id" | "order">;

/** แปลงเป็นท่าจริง หน่วยกับสเต็ปน้ำหนักมาจากคลัง · ชื่อท่าผิดต้องพังตอนเทสต์ ไม่ใช่ทิ้งท่าเงียบๆ */
export function goalExercises(goal: GoalPlan, level: Level): Draft[] {
  return DAYS.flatMap((day) =>
    (goal.week[level][day]?.slice(1) ?? []).map((line) => {
      const m = line.match(/^(.+) (\d+)x(?:(\d+)(?:-(\d+))?(s)?|(MAX))$/);
      const tpl = m && findTemplate(m[1]);
      if (!m || !tpl || tpl.name !== m[1]) throw new Error(`goals: ${line}`);
      const { id: _id, order: _order, ...ex } = exerciseFromTemplate(tpl, day, 0, "");
      const amrap = !!m[6];
      return { ...ex, sets: +m[2], rmin: amrap ? 1 : +m[3], rmax: amrap ? 999 : +(m[4] ?? m[3]), amrap };
    }),
  );
}

export const goalDays = (goal: GoalPlan, level: Level): DayKey[] => DAYS.filter((d) => goal.week[level][d]);
export const goalLabels = (goal: GoalPlan, level: Level): Partial<Record<DayKey, string>> =>
  Object.fromEntries(goalDays(goal, level).map((d) => [d, goal.week[level][d]![0]]));

/**
 * ใช้ตาราง — ของเดิมเก็บเข้า "ตารางที่เก็บไว้" ให้ก่อนเสมอ
 * คนที่กดเล่นเพราะอยากดูต้องกลับไปตารางเดิมได้ ประวัติตามชื่อท่าอยู่แล้ว (applyProgram)
 */
export function applyGoal(d: Data, goal: GoalPlan, level: Level, savedName: string) {
  // เลือก "เพิ่งเริ่ม" คือบอกระดับตัวเองแล้ว ไม่ตั้งให้ตามแล้วหน้าคะแนนจะเร่งให้มือใหม่เพิ่มเซตทันที
  if (level === "new") (d.profile ??= {}).experience = "beginner";
  else if (d.profile?.experience === "beginner") d.profile.experience = "intermediate";
  if (d.exercises.length)
    (d.savedPrograms ??= []).push({ id: uid(), name: savedName, savedAt: new Date().toISOString(), exercises: structuredClone(d.exercises), dayLabels: structuredClone(d.dayLabels) });
  applyProgram(d, goalExercises(goal, level));
  delete d.loop; // ตารางนี้วางตามวันในสัปดาห์ ถ้ายังวนเป็นรอบสั้นอยู่ วันท้ายๆ จะไม่ขึ้นจอ
  const labels = goalLabels(goal, level);
  for (const day of DAYS) d.dayLabels[day] = labels[day] ?? "";
}
