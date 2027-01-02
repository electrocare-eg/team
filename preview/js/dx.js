import { el, toast, arNum, openSheet, emptyState, loadingState } from "./ui.js?v=588";
import { db, collection, getDocs, addDoc, serverTimestamp, query, limit } from "./fb.js?v=588";
import { logActivity, currentIdentity } from "./store.js?v=588";
import { modelsTab } from "./models.js?v=588";
import { loadERef, advisoryFor, parseBand, safetyGate, renderERef, compressorCard } from "./eref.js?v=588";
import { openRefFlow } from "./refdx.js?v=588";
import { openScanSheet } from "./ocr.js?v=588";
import { openCodesScreen, codeLookupCard } from "./codes.js?v=588";
import { extraPathsSection, treesFor, allTrees } from "./trees.js?v=588";
import { loadCore, loadBrandsPart, loadDevicePart } from "./dxdata.js?v=588";

let DX = null;
let PARTS_BY_CODE = {};

const _devLoaded = new Set();

export async function loadDx() {
  if (DX) return DX;
  const core = await loadCore();
  DX = Object.assign({}, core, {
    components: [], flows: [], flowMap: [], modelReferenceValues: [], brandAppliances: []
  });
  return DX;
}

/* الماركات المرتبطة بالأجهزة (جزء لوحده، بيتحمّل لما تبويب الماركات يتفتح) */
export async function ensureBrands() {
  await loadDx();
  if (DX.brandAppliances.length) return DX.brandAppliances;
  const j = await loadBrandsPart();
  DX.brandAppliances = j.brandAppliances || [];
  return DX.brandAppliances;
}

/* مكوّنات ومسارات جهاز واحد بس، بتتحمّل لما الجهاز يتفتح */
export async function ensureDevice(applianceId) {
  await loadDx();
  if (!applianceId || _devLoaded.has(applianceId)) return DX;
  _devLoaded.add(applianceId);
  let j;
  try { j = await loadDevicePart(applianceId); }
  catch (e) { _devLoaded.delete(applianceId); if (e && e.code === "data-missing") return DX; throw e; }
  DX.components.push(...(j.components || []));
  DX.flows.push(...(j.flows || []));
  DX.flowMap.push(...(j.flowMap || []));
  DX.modelReferenceValues.push(...(j.modelReferenceValues || []));
  return DX;
}

export async function ensureDeviceByName(applianceName) {
  await loadDx();
  const a = (DX.appliances || []).find((x) => x.Appliance_Name_AR === applianceName);
  if (a) return ensureDevice(a.Appliance_ID);
  return DX;
}

async function loadPartsIndex() {
  if (Object.keys(PARTS_BY_CODE).length) return PARTS_BY_CODE;
  const res = await getDocs(query(collection(db, "parts"), limit(2000)));
  for (const d of res.docs) {
    const p = d.data();
    if (p.code) PARTS_BY_CODE[p.code] = { id: d.id, ...p };
  }
  return PARTS_BY_CODE;
}

const uniq = (arr) => [...new Set(arr.filter(Boolean))];

/* ربط اسم الجهاز في التطبيق بفئة الجهاز في قاعدة التشخيص */
export const COOLING = ["الثلاجة المنزلية", "الديب فريزر الأفقي", "الفريزر الرأسي", "ثلاجة العرض التجارية", "الميني بار", "كولدير / مبرد مياه"];

export const APPLIANCE_MAP = {
  "ثلاجة": "الثلاجة المنزلية", "ثلاجة عرض": "ثلاجة العرض التجارية", "ديب فريزر": "الديب فريزر الأفقي",
  "فريزر رأسي": "الفريزر الرأسي", "ميني بار": "الميني بار", "كولر مياه": "كولدير / مبرد مياه",
  "غسالة أوتوماتيك": "الغسالة الأوتوماتيك", "غسالة فوق أوتوماتيك": "الغسالة فوق الأوتوماتيك",
  "غسالة حوضين": "الغسالة نصف أوتوماتيك / حوضين", "مجفف": "مجفف الملابس", "بوتاجاز": "البوتاجاز",
  "فرن كهربائي": "الفرن الكهربائي", "فرن بلت إن": "فرن بلت إن", "قلاية هوائية": "القلاية الهوائية",
  "تكييف": "تكييف",
  "ميكروويف": "الميكروويف", "مسطح غاز": "المسطح الغاز", "مسطح سيراميك": "المسطح الكهربائي / السيراميك / الحث",
  "شفاط مطبخ": "شفاط المطبخ", "غسالة أطباق": "غسالة الأطباق", "سخان كهرباء": "سخان المياه",
  "سخان غاز": "سخان المياه", "مكنسة كهربائية": "المكنسة الكهربائية", "عجان": "العجان / ماكينة العجن",
  "كبة ومحضر طعام": "محضر الطعام", "ماكينة قهوة": "ماكينة القهوة", "تليفزيون": "التلفزيون / الشاشة",
  "مبرد هواء": "مبرد الهواء الصحراوي"
};

function countsOf(device) {
  const c = DX && DX.counts && DX.counts.byName && DX.counts.byName[device];
  return c ? c : { c: componentsOf(device).length, f: flowsOf(device).length };
}

function componentsOf(device) {
  return DX.components.filter((c) => c.Appliance_Name_AR === device);
}
function flowsOf(device) {
  return DX.flows.filter((f) => f.Appliance_Name_AR === device);
}

