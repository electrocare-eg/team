/* شجرة الأجهزة — كل كود هنا جاي من تصدير قاعدة المعرفة (export_handoff) ومصدره مذكور معاه.
   مفيش كود مخترع: اللي مش موجود في المصدر بيظهر «لسه مفيش بيانات». */
import { el, arNum, emptyState, loadingState, describeReadError } from "./ui.js?v=prev34";

const BASE = "./seed/devices/";
const VER = "?v=prev34";   // كسر كاش الـ404 القديم
let INDEX = null;
const cache = {};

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
async function brandData(slug) {
  if (cache[slug]) return cache[slug];
  cache[slug] = await getJson(BASE + "codes/" + slug + ".json");
  return cache[slug];
}

const card = (title, sub, href) => el("button", {
  class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px",
  onclick: () => { location.hash = href; }
},
  el("div", { class: "t-title", style: "font-size:14.5px;font-weight:600" }, el("bdi", { dir: "auto", class: "bidi" }, title)),
  sub ? el("div", { class: "t-meta", style: "margin-top:3px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, sub)) : null);

export async function renderDevices() {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const idx = await devicesIndex();
    const withData = idx.brands.filter((b) => b.codes > 0);
    const rows = withData.map((b) => card(b.brand, arNum(b.codes) + " كود · " + arNum(b.models.length) + " موديل", "#/devices/" + b.slug));
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, "الأجهزة"),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
        arNum(idx.source_rows) + " كود من قاعدة المعرفة · " + arNum(withData.length) + " ماركة"),
      ...(rows.length ? rows : [emptyState("لسه مفيش بيانات")]));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}

export async function renderDeviceBrand(slug) {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const d = await brandData(slug);
    const models = Object.entries(d.models).map(([m, items]) => ({ m, n: items.length }));
    models.sort((a, b) => b.n - a.n);
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, d.brand || "—"),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" }, arNum(models.length) + " موديل"),
      ...(models.length ? models.map((x) => card(x.m, arNum(x.n) + " كود", "#/devices/" + slug + "/" + encodeURIComponent(x.m))) : [emptyState("لسه مفيش بيانات")]));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}

export async function renderDeviceModel(slug, model) {
  const page = el("div", { class: "page" }, loadingState());
  try {
    const d = await brandData(slug);
    const items = (d.models && d.models[model]) || [];
    const blocks = items.map((it) => el("div", { class: "card" },
      el("div", { style: "font-weight:600;font-size:14px" }, el("bdi", { dir: "auto", class: "bidi" }, it.component_type || "غير واضح")),
      it.value ? el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" }, it.value)) : null,
      it.sentence ? el("div", { style: "margin-top:6px;font-size:12.5px" }, el("bdi", { dir: "auto", class: "bidi" }, it.sentence)) : null,
      el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" },
        (it.document ? el("bdi", { dir: "auto", class: "bidi" }, it.document) : "مصدر غير موثق")
        + (it.page ? " · صفحة " + it.page : "")),
      it.url ? el("a", { href: it.url, target: "_blank", rel: "noopener", style: "display:inline-block;margin-top:6px;font-size:12.5px" }, "فتح المصدر") : null));
    page.replaceChildren(
      el("div", { style: "height:40px" }),
      el("h2", { class: "title" }, el("bdi", { dir: "auto", class: "bidi" }, model || "—")),
      el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
        (d.brand || "") + " · " + arNum(items.length) + " كود"),
      ...(blocks.length ? blocks : [emptyState("لسه مفيش بيانات")]));
  } catch (e) {
    page.replaceChildren(emptyState(describeReadError(e).text));
  }
  return page;
}
