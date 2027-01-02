/* الماركات — من أول الماركة: كل اللي عندنا لماركة واحدة في شاشة واحدة.
   أكوادها على كل جهاز · الأجهزة اللي ليها جداول أعراض · موديلاتها في القاعدة الفنية.
   كل رقم هنا محسوب من الملفات نفسها (فهرس الأكواد · جداول الأعراض · قاعدة البيانات الفنية).
   اللي مش موجود بيقول «مفيش» — مفيش رقم ولا ماركة متألّفة. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=588";

let DATA = null;

const HIDDEN = new Set(["washer_both", "display_shared", "ac_inverter", "washer_inverter", "fridge_inverter", "thermostat", "شبكة Televis - أكواد الشبكة", "شبكة Televis - أكواد عامة"]);
const SYM_FAMILY = {
  "ثلاجة/ديب فريزر/فريزر رأسي/ميني بار": "fridge_freezer",
  "محضر طعام/خلاط يدوي": "chopper",
  "تلاجة": "fridge",
  "ثلاجة بفريزر رأسي": "fridge_vertical_freezer",
  "فريزر": "freezer",
  "غسالة بمجفف": "washer_dryer",
  "تلاجات العرض": "display_fridge",
  "فريزرات العرض": "display_freezer"
};

const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();

async function load() {
  if (DATA) return DATA;
  const grab = (u) => fetch(u + "?v=588", { cache: "default" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [kb, map, sym, tech] = await Promise.all([
    grab("../seed/diag/kb_index.json"),
    grab("../seed/diag/device_name_map.json"),
    grab("../seed/diag/symptoms_guide.json"),
    grab("./app/index.json")
  ]);
  DATA = { kb, map, sym, tech };
  return DATA;
}

/* فهرس الماركات: من صفوف الأكواد نفسها */
function build(d) {
  const vmap = new Map();
  for (const v of (d.map && d.map.variants) || []) vmap.set(v.name, v.canonical_id);
  const labels = new Map();
  for (const c of (d.map && d.map.canonical_devices) || []) labels.set(c.id, c.label_ar || c.id);

  const symSet = new Set();
  for (const s of (d.sym && d.sym.devices) || []) {
    const lab = s.label_ar || s.id;
    const c = vmap.get(lab) || SYM_FAMILY[lab];
    if (c) symSet.add(c);
  }

  const F = (d.kb && d.kb.fields) || [];
  const ci = {};
  F.forEach((f, i) => { ci[f] = i; });
  const codes = (d.kb && d.kb.codes) || [];

  const brands = new Map();
  for (const r of codes) {
    const brand = txt(r[ci.brand]);
    if (!brand) continue;
    const raw = txt(r[ci.device]);
    const canon = vmap.get(raw) || raw;
    if (!canon || HIDDEN.has(canon)) continue;
    if (!brands.has(brand)) brands.set(brand, { brand, codes: 0, devices: new Map() });
    const b = brands.get(brand);
    b.codes += 1;
    b.devices.set(canon, (b.devices.get(canon) || 0) + 1);
  }

  const techByBrand = new Map();
  for (const b of (d.tech && d.tech.brands) || []) {
    techByBrand.set(txt(b.brand).toUpperCase(), {
      models: Number(b.models || 0),
      official: Number(b.models_with_official || 0),
      specs: Number(b.specs || 0)
    });
  }

  const out = [...brands.values()].map((b) => {
    const t = techByBrand.get(b.brand.toUpperCase()) || null;
    const devs = [...b.devices.entries()]
      .map(([id, n]) => ({ id, n, label: labels.get(id) || id, sym: symSet.has(id) }))
      .sort((x, y) => y.n - x.n);
    return { brand: b.brand, codes: b.codes, devs, tech: t, symDevs: devs.filter((x) => x.sym).length };
  }).sort((a, b) => b.codes - a.codes);

  const totals = {
    brands: out.length,
    codes: out.reduce((a, x) => a + x.codes, 0),
    techBrands: out.filter((x) => x.tech).length,
    models: out.reduce((a, x) => a + (x.tech ? x.tech.models : 0), 0)
  };
  return { brands: out, totals };
}

const pill = (t, cls) => el("span", { class: "pill " + (cls || "q-none") }, el("bdi", { dir: "auto", class: "bidi" }, t));
const num = (n) => arNum(n);

