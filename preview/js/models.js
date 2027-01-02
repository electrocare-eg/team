/* موسوعة الموديلات (v2) — ماركة ← جهاز ← موديل ← مرجع فني كامل
   المصدر: seed/diagnosis.json المحمّل من ELECTROCARE_Model_Specific_Reference_System_v2
   كل حاجة مربوطة بمعرّفات (Model_ID / Component_ID / Source_ID / Document_ID).
   الفاضي بيظهر «غير موثقة» — مفيش قيمة أو كود من عندنا. */
import { el, toast, arNum, openSheet, emptyState, loadingState, skeletonList } from "./ui.js?v=589";
import { loadCore, loadPart, loadDevicePart } from "./dxdata.js?v=589";
import { openPost } from "./techguide.js?v=589";
import { currentIdentity } from "./store.js?v=589";
import { splitTitle } from "./textfix.js?v=589";
import { db, collection, getDocs, doc, setDoc, updateDoc, serverTimestamp, query, limit } from "./fb.js?v=589";
import { logActivity } from "./store.js?v=589";
import { nameplateBlock } from "./nameplates.js?v=589";

/* قواعد Firestore الحالية بتسمح بالكتابة على settings بس — سجلات الموديل بتتخزن هناك بنوع model_ref */
export const MODELS_COL = "models";
export const MODEL_KIND = "model_ref";

const EMPTY = "غير موثقة";
const STATUS = {
  factory: { ar: "موثق من المصنع", cls: "ok" },
  technical: { ar: "موثق من مصدر فني موثوق", cls: "ok" },
  incomplete: { ar: "غير مكتمل", cls: "warn" },
  unavailable: { ar: "غير متاح", cls: "bad" },
  review: { ar: "يحتاج مراجعة", cls: "warn" },
  undocumented: { ar: "غير موثقة", cls: "bad" }
};
export const statusLabel = (s) => (STATUS[s] ? STATUS[s].ar : EMPTY);
export const statusCls = (s) => (STATUS[s] ? STATUS[s].cls : "bad");

const ST_FROM_SHEET = (v) => {
  const s = String(v || "").trim();
  if (/مصنع|factory/i.test(s)) return "factory";
  if (/مصدر فني|technical/i.test(s)) return "technical";
  if (/مراجعة|review/i.test(s)) return "review";
  if (/غير مكتمل|incomplete/i.test(s)) return "incomplete";
  if (/غير متاح|unavailable/i.test(s)) return "unavailable";
  return "undocumented";
};

let SCHEMA = null;   // مواصفات الحقول (seed/models.json)
let DB2 = null;      // جداول v2
let MODELS = null;   // سجلات الموديل المسجلة (settings/model_ref)

export async function loadSchema() {
  if (SCHEMA) return SCHEMA;
  const r = await fetch("../seed/models.json?v=589");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  SCHEMA = await r.json();
  return SCHEMA;
}

export async function loadDb2() {
  if (DB2) return DB2;
  const core = await loadCore();
  DB2 = Object.assign({}, core, {
    components: [], flows: [], modelCoverage: [], faultCodes: [], modelReferenceValues: [], brandAppliances: []
  });
  return DB2;
}

/* تغطية الماركات كلها — بتتحمّل لشاشة التغطية بس */
export async function ensureDbCoverageAll() {
  await loadDb2();
  if (DB2.modelCoverage.length) return DB2.modelCoverage;
  const [j, br] = await Promise.all([loadPart("coverage"), loadPart("brands").catch(() => ({}))]);
  DB2.modelCoverage = j.modelCoverage || [];
  DB2.brandAppliances = br.brandAppliances || [];
  return DB2.modelCoverage;
}

/* بيانات جهاز واحد: مكوّناته ومساره وتغطيته وأكواده */
const _dbDevLoaded = new Set();
export async function ensureDbDevice(deviceName) {
  await loadDb2();
  const a = (DB2.appliances || []).find((x) => x.Appliance_Name_AR === deviceName);
  if (!a || _dbDevLoaded.has(a.Appliance_ID)) return DB2;
  _dbDevLoaded.add(a.Appliance_ID);
  const safe = (p) => p.catch(() => ({}));
  const [dev, cov, codes] = await Promise.all([
    safe(loadDevicePart(a.Appliance_ID)), safe(loadPart("coverage/" + encodeURIComponent(a.Appliance_ID))),
    safe(loadPart("faultcodes/" + encodeURIComponent(a.Appliance_ID)))
  ]);
  DB2.components.push(...(dev.components || []));
  DB2.flows.push(...(dev.flows || []));
  DB2.modelReferenceValues.push(...(dev.modelReferenceValues || []));
  DB2.modelCoverage.push(...(cov.coverage || []));
  DB2.faultCodes.push(...(codes.faultcodes || []));
  return DB2;
}

