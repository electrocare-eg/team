/* شجرة الأجهزة: جهاز ← ماركة ← موديل ← أكواد.
   كل بند جاي من مصدر مذكور معاه، ودرجة جودة المصدر ظاهرة في الواجهة
   (دليل خدمة صانع أقوى من دليل مستخدم، وأقوى من موقع فنيين، والمالكي غير الموثوق بتحذير). */
import { el, arNum, emptyState, loadingState, describeReadError } from "./ui.js?v=521";

const BASE = "../seed/devices/";
const VER = "?v=521";
let INDEX = null;
const files = {};

async function getJson(path) {
  const r = await fetch(path + VER, { cache: "default" });
  if (!r.ok) throw new Error("read");
  return await r.json();
}
export async function devicesIndex() {
  if (INDEX) return INDEX;
  INDEX = await getJson(BASE + "index.json");
  return INDEX;
}
async function brandFile(fn) {
  if (files[fn]) return files[fn];
  files[fn] = await getJson(BASE + "codes/" + fn);
  return files[fn];
}

const QUALITY = {
  manufacturer_service_manual: { label: "دليل خدمة صانع", cls: "q-svc" },
  manufacturer_manual: { label: "دليل مستخدم صانع", cls: "q-man" },
  technician_source: { label: "موقع فنيين", cls: "q-tech" },
  field_group: { label: "معرفة ميدانية غير موثقة", cls: "q-field" },
  documented: { label: "موثّق في المستند", cls: "q-man" },
  no_sentence: { label: "مرجع من غير نص", cls: "q-none" }
};
const qualityPill = (q) => {
  const m = QUALITY[q];
  if (!m) return el("span", { class: "pill q-none" }, "مصدر غير محدد");
  return el("span", { class: "pill " + m.cls }, m.label);
};
const itemCount = (d) => Number(d.items || d.codes || 0);
const slug = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "x";

const card = (title, sub, href) => el("button", {
  class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px",
  onclick: () => { location.hash = href; }
},
  el("div", { class: "t-title", style: "font-size:14.5px;font-weight:600" }, el("bdi", { dir: "auto", class: "bidi" }, title)),
  sub ? el("div", { class: "t-meta", style: "margin-top:3px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, sub)) : null);

const itemBlock = (it) => {
  const head = it.kind === "protocol" ? (it.title || "بروتوكول فحص")
    : it.kind === "measure" ? (it.component || "قياس مكوّن")
    : (it.code || it.component || "بند غير مسمّى");
  const rows = [];
  if (it.meaning) rows.push(it.meaning);
  if (it.value) rows.push("القيمة: " + it.value + (it.unit && !String(it.value).includes(it.unit) ? " " + it.unit : "") + (it.tolerance ? " ± " + it.tolerance : ""));
  if (it.method) rows.push(it.method);
  if (it.causes && it.causes.length) rows.push("الأسباب: " + it.causes.join(" · "));
  if (it.exit) rows.push("الخروج: " + it.exit);
  if (it.steps && it.steps.length) rows.push(...it.steps);
  if (it.note) rows.push(it.note);
  return el("div", { class: "card", style: "padding:12px" },
    el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
      el("div", { style: "font-weight:700;font-size:14px" }, el("bdi", { dir: "auto", class: "bidi" }, head)),
      qualityPill(it.quality)),
    ...rows.filter(Boolean).map((t) => el("div", { style: "margin-top:5px;font-size:12.8px" }, el("bdi", { dir: "auto", class: "bidi" }, String(t)))),
    it.source_name ? el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, it.source_name)) : null);
};

export async function renderDevices() {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const idx = await devicesIndex();
    const devices = (idx.devices || []).filter((d) => itemCount(d) > 0);
    const total = devices.reduce((s, d) => s + itemCount(d), 0);
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, "الأجهزة"),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
        arNum(total) + " كود وبروتوكول · " + arNum(devices.length) + " جهاز فيه بيانات"),
      ...devices.map((d) => card(d.device,
        arNum(itemCount(d)) + " بند · " + arNum(d.brands.length) + " ماركة · " + arNum(d.brands.reduce((s, b) => s + b.models, 0)) + " موديل",
        "#/devices/" + d.id)),
      el("div", { class: "t-meta", style: "margin-top:10px;color:var(--mut)" },
        "الأجهزة اللي مالهاش بيانات مش بتظهر هنا بكود ملفّق — بتظهر جوه شاشة المخزن والتشخيص كـ«لسه مفيش بيانات»."));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}

export async function renderDevice(devSlug) {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const idx = await devicesIndex();
    const d = (idx.devices || []).find((x) => x.id === devSlug);
    if (!d) { page.replaceChildren(emptyState("لسه مفيش بيانات للجهاز ده")); return page; }
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, d.device),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" }, arNum(itemCount(d)) + " بند · " + arNum(d.brands.length) + " ماركة"),
      ...d.brands.map((b) => card(b.brand, arNum(b.items || 0) + " بند · " + arNum(b.models) + " موديل",
        "#/devices/" + d.id + "/" + (b.file || "").replace(/\.json$/, ""))));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}

export async function renderDeviceBrand(devSlug, fileKey) {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const data = await brandFile(fileKey + ".json");
    const models = Object.entries(data.models || {});
    models.sort((a, b) => b[1].length - a[1].length);
    const blocks = models.map(([m, list]) => el("details", { class: "card", style: "padding:12px" },
      el("summary", { style: "cursor:pointer;font-weight:600;font-size:14px" },
        el("bdi", { dir: "auto", class: "bidi" }, m) + " · " + arNum(list.length) + " بند"),
      el("div", { style: "margin-top:8px" }, ...list.slice(0, 40).map(itemBlock),
        list.length > 40 ? el("div", { class: "t-meta", style: "margin-top:8px;color:var(--mut)" },
          "بيتعرض أول " + arNum(40) + " من " + arNum(list.length) + " — ضيّق البحث بالكود أو المكوّن.") : null)));
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, el("bdi", { dir: "auto", class: "bidi" }, data.brand || "—")),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
        (data.device || "") + " · " + arNum(models.length) + " موديل"),
      ...(blocks.length ? blocks : [emptyState("لسه مفيش بيانات")]));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}