/* ---------------- مكتبة فنية ---------------- */
export async function renderDxLibrary(ME) {
  const page = el("div", { class: "page" }, loadingState());
  await loadDx();
  let q = "";
  let mode = "dev";
  const draw = () => {
    const brandCards = () => {
      const brands = DX.brands.filter((b) => !q || b.Brand_Name_AR.includes(q) || String(b.Brand_Name_EN || "").toLowerCase().includes(q.toLowerCase()));
      return el("div", {}, ...(brands.length ? brands.map((b) => {
        const devs = DX.brandAppliances.filter((x) => x.Brand_Name_EN === b.Brand_Name_EN).length;
        return el("div", { class: "card tap", onclick: () => location.hash = "#/brand/" + encodeURIComponent(b.Brand_Name_EN) },
          el("div", { class: "row between" },
            el("div", {}, el("h3", {}, b.Brand_Name_AR),
              el("div", { class: "muted" }, [b.Brand_Name_EN, b.Brand_ID].filter(Boolean).join(" · ")),
              el("div", { class: "tiny" }, arNum(devs) + " جهاز مرتبط بالماركة")),
            el("span", { class: "pill" }, b.Brand_Class || "—")));
      }) : [emptyState("مفيش ماركة بالاسم ده.")]));
    };
    const list = DX.appliances.filter((a) => !q || a.Appliance_Name_AR.includes(q) || String(a.Appliance_Family || "").includes(q));
    const listNode = el("div", {}, list.map((a) => {
      const _n = countsOf(a.Appliance_Name_AR);
      const comps = _n.c;
      const flows = _n.f;
      return el("div", { class: "card tap", onclick: () => location.hash = "#/dx/" + encodeURIComponent(a.Appliance_Name_AR) },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, a.Appliance_Name_AR),
            el("div", { class: "muted" }, [a.Appliance_Family, a.Appliance_ID].filter(Boolean).join(" · ")),
            el("div", { class: "tiny" }, arNum(comps) + " مكوّن · " + arNum(flows) + " مسار تشخيص")),
          el("span", { class: "pill done" }, a.In_Service_Catalog === "نعم" || a.In_Service_Catalog === "Yes" ? "داخل الخدمة" : "خارج الخدمة")));
    }));
    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/more" }, "→ رجوع"),
      el("h2", { class: "title" }, "المكتبة الفنية"),
      el("button", { class: "btn sm", style: "margin:8px 0", onclick: () => openCodesScreen(null) }, "🔎 أكواد الأعطال"),
      el("div", { class: "subtitle" }, arNum(DX.appliances.length) + " جهاز · " + arNum(DX.brands.length) + " ماركة · " + arNum(DX.counts ? DX.counts.components : DX.components.length) + " مكوّن · " + arNum((DX.counts ? DX.counts.flows : DX.flows.length) + allTrees(DX).length) + " مسار تشخيص · " + arNum(DX.measurements.length) + " طريقة قياس"),
      el("div", { class: "chips" },
        [["dev", "الأجهزة"], ["brand", "الماركات"]].map(([k, label]) =>
          el("button", { class: "chip" + (mode === k ? " on" : ""), onclick: () => { mode = k; if (k === "brand") { ensureBrands().then(draw).catch(draw); } else draw(); } }, label)),
        el("button", { class: "chip", onclick: () => location.hash = "#/coverage" }, "التغطية والجودة"),
        el("button", { class: "chip", onclick: () => location.hash = "#/quality" }, "جودة البيانات"),
        (ME && ME.role === "admin") ? el("button", { class: "chip", onclick: () => location.hash = "#/reconcile" }, "مطابقة المخزون") : null,
        el("button", { class: "chip", onclick: () => location.hash = "#/compressors" }, "دليل الضواغط"),
        el("button", { class: "chip", onclick: () => location.hash = "#/refs" }, "المراجع الفنية"),
        el("button", { class: "chip", onclick: () => location.hash = "#/techguide" }, "دليلك الفني"),
        el("button", { class: "chip", onclick: () => location.hash = "#/search" }, "بحث فني"),
        el("button", { class: "chip", onclick: () => location.hash = "#/refrig" }, "مرجع التبريد"),
        el("button", { class: "chip", onclick: () => location.hash = "#/boards" }, "لوحات التحكم")),
      el("div", { class: "search" }, el("input", { placeholder: mode === "dev" ? "دوّر على جهاز" : "دوّر على ماركة", value: q, oninput: (e) => { q = e.target.value.trim(); draw(); } })),
      mode === "dev" ? listNode : brandCards()
    );
  };
  draw();
  return page;
}

export async function renderDxBrand(ME, brandEN) {
  const page = el("div", { class: "page" }, loadingState());
  await loadDx();
  await ensureBrands();
  const b = DX.brands.find((x) => x.Brand_Name_EN === brandEN);
  if (!b) { page.replaceChildren(emptyState("الماركة مش موجودة.")); return page; }
  const links = DX.brandAppliances.filter((x) => x.Brand_Name_EN === brandEN);
  const cards = links.map((l) => {
    const dev = l.Appliance_Name_AR;
    const _bn = countsOf(dev);
    const comps = _bn.c;
    const flows = _bn.f;
    return el("div", { class: "card tap", onclick: () => location.hash = "#/dx/" + encodeURIComponent(dev) },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, dev),
          el("div", { class: "tiny" }, arNum(comps) + " مكوّن · " + arNum(flows) + " مسار · موديلات: يلزم تسجيلها")),
        el("span", { class: "pill warn" }, l.Model_Level_Status || "غير مؤكد على مستوى الموديل")));
  });
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
    el("h2", { class: "title" }, b.Brand_Name_AR),
    el("div", { class: "subtitle" }, [b.Brand_Name_EN, b.Brand_ID, b.Brand_Class].filter(Boolean).join(" · ") + " · " + arNum(links.length) + " جهاز"),
    el("div", { class: "tiny", style: "margin:8px 0" }, "اختر الجهاز، وبعدها سجّل الموديل الفعلي من تبويب «الموديلات» عشان تفتح المرجع الفني الكامل بتاعه."),
    el("div", {}, ...(cards.length ? cards : [emptyState("مفيش أجهزة مرتبطة بالماركة دي في الدليل.")])),
    el("div", { class: "tiny", style: "margin-top:12px" }, "ارتباط الماركة بالجهاز في الدليل مش إثبات إن الموديل ده موجود فعلاً — الموديل بيتأكد من الجهاز نفسه أو من دليل المصنع.")
  );
  return page;
}

