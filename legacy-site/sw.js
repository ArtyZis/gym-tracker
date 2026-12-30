// เครื่องที่เคยติดตั้งแอปเก่ายังมี Service Worker เสิร์ฟของเก่าจากแคช
// ไฟล์นี้มาแทนที่ ล้างแคชแล้วถอนตัวเอง — ไม่แตะ localStorage
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) await caches.delete(k);
      await self.registration.unregister();
      for (const c of await self.clients.matchAll({ type: "window" })) c.navigate(c.url);
    })(),
  ),
);
