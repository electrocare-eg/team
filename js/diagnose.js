/* مساعد التشخيص — يقرا قاعدة المعرفة (seed/diag) وميعملش أي سبب من عنده.
   بندين: «عندي عَرَض» و«عندي كود». مفيش طريق مسدود. */
import { el, arNum, appbar, loadingState, emptyState, toast, openSheet } from "./ui.js?v=184";
import { db, collection, addDoc, serverTimestamp } from "./fb.js?v=184";

const FILES = {
  washers: ["./seed/diag/washers.json", "غسالات"],
  fridges: ["./seed/diag/fridges.json", "تلاجات"],
  cookers: ["./seed/diag/cookers.json", "بوتاجاز وأفران"],
  water_heaters: ["./seed/diag/water_heaters.json", "سخانات"],
};
const FAM_ORDER = ["washers", "fridges", "cookers", "water_heaters"];
const D = {};
let CODES = null;

async function loadFam(key) {
  if (D[key]) return D[key];
  D[key] = await fetch(FILES[key][0]).then((r) => r.json()).catch(() => null);
  return D[key];
}
async function loadCodes() {
  if (CODES) return CODES;
  CODES = await fetch("./seed/codes.json").then((r) => r.json()).catch(() => []);
  return CODES;
}
const norm = (s) => String(s || "").replace(/[أإآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/[ًٌٍَُِّْ]/g, "").toLowerCase().trim();
const freqRank = { "شائع": 0, "متكرر": 1, "نادر": 2 };

function devOf(fam, devKey) {
  const f = D[fam];
  return f && (f.devices || []).find((x) => x.device_key === devKey);
}

/* ---------------- history (تعلّم من الشغل الحقيقي) ---------------- */
const histKey = "ec_diag_log";
function readLog() {
  try { return JSON.parse(localStorage.getItem(histKey) || "[]"); } catch (_) { return []; }
}
function logCase(rec) {
  const all = readLog();
  all.push({ ...rec, at: Date.now() });
  try { localStorage.setItem(histKey, JSON.stringify(all.slice(-500))); } catch (_) {}
  addDoc(collection(db, "settings"), { kind: "diagnosis_log", ...rec, createdAt: serverTimestamp() }).catch(() => {});
}
function causeStats(causeId) {
  const all = readLog().filter((r) => r.causeId === causeId);
  const total = readLog().filter((r) => r.device).length;
  return { n: all.length, total };
}

/* ---------------- شاشة البداية ---------------- */
export async function renderDiagnose() {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  await Promise.all(FAM_ORDER.map(loadFam));
  const fams = FAM_ORDER.filter((k) => D[k]);
  page.replaceChildren(
    appbar("مساعد التشخيص", null, { hideBack: true, hideSearch: true }),
    el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;padding:20px", onclick: () => { location.hash = "#/diag/s"; } },
      el("div", { class: "t-title", style: "font-size:18px" }, "عندي عَرَض"),
      el("div", { class: "t-meta" }, "اختار العَرَض أو اكتبه بكلامك")),
    el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;padding:20px;margin-top:12px", onclick: () => { location.hash = "#/diag/c"; } },
      el("div", { class: "t-title", style: "font-size:18px" }, "عندي كود"),
      el("div", { class: "t-meta" }, "اكتب الكود اللي على شاشة الجهاز")),
    el("div", { class: "t-section" }, "الأجهزة المتاحة"),
    ...fams.map((k) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/s/" + k; } },
      el("div", { class: "t-title" }, FILES[k][1]),
      el("div", { class: "t-meta" }, (D[k].devices || []).map((d) => d.device).join(" · ")))));
  return page;
}

