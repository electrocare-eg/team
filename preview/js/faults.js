/* صفحة الأجهزة: جهاز → ماركة → (مجموعة موديل لاحقًا) → أكواد الأعطال.
   كل البيانات من seed/diag/kb_index.json المحلي. مفيش أي طلب شبكة وقت الاستخدام. */
import { el, arNum, appbar, emptyState, loadingState } from "./ui.js?v=577";
import { norm } from "./chat.js?v=577";

let IDX = null, IDXP = null, MAP = null, MAPP = null, PTS = null, PTSP = null;

/* أنواع القطع المتوقعة لكل (عائلة عطل + جهاز) — من نتيجة الشجرة نفسها، مش من فهرس الأكواد */
function kbParts() {
  if (PTS) return Promise.resolve(PTS);
  if (!PTSP) {
    PTSP = fetch("../seed/diag/symptoms.json?v=577")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        const map = new Map(); /* "machine|key" -> Map(type -> library_parts) */
        for (const sy of j.symptoms || []) {
          const key = String(sy.id || "").split("-").slice(2).join("-");
          if (!key) continue;
          for (const machine of sy.machines || []) {
            const mk = machine + "|" + key;
            if (!map.has(mk)) map.set(mk, new Map());
            const bucket = map.get(mk);
            for (const nd of Object.values(sy.nodes || {})) {
              if (nd.type !== "result") continue;
              for (const t of nd.part_types || []) {
                const name = t && t.type;
                if (!name) continue;
                const n = Number(t.library_parts || 0);
                bucket.set(name, Math.max(bucket.get(name) || 0, n));
              }
            }
          }
        }
        PTS = map;
        return PTS;
      })
      .catch(() => { PTSP = null; return null; });
  }
  return PTSP;
}

/* خريطة توحيد أسماء الأجهزة — من الباندل، ممنوع أي دمج من عندي */
function kbMap() {
  if (MAP) return Promise.resolve(MAP);
  if (!MAPP) {
    MAPP = fetch("../seed/diag/device_name_map.json?v=577")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        const byName = new Map();
        for (const v of j.variants || []) byName.set(v.name, v.canonical_id);
        const labels = new Map();
        for (const c of j.canonical_devices || []) labels.set(c.id, c.label_ar || c.id);
        MAP = { byName, labels, variants: j.variants || [] };
        return MAP;
      })
      .catch(() => { MAPP = null; return null; });
  }
  return MAPP;
}

let REG = null, REGP = null;

/* سجل الماركات المعروف (310) — بنستخدمه بس لتعليم اللي لسه مفيش له أكواد، مش لتأليف بيانات */
function kbReg() {
  if (REG) return Promise.resolve(REG);
  if (!REGP) {
    REGP = fetch("../seed/brand_registry.json?v=577")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        REG = Array.isArray(j.brands) ? j.brands : [];
        return REG;
      })
      .catch(() => { REGP = null; return null; });
  }
  return REGP;
}

/* مقارنة أسماء ماركات: تطابق بعد التنظيف، أو فرق حرفين بحد أقصى في الأسماء الطويلة
   (السجل بيسمي جورنجي والفهرس جورينيه — نفس الماركة) */
const arKey = (t) => String(t || "").toLowerCase().replace(/[\u064B-\u0652\u0640\s.\-_&/]/g, "").replace(/ى/g, "ي").replace(/ة/g, "ه");
const lev = (a, b) => {
  if (a === b) return 0;
  if (!a.length || !b.length) return Math.max(a.length, b.length);
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
};
const skel = (t) => arKey(t).replace(/[اويىه]/g, "");
const sameBrand = (a, b) => {
  const x = arKey(a), y = arKey(b);
  if (!x || !y) return false;
  if (x === y) return true;
  if (Math.min(x.length, y.length) >= 5 && lev(x, y) <= 2) return true;
  /* نفس الاسم باختلاف حروف العلة والهاء (جورنجي / جورينيه) */
  const sx = skel(a), sy = skel(b);
  return sx.length >= 3 && sy.length >= 3 && (sx.startsWith(sy) || sy.startsWith(sx));
};

