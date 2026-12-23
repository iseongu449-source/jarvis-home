/* 화면 파일만 보관: 인터넷이 되면 새것, 안 되면 보관한 것. 데이터(노트북·ntfy)는 건드리지 않음 */
const NAME = "jarvis-home";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));
self.addEventListener("fetch", (e) => {
  if (e.request.url.includes("/home.txt") || e.request.method !== "GET" || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const box = await caches.open(NAME);
    try {
      const fresh = await fetch(e.request, { cache: "no-cache" });
      if (fresh.ok) await box.put(e.request, fresh.clone());
      return fresh;
    } catch (error) {
      return (await box.match(e.request)) || (await box.match("./")) || Response.error();
    }
  })());
});
