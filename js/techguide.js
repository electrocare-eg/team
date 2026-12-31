/* دليلك الفني — أرشيف ctecnhician: مقالات تيست مود (بصور محلية + وصف + OCR) وأقسام الموقع (نص كامل، صور lazy من المصدر).
   مفيش دمج بالعنوان: الدمج بالـurl، ومقال واحد مايتكررش. */
import { el, arNum, openSheet, loadingState, emptyState } from "./ui.js?v=143";

let DATA = null;
async function load() {
  if (DATA) return DATA;
  const [tm, ar] = await Promise.all([
    fetch("./seed/testmode.json?v=143").then((r) => r.json()).catch(() => ({ posts: [] })),
    fetch("./seed/archive_full.json?v=143").then((r) => r.json()).catch(() => ({ posts: [] })),
  ]);
  const byUrl = new Map();
  for (const p of (ar.posts || [])) byUrl.set(p.url, { ...p, kind: null, local: false });
  for (const p of (tm.posts || [])) {
    const prev = byUrl.get(p.url);
    byUrl.set(p.url, { ...(prev || {}), ...p, local: true, labels: (prev && prev.labels) || [] });
  } else if (e && !e.verified) {
    box.append(el("div", { class: "tiny", style: "color:#8a6d3b;margin-top:6px" }, "الجدول لسه مش متأكد منه — بيتقرا بالعين قبل ما يظهر."));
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
    fetch("./seed/extract.json?v=143").then((r) => r.json()).catch(() => ({ images: {} })),
    fetch("./seed/extract_verified.json?v=143").then((r) => r.json()).catch(() => ({ images: {} })),
  ]);
  EXTRACT = { images: Object.assign({}, (auto && auto.images) || {}, (manual && manual.images) || {}) };
  return EXTRACT;
}
let EXTRA = null;
async function loadExtra() {
  if (EXTRA) return EXTRA;
  EXTRA = await fetch("./seed/library_extra.json?v=143").then((r) => r.json())
    .catch(() => ({ devices: {}, standalone: {}, counts: {} }));
  return EXTRA;
}
let TAX = null;
async function loadTax() {
  if (TAX) return TAX;
  TAX = await fetch("./seed/taxonomy.json?v=143").then((r) => r.json())
    .catch(() => ({ devices: [], standalone: [], unclassified: [], assign: [], totals: {} }));
  return TAX;
}

const KIND = { washing: "غسالة", fridge: "ثلاجة / فريزر" };
const nAr = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").toLowerCase();
const imgSrc = (im) => (im.f ? "./" + im.f : im.u);