/* ---------------- اختيار الجهاز ثم العَرَض ---------------- */
export async function renderDiagSymptoms(fam, devKey) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  await loadFam(fam);
  if (!D[fam]) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("القاعدة مش محمّلة."));
  if (!devKey) {
    const devs = D[fam].devices || [];
    page.replaceChildren(appbar(FILES[fam][1], "#/diag"),
      ...devs.map((d) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/s/" + fam + "/" + d.device_key; } },
        el("div", { class: "t-title" }, d.device),
        el("div", { class: "t-meta" }, arNum(d.symptom_count) + " عَرَض"))));
    return page;
  }
  const dev = devOf(fam, devKey);
  if (!dev) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("الجهاز مش موجود."));

  const listBox = el("div", {});
  const draw = (q) => {
    const all = dev.causes || [];
    let items = all;
    if (q && q.trim()) {
      const nq = norm(q);
      const toks = nq.split(/\s+/).filter((t) => t.length > 2);
      items = all.map((s) => {
        const hay = norm([s.symptom, s.symptom_colloquial, ...(s.aliases || [])].join(" "));
        let score = 0;
        for (const t of toks) if (hay.includes(t)) score += 2;
        if (hay.includes(nq)) score += 5;
        return { s, score };
      }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((x) => x.s);
    }
    const rows = items.length
      ? items.map((sy) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/r/" + fam + "/" + devKey + "/" + sy.symptom_key; } },
          el("div", { class: "t-title" }, sy.symptom_colloquial || sy.symptom),
          el("div", { class: "t-meta" }, arNum((sy.causes || []).length) + " سبب ممكن")))
      : [el("div", { class: "ds-card" },
          el("div", { class: "t-title" }, "مفيش عَرَض مطابق"),
          el("div", { class: "t-meta", style: "margin-top:6px" }, "هنجيبلك أسباب الجهاز العامة اللي بتتكرر في كل الأعطال."),
          el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => showGeneral(fam, devKey) }, "اعرض الأسباب العامة"),
          el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => addSymptom(fam, devKey, q) }, "أضف عَرَض جديد"))];
    listBox.replaceChildren(...rows);
  };
  const search = el("input", { placeholder: "اكتب العَرَض بكلامك (مثال: مش بتعصر)", oninput: (e) => draw(e.target.value) });
  page.replaceChildren(
    appbar(dev.device, "#/diag/s/" + fam),
    el("div", { class: "search" }, search),
    el("div", { class: "t-meta", style: "margin:-4px 0 12px" }, "اختار العَرَض اللي قدامك"),
    listBox);
  draw("");
  return page;
}

function showGeneral(fam, devKey) {
  const dev = devOf(fam, devKey);
  const gens = (dev.general_causes || []);
  openSheet("أسباب عامة", dev.device, () => el("div", {},
    ...gens.map((c) => el("div", { class: "ds-card" },
      el("div", { class: "t-title" }, c.cause),
      el("div", { class: "t-meta", style: "margin-top:6px" }, "اتأكد: " + (c.check || "—")),
      el("div", { class: "t-meta", style: "margin-top:4px" }, "القطعة: " + (c.part || "—"))))));
}

function addSymptom(fam, devKey, text) {
  openSheet("عَرَض جديد", "هيتحفظ ويتراجع ويتضاف للقاعدة", (close) => {
    const inp = el("input", { value: text || "", placeholder: "اكتب العَرَض بكلامك" });
    const btn = el("button", { class: "btn primary block", style: "margin-top:12px" }, "احفظ العَرَض");
    btn.addEventListener("click", async () => {
      const v = inp.value.trim();
      if (!v) return;
      try {
        await addDoc(collection(db, "settings"), { kind: "symptom_candidate", device: devKey, family: fam, text: v, status: "pending", createdAt: serverTimestamp() });
        toast("اتحفظ — شكرًا");
        close();
      } catch (_) { toast("مقدرتش أحفظ دلوقتي", true); }
    });
    return el("div", {}, inp, btn);
  });
}

