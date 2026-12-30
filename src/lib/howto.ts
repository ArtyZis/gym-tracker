// วิธีทำท่า — เขียนตาม "ลักษณะการเคลื่อนไหว" ไม่ใช่ทีละท่า
//
// ท่า 129 ท่ามีการเคลื่อนไหวจริงราว 45 แบบ (เบนช์บาร์กับเบนช์ดัมเบลทำเหมือนกันแทบทุกขั้น)
// จุดที่ต่างเฉพาะท่าอยู่ใน tip ของแต่ละท่าใน exerciseDB แล้ว จึงแสดงคู่กัน
// เพิ่มท่าใหม่ในคลังต้องผูกเข้ากลุ่มใน GROUPS ด้วย — test-howto จับให้ถ้าลืม

import { findTemplate } from "./exerciseDB";
import { t } from "./i18n";

export interface HowTo {
  steps: string[];
  /** จุดที่คนพลาดบ่อยที่สุด */
  mistake: string;
}

const GUIDES: Record<string, () => HowTo> = {
  bench: () => ({ steps: [
    t("นอนให้เท้าเต็มพื้น หนีบสะบักเข้าหากันแล้วกดลงกับเบาะ", "Lie back with feet flat, squeeze your shoulder blades together and press them into the bench."),
    t("ลดน้ำหนักลงช้าๆ จนใกล้หรือแตะอกช่วงหัวนม ข้อมือตั้งตรงเหนือศอก", "Lower under control to nipple height, wrists stacked over elbows."),
    t("ดันขึ้นจนแขนเกือบเหยียดสุด สะบักยังแนบเบาะตลอด", "Press up until your arms are nearly straight, keeping your shoulder blades pinned."),
  ], mistake: t("กางศอก 90° กับลำตัว ไหล่จะรับแรงแทนอก เก็บศอกให้ราว 45°", "Flaring elbows to 90° loads the shoulders. Keep them around 45°.") }),
  pushup: () => ({ steps: [
    t("วางมือกว้างกว่าไหล่เล็กน้อย เกร็งท้องกับก้น ให้ตัวเป็นเส้นตรงจากหัวถึงส้น", "Hands slightly wider than shoulders, abs and glutes tight, body in one straight line."),
    t("งอศอกลดตัวลงทั้งแผ่นจนอกเกือบแตะพื้น", "Lower your whole body as one piece until your chest nearly touches the floor."),
    t("ดันพื้นกลับขึ้นโดยสะโพกไม่ตกและไม่โด่ง", "Push the floor away without letting your hips sag or pike."),
  ], mistake: t("สะโพกตกหรือลงแค่ครึ่งทาง ถ้าไม่ไหวให้วางมือบนม้านั่งแทน", "Sagging hips or half reps. If it's too hard, put your hands on a bench.") }),
  dip: () => ({ steps: [
    t("จับบาร์เหยียดแขนสุด กดไหล่ลงให้ห่างจากหู", "Support yourself with straight arms and push your shoulders down away from your ears."),
    t("งอศอกลดตัวลงช้าๆ จนต้นแขนขนานพื้น", "Bend your elbows and lower until your upper arms are parallel to the floor."),
    t("ดันกลับขึ้นจนแขนเหยียด โดยไม่เหวี่ยงขา", "Press back up to straight arms without swinging your legs."),
  ], mistake: t("ลงลึกเกินจนไหล่ห่อไปข้างหน้า หยุดเมื่อต้นแขนขนานพื้นก็พอ", "Going so deep the shoulders roll forward. Parallel is deep enough.") }),
  fly: () => ({ steps: [
    t("เริ่มจากแขนกางออก งอศอกเล็กน้อยแล้วล็อกมุมนั้นไว้", "Start with arms open and a slight elbow bend, then lock that angle in."),
    t("หุบแขนเข้าหากันเหมือนกอดต้นไม้ใหญ่ จนมือมาเจอกันหน้าอก", "Bring your hands together in front of your chest as if hugging a big tree."),
    t("บีบอกค้างหนึ่งจังหวะ แล้วค่อยๆ เปิดแขนกลับจนรู้สึกอกตึง", "Squeeze for a beat, then open slowly until you feel your chest stretch."),
  ], mistake: t("งอเหยียดศอกระหว่างทำจนกลายเป็นท่าดัน ใช้น้ำหนักเบาลง", "Bending and straightening the elbows turns it into a press. Go lighter.") }),
  ohp: () => ({ steps: [
    t("ถือน้ำหนักระดับไหล่ เกร็งท้องกับก้นให้ซี่โครงไม่แอ่น", "Hold the weight at shoulder height, abs and glutes tight so your ribs stay down."),
    t("ดันขึ้นตรงๆ เหนือหัว ถ้าใช้บาร์ให้หลบคางไปด้านหลังเล็กน้อย", "Press straight overhead. With a bar, tuck your chin back to let it pass."),
    t("จบโดยน้ำหนักอยู่เหนือกลางเท้า แล้วลดกลับถึงไหล่ช้าๆ", "Finish with the weight over mid-foot, then lower to your shoulders under control."),
  ], mistake: t("แอ่นหลังล่างช่วยดัน แปลว่าหนักเกินไป", "Leaning back to finish the rep means it's too heavy.") }),
  landmine: () => ({ steps: [
    t("ยืนหน้าปลายบาร์ จับไว้ระดับอก โน้มตัวไปข้างหน้าเล็กน้อย", "Stand at the end of the bar holding it at chest height, leaning slightly forward."),
    t("ดันขึ้นเฉียงไปข้างหน้าจนแขนเกือบเหยียด", "Press up and forward until your arm is nearly straight."),
    t("ลดกลับถึงอกช้าๆ โดยลำตัวไม่บิด", "Lower back to your chest without twisting."),
  ], mistake: t("บิดตัวช่วยดัน ให้เกร็งท้องไว้ตลอด", "Rotating to help the press. Keep your abs braced.") }),
  bentrow: () => ({ steps: [
    t("พับสะโพกโน้มตัวไปข้างหน้า หลังตรง เข่างอเล็กน้อย", "Hinge forward at the hips with a flat back and soft knees."),
    t("ดึงศอกไปด้านหลังให้น้ำหนักเข้าหาท้อง บีบสะบัก", "Drive your elbows back, bring the weight to your stomach and squeeze your shoulder blades."),
    t("ผ่อนลงจนแขนเหยียด โดยลำตัวอยู่มุมเดิม", "Lower to straight arms while your torso stays at the same angle."),
  ], mistake: t("กระชากตัวขึ้นลงช่วยดึง ถ้าลำตัวขยับแปลว่าหนักไป", "Jerking your torso to move the weight. If your body moves, it's too heavy.") }),
  onerow: () => ({ steps: [
    t("วางมือกับเข่าข้างหนึ่งบนม้านั่ง หลังขนานพื้น", "Put one hand and knee on a bench with your back parallel to the floor."),
    t("ดึงศอกเฉียดลำตัวไปทางสะโพก", "Pull your elbow past your ribs toward your hip."),
    t("ลดลงจนรู้สึกปีกยืด แล้วทำอีกข้าง", "Lower until you feel your lat stretch, then switch sides."),
  ], mistake: t("บิดลำตัวเปิดขึ้นเพื่อดึงให้สูง ให้ไหล่ทั้งสองข้างขนานพื้น", "Twisting open to get height. Keep both shoulders level.") }),
  machinerow: () => ({ steps: [
    t("นั่งหรือพิงให้อกตั้ง เริ่มจากแขนเหยียดและไหล่ถูกดึงไปข้างหน้า", "Sit or brace with a tall chest, arms straight and shoulders reaching forward."),
    t("ดึงศอกไปด้านหลังชิดลำตัว บีบสะบักหนึ่งจังหวะ", "Pull your elbows back close to your body and squeeze your shoulder blades for a beat."),
    t("ปล่อยกลับช้าๆ จนแขนเหยียดสุด", "Return slowly until your arms are fully straight."),
  ], mistake: t("เอนตัวไปหลังช่วยดึง ให้ลำตัวนิ่งแล้วใช้ศอกนำ", "Rocking back to help. Keep your torso still and lead with your elbows.") }),
  invrow: () => ({ steps: [
    t("จับบาร์ระดับเอว เดินเท้าไปข้างหน้าจนตัวเอียงเป็นเส้นตรง", "Grab a waist-high bar and walk your feet forward until your body is a straight, angled line."),
    t("ดึงอกเข้าหาบาร์ ศอกชี้ไปด้านหลัง", "Pull your chest to the bar with elbows pointing back."),
    t("ลดตัวลงช้าๆ จนแขนเหยียด ยิ่งตัวขนานพื้นยิ่งยาก", "Lower to straight arms. The flatter your body, the harder it gets."),
  ], mistake: t("สะโพกตก ให้เกร็งก้นไว้ตลอด", "Letting your hips drop. Keep your glutes tight.") }),
  facepull: () => ({ steps: [
    t("ตั้งเคเบิลระดับหน้า จับเชือกแล้วถอยจนแขนเหยียด", "Set the cable at face height, hold the rope and step back until your arms are straight."),
    t("ดึงเข้าหาหน้าผากพร้อมแยกปลายเชือก ศอกสูงระดับไหล่", "Pull toward your forehead while splitting the rope, elbows at shoulder height."),
    t("ค้างหนึ่งจังหวะ แล้วปล่อยกลับช้าๆ", "Pause for a beat, then return slowly."),
  ], mistake: t("ใช้น้ำหนักมากจนต้องเอนตัว ท่านี้ต้องเบาและคุมได้", "Loading so heavy you lean back. This one should be light and controlled.") }),
  pulldown: () => ({ steps: [
    t("ล็อกต้นขาใต้เบาะ จับบาร์ให้มั่น อกตั้ง", "Lock your thighs under the pad, take a firm grip and lift your chest."),
    t("กดไหล่ลงก่อน แล้วดึงศอกลงข้างลำตัวจนบาร์ถึงอกบน", "Pull your shoulders down first, then drive your elbows down until the bar reaches your upper chest."),
    t("ปล่อยขึ้นช้าๆ จนแขนเหยียดและปีกยืด", "Let it rise slowly until your arms are straight and your lats stretch."),
  ], mistake: t("เอนหลังเหวี่ยงทั้งตัว เอนได้เล็กน้อยแต่ต้องนิ่ง", "Swinging your whole body. A small lean is fine if it stays still.") }),
  pullup: () => ({ steps: [
    t("ห้อยตัวแขนเหยียด เกร็งท้อง ขาไม่แกว่ง", "Hang with straight arms, abs tight and legs still."),
    t("กดไหล่ลงแล้วดึงศอกลงข้างตัวจนคางพ้นบาร์", "Pull your shoulders down, then drive your elbows to your sides until your chin clears the bar."),
    t("ลดตัวลงช้าๆ 2-3 วินาทีจนแขนเหยียดสุด", "Lower over 2-3 seconds to a full hang."),
  ], mistake: t("ทำครึ่งทางหรือเหวี่ยงขา ยังไม่ไหวให้ใช้ยางช่วยหรือฝึกเฉพาะขาลง", "Half reps or kicking. If you can't yet, use a band or do slow lowering only.") }),
  pullover: () => ({ steps: [
    t("เริ่มจากแขนอยู่เหนือหัว งอศอกเล็กน้อยแล้วล็อกไว้", "Start with your arms overhead and a small, fixed elbow bend."),
    t("กวาดแขนลงเป็นวงโค้งโดยใช้ปีกดึง ไม่ใช่มือ", "Sweep your arms down in an arc, pulling with your lats rather than your hands."),
    t("กลับขึ้นช้าๆ จนรู้สึกปีกยืด ซี่โครงไม่แอ่น", "Return slowly until your lats stretch, without flaring your ribs."),
  ], mistake: t("งอศอกเพิ่มจนกลายเป็นท่าหลังแขน", "Bending your elbows more turns it into a triceps exercise.") }),
  shrug: () => ({ steps: [
    t("ยืนตรง ถือน้ำหนักข้างลำตัว แขนเหยียด", "Stand tall with the weight at arm's length."),
    t("ยกไหล่ขึ้นตรงๆ ไปหาหู ค้างหนึ่งจังหวะ", "Lift your shoulders straight up toward your ears and pause."),
    t("ลดลงช้าๆ จนบ่ายืดสุด", "Lower slowly until your traps are fully stretched."),
  ], mistake: t("หมุนไหล่เป็นวง ให้ขึ้นลงตรงๆ พอ", "Rolling your shoulders. Just go straight up and down.") }),
  carry: () => ({ steps: [
    t("ยกน้ำหนักขึ้นด้วยหลังตรง ยืนให้สูง ไหล่กดลง", "Pick the weights up with a flat back, stand tall and keep your shoulders down."),
    t("เดินก้าวสั้นๆ สม่ำเสมอ เกร็งท้องไว้", "Walk with short, even steps and a braced core."),
    t("หยุดและวางลงก่อนที่มือจะหลุด", "Stop and set them down before your grip fails."),
  ], mistake: t("ตัวเอียงหรือไหล่ห่อ ให้ลดน้ำหนัก", "Leaning or rounding your shoulders. Drop the weight.") }),
  squat: () => ({ steps: [
    t("ยืนเท้ากว้างราวไหล่ ปลายเท้าแบะเล็กน้อย สูดลมแล้วเกร็งท้อง", "Stand about shoulder-width with toes slightly out. Breathe in and brace."),
    t("นั่งลงระหว่างขาสองข้าง เข่าไปทางเดียวกับปลายเท้า จนต้นขาขนานพื้น", "Sit down between your legs, knees tracking over your toes, until your thighs are parallel."),
    t("ดันพื้นด้วยเต็มฝ่าเท้ากลับขึ้น อกกับสะโพกขึ้นพร้อมกัน", "Drive through your whole foot, chest and hips rising together."),
  ], mistake: t("เข่าหุบเข้าในหรือส้นลอย ให้ลดน้ำหนักแล้วคุมทางเข่า", "Knees caving in or heels lifting. Lower the weight and control your knees.") }),
  legpress: () => ({ steps: [
    t("นั่งให้หลังกับก้นแนบเบาะ เท้ากว้างราวไหล่กลางแผ่น", "Sit with your back and hips flat on the pad, feet shoulder-width in the middle of the plate."),
    t("งอเข่าลดลงช้าๆ จนราว 90° โดยก้นไม่ลอย", "Lower slowly to about 90° at the knee without your hips lifting."),
    t("ดันกลับด้วยเต็มฝ่าเท้า หยุดก่อนเข่าล็อก", "Press through your whole foot and stop just short of locking your knees."),
  ], mistake: t("ลงลึกจนก้นม้วนลอย หลังล่างจะรับแรง", "Going so deep your hips curl up puts the load on your lower back.") }),
  lunge: () => ({ steps: [
    t("ก้าวขาให้ห่างพอที่เข่าหน้าจะงอราว 90° ลำตัวตั้ง", "Take a stance long enough for the front knee to bend about 90°, torso upright."),
    t("ลดตัวลงตรงๆ จนเข่าหลังเกือบแตะพื้น", "Drop straight down until your back knee nearly touches the floor."),
    t("ดันขึ้นด้วยส้นเท้าหน้า ทำครบแล้วสลับข้าง", "Push up through your front heel, finish the reps, then switch sides."),
  ], mistake: t("ใช้ขาหลังถีบช่วย น้ำหนักควรอยู่ที่ขาหน้าเป็นหลัก", "Pushing off the back leg. Most of the weight belongs on the front one.") }),
  hinge: () => ({ steps: [
    t("ยืนเข่างอเล็กน้อย น้ำหนักแนบต้นขา หลังตรง", "Stand with soft knees, the weight against your thighs and your back flat."),
    t("ดันก้นไปข้างหลังเหมือนใช้ก้นปิดประตู จนรู้สึกหลังขาตึง", "Push your hips back as if closing a door with them until your hamstrings feel tight."),
    t("บีบก้นดันสะโพกกลับมายืนตรง โดยไม่แอ่นหลัง", "Squeeze your glutes to bring your hips forward without leaning back."),
  ], mistake: t("ก้มหลังแทนการพับสะโพก หยุดลงทันทีที่หลังเริ่มงอ", "Bending your back instead of your hips. Stop as soon as your back starts to round.") }),
  deadlift: () => ({ steps: [
    t("ยืนให้บาร์อยู่เหนือกลางเท้า ก้มจับบาร์ หน้าแข้งแตะบาร์ หลังตรง", "Stand with the bar over mid-foot, take your grip, shins to the bar, back flat."),
    t("เกร็งท้อง ดึงแขนให้ตึง แล้วดันพื้นลงด้วยเท้า ให้บาร์เฉียดขาขึ้นมา", "Brace, pull the slack out, then push the floor away with the bar close to your legs."),
    t("ยืนตรงบีบก้น แล้วลดกลับโดยดันก้นไปหลังก่อนงอเข่า", "Stand tall and squeeze your glutes, then lower by pushing your hips back first."),
  ], mistake: t("กระชากบาร์จากพื้นด้วยหลังงอ เป็นสาเหตุเจ็บหลังที่พบบ่อย หลังตึงวันไหนให้ข้าม", "Yanking the bar with a rounded back is a common way to get hurt. Skip it on days your back feels off.") }),
  hipthrust: () => ({ steps: [
    t("ให้หลังส่วนบนพิงขอบเบาะหรือพื้น วางเท้าให้หน้าแข้งตั้งตรงตอนอยู่บนสุด", "Rest your upper back on the bench or floor, feet placed so your shins are vertical at the top."),
    t("เก็บคาง ดันส้นเท้ายกสะโพกขึ้นจนลำตัวขนานพื้น", "Tuck your chin and drive through your heels until your torso is level."),
    t("บีบก้นค้างหนึ่งจังหวะ แล้วลดลงช้าๆ", "Squeeze your glutes for a beat, then lower slowly."),
  ], mistake: t("แอ่นหลังล่างเพื่อให้สูงขึ้น หยุดเมื่อสะโพกเหยียดสุด", "Arching your lower back for height. Stop when your hips are fully extended.") }),
  backext: () => ({ steps: [
    t("ตั้งเบาะให้อยู่ใต้กระดูกสะโพก เพื่อให้พับตัวได้", "Set the pad just below your hip bones so you can fold."),
    t("พับสะโพกลงโดยหลังตรงจนหลังขาตึง", "Hinge down with a flat back until your hamstrings are tight."),
    t("บีบก้นยกตัวขึ้นจนเป็นเส้นตรง", "Squeeze your glutes and rise until your body is straight."),
  ], mistake: t("ยกเกินจนหลังแอ่น หยุดที่เส้นตรงพอ", "Over-arching at the top. A straight line is enough.") }),
  curl: () => ({ steps: [
    t("ถือน้ำหนักแขนเหยียด ศอกอยู่กับที่ ไหล่กดลง", "Start with straight arms, elbows fixed in place and shoulders down."),
    t("งอศอกยกขึ้นโดยต้นแขนไม่ขยับ บีบไบเซ็ปด้านบน", "Curl up without moving your upper arms and squeeze at the top."),
    t("ลดลงช้าๆ 2-3 วินาทีจนแขนเหยียด", "Lower over 2-3 seconds to straight arms."),
  ], mistake: t("เหวี่ยงหลังช่วยหรือดันศอกไปข้างหน้า ให้ลดน้ำหนัก", "Swinging your back or drifting your elbows forward. Go lighter.") }),
  wrist: () => ({ steps: [
    t("วางปลายแขนบนต้นขาหรือม้านั่ง ให้ข้อมือพ้นขอบ", "Rest your forearms on your thighs or a bench with your wrists over the edge."),
    t("ขยับเฉพาะข้อมือขึ้นจนสุด", "Move only your wrists, as high as they go."),
    t("ลดลงช้าๆ จนปลายแขนยืด", "Lower slowly until your forearms stretch."),
  ], mistake: t("ใช้น้ำหนักมากจนระยะสั้นลง ท่านี้ใช้น้ำหนักเบา ทำหลายครั้ง", "Going too heavy and cutting the range. Use light weight and high reps.") }),
  pushdown: () => ({ steps: [
    t("ยืนหน้าเคเบิล ศอกแนบลำตัว ปลายแขนขนานพื้น", "Face the cable with elbows at your sides and forearms level."),
    t("กดลงจนแขนเหยียดสุด บีบหลังแขน", "Press down to fully straight arms and squeeze your triceps."),
    t("ปล่อยขึ้นช้าๆ โดยศอกอยู่ที่เดิม", "Return slowly with your elbows in the same spot."),
  ], mistake: t("ศอกกางหรือโน้มตัวกดทั้งตัว", "Letting your elbows drift or leaning your bodyweight into it.") }),
  overheadtri: () => ({ steps: [
    t("ยกน้ำหนักเหนือหัว ศอกชี้ไปข้างหน้าและแคบ เกร็งท้อง", "Hold the weight overhead, elbows forward and narrow, abs tight."),
    t("งอศอกลดลงหลังหัวจนหลังแขนยืดสุด", "Bend your elbows and lower behind your head to a full stretch."),
    t("เหยียดศอกกลับขึ้นโดยต้นแขนไม่ขยับ", "Straighten your elbows without moving your upper arms."),
  ], mistake: t("แอ่นหลังช่วย ถ้าคุมไม่อยู่ให้นั่งพิงเบาะ", "Arching your back. Sit against a bench if you can't control it.") }),
  skull: () => ({ steps: [
    t("นอนบนม้านั่ง ยกน้ำหนักเหนืออก เอนแขนไปทางหัวเล็กน้อย", "Lie on a bench with the weight over your chest, arms tilted slightly toward your head."),
    t("งอเฉพาะศอก ลดน้ำหนักลงหลังแนวหน้าผาก", "Bend only at the elbows and lower the weight just behind your forehead."),
    t("เหยียดศอกกลับขึ้นช้าๆ", "Straighten your elbows under control."),
  ], mistake: t("ศอกกางออก หรือใช้น้ำหนักที่คุมไม่ได้เหนือหน้า", "Flaring your elbows, or using a weight you can't control above your face.") }),
  kickback: () => ({ steps: [
    t("โน้มตัว หลังตรง ยกต้นแขนขนานลำตัว", "Hinge forward with a flat back and your upper arm level with your torso."),
    t("เหยียดศอกไปด้านหลังจนแขนตรง ค้างหนึ่งจังหวะ", "Straighten your elbow behind you and hold for a beat."),
    t("งอกลับช้าๆ โดยต้นแขนไม่ตก", "Bend back slowly without dropping your upper arm."),
  ], mistake: t("แกว่งทั้งแขน ให้ขยับแค่ใต้ศอก", "Swinging the whole arm. Only move below the elbow.") }),
  lateral: () => ({ steps: [
    t("ยืนตรง แขนข้างลำตัว งอศอกเล็กน้อย", "Stand tall, arms at your sides with a slight elbow bend."),
    t("ยกแขนออกข้างโดยใช้ศอกนำ จนถึงระดับไหล่", "Raise your arms out to the side, leading with your elbows, up to shoulder height."),
    t("ลดลงช้าๆ อย่าปล่อยตก", "Lower slowly instead of dropping."),
  ], mistake: t("ยักไหล่หรือเหวี่ยงตัว บ่าจะทำงานแทนไหล่ข้าง", "Shrugging or swinging makes your traps do the work.") }),
  frontraise: () => ({ steps: [
    t("ยืนตรง น้ำหนักอยู่หน้าต้นขา เกร็งท้อง", "Stand tall with the weight in front of your thighs, abs tight."),
    t("ยกแขนไปข้างหน้าจนถึงระดับไหล่", "Raise your arms forward to shoulder height."),
    t("ลดลงช้าๆ โดยตัวไม่โยก", "Lower slowly without rocking."),
  ], mistake: t("เอนหลังช่วยยก ให้ลดน้ำหนัก", "Leaning back to lift. Go lighter.") }),
  uprightrow: () => ({ steps: [
    t("จับบาร์กว้างราวไหล่ แขนเหยียดหน้าลำตัว", "Hold the bar about shoulder-width at arm's length."),
    t("ดึงขึ้นชิดตัวโดยศอกนำ จนศอกถึงระดับไหล่", "Pull up close to your body, leading with your elbows, until they reach shoulder height."),
    t("ลดลงช้าๆ", "Lower slowly."),
  ], mistake: t("จับแคบและดึงสูงเกินไหล่ อาจทำให้ไหล่เจ็บ", "A narrow grip pulled above shoulder height can irritate the shoulders.") }),
  reardelt: () => ({ steps: [
    t("โน้มตัวหรือพิงเบาะ แขนห้อยหน้าอก งอศอกเล็กน้อย", "Hinge forward or brace on a pad, arms in front of your chest with a slight bend."),
    t("กางแขนออกข้างจนระดับไหล่ คิดว่าดันมือออกไกลๆ", "Open your arms out to shoulder height, thinking about reaching wide."),
    t("กลับช้าๆ โดยคุมน้ำหนักตลอด", "Return slowly under control."),
  ], mistake: t("บีบสะบักแรงจนหลังทำงานแทน ใช้น้ำหนักเบา", "Squeezing your shoulder blades hard shifts work to your back. Keep it light.") }),
  legext: () => ({ steps: [
    t("ปรับให้เข่าตรงกับจุดหมุนเครื่อง เบาะอยู่เหนือข้อเท้า", "Line your knees up with the machine's pivot, pad just above your ankles."),
    t("เหยียดเข่าจนสุด บีบหน้าขาหนึ่งจังหวะ", "Straighten your knees fully and squeeze your quads for a beat."),
    t("ลดลงช้าๆ 2-3 วินาที", "Lower over 2-3 seconds."),
  ], mistake: t("เตะขึ้นแรงๆ ก้นลอย ให้จับที่จับแล้วคุมจังหวะ", "Kicking the weight up. Hold the handles and control the tempo.") }),
  legcurl: () => ({ steps: [
    t("ปรับให้เข่าตรงกับจุดหมุนเครื่อง เบาะอยู่ที่ข้อเท้าด้านหลัง", "Line your knees up with the pivot, pad behind your ankles."),
    t("งอเข่าดึงส้นเข้าหาก้นโดยสะโพกแนบเบาะ", "Curl your heels toward your hips, keeping your hips on the pad."),
    t("ปล่อยกลับช้าๆ จนขาเกือบเหยียด", "Return slowly until your legs are nearly straight."),
  ], mistake: t("สะโพกยกขึ้นช่วย ให้ลดน้ำหนัก", "Lifting your hips to cheat. Go lighter.") }),
  nordic: () => ({ steps: [
    t("คุกเข่าบนเบาะ ให้คนหรืออุปกรณ์ล็อกข้อเท้า ตัวตั้งตรง", "Kneel on a pad with your ankles held, body upright."),
    t("เอนไปข้างหน้าทั้งตัวให้ช้าที่สุด สะโพกไม่พับ", "Lean forward as slowly as you can without bending at the hips."),
    t("ใช้มือรับพื้น แล้วดันช่วยกลับขึ้น", "Catch yourself with your hands and push back up."),
  ], mistake: t("เริ่มหนักเกิน ท่านี้ระบมมาก เริ่มแค่ 3-5 ครั้งพอ", "Doing too many at first. It makes you very sore, so start with 3-5 reps.") }),
  calf: () => ({ steps: [
    t("วางปลายเท้าบนขอบ ให้ส้นลอยได้", "Put the balls of your feet on the edge so your heels can drop."),
    t("ลดส้นลงจนน่องยืดสุด ค้างหนึ่งจังหวะ", "Lower your heels to a full stretch and pause."),
    t("ดันขึ้นสูงสุดบนปลายเท้า บีบน่อง แล้วลดลงช้าๆ", "Rise as high as you can, squeeze, then lower slowly."),
  ], mistake: t("เด้งเร็วๆ ระยะสั้น ให้ช้าและสุดระยะ", "Bouncing short reps. Go slow and use the full range.") }),
  hipabd: () => ({ steps: [
    t("จัดท่าให้มั่น เกร็งท้อง ลำตัวนิ่ง", "Get set, brace your abs and keep your torso still."),
    t("ใช้ก้นดันขาออกจนสุดระยะที่สะโพกยังไม่บิด", "Use your glutes to move the leg as far as you can without your hips twisting."),
    t("ค้างหนึ่งจังหวะ แล้วกลับช้าๆ", "Pause for a beat, then return slowly."),
  ], mistake: t("เหวี่ยงขาหรือแอ่นหลังช่วย", "Swinging the leg or arching your back.") }),
  wallsit: () => ({ steps: [
    t("พิงหลังกับกำแพง เลื่อนตัวลงจนเข่างอ 90°", "Lean on a wall and slide down until your knees are at 90°."),
    t("กดหลังแนบกำแพง น้ำหนักลงเต็มฝ่าเท้า", "Press your back flat and spread your weight across your feet."),
    t("หายใจปกติและค้างจนครบเวลา", "Breathe normally and hold for time."),
  ], mistake: t("เอามือยันต้นขาช่วย", "Propping your hands on your thighs.") }),
  sissy: () => ({ steps: [
    t("ยืนจับที่ยึดด้วยมือข้างหนึ่ง เขย่งปลายเท้า", "Hold on to something with one hand and rise onto your toes."),
    t("ดันเข่าไปข้างหน้าพร้อมเอนตัวไปหลัง ให้เข่าถึงไหล่เป็นเส้นตรง", "Push your knees forward and lean back, keeping a straight line from knees to shoulders."),
    t("ใช้หน้าขาดึงตัวกลับขึ้น", "Use your quads to pull yourself back up."),
  ], mistake: t("ลงลึกเร็วเกิน ถ้าเข่าเจ็บให้เปลี่ยนเป็นเครื่องเหยียดเข่า", "Going too deep too soon. If your knees hurt, use the leg extension instead.") }),
  crunch: () => ({ steps: [
    t("เริ่มจากหลังล่างนิ่ง มือไม่ดึงคอ", "Start with your lower back settled and don't pull on your neck."),
    t("หายใจออก ม้วนซี่โครงเข้าหาสะโพก", "Breathe out and curl your ribs toward your hips."),
    t("ค้างหนึ่งจังหวะ แล้วคลายกลับช้าๆ", "Pause, then uncurl slowly."),
  ], mistake: t("พับที่สะโพกแทนการม้วนหน้าท้อง", "Folding at the hips instead of curling your abs.") }),
  legraise: () => ({ steps: [
    t("ห้อยตัวหรือนอนให้หลังล่างแนบ เกร็งท้อง", "Hang still, or lie with your lower back pressed down, abs tight."),
    t("ยกขาหรือเข่าขึ้นพร้อมม้วนก้นกบขึ้นตอนท้าย", "Raise your legs or knees and curl your pelvis up at the end."),
    t("ลดลงช้าๆ โดยไม่แกว่งและหลังไม่แอ่น", "Lower slowly without swinging or arching."),
  ], mistake: t("เหวี่ยงขาใช้แรงส่ง ถ้ายากไปให้งอเข่า", "Using momentum. Bend your knees if it's too hard.") }),
  plank: () => ({ steps: [
    t("วางศอกใต้ไหล่ จัดตัวเป็นเส้นตรง", "Set your elbow under your shoulder and make your body a straight line."),
    t("เกร็งท้องกับก้นพร้อมกัน เหมือนรอรับหมัด", "Tighten your abs and glutes together as if bracing for a punch."),
    t("หายใจสั้นๆ ต่อเนื่อง ค้างจนฟอร์มเริ่มเสียแล้วหยุด", "Keep breathing and stop when your form starts to go."),
  ], mistake: t("สะโพกตกหรือโด่ง ค้างสั้นแต่ตรงดีกว่านานแต่เบี้ยว", "Sagging or piking. A short straight hold beats a long crooked one.") }),
  hollow: () => ({ steps: [
    t("นอนหงาย กดหลังล่างให้แนบพื้นตลอด", "Lie on your back and keep your lower back pressed into the floor."),
    t("เหยียดแขนขาออกไปช้าๆ เท่าที่หลังยังไม่ลอย", "Reach your arms and legs out only as far as your back stays down."),
    t("หายใจออกยาวๆ ระหว่างทำ แล้วกลับช้าๆ", "Exhale fully as you go and return slowly."),
  ], mistake: t("หลังล่างลอย ให้งอเข่าหรือลดระยะ", "Letting your lower back lift. Bend your knees or shorten the reach.") }),
  rollout: () => ({ steps: [
    t("คุกเข่า จับล้อใต้ไหล่ เก็บก้นเกร็งท้อง", "Kneel with the wheel under your shoulders, glutes tucked and abs tight."),
    t("กลิ้งออกไปช้าๆ เท่าที่หลังยังไม่แอ่น", "Roll out slowly, only as far as your back stays flat."),
    t("ใช้หน้าท้องดึงกลับมาที่เดิม", "Pull back with your abs."),
  ], mistake: t("ไปไกลเกินจนหลังล่างแอ่น", "Rolling so far your lower back arches.") }),
  twist: () => ({ steps: [
    t("จัดลำตัวให้นิ่ง เกร็งท้องก่อนเริ่ม", "Set your torso and brace your abs before you move."),
    t("หมุนจากช่วงอก ไม่ใช่แกว่งแขนอย่างเดียว", "Turn from your ribcage, not just your arms."),
    t("สลับข้างช้าๆ ให้คุมได้ทุกครั้ง", "Alternate sides slowly and under control."),
  ], mistake: t("ทำเร็วจนใช้แรงเหวี่ยง", "Rushing and using momentum.") }),
  pallof: () => ({ steps: [
    t("ยืนหันข้างให้เคเบิล จับที่จับไว้หน้าอก", "Stand side-on to the cable with the handle at your chest."),
    t("ดันมือตรงไปข้างหน้าโดยไม่ให้ตัวถูกดึงหมุน", "Press your hands straight out without letting the cable turn you."),
    t("ค้าง 1-2 วินาที แล้วดึงกลับหน้าอก", "Hold for 1-2 seconds, then bring it back."),
  ], mistake: t("ลำตัวบิดตามเคเบิล ให้ลดน้ำหนัก", "Rotating toward the cable. Use less weight.") }),
  climber: () => ({ steps: [
    t("ตั้งท่าวิดพื้นแขนเหยียด มืออยู่ใต้ไหล่", "Start in a push-up position with your hands under your shoulders."),
    t("ดึงเข่าเข้าหาอกทีละข้าง", "Drive one knee toward your chest at a time."),
    t("สลับต่อเนื่องโดยสะโพกไม่เด้ง", "Keep switching without bouncing your hips."),
  ], mistake: t("ก้นโด่งขึ้นเรื่อยๆ เมื่อเริ่มเหนื่อย ให้ช้าลง", "Your hips creeping up as you tire. Slow down.") }),
  grip: () => ({ steps: [
    t("จับให้เต็มมือ ข้อมือตรง", "Take a full grip with straight wrists."),
    t("กดไหล่ลงเล็กน้อย ไม่ห้อยทิ้งข้อต่อ", "Keep your shoulders slightly pulled down instead of hanging loose."),
    t("หายใจปกติ ค้างจนครบเวลาหรือจนมือเริ่มหลุด", "Breathe normally and hold for time or until your grip starts to go."),
  ], mistake: t("กลั้นหายใจ", "Holding your breath.") }),
};

