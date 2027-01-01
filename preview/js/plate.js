/* بحث بصورة لوحة الموديل + بحث بالكود المكتوب، على فهرس seed/model_index.json (تحميل lazy).
   مفيش تخمين: ثقة عالية تفتح الموديل، متوسطة «هل تقصد»، وفشل يطلب الكود بالإيد ويسجّل مرشّح. */
import { el, arNum, appbar, emptyState, loadingState, toast, openSheet } from "./ui.js?v=prev12";
import { db, collection, getDocs, addDoc, doc, updateDoc, serverTimestamp } from "./fb.js?v=prev12";
import { openOfflineSheet } from "./offline.js?v=prev12";

const NORM = (s) => String(s || "").toUpperCase()
  .replace(/[OQ]/g, "0").replace(/[IL]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/Z/g, "2")
  .replace(/[^A-Z0-9]/g, "");

export const INDEX_DEVICE_MAP = {
  fridge_home: "ثلاجة", fridge_display: "فريزر عرض", freezer_chest: "ديب فريزر", freezer_upright: "ديب فريزر",
  water_cooler: "مبرد مياه", minibar: "ثلاجة", washer_front: "غسالة ملابس", washer_top: "غسالة ملابس",
  washer_twin: "غسالة ملابس", dryer: "مجفف", cooker: "بوتاجاز وفرن", oven_electric: "بوتاجاز وفرن",
  oven_builtin: "بوتاجاز وفرن", microwave: "ميكروويف", hob_gas: "بوتاجاز وفرن", hob_electric: "بوتاجاز وفرن",
  hood: "بوتاجاز وفرن", dishwasher: "غسالة أطباق", heater_gas: "سخان", heater_electric: "سخان",
  vacuum: "أجهزة صغيرة", mixer: "أجهزة صغيرة", chopper: "أجهزة صغيرة", coffee: "أجهزة صغيرة",
  screens: "أجهزة صغيرة", air_cooler: "أجهزة صغيرة"
};

let IDX = null;
export async function loadIndex() {
  if (IDX) return IDX;
  const d = await fetch("../seed/model_index.json?v=prev12").then((r) => r.json()).catch(() => ({ devices: {} }));
  const rows = [];
  for (const [key, dev] of Object.entries(d.devices || {})) {
    for (const [brand, list] of Object.entries((dev && dev.brands) || {})) {
      for (const m of list || []) rows.push({
        code: m.code || "", brand, device: key, deviceLabel: (dev && dev.label_ar) || key,
        attrs: m.attrs || {}, sources: m.sources || [], n: m.n_domains || 0
      });
    }
  }
  const byNorm = new Map();
  for (const r of rows) { const k = NORM(r.code); if (k && !byNorm.has(k)) byNorm.set(k, []); if (k) byNorm.get(k).push(r); }
  IDX = { rows, byNorm, devices: d.devices || {} };
  try { await mergeConfirmed(); } catch (e) {}
  return IDX;
}

async function mergeConfirmed() {
  const snap = await getDocs(collection(db, "settings"));
  snap.forEach((s) => {
    const v = s.data() || {};
    if (v.kind !== "plate_candidate" || v.status !== "confirmed" || !v.code) return;
    const row = { code: v.code, brand: v.brand || "—", device: v.device || "", deviceLabel: v.deviceLabel || v.device || "", attrs: { capacity_raw: v.size || "" }, sources: [], n: 0, confirmed: true };
    const k = NORM(row.code);
    if (!k || IDX.byNorm.has(k)) return;
    IDX.byNorm.set(k, [row]); IDX.rows.push(row);
  });
}

function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length;
  if (!m || !n) return Math.max(m, n);
  let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