function kbIdx() {
  if (IDX) return Promise.resolve(IDX);
  if (!IDXP) {
    IDXP = fetch("../seed/diag/kb_index.json?v=577")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!j) return null;
        const f = j.fields || [];
        const c = {};
        f.forEach((n, i) => { c[n] = i; });
        const at = (r, n) => (c[n] != null && r[c[n]] != null ? String(r[c[n]]) : "");
        IDX = (j.codes || []).map((r) => ({
          brand: at(r, "brand"),
          code: at(r, "code"),
          meaning: at(r, "meaning_ar"),
          device: at(r, "device"),
          symptom: at(r, "symptom_key"),
          isFault: at(r, "is_fault") === "1",
          how: at(r, "how_to_exit"),
          note: at(r, "note"),
          action: at(r, "machine_action"),
          reset: at(r, "reset"),
          kind: at(r, "kind"),
          model: at(r, "model"),
        })).filter((x) => x.brand && x.code);
        return IDX;
      })
      .catch(() => { IDXP = null; return null; });
  }
  return IDXP;
}

const symLabel = (k) => {
  const m = {
    no_start: "مش بيبدأ", no_fill: "مش بيسحب مية", no_drain: "مش بيصرف", no_spin: "مش بيعصر",
    leak: "تسريب", noise: "صوت", vibration: "اهتزاز", heating: "تسخين", door: "الباب",
    sensor: "حساس", board: "بورد", motor: "موتور", drain: "صرف", fill: "تغذية",
  };
  return m[k] || "";
};

/* الملاحظات فيها أحيانًا مفاتيح داخلية (drain_pump → no_drain) — بنشيل الجزء ده ومبنعرضوش */
const cleanNote = (t) => String(t || "")
  .split(/\s*·\s*/)
  .filter((part) => part && !/→/.test(part) && !/[a-z]{2,}_[a-z]{2,}/i.test(part))
  .join(" · ")
  .trim();

const oneLine = (t, n = 62) => {
  const s = String(t || "").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  const cut = s.lastIndexOf(" ", n);
  return s.slice(0, cut > 24 ? cut : n).trim() + "…";
};

/* الموديل من غير اسم الماركة لو مكتوب جواه (Danfoss AK-CC55 → AK-CC55) */
const shortModel = (row) => {
  const b = String(row.brand || "").trim();
  let m = String(row.model || "").trim();
  if (m && b && m.toLowerCase().startsWith(b.toLowerCase())) m = m.slice(b.length).trim().replace(/^[-·]\s*/, "");
  return m;
};

const card = (row, likely) => {
  const more = el("div", { class: "cc-more", hidden: true },
    row.how ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, row.how)) : null,
    row.action ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, row.action)) : null,
    row.reset ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, "إعادة الضبط: " + row.reset)) : null,
    cleanNote(row.note) ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, cleanNote(row.note))) : null,
    (likely && likely.length)
      ? el("div", { class: "cc-likely" },
          el("div", { class: "cc-h" }, "قطع محتملة لنوع العطل ده — مش القطعة المؤكدة للموديل"),
          ...likely.map((p) => el("div", { class: "tree-li" }, el("bdi", { dir: "auto", class: "bidi" },
            p.name + (p.n ? " — " + arNum(p.n) + " قطعة في المكتبة" : " — مفيش قطع مسجلة")))),
          el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, "لازم تتأكد بالقياس وبالموديل قبل ما تطلب قطعة.")))
      : el("div", { class: "cc-s cc-parts" }, el("bdi", { dir: "auto", class: "bidi" }, "القطع مش مربوطة بالكود ده لسه")),
    row.device ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, row.device)) : null);
  /* الكارت كله هو مساحة اللمس — الزرار الصغير مش هدف */
  const toggle = () => { more.hidden = !more.hidden; btn.textContent = more.hidden ? "تفاصيل" : "إخفاء"; };
  const btn = el("span", { class: "cc-btn", role: "button" }, "تفاصيل");
  const cardEl = el("div", { class: "chat-card code-card tap", role: "button", tabindex: "0", onclick: toggle },
    el("div", { class: "code-big" + (String(row.code || "").length > 12 ? " long" : "") }, el("bdi", { dir: "auto", class: "bidi" }, row.code)),
    el("div", { class: "cc-t" }, el("bdi", { dir: "auto", class: "bidi" }, oneLine(row.meaning) || "غير مسجل")),
    el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, row.brand + (shortModel(row) ? " · " + shortModel(row) : " · الموديل مش مذكور"))),
    btn, more);
  cardEl.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); } });
  return cardEl;
};

