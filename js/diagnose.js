/* مساعد التشخيص — يقرا seed/diag/kb.json (المصدر الوحيد) وميعملش أي سبب من عنده.
   بندين: «عندي عَرَض» و«عندي كود». مفيش طريق مسدود. */
import { el, arNum, appbar, loadingState, emptyState, toast, openSheet } from "./ui.js?v=209";
import { db, collection, addDoc, serverTimestamp } from "./fb.js?v=209";

let K = null;
async function kb() {
  if (K) return K;
  K = await fetch("./seed/diag/kb.json?v=209", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
  return K;
}
const norm = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ًٌٍَُِّْ]/g, "").toLowerCase().trim();
const FREQ = { "شائع": 0, "متكرر": 1, "نادر": 2 };
const normCode = (c) => String(c || "").toUpperCase().replace(/\s|0X/g, "");

/* ---------- تعلّم من الشغل الحقيقي ---------- */
const LOG = "ec_diag_log";
const readLog = () => { try { return JSON.parse(localStorage.getItem(LOG) || "[]"); } catch (_) { return []; } };
function logCase(rec) {
  const all = readLog(); all.push({ ...rec, at: Date.now() });
  try { localStorage.setItem(LOG, JSON.stringify(all.slice(-500))); } catch (_) {}
  addDoc(collection(db, "settings"), { kind: "diagnosis_log", ...rec, createdAt: serverTimestamp() }).catch(() => {});
}
function stats(id) {
  const all = readLog();
  return { n: all.filter((r) => r.causeId === id).length, total: all.length };
}

/* ---------- شاشة البداية ---------- */
export async function renderDiagnose() {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const k = await kb();
  if (!k) return el("div", { class: "page" }, appbar("مساعد التشخيص", null, { hideBack: true, hideSearch: true }), emptyState("قاعدة التشخيص مش محمّلة — نزّل المكتبة."));
  const keys = Object.keys(k.diagnosis || {});
  page.replaceChildren(
    appbar("مساعد التشخيص", null, { hideBack: true, hideSearch: true }),
    el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;padding:20px", onclick: () => { location.hash = "#/diag/s"; } },
      el("div", { class: "t-title", style: "font-size:18px" }, "عندي عَرَض"),
      el("div", { class: "t-meta" }, "اختار العَرَض أو اكتبه بكلامك")),
    el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;padding:20px;margin-top:12px", onclick: () => { location.hash = "#/diag/c"; } },
      el("div", { class: "t-title", style: "font-size:18px" }, "عندي كود"),
      el("div", { class: "t-meta" }, "اكتب الكود اللي على شاشة الجهاز")),
    el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;padding:20px;margin-top:12px", onclick: () => { location.hash = "#/diag/l"; } },
      el("div", { class: "t-title", style: "font-size:18px" }, "عندي لمبة بترمش"),
      el("div", { class: "t-meta" }, "جهاز من غير شاشة — اختار شكل اللمبات")),
    el("div", { class: "t-section" }, "الأجهزة"),
    ...keys.map((key) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/s/" + key; } },
      el("div", { class: "t-title" }, k.diagnosis[key].device),
      el("div", { class: "t-meta" }, arNum((k.diagnosis[key].symptoms || []).length) + " عَرَض"))));
  return page;
}

