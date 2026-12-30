// เครื่องหมายของแบรนด์: ทั่งตีเหล็กกับประกายไฟ — ใช้ในหัวแอป (ไอคอนบนหน้าจอโฮมใช้ทรงเดียวกัน ดู public/icon.svg)
export default function ForgeMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <path d="M4 20h9v-3h29v5c-6 0-10 3-11 8h2.5l3 8h-25l3-8H17c0-4-2-6-5-6-4 0-7-1-8-4z" fill="var(--ink)" />
      <path d="M27 3l2 6 6-2-4 5h-9l-4-5 6 2z" fill="var(--acc)" />
    </svg>
  );
}
