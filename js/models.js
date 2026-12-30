/* موسوعة الموديلات — مرجع فني كامل لكل موديل: ماركة ← جهاز ← موديل ← المرجع
   كل خانة ليها حالة: موثقة من المصنع / موثقة من مصدر فني / غير مكتملة / غير متاحة / غير موثقة
   ممنوع أي قيمة من غير مصدر — الفاضي بيظهر «غير موثقة» */
import { el, toast, arNum, openSheet, emptyState, loadingState } from "./ui.js?v=50";
import { db, collection, getDocs, doc, getDoc, setDoc, updateDoc, serverTimestamp, query, limit } from "./fb.js?v=50";
import { logActivity } from "./store.js?v=50";

/* قواعد Firestore الحالية بتسمح بالكتابة على settings بس — فسجلات الموسوعة بتتخزن هناك بنوع model_ref
   لحد ما تتضاف مجموعة models في القواعد */
export const MODELS_COL = "settings";
export const MODEL_KIND = "model_ref";

let SCHEMA = null;
let MODELS = null;      // [{id, ...}]
const STATUS = {
  factory: { ar: "موثقة من المصنع", cls: "ok" },
  technical: { ar: "موثقة من مصدر فني موثوق", cls: "ok" },
  incomplete: { ar: "غير مكتملة", cls: "warn" },
  unavailable: { ar: "غير متاحة", cls: "bad" },
  undocumented: { ar: "غير موثقة", cls: "bad" }
};
const EMPTY = "غير موثقة";

export const statusLabel = (s) => (STATUS[s] ? STATUS[s].ar : EMPTY);
export const statusCls = (s) => (STATUS[s] ? STATUS[s].cls : "bad");

export async function loadSchema() {
  if (SCHEMA) return SCHEMA;
  const r = await fetch("./seed/models.json?v=50");
  SCHEMA = await r.json();
  return SCHEMA;
}

export async function loadModels(force = false) {
  if (MODELS && !force) return MODELS;
  await loadSchema();
  let docs = [];
  try {
    const res = await getDocs(query(collection(db, MODELS_COL), limit(2000)));
    docs = res.docs.map((d) => ({ id: d.id, ...d.data() })).filter((d) => d.kind === MODEL_KIND);
  } catch (e) { console.warn("models", e); docs = []; }
  MODELS = docs;
  return MODELS;
}

const fld = (m, k) => {
  const f = m && m.fields && m.fields[k];
  if (!f) return null;
  const v = typeof f === "string" ? f : f.v;
  return v === undefined || v === null || v === "" ? null : (typeof f === "string" ? { v } : f);
};
const valOf = (m, k) => { const f = fld(m, k); return f ? f.v : null; };
const stOf = (m, k) => { const f = fld(m, k); return f ? (f.st || (f.v ? "incomplete" : "undocumented")) : "undocumented"; };

/* نسبة اكتمال الموديل: وزن كل مجموعة، والخانة المليانة بحالة موثقة فقط بتتحسب */
const GROUP_WEIGHT = { identity: 15, electrical: 20, mechanical: 10, refrigeration: 15, control: 15, docs: 10 };
export function completeness(m) {
  let total = 0, got = 0;
  for (const g of SCHEMA.groups) {
    const w = GROUP_WEIGHT[g.id] || 5;
    total += w;
    const filled = g.fields.filter((f) => {
      const v = valOf(m, f.k);
      const s = stOf(m, f.k);
      return v && (s === "factory" || s === "technical");
    }).length;
    got += w * (filled / g.fields.length);
  }
  const pct = total ? Math.round((got / total) * 100) : 0;
  return pct;
}

export function coverageStats(models) {
  const list = models || MODELS || [];
  const byBrand = {};
  for (const m of list) byBrand[m.brand_id || "—"] = (byBrand[m.brand_id || "—"] || 0) + 1;
  const complete = (k) => list.filter((m) => {
    if (k === "manual") return !!(valOf(m, "Service_Manual_Ref") || valOf(m, "Wiring_Diagram_Ref"));
    if (k === "codes") return Array.isArray(m.codes) && m.codes.length > 0;
    if (k === "measures") return Array.isArray(m.refs) && m.refs.length > 0;
    if (k === "diagrams") return Array.isArray(m.diagrams) && m.diagrams.length > 0;
    return false;
  }).length;
  const verified = list.filter((m) => ["factory", "technical"].includes((m.fields && m.fields.Model_Status && m.fields.Model_Status.st) || "undocumented")).length;
  const avg = list.length ? Math.round(list.reduce((s, m) => s + completeness(m), 0) / list.length) : 0;
  return {
    total: list.length, brands: Object.keys(byBrand).length, verified,
    manual: complete("manual"), codes: complete("codes"), measures: complete("measures"), diagrams: complete("diagrams"),
    avg
  };
}

