// ตั้งค่า — ของที่ตั้งครั้งเดียวแล้วลืม เปิดจากปุ่มบนหัวแอป
//
// ของที่ใช้จัดตารางอยู่ในแท็บตารางตรงที่ใช้มัน ไม่ได้อยู่ที่นี่
// ก่อนเพิ่มแถวใหม่ให้ถามก่อนว่าเลือกค่าที่ดีให้เลยได้ไหม หน้านี้เคยยาวเกือบพันบรรทัด

import { playExerciseDone, setSoundEnabled } from "../lib/sound";
import { useMemo, useState } from "react";
import { useApp } from "../AppContext";
import { createEmpty } from "../lib/store";
import { ACCENTS, accentUnlocked, resolveAccent } from "../lib/accent";
import { computeStreak } from "../lib/streak";
import { daysText, t } from "../lib/i18n";
import { cloudReady } from "../lib/cloudConfig";
import { Beetle } from "./Brand";
import FeedbackSheet from "./FeedbackSheet";
import { InstallCard } from "./InstallPrompt";
import ShareAppCard from "./ShareAppCard";
import UpgradeCard from "./UpgradeCard";
import { Kicker, ToggleRow } from "./ui";

export default function SettingsView() {
  const { data, update, toast, tour } = useApp();
  const s = data.settings;
  const [writing, setWriting] = useState(false);
  return (
    <div className="rise">
      <UpgradeCard />

      <div className="glass">
        <Kicker>{t("ระหว่างฝึก", "While you train")}</Kicker>
        <ToggleRow
          label={t("จับเวลาพักให้เอง", "Start rest for me")}
          desc={t("ติ๊กเซตแล้วเริ่มนับทันที", "The timer runs as soon as you tick a set")}
          on={s.autoRest}
          onToggle={() => update((d) => void (d.settings.autoRest = !d.settings.autoRest))}
        />
        <ToggleRow
          label={t("เสียง", "Sounds")}
          desc={t("ปิดแล้วเหลือแค่เสียงเตือนพักครบ", "When off, only the rest alert still plays")}
          on={s.soundEnabled !== false}
          onToggle={() => {
            const on = s.soundEnabled === false;
            update((d) => void (d.settings.soundEnabled = on));
            // เปิดแล้วให้ได้ยินเลยว่าเสียงเป็นแบบไหน ดังแค่ไหน
            setSoundEnabled(on);
            playExerciseDone();
          }}
        />
        <ToggleRow
          label={t("ฉันเล่นจนหมดแรงทุกเซต", "I take every set to failure")}
          desc={t("เซตท้ายๆ ครั้งตกถือเป็นเรื่องปกติ จะไม่สั่งให้ลดน้ำหนัก", "Later sets dropping off is expected and won't lower your weights")}
          on={s.toFailure === true}
          onToggle={() => update((d) => void (d.settings.toFailure = d.settings.toFailure ? undefined : true))}
        />
      </div>

      <div className="glass">
        <LinkRow label={t("สอนใช้แอป", "How it works")} desc={t("ติ๊กเซต เพิ่มน้ำหนัก และเอาตารางของคุณเข้าแอป", "Ticking sets, adding weight and bringing in your program")} onClick={tour} />
        {cloudReady && <LinkRow label={t("บอกปัญหาหรือสิ่งที่อยากได้", "Report a problem or suggest something")} desc={t("ส่งถึงทีม DYNAST โดยตรง ไม่ต้องมีบัญชี", "Goes straight to the DYNAST team. No account needed.")} onClick={() => setWriting(true)} />}
      </div>
      {writing && <FeedbackSheet onClose={() => setWriting(false)} />}

      <AppearanceCard />

      <ShareAppCard />

      <InstallCard />

      <div className="glass">
        <Kicker>{t("เริ่มใหม่หมด", "Start over")}</Kicker>
        <p className="text-[13px] mb-3" style={{ color: "var(--mut)" }}>
          {t("ล้างท่าและประวัติทั้งหมด ตารางที่เก็บไว้ยังอยู่", "Clears every exercise and log. Saved programs stay.")}
        </p>
        <button
          className="btn-danger w-full !text-[13px]"
          onClick={() => {
            if (
              confirm(
                t(
                  "ลบทุกอย่างให้ว่างเปล่า? ท่าและประวัติการฝึกทั้งหมดจะหาย (กู้ไม่ได้)",
                  "Wipe everything? Every exercise and all training history will be gone — this cannot be undone.",
                ),
              )
            ) {
              update((d) => Object.assign(d, createEmpty()));
              toast(t("ล้างข้อมูลหมดแล้ว", "Everything cleared"));
            }
          }}
        >
          {t("ลบทั้งหมด", "Clear everything")}
        </button>
      </div>

      {/* เวอร์ชันที่กำลังใช้อยู่ — PWA อาจค้างเวอร์ชันเก่าไว้โดยผู้ใช้ไม่รู้ตัว
          มีตัวเลขให้ดูจะได้ตรวจได้ว่าที่เห็นตรงกับที่เพิ่ง deploy ไปไหม */}
      <p className="text-center font-mono2 text-[12px] pt-2" style={{ color: "var(--dim)" }}>
        DYNAST v{__APP_VERSION__} · build {__BUILD_DATE__}
      </p>
    </div>
  );
}