function scoreToken(tok) {
  const k = NORM(tok);
  if (k.length < 4) return [];
  const out = [];
  const exact = IDX.byNorm.get(k);
  if (exact) { for (const r of exact) out.push({ row: r, score: 100, how: "exact" }); return out; }
  for (const [key, rows] of IDX.byNorm) {
    if (key.startsWith(k) || k.startsWith(key)) { for (const r of rows) out.push({ row: r, score: 72, how: "prefix" }); continue; }
    if (key.includes(k) || k.includes(key)) { for (const r of rows) out.push({ row: r, score: 58, how: "part" }); continue; }
    if (Math.abs(key.length - k.length) <= 3) {
      const d = lev(k, key);
      if (d <= 1) { for (const r of rows) out.push({ row: r, score: 92, how: "near1" }); }
      else if (d === 2) { for (const r of rows) out.push({ row: r, score: 78, how: "near2" }); }
    }
  }
  return out;
}

export function matchText(text) {
  if (!IDX) return [];
  const toks = String(text || "").split(/[^A-Za-z0-9\-\/]+/).filter((t) => t.length >= 4 && /[0-9]/.test(t));
  const pairs = [];
  for (let i = 0; i < toks.length - 1; i++) pairs.push(toks[i] + toks[i + 1]);
  const all = [...toks, ...pairs];
  const best = new Map();
  for (const t of all) for (const hit of scoreToken(t)) {
    const cur = best.get(hit.row.code);
    if (!cur || hit.score > cur.score) best.set(hit.row.code, { ...hit, tok: t });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, 6);
}

const conf = (s) => (s >= 92 ? "high" : s >= 58 ? "mid" : "low");

function resultCard(hit, onPick) {
  const c = conf(hit.score);
  return el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => onPick(hit) },
    el("div", { class: "ds-row" },
      el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, hit.row.code),
      el("span", { class: "pill " + (c === "high" ? "done" : c === "mid" ? "work" : "") }, c === "high" ? "مطابقة" : c === "mid" ? "قريب" : "احتمال")),
    el("div", { class: "t-meta", dir: "auto" }, [hit.row.brand, hit.row.deviceLabel, (hit.row.attrs && hit.row.attrs.capacity_raw) || ""].filter(Boolean).join(" · ")));
}

function modelSheet(row) {
  const src = (row.sources || []).slice(0, 3);
  openSheet(row.code, [row.brand, row.deviceLabel].filter(Boolean).join(" · "), () => el("div", {},
    el("div", { class: "ds-card" },
      el("div", { class: "t-meta" }, "الكود"),
      el("div", { class: "t-title", dir: "ltr" }, row.code)),
    row.attrs && Object.keys(row.attrs).length ? el("div", { class: "ds-card" },
      ...Object.entries(row.attrs).map(([k, v]) => el("div", { class: "t-meta", dir: "auto", style: "margin-top:4px" },
        el("b", {}, ({ capacity_raw: "السعة", type_tags: "النوع" })[k] || k) + ": " + (Array.isArray(v) ? v.join(" · ") : v)))) : null,
    row.device ? el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/dx/" + encodeURIComponent(row.deviceLabel); } },
      el("div", { class: "t-title" }, "المحتوى الفني للجهاز"), el("div", { class: "t-meta" }, row.deviceLabel)) : null));
}

const OCR_BASE = "./vendor/ocr/";

function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = OCR_BASE + "tesseract.min.js";
    s.onload = () => res(window.Tesseract);
    s.onerror = () => rej(new Error("قارئ اللوحات مش محمّل"));
    document.head.append(s);
  });
}

