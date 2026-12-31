import { createContext, useContext } from "react";
import type { MutableRefObject } from "react";
import type { Data } from "./lib/store";
import type { RestTimerHandle } from "./components/RestTimer";
import type { Cloud } from "./lib/useCloud";
import type { SystemNoticeData } from "./components/SystemNotice";

/** settings ไม่ได้อยู่บนแถบล่าง เปิดจากปุ่มบนหัวแอป */
export type TabId = "today" | "program" | "analyze" | "friends" | "settings";
/** หน้าย่อย: ตาราง = plan/library · วิเคราะห์ = results/score/history */
export type Seg = "plan" | "library" | "results" | "score" | "history";

export interface AppCtx {
  data: Data;
  update: (fn: (draft: Data) => void) => void;
  toast: (msg: string, glow?: boolean) => void;
  /** หน้าต่างระบบเต็มจอ — ใช้เฉพาะเหตุการณ์ใหญ่ (PR / เล่นครบวัน) ไม่ใช่แทน toast ทั่วไป */
  notice: (n: SystemNoticeData) => void;
  rest: MutableRefObject<RestTimerHandle | null>;
  goTab: (tab: TabId, seg?: Seg) => void;
  /** เปิดแผ่นวิธีทำท่า — รับชื่อท่าอะไรก็ได้ รวมถึงท่าที่ผู้ใช้ตั้งเอง */
  guide: (exerciseName: string) => void;
  /** เปิดหน้าสอนใช้อีกครั้ง */
  tour: () => void;
  cloud: Cloud;
}

export const AppContext = createContext<AppCtx | null>(null);

export const useApp = () => useContext(AppContext)!;
