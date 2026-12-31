/* مطابقة القياسات: نوع المكوّن + الجهاز + الموديل + نقطة القياس.
   مفيش مطابقة بالاسم المشابه. وتلات طبقات ممنوع تختلط:
   model    = قياس من دليل الموديل نفسه (بمحطة قياس)
   family   = قيمة من دليل بيغطي عيلة موديلات — مش قياس موديل
   document = قيمة من دليل عام — مش قياس موديل
   البيانات من seed/diag/kb_measure.json (صفوف مصفوفات + أسماء الأعمدة في fields). */
export const nrm = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ًٌٍَُِّْ]/g, "").toLowerCase().trim();

/* نفس الجهاز بمسمّيين: اسم في شاشة التشخيص، واسم في قاعدة المكوّنات.
   اللي مش مذكور هنا مابيتطابقش — أحسن من سطر غلط. */
export const DEVICE_ALIAS = {
  front: ["غسالة ملابس (واجهة أمامية / علوية)"],
  top: ["غسالة ملابس أوتوماتيك علوية", "غسالة ملابس (واجهة أمامية / علوية)"],
  dw: ["غسالة أطباق"],
  dr: ["دراير (نشافة ملابس)"],
  home: ["تلاجة منزلية (باب علوي/سفلي/جنب لجنب)"],
  minibar: ["ميني بار"],
  cooker_gas: ["بوتاجاز/فرن غاز"],
  mw: ["ميكروويف"],
};

const COLS = ["level", "device", "brand", "model", "type", "point", "value", "unit", "tolerance", "method", "page", "source", "why",
  "tier", "vclass", "vbasis", "vnote"];

export function buildMeasureIndex(file) {
  const idx = new Map();
  const fields = (file && file.fields) || COLS;
  const c = {};
  fields.forEach((n, i) => { c[n] = i; });
  const at = (r, n) => (c[n] != null && r[c[n]] != null ? String(r[c[n]]) : "");
  const all = [];
  for (const r of (file && file.rows) || []) {
    const row = {
      level: at(r, "level") || "model",
      device: at(r, "device").trim(),
      brand: at(r, "brand").trim(),
      model: at(r, "model").trim(),
      type: at(r, "type").trim(),
      point: at(r, "point").trim(),
      value: at(r, "value").trim(),
      unit: at(r, "unit").trim(),
      tolerance: at(r, "tolerance").trim(),
      method: at(r, "method").trim(),
      page: at(r, "page").trim(),
      source: at(r, "source").trim(),
      why: at(r, "why").trim(),
      tier: at(r, "tier").trim() || (at(r, "level") === "model" ? "model" : "reference"),
      vclass: at(r, "vclass").trim() || "unknown",
      vbasis: at(r, "vbasis").trim(),
      vnote: at(r, "vnote").trim(),
    };
    if (!row.type) continue;
    if (row.level === "model" && (!row.device || !row.point)) continue; /* قياس موديل لازم نقطة قياس */
    all.push(row); /* كل الصفوف — عشان قيم العيلة والدليل تتلاقى حتى لو ليها جهاز */
    if (!row.device) continue;
    const key = nrm(row.device);
    if (!idx.has(key)) idx.set(key, []);
    idx.get(key).push(row);
  }
  idx.set("", all);
  return idx;
}

/* موديلات الجهاز اللي عندها قياس موديل — للاختيار على شاشة النتيجة */
export function modelsFor(idx, deviceNames) {
  const out = [];
  const seen = new Set();
  for (const dn of (deviceNames || [])) {
    for (const r of (idx.get(nrm(dn)) || [])) {
      if (r.level !== "model" || !r.model) continue;
      const key = r.brand + "|" + r.model;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ brand: r.brand, model: r.model });
    }
  }
  return out;
}

/* نوع المكوّن جاي من السبب نفسه — مفيش استنتاج من نص القطعة */
export function causeTypes(c) {
  const v = c && (c.component_type || c.component_types);
  if (Array.isArray(v)) return v.filter(Boolean);
  return v ? [v] : [];
}

/* sel = {brand, model}.
   قياس الموديل مبيظهرش غير لما الموديل يكون مختار.
   قيم العيلة والدليل بتظهر تحت السبب بس لو ليها جهاز مطابق لجهاز السبب.
   اللي مالوش جهاز محدد بيرجع في unassigned — بيتعرض في قسم منفصل مش جوه السبب. */
export function measuresFor(idx, deviceNames, componentTypes, sel) {
  const res = { model: [], family: [], document: [], unassigned: [] };
  const types = (componentTypes || []).map(nrm).filter(Boolean);
  if (!idx || !types.length) return res;
  const devKeys = (deviceNames || []).map(nrm).filter(Boolean);
  const isMine = (r) => devKeys.length > 0 && devKeys.includes(nrm(r.device));

  if (sel && sel.model) {
    const wantBrand = nrm(sel.brand), wantModel = nrm(sel.model);
    for (const dn of (deviceNames || [])) {
      for (const r of (idx.get(nrm(dn)) || [])) {
        if (r.level !== "model" || nrm(r.model) !== wantModel) continue;
        if (wantBrand && nrm(r.brand) !== wantBrand) continue;
        if (types.includes(nrm(r.type)) && !res.model.includes(r)) res.model.push(r);
      }
    }
  }
  for (const r of (idx.get("") || [])) {
    if (!types.includes(nrm(r.type))) continue;
    if (r.level !== "family" && r.level !== "document") continue;
    if (!r.device) { if (!res.unassigned.includes(r)) res.unassigned.push(r); continue; }
    if (!isMine(r)) continue;
    if (sel && sel.brand && r.brand && nrm(r.brand) !== nrm(sel.brand)) continue;
    if (!res[r.level].includes(r)) res[r.level].push(r);
  }
  return res;
}

/* القيم اللي مالهاش جهاز — بتتجمّع مرة واحدة لكل أسباب العَرَض */
export function unassignedFor(idx, deviceNames, listOfTypes) {
  const seen = new Set();
  const out = [];
  for (const types of listOfTypes) {
    for (const r of measuresFor(idx, deviceNames, types, null).unassigned) {
      if (seen.has(r)) continue;
      seen.add(r);
      out.push(r);
    }
  }
  return out;
}