/* ---------- اختيار الجهاز ثم العَرَض ---------- */
export async function renderDiagSymptoms(devKey) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const k = await kb();
  if (!k) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("قاعدة التشخيص مش محمّلة."));
  if (!devKey) {
    page.replaceChildren(appbar("مساعد التشخيص", "#/diag"),
      ...Object.keys(k.diagnosis).map((key) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/s/" + key; } },
        el("div", { class: "t-title" }, k.diagnosis[key].device),
        el("div", { class: "t-meta" }, arNum((k.diagnosis[key].symptoms || []).length) + " عَرَض"))));
    return page;
  }
  const dev = k.diagnosis[devKey];
  if (!dev) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("الجهاز مش موجود."));
  const box = el("div", {});
  const draw = (q) => {
    const all = dev.symptoms || [];
    let items = all;
    if (q && q.trim()) {
      const nq = norm(q);
      const toks = nq.split(/\s+/).filter((t) => t.length > 2);
      items = all.map((s) => {
        const hay = norm([s.symptom, s.symptom_colloquial, ...(s.aliases || [])].join(" "));
        let sc = 0;
        for (const t of toks) if (hay.includes(t)) sc += 2;
        if (hay.includes(nq)) sc += 5;
        return { s, sc };
      }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 3).map((x) => x.s);
    }
    const rows = items.length
      ? items.map((s) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/r/" + devKey + "/" + s.symptom_key; } },
          el("div", { class: "t-title" }, s.symptom_colloquial || s.symptom),
          el("div", { class: "t-meta" }, arNum((s.causes || []).length) + " سبب ممكن")))
      : [el("div", { class: "ds-card" },
          el("div", { class: "t-title" }, "مفيش عَرَض مطابق"),
          el("div", { class: "t-meta", style: "margin-top:6px" }, "هنجيبلك أسباب الجهاز العامة اللي بتتكرر في كل الأعطال."),
          el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => showGeneral(k, devKey) }, "اعرض الأسباب العامة"),
          el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => addSymptom(devKey, q) }, "أضف عَرَض جديد"))];
    box.replaceChildren(...rows);
  };
  const search = el("input", { placeholder: "اكتب العَرَض بكلامك (مثال: مش بتعصر)", oninput: (e) => draw(e.target.value) });
  page.replaceChildren(appbar(dev.device, "#/diag/s"), el("div", { class: "search" }, search),
    el("div", { class: "t-meta", style: "margin:-4px 0 12px" }, "اختار العَرَض اللي قدامك"), box);
  draw("");
  return page;
}

function showGeneral(k, devKey) {
  const gens = (k.general_causes || {})[devKey] || [];
  openSheet("أسباب عامة", (k.diagnosis[devKey] || {}).device || "", () => el("div", {},
    ...gens.map((c) => el("div", { class: "ds-card" },
      el("bdi", { dir: "auto", class: "t-title bidi", style: "display:block" }, c.cause),
      el("div", { class: "t-meta", style: "margin-top:6px" }, "اتأكد: " + (c.check || "—")),
      el("div", { class: "t-meta", style: "margin-top:4px" }, "القطعة: " + (c.part || "—"))))));
}

function addSymptom(devKey, text) {
  openSheet("عَرَض جديد", "هيتحفظ ويتراجع ويتضاف للقاعدة", (close) => {
    const inp = el("input", { value: text || "", placeholder: "اكتب العَرَض بكلامك" });
    const btn = el("button", { class: "btn primary block", style: "margin-top:12px" }, "احفظ العَرَض");
    btn.addEventListener("click", async () => {
      const v = inp.value.trim();
      if (!v) return;
      try { await addDoc(collection(db, "settings"), { kind: "symptom_candidate", device: devKey, text: v, status: "pending", createdAt: serverTimestamp() }); toast("اتحفظ"); close(); }
      catch (_) { toast("مقدرتش أحفظ دلوقتي", true); }
    });
    return el("div", {}, inp, btn);
  });
}

