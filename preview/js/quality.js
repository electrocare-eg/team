/* جودة البيانات — صورة كاملة في مكان واحد: أرقام + جدول مطابقة الماركات + التعارضات المفتوحة.
   مفيش دمج ولا حذف من هنا — القرار لبلال. */
import { el, arNum, loadingState } from "./ui.js?v=525";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const r = await fetch("../seed/diagnosis.json?v=525");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  DATA = await r.json();
  return DATA;
}

const stat = (label, value, tone) => el("div", { class: "card", style: "margin-bottom:8px" },
  el("div", { class: "row between" },
    el("div", {}, el("div", { class: "tiny" }, label)),
    el("div", { style: "font-size:20px;font-weight:800;color:" + (tone || "#0f2233") }, arNum(value))));

export async function renderQuality(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const data = await load();
  const q = data.dataQuality || {};
  const c = q.counts || {};
  const body = el("div", {});

  body.append(
    el("div", { class: "card", style: "background:#F4F7FA" },
      el("h3", {}, "جودة البيانات"),
      el("div", { class: "tiny", style: "margin-top:4px" }, "آخر فحص: " + (q.generated_at || "—") + " — الأرقام دي محسوبة من القاعدة نفسها، مش تقديرات.")));

  body.append(el("div", { class: "section-title" }, "الأساسيات"));
  body.append(stat("أجهزة في المكتبة", c.appliances), stat("ماركات", c.brands),
    stat("ماركات من غير اسم إنجليزي", c.brands_without_en, "#9a6200"),
    stat("أكواد عطل (سطور)", c.codes_rows), stat("أكواد مميزة (كود+ماركة+جهاز)", c.codes_distinct_keys),
    stat("مكونات", c.components), stat("طرق قياس", c.measurements),
    stat("قيم مرجعية", c.reference_values), stat("مسارات قاعدة التشخيص", c.flows), stat("مسارات إضافية/مقترحة", c.trees));

  body.append(el("div", { class: "section-title" }, "الفحوصات"));
  const zero = (v) => (v ? "#b13232" : "#0f7a5a");
  body.append(stat("أكواد من غير مصدر", c.codes_without_source, zero(c.codes_without_source)),
    stat("أكواد من غير حالة توثيق", c.codes_without_status, zero(c.codes_without_status)),
    stat("أكواد من غير ماركة", c.codes_without_brand, zero(c.codes_without_brand)),
    stat("أكواد من غير جهاز", c.codes_without_appliance, zero(c.codes_without_appliance)),
    stat("صفوف مكررة حرفيًا (معلّمة، مش محذوفة)", c.codes_duplicate_rows, "#9a6200"),
    stat("مكونات على النص العام (بصمة غير موثقة)", c.components_generic_symptom, "#9a6200"),
    stat("مكونات ببصمة مقترحة مستنية المراجعة", c.components_proposed_symptom, "#9a6200"),
    stat("مكونات تبع جهاز مش موجود", c.components_orphan_appliance, zero(c.components_orphan_appliance)),
    stat("فجوات في ترقيم المكونات", c.components_id_gaps, zero(c.components_id_gaps)),
    stat("قيم مرجعية لموديل مش موجود", c.reference_values_bad_model, zero(c.reference_values_bad_model)),
    stat("قيم مرجعية من غير مصدر", c.reference_values_no_source, zero(c.reference_values_no_source)),
    stat("تعارضات أكواد (معنى مختلف)", c.code_conflicts_open, c.code_conflicts_open ? "#b13232" : "#0f7a5a"),
    stat("أسماء ماركات مكررة", c.brand_name_issues, c.brand_name_issues ? "#9a6200" : "#0f7a5a"));

  body.append(el("div", { class: "section-title" }, "التعارضات المفتوحة"));
  const conflicts = (data.faultCodeOverlaps || []).filter((o) => String(o.Status || "").indexOf("تعارض") === 0);
  body.append(el("div", { class: "card" },
    el("div", { class: "tiny", style: "font-weight:700" }, "معنى مختلف لنفس الكود (" + arNum(conflicts.length) + ")"),
    ...(conflicts.length ? conflicts.map((o) => el("div", { style: "margin-top:6px" },
      el("div", { class: "tiny", style: "font-weight:700" }, (o.Fault_Code || "") + " · " + (o.Brand_Name_EN || "") + " · " + (o.Appliance_Name_AR || "")),
      el("div", { class: "tiny" }, "البحث: " + (o.Old_Meaning || "")),
      el("div", { class: "tiny" }, "التطبيق: " + (o.New_Meanings || []).map((n) => n.Meaning).join(" / "))))
      : [el("div", { class: "muted tiny" }, "مفيش")])));

  const bni = q.brandNameIssues || [];
  body.append(el("div", { class: "card" },
    el("div", { class: "tiny", style: "font-weight:700" }, "اسم ماركة مكرر (" + arNum(bni.length) + ")"),
    ...(bni.length ? bni.map((i) => el("div", { style: "margin-top:6px" },
      el("div", { class: "tiny" }, i.names.join(" · ")),
      el("div", { class: "tiny", style: "color:#9a6200" }, i.note)))
      : [el("div", { class: "muted tiny" }, "مفيش")])));

  const questions = q.brandQuestions || [];
  body.append(el("div", { class: "section-title" }, "أسئلة ماركات محتاجة قرار"));
  body.append(el("div", { class: "card" },
    ...questions.map((x) => el("div", { style: "margin-bottom:6px" },
      el("div", { class: "tiny", style: "font-weight:700" }, x.label),
      el("div", { class: "tiny" }, "قريبة من: " + x.looks_like + " — " + x.decision)))));

  body.append(el("div", { class: "section-title" }, "جدول مطابقة الماركات (" + arNum((q.brandTable || []).length) + ")"));
  body.append(el("div", { class: "card" },
    el("div", { class: "tiny", style: "color:#5c6b7a" }, "الاسم المعتمد + الأسماء البديلة + عدد الأكواد. الماركات اللي فيها أكتر من ماركة (زي شارب/تورنيدو) مسجلة زي ما هي."),
    ...(q.brandTable || []).map((b) => el("div", { style: "margin-top:8px;border-top:1px solid #eef2f6;padding-top:6px" },
      el("div", { class: "row between" },
        el("div", { class: "tiny", style: "font-weight:700" }, b.canonical + (b.multi ? " (متعددة)" : "")),
        el("span", { class: "pill" }, arNum(b.codes) + " كود")),
      el("div", { class: "tiny" }, "أسماء بديلة: " + (b.aliases || []).join(" · ")),
      b.brand_id ? el("div", { class: "tiny", style: "color:#7e8ea1" }, "Brand_ID: " + b.brand_id) : null))));

  body.append(el("div", { class: "tiny", style: "margin-top:12px" }, "كل التعديلات مسجلة — مفيش ماركة اندمجت ولا كود اتحذف."));
  page.replaceChildren(
    el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
    el("h2", { class: "title" }, "جودة البيانات"), body);
  return page;
}
