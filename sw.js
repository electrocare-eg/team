const CACHE = "ec-team-v488";
const ASSETS = ["./",
  "./index.html",
  "./css/app.css",
  "./fonts/cairo-arabic.woff2",
  "./fonts/cairo-latin.woff2",
  "./js/admin.js",
  "./js/aht.js",
  "./js/app.js",
  "./js/audit.js",
  "./js/boot.js",
  "./js/cache.js",
  "./js/chat.js",
  "./js/codes.js",
  "./js/compressors.js",
  "./js/crm.js",
  "./js/custody.js",
  "./js/devices.js",
  "./js/diagnose.js",
  "./js/dx.js",
  "./js/env.js",
  "./js/eref.js",
  "./js/faults.js",
  "./js/fb.config.prod.js",
  "./js/fb.config.test.js",
  "./js/fb.js",
  "./js/inventory.js",
  "./js/measure.js",
  "./js/models.js",
  "./js/money.js",
  "./js/nameplates.js",
  "./js/nav.js",
  "./js/ocr.js",
  "./js/offline.js",
  "./js/plate.js",
  "./js/quality.js",
  "./js/reconcile.js",
  "./js/refdx.js",
  "./js/refs.js",
  "./js/renumber.js",
  "./js/requests.js",
  "./js/roles.js",
  "./js/settings.js",
  "./js/store.js",
  "./js/sync.js",
  "./js/team.js",
  "./js/techguide.js",
  "./js/textfix.js",
  "./js/training.js",
  "./js/tree.js",
  "./js/trees.js",
  "./js/ui.js",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./seed/lib_manifest.json",
  "./seed/diag/kb_index.json",
  "./seed/diag/kb_extra.json",
  "./seed/diag/kb_causes.json",
  "./seed/diag/kb_codes.json",
  "./seed/diag/kb_measure.json",
  "./seed/diag/kb_curves.json",
  "./seed/diag/kb_sensors.json",
  "./seed/diag/diag/ac.json",
  "./seed/diag/diag/ch.json",
  "./seed/diag/diag/chest_freezer.json",
  "./seed/diag/diag/coffee.json",
  "./seed/diag/diag/cooker_gas.json",
  "./seed/diag/diag/display.json",
  "./seed/diag/diag/dr.json",
  "./seed/diag/diag/dw.json",
  "./seed/diag/diag/front.json",
  "./seed/diag/diag/hb.json",
  "./seed/diag/diag/hd.json",
  "./seed/diag/diag/hob.json",
  "./seed/diag/diag/home.json",
  "./seed/diag/diag/kn.json",
  "./seed/diag/diag/minibar.json",
  "./seed/diag/diag/mw.json",
  "./seed/diag/diag/oven_builtin.json",
  "./seed/diag/diag/oven_electric.json",
  "./seed/diag/diag/top.json",
  "./seed/diag/diag/tv.json",
  "./seed/diag/diag/twin.json",
  "./seed/diag/diag/upright_freezer.json",
  "./seed/diag/diag/vc.json",
  "./seed/diag/diag/wc.json",
  "./seed/diag/diag/wh_electric.json",
  "./seed/diag/diag/wh_gas.json",
  "./seed/diag/kb_groups.json",
  "./seed/diag/brand_schools.json",
  "./seed/diag/device_name_map.json",
  "./seed/diag/kb_tiers.json",
  "./seed/diag/lib_index.json"];
let NETBLOCK = false;
self.addEventListener("message", (e) => { if (e.data && typeof e.data.netblock === "boolean") NETBLOCK = e.data.netblock; });
const IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !k.startsWith("ec-lib-")).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
/* بحث في الكاش بثلاث محاولات: نفس الطلب، ثم تجاهل الـquery، ثم المسار وحده */
function cacheFind(req) {
  const u = new URL(req.url);
  const bare = u.origin + u.pathname;
  return caches.match(req)
    .then((r) => r || caches.match(req, { ignoreSearch: true }))
    .then((r) => r || caches.match(bare));
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (NETBLOCK) {
    // وضع اختبار «مفيش شبكة»: الكاش بس، أي طلب شبكة يفشل
    e.respondWith(cacheFind(e.request).then((r) => r || new Response("offline", { status: 504 })));
    return;
  }
  const isImg = IMG.test(url.pathname);
  if (isImg) {
    // الصور: كاش أول — أول فتحة تنزّلها وتبقى أوفلاين بعد كده
    e.respondWith(caches.open(CACHE).then((c) => c.match(e.request).then((hit) =>
      hit || fetch(e.request).then((res) => { if (res && res.ok) c.put(e.request, res.clone()); return res; }))));
    return;
  }
  // الباقي: شبكة أول والكاش للطوارئ، وأي ملف اتفتح بيتحفظ
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => cacheFind(e.request).then((r) => r || caches.match("./index.html")))
  );
});
