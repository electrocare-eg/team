/* أكواد الأعطال — المفتاح: الكود + الماركة + الجهاز (الموديل اختياري وفوق كود الماركة في الأولوية)
   أي كود من غير مصدر = «غير موثق» وميتعرضش كتشخيص نهائي.
   أكواد التطبيق المستوردة على مستوى الماركة — بتظهر بتحذير إن المصدر مش موديلك بالذات. */
import { el, openSheet, arNum, toast } from "./ui.js?v=549";

let DATA = null;
async function loadData() {
  if (DATA) return DATA;
  const r = await fetch("../seed/diagnosis.json?v=549");
  if (!r.ok) { const _e = new Error("data-missing"); _e.code = "data-missing"; throw _e; }
  DATA = await r.json();
  return DATA;
}

const normCode = (c) => String(c || "").toUpperCase().replace(/[\s\-_.]/g, "");
const codeOf = (x) => x.Fault_Code || x.Code || "";
const brandAR = (x) => x.Brand_Name_AR || x.Brand || "";
const brandEN = (x) => x.Brand_Name_EN || "";
function brandLabel(x) {
  const en = brandEN(x), ar = brandAR(x);
  if (en && ar && en !== ar) return en + " — " + ar;
  return en || ar || "—";
}

/* قوائم الماركات والأجهزة من قاعدة التشخيص نفسها + ماركات التطبيق اللي ملهاش اسم إنجليزي */
function brandList(data) {
  const out = [];
  const seen = new Set();
  for (const b of (data.brands || [])) {
    const en = b.Brand_Name_EN || "";
    if (!en || seen.has(en)) continue;
    seen.add(en);
    out.push({ value: en, label: en + (b.Brand_Name_AR ? " — " + b.Brand_Name_AR : "") });
  }
  for (const r of codeRows(data)) {
    const ar = brandAR(r);
    if (!ar || (r.Brand_Keys || []).length || seen.has(ar)) continue;
    seen.add(ar);
    out.push({ value: ar, label: ar + " (من ملف الأكواد)" });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label, "ar"));
}
function applianceList(data) {
  return [...new Set((data.appliances || []).map((a) => a.Appliance_Name_AR).filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar"));
}
function resolveBrand(data, raw) {
  const t = String(raw || "").trim();
  if (!t) return "";
  const hit = brandList(data).find((b) => b.value === t || b.label === t || b.label.indexOf(t) === 0 || t.indexOf(b.value) === 0);
  return hit ? hit.value : "";
}
function brandMatch(x, brand) {
  if (!brand) return true;
  const keys = [].concat(x.Brand_Keys || [], x.Brand_Name_EN || [], x.Brand_Name_AR || [], x.Brand || []);
  return keys.some((k) => k && k === brand);
}

export function codeRows(data) {
  return (data.faultCodes || []).filter((x) => x && (x.Fault_Code || x.Code));
}
/* عدد الأكواد المميزة (كود + ماركة + جهاز) — السطور المتعددة لمجموعات موديلات بتتحسب كود واحد */
/* مفتاح الماركة: أكواد الدليل بتستخدم الاسم الإنجليزي، وأكواد التطبيق ليها Brand_Keys — بنوحّدهم
   عشان نفس الكود (مثلاً LG 1E) مايتحسبش مرتين */
function brandKey(x) {
  const keys = x.Brand_Keys || [];
  if (keys.length) return [...keys].sort().join("|");
  return x.Brand_Name_EN || brandAR(x) || "";
}
export function codeKeyCount(data) {
  const s = new Set();
  for (const r of codeRows(data)) s.add([brandKey(r), normCode(codeOf(r)), r.Appliance_Name_AR || ""].join("|"));
  return s.size;
}
export function groupRows(rows) {
  const map = new Map();
  for (const r of rows) {
    const k = [brandKey(r), normCode(codeOf(r)), r.Appliance_Name_AR || ""].join("|");
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  return [...map.values()];
}

export function lookup(data, code, brand, appliance) {
  const c = normCode(code);
  if (!c) return { status: "empty" };
  const rows = codeRows(data).filter((x) => normCode(codeOf(x)) === c);
  if (!rows.length) return { status: "missing", code };
  const applianceOk = (x) => !appliance || !x.Appliance_Name_AR || x.Appliance_Name_AR === appliance;
  if (!brand) return { status: "no-brand", code, rows, brands: [...new Set(rows.map(brandLabel))] };
  const sameBrand = rows.filter((x) => brandMatch(x, brand) && applianceOk(x));
  if (!sameBrand.length) return { status: "other-brand", code, brands: [...new Set(rows.map(brandLabel))], rows };
  const modelSpecific = sameBrand.filter((x) => x.Model_ID || x.Model_Number);
  const brandLevel = sameBrand.filter((x) => !(x.Model_ID || x.Model_Number));
  return {
    status: "found",
    rows: modelSpecific.length ? modelSpecific : sameBrand,
    brandLevel: modelSpecific.length ? brandLevel : [],
  };
}

function conflictFor(data, rows) {
  const list = data.faultCodeOverlaps || [];
  const base = rows[0];
  return list.find((o) => o.Brand_Name_EN === (base.Brand_Name_EN || "") && normCode(o.Fault_Code) === normCode(codeOf(base)) &&
    (!o.Appliance_Name_AR || o.Appliance_Name_AR === base.Appliance_Name_AR));
}

/* كارت واحد للكود: لو نفس الكود متسجل لمجموعات موديلات مختلفة بنفس الماركة، بنعرض المعاني مع بعض */
function rowCard(rows, data) {
  const r = rows[0];
  const comp = (data.components || []).find((c) => c.Component_ID === r.Component_ID);
  const meanings = [];
  for (const x of rows) {
    const d = String(x.Manufacturer_Description || x.Meaning_AR || "").trim();
    if (!d) continue;
    if (!meanings.some((m) => m.desc === d)) meanings.push({ desc: d, groups: [x.Model_Group].filter(Boolean) });
    else meanings.find((m) => m.desc === d).groups.push(x.Model_Group);
  }
  const groups = [...new Set(rows.map((x) => x.Model_Group).filter(Boolean))];
  const brandLevel = rows.some((x) => x.Source_Level === "ماركة");
  const conflict = conflictFor(data, rows);
  const kids = [
    el("div", { class: "row between" },
      el("h3", {}, codeOf(r)),
      el("span", { class: "pill " + (r.Source_Document ? "done" : "work") }, r.Source_Document ? "موثق بمصدر" : "غير موثق")),
    el("div", { class: "tiny", style: "margin-top:4px" }, [brandLabel(r), r.Appliance_Name_AR, r.Model_Number || r.Model_ID].filter(Boolean).join(" · ")),
  ];
  if (meanings.length === 1) {
    kids.push(el("div", { class: "muted", style: "margin-top:6px" }, meanings[0].desc));
  } else if (meanings.length > 1) {
    kids.push(el("div", { class: "tiny", style: "margin-top:6px;font-weight:700" }, "المعنى بيختلف حسب مجموعة الموديلات:"));
    for (const m of meanings) {
      kids.push(el("div", { style: "margin-top:4px" },
        el("div", { class: "muted" }, m.desc),
        m.groups.length ? el("div", { class: "tiny" }, "الموديلات: " + m.groups.filter(Boolean).join(" · ")) : null));
    }
  } else {
    kids.push(el("div", { class: "muted", style: "margin-top:6px" }, "المعنى غير موثق"));
  }
  if (groups.length) kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "مجموعة الموديلات: " + groups.join(" · ")));
  if (comp) kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "المكوّن: " + comp.Component_Name_AR + " (" + comp.Component_ID + ")"));
  if (r.Repair_Action || r.Action) kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "الإجراء: " + (r.Repair_Action || r.Action)));
  if (brandLevel) kids.push(el("div", { class: "card", style: "background:#FFF6E5;margin-top:6px" },
    el("div", { class: "tiny", style: "font-weight:700" }, "⚠️ المصدر على مستوى الماركة — مش موديلك بالذات"),
    el("div", { class: "tiny" }, "الكود ده متسجل من مستند رسمي للماركة (مش دليل الموديل اللي قدامك). راجع ملصق الجهاز أو دليل موديلك قبل ما تعتبره مؤكد.")));
  if (conflict) kids.push(el("div", { class: "card", style: "background:#FDE8E8;margin-top:6px" },
    el("div", { class: "tiny", style: "font-weight:700" }, "⚠️ تعارض بين مصدرين لنفس الكود"),
    el("div", { class: "tiny", style: "margin-top:4px" }, "المصدر الأول (" + (conflict.Old_Source || "—") + "): " + conflict.Old_Meaning),
    el("div", { class: "tiny" }, "التطبيق: " + (conflict.New_Meanings || []).map((n) => n.Meaning).join(" / ")),
    el("div", { class: "tiny", style: "margin-top:4px;font-weight:700" }, "مش هنختار من دماغنا — بلال يقرر.")));
  kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "المصدر: " + (r.Source_Document || "غير موثق") + (r.Source_Page_or_Section ? " — " + r.Source_Page_or_Section : "")));
  if (r.Source_URL) kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, el("a", { href: r.Source_URL, target: "_blank", rel: "noopener" }, "فتح المستند الأصلي")));
  if (r.Model_Count > 1) kids.push(el("div", { class: "tiny" }, "مسجل في " + arNum(r.Model_Count) + " موديل من أدلتهم"));
  kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "تاريخ التسجيل: " + (r.Recorded_Date || r.Verified_Date || "—")));
  return el("div", { class: "card" }, kids);
}

