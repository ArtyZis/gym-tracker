# DYNAST — ตารางเวท แรงค์ และเพื่อนร่วมฝึก

เว็บแอปตารางฝึกเวท (React + TypeScript + Vite + Tailwind) ไทย/อังกฤษ mobile-first ติดตั้งลงหน้าจอโฮมได้
แบรนด์คือด้วงกว่าง ไฟล์โลโก้สำหรับสกรีนเสื้ออยู่ใน [brand/](brand/) · เปิดระบบเพื่อนดูที่ [SUPABASE-SETUP.md](SUPABASE-SETUP.md)

## โครงสร้าง

```
src/
  lib/store.ts        data model + localStorage (key: gymtracker_v1) — migration ปลอดภัย ข้อมูลเก่าไม่หาย
  lib/progression.ts  เป้าน้ำหนัก / warm-up ramp / plate calc
  lib/analyzer.ts     วิเคราะห์สมดุลกล้ามเนื้อ rule-based
  lib/streak.ts       สตรีค + heatmap (นับเฉพาะวันฝึกจริง · วันพักไม่บวกไม่ตัด · ชดเชยครบลบล้างวันที่พลาด)
  lib/performance.ts  อ่านผลฝึกจริง: แรงขึ้น/ตัน/ตก · ควรดันหรือเบา · ยอดรวม DOTS น้ำหนักเรียก · ปุ่มแก้ให้เลย
  lib/share.ts        การ์ดสรุปสัปดาห์ (canvas 1080×1350) → Web Share / ดาวน์โหลด png
  lib/haptics.ts      รูปแบบสั่นตามเหตุการณ์ (ติ๊กเซต/ครบท่า/PR/พักครบ)
  lib/programParser.ts วางข้อความโปรแกรมทีเดียว -> รายการท่า (ไทย/อังกฤษ, เซตxเรป, น้ำหนัก, วิ, AMRAP, machine)
  lib/sound.ts        เสียงติ๊กเซต/ครบท่า/PR/พักครบ (Web Audio สังเคราะห์ ปิดได้)
  lib/install.ts      ชวนเพิ่มลงหน้าจอโฮม — แยกเครื่อง (iOS/Android/เบราว์เซอร์ในแอป) + จำว่ากด "ไว้ทีหลัง"
  lib/transferCode.ts โค้ดย้ายข้อมูลแบบบีบอัด gzip (ย่อ ~97%) — รับโค้ดเก่าแบบไม่บีบอัดได้ตลอดไป
  lib/load.ts         งานจริงต่อสัปดาห์ (เซต/น้ำหนักรวม) + จับการไต่เร็วเกิน + จังหวะสัปดาห์เบา
  lib/brand.ts        เส้นโลโก้ชุดเดียวที่ใช้ทุกที่
  lib/howto.ts        ขั้นตอนการทำท่าทั้ง 129 ท่า
  lib/cloud.ts sync.ts social.ts useCloud.ts   บัญชี ซิงก์ และเพื่อน (ฐานข้อมูลอยู่ที่ supabase/schema.sql)
  components/         TodayView · ProgramTab(ProgramView LibraryView) · AnalyzeTab(PerformanceView AnalyzerView HistoryView) · FriendsView · SettingsView
                      + ExerciseGuide RestTimer StreakCard BodyCompCard ImportProgramCard
  App.tsx             shell, context, bottom nav

ฟีเจอร์: ตารางพร้อมใช้เลือกจากหุ่นที่อยากได้ (8 แนว), นำเข้าโปรแกรมทีเดียว (ตาราง > เครื่องมือ), เวลาพักแนะนำต่อท่า (suggestRest — compound/rep range),
ตัวจับเวลาลากขยับได้ + จำตำแหน่ง, เสียงตอบสนองการกด (ปิดได้), โหมดเครื่อง (machine — Exercise.machine,
ใส่น้ำหนักรวม ไม่มี warm-up ramp, ผู้ใช้กดเปลี่ยนเองในฟอร์มแก้ท่า)

```