/* ---------- الأسئلة ثم النتيجة ---------- */
export async function renderDiagRun(devKey, symKey) {
  const k = await kb();
  const dev = k && k.diagnosis[devKey];
  const sym = dev && (dev.symptoms || []).find((s) => s.symptom_key === symKey);
  if (!sym) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("العَرَض مش موجود."));
  const page = el("div", { class: "page" });
  let qi = 0; const elim = new Set(), fav = new Set(), removed = new Set();
  const qs = (sym.questions || []).slice(0, 3);
  const pool = () => (sym.causes || []).filter((c) => !elim.has(c.id) && !removed.has(c.id));
  const sorted = () => pool().sort((a, b) => {
    const fa = fav.has(a.id) ? -1 : 0, fb = fav.has(b.id) ? -1 : 0;
    if (fa !== fb) return fa - fb;
    return (FREQ[a.frequency] ?? 3) - (FREQ[b.frequency] ?? 3);
  });
  const body = el("div", {});

  const finish = (c) => openSheet("تسجيل التشخيص", dev.device, (close) => {
    const part = el("input", { value: c.part || "", placeholder: "القطعة اللي اتغيرت" });
    const save = el("button", { class: "btn primary block", style: "margin-top:12px" }, "احفظ التشخيص");
    save.addEventListener("click", () => {
      logCase({ device: dev.device, symptom: sym.symptom, causeId: c.id, cause: c.cause, part: part.value.trim() });
      toast("اتحفظ"); close(); location.hash = "#/diag";
    });
    return el("div", {}, el("div", { class: "t-meta" }, "السبب: " + c.cause),
      el("div", { class: "field", style: "margin-top:12px" }, el("label", {}, "القطعة اللي اتغيرت"), part), save);
  });

  const render = () => {
    if (qi < qs.length) {
      const q = qs[qi];
      body.replaceChildren(
        el("div", { class: "t-meta" }, "سؤال " + arNum(qi + 1) + " من " + arNum(qs.length)),
        el("div", { class: "t-title", style: "font-size:19px;margin:10px 0 18px;line-height:1.55" }, q.question),
        ...(q.options || []).map((o) => el("button", { class: "btn ghost block", style: "margin-bottom:10px;text-align:right;padding:16px;font-size:16px", onclick: () => {
          (o.eliminates || []).forEach((id) => elim.add(id));
          (o.favors || []).forEach((id) => fav.add(id));
          qi++; render();
        } }, o.option)),
        el("button", { class: "btn block", style: "background:transparent;color:var(--mut)", onclick: () => { qi++; render(); } }, "تخطي السؤال"));
      return;
    }
    const list = sorted(); const top = list[0]; const rest = list.slice(1);
    const restBox = el("div", { hidden: true });
    restBox.replaceChildren(...rest.map((c) => {
      const st = stats(c.id);
      return el("div", { class: "ds-card" },
        el("bdi", { dir: "auto", class: "t-title bidi", style: "display:block" }, c.cause),
        el("div", { class: "t-meta", style: "margin-top:6px" }, "اتأكد: " + (c.check || "—")),
        el("div", { class: "t-meta", style: "margin-top:4px" }, "القطعة: " + (c.part || "—")),
        c.field_note ? el("div", { class: "t-meta", style: "margin-top:4px;color:#0c6b5e" }, "من الشغل الحقيقي: " + c.field_note) : null,
        c.note ? el("div", { class: "t-meta", style: "margin-top:4px;color:#9a6200" }, c.note) : null,
        st.n ? el("div", { class: "t-meta", style: "margin-top:4px" }, "طلع عندنا في " + arNum(st.n) + " من " + arNum(st.total) + " حالة") : null,
        el("div", { class: "row", style: "gap:8px;margin-top:10px" },
          el("button", { class: "btn sm primary", style: "flex:1", onclick: () => finish(c) }, "ده هو العطل"),
          el("button", { class: "btn sm ghost", style: "flex:1", onclick: () => { removed.add(c.id); render(); } }, "اتفحص وطلع سليم")));
    }));
    body.replaceChildren(
      sym.safety_alert ? el("div", { class: "ds-card", style: "background:#fdecec;border-right:4px solid #d64545" },
        el("div", { class: "t-title", style: "color:#b13232" }, "تنبيه سلامة"),
        el("div", { class: "t-meta", style: "margin-top:6px;color:#8f2222" }, sym.safety_alert)) : null,
      top ? el("div", { class: "ds-card", style: "padding:20px" },
        el("div", { class: "t-meta" }, "أرجح حاجة"),
        el("bdi", { dir: "auto", class: "t-title bidi", style: "font-size:19px;margin:6px 0 12px;line-height:1.55;display:block" }, top.cause),
        el("div", { class: "t-meta" }, "اتأكد: " + (top.check || "—")),
        el("div", { class: "t-meta", style: "margin-top:6px" }, "القطعة: " + (top.part || "—")),
        top.field_note ? el("div", { class: "t-meta", style: "margin-top:6px;color:#0c6b5e" }, "من الشغل الحقيقي: " + top.field_note) : null,
        top.note ? el("div", { class: "t-meta", style: "margin-top:6px;color:#9a6200" }, top.note) : null,
        el("div", { class: "row", style: "gap:8px;margin-top:14px" },
          el("button", { class: "btn primary", style: "flex:1", onclick: () => finish(top) }, "ده هو العطل"),
          el("button", { class: "btn ghost", style: "flex:1", onclick: () => { removed.add(top.id); render(); } }, "اتفحص وطلع سليم")),
        el("button", { class: "btn block", style: "background:transparent;color:var(--mut);margin-top:6px", onclick: () => { removed.add(top.id); render(); } }, "مش عارف — وريني اللي بعده")) : emptyState("كل الأسباب اتفحصت وطلعت سليمة — راجع الجهاز من الأول."),
      rest.length ? el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-top:12px", onclick: () => { removed.add(top.id); render(); } },
        el("div", { class: "t-meta" }, "أرجح حاجة تانية"),
        el("bdi", { dir: "auto", class: "t-title bidi", style: "margin-top:4px;display:block" }, rest[0].cause),
        el("div", { class: "t-meta", style: "margin-top:4px" }, "القطعة: " + (rest[0].part || "—"))) : null,
      rest.length ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-top:14px", onclick: () => { restBox.hidden = !restBox.hidden; } },
        el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "باقي الأسباب الممكنة (" + arNum(rest.length) + ")")),
        el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })) : null,
      restBox,
      el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-top:12px", onclick: () => showGeneral(k, devKey) },
        el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "أسباب عامة للجهاز")),
        el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })));
  };
  page.replaceChildren(appbar("التشخيص", "#/diag/s/" + devKey),
    el("div", { class: "t-title", style: "margin:-2px 0 14px;line-height:1.5" }, sym.symptom_colloquial || sym.symptom), body);
  render();
  return page;
}