function conflictsScreen(data) {
  const list = data.faultCodeOverlaps || [];
  const brandIssues = (data.dataQuality && data.dataQuality.brandNameIssues) || [];
  const codeCards = list.map((o) => {
    const bad = String(o.Status || "").indexOf("تعارض") === 0;
    const kids = [
      el("div", { class: "row between" },
        el("h3", {}, (o.Fault_Code || "") + " · " + (o.Brand_Name_EN || "")),
        el("span", { class: "pill " + (bad ? "warn" : "done") }, o.Status || "")),
      el("div", { class: "tiny", style: "margin-top:4px" }, o.Appliance_Name_AR || ""),
      el("div", { class: "muted", style: "margin-top:6px" }, "مصدر البحث (" + (o.Old_Source || "—") + "): " + (o.Old_Meaning || "")),
    ];
    for (const n of (o.New_Meanings || [])) kids.push(el("div", { class: "tiny", style: "margin-top:4px" }, "التطبيق (" + n.Model_Group + "): " + n.Meaning));
    return el("div", { class: "card", style: bad ? "background:#FDE8E8" : "" }, kids);
  });
  const brandCards = brandIssues.map((i) => el("div", { class: "card", style: "background:#FFF6E5" },
    el("div", { class: "tiny", style: "font-weight:700" }, i.issue),
    el("div", { class: "tiny", style: "margin-top:4px" }, (i.names || []).join(" · ")),
    el("div", { class: "tiny", style: "margin-top:4px;font-weight:700" }, i.note)));
  openSheet("تعارضات المصادر", arNum(list.length) + " كود + " + arNum(brandIssues.length) + " اسم ماركة", () => el("div", {},
    el("div", { class: "card", style: "background:#F4F7FA" },
      el("div", { class: "tiny" }, "أي كود موجود في مصدرين بمعنى مختلف بيتسجل هنا — مفيش اختيار تلقائي. «متوافق» يعني نفس المعنى بصياغة مختلفة.")),
    el("div", { class: "section-title" }, "معنى مختلف لنفس الكود"),
    ...(codeCards.length ? codeCards : [el("div", { class: "card" }, el("div", { class: "muted" }, "مفيش"))]),
    el("div", { class: "section-title" }, "اسم ماركة مكرر"),
    ...(brandCards.length ? brandCards : [el("div", { class: "card" }, el("div", { class: "muted" }, "مفيش"))])
  ));
}

