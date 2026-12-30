// ประวัติ — ที่ผ่านมาทำอะไรไปบ้าง ทุกอย่างในหน้านี้ฟรีเสมอ ห้ามใส่กำแพงจ่ายเงิน

import { useState } from "react";
import { useApp } from "../AppContext";
import { todayStr } from "../lib/store";
import { shareWeeklyCard } from "../lib/share";
import { t } from "../lib/i18n";
import BodyCompCard from "./BodyCompCard";
import RankCard from "./RankCard";
import SessionHistoryCard from "./SessionHistoryCard";
import StreakCard from "./StreakCard";
import { Kicker, Spark, selectAllOnFocus } from "./ui";

export default function HistoryView() {
  const { data, toast } = useApp();
  const [sharing, setSharing] = useState(false);
  const [scan, setScan] = useState(data.bodyScans.length > 0);

  async function share() {
    setSharing(true);
    const r = await shareWeeklyCard(data);
    setSharing(false);
    toast(r === "shared" ? t("เปิดหน้าแชร์แล้ว", "Share sheet opened") : r === "downloaded" ? t("บันทึกรูปแล้ว", "Image saved") : t("สร้างการ์ดไม่สำเร็จ", "Couldn't build the card"));
  }

  return (
    <div className="rise">
      <StreakCard />
      <SessionHistoryCard />
      <RankCard />
      <div className="glass flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="panel-title">{t("สรุปสัปดาห์เป็นรูป", "Your week as an image")}</h3>
          <p className="text-[13px]" style={{ color: "var(--mut)" }}>
            {t("งานที่ยก สถิติใหม่ และสตรีค", "Volume, new records and streak")}
          </p>
        </div>
        <button className="btn-cy !py-2.5 !px-5 !text-[13px] shrink-0" disabled={sharing} onClick={() => void share()}>
          {sharing ? t("กำลังวาด", "Drawing") : t("แชร์", "Share")}
        </button>
      </div>
      <Bodyweight />
      {scan ? (
        <BodyCompCard />
      ) : (
        <button className="w-full py-3 text-[13.5px] font-semibold" style={{ color: "var(--acc)" }} onClick={() => setScan(true)}>
          {t("+ เพิ่มผลจากเครื่องสแกนร่างกาย", "+ Add a body scan result")}
        </button>
      )}
    </div>
  );
}

function Bodyweight() {
  const { data, update, toast } = useApp();
  const [v, setV] = useState("");
  const list = data.bodyweight;
  const last = list[list.length - 1];

  function save() {
    const kg = parseFloat(v);
    if (!kg || kg <= 0) return toast(t("ใส่น้ำหนักก่อน", "Enter a weight first"));
    update((d) => {
      d.bodyweight = d.bodyweight.filter((b) => b.date !== todayStr());
      d.bodyweight.push({ date: todayStr(), kg });
      d.bodyweight.sort((a, b) => a.date.localeCompare(b.date));
    });
    setV("");
    toast(t("บันทึกน้ำหนักแล้ว", "Bodyweight saved"));
  }

  return (
    <div className="glass">
      <Kicker right={last && <span className="font-disp font-bold text-[22px]" style={{ color: "var(--acc)" }}>{last.kg} kg</span>}>{t("น้ำหนักตัว", "Bodyweight")}</Kicker>
      {list.length > 1 && <Spark pts={list.slice(-20).map((b) => b.kg)} height={64} />}
      <div className="flex gap-2 mt-2">
        <input
          type="number"
          inputMode="decimal"
          onFocus={selectAllOnFocus}
          step="0.1"
          placeholder={last ? String(last.kg) : t("เช่น 61.0", "e.g. 61.0")}
          aria-label={t("น้ำหนักตัววันนี้ (kg)", "Bodyweight today (kg)")}
          value={v}
          onChange={(e) => setV(e.target.value)}
          className="flex-1 min-w-0 px-3.5 py-2.5 text-[16px]"
        />
        <button className="btn-gh !py-2.5 !px-5 !text-[13px] shrink-0" onClick={save}>
          {t("บันทึก", "Save")}
        </button>
      </div>
    </div>
  );
}
