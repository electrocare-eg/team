const CACHE = "ec-team-v69";
const ASSETS = ["./", "./index.html", "./css/app.css", "./js/app.js", "./js/ui.js", "./js/fb.js", "./js/store.js",
  "./js/inventory.js", "./js/crm.js", "./js/sync.js", "./js/admin.js", "./js/renumber.js", "./js/nameplates.js", "./js/dx.js", "./js/codes.js", "./js/trees.js", "./js/quality.js", "./js/training.js", "./js/compressors.js", "./js/refs.js", "./js/techguide.js", "./js/models.js", "./js/eref.js", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // network-first: التحديثات تظهر على طول، والكاش للطوارئ بس
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});