export async function loadModels(force = false) {
  if (MODELS && !force) return MODELS;
  await loadDb2();
  let docs = [];
  try {
    const res = await getDocs(query(collection(db, MODELS_COL), limit(2000)));
    docs = res.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (e) { console.warn("models", e); }
  const seed = (DB2.models || []).map((m) => ({
    id: "seed:" + m.Model_ID, seed: true, model_id: m.Model_ID,
    model_number: m.Model_Number, product_code: m["Product_Code/Platform"] || "",
    brand_name: m.Brand_Name_EN, appliance_name: m.Appliance_Name_AR,
    key: [m.Brand_Name_EN || "—", m.Appliance_Name_AR, m.Model_Number].join("|"),
    fields: {
      Model_Number: { v: m.Model_Number, st: "incomplete" },
      Model_Status: { v: m.Model_Status, st: "incomplete" },
      Notes: m.Notes ? { v: m.Notes, st: "incomplete" } : undefined,
      Serial_Range: m.Serial_Range ? { v: m.Serial_Range, st: "incomplete" } : undefined
    },
    sources: (DB2.modelDocuments || []).filter((x) => x.Model_ID === m.Model_ID)
      .map((x) => ({ name: x.Document_Title, type: x.Document_Type, link: x.URL_or_File_Ref, page: x.Page_or_Section, status: x.Verification_Status }))
  }));
  MODELS = [...seed, ...docs];
  return MODELS;
}

const valOf = (m, k) => { const f = m && m.fields && m.fields[k]; if (!f) return null; const v = typeof f === "string" ? f : f.v; return v || null; };
const stOf = (m, k) => { const f = m && m.fields && m.fields[k]; if (!f) return "undocumented"; return (typeof f === "string" ? (f ? "incomplete" : "undocumented") : (f.st || "undocumented")); };

const GROUP_WEIGHT = { identity: 15, electrical: 20, mechanical: 10, refrigeration: 15, control: 15, docs: 10 };
export function completeness(m) {
  if (!SCHEMA) return 0;
  let total = 0, got = 0;
  for (const g of SCHEMA.groups) {
    const w = GROUP_WEIGHT[g.id] || 5; total += w;
    const filled = g.fields.filter((f) => { const v = valOf(m, f.k); const s = stOf(m, f.k); return v && (s === "factory" || s === "technical"); }).length;
    got += w * (filled / g.fields.length);
  }
  return total ? Math.round((got / total) * 100) : 0;
}

/* ---------- لوحة التغطية والجودة (Model_Coverage) ---------- */
export async function renderCoverage() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await loadDb2();
  await ensureDbCoverageAll();
  await loadModels();
  const cov = d.modelCoverage || [];
  let q = "";
  const sum = (arr, f) => arr.reduce((s, x) => s + (Number(f(x)) || 0), 0);
  const identified = cov.filter((c) => String(c.Model_Identification_Status || "").includes("تم حصر"));
  const totalModels = sum(cov, (c) => c.Known_Model_Count);
  const st = (k) => cov.filter((c) => String(c[k] || "").includes("مكتمل")).length;
  const avg = cov.length ? Math.round(sum(cov, (c) => c.Overall_Completion_Percent) / cov.length) : 0;
  const card = (label, value, hint) => el("div", { class: "card" },
    el("div", { class: "row between" }, el("div", { class: "muted" }, label), el("div", { style: "font-weight:700;font-size:20px" }, value)),
    hint ? el("div", { class: "tiny", style: "margin-top:4px" }, hint) : null);
  const drawList = (box) => {
    const rows = cov.filter((c) => !q || [c.Brand_Name_EN, c.Appliance_Name_AR, c.Coverage_ID].join(" ").toLowerCase().includes(q.toLowerCase()));
    box.replaceChildren(...(rows.length ? rows.slice(0, 200).map((c) => el("div", { class: "card" },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, c.Brand_Name_EN || "—"),
          el("div", { class: "muted" }, c.Appliance_Name_AR || "—"),
          el("div", { class: "tiny" }, c.Coverage_ID + " · موديلات معروفة: " + arNum(c.Known_Model_Count || 0))),
        el("span", { class: "pill " + (Number(c.Overall_Completion_Percent) >= 70 ? "done" : Number(c.Overall_Completion_Percent) >= 30 ? "warn" : "") }, arNum(c.Overall_Completion_Percent || 0) + "%")),
      el("div", { class: "tiny", style: "margin-top:6px" }, "حصر الموديلات: " + (c.Model_Identification_Status || EMPTY)),
      el("div", { class: "tiny" }, "دليل الخدمة: " + (c.Manual_Status || EMPTY) + " · المخطط: " + (c.Wiring_Diagram_Status || EMPTY) +
        " · المواصفات: " + (c.Specifications_Status || EMPTY)),
      el("div", { class: "tiny" }, "القياسات: " + (c.Measurements_Status || EMPTY) + " · الأكواد: " + (c.Fault_Codes_Status || EMPTY) +
        " · المسارات: " + (c.Diagnostic_Flows_Status || EMPTY) + " · التوافق: " + (c.Parts_Compatibility_Status || EMPTY)),
      el("div", { class: "tiny", style: "margin-top:4px" }, c.Priority || ""))) : [emptyState("مفيش صفوف مطابقة.")]));
  };
  const listBox = el("div", {});
  drawList(listBox);
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
    el("h2", { class: "title" }, "لوحة التغطية والجودة"),
    el("div", { class: "subtitle" }, arNum(cov.length) + " صف تغطية (ماركة × جهاز) — من Model_Coverage"),
    el("div", { class: "cards" },
      card("ماركات", arNum(d.brands.length)),
      card("أجهزة", arNum(d.appliances.length)),
      card("روابط ماركة × جهاز", arNum(d.brandAppliances.length)),
      card("موديلات مسجلة", arNum((d.models || []).length), arNum(new Set((d.models || []).map((m) => m.Brand_Name_EN)).size) + " ماركة · " + arNum(new Set((d.models || []).map((m) => m.Appliance_Name_AR)).size) + " فئة"),
      card("موديلات بمرجع فني مكتمل", arNum(MODELS.filter((m) => completeness(m) >= 70 && !m.seed).length), "المرجع الفني لسه ناقص للموديلات المرصودة"),
      card("ناقصها دليل خدمة", arNum(cov.length - st("Manual_Status"))),
      card("أكوادها كاملة", arNum(st("Fault_Codes_Status"))),
      card("قياساتها كاملة", arNum(st("Measurements_Status"))),
      card("مخططاتها كاملة", arNum(st("Wiring_Diagram_Status"))),
      card("متوسط الاكتمال", arNum(avg) + "%")),
    el("div", { class: "search" }, el("input", { placeholder: "دوّر على ماركة أو جهاز", oninput: (e) => { q = e.target.value.trim(); drawList(listBox); } })),
    listBox,
    el("div", { class: "tiny", style: "margin-top:12px" },
      "قاعدة الملف: مفيش قيمة على موديل من غير رقم موديل + مستند + صفحة + ظروف اختبار. اللي مش متحقق منه بيظهر «غير موثقة».")
  );
  return page;
}

