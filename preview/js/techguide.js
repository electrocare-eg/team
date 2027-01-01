/* دليلك الفني — أرشيف ctecnhician: مقالات تيست مود (بصور محلية + وصف + OCR) وأقسام الموقع (نص كامل، صور lazy من المصدر).
   مفيش دمج بالعنوان: الدمج بالـurl، ومقال واحد مايتكررش. */
import { el, arNum, openSheet, loadingState, emptyState, appbar, skeletonList, arCount } from "./ui.js?v=prev36";
import { fixText, splitTitle } from "./textfix.js?v=prev36";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const [tm, ar] = await Promise.all([
    fetch("../seed/testmode.json?v=prev36").then((r) => r.json()).catch(() => ({ posts: [] })),
    fetch("../seed/archive_full.json?v=prev36").then((r) => r.json()).catch(() => ({ posts: [] })),
  ]);
  const byUrl = new Map();
  for (const p of (ar.posts || [])) byUrl.set(p.url, { ...p, kind: null, local: false });
  for (const p of (tm.posts || [])) {
    const prev = byUrl.get(p.url);
    byUrl.set(p.url, { ...(prev || {}), ...p, local: true, labels: (prev && prev.labels) || [] });
  }
  const posts = [...byUrl.values()];
  for (const p of posts) {
    p.images = (p.images || []).map((im) => (typeof im === "string" ? { u: im } : im));
  }
  DATA = { posts, source: "ctechnician.com — تيست مود وأرشيف الموقع، مستخرج ٣١ ديسمبر ٢٠٢٦" };
  return DATA;
}

let EXTRACT = null;
async function loadExtract() {
  if (EXTRACT) return EXTRACT;
  const [auto, manual] = await Promise.all([
    fetch("../seed/extract.json?v=prev36").then((r) => r.json()).catch(() => ({ images: {} })),
    fetch("../seed/extract_verified.json?v=prev36").then((r) => r.json()).catch(() => ({ images: {} })),
  ]);
  EXTRACT = { images: Object.assign({}, (auto && auto.images) || {}, (manual && manual.images) || {}) };
  return EXTRACT;
}
let AHT = null;
async function loadAht() {
  if (AHT) return AHT;
  const d = await fetch("../seed/display_freezer.json?v=prev36").then((r) => r.json()).catch(() => ({ families: [] }));
  const fams = (d.families || []).filter((f) => (f.models || []).length);
  AHT = { models: fams.reduce((n, f) => n + f.models.length, 0), families: fams.length };
  return AHT;
}
let EXTRA = null;
async function loadExtra() {
  if (EXTRA) return EXTRA;
  EXTRA = await fetch("../seed/library_extra.json?v=prev36").then((r) => r.json())
    .catch(() => ({ devices: {}, standalone: {}, counts: {} }));
  return EXTRA;
}
let TAX = null;
async function loadTax() {
  if (TAX) return TAX;
  TAX = await fetch("../seed/taxonomy.json?v=prev36").then((r) => r.json())
    .catch(() => ({ devices: [], standalone: [], unclassified: [], assign: [], totals: {} }));
  return TAX;
}

const KIND = { washing: "غسالة", fridge: "ثلاجة / فريزر" };
const DIAG_MAP = {
  "غسالة ملابس": "#/diag/s/front",
  "غسالة أطباق": "#/diag/s/dw",
  "تلاجة": "#/diag/s/home",
  "ديب فريزر": "#/diag/s/chest_freezer",
  "فريزر عرض": "#/diag/s/display",
  "بوتاجاز وفرن": "#/diag/s/cooker_gas",
  "سخان": "#/diag/s/wh_electric",
  "ميكروويف": "#/diag/s/mw",
  "مكنسة": "#/diag/s/vc",
  "مبرد مياه": "#/diag/s/wc",
  "شفاط": "#/diag/s/hd",
};
const nAr = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
const imgSrc = (im) => (im.f ? "./" + im.f : im.u);

