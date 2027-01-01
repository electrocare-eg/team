import { db, collection, getDocs, addDoc, updateDoc, doc, serverTimestamp, query, orderBy, limit, writeBatch, where, getCountFromServer, startAfter, startAt, endAt, runTransaction } from "./fb.js?v=prev25";
import { el, toast, arNum, money, openSheet, emptyState, loadingState, DEVICES, fmtDateTime, arError } from "./ui.js?v=prev25";
import { can, logActivity, editRecord, adjustStock } from "./store.js?v=prev25";
import { sessionGet, sessionDrop, dayGet, dayAt } from "./cache.js?v=prev25";
import { doc as fdoc, getDocM as fgetDoc, setDoc as fsetDoc } from "./fb.js?v=prev25";

let PARTS = [];
let TAB = "part";
let GROUPS = [];
let DEVICE_FILTER = "";
let TEXT_FILTER = "";

const num = (v) => (v === null || v === undefined || v === "") ? null : Number(v);
const hasQty = (p) => !(p.qty === null || p.qty === undefined || p.qty === "");
const fmtNum = (v) => hasQty({ qty: v }) ? arNum(v) : "";

export async function loadParts(force = false) {
  if (!force) return sessionGet("parts", () => loadPartsRaw());
  sessionDrop("parts");
  return sessionGet("parts", () => loadPartsRaw());
}

/* ملخّص المخزون المشترك: مستند واحد stats/inventory.
   أول عميل في اليوم يحسبه من الأصناف ويكتبه، والباقي بيقرا مستند واحد.
   لو القواعد منعت القراءة أو الكتابة، بنرجع للحساب المحلي — الشاشة ما بتقعش. */
const SUM_REF = () => fdoc(db, "stats", "inventory");
const today = () => new Date().toDateString();

function summarize(parts, moves) {
  /* نافد = كان له رصيد موجب في الحركات ووصل صفر · صفر = متسجل صفر من غير أي رصيد سابق */
  const hadStock = new Set();
  for (const m of moves || []) {
    if (Number(m.afterQty) > 0 && m.partId) hadStock.add(m.partId);
    if (Number(m.beforeQty) > 0 && m.partId) hadStock.add(m.partId);
  }
  const reorderOf = (p) => (p.reorder !== null && p.reorder !== undefined && p.reorder !== "") ? p.reorder : p.reorderPoint;
  let notCounted = 0, zero = 0, depleted = 0, below = 0, available = 0;
  for (const p of parts) {
    const q = p.qty;
    const hasQ = !(q === null || q === undefined || q === "");
    if (!hasQ) { notCounted++; continue; }          /* الغياب ≠ صفر */
    const n = Number(q);
    const r = reorderOf(p);
    const hasR = !(r === null || r === undefined || r === "");
    if (n === 0) { if (hadStock.has(p.id)) depleted++; else zero++; continue; }
    if (hasR && n <= Number(r)) { below++; continue; }
    available++;
  }
  return { total: parts.length, notCounted, zero, depleted, below, available };
}

/* عدّ لحظي من Firestore — قراءة واحدة لكل 1,000 مستند، من غير أي كتابة ولا مستند مشترك.
   بيرجع: الإجمالي · متسجل صفر · متاح (أكبر من صفر) · من غير كمية = الإجمالي ناقص الاتنين.
   «تحت الحد الأدنى» مش ممكن بالعدّ (محتاج مقارنة حقلين)، و«نافد» محتاج تاريخ الحركات. */
export async function inventoryCounts() {
  const P = () => collection(db, "parts");
  const one = (q) => getCountFromServer(q).then((s) => s.data().count);
  const [total, zero, positive] = await Promise.all([
    one(query(P())),
    one(query(P(), where("qty", "==", 0))),
    one(query(P(), where("qty", ">", 0))),
  ]);
  return { total, zero, positive, notCounted: Math.max(0, total - zero - positive), at: Date.now() };
}