const GROUPS: Record<string, string[]> = {
  bench: ["Barbell Bench Press", "Incline Barbell Press", "Decline Barbell Press", "Dumbbell Bench Press", "Incline DB Press", "Close Grip Bench Press", "Chest Press Machine"],
  pushup: ["Push-up", "Wide Push-up", "Decline Push-up", "Diamond Push-up", "Pike Push-up"],
  dip: ["Dip", "Bench Dip"],
  fly: ["Cable Fly", "Low Cable Fly", "Dumbbell Fly", "Incline Dumbbell Fly", "Pec Deck"],
  ohp: ["Overhead Press", "Overhead Press (DB)", "Arnold Press", "Push Press", "Shoulder Press Machine"],
  landmine: ["Landmine Press"],
  bentrow: ["Barbell Row", "Pendlay Row", "T-Bar Row"],
  onerow: ["Dumbbell Row"],
  machinerow: ["Seated Cable Row", "Machine Row", "Chest Supported Row"],
  invrow: ["Australian Row"],
  facepull: ["Face Pull"],
  pulldown: ["Lat Pulldown", "Close Grip Pulldown"],
  pullup: ["Pull-up", "Wide Grip Pull-up", "Neutral Grip Pull-up", "Chin-up", "Towel Pull-up"],
  pullover: ["Straight Arm Pulldown", "Cable Pullover", "Dumbbell Pullover"],
  shrug: ["Barbell Shrug", "Dumbbell Shrug"],
  carry: ["Farmer's Walk"],
  squat: ["Barbell Squat", "Front Squat", "Box Squat", "Goblet Squat", "Smith Machine Squat"],
  legpress: ["Leg Press", "Hack Squat"],
  lunge: ["Bulgarian Split Squat", "Reverse Lunge", "Walking Lunge", "Step-up"],
  hinge: ["Romanian Deadlift", "Stiff Leg Deadlift", "Dumbbell RDL", "Good Morning", "Cable Pull Through"],
  deadlift: ["Deadlift", "Sumo Deadlift", "Rack Pull"],
  hipthrust: ["Barbell Hip Thrust", "Dumbbell Hip Thrust", "Glute Bridge", "Single Leg Glute Bridge"],
  backext: ["Back Extension"],
  curl: ["Barbell Curl", "EZ Bar Curl", "Dumbbell Curl", "Incline DB Curl", "Hammer Curl", "Preacher Curl", "Cable Curl", "Concentration Curl", "Spider Curl", "Machine Curl", "Reverse Curl", "Pronation Curl"],
  wrist: ["Wrist Curl (DB)", "Reverse Wrist Curl (DB)"],
  pushdown: ["Tricep Pushdown", "Rope Pushdown", "Machine Tricep Extension"],
  overheadtri: ["Overhead Tricep Extension", "Cable Overhead Extension"],
  skull: ["Skull Crusher"],
  kickback: ["Tricep Kickback"],
  lateral: ["Lateral Raise", "Cable Lateral Raise", "Machine Lateral Raise"],
  frontraise: ["Front Raise"],
  uprightrow: ["Upright Row"],
  reardelt: ["Rear Delt Fly", "Reverse Pec Deck"],
  legext: ["Leg Extension"],
  legcurl: ["Lying Leg Curl", "Seated Leg Curl"],
  nordic: ["Nordic Curl"],
  calf: ["Standing Calf Raise", "Seated Calf Raise", "Calf Raise", "Single Leg Calf Raise", "Leg Press Calf Raise"],
  hipabd: ["Hip Abduction Machine", "Cable Kickback"],
  wallsit: ["Wall Sit"],
  sissy: ["Sissy Squat"],
  crunch: ["Crunch", "Cable Crunch"],
  legraise: ["Hanging Leg Raise", "Hanging Knee Raise", "Lying Leg Raise", "Toes to Bar"],
  plank: ["Plank", "Side Plank"],
  hollow: ["Hollow Body Hold", "Dead Bug"],
  rollout: ["Ab Wheel Rollout"],
  twist: ["Russian Twist", "Bicycle Crunch"],
  pallof: ["Pallof Press"],
  climber: ["Mountain Climber"],
  grip: ["Dead Hang", "Wrist Isometric Hold"],
};

const BY_NAME = new Map(Object.entries(GROUPS).flatMap(([g, names]) => names.map((n) => [n, g] as const)));

/** วิธีทำของท่านี้ — รับชื่อที่ผู้ใช้พิมพ์เองได้ · undefined = ท่านอกคลัง ห้ามเดา */
export function howTo(name: string): HowTo | undefined {
  const g = BY_NAME.get(findTemplate(name)?.name ?? name);
  return g ? GUIDES[g]() : undefined;
}

/** ลิงก์ค้นวิดีโอ — ใช้การค้นหาแทนลิงก์คลิปตายตัว คลิปถูกลบแล้วลิงก์จะไม่เสีย */
export const videoUrl = (name: string): string =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${findTemplate(name)?.name ?? name} proper form`)}`;
