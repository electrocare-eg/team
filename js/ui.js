export const $ = (sel, root = document) => root.querySelector(sel);

/* حماية: لو اتبعتت مصفوفة جوه مصفوفة، بنفردها بدل ما تطبع [object HTMLDivElement] */
const _rc = Element.prototype.replaceChildren;
Element.prototype.replaceChildren = function (...nodes) { return _rc.apply(this, nodes.flat(4)); };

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
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : (ts instanceof Date ? ts : new Date(ts));
  if (isNaN(d)) return "—";
  const p = (x) => String(x).padStart(2, "0");
  return arNum(`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`);
}
export function fmtDateTime(ts) {
  if (!ts) return "—";
  const d = ts.toDate ? ts.toDate() : (ts instanceof Date ? ts : new Date(ts));
  if (isNaN(d)) return "—";
  const p = (x) => String(x).padStart(2, "0");
  return arNum(`${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} - ${p(d.getHours())}:${p(d.getMinutes())}`);
}
export function isToday(ts) {
  if (!ts) return false;
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const n = new Date();
  return d.getDate() === n.getDate() && d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
}
export function daysAgo(ts) {
  if (!ts) return 999;
  const d = ts.toDate ? ts.toDate() : new Date(ts);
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
  "عجان", "كبة ومحضر طعام", "ماكينة قهوة", "تليفزيون", "مبرد هواء"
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

export function emptyState(text) { return el("div", { class: "empty" }, text); }
export function loadingState(text = "جاري التحميل…") { return el("div", { class: "loading" }, text); }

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

export const BRANDS = ["توشيبا","LG","سامسونج","زانوسي","كريازي","وايت بوينت","بيكو","أريستون","إنديست",
  "فريش","شارب","هيتاشي","تورنادو","العبد","يونيون إير","جاك","ميديا","هاير","بوش","سيمنز","فيليبس","براون","أخرى"];