/* ---------- عندي لمبة بترمش ---------- */
function bulbIcon(pattern, color) {
  const c = color === "red" ? "#d64545" : color === "green" ? "#1FA97A" : "#E08A00";
  const n = Number((String(pattern || "").match(/[0-9]+/) || [0])[0]) || 0;
  const dots = n > 0
    ? Array.from({ length: Math.min(n, 5) }).map((_, i) => `<circle cx="${18 + i * 13}" cy="46" r="3.4" fill="${c}" opacity=".9"/>`).join("")
    : `<rect x="16" y="43" width="40" height="6" rx="3" fill="${c}" opacity=".3"/>`;
  return `<svg viewBox="0 0 80 56" width="80" height="56"><circle cx="40" cy="24" r="15" fill="${c}" opacity=".18"/><circle cx="40" cy="24" r="10" fill="${c}"/>${dots}</svg>`;
}

export async function renderDiagLights(devKey) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const k = await kb();
  const all = Array.isArray(k && k.indicator_patterns) ? k.indicator_patterns : [];
  const byDev = new Map();
  for (const p of all) {
    const key = p.device_key || "other";
    if (!byDev.has(key)) byDev.set(key, []);
    byDev.get(key).push(p);
  }
  const devName = (k && k.diagnosis[devKey] && k.diagnosis[devKey].device) || devKey || "";

  if (!devKey) {
    const rows = [...byDev.entries()].map(([key, list]) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/l/" + key; } },
      el("div", { class: "t-title" }, ((k.diagnosis || {})[key] || {}).device || key),
      el("div", { class: "t-meta" }, arNum(list.length) + " نمط")));
    page.replaceChildren(appbar("عندي لمبة بترمش", "#/diag"),
      el("div", { class: "t-meta", style: "margin:-4px 0 12px" }, "اختار الجهاز"),
      ...rows,
      all.length ? null : el("div", { class: "ds-card", style: "margin-top:12px" },
        el("div", { class: "t-title" }, "أنماط اللمبات لسه بتتجهز"),
        el("div", { class: "t-meta", style: "margin-top:6px" }, "الشاشة جاهزة وهتتربط بالبيانات أول ما توصل.")));
    return page;
  }
  const list = byDev.get(devKey) || [];
  if (!list.length) {
    page.replaceChildren(appbar("عندي لمبة بترمش", "#/diag/l"),
      el("div", { class: "t-title", style: "margin:-2px 0 14px" }, devName),
      el("div", { class: "ds-card" },
        el("div", { class: "t-title" }, "الجهاز ده مالوش أنماط لمبات مسجلة"),
        el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => { location.hash = "#/diag/s/" + devKey; } }, "دوّر بالعَرَض")));
    return page;
  }
  const openPattern = (p) => openSheet(p.indicator || "نمط اللمبات", devName, () => el("div", {},
    el("div", { class: "t-title" }, p.meaning_ar || "—"),
    p.brand ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الماركة: " + p.brand) : null,
    p.check ? el("div", { class: "t-meta", style: "margin-top:6px" }, "اتأكد: " + p.check) : null,
    p.how_to_exit ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الخروج من الوضع: " + p.how_to_exit) : null,
    p.related_symptom_key ? el("button", { class: "btn primary block", style: "margin-top:14px", onclick: () => { location.hash = "#/diag/r/" + devKey + "/" + p.related_symptom_key; } }, "افتح الأسباب الممكنة") : null));
  page.replaceChildren(appbar("عندي لمبة بترمش", "#/diag/l"),
    el("div", { class: "t-title", style: "margin:-2px 0 6px" }, devName),
    el("div", { class: "t-meta", style: "margin-bottom:14px" }, "اختار الشكل اللي شبه اللي قدامك"),
    el("div", { class: "ds-grid" }, ...list.map((p) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:center;padding:16px", onclick: () => openPattern(p) },
      el("div", { html: bulbIcon(p.pattern, p.color) }),
      el("div", { class: "t-meta", style: "margin-top:8px" }, p.meaning_ar ? String(p.meaning_ar).slice(0, 60) : (p.indicator || ""))))));
  return page;
}