/* ---------- تبويب الموديلات جوه صفحة الجهاز ---------- */
export function modelsTab(deviceName) {
  const box = el("div", {}, loadingState());
  (async () => {
    const d = await loadDb2();
    await ensureDbDevice(deviceName);
    await loadModels();
    const mine = MODELS.filter((m) => m.appliance_name === deviceName);
    const covRows = (d.modelCoverage || []).filter((c) => c.Appliance_Name_AR === deviceName);
    const add = el("button", { class: "btn primary sm", onclick: () => openModelForm(deviceName, null) }, "أضف موديل");
    const imp = el("button", { class: "btn ghost sm", onclick: () => openImport(deviceName) }, "استيراد من إكسل");
    const cards = mine.map((m) => {
      const pct = completeness(m);
      return el("div", { class: "card tap", onclick: () => location.hash = "#/md/" + m.id },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, m.model_number || "(بدون رقم موديل)"),
            el("div", { class: "tiny" }, [m.brand_name, m.product_code].filter(Boolean).join(" · "))),
          el("span", { class: "pill " + (pct >= 70 ? "done" : pct >= 30 ? "warn" : "") }, arNum(pct) + "%")));
    });
    const covMini = el("div", { class: "card" },
      el("div", { class: "tiny" }, "حالة التغطية على مستوى الجهاز: " + arNum(covRows.length) + " ماركة"),
      el("div", { class: "tiny", style: "margin-top:6px" },
        "ماركات محصورة: " + arNum(covRows.filter((c) => String(c.Model_Identification_Status || "").includes("تم حصر")).length) +
        " · أكواد كاملة: " + arNum(covRows.filter((c) => String(c.Fault_Codes_Status || "").includes("مكتمل")).length) +
        " · قياسات كاملة: " + arNum(covRows.filter((c) => String(c.Measurements_Status || "").includes("مكتمل")).length)));
    box.replaceChildren(
      el("div", { class: "row", style: "gap:8px;margin:10px 0" }, add, imp),
      el("div", { class: "tiny" }, arNum(mine.length) + " موديل مسجل للجهاز ده"),
      covMini,
      el("div", { style: "margin-top:8px" }, ...(cards.length ? cards : [emptyState("مفيش موديلات موثقة للجهاز ده. سجّل موديل أو استورد من القالب.")]))
    );
  })();
  return box;
}