export async function renderDxDevice(ME, device) {
  const page = el("div", { class: "page" }, loadingState());
  await loadDx();
  const app = DX.appliances.find((a) => a.Appliance_Name_AR === device);
  if (!app) { page.replaceChildren(emptyState("الجهاز مش موجود في المكتبة.")); return page; }
  await ensureDevice(app.Appliance_ID);
  const comps = componentsOf(device);
  const flows = flowsOf(device);
  const groups = uniq(comps.map((c) => c.Component_Group));
  let tab = "comp";
  let q = "";

  const draw = () => {
    let body;
    if (tab === "comp") {
      const filtered = comps.filter((c) => !q || [c.Component_Name_AR, c.Technical_Alias, c.Component_Group, c.Typical_Symptoms].join(" ").includes(q));
      const byGroup = {};
      for (const c of filtered) (byGroup[c.Component_Group] = byGroup[c.Component_Group] || []).push(c);
      body = el("div", {}, Object.keys(byGroup).map((g) =>
        el("div", {}, el("div", { class: "section-title" }, g),
          byGroup[g].map((c) => el("div", { class: "card tap", onclick: () => openComponent(c) },
            el("div", { class: "row between" },
              el("div", {}, el("h3", {}, c.Component_Name_AR),
                el("div", { class: "tiny" }, [c.Component_ID, c.SparePart_Ref].filter(Boolean).join(" · ")),
                isGenericSym(c.Typical_Symptoms)
                  ? el("div", { class: "tiny", style: "color:#9a6200" }, "بصمة العطل لسه مش موثقة")
                  : (c.Symptoms_Source && String(c.Symptoms_Source).indexOf("مقترحة") >= 0
                      ? el("div", { class: "tiny", style: "color:#9a6200" }, "بصمة مقترحة — مستنية مراجعة بلال")
                      : null)),
              el("span", { class: "pill" }, c.Component_Type || "—")))))));
    } else if (tab === "meas") {
      body = el("div", {}, DX.measurements.filter((m) => !m.Applies_To || m.Applies_To.includes(device)).map((m) => el("div", { class: "card" },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, m.Measurement_Type_AR),
            el("div", { class: "tiny" }, m.Measurement_ID + " · " + m.Meter_Mode_EN)),
          el("span", { class: "pill" }, m.Unit || "—")),
        el("div", { class: "muted", style: "margin-top:6px" }, m.Purpose),
        el("div", { class: "tiny", style: "margin-top:6px" }, "القراءة المرجعية: " + (m.Reference_Reading || "غير مسجلة")),
        el("div", { class: "tiny" }, "السلامة: " + (m.Safety || "—")),
        m.Verification_Status ? el("span", { class: "pill work" }, m.Verification_Status) : null)));
    } else if (tab === "flow") {
      const flowCards = flows.map((f) => el("div", { class: "card" },
        el("div", { class: "row between" },
          el("div", {},
            el("h3", {}, f.Customer_Symptom),
            el("div", { class: "tiny" }, f.Flow_ID + " · " + (f.Priority || ""))),
          el("button", { class: "btn primary sm", onclick: () => openFlow(f) }, "ابدأ")),
        el("div", { class: "muted", style: "margin-top:6px" }, "الاحتمالات: " + String(f.Potential_Causes || "—").slice(0, 160))));
      body = el("div", {}, ...(flowCards.length ? flowCards : [emptyState("مفيش مسارات في قاعدة التشخيص لهذا الجهاز.")]),
        extraPathsSection(DX, device));
    } else { body = el("div", {}); }
    if (tab === "eref") renderERef(device).then((v) => { const box = document.getElementById("eref_box"); if (box) box.replaceChildren(...v.childNodes); });
    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
      el("h2", { class: "title" }, device),
      el("button", { class: "btn sm", style: "margin-bottom:8px", onclick: () => openScanSheet(null) }, "📷 ابحث بالصورة (ملصق الجهاز)"),
      el("div", { class: "subtitle" }, [app.Appliance_Family, arNum(comps.length) + " مكوّن", arNum(flows.length + treesFor(DX, device).length) + " مسار"].filter(Boolean).join(" · ")),
      el("div", { class: "chips" },
        [["comp", "المكونات"], ["meas", "طرق القياس"], ["flow", "مسارات التشخيص"], ["model", "الموديلات"], ["eref", "المرجع الكهربائي"]].map(([k, label]) =>
          el("button", { class: "chip" + (tab === k ? " on" : ""), onclick: () => { tab = k; draw(); } }, label))),
      tab === "comp" ? el("div", { class: "search" }, el("input", { placeholder: "دوّر على مكوّن أو مرادف", value: q, oninput: (e) => { q = e.target.value.trim(); draw(); } })) : null,
      tab === "comp" ? el("div", { class: "tiny" }, arNum(groups.length) + " مجموعة") : null,
      tab === "model" ? modelsTab(device) : null,
      tab === "eref" ? el("div", { id: "eref_box" }, loadingState()) : null,
      body
    );
  };
  draw();
  return page;
}

