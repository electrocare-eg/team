export const $ = (sel, root = document) => root.querySelector(sel);

/* حماية: لو اتبعتت مصفوفة جوه مصفوفة، بنفردها بدل ما تطبع [object HTMLDivElement] */
const _rc = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function (...nodes) { return _rc.apply(this, nodes.flat(4).filter((n) => n !== null && n !== undefined && n !== false)); };

/** el("div", {class:"card"}, child1, "text") */
export function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === "dataset") Object.assign(node.dataset, v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

export function toast(msg, isErr = false) {
  const t = $("#toast");
  if (!t) return;
  t.textContent = msg;
  t.className = "toast" + (isErr ? " err" : "");
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 2600);
}

/* أرقام إنجليزية (0-9) في كل التطبيق — الوضوح أهم من شكل الأرقام العربية */
export const arNum = (n) => {
  const v = Number(n);
  if (Number.isFinite(v)) return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
  return String(n ?? 0);
};

export function money(n) {
  const v = Number(n || 0);
  return arNum(v.toLocaleString("en-US", { maximumFractionDigits: 0 })) + " ج.م";
}

export function fmtDate(ts) {
  const d = toDate(ts);
  if (!d) return "—";
  const p = (x) => String(x).padStart(2, "0");
  return arNum(`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`);
}
/* أي شكل وقت جاي من Firestore أو من الكاش (JSON) → Date صالحة أو null.
   الكاش بيحوّل الـ Timestamp لكائن {seconds} فمبقاش عنده toDate — لازم نتغطى ده. */
export function toDate(ts) {
  if (!ts) return null;
  if (typeof ts.toDate === "function") return ts.toDate();
  if (ts instanceof Date) return isNaN(ts) ? null : ts;
  if (typeof ts === "object") {
    const sec = ts.seconds != null ? ts.seconds : ts._seconds;
    if (sec != null) return new Date(Number(sec) * 1000);
    const ms = ts.ms != null ? ts.ms : ts.milliseconds;
    if (ms != null) return new Date(Number(ms));
  }
  const d = new Date(ts);
  return isNaN(d) ? null : d;
}

/* الوقت بنظام 12 ساعة وبص/م — زي ما بلال طلب */
export function fmtTime(ts) {
  const d = toDate(ts);
  if (!d) return "—";
  const p = (x) => String(x).padStart(2, "0");
  const h24 = d.getHours();
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return arNum(`${p(h)}:${p(d.getMinutes())}`) + " " + (h24 < 12 ? "ص" : "م");
}
export function fmtDateTime(ts) {
  const d = toDate(ts);
  if (!d) return "—";
  return fmtDate(d) + " - " + fmtTime(d);
}
export function isToday(ts) {
  const d = toDate(ts);
  if (!d) return false;
  const n = new Date();
  return d.getDate() === n.getDate() && d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
}
export function daysAgo(ts) {
  const d = toDate(ts);
  if (!d) return 999;
  return Math.floor((Date.now() - d.getTime()) / 86400000);
}

export const WO_STATUS = [
  "جديد", "تمت المراجعة", "تم تعيين الفني", "الفني في الطريق", "وصل الفني",
  "جاري الفحص والتشخيص", "بانتظار موافقة العميل", "بانتظار قطع الغيار",
  "جاري الإصلاح", "تم الإصلاح والاختبار", "بانتظار التحصيل", "تم إغلاق الطلب",
  "ملغي", "متابعة الضمان"
];

export const DEVICES = [
  "ثلاجة", "ثلاجة عرض", "ديب فريزر", "فريزر رأسي", "ميني بار", "كولر مياه",
  "غسالة أوتوماتيك", "غسالة فوق أوتوماتيك", "غسالة حوضين", "مجفف",
  "بوتاجاز", "فرن كهربائي", "فرن بلت إن", "ميكروويف", "مسطح غاز", "مسطح سيراميك",
  "شفاط مطبخ", "غسالة أطباق", "سخان كهرباء", "سخان غاز", "مكنسة كهربائية",
  "عجان", "كبة ومحضر طعام", "ماكينة قهوة", "قلاية هوائية", "تكييف", "تليفزيون", "مبرد هواء"
];

export function statusPill(status) {
  const map = {
    "جديد": "new", "تمت المراجعة": "new", "تم تعيين الفني": "work", "الفني في الطريق": "work",
    "وصل الفني": "work", "جاري الفحص والتشخيص": "work", "بانتظار موافقة العميل": "late",
    "بانتظار قطع الغيار": "late", "جاري الإصلاح": "work", "تم الإصلاح والاختبار": "done",
    "بانتظار التحصيل": "money", "تم إغلاق الطلب": "done", "ملغي": "late", "متابعة الضمان": "money"
  };
  return el("span", { class: "pill " + (map[status] || "") }, status || "—");
}