const searchBar = (onInput, initial = "") => {
  const input = el("input", { class: "tree-search", placeholder: "اكتب كود (E21) أو كلمة من المعنى (عصر)…", dir: "auto" });
  input.value = initial;
  input.addEventListener("input", () => onInput(input.value));
  return input;
};

/* البحث: الكود باللاتيني، أو أي كلمة عربية من المعنى/الملاحظة — بعد التطبيع */
function matches(row, q) {
  if (!q) return true;
  const raw = q.trim();
  const qn = norm(raw);
  if (!qn) return true;
  const code = row.code.toLowerCase().replace(/\s+/g, "");
  if (code.includes(raw.toLowerCase().replace(/\s+/g, ""))) return true;
  return norm([row.meaning, row.note, row.action, row.how].join(" ")).includes(qn);
}

/* ترتيب نتايج البحث: الكود المطابق بالظبط الأول، وبعده اللي بيبدأ بيه، وبعده معنى */
function searchRows(rows, q) {
  const raw = String(q || "").trim().toLowerCase().replace(/\s+/g, "");
  const hit = rows.filter((r) => matches(r, q));
  const rank = (r) => {
    const c = r.code.toLowerCase().replace(/\s+/g, "");
    if (c === raw) return 0;
    if (raw && c.startsWith(raw)) return 1;
    if (raw && c.includes(raw)) return 2;
    return 3;
  };
  return hit.sort((a, b) => rank(a) - rank(b) || a.code.length - b.code.length).slice(0, 300);
}