function openComponent(c) {
  openSheet(c.Component_Name_AR, [c.Component_ID, c.SparePart_Ref].filter(Boolean).join(" · "), () => el("div", {},
    row("المجموعة", c.Component_Group), row("النوع", c.Component_Type), row("المرادف", c.Technical_Alias),
    row("الوظيفة", c.Function), row("طريقة القياس", c.Measurement_Method),
    row("أعراض التلف", isGenericSym(c.Typical_Symptoms) ? null : c.Typical_Symptoms),
    isGenericSym(c.Typical_Symptoms)
      ? el("div", { style: "margin-bottom:8px" },
          el("div", { class: "tiny" }, "أعراض التلف"),
          el("div", { class: "row", style: "gap:8px;align-items:center;flex-wrap:wrap" },
            el("span", { class: "pill work" }, "بصمة العطل لسه مش موثقة"),
            el("span", { class: "muted" }, "غير مسجلة")))
      : null,
    (c.Symptoms_Source
      ? el("div", { style: "margin-bottom:8px" },
          el("div", { class: "tiny" }, "مصدر البصمة"),
          el("div", { class: "row", style: "gap:6px;align-items:center;flex-wrap:wrap" },
            el("span", { class: "pill " + (String(c.Symptoms_Source).indexOf("مقترحة") === 0 || String(c.Symptoms_Source).indexOf("بصمة مقترحة") === 0 ? "work" : "done") },
              String(c.Symptoms_Source).indexOf("مقترحة") >= 0 ? "مقترحة — مستنية مراجعة بلال" : "مراجعة بلال"),
            el("span", { class: "muted tiny" }, c.Symptoms_Source)))
      : null),
    row("الأعطال المحتملة", c.Potential_Causes),
    row("تحذير السلامة", c.Diagnostic_Caution), row("ملاحظة المطابقة", c.Matching_Note),
    row("حالة الموديل", c.Model_Specific_Status || "غير مسجلة"),
    el("div", { class: "tiny", style: "margin-top:10px" }, "القطعة في المخزن بكود " + (c.SparePart_Ref || "—"))
  ));
}

const row = (k, v) => v ? el("div", { style: "margin-bottom:8px" }, el("div", { class: "tiny" }, k), el("div", {}, v)) : null;

/* ---------------- محرك التشخيص ---------------- */
/* النص العام اللي بيتكرر في Typical_Symptoms مش بصمة عطل — مايتقريش كأنه معلومة */
const GENERIC_SYM_PAT = /حسب وظيفة|أعراض أداء\/توقف/;
export const isGenericSym = (t) => {
  const s = String(t || "").trim();
  if (!s) return true;
  if (GENERIC_SYM_PAT.test(s)) return true;
  if (String(t || "").length === 0) return true;
  return false;
};