/* ---------- شاشة التغطية والجودة ---------- */
export async function renderCoverage() {
  const page = el("div", { class: "page" }, loadingState());
  await loadSchema();
  await loadModels(true);
  const s = coverageStats(MODELS);
  const stat = (label, value, hint) => el("div", { class: "card" },
    el("div", { class: "row between" }, el("div", { class: "muted" }, label), el("div", { style: "font-weight:700;font-size:20px" }, value)),
    hint ? el("div", { class: "tiny", style: "margin-top:4px" }, hint) : null);
  const rows = MODELS.slice(0, 50).map((m) => {
    const pct = completeness(m);
    return el("div", { class: "card tap", onclick: () => location.hash = "#/md/" + m.id },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, m.model_number || "(بدون رقم موديل)"),
          el("div", { class: "tiny" }, [m.brand_name, m.appliance_name].filter(Boolean).join(" · "))),
        el("span", { class: "pill " + (pct >= 70 ? "done" : pct >= 30 ? "warn" : "") }, arNum(pct) + "%")),
      el("div", { class: "tiny", style: "margin-top:6px" },
        "أكواد: " + arNum((m.codes || []).length) + " · قيم قياس: " + arNum((m.refs || []).length) +
        " · مخططات: " + arNum((m.diagrams || []).length) + " · مصادر: " + arNum((m.sources || []).length)));
  });
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
    el("h2", { class: "title" }, "لوحة التغطية والجودة"),
    el("div", { class: "subtitle" }, "الموسوعة على مستوى الموديل — اللي فاضي معناه غير موثق، مش صفر"),
    el("div", { class: "cards" },
      stat("موديلات مسجلة", arNum(s.total), "من " + arNum(s.brands) + " ماركة"),
      stat("موديلات موثقة", arNum(s.verified), "حالة الموديل موثقة من المصنع أو مصدر فني"),
      stat("ناقصها دليل خدمة / مخطط", arNum(s.total - s.manual)),
      stat("أكواد أعطالها كاملة", arNum(s.codes)),
      stat("قيم قياسها كاملة", arNum(s.measures)),
      stat("مخططاتها كاملة", arNum(s.diagrams)),
      stat("متوسط الاكتمال", arNum(s.avg) + "%")),
    el("div", { class: "section-title" }, "الموديلات"),
    el("div", {}, ...(rows.length ? rows : [emptyState("مفيش موديلات مسجلة لسه. أضف موديل من صفحة الجهاز، أو استورد من القالب.")])),
    el("div", { class: "tiny", style: "margin-top:12px" },
      "البنية جاهزة لكل موديل: مواصفات كهربائية وميكانيكية، الضاغط، وسيط التبريد وشحنته، الحساسات، المخططات، الأطراف، قيم القياس لكل مكوّن، أكواد الأعطال، دليل تشخيص لكل عطل، والمصادر بالصفحة والرابط.")
  );
  return page;
}

/* ---------- تبويب الموديلات جوه صفحة الجهاز ---------- */
export function modelsTab(deviceName) {
  const box = el("div", {}, loadingState());
  (async () => {
    await loadModels();
    const mine = MODELS.filter((m) => m.appliance_name === deviceName);
    const add = el("button", { class: "btn primary sm", onclick: () => openModelForm(deviceName, null) }, "أضف موديل");
    const imp = el("button", { class: "btn ghost sm", onclick: () => openImport(deviceName) }, "استيراد من إكسل");
    const cards = mine.map((m) => {
      const pct = completeness(m);
      return el("div", { class: "card tap", onclick: () => location.hash = "#/md/" + m.id },
        el("div", { class: "row between" },
          el("div", {}, el("h3", {}, m.model_number || "(بدون رقم موديل)"),
            el("div", { class: "tiny" }, [m.brand_name, m.product_code].filter(Boolean).join(" · "))),
          el("span", { class: "pill " + (pct >= 70 ? "done" : pct >= 30 ? "warn" : "") }, arNum(pct) + "%")),
        el("div", { class: "tiny", style: "margin-top:6px" },
          "أكواد: " + arNum((m.codes || []).length) + " · قيم: " + arNum((m.refs || []).length) + " · مصادر: " + arNum((m.sources || []).length)));
    });
    box.replaceChildren(
      el("div", { class: "row", style: "gap:8px;margin:10px 0" }, add, imp),
      el("div", { class: "tiny" }, arNum(mine.length) + " موديل مسجل للجهاز ده"),
      el("div", { style: "margin-top:8px" }, ...(cards.length ? cards : [emptyState("مفيش موديلات موثقة للجهاز ده. سجّل موديل أو استورد من القالب.")]))
    );
  })();
  return box;
}