/* تحضير الصورة قبل القراءة: تكبير + تدرج رمادي + تباين */
function prepCanvas(src, targetW = 1800) {
  const sc = Math.max(1, targetW / Math.max(1, src.width));
  const c = document.createElement("canvas");
  c.width = Math.round(src.width * sc);
  c.height = Math.round(src.height * sc);
  const ctx = c.getContext("2d");
  ctx.drawImage(src, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  let min = 255, max = 0;
  const gray = new Uint8ClampedArray(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0;
    gray[j] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }
  const span = Math.max(1, max - min);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const v = Math.min(255, Math.max(0, ((gray[j] - min) * 255) / span));
    d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

async function ocrImage(blobOrCanvas) {
  const T = await loadTesseract();
  const src = blobOrCanvas instanceof HTMLCanvasElement ? blobOrCanvas : await downscale(blobOrCanvas);
  const prep = prepCanvas(src);
  const opts = {
    workerPath: OCR_BASE + "worker.min.js",
    corePath: OCR_BASE + "tesseract-core-simd-lstm.wasm.js",
    langPath: OCR_BASE,
    gzip: true,
    logger: () => {},
  };
  let best = { text: "", conf: -1 };
  for (const psm of ["6", "11"]) {
    const worker = await T.createWorker("eng", 1, opts);
    try {
      await worker.setParameters({ tessedit_pageseg_mode: psm, tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-/." });
      const { data } = await worker.recognize(prep);
      const conf = (data && data.confidence) || 0;
      if (conf > best.conf) best = { text: (data && data.text) || "", conf };
    } catch (_) {}
    try { await worker.terminate(); } catch (_) {}
  }
  return best.text;
}

function downscale(file, max = 1400) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const sc = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      res(c);
    };
    img.src = URL.createObjectURL(file);
  });
}

