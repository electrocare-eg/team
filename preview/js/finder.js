/* بحث واحد في كل حاجة — كود عطل · موديل · ماركة · جهاز · عَرَض.
   بيقرا من: فهرس الأكواد · جداول الأعراض · خريطة أسماء الأجهزة · فهرس الموديلات.
   كل نتيجة بتودّي على شاشتها، ومفيش أي نتيجة متألّفة: اللي مش في الملفات مش بيظهر. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=582";

const VER = "?v=582";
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
  "فريزرات العرض": "display_freezer"
};

let DATA = null;
const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const num = (n) => arNum(Number(n || 0));
const bdi = (t, st) => el("bdi", { dir: "auto", class: "bidi", style: st || null }, t);

async function load() {
  if (DATA) return DATA;
  const grab = (u) => fetch(u + VER, { cache: "default" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [kb, map, sym, mi, reg] = await Promise.all([
    grab("../seed/diag/kb_index.json"),
    grab("../seed/diag/device_name_map.json"),
    grab("../seed/diag/symptoms_guide.json"),
    grab("../seed/model_index.json"),
    grab("../seed/brand_registry.json")
  ]);
  DATA = { kb, map, sym, mi, reg };
  return DATA;
}

function prepare(d) {
  const vmap = new Map();
  for (const v of (d.map && d.map.variants) || []) vmap.set(v.name, v.canonical_id);
  const labels = new Map();
  for (const c of (d.map && d.map.canonical_devices) || []) labels.set(c.id, c.label_ar || c.id);

  const F = (d.kb && d.kb.fields) || [];
  const ci = {};
  F.forEach((f, i) => { ci[f] = i; });

  const codes = [];
  const brandCount = new Map();
  for (const r of (d.kb && d.kb.codes) || []) {
    const raw = txt(r[ci.device]);
    const canon = vmap.get(raw) || raw;
    if (!canon || HIDDEN.has(canon)) continue;
    const brand = txt(r[ci.brand]);
    brandCount.set(brand, (brandCount.get(brand) || 0) + 1);
    codes.push({
      code: txt(r[ci.code]),
      meaning: txt(r[ci.meaning_ar]),
      brand,
      device: canon,
      deviceLabel: labels.get(canon) || raw
    });
  }

  const symptoms = [];
  for (const s of (d.sym && d.sym.devices) || []) {
    const lab = s.label_ar || s.id;
    const canon = vmap.get(lab) || SYM_FAMILY[lab] || "";
    for (const card of s.symptoms || []) {
      const t = txt(card.symptom_ar);
      if (!t) continue;
      symptoms.push({
        text: t,
        device: canon,
        deviceLabel: lab,
        symId: s.id,
        causes: (card.causes_ar || []).map(txt).filter(Boolean),
        checks: (card.checks_ar || []).map(txt).filter(Boolean)
      });
    }
  }

  const models = [];
  const miDevs = (d.mi && d.mi.devices) || {};
  for (const key of Object.keys(miDevs)) {
    const dev = miDevs[key] || {};
    const brands = dev.brands || {};
    for (const b of Object.keys(brands)) {
      for (const m of brands[b] || []) {
        const code = txt(m.code);
        if (!code) continue;
        models.push({ code, brand: txt(b), deviceLabel: txt(dev.label_ar) || key, attrs: m.attrs || {} });
      }
    }
  }

  const brandAr = new Map();
  for (const b of (d.reg && d.reg.brands) || []) {
    const en = txt(b.name_en).toUpperCase();
    if (!en) continue;
    const names = [b.name_ar, ...(b.aliases || [])].map(txt).filter(Boolean);
    for (const n of names) brandAr.set(n, en);
  }

  const brandUpper = new Map();
  for (const b of brandCount.keys()) brandUpper.set(b.toUpperCase(), b);

  return { codes, symptoms, models, brandCount, labels, brandAr, brandUpper };
}

function group(title, count, nodes) {
  const box = el("div", { style: "margin-bottom:12px" });
  const head = el("div", { class: "t-section" }, bdi(title + " (" + num(count) + ")"));
  box.appendChild(head);
  for (const n of nodes) box.appendChild(n);
  return box;
}

function row(mainText, subText, onclick, pillText) {
  const top = el("div", { class: "row between", style: "gap:8px;align-items:flex-start" },
    bdi(mainText, "font-weight:600"),
    pillText ? el("span", { class: "pill q-man" }, bdi(pillText)) : null);
  const card = el("div", { class: "card tap", style: "padding:9px 12px;margin-bottom:5px", onclick: onclick }, top);
  if (subText) {
    const sub = el("div", { class: "t-meta", style: "color:var(--mut);margin-top:3px" }, bdi(subText));
    card.appendChild(sub);
  }
  return card;
}

function run(data, q) {
  const s = txt(q).toLowerCase();
  const out = { codes: [], models: [], brands: [], devices: [], symptoms: [] };
  if (!s) return out;

  const isCodeish = /[a-z0-9]/i.test(s);

  for (const c of data.codes) {
    if (c.code.toLowerCase() === s) { out.codes.unshift(c); continue; }
    if (c.code.toLowerCase().indexOf(s) === 0) { out.codes.push(c); continue; }
    if (c.meaning.indexOf(txt(q)) >= 0) { out.codes.push(c); }
    if (out.codes.length > 400) break;
  }
  if (isCodeish) {
    for (const m of data.models) {
      if (m.code.toLowerCase().indexOf(s) === 0) out.models.push(m);
      if (out.models.length > 300) break;
    }
  }
  for (const b of data.brandCount.keys()) {
    if (b.toLowerCase().indexOf(s) >= 0) { out.brands.push(b); continue; }
  }
  for (const [name, en] of data.brandAr.entries()) {
    if (name.indexOf(txt(q)) < 0) continue;
    const real = data.brandUpper.get(en);
    if (real && out.brands.indexOf(real) < 0) out.brands.push(real);
  }
  for (const [id, label] of data.labels.entries()) {
    if (HIDDEN.has(id)) continue;
    if (label.indexOf(txt(q)) >= 0) out.devices.push({ id, label });
  }
  for (const sym of data.symptoms) {
    if (sym.text.indexOf(txt(q)) >= 0 || sym.causes.some((c) => c.indexOf(txt(q)) >= 0)) out.symptoms.push(sym);
  }
  return out;
}

function draw(container, data, q) {
  const r = run(data, q);
  const nodes = [];
  if (!txt(q)) {
    nodes.push(emptyState("اكتب كود عطل أو موديل أو ماركة أو جهاز أو عَرَض."));
    container.replaceChildren.apply(container, nodes);
    return;
  }
  const total = r.codes.length + r.models.length + r.brands.length + r.devices.length + r.symptoms.length;
  if (!total) {
    nodes.push(emptyState("مفيش نتيجة للبحث ده."));
    container.replaceChildren.apply(container, nodes);
    return;
  }

  if (r.devices.length) {
    const rows = r.devices.slice(0, 10).map((d) => row(d.label, "بطاقة الجهاز", () => { location.hash = "#/dev/" + encodeURIComponent(d.id); }, "جهاز"));
    nodes.push(group("أجهزة", r.devices.length, rows));
  }
  if (r.brands.length) {
    const rows = r.brands.slice(0, 10).map((b) => row(b, num(data.brandCount.get(b)) + " كود", () => { location.hash = "#/brands/" + encodeURIComponent(b); }, "ماركة"));
    nodes.push(group("ماركات", r.brands.length, rows));
  }
  if (r.codes.length) {
    const rows = r.codes.slice(0, 25).map((c) => row(c.code + " — " + (c.meaning || "غير مسجل"),
      c.brand + " · " + c.deviceLabel,
      () => { location.hash = "#/faults/" + encodeURIComponent(c.device) + "/" + encodeURIComponent(c.brand); },
      "كود"));
    nodes.push(group("أكواد أعطال", r.codes.length, rows));
  }
  if (r.models.length) {
    const rows = r.models.slice(0, 20).map((m) => row(m.code, [m.brand, m.deviceLabel, txt(m.attrs && m.attrs.capacity_raw)].filter(Boolean).join(" · "),
      () => { location.hash = "#/model/" + encodeURIComponent(m.brand); }, "موديل"));
    nodes.push(group("موديلات", r.models.length, rows));
  }
  if (r.symptoms.length) {
    const rows = r.symptoms.slice(0, 20).map((s) => row(s.text, s.deviceLabel + (s.causes.length ? " · " + num(s.causes.length) + " سبب" : ""),
      () => { location.hash = "#/sym/" + encodeURIComponent(s.symId); }, "عَرَض"));
    nodes.push(group("أعراض", r.symptoms.length, rows));
  }
  container.replaceChildren.apply(container, nodes);
}

export async function renderFinder(query) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d.kb) return el("div", { class: "page" }, appbar("بحث شامل", null, { hideBack: true, account: true }), emptyState("ملفات البحث مش محمّلة."));
  const data = prepare(d);

  const out = el("div", {});
  const start = txt(decodeURIComponent(query || ""));
  const input = el("input", { type: "search", placeholder: "كود · موديل · ماركة · جهاز · عَرَض", value: start, style: "margin-bottom:10px" });
  input.addEventListener("input", (e) => { draw(out, data, e.target.value); });

  const nodes = [];
  nodes.push(el("h2", { class: "title", style: "margin-bottom:4px" }, "بحث شامل"));
  nodes.push(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:8px" },
    bdi(num(data.codes.length) + " كود · " + num(data.models.length) + " موديل · " + num(data.brandCount.size) + " ماركة · " + num(data.symptoms.length) + " عَرَض")));
  nodes.push(input);
  nodes.push(out);
  page.replaceChildren.apply(page, nodes);
  draw(out, data, start);
  return page;
}