/* ---------- مرجع الموديل ---------- */
export async function renderModelRef(modelId) {
  const page = el("div", { class: "page" }, loadingState());
  await loadSchema();
  await loadModels();
  const m = MODELS.find((x) => x.id === modelId);
  if (!m) { page.replaceChildren(emptyState("الموديل مش موجود.")); return page; }
  const pct = completeness(m);
  const fieldRow = (f) => {
    const v = valOf(m, f.k);
    const s = stOf(m, f.k);
    return el("div", { style: "margin-bottom:8px" },
      el("div", { class: "row between" },
        el("div", { class: "tiny" }, f.ar),
        el("span", { class: "pill " + statusCls(s) }, v ? statusLabel(s) : EMPTY)),
      el("div", { style: "margin-top:2px" }, v || "—"));
  };
  const srcLine = (s) => el("div", { class: "tiny" }, "المصدر: " + [s.name || s.Source_Document, s.page || s.page_or_section, s.link].filter(Boolean).join(" · "));
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx/" + encodeURIComponent(m.appliance_name || "") }, "→ رجوع للجهاز"),
    el("h2", { class: "title" }, m.model_number || "(بدون رقم موديل)"),
    el("div", { class: "subtitle" }, [m.brand_name, m.appliance_name].filter(Boolean).join(" · ") + " · اكتمال " + arNum(pct) + "%"),
    el("div", { class: "row", style: "gap:8px;margin:8px 0" },
      el("button", { class: "btn ghost sm", onclick: () => openModelForm(m.appliance_name, m) }, "تعديل"),
      el("button", { class: "btn ghost sm", onclick: () => openImport(m.appliance_name, m.id) }, "إضافة قيم/أكواد")),
    ...SCHEMA.groups.map((g) => el("div", {},
      el("div", { class: "section-title" }, g.ar),
      el("div", { class: "card" }, ...g.fields.map(fieldRow)))),
    el("div", { class: "section-title" }, "قيم القياس لكل مكوّن (" + arNum((m.refs || []).length) + ")"),
    el("div", { class: "card" }, ...((m.refs || []).length ? m.refs.map((r) => el("div", { style: "margin-bottom:10px" },
      el("div", { class: "row between" },
        el("div", {}, el("b", {}, r.Component_ID || "—"), " · " + (r.Parameter || "—")),
        el("span", { class: "pill " + statusCls(r.Status || "undocumented") }, statusLabel(r.Status || "undocumented"))),
      el("div", { class: "tiny" }, "المدى: " + [r.Min, r.Nominal, r.Max].filter((x) => x !== undefined && x !== "").join(" / ") + (r.Unit ? " " + r.Unit : "")),
      el("div", { class: "tiny" }, "شرط الاختبار: " + (r.Condition || "—")),
      srcLine({ name: r.Source, page: r.Page }))) : [el("div", { class: "muted" }, EMPTY + " — مفيش قيم قياس مسجلة للموديل ده")])),
    el("div", { class: "section-title" }, "أكواد أعطال الموديل (" + arNum((m.codes || []).length) + ")"),
    el("div", { class: "card" }, ...((m.codes || []).length ? m.codes.map((c) => el("div", { style: "margin-bottom:10px" },
      el("div", { class: "row between" },
        el("div", {}, el("b", {}, c.Code || "—"), " · " + (c.Text || "")),
        el("span", { class: "pill " + statusCls(c.Status || "undocumented") }, statusLabel(c.Status || "undocumented"))),
      el("div", { class: "tiny" }, "السبب: " + (c.Description || "—")),
      el("div", { class: "tiny" }, "اختبار التأكيد: " + (c.Test || "—")),
      srcLine({ name: c.Source, page: c.Page }))) : [el("div", { class: "muted" }, EMPTY + " — مفيش أكواد أعطال موثقة للموديل ده")])),
    el("div", { class: "section-title" }, "المخططات (" + arNum((m.diagrams || []).length) + ")"),
    el("div", { class: "card" }, ...((m.diagrams || []).length ? m.diagrams.map((d) => el("div", { style: "margin-bottom:8px" },
      el("div", { class: "row between" }, el("div", {}, d.name || "—"),
        el("span", { class: "pill " + statusCls(d.Status || "undocumented") }, statusLabel(d.Status || "undocumented"))),
      srcLine({ name: d.Source, page: d.Page, link: d.Link }))) : [el("div", { class: "muted" }, EMPTY + " — مفيش مخططات مرفوعة")])),
    el("div", { class: "section-title" }, "المصادر"),
    el("div", { class: "card" }, ...((m.sources || []).length ? m.sources.map((s) => el("div", { style: "margin-bottom:8px" },
      el("div", {}, s.name || s.Source_Name || "—"),
      el("div", { class: "tiny" }, [s.type || s.Source_Type, s.page ? "صفحة " + s.page : "", s.link].filter(Boolean).join(" · ")))) :
      [el("div", { class: "muted" }, EMPTY + " — مفيش مصادر مسجلة للموديل ده")])),
    el("div", { class: "tiny", style: "margin-top:12px" }, "أي خانة مكتوب عليها «غير موثقة» معناها مفيش مستند يثبتها — مش صفر ومش تقدير.")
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
      const cur = existing ? (fld(existing, f.k) || {}) : {};
      const inp = el("input", { placeholder: EMPTY, value: cur.v || "" });
      const sel = el("select", {},
        ...SCHEMA.statuses.map((s) => el("option", { value: s.code, selected: (cur.st || "undocumented") === s.code ? true : null }, s.ar)));
      inputs[f.k] = { inp, sel };
      body.append(el("div", { style: "margin-bottom:10px" },
        el("div", { class: "tiny" }, f.ar), inp, sel));
    }
  }
  const brandInp = el("input", { placeholder: "اسم الماركة (إنجليزي كما في الدليل)", value: existing ? existing.brand_name || "" : "" });
  const numInp = el("input", { placeholder: "رقم الموديل الكامل", value: existing ? existing.model_number || "" : "" });
  const prodInp = el("input", { placeholder: "رقم المنتج / المنصة", value: existing ? existing.product_code || "" : "" });
  const srcName = el("input", { placeholder: "اسم المصدر (مثال: Service Manual)" });
  const srcPage = el("input", { placeholder: "رقم الصفحة / القسم" });
  const srcLink = el("input", { placeholder: "رابط المصدر" });
  body.prepend(
    el("div", { class: "section-title" }, "أساسيات"),
    el("div", { class: "tiny" }, "الجهاز"), el("input", { value: deviceName, disabled: true }),
    el("div", { class: "tiny" }, "الماركة"), brandInp,
    el("div", { class: "tiny" }, "رقم الموديل"), numInp,
    el("div", { class: "tiny" }, "رقم المنتج"), prodInp,
    el("div", { class: "section-title" }, "المصدر"),
    el("div", { class: "tiny" }, "اسم المصدر"), srcName,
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
        key, model_number: number, product_code: prodInp.value.trim(),
        brand_name: brandName, appliance_name: deviceName,
        fields,
        sources: srcName.value.trim() ? [{ name: srcName.value.trim(), page: srcPage.value.trim(), link: srcLink.value.trim(), type: "مرجع موديل" }] : (existing ? existing.sources || [] : []),
        updated_at: serverTimestamp()
      };
      try {
        if (existing) {
          await updateDoc(doc(db, MODELS_COL, existing.id), payload);
          toast("تم تحديث الموديل");
        } else {
          const dup = MODELS.find((x) => x.key === key);
          if (dup) { await updateDoc(doc(db, MODELS_COL, dup.id), payload); toast("الموديل موجود — تم تحديثه"); }
          else { await setDoc(doc(collection(db, MODELS_COL)), { ...payload, kind: MODEL_KIND, created_at: serverTimestamp() }); toast("تم حفظ الموديل"); }
        }
        await logActivity(null, existing ? "تعديل موديل" : "إضافة موديل", number, [brandName, deviceName].filter(Boolean).join(" · "));
        await loadModels(true);
        close();
        location.hash = "#/dx/" + encodeURIComponent(deviceName);
      } catch (e) { console.error(e); toast("فشل الحفظ: " + e.message, true); }
    } }, existing ? "حفظ التعديل" : "حفظ الموديل")
  ));
}