export async function renderBrands() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d.kb) return el("div", { class: "page" }, appbar("الماركات", null, { hideBack: true, account: true }), emptyState("فهرس الأكواد مش محمّل."));
  const { brands, totals } = build(d);

  const list = el("div", {});
  const draw = (q) => {
    const s = txt(q).toLowerCase();
    const rows = s ? brands.filter((b) => b.brand.toLowerCase().indexOf(s) >= 0 || b.devs.some((x) => x.label.indexOf(s) >= 0)) : brands;
    list.replaceChildren(...(rows.length ? rows.map((b) => el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: () => { location.hash = "#/brands/" + encodeURIComponent(b.brand); } },
      el("div", { class: "row between" },
        el("bdi", { dir: "auto", class: "bidi", style: "font-weight:700" }, b.brand),
        pill(num(b.codes) + " كود", "q-man")),
      el("div", { class: "row", style: "gap:6px;flex-wrap:wrap;margin-top:6px" },
        pill(num(b.devs.length) + " جهاز"),
        b.symDevs ? pill(num(b.symDevs) + " عليه جداول أعراض", "q-man") : pill("مفيش جداول أعراض"),
        b.tech ? pill(num(b.tech.models) + " موديل فني", "q-man") : pill("مفيش قاعدة فنية"))))
      : [emptyState("مفيش ماركة بالاسم ده")]));
  };

  const input = el("input", {
    type: "search", placeholder: "اكتب اسم الماركة أو الجهاز…", style: "margin-bottom:10px",
    oninput: (e) => draw(e.target.value)
  });

  draw("");
  page.replaceChildren(
    el("h2", { class: "title", style: "margin-bottom:4px" }, "الماركات"),
    el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
      el("bdi", { dir: "auto", class: "bidi" }, num(totals.brands) + " ماركة · " + num(totals.codes) + " كود · " + num(totals.techBrands) + " ماركة عندها قاعدة فنية (" + num(totals.models) + " موديل)")),
    input,
    list
  );
  return page;
}

export async function renderBrand(name) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  const want = txt(decodeURIComponent(name || ""));
  if (!d.kb) return el("div", { class: "page" }, appbar("ماركة", null, { hideAccount: true }), emptyState("فهرس الأكواد مش محمّل."));
  const { brands } = build(d);
  const b = brands.find((x) => x.brand === want) || brands.find((x) => x.brand.toLowerCase() === want.toLowerCase());
  if (!b) return el("div", { class: "page" },
    appbar("ماركة", null, { hideAccount: true }),
    emptyState("الماركة دي مش موجودة في فهرس الأكواد."),
    el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/brands"; } }, "→ كل الماركات"));

  const devRows = b.devs.map((x) => el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: () => { location.hash = "#/faults/" + encodeURIComponent(x.id) + "/" + encodeURIComponent(b.brand); } },
    el("div", { class: "row between" },
      el("bdi", { dir: "auto", class: "bidi", style: "font-weight:600" }, x.label),
      pill(num(x.n) + " كود", "q-man")),
    el("div", { class: "row", style: "gap:6px;margin-top:6px" },
      x.sym ? pill("فيه جدول أعراض", "q-man") : pill("مفيش جدول أعراض"))));

  const techBlock = b.tech
    ? el("div", { class: "card", style: "padding:10px 12px;margin-bottom:10px" },
      el("div", { class: "row between" },
        el("bdi", { dir: "auto", class: "bidi", style: "font-weight:600" }, "القاعدة الفنية"),
        pill(num(b.tech.models) + " موديل", "q-man")),
      el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" },
        el("bdi", { dir: "auto", class: "bidi" }, "منهم " + num(b.tech.official) + " فيهم مكوّن موثّق رسميًا · " + num(b.tech.specs) + " معلومة مسجّلة")),
      el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => { location.href = "tech.html#" + encodeURIComponent(b.brand); } }, "افتح موديلات " + b.brand))
    : el("div", { class: "card", style: "padding:10px 12px;margin-bottom:10px" },
      el("div", { style: "font-weight:600" }, "القاعدة الفنية"),
      el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" }, "مفيش قاعدة فنية لهذه الماركة لسه — عندنا أكوادها بس."));

  page.replaceChildren(
    el("button", { class: "back", onclick: () => { location.hash = "#/brands"; } }, "→ كل الماركات"),
    el("h2", { class: "title", style: "margin:10px 0 4px;direction:ltr;text-align:right;unicode-bidi:plaintext" }, b.brand),
    el("div", { class: "t-meta", style: "margin-bottom:10px;color:var(--mut)" },
      el("bdi", { dir: "auto", class: "bidi" }, num(b.codes) + " كود على " + num(b.devs.length) + " جهاز · " + num(b.symDevs) + " منهم فيه جدول أعراض")),
    techBlock,
    el("div", { class: "t-section" }, "الأجهزة"),
    ...devRows
  );
  return page;
}