export async function inventorySummary(force = false) {
  if (force) { try { localStorage.removeItem("ec-day:invsum"); } catch (e) {} sessionDrop("parts"); }
  return dayGet("invsum", async () => {
    /* 1) المستند المشترك — قراءة واحدة */
    try {
      const snap = await fgetDoc(SUM_REF());
      if (snap.exists()) {
        const d = snap.data() || {};
        if (d.day === today() && typeof d.total === "number") {
          return { total: d.total, notCounted: d.notCounted || 0, zero: d.zero || 0, depleted: d.depleted || 0, below: d.below || 0, available: d.available || 0, at: d.at || null };
        }
      }
    } catch (e) { /* مفيش صلاحية قراءة — بنحسب محليًا */ }
    /* 2) نحسب من الأصناف ونكتب المستند */
    const parts = (await loadParts()).filter((p) => (p.kind || "part") === "part");
    const moves = await loadMovements();
    const sum = summarize(parts, moves);
    const at = Date.now();
    try {
      await fsetDoc(SUM_REF(), { ...sum, day: today(), at }, { merge: true });
    } catch (e) { /* مفيش صلاحية كتابة — الأرقام بتظهر من الحساب المحلي */ }
    return { ...sum, at };
  });
}

/* إعادة حساب الملخص بعد أي كتابة في المخزن (إضافة/صرف/إرجاع/تعديل كمية) */
export async function recountInventory() {
  sessionDrop("parts");
  try { localStorage.removeItem("ec-day:invsum"); } catch (e) {}
  try {
    const parts = (await loadParts()).filter((p) => (p.kind || "part") === "part");
    const moves = await loadMovements();
    const sum = summarize(parts, moves);
    await fsetDoc(SUM_REF(), { ...sum, day: today(), at: Date.now() }, { merge: true });
  } catch (e) { /* الكتابة ممنوعة — الملخص هيتحسب تاني أول قراءة */ }
}

/* الحركات بتتقرا مرة واحدة وقت إعادة الحساب بس — عشان نفرّق «نافد» من «صفر» */
async function loadMovements() {
  const res = await getDocs(query(collection(db, "inventory_movements"), limit(5000))).catch(() => ({ docs: [] }));
  return res.docs.map((d) => d.data() || {});
}

async function loadPartsRaw() {
  /* من غير orderBy: الأصناف القديمة (المعدات) ملهاش كود، وorderBy بيستبعد أي مستند ناقص الحقل */
  const res = await getDocs(query(collection(db, "parts"), limit(2000)));
  PARTS = res.docs.map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => String(a.code || "").localeCompare(String(b.code || "")) || Number(a.serial || 0) - Number(b.serial || 0));
  GROUPS = [...new Set(PARTS.map((p) => p.group).filter(Boolean))].sort();
  return PARTS;
}

/* ---------------- تحميل بالصفحات + بحث على السيرفر ---------------- */
const PAGE_SIZE = 20;
let LAST_DOC = null, MORE = false, LOADED_AT = null;

