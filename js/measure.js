/* مطابقة القياسات على شاشة النتيجة: نوع المكوّن + الجهاز + الموديل + نقطة القياس.
   مفيش مطابقة بالاسم المشابه — لو الشروط مش مكتملة، مفيش سطر خالص.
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
};

const COLS = ["device", "brand", "model", "type", "point", "value", "unit", "tolerance", "method", "page"];

/* فهرس: اسم الجهاز (مطبَّع) → صفوف القياس */
export function buildMeasureIndex(file) {
  const idx = new Map();
  const fields = (file && file.fields) || COLS;
  const c = {};
  fields.forEach((n, i) => { c[n] = i; });
  const at = (r, n) => (c[n] != null && r[c[n]] != null ? String(r[c[n]]) : "");
  for (const r of (file && file.rows) || []) {
    const dev = nrm(at(r, "device"));
    if (!dev) continue;
    const row = {
      type: at(r, "type").trim(), point: at(r, "point").trim(),
      value: at(r, "value").trim(), unit: at(r, "unit").trim(),
      tolerance: at(r, "tolerance").trim(), method: at(r, "method").trim(),
      brand: at(r, "brand").trim(), model: at(r, "model").trim(), page: at(r, "page").trim(),
    };
    if (!row.type || !row.point) continue;
    if (!idx.has(dev)) idx.set(dev, []);
    idx.get(dev).push(row);
  }
  return idx;
}

/* موديلات الجهاز اللي عندها قياسات — للاختيار على شاشة النتيجة */
export function modelsFor(idx, deviceNames) {
  const out = [];
  const seen = new Set();
  for (const dn of (deviceNames || [])) {
    for (const r of (idx.get(nrm(dn)) || [])) {
      const key = r.brand + "|" + r.model;
      if (!r.model || seen.has(key)) continue;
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

/* sel = {brand, model} — لازم يكون مختار، وإلا مفيش سطر */
export function measuresFor(idx, deviceNames, componentTypes, sel) {
  const out = [];
  const types = (componentTypes || []).map(nrm).filter(Boolean);
  if (!idx || !types.length || !sel || !sel.model) return out;
  const wantBrand = nrm(sel.brand), wantModel = nrm(sel.model);
  for (const dn of (deviceNames || [])) {
    for (const r of (idx.get(nrm(dn)) || [])) {
      if (nrm(r.model) !== wantModel) continue;
      if (wantBrand && nrm(r.brand) !== wantBrand) continue;
      if (!types.includes(nrm(r.type))) continue;
      if (!out.includes(r)) out.push(r);
    }
  }
  return out;
}
