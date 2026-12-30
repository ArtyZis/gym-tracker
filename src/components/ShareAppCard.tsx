// ชวนคนอื่นมาใช้แอป — ใช้ทั้งในหน้าตั้งค่าและการ์ดของฉันในแท็บเพื่อน จะได้ส่งข้อความเดียวกัน

import { useApp } from "../AppContext";
import { copyText, inviteUrl, shareApp } from "../lib/invite";
import { t } from "../lib/i18n";
import { Kicker } from "./ui";

export function useShareApp() {
  const { cloud, toast } = useApp();
  const username = cloud.uid ? cloud.profile?.username : null;
  const url = inviteUrl(username);
  return {
    url,
    username,
    share: async () => {
      const r = await shareApp(
        username ? t(`มาฝึกด้วยกันใน DYNAST เปิดลิงก์แล้วแอดฉันได้เลย (${username})`, `Train with me on DYNAST. Open the link to add me (${username})`) : t("DYNAST แอปตารางเวทที่บอกว่าวันนี้ต้องยกเท่าไหร่", "DYNAST, the lifting app that tells you what to lift today"),
        url,
      );
      if (r === "copied") toast(t("คัดลอกลิงก์แล้ว เอาไปวางได้เลย", "Link copied. Paste it anywhere."));
      if (r === "failed") toast(t("แชร์ไม่ได้ กดค้างที่ลิงก์เพื่อคัดลอก", "Couldn't share. Long-press the link to copy it."));
    },
    copy: async () => toast((await copyText(url)) ? t("คัดลอกลิงก์แล้ว", "Link copied") : t("คัดลอกไม่ได้ กดค้างที่ลิงก์แทน", "Couldn't copy. Long-press the link instead.")),
  };
}

export default function ShareAppCard() {
  const s = useShareApp();
  return (
    <div className="glass">
      <Kicker>{t("ชวนเพื่อนมาใช้", "Share DYNAST")}</Kicker>
      <p className="text-[13px] -mt-1 mb-3 leading-relaxed" style={{ color: "var(--mut)" }}>
        {s.username ? t("ลิงก์นี้พ่วงชื่อคุณไว้ เพื่อนเปิดแล้วแอดคุณได้เลย", "This link carries your username, so friends can add you straight away.") : t("ใครเปิดลิงก์นี้ก็ใช้ได้เลย ไม่ต้องโหลดจากสโตร์", "Anyone who opens this can start right away. No app store.")}
      </p>
      <div className="glass-inset px-3.5 py-3 mb-2.5 text-[14px] select-all break-all">{s.url}</div>
      <div className="flex gap-2">
        <button className="btn-cy flex-1" onClick={() => void s.share()}>
          {t("แชร์แอป", "Share app")}
        </button>
        <button className="btn-gh !px-5" onClick={() => void s.copy()}>
          {t("คัดลอก", "Copy")}
        </button>
      </div>
    </div>
  );
}
