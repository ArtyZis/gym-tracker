import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { AppContext } from "./AppContext";
import type { Seg, TabId } from "./AppContext";
import { useCloud } from "./lib/useCloud";
import { clearOffer } from "./lib/cloud";
import { cloudReady } from "./lib/cloudConfig";
import type { Data } from "./lib/store";
import { createDefault, noteNewDays, store } from "./lib/store";
import { setLang, t } from "./lib/i18n";
import { takeInviteFromUrl } from "./lib/invite";
import { appTitle } from "./lib/edition";
import { playFlutter, setSoundEnabled } from "./lib/sound";
import { resolveAccent } from "./lib/accent";
import { readProgramFromUrl } from "./lib/programLink";
import Intro from "./components/Intro";
import Tour from "./components/Tour";
import ProgramTools from "./components/ProgramTools";
import type { Tool } from "./components/ProgramTools";
import Splash from "./components/Splash";
import { openingFor } from "./lib/opening";
import IncomingProgram from "./components/IncomingProgram";
import TodayView from "./components/TodayView";
import ProgramTab from "./components/ProgramTab";
import FriendsView from "./components/FriendsView";
import ExerciseGuide from "./components/ExerciseGuide";
import AnalyzeTab from "./components/AnalyzeTab";
import SettingsView from "./components/SettingsView";
import { Icon } from "./components/ui";
import { Beetle, Wordmark } from "./components/Brand";
import RestTimer from "./components/RestTimer";
import SystemNotice from "./components/SystemNotice";
import type { SystemNoticeData } from "./components/SystemNotice";
import type { RestTimerHandle } from "./components/RestTimer";

// label เป็นฟังก์ชันเพราะต้องอ่านภาษา ณ ตอน render ไม่ใช่ตอนโหลดโมดูล
const TABS: { id: TabId; label: () => string; icon: ReactNode }[] = [
  { id: "today", label: () => t("วันนี้", "Today"), icon: <path d="M3 10.5 12 3l9 7.5M5 9.5V20h14V9.5" /> },
  {
    id: "program",
    label: () => t("ตาราง", "Program"),
    icon: (
      <>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M8 2v4M16 2v4M3 10h18" />
      </>
    ),
  },
  {
    id: "analyze",
    label: () => t("วิเคราะห์", "Analyze"),
    icon: (
      <>
        <path d="M3 17l5-5 4 4 8-8" />
        <path d="M15 8h5v5" />
      </>
    ),
  },
  {
    id: "friends",
    label: () => t("เพื่อน", "Friends"),
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c.6-3.8 3-6 6.5-6s5.9 2.2 6.5 6" />
        <path d="M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.4c1.9.8 3.100 2.700 3.5 5.600" />
      </>
    ),
  },
];

interface Toast {
  msg: string;
  glow: boolean;
}