/* ---------- مرجع الموديل ---------- */
export async function renderModelRef(modelId, ME) {
  const page = el("div", { class: "page" }, loadingState());
  await loadSchema();
  const d = await loadDb2();
  await loadModels();
  const m = MODELS.find((x) => x.id === modelId);
  if (!m) { page.replaceChildren(emptyState("الموديل مش موجود.")); return page; }
  if (m.appliance_name) await ensureDbDevice(m.appliance_name);
  const mid = m.model_id || "";
  const pick = (arr) => (arr || []).filter((r) => r.Model_ID === mid);
  const refVals = (d.modelReferenceValues || []).filter((r) => r.Model_ID === mid);
  const modelCodes = (d.faultCodes || []).filter((r) => m.model_number && String(r.Model_Number || "").includes(m.model_number));
  const docs = pick(d.modelDocuments), specs = pick(d.modelSpecifications), cmap = pick(d.modelComponentMap),
        meas = pick(d.modelMeasurements), tests = pick(d.modelDiagnosticTests), codes = pick(d.modelFaultCodeDetails),
        repairs = pick(d.modelRepairProcedures), compat = pick(d.modelPartsCompatibility);
  const pct = completeness(m);
  const npBlock = await nameplateBlock(mid, [m.brand_name, m.model_number].filter(Boolean).join(" "), ME);
  const fieldRow = (f) => {
    const v = valOf(m, f.k); const s = stOf(m, f.k);
    return el("div", { style: "margin-bottom:8px" },
      el("div", { class: "row between" }, el("div", { class: "tiny" }, f.ar),
        el("span", { class: "pill " + statusCls(s) }, v ? statusLabel(s) : EMPTY)),
      el("div", { style: "margin-top:2px" }, v || "—"));
  };
  const block = (title, rows, render, emptyMsg) => el("div", {},
    el("div", { class: "section-title" }, title + " (" + arNum(rows.length) + ")"),
    el("div", { class: "card" }, ...(rows.length ? rows.map(render) : [el("div", { class: "muted" }, EMPTY + " — " + emptyMsg)])));

  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx/" + encodeURIComponent(m.appliance_name || "") }, "→ رجوع للجهاز"),
    el("h2", { class: "title" }, m.model_number || "(بدون رقم موديل)"),
    el("div", { class: "subtitle" }, [m.brand_name, m.appliance_name, m.model_id].filter(Boolean).join(" · ") + " · اكتمال " + arNum(pct) + "%"),
    el("div", { class: "row", style: "gap:8px;margin:8px 0" },
      el("button", { class: "btn ghost sm", onclick: () => openModelForm(m.appliance_name, m) }, "تعديل"),
      el("button", { class: "btn ghost sm", onclick: () => openImport(m.appliance_name, m.id) }, "إضافة بيانات")),
    m.seed ? el("div", { class: "card" },
      el("div", {}, "الموديل معروف — المرجع الفني لسه ناقص"),
      el("div", { class: "tiny", style: "margin-top:4px" }, "اتعرف من صفحة الشركة الرسمية. المواصفات والقيم وأكواد الأعطال مش مستخرجة بعد، فكلها بتظهر «غير موثقة».")) : null,
    el("div", { class: "card", style: "border-color:#f0b" },
      el("div", { class: "tiny" }, "تحذير سلامة: R600a وR290 قابلين للاشتعال — ممنوع شرارة أو لحام قريب من الدائرة. دوائر الميكروويف فيها جهد عالي (HV) خطر حتى بعد الفصل.")),
    npBlock,
    ...SCHEMA.groups.map((g) => el("div", {}, el("div", { class: "section-title" }, g.ar), el("div", { class: "card" }, ...g.fields.map(fieldRow)))),
    block("مستندات الموديل", docs, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Document_Type || "—") + " · " + (x.Document_Title || "")),
      el("div", { class: "tiny" }, [x.Document_Number_Revision, x.Publisher, x.URL_or_File_Ref].filter(Boolean).join(" · ")),
      el("div", { class: "tiny" }, "حالة المستند: " + (x.Verification_Status || EMPTY)),
      x.Notes ? el("div", { class: "tiny" }, x.Notes) : null), "مفيش مستندات مربوطة بالموديل"),
    block("مواصفات الموديل", specs, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Parameter_Name || "—") + ": " + (x.Value || "—") + " " + (x.Unit || "")),
      el("div", { class: "tiny" }, [x.System_or_Component, x.Operating_Condition, x.Source_ID].filter(Boolean).join(" · "))), "مفيش مواصفات مسجلة"),
    block("القيم المرجعية الموثقة", refVals, ((seen) => (x) => { const note = x.Notes && !seen.has(x.Notes) ? x.Notes : ""; if (note) seen.add(x.Notes); return el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Parameter || "—") + ": " + (x.Value_Nominal || x.Value_Min || "—") + (x.Unit && x.Unit !== "—" ? " " + x.Unit : "")),
      el("div", { class: "tiny" }, "المصدر: " + (x.Source_Page_or_Section || "—")),
      x.Source_Document ? el("div", { class: "tiny" }, el("a", { href: x.Source_Document, target: "_blank", rel: "noopener" }, "فتح المستند الأصلي")) : null,
      el("div", { class: "tiny" }, "الحالة: " + (x.Verification_Status || EMPTY) + (x.Verified_Date ? " · " + x.Verified_Date : "")),
      note ? el("div", { class: "tiny", style: "margin-top:2px" }, note) : null); })(new Set()), "مفيش قيم مرجعية موثقة للموديل"),
    block("أكواد الأعطال المسجلة للموديل", modelCodes, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Fault_Code || "—") + " · " + (x.Manufacturer_Description || "—")),
      el("div", { class: "tiny" }, "الفحص: " + (x.Repair_Action || "—")),
      el("div", { class: "tiny" }, "المصدر: " + (x.Source_Document || "غير موثق") + (x.Source_Page_or_Section ? " — " + x.Source_Page_or_Section : "")),
      x.Source_URL ? el("div", { class: "tiny" }, el("a", { href: x.Source_URL, target: "_blank", rel: "noopener" }, "فتح المستند الأصلي")) : null), "مفيش أكواد مسجلة للموديل"),
    block("المكونات داخل الموديل", cmap, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Component_ID || "—") + " · OEM " + (x.OEM_Part_Number || "—")),
      el("div", { class: "tiny" }, [x.Location_in_Device, x.Connector_or_Terminal_Map, x.Electrical_or_Mechanical_Rating].filter(Boolean).join(" · "))), "مفيش خريطة مكونات للموديل"),
    block("قياسات الموديل", meas, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Test_Name || "—") + " · " + (x.Component_ID || "—")),
      el("div", { class: "tiny" }, ["نقاط القياس: " + (x.Test_Points || "—"), x.Meter_or_Tool, x.Meter_Mode_or_Range, x.Value_Min ? (x.Value_Min + "–" + (x.Value_Max || "?") + " " + (x.Unit || "")) : ""].filter(Boolean).join(" · "))), "مفيش قياسات موثقة للموديل"),
    block("اختبارات التشخيص", tests, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Test_Sequence || "") + " · " + (x.Symptom_or_Fault || "—")),
      el("div", { class: "tiny" }, "النتيجة المتوقعة: " + (x.Expected_Result || "—")),
      el("div", { class: "tiny" }, "البديلة: " + (x.Alternative_Result || "—"))), "مفيش اختبارات تشخيص للموديل"),
    block("أكواد الأعطال", codes, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.Fault_Code || "—") + " · " + (x.Displayed_Text || "")),
      el("div", { class: "tiny" }, "المعنى: " + (x.Manufacturer_Meaning || "—")),
      el("div", { class: "tiny" }, "شروط الاكتشاف: " + (x.Detection_Conditions || "—"))), "مفيش أكواد أعطال موثقة للموديل"),
    block("إجراءات الإصلاح", repairs, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, x.Symptom_or_Fault || "—"),
      el("div", { class: "tiny" }, "السبب المؤكد: " + (x.Confirmed_Cause || "—")),
      el("div", { class: "tiny" }, "الخطوات: " + (x.Repair_Steps || "—"))), "مفيش إجراءات إصلاح موثقة"),
    block("توافق قطع الغيار", compat, (x) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, (x.OEM_Part_Number || "—") + " · " + (x.Part_Description || "")),
      el("div", { class: "tiny" }, [x.Alternative_Part_Number, x.Compatibility_Type, x.Applicable_Serial_Range].filter(Boolean).join(" · "))), "مفيش توافق قطع مسجل"),
    el("div", { class: "section-title" }, "المصادر"),
    el("div", { class: "card" }, ...((m.sources || []).length ? m.sources.map((s) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, s.name || s.Source_Name || "—"),
      el("div", { class: "tiny" }, [s.type || s.Source_Type, s.page ? "صفحة " + s.page : "", s.link].filter(Boolean).join(" · ")))) :
      [el("div", { class: "muted" }, EMPTY + " — مفيش مصادر مسجلة للموديل ده")])),
    el("div", { class: "tiny", style: "margin-top:12px" }, "أي خانة مكتوب عليها «غير موثقة» معناها مفيش مستند يثبتها — مش صفر ومش تقدير.")
  );
  return page;
}

