/* مساعد التشخيص — يقرا seed/diag/kb.json (المصدر الوحيد) وميعملش أي سبب من عنده.
   بندين: «عندي عَرَض» و«عندي كود». مفيش طريق مسدود. */
import { el, arNum, arCount, appbar, loadingState, emptyState, toast, openSheet, isToday } from "./ui.js?v=519";
import { listBookings } from "./store.js?v=519";
import { db, collection, addDoc, serverTimestamp } from "./fb.js?v=519";
import { buildMeasureIndex, measuresFor, modelsFor, unassignedFor, causeTypes, DEVICE_ALIAS } from "./measure.js?v=519";
import { buildIndex, matchComplaint, parseRange, judge, matchDevice, matchOption, splitBubbles } from "./chat.js?v=519";

/* ملف الجهاز الواحد: شاشة النتيجة بتحتاج جهاز واحد بس مش الباندل كله (26 ملف صغير). */
const DEV = new Map();
function kbDev(key) {
  if (!key) return Promise.resolve(null);
  if (!DEV.has(key)) {
    DEV.set(key, fetch("../seed/diag/diag/" + encodeURIComponent(key) + ".json?v=519", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => { DEV.delete(key); return null; }));
  }
  return DEV.get(key);
}
/* نجيب ملف الجهاز والفني لسه بيختار العَرَض — عشان النتيجة تفتح فورًا */
function prefetchDev(key) { if (key) kbDev(key); }

/* تفاصيل الأكواد اللي الفهرس مش مغطيها — ملف صغير (كيلو ونص) بدل الـkb التقيل */
let KC = null, KC_PROMISE = null;
function kbCodes() {
  if (KC) return Promise.resolve(KC);
  if (!KC_PROMISE) KC_PROMISE = fetch("../seed/diag/kb_codes.json?v=519", { cache: "no-store" })
    .then((r) => r.json()).then((j) => { KC = j; return j; })
    .catch(() => { KC_PROMISE = null; return null; });
  return KC_PROMISE;
}

/* عائلات الحساسات: A · B · C — ممنوع تدمج أو تتعرض كأنها «الحساس» العام */
let TIERS = null, TIERS_PROMISE = null;
function kbTiers() {
  if (TIERS) return Promise.resolve(TIERS);
  if (!TIERS_PROMISE) TIERS_PROMISE = fetch("../seed/diag/kb_tiers.json?v=519")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { TIERS = j; return j; })
    .catch(() => { TIERS_PROMISE = null; return null; });
  return TIERS_PROMISE;
}

/* ممنوع اسم ملف خام في الواجهة: أي اسم ملف بينزّل يتحول لكلام مفهوم */
const cleanDoc = (t) => String(t || "")
  .replace(/[\w\-./]+\.(pdf|docx?|xlsx?|json|csv|txt|xml|zip)/gi, "الدليل")
  .replace(/\s*\.\s*(component_values|model_values|values)\b/gi, "")
  .replace(/\s+/g, " ")
  .trim();

/* اسم الموديل للعرض: ماركته قبله لو مش مكتوبة فيه — البحث بيشوف الاتنين */
const modelLabel = (mm) => {
  const m = String((mm && mm.m) || "").trim();
  const b = String((mm && mm.b) || "").trim();
  if (!b || !m) return m;
  return norm(m).includes(norm(b)) ? m : b + " " + m;
};

/* فهرس المكوّنات الخفيف + ملف قيم لكل مجموعة موديلات (مفيش تحميل 8 ميجا مرة واحدة) */
let LI = null, LI_PROMISE = null;
function kbLibIndex() {
  if (LI) return Promise.resolve(LI);
  if (!LI_PROMISE) LI_PROMISE = fetch("../seed/diag/lib_index.json?v=519")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { LI = j; return j; })
    .catch(() => { LI_PROMISE = null; return null; });
  return LI_PROMISE;
}
const VCACHE = new Map();
function loadValues(fkey) {
  if (!fkey) return Promise.resolve([]);
  if (VCACHE.has(fkey)) return Promise.resolve(VCACHE.get(fkey));
  const p = fetch("../seed/diag/values/" + encodeURIComponent(fkey) + ".json?v=519")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { const c = (j && j.components) || []; VCACHE.set(fkey, c); return c; })
    .catch(() => { VCACHE.delete(fkey); return []; });
  VCACHE.set(fkey, []);
  return p;
}

/* مجموعات الموديلات — عرض وتنقّل بس؛ ممنوع أي قيمة تتسرّب من موديل لموديل */
let KG = null, KG_PROMISE = null;
function kbGroups() {
  if (KG) return Promise.resolve(KG);
  if (!KG_PROMISE) KG_PROMISE = fetch("../seed/diag/kb_groups.json?v=519")
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => { KG = j; return j; })
    .catch(() => { KG_PROMISE = null; return null; });
  return KG_PROMISE;
}

let KS = null, KS_PROMISE = null;
function kbSensors() {
  if (KS) return Promise.resolve(KS);
  if (!KS_PROMISE) KS_PROMISE = fetch("../seed/diag/kb_sensors.json?v=519", { cache: "no-store" })
    .then((r) => r.json()).then((j) => { KS = j; return j; })
    .catch(() => { KS_PROMISE = null; return null; });
  return KS_PROMISE;
}

/* منحنيات الحرارة: درجة → مقاومة (وجهد لو موجود) */
let KV = null, KV_PROMISE = null;
function kbCurves() {
  if (KV) return Promise.resolve(KV);
  if (!KV_PROMISE) KV_PROMISE = fetch("../seed/diag/kb_curves.json?v=519", { cache: "no-store" })
    .then((r) => r.json()).then((j) => { KV = j; return j; })
    .catch(() => { KV_PROMISE = null; return null; });
  return KV_PROMISE;
}

/* قياسات المكوّنات: بتتحمّل بس لما يكون فيه سبب عنده نوع مكوّن */
let KM = null, KM_PROMISE = null;
function kbMeasure() {
  if (KM) return Promise.resolve(KM);
  if (!KM_PROMISE) KM_PROMISE = fetch("../seed/diag/kb_measure.json?v=519", { cache: "no-store" })
    .then((r) => r.json()).then((j) => { KM = j; return j; })
    .catch(() => { KM_PROMISE = null; return null; });
  return KM_PROMISE;
}

/* فهرس الأكواد الخفيف (بيجي من صاحب الباندل): صفوف [ماركة, كود, معنى, جهاز, مفتاح عَرَض, 1/0] */
let KI = null, KI_PROMISE = null;
function kbIndex() {
  if (KI) return Promise.resolve(KI);
  if (!KI_PROMISE) KI_PROMISE = fetch("../seed/diag/kb_index.json?v=519", { cache: "no-store" })
    .then((r) => r.json())
    .then((j) => {
      /* الأعمدة بتتقرا بالاسم من خانة fields، فأي ترتيب أو حقول زيادة بتشتغل من غير تعديل هنا */
      const cols = {};
      (j.fields || ["brand", "code", "meaning_ar", "device", "symptom_key", "is_fault"]).forEach((f, i) => { cols[f] = i; });
      const col = (r, name, fallback) => {
        const i = cols[name] != null ? cols[name] : fallback;
        return i != null && r[i] != null ? r[i] : "";
      };
      const rows = (j.codes || []).map((r) => ({
        b: col(r, "brand", 0), c: col(r, "code", 1), m: col(r, "meaning_ar", 2),
        d: col(r, "device", 3), sk: col(r, "symptom_key", 4), f: col(r, "is_fault", 5),
        x: col(r, "how_to_exit", null), nt: col(r, "note", null),
        cs: (() => { const v = col(r, "causes", null); return Array.isArray(v) ? v : []; })(),
        ma: col(r, "machine_action", null), rs: col(r, "reset", null),
      }));
      KI = { rows };
      return KI;
    })
    .catch(() => { KI_PROMISE = null; return null; });
  return KI_PROMISE;
}

/* ملف تاني خفيف: الأجهزة والأعراض وأسماء الأسباب وأنماط اللمبات — من غير أكواد.
   النصوص متخزّنة مرة واحدة في k.s والصفوف بتشاور عليها برقم. */
let KE = null, KE_PROMISE = null;
function kbExtra() {
  if (KE) return Promise.resolve(KE);
  if (!KE_PROMISE) KE_PROMISE = fetch("../seed/diag/kb_extra.json?v=519", { cache: "no-store" })
    .then((r) => r.json())
    .then((j) => { j.S = (i) => (typeof i === "number" && i >= 0 ? (j.s[i] || "") : ""); KE = j; return j; })
    .catch(() => { KE_PROMISE = null; return null; });
  return KE_PROMISE;
}

/* أوضاع التست: ملف مستقل، بيوصل من صاحب القاعدة. مفيش ملف = القسم مش بيظهر خالص.
   الأعمدة بتتقرا بالاسم من خانة fields، فأي ترتيب أو حقول زيادة بتشتغل. */
