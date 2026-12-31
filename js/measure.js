/* مطابقة القياسات على شاشة النتيجة: نوع المكوّن + الجهاز + نقطة القياس.
   مفيش مطابقة بالاسم المشابه — لو الشروط الثلاثة مش مكتملة، مفيش سطر خالص. */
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

/* فهرس: اسم الجهاز → صفوف القياس اللي عندها نقطة قياس مكتوبة */
export function buildMeasureIndex(lib) {
  const idx = new Map();
  if (!lib) return idx;
  const comps = new Map();
  for (const c of (lib.components || [])) comps.set(c.component_id, c);
  for (const dc of (lib.device_components || [])) {
    const devName = String(dc.device || "").trim();
    if (!devName) continue;
    const key = nrm(devName);
    for (const id of (dc.component_ids || [])) {
      const c = comps.get(id);
      if (!c) continue;
      const type = String(c.component_type || "").trim();
      if (!type) continue;
      for (const s of (c.specs || [])) {
        const point = String(s.measure_point || "").trim();
        if (!point) continue; /* من غير نقطة قياس مفيش سطر */
        if (!idx.has(key)) idx.set(key, []);
        idx.get(key).push({
          type, point,
          value: s.value == null ? "" : String(s.value),
          unit: String(s.unit || "").trim(),
          tolerance: String(s.tolerance || "").trim(),
          method: String(s.measure_method || "").trim(),
          brand: String(dc.brand || "").trim(),
          model: String(dc.model || "").trim(),
          page: String(s.source_page || "").trim(),
        });
      }
    }
  }
  return idx;
}

/* نوع المكوّن جاي من السبب نفسه — مفيش استنتاج من نص القطعة */
export function causeTypes(c) {
  const v = c && (c.component_type || c.component_types);
  if (Array.isArray(v)) return v.filter(Boolean);
  return v ? [v] : [];
}

export function measuresFor(idx, deviceNames, componentTypes) {
  const out = [];
  const types = (componentTypes || []).map(nrm).filter(Boolean);
  if (!idx || !types.length) return out;
  for (const dn of (deviceNames || [])) {
    const rows = idx.get(nrm(dn));
    if (!rows) continue;
    for (const r of rows) if (types.includes(nrm(r.type)) && !out.includes(r)) out.push(r);
  }
  return out;
}