/* ---------- بحث شامل ---------- */
let LIB = null;
async function loadLib() {
  if (LIB) return LIB;
  const [tm, ar] = await Promise.all([
    fetch("../seed/testmode.json?v=589").then((r) => r.json()).catch(() => ({ posts: [] })),
    fetch("../seed/archive_full.json?v=589").then((r) => r.json()).catch(() => ({ posts: [] })),
  ]);
  const m = new Map();
  for (const p of (ar.posts || [])) m.set(p.url, p);
  for (const p of (tm.posts || [])) m.set(p.url, Object.assign({}, m.get(p.url) || {}, p));
  LIB = [...m.values()];
  return LIB;
}
const nArS = (v) => String(v || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();

export async function renderSearch() {
  const page = el("div", { class: "page" }, skeletonList(5));
  let d = {};
  let posts = [];
  try { d = await loadDb2(); } catch (e) { d = {}; }
  try { await loadModels(); } catch (e) {}
  try { posts = await loadLib(); } catch (e) { posts = []; }

  let q = "", kind = "all";
  const box = el("div", {});
  const chips = el("div", { class: "chips" });
  const field = el("input", { type: "search", placeholder: "كود عطل، مكوّن، موديل، أو كلمة في مقال", oninput: (e) => { q = e.target.value; draw(); } });
  const KIND_ORDER = [["all", "الكل"], ["art", "مقالات"], ["code", "أكواد"], ["comp", "مكونات"], ["model", "موديلات"], ["val", "قياسات"], ["flow", "مسارات"]];

  const card = (title, meta, onclick) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick },
    el("div", { class: "t-title" }, title),
    meta ? el("div", { class: "t-meta" }, meta) : null);

  const draw = () => {
    const s = nArS(q.trim());
    if (!s) {
      chips.replaceChildren();
      box.replaceChildren(el("div", { class: "empty" }, "دوّر على كود عطل، اسم مكوّن، رقم موديل، أو أي كلمة في المقالات."));
      return;
    }
    const hit = (v) => nArS(v).includes(s);
    const codeScore = (v) => {
      const c = nArS(v).replace(/[^a-z0-9]/g, "");
      if (!c) return 0;
      if (c === s) return 100;
      if (c.startsWith(s)) return 70;
      if (c.includes(s)) return 40;
      return 0;
    };
    const arts = posts.map((p) => {
      const t = nArS(p.title || "");
      let sc = 0;
      if (t.includes(s)) sc = t.startsWith(s) ? 26 : 20;
      else if ((p.brands || []).some(hit)) sc = 12;
      else if (nArS(p.text).includes(s)) sc = 6;
      return [sc, p];
    }).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).slice(0, 20).map(([, p]) => p);
    const codes = [...((d.faultCodes) || []), ...((d.modelFaultCodeDetails) || [])].map((c) => {
      let sc = codeScore(c.Fault_Code);
      if (!sc && (hit(c.Displayed_Text) || hit(c.Manufacturer_Description) || hit(c.Manufacturer_Meaning))) sc = 5;
      return [sc, c];
    }).filter(([sc]) => sc > 0).sort((a, b) => b[0] - a[0]).slice(0, 20).map(([, c]) => c);
    const comps = ((d.components) || []).filter((c) => hit(c.Component_Name_AR) || hit(c.Technical_Alias) || hit(c.SparePart_Ref) || hit(c.Component_ID) || hit(c.Component_Group)).slice(0, 20);
    const models = (typeof MODELS !== "undefined" ? MODELS : []).filter((m) => hit(m.model_number) || hit(m.model_id) || hit(m.product_code)).slice(0, 20);
    const vals = [...((d.modelReferenceValues) || []), ...((d.modelMeasurements) || [])].filter((r) => hit(r.Parameter) || hit(r.Value_Nominal) || hit(r.Value_Min) || hit(r.Test_Name)).slice(0, 20);
    const flows = ((d.flows) || []).filter((f) => hit(f.Customer_Symptom) || hit(f.Potential_Causes)).slice(0, 20);

    const groups = {
      art: [arts.length, "مقالات", () => arts.map((p) => card(splitTitle(p.title || "").title || "—", [(p.brands || []).slice(0, 2).join(" · "), (p.images || []).length ? ((p.images || []).length === 1 ? "صورة واحدة" : (p.images || []).length === 2 ? "صورتان" : (p.images || []).length <= 10 ? arNum((p.images || []).length) + " صور" : arNum((p.images || []).length) + " صورة") : ""].filter(Boolean).join(" · "), () => openPost(p)))],
      code: [codes.length, "أكواد", () => codes.map((c) => el("div", { class: "ds-card" },
        el("div", { class: "ds-row" }, el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, c.Fault_Code || "—"), c.Displayed_Text ? el("span", { class: "pill" }, c.Displayed_Text) : null),
        el("div", { class: "t-meta", dir: "auto", style: "margin-top:3px" }, c.Manufacturer_Description || c.Manufacturer_Meaning || "غير واضح")))],
      comp: [comps.length, "مكونات", () => comps.map((c) => card(c.Component_Name_AR || "—", [c.Component_ID, c.SparePart_Ref, c.Appliance_Name_AR].filter(Boolean).join(" · "), () => { location.hash = "#/dx/" + encodeURIComponent(c.Appliance_Name_AR || ""); }))],
      model: [models.length, "موديلات", () => models.map((m) => card(m.model_number || "—", [m.brand_name, m.appliance_name].filter(Boolean).join(" · "), () => { location.hash = "#/md/" + m.id; }))],
      val: [vals.length, "قياسات", () => vals.map((r) => el("div", { class: "ds-card" },
        el("div", { class: "t-title", dir: "auto" }, (r.Parameter || r.Test_Name || "—") + " · " + (r.Value_Nominal || r.Value_Min || "—") + " " + (r.Unit || "")),
        el("div", { class: "t-meta" }, [r.Component_ID, r.Model_ID].filter(Boolean).join(" · "))))],
      flow: [flows.length, "مسارات", () => flows.map((f) => el("div", { class: "ds-card" },
        el("div", { class: "t-title" }, f.Customer_Symptom || "—"),
        el("div", { class: "t-meta" }, f.Flow_ID || "")))],
    };
    const total = Object.values(groups).reduce((n, g) => n + g[0], 0);
    if (kind !== "all" && groups[kind] && groups[kind][0] === 0) kind = "all";
    chips.replaceChildren(...KIND_ORDER.map(([k, label]) => {
      const n = k === "all" ? total : (groups[k] ? groups[k][0] : 0);
      if (k !== "all" && !n) return null;
      return el("button", { class: "chip" + (kind === k ? " on" : ""), onclick: () => { kind = k; draw(); } }, label, el("span", { class: "c" }, arNum(n)));
    }).filter(Boolean));
    const out = [];
    const emit = (k) => { const g = groups[k]; if (!g || !g[0]) return; out.push(el("div", { class: "t-section" }, g[1] + " · " + arNum(g[0])), ...g[2]()); };
    const looksLikeCode = /^[a-z]{0,2}[0-9]{1,3}[a-z]?$/i.test(s.replace(/\s+/g, ""));
    const order = looksLikeCode ? ["code", "art", "model", "comp", "val", "flow"] : ["art", "code", "comp", "model", "val", "flow"];
    if (kind === "all") { for (const k of order) emit(k); }
    else emit(kind);
    box.replaceChildren(...(out.length ? out : [el("div", { class: "empty" }, "مفيش نتيجة بالكلمة دي.")]));
  };
  draw();
  /* بحث على مراحل: الأساس فورًا، وبعدها المكوّنات والمسارات، وبعدها الأكواد — كل جزء بيوسّع النتايج لوحده */
  loadPart("search").then((j) => { d.components = j.components || []; d.flows = j.flows || []; try { draw(); } catch (e) {} }).catch(() => {});
  loadPart("faultcodes").then((j) => { d.faultCodes = j.faultCodes || []; try { draw(); } catch (e) {} }).catch(() => {});
  page.replaceChildren(
    el("h2", { class: "title", style: "margin-bottom:8px" }, "البحث"),
    el("div", { class: "search-bar" }, el("div", { class: "search" }, field)),
    el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px", onclick: () => { location.hash = "#/plate"; } },
      el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "بحث بصورة لوحة الموديل"), el("div", { class: "t-meta" }, "صوّر اللوحة أو اكتب الكود")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })),
    chips,
    box
  );
  return page;
}