let TM = null, TM_PROMISE = null;
function kbTestModes() {
  if (TM) return Promise.resolve(TM);
  if (!TM_PROMISE) {
    TM_PROMISE = kbExtra()
      .then((e) => {
        if (e && Array.isArray(e.test_modes) && e.test_modes.length) return e.test_modes;
        return fetch("../seed/diag/kb_test_modes.json?v=519", { cache: "no-store" })
          .then((r) => (r && r.ok ? r.json() : null))
          .then((j) => {
            if (!j) return [];
            const def = ["brand", "device", "title", "steps", "notes", "source"];
            const cols = {};
            (j.fields || def).forEach((f, i) => { cols[f] = i; });
            const col = (r, name, fb) => { const i = cols[name] != null ? cols[name] : fb; return i != null ? r[i] : ""; };
            return (j.rows || j.test_modes || j.modes || []).map((r) => ({
              brand: col(r, "brand", 0) || "", device: col(r, "device", 1) || "",
              title: col(r, "title", 2) || "", steps: col(r, "steps", 3) || [],
              notes: col(r, "notes", 4) || "", source: col(r, "source", 5) || "",
            }));
          });
      })
      .then((list) => {
        TM = (list || []).filter((x) => x && (x.title || (x.steps || []).length));
        return TM;
      })
      .catch(() => { TM = []; return TM; });
  }
  return TM_PROMISE;
}
function testRowsFor(list, devKey, devName) {
  if (!Array.isArray(list) || !list.length) return [];
  const n = (v) => norm(String(v || ""));
  const key = n(devKey), name = n(devName);
  return list.filter((r) => { const d = n(r.device); return d === key || (name && d === name) || (key && d === name); });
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
  /* هيكل عظمي بشكل المحتوى الجاي — ممنوع سبينر */
  const page = el("div", { class: "page" },
    el("div", { class: "diag-hero" },
      el("div", { class: "sk sk-line", style: "width:60%" }),
      el("div", { class: "sk sk-line", style: "width:85%" }),
      el("div", { class: "sk", style: "height:48px;margin-top:16px" }),
      el("div", { class: "sk", style: "height:48px;margin-top:12px" })),
    el("div", { class: "sk sk-line", style: "width:35%;margin:24px 0 12px" }),
    el("div", { class: "sk sk-card" }), el("div", { class: "sk sk-card" }));
  /* المحاولة بتتكرر تلقائيًا: أول فتحة ممكن تسبق تحميل ملف KB من الكاش */
  let k = await kbExtra();
  for (let i = 0; i < 3 && !k; i++) { await new Promise((r) => setTimeout(r, 700)); k = await kbExtra(); }
  if (!k) return el("div", { class: "page" }, appbar("شخّص", null, { hideBack: true, account: true }), emptyState("قاعدة التشخيص مش محمّلة — نزّل المكتبة."));
  const S = k.S;
  const devices = Object.keys(k.devices || {}).map((key) => ({ key, name: S(k.devices[key].name) }));
  let syms = [];
  try {
    const r = await fetch("../seed/diag/symptoms.json?v=519");
    if (r.ok) { const j = await r.json(); syms = j.symptoms || []; }
  } catch (_) {}

  const box = el("input", { class: "diag-box", placeholder: "إيه المشكلة في الجهاز؟ اكتبها بكلامك…", dir: "auto" });
  const goBtn = el("button", { class: "btn primary block", style: "margin-top:10px" }, "شخّص");
  const chips = el("div", { class: "tree-chips", hidden: true });
  const symWrap = el("div", { hidden: true });
  const moreWrap = el("div", { hidden: true });
  const jobsBox = el("div", {});

  const openChat = (text) => {
    if (text) sessionStorage.setItem("ec-pending-complaint", text);
    const m = matchDevice(text || "", devices);
    if (m.key && !m.ambiguous) { location.hash = "#/diag/chat/" + m.key; return; }
    if (m.ambiguous) {
      /* الجهاز مش تخمين: الاسم ملتبس → bottom sheet يختار منه الفني */
      openSheet("أي جهاز؟", "الاسم ينفع لأكتر من جهاز — اختار اللي قدامك", () => el("div", {},
        ...m.candidates.map((c) => el("button", {
          class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
          onclick: () => { location.hash = "#/diag/chat/" + c.key; },
        },
          el("div", { class: "m-tx" }, el("div", { class: "t-title", style: "font-size:15px" }, el("bdi", { dir: "auto", class: "bidi" }, shortDev(c.name)))),
          el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })))));
      return;
    }
    location.hash = "#/diag/chat";
  };

  const submit = () => { const t = box.value.trim(); if (!t) { box.focus(); return; } openChat(t); };
  goBtn.addEventListener("click", submit);
  box.addEventListener("keydown", (ev) => { if (ev.key === "Enter") submit(); });

  /* اختيار العَرَض — على نفس الشاشة */
  const symSearch = el("input", { class: "tree-search", placeholder: "أو اختار العَرَض… (مش بتعصر، بتسرب، مفيش كهرباء)", dir: "auto" });
  const symList = el("div", {});
  const drawSyms = () => {
    const q = norm(symSearch.value || "");
    const rows = syms.filter((sy) => !q || norm([sy.title, sy.subtitle, ...(sy.keywords || [])].join(" ")).includes(q)).slice(0, 8);
    symList.replaceChildren(...(rows.length ? rows.map((sy) => el("button", {
      class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px",
      onclick: () => { location.hash = "#/diag/tree/" + encodeURIComponent(sy.id); },
    },
      el("div", { class: "t-title", style: "font-size:14.5px" }, el("bdi", { dir: "auto", class: "bidi" }, sy.title || "")),
      sy.subtitle ? el("div", { class: "t-meta", style: "margin-top:3px" }, el("bdi", { dir: "auto", class: "bidi" }, sy.subtitle)) : null)) : [emptyState("مفيش عَرَض بالكلمة دي.")]));
  };
  symSearch.addEventListener("input", drawSyms);
  drawSyms();

  /* طرق تشخيص تانية — كلها هنا، مفيش قايمة ستة أزرار */
  const other = (label, sub, href) => el("button", {
    class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:8px",
    onclick: () => { location.hash = href; },
  },
    el("div", { class: "m-tx" },
      el("div", { class: "t-title", style: "font-size:14.5px" }, label),
      sub ? el("div", { class: "t-meta", style: "margin-top:3px" }, sub) : null),
    el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));
  moreWrap.replaceChildren(
    other("الأكواد والأعطال", "أكواد كل ماركة والأعطال المحتملة", "#/diag/faults"),
    other("المكوّنات والقيم", "قيم القياس لكل موديل وتيرها", "#/diag/k"),
    other("عندي لمبة بترمش", "جهاز من غير شاشة", "#/diag/l"),
    other("وضع الاختبار", "Test mode لكل ماركة", "#/diag/t"),
    other("الجداول المرجعية", "ضغط · قدرة · حساسات", "#/diag/ref"),
    other("المدارس", "إحنا واقفين فين مع كل ماركة", "#/diag/sch"),
    other("دائرة التبريد", "أعطال الدائرة والضغوط", "#/diag/cf"),
    other("دليلك الفني", "المكتبة الفنية الكاملة", "#/techguide"),
    other("دليل الضواغط", "", "#/compressors"),
    other("المراجع الفنية", "", "#/refs"),
    other("تدريب واختبار", "", "#/training"));
  const moreBtn = el("button", { class: "btn ghost block", style: "margin-top:4px" }, "طرق تشخيص تانية");
  moreBtn.addEventListener("click", () => { moreWrap.hidden = !moreWrap.hidden; moreBtn.textContent = moreWrap.hidden ? "طرق تشخيص تانية" : "إخفاء"; });

  page.replaceChildren(
    appbar("شخّص", null, { hideBack: true, account: true }),
    el("div", { class: "diag-hero" },
      el("div", { class: "dh-title" }, "إيه المشكلة في الجهاز؟"),
      el("div", { class: "dh-sub" }, "اكتب الشكوى بكلامك — المساعد يسأل ويقيس معاك"),
      box, goBtn, chips),
    el("div", { class: "t-section" }, "أو اختار العَرَض"),
    symSearch, symList,
    moreBtn, moreWrap,
    el("div", { class: "t-section" }, "شغل النهاردة"),
    jobsBox);
  (async () => {
    let today = [];
    try { const all = await listBookings(300); today = all.filter((b) => !/اختبار|يتشال/.test(String(b.name || "")) && isToday(b.createdAt)); } catch (_) {}
    jobsBox.replaceChildren(
      today.length
        ? el("div", {}, ...today.slice(0, 4).map((b) => el("button", {
            class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:8px",
            onclick: () => { location.hash = "#/bookings/" + b.id; },
          },
            el("div", { class: "t-title", style: "font-size:14.5px" }, el("bdi", { dir: "auto", class: "bidi" }, b.name || "")),
            el("div", { class: "t-meta", style: "margin-top:3px" }, el("bdi", { dir: "auto", class: "bidi" }, [b.device, b.status].filter(Boolean).join(" · "))))))
        : emptyState("مفيش حجوزات النهاردة."),
      el("button", { class: "btn ghost block", onclick: () => { location.hash = "#/work"; } }, "كل الشغل"));
  })();
  return page;
}

export async function renderDiagSymptoms(devKey) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const k = await kbExtra();
  if (!k) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("قاعدة التشخيص مش محمّلة."));
  prefetchDev(devKey);
  const S = k.S;
  if (!devKey) {
    page.replaceChildren(appbar("مساعد التشخيص", "#/diag"),
      ...Object.keys(k.devices).map((key) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/s/" + key; } },
        el("div", { class: "t-title" }, S(k.devices[key].name)),
        el("div", { class: "t-meta" }, arNum((k.devices[key].symptoms || []).length) + " عَرَض"))));
    return page;
  }
  const dev = k.devices[devKey];
  if (!dev) return el("div", { class: "page" }, appbar("مساعد التشخيص", "#/diag"), emptyState("الجهاز مش موجود."));
  const box = el("div", {});
  const draw = (q) => {
    const all = dev.symptoms || [];
    let items = all;
    if (q && q.trim()) {
      const nq = norm(q);
      const toks = nq.split(/\s+/).filter((t) => t.length > 2);
      items = all.map((sy) => {
        const hay = norm([S(sy.t), S(sy.c), ...(sy.a || []).map(S)].join(" "));
        let sc = 0;
        for (const t of toks) if (hay.includes(t)) sc += 2;
        if (hay.includes(nq)) sc += 5;
        return { s: sy, sc };
      }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 3).map((x) => x.s);
    }
    const rows = items.length
      ? items.map((sy) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/r/" + devKey + "/" + sy.k; } },
          el("div", { class: "t-title" }, S(sy.c) || S(sy.t)),
          el("div", { class: "t-meta" }, arNum(sy.n || 0) + " سبب ممكن")))
      : [el("div", { class: "ds-card" },
          el("div", { class: "t-title" }, "مفيش عَرَض مطابق"),
          el("div", { class: "t-meta", style: "margin-top:6px" }, "هنجيبلك أسباب الجهاز العامة اللي بتتكرر في كل الأعطال."),
          el("button", { class: "btn primary block", style: "margin-top:12px", onclick: () => showGeneral(devKey) }, "اعرض الأسباب العامة"),
          el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => addSymptom(devKey, q) }, "أضف عَرَض جديد"))];
    box.replaceChildren(...rows);
  };
  const search = el("input", { placeholder: "اكتب العَرَض بكلامك (مثال: مش بتعصر)", oninput: (e) => draw(e.target.value) });
  const tmBox = el("div", {});
  page.replaceChildren(appbar(S(dev.name), "#/diag/s"), el("div", { class: "search" }, search),
    el("div", { class: "t-meta", style: "margin:-4px 0 12px" }, "اختار العَرَض اللي قدامك"), box, tmBox);
  draw("");
  kbExtra().then((x) => {
    const comps = ((x && x.component_reference) || []).filter((r) => sameDev(r.device, devKey, S(dev.name)));
    if (!comps.length) return;
    tmBox.appendChild(el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-top:12px", onclick: () => { location.hash = "#/diag/k/" + devKey; } },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title" }, "المكوّنات والقياسات"),
        el("div", { class: "t-meta", style: "margin-top:4px" }, arNum(comps.length) + " مكوّن بقيم وطرق قياس")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })));
  });
  kbTestModes().then((list) => {
    if (!testRowsFor(list, devKey, S(dev.name)).length) return;
    tmBox.replaceChildren(el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-top:16px", onclick: () => { location.hash = "#/diag/t/" + devKey; } },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title" }, "وضع التست"),
        el("div", { class: "t-meta", style: "margin-top:4px" }, "خطوات تفعيل وضع الاختبار للجهاز ده")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })));
  });
  return page;
}

async function showGeneral(devKey) {
  const k = await kbDev(devKey);
  if (!k) { toast("محتاج نت… جرّب تاني", true); return; }
  const gens = k.general_causes || [];
  openSheet("أسباب عامة", k.device || "", () => el("div", {},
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
  const shell = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  hydrateDiagRun(shell, devKey, symKey);
  return shell;
}
async function hydrateDiagRun(page, devKey, symKey) {
  const k = await kbDev(devKey);
  const dev = k && { device: k.device, symptoms: k.symptoms || [] };
  const sym = dev && (dev.symptoms || []).find((s) => s.symptom_key === symKey);
  if (!sym) { page.replaceChildren(appbar("مساعد التشخيص", "#/diag"), emptyState("العَرَض مش موجود.")); return; }
  let qi = 0; const elim = new Set(), fav = new Set(), removed = new Set();
  const qs = (sym.questions || []).slice(0, 3);
  const pool = () => (sym.causes || []).filter((c) => !elim.has(c.id) && !removed.has(c.id));
  const sorted = () => pool().sort((a, b) => {
    const fa = fav.has(a.id) ? -1 : 0, fb = fav.has(b.id) ? -1 : 0;
    if (fa !== fb) return fa - fb;
    return (FREQ[a.frequency] ?? 3) - (FREQ[b.frequency] ?? 3);
  });
  const body = el("div", {});
  /* سطر القياس: نوع المكوّن + الجهاز + نقطة القياس — من غير أي مطابقة بالاسم المشابه.
     مفيش تطابق = مفيش سطر، والسطر الغلط أسوأ من عدمه. */
  const devNames = (DEVICE_ALIAS[devKey] || [dev.device]).filter(Boolean);
  /* الموديل لازم يكون مختار — مفيش «قياسات محتملة» من كل موديلات الماركة */
  const hasType = (sym.causes || []).some((c) => causeTypes(c).length);
  const midx = hasType ? buildMeasureIndex(await kbMeasure()) : null;
  const models = hasType ? modelsFor(midx, devNames) : [];
  let mySel = null;
  const line = (h) => el("div", { style: "margin-top:6px" },
    el("div", { class: "t-meta", style: "color:#0c6b5e;font-weight:700" },
      el("bdi", { dir: "auto", class: "bidi" }, h.type + (h.point ? " · " + h.point : ""))),
    el("div", { class: "t-meta", style: "color:#0c6b5e" },
      el("bdi", { dir: "auto", class: "bidi" }, [h.value + (h.unit && h.unit !== "—" ? " " + h.unit : ""), h.tolerance ? "المتوقع: " + h.tolerance : ""].filter(Boolean).join(" — "))),
    el("div", { class: "t-meta" },
      el("bdi", { dir: "auto", class: "bidi" }, [h.method, [h.brand, h.model].filter(Boolean).join(" "), h.page].filter(Boolean).join(" · "))));
  const section = (title, hits, note, warn) => {
    if (!hits.length) return null;
    const shown = hits.slice(0, 4);
    const rest = hits.length - shown.length;
    return el("div", { style: "margin-top:10px;padding-top:10px;border-top:1px dashed #e3e9ef" },
      el("div", { class: "t-meta", style: "font-weight:700;color:" + (warn ? "#8a6200" : "#0c6b5e") }, title),
      note ? el("div", { class: "t-meta", style: "color:" + (warn ? "#8a6200" : "var(--mut)") }, el("bdi", { dir: "auto", class: "bidi" }, note)) : null,
      ...shown.map(line),
      rest > 0 ? el("div", { class: "t-meta", style: "margin-top:6px" }, "و" + " " + arNum(rest) + " كمان لنفس النوع") : null);
  };
  const measLine = (c) => {
    const hits = measuresFor(midx, devNames, causeTypes(c), mySel);
    if (!hits.model.length && !hits.family.length && !hits.document.length) return null;
    return el("div", {},
      section("قياس الموديل", hits.model, null, false),
      section("قيمة عيلة — نفس الجهاز", hits.family, "قيمة من دليل بيغطي عيلة موديلات لنفس الجهاز، مش قياس للموديل اللي قدامك.", true),
      section("قيمة دليل عام — نفس الجهاز", hits.document, "قيمة من دليل عام لنفس الجهاز، مش قياس موديل.", true));
  };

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
        measLine(c),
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
        measLine(top),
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
      el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-top:12px", onclick: () => showGeneral(devKey) },
        el("div", { class: "m-tx" }, el("div", { class: "t-title" }, "أسباب عامة للجهاز")),
        el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })));
  };
  /* اختيار الموديل: بيظهر بس لما يكون فيه سبب عنده نوع مكوّن وفيه موديلات ليها قياسات */
  const picker = models.length ? el("div", { class: "field", style: "margin-bottom:14px" },
    el("label", {}, "موديل الجهاز"),
    el("select", { onchange: (e) => {
      const v = e.target.value;
      mySel = v ? (models.find((m) => (m.brand + "|" + m.model) === v) || null) : null;
      render();
    } }, el("option", { value: "" }, "اختار الموديل — تظهر القياسات"),
      ...models.map((m) => el("option", { value: m.brand + "|" + m.model }, m.brand + " " + m.model)))) : null;
  /* قيم من غير جهاز محدد: بتتعرض في قسم لوحده تحت الأسباب — مش جوه السبب */
  const looseBox = el("div", {});
  const drawLoose = () => {
    const loose = midx ? unassignedFor(midx, devNames, (sym.causes || []).map((c) => causeTypes(c))) : [];
    looseBox.replaceChildren(loose.length ? section(
      "قيم من غير جهاز محدد — راجع إنها لنفس نوع جهازك",
      loose,
      "قيم من أدلة عامة أو أدلة عيلة مش مربوطة بجهاز، فمش بنحطها تحت سبب بعينه.",
      true) : null);
  };
  drawLoose();
  page.replaceChildren(appbar("التشخيص", "#/diag/s/" + devKey),
    el("div", { class: "t-title", style: "margin:-2px 0 14px;line-height:1.5" }, sym.symptom_colloquial || sym.symptom),
    picker, body, looseBox);
  render();
  return page;
}