export async function renderDiagFaults(deviceArg, brandArg) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const all = await kbIdx();
  const map = await kbMap();
  const reg = await kbReg();
  if (!all) return el("div", { class: "page" }, appbar("الأكواد", null, { hideBack: true, account: true }), emptyState("فهرس الأكواد مش محمّل."));

  const rawDevice = deviceArg ? decodeURIComponent(deviceArg) : "";
  const device0 = rawDevice && map ? (map.labels.has(rawDevice) ? rawDevice : (map.byName.get(rawDevice) || rawDevice)) : rawDevice;
  const devLabel = (id) => (BRAND_CARDS[id] ? BRAND_CARDS[id].label : ((map && map.labels.get(id)) || id));
  const canonOf = (row) => (map ? (map.byName.get(row.device) || row.device) : row.device);
  const partsFor = await kbParts();
  const machineKeys = (canon) => {
    const out = [];
    if (!map || !map.variants) return out;
    for (const v of map.variants) if (v.canonical_id === canon && v.device_key_26) out.push(v.device_key_26);
    return [...new Set(out)];
  };
  const likelyFor = (row) => {
    if (!partsFor || !row.symptom) return [];
    const merged = new Map();
    for (const m of machineKeys(canonOf(row))) {
      const b = partsFor.get(m + "|" + row.symptom);
      if (!b) continue;
      for (const [name, n] of b) merged.set(name, Math.max(merged.get(name) || 0, n));
    }
    return [...merged.entries()].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n).slice(0, 6);
  };

  /* كروت بتتجمع بالمماركة مش بنوع الجهاز — زي كارت ثرموستات إليويل */
  const BRAND_CARDS = { thermostat_eliwell: { label: "ثرموستات ديجيتال", brands: ["ELIWELL", "CAREL", "DANFOSS", "DIXELL"] } };

  /* غسالة الفول والفوق: التسمية اللي بتقول النوعين مع بعض بتظهر في الكارتين */
  const MERGE = {
    washer_front: ["washer_front", "washer_both"], washer_top: ["washer_top", "washer_both"],
    display_fridge: ["display_fridge", "display_shared"], display_freezer: ["display_freezer", "display_shared"],
    ac: ["ac", "ac_inverter"], fridge: ["fridge", "fridge_inverter"],
    washer_front: ["washer_front", "washer_both", "washer_inverter"], washer_top: ["washer_top", "washer_both", "washer_inverter"],
  };
  const canonSet = (dev) => (MERGE[dev] ? MERGE[dev] : [dev]);
  /* في كروت الماركة (ثرموستات ديجيتال) المجموعة بتتكتب ماركة + موديل */
  const modelLabel = (r) => {
    const b = String(r.brand || "").trim();
    const m = shortModel(r);
    return m ? b + " " + m : b + " — موديل غير مذكور";
  };
  const groupOf = (dev, r) => (BRAND_CARDS[dev] ? modelLabel(r) : String(r.brand || "").trim() || "غير محدد");

  const rowsFor = (dev) => {
    if (BRAND_CARDS[dev]) {
      const want = BRAND_CARDS[dev].brands.map((b) => b.toUpperCase());
      const byBrand = all.filter((r) => want.includes(String(r.brand || "").trim().toUpperCase()));
      const byDevice = all.filter((r) => canonOf(r) === "thermostat");
      const seen = new Set();
      return [...byDevice, ...byBrand].filter((r) => {
        /* الكود بيتفرّق بحروفه زي ما هو: a02 مش A02 — المعنى مختلف */
        const k = String(r.brand || "").trim().toUpperCase() + "|" + String(r.code || "").trim() + "|" + String(r.model || "").trim().toUpperCase();
        if (seen.has(k)) return false;
        seen.add(k); return true;
      });
    }
    return all.filter((r) => !dev || canonSet(dev).includes(canonOf(r)));
  };

  /* البحث: كود لاتيني · ماركة · كلمة عربية من المعنى — كله في خانة واحدة */
  const matches = (row, q) => {
    if (!q) return true;
    const raw = q.trim();
    const qn = norm(raw);
    if (!qn) return true;
    const code = row.code.toLowerCase().replace(/\s+/g, "");
    if (code.includes(raw.toLowerCase().replace(/\s+/g, ""))) return true;
    if (norm(row.brand).includes(qn)) return true;
    return norm([row.meaning, row.note, row.action, row.how].join(" ")).includes(qn);
  };
  const searchRows = (rows, q) => {
    const raw = String(q || "").trim().toLowerCase().replace(/\s+/g, "");
    const hit = rows.filter((r) => matches(r, q));
    const rank = (r) => {
      const c = r.code.toLowerCase().replace(/\s+/g, "");
      if (c === raw) return 0;
      if (raw && c.startsWith(raw)) return 1;
      if (raw && c.includes(raw)) return 2;
      if (norm(r.brand) === norm(q)) return 3;
      return 4;
    };
    return hit.sort((a, b) => rank(a) - rank(b) || a.code.length - b.code.length).slice(0, 300);
  };

  /* الماركات — نفس ترتيب تطبيق المرجع: ماركة أولًا، وبعدها أكوادها، مع بحث في كل خطوة */
  const byBrand = new Map();
  for (const r of all) {
    const b = String(r.brand || "").trim() || "غير محدد";
    if (!byBrand.has(b)) byBrand.set(b, []);
    byBrand.get(b).push(r);
  }
  const brands = [...byBrand.keys()].sort((a, b) => a.localeCompare(b, "ar"));
  const brand0 = brandArg ? decodeURIComponent(brandArg) : "";

  let buildToken = 0;

  /* بناء الكروت على دفعات عشان الأعداد الكبيرة متكسّرش الشاشة على الموبايل */
  const fillCodes = (host, rows, token0) => {
    const token = token0 != null ? token0 : ++buildToken;
    let i = 0;
    const step = () => {
      if (token !== buildToken) return;
      const t0 = Date.now();
      while (i < rows.length && Date.now() - t0 < 14) {
        const frag = document.createDocumentFragment();
        for (let k = 0; k < 40 && i < rows.length; k++, i++) frag.append(card(rows[i], likelyFor(rows[i])));
        host.append(frag);
      }
      if (i < rows.length) setTimeout(step, 0);
    };
    setTimeout(step, 0);
  };

  /* أيقونة لكل عائلة جهاز — شكل بسيط بدل ما نلفّق صور مش عندنا */
  const DEV_ICON = {
    "تكييف": "M4 7h16v6H4zM7 17c1.5 0 1.5 2 3 2M14 17c1.5 0 1.5 2 3 2",
    "ثلاجة": "M7 3h10v18H7zM7 10h10M10 6h1M10 13h1",
    "فريزر": "M7 3h10v18H7zM7 10h10M10 6h1",
    "فرزرة": "M4 4h16v13H4zM4 8h16M8 20h8M12 17v3",
    "غسالة": "M5 3h14v18H5zM8 8a2 2 0 100 4 2 2 0 000-4zM12 16h4",
    "غسالة أطباق": "M5 3h14v18H5zM5 8h14M9 13h6M9 16h6",
    "سخان": "M12 3v4M8 7h8v10a4 4 0 01-8 0zM12 11v3",
    "فرن": "M5 4h14v16H5zM5 9h14M9 13h6M9 16h6",
    "دراير": "M5 3h14v18H5zM8 8a2 2 0 100 4 2 2 0 000-4zM12 16h4",
    "ميكروويف": "M3 6h18v12H3zM8 10h8M8 14h5",
    "بوتاجاز": "M4 4h16v16H4zM8 8h.01M12 8h.01M16 8h.01M8 14h8",
    "مسطح": "M4 4h16v16H4zM8 8h.01M12 8h.01M16 8h.01M8 15h8",
    "مكنسة": "M12 4a8 8 0 100 16 8 8 0 000-16zM12 11a2 2 0 100 4 2 2 0 000-4z",
    "قهوة": "M6 9h11v4a5 5 0 01-5 5H11a5 5 0 01-5-5zM17 10h2a2 2 0 010 4h-2M5 21h13",
    "قلاية": "M6 8h12l-1 11H7zM9 8V5h6v3M9 12v4M15 12v4",
    "غير محدد": "M12 3a9 9 0 100 18 9 9 0 000-18zM12 8v8M8 12h8"
  };
  const iconFor = (label) => {
    const t = String(label || "");
    const key = Object.keys(DEV_ICON).find((k) => t.includes(k));
    return DEV_ICON[key] || DEV_ICON["غير محدد"];
  };

  const brandRow = (b, dev, count) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
    onclick: () => { location.hash = "#/faults/" + encodeURIComponent(dev) + "/" + encodeURIComponent(b); } },
    el("span", { class: "m-ic", html: '<svg viewBox="0 0 24 24"><path d="' + iconFor(dev) + '"/></svg>' }),
    el("div", { class: "m-tx" },
      el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, b)),
      el("div", { class: "t-meta", style: "margin-top:4px" }, arNum(count != null ? count : (byBrand.get(b) || []).length) + " كود")),
    el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));

  /* صف ماركة معروفة لكن لسه مفيش لها أكواد — مش قابل للضغط، معلّم بالنص */
  const brandNoneRow = (b, dev) => el("div", { class: "ds-card block mrow", style: "width:100%;text-align:right;margin-bottom:8px;opacity:.6" },
    el("span", { class: "m-ic", html: '<svg viewBox="0 0 24 24"><path d="' + iconFor(dev) + '"/></svg>' }),
    el("div", { class: "m-tx" },
      el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, b)),
      el("div", { class: "t-meta", style: "margin-top:4px" }, "لسه مفيش أكواد")),
    el("span", { class: "m-go" }));

  /* فهرس السجل بيستخدم أسماء أجهزة تانية — بنربط بالبادئة بس، واللي مش معروف مبنخمّنوش */
  const REG_DEV = {
    washer: ["washer"], washer_front: ["washer"], washer_top: ["washer"], washer_both: ["washer"], washer_dryer: ["washer"], dryer: ["dryer"], dw: ["dishwasher"],
    fridge: ["fridge"], fridge_vertical_freezer: ["freezer_upright"], freezer: ["freezer"], oven: ["oven"],
  };

  /* المستوى ٣: أكواد ماركة داخل جهاز */
  const drawBrandCodes = (dev, brand) => {
    buildToken++;
    const rows = BRAND_CARDS[dev]
      ? rowsFor(dev).filter((r) => groupOf(dev, r) === brand)
      : (byBrand.get(brand) || []).filter((r) => !dev || rowsFor(dev).includes(r));
    const input = el("input", { class: "tree-search", placeholder: "ابحث برقم العطل أو الوصف…", dir: "auto" });
    const count = el("div", { class: "tree-count" }, arNum(rows.length) + " كود");
    const list = el("div", {});
    const draw = () => {
      const q = input.value.trim();
      const hits = q ? searchRows(rows, q) : rows;
      count.textContent = arNum(hits.length) + " كود" + (q && hits.length >= 300 ? " (أول ٣٠٠)" : "");
      list.replaceChildren();
      if (!hits.length) { list.append(emptyState("مفيش كود بالكلمة دي.")); return; }
      const token = ++buildToken;
      const normal = hits.filter((r) => r.kind !== "blink");
      const blinks = hits.filter((r) => r.kind === "blink");
      if (!blinks.length) { fillCodes(list, normal, token); return; }
      const codesHost = el("div", {});
      const blinkHost = el("div", {});
      list.append(codesHost);
      if (normal.length) fillCodes(codesHost, normal, token);
      list.append(el("div", { class: "tree-count", style: "margin:12px 0 8px" }, "رمشات اللمبات — " + arNum(blinks.length)));
      list.append(blinkHost);
      fillCodes(blinkHost, blinks, token);
    };
    input.addEventListener("input", draw);
    page.replaceChildren(
      appbar("أكواد الأعطال", null, { hideBack: true, account: true }),
      el("button", { class: "back", onclick: () => { location.hash = "#/faults" + (dev ? "/" + encodeURIComponent(dev) : ""); } }, "→ الماركات"),
      el("div", { class: "t-title", style: "margin:6px 0" }, el("bdi", { dir: "auto", class: "bidi" }, brand)),
      input, count, list);
    draw();
  };

  /* المستوى ٢: ماركات الجهاز ده ككروت + بحث */
  const drawBrands = (dev) => {
    buildToken++;
    const rows = rowsFor(dev);
    const bset = [...new Set(rows.map((r) => groupOf(dev, r)))].sort((a, b) => a.localeCompare(b, "ar"));
    const input = el("input", { class: "tree-search", placeholder: "ابحث عن الماركة…", dir: "auto" });
    const list = el("div", {});
    /* ماركات من السجل ليها نفس الجهاز لكن مفيش لها ولا كود في الفهرس */
    const prefs = REG_DEV[dev] || [];
    const noCode = prefs.length && Array.isArray(reg)
      ? [...new Set(reg.filter((b) => {
          const dv = b.devices || [];
          if (!dv.some((x) => prefs.some((p) => String(x).startsWith(p)))) return false;
          const names = [b.name_en, b.name_ar, ...(b.aliases || [])].filter(Boolean);
          return !names.some((n) => bset.some((ib) => sameBrand(ib, n)));
        }).map((b) => b.name_ar || b.name_en).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"))
        .filter((n, i, arr) => arr.findIndex((m) => sameBrand(m, n)) === i)
      : [];
    let noneOpen = false;
    const draw = () => {
      const q = input.value.trim();
      const qn = norm(q);
      const hits = q ? bset.filter((b) => norm(b).includes(qn)) : bset;
      list.replaceChildren();
      list.append(el("div", { class: "tree-count" }, arNum(rows.length) + " كود في " + arNum(bset.length) + (BRAND_CARDS[dev] ? " موديل" : " ماركة")));
      if (hits.length) hits.forEach((b) => list.append(brandRow(b, dev, rows.filter((r) => groupOf(dev, r) === b).length)));
      else if (!q) list.append(emptyState("مفيش ماركة بالكلمة دي."));
      if (!noCode.length) { if (!hits.length && q) list.append(emptyState("مفيش ماركة بالكلمة دي.")); return; }
      if (q) {
        const nh = noCode.filter((b) => norm(b).includes(qn));
        if (nh.length) {
          list.append(el("div", { class: "tree-count", style: "margin-top:10px" }, "لسه مفيش لها أكواد: " + arNum(nh.length)));
          nh.slice(0, 60).forEach((b) => list.append(brandNoneRow(b, dev)));
        }
        return;
      }
      const host = el("div", { hidden: !noneOpen });
      noCode.forEach((b) => host.append(brandNoneRow(b, dev)));
      const tog = el("button", { class: "ds-card tap block", style: "width:100%;text-align:center;margin:12px 0 8px;font-weight:600",
        onclick: () => { noneOpen = !noneOpen; host.hidden = !noneOpen; tog.textContent = (noneOpen ? "إخفاء" : "عرض") + " ماركات لسه مفيش لها أكواد (" + arNum(noCode.length) + ")"; } },
        "عرض ماركات لسه مفيش لها أكواد (" + arNum(noCode.length) + ")");
      list.append(tog, host);
    };
    input.addEventListener("input", draw);
    page.replaceChildren(
      appbar("أكواد الأعطال", null, { hideBack: true, account: true }),
      el("button", { class: "back", onclick: () => { location.hash = "#/faults"; } }, "→ كل الأجهزة"),
      el("div", { class: "t-title", style: "margin:6px 0" }, el("bdi", { dir: "auto", class: "bidi" }, devLabel(dev) || dev)),
      input, list);
    draw();
  };

  /* المستوى ١: الأجهزة ككروت */
  const drawDevices = () => {
    buildToken++;
    /* «فول وفوق» مش كارت لوحده — أكواده بتظهر جوه كارتي الفول والفوق */
    const hidden = new Set(["washer_both", "display_shared", "ac_inverter", "washer_inverter", "fridge_inverter", "thermostat", "شبكة Televis - أكواد الشبكة", "شبكة Televis - أكواد عامة"]);
    const counts = new Map();
    for (const r of all) {
      const k = canonOf(r) || "";
      if (hidden.has(k)) continue;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    for (const id of Object.keys(BRAND_CARDS)) counts.set(id, rowsFor(id).length);
    /* الكارت بيضم أكواد التسميات المدمجة معاه */
    for (const k of Object.keys(MERGE)) if (counts.has(k)) counts.set(k, rowsFor(k).length);
    /* أي كارت فاضي مبيتعرضش */
    const keys = [...counts.keys()].filter((k) => (counts.get(k) || 0) > 0).sort((a, b) => devLabel(a).localeCompare(devLabel(b), "ar"));
    const grid = el("div", { class: "dev-grid" },
      ...keys.map((k) => el("button", { class: "dev-card tap", onclick: () => { location.hash = "#/faults/" + encodeURIComponent(k); } },
        el("span", { class: "dev-ic", html: '<svg viewBox="0 0 24 24"><path d="' + iconFor(devLabel(k)) + '"/></svg>' }),
        el("span", { class: "dev-t" }, el("bdi", { dir: "auto", class: "bidi" }, devLabel(k) || "غير محدد")),
        el("span", { class: "dev-n" }, arNum(counts.get(k)) + " كود"))));
    page.replaceChildren(
      appbar("أكواد الأعطال", null, { hideBack: true, account: true }),
      el("div", { class: "tree-count", style: "margin:4px 0 10px" }, arNum(all.length) + " كود في " + arNum(keys.length) + " جهاز — اختار الجهاز"),
      grid);
  };

  const dev0 = deviceArg ? decodeURIComponent(deviceArg) : "";
  if (dev0 && brand0) drawBrandCodes(dev0, brand0);
  else if (dev0) drawBrands(dev0);
  else drawDevices();
  return page;
}