/* ---------- إضافة / تعديل موديل ---------- */
export function openModelForm(deviceName, existing) {
  const inputs = {};
  const body = el("div", {});
  for (const g of SCHEMA.groups) {
    body.append(el("div", { class: "section-title" }, g.ar));
    for (const f of g.fields) {
      const cur = existing && existing.fields ? existing.fields[f.k] || {} : {};
      const inp = el("input", { placeholder: EMPTY, value: cur.v || "" });
      const sel = el("select", {}, ...SCHEMA.statuses.map((s) => el("option", { value: s.code, selected: (cur.st || "undocumented") === s.code ? true : null }, s.ar)));
      inputs[f.k] = { inp, sel };
      body.append(el("div", { style: "margin-bottom:10px" }, el("div", { class: "tiny" }, f.ar), inp, sel));
    }
  }
  const brandInp = el("input", { placeholder: "اسم الماركة (إنجليزي كما في الدليل)", value: existing ? existing.brand_name || "" : "" });
  const numInp = el("input", { placeholder: "رقم الموديل الكامل", value: existing ? existing.model_number || "" : "" });
  const idInp = el("input", { placeholder: "Model_ID لو موجود (MD-...)", value: existing ? existing.model_id || "" : "" });
  const prodInp = el("input", { placeholder: "رقم المنتج / المنصة", value: existing ? existing.product_code || "" : "" });
  const srcName = el("input", { placeholder: "اسم المستند / المصدر" });
  const srcPage = el("input", { placeholder: "رقم الصفحة / القسم" });
  const srcLink = el("input", { placeholder: "رابط المستند" });
  body.prepend(
    el("div", { class: "section-title" }, "أساسيات"),
    el("div", { class: "tiny" }, "الجهاز"), el("input", { value: deviceName, disabled: true }),
    el("div", { class: "tiny" }, "الماركة"), brandInp,
    el("div", { class: "tiny" }, "رقم الموديل"), numInp,
    el("div", { class: "tiny" }, "Model_ID"), idInp,
    el("div", { class: "tiny" }, "رقم المنتج"), prodInp,
    el("div", { class: "section-title" }, "المستند"),
    el("div", { class: "tiny" }, "اسم المستند"), srcName,
    el("div", { class: "tiny" }, "الصفحة"), srcPage,
    el("div", { class: "tiny" }, "الرابط"), srcLink
  );
  openSheet(existing ? "تعديل موديل" : "موديل جديد", deviceName, (close) => el("div", {},
    body,
    el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: async () => {
      const number = numInp.value.trim();
      if (!number) return toast("رقم الموديل مطلوب", true);
      const fields = {};
      for (const g of SCHEMA.groups) for (const f of g.fields) {
        const v = inputs[f.k].inp.value.trim();
        if (v) fields[f.k] = { v, st: inputs[f.k].sel.value };
      }
      const brandName = brandInp.value.trim();
      const key = [brandName || "—", deviceName, number].join("|");
      const payload = {
        key, kind: MODEL_KIND, model_id: idInp.value.trim(), model_number: number, product_code: prodInp.value.trim(),
        brand_name: brandName, appliance_name: deviceName, fields,
        sources: srcName.value.trim() ? [{ name: srcName.value.trim(), page: srcPage.value.trim(), link: srcLink.value.trim(), type: "مرجع موديل" }] : (existing ? existing.sources || [] : []),
        updated_at: serverTimestamp()
      };
      try {
        if (existing) { await updateDoc(doc(db, MODELS_COL, existing.id), payload); toast("تم تحديث الموديل"); }
        else {
          const dup = MODELS.find((x) => x.key === key);
          if (dup) { await updateDoc(doc(db, MODELS_COL, dup.id), payload); toast("الموديل موجود — تم تحديثه"); }
          else { await setDoc(doc(collection(db, MODELS_COL)), { ...payload, created_at: serverTimestamp() }); toast("تم حفظ الموديل"); }
        }
        await logActivity(await currentIdentity(), existing ? "تعديل موديل" : "إضافة موديل", number, [brandName, deviceName].filter(Boolean).join(" · "));
        await loadModels(true); close();
        location.hash = "#/dx/" + encodeURIComponent(deviceName);
      } catch (e) { console.error(e); toast("فشل الحفظ: " + e.message, true); }
    } }, existing ? "حفظ التعديل" : "حفظ الموديل")
  ));
}