export async function renderPlateSearch() {
  const page = el("div", { class: "page" }, loadingState("جاري تجهيز الفهرس…"));
  await loadIndex();
  let results = [], ocrText = "", lastCanvas = null;

  const out = el("div", {});
  const codeInput = el("input", { type: "text", placeholder: "اكتب كود الموديل (مثال: RDNE500E12DS)", dir: "ltr",
    oninput: (e) => { const v = e.target.value.trim(); if (v.length >= 4) { results = matchText(v); draw(); } } });
  const file = el("input", { type: "file", accept: "image/*", capture: "environment", style: "display:none" });

  const saveCandidate = (code) => {
    openSheet("تسجيل اللوحة", "الكود مش في الفهرس — سجّله وبلال يراجعه", (close) => {
      const brand = el("input", { placeholder: "الماركة" });
      const dev = el("select", {}, ...Object.entries(IDX.devices).map(([k, v]) => el("option", { value: k }, (v && v.label_ar) || k)));
      const size = el("input", { placeholder: "المقاس / السعة" });
      const cd = el("input", { value: code || "", dir: "ltr" });
      const btn = el("button", { class: "btn primary block", style: "margin-top:10px" }, "حفظ للمراجعة");
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          let photo = "";
          if (lastCanvas) { const c = document.createElement("canvas"); const sc = Math.min(1, 700 / Math.max(lastCanvas.width, lastCanvas.height)); c.width = lastCanvas.width * sc; c.height = lastCanvas.height * sc; c.getContext("2d").drawImage(lastCanvas, 0, 0, c.width, c.height); photo = c.toDataURL("image/jpeg", 0.6); }
          await addDoc(collection(db, "settings"), { kind: "plate_candidate", code: cd.value.trim(), brand: brand.value.trim(), device: dev.value, deviceLabel: (IDX.devices[dev.value] || {}).label_ar || dev.value, size: size.value.trim(), ocr_text: ocrText.slice(0, 800), photo, status: "pending", createdAt: serverTimestamp() });
          close(); toast("اتسجل — مستني المراجعة");
        } catch (e) { btn.disabled = false; toast("مقدرتش أحفظ: " + (e.message || e.code), true); }
      });
      return el("div", {},
        el("div", { class: "t-meta", style: "margin-bottom:8px" }, "الحقول اللي مش عارفها سيبها فاضية."),
        el("div", { class: "field" }, el("label", {}, "الماركة"), brand),
        el("div", { class: "field" }, el("label", {}, "الجهاز"), dev),
        el("div", { class: "field" }, el("label", {}, "المقاس/السعة"), size),
        el("div", { class: "field" }, el("label", {}, "الكود"), cd),
        btn);
    });
  };

  const draw = () => {
    const high = results.filter((r) => conf(r.score) === "high");
    const mid = results.filter((r) => conf(r.score) === "mid");
    if (!results.length) {
      if (!IDX.rows.length) {
        out.replaceChildren(el("div", { class: "empty" },
          el("div", { class: "t-title" }, "الفهرس مش محمّل"),
          el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => openOfflineSheet() }, "نزّل المكتبة")));
        return;
      }
      if (!ocrText && !codeInput.value.trim()) { out.replaceChildren(); return; }
      out.replaceChildren(el("div", { class: "empty" },
        el("div", { class: "t-title" }, ocrText ? "مقدرتش أطابق اللوحة" : "مفيش موديل بالكود ده"),
        el("button", { class: "btn ghost block", style: "margin-top:12px", onclick: () => file.click() }, "جرّب تصوّر اللوحة"),
        el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => saveCandidate(codeInput.value.trim() || ocrText) }, "أضف الموديل")));
      return;
    }
    out.replaceChildren(
      high.length ? el("div", { class: "t-section" }, "مطابقة") : null,
      ...high.map((h) => resultCard(h, (x) => modelSheet(x.row))),
      mid.length ? el("div", { class: "t-section" }, "هل تقصد؟") : null,
      ...mid.slice(0, 3).map((h) => resultCard(h, (x) => modelSheet(x.row))),
      !high.length && !mid.length ? el("button", { class: "ds-card tap block", style: "width:100%;text-align:center", onclick: () => saveCandidate(ocrText) }, "سجّل اللوحة دي للمراجعة") : null);
  };

  file.addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    out.replaceChildren(loadingState("جاري قراءة الصورة…"));
    try {
      lastCanvas = await downscale(f);
      ocrText = await ocrImage(lastCanvas);
      results = matchText(ocrText);
      draw();
    } catch (err) { out.replaceChildren(emptyState("مقدرتش أقرا الصورة — جرّب تصوير تاني في نور أحسن."));
      console.warn("ocr", err); }
  });

  draw();
  const recent = el("div", {});
  const drawRecent = () => {
    let list = [];
    try { list = JSON.parse(localStorage.getItem("ec_plate_recent") || "[]"); } catch (_) {}
    recent.replaceChildren(...(list.length ? [
      el("div", { class: "t-section" }, "آخر موديلات بحثت عنها"),
      ...list.slice(0, 5).map((code) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right",
        onclick: () => { codeInput.value = code; results = matchText(code); draw(); } },
        el("div", { class: "t-title", dir: "ltr", style: "text-align:right" }, code)))
    ] : []));
  };
  const remember = (code) => {
    if (!code) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem("ec_plate_recent") || "[]"); } catch (_) {}
    list = [code, ...list.filter((x) => x !== code)].slice(0, 5);
    try { localStorage.setItem("ec_plate_recent", JSON.stringify(list)); } catch (_) {}
    drawRecent();
  };
  const origDraw = draw;
  codeInput.addEventListener("change", () => remember(codeInput.value.trim().toUpperCase()));
  codeInput.placeholder = "صوّر لوحة الموديل أو اكتب الكود";
  drawRecent();
  page.replaceChildren(
    appbar("بحث بلوحة الموديل", "#/search"),
    el("div", { class: "search-bar" }, el("div", { class: "search" }, codeInput)),
    el("button", { class: "btn primary block", style: "margin:10px 0 4px", onclick: () => file.click() }, "صوّر اللوحة"),
    file,
    out,
    recent);
  return page;
}