export default function App() {
  const [data, setData] = useState<Data>(() => store.load() ?? createDefault());
  // เปิดมาจากลิงก์ชวน = พาไปแท็บเพื่อนเลย ชื่อคนชวนกรอกรออยู่แล้ว
  const [tab, setTab] = useState<TabId>(() => (takeInviteFromUrl() && cloudReady ? "friends" : "today"));
  const [seg, setSeg] = useState<Seg | undefined>(undefined);
  const [opening, setOpening] = useState(() => openingFor(data));
  const [teaching, setTeaching] = useState(false);
  const [tool, setTool] = useState<Tool | null>(null);
  const [wiggle, setWiggle] = useState(false);
  const [guideFor, setGuideFor] = useState<string | null>(null);
  const [toastState, setToastState] = useState<Toast | null>(null);
  const [noticeState, setNoticeState] = useState<SystemNoticeData | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const rest = useRef<RestTimerHandle | null>(null);
  const storageOk = useMemo(() => store.works(), []);
  // เปิดแอปมาจากลิงก์โปรแกรมของโค้ช — อ่านครั้งเดียวตอน mount
  const [incoming, setIncoming] = useState<{ code: string; note?: string | null; fromTeam?: boolean } | null>(() => {
    const code = readProgramFromUrl();
    return code ? { code } : null;
  });

  // ตั้งภาษาให้โมดูล i18n ก่อนลูกทุกตัว render — ตั้งใจทำใน render body ไม่ใช่ useEffect
  //
  // useEffect ทำงาน "หลัง" ลูก render เสร็จ ถ้ารอ effect เฟรมแรกหลังสลับภาษาจะยังเป็น
  // ภาษาเก่าแล้วค่อยกระพริบเปลี่ยน การเซ็ตตัวแปรค่าเดิมซ้ำๆ ไม่มีผลข้างเคียง (idempotent)
  // จึงปลอดภัยที่จะทำตรงนี้
  setLang(data.settings.lang ?? "th");

  useEffect(() => {
    store.save(data);
  }, [data]);

  // บอกเบราว์เซอร์/screen reader ว่าหน้านี้ภาษาอะไร — มีผลกับการตัดคำและการอ่านออกเสียง
  // ตั้งชื่อแท็บซ้ำด้วย เพราะ main.tsx ตั้งไปตอนที่ยังไม่รู้ภาษาที่ผู้ใช้เลือก
  useEffect(() => {
    document.documentElement.lang = data.settings.lang ?? "th";
    document.title = appTitle();
  }, [data.settings.lang]);

  // เปิด/ปิดเสียงตามการตั้งค่า (undefined = เปิด)
  useEffect(() => {
    setSoundEnabled(data.settings.soundEnabled !== false);
  }, [data.settings.soundEnabled]);

  // สีธีม (accent) — set ลง --acc ที่ root, undefined = สีแบรนด์
  useEffect(() => {
    document.documentElement.style.setProperty("--acc", resolveAccent(data.settings.accent));
  }, [data.settings.accent]);

  const update = useCallback((fn: (draft: Data) => void) => {
    setData((cur) => {
      const next = structuredClone(cur);
      fn(next);
      noteNewDays(cur, next);
      return next;
    });
  }, []);

  const toast = useCallback((msg: string, glow = false) => {
    setToastState({ msg, glow });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastState(null), glow ? 2600 : 1900);
  }, []);

  const notice = useCallback((n: SystemNoticeData) => setNoticeState(n), []);

  const cloud = useCloud(data, setData);

  // ผู้ดูแลส่งตารางที่ปรับให้มา — โผล่ให้ดูก่อนเหมือนลิงก์จากโค้ช ไม่เปลี่ยนให้เอง
  const offer = cloud.profile?.offer;
  const answered = useRef<string | null>(null);
  useEffect(() => {
    if (offer && offer !== answered.current) setIncoming((cur) => cur ?? { code: offer, note: cloud.profile?.offer_note, fromTeam: true });
  }, [offer]);

  const openTour = useCallback(() => setTeaching(true), []);

  const goTab = useCallback((next: TabId, nextSeg?: Seg) => {
    setTab(next);
    setSeg(nextSeg);
    window.scrollTo({ top: 0 });
  }, []);

  const tabs = TABS.filter((tb) => tb.id !== "friends" || cloudReady);
  const at = tabs.findIndex((tb) => tb.id === tab);

  return (
    <AppContext.Provider value={{ data, update, toast, notice, rest, goTab, guide: setGuideFor, tour: openTour, cloud }}>
      <div className="mx-auto max-w-[520px] flex flex-col relative" style={{ minHeight: "100dvh" }}>
        <header className="px-4 pb-3 flex items-center gap-2" style={{ paddingTop: "calc(16px + env(safe-area-inset-top))" }}>
          {/* แตะด้วงแล้วกางปีก — ไม่มีหน้าที่อะไร มีไว้ให้คนเจอเอง */}
          <button
            className="min-w-0 flex-1 flex items-center gap-2.5 text-left"
            aria-label="DYNAST"
            onClick={() => {
              setWiggle(true);
              playFlutter();
              window.setTimeout(() => setWiggle(false), 1100);
            }}
          >
            <Beetle size={36} pose={wiggle ? "fly" : undefined} />
            <Wordmark height={19} />
          </button>
          {/* สลับภาษาอยู่บนหัวแอป — คนที่อ่านไทยไม่ออกหาปุ่มที่ซ่อนในหน้าตั้งค่าไม่เจอ
              ป้ายเขียนด้วยภาษาปลายทาง กดครั้งเดียวจบ */}
          <button
            onClick={() =>
              update((d) => {
                d.settings.lang = (d.settings.lang ?? "th") === "th" ? "en" : "th";
              })
            }
            className="h-10 px-3 text-[13px] font-semibold shrink-0"
            style={{ color: "var(--mut)" }}
            aria-label={t("Switch to English", "เปลี่ยนเป็นภาษาไทย")} // i18n-ok
          >
            {t("EN", "ไทย")} {/* i18n-ok — ปุ่มภาษาเขียนด้วยภาษาที่จะเปลี่ยนไป */}
          </button>
          <button
            onClick={() => goTab(tab === "settings" ? "today" : "settings")}
            className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center"
            style={tab === "settings" ? { background: "var(--acc)", color: "var(--on-acc)" } : { background: "var(--plate)", color: "var(--ink)" }}
            aria-label={t("ตั้งค่า", "Settings")}
            aria-pressed={tab === "settings"}
          >
            <Icon name={tab === "settings" ? "close" : "gear"} size={tab === "settings" ? 14 : 18} />
          </button>
        </header>

        {!storageOk && (
          <div
            className="mx-4 mb-2 px-4 py-2.5 rounded-xl text-[12px] leading-relaxed"
            style={{ background: "color-mix(in srgb, var(--bad) 12%, transparent)", border: "1px solid color-mix(in srgb, var(--bad) 38%, transparent)", color: "var(--ink)" }}
          >
            {t(
              "เบราว์เซอร์นี้เก็บข้อมูลไม่ได้ (อาจอยู่ในโหมดส่วนตัว) — ข้อมูลจะหายเมื่อปิดหน้า",
              "This browser can't save data (private mode?) — everything is lost when you close the tab",
            )}
          </div>
        )}

        <main className="flex-1 px-4 pb-[118px]">
          {tab === "today" && <TodayView />}
          {tab === "program" && <ProgramTab seg={seg === "library" ? seg : "plan"} onSeg={setSeg} />}
          {tab === "analyze" && <AnalyzeTab seg={seg === "score" || seg === "history" ? seg : "results"} onSeg={setSeg} />}
          {tab === "friends" && <FriendsView />}
          {tab === "settings" && <SettingsView />}
        </main>

        <RestTimer ref={rest} mini={tab !== "today"} />

        <SystemNotice notice={noticeState} onClose={() => setNoticeState(null)} />

        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-[520px] z-30 px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
          <div className="relative flex p-1.5 rounded-[24px]" style={{ background: "var(--plate-hi)", boxShadow: "0 12px 30px -8px #000c" }}>
            {/* ก้อนสีวิ่งไปหาแท็บที่กด · อยู่หน้าตั้งค่า = ไม่มีแท็บไหนเลือกอยู่ */}
            <span
              aria-hidden
              className="absolute top-1.5 bottom-1.5 left-1.5 rounded-[18px]"
              style={{
                width: `calc((100% - 12px) / ${tabs.length})`,
                transform: `translateX(${Math.max(0, at) * 100}%) scale(${at < 0 ? 0 : 1})`,
                background: "var(--acc)",
                transition: "transform .36s cubic-bezier(.3,1.35,.5,1)",
              }}
            />
            {tabs.map((tb) => {
              const on = tab === tb.id;
              return (
                <button key={tb.id} onClick={() => goTab(tb.id)} aria-current={on ? "page" : undefined} className="relative flex-1 flex flex-col items-center gap-1 py-2" style={{ color: on ? "var(--on-acc)" : "var(--mut)", transition: "color .2s" }}>
                  <svg viewBox="0 0 24 24" className="w-[22px] h-[22px]" fill="none" stroke="currentColor" strokeWidth={on ? 2.2 : 1.7} strokeLinecap="round" strokeLinejoin="round" style={{ transform: on ? "translateY(-1px) scale(1.06)" : "none", transition: "transform .3s cubic-bezier(.3,1.8,.5,1)" }}>
                    {tb.icon}
                  </svg>
                  <span className="text-[11.5px] font-semibold">{tb.id === "friends" && cloud.profile?.admin ? t("ผู้ดูแล", "Admin") : tb.label()}</span>
                </button>
              );
            })}
          </div>
        </nav>

        {guideFor && <ExerciseGuide name={guideFor} onClose={() => setGuideFor(null)} />}

        {incoming && (
          <IncomingProgram
            {...incoming}
            onClose={() => {
              if (incoming.fromTeam) {
                answered.current = incoming.code;
                clearOffer().catch(() => {}); // ส่งไม่ถึงก็แค่ถามใหม่ครั้งหน้า
              }
              setIncoming(null);
            }}
          />
        )}

        {teaching && (
          <Tour
            onClose={() => {
              setTeaching(false);
              goTab("today");
            }}
            onProgram={(open) => {
              setTeaching(false);
              goTab("today");
              setTool(open);
            }}
          />
        )}
        {tool && <ProgramTools open={tool} onClose={() => setTool(null)} />}

        {opening === "intro" && <Intro
            onDone={(teach) => {
              setOpening(null);
              setTeaching(teach);
            }}
          />}
        {opening === "splash" && <Splash onDone={() => setOpening(null)} />}

        {toastState && (
          <div
            className="fixed left-0 right-0 z-50 flex justify-center px-4 pointer-events-none"
            style={{ bottom: "calc(150px + env(safe-area-inset-bottom))" }}
          >
            <div
              className="px-5 py-2.5 rounded-full font-semibold text-[13.5px] text-center fade"
              style={{
                background: toastState.glow ? "var(--acc)" : "var(--ink)",
                color: toastState.glow ? "var(--on-acc)" : "var(--bg0)",
                maxWidth: "100%",
              }}
            >
              {toastState.msg}
            </div>
          </div>
        )}
      </div>
    </AppContext.Provider>
  );
}