## คำสั่ง (เครื่องนี้ใช้ Node portable ใน `.tools/`)

```powershell
$env:PATH = "C:\ARTY\COAD\CLAUDE\gym-tracker\.tools\node-v24.18.0-win-x64;" + $env:PATH
npm run dev      # dev server
npm run build    # typecheck + build PWA ลง dist/  (มี sw.js + manifest)
npm run bundle   # สร้าง bundle.html ไฟล์เดียว (Parcel) แบบเดียวกับ gym-tracker_4.html เดิม
node scripts\run-tests.mjs    # เทสต์ทั้งหมด
node scripts\check-i18n.mjs   # หาข้อความที่ยังไม่แปล
```

## Deploy

**`git push` ขึ้น main แล้วจบ** — GitHub Actions build และขึ้น https://artyzis.github.io/gym-tracker/ ให้เอง

ตรวจว่าขึ้นจริงไหมโดยเทียบ hash ของ `assets/index-*.js` บนเว็บกับใน `dist/`

## สองรูปแบบการใช้งาน

| แบบ | ไฟล์ | ได้อะไร |
|---|---|---|
| **PWA เต็มรูปแบบ** | deploy แล้วที่ https://artyzis.github.io/gym-tracker/ | ติดตั้งลงหน้าจอโฮม, offline cache ผ่าน Service Worker, Notification จาก SW |
| **ไฟล์เดียว** | `bundle.html` | เปิด/แชร์ได้ทันทีเหมือนเวอร์ชันเดิม — จับเวลาแม่น, เสียง, สั่น ทำงานครบ แต่**ไม่มี** Service Worker/offline (ข้อจำกัดของไฟล์เดี่ยว ไม่ใช่บั๊ก) |

ข้อมูลเก็บใน localStorage (key `gymtracker_v1`) คนที่สมัครบัญชีมีสำเนาบนคลาวด์ด้วย — ย้ายเครื่องด้วยการเข้าสู่ระบบ
โค้ดย้ายข้อมูลรุ่นเก่ายังกู้ได้ โดยวางในช่องนำเข้าตาราง

## ข้อจำกัดที่ต้องรู้ (ตรงไปตรงมา)

- **iOS Safari suspend JS เร็วมาก** เมื่อสลับแอป/ล็อกจอ — ตัวจับเวลาคำนวณจาก timestamp
  จึง**แสดงเวลาถูกต้องเสมอเมื่อกลับมา** และ Notification จะยิงได้ก็ต่อเมื่อ OS ยังให้ JS รัน
  การแจ้งเตือนแม่นยำ 100% แม้ปิดแอปนาน ต้องใช้ **Web Push + server คั่นเวลา** (phase ถัดไป)
- `new Notification()` ใช้ไม่ได้บน iOS — โค้ด fallback เป็น SW notification → เสียง+สั่นเมื่อกลับมาแท็บ
- Vibration API: Android/Chrome ทำงาน, **iOS Safari ไม่รองรับ** (จะเงียบเฉยๆ ไม่พัง)
- **iOS ลบ localStorage ทิ้งเมื่อไม่ได้เปิดเว็บนั้นเกิน 7 วัน** (นโยบาย ITP) — ยกเว้นเว็บที่
  เพิ่มลงหน้าจอโฮมแล้ว จึงมี `lib/install.ts` คอยชวนติดตั้ง เลี่ยงทางอื่นไม่ได้ถ้าไม่มี backend
- **iOS ไม่มี `beforeinstallprompt`** — ปุ่ม "ติดตั้งเลย" กดได้เฉพาะ Android/desktop
  ส่วน iOS ทำได้แค่บอกขั้นตอน · เบราว์เซอร์ในแอป (ไลน์/เฟซ) ติดตั้งไม่ได้เลย ต้องไปเปิดในเบราว์เซอร์จริงก่อน
```
