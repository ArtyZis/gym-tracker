// สร้างไอคอนแอป + ไฟล์โลโก้สำหรับสกรีนเสื้อ จาก src/lib/brand.ts
//   node scripts/make-brand.mjs
// เสื้อ: ใช้ brand/*.svg (ขยายได้ไม่จำกัด) หรือ .png พื้นโปร่งใส 4500px
import fs from "node:fs";
import sharp from "sharp";
import { BEETLE, WORDMARK, WORDMARK_W } from "../src/lib/brand.ts";

const LIME = "#d8ff3e";
const BLACK = "#0c0e0f";
const bug = (c) => [1, -1].map((s) => `<g transform="scale(${s} 1)" fill="${c}">${BEETLE.map((d) => `<path d="${d}"/>`).join("")}</g>`).join("");
const word = (c) => WORDMARK.map((l) => `<path transform="translate(${l.x} 0)" fill="${c}" fill-rule="evenodd" d="${l.d}"/>`).join("");
const icon = (rx, k) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 180"><rect width="180" height="180" rx="${rx}" fill="${BLACK}"/><g transform="translate(90 92.5) scale(${k})">${bug(LIME)}</g></svg>\n`;

fs.writeFileSync("public/icon.svg", icon(38, 0.62));
fs.writeFileSync("public/icon-maskable.svg", icon(0, 0.47));
const png = (svg, size, out) => sharp(Buffer.from(svg), { density: 400 }).resize(size).png().toFile(out);
await png(icon(38, 0.62), 192, "public/icon-192.png");
await png(icon(38, 0.62), 512, "public/icon-512.png");
await png(icon(0, 0.47), 512, "public/icon-maskable-512.png");
await png(icon(0, 0.6), 180, "public/apple-touch-icon.png");

fs.mkdirSync("brand", { recursive: true });
const k = 260 / WORDMARK_W;
const full = (c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-135 -135 270 405">${bug(c)}<g transform="translate(-130 160) scale(${k})">${word(c)}</g></svg>\n`;
const mark = (c) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-128 -133 256 256">${bug(c)}</svg>\n`;
for (const [n, c] of [["lime", LIME], ["white", "#ffffff"], ["black", "#000000"]]) {
  fs.writeFileSync(`brand/dynast-shirt-${n}.svg`, full(c));
  fs.writeFileSync(`brand/dynast-mark-${n}.svg`, mark(c));
  await sharp(Buffer.from(full(c)), { density: 1200 }).resize({ width: 4500 }).png().toFile(`brand/dynast-shirt-${n}.png`);
}
