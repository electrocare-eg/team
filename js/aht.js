/* فريزر عرض AHT — بيانات المصنع + الوحدة المصوّرة + الضاغطات + الكنترولر + الأعطال.
   null يعني غير مؤكد/غير موجود في مصدر موثوق — بيتعرض «—»، مفيش تخمين. */
import { el, arNum, loadingState, emptyState } from "./ui.js?v=143";

let DATA = null;
const nz = (v) => (v === null || v === undefined || v === "" ? "—" : v);
const LBL = {
  model: "الموديل", type_code: "كود النوع", gross_l: "سعة إجمالية (لتر)", net_l: "سعة صافية (لتر)",
  tda_m2: "مساحة عرض (م²)", temp_c: "مدى الحرارة (م)", refrigerant: "الغاز", charge_g: "الشحنة (جم)",
  power_w: "القدرة (واط)", light_w: "الإضاءة (واط)", current_a: "التيار (أمبير)", fuse_a: "الفيوز (أمبير)",
  energy_kwh_24h: "الاستهلاك (ك.و.س/٢٤س)", noise_db: "الصوت (د.ب)", weight_net_kg: "الوزن الصافي (كجم)",
  weight_gross_kg: "الوزن الإجمالي (كجم)", dims_mm: "الأبعاد (مم)", capacity_lbp_w: "القدرة LBP (واط)",
  power_input_w: "دخل القدرة (واط)", current_at_rating_a: "التيار المقنن (أمبير)", rla_a: "RLA (أمبير)",
  lra_a: "LRA (أمبير)", run_cap_uf: "مكثف التشغيل (µF)", start_cap_uf: "مكثف البدء (µF)",
  displacement_cm3: "الإزاحة (سم³)", winding_main_ohm: "مقاومة الملف الرئيسي (Ω)",
  winding_aux_ohm: "مقاومة الملف المساعد (Ω)", motor: "نوع الموتور", oil: "الزيت", code: "الكود",
  voltage: "الجهد", climate_class: "فئة المناخ", net_content_dm3: "السعة الصافية (لتر)",
  light_a: "تيار الإضاءة (أمبير)", made_in: "بلد الصنع", protection_class: "فئة الحماية",
  meaning_ar: "المعنى", check_ar: "الفحص", title_ar: "العطل", symptoms_ar: "الأعراض", causes_ordered_ar: "الأسباب بالترتيب",
};
const label = (k) => LBL[k] || k;
const tidy = (k, v) => {
  if (v === null || v === undefined || v === "") return "—";
  if (k === "climate_class") {
    const m = String(v).match(/(\d+)\s*\(([^)]*)\)/);
    if (m) return "class " + m[1] + " — " + m[2].replace(/\s*°\s*/g, "°").replace(/\s*\/\s*/g, " / ").replace(/\s*%\s*/g, "%").trim();
  }
  if (k === "energy_kwh_24h") return String(v) + " kWh/24h";
  if (k === "light_w") return String(v) + " W";
  return String(v);
};

async function load() {
  if (DATA) return DATA;
  DATA = await fetch("./seed/display_freezer.json?v=143").then((r) => r.json()).catch(() => null);
  return DATA;
}

function specGrid(obj, keys) {
  return el("div", {}, ...keys.filter((k) => obj[k] !== undefined).map((k) => el("div", { class: "row between", style: "padding:3px 0;border-bottom:1px solid #eef2f6" },
    el("span", { class: "tiny", style: "color:#5c6b7a" }, label(k)),
    el("bdi", { class: "tiny", dir: "ltr", style: "font-weight:700" }, typeof obj[k] === "object" && obj[k] !== null
      ? Object.entries(obj[k]).map(([a, b]) => a + ": " + nz(b)).join(" · ") : tidy(k, obj[k])))));
}