/* ---------------- الأسئلة ثم النتيجة ---------------- */
export async function renderDiagRun(fam, devKey, symKey) {
  await loadFam(fam);
  const dev = devOf(fam, devKey);
  const sym = dev && (dev.causes || []).find((s) => s.symptom_key === symKey);
  if (!sym) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("العَرَض مش موجود."));
  const page = el("div", { class: "page" });
  let qi = 0, eliminated = new Set(), favored = new Set(), removed = new Set();
  const qs = (sym.questions || []).slice(0, 3);

  const pool = () => (sym.causes || []).filter((c) => !eliminated.has(c.id) && !removed.has(c.id));
  const sorted = () => pool().sort((a, b) => {
    const fa = favored.has(a.id) ? -1 : 0, fb = favored.has(b.id) ? -1 : 0;
    if (fa !== fb) return fa - fb;
    return (freqRank[a.frequency] ?? 3) - (freqRank[b.frequency] ?? 3);
  });

  const body = el("div", {});
  const render = () => {
    if (qi < qs.length) {
      const q = qs[qi];
      body.replaceChildren(
        el("div", { class: "t-meta" }, "سؤال " + arNum(qi + 1) + " من " + arNum(qs.length)),
        el("div", { class: "t-title", style: "font-size:19px;margin:10px 0 18px;line-height:1.5" }, q.question),
        ...(q.options || []).map((o) => el("button", { class: "btn ghost block", style: "margin-bottom:10px;text-align:right;padding:16px;font-size:16px", onclick: () => {
          (o.eliminates || []).forEach((id) => eliminated.add(id));
          (o.favors || []).forEach((id) => favored.add(id));
          qi++; render();
        } }, o.option)),
        el("button", { class: "btn block", style: "background:transparent;color:var(--mut)", onclick: () => { qi++; render(); } }, "تخطي السؤال"));
      return;
    }
    const list = sorted();
    const top = list[0];
    const rest = list.slice(1);
    const restBox = el("div", { hidden: true });
    body.replaceChildren(
      sym.safety_alert ? el("div", { class: "ds-card", style: "background:#fdecec;border-right:4px solid #d64545" },
        el("div", { class: "t-title", style: "color:#b13232" }, "تنبيه سلامة"),
        el("div", { class: "t-meta", style: "margin-top:6px;color:#8f2222" }, sym.safety_alert)) : null,
      top ? el("div", { class: "ds-card", style: "padding:20px" },
        el("div", { class: "t-meta" }, "أرجح حاجة"),
        el("div", { class: "t-title", style: "font-size:19px;margin:6px 0 12px;line-height:1.5" }, top.cause),
        el("div", { class: "t-meta" }, "اتأكد: " + (top.check || "—")),
        el("div", { class: "t-meta", style: "margin-top:6px" }, "القطعة: " + (top.part || "—")),
        top.note ? el("div", { class: "t-meta", style: "margin-top:6px;color:#9a6200" }, top.note) : null,
        el("div", { class: "row", style: "gap:8px;margin-top:14px" },
          el("button", { class: "btn primary", style: "flex:1", onclick: () => finish(top) }, "ده هو العطل"),
          el("button", { class: "btn ghost", style: "flex:1", onclick: () => { removed.add(top.id); render(); } }, "اتفحص وطلع سليم")),
        el("button", { class: "btn block", style: "background:transparent;color:var(--mut);margin-top:6px", onclick: () => { removed.add(top.id); render(); } }, "مش عارف — وريني اللي بعده")) : emptyState("كل الأسباب اتفحصت وطلعت سليمة — راجع الجهاز من الأول."),
      rest.length ? el("button", { class: "btn ghost block", style: "margin-top:14px", onclick: () => { restBox.hidden = !restBox.hidden; } }, "باقي الأسباب الممكنة (" + arNum(rest.length) + ")") : null,
      restBox,
      el("button", { class: "btn block", style: "background:transparent;color:var(--mut);margin-top:16px", onclick: () => showGeneral(fam, devKey) }, "أسباب عامة للجهاز"));
    restBox.replaceChildren(...rest.map((c) => {
      const st = causeStats(c.id);
      return el("div", { class: "ds-card" },
        el("div", { class: "t-title" }, c.cause),
        el("div", { class: "t-meta", style: "margin-top:6px" }, "اتأكد: " + (c.check || "—")),
        el("div", { class: "t-meta", style: "margin-top:4px" }, "القطعة: " + (c.part || "—")),
        st.n ? el("div", { class: "t-meta", style: "margin-top:4px" }, "طلع عندنا في " + arNum(st.n) + " من " + arNum(st.total) + " حالة") : null,
        c.note ? el("div", { class: "t-meta", style: "margin-top:4px;color:#9a6200" }, c.note) : null,
        el("div", { class: "row", style: "gap:8px;margin-top:10px" },
          el("button", { class: "btn sm primary", style: "flex:1", onclick: () => finish(c) }, "ده هو العطل"),
          el("button", { class: "btn sm ghost", style: "flex:1", onclick: () => { removed.add(c.id); render(); } }, "اتفحص وطلع سليم")));
    }));
  };

  const finish = (c) => {
    openSheet("تسجيل التشخيص", dev.device, (close) => {
      const part = el("input", { value: c.part || "", placeholder: "القطعة اللي اتغيرت" });
      const save = el("button", { class: "btn primary block", style: "margin-top:12px" }, "احفظ التشخيص");
      save.addEventListener("click", () => {
        logCase({ family: fam, device: dev.device, symptom: sym.symptom, causeId: c.id, cause: c.cause, part: part.value.trim() });
        toast("اتحفظ — شكراً");
        close();
        location.hash = "#/diag";
      });
      return el("div", {},
        el("div", { class: "t-meta" }, "السبب: " + c.cause),
        el("div", { class: "field", style: "margin-top:12px" }, el("label", {}, "القطعة اللي اتغيرت"), part),
        save);
    });
  };

  page.replaceChildren(appbar(sym.symptom_colloquial || sym.symptom, "#/diag/s/" + fam + "/" + devKey), body);
  render();
  return page;
}