/* ---------- استيراد لصق من إكسل (TSV) — تحديث بدون تكرار ---------- */
export function openImport(deviceName, modelId) {
  const ta = el("textarea", { rows: 8, placeholder: "الصق الصفوف من إكسل (بما فيها صف العناوين).\nالأعمدة زي قالب الموديل/الأكواد/قيم القياس بالظبط." });
  const hint = el("div", { class: "tiny" }, "المفتاح: ماركة + جهاز + رقم الموديل. نفس الموديل بيتحدّث مش بيتكرر.");
  openSheet("استيراد من إكسل", deviceName, (close) => el("div", {},
    hint, ta,
    el("button", { class: "btn primary", style: "width:100%;margin-top:10px", onclick: async () => {
      const rows = ta.value.trim().split(/\r?\n/).map((l) => l.split("\t"));
      if (rows.length < 2) return toast("الصق صف عناوين + صف بيانات على الأقل", true);
      const head = rows[0].map((h) => h.trim());
      const recs = rows.slice(1).filter((r) => r.join("").trim()).map((r) => {
        const o = {}; head.forEach((h, i) => { o[h] = (r[i] || "").trim(); }); return o;
      });
      try {
        const n = await importRecords(recs, deviceName, modelId);
        toast("تم استيراد " + arNum(n) + " صف");
        await loadModels(true);
        close();
        location.reload();
      } catch (e) { console.error(e); toast("فشل الاستيراد: " + e.message, true); }
    } }, "استيراد")
  ));
}