function renderText(text) {
  const box = el("div", {});
  for (const raw of String(text || "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("##")) box.append(el("div", { class: "section-title", style: "margin-top:10px" }, line.replace(/^#+\s*/, "")));
    else if (line.startsWith("#")) box.append(el("h3", {}, line.replace(/^#+\s*/, "")));
    else box.append(el("div", { class: "muted", style: "margin-top:4px;line-height:1.7" }, line));
  }
  return box;
}

function photo(im, i) {
  const box = el("div", { class: "card" });
  box.append(el("div", { class: "tiny", style: "font-weight:700;margin-bottom:6px" }, "صورة " + arNum(i + 1)));
  const holder = el("div", { style: "width:100%;min-height:120px;border-radius:10px;background:#eef2f6;display:flex;align-items:center;justify-content:center" },
    el("span", { class: "tiny", style: "color:#7e8ea1" }, "جاري تحميل الصورة…"));
  const img = el("img", { src: imgSrc(im), alt: "صورة " + (i + 1), loading: im.u ? "lazy" : "eager",
    style: "width:100%;border-radius:10px;background:#eef2f6" });
  img.addEventListener("load", () => { holder.style.display = "none"; });
  img.addEventListener("error", () => { holder.replaceChildren(el("span", { class: "tiny", style: "color:#b13232;padding:8px" }, "الصورة مش راضية تتحمل — افتح المقال الأصلي")); });
  box.append(holder, img);
  const ex = (EXTRACT && EXTRACT.images) || {};
  const key = im.u || (im.f ? String(im.f).split("/").pop().replace(/\.[a-z]+$/i, "") : "");
  const e = ex[key];
  if (e && e.verified && (e.rows || e.fields || e.steps)) {
    box.append(el("div", { style: "margin-top:8px" },
      el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, e.type === "fault_table" ? "جدول أكواد مستخرج" : e.type === "data_plate" ? "بيانات مستخرجة" : "محتوى مستخرج"),
      ...(e.rows || []).slice(0, 40).map((r) => el("div", { class: "row between", style: "padding:3px 0;border-bottom:1px solid #eef2f6" },
        el("bdi", { dir: "ltr", class: "tiny", style: "font-weight:700" }, r.code || "غير مقروء"),
        el("span", { class: "tiny", style: "text-align:left" }, r.fault_ar || "—"))),
      ...(e.steps || []).map((st, si) => el("div", { class: "tiny", style: "margin-top:3px" }, arNum(si + 1) + ". " + st)),
      ...(e.fields ? [el("div", { class: "tiny" }, Object.entries(e.fields).filter(([, v]) => v).map(([k, v]) => k + ": " + v).join(" · "))] : []),
      null));
  }
  if (im.d) {
    box.append(el("div", { style: "margin-top:8px" },
      el("div", { class: "row between" },
        el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, "وصف القطعة"),
        im.d.section ? el("span", { class: "pill" }, im.d.section) : null),
      el("div", { class: "tiny", style: "font-weight:700;margin-top:6px" }, im.d.title || ""),
      ...[["النوع", im.d.type], ["عدد الأطراف", im.d.pins], ["ألوان الأسلاك", im.d.colors],
          ["ترتيب الأطراف", im.d.order], ["الكتابة الظاهرة", im.d.text], ["ملاحظة فنية", im.d.note]]
        .filter(([, v]) => v).map(([k, v]) => el("div", { style: "margin-top:4px" },
          el("div", { class: "tiny", style: "color:#5c6b7a;font-weight:700" }, k),
          el("div", { class: "tiny", style: "line-height:1.6" }, v)))));
  } else if (im.ocr) {
    box.append(el("div", { style: "margin-top:8px" },
      el("div", { class: "tiny", style: "font-weight:700;color:#0f7a5a" }, "نص الصورة"),
      el("div", { class: "tiny", style: "white-space:pre-wrap;line-height:1.6;margin-top:4px" }, im.ocr)));
  }
  return box;
}

function openPost(p) {
  openSheet(p.title || "مقال", [KIND[p.kind] || "", (p.labels || []).join(" · "), (p.brands || []).join(" · ")].filter(Boolean).join(" · "), () => el("div", {},
    el("div", { class: "card" },
      el("div", { class: "tiny", style: "font-weight:700" }, p.title || ""),
      el("div", { class: "tiny", style: "margin-top:4px" }, [KIND[p.kind], p.published, p.universal ? "عام لكل الماركات" : ""].filter(Boolean).join(" · ")),
      (p.labels || []).length ? el("div", { class: "tiny" }, "الأقسام: " + p.labels.join(" · ")) : null,
      (p.brands || []).length ? el("div", { class: "tiny" }, "الماركات: " + p.brands.join(" · ")) : null,
      p.url ? el("div", { class: "tiny" }, el("a", { href: p.url, target: "_blank", rel: "noopener" }, "المقال الأصلي")) : null),
    el("div", { class: "card" }, renderText(p.text)),
    (p.image_only && !(p.images || []).some((im) => im.ocr))
      ? el("div", { class: "card", style: "background:#FFF6E5" },
          el("div", { class: "tiny", style: "font-weight:700" }, "📷 المحتوى في الصور"),
          el("div", { class: "tiny", style: "margin-top:4px" }, "المقال ده نصه قصير والمحتوى الحقيقي في الصور — النص المستخرج من الصور هيظهر تحت كل صورة أول ما يخلص."))
      : null,
    el("div", { class: "section-title" }, "صور المقال (" + arNum((p.images || []).length) + ")"),
    ...(p.images || []).map((im, i) => photo(im, i))
  ));
}

export async function renderTechGuide(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const [d, tax, extra] = await Promise.all([load(), loadTax(), loadExtra(), loadExtract()]);
  const exOf = (dv, tp) => ((extra.devices || {})[dv] || {})[tp] || ((extra.standalone || {})[dv] || {})[tp] || [];
  const exCount = (dv, tp) => exOf(dv, tp).reduce((n, i) => n + (Number(i.count) || 1), 0);
  const posts = d.posts || [];
  const byUrl = new Map(posts.map((p) => [p.url, p]));
  const assign = new Map((tax.assign || []).map((a) => [a.url, a]));
  const devices = tax.devices || [];
  const standalone = tax.standalone || [];
  const unclassified = tax.unclassified || [];
  const totals = tax.totals || {};
  let dev = null, type = null, q = "", brand = "", limit = 60;

  const devPosts = (name) => (tax.assign || []).filter((a) => a.device === name);
  const unclsPosts = () => (tax.assign || []).filter((a) => a.section === "unclassified");

  const card = (p, extra) => {
    const a = assign.get(p.url);
    return el("button", { class: "card tap block", style: "width:100%;text-align:right", onclick: () => openPost(p) },
      el("div", { class: "row between" },
        el("div", {}, el("h3", {}, p.title || "—"),
          el("div", { class: "tiny" }, [
            extra || (a ? a.device : ""),
            a ? (a.types || []).join(" · ") : "",
            (p.brands || []).slice(0, 2).join(" · "),
            arNum((p.images || []).length) + " صورة",
          ].filter(Boolean).join(" · "))),
        el("span", { class: "pill " + (p.image_only ? "warn" : "") },
          p.image_only ? "المحتوى في الصور" : ((a && a.types && a.types[0]) || KIND[p.kind] || "مقال"))));
  };

  const draw = () => {
    const crumbs = [el("button", { class: "chip" + (dev ? "" : " on"), onclick: () => { dev = null; type = null; q = ""; draw(); } }, "كل الأجهزة")];
    if (dev) crumbs.push(el("span", { class: "tiny" }, "‹"), el("button", { class: "chip" + (type ? "" : " on"), onclick: () => { type = null; draw(); } }, dev));
    if (type) crumbs.push(el("span", { class: "tiny" }, "‹"), el("button", { class: "chip on" }, type));

    const search = el("div", { class: "search" }, el("input", {
      placeholder: "بحث في كل المحتوى (نص، وصف صورة، نص مستخرج من الصور)", value: q,
      oninput: (e) => { q = e.target.value; draw(); },
    }));

    let body = [];
    const nq = nAr(q);

    if (nq) {
      const list = posts.filter((p) => nAr(p.title).includes(nq) || nAr(p.text).includes(nq) ||
        (p.images || []).some((im) => nAr(im.ocr).includes(nq) || (im.d && nAr(Object.values(im.d).join(" ")).includes(nq))));
      body = [
        el("div", { class: "tiny" }, arNum(list.length) + " نتيجة" + (list.length > 60 ? " — بيظهر أول ٦٠" : "")),
        ...(list.length ? list.slice(0, 60).map((p) => card(p)) : [emptyState("مفيش نتيجة بالبحث ده.")]),
      ];
    } else if (!dev) {
      body = [
        el("div", { class: "section-title" }, "الأجهزة"),
        el("div", { class: "grid2" }, ...devices.map((dv) => el("button", {
          class: "card tap block", style: "width:100%;text-align:right", onclick: () => { dev = dv.name; type = null; draw(); },
        }, el("div", { class: "row between" },
          el("h3", {}, dv.name),
          el("span", { class: "pill" + (dv.posts ? "" : " warn") }, arNum(dv.posts) + " مقال")),
          el("div", { class: "tiny" }, arNum(dv.images) + " صورة · " + arNum((dv.types || []).length) + " نوع محتوى")))),
        el("div", { class: "section-title" }, "أقسام مستقلة (بتخدم كل الأجهزة)"),
        el("div", { class: "grid2" }, ...standalone.map((dv) => el("button", {
          class: "card tap block", style: "width:100%;text-align:right", onclick: () => { dev = dv.name; type = null; draw(); },
        }, el("div", { class: "row between" }, el("h3", {}, dv.name),
          el("span", { class: "pill" }, arNum(dv.posts) + " مقال")),
          el("div", { class: "tiny" }, arNum(dv.images) + " صورة")))),
        unclassified.length ? el("button", {
          class: "card tap block", style: "width:100%;text-align:right;background:#FFF6E5", onclick: () => { dev = "__uncls"; type = null; draw(); },
        }, el("div", { class: "row between" }, el("h3", {}, "غير مصنّف"),
          el("span", { class: "pill warn" }, arNum(unclassified.length) + " مقال")),
          el("div", { class: "tiny" }, "مستني اسم من بلال")) : null,
      ];
    } else if (dev === "__uncls") {
      body = [el("div", { class: "tiny" }, arNum(unclassified.length) + " مقال من غير جهاز"),
        ...unclassified.map((u) => card(byUrl.get(u.url) || { url: u.url, title: u.title, images: [] }, "غير مصنّف"))];
    } else if (!type) {
      const dv = [...devices, ...standalone].find((x) => x.name === dev) || { types: [] };
      const exTypes = Object.keys((extra.devices || {})[dev] || (extra.standalone || {})[dev] || {});
      const typeList = [...(dv.types || [])];
      for (const t of exTypes) if (!typeList.some((x) => x.name === t)) typeList.push({ name: t, posts: 0, images: 0 });
      body = [
        el("div", { class: "section-title" }, "أنواع المحتوى في «" + dev + "»"),
        el("div", { class: "grid2" }, ...typeList.map((tp) => el("button", {
          class: "card tap block", style: "width:100%;text-align:right", onclick: () => { type = tp.name; limit = 60; draw(); },
        }, el("div", { class: "row between" }, el("h3", {}, tp.name), el("span", { class: "pill" }, arNum(tp.posts) + " مقال")),
          el("div", { class: "tiny" }, arNum(tp.images) + " صورة" + (exCount(dev, tp.name) ? " · +" + arNum(exCount(dev, tp.name)) + " من قواعد البيانات" : ""))))),
      ];
    } else {
      const list = devPosts(dev).filter((a) => (a.types || []).includes(type)).map((a) => byUrl.get(a.url)).filter(Boolean);
      const brands = [...new Set(list.flatMap((p) => p.brands || []))].sort();
      let shown = brand ? list.filter((p) => (p.brands || []).includes(brand)) : list;
      const shownAll = shown.slice(0, limit);
      const brandSel = el("select", {});
      brandSel.append(el("option", { value: "" }, "كل الماركات"));
      for (const b of brands) brandSel.append(el("option", { value: b }, b + " (" + arNum(list.filter((p) => (p.brands || []).includes(b)).length) + ")"));
      brandSel.value = brand;
      brandSel.addEventListener("change", (e) => { brand = e.target.value; draw(); });
      const exItems = exOf(dev, type);
      const exCards = exItems.filter((i) => i.kind).map((i) => el("button", {
        class: "card tap block", style: "width:100%;text-align:right", onclick: () => { if (i.route) location.hash = i.route; },
      }, el("div", { class: "row between" }, el("h3", {}, i.title || i.kind),
        el("span", { class: "pill" }, arNum(i.count || 1))),
        el("div", { class: "tiny" }, i.kind === "tree" ? "مسار تشخيص تفاعلي" : i.kind === "quiz" ? "بنك أسئلة" : i.kind === "guide" ? "دليل كامل" : "مرجع فني")));
      const codeItems = exItems.filter((i) => !i.kind && i.code);
      const codesShown = codeItems.slice(0, 40);
      body = [
        exCards.length ? el("div", { class: "section-title" }, "من قواعد البيانات") : null,
        ...exCards,
        codeItems.length ? el("div", { class: "section-title" }, "أكواد الأعطال (" + arNum(codeItems.length) + ")") : null,
        ...codesShown.map((c) => el("div", { class: "card" },
          el("div", { class: "row between" },
            el("h3", {}, c.code || "—"),
            el("span", { class: "pill" }, c.brand || "—")),
          el("div", { class: "tiny" }, c.desc || "غير واضح"),
          c.action ? el("div", { class: "tiny", style: "margin-top:4px;color:#5c6b7a" }, String(c.action).slice(0, 220) + (String(c.action).length > 220 ? "…" : "")) : null)),
        codeItems.length > codesShown.length ? el("div", { class: "tiny" }, "بيظهر " + arNum(codesShown.length) + " من " + arNum(codeItems.length) + " — استخدم البحث فوق") : null,
        brands.length ? el("div", { style: "margin:8px 0" }, brandSel) : null,
        el("div", { class: "tiny" }, arNum(shownAll.length) + " من " + arNum(shown.length) + " مقال"),
        ...(shown.length ? shownAll.map((p) => card(p, dev)) : [emptyState("مفيش محتوى في النوع ده لسه.")]),
        shown.length > shownAll.length ? el("button", { class: "card tap block", style: "width:100%;margin-top:8px", onclick: () => { limit += 60; draw(); } }, "اعرض المزيد (" + arNum(shown.length - shownAll.length) + " فاضل)") : null,
      ];
    }

    page.replaceChildren(
      el("button", { class: "back", onclick: () => location.hash = "#/dx" }, "→ رجوع للمكتبة"),
      el("h2", { class: "title" }, "دليلك الفني"),
      el("div", { class: "subtitle" }, arNum(totals.posts || posts.length) + " مقال · " + arNum(devices.length) + " جهاز · " + arNum(totals.images || 0) + " صورة — مرتب على محورين: الجهاز ونوع المحتوى"),
      search,
      el("div", { class: "chips" }, ...crumbs),
      ...body,
      el("div", { class: "tiny", style: "margin-top:12px" }, "المصدر: " + (d.source || "—"))
    );
  };
  draw();
  return page;
}
