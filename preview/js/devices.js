/* شجرة الأجهزة: جهاز ← ماركة ← موديل ← أكواد.
   كل بند جاي من مصدر مذكور معاه، ودرجة جودة المصدر ظاهرة في الواجهة
   (دليل خدمة صانع أقوى من دليل مستخدم، وأقوى من موقع فنيين، والمالكي غير الموثوق بتحذير). */
import { el, arNum, emptyState, loadingState, describeReadError, openSheet } from "./ui.js?v=562";

const BASE = "../seed/devices/";
const VER = "?v=562";
let INDEX = null;
const files = {};

async function getJson(path) {
  const r = await fetch(path + VER, { cache: "default" });
  if (!r.ok) throw new Error("read");
  return await r.json();
}
export async function devicesIndex() {
  if (INDEX) return INDEX;
  INDEX = await getJson(BASE + "index.json");
  return INDEX;
}
async function brandFile(fn) {
  if (files[fn]) return files[fn];
  files[fn] = await getJson(BASE + "codes/" + fn);
  return files[fn];
}

const QUALITY = {
  manufacturer_service_manual: { label: "دليل خدمة صانع", cls: "q-svc" },
  manufacturer_manual: { label: "دليل مستخدم صانع", cls: "q-man" },
  technician_source: { label: "موقع فنيين", cls: "q-tech" },
  field_group: { label: "معرفة ميدانية غير موثقة", cls: "q-field" },
  documented: { label: "موثّق في المستند", cls: "q-man" },
  no_sentence: { label: "مرجع من غير نص", cls: "q-none" }
};
const qualityPill = (q) => {
  const m = QUALITY[q];
  if (!m) return el("span", { class: "pill q-none" }, "مصدر غير محدد");
  return el("span", { class: "pill " + m.cls }, m.label);
};
const itemCount = (d) => Number(d.items || d.codes || 0);
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

const card = (title, sub, href) => el("button", {
  class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px",
  onclick: () => { location.hash = href; }
},
  el("div", { class: "t-title", style: "font-size:14.5px;font-weight:600" }, el("bdi", { dir: "auto", class: "bidi" }, title)),
  sub ? el("div", { class: "t-meta", style: "margin-top:3px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, sub)) : null);

const itemBlock = (it) => {
  const head = it.kind === "protocol" ? (it.title || "بروتوكول فحص")
    : it.kind === "measure" ? (it.component || "قياس مكوّن")
    : (it.code || it.component || "بند غير مسمّى");
  const rows = [];
  if (it.meaning) rows.push(it.meaning);
  if (it.value) rows.push("القيمة: " + it.value + (it.unit && !String(it.value).includes(it.unit) ? " " + it.unit : "") + (it.tolerance ? " ± " + it.tolerance : ""));
  if (it.method) rows.push(it.method);
  if (it.causes && it.causes.length) rows.push("الأسباب: " + it.causes.join(" · "));
  if (it.exit) rows.push("الخروج: " + it.exit);
  if (it.steps && it.steps.length) rows.push(...it.steps);
  if (it.note) rows.push(it.note);
  return el("div", { class: "card", style: "padding:12px" },
    el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
      el("div", { style: "font-weight:700;font-size:14px" }, el("bdi", { dir: "auto", class: "bidi" }, head)),
      qualityPill(it.quality)),
    ...rows.filter(Boolean).map((t) => el("div", { style: "margin-top:5px;font-size:12.8px" }, el("bdi", { dir: "auto", class: "bidi" }, String(t)))),
    it.source_name ? el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, it.source_name)) : null);
};

/* ===== تغطية الأجهزة: كل جهاز في التطبيق وإيه اللي متوفّر له =====
   تلات مصادر: أكواد الأعطال (kb_index) · جداول الأعراض (symptoms_guide) · قاعدة البيانات الفنية (seed/devices).
   اللي لسه مفيش له حاجة بيظهر «لسه مفيش» — مفيش بيانات ملفّقة ومفيش جهاز مخفي. */
const HIDDEN_CANON = new Set(["washer_both", "display_shared", "ac_inverter", "washer_inverter", "fridge_inverter", "thermostat", "شبكة Televis - أكواد الشبكة", "شبكة Televis - أكواد عامة"]);
/* مجموعات قاعدة البيانات الفنية ← كارت الجهاز اللي بتخصه */
const TECH_CANON = { d1: "oven", d2: "fridge", d4: "dw", d5: "washer", d6: "dryer", d7: "microwave" };
const TECH_OWN = { d3: { key: "tech:d3", label: "جهاز غير محدد" } };