export async function openCodesScreen(ctx) {
  const data = await loadData();
  const brands = brandList(data);
  const appliances = applianceList(data);
  const state = { code: "", brand: "", appliance: "", res: null };

  openSheet("أكواد الأعطال", arNum(codeKeyCount(data)) + " كود مسجل", () => {
    const body = el("div", {});
    const draw = () => {
      const kids = [];
      kids.push(el("div", { class: "card", style: "background:#FFF6E5" },
        el("div", { class: "tiny", style: "font-weight:700" }, "المفتاح: الكود + الماركة + الجهاز. الموديل اختياري، ولو الكود خاص بموديل معيّن بياخد أولوية."),
        el("div", { class: "tiny", style: "margin-top:4px" }, "الكود من غير مصدر بيتسجل «غير موثق» ومش بيتعرض كتشخيص نهائي.")));

      kids.push(el("button", { class: "btn sm ghost block", style: "margin-bottom:8px", onclick: () => conflictsScreen(data) },
        "⚠️ تعارضات المصادر (" + arNum((data.faultCodeOverlaps || []).length) + ")"));

      const ci = el("input", { value: state.code, placeholder: "مثال: E1" });
      ci.addEventListener("input", (e) => { state.code = e.target.value; });
      const bs = el("select", {});
      bs.append(el("option", { value: "" }, "— اختار الماركة —"));
      for (const b of brands) bs.append(el("option", { value: b.value }, b.label));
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
        else if (r.status === "no-brand") {
          kids.push(el("div", { class: "card", style: "background:#FFF6E5" },
            el("div", { class: "tiny", style: "font-weight:700" }, "اختار الماركة عشان النتيجة تضيق"),
            el("div", { class: "tiny", style: "margin-top:4px" }, "الكود ده مسجل عند: " + r.brands.join(" · "))));
          kids.push(el("div", { class: "section-title" }, "كل السجلات"));
          for (const g of groupRows(r.rows).slice(0, 40)) kids.push(rowCard(g, data));
        } else if (r.status === "found") {
          kids.push(el("div", { class: "section-title" }, "النتيجة"));
          for (const g of groupRows(r.rows)) kids.push(rowCard(g, data));
          if ((r.brandLevel || []).length) {
            kids.push(el("div", { class: "section-title" }, "أكواد على مستوى الماركة"));
            for (const g of groupRows(r.brandLevel)) kids.push(rowCard(g, data));
          }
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
    for (const b of brands) bs.append(el("option", { value: b.value }, b.label));
    bs.value = state.brand;
    bs.addEventListener("change", (e) => { state.brand = e.target.value; });
    kids.push(el("div", { style: "margin-top:8px" }, ci));
    kids.push(el("div", { style: "margin-top:6px" }, bs));
    kids.push(el("button", { class: "btn sm", style: "margin-top:8px", onclick: () => { state.res = lookup(data, state.code, state.brand, ""); draw(); } }, "فسّر الكود"));
    const r = state.res;
    if (r) {
      if (r.status === "missing") kids.push(el("div", { class: "tiny", style: "margin-top:8px;font-weight:700;color:#b13232" }, "الكود مش مسجل — متخمّنش."));
      else if (r.status === "other-brand") kids.push(el("div", { class: "tiny", style: "margin-top:8px;font-weight:700;color:#9a6200" }, "الكود ده مسجل لماركة تانية: " + r.brands.join(" · ")));
      else if (r.status === "no-brand") kids.push(el("div", { class: "tiny", style: "margin-top:8px;font-weight:700;color:#9a6200" }, "اختار الماركة — الكود ده مسجل عند: " + r.brands.join(" · ")));
      else if (r.status === "found") {
        const row = r.rows[0];
        const comp = (data.components || []).find((c) => c.Component_ID === row.Component_ID);
        kids.push(el("div", { style: "margin-top:8px" },
          el("div", { class: "tiny", style: "font-weight:700" }, (codeOf(row)) + " — " + (row.Manufacturer_Description || row.Meaning_AR || "المعنى غير موثق")),
          comp ? el("div", { class: "tiny" }, "المكوّن: " + comp.Component_Name_AR) : null,
          row.Model_Group ? el("div", { class: "tiny" }, "مجموعة الموديلات: " + row.Model_Group) : null,
          row.Source_Level === "ماركة" ? el("div", { class: "tiny", style: "color:#9a6200" }, "⚠️ المصدر على مستوى الماركة — مش موديلك بالذات") : null,
          el("div", { class: "tiny" }, "المصدر: " + (row.Source_Document || "غير موثق"))));
      }
    }
    box.replaceChildren.apply(box, kids);
  };
  draw();
  return box;
}