function rankCandidates(flow, comps) {
  const FILLER = ["حسب", "وظيفة", "الجهاز", "المكوّن", "المكون", "عام"];
  const causes = String(flow.Potential_Causes || "").split(/[؛;،,]/).map((s) => s.trim()).filter(Boolean);
  const scored = comps.map((c) => {
    const hay = [c.Component_Name_AR, c.Technical_Alias, isGenericSym(c.Typical_Symptoms) ? "" : c.Typical_Symptoms, c.Component_Group].join(" ");
    let score = 0; const why = [];
    for (const cause of causes) {
      const words = cause.split(/\s+/).filter((w) => w.length > 2 && !FILLER.includes(w));
      const hit = words.some((w) => hay.includes(w)) || hay.includes(cause);
      if (hit) { score += 1; why.push(cause); }
    }
    return { c, score, why };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  return scored.slice(0, 6);
}

function expectedKinds(mode) {
  const t = String(mode || "");
  const out = [];
  if (t.includes("بزر") || t.includes("استمرارية")) out.push("استمرارية");
  if (/Ω|أوم/.test(t)) out.push("مقاومة");
  if (/kΩ|MΩ/.test(t)) out.push("مقاومة");
  if (/أمبير|\bA\b/.test(t)) out.push("تيار");
  if (/\bV\b|فولت|جهد/.test(t)) out.push("جهد");
  if (/µF|سعة/.test(t)) out.push("سعة");
  if (/bar|kPa|psig|ضغط/.test(t)) out.push("ضغط");
  if (/Hz|تردد/.test(t)) out.push("تردد");
  if (/rpm|سرعة/.test(t)) out.push("سرعة");
  return out.length ? out : null;
}

function healthyKind(text) {
  const t = String(text || "");
  const cands = [
    [/Ω|أوم|اوم/, "مقاومة"],
    [/\bV\b|فولت/, "جهد"],
    [/أمبير|\bA\b/, "تيار"],
    [/µF|سعة/, "سعة"],
    [/bar|kPa|psig/, "ضغط"],
    [/°C|حرارة/, "حرارة"],
    [/Hz|تردد/, "تردد"],
    [/rpm|سرعة/, "سرعة"],
  ];
  let best = null, pos = Infinity;
  for (const [re, kind] of cands) {
    const m = t.match(re);
    if (m && m.index < pos) { pos = m.index; best = kind; }
  }
  return best;
}

function bestMeasurement(component) {
  const text = String(component.Measurement_Method || "");
  const map = [["جهد", "جهد متردد"], ["تيار", "تيار متردد"], ["مقاومة", "مقاومة"], ["استمرارية", "استمرارية"], ["عزل", "عزل"], ["سعة", "سعة"], ["ضغط", "ضغط"], ["حرارة", "حرارة"]];
  for (const [k, t] of map) if (text.includes(k)) {
    const m = DX.measurements.find((x) => String(x.Measurement_Type_AR).includes(t));
    if (m) return m;
  }
  return null;
}

export async function openDiagnosisForWorkOrder(wo, ME, onSaved) {
  await loadDx();
  const appliance = APPLIANCE_MAP[wo.device] || "";
  if (appliance) await ensureDeviceByName(appliance);
  const flows = appliance ? DX.flows.filter((f) => f.Appliance_Name_AR === appliance) : [];
  if (!flows.length) {
    openSheet("الفحص والتشخيص", "الجهاز: " + (wo.device || "—"), () => el("div", {},
      el("div", { class: "card" }, el("div", { class: "muted" },
        appliance ? "مفيش مسارات تشخيص موثقة للجهاز ده في قاعدة البيانات." : "جهاز أمر الشغل مش مربوط بفئة في قاعدة التشخيص — عدّل الجهاز الأول.")),
      el("div", { class: "tiny" }, "المكتبة الفنية متاحة للمكونات وطرق القياس.")));
    return;
  }
  openSheet("اختر شكوى العميل", (wo.device || "") + " · " + wo.woCode, (close) => el("div", {},
    flows.map((f) => el("button", { class: "btn ghost block", style: "margin-bottom:8px;justify-content:flex-start;text-align:right",
      onclick: () => { close(); openFlow(f, { wo, ME, onSaved }); } }, f.Customer_Symptom)),
    el("div", { class: "tiny", style: "margin-top:8px" }, arNum(flows.length) + " مسار لهذا الجهاز — كل مسار بيبدأ من الشكوى ويوصل لاختبار تأكيدي."),
    extraPathsSection(DX, appliance)));
}

/* ---------------- قاعدة الدليل ----------------
   ممنوع تأكيد مكوّن إلا بقراءة داخل نطاق غير طبيعي موثق للموديل نفسه (Model_Measurements / Model_Reference_Values).
   لو مفيش نطاق موثق: القراءة تتفسر بنص طريقة القياس الموثق، والنتيجة «احتمال قائم — محتاج تأكيد» أو استبعاد مؤقت. */
const NO_BAND_MSG = "مفيش قيمة مرجعية موثقة للموديل ده — فمفيش تأكيد نهائي. التأكيد بيتفتح أول ما تتسجل القيمة المرجعية بمصدرها.";

function documentedBand(wo, componentId, measurementId) {
  const modelId = wo && (wo.modelId || wo.model_id);
  if (!modelId) return null;
  const rows = (DX.modelMeasurements || []).filter((r) => r.Model_ID === modelId && r.Component_ID === componentId &&
    (!measurementId || !r.Measurement_ID || r.Measurement_ID === measurementId));
  for (const r of rows) {
    const min = Number(r.Value_Min), max = Number(r.Value_Max);
    if (r.Value_Min !== "" && r.Value_Max !== "" && isFinite(min) && isFinite(max) && (r.Source_ID || r.Source_Document)) {
      return { min, max, unit: r.Unit || "", source: r.Source_Document || r.Source_ID, page: r.Source_Page_or_Section || "" };
    }
  }
  return null;
}

function classifyReading(method, value, band, adv, advBand) {
  const v = Number(String(value).replace(",", "."));
  if (adv && adv.__mismatch) {
    return { verdict: "pending", why: "القراءة اتسجلت بطريقة مختلفة (" + (method.Measurement_Type_AR || "—") + ") عن طريقة المرجع الاسترشادي (" + adv.mode + ") — مش ممكن مقارنتها بالمرجع الاسترشادي، والقراءة مسجلة كملاحظة لحد ما تتقاس بالطريقة الصح" };
  }
  if (!isFinite(v)) return { verdict: "pending", why: "القراءة مش رقم مقروء — سجّل قيمة رقمية" };
  if (band) {
    const abnormal = v < band.min || v > band.max;
    return abnormal
      ? { verdict: "confirmed", why: "قراءة خارج النطاق الموثق " + band.min + "–" + band.max + " " + band.unit }
      : { verdict: "excluded", why: "قراءة داخل النطاق الموثق " + band.min + "–" + band.max + " " + band.unit + " — المكوّن مستبعد" };
  }
  if (adv && advBand) {
    const outside = (advBand.min !== undefined && v < advBand.min) || (advBand.max !== undefined && v > advBand.max);
    if (outside) return { verdict: "strong", why: "قراءة خارج المدى الاسترشادي " + adv.healthy + " — المرجع: " + adv.source + ". احتمال قوي، والتأكيد محتاج قيمة موثقة للموديل" };
    return { verdict: "excluded", why: "قراءة داخل المدى الاسترشادي " + adv.healthy + " — المكوّن مستبعد كسبب رئيسي (استرشادي)" };
  }
  const t = String(method.Measurement_Type_AR || "");
  const interp = String(method.Abnormal_Reading_Interpretation || "");
  if ((t.includes("جهد") || t.includes("تيار")) && v === 0) {
    return { verdict: "supply", why: "قراءة صفر على " + t + " — نص الطريقة الموثق: " + interp + " · يعني المشكلة في التغذية/التوصيل، مش في المكوّن" };
  }
  if ((t.includes("استمرارية") || t.includes("مقاومة")) && v === 0) {
    return { verdict: "short", why: "صفر أوم على " + t + " — نص الطريقة الموثق: " + interp + " · قصر/استمرارية مش تأكيد للمكوّن" };
  }
  return { verdict: "pending", why: NO_BAND_MSG };
}

const VERDICT_LABEL = {
  confirmed: { ar: "مؤكد بدليل موثق", cls: "done" },
  excluded: { ar: "مستبعد — قراءة سليمة", cls: "done" },
  supply: { ar: "مستبعد مؤقتًا — تشاور على التغذية", cls: "warn" },
  short: { ar: "مستبعد مؤقتًا — قصر/استمرارية", cls: "warn" },
  strong: { ar: "احتمال قوي — محتاج تأكيد", cls: "warn" },
  pending: { ar: "احتمال قائم — محتاج تأكيد", cls: "warn" }
};

export function openFlow(flow, ctx = null) {
  const comps = componentsOf(flow.Appliance_Name_AR);
  const mapRow = (DX.flowMap || []).find((m) => m.Flow_ID === flow.Flow_ID);
  const mappedIds = mapRow && /CP-/.test(String(mapRow.Candidate_Component_IDs || ""))
    ? String(mapRow.Candidate_Component_IDs).split(/[,،]/).map((x) => x.trim()).filter(Boolean) : [];
  const mapped = mappedIds.map((id) => comps.find((c) => c.Component_ID === id)).filter(Boolean);
  const ranked = mapped.length ? mapped.map((c) => ({ c, why: ["مرشّح حسب العرض"] })) : rankCandidates(flow, comps);
  const answers = {};
  const state = { steps: [], confirmed: null };

  openSheet("تشخيص: " + flow.Customer_Symptom, flow.Flow_ID + " · " + flow.Appliance_Name_AR, (close) => {
    const body = el("div", {});

    const render = () => {
      const kids = [];
      kids.push(el("div", { class: "card", style: "background:#F4F7FA" },
        el("h3", {}, "شكوى العميل"), el("div", { class: "muted" }, flow.Customer_Symptom),
        el("div", { class: "tiny", style: "margin-top:6px" }, "الأولوية: " + (flow.Priority || "—"))));
      if (COOLING.includes(flow.Appliance_Name_AR)) {
        kids.push(el("div", { class: "card", style: "background:#E8FBF7" },
          el("h3", {}, "تشخيص دورة التبريد — قراءات ضغط/حرارة/أمبير"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "ابدأ من هنا: ضغط سكون، سحب، طرد، سوبرهيت، سبكولينج، أمبير، وفرق حرارة على الفلتر المجفف — مش أوم."),
          el("button", { class: "btn primary sm", style: "margin-top:8px", onclick: () => openRefFlow(flow, ctx) }, "ابدأ قراءات دورة التبريد")));
      }

      const questions = String(flow.Triage_Questions || "").split("؟").map((s) => s.trim()).filter(Boolean);
      const codeBox = el("div", { class: "card" }, el("div", { class: "tiny" }, "تحميل أكواد الأعطال…"));
      kids.push(codeBox);
      codeLookupCard(DX, (ctx && ctx.wo && ctx.wo.brand) || "").then((n) => { codeBox.replaceChildren.apply(codeBox, [...n.childNodes]); }).catch(() => { codeBox.replaceChildren(el("div", { class: "tiny" }, "أكواد الأعطال مش متاحة الآن")); });

      kids.push(el("div", { class: "section-title" }, "أسئلة الفرز (١)"));
      kids.push(el("div", { class: "card" }, questions.map((qq, i) =>
        el("div", { class: "field" },
          el("label", {}, qq + "؟"),
          el("input", { value: answers[i] || "", oninput: (e) => { answers[i] = e.target.value; } })))));

      kids.push(el("div", { class: "section-title" }, "الاحتمالات المرشحة (٢) — مش تشخيص"));
      if (!ranked.length) {
        kids.push(el("div", { class: "card" }, el("div", { class: "muted" }, "الاحتمالات في المسار عامة، ومفيش ربط مباشر بمكونات موثقة. راجع قائمة المكونات واختار اللي تختبره.")));
      } else {
        kids.push(el("div", {}, ranked.map(({ c, why }, i) => {
          const st = state.steps.filter((s) => s.componentId === c.Component_ID).pop();
          const lbl = st ? VERDICT_LABEL[st.verdict] : null;
          return el("div", { class: "card" },
            el("div", { class: "row between" },
              el("div", {}, el("h3", {}, arNum(i + 1) + ". " + c.Component_Name_AR),
                el("div", { class: "tiny" }, [c.Component_ID, c.SparePart_Ref].filter(Boolean).join(" · ")),
                el("div", { class: "tiny" }, "سبب الترشيح: " + why.slice(0, 2).join(" / "))),
              el("span", { class: "pill " + (lbl ? lbl.cls : "") }, lbl ? lbl.ar : "مفتوح")),
            el("div", { class: "actions" },
              el("button", { class: "btn sm ghost", onclick: () => openTest(flow, c) }, "اختبر المكوّن")));
        })));
      }

      if (state.steps.length) {
        kids.push(el("div", { class: "section-title" }, "الاختبارات والقراءات (٣)"));
        kids.push(el("div", {}, state.steps.map((s) => {
          const lbl = VERDICT_LABEL[s.verdict];
          return el("div", { class: "card" },
            el("div", { class: "row between" },
              el("div", {}, el("h3", {}, s.componentName),
                el("div", { class: "tiny" }, s.method + " · القراءة: " + s.value + " " + s.unit)),
              el("span", { class: "pill " + lbl.cls }, lbl.ar)),
            el("div", { class: "tiny", style: "margin-top:6px" }, "التفسير: " + s.why));
        })));
      }

      kids.push(el("div", { class: "section-title" }, "الخلاصة (٤)"));
      if (state.confirmed) {
        const p = PARTS_BY_CODE[state.confirmed.partRef];
        kids.push(el("div", { class: "card", style: "border:2px solid #2ED9C3" },
          el("h3", {}, "تشخيص مدعوم بدليل موثق"),
          el("div", { class: "muted" }, state.confirmed.componentName),
          el("div", { class: "tiny", style: "margin-top:6px" }, "الدليل: " + state.confirmed.evidence),
          el("div", { class: "tiny" }, "القطعة: " + (state.confirmed.partRef || "—") + " — " +
            (p ? (p.name + " · المتاح: " + (p.qty ?? "غير محددة")) : "مش موجودة في المخزن — اطلب شراء"))));
      } else {
        const last = state.steps[state.steps.length - 1];
        const pending = ranked.filter(({ c }) => {
          const st = state.steps.filter((s) => s.componentId === c.Component_ID).pop();
          return !st || st.verdict === "pending" || st.verdict === "supply" || st.verdict === "short";
        });
        kids.push(el("div", { class: "card" },
          el("h3", {}, "احتمال قائم — محتاج تأكيد"),
          el("div", { class: "muted" }, "مفيش تشخيص نهائي. القراءة اتسجلت واتفسرت، بس مش دليل قاطع على المكوّن."),
          last ? el("div", { class: "tiny", style: "margin-top:6px" }, "آخر قراءة: " + last.componentName + " · " + last.method + " = " + last.value + " " + last.unit + " — " + last.why) : null,
          el("div", { class: "tiny", style: "margin-top:6px" }, "الاختبار التالي: " + (pending.length ? pending[0].c.Component_Name_AR + " — " + (pending[0].c.Measurement_Method || "راجع طريقة القياس") : (flow.Next_Action || "—"))),
          el("div", { class: "tiny", style: "margin-top:6px" }, NO_BAND_MSG)));
      }

      kids.push(el("div", { class: "section-title" }, "السلامة"));
      kids.push(el("div", { class: "card", style: "background:#FFF6E5" }, el("div", {}, flow.Safety_Requirements || "—")));

      body.replaceChildren(...kids);
    };

    const openTest = (f, c) => safetyGate(() => {
      const adv = advisoryFor(f.Appliance_Name_AR, c.Component_Name_AR + " " + (c.Technical_Alias || ""));
      const autoKinds = adv ? expectedKinds(adv.mode) : null;
      const compKinds = expectedKinds(c.Measurement_Method);
      let m = null;
      // لو طريقة قياس المكوّن نفسها بتطلب ضغط، الضغط هو الاختيار الأول (بنود دورة التبريد)
      if (compKinds && compKinds.includes("ضغط")) m = DX.measurements.find((x) => String(x.Measurement_Type_AR).includes("ضغط"));
      if (!m && autoKinds) for (const k of autoKinds) { m = DX.measurements.find((x) => String(x.Measurement_Type_AR).includes(k)); if (m) break; }
      openSheet("اختبار: " + c.Component_Name_AR, c.Component_ID + " · " + f.Flow_ID, (closeTest) => {
        const advKind = adv ? healthyKind(adv.healthy) : null;
        const advKinds = adv ? expectedKinds(adv.mode) : null;
        const warnBox = el("div", { class: "card", style: "background:#FFF6E5;display:none" },
          el("div", { class: "tiny", style: "font-weight:700" }, "تنبيه: طريقة القياس المختارة مختلفة عن اللي المرجع الاسترشادي بيوصي بيها"),
          el("div", { class: "tiny", style: "margin-top:4px" }, adv ? ("المرجع بيقول: وضع القياس " + adv.mode + " — راجع اختيارك قبل ما تقيس.") : ""));
        const refreshWarn = () => {
          if (!advKinds) { warnBox.style.display = "none"; return; }
          const sel = document.getElementById("t_method");
          const mm = DX.measurements.find((x) => x.Measurement_ID === (sel && sel.value));
          const ok = mm && (advKind ? String(mm.Measurement_Type_AR).includes(advKind)
            : (advKinds || []).some((t) => String(mm.Measurement_Type_AR).includes(t)));
          warnBox.style.display = ok ? "none" : "block";
        };
        const wrap = el("div", {},
          el("div", { class: "card", style: "background:#F4F7FA" },
            el("div", { class: "tiny" }, "طريقة القياس"),
            (() => {
              const sel = el("select", { id: "t_method", onchange: refreshWarn });
              sel.append(el("option", { value: "" }, "— اختر طريقة القياس —"));
              for (const x of DX.measurements) sel.append(el("option", { value: x.Measurement_ID }, x.Measurement_Type_AR + " (" + x.Unit + ")"));
              sel.value = m ? m.Measurement_ID : "";
              return sel;
            })()),
          warnBox,
          m ? el("div", { class: "card" }, el("div", { class: "tiny" }, "الإجراء: " + m.Procedure), el("div", { class: "tiny", style: "margin-top:6px" }, "السلامة: " + m.Safety))
            : el("div", { class: "card", style: "background:#F4F7FA" },
                el("div", { class: "tiny", style: "font-weight:700" }, "مفيش مرجع استرشادي يحدد طريقة القياس للمكوّن ده"),
                el("div", { class: "tiny", style: "margin-top:4px" }, "طريقة القياس الموصى بها في بطاقة المكوّن: " + (c.Measurement_Method || "—") + " — اختار الطريقة المناسبة من القايمة.")),
          adv ? el("div", { class: "card", style: "background:#EEF6FF" },
            el("div", { class: "tiny", style: "font-weight:700" }, "مرجع استرشادي — " + adv.element),
            el("div", { class: "tiny", style: "margin-top:4px" }, "وضع القياس: " + adv.mode),
            el("div", { class: "tiny" }, "القراءة السليمة: " + adv.healthy),
            el("div", { class: "tiny" }, "لو خارج المدى: " + adv.diagnosis),
            null) : null,
          adv ? null : el("div", { class: "card", style: "background:#F4F7FA" },
            el("div", { class: "tiny", style: "font-weight:700" }, "مرجع استرشادي"),
            el("div", { class: "tiny", style: "margin-top:4px" }, "مفيش مرجع استرشادي للمكوّن ده في مرجع الجهاز — اعتمد على نص طريقة القياس والاختبار التأكيدي.")),
          el("div", { class: "card", style: "background:#FFF6E5" },
            el("div", { class: "tiny" }, "القراءة المرجعية الموثقة للموديل: " + NO_BAND_MSG)),
          el("div", { class: "field" }, el("label", {}, "القراءة الفعلية"), el("input", { id: "t_value", type: "number", inputmode: "decimal" })),
          el("div", { class: "field" }, el("label", {}, "ملاحظة / شرط الاختبار"), el("input", { id: "t_note" })),
          el("div", { class: "section-title" }, "نتيجة التحليل"),
          el("div", { id: "t_result" }, el("div", { class: "muted" }, "سجّل القراءة — التحليل بيتم وفق النطاق الموثق للموديل، ولو مفيش نطاق وفق نص طريقة القياس.")),
          el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: () => saveTest() }, "سجّل القراءة وحلّل"));
        setTimeout(refreshWarn, 0);
        const saveTest = async () => {
          const mid = document.getElementById("t_method").value;
          if (!mid) { toast("اختار طريقة القياس الأول", true); return; }
          const method = DX.measurements.find((x) => x.Measurement_ID === mid);
          const value = document.getElementById("t_value").value;
          const note = document.getElementById("t_note").value.trim();
          if (value === "") { toast("سجّل القراءة الأول", true); return; }
          const band = documentedBand(ctx && ctx.wo, c.Component_ID, mid);
          const kind = adv ? healthyKind(adv.healthy) : null;
          const kinds = adv ? expectedKinds(adv.mode) : null;
          const mismatch = !!(adv && method && (kind
            ? !String(method.Measurement_Type_AR).includes(kind)
            : (kinds && !kinds.some((t) => String(method.Measurement_Type_AR).includes(t)))));
          const advBand = !band && adv && !mismatch ? parseBand(adv.healthy) : null;
          const res = classifyReading(method, value, band, mismatch ? { ...adv, __mismatch: true } : adv, advBand);
          const step = { componentId: c.Component_ID, componentName: c.Component_Name_AR, partRef: c.SparePart_Ref, method: method.Measurement_Type_AR, methodId: mid, value, unit: method.Unit, verdict: res.verdict, why: res.why, note, at: new Date().toISOString() };
          state.steps.push(step);
          if (res.verdict === "confirmed") {
            state.confirmed = { componentName: c.Component_Name_AR, componentId: c.Component_ID, partRef: c.SparePart_Ref, evidence: method.Measurement_Type_AR + " = " + value + " " + method.Unit + " — " + res.why };
          }
          const lbl = VERDICT_LABEL[res.verdict];
          document.getElementById("t_result").replaceChildren(el("div", { class: "card" },
            el("div", { class: "row between" }, el("div", {}, method.Measurement_Type_AR + " = " + value + " " + method.Unit),
              el("span", { class: "pill " + lbl.cls }, lbl.ar)),
            el("div", { class: "tiny", style: "margin-top:6px" }, res.why)));
          if (ctx && ctx.wo) {
            try {
              const { updateWorkOrder } = await import("./store.js?v=588");
              const patch = { diagnostics: { ...(ctx.wo.diagnostics || {}), flowId: f.Flow_ID, tests: state.steps, savedAt: new Date().toISOString(), by: (ctx.ME && (ctx.ME.name || ctx.ME.email)) || "" } };
              if (state.confirmed) patch.diagnostics.confirmed = state.confirmed;
              await updateWorkOrder(ctx.wo.id, patch, ctx.ME, "اختبار تشخيصي · " + c.Component_Name_AR + " · " + lbl.ar);
              if (ctx.onSaved) ctx.onSaved();
            } catch (e) { toast("اتسجل الاختبار بس مش اتحفظ على أمر الشغل", true); }
          }
          try {
            const who = ctx.ME || await currentIdentity();
            if (who) await logActivity(who, "اختبار تشخيصي", f.Flow_ID, c.Component_Name_AR + " · " + res.verdict);
          } catch (e) { console.warn("سجل الاختبار ما اتسجلش:", e && (e.code || e.message)); }
          render();
          toast(lbl.ar);
        };
        return wrap;
      });
    });

    render();
    return body;
  });
}
