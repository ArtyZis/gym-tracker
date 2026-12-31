// ให้ AI ของผู้ใช้จัดตารางที่จดไว้เป็นรูปแบบที่แอปอ่านได้ — 3 ขั้น อยู่ตรงช่องวางเลย
// จะได้ไม่ต้องจำจากตอนสอนใช้ แล้วกลับมาทำทีหลังไม่ถูก

import { useState } from "react";
import { useApp } from "../AppContext";
import { AI_SITES, aiPrompt } from "../lib/aiPrompt";
import { copyText } from "../lib/invite";
import { t } from "../lib/i18n";

/** raw = ข้อความที่วางไว้แล้วแอปอ่านไม่ครบ จะถูกใส่ต่อท้ายคำสั่งให้ */
export default function AiFormatHelp({ raw = "" }: { raw?: string }) {
  const { toast } = useApp();
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const has = raw.trim() !== "";

  async function copy() {
    const done = await copyText(aiPrompt(raw));
    setCopied(done);
    setManual(!done); // เบราว์เซอร์ในแอปแชตบางตัวไม่ให้คัดลอก ต้องมีทางเลือกเอง
    toast(done ? t("คัดลอกคำสั่งแล้ว", "Prompt copied") : t("กดค้างที่ข้อความแล้วเลือกคัดลอก", "Press and hold the text to copy it"));
  }

  return (
    <div className="mb-3">
      <p className="text-[16px] font-semibold leading-snug">
        {has ? t("ให้ AI จัดให้แอปอ่านได้", "Let an AI tidy it up") : t("จดไว้แบบอื่น หรือมีแต่รูป", "Written another way, or just a photo?")}
      </p>
      <ol className="mt-1">
        <Step n={1}>
          <span className="block mb-2">
            {has ? t("คัดลอกคำสั่ง มีตารางของคุณต่อท้ายให้แล้ว", "Copy the prompt. Your program is already in it.") : t("คัดลอกคำสั่งนี้", "Copy this prompt")}
          </span>
          <button className={`${copied ? "btn-gh" : "btn-cy"} w-full !py-2.5 !text-[14px]`} onClick={() => void copy()}>
            {copied ? t("คัดลอกแล้ว กดเพื่อคัดลอกอีกครั้ง", "Copied. Tap to copy again") : t("คัดลอกคำสั่ง", "Copy prompt")}
          </button>
          {manual && (
            <textarea readOnly className="w-full mt-2 px-3 py-2.5 text-[12px] min-h-[110px]" value={aiPrompt(raw)} onFocus={(e) => e.currentTarget.select()} aria-label={t("คำสั่งสำหรับ AI", "Prompt for the AI")} />
          )}
        </Step>
        <Step n={2}>
          <span className="block mb-2">
            {has ? t("เปิด AI ที่ใช้อยู่ แล้ววาง", "Open the AI you use and paste it") : t("วางใน AI ที่ใช้อยู่ แล้วพิมพ์ตารางต่อท้ายหรือแนบรูป", "Paste it into the AI you use, then type your program after it or attach a photo")}
          </span>
          <span className="flex gap-1.5">
            {AI_SITES.map((s) => (
              <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer" className="btn-gh flex-1 text-center !px-1 !py-2.5 !text-[13.5px]">
                {s.name}
              </a>
            ))}
          </span>
        </Step>
        <Step n={3}>{t("คัดลอกคำตอบกลับมาวางในช่องด้านบน", "Copy the answer and paste it in the box above")}</Step>
      </ol>
    </div>
  );
}

const Step = ({ n, children }: { n: number; children: React.ReactNode }) => (
  <li className="hairline first:border-0 flex gap-3 py-3 text-[14px] leading-snug">
    <span className="font-disp font-bold text-[20px] w-4 shrink-0 leading-none pt-[1px]" style={{ color: "var(--acc)" }}>
      {n}
    </span>
    <span className="flex-1 min-w-0">{children}</span>
  </li>
);