/* ---------- استيراد لصق من إكسل (TSV) ---------- */
export function openImport(deviceName, modelId) {
  const ta = el("textarea", { rows: 8, placeholder: "الصق الصفوف من إكسل (بما فيها صف العناوين).\nالأعمدة زي جداول v2 بالظبط: Models / Fault_Codes / Model_Reference_Values / Model_Measurements ..." });
  openSheet("استيراد من إكسل", deviceName, (close) => el("div", {},
    el("div", { class: "tiny" }, "المفتاح: Model_ID — نفس الموديل بيتحدّث مش بيتكرر."),
    ta,
    el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: async () => {
      const rows = ta.value.trim().split(/\r?\n/).map((l) => l.split("\t"));
      if (rows.length < 2) return toast("الصق صف عناوين + صف بيانات على الأقل", true);
      const head = rows[0].map((h) => h.trim());
      const recs = rows.slice(1).filter((r) => r.join("").trim()).map((r) => { const o = {}; head.forEach((h, i) => { o[h] = (r[i] || "").trim(); }); return o; });
      try {
        const n = await importRecords(recs, deviceName, modelId);
        toast("تم استيراد " + arNum(n) + " صف");
        await loadModels(true); close(); location.reload();
      } catch (e) { console.error(e); toast("فشل الاستيراد: " + e.message, true); }
    } }, "استيراد")
  ));
}