/* موديلات جهاز معيّن من الفهرس */
/* اسم الماركة بالعربي من سجل الماركات (المصدر الوحيد للأسماء) — اللاتيني بيفضل لو مفيش عربي */
let BRAND_AR = null;
async function brandNames() {
  if (BRAND_AR) return BRAND_AR;
  const map = new Map();
  try {
    const reg = await fetch("../seed/brand_registry.json?v=prev12").then((r) => r.json());
    for (const b of reg.brands || []) {
      if (b.status !== "visible" || !b.name_ar) continue;
      for (const k of [b.name_en, ...(b.aliases || [])]) {
        const key = String(k || "").trim().toUpperCase();
        if (key && !map.has(key)) map.set(key, b.name_ar);
      }
    }
  } catch (e) {}
  BRAND_AR = map;
  return map;
}
const brandAr = (map, raw) => {
  const key = String(raw || "").trim().toUpperCase();
  if (map.has(key)) return map.get(key);
  const head = key.split("/")[0].trim();
  return map.get(head) || String(raw || "");
};

export async function renderModelsByDevice(deviceName) {
  const page = el("div", { class: "page" }, loadingState("جاري تحميل الموديلات…"));
  await loadIndex();
  const BN = await brandNames();
  const rows = IDX.rows.filter((r) => INDEX_DEVICE_MAP[r.device] === deviceName);
  const groups = new Map();
  for (const r of rows) { const k = r.deviceLabel || r.device; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const body = rows.length ? [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([label, list]) =>
    el("div", {},
      el("div", { class: "t-section" }, label + " · " + arNum(list.length)),
      ...list.map((r) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => modelSheet(r) },
        el("div", { class: "ds-row" },
          el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, r.code),
          el("span", { class: "pill" }, brandAr(BN, r.brand))),
        el("div", { class: "t-meta", dir: "auto" }, [r.attrs && r.attrs.capacity_raw, (r.attrs && (r.attrs.type_tags || []).join(" · ")) || ""].filter(Boolean).join(" · "))))))
    : [emptyState("مفيش موديلات في الفهرس للجهاز ده.")];
  page.replaceChildren(appbar("موديلات " + deviceName, "#/techguide"), el("div", { class: "t-meta", style: "margin:-6px 0 10px" }, arNum(rows.length) + " موديل"), ...body);
  return page;
}

/* شاشة مراجعة المرشحين */
export async function renderPlateReview() {
  const page = el("div", { class: "page" }, loadingState());
  const rows = [];
  try {
    const snap = await getDocs(collection(db, "settings"));
    snap.forEach((s) => { const v = s.data() || {}; if (v.kind === "plate_candidate") rows.push({ id: s.id, ...v }); });
  } catch (e) {}
  const pending = rows.filter((r) => r.status !== "confirmed" && r.status !== "rejected");
  const body = pending.length ? pending.map((r) => el("div", { class: "ds-card" },
    el("div", { class: "ds-row" }, el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, r.code || "بدون كود"),
      el("span", { class: "pill work" }, "مستني مراجعة")),
    el("div", { class: "t-meta", dir: "auto" }, [r.brand, r.deviceLabel || r.device, r.size].filter(Boolean).join(" · ")),
    r.photo ? el("img", { src: r.photo, style: "width:100%;border-radius:10px;margin-top:8px" }) : null,
    el("div", { class: "row", style: "gap:8px;margin-top:8px" },
      el("button", { class: "btn primary sm", onclick: async (e) => {
        e.target.disabled = true;
        await updateDoc(doc(db, "settings", r.id), { status: "confirmed", confirmedAt: serverTimestamp() });
        toast("اتأكد واتضاف للفهرس"); location.reload();
      } }, "تأكيد"),
      el("button", { class: "btn ghost sm", onclick: async (e) => {
        e.target.disabled = true;
        await updateDoc(doc(db, "settings", r.id), { status: "rejected", confirmedAt: serverTimestamp() });
        location.reload();
      } }, "رفض")))) : [emptyState("مفيش لوحات مستنية مراجعة.")];
  page.replaceChildren(appbar("مراجعة اللوحات", "#/more"), ...body);
  return page;
}