/* ---------- وضع التست ---------- */
export async function renderDiagTestMode(devKey) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  const S = e ? e.S : (() => "");
  const T = (await kbTiers()) || { components: {}, model_voltage: {} };
  const devName = e && e.devices[devKey] ? S(e.devices[devKey].name) : "";
  const list = testRowsFor(await kbTestModes(), devKey, devName);
  if (!list.length) {
    page.replaceChildren(appbar("وضع التست", "#/diag/s/" + devKey),
      emptyState("مفيش خطوات وضع تست مسجلة للجهاز ده."));
    return page;
  }
  const brands = [...new Set(list.map((r) => r.brand).filter(Boolean))];
  const body = el("div", {});
  const draw = (brand) => {
    const rows = list.filter((r) => !brand || !r.brand || r.brand === brand);
    body.replaceChildren(...rows.map((r) => el("div", { class: "ds-card", style: "padding:20px" },
      r.title ? el("div", { class: "t-title", style: "margin-bottom:12px" }, r.title) : null,
      r.brand ? el("div", { class: "t-meta", style: "margin-bottom:10px" }, "الماركة: " + r.brand) : null,
      ...(r.steps || []).map((st, i) => el("div", { class: "row", style: "gap:10px;align-items:flex-start;margin-bottom:10px" },
        el("span", { class: "t-title", dir: "ltr", style: "min-width:22px;color:#0c6b5e" }, String(i + 1) + "."),
        el("bdi", { dir: "auto", class: "t-meta bidi", style: "flex:1;line-height:1.7" }, String(st)))),
      r.notes ? el("div", { class: "t-meta", style: "margin-top:8px;color:#9a6200" }, r.notes) : null,
      r.source ? el("div", { class: "t-meta", style: "margin-top:10px;color:var(--mut)" }, "المصدر: " + r.source) : null)));
  };
  const chips = brands.length > 1
    ? [el("div", { class: "row", style: "gap:8px;flex-wrap:wrap;margin-bottom:14px" },
        ...["", ...brands].map((b) => el("button", { class: "btn sm" + (b ? " ghost" : " primary"), onclick: (ev) => {
          [...ev.target.parentNode.children].forEach((x) => { x.className = "btn sm ghost"; });
          ev.target.className = "btn sm primary";
          draw(b);
        } }, b || "الكل")))]
    : [];
  page.replaceChildren(appbar("وضع التست", "#/diag/s/" + devKey),
    devName ? el("div", { class: "t-title", style: "margin:-2px 0 14px" }, devName) : null,
    ...chips, body);
  draw("");
  return page;
}

/* ---------- المكوّنات والقياسات ---------- */
/* اسم الدليل مش اسم الملف: «دليل خدمة Beko · ص 14»، والاسم الكامل عند الضغط */
let BRANDS_FOR_SRC = [];
const DOC_KINDS = { "دليل خدمة": "دليل خدمة", "دليل مالك": "دليل مالك", "كتالوج": "كتالوج", "مرجع فني": "مرجع فني" };
function shortSource(src, page, brands) {
  const raw = String(src || "").trim();
  if (!raw) return "";
  /* لو المصدر رابط، بنشيل البروتوكول: «https» مش اسم دليل ولا ماركة */
  const isUrl = /^https?:\/\//i.test(raw);
  const body = isUrl ? raw.replace(/^https?:\/\//i, "") : raw;
  const kindMatch = isUrl ? null : body.match(/^([^:]{2,25}):/);
  const kind = kindMatch ? kindMatch[1].trim() : "";
  const tail = body.split("—").pop().trim();
  const pagePart = page || (/^ص\s/.test(tail) ? tail : "");
  let brand = "";
  for (const b of brands || []) {
    const nb = String(b || "").trim();
    if (nb && nb.length > 1 && body.toLowerCase().includes(nb.toLowerCase())) { brand = nb; break; }
  }
  const head = [kind || "دليل", brand].filter(Boolean).join(" ");
  return head + (pagePart ? " · " + pagePart : "");
}

const COL_AR = {
  temp_c: "الحرارة °C", rt_r25: "نسبة المقاومة R/R25", r_dev_pct: "الانحراف %",
  resistance_kohm: "المقاومة (كيلو أوم)", resistance_ohm: "المقاومة (أوم)",
  motor_code: "كود الموتور", supplier: "المورد", stator: "ملف التشغيل (ستاتور)",
  aux_winding: "الملف المساعد", tacho: "التاكو", refrigerant: "الفريون",
  condenser_psi: "ضغط المكثف (PSI)", device_ar: "الجهاز", cooling_temp_c: "درجة التبريد °C",
  hp: "الحصان (HP)", fridge_ft3: "الثلاجة (قدم³)", fridge_liter: "الثلاجة (لتر)",
  freezer_ft3: "الفريزر (قدم³)", freezer_liter: "الفريزر (لتر)", freezer_width_cm: "عرض الفريزر (سم)",
};
const colLabel = (k) => COL_AR[k] || String(k || "").replace(/_/g, " ");

function sameDev(a, b, c) {
  const n = (v) => norm(String(v || ""));
  const x = n(a);
  return x === n(b) || (c && x === n(c));
}

/* جدول المنحنى: درجة · مقاومة · جهد — أرقام زي ما الدليل كتبها، من غير تحويل */
function openCurve(cv) {
  const plat = cv.scope === "platform";
  const hasV = !!cv.has_voltage;
  const hasAg = plat && !!cv.has_agreement;
  const th = (t) => el("th", { style: "padding:6px 4px;font-size:12px;color:#5b6b7b;font-weight:700;text-align:right;border-bottom:1px solid #e3e9ef" }, t);
  const td = (t, strong) => el("td", { style: "padding:6px 4px;font-size:13px;text-align:right;border-bottom:1px solid #f0f4f7" + (strong ? ";font-weight:700;color:#0c6b5e" : "") }, el("bdi", { dir: "auto", class: "bidi" }, t));
  const rows = [];
  if (plat) {
    rows.push(el("tr", {}, th("درجة °F"), th("درجة °C"), th("مقاومة (" + (cv.value_unit || "") + ")"), hasV ? th("جهد (V)") : null, hasAg ? th("موديلات") : null));
    for (const p of cv.points) {
      const ag = p[4] || "";
      const strong = Number(ag) > 1;
      rows.push(el("tr", {},
        td(p[0]), td(p[1]),
        el("td", { style: "padding:6px 4px;font-size:13px;text-align:right;border-bottom:1px solid #f0f4f7" + (strong ? ";font-weight:700;color:#0c6b5e" : "") }, el("bdi", { dir: "auto", class: "bidi" }, p[2])),
        hasV ? td(p[3]) : null,
        hasAg ? el("td", { style: "padding:6px 4px;font-size:12px;text-align:right;border-bottom:1px solid #f0f4f7;color:" + (strong ? "#0c6b5e;font-weight:700" : "var(--mut)") }, strong ? arNum(ag) : "") : null));
    }
  } else {
    rows.push(el("tr", {}, th("درجة (" + (cv.temp_unit || "") + ")"), th("مقاومة (" + (cv.value_unit || "") + ")"), hasV ? th("جهد (V)") : null));
    const pages = [];
    for (const p of cv.points) { const pg = p[4] || ""; if (!pages.length || pages[pages.length - 1] !== pg) pages.push(pg); }
    let lastPage = null;
    for (const p of cv.points) {
      const pg = p[4] || "";
      if (pages.length > 1 && pg !== lastPage) {
        rows.push(el("tr", {}, el("td", { colspan: hasV ? "3" : "2", style: "padding:10px 4px 4px;font-size:12px;font-weight:700;color:#5b6b7b;border-bottom:1px solid #e3e9ef" }, pg ? "ص " + pg : "")));
        lastPage = pg;
      }
      rows.push(el("tr", {}, td(p[0]), td(p[1], true), hasV ? td(p[2]) : null));
    }
  }
  openSheet("منحنى حرارة", [cv.brand, cv.model, cv.type, cv.page ? "ص " + cv.page : ""].filter(Boolean).join(" · "), () =>
    el("div", {},
      cv.confidence_note_ar ? el("div", { class: "t-meta", style: "margin-bottom:8px;color:#8a6200" }, el("bdi", { dir: "auto", class: "bidi" }, cv.confidence_note_ar)) : null,
      el("div", { style: "overflow-x:auto" }, el("table", { style: "width:100%;border-collapse:collapse" }, el("tbody", {}, ...rows))),
      cv.note_ar ? el("div", { class: "t-meta", style: "margin-top:10px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, cv.note_ar)) : null,
      cv.manual ? el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, "الدليل: " + cv.manual) : null));
}

/* منحنيات المنصة: مش مربوطة بموديل، فبتتعرض في قسم عام */
function openPlatformCurves(plats) {
  openSheet("منحنيات المنصة", arNum(plats.length) + " منحنى", () => el("div", {},
    ...plats.map((c) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => openCurve(c) },
      el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, c.type + (c.model ? " · " + c.model : ""))),
      el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" },
        [c.device, arNum(c.points.length) + " نقطة", c.page ? "ص " + c.page : ""].filter(Boolean).join(" · ")))))));
}

/* عائلات الحساسات: كل عائلة باسمها ورقمها — ممنوع دمج */
function openFamilies(fams) {
  openSheet("عائلات الحساسات", "كل عائلة ليها رقمها — متخلطش بينهم", () => el("div", {},
    el("div", { class: "t-meta", style: "margin-bottom:10px;color:#8a6200" }, "لو نوع الجهاز مش معروف، التلاتة احتمالات — متستبعدش حساس سليم."),
    ...fams.map((f) => el("div", { class: "ds-card", style: "padding:16px;margin-bottom:10px" },
      el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, f.name_ar || f.family)),
      f.device ? el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" }, f.device)) : null,
      ...f.points.map((p) => el("div", { class: "t-meta", style: "margin-top:4px;color:#0c6b5e" }, el("bdi", { dir: "auto", class: "bidi" }, p[0] + "°F · " + p[1] + " " + p[2])))))));
}

