/* قواعد التشخيص كخطوات — من العَرَض لحد آخر خطوة فحص، خطوة واحدة في الشاشة.
   المحتوى كله من جداول الأعراض (symptoms_guide.json): نفس الأسباب ونفس خطوات الفحص بالترتيب.
   مفيش أي خطوة أو سبب بيتألف هنا. */
import { el, arNum, loadingState, emptyState, appbar } from "./ui.js?v=585";

let DATA = null;
const txt = (v) => String(v == null ? "" : v).replace(/\s+/g, " ").trim();
const num = (n) => arNum(Number(n || 0));
const bdi = (t, st) => el("bdi", { dir: "auto", class: "bidi", style: st || null }, t);

async function load() {
  if (DATA) return DATA;
  const r = await fetch("../seed/diag/symptoms_guide.json?v=585").catch(() => null);
  DATA = r && r.ok ? await r.json() : null;
  return DATA;
}

function findSymptom(d, deviceId, idx) {
  const devices = (d && d.devices) || [];
  let dev = null;
  for (const x of devices) { if (txt(x.id) === txt(deviceId)) { dev = x; break; } }
  if (!dev) return null;
  const list = (dev.symptoms || []).filter((s) => txt(s.symptom_ar));
  const s = list[Number(idx)];
  if (!s) return null;
  return {
    device: dev,
    symptom: txt(s.symptom_ar),
    causes: (s.causes_ar || []).map(txt).filter(Boolean),
    checks: (s.checks_ar || []).map(txt).filter(Boolean)
  };
}

function causeFor(step, i) {
  if (!step.causes.length) return "";
  return step.causes[i] || (step.causes.length === 1 ? step.causes[0] : "");
}

export async function renderRule(deviceId, symptomIndex, stepIndex) {
  const page = el("div", { class: "page" }, loadingState());
  const d = await load();
  if (!d) return el("div", { class: "page" }, emptyState("جداول الأعراض مش محمّلة."));
  const devId = decodeURIComponent(deviceId || "");
  const si = Number(symptomIndex || 0);
  const st = Number(stepIndex || 0);
  const devices = (d.devices || []);
  let dev = null;
  for (const x of devices) { if (txt(x.id) === txt(devId)) { dev = x; break; } }
  if (!dev) {
    return el("div", { class: "page" },
      appbar("خطوات الفحص", null, { hideAccount: true }),
      emptyState("الجهاز ده مش موجود في جداول الأعراض."),
      el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/sym"; } }, "→ جداول الأعراض"));
  }
  const list = (dev.symptoms || []).filter((s) => txt(s.symptom_ar));
  const symptom = list[si];
  if (!symptom) {
    return el("div", { class: "page" },
      appbar("خطوات الفحص", null, { hideAccount: true }),
      emptyState("العَرَض ده مش موجود."),
      el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/sym/" + encodeURIComponent(devId); } }, "→ جدول " + txt(dev.label_ar || dev.id)));
  }

  const title = txt(symptom.symptom_ar);
  const causes = (symptom.causes_ar || []).map(txt).filter(Boolean);
  const checks = (symptom.checks_ar || []).map(txt).filter(Boolean);

  const nodes = [];
  nodes.push(el("button", { class: "back", onclick: () => { location.hash = "#/sym/" + encodeURIComponent(devId); } }, "→ " + txt(dev.label_ar || dev.id)));
  nodes.push(el("h2", { class: "title", style: "margin:10px 0 4px;font-size:16px" }, bdi(title)));
  nodes.push(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:10px" },
    bdi(num(causes.length) + " سبب محتمل · " + num(checks.length) + " خطوة فحص")));

  /* شريط تقدّم */
  const pct = checks.length ? Math.round(((Math.min(st, checks.length - 1) + 1) / checks.length) * 100) : 0;
  const bar = el("div", { style: "height:6px;background:var(--line);border-radius:4px;overflow:hidden;margin-bottom:12px" },
    el("div", { style: "height:100%;width:" + pct + "%;background:#0c6b5e" }));
  nodes.push(bar);

  if (!checks.length) {
    nodes.push(el("div", { class: "card", style: "padding:12px" }, bdi("مفيش خطوات فحص مسجلة للعَرَض ده لسه.")));
    if (causes.length) {
      const box = el("div", { class: "card", style: "padding:12px;margin-top:8px" });
      box.appendChild(el("div", { style: "font-weight:700;margin-bottom:6px" }, bdi("الأسباب المحتملة")));
      for (const c of causes) box.appendChild(el("div", { class: "t-meta", style: "padding:4px 0" }, bdi("• " + c)));
      nodes.push(box);
    }
    page.replaceChildren.apply(page, nodes);
    return page;
  }

  /* الخطوة الحالية */
  nodes.push(el("div", { class: "t-section" }, bdi("خطوة " + num(Math.min(st, checks.length - 1) + 1) + " من " + num(checks.length))));
  const stepCard = el("div", { class: "card", style: "padding:14px;margin-bottom:10px" },
    el("div", { style: "font-size:15px;line-height:1.8;font-weight:600" }, bdi(checks[Math.min(st, checks.length - 1)])));
  nodes.push(stepCard);

  const c = causeFor({ causes }, Math.min(st, checks.length - 1));
  if (c) {
    const causeCard = el("div", { class: "card", style: "padding:10px 12px;margin-bottom:10px" });
    causeCard.appendChild(el("div", { class: "t-meta", style: "color:var(--mut);margin-bottom:3px" }, bdi("السبب المحتمل المرتبط بالخطوة")));
    causeCard.appendChild(el("div", {}, bdi(c)));
    nodes.push(causeCard);
  }

  /* أزرار التنقّل */
  const nav = el("div", { class: "row", style: "gap:8px;margin-top:4px" });
  const base = "#/rule/" + encodeURIComponent(devId) + "/" + si + "/";
  if (st > 0) nav.appendChild(el("button", { class: "btn ghost", style: "flex:1", onclick: () => { location.hash = base + (st - 1); } }, "→ خطوة قبل"));
  if (st + 1 < checks.length) {
    nav.appendChild(el("button", { class: "btn primary", style: "flex:1", onclick: () => { location.hash = base + (st + 1); } }, "العيب لسه موجود →"));
  } else {
    nav.appendChild(el("button", { class: "btn primary", style: "flex:1", onclick: () => { location.hash = base + checks.length; } }, "خلصت الفحص ✓"));
  }
  nodes.push(nav);

  /* نهاية الفحوصات */
  if (st >= checks.length) {
    nodes.push(el("div", { class: "t-section" }, "خلاص"));
    nodes.push(el("div", { class: "card", style: "padding:12px;margin-bottom:8px" }, bdi("خلصت كل خطوات الفحص للعَرَض ده. لو العيب لسه موجود، راجع الأسباب المحتملة تحت أو ابدأ من العَرَض اللي بعده.")));
  }

  /* كل الخطوات (مرجع سريع) */
  const all = el("div", { class: "card", style: "padding:12px;margin-top:8px" });
  all.appendChild(el("div", { style: "font-weight:700;margin-bottom:6px" }, bdi("كل خطوات الفحص")));
  checks.forEach((t, k) => {
    const active = k === Math.min(st, checks.length - 1) ? "font-weight:700" : "";
    all.appendChild(el("div", { class: "t-meta", style: "padding:4px 0;border-top:1px solid var(--line);" + active }, bdi(num(k + 1) + ". " + t)));
  });
  nodes.push(all);

  page.replaceChildren.apply(page, nodes);
  return page;
}
