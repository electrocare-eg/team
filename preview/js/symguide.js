/* جداول الأعراض — للأجهزة اللي مالهاش تكويد (شفاط · بوتاجاز · مسطح غاز · مبرد هوا · كولر مياه · تليفزيون · غسالة حوضين).
   الشكل: العَرَض → الأسباب المحتملة → خطوات الفحص.
   المحتوى كله من seed/diag/symptoms_guide.json — مفيش أي عَرَض أو سبب متألّف هنا.
   أي جهاز لسه مفيش له صفوف بيقول «لسه مفيش بيانات» بدل ما يختفي أو يتخم. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=581";

let DATA = null;
let LOADED = false;

async function load() {
  if (LOADED) return DATA;
  LOADED = true;
  try {
    const r = await fetch("../seed/diag/symptoms_guide.json?v=581");
    DATA = r.ok ? await r.json() : null;
  } catch (e) {
    DATA = null;
  }
  return DATA;
}

const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const list = (v) => (Array.isArray(v) ? v.map(txt).filter(Boolean) : (txt(v) ? [txt(v)] : []));

/* العَرَض بيتعرض بس لو ليه عنوان مقروء — أي صف فاضي بيتشال */
const symptomsOf = (dev) => (Array.isArray(dev && dev.symptoms) ? dev.symptoms : [])
  .map((s) => ({
    title: txt(s.symptom_ar || s.symptom),
    causes: list(s.causes_ar || s.causes),
    checks: list(s.checks_ar || s.checks),
    note: txt(s.note_ar || s.note),
    source: txt(s.source_ar || s.source),
  }))
  .filter((s) => s.title);

const oneLine = (t, n = 70) => {
  const s = txt(t);
  if (s.length <= n) return s;
  const cut = s.lastIndexOf(" ", n);
  return s.slice(0, cut > 24 ? cut : n).trim() + "…";
};

function bullet(title, items, cls) {
  if (!items.length) return null;
  return el("div", { class: "cc-l" },
    el("div", { class: "cc-h" }, el("bdi", { dir: "auto", class: "bidi" }, title)),
    ...items.map((t, i) => el("div", { class: cls || "cc-s" },
      el("bdi", { dir: "auto", class: "bidi" }, (cls === "num" ? arNum(i + 1) + ". " : "• ") + t))));
}

function symptomCard(s) {
  const more = el("div", { class: "cc-more", hidden: true },
    bullet("الأسباب المحتملة", s.causes),
    bullet("خطوات الفحص", s.checks, "num"),
    (s.ruleHref && s.checks.length) ? el("button", { class: "btn primary block", style: "margin-top:8px", onclick: (ev) => { ev.stopPropagation(); location.hash = s.ruleHref; } }, "ابدأ الفحص خطوة بخطوة (" + arNum(s.checks.length) + ")") : null,
    s.note ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, s.note)) : null,
    null);
  const btn = el("span", { class: "cc-btn", role: "button" }, "تفاصيل");
  const toggle = () => { more.hidden = !more.hidden; btn.textContent = more.hidden ? "تفاصيل" : "إخفاء"; };
  const card = el("div", { class: "chat-card code-card tap", role: "button", tabindex: "0", onclick: toggle },
    el("div", { class: "cc-t", style: "font-weight:600" }, el("bdi", { dir: "auto", class: "bidi" }, oneLine(s.title, 90))),
    el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" },
      arNum(s.causes.length) + " سبب محتمل · " + arNum(s.checks.length) + " خطوة فحص")),
    btn, more);
  card.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); toggle(); } });
  return card;
}

export async function renderSymGuide(deviceArg) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const d = await load();
  const devices = (d && Array.isArray(d.devices) ? d.devices : [])
    .map((x) => ({ id: txt(x.id), label: txt(x.label_ar || x.label), symptoms: symptomsOf(x) }))
    .filter((x) => x.label);

  const raw = deviceArg ? decodeURIComponent(deviceArg) : "";
  const dev = raw ? devices.find((x) => x.id === raw || x.label === raw) : null;

  if (!dev) {
    const total = devices.reduce((a, x) => a + x.symptoms.length, 0);
    page.replaceChildren(
      appbar("جداول الأعراض", null, { hideBack: true, account: true }),
      el("div", { class: "tree-count", style: "margin:4px 0 10px" }, el("bdi", { dir: "auto", class: "bidi" },
        "العَرَض ← السبب المحتمل ← خطوات الفحص — لكل الأجهزة")),
      total === 0
        ? el("div", { class: "ds-card block", style: "text-align:center" },
            el("div", { class: "t-meta" }, el("bdi", { dir: "auto", class: "bidi" }, "القسم بيتجهّز — الجداول لسه بتتجمع ومش منشورة.")))
        : null,
      el("div", { class: "dev-grid" },
        ...devices.map((x) => el("button", { class: "dev-card tap", onclick: () => { location.hash = "#/sym/" + encodeURIComponent(x.id); } },
          el("span", { class: "dev-ic", html: '<svg viewBox="0 0 24 24"><path d="M4 6h16v12H4zM8 10h8M8 14h5"/></svg>' }),
          el("span", { class: "dev-t" }, el("bdi", { dir: "auto", class: "bidi" }, x.label)),
          el("span", { class: "dev-n" }, x.symptoms.length ? arNum(x.symptoms.length) + " عَرَض" : "لسه مفيش بيانات")))));
    return page;
  }

  const input = el("input", { class: "tree-search", placeholder: "اكتب العَرَض أو كلمة من السبب…", dir: "auto" });
  const listHost = el("div");
  const draw = () => {
    const q = txt(input.value).toLowerCase();
    const hit = dev.symptoms.filter((s) => !q
      || s.title.toLowerCase().includes(q)
      || s.causes.join(" ").toLowerCase().includes(q)
      || s.checks.join(" ").toLowerCase().includes(q));
    if (!hit.length) {
      listHost.replaceChildren(emptyState(q
        ? "مفيش عَرَض مطابق للبحث."
        : "لسه مفيش أعراض متسجلة للجهاز ده — بيتجمّع حالياً."));
      return;
    }
    listHost.replaceChildren(el("div", { class: "tree-count", style: "margin:4px 0 8px" },
      el("bdi", { dir: "auto", class: "bidi" }, arNum(hit.length) + " عَرَض")), ...hit.map((s) => symptomCard(Object.assign({ ruleHref: "#/rule/" + encodeURIComponent(dev.id) + "/" + dev.symptoms.indexOf(s) + "/0" }, s))));
  };
  input.addEventListener("input", draw);
  page.replaceChildren(
    appbar("جداول الأعراض", null, { hideBack: true, account: true }),
    el("button", { class: "back", onclick: () => { location.hash = "#/sym"; } }, "→ كل الأجهزة"),
    el("div", { class: "t-title", style: "margin:6px 0" }, el("bdi", { dir: "auto", class: "bidi" }, dev.label)),
    input, listHost);
  draw();
  return page;
}