/* تطبيع الكلمة: شيل التشكيل والتطويل، توحيد الألف والياء والهاء والتاء المربوطة، وحروف صغيرة */
export function normWord(w) {
  return String(w || "")
    .replace(/[\u064B-\u0652\u0640\u0670]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ئ/g, "ي").replace(/ؤ/g, "و").replace(/ة/g, "ه")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

const STOP_WORDS = new Set(["يلزم", "مطابقه", "الموديل", "ورقم", "القطعه", "والابعاد", "والتوصيلات", "قبل", "الطلب",
  "من", "في", "على", "مع", "او", "و", "الى", "عن", "هذا", "هذه", "كل", "بعد", "حسب", "حتى", "ال"]);

const KEY_FIELDS = ["name", "alt", "altCode", "oem", "brand", "model", "group", "device", "matchNote", "invNotes", "code"];

/* مفتاح البحث: كل كلمة مطبّعة من الاسم والمرادفات والماركة والجهاز… */
export function buildSearchKeys(d) {
  const set = new Set();
  for (const f of KEY_FIELDS) {
    const v = d[f];
    if (!v) continue;
    for (const w of String(v).split(/\s+/)) {
      const n = normWord(w);
      if (!n || n.length < 2 || STOP_WORDS.has(n)) continue;
      set.add(n);
      /* الكلمة من غير «ال» كمان، عشان «كومبروسر» تلاقي «الكومبروسر» */
      const bare = n.replace(/^ال/, "");
      if (bare.length >= 2 && !STOP_WORDS.has(bare)) set.add(bare);
    }
  }
  return [...set].slice(0, 60);
}

function searchVariants(term) {
  const t = String(term || "").trim();
  const strip = (x) => x.replace(/^ال/, "");
  return [...new Set([t, normWord(t), strip(t), strip(normWord(t))])].filter(Boolean);
}

/* بحث: كود بالظبط + أي كلمة في المفتاح المطبّع + بادئة الاسم — كله على السيرفر */
async function searchParts(term) {
  const seen = new Map();
  const add = (docs) => docs.forEach((d) => seen.set(d.id, { id: d.id, ...d.data() }));
  const words = [...new Set(String(term).split(/\s+/).map(normWord).filter((w) => w.length >= 2))];
  try { const r = await getDocs(query(collection(db, "parts"), where("code", "==", term.toUpperCase()), limit(PAGE_SIZE))); add(r.docs); } catch (e) { /* مفيش مطابقة كود */ }
  if (words.length) {
    try {
      const r = await getDocs(query(collection(db, "parts"), where("searchKeys", "array-contains-any", words.slice(0, 10)), limit(60)));
      add(r.docs);
    } catch (e) { /* المفتاح مش موجود لسه */ }
  }
  for (const v of searchVariants(term)) {
    try { const r = await getDocs(query(collection(db, "parts"), orderBy("name"), startAt(v), endAt(v + "\uf8ff"), limit(PAGE_SIZE))); add(r.docs); } catch (e) { /* صيغة مش مطابقة */ }
  }
  const list = [...seen.values()];
  /* اللي فيه كل كلمات البحث الأول */
  if (words.length > 1) list.sort((a, b) => {
    const ca = words.filter((w) => (a.searchKeys || []).includes(w)).length;
    const cb = words.filter((w) => (b.searchKeys || []).includes(w)).length;
    return cb - ca;
  });
  return list.slice(0, 60);
}

export async function loadPartsPage({ reset = false } = {}) {
  const term = TEXT_FILTER.trim();
  if (reset) { PARTS = []; LAST_DOC = null; MORE = false; }
  if (term) { PARTS = await searchParts(term); MORE = false; LAST_DOC = null; return PARTS; }
  const base = collection(db, "parts");
  const q = LAST_DOC
    ? query(base, orderBy("name"), startAfter(LAST_DOC), limit(PAGE_SIZE))
    : query(base, orderBy("name"), limit(PAGE_SIZE));
  const res = await getDocs(q);
  LOADED_AT = new Date();
  PARTS = PARTS.concat(res.docs.map((d) => ({ id: d.id, ...d.data() })));
  LAST_DOC = res.docs[res.docs.length - 1] || LAST_DOC;
  MORE = res.size === PAGE_SIZE;
  return PARTS;
}

export async function renderInventory(ME) {
  const page = el("div", { class: "page" }, loadingState());
  const wrap = el("div", {}, page);
  const loading = el("div", { class: "t-meta", style: "margin:8px 0;color:var(--mut)" }, "بيحمّل…");
  if (!PARTS.length) await loadPartsPage({ reset: true }).catch(() => {});

  const draw = () => {
    const tabList = PARTS.filter((p) => (p.kind || "part") === TAB);
    const q = TEXT_FILTER.trim().toLowerCase();
    const list = tabList.filter((p) => {
      if (DEVICE_FILTER && p.device !== DEVICE_FILTER && p.deviceAlt !== DEVICE_FILTER) return false;
      if (!q) return true;
      return [p.name, p.alt, p.code, p.group, p.brand, p.oem].filter(Boolean).join(" ").toLowerCase().includes(q);
    });
    const noQty = tabList.filter((p) => p.qty === null || p.qty === undefined || p.qty === "").length;
    const belowCount = tabList.filter((p) => {
      const v = p.qty; if (v === null || v === undefined || v === "") return false;
      const r = (p.reorder !== null && p.reorder !== undefined && p.reorder !== "") ? p.reorder : p.reorderPoint;
      if (r === null || r === undefined || r === "") return false;
      return Number(v) > 0 && Number(v) <= Number(r);
    }).length;
    const noQtyNote = tabList.length && noQty === tabList.length
      ? el("div", { class: "t-meta", style: "margin:0 0 10px;color:#8a6200;background:#fff7e6;padding:9px 11px;border-radius:10px" },
        el("bdi", { dir: "auto", class: "bidi" }, "مفيش كميات مسجلة للأصناف المعروضة — أي حساب مخزون هنا مبني على صفر كميات، مش على جرد حقيقي."))
      : (noQty ? el("div", { class: "t-meta", style: "margin:0 0 10px;color:var(--mut)" },
        el("bdi", { dir: "auto", class: "bidi" }, arNum(noQty) + " صنف من الأصناف المعروضة من غير كمية مسجلة.")) : null);

    page.replaceChildren(
      el("div", { class: "page-head" },
        el("h2", { class: "title" }, "المخزن"),
        can(ME, "parts.write") ? el("button", { class: "btn primary sm", onclick: () => openAddPart(ME, TAB, redrawAll) }, "+ إضافة") : null),
      can(ME, "parts.write") && !PARTS.length && !TEXT_FILTER ? el("button", { class: "btn ghost block", onclick: () => importCatalog(ME, redrawAll) }, "استيراد الكتالوج") : null,
      el("div", { class: "chips" },
        [["part", "قطع غيار"], ["equipment", "معدات"]].map(([k, label]) =>
          el("button", { class: "chip" + (TAB === k ? " on" : ""), onclick: () => { TAB = k; DEVICE_FILTER = ""; redrawAll(); } }, label))),
      el("div", { class: "field" },
        el("label", {}, "الجهاز"),
        el("select", { id: "inv_device", onchange: (e) => { DEVICE_FILTER = e.target.value; draw(); } },
          el("option", { value: "" }, "كل الأجهزة"),
          DEVICES.map((d) => el("option", { value: d, selected: d === DEVICE_FILTER }, d)))),
      belowCount ? el("div", { class: "t-meta", style: "margin:0 0 10px;color:#8a6200" },
        el("bdi", { dir: "auto", class: "bidi" }, arNum(belowCount) + " صنف تحت الحد الأدنى في الأصناف المعروضة")) : null,
      noQtyNote,
      el("div", { class: "search" }, el("input", {
        value: TEXT_FILTER, placeholder: "كود الصنف بالكامل، أو أول الاسم",
        oninput: (e) => {
          TEXT_FILTER = e.target.value;
          clearTimeout(window.__invT);
          window.__invT = setTimeout(async () => {
            page.replaceChildren(loading);
            await loadPartsPage({ reset: true }).catch(() => {});
            draw();
          }, 500);
        }
      })),
      el("div", { class: "t-meta", style: "margin:-4px 0 10px;color:var(--mut)" },
        TEXT_FILTER.trim()
          ? "البحث بالاسم بيطابق أول الاسم بس، ومش بيتعامل مع اختلاف رسم الحروف (ة/ه · أ/ا)."
          : "بيعرض " + arNum(PARTS.length) + " صنف" + (LOADED_AT ? " · آخر تحديث " + fmtDateTime(LOADED_AT) : "") + " — اضغط «عرض المزيد» لتحميل اللي بعده."),
      (listNode = el("div", {}, list.map((p) => partCard(p, ME, draw)))),
      (MORE && !TEXT_FILTER) ? el("button", { class: "btn ghost", style: "width:100%;margin-top:12px", onclick: async (e) => {
        e.target.disabled = true; e.target.textContent = "بيحمّل…";
        await loadPartsPage().catch(() => {});
        draw();
      } }, "عرض المزيد") : null
    );
    if (!list.length) listNode.replaceChildren(emptyState(TEXT_FILTER.trim() ? "مفيش صنف مطابق للبحث." : "مفيش أصناف."));
  };
  let listNode;
  const redrawAll = async () => { await loadPartsPage({ reset: true }).catch(() => {}); draw(); };
  draw();
  return wrap;
}

/* أعلى قيمة من السيرفر بقراءة واحدة — مش من الصفحة المحمّلة، عشان مفيش كود أو رقم مكرر */
async function maxField(field) {
  try {
    const r = await getDocs(query(collection(db, "parts"), orderBy(field, "desc"), limit(1)));
    return r.docs.length ? r.docs[0].data()[field] : null;
  } catch (e) { return null; }
}

export async function nextSerial() {
  const top = Number(await maxField("serial"));
  if (Number.isFinite(top) && top > 0) return top + 1;
  const nums = PARTS.map((p) => Number(p.serial)).filter((n) => Number.isFinite(n) && n > 0);
  return nums.length ? Math.max(...nums) + 1 : 1;
}

/* إنشاء صنف بكود ذرّي: عدّاد counters/part بيتقرا ويزود جوه نفس الترانساكشن اللي بيكتب الصنف.
   لو اتنين ضغطوا في نفس اللحظة، Firestore بينفّذ واحد ويعيد التاني — فالتاني بياخد الرقم اللي بعده. */
export async function createPartAtomic(data, ME) {
  const counterRef = doc(db, "counters", "part");
  const partRef = doc(collection(db, "parts"));
  const res = await runTransaction(db, async (tx) => {
    const cs = await tx.get(counterRef);
    if (!cs.exists()) throw new Error("عدّاد الأصناف مش مضبوط");
    const seq = Number(cs.data().seq || 0) + 1;
    tx.set(counterRef, { seq, updatedAt: serverTimestamp() }, { merge: true });
    tx.set(partRef, {
      ...data, serial: seq, code: "SP-" + String(seq).padStart(5, "0"),
      searchKeys: buildSearchKeys({ ...data, code: "SP-" + String(seq).padStart(5, "0") }),
      createdAt: serverTimestamp(), createdBy: ME.uid, updatedAt: serverTimestamp()
    });
    return { id: partRef.id, seq };
  });
  return res;
}

/* استيراد قاموس قطع الغيار من seed/parts.json — بيمشي على نفس عدّاد الأصناف */
async function importCatalog(ME, redraw) {
  if (!confirm("استيراد قاموس قطع الغيار كامل؟ (بيستخدم مرة واحدة لو المخزن فاضي)")) return;
  const res = await fetch("../seed/parts.json?v=" + Date.now());
  const rows = await res.json();
  const counterRef = doc(db, "counters", "part");
  /* بنحجز بلوك أرقام مرة واحدة في ترانساكشن — مفيش كود مكرر مع أي إضافة متزامنة */
  const startSeq = await runTransaction(db, async (tx) => {
    const cs = await tx.get(counterRef);
    const base = cs.exists() ? Number(cs.data().seq || 0) : 0;
    tx.set(counterRef, { seq: base + rows.length, updatedAt: serverTimestamp() }, { merge: true });
    return base;
  });
  let added = 0;
  for (let i = 0; i < rows.length; i += 300) {
    const batch = writeBatch(db);
    for (const r of rows.slice(i, i + 300)) {
      const seq = startSeq + added + 1;
      const code = "SP-" + String(seq).padStart(5, "0");
      batch.set(doc(collection(db, "parts")), {
        ...r, serial: seq, code, searchKeys: buildSearchKeys({ ...r, code }),
        active: true, createdAt: serverTimestamp(), createdBy: ME.uid
      });
      added++;
    }
    await batch.commit();
  }
  /* لو حصل فشل في النص، بنرجّع العدّاد لآخر رقم اتكتب فعلًا — مفيش أرقام محجوزة وضايعة */
  await runTransaction(db, async (tx) => {
    const cs = await tx.get(counterRef);
    const cur = cs.exists() ? Number(cs.data().seq || 0) : 0;
    const should = startSeq + added;
    if (cur !== should) tx.set(counterRef, { seq: should, updatedAt: serverTimestamp() }, { merge: true });
    return should;
  });
  await logActivity(ME, "استيراد الكتالوج", String(added), "");
  toast("اتستورد " + added + " قطعة");
  await loadPartsPage({ reset: true });
  redraw();
}

function partCard(p, ME, redraw) {
  return el("div", { class: "card" },
    el("div", { class: "row between" },
      el("div", {},
        el("h3", {}, p.name || "—"),
        el("div", { class: "muted" }, [p.group, p.device].filter(Boolean).join(" · ")),
        el("div", { class: "tiny" }, [p.code, p.alt].filter(Boolean).join(" · "))),
      hasQty(p) ? el("span", { class: "pill " + (Number(p.qty) > 0 ? "done" : "late") }, arNum(p.qty)) : null),
    el("div", { class: "row between", style: "margin-top:8px" },
      el("span", { class: "tiny" }, [p.brand, p.model].filter(Boolean).join(" · ") || (p.nature || "")),
      can(ME, "parts.write") ? el("button", { class: "btn sm ghost", onclick: () => openEditPart(p, ME, redraw) }, "تعديل") : null));
}

function selectOrText(id, label, options, value = "") {
  return el("div", { class: "field" }, el("label", {}, label),
    el("input", { id: "f_" + id, list: "l_" + id, value: value || "", autocomplete: "off" }),
    el("datalist", { id: "l_" + id }, options.map((o) => el("option", { value: o }))));
}

export function openAddPart(ME, kind, redraw) {
  openSheet(kind === "equipment" ? "إضافة معدة" : "إضافة قطعة غيار", "الكود بيتحدد تلقائيًا", (close) => {
    const body = el("div", {},
      selectOrText("device", "الجهاز", DEVICES, ""),
      el("div", { class: "field" }, el("label", {}, "المجموعة"), el("input", { id: "f_group", list: "l_group" }),
        el("datalist", { id: "l_group" }, GROUPS.map((g) => el("option", { value: g })))),
      el("div", { class: "field" }, el("label", {}, "اسم القطعة"), el("input", { id: "f_name" })),
      el("div", { class: "field" }, el("label", {}, "تسمية بديلة / مرادف"), el("input", { id: "f_alt" })),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "رقم OEM"), el("input", { id: "f_oem", dir: "ltr" })),
        el("div", { class: "field" }, el("label", {}, "بديل / رقم مكافئ"), el("input", { id: "f_altCode", dir: "ltr" }))),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "الماركة المتوافقة"), el("input", { id: "f_brand" })),
        el("div", { class: "field" }, el("label", {}, "الموديل المتوافق"), el("input", { id: "f_model", dir: "ltr" }))),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "أصلي أم بديل"), el("input", { id: "f_origin", list: "l_origin" }),
          el("datalist", { id: "l_origin" }, ["أصلي", "بديل"].map((o) => el("option", { value: o })))),
        el("div", { class: "field" }, el("label", {}, "وحدة القياس"), el("input", { id: "f_unit", value: "قطعة" }))),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "حد إعادة الطلب"), el("input", { id: "f_reorder", type: "number" })),
        el("div", { class: "field" }, el("label", {}, "الكمية الحالية"), el("input", { id: "f_qty", type: "number" }))),
      el("div", { class: "field" }, el("label", {}, "موقع التخزين"), el("input", { id: "f_location" })),
      el("div", { class: "grid2" },
        el("div", { class: "field" }, el("label", {}, "سعر الشراء"), el("input", { id: "f_cost", type: "number", inputmode: "decimal" })),
        el("div", { class: "field" }, el("label", {}, "سعر البيع"), el("input", { id: "f_price", type: "number", inputmode: "decimal" }))),
      el("div", { class: "field" }, el("label", {}, "المورد"), el("input", { id: "f_supplier" })),
      el("div", { class: "field" }, el("label", {}, "ملاحظات"), el("input", { id: "f_invNotes" })),
      el("button", { class: "btn primary block", id: "savePart" }, "حفظ وإضافة تانية")
    );
    const g = (id) => document.getElementById("f_" + id).value.trim();
    body.querySelector("#savePart").onclick = async (e) => {
      const name = g("name");
      if (!name) { toast("اكتب اسم القطعة", true); return; }
      e.target.disabled = true;
      try {
        const data = {
          device: g("device") || "غير محدد", deviceAlt: "", group: g("group"),
          name, alt: g("alt"), oem: g("oem"), altCode: g("altCode"), brand: g("brand"), model: g("model"),
          origin: g("origin"), unit: g("unit") || "قطعة", reorderPoint: num(g("reorder")),
          qty: num(g("qty")), location: g("location"), cost: num(g("cost")), price: num(g("price")),
          supplier: g("supplier"), invNotes: g("invNotes"), kind, source: "manual", active: true
        };
        sessionDrop("parts"); try { localStorage.removeItem("ec-day:invsum"); } catch (e) {}
        const made = await createPartAtomic(data, ME);
        PARTS.push({ id: made.id, ...data, serial: made.seq, code: "SP-" + String(made.seq).padStart(5, "0") });
        await logActivity(ME, kind === "equipment" ? "إضافة معدة" : "إضافة قطعة", name, "SP-" + String(made.seq).padStart(5, "0"));
        toast("اتحفظ: " + "SP-" + String(made.seq).padStart(5, "0"));
        ["name", "alt", "oem", "altCode", "brand", "model", "qty", "reorder", "location", "cost", "price", "supplier", "invNotes"].forEach((id) => { const n = document.getElementById("f_" + id); if (n) n.value = ""; });
        e.target.disabled = false;
        redraw();
      } catch (err) { console.error(err); toast("مقدرتش أحفظ: " + arError(err), true); e.target.disabled = false; }
    };
    return body;
  });
}