export async function renderDiagComponents(devKey) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  const kcv = (await kbCurves()) || {};
  const CURVES = kcv.curves || [];
  const PLATFORM_CURVES = kcv.platform_curves || [];
  const FAMILIES = ((await kbSensors()) || {}).families || [];
  const S = e ? e.S : (() => "");
  const T = (await kbTiers()) || { components: {}, model_voltage: {} };
  const devName = e && e.devices[devKey] ? S(e.devices[devKey].name) : "";
  const LI = (await kbLibIndex()) || { devices: [] };
  const G = (await kbGroups()) || { groups: [] };
  const groupOf = new Map();
  for (const g of (G.groups || [])) for (const m of (g.models || [])) {
    const key = norm(m);
    if (key && !groupOf.has(key)) groupOf.set(key, g);
  }
  BRANDS_FOR_SRC = (((e && e.brand_schools && e.brand_schools.brands) || []).map((b) => b.brand).filter(Boolean));
  /* الموديلات المتاحة = اللي ظهرت في found_in، وكل مكوّن ليه سجل مستقل بموديله */
  const models = [];
  const byModel = new Map();
  for (const dv of (LI.devices || [])) for (const mm of (dv.models || [])) {
    const key = String(mm.m || "").trim();
    if (!key || byModel.has(key)) continue;
    byModel.set(key, { n: mm.n || 0, ids: mm.ids || [], f: mm.f || "", label: modelLabel(mm) });
    models.push(key);
  }
  const platforms = ((e && e.platform_reference && e.platform_reference.platforms) || []);
  const warnAr = (e && e.platform_reference && e.platform_reference.warning_ar) || "قيمة منصة — مش من دليل الموديل ده";
  const containsModel = (key) => models.some((m) => norm(m).includes(norm(key)));
  for (const pl of platforms) for (const m of (pl.models || [])) {
    const key = String(m || "").trim();
    if (key && !byModel.has(key) && !containsModel(key)) { byModel.set(key, { n: 0, ids: [], f: "", label: key }); models.push(key); }
  }
  const aliases = ((e && e.model_alias && e.model_alias.models) || []);
  for (const al of aliases) {
    const key = String(al.egypt_code || "").trim();
    if (key && !byModel.has(key)) { byModel.set(key, { n: 0, ids: [], f: "", label: key }); models.push(key); }
  }
  const aliasFor = (model) => aliases.find((al) => String(al.egypt_code || "").trim() === String(model || "").trim()) || null;
  const platformsFor = (model) => platforms.filter((pl) => [...(pl.models || []), ...(pl.models_egypt || [])].some((m) => {
    const a = norm(String(m || "")), b = norm(String(model || ""));
    return a && b && (a === b || b.includes(a));
  }));
  /* موديلات ليها منحنى حرارة بس (مش بالضرورة ليها مكوّنات) — لازم تبقى قابلة للوصول */
  for (const cv of CURVES) {
    const key = String(cv.model || "").trim();
    if (key && !byModel.has(key)) { byModel.set(key, { n: 0, ids: [], f: "", label: key }); models.push(key); }
  }
  models.sort((a, b) => a.localeCompare(b, "ar"));

  /* التير بيوصل من المكوّن نفسه؛ وممنوع قيمة من غير تير */
  /* التير بييجي مع المكوّن نفسه في ملف القيم؛ وملف kb_tiers فاضل فيه جهد الموديلات بس */
  const tierOf = (c) => (c && (c.tier || (T.components || {})[c.component_id])) || { vclass: "unknown", own: "model", note: "", evidence: "" };
  const tierHead = (c) => {
    const t = tierOf(c);
    if (!c || !(c.specs || []).length) return { text: "مفيش قيمة معتمدة للموديل ده.", cls: "cc-warn" };
    if (t.vclass === "us") return { text: "قيمة من دليل موديل أمريكي (110–120 فولت) — مش قراءة متوقعة لموديل مصري.", cls: "cc-warn" };
    if (t.own === "model") return { text: "قيمة الموديل ده من دليل خدمته.", cls: "" };
    return { text: "مرجع — مش مواصفة موديلك.", cls: "cc-warn" };
  };
  /* إسناد القيمة: مؤكدة بجملتها · عائلية · بدون جملة — التلاتة لازم يبانوا */
  const provLine = (sp) => {
    const pv = sp.provenance || "";
    if (sp.source_mismatch) {
      return el("div", { class: "t-meta", style: "margin-top:6px;color:#8a6200;background:#fff7e6;padding:8px;border-radius:10px;font-weight:700" },
        el("bdi", { dir: "auto", class: "bidi" }, sp.mismatch_note_ar || "القيمة مش على الصفحة المذكورة — راجعها قبل الحكم."));
    }
    if (pv === "verified") {
      return el("div", { style: "margin-top:6px" },
        el("div", { class: "t-meta", style: "color:#0c6b5e;font-weight:700" }, "قيمة مؤكدة — من جملة في الدليل"),
        sp.sentence ? el("div", { class: "t-meta", style: "color:var(--mut);margin-top:2px" }, el("bdi", { dir: "ltr", class: "bidi" }, sp.sentence)) : null);
    }
    if (pv === "family") {
      return el("div", { style: "margin-top:6px" },
        el("div", { class: "t-meta", style: "color:#9a6200;font-weight:700" }, "قيمة عائلية — من عائلة الموديلات، مش مقيسة على موديلك"),
        sp.sentence ? el("div", { class: "t-meta", style: "color:var(--mut);margin-top:2px" }, el("bdi", { dir: "ltr", class: "bidi" }, sp.sentence)) : null);
    }
    if (pv === "no_sentence") {
      return el("div", { class: "t-meta", style: "margin-top:6px;color:#8a8f98" }, "بدون جملة من الدليل — القيمة موجودة والإسناد ناقص");
    }
    return null;
  };
  const specLine = (sp) => el("div", { style: "margin-top:10px" },
    sp.measure_method ? el("div", { class: "t-meta", style: "color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, sp.measure_method)) : null,
    (sp.value !== "" && sp.value != null) || sp.unit
      ? el("div", { class: "t-meta", style: "color:#0c6b5e;margin-top:2px" }, el("bdi", { dir: "auto", class: "bidi" }, "القيمة: " + [sp.value, sp.unit].filter((x) => x !== "" && x != null).join(" "))) : null,
    sp.tolerance ? el("div", { class: "t-meta", style: "margin-top:2px" }, el("bdi", { dir: "auto", class: "bidi" }, "السماحية: " + sp.tolerance)) : null,
    sp.measure_point ? el("div", { class: "t-meta", style: "margin-top:2px" }, el("bdi", { dir: "auto", class: "bidi" }, "مكان القياس: " + sp.measure_point)) : null,
    provLine(sp),
    sp.source ? el("button", { class: "t-meta", style: "margin-top:2px;color:var(--mut);background:none;border:0;padding:0;text-align:right;font:inherit", onclick: () => openSheet("المصدر", shortSource(sp.source, sp.source_page, BRANDS_FOR_SRC), () => el("div", { class: "t-meta", dir: "auto" }, sp.source)) },
      el("bdi", { dir: "auto", class: "bidi" }, "المصدر: " + shortSource(sp.source, sp.source_page, BRANDS_FOR_SRC))) : null);

  const out = el("div", {});
  const showModel = async (model) => {
    const info = byModel.get(model) || { n: 0, ids: [], f: "" };
    listWrap.hidden = true;
    out.replaceChildren(loadingState("جاري تحميل قيم الموديل…"));
    window.scrollTo(0, 0);
    const chunk = await loadValues(info.f);
    const idset = new Set(info.ids || []);
    const list = idset.size
      ? chunk.filter((c) => idset.has(c.component_id))
      : chunk.filter((c) => (c.found_in || [c.model || ""]).some((m) => norm(m) === norm(model)));
    const mv = (T.model_voltage || {})[String(model || "").trim()] || null;
    const pls = platformsFor(model);
    const al = aliasFor(model);
    /* المكوّن الواحد ممكن ييجي في أكتر من سطر (كل قياس سطر) — بنجمعهم بكارت واحد */
    const groups = new Map();
    for (const c of list) {
      const k = (c.component_type || "—") + "|" + (c.variant_label || "");
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(c);
    }
    const specKey = (sp) => [sp.value, sp.unit, sp.tolerance, sp.measure_point, sp.measure_method, sp.source_page].join("|");
    const compCards = list.length
      ? [...groups.values()].map((cs) => {
        const c0 = cs[0];
        const title = (c0.component_type || "—") + (c0.variant_label ? " — " + c0.variant_label : "");
        const seen = new Set();
        const specs = [];
        for (const c of cs) for (const sp of (c.specs || [])) {
          const k = specKey(sp);
          if (seen.has(k)) continue;
          seen.add(k);
          specs.push(sp);
        }
        const conflicted = cs.find((c) => c.conflict);
        const undoc = cs.every((c) => c.status === "not_documented_for_model");
        const tierSrc = cs.find((c) => (c.specs || []).length) || c0;
        const th = specs.length
          ? tierHead(tierSrc)
          : { text: "مفيش قيمة معتمدة للمكوّن ده — مفيش قياس مسجّل له في دليل الموديل.", cls: "cc-warn" };
        return el("div", { class: "ds-card comp-card" + (specs.length ? "" : " comp-card-empty"), style: "padding:18px;margin-bottom:10px" },
          el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, title)),
          el("div", { class: "t-meta " + th.cls, style: "margin-top:6px;font-weight:700" }, el("bdi", { dir: "auto", class: "bidi" }, th.text)),
          undoc ? el("div", { class: "t-meta", style: "margin-top:6px;color:#9a6200" }, "مش موثقة للموديل ده") : null,
          conflicted ? el("div", { class: "t-meta", style: "margin-top:8px;color:#8a6200;background:#fff7e6;padding:10px;border-radius:10px" },
            el("bdi", { dir: "auto", class: "bidi" }, conflicted.display_value || conflicted.conflict_note || "أكتر من قيمة للمكوّن ده في الدليل — راجع قبل الحكم")) : null,
          ...specs.map(specLine),
          c0.note ? el("div", { class: "t-meta", style: "margin-top:8px;color:#9a6200" }, el("bdi", { dir: "auto", class: "bidi" }, cleanDoc(c0.note))) : null);
      })
      : [el("div", { class: "ds-card" }, el("div", { class: "t-title" }, "قايمة المكوّنات مش متوفرة للموديل ده"))];
    const platCards = pls.map((pl) => {
      const valLines = [];
      for (const c of (pl.components || [])) {
        valLines.push(el("div", { class: "t-title", style: "font-size:15px;margin-top:12px" }, c.component_type || "—"));
        for (const v of (c.values || [])) {
          const txt = [v.value, v.unit].filter((x) => x !== "" && x != null).join(" ") + (v.tolerance ? " · " + v.tolerance : "") + (v.measure_point ? " · " + v.measure_point : "");
          valLines.push(el("div", { class: "t-meta", style: "margin-top:4px;color:#0c6b5e" }, el("bdi", { dir: "auto", class: "bidi" }, txt)));
          if (v.source_model || v.source_page) {
            valLines.push(el("div", { class: "t-meta", style: "margin-top:2px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, "من موديل " + (v.source_model || "") + (v.source_page ? " · " + v.source_page : ""))));
          }
        }
      }
      const head = el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, pl.display_section_ar || ((pl.brand ? pl.brand + " — " : "") + (pl.name || pl.platform_id || ""))));
      const warn = el("div", { class: "t-meta", style: "margin-top:6px;color:#9a6200" }, el("bdi", { dir: "auto", class: "bidi" }, warnAr));
      const evid = pl.evidence ? el("div", { class: "t-meta", style: "margin-top:8px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, pl.evidence)) : null;
      const basis = pl.evidence ? el("div", { class: "t-meta", style: "margin-top:10px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, "الأساس: " + pl.evidence)) : null;
      return el("div", { class: "ds-card", style: "padding:18px;margin-bottom:10px;border-right:4px solid #b98a00;background:#fffdf6" }, head, warn, ...valLines, evid, basis);
    });
    const myCurves = CURVES.filter((c) => {
      const a = norm(c.model), b = norm(model);
      return a && b && (a === b || b.includes(a) || a.includes(b));
    });
    const curveCards = myCurves.length ? [el("div", { class: "t-section", style: "margin:22px 0 10px" }, "منحنيات الحرارة — من دليل الموديل")] : [];
    for (const cv of myCurves) {
      curveCards.push(el("div", { class: "ds-card", style: "padding:16px;margin-bottom:10px" },
        el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, cv.type + (cv.point ? " · " + cv.point : ""))),
        el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" },
          arNum(cv.points.length) + " نقطة · " + (cv.value_unit || "") + (cv.has_voltage ? " + جهد" : "") + (cv.page ? " · ص " + cv.page : ""))),
        el("button", { class: "btn sm primary", style: "margin-top:10px", onclick: () => openCurve(cv) }, "افتح الجدول")));
    }
    out.replaceChildren(
      el("div", { class: "row", style: "gap:8px;align-items:center;margin:14px 0 10px" },
        el("button", { class: "btn sm ghost", onclick: () => { out.replaceChildren(); listWrap.hidden = false; drawList(""); window.scrollTo(0, 0); } }, "رجوع"),
        el("div", { class: "t-title", style: "flex:1;line-height:1.5" }, el("bdi", { dir: "auto", class: "bidi" }, model))),
      (() => {
        const fams = (e && e.thermostat_families) || [];
        const fam = fams.find((f) => (f.family || "").split("/").map((x) => norm(x)).filter((x) => x.length > 2).some((x) => norm(model).includes(x)));
        if (!fam) return null;
        return el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;padding:14px;margin-bottom:12px;background:#fff7e6;border-color:#f0d9a8", onclick: () => openThermostatFamilies([fam]) },
          el("div", { class: "t-title", style: "font-size:15px" }, el("bdi", { dir: "auto", class: "bidi" }, "الموديل ده من عائلة " + (fam.family || ""))),
          el("div", { class: "t-meta", style: "margin-top:6px;color:#8a6200" }, el("bdi", { dir: "auto", class: "bidi" }, "موديلات العيلة مش بدايل لبعض — اضغط تشوف شرح الكود.")));
      })(),
      al ? el("div", { class: "ds-card", style: "padding:16px;margin-bottom:12px" },
        el("div", { class: "t-meta" }, el("bdi", { dir: "auto", class: "bidi" }, "موديل سوق مصري · " + (al.brand || "") + " · " + (al.type || ""))),
        al.owner_manual ? el("div", { class: "t-meta", style: "margin-top:6px" }, "دليل المالك: ", el("a", { href: al.owner_manual, target: "_blank", rel: "noopener", style: "color:#0c6b5e" }, "افتح الدليل")) : el("div", { class: "t-meta", style: "margin-top:6px" }, "دليل المالك: مش متاح"),
        el("div", { class: "t-meta", style: "margin-top:4px;color:#9a6200" }, al.service_manual_status === "not_public" ? "دليل الخدمة: مش منشور" : "دليل الخدمة: " + (al.service_manual_status || "—")),
        al.service_manual_note ? el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, al.service_manual_note)) : null) : null,
      mv && mv.basis ? el("div", { class: "t-meta", style: "margin:0 0 10px;color:#0c5a4f;background:#eef7f4;border-radius:10px;padding:9px 11px" },
        el("bdi", { dir: "auto", class: "bidi" }, "المستند اللي أثبت فولت الموديل ده: " + cleanDoc(mv.basis) + (mv.class === "us" ? " — موديل سوق أمريكي" : mv.class === "eu" ? " — موديل سوق 220–240 فولت" : ""))) : null,
      el("div", { class: "t-section", style: "margin:6px 0 10px" }, "قايمة المكوّنات — من دليل الموديل"),
      ...compCards,
      (() => {
        const g = groupOf.get(norm(model));
        if (!g) return null;
        const others = (g.models || []).filter((m) => norm(m) !== norm(model));
        return el("div", { class: "ds-card", style: "padding:16px;margin-bottom:10px" },
          el("div", { class: "t-title" }, "موديلات اتذكرت في نفس الدليل"),
          g.basis ? el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, g.basis)) : null,
          el("div", { class: "t-meta", style: "margin-top:8px;color:#9a6200" }, "المجموعة للعرض والتنقّل بس — مفيش قيمة بتتشارك بين موديلاتها"),
          g.note ? el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, g.note)) : null,
          ...others.map((m) => el("button", { class: "btn ghost block", style: "margin-top:8px", onclick: () => showModel(m) },
            "موديل ", el("bdi", { dir: "ltr", class: "bidi" }, m))));
      })(),
      ...curveCards,
      (pls.length && !pls.some((pl) => pl.display_section_ar)) ? el("div", { class: "t-section", style: "margin:22px 0 10px" }, "قيم المنصة اللي الموديل ده بيستخدمها") : null,
      ...platCards);
    window.scrollTo(0, 0);
  };
  const listBox = el("div", {});
  const drawList = (q) => {
    const nq = norm(q || "");
    const match = (m) => !nq || norm((byModel.get(m) || {}).label || m).includes(nq) || norm(m).includes(nq);
    const row = (m) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => showModel(m) },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title", style: "line-height:1.5" }, el("bdi", { dir: "auto", class: "bidi" }, (byModel.get(m) || {}).label || m)),
        el("div", { class: "t-meta", style: "margin-top:4px" }, arNum(((byModel.get(m) || {}).n) || 0) + " مكوّن")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }));
    const withComps = models.filter((m) => (((byModel.get(m) || {}).n) || 0) > 0 && match(m));
    const refOnly = models.filter((m) => !((((byModel.get(m) || {}).n) || 0) > 0) && match(m));
    listBox.replaceChildren(
      el("div", { class: "t-meta", style: "margin-bottom:10px" }, arNum(withComps.length) + " موديل عليه مكوّنات موثقة"),
      ...withComps.map(row),
      refOnly.length ? el("div", { class: "t-section", style: "margin:18px 0 10px" }, "موديلات من طبقات المنصة والمنحنيات — من غير مكوّنات · " + arNum(refOnly.length)) : null,
      ...refOnly.map(row));
  };
  const search = el("input", { placeholder: "اكتب اسم الموديل", oninput: (ev) => drawList(ev.target.value) });
  const searchWrap = el("div", { class: "search" }, search);
  const listWrap = el("div", {});
  /* أرقام المكتبة: من نفس ملف الفهرس، والعنوان بيوصف اللي تحته بالظبط */
  const CNT = LI.counts || {};
  const nWithComps = models.filter((m) => (((byModel.get(m) || {}).n) || 0) > 0).length;
  const nDevModels = CNT.device_models || 0;
  const nDocOnly = 0;
  const nModelsUnique = CNT.unique_models || nDevModels || nWithComps;
  const nFam = CNT.family_models || 0;
  const nSingle = CNT.single_models || 0;
  const countCard = el("div", { class: "ds-card", style: "padding:16px;margin-bottom:10px" },
    el("div", { class: "t-title" }, arNum(CNT.components || 0) + " مكوّن موثّق"),
    el("div", { class: "t-meta", style: "margin-top:6px" }, arNum(nModelsUnique) + " موديل" +
      (nFam || nSingle ? " — " + arNum(nFam) + " عائلة FAM و" + arNum(nSingle) + " موديل فردي" : "")),
    CNT.specs ? el("div", { class: "t-meta", style: "margin-top:4px" }, arNum(CNT.specs) + " قيمة ومواصفة مسجّلة في الأدلة") : null,
    nDocOnly ? el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" }, "+" + arNum(nDocOnly) + " موديل ذُكر في دليل مكوّناته من غير صف جهاز — ظاهرين في القايمة تحت") : null);
  page.replaceChildren(appbar("المكوّنات", devKey ? "#/diag/s/" + devKey : "#/diag"),
    el("div", { class: "t-meta", style: "margin:-2px 0 10px" }, "اختار الموديل تشوف مكوّناته وقيم القياس"),
    listWrap);
  listWrap.append(
    countCard,
    FAMILIES.length ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => openFamilies(FAMILIES) },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title" }, "عائلات الحساسات"),
        el("div", { class: "t-meta", style: "margin-top:4px" }, arNum(FAMILIES.length) + " عائلة — كل واحدة برقمها")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })) : null,
    (e && (e.thermostat_families || []).length) ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => openThermostatFamilies(e.thermostat_families) },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title" }, "عائلات الترموستات"),
        el("div", { class: "t-meta", style: "margin-top:4px" }, "شرح كود العائلة — وموديلاتها مش بدايل لبعض")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })) : null,
    (G.groups || []).length ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => openGroups(G) },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title" }, "موديلات اتذكرت في نفس الدليل"),
        el("div", { class: "t-meta", style: "margin-top:4px" }, arNum((G.groups || []).length) + " مجموعة — للعرض والتنقّل بس، مفيش قيمة بتتشارك بين موديلاتها")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })) : null,
    PLATFORM_CURVES.length ? el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => openPlatformCurves(PLATFORM_CURVES) },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title" }, "منحنيات المنصة"),
        el("div", { class: "t-meta", style: "margin-top:4px" }, arNum(PLATFORM_CURVES.length) + " منحنى مش مربوط بموديل")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' })) : null,
    searchWrap, listBox);
  page.append(out);
  drawList("");
  return page;
}

