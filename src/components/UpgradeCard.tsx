import { useState } from "react";
import { useApp } from "../AppContext";
import { PLANS, clearKey, formatKey, licenseStatus, saveKey, savedKey } from "../lib/license";
import { buyChannel } from "../lib/contact";
import { TRIAL_DAYS, trialDaysLeft } from "../lib/premium";
import { cloudReady } from "../lib/cloudConfig";
import { accountPlan, planDate } from "../lib/plan";
import { daysText, t } from "../lib/i18n";
import { Kicker } from "./ui";

// ฟีเจอร์ที่ต้องจ่าย — ข้อความเดียวกันใช้ทั้งตอนทดลอง (โชว์ว่ากำลังใช้อยู่)
// และตอนหมดอายุ (โชว์ว่าเสียอะไรไป) เพราะความเสียดายขายของได้ดีกว่าความอยากได้
//
// เป็นฟังก์ชันเพราะต้องอ่านภาษา ณ ตอน render ไม่ใช่ตอนโหลดโมดูล
const perks = (): [string, string][] => [
  [t("น้ำหนักที่ควรยกวันนี้", "Today's weight"), t("คิดจากครั้งก่อน พร้อมชุดวอร์มอัพ", "Worked out from last time, warm-ups included")],
  [t("ดันหรือเบา", "Push or back off"), t("อ่านแรงของทุกท่า บอกว่าท่าไหนตันเพราะอะไร กดแก้ได้เลย", "Reads every lift, says which are stuck and why, fixes them in a tap")],
  [t("คะแนนตาราง", "Program score"), t("บอกว่ากล้ามไหนขาดหรือเกิน และต้องแก้ตรงไหน", "Shows which muscles get too little or too much, and what to change")],
  [t("แผนวันแข่ง", "Meet plan"), t("น้ำหนักเรียกสามครั้ง และแรงที่คาดในอีก 4 สัปดาห์", "Three attempts per lift, and where you'll be in 4 weeks")],
];