/* كل خطأ Firebase يتحول لنص عربي مفهوم — الكود الداخلي يتسجل في اللوج بس ومش بيظهر للمستخدم */
export function arError(e) {
  const code = (e && (e.code || (e.error && e.error.code))) || "";
  try { if (e) console.warn("[err]", code || (e.message || String(e))); } catch (_) {}
  if (code === "permission-denied") return "مش مسموح لك بالعملية دي. كلّم مدير النظام.";
  if (code === "unauthenticated") return "الجلسة انتهت. سجّل دخول تاني.";
  if (code === "unavailable" || code === "network-request-failed" || code === "deadline-exceeded") return "مفيش اتصال بالبيانات دلوقتي. اتأكد من النت وجرّب تاني.";
  if (code === "data-missing") return "البيانات مش متاحة دلوقتي — اتأكد من النت وافتح الشاشة تاني.";
  if (code === "not-found") return "العنصر المطلوب مش موجود — يمكن اتشال.";
  if (code === "already-exists") return "العنصر موجود بالفعل.";
  if (code === "resource-exhausted") return "الخدمة مشغولة دلوقتي. جرّب بعد شوية.";
  if (code === "aborted" || code === "failed-precondition") return "العملية ما اكتملتش. جرّب تاني.";
  if (code === "invalid-argument") return "البيانات اللي اتكتبت مش مظبوطة. راجعها وجرّب تاني.";
  if (code === "auth/user-disabled") return "الحساب ده موقوف. كلّم مدير النظام.";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password") return "الإيميل أو كلمة السر غلط.";
  if (code === "auth/too-many-requests") return "محاولات كتير — استنى شوية وجرّب تاني.";
  if (code === "auth/requires-recent-login") return "لازم تسجل دخول تاني قبل التغيير ده.";
  return "حصلت مشكلة وما اكتملتش العملية. جرّب تاني، ولو كرّرت كلّم مدير النظام.";
}

export function emptyState(text) { return el("div", { class: "empty" }, text); }
export function loadingState(text = "جاري التحميل…") { return el("div", { class: "loading" }, text); }
const UNITS = {
  img: ["صورة", "صورتين", "صور", "صورة"],
  q: ["سؤال", "سؤالين", "أسئلة", "سؤال"],
  art: ["مقال", "مقالين", "مقالات", "مقال"],
  dev: ["جهاز", "جهازين", "أجهزة", "جهاز"]
};
export function arCount(n, unit) {
  const u = UNITS[unit] || ["", "", "", ""];
  const v = Number(n) || 0;
  if (v === 1) return "1 " + u[0];
  if (v === 2) return "2 " + u[1];
  if (v >= 3 && v <= 10) return arNum(v) + " " + u[2];
  return arNum(v) + " " + u[3];
}
export function skeletonList(n = 5) {
  return el("div", {}, ...Array.from({ length: n }, () => el("div", { class: "sk" },
    el("div", { class: "sk-line w70" }), el("div", { class: "sk-line w40" }))));
}

export function openSheet(title, subtitle, bodyBuilder) {
  const close = () => bg.remove();
  const bg = el("div", { class: "sheet-bg", onclick: (e) => { if (e.target === bg) close(); } });
  const sheet = el("div", { class: "sheet" });
  sheet.append(el("div", { class: "row between" },
    el("h3", {}, title),
    el("button", { class: "btn sm ghost", onclick: close }, "إغلاق")
  ));
  if (subtitle) sheet.append(el("div", { class: "sub" }, subtitle));
  sheet.append(bodyBuilder(close));
  bg.append(sheet);
  document.body.append(bg);
  return close;
}

export const phoneLink = (p) => String(p || "").replace(/[^\d+]/g, "");
export const waLink = (p) => "https://wa.me/2" + phoneLink(p).replace(/^\+/, "").replace(/^0/, "");