/* سطر فيه عربي ولاتيني/أرقام: كل مقطع لاتيني بيتعزل لوحده عشان الترتيب ما يتقلبش */
const mixedLine = (text, cls) => {
  const raw = String(text || "");
  const parts = raw.split(/([A-Za-z0-9][A-Za-z0-9\s→\-–−.()·+,/]*[A-Za-z0-9)°]|[A-Za-z0-9])/g);
  const span = el("span", { class: cls || "t-meta" });
  for (const part of parts) {
    if (!part) continue;
    if (/^[A-Za-z0-9]/.test(part)) span.append(el("bdi", { dir: "ltr", class: "bidi" }, part));
    else span.append(document.createTextNode(part));
  }
  return span;
};

/* عائلات الترموستات: شرح الكود + تحذير إن موديلات العيلة مش بدايل لبعض */
function openThermostatFamilies(fams) {
  openSheet("عائلات الترموستات", "شرح للكود — مش قيمة قياس لموديل", () => el("div", {},
    ...(fams || []).map((f) => el("div", { class: "ds-card", style: "padding:16px;margin-bottom:10px" },
      el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, f.family || "")),
      el("div", { class: "t-meta", style: "margin-top:8px;color:#8a6200;background:#fff7e6;padding:10px;border-radius:10px;font-weight:700" },
        el("bdi", { dir: "auto", class: "bidi" }, "موديلات العيلة مش بدايل لبعض — الفرق في نقطة الفصل، والتركيب الغلط عطل مش بديل.")),
      ...(f.rules_ar || []).map((r) => el("div", { style: "margin-top:8px;color:var(--mut)" }, mixedLine(r))),
      ...Object.entries(f.letter_meaning || {}).map(([k, v]) => el("div", { class: "t-meta", style: "margin-top:6px" },
        el("b", {}, el("bdi", { dir: "ltr", class: "bidi" }, k)), " — ", el("bdi", { dir: "auto", class: "bidi" }, String(v)))),
      f.number_meaning ? el("div", { style: "margin-top:8px" }, mixedLine(f.number_meaning)) : null,
      f.suffix_meaning ? el("div", { style: "margin-top:6px" }, mixedLine(f.suffix_meaning)) : null,
      f.switch_point_ar ? el("div", { style: "margin-top:6px" }, mixedLine("نقطة التوصيل: " + f.switch_point_ar)) : null,
      f.terminals_ar ? el("div", { style: "margin-top:6px" }, mixedLine(f.terminals_ar)) : null,
      f.contact_rating_ar ? el("div", { style: "margin-top:6px" }, mixedLine(f.contact_rating_ar)) : null,
      ...Object.entries(f.ranges || {}).map(([k, v]) => el("div", { class: "t-meta", style: "margin-top:6px" },
        el("bdi", { dir: "ltr", class: "bidi" }, k), " — ", el("bdi", { dir: "auto", class: "bidi" }, String(v)))),
      f.source ? el("div", { class: "t-meta", style: "margin-top:10px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, "المصدر: " + f.source)) : null))));
}

/* مجموعات الموديلات: عرض وتنقّل بس — ممنوع أي قيمة تتسرّب من موديل لموديل جواها */
function openGroups(G) {
  const box = el("div", {});
  const draw = (q) => {
    const nq = norm(q || "");
    const items = (G.groups || []).filter((g) => !nq || (g.models || []).some((m) => norm(m).includes(nq)) || norm(g.brand).includes(nq));
    box.replaceChildren(
      el("div", { class: "t-meta", style: "margin-bottom:10px" }, arNum(items.length) + " مجموعة"),
      ...(items.length ? items.slice(0, 120).map((g) => el("div", { class: "ds-card", style: "padding:16px;margin-bottom:10px" },
        el("div", { class: "t-title" }, el("bdi", { dir: "auto", class: "bidi" }, g.brand || "—")),
        el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, g.basis || "")),
        g.note ? el("div", { class: "t-meta", style: "margin-top:4px;color:var(--mut)" }, el("bdi", { dir: "auto", class: "bidi" }, g.note)) : null,
        el("div", { class: "t-meta", style: "margin-top:8px" }, arNum((g.models || []).length) + " موديل"),
        ...(g.models || []).map((m) => el("div", { class: "t-meta", style: "margin-top:2px" }, el("bdi", { dir: "ltr", class: "bidi" }, m))))) : [emptyState("مفيش مجموعة بالكلمة دي.")]));
  };
  const search = el("input", { placeholder: "اكتب موديل أو ماركة", oninput: (ev) => draw(ev.target.value) });
  draw("");
  openSheet("موديلات اتذكرت في نفس الدليل", "المجموعة للعرض والتنقّل بس — مفيش قيمة بتتشارك بين موديلاتها", () => el("div", {}, el("div", { class: "search" }, search), box));
}

/* ---------- المدارس: إحنا واقفين فين مع كل ماركة ---------- */
export async function renderDiagSchools() {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  const bs = (e && e.brand_schools) || {};
  const brands = bs.brands || [];
  const testBrands = ((e && e.test_modes) || []).map((t) => norm(t.brand));
  const LI2 = (await kbLibIndex()) || { devices: [] };
  const lib = [];
  for (const dv of (LI2.devices || [])) for (const mm of (dv.models || [])) lib.push({ model: mm.m, found_in: [mm.m] });
  const codesByBrand = new Map();
  const ki = await kbIndex();
  for (const row of ((ki && ki.rows) || [])) codesByBrand.set(norm(row.b), (codesByBrand.get(norm(row.b)) || 0) + 1);
  const modelsByBrand = new Map();
  for (const c of lib) {
    for (const m of (c.found_in && c.found_in.length ? c.found_in : [c.model])) {
      const nm = norm(String(m || ""));
      if (!nm) continue;
      for (const b of brands) {
        const nb = norm(b.brand);
        if (nb && nm.includes(nb)) {
          if (!modelsByBrand.has(nb)) modelsByBrand.set(nb, new Set());
          modelsByBrand.get(nb).add(nm);
          break;
        }
      }
    }
  }
  const rows = brands.map((b) => {
    const nb = norm(b.brand);
    const comps = (modelsByBrand.get(nb) || new Set()).size;
    const codes = codesByBrand.get(nb) || 0;
    const tests = testBrands.filter((t) => t && t === nb).length;
    const missing = [];
    if (!comps) missing.push("مكوّنات وقيم قياس");
    if (!tests) missing.push("بروتوكول تست");
    if (!codes) missing.push("أكواد أعطال");
    return { b, comps, codes, tests, missing };
  });
  const card = (r) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right;margin-bottom:10px;padding:18px", onclick: () => openSheet(r.b.brand || "", r.b.school || "", () => el("div", {},
    r.b.gateway ? el("div", { class: "t-meta", style: "margin-bottom:8px" }, el("bdi", { dir: "auto", class: "bidi" }, "البوابة: " + r.b.gateway)) : null,
    r.b.access ? el("div", { class: "t-meta", style: "margin-bottom:8px" }, el("bdi", { dir: "auto", class: "bidi" }, "الوصول: " + r.b.access)) : null,
    r.b.doc_quality_note ? el("div", { class: "t-meta", style: "margin-bottom:8px;color:#0c6b5e" }, el("bdi", { dir: "auto", class: "bidi" }, r.b.doc_quality_note)) : null,
    el("div", { class: "t-meta", style: "margin-bottom:4px" }, "عندنا: " + arNum(r.comps) + " موديل بمكوّنات · " + arNum(r.codes) + " كود · " + arNum(r.tests) + " بروتوكول تست"),
    el("div", { class: "t-meta", style: "margin-bottom:8px;color:" + (r.missing.length ? "#9a6200" : "#0c6b5e") }, r.missing.length ? "ناقص: " + r.missing.join(" · ") : "مكتمل على قالب الدليل الكامل"),
    r.b.portal_url ? el("div", { class: "t-meta", dir: "ltr", style: "margin-top:8px;color:var(--mut);word-break:break-all" }, r.b.portal_url) : null)) },
    el("div", { class: "t-title" }, r.b.brand || "—"),
    el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" }, r.b.school || "")),
    el("div", { class: "t-meta", style: "margin-top:6px" }, arNum(r.comps) + " موديل · " + arNum(r.codes) + " كود · " + arNum(r.tests) + " تست"),
    el("div", { class: "t-meta", style: "margin-top:4px;color:" + (r.missing.length ? "#9a6200" : "#0c6b5e") }, r.missing.length ? "ناقص: " + r.missing.join(" · ") : "مكتمل"));
  const ready = rows.filter((r) => !r.missing.length).length;
  page.replaceChildren(appbar("المدارس", "#/diag"),
    el("div", { class: "t-meta", style: "margin:-2px 0 12px" }, arNum(rows.length) + " ماركة · " + arNum(ready) + " مكتملة على قالب الدليل الكامل"),
    ...rows.map(card));
  return page;
}

