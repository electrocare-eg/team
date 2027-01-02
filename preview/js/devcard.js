/* بطاقة جهاز للفني — صفحة واحدة لكل نوع جهاز: أكواده · أعراضه · قاعدته الفنية · ماركاته.
   كل رقم محسوب من ملفات التطبيق نفسها (فهرس الأكواد · جداول الأعراض · قاعدة الأجهزة).
   اللي مش موجود بيقول «لسه مفيش» — مفيش أي قيمة أو ماركة متألّفة هنا. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=577";

const VER = "?v=577";
const HIDDEN = new Set(["washer_both", "display_shared", "ac_inverter", "washer_inverter", "fridge_inverter", "thermostat",
  "شبكة Televis - أكواد الشبكة", "شبكة Televis - أكواد عامة"]);
const SYM_FAMILY = {
  "ثلاجة/ديب فريزر/فريزر رأسي/ميني بار": "fridge_freezer",
  "محضر طعام/خلاط يدوي": "chopper",
  "تلاجة": "fridge",
  "ثلاجة بفريزر رأسي": "fridge_vertical_freezer",
  "فريزر": "freezer",
  "غسالة بمجفف": "washer_dryer",
  "تلاجات العرض": "display_fridge",
  "فرزرات العرض": "display_freezer",
  "فريزرات العرض": "display_freezer"
};
const TECH_CANON = { d1: "oven", d2: "fridge", d4: "dw", d5: "washer", d6: "dryer", d7: "microwave" };

let DATA = null;
const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const num = (n) => arNum(Number(n || 0));
const bdi = (t, st) => el("bdi", { dir: "auto", class: "bidi", style: st || null }, t);

async function load() {
  if (DATA) return DATA;
  const grab = (u) => fetch(u + VER, { cache: "default" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [kb, map, sym, dev] = await Promise.all([
    grab("../seed/diag/kb_index.json"),
    grab("../seed/diag/device_name_map.json"),
    grab("../seed/diag/symptoms_guide.json"),
    grab("../seed/devices/index.json")
  ]);
  DATA = { kb, map, sym, dev };
  return DATA;
}

function build(d) {
  const vmap = new Map();
  for (const v of (d.map && d.map.variants) || []) vmap.set(v.name, v.canonical_id);
  const labels = new Map();
  for (const c of (d.map && d.map.canonical_devices) || []) labels.set(c.id, c.label_ar || c.id);

  const F = (d.kb && d.kb.fields) || [];
  const ci = {};
  F.forEach((f, i) => { ci[f] = i; });
  const devices = new Map();
  const put = (id) => {
    if (!devices.has(id)) devices.set(id, { id, label: labels.get(id) || id, codes: 0, brands: new Map(), symId: null, symCards: 0, techItems: 0, techModels: 0, techBrands: [] });
    return devices.get(id);
  };

  for (const r of (d.kb && d.kb.codes) || []) {
    const raw = txt(r[ci.device]);
    const canon = vmap.get(raw) || raw;
    if (!canon || HIDDEN.has(canon)) continue;
    const dev = put(canon);
    dev.codes += 1;
    const b = txt(r[ci.brand]);
    dev.brands.set(b, (dev.brands.get(b) || 0) + 1);
  }

  for (const s of (d.sym && d.sym.devices) || []) {
    const lab = s.label_ar || s.id;
    const canon = vmap.get(lab) || SYM_FAMILY[lab];
    if (!canon) continue;
    const dev = put(canon);
    dev.symId = s.id;
    dev.symCards += (s.symptoms || []).filter((x) => txt(x.symptom_ar)).length;
  }

  for (const t of (d.dev && d.dev.devices) || []) {
    const canon = TECH_CANON[t.id];
    if (!canon) continue;
    const dev = put(canon);
    dev.techItems += Number(t.items || 0);
    dev.techModels += (t.brands || []).reduce((a, b) => a + Number(b.models || 0), 0);
    dev.techBrands = (t.brands || []).map((b) => ({ brand: b.brand, models: Number(b.models || 0) }));
  }

  return [...devices.values()].sort((a, b) => (b.codes - a.codes) || String(a.label).localeCompare(String(b.label), "ar"));
}

function stat(label, value) {
  const box = el("div", { class: "card", style: "padding:8px 10px;min-width:0;flex:1" },
    el("div", { style: "font-weight:700;font-size:15px" }, bdi(num(value))),
    el("div", { class: "t-meta", style: "color:var(--mut);font-size:11.5px;margin-top:2px" }, bdi(label)));
  return box;
}

export async function renderDevicesHub() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d.kb) return el("div", { class: "page" }, appbar("بطاقات الأجهزة", null, { hideBack: true, account: true }), emptyState("فهرس الأكواد مش محمّل."));
  const rows = build(d);
  const nodes = [];
  nodes.push(el("h2", { class: "title", style: "margin-bottom:4px" }, "بطاقات الأجهزة"));
  nodes.push(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:8px" },
    bdi(num(rows.length) + " جهاز · كل جهاز بأكواده وأعراضه وقاعدته الفنية في صفحة واحدة")));
  for (const r of rows) {
    const top = el("div", { class: "row between" }, bdi(r.label, "font-weight:700"),
      el("span", { class: "pill q-man" }, bdi(num(r.codes) + " كود")));
    const bits = [];
    if (r.symCards) bits.push(num(r.symCards) + " عَرَض");
    if (r.techModels) bits.push(num(r.techModels) + " موديل فني");
    const sub = el("div", { class: "t-meta", style: "color:var(--mut);margin-top:4px" }, bdi(bits.length ? bits.join(" · ") : "لسه مفيش جداول أعراض ولا قاعدة فنية"));
    nodes.push(el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: () => { location.hash = "#/dev/" + encodeURIComponent(r.id); } }, top, sub));
  }
  page.replaceChildren.apply(page, nodes);
  return page;
}

export async function renderDeviceCard(id) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d.kb) return el("div", { class: "page" }, emptyState("فهرس الأكواد مش محمّل."));
  const rows = build(d);
  const want = txt(decodeURIComponent(id || ""));
  let r = null;
  for (const x of rows) { if (x.id === want) { r = x; break; } }
  if (!r) {
    return el("div", { class: "page" },
      appbar("جهاز", null, { hideAccount: true }),
      emptyState("الجهاز ده مش موجود."),
      el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/dev"; } }, "→ كل الأجهزة"));
  }

  const nodes = [];
  nodes.push(el("button", { class: "back", onclick: () => { location.hash = "#/dev"; } }, "→ كل الأجهزة"));
  nodes.push(el("h2", { class: "title", style: "margin:10px 0 6px" }, r.label));
  const stats = el("div", { class: "row", style: "gap:6px;margin-bottom:10px" },
    stat("كود عطل", r.codes), stat("ماركة", r.brands.size), stat("عَرَض", r.symCards), stat("موديل فني", r.techModels));
  nodes.push(stats);

  /* الأكواد: ماركة ← عدد */
  nodes.push(el("div", { class: "t-section" }, "أكواد الأعطال"));
  if (r.brands.size) {
    const list = [...r.brands.entries()].sort((a, b) => b[1] - a[1]);
    const box = el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" });
    for (const [brand, n] of list) {
      const go = () => { location.hash = "#/faults/" + encodeURIComponent(r.id) + "/" + encodeURIComponent(brand); };
      box.appendChild(el("div", { class: "row between tap", style: "padding:6px 0;border-top:1px solid var(--line);gap:8px", onclick: go },
        bdi(brand, "font-weight:600"),
        el("span", { class: "pill q-man" }, bdi(num(n) + " كود"))));
    }
    nodes.push(box);
  } else {
    nodes.push(el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" }, bdi("مفيش أكواد مسجلة للجهاز ده لسه.")));
  }

  /* الأعراض */
  nodes.push(el("div", { class: "t-section" }, "جداول الأعراض"));
  if (r.symId) {
    nodes.push(el("div", { class: "card tap", style: "padding:10px 12px;margin-bottom:6px", onclick: () => { location.hash = "#/sym/" + encodeURIComponent(r.symId); } },
      el("div", { class: "row between" }, bdi("افتح جدول الأعراض", "font-weight:600"), el("span", { class: "pill q-man" }, bdi(num(r.symCards) + " عَرَض")))));
  } else {
    nodes.push(el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" }, bdi("مفيش جدول أعراض للجهاز ده لسه.")));
  }

  /* القاعدة الفنية */
  nodes.push(el("div", { class: "t-section" }, "القاعدة الفنية"));
  if (r.techModels) {
    const box = el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" });
    box.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:4px" },
      bdi(num(r.techModels) + " موديل · " + num(r.techItems) + " معلومة مسجلة")));
    for (const b of r.techBrands.slice(0, 12)) {
      const brandName = txt(b.brand);
      box.appendChild(el("div", { class: "row between tap", style: "padding:6px 0;border-top:1px solid var(--line);gap:8px", onclick: () => { location.hash = "#/model/" + encodeURIComponent(brandName); } },
        bdi(brandName, "font-weight:600"),
        el("span", { class: "pill q-man" }, bdi(num(b.models) + " موديل"))));
    }
    nodes.push(box);
  } else {
    nodes.push(el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" }, bdi("مفيش قاعدة فنية للجهاز ده لسه.")));
  }

  page.replaceChildren.apply(page, nodes);
  return page;
}