/* ماركات الأجهزة — المرجع الوحيد seed/brand_registry.json (الظاهر بس) */
const REG_DEVICE = {
  fridge_home: "ثلاجة", fridge_display: "ثلاجة عرض", freezer_chest: "ديب فريزر", freezer_upright: "فريزر رأسي",
  water_cooler: "كولر مياه", minibar: "ميني بار", washer_front: "غسالة أوتوماتيك", washer_top: "غسالة فوق أوتوماتيك",
  washer_twin: "غسالة حوضين", dryer: "مجفف", cooker: "بوتاجاز", oven_electric: "فرن كهربائي", oven_builtin: "فرن بلت إن",
  microwave: "ميكروويف", hob_gas: "مسطح غاز", hob_electric: "مسطح سيراميك", hood: "شفاط مطبخ",
  dishwasher: "غسالة أطباق", heater_electric: "سخان كهرباء", heater_gas: "سخان غاز", vacuum: "مكنسة كهربائية",
  mixer: "عجان", chopper: "كبة ومحضر طعام", coffee: "ماكينة قهوة", screens: "تليفزيون", air_cooler: "مبرد هواء"
};
let BRAND_INDEX = {};
let BRAND_ALL = [];
const brandKey = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
export async function loadBrands() {
  try {
    const r = await fetch("../seed/brand_registry.json?v=539");
    const reg = await r.json();
    const byDev = {};
    BRAND_ALL = [];
    for (const b of reg.brands || []) {
      if (b.status !== "visible") continue;
      const row = { ar: b.name_ar || "", en: b.name_en || "", id: b.brand_id || "", aliases: b.aliases || [] };
      if (!row.ar) continue;
      BRAND_ALL.push(row);
      for (const dev of b.devices || []) {
        const label = REG_DEVICE[dev];
        if (!label) continue;
        (byDev[label] = byDev[label] || []).push(row);
      }
    }
    for (const k of Object.keys(byDev)) {
      const seen = new Set();
      byDev[k] = byDev[k].filter((x) => (seen.has(x.id) ? false : (seen.add(x.id), true)))
        .sort((a, b) => a.ar.localeCompare(b.ar, "ar"));
    }
    BRAND_INDEX = byDev;
  } catch (e) { console.warn("brands", e); BRAND_INDEX = {}; BRAND_ALL = []; }
  return BRAND_INDEX;
}
export const brandsFor = (device) => BRAND_INDEX[device] || [];
export const brandLabel = (b) => b.ar || b.en || "";
export const BRANDS = [];
/* كل الأسماء اللي المستخدم ممكن يكتبها لماركة واحدة */
const brandOptions = (b) => {
  const out = [b.ar];
  for (const a of b.aliases || []) if (a && !out.includes(a)) out.push(a);
  if (b.en && !out.includes(b.en)) out.push(b.en);
  return out;
};
export function brandField(value, device, id = "f_brand") {
  const list = brandsFor(device);
  return el("div", { class: "field" },
    el("label", {}, "ماركة الجهاز"),
    el("input", { id, list: id + "_list", value: value || "", autocomplete: "off", placeholder: "اكتب أو اختار الماركة" }),
    el("datalist", { id: id + "_list" }, list.flatMap((b) => brandOptions(b).map((v) => el("option", { value: v })))),
    el("div", { class: "tiny", id: id + "_hint" }, list.length
      ? arNum(list.length) + " ماركة متاحة للجهاز ده — «ماركة أخرى» تكتبها بنفسك"
      : "ماركة الجهاز ده مش في الدليل — اكتبها بنفسك"));
}
export function refreshBrandList(id = "f_brand", device = "") {
  const dl = document.getElementById(id + "_list");
  const hint = document.getElementById(id + "_hint");
  const list = brandsFor(device);
  if (dl) dl.replaceChildren(...list.flatMap((b) => brandOptions(b).map((v) => el("option", { value: v }))));
  if (hint) hint.textContent = list.length
    ? arNum(list.length) + " ماركة متاحة للجهاز ده — «ماركة أخرى» تكتبها بنفسك"
    : "ماركة الجهاز ده مش في الدليل — اكتبها بنفسك";
}
export function readBrand(id = "f_brand") {
  const raw = (document.getElementById(id)?.value || "").trim();
  if (!raw) return "";
  const k = brandKey(raw);
  const hit = BRAND_ALL.find((b) => brandOptions(b).some((v) => brandKey(v) === k));
  return hit ? hit.ar : raw;
}

export function appbar(title, backHash, opts = {}) {
  const back = el("button", { title: "رجوع", onclick: () => { if (backHash) location.hash = backHash; else history.back(); } });
  back.innerHTML = '<svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>';
  const search = el("button", { title: "بحث", onclick: () => { location.hash = "#/search"; } });
  search.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/></svg>';
  const account = el("button", { title: "الحساب", onclick: () => { location.hash = "#/account"; } });
  account.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.2"/><path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/></svg>';
  const right = opts.account ? account : opts.hideSearch ? el("span", { style: "width:36px" }) : search;
  const head = el("header", { class: "appbar" },
    opts.hideBack ? el("span", { style: "width:44px" }) : back,
    el("div", { class: "ab-title" }, title || ""),
    right);
  /* الفاصل بيظهر لما تتمرجح */
  if (!appbar._bound) {
    appbar._bound = true;
    window.addEventListener("scroll", () => {
      const h = document.querySelector(".appbar");
      if (h) h.classList.toggle("scrolled", window.scrollY > 4);
    }, { passive: true });
  }
  if (window.scrollY > 4) head.classList.add("scrolled");
  return head;
}

/* يفرّق بين أنواع فشل القراءة: ممنوع · مفيش اتصال · فشل تحميل. بيرجع كود مختصر للّوج ونص عربي للمستخدم */
export function describeReadError(err) {
  const code = String((err && (err.code || err.name)) || "");
  const msg = String((err && err.message) || "");
  const offline = (typeof navigator !== "undefined" && navigator.onLine === false);
  if (code === "permission-denied" || /insufficient permissions/i.test(msg)) {
    return { kind: "denied", log: "permission-denied", text: "مش مسموح لك تقرا البيانات دي. كلّم مدير النظام يظبط صلاحياتك." };
  }
  if (offline || code === "unavailable" || /network|offline|failed to get|timeout/i.test(msg)) {
    return { kind: "network", log: offline ? "offline" : (code || "network"), text: "مفيش اتصال بالبيانات دلوقتي. اتأكد من النت وجرّب تاني." };
  }
  return { kind: "other", log: code || "unknown", text: "مش قادر أحمل البيانات. جرّب تاني، ولو كرّرت كلّم مدير النظام." };
}