/* ---------- أعطال دائرة التبريد ---------- */
const CF_LABELS = {
  definition_ar: "التعريف", causes_ar: "الأسباب", symptoms_ar: "الأعراض",
  distinguish_from_ar: "متلخبطش بينه وبين", confirm_without_gauges_ar: "تأكيد من غير جاجات",
  leak_detection_ar: "كشف التسريب", repair_ar: "الإصلاح", repair_detail_ar: "تفصيل الإصلاح",
  alternative_fix: "بديل (مش إجراء أساسي)", types_ar: "الأنواع", warnings_ar: "تحذيرات",
  warning_ar: "تحذير", caveat_ar: "تحفظ", service_valve_leak_causes_ar: "أسباب تسريب بلف الخدمة",
};
const arrText = (v) => (Array.isArray(v) ? v.filter(Boolean).join(" · ") : (typeof v === "object" && v ? Object.values(v).filter(Boolean).join(" · ") : String(v || "")));

export async function renderDiagCooling() {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  const cf = (e && e.cooling_faults) || {};
  const faults = cf.faults || [];
  const list = el("div", {});
  const detail = el("div", {});
  const show = (f) => {
    list.hidden = true;
    const rows = [];
    if (f.safety_warning) rows.push(el("div", { class: "ds-card", style: "background:#fdecec;border-right:4px solid #d64545;margin-bottom:12px" },
      el("div", { class: "t-title", style: "color:#b13232" }, "تنبيه سلامة"),
      el("div", { class: "t-meta", style: "margin-top:6px;color:#8f2222" }, el("bdi", { dir: "auto", class: "bidi" }, f.safety_warning))));
    if (f.distinguish_from_ar) rows.push(el("div", { class: "ds-card", style: "background:#fff7e6;border-right:4px solid #b98a00;margin-bottom:12px" },
      el("div", { class: "t-title", style: "color:#8a6200" }, "قبل أي إضافة شحنة"),
      el("div", { class: "t-meta", style: "margin-top:6px;color:#7a5600" }, el("bdi", { dir: "auto", class: "bidi" }, f.distinguish_from_ar))));
    for (const k of Object.keys(CF_LABELS)) {
      const v = f[k];
      if (!v || (Array.isArray(v) && !v.length)) continue;
      rows.push(el("div", { class: "ds-card", style: "margin-bottom:10px" },
        el("div", { class: "t-meta", style: "color:var(--mut)" }, CF_LABELS[k]),
        el("div", { class: "t-meta", style: "margin-top:4px;line-height:1.7" }, el("bdi", { dir: "auto", class: "bidi" }, arrText(v)))));
    }
    if (f.readings_ar) rows.push(el("div", { class: "ds-card", style: "margin-bottom:10px" },
      el("div", { class: "t-meta", style: "color:var(--mut)" }, "قراءات (مثال من مرجع فني)"),
      ...Object.values(f.readings_ar).filter(Boolean).map((x) => el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" }, String(x))))));
    if (f.pages) rows.push(el("div", { class: "t-meta", style: "margin-top:6px;color:var(--mut)" }, "المرجع: " + (cf.source || "") + " — ص " + (Array.isArray(f.pages) ? f.pages.join("، ") : f.pages)));
    detail.replaceChildren(
      el("div", { class: "row", style: "gap:8px;align-items:center;margin:0 0 12px" },
        el("button", { class: "btn sm ghost", onclick: () => { detail.replaceChildren(); list.hidden = false; } }, "رجوع"),
        el("div", { class: "t-title", style: "flex:1;line-height:1.5" }, el("bdi", { dir: "auto", class: "bidi" }, f.title_ar || ""))),
      ...rows);
  };
  list.replaceChildren(
    el("div", { class: "t-meta", style: "margin:-2px 0 10px" }, arNum(faults.length) + " عطل — دائرة التبريد والهواء"),
    cf.safety_warning ? el("div", { class: "ds-card", style: "background:#fdecec;border-right:4px solid #d64545;margin-bottom:14px" },
      el("div", { class: "t-title", style: "color:#b13232" }, "تنبيه سلامة"),
      el("div", { class: "t-meta", style: "margin-top:6px;color:#8f2222" }, el("bdi", { dir: "auto", class: "bidi" }, cf.safety_warning))) : null,
    ...faults.map((f) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => show(f) },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title", style: "line-height:1.5" }, el("bdi", { dir: "auto", class: "bidi" }, f.title_ar || "")),
        el("div", { class: "t-meta", style: "margin-top:4px" }, el("bdi", { dir: "auto", class: "bidi" }, f.group_ar || ""))),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }))));
  page.replaceChildren(appbar("دائرة التبريد", "#/diag"), list, detail);
  return page;
}

/* ---------- الجداول المرجعية ---------- */
export async function renderDiagTables() {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  const S = e ? e.S : (() => "");
  const list = (e && e.reference_tables) || [];
  page.replaceChildren(appbar("الجداول المرجعية", "#/diag"),
    el("div", { class: "t-meta", style: "margin:-2px 0 12px" }, "جداول جاهزة ترجع لها وأنت واقف على الجهاز"),
    ...list.map((t) => el("button", { class: "ds-card tap block mrow", style: "width:100%;text-align:right;margin-bottom:10px", onclick: () => { location.hash = "#/diag/ref/" + t.id; } },
      el("div", { class: "m-tx" },
        el("div", { class: "t-title", style: "line-height:1.5" }, el("bdi", { dir: "auto", class: "bidi" }, t.title_ar || t.id)),
        el("div", { class: "t-meta", style: "margin-top:4px" }, arNum((t.rows || []).length) + " صف")),
      el("span", { class: "m-go", html: '<svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>' }))));
  return page;
}