export default function UpgradeCard() {
  const { data, toast, cloud, goTab } = useApp();
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [lic, setLic] = useState(licenseStatus());
  const left = trialDaysLeft(data);
  const plan = accountPlan();
  const paid = lic.kind === "active" || lic.kind === "lifetime";

  function apply() {
    if (!input.trim()) {
      toast(t("ใส่รหัสก่อน", "Enter a key first"));
      return;
    }
    if (!saveKey(input)) {
      toast(t("รหัสไม่ถูกต้อง — ตรวจตัวอักษรอีกครั้ง", "That key isn't valid — check the characters again"));
      return;
    }
    const s = licenseStatus();
    // รหัสถูกยกเลิก — ต้องบอกให้ชัดว่าไม่ใช่พิมพ์ผิด และให้ทางไปต่อ
    // (คนที่โดนอาจเป็นลูกค้าตัวจริงที่รหัสถูกเพื่อนเอาไปปล่อย เขาไม่รู้เรื่องด้วย)
    if (s.kind === "revoked") {
      toast(t("รหัสนี้ถูกยกเลิกแล้ว — ทักมาขอรหัสใหม่ได้", "This key was revoked — message us for a new one"), false);
      setLic(s);
      return;
    }
    // รหัสที่ถูกต้องแต่หมดอายุแล้ว ต้องไม่ปลดล็อก และต้องบอกเหตุผลตรงๆ
    // ไม่งั้นลูกค้าเห็น "รหัสไม่ถูกต้อง" แล้วคิดว่าพิมพ์ผิด วนแก้อยู่นั่น
    if (s.kind === "expired") {
      toast(t(`รหัสนี้หมดอายุไปแล้วเมื่อสิ้นเดือน ${s.until}`, `This key expired at the end of ${s.until}`), false);
      setLic(s);
      return;
    }
    setLic(s);
    setInput("");
    toast(
      s.kind === "active"
        ? t(`ปลดล็อกแล้ว ใช้ได้ถึงสิ้นเดือน ${s.until}`, `Unlocked — good through the end of ${s.until}`)
        : t("ปลดล็อกถาวรแล้ว ขอบคุณครับ", "Unlocked for good. Thank you"),
      true,
    );
  }

  if (plan.kind === "active" || plan.kind === "lifetime")
    return (
      <div className="glass p-4 mb-3">
        <Kicker
          right={
            <span className="font-mono2 text-[11px]" style={{ color: "var(--good)" }}>
              {plan.kind === "lifetime" ? t("ถาวร", "Lifetime") : plan.daysLeft === 0 ? t("วันสุดท้าย", "Last day") : t(`เหลือ ${plan.daysLeft} วัน`, `${daysText(plan.daysLeft)} left`)}
            </span>
          }
        >
          {t("เวอร์ชันเต็ม", "Full version")}
        </Kicker>
        <p className="text-[13px] -mt-1 leading-relaxed" style={{ color: "var(--mut)" }}>
          {plan.kind === "lifetime"
            ? t("ใช้ได้ทุกฟีเจอร์ ไม่มีวันหมดอายุ", "Everything unlocked, no expiry")
            : t(`ใช้ได้ทุกฟีเจอร์ถึง ${planDate(plan.until)}`, `Everything unlocked through ${planDate(plan.until)}`)}{" "}
          {t("แพลนอยู่กับบัญชี เข้าเครื่องไหนก็ใช้ได้", "Your plan stays with your account, on any device you log in to.")}
        </p>
      </div>
    );

  if (paid)
    return (
      <div className="glass p-4 mb-3">
        <Kicker
          right={
            <span className="font-mono2 text-[11px]" style={{ color: "var(--good)" }}>
              {lic.kind === "active" ? t(`เหลือ ${lic.daysLeft} วัน`, `${daysText(lic.daysLeft)} left`) : t("ปลดล็อกถาวร", "Lifetime")}
            </span>
          }
        >
          {t("เวอร์ชันเต็ม", "Full version")}
        </Kicker>
        <p className="text-[13px] -mt-1" style={{ color: "var(--mut)" }}>
          {lic.kind === "active"
            ? t(
                `ใช้ได้ทุกฟีเจอร์ถึงสิ้นเดือน ${lic.until} — ต่ออายุด้วยรหัสใบใหม่ได้ตลอด`,
                `Everything unlocked through the end of ${lic.until} — renew any time with a new key`,
              )
            : t("ใช้ได้ทุกฟีเจอร์ ไม่มีวันหมดอายุ", "Everything unlocked, no expiry")}
        </p>
        <div className="glass-inset font-mono2 text-[12px] px-3 py-2.5 mt-2.5" style={{ color: "var(--mut)" }}>
          {formatKey(savedKey() ?? "")}
        </div>
        <button
          className="btn-gh w-full !py-2 !text-[13px] mt-2"
          onClick={() => {
            if (!confirm(t("เอารหัสออกจากเครื่องนี้? (ประวัติการฝึกยังอยู่ครบ)", "Remove the key from this device? Your training history stays."))) return;
            clearKey();
            setLic({ kind: "none" });
            toast(t("เอารหัสออกแล้ว", "Key removed"));
          }}
        >
          {t("เอารหัสออกจากเครื่องนี้", "Remove key from this device")}
        </button>
      </div>
    );

  const trialing = left > 0;
  const channel = buyChannel();

  return (
    <div
      className="glass p-4 mb-3"
      style={{ borderColor: trialing ? "var(--acc-24)" : "color-mix(in srgb, var(--warn) 38%, transparent)" }}
    >
      <Kicker
        right={
          <span className="font-mono2 text-[11px]" style={{ color: trialing ? "var(--acc)" : "var(--warn)" }}>
            {trialing ? t(`เหลือ ${left} วัน`, `${daysText(left)} left`) : plan.kind === "expired" ? t(`แพลนหมดเมื่อ ${planDate(plan.until)}`, `Plan ended ${planDate(plan.until)}`) : t("หมดช่วงทดลอง", "Trial over")}
          </span>
        }
      >
        {trialing ? t("กำลังทดลองใช้ฟรี", "Free trial") : t("ปลดล็อกเวอร์ชันเต็ม", "Unlock the full version")}
      </Kicker>

      <p className="text-[13px] -mt-1 leading-relaxed" style={{ color: "var(--mut)" }}>
        {trialing
          ? t(
              `ทดลอง ${TRIAL_DAYS} วัน ตอนนี้ใช้ได้ครบทุกอย่าง — หลังหมดช่วงทดลองยังบันทึกฝึกและดูประวัติได้ฟรีตลอด แต่ 4 อย่างนี้จะถูกล็อก`,
              `A ${TRIAL_DAYS}-day trial with everything open. When it ends, logging and history stay free forever — these four get locked.`,
            )
          : t(
              "บันทึกฝึก ประวัติ สตรีค แรงค์ และการ์ดแชร์ ยังใช้ฟรีเหมือนเดิม — สมัครเพื่อเปิด 4 อย่างนี้กลับมา",
              "Logging, history, streaks, rank, and share cards stay free — get a plan to bring these four back.",
            )}
      </p>

      <dl className="mt-3">
        {perks().map(([title, desc]) => (
          <div key={title} className="flex gap-3 py-2.5 hairline first:border-0">
            <dt className="w-[104px] shrink-0 text-[14px] font-semibold leading-snug">{title}</dt>
            <dd className="text-[13px] leading-snug" style={{ color: "var(--mut)" }}>
              {desc}
            </dd>
          </div>
        ))}
      </dl>

      <div className="hairline mt-3.5 pt-3">
        {/* แพ็กเกจ — เรียงให้ตัวคุ้มกว่าอยู่ขวาและเน้นสี คนเทียบราคาต่อเดือนเองไม่เป็น
            ต้องคำนวณให้เห็นเลยว่าอันไหนคุ้มกว่า ไม่งั้นทุกคนเลือกอันถูกที่สุดโดยอัตโนมัติ */}
        <div className="flex gap-2 mb-2.5">
          {PLANS.map((p, i) => {
            const best = i === PLANS.length - 1;
            return (
              <div
                key={p.months}
                className="flex-1 px-3 py-2.5 text-center"
                style={{
                  background: best ? "var(--acc-08)" : "var(--well)",
                  border: `1px solid ${best ? "color-mix(in srgb, var(--acc) 42%, transparent)" : "var(--edge)"}`,
                  borderRadius: 10,
                }}
              >
                <div className="font-mono2 text-[11px] " style={{ color: "var(--mut)" }}>
                  {p.label()}
                </div>
                <div className="font-disp font-bold text-[24px] leading-none mt-1" style={{ color: best ? "var(--acc)" : "var(--ink)" }}>
                  {p.price}฿
                </div>
                {p.note && (
                  <div className="text-[11px] mt-1 leading-snug" style={{ color: best ? "var(--acc)" : "var(--dim)" }}>
                    {p.note()}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {/* ปุ่มที่กดแล้วเปิดแชตให้เลย — จำไอดี เปิดแอป ค้นหา พิมพ์เอง คือสี่ขั้นที่คนหลุด
            ทั้งที่ตัดสินใจซื้อแล้ว · ไม่มีช่องทางตั้งไว้ = ไม่โชว์ปุ่มหลอก */}
        {channel.kind !== "none" ? (
          <a className="btn-cy w-full !py-2.5 !text-[13px] mb-2 text-center block" href={channel.href} target="_blank" rel="noopener noreferrer">
            {channel.action} →
          </a>
        ) : null}

        {/* แพลนผูกกับบัญชี ต้องรู้ว่าจะเปิดให้ใคร จึงให้สมัครก่อนแล้วโชว์ชื่อผู้ใช้ให้บอกตอนซื้อ */}
        {cloudReady && !cloud.uid ? (
          <>
            <p className="text-[13px] leading-relaxed mb-2.5" style={{ color: "var(--mut)" }}>
              {t("แพลนอยู่กับบัญชีของคุณ เข้าเครื่องไหนก็ใช้ได้ สมัครบัญชีฟรีก่อนซื้อ", "Your plan lives on your account and works on any device. Create a free account before you buy.")}
            </p>
            <button className="btn-gh w-full !text-[13.5px]" onClick={() => goTab("friends")}>
              {t("สมัครหรือเข้าสู่ระบบ", "Sign up or log in")}
            </button>
          </>
        ) : (
          <p className="text-[13px] leading-relaxed" style={{ color: "var(--mut)" }}>
            {channel.kind !== "none"
              ? t(`ติดต่อซื้อที่ ${channel.display}`, `To buy, reach us at ${channel.display}`)
              : t("ทักมาซื้อได้จากช่องทางที่ประกาศไว้", "To buy, message us on the channel we've listed")}
            {cloud.profile && t(` แล้วบอกชื่อผู้ใช้ @${cloud.profile.username} เราเปิดให้ในบัญชีเลย`, ` and tell us your username, @${cloud.profile.username}. We'll switch it on in your account.`)}
          </p>
        )}
        {/* รหัสแบบเดิมต้องใช้ได้ตลอดไป แต่ไม่ใช่ทางหลักแล้ว จึงเก็บไว้หลังปุ่ม */}
        {!typing ? (
          <button className="w-full text-[13px] pt-3 pb-1 underline" style={{ color: "var(--dim)" }} onClick={() => setTyping(true)}>
            {t("มีรหัสปลดล็อกอยู่แล้ว", "I already have an unlock key")}
          </button>
        ) : (
        <div className="flex gap-2 mt-3">
          <input
            aria-label={t("รหัสปลดล็อก", "Unlock key")}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && apply()}
            placeholder="RF-XXXX-XXXX-XXXX"
            autoCapitalize="characters"
            spellCheck={false}
            className="flex-1 min-w-0 px-3.5 py-2.5 text-[16px]"
          />
          <button className="btn-cy !py-2.5 !px-4 !text-[13px] shrink-0" onClick={apply}>
            {t("ใช้รหัส", "Apply")}
          </button>
        </div>
        )}
      </div>
    </div>
  );
}
