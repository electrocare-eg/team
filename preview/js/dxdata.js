/* تحميل بيانات المكتبة الفنية على أجزاء.
   الملف القديم كان 4.6 ميجا بيتحمّل مرة واحدة (23 ثانية على شبكة بطيئة).
   دلوقتي: الأساس خفيف، وكل جهاز بيجيب جزئه بس لما يفتح. */

const BASE = "../seed/dx/";
const CACHE = new Map();

async function part(name) {
  if (CACHE.has(name)) return CACHE.get(name);
  const p = fetch(BASE + name + ".json?v=588")
    .then((r) => {
      if (!r.ok) { const e = new Error("data-missing"); e.code = "data-missing"; throw e; }
      return r.json();
    })
    .catch((e) => { CACHE.delete(name); throw e; });
  CACHE.set(name, p);
  return p;
}

export function loadPart(name) { return part(name); }
export function loadCore() { return part("core"); }
export function loadBrandsPart() { return part("brands"); }
export function loadCoveragePart() { return part("coverage"); }
export function loadFaultCodesPart() { return part("faultcodes"); }
export function loadDevicePart(applianceId) { return part("devices/" + encodeURIComponent(applianceId)); }
