/* صفحة الأجهزة: جهاز → ماركة → (مجموعة موديل لاحقًا) → أكواد الأعطال.
   كل البيانات من seed/diag/kb_index.json المحلي. مفيش أي طلب شبكة وقت الاستخدام. */
import { el, arNum, appbar, emptyState, loadingState } from "./ui.js?v=506";
import { norm } from "./chat.js?v=506";

let IDX = null, IDXP = null, MAP = null, MAPP = null, PTS = null, PTSP = null;

/* أنواع القطع المتوقعة لكل (عائلة عطل + جهاز) — من نتيجة الشجرة نفسها، مش من فهرس الأكواد */
function kbParts() {
  if (PTS) return Promise.resolve(PTS);
  if (!PTSP) {
    PTSP = fetch("../seed/diag/symptoms.json?v=506")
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
    MAPP = fetch("../seed/diag/device_name_map.json?v=506")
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

function kbIdx() {
  if (IDX) return Promise.resolve(IDX);
  if (!IDXP) {
    IDXP = fetch("../seed/diag/kb_index.json?v=506")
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
    el("div", { class: "code-big" }, row.code),
    el("div", { class: "cc-t" }, el("bdi", { dir: "auto", class: "bidi" }, oneLine(row.meaning) || "غير موثق")),
    el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, row.brand)),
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
  if (!all) return el("div", { class: "page" }, appbar("الأكواد", null, { hideBack: true, account: true }), emptyState("فهرس الأكواد مش محمّل."));

  const rawDevice = deviceArg ? decodeURIComponent(deviceArg) : "";
  const device0 = rawDevice && map ? (map.labels.has(rawDevice) ? rawDevice : (map.byName.get(rawDevice) || rawDevice)) : rawDevice;
  const devLabel = (id) => (map && map.labels.get(id)) || id;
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
  const fillCodes = (host, rows) => {
    const token = ++buildToken;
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

  const brandRow = (b) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
    onclick: () => { location.hash = "#/faults/" + encodeURIComponent(b); } },
    el("div", { class: "m-tx" },
      el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, b)),
      el("div", { class: "t-meta", style: "margin-top:4px" }, arNum((byBrand.get(b) || []).length) + " كود")),
    el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));

  const drawBrandCodes = (brand) => {
    buildToken++;
    const rows = byBrand.get(brand) || [];
    const input = el("input", { class: "tree-search", placeholder: "ابحث برقم العطل أو الوصف…", dir: "auto" });
    const count = el("div", { class: "tree-count" }, arNum(rows.length) + " كود");
    const list = el("div", {});
    const draw = () => {
      const q = input.value.trim();
      const hits = q ? searchRows(rows, q) : rows;
      count.textContent = arNum(hits.length) + " كود" + (q && hits.length >= 300 ? " (أول ٣٠٠)" : "");
      list.replaceChildren();
      if (!hits.length) { list.append(emptyState("مفيش كود بالكلمة دي.")); return; }
      fillCodes(list, hits);
    };
    input.addEventListener("input", draw);
    page.replaceChildren(
      appbar("أكواد الأعطال", null, { hideBack: true, account: true }),
      el("button", { class: "back", onclick: () => { location.hash = "#/faults"; } }, "→ كل الماركات"),
      el("div", { class: "t-title", style: "margin:6px 0" }, el("bdi", { dir: "auto", class: "bidi" }, brand)),
      input, count, list);
    draw();
  };

  const drawBrandList = () => {
    buildToken++;
    const input = el("input", { class: "tree-search", placeholder: "ابحث عن ماركة أو اكتب كود…", dir: "auto" });
    const list = el("div", {});
    const draw = () => {
      const q = input.value.trim();
      list.replaceChildren();
      if (!q) {
        list.append(el("div", { class: "tree-count" }, arNum(all.length) + " كود في " + arNum(brands.length) + " ماركة — اختار ماركة أو ابحث بالكود"));
        brands.forEach((b) => list.append(brandRow(b)));
        return;
      }
      const qn = norm(q);
      const brandHits = brands.filter((b) => norm(b).includes(qn));
      const hits = searchRows(all, q);
      if (brandHits.length) {
        list.append(el("div", { class: "tree-count" }, arNum(brandHits.length) + " ماركة"));
        brandHits.forEach((b) => list.append(brandRow(b)));
      }
      if (hits.length) {
        list.append(el("div", { class: "tree-count", style: "margin-top:10px" }, arNum(hits.length) + " كود" + (hits.length >= 300 ? " (أول ٣٠٠)" : "")));
        const host = el("div", {});
        list.append(host);
        fillCodes(host, hits);
      } else if (!brandHits.length) {
        list.append(emptyState("مفيش نتيجة بالكلمة دي."));
      }
    };
    input.addEventListener("input", draw);
    page.replaceChildren(appbar("أكواد الأعطال", null, { hideBack: true, account: true }), input, list);
    draw();
  };

  if (brand0) drawBrandCodes(brand0); else drawBrandList();
  return page;
}