function openEditPart(p, ME, redraw) {
  openSheet("تعديل " + (p.name || ""), p.code || "بدون كود", (close) => {
    const f = (label, id, value, type = "text") => el("div", { class: "field" },
      el("label", {}, label), el("input", { id: "f_e_" + id, type, value: value ?? "", dir: ["oem", "altCode", "model"].includes(id) ? "ltr" : "rtl" }));
    const body = el("div", {},
      f("اسم القطعة", "name", p.name),
      f("تسمية بديلة / مرادف", "alt", p.alt),
      selectOrText("e_group", "المجموعة", GROUPS, p.group || ""),
      selectOrText("e_device", "الجهاز", DEVICES, p.device || ""),
      f("رقم OEM", "oem", p.oem),
      f("بديل / رقم مكافئ", "altCode", p.altCode),
      f("الماركة المتوافقة", "brand", p.brand),
      f("الموديل المتوافق", "model", p.model),
      f("أصلي أم بديل", "origin", p.origin),
      f("وحدة القياس", "unit", p.unit || "قطعة"),
      f("الحد الأدنى للتنبيه — لو الكمية وصلته يظهر تنبيه في الرئيسية (اختياري)", "reorder", p.reorderPoint, "number"),
      f("الكمية الحالية (بتتسجل كتسوية)", "qty", p.qty, "number"),
      f("سبب التسوية", "reason", ""),
      f("موقع التخزين", "location", p.location),
      f("سعر الشراء", "cost", p.cost, "number"),
      f("سعر البيع", "price", p.price, "number"),
      f("المورد", "supplier", p.supplier),
      f("ملاحظات", "invNotes", p.invNotes),
      el("button", { class: "btn primary block", onclick: async () => {
        const g = (id) => document.getElementById("f_e_" + id).value.trim();
        const before = { ...p };
        const patch = {
          name: g("name") || p.name, alt: g("alt"), group: g("e_group"), device: g("e_device") || p.device,
          oem: g("oem"), altCode: g("altCode"), brand: g("brand"), model: g("model"), origin: g("origin"),
          unit: g("unit") || "قطعة", reorderPoint: num(g("reorder")), location: g("location"),
          cost: num(g("cost")), price: num(g("price")), supplier: g("supplier"), invNotes: g("invNotes")
        };
        await editRecord("parts", p.id, before, patch, ME, p.name || p.id, Object.keys(patch));
        const newQty = num(g("qty"));
        if (newQty !== null && newQty !== num(p.qty)) {
          await adjustStock({ ...p, ...patch }, newQty, g("reason") || "تسوية من شاشة المخزن", ME);
        }
        close(); toast("اتحفظ"); await loadPartsPage({ reset: true }); redraw();
      } }, "حفظ")
    );
    return body;
  });
}
