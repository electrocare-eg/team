/* أكواد الأعطال — المفتاح: الكود + الماركة + الجهاز (الموديل اختياري وفوق كود الماركة في الأولوية)
   أي كود من غير مصدر = «غير موثق» وميتعرضش كتشخيص نهائي. */
import { el, openSheet, arNum, toast } from "./ui.js?v=111";

let DATA = null;
async function loadData() {
  if (DATA) return DATA;
  const r = await fetch("./seed/diagnosis.json?v=111");
  DATA = await r.json();
  return DATA;
}


/* قوائم الماركات والأجهزة من قاعدة التشخيص نفسها (مش من جدول الأكواد) */
function brandList(data) {
  const seen = new Map();
  for (const b of (data.brands || [])) {
    const en = b.Brand_Name_EN || "";
    if (!en) continue;
    if (!seen.has(en)) seen.set(en, { en: en, ar: b.Brand_Name_AR || "" });
  }
  return [...seen.values()].sort((a, b) => a.en.localeCompare(b.en));
}
function applianceList(data) {
  return [...new Set((data.appliances || []).map((a) => a.Appliance_Name_AR).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
}
function resolveBrand(data, raw) {
  const t = String(raw || "").trim();
  if (!t) return "";
  const hit = brandList(data).find((b) => b.en === t || b.ar === t || b.ar.indexOf(t) >= 0 || t.indexOf(b.ar) >= 0 && b.ar);
  return hit ? hit.en : "";
}

const normCode = (c) => String(c || "").toUpperCase().replace(/[\s\-_.]/g, "");

export function codeRows(data) {
  return (data.faultCodes || []).filter((x) => x && (x.Fault_Code || x.Code));
}

export function lookup(data, code, brand, appliance) {
  const c = normCode(code);
  if (!c) return { status: "empty" };
  const rows = codeRows(data).filter((x) => normCode(x.Fault_Code || x.Code) === c);
  if (!rows.length) return { status: "missing", code };
  const sameBrand = rows.filter((x) => (x.Brand_Name_EN || x.Brand || "") === brand && (!appliance || !x.Appliance_Name_AR || x.Appliance_Name_AR === appliance));
  if (sameBrand.length) {
    const modelSpecific = sameBrand.filter((x) => x.Model_ID || x.Model_Number);
    return { status: "found", rows: (modelSpecific.length ? modelSpecific : sameBrand), other: [] };
  }
  return { status: "other-brand", code, brands: [...new Set(rows.map((x) => x.Brand_Name_EN || x.Brand || "—"))], rows };
}

function rowCard(r, data) {
  const comp = (data.components || []).find((c) => c.Component_ID === r.Component_ID);
  return el("div", { class: "card" },
    el("div", { class: "row between" },
      el("h3", {}, r.Fault_Code || r.Code),
      el("span", { class: "pill " + (r.Source_Document ? "done" : "work") }, r.Source_Document ? "موثق بمصدر" : "غير موثق")),
    el("div", { class: "tiny", style: "margin-top:4px" }, [r.Brand_Name_EN || r.Brand, r.Appliance_Name_AR, r.Model_Number || r.Model_ID].filter(Boolean).join(" · ")),
    el("div", { class: "muted", style: "margin-top:6px" }, r.Manufacturer_Description || r.Meaning_AR || "المعنى غير موثق"),
    comp ? el("div", { class: "tiny", style: "margin-top:4px" }, "المكوّن: " + comp.Component_Name_AR + " (" + comp.Component_ID + ")") : null,
    r.Repair_Action || r.Action ? el("div", { class: "tiny", style: "margin-top:4px" }, "الإجراء: " + (r.Repair_Action || r.Action)) : null,
    r.Source_Level === "ماركة" ? el("div", { class: "card", style: "background:#FFF6E5;margin-top:6px" },
      el("div", { class: "tiny", style: "font-weight:700" }, "⚠️ المصدر على مستوى الماركة — مش موديلك بالذات"),
      el("div", { class: "tiny" }, "الكود ده متسجل من مستند رسمي للماركة (مش دليل الموديل اللي قدامك). راجع ملصق الجهاز أو دليل موديلك قبل ما تعتبره مؤكد.")) : null,
    el("div", { class: "tiny", style: "margin-top:4px" }, "المصدر: " + (r.Source_Document || "غير موثق") + (r.Source_Page_or_Section ? " — " + r.Source_Page_or_Section : "")),
    r.Source_URL ? el("div", { class: "tiny", style: "margin-top:4px" }, el("a", { href: r.Source_URL, target: "_blank", rel: "noopener" }, "فتح المستند الأصلي")) : null,
    r.Model_Count > 1 ? el("div", { class: "tiny" }, "مسجل في " + arNum(r.Model_Count) + " موديل من أدلتهم") : null,
    el("div", { class: "tiny", style: "margin-top:4px" }, "تاريخ التسجيل: " + (r.Recorded_Date || r.Verified_Date || "—")));
}

export async function openCodesScreen(ctx) {
  const data = await loadData();
  const brands = brandList(data);
  const appliances = applianceList(data);
  const state = { code: "", brand: "", appliance: "", res: null };

  openSheet("أكواد الأعطال", arNum(codeRows(data).length) + " كود مسجل", () => {
    const body = el("div", {});
    const draw = () => {
      const kids = [];
      kids.push(el("div", { class: "card", style: "background:#FFF6E5" },
        el("div", { class: "tiny", style: "font-weight:700" }, "المفتاح: الكود + الماركة + الجهاز. الموديل اختياري، ولو الكود خاص بموديل معيّن بياخد أولوية."),
        el("div", { class: "tiny", style: "margin-top:4px" }, "الكود من غير مصدر بيتسجل «غير موثق» ومش بيتعرض كتشخيص نهائي.")));

      const ci = el("input", { value: state.code, placeholder: "مثال: E1" });
      ci.addEventListener("input", (e) => { state.code = e.target.value; });
      const bs = el("select", {});
      bs.append(el("option", { value: "" }, "— اختار الماركة —"));
      for (const b of brands) bs.append(el("option", { value: b.en }, b.en + (b.ar ? " — " + b.ar : "")));
      bs.value = state.brand;
      bs.addEventListener("change", (e) => { state.brand = e.target.value; });
      const as = el("select", {});
      as.append(el("option", { value: "" }, "— اختار الجهاز —"));
      for (const a of appliances) as.append(el("option", { value: a }, a));
      as.value = state.appliance;
      as.addEventListener("change", (e) => { state.appliance = e.target.value; });

      kids.push(el("div", { class: "card" },
        el("div", { class: "tiny", style: "font-weight:700" }, "الكود"),
        ci,
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "الماركة"),
        bs,
        el("div", { class: "tiny", style: "margin-top:8px;font-weight:700" }, "الجهاز"),
        as,
        el("button", { class: "btn primary sm", style: "margin-top:10px", onclick: () => {
          state.res = lookup(data, state.code, state.brand, state.appliance);
          draw();
        } }, "ابحث عن الكود")));

      const r = state.res;
      if (r) {
        if (r.status === "empty") kids.push(el("div", { class: "card" }, el("div", { class: "muted" }, "اكتب الكود الأول.")));
        else if (r.status === "missing") kids.push(el("div", { class: "card", style: "background:#FDE8E8" },
          el("div", { class: "tiny", style: "font-weight:700" }, "الكود مش مسجل"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "الكود " + r.code + " مش موجود في القاعدة — متخمّنش معناه، سجّله بالمصدر الأول.")));
        else if (r.status === "other-brand") kids.push(el("div", { class: "card", style: "background:#FFF6E5" },
          el("div", { class: "tiny", style: "font-weight:700" }, "الكود ده مسجل لماركة تانية: " + r.brands.join(" · ")),
          el("div", { class: "tiny", style: "margin-top:4px" }, "مش هيتعرض كأنه بتاع " + (state.brand || "الماركة المختارة") + ".")));
        else if (r.status === "found") {
          kids.push(el("div", { class: "section-title" }, "النتيجة"));
          for (const row of r.rows) kids.push(rowCard(row, data));
        }
      }
      body.replaceChildren.apply(body, kids);
    };
    draw();
    return body;
  });
}

/* كارت داخل مسار التشخيص: الفني يكتب الكود ويختار الماركة قبل القراءات */
export async function codeLookupCard(data, brandDefault) {
  const brands = brandList(data);
  const state = { code: "", brand: resolveBrand(data, brandDefault), res: null };
  const box = el("div", { class: "card", style: "background:#EEF6FF" });
  const draw = () => {
    const kids = [];
    kids.push(el("h3", {}, "كود العطل (لو الجهاز بيعرض كود)"));
    kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "اكتب الكود واختار الماركة — التفسير بيظهر قبل القراءات، والكود غير المسجل مش هيتخمّن."));
    const ci = el("input", { value: state.code, placeholder: "مثال: E1" });
    ci.addEventListener("input", (e) => { state.code = e.target.value; });
    const bs = el("select", {});
    bs.append(el("option", { value: "" }, "— الماركة —"));
    for (const b of brands) bs.append(el("option", { value: b.en }, b.en + (b.ar ? " — " + b.ar : "")));
    bs.value = state.brand;
    bs.addEventListener("change", (e) => { state.brand = e.target.value; });
    kids.push(el("div", { style: "margin-top:8px" }, ci));
    kids.push(el("div", { style: "margin-top:6px" }, bs));
    kids.push(el("button", { class: "btn sm", style: "margin-top:8px", onclick: () => { state.res = lookup(data, state.code, state.brand, ""); draw(); } }, "فسّر الكود"));
    const r = state.res;
    if (r) {
      if (r.status === "missing") kids.push(el("div", { class: "tiny", style: "margin-top:8px;font-weight:700;color:#b13232" }, "الكود مش مسجل — متخمّنش."));
      else if (r.status === "other-brand") kids.push(el("div", { class: "tiny", style: "margin-top:8px;font-weight:700;color:#9a6200" }, "الكود ده مسجل لماركة تانية: " + r.brands.join(" · ")));
      else if (r.status === "found") {
        const row = r.rows[0];
        const comp = (data.components || []).find((c) => c.Component_ID === row.Component_ID);
        kids.push(el("div", { style: "margin-top:8px" },
          el("div", { class: "tiny", style: "font-weight:700" }, (row.Fault_Code || row.Code) + " — " + (row.Manufacturer_Description || row.Meaning_AR || "المعنى غير موثق")),
          comp ? el("div", { class: "tiny" }, "المكوّن: " + comp.Component_Name_AR) : null,
          el("div", { class: "tiny" }, "المصدر: " + (row.Source_Document || "غير موثق"))));
      }
    }
    box.replaceChildren.apply(box, kids);
  };
  draw();
  return box;
}