let COV = null;
async function coverageData() {
  if (COV) return COV;
  const grab = (u) => fetch(u + VER, { cache: "default" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [kb, map, sym, dev] = await Promise.all([
    grab("../seed/diag/kb_index.json"),
    grab("../seed/diag/device_name_map.json"),
    grab("../seed/diag/symptoms_guide.json"),
    grab(BASE + "index.json"),
  ]);
  COV = { kb, map, sym, dev };
  return COV;
}

function buildCoverage(d) {
  const out = new Map();
  const put = (key, label, patch) => {
    const cur = out.get(key) || { key, label, codes: 0, sym: 0, tech: 0, techModels: 0, techDev: "", brands: 0 };
    Object.assign(cur, patch || {});
    out.set(key, cur);
    return cur;
  };
  /* أكواد الأعطال */
  const map = d.map;
  const vmap = new Map();
  for (const v of (map && map.variants) || []) vmap.set(v.name, v.canonical_id);
  const labels = new Map();
  for (const c of (map && map.canonical_devices) || []) labels.set(c.id, c.label_ar || c.id);
  const codes = (d.kb && d.kb.codes) || [];
  const fields = (d.kb && d.kb.fields) || [];
  const ci = {};
  fields.forEach((f, i) => { ci[f] = i; });
  /* نفس تقسيم شاشة أكواد الأعطال: الكارت بيضم التسميات المدمجة معاه، فالرقم يطابق اللي في الشاشة */
  const MERGE = {
    washer_front: ["washer_front", "washer_both", "washer_inverter"],
    washer_top: ["washer_top", "washer_both", "washer_inverter"],
    display_fridge: ["display_fridge", "display_shared"],
    display_freezer: ["display_freezer", "display_shared"],
    ac: ["ac", "ac_inverter"],
    fridge: ["fridge", "fridge_inverter"],
  };
  const allCards = [...labels.keys()].filter((k) => !HIDDEN_CANON.has(k));
  const seenBrand = new Set();
  const BRAND_CARD = { id: "thermostat_eliwell", label: "ثرموستات ديجيتال", brands: ["ELIWELL", "CAREL", "DANFOSS", "DIXELL"] };
  for (const r of codes) {
    const dev = String(r[ci.device] || "");
    const canon = vmap.get(dev) || dev;
    if (!canon) continue;
    for (const card of allCards) {
      if ((MERGE[card] || [card]).includes(canon)) {
        const cur = put("code:" + card, labels.get(card) || card);
        cur.codes += 1;
      }
    }
    /* كارت الماركة (ثرموستات ديجيتال) بيتجمّع بالماركة كمان، ومبيتكررش بنفس الماركة+الكود+الموديل */
    const brand = String(r[ci.brand] || "").trim().toUpperCase();
    const isThermo = canon === "thermostat" || BRAND_CARD.brands.includes(brand);
    if (isThermo) {
      const k = brand + "|" + String(r[ci.code] || "").trim() + "|" + String(r[ci.model] || "").trim().toUpperCase();
      if (!seenBrand.has(k)) { seenBrand.add(k); put("code:" + BRAND_CARD.id, BRAND_CARD.label).codes += 1; }
    }
  }
  /* جداول الأعراض — لو اسم الجهاز مطابق بالحرف لاسم جهاز في الأكواد، بيروح على نفس الكارت.
     بعض الجداول بتغطي عيلة جهاز كاملة (زي جدول التلاجات)، فبتتحسب على كارت العيلة نفسها. */
  const SYM_FAMILY = {
    "ثلاجة/ديب فريزر/فريزر رأسي/ميني بار": "fridge_freezer",
    "محضر طعام/خلاط يدوي": "chopper",
    "تلاجة": "fridge",
    "ثلاجة بفريزر رأسي": "fridge_vertical_freezer",
    "فريزر": "freezer",
    "غسالة بمجفف": "washer_dryer",
    "تلاجات العرض": "display_fridge",
    "فريزرات العرض": "display_freezer",
  };
  for (const dv of (d.sym && d.sym.devices) || []) {
    const n = (dv.symptoms || []).filter((s) => String(s.symptom_ar || "").trim()).length;
    const label = dv.label_ar || dv.id;
    const canon = vmap.get(label) || SYM_FAMILY[label];
    const key = (canon && !HIDDEN_CANON.has(canon)) ? "code:" + canon : "sym:" + dv.id;
    const cur = put(key, (canon && labels.get(canon)) || label, { sym: n });
    cur.symId = dv.id;
  }
  /* قاعدة البيانات الفنية */
  for (const t of (d.dev && d.dev.devices) || []) {
    const own = TECH_OWN[t.id];
    const key = own ? own.key : (TECH_CANON[t.id] ? "code:" + TECH_CANON[t.id] : "tech:" + t.id);
    const label = own ? own.label : (TECH_CANON[t.id] ? (labels.get(TECH_CANON[t.id]) || t.device) : t.device);
    const cur = put(key, label);
    cur.tech += Number(t.items || 0);
    cur.techModels += (t.brands || []).reduce((a, b) => a + Number(b.models || 0), 0);
    cur.techDev = t.device || "";
    cur.brands = Math.max(cur.brands, (t.brands || []).length);
  }
  return [...out.values()];
}

const chip = (txt, ok) => el("span", { class: "pill " + (ok ? "q-man" : "q-none"), style: "margin-inline-end:6px" },
  el("bdi", { dir: "auto", class: "bidi" }, txt));

export async function renderDevices() {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const d = await coverageData();
    const rows = buildCoverage(d).sort((a, b) => a.label.localeCompare(b.label, "ar"));
    const nCodes = rows.filter((r) => r.codes).length;
    const nSym = rows.filter((r) => r.sym).length;
    const nTech = rows.filter((r) => r.tech).length;
    const empty = rows.filter((r) => !r.codes && !r.sym && !r.tech).length;

    const openSources = (r) => {
      const body = (close) => el("div", {},
        r.codes ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
          onclick: () => { close(); location.hash = "#/faults/" + encodeURIComponent(r.key.slice(5)); } },
          el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "أكواد الأعطال"),
            el("div", { class: "t-meta" }, arNum(r.codes) + " كود"))) : null,
        r.sym ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
          onclick: () => { close(); location.hash = "#/sym/" + encodeURIComponent(r.symId || r.key.slice(4)); } },
          el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "جداول الأعراض"),
            el("div", { class: "t-meta" }, arNum(r.sym) + " عَرَض"))) : null,
        r.tech ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
          onclick: () => { close(); location.hash = "#/devices/" + (r.key.startsWith("tech:") ? r.key.slice(5) : (Object.keys(TECH_CANON).find((k) => TECH_CANON[k] === r.key.slice(5)) || "")); } },
          el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "قاعدة البيانات الفنية"),
            el("div", { class: "t-meta" }, arNum(r.tech) + " بند · " + arNum(r.techModels) + " موديل"))) : null,
        (!r.codes && !r.sym && !r.tech) ? el("div", { class: "t-meta" }, "لسه مفيش أي بيانات للجهاز ده.") : null);
      openSheet(r.label, "اختار اللي عايز تفتحه", body);
    };

    const card = (r) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px",
      onclick: () => openSources(r) },
      el("div", { class: "t-title", style: "font-size:15px;font-weight:600" }, el("bdi", { dir: "auto", class: "bidi" }, r.label)),
      el("div", { style: "margin-top:6px;display:flex;flex-wrap:wrap;gap:4px" },
        chip(r.codes ? arNum(r.codes) + " كود عطل" : "لسه مفيش أكواد", !!r.codes),
        chip(r.sym ? arNum(r.sym) + " عَرَض" : "لسه مفيش أعراض", !!r.sym),
        chip(r.tech ? arNum(r.tech) + " بند فني" : "لسه مفيش بيانات فنية", !!r.tech)));

    const input = el("input", { class: "tree-search", placeholder: "اكتب اسم الجهاز…", dir: "auto" });
    const host = el("div");
    const draw = () => {
      const q = String(input.value || "").trim().toLowerCase();
      const hit = rows.filter((r) => !q || r.label.toLowerCase().includes(q));
      host.replaceChildren(...(hit.length ? hit.map(card) : [emptyState("مفيش جهاز بالاسم ده.")]));
    };
    input.addEventListener("input", draw);

    page.replaceChildren(
      el("h2", { class: "title" }, "الأجهزة"),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
        el("bdi", { dir: "auto", class: "bidi" },
          arNum(rows.length) + " جهاز — " + arNum(nCodes) + " عندهم أكواد · " + arNum(nSym) + " عندهم جداول أعراض · "
          + arNum(nTech) + " عندهم قاعدة فنية · " + arNum(empty) + " لسه مفيش لهم بيانات")),
      input, host);
    draw();
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}