/* ---------------- عندي كود ---------------- */
export async function renderDiagCode(fam, devKey, code) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  await Promise.all([loadFam(fam || "washers"), loadCodes()]);
  const famKey = fam || "washers";
  const devs = (D[famKey] || { devices: [] }).devices || [];
  const list = Array.isArray(CODES) ? CODES : (CODES.codes || []);
  const out = el("div", {});
  const codeInput = el("input", { dir: "ltr", placeholder: "اكتب الكود (مثال: E15)", value: code || "" });
  const brandSel = el("select", {}, el("option", { value: "" }, "اختار الماركة"), ...[...new Set(list.map((c) => c.brand).filter(Boolean))].sort().map((b) => el("option", { value: b }, b)));
  const run = () => {
    const q = String(codeInput.value || "").toUpperCase().replace(/\s|0X/g, "");
    if (!q) { out.replaceChildren(); return; }
    const hits = list.filter((c) => String(c.code || "").toUpperCase().replace(/\s|0X/g, "") === q && (!brandSel.value || c.brand === brandSel.value));
    out.replaceChildren(...(hits.length
      ? hits.slice(0, 8).map((c) => el("div", { class: "ds-card" },
          el("div", { class: "t-title", dir: "ltr", style: "text-align:right" }, c.code),
          el("div", { class: "t-meta", style: "margin-top:6px" }, c.desc || c.meaning || "غير واضح"),
          c.check_points ? el("div", { class: "t-meta", style: "margin-top:4px" }, "الفحص: " + c.check_points) : null,
          el("div", { class: "t-meta", style: "margin-top:4px" }, c.brand || "")))
      : [el("div", { class: "ds-card" },
          el("div", { class: "t-title" }, "الكود ده مش متسجل" + (brandSel.value ? " لـ" + brandSel.value : "")),
          el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => { location.hash = "#/diag/s/" + famKey + (devKey ? "/" + devKey : ""); } }, "دوّر بالعَرَض"))]));
  };
  codeInput.addEventListener("input", run);
  brandSel.addEventListener("change", run);
  page.replaceChildren(
    appbar("عندي كود", "#/diag"),
    el("div", { class: "field" }, el("label", {}, "الماركة"), brandSel),
    el("div", { class: "field" }, el("label", {}, "الكود"), codeInput),
    out);
  if (code) run();
  return page;
}