export async function renderDiagTable(id) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  const t = ((e && e.reference_tables) || []).find((x) => x.id === id);
  if (!t) { page.replaceChildren(appbar("الجداول المرجعية", "#/diag/ref"), emptyState("الجدول مش موجود.")); return page; }
  const cols = t.columns || [];
  const head = el("div", { class: "row", style: "gap:8px;padding:0 4px 8px;border-bottom:1px solid #e6ecea" },
    ...cols.map((c) => el("div", { class: "t-meta", style: "flex:1;min-width:0;color:var(--mut)" }, colLabel(c))));
  /* ترتيب العرض: لو فيه عمود حرارة رقمي، نرتّب تصاعديًا بالحرارة — القيم نفسها ما بتتغيّرش */
  const num = (v) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
  let rowsView = (t.rows || []).slice();
  const tempCol = cols.find((c) => /temp/i.test(c)) || (cols.length && rowsView.every((r) => num(r[cols[0]]) !== null) ? cols[0] : null);
  if (tempCol) rowsView = rowsView.slice().sort((a, b) => {
    const x = num(a[tempCol]), y = num(b[tempCol]);
    if (x === null) return 1;
    if (y === null) return -1;
    return x - y;
  });
  const body = rowsView.map((r, i) => el("div", { class: "row", style: "gap:8px;padding:9px 4px;" + (i % 2 ? "background:#f7faf9" : "") },
    ...cols.map((c) => el("div", { class: "t-meta", dir: "ltr", style: "flex:1;min-width:0;text-align:right" }, r[c] == null || r[c] === "" ? "—" : String(r[c])))));
  page.replaceChildren(appbar("الجداول المرجعية", "#/diag/ref"),
    el("div", { class: "t-title", style: "margin:-2px 0 8px;line-height:1.5" }, el("bdi", { dir: "auto", class: "bidi" }, t.title_ar || "")),
    (t.brand || t.model) ? el("div", { class: "t-meta", style: "margin-bottom:4px" }, [t.brand, t.model].filter(Boolean).join(" · ")) : null,
    t.component ? el("div", { class: "t-meta", style: "margin-bottom:10px" }, el("bdi", { dir: "auto", class: "bidi" }, t.component)) : null,
    el("div", { class: "ds-card", style: "padding:12px 8px" }, head, ...body),
    t.note ? el("div", { class: "t-meta", style: "margin-top:10px;color:#9a6200" }, el("bdi", { dir: "auto", class: "bidi" }, t.note)) : null,
    t.source ? el("div", { class: "t-meta", style: "margin-top:8px;color:var(--mut)" }, "المصدر: " + shortSource(t.source, t.source_page, ((e && e.brand_schools && e.brand_schools.brands) || []).map((b) => b.brand))) : null);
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
  const k = await kbExtra();
  const S = k ? k.S : (() => "");
  const all = Array.isArray(k && k.patterns) ? k.patterns : [];
  const byDev = new Map();
  for (const p of all) {
    const key = p.device_key || "other";
    if (!byDev.has(key)) byDev.set(key, []);
    byDev.get(key).push(p);
  }
  const devName = (k && k.devices[devKey] && S(k.devices[devKey].name)) || devKey || "";

  if (!devKey) {
    const rows = [...byDev.entries()].map(([key, list]) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:right", onclick: () => { location.hash = "#/diag/l/" + key; } },
      el("div", { class: "t-title" }, (k.devices || {})[key] ? S(k.devices[key].name) : key),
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
  const openPattern = (p) => openSheet(S(p.indicator) || "نمط اللمبات", devName, () => el("div", {},
    el("div", { class: "t-title" }, S(p.meaning_ar) || "—"),
    S(p.brand) ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الماركة: " + S(p.brand)) : null,
    S(p.check) ? el("div", { class: "t-meta", style: "margin-top:6px" }, "اتأكد: " + S(p.check)) : null,
    S(p.how_to_exit) ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الخروج من الوضع: " + S(p.how_to_exit)) : null,
    p.related_symptom_key ? el("button", { class: "btn primary block", style: "margin-top:14px", onclick: () => { location.hash = "#/diag/r/" + devKey + "/" + p.related_symptom_key; } }, "افتح الأسباب الممكنة") : null));
  page.replaceChildren(appbar("عندي لمبة بترمش", "#/diag/l"),
    el("div", { class: "t-title", style: "margin:-2px 0 6px" }, devName),
    el("div", { class: "t-meta", style: "margin-bottom:14px" }, "اختار الشكل اللي شبه اللي قدامك"),
    el("div", { class: "ds-grid" }, ...list.map((p) => el("button", { class: "ds-card tap block", style: "width:100%;text-align:center;padding:16px", onclick: () => openPattern(p) },
      el("div", { html: bulbIcon(p.pattern, p.color) }),
      el("div", { class: "t-meta", style: "margin-top:8px" }, S(p.meaning_ar) ? String(S(p.meaning_ar)).slice(0, 60) : (S(p.indicator) || ""))))));
  return page;
}

/* فهرس الأكواد: ماركة+كود → صفوف، بيتبني مرة واحدة فالكتابة بتبقى بحث مباشر */
export function buildCodeIndex(codes) {
  const m = new Map();
  for (const c of codes || []) {
    const key = (c.brand || c.b || "") + "|" + normCode(c.code || c.c);
    const hit = m.get(key);
    if (hit) hit.push(c); else m.set(key, [c]);
  }
  return m;
}

/* ---------- عندي كود ---------- */
/* البحث بيتم على الفهرس الخفيف (بيوصل أول حاجة)، والتفاصيل الكاملة
   (الخروج من الوضع · ملاحظة · الأسباب المرتبطة) بتتحمّل في الخلفية وتظهر أول ما توصل. */
/* نفس الكود بيتكرر في أكواد أجهزة مختلفة بنفس الماركة — فالفني بيختار جهازه،
   والقايمة بتتقسم بمجموعات باسم كل جهاز عشان أول كارت يبقى بتاع جهازه. */
const DEVPREF = "ec_diag_dev";
function readDevPref() {
  try { const p = JSON.parse(localStorage.getItem(DEVPREF) || "{}"); return p && typeof p === "object" ? p : {}; } catch (_) { return {}; }
}
function writeDevPref(brand, dev) {
  try { const p = readDevPref(); if (dev) p[brand] = dev; else delete p[brand]; localStorage.setItem(DEVPREF, JSON.stringify(p)); } catch (_) {}
}

export async function renderDiagCode(brand, code, dev) {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const ki = await kbIndex();
  if (!ki) return el("div", { class: "page" }, appbar("عندي كود", "#/diag"), emptyState("فهرس الأكواد مش محمّل — نزّل المكتبة."));
  const rows = ki.rows;
  const codeIndex = buildCodeIndex(rows);
  const brands = [...new Set(rows.map((r) => r.b).filter(Boolean))].sort();
  const out = el("div", {});
  let heavyIdx = null, extraCause = null;
  const brandSel = el("select", {}, el("option", { value: "" }, "اختار الماركة"), ...brands.map((b) => el("option", { value: b }, b)));
  const devSel = el("select", {}, el("option", { value: "" }, "كل الأجهزة"));
  const codeInput = el("input", { dir: "ltr", placeholder: "اكتب الكود (مثال: E15)", value: code || "" });
  if (brand && brands.includes(brand)) brandSel.value = brand;
  const wantDev = decodeURIComponent(String(dev || ""));

  /* أجهزة الماركة اللي ليها أكواد في الفهرس — مفيش جهاز مخترع */
  const fillDevices = (keep) => {
    const list = [];
    for (const r of rows) {
      if (r.b !== brandSel.value) continue;
      const n = String(r.d || "").trim();
      if (n && !list.includes(n)) list.push(n);
    }
    devSel.replaceChildren(el("option", { value: "" }, "كل الأجهزة"), ...list.map((n) => el("option", { value: n }, n)));
    const want = keep || wantDev || readDevPref()[brandSel.value] || "";
    devSel.value = list.includes(want) ? want : "";
  };

  const card = (c, showDev) => {
    const hv = heavyIdx ? (heavyIdx.get(brandSel.value + "|" + normCode(codeInput.value)) || []) : [];
    const h = hv.find((x) => normCode(x.code) === normCode(c.c)) || null;
    const ids = (c.cs && c.cs.length) ? c.cs : (h ? (h.causes || []) : []);
    const names = ids.map((id) => (extraCause && extraCause[id]) || "").filter(Boolean);
    const fieldSrc = /مصدر ميداني/.test(String(c.nt || "") + " " + String((h && h.note) || ""));
    return el("div", { class: "ds-card", style: fieldSrc ? "background:#fffdf6;border-right:4px solid #b98a00" : (c.f === 0 ? "background:#eef7f5" : "") },
      el("div", { class: "t-title", dir: "ltr", style: "text-align:right" }, c.c),
      showDev ? el("div", { class: "t-meta", style: "margin-top:2px" }, el("bdi", { dir: "auto", class: "bidi" }, c.d || "غير واضح")) : null,
      el("div", { class: "t-title", style: "margin-top:8px" }, el("bdi", { dir: "auto", class: "bidi" }, c.m || "غير واضح")),
      c.f === 0 ? el("div", { class: "t-meta", style: "margin-top:6px;color:#0c6b5e" }, "ده مش عطل") : null,
      (c.x || (h && h.how_to_exit)) ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الخروج من الوضع: " + (c.x || h.how_to_exit)) : null,
      (!fieldSrc && (c.nt || (h && h.note))) ? el("div", { class: "t-meta", style: "margin-top:6px;color:#9a6200" }, (c.nt || h.note)) : null,
      fieldSrc ? el("div", { class: "t-meta", style: "margin-top:6px;color:#8a6200" }, "مصدر ميداني — راجع مع دليل الصانع قبل الحكم") : null,
      (c.ma || (h && h.machine_action)) ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الجهاز بيعمل إيه: " + (c.ma || h.machine_action)) : null,
      (c.rs || (h && h.reset)) ? el("div", { class: "t-meta", style: "margin-top:6px" }, "إعادة الضبط: " + (c.rs || h.reset)) : null,
      names.length ? el("div", { class: "t-meta", style: "margin-top:6px" }, "الأسباب المرتبطة: " + names.join(" · ")) : null);
  };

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
    /* مجموعة لكل جهاز — ترتيب الصفوف جوه المجموعة زي ما الباندل مرتّبها */
    const chosen = devSel.value;
    const groups = [];
    for (const c of hits) {
      const name = String(c.d || "").trim();
      let g = groups.find((x) => x.name === name);
      if (!g) { g = { name, rows: [] }; groups.push(g); }
      g.rows.push(c);
    }
    const gi = chosen ? groups.findIndex((g) => g.name === chosen) : -1;
    if (gi > 0) groups.unshift(groups.splice(gi, 1)[0]);
    const many = groups.length > 1;
    out.replaceChildren(
      many ? el("div", { class: "t-meta", style: "margin:2px 0 6px" }, "نفس الكود متسجل في " + arCount(groups.length, "dev") + " — شوف اسم الجهاز فوق كل مجموعة") : null,
      ...groups.map((g) => el("div", {},
        (many || chosen) ? el("div", { class: "t-section" },
          el("bdi", { dir: "auto", class: "bidi" }, g.name || "غير واضح"),
          (chosen && g.name === chosen) ? el("span", { style: "font-weight:700;color:#0c6b5e" }, " · جهازك") : null) : null,
        ...g.rows.map((c) => card(c, !(many || chosen))))));
  };
  codeInput.addEventListener("input", run);
  brandSel.addEventListener("change", () => { fillDevices(); run(); });
  devSel.addEventListener("change", () => { writeDevPref(brandSel.value, devSel.value); run(); });
  fillDevices();
  page.replaceChildren(appbar("عندي كود", "#/diag"),
    el("div", { class: "grid2" },
      el("div", { class: "field" }, el("label", {}, "الماركة"), brandSel),
      el("div", { class: "field" }, el("label", {}, "الجهاز"), devSel)),
    el("div", { class: "field" }, el("label", {}, "الكود"), codeInput), out);
  if (code) run();
  kbExtra().then((e) => {
    if (!e) return;
    extraCause = {};
    const ids = Object.keys(e.causes || {});
    for (let i = 0; i < ids.length; i++) {
      const ref = e.causes[ids[i]];
      const name = typeof ref === "number" ? (e.s[ref] || "") : String(ref || "");
      if (name) extraCause[ids[i]] = name;
    }
    if (brandSel.value && codeInput.value.trim()) run();
  });
  kbCodes().then((k) => {
    if (!k) return;
    heavyIdx = buildCodeIndex(k.codes || []);
    if (brandSel.value && codeInput.value.trim()) run();
  });
  return page;
}

/* ---------- المساعد: محادثة مع الفني ---------- */
/* كل الردود من الباندل. مفيش تشخيص نهائي من غير قياس يأكده. */

/* اسم قصير للجهاز من اسمه نفسه (اللي قبل القوس) */
const shortDev = (name) => String(name || "").split("(")[0].split("/")[0].trim();

export async function renderDiagChatPicker() {
  const page = el("div", { class: "page" }, loadingState("جاري التحميل…"));
  const e = await kbExtra();
  if (!e) return el("div", { class: "page" }, appbar("المساعد", "#/diag"), emptyState("قاعدة التشخيص مش محمّلة."));
  const S = e.S;
  const devices = Object.keys(e.devices).map((key) => ({ key, name: S(e.devices[key].name) }));
  const feed = el("div", { class: "chat-feed" });
  const input = el("input", { placeholder: "تلاجة · غسالة · بوتاجاز · ميكروويف…", dir: "auto" });
  const go = el("button", { class: "chat-send" }, "افتح");
  const bar = el("div", { class: "chat-bar" }, input, go);

  const say = (text) => {
    for (const part of splitBubbles(text)) feed.append(el("div", { class: "chat-b bot" }, el("bdi", { dir: "auto", class: "bidi" }, part)));
    feed.scrollTop = feed.scrollHeight;
  };
  const chips = (list) => {
    const b = el("div", { class: "chat-b bot" }, list.map((c) => el("button", { class: "chat-opt", onclick: () => c.run() },
      el("bdi", { dir: "auto", class: "bidi" }, c.label))));
    feed.append(b); feed.scrollTop = feed.scrollHeight;
  };

  const open = (key) => { location.hash = "#/diag/chat/" + key; };

  const submit = () => {
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    feed.append(el("div", { class: "chat-b me" }, el("bdi", { dir: "auto", class: "bidi" }, text)));
    const m = matchDevice(text, devices);
    if (m.key && !m.ambiguous) { open(m.key); return; }
    if (m.ambiguous) {
      const names = m.candidates.map((c) => shortDev(c.name));
      say("تقصد " + names.slice(0, 2).join(" ولا ") + "؟");
      chips(m.candidates.map((c) => ({ label: shortDev(c.name), run: () => open(c.key) })));
      return;
    }
    say("مش لاقي جهاز بالاسم ده. اختار من القائمة تحت، أو اكتبه تاني.");
  };
  go.addEventListener("click", submit);
  input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") submit(); });

  say("اكتب اسم الجهاز وأنا أفتحه.");
  page.replaceChildren(appbar("المساعد", "#/diag"),
    el("div", { class: "t-meta", style: "margin:-2px 0 8px" }, "المساعد بيسأل ويقيس معاك — من بيانات الخدمة"),
    feed, bar);
  page.style.paddingBottom = "74px";
  return page;
}