function renderText(text) {
  const box = el("div", {});
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("##")) box.append(el("div", { class: "t-section", style: "margin-top:10px" }, fixText(line.replace(/^#+\s*/, ""))));
    else if (line.startsWith("#")) box.append(el("h3", {}, fixText(line.replace(/^#+\s*/, ""))));
    else box.append(el("div", { class: "muted", style: "margin-top:4px;line-height:1.7" }, fixText(line)));
  }
  return box;
}

function photo(im, i) {
  const box = el("div", { class: "card" });
  const holder = el("div", { style: "width:100%;min-height:120px;border-radius:12px;background:#eef2f6;display:flex;align-items:center;justify-content:center" },
    el("span", { class: "t-small", style: "color:#7e8ea1" }, "…"));
  const img = el("img", { src: imgSrc(im), alt: "", loading: im.u ? "lazy" : "eager",
    style: "width:100%;border-radius:12px;background:#eef2f6" });
  img.addEventListener("load", () => { holder.style.display = "none"; });
  img.addEventListener("error", () => { holder.replaceChildren(el("span", { class: "t-small", style: "color:#b13232;padding:8px" }, "الصورة مش راضية تتحمل")); });
  box.append(holder, img);
  const ex = (EXTRACT && EXTRACT.images) || {};
  const key = im.u || (im.f ? String(im.f).split("/").pop().replace(/\.[a-z]+$/i, "") : "");
  const e = ex[key];
  if (e && e.verified && (e.rows || e.fields || e.steps)) {
    const head = e.type === "fault_table" ? "أكواد الأعطال" : e.type === "data_plate" ? "بيانات اللوحة" : "خطوات الاختبار";
    box.append(el("div", { style: "margin-top:10px" },
      el("div", { class: "t-section", style: "margin:0 0 6px" }, head),
      ...(e.rows || []).slice(0, 40).map((r) => el("div", { style: "padding:6px 0;border-bottom:1px solid #eef2f6" },
        el("div", { class: "ds-row" },
          el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, r.code || "غير واضح"),
          el("span", { class: "t-meta", dir: "auto" }, r.fault_ar || "غير واضح")),
        r.check_points_ar ? el("div", { class: "t-meta", dir: "auto", style: "margin-top:3px" }, r.check_points_ar) : null)),
      ...(e.steps || []).map((st, si) => el("div", { class: "t-meta", style: "margin-top:4px;line-height:1.6" }, arNum(si + 1) + ". " + st)),
      ...(e.fields ? [el("div", { class: "t-meta", dir: "auto" }, Object.entries(e.fields).filter(([, v]) => v).map(([k, v]) => k + ": " + v).join(" · "))] : [])));
  }
  if (im.d) {
    box.append(el("div", { style: "margin-top:10px" },
      el("div", { class: "t-section", style: "margin:0 0 4px" }, im.d.title || "وصف القطعة"),
      ...[["النوع", im.d.type], ["عدد الأطراف", im.d.pins], ["ألوان الأسلاك", im.d.colors],
          ["ترتيب الأطراف", im.d.order], ["الكتابة الظاهرة", im.d.text], ["ملاحظة فنية", im.d.note]]
        .filter(([, v]) => v).map(([k, v]) => el("div", { class: "t-meta", dir: "auto", style: "margin-top:4px;line-height:1.6" },
          el("b", {}, k + ": "), v))));
  }
  return box;
}

export function openPost(p) {
  const tt = splitTitle(p.title || "");
  openSheet(tt.title || "مقال", [KIND[p.kind] || "", (p.brands || []).slice(0, 3).join(" · "), (p.images || []).length ? arCount((p.images || []).length, "img") : ""].filter(Boolean).join(" · "),
    () => {
      const seen = new Set();
      const imgs = (p.images || []).filter((im) => { const k = im.u || im.f; if (!k || seen.has(k)) return false; seen.add(k); return true; });
      let body = String(p.text || "");
      const firstLine = (body.split("\n").map((x) => x.trim()).filter(Boolean)[0] || "").replace(/^#+\s*/, "");
      if (firstLine && splitTitle(firstLine).title === tt.title) body = body.split("\n").slice(1).join("\n");
      return el("div", {},
        imgs.length ? el("div", {}, ...imgs.map((im, i) => photo(im, i))) : null,
        body.trim() ? el("div", { class: "ds-card", style: "margin-top:10px" }, renderText(body)) : null);
    });
}

export async function renderTechGuide(ME) {
  const page = el("div", { class: "page" }, skeletonList(6));
  const [d, tax, extra, , aht] = await Promise.all([load(), loadTax(), loadExtra(), loadExtract(), loadAht()]);
  const exOf = (dv, tp) => ((extra.devices || {})[dv] || {})[tp] || ((extra.standalone || {})[dv] || {})[tp] || [];
  const posts = d.posts || [];
  const byUrl = new Map(posts.map((p) => [p.url, p]));
  const HIDDEN_DEV = ["تكييف"];
  const devices = (tax.devices || []).filter((d) => !HIDDEN_DEV.includes(d.name));
  const standalone = tax.standalone || [];
  let dev = null, type = null, brand = "", limit = 60;

  const devAssign = (name) => (tax.assign || []).filter((a) => a.device === name);
  const visibleAssign = () => (tax.assign || []).filter((a) => !HIDDEN_DEV.includes(a.device));
  const typeNames = (name) => {
    const dv = [...devices, ...standalone].find((x) => x.name === name);
    const set = new Set(((dv && dv.types) || []).map((t) => t.name));
    for (const a of devAssign(name)) for (const t of (a.types || [])) set.add(t);
    for (const t of Object.keys((extra.devices || {})[name] || (extra.standalone || {})[name] || {})) set.add(t);
    return [...set];
  };
  const primary = (a) => ((a.types || [])[0] || "متنوع");
  const postsOf = (name, tp) => devAssign(name).filter((a) => !tp || primary(a) === tp).map((a) => byUrl.get(a.url)).filter(Boolean);
  const imgsOf = (list) => list.reduce((n, p) => n + (p.images || []).length, 0);
  const exOfAll = (name, tp) => (tp ? exOf(name, tp) : typeNames(name).flatMap((t) => exOf(name, t)));
  const ICON = '<svg viewBox="0 0 24 24"><path d="M4 5h16v11H4zM8 20h8M12 16v4"/></svg>';

  const artCard = (p, sub) => {
    const tt = splitTitle(p.title || "");
    return el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => openPost(p) },
      el("div", { class: "t-title" }, tt.title || "—"),
      el("div", { class: "t-meta" }, [tt.sub, sub].filter(Boolean).join(" · ")));
  };

  const devTile = (dv) => el("button", { class: "ds-card tap block dev-card", style: "width:100%", onclick: () => { dev = dv.name; type = null; limit = 60; draw(); } },
    el("span", { class: "dev-name" }, dv.name));

  const draw = () => {
    const head = dev ? appbar(dev, "#/techguide") : appbar("دليلك الفني", null, { hideBack: true });
    if (!dev) {
      page.replaceChildren(head,
        el("div", { class: "ds-grid", style: "margin-top:4px" }, ...devices.map(devTile)),
        standalone.length ? el("div", { class: "t-section" }, "أقسام عامة") : null,
        standalone.length ? el("div", { class: "ds-grid" }, ...standalone.map(devTile)) : null);
      return;
    }
    const names = [...new Set([...devAssign(dev).map(primary), ...Object.keys((extra.devices || {})[dev] || (extra.standalone || {})[dev] || {})])];
    const all = postsOf(dev);
    const list = postsOf(dev, type);
    const brands = [...new Set(list.flatMap((p) => p.brands || []))].sort();
    const shown = brand ? list.filter((p) => (p.brands || []).includes(brand)) : list;
    const shownAll = shown.slice(0, limit);
    const exItems = type ? exOf(dev, type) : exOfAll(dev, null).filter((i) => i.kind);
    const exCards = exItems.filter((i) => i.kind);
    const codeItems = exItems.filter((i) => !i.kind && i.code);
    const codesShown = codeItems.slice(0, limit);
    const tabCount = (t) => postsOf(dev, t).length;
    const tabLabel = (t) => (t === "غير مصنّف" ? "متنوع" : t);
    const chip = (label, n, on, fn) => el("button", { class: "chip" + (on ? " on" : ""), onclick: fn }, label, el("span", { class: "c" }, arNum(n)));

    let brandRow = null;
    if (brands.length > 1) {
      const bchip = (label, val, n) => el("button", { class: "chip" + (brand === val ? " on" : ""), onclick: () => { brand = val; draw(); } }, label, n == null ? null : el("span", { class: "c" }, arNum(n)));
      brandRow = el("div", { class: "chips brand-chips" },
        bchip("كل الماركات", "", null),
        ...brands.slice(0, 8).map((b) => bchip(b, b, list.filter((p) => (p.brands || []).includes(b)).length)));
    }

    page.replaceChildren(head,
      el("div", { class: "chips type-tabs" },
        chip("الكل", all.length, !type, () => { type = null; limit = 60; brand = ""; draw(); }),
        ...names.filter((n) => tabCount(n) > 0).map((n) => chip(tabLabel(n), tabCount(n), type === n, () => { type = n; limit = 60; brand = ""; draw(); }))),
      el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px", onclick: () => { location.hash = DIAG_MAP[dev] || "#/diag"; } },
        el("div", { class: "t-title" }, "شخّص"),
        el("div", { class: "t-meta" }, "أسباب ممكنة وخطوات فحص للعَرَض اللي قدامك")),
      el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px", onclick: () => { location.hash = "#/models/" + encodeURIComponent(dev); } },
        el("div", { class: "t-title" }, "موديلات " + dev),
        el("div", { class: "t-meta" }, "الكود والماركة والسعة — من فهرس الموديلات")),
      dev === "فريزر عرض" ? el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px", onclick: () => { location.hash = "#/aht"; } },
        el("div", { class: "t-title" }, "بيانات فريزر العرض AHT"),
        el("div", { class: "t-meta" }, arCount(aht.models, "dev") + " في " + arNum(aht.families) + " عائلات · الكومبريسورات وأعطال الكنترولر")) : null,
      exCards.length ? el("div", { class: "ds-grid", style: "margin-bottom:6px" }, ...exCards.map((i) => el("button", {
        class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { if (i.route) location.hash = i.route; },
      }, el("div", { class: "t-title" }, i.title || i.kind),
        el("div", { class: "t-meta" }, i.kind === "tree" ? "مسار تشخيص" : i.kind === "quiz" ? "بنك أسئلة" : i.kind === "guide" ? "دليل كامل" : "مرجع فني")))) : null,
      codeItems.length ? el("div", { class: "t-section" }, "أكواد الأعطال") : null,
      ...codesShown.map((c) => el("div", { class: "ds-card" },
        el("div", { class: "ds-row" },
          el("bdi", { dir: "ltr", class: "t-title", style: "font-weight:800" }, c.code || "—"),
          c.brand ? el("span", { class: "pill" }, c.brand) : null),
        el("div", { class: "t-meta", dir: "auto", style: "margin-top:3px" }, c.desc || "غير واضح"),
        c.action ? el("div", { class: "t-meta", dir: "auto", style: "margin-top:4px" }, String(c.action).slice(0, 220) + (String(c.action).length > 220 ? "…" : "")) : null)),
      codeItems.length > codesShown.length ? el("button", { class: "ds-card tap block", style: "width:100%;margin:6px 0;text-align:center", onclick: () => { limit += 60; draw(); } }, "اعرض المزيد (" + arNum(codeItems.length - codesShown.length) + " فاضل)") : null,
      brandRow,
      ...(shown.length ? shownAll.map((p) => artCard(p, [
        type ? "" : ((devAssign(dev).find((a) => a.url === p.url) || {}).types || []).map((x) => (x === "غير مصنّف" ? "متنوع" : x)).join(" · "),
        (p.brands || []).slice(0, 2).join(" · "),
        (p.images || []).length ? arCount((p.images || []).length, "img") : "",
      ].filter(Boolean).join(" · "))) : [emptyState("مفيش محتوى في النوع ده لسه.")]),
      shown.length > shownAll.length ? el("button", { class: "ds-card tap block", style: "width:100%;margin-top:8px;text-align:center", onclick: () => { limit += 60; draw(); } }, "اعرض المزيد (" + arNum(shown.length - shownAll.length) + " فاضل)") : null);
  };
  draw();
  return page;
}
