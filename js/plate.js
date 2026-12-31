/* بحث بصورة لوحة الموديل + بحث بالكود المكتوب، على فهرس seed/model_index.json (تحميل lazy).
   مفيش تخمين: ثقة عالية تفتح الموديل، متوسطة «هل تقصد»، وفشل يطلب الكود بالإيد ويسجّل مرشّح. */
import { el, arNum, appbar, emptyState, loadingState, toast, openSheet } from "./ui.js?v=172";
import { db, collection, getDocs, addDoc, doc, updateDoc, serverTimestamp } from "./fb.js?v=172";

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
  const d = await fetch("./seed/model_index.json?v=172").then((r) => r.json()).catch(() => ({ devices: {} }));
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

async function ocrImage(blobOrCanvas) {
  if (!window.Tesseract) {
    await new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
      s.onload = res; s.onerror = rej; document.head.append(s);
    });
  }
  const { data } = await window.Tesseract.recognize(blobOrCanvas, "eng");
  return (data && data.text) || "";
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
      out.replaceChildren(el("div", { class: "empty" }, ocrText ? "مفيش مطابقة — اكتب الكود بالإيد أو سجّل اللوحة." : "صوّر لوحة الموديل أو اكتب الكود."));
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
    } catch (err) { out.replaceChildren(emptyState("مقدرتش أقرا الصورة: " + (err.message || err))); }
  });

  draw();
  page.replaceChildren(
    appbar("بحث بلوحة الموديل", "#/search"),
    el("div", { class: "t-meta", style: "margin:-6px 0 10px" }, arNum(IDX.rows.length) + " موديل في الفهرس"),
    el("button", { class: "btn primary block", onclick: () => file.click() }, "صوّر اللوحة"),
    file,
    el("div", { class: "search-bar", style: "margin-top:10px" }, el("div", { class: "search" }, codeInput)),
    out);
  return page;
}

/* موديلات جهاز معيّن من الفهرس */
export async function renderModelsByDevice(deviceName) {
  const page = el("div", { class: "page" }, loadingState("جاري تحميل الموديلات…"));
  await loadIndex();
  const rows = IDX.rows.filter((r) => INDEX_DEVICE_MAP[r.device] === deviceName);
  const groups = new Map();
  for (const r of rows) { const k = r.deviceLabel || r.device; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const body = rows.length ? [...groups.entries()].sort((a, b) => b[1].length - a[1].length).map(([label, list]) =>
    el("div", {},
      el("div", { class: "t-section" }, label + " · " + arNum(list.length)),
      ...list.slice(0, 60).map((r) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => modelSheet(r) },
        el("div", { class: "ds-row" },
          el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, r.code),
          el("span", { class: "pill" }, r.brand)),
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