export async function renderDiagChat(devKey) {
  const page = el("div", { class: "page", style: "padding-bottom:74px" }, loadingState("جاري التحميل…"));
  const d = await kbDev(devKey);
  if (!d) {
    const off = (typeof navigator !== "undefined" && navigator.onLine === false);
    return el("div", { class: "page" }, appbar("المساعد", "#/diag"),
      emptyState(off ? "الجهاز ده محتاج يتفتح مرة واحدة والنت شغال — بعد كده بيشتغل من غير نت." : "محتاج نت… جرّب تاني"));
  }
  const devName = d.device || "";
  const index = buildIndex(d.symptoms);
  const devNames = (DEVICE_ALIAS[devKey] || [devName]).filter(Boolean);
  const midx = buildMeasureIndex(await kbMeasure());

  const feed = el("div", { class: "chat-feed" });
  const input = el("input", { placeholder: "اكتب هنا…", dir: "auto" });
  const sendBtn = el("button", { class: "chat-send" }, "إرسال");
  const bar = el("div", { class: "chat-bar" }, input, sendBtn);

  const st = { stage: "complaint", hypotheses: [], ruledOut: new Set(), confirmed: null, asked: 0, symptom: null };

  const scroll = () => { feed.scrollTop = feed.scrollHeight; };
  /* فقاعة = سطر أو سطرين: النص الطويل بيتقسم رسايل قصيرة */
  const say = (text, kind) => {
    let last = null;
    for (const part of splitBubbles(text)) {
      last = el("div", { class: "chat-b " + (kind || "bot") }, el("bdi", { dir: "auto", class: "bidi" }, part));
      feed.append(last);
    }
    scroll(); return last;
  };
  const sayNodes = (nodes) => { const b = el("div", { class: "chat-b bot" }, ...nodes); feed.append(b); scroll(); return b; };
  const me = (text) => { const b = el("div", { class: "chat-b me" }, el("bdi", { dir: "auto", class: "bidi" }, text)); feed.append(b); scroll(); };
  /* سؤال + أزراره في نفس الفقاعة */
  const ask = (question, options) => sayNodes([
    el("bdi", { dir: "auto", class: "bidi" }, question),
    ...options.map((o) => el("button", { class: "chat-opt", onclick: () => { me(o.label); o.run(); } },
      el("bdi", { dir: "auto", class: "bidi" }, o.label))),
  ]);

  /* القياس المتاح لسبب: موديل (لو موديل مختار) أو قيمة عيلة/دليل بنفس الجهاز */
  const measureFor = (cause) => {
    const hits = measuresFor(midx, devNames, causeTypes(cause), null);
    return (hits.model[0] || hits.family[0] || hits.document[0] || null);
  };

  /* بلوك القيمة: التير الأول — ممنوع قيمة من غير تير */
  const valueBlock = (m) => {
    if (!m) return el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, "مفيش قيمة معتمدة للموديل ده."));
    const v = m.value + (m.unit && m.unit !== "—" ? " " + m.unit : "");
    const tier = m.tier || (m.level === "model" ? "model" : "reference");
    const vc = m.vclass || "unknown";
    let head, cls = "cc-l", note = null;
    if (tier === "model" && vc === "us") {
      head = "قيمة من دليل موديل أمريكي (110–120 فولت) — مش قراءة متوقعة لموديل مصري: " + v;
      cls = "cc-l cc-warn";
    } else if (tier === "model") {
      head = "قيمة الموديل ده من دليل خدمته: " + v;
    } else if (m.level === "document") {
      head = "مرجع يدوي من الدليل (مش مواصفة موديل): " + v;
      cls = "cc-l cc-warn";
    } else {
      head = "مرجع من نفس العائلة (مش موديلك): " + v;
      cls = "cc-l cc-warn";
    }
    if (tier === "model" && m.vbasis) note = "المستند اللي أثبت الفولت: " + m.vbasis;
    else if (tier === "model" && vc === "unknown") note = m.vnote || "جهد دليل المصدر مش مثبت — مقفول.";
    else if (tier !== "model") note = m.why || "قارنها بقياسك قبل ما تحكم — مش مواصفة موديلك.";
    return el("div", { class: cls },
      el("div", null, el("bdi", { dir: "auto", class: "bidi" }, head)),
      note ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, note)) : null);
  };

  /* كارت مقروء: عنوان + سطر اختبار واحد + زرار «تفاصيل» — التفاصيل مش مفرودة */
  const card = (h, i) => {
    const m = h.measure;
    let one = String(h.cause.check || "").split(/[.؟]/)[0].trim();
    if (one.length > 58) { const cut = one.lastIndexOf(" ", 58); one = one.slice(0, cut > 34 ? cut : 58).trim() + "…"; }
    const more = el("div", { class: "cc-more", hidden: true },
      valueBlock(m),
      m && m.point ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, "نقطة القياس: " + m.point)) : null,
      m && m.tolerance ? el("div", { class: "cc-l" }, el("bdi", { dir: "auto", class: "bidi" }, ((m.tier === "model" && m.vclass !== "us") ? "المدى: " : "المدى في المرجع: ") + m.tolerance)) : null,
      m ? el("div", { class: "cc-s" }, el("bdi", { dir: "auto", class: "bidi" }, [m.type, m.brand, m.model, m.page].filter(Boolean).join(" · "))) : null,
      h.cause.check ? el("div", { class: "cc-c" }, el("bdi", { dir: "auto", class: "bidi" }, h.cause.check)) : null);
    const btn = el("button", { class: "cc-btn", onclick: () => { more.hidden = !more.hidden; btn.textContent = more.hidden ? "تفاصيل" : "إخفاء"; } }, "تفاصيل");
    return el("div", { class: "chat-card" },
      el("div", { class: "cc-k" }, "احتمال " + arNum(i + 1)),
      el("div", { class: "cc-t" }, el("bdi", { dir: "auto", class: "bidi" }, h.cause.cause || "")),
      one ? el("div", { class: "cc-one" }, el("bdi", { dir: "auto", class: "bidi" }, "اختبر: " + one)) : null,
      btn, more);
  };

  const showHypotheses = () => {
    const list = st.hypotheses.slice(0, 5);
    if (!list.length) { say("مفيش احتمال واضح من البيانات. اكتب الشكوى بشكل تاني أو استخدم «عندي عَرَض»."); return; }
    say("أقرب " + arNum(list.length) + " احتمال — مش تشخيص، وكل واحد محتاج قياس يأكده.");
    list.forEach((h, i) => {
      const m = measureFor(h.cause);
      h.measure = m;
      const judgeable = m && m.tier === "model" && m.vclass !== "us";
      h.range = judgeable ? parseRange(m.tolerance, m.value) : null;
      feed.append(el("div", { class: "chat-b bot", style: "padding:0;background:transparent;box-shadow:none" }, card(h, i)));
      scroll();
    });
    ask("ابعتلي القراءة اللي طلعت، أو دوس:", [
      { label: "طبيعي", run: () => handleReading("طبيعي") },
      { label: "تالف", run: () => handleReading("تالف") },
      { label: "مقدرتش أقيس", run: () => handleReading("مقدرتش أقيس") },
    ]);
    st.stage = "reading";
  };

  const askQuestion = () => {
    const sy = d.symptoms.find((x) => x.symptom_key === st.symptom);
    const qs = (sy && sy.questions) || [];
    const q = qs[st.asked];
    if (!q) { showHypotheses(); return; }
    st.asked++;
    ask(q.question, (q.options || []).map((o) => ({ label: o.option, run: () => applyAnswer(o) })));
    st.stage = "question";
    st.currentQuestion = q;
  };

  const applyAnswer = (o) => {
    const drop = new Set(o.eliminates || []);
    st.hypotheses = st.hypotheses.filter((h) => !drop.has(h.cause.id));
    if (st.asked < 3 && st.hypotheses.length > 2) { askQuestion(); return; }
    showHypotheses();
  };

  const startFromSymptom = (name) => {
    const sy = d.symptoms.find((s) => (s.symptom_colloquial || s.symptom) === name);
    if (!sy) return;
    st.symptom = sy.symptom_key;
    st.hypotheses = (sy.causes || []).map((c) => ({ cause: c }));
    if (st.hypotheses.length > 2) askQuestion(); else showHypotheses();
  };

  const handleComplaint = (text) => {
    const r = matchComplaint(text, index);
    /* ضعيفة: مسألش وأخمّن — نسأل «قصدك إيه؟» */
    if (r.weak) {
      const cands = r.candidates.map((c) => c.name).filter(Boolean).slice(0, 5);
      if (!cands.length) {
        say("مش فاهم الشكوى. اكتبها تاني بجملة قصيرة، أو اختار من القائمة:");
      } else {
        say("مش متأكد إني فهمت. قصدك إيه من:");
      }
      const names = cands.length ? cands : [...new Set(d.symptoms.map((s) => s.symptom_colloquial || s.symptom))].slice(0, 5);
      ask("اختار الأقرب للي بيحصل:", names.map((n) => ({ label: n, run: () => startFromSymptom(n) })));
      st.stage = "clarify";
      return;
    }
    /* ملتبس: حاجتين قريبين — نسأل بينهم بدل ما نختار */
    if (r.ambiguous) {
      const cands = r.candidates.slice(0, 2);
      say("في حاجتين قريبين من كلامك. " + "تقصد " + cands.map((c) => "«" + c.name + "»").join(" ولا ") + "؟");
      ask("اختار:", cands.map((c) => ({ label: c.name, run: () => startFromSymptom(c.name) })));
      st.stage = "clarify";
      return;
    }
    st.symptom = r.symptoms[0].key;
    st.hypotheses = r.symptoms[0].causes.map((c) => ({ cause: c.cause, score: c.score }));
    say("فهمت: " + (r.symptoms[0].name || "").trim());
    if (st.hypotheses.length > 2) askQuestion(); else showHypotheses();
  };

  const handleReading = (text) => {
    const open = st.hypotheses.find((h) => !st.ruledOut.has(h.cause.id) && !h.done);
    if (!open) { say("مفيش احتمال مفتوح. ابعت شكوى تانية لو الحالة اتغيرت."); return; }
    const t = String(text || "").trim();
    if (t === "مقدرتش أقيس") {
      open.done = true;
      say("تمام — سيب الاحتمال ده مفتوح ومتكمّلش عليه.");
      const left0 = st.hypotheses.filter((h) => !st.ruledOut.has(h.cause.id) && !h.done);
      if (!left0.length) say("مفيش احتمالات تانية مفتوحة عندنا.");
      return;
    }
    if (t === "طبيعي" || t === "تالف") {
      if (t === "طبيعي") {
        st.ruledOut.add(open.cause.id); open.done = true;
        say("تمام — القياس طبيعي، يبقى الاحتمال ده مش العيب. بشطبه.");
        const left = st.hypotheses.filter((h) => !st.ruledOut.has(h.cause.id) && !h.done);
        if (!left.length) { say("كل الاحتمالات اتشطبت — راجع الجهاز من الأول أو اكتب شكوى تانية."); return; }
        const next = left.find((h) => h.range);
        if (next) say("جرّب اللي بعده: " + next.measure.type + (next.measure.point ? " · " + next.measure.point : "") + " — المتوقع " + (next.measure.tolerance || next.measure.value));
        return;
      }
      open.done = true; st.confirmed = open.cause;
      say("تمام — القياس تالف، ده العطل. القطعة: " + (open.cause.part || "—"));
      st.stage = "done";
      return;
    }
    if (!open.range) {
      say("مفيش قيمة معتمدة لموديلك في الحالة دي — مش هقارن قرايتك بقيمة موديل تاني.");
      return;
    }
    const j = judge(text, open.range);
    if (j.verdict === "unclear") {
      say("القراءة دي مش واضحة: " + j.why + ". اكتب رقم بالوحدة اللي في السطر.");
      return;
    }
    if (j.verdict === "in") {
      st.ruledOut.add(open.cause.id);
      open.done = true;
      say("جوه المدى (" + j.why + ") — يبقى الاحتمال ده مش العيب. بشطبه.");
      const left = st.hypotheses.filter((h) => !st.ruledOut.has(h.cause.id));
      if (!left.length) { say("كل الاحتمالات اتشطبت — راجع الجهاز من الأول أو اكتب شكوى تانية."); return; }
      const next = left.find((h) => h.range);
      if (next) say("جرّب اللي بعده: قيس " + next.measure.type + (next.measure.point ? " · " + next.measure.point : "") + " — المتوقع " + (next.measure.tolerance || next.measure.value));
      return;
    }
    open.done = true;
    st.confirmed = open.cause;
    say("بره المدى (" + j.why + ") — ده العطل، واتأكد بالقياس. القطعة: " + (open.cause.part || "—"));
    st.stage = "done";
  };

  const submit = () => {
    const text = input.value.trim();
    if (!text) return;
    me(text);
    input.value = "";
    if (st.stage === "complaint" || st.stage === "clarify") { handleComplaint(text); return; }
    if (st.stage === "question") {
      /* رد مكتوب بدل الزرار: بنقارنه بنص الاختيارات اللي في الباندل */
      const o = matchOption(text, st.currentQuestion ? st.currentQuestion.options || [] : []);
      if (o) { applyAnswer(o); return; }
      say("مش لاقي الاختيار ده. دوس على واحد من اللي فوق، أو اكتبه زي ما هو مكتوب.");
      return;
    }
    if (st.stage === "reading") {
      const picked = matchOption(text, ["طبيعي", "تالف", "مقدرتش أقيس"]);
      if (picked) { handleReading(picked); return; }
      handleReading(text);
      return;
    }
    say("تمام — ابعت شكوى تانية لو عايز.");
  };
  sendBtn.addEventListener("click", submit);
  input.addEventListener("keydown", (ev) => { if (ev.key === "Enter") submit(); });

  page.replaceChildren(appbar("المساعد", "#/diag"), el("div", { class: "t-meta", style: "margin:-2px 0 8px" }, devName), feed, bar);
  say("إيه المشكلة في " + shortDev(devName) + "؟");
  say("اكتبها بكلامك — مثال: «مش بتعصر والهدام بتطلع مبلولة».");
  /* الشكوى اللي اتكتبت في باب «شخّص» بتكمل هنا على طول */
  try {
    const pending = sessionStorage.getItem("ec-pending-complaint");
    if (pending) {
      sessionStorage.removeItem("ec-pending-complaint");
      me(pending);
      handleComplaint(pending);
    }
  } catch (_) {}
  return page;
}
