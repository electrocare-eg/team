/* نواقص البيانات — قايمة حيّة بكل حاجة لسه ناقصة في التطبيق، من غير أي رقم متألّف.
   المصادر: فهرس الأكواد · جداول الأعراض · قاعدة البيانات الفنية · سجل الماركات.
   الشاشة بتقول «ناقص إيه» بالظبط، عشان كل خانة تتقفل بمصدرها. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=586";

let DATA = null;

async function load() {
  if (DATA) return DATA;
  const grab = (u) => fetch(u + "?v=586", { cache: "default" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const [kb, map, sym, tech, devIdx] = await Promise.all([
    grab("../seed/diag/kb_index.json"),
    grab("../seed/diag/device_name_map.json"),
    grab("../seed/diag/symptoms_guide.json"),
    grab("./app/index.json"),
    grab("../seed/devices/index.json"),
  ]);
  DATA = { kb, map, sym, tech, devIdx };
  return DATA;
}

const HIDDEN = new Set(["washer_both", "display_shared", "ac_inverter", "washer_inverter", "fridge_inverter", "thermostat", "شبكة Televis - أكواد الشبكة", "شبكة Televis - أكواد عامة"]);
const SYM_FAMILY = { "ثلاجة/ديب فريزر/فريزر رأسي/ميني بار": "fridge_freezer", "محضر طعام/خلاط يدوي": "chopper", "تلاجة": "fridge", "ثلاجة بفريزر رأسي": "fridge_vertical_freezer", "فريزر": "freezer", "غسالة بمجفف": "washer_dryer", "تلاجات العرض": "display_fridge", "فريزرات العرض": "display_freezer" };

function section(title, sub, rows, emptyText) {
  return el("div", { style: "margin-bottom:14px" },
    el("div", { class: "t-section" }, el("bdi", { dir: "auto", class: "bidi" }, title)),
    sub ? el("div", { class: "t-meta", style: "margin-bottom:6px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, sub)) : null,
    ...(rows.length ? rows : [emptyState(emptyText || "مفيش ناقص هنا")]));
}

export async function renderGaps() {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  const map = d.map;
  const vmap = new Map();
  for (const v of (map && map.variants) || []) vmap.set(v.name, v.canonical_id);
  const labels = new Map();
  for (const c of (map && map.canonical_devices) || []) labels.set(c.id, c.label_ar || c.id);

  const F = (d.kb && d.kb.fields) || [];
  const ci = {};
  F.forEach((f, i) => { ci[f] = i; });
  const codes = (d.kb && d.kb.codes) || [];
  const byDev = new Map();
  const brandDev = new Map();
  for (const r of codes) {
    const dev = String(r[ci.device] || "");
    const canon = vmap.get(dev) || dev;
    if (!canon || HIDDEN.has(canon)) continue;
    byDev.set(canon, (byDev.get(canon) || 0) + 1);
    const b = String(r[ci.brand] || "").trim();
    if (!brandDev.has(b)) brandDev.set(b, new Set());
    brandDev.get(b).add(canon);
  }
  const symCanon = new Set();
  const symDevices = (d.sym && d.sym.devices) || [];
  for (const s of symDevices) {
    const lab = s.label_ar || s.id;
    const c = vmap.get(lab) || SYM_FAMILY[lab];
    symCanon.add(c || "sym:" + s.id);
  }
  const noSym = [...byDev.entries()]
    .filter(([c]) => !symCanon.has(c))
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => el("div", { class: "card", style: "padding:10px 12px;margin-bottom:6px" },
      el("div", { class: "row between" },
        el("bdi", { dir: "auto", class: "bidi", style: "font-weight:600" }, labels.get(c) || c),
        el("span", { class: "pill q-none" }, el("bdi", { dir: "auto", class: "bidi" }, "ناقص: جداول أعراض"))),
      el("div", { class: "t-meta", style: "margin-top:3px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, arNum(n) + " كود موجود"))));

  const techBrands = new Set(((d.tech && d.tech.brands) || []).map((b) => String(b.brand || "").toUpperCase()));
  const codeBrands = [...brandDev.keys()].sort((a, b) => a.localeCompare(b, "ar"));
  const noTech = codeBrands.filter((b) => !techBrands.has(b.toUpperCase()));
  const noTechRows = noTech.map((b) => el("div", { class: "card", style: "padding:8px 12px;margin-bottom:5px" },
    el("div", { class: "row between" },
      el("bdi", { dir: "auto", class: "bidi", style: "font-weight:600" }, b),
      el("span", { class: "pill q-none" }, el("bdi", { dir: "auto", class: "bidi" }, "ناقص: قاعدة فنية"))),
    el("div", { class: "t-meta", style: "margin-top:3px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" },
      "عنده أكواد في " + arNum(brandDev.get(b).size) + " جهاز"))));

  const t = (d.tech && d.tech.totals) || {};
  const techRows = [
    ["موديلات مسجّلة", t.models_total],
    ["موديل بكود محدد", t.models_exact],
    ["موديل فيه مكوّن موثّق رسميًا", t.models_with_official],
    ["موديل استخراجه ناقص", t.models_incomplete_extraction],
    ["خانة مواصفات ناقصة", t.missing_slots],
    ["قيمة محتاجة تحقيق", t.needs_verification],
  ].map(([k, v]) => el("div", { class: "row between", style: "padding:7px 0;border-bottom:1px solid var(--line)" },
    el("bdi", { dir: "auto", class: "bidi" }, k),
    el("span", { style: "font-weight:600" }, el("bdi", { dir: "auto", class: "bidi" }, v == null ? "—" : arNum(v)))));

  page.replaceChildren(
    appbar("نواقص البيانات", null, { hideBack: true, account: true }),
    el("div", { class: "t-meta", style: "margin:4px 0 10px;color:var(--mut)" },
      el("bdi", { dir: "auto", class: "bidi" }, "كل خانة لسه ناقصة، ومصدرها اللي المفروض تكمّل منه")),
    section("أجهزة عندها أكواد ومن غير جداول أعراض", arNum(noSym.length) + " جهاز", noSym, "كل الأجهزة عندها جداول أعراض"),
    section("ماركات عندها أكواد ومن غير قاعدة فنية", arNum(noTech.length) + " ماركة", noTechRows, "كل الماركات عندها قاعدة فنية"),
    section("قاعدة البيانات الفنية — الناقص", "أرقام من ملف القاعدة نفسه", techRows));
  return page;
}