export async function renderDevice(devSlug) {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const idx = await devicesIndex();
    const d = (idx.devices || []).find((x) => x.id === devSlug);
    if (!d) { page.replaceChildren(emptyState("لسه مفيش بيانات للجهاز ده")); return page; }
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, d.device),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" }, arNum(itemCount(d)) + " بند · " + arNum(d.brands.length) + " ماركة"),
      ...d.brands.map((b) => card(b.brand, arNum(b.items || 0) + " بند · " + arNum(b.models) + " موديل",
        "#/devices/" + d.id + "/" + (b.file || "").replace(/\.json$/, ""))));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}

export async function renderDeviceBrand(devSlug, fileKey) {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const data = await brandFile(fileKey + ".json");
    const models = Object.entries(data.models || {});
    models.sort((a, b) => b[1].length - a[1].length);
    const blocks = models.map(([m, list]) => el("details", { class: "card", style: "padding:12px" },
      el("summary", { style: "cursor:pointer;font-weight:600;font-size:14px" },
        el("bdi", { dir: "auto", class: "bidi" }, m) + " · " + arNum(list.length) + " بند"),
      el("div", { style: "margin-top:8px" }, ...list.slice(0, 40).map(itemBlock),
        list.length > 40 ? el("div", { class: "t-meta", style: "margin-top:8px;color:var(--mut)" },
          "بيتعرض أول " + arNum(40) + " من " + arNum(list.length) + " — ضيّق البحث بالكود أو المكوّن.") : null)));
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, el("bdi", { dir: "auto", class: "bidi" }, data.brand || "—")),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
        (data.device || "") + " · " + arNum(models.length) + " موديل"),
      ...(blocks.length ? blocks : [emptyState("لسه مفيش بيانات")]));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}