const ST_FROM_SHEET = (v) => {
  const s = String(v || "").trim();
  if (/مصنع|factory/i.test(s)) return "factory";
  if (/مصدر فني|technical/i.test(s)) return "technical";
  if (/غير مكتمل|incomplete/i.test(s)) return "incomplete";
  if (/غير متاح|unavailable/i.test(s)) return "unavailable";
  return "undocumented";
};

export async function importRecords(recs, deviceName, modelId) {
  await loadSchema();
  await loadModels(true);
  let count = 0;
  for (const r of recs) {
    const number = r.Model_Number || r["رقم الموديل"] || "";
    const brand = r.Brand_Name_EN || r["الماركة"] || "";
    const device = r.Appliance_Name_AR || deviceName;
    const status = ST_FROM_SHEET(r.Verification_Status || r.Model_Status);
    let model = modelId ? MODELS.find((m) => m.id === modelId)
      : MODELS.find((m) => (r.Model_ID && m.model_id === r.Model_ID) || (number && m.key === [brand || "—", device, number].join("|")));
    if (!model && number) {
      const payload = {
        key: [brand || "—", device, number].join("|"), model_id: r.Model_ID || "",
        model_number: number, product_code: r["Product_Code/Platform"] || "",
        brand_name: brand, appliance_name: device, fields: {},
        sources: [], refs: [], codes: [], diagrams: [], guides: [],
        created_at: serverTimestamp(), updated_at: serverTimestamp()
      };
      const ref = doc(collection(db, MODELS_COL));
      await setDoc(ref, { ...payload, kind: MODEL_KIND });
      model = { id: ref.id, ...payload };
      MODELS.push(model);
    }
    if (!model) continue;
    const patch = {};
    if (r.Fault_Code) {
      patch.codes = [...(model.codes || []), {
        Code: r.Fault_Code, Text: r.Displayed_Text || "", Description: r.Manufacturer_Description || "",
        Causes: r.Possible_Causes || "", Test: r.Confirmation_Test || "", Reset: r.Reset_or_Service_Procedure || "",
        Source: r.Source_Document || "", Status: status
      }];
    }
    if (r.Parameter) {
      patch.refs = [...(model.refs || []), {
        Component_ID: r.Component_ID || "", Parameter: r.Parameter, Min: r.Value_Min || "", Nominal: r.Value_Nominal || "",
        Max: r.Value_Max || "", Unit: r.Unit || "", Condition: r.Test_Condition || "", Method_ID: r.Measurement_Method_ID || "",
        Source: r.Source_Document || "", Page: r.Source_Page_or_Section || "", Status: status
      }];
    }
    if (Object.keys(patch).length) await updateDoc(doc(db, MODELS_COL, model.id), { ...patch, updated_at: serverTimestamp() });
    count++;
  }
  return count;
}