/* خريطة الأسباب بتتبني مرة واحدة لكل نسخة من الـkb — مش مع كل صف */
let CAUSE_MAP = null, CAUSE_MAP_FOR = null;
export function buildCauseMap(k) {
  const byId = new Map();
  for (const dev of Object.values((k && k.diagnosis) || {})) {
    for (const sym of (dev.symptoms || [])) for (const c of (sym.causes || [])) byId.set(c.id, c.cause);
  }
  for (const list of Object.values((k && k.general_causes) || {})) for (const c of (list || [])) byId.set(c.id, c.cause);
  return byId;
}
function causeMapFor(k) {
  if (CAUSE_MAP_FOR !== k) { CAUSE_MAP = buildCauseMap(k); CAUSE_MAP_FOR = k; }
  return CAUSE_MAP;
}
function causeNames(k, codeRow) {
  const ids = codeRow.causes || [];
  if (!ids.length) return [];
  const byId = causeMapFor(k);
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

/* فهرس الأكواد: ماركة+كود → صفوف، بيتبني مرة واحدة فالكتابة بتبقى بحث مباشر */
export function buildCodeIndex(codes) {
  const m = new Map();
  for (const c of codes || []) {
    const key = (c.brand || "") + "|" + normCode(c.code);
    const hit = m.get(key);
    if (hit) hit.push(c); else m.set(key, [c]);
  }
  return m;
}

/* ---------- عندي كود ---------- */
export async function renderDiagCode(brand, code) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const k = await kb();
  const codes = (k && k.error_codes) || [];
  const codeIndex = buildCodeIndex(codes);
  const brands = [...new Set(codes.map((c) => c.brand).filter(Boolean))].sort();
  const out = el("div", {});
  const brandSel = el("select", {}, el("option", { value: "" }, "اختار الماركة"), ...brands.map((b) => el("option", { value: b }, b)));
  const codeInput = el("input", { dir: "ltr", placeholder: "اكتب الكود (مثال: E15)", value: code || "" });
  if (brand && brands.includes(brand)) brandSel.value = brand;
  const run = () => {
    const q = normCode(codeInput.value);
    if (!q || !brandSel.value) { out.replaceChildren(); return; }
    const hits = codeIndex.get(brandSel.value + "|" + q) || [];
    if (!hits.length) {
      out.replaceChildren(el("div", { class: "ds-card" },
        el("div", { class: "t-title" }, "الكود ده مش متسجل لـ" + brandSel.value),
        el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => { location.hash = "#/diag/s"; } }, "دوّر بالعَرَض")));
      return;
    }
    out.replaceChildren(...hits.map((c) => el("div", { class: "ds-card", style: c.is_fault === false ? "background:#eef7f5" : "" },
      el("div", { class: "t-title", dir: "ltr", style: "text-align:right" }, c.code),
      el("div", { class: "t-meta", style: "margin-top:2px" }, el("bdi", { dir: "auto", class: "bidi" }, c.device || "غير واضح")),
      el("div", { class: "t-title", style: "margin-top:8px" }, c.meaning_ar || "غير واضح"),
      c.is_fault === false ? el("div", { class: "t-meta", style: "margin-top:6px;color:#0c6b5e" }, "ده مش عطل") : null,
      c.how_to_exit ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الخروج من الوضع: " + c.how_to_exit) : null,
      c.note ? el("div", { class: "t-meta", style: "margin-top:6px;color:#9a6200" }, c.note) : null,
      causeNames(k, c).length ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الأسباب المرتبطة: " + causeNames(k, c).join(" · ")) : null)));
  };
  codeInput.addEventListener("input", run);
  brandSel.addEventListener("change", run);
  page.replaceChildren(appbar("عندي كود", "#/diag"),
    el("div", { class: "field" }, el("label", {}, "الماركة"), brandSel),
    el("div", { class: "field" }, el("label", {}, "الكود"), codeInput), out);
  if (code) run();
  return page;
}
