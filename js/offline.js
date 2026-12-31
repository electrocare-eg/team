/* المكتبة أوفلاين: تنزيل صريح بحجم معروف، شريط تقدم، إكمال بعد القطع، وحالة جاهزية. */
import { el, arNum, toast } from "./ui.js?v=178";

const CACHE = "ec-lib-v2";
let MAN = null;

export async function loadManifest() {
  if (MAN) return MAN;
  MAN = await fetch("./seed/lib_manifest.json").then((r) => r.json()).catch(() => ({ files: [], total_bytes: 0 }));
  return MAN;
}

export const fmtMB = (bytes) => (bytes / 1048576).toFixed(1);

async function haveAll(man) {
  if (!("caches" in window)) return 0;
  const c = await caches.open(CACHE);
  let n = 0;
  for (const f of man.files) if (await c.match(f.path)) n++;
  return n;
}

export async function downloadLibrary(onProgress) {
  const man = await loadManifest();
  const c = await caches.open(CACHE);
  let done = 0, bytes = 0;
  for (const f of man.files) {
    if (await c.match(f.path)) { done++; bytes += f.bytes; onProgress && onProgress(done, man.files.length, bytes, man.total_bytes); continue; }
    const res = await fetch(f.path, { cache: "no-store" });
    if (!res.ok) throw new Error("فشل تنزيل " + f.path);
    await c.put(f.path, res.clone());
    done++; bytes += f.bytes;
    onProgress && onProgress(done, man.files.length, bytes, man.total_bytes);
  }
  try { localStorage.setItem("ec_lib_at", String(Date.now())); } catch (_) {}
  return { done, bytes };
}

export async function clearLibrary() {
  if ("caches" in window) await caches.delete(CACHE);
  try { localStorage.removeItem("ec_lib_at"); } catch (_) {}
}

export async function renderOffline() {
  const man = await loadManifest();
  const page = el("div", { class: "page" });
  const total = man.total_bytes;
  const have = await haveAll(man);
  const ready = have === man.files.length;
  let at = 0;
  try { at = Number(localStorage.getItem("ec_lib_at") || 0); } catch (_) {}

  const bar = el("div", { style: "height:8px;border-radius:99px;background:#e9eef4;overflow:hidden;margin:12px 0 8px" },
    el("div", { style: `height:100%;width:${ready ? 100 : Math.round((have / Math.max(1, man.files.length)) * 100)}%;background:var(--acc);transition:width .2s` }));
  const note = el("div", { class: "t-meta" }, ready ? "كل الملفات على الجهاز" : have ? `نزّلت ${arNum(have)} من ${arNum(man.files.length)} ملف` : "لسه ماتنزّلتش");
  const stateTitle = el("div", { class: "t-title" }, ready ? "جاهزة على الجهاز" : "مش متنزّلة");
  const btn = el("button", { class: "btn primary block" }, ready ? "المكتبة جاهزة" : `نزّل المكتبة للاستخدام أوفلاين (${fmtMB(total)} ميجا)`);

  btn.addEventListener("click", async () => {
    if (btn.disabled) return;
    btn.disabled = true;
    btn.textContent = "بننزّل…";
    try {
      const r = await downloadLibrary((d, n, b, t) => {
        bar.firstChild.style.width = Math.round((b / Math.max(1, t)) * 100) + "%";
        note.textContent = `بننزّل ${arNum(d)} من ${arNum(n)} · ${fmtMB(b)} من ${fmtMB(t)} ميجا`;
      });
      note.textContent = "كل الملفات على الجهاز";
      stateTitle.textContent = "جاهزة على الجهاز";
      btn.textContent = "المكتبة جاهزة";
      toast("المكتبة بقت أوفلاين");
    } catch (e) {
      note.textContent = "التنزيل اتقطع — دوس تاني وهو يكمل من حيث وقف";
      btn.disabled = false;
      btn.textContent = "كمّل التنزيل";
    }
  });

  const parts = [
    el("div", { class: "t-section", style: "margin-top:8px" }, "المكتبة أوفلاين"),
    el("div", { class: "ds-card" },
      stateTitle,
      note, bar,
      el("div", { class: "t-meta" }, `الحجم ${fmtMB(total)} ميجا — كل الأكواد والأعطال والمراجع وفهرس الموديلات وقارئ اللوحات.`),
      at ? el("div", { class: "t-meta" }, "آخر تنزيل: " + new Date(at).toLocaleDateString("ar-EG")) : null,
      el("div", { style: "margin-top:12px" }, btn)),
    ready ? el("button", { class: "btn ghost block", onclick: async () => { await clearLibrary(); location.reload(); } }, "امسح المكتبة من الجهاز") : null,
  ];
  page.append(...parts.filter(Boolean));
  return page;
}
