/* المكتبة أوفلاين: حالة واحدة في أي لحظة (مش متنزّلة / بتنزّل / جاهزة) + تنزيل صريح بالحجم. */
import { el, arNum, toast, openSheet } from "./ui.js?v=504";

const CACHE = "ec-lib-v2";
/* مسار مجلد البيانات — في النسخة الأساسية ./seed/ وفي المعاينة ../seed/ (الملف بيتعدل وقت النشر) */
const SEED_DIR = "../seed/";
/* مسارات الملفات جوه الفهرس مكتوبة "../seed/x" — بنحوّلها لنفس مجلد البيانات الفعلي */
const MAN_PREFIX = "." + "/seed/"; /* بادئة المسارات جوه الفهرس — ثابتة في النسختين */
const fileUrl = (p) => { const s = String(p || ""); return s.indexOf(MAN_PREFIX) === 0 ? SEED_DIR + s.slice(MAN_PREFIX.length) : s; };
let MAN = null;

export async function loadManifest() {
  if (MAN) return MAN;
  MAN = await fetch(SEED_DIR + "lib_manifest.json").then((r) => r.json()).catch(() => ({ files: [], total_bytes: 0 }));
  return MAN;
}

export const fmtMB = (b) => (b / 1048576).toFixed(1);

export async function libStatus() {
  const man = await loadManifest();
  let have = 0;
  if ("caches" in window) {
    const c = await caches.open(CACHE);
    for (const f of man.files) if (await c.match(fileUrl(f.path))) have++;
  }
  let at = 0;
  try { at = Number(localStorage.getItem("ec_lib_at") || 0); } catch (_) {}
  return { ready: man.files.length > 0 && have === man.files.length, have, total: man.files.length, bytes: man.total_bytes, at };
}

async function download(onProgress) {
  const man = await loadManifest();
  const c = await caches.open(CACHE);
  let done = 0, bytes = 0, missing = 0;
  for (const f of man.files) {
    const u = fileUrl(f.path);
    if (await c.match(u)) { done++; bytes += f.bytes; onProgress(done, man.files.length, bytes, man.total_bytes); continue; }
    let res;
    try { res = await fetch(u, { cache: "no-store" }); } catch (e) { throw new Error("net"); }
    if (!res.ok) { missing++; done++; onProgress(done, man.files.length, bytes, man.total_bytes); continue; }
    await c.put(u, res.clone());
    done++; bytes += f.bytes;
    onProgress(done, man.files.length, bytes, man.total_bytes);
  }
  try { localStorage.setItem("ec_lib_at", String(Date.now())); } catch (_) {}
  return { missing, total: man.files.length };
}

async function clearLib() {
  if ("caches" in window) await caches.delete(CACHE);
  try { localStorage.removeItem("ec_lib_at"); } catch (_) {}
}

/* صف في «المزيد»: حالة قصيرة، والدوس يفتح الشيت */
export function offlineRow() {
  const state = el("div", { class: "t-meta" }, "…");
  libStatus().then((s) => {
    state.textContent = s.ready ? "جاهزة على الجهاز" : `مش متنزّلة · ${fmtMB(s.bytes)} ميجا`;
  });
  return el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right", onclick: () => openOfflineSheet() },
    el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "المكتبة أوفلاين"), state));
}

export async function openOfflineSheet() {
  const s = await libStatus();
  openSheet("المكتبة أوفلاين", "", (close) => {
    const box = el("div", {});
    if (s.ready) {
      box.append(
        el("div", { class: "t-title" }, "✓ جاهزة على الجهاز"),
        el("div", { class: "t-meta", style: "margin-top:6px" },
          (s.at ? "آخر تحديث " + new Date(s.at).toLocaleDateString("ar-EG") + " · " : "") + `بتاخد ${fmtMB(s.bytes)} ميجا`),
        el("button", { class: "btn ghost block", style: "margin-top:16px", onclick: async () => { await clearLib(); close(); location.reload(); } }, "مسح"));
      return box;
    }
    const bar = el("div", { style: "height:8px;border-radius:99px;background:#e9eef4;overflow:hidden;margin:14px 0 8px" },
      el("div", { style: "height:100%;width:0%;background:var(--acc);transition:width .2s" }));
    const pct = el("div", { class: "t-meta" }, "");
    const start = el("button", { class: "btn primary block", style: "margin-top:14px" }, "نزّل المكتبة");
    box.append(
      el("div", { class: "t-meta" }, `${fmtMB(s.bytes)} ميجا — كل الأكواد والأعطال والمراجع وفهرس الموديلات وقارئ اللوحات`),
      start);
    start.addEventListener("click", async () => {
      start.remove();
      box.append(bar, pct);
      try {
        const r = await download((d, n, b, t) => {
          bar.firstChild.style.width = Math.round((b / Math.max(1, t)) * 100) + "%";
          pct.textContent = `${arNum(d)} من ${arNum(n)} · ${fmtMB(b)} من ${fmtMB(t)} ميجا`;
        });
        if (r && r.missing) {
          box.replaceChildren(
            el("div", { class: "t-title" }, "المكتبة ناقصة"),
            el("div", { class: "t-meta", style: "margin-top:6px" }, arNum(r.missing) + " ملف من " + arNum(r.total) + " مش موجود على السيرفر — جرّب تاني بعد شوية."),
            el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => { close(); openOfflineSheet(); } }, "جرّب تاني"));
          toast("المكتبة ناقصة", true);
          return;
        }
        box.replaceChildren(
          el("div", { class: "t-title" }, "✓ جاهزة على الجهاز"),
          el("div", { class: "t-meta", style: "margin-top:6px" }, `بتاخد ${fmtMB(s.bytes)} ميجا`));
        toast("المكتبة بقت أوفلاين");
      } catch (e) {
        bar.remove(); pct.remove();
        box.append(el("div", { class: "t-meta", style: "margin-top:10px" }, "وقفنا، هنكمل لما ترجع"));
        const again = el("button", { class: "btn primary block", style: "margin-top:12px" }, "كمّل التنزيل");
        again.addEventListener("click", () => { again.remove(); openOfflineSheet(); });
        box.append(again);
      }
    });
    return box;
  });
}