export async function renderAHT() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d) { page.replaceChildren(emptyState("بيانات فريزر العرض مش موجودة.")); return page; }
  const v = d.verified_field_unit || {};
  const plate = v.plate || {};
  let fam = 0;
  const fams = (d.families || []).filter((f) => (f.models || []).length);

  const draw = () => {
    const family = fams[fam] || {};
    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/techguide" }, "→ رجوع لدليلك الفني"),
      el("h2", { class: "title" }, "فريزر عرض — AHT"),
      el("div", { class: "subtitle" }, (d.brand || "") + " · " + arNum(fams.reduce((n, f) => n + (f.models || []).length, 0)) + " موديل في " + arNum(fams.length) + " عائلات"),
      el("div", { class: "card", style: "background:#FFF6E5" },
        el("div", { class: "tiny", style: "font-weight:700" }, "الوحدة المصوّرة: " + nz(v.model)),
        el("div", { class: "tiny", style: "margin-top:4px" }, v.identification_ar || ""),
        el("div", { class: "tiny", style: "margin-top:4px" }, "لوحة البيانات: " + nz(v.plate_text_as_read))),
      el("div", { class: "section-title" }, "بيانات الوحدة من الصورة"),
      el("div", { class: "card" }, specGrid(plate, ["voltage", "power_w", "current_a", "energy_kwh_24h", "fuse_a", "climate_class", "refrigerant", "charge_g", "net_content_dm3", "light_w", "light_a", "protection_class", "made_in"])),
      el("div", { class: "section-title" }, "العائلات والموديلات"),
      el("div", { class: "chips" }, ...fams.map((f, i) => el("button", { class: "chip" + (i === fam ? " on" : ""), onclick: () => { fam = i; draw(); } }, (f.name || "") + " (" + arNum((f.models || []).length) + ")"))),
      el("div", { class: "tiny", style: "margin:6px 0" }, (family.name_ar || family.name || "") + " — " + (family.type || "")),
      ...(family.models || []).map((m) => el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, nz(m.model)), el("span", { class: "pill" }, nz(m.refrigerant))),
        specGrid(m, ["type_code", "gross_l", "net_l", "tda_m2", "temp_c", "charge_g", "power_w", "current_a", "fuse_a", "energy_kwh_24h", "noise_db", "weight_net_kg", "weight_gross_kg", "dims_mm"]))),
      el("div", { class: "section-title" }, "الضاغطات"),
      ...((d.compressors_r290 || {}).items || []).map((c) => el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, nz(c.model)), el("span", { class: "pill" }, nz(c.code))),
        specGrid(c, ["displacement_cm3", "capacity_lbp_w", "power_input_w", "current_at_rating_a", "rla_a", "lra_a", "run_cap_uf", "start_cap_uf", "motor", "winding_main_ohm", "winding_aux_ohm", "oil"]))),
      el("div", { class: "section-title" }, "الكنترولر والإعدادات"),
      ...((d.controller || {}).variants || []).map((x) => el("div", { class: "card" },
        el("div", { class: "tiny", style: "font-weight:700" }, x.name || ""),
        el("div", { class: "tiny", style: "margin-top:4px" }, "الأزرار: " + (x.buttons || []).join(" · ")),
        x.note_ar ? el("div", { class: "tiny", style: "margin-top:4px" }, x.note_ar) : null)),
      el("div", { class: "card" }, ...Object.entries((d.controller || {}).display_and_buttons_ar || {}).map(([k, val]) => el("div", { style: "padding:3px 0;border-bottom:1px solid #eef2f6" }, el("div", { class: "tiny", style: "font-weight:700" }, k), el("div", { class: "tiny" }, val)))),
      el("div", { class: "section-title" }, "أكواد الأعطال (" + arNum(((d.controller || {}).error_codes || []).length) + ")"),
      ...((d.controller || {}).error_codes || []).map((e) => el("div", { class: "card" },
        el("div", { class: "row between" }, el("h3", {}, nz(e.code)), el("span", { class: "pill" }, "كود")),
        el("div", { class: "tiny" }, nz(e.meaning_ar)), el("div", { class: "tiny", style: "margin-top:4px;color:#5c6b7a" }, nz(e.check_ar)))),
      el("div", { class: "section-title" }, "الأعطال (" + arNum((d.common_faults || []).length) + ")"),
      ...(d.common_faults || []).map((f) => el("div", { class: "card" },
        el("h3", {}, nz(f.title_ar)),
        el("div", { class: "tiny", style: "margin-top:4px;font-weight:700" }, "الأعراض"),
        ...(f.symptoms_ar || []).map((s) => el("div", { class: "tiny" }, "• " + s)),
        el("div", { class: "tiny", style: "margin-top:6px;font-weight:700" }, "الأسباب بالترتيب"),
        ...(f.causes_ordered_ar || []).map((s) => el("div", { class: "tiny" }, "• " + s)))),
      el("div", { class: "section-title" }, "الكهرباء والغاز"),
      el("div", { class: "card" }, specGrid(d.electrical || {}, ["supply_ar", "fuse_a", "protective_device_ar", "cables_ar", "lighting_ar", "controller_wiring_ar", "refrigerant_ar", "compressor_currents_ar"])),
      (d.not_found || []).length ? el("div", { class: "section-title" }, "غير موجود / غير مؤكد") : null,
      ...(d.not_found || []).map((n) => el("div", { class: "card", style: "background:#FFF6E5" }, el("div", { class: "tiny" }, n))),
      el("div", { class: "section-title" }, "المصادر (" + arNum((d.sources || []).length) + ")"),
      ...(d.sources || []).map((s) => el("div", { class: "card" },
        el("div", { class: "tiny", style: "font-weight:700" }, s.title || ""),
        s.url ? el("div", { class: "tiny" }, el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.url)) : null)),
      el("div", { class: "tiny", style: "margin-top:12px" }, "null = غير مؤكد أو غير موجود في مصدر موثوق — لم يتم تخمين أي رقم.")
    );
  };
  draw();
  return page;
}