export async function importRecords(recs, deviceName, modelId) {
  await loadDb2();
  await loadModels(true);
  let count = 0;
  for (const r of recs) {
    const number = r.Model_Number || "";
    const brand = r.Brand_Name_EN || "";
    const device = r.Appliance_Name_AR || deviceName;
    const status = ST_FROM_SHEET(r.Verification_Status || r.Model_Status);
    let model = modelId ? MODELS.find((m) => m.id === modelId)
      : MODELS.find((m) => (r.Model_ID && m.model_id === r.Model_ID) || (number && m.key === [brand || "—", device, number].join("|")));
    if (!model && number) {
      const payload = {
        key: [brand || "—", device, number].join("|"), kind: MODEL_KIND, model_id: r.Model_ID || "",
        model_number: number, product_code: r["Product_Code/Platform"] || "",
        brand_name: brand, appliance_name: device, fields: {}, sources: [],
        created_at: serverTimestamp(), updated_at: serverTimestamp()
      };
      const ref = doc(collection(db, MODELS_COL));
      await setDoc(ref, payload);
      model = { id: ref.id, ...payload };
      MODELS.push(model);
    }
    if (!model) continue;
    const patch = {};
    if (r.Fault_Code) patch.codes = [...(model.codes || []), { Code: r.Fault_Code, Text: r.Displayed_Text || "", Description: r.Manufacturer_Description || "", Causes: r.Possible_Causes || "", Test: r.Confirmation_Test || "", Source: r.Source_Document || "", Status: status }];
    if (r.Parameter) patch.refs = [...(model.refs || []), { Component_ID: r.Component_ID || "", Parameter: r.Parameter, Min: r.Value_Min || "", Nominal: r.Value_Nominal || "", Max: r.Value_Max || "", Unit: r.Unit || "", Condition: r.Test_Condition || "", Method_ID: r.Measurement_Method_ID || "", Source: r.Source_Document || "", Page: r.Source_Page_or_Section || "", Status: status }];
    if (Object.keys(patch).length) await updateDoc(doc(db, MODELS_COL, model.id), { ...patch, updated_at: serverTimestamp() });
    count++;
  }
  return count;
}