const LinkRow = ({ label, desc, onClick }: { label: string; desc: string; onClick: () => void }) => (
  <button className="hairline first:border-0 w-full flex items-center gap-3 text-left py-3 first:pt-0" onClick={onClick}>
    <span className="flex-1 min-w-0">
      <b className="block text-[15px] font-semibold">{label}</b>
      <span className="block text-[12.5px] mt-0.5" style={{ color: "var(--mut)" }}>
        {desc}
      </span>
    </span>
    <span style={{ color: "var(--dim)" }}>›</span>
  </button>
);

function AppearanceCard() {
  const { data, update, toast } = useApp();
  const current = resolveAccent(data.settings.accent).toLowerCase();
  const best = useMemo(() => computeStreak(data).best, [data]);
  const nextLock = ACCENTS.find((a) => a.unlockStreak > best);

  return (
    <div className="glass p-4 mb-3">
      <Kicker
        right={
          nextLock ? (
            <span className="font-mono2 text-[11px]" style={{ color: "var(--acc)" }}>
              {t(`สตรีคสูงสุด ${best} วัน`, `Best streak ${daysText(best)}`)}
            </span>
          ) : undefined
        }
      >
        {t("สีเปลือก", "Shell colour")}
      </Kicker>

      <div className="flex justify-between">
        {ACCENTS.map((a) => {
          const on = a.color.toLowerCase() === current;
          const open = accentUnlocked(a, best, true);
          return (
            <button
              key={a.color}
              onClick={() => {
                if (!open) {
                  toast(t(`ฝึกต่อเนื่องให้ได้ ${a.unlockStreak} วันเพื่อปลดล็อกสี${a.label()} (ตอนนี้ ${best})`, `Hit a ${a.unlockStreak}-day streak to unlock ${a.label()} (you're at ${best})`));
                  return;
                }
                update((d) => {
                  d.settings.accent = a.color;
                });
              }}
              className="flex flex-col items-center gap-1.5 py-1"
              style={{ opacity: open ? 1 : 0.4 }}
              aria-pressed={on}
              aria-label={open ? t(`สี${a.label()}`, `${a.label()} theme`) : t(`สี${a.label()} — ล็อกอยู่ ต้องสตรีค ${a.unlockStreak} วัน`, `${a.label()} — locked, needs a ${a.unlockStreak}-day streak`)}
            >
              {/* ตัวเลือกสีคือด้วงจริงในสีนั้น ตัวที่เลือกอยู่กางปีก */}
              <Beetle size={46} color={a.color} pose={on ? "open" : undefined} />
              <span className="text-[11.5px]" style={{ color: on ? "var(--ink)" : "var(--mut)" }}>
                {open ? a.label() : daysText(a.unlockStreak)}
              </span>
            </button>
          );
        })}
      </div>
      {nextLock && (
        <p className="text-[11px] mt-2 leading-relaxed" style={{ color: "var(--dim)" }}>
          {t(
            `อีก ${nextLock.unlockStreak - best} วันต่อเนื่องจะปลดล็อกสี${nextLock.label()} — นับจากสตรีคสูงสุดที่เคยทำได้ ปลดแล้วอยู่ถาวร ขาดวันก็ไม่หาย`,
            `${nextLock.unlockStreak - best} more days unlocks ${nextLock.label()} — counted from your best-ever streak. Once unlocked it's yours for good, even if you miss a day.`,
          )}
        </p>
      )}
    </div>
  );
}

